# 0s 重驗 0eb（textsIdle／textIdle 等全部寫正文的工作）

工單：dev/work/0eb-texts-idle.md 第七節。真 AI（Haiku 5.5）。2026-12-10。

自動產生的明細：`0cw-fallback.md`（第 1、5 點，`tests/real-ai/verify-0cw-fallback.test.ts`）、`0eb-idle.md`（第 2～4 點，`tests/real-ai/verify-0eb.test.ts`）。

## 結論

| 點 | 結論 | 摘要 |
|---|---|---|
| 1 `verify-0cw-fallback`：textsIdle 之後錨還在 writing 的時間 | ✔ | network 1 ms、refusal 0 ms、hang 0 ms；重寫後三種都 0 ms。錨 status missing → 重寫後 written、其他五則 coveredBy 錨，照舊；重寫的請求和第一次逐字相同 ✔（三局） |
| 2 開局 newGame 之後 `await textsIdle()`，錨不是 writing | ✔ | hive、oldport 各一局：等了 9.7～14.9 秒，回來時錨 written（404～650 字）。以前要另外輪詢的現在可以不輪詢 |
| 3 rewriteText、moreText（continue、rewrite，故意不 await）之後 textsIdle | ✔ | 兩局各 4 項（一般一步、rewriteText、continue、rewrite）共 8 項全部回來時 written、正文換過（continue 變長、rewrite 換掉） |
| 4 開了潤色的一步（自由行動，`polish: { free: true }`） | ✔ | 這一步的任務 judge、reward、narrate、polish；回來時 written，正文頭尾 30 字都在 polish 的回應裡，narrate 與 polish 的回應不同（第 28 字開始改了用字） |
| 5 故障注入（network、refusal、逾時）textsIdle 都會回來 | ✔ | network 0 ms 就回來（重試 2 次都注入）；refusal 0 ms；hang（閒置上限縮成 4 秒）開局 textsIdle 等了 8005 ms ＝ 4 秒 × 2 次嘗試，和工單說的「閒置上限乘重試次數」一致（真的預設 180 秒時就是約 6 分鐘，沒實測） |
| 6 player.ts 兩個 idle 留一個 | ✔（已改） | `step()` 拿掉 `textIdle()`，留 `textsIdle()`＋`formsIdle()`；`narrate()` 的 `NO_IDLE_WAIT` 不動 |

## 摘錄

- 0cw-fallback（hang）：「開局 textsIdle 等了 8005 ms（閒置上限 4000 ms）」「textsIdle 之後錨還在 writing 的時間：0 ms ✔」「重寫的 textsIdle 等了 14806 ms；回來時錨 status written」。
- 0eb-idle：「出門：commitNarrated 回來時 writing；textsIdle（4647 ms）之後 written、正文 181 字」（0eb-idle.md 裡這一行的標籤寫「出門」，實際動作是在家睡覺：出門是 quiet、不寫正文，腳本改成睡覺，標籤之後已修）。

## 測試的改動

- `verify-0cw-fallback.test.ts`：多一局 `hang`（`idleTimeoutMs` 4000）；記開局與重寫的 textsIdle 等了多久；「之後還在 writing」超過 50 ms 算 ✘（輪詢留著當量測）。
- `verify-0eb.test.ts`（新）：第 2～4 點。
- `player.ts`：照第七節第 6 點。

## 順帶發現（不是 0eb）

- **睡覺的結果句把主角當第三人稱**：`rest.sleep` 的 summary／timeline 是「你在主角的單位睡了一覺（8 小時）。露本來就沒有什麼傷，睡得很安穩。」（露是主角）。Haiku 照寫成另一個人：「露在客廳的沙發上蜷著……露醒來時身上沒有什麼傷」「露在對面的床上側過身」（hive、oldport 都有）。兩個問題：「主角的單位」這個名字直接進了正文的結果（介面的地點列也顯示「主角的單位」），以及回復那一句對主角用了名字而不是「你」。重現：任何出身在家睡一覺（`sleepDraft`），看 narrate 的 `<results>`。可能原因在 features/rest 的回復句與家的名字（沒查程式）。
