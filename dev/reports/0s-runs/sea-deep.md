# 0s 內海 deep 帳本

自動產生（tests/real-ai；2026-12-10T09:04:13.018Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 39 | 31188 | 46670 | 44499 | 0 | 0 | 0 | 300.6 | 0.0269 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| 清開場的事 | 1 | narrate | 2714 | 0 | 0.0005 |
| 第 1 趟潛入深海 | 2 | narrate | 6326 | 0 | 0.0014 |
| 第 1 趟：深海入口的事 | 1 | narrate | 3532 | 0 | 0.0009 |
| 三選一：跟著海流往下 | 8 | narrate | 24495 | 0 | 0.0055 |
| 海域 sea_8（深度 2，海況 other_diver）：第 2 層 | 13 | narrate | 40358 | 0 | 0.0087 |
| 海域 sea_8（深度 2，海況 other_diver）：第 2 層之後 | 3 | narrate | 9959 | 0 | 0.0024 |
| 第 2 趟潛入深海 | 1 | narrate | 3989 | 0 | 0.0010 |
| 三選一：deep.ferry | 3 | narrate | 9043 | 0 | 0.0018 |
| 拔線 | 1 | narrate | 4433 | 0 | 0.0011 |
| 潛入深海（拔線沒成） | 1 | narrate | 3489 | 0 | 0.0007 |
| 海域 sea_6（深度 1，海況 calm）：第 2 層之後 | 4 | narrate | 11588 | 0 | 0.0023 |
| 繞過：過牆來到渡口 | 1 | narrate | 2431 | 0 | 0.0005 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 清開場的事 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 5846 | end | 727 | 846 | 1141 | 0 | 306 |  |
| 2 | 第 1 趟潛入深海 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 8478 | end | 1187 | 1215 | 1141 | 0 | 619 |  |
| 3 | 第 1 趟潛入深海 | narrate | / | 1 |  | claude-haiku-5-5 | 6580 | end | 446 | 1196 | 1141 | 0 | 322 |  |
| 4 | 第 1 趟：深海入口的事 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 9868 | end | 718 | 1673 | 1141 | 0 | 369 |  |
| 5 | 三選一：跟著海流往下 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 7596 | end | 884 | 1134 | 1141 | 0 | 459 |  |
| 6 | 三選一：跟著海流往下 | narrate | / | 1 |  | claude-haiku-5-5 | 5548 | end | 346 | 986 | 1141 | 0 | 255 |  |
| 7 | 三選一：跟著海流往下 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 8810 | end | 678 | 1494 | 1141 | 0 | 374 |  |
| 8 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層 | narrate | / | 1 |  | claude-haiku-5-5 | 10739 | end | 746 | 1346 | 1141 | 0 | 199 |  |
| 9 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層 | narrate | / | 1 |  | claude-haiku-5-5 | 9486 | end | 566 | 1101 | 1141 | 0 | 165 |  |
| 10 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層 | narrate | / | 1 |  | claude-haiku-5-5 | 9226 | end | 538 | 835 | 1141 | 0 | 154 |  |
| 11 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層 | narrate | / | 1 |  | claude-haiku-5-5 | 6970 | end | 648 | 1262 | 1141 | 0 | 154 |  |
| 12 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層 | narrate | / | 1 |  | claude-haiku-5-5 | 7191 | end | 602 | 1191 | 1141 | 0 | 155 |  |
| 13 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層 | narrate | / | 1 |  | claude-haiku-5-5 | 5873 | end | 478 | 972 | 1141 | 0 | 170 |  |
| 14 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層 | narrate | / | 1 |  | claude-haiku-5-5 | 6211 | end | 726 | 1088 | 1141 | 0 | 156 |  |
| 15 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層 | narrate | / | 1 |  | claude-haiku-5-5 | 5738 | end | 460 | 829 | 1141 | 0 | 108 |  |
| 16 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層 | narrate | / | 1 |  | claude-haiku-5-5 | 5650 | end | 594 | 991 | 1141 | 0 | 127 |  |
| 17 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層 | narrate | / | 1 |  | claude-haiku-5-5 | 7855 | end | 654 | 1367 | 1141 | 0 | 188 |  |
| 18 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層 | narrate | / | 1 |  | claude-haiku-5-5 | 6976 | end | 524 | 1021 | 1141 | 0 | 96 |  |
| 19 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層 | narrate | c6/text | 1 |  | claude-haiku-5-5 | 12578 | end | 3426 | 1686 | 1141 | 0 | 684 |  |
| 20 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層 | narrate | / | 1 |  | claude-haiku-5-5 | 7732 | end | 446 | 1428 | 1141 | 0 | 297 |  |
| 21 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層之後 | narrate | c7/text | 1 |  | claude-haiku-5-5 | 8052 | end | 790 | 1210 | 1141 | 0 | 427 |  |
| 22 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層之後 | narrate | c8/text | 1 |  | claude-haiku-5-5 | 7789 | end | 738 | 1395 | 1141 | 0 | 347 |  |
| 23 | 海域 sea_8（深度 2，海況 other_diver）：第 2 層之後 | narrate | c9/text | 1 |  | claude-haiku-5-5 | 10229 | end | 712 | 1691 | 1141 | 0 | 460 |  |
| 24 | 第 2 趟潛入深海 | narrate | c10/text | 1 |  | claude-haiku-5-5 | 9510 | end | 1189 | 1659 | 1141 | 0 | 377 |  |
| 25 | 三選一：跟著海流往下 | narrate | c11/text | 1 |  | claude-haiku-5-5 | 7264 | end | 760 | 1019 | 1141 | 0 | 506 |  |
| 26 | 三選一：跟著海流往下 | narrate | c12/text | 1 |  | claude-haiku-5-5 | 7995 | end | 924 | 1172 | 1141 | 0 | 625 |  |
| 27 | 三選一：跟著海流往下 | narrate | c13/text | 1 |  | claude-haiku-5-5 | 8366 | end | 972 | 1459 | 1141 | 0 | 344 |  |
| 28 | 三選一：跟著海流往下 | narrate | / | 1 |  | claude-haiku-5-5 | 7133 | end | 352 | 1213 | 1141 | 0 | 241 |  |
| 29 | 三選一：跟著海流往下 | narrate | c14/text | 1 |  | claude-haiku-5-5 | 8140 | end | 661 | 1313 | 1141 | 0 | 317 |  |
| 30 | 三選一：deep.ferry | narrate | c15/text | 1 |  | claude-haiku-5-5 | 8247 | end | 814 | 1374 | 1141 | 0 | 332 |  |
| 31 | 三選一：deep.ferry | narrate | / | 1 |  | claude-haiku-5-5 | 3262 | end | 460 | 438 | 1141 | 0 | 235 |  |
| 32 | 三選一：deep.ferry | narrate | c16/text | 1 |  | claude-haiku-5-5 | 8630 | end | 1217 | 1317 | 1141 | 0 | 521 |  |
| 33 | 拔線 | narrate | c17/text | 1 |  | claude-haiku-5-5 | 11053 | end | 1439 | 1853 | 1141 | 0 | 489 |  |
| 34 | 潛入深海（拔線沒成） | narrate | c18/text | 1 |  | claude-haiku-5-5 | 7737 | end | 1193 | 1155 | 1141 | 0 | 419 |  |
| 35 | 海域 sea_6（深度 1，海況 calm）：第 2 層之後 | narrate | c19/text | 1 |  | claude-haiku-5-5 | 6928 | end | 784 | 946 | 1141 | 0 | 411 |  |
| 36 | 海域 sea_6（深度 1，海況 calm）：第 2 層之後 | narrate | c20/text | 1 |  | claude-haiku-5-5 | 6223 | end | 911 | 901 | 1141 | 0 | 420 |  |
| 37 | 海域 sea_6（深度 1，海況 calm）：第 2 層之後 | narrate | c21/text | 1 |  | claude-haiku-5-5 | 5976 | end | 455 | 979 | 1141 | 0 | 195 |  |
| 38 | 海域 sea_6（深度 1，海況 calm）：第 2 層之後 | narrate | c22/text | 1 |  | claude-haiku-5-5 | 7473 | end | 953 | 1095 | 1141 | 0 | 516 |  |
| 39 | 繞過：過牆來到渡口 | narrate | / | 1 |  | claude-haiku-5-5 | 5665 | end | 470 | 820 | 1141 | 0 | 397 |  |

## 觀察

- 三選一沒有「去群落」：正式包沒有任何 net_site 帶 colony.axis（只有渡口 ns_wall_ferry），deep 的 colonySite（trip.ts:134）查不到任何一軸
- ［海域 sea_8（深度 2，海況 other_diver）：第 2 層］被擋下或出錯：路上的戰鬥沒有贏（lose）
- 第 1 趟第 2 個海域沒走到三選一（pending=-）
- 任務 rg_mommy 的點「門後的燈」要在現實，但還在渡口：先離開渡口
- ［繞過：過牆來到渡口］被擋下或出錯：眼前有一件事要先回應：選一個選項，或寫下你要做的別的事。
