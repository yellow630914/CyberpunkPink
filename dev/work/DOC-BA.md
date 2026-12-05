# DOC-BA（文件代理；2026-12-05）

依據：[IMP-20](IMP-20.md) 第 4 節 BA1 與審定、[DRAW-2](DRAW-2.md) AZ4 與審定。只改了 `docs/world/SITES.md`、`docs/content/LAYOUTS.md`、`dev/work/DRAW-2.md`、`docs/log/DECISIONS.md`（加一行）與這份。沒碰 `tools/`、`engine/`、`ui/`；沒 commit。

## 1. BA1：SITES 第 11 節（新增 11.1）逐列

原文：第 11 節的區域表只有「裡面有什麼」「誰用它」，M／P／L 只有 kind 名字，沒有等級、敵人、後果、東西。→ 新增 11.1「兩個任務區域的資料」，其餘（表、共通規則）不動。

| 區域 | 項 | 原文 → 補上 |
|---|---|---|
| 帝國座的地下 | `grade` | （沒寫）→ 2（和貨櫃迷宮同級；前期三區之一，保全機娘與看貨人都有 II 級） |
| | `automaton`（M） | （只有 kind）→ `en_orihime_guardroid` II ＋ `en_orihime_patrol` II，`cover: dense`，不寫 `faction` |
| | `scav`（M） | → `en_strp_picker` II，`faction: strippers`，`cover: medium` |
| | `wire`（P） | → 名「舞台的線與感測器」，`fail`：`hp` −6，`fight: automaton` |
| | `prop`（L） | → `table`：C$40（3）、`it_medgel_1`（2）、`part_scrap_plate_alley`（2）、`tool_backstage_chest`（1） |
| | `relic`（L） | → `give`：C$80 ＋ `memory`「奈落的機關室裡有一串燈泡的殘骸，排成一張圓圓的笑臉。」 |
| 貨櫃迷宮 | `grade` | （沒寫）→ 2（冷庫任務的看貨人與拆件師傅是 II 級） |
| | `scav`（M） | → `en_strp_picker` II ＋ `en_strp_cutter` II，`faction: strippers`，`cover: medium` |
| | `knocker`（M） | → `en_drown_lost` II，`cover: dense` |
| | `wire`（P） | → 名「鬆動的吊索與貨櫃門」，`fail`：`hp` −8，不接戰鬥 |
| | `junk`（L） | → `table`：C$30（3）、`it_medgel_1`（2）、`it_smoke_1`（1）、`it_noise_pack`（1） |

敵人 id 都查過 `engine/data/world/enemies.json`（等級範圍含 2）；`it_` 物品在 `engine/data/rules/items.json`，`part_scrap_plate_alley`、`tool_backstage_chest` 在 ITEMS 目錄（不在引擎暫定資料，見 BB3）。

## 2. AZ4：爐頂併進熔爐 f4 逐列

| 出處 | 原文 → 改寫後 |
|---|---|
| LAYOUTS 11.4 格子圖 | 第 2 列 `#.........#` → `#*...2...*#`；第 5 列 `#.o.....o.#` → `#.o..1..o.#`；第 6 列 `#....G....#` → `#*...G...*#`（人群 `*` 四格、遭遇點 `1` `2`；`O`、`o`、`G`、`T`、`>` 原有） |
| LAYOUTS 11.4 區塊表 | 「G1～G3、T1」→「G1～G3、T1、①、②」 |
| LAYOUTS 11.4 新增 | 遭遇點表（① (5,5) 中、② (5,2) 稀）；說明條列：灌注管與分享的人、發熱的格子（距離 2 一圈與距離 4 一圈共 22 格，每回合感載 +2，戰鬥規則不讀，探索時不算）、灌注手與「齒輪」站樓梯口 (5,8)、給她看照片、`battle: { cover: "medium" }` |
| LAYOUTS 16.6 | 整節（版面、區塊、入口、標記、遭遇點、五條說明）→ 「### 16.6 爐頂／已併入熔爐要地 f4（AZ4，見第 11.4 節）。」（標題不寫 id，免得讀法把它當一張圖） |
| LAYOUTS 16.8 | 爐頂列刪掉；「合計 9／18／11」→「8／16／10」；「7 張圖、9 層、963 格」→「6 張圖、8 層、864 格（爐頂 99 格併入熔爐 f4，不再算）」 |
| LAYOUTS 開頭、第 16 節說明 | 「7 張任務專用地圖…共 9 層」→「6 張…共 8 層；爐頂…已併入熔爐要地 f4」；id 清單去掉 `map_furnace_top`，括號註明併入；「這一節把它們畫成格子」後加「（爐頂那張後來併入熔爐 f4，AZ4）」 |
| DRAW-2 之後要換的表 | QUESTS:5369 那列「換成」`map_furnace_top`（階段 ⑤ 用 ①）→「熔爐要地 `map_st_forge` 的 `f4`（階段 ⑤ 用遭遇點 ①；AZ4 已併入，`map_furnace_top` 不再有）」；末尾加一行「AZ4 已套用」 |

原文 11.4 的「接到別張 (5,8) → f3」保留；專用圖的入口 `E1`（從 3F 上來）就是這個樓梯，所以不另畫 `E`。QUESTS 沒有動（按 AX6 之後一次換）。

## 3. 試讀

- `python3 -I tools/import/maps.py`：`special_map` 74（COMMISSION_MAPS 31＋LAYOUTS 43，原 75；少的是併掉的爐頂）、122 張圖（原 123）；LAYOUTS 來的 unresolved **0**（95 條都是 COMMISSION_MAPS 的 `need` 散文與裝置詞，原本就有）；`skipped`、`rejected` 空；`block_exits` 29 張 64 個出口不變；`area.partial` 仍 2 筆（轉換器讀不到 SITES 11.1，見 BB2）。`f4` 讀成：spots `!1` (5,5) 中、`!2` (5,2) 稀，cells G1～G3、T1，links `f3`。
- `build_slice_a.py` → `cd engine && npm run check-pack -- --fill-legacy ../tools/import/out/slice-a.pack.json`：31 錯 9 警，31 錯全是已知的 `commission_type`；`special_map` 0 錯 0 警（引擎 `specialMapProblems` 0 問題，`site` 層的 f4 畫了遭遇點數字不被擋）。`lib/coverage.py special_map`：文件 74、包 74。
- `python3 tools/docs/check.py`：63 個檔案 0 個問題。
- `tools/import` 單元測試：232 個中 5 個失敗，都是 `tests/test_layouts.py` 寫死的數字（`quest` 7→6、總數 44→43、43→42、檔案清單含 `map_furnace_top`），是合併的預期結果，見 BB1。

## 4. 問題

- **BB1　`tools/import/tests/test_layouts.py` 的寫死數字要改。** 前因：AZ4 少了一張 `quest` 圖。後果：5 個測試失敗（`test_counts_and_kinds`、`test_doc_ids_and_coverage`、`test_quest_maps_az1`、`test_tolerates_extra_sections`、`test_unreadable_sheet_is_held`），IMP-20 的「75、7 張」說法也過時。選項：(a) 派資料代理把 `quest` 7→6、44→43、43→42、名單去掉 `map_furnace_top`，並在 IMP-20 的數字後補註；(b) 先不管。建議 (a)，是機械的小修（本單不准碰 `tools/`）。
- **BB2　轉換器不讀 SITES 11.1 的區域資料，也不讀 `f4` 的 `battle`。** 前因：`area.partial.json` 仍是只有 kind 鍵的空殼；LAYOUTS 11.4 的「`battle: { cover: "medium" }`」是寫在說明條列裡，`convert_layouts` 沒有這個欄位的讀法，所以 `map_st_forge` 沒有 `battle`。後果：任務 ⑤ 的 `combat.map` 指到 `f4` 時，引擎讀不到 `battle.cover`，要靠遭遇點 `!1` 的 `cover: medium`（`spots` 有）；`area` 還要等切片 C。選項：(a) 讓 `maps.py` 讀 11.4 這條說明（或 LAYOUTS 約定一行 `battle:` 的固定寫法）並寫進 `special_map.battle`；切片 C 轉 `area` 時讀 SITES 11.1；(b) 不讀，`combat.map` 只用 `spots`。建議 (a)，一張小的資料單。若 `battle` 欄位要不要保留（DATA 9.4 的 ⚠）使用者尚未定，也可先 (b)。
- **BB3　11.1 用了兩個還不在引擎暫定資料的物品 id。** 前因：`part_scrap_plate_alley`、`tool_backstage_chest` 在 ITEMS 目錄，`engine/data/rules/items.json` 只有 19 件 `it_`。後果：切片 C（或切片 B 的物品）進包前，單獨載這兩區域會查不到；`it_medgel_1`、`it_smoke_1`、`it_noise_pack` 都有。選項：(a) 照 ITEMS 的 id，等切片 B 的物品進包；(b) 全改成引擎已有的 `it_` 與現金。建議 (a)（匯入本來就走 ITEMS）。
- **BB4　`en_drown_lost` 當「貨櫃裡敲打的東西」是我的挑法。** 前因：名冊沒有對得上的敵人，溺感者（II～III、不暴力、舊港沒有鎮溺隊）最貼近「被關在貨櫃裡的人」。後果：打輸走 `spread`（戰敗事件），內容比拆體客重一些。選項：(a) 照這樣；(b) 改 `en_nora_hound`（II 級以下的野良犬）；(c) 另補一個專屬敵人。建議 (a)，需要時 (b) 是單行改動；不補敵人（收束準則）。
- **BB5　帝國座入口設施（BA2）與兩區的 `grade` 都是我先定的 2。** 帝國座沒有任務用它，等級不影響別處；若之後吉祥物線要接，再調。不需要回覆。

## 總指揮審定 BB1～BB5（2026-12-05）

- BB1：(a) 總指揮直接改了 `tools/import/tests/test_layouts.py` 的數字（quest 6、層數 69、遭遇點 16、入口 10、43／42、名單去掉 `map_furnace_top`）；232 個全過。
- BB2：(a) `maps.py` 讀 `battle` 一行固定寫法、切片 C 讀 SITES 11.1，排進下一張資料單。
- BB3：(a) 照 ITEMS 的 id，等切片 B 物品進包。
- BB4：(a) 照這樣。
- BB5：知悉。
