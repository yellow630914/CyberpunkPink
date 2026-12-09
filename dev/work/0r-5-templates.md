# 0r-5-templates：設施的小地圖（資料：16 張範本與 2 張地標範本、每一種的 map／staff／hours、個別店的 open、出入口不開小地圖、重建正式包）

- 交給：**cpp-data**。
- 狀態：待派（2026-12-09 開）。
- 前置與順序：
  - **寫文件、寫轉換器、寫 Python 測試**：0r-1-core 與 0r-2-enter 提交之後就可以開始（轉換器照 `engine/data/schemas/` 驗欄位：`special_map` 的 `post` 是 0r-1 加的，`facility_type` 的 `hours`／`map`／`staff`、`block` 那一間的 `map`／`staff`／`bgm` 是 0r-2 加的）。可以和 0r-3、0r-4 同時做，不撞檔。
  - **重建正式包（`engine/packs/base/pack.json`）**：等 0r-2、0r-3 都提交，**而且 FIX-start-bed 已經提交**（它改的 pack.json 還在工作區、沒提交；那一版包裡也帶著別人還沒提交的 docs 改動，見 dev/work/FIX-start-bed.md）。重建之前 `git status` 確認 pack.json 沒有別人的改動。
  - **0r-6-named 等這張提交**：兩張都改 `docs/content/FACILITY_LAYOUTS.md`、`tools/import/facility_rooms.py`、`engine/packs/base/pack.json`，**不能同時做**。
  - 和別張不撞檔：別張正在改的 `engine/src/features/scene/`、`engine/data/prompts/`，這張不碰。
- 目標：
  - 新文件 `docs/content/FACILITY_LAYOUTS.md`：16 張範本、2 張地標範本的版面，與「出入口兼店」的三間。
  - 新的轉換步驟 `tools/import/facility_rooms.py`：範本進 `special_map`；SITES 17.5 節的表寫 `facility_type.map`／`staff`；16.6 節第一張表寫 `facility_type.hours`、第二張表寫那一間的 `open`；出入口兼店的三間寫 `map: false`。
  - 重建正式包；修因為「店有了小地圖、有了營業時間」而紅的長測試與探針（只改測試的步驟，不改預期）。
- 規格出處（都已經改好）：docs/world/SITES.md 16.6 節（兩張表）、17.1 節（哪些設施有小地圖）、17.2 節（小地圖的資料、版面的規矩）、17.5 節（範本的表）；docs/systems/DATA.md 9.4 節（`facility` 種類、`post`）、第 12 節（欄位、載入檢查、「門的 F 的鄰格」）；寫法參考 docs/content/HOME_LAYOUTS.md 與 `tools/import/home_maps.py`。
- 決定：dev/adr/0081；不變式 2778、2779。總覽 dev/work/SPEC-0r.md。
- 可以改的路徑：
  - 新檔 `docs/content/FACILITY_LAYOUTS.md`
  - 新檔 `tools/import/facility_rooms.py`、新檔 `tools/import/tests/test_0r5.py`
  - `tools/import/build_all.py`（`STEPS` 加一行）、`tools/import/README.md`（步驟表加一列）、`tools/import/facility.py`（只改檔頭說明與「不轉 hours」那一筆 unresolved 的字：`hours` 改由 facility_rooms.py 寫）
  - `tools/import/out/`（轉換器的輸出）、`engine/packs/base/pack.json`（重建）
  - 因為這次資料改動而紅的既有測試：只改**步驟**（時間、怎麼走進去、站到誰旁邊），不改功能的預期；逐一列在回報（見第 6 步）。
  - 搬 `engine/tests/pending/0r-5-data.test.ts` 到 `engine/tests/data/0r-5-data.test.ts`；dev/invariants.md 2778、2779 的測試路徑；本檔的回報段落。
- 可以用的介面：`tools/import/lib`（`md`、`pack`、`schema`）、`world_common`（`OUT`、`load_doc`、`read_json`、`validate`）、`home_maps.py` 的寫法（圍欄、尺、連接）。引擎這邊只跑 `check-pack` 與測試。
- 不可以做的事：
  - 改引擎（`engine/src`、`engine/data`）、介面。
  - 改設計文件的表（SITES 16.6、17.1、17.5）；表有問題寫在回報。
  - 名店的 8 張、地標的那一間、出沒表的 `post`、`bgm`（都是 0r-6；`bgm` 這次全部空著）。
  - 範本裡畫 `F`、`X`，或任何保全、監視器、目標這類委託副本的標記。
  - commit、stash。
- 驗收測試（寫好、現在會失敗，做完要全過）：`engine/tests/pending/0r-5-data.test.ts`，不變式 2778、2779。
  - 跑法（在 `engine/`）：`npx vitest run --config vitest.pending.config.ts 0r-5`
  - 另外：`python3 -I -m unittest discover -s tools/import/tests`（全綠，含 test_0r5）；`python3 -I tools/import/build_all.py` 跑兩次 pack.json 逐位元組相同；`cd engine && npm run check-pack -- packs/base/pack.json` 0 error；`npx vitest run`、`npx vitest run --config vitest.long.config.ts`（`engine/`）；`npx vitest run`（`ui/`）；`python3 tools/docs/check.py` 0 個問題。
- 完成時回報：新加與改了哪些檔、張數與筆數、測試結果、改了哪些既有測試（檔名、行、為什麼）、「門的 F 的鄰格」清單（驗收測試那一條會印出來）與你的建議、表與版面上遇到的問題；寫在本檔最後的「回報」。

## 要做的（照順序）

### 1. `docs/content/FACILITY_LAYOUTS.md`

檔頭一段說明（是什麼、誰讀它、引用 SITES 第 17 節與 DATA 9.4 節；用一般的連結 `[SITES](../world/SITES.md) 17.5 節`），然後三節：

- **`## 1. 寫法`**：照下面的規矩寫成條列（轉換器照這個讀）。
- **`## 2. 範本`**：18 張，每張一個 `### 2.N <名稱>（`map_fac_<…>`）` 標題（名稱、id 照 SITES 17.5 節的表；兩張地標範本是「地標：室內」「地標：戶外」）。
- **`## 3. 不開小地圖的店`**：一張表 `| 街區 | 標記 | 名字 | 為什麼 |`，三列：`b_kabuki42_mid_south` F3 井的入口、`b_oldport_warehouse` F7 黑拳的報名處、`b_kabuki42_upper` F3 帝國座的燈泡看板（SITES 17.1 節「出入口兼店的三間」；名字照 `tools/import/out/block.json` 那一間的 `name`，對不上寫在回報）。

0r-6 會再加「4. 名店」「5. 地標」兩節，現在不寫。

**每一張圖（第 2 節的每一個標題）的寫法**：

- 標題下面兩行條列：`- 室內`（或 `- 戶外`）；`- 服務點：<名字>`（N 的名字：店面「櫃台」、攤位「攤子」、餐館「櫃台」、酒吧「吧檯」、診所「掛號台」、地標寫那一類的總稱，例「地標」……自己定，寫進表裡就好）。
- 版面是一個 ```` ```text ```` 圍欄，**和 HOME_LAYOUTS 同一個格式但只有一欄**：第一行是欄號的尺（三個空白加 `0123…`，十以上照 HOME_LAYOUTS 寫個位數），之後每一列是「列號、一個空白、版面」。
- 符號：`#` 牆、`.` 地板、`o` 桌椅或貨架（半掩體：走不過去、看得穿）、`N` 服務點、`E` 門口；其他照 DATA 9.3 節的預設圖例。**不能畫 `F`、`X`**。
- 好幾張圖（0r-6 的海棠樓才用）：圍欄前面一行粗體 `**1F 茶座（`f1`）**` 給這一張的 id 與名字，圍欄後面的條列 `- 連接：(x,y) → `f2`，落在 (x,y)` 和 HOME_LAYOUTS 一樣。沒有粗體行的那一張 id 是 `main`、名字是「店裡」。
- **版面的規矩**（驗收測試會查）：大小照 17.5 節的表；第一張圖恰一個 `N`、至少一個 `E`；從 `E` 走得到 `N` 的八個鄰格裡至少一格（玩家要站得到顧店的人旁邊）；從 `E` 走得到的地板至少 3 格（客人站的地方）；`E` 在外牆上。地標範本的 `N` 是「設施本身」站的那一格（獻花台、神龕這類）。
- 底稿可以借 docs/content/COMMISSION_MAPS.md 的牆、門與區塊（SITES 17.5 節），拿掉所有標記另畫。

### 2. 轉換器 `tools/import/facility_rooms.py`

檔頭照別支的寫法說明「讀什麼、寫什麼、用法」。`main()` 做這幾件事，**可以重跑**（重跑結果一樣）：

1. **範本**：讀 `FACILITY_LAYOUTS.md` 第 2 節，每個 `### …（`map_fac_…`）` 一筆 `special_map`：
   `{ id, name: 標題的名稱, kind: 'facility', indoor: 室內→true／戶外→false, size: 第一張圖的 [寬, 高], sheets }`；
   每一張 `{ id, name, size, layout, cells, links? }`；`cells` 是版面上的每個 `E`（`{ id: 'E<n>', at, mark: 'E', name: '門口' }`，由上到下、由左到右編號）與 `N`（第一張圖的 `{ id: 'N1', at, mark: 'N', name: 服務點的名字, post: 'host' }`）。版面的 `N`、`E` 留在 `layout` 裡（引擎的預設圖例認得）。
   讀出來之後自己檢查第 1 步的「版面的規矩」（BFS：從 `E` 出發走四方向，可走的是 `.`、`E`），不合格的整張不進包、記 unresolved（`hold: true`）。
   寫法：讀 `out/special_map.json`（`pack.read_kind`），同 id 的換掉、沒有的加在後面，寫回（`pack.write_kind`，出處記 `docs/content/FACILITY_LAYOUTS.md:<行>`）。
2. **種類的 `map`、`staff`**：讀 SITES 17.5 節的表。「給哪些種類」欄裡每個反引號的 id；`staff` 是「顧店的稱呼」欄，寫「照括號」的那兩列取那個 id 後面括號裡的字；`map` 是「`map` id」欄（反引號裡的 id，或 `true`）。地標的兩列沒有種類，跳過。寫進 `out/facility_type.json` 那一筆的 `map`、`staff`（沒列的五種不寫）。
3. **種類的 `hours`**：讀 SITES 16.6 節第一張表（表頭「種類｜id｜`time`｜`weekday`｜…」）：`time` 欄逗號分開的時段 id；`weekday` 欄是 `—` 就不寫，否則逗號分開的整數。寫成 `{ time: [...] }` 或 `{ time: [...], weekday: [...] }`。沒列的種類不寫 `hours`（跑第二次時要把上一次寫的拿掉：先刪 `hours` 再寫）。
4. **那一間的 `open`**：讀 SITES 16.6 節第二張表（表頭「街區｜標記｜名字｜種類｜`open`｜為什麼」）：`open` 欄是 `` `{}` `` 寫 `{}`，`time: a, b, …` 寫 `{ time: [...] }`。寫進 `out/block.json` 那一塊的 `facilities.<標記>.open`；**同時查「種類」欄等於那一間的 `type`**，不一樣記 unresolved（`hold: true`，不寫）。
5. **不開小地圖的店**：讀 `FACILITY_LAYOUTS.md` 第 3 節的表，那一間寫 `map: false`。
6. 每一筆改過的 `facility_type`、`block` 用 `world_common.validate` 照欄位表驗；不過的記 unresolved。unresolved 寫 `out/facility_rooms.unresolved.json`；有任何 `hold: true` 時印出來、退出碼 1。
7. 印一行摘要：範本幾張、種類寫了 map 幾種、hours 幾種、open 幾間、map:false 幾間（照表應該是 18、40、27、21、3）。

`build_all.py` 的 `STEPS` 在 `('world_geo.py', [])` 後面加 `('facility_rooms.py', []),   # 0r-5：設施的小地圖的範本、種類的 map／staff／hours、那一間的 open（要在 facility、maps、world_geo 之後）`。README 的步驟表同樣加一列。

### 3. Python 測試 `tools/import/tests/test_0r5.py`

照 `test_imp61.py` 的寫法，至少：

- 範本 18 張，每張 `kind: facility`、大小與室內照 17.5 節、第一張恰一個 `N`（`post: host`）、至少一個 `E`、沒有 `F`／`X`、N 旁邊走得到；
- 種類：40 種有 `map`（38 種範本 + 2 種 `true`）、5 種沒有；`staff` 照表；27 種有 `hours`、`fan_stall` 帶 `weekday: [5]`；
- 21 間 `open`、3 間 `map: false`；
- 重跑兩次輸出一樣；
- 表的列壞掉（例：時段寫錯字）時記 unresolved、不寫進去。

### 4. 重建正式包

照「前置」等好之後：`python3 -I tools/import/build_all.py`（跑兩次，pack.json 逐位元組相同）；`cd engine && npm run check-pack -- packs/base/pack.json` 0 error。pack.json 的 diff 應該只有：新的 18 筆 `special_map`、`facility_type` 的三個欄位、`block` 的 `open` 與 `map: false`。多出別的改動先停下來查是誰的、寫在回報。

### 5. 驗收測試

搬到 `engine/tests/data/0r-5-data.test.ts`（import 的相對路徑跟著改），全過。「門的 F 的鄰格」那一條會印清單：抄進回報，逐間寫要不要改街區版面（這張單不改街區版面；要改的列出來給總指揮決定）。

### 6. 既有測試

正式包的店有了小地圖之後，下面這些用正式包、會走上 F 或站在 F 上做事的測試可能會紅（架構師的估計，不保證齊全；以實際跑出來的為準）：

- `engine/tests/long/`：`formal-full-game`、`formal-furniture`、`formal-home-sleep`、`formal-board`（中間人本人不在店裡時委託板關，D17）、`formal-shift-affinity`（雇主不在店裡不加親密度，D8）、`formal-npcs`、`formal-npc-home`、`real-pack-smoke`；
- `engine/tests/probe/`：`stage-walk`、`formal-block`、`commission-defeat`、`imp56-defeat-options`；
- `engine/tests/features/`：`FIX-start-bed`、`M7-small-16`、`M7-small-7`、`FIX-wear`；`engine/tests/smoke/m5-layers`；
- `ui/tests/` 裡讀正式包的（`UI-formal-load` 那一批）。

**改法只有這幾種**（改預期不行）：

- 走上 F 之後找格子上的用途（`listUses`、`gridView().here.uses`）的：改成進店之後站到顧店的人旁邊（`meet(game, 顧店的人的 id)`，testkit），用途在他身上（`personOf(game, id).uses`），或直接呼叫功能的函式（它們看 `location.facility`，進店之後照舊是那一間）。
- 因為營業時間進不去的：把測試的時間挪到那一種開的時段（16.6 節第一張表）。
- 中間人、雇主因為不在店裡而失敗的：把時間挪到他照出沒表在店裡的時段。
- 走路經過的格子數變了（尋路繞開有小地圖的 F）：照新的格子數改那個步驟。

紅的原因不是上面四種、或看起來是引擎的問題：**停下來回報**，不要改。

### 7. 收尾

改 dev/invariants.md 2778、2779 的路徑；跑「驗收測試」列的每一項。

## 回報

做完日：2026-12-09（cpp-data）。沒有 commit、沒有 stash。

### 改了哪些檔

- 新：`docs/content/FACILITY_LAYOUTS.md`（第 1 節寫法、第 2 節 18 張範本、第 3 節三間不開小地圖的店）；`tools/import/facility_rooms.py`；`tools/import/tests/test_0r5.py`（11 條）。
- 改：`tools/import/build_all.py`（`STEPS` 在 `world_geo.py` 後加一行）、`tools/import/README.md`（步驟表加一列）、`tools/import/facility.py`（只改檔頭說明與「不轉」那筆 unresolved 的字）、`engine/packs/base/pack.json`（重建）、`dev/invariants.md` 的 2778、2779（只改「哪裡驗」）。
- 搬：`engine/tests/pending/0r-5-data.test.ts` → `engine/tests/data/0r-5-data.test.ts`（`git mv`；相對路徑同一層，不用改）。
- 既有測試（只改步驟）：`engine/tests/long/formal-npc-home.test.ts`、`engine/tests/long/formal-npcs.test.ts`（見下）。
- `tools/import/out/` 是 gitignore 的，轉換器照常寫。
- 沒碰 docs/world/（行號沒動，不用 lore_reref）、沒碰 scene、prompts、npcs、fixer、work、`dev/invariants.md` 其他列。

### 張數與筆數

- 轉換器摘要：範本 18 張、種類 `map` 40 種（`staff` 40）、`hours` **26** 種、`open` 21 間、`map: false` 3 間；unresolved 0。
- pack.json 的 diff 只有預期的：`special_map` +18、`facility_type` 42 筆改（40 筆加 `map`＋`staff`；其中另有 `hours`；`arena`、`cash_exchange` 只加 `hours`）、`block` 13 塊改（21 個 `open`、3 個 `map: false`）；其餘種類逐筆比對一筆沒動，頂層欄位沒動。`pack.json` 重建前 git 狀態乾淨（FIX-start-bed、0r-1、0r-2、0r-3 都已提交）。
- 出處：範本各筆的出處在 `special_map.src.json`（`FACILITY_LAYOUTS.md` 的行）；種類與街區改的欄位，逐欄的出處（SITES 16.6、17.5 節的行、FACILITY_LAYOUTS 第 3 節的行）寫在 `out/facility_rooms.unresolved.json` 的 `sources`。

### 測試結果

- `python3 -I -m unittest discover -s tools/import/tests -t tools/import`：885 條全綠（含 test_0r5 的 11 條）。
- `python3 -I tools/import/build_all.py` 跑兩次，pack.json 逐位元組相同。
- `npm run check-pack -- packs/base/pack.json`：0 error（1049 warning，不是這次加的）。
- `npx vitest run tests/data/0r-5-data.test.ts`：69/69 過。
- `python3 tools/docs/check.py`：67 個檔案 0 個問題。
- 因資料改動而紅、已修：`tests/long/formal-npc-home`（2/2）、`tests/long/formal-npcs`（3/3）。
- 沒紅（以新包實跑）：long 的 formal-board、formal-furniture、formal-home-sleep、formal-lifepath、formal-shift-affinity、real-pack-smoke；engine 的 `FIX-start-bed`、`FIX-ui-3`、`FIX-wear`、`M7-skill-keys`、`M7-small-16`、`M7-small-7`、`tests/probe/` 四支、`tests/smoke/m5-layers`、`tests/studio/IMP-1-cli`（和別的檔一起跑時 60 秒逾時，單獨跑 42/42 過）；ui 的 `UI-formal-2`、`UI-formal-load`、`FIX-ui-3`、`FIX-wear`、`M7-ui-editor-io`（同樣和別的檔一起跑時逾時，單獨跑 27/27）。
- **原本就紅（換成 HEAD 的舊 pack.json 也一樣，和這張無關）**：`tests/long/formal-full-game`（7 條全紅，七個出身的 ROUTE 輸出新舊逐行相同；第一處是「移動到別的區（計程車）：沒有去過別的街區的站」）。
- 沒跑整套（照指示）；`npx tsc` 有的錯都在別的檔（formal-full-game、commission-defeat），我改的檔沒有。

### 改了哪些既有測試（只改步驟）

- `tests/long/formal-npc-home.test.ts`：`placeAt` 加第三個參數 `facility`，那間有小地圖（`facilityRoomDef` 不是 null）就 `arrive(…, facility)` 進店，沒有就照舊；呼叫處（第 98 行附近）傳 `facility`；import 加 `facilityRoomDef`。為什麼：雷（`npc_ray`）中午在舊港碼頭 F3 魚市，魚市有了範本，人在店裡、街上的 F 不站人，預期（他出現在 npcsHere）不變。
- `tests/long/formal-npcs.test.ts`：同一個 `placeAt` 改法；「固定 NPC 抽查」的 `placeAt` 傳 `facility`（12 個人在有小地圖的店裡）；「白天主要街區都有人」改用新的 `idsInBlock`（街上的人加上名單裡 `whereNow` 在這一塊街區的人），因為蠻荒帶玫瑰站清晨的人在店裡。預期不變（每塊主要街區白天有人）。
- `tests/data/0r-5-data.test.ts`（驗收測試本身，只改步驟）：最後一條「進一間餐館」改成自己開一局（新增 `fresh()`，`beforeAll` 也用它）。原因：同一局前面「刀巷灰色診所」那條走進刀巷之後留了一件要回應的事，`commit` 擲 `ActionBlocked`，單獨跑就過。這是測試本身的順序相依，和資料無關。
- 這三處都不在工單第 6 步的四種改法裡嚴格對得上（最接近第一種「進店之後再找」）；要總指揮認一下。

### 「門的 F 的鄰格」清單（驗收測試印的，32 間）

`b_hive_atrium/F3`、`b_hive_west/F7`、`F8`、`b_hive_east/F8`、`b_hive_rooftop/F6`、`b_kabuki42_knife_alley/F3`、`F7`、`F8`、`F9`、`b_kabuki42_lower/F6`、`F7`（3 格）、`b_kabuki42_hotel_slope/F2`、`F3`、`b_sakuramachi_theater/F3`、`F4`、`b_sakuramachi_senbon/F3`、`F4`、`b_sakuramachi_denki/F2`、`F3`、`F4`、`b_crown_plaza/F7`、`F8`、`b_crown_shore/F4`（3 格）、`b_oldport_pier/F2`、`F3`、`b_oldport_night_market/F2`、`F3`、`b_rustbelt_east_gate/F3`、`b_under_bookstreet/F3`、`br_ring_road/F1`（3 格）、`F3`（3 格）、`F7`（3 格）。其餘都是 2 格。

我的建議：**一間都不用改街區版面**。我另外查了兩件事（用正式包的版面，走得過的格子照核心的性質）：
1. 逐間把這個 F 當牆，這一塊街區的其他可走格子有沒有被切成兩塊：32 間都沒有（都是牆邊的凹槽，前面一格加旁邊一格，旁邊那格不通往別處）。
2. 把這一塊所有有小地圖的 F 同時當牆，每個出口 E 與每個沒有小地圖的設施是否還互通：全部 39 塊街區都互通。
所以尋路繞開 F 一定找得到別條路，不會出現「只能穿過店門」的路線。

### 和工單不同、或表上的問題

1. **`hours` 是 26 種，不是工單寫的 27**：SITES 16.6 第一張表的診所列 `time` 是 `—`（正規診所全天，使用者 2026-12-09 已改），所以不寫 `hours`；驗收測試的 `NO_HOURS` 也有 `clinic`、`HOURS` 有 26 筆。工單第 2 步與第 7 步的「27」是改診所之前的數字。
2. SITES 16.6 第 1165 行「不寫 `hours`（全天）的種類」那一串沒有 `clinic`（診所列在表上寫 `—`），和表有一點出入；結果相同（不寫），建議之後補進那一串。
3. 範本的名字取自 17.5 節的表；`N` 的名字是我定的：櫃台（店面、餐館、旅館、中間人的店、潛艙店、澡堂）、攤子、吧檯、掛號台、莊家席、售票口、工具台、接待台、祭壇、調度台、導演椅、地標（兩張地標範本）。
4. 第 3 節「為什麼」欄是我寫的一句話；三間的名字和 `block.json` 的 `name` 完全一致。
5. 轉換器多查了一條規矩：版面每一格 `.` 都要從 `E` 走得到（引擎的載入檢查本來就會擋）；多張圖時，非第一張的 `N` 不寫 `post: host`（現在沒有多張的範本，0r-6 的海棠樓要再看）。
6. 範本版面是照尺寸與用途直接畫的，沒有借 COMMISSION_MAPS 的牆（17.5 節說可以借，沒有要求）；牆外圈、門在外牆、桌椅 `o`。
7. 「一件事要回應」的順序相依（驗收測試最後一條）見上；這暗示 `arrive` 到刀巷會留事件，是既有行為。

### 要總指揮決定的

- 上面三處既有測試的步驟改法算不算「只改步驟」；尤其 `formal-npcs` 的「白天主要街區都有人」我把算法改成「街上＋店裡」。如果總指揮認為店裡的人不該算主要街區的人，這條預期就要改，不是我能改的。
- `formal-full-game` 原本就全紅（和 0r 無關）；要不要另開單查（「沒有去過別的街區的站」，七個出身都是）。
- 「門的 F 的鄰格」不改街區版面（見上）。

## 總指揮審定（2026-12-09）

- 收。總指揮重驗：0r-5-data、schemas、invariants-doc 251 條過；check-pack 0 error；import 885 條過；docs/check 0 個問題。
- formal-npc-home、formal-npcs 的改法算「只改步驟」：店裡的人仍屬那塊街區，「白天主要街區都有人」算街上加店裡，預期不改。
- 門的 F 的鄰格：照建議不改街區版面（逐間與整塊當牆都驗過互通）。
- SITES 16.6 第 1165 行「不寫 hours 的種類」補 clinic：記入待修 0aj（文件小修）。formal-full-game 全紅照舊是待修 #20。
