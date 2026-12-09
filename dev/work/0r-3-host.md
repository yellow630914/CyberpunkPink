# 0r-3-host：設施的小地圖（npcs：顧店的人、客人、counterOf；中間人本人在才有委託板；雇主不在不加親密度）

- 交給：**cpp-feature**。
- 狀態：待派（2026-12-09 開）。
- 前置與順序：
  - **等 0r-1-core 與 0r-2-enter 提交**（驗收測試靠 0r-2 的「走上 F 就進店」進到店裡）。
  - 0r-4-ui 第 2 步以後等這張；0r-5 重建正式包等這張。
  - 和別張不撞檔：別張正在改的 `engine/src/features/scene/`、`engine/data/prompts/`，這張不碰。0r-2 改的是 world、quest、live、trade，這張不碰。
- 目標：
  - 人在店的小地圖裡時，npcs 回答「這一張圖上站著誰」：**顧店的人**站在服務點 `N` 上、身上帶這間店的功能；**客人**站在空位。
  - 街上：有小地圖的那一間，F 上不再站人。
  - `counterOf`：給畫面「這間誰在顧、站得夠不夠近」。
  - 附近的人：顧店的人相鄰而且有一項功能做得到就展開。
  - 中間人本人在才有委託板（D17）；打工的雇主不在場不加親密度（D8）。
- 規格出處（都已經改好）：docs/world/SITES.md 17.4 節；docs/systems/NPC_SYSTEM.md 5.2 節「店裡的人」；docs/systems/DOWNTIME.md 4.2a 節「雇主不在店裡」；docs/art/UI.md 3.16 節（`counterOf` 給畫面的）。
- 決定：dev/adr/0081 第三節；不變式 2771～2775。總覽 dev/work/SPEC-0r.md。
- 可以改的路徑：
  - `engine/src/features/npcs/`（`cells.ts`、`model.ts`、`nearby.ts`、`index.ts`、新檔 `room.ts`）
  - `engine/src/features/fixer/board.ts`、`engine/src/features/fixer/index.ts`（只在匯出清單加 `fixerAway`）
  - `engine/src/features/work/shift.ts`
  - `engine/data/schemas/npc.json`（`haunts` 的每一筆加 `post`）
  - 搬 `engine/tests/pending/0r-3-host.test.ts` 到 `engine/tests/features/0r-3-host.test.ts`；dev/invariants.md 2771～2775 的測試路徑；本檔的回報段落。
- 可以用的介面：
  - 核心：`facilityRoomDef`、`facilityStreetCtx`、`facilityUsesHere`、`inFacilityRoom`、`isFacilityMapKind`、`isBlockMapHere`、`gridPeople`、`farUseBlock`、`standCells`、`segmentDayOf`、`segmentOf`、`k.conditions.test`、`k.conditions.kinds`、`k.content.get`。
  - npcs 自己的（`cityIds`、`whereIs`、`resolveHaunt`、`npcOf`、`walkCell`、`streetRules`、`candidateCells`）。
  - fixer、work 只用核心與條件 `npc_here`（npcs 註冊的；**不 import npcs**）。
- 不可以做的事：
  - 改核心、world、介面、資料包、`tools/import`。
  - 功能之間互相 import（npcs 讀街區與設施種類照內容種類的名字 `'block'`、`'facility_type'`，和 `candidateCells` 現在的寫法一樣；fixer、work 問條件 `npc_here`）。
  - 存任何東西：顧店的人、客人、無名店員都是推導的，不進存檔；不加讀檔修復、不加新的變更種類。
  - 讓沒有小地圖的設施行為改變（一格的店、出入口照舊讓人站在 F 上；中間人、雇主照舊不看本人）。
  - 讓生成的居民、路人進店（D15：路人只在街區圖上；生成的人沒有寫設施的出沒，照現在的資料本來就不會進）。
  - commit、stash。
- 驗收測試（寫好、現在會失敗，做完要全過）：`engine/tests/pending/0r-3-host.test.ts`，不變式 2771～2775。
  - 跑法（在 `engine/`）：`npx vitest run --config vitest.pending.config.ts 0r-3-host`
  - 回歸：`npx vitest run`、`npm run typecheck`。
- 完成時回報：改了哪些檔、測試結果、既有測試有沒有紅（照理不會：現在的資料沒有一間有小地圖）、全套測試的時間和改之前比（見第 2 步「效能」）、遇到的規格問題；寫在本檔最後的「回報」。

## 要做的（照順序）

### 1. 出沒表的 `post`（`model.ts`、`schemas/npc.json`）

- `Haunt` 加：

  ```ts
  /** 在這間做什麼（設施的小地圖；SITES 17.4）：現在只有 'host'（顧店）。只對寫了 facility 的一筆有意義 */
  post?: string
  ```

- `normalizeHaunt` 照 `weight` 的寫法帶過去（`...(h.post !== undefined ? { post: h.post as string } : {})`）；不帶的話 `whereIs` 拿到的那一筆會掉了它。
- `hauntProblems` 加兩句：`post` 寫了而不是 `'host'` → `${path}.post 現在只收 host（顧店）`；寫了 `post` 卻沒寫 `facility` → `${path}.post 要和 facility 一起寫（顧哪一間）`。
- `npc.json` 的 `haunts.items.properties` 加 `post`：`{ "type": "string", "enum": ["host"], "x-cpp": { "label": "顧店", "help": "寫 host：這個時段他站在這間店的服務點上顧店（SITES 17.4 節）。只對寫了設施的一筆有意義。" } }`。

### 2. 店裡的人（新檔 `room.ts`，`cells.ts` 接上）

`cells.ts` 的 `installCells` 改成：

```ts
k.grid.peopleOn(OWNER, (ctx) => {
  // 店裡（0r；SITES 17.4）：顧店的人與客人；路人不進店
  if (isFacilityMapKind(ctx.map.kind)) return inFacilityRoom(ctx.k, ctx.state) ? roomPeople(ctx) : []
  if (!isBlockMapHere(ctx.k, ctx.state, ctx.instance)) return []
  return [...streetPeople(ctx), ...passerPeople(ctx)]
})
```

`candidateCells` 從 `cells.ts` 匯出給 `room.ts` 用（參數型別放寬成 `GridCtx`：它只讀 `k`、`state`、`sheet`）。

**`roomPeople(ctx: GridSheetCtx): Presence[]`**

1. `block = ctx.state.location.block`、`marker = ctx.state.location.facility`；`street = facilityStreetCtx(ctx.k, ctx.state)`；`street` 是 `null` 回 `[]`。
2. **只放在第一張圖**：`ctx.sheet.def.id !== ctx.map.sheets[0]?.id` 回 `[]`（多張圖的店，人都在第一張；SPEC-0r 問題 19）。
3. **誰在這間**（和街上同一個挑法，所以一個人在街上看不到、在店裡看得到，兩邊一致）：對 `cityIds(k, state)` 的每一位（跳過 `state.party` 裡的）：
   - `h = whereIs(...)`、`r = resolveHaunt(...)`；`r.block !== block` 或 `r.facility === undefined` 跳過；
   - `cells = candidateCells(street, r.facility, () => [])`；`at = walkCell(k, state, ['npcs/cell', id, day, segment], cells, { ...walk, step_minutes: 0 })`（**鍵和街上一模一樣**）；
   - 街上的圖在 `at` 那一格的 `F` 標記的 id 等於 `marker` 才算在這間。記下 `{ id, name, post: h.post }`（`npcOf` 找不到的跳過）。
4. **顧店的人**（照順序取第一個；`f = 街區的 facilities[marker]`、`type = k.content.get('facility_type', f.type)`）：
   1. 在這間、`post === 'host'` 的人，照 id 排取第一位 → `role: 'npc'`；
   2. `f.npc` 是字串而且他在這間 → `role: 'npc'`；
   3. `f.staff === false`，或 `f.staff` 沒寫而 `type?.staff === false` → 設施本身：`{ id: `npcs:fixture:${block}:${marker}`, name: f.name, role: 'fixture' }`；
   4. 其他：無名店員 `{ id: `npcs:clerk:${block}:${marker}:host`, name: 稱呼, role: 'staff' }`，稱呼是 `f.staff`（非空字串）→ `type.staff`（非空字串）→ `'店員'`。
   - 站的格子：`ctx.sheet.def.cells` 裡第一個 `mark === 'N' && post === 'host'` 的 `at`（核心的版面檢查保證第一張圖有）。找不到就不放顧店的人。
   - 四種都帶 `ref: 'host'`、`uses: facilityUsesHere(ctx.k, ctx.state)`。不相鄰的灰掉是核心 `gridPeople` 做的（「要站到<名字>旁邊才行。」），這裡不必處理。
5. **客人**：在這間、不是被選上的顧店的人，每一位 `walkCell(k, state, ['npcs/cell', id, day, segment], standCells(ctx.sheet), { ...walk, step_minutes: 0 })`，拿到格子就放 `{ id, name, at, role: 'npc' }`（不帶 `ref`）。
6. 回傳 `[顧店的人, ...客人]`。

**效能**：`gridPeople` 被呼叫得很頻繁（`npc_here`、`npc_near`、互動的擋……），在店裡每一次都會問一次 `facilityUsesHere`。先照這樣做（核心有防重入，裡面再問到 `gridPeople` 時顧店的人的 `uses` 是空的）；**不要自己加快取**。全套測試的時間和改之前比，差很多就寫在回報（SPEC-0r 問題 18）。

### 3. 街上的 F（`cells.ts` 的 `streetPeople`）

寫了設施的那一筆挑到格子之後，找那一格的 `F` 標記；`facilityRoomDef(k, state.location.block, 標記 id) !== null` 就 `continue`（他在店裡，不站在門上）。其他照舊。

### 4. `counterOf`（`room.ts`，`index.ts` 匯出 `counterOf` 與型別 `Counter`）

```ts
export interface Counter {
  host: { id: string; name: string; kind: 'npc' | 'staff' | 'fixture' }
  /** 相鄰（切比雪夫 ≤ 1，同 gridPeople 的 near） */
  near: boolean
  /** 不相鄰是 farUseBlock(名字)，相鄰是 null */
  reason: string | null
}
export function counterOf(k: Kernel, state: GameState): Counter | null
```

- 不 `inFacilityRoom` 回 `null`。
- `gridPeople(k, state)` 裡 `by === OWNER` 而且 `ref === 'host'` 的那一位；沒有回 `null`。
- `kind`：`role` 是 `'npc'` → `'npc'`；`'fixture'` → `'fixture'`；其他 `'staff'`。

### 5. 附近的人（`nearby.ts`）

具名 NPC 那一支：交談全被擋（`interactions` 沒有一項 `ok`）**而且** `uses` 沒有一件 `block === null` 時才折疊（顧店的人站得近、店的功能做得到，就算今天不想再談也展開）。無名店員、設施本身沒有 NPC 資料，照原本「`uses` 有一件做得到」的那一支。

### 6. 中間人本人在才有委託板（`fixer/board.ts`）

```ts
/** 中間人本人不在店裡（D17；SITES 17.4）：只在設施的小地圖裡看；npc_here 沒人註冊時不看。在是 null。 */
export function fixerAway(k: Kernel, state: GameState, fixer: FixerEntry): string | null
```

- `!inFacilityRoom(k, state)`、`fixer.npc` 是空字串、`k.conditions.kinds()` 沒有 `npc_here` → `null`。
- `k.conditions.test({ kind: 'npc_here', npc: fixer.npc }, { state, stats: k.stats, timeRules: k.timeRules })` 成立 → `null`；否則 `${fixer.name ?? fixer.id}現在不在店裡。`。
- `fixersHere` 的 `reason` 與 `board` 的 `gate` 都改成 `fixerAway(k, state, f) ?? fixerGate(k, state, f)`。`boardRow` 經 `board`，不用另外改。`fixer/index.ts` 第 85 行的匯出清單加 `fixerAway`（**只加這個名字**）。

### 7. 雇主不在不加親密度（`work/shift.ts`）

在「雇主親密度」那一段（約第 288 行）之前：

```ts
// 雇主不在店裡（D8；DOWNTIME 4.2a）：在設施的小地圖裡、雇主是固定的具名 NPC、npc_here 不成立 → 這一班不動親密度（大失敗也不扣）、不動零頭
const away = job.employer !== undefined && inFacilityRoom(k, state) && k.conditions.kinds().includes('npc_here')
  && !k.conditions.test({ kind: 'npc_here', npc: job.employer }, condCtx(k, state))
```

`if (boss && k.effects.has('affinity'))` 改成 `if (boss && !away && k.effects.has('affinity'))`。生成的雇主（`employer_role`）一律算在場。`affCarry` 照原本從 `js.aff` 起算，所以不在時零頭原樣寫回。

### 8. 收尾

- 搬驗收測試到 `engine/tests/features/0r-3-host.test.ts`，改 dev/invariants.md 2771～2775 的路徑。
- 跑 `npx vitest run`、`npm run typecheck`、`python3 tools/docs/check.py`。

## 回報

（做完寫在這裡）

## 追加（總指揮 2026-12-09）：work 註冊 `works_here`（待修 0ag）

0r-2 讓 world 在打烊時問條件 `{ kind: 'works_here', block, facility（標記）, type（設施種類）}`，沒人註冊就當客人。這張順手在 work 註冊它：

- 可以多改：`engine/src/features/work/index.ts`（註冊條件，照第 106 行 `StageCondition` 的寫法）、`engine/src/features/work/model.ts`（需要時加一個比對函式）。
- 為真：主角**正在上班、加班、或被打工事件留下**，而且那份工作的 `job.facility` 等於 `type`，或等於 `${block}/${facility}`（比法參考 `jobAtFacility`）。受雇但現在沒在班上 → 假（算客人）。
- 不 import world（分層）：條件的欄位自己宣告型別。
- 測試加在 `engine/tests/features/0r-3-host.test.ts` 末尾一組：真實 work 註冊下，上班中打烊不被請；同一間沒在班上被請；別間照請。
- 做完把 `dev/待修清單.md` 的 0ag 那一列移到「已修」。
