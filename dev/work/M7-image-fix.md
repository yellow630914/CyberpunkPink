# M7-image-fix（生圖核心的三個補丁；寫的人總指揮，2026-12-04）

- 交給：**cpp-architect**（opus）。改的是 shell 與 core/state。
- 背景：M7-image-core、M7-image-subjects 回報的問題。規格出處：PROMPTS 10.1、10.8、DATA 16、`dev/work/M7-image-core.md`、計畫第 35 張 M7-image-data 那一列。
- 要做的三件：
  1. **性別要經過成人過濾**（PROMPTS 10.8：性別、私處、器官是成人的事實，只在成人路由而且「身體的私密描寫」開著時進預處理與標籤對照）。現在 `SubjectSheet.sex` 是頂層欄位，`sheetView`／`sheetForAi` 不過濾。改成一般路由或篩選關掉時拿掉 `sex`（或把它改成標 adult 的事實，你選一個寫法），並更新 `engine/tests/features/M7-image-subjects.test.ts` 裡要求 `sheet.sex` 有值的那條（改成在成人路由下有值、一般路由沒有）。
  2. **預設從資料讀**：讓第 35 張 M7-image-data 能把標籤對照、畫風、負面提示詞、微調預設、尺寸預設寫在 `engine/data/image/**` 的 JSON，引擎照它當預設。現在預設寫死在 `shell/image/prompts.ts`。照分層規則決定怎麼接（例如 `Game` 選項或 data 包的一種內容），程式裡的現值留作沒有資料時的退路。寫一份 `engine/data/image/README.md` 說明每個檔的格式，給 cpp-data 照寫，並留 pending 測試 `engine/tests/pending/M7-image-data.test.ts`。
     - **硬性**：預設資料與預設負面提示詞**不准有任何年齡類、未成年類的詞**；年齡段標籤（`tags.age`）的預設保持空的。H5 常數照舊接在系統提示最後、沒有開關。
  3. **局的 id**：`GameState` 加開局時產生的局 id（用遊戲自己的 rng 或開局參數產生，不用 Math.random），`runOf` 改用它；舊存檔沒有時退回 `String(state.rng.seed)`。
- 可以改的路徑：`engine/src/shell/image/**`、`engine/src/shell/game.ts`、`engine/src/core/state/**`（只為局 id）、`engine/data/image/README.md`（新）、相關測試、`dev/invariants.md`、`dev/adr/0024`（文末補記）。
- 不可以做的事：不改 `features/**`（測試檔除外）、`ui/`、`docs/`、`engine/data/schemas/**`（另一張工單在寫）、`engine/data/` 其他資料。不 commit、不 git stash。
- 不變式：1416～1420（不用的空著，回報時說）。
- 驗收：`npx tsc --noEmit` 0 錯；`tests/shell/M7-image-core.test.ts`、`tests/features/M7-image-subjects.test.ts`、`tests/core`、`tests/smoke/invariants-doc.test.ts` 綠；存檔讀檔相關測試綠。回報設計書要跟著改的地方。
