# 重驗 0ip（批十一 a 小抽驗）：兌換窗口、背包構裝、夜后的門等（瀏覽器，真 AI）

- 版本：worktree wt-20（總指揮 ea6f70b），vite＋Chromium，埠 5870，主力 Sonnet 5.5、小模型 Haiku 5.5（harness 注入）。
- 驅動：`wt-20/engine/tests/real-ai/browser/feature-batch11-a.test.ts`（從 batch10-a 複製，改目錄與截圖位置），輔助腳本在 `/tmp/claude-0/s/689122939558/scratchpad/b11a/`。
- 截圖：`/tmp/claude-0/s/689122939558/scratchpad/shots/batch11-a/`。

## 結論：整批沒驗到，遊戲畫面打不開【擋住】

開瀏覽器進 `http://localhost:5870/`，畫面整片空白，只有 vite 的錯誤框：

```
[plugin:vite:vue] ui/src/dialogs/QuestDialog.vue:31:1: Unclosed block
ui/src/dialogs/QuestDialog.vue:175:1
```

按 Esc 關掉錯誤框後，`#app` 裡什麼都沒有（遊戲沒有掛上），標題畫面、讀檔都點不到。

- 不是測試環境的問題：wt-20 的 `ui/src` 沒有任何本地修改（`git status` 乾淨），`ui/node_modules` 是主工作區的同一份。這個檔最後一次改動是 `32b10484`（0ip-M），樣式區塊的 `{` 比 `}` 多一個（只做了括號計數，沒有讀內容）。
- 遠端 `claude/stoic-gauss-lqlz0t` 目前就是 ea6f70b，`claude/0s-real-ai`（1d418b67）也含這個提交，兩邊應該都打不開。
- 照規則不改 ui/src，也不讀程式，所以沒有自己繞過。

| # | 項目 | 結論 |
|---|---|---|
| 1 | 兌換窗口框內與右欄都寫「兌換」；鯨落那格叫「舊帳櫃台」 | 沒驗到（畫面打不開） |
| 2 | 背包構裝等級與說明、網內構裝店收備用構裝、身體頁不露 afterglow_double、夜后的門寫要做哪件委託、入港廣場小地圖、串流不露 `<net>`、交通站表不列自己、路人句不再「。。」 | 沒驗到（畫面打不開） |
| 3 | 夜后的門做完「牆薄一點」後敲得開 | 沒驗到（畫面打不開） |
| 4 | 戰鬥僵持警示行、牆報貼文 | 沒驗到（畫面打不開） |

## 要給使用者看的圖

1. `/tmp/claude-0/s/689122939558/scratchpad/shots/batch11-a/001-vite_error_white.png`：一打開遊戲就是 QuestDialog.vue 樣式沒收尾的錯誤框，遊戲進不去。
2. `/tmp/claude-0/s/689122939558/scratchpad/shots/batch11-a/002-after_esc_blank.png`：關掉錯誤框後整頁空白。

## 接下來

QuestDialog.vue 的樣式補齊後，同一個驅動與腳本可以直接重跑這一批（存檔已複製到 `b11a/`）。
