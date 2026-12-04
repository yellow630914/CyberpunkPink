# M7-image-providers（第 36 張；cpp-ui；總指揮 2026-12-04）

- 規格：dev/work/M7-plan.md 第 36 張那一列；PROMPTS 第 10 節（10.2 路由、10.4 服務、10.5 佇列、10.9 存圖）；dev/work/M7-image-core.md（引擎那一側的介面與給第 36 張的說明）；ADR 0024 D11。
- 驗收：`ui/tests/pending/M7-image-providers.test.ts`（架構師寫的，名字以它為準）全過後搬到 `ui/tests/ai/`。
- 範圍：
  1. `ui/src/ai/image/**`（新）：NovelAI（V4.5、圖生圖、局部重繪、分人物描述）、OpenAI 圖片（`openai` SDK；只當一般路由）、每家的能力表、錯誤分類（照 M7-ai-providers 的分類）、用注入的 `fetch`。ComfyUI 不做（第 39 張）。
  2. IndexedDB 存圖（上限、修剪）與佇列快照的存取。
  3. 設定的「生圖來源」：一般路由與成人路由各選一個來源；金鑰只存瀏覽器。
  4. `ui/src/stores/engine.ts`：建 Game 時注入生圖服務與存放；**順便**傳 `promptDefaults: PROMPT_DEFAULTS, promptHistory: PROMPT_HISTORY`（`@engine/data` 第 21 張剛匯出，現在介面還沒傳，AI 的請求用的是程式的退路文字）。這兩件是這張唯一要動 `stores/engine.ts` 的地方。
- 不碰：`engine/**`（要改就回報）。
- 驗收：上面的 pending 測試；`npx vitest run tests/ai tests/editor`；`npx vue-tsc --noEmit`；`npm run build`。不跑全套。完成後截一張設定的生圖來源頁（1440 寬，scratchpad）。
- H5：生圖服務照原樣送引擎組好的提示詞，不另外加、不另外刪詞（不做詞表檢查）。
