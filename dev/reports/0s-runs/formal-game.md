# 0s 正式世界一整局（hive，種子 20261209）

自動產生（tests/real-ai；2026-12-09T13:45:42.447Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 76 | 75097 | 50983 | 5109 | 6066 | 3 | 0 | 364.1 | 0.0338 |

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
| 在家・進門、睡覺、出門 | 1 | narrate | 1538 | 0 | 0.0004 |
| 自由行動（判定、回報、關係） | 4 | judge、reward、narrate | 6969 | 0 | 0.0018 |
| 移動：走出口到天井市場 | 2 | narrate | 4066 | 0 | 0.0013 |
| 移動、進店、買東西（0r 設施小地圖） | 3 | narrate | 5679 | 0 | 0.0017 |
| 打工（一班 4 小時） | 2 | narrate | 3822 | 0 | 0.0011 |
| 委託・到中間人那裡接（fx_alian） | 1 | narrate | 1630 | 0 | 0.0005 |
| 委託・出發、每一階段打完（戰鬥結算經 AI） | 29 | narrate | 48807 | 3 | 0.0128 |
| 戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受 | 4 | narrate | 7632 | 0 | 0.0023 |
| 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | 30 | narrate、flavor_roster、judge、relate、reward、scene_gate、scene_talk、scene_turn、sex_record、sink、tendency | 57112 | 0 | 0.0119 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 在家・進門、睡覺、出門 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 3878 | end | 1041 | 497 | 0 | 0 | 196 |  |
| 2 | 自由行動（判定、回報、關係） | judge | c4/judge | 1 |  | claude-haiku-5-5 | 3419 | end | 489 | 354 | 0 | 570 | 196 |  |
| 3 | 自由行動（判定、回報、關係） | reward | c4/reward | 1 |  | claude-haiku-5-5 | 3875 | end | 1028 | 672 | 0 | 0 | 255 |  |
| 4 | 自由行動（判定、回報、關係） | reward | c4/reward | 2 |  | claude-haiku-5-5 | 2917 | end | 1090 | 533 | 0 | 0 | 245 |  |
| 5 | 自由行動（判定、回報、關係） | narrate | c4/text | 1 |  | claude-haiku-5-5 | 7095 | end | 1143 | 1090 | 0 | 0 | 383 |  |
| 6 | 移動：走出口到天井市場 | narrate | / | 1 |  | claude-haiku-5-5 | 7434 | end | 767 | 1384 | 0 | 0 | 375 |  |
| 7 | 移動：走出口到天井市場 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 5607 | end | 1026 | 889 | 0 | 0 | 224 |  |
| 8 | 移動、進店、買東西（0r 設施小地圖） | narrate | / | 1 |  | claude-haiku-5-5 | 6977 | end | 739 | 1197 | 0 | 0 | 291 |  |
| 9 | 移動、進店、買東西（0r 設施小地圖） | narrate | c6/text | 1 |  | claude-haiku-5-5 | 6026 | end | 1084 | 915 | 0 | 0 | 332 |  |
| 10 | 移動、進店、買東西（0r 設施小地圖） | narrate | c7/text | 1 |  | claude-haiku-5-5 | 4842 | end | 1016 | 728 | 0 | 0 | 238 |  |
| 11 | 打工（一班 4 小時） | narrate | c9/text | 1 |  | claude-haiku-5-5 | 5013 | end | 871 | 784 | 0 | 0 | 252 |  |
| 12 | 打工（一班 4 小時） | narrate | c10/text | 1 |  | claude-haiku-5-5 | 6344 | end | 1172 | 995 | 0 | 0 | 311 |  |
| 13 | 委託・到中間人那裡接（fx_alian） | narrate | / | 1 |  | claude-haiku-5-5 | 7248 | end | 681 | 949 | 0 | 0 | 238 |  |
| 14 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | c12/text | 1 |  | claude-haiku-5-5 | 6382 | end | 940 | 864 | 0 | 0 | 444 |  |
| 15 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | c13/text | 1 |  | claude-haiku-5-5 | 4772 | end | 877 | 787 | 0 | 0 | 228 |  |
| 16 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | c14/text | 1 |  | claude-haiku-5-5 | 7040 | end | 976 | 1043 | 0 | 0 | 364 |  |
| 17 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | / | 1 |  | claude-haiku-5-5 | 4648 | end | 1169 | 642 | 0 | 0 | 130 |  |
| 18 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | / | 1 |  | claude-haiku-5-5 | 5026 | end | 853 | 811 | 0 | 0 | 143 |  |
| 19 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | c15/text | 1 |  | claude-haiku-5-5 | 7308 | end | 2383 | 1038 | 0 | 0 | 388 |  |
| 20 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | c16/text | 1 |  | claude-haiku-5-5 | 4209 | end | 685 | 592 | 0 | 0 | 175 |  |
| 21 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | c17/text | 1 |  | claude-haiku-5-5 | 5149 | end | 785 | 770 | 0 | 0 | 236 |  |
| 22 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | c18/text | 1 |  | claude-haiku-5-5 | 5275 | end | 835 | 781 | 0 | 0 | 292 |  |
| 23 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | c19/text | 1 |  | claude-haiku-5-5 | 5153 | end | 815 | 905 | 0 | 0 | 147 |  |
| 24 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | c20/text | 1 |  | claude-haiku-5-5 | 4851 | end | 835 | 819 | 0 | 0 | 193 |  |
| 25 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | c21/text | 1 |  | claude-haiku-5-5 | 4953 | end | 799 | 811 | 0 | 0 | 122 |  |
| 26 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | / | 1 |  | claude-haiku-5-5 | 7575 | end | 1061 | 810 | 0 | 0 | 160 |  |
| 27 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | / | 1 |  | claude-haiku-5-5 | 7704 | end | 861 | 888 | 0 | 0 | 148 |  |
| 28 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | / | 1 |  | claude-haiku-5-5 | 8244 | end | 1085 | 1026 | 0 | 0 | 181 |  |
| 29 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | / | 1 |  | claude-haiku-5-5 | 2704 | end | 733 | 403 | 0 | 0 | 111 |  |
| 30 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | / | 1 |  | claude-haiku-5-5 | 4686 | end | 973 | 795 | 0 | 0 | 123 |  |
| 31 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | / | 1 |  | claude-haiku-5-5 | 4500 | end | 895 | 752 | 0 | 0 | 138 |  |
| 32 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | / | 1 |  | claude-haiku-5-5 | 4595 | end | 923 | 818 | 0 | 0 | 155 |  |
| 33 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | / | 1 |  | claude-haiku-5-5 | 3785 | end | 825 | 600 | 0 | 0 | 141 |  |
| 34 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | c22/text | 1 |  | claude-haiku-5-5 | 5221 | end | 3593 | 777 | 0 | 0 | 294 |  |
| 35 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | c23/text | 1 |  | claude-haiku-5-5 | 3105 | end | 685 | 416 | 0 | 0 | 105 |  |
| 36 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | c24/text | 1 |  | claude-haiku-5-5 | 3741 | end | 789 | 527 | 0 | 0 | 168 |  |
| 37 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | c25/text | 1 |  | claude-haiku-5-5 | 4042 | end | 789 | 651 | 0 | 0 | 156 |  |
| 38 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | / | 1 |  | claude-haiku-5-5 | 1827 |  | 0 | 0 | 0 | 0 | 0 | cancel：取消  |
| 39 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | / | 1 |  | claude-haiku-5-5 | 1469 |  | 0 | 0 | 0 | 0 | 0 | cancel：取消  |
| 40 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | / | 1 |  | claude-haiku-5-5 | 1086 |  | 0 | 0 | 0 | 0 | 0 | cancel：取消  |
| 41 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | c26/text | 1 |  | claude-haiku-5-5 | 5122 | end | 2991 | 691 | 0 | 0 | 243 |  |
| 42 | 委託・出發、每一階段打完（戰鬥結算經 AI） | narrate | c27/text | 1 |  | claude-haiku-5-5 | 5232 | end | 845 | 790 | 0 | 0 | 317 |  |
| 43 | 戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受 | narrate | c28/text | 1 |  | claude-haiku-5-5 | 7791 | end | 1085 | 1233 | 0 | 0 | 346 |  |
| 44 | 戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受 | narrate | / | 1 |  | claude-haiku-5-5 | 5417 | end | 705 | 782 | 0 | 0 | 295 |  |
| 45 | 戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受 | narrate | c29/text | 1 |  | claude-haiku-5-5 | 7355 | end | 1039 | 1131 | 0 | 0 | 379 |  |
| 46 | 戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受 | narrate | c30/text | 1 |  | claude-haiku-5-5 | 5042 | end | 875 | 782 | 0 | 0 | 273 |  |
| 47 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | narrate | c31/text | 1 |  | claude-haiku-5-5 | 5611 | end | 915 | 881 | 0 | 0 | 274 |  |
| 48 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7576 | end | 1110 | 1103 | 0 | 583 | 328 |  |
| 49 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | judge | c32/judge | 1 |  | claude-haiku-5-5 | 4116 | end | 511 | 601 | 570 | 0 | 196 |  |
| 50 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | relate | c32/relate | 1 |  | claude-haiku-5-5 | 3874 | end | 460 | 371 | 0 | 599 | 106 |  |
| 51 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | reward | c32/reward | 1 |  | claude-haiku-5-5 | 4184 | end | 1029 | 681 | 0 | 0 | 219 |  |
| 52 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | reward | c32/reward | 2 |  | claude-haiku-5-5 | 5282 | end | 1091 | 689 | 0 | 0 | 15 |  |
| 53 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | narrate | c32/text | 1 |  | claude-haiku-5-5 | 7280 | end | 1410 | 1121 | 0 | 0 | 488 |  |
| 54 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | judge | c33/judge | 1 |  | claude-haiku-5-5 | 4507 | end | 497 | 645 | 570 | 0 | 237 |  |
| 55 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | relate | c33/relate | 1 |  | claude-haiku-5-5 | 3503 | end | 502 | 412 | 599 | 0 | 116 |  |
| 56 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | reward | c33/reward | 1 |  | claude-haiku-5-5 | 3158 | end | 1069 | 201 | 0 | 0 | 13 |  |
| 57 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | narrate | c33/text | 1 |  | claude-haiku-5-5 | 7543 | end | 1468 | 990 | 0 | 0 | 353 |  |
| 58 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | judge | c34/judge | 1 |  | claude-haiku-5-5 | 2768 | end | 494 | 425 | 570 | 0 | 215 |  |
| 59 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | reward | c34/reward | 1 |  | claude-haiku-5-5 | 2839 | end | 990 | 230 | 0 | 0 | 15 |  |
| 60 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | relate | c34/relate | 1 |  | claude-haiku-5-5 | 3254 | end | 476 | 296 | 599 | 0 | 107 |  |
| 61 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | narrate | c34/text | 1 |  | claude-haiku-5-5 | 9786 | end | 1430 | 1071 | 0 | 0 | 383 |  |
| 62 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | judge | c35/judge | 1 |  | claude-haiku-5-5 | 3450 | end | 492 | 426 | 570 | 0 | 220 |  |
| 63 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | scene_gate | c35/gate | 1 | 是 | claude-haiku-5-5 | 4695 | end | 822 | 293 | 0 | 636 | 97 |  |
| 64 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | reward | c35/reward | 1 |  | claude-haiku-5-5 | 4679 | end | 1018 | 755 | 0 | 0 | 215 |  |
| 65 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | relate | c35/relate | 1 |  | claude-haiku-5-5 | 3660 | end | 504 | 331 | 599 | 0 | 103 |  |
| 66 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | reward | c35/reward | 2 |  | claude-haiku-5-5 | 3237 | end | 1056 | 449 | 0 | 0 | 15 |  |
| 67 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | narrate | c35/text | 1 |  | claude-haiku-5-5 | 8538 | end | 1452 | 1426 | 0 | 0 | 359 |  |
| 68 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | scene_talk | c36/talk | 1 | 是 | claude-haiku-5-5 | 2795 | end | 508 | 321 | 0 | 516 | 84 |  |
| 69 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | scene_talk | c37/talk | 1 | 是 | claude-haiku-5-5 | 1536 | end | 516 | 61 | 516 | 0 | 64 |  |
| 70 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | scene_turn | c38/t1 | 1 | 是 | claude-haiku-5-5 | 4929 | end | 3397 | 578 | 0 | 861 | 222 |  |
| 71 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | scene_talk | c38/k1 | 1 | 是 | claude-haiku-5-5 | 1060 | end | 540 | 90 | 516 | 0 | 80 |  |
| 72 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | sex_record | c39/sex | 1 | 是 | claude-haiku-5-5 | 1233 | end | 1295 | 91 | 0 | 638 | 109 |  |
| 73 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | sink | c39/sink | 1 | 是 | claude-haiku-5-5 | 2826 | end | 1254 | 267 | 0 | 601 | 120 |  |
| 74 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | tendency | c39/tend | 1 | 是 | claude-haiku-5-5 | 945 | end | 1087 | 10 | 0 | 527 | 11 |  |
| 75 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | relate | c39/relate | 1 | 是 | claude-haiku-5-5 | 832 | end | 531 | 28 | 0 | 535 | 45 |  |
| 76 | 成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾 | narrate | c39/text | 1 | 是 | claude-haiku-5-5 | 8686 | end | 2322 | 1418 | 0 | 0 | 561 |  |

## 觀察

- 【retry】［自由行動（判定、回報、關係）］行動：我在樓下的走廊跟鄰居打招呼，順便問問最近附近有沒有什麼零工可以做：reward 第 1 次 validation：驗證不過 reward.items[0].from.source：只能是 degree、judgment、player reward.items[1].from.source：只能是 degree、judgment、player
- 【retry】［自由行動（判定、回報、關係）］行動：我在樓下的走廊跟鄰居打招呼，順便問問最近附近有沒有什麼零工可以做：reward 第 2 次 validation：驗證不過 reward.items[1]：amount 要是整數（不能是小數、無限、非數，也不能大到失真） reward.items[1]：key 要寫明（「好感」是照勢力分開記的）
- 【retry】［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］行動：聊天：reward 第 1 次 validation：驗證不過 reward.items[0].from.source：只能是 degree、judgment、player reward.items[1].from.source：只能是 degree、judgment、player
- 【note】［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］scene_gate 沒讓進場（），改用 sceneBegin 直接開（介面的開場面板路徑）
- 帳本 token 137255；日誌（logUsage）記的 111912
- 帳本照任務：narrate 91311、judge 7784、reward 12581、flavor_roster 2796、relate 6842、scene_gate 1751、scene_talk 3584、scene_turn 4836、sex_record 2024、sink 2122、tendency 1624
- 日誌照動作：rest.sleep 1538、free 6969、event.open 4087、event.close 6084、trade.checkout 1744、world.enter 1655、work.shift 2167、fixer.accept 1630、fixer.go 1804、commission.face 4042、commission.branch 4890、battle.end 13791、grid.unlock 8040、defeat.accept 3292、defeat.pending 1487、npc.meet 1796、npc_chat 9133、form.fill 2796、npc_seduce 6953、flirt 17410、scene.end 10604
- ［建角（含生命軌跡）］生命軌跡 7 張表；人在 b_hive_tower4／F1
- ［建角（含生命軌跡）］新報告：game.new、creation.commit、roster.join、roster.join、roster.join、quest.start、quest.seen
- ［建角（含生命軌跡）］這一步 AI 呼叫 0 次
- ［開局的事件］這一步 AI 呼叫 0 次
- ［在家・進門、睡覺、出門］鏈 home.enter → daily：apply:done
- ［在家・進門、睡覺、出門］鏈 rest.sleep → rest_long：text:running apply:done
- ［在家・進門、睡覺、出門］睡覺的正文 172 字：夜裡的據點很安靜，只有通風管偶爾發出低低的嗡鳴。露在主角的單位裡躺下，合上眼睛，那些還留在身體裡的感載慢慢淡去，像退潮一
- ［在家・進門、睡覺、出門］鏈 home.exit → daily：apply:done
- ［在家・進門、睡覺、出門］新報告：home.enter、rest.sleep〔正文172〕、home.exit
- ［在家・進門、睡覺、出門］這一步 AI 呼叫 1 次
- ［自由行動（判定、回報、關係）］自由行動 applied；骰 18+…/13 → critical；變更 4 筆；正文 359 字
- ［自由行動（判定、回報、關係）］新報告：free〔正文359〕
- ［自由行動（判定、回報、關係）］這一步 AI 呼叫 4 次
- ［移動：走出口到天井市場］鏈 event.close → narrated：text:running apply:done
- ［移動：走出口到天井市場］眼前的事：事件 ev_ad_drug_nectar_trial/o1
- ［移動：走出口到天井市場］出口 E1：b_hive_tower4 → b_hive_atrium
- ［移動：走出口到天井市場］人在 b_hive_atrium
- ［移動：走出口到天井市場］新報告：grid.move、world.arrive、event.open〔正文351〕、event.close〔正文210〕、text.fill
- ［移動：走出口到天井市場］這一步 AI 呼叫 2 次
- ［移動、進店、買東西（0r 設施小地圖）］這一塊 b_hive_atrium：設施 F1阿蓮雜貨、F2桃子屋蜂巢店、F3糰糧與二手衣攤、F4零件攤、F5義體扭蛋攤、F6麵攤、F7牆報板、F8互助會辦公室、F9地鐵紅線「蜂巢天井」、F10天井家具行
- ［移動、進店、買東西（0r 設施小地圖）］鏈 event.close → narrated：text:running apply:done
- ［移動、進店、買東西（0r 設施小地圖）］眼前的事：事件 ev_st_hive_lost_elder/o1
- ［移動、進店、買東西（0r 設施小地圖）］店 s_hive_atrium_f3（糰糧與二手衣攤）；買 drn_diy_drone_v1×1，付 369
- ［移動、進店、買東西（0r 設施小地圖）］鏈 trade.checkout → trade：text:running apply:done
- ［移動、進店、買東西（0r 設施小地圖）］背包 11 → 12 格
- ［移動、進店、買東西（0r 設施小地圖）］鏈 world.leave → move：text:skipped apply:done
- ［移動、進店、買東西（0r 設施小地圖）］新報告：grid.move、event.open〔正文277〕、world.enter、event.close〔正文306〕、trade.checkout〔正文224〕、text.fill、world.leave
- ［移動、進店、買東西（0r 設施小地圖）］這一步 AI 呼叫 3 次
- ［打工（一班 4 小時）］鏈 world.enter → move：text:running apply:done
- ［打工（一班 4 小時）］這裡的工作：jb_hive_haul
- ［打工（一班 4 小時）］鏈 work.shift → work_shift：relate:skipped text:running apply:done
- ［打工（一班 4 小時）］新報告：grid.move、world.enter〔正文228〕、work.shift〔正文287〕
- ［打工（一班 4 小時）］這一步 AI 呼叫 2 次
- ［委託・到中間人那裡接（fx_alian）］看板：開著；1 天 21 點
- ［委託・到中間人那裡接（fx_alian）］鏈 fixer.accept → commission_accept：apply:done
- ［委託・到中間人那裡接（fx_alian）］接了 討債／回收・商店街一段（of_fx_alian__1__0），街區 b_hive_atrium
- ［委託・到中間人那裡接（fx_alian）］新報告：test.wait、world.closed_out、fixer.accept〔正文216〕、text.fill
- ［委託・到中間人那裡接（fx_alian）］這一步 AI 呼叫 1 次
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］鏈 fixer.go → narrated：text:running apply:done
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］鏈 commission.face → gig_stage：text:running apply:done
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］鏈 commission.branch → gig_stage：text:running apply:done
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］眼前的事：戰鬥 win
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］第 1 階段：贏；之後 step=face；委託 active
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］鏈 commission.face → gig_stage：text:running apply:done
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］鏈 commission.branch → gig_stage：text:running apply:done
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］探索：往 5,7 走（applied）
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］鏈 grid.unlock → narrated：text:running apply:done
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］門 7,6：撬鎖 → 還鎖著
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］鏈 grid.unlock → narrated：text:running apply:done
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］門 7,6：破門 → 還鎖著
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］鏈 grid.unlock → narrated：text:running apply:done
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］門 7,6：撬鎖 → 還鎖著
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］鏈 grid.unlock → narrated：text:running apply:done
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］門 7,6：破門 → 開了
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］眼前的事：戰鬥 win
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］第 2 階段：贏；之後 step=face；委託 active
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］鏈 commission.face → gig_stage：text:running apply:done
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］鏈 commission.branch → gig_stage：text:running apply:done
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］探索：往 5,7 走（applied）
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］鏈 grid.unlock → narrated：text:running apply:done
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］門 7,6：撬鎖 → 開了
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］鏈 defeat.accept → narrated：text:running apply:done
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］眼前的事：戰鬥 lose、接受戰敗
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］第 3 階段：贏；之後 step=（副本結束）；委託 failed
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］委託最後：failed；待領 0 件；錢 {"cred":0,"cash":6231}
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］新報告：fixer.go〔正文422〕、commission.enter、commission.face〔正文207〕、commission.branch〔正文342〕、grid.move、battle.end〔正文366〕〔收17〕、commission.milestone、commission.face〔正文154〕、commission.branch〔正文214〕、grid.move、grid.move、grid.unlock〔正文271〕、grid.unlock〔正文123〕、grid.unlock〔正文172〕、grid.unlock〔正文100〕、grid.move、battle.end〔正文272〕〔收48〕、commission.milestone、character.afterglow、commission.face〔正文81〕、commission.branch〔正文146〕、grid.move、grid.move、grid.unlock〔正文135〕、grid.move、battle.end〔正文221〕〔收27〕、defeat.pending、defeat.accept〔正文287〕、rewind、commission.failed、fixer.payout
- ［委託・出發、每一階段打完（戰鬥結算經 AI）］這一步 AI 呼叫 29 次
- ［委託・收尾（撤退或結算）］委託 failed；待領 0 件
- ［委託・收尾（撤退或結算）］這一步 AI 呼叫 0 次
- ［戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受］等著的戰敗：df_duel_hiiragi
- ［戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受］鏈 event.close → narrated：text:running apply:done
- ［戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受］鏈 defeat.accept → narrated：text:running apply:done
- ［戰鬥輸（投降）→ 戰敗事件（帶玩家的寫法指令）→ 接受］新報告：battle.end〔正文325〕〔收2〕、defeat.pending〔正文274〕、event.open、text.fill、event.close〔正文357〕、defeat.accept〔正文252〕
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
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］flirt 第 2 次：applied；判定 success；scene_gate done {"enter":false,"reason":"目前只是搭訕與試探的開端，安娜還在猶豫、尚未表明意願，而且她帶有妄想標籤、好感度為負，無法確定這段互動已到成人場景的程度，因此不進入。"}；進場景 否
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］直接開場：applied
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］開場（0o）：scene.start，正文 0 字：
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］場景：主角 說「你的手好冰，靠近一點。」、主角 說「我叫露，今天就叫我的名字吧。」、主角 基本接觸 撫摸、主角 基本接觸 撫摸、主角 基本接觸 撫摸、對方（第 1 回合）→ applied、主角 基本接觸 撫摸、停下（applied）
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］收尾：scene.end；正文 527 字；收了 8 則；said="你的手好冰，靠近一點。"
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］收尾正文開頭：天井市場的燈還沒全亮，角落裡只剩幾盞舊燈泡，把兩人的影子拉得很長。露坐在安娜的身上，兩人面對面，距離近得能聽見彼此的呼吸。露的手指先碰到了安娜的衣料，指尖還帶著外面的涼意。  安娜沒有躲。她說了幾句話，語氣很軟，像是在問露願不願意靠近。露回應了她，聲音低低的，帶著一點猶豫，也帶著一點不想再退的決定。  露的左手慢慢貼上
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］新報告：npc.meet〔正文250〕、npc_chat〔正文464〕、form.fill、grid.move、grid.move、npc_seduce〔正文329〕、grid.move、flirt〔正文359〕、grid.move、flirt〔正文335〕、scene.end〔正文527〕〔收8〕
- ［成人場景：調情（scene_gate）→ 接觸（0p）→ 說話（0ae）→ 停下收尾］這一步 AI 呼叫 30 次
- ［存讀檔］存檔 415099 字；有 AI 正文的報告 36 → 36
- ［存讀檔］這一步 AI 呼叫 0 次
