# 0s 長局 corp 帳本

自動產生（tests/real-ai；2026-12-09T21:31:23.559Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 173 | 186174 | 115784 | 87935 | 1387 | 0 | 0 | 816.8 | 0.0776 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| #1 | 4 | judge、reward、narrate、flavor_roster | 9687 | 0 | 0.0021 |
| #2 | 7 | narrate、flavor_roster、judge、reward、relate | 16093 | 0 | 0.0030 |
| #3 | 3 | narrate | 6690 | 0 | 0.0017 |
| #5 | 2 | narrate | 3989 | 0 | 0.0009 |
| #6 | 6 | narrate | 14572 | 0 | 0.0034 |
| #7 | 5 | narrate | 13082 | 0 | 0.0032 |
| #8 | 6 | narrate | 15853 | 0 | 0.0038 |
| #11 | 1 | narrate | 1766 | 0 | 0.0004 |
| #12 | 3 | judge、reward、narrate | 6346 | 0 | 0.0011 |
| #13 | 3 | judge、reward、narrate | 6853 | 0 | 0.0013 |
| #14 | 3 | judge、reward、narrate | 6548 | 0 | 0.0012 |
| #15 | 4 | judge、reward、narrate | 8313 | 0 | 0.0015 |
| #16 | 4 | judge、reward、narrate | 8103 | 0 | 0.0014 |
| #17 | 3 | judge、reward、narrate | 6350 | 0 | 0.0011 |
| #18 | 4 | judge、reward、narrate | 8378 | 0 | 0.0016 |
| #19 | 3 | judge、reward、narrate | 6320 | 0 | 0.0011 |
| #20 | 3 | judge、reward、narrate | 6624 | 0 | 0.0012 |
| #21 | 4 | judge、reward、narrate | 8577 | 0 | 0.0016 |
| #22 | 3 | judge、reward、narrate | 6931 | 0 | 0.0014 |
| #23 | 3 | judge、reward、narrate | 7048 | 0 | 0.0015 |
| #24 | 4 | judge、reward、narrate | 8148 | 0 | 0.0015 |
| #25 | 4 | judge、reward、narrate | 8136 | 0 | 0.0014 |
| #26 | 5 | judge、reward、narrate、flavor_roster | 11359 | 0 | 0.0022 |
| #27 | 4 | judge、reward、narrate、flavor_roster | 10193 | 0 | 0.0022 |
| #28 | 3 | judge、reward、narrate | 6488 | 0 | 0.0011 |
| #29 | 3 | judge、reward、narrate | 6761 | 0 | 0.0013 |
| #30 | 3 | judge、reward、narrate | 6615 | 0 | 0.0012 |
| #31 | 5 | judge、reward、narrate、flavor_roster | 10373 | 0 | 0.0018 |
| #32 | 4 | judge、reward、narrate | 8063 | 0 | 0.0015 |
| #33 | 3 | judge、reward、narrate | 6585 | 0 | 0.0012 |
| #34 | 3 | judge、reward、narrate | 6256 | 0 | 0.0011 |
| #35 | 4 | judge、reward、narrate、flavor_roster | 10352 | 0 | 0.0022 |
| #36 | 3 | judge、reward、narrate | 6521 | 0 | 0.0012 |
| #37 | 4 | judge、reward、narrate、flavor_roster | 10320 | 0 | 0.0022 |
| #38 | 3 | judge、reward、narrate | 7525 | 0 | 0.0016 |
| #39 | 4 | judge、reward、narrate、flavor_roster | 10178 | 0 | 0.0022 |
| #40 | 3 | judge、reward、narrate | 6299 | 0 | 0.0011 |
| #41 | 3 | judge、reward、narrate | 6331 | 0 | 0.0011 |
| #42 | 3 | judge、reward、narrate | 6090 | 0 | 0.0010 |
| #43 | 5 | judge、reward、narrate、flavor_roster | 13251 | 0 | 0.0029 |
| #44 | 5 | judge、reward、narrate、flavor_roster | 11139 | 0 | 0.0022 |
| #45 | 4 | judge、reward、narrate | 7558 | 0 | 0.0012 |
| #46 | 3 | judge、reward、narrate | 7070 | 0 | 0.0015 |
| #47 | 3 | judge、reward、narrate | 6613 | 0 | 0.0012 |
| #48 | 4 | judge、reward、narrate | 7958 | 0 | 0.0014 |
| #49 | 3 | judge、reward、narrate | 6732 | 0 | 0.0012 |
| #50 | 4 | judge、reward、narrate、flavor_roster | 10243 | 0 | 0.0022 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | #1 | judge | c1/judge | 1 |  | claude-haiku-5-5 | 3187 | end | 464 | 195 | 0 | 687 | 234 |  |
| 2 | #1 | reward | c1/reward | 1 |  | claude-haiku-5-5 | 2589 | end | 2286 | 142 | 0 | 0 | 15 |  |
| 3 | #1 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 7822 | end | 842 | 1189 | 663 | 0 | 488 |  |
| 4 | #1 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7738 | end | 1152 | 1367 | 0 | 700 | 378 |  |
| 5 | #2 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 7992 | end | 672 | 1220 | 663 | 0 | 435 |  |
| 6 | #2 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3598 | end | 1122 | 485 | 700 | 0 | 445 |  |
| 7 | #2 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 4153 | end | 1151 | 479 | 700 | 0 | 424 |  |
| 8 | #2 | judge | c3/judge | 1 |  | claude-haiku-5-5 | 1640 | end | 476 | 199 | 687 | 0 | 237 |  |
| 9 | #2 | reward | c3/reward | 1 |  | claude-haiku-5-5 | 2941 | end | 2388 | 342 | 0 | 0 | 153 |  |
| 10 | #2 | relate | c3/relate | 1 |  | claude-haiku-5-5 | 1162 | end | 526 | 75 | 716 | 0 | 89 |  |
| 11 | #2 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 9872 | end | 1181 | 1648 | 663 | 0 | 397 |  |
| 12 | #3 | narrate | / | 1 |  | claude-haiku-5-5 | 6894 | end | 444 | 1295 | 663 | 0 | 324 |  |
| 13 | #3 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 5601 | end | 614 | 815 | 663 | 0 | 340 |  |
| 14 | #3 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 5780 | end | 587 | 946 | 663 | 0 | 287 |  |
| 15 | #5 | narrate | c7/text | 1 |  | claude-haiku-5-5 | 5852 | end | 525 | 817 | 663 | 0 | 252 |  |
| 16 | #5 | narrate | c8/text | 1 |  | claude-haiku-5-5 | 4570 | end | 559 | 762 | 663 | 0 | 103 |  |
| 17 | #6 | narrate | c9/text | 1 |  | claude-haiku-5-5 | 4287 | end | 529 | 729 | 663 | 0 | 208 |  |
| 18 | #6 | narrate | / | 1 |  | claude-haiku-5-5 | 6474 | end | 414 | 1145 | 663 | 0 | 273 |  |
| 19 | #6 | narrate | c10/text | 1 |  | claude-haiku-5-5 | 4729 | end | 592 | 645 | 663 | 0 | 198 |  |
| 20 | #6 | narrate | c11/text | 1 |  | claude-haiku-5-5 | 6735 | end | 578 | 1059 | 663 | 0 | 223 |  |
| 21 | #6 | narrate | / | 1 |  | claude-haiku-5-5 | 6948 | end | 840 | 1078 | 663 | 0 | 152 |  |
| 22 | #6 | narrate | c12/text | 1 |  | claude-haiku-5-5 | 8126 | end | 1785 | 1200 | 663 | 0 | 501 |  |
| 23 | #7 | narrate | c13/text | 1 |  | claude-haiku-5-5 | 5492 | end | 465 | 756 | 663 | 0 | 243 |  |
| 24 | #7 | narrate | c14/text | 1 |  | claude-haiku-5-5 | 4853 | end | 514 | 719 | 663 | 0 | 209 |  |
| 25 | #7 | narrate | / | 1 |  | claude-haiku-5-5 | 9039 | end | 740 | 1565 | 663 | 0 | 231 |  |
| 26 | #7 | narrate | / | 1 |  | claude-haiku-5-5 | 6920 | end | 652 | 1155 | 663 | 0 | 146 |  |
| 27 | #7 | narrate | c15/text | 1 |  | claude-haiku-5-5 | 9643 | end | 1883 | 1318 | 663 | 0 | 694 |  |
| 28 | #8 | narrate | c16/text | 1 |  | claude-haiku-5-5 | 5438 | end | 465 | 855 | 663 | 0 | 184 |  |
| 29 | #8 | narrate | c17/text | 1 |  | claude-haiku-5-5 | 5961 | end | 514 | 856 | 663 | 0 | 261 |  |
| 30 | #8 | narrate | / | 1 |  | claude-haiku-5-5 | 8440 | end | 834 | 1140 | 663 | 0 | 189 |  |
| 31 | #8 | narrate | / | 1 |  | claude-haiku-5-5 | 7874 | end | 482 | 1109 | 663 | 0 | 147 |  |
| 32 | #8 | narrate | / | 1 |  | claude-haiku-5-5 | 7334 | end | 750 | 1136 | 663 | 0 | 153 |  |
| 33 | #8 | narrate | c18/text | 1 |  | claude-haiku-5-5 | 8573 | end | 2518 | 1216 | 663 | 0 | 538 |  |
| 34 | #11 | narrate | c19/text | 1 |  | claude-haiku-5-5 | 4266 | end | 457 | 646 | 663 | 0 | 206 |  |
| 35 | #12 | judge | c20/judge | 1 |  | claude-haiku-5-5 | 2127 | end | 458 | 163 | 687 | 0 | 207 |  |
| 36 | #12 | reward | c20/reward | 1 |  | claude-haiku-5-5 | 3725 | end | 2260 | 324 | 0 | 0 | 15 |  |
| 37 | #12 | narrate | c20/text | 1 |  | claude-haiku-5-5 | 6932 | end | 757 | 1034 | 663 | 0 | 377 |  |
| 38 | #13 | judge | c21/judge | 1 |  | claude-haiku-5-5 | 2253 | end | 456 | 164 | 687 | 0 | 208 |  |
| 39 | #13 | reward | c21/reward | 1 |  | claude-haiku-5-5 | 2927 | end | 2304 | 393 | 0 | 0 | 188 |  |
| 40 | #13 | narrate | c21/text | 1 |  | claude-haiku-5-5 | 7582 | end | 786 | 1400 | 663 | 0 | 273 |  |
| 41 | #14 | judge | c22/judge | 1 |  | claude-haiku-5-5 | 1884 | end | 441 | 212 | 687 | 0 | 255 |  |
| 42 | #14 | reward | c22/reward | 1 |  | claude-haiku-5-5 | 2891 | end | 2314 | 368 | 0 | 0 | 210 |  |
| 43 | #14 | narrate | c22/text | 1 |  | claude-haiku-5-5 | 7051 | end | 784 | 1079 | 663 | 0 | 358 |  |
| 44 | #15 | judge | c23/judge | 1 |  | claude-haiku-5-5 | 3707 | end | 463 | 484 | 687 | 0 | 235 |  |
| 45 | #15 | judge | c23/judge | 2 |  | claude-haiku-5-5 | 3485 | end | 539 | 467 | 687 | 0 | 177 |  |
| 46 | #15 | reward | c23/reward | 1 |  | claude-haiku-5-5 | 3838 | end | 2316 | 228 | 0 | 0 | 15 |  |
| 47 | #15 | narrate | c23/text | 1 |  | claude-haiku-5-5 | 6775 | end | 813 | 966 | 663 | 0 | 328 |  |
| 48 | #16 | judge | c24/judge | 1 |  | claude-haiku-5-5 | 2119 | end | 446 | 180 | 687 | 0 | 217 |  |
| 49 | #16 | judge | c24/judge | 2 |  | claude-haiku-5-5 | 2674 | end | 522 | 195 | 687 | 0 | 222 |  |
| 50 | #16 | reward | c24/reward | 1 |  | claude-haiku-5-5 | 3450 | end | 2324 | 571 | 0 | 0 | 232 |  |
| 51 | #16 | narrate | c24/text | 1 |  | claude-haiku-5-5 | 7181 | end | 870 | 958 | 663 | 0 | 476 |  |
| 52 | #17 | judge | c25/judge | 1 |  | claude-haiku-5-5 | 2324 | end | 443 | 179 | 687 | 0 | 215 |  |
| 53 | #17 | reward | c25/reward | 1 |  | claude-haiku-5-5 | 2366 | end | 2286 | 217 | 0 | 0 | 15 |  |
| 54 | #17 | narrate | c25/text | 1 |  | claude-haiku-5-5 | 7267 | end | 783 | 1092 | 663 | 0 | 375 |  |
| 55 | #18 | judge | c26/judge | 1 |  | claude-haiku-5-5 | 4155 | end | 449 | 501 | 687 | 0 | 211 |  |
| 56 | #18 | judge | c26/judge | 2 |  | claude-haiku-5-5 | 3494 | end | 504 | 481 | 687 | 0 | 202 |  |
| 57 | #18 | reward | c26/reward | 1 |  | claude-haiku-5-5 | 2995 | end | 2302 | 340 | 0 | 0 | 15 |  |
| 58 | #18 | narrate | c26/text | 1 |  | claude-haiku-5-5 | 6766 | end | 799 | 965 | 663 | 0 | 417 |  |
| 59 | #19 | judge | c27/judge | 1 |  | claude-haiku-5-5 | 1526 | end | 444 | 176 | 687 | 0 | 222 |  |
| 60 | #19 | reward | c27/reward | 1 |  | claude-haiku-5-5 | 2935 | end | 2282 | 504 | 0 | 0 | 226 |  |
| 61 | #19 | narrate | c27/text | 1 |  | claude-haiku-5-5 | 5174 | end | 764 | 800 | 663 | 0 | 160 |  |
| 62 | #20 | judge | c28/judge | 1 |  | claude-haiku-5-5 | 2357 | end | 451 | 165 | 687 | 0 | 211 |  |
| 63 | #20 | reward | c28/reward | 1 |  | claude-haiku-5-5 | 2587 | end | 2302 | 272 | 0 | 0 | 15 |  |
| 64 | #20 | narrate | c28/text | 1 |  | claude-haiku-5-5 | 7830 | end | 795 | 1289 | 663 | 0 | 349 |  |
| 65 | #21 | judge | c29/judge | 1 |  | claude-haiku-5-5 | 2134 | end | 452 | 172 | 687 | 0 | 207 |  |
| 66 | #21 | judge | c29/judge | 2 |  | claude-haiku-5-5 | 4193 | end | 528 | 598 | 687 | 0 | 180 |  |
| 67 | #21 | reward | c29/reward | 1 |  | claude-haiku-5-5 | 2097 | end | 2332 | 187 | 0 | 0 | 104 |  |
| 68 | #21 | narrate | c29/text | 1 |  | claude-haiku-5-5 | 8440 | end | 825 | 1446 | 663 | 0 | 319 |  |
| 69 | #22 | judge | c30/judge | 1 |  | claude-haiku-5-5 | 1628 | end | 447 | 176 | 687 | 0 | 220 |  |
| 70 | #22 | reward | c30/reward | 1 |  | claude-haiku-5-5 | 3551 | end | 2290 | 373 | 0 | 0 | 15 |  |
| 71 | #22 | narrate | c30/text | 1 |  | claude-haiku-5-5 | 8525 | end | 783 | 1512 | 663 | 0 | 388 |  |
| 72 | #23 | judge | c31/judge | 1 |  | claude-haiku-5-5 | 1479 | end | 436 | 155 | 687 | 0 | 210 |  |
| 73 | #23 | reward | c31/reward | 1 |  | claude-haiku-5-5 | 3007 | end | 2222 | 411 | 0 | 0 | 132 |  |
| 74 | #23 | narrate | c31/text | 1 |  | claude-haiku-5-5 | 11553 | end | 734 | 1740 | 663 | 0 | 429 |  |
| 75 | #24 | judge | c32/judge | 1 |  | claude-haiku-5-5 | 3892 | end | 443 | 552 | 687 | 0 | 162 |  |
| 76 | #24 | judge | c32/judge | 2 |  | claude-haiku-5-5 | 3559 | end | 498 | 315 | 687 | 0 | 146 |  |
| 77 | #24 | reward | c32/reward | 1 |  | claude-haiku-5-5 | 2963 | end | 2224 | 336 | 0 | 0 | 113 |  |
| 78 | #24 | narrate | c32/text | 1 |  | claude-haiku-5-5 | 7355 | end | 690 | 1053 | 663 | 0 | 389 |  |
| 79 | #25 | judge | c33/judge | 1 |  | claude-haiku-5-5 | 2138 | end | 452 | 193 | 687 | 0 | 214 |  |
| 80 | #25 | judge | c33/judge | 2 |  | claude-haiku-5-5 | 3503 | end | 528 | 423 | 687 | 0 | 168 |  |
| 81 | #25 | reward | c33/reward | 1 |  | claude-haiku-5-5 | 3518 | end | 2314 | 403 | 0 | 0 | 108 |  |
| 82 | #25 | narrate | c33/text | 1 |  | claude-haiku-5-5 | 6716 | end | 807 | 979 | 663 | 0 | 349 |  |
| 83 | #26 | judge | c34/judge | 1 |  | claude-haiku-5-5 | 3386 | end | 450 | 346 | 687 | 0 | 175 |  |
| 84 | #26 | judge | c34/judge | 2 |  | claude-haiku-5-5 | 2239 | end | 505 | 236 | 687 | 0 | 260 |  |
| 85 | #26 | reward | c34/reward | 1 |  | claude-haiku-5-5 | 3087 | end | 2396 | 327 | 0 | 0 | 103 |  |
| 86 | #26 | narrate | c34/text | 1 |  | claude-haiku-5-5 | 6256 | end | 902 | 943 | 663 | 0 | 387 |  |
| 87 | #26 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7764 | end | 1175 | 1342 | 700 | 0 | 349 |  |
| 88 | #27 | judge | c35/judge | 1 |  | claude-haiku-5-5 | 1838 | end | 465 | 211 | 687 | 0 | 251 |  |
| 89 | #27 | reward | c35/reward | 1 |  | claude-haiku-5-5 | 4092 | end | 2340 | 572 | 0 | 0 | 211 |  |
| 90 | #27 | narrate | c35/text | 1 |  | claude-haiku-5-5 | 8410 | end | 840 | 1118 | 663 | 0 | 544 |  |
| 91 | #27 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8608 | end | 1102 | 1495 | 700 | 0 | 413 |  |
| 92 | #28 | judge | c36/judge | 1 |  | claude-haiku-5-5 | 1630 | end | 452 | 178 | 687 | 0 | 218 |  |
| 93 | #28 | reward | c36/reward | 1 |  | claude-haiku-5-5 | 2407 | end | 2328 | 313 | 0 | 0 | 15 |  |
| 94 | #28 | narrate | c36/text | 1 |  | claude-haiku-5-5 | 6699 | end | 825 | 1042 | 663 | 0 | 408 |  |
| 95 | #29 | judge | c37/judge | 1 |  | claude-haiku-5-5 | 2230 | end | 452 | 196 | 687 | 0 | 237 |  |
| 96 | #29 | reward | c37/reward | 1 |  | claude-haiku-5-5 | 3708 | end | 2296 | 571 | 0 | 0 | 198 |  |
| 97 | #29 | narrate | c37/text | 1 |  | claude-haiku-5-5 | 6928 | end | 793 | 1103 | 663 | 0 | 361 |  |
| 98 | #30 | judge | c38/judge | 1 |  | claude-haiku-5-5 | 2061 | end | 449 | 184 | 687 | 0 | 233 |  |
| 99 | #30 | reward | c38/reward | 1 |  | claude-haiku-5-5 | 3605 | end | 2308 | 502 | 0 | 0 | 313 |  |
| 100 | #30 | narrate | c38/text | 1 |  | claude-haiku-5-5 | 7182 | end | 778 | 1044 | 663 | 0 | 441 |  |
| 101 | #31 | judge | c39/judge | 1 |  | claude-haiku-5-5 | 3721 | end | 437 | 557 | 687 | 0 | 221 |  |
| 102 | #31 | judge | c39/judge | 2 |  | claude-haiku-5-5 | 3684 | end | 515 | 427 | 687 | 0 | 181 |  |
| 103 | #31 | reward | c39/reward | 1 |  | claude-haiku-5-5 | 3232 | end | 2254 | 323 | 0 | 0 | 136 |  |
| 104 | #31 | narrate | c39/text | 1 |  | claude-haiku-5-5 | 5941 | end | 744 | 821 | 663 | 0 | 351 |  |
| 105 | #31 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3649 | end | 1126 | 432 | 700 | 0 | 395 |  |
| 106 | #32 | judge | c40/judge | 1 |  | claude-haiku-5-5 | 3832 | end | 443 | 392 | 687 | 0 | 187 |  |
| 107 | #32 | judge | c40/judge | 2 |  | claude-haiku-5-5 | 2075 | end | 498 | 158 | 687 | 0 | 209 |  |
| 108 | #32 | reward | c40/reward | 1 |  | claude-haiku-5-5 | 2683 | end | 2232 | 405 | 0 | 0 | 252 |  |
| 109 | #32 | narrate | c40/text | 1 |  | claude-haiku-5-5 | 8286 | end | 702 | 1196 | 663 | 0 | 498 |  |
| 110 | #33 | judge | c41/judge | 1 |  | claude-haiku-5-5 | 2082 | end | 444 | 230 | 687 | 0 | 260 |  |
| 111 | #33 | reward | c41/reward | 1 |  | claude-haiku-5-5 | 3043 | end | 2388 | 330 | 0 | 0 | 209 |  |
| 112 | #33 | narrate | c41/text | 1 |  | claude-haiku-5-5 | 6719 | end | 870 | 973 | 663 | 0 | 287 |  |
| 113 | #34 | judge | c42/judge | 1 |  | claude-haiku-5-5 | 1217 | end | 462 | 142 | 687 | 0 | 197 |  |
| 114 | #34 | reward | c42/reward | 1 |  | claude-haiku-5-5 | 2755 | end | 2268 | 220 | 0 | 0 | 15 |  |
| 115 | #34 | narrate | c42/text | 1 |  | claude-haiku-5-5 | 6730 | end | 765 | 1049 | 663 | 0 | 338 |  |
| 116 | #35 | judge | c43/judge | 1 |  | claude-haiku-5-5 | 2334 | end | 451 | 194 | 687 | 0 | 249 |  |
| 117 | #35 | reward | c43/reward | 1 |  | claude-haiku-5-5 | 2643 | end | 2328 | 442 | 0 | 0 | 161 |  |
| 118 | #35 | narrate | c43/text | 1 |  | claude-haiku-5-5 | 8493 | end | 892 | 1249 | 663 | 0 | 615 |  |
| 119 | #35 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8646 | end | 1194 | 1552 | 700 | 0 | 390 |  |
| 120 | #36 | judge | c44/judge | 1 |  | claude-haiku-5-5 | 2325 | end | 456 | 179 | 687 | 0 | 215 |  |
| 121 | #36 | reward | c44/reward | 1 |  | claude-haiku-5-5 | 2623 | end | 2274 | 220 | 0 | 0 | 15 |  |
| 122 | #36 | narrate | c44/text | 1 |  | claude-haiku-5-5 | 7886 | end | 771 | 1271 | 663 | 0 | 333 |  |
| 123 | #37 | judge | c45/judge | 1 |  | claude-haiku-5-5 | 1946 | end | 465 | 207 | 687 | 0 | 250 |  |
| 124 | #37 | reward | c45/reward | 1 |  | claude-haiku-5-5 | 2988 | end | 2358 | 466 | 0 | 0 | 150 |  |
| 125 | #37 | narrate | c45/text | 1 |  | claude-haiku-5-5 | 9048 | end | 832 | 1294 | 663 | 0 | 552 |  |
| 126 | #37 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8051 | end | 1154 | 1494 | 700 | 0 | 374 |  |
| 127 | #38 | judge | c46/judge | 1 |  | claude-haiku-5-5 | 2670 | end | 462 | 219 | 687 | 0 | 245 |  |
| 128 | #38 | reward | c46/reward | 1 |  | claude-haiku-5-5 | 3032 | end | 2374 | 449 | 0 | 0 | 154 |  |
| 129 | #38 | narrate | c46/text | 1 |  | claude-haiku-5-5 | 9782 | end | 926 | 1745 | 663 | 0 | 458 |  |
| 130 | #39 | judge | c47/judge | 1 |  | claude-haiku-5-5 | 2069 | end | 462 | 213 | 687 | 0 | 256 |  |
| 131 | #39 | reward | c47/reward | 1 |  | claude-haiku-5-5 | 3729 | end | 2354 | 359 | 0 | 0 | 212 |  |
| 132 | #39 | narrate | c47/text | 1 |  | claude-haiku-5-5 | 9553 | end | 850 | 1455 | 663 | 0 | 706 |  |
| 133 | #39 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7674 | end | 1111 | 1324 | 700 | 0 | 338 |  |
| 134 | #40 | judge | c48/judge | 1 |  | claude-haiku-5-5 | 1410 | end | 450 | 164 | 687 | 0 | 217 |  |
| 135 | #40 | reward | c48/reward | 1 |  | claude-haiku-5-5 | 2957 | end | 2252 | 454 | 0 | 0 | 231 |  |
| 136 | #40 | narrate | c48/text | 1 |  | claude-haiku-5-5 | 6824 | end | 722 | 907 | 663 | 0 | 470 |  |
| 137 | #41 | judge | c49/judge | 1 |  | claude-haiku-5-5 | 1748 | end | 447 | 209 | 687 | 0 | 247 |  |
| 138 | #41 | reward | c49/reward | 1 |  | claude-haiku-5-5 | 2136 | end | 2334 | 162 | 0 | 0 | 15 |  |
| 139 | #41 | narrate | c49/text | 1 |  | claude-haiku-5-5 | 6980 | end | 831 | 998 | 663 | 0 | 396 |  |
| 140 | #42 | judge | c50/judge | 1 |  | claude-haiku-5-5 | 1941 | end | 456 | 153 | 687 | 0 | 201 |  |
| 141 | #42 | reward | c50/reward | 1 |  | claude-haiku-5-5 | 2797 | end | 2236 | 205 | 0 | 0 | 15 |  |
| 142 | #42 | narrate | c50/text | 1 |  | claude-haiku-5-5 | 6822 | end | 733 | 957 | 663 | 0 | 360 |  |
| 143 | #43 | judge | c51/judge | 1 |  | claude-haiku-5-5 | 2395 | end | 461 | 190 | 687 | 0 | 234 |  |
| 144 | #43 | reward | c51/reward | 1 |  | claude-haiku-5-5 | 3147 | end | 2362 | 445 | 0 | 0 | 146 |  |
| 145 | #43 | narrate | c51/text | 1 |  | claude-haiku-5-5 | 6131 | end | 852 | 970 | 663 | 0 | 453 |  |
| 146 | #43 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7156 | end | 1131 | 1339 | 700 | 0 | 366 |  |
| 147 | #43 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 9761 | end | 1160 | 1591 | 700 | 0 | 346 |  |
| 148 | #44 | judge | c52/judge | 1 |  | claude-haiku-5-5 | 2126 | end | 444 | 170 | 687 | 0 | 213 |  |
| 149 | #44 | judge | c52/judge | 2 |  | claude-haiku-5-5 | 1705 | end | 499 | 144 | 687 | 0 | 189 |  |
| 150 | #44 | reward | c52/reward | 1 |  | claude-haiku-5-5 | 2515 | end | 2232 | 195 | 0 | 0 | 15 |  |
| 151 | #44 | narrate | c52/text | 1 |  | claude-haiku-5-5 | 6766 | end | 706 | 977 | 663 | 0 | 480 |  |
| 152 | #44 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 9470 | end | 1263 | 1772 | 700 | 0 | 395 |  |
| 153 | #45 | judge | c53/judge | 1 |  | claude-haiku-5-5 | 2204 | end | 443 | 144 | 687 | 0 | 187 |  |
| 154 | #45 | judge | c53/judge | 2 |  | claude-haiku-5-5 | 1171 | end | 498 | 140 | 687 | 0 | 183 |  |
| 155 | #45 | reward | c53/reward | 1 |  | claude-haiku-5-5 | 3440 | end | 2216 | 504 | 0 | 0 | 137 |  |
| 156 | #45 | narrate | c53/text | 1 |  | claude-haiku-5-5 | 5913 | end | 713 | 863 | 663 | 0 | 291 |  |
| 157 | #46 | judge | c54/judge | 1 |  | claude-haiku-5-5 | 2051 | end | 458 | 154 | 687 | 0 | 204 |  |
| 158 | #46 | reward | c54/reward | 1 |  | claude-haiku-5-5 | 3971 | end | 2286 | 432 | 0 | 0 | 131 |  |
| 159 | #46 | narrate | c54/text | 1 |  | claude-haiku-5-5 | 8719 | end | 783 | 1607 | 663 | 0 | 395 |  |
| 160 | #47 | judge | c55/judge | 1 |  | claude-haiku-5-5 | 2153 | end | 442 | 171 | 687 | 0 | 214 |  |
| 161 | #47 | reward | c55/reward | 1 |  | claude-haiku-5-5 | 3265 | end | 2304 | 492 | 0 | 0 | 108 |  |
| 162 | #47 | narrate | c55/text | 1 |  | claude-haiku-5-5 | 6602 | end | 801 | 1053 | 663 | 0 | 313 |  |
| 163 | #48 | judge | c56/judge | 1 |  | claude-haiku-5-5 | 2132 | end | 452 | 204 | 687 | 0 | 225 |  |
| 164 | #48 | judge | c56/judge | 2 |  | claude-haiku-5-5 | 2776 | end | 528 | 364 | 687 | 0 | 158 |  |
| 165 | #48 | reward | c56/reward | 1 |  | claude-haiku-5-5 | 2846 | end | 2280 | 241 | 0 | 0 | 15 |  |
| 166 | #48 | narrate | c56/text | 1 |  | claude-haiku-5-5 | 6947 | end | 777 | 1075 | 663 | 0 | 316 |  |
| 167 | #49 | judge | c57/judge | 1 |  | claude-haiku-5-5 | 2258 | end | 466 | 191 | 687 | 0 | 225 |  |
| 168 | #49 | reward | c57/reward | 1 |  | claude-haiku-5-5 | 4298 | end | 2368 | 505 | 0 | 0 | 147 |  |
| 169 | #49 | narrate | c57/text | 1 |  | claude-haiku-5-5 | 6530 | end | 865 | 987 | 663 | 0 | 418 |  |
| 170 | #50 | judge | c58/judge | 1 |  | claude-haiku-5-5 | 2027 | end | 450 | 190 | 687 | 0 | 223 |  |
| 171 | #50 | reward | c58/reward | 1 |  | claude-haiku-5-5 | 3045 | end | 2314 | 338 | 0 | 0 | 109 |  |
| 172 | #50 | narrate | c58/text | 1 |  | claude-haiku-5-5 | 7788 | end | 824 | 1120 | 663 | 0 | 455 |  |
| 173 | #50 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 9417 | end | 1154 | 1803 | 700 | 0 | 356 |  |
