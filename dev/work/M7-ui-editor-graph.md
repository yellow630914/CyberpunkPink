# M7-ui-editor-graph（第 19 張；cpp-ui；總指揮 2026-12-04）

- 規格：UI.md 15.2（15.2.2 各種類的表、15.2.3「用在哪」的範圍與 `later`／`feed`）、1165 行附近「事件和任務點的動態欄位」；DATA 第 4 節（`feed`）、`later` 的格式；MEDIA 13.2；NPC_SYSTEM 第 9 節（NPC 的日子，`npc_life`）。
- 引擎那一半已做（不改引擎）：`engine/src/studio/world/usage.ts`（`buildUsage`、`usageOf`：旗標、計數器、引用、誰引用我、`later` 與 `feed` 的列）、`studio/schema` 的表單模型。
- 範圍（`ui/` 的世界編輯器，元件只做編排）：
  1. **用在哪的圖**：右欄「用在哪」多一個圖的檢視（這一筆在中間，讀／寫的旗標與計數器、引用與誰引用我在兩側；點一個節點跳到那一筆或篩出同一個旗標的所有筆）。用 SVG 自己畫，不加圖表套件。
  2. **計數器分頁**：一個頁簽列出整個世界的計數器：誰寫、誰讀、上下限（若有），沒有地方寫的標提醒。
  3. **事件與任務點的 `feed`／`later` 欄位**：表單裡這兩個欄位用專用元件（一列一則：發文的人、身分、底稿、幾小時後；`later` 的時間、對象 NPC、長出的事件、旗標、近況句、條件、每幾天重排），取代現在的 JSON 格子；格式照欄位表。
  4. **NPC 的日子**：`npc_life` 種類的表單（池子的列、權重、`intimate` 標記、解鎖的旗標）用列表元件；右欄列出哪些 NPC 會擲到這一列。
- 不碰：`engine/**`（需要引擎補介面就回報，不自己改）；`ui/src/stores/engine.ts`。
- 驗收：自己寫 `ui/tests/editor/M7-ui-editor-graph.test.ts`；`npx vitest run tests/editor`；`npx vue-tsc --noEmit`；`npm run build`。不跑全套。截圖（1440 寬，scratchpad）：用在哪的圖、計數器頁、一筆事件的 feed／later。
