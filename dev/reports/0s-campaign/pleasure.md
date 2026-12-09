# 0s 長局：pleasure（50／150 步）

自動產生（tests/real-ai/campaign.test.ts；2026-12-09T16:30:43.776Z）。

## 概況

- 遊戲時間：到第 2 天 10 點；斷掉的步 0；存讀 0 次
- AI：116 次呼叫、220286 token、約 US$0.049、錯誤 3、拒絕 0
- 重試 0、用規則代替 0、被擋 2、日誌不一致 0

## 涵蓋率

- 地區 5／8（62.5%）：kabuki42、hive、rustbelt、oldport、under
- 街區 17／69（24.6%）
- 事件 4／795（0.5%）：ev_st_sleep_coat、ev_ad_drug_nectar_trial、cm_body_found、ev_st_port_chrome_toll
- 任務 0／188（0.0%）：
- NPC 4；互動 npc_ask_mid×1、npc_chat×4、npc_intimidate×1；自由行動 14
- 打工 0／19（0.0%）：
- 店 0／52（0.0%）；設施 7
- 成人場景 0；戰鬥 3；戰敗事件 無
- 報告動作：grid.move×38、world.arrive×23、free×14、text.fill×5、form.fill×5、npc.meet×4、event.open×4、event.close×4、npc_chat×4、roster.join×3、commission.face×3、commission.branch×3、battle.end×3、world.enter×2、world.leave×2、commission.milestone×2、character.afterglow×2、game.new×1、creation.commit×1、quest.start×1、quest.seen×1、npc_ask_mid×1、fixer.accept×1、director.queue×1、fixer.go×1、commission.enter×1、grid.arrive×1、defeat.pending×1、defeat.accept×1、rewind×1、commission.failed×1、fixer.payout×1、npc_intimidate×1

## 內容面

- 【內部 id 外露】r23（form.fill）：「flavor_roster」
- 【內部 id 外露】r37（form.fill）：「flavor_roster」
- 【內部 id 外露】r43（form.fill）：「flavor_roster」
- 【模板或標籤殘留】r147（battle.end）：「<results>」
- 【內部 id 外露】r241（form.fill）：「flavor_roster」
- 【內部 id 外露】r249（form.fill）：「flavor_roster」

## 系統面

- 【refused】［#21］認識（npc.meet）：被擋下（「討債／回收・倉庫」進行中，只能做副本裡的事（探索、戰鬥、副本裡的事件）；要離開只有做完、撤退或全員倒下。）
- 【refused】［#22］認識（npc.meet）：被擋下（「討債／回收・倉庫」進行中，只能做副本裡的事（探索、戰鬥、副本裡的事件）；要離開只有做完、撤退或全員倒下。）

## 流水帳

- #1 第 1 天 8 點 b_kabuki42_mid_south：往別的街區：→ b_kabuki42_mid_south
- #2 第 1 天 8 點 b_kabuki42_mid_south：跟附近的人互動：交涉（中請託） 金恩雅
- #3 第 1 天 8 點 b_kabuki42_mid_south：接委託：接 討債／回收・倉庫（fx_alian）
- #4 第 1 天 9 點 b_kabuki42_mid_south：進店逛逛：進 遊戲中心
- #5 第 1 天 9 點 b_kabuki42_mid_south：進店逛逛：進 帶子街
- #6 第 1 天 9 點 b_kabuki42_mid_south：自由行動：我在中城段・南找一個能看到整條街的高處
- #7 第 1 天 10 點 b_kabuki42_mid_south：自由行動：我靠著欄杆抽菸，裝作若無其事地觀察人群
- #8 第 1 天 10 點 b_kabuki42_mid_north：往別的街區：→ b_kabuki42_mid_north
- #9 第 1 天 10 點 b_kabuki42_mid_north：進店逛逛：進 拉客的街口
- #10 第 1 天 10 點 b_kabuki42_mid_north：進店逛逛：進 拉客的街口
- #11 第 1 天 11 點 b_kabuki42_mid_north：跟附近的人互動：聊天 唐惠如
- #12 第 1 天 11 點 b_kabuki42_upper：往別的街區：→ b_kabuki42_upper
- #13 第 1 天 13 點 b_kabuki42_upper：跟附近的人互動：聊天 藤原優子
- #14 第 1 天 13 點 br_crown_gate_south：往別的街區：→ br_crown_gate_south
- #15 第 1 天 14 點 br_crown_gate_south：自由行動：我問路過的人最近這一帶有什麼新鮮事
- #16 第 1 天 14 點 br_crown_gate_south：自由行動：我在網路上搜尋冠冕門・南最近發生過的事
- #17 第 1 天 15 點 br_crown_gate_south：自由行動：我去看看公告欄上有沒有尋人啟事
- 戰鬥 win
- #18 第 1 天 18 點 b_hive_atrium：做委託的一個階段：委託第 2 階段 → face／active
- #19 第 1 天 18 點 b_hive_atrium：自由行動：我找個安靜的地方小睡十分鐘
- 事件 cm_body_found／o1
- #20 第 1 天 20 點 b_hive_atrium：做委託的一個階段：委託第 2 階段 → face／active
- #21 第 1 天 21 點 b_hive_atrium：自由行動：我在網路上搜尋天井市場最近發生過的事
- #22 第 1 天 21 點 b_hive_atrium：自由行動：我在天井市場四處看看，留意有沒有什麼不對勁的地方
- #23 第 1 天 22 點 b_hive_atrium：自由行動：我試著打聽阿蓮最近在忙什麼
- #24 第 1 天 22 點 b_hive_atrium：自由行動：我在牆上的塗鴉裡找有沒有幫派留下的記號
- #25 第 1 天 16 點 b_hive_atrium：做委託的一個階段：委託第 3 階段 → 副本結束／failed
- #26 第 1 天 16 點 b_hive_tower4：往別的街區：→ b_hive_tower4
- #27 第 1 天 17 點 b_hive_east：往別的街區：→ b_hive_east
- #28 第 1 天 17 點 br_east_gate：往別的街區：→ br_east_gate
- #29 第 1 天 17 點 b_rustbelt_east_gate：往別的街區：→ b_rustbelt_east_gate
- #30 第 1 天 18 點 br_rustbelt_road_rose：往別的街區：→ br_rustbelt_road_rose
- #31 第 1 天 19 點 b_rustbelt_rose_station：往別的街區：→ b_rustbelt_rose_station
- #32 第 1 天 20 點 b_rustbelt_rose_station：跟附近的人互動：聊天 鉚釘
- #33 第 1 天 21 點 b_rustbelt_boneyard：往別的街區：→ b_rustbelt_boneyard
- #34 第 1 天 22 點 b_rustbelt_boneyard：進店逛逛：進 磅秤站
- #35 第 1 天 22 點 b_rustbelt_boneyard：自由行動：我檢查一下身上的裝備有沒有哪裡壞了
- #36 第 1 天 23 點 b_rustbelt_boneyard：自由行動：我對著櫥窗整理頭髮，順便看身後有沒有人跟著
- #37 第 1 天 23 點 b_rustbelt_boneyard：自由行動：我去看看公告欄上有沒有尋人啟事
- #38 第 2 天 2 點 b_rustbelt_boneyard：進店逛逛：進 外環巴士「骨場」
- #39 第 2 天 3 點 b_rustbelt_boneyard：自由行動：我幫一個提著重物的老人把東西搬上樓
- #40 第 2 天 5 點 b_rustbelt_boneyard：進店逛逛：進 拾荒者的棚
- #41 第 2 天 6 點 b_rustbelt_boneyard：進店逛逛：進 撿零件的堆
- #42 第 2 天 7 點 b_rustbelt_rose_station：往別的街區：→ b_rustbelt_rose_station
- #43 第 2 天 7 點 b_rustbelt_rose_station：跟附近的人互動：威嚇 鉚釘
- #44 第 2 天 7 點 b_rustbelt_boneyard：往別的街區：→ b_rustbelt_boneyard
- #45 第 2 天 7 點 b_rustbelt_rose_station：往別的街區：→ b_rustbelt_rose_station
- #46 第 2 天 8 點 b_rustbelt_rose_station：跟附近的人互動：聊天 鉚釘
- #47 第 2 天 10 點 br_south_gate：往別的街區：→ br_south_gate
- #48 第 2 天 10 點 b_oldport_warehouse：往別的街區：→ b_oldport_warehouse
- #49 第 2 天 10 點 b_oldport_container_city：往別的街區：→ b_oldport_container_city
- #50 第 2 天 10 點 b_under_drain_hall：往別的街區：→ b_under_drain_hall
