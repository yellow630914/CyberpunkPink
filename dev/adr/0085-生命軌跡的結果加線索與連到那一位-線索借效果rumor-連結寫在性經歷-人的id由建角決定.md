# ADR 0085：生命軌跡的結果加「線索」與「連到那一位」（線索借效果 `rumor`；連結寫在性經歷的條目；生成的人的 id 由建角決定）

- 工單：dev/work/0ad-lifepath.md
- 日期：2026-12-09（使用者裁決，docs/log/DECISIONS.md 同日最後一條：引擎為 `lifepath_entry.result` 加「附一則線索」與「舊情或性經歷連到同一位 NPC」；出身專屬的 `lifepath_extra` 先補一兩條試接線）
- 不變式：2798～2804（dev/invariants.md「0ad」）
- 改掉的：`engine/src/features/creation/lifepath.ts`、`index.ts`；`engine/data/schemas/lifepath_entry.json`；`tools/import/lifepath.py`；docs/content/LIFEPATH.md、docs/systems/CHARACTER.md 第 3 節與 5.5 節。**沒有動核心、存檔格式、別的功能；沒有加效果、變更或掛點的種類。**

## 背景

CHARACTER 第 3 節：「那件事」附一則線索；性經歷「可能連到舊情那位 NPC」；每個出身多幾個相關的生命軌跡選項。IMP-60 寫正式內容時，`result` 沒有這兩種欄位，出身的 `lifepath_extra` 也沒寫（待修清單 0ad）。性經歷表後來改成只問多少（使用者 2026-12-09），所以「是和誰」不再是性經歷表的選項，連結要另外表示。

## 選項與決定

### 一、線索：`result.clue = { text, texts? }`，提交時變成效果 `rumor`

- 選項：(a) 新的結果鍵，建角時變成既有的效果；(b) 不加鍵，內容直接在 `effects` 寫 `{ kind: rumor, text }`；(c) 新做一個線索的狀態或效果。
- **決定 (a)**。引擎現在唯一的「一則線索」是 director 的效果 `rumor`（EVENTS 2.4 節；SERIES 5.3 節：線索池做好之後 `rumor` 改成先揭開一則線索），正式內容寫「一條線索」的地方也都是 `rumor`。(c) 違反「用既有的機制，不另造」。(b) 能用，但「線索」這件事就只是內容的寫法：線索池做好之後要換做法時得一筆一筆改內容，總覽頁也分不出線索和其他效果。(a) 把「這是一則線索」留在資料裡，換做法只改 creation 的 `CLUE_EFFECT`。
- 提交：和 `effects` 同一條路（內建來源、落在主角、套在複製的狀態上一筆一筆驗），排在那一條的 `effects` 後面；沒有人註冊 `rumor` 時寫提醒（`lifepath.<表>.clue`），不丟錯。
- **看得到**：`rumor` 的變更只有計數器 `rumor:heard`，字只在說明句裡；建角報告原本不收效果的說明句。所以線索的說明句接在建角報告的 `outcome.summary` 後面（`joinSentences`，和事件把結果句接在摘要後面一樣；日誌的正文在沒有 AI 時就是摘要），也各寫一拍 `timeline`（`tag: 'lifepath.clue'`、`data: { table, entry }`），給之後要挑出來的畫面或功能用。其他效果的說明句照舊不收（不改既有報告的樣子）。
- `texts`：照出身換說法（CHARACTER 第 3 節「只換文字，不換結果」）。每一句最多 80 字，和 `rumor` 的 `text` 同上限；`ready` 時 `rumor` 有人註冊就照它的格式再驗一次。
- 每張表都能寫（不限「那件事」）：家人失散、舊情不見了這類也可能附線索，限制沒有好處。

### 二、連到那一位：`result.partner_from = <表>`，寫在性經歷的條目上

- 選項：(a) 寫在性經歷的條目上，指向一張表；(b) 寫在舊情的條目上（「這位舊情人是對象之一」）；(c) 不寫欄位，只要選了舊情有人、性經歷不是「沒有」就自動連。
- **決定 (a)**。CHARACTER 第 3 節把「可能連到舊情那位」寫在性經歷那一列；性經歷記錄（`sex_record`）也只有性經歷那張表能寫，連結跟著它（`ONLY_IN`），而且同一格要有 `sex_record`、對象數與次數至少 1，「沒有」那條寫不了，從資料上就排除了「沒有經驗卻有對象」的矛盾。(b) 會出現舊情說連、性經歷選「沒有」的衝突，要再訂一條規則。(c) 把規則寫死，世界編輯器的作者沒有開關。值是一張表的名字（family、incident、friend、enemy、ex、want），不只舊情：第二個、第三個用法（例：朋友）不用再改引擎。
- 那張表跳過、或選的條目沒有 `npc`：不連、不提醒（規格的「可能」）。有 `npc` 但那個人沒有生成（npcs 沒裝、篩選把性別都關了）：不連、寫一句提醒。
- 連上時寫主角的 `sex_record.people[<那一位的 id>] = n`（DATA 第 8 節：和每個人幾次），`n` 是平均每位對象的次數（四捨五入，夾在 1～次數；暫定）。`partners` 照條目寫的（`sexRecordOf` 取對象數與 `people` 人數的較大值，不會被拉高）。只寫主角這一邊：那一位自己的性經歷由 npcs、scene 管，要補時讀 pick 的 `partner_from` 與那張表 pick 的 `npc_id`。

### 三、生成的人的 id 由建角決定，經 pick 的 `npc_id` 告訴回答的功能

- 選項：(a) creation 決定 id（`gen_lp_<表>`），放進掛點 `creation.step`（lifepath）每個帶 `npc` 的 pick；(b) 回答的功能在答案裡回報「第幾條生成了誰」；(c) creation 從答案的變更裡猜。
- **決定 (a)**。連結要在 creation 這一邊寫，需要確定的 id；(c) 不可靠（npcs 一次回答好幾條）。(a) 和 (b) 都要 npcs 配合，但 npcs 正在另一張單（0al）裡改，這次不能動；npcs 現在自己算的 id 正好是同一個規則（`lifepathNpcId(table)` ＝ `gen_lp_<表>`），所以 (a) 今天就能用，之後 npcs 改讀 `npc_id` 只要一行，規則只剩建角這一處。
- 建角不盲信：要那一份報告的變更裡真的有 `actor.add` 那個 id，才寫進 `people`；沒有就是第二節的「沒有生成」。
- 掛點的回答格式（`StepAnswer`）不變；pick 只多一個鍵，舊的回答者不受影響。

### 四、出身專屬的選項：資料只接 `origin.lifepath_extra`

- 引擎已經有：被某個出身的 `lifepath_extra` 認領的條目只有那個出身看得到（`originBlock`）。條目自己的 `origins` 也做得到同一件事，但這次照裁決與 CHARACTER 第 6 節的樣本接出身那一欄。
- 寫法：LIFEPATH.md 第 9 節一張表（多「出身」「表」兩欄，只有一個出身看得到，所以不寫七個出身的說法表）；`tools/import/lifepath.py` 寫條目，再把 id 寫進 `out/origin.json` 那個出身的 `lifepath_extra`（整欄換掉、可重跑；轉換器補寫別的種類的檔，前例是 `world_haunts_late.py`、`npc_shells.py`）。
- 試接線兩條（暫定）：蜂巢「九號塔的門」（那件事，只有一則線索）、地下層「名字被唸出來」（家人，個人目標加一則線索）。線索的字取自世界書已經有的事（NPCS 佐伯遙與阿蓮的九號塔、DISTRICTS 豎井那一列的深夜節目），不另編。

## 後果

- 正式包：性經歷「很少、普通、豐富」三條寫 `partner_from: "ex"`；舊情選了有人的條目時，主角開局的性經歷記錄多 `people.gen_lp_ex = 3`。蜂巢與地下層第 5 步各多一個選項，其他出身看不到。
- 建角報告：選了帶線索的條目時，摘要多一句「聽到一則傳聞：…」，`timeline` 多一拍；計數器 `rumor:heard` +1。沒有線索時報告和以前逐位元組相同。
- 總覽頁（`lifepathSummary`）多兩種結果：`clue`（「一則線索：…」）、`partner`（「對象裡有那位舊情人」）。介面只顯示 `text`，不用改。
- 欄位表多 `clue`（`text` 必填）與 `partner_from`（只在有 `sex_record` 時寫）。
- 沒做（工單第 6 節）：npcs 改讀 `npc_id`；共用的「那件事」六條的線索與其餘出身的專屬選項（等做內容時補）；「一條生活系列的開頭」（等系列的引擎種類）；線索池做好之後要不要給生命軌跡的線索固定的 id。

## 後記（2026-12-09，0am）

- npcs 已改讀選擇上的 `npc_id`（沒有時退回 `gen_lp_<表>`，存檔相容）。
- 對方 NPC 也記一筆 `actor.ext.sex_record`（只記和主角幾次，`people: { pc: n }`）；次數由建角給的 `partner_times` 帶過去，規則只有一份。
- `origin.lifepath_extra` 載入時檢查每個 id 都存在。
