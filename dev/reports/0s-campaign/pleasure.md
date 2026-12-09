# 0s 長局：pleasure（100／150 步）

自動產生（tests/real-ai/campaign.test.ts；2026-12-09T19:59:08.785Z）。

## 概況

- 遊戲時間：到第 4 天 8 點；斷掉的步 0；存讀 1 次
- AI：615 次呼叫、1414465 token、約 US$0.323、錯誤 0、拒絕 0
- 重試 0、用規則代替 0、被擋 0、日誌不一致 0

## 涵蓋率

- 地區 6／8（75.0%）：kabuki42、under、hive、sakuramachi、oldport、rustbelt
- 街區 23／69（33.3%）
- 事件 9／795（1.1%）：ev_ad_drug_nectar_trial、ev_st_sleep_coat×2、ev_st_hive_peach_night、ev_st_under_lost_marks、ev_ad_out_hive_aunties、ev_st_port_chrome_toll、ev_st_hive_lost_elder、ev_st_42_tape_booth、df_robbed_nora_roof×39
- 任務 2／188（1.1%）：fx_lian、org_pleasure
- NPC 5；互動 npc_seduce×1、npc_chat×2、npc_ask_small×1；自由行動 12
- 打工 4／19（21.1%）：jb_overload_bar、jb_forge_sparring、jb_stitch_assistant、jb_peach_night
- 店 2／52（3.8%）；設施 20
- 成人場景 24；戰鬥 40；戰敗事件 無
- 報告動作：grid.move×149、world.arrive×78、text.fill×49、event.open×48、event.close×48、commission.branch×40、battle.end×40、defeat.pending×39、event.choose×39、defeat.accept×39、scene.end×24、world.enter×15、world.leave×15、free×12、form.fill×10、npc.meet×5、work.shift×4、roster.join×3、quest.seen×3、condition.end×2、npc_chat×2、trade.checkout×2、quest.node×2、commission.face×2、game.new×1、creation.commit×1、quest.start×1、rest.sleep×1、npc_seduce×1、fixer.accept×1、quest.open×1、npc_ask_small×1、fixer.go×1、commission.enter×1、commission.milestone×1、npc.life×1、commission.pressure×1

## 內容面

- 【重複句】r235（event.open）：「她說父親最近常常記不得自己住幾樓」

## 系統面

- 軟斷點「#4」：帝國座・午夜騎兵只在週四深夜才開，現在沒開。【at shift (/home/user/CyberpunkPink/engine/src/features/work/shift.ts:248:20) ← at /home/user/CyberpunkPink/engine/tests/real-ai/campaign.test.ts:272:33】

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
- #18 第 2 天 4 點 b_oldport_container_city：往別的街區：→ b_oldport_container_city
- #19 第 2 天 5 點 b_oldport_container_city：進店逛逛：進 貨櫃住宅（七八層，鷹架與繩橋）
- #20 第 2 天 6 點 b_oldport_container_city：跟附近的人互動：聊天 廖耀祖
- #21 第 2 天 7 點 b_under_drain_hall：往別的街區：→ b_under_drain_hall
- #22 第 2 天 7 點 b_under_platform_market：去店裡買東西：在 s_under_platform_market_f1 買 fu_restraint
- #23 第 2 天 8 點 b_under_platform_market：跟附近的人互動：聊天 小蕎
- #24 第 2 天 8 點 b_under_platform_market：接委託：接 救援・攝影棚（fx_alian）
- #25 第 2 天 8 點 br_under_shaft_relay：往別的街區：→ br_under_shaft_relay
- #26 第 2 天 9 點 br_under_shaft_relay：自由行動：我對著櫥窗整理頭髮，順便看身後有沒有人跟著
- #27 第 2 天 10 點 b_sakuramachi_denki：去店裡買東西：在 s_sakuramachi_denki_f6 沒有買得起的
- 事件 ev_ad_out_hive_aunties／o3
- #28 第 2 天 11 點 b_hive_atrium：跟任務走：任務 阿蓮「帳」／行規：check
- #29 第 2 天 11 點 b_hive_atrium：自由行動：我在天井市場四處看看，留意有沒有什麼不對勁的地方
- #30 第 2 天 12 點 br_overpass：往別的街區：→ br_overpass
- #31 第 2 天 17 點 b_rustbelt_factory_town：去店裡買東西：在 s_rustbelt_factory_town_f8 買 drug_camera_ready
- #32 第 2 天 18 點 br_rustbelt_road_factory：往別的街區：→ br_rustbelt_road_factory
- #33 第 2 天 18 點 br_rustbelt_road_factory：自由行動：我靠著欄杆抽菸，裝作若無其事地觀察人群
- #34 第 2 天 19 點 br_rustbelt_road_factory：自由行動：我在網路上搜尋公路（東門外 ↔ 廠前鎮）最近發生過的事
- #35 第 2 天 20 點 b_rustbelt_east_gate：往別的街區：→ b_rustbelt_east_gate
- #36 第 2 天 21 點 b_rustbelt_east_gate：自由行動：我在東門外找一個能看到整條街的高處
- #37 第 2 天 22 點 b_rustbelt_east_gate：進店逛逛：進 加油站
- #38 第 2 天 23 點 b_rustbelt_east_gate：自由行動：我在東門外四處看看，留意有沒有什麼不對勁的地方
- #39 第 2 天 23 點 b_rustbelt_east_gate：跟附近的人互動：見了 仙人掌（沒有能做的互動）
- #40 第 3 天 7 點 b_oldport_warehouse：去打工：打工 jb_forge_sparring
- #41 第 3 天 8 點 b_oldport_warehouse：自由行動：我在倉庫區找找有沒有人在徵臨時工
- #42 第 3 天 8 點 br_south_gate：往別的街區：→ br_south_gate
- #43 第 3 天 8 點 b_rustbelt_rose_station：往別的街區：→ b_rustbelt_rose_station
- #44 第 3 天 10 點 b_rustbelt_boneyard：往別的街區：→ b_rustbelt_boneyard
- #45 第 3 天 10 點 b_rustbelt_rose_station：往別的街區：→ b_rustbelt_rose_station
- #46 第 3 天 15 點 b_kabuki42_mid_south：去店裡買東西：在 s_kabuki42_mid_south_f7 沒有買得起的
- #47 第 3 天 16 點 b_kabuki42_mid_south：進店逛逛：進 遊戲中心
- #48 第 3 天 20 點 b_hive_tower4：去打工：打工 jb_stitch_assistant
- #49 第 3 天 20 點 b_hive_tower4：進店逛逛：進 洗衣間
- #50 第 3 天 23 點 b_hive_atrium：去打工：打工 jb_peach_night
- #51 第 3 天 23 點 b_hive_atrium：進店逛逛：進 牆報板
- #52 第 4 天 0 點 b_hive_atrium：跟附近的人互動：交涉（小請託） 朴在旭
- #53 第 4 天 0 點 b_hive_tower4：往別的街區：→ b_hive_tower4
- #54 第 4 天 2 點 b_hive_tower4：自由行動：我檢查一下身上的裝備有沒有哪裡壞了
- #55 第 4 天 2 點 b_hive_tower4：進店逛逛：進 壞掉的電梯
- #56 第 4 天 2 點 b_hive_tower4：進店逛逛：進 縫縫診所（地下室）
- #57 第 4 天 4 點 b_kabuki42_mid_north：跟任務走：任務 歡場的開場／半夢的後門：（沒有動作）
- #58 第 4 天 4 點 br_kabuki42_back_alley：往別的街區：→ br_kabuki42_back_alley
- #59 第 4 天 5 點 br_kabuki42_back_alley：自由行動：我去看看公告欄上有沒有尋人啟事
- #60 第 4 天 5 點 br_kabuki42_back_alley：自由行動：我在網路上搜尋暗巷最近發生過的事
- #61 第 4 天 8 點 b_hive_atrium：做委託的一個階段：委託第 1 階段 → face／active
- #62 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #63 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #64 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #65 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #66 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #67 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #68 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #69 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #70 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #71 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #72 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #73 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #74 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #75 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #76 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #77 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #78 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #79 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #80 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #81 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #82 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #83 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #84 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #85 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #86 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #87 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #88 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #89 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #90 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #91 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #92 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #93 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #94 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #95 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #96 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #97 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #98 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #99 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
- #100 第 4 天 8 點 b_hive_atrium：副本：委託第 2 階段 → branch／active
