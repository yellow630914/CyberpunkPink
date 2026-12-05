# DOC-net-gaps：補網內批卡住的四塊設計書內容

日期 2026-12-05。對應 IMP-12-net-batch 第 7 節的 U6、U8、U9、U12。只改 `docs/` 與 `dev/work/`，沒動 engine、ui、tools。

## 1. 做了什麼

| 項 | 改了哪裡 | 結果 |
|---|---|---|
| U6 渡口格子圖 | `docs/content/COMMISSION_MAPS.md` 新增第 33 節「渡口（`map_wall_ferry`）」：13×5、圖 id `shore`、區塊 a「淺灘」；`E1`（1,3）、`$1`～`$3`＝`rogue_spot`、`$4`＝`colony_rest`、`$5`＝`colony_stall` | `maps.py` 讀得到，進包 31 個模板、53 張圖，0 個被擋 |
| U8 蕾絲顏色 | `docs/content/ENEMY_ROSTER.md`：種類欄沒寫顏色的 9 筆照名字與打法補單一顏色；3 筆多色的取一個主色，並在「樣子」之後加一條「顏色」說明 | 12 筆蕾絲的 `ambiguous`／`multi-value`（顏色）全部消失 |
| U9 守衛程式的「動作」 | 11 筆守衛程式與無人機：「武器：沒有。它的動作是X：……」改成「武器：沒有。」＋「招牌行動：X：……」；守衛程式共用規則加一條說明 | 轉成 `signature: [{ name, text }]`；原本 `residual`（動作沒有欄位）消失，不用改 DATA |
| U12 19 型的結構化欄位 | `docs/content/COMMISSION_TEMPLATES.md`：每型在「決定性的一步」前加一行：15 型 `**決定性的欄位**（`decisive`）`、4 個輿論型 `**輿論的欄位**（`opinion`）` | 19 行 JSON 都用欄位表（`commission_type`）檢查過，0 個問題 |

顏色（U8）：維持 enemy_net 字典的白／粉／黑。
- 粉：粉蕾絲・女僕型、劍靈・粉蕾絲、看護蕾絲、粉蕾絲・客服型、濾鏡蕾絲（鏡框是粉色蕾絲）、`en_ed_lace_concierge`（打法 capture、`pinned`）。
- 白：白蕾絲・播報型。黑：黑蕾絲、`en_netvigil_blacklace`。
- 流形蕾絲（粉，起始色）、閘門守衛（粉，核心層與貞網局的黑變體寫在「顏色」說明）、蕾絲的巢（粉，放人斷線的那一色）。

U12 的寫法：
- `decisive`：assassinate、sabotage、五個網內型（steal_data、erase、tamper、mind、salvage）寫 `fight`；seize 寫 `take` 在 `T`；poach、escort、rescue、hunt_drowned 寫 `reach` 在 `X`；collect 寫 `check` 在 `T`、基本功 `intimidate`；honeypot 寫 `scene`（目的 `footage`）、entertain 寫 `scene`（目的 `please`、性質 `work`）。
- `opinion`：照各型最後一場的 `opinion_setup` 骨架，取欄位表收得下的（`topic_kind`、`types`、`base`、`from_links` 的 link／add_card／voice／wind／cells／opponent_pr_first_round）；收不下的留在原骨架，並在那一行寫明。輿論型不寫 `decisive`（欄位表允許）。

## 2. 拿不準的（問題編號 X1 起）

- **X1 轉換器還讀不到新欄位（要改 tools/，不在這張單）**：`commission_templates.py` 沒有讀 `decisive`、`opinion`；`maps.py` 讀不到渡口標記的屬性（`rogue_spot`、`colony_rest`、`colony_stall` 寫在第 33 節的說明裡，格子只帶名字）。選項：(a) 轉換器照新格式讀：`- **決定性的欄位**（`decisive`）：`{…}``、`- **輿論的欄位**（`opinion`）：`{…}``，標記屬性讀標記表「是什麼」裡的括號詞或說明條列；(b) 文件改成別的格式。建議 (a)，文件格式就是照轉換器現有的「`need`」欄與「主面底下兩行」的風格寫的。
- **X2 渡口的地圖種類**：引擎要 `kind: subnet`，`maps.py` 取 id 去掉 `map_`，會得到 `wall_ferry`。選項：(a) 轉換器對這一節特別寫 `subnet`；(b) 文件第 33 節加一行 `kind` 的標註讓轉換器讀；(c) 引擎放寬 kind。建議 (a)，另外 `fits`（沒有）與 `district_weight`（沒有）本來就不該有，現在各留一條非擋的 unresolved，可以讓轉換器對網內地圖略過。
- **X3 渡口用 `$` 當標記字元**：圖例的 `$` 是保險箱，網內沒有保險箱所以不衝突，沿用引擎暫定資料的畫法。選項：(a) 維持；(b) 圖例加網內專用的字元。建議 (a)。
- **X4 `decisive.with: "target"` 是佔位**：引擎的 `scene` 要角色 id，但類型模板不知道這件委託的目標是誰（生成時才有）。選項：(a) 引擎把 `with: "target"`（或 `"client"`）當成「這件委託的目標」；(b) 欄位改成選填，生成時補。建議架構師決定；文件先寫 `target`。
- **X5 一格只收一個的欄位**：collect 的「威嚇或交涉擇一」寫了威嚇；honeypot 的目的「錄下來或套出話」寫了 `footage`；promote 的造勢與洗白寫了 `ignite`，洗白的開場（`base_whitewash`）沒進欄位表。選項：欄位表允許陣列或另開變體；或維持現狀、由散文與生成時決定。建議維持現狀（先寫大概）。
- **X6 `decisive.at` 假設每張適用的圖都有 `T`／`X`**：生成時 `sheetsFor` 會因為缺標記把圖排除（`engine/src/features/fixer/gen.ts`）。沒有逐張核對 COMMISSION_MAPS 的 `fits`；建議匯入後由白箱或探針檢查哪些型沒有圖可抽。
- **X7 `en_nc_lace_flux` 的 AI**：粉色與黑色時 `prefer` 不同（overloaded／weakest），現在轉換器仍把 `ai.prefer` 丟掉（`multi-value`，hold）。這不是顏色問題，沒有改；屬 U4 一類的欄位問題，建議只寫起始色（粉）的 `prefer: overloaded`，黑色那條放說明。

## 3. 驗證

- `python3 -I tools/import/maps.py`：31 個模板、53 張圖進包，`map_wall_ferry` 沒有被擋（只剩 `fits`、`district_weight` 兩條不擋的 unresolved）。
- `python3 -I tools/import/enemies.py`：12 筆蕾絲顏色與 11 筆動作的 unresolved 都消失（輸出到 scratchpad，沒有蓋掉 `tools/import/out/`）。
- `python3 -I tools/import/commission_templates.py`：照舊（`commission_type` 0 筆進包，待補的是別的欄）。
- 19 行 `decisive`／`opinion` 的 JSON 用 `lib.schema` 的 `commission_type` 欄位表檢查，0 個問題。
- `python3 tools/docs/check.py`：62 個檔案，0 個問題。
- 沒跑引擎全套測試。
