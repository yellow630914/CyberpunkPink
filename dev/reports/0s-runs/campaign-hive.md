# 0s 長局 hive 帳本

自動產生（tests/real-ai；2026-12-09T21:31:06.027Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 178 | 175011 | 113680 | 95718 | 1642 | 0 | 0 | 821.1 | 0.0755 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| #2 | 2 | narrate | 4217 | 0 | 0.0011 |
| #3 | 5 | judge、reward、narrate、flavor_roster | 11227 | 0 | 0.0022 |
| #4 | 5 | narrate、judge、relate、reward | 9851 | 0 | 0.0016 |
| #6 | 1 | narrate | 2577 | 0 | 0.0006 |
| #7 | 4 | judge、reward、narrate | 7906 | 0 | 0.0013 |
| #8 | 4 | judge、reward、narrate | 8525 | 0 | 0.0016 |
| #9 | 6 | narrate | 13405 | 0 | 0.0034 |
| #10 | 4 | narrate | 7200 | 0 | 0.0016 |
| #11 | 4 | judge、relate、reward、narrate | 8414 | 0 | 0.0015 |
| #12 | 2 | narrate | 4642 | 0 | 0.0012 |
| #15 | 5 | narrate、judge、relate、reward | 11109 | 0 | 0.0023 |
| #16 | 1 | narrate | 1804 | 0 | 0.0004 |
| #17 | 5 | narrate、judge、relate、reward | 11467 | 0 | 0.0023 |
| #19 | 1 | narrate | 2116 | 0 | 0.0005 |
| #20 | 17 | narrate、scene_gate | 39000 | 0 | 0.0088 |
| #21 | 4 | judge、reward、narrate、flavor_roster | 9942 | 0 | 0.0021 |
| #22 | 5 | judge、relate、reward、narrate | 10917 | 0 | 0.0018 |
| #23 | 4 | judge、reward、narrate | 7614 | 0 | 0.0012 |
| #25 | 4 | judge、relate、reward、narrate | 9105 | 0 | 0.0018 |
| #26 | 4 | judge、relate、reward、narrate | 7525 | 0 | 0.0011 |
| #27 | 5 | judge、relate、reward、narrate | 10749 | 0 | 0.0021 |
| #29 | 4 | judge、relate、reward、narrate | 7953 | 0 | 0.0014 |
| #30 | 5 | judge、reward、narrate、flavor_roster | 12097 | 0 | 0.0023 |
| #31 | 3 | judge、reward、narrate | 6648 | 0 | 0.0012 |
| #32 | 3 | judge、reward、narrate | 6567 | 0 | 0.0012 |
| #33 | 5 | judge、reward、narrate、flavor_roster | 12391 | 0 | 0.0025 |
| #34 | 4 | judge、reward、narrate | 8204 | 0 | 0.0015 |
| #35 | 4 | judge、reward、narrate | 8001 | 0 | 0.0013 |
| #36 | 3 | judge、reward、narrate | 6461 | 0 | 0.0012 |
| #37 | 5 | judge、reward、narrate、flavor_roster | 11514 | 0 | 0.0023 |
| #38 | 5 | judge、reward、narrate、flavor_roster | 11355 | 0 | 0.0022 |
| #39 | 6 | judge、reward、narrate、flavor_roster | 14069 | 0 | 0.0031 |
| #40 | 3 | judge、reward、narrate | 6314 | 0 | 0.0011 |
| #41 | 4 | judge、relate、reward、narrate | 7860 | 0 | 0.0012 |
| #42 | 3 | judge、reward、narrate | 7235 | 0 | 0.0015 |
| #43 | 4 | judge、reward、narrate | 8172 | 0 | 0.0015 |
| #44 | 4 | judge、reward、narrate | 8559 | 0 | 0.0017 |
| #45 | 4 | judge、relate、reward、narrate | 7470 | 0 | 0.0010 |
| #47 | 4 | judge、reward、narrate、flavor_roster | 10068 | 0 | 0.0021 |
| #48 | 5 | judge、relate、reward、narrate | 9240 | 0 | 0.0014 |
| #49 | 4 | judge、reward、narrate | 8283 | 0 | 0.0016 |
| #50 | 4 | judge、reward、narrate | 8278 | 0 | 0.0015 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | #2 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 5754 | end | 609 | 768 | 0 | 663 | 295 |  |
| 2 | #2 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 6337 | end | 583 | 931 | 663 | 0 | 258 |  |
| 3 | #3 | judge | c3/judge | 1 |  | claude-haiku-5-5 | 4412 | end | 455 | 504 | 687 | 0 | 226 |  |
| 4 | #3 | judge | c3/judge | 2 |  | claude-haiku-5-5 | 2446 | end | 510 | 213 | 687 | 0 | 248 |  |
| 5 | #3 | reward | c3/reward | 1 |  | claude-haiku-5-5 | 3100 | end | 2284 | 276 | 0 | 0 | 107 |  |
| 6 | #3 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 7070 | end | 790 | 1096 | 663 | 0 | 439 |  |
| 7 | #3 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6429 | end | 1152 | 1210 | 700 | 0 | 359 |  |
| 8 | #4 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 5305 | end | 551 | 738 | 663 | 0 | 137 |  |
| 9 | #4 | judge | c5/judge | 1 |  | claude-haiku-5-5 | 2179 | end | 497 | 204 | 687 | 0 | 240 |  |
| 10 | #4 | relate | c5/relate | 1 |  | claude-haiku-5-5 | 1690 | end | 522 | 102 | 716 | 0 | 103 |  |
| 11 | #4 | reward | c5/reward | 1 |  | claude-haiku-5-5 | 3184 | end | 2336 | 347 | 0 | 0 | 103 |  |
| 12 | #4 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 4960 | end | 1052 | 773 | 663 | 0 | 374 |  |
| 13 | #6 | narrate | c7/text | 1 |  | claude-haiku-5-5 | 7661 | end | 840 | 1074 | 663 | 0 | 335 |  |
| 14 | #7 | judge | c9/judge | 1 |  | claude-haiku-5-5 | 2080 | end | 465 | 169 | 687 | 0 | 210 |  |
| 15 | #7 | judge | c9/judge | 2 |  | claude-haiku-5-5 | 1891 | end | 541 | 179 | 687 | 0 | 218 |  |
| 16 | #7 | reward | c9/reward | 1 |  | claude-haiku-5-5 | 2667 | end | 2252 | 318 | 0 | 0 | 108 |  |
| 17 | #7 | narrate | c9/text | 1 |  | claude-haiku-5-5 | 6948 | end | 870 | 1075 | 663 | 0 | 399 |  |
| 18 | #8 | judge | c10/judge | 1 |  | claude-haiku-5-5 | 3813 | end | 470 | 475 | 687 | 0 | 186 |  |
| 19 | #8 | judge | c10/judge | 2 |  | claude-haiku-5-5 | 3500 | end | 525 | 370 | 687 | 0 | 162 |  |
| 20 | #8 | reward | c10/reward | 1 |  | claude-haiku-5-5 | 3089 | end | 2276 | 444 | 0 | 0 | 215 |  |
| 21 | #8 | narrate | c10/text | 1 |  | claude-haiku-5-5 | 7263 | end | 877 | 1051 | 663 | 0 | 351 |  |
| 22 | #9 | narrate | / | 1 |  | claude-haiku-5-5 | 5981 | end | 502 | 1107 | 663 | 0 | 297 |  |
| 23 | #9 | narrate | c11/text | 1 |  | claude-haiku-5-5 | 7026 | end | 786 | 1070 | 663 | 0 | 298 |  |
| 24 | #9 | narrate | / | 1 |  | claude-haiku-5-5 | 7799 | end | 410 | 1374 | 663 | 0 | 357 |  |
| 25 | #9 | narrate | c12/text | 1 |  | claude-haiku-5-5 | 6433 | end | 791 | 960 | 663 | 0 | 348 |  |
| 26 | #9 | narrate | / | 1 |  | claude-haiku-5-5 | 5155 | end | 394 | 682 | 663 | 0 | 349 |  |
| 27 | #9 | narrate | c13/text | 1 |  | claude-haiku-5-5 | 5838 | end | 598 | 753 | 663 | 0 | 270 |  |
| 28 | #10 | narrate | / | 1 |  | claude-haiku-5-5 | 4725 | end | 332 | 651 | 663 | 0 | 266 |  |
| 29 | #10 | narrate | c14/text | 1 |  | claude-haiku-5-5 | 3295 | end | 454 | 446 | 663 | 0 | 142 |  |
| 30 | #10 | narrate | c15/text | 1 |  | claude-haiku-5-5 | 5425 | end | 485 | 779 | 663 | 0 | 260 |  |
| 31 | #10 | narrate | c16/text | 1 |  | claude-haiku-5-5 | 5658 | end | 570 | 831 | 663 | 0 | 271 |  |
| 32 | #11 | judge | c17/judge | 1 |  | claude-haiku-5-5 | 2207 | end | 498 | 182 | 687 | 0 | 220 |  |
| 33 | #11 | relate | c17/relate | 1 |  | claude-haiku-5-5 | 1042 | end | 478 | 70 | 716 | 0 | 78 |  |
| 34 | #11 | reward | c17/reward | 1 |  | claude-haiku-5-5 | 2980 | end | 2332 | 431 | 0 | 0 | 198 |  |
| 35 | #11 | narrate | c17/text | 1 |  | claude-haiku-5-5 | 7857 | end | 1010 | 1347 | 663 | 0 | 357 |  |
| 36 | #12 | narrate | / | 1 |  | claude-haiku-5-5 | 7554 | end | 484 | 1330 | 663 | 0 | 321 |  |
| 37 | #12 | narrate | c19/text | 1 |  | claude-haiku-5-5 | 6132 | end | 602 | 900 | 663 | 0 | 340 |  |
| 38 | #15 | narrate | c22/text | 1 |  | claude-haiku-5-5 | 6093 | end | 582 | 975 | 663 | 0 | 317 |  |
| 39 | #15 | judge | c23/judge | 1 |  | claude-haiku-5-5 | 5380 | end | 488 | 794 | 687 | 0 | 221 |  |
| 40 | #15 | relate | c23/relate | 1 |  | claude-haiku-5-5 | 3415 | end | 466 | 262 | 716 | 0 | 83 |  |
| 41 | #15 | reward | c23/reward | 1 |  | claude-haiku-5-5 | 3047 | end | 2322 | 401 | 0 | 0 | 136 |  |
| 42 | #15 | narrate | c23/text | 1 |  | claude-haiku-5-5 | 7031 | end | 990 | 1100 | 663 | 0 | 300 |  |
| 43 | #16 | narrate | / | 1 |  | claude-haiku-5-5 | 4742 | end | 374 | 767 | 663 | 0 | 166 |  |
| 44 | #17 | narrate | c25/text | 1 |  | claude-haiku-5-5 | 7820 | end | 678 | 1314 | 663 | 0 | 251 |  |
| 45 | #17 | judge | c26/judge | 1 |  | claude-haiku-5-5 | 2473 | end | 445 | 221 | 687 | 0 | 257 |  |
| 46 | #17 | relate | c26/relate | 1 |  | claude-haiku-5-5 | 1633 | end | 506 | 79 | 716 | 0 | 90 |  |
| 47 | #17 | reward | c26/reward | 1 |  | claude-haiku-5-5 | 2324 | end | 2367 | 222 | 0 | 0 | 101 |  |
| 48 | #17 | narrate | c26/text | 1 |  | claude-haiku-5-5 | 11441 | end | 1168 | 1738 | 663 | 0 | 637 |  |
| 49 | #19 | narrate | c27/text | 1 |  | claude-haiku-5-5 | 6326 | end | 559 | 894 | 663 | 0 | 331 |  |
| 50 | #20 | narrate | c28/text | 1 |  | claude-haiku-5-5 | 6436 | end | 529 | 920 | 663 | 0 | 331 |  |
| 51 | #20 | narrate | c29/text | 1 |  | claude-haiku-5-5 | 6209 | end | 578 | 833 | 663 | 0 | 286 |  |
| 52 | #20 | narrate | / | 1 |  | claude-haiku-5-5 | 13327 | end | 748 | 1184 | 663 | 0 | 157 |  |
| 53 | #20 | narrate | / | 1 |  | claude-haiku-5-5 | 10938 | end | 700 | 1079 | 663 | 0 | 195 |  |
| 54 | #20 | narrate | / | 1 |  | claude-haiku-5-5 | 9904 | end | 504 | 967 | 663 | 0 | 131 |  |
| 55 | #20 | narrate | / | 1 |  | claude-haiku-5-5 | 1575 | end | 544 | 154 | 663 | 0 | 134 |  |
| 56 | #20 | narrate | / | 1 |  | claude-haiku-5-5 | 7276 | end | 586 | 1172 | 663 | 0 | 145 |  |
| 57 | #20 | narrate | / | 1 |  | claude-haiku-5-5 | 6344 | end | 430 | 1055 | 663 | 0 | 135 |  |
| 58 | #20 | narrate | / | 1 |  | claude-haiku-5-5 | 7721 | end | 756 | 1206 | 663 | 0 | 197 |  |
| 59 | #20 | narrate | / | 1 |  | claude-haiku-5-5 | 5107 | end | 430 | 800 | 663 | 0 | 95 |  |
| 60 | #20 | narrate | c30/text | 1 |  | claude-haiku-5-5 | 6256 | end | 3122 | 875 | 663 | 0 | 358 |  |
| 61 | #20 | narrate | / | 1 |  | claude-haiku-5-5 | 7790 | end | 480 | 1399 | 663 | 0 | 360 |  |
| 62 | #20 | narrate | c31/text | 1 |  | claude-haiku-5-5 | 5266 | end | 626 | 722 | 663 | 0 | 284 |  |
| 63 | #20 | scene_gate | c32/gate | 1 | 是 | claude-haiku-5-5 | 1429 | end | 1145 | 125 | 0 | 979 | 151 |  |
| 64 | #20 | narrate | c32/text | 1 | 是 | claude-haiku-5-5 | 6052 | end | 618 | 938 | 663 | 0 | 308 |  |
| 65 | #20 | narrate | c33/text | 1 |  | claude-haiku-5-5 | 4301 | end | 482 | 575 | 663 | 0 | 246 |  |
| 66 | #20 | narrate | c34/text | 1 |  | claude-haiku-5-5 | 4588 | end | 457 | 674 | 663 | 0 | 250 |  |
| 67 | #21 | judge | c35/judge | 1 |  | claude-haiku-5-5 | 1829 | end | 459 | 177 | 687 | 0 | 215 |  |
| 68 | #21 | reward | c35/reward | 1 |  | claude-haiku-5-5 | 3316 | end | 2260 | 443 | 0 | 0 | 148 |  |
| 69 | #21 | narrate | c35/text | 1 |  | claude-haiku-5-5 | 7852 | end | 732 | 1214 | 663 | 0 | 568 |  |
| 70 | #21 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8453 | end | 1175 | 1432 | 700 | 0 | 338 |  |
| 71 | #22 | judge | c36/judge | 1 |  | claude-haiku-5-5 | 3001 | end | 448 | 414 | 687 | 0 | 221 |  |
| 72 | #22 | relate | c36/relate | 1 |  | claude-haiku-5-5 | 1530 | end | 466 | 81 | 716 | 0 | 82 |  |
| 73 | #22 | reward | c36/reward | 1 |  | claude-haiku-5-5 | 869 | end | 2328 | 108 | 0 | 0 | 188 |  |
| 74 | #22 | reward | c36/reward | 2 |  | claude-haiku-5-5 | 2558 | end | 2364 | 376 | 0 | 0 | 128 |  |
| 75 | #22 | narrate | c36/text | 1 |  | claude-haiku-5-5 | 7990 | end | 946 | 1320 | 663 | 0 | 308 |  |
| 76 | #23 | judge | c37/judge | 1 |  | claude-haiku-5-5 | 2291 | end | 455 | 174 | 687 | 0 | 212 |  |
| 77 | #23 | judge | c37/judge | 2 |  | claude-haiku-5-5 | 1611 | end | 531 | 173 | 687 | 0 | 206 |  |
| 78 | #23 | reward | c37/reward | 1 |  | claude-haiku-5-5 | 3841 | end | 2284 | 506 | 0 | 0 | 317 |  |
| 79 | #23 | narrate | c37/text | 1 |  | claude-haiku-5-5 | 4135 | end | 766 | 688 | 663 | 0 | 125 |  |
| 80 | #25 | judge | c38/judge | 1 |  | claude-haiku-5-5 | 1797 | end | 450 | 190 | 687 | 0 | 207 |  |
| 81 | #25 | relate | c38/relate | 1 |  | claude-haiku-5-5 | 3521 | end | 498 | 367 | 716 | 0 | 87 |  |
| 82 | #25 | reward | c38/reward | 1 |  | claude-haiku-5-5 | 2955 | end | 2359 | 467 | 0 | 0 | 195 |  |
| 83 | #25 | narrate | c38/text | 1 |  | claude-haiku-5-5 | 10415 | end | 1022 | 1686 | 663 | 0 | 439 |  |
| 84 | #26 | judge | c39/judge | 1 |  | claude-haiku-5-5 | 2195 | end | 483 | 170 | 687 | 0 | 211 |  |
| 85 | #26 | relate | c39/relate | 1 |  | claude-haiku-5-5 | 4021 | end | 444 | 245 | 716 | 0 | 90 |  |
| 86 | #26 | reward | c39/reward | 1 |  | claude-haiku-5-5 | 3711 | end | 2308 | 245 | 0 | 0 | 125 |  |
| 87 | #26 | narrate | c39/text | 1 |  | claude-haiku-5-5 | 4276 | end | 918 | 646 | 663 | 0 | 224 |  |
| 88 | #27 | judge | c40/judge | 1 |  | claude-haiku-5-5 | 4563 | end | 483 | 715 | 687 | 0 | 247 |  |
| 89 | #27 | judge | c40/judge | 2 |  | claude-haiku-5-5 | 4979 | end | 562 | 756 | 687 | 0 | 235 |  |
| 90 | #27 | relate | c40/relate | 1 |  | claude-haiku-5-5 | 2863 | end | 456 | 231 | 716 | 0 | 88 |  |
| 91 | #27 | reward | c40/reward | 1 |  | claude-haiku-5-5 | 2252 | end | 2320 | 183 | 0 | 0 | 104 |  |
| 92 | #27 | narrate | c40/text | 1 |  | claude-haiku-5-5 | 8056 | end | 922 | 1368 | 663 | 0 | 387 |  |
| 93 | #29 | judge | c41/judge | 1 |  | claude-haiku-5-5 | 1382 | end | 481 | 169 | 687 | 0 | 214 |  |
| 94 | #29 | relate | c41/relate | 1 |  | claude-haiku-5-5 | 2681 | end | 406 | 249 | 716 | 0 | 86 |  |
| 95 | #29 | reward | c41/reward | 1 |  | claude-haiku-5-5 | 3145 | end | 2230 | 628 | 0 | 0 | 345 |  |
| 96 | #29 | narrate | c41/text | 1 |  | claude-haiku-5-5 | 6092 | end | 912 | 812 | 663 | 0 | 401 |  |
| 97 | #30 | judge | c42/judge | 1 |  | claude-haiku-5-5 | 2007 | end | 475 | 221 | 687 | 0 | 267 |  |
| 98 | #30 | reward | c42/reward | 1 |  | claude-haiku-5-5 | 1974 | end | 2350 | 166 | 0 | 0 | 15 |  |
| 99 | #30 | narrate | c42/text | 1 |  | claude-haiku-5-5 | 7616 | end | 830 | 1102 | 663 | 0 | 445 |  |
| 100 | #30 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8379 | end | 1102 | 1615 | 700 | 0 | 394 |  |
| 101 | #30 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 3785 | end | 1131 | 355 | 700 | 0 | 331 |  |
| 102 | #31 | judge | c43/judge | 1 |  | claude-haiku-5-5 | 3449 | end | 479 | 476 | 687 | 0 | 180 |  |
| 103 | #31 | reward | c43/reward | 1 |  | claude-haiku-5-5 | 2465 | end | 2340 | 317 | 0 | 0 | 137 |  |
| 104 | #31 | narrate | c43/text | 1 |  | claude-haiku-5-5 | 5632 | end | 837 | 849 | 663 | 0 | 278 |  |
| 105 | #32 | judge | c44/judge | 1 |  | claude-haiku-5-5 | 1698 | end | 454 | 182 | 687 | 0 | 227 |  |
| 106 | #32 | reward | c44/reward | 1 |  | claude-haiku-5-5 | 2773 | end | 2326 | 306 | 0 | 0 | 150 |  |
| 107 | #32 | narrate | c44/text | 1 |  | claude-haiku-5-5 | 7559 | end | 823 | 1126 | 663 | 0 | 379 |  |
| 108 | #33 | judge | c45/judge | 1 |  | claude-haiku-5-5 | 1955 | end | 476 | 210 | 687 | 0 | 250 |  |
| 109 | #33 | reward | c45/reward | 1 |  | claude-haiku-5-5 | 3062 | end | 2318 | 249 | 0 | 0 | 15 |  |
| 110 | #33 | narrate | c45/text | 1 |  | claude-haiku-5-5 | 9033 | end | 804 | 1518 | 663 | 0 | 427 |  |
| 111 | #33 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 4648 | end | 1126 | 448 | 700 | 0 | 398 |  |
| 112 | #33 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 7071 | end | 1155 | 1337 | 700 | 0 | 315 |  |
| 113 | #34 | judge | c46/judge | 1 |  | claude-haiku-5-5 | 3473 | end | 461 | 547 | 687 | 0 | 225 |  |
| 114 | #34 | judge | c46/judge | 2 |  | claude-haiku-5-5 | 3658 | end | 516 | 409 | 687 | 0 | 166 |  |
| 115 | #34 | reward | c46/reward | 1 |  | claude-haiku-5-5 | 2854 | end | 2288 | 407 | 0 | 0 | 135 |  |
| 116 | #34 | narrate | c46/text | 1 |  | claude-haiku-5-5 | 4829 | end | 806 | 733 | 663 | 0 | 231 |  |
| 117 | #35 | judge | c47/judge | 1 |  | claude-haiku-5-5 | 2657 | end | 475 | 221 | 687 | 0 | 251 |  |
| 118 | #35 | judge | c47/judge | 2 |  | claude-haiku-5-5 | 1650 | end | 530 | 176 | 687 | 0 | 212 |  |
| 119 | #35 | reward | c47/reward | 1 |  | claude-haiku-5-5 | 3718 | end | 2336 | 357 | 0 | 0 | 213 |  |
| 120 | #35 | narrate | c47/text | 1 |  | claude-haiku-5-5 | 7517 | end | 802 | 1067 | 663 | 0 | 566 |  |
| 121 | #36 | judge | c48/judge | 1 |  | claude-haiku-5-5 | 2113 | end | 457 | 158 | 687 | 0 | 204 |  |
| 122 | #36 | reward | c48/reward | 1 |  | claude-haiku-5-5 | 2577 | end | 2280 | 348 | 0 | 0 | 237 |  |
| 123 | #36 | narrate | c48/text | 1 |  | claude-haiku-5-5 | 7155 | end | 773 | 1095 | 663 | 0 | 324 |  |
| 124 | #37 | judge | c49/judge | 1 |  | claude-haiku-5-5 | 3042 | end | 465 | 433 | 687 | 0 | 213 |  |
| 125 | #37 | judge | c49/judge | 2 |  | claude-haiku-5-5 | 1884 | end | 541 | 165 | 687 | 0 | 196 |  |
| 126 | #37 | reward | c49/reward | 1 |  | claude-haiku-5-5 | 3398 | end | 2260 | 338 | 0 | 0 | 105 |  |
| 127 | #37 | narrate | c49/text | 1 |  | claude-haiku-5-5 | 9280 | end | 730 | 1545 | 663 | 0 | 455 |  |
| 128 | #37 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8651 | end | 1194 | 1106 | 700 | 0 | 327 |  |
| 129 | #38 | judge | c50/judge | 1 |  | claude-haiku-5-5 | 3571 | end | 460 | 418 | 687 | 0 | 194 |  |
| 130 | #38 | judge | c50/judge | 2 |  | claude-haiku-5-5 | 2107 | end | 515 | 196 | 687 | 0 | 230 |  |
| 131 | #38 | reward | c50/reward | 1 |  | claude-haiku-5-5 | 3479 | end | 2300 | 602 | 0 | 0 | 350 |  |
| 132 | #38 | narrate | c50/text | 1 |  | claude-haiku-5-5 | 7309 | end | 790 | 1077 | 663 | 0 | 421 |  |
| 133 | #38 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6835 | end | 1154 | 1106 | 700 | 0 | 312 |  |
| 134 | #39 | judge | c51/judge | 1 |  | claude-haiku-5-5 | 3655 | end | 465 | 449 | 687 | 0 | 256 |  |
| 135 | #39 | judge | c51/judge | 2 |  | claude-haiku-5-5 | 4353 | end | 505 | 618 | 687 | 0 | 186 |  |
| 136 | #39 | judge | c51/judge | 1 |  | claude-haiku-5-5 | 4704 | end | 520 | 682 | 687 | 0 | 209 |  |
| 137 | #39 | reward | c51/reward | 1 |  | claude-haiku-5-5 | 3511 | end | 2274 | 510 | 0 | 0 | 132 |  |
| 138 | #39 | narrate | c51/text | 1 |  | claude-haiku-5-5 | 8029 | end | 814 | 1298 | 663 | 0 | 343 |  |
| 139 | #39 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7534 | end | 1111 | 1399 | 700 | 0 | 351 |  |
| 140 | #40 | judge | c52/judge | 1 |  | claude-haiku-5-5 | 1703 | end | 467 | 176 | 687 | 0 | 215 |  |
| 141 | #40 | reward | c52/reward | 1 |  | claude-haiku-5-5 | 2775 | end | 2304 | 388 | 0 | 0 | 143 |  |
| 142 | #40 | narrate | c52/text | 1 |  | claude-haiku-5-5 | 6303 | end | 797 | 832 | 663 | 0 | 428 |  |
| 143 | #41 | judge | c53/judge | 1 |  | claude-haiku-5-5 | 2179 | end | 483 | 175 | 687 | 0 | 216 |  |
| 144 | #41 | relate | c53/relate | 1 |  | claude-haiku-5-5 | 3204 | end | 454 | 283 | 716 | 0 | 94 |  |
| 145 | #41 | reward | c53/reward | 1 |  | claude-haiku-5-5 | 2053 | end | 2318 | 213 | 0 | 0 | 129 |  |
| 146 | #41 | narrate | c53/text | 1 |  | claude-haiku-5-5 | 6184 | end | 944 | 924 | 663 | 0 | 432 |  |
| 147 | #42 | judge | c54/judge | 1 |  | claude-haiku-5-5 | 1675 | end | 475 | 176 | 687 | 0 | 220 |  |
| 148 | #42 | reward | c54/reward | 1 |  | claude-haiku-5-5 | 3133 | end | 2334 | 301 | 0 | 0 | 122 |  |
| 149 | #42 | narrate | c54/text | 1 |  | claude-haiku-5-5 | 9609 | end | 816 | 1783 | 663 | 0 | 396 |  |
| 150 | #43 | judge | c55/judge | 1 |  | claude-haiku-5-5 | 4905 | end | 455 | 502 | 687 | 0 | 179 |  |
| 151 | #43 | judge | c55/judge | 2 |  | claude-haiku-5-5 | 4957 | end | 510 | 148 | 687 | 0 | 194 |  |
| 152 | #43 | reward | c55/reward | 1 |  | claude-haiku-5-5 | 3527 | end | 2260 | 468 | 0 | 0 | 112 |  |
| 153 | #43 | narrate | c55/text | 1 |  | claude-haiku-5-5 | 6480 | end | 742 | 1050 | 663 | 0 | 274 |  |
| 154 | #44 | judge | c56/judge | 1 |  | claude-haiku-5-5 | 3252 | end | 449 | 421 | 687 | 0 | 175 |  |
| 155 | #44 | judge | c56/judge | 2 |  | claude-haiku-5-5 | 1314 | end | 504 | 158 | 687 | 0 | 219 |  |
| 156 | #44 | reward | c56/reward | 1 |  | claude-haiku-5-5 | 2939 | end | 2244 | 480 | 0 | 0 | 222 |  |
| 157 | #44 | narrate | c56/text | 1 |  | claude-haiku-5-5 | 9282 | end | 782 | 1484 | 663 | 0 | 425 |  |
| 158 | #45 | judge | c57/judge | 1 |  | claude-haiku-5-5 | 1639 | end | 449 | 190 | 687 | 0 | 228 |  |
| 159 | #45 | relate | c57/relate | 1 |  | claude-haiku-5-5 | 1276 | end | 484 | 72 | 716 | 0 | 79 |  |
| 160 | #45 | reward | c57/reward | 1 |  | claude-haiku-5-5 | 1593 | end | 2306 | 147 | 0 | 0 | 15 |  |
| 161 | #45 | narrate | c57/text | 1 |  | claude-haiku-5-5 | 6268 | end | 946 | 810 | 663 | 0 | 401 |  |
| 162 | #47 | judge | c58/judge | 1 |  | claude-haiku-5-5 | 1885 | end | 465 | 225 | 687 | 0 | 257 |  |
| 163 | #47 | reward | c58/reward | 1 |  | claude-haiku-5-5 | 3064 | end | 2360 | 447 | 0 | 0 | 111 |  |
| 164 | #47 | narrate | c58/text | 1 |  | claude-haiku-5-5 | 7087 | end | 850 | 1012 | 663 | 0 | 419 |  |
| 165 | #47 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8411 | end | 1131 | 1528 | 700 | 0 | 347 |  |
| 166 | #48 | judge | c59/judge | 1 |  | claude-haiku-5-5 | 2723 | end | 450 | 191 | 687 | 0 | 230 |  |
| 167 | #48 | relate | c59/relate | 1 |  | claude-haiku-5-5 | 1559 | end | 424 | 95 | 716 | 0 | 99 |  |
| 168 | #48 | reward | c59/reward | 1 |  | claude-haiku-5-5 | 2964 | end | 2285 | 377 | 0 | 0 | 126 |  |
| 169 | #48 | relate | c59/relate | 2 |  | claude-haiku-5-5 | 3646 | end | 456 | 310 | 716 | 0 | 88 |  |
| 170 | #48 | narrate | c59/text | 1 |  | claude-haiku-5-5 | 6076 | end | 948 | 922 | 663 | 0 | 350 |  |
| 171 | #49 | judge | c60/judge | 1 |  | claude-haiku-5-5 | 4802 | end | 464 | 673 | 687 | 0 | 202 |  |
| 172 | #49 | judge | c60/judge | 2 |  | claude-haiku-5-5 | 3561 | end | 519 | 388 | 687 | 0 | 159 |  |
| 173 | #49 | reward | c60/reward | 1 |  | claude-haiku-5-5 | 3013 | end | 2228 | 402 | 0 | 0 | 105 |  |
| 174 | #49 | narrate | c60/text | 1 |  | claude-haiku-5-5 | 5805 | end | 710 | 862 | 663 | 0 | 370 |  |
| 175 | #50 | judge | c61/judge | 1 |  | claude-haiku-5-5 | 3133 | end | 457 | 376 | 687 | 0 | 176 |  |
| 176 | #50 | judge | c61/judge | 2 |  | claude-haiku-5-5 | 2103 | end | 512 | 161 | 687 | 0 | 214 |  |
| 177 | #50 | reward | c61/reward | 1 |  | claude-haiku-5-5 | 3448 | end | 2286 | 547 | 0 | 0 | 206 |  |
| 178 | #50 | narrate | c61/text | 1 |  | claude-haiku-5-5 | 7575 | end | 764 | 1138 | 663 | 0 | 301 |  |
