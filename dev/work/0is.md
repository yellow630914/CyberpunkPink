# 0is：任務的成人場景接上

- 交給：cpp-architect（總指揮派工，本單自己做完）
- 目標：正式包 58 個任務點只留在 `design_note` 的成人場景，轉成任務點或選項的 `adult_scene`；場景要的臨時對象（`$a`～`$d`）在場景開始時放一個生成的人，場景結束就丟。
- 規格出處：使用者 2026-12-16「不用隨時生成成人場景，直接塞一個臨時 NPC 進去就好」（`$a`／`$b` 在場景開始時放一個臨時 NPC；性別照設計書寫的對象與內容篩選；只為這一場存在，不進名冊、不留關係）；DATA 14.4（`adult_scene`、0br 的請固定 NPC 到場）、14.12；第 4 節（`circles`、`when`）；LEWD_SYSTEM 第 9 節（對象篩選）。設計：[dev/adr/0119](../adr/0119-任務成人場景的臨時對象-cast生成-場景結束就丟.md)。
- 重建：`python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py`；quest 188 條全部進包（暫不進包 0），lore_entry 328，63 種 5529 筆。除了 quest 種類，其他種類一筆都沒變。

## 一、原因：58 個為什麼沒轉

基準（開發分支 7ea5566e 的 `engine/packs/base/pack.json`）有 58 個任務點的 `design_note` 寫著 `adult_scene`。轉換器（`tools/import/quests.py`）原本只認一種寫法：選項或結果裡**有反引號**的 `` `adult_scene`： ``。

| 原因 | 點數 | 例 |
|---|---|---|
| ① 簡寫沒有反引號：`adult_scene：always／ai／mutual／none／none／[[$pc, 噓]]`（LURE 事件的寫法，選項上） | 29 點、35 個選項 | rg_mommy 4、rg_hush 5、ntr_ray 4a、fc_nectar 2、fc_chrome 2 |
| ② 任務點本文自己一行的場景（不在選項上），原本整行當敘述 | 22 點 | cp_shiori 5、rg_majesty 4a、rg_curio／awoo／unfinished／either／unit07／hiss／next／headmaid／encore／paladin／purify／atelier／queen 3a、rg_july 2a、rg_xian 2b、rg_absolve 2a、rg_outlaw 2c／2e、rg_firstsight／justice 3b |
| ③ 「`adult_scene` 同上，`start_position`=面對面」（沿用前一個選項） | 1 點 | bq_mashiro_2 |
| ④ 設計書只用文字提到場景、沒寫規格 | 2 點 | pth_performer 1（戴晶片上班）、3b（留下接待） |
| ⑤ 例外（不該轉） | 4 點 | 見下 |

①② 之中還有**名字**對不上的：英文短名（`ray`、`nana`、`kuga`、`mashiro`、`shiori`、`theo`）、流竄 AI 的自稱（借過一下、這杯我請、好多手…）、還有寫不成 circles 的人（「那位夥伴」「第三個人」「澪的歌迷 ×4」、`大家` 重複三次）。生成的對象（`$a`、`$b`）任務原本沒有來源。

例外 4 點（轉出來不帶 `adult_scene`，有測試釘住）：

| 任務點 | 理由 |
|---|---|
| ntr_club 3 | 設計寫明主角不在場的兩個走法不寫 `adult_scene`（她上樓之後用 `later` 交代） |
| rg_ako 2 | 委託副本：場景是委託內容 `rg_ako_c_standin` 的目標（`goal.kind: scene`） |
| rg_lounge 2 | 委託副本：場景是 `rg_lounge_c_guest` 的目標 |
| fc_eden 2 | 委託副本：場景是 `fc_eden_c_member` 的目標 |

結果：**54 點、60 處**帶 `adult_scene`（22 點是任務點自己帶，32 點是選項帶，其中 6 點兩個選項各一場）。完整清單在 `engine/tests/data/0is-quest-scenes.test.ts` 的 `CONNECTED`。

## 二、做法

### 轉換器（`tools/import/quests.py`）

- `_scene_span`：有沒有反引號都認；簡寫到 circles 的 `]]`、`{…}` 寫法到 `}` 為止；緊接的「（登場：…）」一起拿走，別的括號留在敘述。
- `_node_scene`：任務點本文自己一行的場景讀成任務點的 `adult_scene`（一點最多一個，第二個記 doc-vs-engine）；那一行只剩括號（rg_majesty 4a「（主動權從主角開始）」）時放進任務點的 `design_note`，不接進玩家文字。
- 「`adult_scene` 同上」：沿用同一點前一個帶場景的選項，`start_position` 照寫的換。
- 名字（`_scene_npc`）：本線的人名 → 這條線的短名 → `npc_<名>` → 新字典 `tools/import/dict/quest_scene_names.json`（`theo` → `npc_theo_mensah`）→ 流竄 AI 的名字（`rogue_ai` 的 `ai_<p>` → `npc_<p>`）。
- 登場（`_scene_read`）：「（登場：$a 女性）」「（登場：$a、$b 性別照篩選）」「（登場：$a 生成的主管）」照事件的 `parse_cast` 讀，`gen` 收得下的（性別、職業、財富、年齡）轉成同一處的 `cast`；固定的人（`$a 回聲`）直接換進 circles。用了 `$a`～`$d` 沒寫登場的轉成不限條件的 `cast`，記 approx（不擋）。
- `_join_around`：標記拿走之後前後的字接起來；「失敗：」這種分支標籤的冒號留著（不然失敗支併進成功；vl_ezekiel／vl_moretti 曾因此退步，已修）；「（工單 NNN 設計備註：…）」自成一句（不黏在效果後面被丟掉）。
- **對帳**（`_scene_lost`）：設計書一點寫了幾個場景規格，轉出來就要有幾處帶 `adult_scene`；少了記 `scene-lost`（hold，整條線進 `quest.partial.json`）。委託與輿論戰的任務點記 approx（不擋）。「原文照錄」那種重述選項場景的行不另算。

### 設計書（`docs/content/QUESTS.md`）

- 「任務線的共用寫法」加一條「成人場景的寫法」（登場、說明另寫設計備註、對帳）。
- 補登場與說明（說明一律寫成「（工單 0is 設計備註：…）」，由 player_text 搬進 `design_note`）：pth_performer 1（新增場景，`amnesia: true`，`$a` 那一晚的客人）、3b（新增場景與選項標籤 `tendency:人偶`，`$a 生成的主管`）、fc_nectar 2（`$a TS`）、fc_nightingale 2a（`$a 女性`）、fc_blackspring 2b（`$b 女性`）、fc_chrome 2 兩個選項（`$a、$b 女性`）、fc_whisper 3（`$a 女性`；敘述裡的「並和你進行一場成人場景（對象：女性）；關掉時是一場儀式」改成設計備註）、rg_everyone 6（四位歌迷 `$a`～`$d`）。
- 寫不成 circles 的改寫：rg_excuse 4（原本兩圈，那位夥伴要看隊伍，暫定只留主角這一圈）、rg_everyone 6（`大家` 只寫一次，三個化身由敘述交代）、rg_awoo 3a（原本 `[[小鈴, 嗷], [$pc]]` 主角一人一圈開不了，改一圈三人）。
- rg_treat 4「施壓」的敘述「原文「交涉 DC 16（或威嚇 DC 16）」，拆成兩個選項」改成設計備註（敘述現在給玩家看，見第四節 9）。

### 引擎（ADR 0119）

- 任務點與選項多一個選填的 `cast`（和同一處的 `adult_scene` 配對）：`[{ role: 'a'～'d', gen?: { gender?, occupation?, wealth_min?, age? } }]`。schema `engine/data/schemas/quest.json` 加 `$defs.sceneCast`；載入檢查 `features/quest/check.ts` 的 `sceneCastProblems`。
- 開場（`features/quest/roles.ts` 的 `sceneSetupOf`）：cast 每一位依序問 `director.cast`（`spec.gen` 帶沒被關掉的性別與 `scene_only: true`），換掉 `$a`～`$d`，推進一次 uid；生不出來回 null（這一場不開，結果照給，報告備註「這一場的對象生不出來，成人場景沒有開」）。`run.ts` 的 `openableScene` 先用 `sceneCastOpen` 判斷（全被篩選關掉的不算開得了，`when: always` 的檢定失敗照舊 retry）；`targetIds` 跳過 `$` 代號；`cast.ts` 的 `questCast` 讀開出去的場景設定補上臨時對象（寫正文的登場角色）。
- npcs：`castGen` 照 `spec.scene_only` 標 `ext.scene_temp`（`model.ts` 的 `SCENE_TEMP`，也帶 `event_temp`）；`npcs.sweep` 對 `scene_temp` 不看條目一律丟（角色、生成資料、關係條目），不升格；認識（`cannotMeet`）與互動（`interactBlock`）回「X只在這一場，不會留在你的名單上。」。
- 文件：DATA 14.4（`cast` 一列、`choice` 的選項鍵、轉換器的成人場景寫法、retry 的例外）、14.12（cast／代號的錯誤一列）。

改到的檔：

- 轉換器：`tools/import/quests.py`、`tools/import/dict/quest_scene_names.json`（新）、`tools/import/README.md`
- 設計書：`docs/content/QUESTS.md`、`docs/systems/DATA.md`
- 引擎：`engine/src/features/quest/{roles,run,cast,check}.ts`、`engine/src/features/npcs/{model,index,interact}.ts`、`engine/data/schemas/quest.json`、`engine/packs/base/pack.json`（重建）
- 測試：新 `engine/tests/features/0is-quest-scene-temp.test.ts`、`engine/tests/data/0is-quest-scenes.test.ts`、`tools/import/tests/test_0is.py`；改 `engine/tests/features/0br-quest-scene-target.test.ts`（`allScenes` 帶 cast、`sceneSetupOf` 可空）、`engine/tests/features/0bs-quest-option-fail.test.ts`（always 的場景盤點 12 → 67；多出 fc_hizakura 5 受 Q3 影響，rg_treat 4 兩個、rg_lock 4 寫了 fail）
- ADR：`dev/adr/0119-任務成人場景的臨時對象-cast生成-場景結束就丟.md`

## 三、新不變式（3367～3375）

| 編號 | 內容 | 單 | 測試 |
|---|---|---|---|
| 3367 | 正式包：54 個任務點、60 處帶 `adult_scene`（任務點與選項照表）；例外 4 個（ntr_club 3、rg_ako 2、rg_lounge 2、fc_eden 2）不帶；除了例外，沒有任務點的 `design_note` 或玩家文字還留著場景規格 | 0is | engine/tests/data/0is-quest-scenes.test.ts |
| 3368 | 轉換器對帳：設計書一點寫了幾個場景規格（有沒有反引號、簡寫、物件寫法、同上），轉出來的任務點與選項就要有幾處帶 `adult_scene`；少了記 `scene-lost` 並 hold；委託與輿論戰的任務點記 approx；重建後 `scene-lost` 0 條、暫不進包 0 條 | 0is | tools/import/tests/test_0is.py |
| 3369 | `adult_scene` 的 `circles`、`with` 的代號只收 `$pc` 與 `$a`～`$d`；用了 `$a`～`$d` 的同一處要寫 `cast` 的那一位；`cast` 只跟同一處的 `adult_scene`、1～4 位、`role` 是 a～d 不重複且場景用得到、只有 `role`／`gen`；`gen` 只收 `gender`、`occupation`、`wealth_min`（0～5）、`age`（18～75 或區間）；違反是載入錯誤 | 0is | engine/tests/features/0is-quest-scene-temp.test.ts（一） |
| 3370 | 任務場景開場時，`cast` 每一位依序經 `director.cast` 生成一位新角色：照寫的性別（沒寫的避開被關掉的）、成年、名字不重複、帶 `scene_temp` 與 `event_temp`；`$a`～`$d` 換成他們的 id；uid 推進一次；傳進來的設定不改 | 0is | engine/tests/features/0is-quest-scene-temp.test.ts（二） |
| 3371 | `cast` 寫的性別全被對象篩選關掉（沒寫性別的照五種算）時，這一場不開、不生人，結果與旗標照給，不走 retry（選項本來就不是檢定失敗）；`when: always` 的檢定失敗在這時照舊走 retry | 0is | engine/tests/features/0is-quest-scene-temp.test.ts（二、三） |
| 3372 | 這一場的臨時對象不能認識（`meetNpc`、效果 `meet`）、不能另外互動，原因「X只在這一場，不會留在你的名單上。」 | 0is | engine/tests/features/0is-quest-scene-temp.test.ts（三） |
| 3373 | 場景結束（`activity.end` 的 scene）時 `npcs.sweep` 把這一場的臨時對象一律丟掉：角色、生成資料、關係條目都不留，即使有關係條目也不升格、不進名冊 | 0is | engine/tests/features/0is-quest-scene-temp.test.ts（三） |
| 3374 | 寫正文的登場角色（`questCast`）含這一步開出去的任務場景裡生成的臨時對象 | 0is | engine/tests/features/0is-quest-scene-temp.test.ts（三） |
| 3375 | 正式包每一處 `$a`～`$d` 都有同一處的 `cast`，`cast` 照設計書的登場（13 處，照表）；整包 strict 載入，任務的載入檢查 0 個錯誤，`questWarnings` 沒有這些線的「全關掉之後，結局走不到」 | 0is | engine/tests/data/0is-quest-scenes.test.ts |

## 四、待決定（要使用者或總指揮看）

1. **fc_whisper 3 的對象是不是回聲**：敘述寫「回聲吻你，並和你進行一場成人場景（對象：女性）」，circles 寫 `$a`。照使用者的話做成女性的臨時對象。若是回聲本人，把登場改成「（登場：$a 回聲）」或 circles 直接寫回聲，一個字的改法。
2. **fc_chrome 2 的「她們」**：做成兩位女性的臨時對象；如果應該含葛蕾塔（npc_greta），改 circles。
3. **fc_nectar 2 的主治醫師**：設計寫對象 TS，做成 TS 的臨時對象；伊蓮娜・莫雷蒂是女性，不是她。
4. **fc_hizakura 5「誘惑他」**：對象應該是被試的人（橘靜、久我課長、緋櫻正嗣其中一位；旗標 `fc_hizakura_tested:<人>`），現在是不限條件的臨時對象。這個選項帶檢定（誘惑 DC 19）、`when: always`、沒寫 `fail`：照 0bs，檢定失敗也開場景。
5. **fc_nightingale 2a 的蕾絲**是網內的 ICE 程式，現在用一位女性的臨時 NPC 代表。
6. **沒寫性別的臨時對象**（照篩選，不限）：fc_eden 2a、fc_banquet 2 兩個選項、fc_hizakura 5、pth_performer 1、rg_everyone 6。要固定性別就在設計書的登場補。
7. **改寫成近似的三處**：rg_excuse 4（只留主角和借過一下這一圈）、rg_everyone 6（大家一位＋四位歌迷）、rg_awoo 3a（一圈三人）。
8. **pth_performer**：1 補 `amnesia: true`（人偶晶片的失憶，同半夢的晶片班）；3b 補選項標籤 `tendency:人偶`、`gate: fixed`、`nature: work`、`role: worker`，都是暫定。標籤欄那一行（「③ 的接待選項帶 `adult_scene`…」，轉換器讀不出、記 dict-miss）沒改：改成標籤會讓整條線帶標籤，0gu 要整條線不帶。
9. **新接上的選項敘述現在給玩家看**：這 29 個選項的「敘述：」原本和場景寫在同一句，整句被 player_text 搬進 `design_note`；場景標記拿走之後照 IMP-44 的規則進玩家文字（ntr 三條線、bq_mashiro_2、rg_mommy 這些是好的敘事；也修好 0h5 第二節第 5 點夜鶯 2a 兩邊文字不對稱）。0gu、0in-c 的設計字檢查都過，但有幾句讀起來還是設計說明：fc_nectar 2「沉溺不低於下限」、fc_chrome 2「關掉相關細項時，分享只是一場同步，沉溺與好感照給」、rg_hands 4「另擲 10%：malware 妖精的吻…」、rg_lock 4（落在失敗支）「「禁慾」是深時 DC −3；失敗照「什麼都不說」走」、rg_onemore 5「照第十四行…」、rg_roam 4「由事件導演補一則近況」、rg_onair 5「主角所在的區」、rg_treat 4「失敗仍算完成」。要清就另開單逐條把這些改成設計備註；不清也不擋。
10. **rg_lock 4**：規格是 `when: always`，敘述寫「成功時和鎖匠做愛」。照規格做（檢定失敗也開）；照敘述的話改 `success`。
11. **場景被性質篩選擋下時**（例：fc_banquet 2「對不知情的客人下手」是 `forced`，關掉 `pc_unwilling` 時場景自己不開）：臨時對象已經生了，留到下一次事件或場景結束的 sweep 才清（不進名冊，只是這段時間狀態裡多一個人）。任務的 `openableScene` 不看性質篩選是舊的。
12. **不刪的**：臨時對象的親密度量表條目（不變式 94／95：量表只經 `meter` 變更改，事件的臨時角色也一樣留著）；主角的性經歷照常記這一場（對象名字與外觀是那一刻的快照）。
13. ADR 編號 0119 若已被別的 session 用掉，請改號（DATA 14.4 的連結要一起改）。

## 五、驗證

- engine `npx tsc --noEmit` 過；ui `npx vue-tsc --noEmit`（8192）過。
- vitest 31 檔（0is 兩檔、0br、0bs、0bt、0bu、0by、0cb、0ch、0e2、0g2、0g4、0gi、0gu、0ia、0in-c、M6-fix-quest-people、M6-quest-check.whitebox、M6-quest-run、M6-quest-start、M6-quest、M6-quest.whitebox、M7-small-12、M2-event-run、M7-small-5、M2-npcs、M7-small-6、M7-chains-a-cast、0h-content-fixes、0h5、invariants-doc）：698 過、1 紅。紅的是 0cb「沒有 text 是空的任務點」：`cp_shiori/3b` 沒有 text，基準的包就一樣（不是本單造成）。
- `python3 -I -m unittest discover -s tools/import/tests`：1302 個全過（含 test_0is 22 個）。
- `python3 tools/docs/check.py`：0 個問題。
