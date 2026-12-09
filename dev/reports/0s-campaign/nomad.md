# 0s 長局：nomad（100／150 步）

自動產生（tests/real-ai/campaign.test.ts；2026-12-09T16:51:38.229Z）。

## 概況

- 遊戲時間：到第 3 天 17 點；斷掉的步 0；存讀 1 次
- AI：454 次呼叫、890311 token、約 US$0.198、錯誤 3、拒絕 0
- 重試 2、用規則代替 0、被擋 15、日誌不一致 0

## 涵蓋率

- 地區 4／8（50.0%）：oldport、sakuramachi、hive、under
- 街區 13／69（18.8%）
- 事件 6／795（0.8%）：ev_ad_drug_nectar_trial、cm_client_extra×2、ev_st_sleep_coat、cm_civilian_witness、ev_st_sleep_robbed、df_robbed_nora_roof×12
- 任務 0／188（0.0%）：
- NPC 8；互動 npc_chat×2、npc_ask_small×2、npc_seduce×2、npc_intimidate×3、npc_ask_big×2、npc_ask_mid×2；自由行動 43
- 打工 0／19（0.0%）：
- 店 0／52（0.0%）；設施 7
- 成人場景 11；戰鬥 20；戰敗事件 無
- 報告動作：grid.move×54、free×44、world.arrive×22、text.fill×21、commission.branch×20、battle.end×20、event.open×18、event.close×18、form.fill×17、defeat.pending×13、defeat.accept×13、event.choose×12、scene.end×11、commission.face×9、character.afterglow×9、commission.milestone×7、npc.meet×6、world.enter×4、world.leave×4、fixer.accept×3、fixer.go×3、commission.enter×3、npc_intimidate×3、condition.end×3、roster.join×2、fixer.payout×2、npc_chat×2、npc_ask_small×2、npc_ask_mid×2、game.new×1、creation.commit×1、quest.start×1、quest.seen×1、grid.arrive×1、rewind×1、commission.failed×1、npc_seduce×1、npc_ask_big×1、commission.finish×1、rest.sleep×1、commission.pressure×1

## 內容面

- 【內部 id 外露】r26（form.fill）：「flavor_roster」
- 【內部 id 外露】r79（form.fill）：「flavor_roster」
- 【內部 id 外露】r81（form.fill）：「flavor_roster」
- 【內部 id 外露】r180（form.fill）：「flavor_roster」
- 【內部 id 外露】r184（form.fill）：「flavor_roster」
- 【內部 id 外露】r210（form.fill）：「flavor_roster」
- 【模板或標籤殘留】r269（battle.end）：「<results>」
- 【內部 id 外露】r273（form.fill）：「flavor_roster」
- 【內部 id 外露】r275（form.fill）：「flavor_roster」
- 【內部 id 外露】r357（form.fill）：「flavor_roster」
- 【內部 id 外露】r360（form.fill）：「flavor_roster」
- 【內部 id 外露】r535（form.fill）：「flavor_roster」
- 【內部 id 外露】r591（form.fill）：「flavor_roster」
- 【內部 id 外露】r593（form.fill）：「flavor_roster」
- 【內部 id 外露】r752（form.fill）：「flavor_roster」
- 【內部 id 外露】r754（form.fill）：「flavor_roster」
- 【內部 id 外露】r963（form.fill）：「flavor_roster」
- 【內部 id 外露】r987（form.fill）：「flavor_roster」

## 系統面

- 【refused】［#16］認識（npc.meet）：被擋下（「討債／回收・倉庫」進行中，只能做副本裡的事（探索、戰鬥、副本裡的事件）；要離開只有做完、撤退或全員倒下。）
- 【refused】［#17］認識（npc.meet）：被擋下（「討債／回收・倉庫」進行中，只能做副本裡的事（探索、戰鬥、副本裡的事件）；要離開只有做完、撤退或全員倒下。）
- 【refused】［#18］認識（npc.meet）：被擋下（「討債／回收・倉庫」進行中，只能做副本裡的事（探索、戰鬥、副本裡的事件）；要離開只有做完、撤退或全員倒下。）
- 【refused】［#20］認識（npc.meet）：被擋下（「討債／回收・倉庫」進行中，只能做副本裡的事（探索、戰鬥、副本裡的事件）；要離開只有做完、撤退或全員倒下。）
- 【refused】［#41］認識（npc.meet）：被擋下（「救援・檢查哨」進行中，只能做副本裡的事（探索、戰鬥、副本裡的事件）；要離開只有做完、撤退或全員倒下。）
- 【refused】［#45］認識（npc.meet）：被擋下（「救援・檢查哨」進行中，只能做副本裡的事（探索、戰鬥、副本裡的事件）；要離開只有做完、撤退或全員倒下。）
- 【refused】［#55］認識（npc.meet）：被擋下（「救援・攝影棚」進行中，只能做副本裡的事（探索、戰鬥、副本裡的事件）；要離開只有做完、撤退或全員倒下。）
- 【refused】［#65］認識（npc.meet）：被擋下（「救援・攝影棚」進行中，只能做副本裡的事（探索、戰鬥、副本裡的事件）；要離開只有做完、撤退或全員倒下。）
- 【refused】［#67］認識（npc.meet）：被擋下（「救援・攝影棚」進行中，只能做副本裡的事（探索、戰鬥、副本裡的事件）；要離開只有做完、撤退或全員倒下。）
- 【refused】［#73］認識（npc.meet）：被擋下（「救援・攝影棚」進行中，只能做副本裡的事（探索、戰鬥、副本裡的事件）；要離開只有做完、撤退或全員倒下。）
- 【refused】［#74］認識（npc.meet）：被擋下（「救援・攝影棚」進行中，只能做副本裡的事（探索、戰鬥、副本裡的事件）；要離開只有做完、撤退或全員倒下。）
- 【refused】［#86］認識（npc.meet）：被擋下（「救援・攝影棚」進行中，只能做副本裡的事（探索、戰鬥、副本裡的事件）；要離開只有做完、撤退或全員倒下。）
- 【refused】［#87］認識（npc.meet）：被擋下（「救援・攝影棚」進行中，只能做副本裡的事（探索、戰鬥、副本裡的事件）；要離開只有做完、撤退或全員倒下。）
- 【refused】［#88］行動：交涉（大請託） 孫國強：被擋下（「救援・攝影棚」進行中，只能做副本裡的事（探索、戰鬥、副本裡的事件）；要離開只有做完、撤退或全員倒下。）
- 【refused】［#91］行動：誘惑 宋秀英：被擋下（「救援・攝影棚」進行中，只能做副本裡的事（探索、戰鬥、副本裡的事件）；要離開只有做完、撤退或全員倒下。）

## 流水帳

- #1 第 1 天 8 點 b_oldport_crater_bay：往別的街區：→ b_oldport_crater_bay
- #2 第 1 天 8 點 b_oldport_crater_bay：自由行動：我試著打聽阿蓮最近在忙什麼
- #3 第 1 天 9 點 b_oldport_crater_bay：自由行動：我在牆上的塗鴉裡找有沒有幫派留下的記號
- #4 第 1 天 9 點 b_oldport_container_city：往別的街區：→ b_oldport_container_city
- #5 第 1 天 9 點 b_oldport_container_city：自由行動：我找個安靜的地方小睡十分鐘
- #6 第 1 天 10 點 b_oldport_night_market：往別的街區：→ b_oldport_night_market
- #7 第 1 天 10 點 br_oldport_boardwalk：往別的街區：→ br_oldport_boardwalk
- #8 第 1 天 10 點 b_oldport_pier：往別的街區：→ b_oldport_pier
- #9 第 1 天 10 點 b_oldport_pier：接委託：接 討債／回收・倉庫（fx_alian）
- #10 第 1 天 10 點 b_oldport_pier：進店逛逛：進 真白的車廠
- #11 第 1 天 11 點 b_oldport_pier：自由行動：我買一杯最便宜的飲料，順便跟老闆搭話
- #12 第 1 天 11 點 br_senbon_south：往別的街區：→ br_senbon_south
- #13 第 1 天 11 點 b_sakuramachi_senbon：往別的街區：→ b_sakuramachi_senbon
- #14 第 1 天 12 點 br_sakuramachi_stone_steps：往別的街區：→ br_sakuramachi_stone_steps
- 戰鬥 win
- #15 第 1 天 15 點 b_hive_atrium：做委託的一個階段：委託第 2 階段 → face／active
- #16 第 1 天 16 點 b_hive_atrium：自由行動：我靠著欄杆抽菸，裝作若無其事地觀察人群
- #17 第 1 天 16 點 b_hive_atrium：自由行動：我幫一個提著重物的老人把東西搬上樓
- #18 第 1 天 18 點 b_hive_atrium：做委託的一個階段：委託第 2 階段 → face／active
- #19 第 1 天 19 點 b_hive_atrium：自由行動：我坐在路邊整理今天聽到的消息
- 事件 cm_client_extra／o2
- #20 第 1 天 13 點 b_hive_atrium：做委託的一個階段：委託第 3 階段 → 副本結束／failed
- #21 第 1 天 14 點 b_hive_atrium：跟附近的人互動：聊天 黃知秋
- #22 第 1 天 14 點 b_hive_atrium：跟附近的人互動：交涉（小請託） 鄭星河
- #23 第 1 天 14 點 b_hive_west：往別的街區：→ b_hive_west
- #24 第 1 天 14 點 b_hive_west：接委託：接 救援・檢查哨（fx_alian）
- #25 第 1 天 15 點 b_hive_west：進店逛逛：進 自助洗衣
- #26 第 1 天 15 點 b_hive_west：進店逛逛：進 小吃街
- #27 第 1 天 15 點 b_hive_west：進店逛逛：進 潛艙店
- #28 第 1 天 15 點 b_hive_west：進店逛逛：進 二手義體攤
- #29 第 1 天 15 點 br_canal_bridge：往別的街區：→ br_canal_bridge
- #30 第 1 天 15 點 b_oldport_warehouse：往別的街區：→ b_oldport_warehouse
- #31 第 1 天 16 點 b_oldport_warehouse：進店逛逛：進 廢倉庫群
- #32 第 1 天 16 點 b_oldport_warehouse：跟附近的人互動：誘惑 鐵蘭
- #33 第 1 天 17 點 b_oldport_container_city：往別的街區：→ b_oldport_container_city
- #34 第 1 天 17 點 b_oldport_container_city：跟附近的人互動：威嚇 胡星辰
- #35 第 1 天 18 點 b_oldport_container_city：跟附近的人互動：交涉（大請託） 胡星辰
- #36 第 1 天 18 點 b_oldport_container_city：進店逛逛：進 小診所
- #37 第 1 天 18 點 b_oldport_container_city：自由行動：我試著跟附近的店員打好關係
- #38 第 1 天 18 點 b_under_drain_hall：往別的街區：→ b_under_drain_hall
- #39 第 1 天 21 點 b_hive_atrium：做委託的一個階段：委託第 1 階段 → face／active
- #40 第 1 天 22 點 b_hive_atrium：自由行動：我走進一條沒走過的小巷探探路
- #41 第 2 天 0 點 b_hive_atrium：做委託的一個階段：委託第 2 階段 → face／active
- #42 第 2 天 0 點 b_hive_atrium：自由行動：我跟蹤一個看起來鬼鬼祟祟的人一小段路
- #43 第 2 天 1 點 b_hive_atrium：自由行動：我走進一條沒走過的小巷探探路
- #44 第 2 天 2 點 b_hive_atrium：自由行動：我在天井市場的攤子之間殺價，想用最少的錢買到吃的
- #45 第 2 天 3 點 b_hive_atrium：自由行動：我坐在路邊整理今天聽到的消息
- #46 第 2 天 3 點 b_hive_atrium：自由行動：我拿出終端，查一下附近的懸賞
- 事件 cm_civilian_witness／o2
- #47 第 2 天 5 點 b_hive_atrium：做委託的一個階段：委託第 3 階段 → 副本結束／done
- #48 第 2 天 6 點 b_hive_atrium：自由行動：我幫一個提著重物的老人把東西搬上樓
- #49 第 2 天 14 點 b_hive_atrium：休息：睡覺
- 事件 ev_st_sleep_robbed／o1
- #50 第 2 天 14 點 b_hive_atrium：接委託：接 救援・攝影棚（fx_alian）
- #51 第 2 天 14 點 b_hive_atrium：跟附近的人互動：交涉（中請託） 鄭星河
- #52 第 2 天 15 點 b_hive_atrium：跟附近的人互動：交涉（中請託） 武德明
- #53 第 2 天 15 點 b_hive_atrium：跟附近的人互動：威嚇 鄭雨辰
- 事件 cm_client_extra：做別的
- #54 第 2 天 18 點 b_hive_atrium：做委託的一個階段：委託第 1 階段 → face／active
- #55 第 2 天 18 點 b_hive_atrium：自由行動：我試著跟附近的店員打好關係
- #56 第 2 天 20 點 b_hive_atrium：做委託的一個階段：委託第 2 階段 → face／active
- #57 第 2 天 21 點 b_hive_atrium：自由行動：我找個角落坐下，聽旁邊的人在聊什麼
- #58 第 2 天 22 點 b_hive_atrium：自由行動：我在天井市場的攤子之間殺價，想用最少的錢買到吃的
- #59 第 2 天 22 點 b_hive_atrium：做委託的一個階段：委託第 3 階段 → branch／active
- #60 第 2 天 23 點 b_hive_atrium：自由行動：我問路過的人最近這一帶有什麼新鮮事
- #61 第 2 天 23 點 b_hive_atrium：做委託的一個階段：委託第 3 階段 → branch／active
- #62 第 3 天 0 點 b_hive_atrium：自由行動：我在天井市場的攤子之間殺價，想用最少的錢買到吃的
- #63 第 3 天 1 點 b_hive_atrium：自由行動：我拿出終端，查一下附近的懸賞
- #64 第 3 天 2 點 b_hive_atrium：自由行動：我拿出終端，查一下附近的懸賞
- #65 第 3 天 2 點 b_hive_atrium：自由行動：我靠著欄杆抽菸，裝作若無其事地觀察人群
- #66 第 3 天 3 點 b_hive_atrium：自由行動：我盯著街上的監視器，看看它轉向哪裡
- #67 第 3 天 3 點 b_hive_atrium：自由行動：我試著撬開一個被丟在路邊的置物櫃
- #68 第 3 天 4 點 b_hive_atrium：自由行動：我找個角落坐下，聽旁邊的人在聊什麼
- #69 第 3 天 4 點 b_hive_atrium：自由行動：我在天井市場找找有沒有人在徵臨時工
- #70 第 3 天 5 點 b_hive_atrium：自由行動：我檢查一下身上的裝備有沒有哪裡壞了
- #71 第 3 天 6 點 b_hive_atrium：自由行動：我在天井市場找一個能看到整條街的高處
- #72 第 3 天 6 點 b_hive_atrium：自由行動：我去看看公告欄上有沒有尋人啟事
- #73 第 3 天 6 點 b_hive_atrium：做委託的一個階段：委託第 3 階段 → branch／active
- #74 第 3 天 6 點 b_hive_atrium：做委託的一個階段：委託第 3 階段 → branch／active
- #75 第 3 天 7 點 b_hive_atrium：自由行動：我在天井市場的攤子之間殺價，想用最少的錢買到吃的
- #76 第 3 天 7 點 b_hive_atrium：做委託的一個階段：委託第 3 階段 → branch／active
- #77 第 3 天 7 點 b_hive_atrium：自由行動：我買一杯最便宜的飲料，順便跟老闆搭話
- #78 第 3 天 8 點 b_hive_atrium：跟附近的人互動：威嚇 孫國強
- #79 第 3 天 8 點 b_hive_atrium：做委託的一個階段：委託第 3 階段 → branch／active
- #80 第 3 天 8 點 b_hive_atrium：自由行動：我找個安靜的地方小睡十分鐘
- #81 第 3 天 8 點 b_hive_atrium：做委託的一個階段：委託第 3 階段 → branch／active
- #82 第 3 天 8 點 b_hive_atrium：做委託的一個階段：委託第 3 階段 → branch／active
- #83 第 3 天 9 點 b_hive_atrium：自由行動：我盯著街上的監視器，看看它轉向哪裡
- #84 第 3 天 9 點 b_hive_atrium：做委託的一個階段：委託第 3 階段 → branch／active
- #85 第 3 天 9 點 b_hive_atrium：做委託的一個階段：委託第 3 階段 → branch／active
- #86 第 3 天 9 點 b_hive_atrium：自由行動：我檢查一下身上的裝備有沒有哪裡壞了
- #87 第 3 天 10 點 b_hive_atrium：自由行動：我在網路上搜尋天井市場最近發生過的事
- #88 第 3 天 10 點 b_hive_atrium：跟附近的人互動：交涉（大請託） 孫國強
- #89 第 3 天 10 點 b_hive_atrium：做委託的一個階段：委託第 3 階段 → branch／active
- #90 第 3 天 11 點 b_hive_atrium：自由行動：我找個安靜的地方小睡十分鐘
- #91 第 3 天 11 點 b_hive_atrium：跟附近的人互動：誘惑 宋秀英
- #92 第 3 天 11 點 b_hive_atrium：自由行動：我在牆上的塗鴉裡找有沒有幫派留下的記號
- #93 第 3 天 12 點 b_hive_atrium：跟附近的人互動：聊天 孫國強
- #94 第 3 天 12 點 b_hive_atrium：跟附近的人互動：交涉（小請託） 鄭星河
- #95 第 3 天 13 點 b_hive_atrium：自由行動：我試著打聽阿蓮最近在忙什麼
- #96 第 3 天 13 點 b_hive_atrium：做委託的一個階段：委託第 3 階段 → branch／active
- #97 第 3 天 13 點 b_hive_atrium：自由行動：我對著櫥窗整理頭髮，順便看身後有沒有人跟著
- #98 第 3 天 14 點 b_hive_atrium：自由行動：我在網路上搜尋天井市場最近發生過的事
- #99 第 3 天 14 點 b_hive_atrium：自由行動：我找個角落坐下，聽旁邊的人在聊什麼
- #100 第 3 天 17 點 b_hive_atrium：自由行動：我幫一個提著重物的老人把東西搬上樓
