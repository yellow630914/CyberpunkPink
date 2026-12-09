# 0bj 成人場景的保底出口（cpp-ui；排在 0bh 之後，要改 ui/src/stores/engine.ts）

來源：0bf 查「三次過載卡住」，引擎照規格（第四次過載才 pc_out）重現不出卡住；最可能是介面在等鏈時鎖住，或輪到對方時 `partnerTurn` 收到非 applied（例如 busy）就靜默返回，主角所有按鈕都說「還沒輪到你」。

1. `partnerTurn`（ui/src/stores/engine.ts）結果不是 applied 時不靜默：把原因交給 `AdultSceneScreen.vue` 顯示，並給「重試對方的回合」按鈕。
2. `perform()` 等 `catchUp()` 太久（例如 AI 請求掛住）時，行動列至少留一個可按的出口（重試／照規則繼續）。
3. 主角餘韻 3/3 時，主角卡寫「再過載一次會失神，場景結束」（讀引擎的 glow.now／glow.max）。
