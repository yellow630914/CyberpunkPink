# 0s 長局：under（50／150 步）

自動產生（tests/real-ai/campaign.test.ts；2026-12-10T12:10:06.288Z）。

## 概況

- 遊戲時間：到第 3 天 21 點；斷掉的步 0；存讀 1 次
- AI：114 次呼叫、323343 token、約 US$0.060、錯誤 0、拒絕 0
- 重試 7、用規則代替 0、被擋 0、日誌不一致 0

## 涵蓋率

- 地區 5／9（55.6%）：under、hive、oldport、kabuki42、rustbelt
- 街區 18／70（25.7%）
- 事件 8／795（1.0%）：ev_st_sleep_coat、ev_st_under_lost_marks、ev_ad_drug_nectar_trial、ev_st_port_chrome_toll、ev_st_hive_diner、ev_st_42_clinic_tout、ev_st_hive_lost_elder、ev_st_hive_lonestar_stop
- 任務 1／188（0.5%）：org_under
- NPC 6；互動 npc_ask_big×2、npc_ask_small×2、npc_ask_mid×1、npc_intimidate×1；自由行動 14
- 打工 2／19（10.5%）：jb_calendar_studio、jb_studio7
- 店 3／52（5.8%）；設施 14
- 成人場景 0；戰鬥 0；戰敗事件 無
- 報告動作：grid.move×94、world.arrive×72、free×14、world.enter×9、event.open×8、text.fill×8、event.close×8、form.fill×8、world.leave×8、npc.meet×6、roster.join×3、trade.checkout×3、gear.kit×2、quest.seen×2、npc_ask_big×2、npc_ask_small×2、rest.sleep×2、work.shift×2、game.new×1、creation.commit×1、home.enter×1、home.exit×1、quest.intro×1、quest.start×1、quest.node×1、condition.end×1、npc_ask_mid×1、world.closed_out×1、npc_intimidate×1

## 內容面

- （沒有）

## 每次呼叫的英文片語（依任務）

- 呼叫 114；含英文片語的呼叫 0

## 系統面

- 軟斷點「#24」：帝國座・午夜騎兵只在週四深夜才開，現在沒開。【at shift (/home/user/CyberpunkPink/engine/src/features/work/shift.ts:248:20) ← at /home/user/CyberpunkPink/engine/tests/real-ai/campaign.test.ts:274:33】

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
- #10 第 1 天 14 點 br_canal_bridge：自由行動：我對著櫥窗整理頭髮，順便看身後有沒有人跟著
- #11 第 1 天 15 點 br_canal_bridge：自由行動：我在運河橋找一個能看到整條街的高處
- #12 第 1 天 16 點 br_canal_bridge：自由行動：我跟一隻流浪的機械貓玩了一會兒
- #13 第 1 天 16 點 b_oldport_warehouse：往別的街區：→ b_oldport_warehouse
- #14 第 1 天 17 點 b_oldport_container_city：往別的街區：→ b_oldport_container_city
- #15 第 1 天 17 點 b_oldport_container_city：跟附近的人互動：交涉（小請託） 安德魯·泰勒
- #16 第 1 天 18 點 b_oldport_container_city：自由行動：我在貨櫃城的攤子之間殺價，想用最少的錢買到吃的
- #17 第 1 天 19 點 b_oldport_night_market：自由行動：我在夜市碼頭找找有沒有人在徵臨時工
- #18 第 1 天 19 點 b_oldport_night_market：跟附近的人互動：交涉（中請託） 宋淑芬
- #19 第 1 天 20 點 br_rust_stairs：往別的街區：→ br_rust_stairs
- #20 第 2 天 4 點 br_rust_stairs：休息：睡覺
- #21 第 2 天 4 點 b_oldport_container_city：去店裡買東西：在 s_oldport_container_city_f5 沒有買得起的
- #22 第 2 天 9 點 b_hive_east：去打工：打工 jb_calendar_studio
- #23 第 2 天 11 點 b_oldport_crater_bay：去店裡買東西：在 s_oldport_crater_bay_f4 買 fu_sofa
- #25 第 2 天 14 點 b_kabuki42_upper：進店逛逛：進 企業接待用的料亭
- #26 第 2 天 14 點 b_kabuki42_upper：跟附近的人互動：交涉（小請託） 緋櫻綾女
- #27 第 2 天 20 點 b_rustbelt_east_gate：去店裡買東西：在 s_rustbelt_east_gate_f6 買 fu_charger
- #28 第 3 天 6 點 b_rustbelt_rose_station：休息：睡覺
- #29 第 3 天 6 點 b_rustbelt_rose_station：自由行動：我問路過的人最近這一帶有什麼新鮮事
- #30 第 3 天 12 點 b_kabuki42_lower：去打工：打工 jb_studio7
- #31 第 3 天 12 點 b_kabuki42_lower：自由行動：我對著櫥窗整理頭髮，順便看身後有沒有人跟著
- #32 第 3 天 15 點 br_crown_gate_south：自由行動：我在網路上搜尋冠冕門・南最近發生過的事
- #33 第 3 天 16 點 b_kabuki42_mid_south：往別的街區：→ b_kabuki42_mid_south
- #34 第 3 天 16 點 b_kabuki42_mid_south：自由行動：我在牆上的塗鴉裡找有沒有幫派留下的記號
- #35 第 3 天 17 點 b_kabuki42_mid_south：跟附近的人互動：威嚇 蘿倫·馬丁
- #36 第 3 天 17 點 b_kabuki42_mid_north：往別的街區：→ b_kabuki42_mid_north
- #37 第 3 天 17 點 b_kabuki42_mid_north：進店逛逛：進 拉客的街口
- #38 第 3 天 17 點 b_kabuki42_mid_north：進店逛逛：進 輕軌環線「番街中城」
- #39 第 3 天 18 點 b_kabuki42_upper：往別的街區：→ b_kabuki42_upper
- #40 第 3 天 18 點 b_kabuki42_upper：進店逛逛：進 企業接待用的料亭
- #41 第 3 天 18 點 b_kabuki42_upper：進店逛逛：進 地鐵紅線「番街上城」
- #42 第 3 天 18 點 b_kabuki42_mid_north：往別的街區：→ b_kabuki42_mid_north
- #43 第 3 天 18 點 b_kabuki42_mid_north：進店逛逛：進 牆報板
- #44 第 3 天 19 點 b_kabuki42_mid_north：自由行動：我走進一條沒走過的小巷探探路
- #45 第 3 天 19 點 b_kabuki42_mid_north：進店逛逛：進 地鐵紅線「番街中城」
- #46 第 3 天 19 點 b_kabuki42_mid_north：自由行動：我在中城段・北的攤子之間殺價，想用最少的錢買到吃的
- #47 第 3 天 20 點 b_kabuki42_upper：往別的街區：→ b_kabuki42_upper
- #48 第 3 天 20 點 b_kabuki42_upper：進店逛逛：進 琉璃宮的正門
- #49 第 3 天 21 點 b_kabuki42_mid_north：往別的街區：→ b_kabuki42_mid_north
- #50 第 3 天 21 點 b_kabuki42_mid_north：自由行動：我去看看公告欄上有沒有尋人啟事
