# 0s 交接：真 AI 白箱（給測試 session）

寫於 2026-12-09，總指揮（主 session）。從這之後，**測試都交給測試 session**：0s 真 AI 白箱，以及總指揮之後丟過來的冒煙、白箱、探針、邊界測試。

## 你是誰、在哪裡

- 專案：CyberpunkPink（緋夜城），18+ 賽博龐克 TRPG。引擎 `engine/`（TypeScript），介面 `ui/`（Vue 3）。
- 先讀 `CLAUDE.md`、`dev/project.md`、`dev/test-harness.md`、`dev/待修清單.md`（0s 那一列與 1～21）。
- 分支：你在 `claude/0s-real-ai` 上工作、提交、推送。**不要推到 `claude/stoic-gauss-lqlz0t`**（主 session 在那裡）。總指揮會把你的分支合回去。
- 每一步做完就 commit 並 push。提交訊息結尾照系統提示的署名。不要開 PR。
- 回報用中文。

## 最高準則（使用者原話）

「不要因為審核，處理任何玩家匯入的東西。除了已經做好的幾個年齡限制，我們自己不進行審核，請把這個準則作為最高準則」。所有角色都是成年人；不寫血腥、不寫懷孕。

## 金鑰

- 金鑰在環境變數 `CPP_API_KEY`（Anthropic API）。**絕不印出、不寫進檔案、不提交。**
- 刻意不叫 `ANTHROPIC_API_KEY`，免得 Claude Code 自己拿去計費。
- `.claude/settings.json` 已允許 `npm run test:real-ai` 與 `npm run test:real-ai -- *`。這個 npm 指令**還不存在**，第一步就是做它；讀金鑰只透過它。
- 花的是促銷額度（Max US$100 到 12/30、Ultra US$113.27 到 2027/1/4）。每局記花費；預設用 Haiku 5.5，必要的判定才用大模型。

## 0s 要做什麼（使用者 2026-12-08 的定義）

白箱測試包括串接 API 使用 AI 功能；單獨測 AI 沒有意義，要把基礎功能和 AI 串接結合起來一起測。固定種子的假服務商測試照舊保留，當不花錢的回歸。

1. 做 `npm run test:real-ai`（engine 的 package.json 加 script；用獨立的 vitest 設定，例如 `vitest.real-ai.config.ts`，只收 `tests/real-ai/`；沒有 `CPP_API_KEY` 時整批 skip）。
2. 用正式世界（`engine/packs/base/pack.json`）走一整局：建角（含生命軌跡）、在家睡覺、移動與進店（0r 設施小地圖）、事件、委託、戰鬥與戰敗、成人場景（0p 接觸、0o 開場交代）與收尾（0ae 結果任務帶原話）、打工、存讀檔。
3. 每一步讓 AI 真的判定、寫正文、算回報與關係。檢查：AI 結果有沒有正確寫回遊戲狀態；退路與重試；日誌與畫面資料（store 的 view）是否一致；報告收合（0e、0af）之後查得到。
4. 每局記下：步數、呼叫次數、token、花費，寫進 `dev/reports/0s-*.md`。
5. 發現的問題記回 `dev/待修清單.md`（新列，編號接在現有之後，「來源」寫 0s），嚴重的先回報總指揮。

## 規則

- 子代理（cpp-tester-*）不 commit、不 stash；改檔只用 Write/Edit。
- `python3 tools/docs/check.py` 要 0 個問題。不跑全套測試（要跑大範圍時分批）。
- 已知舊紅：`tests/long/formal-full-game.test.ts`（待修 #20，斷在「沒有去過別的街區的站」）；tsc 在 formal-full-game 3 個、commission-defeat 1 個。
- 不變式（`dev/invariants.md`）目前到 2816；你要加就從 2817 起，告訴總指揮，避免和主 session 撞號（主 session 若要加會從 2830 起）。
- 只有一張單可以改 `ui/src/stores/engine.ts`；你要改先問總指揮。

## 回報給總指揮

主 session：`session_0124r2xsQFC3dhqq7LTcHpFW`。重要發現、需要決定的事、每批測試結束，用 send_message 回報（中文、短、附分支與提交）。
