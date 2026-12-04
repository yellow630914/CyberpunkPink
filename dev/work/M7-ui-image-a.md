# M7-ui-image-a（第 37 張；cpp-ui；總指揮 2026-12-04）

- 目標：AI 工坊的生圖分頁接引擎；佇列面板。
- 引擎介面：`dev/work/M7-image-core.md`（`Game.images`：預處理、分鏡、佇列的狀態、取消、重試、調順序、暫停與繼續、`restore`、`stale`、`defaults`）；`engine/data/image/**`（`IMAGE_DEFAULTS`，已由 stores/engine.ts 傳入）；`dev/work/M7-image-providers.md`（第 36 張：來源、能力表、佇列快照 `restoreImageQueue`）；提示詞組裡生圖的兩個任務（`image_prompt`、`storyboard`，工坊任務頁已列）。
- 規格：PROMPTS 第 10 節（10.1 分頁裡有什麼、10.2 路由、10.3 兩個任務、10.5 佇列、10.6 版本與微調）；ADR 0024 D11；UI.md 的生圖相關段落。
- 範圍：
  1. **生圖分頁**（取代 `ImagePane.vue` 的舊示意）：預處理與分鏡的規則（連到任務頁的那兩個任務）、畫風、標籤對照、負面提示詞、微調的預設、尺寸（都照引擎的預設＋提示詞組的覆寫顯示與編輯）、路由唯讀（指到設定的生圖來源）、「用主角試預處理」（回組好的提示詞，不送生圖）。
  2. **佇列面板**：每張的狀態、進度、取消、重試、拖曳調順序、暫停與繼續全部；讀檔或開啟時「上次有 N 張沒畫完」→「繼續」「全部丟掉」。
  3. 拿掉 `ui/src/lib/lorebook.ts` 的 `IMAGE_DEFAULTS` 與假資料的 `LOCKED_NEGATIVE`（引用處一起換）；`lorebook.ts` 只剩 `lineDiff` 的話一起改用引擎的 `diffLines` 並刪檔。
- **最高準則**（dev/project.md）：不做審核。介面不加任何詞的檢查、不鎖負面提示詞；只顯示引擎給的東西。H5 照引擎現有的三處，不在介面另加。
- `ui/src/stores/engine.ts` 只加 `images` 物件裡需要的轉呼叫。不碰 `engine/**`（要補的回報）。
- 驗收：自己寫 `ui/tests/image/M7-ui-image-a.test.ts`（真引擎＋假的生圖服務）；`npx vitest run tests/image tests/ai tests/workshop`；`npx vue-tsc --noEmit`；`npm run build`；分層冒煙 `engine/tests/smoke/m5-layers.test.ts`。不跑全套。截圖用 Playwright（`require('playwright')`，chromium 已裝，用 `page.setContent` 或 `file://` 開 `dist`，不要起本機伺服器）；拍不成就在回報說明，不繞過。
