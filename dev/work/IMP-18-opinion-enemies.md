# IMP-18-opinion-enemies（cpp-data，2026-12-05）

- 狀態：**完成**。依據：[M7-engine-followups-5](M7-engine-followups-5.md) 的「轉換器要跟著改的」、「文件套用紀錄」與「總指揮審定 AM1～AM6」；ADR 0037。
- 動的檔：`tools/import/pr_opponent.py`、`enemies.py`、`enemies_net.py`、`commission_templates.py`、`factions.py`、`README.md`、`tests/`（test_enemies 改 1、test_net_batch 改 7 加 1、test_slice_a 改 3 加 3）；`docs/content/COMMISSION_TEMPLATES.md` 一行（`mech_present` 的 `effect`，照 AM4）。沒動 `engine/src/`、`ui/`；沒 commit。
- 出處：每筆的 `doc`、`section`、`line` 在 `tools/import/out/<種類>.src.json`；勢力的 `hostility_mult` 另記在 `faction.src.json` 的 `hostility_mult`；區的在 `out/district_hostility.json`（有 `doc`、`section`、`line`）。
- 跑法：`python3 -I` 全部；測試 `python3 -I -m unittest discover -s tools/import/tests -t tools/import`（204 個，全過；改之前 202 個有 11 個因文件改寫而失敗，這批一起改好）。

## 1. 前後數字

| 項目 | 前 | 後 |
|---|---|---|
| 輿論對手進包 | 30（文件改寫後 `when` 已齊，但不讀招牌，進包的沒有 `signature`） | **28**，其中 `signature` 9、`first_capture` 2（野良、潔絲）、`capture_when` 1（特攻姬）、`once` 的 `squad` 27；2 筆（夜鶯、鎮壓）卡欄位表，見 AO1 |
| 網內敵人進包 | 77／83 | **79／83**（剩 4 筆全是 `鞭` 原型，AO2） |
| 敵人整體（slice-a 包） | 220 | **224**（文件 224 個 id：6 筆沒過，另加跟班 6） |
| `defeat` 新寫法 | 只收 `` `id` ``，其餘丟掉 | `"inherit"` 16、`"none"` 5、`"disconnect"` 1、`{disconnect, deposit}` 5、`{event, then}` 3、`"polluted"` 20、陣列 1 |
| `mode` | 只收 lethal／neural／capture | `none` 14、`employer` 2 |
| `copy`／`prefer_by_color`／`ram: 0` | 0／0／不寫 | 1（倒影）／1（流形蕾絲）／13 把構裝 |
| `ai.flee_below` | 寫（含 0） | 網內只寫大於 0 的（0 與「不撤退」不寫）；現實類不動（和引擎暫定資料逐欄比對要 0 差異） |
| 詞條（`commission_modifier`）進包 | 43／50 | **50／50**；39 筆有 `effect` 的鍵 |
| 勢力 `hostility_mult` | 0 | 14 筆（企業 12 含伊甸園、市警、蜜糖會） |
| `check-pack --fill-legacy` slice-a、slice-ab-lore | 36 錯 | **33 錯**（全是別批：31 個直播目標、2 筆 deep_sea 指到 `鞭` 的敵人） |
| slice-b、`@base` | 0 錯 | 0 錯 |

## 2. 做了什麼

| 項目 | 做法 |
|---|---|
| 輿論對手 | 「欄位」塊多讀 `signature`（行內 JSON）、`first_capture`（JSON）、`capture_when`（字串）；寫「不寫」的招牌不算缺。`when`（含 `or`、9.1 的新變數）與 `once`（`bribe`、`visit` 含 `squad`）原樣寫進包，由欄位表與引擎檢查。標「待工單 C」的效果：輿論對手沒有（文件只有詞條有） |
| 敵人 `defeat` | `enemies_net.parse_defeat` 現實與網內共用：字串（引號有無都收）、JSON 物件、「粉：…；黑的變體：…」取基本款、「地下 a／公司 b」寫成 `[a, b]`、括號說明不轉。現實類以前只收 `` `id` ``，`"inherit"` 的無人機因此丟了戰敗欄，現在收進來 |
| 敵人 `mode` | 「不攻擊」→ `none`；`employer`（括號說明不轉）→ `employer`；「capture／neural」→ 取第一個（`capture`，起始色那一邊） |
| `copy` | 倒影：「數值修正」裡的 `copy: {…}` 原樣寫；站位欄「照它複製的那個人」不寫 `position`；武器欄的 GQ1 (b) 固定構裝與 `sync` 取最低級（IV）那一組 |
| `prefer_by_color` | 「粉色時 `prefer: X`；黑色時 `prefer: Y`」→ `ai.prefer_by_color`，不寫 `ai.prefer` |
| `ram` 0 | 「不花 RAM」→ `ram: 0`（以前不寫並記 `ram-zero`） |
| 詞條 `effect` | 讀得動新鍵（`foes_minus`、`foes_add`、`extra_encounter`、`reinforce`、`alert_rise`、`trace_start`、`trace_rise`、`checks`、`attack`、`also`、`stage` 的 `pick`／`decisive`）；`effect.opinion` 略過並記 `pending-engine`；`<機甲的 id，待補>` 照 AM4 寫成 `foes_add: ["elite"]`，並把 COMMISSION_TEMPLATES 那一行同步改掉 |
| 勢力與區 `hostility_mult` | 勢力：FACTIONS 第 9 節樣本寫了的原樣收；再照「6.2 節的三條這樣寫」那條規則句：類別是企業的與 `police` 各加 `{ "oldport": 0 }`、伊甸園與蜜糖會各加 `{ "kabuki42": 1 }`（同區不同值取樣本，現在沒有衝突）。區（冠冕區、四十二番街）沒有區的轉換器，寫在 `out/district_hostility.json`，轉區時併進去 |
| 類型 `scene` 的 `with: "target"` | 轉換器早就原樣收（`ct_type_honeypot`、`ct_type_entertain`），核對過，不用改 |
| 特殊地圖三個標記鍵 | 同上，早已讀（IMP-13）：`rogue_spot` 3 格、`colony_rest` 1 格、`colony_stall` 1 格，核對過 |

## 3. 剩下讀不懂或不在這批的

| 項目 | 筆數 | 內容 |
|---|---|---|
| `effect.opinion` 略過 | 7 | `opponent_preempt`、`bot_army`、`lawyers_ready`、`hot_topic`、`slow_news_day`、`kaleido_interested`、`idol_involved`（偶像的 `stage`／`extra_encounter` 照寫）；等工單 C 欄位表收 `opinion` 後取消略過（`parse_effect` 的 `opinion` 那一段拿掉即可） |
| 輿論對手卡欄位表 | 2 | `pr_nightingale`、`pr_suppress` 的 `signature.effect.cred_def: [{ "amount": 1 }]`，欄位表要 `lt` 或 `gte` 至少一個（AO1） |
| `鞭` 原型 | 4＋2 | `en_ed_lace_collar`、`en_lace_wild_nest`、`en_deep_tether`、`en_deep_garment` 不進包；連帶 deep_sea 的 `sea_1`、`sea_7` 查不到敵人（AO2） |
| 現實類 | 2 | `en_drone_patrol`（「小口徑槍」認不出武器類型）、`en_drone_shield`（站位「掛在它保護的人那一格」沒有數字）；不在這批，沒動 |
| 直播目標 | 31 | `commission_type` 的 `goal_*` 查不到（AL3，事件還沒轉） |

## 4. 問題（AO1 起）

| 編號 | 前因 → 後果 | 建議 |
|---|---|---|
| AO1 | ENEMY_ROSTER 9.2 寫無條件的 `cred_def: [ { "amount": 1 } ]`（夜鶯、鎮壓），欄位表 `pr_opponent.signature.effect.cred_def[]` 要 `lt`（1～101）或 `gte`（0～100）至少一個。兩筆因此留在 partial，輿論對手只進 28。 | 文件改成 `{ "lt": 101, "amount": 1 }`（101 以下＝每個值，欄位表允許）；轉換器不猜。若要寫「沒有條件」，改欄位表放寬，由架構師決定 |
| AO2 | 字典把 `鞭` 標成沒有對應，但 `engine/data/rules/weapon_classes.json` 有 `whip`（名字「鞭」）。4 筆網內敵人與 2 個深海的海域因此進不了包，也是 check-pack 剩下的 2 個非直播目標錯誤。 | `dict/enemy_net.json` 加 `鞭 → whip`（`干擾` 仍沒有）。這批不動，因為不在工單範圍，下一張 cpp-data 工單順手做 |
| AO3 | 流形蕾絲、閘門守衛各有粉與黑兩個戰敗（DATA 6.2 說分成兩個變體），文件只有一筆。轉換器取基本款（`pinned`），黑的變體（`polluted`）沒寫，記為 `ambiguous`。 | 文件把黑的變體拆成獨立條目（例：`en_nc_lace_flux_black`、`en_lace_gatekeeper_black`），轉換器就照寫；先不拆也可，黑變體只在核心層與貞網局出現 |
| AO4 | 應援指揮的戰敗「地下 `lesson`／公司 `exposed`」。`defeat` 陣列是照骰值挑一件，不看地點，所以寫成 `["lesson","exposed"]`（近似）。 | 接受近似；要依地點分時再開（兩個變體或戰敗事件的 `where`） |
| AO5 | 流形蕾絲的打法「capture／neural」只能寫一個，取 `capture`（起始色粉）。黑色時打法應是 `neural`。 | 接受；`ai.mode` 沒有依顏色分的鍵，要分就得補引擎，不值得 |
| AO6 | 倒影 IV、V 級的固定構裝不同（V 級兩把、同步深檔），一筆只能寫一組，取 IV 級。V 級的倒影比原文弱。 | 文件把倒影拆成 IV、V 兩個條目（各自 `grades`、構裝），或接受 |
| AO7 | `hostility_mult` 的規則句寫「舊港的企業與市警各自 `{oldport: 0}`」，樣本卻只列了市警與伊甸園。我照規則句給全部 12 個企業（含伊甸園，合成 `{kabuki42: 1, oldport: 0}`）。 | 接受；若只要樣本那兩筆，把 `factions.apply_hostility_mult` 的規則句那段拿掉即可。另：`faction.hostility_mult` 不在欄位表（引擎多讀），check-pack 不擋，編輯器看不到 |
| AO8 | 區的 `hostility_mult`（冠冕區、四十二番街）沒有地方進包：`district` 沒有轉換器，只寫在 `out/district_hostility.json`。 | 街區版面那一步轉區時併進去；先不處理 |
| AO9 | 現實類的 `ai.flee_below` 仍寫 0（`--compare` 要和引擎暫定資料零差異）；網內類只寫大於 0 的。兩邊不一致。 | 接受；引擎暫定資料換掉之後，現實類也改成不寫 0 |
| AO10 | `mech_present` 的 `effect` 我照 AM4 把 COMMISSION_TEMPLATES 那一行改成 `foes_add: ["elite"]`（原本是 `<機甲的 id，待補>`，轉換器過不了引用檢查）。 | 已做；有機甲兵種之後再換回 `attached` |

## 總指揮審定 AO1～AO10（2026-12-05）
- 全部照建議。AO1、AO2、AO3、AO6 由同一個代理接著做（文件改寫、字典加 `鞭 → whip`、拆變體條目）後重轉；AO8 等區的轉換器。

## 5. AO1、AO2、AO3、AO6 的後續（2026-12-05，同一代理）

| 項目 | 做法 | 結果 |
|---|---|---|
| AO1 | ENEMY_ROSTER 夜鶯、鎮壓的 `cred_def` 改 `{ "lt": 101, "amount": 1 }` | 輿論對手 **30／30** 進包 |
| AO2 | `dict/enemy_net.json`：`鞭 → whip`（`干擾` 仍沒有對應） | `en_ed_lace_collar`、`en_lace_wild_nest`、`en_deep_tether`、`en_deep_garment` 進包；deep_sea 兩個錯消失 |
| AO3 | ENEMY_ROSTER 拆出 `en_lace_gatekeeper_black`（蕾絲黑、武器門閂改快感、`neural`、戰敗 `polluted`）與 `en_nc_lace_flux_black`（起始黑色、`neural`、`polluted`）；基本款戰敗單寫 `"pinned"`，流形蕾絲基本款打法寫 `capture` | 兩個新條目進包 |
| AO6 | `en_deep_reflection` 只留 IV 級（`grades` IV）；新增 `en_deep_reflection_v`（V 級：兩把構裝、同步 `deep`） | 兩筆都進包。注意：引擎規則表 `deep_rule.terrain.mirror_foe` 只認 `en_deep_reflection`（IV），V 級的不會被鏡潮抽到，要抽到得由規則表或深海資料另指（交架構師） |

- 網內敵人 **86／86** 進包（文件多了 3 個條目；83／83 的 83 已全進）；敵人整體進包 231（文件 227 個 id＋跟班 6，剩 2 筆現實類沒過：`en_drone_patrol` 認不出「小口徑槍」、`en_drone_shield` 站位「掛在它保護的人那一格」，不在這批）。
- `check-pack --fill-legacy` slice-a、slice-ab-lore：**31 錯**，全是 `commission_type` 的 `goal_*` 直播目標查不到（AL3，等事件轉換）；沒有別的錯。
- 測試 204 個全過（`鞭` 的測試改用 `干擾`、輿論對手改 30／30）；`check.py` 0 個問題。
- 問題 AP1：`mirror_foe` 只指 `en_deep_reflection`，V 級倒影進不了鏡潮。建議規則表 `mirror_foe` 收陣列或依深度挑（架構師）；先不處理。

## 總指揮審定 AP1（2026-12-05）
- AP1：`mirror_foe` 改成依深度挑（IV／V），併入引擎工單 A。
- `en_drone_patrol`、`en_drone_shield`：下一輪文件改寫用近似（小口徑槍對到現有武器；站位寫固定格），不刪。
