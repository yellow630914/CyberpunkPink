# 0s 內海 deep 帳本

自動產生（tests/real-ai；2026-12-10T12:54:24.920Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 36 | 52380 | 60331 | 284252 | 18764 | 0 | 0 | 376.9 | 0.0406 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| 清開場的事 | 1 | narrate | 15949 | 0 | 0.0017 |
| 第 1 趟潛入深海 | 2 | narrate | 25074 | 0 | 0.0027 |
| 第 1 趟：深海入口的事 | 1 | narrate | 12605 | 0 | 0.0008 |
| 三選一：跟著海流往下 | 3 | narrate | 34118 | 0 | 0.0031 |
| 海域 sea_8（深度 2，海況 other_diver）：第 2 層 | 13 | narrate | 137955 | 0 | 0.0124 |
| 海域 sea_8（深度 2，海況 other_diver）：第 2 層之後 | 4 | relate、narrate | 44013 | 0 | 0.0046 |
| 第 2 趟潛入深海 | 1 | narrate | 14284 | 0 | 0.0014 |
| 海域 sea_4（深度 1，海況 other_diver）：第 1 層 | 7 | narrate | 88311 | 0 | 0.0095 |
| 海域 sea_4（深度 1，海況 other_diver）：第 1 層之後 | 4 | relate、narrate | 43418 | 0 | 0.0043 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 清開場的事 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 18284 | end | 903 | 3043 | 12003 | 0 | 568 |  |
| 2 | 第 1 趟潛入深海 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 14610 | end | 1720 | 2727 | 10348 | 0 | 710 |  |
| 3 | 第 1 趟潛入深海 | narrate | / | 1 |  | claude-haiku-5-5 | 10284 | end | 1184 | 1666 | 7429 | 0 | 335 |  |
| 4 | 第 1 趟：深海入口的事 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 7301 | end | 1156 | 1101 | 10348 | 0 | 472 |  |
| 5 | 三選一：跟著海流往下 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 10739 | end | 1434 | 1585 | 5988 | 3862 | 677 |  |
| 6 | 三選一：跟著海流往下 | narrate | / | 1 |  | claude-haiku-5-5 | 3619 | end | 1101 | 394 | 7429 | 0 | 339 |  |
| 7 | 三選一：跟著海流往下 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 9282 | end | 1133 | 1641 | 7429 | 2122 | 385 |  |
| 8 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層 | narrate | / | 1 |  | claude-haiku-5-5 | 10980 | end | 1482 | 991 | 7429 | 0 | 218 |  |
| 9 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層 | narrate | / | 1 |  | claude-haiku-5-5 | 13779 | end | 1289 | 1448 | 7429 | 0 | 224 |  |
| 10 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層 | narrate | / | 1 |  | claude-haiku-5-5 | 11062 | end | 1215 | 1103 | 7429 | 0 | 159 |  |
| 11 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層 | narrate | / | 1 |  | claude-haiku-5-5 | 8568 | end | 1368 | 1551 | 7429 | 0 | 314 |  |
| 12 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層 | narrate | / | 1 |  | claude-haiku-5-5 | 8698 | end | 1303 | 1412 | 7429 | 0 | 197 |  |
| 13 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層 | narrate | / | 1 |  | claude-haiku-5-5 | 5601 | end | 1171 | 962 | 7429 | 0 | 134 |  |
| 14 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層 | narrate | / | 1 |  | claude-haiku-5-5 | 11570 | end | 1451 | 2033 | 7429 | 0 | 224 |  |
| 15 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層 | narrate | / | 1 |  | claude-haiku-5-5 | 6135 | end | 1137 | 1094 | 7429 | 0 | 195 |  |
| 16 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層 | narrate | / | 1 |  | claude-haiku-5-5 | 6838 | end | 1268 | 1193 | 7429 | 0 | 194 |  |
| 17 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層 | narrate | / | 1 |  | claude-haiku-5-5 | 7172 | end | 1372 | 1342 | 7429 | 0 | 194 |  |
| 18 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層 | narrate | / | 1 |  | claude-haiku-5-5 | 6655 | end | 1181 | 1002 | 7429 | 0 | 138 |  |
| 19 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層 | narrate | c6/text | 1 |  | claude-haiku-5-5 | 13668 | end | 4136 | 2393 | 9551 | 0 | 576 |  |
| 20 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層 | narrate | / | 1 |  | claude-haiku-5-5 | 11943 | end | 1297 | 2130 | 7429 | 932 | 377 |  |
| 21 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層之後 | relate | c7/relate | 1 |  | claude-haiku-5-5 | 662 | end | 606 | 9 | 0 | 2777 | 12 |  |
| 22 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層之後 | narrate | c7/text | 1 |  | claude-haiku-5-5 | 14583 | end | 1494 | 2738 | 7429 | 3058 | 488 |  |
| 23 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層之後 | narrate | c8/text | 1 |  | claude-haiku-5-5 | 7514 | end | 1175 | 1045 | 10348 | 0 | 465 |  |
| 24 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層之後 | narrate | c9/text | 1 |  | claude-haiku-5-5 | 15263 | end | 1188 | 2595 | 9551 | 0 | 530 |  |
| 25 | 第 2 趟潛入深海 | narrate | c10/text | 1 |  | claude-haiku-5-5 | 12685 | end | 1769 | 2167 | 10348 | 0 | 516 |  |
| 26 | 海域 sea_4（深度 1，海況 other_diver）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 13293 | end | 1637 | 1840 | 8361 | 0 | 284 |  |
| 27 | 海域 sea_4（深度 1，海況 other_diver）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 11653 | end | 1599 | 1717 | 8361 | 0 | 252 |  |
| 28 | 海域 sea_4（深度 1，海況 other_diver）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 13454 | end | 1630 | 2136 | 8361 | 0 | 408 |  |
| 29 | 海域 sea_4（深度 1，海況 other_diver）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 8962 | end | 1352 | 1667 | 8361 | 0 | 268 |  |
| 30 | 海域 sea_4（深度 1，海況 other_diver）：第 1 層 | narrate | c11/text | 1 |  | claude-haiku-5-5 | 21775 | end | 4310 | 3781 | 7429 | 2721 | 770 |  |
| 31 | 海域 sea_4（深度 1，海況 other_diver）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 12485 | end | 1231 | 2193 | 8361 | 0 | 362 |  |
| 32 | 海域 sea_4（深度 1，海況 other_diver）：第 1 層 | narrate | / | 2 |  | claude-haiku-5-5 | 7430 | end | 1662 | 1240 | 8361 | 0 | 191 |  |
| 33 | 海域 sea_4（深度 1，海況 other_diver）：第 1 層之後 | relate | c12/relate | 1 |  | claude-haiku-5-5 | 2227 | end | 598 | 145 | 2777 | 0 | 12 |  |
| 34 | 海域 sea_4（深度 1，海況 other_diver）：第 1 層之後 | narrate | c12/text | 1 |  | claude-haiku-5-5 | 12665 | end | 1449 | 2187 | 7429 | 3292 | 483 |  |
| 35 | 海域 sea_4（深度 1，海況 other_diver）：第 1 層之後 | narrate | c13/text | 1 |  | claude-haiku-5-5 | 10423 | end | 1189 | 1851 | 9551 | 0 | 448 |  |
| 36 | 海域 sea_4（深度 1，海況 other_diver）：第 1 層之後 | narrate | c14/text | 1 |  | claude-haiku-5-5 | 14992 | end | 1190 | 2209 | 9551 | 0 | 645 |  |

## 觀察

- 三選一沒有「去群落」：正式包沒有任何 net_site 帶 colony.axis（只有渡口 ns_wall_ferry），deep 的 colonySite（trip.ts:134）查不到任何一軸
- ［海域 sea_8（深度 2，海況 other_diver）：第 2 層］被擋下或出錯：路上的戰鬥沒有贏（lose）
- 第 1 趟第 2 個海域沒走到三選一（pending=-）
- ［海域 sea_4（深度 1，海況 other_diver）：第 1 層］被擋下或出錯：路上的戰鬥沒有贏（lose）
- 第 2 趟第 1 個海域沒走到三選一（pending=-）
