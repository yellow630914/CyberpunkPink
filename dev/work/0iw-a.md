# 0iw-A：久我玲的信任旗標（同行也算）、看不見的事件安排帶一句說明（event_seed.text）

> 狀態：**完成**（2026-12-16）。依據：使用者 2026-12-16 的決定（docs/log/DECISIONS.md 最後一條的 ①、③）。

- 交給：cpp-architect（總指揮派）
- 目標：① `cp_rei_trust` 立得起來（同行做完委託也算，只限 `roster_rule.trust.flags` 有列的人）；② 效果 `event_seed` 可帶選填的 `text`，失敗支用它告訴玩家「之後會發生什麼」。
- 規格出處：NPC_SYSTEM 10.3；DATA 14.7「夥伴的信任旗標」；QUESTS 久我玲「家屬欄」；EVENTS 2.4（`event_seed` 那一列）；DATA 第 4 節（feed／later 一段的 `event_seed`）；dev/work/0iq-b.md 第 4 節 1；dev/work/0iu-c.md 待決定 1。
- ADR：不另開號碼，記在原本的 ADR 後面——dev/adr/0118 第 4 節「後續：同行也算」、dev/adr/0021 第五節 director 那一條的「後續：event_seed 的選填 text」（背景、選項、決定、後果都在那裡）。
- 對 `ui/src/stores/engine.ts` 的改動：**沒有**。

## 1. 同行也算（久我玲）

做法（`engine/src/features/roster/model.ts` 的 `trustDue`）：

1. 先照 `state.party` 的順序，再照這一趟同行（`readRoster(state).tagalong`，召集時排的；`state.actors` 裡還有這個角色）的順序；略過主角；同一人只看一次。
2. 其餘照舊：`trust.flags` 有他、`story:<旗標>` 還不是 `true`、親密度 ≥ `trust.affinity` → 立旗標、結果一行「（名）開始信任你，說出了自己想要的東西。」。只看委託做完（`activity.end`，kind `commission`、outcome `done`）那一刻，不回溯。
3. 同行**不要求在名冊上**：`musterBlocks` 寫「同行：誰都可以」，街坊與職員只能同行、進不了名冊（`recruitBlock`「街坊與職員只能同行」）；要求在名冊上的話久我玲仍然立不起來。`in_tagalong` 條件與 `defeat.companions` 照舊要求在名冊上（不動）。
4. 「這一趟」＝最近一次召集排的同行（名冊的 `tagalong` 留到下一次召集；和歷練點分同行、戰敗跟著主角的讀法一致）。

資料與設計書：`engine/data/schemas/roster_rule.json`（`trust` 的說明）；NPC_SYSTEM 10.3（「隊伍裡或這一趟同行的人」、久我玲一條改定案）；DATA 14.7（「什麼時候立」、13 筆那一句、旗標盤點表的「誰寫」）；QUESTS 久我玲一節（第 2 段改「親密度 20＋同行做完一件委託」，「⚠ 待改寫」改成定案說明）；dev/invariants.md 3406、3408 改寫。

## 2. event_seed.text

做法：

- 引擎（`engine/src/features/director/seed.ts`）：`text` 選填，給玩家看的一句話；驗證：要是字串、不是空白、200 字以內（`SEED_TEXT_MAX`，同 `npc_news`、`memory`），否則驗證錯誤（整批不收）。`describe` 回 `text.trim()`（沒寫回空字串，照舊看不見），所以那一句和其他效果的結果行走同一條路：進報告的 `narration.results` 與 `outcome.summary`。
  - 沒擲中（`p`）：整筆拿掉，不寫那一句（事情不會發生）。
  - 那件本來就排著（已在 `seeded`）：寫了 `text` 的照樣留著這一筆、寫那一句（句子仍然成立）；`director.seed` 套用時本來就不重複記，`since` 不變。沒寫 `text` 的照舊整筆拿掉。
  - 仍是 `ai: false`。沒寫 `text` 的資料與存檔逐位元組不變。
- 介面：不改程式。事件視窗的結果卡在沒有 AI 正文時畫 `result.prose`（＝摘要，含那一句）；日誌的摘要列（「日誌顯示摘要」開著時）AI 開著也看得到那一句；AI 寫正文時從 `<results>` 拿到那一句。
- 參數表：`engine/data/schemas/params/effect/event_seed.json` 加 `text`（`cpp:text`、200 字），例子多一筆。
- 轉換器：設計書寫 `` `event_seed { id: <事件>, text: <一句話> }` ``，`lib/ev_lang.py` 的寬鬆物件本來就讀得到（全形標點不用引號；有半形逗號或空白時用引號）。`lib/ev_clauses.py` 新增 `_seed_problem`：多出來的鍵（沒加引號的半形逗號會切出別的鍵）、空白或超過 200 字的 `text` 記成 `field-mismatch`（hold）、不轉；`text` 去掉前後空白。
- 設計書：EVENTS 2.4 的 `event_seed` 那一列、DATA 第 4 節那一句。

### 2.1 正式包裡用 event_seed 的地方（逐筆看過）

| 位置 | 原本 | 決定 | 那一句 |
|---|---|---|---|
| `ev_q_org_pleasure_editor` 選項 1、2 的失敗（ADULT_EVENTS「代班接待那位編輯」） | 編輯沒開口，下一班再排一次；玩家當下什麼都看不到 | **補** | 這一班沒談出結果，下一班那位編輯還會再來。 |
| `ev_ad_recog_eden_scout` 選項 3 的失敗（ADULT_EVENTS「伊甸園的星探」） | 試工改成戴晶片，排「晶片在半途醒過來」 | **補** | 試工的條件被改成戴晶片；之後戴著晶片上班時，它可能會在半途醒過來。 |
| `ev_ad_venue_ruri_regular` 選項 1 的失敗（ADULT_EVENTS「琉璃宮的熟客」） | 晶片沒接上，排同一件；失敗沒有成人場景，玩家什麼都看不到 | **補** | 晶片沒有完全接上；之後戴著晶片上班時，它可能會在半途醒過來。 |
| `nt_reef_ring` 上場的失敗（EVENTS_CITY「無照擂台的邀約」） | 輸了，排「輸的人今晚怎麼過」 | **補** | 你輸了。照擂台的規矩，贏的人會來決定你今晚怎麼過。 |
| `wk_forge_s2_loser` 兩個選項的失敗、大失敗（EVENTS_CITY「輸的人也要付」） | 輸了，排「輸的人整晚歸贏的人」 | **補**（3 筆） | 你輸了。照熔爐的老規矩，輸的人今晚歸贏的人。 |
| `wa_col_stay_leave` 三個選項的失敗（LURE_EVENTS「往出口走」） | 沒走出去，排「不想走了」下一次再來 | **補**（3 筆） | 腳還是沒往出口走。下一次走進群落，這股不想走的感覺還會回來。 |
| `org_pleasure` 任務點 3c 的成功（QUESTS） | 第一次排編輯那一件 | 不補：不是失敗支，任務點敘述已寫「這一班沒談出結果，下一班……」（不變式 3450） | — |
| `ev_ad_mw_worm_onset` 選項 1（冷卻劑；`any`） | 壓下去、之後再發作一次 | 已補（使用者 2026-12-16 照建議）：「蠕蟲還在，之後還會再發作。」原判：不是失敗支；結果已有「感載 −20」。要補可以寫「蠕蟲還在，之後還會再發作。」，留給總指揮決定 | — |

句子都不寫人稱代名詞（編輯的性別照篩選生成，寫「那位編輯」）。`later` 的 `event`、NPC 日子的 `spawn` 由程式換成 `event_seed`，不帶 `text`（照舊看不見）。

## 3. 不變式（3480～3488）

1.（3480）名冊的信任旗標：委託做完時，這一趟同行（名冊的 `tagalong`、不在 `state.party`、不必在名冊上）的人列在 `roster_rule.trust.flags` 就照同一個門檻立 `story:<旗標>`（剛好 20 立、19 不立），沒列的同行者不立；同行的人委託失敗、撤退、別種活動不立，已立過不再寫，不回溯。測試：`engine/tests/features/0iq-b.test.ts`「同行：列在 trust.flags 的同行者會立」「同行的人親密度門檻相同」「同行的人：委託失敗、撤退、別種活動不立」。（3406、3408 已同步改寫。）
2.（3481）先看隊伍、再看同行；同一人同時在隊上與同行只立一次；同行名單裡的主角與已經不在 `state.actors` 的角色略過；結果行照這個順序。測試：同上「隊上與同行各立各的」。
3.（3482）實際走召集（`muster`，久我玲排同行：不是行者也排得進）與 `commission.finish`：狀態立起 `story:cp_rei_trust`，做完那一份報告的 `narration.results` 有「久我玲開始信任你，說出了自己想要的東西。」。測試：同上「實際走召集與做完委託」。
4.（3483）`event_seed.text` 的格式：寫了就要是不是空白、200 字以內的字串（剛好 200 收），否則驗證錯誤、整批不收；AI 與玩家的來源照舊不能用。測試：`engine/tests/features/0iw-a.test.ts`「格式」一組；參數表的例子 `engine/tests/data/M7-data-params.test.ts`。
5.（3484）`event_seed.text` 是這一筆成立時的白話（去前後空白）：擲中寫、沒擲中（`p`）不寫也沒有變更；那件已經排著時照樣寫、`seeded` 不重複記（`since` 不變）；沒寫 `text` 照舊沒有白話、已排著的整筆拿掉。測試：`engine/tests/features/0iw-a.test.ts`「白話」一組。
6.（3485）事件視窗：選項結果裡的 `event_seed.text` 進收尾那一份報告的 `narration.results` 與 `outcome.summary`；寫在失敗那一組的只在失敗時出現。測試：`engine/tests/features/0iw-a.test.ts`「事件視窗的結果」一組。
7.（3486）介面照現有的方式顯示：沒有 AI 正文時日誌那一則與結果卡的 `prose`（摘要）有那一句；有 AI 正文時摘要列仍有；結果卡沒有即時正文時畫 `result.prose`。測試：`ui/tests/fix/0iw-a.test.ts`。
8.（3487）轉換器：`` `event_seed { id, text }` `` 讀成 `{ kind, id, text }`（全形標點不用引號、引號裡的半形逗號與空白保留、前後空白去掉）；多出來的鍵、空白或超過 200 字的 `text` 記 `field-mismatch`（hold）不轉；選項一行裡「失敗：」那一組的反引號不被切開。測試：`tools/import/tests/test_0iw.py` `TestSeedText`。
9.（3488）正式包：第 2.1 節表上「補」的 11 筆各帶那一句（逐路徑相等），沒帶 `text` 的 `event_seed` 只剩表上「不補」的 2 筆。測試：`engine/tests/features/0iw-a.test.ts`「正式包」一組、`tools/import/tests/test_0iw.py` `TestPackSeedText`；`engine/tests/features/0hj-0hb-0hc.test.ts` 編輯事件失敗那一筆的期望同步加 `text`。

## 4. 給總指揮

1. **QUESTS「夥伴的關係線」開頭（約 2251 行）沒有改**（派工限定只碰久我玲一節與歡場代班那一處）。那一段寫「委託做完的那一刻在隊伍裡、親密度 20 以上」，和新規則差「同行也算」。建議改成：「（引擎的名冊規則 `roster_rule.trust` 立：委託做完的那一刻在隊伍裡、或這一趟同行而且列在 `trust.flags` 的人，親密度 20 以上；不回溯，……）」。合併 0dp-3、0is-B 之後由總指揮補一句。
2. **歡場代班的失敗支在 ADULT_EVENTS，不在 QUESTS**：談不成那一支是事件 `ev_q_org_pleasure_editor` 兩個選項的失敗（ADULT_EVENTS「代班接待那位編輯」），那一句補在那裡。QUESTS 任務點 3c 是第一次排、不是失敗支，敘述本來就寫了（不變式 3450），沒動。
3. 正式包重建過（`quests.py`、`build_all.py`）：只有上表 6 件事件那 6 列變（11 筆加 `text`）；`lore_entry` 328、`quest` 193、`event` 812。
4. 設計書改了 docs/（ADULT_EVENTS、EVENTS_CITY、LURE_EVENTS、QUESTS、EVENTS、DATA、NPC_SYSTEM），提交後要重建並發布成品。
5. 不變式的號碼要和其他 session 協調後再填（第 3 節的 9 條）。
6. **⚠ 待決定：介面排不了名冊外的同行**（影響：引擎規則已經對了，但玩家在遊戲裡仍然帶不了久我玲同行，`cp_rei_trust` 實際上還是立不起來）。
   - 引擎的召集（`musterBlocks`／`muster`）照 NPC_SYSTEM 10.0「同行：任何人」收名冊外的人（要查得到這個角色）；可是委託頁的「召集」分頁（`ui/src/components/commission/CallTab.vue`）只從名冊成員（`e.fixer.roster().members`）列出「同行」按鈕，引擎也沒有「名冊外可以排同行的人」的查法。久我玲是街坊（`kind: citizen`），招募會擋（`recruitBlock`「街坊與職員只能同行」），所以永遠不會出現在那一列。另外開新局時她不在 `state.actors`（要先遇見、角色進存檔，召集才查得到她）。
   - 建議（要總指揮或使用者定，我沒有做）：roster 補一個唯讀的查法 `tagalongCandidates(k, state)`：`state.actors` 裡、不是主角、不在名冊上、不在隊伍裡、主角認識的人（例：親密度 > 0 或 `npc_known`），每人附引擎的原因（排不進去時）；`ui/src/stores/engine.ts` 的 `fixer` 多一個方法包它，CallTab 的「同行」區多一列「認識的人」。範圍要不要更窄（例：只列 `roster_rule.trust.flags` 有寫的人、或此刻在同一街區的人）是設計決定。定了之後拆成一張引擎單（cpp-feature）＋一張介面單（cpp-ui，動 engine.ts）。

## 5. 改動的檔案

- 引擎：`engine/src/features/roster/model.ts`（`trustDue`、`trust` 的說明）、`engine/src/features/roster/index.ts`（註解）、`engine/src/features/director/seed.ts`（`text`、`SEED_TEXT_MAX`）、`engine/src/features/director/index.ts`（匯出 `SEED_TEXT_MAX`、註解）。
- 資料：`engine/data/schemas/params/effect/event_seed.json`、`engine/data/schemas/roster_rule.json`、`engine/packs/base/pack.json`（重建）。
- 轉換器：`tools/import/lib/ev_clauses.py`（`_seed_problem`、`SEED_TEXT_MAX`）。
- 設計書：`docs/content/QUESTS.md`（久我玲一節）、`docs/content/ADULT_EVENTS.md`、`docs/content/EVENTS_CITY.md`、`docs/content/LURE_EVENTS.md`、`docs/systems/EVENTS.md`、`docs/systems/DATA.md`、`docs/systems/NPC_SYSTEM.md`。
- 開發文件：`dev/invariants.md`（3406、3408）、`dev/adr/0118…`、`dev/adr/0021…`、本單。
- 測試：改 `engine/tests/features/0iq-b.test.ts`（「同行不立」改成「列在 trust.flags 的同行者會立、沒列的不立」，加「0iw-A 同行也算」一組）、`engine/tests/features/0hj-0hb-0hc.test.ts`（期望加 `text`）；新 `engine/tests/features/0iw-a.test.ts`、`ui/tests/fix/0iw-a.test.ts`、`tools/import/tests/test_0iw.py`。
