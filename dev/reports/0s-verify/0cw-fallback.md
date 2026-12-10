# 0s 重驗 0cw 第 6 點（寫正文失敗的退路）

自動產生（tests/real-ai/verify-0cw-fallback.test.ts；2026-12-10T12:43:16.440Z）。故障是 kit 的注入。

- AI：8 次呼叫、約 US$0.004、錯誤 5

## 故障：network

- 開局 textsIdle 等了 0 ms
- textsIdle 之後錨還在 writing 的時間：1 ms ✔
- 開局的寫正文請求 2 份（含重試）；注入 2 次
- game.new｜開新遊戲。｜status none、merged true｜正文 無
- creation.commit｜露的故事從蜂巢開始。｜status missing、merged false｜正文 無
- roster.join｜小麥是你出身帶來的夥伴，進了你的名冊。｜status none、merged true｜正文 無
- gear.kit｜小麥帶著自己的通用手槍框 初版。｜status none、merged true｜正文 無
- roster.join｜雷是你出身帶來的夥伴，進了你的名冊。｜status none、merged true｜正文 無
- gear.kit｜雷帶著自己的M1 制式手槍。｜status none、merged true｜正文 無
- home.enter｜你進了四號塔的單位。｜status none、merged true｜正文 無
- 錨：creation.commit；status missing（正文沒有寫成，可以重寫。）；textMissing true；其他幾則沒有 coveredBy（一則一則列）：✔
- 重寫的 textsIdle 等了 11190 ms；回來時錨 status written
- 重寫後 textsIdle 之後還在 writing 的時間：0 ms ✔
- 重寫：開始了；請求 1 份
- 重寫的請求和第一次相同（system＋messages 逐字）：✔
- 重寫之後：錨 status written；併進開場白的 roster.join、gear.kit、roster.join、gear.kit、home.enter
  - 開場白前 200 字：你在四號塔的單位裡醒來，窗外的光線已經亮到牆角。蜂巢裡的孩子都習慣這種光，從很多層樓的縫隙裡漏進來，一格一格地落在地板上。這裡不是你小時候住的那一棟，卻一樣是蜂巢，一層疊著一層，走廊的回音和水管的聲響你閉著眼睛都認得。 你搬進來的東西不多。床墊靠牆放著，桌上擺著一個舊收音機，旁邊是從老家帶出來的鐵盒。你掀開盒蓋，裡面是幾張證件和一小袋零件，還有一張摺了好幾次的紙條，字跡是你自己很久以前寫的。 

## 故障：refusal

- 開局 textsIdle 等了 0 ms
- textsIdle 之後錨還在 writing 的時間：0 ms ✔
- 開局的寫正文請求 1 份（含重試）；注入 1 次
- game.new｜開新遊戲。｜status none、merged true｜正文 無
- creation.commit｜露的故事從蜂巢開始。｜status missing、merged false｜正文 無
- roster.join｜小麥是你出身帶來的夥伴，進了你的名冊。｜status none、merged true｜正文 無
- gear.kit｜小麥帶著自己的通用手槍框 初版。｜status none、merged true｜正文 無
- roster.join｜雷是你出身帶來的夥伴，進了你的名冊。｜status none、merged true｜正文 無
- gear.kit｜雷帶著自己的M1 制式手槍。｜status none、merged true｜正文 無
- home.enter｜你進了四號塔的單位。｜status none、merged true｜正文 無
- 錨：creation.commit；status missing（正文沒有寫成，可以重寫。）；textMissing true；其他幾則沒有 coveredBy（一則一則列）：✔
- 重寫的 textsIdle 等了 11168 ms；回來時錨 status written
- 重寫後 textsIdle 之後還在 writing 的時間：0 ms ✔
- 重寫：開始了；請求 1 份
- 重寫的請求和第一次相同（system＋messages 逐字）：✔
- 重寫之後：錨 status written；併進開場白的 roster.join、gear.kit、roster.join、gear.kit、home.enter
  - 開場白前 200 字：你在蜂巢長大。那是一座密得看不見天的巨型公寓，走廊裡常年掛著晾衣繩，電線從每一層的天花板垂下來，夜裡整棟樓的燈一起亮，像一團會呼吸的光。你在那裡學會怎麼數樓層，怎麼從人群裡擠過去，也學會怎麼在別人的門口停下腳步。如今你已經是大人了，蜂巢留在身後，你終於搬進了四號塔的單位。 小麥是跟你從蜂巢一起出來的。他一路上都抱著自己那把通用手槍框，初版的外殼磨得發亮，他說那是他第一次自己組的東西，捨不得丟。雷

## 故障：hang

- 開局 textsIdle 等了 8005 ms（閒置上限 4000 ms）
- textsIdle 之後錨還在 writing 的時間：0 ms ✔
- 開局的寫正文請求 2 份（含重試）；注入 2 次
- game.new｜開新遊戲。｜status none、merged true｜正文 無
- creation.commit｜露的故事從蜂巢開始。｜status missing、merged false｜正文 無
- roster.join｜小麥是你出身帶來的夥伴，進了你的名冊。｜status none、merged true｜正文 無
- gear.kit｜小麥帶著自己的通用手槍框 初版。｜status none、merged true｜正文 無
- roster.join｜雷是你出身帶來的夥伴，進了你的名冊。｜status none、merged true｜正文 無
- gear.kit｜雷帶著自己的M1 制式手槍。｜status none、merged true｜正文 無
- home.enter｜你進了四號塔的單位。｜status none、merged true｜正文 無
- 錨：creation.commit；status missing（正文沒有寫成，可以重寫。）；textMissing true；其他幾則沒有 coveredBy（一則一則列）：✔
- 重寫的 textsIdle 等了 14806 ms；回來時錨 status written
- 重寫後 textsIdle 之後還在 writing 的時間：0 ms ✔
- 重寫：開始了；請求 1 份
- 重寫的請求和第一次相同（system＋messages 逐字）：✔
- 重寫之後：錨 status written；併進開場白的 roster.join、gear.kit、roster.join、gear.kit、home.enter
  - 開場白前 200 字：蜂巢的日子是一層一層疊上來的。你從小就知道電梯井裡的風比走廊涼，知道哪一段樓梯的扶手鬆了，知道哪家的收音機會在半夜放老歌。那座巨型公寓把人養大，也一層一層地把人推往別處。長成大人以後，你已經很少想起它，直到那張發黃的出身紙被遞到你手上，上面寫著「蜂巢」兩個字，你才想起自己是從哪裡來的。 小麥是跟你一起從那裡出來的。她個子不高，說話快，背著自己那把通用手槍框，初版的樣子，槍身有幾處磨白了，她卻很寶

