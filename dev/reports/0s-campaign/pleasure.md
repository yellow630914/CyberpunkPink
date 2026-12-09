# 0s 長局：pleasure（50／150 步）

自動產生（tests/real-ai/campaign.test.ts；2026-12-09T21:26:23.590Z）。

## 概況

- 遊戲時間：到第 4 天 2 點；斷掉的步 0；存讀 0 次
- AI：96 次呼叫、211669 token、約 US$0.043、錯誤 0、拒絕 0
- 重試 6、用規則代替 0、被擋 0、日誌不一致 0

## 涵蓋率

- 地區 6／8（75.0%）：kabuki42、under、hive、sakuramachi、oldport、rustbelt
- 街區 17／69（24.6%）
- 事件 6／795（0.8%）：ev_ad_drug_nectar_trial、ev_st_sleep_coat、ev_st_hive_peach_night、ev_st_bridge_south_toll、ev_st_rust_boneyard_scale、ev_ad_venue_overload_floor
- 任務 2／188（1.1%）：fx_lian、org_pleasure
- NPC 5；互動 npc_seduce×1、npc_chat×3、npc_ask_big×1；自由行動 10
- 打工 4／19（21.1%）：jb_overload_bar、jb_rose_garage、jb_forge_sparring、jb_peach_night
- 店 1／52（1.9%）；設施 18
- 成人場景 0；戰鬥 0；戰敗事件 無
- 報告動作：grid.move×78、world.arrive×56、world.enter×11、world.leave×11、free×10、text.fill×7、event.open×6、event.close×6、npc.meet×5、form.fill×5、work.shift×4、roster.join×3、quest.seen×3、npc_chat×3、quest.node×2、game.new×1、creation.commit×1、quest.start×1、rest.sleep×1、npc_seduce×1、condition.end×1、trade.checkout×1、fixer.accept×1、quest.open×1、npc_ask_big×1

## 內容面

- （沒有）

## 每次呼叫的英文片語（依任務）

- 呼叫 96；含英文片語的呼叫 0

## 系統面

- 軟斷點「#4」：帝國座・午夜騎兵只在週四深夜才開，現在沒開。【at shift (/home/user/CyberpunkPink/engine/src/features/work/shift.ts:248:20) ← at /home/user/CyberpunkPink/engine/tests/real-ai/campaign.test.ts:274:33】

## 流水帳

- #1 第 1 天 16 點 b_kabuki42_lower：休息：睡覺
- #2 第 1 天 16 點 b_kabuki42_lower：跟附近的人互動：誘惑 琥珀
- #3 第 1 天 16 點 b_kabuki42_lower：進店逛逛：進 地鐵紅線「番街下城」
- #5 第 1 天 18 點 b_kabuki42_upper：進店逛逛：進 萬華鏡街頭棚
- #6 第 1 天 18 點 b_kabuki42_mid_north：往別的街區：→ b_kabuki42_mid_north
- #7 第 1 天 19 點 b_kabuki42_mid_north：進店逛逛：進 牆報板
- #8 第 1 天 23 點 b_kabuki42_mid_north：進店逛逛：進 過載，打工 jb_overload_bar
- #9 第 2 天 0 點 br_lantern_alley：往別的街區：→ br_lantern_alley
- #10 第 2 天 1 點 b_kabuki42_mid_south：去店裡買東西：在 s_kabuki42_mid_south_f7 沒有買得起的
- #11 第 2 天 1 點 b_under_platform_market：往別的街區：→ b_under_platform_market
- #12 第 2 天 1 點 b_hive_atrium：往別的街區：→ b_hive_atrium
- #13 第 2 天 2 點 b_hive_west：往別的街區：→ b_hive_west
- #14 第 2 天 3 點 b_sakuramachi_denki：自由行動：我靠著欄杆抽菸，裝作若無其事地觀察人群
- #15 第 2 天 3 點 b_sakuramachi_denki：進店逛逛：進 潛艙店
- #16 第 2 天 3 點 b_sakuramachi_denki：進店逛逛：進 輕軌環線「櫻町」
- #17 第 2 天 4 點 b_oldport_night_market：自由行動：我找個安靜的地方小睡十分鐘
- #18 第 2 天 5 點 b_oldport_container_city：往別的街區：→ b_oldport_container_city
- #19 第 2 天 5 點 b_oldport_container_city：進店逛逛：進 貨櫃住宅（七八層，鷹架與繩橋）
- #20 第 2 天 5 點 b_oldport_container_city：跟附近的人互動：聊天 廖耀祖
- #21 第 2 天 6 點 b_under_drain_hall：往別的街區：→ b_under_drain_hall
- #22 第 2 天 7 點 b_under_platform_market：去店裡買東西：在 s_under_platform_market_f1 買 fu_restraint
- #23 第 2 天 7 點 b_under_platform_market：跟附近的人互動：聊天 艾莉森·坎貝爾
- #24 第 2 天 7 點 b_under_platform_market：接委託：接 救援・攝影棚（fx_alian）
- #25 第 2 天 7 點 br_under_shaft_relay：往別的街區：→ br_under_shaft_relay
- #26 第 2 天 8 點 br_under_shaft_relay：自由行動：我對著櫥窗整理頭髮，順便看身後有沒有人跟著
- #27 第 2 天 9 點 b_sakuramachi_denki：去店裡買東西：在 s_sakuramachi_denki_f6 沒有買得起的
- #28 第 2 天 10 點 b_hive_atrium：跟任務走：任務 阿蓮「帳」／行規：check
- #29 第 2 天 11 點 b_hive_atrium：自由行動：我在天井市場四處看看，留意有沒有什麼不對勁的地方
- #30 第 2 天 11 點 b_hive_atrium：跟附近的人互動：交涉（大請託） 阿蓮
- #31 第 2 天 18 點 b_rustbelt_rose_station：去打工：打工 jb_rose_garage
- #32 第 2 天 20 點 b_rustbelt_rose_station：進店逛逛：進 載具改裝
- #33 第 2 天 22 點 b_rustbelt_boneyard：往別的街區：→ b_rustbelt_boneyard
- #34 第 2 天 22 點 b_rustbelt_boneyard：進店逛逛：進 磅秤站
- #35 第 2 天 23 點 b_rustbelt_boneyard：自由行動：我靠著欄杆抽菸，裝作若無其事地觀察人群
- #36 第 3 天 0 點 b_rustbelt_boneyard：自由行動：我在網路上搜尋骨場最近發生過的事
- #37 第 3 天 2 點 b_rustbelt_boneyard：進店逛逛：進 一台還在動的吊臂
- 事件 ev_st_rust_boneyard_scale／o1
- #38 第 3 天 8 點 b_rustbelt_boneyard：進店逛逛：進 撿零件的堆
- #39 第 3 天 9 點 b_rustbelt_boneyard：自由行動：我走進一條沒走過的小巷探探路
- #40 第 3 天 9 點 b_rustbelt_boneyard：自由行動：我在骨場四處看看，留意有沒有什麼不對勁的地方
- #41 第 3 天 10 點 b_rustbelt_boneyard：自由行動：我盯著街上的監視器，看看它轉向哪裡
- #42 第 3 天 17 點 b_oldport_warehouse：去打工：打工 jb_forge_sparring
- #43 第 3 天 17 點 b_oldport_warehouse：自由行動：我在倉庫區找找有沒有人在徵臨時工
- #44 第 3 天 18 點 br_south_gate：往別的街區：→ br_south_gate
- #45 第 3 天 18 點 b_oldport_warehouse：往別的街區：→ b_oldport_warehouse
- #46 第 3 天 18 點 b_oldport_container_city：往別的街區：→ b_oldport_container_city
- #47 第 3 天 18 點 b_oldport_container_city：跟附近的人互動：聊天 汪素琴
- 事件 ev_ad_venue_overload_floor／o1
- #48 第 3 天 20 點 b_kabuki42_mid_north：跟任務走：任務 歡場的開場／半夢的後門：（沒有動作）
- #49 第 3 天 20 點 b_kabuki42_upper：往別的街區：→ b_kabuki42_upper
- #50 第 4 天 2 點 b_hive_atrium：去打工：打工 jb_peach_night
