# M7-ui-workshop-a（第 25 張；cpp-ui；總指揮 2026-12-04）

- 目標：AiWorkshopScreen 從假資料（`ui/src/data/workshop.ts`）換成引擎的；畫面只做編排，規則全在引擎。
- 引擎介面：`engine/src/studio/prompts/`（第 23 張：`promptsCtx`、`buildPreview`、`previewView`、`comparePrompts`、`mergeNewDefaults`、`promptVarsView`、`checkPrompts`，清單見 dev/work/M7-plan.md 第 12 步的紀錄與 `engine/src/studio/prompts/index.ts`）；`game.prompts.use/defaults/defaultsAt/vars`；`sanitizePromptset`、`exportPromptset`（`engine/src/shell/ai/promptset.ts`）；預設資料 `@engine/data` 的 `PROMPT_DEFAULTS`。
- 規格：PROMPTS 2.1～2.7、2.9、2.10、2.14；UI.md 的 AI 工坊一節（grep「AI 工坊」）。
- 範圍：
  1. **任務頁**（2.3）：左邊任務樹（任務、文字槽、判讀），中間一個任務的段落（每段一個編輯框：role、framework、execution、negative……，看得到「預設」與「我改的」，可以恢復預設），硬規則的開關（H5 不出現在開關裡，只顯示一行「全員成年，固定、沒有開關」），文風、共用區塊、自訂條目（目標任務與位置）、正則與輸出清理。
  2. **任務鏈分頁**（2.4）：照引擎的鏈顯示每一步用到哪個任務，點進去到任務頁。
  3. **編輯與提示詞組**（2.6）：提示詞組存在瀏覽器（IndexedDB，比照 `ui/src/lib/packStore.ts`），可以新增、複製、改名、切換、刪除、匯入、匯出（匯出走 `exportPromptset`，金鑰與網址拿掉）；切換時呼叫 `game.prompts.use(raw)`，notes 顯示成提醒。
  4. **和預設比較**（2.7）：`comparePrompts` 的列，分組、四種狀態、衝突逐列選「我的／新的」、`mergeNewDefaults` 套用；樹上有衝突的標黃點。
  5. **預覽**（2.2、3.x）：`buildPreview` 的列（位置、來源、字數、快取斷點、成人區塊）、世界書每一條的狀態、預算條；可以切一般／成人路由。
  6. **變數字典與檢查**（2.9、2.10）：`promptVarsView`、`checkPrompts` 列在右欄，點一條跳到那一段。只提醒、不擋。
  7. 拿掉 `ui/src/data/workshop.ts` 的假資料（被引用的地方一起換掉）。
- 不做：試跑、用量、連線測試、`prompt_review`、路由與備用模型、世界書頁（第 26 張）。
- `ui/src/stores/engine.ts`：需要的話只加一個 `prompts` 物件（轉呼叫 `game.prompts` 與提示詞組切換），其餘放新的 `ui/src/stores/workshop.ts`。
- 不碰：`engine/**`（要引擎補的回報）。
- 驗收：自己寫 `ui/tests/workshop/M7-ui-workshop-a.test.ts`；`npx vitest run tests/workshop tests/editor tests/ai`；`npx vue-tsc --noEmit`；`npm run build`。不跑全套。截圖（1440 寬與 390 寬，scratchpad）：任務頁、比較、預覽。
