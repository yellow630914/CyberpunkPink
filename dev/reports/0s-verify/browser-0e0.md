# 0s 重驗 0e0：瀏覽器操作（自動產生）

tests/real-ai/verify-0s-browser.test.ts；2026-12-10T14:07:02.273Z；截圖在 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/（不進 repo）。

## 建角（介面的「用建議的」）之後，角色 → 內海 的構裝槽
- hive：內海頁看得到的構裝 客服專線、入門手槍；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/01-deck-hive.png
- oldport：內海頁看得到的構裝 客服專線、入門手槍；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/01-deck-oldport.png
- sakura：內海頁看得到的構裝 入門手槍、網線；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/01-deck-sakura.png
- under：內海頁看得到的構裝 客服專線、入門手槍、散熱罩；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/01-deck-under.png
- corp：建角卡住（locator.click: Timeout 30000ms exceeded.）；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/01-create-stuck-corp.png

## 第一週 ④a（存檔在引擎裡開好 ④a 的視窗；之後在介面上點）
### hive#0
- 存檔：④a 開了；讀進介面之後截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/02-hive-0-4a-window.png
- 開戰：網址 /#/netcombat?from=/；畫面有「帶你潛，借來的構裝槽」：沒有（期望 沒有） ✔；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/03-hive-0-battle-start.png
- 第一個輪到主角的回合：攻擊 可以按 ✔；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/04-hive-0-first-turn.png
- 攻擊灰：「RAM 不夠（要 1，現在 0）。
閃斷中：這個回合只能做不花 RAM 的事（換位、換構裝、回填）。
構裝「客服專線」破損了，戰鬥結束前用不了。」；兩層括號 沒有 ✔；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/05-hive-0-broken.png
- 按了換構裝；之後攻擊 還是灰；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/06-hive-0-swapped-1.png
- 按了換構裝；之後攻擊 還是灰；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/06-hive-0-swapped-2.png
- 按了換構裝；之後攻擊 還是灰；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/06-hive-0-swapped-3.png
- 按了換構裝；之後攻擊 還是灰；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/06-hive-0-swapped-4.png
- 換構裝按了 4 次攻擊還是灰，停下 ✘
- 戰鬥紀錄有兩層括號：「 回合 —— 露 的構裝「構裝「客服專線」」破損了，到戰鬥結束前用不了。 露 過載！閃斷，」 ✘
- 結束：換構裝 4 次；畫面 （看不出）；主控台錯誤 0；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/07-hive-0-end.png
### sakura#0
- 存檔：④a 開了；讀進介面之後截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/02-sakura-0-4a-window.png
- 開戰：網址 /#/netcombat?from=/；畫面有「帶你潛，借來的構裝槽」：沒有（期望 沒有） ✔；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/03-sakura-0-battle-start.png
- 第一個輪到主角的回合：攻擊 可以按 ✔；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/04-sakura-0-first-turn.png
- 攻擊灰：「RAM 不夠（要 1，現在 0）。
閃斷中：這個回合只能做不花 RAM 的事（換位、換構裝、回填）。
構裝「入門手槍」破損了，戰鬥結束前用不了。」；兩層括號 沒有 ✔；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/05-sakura-0-broken.png
- 按了換構裝；之後攻擊 還是灰；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/06-sakura-0-swapped-1.png
- 按了換構裝；之後攻擊 還是灰；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/06-sakura-0-swapped-2.png
- 按了換構裝；之後攻擊 還是灰；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/06-sakura-0-swapped-3.png
- 按了換構裝；之後攻擊 還是灰；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/06-sakura-0-swapped-4.png
- 換構裝按了 4 次攻擊還是灰，停下 ✘
- 戰鬥紀錄有兩層括號：「 輪到 露。 露 的構裝「構裝「入門手槍」」破損了，到戰鬥結束前用不了。 露 過載！閃斷，」 ✘
- 結束：換構裝 4 次；畫面 （看不出）；主控台錯誤 0；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/07-sakura-0-end.png
### corp#0
- 存檔：④a 開了；讀進介面之後截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/02-corp-0-4a-window.png
- 開戰：網址 /#/netcombat?from=/；畫面有「帶你潛，借來的構裝槽」：沒有（期望 有） ✘；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/03-corp-0-battle-start.png
- 第一個輪到主角的回合：攻擊 可以按 ✔；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/04-corp-0-first-turn.png
- 結束：換構裝 0 次；畫面 輸；主控台錯誤 0；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/07-corp-0-end.png
### nomad#0
- 存檔：④a 開了；讀進介面之後截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/02-nomad-0-4a-window.png
- 開戰：網址 /#/netcombat?from=/；畫面有「帶你潛，借來的構裝槽」：沒有（期望 有） ✘；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/03-nomad-0-battle-start.png
- 第一個輪到主角的回合：攻擊 可以按 ✔；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/04-nomad-0-first-turn.png
- 攻擊灰：「構裝「入門手槍」破損了，戰鬥結束前用不了。」；兩層括號 沒有 ✔；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/05-nomad-0-broken.png
- 按了換構裝；之後攻擊 還是灰；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/06-nomad-0-swapped-1.png
- 按了換構裝；之後攻擊 還是灰；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/06-nomad-0-swapped-2.png
- 按了換構裝；之後攻擊 還是灰；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/06-nomad-0-swapped-3.png
- 按了換構裝；之後攻擊 還是灰；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/06-nomad-0-swapped-4.png
- 換構裝按了 4 次攻擊還是灰，停下 ✘
- 戰鬥紀錄有兩層括號：「露：沒打中。 露 的構裝「構裝「入門手槍」」破損了，到戰鬥結束前用不了。 露感載 +14。」 ✘
- 結束：換構裝 4 次；畫面 （看不出）；主控台錯誤 0；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/07-nomad-0-end.png

## 補跑（hive、nomad：換構裝用滑鼠點圓環圖示、選項列）
### nomad#0
- 存檔：④a 開了；讀進介面之後截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/02-nomad-0-4a-window.png
- 開戰：網址 /#/netcombat?from=/；畫面有「帶你潛，借來的構裝槽」：沒有（期望 有） ✘；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/03-nomad-0-battle-start.png
- 第一個輪到主角的回合：攻擊 可以按 ✔；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/04-nomad-0-first-turn.png
- 攻擊灰：「構裝「入門手槍」破損了，戰鬥結束前用不了。」；兩層括號 沒有 ✔；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/05-nomad-0-broken.png
- 用滑鼠點圓環上的「換構裝」那一格（點在它的圖示上）：Playwright 的元素點擊說點不到（locator.click: Timeout 5000ms exceeded.）；那一格中心點最上層的元素是 path.（在 net_swap 裡）；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/06-nomad-0-ring-before-swap.png
- 直接點那個位置有反應（出現選項列）
- 換構裝那一格：「4. 換構裝，1 點行動點。把手上拿的武器構裝換成另一個；不指定的話換到下一個沒有破損的。」；按下去之後提示「選一個選項，或再點一次行動照預設送出。」；選項列 「換上哪一個（可不選） 構裝「入門手槍」 構裝「客服專線」」；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/06-nomad-0-swap-picked-1.png
- 按了換構裝；之後攻擊 可以按 ✔；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/06-nomad-0-swapped-1.png
- 戰鬥紀錄有兩層括號：「女：要害！ 露 換上構裝「構裝「客服專線」」。 輪到 露。 敵・粉蕾絲・侍女 用灌流射擊 」 ✘
- 結束：換構裝 1 次；畫面 贏；主控台錯誤 0；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e0/07-nomad-0-end.png
