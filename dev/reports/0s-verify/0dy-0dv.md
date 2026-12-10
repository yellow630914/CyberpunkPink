# 0s 重驗 0dy（紀錄晶片的名字、手機切回紀錄）與 0dv（代號中文名、委託連動、結局報酬）— 玩家角度

2026-12-10。瀏覽器操作；截圖在 `/tmp/claude-0/s/689122939558/scratchpad/shots/0dy/`、`/tmp/claude-0/s/689122939558/scratchpad/shots/0dv/`。明細 `0dy-auto.md`、`browser-0dv.md`。

## 0dy：✔

標明的繞過：鄰居事件（對門的人送麵）是隨機的，先在引擎裡把它排進佇列、選「收下道謝」、之後那個人離開，存檔；介面裡用快速讀檔讀進來看。

| 操作 | 看到什麼 | 結論 | 圖 |
|---|---|---|---|
| 桌機 1400，讀檔後看紀錄 | 那一則的晶片「親密度（姚家駿） +1」，畫面上沒有 tmp_ 這種代號 | ✔ | /tmp/claude-0/s/689122939558/scratchpad/shots/0dy/1400-chip.png |
| 再讀一次快速存檔 | 仍是名字 | ✔ | 同上 |
| 手機 390、「新的在最上面」：地圖分頁往下捲 → 切到紀錄 | 停在最新一則（最上面） | ✔ | /tmp/claude-0/s/689122939558/scratchpad/shots/0dy/390-newTop-back-to-log.png |
| 「新的在最下面」 | 停在最新一則（最下面） | ✔ | /tmp/claude-0/s/689122939558/scratchpad/shots/0dy/390-newBottom-back-to-log.png |
| 在紀錄往回翻到最舊 → 切到「這裡」→ 切回紀錄 | 回到最新一則 | ✔ | /tmp/claude-0/s/689122939558/scratchpad/shots/0dy/390-newTop-after-reading-old.png |

### 玩家角度的問題（附圖）

1. **說好是「大嬸」，晶片卻是男生的名字**
   - 看到：事件寫「對門的大嬸端著保鮮盒出來……說她今天煮多了」，選「收下道謝」之後紀錄寫「親密度（姚家駿）：+1」。
   - 預期：送麵的大嬸有一個像大嬸的名字（女性、年紀大一點）。
   - 重現：蜂巢出身，在家遇到「鄰居送來一碗麵」，選「收下道謝」。
   - 圖：/tmp/claude-0/s/689122939558/scratchpad/shots/0dy/1400-chip.png
2. 同一張圖：「你在主角的單位睡了一覺……露本來就沒有什麼傷」（見 0eb.md 問題 1）。

## 0dv：✔

世界編輯器（內建內容，只看）用「搜尋」找到各筆：

| 筆 | 看到什麼 | 結論 | 圖 |
|---|---|---|---|
| 委託詞條「剛出過事」on_alert | 「保全的預設打法從『制伏打法』換成『致命打法』（企業）」 | ✔ | /tmp/claude-0/s/689122939558/scratchpad/shots/0dv/01-on_alert.png |
| 「貞網局在掃這一區」netvigil_sweep | 「定位改走『鎖橋』」 | ✔ | /tmp/claude-0/s/689122939558/scratchpad/shots/0dv/02-netvigil_sweep.png |
| 「鎮溺隊就在附近」suppress_nearby | 「有『鎮溺隊被拖住』時改成第 4 回合……走『隔離』」 | ✔ | /tmp/claude-0/s/689122939558/scratchpad/shots/0dv/03-suppress_nearby.png |
| 委託副本 cp_akari_c_solo 的連動 | venue_held 的名字是「佔住轉播站」 | ✔ | /tmp/claude-0/s/689122939558/scratchpad/shots/0dv/04-cp_akari_c_solo.png |
| 任務 fc_nectar 的結局報酬 | 「報酬是一件 III 級的蜜腺原型生體件（玩家選部位）：獨特生體件「流形・花（原型）」……戰敗事件「實驗室」多調一項橋參數」，讀得通 | ✔ | /tmp/claude-0/s/689122939558/scratchpad/shots/0dv/05-fc_nectar.png |
| 任務 rg_headmaid 的結局報酬 | 「女僕長之後在你的港灣房間打理一切；報酬是調校的原型「忠犬・Homemaker」」 | ✔ | /tmp/claude-0/s/689122939558/scratchpad/shots/0dv/06-rg_headmaid.png |

沒驗：遊戲裡接到這些委託時畫面上的樣子（要實際走到那些委託）。轉換器測試（輔助）25 條全過。
