# IMP-47：任務轉換器讀新的 QUESTS 寫法（DOC-Q2 的 R1～R14）

- 做的人：cpp-data
- 規格出處：docs/content/QUESTS.md（結局、戰鬥點、開頭與條件各節）、docs/systems/DATA.md 14.3～14.6、dev/work/DOC-Q2.md（R1～R14）、DOC-Q3.md（第 5 節、總指揮審定）、DOC-Q4.md（Q1）、M7-small-15.md、M7-small-17.md（dev/adr/0070、0071）、IMP-46.md 問題 5。
- 照規格原樣轉寫，沒有改數值；近似的都記 `approx`（不擋、暫定），引擎沒有的記不擋的 `engine-gap`。
- QUESTS.md 還在被 DOC-Q3／Q4／Q5 改，下面的數字是最後一次重跑（build_all）的。

## 結果

- build_all.py 成功；進包的任務線 147 條（BOND 66＋QUESTS 81），原本 66 條。
- QUESTS 122 條線：81 條進包、41 條 hold。QUESTS 的 719 個任務點裡，進包的線共 550 點。
- check-pack：0 錯誤。real-pack-smoke：通過。`tools/docs/check.py`：0 問題。
- tools/import 單元測試 713 個全綠（含 test_imp47 的 31 個）。

## 剩下的 hold（41 條，依原因）

| 原因 | 條數 | 誰的事 |
|---|---|---|
| rg 線還沒改成新寫法（開頭的條件、子條列式或冒號式任務點、地點、選項讀不出） | 37 | DOC-Q5 |
| cp_cheng：「拆體客 ×2」是勢力名，不是一種敵人（strippers 有四種） | 1 | ENEMY_ROSTER／QUESTS |
| cp_mugi：「氣球熊」「小一號的玩偶」是具名敵人，沒寫 `base` | 1 | ENEMY_ROSTER／QUESTS |
| cp_shiori：獨特零件「小鳥的鏡頭」「小鳥」不在 ITEMS | 1 | ITEMS |
| oth_return：條件用到計數器 `oth_return_failed`，沒有宣告 | 1 | COUNTERS／QUESTS |

## 做了什麼（出處｜讀法）

1. **R1 結局**（QUESTS「**結局**」條列；DOC-Q2 R1）：`結局「名」：…` 讀成 `endings[]`；結局 id＝結局旗標去線前綴；設了那個旗標的選項或任務點寫 `complete: <id>`。沒有結局欄的線，最後一點 success 寫 `complete: true`（暫定，記 approx）。旗標只在副本內文才立的結局照寫、沒有任務點接得到（暫定）。
2. **R2 戰鬥、網戰**（`lib/q_node.py`）：`戰鬥：名 ×n` → `foes`；敵人 id 順序：反引號 `en_`、制式敵人全名、同線「具名敵人」的 `base`（暫定）、通用家族名（「白蕾絲」＝無勢力且名字「白蕾絲・…」的敵人，有位階才用位階挑，剛好一位才用；暫定）、「數值照 X」（暫定）。`戰敗：`類`` → 同類戰敗事件（敵人勢力對得上的第一筆，否則該類第一筆）；「X 的預設」→ X 勢力的第一筆；「自訂」不寫 `defeat`、原文放 text；`等級：II` → `grade: 2`。「對手照上表」（依前公司 12 組）暫定近似成 story。
3. **R3 npc 開頭**（DOC-Q3 Q1 選 A）：讀開頭括號裡的名字（逗號或「在」之前），標題是組織名也可以；間隔號 `・`／`·` 兩種都認。人不在 NPCS 但有場所（fc_eden 的回收員）：暫定改成街區開頭。
4. **R7 site／area**：照 SITES 的要地與層；沒有的近似成最近的街區（暫定）。`at：同上` 讀得到。
5. **R8 block／board 開頭**：街區與設施讀「在哪」；括號沒寫時讀「開頭的說明」第一段（暫定）；board 的 `start.text` 讀「牆報：…」或說明裡的「…」。
6. **R6** 「X在隊上時：效果」→ `extra: [{ requires: { allies: [X] }, … }]`（點或選項上）。
7. **R9 委託副本、輿論戰**：近似成 story，本文放 `text`，success／fail 照常讀；記 approx＋engine-gap（沒有委託內容，Q-G）。注意：本文裡「結果：」列的效果不會發。
8. **R10**：「親密度歸零」、讀不出的效果、「被發現時才…」、「進名冊候選」→ 留成敘述＋不擋的 engine-gap。「隊友忠誠 ±N」→ `loyalty`（人暫定為這條線的夥伴）。另外讀：`計數器 `id` ±N`、`公信力 ±N`、「X欠你一個大／中／小人情」→ `owed_to_pc`。括號裡寫「只寫在正文／沒有讀者」的是說明，不當效果（修了 fc_nectar 把「培養時間 −1 週」讀成 time −1 小時）。
9. **R11**：「派工 DC n」暫定用交涉（charm），DC 照原文。
10. **R12／R13 條件**：「人氣 N 以上」→ `popularity { key: $pc, min }`；「城市大事「X」正在發生」→ `flag { key: city_event:<id> }`（緋夜祭 scarlet_night、櫻祭與戰姬大公演 sakura_fest、夏祭 summer_fest、串珠夜 bead_night、停戰紀念日 armistice，出處 EVENTS_CITY）；「淹水」→ `district_state { state: flood }`（EVENTS_CITY ev_st_under_flood 的寫法，暫定）；`at_home` 這種無參數條件種類寫反引號是條件不是旗標；`any [ flag A, flag B ]`；旗標在前的「或」群組。
11. **M7-small-15／17**：`$pc.corp`、`$pc.fixer_npc` 原樣轉；散文只認「前公司」（好感、敵對值）與「第一個中間人」（親密度）。
12. **later**（DOC-Q4 Q1）：`later { npc, after_hours, flags, requires }` → 結果的 `later`（flags 陣列轉成 `{旗標: true}`）。cp_yuzu 用到。
13. **IMP-46 問題 5**：DEFEAT_EVENTS `df_police_cell` 第一段每一支都立 `df:detained`（masc 的 `fine` 整格換掉，也寫回去）；BOND_QUESTS `ex_kajiwara` 開頭改成 `any [ flag fc_police_end_dirty, flag df:detained ]`，備註同步改。
14. **轉出後的整理**（引擎核對會擋的）：`fight` 效果、指到不存在事件的 `event_seed`（org_pleasure 的 `ev_q_org_pleasure_editor` EVENTS 沒有）、沒寫 `pilot` 的 `mech_grant`（pth_pilot）不寫並記 engine-gap；check 點只寫了 fail 時補空的 success。rg 線的 `start.rogue` 讀標籤的第一個 `rogue:名` 對 rogue_ai 的名字。
15. ITEMS 任務物品表最後補「B2 的培養紀錄」`it_quest_b2_culture_log`（最小條目，fc_nectar 用）。DATA 14.4 加了「IMP-47 新增的讀法」。
16. 測試：新增 `tools/import/tests/test_imp47.py`；test_world 的 npc 數與骨架數更新（NPCS 補人）；test_imp46 的 ex_kajiwara 期望改成新寫法；lore/prose.json 的 `NPCS:行號` 對回新行號（lore_build 成功）。NPCS.md 還在動，行號還會跑掉，要再對時用 git 舊版本與 difflib 對（`lore_reref.py` 的舊清單不夠用）。

## 文件的問題（給 DOC-Q3／Q4／Q5 或文件的主人）

- org_sakura 結局寫「千早親密度 +5」：NPCS 的名字是白鷺千早。轉換器現在接受「名字剛好以它結尾的人剛好一位」（暫定），建議文件寫全名。
- pth_pilot：`mech_grant { frame }` 沒有 `pilot`（引擎要）。
- org_pleasure：事件 `ev_q_org_pleasure_editor` 不存在。
- oth_return：計數器 `oth_return_failed` 沒有宣告。
- cp_shiori：「小鳥的鏡頭」「小鳥」不在 ITEMS。cp_mugi：氣球熊、小一號的玩偶沒寫 `base`。cp_cheng：「拆體客」。
- fc_nectar 的 `board`、fc_blackspring 的 `block` 開頭沒寫地點，轉換器改讀「開頭的說明」；文件最好寫進開頭。
- org_week1 的「白蕾絲、粉蕾絲」：轉換器用 `en_lace_white_lamp`、`en_lace_pink_maid`（雜兵），文件最好寫 id。

## 要總指揮決定的

1. **具名敵人**。背景：具名敵人還沒轉成 enemy 內容，現在用 `base` 代替。選項：A 照現在；B 把 ENEMY_ROSTER 的具名敵人轉成 enemy 內容再換 id。建議 B（另開單）。
2. **委託副本與輿論戰近似成 story**。背景：沒有任務層的讀法，也沒有對應的委託內容（Q-G）；本文留在 text，「結果：」的效果不發。選項：A 照現在；B 做 Q-G，用 `start_commission` 開現有的委託類型；C 為每個副本寫成獨立內容。建議 B。
3. **「親密度歸零」、「隊友忠誠」**。背景：歸零用 −100 會超過夾值也不是同一件事；忠誠暫定指這條線的夥伴。建議歸零先留敘述，忠誠請文件寫出是誰。
4. **派工檢定用交涉**。背景：原文「派出去的人擲那件事的基本功」引擎沒有。選項：交涉（現況）、街頭直覺、新增檢定種類。建議維持交涉到引擎有派工檢定。
5. **人氣條件的 key 用 `$pc`**，與效果 `popularity { key: $pc }` 一致；請引擎確認條件也收 `$pc`。
6. **城市大事字典與「淹水」**：5 個大事 id 取自 EVENTS_CITY；淹水近似成區域狀態。建議保留。
7. **org_corp 3a「對手照上表」**：12 組敵人依前公司。選項：A 近似成 story（現況）；B 寫 12 個 combat 點各帶 `origin { corp }` 條件。建議 B（DOC 先把表寫成 12 點）。
8. **結局旗標只在副本內文立的結局**（pth_idol 的 `_half` 等）：現在照寫但走不到。要等 Q-G 或文件把旗標寫到任務點上。

## 總指揮審定（2026-12-06）

- 收下。總包裡的任務線從 66 條變成 147 條；QUESTS 有 81/122 條進包，剩下 41 條 hold（rg 37 條等 DOC-Q5，另外 4 條是文件問題）。lore_build 恢復正常，tools/import 測試全綠。
- Q1 選 B：把 ENEMY_ROSTER 的具名敵人轉成 enemy，再換 id，開 IMP-50。
- Q2 選 B：做 Q-G，委託副本改用 start_commission 開既有的委託類型，輿論戰和直播目標拆成獨立內容，開 IMP-49。
- Q3：「親密度歸零」維持寫成敘述；「隊友忠誠」要在文件寫明是誰，交 DOC-Q6。
- Q4：派工檢定先用交涉。
- Q5：人氣條件是否收 `$pc`，由 IMP-49 順手確認，收不了就改。
- Q6：保留。
- Q7：org_corp 3a 改寫成 12 個帶 `origin { corp }` 條件的戰鬥點，交 DOC-Q6。
- Q8：靠 Q-G（IMP-49）把旗標放到任務點上。
- 文件問題全部交 DOC-Q6，等 DOC-Q5 交回後開，因為兩張都改 QUESTS.md：
  - org_sakura 的「千早」
  - pth_pilot 的 pilot
  - org_pleasure 的編輯事件
  - oth_return 的計數器
  - cp_shiori 的物品
  - cp_mugi 的具名敵人
  - cp_cheng 的「拆體客」
  - fc_nectar 和 fc_blackspring 的地點
  - org_week1 的敵人 id
