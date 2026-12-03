# M6-net-maps

- 交給：cpp-feature（sonnet）
- 目標：新的內容種類「固定子網」`net_map`（手畫的網內地圖、有 id）：netrun 開得了它（`setup.fixed`），可以在前面接一段生成的深海路線（`route`）；三個入口：事件的 `move { net }`（回答 `director.move`）、潛網點（`net_site` 的 netrun setup 原樣寫 `{ fixed }`）、群落的路線（M6-colony 的補充）。任務點 `at: { where: 'net', net: <id>, floor? }` 在裡面成立。流竄 AI 線 ① 每條一張 `rg_<id>_origin`（資料，不在這一張）。
- 規格出處：DATA 14.4 節（`net`）；CYBERSPACE 第 3 節（企業環礁的手工子網）、8.3 節（一般的子網）、8.6 節（深海、群落）；QUESTS 第 2756 行（「從群落出發、走一段隨機的深海路之後才到」）；dev/status.md「M6 第五步後的使用者裁決」；dev/adr/0021 文末「M6-sites 的讀法」W97、W110～W112。
- 可以改的路徑：`engine/src/features/netrun/`（新檔 `fixed.ts`；`start.ts`、`model.ts`、`walk.ts`（`enter_floor` 的 `where`）、`view.ts`、`index.ts`）、`engine/tests/features/M6-net-maps.test.ts`（新）、dev/invariants.md（1227～1236）。
- 可以用的介面：M6-sites-core 的 `analyzeNetSheet`、`fixedNetProblems`、`openMap` 的 `place`、`placeOf`、`placeMatch`；netrun 自己的 `build`、遭遇的抽法、`net_region`、`NetExt`；M6-sites 宣告的掛點 `director.move`（回答）；`k.conditions`；M6-netrun-sink 的 `pressure: 'sink'`（路線那一段的區）。
- 不可以做的事：不改核心；不改 dive（`net_site` 的 netrun setup 原樣交過來，dive 不必知道 `fixed`）、deep、colony（群落那一頭寫在 M6-colony 的補充）；不寫 `rg_<id>_origin` 的地圖內容；固定的那幾張不做單向的鏈路、巡邏、看不到的陷阱（W110、W112）；共同的規定見 dev/work/M6-plan.md。

## 新的格式與鍵

- 內容種類 `net_map`（netrun 擁有；內容，不 `overridable`）：

  ```
  { id, name,
    region: net_region 的 id（DC、遮蔽、壓力條、檔案庫的表照它）,
    grade: 1～5, faction?,
    map: special_map 的 id（kind 是 NET_MAP_KINDS 之一；每一張過 fixedNetProblems）,
    foes?: { <圖的 id>: { <f 標記的 id>: { foes: UnitRef[], gate?: true } } },
    trace?: 起始的追蹤度,
    requires?: 條件或條件的陣列,
    route?: { from: 群落（有 colony 的 net_site 的 id）, region: net_region 的 id, layers: 1～3 } }
  ```

  - 圖的 id 不能以 `route_` 開頭（路線那幾層用）。
  - 沒寫在 `foes` 裡的 `f` 照這一區、這一級的一般遭遇抽（和生成的層同一套；最後一張的閘門前那一場照守閘門的抽）。
  - 除了最後一張，每一張都要有 `g`（閘門接下一張）。
  - 載入檢查：上面每一項；`region`、`route.region` 查得到；`route.from` 是有 `colony` 的 `net_site`；`requires` 看得懂；`foes` 的鍵是那一張的 `f`。
- netrun 的 setup 多 `fixed?: <net_map id>`、`route?: true`（前面接路線；只有群落那個入口給）。其餘欄位（`grade`、`faction`、`trace`、`objective`、`where`）照舊，寫了就蓋過 `net_map` 的。
- `NetRun` 多 `fixed?: string`。報告的 `location.subnet: { id: <net_map id>, layer }`。
- `enter_floor` 的 `where` 在固定的那幾張上多 `net: <id>`、`floor: <圖的 id>`；路線上的層照原本的寫法。

## 要做的

1. 內容種類與檢查（`fixed.ts`）。
2. **開一趟**（`start.ts`）：`setup.fixed` 在 → `net_map` 查得到、`requires` 成立（不成立丟 `ActionBlocked`，句子照 `k.conditions.explain`）；層：
   - `setup.route` 而且 `net_map.route` 有寫 → 先照 `route.region` 生成 `route.layers` 層（和一般的層同一套；圖的 id `route_1`……）。
   - 固定的每一張：`analyzeNetSheet` 拿 `graph`、`hidden`（空的）、`safe_path`；`net.foes` 照 `foes` 或抽；`net.controls` 每個 `c` 都是空的（不連到現實）；`net.traps` 空；不放巡邏。
   - 整份照生成的做法開（整筆定義：`sheets` ＝ 路線的層＋固定的每一張的複本；`by: 'netrun'`），`place: { where: 'net', id: <net_map id>, sheets: <固定的那幾張的 id> }`。
   - 換層照 netrun 原本的（走上閘門到下一張）。目標沒寫照 netrun 自己那一趟的預設。
3. **每次進去都重開**（W112）：打過的、拿過的不留；劇情的進度靠任務點的旗標。
4. **三個入口**：
   - 事件：回答 `director.move`：`move { net: id }` 而且 `id` 是 `net_map` → `{ kind: 'netrun', setup: { fixed: id } }`；寫了 `floor`、`at` 回一句「固定子網一律從入口進。」（固定子網從第一張的 `E` 進）；`id` 不是 `net_map` → 不回答。
   - 潛網點：`net_site` 的 `kind: 'netrun'` 的 setup 寫 `{ fixed: id }`，dive 原樣交給 netrun（測試確認，不改 dive）。
   - 群落：M6-colony 的補充。這一張的測試用替身發 `launch`。
5. **任務點**：在固定的那幾張上 `placeOf` 是 `{ where: 'net', id }`、`floor` 從 1 算（路線的層不算）。核心已經會比，這裡只要開的時候給對 `place`。
6. **結束**：照 netrun 原本的（走到出口、登出、拔線、戰敗）；`closeMap` 一起清掉。結束之後人回到哪裡是發起的人的事（群落、潛網點、事件各自處理）。
7. 給畫面的：`netrunView` 多 `fixed`（`net_map` 的名字、第幾張／共幾張；在路線上時是「路上」與還剩幾層）。
8. 不變式（1227～1236）：固定的那幾張的版面逐格等於資料（只有實例的格子補丁會變）；`place.sheets` 不含路線；同一份資料、同一個種子開出來一樣；沒寫 `fixed` 的 netrun 逐位元組照舊。

## 驗收條件（`engine/tests/features/M6-net-maps.test.ts`；測試自帶一個 `net_region`、兩張手畫的網內圖組成的 `net_map`（一張寫了 `foes`、一張靠抽）、一個帶 `route` 的 `net_map` 與一個替身的群落 `net_site`）

- `launch netrun { fixed }`：兩張照資料的版面、從第一張的 `E` 進；`placeOf` 是 `net`、第 1 層；過閘門到第 2 張；`placeMatch({ where: 'net', net, floor: 2 })` 在第 2 張成立、第 1 張不成立。
- 寫了 `foes` 的 `f` 照資料、沒寫的照區抽；同一個種子兩次一樣。
- `route: true`：前面多 `route.layers` 層生成的；在路線上 `placeOf` 是 null；到固定的第一張才成立。
- `requires` 不成立 → 擋下、原因句對。
- 事件 `move { net: <net_map id> }` 開這一趟；`move { net: <網內街區> }` netrun 不回答。
- 潛網點 `net_site` 的 setup `{ fixed }`：原樣開進來（dive 沒改）。
- `fixedNetProblems` 擋下的圖（有 `v`、兩個 `E`）在載入時擋下，句子帶 `net_map` 的 id；圖的 id 以 `route_` 開頭擋下。
- 沒寫 `fixed` 的 netrun：既有的 netrun 測試原樣全過。
- `npx tsc --noEmit` 0 錯；M6-netrun-sink、M6-sites 的測試全過。

## 依賴

M6-sites-core；M6-sites（`director.move` 的宣告）；M6-netrun-sink（都改 netrun，排在它之後；路線那一段的區可能是 `sink`）。

## 完成時回報

改了哪些檔、測試結果、生成的層與固定的層怎麼共用 `build`、固定的層上沒做的節點行為（巡邏、看不到的陷阱、控制節點連到現實）、CYBERSPACE 與 DATA 14.4 要補的（內容種類 `net_map`、`at.net` 認固定子網與 `floor`）、QUESTS 流竄 AI 線 ① 的寫法對不對得上。

### 總指揮補充（使用者 2026-12-03）
- 固定子網允許只有一張、一個房間、沒有閘門（入口＋觸發任務點的那一格；走完那一點就算出口）；流竄 AI 的原點（`rg_<id>_origin`，兩批共 28 條）預設一個房間。
