# FIX-npc-home：固定 NPC 不等住處那一區的名單（0z）；固定 NPC 不佔名額（使用者 2026-12-09）

- 交給：cpp-feature
- 狀態：做完（2026-12-09），待總指揮審定
- 目標：（一）固定 NPC 從開局就照出沒表出現在任何街區，不用先走進他住的那一區；名單事件照舊作用在他身上。（二）建名單時固定 NPC 不佔名額，npc_gen 的人數全部給生成的人。
- 規格出處：dev/待修清單.md 0z；docs/systems/NPC_SYSTEM.md 3.1 節（表下第一句）、3.2 節、5.2 節開頭「誰會被推導」（**都已經改好**）；docs/world/NPCS.md 14.2（正式包的出沒表）；**dev/adr/0078（必讀，做法以它為準）**。
- 決定：dev/adr/0078；不變式 2716～2722（dev/invariants.md「FIX-npc-home」）。
- 可以改的路徑：`engine/src/features/npcs/model.ts`、`cells.ts`、`generate.ts`、`index.ts`；下面「既有測試」表列的三個測試檔（只改表上寫的那幾行）；把 `engine/tests/pending/FIX-npc-home.test.ts`、`FIX-npc-home.formal.test.ts` 搬走（見「做完之後」）；本檔的回報段落。
- 可以用的介面：`model.ts` 的 `rosterIds`、`npcOf`、`readNpcs`、`NPC_KIND`、`NpcEntry`、型別 `Cx`；`index.ts` 檔內的 `addToRoster(s, id, district)`；`generate.ts` 的 `planRoster`。都在 npcs 自己裡面，不需要別的功能、不需要核心。
- 不可以做的事：
  - 改核心（`engine/src/core`）、改存檔格式、加讀檔修復（`save.loaded`）、加新的變更種類。
  - 改 `churn.ts`、`life.ts`：名單事件照舊只擲**已經建好的**名單（ADR 0078 第二節）。
  - 改 `docs/`（規格已經改好）、`ui/`、`tools/import`、`engine/packs/`、NPC_SYSTEM 3.1 的名額表。
  - 改 `engine/tests/long/formal-npcs.test.ts`（IMP-59 同時在改它；裡面那句「固定 NPC 住哪一區的名單，要那一區建好才會出現」的註解留給總指揮之後順手改）。
  - 為了內容或年齡的理由處理玩家匯入的東西。commit、stash、跑整套測試。
- 驗收測試（寫好、現在會失敗，做完要全過）：
  - `engine/tests/pending/FIX-npc-home.test.ts`（15 條；不變式 2716～2720；testWorld 加兩位住鏽帶的固定 NPC）
  - `engine/tests/pending/FIX-npc-home.formal.test.ts`（2 條；不變式 2721、2722；正式包，約 15 秒）
- 完成時回報：改了哪些檔、測試結果（含既有測試改了哪幾行）、遇到的規格問題；寫在本檔最後的「回報」。

## 根本原因（細節見 ADR 0078「背景」）

1. 街上的人（`cells.ts` 的 `streetPeople`）、不在格子圖上的退路（`model.ts` 的 `hauntHere`）、車上的乘客（`cells.ts` 的 `ridersOf`）都只從 `rosterIds(state)`（所有名單上的人）挑人。
2. 固定 NPC 只在他住的那一區第一次建名單時（`index.ts` 的 `report.before` → `planRoster(k, state, district, fixedHomed(...))`）進名單。住處那一區沒走進去，他就不在任何名單上。例：霜住地下層，上午在冠冕區服務層 F8，沒去過地下層就在冠冕區看不到她。
3. `planRoster` 把住在那一區的固定街坊、行者算進名額（`kindOf` 先查 `fixed`），冠冕區、玻璃岸只生成行者。

## 要做的（照順序）

### 1. `model.ts`：新 `cityIds`，`hauntHere` 改用它

在 `rosterIds` 後面加（照抄即可；`Cx` 是檔內的 `Pick<Kernel, 'content'>`）：

```ts
/**
 * 城裡的人（FIX-npc-home；dev/adr/0078 第一節）：名單上的人（rosterIds，順序不變），後面接「不在任何名單上、住處那一區的名單還沒建、
 * home.district 不是空字串、flags 沒有 dead」的固定 NPC（內容 npc 的每一筆，照 id 排）。
 * 推導、不存檔：住處那一區第一次建名單時他照舊進那份名單（排最前面），之後照名單走（名單事件移出名單的不再出現）。
 */
export function cityIds(k: Cx, state: Pick<GameState, 'ext' | 'actors'>): string[] {
  const out = rosterIds(state)
  const seen = new Set(out)
  const rosters = readNpcs(state).rosters
  const extra: string[] = []
  for (const e of k.content.list<NpcEntry>(NPC_KIND)) {
    if (seen.has(e.id)) continue
    const n = npcOf(k, state, e.id)
    if (!n || !n.home.district || rosters[n.home.district]?.built === true || n.flags.includes('dead')) continue
    extra.push(e.id)
  }
  return [...out, ...extra.sort()]
}
```

- `hauntHere` 的 `for (const id of rosterIds(state))` 改成 `for (const id of cityIds(k, state))`；它的註解「名單照順序（固定的在前）」改成「城裡的人照 cityIds 的順序」。
- `rosterIds` 不改（名單用、`index.ts` 的 patch 用）；它的註解「每一區已經建好的名單」不對（未建的名單上的人也算），順手改成「所有名單上的人（含還沒建好、先記下的）」。

### 2. `cells.ts`：街上的人與車上的乘客

- import 從 `./model` 拿 `cityIds`（`rosterIds` 用不到了就拿掉）。
- `streetPeople` 與 `ridersOf` 的 `for (const id of rosterIds(state))` 都改成 `for (const id of cityIds(k, state))`。
- 兩個函式的註解「名單上不在隊伍……」改成「城裡的人（cityIds）裡不在隊伍……」。

### 3. `generate.ts`：`planRoster` 固定 NPC 不佔名額

- `const kindOf = (id: string): NpcKind | undefined => fixed.find((n) => n.id === id)?.kind ?? s.gen[id]?.kind`
  改成 `const kindOf = (id: string): NpcKind | undefined => s.gen[id]?.kind`（只有生成的人算名額；`keep` 照舊含固定 NPC，順序不變）。
- 函式上面的註解「固定 NPC 佔名額（職員不佔）」改成「固定 NPC 不佔名額（使用者 2026-12-09；ADR 0078 第三節）：名額全給生成的人，只扣掉名單建好之前就在名單上的生成的人」；`// 已經在名單裡的人佔掉的名額（先升格的臨時 NPC 也算）` 改成 `// 已經在名單裡的生成的人佔掉的名額（先升格的臨時 NPC、搬進來的）；固定 NPC 不算`。

### 4. `index.ts`：`npcs.patch` 改住處、匯出

- import 從 `./model` 多拿 `cityIds`、`rosterIds`。
- `npcs.patch` 的 `apply` 的 else（固定 NPC）那一段改成：

```ts
      else {
        // 推導進城的固定 NPC（不在任何名單上）改住處：先放進新住處那一區的名單，免得新住處已經建好時他消失（dev/adr/0078 第四節）
        const virtual = isRecord(c.patch.home) && !rosterIds(state).includes(c.npc) && cityIds(k, state).includes(c.npc)
        s.over[c.npc] = { ...(s.over[c.npc] ?? {}), ...clone(c.patch) } as Partial<Npc>
        if (virtual) addToRoster(s, c.npc, npcOf(k, state, c.npc)?.home.district)
      }
```

  （`virtual` 要在套 patch **之前**算；`addToRoster` 用套上之後的住處。生成的人那一支不動。）
- 匯出：`model` 那一串 `export { ... } from './model'` 加 `cityIds`；`export { nearBlock, npcNear, npcSame } from './cells'` 加 `ridersOf`（驗收測試要用）。
- 註解：`fixedHomed` 的「（照 id 排，名單與名額用）」改成「（照 id 排，名單用；不佔名額）」；`report.before` 那一段的註解不用改。

### 5. 既有測試照新行為改預期

用這張單的做法試跑過 59 個和 NPC 有關的測試檔（1687 條），只有下面 6 條因為「固定 NPC 不佔名額」而改變，其餘全過。照表改，不要改別的地方：

| 檔案與那一條 | 原本 | 改成 | 為什麼 |
|---|---|---|---|
| `tests/features/M2-npcs.test.ts`「人數對得上資料：固定 NPC 佔名額（街坊與行者各自算），職員不佔；其餘補生成的人」 | 街坊 6、行者 4、職員 1；`ids.slice(6)` 是 5 位生成的（2 街坊、3 行者） | 標題改「固定 NPC 不佔名額：名額全給生成的人」；街坊 10（固定 4＋生成 6）、行者 5（固定 1＋生成 4）、職員 1；`ids.slice(6)` 是 10 位生成的，`kind` 依序 6 個 `citizen`、4 個 `runner`；註解「後面五個是生成的（2 個街坊、3 個行者）」改成「後面十個是生成的（6 個街坊、4 個行者）」 | GEN_HIVE 街坊 6、行者 4 全給生成的人 |
| 同檔「每個生成的人都滿 18 歲……名字不重複」 | `expect(all).toHaveLength(5 + 6)` | `toHaveLength(10 + 6)` | 蜂巢生成 10 位、鏽帶 6 位 |
| 同檔「同一個種子兩次生成的人一模一樣；換種子不一樣；到的先後順序不影響每一區的人」 | 最後 `expect(genOf(d)).toEqual(genOf(a))` | 比對前把每個人的 `name` 拿掉再比（例：`const noName = (g) => Object.fromEntries(Object.entries(genOf(g)).map(([id, n]) => [id, { ...n, name: '' }]))`，`expect(noName(d)).toEqual(noName(a))`），另外驗兩邊的名字都不重複；註解寫「名字全城不重複，撞名時重抽，所以先到的區會影響後到的區的名字；其他欄位照（種子＋區）不受順序影響」 | 生成的人多了，假資料的名字池（中文 80 種、英文 16 種）會撞名；引擎的名字是全城不重複（`usedNames`），撞名重抽讓後建的區的名字跟先後順序有關。試跑時只有名字不同 |
| 同檔「性別：……全關了就不生成（只剩固定的）」 | `expect(g2).toHaveLength(80 - 5)` | `toHaveLength(80)` | 固定的 5 位不再佔名額 |
| `tests/features/M2-npc-life.test.ts`「每份已經建好的名單各擲一次；沒建好的……不擲；搬來的人進名單、名字不重複」 | `expect(readNpcs(g.state).seq.d_a).toBe(3)` | 先在 `go(g, 'd_a')` 之後記 `const s0 = readNpcs(g.state).seq.d_a ?? 0`，改成 `toBe(s0 + 3)`（試跑時是 6：建名單生成 3 位＋搬來 3 位） | d_a 的固定 NPC 不再佔名額，建名單時多生成了人，流水號跟著往後 |
| `tests/features/M6-body.test.ts`「名單裡的人帶著 look.body 存進存檔……」 | `expect(ids).toHaveLength(2) // 三個名額，固定的人佔一個` | `toHaveLength(3) // 三個名額全給生成的人（固定的人不佔，ADR 0078）` | 同上 |

如果跑出表外的紅燈，先確認是不是同一個原因（固定 NPC 不再佔名額、或從別區來的固定 NPC 多站在街上），是的話照同樣的道理改並寫進回報；不是的話停下來回報。

### 6. 做完之後

- `engine/tests/pending/FIX-npc-home.test.ts` 搬到 `engine/tests/features/FIX-npc-home.test.ts`（import 的相對路徑不變）。
- `engine/tests/pending/FIX-npc-home.formal.test.ts` 搬到 `engine/tests/long/formal-npc-home.test.ts`（長冒煙；相對路徑不變）。
- dev/invariants.md「FIX-npc-home」那一節：開頭那句與 2716～2722 的「哪裡驗」現在寫的是 `tests/pending/…`，搬完改成新路徑（2716～2720 → `tests/features/FIX-npc-home.test.ts`，2721、2722 → `tests/long/formal-npc-home.test.ts`），開頭那句改成「測試在 … 與 …（長冒煙）」。`tests/smoke/invariants-doc.test.ts` 會查這些路徑存在。
- 本檔「狀態」改成「做完（日期），待總指揮審定」。

## 要跑的

在 `engine/` 底下：

1. `npx vitest run --config vitest.pending.config.ts FIX-npc-home`（搬之前）：17 條全過。
2. 和 NPC 有關的既有測試（59 個檔）：
   `npx vitest run $(grep -rl "features/npcs\|npcsHere\|gridPeople\|peopleOf\|personOf" tests --include=*.ts | grep -v "^tests/long\|^tests/pending")`
   （約 3 分鐘；照第 5 步改完要全過。）
3. `npx vitest run tests/core/layers.test.ts tests/smoke/invariants-doc.test.ts`（分層檢查；不變式的編號與「哪裡驗」的路徑）。
4. `npx vitest run --config vitest.long.config.ts formal-npcs formal-npc-home real-pack-smoke`（長冒煙；IMP-59 同時在改 formal-npcs 與正式包，那邊的紅燈照記、不擋）。
5. `npx tsc --noEmit`：只能有既有的 4 個錯（`tests/long/formal-full-game.test.ts` 3 個、`tests/probe/commission-defeat.probe.test.ts` 1 個）。

## 給做的人的提醒

- `cityIds` 每次會對內容的每一位固定 NPC 跑一次 `npcOf`（正式包 146 位），`streetPeople` 每次查格子上的人都會呼叫。試跑時長冒煙沒有明顯變慢；如果你量到明顯變慢，可以先用 `s.over[id]?.home` 與內容的 `home`、`haunts[0].district` 算住處，不必整份 `npcOf`——但結果要和 `npcOf(...).home.district` 一樣（`fixedHomed` 用的是 `npcOf`）。
- 不要讓名單事件去擲沒建好的名單（那是規格的取捨，ADR 0078 第二節）；也不要在讀檔時補什麼。
- `cityIds` 不能改狀態：不要在裡面呼叫 `ensureNpcs`。

## 回報

做完（2026-12-09）。

- 改的檔：`engine/src/features/npcs/model.ts`（新 `cityIds`、`inCity`、`placeOf`；`hauntHere` 改用 `cityIds`；`whereNow` 改成只回城裡的人）、`cells.ts`、`generate.ts`、`index.ts`；測試搬到 `tests/features/FIX-npc-home.test.ts`、`tests/long/formal-npc-home.test.ts`；既有測試 6 條照表改（M2-npcs 4、M2-npc-life 1、M6-body 1）；`dev/invariants.md` 3662～3674 的路徑；`tests/long/formal-npcs.test.ts` 一行註解。
- 和工單不同的地方（總指揮裁決 2026-12-09）：被名單事件移出名單的人（搬走、死了；生成的與固定的），`whereNow` 回 null。做法：`inCity(k, state, id)`（名單上、或推導進城的固定 NPC）；`whereNow` 先查它，再走原本的算法（拆成 `placeOf`，`ridersOf` 已經從 `cityIds` 挑人，直接用 `placeOf`，免得 O(n²)）。補了一條測試（不變式 2717 那一組，固定與生成的各一位，left 與 died）。不變式 2717 的字句加了一句。
- 結果：驗收 18 條全過；和 NPC 有關的 60 個檔 1703 條全過；layers、invariants-doc 過；長冒煙 formal-npcs、formal-npc-home、real-pack-smoke 全過；`tsc` 只有既有 4 個錯；`check.py` 0。
- 規格問題：NPC_SYSTEM 5.2 沒寫 `whereNow` 對移出名單的人回 null（ADR 0078 「沒處理」那一條已經被這次裁決取代），docs 沒有改，請總指揮決定是否補一句。

## 總指揮審定（2026-12-09）

設計收下，交 cpp-feature 實作。裁決：
1. 沒走過的區不擲名單事件，維持暫定。
2. 被移出名單的人 `whereNow` 回 null，加進本單。
3. 名字維持全城不重複。
4. 舊存檔已建的區不補生成。

## 總指揮審定實作（2026-12-09）

收下。NPC_SYSTEM 5.2 與 ADR 0078 補上 whereNow 回 null 的說法。
