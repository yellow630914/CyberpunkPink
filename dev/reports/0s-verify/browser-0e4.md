# 0s 重驗 0e4：瀏覽器操作（自動產生）

tests/real-ai/verify-0s-browser.test.ts；2026-12-10T14:07:02.272Z；截圖在 /tmp/claude-0/s/689122939558/scratchpad/shots/0e4/（不進 repo）。

## 內建世界（開新局的「世界」頁）
- 畫面摘錄：・規則包加上正式基本世界（街區、商店、打工、住處、事件、NPC 都是正式內容） 載入報告：規則包 548 筆・基本世界 5396 筆・0 錯 已選 示意世界 緋夜城 2069・規則加上示意用的內容（街區、商店、打工、住處都是示意）・示意模式的捷徑只在這個世界上 選這個 瀏覽器裡還沒有世界包。 從檔案匯入 檢查 示意模式的捷徑（契約開局、簾後館邀請函、示意任務線等）只在示意世界上提供；正式世界的開局照出身來
- $a～$d 的字樣：沒有 ✔；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e4/01-world-base.png

## 玩家的包（編輯器匯入：缺 cast 的 ev_p_bad、有 cast 的 ev_p_ok、只在文字裡用 $a 的 ev_p_text）
- 匯入的結果：讀「貼上的文字」的結果 沒有問題 重驗0e4的包（p_0e4・v1）・3 筆 存進瀏覽器 放棄；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e4/02-editor-import.png
- 勾上之後：剔除 ev_p_bad 的那一列：基本世界 v1 成人 正常 套了 5396 筆 重驗0e4的包 v1 部分套用 套了 2 筆 1 筆被剔除 event/ev_p_bad（set） event/ev_p_bad：stages[0].options[1].outcomes.success[0].who 等 2 處 用到 $a，可是這一版的 cast 沒有 a（效果會整筆略過、場景會被拒「找不到對象」；要在 cast 或這一版的 cast 寫 { role: 'a', ... }） 警告 （不擋載入，多半不是你要的） event/nt_harbor_ransacked
- ev_p_text 的警告：溺一次加 8，大於 6（沉溺區裡會被夾在單次上限 6） ・base event/ev_p_text：文字（text 等 3 處）寫了 $a，可是這一版的 cast 沒有 a（只在文字裡，畫面上會直接留著「$a」；不擋載入） ・p_0e4 要地 st_tower9（九號塔）有入口寫了 alarm_minutes 卻沒寫 reinforce：警報響了也不會有人趕來。 要地 st_wreck（水下殘骸）只有 1 個入口：
- ev_p_ok 被報：沒有；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e4/03-world-player-pack.png
- 點開警告之後：ev_p_text 看得到；截圖 /tmp/claude-0/s/689122939558/scratchpad/shots/0e4/04-world-warnings.png
