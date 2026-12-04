# M7-ui-st（第 29 張；cpp-ui；2026-12-04）

- 目標：AI 工坊接上酒館（SillyTavern）預設與世界書的匯入：在 Worker 裡匯入（有逾時）、匯入報告、條目的開關與 radio 分組、整份預設的開關；預覽標出「照不收預填排」與這一次送了哪些條目。
- 前置：第 27 張 M7-st-import（`importSt`、`applyStImport`）、第 28 張 M7-st-chat（`setStEntry`、`setStImported`、`readImported`、預覽的 `st.*` 塊；`dev/work/M7-st-chat.md` 最後一節）。
- 規格出處：PROMPTS 2.6（匯入的視窗頂端那段話、報告、上限、「腳本一律不執行、不偵測、不分類」）、UI 15.5（本張補）。
- **最高準則（使用者原話）**：「不要因為審核，處理任何玩家匯入的東西。除了已經做好的幾個年齡限制，我們自己不進行審核」。介面不加任何內容檢查、詞表，也不寫警告內容的文字；匯入的東西原樣顯示、原樣用。報告的內容全是引擎給的，介面不增減。
- **不寫規則**：radio 只用 `setStEntry`、整份開關只用 `setStImported`、放進提示詞組只用 `applyStImport`、報告與計數讀 `StImportResult`、預覽讀 `game.prompts.preview`（`composed.st`、`composed.blocks[i].role`）。

## 範圍

1. **匯入（`lib/stImport.ts`、`lib/stImport.worker.ts`）**
   - `importSt` 在 module Worker 裡跑（`new Worker(new URL('./stImport.worker.ts', import.meta.url), { type: 'module' })`；`vite.config.ts` 的 `worker.format` 設 `'es'`）。主執行緒不跑匯入。
   - 逾時 `ST_IMPORT_TIMEOUT_MS = 10_000`（常數；**暫定**，規格書沒寫秒數，計畫表的 10 秒沒有出處，等使用者）。逾時就 `terminate()`、丟掉晚到的回答、回「超過 N 秒沒有完成」；沒有任何東西放進提示詞組。
   - `runStImport(input, { timeoutMs?, make? })` 回 `{ kind: 'ok', result } | { kind: 'timeout', ms } | { kind: 'error', why } | { kind: 'unsupported' }`；`make` 是測試用的假 Worker 工廠；沒有 `Worker` 時 `unsupported`（不在主執行緒補跑）。
   - Worker 檔不用 `eval`、`new Function`、`import()`、`fetch`、`XMLHttpRequest`、`WebSocket`；只收 `{ file, text, at }`、只回 `StImportResult`。
   - 選檔時檔案超過 `ST_LIMITS.fileBytes`（引擎的常數）就不讀進記憶體，直接說明（引擎對文字也有同一個上限）。
2. **工坊的位置**：共用的提示詞頁多一個分頁「酒館預設」（`SharedSub` 加 `st`；`components/workshop/StPanel.vue`）。提示詞組頁（`SetsPage.vue`）的那句「第 28 張補」換成指到這裡。
3. **匯入視窗的流程**（`StPanel.vue`，store 在 `stores/workshop.ts`）：
   - 頂端固定顯示 PROMPTS 2.6 那段話，按「我知道了」才出現選檔與貼上（`ws.stAck`；每次開瀏覽器工坊重來）。
   - 選檔或貼上 → 執行中的提示（可以取消）→ 報告。**報告出來之前不動草稿**；按「放進這一組」才 `applyStImport` 進草稿（`ws.stApply()`；這一組已經有匯入時，提醒「會換掉『X』」，不擋），之後照工坊慣例按「存下來」。世界書檔（`kind: 'worldbook'`）按鈕寫「放進世界書」。
   - `result.ok` 是 false 時只顯示報告（原因），沒有放進去的按鈕。
4. **匯入報告**（逐項讀 `result.report`）：「照原樣」「改用遊戲的做法」「略過」「提醒」四段，每項 `what`、`name`、`why`；腳本只有引擎給的那一條「有 N 個腳本，未執行。」（只顯示 `why`，不列別的）；`counts` 的重點數字一行；快取的提醒（引擎寫在 `warnings`，說前段條目有每次都不同的巨集）照樣顯示、不擋。
   - **一律當跳脫過的文字**：條目文字、正則的替換字串與查找字串、報告裡的名字與原因都用文字插值或 `value` 屬性；整個 `ui/src` 不得出現 `v-html`、`innerHTML`、`insertAdjacentHTML`。替換字串太長（超過 400 字）預設折起來，按「展開」才看全文。
   - 正則清單：名字、開著／停用、作用範圍，替換字串（文字）。
5. **條目清單與開關**（匯入之後，讀 `Promptset.imported`；`lib/stView.ts` 只整理）：
   - 頂端：預設名字、整份開關（`setStImported`）、條目數與開著幾條、取樣摘要、有沒有預填；整份關著時文字說明「寫正文的請求和沒有匯入一樣」。
   - 每條一列：名字、角色（system／user／assistant）、位置（前段、聊天紀錄之後、深度 N）、字數、開關；槽位（`marker`）標「由遊戲提供」，沒有文字可看，**開關照樣有**（聊天紀錄槽位開著才帶對話紀錄，PROMPTS 2.6）。條目文字可展開看（文字、不改）。
   - 分組：連續的同組條目放進一個框，標「單選」（radio；`group.exclusive`）或「可複選」（menu）；單選的列用 `role="radio"`，按下去呼叫 `setStEntry`，同組其他條由引擎關掉；介面不自己判。
   - 前段有每次都不同的巨集（引擎的 `scanStMacros`、`ST_VOLATILE_MACROS`）的條目，列上標一句「每次請求不同，會讓快取失效」；只提醒，不擋。
6. **預覽**（`PreviewPane.vue`）：請求裡有匯入的塊（`composed.st`）時：
   - 標明「預覽照『不收預填』排」（預填那一段排在本次要求的最後；`composed.st.prefill` 有字時另說有預填）。
   - 「這一次送了哪些條目」：`composed.st.system` 與 `before` 裡 `st.entry:<id>` 的塊，用條目的名字；對話紀錄幾則。
   - 每一塊標角色（`composed.blocks[i].role`）；來源用引擎的 `sourceLabel`（匯入的酒館預設、對話紀錄）。
   - 檢查的跳轉：`jumpOf` 對 `imported` 開頭的路徑跳到「酒館預設」。
7. **版面**：手機（390）與桌機（1440）都要能用；色彩、間距、斷點用 `styles/tokens.css` 的代幣；新樣式放 `styles/workshop.css`，不寫死色碼。

## 不做

- 條目文字的編輯（PROMPTS 2.6 說可以改內容；這一張只做開關與看，編輯另開）。
- 拿掉整份匯入的按鈕（要換就重新匯入覆蓋，或切到另一組；PROMPTS 2.6）。
- 報告不存進提示詞組（重新整理就沒了；條目清單的快取提醒是從存下來的條目重算的）。
- 不碰 `engine/**`、不做服務商。

## 驗收

- `ui/tests/st/M7-ui-st.test.ts`（原本在 tests/pending，已搬）：Worker 的逾時與錯誤、store 的流程、報告與條目的畫面（伺服器端渲染）、HTML 與腳本當文字、預覽的標示、原始碼掃描（沒有 `v-html`、色碼、`eval`）、兩份樣本（`it.skipIf` 檔案不在）。
- `npx vitest run tests/st tests/workshop tests/editor`、`npx vue-tsc --noEmit`、`python3 tools/docs/check.py`。不跑全套。
- 截圖（1440 與 390，deviceScaleFactor 1）：匯入前、報告、條目清單（含單選分組）、預覽。

## 完成時回報

- 暫定與等使用者：逾時秒數（10 秒）、檔案大小的預擋、條目文字的編輯、快取提醒的算法（介面用引擎的巨集掃描重算；建議引擎給 `stVolatileEntries`）。

## 做完的介面（填）

見 `dev/work/M7-ui-st.md` 回報與 `ui/README.md`「酒館預設（M7-ui-st）」。
