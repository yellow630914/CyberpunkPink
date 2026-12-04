# M7-st-chat（匯入的酒館預設在送出時的轉接層；寫的人 cpp-architect，2026-12-04）

- 交給：cpp-architect（M7-plan 第 2 節第 28 張；架構師自己做）。
- 目標：提示詞組裡開著的「匯入」區塊（第 27 張 M7-st-import 的 `StBlock` 加 `on`），在**寫正文與潤色**送出時照酒館的排法變成真的請求：前段條目、橋接句、對話紀錄（最近五樓）、深度注入、聊天紀錄之後的條目、預填改成指示、巨集照順序算、`promptOnly` 正則照深度、取樣設定。其他任務、沒有匯入或匯入關著時，請求和現在**逐位元組相同**。
- 規格出處：
  - PROMPTS 2.6「排法」「對話紀錄的轉接」（取最近幾樓、沒有玩家原話的鏈、深度注入比訊息還深、預填、思考欄、預設的開關放哪）、對應表（巨集、取樣與請求設定、正則、聊天紀錄之後、預填、`{{time}}`／`{{date}}`）；2.9「代換的規矩」最後兩條；3.1（system 的尾巴、`<previous_error>` 在最後）；3.4（快取斷點）。
  - dev/adr/0024 D7（匯入時轉換、執行時只有一個轉接層）；完成後在同一份 ADR 補「實作補記：M7-st-chat」。
  - dev/work/M7-st-import.md（`StBlock`、`StEntry` 的格式；`engine/src/studio/st/types.ts`）。
  - **最高準則**（dev/project.md；使用者 2026-12-04）：匯入的東西照原樣用，不掃詞、不剔除、不改寫；只有 H5 那一句照舊由引擎接在 system 的最後。替換字串、條目文字一律當字面文字送出，不執行任何東西。
- 前置：M7-st-import（提交 a1007cc）、M7-core-prompts。
- 可以改的路徑：
  - `engine/src/shell/ai/stchat.ts`（新）、`compose.ts`、`tasks.ts`、`promptRuntime.ts`、`provider.ts`（`Provider.supports.prefill`、`TaskParams` 多四欄）、`settings.ts`（`paramsFor` 多一個參數）、`freeAction.ts`（narrate、polish 的 `build` 多給 `chat`）、`shell/ai/index.ts`。
  - `engine/src/studio/prompts/preview.ts`（只加新的來源與分組的名字，讓預覽認得新的塊；不改其他邏輯）。
  - `engine/tests/pending/M7-st-chat.test.ts`（做完搬到 `engine/tests/shell/`）。
  - `dev/invariants.md`、`dev/adr/0024…（草稿）.md`、`docs/systems/PROMPTS.md`（2.6、2.9、3.1 的字句）、`docs/plan/AI_TASKS.md` 第 8 節。
- 不可以做的事：
  - 不改 `engine/src/core/**`（另一張 M7-ts-core 同時在改）、`features/**`、`studio/st/**`、`ui/`。
  - 不執行、不 `eval` 任何條目或替換字串；不打網址；巨集只認第 27 張的清單（`ST_MACROS`），其餘原樣留著。
  - 不為內容、年齡或審核的理由改動、略過任何匯入的文字（最高準則）。
  - 不動判定、結果、場景每回合、抽取類任務的請求（PROMPTS 2.6「只套在寫正文」）。
- 不變式：接在 dev/invariants.md 尾巴（動手前看最後一號，不撞號；另一張 M7-ts-core 也在加）。
- 驗收測試：先寫在 `engine/tests/pending/M7-st-chat.test.ts`（做之前照預期失敗：引用的 `ST_BRIDGE`、`readImported`、`setStEntry`……都還不存在），做完已搬到 `engine/tests/shell/M7-st-chat.test.ts`；必須全部通過；`npx tsc --noEmit` 0 錯；分層檢查照舊。
- 狀態：**已完成**（2026-12-04，cpp-architect）。不變式 1560～1575；dev/adr/0024「實作補記：M7-st-chat」。

## 名詞

- **匯入區塊**：`Promptset.imported`（形狀是 studio 的 `StBlock` 加 `on`：`{ name, on, entries[], prefill?, sampling?, squashSystem?, orderOf?, importedAt? }`）。外殼不 import studio，自己定一份同形狀的型別 `StChatBlock`，用 `readImported(raw)` 讀（壞掉的條目丟掉、不丟錯）。
- **生效**：`imported.on === true`、至少一條條目、而且這個任務是寫正文（`TaskPromptSpec.prose`，即 narrate、polish）。
- **本次要求**：組裝原本的那一則 user（`<worldbook>`、任務的各段、`<notes>`、`<previous_error>`）。

## 要做的

1. **讀匯入區塊**（`stchat.ts` 的 `readImported`）：
   - 條目：`id` 是不空的字；`role` 不是 user、assistant 一律 system；`text` 是字（超過 `PROMPT_TEXT_MAX` 的那一條丟掉）；`on` 是 `=== true`；`place` 是 `'front'`、`'late'` 或 `{ depth: 0 以上的整數 }`（其他當 front）；`marker`、`group` 照收。最多 1000 條。
   - **radio 組只留一條開著**：`group.exclusive` 的同一組裡開著不只一條時，只留順序最前的（和匯入同一條規則；畫面切換用 `setStEntry`，見第 9 項）。
   - `prefill.text` 是字才收；`sampling` 照第 8 項清。
2. **system 的排法**（PROMPTS 2.6「排法」）：
   - 生效時，system 的最前面是**開頭那一段連續的** `front`、開著、不是槽位、role 是 system 的條目（每一條一塊 `st.entry:<id>`，條目之間空一行），接著橋接句 `ST_BRIDGE`（一塊 `st.bridge`），之後才是本遊戲原本的 system（任務規則……輸出格式、H5）。**H5 仍然是 system 的最後一行**。
   - 前段的條目都沒送出（全關、全空）時沒有橋接句。
   - 這一段放在本遊戲 system 的第一個分段之前，快取斷點①②的位置不變（斷點①之前的前綴多了這一段）。
3. **messages 的排法**（照順序）：
   1. 前段其餘的條目（開頭那一段 system 之後的 front 條目，照順序；role 是 system 的改成 user）。
   2. **對話紀錄**（第 4 項），深度注入插在裡面（第 5 項）。
   3. `late` 的條目（照順序；system 改成 user）。
   4. 本次要求（user）。預填照第 6 項。
   - 槽位（`marker`）不送任何字；空的條目不送。
   - **相鄰同一個角色的訊息合成一則**（中間空一行）；合完第一則是 assistant 時，最前面補一則 user `ST_FIRST_USER`（一塊 `st.start`）。
   - 每一塊都進 `ComposedPrompt.blocks`（`where: 'messages'`，`role` 是它所在那一則的角色），預覽逐塊顯示。
4. **對話紀錄的轉接**（PROMPTS 2.6「取最近幾樓」）：
   - 只有預設裡有**開著的** `chatHistory` 槽位才帶對話紀錄；沒有就不帶（深度注入照樣插在對話紀錄的位置）。
   - 取 `state.reports` 裡有正文（`narration.text` 不空）、沒有被收回（`retracted`）的**最後 5 份**（`ST_HISTORY_FLOORS`，和試跑的 `RECENT_FLOORS` 一樣），由舊到新，每一份一則 user、一則 assistant：
     - user ＝ `reportUserLine(k, r)`：`r.input`（去頭尾空白）不空就用它；否則是行動摘要一行 `stActionLine(k, r.action, r.kind)`：`（<名字>）`，名字依序是行動種類的名字（`k.actions`）、事件的名字（內容種類 event）、看起來不是 id 的 `action` 原字、報告種類的中文名（`ST_KIND_NAME`）；都沒有是空字串（那一則不送）。
     - assistant ＝ 那一份的 `narration.text`。
   - 最後是**這一步的 user**：`TaskPrompt.chat.user`（narrate、polish 的 build 給：`report.input` → `direction` → `stActionLine(k, report.action, report.kind)`；都沒有是空字串，不送）。
   - **正則**（PROMPTS 6.8、2.6 對應表「正則」）：對話紀錄的每一則照「深度」（最後一則是 0，往前加一）套提示詞組的正則（內建的兩條不套）：
     - user：`places` 有 input、`scope` 是 store 或 prompt 的，照正則的順序。store 的不看深度（酒館在送出那一刻就改了存起來的字），prompt 的看 `minDepth`／`maxDepth`。
     - assistant：`places` 有 output（沒寫也算）、`scope` 是 prompt 的，看深度（store 的在存檔時已經套過）。
     - `display` 的不套；`tasks` 照 `regexApplies` 的規則（沒寫是 narrate、polish）。替換字串照 `applyRegex` 的寫法（JS 的 `$1` 群組參照照常；**不算巨集**，`{{match}}` 不換）。
     - 套完變空的那一則不送（不算深度）。
5. **深度注入**（PROMPTS 2.6「深度注入比請求的訊息還深」）：`{ depth: d }` 的條目插在對話紀錄「從尾端往前數 d 則」的位置：d 是 0 在最後一則之後（`late` 與本次要求之前），d 大於等於對話紀錄的則數時排在對話紀錄的最前面。同一個位置的照條目的順序。不會排到本次要求之後。
6. **預填**（PROMPTS 2.6「預填」）：
   - 生效而且有 `prefill.text`（巨集算過、不是空的）時：
     - 服務商的 `supports.prefill` 是 true：請求最後多一則 assistant，內容就是預填。
     - 否則（**預設**；現在的 Claude 模型不收）：本次要求的最後、`<previous_error>` 之前多一段 `ST_PREFILL_LEAD` 換行接預填的字。
   - 預覽照「否則」組。`AttemptLog.prompt` 照舊存本次要求那一段（含預填那一段，不含對話紀錄與條目，存檔才不會變大）。
7. **巨集**（PROMPTS 2.6 對應表「巨集」、2.9）：**只算匯入的條目與預填的字**（本遊戲自己的提示詞與玩家寫的自訂照舊：酒館的巨集原樣留著），照它們在請求裡的最後順序（system 的、再 messages 由上到下、最後預填）一條一條算；同一條裡由左到右、裡面的先算。名字不分大小寫。
   - `{{user}}` → 主角的名字（變數 `player` 的值）；`{{char}}` → 這一次的對象（`TaskPrompt.chat.char`；narrate、polish 的 build 給 `report.target.name`），沒有對象是 `ST_CHAR_FALLBACK`（**暫定**「主持人」）。
   - `{{lastUserMessage}}` → 這一步的 user（第 4 項最後那一則；套過 store 的輸入正則、不套 prompt 的）；沒有是空字串。
   - `{{time}}`、`{{date}}` → 變數 `time`、`date` 的值（遊戲裡的時刻與日期；暫定，PROMPTS 2.6）。
   - `{{setvar::名::值}}`（回空字串）、`{{getvar::名}}`（沒設過是空字串）、`{{addvar::名::值}}`（兩邊都是數字就相加，否則接在後面；回空字串）、`{{incvar::名}}`（加一、回新的值；不是數字回空字串）。變數**只活在這一份請求**（每次組裝重新開始；自動重試沿用同一份組好的請求）。
   - `{{random::a::b}}`、`{{random:a,b}}` → 其中一個；`{{roll:1d6}}`、`{{roll 1d6}}`、`{{roll::20}}`（只有數字是 1dN）→ 擲出的總和，寫錯是空字串。亂數用 `deriveRng(state.rng, 'st_macros/<目標>')`：同一個狀態、同一個任務一定是同一個結果，不動存檔的亂數。
   - `{{trim}}` 拿掉它自己與前後的換行；`{{newline}}` 換行；`{{noop}}` 空字串；`{{// …}}` 註解是空字串（裡面的巨集不算）。
   - 其餘（認不得的、`{{` 沒有收尾的）原樣留著。
8. **取樣**（PROMPTS 2.6 對應表「取樣與請求設定」：只套在寫正文）：
   - `TaskParams` 多四欄 `topP`（0～1）、`topK`（1 以上的整數；0 是不設）、`frequencyPenalty`、`presencePenalty`（−2～2）。服務商用得上才送，用不上的不送（現在的 Claude 模型不收溫度、top_p、top_k，由服務商不送）。
   - 匯入的 `sampling` 對到：temperature（0～2）、top_p、top_k、frequency_penalty、presence_penalty、max_tokens → maxTokens（1～128000）、effort；範圍外的那一欄不用。
   - `paramsFor(settings, task, preset?)` 逐欄的順序（**暫定**）：`*` → 匯入的取樣 → 任務自己的設定（玩家在設定或工坊替這個任務設的最優先）。只在生效時傳 preset。
   - `squashSystem`：我們的排法本來就把相鄰的 system 合成一則（第 2、3 項），不另外處理。
9. **給畫面的純函式**（第 29 張 M7-ui-st 用；介面不自己判 radio）：
   - `setStEntry(set, id, on)`：回新的提示詞組，那一條的開關換掉；打開的是 radio 組的條目時，同組其他條目關掉。原物件不動；沒有匯入或沒有這一條時原樣回傳一份複本。
   - `setStImported(set, on)`：整份的開關。
   - `stChatPreview` 不另外做：預覽照 `game.prompts.preview`（第 6 項的「否則」）。
10. **不做的**（寫進 ADR 補記）：
    - 思考欄（PROMPTS 2.6「只有預設裡有拿工具當思考管道的寫法時才開」）：第二批裁決第 3 條規定腳本不偵測、不分類，第 27 張也不記工具的內容，判斷不了，所以不開；等使用者（見回報）。`<think_nya>` 這類照舊由內建的思考標籤清理拿掉。
    - `substituteRegex`（正則的比對字串裡算巨集）照原樣存，不算。

## 做完的介面（給第 29 張與服務商）

- `engine/src/shell/ai/stchat.ts`（由 `engine/src` 匯出）：
  - 常數 `ST_BRIDGE`、`ST_PREFILL_LEAD`、`ST_CHAR_FALLBACK`、`ST_FIRST_USER`、`ST_HISTORY_FLOORS`、`ST_ENTRIES_MAX`、`ST_KIND_NAME`。
  - 讀與判斷：`readImported(raw)`、`stActive(set, prose)`、`stParams(sampling)`。
  - 給畫面：`setStEntry(set, id, on)`、`setStImported(set, on)`。
  - 其他：`stActionLine`、`reportUserLine`、`stChatOf`（build 用）、`stMacros`、`stHistoryRegex`、`composeSt`（組裝用）。
- `compose.ts`：
  - `ComposedPrompt.st?: StComposed`，內容是 `system`、`before`、`prefill`、`params`、`lastUserMessage`。
  - `PromptBlock.role?`；`BlockSource` 多 `imported`、`history`。
  - `renderSections(sections, previousError, tail?)`。
  - `userText(c, previousError, { prefill? })`：本次要求那一則，同時也是 `AttemptLog.prompt`。
  - `requestMessages(c, previousError, { prefill? })`：整串 messages。
  - `stPrefillLine(text)`。
- `TaskPrompt.chat?: { user?, char? }`。
- `Provider.supports.prefill?`。
- `TaskParams` 多 `topP`、`topK`、`frequencyPenalty`、`presencePenalty`。
- `paramsFor(settings, task, preset?)`。
- 設定的範圍常數：`TOP_P_RANGE`、`TOP_K_MIN`、`PENALTY_RANGE`。
- studio 預覽的分組多 `imported`、`history`。

## 驗收條件

`engine/tests/shell/M7-st-chat.test.ts`（原本在 tests/pending）：

- 只套在寫正文：同一局，匯入開著時 judge、reward 的請求和沒有匯入時逐位元組相同；匯入關著（`on: false`）時 narrate 的請求也逐位元組相同。
- system：開頭那一段 system 條目在最前面、接橋接句、再接本遊戲的規則；H5 是最後一行；前段第一條不是 system 時，system 從橋接句開始；前段都沒送出時沒有橋接句。
- messages：前段其餘的條目（system 改 user）→ 對話紀錄（舊到新）→ 這一步的 user → late → 本次要求；相鄰同角色合成一則；第一則是 assistant 時補 `ST_FIRST_USER`；條目文字（含 HTML、`<script>`）照字面送出。
- 對話紀錄：只取最後 5 份有正文的；被收回的不算；沒有開著的 `chatHistory` 不帶；user 是玩家原話，沒有原話用 `（名字）`。
- 深度：0 在最後一則之後；1 在這一步的 user 之前；比對話紀錄深的在最前面；沒有對話紀錄時在本次要求之前。
- `{{lastUserMessage}}`：自由行動是玩家打的字；沒有原話的鏈（narrated）是 `（名字）`。
- 巨集：user、char（有對象、沒有對象）、setvar／getvar 照順序（前段 setvar、late getvar 拿得到；反過來拿不到）、addvar、incvar、random 與 roll 可重現而且不動 `state.rng`、trim、newline、noop、註解、time、date、認不得的原樣、大小寫、巢狀、兩次請求之間變數不留著；本遊戲自己的自訂裡的 `{{user}}` 照舊原樣。
- 預填：預設改成本次要求最後一段（在 `<previous_error>` 之前）；`supports.prefill` 的服務商收到最後一則 assistant、沒有那一段指示。
- 正則：prompt 的照深度只改對話紀錄、不改條目與本次要求；store 的輸入正則改 user 不看深度；display 的不套。
- 取樣：narrate 的 `params` 帶匯入的取樣；任務自己的設定蓋過它；`*` 不蓋；judge 不帶。
- 預覽：`game.prompts.preview('narrate', …)` 的 `request.messages` 和真的送出去的一樣（同一個狀態）；`blocks` 有 `st.*` 的塊、角色對得上。
- `setStEntry`、`setStImported`：radio 只留一條、原物件不動。
- 兩份樣本（`it.skipIf` 檔案不在）：匯入、放進提示詞組、跑一次自由行動，narrate 的請求 H5 在最後、`previous_error` 的規則照舊、沒有丟錯，`{{lastUserMessage}}` 換成玩家打的字。

## 完成時回報

- 改了哪些檔、測試結果、`npx tsc --noEmit`。
- 暫定的地方（`ST_CHAR_FALLBACK`、`ST_FIRST_USER`、取樣的順序、被收回的報告不算……）與等使用者的題目。
- 給第 29 張 M7-ui-st 與服務商（M7-ai-providers）的交接。
