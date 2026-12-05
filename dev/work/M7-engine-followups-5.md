# M7-engine-followups-5（使用者已定案的一批引擎改動；總指揮 2026-12-05）

- 交給：cpp-architect（自己做；**不改 `ui/`、`tools/import/`、`docs/world/` 以外的世界書**；介面與轉換器要跟著改的列在下面，由總指揮另派）
- 目標：IMP-12-net-batch 第 7 節 U2、U4、U5、U7、U10、U11；import-plan 第 9 節 X4／Y3、X7、Y5、AC5 (a)；M7-plan 9.37 HC1、9.39 GP7 (b)、GP10 (b)、9.40 HE1。
- **不在這一批**：AC5 的戰敗入口那一半；AA3（`hack.mech_link` 的 `modes`，使用者撤回）；輿論對手的招牌招式**不加新效果**（使用者更正：只核對，寫不出的由文件代理改寫成現有效果）。
- 收束（使用者 2026-12-05）：只做上面列的；原文寫不出來的列成問題（GQ），不順手加引擎能力。
- 近似代替刪除（使用者 2026-12-05，dev/project.md）：下面「原文 → 新寫法」的對照，寫不出來的部分一律給**用引擎現有能力的近似做法**；真的沒有近似做法才標「刪」並寫原因。
- 規格出處：dev/adr/0037（新）；DATA 第 6.3、9 節與敵人欄位；ENEMIES 第 2、6、9 節；ENEMY_ROSTER 網內敵人的戰敗欄與第六節；COMMISSION_TEMPLATES 1349 行起的詞條；FACTIONS 6.2、第 9 節。
- 可以改的路徑：`engine/src/**`、`engine/data/**`、`engine/tests/**`、`docs/**`、`dev/**`。M7-context-core（`k.prompts`、提示詞與快取）的檔案與測試不動；碰到同一檔時改最小並列在完成筆記。
- 不可以做的事：改 `ui/`、`tools/import/`；寫舊存檔的遷移；commit、stash、開 PR。
- 驗收測試：`engine/tests/features/M7-engine-followups-5.test.ts`（不變式 2150～2172，2173～2179 保留）。先寫、先紅。
- 只跑：這個測試檔與相關功能的測試檔、`npx tsc --noEmit`、`npm run check-pack -- @base`；`python3 tools/docs/check.py` 0 個問題。

## 1. 網內敵人的欄位（U2、U4、U5、U7、U10、X7）

| 項目 | 做法 | 驗收（不變式） |
|---|---|---|
| U2 | `constructs[].ram` 收 0～6（0 是不花 RAM）。欄位表 minimum 0 | 2150 |
| U4 | `ai.flee_below` 選填；沒寫當 0（不撤退） | 2151 |
| U5 | 新欄位 `copy`：`{ "pick": "intruder", "damage_type"?: 傷害類型 }`（開場複製一個入侵者）。寫了 `copy` 就可以不寫 `position`、`weapons`、`constructs`；單位先用預設站位 1～2、沒有武器。**開場真的複製（拿那個人的武器構裝、同步檔位、站位）不在這一批**，見 GQ1 | 2152 |
| U7 | 打法 `mode`（與 `ai.mode`）多兩個值：`none`（不攻擊：不能有 `weapons`、`constructs`；單位照感載挑目標，只會用招牌行動）、`employer`（照雇主；這一批一律當 `lethal`，見 GQ2）。「capture／neural」由文件改成一個值 | 2153 |
| U10 | `human: true` 加 `constructs`（化身）維持合法，測試鎖住 | 2154 |
| X7 | `ai.prefer_by_color`：`{ "pink": "overloaded", "black": "weakest" }`（鍵是蕾絲顏色、值是 `ai.prefer` 的值）。單位的 `ai.prefer_by_tag`（核心）照鍵 `lace:<顏色>` 放；戰鬥 AI 挑目標時，單位身上有那個標籤就用對應的偏好，沒有用 `prefer`。換色的招牌行動換掉 `lace:<顏色>` 標籤時偏好跟著換 | 2155 |

## 2. 戰敗欄（U11）

敵人的 `defeat` 收這幾種寫法：

| 寫法 | 意思 |
|---|---|
| `"lab"`、`["lab", "fed"]` | 戰敗事件的 id **或種類 id**（ENEMIES 第 6 節那張表）。先當事件 id 找；找不到就找那個種類的事件：勢力對得上的優先，再來沒寫勢力的，再來第一件 |
| `"inherit"` | 照同場的主人：自己不提供；贏的人只寫了 `inherit` 時，同場其他敵人（倒下的也算；不算 `inherit`、`none` 的）寫的算 |
| `"none"` | 不打敗人：和白蕾絲一樣不算贏的人（只剩牠們站著時用場地的勢力） |
| `"disconnect"` 或 `{ "disconnect": true, "sink"?: 整數或 [最小, 最大], "deposit"?: true }` | 斷線：不演戰敗事件（沒有事件視窗）；接受時主角沉溺照 `sink` 加（範圍照骰），`deposit: true` 的交回去時帶 `deposit: true`（扣押金由開場的人做，例：迷宮館） |
| `{ "event": "pinned", "then": "lab" }` | 兩段：先演 `event`；接受之後再開一次戰敗入口（`defeat.entry`）演 `then`（保全收人之後） |

- 贏的人寫的有事件也有斷線時，事件優先；全是斷線才斷線。
- 等待中的戰敗多兩個欄位：`disconnect`（`{ sink?, deposit? }`）、`then`（id 或種類）。接受的 `activity.end` 的 result 多 `disconnect: true`、`deposit: true`（有才帶）。
- 第二段的 origin 是 `{ by: 'defeat', ref: 戰鬥 id, ext: { then_of: 第一段的事件 } }`：發起的人（netrun、副本）只收第一段。
- 顏色分支（粉、黑）照決定由變體各寫各的，引擎不加。
- 驗收：2156（`none`、`inherit`）、2157（種類 id）、2158（斷線）、2159（兩段）、2160（格式：`kinds.ts` 與欄位表；碎片的「不寫 pinned」看新寫法）。

## 3. 類型的 `scene` 寫 `with: "target"`（X4／Y3）

- 生成時 `decisive.with` 是 `"target"`：這件委託多一個 `target: { id: "<委託 id>_target", faction: 目標勢力 }`，`goal.with` 換成那個 id。
- 演決定性的場景時，`state.actors` 裡還沒有這個人就問 `director.cast`（`role: 'target'`、`spec: { gen: { faction, id } }`）；npcs 的 `gen` 收 `id`（沒被用過才用）。沒人回答就擋下（一句原因）。
- 驗收：2161。

## 4. 地圖標記的三個鍵（Y5）

- `special_map` 的格子標記多三個選填布林：`rogue_spot`、`colony_rest`、`colony_stall`（編輯器看得到；渡口的檢查照舊只收 true）。驗收：2162。

## 5. 動態牆不封存的名單（HC1）

- `feedReportIds`（`log.keep` 的回答）只留 action 對得上 `feed.sources` 的報告。不變式 2059 的測試跟著改（不再是「這段期間全部的報告」）。驗收：2163。重跑探針 `tests/probe/log-archive.probe.test.ts`，候選數字寫在完成筆記。

## 6. 敵對值的區倍率分勢力（GP7）

- `faction` 多選填 `hostility_mult`：`{ "<區 id>": 0 以上的數字 }`。敵對值上升時照**發生的那一區**（主角所在的區）乘：勢力自己寫的 → 區的 `hostility_mult[勢力]` → 區的 `hostility_mult['*']` → 1；再乘區域狀態的倍率（照舊）。
- 6.2 的寫法：冠冕區 `district.hostility_mult: { "*": 2 }`；四十二番街 `{ "*": 0.5 }`，伊甸園與蜜糖會各自 `hostility_mult: { "kabuki42": 1 }`；舊港的企業與市警各自 `hostility_mult: { "oldport": 0 }`，幫派不寫。
- 驗收：2164。FACTIONS 第 9 節的樣本與 436 行的說明改成這個寫法。

## 7. 委託詞條的效果（GP10）

`commission_modifier.effect` 的鍵（全部選填）：

| 鍵 | 值 | 引擎怎麼做 |
|---|---|---|
| `stage` | 整數、`"decisive"`（決定性階段）、`"pick"`（生成時從有那一面的階段挑一個） | 下面的鍵作用在哪個階段；沒寫是每個階段（`alert_start` 例外：沒寫是整件委託開始時，照舊）。「那一面」：有現實的鍵要現實面；只有追蹤度的鍵要內海面；檢定只寫了一種面的照那一面 |
| `lock_face` | `{ stage: 整數或 "pick", face }` | 那個階段**只剩這一面**（別的面選不了；照舊）。`"pick"`：生成時從有兩個面、不是最後的階段挑一個鎖得上的。`stage` 也寫 `"pick"` 時，效果落在鎖的那個階段 |
| `foes_plus`、`attached` | 照舊 | 照舊（`stage` 收新的兩個值） |
| `foes_minus` | 1～4 | 那一段遭遇少幾個（至少留一個；和連動的一起算） |
| `foes_add` | 位階的陣列（1～4 個） | 那一段遭遇多這幾個位階（例：`["elite"]`） |
| `extra_encounter` | `{ ranks: 位階陣列, faction?: 勢力 }` | 那一段多一場遭遇：放在第二個保全崗（版面沒有第二個 G 就不放） |
| `reinforce` | `{ faction?: 勢力, count?: 0～4 }` | 那一段警戒的增援換勢力或改人數（0 是那一段沒有增援） |
| `alert_start` | −100～100 | 沒寫 `stage`：整件開始時（照舊，現在收負的）；寫了：那一段開始時加減 |
| `alert_rise` | −20～20 | 那一段警戒每次上漲加減（最少 0；下降不動） |
| `trace_start` | −100～100 | 那一段（內海）追蹤度起始加減 |
| `trace_rise` | −10～10 | 那一段追蹤度每次上升加減（最少 0；和連動的減半一起：先減半再加減） |
| `checks` | `[{ skills?: 基本功陣列, face?: 面, tier?: −2～2, bonus?: −5～5 }]` | 那一段副本自己擲的檢定（分支、`check` 目標）：基本功對得上（沒寫是全部）、面對得上（沒寫是全部）的，DC 加 `tier × 3`、再減 `bonus` |
| `attack` | `{ bonus: −5～5, range_min?: 整數, range_max?: 整數 }` | 那一段的戰鬥裡我方的命中加減；寫了距離的只在距離範圍內算 |
| `also` | `[{ stage, …上面的鍵（`lock_face`、`also` 除外） }]` | 同一個詞條作用在別的階段的那幾件事 |

- 生成時把每個詞條的階段定好，寫進副本的 `mod_fx`（`[{ id, stage?, …鍵 }]`；`stage` 沒寫是每個階段）；`effectsFor` 把那一段的詞條效果和連動一起算（`from` 記 `mod:<id>`）。
  `attached`、`foes_plus`、`foes_add` 生成時就加進那一段的遭遇（不進 `mod_fx`）；沒寫階段的 `alert_start` 照舊加進副本的 `alert_start`（現在可以負，出發時夾在 0～100）。
- 放不下的詞條不用（數字階段沒有那一面、`decisive` 的最後一段沒有那一面、`pick` 挑不到、別的勢力挑不到敵人）。
- `pick` 用另一顆亂數（`commission_gen/<標籤>/mods`）：沒有 `pick` 的詞條，生成的結果和以前一樣。
- **行為改變**：寫了 `stage` 的 `alert_start` 以前也加進整件的起始值，現在是那一段開始時（現有資料沒有這樣寫的；M2-commission-gen 的一條測試跟著改）。
- 驗收：2165（`pick`、`decisive`）、2166（遭遇、增援、起始值）、2167（檢定）、2168（上漲）、2169（命中）。

### 7.1 原文效果 → 新的鍵（給文件代理；1349 行起的詞條，照節的順序）

通用的近似（下表的「近似」欄用到）：
- **事件的權重與「必定擲到」**：事件的 `where` 寫 `tags: [詞條 id]`（EVENTS 4.4 節；副本的 `stage`、`pressure` 觸發點帶 `tags: 副本的 modifiers`），那件事件只在有這個詞條的委託裡進籤筒；要「必定」就給高權重。下表寫「事件 `cm_xxx`」的都是這個做法。
- **專屬的流程**（倒數、搶人、中斷場景、收尾的檢定）：寫成那一段的副本內事件（同上的 `where.tags`），用選項與檢定表現，後果用事件既有的效果。
- **分支**：引擎不讓詞條加分支；「多一條某某分支」近似成那一段對應基本功的檢定低一檔（`checks`），走原本的潛行或交涉分支。

| 詞條 | 新寫法（`effect`） | 近似與刪的部分 |
|---|---|---|
| 今晚有派對 | `{ "stage": "pick", "foes_minus": 1, "checks": [ { "skills": ["stealth", "perform", "seduce"], "tier": -1 } ], "alert_rise": 5 }` | 「混進賓客」＝那一段潛行（表演、誘惑）低一檔；開槍時警戒 +20 ＝警戒每次上漲 +5；事件 `cm_party_tonight`。刪：人群半掩（掩護是戰鬥場地的資料，詞條改不到；影響小）；`no_collateral` 的機會由事件表現 |
| 正在換班 | `{ "stage": "pick", "foes_plus": 1, "checks": [ { "skills": ["stealth"], "tier": -1 } ] }` | 換班的空檔分支＝那一段潛行低一檔；事件 `cm_shift_change` |
| 下雨 | `{ "attack": { "bonus": -2, "range_min": 5 }, "checks": [ { "skills": ["stealth"], "bonus": 2 }, { "skills": ["athletics", "handling", "firearms"], "tier": 1 } ], "alert_rise": -5 }` | 狙擊位的動手檢定高一檔＝`check` 目標用的基本功（例 `firearms`）高一檔 |
| 停電 | `{ "lock_face": { "stage": "pick", "face": "meat" }, "stage": "pick", "checks": [ { "face": "meat", "skills": ["stealth", "mechanics"], "tier": -1 } ], "alert_rise": -5, "reinforce": { "count": 0 } }` | `lock_face` 是「只剩這一面」：內海被鎖掉寫 `face: "meat"`（原表寫 `net` 是反的）；`cams_off`、`power_cut` ＝那一段潛行與機械低一檔、警戒每次上漲 −5、沒有增援（門禁與砲塔失效）；事件 `cm_blackout` |
| 老舊的大樓 | `{ "checks": [ { "skills": ["athletics"], "tier": -1 } ], "alert_rise": -2, "trace_start": -10 }` | 舊管線與防火梯（警戒不漲）＝運動低一檔、警戒每次上漲 −2；子網少一層＝內海追蹤度起始 −10；事件 `cm_blackout` 的權重用 `where.tags`。刪：「`power_cut` 加倍」（只在和停電同時抽到時有差別） |
| 人手不足 | `{ "foes_minus": 1, "also": [ { "stage": "pick", "reinforce": { "count": 0 } } ] }` | 增援延後一個階段＝挑一段沒有增援 |
| 剛出過事 | `{ "alert_start": 20, "reinforce": { "count": 3 } }` | 保全換 `lethal`＝增援多一個（下手重、人多）。刪：實地勘查難度 +3（踩點在接案前，是中間人的規則，詞條改不到；可以在踩點的事件裡寫） |
| 新裝的掃橋閘門 | `{ "stage": "pick", "checks": [ { "skills": ["perform", "deception"], "tier": 1 } ], "alert_start": 5 }` | 卡片開的路另過一次介面＝那一段開始時警戒 +5（被閘門記下）；事件 `cm_new_scan_gate` |
| 大人物來訪 | `{ "foes_plus": 1, "also": [ { "stage": "decisive", "foes_add": ["elite"] } ] }` | 蜜罐與接待的兩面＝事件（`where.tags: vip_visit`）裡選要不要換目標，報酬與把柄的品質寫在事件的效果 |
| 車庫裡有機甲 | `{ "stage": "decisive", "attached": [ { "enemy": "<機甲的 id>", "count": 1 } ] }` | 第二回合才進場：刪（附屬單位開場就在；強度已照 2.5 點算）。「把它弄壞」分支＝前一段的事件 `cm_mech_in_garage` 的選項（成功就給連動，例 `mech_stand_down`） |
| 機械獵犬 | `{ "attached": [ { "enemy": "en_bs_hound", "count": 2 } ], "checks": [ { "skills": ["stealth"], "tier": 1 } ] }` | 電磁傷害 +2：刪（傷害加成只有武器、義體與狀態給；詞條沒有傷害的鍵，影響小） |
| 人潮 | `{ "stage": "pick", "checks": [ { "skills": ["stealth"], "bonus": 2 } ], "attack": { "bonus": -1, "range_min": 3 } }` | 範圍武器的限制＝遠一點的射擊命中 −1（人群礙手）。刪：敵方不用 `lethal`（打法是敵人資料）；被護送的人更難被鎖定（詞條管不到被護送的人） |
| 封街與臨檢 | `{ "stage": "pick", "checks": [ { "skills": ["negotiate"], "tier": -1 }, { "skills": ["athletics"], "tier": 1 } ], "reinforce": { "faction": "police" } }` | 「交涉過關」「排水道」＝交涉低一檔、運動高一檔（走原本的分支）；事件 `cm_es_roadblock`。刪：換成檢查哨的地圖（地圖在生成時照類型抽）；打倒市警的敵對值 +2 改由事件寫 |
| 市警在掃街 | `{ "reinforce": { "faction": "police" } }` | 戰敗事件 `police`：不必寫，市警的敵人資料的 `defeat` 會選到；收尾的檢定＝事件（`where.tags: police_sweep`，最後一段） |
| 有內應 | `{ "stage": "pick", "checks": [ { "skills": ["negotiate"], "tier": -2 } ] }` | 內應開門（不擲）＝那一段交涉低兩檔；事件 `cm_insider_cold_feet` |
| 另一隊人也在裡面 | `{ "stage": "decisive", "foes_add": ["elite"] }` | 「談好或嚇走」＝事件 `cm_rival_crew` 的選項（談好的給連動 `foes_minus` 類的效果） |
| 目標不在預定的位置 | `{ "stage": "decisive", "alert_start": 10, "checks": [ { "skills": ["investigate", "streetwise"], "tier": 1 } ] }` | 換地圖、代勞連動失效：刪（地圖與連動在生成時定）；找人多花的時間＝警戒 +10、調查高一檔；事件 `cm_target_moved` |
| 目標很多疑 | `{ "checks": [ { "skills": ["negotiate", "seduce", "perform"], "tier": 1 } ], "also": [ { "stage": "decisive", "foes_add": ["minion"] } ] }` | 替身＝決定性多一個人；事件 `cm_hp_bodyguard`、`cm_as_double` |
| 目標喝醉了 | `{ "stage": "decisive", "checks": [ { "skills": ["negotiate", "seduce", "intimidate"], "tier": -1 }, { "skills": ["interface"], "tier": -2 } ], "attack": { "bonus": 2 } }` | 目標的命中 −2、先攻 −3＝我方命中 +2；「讓他上線」不擲＝介面低兩檔。刪：接待的契合起始（場景的數字） |
| 他認得你 | `{ "checks": [ { "skills": ["negotiate", "seduce"], "tier": -1 }, { "skills": ["deception"], "tier": 1 } ] }` | `no_exposure` 被本人看到就算違反＝事件表現。生成時找關係：刪（生成不查名冊） |
| 天使急救的會員 | `{ "stage": "decisive", "alert_rise": 5 }` | 搶人＝事件（`where.tags: angel_member`，決定性那一段的 `pressure` 觸發點）用選項與檢定；拖久了壓力大＝警戒每次上漲 +5 |
| 被關的人走不動 | `{ "stage": "decisive", "alert_rise": 5, "checks": [ { "skills": ["athletics"], "tier": 1 } ] }` | 走得慢、扛人＝警戒每次上漲 +5、運動高一檔；醫療恢復＝事件 |
| 被救的人被扣在線上 | `{ "lock_face": { "stage": "pick", "face": "net" } }` | 「決定性的前一個階段」＝`pick`（鎖得上的非最後階段）；事件 `cm_rs_netlocked` |
| 欠債的人家裡有人 | `{ "stage": "pick", "checks": [ { "skills": ["negotiate"], "tier": -1 } ] }` | 交涉分支＝交涉低一檔；直接拿到 `cornered` 與 `no_collateral`＝事件 `cm_db_family` |
| 他帶了朋友 | — | 刪：場景的人數與報酬是成人場景與收尾的數字，詞條沒有對應；事件 `cm_ho_plus_one` 照舊必定擲到（`where.tags`） |
| 客人想被看 | — | 刪：直播算不算偷播、直播目標的數量不是副本的數字（直播的功能讀 `stream_goals`，生成時照類型抽）；要表現就寫事件 |
| 跟蹤的人 | `{ "stage": "pick", "extra_encounter": { "ranks": ["minion", "minion", "minion"] }, "also": [ { "stage": "decisive", "alert_start": 5 } ] }` | 「那一區的街頭勢力」：`faction` 要寫死一個（或不寫＝目標勢力）；不處理的後果＝決定性那一段警戒 +5 |
| 子網在維護 | `{ "lock_face": { "stage": "pick", "face": "meat" }, "checks": [ { "face": "net", "tier": -1 } ], "trace_start": -10 }` | 內海鎖掉寫 `face: "meat"`；「之後的內海階段」＝每個階段（GQ3） |
| 核心是隔離區 | `{ "lock_face": { "stage": "pick", "face": "meat" } }` | 隔離區本身是模板的 `net.airgap`（生成時照機率做，含鑰匙連動）；詞條只能近似成鎖一段只剩現實 |
| 有離線的備份 | `{ "lock_face": { "stage": "pick", "face": "meat" }, "also": [ { "stage": "decisive", "foes_add": ["elite"] } ] }` | 還原一次＝決定性多一個精英（原文就這樣算） |
| 貞網局在掃這一區 | `{ "trace_start": 15 }` | 定位改走 `bridge_lock`：刪（定位的戰敗照子網區域；網內戰敗照贏的人的 `defeat`，貞網局的敵人寫 `bridge_lock` 就對上）；事件 `cm_net_patrol` |
| 蕾絲全是粉的 | `{ "checks": [ { "face": "net", "skills": ["negotiate"], "tier": 1 } ] }` | 換色：刪（蕾絲的顏色照模板 `net.lace`；要粉蕾絲寫成另一型或變體）；網內戰敗 `pinned`：粉蕾絲的 `defeat` 已經是；說服的交涉分支＝交涉高一檔；事件 `cm_net_pink_offer` |
| 舊硬體 | `{ "trace_rise": -2, "trace_start": 5 }` | 子網多一層＝追蹤度起始 +5；30 不來白蕾絲：刪（白蕾絲的門檻是區域的規則）；事件 `cm_net_echo` |
| 登出點只有一個 | `{ "trace_rise": 1 }` | 不能斷線、倒數變短＝追蹤度每次上升 +1（被定位得快） |
| 牆的聲音 | — | 每段開始的定力檢定＝事件（`where.tags: wall_whisper`，`stage` 觸發點）的檢定與後果（檢定 −2 用事件給的狀態）；決定性多一次「傳播」＝事件 |
| 輿論面的七個（先放話、水軍、律師、熱門、冷門、萬華鏡、偶像） | — | 輿論戰的開場加減（風向、公關點、議題分數、對手強度、開場格子）詞條改不到（GQ6）；暫時的近似＝輿論面的事件（`where.tags`），或改寫成連動（副本給輿論面的開場表）。偶像的「親衛隊」＝`{ "extra_encounter": { "ranks": ["minion", "minion"], "faction": "<親衛隊的勢力>" }, "stage": "pick" }` |
| 記者在場 | `{ "stage": "pick", "alert_rise": 5 }` | `live_footage`＝事件給連動；`no_exposure`＝事件。刪：敵方不用 `lethal`（打法是敵人資料） |
| 有人出價更高 | `{ "stage": "decisive", "foes_plus": 2 }` | 拒絕＝決定性預算 +2；接受轉手＝事件（決定性前一段，`where.tags`）的選項 |
| 同一件事兩邊都發 | `{ "stage": "decisive", "foes_add": ["elite", "minion", "minion"] }` | 輿論的對手換人：刪（對手在生成時照勢力定）；中間人的關係＝事件 |
| 委託人不准直播 | — | 刪：附帶條件與報酬由中間人的規則加（不是副本的效果）；要表現就寫事件 |
| 雇主有詐 | — | 刪：收尾的背刺是中間人的規則（FIXER）；詞條只當未知清單裡的一項 |
| 東西很重 | `{ "stage": "decisive", "alert_rise": 3, "checks": [ { "skills": ["athletics"], "tier": 1 } ] }` | 行動點 −1＝拖得久（警戒上漲 +3）、運動高一檔；不能走管線類的分支＝潛行近似不寫 |
| 東西很脆弱 | `{ "stage": "decisive", "attack": { "bonus": -1 } }` | 小心出手＝命中 −1；`intact` 的附帶條件與擲 d20：刪（附帶條件由中間人加） |
| 鎮溺隊就在附近 | `{ "stage": "decisive", "reinforce": { "faction": "<鎮溺隊的勢力>" } }` | 提早進場＝決定性那一段的增援換鎮溺隊；事件 `cm_hd_suppress_early` |

基本功的 id 照 SKILLS 的表（上面的 `handling`、`deception`、`intimidate` 若表上沒有，換成最接近的那一個）；勢力的 id 照 FACTIONS。

## 8. 連動的 `major_only`（HE1）

- `commission.view` 的 `LinkRow` 多 `major_only?: true`。驗收：2170。

## 9. 輿論對手的 `when`（AC5 (a)）

文法：`條件 and 條件`，現在多 `or`（`and` 先算；沒有括號）。新變數（全是整數）：

| 變數 | 意思 |
|---|---|
| `strength` | 它的強度 |
| `points` | 它這一回合還剩幾點公關點（行動表裡；別處是一回合的總點數） |
| `releases` | 它這一回合發過幾次稿 |
| `foe_cells`、`your_cells` | 它、你佔著幾格 |
| `foe_<格>`、`you_<格>` | 它、你佔著那一格是 1，沒有是 0（格子：`doujin`、`tape`、`fanclub`、`sakura`、`kaleido`、`nightingale`、`wall`、`whisper`、`relay`） |
| `foe_row_<排>`、`you_row_<排>` | 它、你在那一排佔幾格（`circle` 圈子、`main` 主流、`street` 街頭） |
| `near_your_start` | 它佔著和你的起始格相鄰的格子是 1 |
| `you_line`、`you_fuel`、`you_fake`、`you_army`、`you_mute`、`you_shift`、`you_apology` | 你剛結束的這一回合出了幾張說法、料、假料（假素材）、水軍、降流、轉移焦點、往它那邊推的說法 |
| `you_captured`、`you_took` | 你剛結束的這一回合佔了幾格、其中從它手上搶的幾格 |
| `you_fake_war`、`you_army_war` | 這一場你出過幾張假料、水軍 |
| `bribe_refused` | 你拒絕過它幾次收買 |
| `hired` | 它是被雇來的（它的勢力不在議題涉及的勢力裡，而議題有涉及勢力）是 1 |

「你剛結束的這一回合」：對手的行動在你結束回合之後，所以「你出了 X 之後的下一回合」就是這些變數。

### 9.1 原文條件 → 新寫法（ENEMY_ROSTER 第六節）

| 行 | 原文 | 新寫法 |
|---|---|---|
| 3842 | 你出了說法牌之後的下一回合 | `you_line >= 1` |
| 3915 | 強度 2 以上、它的聲量夠時，追擊地下轉播站 | `strength >= 2 and can_capture >= 1`（追哪一格照 `cell_priority`） |
| 3938 | 你佔著主流那一排的任何一格時（強度 2 以上） | `you_row_main >= 1 and strength >= 2` |
| 3986 | 它還沒碰到街頭那一排時 | `foe_row_street == 0` |
| 3987 | 強度 2 以上、它和你的起始格相鄰時 | `strength >= 2 and near_your_start == 1` |
| 4009 | 你剛搶走它一格的下一回合，強度 2 以上 | `you_took >= 1 and strength >= 2` |
| 4031 | 花到只剩 1 點 | `points >= 2`（發稿 1 點） |
| 4032 | 剩 1 點時 | `points == 1` |
| 4033 | 你佔了同人圈時 | `you_doujin == 1` |
| 4055 | 你佔著地下轉播站或同人圈時 | `you_relay == 1 or you_doujin == 1` |
| 4100 | 你的料打在某個姐妹身上的下一回合 | `you_fuel >= 1`（近似，GQ4） |
| 4101 | 風向偏你 2 以上、而且它佔著帶子街 | `wind >= 2 and foe_tape == 1` |
| 4122 | 收買被拒絕之前，風向偏你 | `bribe_refused == 0 and wind > 0` |
| 4123 | 收買被拒絕之後，點數全部拿去發稿 | `bribe_refused >= 1`（放在表的最上面） |
| 4144、4248 | 點數用不完時 | `always`（放在表的最後；表由上往下掃，前面做不了才輪到） |
| 4164 | 你出了抹黑櫻町的料之後 | `you_fuel >= 1`（近似，GQ4） |
| 4185、4227 | 它（的一格）被你搶走的那一回合／下一回合 | `you_took >= 1` |
| 4205 | 它還沒佔到地下轉播站時 | `foe_relay == 0` |
| 4206 | 它佔著地下轉播站時，每一回合 | `foe_relay == 1` |
| 4268 | 它被雇用、而且雇主被你打中的下一回合 | `hired == 1 and you_fuel >= 1`（近似，GQ4） |
| 4290 | 點數用不完時，再發稿 | `always`（最後一列） |
| 4309 | 它還沒佔到同人圈時 | `foe_doujin == 0` |
| 4332 | 你的料打在它的「上面」身上的下一回合，強度 2 以上 | `you_fuel >= 1 and strength >= 2`（近似，GQ4） |
| 4353 | 你降流或轉移焦點之後的那一回合 | `you_mute >= 1 or you_shift >= 1` |
| 4373 | 它還沒佔到牆報時 | `foe_wall == 0` |
| 4374 | 它佔著牆報時 | `foe_wall == 1` |
| 4395 | 你用了假素材之後的下一回合 | `you_fake >= 1` |
| 4423 | 你佔了主流那一排的一格時 | `you_row_main >= 1` |
| 4445 | 你的料和溺感者有關時 | `you_fuel >= 1`（近似，GQ4） |
| 4446 | 你佔了地下轉播站時 | `you_relay == 1` |
| 4472 | 你剛搶下一格時 | `you_captured >= 1` |
| 4474 | 她還沒佔著萬華鏡時，搶萬華鏡 | `foe_kaleido == 0`（搶哪一格照 `cell_priority`；「搶」對應 `chase`） |
| 4059（找上門） | 你佔著地下轉播站、而且它落後 3 分以上 | `you_relay == 1 and score_gap <= -3` |
| 4126（找上門） | 被拒絕之後，落後就找上門 | `bribe_refused >= 1 and score_gap < 0` |
| 4272（收買） | 替雇主開價時才收買 | `hired == 1` |
| 4401（找上門） | 只有你用了水軍或假素材、而且它落後 4 分以上 | `you_army_war >= 1 and score_gap <= -4 or you_fake_war >= 1 and score_gap <= -4` |
| 收買「沒寫條件」（11 條） | — | 文法寫得出，是原文沒寫；文件代理定（GQ5） |

### 9.2 招牌招式能不能用現有的 `signature` 寫（只核對，不加效果）

現有：`cost`、`lawyer_ep`、`weak_line`、`def_minus`（`cells`、`amount`）、`bribe_times`、`cred_def`；對手層的 `start`、`first_capture`、`capture_when`；行動表的 `when`（第 9 節的新變數）。寫不出來的一律給近似（使用者 2026-12-05：近似代替刪除）。

| 行 | 招牌 | 寫法 |
|---|---|---|
| 3810 | 反爆料只花 1 點 | 能：`{ "cost": { "counter": 1 } }` |
| 3835 | 律師函讓你下回合編輯點 −2 | 能：`{ "lawyer_ep": 2 }` |
| 3859 | 下架挑數字最高的料 | 近似：`{ "cost": { "takedown": 1 } }`，行動表的 `takedown` 排前面（下得多，常常打到好牌） |
| 3883 | 公信力低於 50 時說法牌減半 | 能：`{ "weak_line": { "cred_below": 50 } }` |
| 3907 | 它佔著夜鶯直播時，你搶那一格防守 +1 | 近似：`{ "cred_def": [ { "amount": 1 } ] }`（它的每一格你搶都 +1，不只夜鶯） |
| 3931 | 沒有（從中央開場） | 能：`start: "center"`，不寫 `signature` |
| 3955 | 收買兩次，第二次更貴 | 能：`{ "bribe_times": 2 }`（第二次 ×1.5 是引擎的規則） |
| 3980 | 搶街上的耳語與地下轉播站時防守 −1 | 能：`{ "def_minus": { "cells": ["whisper", "relay"], "amount": 1 } }` |
| 4003 | 你搶走它一格之後，追擊只花 1 點 | 近似：`{ "cost": { "chase": 1 } }`，行動表 `chase` 的 `when: "you_took >= 1"` |
| 4025 | 第三次發稿起聲量 +3 | 近似：行動表最上面多一列 `release`、`when: "releases >= 2"`（發得多） |
| 4048 | 下架的牌不洗回牌庫 | 近似：行動表的 `takedown` 排前面、`{ "cost": { "takedown": 1 } }` |
| 4070 | 風向偏你時，否認推 2 | 近似：行動表 `deny` 寫兩列、`when: "wind > 0"`（推兩次） |
| 4094 | 它佔著帶子街時，否認推 2 | 近似：同上，`when: "foe_tape == 1"` |
| 4115 | 找上門之前一定先收買；拒絕之後發稿 +3 | 前半能：找上門的 `when` 加 `bribe_refused >= 1`；後半近似：`release` 的 `when: "bribe_refused >= 1"` 放表的最上面 |
| 4137 | 落後時發稿 +3 | 近似：`release` 的 `when: "score_gap < 0"` 排前面（多發） |
| 4157 | 你道歉之後不再找上門、不再搶你的格子 | 找上門的 `when` 加 `you_apology == 0`；不搶格子：`capture_when: "you_apology == 0"`（兩個都只看那一回合） |
| 4178 | 搶街上的耳語不必相鄰 | 近似：`first_capture: { "cell": "whisper", "any_adjacent": true }`（第一回合），`cell_priority` 的耳語調高 |
| 4199 | 它佔著地下轉播站時發稿 +3 | 近似：`release` 的 `when: "foe_relay == 1"` 排前面 |
| 4220 | 格子被搶走時下一回合多 1 點 | 近似：行動表最上面 `chase` 的 `when: "you_took >= 1"`（馬上搶回去） |
| 4241 | 第二回合多佔一格、不花點 | 近似：行動表 `chase` 的 `when: "round == 2"` 放最上面（要花點） |
| 4262 | 否認推 2，從不反爆料、不下架 | 後半能：行動表不寫 `counter`、`takedown`；前半近似：`deny` 寫兩列 |
| 4283 | 搶沒人的格子防守 −1 | 近似：`def_minus` 列它最常搶的格子（照 `cell_priority` 前幾格） |
| 4303 | 發稿擲 d20 | 刪：發稿的量是 `pr_action` 的表（不分對手），對手層沒有亂數的近似；寫成一句性格描述 |
| 4325 | 每佔一格，發稿聲量多 1 | 近似：行動表多兩列 `release`，`when: "foe_cells >= 3"`、`when: "foe_cells >= 5"`（佔得越多發越多次） |
| 4346 | 你的降流與轉移焦點只扣它 1 | 近似：`release` 的 `when: "you_mute >= 1 or you_shift >= 1"` 排前面（被壓之後馬上補回來） |
| 4367 | 它佔著牆報時，每回合風向往它 1 | 近似：行動表 `deny` 的 `when: "foe_wall == 1"` |
| 4389 | 你的假素材被拆穿時風向多推 1 | 近似：`deny` 的 `when: "you_fake >= 1"` 排前面 |
| 4415 | 它佔著萬華鏡時，發稿也推風向 | 近似：`deny` 的 `when: "foe_kaleido == 1"` |
| 4439 | 它的格子與相鄰的格子，你搶時防守 +1 | 近似：`{ "cred_def": [ { "amount": 1 } ] }`（它的格子；相鄰的不算） |
| 4466 | 推薦位：第一回合一定搶萬華鏡 | 能：`first_capture: { "cell": "kaleido", "any_adjacent": true }`，不寫 `signature` |

能寫：9 個（含 2 個不用 `signature` 的）；部分能寫、其餘近似：3 個；近似：17 個；刪：1 個（4303，原因如上）。

## 完成筆記

2026-12-05，cpp-architect。九項都做完，不變式 2150～2172 全綠（`M7-engine-followups-5.test.ts` 33 個測試）。

### 改了的檔

- 核心：`engine/src/core/battle/ai.ts`、`engine/src/core/types/battle.ts`（`prefer_by_color`、打法 `none`）。
- 功能：`enemies/kinds.ts`、`enemies/fragment.ts`；`defeat/choose.ts`、`flow.ts`、`model.ts`；`fixer/gen.ts`、`scout.ts`；`commission/model.ts`、`run.ts`、`index.ts`、`view.ts`；`npcs/index.ts`（castGen 照 `spec.id` 生人）；`netrun/common.ts`、`index.ts`、`start.ts`、`model.ts`、`fight.ts`、`netcombat/out.ts`（`trace_rise`）；`opinion/when.ts`、`mods.ts`、`foe.ts`、`cards.ts`、`turn.ts`、`model.ts`、`start.ts`、`index.ts`；`security/index.ts`；`social/feed.ts`。
- 欄位表：`enemy`、`commission_modifier`、`commission`、`pr_opponent`、`special_map`。
- 測試：新的 `engine/tests/features/M7-engine-followups-5.test.ts`；照新規則改的舊測試 `M2-commission-gen`（寫了 `stage` 的 `alert_start` 改進 `mod_fx`）、`M5-opinion`（`or` 改成合法）、`M7-log-memory`（2059 照 `feed.sources`）。
- 文件：DATA 6.2、6.3、9.1b、9.4；ENEMIES 第 2、4.1、9 節；ENEMY_ROSTER 開頭與第六節的說明；COMMISSION_TEMPLATES 1349 行的說明；FACTIONS 6.2、第 9 節；dev/adr/0037；dev/invariants.md（2150～2179 與 2059）；docs/log/DECISIONS.md。
- **M7-context-core**：它的檔（`src/shell/ai/**`、`k.prompts`、`npcs/describe.ts`、`npcs/ai.ts`、`fixer/ai.ts`）與測試都沒碰。共用的只有 `dev/invariants.md`（各寫各的節）與 DATA（不同節）。

### 行為改變

- 詞條寫了 `stage` 的 `alert_start` 不再加進整件委託的起始，改成那一段開始時加（內建與轉換器的包都沒有這種寫法）。
- `when` 收 `or`。
- `CommissionEntry` 多 `target`、`mod_fx`；`fixer` 生成的副本照 `"pick"` 多擲一條亂數（`commission_gen/<label>/mods`），原本的抽法不動；沒有寫 `"pick"` 的詞條，同一個種子的結果不變。
- `log.keep`（social）只留動態牆的來源。

### 檢查

- 相關測試檔全綠（最後一輪：本工單、M2-commission-gen、M5-opinion、M7-log-memory、欄位表，5 檔 392 個測試）；`npm run check-pack -- @base` 0 錯。
- `npx tsc --noEmit`：0 錯（中途 M7-context-core 那邊的檔有過錯，已由那邊修好；本工單沒動）。
- `python3 tools/docs/check.py`：0 個問題。

### HC 探針重跑（`log.keep` 的候選數）

| 跑法 | 改之前 | 改之後 | 現在會封存 |
|---|---|---|---|
| A（純引擎） | 63 | 63 | 會 |
| B | 0 | 60 | 會 |
| C | 0 | 60 | 會 |
| D | 64 | 64 | 會 |
| E | 43 | 60 | 會 |

- social 在 B～E 回答的「還要的報告」從 135 筆變成 0 筆（那幾天沒有動態牆來源的報告）。報告 134 份時，封存 59～61 份。

### 介面要接的

- `LinkRow.major_only`（連動只在大勝時給，畫面標出來）。
- 「生效中」的 `StageEffects.from` 會有 `mod:<詞條 id>`，顯示時換成詞條名。
- 戰敗：`activity.end` 的 result 多 `disconnect`、`deposit`（斷線時沒有事件視窗，只要一個「斷線」的結果畫面）；兩段的戰敗會連開第二個戰敗視窗（origin 的 `ext.then_of`）。
- 編輯器：新欄位 `mod_fx`、`target`（副本）、詞條的新鍵、`copy`、`prefer_by_color`、`defeat` 的五種寫法、地圖標記三個鍵、`when` 的新變數與 `or`（欄位表的 help 已更新）。`faction.hostility_mult`、`district.hostility_mult` 不在欄位表（和 `faction.bribe` 一樣是多讀的欄位），編輯器要另外給一格。

### 轉換器要跟著改的（`tools/import`，本工單不動）

- 詞條：`effect` 照 7.1 節的新鍵輸出（`stage: "pick"`／`"decisive"`、`foes_add`、`foes_minus`、`extra_encounter`、`reinforce`、`alert_rise`、`trace_start`、`trace_rise`、`checks`、`attack`、`also`）；事件端寫 `where.tags`。
- 敵人：`defeat` 的五種寫法（「斷線」「照主人」「不打敗人」「兩段」、種類 id）、`mode` 的 `none`／`employer`、`copy`、`prefer_by_color`、`ram` 0、`flee_below` 不寫。
- 輿論對手：`when` 照 9.1 節（原本寫「（待補）」的）。
- 勢力與區：`hostility_mult` 兩種寫法（6.2 節的三條）。
- 類型：`decisive` 的 `scene` 寫 `with: "target"` 照收。
- 特殊地圖：標記的 `rogue_spot`、`colony_rest`、`colony_stall`。

### 文件代理要接的

- COMMISSION_TEMPLATES 42 個詞條的「效果的欄位」照 7.1 節改寫（含近似與刪的原因）。
- ENEMY_ROSTER 第六節：寫「（待補）」的條件照 9.1 節；招牌招式照 9.2 節；網內敵人的戰敗欄照「成人場景」那一欄的新說明改成 `defeat` 的寫法。
- GQ4、GQ5 的寫法定了之後，回頭改第六節。

### 問題（GQ）

**GQ1：`copy`（深層的倒影）要不要真的複製入侵者**
- 前因後果：原文是「開場複製一個入侵者（武器構裝、同步檔位、站位）」。這一批只收格式：單位站 1～2、沒有武器與構裝，所以現在的倒影只會用招牌行動，打起來比原文弱很多。
- 選項：(a) 引擎在網內戰鬥開場時複製（拿那個人的構裝、同步檔位、站位，`damage_type` 照寫的換），要改 netcombat 的開場，約半天；(b) 近似：內容照等級給倒影寫一組固定的構裝（`copy` 與 `constructs` 可以一起寫），描述寫成「像你」；(c) 不寫 `copy`，當一般敵人。
- 建議：先 (b)，馬上能玩；使用者要「真的像你」再排 (a)。

**GQ2：`employer`（照雇主）怎麼定打法**
- 前因後果：傭兵、保鑣這類原文寫「照雇主」，引擎這一批一律當 `lethal`。被企業雇的人應該是 `capture`，現在會多出重傷送醫的結果。
- 選項：(a) 照場地的勢力（`origin.faction`）的預設打法，要給勢力加一個預設打法的欄位；(b) 照同場其他敵人裡最多的打法（不加資料；全是 `employer` 才當 `lethal`）；(c) 維持 `lethal`，內容寫死一個值。
- 建議：(b)，不用新資料，大多數場合答案就是雇主的打法。

**GQ3：詞條的「之後的階段」**
- 前因後果：「子網在維護」寫的是「之後的內海階段 DC 低一檔、追蹤度 −10」。`mod_fx` 只能寫一個階段或每個階段，現在近似成每個階段，鎖的那一段之前的內海也拿到好處（稍微偏強）。目前只有這一個詞條要「之後」。
- 選項：(a) `stage` 再收 `"after_pick"`（或 `from`），生成時展開成之後的每一段；(b) 維持每個階段；(c) 只給鎖的那一段。
- 建議：(b)；第二個要「之後」的詞條出現時再做 (a)。

**GQ4：輿論對手的「你的料打在某某身上」**
- 前因後果：五條條件（姐妹、櫻町、雇主、它的上面、溺感者）看的是料打的對象。`when` 只有「你出了幾張料」（`you_fuel`），近似成「你出了料就算」，這些對手會比原文更常反應。
- 選項：(a) 加變數 `you_fuel_<標籤>`，要料的牌帶對象的標籤（引擎小改＋牌的資料）；(b) 維持近似；(c) 刪這五列，換成一般的條件。
- 建議：(b)；玩起來覺得反應太頻繁再做 (a)。

**GQ5：11 條沒寫條件的收買**
- 前因後果：文法寫得出，是原文沒寫；第六節現在寫「（待補）」，轉換器沒有條件可以輸出，這 11 個對手的收買不會出現。
- 選項：(a) 一律 `score_gap <= -3`（和其他對手一樣），原文寫「很少收買」的用 `score_gap <= -5`；(b) `always`（第一回合就開價）；(c) 照每個對手的性格各寫。
- 建議：(a)，文件代理照這個補，個別有性格描述的再調。

**GQ6：輿論面的七個詞條（先放話、水軍、律師、熱門、冷門、萬華鏡、偶像）**
- 前因後果：原文改輿論戰的開場（風向、公關點、議題分數、對手強度、開場格子），`effect` 的鍵碰不到輿論戰。現在近似成事件（`where.tags`）或改寫成連動，數字效果大多沒了。
- 選項：(a) `effect` 加一個 `opinion` 鍵，寫法和 `opinion_setup.from_links` 的一列一樣（`voice`、`wind`、`cells`、`add_card`、`opponent_pr_first_round`，另加 `strength`），副本開輿論戰時照 `from_links` 的順序套用；改動小，走既有的開場表；(b) 維持事件近似；(c) 刪這七個的數字效果。
- 建議：(a)，另開一張小工單（這一批收束，不做）。

## 總指揮審定 GQ1～GQ6（2026-12-05）
- GQ1 (b)：倒影照等級寫一組固定構裝當近似。
- GQ2 (b)：照同場其他敵人最多的打法。
- GQ3 (b)：維持近似，等第二個詞條需要時再做。
- GQ4 (b)：維持 `you_fuel >= 1` 近似，試玩太頻繁再做。
- GQ5 (a)：一律 `score_gap <= -3`，原文「很少收買」用 `-5`。
- GQ6 (a)：`effect` 加 `opinion` 鍵，併入引擎工單 C（委託連動與階段）。

## 文件套用紀錄（DOC-opinion-mods，文件代理，2026-12-05）

### 改了什麼
- **COMMISSION_TEMPLATES 詞條**：50 個（不是 42 個；一覽表是 50 列）的「效果的欄位」全部照 7.1 節改寫，說明段改成新鍵與「無」的意思。`effect` 是 `{}` 的有 5 個（他帶了朋友、客人想被看、牆的聲音、委託人不准直播、雇主有詐），原文效果全由事件與中間人的規則表現。輿論面 7 個（先放話、水軍、律師、熱門、冷門、萬華鏡、偶像）依 GQ6 (a) 寫 `effect.opinion`（偶像另有 `extra_encounter`，勢力 `guard`），標「待工單 C」。
- **ENEMY_ROSTER 第六節**：`when` 34 條照 9.1 節（含 `or`；原文留在括號）；GQ4 的 5 條維持 `you_fuel >= 1` 並標近似；收買 12 條（11 條原文沒寫的：6 個 `-3`，「很少收買」的 5 個用 `-5`；女僕公會 `hired == 1`）；`visit` 29 條補 `squad`（`en_squad_*`）；每個對手加 `signature` 行（有效果鍵的 11 個寫 JSON，近似的寫「不寫」加列的做法，兩個沒有招牌：萬華鏡、潔絲），`first_capture`（野良、潔絲）、`capture_when`（特攻姬）；行動表照 9.2 加列或調順序（織女、無宿眾、野薔薇、祭典組、親衛隊、夜宴社、甜心、蜜糖會、女僕公會、市警、牆語者、孤星連、胭脂堂）；伊甸園的收買合成一條加 `bribe_times: 2`；野良的耳語權重調到 5。
- **戰敗欄**：36 格改成 `defeat` 寫法（`"none"`、`"inherit"`、`"disconnect"`、`{ disconnect, deposit }`、`{ event, then }`、`sink`；粉黑兩色寫成兩個變體）。
- **GQ1**：倒影（`en_deep_reflection`）寫 `copy` 加 IV、V 級各一組固定構裝與同步檔位。**GQ2**：DATA 6.2、ENEMIES 的 `employer` 說明改成「照同場其他敵人最多的打法」；契約機師與精英機師的打法欄同步。DATA 6.2 的 `copy` 列補一句近似。

### 刪了什麼與原因
- 詞條（只刪 `effect` 能表現的那一部分，原文效果的散文照舊）：派對的人群半掩（掩護是場地資料）；老舊大樓的 `power_cut` 加倍（只在同時抽到停電時有差）；剛出過事的實地勘查 +3（踩點是中間人的規則）；機甲「第二回合進場」（附屬單位開場就在）；獵犬的電磁傷害 +2（詞條沒有傷害的鍵）；人潮的敵方不用 `lethal`、被護送者命中 −2（打法是敵人資料，被護送者詞條管不到）；封街換成檢查哨地圖與市警敵對 +2（地圖生成時定；敵對值改事件）；目標不在位置的換地圖與代勞失效；目標喝醉的接待契合 −1；他認得你的找關係；貞網局的 `bridge_lock` 定位；粉蕾絲換色；舊硬體的白蕾絲門檻；記者的敵方不用 `lethal`；同一件事兩邊都發的輿論對手換人；東西脆弱的 `intact` 與 d20；他帶了朋友、客人想被看、委託人不准直播、雇主有詐（`effect` 留空，原因同上：場景人數、直播目標、附帶條件、背刺是場景／中間人的規則）。刪前查過：這些事件與中間人規則在 EVENTS_CITY、FIXER 另有寫（`cm_ho_plus_one`、`cm_client_extra` 等），引擎沒有讀詞條的這些部分。
- 招牌：同人眾「發稿擲 d20」（原因：發稿的量是 `pr_action` 的表，對手層沒有亂數）。
- 戰敗：菫的「追蹤度 +20」（`defeat` 沒有這個鍵）。

### 問題（AM）
**AM1：`squad` 的 id 是我照「派誰」自己取的（`en_squad_housekeeping` 等 29 個），沒有對應的敵人隊伍資料**
- 前因後果：引擎的 `visit` 只拿 `squad` 當記錄文字（`turn.ts`），不影響結果；轉換器現在放行，但將來要真的派人就要有隊伍資料。
- 選項：(a) 先用這些 id，隊伍資料等要做「找上門打一場」時補；(b) 現在補 29 個隊伍的敵人資料；(c) 不寫 `squad`。
- 建議：(a)。

**AM2：黑蕾絲的戰敗有兩種說法**
- 前因後果：ENEMY_ROSTER 原文「斷線，沉溺暴漲」（我寫 `{ disconnect, sink: [10, 20] }`，範圍是我定的預設），ENEMIES 第 9 節寫黑蕾絲打贏走 `polluted`（斷線醒來沉溺 +3～6）。
- 選項：(a) 以 ENEMIES 為準，改 `"polluted"`；(b) 照 ROSTER，用 `sink`；(c) 兩種都留給編輯器選。
- 建議：(a)，已有事件可用，不必發明新數字。

**AM3：輿論面詞條的近似數字**
- 前因後果：水軍（每回合 +1 點）、律師（律師函 1 點）、熱門的議題分數、萬華鏡與偶像的「開場格子算對手的」，`opinion` 沒有對應的鍵；我分別用第一回合公關點 +1～2、強度 +1 近似，寫得比原文簡單。
- 選項：(a) 先這樣，工單 C 做時加 `opponent_pr_per_round` 與對手開場格；(b) 工單 C 只做現有的鍵。
- 建議：(a)。

**AM4：「車庫裡有機甲」要附哪一台**
- 前因後果：`attached.enemy` 需要機甲的敵人 id，ENEMY_ROSTER 沒有獨立的機甲兵種（機甲狀態掛在機師上），我寫了「<機甲的 id，待補>」。
- 選項：(a) 指定機師＋機甲狀態的那一個兵種（例 `en_pilot_ace` 的普通版）；(b) 先寫成多一個精英（`foes_add: ["elite"]`），等有機甲兵種再換；(c) 維持待補。
- 建議：(b)。

**AM5：伊甸園的第二次收買門檻**
- 前因後果：`bribe_times: 2` 讓同一條收買開兩次（第二次價 ×1.5），原文第二次要「落後 4 分」，現在只剩第一條的 -2 門檻。
- 選項：(a) 接受；(b) 引擎給第二次另一個門檻。
- 建議：(a)。

**AM6：詞條 `pick` 的 `faction`**
- 前因後果：跟蹤的人要「那一區的街頭勢力」，`extra_encounter.faction` 只能寫死一個或不寫（＝目標勢力），我選不寫；鎮溺隊與親衛隊是寫死的勢力所以沒問題。
- 選項：(a) 不寫（現狀）；(b) 引擎支援 `"district_street"` 之類的值。
- 建議：(a)，等第二個要的詞條出現。

## 總指揮審定 AM1～AM6（2026-12-05）
- 全部照建議。AM2 已改成 `"polluted"`；AM3 的三個鍵併入工單 C；AM4 先寫成多一個精英。
- 刪掉的詞條效果部分：工單 B（暫時狀態）、C 落地後，能用狀態或新鍵近似的（被護送者命中 −2、獵犬電磁傷害 +2 等）回頭補成近似，不留空。

## M7-engine-C 的近似建議（DOC-opinion-mods 刪掉的詞條效果；交文件代理，引擎不改）

工單 B（暫時狀態 `condition`，dev/adr/0038）與 C（`commission_link`、`where.stage`／`where.last`、`effect.opinion` 的新鍵，dev/adr/0044）落地之後，「刪了什麼與原因」那幾項重新看一次。**用事件給狀態**的寫法：副本內的事件（範圍照 EVENTS 4.4 節）、觸發點 `stage`、`where: { tags: '<詞條 id>', face: 'meat' }`（要限定階段再加 `stage`／`last`），效果 `condition { id, until: 'battle', effects: [...] }`（`effects` 覆寫那一列的效果；名字照列）。需要新的一列時加在 `condition_def`（規則資料，不改引擎）。

| 詞條 | 刪掉的部分 | 建議 | 前因後果 |
|---|---|---|---|
| `party_tonight` | 人群算半掩 | **近似**：事件給主角與隊上的人 `condition`（新列「人群掩護」`cd_crowd_cover`），`until: 'battle'`，`effects: [{ mod: 'evade', amount: <半掩那一檔的迴避>, layer: 'meat' }]` | 掩護是場地的格子，詞條改不到；改成「這一場我方迴避高一點」，敵人不吃到同樣的掩護（比原文偏我方，影響小） |
| `crowded` | 被護送的人更難被鎖定（敵方對他的命中 −2） | **近似**：事件給被護送者（副本生成的那個角色）`condition`，`until: 'battle'`，`effects: [{ mod: 'hit_against', amount: -2, layer: 'meat' }]`；被護送者不是角色時給隊上每個人 `hit_against −1` | `hit_against` 是「別人打他時攻擊者的命中」，正是原文；只差對象要是有角色的人 |
| `crowded`、`reporter_on_site` | 敵方不用 `lethal` | **維持刪**：打法是敵人資料（`mode`），狀態與詞條都改不到；`crowded` 已有「遠一點的射擊命中 −1」 | 要做得另開「這一段的打法」的鍵（詞條 `effect` 多一個 `mode`），等第二個要的詞條出現 |
| `hounds` | 電磁武器對獵犬傷害 +2 | **近似（資料）**：給詞條用的獵犬變體 `en_bs_hound_*`，`mods.armor: -2`；`attached.enemy` 指它 | 敵人沒有「對某一種傷害多受」的欄位；護甲 −2 對所有武器都算（比原文寬），但只在獵犬身上 |
| `target_drunk` | 接待的契合起始 −1 檔 | **近似**：決定性階段的事件（`where: { tags: 'target_drunk', last: true }`）給主角 `condition`，`until: 'scene'`，`effects: [{ stat: 'scene_fit_start', amount: -<一檔的量> }]` | `scene_fit_start` 是工單 B 加的衍生數值（開場契合加減），正好對上 |
| `double_booked` | 輿論的對手換成「另一個主播」 | **近似（新鍵）**：`{ "opinion": { "strength": 1 }, "also": [{ "stage": "decisive", "foes_add": ["elite", "minion", "minion"] }] }`（寫 `opinion` 的那一筆只能有它，現實的那一隊移進 `also`；`opinion` 沒寫 `stage` 是每一場） | 對手在生成時照勢力定，詞條換不了人；用「對手強一級」表現多了一個會打輿論戰的人 |
| `reporter_on_site` | `live_footage` ＝事件給連動 | **改寫**：事件效果 `commission_link { link: 'live_footage' }`（委託有這個連動時），沒有時 `commission_link { opinion: { voice: 3 }, name: '記者拍到的現場' }` | 工單 C 之前事件給不了連動；現在指定 id 是內建專用，事件是內建的 |
| `curfew`、`target_moved` | 換地圖；代勞連動失效 | **維持刪**：地圖與連動在生成時定；事件拿不掉已經有的連動 | 要做得讓事件「拿掉連動」，`commission_link` 只會給 |
| `old_building` | `power_cut` 效果加倍 | **維持刪**：只在和停電同時抽到時有差；`where.tags` 的陣列是「任一個」，寫不出「兩個都有」 | 影響小 |
| `on_alert` | 實地勘查難度 +3 | **維持刪**：踩點在接案前（中間人的規則） | 要表現就寫踩點那一邊 |
| `mech_present` | 第二回合起才進場 | **維持刪**：附屬單位開場就在；強度已照 2.5 點算 | |
| `ex_acquaintance` | 生成時從名冊找關係 | **維持刪**：生成不查名冊 | |
| `netvigil_sweep` | 定位改走 `bridge_lock` | **維持刪**：網內戰敗照贏的人的 `defeat`，貞網局的敵人寫 `bridge_lock` 就對上 | 原文效果已經由敵人資料表現 |
| `pink_nest` | 蕾絲全換粉 | **維持刪**：蕾絲顏色照模板 `net.lace`，要粉蕾絲寫成另一型或變體 | |
| `old_hardware` | 30 不來白蕾絲 | **維持刪**：白蕾絲的門檻是區域的規則 | 已有 `trace_rise −2` |
| `cargo_fragile` | `intact` 與 d20 | **維持刪**：附帶條件由中間人加 | |
| `guest_plus_one`、`exhibitionist_guest`、`client_no_stream`、`client_double_cross` | `effect` 留空 | **維持**：場景人數、直播目標、附帶條件、背刺是場景與中間人的規則，事件已寫 | |

- 七個輿論詞條（AM3）已經照新鍵改成正式寫法（COMMISSION_TEMPLATES 四、輿論面）；`hot_topic`、`slow_news_day` 的議題分數增減、`kaleido_interested` 的「佔下萬華鏡聲量 +3」、`bot_army` 的「說法牌拆穿它」仍是事件（都是開戰之後的事或議題本身的數字，開場的一列寫不出來）。
