# 0r-4-ui：設施的小地圖（介面：櫃台、店裡的標題與門口、街上的門、顧店的人的選單、進出店）

- 交給：**cpp-ui**。
- 狀態：待派（2026-12-09 開）。分兩次交：**第 1 步**先做（兩行，和 0r-1-core 綁），**第 2～8 步**等引擎三張做完。
- 前置與順序：
  - **第 1 步**（`BLOCKED_CELL.post`、`.k-counter`）：0r-1-core 在引擎加了走不過去的格子 `post`，`ui/tests/fix/FIX-ui-3.test.ts` 逐種檢查「每一種 walk:false 的格子介面都畫得出擋住的樣子」，介面沒有它那條會紅。**第 1 步要在 0r-1 提交之前或同一批提交**。這一步不碰 `stores/engine.ts`，現在就可以做。
  - **第 2～8 步**：等 0r-1、0r-2、0r-3 都提交（驗收測試要用 `worldView.room`、`enterFacility`、`leaveFacility`、`counterOf`）。
  - **`ui/src/stores/engine.ts` 一次只給一張單改**（dev/project.md）：FIX-scene-log 的丙正在改它（還沒提交）。第 2 步以後派出去之前，確認它已經提交、沒有別張在改。SC-contact-ui 不改它。
  - 和 0r-5、0r-6（資料）可以同時做，不撞檔。
- 目標（UI.md 3.16 節）：
  - 店裡：櫃台畫成擋住的樣子；門口畫成「回到街上」；標題「<街區>・<設施>」加營業時間。
  - 街上：有小地圖的 F 畫成門，關著灰掉並寫引擎的原因；站在門上「這裡」是引擎的「進去：<店名>」。
  - 顧店的人身上的項目點了走同一個 `runUse`；介面自己組的設施服務在店裡要站到顧店的人旁邊才能按。
  - store 加 `world.enter()`、`world.leave()`、`people.counter()`。
- 規格出處（都已經改好）：docs/art/UI.md 3.16 節；docs/world/SITES.md 16.6 節（營業時段的字）、17.3～17.4 節。
- 決定：dev/adr/0081 第五節；不變式 2776、2777。總覽 dev/work/SPEC-0r.md。
- 可以改的路徑：
  - 第 1 步：`ui/src/lib/worldView.ts`（只有 `BLOCKED_CELL` 加一列）、`ui/src/components/GridMap.vue`（只有加 `.k-counter` 樣式）。
  - 第 2～8 步：`ui/src/lib/worldView.ts`、`ui/src/components/GridMap.vue`、`ui/src/lib/peopleView.ts`、`ui/src/components/people/PersonRow.vue`、`ui/src/screens/MainScreen.vue`、`ui/src/stores/engine.ts`（只有 `world` 與 `people` 兩段加項目、加 import）。
  - 搬 `ui/tests/pending/0r-4-ui.test.ts` 到 `ui/tests/world/0r-4-ui.test.ts`（import 的相對路徑跟著改）；dev/invariants.md 2776、2777 的測試路徑；本檔的回報段落。
- 可以用的介面：引擎的 `worldView`（多了 `room`、`facilities[].room`、`facilities[].hours`）、`gridView`、`enterFacility`、`leaveFacility`（world）、`counterOf`、型別 `Counter`、`nearbyPeople`（npcs）。
- 不可以做的事：
  - 改引擎（`engine/`）、資料包。
  - 在介面判斷開不開、誰顧店、站得夠不夠近、營業時間的字：全部照引擎給的（`room`、`open`、`reason`、`hours`、`counterOf`）。
  - 為了店裡另開全頁或另做一個地圖元件（店裡用同一個 `GridMap`）。
  - 另放「離開」鈕（出店是走到門口，或站在門口按「這裡」的「回到街上」）。
  - commit、stash。
- 驗收測試（寫好、現在會失敗，做完要全過）：`ui/tests/pending/0r-4-ui.test.ts`，不變式 2776、2777。
  - 跑法（在 `ui/`）：`npx vitest run --config vitest.pending.config.ts 0r-4-ui`，加上 `npx vue-tsc --noEmit`。
  - 回歸：`npx vitest run`（`ui/`）；第 1 步單獨交時跑 `npx vitest run tests/fix/FIX-ui-3.test.ts`（0r-1 還沒進來時它照樣過：多一列不會讓它紅）。
- 完成時回報：改了哪些檔、測試結果、既有測試有沒有紅（照理不會：現在的資料沒有一間有小地圖）、遇到的規格問題；寫在本檔最後的「回報」。

## 要做的（照順序）

### 1. 櫃台的格子（先做；`worldView.ts`、`GridMap.vue`）

- `BLOCKED_CELL` 加 `post: { kind: 'counter', title: '櫃台' },`（放在 `furniture` 後面）。
- `GridMap.vue` 的樣式在 `.k-building` 附近加（ART_STYLE「擋住」那一組的寫法，走不上去、不能像地板）：

  ```css
  .k-counter { background: var(--tile-building); box-shadow: inset 0 -3px 0 var(--b), inset 0 0 0 1px #ffffff14; cursor: default; }
  ```

### 2. 格子的 `dim`（`worldView.ts`、`GridMap.vue`）

- `CellInfo` 加 `dim?: boolean`（灰掉：關著的門）；`GridMap.vue` 的 `CellView` 也加 `dim?: boolean`。
- `GridMap.vue` 第 139 行格子的 `:class` 物件加 `dim: !!c.v.dim`；樣式加 `.c.dim { filter: grayscale(1) brightness(0.6); }`。
- `lib/useBlockGrid.ts` 不用改：`baseCell` 是 `{ ...cellInfo(...) }` 展開，`dim` 自己會過去。

### 3. 店裡與街上的門（`worldView.ts` 的 `cellInfo`）

- `kind === 'facility'` 那一段：找到的 `f` 有 `f.room` 時
  - 開著 `{ kind: 'door', title: f.name }`；
  - 關著 `{ kind: 'door', title: `${f.name}（${f.reason}）`, dim: true }`；
  - 不加圖標、不加 `tint`（驗收測試比整個物件）。沒有 `room` 的照原本。
- `kind === 'entry'` 那一段**最前面**：`world.room` 不是 null（人在店裡）→ `{ kind: 'exit', mark: '↩', title: '回到街上' }`。**不能拿 `world.exits` 的座標比**：店裡的門和街區出口可能同一個座標（驗收測試故意這樣擺）。
- 服務點 `post` 走最後那一段 `BLOCKED_CELL`，不用另寫。

### 4. 標題與介面自己組的服務（`worldView.ts` 新函式）

```ts
/** 地圖區的標題（UI.md 3.16）：店裡是「<街區>・<設施>」加營業時間的字（引擎的 room.hours）；街上只有街區名、hours 是 null */
export function placeTitle(view: WorldView): { title: string; hours: string | null }

/** 介面自己組的設施服務（不是 usesOf 給的）在店裡算顧店的人的：counter 不相鄰時，沒有原因的項目都用 counter.reason 灰掉；已經有原因的照舊。counter 是 null 或相鄰原樣回傳 */
export function atCounter<T extends { reason?: string | null }>(items: T[], counter: Counter | null): T[]
```

- `placeTitle`：`view.room` 有時 `{ title: `${view.block?.name ?? ''}・${view.room.name}`, hours: view.room.hours }`，否則 `{ title: view.block?.name ?? '', hours: null }`。
- `atCounter`：`!counter || counter.near` 回 `items`；否則 `items.map((x) => (x.reason ? x : { ...x, reason: counter.reason }))`。`Counter` 從 `@engine/src/features/npcs` import 型別。

### 5. 人的格子動作與身分的小字（`peopleView.ts`、`PersonRow.vue`）

- `PersonUseApi` 加 `here: { use: (id: string) => Promise<UseOutcome> }`；`PERSON_USE_ROUTES` 加 `npcs: (api, id) => api.here.use(id)`（顧店的人身上的項目就是街上那一格的項目，和在格子上點一樣走 `runUse`）。
- 新的注入鍵：

  ```ts
  /** 主畫面的 runUse（「這裡」的項目怎麼做）提供給人那一列：顧店的人身上的項目走同一條路（UI.md 3.16） */
  export const HERE_USE: InjectionKey<(id: string) => Promise<UseOutcome>> = Symbol('here-use')
  ```

- `personTag(p: { role?: string; by?: string; ref?: string }): string`：`by === 'npcs' && ref === 'host'` 時 `role === 'npc'` 寫「顧店」、其他（無名店員、設施本身）寫空字串（名字就是稱呼）；其他照 `roleName(role)`（家裡的 `staff` 照舊「家務」）。
- `gridTokens`：`role === 'fixture'` 的人不畫代幣（先濾掉再 `personCells`）；他照舊列在附近的人裡。
- `PersonRow.vue`：
  - 身分的小字用 `personTag(props.p)`（取代 `roleName(props.p.role)`，兩處）。
  - `const hereUse = inject(HERE_USE, null)`；`doUse` 叫 `usePerson({ net: e.net, colony: e.colony, here: { use: hereUse ?? (async () => ({ status: 'refused', reason: NO_PERSON_SCREEN })) } }, props.p, id)`。

### 6. store（`stores/engine.ts`）

- `world` 那一段加（從 `@engine/src/features/world` import `enterFacility`、`leaveFacility`）：

  ```ts
  /** 站在有小地圖的 F（門）上進店（引擎的 world.enter）；不在門上、打烊回 refused 與引擎的原因，狀態不動 */
  enter: (): Promise<ActOutcome> => commitDrafts(() => enterFacility(game.k, game.state)),
  /** 站在店裡的門口出店（引擎的 world.leave）；不在店裡回 refused（「你不在店裡。」） */
  leave: (): Promise<ActOutcome> => commitDrafts(() => leaveFacility(game.k, game.state)),
  ```

- `people` 那一段加（從 `@engine/src/features/npcs` import `counterOf`、型別 `Counter`）：

  ```ts
  /** 這間店誰在顧、站得夠不夠近（引擎的 counterOf）；不在店裡是 null */
  counter: (): Counter | null => { void state.value; return counterOf(game.k, game.state) },
  ```

### 7. 主畫面（`MainScreen.vue`）

- **標題**（第 314 行）：店裡寫 `placeTitle(w).title`，旁邊一行小字 `placeTitle(w).hours`（`data-place-hours`）；街上照舊「<區>・<街區>」。`GridMap` 的 `label` 在店裡寫「<店名>裡面」（街上照舊）。
- **`runUse`** 在 `world.go` 那一支前面加：

  ```ts
  } else if (id === 'world.enter' || id === 'world.leave') {
    // 進店、出店（引擎的 world.enter／world.leave）：開不開、能不能進都是引擎的；被擋下顯示引擎的原因
    const r = id === 'world.enter' ? await e.world.enter() : await e.world.leave()
    if (r.status !== 'applied') ui.toast(r.reason ?? '現在進不去。', 'warn')
  ```

- **提供給人那一列**：`provide(HERE_USE, async (id: string) => { await runUse(id); return { status: 'applied' } })`（`runUse` 自己會跳提示，人那一列不重複跳）。
- **介面自己組的服務在店裡要站到旁邊**：`hereOpts` 裡 `hereItems(...)` 那一批之後加進來的每一項（`optionsOf` 的診所、修車廠、中間人的店、機甲整備、示意服務，租屋、組裝、上課、委託台、拍賣、契約）先收進另一個陣列，最後 `return [...mine, ...(w.value.room ? atCounter(extra, e.people.counter()) : extra)]`。`dissectOpts` 不必站在設施上，不套。

### 8. 收尾

- 搬驗收測試到 `ui/tests/world/0r-4-ui.test.ts`，改 dev/invariants.md 2776、2777 的路徑。
- 跑 `npx vitest run`、`npx vue-tsc --noEmit`（`ui/`），`python3 tools/docs/check.py`（repo 根目錄）。

## 回報

第 2～8 步做完（2026-12-09，cpp-ui；第 1 步已在 76827cf）。

- 改的檔：`ui/src/lib/worldView.ts`（`CellInfo.dim`、設施門、店裡的 `E`、`placeTitle`、`atCounter`）、`ui/src/components/GridMap.vue`（`dim`）、`ui/src/lib/peopleView.ts`（`personTag`、`HERE_USE`、`here`、路由表 `npcs`、fixture 不畫代幣）、`ui/src/components/people/PersonRow.vue`、`ui/src/screens/MainScreen.vue`（標題與營業時間、`world.enter`／`world.leave`、`provide(HERE_USE)`、`extra` 套 `atCounter`）、`ui/src/stores/engine.ts`（只 `world.enter`／`leave`、`people.counter` 與 import）、`dev/invariants.md` 2776、2777 的路徑；`git mv` 驗收測試到 `ui/tests/world/0r-4-ui.test.ts`。
- 測試：`0r-4-ui`、`FIX-ui-3` 全過；`tests/world`、`tests/people` 共 10 檔 186 條全過；`npx vue-tsc --noEmit` 0 個錯；`tools/docs/check.py` 0 個問題。沒有跑整套。
- 和工單不同：
  1. `PersonUseApi.here` 寫成可選（`here?`），沒有時 `npcs` 路由回「這件事還沒有畫面。」；原因是既有 `ui/tests/people/M6-people-ui.test.ts` 的假 api 沒有 `here`，必填會讓 vue-tsc 紅。
  2. 工單外改了兩個測試檔：`M6-people-ui.test.ts` 第 253 行路由表的鍵多了 `npcs`（必然）；`0r-4-ui.test.ts` 的 `atCounter` 那條假資料 `kind: 'staff'` 加 `as const`（型別檢查，行為不變）。
  3. 店裡標題直接用 `placeTitle(w).title`（不再加區名），街上照舊「<區>・<街區>」。
- 要總指揮決定：沒有。介面裡沒有發現要搬進引擎的規則。

## 總指揮審定（2026-12-09）

- 收。隔離 worktree 驗過：ui/tests/world、ui/tests/people、FIX-ui-3 共 186 條全過，vue-tsc 0 錯，invariants-doc 過。
- `PersonUseApi.here` 可選、M6-people-ui 路由鍵多 `npcs`、0r-4-ui 測試加 `as const`、店裡標題不加區名：同意。
