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

（做完寫在這裡）
