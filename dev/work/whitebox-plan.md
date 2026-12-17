# 完整白箱測試的計畫（使用者 2026-12-16 排在測試分類之後）

由總指揮分派 cpp-tester-whitebox 子代理執行，不交給測試 session（測試 session 只做真 AI 的玩家路徑）。每批最多 4 個子代理，各自在手動建的 worktree 裡做，交回後由總指揮驗證、編不變式、提交。

## 目標

找出引擎 `engine/src` 裡沒走到的分支、條件組合與錯誤路徑，補測試；測到真的錯就修（小修照修，大的記進待修清單等使用者決定）。不追覆蓋率數字，目標是**會壞的地方有測試守著**。

## 準備（第 0 步）

1. 加 `@vitest/coverage-v8`（engine 的 devDependency），`npm run test:nightly -- --coverage` 產出每個檔的分支覆蓋率。
2. 跑一次全套覆蓋率（只這一次，在背景跑），把結果存成 `dev/reports/whitebox/coverage-0.md`：每個 feature 資料夾的分支覆蓋率、沒走到的分支數，由低到高排。

## 分批（照風險，不照字母）

| 批 | 範圍 | 為什麼先做 |
|---|---|---|
| 1 | `core/`（kernel、state、grid、rules、action） | 所有功能都踩在上面；最近改過視野（3704）與門（3711） |
| 2 | `fixer`、`commission`、`quest`、`leads`、`series`、`director` | 玩家主線；最近改最多（0cs、高-1、0jv） |
| 3 | `security`、`transit`、`world`、`home`、`trade`、`bills` | 剛修過閘門卡死（3709）這一類「擋住」的錯 |
| 4 | `combat`、`netcombat`、`battle`、`defeat`、`live`、`media`、`channel` | 戰鬥與直播目標（高-2） |
| 5 | `bodywork`、`cyberware`、`npcs`、`lewd`、`scene`、`contract` 與其餘 | 高-3／高-4 與成人路徑 |

每批的子代理：讀該範圍的覆蓋率報告與程式，挑出沒走到的分支裡**玩家碰得到的**（錯誤路徑、邊界、互斥條件、存讀檔前後）優先補；純防呆、不可能到的分支不補，列在回報裡。

## 規則

- 測試檔照 `dev/tests-index.json` 分類（白箱多半是「程式」類，放 `engine/tests/whitebox/`）。
- 不改既有行為；測出和設計書不符的，照「正文的無法對起來不是問題」：只有真的錯（卡死、算錯、丟資料）才修。
- 每批交回：補了幾條、找到幾個錯、修了哪些、哪些記進待修清單。
- 不跑整套（第 0 步那一次除外）；每批只跑該範圍與 `node tools/tests/related.mjs` 列出的相關測試。
- 已知在乾淨 HEAD 就失敗的：`engine/tests/features/M2-fix-review.test.ts` 兩條（副本內事件不重複），放進第 2 批查。
