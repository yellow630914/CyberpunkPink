# 走路速度對照（L13 d05／d15／d25）

版本：commit `33800419b`，AI 關，同一台機器、同一段時間。原始資料與剖析檔在 `speed/` 壓縮檔。


只量測、不修。瀏覽器：QP/mob.mjs，控制埠 5716，桌機 1400×900，AI 關（cpp-ai-v1 = {ai:0}）。已關閉。

### 量法
- 匯入存檔 → 出門／回到街上 → 走到街區第 5 列 (4,5) → 在第 5 列 x=3..11 來回走 20 格（沒有出口、沒有店門）。
- 每格：頁面內 dispatch 一個方向鍵 keydown，量到「你」的格子位移後的下一個畫格（rAF+setTimeout 0）為止＝「走一格」。每格之後等 1.5 秒。
- 120 格全部有效：沒有一格跳事件、開戰或被擋（res 裡 dlg 全空）。原始資料：`walk_r{1,2}_d{05,15,25}.json`。
- d05、d25 都在 舊港·貨櫃城；d15 在 舊港·碼頭（存檔本來就停在那裡，同區不同街區）。

### 結果

| 存檔 | 第 1 輪（d05→d15→d25）中位數 | 第 2 輪（d25→d15→d05）中位數 | 存檔位元組 | 紀錄筆數 state.logArchive.entries | state.reports |
|---|---|---|---|---|---|
| d05 | 56.9 ms | 54.9 ms | 1,278,241 | 386 | 240 |
| d15 | 103.1 ms | 87.3 ms | 2,535,480 | 1,575 | 275 |
| d25 | 93.1 ms | 83.7 ms | 3,543,044 | 2,839 | 282 |

（其中 keydown 處理本身同步佔：d05 約 19 ms、d15 31–41 ms、d25 約 39 ms。）

紀錄筆數＝engine 字串裡 `state.logArchive.entries` 的長度（遊戲畫面「載入更早的紀錄」那一串）。`state.reports` 有上限，在 240–282 之間就停了。

其他明顯變大的陣列／欄位前 5（d05 → d15 → d25，長度／JSON 位元組）：
1. `state.logArchive.entries`：386 → 1,575 → 2,839 筆；213 KB → 893 KB → 1,615 KB（成長最多）
2. `state.ext.fixer.jobs`：5 → 20 → 32；25 KB → 94 KB → 157 KB
3. `state.chains`：166 → 539 → 840（52 → 52 → 78 KB）
4. `state.ext.npcs.memories`：98 → 174 → 191（26 → 47 → 54 KB）；另外 `ext.npcs.gen`（物件）58 → 105 個、141 → 256 KB
5. `state.ext.media.records`（物件）46 → 222 個、17 → 82 KB；`state.ext.quest.log` 21 → 51 → 62
（`state.reports` 位元組 708 KB → 1,055 KB → 1,087 KB，筆數有上限，後期不再長。）

### 機器負載
- 開始前（02:38 UTC）：load 3.13 / 2.92 / 3.33，nproc 4，CPU 49% idle；前幾名都是 chrome-headless-shell（其他 session 的瀏覽器局，63%、45%、27%…）與 claude（9%）。
- 第 1 輪後（02:46）：load 4.40 / 4.03 / 3.69。
- 結束後（02:50）：load 2.76 / 3.29 / 3.45，CPU 55% idle；其他 session 的 chrome 仍佔 80%、40%…。
- 整段時間機器一直有大約 3–4 個核的負載，但兩輪順序相反、結果一致（d05 兩輪都約 55 ms，d25 兩輪都 84–93 ms），所以差距不是當下機器忙造成。第 1 輪的 d15/d25 比第 2 輪慢約 10–15%，這一點可能來自機器負載起伏。

### 剖析（d25 比 d05 慢 50–70%，超過 30%）
CDP Profiler，取樣間隔 0.1 ms，各走 10 格（d25：每格 90–130 ms；d05：每格 46–68 ms）。

自身時間前 5 名（d25，10 格合計；括號是 d05 同樣 10 格）：
| 函式 | 檔案 | d25 自身 | d05 自身 |
|---|---|---|---|
| plainCopy | engine clone.ts:20 | 309 ms | 123 ms |
| packSave | save.ts:89 | 191 ms | 67 ms |
| packBundle | engineSave.ts:7 | 132 ms | 43 ms |
| treeCopy | clone.ts:74 | 123 ms | 62 ms |
| put（IndexedDB 寫入，原生） | — | 81 ms | 39 ms |
（不算 (program) 1,098 ms／923 ms 與 (garbage collector) 91 ms／39 ms。）

包含時間（每格平均）：
- `gridMove`（game.ts）同步段：d25 41.8 ms／d05 21.1 ms。其中 `commitAtomic`（commit.ts）約 27 ms／13 ms，主要是整份 state 的 clone（`snapshot`→structuredCopy、`commitAtomic`／`commitTree`→clone）。
- 走完後的自動存檔 `saveCurrent → pack`（saves.ts）：d25 34.5 ms／d05 12.4 ms（packSave＋packBundle＋IndexedDB put）。
- clone 的呼叫者（d25 10 格合計）：snapshot@engine.ts 123 ms、commitAtomic 122 ms、commitTree 102 ms、logArchiveOf@archive.ts 29 ms、readFixer→jobOf@model.ts 30 ms。
原始檔：`d25.cpuprofile`、`d05.cpuprofile`。

### 結論
主要是**存檔變大**：每走一格都要把整份 state 複製好幾次（snapshot、commit）並重新打包存檔，成本跟存檔大小一起長；存檔從 1.28 MB 長到 3.54 MB（主要是 logArchive.entries 386→2,839 筆），走一格就從約 55 ms 變成約 85–93 ms。機器忙只造成 ±10–15% 的波動。

### 金鑰檢查（day25.json）
- `sk-ant`：0 筆命中。
- `CPP_API_KEY` 的值（環境變數有設，沒印出）：0 筆命中。
