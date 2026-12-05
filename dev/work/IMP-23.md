# IMP-23（cpp-data；DRAW-4 後續：BF1～BF9、BE4、BE5；2026-12-05）

- 依據：[DRAW-4](DRAW-4.md)（BF1～BF9 與末尾的總指揮審定）、[IMP-22](IMP-22.md)（BE4、BE5 與審定）、[DOC-BA](DOC-BA.md)／IMP-22 的 SITES 11.1 寫法、[tools/import/README.md](../../tools/import/README.md)。
- 動了：`tools/import/maps.py`、`transit.py`、`build_slice_a.py`、`README.md`、`tests/test_layouts.py`、`tests/test_slice_a.py`；`docs/world/SITES.md`、`docs/world/DISTRICTS.md`；`docs/log/DECISIONS.md`（加一行）、`dev/work/import-plan.md`（第 8 節加一行）、這份。沒碰 `docs/content/LAYOUTS.md`（一行都沒有改，見第 5 節與問題 BG5）、`engine/src/`、`ui/`；沒 commit、沒 stash。（工作樹裡 `engine/`、`ui/`、`docs/systems/` 的其他修改不是這張單做的。）
- 檢查：`tools/import` 單元測試 **236 個全過**（動工前 234 個中 5 個失敗；新增 2 個）；`python3 tools/docs/check.py` 63 個檔案 0 個問題；重轉切片 A 後 `special_map` 115 份 **0 錯 0 警**；`transit_line` 5 條線進包，**單用 check-pack 不能 0 錯**（引用 `block` 這一種，包裡還沒有，見問題 BG1）。沒跑引擎全套。

## 1. 前後數字

| 項 | 前 | 後 |
|---|---|---|
| `tools/import` 單元測試 | 234 個中 5 個失敗 | 236 個全過（新增佔位機制、交通線進包與引用兩個） |
| 切片 A 包的 `transit_line` | 0 筆（`build_slice_a.py` 讀 `out/transit_line.json`；DRAW-4 試讀把輸出放暫存目錄，`out/` 是舊的） | 5 筆（紅線、櫻線、輕軌、外環巴士、渡輪；站 21／21） |
| 切片 A 包的 `special_map` | 115 份 | 115 份（check-pack 0 錯 0 警） |
| 橋接區進設施表的 F | 0 個 | 7 個（`br_ring_road` 的 F1～F7） |
| 佔位街區（`placeholders`） | 0 個（測試仍寫 3 個） | 0 個（測試寫 0，另加假文件驗佔位機制） |
| 任務區域（`area.partial`） | 7 筆（測試寫 2 筆） | 7 筆；7 處 `entrance` 都找到一個 F（測試逐筆驗） |
| check-pack（切片 A，`--fill-legacy`） | DRAW-4 量到 31 錯 9 警，31 錯全是已知 `commission_type` | 切片 A 整包：21 錯 9 警，**21 錯全是 `transit_line` 引用 `block`（包裡沒有街區內容）**，把 `commission_type` 的 31 錯蓋住了（見 BG1）；暫時拿掉交通線：31 錯 9 警（`commission_type` 31）、`special_map` 0 錯；補一份只為驗證的街區殼（暫存目錄、不進專案）：交通線 0 錯 |
| SITES 11.1 的任務區域 | 4 處 | 7 處（加走私洞、骨場深處、荒地邊緣） |

## 2. BF9／BE5：測試（逐項，原 → 後）

做法照 README「不寫死筆數」：期望值從 LAYOUTS／DISTRICTS 的標題與站表數；佔位已 0 個、交通線 5 條全進，測試改成驗這個狀態，檢查沒有削弱（多了反向的驗證）。

| 測試 | 原 → 後 |
|---|---|
| `test_counts_and_kinds`（橋接區大小） | 只允許海岸公路 `[17,5]`，其餘 `[7,3]`、`[9,5]` → 公路型的橋接區明列 `{海岸公路 [17,5]、外環公路 [25,5]}`，其餘仍嚴格；另驗這兩條都在。（張數那幾行本來就從 LAYOUTS 標題數，沒動） |
| `test_legend_chars_and_marks` | 橋接區、要地、區域都不准有 `F`（`cells` 的 `F` 也不行）→ 要地、區域仍不准 `F`、`X`；橋接區不准 `X`，**可以有 `F`**（BF2）；另驗街區與橋接區的 F 全部進設施表（`facilities[id]` 等於版面 F 的順序）、要地與區域不在設施表、外環公路每個 F 的名字都進得了 `stop_markers()` 的標記表 |
| `test_placeholders_ay5` | 佔位名單 `[b_glass_shore_club_street、b_rustbelt_east_gate、b_rustbelt_rose_station]` → `[]`；另驗：畫好的街區不是佔位、沒有 `block_exits` 的 unresolved、**每個出口通往的對面都是畫好的圖** |
| 新增 `test_placeholder_mechanism_ay5` | （沒有）→ 用假文件把一個出口改成通往 `b_not_drawn_yet`，驗佔位與對面補的 `E` 成對（真文件沒有佔位後，機制不能沒人驗） |
| `test_area_data_ay7` | 區域 id 名單 `[ar_container_maze、ar_empire_basement]` → 等於 LAYOUTS 所有 `ar_` 標題（7 個）；7 處 `entrance` 逐筆驗（走私洞 `b_glass_shore_villas` F4、骨場深處 `b_rustbelt_boneyard` F7、荒地邊緣 `b_rustbelt_mech_graveyard` F8、神社坡防空洞 `b_sakuramachi_shrine_hill` F7、維修井 `b_crown_service` F10，加原有兩個）；不得有 `entrance` 的 `_state`；入口 F 在設施表裡；版面 M、P、L 的 kind 與區域資料的鍵**雙向**對得上（原本只驗單向）；`light`、`refresh.mode` 在合法值內。帝國座與貨櫃迷宮的指名斷言、`grade` 等不寫的斷言照舊 |
| `test_slice_a.TransitTest.test_lines` | 只有櫻線與輕軌整條進包；缺站名單 `{東門、精煉廠、薔薇驛、骨場、玻璃岸、玻璃岸遊艇碼頭}` → 5 條線全部 `_state` 為空、沒有任何缺站；紅線其餘站的 block、at 照舊、**加東門在 `b_rustbelt_east_gate`**；站數等於 DISTRICTS 站表的站數（從文件數）；四種交通都有線。每一站的設施名字等於「線名「站名」」的檢查照舊 |
| 新增 `test_pack_entries_and_refs` | （沒有）→ `transit.pack_entries` 讓五條線全進、`rejected` 空；`ref_problems` 對真資料 0 個，壞的 block、壞的 at、重複的站 id、包裡缺 `map_<block>` 都抓得到；假的空標記表時整批不進包 |

## 3. BF2／BE4：轉換器

| 檔 | 原 → 後 |
|---|---|
| `maps.py` `convert_layouts` | 設施表（`facilities`）只收 `kind == 'block'` 的 `F` → 街區與橋接區都收（鍵是街區或橋接區 id）；檔頭說明加一行。連帶：`stop_markers()` 會把橋接區的 F 也列出來（外環公路的 F 名字不再是死的）；區域入口的名字比對也會看橋接區的 F，7 處入口仍各找到剛好一個（測試驗） |
| `transit.py` | `main()` 裡「進包／不進包」的那段拆成 `pack_entries(r)`（回 `(entries, src, rejected)`）；新增 `ref_problems(entries, layouts, special_map_ids)`：每一站的 `block` 是畫好的街區或橋接區（並且包裡有 `map_<block>`）、`at` 是那張圖的 F、F 的名字是「線名「站名」」、同一條線站 id 不重複 |
| `build_slice_a.py` | `transit_line` 不再讀 `out/transit_line.json`，直接讀 `transit.convert()`，整條線每一站都找到設施的才進包（沒進的印出來）；進包後跑 `ref_problems`，有問題印出來並退出碼 1；輸出的「0 筆」清單現在是空的 |

## 4. SITES／DISTRICTS：逐列「原文 → 改寫後」

### BF3　15 個要地入口的落層（寫進「進入」括號末尾；落層以 LAYOUTS 第 31～34 節圖上的 `E` 所在層為準）

| 出處 | 括號末尾補上 |
|---|---|
| SITES 7.1 蜜腺療養院 | 「舊門禁 `requires` 旗標 `site:nectar:old_pass`）」→「…`site:nectar:old_pass`。落層（DRAW-4 BF3，LAYOUTS 第 31 節）：掛號 1F；送醫材 1F（後門）；試驗田的轉送車 B1；舊門禁 2F（套房側門））」 |
| SITES 7.2 外海平台 | 「…AUDIT-sliceC S14）」→「…AUDIT-sliceC S14。落層（DRAW-4 BF3，LAYOUTS 第 32 節）：接駁船、自己的船 甲板；邀請 俱樂部層）」 |
| SITES 8.1 精煉廠 | 「…管線 `site:refinery:pipe`）」→「…`site:refinery:pipe`。落層（DRAW-4 BF3，LAYOUTS 第 33 節）：油罐車 大門；班車 發酵槽區；管線 蒸餾塔）」 |
| SITES 8.2 星旗前進基地 | 「…入口不能從任務區域來。AUDIT-sliceC S14）」→「…AUDIT-sliceC S14。落層（DRAW-4 BF3，LAYOUTS 第 34 節）：舊識別證、圍牆缺口 圍牆；補給車、團員證 跑道與機庫；傭兵招募 營區）」 |

（4＋3＋3＋5＝15 個。DRAW-4 表裡「我定」的 7 個落層，原文沒有反對，照寫。）

### BF1　接駁船

| 出處 | 原文 → 改寫後 |
|---|---|
| SITES 7.2「進入」的資料括號 | 「接駁船 `from` 遊艇碼頭（`b_glass_shore_marina`）的接駁設施；」→「…的設施「接駁船（外海平台）」（DRAW-4 BF1：入口就是這個設施，不是橋接區）；」 |
| SITES 7 遊艇碼頭 設施欄 | 「→ 接駁船（外海平台）、」→「→ 接駁船（外海平台）（外海平台的入口設施；接駁船不畫成橋接區，這一處的事件掛在這個設施，DRAW-4 BF1）、」 |
| DISTRICTS 1.3 區內橋接區表，接駁船列「通往」 | 「外海平台」→「外海平台（這一處沒有畫成橋接區：它是遊艇碼頭的設施「接駁船（外海平台）」，事件掛在這個設施，SITES 第 7 節；DRAW-4 BF1）」 |

### BF5　三處入口名

| 出處 | 原文 → 改寫後 |
|---|---|
| SITES 7 別墅區 設施欄 | 「**廢教堂**（懸崖上）、」→「**廢教堂**（懸崖上，地下通懸崖下的走私洞；任務區域的入口，第 11 節）、」 |
| SITES 7 遊艇碼頭 設施欄 | 「→ 懸崖下的走私洞（第 11 節）」→「海蝕洞（走私洞的下層，漲潮會淹；`landmark`，只是名字，走私洞的入口在別墅區的廢教堂）」 |
| SITES 11 表，走私洞「入口」 | 「廢教堂的地下（資料的 `entrance` 只能一個；遊艇碼頭的海蝕洞寫成漲潮會淹的下層，在 `look` 裡交代）」→「別墅區的廢教堂（設施「廢教堂（懸崖上，地下通懸崖下的走私洞）」；資料的 `entrance` 只能一個；遊艇碼頭的「海蝕洞」是漲潮會淹的下層，只是名字，在 `look` 裡交代）」 |
| SITES 8 骨場 設施欄 | 「…壓扁的車（只是名字，翻找要進骨場深處）」→「…壓扁的車（只是名字，翻找要進骨場深處）、**骨場深處的入口**（→ 骨場深處，第 11 節）、→ 外環巴士「骨場」」 |
| SITES 11 表，骨場深處「入口」 | 「骨場」→「骨場的設施「骨場深處的入口」」 |
| SITES 4 神社坡 設施欄 | 「→ 防空洞入口（第 11 節）」→「→ 神社坡的防空洞入口（第 11 節）」（對上 LAYOUTS 17.5 的 F7 名字） |
| SITES 11 表，防空洞「入口」 | 「稻荷神社的後山」→「神社坡的設施「神社坡的防空洞入口」（稻荷神社的後山）」 |
| SITES 11 表，荒地邊緣、維修井「入口」 | 「機甲墳場的出口」→「機甲墳場的設施「荒地邊緣」（機甲墳場的出口）」；「服務層」→「服務層的設施「維修井入口」」（只把設施名字寫明，意思沒變） |
| SITES 11.1 防空洞、維修井標題段 | 入口「防空洞入口」→「神社坡的防空洞入口」；「圖待畫」→「圖在 LAYOUTS 第 38 節」、「圖在 LAYOUTS 第 39 節」 |

### BF7　外環巴士五站與紅線東門

| 出處 | 原文 → 改寫後 |
|---|---|
| SITES 7 別墅區 設施欄 | 「…天使急救白金待命站、→ 林蔭道」→「…天使急救白金待命站、→ 外環巴士「玻璃岸」、→ 林蔭道」 |
| SITES 8 東門外 設施欄 | 「→ 外環巴士、→ 東門」→「→ 外環巴士「東門」、→ 地鐵紅線「東門」、→ 東門」 |
| SITES 8 廠前鎮 設施欄 | 「…診所、雜貨」→「…診所、雜貨、→ 外環巴士「精煉廠」」 |
| SITES 8 薔薇驛 設施欄 | 「載具改裝、→ 南門」→「載具改裝、→ 外環巴士「薔薇驛」、→ 南門」 |
| SITES 8 外環公路段 | 「那張 9 × 5 小地圖」→「那張 25 × 5 小地圖（公路型的橋接區畫長，DRAW-4）」（和 LAYOUTS 30.1 對齊） |
| DISTRICTS 1.2.1 站表，紅線 | 「`east_gate`「東門」＠（待街區：街區表沒有這一站）」→「`east_gate`「東門」＠`b_rustbelt_east_gate`（東門外；與外環巴士同站換乘，DRAW-4 BF7）」 |
| DISTRICTS 1.2.1 站表，外環巴士 | 「`refinery`「精煉廠」＠（待街區：廠前鎮的設施欄沒寫巴士站） — `rose_station`「薔薇驛」＠（待街區） — `boneyard`「骨場」＠（待街區） — `glass_shore`「玻璃岸」＠（待街區）（…）」→「…＠`b_rustbelt_factory_town` — …＠`b_rustbelt_rose_station` — …＠`b_rustbelt_boneyard` — …＠`b_glass_shore_villas`（別墅區）（原文寫「鏽帶各站（精煉廠、薔薇驛、骨場）」；四站的街區與設施是 DRAW-4 BF7 補的，SITES 設施欄已寫）」 |
| DISTRICTS 1.3 地圖規模 | 「（公路型的橋接區畫長：海岸公路 17 × 5）」→「（…：海岸公路 17 × 5、外環公路 25 × 5）」 |

### BF4　SITES 11.1 補三處（和 DOC-BA、IMP-22 同格式；等級、敵人、後果、東西都是我先定的，見 BG3）

標題「四個任務區域的資料（BA1、IMP-22，暫定）」→「七個…（BA1、IMP-22、IMP-23，暫定）」；開頭那句補上三處的 id，並說明走私洞、骨場深處、荒地邊緣的 kind 名字是 DRAW-4 畫圖時暫擬的（LAYOUTS 第 35～37 節），這一節照圖上的 kind 補資料，防空洞與維修井的 kind 是 IMP-22 先定、DRAW-4 照標的；「四個區域都沒有 `requires`」→「七個…」並補三處的刷新；「這四筆區域資料…」→「這七筆…」；末尾加一行說明三處的等級依據。新增三張表（kind 全部取自圖上，雙向對過）：

| 區域 | 項 | 補上 |
|---|---|---|
| 懸崖下的走私洞（`ar_smuggler_cave`） | 總述 | `grade: 3`（QUESTS 酒窖戰鬥寫 III 級）；`light: dark`、`refresh: never`（漲潮時下層淹沒，`flood.tide` 之後補）；`district: glass_shore`；入口是別墅區「廢教堂（懸崖上，地下通懸崖下的走私洞）」；`map_ar_smuggler_cave`，2 層 |
| | `nightfeast`（M） | 黑派侍從 `en_bnq_attendant` III ＋ 甜派茶會客 `en_bnq_guest` III，`faction: banquet`，`cover: medium` |
| | `smuggler`（M） | 私兵・見習騎士 `en_bs_trooper` III，`faction: blackspring`，`cover: dense` |
| | `slip`（P） | 名「濕滑的石階」，`fail`：`hp` −6，不接戰鬥 |
| | `wine`（L） | `table`：C$60（3）、`it_medgel_2`（2）、`it_smoke_2`（1） |
| | `contraband`（L） | `table`：C$120（3）、`it_stop_bleed`（1）、`it_wake_up`（1） |
| 骨場深處（`ar_boneyard_deep`） | 總述 | `grade: 2`；`light: night`（暫定）、`refresh: regen`（`days: 1`）；`district: rustbelt`；入口是骨場「骨場深處的入口」；`map_ar_boneyard_deep`，3 層 |
| | `mover`（M） | 巡邏無人機 `en_drone_patrol` II ＋ 蜘蛛砲台 `en_drone_spider` II，不寫 `faction`，`cover: dense` |
| | `scav`（M） | 看貨人 `en_strp_picker` II ＋ 拆件師傅 `en_strp_cutter` II，`faction: strippers`，`cover: medium` |
| | `collapse`（P） | 名「垮下來的廢料」，`fail`：`hp` −8，不接戰鬥 |
| | `junk`（L） | `table`：C$30（3）、`it_medgel_1`（2）、`it_smoke_1`（1）、`it_noise_pack`（1） |
| | `part`（L） | `table`：C$80（3）、`it_coolant_2`（2）、`it_script_eraser_2`（1）（「稀有零件」用已有的物品與現金代替，不引 ITEMS 才有的 `part_`） |
| 荒地邊緣（`ar_wasteland_edge`） | 總述 | `grade: 2`；`light: night`（暫定）、`refresh: week`（輪替的其他小圖還沒有，BF6）；`district: rustbelt`；入口是機甲墳場「荒地邊緣」；`map_ar_wasteland_edge`，2 層（第一張小圖） |
| | `drifter`（M） | 車族槍手 `en_rose_gunner` II ＋ 驛站的獵人 `en_rose_hunter` II，不寫 `faction`（無主），`cover: medium` |
| | `wreck`（M） | 蜘蛛砲台 `en_drone_spider` II ＋ 護盾無人機 `en_drone_shield` II，不寫 `faction`，`cover: dense` |
| | `sandpit`（P） | 名「流沙坑」，`fail`：`hp` −6，不接戰鬥 |
| | `fuel`（L） | `table`：C$30（3）、`it_coolant_1`（2）、`it_smoke_1`（1） |
| | `stash`（L） | `table`：C$60（3）、`it_medgel_1`（2）、`it_zip_tie`（1）、`it_noise_pack`（1） |

敵人 id 與等級範圍查過 `tools/import/out/enemy.json`（`en_bnq_attendant` 2～3、`en_bnq_guest` 2～4、`en_bs_trooper` 2～4、`en_drone_patrol` 1～3、`en_drone_spider` 2～4、`en_drone_shield` 2～4、`en_strp_picker`／`cutter` 2～3、`en_rose_gunner`／`hunter` 2～3，都含取用的等級）；物品全是 `engine/data/rules/items.json` 已有的 `it_`。

## 5. LAYOUTS：有沒有碰

**一行都沒有改。** 讀法不需要新的固定寫法：外環公路的 F 照原有的標記表格式就讀得到（`maps.py` 的 F 收集只是不再限制街區）。有兩處 LAYOUTS 自己的文字過時了，交文件代理（BG5）。

## 6. 覆蓋盤點：SITES／DISTRICTS 列出的圖，LAYOUTS 有沒有

做法：從 SITES、DISTRICTS 取出所有 `b_`、`br_`、`st_`、`ar_` id，對 `convert_layouts()` 進包的 `special_map`（共 84 份，加 COMMISSION_MAPS 的 31 份單張模板，不在這裡比）。

| 種類 | 文件列的 | LAYOUTS 有 | 還沒畫 |
|---|---|---|---|
| 街區 `b_` | 39（SITES 第 2～9 節） | 33（蜂巢 5、四十二番街 6、櫻町 5、冠冕區 4、舊港 5、玻璃岸 3、鏽帶 5） | **6**：地下層全部——`b_under_platform_market`（月台市）、`b_under_drain_hall`（排水大廳）、`b_under_relay`（轉播站）、`b_under_bookstreet`（書店街）、`b_under_backbone`（骨幹）、`b_under_sanctum_front`（聖堂前） |
| 橋接區 `br_` | 31（DISTRICTS 1.3：大區之間 12＋區內 19） | 24（12 處大區之間全有；區內 12） | **7**：`br_glass_shore_shuttle`（接駁船，**照 BF1 不畫成橋接區**，入口是遊艇碼頭的 F）、地下層 6 處——`br_under_catways`（貓道）、`br_under_shaft_relay`、`br_under_shaft_books`、`br_under_shaft_backbone`、`br_under_shaft_sanctum`（豎井 ×4）、`br_under_tunnel`（隧道） |
| 要地 `st_` | 18（SITES；DISTRICTS 與 SITES 第 10 節數 17 處，不含布丁） | 15（蜂巢 2、四十二番街 2、櫻町 2、冠冕區 3、舊港 2、玻璃岸 2、鏽帶 2；都畫了所有層） | **3**：`st_datacenter`（廢棄資料中心，地下層 4 層）、`st_cathedral`（聖堂，地下層 3 層）、`st_pudding_arcade`（布丁的遊樂場，千本通，2 層；SITES 寫「不是要地」，但有 `st_` id 與 2 層，要不要畫由總指揮定，BG6） |
| 任務區域 `ar_` | 10（SITES 第 11 節） | 7（帝國座的地下、貨櫃迷宮、走私洞、骨場深處、荒地邊緣、神社坡的防空洞、維修井） | **3**：`ar_cat_maze`（貓道迷宮，3 層）、`ar_rain_drain`（雨季的排水道，4 層）、`ar_chute`（垃圾滑道，3 層；SITES 寫 `map_chute` 與區域條目在引擎暫定資料裡已有，但 LAYOUTS 沒有正式版面） |
| 沒有正式版面但 SITES 提到的別的圖 | — | — | SITES 第 12 節與 COMMISSION_MAPS 的現實面模板（`map_office_small` 等 31 份）是模板，不在 LAYOUTS；內海的固定地點（SITES 第 13 節）是網內版面，不在 LAYOUTS 的範圍 |

合計還沒畫的：**街區 6、橋接區 6（不含接駁船）、要地 2（不含布丁；含布丁 3）、任務區域 3**；整批都是地下層（街區 6、橋接區 6、要地 2、區域 2）加垃圾滑道、布丁的遊樂場。地下層在 LAYOUTS 開頭寫「隨進度補」，應是下一批（DRAW-5）。

## 7. 問題（BG1 起）

- **BG1　切片 A 整包的 check-pack 交通線 21 條錯，都是「引用了不存在的 block/…」；包裡沒有 `block` 這一種，要等切片 C。** 前因：`transit_line.stops[].block` 在欄位表上是對 `block` 種類的引用；LAYOUTS 的街區現在只轉成 `special_map`（`map_<id>`），`block` 內容（區、名字、設施表、出口）還沒轉。引擎的檢查是分階段報的：交通線一進包，這 21 條錯就出現在引用階段，**把原本看得到的 31 條 `commission_type` 錯蓋住了**（拿掉交通線再跑，31 錯 9 警回來）。我另外用暫存目錄裡一份只為驗證的街區殼（33 個街區，欄位 id、district（依 id 前綴猜的）、name、kind、map，不進專案）疊上去跑 check-pack：交通線 0 錯（只剩殼自己的 `district` 引用）。`build_slice_a.py` 自己也做了引用檢查（站的 block、at 在 LAYOUTS 與包的 `special_map` 裡找得到），0 個問題。後果：任務單寫的「`transit_line` 0 錯」在引擎的檢查上做不到，直到街區進包。選項：(a) 照現狀：交通線進包，等切片 C 轉 `block` 之後那 21 條自動消失；驗證靠 `build_slice_a.py` 的引用檢查（現行）；(b) 切片 C 之前不把交通線放進 `slice-a.pack.json`，只出 `out/transit_line.json`；(c) 補一個只轉 `block` 殼的小轉換器（id、district、name、kind、map、exits、facilities，欄位表必填的就這幾個）。建議 (a)；街區正式轉換（切片 C）排在後面，(c) 的做法其實就是切片 C 的第一步，不另開。
- **BG2　橋接區的設施 F 掛在 `block`（`kind: bridge`）上，引擎有沒有完整支援沒有查到底。** 前因：BF2 說「引擎的設施要能掛在橋接區，要查」。查到的：欄位表 `block` 的 `facilities` 對 `block`、`bridge` 兩種都適用，`engine/src/features/world/model.ts` 的格式說明也寫兩種都有；`specialMapProblems` 不禁止橋接區的 `F`，切片 A 的 `special_map` 0 錯。沒查的：設施功能（`rest`、`work`、`auction` 等）在橋接區上走不走得通（走進格子後列不列動作）。後果：轉換器與資料沒問題；真正遊玩時休息站「半途」的加油站、藍月汽車旅館能不能用，要引擎測試才知道。選項：(a) 先這樣，白箱測試時一起查；(b) 現在派一張小單查 `features/world`、`work`、`rest` 對橋接區 `block` 的處理。建議 (a)（收束準則：預設改內容配合引擎；真有缺再補）。
- **BG3　SITES 11.1 補的三處資料（等級、kind 對應的敵人、後果、東西）是我定的，原文沒有。** 前因：SITES 第 11 節的表只有「裡面有什麼」（夜宴社的酒窖與走私品；還會動的東西與稀有零件；廢加油站、車族營地、沙暴），LAYOUTS 只標 kind。我照 DOC-BA 的做法，等級取敵人名冊範圍與任務寫的 III（走私洞，QUESTS 酒窖戰鬥寫「III 級的茶會主人」）／II（另兩處，前期的鏽帶），敵人用名冊裡貼近描述的（夜宴社的人用 `banquet`、走私的人用黑泉的見習騎士、骨場的機器無主、拆體客用 `strippers`、車族無主），後果取 −6／−8 `hp` 不接戰鬥（和帝國座同量級），東西只用 `it_` 與現金。後果：這些數字會直接進切片 C 的區域資料；`part`（稀有零件）用冷卻劑與腳本橡皮擦代替，沒有真的零件。選項：(a) 照這樣，平衡時再調（現行）；(b) 骨場深處的 `part` 改引 ITEMS 的 `part_` id（會碰 BB3：引擎暫定資料沒有）；(c) 走私洞降成 II。建議 (a)。
- **BG4　`flood.tide`（走私洞）與 `rotate`（荒地邊緣）的資料仍沒有。** 前因：SITES 與 LAYOUTS 都寫「之後補」；`rotate` 要其他小圖的 id（BF6 先這樣）。後果：切片 C 轉 `area` 時這兩個欄位留空，走私洞下層漲潮不淹、荒地邊緣只有一張圖。這是已知欠帳，沒有新的選項；列出來免得漏。建議照 BF6 的審定（先這樣）。
- **BG5　LAYOUTS 有兩處文字過時，我沒有改（不准碰）。** (1) 第 23 行「通往還沒畫的圖（鏽帶、玻璃岸）的橋接區，那一端先寫對面街區的 id…等那一區畫好再配」：現在佔位是 0 個。(2) 第 35～37 節開頭條列「`M`、`P`、`L` 的 kind 是暫擬的（BF4），SITES 11.1 還沒有這個區域的資料」：現在 11.1 有了。另 DISTRICTS 1.2.1 站表的表頭文字還寫「`at` 都是（待版面）」（`at` 其實早已由 `transit.py` 照 LAYOUTS 填，轉換器讀表頭時只比前兩個字，不受影響），我也沒改，免得動到轉換器認的格式。選項：(a) 派文件代理順手改這三處；(b) 不管。建議 (a)。
- **BG6　布丁的遊樂場（`st_pudding_arcade`）要不要畫。** 前因：SITES 4.3 寫「**不是要地**，不算進第 10 節的 17 處」，但給了 `st_` id、2 層、一張權限層表。DRAW-3 的櫻町要地 5 處不含它；DISTRICTS 的要地數也是 17。後果：LAYOUTS 沒有它的版面，轉換器的 `site` 不會有它；SITES 的設施欄指到它。選項：(a) 當要地畫（2 層）；(b) 當街區的一部分，不畫；(c) 等需要時再說。建議 (c)，下一批畫地下層時一起決定。
- **BG7　DISTRICTS 1.3 的橋接區總數（「12 ＋ 19」）是設計書的總數，不是已畫的數。** LAYOUTS 現在畫了 24 張（12 處大區之間全有、區內 12 處；接駁船照 BF1 不畫、地下層 6 處還沒畫）。我沒有改這個數字。不需要回覆。

## 總指揮審定 BG1～BG7（2026-12-05）

- BG1：(b) 切片 C 轉出 `block` 之前，交通線不進切片 A 的包（自己的引用檢查保留）；交回 IMP-23 代理改。
- BG2：白箱時查橋接區設施的功能。
- BG3：照這樣，平衡時再調。
- BG4、BG7：知悉。
- BG5：三處過時文字總指揮已改（LAYOUTS 出口配對說明、LAYOUTS 35～37 節一句、DISTRICTS 站表的 `at`）。
- BG6：布丁的遊樂場與垃圾滑道，交給地下層那一批畫圖單（DRAW-5）一起決定。

## 8. 追加（總指揮審定 BG1 選 (b)）

- `build_slice_a.py` 加開關 `INCLUDE_TRANSIT = False`：交通線仍讀 `transit.convert()` 並做引用檢查（對 LAYOUTS 與 special_map，0 個問題），但不寫進 `slice-a.pack.json`；切片 C 轉出 `block` 之後把它改 True。新增測試 `BuildTransitSwitchTest`；單元測試 237 個全過。
- 重轉切片 A：包的輸出 `0 筆：transit_line`；check-pack（`--fill-legacy`）**31 錯 9 警**，31 錯全是已知 `commission_type`，`special_map` 0 錯 0 警。`python3 tools/docs/check.py` 0 個問題。
- 第 1 節「切片 A 包的 transit_line 5 筆」與 BG1 的選項現在以本節為準（BG1 已審定 (b)）。
