# IMP-14-pr-opponent（cpp-data，2026-12-05）

- 依據：DOC-cell-priority AC4；DATA 6.3 節、`engine/data/schemas/pr_opponent.json`、ENEMY_ROSTER 六（每個對手的「欄位」塊）。只改 `tools/import/` 與 `dev/work/`。

## 1. 數字

| 項目 | 結果 |
|---|---|
| 對手（文件） | 30 |
| 進包 | **0**（沒變） |
| 留 partial | 30：`actions` 有 `when` 待補 25；只差 `once` 待補 5（`pr_hizakura`、`pr_kunlun`、`pr_nectar`、`pr_eden`、`pr_sweetheart`，全是 `visit` 的 `squad`（待補）） |
| `cell_priority` 讀到 | 30／30（九格、0～20；標「預設，待平衡」的記在 partial 的 `defaults`） |
| `offer_per_grade` 讀到 | 收買 18 條都有值（JSON 內與「：2000」兩種寫法）；`pr_*` 兩次收買 2000、3000 |
| 測試 | `tools/import/tests` 165 個全過（新增：權重、兩種 offer 寫法、第二次 3000、補完後整筆過欄位表、壞權重、`net` 行） |
| check-pack `--fill-legacy slice-a.pack.json` | 131 → 132 條。多的一條是 `ct_type_entertain` 的 `gives.opinion` 連動 `ent_hyped` 查不到（文件那一格寫（待補），別批；與本批無關）。`net` 行加進 5 個型後錯誤數不變（去掉 `net` 重驗仍 132） |

## 2. 改了什麼

- `pr_opponent.py`：讀 `cell_priority` 的權重 JSON（缺鍵、多鍵、不在 0～20 都報）；`once` 讀 `offer_per_grade`；`strength` 不寫（欄位表已選填）；新增 `to_pack_entry`：`_state` 空才進包，再過 `pr_opponent` 欄位表；`_state` 寫缺什麼（`actions`、`once`）；`once` 有待補的 `hold: true`（見 AD3）。
- `commission_templates.py`：讀「**內海的欄位**（`net`）」一行，JSON 原樣放進 `commission_type.net`，19 型仍全過欄位表。
- 出處：`pr_opponent.src.json` 照舊（ENEMY_ROSTER 六 / 小節 / 對手，行號）；partial 的 `partial_src` 同。

## 3. 問題

### AD1 25 個對手的 `actions` 的 `when` 待補（＝DOC-cell-priority AC5）
- 前因：原文條件（強度、佔著哪一格、上一回合做了什麼）寫不進 `when` 文法；`actions` 必填。後果：這 25 個永遠進不了包，輿論戰只有樣本以外的對手缺資料。
- 選項：(a) 使用者逐條定條件，或把不可表達的條件改成可表達的近似；(b) 架構師擴 `when` 文法（加 `strength`、`holds_cell` 之類的變數）；(c) 先給預設條件 `always`（等於改規格）。
- 建議：(b) 搭配 (a)。轉換器不猜，等裁決。

### AD2 5 個對手只差 `visit` 的 `squad`
- 前因：`once` 的 `squad` 文件寫（待補：派誰照上面「收買與找上門」），散文有寫派誰（例：家政課），但沒有 squad id。`squad` 在欄位表是選填。後果：這 5 個其餘都齊，卡在這一欄。
- 選項：(a) 文件補 squad id（要敵人小隊 id 對照）；(b) 轉換器放行：沒 `squad` 的 `visit` 照寫、`squad` 缺；(c) 維持。
- 建議：(a)。（b）會讓找上門沒有人來，行為與設計不同。

### AD3 `once` 有待補時整筆留 partial，還是寫其餘的 `once`
- 前因：舊版寫「這一條 once 不寫（once 選填）」並讓整筆進包。我改成整筆留 partial，因為只寫 `bribe`、漏掉 `visit` 的對手玩起來和設計不同，而且是靜默的。後果：AD2 的 5 個因此進不了包。
- 選項：(a) 現在這樣（待補就留 partial）；(b) 進包、少一條 `once`，unresolved 標明。
- 建議：(a)；AD2 解決後自然進包。若要先看到包內有對手，選 (b)。

### AD4 `desc` 取「一句話」
- 前因：欄位表有 `desc`（說明，給編輯器與 AI 看），ENEMY_ROSTER 每個對手有「一句話」。我把它當 `desc` 寫進包。後果：若「一句話」是給玩家看的氛圍文字，會和欄位表原意（給編輯器）略有出入，但資料不損失。
- 選項：(a) 照寫；(b) 不寫（設計書「欄位」塊沒有 `desc`）。
- 建議：(a)；現在沒有任何對手進包，所以可以等 AD1 解完再定。

### AD5 `signature`（招牌招式）沒轉
- 前因：「招牌招式」是散文，「欄位」塊沒有 `signature`；欄位表要 `id`、`text`、`effect`。後果：進包的對手沒有招牌招式，引擎少一個特色。
- 選項：(a) 文件補 `signature` JSON；(b) 不補，招牌在世界書。
- 建議：(a)，另案給文件代理。
