# M7-ui-editor（世界編輯器的畫面換成引擎的；寫的人總指揮，2026-12-04；計畫第 17 張）

- 交給：**cpp-ui**（L）。
- 目標：`ui/src/screens/WorldEditorScreen.vue` 從假資料換成引擎：清單、表單與 JSON、檢查欄、用在哪、⌘K 搜尋、差異與還原。介面只做編排，不判規則。
- 規格出處：
  - UI 15.2（15.2.1 頁簽與清單、15.2.2 十類與種類、15.2.3 檢查、用在哪、表單怎麼從欄位表產生、條件欄位、可以清成 null）；示意頁 `docs/mockups/world-editor.html`（分類以 UI 15.2 為準）。
  - DATA 1.3（欄位表、widget 13 種、條件）。
  - 引擎介面（全部從 `engine/src` 根匯出）：`dev/work/M7-plan.md` 第 7 節「M7-studio-world 完成」與 `dev/invariants.md` 1428～1437；`engine/src/studio/world/**`、`engine/src/studio/schema/**`（`formModel`、`FormField`、`whenHolds`、`whenText`）。
  - `WorldContext { tables: FIELD_TABLES, features: allFeatures(), builtin: [RULES_PACK, BASE_PACK], packs }`。
- 要做的：
  1. **頁簽**：一級「內容」「匯入與匯出」（匯入與匯出這一張只放占位，第 18 張做）；二級十類（`tabCounts`，紅點用 errors）；三級種類；「全部／只看這個世界包／只看有錯的」。沒有欄位表的種類（PENDING）顯示「之後」或只給 JSON 檢視，照 D9。
  2. **清單**：`listEntries`，一次 50 筆，分組（區、勢力、等級，`groupable` 有才給）。
  3. **編輯區**：表單（照 `formModel` 畫 13 種元件，含 toggle、group、條件欄位藏起來與條件必填、清成空、唯讀往下傳）與 JSON 兩種；「存下來」（`putEntry`）、「還原」（`dropEntry` 或 `revertField`）、「複製一份」（`copyEntry`）、「新增」（`newEntry`）。打字時用 `checkEntryQuick`，按存下來才 `checkEntryInPack`。有錯也可以存。
  4. **右欄**：檢查分「這一件」與「這個世界包的其他地方」；「用在哪」（`buildUsage`／`usageOf`：讀什麼、寫什麼、誰引用我、later、feed、讀了卻沒人寫的旗標）；差異（`diffAgainstBase`，逐欄還原）。
  5. **⌘K**：`searchWorld`，跳到那一筆。
  6. 玩家的包這一張先放在記憶體（一個空的玩家包）；存在瀏覽器、匯入匯出、開新局選包是第 18 張。
  7. 刪掉 `ui/src/lib/schemas.ts` 的假欄位表與用到它的地方。
- 可以改的路徑：`ui/src/screens/WorldEditorScreen.vue`、`ui/src/components/editor/**`（新）、`ui/src/stores/editor.ts`（新）、`ui/src/lib/schemas.ts`（刪）、`ui/tests/**`（新增或改編輯器相關的）、`ui/README.md`（編輯器一節）。
- 不可以做的事：不改 `engine/**`、`docs/`、`ui/src/stores/engine.ts`（需要引擎的東西直接從 engine 匯入純函式）。不 commit、不 git stash。
- 不變式：不加（介面的行為寫進 ui 測試）。
- 驗收：
  - ui 的單元測試涵蓋：頁簽筆數、清單分頁與分組、表單產生（含條件欄位與清成空）、存下來後清單狀態變成覆寫、還原、複製、⌘K、用在哪顯示。
  - `npx vue-tsc --noEmit` 0 錯；編輯器相關測試綠；`npm run build` 成功。
  - 用 Playwright 開編輯器截幾張圖（清單、表單、JSON、檢查欄、⌘K）放 scratchpad，回報檔名。
  - 回報：和規格不同、暫定的讀法、需要引擎補的介面（不要自己改引擎）。
