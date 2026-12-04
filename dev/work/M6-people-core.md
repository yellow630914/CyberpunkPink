# M6-people-core（NPC 站在格子上・核心；寫的人 cpp-architect，2026-12-04）

- 交給：**cpp-architect 角色**（改的是 `coreDirs`；至少 opus、xhigh）。分兩段派：**格甲一**（先做；子、丑、寅三組要用它的介面）與**格甲二**（子、丑、寅都回來之後；可以和 `M6-fix-core.md` 的甲二同一次派，先做格甲二再做甲二）。
- 目標：給「誰站在這張圖的哪一格」一個核心的登錄（`k.grid.peopleOn`）、相鄰的判定、給畫面的人、主動行動指定對象的掛點、AI 的 `bystanders`、車廂的地圖種類、測試用的輔助函式；寫好給下游的驗收測試（`tests/pending/`）。**格甲一做完時行為不變**（還沒有任何功能回答，`gridPeople` 永遠是空的），所以不必重錄任何固定檔。
- 規格出處：**dev/adr/0023**（P1～P13；本張的設計依據）；docs/DECISIONS.md 最末「NPC 站在格子上」；NPC_SYSTEM 5.2、5.3、第 6 節；PROMPTS 寫正文的 `<bystanders>`（第 439 行那一列）；AI_TASKS 第 2 節；dev/adr/0012（格子地圖）、0022 F3（`item.block`＋`itemBlock` 的寫法，本張第 7 項照抄它的形狀）。
- 可以改的路徑：`engine/src/core/**`、`engine/src/shell/**`、`engine/src/testkit/**`、`engine/src/index.ts`；測試 `engine/tests/core/**`、新檔 `engine/tests/core/M6-people-core.test.ts`、新檔 `engine/tests/pending/M6-people-{npcs,ride-home,net}.test.ts`（格甲一第 10 項）、`engine/tests/smoke/**`、`engine/tests/repro/**`、`engine/tests/fixtures/repro/**`（這三處只在格甲二）；`dev/invariants.md`、`dev/adr/0023`（文末補記）、`dev/test-harness.md`。
- 不可以做的事：不改 `engine/src/features/**`（功能那一半在 `M6-people.md` 的子、丑、寅組）、不改 `engine/data`、`ui/`、`docs/`；不 commit、不 push；核心不讀不寫任何功能的 `state.ext`；遇到 ADR 0023 做不到的停下來回報。
- 不變式：**1320～1329**（格甲一 1320～1327、格甲二 1328～1329）。M6-fix 甲二最後重編時連這一批一起重編（見 M6-plan）。
- 一覽：格甲一 10 項、格甲二 4 項。

## 格甲一（先做；做完回報，子、丑、寅才開工）

1. **地圖種類 `ride`**（ADR 0023 P11）：`core/grid/model.ts` 加 `RIDE_MAP_KINDS: readonly string[] = ['ride']`、`isRideMapKind`（照 `HOME_MAP_KINDS` 的註解寫法：「車廂與月台（transit 開；DISTRICTS 1.2.1）」）；`specialMapProblems` 的 `minSpots: 0` 那一行加 `isRideMapKind(e.kind)`。從 `core/index.ts` 匯出（照其他三種）。測試：一張 kind `ride`、沒有遭遇點的圖載入不報錯。

2. **挑格子與候選格**（P1、P2）：新檔 `core/grid/people.ts`（本張其餘的核心函式也放這裡），匯出：
   - `NEAR_RANGE = 1`；`chebyshev(a: [number, number], b: [number, number]): number`。
   - `pickCell(seed: number, key: ReadonlyArray<string | number>, cells: ReadonlyArray<[number, number]>): [number, number] | null`：每一格算 `hash32(seed, ...key, x, y)`（`core/util` 的 `hash32`），取最小；同值取 y 小、再 x 小；空陣列回 null。註解寫明「加減一格只影響原本選在那一格與新選上那一格的人」與為什麼不用 `% n`。
   - `standCells(sheet: Sheet, o?: { zone?: string }): Array<[number, number]>`：可以走（`traitsAt(x, y).walk`）、沒有標記（`markerAt` 是空；遭遇點也算標記）、從入口走得到（從每個 E 標記與連接格做四方向的洪水填充，和 `sheetProblems` 的「從入口走不到」同一套走法）；寫了 `zone` 只留 `zoneAt` 是它的格子。照掃描順序（y 再 x）。
   - 測試：`pickCell` 同一組輸入結果一樣；拿掉一格非選中的格子結果不變（性質測試：隨機的候選集與隨機拿掉一格，選中的那一格沒被拿掉時結果不變）；`standCells` 不含 E、F、`!`、牆、家具補丁的格子、圍起來走不到的格子。

3. **登錄：`k.grid.peopleOn`**（P4）：`core/grid/registry.ts`：
   - 型別：`Presence { id: string; name: string; at: [number, number]; role?: string; uses?: GridUse[]; ref?: string }`；`PeopleProvider = (ctx: GridSheetCtx) => Presence[] | void`。每個欄位寫註解（ADR 0023 P4 的說明照抄成註解；`role` 列出現在用到的值，核心不解讀）。
   - `GridRegistry.peopleOn(owner, fn)`（同一個 owner 再註冊是取代，照 `lightOf`）、`peopleProviders()`（照註冊順序）。

4. **`gridPeople`**（P3、P4）：`core/grid/people.ts` 匯出 `PersonHere = Presence & { by: string; dist: number; near: boolean; seen: boolean }` 與 `gridPeople(k, state): PersonHere[]`：
   - `gridHere` 是 null 回 `[]`；否則用 `{ ...here, instance }`（`GridSheetCtx`）問每個回答者。
   - 丟掉：`id` 不是非空字串、`at` 不是圖內的整數座標、`id` 是主角或在 `state.party` 裡的；同一個 `id` 只留第一個（照註冊順序，一個回答者自己回重複的也一樣）。
   - `dist = chebyshev(at, 主角)`；`near = dist <= NEAR_RANGE`；`seen` = 那一格在 `sheet.visibleFrom(主角, sightHere(k, here))` 裡（同 `walk.ts` 第 63 行的用法）。
   - 不在旁邊的人的 `uses`：每一件的 `block` 是 null 的換成 `「要站到${name}旁邊才行。」`（原本有原因的保留）。
   - 照「回答者的註冊順序、回答者給的順序」排；不再排序。
   - 純函式：`strict` 時照 `itemBlock`（`core/state/hooks.ts` 第 131 行）的做法，呼叫前後比對狀態，回答者改了狀態就丟錯（訊息帶 owner）。
   - 測試（測試用的兩個回答者）：距離與 `near`（同一格 0、斜角 1、兩格 2）；隊友與主角被丟掉；重複 id 留第一個；看不到的 `seen` 是 false；不在旁邊的 `uses` 換成原因、原本的原因保留；不在格子圖上是空的；回答者改狀態在 strict 下丟錯。

5. **`approachOf` 與 `GridView.people`**（P4）：
   - `approachOf(k, state, at: [number, number]): { to: [number, number]; steps: number } | null`：已經相鄰回 `{ to: 主角的位置, steps: 0 }`；否則從主角做 BFS（放行規則和 `gridWalk` 尋路時用的 `pass` 一樣：每一格用它的前一格問 `passBlock`），第一個走到的、和 `at` 切比雪夫 ≤ 1 的格子；走不到回 null。`passBlock` 目前是 `walk.ts` 的內部函式：改成從 `walk.ts` 匯出給 `people.ts` 用（不從 `core/index.ts` 匯出）。
   - `GridView` 加 `kind: string`（這張地圖定義的 kind；介面認車廂、家用它）與 `people: Array<Pick<PersonHere, 'id' | 'name' | 'at' | 'role' | 'by' | 'dist' | 'near'>>`：`gridPeople` 裡 `seen` 的人。註解：「畫面畫人只讀這裡；不在視野裡的人不給（不劇透位置）」。
   - **人不擋路**：`passBlock` 與 `gridWalk` 不看 presence（不必改程式；在 `passBlock` 的註解補一句，並寫一條測試：回答者把人放在主角要走的格子上，照樣走得過去、可以停在同一格）。
   - 測試：`approachOf` 繞過牆找到最近的相鄰格；上鎖的門擋住時走另一邊或回 null；已相鄰是 0 步；`GridView.people` 只有看得到的人；`GridView.kind` 是地圖的 kind。

6. **這份實例是不是主角所在街區的地圖**（P2；給 npcs 守門用）：`core/grid/people.ts` 匯出 `isBlockMapHere(k, state, instance: MapInstance): boolean`：`state.location.block` 有值、`k.content.get('block', 那一塊)?.map` 等於 `instance.def`、`instance.place` 沒有。註解寫明為什麼不用 `isStreetMapKind`：M6 以前的測試世界（testkit 的 `world.ts`、`worldBody.ts`、`worldHome.ts`、`worldMedia.ts`）的街是 kind `street`，不在 `STREET_MAP_KINDS` 裡，npcs 照種類守門會讓 M2～M5 的測試世界一個人都沒有。測試：街區的實例是 true；同一張圖開成委託的副本（有 owner、沒有對到 location）是 false；有 `place` 的是 false。

7. **核心掛點 `action.target`**（P6）：`core/state/hooks.ts`：
   - `HookMap` 加 `'action.target': [ActionTargetQuery, string | void]`；`ActionTargetQuery { state: GameState; input: ActionInput; kind: string; tags: readonly string[] }`。
   - 匯出 `actionTargetBlock(k, state, input): string | null`：`input.target` 不是非空字串、是主角、在 `state.party` 裡時直接回 null（不問）；否則第一個非空的原因；純函式的比對照 `itemBlock`。
   - `core/action/action.ts` 的 `prepareAction`：`def.block` 之後、擲骰之前呼叫，有原因丟 `ActionBlocked`。`actionWindow` 換掉的行動照換掉之後的問。
   - 測試：沒有回答者時 `prepareAction` 的結果與改之前逐位元組相同（同一個種子、同一個輸入）；有回答者回原因時丟 `ActionBlocked`、狀態不變；對象在隊伍裡不問（回答者沒被呼叫）。

8. **AI 的 `bystanders`**（P10）：
   - `core/grid/people.ts` 匯出 `bystandersOf(k, state, exclude: readonly string[], max = 4): Array<{ name: string; role?: string }>`：`gridPeople` 裡 `seen` 的人，排除 `exclude` 的 id，照 `dist` 由小到大（同距離照原本的順序），取前 `max` 位。
   - 外殼：`shell/ai/freeAction.ts` 的 `NarrateInput` 加 `bystanders?: Array<{ name: string; role?: string }>`；`narrate` 任務的 `build`：非空時 `sections` 在 `report` 之後多 `['bystanders', 一行一位「名字（role）」]`，system 多一句「<bystanders> 是身邊沒參與這件事的人，只當背景：不讓他們說話或動作影響結果，不給他們任何結果。」`polish` 不帶。
   - 兩條路都帶（非空才帶這個鍵）：`shell/narrated.ts` 的 `narrateInputOf`（`exclude` = 主角、隊伍、`draft.actor`、`draft.party` 的 id）；`freeAction.ts` 的 `narrateInput`（`exclude` = 主角、隊伍、`pending.actor`、`pending.input.target`）。名字長度照 AI_TASKS 的上限夾（`people.ts` 已經有的夾法）。
   - 測試：假的 AI 服務商收到的寫正文請求裡有 `<bystanders>`、最多 4 位、不含對象與隊友；沒有人時沒有這一段、請求和改之前逐位元組相同。

9. **測試基礎建設**（P13；dev/test-harness.md）：
   - `testkit/layers.ts`：`GRID_HOOKS` 加 `peopleOn`；`GRID_GUARD` 加 `isStreetMapKind`、`isHomeMapKind`、`isRideMapKind`、`isBlockMapHere`；受檢的功能清單（現在是 netrun、maze、explore）改成「這三個，加上任何註冊 `k.grid.peopleOn` 的功能」（掃到 `k.grid.peopleOn(` 的功能自動列入；訊息照現在的格式，多列這幾個守門函式）。補一條 `tests/smoke/m6-layers.test.ts` 用的負向測試（一段假原始碼註冊 `peopleOn` 卻沒守門會被抓）——這一條放 `tests/core/`，冒煙檔格甲一不改。
   - 新檔 `testkit/people.ts`（從 `testkit/index.ts` 匯出）：
     - `standOn(game, x, y)`：提交一筆 `map.at`（同一張圖、同一張 sheet，換座標），報告 `test.stand`；那一格要走得上去，否則丟錯。
     - `peopleOf(game): PersonHere[]`（就是 `gridPeople`）。
     - `meet(game, id)`：在 `gridPeople` 找到他（找不到丟錯「<id> 不在這張圖上」），`approachOf` 的 `to` 用 `standOn` 站過去（`steps` 是 0 就不動）；回傳他的 `PersonHere`。給子組改舊測試用：「互動之前加一行 `meet(game, id)`」。
   - `dev/test-harness.md` 補一段：`meet`、`standOn`、`peopleOf` 的用法與「舊測試因為要相鄰而紅：先加 `meet`，不要改互動的預期」。

10. **給下游的驗收測試**（寫好、現在會失敗；`npm run test:pending` 跑得到）：三個新檔，每條測試的名字寫工單的組與項次（例 `子 2：只寫區的出沒同一時刻只在一塊街區`）。測試世界用 testkit 現有的（`world.ts` 的 `tw_hive` 與三位固定 NPC、transit 的線、`worldHome.ts` 的 `r_smoke_flat`（沒有版面）、`m6/world.ts` 的何伯、渡口、子網），缺的格子內容（例：子網裡沒有 `p` 節點）在 `testkit/m6/world.ts` 或 `worldNet.ts` 補最小的一筆，並在回報寫補了什麼。
    - `tests/pending/M6-people-npcs.test.ts`（子組）：何伯站在樓長室的 F1 格；同一時段兩次問位置一樣、換時段可能換格但一定在候選格裡；只寫區的人（`tw_hive` 的生成 NPC 或補一位）同一時刻只在一塊街區；站在兩格外時聊天被擋、原因句有「旁邊」、`meet` 之後可以；主動行動（`free`）指定兩格外的何伯被擋、相鄰可以、隊友不受限；`npc_near` 與 `npc_here` 在兩格外分別是 false、true；`nearbyPeople` 的 `near` 只有相鄰而且有事可做的人、其他在 `folded` 並有 `why`；不在格子圖上（`map.at` 設成 null）時照舊；`questMarkers` 的 npc 開頭是 `{ kind: 'npc' }`；寫正文的請求帶 `<bystanders>`（相鄰以外看得到的人）。
    - `tests/pending/M6-people-ride-home.test.ts`（丑組）：上車之後在 kind `ride` 的實例上、站在月台；車來了在 `car` 那一張；乘客人數照時段、同一站兩次一樣、下一站換一批；車上可以走（`gridMove`）；下車與中斷之後沒有 `ride` 的實例、人在目的站；`r_smoke_flat`（沒寫版面）進得去、用內建的版面；家裡的住客有 `at`、在他那一間的格子上、晚上在床那一格；擺一件家具在某人站的格子上，只有他換格；explore 在 `ride` 地圖上不作用（站上 E 不會離開）。
    - `tests/pending/M6-people-net.test.ts`（寅組）：子網的人節點是一個 presence（`by` 是 netrun、`role` 是 `net`）；站在旁邊可以交涉、兩格外被擋（核心的原因句）；站在節點上不再從 `here.uses` 列交涉；渡口的流竄 AI 相鄰可以搭話、兩格外被擋；匿名的人不在 `npcsHere` 裡。

**格甲一的測試**：`cd engine && npx tsc --noEmit`；`npx vitest run tests/core tests/repro tests/smoke/m6-layers.test.ts tests/smoke/m6-replay.test.ts tests/smoke/m5-layers.test.ts`；`npm run test:pending -- M6-people`（三個檔要**紅**，而且是因為功能還沒做，不是 import 錯或型別錯：每個檔至少一條斷言真的跑到）。紅燈照實記。

## 格甲二（子、丑、寅都回來之後；M6-fix 甲二之前，可以同一次派）

1. **冒煙與重播的跟改**：子、丑組的回報會列「因為要相鄰、只寫區的出沒變一塊街區、家都進得去、搭車在一張圖上而紅的冒煙與重播」。冒煙（`tests/smoke/**`）照 `meet` 的做法補站位，不改原本的預期；重播固定檔（`tests/fixtures/repro/**`）若必須重錄，逐份寫原因（哪一步因為哪一條行為改變）。
2. **分層檢查跑一次**：`tests/smoke/m6-layers.test.ts` 在 npcs、home、transit、netrun、colony 都註冊了 `peopleOn` 之後要過；有違規的屬於功能的列回報，不在這裡修功能。
3. **`tests/pending/M6-people-*` 清空**：三個檔都應該已被各組搬進 `tests/features/`；沒搬的確認原因、列回報。
4. **不變式與 ADR 補記**：1328～1329；`dev/adr/0023` 文末「實作補記：格甲一／格甲二」寫做法與 ADR 不同的地方、暫定讀法、設計書要跟著改的。

**格甲二的測試**：`npx tsc --noEmit`；`npm run test:smoke`；`npx vitest run tests/repro tests/core`；`npm run test:pending`（只剩 B009 與 M6-fix 還沒轉正的）。全套留給 M6-fix 甲二。

## 驗收

- 格甲一之後：`tsc` 0 錯；`tests/core`、`tests/repro` 全綠，**固定檔不重錄**；三個 pending 檔存在、會紅、紅的原因是功能還沒做。
- 每一項至少一條行為測試；`gridPeople`、`approachOf`、`bystandersOf`、`actionTargetBlock` 的純函式性各一條（呼叫前後狀態逐位元組相同）。
- 不變式（格甲一，先讀檔尾再追加）：
  - 1320 **人的位置是推導的**：同一份狀態 `gridPeople` 回同一份結果；呼叫前後狀態逐位元組相同；存檔沒有任何人的格子位置。
  - 1321 **挑格子是穩定的**：`pickCell` 拿掉或加上一格候選，只有原本選在那一格、或新選上那一格的結果改變。
  - 1322 **相鄰只有一個定義**：切比雪夫距離 ≤ `NEAR_RANGE`（1），含同一格與斜角；`near` 只由核心算，不在旁邊的人的 `uses` 一律有原因。
  - 1323 **人不擋路、可以同格**：`passBlock`、`gridWalk`、`approachOf` 不看 presence；同一個 id 在一張圖上最多一個（照註冊順序取第一個）；主角與隊友不是 presence。
  - 1324 **畫面看到的人都在視野內**：`GridView.people` ⊆ `gridPeople` 且每一位 `seen`。
  - 1325 **指定對象的擋**：`action.target` 沒有回答者時 `prepareAction` 與改之前逐位元組相同；有原因時丟 `ActionBlocked`、狀態不變；對象是主角或隊友時不問。
  - 1326 **`bystanders` 最多 4 位**：不含主角、隊伍、報告裡的人與對象、看不到的人；沒有就不帶這個鍵。
  - 1327 **`ride` 地圖**：不要求遭遇點；`isBlockMapHere` 只對主角所在街區的那一份實例成立。
- `dev/adr/0023` 文末補記。

## 設計書要跟著改的（總指揮同步）

- AI_TASKS 第 2 節、PROMPTS 寫正文那一列：`<bystanders>` 的挑法（視野內、依距離、最多 4、只給名字與身分）。
- DATA 的 special_map：kind 多 `ride`（不要求遭遇點）。
- dev/test-harness.md（本張自己改）。
