# 0dz：建角畫面的舊固定句拿掉

來源：dev/待修清單.md 0dz；dev/work/0dr-opening-anchor-merged.md 第五節。執行：cpp-ui。不變式：2929。

- 狀態：完成（待總指揮驗收、提交）
- 改的路徑：`ui/src/screens/NewGameScreen.vue`（`start()` 拿掉一行 `g.addLog`）、`ui/tests/fix/0dr-opening-anchor-merged.test.ts`（只改說明）、`ui/tests/fix/0dz-creation-legacy-line.test.ts`（新）。沒有動 `ui/src/stores/engine.ts`、沒有動引擎。

## 做了什麼
1. 拿掉 `start()` 在 `e.newGame` 成功後交的「名字，年齡 歲，出身的 line。故事從出身的 home 開始。」（`ui.legacy`，帶正文）。理由：建角那一份報告的摘要（引擎：「露的故事從蜂巢開始。」）已涵蓋；AI 開時開場白又重複一次，而且這一則是 written（有插圖與續寫鈕），地點填的是出身 home 的名字而不是設施 id。
2. 紀錄第一屏：AI 關時第一則是建角那一份，摘要「某某的故事從某出身開始。」交代主角與起點；AI 開時錨的摘要加上開場白正文。兩種都有測試。年齡與出身的一句 line 不再出現在紀錄裡，角色頁仍有。
3. `useGame().addLog` 其他使用者不動：`stores/game.ts` 的收回備用一句（rollback，快照沒有引擎存檔時），以及測試（game.engine、engine.picks.whitebox、lib/save）。建角畫面是唯一一處非備用的正常呼叫。
4. 既有測試：0dr 的「固定句」三條測的是 `textInfo` 對「帶正文、沒有任務鏈的 ui.legacy」的規則（收回備用路徑還會產生這種報告），保留，改成直接呼叫 addLog，說明與標題不再說是建角畫面交的。
5. 設計書（docs/art/UI.md、ui/README.md、dev/project.md）沒有寫這句，不需改。

## 測試
`ui/tests/fix/0dz-creation-legacy-line.test.ts`：原始碼沒有 `.addLog(`與固定句；AI 關、AI 開兩種開局後沒有 `ui.legacy`，第一屏有建角摘要（與開場白正文）。

## 回報
沒有發現 ui/ 裡要搬進引擎的規則。
