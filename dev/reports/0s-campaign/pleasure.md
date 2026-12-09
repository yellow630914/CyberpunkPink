# 0s 長局：pleasure（100／150 步）

自動產生（tests/real-ai/campaign.test.ts；2026-12-09T21:39:29.012Z）。

## 概況

- 遊戲時間：到第 6 天 21 點；斷掉的步 0；存讀 1 次
- AI：265 次呼叫、621101 token、約 US$0.135、錯誤 0、拒絕 0
- 重試 12、用規則代替 0、被擋 0、日誌不一致 0

## 涵蓋率

- 地區 6／8（75.0%）：kabuki42、under、hive、sakuramachi、oldport、rustbelt
- 街區 22／69（31.9%）
- 事件 13／795（1.6%）：ev_ad_drug_nectar_trial、ev_st_sleep_coat×2、ev_st_hive_peach_night×2、ev_st_bridge_south_toll、ev_st_rust_boneyard_scale、ev_ad_venue_overload_floor、df_robbed_nora_roof×4、ev_st_sleep_robbed、ev_st_under_lost_marks、ev_st_rust_convoy、df_chrome_forge_pit、ev_ad_venue_overload_dj、ev_st_hive_pink_leak
- 任務 2／188（1.1%）：fx_lian、org_pleasure
- NPC 10；互動 npc_seduce×1、npc_chat×3、npc_ask_big×1、npc_ask_small×3、npc_intimidate×1；自由行動 22
- 打工 8／19（42.1%）：jb_overload_bar、jb_rose_garage、jb_forge_sparring、jb_peach_night、jb_stitch_assistant、jb_calendar_studio、jb_uso_troupe、jb_platform_guide
- 店 2／52（3.8%）；設施 31
- 成人場景 2；戰鬥 6；戰敗事件 無
- 報告動作：grid.move×159、world.arrive×107、world.enter×26、world.leave×26、free×22、text.fill×19、event.open×18、event.close×18、form.fill×11、npc.meet×10、work.shift×10、battle.end×6、event.choose×6、commission.branch×5、defeat.pending×5、defeat.accept×5、trade.checkout×4、roster.join×3、quest.seen×3、condition.end×3、npc_chat×3、npc_ask_small×3、rest.sleep×2、quest.node×2、commission.face×2、scene.end×2、game.new×1、creation.commit×1、quest.start×1、npc_seduce×1、fixer.accept×1、quest.open×1、npc_ask_big×1、npc.life×1、fixer.go×1、commission.enter×1、commission.milestone×1、character.afterglow×1、commission.pressure×1、commission.retreat×1、rewind×1、npc_intimidate×1、bill.notice×1

## 內容面

- （沒有）

## 每次呼叫的英文片語（依任務）

- 呼叫 265；含英文片語的呼叫 0

## 系統面

- 軟斷點「#4」：帝國座・午夜騎兵只在週四深夜才開，現在沒開。【at shift (/home/user/CyberpunkPink/engine/src/features/work/shift.ts:248:20) ← at /home/user/CyberpunkPink/engine/tests/real-ai/campaign.test.ts:274:33】
- 軟斷點「#76」：半夢・人偶館要先選一種做法：人偶晶片（chip）、清醒模式（awake）。【at shift (/home/user/CyberpunkPink/engine/src/features/work/shift.ts:248:20) ← at /home/user/CyberpunkPink/engine/tests/real-ai/campaign.test.ts:274:33】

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
- #51 第 4 天 2 點 b_hive_atrium：進店逛逛：進 麵攤
- #52 第 4 天 3 點 b_hive_atrium：自由行動：我走進一條沒走過的小巷探探路
- #53 第 4 天 5 點 b_hive_tower4：去打工：打工 jb_stitch_assistant
- #54 第 4 天 6 點 b_hive_tower4：進店逛逛：進 洗衣間
- #55 第 4 天 6 點 b_hive_tower4：跟附近的人互動：交涉（小請託） 羅珊·安德森
- #56 第 4 天 6 點 b_hive_east：往別的街區：→ b_hive_east
- #57 第 4 天 7 點 b_hive_east：自由行動：我檢查一下身上的裝備有沒有哪裡壞了
- #58 第 4 天 9 點 b_hive_east：進店逛逛：進 月曆工坊，打工 jb_calendar_studio
- #59 第 4 天 10 點 br_east_gate：往別的街區：→ br_east_gate
- #60 第 4 天 10 點 br_east_gate：自由行動：我在東門四處看看，留意有沒有什麼不對勁的地方
- #61 第 4 天 10 點 b_rustbelt_east_gate：往別的街區：→ b_rustbelt_east_gate
- #62 第 4 天 11 點 b_rustbelt_east_gate：自由行動：我去看看公告欄上有沒有尋人啟事
- #63 第 4 天 11 點 b_rustbelt_east_gate：自由行動：我在網路上搜尋東門外最近發生過的事
- #64 第 4 天 14 點 b_hive_atrium：做委託的一個階段：委託第 1 階段 → face／active
- #65 第 4 天 14 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #66 第 4 天 14 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #67 第 4 天 14 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #68 第 4 天 14 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #69 同一階段打了 4 次還過不去，撤退
- #70 第 4 天 20 點 b_hive_atrium：休息：睡覺
- 事件 ev_st_sleep_robbed／o3
- #71 第 4 天 21 點 b_hive_atrium：跟附近的人互動：威嚇 朴在旭
- #72 第 4 天 21 點 b_hive_atrium：進店逛逛：進 牆報板
- #73 第 4 天 21 點 b_hive_atrium：自由行動：我在網路上搜尋天井市場最近發生過的事
- #74 第 5 天 3 點 b_hive_east：去打工：打工 jb_uso_troupe
- #75 第 5 天 3 點 b_hive_east：進店逛逛：進 露露餐館
- #77 第 5 天 5 點 b_kabuki42_mid_south：往別的街區：→ b_kabuki42_mid_south
- #78 第 5 天 6 點 b_under_platform_market：往別的街區：→ b_under_platform_market
- #79 第 5 天 6 點 b_under_platform_market：進店逛逛：進 豎井（通機電層）
- #80 第 5 天 13 點 b_rustbelt_rose_station：去打工：打工 jb_rose_garage
- #81 第 5 天 14 點 b_rustbelt_rose_station：自由行動：我走進一條沒走過的小巷探探路
- #82 第 5 天 14 點 b_rustbelt_rose_station：自由行動：我去看看公告欄上有沒有尋人啟事
- #83 第 5 天 15 點 b_rustbelt_rose_station：跟附近的人互動：見了 薇若妮卡·墨菲（沒有能做的互動）
- #84 第 5 天 16 點 b_rustbelt_rose_station：跟附近的人互動：交涉（小請託） 梅寶
- #85 第 5 天 17 點 b_rustbelt_rose_station：進店逛逛：進 修車廠
- 事件 ev_ad_venue_overload_dj／o1
- #86 第 6 天 0 點 b_hive_atrium：去打工：打工 jb_peach_night
- #87 第 6 天 1 點 b_hive_atrium：自由行動：我買一杯最便宜的飲料，順便跟老闆搭話
- #88 第 6 天 1 點 b_hive_atrium：自由行動：我找個角落坐下，聽旁邊的人在聊什麼
- #89 第 6 天 2 點 b_under_platform_market：去店裡買東西：在 s_under_platform_market_f1 買 fu_window
- #90 第 6 天 6 點 b_under_platform_market：進店逛逛：進 月台市集，買 fu_plant_fake，打工 jb_platform_guide
- #91 第 6 天 6 點 b_kabuki42_mid_south：往別的街區：→ b_kabuki42_mid_south
- #92 第 6 天 11 點 b_rustbelt_rose_station：去店裡買東西：在 s_rustbelt_rose_station_f4 買 fu_neon
- #93 第 6 天 12 點 b_rustbelt_rose_station：進店逛逛：進 薔薇驛的車庫
- #94 第 6 天 14 點 br_rustbelt_road_rose：往別的街區：→ br_rustbelt_road_rose
- #95 第 6 天 17 點 b_kabuki42_mid_south：去店裡買東西：在 s_kabuki42_mid_south_f7 沒有買得起的
- #96 第 6 天 17 點 b_kabuki42_mid_south：跟附近的人互動：交涉（小請託） 伊莎貝拉·布朗
- #97 第 6 天 18 點 b_kabuki42_mid_south：自由行動：我在中城段・南找找有沒有人在徵臨時工
- #98 第 6 天 19 點 b_hive_east：去店裡買東西：在 s_hive_east_f7 沒有買得起的
- #99 第 6 天 20 點 b_hive_east：自由行動：我跟蹤一個看起來鬼鬼祟祟的人一小段路
- #100 第 6 天 21 點 b_hive_atrium：去店裡買東西：在 s_hive_atrium_f5 沒有買得起的
