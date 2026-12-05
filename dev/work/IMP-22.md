# IMP-22（cpp-data；DRAW-3 後續：BD1～BD4、BD6、BD8、AZ3 換指；2026-12-05）

- 依據：[DRAW-3](DRAW-3.md)（BD1～BD8 與末尾的總指揮審定）、[IMP-21](IMP-21.md) 第 4 節、[DOC-BA](DOC-BA.md)（SITES 11.1 的寫法）、[tools/import/README.md](../../tools/import/README.md)。
- 動了：`tools/import/tests/test_layouts.py`、`tools/import/tests/test_slice_a.py`、`docs/world/SITES.md`、`docs/world/DISTRICTS.md`、`docs/content/QUESTS.md`（1 處）、`dev/work/IMP-21.md`（第 4 節 1 列）、`dev/work/DRAW-2.md`（補一行「AZ3 已套用」）、`docs/log/DECISIONS.md`、`dev/work/import-plan.md`（第 8 節）。沒碰 `docs/content/LAYOUTS.md`、`engine/src/`、`ui/`；沒 commit、沒 stash。（工作樹裡 `engine/src/` 的幾個修改不是這張單做的。）
- 檢查：`tools/import` 單元測試 234 個全過（動工前 8 個失敗）；`python3 tools/docs/check.py` 63 個檔案 0 個問題；重轉切片 A（`build_slice_a.py`）後 `cd engine && npm run check-pack -- --fill-legacy ../tools/import/out/slice-a.pack.json`：31 錯 9 警，31 錯全是已知的 `commission_type`；`special_map` 93 份 **0 錯 0 警**。沒跑引擎全套。

## 1. 前後數字

| 項 | 前 | 後 |
|---|---|---|
| `tools/import` 單元測試 | 234 個中 8 個失敗 | 234 個全過 |
| 測試裡寫死的圖數 | 6 處（16／13／6／2／6、29、69、37、43、42、44） | 0 處（改從 LAYOUTS 的標題數，見第 2 節） |
| check-pack（切片 A） | 31 錯 9 警（DRAW-3 已量到），`special_map` 0 錯 | 同，`special_map` 93 份 0 錯 0 警 |
| SITES 11.1 的任務區域 | 2 處有資料（帝國座、貨櫃迷宮） | 4 處（加神社坡防空洞、維修井） |
| QUESTS 的 `map_paradise_1f` | 1 處 | 0 處（LAYOUTS 與包裡的歷史說明不算） |

## 2. BD8：測試（逐項，原 → 後）

做法：新增 `doc_counts()`（`test_layouts.py`），用 `md.headings` 數 LAYOUTS 的標題：b_ 街區、br_ 橋接區、`st_`／`ar_` 的第二級標題、沒有 id 的大節底下的圖（quest）、有 id 的樓層（第四級，或沒有第四級子節的第三級）。期望值從文件算，**不是把數字換成新數字**；另加「每一種都大於 0」，免得數成 0 也過關。

| 測試 | 原 → 後 |
|---|---|
| `test_counts_and_kinds` 各 kind 張數 | 寫死 `{block 16, bridge 13, site 6, area 2, quest 6}` → 等於 `doc_counts()`（現在是 25／19／11／2／5）且全部 > 0 |
| 同上，b_／br_ 標題數 | 寫死 29 → `block + bridge`（44） |
| 同上，總層數 | 寫死 69 → `doc_counts()` 的層數 |
| 同上，各 kind 大小 | 要地、區域全 11×9 → 加例外：`map_st_paradise` 的 `f1` 是 13×9（BD5）；橋接區 `[7,3]`／`[9,5]` → 加例外：`map_br_coast_road` 是 `[17,5]`（BD3）。其餘仍嚴格 |
| `test_doc_ids_and_coverage` | 37 → 非 quest 的圖數（57）；`len(ids) - 31 == 43` → `== 全部圖數`（62） |
| `test_exits_paired` | `len(ex) == 29` → 出口表的份數等於畫好的街區＋橋接區張數，且出口總數等於這些圖上 `E` 標記的總數（原本逐張的對照照舊） |
| `test_placeholders_ay5` | 5 個佔位 → 3 個：`b_glass_shore_club_street`、`b_rustbelt_east_gate`、`b_rustbelt_rose_station`；另加「佔位不是已畫好的街區」「每個佔位都有出口」（原本 `b_sakuramachi_denki` 兩個出口那一行拿掉，它現在是真的街區） |
| `test_quest_maps_az1` | 名單去掉 `map_paradise_1f`（5 張）；遭遇點 16 → 14；`E` 10 → 9（樂園 1F 的 2 個遭遇點與 1 個入口移到 `map_st_paradise`） |
| `test_tolerates_extra_sections` | 43 → 等於 `self.v['entries']` 的數量（62） |
| `test_unreadable_sheet_is_held` | 42 → 上一項減 1（61） |
| `test_slice_a.TransitTest.test_lines` | 「每條線都帶 `stops[].block、at`」、「填了 8 站」、紅線 4 站 → 有缺站的線才帶這個 `_state`（而且 `_state` 只有這一鍵、缺的站名都寫在裡面）、站都找到的線 `_state` 為空；進包的線＝`{地鐵櫻線, 輕軌環線}`；缺的站＝`{東門, 精煉廠, 薔薇驛, 骨場, 玻璃岸, 玻璃岸遊艇碼頭}`；紅線另外 4 站的 block／at 照舊，第一站是 `b_crown_plaza` |

其他仍寫死的（沒動、仍過）：`stop_markers` 三個站、`test_area_data_ay7` 兩個區域、`(ok, bad) == (30, 0)` 等，都是指名的具體項目，不是筆數。

## 3. SITES／DISTRICTS／QUESTS：逐列「原文 → 改寫後」

### BD1　劇場通補本社的門

| 出處 | 原文 → 改寫後 |
|---|---|
| SITES 4 劇場通 設施欄 | 「…親衛隊的據點 ×3、警備局崗哨、巨型螢幕廣場、→ 地鐵櫻線「櫻町劇場前」…」→「…親衛隊的據點 ×3、**緋櫻映畫本社的正門**、警備局崗哨、巨型螢幕廣場、→ 地鐵櫻線「櫻町劇場前」…」 |

### BD2　站名

| 出處 | 原文 → 改寫後 |
|---|---|
| SITES 5 中央廣場 | 「→ 地鐵「冠冕中央」」→「→ 地鐵紅線「冠冕中央」、→ 地鐵櫻線「冠冕中央」」 |
| SITES 4 電器街 | 「潛艙店、→ 拱廊」→「潛艙店、→ 輕軌環線「櫻町」、→ 拱廊」 |
| SITES 5 濱海 | 「渡輪「冠冕濱海」碼頭」→「渡輪「冠冕區濱海」」 |
| DISTRICTS 1.2.1 輕軌環線列 | 「`sakuramachi`「櫻町」＠（待街區：街區表沒有這一站）」→「`sakuramachi`「櫻町」＠`b_sakuramachi_denki`（電器街，輕軌高架的下面）」 |

### BD3

| 出處 | 原文 → 改寫後 |
|---|---|
| DISTRICTS 1.3 橋接區的大小欄 | 「大區之間 9 × 5；區內 7 × 3」→「大區之間 9 × 5（公路型的橋接區畫長：海岸公路 17 × 5）；區內 7 × 3」 |

### BD4　要地入口落層（寫進 SITES 各要地「進入」的括號，來源一律是 DRAW-3 的 BD4 表與 LAYOUTS 對應節）

| 出處 | 括號末尾補上 |
|---|---|
| SITES 4.1 緋櫻映畫本社 | 「落層：正門 1F；服務口 1F（整備庫那側）；舊舞台機坑 1F（整備庫）；屋頂 5F」 |
| SITES 4.2 奉公課分館 | 「落層：預約的正門 1F；醫療廢棄物出口 1F（等候室那側，不直通 B1）；說服榊帶你下去 3F（榊的手術室）」 |
| SITES 5.1 緋櫻塔 | 「落層：正門（社員證）1F，要過 1F 大廳的掃橋閘門；被邀請 1F，不經掃橋閘門；服務層的貨梯 2F；6F 的空橋 6F」 |
| SITES 5.2 夜鶯核心機房 | 「落層：維修通道 G；工程師的憑證 G（要過生物掃描）；夜鶯島的切入口 B1（從內海打穿之後走運維層）」 |
| SITES 5.3 樂園 | 「落層：會員資格 1F（會員大廳）；被拍賣 B1（展示間，從展示的地方開始）；貨運通道 1F 的衣帽間」 |

### BD6　SITES 11.1

標題「兩個任務區域的資料（BA1，暫定）」→「四個任務區域的資料（BA1、IMP-22，暫定）」；開頭那句補上兩處新區域，並說明它們的 kind 名字以這一節為準（圖還沒畫）；末尾「兩個區域都沒有 `requires`」→「四個區域都沒有 `requires`」；補一行神社坡防空洞不重擺、維修井每次進去重擺 M、L；「這兩筆…還沒有」→「這四筆…還沒有」。新增兩張表（和 DOC-BA 同格式，數字是先定的、平衡時再調）：

| 區域 | 項 | 原文 → 補上 |
|---|---|---|
| 神社坡的防空洞（`ar_shrine_bunker`） | 總述 | （沒寫）→ `grade: 2`；`light: dark`、`refresh: never`（取自 SITES 11 的表）；`district: sakuramachi`；入口是神社坡的「防空洞入口」；地圖 `map_ar_shrine_bunker`，2 層，圖待畫 |
| | `tokko`（M） | → 特攻隊員 `en_tokko_member` II ＋ 後輩 `en_tokko_kohai` II，`faction: tokko`，`cover: medium` |
| | `turret`（M） | → 蜘蛛砲台 `en_orihime_spider` II，`cover: dense`，不寫 `faction` |
| | `wire`（P） | → 名「絆線與朽壞的鐵梯」，`fail`：`hp` −6，不接戰鬥 |
| | `crate`（L） | → `table`：C$30（3）、`it_medgel_1`（2）、`it_smoke_1`（2）、`it_noise_pack`（1） |
| | `armory`（L） | → `table`：C$60（3）、`it_medgel_2`（1）、`it_smoke_2`（1） |
| 維修井（`ar_service_shaft`） | 總述 | （沒寫）→ `grade: 2`；`light: dark`、`refresh: leave`（取自 SITES 11 的表）；`district: crown`；入口是服務層的「維修井入口」；地圖 `map_ar_service_shaft`，3 層（垂直），圖待畫 |
| | `drone`（M） | → 巡邏無人機 `en_orihime_patrol` II ＋ 蜘蛛砲台 `en_orihime_spider` II，不寫 `faction`，`cover: dense` |
| | `cleaner`（M） | → 保全機娘 `en_orihime_guardroid` II，不寫 `faction`，`cover: medium` |
| | `fan`（P） | → 名「風扇」，`fail`：`hp` −8，不接戰鬥 |
| | `laser`（P） | → 名「雷射柵」，`fail`：`hp` −6，再 `fight: drone` |
| | `locker`（L） | → `table`：C$30（3）、`it_medgel_1`（2）、`it_coolant_1`（2）、`it_zip_tie`（1） |

敵人 id 與等級範圍查過 `engine/data/world/enemies.json`（`en_tokko_member`／`kohai` 2～3、`en_orihime_spider` 2～3、`patrol` 1～2、`guardroid` 1～3，都含 II）；物品全是 `engine/data/rules/items.json` 已有的 `it_`（沒有再用 ITEMS 才有的 `part_`、`tool_`，免得又碰 BB3）。

維修井的入口設施：

| 出處 | 原文 → 改寫後 |
|---|---|
| SITES 5 服務層 設施欄 | 「…→ 地下層入口、→ 夜鶯核心機房的方塊」→「…→ 地下層入口、→ 維修井入口（第 11 節）、→ 夜鶯核心機房的方塊」（寫法同神社坡的「→ 防空洞入口（第 11 節）」） |

LAYOUTS 的服務層圖（18.4）**沒有改**（見 BE2）。

### AZ3　換指（QUESTS 5116）

| 出處 | 原文 → 改寫後 |
|---|---|
| QUESTS 5116 伊甸園，現實面的地圖 | 「第 3、4 階段用 `map_paradise_1f`（樂園 1F，圖在 LAYOUTS 第 16 節；樂園也是要地「伊甸園本店」，要地的 1F 照這張）：白薇從 2F 的包廂看得到全部。」→「第 3、4 階段用要地 `map_st_paradise` 的 `f1`（樂園 1F，圖在 LAYOUTS 第 25.1 節；遭遇點 ①②，只有詞條帶來麻煩時才開打；樂園也是要地「伊甸園本店」）：白薇從 2F 的包廂看得到全部。」（「要地的 1F 照這張」整句拿掉；第 1 階段 `map_club` 不動） |
| IMP-21 第 4 節 spot 對照，伊甸園列 | 「③④ `map_paradise_1f` / 只有詞條帶來麻煩時才開打：①②；…」→「③④ `map_st_paradise` 的 `f1` / …（IMP-22 改；原 `map_paradise_1f`，DRAW-3 併入要地）」 |
| DRAW-2「之後要換的每一處」 | 末尾加一行「AZ3 已套用（DRAW-3；QUESTS 與 IMP-21 的 spot 對照由 IMP-22 改指）」 |

## 4. 問題（BE 起編號）

- **BE1　SITES 11.1 兩處新區域的等級、kind 名字、敵人搭配，都是我照 DOC-BA 的慣例先定的。** 前因：SITES 11 的表只有「裡面有什麼」（戰時的物資、特攻姬的武器庫；風扇、雷射柵、清潔機），沒有等級與 kind 名；LAYOUTS 也還沒有這兩張圖，kind 名沒地方可以照。後果：DRAW-4 畫這兩張圖時要用我定的 kind 名（防空洞：`tokko`、`turret`、`wire`、`crate`、`armory`；維修井：`drone`、`cleaner`、`fan`、`laser`、`locker`）；等級取 2，是因為維修井要用的織女系敵人（巡邏無人機 1～2、蜘蛛砲台 2～3、保全機娘 1～3）都含 II，III 的話巡邏無人機超出範圍。冠冕區的地方只有 II，可能比帝國座（同 2）輕，但敵人名冊沒有更合適的無主機器。選項：(a) 照這樣（現行）；(b) 維修井改 `grade: 3`，換成 III 級才有的敵人（例如 `en_hz_patrol` 警備局巡查，會變成有主勢力的地方）；(c) 防空洞也升 3（特攻隊長 `en_tokko_captain` 是 III）。建議 (a)；平衡時再調（本批不平衡）。另兩個 id 我用了 `district: sakuramachi`、`district: crown`（照 `build_dicts.py` 的 `DISTRICT_IDS`），圖 id 取 `map_ar_shrine_bunker`、`map_ar_service_shaft`。
- **BE2　維修井的入口設施，SITES 補了，LAYOUTS 服務層（18.4）沒有對應的 `F`。** 前因：工單說 LAYOUTS 的服務層圖不要改，所以只改了 SITES 的設施欄（加「→ 維修井入口（第 11 節）」）。後果：服務層現在 SITES 比圖多一個設施（圖 F1～F9 沒有維修井入口，也沒有第 10 個 F）；轉換器切片 C 轉 `area` 時，`ar_service_shaft` 的 `entrance.facility` 找不到可填的 `F`。神社坡的「防空洞入口」圖上已經有（`b_sakuramachi_shrine_hill` 的 F7），不受影響。選項：(a) 給畫圖代理：DRAW-4 在服務層加第 10 個 `F`「維修井入口」（服務層的南排 (7,6) 是牆，上排 (7,2)、(8,2) 之間沒有 `F`，可以挪一個牆格開成設施）；(b) 把維修井入口併進「地下層入口」那個 `F`。建議 (a)；SITES 1.1 設施「8～12 個」的上限也已經被劇場通（13）與中央廣場（11 個 F＋出口）超過，若要照字面可順手把那句改成「8～13 個左右」，這張單沒改。
- **BE3　緋櫻塔「社員證」入口在落層表裡沒有對應名字。** 前因：SITES 5.1 的入口是「社員證（緋櫻線 ④）、被邀請、服務層加上假身分、6F 的空橋」四個，DRAW-3 的 BD4 表寫的是「正門（過掃橋閘門）、被邀請、服務層的貨梯、6F 的空橋」。我把「社員證」對到「正門」、「服務層加上假身分」對到「服務層的貨梯」，括號裡兩個名字都寫了（「正門（社員證）」）。後果：只是對應讀法；落層（1F、1F、2F、6F）不受影響。選項：(a) 照這個對應；(b) 改 DRAW-3 的名字。建議 (a)。
- **BE4　切片 A 包裡 `transit_line` 仍是 0 筆。** 前因：`build_slice_a.py` 的包只收必填欄都齊的筆，轉換器現在雖有 2 條線整條進包（地鐵櫻線、輕軌環線，DRAW-3 試讀過），這張單沒有改 `build_slice_a.py` 去把它們放進 `slice-a.pack.json`，包輸出仍寫「0 筆：transit_line」。後果：check-pack 沒有量到交通線的引用（站的 `block`、`at` 指到的街區與設施）。選項：(a) 下一張資料單讓 `build_slice_a.py` 收 `transit.convert()` 裡 `_state` 為空的線並進 check-pack；(b) 等紅線、渡輪、巴士的站都畫齊（玻璃岸、鏽帶）再一起收。建議 (a)，有進包的兩條現在就收，別的線之後自動加入；是小工，不屬這張單。
- **BE5　`test_lines` 與 `test_placeholders_ay5` 裡仍有指名的站名與佔位名單。** 前因：這兩個測試要驗的就是「哪些站、哪些街區還沒畫」，沒辦法完全不指名。後果：DRAW-4 畫了玻璃岸與鏽帶之後，名單會縮短，這兩個測試要跟著改（改成空名單或移除）。選項：(a) 到時候由資料代理改；(b) 現在改成「名單的每一項都不是已畫好的街區／站」的寫法，名單本身不寫死。建議 (a)，因為名單縮到空時這兩個測試本來就該改成新的語意。不需要現在回覆。

## 總指揮審定 BE1～BE5（2026-12-05）

- BE1：照現狀，平衡時再調。
- BE2：已通知 DRAW-4 在 LAYOUTS 18.4 服務層加第 10 個 `F`「維修井入口」。
- BE3：照這樣。
- BE4：`build_slice_a.py` 收整條進包的交通線，排進下一張資料單（DRAW-4 之後一起）。
- BE5：DRAW-4 之後同一張資料單改。
- 另：SITES 1.1「設施 8～12 個」由總指揮改成「8～13 個（劇場通 13，BD1）」。
