# M7-ui-editor-io（世界包存在瀏覽器、匯入匯出、開新局選包、載入報告；寫的人總指揮，2026-12-04；計畫第 18 張）

- 交給：**cpp-ui**（M）。
- 目標：讓玩家做的世界包能存下來、匯入匯出、在開新局時選用，載入失敗的項目看得到。
- 規格出處：UI 15.2（「匯入與匯出」分頁）、**UI 15.3（開新局選世界包）**；DATA 第 15 節（格式、疊法、逐筆剔除與連鎖剔除、來源索引、載入報告、存檔記包）；dev/adr/0024 D2；引擎：`engine/src/studio/world/io.ts`（`parsePackJson`、`readPack`、`packToJson`、`exportPack`）、`shell/packs.ts`、`Game.setPacks`、`game.loadReport`；`dev/invariants.md` 1382～1391（世界包）、1437（匯入匯出）。
- 要做的：
  1. **存在瀏覽器**：玩家的世界包存在 IndexedDB（照現有的存放寫法，localStorage 只放清單時可以），編輯器的玩家包從這裡讀寫（取代第 17 張的記憶體版本）；可以建新包、改名、刪除、切換正在編的包。
  2. **匯入與匯出分頁**：匯入 JSON 檔（`parsePackJson`／`readPack`，問題照 stage 列出，不崩）；匯出整包（`exportPack`，有錯的筆列出、照樣可以匯出）。
  3. **開新局選包**：照 UI 15.3，開新局第一頁多一個「世界」頁，預設只有內建的世界；選了包就用 `Game.setPacks`（或開局參數）疊上，顯示載入報告（每個包幾筆、被剔除的筆與原因、警告）。存檔記了包的，讀檔時對不上的包要提醒（照 DATA 15.5）。
  4. **失效的項目**：讀檔或開局時被剔除的內容，照 DATA 15.5 在畫面上列出。
  5. **順手接上兩件引擎已經做好的**：
     - 建 Game 時加 `imageDefaults: IMAGE_DEFAULTS`（engine/data 匯出）。
     - 開新局時由介面產生一個局 id 傳給 `Game.newGame({ seed, run })`（英數、底線、連字號，1～64 字；用介面自己的亂數，例如 crypto.getRandomValues），讓同一個種子的兩局圖片分開。
- 可以改的路徑：`ui/src/stores/editor.ts`、`ui/src/stores/engine.ts`（只為選包、imageDefaults、run）、`ui/src/screens/WorldEditorScreen.vue`、`ui/src/components/editor/**`、開新局的畫面與元件（`ui/src/screens/NewGameScreen.vue` 等）、`ui/src/lib/` 新增世界包存放的檔、`ui/tests/**`、`ui/README.md`。
- 不可以做的事：不改 `engine/**`、`docs/`；需要引擎補的寫進回報。不 commit、不 git stash。
- 不變式：不加。
- 驗收：
  - ui 測試涵蓋：存放的讀寫與刪除、匯入壞檔不崩並列出問題、匯出、開新局選包後載入報告正確、run 有帶進去、imageDefaults 有接。
  - `npx vue-tsc --noEmit` 0 錯；相關測試綠；`npm run build` 成功。
  - Playwright 截圖（匯入匯出分頁、開新局的世界頁、載入報告）放 scratchpad，回報檔名。
