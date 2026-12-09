# 0s 長局：hive（15 步）

自動產生（tests/real-ai/campaign.test.ts；2026-12-09T14:45:01.651Z）。

## 概況

- 遊戲時間：到第 1 天 13 點；斷掉的步 0；存讀 0 次
- AI：31 次呼叫、61449 token、約 US$0.013、錯誤 0、拒絕 0
- 重試 1、用規則代替 0、被擋 0、日誌不一致 0

## 涵蓋率

- 地區 2／8（25.0%）：hive、sakuramachi
- 街區 7／69（10.1%）
- 事件 2／795（0.3%）：ev_st_hive_gacha_stall、ev_ad_drug_nectar_trial
- 任務 0／188（0.0%）：
- NPC 2；互動 npc_chat×1、npc_ask_small×1；自由行動 4
- 打工 0／19（0.0%）：
- 店 1／52（1.9%）；設施 3
- 成人場景 0；戰鬥 0；戰敗事件 無
- 報告動作：grid.move×11、world.arrive×6、free×4、form.fill×3、roster.join×2、event.open×2、event.close×2、text.fill×2、npc.meet×2、world.enter×2、world.leave×2、game.new×1、creation.commit×1、quest.start×1、quest.seen×1、npc_chat×1、trade.checkout×1、npc_ask_small×1

## 內容面

- 【內部 id 外露】r10（event.close）：「coldstore_serial」
- 【內部 id 外露】r11（text.fill）：「event_open」
- 【雙句號】r14（npc_chat）：「。。」
- 【內部 id 外露】r15（form.fill）：「flavor_roster」
- 【內部 id 外露】r16（free）：「stranger_saw_notes」
- 【內部 id 外露】r27（npc_ask_small）：「mizuki_warned_public_corridor」
- 【重複句】r27（npc_ask_small）：「親密度（田中美月）：+2」
- 【內部 id 外露】r28（form.fill）：「flavor_roster」
- 【內部 id 外露】r37（text.fill）：「event_open」
- 【內部 id 外露】r44（free）：「camera_blindspot_known」
- 【雙句號】r44（free）：「。。」
- 【內部 id 外露】r45（form.fill）：「flavor_roster」

## 系統面


## 流水帳

- #1 第 1 天 8 點 b_hive_atrium：往別的街區：→ b_hive_atrium
- #2 第 1 天 8 點 b_hive_atrium：跟附近的人互動：聊天 朴在旭
- #3 第 1 天 9 點 b_hive_atrium：自由行動：我坐在路邊整理今天聽到的消息
- #4 第 1 天 9 點 b_hive_atrium：進店逛逛：進 天井家具行，買 fu_idol_wall
- #5 第 1 天 9 點 br_overpass：往別的街區：→ br_overpass
- #6 第 1 天 9 點 b_sakuramachi_denki：往別的街區：→ b_sakuramachi_denki
- #7 第 1 天 10 點 b_sakuramachi_denki：跟附近的人互動：交涉（小請託） 田中美月
- #8 第 1 天 10 點 b_sakuramachi_denki：自由行動：我找個角落坐下，聽旁邊的人在聊什麼
- #9 第 1 天 11 點 b_sakuramachi_denki：自由行動：我跟蹤一個看起來鬼鬼祟祟的人一小段路
- #10 第 1 天 11 點 br_sakuramachi_arcade：往別的街區：→ br_sakuramachi_arcade
- #11 第 1 天 11 點 b_sakuramachi_theater：往別的街區：→ b_sakuramachi_theater
- #12 第 1 天 12 點 b_sakuramachi_senbon：往別的街區：→ b_sakuramachi_senbon
- #13 第 1 天 12 點 b_sakuramachi_senbon：進店逛逛：進 老書店
- #14 第 1 天 12 點 b_sakuramachi_senbon：進店逛逛：進 布丁的遊樂場
- #15 第 1 天 13 點 b_sakuramachi_senbon：自由行動：我盯著街上的監視器，看看它轉向哪裡
