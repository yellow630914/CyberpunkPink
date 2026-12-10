# 0s 重驗 0cw 第 6 點（寫正文失敗的退路）

自動產生（tests/real-ai/verify-0cw-fallback.test.ts；2026-12-10T09:50:48.482Z）。故障是 kit 的注入。

- AI：5 次呼叫、約 US$0.002、錯誤 3

## 故障：network

- textsIdle 之後錨還在 writing 的時間：501 ms
- 開局的寫正文請求 2 份（含重試）；注入 2 次
- game.new｜開新遊戲。｜status none、merged true｜正文 無
- creation.commit｜露的故事從蜂巢開始。｜status missing、merged false｜正文 無
- roster.join｜小麥是你出身帶來的夥伴，進了你的名冊。｜status none、merged true｜正文 無
- gear.kit｜小麥帶著自己的通用手槍框 初版。｜status none、merged true｜正文 無
- roster.join｜雷是你出身帶來的夥伴，進了你的名冊。｜status none、merged true｜正文 無
- gear.kit｜雷帶著自己的M1 制式手槍。｜status none、merged true｜正文 無
- home.enter｜你進了四號塔的單位。｜status none、merged true｜正文 無
- 錨：creation.commit；status missing（正文沒有寫成，可以重寫。）；textMissing true；其他幾則沒有 coveredBy（一則一則列）：✔
- 重寫後 textsIdle 之後還在 writing 的時間：8509 ms
- 重寫：開始了；請求 1 份
- 重寫的請求和第一次相同（system＋messages 逐字）：✔
- 重寫之後：錨 status written；併進開場白的 roster.join、gear.kit、roster.join、gear.kit、home.enter
  - 開場白前 200 字：蜂巢的走廊整夜都有水管在響，你從小就習慣了。那棟巨型公寓像一座直立的城，住著太多人，誰家的燈亮著、誰家的門沒關，大家都看在眼裡。你在這裡長大，到了現在，已經是大人了。 小麥是你出身時就認識的夥伴。他總是把自己的通用手槍框帶在身上，那是還沒改過的初版，外殼磨得發白，卡榫有一邊鬆了，他卻說用慣了就好。雷也是從蜂巢一起長大的，他的M1制式手槍插在腰側，走路時會輕輕碰到牆。兩個人都還在你的名冊上，誰也沒

## 故障：refusal

- textsIdle 之後錨還在 writing 的時間：501 ms
- 開局的寫正文請求 1 份（含重試）；注入 1 次
- game.new｜開新遊戲。｜status none、merged true｜正文 無
- creation.commit｜露的故事從蜂巢開始。｜status missing、merged false｜正文 無
- roster.join｜小麥是你出身帶來的夥伴，進了你的名冊。｜status none、merged true｜正文 無
- gear.kit｜小麥帶著自己的通用手槍框 初版。｜status none、merged true｜正文 無
- roster.join｜雷是你出身帶來的夥伴，進了你的名冊。｜status none、merged true｜正文 無
- gear.kit｜雷帶著自己的M1 制式手槍。｜status none、merged true｜正文 無
- home.enter｜你進了四號塔的單位。｜status none、merged true｜正文 無
- 錨：creation.commit；status missing（正文沒有寫成，可以重寫。）；textMissing true；其他幾則沒有 coveredBy（一則一則列）：✔
- 重寫後 textsIdle 之後還在 writing 的時間：11512 ms
- 重寫：開始了；請求 1 份
- 重寫的請求和第一次相同（system＋messages 逐字）：✔
- 重寫之後：錨 status written；併進開場白的 roster.join、gear.kit、roster.join、gear.kit、home.enter
  - 開場白前 200 字：你是在蜂巢裡長大的。那座巨型公寓從地面一路疊到看不見頂的雲層，一層層走廊像蜂巢的格子，人住在格子裡，靠共用的水管和電線活下來。小時候你以為天上的燈是從隔壁樓漏出來的。現在你已經是大人了，該自己撐起一個地方。 四號塔的這間單位，是你終於拿到的一把鑰匙。房間不大，一扇窗正對著對面塔灰撲撲的外牆，卻是你自己的。你把行李放在牆角，站在屋子中央，還有點不習慣這份安靜。 小麥先跟了進來。他和你一起從蜂巢出

