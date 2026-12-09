# 0s 長局：under（50／150 步）

自動產生（tests/real-ai/campaign.test.ts；2026-12-09T17:41:09.125Z）。

## 概況

- 遊戲時間：到第 2 天 23 點；斷掉的步 0；存讀 0 次
- AI：202 次呼叫、385982 token、約 US$0.088、錯誤 3、拒絕 0
- 重試 1、用規則代替 0、被擋 10、日誌不一致 0

## 涵蓋率

- 地區 4／8（50.0%）：under、hive、oldport、kabuki42
- 街區 8／69（11.6%）
- 事件 5／795（0.6%）：ev_st_sleep_coat、ev_st_under_lost_marks、ev_ms_balloon_wire、ev_st_under_barter、df_robbed_nora_roof×3
- 任務 2／188（1.1%）：org_under、fx_lian
- NPC 4；互動 npc_ask_big×3、npc_seduce×1、npc_intimidate×1；自由行動 24
- 打工 1／19（5.3%）：jb_overload_bar
- 店 1／52（1.9%）；設施 5
- 成人場景 3；戰鬥 7；戰敗事件 無
- 報告動作：grid.move×50、world.arrive×34、free×24、text.fill×9、event.open×7、event.close×7、form.fill×7、commission.branch×7、battle.end×7、world.enter×6、world.leave×6、commission.face×5、npc.meet×4、defeat.pending×4、defeat.accept×4、roster.join×3、quest.seen×3、npc_ask_big×3、commission.milestone×3、event.choose×3、scene.end×3、quest.node×2、fixer.accept×2、fixer.go×2、commission.enter×2、condition.end×2、game.new×1、creation.commit×1、quest.start×1、trade.checkout×1、quest.open×1、grid.arrive×1、rewind×1、commission.failed×1、fixer.payout×1、rest.sleep×1、npc_seduce×1、work.shift×1、npc_intimidate×1、commission.pressure×1

## 內容面

- （沒有）

## 系統面

- 【refused】［#18］認識（npc.meet）：被擋下（「討債／回收・倉庫」進行中，只能做副本裡的事（探索、戰鬥、副本裡的事件）；要離開只有做完、撤退或全員倒下。）
- 【refused】［#34］認識（npc.meet）：被擋下（「救援・攝影棚」進行中，只能做副本裡的事（探索、戰鬥、副本裡的事件）；要離開只有做完、撤退或全員倒下。）
- 【refused】［#35］認識（npc.meet）：被擋下（「救援・攝影棚」進行中，只能做副本裡的事（探索、戰鬥、副本裡的事件）；要離開只有做完、撤退或全員倒下。）
- 【refused】［#36］認識（npc.meet）：被擋下（「救援・攝影棚」進行中，只能做副本裡的事（探索、戰鬥、副本裡的事件）；要離開只有做完、撤退或全員倒下。）
- 【refused】［#37］認識（npc.meet）：被擋下（「救援・攝影棚」進行中，只能做副本裡的事（探索、戰鬥、副本裡的事件）；要離開只有做完、撤退或全員倒下。）
- 【refused】［#38］認識（npc.meet）：被擋下（「救援・攝影棚」進行中，只能做副本裡的事（探索、戰鬥、副本裡的事件）；要離開只有做完、撤退或全員倒下。）
- 【refused】［#41］認識（npc.meet）：被擋下（「救援・攝影棚」進行中，只能做副本裡的事（探索、戰鬥、副本裡的事件）；要離開只有做完、撤退或全員倒下。）
- 【refused】［#45］認識（npc.meet）：被擋下（「救援・攝影棚」進行中，只能做副本裡的事（探索、戰鬥、副本裡的事件）；要離開只有做完、撤退或全員倒下。）
- 【refused】［#47］認識（npc.meet）：被擋下（「救援・攝影棚」進行中，只能做副本裡的事（探索、戰鬥、副本裡的事件）；要離開只有做完、撤退或全員倒下。）
- 【refused】［#50］認識（npc.meet）：被擋下（「救援・攝影棚」進行中，只能做副本裡的事（探索、戰鬥、副本裡的事件）；要離開只有做完、撤退或全員倒下。）

## 流水帳

- #1 第 1 天 8 點 b_hive_atrium：往別的街區：→ b_hive_atrium
- #2 第 1 天 8 點 b_hive_atrium：自由行動：我拿出終端，查一下附近的懸賞
- #3 第 1 天 9 點 b_hive_atrium：跟附近的人互動：交涉（大請託） 杜有才
- #4 第 1 天 10 點 b_under_bookstreet：跟任務走：任務 地下層的開場／書店：（沒有動作）
- #5 第 1 天 12 點 b_hive_atrium：去店裡買東西：在 s_hive_atrium_f4 買 fu_charger
- #6 第 1 天 12 點 b_hive_west：往別的街區：→ b_hive_west
- #7 第 1 天 13 點 b_hive_west：跟附近的人互動：交涉（大請託） 潘妮
- #8 第 1 天 13 點 br_canal_bridge：往別的街區：→ br_canal_bridge
- #9 第 1 天 13 點 br_canal_bridge：自由行動：我坐在路邊整理今天聽到的消息
- #10 第 1 天 14 點 b_hive_atrium：跟任務走：任務 阿蓮「帳」／行規：check
- #11 第 1 天 14 點 b_hive_atrium：接委託：接 討債／回收・倉庫（fx_alian）
- 戰鬥 win
- #12 第 1 天 16 點 b_hive_atrium：做委託的一個階段：委託第 2 階段 → face／active
- #13 第 1 天 18 點 b_hive_atrium：做委託的一個階段：委託第 2 階段 → face／active
- #14 第 1 天 18 點 b_hive_atrium：自由行動：我在牆上的塗鴉裡找有沒有幫派留下的記號
- #15 第 1 天 19 點 b_hive_atrium：自由行動：我問路過的人最近這一帶有什麼新鮮事
- #16 第 1 天 20 點 b_hive_atrium：自由行動：我走進一條沒走過的小巷探探路
- #17 第 1 天 21 點 b_hive_atrium：自由行動：我在天井市場找找有沒有人在徵臨時工
- #18 第 1 天 14 點 b_hive_atrium：做委託的一個階段：委託第 3 階段 → 副本結束／failed
- #19 第 1 天 22 點 b_hive_atrium：休息：睡覺
- #20 第 1 天 22 點 b_hive_atrium：跟附近的人互動：交涉（大請託） 阿蓮
- #21 第 1 天 23 點 b_hive_atrium：跟附近的人互動：誘惑 阿蓮
- #22 第 2 天 0 點 b_oldport_night_market：去店裡買東西：在 s_oldport_night_market_f4 沒有買得起的
- #23 第 2 天 0 點 b_oldport_night_market：接委託：接 救援・攝影棚（fx_alian）
- #24 第 2 天 6 點 b_kabuki42_mid_north：去打工：打工 jb_overload_bar
- #25 第 2 天 6 點 b_kabuki42_upper：往別的街區：→ b_kabuki42_upper
- #26 第 2 天 6 點 b_kabuki42_upper：進店逛逛：進 市警四十二番街分局（附拘留所）
- #27 第 2 天 6 點 b_kabuki42_upper：跟附近的人互動：威嚇 沈克
- #28 第 2 天 6 點 b_kabuki42_upper：進店逛逛：進 地鐵紅線「番街上城」
- #29 第 2 天 10 點 b_hive_atrium：做委託的一個階段：委託第 1 階段 → face／active
- #30 第 2 天 12 點 b_hive_atrium：自由行動：我幫一個提著重物的老人把東西搬上樓
- #31 第 2 天 12 點 b_hive_atrium：做委託的一個階段：委託第 2 階段 → branch／active
- #32 第 2 天 12 點 b_hive_atrium：做委託的一個階段：委託第 2 階段 → branch／active
- #33 第 2 天 12 點 b_hive_atrium：自由行動：我對著櫥窗整理頭髮，順便看身後有沒有人跟著
- #34 第 2 天 13 點 b_hive_atrium：自由行動：我在網路上搜尋天井市場最近發生過的事
- #35 第 2 天 13 點 b_hive_atrium：自由行動：我在天井市場找一個能看到整條街的高處
- #36 第 2 天 14 點 b_hive_atrium：自由行動：我在天井市場找找有沒有人在徵臨時工
- #37 第 2 天 15 點 b_hive_atrium：自由行動：我去看看公告欄上有沒有尋人啟事
- #38 第 2 天 16 點 b_hive_atrium：自由行動：我問路過的人最近這一帶有什麼新鮮事
- #39 第 2 天 17 點 b_hive_atrium：自由行動：我幫一個提著重物的老人把東西搬上樓
- #40 第 2 天 17 點 b_hive_atrium：自由行動：我走進一條沒走過的小巷探探路
- #41 第 2 天 18 點 b_hive_atrium：自由行動：我檢查一下身上的裝備有沒有哪裡壞了
- #42 第 2 天 18 點 b_hive_atrium：自由行動：我走進一條沒走過的小巷探探路
- #43 第 2 天 19 點 b_hive_atrium：自由行動：我在網路上搜尋天井市場最近發生過的事
- #44 第 2 天 20 點 b_hive_atrium：自由行動：我在牆上的塗鴉裡找有沒有幫派留下的記號
- #45 第 2 天 20 點 b_hive_atrium：做委託的一個階段：委託第 2 階段 → branch／active
- #46 第 2 天 20 點 b_hive_atrium：自由行動：我盯著街上的監視器，看看它轉向哪裡
- #47 第 2 天 21 點 b_hive_atrium：自由行動：我拿出終端，查一下附近的懸賞
- #48 第 2 天 22 點 b_hive_atrium：自由行動：我在天井市場找一個能看到整條街的高處
- #49 第 2 天 22 點 b_hive_atrium：自由行動：我走進一條沒走過的小巷探探路
- #50 第 2 天 23 點 b_hive_atrium：自由行動：我走進一條沒走過的小巷探探路
