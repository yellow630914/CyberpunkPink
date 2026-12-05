# IMP-20（cpp-data；讀 LAYOUTS、AW2、AY3 寫回 SITES；2026-12-05）

- 依據：[DRAW-1](DRAW-1.md)（AY2、AY3、AY4、AY5、AY6、AY7、AY8 審定）、[DRAW-2](DRAW-2.md)（AZ1，總指揮補充：第 16 節 7 張任務專用地圖一起讀，kind `quest`）、[IMP-19-catchup](IMP-19-catchup.md) 的 AW2 審定。
- 動了：`tools/import/maps.py`（新入口 `convert_layouts`）、`transit.py`、`commission_events.py`、`dict/commission_events.json`、`tests/test_layouts.py`（新）、`tests/test_slice_a.py`、`tests/test_event_rules.py`、`README.md`、`docs/world/SITES.md`、`dev/` 紀錄。沒碰 `engine/src/`、`ui/`、`docs/content/LAYOUTS.md`；沒 commit、沒 stash。
- 檢查：`python3 tools/docs/check.py` 63 個檔案 0 個問題；`tools/import` 單元測試 232 個全過（原 217，新增 test_layouts 14、transit 1）；`cd engine && npm run check-pack -- --fill-legacy ../tools/import/out/slice-a.pack.json`：`special_map` 75 筆，**0 個錯、0 個警告**（引擎的 `specialMapProblems`）；整包 31 錯 9 警，和動工前相同（31 錯全是 `commission_type` 載入，不是這張單造成的）。`coverage.py special_map`：文件 75、包 75，兩邊都有 75。

## 1. 前後數字

| 項 | 前 | 後 |
|---|---|---|
| `special_map`（切片 A 包） | 31 份（COMMISSION_MAPS 的模板） | 75 份：加 LAYOUTS 44（街區 16、橋接區 13、要地 6、任務區域 2、任務專用 7） |
| 圖（sheets） | 53 | 123：加 70 張（街區與橋接區各 1、要地 26 層、任務區域 6 層、任務專用 9 層＝61＋9） |
| `block_exits.json`（新） | — | 29 張圖、64 個出口；佔位街區 5（6 個對面 E）；0 個「對面沒有出口」 |
| `area.partial.json`（新） | — | 2 筆（`ar_empire_basement`、`ar_container_maze`） |
| `transit_line` 站的 `block`、`at` | 0／21 | 8／21（地鐵紅線 4、地鐵櫻線 1、輕軌環線 2、渡輪 1）；5 條線仍都有站在還沒畫的街區，0 條進包 |
| EVENTS_CITY 委託副本四件事件的 `category` | 沒寫 | 四件都是 `opportunity`；`not_expressible` 3 → 2（AW1、AW3） |
| SITES 要地入口落層 | 資料括號沒寫落在哪層 | 九號塔 3、機電層 3、琉璃宮 4、井 3、熔爐 3、水下殘骸 1，共 17 個入口都寫了落層與 `E` 編號 |

## 2. 做法

- **`maps.convert_layouts()`**：重用 `parse_sheet`；寬度由尺（欄號那一行）算。`###` 帶 `b_`／`br_` id → 街區／橋接區（sheet id `main`）；`##` 帶 `st_`／`ar_` id → 要地／任務區域（每個帶 id 的 `###` 一層）；`###` 開頭寫「`map_<id>`（`kind: quest`）」→ `quest`（有 `####` 帶 id 的是多層，沒有的是單張 `main`）。不認得的節記進 `skipped`，不會讓讀法失敗（單元測試用多出一節的假文件驗過）。出處 `doc`、`section`、`line` 每筆都有。
- **AY2 出口**：入口表「通往」欄 → `exits { E: { to, arrive } }`；`arrive` 是對面指回來的那個 `E`（要剛好一個），測試驗過每一對都對得上。對 SITES 設施欄逐塊對過：SITES 指到橋接區或街區的「→」在 LAYOUTS 都找得到，LAYOUTS 多出的是直接相鄰的邊（AY2 說的）。
- **AY5 佔位**：通往 `b_sakuramachi_denki`（燈籠巷、高架橋下）、`b_sakuramachi_senbon`、`b_rustbelt_east_gate`、`b_rustbelt_rose_station`、`b_crown_plaza` 的出口，對面的 `E` 用佔位補（`placeholder: true`，編號 `E1`、`E2`…照出現順序），不報「對面沒有出口」。
- **AY6**：`map_<id>`、kind `block`／`bridge`／`site`／`area`，加 AZ1 的 `quest`。
- **AY7**：M／P／L 名字後面「（`kind`）」或「（說明，`kind`）」拆成標記的 `kind`；區域資料的鍵：帝國座的地下 `encounters` automaton、scav／`traps` wire／`caches` prop、relic；貨櫃迷宮 `encounters` scav、knocker／`traps` wire／`caches` junk。**找出它在哪**：這兩筆區域資料現在哪個檔都沒有（`engine/data/world/areas.json` 只有 `ar_chute`，是暫定示意資料；`area` 的整批轉換是切片 C 還沒開），所以只出 `out/area.partial.json`，不動引擎資料。
- **AY8**：F 的名字是「線名「站名」」→ `stop_markers()`；`transit.py` 照名字找，剛好一個才填。計程車招呼站（旅館坡）不是線，不算站。
- **F 的 `（landmark）`**：名字拆成 `kind: landmark`，名字不帶括號（見 BA3）。
- **AW2**：`commission_events.py` 讀每件的「**類型**：」，字典 `category_words`（人情 favor、麻煩 trouble、機會 opportunity、傳聞 rumor、買賣 trade、慾望 desire）；字典 `not_expressible` 去掉 AW2 一條。已重轉。

## 3. 套用紀錄（AY3、AY4 寫回 SITES；原文 → 改寫後）

| 出處 | 原文 → 改寫後 |
|---|---|
| SITES 2.1 九號塔 資料括號 | 「入口三個。屋頂的門 `requires` 旗標 `site:t9:nora_guide`；機電層的管線 `from` 機電層 B3 的通道、`requires` 旗標 `site:t9:hebo_map`；破壞正門 `alarm_minutes: 10`。」→ 各入口加落點：屋頂的門落 6F 的 `E1`、機電層的管線落 1F 的 `E1`（鐵蓋）、破壞正門落 1F 的 `E2`；加「落點照 LAYOUTS 第 7 節」 |
| SITES 2.2 機電層 資料括號 | 「三個入口都不設條件：`from` 分別是…」→ 後面加「落點依序是 B1、B3、B2 各自的 `E1`，照 LAYOUTS 第 8 節」（檢修門 B1、九號塔地下 B3、豎井 B2） |
| SITES 3.1 琉璃宮 資料括號 | 「兩個入口——正門落 1F、不設條件；會員入口落 3F、`requires` 旗標 `site:ruri:member`。…員工門 `requires` 旗標 `site:ruri:as_doll`；後門 `requires` 旗標 `site:ruri:escape_route`。」→「四個入口——正門落 1F 的 `E2`、不設條件；後門落 1F 的 `E1`、`requires` `site:ruri:escape_route`；員工門落 2F 的 `E1`、`requires` `site:ruri:as_doll`；會員入口落 3F 的 `E1`、`requires` `site:ruri:member`」（員工門與後門從「只在 requires 旗標裡提到」補成入口，AY3） |
| SITES 3.2 井 資料括號 | 「『報名當選手』那個入口 `requires`…」→「三個入口。中城段・南的入口落「上」的 `E1`、不設條件；報名當選手落「中」的 `E1`（原有的條件照舊）；從地下層走泵站上來落「下」的 `E1`、不設條件」 |
| SITES 6.1 熔爐 資料括號（AY3、AY4） | 「大門 `requires` 錢…；報名黑拳 `requires` 旗標 `site:forge:fighter`」→「三個入口。大門落 1F 的 `E1`；**去買貨的側門落 2F 的 `E1`、不設條件（付現；滿足至少一種不用打）**；報名黑拳落 3F 的 `E1`」 |
| SITES 6.2 水下殘骸 進入 | 「彈坑灣的入水點。」→ 後面加資料括號「一個入口，落「淺」的 `E1`、`requires` 擁有潛水裝備；落點照 LAYOUTS 第 12 節」 |
| SITES 15 JSON 樣本（九號塔 `entries`） | 三個入口各加 `land`：`roof` 落 `{ floor: 6, at: "E1" }`、`underground` 落 `{ floor: 1, at: "E1" }`、`force` 落 `{ floor: 1, at: "E2" }`（`floor` 用整數第幾層，欄位表允許） |

DATA.md 14.4 沒有入口落層的具體樣本，沒改（也避開別的代理正在改的 DATA）。

## 4. 問題（BA 起編號）

- **BA1　兩個任務區域的 `grade`、`foes`、`fail`、`give` 文件沒寫。** 前因：DRAW-1 AY7 要資料代理「照 SITES 與 ENEMY_ROSTER 先填最小的一份」，但 SITES 11 的表只有區、入口、層、光、刷新、「裡面有什麼」，沒有等級；M／P／L 只有 kind 的名字（automaton、scav、knocker、wire、prop、junk、relic）。後果：`area` 必填的 `grade` 與 `encounters.<k>.foes`、`traps.<k>.fail`、`caches.<k>.give` 沒有值，整筆只能留在 `area.partial.json`（`_state` 列了缺什麼）；任務 `at` 指不到這兩個區域（目前也沒有任務用，帝國座「吉祥物線停在前期」，貨櫃迷宮給澄與小麥線任務一）。選項：(a) 文件代理補 SITES 11 的等級與每個 kind 的敵人、後果、東西（照名字：拆體客 `scav` 用 ENEMY_ROSTER 的拆體客類、`automaton` 用機關人偶類）；(b) 資料代理自己填最小值（我沒做，因為那是設計不是轉寫）。建議 (a)，一張小的文件單，等切片 C 轉 `area` 時一起進。
- **BA2　區域的入口設施是照名字找的。** 前因：標題段只寫「入口設施是貨櫃城的『貨櫃迷宮的入口』」「上城段老劇院『帝國座』的後台」。帝國座沒有叫「入口」的 F，轉換器找到的是名字含「帝國座」的 F3（「老劇院『帝國座』的燈泡看板」，上城段），貨櫃迷宮是貨櫃城的 F6。後果：`entrance` 填了這兩個，但帝國座那個是看板不是門，可能不是作者的意思。選項：(a) 照這樣；(b) LAYOUTS 把 F3 改叫「老劇院『帝國座』（後台入口）」之類。建議 (a)（SITES 也說入口是「老劇院的後台」，看板就是劇院這個設施）。
- **BA3　F 的「（`landmark`）」我轉成標記的 `kind`。** 前因：特殊地圖標記欄位表的 `kind` 說明只寫入口與 M／P／L，沒說 F。名字帶括號會顯示成「菜園（`landmark`）」，所以拆開。後果：F 標記多一個 `kind: landmark`，引擎不讀它（`specialMapProblems` 通過，無警告）；切片 C 轉街區設施時可以直接認這個。選項：(a) 保留；(b) 名字去括號、`kind` 不寫（就丟了「沒有功能」的資訊）；(c) 名字原樣留括號。建議 (a)。
- **BA4　佔位街區的 `E` 編號。** 前因：AY5 要用佔位補對面的 `E`，但那 5 塊街區的版面還沒畫，也沒人定它們的 `E` 怎麼編號。我照出現順序編 `E1`、`E2`（`b_sakuramachi_denki` 兩個，其餘各一個）。後果：切片 C 的佔位版面產生器要照這個編號畫，或之後這 5 塊畫好時 `arrive` 要跟著改（`block_exits.json` 是重跑重產的，不是手改的檔）。選項：(a) 照這個，切片 C 與後面批次都由 LAYOUTS 的入口表重產 `exits`；(b) 另定規則。建議 (a)。
- **BA5　水下殘骸只有一個入口。** SITES 1.3「至少兩種、其中一種不用打」載入時只警告。LAYOUTS 與 SITES 6.2 都只有彈坑灣的入水點。建議照舊（設計如此：只能潛下去）。
- **BA6　SITES 15 的樣本樓層 id 是 `1F`、`6F`，LAYOUTS 的圖 id 是 `f1`、`f6`。** 前因：`site.floors[].id` 與 `special_map.sheets[].id` 要一一對應同順序（DATA 14.4），`land.floor` 可以寫整數或圖 id。後果：樣本裡 `land` 我寫整數，不受影響；但切片 C 轉 `floors` 時 id 取哪個要定（建議取 LAYOUTS 的圖 id，名字取標題）。這是切片 C 的轉換規則，建議照這個，不另問。
- **BA7　QUESTS 702 行「琉璃宮 `floor: 5F`（從員工門進）」。** 員工門落 2F（AY3），到 5F 要走樓梯；任務點寫 5F 沒有衝突，只是提醒：這個任務的入口是員工門落 2F 再往上走，不是直接落 5F。不需要改。
- **AZ2 的任務 `spot` 欄、AZ4 爐頂合併、QUESTS 的 `map` 換掉不在這張**（總指揮說明）；7 張 `quest` 圖已進包，等那幾張單。

## 總指揮審定 BA1～BA7（2026-12-05）

全部照建議。BA1 派文件工單 DOC-BA 補 SITES 11（兩個任務區域的等級、各 kind 的敵人、後果、東西），同一張順便做 AZ4（爐頂併進熔爐 f4）。
