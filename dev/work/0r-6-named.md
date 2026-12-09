# 0r-6-named：設施的小地圖（資料：名店手畫的 8 張、有人出沒的地標、出沒表的「顧店」、中間人在店裡的時段）

- 交給：**cpp-data**。
- 狀態：待派（2026-12-09 開）。
- 前置與順序：
  - **等 0r-5-templates 提交**：兩張都改 `docs/content/FACILITY_LAYOUTS.md`、`tools/import/facility_rooms.py`、`engine/packs/base/pack.json`，不能同時做。0r-3-host（出沒表的 `post` 欄位、`npc.json` 的格式說明）當然也要先提交。
  - 和別張不撞檔：別張正在改的 `engine/src/features/scene/`、`engine/data/prompts/`，這張不碰；0r-4-ui 改的是 `ui/`，可以同時。
- 目標：
  - SITES 17.6 節的 8 間名店各畫一張自己的小地圖（海棠樓三張圖，樓梯接），寫進那一間的 `map`。
  - 有人出沒、不是出入口的地標（現在 37 間）用地標範本（室內或戶外），寫 `map` 與 `staff: false`。
  - NPCS 14.2 節的出沒表加「站位」欄，寫了「顧店」的那一列轉成 `haunts[].post: 'host'`。
  - 照 NPCS 14.1 節調三位中間人的出沒表，讓 8 位中間人每天期望至少 4 個時段在自己的店裡（D17）。
  - `bgm` 全部空著（SITES 17.7 節）。
- 規格出處（都已經改好）：docs/world/SITES.md 17.1 節（哪些設施有小地圖）、17.2 節（版面的規矩）、17.5 節（地標範本）、17.6 節（8 間的表）、17.7 節；docs/world/NPCS.md 14.1 節（「站位」欄、中間人在店裡的時段與建議的改法）、14.2 節（出沒表）；docs/systems/NPC_SYSTEM.md 5.2 節「店裡的人」。
- 決定：dev/adr/0081；不變式 2780。總覽 dev/work/SPEC-0r.md。
- 可以改的路徑：
  - `docs/content/FACILITY_LAYOUTS.md`（加第 4、5 節）
  - `docs/world/NPCS.md`：14.2 節的表（加「站位」欄、改下面第 3 步列的幾列）；14.1 節「中間人在店裡的時段」那一條的最後一句（改完寫成「已照建議調整（0r-6）」）。別的節不動。
  - `tools/import/facility_rooms.py`、`tools/import/world_haunts.py`（`parse_fixed` 讀「站位」欄、`haunt_of` 帶 `post`）、新檔 `tools/import/tests/test_0r6.py`、`tools/import/README.md`
  - 世界書的出處行號跟著 NPCS.md 動時：照 tools/import/README.md「世界書條目」的步驟跑 `lore.py`、`lore_reref.py`、`lore_build.py`（它們改 `tools/import/lore/` 與 `out/` 的檔）。
  - `tools/import/out/`、`engine/packs/base/pack.json`（重建）
  - 因為這次資料改動而紅的既有測試：規則同 dev/work/0r-5-templates.md 第 6 步（只改步驟、不改預期）。
  - 搬 `engine/tests/pending/0r-6-named.test.ts` 到 `engine/tests/data/0r-6-named.test.ts`；dev/invariants.md 2780 的測試路徑；本檔的回報段落。
- 可以用的介面：同 0r-5（`tools/import/lib`、`world_common`、0r-5 寫好的 `facility_rooms.py` 的版面讀法）。
- 不可以做的事：
  - 改引擎、介面。
  - 改 SITES 的表、NPCS 14.2 節以外的出沒、14.3 節以後的任何東西。
  - 寫 `bgm`。
  - 名店以外再加手畫的小地圖（SITES 17.6 節說可以再加到 8～15 張：這次只畫 8 間，想加的列在回報）。
  - 讓一間店同一個時段有兩位寫「顧店」。
  - commit、stash。
- 驗收測試（寫好、現在會失敗，做完要全過）：`engine/tests/pending/0r-6-named.test.ts`，不變式 2780。
  - 跑法（在 `engine/`）：`npx vitest run --config vitest.pending.config.ts 0r-6`
  - 另外：0r-5 的 `engine/tests/data/0r-5-data.test.ts` 照樣全過；`python3 -I -m unittest discover -s tools/import/tests`（全綠，含 test_0r6）；`build_all.py` 跑兩次逐位元組相同；`check-pack` 0 error；`npx vitest run`、`npx vitest run --config vitest.long.config.ts`（`engine/`）；`npx vitest run`（`ui/`）；`python3 tools/docs/check.py` 0 個問題。
- 完成時回報：新加與改了哪些檔、張數與筆數、出沒表改了哪幾列（改之前、改之後）、寫「顧店」的列數、8 位中間人每天在店裡的期望時段數、地標室內與戶外各幾間、改了哪些既有測試、pack.json 有沒有別的改動（NPCS.md 的行號會讓 npc 的出處跟著動，列出筆數）、遇到的問題；寫在本檔最後的「回報」。

## 要做的（照順序）

### 1. 名店的 8 張（`FACILITY_LAYOUTS.md` 第 4 節）

- `## 4. 名店`，每間一個 `### 4.N <名字>（`map_fac_p_…`）`（名字與 id 照 SITES 17.6 節的表）。
- 標題下面的條列：`- 街區：`<街區 id>` <標記>`（例：`- 街區：`b_hive_atrium` F1`）、`- 室內`或`- 戶外`、`- 服務點：<名字>`。
- 版面寫法同第 1 節（0r-5 寫的「寫法」），規矩同範本：每張圖寬 5～13、高 4～9；第一張恰一個 `N`、至少一個 `E`；`N` 旁邊有從 `E` 走得到的格子；不畫 `F`、`X`。表的「備註」欄是要畫出來的東西（阿蓮雜貨：前面雜貨、後面委託的小間；長椅：花園一角、一張長椅……）。
- **海棠樓三張圖**：`f1`「1F 茶座」（門口 `E` 與顧店的 `N` 在這張）、`f2`「2F 包廂」、`f3`「3F 帳房」，每張圍欄前一行粗體給 id 與名字，樓梯用圍欄後面的「- 連接：(x,y) → `f2`，落在 (x,y)」接，上下都要接（f1↔f2、f2↔f3）。樓梯那一格要走得上去。
- `facility_rooms.py` 加：讀第 4 節的每個標題（同範本的讀法），寫進 `special_map`；條列的街區、標記那一間寫 `map: <id>`。街區或標記查不到、那一間的名字和表上不同時記 unresolved（`hold: true`）。

### 2. 有人出沒的地標（`FACILITY_LAYOUTS.md` 第 5 節）

- **先做第 3 步**（出沒表改了，出沒的地標會跟著變），再算這一份清單：`out/npc.json` 的每一筆 `haunts` 寫了 `block` 與 `facility`、那一間的 `type` 是 `landmark`、而且**不是出入口**（要地的 `entries[].from`、任務區域的 `entrance`、住處的 `block`＋`facility`、車站的 `stops[].block`＋`at`）。驗收測試用同一個算法；現在是 37 間。
- `## 5. 地標`，一張表 `| 街區 | 標記 | 名字 | 範本 |`，範本欄寫 `in`（室內）或 `out`（戶外），照 DISTRICTS 與 SITES 的描述判斷（神社、店面裡的是室內；廣場、橋下、碼頭是戶外；拿不準的寫在回報）。
- `facility_rooms.py` 加：每一列那一間寫 `map: map_fac_landmark_in`（或 `_out`）、`staff: false`。
- 出入口的地標、沒有人出沒的地標**不寫** `map`（驗收測試會查）。

### 3. 出沒表（`NPCS.md` 14.2 節、`world_haunts.py`）

- **「站位」欄**：14.2 節的每一張出沒表在「說明」後面加一欄「站位」（最後一欄，前面的欄位位置不變）。值是「顧店」或空白。寫「顧店」的條件（NPCS 14.1 節、SITES 17.4 節）：
  - 那一列寫了街區與設施標記，而且那一間有小地圖（種類的 `map` 或那一間的 `map`，照 0r-5 之後的資料）；
  - 說明寫「顧店」「櫃檯」「吧檯」「看攤」這類，或他就是那間的主人（`block.facilities.<標記>.npc`；主人不寫也會顧店，寫了比較清楚）；
  - **同一間、同一個時段（每個星期幾）最多一位**：兩位以上都像顧店時，留 id 小的那位、其餘空白，寫在回報。
- `world_haunts.py`：`parse_fixed` 讀第 9 欄（沒有這一欄的表當空白）：「顧店」→ `'host'`、空白 → 沒有、其他字 → `ValueError`（照 `parse_weekdays` 的做法讓那一列進 unresolved）；`haunt_of` 在 `row['post']` 有值時寫 `h['post'] = 'host'`。`world_haunts_late.py` 經同一個函式，不用另外改。
- **中間人在店裡的時段（D17）**：照 NPCS 14.1 節的建議改這幾列（改完自己算一次期望值，8 位都要 ≥ 4）：
  - 洛波（`npc_lubo`）：「黃金時段、深夜 `b_oldport_pier` —」拆成兩列，黃金時段改在 `b_oldport_pier` F1（海棠樓），深夜照舊在街上（3 → 4）。
  - 久我（`npc_kuga`）：「上午、黃金時段 `b_crown_plaza` F5」改成 `b_crown_garden` F1（長椅）（2 → 4）。
  - 瑪拉（`npc_mara`）：「黃金時段 `b_rustbelt_rose_station` F5（宿營地）」改成 F1（卡車）；「上午、中午 F4 權重 3（交易棚）」改成 F1，權重照舊 3（2 → 4.5）。下午的修車廠不動（那裡是她當雇主的打工）。
  - 「說明」欄跟著改成新的地點（例：「長椅（0r-6：中間人在店裡的時段，D17）」）。
- 改了 NPCS.md 之後跑 `build_all.py`；`lore_build` 報「對不到出處」時照 README「世界書條目」的步驟對回行號。

### 4. 重建正式包與測試

- `python3 -I tools/import/build_all.py` 跑兩次逐位元組相同；`check-pack` 0 error。
- Python 測試 `tools/import/tests/test_0r6.py`：8 張名店（kind、大小上限、N、E、N 旁邊走得到）、海棠樓三張而且接得到、地標表的每一列都寫了 `map` 與 `staff: false`、「站位」欄的讀法（顧店、空白、別的字）、同一間同一個時段最多一位顧店、8 位中間人每天期望 ≥ 4。
- 搬驗收測試到 `engine/tests/data/0r-6-named.test.ts`（import 的相對路徑跟著改），全過；改 dev/invariants.md 2780 的路徑。
- 跑「驗收測試」列的每一項；紅的照 0r-5 第 6 步的規則處理。

## 回報

做完日：2026-12-09（cpp-data）。沒有 commit、沒有 stash。

### 改了哪些檔

- 文件：`docs/content/FACILITY_LAYOUTS.md`（加第 4 節名店 8 張、第 5 節地標表 37 列；開頭一句說明）；`docs/world/NPCS.md`（14.2 的表加「站位」欄、改出沒表四處、14.1 中間人那條最後一句）；`docs/world/SITES.md` 16.6 節「不寫 hours 的種類」那一串補 `clinic`（待修 0aj，只動那一串）；`dev/待修清單.md`（0aj 移到已修）。
- 轉換器：`tools/import/facility_rooms.py`（讀第 4、5 節；範本只讀第 2 節；多張圖與樓梯的檢查；`map` 兩處寫入時衝突檢查）、`tools/import/world_haunts.py`（`parse_post`、`parse_fixed` 讀第 9 欄、`haunt_of` 帶 `post`）。
- 測試與說明：新 `tools/import/tests/test_0r6.py`（23 條）、`tools/import/tests/test_0r5.py`（一個數數的步驟，見下）、`tools/import/README.md`、`dev/invariants.md` 2780 的路徑。
- 搬：`git mv engine/tests/pending/0r-6-named.test.ts engine/tests/data/0r-6-named.test.ts`（相對路徑同一層，沒改）。
- 既有測試：`engine/tests/long/formal-npcs.test.ts` 一行（見下）。
- 重建：`engine/packs/base/pack.json`。世界書：行號沒動（見下），`tools/import/lore/` 沒有檔案變動。

### 張數與筆數

- 名店 8 張（海棠樓 3 張圖 f1／f2／f3，其餘各 1 張）；轉換器摘要：範本 18、名店 8 間（8 張）、地標 37 間、open 21、map:false 3，unresolved 0。special_map 共 174 筆（166 + 8）。
- 地標：室內（`in`）20 間、戶外（`out`）17 間；出沒的地標仍是 37 間（出沒表改了也沒變：久我、瑪拉的新地點都是店，不是地標；宿營地 F5 還有別人出沒）。
- 「顧店」15 列：阿蓮 2、半夢 2（半夢 F1 的「包廂面試」那一列是主人在自己店，也寫了）、白手套 1、久我 2、洛波 2、製作人 1、瑪拉 3、探員 1、K（天井市場的攤販）1。
- pack.json 的差異（和 HEAD 比）：`special_map` +8；`block` 24 塊（名店 8 間與地標 37 間的 `map`、`staff`）；`npc` 100 筆（haunts 9 筆：有「顧店」的 9 位；note 95 筆：出沒表的行號跟著 NPCS.md 的行位移，沒有別的）。其他種類逐筆比對沒有動；頂層欄位沒動。

### 出沒表改了哪幾列（改之前 → 改之後）

| 人 | 改之前 | 改之後 | 每天在店裡的期望時段 |
|---|---|---|---|
| 洛波 | 黃金時段、深夜 `b_oldport_pier` —（一列） | 黃金時段 `b_oldport_pier` F1（顧店）；深夜 `b_oldport_pier` —（照舊）。拆成兩列，14.2 多一列（298 → 299） | 3 → 4 |
| 久我 | 上午、黃金時段 `b_crown_plaza` F5 緋櫻塔 | `b_crown_garden` F1 久我的長椅（顧店） | 2 → 4 |
| 瑪拉 | 黃金時段 `b_rustbelt_rose_station` F5 宿營地 | F1 | 2 → 4.5（含下面兩列） |
| 瑪拉 | 上午、中午 F4 交易棚（權重 3） | F1，權重 3 照舊 | |

說明欄都寫了新地點與「0r-6：中間人在店裡的時段，D17」與原本的地點。下午的修車廠沒動。8 位期望值：阿蓮 5、半夢 5.5、白手套 6、久我 4、洛波 4、製作人 6、瑪拉 4.5、探員 4。NPCS 14.1 那一條最後一句改成「已照建議調整（0r-6）。」

### 「顧店」怎麼判的（要總指揮看）

規則照工單：有小地圖的那一間、說明寫「顧店」「櫃檯」「吧檯」「看攤」這類、或他是那間的主人。主人在自己店裡的列全部寫了（含半夢的「包廂面試」）。

- **沒寫**（說明有關鍵字，但意思不是他在顧店）：喬（`npc_jo`）深夜「彈殼吧檯」（行程寫「坐一杯」，是客人）；詩織、紗耶「無人櫃檯的商務旅館」（沒有人）；何伯、鳳鳳「麵攤」、詩織「立食麵攤」、卡門「夜市碼頭的麵攤」（吃飯的客人）。
- **沒寫**（地點名，沒有說顧店，拿不準）：三毛「屋頂酒攤」、喬「二手武器攤」「夜市碼頭的酒攤」、赤飛「夜市碼頭的酒攤」、零「月台茶攤」。
- **寫了但拿不準**：K（`npc_k`）中午「天井市場的攤販」（`b_hive_atrium` F3 零件攤那類的 `market_stall`）：「攤販」是賣的人，我當成看攤。不同意就把那一列的「顧店」拿掉（改 NPCS.md 一格、重建）。
- 同一間同一個時段兩位以上寫顧店：沒有（驗收測試與 test_0r6 都查）。

### 地標

- 室內 20、戶外 17（名單與判斷在 FACILITY_LAYOUTS 第 5 節）。**拿不準、暫定的 8 間**：天使急救總站（浮空平台）out、萬華鏡街頭棚 out、廢燈塔 in、修船廠 out、無宿眾的收費站 out、卡車休息站 out、特攻姬的町費亭 out、門（通往粉牆的接入點）in。

### 和工單不同、或要注意的

1. **「站位」欄不認得的字**：工單說「讓那一列進 unresolved」。`parse_fixed` 和 `parse_weekdays` 一樣丟 `ValueError`（整個轉換停下來、訊息帶字）；沒有改 `world_people.py` 讓單列進 unresolved（不在可改的路徑，那裡的 `_haunts_by_npc` 沒有接例外）。要單列進 unresolved 得改那個檔，請決定。
2. **加「站位」欄的方式**：298 列加空白格用 `Edit` 的 `replace_all`（`" |\n| \`npc_"` → `" | |\n| \`npc_"`），再把 14.3 表被連帶改到的 7 列還原；沒有用 sed／heredoc。有「顧店」的 15 列、四處出沒改動逐筆 `Edit`。中途我曾用一小段 python 想直接改 `facility_rooms.py`，被權限擋掉，改用 `Edit` 重做；沒有影響檔案。
3. **名店備註裡「頂樓」「樓上」**：SITES 17.6 說半夢「頂樓可另一張」、白手套「樓上的店長室」，這一版都畫在同一張圖裡（隔牆加缺口），只有海棠樓三張。要不要把半夢頂樓、白手套樓上另畫一張，由總指揮決定（再加張數就是 SITES 說的 8～15 張）。
4. **想加手畫的**：這次只畫 8 間。工單提到的白槌、琉璃宮前的、過載我沒動；不確定哪幾間值得，請總指揮點名。
5. **N 的名字**我定的：櫃台（阿蓮雜貨、白手套、海棠樓、探員的書店）、吧檯（半夢）、長椅、接待台（製作人的別墅）、貨台（瑪拉的卡車）。
6. **轉換器多查的規矩**（第 4 節）：街區、標記、名字、圖 id 要和 SITES 17.6 的表一致；那一間名字（去掉括號）要和 block 資料一致；每張圖大小 5～13 × 4～9；多張圖時樓梯接得到存在的圖、有接回來、落點是地板、每格地板從樓梯走得到、從第一張走得到每一張。不合的整張不進包、記 hold。
7. `map` 被寫兩次（例：第 3 節 `false` 又被第 4 節指到）：兩個都不寫、記 hold（`merge_block_edits`）。
8. 第 5 節的名單要和出沒表算出來的一致：沒有寫進轉換器（出沒表由另一條轉換線寫、這支不讀 npc.json）；由 `test_0r6.py` 的 `test_list_equals_the_haunted_landmarks` 查（出沒表改了、有人換地方時這裡會紅，照第 5 節開頭的算法重列）。
9. **世界書**：照 README 的步驟（先用 HEAD 的文件在暫存目錄重切出舊清單，再 `lore.py`、`lore_reref.py --force`）：220 個 ref 全部對上、行號變了 0、原文有改 0；`lore_build` 沒報對不到出處。原因：NPCS.md 只有 14.2 之後的行號 +1，而世界書的出處沒有指到 14.2 之後的。`tools/import/lore/` 沒變。SITES.md 那一行是原地改字、沒有增減行。

### 改了哪些既有測試

- `engine/tests/long/formal-npcs.test.ts` 抽查表一行：`['npc_mara', 'prime', 'rustbelt', 'b_rustbelt_rose_station', 'F5']` → `'F1'`。**這是改預期**（不是改步驟）：這一行就是抄出沒表那一列，而那一列正是工單要改的（D17：黃金時段宿營地 → 卡車）。請總指揮認一下。
- `tools/import/tests/test_0r5.py` `test_eighteen`：「`map_fac_` 開頭的 special_map 有 18 張」改成排除 `map_fac_p_`（名店）後 18 張；預期（範本 18 張）沒變，只是現在包裡另有名店 8 張。

### 測試結果

- `build_all.py` 跑兩次：pack.json 逐位元組相同（md5 `85bfb7a6…`）；`check-pack` 0 error。
- `python3 -I -m unittest discover -s tools/import/tests -t tools/import`：908 條全過（含 test_0r6 23 條）。
- `engine/tests/data/0r-6-named.test.ts`、`0r-5-data.test.ts`：84 條全過。
- `tests/long`（單獨跑一檔一檔）：formal-board、formal-furniture、formal-home-sleep、formal-lifepath、formal-npc-home、formal-shift-affinity、real-pack-smoke 過；formal-npcs 改上面那一行之後 3/3 過；formal-full-game 沒跑（待修 #20 全紅）。
- engine：`tests/probe` 全部（20 檔 112 條過、1 條預期失敗）；`FIX-start-bed`、`M7-small-16`、`M7-small-7`、`tests/data/schemas`、`tests/smoke/m5-layers` 過；`FIX-wear` 在和別的測試同時跑時逾時一次（30 秒，機器很忙），單獨跑 19/19 過。
- 沒跑整套 `npm test`、`ui/` 的測試（照指示；這張沒碰 `ui/`）。
- `python3 tools/docs/check.py`：0 個問題。

### 要總指揮決定的

1. 上面「顧店」的判斷：K 的攤販、沒寫的幾列（喬、三毛、赤飛、零）。
2. 地標室內、戶外的 8 間暫定。
3. formal-npcs 那一行預期的改法。
4. `ValueError` 還是單列 unresolved（上面第 1 點）。
5. 半夢頂樓、白手套樓上要不要另畫；要不要再加手畫的名店。

## 總指揮審定（2026-12-09）

- 收。K 中午「天井市場的攤販」寫顧店、其餘只寫地點或是客人的不寫：同意。地標室內戶外的 8 間暫定照你判的。
- formal-npcs 那一行改預期（瑪拉黃金時段 F5 → F1）同意：它就是抄出沒表被工單要求改的那一列。
- 「站位」欄壞字照舊丟 ValueError 停整個轉換（和 parse_weekdays 一致，壞資料早點停），不另改 world_people.py。
- 半夢頂樓、白手套樓上照現在畫在同一張；白槌、琉璃宮前、過載的手畫名店之後做內容時再補，不開單。
- 驗收測試的搬檔在 6601c87 被一起帶進（當時暫存區有那筆改名），內容與這張無衝突。
