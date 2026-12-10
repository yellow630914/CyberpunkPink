# 0s 重驗 0eb（正文寫完才算閒下來）— 玩家角度

2026-12-10。瀏覽器（Playwright 開 ui、桌機 1400、AI 開，Haiku 5.5）照玩家方式操作；截圖不進 repo，在 `/tmp/claude-0/s/689122939558/scratchpad/shots/0eb/`。明細：`browser-0eb.md`。引擎測試的結果（`0eb-idle.md`、`0cw-fallback.md`）留作輔助。

## 結論：✔（沒有看到卡在「寫作中」）

| 操作 | 看到什麼 | 結論 | 圖 |
|---|---|---|---|
| 開新局，前兩次連線故意斷掉 | 開場白沒寫成，紀錄一則一則列出，有「重寫」按鈕 | ✔ | /tmp/claude-0/s/689122939558/scratchpad/shots/0eb/01-opening-failed.png |
| 按「重寫」 | 約 13 秒後開場白寫好，前面幾則併進開場白，重寫按鈕消失，沒有殘留的寫作游標 | ✔ | /tmp/claude-0/s/689122939558/scratchpad/shots/0eb/03-opening-rewritten.png |
| 自由行動「泡一杯即溶咖啡」 | 約 10 秒寫完 | ✔ | /tmp/claude-0/s/689122939558/scratchpad/shots/0eb/05-free-done.png |
| 續寫／重寫（填「寫短一點」） | 按下去 1.5 秒看到「AI 寫作中……」，7 秒、4 秒後寫完，游標消失 | ✔ | /tmp/claude-0/s/689122939558/scratchpad/shots/0eb/06-continue-writing.png、/tmp/claude-0/s/689122939558/scratchpad/shots/0eb/09-rewrite-done.png |

主控台錯誤 0。引擎端（輔助）：開局、重寫、續寫、潤色、三種故障之後 `textsIdle` 回來時都不是 writing（0 ms）；閒置逾時那種等了上限×重試次數（4 秒×2）。

## 玩家角度的問題（附圖）

1. **睡覺的紀錄把自己當成別人**
   - 看到：在家睡一覺，紀錄寫「你在**主角的單位**睡了一覺（8 小時）。**露**本來就沒有什麼傷，睡得很安穩。」（露是我自己）；AI 寫的正文也把露寫成睡在沙發上的另一個人。地點列也一直寫「主角的單位」。
   - 預期：「你在四號塔的單位睡了一覺……你身上沒什麼傷」。
   - 重現：任何出身開局，在家按「休息」→睡一覺。
   - 圖：/tmp/claude-0/s/689122939558/scratchpad/shots/0dy/1400-chip.png（中間那則「你在主角的單位睡了一覺」）

## 改的測試

`engine/tests/real-ai/player.ts`（兩個 idle 留一個；內海戰鬥破損時先換構裝）、`verify-0cw-fallback.test.ts`、新 `verify-0eb.test.ts`、`verify-0s-browser.test.ts`（0eb 段）。
