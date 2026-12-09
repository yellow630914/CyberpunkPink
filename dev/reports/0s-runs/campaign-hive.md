# 0s 長局 hive 帳本

自動產生（tests/real-ai；2026-12-09T16:47:49.997Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 394 | 446146 | 251976 | 88111 | 599 | 0 | 0 | 1925.6 | 0.1716 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| #1 | 2 | narrate | 2750 | 0 | 0.0007 |
| #2 | 6 | narrate、flavor_roster、judge、relate、reward | 12261 | 0 | 0.0026 |
| #3 | 3 | judge、reward、narrate | 6045 | 0 | 0.0012 |
| #4 | 1 | narrate | 1397 | 0 | 0.0003 |
| #7 | 6 | narrate、flavor_roster、judge、relate、reward | 12202 | 0 | 0.0026 |
| #8 | 3 | judge、reward、narrate | 6564 | 0 | 0.0014 |
| #9 | 3 | judge、reward、narrate | 5996 | 0 | 0.0012 |
| #11 | 2 | narrate | 3995 | 0 | 0.0013 |
| #15 | 4 | judge、reward、narrate、flavor_roster | 8353 | 0 | 0.0016 |
| #16 | 1 | narrate | 1979 | 0 | 0.0005 |
| #18 | 4 | judge、reward、narrate、flavor_roster | 9078 | 0 | 0.0019 |
| #20 | 4 | judge、reward、narrate、flavor_roster | 9285 | 0 | 0.0021 |
| #22 | 3 | judge、reward、narrate | 6218 | 0 | 0.0013 |
| #24 | 3 | judge、reward、narrate | 5576 | 0 | 0.0010 |
| #25 | 3 | judge、reward、narrate | 6107 | 0 | 0.0013 |
| #26 | 3 | judge、reward、narrate | 6315 | 0 | 0.0014 |
| #28 | 3 | judge、reward、narrate | 6143 | 0 | 0.0012 |
| #29 | 3 | judge、reward、narrate | 5952 | 0 | 0.0012 |
| #30 | 4 | judge、reward、narrate、flavor_roster | 10068 | 0 | 0.0024 |
| #31 | 3 | judge、reward、narrate | 5920 | 0 | 0.0012 |
| #33 | 2 | narrate | 3164 | 0 | 0.0009 |
| #34 | 6 | narrate、flavor_roster、judge、relate、reward | 12034 | 0 | 0.0026 |
| #35 | 7 | narrate、flavor_roster、judge、relate、reward | 16592 | 0 | 0.0039 |
| #36 | 4 | judge、reward、relate、narrate | 7785 | 0 | 0.0014 |
| #39 | 4 | judge、relate、reward、narrate | 8166 | 0 | 0.0017 |
| #40 | 5 | judge、reward、relate、narrate、flavor_roster | 11515 | 0 | 0.0027 |
| #41 | 5 | judge、reward、relate、narrate、flavor_roster | 9560 | 0 | 0.0017 |
| #43 | 2 | narrate | 3290 | 0 | 0.0010 |
| #44 | 1 | narrate | 1789 | 0 | 0.0005 |
| #45 | 6 | narrate、flavor_roster、judge、relate、reward | 12349 | 0 | 0.0026 |
| #46 | 4 | narrate、flavor_roster、relate | 8116 | 0 | 0.0021 |
| #47 | 7 | narrate、flavor_roster、judge、scene_gate、reward、relate | 14536 | 0 | 0.0028 |
| #48 | 3 | judge、reward、narrate | 5715 | 0 | 0.0011 |
| #49 | 3 | judge、reward、narrate | 6595 | 0 | 0.0015 |
| #50 | 3 | judge、reward、narrate | 6055 | 0 | 0.0012 |
| #51 | 5 | judge、relate、reward、narrate | 10163 | 0 | 0.0020 |
| #54 | 1 | narrate | 1405 | 0 | 0.0004 |
| #57 | 3 | judge、reward、narrate | 5622 | 0 | 0.0010 |
| #59 | 2 | narrate | 2923 | 0 | 0.0008 |
| #60 | 3 | judge、reward、narrate | 6300 | 0 | 0.0012 |
| #61 | 18 | narrate | 33083 | 0 | 0.0091 |
| #62 | 24 | narrate、judge、reward、scene_gate、sex_record、sink、tendency、relate | 46652 | 0 | 0.0103 |
| #63 | 4 | judge、reward、narrate、flavor_roster | 9329 | 0 | 0.0021 |
| #64 | 3 | judge、reward、narrate | 6052 | 0 | 0.0012 |
| #65 | 3 | judge、reward、narrate | 5753 | 0 | 0.0011 |
| #66 | 4 | judge、reward、narrate、flavor_roster | 8777 | 0 | 0.0019 |
| #67 | 3 | judge、reward、narrate | 6187 | 0 | 0.0013 |
| #68 | 5 | judge、reward、narrate、flavor_roster | 10986 | 0 | 0.0022 |
| #69 | 4 | judge、reward、narrate、flavor_roster | 8643 | 0 | 0.0018 |
| #70 | 18 | narrate、scene_gate、sex_record、sink、tendency、relate | 36421 | 0 | 0.0090 |
| #71 | 5 | judge、reward、narrate、flavor_roster | 10126 | 0 | 0.0020 |
| #72 | 4 | judge、reward、narrate、flavor_roster | 8686 | 0 | 0.0018 |
| #73 | 3 | judge、reward、narrate | 5921 | 0 | 0.0012 |
| #74 | 4 | judge、relate、reward、narrate | 7550 | 0 | 0.0015 |
| #75 | 15 | narrate、scene_gate、sex_record、sink、tendency、relate | 30701 | 0 | 0.0072 |
| #76 | 5 | judge、reward、narrate、flavor_roster | 10940 | 0 | 0.0022 |
| #77 | 3 | judge、reward、narrate | 6515 | 0 | 0.0014 |
| #78 | 3 | judge、reward、narrate | 6458 | 0 | 0.0014 |
| #79 | 3 | judge、reward、narrate | 6548 | 0 | 0.0014 |
| #80 | 20 | narrate、scene_gate、sex_record、sink、tendency、relate | 40009 | 0 | 0.0101 |
| #81 | 4 | judge、reward、narrate、flavor_roster | 9512 | 0 | 0.0022 |
| #82 | 7 | narrate、scene_gate | 12671 | 0 | 0.0032 |
| #83 | 13 | narrate、scene_gate、sex_record、sink、tendency、relate | 23781 | 0 | 0.0056 |
| #84 | 5 | judge、reward、relate、narrate、flavor_roster | 10673 | 0 | 0.0021 |
| #85 | 3 | judge、reward、narrate | 6083 | 0 | 0.0012 |
| #86 | 3 | judge、reward、narrate | 6356 | 0 | 0.0013 |
| #87 | 3 | judge、reward、narrate | 5743 | 0 | 0.0010 |
| #88 | 12 | narrate、scene_gate、sex_record、sink、tendency、relate | 20031 | 0 | 0.0043 |
| #89 | 5 | judge、reward、narrate、flavor_roster | 10372 | 0 | 0.0018 |
| #90 | 5 | judge、relate、reward、narrate | 8281 | 0 | 0.0013 |
| #91 | 4 | judge、reward、narrate、flavor_roster | 8036 | 0 | 0.0014 |
| #92 | 5 | judge、reward、narrate、flavor_roster | 10919 | 0 | 0.0022 |
| #93 | 3 | judge、reward、narrate | 5469 | 0 | 0.0010 |
| #94 | 3 | judge、reward、narrate | 5676 | 0 | 0.0010 |
| #95 | 3 | judge、reward、narrate | 5641 | 0 | 0.0010 |
| #96 | 3 | judge、reward、narrate | 6023 | 0 | 0.0012 |
| #97 | 3 | judge、reward、narrate | 6251 | 0 | 0.0013 |
| #98 | 3 | judge、reward、narrate | 5603 | 0 | 0.0010 |
| #99 | 13 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 22566 | 0 | 0.0046 |
| #100 | 3 | judge、reward、narrate | 5930 | 0 | 0.0012 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | #1 | narrate | / | 1 |  | claude-haiku-5-5 | 3772 | end | 709 | 554 | 0 | 0 | 191 |  |
| 2 | #1 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 3448 | end | 983 | 504 | 0 | 0 | 144 |  |
| 3 | #2 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 4908 | end | 881 | 735 | 0 | 0 | 182 |  |
| 4 | #2 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7134 | end | 1165 | 1122 | 583 | 0 | 313 |  |
| 5 | #2 | judge | c3/judge | 1 |  | claude-haiku-5-5 | 1791 | end | 484 | 186 | 570 | 0 | 231 |  |
| 6 | #2 | relate | c3/relate | 1 |  | claude-haiku-5-5 | 3077 | end | 466 | 278 | 599 | 0 | 100 |  |
| 7 | #2 | reward | c3/reward | 1 |  | claude-haiku-5-5 | 2926 | end | 2330 | 354 | 0 | 0 | 232 |  |
| 8 | #2 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 7122 | end | 1398 | 1110 | 0 | 0 | 491 |  |
| 9 | #3 | judge | c4/judge | 1 |  | claude-haiku-5-5 | 3140 | end | 457 | 333 | 570 | 0 | 219 |  |
| 10 | #3 | reward | c4/reward | 1 |  | claude-haiku-5-5 | 2925 | end | 2298 | 280 | 0 | 0 | 131 |  |
| 11 | #3 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 6059 | end | 1129 | 978 | 0 | 0 | 305 |  |
| 12 | #4 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 2900 | end | 901 | 496 | 0 | 0 | 128 |  |
| 13 | #7 | narrate | c7/text | 1 |  | claude-haiku-5-5 | 5293 | end | 885 | 831 | 0 | 0 | 333 |  |
| 14 | #7 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6121 | end | 1147 | 950 | 583 | 0 | 303 |  |
| 15 | #7 | judge | c8/judge | 1 |  | claude-haiku-5-5 | 3020 | end | 496 | 371 | 570 | 0 | 236 |  |
| 16 | #7 | relate | c8/relate | 1 |  | claude-haiku-5-5 | 1577 | end | 442 | 84 | 599 | 0 | 103 |  |
| 17 | #7 | reward | c8/reward | 1 |  | claude-haiku-5-5 | 4181 | end | 2250 | 623 | 0 | 0 | 137 |  |
| 18 | #7 | narrate | c8/text | 1 |  | claude-haiku-5-5 | 7507 | end | 1378 | 993 | 0 | 0 | 475 |  |
| 19 | #8 | judge | c9/judge | 1 |  | claude-haiku-5-5 | 4229 | end | 469 | 614 | 570 | 0 | 196 |  |
| 20 | #8 | reward | c9/reward | 1 |  | claude-haiku-5-5 | 2691 | end | 2324 | 254 | 0 | 0 | 15 |  |
| 21 | #8 | narrate | c9/text | 1 |  | claude-haiku-5-5 | 6960 | end | 1159 | 1174 | 0 | 0 | 207 |  |
| 22 | #9 | judge | c10/judge | 1 |  | claude-haiku-5-5 | 2714 | end | 476 | 306 | 570 | 0 | 150 |  |
| 23 | #9 | reward | c10/reward | 1 |  | claude-haiku-5-5 | 2389 | end | 2268 | 227 | 0 | 0 | 15 |  |
| 24 | #9 | narrate | c10/text | 1 |  | claude-haiku-5-5 | 7181 | end | 1103 | 1046 | 0 | 0 | 426 |  |
| 25 | #11 | narrate | / | 1 |  | claude-haiku-5-5 | 6081 | end | 767 | 1104 | 0 | 0 | 336 |  |
| 26 | #11 | narrate | c11/text | 1 |  | claude-haiku-5-5 | 6707 | end | 1043 | 1081 | 0 | 0 | 296 |  |
| 27 | #15 | judge | c13/judge | 1 |  | claude-haiku-5-5 | 2095 | end | 464 | 161 | 570 | 0 | 274 |  |
| 28 | #15 | reward | c13/reward | 1 |  | claude-haiku-5-5 | 4327 | end | 2254 | 543 | 0 | 0 | 218 |  |
| 29 | #15 | narrate | c13/text | 1 |  | claude-haiku-5-5 | 8284 | end | 1138 | 1242 | 0 | 0 | 507 |  |
| 30 | #15 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3238 | end | 1074 | 324 | 583 | 0 | 319 |  |
| 31 | #16 | narrate | c14/text | 1 |  | claude-haiku-5-5 | 5235 | end | 1176 | 803 | 0 | 0 | 225 |  |
| 32 | #18 | judge | c15/judge | 1 |  | claude-haiku-5-5 | 2068 | end | 477 | 189 | 570 | 0 | 232 |  |
| 33 | #18 | reward | c15/reward | 1 |  | claude-haiku-5-5 | 2569 | end | 2314 | 174 | 0 | 0 | 15 |  |
| 34 | #18 | narrate | c15/text | 1 |  | claude-haiku-5-5 | 7896 | end | 1190 | 1186 | 0 | 0 | 424 |  |
| 35 | #18 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6618 | end | 1272 | 1123 | 583 | 0 | 335 |  |
| 36 | #20 | judge | c16/judge | 1 |  | claude-haiku-5-5 | 2342 | end | 469 | 179 | 570 | 0 | 223 |  |
| 37 | #20 | reward | c16/reward | 1 |  | claude-haiku-5-5 | 3412 | end | 2292 | 480 | 0 | 0 | 151 |  |
| 38 | #20 | narrate | c16/text | 1 |  | claude-haiku-5-5 | 8432 | end | 1121 | 1325 | 0 | 0 | 625 |  |
| 39 | #20 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7115 | end | 1138 | 1128 | 583 | 0 | 330 |  |
| 40 | #22 | judge | c18/judge | 1 |  | claude-haiku-5-5 | 3625 | end | 465 | 469 | 570 | 0 | 173 |  |
| 41 | #22 | reward | c18/reward | 1 |  | claude-haiku-5-5 | 5354 | end | 2260 | 430 | 0 | 0 | 107 |  |
| 42 | #22 | narrate | c18/text | 1 |  | claude-haiku-5-5 | 6637 | end | 982 | 1042 | 0 | 0 | 200 |  |
| 43 | #24 | judge | c20/judge | 1 |  | claude-haiku-5-5 | 1477 | end | 455 | 155 | 570 | 0 | 210 |  |
| 44 | #24 | reward | c20/reward | 1 |  | claude-haiku-5-5 | 3325 | end | 2274 | 407 | 0 | 0 | 251 |  |
| 45 | #24 | narrate | c20/text | 1 |  | claude-haiku-5-5 | 5419 | end | 945 | 770 | 0 | 0 | 427 |  |
| 46 | #25 | judge | c21/judge | 1 |  | claude-haiku-5-5 | 3013 | end | 469 | 316 | 570 | 0 | 190 |  |
| 47 | #25 | reward | c21/reward | 1 |  | claude-haiku-5-5 | 3188 | end | 2296 | 340 | 0 | 0 | 15 |  |
| 48 | #25 | narrate | c21/text | 1 |  | claude-haiku-5-5 | 6901 | end | 1018 | 1098 | 0 | 0 | 319 |  |
| 49 | #26 | judge | c22/judge | 1 |  | claude-haiku-5-5 | 3343 | end | 456 | 335 | 570 | 0 | 177 |  |
| 50 | #26 | reward | c22/reward | 1 |  | claude-haiku-5-5 | 3108 | end | 2298 | 445 | 0 | 0 | 221 |  |
| 51 | #26 | narrate | c22/text | 1 |  | claude-haiku-5-5 | 8004 | end | 1037 | 1174 | 0 | 0 | 543 |  |
| 52 | #28 | judge | c23/judge | 1 |  | claude-haiku-5-5 | 1775 | end | 469 | 189 | 570 | 0 | 228 |  |
| 53 | #28 | reward | c23/reward | 1 |  | claude-haiku-5-5 | 2993 | end | 2354 | 403 | 0 | 0 | 228 |  |
| 54 | #28 | narrate | c23/text | 1 |  | claude-haiku-5-5 | 6929 | end | 1099 | 1059 | 0 | 0 | 292 |  |
| 55 | #29 | judge | c24/judge | 1 |  | claude-haiku-5-5 | 2170 | end | 479 | 270 | 570 | 0 | 171 |  |
| 56 | #29 | reward | c24/reward | 1 |  | claude-haiku-5-5 | 3263 | end | 2328 | 245 | 0 | 0 | 15 |  |
| 57 | #29 | narrate | c24/text | 1 |  | claude-haiku-5-5 | 6588 | end | 1044 | 1016 | 0 | 0 | 319 |  |
| 58 | #30 | judge | c25/judge | 1 |  | claude-haiku-5-5 | 2117 | end | 462 | 211 | 570 | 0 | 260 |  |
| 59 | #30 | reward | c25/reward | 1 |  | claude-haiku-5-5 | 3153 | end | 2330 | 484 | 0 | 0 | 221 |  |
| 60 | #30 | narrate | c25/text | 1 |  | claude-haiku-5-5 | 8641 | end | 1089 | 1302 | 0 | 0 | 478 |  |
| 61 | #30 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 9626 | end | 1236 | 1801 | 583 | 0 | 340 |  |
| 62 | #31 | judge | c26/judge | 1 |  | claude-haiku-5-5 | 2348 | end | 468 | 197 | 570 | 0 | 250 |  |
| 63 | #31 | reward | c26/reward | 1 |  | claude-haiku-5-5 | 3197 | end | 2276 | 344 | 0 | 0 | 208 |  |
| 64 | #31 | narrate | c26/text | 1 |  | claude-haiku-5-5 | 7349 | end | 1009 | 1056 | 0 | 0 | 503 |  |
| 65 | #33 | narrate | / | 1 |  | claude-haiku-5-5 | 4341 | end | 721 | 631 | 0 | 0 | 239 |  |
| 66 | #33 | narrate | c28/text | 1 |  | claude-haiku-5-5 | 5966 | end | 986 | 826 | 0 | 0 | 409 |  |
| 67 | #34 | narrate | c29/text | 1 |  | claude-haiku-5-5 | 5922 | end | 877 | 946 | 0 | 0 | 297 |  |
| 68 | #34 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7908 | end | 1143 | 1276 | 583 | 0 | 333 |  |
| 69 | #34 | judge | c30/judge | 1 |  | claude-haiku-5-5 | 2969 | end | 487 | 343 | 570 | 0 | 159 |  |
| 70 | #34 | relate | c30/relate | 1 |  | claude-haiku-5-5 | 2681 | end | 402 | 227 | 599 | 0 | 97 |  |
| 71 | #34 | reward | c30/reward | 1 |  | claude-haiku-5-5 | 1759 | end | 2267 | 201 | 0 | 0 | 142 |  |
| 72 | #34 | narrate | c30/text | 1 |  | claude-haiku-5-5 | 5389 | end | 1316 | 797 | 0 | 0 | 321 |  |
| 73 | #35 | narrate | c31/text | 1 |  | claude-haiku-5-5 | 6193 | end | 875 | 977 | 0 | 0 | 297 |  |
| 74 | #35 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 4990 | end | 1279 | 520 | 583 | 0 | 459 |  |
| 75 | #35 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 8512 | end | 1308 | 1637 | 583 | 0 | 324 |  |
| 76 | #35 | judge | c32/judge | 1 |  | claude-haiku-5-5 | 3335 | end | 454 | 337 | 570 | 0 | 207 |  |
| 77 | #35 | relate | c32/relate | 1 |  | claude-haiku-5-5 | 3833 | end | 472 | 352 | 599 | 0 | 105 |  |
| 78 | #35 | reward | c32/reward | 1 |  | claude-haiku-5-5 | 2912 | end | 2327 | 336 | 0 | 0 | 104 |  |
| 79 | #35 | narrate | c32/text | 1 |  | claude-haiku-5-5 | 11289 | end | 1444 | 1939 | 0 | 0 | 479 |  |
| 80 | #36 | judge | c33/judge | 1 |  | claude-haiku-5-5 | 3300 | end | 491 | 399 | 570 | 0 | 191 |  |
| 81 | #36 | reward | c33/reward | 1 |  | claude-haiku-5-5 | 2806 | end | 2359 | 315 | 0 | 0 | 149 |  |
| 82 | #36 | relate | c33/relate | 1 |  | claude-haiku-5-5 | 3529 | end | 496 | 251 | 599 | 0 | 100 |  |
| 83 | #36 | narrate | c33/text | 1 |  | claude-haiku-5-5 | 5921 | end | 1412 | 893 | 0 | 0 | 361 |  |
| 84 | #39 | judge | c34/judge | 1 |  | claude-haiku-5-5 | 4394 | end | 487 | 597 | 570 | 0 | 212 |  |
| 85 | #39 | relate | c34/relate | 1 |  | claude-haiku-5-5 | 3928 | end | 444 | 258 | 599 | 0 | 91 |  |
| 86 | #39 | reward | c34/reward | 1 |  | claude-haiku-5-5 | 2837 | end | 2309 | 233 | 0 | 0 | 116 |  |
| 87 | #39 | narrate | c34/text | 1 |  | claude-haiku-5-5 | 8144 | end | 1274 | 1395 | 0 | 0 | 396 |  |
| 88 | #40 | judge | c35/judge | 1 |  | claude-haiku-5-5 | 2967 | end | 498 | 352 | 570 | 0 | 205 |  |
| 89 | #40 | reward | c35/reward | 1 |  | claude-haiku-5-5 | 6537 | end | 2228 | 801 | 0 | 0 | 254 |  |
| 90 | #40 | relate | c35/relate | 1 |  | claude-haiku-5-5 | 3426 | end | 416 | 337 | 599 | 0 | 91 |  |
| 91 | #40 | narrate | c35/text | 1 |  | claude-haiku-5-5 | 6721 | end | 1251 | 1002 | 0 | 0 | 446 |  |
| 92 | #40 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8244 | end | 1133 | 1745 | 583 | 0 | 411 |  |
| 93 | #41 | judge | c36/judge | 1 |  | claude-haiku-5-5 | 2892 | end | 484 | 345 | 570 | 0 | 204 |  |
| 94 | #41 | reward | c36/reward | 1 |  | claude-haiku-5-5 | 2322 | end | 2216 | 157 | 0 | 0 | 15 |  |
| 95 | #41 | relate | c36/relate | 1 |  | claude-haiku-5-5 | 4240 | end | 394 | 333 | 599 | 0 | 91 |  |
| 96 | #41 | narrate | c36/text | 1 |  | claude-haiku-5-5 | 7201 | end | 1336 | 1093 | 0 | 0 | 402 |  |
| 97 | #41 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3334 | end | 1093 | 357 | 583 | 0 | 336 |  |
| 98 | #43 | narrate | / | 1 |  | claude-haiku-5-5 | 6284 | end | 719 | 900 | 0 | 0 | 309 |  |
| 99 | #43 | narrate | c37/text | 1 |  | claude-haiku-5-5 | 5061 | end | 902 | 769 | 0 | 0 | 243 |  |
| 100 | #44 | narrate | c38/text | 1 |  | claude-haiku-5-5 | 4766 | end | 1048 | 741 | 0 | 0 | 225 |  |
| 101 | #45 | narrate | c39/text | 1 |  | claude-haiku-5-5 | 5712 | end | 891 | 904 | 0 | 0 | 201 |  |
| 102 | #45 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6249 | end | 1139 | 1055 | 583 | 0 | 323 |  |
| 103 | #45 | judge | c40/judge | 1 |  | claude-haiku-5-5 | 1733 | end | 500 | 204 | 570 | 0 | 247 |  |
| 104 | #45 | relate | c40/relate | 1 |  | claude-haiku-5-5 | 3597 | end | 532 | 275 | 599 | 0 | 98 |  |
| 105 | #45 | reward | c40/reward | 1 |  | claude-haiku-5-5 | 2821 | end | 2385 | 288 | 0 | 0 | 134 |  |
| 106 | #45 | narrate | c40/text | 1 |  | claude-haiku-5-5 | 6168 | end | 1468 | 956 | 0 | 0 | 300 |  |
| 107 | #46 | narrate | c41/text | 1 |  | claude-haiku-5-5 | 4846 | end | 903 | 779 | 0 | 0 | 165 |  |
| 108 | #46 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8275 | end | 1119 | 1360 | 583 | 0 | 338 |  |
| 109 | #46 | relate | c42/relate | 1 |  | claude-haiku-5-5 | 3352 | end | 276 | 297 | 599 | 0 | 80 |  |
| 110 | #46 | narrate | c42/text | 1 |  | claude-haiku-5-5 | 7046 | end | 1206 | 994 | 0 | 0 | 422 |  |
| 111 | #47 | narrate | c43/text | 1 |  | claude-haiku-5-5 | 3970 | end | 891 | 631 | 0 | 0 | 150 |  |
| 112 | #47 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 5781 | end | 1111 | 945 | 583 | 0 | 322 |  |
| 113 | #47 | judge | c44/judge | 1 |  | claude-haiku-5-5 | 3344 | end | 493 | 337 | 570 | 0 | 231 |  |
| 114 | #47 | scene_gate | c44/gate | 1 | 是 | claude-haiku-5-5 | 1646 | end | 914 | 109 | 927 | 0 | 126 |  |
| 115 | #47 | reward | c44/reward | 1 |  | claude-haiku-5-5 | 3154 | end | 2383 | 598 | 0 | 0 | 285 |  |
| 116 | #47 | relate | c44/relate | 1 |  | claude-haiku-5-5 | 3774 | end | 522 | 271 | 599 | 0 | 101 |  |
| 117 | #47 | narrate | c44/text | 1 |  | claude-haiku-5-5 | 7837 | end | 1524 | 1128 | 0 | 0 | 546 |  |
| 118 | #48 | judge | c45/judge | 1 |  | claude-haiku-5-5 | 3241 | end | 462 | 275 | 570 | 0 | 145 |  |
| 119 | #48 | reward | c45/reward | 1 |  | claude-haiku-5-5 | 3081 | end | 2244 | 418 | 0 | 0 | 147 |  |
| 120 | #48 | narrate | c45/text | 1 |  | claude-haiku-5-5 | 4277 | end | 1077 | 669 | 0 | 0 | 191 |  |
| 121 | #49 | judge | c46/judge | 1 |  | claude-haiku-5-5 | 3499 | end | 464 | 360 | 570 | 0 | 168 |  |
| 122 | #49 | reward | c46/reward | 1 |  | claude-haiku-5-5 | 4330 | end | 2286 | 489 | 0 | 0 | 289 |  |
| 123 | #49 | narrate | c46/text | 1 |  | claude-haiku-5-5 | 8283 | end | 1164 | 1262 | 0 | 0 | 431 |  |
| 124 | #50 | judge | c47/judge | 1 |  | claude-haiku-5-5 | 1726 | end | 459 | 172 | 570 | 0 | 213 |  |
| 125 | #50 | reward | c47/reward | 1 |  | claude-haiku-5-5 | 3681 | end | 2312 | 547 | 0 | 0 | 261 |  |
| 126 | #50 | narrate | c47/text | 1 |  | claude-haiku-5-5 | 5389 | end | 1136 | 859 | 0 | 0 | 404 |  |
| 127 | #51 | judge | c48/judge | 1 |  | claude-haiku-5-5 | 3848 | end | 488 | 333 | 570 | 0 | 149 |  |
| 128 | #51 | relate | c48/relate | 1 |  | claude-haiku-5-5 | 3480 | end | 332 | 383 | 599 | 0 | 84 |  |
| 129 | #51 | reward | c48/reward | 1 |  | claude-haiku-5-5 | 4459 | end | 2149 | 695 | 0 | 0 | 121 |  |
| 130 | #51 | reward | c48/reward | 2 |  | claude-haiku-5-5 | 3438 | end | 2209 | 373 | 0 | 0 | 123 |  |
| 131 | #51 | narrate | c48/text | 1 |  | claude-haiku-5-5 | 6222 | end | 1147 | 885 | 0 | 0 | 368 |  |
| 132 | #54 | narrate | / | 1 |  | claude-haiku-5-5 | 5201 | end | 651 | 754 | 0 | 0 | 175 |  |
| 133 | #57 | judge | c51/judge | 1 |  | claude-haiku-5-5 | 2141 | end | 463 | 173 | 570 | 0 | 228 |  |
| 134 | #57 | reward | c51/reward | 1 |  | claude-haiku-5-5 | 3301 | end | 2318 | 498 | 0 | 0 | 143 |  |
| 135 | #57 | narrate | c51/text | 1 |  | claude-haiku-5-5 | 3988 | end | 965 | 635 | 0 | 0 | 137 |  |
| 136 | #59 | narrate | / | 1 |  | claude-haiku-5-5 | 5165 | end | 725 | 673 | 0 | 0 | 355 |  |
| 137 | #59 | narrate | c52/text | 1 |  | claude-haiku-5-5 | 3941 | end | 994 | 531 | 0 | 0 | 186 |  |
| 138 | #60 | judge | c53/judge | 1 |  | claude-haiku-5-5 | 2285 | end | 477 | 221 | 570 | 0 | 251 |  |
| 139 | #60 | reward | c53/reward | 1 |  | claude-haiku-5-5 | 3678 | end | 2344 | 655 | 0 | 0 | 316 |  |
| 140 | #60 | narrate | c53/text | 1 |  | claude-haiku-5-5 | 4941 | end | 1270 | 763 | 0 | 0 | 314 |  |
| 141 | #61 | narrate | c54/text | 1 |  | claude-haiku-5-5 | 6066 | end | 897 | 867 | 0 | 0 | 343 |  |
| 142 | #61 | narrate | c55/text | 1 |  | claude-haiku-5-5 | 4002 | end | 746 | 605 | 0 | 0 | 247 |  |
| 143 | #61 | narrate | / | 1 |  | claude-haiku-5-5 | 5718 | end | 733 | 998 | 0 | 0 | 267 |  |
| 144 | #61 | narrate | c56/text | 1 |  | claude-haiku-5-5 | 5326 | end | 1074 | 763 | 0 | 0 | 286 |  |
| 145 | #61 | narrate | c57/text | 1 |  | claude-haiku-5-5 | 4043 | end | 838 | 563 | 0 | 0 | 201 |  |
| 146 | #61 | narrate | c58/text | 1 |  | claude-haiku-5-5 | 3323 | end | 787 | 550 | 0 | 0 | 125 |  |
| 147 | #61 | narrate | / | 1 |  | claude-haiku-5-5 | 5158 | end | 715 | 731 | 0 | 0 | 227 |  |
| 148 | #61 | narrate | c59/text | 1 |  | claude-haiku-5-5 | 5276 | end | 859 | 842 | 0 | 0 | 207 |  |
| 149 | #61 | narrate | c60/text | 1 |  | claude-haiku-5-5 | 4975 | end | 886 | 723 | 0 | 0 | 181 |  |
| 150 | #61 | narrate | / | 1 |  | claude-haiku-5-5 | 11777 | end | 1117 | 1025 | 0 | 0 | 173 |  |
| 151 | #61 | narrate | / | 1 |  | claude-haiku-5-5 | 11216 | end | 899 | 947 | 0 | 0 | 140 |  |
| 152 | #61 | narrate | / | 1 |  | claude-haiku-5-5 | 8196 | end | 979 | 661 | 0 | 0 | 138 |  |
| 153 | #61 | narrate | / | 1 |  | claude-haiku-5-5 | 4999 | end | 781 | 790 | 0 | 0 | 124 |  |
| 154 | #61 | narrate | / | 1 |  | claude-haiku-5-5 | 5296 | end | 909 | 829 | 0 | 0 | 148 |  |
| 155 | #61 | narrate | / | 1 |  | claude-haiku-5-5 | 5089 | end | 793 | 826 | 0 | 0 | 129 |  |
| 156 | #61 | narrate | / | 1 |  | claude-haiku-5-5 | 5047 | end | 1029 | 782 | 0 | 0 | 124 |  |
| 157 | #61 | narrate | / | 1 |  | claude-haiku-5-5 | 5097 | end | 919 | 781 | 0 | 0 | 115 |  |
| 158 | #61 | narrate | c61/text | 1 |  | claude-haiku-5-5 | 7115 | end | 3733 | 1106 | 0 | 0 | 303 |  |
| 159 | #62 | narrate | c62/text | 1 |  | claude-haiku-5-5 | 4168 | end | 685 | 506 | 0 | 0 | 152 |  |
| 160 | #62 | narrate | / | 1 |  | claude-haiku-5-5 | 5248 | end | 657 | 936 | 0 | 0 | 266 |  |
| 161 | #62 | judge | c63/judge | 1 |  | claude-haiku-5-5 | 3331 | end | 488 | 392 | 570 | 0 | 183 |  |
| 162 | #62 | reward | c63/reward | 1 |  | claude-haiku-5-5 | 2647 | end | 2274 | 222 | 0 | 0 | 15 |  |
| 163 | #62 | narrate | c63/text | 1 |  | claude-haiku-5-5 | 5323 | end | 921 | 755 | 0 | 0 | 278 |  |
| 164 | #62 | narrate | c64/text | 1 |  | claude-haiku-5-5 | 4311 | end | 785 | 576 | 0 | 0 | 221 |  |
| 165 | #62 | narrate | / | 1 |  | claude-haiku-5-5 | 16023 | end | 1465 | 1360 | 0 | 0 | 213 |  |
| 166 | #62 | narrate | / | 1 |  | claude-haiku-5-5 | 13669 | end | 1215 | 1166 | 0 | 0 | 181 |  |
| 167 | #62 | narrate | / | 1 |  | claude-haiku-5-5 | 11456 | end | 1399 | 1151 | 0 | 0 | 230 |  |
| 168 | #62 | narrate | / | 1 |  | claude-haiku-5-5 | 4702 | end | 1027 | 818 | 0 | 0 | 164 |  |
| 169 | #62 | narrate | / | 1 |  | claude-haiku-5-5 | 5221 | end | 1449 | 815 | 0 | 0 | 173 |  |
| 170 | #62 | narrate | c65/text | 1 |  | claude-haiku-5-5 | 6162 | end | 3727 | 918 | 0 | 0 | 337 |  |
| 171 | #62 | narrate | / | 1 |  | claude-haiku-5-5 | 8551 | end | 757 | 1416 | 0 | 0 | 414 |  |
| 172 | #62 | narrate | c66/text | 1 |  | claude-haiku-5-5 | 2590 | end | 891 | 238 | 0 | 0 | 202 |  |
| 173 | #62 | scene_gate | c67/gate | 1 | 是 | claude-haiku-5-5 | 916 | end | 904 | 121 | 927 | 0 | 166 |  |
| 174 | #62 | narrate | c67/text | 1 | 是 | claude-haiku-5-5 | 5381 | end | 883 | 793 | 0 | 0 | 237 |  |
| 175 | #62 | reward | c68/reward | 1 |  | claude-haiku-5-5 | 1828 | end | 2370 | 120 | 0 | 0 | 15 |  |
| 176 | #62 | sex_record | c68/sex | 1 | 是 | claude-haiku-5-5 | 1097 | end | 686 | 74 | 638 | 0 | 89 |  |
| 177 | #62 | sink | c68/sink | 1 | 是 | claude-haiku-5-5 | 3988 | end | 607 | 431 | 601 | 0 | 97 |  |
| 178 | #62 | tendency | c68/tend | 1 | 是 | claude-haiku-5-5 | 826 | end | 444 | 10 | 527 | 0 | 11 |  |
| 179 | #62 | relate | c68/relate | 1 |  | claude-haiku-5-5 | 2218 | end | 501 | 135 | 535 | 0 | 41 |  |
| 180 | #62 | sex_record | c68/sex | 2 | 是 | claude-haiku-5-5 | 4207 | end | 731 | 370 | 638 | 0 | 99 |  |
| 181 | #62 | narrate | c68/text | 1 | 是 | claude-haiku-5-5 | 7676 | end | 1467 | 1363 | 0 | 0 | 377 |  |
| 182 | #62 | narrate | c69/text | 1 |  | claude-haiku-5-5 | 3166 | end | 747 | 450 | 0 | 0 | 207 |  |
| 183 | #63 | judge | c70/judge | 1 |  | claude-haiku-5-5 | 3454 | end | 494 | 390 | 570 | 0 | 279 |  |
| 184 | #63 | reward | c70/reward | 1 |  | claude-haiku-5-5 | 3376 | end | 2368 | 407 | 0 | 0 | 170 |  |
| 185 | #63 | narrate | c70/text | 1 |  | claude-haiku-5-5 | 6064 | end | 1051 | 881 | 0 | 0 | 345 |  |
| 186 | #63 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8497 | end | 1099 | 1486 | 583 | 0 | 270 |  |
| 187 | #64 | judge | c71/judge | 1 |  | claude-haiku-5-5 | 3042 | end | 511 | 327 | 570 | 0 | 209 |  |
| 188 | #64 | reward | c71/reward | 1 |  | claude-haiku-5-5 | 3303 | end | 2306 | 400 | 0 | 0 | 102 |  |
| 189 | #64 | narrate | c71/text | 1 |  | claude-haiku-5-5 | 6970 | end | 977 | 961 | 0 | 0 | 414 |  |
| 190 | #65 | judge | c72/judge | 1 |  | claude-haiku-5-5 | 3014 | end | 492 | 347 | 570 | 0 | 177 |  |
| 191 | #65 | reward | c72/reward | 1 |  | claude-haiku-5-5 | 2682 | end | 2266 | 379 | 0 | 0 | 146 |  |
| 192 | #65 | narrate | c72/text | 1 |  | claude-haiku-5-5 | 5292 | end | 913 | 786 | 0 | 0 | 197 |  |
| 193 | #66 | judge | c73/judge | 1 |  | claude-haiku-5-5 | 3340 | end | 482 | 352 | 570 | 0 | 199 |  |
| 194 | #66 | reward | c73/reward | 1 |  | claude-haiku-5-5 | 4104 | end | 2294 | 633 | 0 | 0 | 366 |  |
| 195 | #66 | narrate | c73/text | 1 |  | claude-haiku-5-5 | 5325 | end | 965 | 751 | 0 | 0 | 248 |  |
| 196 | #66 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6827 | end | 1158 | 989 | 583 | 0 | 206 |  |
| 197 | #67 | judge | c74/judge | 1 |  | claude-haiku-5-5 | 4433 | end | 494 | 568 | 570 | 0 | 206 |  |
| 198 | #67 | reward | c74/reward | 1 |  | claude-haiku-5-5 | 3713 | end | 2286 | 620 | 0 | 0 | 166 |  |
| 199 | #67 | narrate | c74/text | 1 |  | claude-haiku-5-5 | 3891 | end | 1013 | 636 | 0 | 0 | 180 |  |
| 200 | #68 | judge | c75/judge | 1 |  | claude-haiku-5-5 | 4115 | end | 498 | 438 | 570 | 0 | 219 |  |
| 201 | #68 | reward | c75/reward | 1 |  | claude-haiku-5-5 | 2764 | end | 2266 | 216 | 0 | 0 | 15 |  |
| 202 | #68 | narrate | c75/text | 1 |  | claude-haiku-5-5 | 6337 | end | 953 | 981 | 0 | 0 | 335 |  |
| 203 | #68 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3777 | end | 1179 | 564 | 583 | 0 | 488 |  |
| 204 | #68 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 7142 | end | 1208 | 947 | 583 | 0 | 264 |  |
| 205 | #69 | judge | c76/judge | 1 |  | claude-haiku-5-5 | 1915 | end | 512 | 201 | 570 | 0 | 240 |  |
| 206 | #69 | reward | c76/reward | 1 |  | claude-haiku-5-5 | 2986 | end | 2322 | 336 | 0 | 0 | 137 |  |
| 207 | #69 | narrate | c76/text | 1 |  | claude-haiku-5-5 | 5788 | end | 999 | 792 | 0 | 0 | 377 |  |
| 208 | #69 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6239 | end | 1115 | 1213 | 583 | 0 | 322 |  |
| 209 | #70 | narrate | c77/text | 1 |  | claude-haiku-5-5 | 4096 | end | 785 | 478 | 0 | 0 | 164 |  |
| 210 | #70 | narrate | / | 1 |  | claude-haiku-5-5 | 18725 | end | 1173 | 1378 | 0 | 0 | 153 |  |
| 211 | #70 | narrate | / | 1 |  | claude-haiku-5-5 | 15966 | end | 1141 | 1156 | 0 | 0 | 198 |  |
| 212 | #70 | narrate | / | 1 |  | claude-haiku-5-5 | 14541 | end | 1129 | 1074 | 0 | 0 | 172 |  |
| 213 | #70 | narrate | / | 1 |  | claude-haiku-5-5 | 6535 | end | 1097 | 1020 | 0 | 0 | 148 |  |
| 214 | #70 | narrate | / | 1 |  | claude-haiku-5-5 | 8281 | end | 1285 | 1342 | 0 | 0 | 228 |  |
| 215 | #70 | narrate | / | 1 |  | claude-haiku-5-5 | 5245 | end | 1125 | 836 | 0 | 0 | 171 |  |
| 216 | #70 | narrate | c78/text | 1 |  | claude-haiku-5-5 | 5105 | end | 3681 | 705 | 0 | 0 | 274 |  |
| 217 | #70 | narrate | / | 1 |  | claude-haiku-5-5 | 8301 | end | 689 | 1433 | 0 | 0 | 343 |  |
| 218 | #70 | narrate | c79/text | 1 |  | claude-haiku-5-5 | 4773 | end | 945 | 708 | 0 | 0 | 279 |  |
| 219 | #70 | scene_gate | c80/gate | 1 | 是 | claude-haiku-5-5 | 4260 | end | 841 | 624 | 927 | 0 | 146 |  |
| 220 | #70 | narrate | c80/text | 1 | 是 | claude-haiku-5-5 | 7685 | end | 903 | 976 | 0 | 0 | 362 |  |
| 221 | #70 | sex_record | c81/sex | 1 | 是 | claude-haiku-5-5 | 3000 | end | 612 | 367 | 638 | 0 | 92 |  |
| 222 | #70 | sink | c81/sink | 1 | 是 | claude-haiku-5-5 | 4147 | end | 607 | 517 | 601 | 0 | 108 |  |
| 223 | #70 | tendency | c81/tend | 1 | 是 | claude-haiku-5-5 | 698 | end | 444 | 10 | 527 | 0 | 11 |  |
| 224 | #70 | relate | c81/relate | 1 |  | claude-haiku-5-5 | 3433 | end | 442 | 174 | 535 | 0 | 41 |  |
| 225 | #70 | narrate | c81/text | 1 | 是 | claude-haiku-5-5 | 7493 | end | 1333 | 1107 | 0 | 0 | 509 |  |
| 226 | #70 | narrate | c82/text | 1 |  | claude-haiku-5-5 | 2893 | end | 747 | 309 | 0 | 0 | 263 |  |
| 227 | #71 | judge | c83/judge | 1 |  | claude-haiku-5-5 | 3571 | end | 496 | 423 | 570 | 0 | 192 |  |
| 228 | #71 | judge | c83/judge | 2 |  | claude-haiku-5-5 | 1919 | end | 576 | 202 | 570 | 0 | 248 |  |
| 229 | #71 | reward | c83/reward | 1 |  | claude-haiku-5-5 | 3419 | end | 2292 | 348 | 0 | 0 | 151 |  |
| 230 | #71 | narrate | c83/text | 1 |  | claude-haiku-5-5 | 5098 | end | 1073 | 729 | 0 | 0 | 335 |  |
| 231 | #71 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 5789 | end | 1142 | 1122 | 583 | 0 | 316 |  |
| 232 | #72 | judge | c84/judge | 1 |  | claude-haiku-5-5 | 1993 | end | 511 | 206 | 570 | 0 | 245 |  |
| 233 | #72 | reward | c84/reward | 1 |  | claude-haiku-5-5 | 3884 | end | 2326 | 247 | 0 | 0 | 15 |  |
| 234 | #72 | narrate | c84/text | 1 |  | claude-haiku-5-5 | 6124 | end | 1005 | 886 | 0 | 0 | 432 |  |
| 235 | #72 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7617 | end | 1102 | 1250 | 583 | 0 | 307 |  |
| 236 | #73 | judge | c85/judge | 1 |  | claude-haiku-5-5 | 3140 | end | 509 | 316 | 570 | 0 | 174 |  |
| 237 | #73 | reward | c85/reward | 1 |  | claude-haiku-5-5 | 2637 | end | 2308 | 333 | 0 | 0 | 159 |  |
| 238 | #73 | narrate | c85/text | 1 |  | claude-haiku-5-5 | 6377 | end | 961 | 924 | 0 | 0 | 407 |  |
| 239 | #74 | judge | c86/judge | 1 |  | claude-haiku-5-5 | 1960 | end | 527 | 159 | 570 | 0 | 210 |  |
| 240 | #74 | relate | c86/relate | 1 |  | claude-haiku-5-5 | 3482 | end | 440 | 360 | 0 | 599 | 91 |  |
| 241 | #74 | reward | c86/reward | 1 |  | claude-haiku-5-5 | 6178 | end | 2251 | 922 | 0 | 0 | 282 |  |
| 242 | #74 | narrate | c86/text | 1 |  | claude-haiku-5-5 | 4121 | end | 1173 | 549 | 0 | 0 | 184 |  |
| 243 | #75 | narrate | c87/text | 1 |  | claude-haiku-5-5 | 5321 | end | 785 | 704 | 0 | 0 | 324 |  |
| 244 | #75 | narrate | / | 1 |  | claude-haiku-5-5 | 13501 | end | 1457 | 1244 | 0 | 0 | 189 |  |
| 245 | #75 | narrate | / | 1 |  | claude-haiku-5-5 | 14649 | end | 1327 | 1654 | 0 | 0 | 201 |  |
| 246 | #75 | narrate | / | 1 |  | claude-haiku-5-5 | 8847 | end | 1277 | 1086 | 0 | 0 | 203 |  |
| 247 | #75 | narrate | c88/text | 1 |  | claude-haiku-5-5 | 5822 | end | 3595 | 780 | 0 | 0 | 290 |  |
| 248 | #75 | narrate | / | 1 |  | claude-haiku-5-5 | 8788 | end | 757 | 1651 | 0 | 0 | 454 |  |
| 249 | #75 | narrate | c89/text | 1 |  | claude-haiku-5-5 | 2858 | end | 945 | 308 | 0 | 0 | 258 |  |
| 250 | #75 | scene_gate | c90/gate | 1 | 是 | claude-haiku-5-5 | 3679 | end | 888 | 492 | 927 | 0 | 136 |  |
| 251 | #75 | narrate | c90/text | 1 | 是 | claude-haiku-5-5 | 6649 | end | 905 | 948 | 0 | 0 | 294 |  |
| 252 | #75 | sex_record | c91/sex | 1 | 是 | claude-haiku-5-5 | 3963 | end | 676 | 517 | 638 | 0 | 100 |  |
| 253 | #75 | sink | c91/sink | 1 | 是 | claude-haiku-5-5 | 3526 | end | 624 | 386 | 601 | 0 | 94 |  |
| 254 | #75 | tendency | c91/tend | 1 | 是 | claude-haiku-5-5 | 826 | end | 460 | 10 | 527 | 0 | 11 |  |
| 255 | #75 | relate | c91/relate | 1 |  | claude-haiku-5-5 | 1084 | end | 445 | 28 | 535 | 0 | 41 |  |
| 256 | #75 | narrate | c91/text | 1 | 是 | claude-haiku-5-5 | 7083 | end | 1439 | 1027 | 0 | 0 | 448 |  |
| 257 | #75 | narrate | c92/text | 1 |  | claude-haiku-5-5 | 2879 | end | 747 | 311 | 0 | 0 | 264 |  |
| 258 | #76 | judge | c93/judge | 1 |  | claude-haiku-5-5 | 3621 | end | 497 | 293 | 570 | 0 | 177 |  |
| 259 | #76 | reward | c93/reward | 1 |  | claude-haiku-5-5 | 3028 | end | 2220 | 409 | 0 | 0 | 15 |  |
| 260 | #76 | narrate | c93/text | 1 |  | claude-haiku-5-5 | 3835 | end | 903 | 570 | 0 | 0 | 249 |  |
| 261 | #76 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 4839 | end | 1259 | 541 | 583 | 0 | 478 |  |
| 262 | #76 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 6835 | end | 1288 | 1224 | 583 | 0 | 285 |  |
| 263 | #77 | judge | c94/judge | 1 |  | claude-haiku-5-5 | 3439 | end | 496 | 383 | 570 | 0 | 195 |  |
| 264 | #77 | reward | c94/reward | 1 |  | claude-haiku-5-5 | 4108 | end | 2350 | 749 | 0 | 0 | 228 |  |
| 265 | #77 | narrate | c94/text | 1 |  | claude-haiku-5-5 | 6351 | end | 1003 | 964 | 0 | 0 | 221 |  |
| 266 | #78 | judge | c95/judge | 1 |  | claude-haiku-5-5 | 3725 | end | 493 | 460 | 570 | 0 | 198 |  |
| 267 | #78 | reward | c95/reward | 1 |  | claude-haiku-5-5 | 3533 | end | 2316 | 571 | 0 | 0 | 209 |  |
| 268 | #78 | narrate | c95/text | 1 |  | claude-haiku-5-5 | 8390 | end | 987 | 1061 | 0 | 0 | 471 |  |
| 269 | #79 | judge | c96/judge | 1 |  | claude-haiku-5-5 | 4031 | end | 510 | 480 | 570 | 0 | 210 |  |
| 270 | #79 | reward | c96/reward | 1 |  | claude-haiku-5-5 | 3030 | end | 2376 | 569 | 0 | 0 | 228 |  |
| 271 | #79 | narrate | c96/text | 1 |  | claude-haiku-5-5 | 5782 | end | 1117 | 926 | 0 | 0 | 402 |  |
| 272 | #80 | narrate | c97/text | 1 |  | claude-haiku-5-5 | 5652 | end | 785 | 762 | 0 | 0 | 358 |  |
| 273 | #80 | narrate | / | 1 |  | claude-haiku-5-5 | 23044 | end | 1309 | 1201 | 0 | 0 | 215 |  |
| 274 | #80 | narrate | / | 1 |  | claude-haiku-5-5 | 18365 | end | 1063 | 705 | 0 | 0 | 136 |  |
| 275 | #80 | narrate | / | 1 |  | claude-haiku-5-5 | 19394 | end | 1185 | 1248 | 0 | 0 | 188 |  |
| 276 | #80 | narrate | / | 1 |  | claude-haiku-5-5 | 6712 | end | 989 | 1063 | 0 | 0 | 173 |  |
| 277 | #80 | narrate | / | 1 |  | claude-haiku-5-5 | 4181 | end | 1131 | 645 | 0 | 0 | 183 |  |
| 278 | #80 | narrate | / | 1 |  | claude-haiku-5-5 | 5239 | end | 959 | 947 | 0 | 0 | 144 |  |
| 279 | #80 | narrate | / | 1 |  | claude-haiku-5-5 | 8703 | end | 1143 | 1514 | 0 | 0 | 211 |  |
| 280 | #80 | narrate | / | 1 |  | claude-haiku-5-5 | 6132 | end | 1041 | 1023 | 0 | 0 | 184 |  |
| 281 | #80 | narrate | c98/text | 1 |  | claude-haiku-5-5 | 5865 | end | 3601 | 783 | 0 | 0 | 267 |  |
| 282 | #80 | narrate | / | 1 |  | claude-haiku-5-5 | 5318 | end | 757 | 715 | 0 | 0 | 312 |  |
| 283 | #80 | narrate | c99/text | 1 |  | claude-haiku-5-5 | 3343 | end | 945 | 390 | 0 | 0 | 318 |  |
| 284 | #80 | scene_gate | c100/gate | 1 | 是 | claude-haiku-5-5 | 1939 | end | 872 | 118 | 927 | 0 | 150 |  |
| 285 | #80 | narrate | c100/text | 1 | 是 | claude-haiku-5-5 | 9526 | end | 905 | 1560 | 0 | 0 | 379 |  |
| 286 | #80 | sex_record | c101/sex | 1 | 是 | claude-haiku-5-5 | 3198 | end | 644 | 462 | 638 | 0 | 90 |  |
| 287 | #80 | sink | c101/sink | 1 | 是 | claude-haiku-5-5 | 3328 | end | 597 | 478 | 601 | 0 | 94 |  |
| 288 | #80 | tendency | c101/tend | 1 | 是 | claude-haiku-5-5 | 1048 | end | 436 | 10 | 527 | 0 | 11 |  |
| 289 | #80 | relate | c101/relate | 1 |  | claude-haiku-5-5 | 1132 | end | 436 | 28 | 535 | 0 | 41 |  |
| 290 | #80 | narrate | c101/text | 1 | 是 | claude-haiku-5-5 | 10528 | end | 1365 | 1788 | 0 | 0 | 536 |  |
| 291 | #80 | narrate | c102/text | 1 |  | claude-haiku-5-5 | 3317 | end | 747 | 431 | 0 | 0 | 186 |  |
| 292 | #81 | judge | c103/judge | 1 |  | claude-haiku-5-5 | 3345 | end | 493 | 517 | 570 | 0 | 232 |  |
| 293 | #81 | reward | c103/reward | 1 |  | claude-haiku-5-5 | 3311 | end | 2310 | 545 | 0 | 0 | 342 |  |
| 294 | #81 | narrate | c103/text | 1 |  | claude-haiku-5-5 | 7534 | end | 1003 | 1203 | 0 | 0 | 484 |  |
| 295 | #81 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7294 | end | 1137 | 1151 | 583 | 0 | 351 |  |
| 296 | #82 | narrate | c104/text | 1 |  | claude-haiku-5-5 | 4615 | end | 785 | 610 | 0 | 0 | 244 |  |
| 297 | #82 | narrate | c105/text | 1 |  | claude-haiku-5-5 | 8439 | end | 1791 | 1069 | 0 | 0 | 516 |  |
| 298 | #82 | narrate | / | 1 |  | claude-haiku-5-5 | 10166 | end | 689 | 1562 | 0 | 0 | 414 |  |
| 299 | #82 | narrate | c106/text | 1 |  | claude-haiku-5-5 | 3576 | end | 945 | 356 | 0 | 0 | 303 |  |
| 300 | #82 | scene_gate | c107/gate | 1 | 是 | claude-haiku-5-5 | 1625 | end | 837 | 109 | 927 | 0 | 122 |  |
| 301 | #82 | narrate | c107/text | 1 | 是 | claude-haiku-5-5 | 6571 | end | 911 | 862 | 0 | 0 | 255 |  |
| 302 | #82 | narrate | c108/text | 1 |  | claude-haiku-5-5 | 3689 | end | 747 | 471 | 0 | 0 | 214 |  |
| 303 | #83 | narrate | c109/text | 1 |  | claude-haiku-5-5 | 5929 | end | 785 | 864 | 0 | 0 | 233 |  |
| 304 | #83 | narrate | c110/text | 1 |  | claude-haiku-5-5 | 8863 | end | 1823 | 1407 | 0 | 0 | 363 |  |
| 305 | #83 | narrate | / | 1 |  | claude-haiku-5-5 | 8207 | end | 757 | 1371 | 0 | 0 | 360 |  |
| 306 | #83 | narrate | c111/text | 1 |  | claude-haiku-5-5 | 3705 | end | 945 | 515 | 0 | 0 | 173 |  |
| 307 | #83 | scene_gate | c112/gate | 1 | 是 | claude-haiku-5-5 | 1806 | end | 902 | 129 | 927 | 0 | 160 |  |
| 308 | #83 | narrate | c112/text | 1 | 是 | claude-haiku-5-5 | 6073 | end | 913 | 915 | 0 | 0 | 298 |  |
| 309 | #83 | sex_record | c113/sex | 1 | 是 | claude-haiku-5-5 | 4358 | end | 644 | 596 | 638 | 0 | 95 |  |
| 310 | #83 | sink | c113/sink | 1 | 是 | claude-haiku-5-5 | 3854 | end | 597 | 379 | 601 | 0 | 91 |  |
| 311 | #83 | tendency | c113/tend | 1 | 是 | claude-haiku-5-5 | 729 | end | 436 | 10 | 527 | 0 | 11 |  |
| 312 | #83 | relate | c113/relate | 1 |  | claude-haiku-5-5 | 3540 | end | 436 | 144 | 535 | 0 | 41 |  |
| 313 | #83 | sex_record | c113/sex | 2 | 是 | claude-haiku-5-5 | 3478 | end | 689 | 375 | 638 | 0 | 100 |  |
| 314 | #83 | narrate | c113/text | 1 | 是 | claude-haiku-5-5 | 10466 | end | 1391 | 1692 | 0 | 0 | 483 |  |
| 315 | #83 | narrate | c114/text | 1 |  | claude-haiku-5-5 | 3454 | end | 747 | 453 | 0 | 0 | 190 |  |
| 316 | #84 | judge | c115/judge | 1 |  | claude-haiku-5-5 | 2516 | end | 536 | 232 | 570 | 0 | 255 |  |
| 317 | #84 | reward | c115/reward | 1 |  | claude-haiku-5-5 | 2280 | end | 2389 | 218 | 0 | 0 | 132 |  |
| 318 | #84 | relate | c115/relate | 1 |  | claude-haiku-5-5 | 3503 | end | 536 | 240 | 599 | 0 | 92 |  |
| 319 | #84 | narrate | c115/text | 1 |  | claude-haiku-5-5 | 7283 | end | 1335 | 1009 | 0 | 0 | 567 |  |
| 320 | #84 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7812 | end | 1123 | 1303 | 583 | 0 | 318 |  |
| 321 | #85 | judge | c116/judge | 1 |  | claude-haiku-5-5 | 3471 | end | 503 | 447 | 570 | 0 | 194 |  |
| 322 | #85 | reward | c116/reward | 1 |  | claude-haiku-5-5 | 3666 | end | 2310 | 508 | 0 | 0 | 264 |  |
| 323 | #85 | narrate | c116/text | 1 |  | claude-haiku-5-5 | 5160 | end | 1045 | 700 | 0 | 0 | 309 |  |
| 324 | #86 | judge | c117/judge | 1 |  | claude-haiku-5-5 | 4963 | end | 490 | 633 | 570 | 0 | 237 |  |
| 325 | #86 | reward | c117/reward | 1 |  | claude-haiku-5-5 | 4338 | end | 2358 | 448 | 0 | 0 | 200 |  |
| 326 | #86 | narrate | c117/text | 1 |  | claude-haiku-5-5 | 5238 | end | 1041 | 816 | 0 | 0 | 181 |  |
| 327 | #87 | judge | c118/judge | 1 |  | claude-haiku-5-5 | 2413 | end | 500 | 186 | 570 | 0 | 233 |  |
| 328 | #87 | reward | c118/reward | 1 |  | claude-haiku-5-5 | 3551 | end | 2348 | 331 | 0 | 0 | 233 |  |
| 329 | #87 | narrate | c118/text | 1 |  | claude-haiku-5-5 | 5794 | end | 1031 | 777 | 0 | 0 | 261 |  |
| 330 | #88 | narrate | c119/text | 1 |  | claude-haiku-5-5 | 4729 | end | 785 | 654 | 0 | 0 | 283 |  |
| 331 | #88 | narrate | c120/text | 1 |  | claude-haiku-5-5 | 5191 | end | 1899 | 703 | 0 | 0 | 188 |  |
| 332 | #88 | narrate | / | 1 |  | claude-haiku-5-5 | 5892 | end | 757 | 816 | 0 | 0 | 340 |  |
| 333 | #88 | narrate | c121/text | 1 |  | claude-haiku-5-5 | 5702 | end | 937 | 824 | 0 | 0 | 315 |  |
| 334 | #88 | scene_gate | c122/gate | 1 | 是 | claude-haiku-5-5 | 1239 | end | 886 | 108 | 927 | 0 | 142 |  |
| 335 | #88 | narrate | c122/text | 1 | 是 | claude-haiku-5-5 | 6647 | end | 905 | 1002 | 0 | 0 | 404 |  |
| 336 | #88 | sex_record | c123/sex | 1 | 是 | claude-haiku-5-5 | 3256 | end | 648 | 422 | 638 | 0 | 96 |  |
| 337 | #88 | sink | c123/sink | 1 | 是 | claude-haiku-5-5 | 2699 | end | 597 | 311 | 601 | 0 | 79 |  |
| 338 | #88 | tendency | c123/tend | 1 | 是 | claude-haiku-5-5 | 1259 | end | 436 | 10 | 527 | 0 | 11 |  |
| 339 | #88 | relate | c123/relate | 1 |  | claude-haiku-5-5 | 2514 | end | 436 | 104 | 535 | 0 | 41 |  |
| 340 | #88 | narrate | c123/text | 1 | 是 | claude-haiku-5-5 | 7530 | end | 1377 | 1165 | 0 | 0 | 533 |  |
| 341 | #88 | narrate | c124/text | 1 |  | claude-haiku-5-5 | 2936 | end | 747 | 274 | 0 | 0 | 248 |  |
| 342 | #89 | judge | c125/judge | 1 |  | claude-haiku-5-5 | 1710 | end | 507 | 218 | 570 | 0 | 255 |  |
| 343 | #89 | reward | c125/reward | 1 |  | claude-haiku-5-5 | 2465 | end | 2362 | 202 | 0 | 0 | 15 |  |
| 344 | #89 | narrate | c125/text | 1 |  | claude-haiku-5-5 | 6329 | end | 1039 | 1027 | 0 | 0 | 481 |  |
| 345 | #89 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3801 | end | 1192 | 458 | 583 | 0 | 417 |  |
| 346 | #89 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 3154 | end | 1221 | 410 | 583 | 0 | 380 |  |
| 347 | #90 | judge | c126/judge | 1 |  | claude-haiku-5-5 | 1477 | end | 533 | 170 | 570 | 0 | 214 |  |
| 348 | #90 | relate | c126/relate | 1 |  | claude-haiku-5-5 | 2306 | end | 480 | 78 | 599 | 0 | 88 |  |
| 349 | #90 | reward | c126/reward | 1 |  | claude-haiku-5-5 | 2785 | end | 2291 | 285 | 0 | 0 | 123 |  |
| 350 | #90 | relate | c126/relate | 2 |  | claude-haiku-5-5 | 4032 | end | 512 | 392 | 599 | 0 | 83 |  |
| 351 | #90 | narrate | c126/text | 1 |  | claude-haiku-5-5 | 4432 | end | 1199 | 573 | 0 | 0 | 318 |  |
| 352 | #91 | judge | c127/judge | 1 |  | claude-haiku-5-5 | 3709 | end | 490 | 389 | 570 | 0 | 252 |  |
| 353 | #91 | reward | c127/reward | 1 |  | claude-haiku-5-5 | 2316 | end | 2338 | 148 | 0 | 0 | 15 |  |
| 354 | #91 | narrate | c127/text | 1 |  | claude-haiku-5-5 | 6991 | end | 1011 | 899 | 0 | 0 | 443 |  |
| 355 | #91 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 4073 | end | 1204 | 404 | 583 | 0 | 377 |  |
| 356 | #92 | judge | c128/judge | 1 |  | claude-haiku-5-5 | 1483 | end | 498 | 161 | 570 | 0 | 208 |  |
| 357 | #92 | reward | c128/reward | 1 |  | claude-haiku-5-5 | 3289 | end | 2260 | 573 | 0 | 0 | 256 |  |
| 358 | #92 | narrate | c128/text | 1 |  | claude-haiku-5-5 | 8052 | end | 1015 | 1082 | 0 | 0 | 504 |  |
| 359 | #92 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 5850 | end | 1117 | 894 | 583 | 0 | 423 |  |
| 360 | #92 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 3622 | end | 1146 | 437 | 583 | 0 | 382 |  |
| 361 | #93 | judge | c129/judge | 1 |  | claude-haiku-5-5 | 3100 | end | 489 | 285 | 570 | 0 | 154 |  |
| 362 | #93 | reward | c129/reward | 1 |  | claude-haiku-5-5 | 2341 | end | 2232 | 198 | 0 | 0 | 15 |  |
| 363 | #93 | narrate | c129/text | 1 |  | claude-haiku-5-5 | 5253 | end | 885 | 810 | 0 | 0 | 212 |  |
| 364 | #94 | judge | c130/judge | 1 |  | claude-haiku-5-5 | 2503 | end | 492 | 203 | 570 | 0 | 248 |  |
| 365 | #94 | reward | c130/reward | 1 |  | claude-haiku-5-5 | 2796 | end | 2318 | 410 | 0 | 0 | 147 |  |
| 366 | #94 | narrate | c130/text | 1 |  | claude-haiku-5-5 | 4749 | end | 965 | 718 | 0 | 0 | 168 |  |
| 367 | #95 | judge | c131/judge | 1 |  | claude-haiku-5-5 | 1656 | end | 501 | 161 | 570 | 0 | 206 |  |
| 368 | #95 | reward | c131/reward | 1 |  | claude-haiku-5-5 | 2398 | end | 2298 | 177 | 0 | 0 | 15 |  |
| 369 | #95 | narrate | c131/text | 1 |  | claude-haiku-5-5 | 6628 | end | 951 | 983 | 0 | 0 | 441 |  |
| 370 | #96 | judge | c132/judge | 1 |  | claude-haiku-5-5 | 1822 | end | 491 | 199 | 570 | 0 | 251 |  |
| 371 | #96 | reward | c132/reward | 1 |  | claude-haiku-5-5 | 3658 | end | 2308 | 481 | 0 | 0 | 222 |  |
| 372 | #96 | narrate | c132/text | 1 |  | claude-haiku-5-5 | 7026 | end | 979 | 995 | 0 | 0 | 507 |  |
| 373 | #97 | judge | c133/judge | 1 |  | claude-haiku-5-5 | 1532 | end | 496 | 190 | 570 | 0 | 226 |  |
| 374 | #97 | reward | c133/reward | 1 |  | claude-haiku-5-5 | 4652 | end | 2350 | 534 | 0 | 0 | 231 |  |
| 375 | #97 | narrate | c133/text | 1 |  | claude-haiku-5-5 | 5783 | end | 1137 | 974 | 0 | 0 | 418 |  |
| 376 | #98 | judge | c134/judge | 1 |  | claude-haiku-5-5 | 2143 | end | 507 | 224 | 570 | 0 | 265 |  |
| 377 | #98 | reward | c134/reward | 1 |  | claude-haiku-5-5 | 1998 | end | 2370 | 121 | 0 | 0 | 15 |  |
| 378 | #98 | narrate | c134/text | 1 |  | claude-haiku-5-5 | 5267 | end | 1023 | 788 | 0 | 0 | 293 |  |
| 379 | #99 | narrate | c135/text | 1 |  | claude-haiku-5-5 | 6145 | end | 785 | 911 | 0 | 0 | 333 |  |
| 380 | #99 | narrate | c136/text | 1 |  | claude-haiku-5-5 | 6547 | end | 1719 | 764 | 0 | 0 | 312 |  |
| 381 | #99 | narrate | / | 1 |  | claude-haiku-5-5 | 5422 | end | 757 | 681 | 0 | 0 | 291 |  |
| 382 | #99 | narrate | c137/text | 1 |  | claude-haiku-5-5 | 4309 | end | 899 | 580 | 0 | 0 | 246 |  |
| 383 | #99 | scene_gate | c138/gate | 1 | 是 | claude-haiku-5-5 | 1149 | end | 924 | 127 | 927 | 0 | 170 |  |
| 384 | #99 | narrate | c138/text | 1 | 是 | claude-haiku-5-5 | 5914 | end | 905 | 896 | 0 | 0 | 312 |  |
| 385 | #99 | reward | c139/reward | 1 |  | claude-haiku-5-5 | 2800 | end | 2370 | 109 | 0 | 0 | 15 |  |
| 386 | #99 | sex_record | c139/sex | 1 | 是 | claude-haiku-5-5 | 3829 | end | 674 | 512 | 638 | 0 | 105 |  |
| 387 | #99 | sink | c139/sink | 1 | 是 | claude-haiku-5-5 | 3210 | end | 607 | 468 | 601 | 0 | 92 |  |
| 388 | #99 | tendency | c139/tend | 1 | 是 | claude-haiku-5-5 | 701 | end | 444 | 10 | 527 | 0 | 11 |  |
| 389 | #99 | relate | c139/relate | 1 |  | claude-haiku-5-5 | 3072 | end | 501 | 195 | 535 | 0 | 41 |  |
| 390 | #99 | narrate | c139/text | 1 | 是 | claude-haiku-5-5 | 7177 | end | 1405 | 1133 | 0 | 0 | 445 |  |
| 391 | #99 | narrate | c140/text | 1 |  | claude-haiku-5-5 | 2189 | end | 747 | 215 | 0 | 0 | 200 |  |
| 392 | #100 | judge | c141/judge | 1 |  | claude-haiku-5-5 | 3334 | end | 501 | 347 | 570 | 0 | 155 |  |
| 393 | #100 | reward | c141/reward | 1 |  | claude-haiku-5-5 | 3011 | end | 2268 | 343 | 0 | 0 | 15 |  |
| 394 | #100 | narrate | c141/text | 1 |  | claude-haiku-5-5 | 7327 | end | 921 | 980 | 0 | 0 | 479 |  |
