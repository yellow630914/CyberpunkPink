# 0hq：≡ 選單照裁決（原 0fc）

- 做的人：cpp-ui。日期 2026-12-11。
- 出處：docs/log/DECISIONS.md 2026-12-10（工單 0fc）：「≡ 選單只留玩家用的：存讀檔、設定、帳單、備忘錄、回標題。現實戰鬥、內海戰鬥、成人場景、牆外只從遊戲裡走進去，選單不列；世界編輯器、AI 工坊移到標題畫面。」盤點報告 dev/reports/review-old-queue.md 的 0fc 節。

## 工單

1. 選單移除整段「全頁」清單（含開發模式下列出的戰鬥、場景等跳頁，以及開新局、世界編輯器、AI 工坊、主畫面）。
2. 選單的對話框只留設定、讀檔與存檔、每週帳單、備忘錄；加「回標題」。「待處理」拿掉（鈴鐺本來就有）。「回退一步」保留（玩家功能，裁決沒點名，見下「給總指揮」）。
3. 標題畫面補「AI 工坊」入口（世界編輯器本來就在）。
4. 路由與 FULL_PAGES 清單不動，`dev` 標記保留（0cy 才刪）；只是選單不再讀它。
5. 沒有玩家規則被搬動；選單只是編排。

## 工作紀錄

- `ui/src/components/StatusBar.vue`：去掉 FULL_PAGES、menuPages、devPagesOn 的引用與「全頁」區；`go()` 換成 `toTitle()`；對話框清單拿掉待處理；新增 `data-menu-title` 的「回標題」。
- `ui/src/screens/TitleScreen.vue`：加 `data-workshop` 的「AI 工坊」。
- `ui/src/lib/entry.ts`：刪 `menuPages`、`devPagesOn`（沒有別處用）；`ui/src/env.d.ts` 刪 `VITE_DEV_PAGES`。
- `ui/src/lib/fullPages.ts`：註解改寫。
- `ui/README.md`：右上選單那一條改寫。
- 測試：`ui/tests/flow/0ap-ui-flow.test.ts` 的 U20 整組改寫（原本測 menuPages／devPagesOn，函式已刪）：現在檢查選單原始碼不含全頁清單與開發頁名稱、選單項目、dev 路由仍在 FULL_PAGES、標題有編輯器與工坊。其他測試沒有依賴選單項目（0bc-main-controls 只看存讀檔按鈕在選單之前，不受影響）。
- 新不變式3093：右上選單任何模式都不列整頁跳轉；世界編輯器與 AI 工坊從標題進。

## 給總指揮

- 回退一步我保留在選單；若要嚴格照裁決五項，刪掉 StatusBar 那個 template 即可（測試要跟著改）。
- 選單現在在標題畫面以外的 bare 頁（開新局、編輯器、工坊）也有「回標題」；標題畫面本身沒有狀態列。
- 0cy 做時：`dev` 欄位與那幾個路由可整批刪，選單這邊不必再改。
- Esc 在沒有視窗時開選單（App.vue）仍在，裁決沒提；選單現在只有玩家項目，所以不再有問題。

## 驗證

- vitest：tests/flow/0ap-ui-flow.test.ts、tests/fix/0bc-main-controls.test.ts、tests/creation/M7-fix-creation-start.test.ts 通過（42 項）。
- vue-tsc、docs check 見交回簡報。
