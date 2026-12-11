# 0cy 第二階段 2A：測試預設世界改正式

> 基準 32f7bdc。分類與切單見 `dev/work/0cy-2-triage.md`；紅檔交接清單在該檔第七節。

## 一、做了什麼

- `ui/vite.config.ts`：拿掉 `test.env.VITE_WORLD_DEFAULT: 'demo'`（測試的預設世界就是正式基本世界）。
- `ui/src/stores/engine.ts`（本單唯一改動它的人）：
  - `build()` 預設 `demo=false, formal=true`；
  - `worldKind` 預設 `'formal'`；`demoOn` 初值 `false`；
  - `newGame` 的測試路徑明確傳 `formal=false`（核心包加測試自帶內容，維持原行為）；
  - 另外：只傳 `testProvider`（沒傳 `testContent`）也走這條測試路徑，內容當 `[]`（核心包加假服務商）。正式世界沒有假服務商，要 AI 假回應的測試只需傳 `testProvider`；這條路徑同樣不吃 `world` 參數。
- `ui/src/stores/game.ts`：墊底的局改成正式空局，仍是第 14 天 17:20、現金 3700，但不再放示意名冊（`demoChanges`），帳戶因此 4620 → 4320。
- 修好的測試：`src/stores/engine.fix|followups|test|whitebox|game.engine|repro`、`tests/chains/M7-chains-ui`、`tests/creation/M7-ui-creation-knobs`、`tests/fix/M4-fix-ui`、`tests/world/0cc-move-lag-3|M2-ui-world|M7-ui-gridmap-viewport`，以及 repro 固定檔三份。
- engine 端：`tests/features/M4-cyber-deck.test.ts`、`B030-curtain-enter-in-dive.test.ts` 檔頭註解改正（沒有示意包）。

## 二、沒動

- 示意程式、`data/demo`、`NewGameScreen` 的示意區塊（2D）；`lib/worldDefault.ts` 的 demo 分支（`VITE_WORLD_DEFAULT` 沒設就是 formal，分支留給 2D 刪）。
- ui/tests 裡要換夾具的檔（2B／2C），清單見 triage 第七節。

## 三、新不變式

沒有（待編號：無）。
