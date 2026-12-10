# 0s 內海 deep 帳本

自動產生（tests/real-ai；2026-12-10T02:53:24.917Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 54 | 38851 | 47372 | 35175 | 0 | 0 | 0 | 321.1 | 0.0279 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| 清開場的事 | 1 | narrate | 2289 | 0 | 0.0005 |
| 第 1 趟潛入深海 | 1 | narrate | 2129 | 0 | 0.0005 |
| 三選一：跟著海流往下 | 6 | narrate | 12908 | 0 | 0.0028 |
| 海域 sea_6（深度 2，海況 calm）：第 1 層 | 1 | narrate | 2336 | 0 | 0.0007 |
| 海域 sea_6（深度 2，海況 calm）：第 1 層之後 | 1 | narrate | 2173 | 0 | 0.0006 |
| 海域 sea_3（深度 3，海況 dream_rain）：第 1 層 | 1 | narrate | 1631 | 0 | 0.0004 |
| 海域 sea_3（深度 3，海況 dream_rain）：第 1 層之後 | 1 | narrate | 2226 | 0 | 0.0006 |
| 海域 sea_8（深度 4，海況 neap）：第 1 層 | 19 | narrate | 46097 | 0 | 0.0113 |
| 海域 sea_8（深度 4，海況 neap）：第 1 層之後 | 10 | narrate、scene_gate、sex_record、sink、tendency、relate | 18510 | 0 | 0.0033 |
| 繞過：過牆來到渡口 | 1 | narrate | 2211 | 0 | 0.0006 |
| 第 2 趟：渡口入口的事 | 1 | narrate | 1813 | 0 | 0.0004 |
| 第 2 趟潛入深海 | 1 | narrate | 2071 | 0 | 0.0005 |
| 海域 sea_7（深度 4，海況 passing_ai）：第 1 層 | 1 | narrate | 1952 | 0 | 0.0005 |
| 海域 sea_7（深度 4，海況 passing_ai）：第 1 層之後 | 1 | narrate | 1822 | 0 | 0.0004 |
| 三選一：deep.ferry | 1 | narrate | 1659 | 0 | 0.0002 |
| 第 3 趟潛入深海 | 1 | narrate | 2124 | 0 | 0.0005 |
| 海域 sea_2（深度 1，海況 other_diver）：第 1 層 | 3 | narrate | 10733 | 0 | 0.0025 |
| 海域 sea_2（深度 1，海況 other_diver）：第 1 層之後 | 3 | narrate | 6714 | 0 | 0.0017 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 清開場的事 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 6358 | end | 727 | 917 | 645 | 0 | 352 |  |
| 2 | 第 1 趟潛入深海 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 6112 | end | 617 | 867 | 645 | 0 | 300 |  |
| 3 | 三選一：跟著海流往下 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 6190 | end | 598 | 788 | 645 | 0 | 234 |  |
| 4 | 海域 sea_6（深度 2，海況 calm）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 6976 | end | 446 | 1245 | 645 | 0 | 241 |  |
| 5 | 海域 sea_6（深度 2，海況 calm）：第 1 層之後 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 7618 | end | 536 | 992 | 645 | 0 | 256 |  |
| 6 | 三選一：跟著海流往下 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 5268 | end | 876 | 730 | 645 | 0 | 353 |  |
| 7 | 海域 sea_3（深度 3，海況 dream_rain）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 4639 | end | 346 | 640 | 645 | 0 | 290 |  |
| 8 | 海域 sea_3（深度 3，海況 dream_rain）：第 1 層之後 | narrate | c6/text | 1 |  | claude-haiku-5-5 | 6325 | end | 590 | 991 | 645 | 0 | 294 |  |
| 9 | 三選一：跟著海流往下 | narrate | c7/text | 1 |  | claude-haiku-5-5 | 6735 | end | 702 | 906 | 645 | 0 | 423 |  |
| 10 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 10672 | end | 832 | 1280 | 645 | 0 | 202 |  |
| 11 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 9717 | end | 540 | 1053 | 645 | 0 | 148 |  |
| 12 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 9307 | end | 568 | 1056 | 645 | 0 | 150 |  |
| 13 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 8183 | end | 660 | 1461 | 645 | 0 | 190 |  |
| 14 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 2334 | end | 626 | 244 | 645 | 0 | 216 |  |
| 15 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 6537 | end | 476 | 1070 | 645 | 0 | 138 |  |
| 16 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 7276 | end | 762 | 1201 | 645 | 0 | 166 |  |
| 17 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 8393 | end | 718 | 1310 | 645 | 0 | 162 |  |
| 18 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 6809 | end | 618 | 1151 | 645 | 0 | 144 |  |
| 19 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 5907 | end | 684 | 1032 | 645 | 0 | 131 |  |
| 20 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 5293 | end | 516 | 896 | 645 | 0 | 118 |  |
| 21 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 6739 | end | 666 | 1122 | 645 | 0 | 154 |  |
| 22 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 1254 | end | 480 | 121 | 645 | 0 | 113 |  |
| 23 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 5926 | end | 682 | 900 | 645 | 0 | 157 |  |
| 24 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 8059 | end | 624 | 1312 | 645 | 0 | 172 |  |
| 25 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 7218 | end | 648 | 1237 | 645 | 0 | 164 |  |
| 26 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 5553 | end | 480 | 821 | 645 | 0 | 108 |  |
| 27 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | c8/text | 1 |  | claude-haiku-5-5 | 7624 | end | 3424 | 986 | 645 | 0 | 503 |  |
| 28 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 6748 | end | 364 | 1221 | 645 | 0 | 329 |  |
| 29 | 海域 sea_8（深度 4，海況 neap）：第 1 層之後 | narrate | c9/text | 1 |  | claude-haiku-5-5 | 6429 | end | 597 | 973 | 645 | 0 | 279 |  |
| 30 | 海域 sea_8（深度 4，海況 neap）：第 1 層之後 | scene_gate | c10/gate | 1 | 是 | claude-haiku-5-5 | 3787 | end | 698 | 554 | 979 | 0 | 146 |  |
| 31 | 海域 sea_8（深度 4，海況 neap）：第 1 層之後 | narrate | c10/text | 1 | 是 | claude-haiku-5-5 | 7397 | end | 580 | 1016 | 645 | 0 | 522 |  |
| 32 | 海域 sea_8（深度 4，海況 neap）：第 1 層之後 | sex_record | c11/sex | 1 | 是 | claude-haiku-5-5 | 922 | end | 664 | 80 | 737 | 0 | 91 |  |
| 33 | 海域 sea_8（深度 4，海況 neap）：第 1 層之後 | sink | c11/sink | 1 | 是 | claude-haiku-5-5 | 3460 | end | 630 | 420 | 601 | 0 | 131 |  |
| 34 | 海域 sea_8（深度 4，海況 neap）：第 1 層之後 | tendency | c11/tend | 1 | 是 | claude-haiku-5-5 | 695 | end | 468 | 10 | 527 | 0 | 11 |  |
| 35 | 海域 sea_8（深度 4，海況 neap）：第 1 層之後 | relate | c11/relate | 1 | 是 | claude-haiku-5-5 | 2066 | end | 459 | 156 | 634 | 0 | 39 |  |
| 36 | 海域 sea_8（深度 4，海況 neap）：第 1 層之後 | sex_record | c11/sex | 2 | 是 | claude-haiku-5-5 | 809 | end | 702 | 84 | 737 | 0 | 100 |  |
| 37 | 海域 sea_8（深度 4，海況 neap）：第 1 層之後 | narrate | c11/text | 1 | 是 | claude-haiku-5-5 | 6644 | end | 1136 | 1034 | 645 | 0 | 339 |  |
| 38 | 海域 sea_8（深度 4，海況 neap）：第 1 層之後 | narrate | c12/text | 1 |  | claude-haiku-5-5 | 6393 | end | 536 | 918 | 645 | 0 | 411 |  |
| 39 | 繞過：過牆來到渡口 | narrate | / | 1 |  | claude-haiku-5-5 | 6450 | end | 456 | 1110 | 645 | 0 | 291 |  |
| 40 | 第 2 趟：渡口入口的事 | narrate | c13/text | 1 |  | claude-haiku-5-5 | 4043 | end | 566 | 602 | 645 | 0 | 113 |  |
| 41 | 第 2 趟潛入深海 | narrate | c14/text | 1 |  | claude-haiku-5-5 | 6047 | end | 603 | 823 | 645 | 0 | 336 |  |
| 42 | 三選一：跟著海流往下 | narrate | c15/text | 1 |  | claude-haiku-5-5 | 5214 | end | 628 | 741 | 645 | 0 | 285 |  |
| 43 | 三選一：跟著海流往下 | narrate | c16/text | 1 |  | claude-haiku-5-5 | 6840 | end | 798 | 985 | 645 | 0 | 445 |  |
| 44 | 三選一：跟著海流往下 | narrate | c17/text | 1 |  | claude-haiku-5-5 | 4302 | end | 840 | 446 | 645 | 0 | 379 |  |
| 45 | 海域 sea_7（深度 4，海況 passing_ai）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 5704 | end | 352 | 955 | 645 | 0 | 270 |  |
| 46 | 海域 sea_7（深度 4，海況 passing_ai）：第 1 層之後 | narrate | c18/text | 1 |  | claude-haiku-5-5 | 4728 | end | 479 | 698 | 645 | 0 | 177 |  |
| 47 | 三選一：deep.ferry | narrate | c19/text | 1 |  | claude-haiku-5-5 | 3123 | end | 666 | 348 | 645 | 0 | 291 |  |
| 48 | 第 3 趟潛入深海 | narrate | c20/text | 1 |  | claude-haiku-5-5 | 6408 | end | 605 | 874 | 645 | 0 | 347 |  |
| 49 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 9190 | end | 1442 | 1523 | 645 | 0 | 245 |  |
| 50 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層 | narrate | c21/text | 1 |  | claude-haiku-5-5 | 8632 | end | 2980 | 1238 | 645 | 0 | 538 |  |
| 51 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 6186 | end | 446 | 1169 | 645 | 0 | 281 |  |
| 52 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層之後 | narrate | c22/text | 1 |  | claude-haiku-5-5 | 7330 | end | 614 | 1191 | 645 | 0 | 248 |  |
| 53 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層之後 | narrate | c23/text | 1 |  | claude-haiku-5-5 | 5325 | end | 568 | 749 | 645 | 0 | 174 |  |
| 54 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層之後 | narrate | c24/text | 1 |  | claude-haiku-5-5 | 7244 | end | 532 | 1125 | 645 | 0 | 342 |  |

## 觀察

- 三選一沒有「去群落」：正式包沒有任何 net_site 帶 colony.axis（只有渡口 ns_wall_ferry），deep 的 colonySite（trip.ts:134）查不到任何一軸
- ［海域 sea_8（深度 4，海況 neap）：第 1 層］被擋下或出錯：路上的戰鬥沒有贏（lose）
- 第 1 趟第 4 個海域沒走到三選一（pending=-）
- ［海域 sea_2（深度 1，海況 other_diver）：第 1 層］被擋下或出錯：這一層的戰鬥沒有贏（lose）
- 第 3 趟第 1 個海域沒走到三選一（pending=-）
