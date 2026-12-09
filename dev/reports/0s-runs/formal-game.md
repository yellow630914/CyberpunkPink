# 0s 正式世界一整局（hive，種子 20261209）

自動產生（tests/real-ai；2026-12-09T12:06:31.484Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 15 | 13803 | 12182 | 0 | 0 | 2 | 0 | 0.2 | 0.0075 |

## 步驟

1. 建角（含生命軌跡）
2. 開局的事件
3. 在家・進門、睡覺、出門
4. 自由行動（判定、回報、關係）
5. 移動：走出口到天井市場
6. 移動、進店、買東西（0r 設施小地圖）
7. 打工（一班 4 小時）
8. 存讀檔

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| 在家・進門、睡覺、出門 | 1 | narrate | 1596 | 0 | 0.0004 |
| 自由行動（判定、回報、關係） | 7 | judge、reward、narrate、flavor_roster | 10423 | 2 | 0.0028 |
| 移動：走出口到天井市場 | 2 | narrate | 3669 | 0 | 0.0011 |
| 移動、進店、買東西（0r 設施小地圖） | 3 | narrate | 5951 | 0 | 0.0018 |
| 打工（一班 4 小時） | 2 | narrate | 4346 | 0 | 0.0014 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 在家・進門、睡覺、出門 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 0 | end | 1041 | 555 | 0 | 0 | 241 |  |
| 2 | 自由行動（判定、回報、關係） | judge | c4/judge | 1 |  | claude-haiku-5-5 | 84 |  | 0 | 0 | 0 | 0 | 0 | bad_request：請求不被接受（模型名稱、參數或請求大小有問題）（HTTP 400）。 output_config.format.schema: For 'object' type, 'additionalProperties' must be explicitly set to false |
| 3 | 自由行動（判定、回報、關係） | judge | c4/judge | 1 |  | claude-haiku-5-5 | 0 | end | 945 | 409 | 0 | 0 | 272 |  |
| 4 | 自由行動（判定、回報、關係） | reward | c4/reward | 1 |  | claude-haiku-5-5 | 94 |  | 0 | 0 | 0 | 0 | 0 | bad_request：請求不被接受（模型名稱、參數或請求大小有問題）（HTTP 400）。 output_config.format.schema: For 'object' type, 'additionalProperties' must be explicitly set to false |
| 5 | 自由行動（判定、回報、關係） | reward | c4/reward | 1 |  | claude-haiku-5-5 | 0 | end | 1131 | 702 | 0 | 0 | 256 |  |
| 6 | 自由行動（判定、回報、關係） | reward | c4/reward | 2 |  | claude-haiku-5-5 | 0 | end | 1216 | 720 | 0 | 0 | 338 |  |
| 7 | 自由行動（判定、回報、關係） | narrate | c4/text | 1 |  | claude-haiku-5-5 | 0 | end | 1266 | 1107 | 0 | 0 | 443 |  |
| 8 | 自由行動（判定、回報、關係） | flavor_roster | / | 1 |  | claude-haiku-5-5 | 0 | end | 1531 | 1396 | 0 | 0 | 333 |  |
| 9 | 移動：走出口到天井市場 | narrate | / | 1 |  | claude-haiku-5-5 | 0 | end | 763 | 1039 | 0 | 0 | 237 |  |
| 10 | 移動：走出口到天井市場 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 0 | end | 1034 | 833 | 0 | 0 | 328 |  |
| 11 | 移動、進店、買東西（0r 設施小地圖） | narrate | / | 1 |  | claude-haiku-5-5 | 0 | end | 737 | 1095 | 0 | 0 | 328 |  |
| 12 | 移動、進店、買東西（0r 設施小地圖） | narrate | c6/text | 1 |  | claude-haiku-5-5 | 0 | end | 1080 | 1193 | 0 | 0 | 623 |  |
| 13 | 移動、進店、買東西（0r 設施小地圖） | narrate | c7/text | 1 |  | claude-haiku-5-5 | 0 | end | 1016 | 830 | 0 | 0 | 387 |  |
| 14 | 打工（一班 4 小時） | narrate | c9/text | 1 |  | claude-haiku-5-5 | 0 | end | 871 | 819 | 0 | 0 | 327 |  |
| 15 | 打工（一班 4 小時） | narrate | c10/text | 1 |  | claude-haiku-5-5 | 0 | end | 1172 | 1484 | 0 | 0 | 312 |  |

## 觀察

- 【retry】［自由行動（判定、回報、關係）］行動：我在樓下的走廊跟鄰居打招呼，順便問問最近附近有沒有什麼零工可以做：judge（judge）失敗（bad_request：服務商不接受這個請求：請求不被接受（模型名稱、參數或請求大小有問題）（HTTP 400）。／output_config.format.schema: For 'object' type, 'additionalProperties' must be explicitly set to false），重試
- 【retry】［自由行動（判定、回報、關係）］行動：我在樓下的走廊跟鄰居打招呼，順便問問最近附近有沒有什麼零工可以做：reward（reward）失敗（bad_request：服務商不接受這個請求：請求不被接受（模型名稱、參數或請求大小有問題）（HTTP 400）。／output_config.format.schema: For 'object' type, 'additionalProperties' must be explicitly set to false），重試
- 帳本 token 25985；日誌（logUsage）記的 25985
- ［建角（含生命軌跡）］生命軌跡 7 張表；人在 b_hive_tower4／F1
- ［建角（含生命軌跡）］新報告：game.new、creation.commit、roster.join、roster.join、roster.join、quest.start、quest.seen
- ［建角（含生命軌跡）］這一步 AI 呼叫 0 次
- ［開局的事件］這一步 AI 呼叫 0 次
- ［在家・進門、睡覺、出門］睡覺的正文 217 字：露回到主角的單位，也就是一級據點時，已經是深夜。她把外套掛在門邊，沒有開燈，摸黑走到床鋪旁坐下。前一陣子積在身上的感載還
- ［在家・進門、睡覺、出門］新報告：home.enter、rest.sleep〔正文217〕、home.exit
- ［在家・進門、睡覺、出門］這一步 AI 呼叫 1 次
- ［自由行動（判定、回報、關係）］自由行動 applied；骰 18+…/13 → critical；變更 9 筆；正文 421 字
- ［自由行動（判定、回報、關係）］新報告：free〔正文421〕、form.fill
- ［自由行動（判定、回報、關係）］這一步 AI 呼叫 7 次
- ［移動：走出口到天井市場］眼前的事：事件 ev_ad_drug_nectar_trial/o1
- ［移動：走出口到天井市場］出口 E1：b_hive_tower4 → b_hive_atrium
- ［移動：走出口到天井市場］人在 b_hive_atrium
- ［移動：走出口到天井市場］新報告：grid.move、world.arrive、event.open〔正文213〕、event.close〔正文304〕、text.fill
- ［移動：走出口到天井市場］這一步 AI 呼叫 2 次
- ［移動、進店、買東西（0r 設施小地圖）］這一塊 b_hive_atrium：設施 F1阿蓮雜貨、F2桃子屋蜂巢店、F3糰糧與二手衣攤、F4零件攤、F5義體扭蛋攤、F6麵攤、F7牆報板、F8互助會辦公室、F9地鐵紅線「蜂巢天井」、F10天井家具行
- ［移動、進店、買東西（0r 設施小地圖）］眼前的事：事件 ev_st_hive_lost_elder/o1
- ［移動、進店、買東西（0r 設施小地圖）］店 s_hive_atrium_f3（糰糧與二手衣攤）；買 drn_diy_drone_v1×1，付 369
- ［移動、進店、買東西（0r 設施小地圖）］背包 11 → 12 格
- ［移動、進店、買東西（0r 設施小地圖）］新報告：grid.move、event.open〔正文306〕、world.enter、event.close〔正文597〕、text.fill、trade.checkout〔正文363〕、world.leave
- ［移動、進店、買東西（0r 設施小地圖）］這一步 AI 呼叫 3 次
- ［打工（一班 4 小時）］這裡的工作：jb_hive_haul
- ［打工（一班 4 小時）］新報告：grid.move、world.enter〔正文305〕、work.shift〔正文288〕
- ［打工（一班 4 小時）］這一步 AI 呼叫 2 次
- ［存讀檔］存檔 157943 字；有 AI 正文的報告 9 → 9
- ［存讀檔］這一步 AI 呼叫 0 次
