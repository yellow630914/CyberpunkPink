# 0s 長局：hive（50／150 步）

自動產生（tests/real-ai/campaign.test.ts；2026-12-09T22:33:19.037Z）。

## 概況

- 遊戲時間：到第 4 天 4 點；斷掉的步 0；存讀 0 次
- AI：169 次呼叫、395855 token、約 US$0.087、錯誤 0、拒絕 0
- 重試 7、用規則代替 0、被擋 16、日誌不一致 0

## 涵蓋率

- 地區 6／8（75.0%）：hive、sakuramachi、rustbelt、kabuki42、oldport、glass_shore
- 街區 14／69（20.3%）
- 事件 13／795（1.6%）：ev_ad_drug_nectar_trial、ev_st_sakura_checkpoint、scan_sakura_checkpoint、ev_st_rust_drive_in、ev_st_42_izakaya_guest、ev_st_bridge_south_toll、wk_clinic_s1_echo、ev_st_42_tape_booth、ev_st_sleep_coat、ev_ms_balloon_wire、ev_st_port_stripper_van、df_stripped_oldport_van、ev_ad_downed_angel
- 任務 2／188（1.1%）：fx_lian、org_hive
- NPC 3；互動 npc_ask_mid×2、npc_ask_big×1、npc_intimidate×1、npc_seduce×1、npc_chat×3；自由行動 18
- 打工 2／19（10.5%）：jb_white_gloves、jb_stitch_assistant
- 店 1／52（1.9%）；設施 12
- 成人場景 0；戰鬥 4；戰敗事件 無
- 報告動作：grid.move×99、world.arrive×79、free×18、event.open×13、event.close×13、text.fill×13、world.enter×11、world.leave×8、form.fill×6、battle.end×4、quest.seen×3、npc.meet×3、commission.face×3、commission.branch×3、grid.arrive×3、npc_chat×3、roster.join×2、quest.open×2、quest.node×2、npc_ask_mid×2、work.shift×2、world.closed_out×2、commission.milestone×2、game.new×1、creation.commit×1、quest.start×1、trade.checkout×1、condition.end×1、defeat.pending×1、event.choose×1、defeat.accept×1、npc_ask_big×1、rest.sleep×1、quest.act×1、commission.enter×1、character.afterglow×1、commission.retreat×1、rewind×1、npc_intimidate×1

## 內容面

- （沒有）

## 每次呼叫的英文片語（依任務）

- 呼叫 169；含英文片語的呼叫 0

## 系統面

- 【refused】［#35］出店（world.leave）：被擋下（阿蓮「帳」正在進行，先把這一步做完。）
- 【refused】［#35］出店（world.leave）：被擋下（阿蓮「帳」正在進行，先把這一步做完。）
- 【refused】［#36］出店（world.leave）：被擋下（阿蓮「帳」正在進行，先把這一步做完。）
- 【refused】［#38］行動：誘惑 阿蓮：被擋下（阿蓮「帳」正在進行，先把這一步做完。）
- 【refused】［#39］出店（world.leave）：被擋下（阿蓮「帳」正在進行，先把這一步做完。）
- 【refused】［#40］出店（world.leave）：被擋下（阿蓮「帳」正在進行，先把這一步做完。）
- 【refused】［#41］出店（world.leave）：被擋下（阿蓮「帳」正在進行，先把這一步做完。）
- 【refused】［#44］出店（world.leave）：被擋下（阿蓮「帳」正在進行，先把這一步做完。）
- 【refused】［#45］接委託（fixer.accept）：被擋下（阿蓮「帳」正在進行，先把這一步做完。）
- 【refused】［#46］出店（world.leave）：被擋下（阿蓮「帳」正在進行，先把這一步做完。）
- 【refused】［#48］出店（world.leave）：被擋下（阿蓮「帳」正在進行，先把這一步做完。）
- 【refused】［#48］出店（world.leave）：被擋下（阿蓮「帳」正在進行，先把這一步做完。）
- 【refused】［#50］出店（world.leave）：被擋下（阿蓮「帳」正在進行，先把這一步做完。）
- 【refused】［#50］接委託（fixer.accept）：被擋下（阿蓮「帳」正在進行，先把這一步做完。）
- 【refused】［#50］出店（world.leave）：被擋下（阿蓮「帳」正在進行，先把這一步做完。）
- 【refused】［#50］出店（world.leave）：被擋下（阿蓮「帳」正在進行，先把這一步做完。）
- 軟斷點「#11」：帝國座・午夜騎兵只在週四深夜才開，現在沒開。【at shift (/home/user/CyberpunkPink/engine/src/features/work/shift.ts:248:20) ← at /home/user/CyberpunkPink/engine/tests/real-ai/campaign.test.ts:274:33】

## 流水帳

- #1 第 1 天 8 點 b_hive_east：往別的街區：→ b_hive_east
- #2 第 1 天 9 點 b_hive_atrium：跟任務走：任務 阿蓮「帳」／行規：check
- #3 第 1 天 10 點 b_hive_atrium：自由行動：我走進一條沒走過的小巷探探路
- #4 第 1 天 10 點 b_hive_atrium：跟附近的人互動：交涉（中請託） 阿蓮
- #5 第 1 天 10 點 b_hive_atrium：進店逛逛：進 桃子屋蜂巢店
- #6 第 1 天 14 點 b_sakuramachi_theater：去打工：打工 jb_white_gloves
- #7 第 1 天 14 點 b_sakuramachi_theater：自由行動：我盯著街上的監視器，看看它轉向哪裡
- #8 第 1 天 15 點 b_sakuramachi_theater：自由行動：我買一杯最便宜的飲料，順便跟老闆搭話
- 事件 ev_st_rust_drive_in／o2
- #9 第 1 天 19 點 b_rustbelt_east_gate：去店裡買東西：在 s_rustbelt_east_gate_f6 買 fu_wardrobe
- #10 第 1 天 21 點 b_rustbelt_east_gate：跟附近的人互動：交涉（中請託） 梅寶
- #12 第 2 天 0 點 b_kabuki42_upper：進店逛逛：進 萬華鏡街頭棚
- #13 第 2 天 3 點 b_oldport_night_market：進店逛逛：進 黑診所「無名」
- #14 第 2 天 7 點 b_rustbelt_rose_station：進店逛逛：進 薔薇驛的車庫
- 事件 wk_clinic_s1_echo／o1
- #15 第 2 天 13 點 b_hive_tower4：去打工：打工 jb_stitch_assistant
- #16 第 2 天 14 點 b_kabuki42_mid_north：自由行動：我試著跟附近的店員打好關係
- #17 第 2 天 16 點 b_hive_atrium：跟任務走：任務 蜂巢的開場／天井市場的帳：（沒有動作）
- #18 第 2 天 17 點 b_kabuki42_mid_north：進店逛逛：進 牆報板
- #19 第 2 天 17 點 b_kabuki42_mid_south：往別的街區：→ b_kabuki42_mid_south
- #20 第 2 天 19 點 b_hive_east：去店裡買東西：在 s_hive_east_f7 沒有買得起的
- #21 第 2 天 21 點 b_oldport_night_market：去店裡買東西：在 s_oldport_night_market_f4 沒有買得起的
- #22 第 2 天 22 點 br_oldport_boardwalk：往別的街區：→ br_oldport_boardwalk
- #23 第 3 天 1 點 b_glass_shore_marina：往別的街區：→ b_glass_shore_marina
- #24 第 3 天 1 點 b_glass_shore_club_street：往別的街區：→ b_glass_shore_club_street
- #25 第 3 天 2 點 b_glass_shore_club_street：跟附近的人互動：交涉（大請託） 宋德勝
- #26 第 3 天 2 點 br_glass_shore_avenue：往別的街區：→ br_glass_shore_avenue
- #27 第 3 天 2 點 br_glass_shore_avenue：自由行動：我盯著街上的監視器，看看它轉向哪裡
- #28 第 3 天 10 點 br_glass_shore_avenue：休息：睡覺
- #29 第 3 天 11 點 br_glass_shore_avenue：自由行動：我坐在路邊整理今天聽到的消息
- #30 第 3 天 19 點 b_hive_atrium：跟任務走：任務 阿蓮「帳」／押金：commission
- 戰鬥 win
- #31 第 3 天 21 點 b_hive_atrium：副本：委託第 2 階段 → face／任務的委託
- 戰鬥 win
- #32 第 3 天 23 點 b_hive_atrium：副本：委託第 3 階段 → face／任務的委託
- 戰鬥 win
- #33 第 3 天 19 點 b_hive_atrium：副本：委託第 3 階段 → 副本結束／任務的委託
- #34 第 3 天 20 點 b_hive_atrium：自由行動：我試著打聽阿蓮最近在忙什麼
- #35 第 3 天 20 點 b_hive_atrium：自由行動：我跟蹤一個看起來鬼鬼祟祟的人一小段路
- #36 第 3 天 21 點 b_hive_atrium：跟附近的人互動：威嚇 阿蓮
- #37 第 3 天 21 點 b_hive_atrium：自由行動：我試著撬開一個被丟在路邊的置物櫃
- #38 第 3 天 21 點 b_hive_atrium：跟附近的人互動：誘惑 阿蓮
- #39 第 3 天 22 點 b_hive_atrium：自由行動：我在天井市場四處看看，留意有沒有什麼不對勁的地方
- #40 第 3 天 22 點 b_hive_atrium：跟附近的人互動：聊天 阿蓮
- #41 第 3 天 23 點 b_hive_atrium：自由行動：我去看看公告欄上有沒有尋人啟事
- #42 第 3 天 23 點 b_hive_atrium：自由行動：我試著跟附近的店員打好關係
- #43 第 4 天 0 點 b_hive_atrium：跟附近的人互動：聊天 阿蓮
- #44 第 4 天 1 點 b_hive_atrium：自由行動：我問路過的人最近這一帶有什麼新鮮事
- #45 第 4 天 1 點 b_hive_atrium：自由行動：我找個角落坐下，聽旁邊的人在聊什麼
- #46 第 4 天 2 點 b_hive_atrium：自由行動：我試著跟附近的店員打好關係
- #47 第 4 天 2 點 b_hive_atrium：自由行動：我在天井市場找一個能看到整條街的高處
- #48 第 4 天 3 點 b_hive_atrium：自由行動：我在天井市場四處看看，留意有沒有什麼不對勁的地方
- #49 第 4 天 3 點 b_hive_atrium：自由行動：我靠著欄杆抽菸，裝作若無其事地觀察人群
- #50 第 4 天 4 點 b_hive_atrium：跟附近的人互動：聊天 阿蓮
