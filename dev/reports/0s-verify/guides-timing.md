# 指南跳出時機（f74dade8）

- 來源：測試員在瀏覽器開新局（蜂巢出身，真 AI，指南照常跳）的原始紀錄 [guides-timing-raw.md](guides-timing-raw.md)。測試員依規則不讀規格，只記事實；這份是測試 session 主線拿紀錄對照 `docs/content/GUIDES.md` 各張的「觸發」行整理的。
- 範圍：遊戲內第 1 天 08:00～第 2 天 08:55，沒有匯入後期存檔。
- 只列錯誤（該跳沒跳、跳錯時機、重複、一次多張）與沒驗到的 id；不談文字內容與圖片。

## 一、結論

- **重複跳：沒有**。存檔、讀檔後也沒再跳。
- **一次多張：沒有**。每次最多 1 張，按「知道了」後也沒有接著排隊跳下一張。
- **跳出的 16 張**：15 張時機和觸發對得上，1 張可能跳錯（見二之 2）。
- **該跳沒跳：14 張**。觸發的動作都做過了，備忘錄「指南」分頁也收到了（分頁寫 30 張 = 跳出 16＋沒跳 14），但畫面上從沒跳出來。這是這輪最大的問題（見二之 1）。

## 二、錯誤

### 1. 觸發了、收進備忘錄，卻沒跳出來（14 張）

| id | 觸發（GUIDES.md） | 這局做過的對應動作 |
|---|---|---|
| g_time | `slot` 第一次過一個時段 | 第 1 天時間一路過去（自由行動、走路、喘口氣） |
| g_tracks | 第一次受傷或感載上升 | 三場現實戰鬥、一場網內戰鬥（輸） |
| g_money | `trade.` 或 `fixer.payout` | 委託結算領報酬 |
| g_rep | 敵對值或街頭信譽第一次變動 | 委託結算後出現敵對值（▲野良 14） |
| g_grow | `commission.finish` | 委託結算 |
| g_wrap | `commission.finish`／`commission.failed` | 同上 |
| g_scout | `fixer.accept` | 在阿蓮的店接案 |
| g_call | `roster.muster` | 召集頁召集、出發 |
| g_run | `commission.enter` | 第一次進委託副本（同一刻跳出的是 g_link） |
| g_combat | `battle.start` 現實 | 現實戰鬥三場 |
| g_overload | `overload` 拍子 | 戰鬥中（測試員截圖未見指南） |
| g_net | `netrun.enter` | 進子網 |
| g_netfight | `battle.start` 網內 | 網內戰鬥一場 |
| g_defeat | `defeat.`／`commission.retreat` | 網內戰鬥輸了，有戰敗頁 |

規律：跳出來的都是「打開某個畫面」（ui）或主畫面上的單一動作（擲骰、讀線索、城市大事預告、警戒到 60）；沒跳的多半發生在副本、戰鬥、結算這類有自己視窗的流程裡，或和別張同時觸發（例如進副本那一刻 g_run 與 g_link 同時成立，只跳了 g_link；第一次擲骰時 g_time 大概也同時成立）。看起來像「同時成立或在流程視窗中觸發的，只收進備忘錄、之後沒補跳」。測試員也註明無法完全排除是工具沒抓到；但每個指令後都有檢查、戰鬥中每 3 回合截圖都沒有指南框。

### 2. 可能跳錯時機：g_quest（特殊任務與系列）

- 觸發寫 `quest.start`，說明寫「開場任務走 door 種類，不出這個 action」。
- 實際：走出家門跳出「蜂巢的開場」小窗，按「接下來」後就跳了這張。也就是開場任務觸發了它，和觸發說明不符。
- 圖：`/tmp/claude-0/s/689122939558/scratchpad/shots/batch29/030-指南_特殊任務與系列.png`

### 3. 對得上的 15 張（參考）

g_main（進主畫面）、g_check（第一次擲骰）、g_bag（B）、g_craft（開組裝）、g_channel（開頻道）、g_home（更多 ▸ 家園）、g_tree（K）、g_fixer（進中間人的店）、g_link（第 1 階段選面窗，有兩個面可選）、g_alert（警戒 71）、g_lead（讀線索）、g_save（開存檔）、g_city（第 2 天 08:00 新年參拜預告）、g_gear（裝備分頁）、g_bridge（橋分頁）。

## 三、這局沒碰到、沒驗到的 id（27 張）

g_bill、g_favor、g_rules、g_cyber、g_lock、g_sink、g_scan、g_dispatch、g_drone、g_dive、g_wall、g_footage、g_live、g_opinion、g_sponsor、g_idol、g_shop、g_job、g_bond、g_scene、g_params、g_night、g_tune、g_fame、g_contract、g_ai、g_editor。

- g_rules：蜂巢開場這局沒走到中間人教完行規。
- g_live：隊上沒有鏡頭，開播鈕是灰的。
- g_scan：這局沒經過掃描點。
- g_bill：沒推到週日晚上 8 點。
