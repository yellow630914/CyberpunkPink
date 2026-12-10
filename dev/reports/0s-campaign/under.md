# 0s 長局：under（50／250 步）

自動產生（tests/real-ai/campaign.test.ts；2026-12-10T10:06:17.259Z）。

## 概況

- 遊戲時間：到第 3 天 18 點；斷掉的步 0；存讀 0 次
- AI：105 次呼叫、300385 token、約 US$0.056、錯誤 0、拒絕 0
- 重試 3、用規則代替 0、被擋 0、日誌不一致 0

## 涵蓋率

- 地區 4／9（44.4%）：under、hive、kabuki42、rustbelt
- 街區 15／70（21.4%）
- 事件 7／795（0.9%）：ev_st_sleep_coat、ev_st_hive_lonestar_stop、ev_ad_drug_nectar_trial、ev_ad_downed_hive、ev_ad_downed_42nd_kind、ev_st_hive_lost_elder、ev_st_hive_gacha_stall
- 任務 1／188（0.5%）：org_under
- NPC 5；互動 npc_ask_small×1、npc_ask_big×2、npc_seduce×2；自由行動 7
- 打工 3／19（15.8%）：jb_stitch_assistant、jb_platform_guide、jb_lulu_diner
- 店 1／52（1.9%）；設施 14
- 成人場景 1；戰鬥 1；戰敗事件 無
- 報告動作：grid.move×76、world.arrive×56、world.enter×12、world.leave×12、quest.seen×7、event.open×7、text.fill×7、event.close×7、free×7、quest.node×5、form.fill×5、npc.meet×4、roster.join×3、work.shift×3、quest.open×3、gear.kit×2、quest.start×2、rest.sleep×2、npc_ask_big×2、npc_seduce×2、game.new×1、creation.commit×1、home.enter×1、home.exit×1、quest.intro×1、trade.checkout×1、npc_ask_small×1、condition.end×1、quest.act×1、battle.end×1、scene.end×1、quest.posted×1

## 內容面

- （沒有）

## 每次呼叫的英文片語（依任務）

- 呼叫 105；含英文片語的呼叫 1
- ［#9］narrate：「Hmm, the covered line must be the last line, and the prose comes before it. Let me write it properly」

## 系統面

- 軟斷點「#46」：自由鐘勞軍團・舞者與歌手只在週五、週六才開，現在沒開。【at shift (/home/user/CyberpunkPink/engine/src/features/work/shift.ts:248:20) ← at /home/user/CyberpunkPink/engine/tests/real-ai/campaign.test.ts:274:33】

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
