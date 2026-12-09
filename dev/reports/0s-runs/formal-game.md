# 0s 正式世界一整局（hive，種子 20261209）

自動產生（tests/real-ai；2026-12-09T12:15:08.282Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 34 | 33591 | 26681 | 0 | 0 | 2 | 0 | 179.6 | 0.0167 |

## 步驟

1. 建角（含生命軌跡）
2. 開局的事件
3. 在家・進門、睡覺、出門
4. 自由行動（判定、回報、關係）
5. 移動：走出口到天井市場
6. 移動、進店、買東西（0r 設施小地圖）
7. 打工（一班 4 小時）
8. 委託・到中間人那裡接（fx_alian）
9. 委託・收尾（撤退或結算）
10. 戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受
11. 存讀檔

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| 在家・進門、睡覺、出門 | 1 | narrate | 1524 | 0 | 0.0003 |
| 自由行動（判定、回報、關係） | 7 | judge、reward、narrate、flavor_roster | 9544 | 2 | 0.0024 |
| 移動：走出口到天井市場 | 2 | narrate | 3340 | 0 | 0.0010 |
| 移動、進店、買東西（0r 設施小地圖） | 3 | narrate | 6298 | 0 | 0.0020 |
| 打工（一班 4 小時） | 2 | narrate | 3755 | 0 | 0.0011 |
| 委託・到中間人那裡接（fx_alian） | 1 | narrate | 1684 | 0 | 0.0006 |
| 委託・出發、打第一階段（戰鬥結算經 AI） | 9 | narrate | 18221 | 0 | 0.0050 |
| 委託・收尾（撤退或結算） | 1 | narrate | 1108 | 0 | 0.0003 |
| 戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受 | 4 | narrate | 8479 | 0 | 0.0026 |
| 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | 4 | judge、reward、narrate | 6319 | 0 | 0.0015 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 在家・進門、睡覺、出門 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 3348 | end | 1041 | 483 | 0 | 0 | 179 |  |
| 2 | 自由行動（判定、回報、關係） | judge | c4/judge | 1 |  | claude-haiku-5-5 | 82 |  | 0 | 0 | 0 | 0 | 0 | bad_request：請求不被接受（模型名稱、參數或請求大小有問題）（HTTP 400）。 output_config.format.schema: For 'object' type, 'additionalProperties' must be explicitly set to false |
| 3 | 自由行動（判定、回報、關係） | judge | c4/judge | 1 |  | claude-haiku-5-5 | 2637 | end | 945 | 331 | 0 | 0 | 262 |  |
| 4 | 自由行動（判定、回報、關係） | reward | c4/reward | 1 |  | claude-haiku-5-5 | 83 |  | 0 | 0 | 0 | 0 | 0 | bad_request：請求不被接受（模型名稱、參數或請求大小有問題）（HTTP 400）。 output_config.format.schema: For 'object' type, 'additionalProperties' must be explicitly set to false |
| 5 | 自由行動（判定、回報、關係） | reward | c4/reward | 1 |  | claude-haiku-5-5 | 3610 | end | 1103 | 613 | 0 | 0 | 187 |  |
| 6 | 自由行動（判定、回報、關係） | reward | c4/reward | 2 |  | claude-haiku-5-5 | 3408 | end | 1158 | 545 | 0 | 0 | 251 |  |
| 7 | 自由行動（判定、回報、關係） | narrate | c4/text | 1 |  | claude-haiku-5-5 | 7068 | end | 1238 | 966 | 0 | 0 | 420 |  |
| 8 | 自由行動（判定、回報、關係） | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6021 | end | 1531 | 1114 | 0 | 0 | 310 |  |
| 9 | 移動：走出口到天井市場 | narrate | / | 1 |  | claude-haiku-5-5 | 4611 | end | 763 | 752 | 0 | 0 | 240 |  |
| 10 | 移動：走出口到天井市場 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 5120 | end | 1034 | 791 | 0 | 0 | 248 |  |
| 11 | 移動、進店、買東西（0r 設施小地圖） | narrate | / | 1 |  | claude-haiku-5-5 | 6389 | end | 737 | 1147 | 0 | 0 | 331 |  |
| 12 | 移動、進店、買東西（0r 設施小地圖） | narrate | c6/text | 1 |  | claude-haiku-5-5 | 7879 | end | 1080 | 1179 | 0 | 0 | 480 |  |
| 13 | 移動、進店、買東西（0r 設施小地圖） | narrate | c7/text | 1 |  | claude-haiku-5-5 | 6703 | end | 1016 | 1139 | 0 | 0 | 230 |  |
| 14 | 打工（一班 4 小時） | narrate | c9/text | 1 |  | claude-haiku-5-5 | 7168 | end | 871 | 1039 | 0 | 0 | 295 |  |
| 15 | 打工（一班 4 小時） | narrate | c10/text | 1 |  | claude-haiku-5-5 | 4754 | end | 1172 | 673 | 0 | 0 | 298 |  |
| 16 | 委託・到中間人那裡接（fx_alian） | narrate | / | 1 |  | claude-haiku-5-5 | 7276 | end | 681 | 1003 | 0 | 0 | 235 |  |
| 17 | 委託・出發、打第一階段（戰鬥結算經 AI） | narrate | c12/text | 1 |  | claude-haiku-5-5 | 4358 | end | 940 | 531 | 0 | 0 | 229 |  |
| 18 | 委託・出發、打第一階段（戰鬥結算經 AI） | narrate | c13/text | 1 |  | claude-haiku-5-5 | 5264 | end | 877 | 776 | 0 | 0 | 291 |  |
| 19 | 委託・出發、打第一階段（戰鬥結算經 AI） | narrate | c14/text | 1 |  | claude-haiku-5-5 | 7594 | end | 976 | 1130 | 0 | 0 | 423 |  |
| 20 | 委託・出發、打第一階段（戰鬥結算經 AI） | narrate | / | 1 |  | claude-haiku-5-5 | 9322 | end | 1147 | 1297 | 0 | 0 | 162 |  |
| 21 | 委託・出發、打第一階段（戰鬥結算經 AI） | narrate | / | 1 |  | claude-haiku-5-5 | 4998 | end | 845 | 647 | 0 | 0 | 125 |  |
| 22 | 委託・出發、打第一階段（戰鬥結算經 AI） | narrate | / | 1 |  | claude-haiku-5-5 | 6191 | end | 855 | 959 | 0 | 0 | 174 |  |
| 23 | 委託・出發、打第一階段（戰鬥結算經 AI） | narrate | / | 1 |  | claude-haiku-5-5 | 4881 | end | 825 | 796 | 0 | 0 | 126 |  |
| 24 | 委託・出發、打第一階段（戰鬥結算經 AI） | narrate | / | 1 |  | claude-haiku-5-5 | 3813 | end | 835 | 649 | 0 | 0 | 125 |  |
| 25 | 委託・出發、打第一階段（戰鬥結算經 AI） | narrate | c15/text | 1 |  | claude-haiku-5-5 | 7798 | end | 3055 | 1081 | 0 | 0 | 504 |  |
| 26 | 委託・收尾（撤退或結算） | narrate | c16/text | 1 |  | claude-haiku-5-5 | 4782 | end | 677 | 431 | 0 | 0 | 114 |  |
| 27 | 戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受 | narrate | c17/text | 1 |  | claude-haiku-5-5 | 5770 | end | 1537 | 898 | 0 | 0 | 272 |  |
| 28 | 戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受 | narrate | / | 1 |  | claude-haiku-5-5 | 8167 | end | 705 | 1389 | 0 | 0 | 363 |  |
| 29 | 戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受 | narrate | c18/text | 1 |  | claude-haiku-5-5 | 7380 | end | 1039 | 1097 | 0 | 0 | 463 |  |
| 30 | 戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受 | narrate | c19/text | 1 |  | claude-haiku-5-5 | 6311 | end | 875 | 939 | 0 | 0 | 361 |  |
| 31 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | judge | c20/judge | 1 |  | claude-haiku-5-5 | 3371 | end | 860 | 340 | 0 | 0 | 210 |  |
| 32 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | reward | c20/reward | 1 |  | claude-haiku-5-5 | 4067 | end | 976 | 386 | 0 | 0 | 118 |  |
| 33 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | reward | c20/reward | 2 |  | claude-haiku-5-5 | 4052 | end | 1050 | 631 | 0 | 0 | 166 |  |
| 34 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | narrate | c20/text | 1 |  | claude-haiku-5-5 | 5315 | end | 1147 | 929 | 0 | 0 | 215 |  |

## 觀察

- 【retry】［自由行動（判定、回報、關係）］行動：我在樓下的走廊跟鄰居打招呼，順便問問最近附近有沒有什麼零工可以做：judge（judge）失敗（bad_request：服務商不接受這個請求：請求不被接受（模型名稱、參數或請求大小有問題）（HTTP 400）。／output_config.format.schema: For 'object' type, 'additionalProperties' must be explicitly set to false），重試
- 【retry】［自由行動（判定、回報、關係）］行動：我在樓下的走廊跟鄰居打招呼，順便問問最近附近有沒有什麼零工可以做：reward（reward）失敗（bad_request：服務商不接受這個請求：請求不被接受（模型名稱、參數或請求大小有問題）（HTTP 400）。／output_config.format.schema: For 'object' type, 'additionalProperties' must be explicitly set to false），重試
- 【note】［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］scene_gate 沒讓進場（），改用 sceneBegin 直接開（介面的開場面板路徑）
- 【refused】［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］直接開場：refused（找不到對象（gen_hive_0017）：場景的對象要是已經在場的人。）
- 帳本 token 60272；日誌（logUsage）記的 51417
- ［建角（含生命軌跡）］生命軌跡 7 張表；人在 b_hive_tower4／F1
- ［建角（含生命軌跡）］新報告：game.new、creation.commit、roster.join、roster.join、roster.join、quest.start、quest.seen
- ［建角（含生命軌跡）］這一步 AI 呼叫 0 次
- ［開局的事件］這一步 AI 呼叫 0 次
- ［在家・進門、睡覺、出門］鏈 home.enter → daily：apply:done
- ［在家・進門、睡覺、出門］鏈 rest.sleep → rest_long：text:running apply:done
- ［在家・進門、睡覺、出門］睡覺的正文 155 字：你在主角的單位，一級據點裡的一間房間躺下，一覺睡到八個小時過去。醒來時，身體裡那股殘留的感載慢慢淡了，先前戰鬥後留下的餘
- ［在家・進門、睡覺、出門］鏈 home.exit → daily：apply:done
- ［在家・進門、睡覺、出門］新報告：home.enter、rest.sleep〔正文155〕、home.exit
- ［在家・進門、睡覺、出門］這一步 AI 呼叫 1 次
- ［自由行動（判定、回報、關係）］自由行動 applied；骰 18+…/13 → critical；變更 9 筆；正文 398 字
- ［自由行動（判定、回報、關係）］新報告：free〔正文398〕、form.fill
- ［自由行動（判定、回報、關係）］這一步 AI 呼叫 7 次
- ［移動：走出口到天井市場］鏈 event.close → narrated：text:running apply:done
- ［移動：走出口到天井市場］眼前的事：事件 ev_ad_drug_nectar_trial/o1
- ［移動：走出口到天井市場］出口 E1：b_hive_tower4 → b_hive_atrium
- ［移動：走出口到天井市場］人在 b_hive_atrium
- ［移動：走出口到天井市場］新報告：grid.move、world.arrive、event.open〔正文219〕、event.close〔正文224〕、text.fill
- ［移動：走出口到天井市場］這一步 AI 呼叫 2 次
- ［移動、進店、買東西（0r 設施小地圖）］這一塊 b_hive_atrium：設施 F1阿蓮雜貨、F2桃子屋蜂巢店、F3糰糧與二手衣攤、F4零件攤、F5義體扭蛋攤、F6麵攤、F7牆報板、F8互助會辦公室、F9地鐵紅線「蜂巢天井」、F10天井家具行
- ［移動、進店、買東西（0r 設施小地圖）］鏈 event.close → narrated：text:running apply:done
- ［移動、進店、買東西（0r 設施小地圖）］眼前的事：事件 ev_st_hive_lost_elder/o1
- ［移動、進店、買東西（0r 設施小地圖）］店 s_hive_atrium_f3（糰糧與二手衣攤）；買 drn_diy_drone_v1×1，付 369
- ［移動、進店、買東西（0r 設施小地圖）］鏈 trade.checkout → trade：text:running apply:done
- ［移動、進店、買東西（0r 設施小地圖）］背包 11 → 12 格
- ［移動、進店、買東西（0r 設施小地圖）］鏈 world.leave → move：text:skipped apply:done
- ［移動、進店、買東西（0r 設施小地圖）］新報告：grid.move、event.open〔正文310〕、world.enter、event.close〔正文454〕、text.fill、trade.checkout〔正文206〕、world.leave
- ［移動、進店、買東西（0r 設施小地圖）］這一步 AI 呼叫 3 次
- ［打工（一班 4 小時）］鏈 world.enter → move：text:running apply:done
- ［打工（一班 4 小時）］這裡的工作：jb_hive_haul
- ［打工（一班 4 小時）］鏈 work.shift → work_shift：relate:skipped text:running apply:done
- ［打工（一班 4 小時）］新報告：grid.move、world.enter〔正文274〕、work.shift〔正文274〕
- ［打工（一班 4 小時）］這一步 AI 呼叫 2 次
- ［委託・到中間人那裡接（fx_alian）］看板：開著；1 天 21 點
- ［委託・到中間人那裡接（fx_alian）］鏈 fixer.accept → commission_accept：apply:done
- ［委託・到中間人那裡接（fx_alian）］接了 討債／回收・商店街一段（of_fx_alian__1__0），街區 b_hive_atrium
- ［委託・到中間人那裡接（fx_alian）］新報告：test.wait、world.closed_out、fixer.accept〔正文213〕、text.fill
- ［委託・到中間人那裡接（fx_alian）］這一步 AI 呼叫 1 次
- ［委託・出發、打第一階段（戰鬥結算經 AI）］鏈 fixer.go → narrated：text:running apply:done
- ［委託・出發、打第一階段（戰鬥結算經 AI）］鏈 commission.face → gig_stage：text:running apply:done
- ［委託・出發、打第一階段（戰鬥結算經 AI）］鏈 commission.branch → gig_stage：text:running apply:done
- ［委託・出發、打第一階段（戰鬥結算經 AI）］眼前的事：戰鬥 win
- 軟斷點「委託・出發、打第一階段（戰鬥結算經 AI）」：engage：現在沒有在副本的某個階段裡【at engage (/home/user/CyberpunkPink/engine/src/testkit/steps.ts:83:42) ← at /home/user/CyberpunkPink/engine/tests/real-ai/formal-game.test.ts:194:22】
- ［委託・出發、打第一階段（戰鬥結算經 AI）］新報告：fixer.go〔正文207〕、commission.enter、commission.face〔正文267〕、commission.branch〔正文401〕、grid.move、battle.end〔正文480〕〔收31〕、commission.milestone
- ［委託・出發、打第一階段（戰鬥結算經 AI）］這一步 AI 呼叫 9 次
- ［委託・收尾（撤退或結算）］鏈 commission.retreat → gig_stage：text:running apply:done
- ［委託・收尾（撤退或結算）］委託 active；待領 0 件
- ［委託・收尾（撤退或結算）］新報告：commission.retreat〔正文90〕、rewind
- ［委託・收尾（撤退或結算）］這一步 AI 呼叫 1 次
- ［戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受］等著的戰敗：df_duel_hiiragi
- ［戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受］鏈 event.close → narrated：text:running apply:done
- ［戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受］鏈 defeat.accept → narrated：text:running apply:done
- ［戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受］新報告：battle.end〔正文250〕〔收6〕、defeat.pending〔正文341〕、event.open、event.close〔正文441〕、text.fill、defeat.accept〔正文337〕
- ［戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受］這一步 AI 呼叫 4 次
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］附近的人：安娜·戴維斯(npc)
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］名冊：npc_xiaomai、npc_ray、gen_lp_friend
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］調情（gen_hive_0017）：applied；進場景 否
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］直接開場：refused
- 軟斷點「成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾」：場景開不起來【at /home/user/CyberpunkPink/engine/tests/real-ai/formal-game.test.ts:248:39 ← at process.processTicksAndRejections (node:internal/process/task_queues:103:5)】
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］新報告：flirt〔正文194〕
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］這一步 AI 呼叫 4 次
- ［存讀檔］存檔 237106 字；有 AI 正文的報告 20 → 20
- ［存讀檔］這一步 AI 呼叫 0 次
