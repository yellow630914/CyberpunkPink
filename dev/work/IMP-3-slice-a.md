# IMP-3-slice-a（匯入計畫第 5 節第 3 步，切片 A 機械轉換；cpp-data，2026-12-05）

- 狀態：**機械部分做完**。必填欄位設計書沒有成欄的種類只出 partial（第 3 節），題目 L1～L11 等使用者（第 4 節）。
- 只動 `tools/import/` 與 `dev/work/`；沒動 `docs/`、`engine/`、`ui/`、`tools/import/lore/`。沒 commit。
- 依據：[import-plan](import-plan.md) 第 5 節第 3 步、第 9 節 I1、I4、I7、I9、I10；各轉換器檔頭寫了依據的文件與節。
- 最高準則：不審核、不改寫原文；轉不進欄位的值進 `unresolved`，不補、不猜、不刪。

## 1. 做了什麼

| 轉換器 | 文件（節） | 種類 | 進包 | 沒進包 |
|---|---|---|---|---|
| `enemies.py`（IMP-2 已有，重跑） | ENEMY_ROSTER 一～五 | `enemy` | 143 | 網內類 83 略過（I4）、4 筆沒過（無人機 2、飛行員 2）、unresolved 13 |
| `factions.py` | FACTIONS 1 名單、3.1／3.2 矩陣標題 | `faction` | 29 | 0；3 筆 unresolved（市警與鎮溺隊沒有簡稱 L1；第 9 節樣本的欄位沒有家） |
| `facility.py` + `dict/facility.json` | SITES 16.1～16.4 | `facility_type` | 43 | 功能詞沒有代碼 31 個（`hold: false`，只是不寫那個詞）；營業時段、區、`shop`、`jobs`、`train` 不轉 |
| `maps.py` | COMMISSION_MAPS（加 DATA 9.3、SITES 15、COMMISSION_TEMPLATES 的 JSON 樣本取 `need`、`district_weight`） | `special_map` | 19 張模板、41 張圖 | 單張模板 11 個沒轉（L3）；unresolved 約 100（裝置詞、`need` 只有散文、沒有權重） |
| `commission_templates.py` | COMMISSION_TEMPLATES | `stream_goal` | 2 | 38 沒過欄位表（L5）；6 個只登記 id 的略過（內容在 QUESTS） |
| 同上 | 同上詞條表 | `commission_modifier` | 50 | 0（`text` 是「效果」條列原文，`effect` 是空物件；L6） |
| 同上 | 同上類型表 | `commission_type` | 0 | 19 個，partial（缺 `brief`、`branches`；L6） |
| 同上 | 同上連結表 | `commission_link` | 0 | 95 個，partial（缺 `from`／`to`／`type`；L6） |
| `pr_opponent.py` | ENEMY_ROSTER 六 | `pr_opponent` | 0 | 30 個，partial（缺 `strength`、`cell_priority`、`actions`；L8） |
| `transit.py` | DISTRICTS 1.2.1 | `transit_line` | 0 | 5 條線，partial（缺線 id、站的 `block`／`at`、`wait`、`fare`、`pay`；L7）；浮空計程車與自己的車不是線 |
| `build_slice_a.py` | — | `out/slice-a.pack.json` | 286 | — |

`transit_rule` 不轉（本來就在規則包，規則表不走匯入）。

其他：`lib/coverage.py` 的 `DOC_SOURCES` 加八種（標題沒有 id 的用 `func` 指到轉換器的 `doc_ids`）；`dict/facility.json`（設施名→id 取引擎暫定資料）、`dict/commission_types.json`（委託中文名→`fits` 代碼）是新字典；`tests/test_slice_a.py`。每一批的出處：`<種類>.src.json`（檔、節、行）與 `<種類>.unresolved.json`；partial 檔各自帶 `partial_src` 或行號。

## 2. 檢查結果

- 單元測試：`python3 -I -m unittest discover -s tools/import/tests -t tools/import` 全過（82 個；切片 A 新增 `test_slice_a.py`）。`maps.py` 對設計書裡有完整 JSON 樣本的 `map_office_small`、`map_club` 逐欄相同（`name`、`need` 是文件散文不比；`cells` 的順序樣本與表不同，照 id 排再比）。
- 層 0（manifest）、層 1（`lib/schema.py` 逐筆）、層 2（`lib/refs.py` 引用）：六種 286 筆全過，沒有未解的引用。
- 層 3（`cd engine && npm run check-pack -- --fill-legacy --compact ../tools/import/out/slice-a.pack.json`，規則包＋本包，I7 (b) 的讀法）：載入 286 筆，欄位表 0 錯；`ok: false`，21 條錯**全部是別的批還沒轉**：
  - 16 條 `deep_sea`（暫定世界補進來的）＋3 條 `deep_rule`：要 `en_deep_*` 12 個深海敵人。它們在 ENEMY_ROSTER，是 I4 的網內類（83 筆），本步照 I4 不轉；轉進來後歸零。
  - 1 條 `net_site/ns_wall_ferry`（暫定世界補的）：`colony.map map_wall_ferry` 查不到。`map_wall_ferry` 是網內的地圖，不在 COMMISSION_MAPS，屬網內批（CYBERSPACE）。
  - 1 條 `deep_rule`（`dream_foe` → `en_deep_drift`）同上。
  - 不補種類（沒加 `--fill-legacy`）時是 23 條，全是 `wreck_rule`、`deep_rule`、`evergleam_rule` 要 `item` 與 `enemy`（切片 B 與網內批；I7 已決定正式基本世界一定要帶）。
  - 沒有 faction、facility_type 與規則包 id 撞號的錯。警告 2 條同補種類前後一樣（來自暫定世界）。
- 對帳（`lib/coverage.py`，文件有包沒有的每一筆都有理由，沒有「沒有理由」的）：

| 種類 | 文件 | 包 | 文件有包沒有（理由） | 包有文件沒有 |
|---|---|---|---|---|
| enemy | 224 | 143 | 87（網內類 83；沒過 4） | 6（跟班，有主人與出處） |
| faction | 29 | 29 | 0 | 0 |
| facility_type | 43 | 43 | 0 | 0 |
| special_map | 30 | 19 | 11（單張模板，L3） | 0 |
| stream_goal | 46 | 2 | 44（38 沒過欄位表；6 只登記 id） | 0 |
| commission_modifier | 50 | 50 | 0 | 0 |
| commission_type | 19 | 0 | 19（partial，L6） | 0 |
| commission_link | 95 | 0 | 95（partial，L6） | 0 |
| pr_opponent | 30 | 0 | 30（partial，L8） | 0 |
| transit_line | 5 | 0 | 5（partial，L7） | 0 |

- `python3 tools/docs/check.py`：0 個問題。

## 3. 做了的取捨（照原文、不猜）

1. 必填欄位設計書沒有的，**整筆不進包**（寫進 rejected 與 partial），不用預設值湊：不補 `brief`、`branches`、連結的 `from`／`to`／`type`、`strength`、`cell_priority`、`actions`、線 id、站的 `block`／`at`。
2. `special_map` 的 `need`、`district_weight` 只取文件裡的完整 JSON 樣本（4 張模板有）；其餘模板 `need` 是散文、權重沒寫，`need`／`district_weight` 不寫，各記一行 unresolved（`hold: false`）。裝置詞（燈、音響、門禁、攝影機、保險櫃的電子鎖）有代碼才寫 `devices`，任何一個詞沒代碼就整個 `devices` 不寫。
3. `commission_modifier.text` 是文件「效果」條列的原文；`effect` 是空物件（翻成效果是 C 類，不在機械切片）。
4. `fits` 的詞用 `dict/commission_types.json`，有衝突（L4），跟樣本。
5. 區 id 只用 I1 的八個；樣本裡的 `sakura` 沒有出現在文件樣本（文件已改齊），轉出的 `district_weight` 鍵是 `sakuramachi`、`kabuki42`、`hive`、`glass_shore`。
6. `facility_type` 的 id：SITES 16 沒有 id 欄，取引擎暫定資料裡名稱完全相同的那一筆（43 筆全對得上）。

## 4. 等使用者（格式同 import-plan 第 9 節）

**使用者 2026-12-05：L5 先加幾個好做的事件，其餘進 roadmap；其他全照建議。**

- L1. **勢力的短名**：市警與鎮溺隊不在 FACTIONS 3.1／3.2 的矩陣標題裡，沒有簡稱；其餘 27 個的 `short` 取矩陣標題，和引擎暫定資料的短名有 19 筆不同（例：文件「萬華」對引擎「萬華鏡」、「伊甸」對「伊甸園」）。選項：(a) 文件代理在 FACTIONS 名單表加「簡稱」欄（連市警、鎮溺隊）／(b) 照現狀，沒簡稱的 `short` 用全名／(c) 使用者給。建議：(a)；在那之前 (b)（已這樣做，`unresolved` 有標）。
- L2. **設施 id**：SITES 16 沒有 id 欄；DATA 寫 `fac_clinic`，引擎暫定資料是 `clinic`。選項：(a) 文件代理在 SITES 16 各表加 `id` 欄（和 I2 對 ITEMS 同一種做法）／(b) 沿用引擎暫定 id（現在的做法，`dict/facility.json`）／(c) 改成 DATA 的 `fac_` 前綴。建議：(a)，字典當過渡；前綴一併由文件定。
- L3. **單張的模板（11 個）沒有圖的 id 與名字**（機房、倉庫、冷鏈倉庫、診所、攝影棚、商店街、超商、屋頂……；只有小辦公室的樣本寫了 `office`、「二樓的辦公室」）。選項：(a) 文件代理在每個單張模板補一行「圖 id、圖名」／(b) 用 `--single-sheet-fallback`（圖 id＝模板的 `kind`、圖名＝模板名稱；這是我們取的名字，不是設計書的）／(c) 不轉，等街區版面。建議：(a)；(b) 可以先用來跑下游測試，但不進正式包。
- L4. **委託類型的詞彙互相矛盾**：COMMISSION_TEMPLATES 的類型標題是 `ct_type_extract`（挖角／綁架）、`ct_type_host`（接待），`special_map.fits` 的文件樣本寫 `poach`、`entertain`。轉換跟樣本（綁架與挖角都是 `poach`）。選項：(a) 以 `fits` 樣本為準，文件代理把類型 id 改成 `ct_type_poach`、`ct_type_entertain`／(b) 以類型標題為準，改樣本與欄位表的 `fits` 值（要動 engine 欄位表，屬架構師）。建議：(a)。
- L5. **直播目標 38 筆過不了欄位表**：文件的 `check.event` 用了 37 種事件，不在引擎 11 個（`crit`、`overload_foe`、`foe_down`、`ally_down`、`battle_won`、`battle_lost`、`stage_done`、`branch`、`scene_act`、`scene_end`、`layer_done`）裡的有 `alert_reach`、`trace_reach`、`link_used`、`opinion_result` 等 30 多種，且有 18 筆 `count_min`／`count_max` 該填沒填。選項：(a) 架構師看這些目標要的事件，要的話加進引擎（`stream_goal` 欄位表與計算）／(b) 文件代理把目標改寫成現有 11 個事件的條件／(c) 先不進包，等事件擴充。建議：(a)（直播目標是遊戲的設計，不是我們砍的對象）。目前只有 2 筆進包，內容不改。
- L6. **COMMISSION_TEMPLATES 三種的欄位設計書沒有**：`commission_type` 必填 `brief`（簡報）與 `branches`（分支），文件只有名稱、主要階段、額外階段、給什麼；`commission_link` 必填 `from`、`to`、`type`，文件只有名稱與一句話；`commission_modifier` 的詞條屬性（條件、階段、加成）欄位表沒有（現在只轉 `text` 原文）。選項：(a) 文件代理照欄位表在三張表補欄，沒有的由使用者給／(b) 架構師把必填放寬成選填／(c) 這三種先當世界書。建議：(a)。partial 檔已存機械取得的欄位。
- L7. **交通線**：線沒有 id；站只有名字，欄位表要每站有 `block`（街區）與 `at`（街區上的標記），街區要等切片 C（D5）；車資、等車、收哪種錢、掃橋強度散在條列散文裡；渡輪收「人情」，欄位表的 `pay` 只有 cred、cash。選項：(a) 等切片 C 街區有 id 後，文件代理把交通表改成逐線欄位（id、站清單帶街區、車資、等車、付款）／(b) 架構師決定「人情」要不要成為付款方式／(c) 交通線先不進正式包。建議：(a)＋(b)。
- L8. **輿論戰對手**：`strength`（設計書：每一場由委託指定）、`cell_priority`（九格各一個權重；文件只有先搶格子的順序）、`actions`（中文條件句要翻成 `when` 的小文法，C 類）都不是機械可轉。選項：(a) 文件代理逐個對手補權重與條件的欄位寫法（DATA 6.3 樣本 `pr_hizakura` 當範本；先對 30 個）／(b) 照文件的順序當權重（3、2、1…）：這是我們定的數字，要使用者同意／(c) 用 AI 輿論由 AI 讀文字（欄位表沒有）。建議：(a)，數值留給平衡的工作階段。
- L9. **地圖的裝置詞、`need`、`district_weight`**：裝置詞或「適合」的詞沒有代碼的共 54 處（裝置詞例：閘門、門、防爆門、掃橋閘門、砲塔、冷卻、滅火系統、消毒霧、捲門；有裝置詞沒代碼的控制區 `devices` 沒寫）；`need` 只有散文的 17 處；沒寫權重的 16 處。選項：(a) 架構師決定哪些詞要代碼（`devices` 的列舉在 engine 欄位表）／(b) 文件代理在每張模板補 `need`（JSON）與權重／(c) 維持，這幾欄不寫。建議：(a)＋(b)；權重屬平衡，不由匯入定。
- L10（I9 的結果）. **`district_mult` 能不能寫 0**：FACTIONS 394 的樣本是勢力的 `standing.hostility.district_mult: { crown: 2, kabuki42: 0.5, oldport: 0 }`。查引擎：這個欄位在 `faction` 欄位表與程式裡**沒有讀的人**（只有 `vehicle_rule.district_mult`、`shop`、`live` 讀同名欄位，意思各不同）；`vehicle_rule.district_mult` 的檢查明寫「要是正數」，0 是載入錯誤，正規化時也會被濾掉（等於沒寫，倍率 1）。所以現在寫 0 在引擎裡的效果是：勢力那一欄沒人讀（無作用）；車的那一欄不合格。切片 A 的 `faction` 不轉 `standing`（D3），沒有任何資料受影響。選項：(a) 文件把「舊港不加」改成寫 1（不加）或不列這一區／(b) 勢力的 `district_mult` 另定「0＝不計」的意思（架構師，且要有人讀它）／(c) 允許 0 當「禁用」。建議：(a)（不用動引擎）；`hostility` 的區倍率要不要有人讀，等 D3 決定勢力要不要進包。
- L11（I10 的結果）. **引擎資料與 I1 區 id 的對照（引擎資料沒改）**：
  - `engine/data/world/maps.json`：`map_office_small` 的 `district_weight` 鍵 `sakura`，`map_club` 同樣 `sakura`；I1 是 `sakuramachi`。其餘 `hive`、`kabuki42`、`glass_shore` 一致。本批轉出的 `special_map` 已是 `sakuramachi`，引擎示意資料照 I3 不重跑，正式包取代它。
  - `engine/data/rules/origins.json`（出身，規則表）：`hive`、`corp`、`nomad`、`pleasure`、`oldport`、`sakura`、`under`；QUESTS 的出身 id 是 `hive`、`corp`、`nomad`、`redlight`、`port`、`sakura`、`under`。差兩個：`pleasure`（歡場）對 `redlight`、`oldport`（舊港）對 `port`。`sakura` 在兩邊是出身 id，不是區 id（不受 I1 影響，但容易和 `sakuramachi` 混）。
  - 選項：(a) QUESTS 改成引擎的 `pleasure`、`oldport`（文件代理；規則表不走匯入，所以以規則為準）／(b) 引擎規則表改成 QUESTS 的 `redlight`、`port`（動規則，屬架構師）。建議：(a)，且在做第 9 步（任務）之前。
