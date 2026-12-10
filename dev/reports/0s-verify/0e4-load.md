# 0s 重驗 0e4 載入報告（自動產生）

tests/real-ai/verify-0e4.test.ts；2026-12-10T12:44:46.382Z

## 正式包

- 包：rules ok applied 548 excluded 0；base ok applied 5396 excluded 0
- 警告共 828 條；其中 $角色 的 0 條
- 警告的種類（前 30 字；英數代號換成 X、引號與括號內拿掉）：
  - 683×　任務線 X：寫了旗標 X，但沒有任何條件讀它。
  - 79×　任務線 X：讀了沒有任何地方寫得出來的旗標 X。
  - 34×　計數器 X有人推它，但沒有任何條件讀它。
  - 12×　計數器 X被宣告了，但沒有任何任務線或事件推它。
  - 11×　X：範圍是 X 但沒寫 X
  - 5×　任務線 X：寫了別條線前綴的旗標 X。
  - 1×　X：沉溺一次加 X，大於 X
  - 1×　要地 X有入口寫了 X 卻沒寫 X：警報響了也不會有人趕來。
  - 1×　要地 X只有 X 個入口：X X 要求至少兩種，其中一種不用
  - 1×　任務線 X：計數器 X 被這條線一路推下去合計 +X，超過範

## 玩家的包（三件：缺 cast 的 ev_p_bad、有 cast 的 ev_p_ok、只在文字裡用 $a 的 ev_p_text）

- 包的狀態：partial；套上 2；剔除 ev_p_bad
  - ev_p_bad：event/ev_p_bad：stages[0].options[1].outcomes.success[0].who 等 2 處 用到 $a，可是這一版的 cast 沒有 a（效果會整筆略過、場景會被拒「找不到對象」；要在 cast 或這一版的 cast 寫 { role: 'a', ... }）
- 這個包的 $角色 警告：1 條
  - event/ev_p_text：event/ev_p_text：文字（text 等 3 處）寫了 $a，可是這一版的 cast 沒有 a（只在文字裡，畫面上會直接留著「$a」；不擋載入）
- 只剔除缺 cast 的那一件、包照常載入：✔
- 只在文字裡的只多警告、有 cast 的不報：✔
