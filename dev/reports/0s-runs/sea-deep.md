# 0s 內海 deep 帳本

自動產生（tests/real-ai；2026-12-10T03:59:55.350Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 74 | 53208 | 63295 | 53207 | 979 | 0 | 0 | 434.5 | 0.0376 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| 清開場的事 | 1 | narrate | 2546 | 0 | 0.0006 |
| 第 1 趟潛入深海 | 1 | narrate | 2407 | 0 | 0.0006 |
| 三選一：跟著海流往下 | 6 | narrate | 12020 | 0 | 0.0021 |
| 海域 sea_6（深度 2，海況 calm）：第 1 層 | 1 | narrate | 2145 | 0 | 0.0005 |
| 海域 sea_6（深度 2，海況 calm）：第 1 層之後 | 1 | narrate | 1824 | 0 | 0.0003 |
| 海域 sea_3（深度 3，海況 dream_rain）：第 1 層 | 1 | narrate | 2327 | 0 | 0.0007 |
| 海域 sea_3（深度 3，海況 dream_rain）：第 1 層之後 | 1 | narrate | 2020 | 0 | 0.0004 |
| 海域 sea_8（深度 4，海況 neap）：第 1 層 | 19 | narrate | 45786 | 0 | 0.0103 |
| 海域 sea_8（深度 4，海況 neap）：第 1 層之後 | 10 | narrate、scene_gate、sex_record、sink、tendency、relate | 20530 | 0 | 0.0043 |
| 第 2 趟潛入深海 | 1 | narrate | 2200 | 0 | 0.0005 |
| 海域 sea_5（深度 2，海況 calm）：第 1 層 | 1 | narrate | 2461 | 0 | 0.0007 |
| 海域 sea_5（深度 2，海況 calm）：第 1 層之後 | 1 | narrate | 2030 | 0 | 0.0005 |
| 海域 sea_7（深度 4，海況 passing_ai）：第 1 層 | 1 | narrate | 2145 | 0 | 0.0006 |
| 海域 sea_7（深度 4，海況 passing_ai）：第 1 層之後 | 1 | narrate | 1871 | 0 | 0.0004 |
| 三選一：deep.ferry | 1 | narrate | 1779 | 0 | 0.0003 |
| 第 3 趟潛入深海 | 1 | narrate | 2263 | 0 | 0.0005 |
| 海域 sea_2（深度 1，海況 other_diver）：第 1 層 | 16 | narrate | 45651 | 0 | 0.0114 |
| 海域 sea_2（深度 1，海況 other_diver）：第 1 層之後 | 10 | narrate、scene_gate、sex_record、sink、tendency、relate | 18684 | 0 | 0.0031 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 清開場的事 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 7460 | end | 727 | 1081 | 738 | 0 | 467 |  |
| 2 | 第 1 趟潛入深海 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 7452 | end | 617 | 1052 | 738 | 0 | 396 |  |
| 3 | 三選一：跟著海流往下 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 3168 | end | 598 | 335 | 738 | 0 | 284 |  |
| 4 | 海域 sea_6（深度 2，海況 calm）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 5968 | end | 446 | 961 | 738 | 0 | 253 |  |
| 5 | 海域 sea_6（深度 2，海況 calm）：第 1 層之後 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 4266 | end | 536 | 550 | 738 | 0 | 213 |  |
| 6 | 三選一：跟著海流往下 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 5926 | end | 876 | 700 | 738 | 0 | 585 |  |
| 7 | 海域 sea_3（深度 3，海況 dream_rain）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 7061 | end | 346 | 1243 | 738 | 0 | 403 |  |
| 8 | 海域 sea_3（深度 3，海況 dream_rain）：第 1 層之後 | narrate | c6/text | 1 |  | claude-haiku-5-5 | 4736 | end | 590 | 692 | 738 | 0 | 250 |  |
| 9 | 三選一：跟著海流往下 | narrate | c7/text | 1 |  | claude-haiku-5-5 | 4205 | end | 702 | 413 | 738 | 0 | 368 |  |
| 10 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 10805 | end | 832 | 1271 | 738 | 0 | 137 |  |
| 11 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 10616 | end | 540 | 1254 | 738 | 0 | 163 |  |
| 12 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 10646 | end | 568 | 1219 | 738 | 0 | 158 |  |
| 13 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 6947 | end | 660 | 1258 | 738 | 0 | 191 |  |
| 14 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 7525 | end | 626 | 1079 | 738 | 0 | 169 |  |
| 15 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 5682 | end | 476 | 796 | 738 | 0 | 101 |  |
| 16 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 7438 | end | 762 | 1284 | 738 | 0 | 186 |  |
| 17 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 6440 | end | 718 | 1080 | 738 | 0 | 148 |  |
| 18 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 7067 | end | 618 | 1164 | 738 | 0 | 132 |  |
| 19 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 1489 | end | 684 | 127 | 738 | 0 | 122 |  |
| 20 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 7293 | end | 516 | 1229 | 738 | 0 | 118 |  |
| 21 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 7570 | end | 666 | 1157 | 738 | 0 | 176 |  |
| 22 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 1756 | end | 480 | 167 | 738 | 0 | 143 |  |
| 23 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 2022 | end | 682 | 225 | 738 | 0 | 198 |  |
| 24 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 1674 | end | 624 | 176 | 738 | 0 | 163 |  |
| 25 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 6144 | end | 648 | 989 | 738 | 0 | 106 |  |
| 26 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 1487 | end | 480 | 145 | 738 | 0 | 128 |  |
| 27 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | c8/text | 1 |  | claude-haiku-5-5 | 9329 | end | 3424 | 1367 | 738 | 0 | 467 |  |
| 28 | 海域 sea_8（深度 4，海況 neap）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 7623 | end | 364 | 1409 | 738 | 0 | 377 |  |
| 29 | 海域 sea_8（深度 4，海況 neap）：第 1 層之後 | narrate | c9/text | 1 |  | claude-haiku-5-5 | 7196 | end | 597 | 1073 | 738 | 0 | 339 |  |
| 30 | 海域 sea_8（深度 4，海況 neap）：第 1 層之後 | scene_gate | c10/gate | 1 | 是 | claude-haiku-5-5 | 3329 | end | 698 | 457 | 0 | 979 | 140 |  |
| 31 | 海域 sea_8（深度 4，海況 neap）：第 1 層之後 | narrate | c10/text | 1 | 是 | claude-haiku-5-5 | 6217 | end | 580 | 925 | 738 | 0 | 360 |  |
| 32 | 海域 sea_8（深度 4，海況 neap）：第 1 層之後 | sex_record | c11/sex | 1 | 是 | claude-haiku-5-5 | 1111 | end | 664 | 78 | 737 | 0 | 93 |  |
| 33 | 海域 sea_8（深度 4，海況 neap）：第 1 層之後 | sink | c11/sink | 1 | 是 | claude-haiku-5-5 | 3708 | end | 630 | 499 | 601 | 0 | 96 |  |
| 34 | 海域 sea_8（深度 4，海況 neap）：第 1 層之後 | tendency | c11/tend | 1 | 是 | claude-haiku-5-5 | 1104 | end | 468 | 10 | 527 | 0 | 11 |  |
| 35 | 海域 sea_8（深度 4，海況 neap）：第 1 層之後 | relate | c11/relate | 1 | 是 | claude-haiku-5-5 | 2453 | end | 459 | 139 | 634 | 0 | 39 |  |
| 36 | 海域 sea_8（深度 4，海況 neap）：第 1 層之後 | sex_record | c11/sex | 2 | 是 | claude-haiku-5-5 | 1306 | end | 702 | 89 | 737 | 0 | 104 |  |
| 37 | 海域 sea_8（深度 4，海況 neap）：第 1 層之後 | narrate | c11/text | 1 | 是 | claude-haiku-5-5 | 10337 | end | 1200 | 1869 | 738 | 0 | 466 |  |
| 38 | 海域 sea_8（深度 4，海況 neap）：第 1 層之後 | narrate | c12/text | 1 |  | claude-haiku-5-5 | 9633 | end | 536 | 1690 | 738 | 0 | 463 |  |
| 39 | 第 2 趟潛入深海 | narrate | c13/text | 1 |  | claude-haiku-5-5 | 5834 | end | 603 | 859 | 738 | 0 | 236 |  |
| 40 | 三選一：跟著海流往下 | narrate | c14/text | 1 |  | claude-haiku-5-5 | 3684 | end | 628 | 399 | 738 | 0 | 319 |  |
| 41 | 海域 sea_5（深度 2，海況 calm）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 7102 | end | 468 | 1255 | 738 | 0 | 340 |  |
| 42 | 海域 sea_5（深度 2，海況 calm）：第 1 層之後 | narrate | c15/text | 1 |  | claude-haiku-5-5 | 5594 | end | 486 | 806 | 738 | 0 | 305 |  |
| 43 | 三選一：跟著海流往下 | narrate | c16/text | 1 |  | claude-haiku-5-5 | 5449 | end | 798 | 792 | 738 | 0 | 328 |  |
| 44 | 三選一：跟著海流往下 | narrate | c17/text | 1 |  | claude-haiku-5-5 | 4377 | end | 840 | 511 | 738 | 0 | 446 |  |
| 45 | 海域 sea_7（深度 4，海況 passing_ai）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 6399 | end | 352 | 1055 | 738 | 0 | 313 |  |
| 46 | 海域 sea_7（深度 4，海況 passing_ai）：第 1 層之後 | narrate | c18/text | 1 |  | claude-haiku-5-5 | 4635 | end | 479 | 654 | 738 | 0 | 114 |  |
| 47 | 三選一：deep.ferry | narrate | c19/text | 1 |  | claude-haiku-5-5 | 3443 | end | 666 | 375 | 738 | 0 | 313 |  |
| 48 | 第 3 趟潛入深海 | narrate | c20/text | 1 |  | claude-haiku-5-5 | 5675 | end | 605 | 920 | 738 | 0 | 317 |  |
| 49 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 10555 | end | 730 | 1131 | 738 | 0 | 156 |  |
| 50 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 8843 | end | 586 | 806 | 738 | 0 | 171 |  |
| 51 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 11438 | end | 554 | 1425 | 738 | 0 | 131 |  |
| 52 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 6366 | end | 660 | 1078 | 738 | 0 | 142 |  |
| 53 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 8219 | end | 662 | 1345 | 738 | 0 | 179 |  |
| 54 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 8383 | end | 522 | 1518 | 738 | 0 | 149 |  |
| 55 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 6912 | end | 704 | 1164 | 738 | 0 | 198 |  |
| 56 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 6052 | end | 484 | 1075 | 738 | 0 | 105 |  |
| 57 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 6273 | end | 766 | 951 | 738 | 0 | 147 |  |
| 58 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 6714 | end | 616 | 1045 | 738 | 0 | 128 |  |
| 59 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 5480 | end | 544 | 785 | 738 | 0 | 110 |  |
| 60 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層 | narrate | c21/text | 1 |  | claude-haiku-5-5 | 9281 | end | 3488 | 1348 | 738 | 0 | 602 |  |
| 61 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 10067 | end | 808 | 1735 | 738 | 0 | 182 |  |
| 62 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 8266 | end | 494 | 1102 | 738 | 0 | 114 |  |
| 63 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層 | narrate | c22/text | 1 |  | claude-haiku-5-5 | 11969 | end | 2130 | 1960 | 738 | 0 | 510 |  |
| 64 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層 | narrate | / | 1 |  | claude-haiku-5-5 | 6938 | end | 364 | 1263 | 738 | 0 | 365 |  |
| 65 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層之後 | narrate | c23/text | 1 |  | claude-haiku-5-5 | 6687 | end | 614 | 990 | 738 | 0 | 292 |  |
| 66 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層之後 | scene_gate | c24/gate | 1 | 是 | claude-haiku-5-5 | 996 | end | 708 | 100 | 979 | 0 | 132 |  |
| 67 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層之後 | narrate | c24/text | 1 | 是 | claude-haiku-5-5 | 6323 | end | 596 | 884 | 738 | 0 | 345 |  |
| 68 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層之後 | sex_record | c25/sex | 1 | 是 | claude-haiku-5-5 | 1363 | end | 694 | 89 | 737 | 0 | 99 |  |
| 69 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層之後 | sink | c25/sink | 1 | 是 | claude-haiku-5-5 | 3303 | end | 684 | 529 | 601 | 0 | 120 |  |
| 70 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層之後 | tendency | c25/tend | 1 | 是 | claude-haiku-5-5 | 668 | end | 516 | 10 | 527 | 0 | 11 |  |
| 71 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層之後 | relate | c25/relate | 1 | 是 | claude-haiku-5-5 | 652 | end | 479 | 28 | 634 | 0 | 41 |  |
| 72 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層之後 | sex_record | c25/sex | 2 | 是 | claude-haiku-5-5 | 1145 | end | 732 | 103 | 737 | 0 | 115 |  |
| 73 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層之後 | narrate | c25/text | 1 | 是 | claude-haiku-5-5 | 6774 | end | 1276 | 1026 | 738 | 0 | 396 |  |
| 74 | 海域 sea_2（深度 1，海況 other_diver）：第 1 層之後 | narrate | c26/text | 1 |  | claude-haiku-5-5 | 6413 | end | 532 | 927 | 738 | 0 | 400 |  |

## 觀察

- 三選一沒有「去群落」：正式包沒有任何 net_site 帶 colony.axis（只有渡口 ns_wall_ferry），deep 的 colonySite（trip.ts:134）查不到任何一軸
- ［海域 sea_8（深度 4，海況 neap）：第 1 層］被擋下或出錯：路上的戰鬥沒有贏（lose）
- 第 1 趟第 4 個海域沒走到三選一（pending=-）
- ［海域 sea_2（深度 1，海況 other_diver）：第 1 層］被擋下或出錯：路上的戰鬥沒有贏（lose）
- 第 3 趟第 1 個海域沒走到三選一（pending=-）
