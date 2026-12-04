# M7-ui-workshop-b（第 26 張；cpp-ui；總指揮 2026-12-04）

- 目標：AI 工坊的後半接引擎；拿掉剩下的假資料。
- 引擎介面（都從 `@engine/src`）：
  - 試跑：`trialSources`、`runTrial`、`diffTrial`、`diffLines`（第 24 張；`engine/src/studio/prompts/trial.ts`）。
  - 用量：`usageRecordsOf`、`summarizeUsage`、`pruneUsage`、`USAGE_KEEP_DAYS`（`usage.ts`）；紀錄存在瀏覽器（IndexedDB，比照 `ui/src/lib/promptStore.ts`），每次 AI 請求的 outcome 收一筆。
  - 連線測試：`runConnectionTest`、`connectionView`（`connection.ts`）。
  - 請 AI 看一下：`reviewInputOf`、`runPromptReview`（走 `game.prompts.run`，鏈 `review`）。
  - 世界書：`lore_entry` 內容（世界包）、`Promptset.lore` 的 overrides／added（`engine/src/features/lore/README.md`）、預覽的世界書狀態（`buildPreview` 的 `lore`）。
  - 路由與備用模型：`dev/work/M7-ai-core.md`、`dev/work/M7-ai-providers.md`（每個任務的來源、備用、參數）；設定裡的 AI 來源（`ModelSourceEditor`）已存在。
- 規格：PROMPTS 2.8（試跑）、2.10（請 AI 看一下）、2.11（用量）、2.13（模型與路由、連線測試）、第 9 節（世界書頁）；UI.md 的 AI 工坊一節。
- 範圍：
  1. **模型與路由頁**：每個任務選來源與備用、參數（照 M7-ai-core 的欄位）；連線測試三項的結果列。
  2. **試跑**：任務頁加「試跑」：選最近五樓或樣本、用編輯中的提示詞組跑、看請求、回答、檢查、和原本的差別；可取消。
  3. **用量**：分頁顯示 `summarizeUsage` 的三種彙整與提示；範圍切換（這一局、這週、全部）；保留 30 天。
  4. **請 AI 看一下**：檢查欄加按鈕，結果一列一條，點了跳到那一段。
  5. **世界書頁**：取代 `LorePane.vue` 的舊示意：列出世界裡的 `lore_entry`（內建與世界包）與提示詞組的 overrides／added；每條可開關、改方式、改關鍵字與內容（寫進提示詞組，不改世界包）、新增；顯示預覽時的狀態與字數、預算。拿掉 `ui/src/lib/lorebook.ts` 的 `LORE_DEFAULTS`（被引用的地方一起換）。
  6. `LogPane.vue` 的紀錄與回報照現況保留，只把自動重試的設定接到引擎的設定（若有）。
- 不做：生圖分頁（第 37 張；`ImagePane.vue` 與 `lorebook.ts` 的 `IMAGE_DEFAULTS` 先不動）、酒館匯入畫面（第 29 張）。
- `ui/src/stores/engine.ts` 只在 `prompts` 物件裡加轉呼叫；其餘放 `ui/src/stores/workshop.ts`。
- 不碰 `engine/**`（要補的回報）。
- 驗收：自己寫 `ui/tests/workshop/M7-ui-workshop-b.test.ts`；`npx vitest run tests/workshop tests/editor tests/ai`；`npx vue-tsc --noEmit`；`npm run build`；分層冒煙 `engine/tests/smoke/m5-layers.test.ts`（介面只從允許的入口 import）。不跑全套。截圖（1440 與 390，scratchpad）：路由、試跑、用量、世界書。
