# 0s 正式世界一整局（hive，種子 20261209）

自動產生（tests/real-ai；2026-12-09T12:58:54.137Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 58 | 57614 | 36448 | 6329 | 4913 | 0 | 0 | 270.0 | 0.0247 |

## 步驟

1. 建角（含生命軌跡）
2. 開局的事件
3. 在家・進門、睡覺、出門
4. 自由行動（判定、回報、關係）
5. 移動：走出口到天井市場
6. 移動、進店、買東西（0r 設施小地圖）
7. 打工（一班 4 小時）
8. 委託・到中間人那裡接（fx_alian）
9. 委託・出發、每一階段打完（戰鬥結算經 AI）
10. 委託・收尾（撤退或結算）
11. 戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受
12. 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾
13. 存讀檔

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| 在家・進門、睡覺、出門 | 1 | narrate | 1576 | 0 | 0.0004 |
| 自由行動（判定、回報、關係） | 5 | judge、reward、narrate、flavor_roster | 10094 | 0 | 0.0024 |
| 移動：走出口到天井市場 | 2 | narrate | 3733 | 0 | 0.0011 |
| 移動、進店、買東西（0r 設施小地圖） | 3 | narrate | 5737 | 0 | 0.0017 |
| 打工（一班 4 小時） | 2 | narrate | 3681 | 0 | 0.0010 |
| 委託・到中間人那裡接（fx_alian） | 1 | narrate | 1483 | 0 | 0.0005 |
| 委託・出發、每一階段打完（戰鬥結算經 AI） | 11 | narrate | 20182 | 0 | 0.0054 |
| 委託・收尾（撤退或結算） | 1 | narrate | 1092 | 0 | 0.0003 |
| 戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受 | 4 | narrate | 7384 | 0 | 0.0022 |
| 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | 28 | narrate、flavor_roster、judge、relate、reward、scene_gate、scene_talk、scene_turn、sex_record、sink、tendency | 50342 | 0 | 0.0096 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 在家・進門、睡覺、出門 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 3782 | end | 1041 | 535 | 0 | 0 | 164 |  |
| 2 | 自由行動（判定、回報、關係） | judge | c4/judge | 1 |  | claude-haiku-5-5 | 2141 | end | 489 | 222 | 570 | 0 | 254 |  |
| 3 | 自由行動（判定、回報、關係） | reward | c4/reward | 1 |  | claude-haiku-5-5 | 4382 | end | 1078 | 892 | 0 | 0 | 420 |  |
| 4 | 自由行動（判定、回報、關係） | reward | c4/reward | 2 |  | claude-haiku-5-5 | 3435 | end | 1164 | 523 | 0 | 0 | 269 |  |
| 5 | 自由行動（判定、回報、關係） | narrate | c4/text | 1 |  | claude-haiku-5-5 | 6870 | end | 1222 | 1062 | 0 | 0 | 280 |  |
| 6 | 自由行動（判定、回報、關係） | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7451 | end | 1139 | 1150 | 583 | 0 | 338 |  |
| 7 | 移動：走出口到天井市場 | narrate | / | 1 |  | claude-haiku-5-5 | 5814 | end | 763 | 939 | 0 | 0 | 258 |  |
| 8 | 移動：走出口到天井市場 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 6422 | end | 1034 | 997 | 0 | 0 | 343 |  |
| 9 | 移動、進店、買東西（0r 設施小地圖） | narrate | / | 1 |  | claude-haiku-5-5 | 6839 | end | 737 | 1272 | 0 | 0 | 355 |  |
| 10 | 移動、進店、買東西（0r 設施小地圖） | narrate | c6/text | 1 |  | claude-haiku-5-5 | 6534 | end | 1080 | 924 | 0 | 0 | 397 |  |
| 11 | 移動、進店、買東西（0r 設施小地圖） | narrate | c7/text | 1 |  | claude-haiku-5-5 | 4965 | end | 1016 | 708 | 0 | 0 | 302 |  |
| 12 | 打工（一班 4 小時） | narrate | c9/text | 1 |  | claude-haiku-5-5 | 5690 | end | 871 | 797 | 0 | 0 | 326 |  |
| 13 | 打工（一班 4 小時） | narrate | c10/text | 1 |  | claude-haiku-5-5 | 5558 | end | 1172 | 841 | 0 | 0 | 316 |  |
| 14 | 委託・到中間人那裡接（fx_alian） | narrate | / | 1 |  | claude-haiku-5-5 | 5496 | end | 681 | 802 | 0 | 0 | 199 |  |
| 15 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | c12/text | 1 |  | claude-haiku-5-5 | 5654 | end | 940 | 771 | 0 | 0 | 357 |  |
| 16 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | c13/text | 1 |  | claude-haiku-5-5 | 6148 | end | 877 | 830 | 0 | 0 | 300 |  |
| 17 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | c14/text | 1 |  | claude-haiku-5-5 | 5471 | end | 976 | 809 | 0 | 0 | 303 |  |
| 18 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | / | 1 |  | claude-haiku-5-5 | 6011 | end | 1147 | 691 | 0 | 0 | 145 |  |
| 19 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | / | 1 |  | claude-haiku-5-5 | 7743 | end | 845 | 859 | 0 | 0 | 138 |  |
| 20 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | / | 1 |  | claude-haiku-5-5 | 6645 | end | 855 | 960 | 0 | 0 | 146 |  |
| 21 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | / | 1 |  | claude-haiku-5-5 | 4300 | end | 825 | 725 | 0 | 0 | 131 |  |
| 22 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | / | 1 |  | claude-haiku-5-5 | 3846 | end | 835 | 702 | 0 | 0 | 129 |  |
| 23 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | c15/text | 1 |  | claude-haiku-5-5 | 5581 | end | 3055 | 813 | 0 | 0 | 115 |  |
| 24 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | c16/text | 1 |  | claude-haiku-5-5 | 3937 | end | 685 | 565 | 0 | 0 | 154 |  |
| 25 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | c17/text | 1 |  | claude-haiku-5-5 | 4277 | end | 785 | 632 | 0 | 0 | 169 |  |
| 26 | 委託・收尾（撤退或結算） | narrate | c18/text | 1 |  | claude-haiku-5-5 | 3392 | end | 677 | 415 | 0 | 0 | 100 |  |
| 27 | 戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受 | narrate | c19/text | 1 |  | claude-haiku-5-5 | 5665 | end | 1085 | 1037 | 0 | 0 | 83 |  |
| 28 | 戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受 | narrate | / | 1 |  | claude-haiku-5-5 | 6149 | end | 705 | 908 | 0 | 0 | 315 |  |
| 29 | 戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受 | narrate | c20/text | 1 |  | claude-haiku-5-5 | 7646 | end | 1039 | 1143 | 0 | 0 | 386 |  |
| 30 | 戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受 | narrate | c21/text | 1 |  | claude-haiku-5-5 | 3791 | end | 875 | 592 | 0 | 0 | 153 |  |
| 31 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | narrate | c22/text | 1 |  | claude-haiku-5-5 | 6341 | end | 915 | 864 | 0 | 0 | 375 |  |
| 32 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6153 | end | 1110 | 947 | 583 | 0 | 286 |  |
| 33 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | judge | c23/judge | 1 |  | claude-haiku-5-5 | 3648 | end | 511 | 433 | 570 | 0 | 251 |  |
| 34 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | relate | c23/relate | 1 |  | claude-haiku-5-5 | 3502 | end | 542 | 284 | 0 | 599 | 115 |  |
| 35 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | reward | c23/reward | 1 |  | claude-haiku-5-5 | 2524 | end | 1111 | 295 | 0 | 0 | 15 |  |
| 36 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | narrate | c23/text | 1 |  | claude-haiku-5-5 | 5941 | end | 1504 | 984 | 0 | 0 | 335 |  |
| 37 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | judge | c24/judge | 1 |  | claude-haiku-5-5 | 3431 | end | 496 | 403 | 570 | 0 | 209 |  |
| 38 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | relate | c24/relate | 1 |  | claude-haiku-5-5 | 8397 | end | 452 | 380 | 599 | 0 | 96 |  |
| 39 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | reward | c24/reward | 1 |  | claude-haiku-5-5 | 2796 | end | 1019 | 339 | 0 | 0 | 15 |  |
| 40 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | narrate | c24/text | 1 |  | claude-haiku-5-5 | 5500 | end | 1406 | 870 | 0 | 0 | 359 |  |
| 41 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | judge | c25/judge | 1 |  | claude-haiku-5-5 | 3333 | end | 494 | 390 | 570 | 0 | 153 |  |
| 42 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | reward | c25/reward | 1 |  | claude-haiku-5-5 | 2769 | end | 980 | 307 | 0 | 0 | 15 |  |
| 43 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | relate | c25/relate | 1 |  | claude-haiku-5-5 | 3579 | end | 466 | 352 | 599 | 0 | 75 |  |
| 44 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | narrate | c25/text | 1 |  | claude-haiku-5-5 | 5020 | end | 1352 | 554 | 0 | 0 | 168 |  |
| 45 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | judge | c26/judge | 1 |  | claude-haiku-5-5 | 3849 | end | 492 | 500 | 570 | 0 | 215 |  |
| 46 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | scene_gate | c26/gate | 1 | 是 | claude-haiku-5-5 | 2760 | end | 800 | 92 | 0 | 636 | 101 |  |
| 47 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | reward | c26/reward | 1 |  | claude-haiku-5-5 | 3695 | end | 996 | 608 | 0 | 0 | 269 |  |
| 48 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | relate | c26/relate | 1 |  | claude-haiku-5-5 | 1985 | end | 482 | 91 | 599 | 0 | 106 |  |
| 49 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | reward | c26/reward | 2 |  | claude-haiku-5-5 | 3825 | end | 1058 | 433 | 0 | 0 | 124 |  |
| 50 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | narrate | c26/text | 1 |  | claude-haiku-5-5 | 4770 | end | 1375 | 810 | 0 | 0 | 172 |  |
| 51 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | scene_talk | c27/talk | 1 | 是 | claude-haiku-5-5 | 1849 | end | 508 | 101 | 0 | 516 | 109 |  |
| 52 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | scene_talk | c28/talk | 1 | 是 | claude-haiku-5-5 | 1625 | end | 516 | 78 | 516 | 0 | 72 |  |
| 53 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | scene_turn | c29/t1 | 1 | 是 | claude-haiku-5-5 | 1026 | end | 3397 | 41 | 0 | 861 | 66 |  |
| 54 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | sex_record | c30/sex | 1 | 是 | claude-haiku-5-5 | 1703 | end | 1161 | 82 | 0 | 638 | 103 |  |
| 55 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | sink | c30/sink | 1 | 是 | claude-haiku-5-5 | 3915 | end | 1120 | 347 | 0 | 601 | 126 |  |
| 56 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | tendency | c30/tend | 1 | 是 | claude-haiku-5-5 | 1359 | end | 953 | 10 | 0 | 527 | 11 |  |
| 57 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | relate | c30/relate | 1 | 是 | claude-haiku-5-5 | 2218 | end | 531 | 28 | 0 | 535 | 45 |  |
| 58 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | narrate | c30/text | 1 | 是 | claude-haiku-5-5 | 10830 | end | 2174 | 1709 | 0 | 0 | 672 |  |

## 觀察

- 【retry】［自由行動（判定、回報、關係）］行動：我在樓下的走廊跟鄰居打招呼，順便問問最近附近有沒有什麼零工可以做：reward 第 1 次 validation：驗證不過 reward.items[0].from.source：只能是 degree、judgment、player reward.items[1].from.source：只能是 degree、judgment、player reward.items[2].from.source：只能是 degree、judgment、player
- 【retry】［自由行動（判定、回報、關係）］行動：我在樓下的走廊跟鄰居打招呼，順便問問最近附近有沒有什麼零工可以做：reward 第 2 次 validation：驗證不過 reward.items[0]：npc 要是人的 id reward.items[1]：content：沒有這個欄位（可以寫：text、district） reward.items[2]：amount 要是整數（不能是小數、無限、非數，也不能大到失真） reward.items[2]：key 要寫明（「好感」是照勢力分開記的）
- 【note】［委託・出發、每一階段打完（戰鬥結算經 AI）］第 2 階段走不到崗 G2（walkTo：走不過去（走不到那裡。）；人在 [0,7]）
- 【note】［委託・出發、每一階段打完（戰鬥結算經 AI）］第 2 階段走不到崗 G2（walkTo：走不過去（走不到那裡。）；人在 [0,7]）
- 【note】［委託・出發、每一階段打完（戰鬥結算經 AI）］第 2 階段走不到崗 G2（walkTo：走不過去（走不到那裡。）；人在 [0,7]）
- 【note】［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］scene_gate 沒讓進場（），改用 sceneBegin 直接開（介面的開場面板路徑）
- 帳本 token 105304；日誌（logUsage）記的 90326
- 帳本照任務：narrate 61669、judge 7280、reward 10803、flavor_roster 5512、relate 6539、scene_gate 1528、scene_talk 2235、scene_turn 4299、sex_record 1881、sink 2068、tendency 1490
- 日誌照動作：rest.sleep 1576、free 7222、form.fill 5512、event.open 3711、event.close 6217、trade.checkout 1724、world.enter 1668、work.shift 2013、fixer.accept 1483、fixer.go 1711、commission.face 2957、commission.branch 3202、battle.end 5990、commission.retreat 1092、defeat.pending 1613、defeat.accept 1467、npc.meet 1779、npc_chat 6833、npc_seduce 6534、flirt 15606、scene.end 10416
- ［建角（含生命軌跡）］生命軌跡 7 張表；人在 b_hive_tower4／F1
- ［建角（含生命軌跡）］新報告：game.new、creation.commit、roster.join、roster.join、roster.join、quest.start、quest.seen
- ［建角（含生命軌跡）］這一步 AI 呼叫 0 次
- ［開局的事件］這一步 AI 呼叫 0 次
- ［在家・進門、睡覺、出門］鏈 home.enter → daily：apply:done
- ［在家・進門、睡覺、出門］鏈 rest.sleep → rest_long：text:running apply:done
- ［在家・進門、睡覺、出門］睡覺的正文 140 字：你回到了主角的單位，一級據點裡的那間房。門在身後合上，屋裡很安靜。露在床邊坐了一會兒，才慢慢躺下。  這一覺睡得很沉，醒
- ［在家・進門、睡覺、出門］鏈 home.exit → daily：apply:done
- ［在家・進門、睡覺、出門］新報告：home.enter、rest.sleep〔正文140〕、home.exit
- ［在家・進門、睡覺、出門］這一步 AI 呼叫 1 次
- ［自由行動（判定、回報、關係）］自由行動 applied；骰 18+…/13 → critical；變更 9 筆；正文 258 字
- ［自由行動（判定、回報、關係）］新報告：free〔正文258〕、form.fill
- ［自由行動（判定、回報、關係）］這一步 AI 呼叫 5 次
- ［移動：走出口到天井市場］鏈 event.close → narrated：text:running apply:done
- ［移動：走出口到天井市場］眼前的事：事件 ev_ad_drug_nectar_trial/o1
- ［移動：走出口到天井市場］出口 E1：b_hive_tower4 → b_hive_atrium
- ［移動：走出口到天井市場］人在 b_hive_atrium
- ［移動：走出口到天井市場］新報告：grid.move、world.arrive、event.open〔正文234〕、event.close〔正文319〕、text.fill
- ［移動：走出口到天井市場］這一步 AI 呼叫 2 次
- ［移動、進店、買東西（0r 設施小地圖）］這一塊 b_hive_atrium：設施 F1阿蓮雜貨、F2桃子屋蜂巢店、F3糰糧與二手衣攤、F4零件攤、F5義體扭蛋攤、F6麵攤、F7牆報板、F8互助會辦公室、F9地鐵紅線「蜂巢天井」、F10天井家具行
- ［移動、進店、買東西（0r 設施小地圖）］鏈 event.close → narrated：text:running apply:done
- ［移動、進店、買東西（0r 設施小地圖）］眼前的事：事件 ev_st_hive_lost_elder/o1
- ［移動、進店、買東西（0r 設施小地圖）］店 s_hive_atrium_f3（糰糧與二手衣攤）；買 drn_diy_drone_v1×1，付 369
- ［移動、進店、買東西（0r 設施小地圖）］鏈 trade.checkout → trade：text:running apply:done
- ［移動、進店、買東西（0r 設施小地圖）］背包 11 → 12 格
- ［移動、進店、買東西（0r 設施小地圖）］鏈 world.leave → move：text:skipped apply:done
- ［移動、進店、買東西（0r 設施小地圖）］新報告：grid.move、event.open〔正文331〕、world.enter、event.close〔正文371〕、trade.checkout〔正文278〕、text.fill、world.leave
- ［移動、進店、買東西（0r 設施小地圖）］這一步 AI 呼叫 3 次
- ［打工（一班 4 小時）］鏈 world.enter → move：text:running apply:done
- ［打工（一班 4 小時）］這裡的工作：jb_hive_haul
- ［打工（一班 4 小時）］鏈 work.shift → work_shift：relate:skipped text:running apply:done
- ［打工（一班 4 小時）］新報告：grid.move、world.enter〔正文302〕、work.shift〔正文292〕
- ［打工（一班 4 小時）］這一步 AI 呼叫 2 次
- ［委託・到中間人那裡接（fx_alian）］看板：開著；1 天 21 點
- ［委託・到中間人那裡接（fx_alian）］鏈 fixer.accept → commission_accept：apply:done
- ［委託・到中間人那裡接（fx_alian）］接了 討債／回收・商店街一段（of_fx_alian__1__0），街區 b_hive_atrium
- ［委託・到中間人那裡接（fx_alian）］新報告：test.wait、world.closed_out、fixer.accept〔正文175〕、text.fill
- ［委託・到中間人那裡接（fx_alian）］這一步 AI 呼叫 1 次
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］鏈 fixer.go → narrated：text:running apply:done
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］鏈 commission.face → gig_stage：text:running apply:done
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］鏈 commission.branch → gig_stage：text:running apply:done
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］眼前的事：戰鬥 win
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］第 1 階段：贏；之後 step=face；委託 active
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］鏈 commission.face → gig_stage：text:running apply:done
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］鏈 commission.branch → gig_stage：text:running apply:done
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］第 2 階段：贏；之後 step=play；委託 active
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］第 2 階段：贏；之後 step=play；委託 active
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］第 2 階段：贏；之後 step=play；委託 active
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］委託最後：active；待領 0 件；錢 {"cred":0,"cash":6231}
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］新報告：fixer.go〔正文335〕、commission.enter、commission.face〔正文279〕、commission.branch〔正文281〕、grid.move、battle.end〔正文91〕〔收31〕、commission.milestone、commission.face〔正文130〕、commission.branch〔正文147〕
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］這一步 AI 呼叫 11 次
- ［委託・收尾（撤退或結算）］鏈 commission.retreat → gig_stage：text:running apply:done
- ［委託・收尾（撤退或結算）］委託 active；待領 0 件
- ［委託・收尾（撤退或結算）］新報告：commission.retreat〔正文78〕、rewind
- ［委託・收尾（撤退或結算）］這一步 AI 呼叫 1 次
- ［戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受］等著的戰敗：df_duel_hiiragi
- ［戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受］鏈 event.close → narrated：text:running apply:done
- ［戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受］鏈 defeat.accept → narrated：text:running apply:done
- ［戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受］新報告：battle.end〔正文61〕〔收2〕、defeat.pending〔正文294〕、event.open、event.close〔正文364〕、text.fill、defeat.accept〔正文129〕
- ［戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受］這一步 AI 呼叫 4 次
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］附近的人：安娜·戴維斯(npc)
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］名冊：npc_xiaomai、npc_ray、gen_lp_friend
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］走到旁邊：距離 1
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］鏈 npc.meet → narrated：text:running apply:done
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］互動：npc_chat、npc_gift、npc_seduce、npc_ask_small、npc_ask_mid、npc_ask_big、npc_intimidate、npc_steal、npc_read_bridge(擋:隊上沒有人帶甲板，沒辦法讀橋。)
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］聊天：applied；鏈步驟 roll:done judge:done hint:done person:skipped reward:done relate:done text:done apply:done
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］誘惑前再走到旁邊：距離 1
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］誘惑：applied；鏈步驟 roll:done judge:done hint:done person:skipped reward:done relate:done text:done apply:done；進場景 否
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］flirt 前走到旁邊：距離 1
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］flirt 第 1 次：applied；判定 fumble；scene_gate skipped ；進場景 否
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］flirt 前走到旁邊：距離 1
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］flirt 第 2 次：applied；判定 success；scene_gate done {"enter":false,"reason":"這次搭訕只是成功讓安娜願意去小酒吧坐坐，還沒有任何露骨或成人場景的前提，且 forced 為 false，無法確定已走到成人場景那一步，依規定不進。"}；進場景 否
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］直接開場：applied
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］開場（0o）：scene.start，正文 0 字：
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］場景：主角 說「你的手好冰，靠近一點。」、主角 說「我叫露，今天就叫我的名字吧。」、主角 基本接觸 撫摸、主角 基本接觸 撫摸、主角 基本接觸 撫摸、對方（第 1 回合）→ applied、對方（第 1 回合）→ applied、主角 基本接觸 撫摸、停下（applied）
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］收尾：scene.end；正文 638 字；收了 9 則；said="你的手好冰，靠近一點。"
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］收尾正文開頭：天井市場的鐵捲門拉到一半，剩下的縫隙漏進一點巷燈的橘光。安娜·戴維斯靠在堆疊的空木箱上，等你走近。你先開口，說她的手很冰，讓她靠近一點，然後才說出自己的名字，露，今天就叫這個。  她笑了一下，很快就把距離縮短了。你們是面對面的，你在上位，撐著她身側的木箱邊緣，能清楚感覺到她呼吸的節奏。這一刻對你來說不算陌生，但和她這樣
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］新報告：npc.meet〔正文351〕、form.fill、npc_chat〔正文311〕、grid.move、grid.move、npc_seduce〔正文335〕、grid.move、flirt〔正文146〕、grid.move、flirt〔正文148〕、scene.end〔正文638〕〔收9〕
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］這一步 AI 呼叫 28 次
- ［存讀檔］存檔 313902 字；有 AI 正文的報告 27 → 27
- ［存讀檔］這一步 AI 呼叫 0 次
