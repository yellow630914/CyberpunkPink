# M7-engine-followups-5（使用者已定案的一批引擎改動；總指揮 2026-12-05）

- 交給：cpp-architect（自己做；**不改 `ui/`、`tools/import/`、`docs/world/` 以外的世界書**；介面與轉換器要跟著改的列在下面，由總指揮另派）
- 目標：IMP-12-net-batch 第 7 節 U2、U4、U5、U7、U10、U11；import-plan 第 9 節 X4／Y3、X7、Y5、AC5 (a)；M7-plan 9.37 HC1、9.39 GP7 (b)、GP10 (b)、9.40 HE1。
- **不在這一批**：AC5 的戰敗入口那一半；AA3（`hack.mech_link` 的 `modes`，使用者撤回）；輿論對手的招牌招式**不加新效果**（使用者更正：只核對，寫不出的由文件代理改寫成現有效果）。
- 收束（使用者 2026-12-05）：只做上面列的；原文寫不出來的列成問題（GQ），不順手加引擎能力。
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
| U5 | 新欄位 `copy`：`{ "pick": "intruder", "damage_type"?: 傷害類型 }`（開場複製一個入侵者）。寫了 `copy` 就可以不寫 `position`、`weapons`、`constructs`；單位先用預設站位 1～2、沒有武器。**開場真的複製（拿那個人的武器構裝、同步檔位、站位）不在這一批**，見 GQ5 | 2152 |
| U7 | 打法 `mode`（與 `ai.mode`）多兩個值：`none`（不攻擊：不能有 `weapons`、`constructs`；單位照感載挑目標，只會用招牌行動）、`employer`（照雇主；這一批一律當 `lethal`，見 GQ6）。「capture／neural」由文件改成一個值 | 2153 |
| U10 | `human: true` 加 `constructs`（化身）維持合法，測試鎖住 | 2154 |
| X7 | `ai.prefer_by_color`：`{ "pink": "overloaded", "black": "weakest" }`（鍵是蕾絲顏色、值是 `ai.prefer` 的值）。單位的 `ai.prefer_by_tag`（核心）照鍵 `lace:<顏色>` 放；戰鬥 AI 挑目標時，單位身上有那個標籤就用對應的偏好，沒有用 `prefer`。換色的招牌行動換掉 `lace:<顏色>` 標籤時偏好跟著換 | 2155 |

## 2. 戰敗欄（U11）

敵人的 `defeat` 收這幾種寫法：

| 寫法 | 意思 |
|---|---|
| `"lab"`、`["lab", "fed"]` | 戰敗事件的 id **或種類 id**（ENEMIES 第 6 節那張表）。先當事件 id 找；找不到就找那個種類的事件，勢力對得上的優先，再來第一件 |
| `"inherit"` | 照同場的主人：自己不提供；同場其他（站著的，沒有就全部）敵人寫的算 |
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
| `stage` | 整數、`"decisive"`（決定性階段）、`"pick"`（生成時從有現實面的階段挑一個） | 下面的鍵作用在哪個階段；沒寫是每個階段（`alert_start` 例外：沒寫是整件委託開始時，照舊） |
| `lock_face` | `{ stage: 整數或 "pick", face }` | `"pick"`：生成時從有兩個面、不是最後的階段挑一個鎖得上的 |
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
- 驗收：2165（`pick`、`decisive`）、2166（遭遇、增援、起始值）、2167（檢定）、2168（上漲）、2169（命中）。

### 7.1 原文效果 → 新的鍵（給文件代理；1349 行起的詞條，照節的順序）

| 詞條（效果原文的要點） | 新寫法 | 寫不出的部分 |
|---|---|---|
| 賓客：遭遇 −1；潛行換成表演或誘惑、低一檔 | `{ "foes_minus": 1, "checks": [ { "skills": ["perform", "seduce"], "tier": -1 } ], "stage": "pick" }` | 分支換名、半掩、開槍時的警戒（GQ10） |
| 換班：強攻遭遇 +1；多一條換班分支 | `{ "foes_plus": 1, "stage": "pick" }` | 多一條分支（GQ10）；`cm_shift_change` 權重 ×3 是事件那邊的條件（GQ11） |
| 雨夜：遠距 −2、隱匿 +2、警戒每次上漲 −5、運動與操縱高一檔 | `{ "attack": { "bonus": -2, "range_min": 5 }, "checks": [ { "skills": ["stealth"], "bonus": 2 }, { "skills": ["athletics", "handling"], "tier": 1 } ], "alert_rise": -5 }` | 狙擊位（地圖的事） |
| 停電：內海面鎖掉；現實得到 `cams_off`、`power_cut` | `{ "lock_face": { "stage": "pick", "face": "net" } }` | 直接給連動（GQ10） |
| 舊管線：多一條分支；子網少一層 | — | 分支、子網層數（GQ10） |
| 預算 −1；增援延後一個階段 | `{ "foes_minus": 1, "reinforce": { "count": 0 }, "stage": "pick" }`（延後＝那一段沒有增援） | — |
| 警戒起始 +20；實地勘查 +3；保全換 lethal | `{ "alert_start": 20 }` | 踩點難度、敵方打法（GQ10） |
| 新掃描門：偽裝與表演高一檔 | `{ "checks": [ { "skills": ["perform", "deception"], "tier": 1 } ], "stage": "pick" }` | 另過一次介面（GQ10） |
| 大人物：每場預算 +1；決定性多一個精英 | `{ "foes_plus": 1, "also": [ { "stage": "decisive", "foes_add": ["elite"] } ] }` | 蜜罐與接待的兩面 |
| 機甲：決定性多一台機甲 | `{ "attached": [ { "enemy": "…", "count": 1 } ], "stage": "decisive" }` | 第二回合才進場（GQ10） |
| 無人機：潛行高一檔；每場多兩隻獵犬 | `{ "attached": [ { "enemy": "en_bs_hound", "count": 2 } ], "checks": [ { "skills": ["stealth"], "tier": 1 } ] }` | 電磁傷害 +2 |
| 平民：隱匿 +2；敵方不用 lethal | `{ "checks": [ { "skills": ["stealth"], "bonus": 2 } ], "stage": "pick" }` | 範圍武器限制、敵方打法（GQ10） |
| 檢查哨：兩條分支 | — | 換地圖、分支（GQ10） |
| 市警：增援換市警 | `{ "reinforce": { "faction": "police" } }` | 戰敗事件 `police`、收尾檢定（GQ10） |
| 內應：交涉分支不擲 | — | 分支（GQ10） |
| 對頭：決定性多一個精英 | `{ "stage": "decisive", "foes_add": ["elite"] }` | 「談好或嚇走」的旗標（GQ10） |
| 目標換地方 | — | 換地圖、連動失效（GQ10） |
| 多疑：對目標的社交分支高一檔 | `{ "checks": [ { "skills": ["negotiate", "seduce", "perform"], "tier": 1 } ] }` | 替身 |
| 醉了：社交低一檔；目標命中 −2 | `{ "checks": [ { "skills": ["negotiate", "seduce", "intimidate"], "tier": -1 } ] }` | 目標本人的命中與先攻（敵方的命中，GQ10） |
| 舊識：社交低一檔、偽裝高一檔 | `{ "checks": [ { "skills": ["negotiate", "seduce"], "tier": -1 }, { "skills": ["deception"], "tier": 1 } ] }` | `no_exposure` 的判定 |
| 天使急救、受傷的人、多帶一人、同意直播、背刺、搬重物、易碎、鎮溺隊提早 | — | 都是專屬規則（GQ10） |
| 被扣線的人：前一階段只有內海 | — | 「決定性前一階段」（GQ10） |
| 家人：交涉分支 | — | 分支（GQ10） |
| 跟蹤的人：多一場輕的遭遇 | `{ "extra_encounter": { "ranks": ["minion", "minion", "minion"] }, "stage": "pick" }` | 不處理的後果 |
| 維護：內海面鎖掉；之後閘門低一檔、追蹤起始 −10 | `{ "lock_face": { "stage": "pick", "face": "net" }, "checks": [ { "face": "net", "tier": -1 } ], "trace_start": -10 }` | 「之後的階段」只能寫成每個階段（GQ12） |
| 斷網：決定性前一階段只有現實 | — | GQ10 |
| 離線備份：鎖掉那一階段 | `{ "lock_face": { "stage": "pick", "face": "net" } }` | 還原一次 |
| 巡邏：內海追蹤起始 +15 | `{ "trace_start": 15 }` | 定位改走 `bridge_lock` |
| 粉蕾絲：網內戰敗 `pinned` | — | 蕾絲換色、戰敗事件（GQ10） |
| 回聲：追蹤每次上升 −2 | `{ "trace_rise": -2 }` | 子網多一層、30 不來白蕾絲 |
| 不能斷線、沉溺檢定 | — | GQ10 |
| 輿論面的八個（搶先、水軍潮、律師、熱門、圈內、萬華鏡、親衛隊、記者） | 記者：`{ "alert_rise": 5, "stage": "pick" }` | 輿論戰的開場加減、對手公關點、議題分數、敵方打法（GQ10） |
| 反向委託：決定性多三個 | `{ "foes_plus": 3, "stage": "decisive" }` | 輿論對手換人 |
| 禁止直播：加附帶條件、報酬 +10% | — | GQ10 |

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
| 4100 | 你的料打在某個姐妹身上的下一回合 | `you_fuel >= 1`（近似，GQ13） |
| 4101 | 風向偏你 2 以上、而且它佔著帶子街 | `wind >= 2 and foe_tape == 1` |
| 4122 | 收買被拒絕之前，風向偏你 | `bribe_refused == 0 and wind > 0` |
| 4123 | 收買被拒絕之後，點數全部拿去發稿 | `bribe_refused >= 1`（放在表的最上面） |
| 4144、4248 | 點數用不完時 | `always`（放在表的最後；表由上往下掃，前面做不了才輪到） |
| 4164 | 你出了抹黑櫻町的料之後 | `you_fuel >= 1`（近似，GQ13） |
| 4185、4227 | 它（的一格）被你搶走的那一回合／下一回合 | `you_took >= 1` |
| 4205 | 它還沒佔到地下轉播站時 | `foe_relay == 0` |
| 4206 | 它佔著地下轉播站時，每一回合 | `foe_relay == 1` |
| 4268 | 它被雇用、而且雇主被你打中的下一回合 | `hired == 1 and you_fuel >= 1`（近似，GQ13） |
| 4290 | 點數用不完時，再發稿 | `always`（最後一列） |
| 4309 | 它還沒佔到同人圈時 | `foe_doujin == 0` |
| 4332 | 你的料打在它的「上面」身上的下一回合，強度 2 以上 | `you_fuel >= 1 and strength >= 2`（近似，GQ13） |
| 4353 | 你降流或轉移焦點之後的那一回合 | `you_mute >= 1 or you_shift >= 1` |
| 4373 | 它還沒佔到牆報時 | `foe_wall == 0` |
| 4374 | 它佔著牆報時 | `foe_wall == 1` |
| 4395 | 你用了假素材之後的下一回合 | `you_fake >= 1` |
| 4423 | 你佔了主流那一排的一格時 | `you_row_main >= 1` |
| 4445 | 你的料和溺感者有關時 | `you_fuel >= 1`（近似，GQ13） |
| 4446 | 你佔了地下轉播站時 | `you_relay == 1` |
| 4472 | 你剛搶下一格時 | `you_captured >= 1` |
| 4474 | 她還沒佔著萬華鏡時，搶萬華鏡 | `foe_kaleido == 0`（搶哪一格照 `cell_priority`；「搶」對應 `chase`） |
| 4059（找上門） | 你佔著地下轉播站、而且它落後 3 分以上 | `you_relay == 1 and score_gap <= -3` |
| 4126（找上門） | 被拒絕之後，落後就找上門 | `bribe_refused >= 1 and score_gap < 0` |
| 4272（收買） | 替雇主開價時才收買 | `hired == 1` |
| 4401（找上門） | 只有你用了水軍或假素材、而且它落後 4 分以上 | `you_army_war >= 1 and score_gap <= -4 or you_fake_war >= 1 and score_gap <= -4` |
| 收買「沒寫條件」（11 條） | — | 文法寫得出，是原文沒寫；文件代理定（GQ14） |

### 9.2 招牌招式能不能用現有的 `signature` 寫（只核對，不加效果）

現有：`cost`、`lawyer_ep`、`weak_line`、`def_minus`（`cells`、`amount`）、`bribe_times`、`cred_def`；對手層的 `start`、`first_capture`、`capture_when`。

| 行 | 招牌 | 能不能 |
|---|---|---|
| 3810 | 反爆料只花 1 點 | 能：`{ "cost": { "counter": 1 } }` |
| 3835 | 律師函讓你下回合編輯點 −2 | 能：`{ "lawyer_ep": 2 }` |
| 3859 | 下架挑數字最高的料 | 不能（下架是隨機的） |
| 3883 | 公信力低於 50 時說法牌減半 | 能：`{ "weak_line": { "cred_below": 50 } }` |
| 3907 | 它佔著夜鶯直播時，你搶那一格防守 +1 | 不能（`def_minus` 只管它搶；你搶它的格子的加減只有 `cred_def`） |
| 3931 | 沒有（從中央開場） | 能：`start: "center"`，不寫 `signature` |
| 3955 | 收買兩次，第二次更貴 | 能：`{ "bribe_times": 2 }`（第二次 ×1.5 是引擎的規則） |
| 3980 | 搶街上的耳語與地下轉播站時防守 −1 | 能：`{ "def_minus": { "cells": ["whisper", "relay"], "amount": 1 } }` |
| 4003 | 你搶走它一格之後，追擊只花 1 點 | 不能（花費不帶條件）；近似：`{ "cost": { "chase": 1 } }` 加行動表 `chase` 的 `when: "you_took >= 1"` |
| 4025 | 第三次發稿起聲量 +3 | 不能 |
| 4048 | 下架的牌不洗回牌庫 | 不能 |
| 4070 | 風向偏你時，否認推 2 | 不能（否認的量是 `pr_action` 的 `amount`，不分對手）；近似：行動表 `deny` 加 `when: "wind > 0"` |
| 4094 | 它佔著帶子街時，否認推 2 | 不能；近似同上 `when: "foe_tape == 1"` |
| 4115 | 找上門之前一定先收買；拒絕之後發稿 +3 | 前半能：找上門的 `when` 加 `bribe_refused >= 1`；後半不能 |
| 4137 | 落後時發稿 +3 | 不能；近似：行動表 `release` 的 `when: "score_gap < 0"` 排前面（多發） |
| 4157 | 你道歉之後不再找上門、不再搶你的格子 | 前半能：找上門的 `when` 加 `you_apology == 0`（只看那一回合）；後半不能 |
| 4178 | 搶街上的耳語不必相鄰 | 不能 |
| 4199 | 它佔著地下轉播站時發稿 +3 | 不能；近似：`release` 的 `when: "foe_relay == 1"` 排前面 |
| 4220 | 格子被搶走時下一回合多 1 點 | 不能 |
| 4241 | 第二回合多佔一格、不花點 | 不能；近似：行動表 `chase` 的 `when: "round == 2"`（要花點） |
| 4262 | 否認推 2，從不反爆料、不下架 | 後半能：行動表不寫 `counter`、`takedown`；前半不能 |
| 4283 | 搶沒人的格子防守 −1 | 不能（`def_minus` 要列格子，不分有沒有人） |
| 4303 | 發稿擲 d20 | 不能 |
| 4325 | 每佔一格，發稿聲量多 1 | 不能 |
| 4346 | 你的降流與轉移焦點只扣它 1 | 不能 |
| 4367 | 它佔著牆報時，每回合風向往它 1 | 不能；近似：行動表 `deny` 的 `when: "foe_wall == 1"` |
| 4389 | 你的假素材被拆穿時風向多推 1 | 不能 |
| 4415 | 它佔著萬華鏡時，發稿也推風向 | 不能；近似：`deny` 的 `when: "foe_kaleido == 1"` |
| 4439 | 它的格子與相鄰的格子，你搶時防守 +1 | 不能 |
| 4466 | 推薦位：第一回合一定搶萬華鏡 | 能：`first_capture: { "cell": "kaleido", "any_adjacent": true }`，不寫 `signature` |

能寫：9 個（含 2 個不用 `signature` 的）；部分能寫：3 個；不能：18 個。不能的由文件代理改寫成現有效果或行動表的近似（上表「近似」一欄是建議）。

## 完成筆記

（做完補）
