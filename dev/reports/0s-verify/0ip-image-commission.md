# 批十一 b：0ip-I（生圖）＋0ip-M（押金委託）抽驗 —— 被擋住，沒驗到

- worktree：`wt-20`（總指揮 ea6f70b），埠 5880（生圖）、5881（委託）、5882（截擋住的畫面）；假 ComfyUI 在 5889（`b11b/mock/fakecomfy.py`，從批十複製）。
- 驅動：`wt-20/engine/tests/real-ai/browser/feature-batch11-b.test.ts`（照 batch10-b 改路徑，未提交）。輔助腳本：`/tmp/claude-0/s/689122939558/scratchpad/b11b/`。
- 截圖：`/tmp/claude-0/s/689122939558/scratchpad/shots/batch11-b/blocker/`。

## 結論：遊戲打不開，四點都沒驗到

| # | 要驗的事 | 結論 |
|---|---|---|
| 1 | 重新分段「換掉」後生圖失敗（假服務 500），舊插圖要還在；恢復後重試才換 | 沒驗到（擋住） |
| 2 | 點圖放大不被裁、Esc 只關放大、「關閉」不被蓋住 | 沒驗到（擋住） |
| 3 | 立繪進階工作台不擠；下載與匯出檔名；失敗訊息寫第幾張並指向設定；「知道了」 | 沒驗到（擋住） |
| 4 | 押金：選路前不跳茶水間事件；遭遇框標題「欠租人找來看門的人」對得上敵人；副本中「委託頁」入口、下方小卡不轉圈不蓋自由行動框 | 沒驗到（擋住） |

## 擋住的問題

### 【擋住】ea6f70b 打開遊戲是整頁空白
- 玩家看到：開網頁只有開發伺服器的錯誤框：`[plugin:vite:vue] .../ui/src/dialogs/QuestDialog.vue:31:1: Unclosed block`（指向該檔第 175 行）。按 Esc 關掉錯誤框之後整頁空白，沒有標題畫面，什麼都不能按（瀏覽器主控台：載入資源回 500）。
- 兩台瀏覽器（5880、5881）都一樣；建角腳本在新遊戲頁等按鈕 30 秒逾時。
- 這個檔最後一次改動是 32b10484（0ip-M），遠端 `claude/stoic-gauss-lqlz0t` 與 `claude/0s-real-ai` 上都還沒有修。同一個 worktree 在批十（f8b73ca）跑得起來，所以不是環境的問題。
- 照總指揮指示：沒有繞過、沒有改 ui/src。（曾準備用前一版的 QuestDialog 拼一份副本來跑，收到指示後沒有跑，副本已刪。）
- 圖：
  - `/tmp/claude-0/s/689122939558/scratchpad/shots/batch11-b/blocker/001-build_error_overlay.png`（錯誤框）
  - `/tmp/claude-0/s/689122939558/scratchpad/shots/batch11-b/blocker/002-blank_after_esc.png`（關掉後整頁空白）

## 修好後重跑
驅動與假服務都留著：啟動 `python3 -I b11b/mock/fakecomfy.py 5889`，再用 `feature-batch11-b.test.ts`（`CC_DIR`、`CC_PORT`、`CC_SHOTS` 分兩台）照上表四點走。驅動、假服務都已關掉。
