# M7-studio-trial（第 24 張；cpp-feature；總指揮 2026-12-04）

- 介面來源：`dev/work/M7-core-prompts.md`「第 23 張、第 24 張」一節（`game.prompts.recent(task?)`、`game.prompts.trial(task, input, { promptset, adult, signal })`，請求的 `meta.chain` 是 `trial`）；`engine/src/studio/prompts/`（第 23 張剛做好的 `promptsCtx`、`buildPreview`，沿用、不重寫）；`dev/work/M7-ai-core.md`（錯誤分類、備用模型、`listModels`）。
- 規格：PROMPTS 2.8（試跑）、2.10（`prompt_review`）、2.11（用量統計）、2.13 的連線測試那一列、5.11（`connection_test`、`prompt_review`）。
- 範圍：
  1. **試跑**（`studio/prompts/trial.ts`）：列出最近五樓可以重跑的輸入；用目前編輯中的提示詞組重跑一次，回「這次的請求、回答、檢查結果、和原本那次的差別」；可以取消（`signal`）；試跑不改遊戲狀態、不寫存檔。
  2. **用量統計**（`studio/prompts/usage.ts`）：從請求紀錄（引擎現有的用量欄位；試跑另外標）彙整成每個任務、每個來源與模型、每天的次數、輸入與輸出 token、快取命中、失敗與重試；純函式，資料由外面傳進來（存在瀏覽器的是介面的事）。
  3. **`connection_test`**：三項（一般文字、結構化輸出、工具調用），不經任務佇列、不算用量、不重試、不換備用；不支援的項目回「不支援」；每項最多 60 秒（逾時算 `timeout`）；回 ✓／✕、毫秒、錯誤句、實際回答的模型。放在 `shell/ai` 還是 studio 照分層規則決定；要動 `shell/ai` 只能新增檔案，不改 `compose.ts`、`tasks.ts`，必要時回報給架構師。
  4. **`prompt_review`**：工具類任務，讀玩家改過的塊與它們的預設，交出一列建議（哪一塊、哪一段、問題、建議怎麼改）；只建議、不擋、不改；不在任何任務鏈上。預設的提示詞文字加在 `engine/data/prompts/tasks/prompt_review.json`（照 README 的格式，標暫定）。**不做詞表檢查**：建議只談矛盾、模糊、互相打架，不談用詞是否「合適」。
- 不碰：`ui/`、`core/**`。
- 驗收：自己寫 `engine/tests/studio/M7-studio-trial.test.ts`（用 `FakeProvider`）；`npx vitest run tests/studio tests/shell/M7-core-prompts.test.ts tests/data/M7-prompt-data.test.ts`；`npx tsc --noEmit`；分層檢查。不跑全套。不變式 1464～1468，自己寫進 `dev/invariants.md`（新的一節，照前面幾節的格式）。
