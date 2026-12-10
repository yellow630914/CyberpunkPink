# 0cf：固定的快速存檔格

來源：使用者 2026-12-10。快速存檔（F5）原本呼叫 `autosave()`，寫進最新的自動格；快速讀檔（F9）讀 `autos[0]`。所以快速存檔會被自動存檔輪替蓋掉，F9 也可能讀到自動存的那一格。

## 內容

1. 獨立的一格快速存檔：自己的儲存鍵 `cpp-engine-quicksave-v1`，不屬於 autos 輪替、也不佔手動格。F5／Ctrl+S 存進這格，F9 讀這格。自動存檔照舊輪替，互不影響。
2. 讀檔與存檔對話框的「存檔」分頁列出這一格（標「快速存檔」，顯示摘要與時間），可讀、可刪。
3. 快速格是空時 F9 提示「還沒有快速存檔。」，不退去讀自動格；狀態列的快速讀檔鈕同樣灰掉並說原因。
4. 舊存檔相容：舊使用者沒有這個鍵，讀不到就是空格，不搬移舊資料；壞掉的內容當作沒有。標題畫面的「繼續」把快速格也算進最新存檔的候選。
5. 匯出／匯入：現在只有「這一局」單檔匯出，沒有「全部存檔」的功能，所以沒有要併入的東西。
6. 同步 `ui/src/lib/keys.ts` 的快捷鍵說明、`docs/art/UI.md`（快捷鍵段與狀態列列）、`ui/README.md`。

## 範圍與限制

- 只動 `ui/`：`stores/saves.ts`、`SaveDialog.vue`、`StatusBar.vue`、`App.vue`、`TitleScreen.vue`、`lib/keys.ts`。不動 `ui/src/stores/engine.ts`、engine/。
- 組件只編排；存什麼、怎麼讀是 saves store 現有的做法（和手動格同一套 pack／loadRaw）。
- 測試：`ui/tests/fix/0cf-quick-save-slot.test.ts`，不變式 2870。`0bc-main-controls.test.ts` 裡舊的「快速存進自動格」一條改成新行為。

## 驗收

- 快速存後自動存檔連跑多次，快速格不被蓋；F9 讀快速格；空時有提示且不讀 autos；讀檔畫面列出快速格；沒有快速格的舊資料載入正常。
- `vue-tsc --noEmit`、相關 ui 測試、`python3 tools/docs/check.py` 0 個問題。
