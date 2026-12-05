# IMP-24（cpp-data；DRAW-5 後續：BH2、BH4、BH5、BH8、BH9；2026-12-05）

- 依據：[DRAW-5](DRAW-5.md)（BH1～BH9 與末尾的總指揮審定，全部照建議）、[IMP-23](IMP-23.md)（SITES 11.1 寫法）、[tools/import/README.md](../../tools/import/README.md)。
- 動了：`docs/content/LAYOUTS.md`（只有第 2.2 節四號塔那一處，加第 15 節數量表一格）、`docs/world/SITES.md`、`docs/world/DISTRICTS.md`、`tools/import/maps.py`（讀 `days: N`，BJ3）、`tools/import/tests/test_layouts.py`、`docs/log/DECISIONS.md`（加一行）、`dev/work/import-plan.md`（第 8 節加一行）、這份。沒碰 `engine/src/`、`ui/`、`engine/data/`；沒 commit、沒 stash。（工作樹裡 `engine/` 的其他修改不是這張單做的。）
- 檢查：`tools/import` 單元測試 **237 個全過**（動工前 1 個失敗＋1 個錯誤：失敗是 BH8；錯誤是 check-pack 那一個，當時 `engine/src/core/battle/run.ts` 被別的工作改到一半、有語法錯，後來那邊修好就過了）；`python3 tools/docs/check.py` 63 個檔案 0 個問題；重轉切片 A 後 check-pack（`--fill-legacy`）：31 錯 9 警，31 錯全是已知的 `commission_type`，**`special_map` 132 份 0 錯 0 警**；`unresolved` **96 → 95**。沒跑引擎全套。

## 1. 前後數字

| 項 | 前 | 後 |
|---|---|---|
| 四號塔設施 `F` | 10 | 11（LAYOUTS 2.2、第 15 節表） |
| `special_map` unresolved | 96 | 95（`ar_chute` 的 `entrance` 找到 `b_hive_tower4` F9） |
| `area.partial` 的 `entrance` | 9 筆有、`ar_chute` 沒有 | 10 筆都有（貓道迷宮 `b_under_platform_market` F8、雨季的排水道 `b_under_drain_hall` F9 沒變） |
| `area.partial` 的 `refresh` | 貓道迷宮 `{mode: days}`、骨場深處 `{mode: regen}`（`days` 讀不進） | `{mode: days, days: 28}`、`{mode: regen, days: 1}` |
| `test_area_data_ay7` | 寫死 7 筆，失敗 | 從 LAYOUTS 標題數（10 個區域）；只寫每個區域的入口街區，F 編號從街區設施表照名字找；全過 |
| `tools/import` 單元測試 | 237 個中 1 失敗 1 錯誤 | 237 個全過 |
| SITES 11.1 的任務區域 | 7 處 | 10 處（加貓道迷宮、雨季的排水道、垃圾滑道） |
| check-pack（切片 A） | 31 錯（commission_type）9 警，`special_map` 0 錯 | 同（`special_map` 132 份仍 0 錯 0 警） |

## 2. BH4 (a)：四號塔加投口（LAYOUTS 2.2）

改前查過有沒有別處引用四號塔的 F 編號：`tools/`（`.py`、測試）、`engine/data/`、`engine/packs/`、`docs/`、`dev/` 全部 grep（`b_hive_tower4`、「走廊的神龕」「檢修門」「F9」「F10」）。結果：沒有任何地方用「四號塔的 F9／F10」。機電層入口（LAYOUTS 8.1、SITES 2.2）是用名字「四號塔的檢修門」指，不是編號；`test_layouts.py` 與 `test_slice_a.py` 的 F9 是天井市場等別的街區。

| 位置 | 原文 → 改寫後 |
|---|---|
| LAYOUTS 2.2 標題下一段 | 「設施 10 個、出口 2 個」→「設施 11 個、出口 2 個」 |
| LAYOUTS 2.2 版面第 6 列（左） | `#F#F#F###F#F#` → `#F#F#F#F#F#F#`（(7,6) 由牆改成 `F`） |
| LAYOUTS 2.2 版面第 6 列（右，區塊） | `#a#a#a###a#a#` → `#a#a#a#a#a#a#` |
| LAYOUTS 2.2 區塊表 | 「F1～F10、E1、E2」→「F1～F11、E1、E2」 |
| LAYOUTS 2.2 標記表 | F9 (9,6) 走廊的神龕 → F10 (9,6)；F10 (11,6) 機電層的檢修門 → F11 (11,6)；新增 F9 (7,6)「垃圾滑道的投口」 |
| LAYOUTS 第 15 節數量表 | 四號塔 設施 F「10」→「11」 |
| SITES 第 2 節四號塔的設施欄 | 「…洗衣間、走廊的神龕、→ 機電層的檢修門」→「…洗衣間、→ 垃圾滑道的投口（第 11 節）、走廊的神龕、→ 機電層的檢修門」 |
| 轉換結果 | `ar_chute` 的 `entrance`＝`{block: b_hive_tower4, facility: F9}`（名字含「垃圾滑道」，剛好一個） |

## 3. BH8：`test_area_data_ay7`

原本寫死 7 筆「區域 → 街區＋F 編號」。現在：區域清單照 LAYOUTS 標題（`ar_` 開頭的 `##`）數；測試只寫「每個區域的入口在哪一塊街區」（10 筆，`block_of`），並用 `assertEqual(sorted(block_of), sorted(areas))` 擋住「多一個區域卻沒更新」；F 編號不寫，從 `facilities` 表照名字（區域名去掉「的地下」「的入口」）找剛好一個，再比轉換器的 `entrance`。另加兩個斷言：貓道迷宮 `refresh` 是 `{mode: days, days: 28}`、骨場深處是 `{mode: regen, days: 1}`（BJ3）。測試沒有被削弱：原本每個區域的 `block` 與 F 都比得到，現在 `block` 照舊比，F 改為「名字對得上且唯一」。

## 4. BH9：寫回 SITES、DISTRICTS（逐列，原文 → 改寫後）

| 位置 | 原文 → 改寫後 |
|---|---|
| SITES 9.1 廢棄資料中心「進入」 | 「轉播站；書店街的後門。」→ 後面加「（資料：兩處都不設條件，都落在「入口」層；DRAW-5 BH5）」 |
| SITES 9.2 聖堂「進入」資料括號 | 「…沉溺 60 以上 `requires` 沉溺（`sunk`）≥ 60）」→「…≥ 60；三個都從聖堂前的「聖堂的大門」進來，落在「前廊」層；DRAW-5 BH5）」 |
| SITES 11 表垃圾滑道入口 | 「四號塔每層的投口」→「四號塔的設施「垃圾滑道的投口」」 |
| SITES 11 表貓道迷宮入口 | 「月台市」→「月台市的設施「貓道迷宮」」 |
| SITES 11 表雨季的排水道入口 | 「排水大廳（只在淹水時）」→「排水大廳的設施「雨季的排水道（只在淹水時開）」」 |
| SITES 11 表垃圾滑道「裡面有什麼」 | 「（地圖 `map_chute`，三層；區域條目 `ar_chute` 已有）」→「（地圖 `map_ar_chute`，三層，圖在 LAYOUTS 第 47 節；引擎暫定資料的 `map_chute` 等切片 C 換掉，DRAW-5 BH3；區域條目 `ar_chute` 已有）」（BH3 審定「以 LAYOUTS 為準」，順手寫回） |
| SITES 4.3 布丁的遊樂場（開頭那一行） | 「**不是要地**，不算進第 10 節的 17 處與 75 層」→ 後面加「｜**不畫版面**（DRAW-5 BH1：它是千本通的設施 F2「布丁的遊樂場」，布丁線的事件掛在設施與 `block` 上；以後有任務真的要進 2F 再補圖）」（`st_pudding_arcade` 與「2 層」照 BH1 保留） |
| DISTRICTS 1.3 區內橋接區表，地下層六列（貓道、豎井 ×4、隧道）的「通往」欄 | 各加「（圖在 [LAYOUTS](../content/LAYOUTS.md) 第 42 節）」 |

BH9 (4)（豎井是 F 還是 E 的區分）照 DRAW-5 說「可不改」，沒動。

## 5. BH2：SITES 11.1 補三張表

標題「七個任務區域的資料（BA1、IMP-22、IMP-23，暫定）」→「十個任務區域的資料（BA1、IMP-22、IMP-23、IMP-24，暫定）」；開頭加一句說明三處的來源；三張表放在荒地邊緣之後。kind 名字照 LAYOUTS 第 45～47 節的圖（DRAW-5 BH2 審定）。敵人與物品都用已有的 id（`en_bs_trooper`、`en_drown_lost`、`en_strp_picker`、`en_orihime_patrol`；`it_medgel_1`／`it_medgel_2`、`it_smoke_1`／`it_smoke_2`、`it_noise_pack`、`it_coolant_1`，都已在別處的 11.1 表出現過）。

| 區域 | kind（M／P／L） | 等級與資料 |
|---|---|---|
| 貓道迷宮 `ar_cat_maze`（`grade: 2`；`light: dark`；`refresh: days`、`days: 28`；`district: under`；`requires` 野良好感 ≥ 20 照第 11 節表） | `smuggler`、`lost`；`fakemark`；`stash`、`offering` | `smuggler`：`en_bs_trooper`（II）×1、`faction: blackspring`、`cover: dense`；`lost`：`en_drown_lost`（II）×1、無 faction、`cover: medium`；`fakemark`：`hp` −6；`stash`：C$60（3）、`it_medgel_1`（2）、`it_smoke_1`（1）；`offering`：C$30（3）、`it_medgel_1`（2）、`it_noise_pack`（1） |
| 雨季的排水道 `ar_rain_drain`（`grade: 3`；`light: dark`；`refresh: state`，`flood.state`、`mode: open`；`district: under`） | `scav`、`drowned`；`current`、`sluice`；`drift`、`stash` | `scav`：`en_strp_picker`（III）×1、`cover: medium`；`drowned`：`en_drown_lost`（III）×1、`cover: sparse`；`current`：`hp` −6；`sluice`：`hp` −8；`drift`：C$30（3）、`it_coolant_1`（2）、`it_noise_pack`（1）；`stash`：C$60（3）、`it_medgel_2`（2）、`it_smoke_2`（1） |
| 垃圾滑道 `ar_chute`（`grade: 1`；`light: dark`；`refresh: leave`；`district: hive`） | `rats`、`scav`；`wire`；`junk` | 逐字抄 `engine/data/world/areas.json`：`rats`：`en_orihime_patrol`（I）×1、`cover: sparse`；`scav`：`en_strp_picker`（II）×1、`faction: strippers`、`cover: sparse`；`wire`：`hp` −6；`junk`：`give` C$25 |

後果數字（−6、−8）、權重與 `cover` 是我照其他區域同量級先定的，原文沒有（BJ2）；垃圾滑道的全是引擎現有數字，沒有改。

## 6. 問題

- **BJ1　排水道第 4 層的 `T`「伊萊莎的貓」不是任務點（QUESTS 查不到）。** 前因：DRAW-5 BH2 把它標成 `T`「伊萊莎的貓（任務點）」，總指揮要我查 QUESTS。查到的：伊萊莎 ③「貓」（QUESTS 約 1413 行）寫 `at` 是 `area`「地下層淺層的排水道」，條件是 `fx_eliza_met`、親密度 40、城市的大事「淹水」或地下層的雨季事件，kind `check`，三個檢定（追蹤 DC 13、涉水過閘門 DC 16、在**排水大廳的高處**把貓哄下來 DC 10）；沒有寫觸發點（`enter_floor`／`open`／`rest`），沒有寫第 4 層，也沒有寫那一格。另外「淺層的排水道」與四層的 `ar_rain_drain` 是不是同一個地方、以及「排水大廳的高處」與第 4 層的貓的窩對不對得上，文字沒說。照查到的寫：SITES 11.1 寫明「QUESTS 只寫 `at area`、沒指定觸發點，所以目前不能說它是任務點」，圖上的 `T` 照轉換器讀成標記。後果：伊萊莎 ③ 進包時若要 `where: area` 加觸發點，沒有依據選哪一個。選項：(a) 改 QUESTS（另一張文件單）：`at: area ar_rain_drain`，觸發 `enter_floor` 第 4 層（貓在那裡），三個檢定改成在那一層；(b) 觸發點用 `open`（翻找）：把貓當第 4 層 `L` 的一種（圖要改）；(c) 保持現狀，`at: area` 不指觸發點、在區域任何一處都算（引擎要不要支援「不指觸發點」另查）。建議 (a)，一個任務點、不動圖。
- **BJ2　貓道迷宮、排水道的敵人名冊裡沒有「流民」「拾荒者」。** 前因：DRAW-5 建議貓道迷宮用走私的人與流民、排水道用溺感的人與拾荒者；ENEMY_ROSTER 有 `en_bs_trooper`、`en_drown_lost`，**沒有流民、拾荒者**（搜過「拾荒」「流民」「野良」等）。我的做法：貓道迷宮 `lost`（迷路的人）用 `en_drown_lost`（II～III，說「沒關係」的人，和貨櫃迷宮的 `knocker` 同一個敵人）；排水道 `scav`（拾荒者）用 `en_strp_picker`（II～III，和垃圾滑道的 `scav` 同一個敵人，不寫 faction 避免變成拆體客的地盤）。野良的敵人（`en_nora_hound` 等）我沒有用，因為進貓道迷宮要野良好感 ≥ 20。選項：(a) 照現在（現行）；(b) `lost` 改用 `en_nora_pickpocket`（I～II）或 `en_nora_hound`（I～II）；(c) 另補「流民」「拾荒者」兩個敵人（改 ENEMY_ROSTER，大改，不建議）。建議 (a)，平衡時再調。後果的數字（−6、−8）與 `cover` 也是先定的（暫定）。
- **BJ3　貓道迷宮 `refresh` 的 `days: 28` 原本讀不進去：改了轉換器。** 前因：LAYOUTS 標題段寫「刷新：記號每四週重排（`days`，`days: 28`，暫定）」，`maps.py` 的 `_area_info` 只取括號裡的 mode（`days`），數字被丟掉，引擎的 `refresh: { mode: "days", days: 28 }` 會缺天數（`days` 預設的含意不同）。做法：標題段裡有 `` `days: N` `` 就寫進 `refresh.days`（`maps.py` 加 2 行，不改文件格式）；順便讓骨場深處（`regen`，`days: 1`）也讀到。沒有其他區域受影響（其餘標題段都沒有 `days: N`）。已由 `test_area_data_ay7` 驗。這一項不需要決定，只通知。
- **BJ4　LAYOUTS 還有三處過時的文字（照規定不碰）。** (1) 第 45、46 節的「`M`、`P`、`L` 的 kind 是暫擬的（BH2）…SITES 11.1 還沒有這個區域的資料」（現在有了）；(2) 第 47 節標題段「入口是四號塔每層的投口（BH4）」與 E1 的「`entrance` 是那個設施（BH4）」（現在是 F9「垃圾滑道的投口」，一個設施，不是每層）；(3) 第 48 節數量表下的「貓道迷宮、雨季的排水道的 `M`、`P`、`L` 的 kind 是暫擬的（BH2）」。轉換器不受影響。選項：(a) 下一張文件單順手改；(b) 不管。建議 (a)，並與 BG5 那三處一起做。
- **BJ5　雨季的排水道的 `flood`、`refresh` 還是缺資料。** 前因：SITES 第 11 節的表寫「每次淹水（`state`／`flood.state`，已支援，資料之後補）」，沒有寫是哪一個區域狀態 id（DOWNTIME 6.2 的雨季？）、`flood.floors` 要擋哪幾層。這次只寫了 `refresh: state` 與 `mode: open`（SITES 11 與 LAYOUTS 46 節都有的字），沒猜 id。選項：(a) 切片 C 轉 `area` 時查 DOWNTIME 6.2 補；(b) 先在這一節補「區域狀態 id」一欄。建議 (a)（和走私洞的 `flood.tide`、荒地邊緣的 `rotate` 同一批待補）。

## 總指揮審定 BJ1～BJ5（2026-12-05）

- BJ1：(a) 總指揮直接改 QUESTS 伊萊莎 ③「貓」：

| 出處 | 原文 | 改寫後 | 為什麼 |
|---|---|---|---|
| QUESTS:1413 | at `area` 地下層淺層的排水道 | at `area` 雨季的排水道（`ar_rain_drain`）第 4 層，伊萊莎的貓 `T`（LAYOUTS 第 46 節；BJ1） | 近似：指定區域與觸發點，讓轉換器對得到 |

- BJ2：照現在，平衡時再調。
- BJ3：知悉。
- BJ4：總指揮已改 LAYOUTS 過時文字（「SITES 11.1 還沒有資料」兩處、四號塔投口一處、kind「暫擬」各處改成照 SITES 11.1）。
- BJ5：切片 C 轉 `area` 時查 DOWNTIME 6.2 補。
