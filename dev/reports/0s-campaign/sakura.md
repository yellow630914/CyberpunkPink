# 0s 長局：sakura（20／20 步）

自動產生（tests/real-ai/campaign.test.ts；2026-12-09T17:26:21.945Z）。

## 概況

- 遊戲時間：到第 2 天 1 點；斷掉的步 0；存讀 0 次
- AI：69 次呼叫、126303 token、約 US$0.028、錯誤 3、拒絕 0
- 重試 0、用規則代替 0、被擋 3、日誌不一致 0

## 涵蓋率

- 地區 3／8（37.5%）：sakuramachi、hive、under
- 街區 4／69（5.8%）
- 事件 3／795（0.4%）：ev_st_sleep_robbed、ev_ad_drug_pink_bubble、ev_st_sleep_coat
- 任務 2／188（1.1%）：fx_lian、org_sakura
- NPC 2；互動 npc_ask_small×2、npc_intimidate×1、npc_ask_mid×1；自由行動 5
- 打工 0／19（0.0%）：
- 店 0／52（0.0%）；設施 2
- 成人場景 0；戰鬥 3；戰敗事件 無
- 報告動作：grid.move×23、world.arrive×15、free×5、text.fill×4、world.enter×4、quest.seen×3、world.leave×3、commission.face×3、commission.branch×3、battle.end×3、event.open×3、event.close×3、roster.join×2、npc.meet×2、npc_ask_small×2、quest.open×2、quest.node×2、commission.enter×2、commission.milestone×2、game.new×1、creation.commit×1、quest.start×1、form.fill×1、fixer.accept×1、npc_intimidate×1、fixer.go×1、grid.arrive×1、npc_ask_mid×1、character.afterglow×1、defeat.pending×1、defeat.accept×1、rewind×1、commission.failed×1、fixer.payout×1、rest.sleep×1、quest.act×1

## 內容面

- 【內部 id 外露】r9（form.fill）：「flavor_roster」

## 系統面

- 【refused】［#19］接委託（fixer.accept）：被擋下（阿蓮「帳」正在進行，先把這一步做完。）
- 【refused】［#20］出店（world.leave）：被擋下（阿蓮「帳」正在進行，先把這一步做完。）
- 【refused】［#20］出店（world.leave）：被擋下（阿蓮「帳」正在進行，先把這一步做完。）

## 流水帳

- #1 第 1 天 8 點 b_sakuramachi_senbon：進店逛逛：進 地鐵櫻線「千本通」
- #2 第 1 天 8 點 b_sakuramachi_senbon：自由行動：我在千本通四處看看，留意有沒有什麼不對勁的地方
- #3 第 1 天 8 點 b_sakuramachi_senbon：接委託：接 討債／回收・倉庫（fx_alian）
- #4 第 1 天 9 點 b_sakuramachi_senbon：自由行動：我跟一隻流浪的機械貓玩了一會兒
- #5 第 1 天 10 點 b_sakuramachi_senbon：跟附近的人互動：交涉（小請託） 親衛隊長
- #6 第 1 天 10 點 b_sakuramachi_theater：去店裡買東西：在 s_sakuramachi_theater_f3 沒有買得起的
- #7 第 1 天 12 點 b_hive_atrium：跟任務走：任務 阿蓮「帳」／行規：check
- #8 第 1 天 12 點 b_hive_atrium：自由行動：我盯著街上的監視器，看看它轉向哪裡
- #9 第 1 天 12 點 b_hive_atrium：跟附近的人互動：威嚇 阿蓮
- 戰鬥 win
- #10 第 1 天 14 點 b_hive_atrium：做委託的一個階段：委託第 2 階段 → face／active
- #11 第 1 天 15 點 b_hive_atrium：跟附近的人互動：交涉（中請託） 阿蓮
- #12 第 1 天 17 點 b_hive_atrium：做委託的一個階段：委託第 2 階段 → face／active
- #13 第 1 天 12 點 b_hive_atrium：做委託的一個階段：委託第 3 階段 → 副本結束／failed
- #14 第 1 天 20 點 b_hive_atrium：休息：睡覺
- 事件 ev_st_sleep_robbed／o1
- #15 第 1 天 21 點 b_under_platform_market：往別的街區：→ b_under_platform_market
- #16 第 1 天 22 點 b_sakuramachi_theater：跟任務走：任務 櫻町的開場／白手套的茶：（沒有動作）
- #17 第 2 天 0 點 b_hive_atrium：跟任務走：任務 阿蓮「帳」／押金：commission
- #18 第 2 天 0 點 b_hive_atrium：跟附近的人互動：交涉（小請託） 阿蓮
- #19 第 2 天 1 點 b_hive_atrium：自由行動：我買一杯最便宜的飲料，順便跟老闆搭話
- #20 第 2 天 1 點 b_hive_atrium：自由行動：我試著打聽阿蓮最近在忙什麼
