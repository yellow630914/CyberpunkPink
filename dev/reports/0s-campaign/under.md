# 0s 長局：under（100／250 步）

自動產生（tests/real-ai/campaign.test.ts；2026-12-10T10:17:50.619Z）。

## 概況

- 遊戲時間：到第 7 天 6 點；斷掉的步 0；存讀 1 次
- AI：238 次呼叫、674374 token、約 US$0.125、錯誤 0、拒絕 0
- 重試 7、用規則代替 0、被擋 0、日誌不一致 0

## 涵蓋率

- 地區 5／9（55.6%）：under、hive、kabuki42、rustbelt、oldport
- 街區 23／70（32.9%）
- 事件 20／795（2.5%）：ev_st_sleep_coat×2、ev_st_hive_lonestar_stop、ev_ad_drug_nectar_trial、ev_ad_downed_hive、ev_ad_downed_42nd_kind、ev_st_hive_lost_elder、ev_st_hive_gacha_stall、ev_ms_balloon_wire×2、ev_ad_downed_42nd_eden、ev_st_port_knocking、ev_st_port_stripper_van×2、ev_st_bridge_south_toll、ev_st_rust_sandstorm、ev_st_hive_diner、ev_st_under_barter、wk_clinic_s1_echo、ev_ad_downed_42nd、df_stripped_oldport_van、ev_st_42_overload_recruit、wk_overload_s1_gossip
- 任務 1／188（0.5%）：org_under
- NPC 10；互動 npc_ask_small×1、npc_ask_big×4、npc_seduce×2、npc_ask_mid×1、npc_intimidate×3；自由行動 18
- 打工 7／19（36.8%）：jb_stitch_assistant、jb_platform_guide、jb_lulu_diner、jb_rose_garage、jb_uso_troupe、jb_forge_sparring、jb_overload_bar
- 店 2／52（3.8%）；設施 27
- 成人場景 1；戰鬥 2；戰敗事件 無
- 報告動作：grid.move×188、world.arrive×147、text.fill×24、event.open×23、event.close×23、world.enter×22、world.leave×21、free×18、work.shift×9、npc.meet×8、form.fill×8、quest.seen×7、quest.node×5、rest.sleep×4、npc_ask_big×4、roster.join×3、quest.open×3、npc_intimidate×3、gear.kit×2、quest.start×2、trade.checkout×2、battle.end×2、npc_seduce×2、game.new×1、creation.commit×1、home.enter×1、home.exit×1、quest.intro×1、npc_ask_small×1、condition.end×1、quest.act×1、scene.end×1、quest.posted×1、npc_ask_mid×1、npc.life×1、bill.notice×1、fixer.accept×1、defeat.pending×1、event.choose×1、defeat.accept×1、bill.settle×1、security.decay×1、sink.week×1、world.closed_out×1

## 內容面

- （沒有）

## 每次呼叫的英文片語（依任務）

- 呼叫 238；含英文片語的呼叫 1
- ［#9］narrate：「Hmm, the covered line must be the last line, and the prose comes before it. Let me write it properly」

## 系統面

- 軟斷點「#46」：自由鐘勞軍團・舞者與歌手只在週五、週六才開，現在沒開。【at shift (/home/user/CyberpunkPink/engine/src/features/work/shift.ts:248:20) ← at /home/user/CyberpunkPink/engine/tests/real-ai/campaign.test.ts:274:33】
- 軟斷點「#83」：帝國座・午夜騎兵只在週四深夜才開，現在沒開。【at shift (/home/user/CyberpunkPink/engine/src/features/work/shift.ts:248:20) ← at /home/user/CyberpunkPink/engine/tests/real-ai/campaign.test.ts:274:33】
- 軟斷點「#91」：半夢・人偶館要先選一種做法：人偶晶片（chip）、清醒模式（awake）。【at shift (/home/user/CyberpunkPink/engine/src/features/work/shift.ts:248:20) ← at /home/user/CyberpunkPink/engine/tests/real-ai/campaign.test.ts:274:33】

## 流水帳

- #1 第 1 天 8 點 b_hive_atrium：往別的街區：→ b_hive_atrium
- #2 第 1 天 9 點 b_hive_atrium：自由行動：我拿出終端，查一下附近的懸賞
- #3 第 1 天 9 點 b_hive_atrium：進店逛逛：進 義體扭蛋攤
- #4 第 1 天 11 點 b_under_bookstreet：去店裡買東西：在 s_under_bookstreet_f5 買 fu_charger
- #5 第 1 天 11 點 br_under_shaft_books：往別的街區：→ br_under_shaft_books
- #6 第 1 天 11 點 b_under_bookstreet：跟任務走：任務 地下層的開場／書店：（沒有動作）
- #7 第 1 天 12 點 b_under_bookstreet：跟附近的人互動：交涉（小請託） 伊萊莎·瓦爾加
- #8 第 1 天 12 點 br_under_shaft_sanctum：往別的街區：→ br_under_shaft_sanctum
- #9 第 1 天 16 點 b_hive_tower4：去打工：打工 jb_stitch_assistant
- #10 第 1 天 16 點 b_hive_east：往別的街區：→ b_hive_east
- #11 第 1 天 16 點 b_hive_tower4：往別的街區：→ b_hive_tower4
- #12 第 1 天 16 點 b_hive_tower4：進店逛逛：進 何伯的樓長室
- #13 第 1 天 17 點 b_hive_east：往別的街區：→ b_hive_east
- #14 第 1 天 17 點 b_hive_east：自由行動：我問路過的人最近這一帶有什麼新鮮事
- #15 第 1 天 18 點 b_kabuki42_mid_north：進店逛逛：進 街角的修理舖
- #16 第 2 天 2 點 b_kabuki42_mid_north：休息：睡覺
- #17 第 2 天 3 點 b_kabuki42_mid_south：往別的街區：→ b_kabuki42_mid_south
- #18 第 2 天 3 點 b_kabuki42_mid_south：進店逛逛：進 潛艙店
- #19 第 2 天 7 點 b_under_platform_market：去打工：打工 jb_platform_guide
- #20 第 2 天 8 點 b_under_platform_market：自由行動：我找個安靜的地方小睡十分鐘
- #21 第 2 天 9 點 b_under_platform_market：跟附近的人互動：交涉（大請託） 零
- #22 第 2 天 10 點 b_under_platform_market：自由行動：我拿出終端，查一下附近的懸賞
- #23 第 2 天 10 點 b_under_platform_market：跟任務走：任務 地下層的開場／零的鋪位：接上她的頻道
- #24 第 2 天 10 點 b_under_platform_market：跟任務走：任務 地下層的開場／舊網節點：守著身體
- 戰鬥 win
- #25 第 2 天 10 點 b_under_platform_market：跟任務走：任務 地下層的開場／守著身體：combat
- #26 第 2 天 10 點 br_under_shaft_relay：往別的街區：→ br_under_shaft_relay
- #27 第 2 天 16 點 b_hive_east：去打工：打工 jb_lulu_diner
- #28 第 2 天 17 點 b_hive_east：跟附近的人互動：誘惑 黛比·瑞德
- #29 第 2 天 17 點 br_east_gate：往別的街區：→ br_east_gate
- #30 第 2 天 17 點 b_rustbelt_east_gate：往別的街區：→ b_rustbelt_east_gate
- #31 第 2 天 18 點 b_under_platform_market：跟任務走：任務 地下層的開場／撈回來的東西：（沒有動作）
- #32 第 2 天 19 點 b_under_platform_market：進店逛逛：進 舊泵站的閘門
- #33 第 2 天 20 點 b_under_platform_market：自由行動：我在月台市找一個能看到整條街的高處
- #34 第 2 天 20 點 b_under_platform_market：跟附近的人互動：誘惑 哈珀·帕克
- 場景：8 步
- #35 第 2 天 20 點 br_under_shaft_relay：往別的街區：→ br_under_shaft_relay
- #36 第 2 天 21 點 br_under_shaft_relay：自由行動：我試著跟附近的店員打好關係
- #37 第 2 天 21 點 b_under_relay：往別的街區：→ b_under_relay
- #38 第 2 天 22 點 b_under_relay：跟附近的人互動：交涉（大請託） 余宛真
- #39 第 2 天 22 點 b_under_relay：進店逛逛：進 天線井
- #40 第 2 天 22 點 b_under_platform_market：跟任務走：任務 地下層的開場／月台市：（沒有動作）
- #41 第 2 天 23 點 b_under_platform_market：進店逛逛：進 豎井（通機電層）
- #42 第 3 天 4 點 b_kabuki42_knife_alley：進店逛逛：進 正規診所「清和」
- #43 第 3 天 4 點 b_kabuki42_knife_alley：進店逛逛：進 正規診所「清和」
- #44 第 3 天 4 點 br_lantern_alley：往別的街區：→ br_lantern_alley
- #45 第 3 天 12 點 br_lantern_alley：休息：睡覺
- #47 第 3 天 17 點 b_hive_east：自由行動：我在東側的攤子之間殺價，想用最少的錢買到吃的
- #48 第 3 天 17 點 b_hive_tower4：往別的街區：→ b_hive_tower4
- #49 第 3 天 18 點 b_hive_tower4：進店逛逛：進 主角的單位
- #50 第 3 天 18 點 b_hive_atrium：往別的街區：→ b_hive_atrium
- #51 第 3 天 20 點 b_kabuki42_knife_alley：自由行動：我去看看公告欄上有沒有尋人啟事
- 事件 ev_ms_balloon_wire／o2
- #52 第 3 天 20 點 b_kabuki42_knife_alley：進店逛逛：進 二手義體寄賣
- 事件 ev_ad_downed_42nd_eden／o4
- #53 第 3 天 21 點 b_kabuki42_knife_alley：進店逛逛：進 灰色診所（一）
- #54 第 3 天 23 點 b_rustbelt_rose_station：跟附近的人互動：交涉（中請託） 薇若妮卡·墨菲
- #55 第 4 天 0 點 b_rustbelt_rose_station：自由行動：我盯著街上的監視器，看看它轉向哪裡
- #56 第 4 天 0 點 br_south_gate：往別的街區：→ br_south_gate
- #57 第 4 天 2 點 br_overpass：往別的街區：→ br_overpass
- 事件 ev_st_rust_sandstorm／o1
- #58 第 4 天 11 點 b_rustbelt_rose_station：去打工：打工 jb_rose_garage
- #59 第 4 天 12 點 b_rustbelt_rose_station：自由行動：我坐在路邊整理今天聽到的消息
- #60 第 4 天 13 點 b_rustbelt_rose_station：自由行動：我去看看公告欄上有沒有尋人啟事
- #61 第 4 天 14 點 b_rustbelt_boneyard：往別的街區：→ b_rustbelt_boneyard
- #62 第 4 天 14 點 b_rustbelt_rose_station：往別的街區：→ b_rustbelt_rose_station
- #63 第 4 天 22 點 b_hive_east：去打工：打工 jb_uso_troupe
- #64 第 4 天 22 點 b_hive_east：自由行動：我盯著街上的監視器，看看它轉向哪裡
- #65 第 4 天 23 點 br_east_gate：往別的街區：→ br_east_gate
- #66 第 5 天 7 點 br_east_gate：休息：睡覺
- #67 第 5 天 7 點 b_rustbelt_east_gate：往別的街區：→ b_rustbelt_east_gate
- #68 第 5 天 9 點 b_kabuki42_knife_alley：自由行動：我在刀巷的攤子之間殺價，想用最少的錢買到吃的
- #69 第 5 天 9 點 br_lantern_alley：往別的街區：→ br_lantern_alley
- #70 第 5 天 10 點 br_lantern_alley：自由行動：我盯著街上的監視器，看看它轉向哪裡
- #71 第 5 天 11 點 br_lantern_alley：自由行動：我在網路上搜尋燈籠巷最近發生過的事
- #72 第 5 天 14 點 b_under_platform_market：去打工：打工 jb_platform_guide
- #73 第 5 天 14 點 b_under_platform_market：跟附近的人互動：交涉（大請託） 哈珀·帕克
- #74 第 5 天 15 點 b_under_platform_market：自由行動：我找個安靜的地方小睡十分鐘
- #75 第 5 天 15 點 b_under_platform_market：跟附近的人互動：威嚇 沙狐
- 事件 wk_clinic_s1_echo／o1
- #76 第 5 天 20 點 b_hive_tower4：去打工：打工 jb_stitch_assistant
- #77 第 5 天 20 點 b_hive_east：往別的街區：→ b_hive_east
- #78 第 5 天 22 點 b_kabuki42_hotel_slope：去店裡買東西：在 s_kabuki42_hotel_slope_f3 買 drug_black_coffee
- #79 第 5 天 22 點 b_kabuki42_hotel_slope：跟附近的人互動：交涉（大請託） 詩織
- #80 第 5 天 23 點 b_kabuki42_hotel_slope：進店逛逛：進 銀鐘禮拜堂
- #81 第 5 天 23 點 b_kabuki42_hotel_slope：進店逛逛：進 坡頂觀景台
- #82 第 6 天 0 點 b_kabuki42_hotel_slope：自由行動：我在旅館坡的攤子之間殺價，想用最少的錢買到吃的
- #84 第 6 天 3 點 b_kabuki42_upper：自由行動：我拿出終端，查一下附近的懸賞
- #85 第 6 天 3 點 b_kabuki42_upper：跟附近的人互動：威嚇 莉莉
- #86 第 6 天 3 點 b_kabuki42_mid_north：往別的街區：→ b_kabuki42_mid_north
- #87 第 6 天 11 點 b_kabuki42_mid_north：休息：睡覺
- #88 第 6 天 11 點 b_kabuki42_mid_north：進店逛逛：進 無料案內所
- #89 第 6 天 18 點 b_oldport_warehouse：去打工：打工 jb_forge_sparring
- #90 第 6 天 18 點 b_oldport_container_city：往別的街區：→ b_oldport_container_city
- #92 第 6 天 22 點 b_oldport_warehouse：進店逛逛：進 熔爐的大門
- #93 第 6 天 22 點 b_oldport_warehouse：跟附近的人互動：威嚇 彭嘉欣
- #94 第 6 天 23 點 b_oldport_warehouse：進店逛逛：進 黑拳的報名處
- #95 第 6 天 23 點 b_oldport_warehouse：接委託：接 討債／回收・餐廳與修車廠（fx_alian）
- #96 第 6 天 23 點 br_south_gate：往別的街區：→ br_south_gate
- #97 第 6 天 23 點 b_rustbelt_rose_station：往別的街區：→ b_rustbelt_rose_station
- 事件 ev_st_42_overload_recruit／o3
- 事件 wk_overload_s1_gossip／o1
- #98 第 7 天 6 點 b_kabuki42_mid_north：去打工：打工 jb_overload_bar
- #99 第 7 天 6 點 b_kabuki42_upper：往別的街區：→ b_kabuki42_upper
- #100 第 7 天 6 點 b_kabuki42_upper：進店逛逛：進 地鐵紅線「番街上城」
