# M7-st-import（酒館預設的匯入；寫的人 cpp-architect，2026-12-04；**草稿**）

- 狀態：**草稿**。第 2 節第 27 張。M7-core-prompts（第 20 張）定好提示詞組、正則、輸出清理的格式之後，總指揮或架構師把「新的格式與鍵」那一段對上它再派。欄位名以第 20 張為準；這裡寫的是要表達的東西。
- 交給：cpp-feature（opus；解析的情況很多，sonnet 容易漏）。
- 目標：在 `engine/src/studio/st/` 寫純函式，把 SillyTavern 的 chat completion 預設（與世界書）轉成我們的提示詞組的「匯入」區塊、`lore_entry`、正則，並出一份匯入報告。**只轉換、不執行**：預設裡的腳本一律不執行、不下載、不保存它們的網址。
- **Q8 已裁決**：測試樣本是使用者給的兩份，放在 `dev/fixtures-external/st/`（`Izumi_1029.json`、`Meowssiah-2.1.7.json`，已入庫）。範圍與驗收照這兩份的實際內容定（見「兩份樣本裡有什麼」）。`dev/fixtures-external/README.md` 說「原檔沒有入庫」已經過時，這一張順手改。
- 規格出處：
  - PROMPTS 2.6（匯入的政策、對應表、輸出清理、匯入報告）、6.8（正文正則）、9（世界書）、13.3（提示詞組的匯出）。
  - DECISIONS 2026-12-04「M7 開工前的裁決」Q8。
  - dev/adr/0024 D7（匯入時轉換，執行時只有一個轉接層）。
  - 參考（只讀，不複製程式）：ElondiaRPG 的 `src/narrator/tavernPreset.ts`、`src/narrator/regex.ts`（選 `prompt_order` 的順序、巨集的清理、正則欄位的取捨）。
- 前置：M7-core-prompts（第 20 張）、M7-lore（第 22 張）。
- 可以改的路徑：
  - `engine/src/studio/st/**`（新）、`engine/src/studio/index.ts`（匯出）。
  - `engine/tests/studio/st/**`（新；自己寫的最小預設放 `engine/tests/studio/st/fixtures/`）。
  - `dev/fixtures-external/README.md`（只改過時的那一句與檔案清單）。
- 不可以做的事：
  - **不執行**預設裡的任何腳本或 JS，**不打**任何網址，**不保存**腳本與擴充設定的原文（含裡面的網址）。
  - **不偵測、不分類**腳本是哪一種、會做什麼（使用者 2026-12-04 第二批裁決第 3 條）：報告只寫「有 N 個腳本，未執行。」，不列腳本的名字、大小、網址、主機，也沒有任何紅字警告。
  - 不用 `eval`、`new Function`、`import()` 處理預設的內容。
  - 不改 `engine/src/core/**`、`shell/**`、`features/**`、`ui/`、`docs/`。
  - 測試不 import `dev/fixtures-external/` 以外的外部檔；兩份樣本不存在時，那兩條整合測試跳過（`it.skipIf`），不算失敗。
  - 不複製 ElondiaRPG 的程式碼或提示詞文字。
- 不變式：待甲二重編後分配。

## 兩份樣本裡有什麼（2026-12-04 架構師讀過；寫驗收用）

| | Izumi_1029 | Meowssiah-2.1.7 |
|---|---|---|
| 條目（`prompts`） | 236 條：system 212、user 12、assistant 12 | 56 條，全是 system |
| `prompt_order` | 只有 `100001`：201 條，開著 63 條（含 8 個 marker） | `100000` 2 條、`100001` 54 條；用 `100001`，開著 38 條（含 8 個 marker） |
| 不在順序裡的條目 | 35 條 | 2 條，其中「SPreset配置」173,732 字（是一大段 JSON，裡面有網址） |
| 聊天紀錄（`chatHistory`）之後還開著的 | 19 條；最後一條開著的是 user 的條目 | 22 條；最後一條開著的是 system 的條目 |
| 深度注入（`injection_position: 1`） | 3 條，全部關著 | 沒有 |
| 預填 | `assistant_prefill` 是空的；`continue_prefill: true` | 同左 |
| 巨集（開著的條目） | `setvar`、`getvar` 很多，`lastUserMessage` 1 次；`random`、`roll`、`time`、`date` 只在關著的條目（「随机头部」11,402 字的亂數頭） | `user` 8、`lastUserMessage` 5、`char` 2、`trim` 1 |
| SPreset 的標記 | 沒有 | `<<<\|catgodml\|...>>>`：`menu` 19、`radio` 12（四組：主文风选择、涩涩风格、多视角模式、玩家输入转述），另有 `registerThinkingStep`、`wiStart`／`wiEnd`、`setLastMessage`、`deepthink` 等 |
| 正則（`regex_scripts`） | 32 條：`placement` 是 `[2]` 21 條、`[1,2]` 11 條；`markdownOnly` 25、`promptOnly` 12、關著 11；有 `minDepth`／`maxDepth`；16 條的替換字串是 HTML 介面 | 8 條，全是 `[2]`；用到後顧（lookbehind）與具名群組；4 條的替換字串是 HTML（其中一條 36 KB）；有一條看起來跳脫了兩次、可能編不過 |
| 取樣 | 溫度 1、top_p 1、top_k 0、`openai_max_tokens` 30000、`reasoning_effort` medium、`function_calling` true、`names_behavior` -1 | 溫度 1.09、top_p 0.98、top_k 64、`openai_max_tokens` 65535、`reasoning_effort` 空、`function_calling` true |
| SPreset | `ChatSquash`、`OutputPreprocessing`、`ForcedPostProcessing` 關著；`RegexBinding` 是正則的副本；`MacroNest` false | `ToolBindings` 一個 JS 工具 `soliumbra_reply`（參數 `think_nya`，拿工具當思考管道）；`OutputPreprocessing`、`ForcedPostProcessing`、`FinalRequestProcessing` 開著（JS）；`LogUpload` 開著；`RegexBinding` 是正則的副本 |
| tavern_helper | 1 個腳本「泉此方悬浮窗」約 1.7 MB（打包過的 JS，會 `fetch`） | 2 個：「SPreset」（從外部網址注入 JS）、「菜单」約 186 KB（載入外部的字型與圖） |
| 輸出的標籤（條目要求模型寫的） | `writing_style`、`konatan_planning`、`tucao`、`chain_of_thought`、`disclaimer`、`options`、`progress`、`current_event`、`details`／`summary`、`IzumiEdit`、`danmu` | `think`、`think_nya`、`report_nya`、`options`、`summary`、`details`、`game`、`comment`，以及 HTML |
| 其他 | | `extensions` 裡還有一個名字也叫 `extensions` 的鍵（不認得，列進報告） |

上表只是讀檔時看到的事實；匯入時腳本與 SPreset 的程式一律只數個數（第 7 項），不依內容分類。

**風險**（工單裡每一條都有對應的處理）：

1. **外部程式**：兩份都帶 JS（tavern_helper 的腳本、SPreset 的幾段程式），有的會連外部網址。一律不執行、不保存原文；報告只寫「有 N 個腳本，未執行。」（第二批裁決第 3 條：不偵測、不分類）。
2. **HTML 與腳本當文字**：正則的替換字串、腳本的內容，在介面上只能當跳脫過的文字顯示，不能 `v-html`（M7-ui-st）。
3. **正則很慢或編不過**：用後顧、具名群組的在 JS 編得過；跳脫兩次的編不過要略過；可能很慢的（巢狀的量詞）要停用。
4. **巨集讓快取失效**：前段的條目如果有每次都不同的巨集（`random`、`roll`、`time`、`date`、`lastUserMessage`），快取斷點①之前的內容每次都變。報告提醒。
5. **太大**：一條 17 萬字的設定 JSON、1.7 MB 的腳本。要有大小上限。
6. **SPreset 自己的標記**：不處理的話 `<<<|catgodml|...>>>` 會原樣送給模型。

## 新的格式與鍵（草稿；以 M7-core-prompts 定的為準）

```ts
// studio/st/types.ts
interface StImportInput { file: string; text: string }          // 檔名與原始文字；解析在這裡做
interface StImportResult {
  ok: boolean                     // false：整份不是能認得的預設（報告寫原因），其餘欄位是空的
  block?: StBlock                 // 放進提示詞組的「匯入」區塊
  regex: RegexRule[]              // 放進提示詞組的正則區（PROMPTS 6.8）
  cleanTags: CleanTag[]           // 建議加進輸出清理的標籤
  lore: unknown[]                 // 世界書的檔才有：`lore_entry` 的內容（M7-lore 的格式）
  report: StReport
}
interface StBlock {
  name: string                    // 預設的檔名（去掉副檔名）
  entries: StEntry[]
  sampling: { temperature?: number; top_p?: number; top_k?: number; frequency_penalty?: number; presence_penalty?: number; max_tokens?: number; effort?: 'low'|'medium'|'high'|'xhigh'|'max' }
  prefill?: { text: string }      // 只有最後一條開著的是 assistant 時才有
  squashSystem?: boolean
}
interface StEntry {
  id: string; name: string
  role: 'system' | 'user' | 'assistant'
  text: string                    // 巨集照原文保留，送出時才算（M7-st-chat）
  on: boolean
  place: 'front' | 'late' | { depth: number }   // 聊天紀錄之前、之後、深度注入
  marker?: string                 // 由遊戲提供的槽位（chatHistory、worldInfoBefore……），text 是空的
  group?: { name: string; exclusive: boolean } // SPreset 的 menu（可複選）與 radio（只能開一個）
}
interface StReport {
  kept: StItem[]; adapted: StItem[]; skipped: StItem[]   // 照原樣、改用遊戲的做法、略過（PROMPTS 2.6）
  warnings: StItem[]
  counts: Record<string, number>                         // 驗收用的計數（鍵見下面）
}
interface StItem { what: string; name?: string; why: string; size?: number }
```

- `counts` 的鍵：`prompts`、`order`、`enabled`、`markers`、`notInOrder`、`late`、`depth`、`tooBig`、`regex`、`regexOff`、`regexHtml`、`regexBad`、`regexSlow`、`scripts`、`spresetMarks`、`radioGroups`、`macro.<名字>`、`unknownMacro`。

## 要做的

1. **認格式**（`parse.ts`）。
   - 先檢查大小：整份超過 **8 MB** 不解析（報告「檔案太大」）。JSON 巢狀超過 64 層、條目超過 1000、正則超過 200：照上限截斷並報告。
   - 認得的形狀：有 `prompts` 陣列的 chat completion 預設；舊的只有 `main_prompt`／`nsfw_prompt`／`jailbreak_prompt` 的預設（照這三個的順序變成三條）；酒館的世界書（有 `entries`）。其餘（文字補全的 instruct／context 樣板、角色卡）`ok: false`，報告「這不是 chat completion 的預設，不支援」。
2. **條目與順序**（`prompts.ts`）。
   - 選 `prompt_order`：`character_id` 是 `100001` 的那一組；沒有就 `100000`；再沒有就第一組（照 PROMPTS 2.6 與 ElondiaRPG 的順序）。
   - 照那一組的順序與開關產生 `entries`。`marker: true` 的條目（`chatHistory`、`worldInfoBefore`、`worldInfoAfter`、`charDescription`、`charPersonality`、`scenario`、`personaDescription`、`dialogueExamples`）變成 `marker`，報告列在「改用遊戲的做法：由遊戲提供」。
   - `place`：
     - `injection_position: 1` → `{ depth: injection_depth }`。
     - 在 `chatHistory` 之後 → `'late'`；之前 → `'front'`。順序裡沒有 `chatHistory` 時全部 `'front'`。
   - **不在順序裡的條目**：接在最後、一律 `on: false`，報告「不在順序裡，匯入成停用」。
   - **單條上限 32,000 字**：超過的不匯入，報告「太大，略過」，只寫條目的名字與字數，不引用內容（Meowssiah 的「SPreset配置」）。
   - 開著的條目全文超過 40,000 字：警告「前段很長，會吃掉請求的預算」。
   - **預填**：最後一條開著的條目是 `assistant` 時，從 `entries` 拿出來放進 `prefill`，報告「預填：Anthropic 與部分服務不收，送出時改成指示」（怎麼改是 M7-st-chat 的事）。`assistant_prefill` 有字時也放進 `prefill`；兩者都有時以最後一條條目為準，另一個列進略過。`continue_prefill`、`assistant_impersonation`：我們沒有「繼續」與「代寫」，列進略過。
   - 中間的 `assistant` 條目照原樣保留（不是預填）。
3. **SPreset 的標記**（`spreset.ts`）。
   - 條目開頭的 `<<<|catgodml|menu:<組>:<名字>>>` → `group: { name: 組, exclusive: false }`；`radio:` → `exclusive: true`。標記那一行從 `text` 拿掉，`name` 改成標記裡的名字（原名留在報告）。
   - 同一個 radio 組裡開著不只一條：只留順序最前的那一條開著，其餘關掉，報告列出。
   - 其餘的 `<<<|catgodml|...>>>` 標記（`registerThinkingStep`、`wiStart`、`wiEnd`、`setLastMessage`、`deepthink`、`enableMenu`、`registerPart`、歷史與訊息的起訖……）：從文字裡拿掉標記本身、留下其餘文字，依種類計數，報告「SPreset 的標記，本遊戲不處理」。拿掉之後變空的條目 `on: false`。
   - 用一般的寫法認 `<<<|<任何名字>|...>>>`，名字不寫死成 catgodml；認得的種類只有 `menu` 與 `radio`。
4. **巨集**（`macros.ts`）。
   - **不在匯入時展開**，原文留在 `text`，送出時由 M7-st-chat 照組裝的順序算（`setvar`／`getvar` 的變數只活在那一份請求）。
   - 匯入時做三件事：
     - 計數，寫進 `counts['macro.<名字>']`。
     - 認得的清單：`user`、`char`、`lastUserMessage`、`random`（`{{random:a,b}}` 與 `{{random::a::b}}` 兩種寫法）、`roll`、`setvar`、`getvar`、`addvar`、`incvar`、`trim`、`newline`、`noop`、`//` 註解、`time`、`date`。其餘列成「認不得的巨集，保留原文」警告（PROMPTS 2.6）。`time`、`date` 送出時用遊戲裡的時間（**暫定**，報告註明）。
     - **快取提醒**：`front` 而且開著的條目裡有 `random`、`roll`、`time`、`date`、`lastUserMessage` 的，警告「這幾條每次請求都不同，會讓快取失效」並列出條目名稱。
   - `getvar` 了某個從來沒有 `setvar` 過的變數：警告。
5. **正則**（`regex.ts`）。每一條變成我們的 `RegexRule`（格式照 M7-core-prompts；PROMPTS 6.8）：
   - `placement`：`1` → 玩家輸入；`2` → AI 輸出；同時有兩個就兩個都套。其他值（指令、世界書、推理）不支援：那一個值略過；一個都不剩就整條略過。
   - `promptOnly`（只改送給模型的歷史）、`markdownOnly`（只改顯示）、其餘（改存檔的正文）照原意。`minDepth`、`maxDepth`、`trimStrings`、`substituteRegex`、`disabled` 照原樣。
   - `findRegex` 是 `/pattern/flags` 的字串：拆開後用 `new RegExp(pattern, flags)` 試編；丟錯就略過（報告附錯誤訊息的第一行）。
   - **可能很慢**：用簡單的檢查找巢狀的量詞（例：`(…+)+`、`(…*)*`、`(…+)*`、量詞底下有重疊的選項），找到就 `on: false`，報告「可能很慢，匯入成停用」。**不要**拿長字串實際去跑來量時間（同步的正則停不下來）；介面另外在 Worker 裡做匯入並設逾時（M7-ui-st）。
   - **HTML 介面**：替換字串符合 `/<\s*(script|style|div|span|html|body|iframe|link|img|table|details|button|svg)\b|javascript:|\son[a-z]+\s*=/i` 的，`on: false`，報告「前端美化，匯入但停用」（PROMPTS 2.6）。
   - `/(?!)/` 這種永遠比對不到的：照匯入，報告註明「空規則」。
   - SPreset 的 `RegexBinding` 和 `regex_scripts` 重複的（同 `id` 或同 `scriptName`）只匯一次。
6. **取樣與請求設定**（`sampling.ts`）。只放進 `block.sampling`，只套在寫正文（PROMPTS 2.6）。
   - `temperature`、`top_p`、`top_k`、`frequency_penalty`、`presence_penalty` 照搬；`openai_max_tokens` → `max_tokens`，夾在 1～128000。
   - `reasoning_effort`：`low`、`medium`、`high`、`max` 照搬；`min` → `low`；`auto` 或空 → 不設。
   - 報告「Anthropic 的現在的模型不收溫度、top_p、top_k，用這個預設接 Anthropic 時這三個不送」。
   - `squash_system_messages` 與 SPreset 的 `ChatSquash.enabled` → `squashSystem`。
   - `names_behavior`、`show_thoughts`、`function_calling`、`MacroNest`、`FixedPresetName` 與其他認不得的鍵：列進略過或「改用遊戲的做法」（`function_calling` → 遊戲自己的工具）。
7. **擴充與腳本**（`extensions.ts`）。
   - **腳本一律不執行，只數個數**。N ＝ `tavern_helper.scripts` 的個數，加上 SPreset 裡放程式碼的幾個位置中有字的：`ToolBindings` 的每一個工具、`OutputPreprocessing.script`、`FinalRequestProcessing.script`、`ChatSquash.squashed_post_script`。照位置數，**不看內容、不分種類、不管開關**。
   - 報告只有一條（N 是 0 時不寫）：`skipped` 裡 `{ what: 'script', why: '有 N 個腳本，未執行。' }`；`counts.scripts` 是 N。
   - `tavern_helper` 的其他鍵（`variables`……）與 SPreset 裡我們沒有對應的鍵（例：`LogUpload`、`ForcedPostProcessing`、`FixedPresetName`）：一起列進略過，只寫鍵名與「本遊戲沒有這個功能」，不讀它們的值。
   - SPreset 的 `MessageInjections` 有內容時：照意思變成 `{ depth }` 的條目（PROMPTS 2.6）；兩份樣本都是空的。
   - 其他不認得的擴充鍵：列名字。
   - **這些東西的原文不進 `StImportResult`**（只有鍵名與個數）。
8. **輸出清理的標籤**（`tags.ts`）。
   - 掃描開著的條目，找出要求模型輸出的 XML 樣子的標籤名（`<名字>` 與 `</名字>` 都出現的）。
   - 外殼（`game`、`content`、`story`、`main`、`text`、`body`、`正文`）→ `{ tag, mode: 'unwrap' }`（剝殼留內文）。
   - 其餘不在預設清單裡的 → `{ tag, mode: 'strip', on: true }`（整段剝掉；**暫定**）。PROMPTS 2.6 的「清完變空就退回原文」由執行的那一邊保證。
   - 內建的思考標籤清理（`think` 開頭的標籤，涵蓋 `think_nya`）在 M7-core-prompts 的預設裡，這裡不重複加。
   - 報告列出每一個標籤與它的處理，玩家可以在介面改。
9. **世界書**（`lore.ts`）：酒館世界書的 `entries` → `lore_entry` 的內容（M7-lore 的格式：關鍵字、常駐、順序、位置、`extensions.cpp` 預設值）。`age` 之類寫了未成年年齡的條目照 H5 的檢查擋下並報告。兩份樣本沒有世界書，用自己寫的最小檔測。
10. **對外的函式**（`studio/st/index.ts`）：`importSt(input): StImportResult`。純函式，不碰遊戲狀態，不讀時鐘以外的東西（匯入時間由呼叫的人傳）。

## 驗收條件

`engine/tests/studio/st/*.test.ts`：

- **單元**（自己寫的最小預設）：
  - `prompt_order` 的三種選法；不在順序裡的變成停用；marker 變成 `marker`；`front`／`late`／`depth` 的分法。
  - 單條超過 32,000 字被略過；整份超過 8 MB 不解析；巢狀超過 64 層截斷。
  - 預填：最後一條是 assistant 時放進 `prefill`；中間的 assistant 不動。
  - SPreset 的 menu、radio 標記變成 `group`；同組兩條開著只留一條；其他標記被拿掉、條目變空就停用。
  - 巨集：計數、認不得的警告、快取提醒（`front` 有 `random` 會警告，`late` 有不警告）、`getvar` 沒有 `setvar` 的警告。
  - 正則：`placement` 的對法；`/pattern/flags` 拆對；編不過的略過；巢狀量詞停用；HTML 替換停用；重複的只匯一次。
  - 取樣：`openai_max_tokens` 夾值、`reasoning_effort` 的對法。
  - 腳本：自己寫的最小預設放 2 個 tavern_helper 腳本、1 個 `ToolBindings` 工具、1 段 `FinalRequestProcessing`（其中一段寫了 `fetch('https://example.invalid/x')`）→ 報告只有一條「有 4 個腳本，未執行。」；**`StImportResult` 序列化之後找不到腳本的原文、網址、主機名稱**；報告裡沒有任何一條提到網址或主機。
  - 輸出標籤：外殼剝殼、其餘整段剝。
  - 不是 chat completion 預設的 JSON → `ok: false`。
  - 用 `vi.spyOn(globalThis, 'fetch')` 確認整個匯入沒有呼叫 `fetch`。
- **兩份樣本**（`it.skipIf` 檔案不在）：
  - Izumi：`counts.prompts` 236、`order` 201、`enabled` 63、`markers` 8、`notInOrder` 35、`late` 19（開著的）、`depth` 3（全部 `on: false`）、`tooBig` 0、`regex` 32、`regexOff`（檔案裡關著的）11、`regexHtml` 照第 5 項那條規則算（架構師數的是 16）、`scripts` 1（只有 tavern_helper 的一個；SPreset 的程式位置都是空的）；沒有 `prefill`；`sampling.effort` 是 medium；`sampling.max_tokens` 30000。
  - Meowssiah：`prompts` 56、用 `100001`、`order` 54、`enabled` 38、`notInOrder` 2、`tooBig` 1（「SPreset配置」）、`late` 22、`depth` 0、`regex` 8、`regexHtml` 4、`scripts` 5（tavern_helper 2、`ToolBindings` 1、`OutputPreprocessing` 1、`FinalRequestProcessing` 1）、`radioGroups` 4；沒有 `prefill`；`sampling.top_k` 64。
  - 兩份都沒有拋例外；每一條略過與警告都有 `why`。
  - 數字和上面不一樣時，先用 Python 或 node 直接數一次原檔，確定是程式錯還是這張表錯，回報裡寫清楚。
- `npx tsc --noEmit` 0 錯；分層檢查（studio 只 import core、shell 的對外匯出）通過。

## 完成時回報

- 改了哪些檔、測試的結果。
- 兩份樣本的匯入報告摘要（各類幾項）。
- 哪幾條正則編不過、哪幾條判成可能很慢。
- 和第 20 張的格式對不上、自己補了欄位的地方。
- 分開列出：暫定讀法、工單沒寫但做了的、和設計書不一致的、設計書要跟著改的（PROMPTS 2.6 的對應表要補 SPreset 標記、預填的判法、大小上限）。
