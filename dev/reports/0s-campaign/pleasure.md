# 0s 長局：pleasure（50／150 步）

自動產生（tests/real-ai/campaign.test.ts；2026-12-09T22:27:34.794Z）。

## 概況

- 遊戲時間：到第 4 天 1 點；斷掉的步 0；存讀 0 次
- AI：91 次呼叫、197730 token、約 US$0.042、錯誤 0、拒絕 0
- 重試 6、用規則代替 0、被擋 0、日誌不一致 0

## 涵蓋率

- 地區 6／8（75.0%）：kabuki42、under、hive、sakuramachi、oldport、rustbelt
- 街區 22／69（31.9%）
- 事件 10／795（1.3%）：ev_ad_drug_nectar_trial、ev_st_sleep_coat、ev_st_hive_peach_night、ev_st_under_lost_marks、ev_st_hive_lost_elder、ev_st_hive_gacha_stall、ev_st_bridge_south_toll、ev_st_rust_sandstorm、ev_st_42_studio_extra、ev_st_hive_pink_leak
- 任務 1／188（0.5%）：fx_lian
- NPC 4；互動 npc_seduce×1、npc_chat×2；自由行動 9
- 打工 4／19（21.1%）：jb_overload_bar、jb_forge_sparring、jb_stitch_assistant、jb_peach_night
- 店 2／52（3.8%）；設施 18
- 成人場景 0；戰鬥 0；戰敗事件 無
- 報告動作：grid.move×94、world.arrive×68、world.enter×13、world.leave×13、text.fill×11、event.open×10、event.close×10、free×9、npc.meet×4、work.shift×4、form.fill×4、roster.join×3、quest.seen×2、npc_chat×2、trade.checkout×2、game.new×1、creation.commit×1、quest.start×1、rest.sleep×1、npc_seduce×1、condition.end×1、fixer.accept×1、quest.open×1、quest.node×1

## 內容面

- （沒有）

## 每次呼叫的英文片語（依任務）

- 呼叫 91；含英文片語的呼叫 0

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
- #18 第 2 天 4 點 b_oldport_container_city：往別的街區：→ b_oldport_container_city
- #19 第 2 天 5 點 b_oldport_container_city：進店逛逛：進 貨櫃住宅（七八層，鷹架與繩橋）
- #20 第 2 天 5 點 b_oldport_container_city：跟附近的人互動：聊天 廖耀祖
- #21 第 2 天 6 點 b_under_drain_hall：往別的街區：→ b_under_drain_hall
- #22 第 2 天 6 點 b_under_platform_market：去店裡買東西：在 s_under_platform_market_f1 買 fu_restraint
- #23 第 2 天 7 點 b_under_platform_market：跟附近的人互動：聊天 霜
- #24 第 2 天 7 點 b_under_platform_market：接委託：接 救援・攝影棚（fx_alian）
- #25 第 2 天 7 點 br_under_shaft_relay：往別的街區：→ br_under_shaft_relay
- #26 第 2 天 8 點 br_under_shaft_relay：自由行動：我對著櫥窗整理頭髮，順便看身後有沒有人跟著
- #27 第 2 天 9 點 b_sakuramachi_denki：去店裡買東西：在 s_sakuramachi_denki_f6 沒有買得起的
- 事件 ev_st_hive_lost_elder／o3
- #28 第 2 天 11 點 b_hive_atrium：跟任務走：任務 阿蓮「帳」／行規：check
- #29 第 2 天 11 點 b_hive_atrium：自由行動：我在天井市場四處看看，留意有沒有什麼不對勁的地方
- #30 第 2 天 12 點 br_overpass：往別的街區：→ br_overpass
- #31 第 2 天 17 點 b_rustbelt_factory_town：去店裡買東西：在 s_rustbelt_factory_town_f8 買 drug_camera_ready
- #32 第 2 天 18 點 br_rustbelt_road_factory：往別的街區：→ br_rustbelt_road_factory
- #33 第 2 天 18 點 br_rustbelt_road_factory：自由行動：我靠著欄杆抽菸，裝作若無其事地觀察人群
- #34 第 2 天 19 點 br_rustbelt_road_factory：自由行動：我在網路上搜尋公路（東門外 ↔ 廠前鎮）最近發生過的事
- #35 第 2 天 20 點 b_rustbelt_east_gate：往別的街區：→ b_rustbelt_east_gate
- #36 第 2 天 20 點 b_rustbelt_east_gate：自由行動：我在東門外找一個能看到整條街的高處
- #37 第 2 天 22 點 b_rustbelt_east_gate：進店逛逛：進 加油站
- #38 第 2 天 22 點 b_rustbelt_east_gate：自由行動：我在東門外四處看看，留意有沒有什麼不對勁的地方
- #39 第 2 天 23 點 b_rustbelt_east_gate：跟附近的人互動：見了 蒂娜·哈里斯（沒有能做的互動）
- #40 第 3 天 6 點 b_oldport_warehouse：去打工：打工 jb_forge_sparring
- #41 第 3 天 7 點 b_oldport_warehouse：自由行動：我在倉庫區找找有沒有人在徵臨時工
- #42 第 3 天 7 點 br_south_gate：往別的街區：→ br_south_gate
- #43 第 3 天 8 點 b_rustbelt_rose_station：往別的街區：→ b_rustbelt_rose_station
- #44 第 3 天 10 點 b_rustbelt_boneyard：往別的街區：→ b_rustbelt_boneyard
- #45 第 3 天 10 點 b_rustbelt_rose_station：往別的街區：→ b_rustbelt_rose_station
- #46 第 3 天 17 點 b_kabuki42_mid_south：去店裡買東西：在 s_kabuki42_mid_south_f7 沒有買得起的
- #47 第 3 天 17 點 b_kabuki42_mid_south：進店逛逛：進 遊戲中心
- #48 第 3 天 22 點 b_hive_tower4：去打工：打工 jb_stitch_assistant
- #49 第 3 天 22 點 b_hive_tower4：進店逛逛：進 洗衣間
- #50 第 4 天 1 點 b_hive_atrium：去打工：打工 jb_peach_night
