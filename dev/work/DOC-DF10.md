# DOC-DF10：具名敵人「自訂」戰敗的戰敗事件

日期：2026-12-06｜來源：IMP-50 問題 3、總指揮審定 Q3。

## 1. 做了什麼

- docs/content/DEFEAT_EVENTS.md 最後新增一節「戰敗事件：具名敵人的自訂（DOC-DF10）」，4 筆戰敗事件。每筆只有 `default` 一個版本、一段、一個選項，沒有檢定、沒有成人場景、沒有登場角色，內文都是暫定。`factions` 一律空陣列，所以勢力預設與種類挑選不會挑到它們，只有具名敵人的 `defeat` 指到時才走。
- docs/content/ENEMY_ROSTER.md 第七節 7 位的「戰敗事件」欄改成事件 id（後面括號留原本的描述）；tools/import/named_enemies.py 讀這一欄（`parse_defeat`，開頭的反引號 id），所以不改程式。QUESTS.md 沒動。

## 2. 逐筆

| 敵人 | 戰敗事件 id | 依據 | 是否暫定 |
|---|---|---|---|
| 柊（家政課第二席）`en_nm_pth_gunner_2` | `df_duel_hiiragi`（新，kind `duel`） | QUESTS 槍手線 7a「戰敗（自訂）：她收刀，不帶你走，留下一張寫著日期的名片；設 `pth_gunner_duel_lost`，之後可以再來一次（原文：一週後）」；ENEMY_ROSTER「自訂：收刀、留名片」 | 文字暫定；「一週後才能再打」沒有擋（設計書只寫可以再來） |
| 赤鳶 `en_nm_legend_akatobi` | `df_legend_akatobi`（新，kind `legend`） | ENEMY_ROSTER 傳奇人物表「自訂：醒在燈塔下的泥灘，武器放在旁邊」（只有這一句） | 暫定：文字、`fails_commission: false`、沒寫移動 |
| 第五席「椿」`en_nm_fc_hizakura_1` | `df_exam_guestroom`（新，kind `exam`） | QUESTS 玻璃岸線 第 3 點「輸了醒在別墅的客房，可以隔天再試，不算失敗」；ENEMY_ROSTER「考核（醒在客房）」 | 文字暫定 |
| 師姐蘇凝 `en_nm_fc_kunlun_1` | `df_exam_lounge`（新，與玖月共用） | QUESTS 崑崙線 3a「輸了可以下週再來」；ENEMY_ROSTER「考核（醒在休息室）」 | 暫定：與玖月共用，不寫是哪一家的休息室、不寫哪天再來 |
| 金章女僕玖月 `en_nm_fc_maids_1` | `df_exam_lounge`（同上） | QUESTS 女僕公會線 2a「戰敗：醒在白手套的休息室（不算失敗）」；ENEMY_ROSTER「考核（醒在休息室）」 | 同上 |
| 展示機「織姬」`en_nm_fc_orihime_1` | `df_arrest_orihime`（既有，未新增） | ENEMY_ROSTER「織女的預設」；QUESTS 約定「X 的預設＝X 勢力的第一筆戰敗事件」，織女只有這一筆 | 否（沿用既有事件） |
| 回收機娘「奏」`en_nm_oth_peach7_1` | `df_arrest_orihime`（同上） | QUESTS 蒲公英線 2a「戰敗：織女的預設」 | 否 |

## 3. 驗收

- `python3 tools/import/build_all.py`：成功（rc 0，lore_build 這次也過）；defeat_event 65 → 69（新增 4 筆：`df_duel_hiiragi`、`df_exam_guestroom`、`df_exam_lounge`、`df_legend_akatobi`）；enemy 仍是 325。`df_duel_hiiragi` 第一次因 fails_commission 欄位帶括號說明被轉換器擋掉，已改成純 `false`。
- 7 位 enemy 的 `defeat` 都有值（見第 2 節的 id）。
- `cd engine && npm run check-pack -- packs/base/pack.json`：errorCount 0。
- `python3 tools/docs/check.py`：0 個問題。

## 4. 問題（要總指揮決定）

1. 織姬與奏我沒有新增事件，指到既有的 `df_arrest_orihime`（織女的預設）。IMP-50 說「織女的預設」沒有對應事件，但織女只有這一筆，QUESTS 的約定也是這樣讀。選項：A（現在）沿用；B 另寫一筆機娘專用的。建議 A。
2. 蘇凝（崑崙）與玖月（白手套）共用 `df_exam_lounge`，文字不寫是哪一家的休息室。設計書兩邊的寫法不同（一個下週再來、一個沒寫）。建議維持，要分開再拆。
3. 柊的「一週後」：事件只設 `pth_gunner_duel_lost`，一週內不能再打沒有擋，QUESTS 的 7a 沒有寫成條件，屬 FIX-Q7 的範圍。
4. QUESTS 的戰鬥點仍寫「戰敗：自訂」「不走戰敗事件」（椿），任務點本身沒有 `defeat`，要不要指到這幾筆交 FIX-Q7；現在只有 enemy 帶 defeat。
5. 赤鳶：設計書只有一句，沒寫是否算失敗、有沒有移動到彈坑灣的街區。目前都沒寫。

## 總指揮審定（2026-12-06）

- 收下。新增 4 筆戰敗事件，7 位具名敵人都帶到 defeat，defeat_event 增加到 69 筆。
- Q1、Q2、Q5：照建議，維持現狀，列為近似。
- Q3：「一週後才能再打」照收束，用旗標 `pth_gunner_duel_lost` 加任務點的條件來擋，交 FIX-Q7 看 QUESTS 那一點能不能寫成 `not flag` 再加時間；寫不出來就算近似。
- Q4：任務點的「戰敗：自訂」改成指到新事件，交 FIX-Q7。
- test_imp50 柊的那條期望值，總指揮已改成 `df_duel_hiiragi`。
