# IMP-2-lib（匯入計畫第 5 節第 2 步；cpp-data，2026-12-05）

- 交給：cpp-data
- 狀態：**完成（2026-12-05）**；自測 44 個全過；前 20 筆逐欄比對差異 0。
- 目標：寫匯入工具的共用函式庫（讀 Markdown、寫世界包、對帳）與字典骨架，並把 `tools/data_enemies_gen.py` 的欄位對照搬進 `tools/import/`，改成直接讀 `docs/content/ENEMY_ROSTER.md`。
- 規格出處：`dev/work/import-plan.md` 第 3 節（3.1 現有工具、3.2 新寫的東西、3.5 匯入後怎麼驗、3.6 出處怎麼記）、第 5 節第 2 步、第 7 節使用者裁決（D1：正式包另開；D2、D3、D4、D5、D7、D8、D9：照建議）；`dev/project.md` 最高準則（不審核）；DATA 6.1、6.2（敵人）。
- 可以改的路徑：`tools/import/`（全部新增）、`.gitignore`（加 `tools/import/out/`）、本工單、`dev/work/import-plan.md` 第 5 節第 2 步的狀態與第 8 節、`docs/log/DECISIONS.md` 加一筆。
- 可以用的介面：`engine/data/schemas/*.json`（欄位表，唯讀）、`engine/data/world/enemies.json`（比對用，唯讀）、`engine/data/index.ts`（讀內建 id，唯讀）、`engine/src/studio/world/io.ts` 的 `packToJson`（寫法照它）、`engine/src/studio/schema/check.ts` 的 `checkEntry`（Python 版照它）、`ui/scripts/build-content.mjs`（表格解析與「警告不中斷」的做法）、`tools/balance/items_audit.py` 的 `rows()`（表格讀法）。
- 不可以做的事：改 `engine/`、`ui/`；改設計書正文；改數值、補設計書沒寫的欄位、改文字；為年齡或內容的理由做任何處理（格式轉換不算審核，但只取認得的欄位）；commit、stash；用標準庫以外的套件。
- 驗收：`python3 -I -m unittest discover -s tools/import/tests -t tools/import` 全過；`python3 -I tools/import/enemies.py --first 20 --no-followers --compare engine/data/world/enemies.json` 差異 0；`python3 -I tools/import/lib/coverage.py enemy` 每一筆差集都有理由。
- 完成時回報：改了哪些檔、怎麼跑、逐欄比對結果、字典覆蓋度、未解清單、要使用者決定的事。

## 一、做了什麼

| 檔 | 內容 |
|---|---|
| `tools/import/lib/md.py` | 標題（含「（`id`）」，另算 `title`、`rest`、這一節的 `end`）、表格（GFM 切格、`\|` 跳脫、欄數不合標 `ok=False`）、條列（成樹，抓 `**標籤**：內容`）、JSON 圍欄（解得開給 `value`，解不開給 `error`）；每個回傳值帶行號；圍欄裡的標題與表格不算 |
| `tools/import/lib/pack.py` | `new_pack`、`pack_to_json`、`write_pack`、`manifest_problems`（引擎 `manifestProblems` 的同樣檢查）、`write_kind`／`read_kind`（`<種類>.json`＋`<種類>.src.json`；沒有出處的筆寫不出去）。欄位順序固定、種類照字母排、整數值的浮點寫成整數；測試用 node 驗證和 JS `JSON.stringify` 逐字相同 |
| `tools/import/lib/coverage.py` | 文件的 id（從標題機械取，`DOC_SOURCES` 登記哪份文件、哪一級、什麼前綴）和包的 id 雙向對帳；每筆差集帶理由（來自轉換器的 `skipped`、`rejected` 與資料檔補的筆），沒有理由的算失敗 |
| `tools/import/lib/schema.py` | `check_entry`：engine `checkEntry` 的 Python 版（type、enum、const、範圍、pattern、items、required、additionalProperties、oneOf、`requiredWhen`／`onlyWhen`、`$ref`）。驗證關鍵字有不認得的不默默略過（`UNSUPPORTED`，測試檢查它是空的）。用引擎的 170 筆敵人驗證過：0 個誤報 |
| `tools/import/lib/refs.py`、`builtin.py` | 引用檢查：欄位表的 `x-cpp.ref`＋轉換器補的欄位（`enemy.faction` 欄位表沒標 ref）；內建 id 讀 `engine/data/index.ts` 的 `CORE_CONTENT` 對到的 JSON |
| `tools/import/lib/diff.py` | 逐欄比對 |
| `tools/import/dict/*.json` | `levels`、`factions`、`districts`、`items`（骨架，覆蓋度見第三節）；`enemy`（欄位對照）、`enemy_followers`（舊腳本的 `FOLLOWERS` 搬成資料檔）、`enemy_overrides`（舊腳本的 `OVERRIDE_W`） |
| `tools/import/build_dicts.py` | 機械取字典；重跑是合併，不蓋掉人補的 id |
| `tools/import/enemies.py` | ENEMY_ROSTER → `enemy`；輸出前過欄位表與引用檢查；寫 `out/enemy.json`、`enemy.src.json`、`enemy.unresolved.json` |
| `tools/import/tests/` | unittest 44 個 |
| `tools/import/README.md` | 怎麼跑、目錄結構、字典怎麼補、怎麼加新的轉換器 |
| `.gitignore` | 加 `tools/import/out/`（產物；import-plan 3.2 只說「要不要提交見 D1」，D1 的結論是正式包另開、輸出放 `tools/import/out/`，所以先不進版本控制） |

和舊腳本 `tools/data_enemies_gen.py` 的差別：直接讀 ENEMY_ROSTER（不讀不在 repo 的 `keep.json`）；`FOLLOWERS`、`OVERRIDE_W`、詞對照改成資料檔；解析不出來的不丟 assertion、不寫 `None`，記進 `unresolved` 並把那一筆擋在包外；每一筆記出處。舊腳本沒有動、沒有刪（它已被取代，何時刪由總指揮決定）。

## 二、自測：前 20 筆逐欄比對

`python3 -I tools/import/enemies.py --first 20 --no-followers --compare engine/data/world/enemies.json`：比對 20 筆（約 295 個頂層欄位），**差異 0 處**；鍵的順序也逐字相同（`test_exact_json_equality_including_key_order`）。

- 「前 20 筆」＝文件順序裡會轉的前 20 筆（略過的 12 筆是中間的蕾絲與程式）；它們正好是引擎 `enemies.json` 的前 20 筆。
- **跟班要另外說**：不關 `--no-followers` 時多兩處差異，都在 `attached`（`en_sb_sergeant` 掛 `en_sb_drone`、`en_kl_swordmaster` 掛 `en_kl_flying_sword`），而且包裡多兩筆 overlay 兵種。原因：M2-enemy-encounter 第 5 項明寫「轉換腳本：…寫成主人的 `attached`；只改腳本，不產生資料」，所以引擎現有的 `enemies.json` 從來沒有跟班。這不是設計書改過、也不是轉換錯，是**引擎資料沒有重跑**。跟班的值（生命 ×0.5、武器、AI、描述句）是舊腳本手訂的，不是名冊原文（名冊只有一句話）；現在放在 `dict/enemy_followers.json`，`_meta.note` 寫明。
- 整份（全部轉得出來的）和引擎比：135 筆同 id，差異 9 處——5 處是跟班的 `attached`（含 `en_kd_director`、`en_bs_handler`、`en_dj_dronecircle`），4 處是設計書在引擎資料產生之後改過字（`git log -S` 查過）：`en_orihime_spider` 招牌「待命」→「監視」（71a3686，2026-12-02）、`en_honey_head` 樣子「一條粗的電擊鞭」→「一條很粗的電擊鞭」（b6609ef，2026-12-04，潤色第 2 批 B）、`en_chrome_roadhunter` 招牌「重機」→「機械馬」（5cba8cc，2026-12-03，無宿眾改風格）、`en_grd_caller` 招牌「定力 DC 14，和連射打空 2 格的壓制一樣」→「DC 13」（71a3686，2026-12-02）。四處都是**設計書改過**，轉換沒錯；引擎資料要不要跟著重跑，由總指揮決定（`test_matches_engine_except_known_causes` 把這九處釘住，名冊或引擎再變就會紅）。

## 三、字典覆蓋度

| 字典 | 有什麼 | 沒有的 |
|---|---|---|
| `levels` | 等級 I～V→1～5（5／5）；位階 雜兵／精英／首領→minion／elite／boss（3／3，取自 `enemy.json` 欄位表的 labels） | — |
| `factions` | 29 個勢力全名→id（29／29，FACTIONS 1 名單；與引擎 `factions.json` 逐一相符，含類別）；12 個英文名（CORPORATIONS 標題）；7 個短名 | 短名：設計書沒有短名表，值取自引擎 `factions.json` 的 `short`（標 `verified_in_doc`：6 個在名單「跟誰」欄看得到，織女沒有）；街頭勢力的短名多半就是全名 |
| `districts` | 8 個區名（DISTRICTS 2 一覽，附章節行號）；街區 1 筆（SITES 15 的樣本 `天井市場`→`hive_atrium`，區 `hive`）；13 個候選 id 字串（各文件出現過的，附次數與第一處） | **區 id 0／8**（設計書各處寫法不一致，見第五節）；街區 39、橋接區 31 沒有名單與 id（設計書只有數量；街區圖是 `docs/art/street-*.svg`） |
| `items` | 1,729 個物品名（ITEMS 12 種表頭的第一欄，含出處行號、章節） | **id 0／1,729**（ITEMS 的表格沒有 id 欄） |

## 四、未解清單（摘要；完整在 `tools/import/out/*.unresolved.json`，由 `enemies.py`、`build_dicts.py` 產生）

- 敵人：文件 224 個 `en_` 標題 → 寫出 143 筆（含 6 筆跟班）、略過 83（種類欄是蕾絲、程式、化身、網內角色：本步不轉，M1 當時也不轉）、沒進包 4（`en_drone_patrol` 武器句「小口徑槍，手槍類…」認不出類型；`en_drone_shield` 站位與武器句；`en_pilot_contract`、`en_pilot_ace` 的「打法」欄寫「照雇主（預設 lethal）」，不在 `mode` 的 enum）。
- 站位欄有數字以外說明的 9 筆（`ambiguous`，照舊規則取第一個數字，原文列出來，不擋）：`en_kl_turret`、`en_angel_cherub`、`en_orihime_patrol`、`en_tokko_charger`、`en_bare_puller`、`en_drone_shield`、`en_drone_spider`、`en_drone_smart`、`en_pilot_contract`。其中「3（啟動後 1～2）」會被讀成 `[1, 2]`，大概不是原意。
- 「打法」欄不是 `lethal`／`neural`／`capture` 的 18 格：`不攻擊` 15（多半是網內程式）、`照雇主（預設 lethal）` 2、`capture／neural` 1（`en_nc_lace_flux`）。轉網內類時要先決定怎麼對。
- 字典：區 id 8 個、物品 id 1,729 個、街區與橋接區名單、GANGS 的「吉祥物（都市傳說）」不在 FACTIONS 名單（它不是勢力，但敵人的 `faction` 是 `none`，不衝突）。

## 五、要使用者決定的事

1. **區 id 用哪一組**（D4、D5 之外的新問題）。設計書各處的區 id 互相矛盾：櫻町 `sakura`（DATA 1587、DOWNTIME 723、COMMISSION_MAPS）對 `sakuramachi`（DATA 1945）；四十二番街 `kabuki42`（SITES 903、DATA 1587、1945）對 `street42`（FACTIONS 394）對 `42nd`（DATA 2512）；舊港 `oldport`（DATA 1945、TRADE 354）對 `old_port`（DATA 669）對 `old_port_corp`（FACTIONS 394）；鏽帶 `rust`（DOWNTIME 723）對 `rustbelt`（DATA 1945）；冠冕區 `crown`；蜂巢 `hive` 和玻璃岸 `glass_shore` 一致。候選與出處在 `dict/districts.json` 的 `candidates`。轉換器不能猜。選項：(a) 以 DATA 1945 的清單為準（`hive`、`kabuki42`、`oldport`、`sakuramachi`、`rustbelt`、`glass_shore`；冠冕區、地下層沒有）；(b) 以引擎暫定資料或介面示意包用的 id 為準（還沒對照）；(c) 使用者自訂。建議：(a) 為底、補冠冕區與地下層，並要文件代理把其餘寫法改齊。不決定會卡：第 3 步以後所有帶 `district`、`where` 的轉換（設施、街區、事件、委託）。
2. **物品 id 的命名規則**。ITEMS 沒有 id。選項：(a) 由 cpp-data 照一套規則自動產生（牌子縮寫＋名字拼音或英文＋級）——快，但是「補設計書沒寫的東西」，而且 1,729 個中文名要取英文；(b) 設計書先補 id 欄（文件代理）——慢、乾淨；(c) 沿用引擎現有 id，沒有的才補。建議 (b)，ITEMS 第一欄後面加一欄 `id`，轉換器照讀。不決定會卡：第 4 步（切片 B：物品）。
3. **引擎的 `enemies.json` 要不要重跑**：設計書改了四處字（第二節），跟班也還沒進。D1 已決定正式包另開、`engine/data` 保留給測試，所以可以不動。建議不動，之後的檢查改用正式包。
4. **網內敵人（蕾絲、程式、化身、遊戲角色、深海生物）什麼時候轉**：本步不轉（import-plan 沒排）；引擎現有的 170 筆裡有 33 筆網內類（`program` 29、`lace` 4）是手寫的（構裝、形象、`fragment`）。轉它們要先讀 ENEMIES、CYBERSPACE 對 `constructs`、`forms`、`fragment` 的寫法，`mode` 欄也有 18 格不在 enum。建議排在切片 A 之後單獨一張。
5. （小）FACTIONS 名單的類別「公家」對欄位表 `faction.class` 的 label「公共機構」（值 `public`）：字典照 `public` 對。若要統一字眼，由文件代理改。

## 六、暫定讀法（工單沒寫但做了的）

- 敵人的選取規則：種類欄以「有橋的人、沒有橋的人、機器、吉祥物、人（」開頭、且不含「內海、深海、網內、遊戲」的才轉（`dict/enemy.json` 的 `convert_kind_prefix`、`skip_kind_contains`）。依據：引擎現有資料的取捨（M1 當時的 `keep.json` 不在 repo，所以用反推）。反推結果：和引擎現有資料的取捨一致，另外多轉出文件有、引擎沒有的 `en_drone_*`（4）與 `en_pilot_*`（2）六筆，其中四筆因為問題沒進包。
- 勢力 id 取「`###` 標題的（`id`）」，沒有就是 `none`（特殊單位各節）。
- 有欄位轉不出來（資料會被丟掉）的筆不進包，放 `rejected`，不放缺料的半成品。這是對「型別不對的丟掉並列在報告」的保守讀法；改成「丟欄位但照樣進包」只要改 `enemies.py` 的 `validate()` 一處。
- `faction` 的引用檢查拿 `dict/factions.json`（FACTIONS 名單）當「查得到」，因為勢力這一種要到切片 A 才轉。
- 日期欄 `_batch.date` 寫死 `2026-12-05`（本工單日），重跑時由人改；沒有讀系統時間，是為了輸出可重現。
