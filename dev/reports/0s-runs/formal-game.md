# 0s 正式世界一整局（hive，種子 20261209）

自動產生（tests/real-ai；2026-12-09T12:21:25.076Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 42 | 47198 | 29191 | 0 | 0 | 2 | 0 | 195.8 | 0.0193 |

## 步驟

1. 建角（含生命軌跡）
2. 開局的事件
3. 在家・進門、睡覺、出門
4. 自由行動（判定、回報、關係）
5. 移動：走出口到天井市場
6. 移動、進店、買東西（0r 設施小地圖）
7. 打工（一班 4 小時）
8. 委託・到中間人那裡接（fx_alian）
9. 委託・出發、打第一階段（戰鬥結算經 AI）
10. 委託・收尾（撤退或結算）
11. 戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受
12. 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾
13. 存讀檔

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| 在家・進門、睡覺、出門 | 1 | narrate | 1518 | 0 | 0.0003 |
| 自由行動（判定、回報、關係） | 6 | judge、reward、narrate | 7009 | 2 | 0.0018 |
| 移動：走出口到天井市場 | 2 | narrate | 3827 | 0 | 0.0012 |
| 移動、進店、買東西（0r 設施小地圖） | 3 | narrate | 5797 | 0 | 0.0018 |
| 打工（一班 4 小時） | 2 | narrate | 3823 | 0 | 0.0011 |
| 委託・到中間人那裡接（fx_alian） | 1 | narrate | 1569 | 0 | 0.0005 |
| 委託・出發、打第一階段（戰鬥結算經 AI） | 6 | narrate | 11828 | 0 | 0.0030 |
| 委託・收尾（撤退或結算） | 1 | narrate | 1119 | 0 | 0.0003 |
| 戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受 | 4 | narrate | 7896 | 0 | 0.0024 |
| 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | 16 | narrate、flavor_roster、judge、relate、reward、scene_talk、scene_turn、sex_record、sink、tendency | 32003 | 0 | 0.0069 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 在家・進門、睡覺、出門 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 3361 | end | 1041 | 477 | 0 | 0 | 210 |  |
| 2 | 自由行動（判定、回報、關係） | judge | c4/judge | 1 |  | claude-haiku-5-5 | 75 |  | 0 | 0 | 0 | 0 | 0 | bad_request：請求不被接受（模型名稱、參數或請求大小有問題）（HTTP 400）。 output_config.format.schema: For 'object' type, 'additionalProperties' must be explicitly set to false |
| 3 | 自由行動（判定、回報、關係） | judge | c4/judge | 1 |  | claude-haiku-5-5 | 3031 | end | 945 | 402 | 0 | 0 | 183 |  |
| 4 | 自由行動（判定、回報、關係） | reward | c4/reward | 1 |  | claude-haiku-5-5 | 81 |  | 0 | 0 | 0 | 0 | 0 | bad_request：請求不被接受（模型名稱、參數或請求大小有問題）（HTTP 400）。 output_config.format.schema: For 'object' type, 'additionalProperties' must be explicitly set to false |
| 5 | 自由行動（判定、回報、關係） | reward | c4/reward | 1 |  | claude-haiku-5-5 | 4102 | end | 1069 | 665 | 0 | 0 | 242 |  |
| 6 | 自由行動（判定、回報、關係） | reward | c4/reward | 2 |  | claude-haiku-5-5 | 3944 | end | 1154 | 775 | 0 | 0 | 314 |  |
| 7 | 自由行動（判定、回報、關係） | narrate | c4/text | 1 |  | claude-haiku-5-5 | 5288 | end | 1175 | 824 | 0 | 0 | 229 |  |
| 8 | 移動：走出口到天井市場 | narrate | / | 1 |  | claude-haiku-5-5 | 6737 | end | 767 | 1152 | 0 | 0 | 268 |  |
| 9 | 移動：走出口到天井市場 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 5477 | end | 1026 | 882 | 0 | 0 | 253 |  |
| 10 | 移動、進店、買東西（0r 設施小地圖） | narrate | / | 1 |  | claude-haiku-5-5 | 7043 | end | 739 | 1212 | 0 | 0 | 343 |  |
| 11 | 移動、進店、買東西（0r 設施小地圖） | narrate | c6/text | 1 |  | claude-haiku-5-5 | 7127 | end | 1084 | 962 | 0 | 0 | 409 |  |
| 12 | 移動、進店、買東西（0r 設施小地圖） | narrate | c7/text | 1 |  | claude-haiku-5-5 | 5158 | end | 1016 | 784 | 0 | 0 | 254 |  |
| 13 | 打工（一班 4 小時） | narrate | c9/text | 1 |  | claude-haiku-5-5 | 5592 | end | 871 | 845 | 0 | 0 | 317 |  |
| 14 | 打工（一班 4 小時） | narrate | c10/text | 1 |  | claude-haiku-5-5 | 6084 | end | 1172 | 935 | 0 | 0 | 335 |  |
| 15 | 委託・到中間人那裡接（fx_alian） | narrate | / | 1 |  | claude-haiku-5-5 | 6399 | end | 681 | 888 | 0 | 0 | 197 |  |
| 16 | 委託・出發、打第一階段（戰鬥結算經 AI） | narrate | c12/text | 1 |  | claude-haiku-5-5 | 3711 | end | 940 | 456 | 0 | 0 | 211 |  |
| 17 | 委託・出發、打第一階段（戰鬥結算經 AI） | narrate | c13/text | 1 |  | claude-haiku-5-5 | 5150 | end | 877 | 732 | 0 | 0 | 270 |  |
| 18 | 委託・出發、打第一階段（戰鬥結算經 AI） | narrate | c14/text | 1 |  | claude-haiku-5-5 | 5455 | end | 976 | 812 | 0 | 0 | 341 |  |
| 19 | 委託・出發、打第一階段（戰鬥結算經 AI） | narrate | / | 1 |  | claude-haiku-5-5 | 6065 | end | 1169 | 829 | 0 | 0 | 135 |  |
| 20 | 委託・出發、打第一階段（戰鬥結算經 AI） | narrate | / | 1 |  | claude-haiku-5-5 | 6087 | end | 853 | 972 | 0 | 0 | 124 |  |
| 21 | 委託・出發、打第一階段（戰鬥結算經 AI） | narrate | c15/text | 1 |  | claude-haiku-5-5 | 5194 | end | 2383 | 829 | 0 | 0 | 158 |  |
| 22 | 委託・收尾（撤退或結算） | narrate | c16/text | 1 |  | claude-haiku-5-5 | 3808 | end | 677 | 442 | 0 | 0 | 143 |  |
| 23 | 戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受 | narrate | c17/text | 1 |  | claude-haiku-5-5 | 5569 | end | 1209 | 817 | 0 | 0 | 181 |  |
| 24 | 戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受 | narrate | / | 1 |  | claude-haiku-5-5 | 7663 | end | 705 | 1269 | 0 | 0 | 316 |  |
| 25 | 戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受 | narrate | c18/text | 1 |  | claude-haiku-5-5 | 7803 | end | 1039 | 1122 | 0 | 0 | 324 |  |
| 26 | 戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受 | narrate | c19/text | 1 |  | claude-haiku-5-5 | 5686 | end | 875 | 860 | 0 | 0 | 327 |  |
| 27 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | narrate | c20/text | 1 |  | claude-haiku-5-5 | 5911 | end | 915 | 952 | 0 | 0 | 240 |  |
| 28 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 5510 | end | 1502 | 918 | 0 | 0 | 310 |  |
| 29 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | judge | c21/judge | 1 |  | claude-haiku-5-5 | 3624 | end | 918 | 570 | 0 | 0 | 256 |  |
| 30 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | relate | c21/relate | 1 |  | claude-haiku-5-5 | 3991 | end | 912 | 284 | 0 | 0 | 97 |  |
| 31 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | reward | c21/reward | 1 |  | claude-haiku-5-5 | 3469 | end | 1067 | 511 | 0 | 0 | 153 |  |
| 32 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | reward | c21/reward | 2 |  | claude-haiku-5-5 | 3607 | end | 1141 | 515 | 0 | 0 | 128 |  |
| 33 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | narrate | c21/text | 1 |  | claude-haiku-5-5 | 7967 | end | 1530 | 1487 | 0 | 0 | 409 |  |
| 34 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | scene_talk | c22/talk | 1 | 是 | claude-haiku-5-5 | 2545 | end | 905 | 329 | 0 | 0 | 76 |  |
| 35 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | scene_talk | c23/talk | 1 | 是 | claude-haiku-5-5 | 3918 | end | 913 | 547 | 0 | 0 | 94 |  |
| 36 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | scene_turn | c24/t1 | 1 | 是 | claude-haiku-5-5 | 3651 | end | 3891 | 572 | 0 | 0 | 204 |  |
| 37 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | scene_talk | c24/k1 | 1 | 是 | claude-haiku-5-5 | 3024 | end | 929 | 267 | 0 | 0 | 65 |  |
| 38 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | sex_record | c25/sex | 1 | 是 | claude-haiku-5-5 | 2395 | end | 1735 | 332 | 0 | 0 | 93 |  |
| 39 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | sink | c25/sink | 1 | 是 | claude-haiku-5-5 | 3308 | end | 1732 | 395 | 0 | 0 | 94 |  |
| 40 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | tendency | c25/tend | 1 | 是 | claude-haiku-5-5 | 1197 | end | 1502 | 49 | 0 | 0 | 11 |  |
| 41 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | relate | c25/relate | 1 | 是 | claude-haiku-5-5 | 1616 | end | 841 | 170 | 0 | 0 | 45 |  |
| 42 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | narrate | c25/text | 1 | 是 | claude-haiku-5-5 | 8339 | end | 2322 | 1350 | 0 | 0 | 549 |  |

## 觀察

- 【retry】［自由行動（判定、回報、關係）］行動：我在樓下的走廊跟鄰居打招呼，順便問問最近附近有沒有什麼零工可以做：judge（judge）失敗（bad_request：服務商不接受這個請求：請求不被接受（模型名稱、參數或請求大小有問題）（HTTP 400）。／output_config.format.schema: For 'object' type, 'additionalProperties' must be explicitly set to false），重試
- 【retry】［自由行動（判定、回報、關係）］行動：我在樓下的走廊跟鄰居打招呼，順便問問最近附近有沒有什麼零工可以做：reward（reward）失敗（bad_request：服務商不接受這個請求：請求不被接受（模型名稱、參數或請求大小有問題）（HTTP 400）。／output_config.format.schema: For 'object' type, 'additionalProperties' must be explicitly set to false），重試
- 【refused】［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］行動：誘惑：被擋下（安娜·戴維斯在 3 格外：要站到他旁邊才行。）
- 【note】［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］scene_gate 沒讓進場（安娜·戴維斯在 3 格外：要站到他旁邊才行。），改用 sceneBegin 直接開（介面的開場面板路徑）
- 帳本 token 76389；日誌（logUsage）記的 64213
- ［建角（含生命軌跡）］生命軌跡 7 張表；人在 b_hive_tower4／F1
- ［建角（含生命軌跡）］新報告：game.new、creation.commit、roster.join、roster.join、roster.join、quest.start、quest.seen
- ［建角（含生命軌跡）］這一步 AI 呼叫 0 次
- ［開局的事件］這一步 AI 呼叫 0 次
- ［在家・進門、睡覺、出門］鏈 home.enter → daily：apply:done
- ［在家・進門、睡覺、出門］鏈 rest.sleep → rest_long：text:running apply:done
- ［在家・進門、睡覺、出門］睡覺的正文 186 字：你回到主角的單位，一級據點的房間裡很安靜。窗簾拉到一半，外頭的光線淡淡地灑在地板上。你躺下時沒有多想，只是讓身體鬆下來，
- ［在家・進門、睡覺、出門］鏈 home.exit → daily：apply:done
- ［在家・進門、睡覺、出門］新報告：home.enter、rest.sleep〔正文186〕、home.exit
- ［在家・進門、睡覺、出門］這一步 AI 呼叫 1 次
- ［自由行動（判定、回報、關係）］自由行動 applied；骰 18+…/13 → critical；變更 4 筆；正文 208 字
- ［自由行動（判定、回報、關係）］新報告：free〔正文208〕
- ［自由行動（判定、回報、關係）］這一步 AI 呼叫 6 次
- ［移動：走出口到天井市場］鏈 event.close → narrated：text:running apply:done
- ［移動：走出口到天井市場］眼前的事：事件 ev_ad_drug_nectar_trial/o1
- ［移動：走出口到天井市場］出口 E1：b_hive_tower4 → b_hive_atrium
- ［移動：走出口到天井市場］人在 b_hive_atrium
- ［移動：走出口到天井市場］新報告：grid.move、world.arrive、event.open〔正文246〕、event.close〔正文229〕、text.fill
- ［移動：走出口到天井市場］這一步 AI 呼叫 2 次
- ［移動、進店、買東西（0r 設施小地圖）］這一塊 b_hive_atrium：設施 F1阿蓮雜貨、F2桃子屋蜂巢店、F3糰糧與二手衣攤、F4零件攤、F5義體扭蛋攤、F6麵攤、F7牆報板、F8互助會辦公室、F9地鐵紅線「蜂巢天井」、F10天井家具行
- ［移動、進店、買東西（0r 設施小地圖）］鏈 event.close → narrated：text:running apply:done
- ［移動、進店、買東西（0r 設施小地圖）］眼前的事：事件 ev_st_hive_lost_elder/o1
- ［移動、進店、買東西（0r 設施小地圖）］店 s_hive_atrium_f3（糰糧與二手衣攤）；買 drn_diy_drone_v1×1，付 369
- ［移動、進店、買東西（0r 設施小地圖）］鏈 trade.checkout → trade：text:running apply:done
- ［移動、進店、買東西（0r 設施小地圖）］背包 11 → 12 格
- ［移動、進店、買東西（0r 設施小地圖）］鏈 world.leave → move：text:skipped apply:done
- ［移動、進店、買東西（0r 設施小地圖）］新報告：grid.move、event.open〔正文318〕、world.enter、event.close〔正文383〕、text.fill、trade.checkout〔正文230〕、world.leave
- ［移動、進店、買東西（0r 設施小地圖）］這一步 AI 呼叫 3 次
- ［打工（一班 4 小時）］鏈 world.enter → move：text:running apply:done
- ［打工（一班 4 小時）］這裡的工作：jb_hive_haul
- ［打工（一班 4 小時）］鏈 work.shift → work_shift：relate:skipped text:running apply:done
- ［打工（一班 4 小時）］新報告：grid.move、world.enter〔正文296〕、work.shift〔正文311〕
- ［打工（一班 4 小時）］這一步 AI 呼叫 2 次
- ［委託・到中間人那裡接（fx_alian）］看板：開著；1 天 21 點
- ［委託・到中間人那裡接（fx_alian）］鏈 fixer.accept → commission_accept：apply:done
- ［委託・到中間人那裡接（fx_alian）］接了 討債／回收・商店街一段（of_fx_alian__1__0），街區 b_hive_atrium
- ［委託・到中間人那裡接（fx_alian）］新報告：test.wait、world.closed_out、fixer.accept〔正文183〕、text.fill
- ［委託・到中間人那裡接（fx_alian）］這一步 AI 呼叫 1 次
- ［委託・出發、打第一階段（戰鬥結算經 AI）］鏈 fixer.go → narrated：text:running apply:done
- ［委託・出發、打第一階段（戰鬥結算經 AI）］鏈 commission.face → gig_stage：text:running apply:done
- ［委託・出發、打第一階段（戰鬥結算經 AI）］鏈 commission.branch → gig_stage：text:running apply:done
- ［委託・出發、打第一階段（戰鬥結算經 AI）］眼前的事：戰鬥 win
- ［委託・出發、打第一階段（戰鬥結算經 AI）］第一階段 贏；委託狀態 active
- ［委託・出發、打第一階段（戰鬥結算經 AI）］新報告：fixer.go〔正文189〕、commission.enter、commission.face〔正文246〕、commission.branch〔正文319〕、grid.move、battle.end〔正文134〕〔收17〕、commission.milestone
- ［委託・出發、打第一階段（戰鬥結算經 AI）］這一步 AI 呼叫 6 次
- ［委託・收尾（撤退或結算）］鏈 commission.retreat → gig_stage：text:running apply:done
- ［委託・收尾（撤退或結算）］委託 active；待領 0 件
- ［委託・收尾（撤退或結算）］新報告：commission.retreat〔正文119〕、rewind
- ［委託・收尾（撤退或結算）］這一步 AI 呼叫 1 次
- ［戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受］等著的戰敗：df_duel_hiiragi
- ［戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受］鏈 event.close → narrated：text:running apply:done
- ［戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受］鏈 defeat.accept → narrated：text:running apply:done
- ［戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受］新報告：battle.end〔正文156〕〔收4〕、defeat.pending〔正文292〕、event.open、event.close〔正文302〕、text.fill、defeat.accept〔正文306〕
- ［戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受］這一步 AI 呼叫 4 次
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］附近的人：安娜·戴維斯(npc)
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］名冊：npc_xiaomai、npc_ray、gen_lp_friend
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］鏈 npc.meet → narrated：text:running apply:done
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］互動：npc_chat、npc_gift、npc_seduce、npc_ask_small、npc_ask_mid、npc_ask_big、npc_intimidate、npc_steal、npc_read_bridge(擋:隊上沒有人帶甲板，沒辦法讀橋。)
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］聊天：applied；鏈步驟 roll:done judge:done hint:done person:skipped reward:done relate:done text:done apply:done
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］誘惑：refused；鏈步驟 roll:failed judge:waiting hint:waiting person:waiting reward:waiting relate:waiting text:waiting apply:waiting；進場景 否
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］直接開場：applied
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］開場（0o）：scene.start，正文 0 字：
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］場景：主角 說「你的手好冰，靠近一點。」、主角 說「我叫露，今天就叫我的名字吧。」、主角 基本接觸 撫摸、主角 基本接觸 撫摸、主角 基本接觸 撫摸、對方（第 1 回合）→ applied、主角 基本接觸 撫摸、停下（applied）
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］收尾：scene.end；正文 515 字；收了 8 則；said="你的手好冰，靠近一點。"
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］收尾正文開頭：夜裡的天井市場幾乎空了，遠處還有人牽著機械犬慢慢走過，醉意上來的客人在街口大聲說笑，聲音很快就被鐵皮棚頂吸走。露坐在角落的箱子邊，身上還穿著桃子屋的制服上衣，外面套著防彈衣 M1，鋼頭靴踩在潮濕的水泥地上。安娜·戴維斯靠著牆，面對面看著她，兩人之間只隔著一點夜風。  露先開口，說自己的手很冷，要安娜靠近一點。安娜笑了一
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］新報告：npc.meet〔正文218〕、form.fill、npc_chat〔正文383〕、scene.end〔正文515〕〔收8〕
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］這一步 AI 呼叫 16 次
- ［存讀檔］存檔 265724 字；有 AI 正文的報告 22 → 22
- ［存讀檔］這一步 AI 呼叫 0 次
