# 0s 長局 hive 帳本

自動產生（tests/real-ai；2026-12-09T17:08:15.186Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 722 | 812323 | 464376 | 168179 | 599 | 0 | 0 | 3610.7 | 0.3152 |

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
| #101 | 3 | judge、reward、narrate | 6158 | 0 | 0.0013 |
| #102 | 16 | narrate、scene_gate、sex_record、sink、tendency、relate | 32580 | 0 | 0.0078 |
| #103 | 3 | judge、reward、narrate | 5820 | 0 | 0.0011 |
| #104 | 14 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 24990 | 0 | 0.0052 |
| #105 | 12 | narrate、scene_gate、sex_record、sink、tendency、relate | 19663 | 0 | 0.0042 |
| #106 | 14 | narrate、scene_gate、sex_record、sink、tendency、relate | 26276 | 0 | 0.0059 |
| #107 | 3 | judge、reward、narrate | 6179 | 0 | 0.0013 |
| #108 | 3 | judge、reward、narrate | 6067 | 0 | 0.0012 |
| #109 | 5 | judge、reward、relate、narrate、flavor_roster | 11885 | 0 | 0.0027 |
| #110 | 3 | judge、reward、narrate | 6210 | 0 | 0.0013 |
| #111 | 3 | judge、reward、narrate | 6143 | 0 | 0.0012 |
| #112 | 3 | judge、reward、narrate | 6754 | 0 | 0.0015 |
| #113 | 3 | judge、reward、narrate | 5663 | 0 | 0.0010 |
| #114 | 3 | judge、reward、narrate | 5623 | 0 | 0.0010 |
| #115 | 17 | narrate、scene_gate、sex_record、sink、tendency、relate | 35288 | 0 | 0.0084 |
| #116 | 3 | judge、reward、narrate | 6466 | 0 | 0.0014 |
| #117 | 18 | narrate、scene_gate、sex_record、sink、tendency、relate | 34658 | 0 | 0.0083 |
| #118 | 6 | judge、reward、relate、narrate、flavor_roster | 13768 | 0 | 0.0029 |
| #119 | 12 | narrate、scene_gate、sex_record、sink、tendency、relate | 20565 | 0 | 0.0046 |
| #120 | 3 | judge、reward、narrate | 5376 | 0 | 0.0010 |
| #121 | 4 | judge、reward、narrate、flavor_roster | 9241 | 0 | 0.0021 |
| #122 | 6 | judge、reward、narrate、flavor_roster、memory_merge | 17049 | 0 | 0.0033 |
| #123 | 4 | judge、reward、narrate、flavor_roster | 9017 | 0 | 0.0020 |
| #124 | 3 | judge、reward、narrate | 5936 | 0 | 0.0012 |
| #125 | 12 | narrate、scene_gate、sex_record、sink、tendency、relate | 22798 | 0 | 0.0055 |
| #126 | 5 | judge、reward、relate、narrate、flavor_roster | 9829 | 0 | 0.0018 |
| #127 | 6 | judge、reward、relate、narrate、flavor_roster | 14330 | 0 | 0.0032 |
| #128 | 5 | judge、reward、narrate、flavor_roster | 10951 | 0 | 0.0022 |
| #129 | 3 | judge、reward、narrate | 6150 | 0 | 0.0013 |
| #130 | 3 | judge、reward、narrate | 5883 | 0 | 0.0012 |
| #131 | 4 | judge、reward、narrate、flavor_roster | 10049 | 0 | 0.0024 |
| #132 | 4 | judge、reward、narrate、flavor_roster | 8646 | 0 | 0.0018 |
| #133 | 4 | judge、reward、narrate、flavor_roster | 8946 | 0 | 0.0019 |
| #134 | 15 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 28385 | 0 | 0.0062 |
| #135 | 14 | narrate、scene_gate、sex_record、sink、tendency、relate | 28877 | 0 | 0.0071 |
| #136 | 3 | judge、reward、narrate | 6520 | 0 | 0.0014 |
| #137 | 7 | narrate、scene_gate | 11839 | 0 | 0.0028 |
| #138 | 16 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 31153 | 0 | 0.0067 |
| #139 | 3 | judge、reward、narrate | 5536 | 0 | 0.0010 |
| #140 | 18 | narrate、memory_merge、scene_gate、reward、sex_record、sink、tendency、relate | 37667 | 0 | 0.0084 |
| #141 | 14 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 25593 | 0 | 0.0055 |
| #143 | 3 | judge、reward、narrate | 5884 | 0 | 0.0011 |
| #144 | 4 | judge、reward、narrate、memory_merge | 8966 | 0 | 0.0015 |
| #145 | 3 | judge、reward、narrate | 5300 | 0 | 0.0009 |
| #146 | 3 | judge、reward、narrate | 6148 | 0 | 0.0013 |
| #147 | 4 | judge、reward、narrate、flavor_roster | 9026 | 0 | 0.0019 |
| #148 | 3 | judge、reward、narrate | 6355 | 0 | 0.0014 |
| #149 | 5 | judge、reward、narrate、flavor_roster、memory_merge | 10683 | 0 | 0.0020 |
| #150 | 3 | judge、reward、narrate | 5756 | 0 | 0.0011 |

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
| 395 | #101 | judge | c142/judge | 1 |  | claude-haiku-5-5 | 3892 | end | 503 | 485 | 570 | 0 | 157 |  |
| 396 | #101 | reward | c142/reward | 1 |  | claude-haiku-5-5 | 3894 | end | 2268 | 514 | 0 | 0 | 145 |  |
| 397 | #101 | narrate | c142/text | 1 |  | claude-haiku-5-5 | 5703 | end | 921 | 897 | 0 | 0 | 281 |  |
| 398 | #102 | narrate | c143/text | 1 |  | claude-haiku-5-5 | 4765 | end | 785 | 671 | 0 | 0 | 263 |  |
| 399 | #102 | narrate | / | 1 |  | claude-haiku-5-5 | 16629 | end | 1261 | 903 | 0 | 0 | 124 |  |
| 400 | #102 | narrate | / | 1 |  | claude-haiku-5-5 | 15507 | end | 1211 | 1213 | 0 | 0 | 179 |  |
| 401 | #102 | narrate | / | 1 |  | claude-haiku-5-5 | 12630 | end | 1331 | 1229 | 0 | 0 | 193 |  |
| 402 | #102 | narrate | / | 1 |  | claude-haiku-5-5 | 7459 | end | 1235 | 1227 | 0 | 0 | 179 |  |
| 403 | #102 | narrate | c144/text | 1 |  | claude-haiku-5-5 | 7379 | end | 3709 | 1040 | 0 | 0 | 451 |  |
| 404 | #102 | narrate | / | 1 |  | claude-haiku-5-5 | 4715 | end | 757 | 697 | 0 | 0 | 283 |  |
| 405 | #102 | narrate | c145/text | 1 |  | claude-haiku-5-5 | 5508 | end | 899 | 768 | 0 | 0 | 247 |  |
| 406 | #102 | scene_gate | c146/gate | 1 | 是 | claude-haiku-5-5 | 1272 | end | 915 | 114 | 927 | 0 | 153 |  |
| 407 | #102 | narrate | c146/text | 1 | 是 | claude-haiku-5-5 | 6744 | end | 913 | 996 | 0 | 0 | 247 |  |
| 408 | #102 | sex_record | c147/sex | 1 | 是 | claude-haiku-5-5 | 3327 | end | 660 | 410 | 638 | 0 | 98 |  |
| 409 | #102 | sink | c147/sink | 1 | 是 | claude-haiku-5-5 | 3446 | end | 610 | 371 | 601 | 0 | 91 |  |
| 410 | #102 | tendency | c147/tend | 1 | 是 | claude-haiku-5-5 | 651 | end | 448 | 10 | 527 | 0 | 11 |  |
| 411 | #102 | relate | c147/relate | 1 |  | claude-haiku-5-5 | 2137 | end | 439 | 104 | 535 | 0 | 41 |  |
| 412 | #102 | narrate | c147/text | 1 | 是 | claude-haiku-5-5 | 10943 | end | 1349 | 1985 | 0 | 0 | 498 |  |
| 413 | #102 | narrate | c148/text | 1 |  | claude-haiku-5-5 | 3158 | end | 747 | 345 | 0 | 0 | 302 |  |
| 414 | #103 | judge | c149/judge | 1 |  | claude-haiku-5-5 | 2276 | end | 497 | 278 | 570 | 0 | 172 |  |
| 415 | #103 | reward | c149/reward | 1 |  | claude-haiku-5-5 | 3021 | end | 2304 | 307 | 0 | 0 | 15 |  |
| 416 | #103 | narrate | c149/text | 1 |  | claude-haiku-5-5 | 6113 | end | 957 | 907 | 0 | 0 | 413 |  |
| 417 | #104 | narrate | c150/text | 1 |  | claude-haiku-5-5 | 5230 | end | 785 | 735 | 0 | 0 | 261 |  |
| 418 | #104 | narrate | c151/text | 1 |  | claude-haiku-5-5 | 6337 | end | 1581 | 847 | 0 | 0 | 315 |  |
| 419 | #104 | narrate | / | 1 |  | claude-haiku-5-5 | 5889 | end | 757 | 834 | 0 | 0 | 365 |  |
| 420 | #104 | narrate | c152/text | 1 |  | claude-haiku-5-5 | 2339 | end | 847 | 216 | 0 | 0 | 187 |  |
| 421 | #104 | scene_gate | c153/gate | 1 | 是 | claude-haiku-5-5 | 1171 | end | 921 | 106 | 927 | 0 | 145 |  |
| 422 | #104 | narrate | c153/text | 1 | 是 | claude-haiku-5-5 | 6278 | end | 945 | 902 | 0 | 0 | 302 |  |
| 423 | #104 | reward | c154/reward | 1 |  | claude-haiku-5-5 | 1757 | end | 2374 | 137 | 0 | 0 | 15 |  |
| 424 | #104 | sex_record | c154/sex | 1 | 是 | claude-haiku-5-5 | 4346 | end | 672 | 569 | 638 | 0 | 94 |  |
| 425 | #104 | sink | c154/sink | 1 | 是 | claude-haiku-5-5 | 3729 | end | 617 | 374 | 601 | 0 | 89 |  |
| 426 | #104 | tendency | c154/tend | 1 | 是 | claude-haiku-5-5 | 661 | end | 452 | 10 | 527 | 0 | 11 |  |
| 427 | #104 | relate | c154/relate | 1 |  | claude-haiku-5-5 | 2189 | end | 507 | 170 | 535 | 0 | 41 |  |
| 428 | #104 | sex_record | c154/sex | 2 | 是 | claude-haiku-5-5 | 4113 | end | 717 | 439 | 638 | 0 | 91 |  |
| 429 | #104 | narrate | c154/text | 1 | 是 | claude-haiku-5-5 | 11225 | end | 1485 | 1987 | 0 | 0 | 560 |  |
| 430 | #104 | narrate | c155/text | 1 |  | claude-haiku-5-5 | 3148 | end | 747 | 391 | 0 | 0 | 165 |  |
| 431 | #105 | narrate | c156/text | 1 |  | claude-haiku-5-5 | 3778 | end | 785 | 533 | 0 | 0 | 143 |  |
| 432 | #105 | narrate | c157/text | 1 |  | claude-haiku-5-5 | 7229 | end | 1809 | 932 | 0 | 0 | 344 |  |
| 433 | #105 | narrate | / | 1 |  | claude-haiku-5-5 | 7421 | end | 689 | 985 | 0 | 0 | 446 |  |
| 434 | #105 | narrate | c158/text | 1 |  | claude-haiku-5-5 | 4831 | end | 899 | 684 | 0 | 0 | 306 |  |
| 435 | #105 | scene_gate | c159/gate | 1 | 是 | claude-haiku-5-5 | 3695 | end | 826 | 392 | 927 | 0 | 158 |  |
| 436 | #105 | narrate | c159/text | 1 | 是 | claude-haiku-5-5 | 6824 | end | 911 | 971 | 0 | 0 | 316 |  |
| 437 | #105 | sex_record | c160/sex | 1 | 是 | claude-haiku-5-5 | 1408 | end | 594 | 73 | 638 | 0 | 94 |  |
| 438 | #105 | sink | c160/sink | 1 | 是 | claude-haiku-5-5 | 3066 | end | 592 | 341 | 601 | 0 | 97 |  |
| 439 | #105 | tendency | c160/tend | 1 | 是 | claude-haiku-5-5 | 843 | end | 432 | 10 | 527 | 0 | 11 |  |
| 440 | #105 | relate | c160/relate | 1 |  | claude-haiku-5-5 | 2222 | end | 433 | 107 | 535 | 0 | 41 |  |
| 441 | #105 | narrate | c160/text | 1 | 是 | claude-haiku-5-5 | 7330 | end | 1307 | 1033 | 0 | 0 | 371 |  |
| 442 | #105 | narrate | c161/text | 1 |  | claude-haiku-5-5 | 3258 | end | 747 | 350 | 0 | 0 | 306 |  |
| 443 | #106 | narrate | c162/text | 1 |  | claude-haiku-5-5 | 5533 | end | 785 | 713 | 0 | 0 | 319 |  |
| 444 | #106 | narrate | / | 1 |  | claude-haiku-5-5 | 10217 | end | 1315 | 1113 | 0 | 0 | 181 |  |
| 445 | #106 | narrate | c163/text | 1 |  | claude-haiku-5-5 | 10051 | end | 2851 | 1259 | 0 | 0 | 611 |  |
| 446 | #106 | narrate | / | 1 |  | claude-haiku-5-5 | 7574 | end | 757 | 1312 | 0 | 0 | 324 |  |
| 447 | #106 | narrate | c164/text | 1 |  | claude-haiku-5-5 | 4280 | end | 899 | 640 | 0 | 0 | 174 |  |
| 448 | #106 | scene_gate | c165/gate | 1 | 是 | claude-haiku-5-5 | 1538 | end | 892 | 118 | 927 | 0 | 152 |  |
| 449 | #106 | narrate | c165/text | 1 | 是 | claude-haiku-5-5 | 8994 | end | 913 | 1330 | 0 | 0 | 409 |  |
| 450 | #106 | sex_record | c166/sex | 1 | 是 | claude-haiku-5-5 | 932 | end | 662 | 86 | 638 | 0 | 103 |  |
| 451 | #106 | sink | c166/sink | 1 | 是 | claude-haiku-5-5 | 3991 | end | 607 | 475 | 601 | 0 | 132 |  |
| 452 | #106 | tendency | c166/tend | 1 | 是 | claude-haiku-5-5 | 1068 | end | 444 | 10 | 527 | 0 | 11 |  |
| 453 | #106 | relate | c166/relate | 1 |  | claude-haiku-5-5 | 1205 | end | 442 | 28 | 535 | 0 | 41 |  |
| 454 | #106 | sex_record | c166/sex | 2 | 是 | claude-haiku-5-5 | 3648 | end | 700 | 409 | 638 | 0 | 98 |  |
| 455 | #106 | narrate | c166/text | 1 | 是 | claude-haiku-5-5 | 8642 | end | 1349 | 1261 | 0 | 0 | 563 |  |
| 456 | #106 | narrate | c167/text | 1 |  | claude-haiku-5-5 | 2635 | end | 747 | 293 | 0 | 0 | 258 |  |
| 457 | #107 | judge | c168/judge | 1 |  | claude-haiku-5-5 | 3557 | end | 494 | 449 | 570 | 0 | 171 |  |
| 458 | #107 | reward | c168/reward | 1 |  | claude-haiku-5-5 | 3064 | end | 2254 | 571 | 0 | 0 | 350 |  |
| 459 | #107 | narrate | c168/text | 1 |  | claude-haiku-5-5 | 6020 | end | 977 | 864 | 0 | 0 | 352 |  |
| 460 | #108 | judge | c169/judge | 1 |  | claude-haiku-5-5 | 3254 | end | 495 | 360 | 570 | 0 | 205 |  |
| 461 | #108 | reward | c169/reward | 1 |  | claude-haiku-5-5 | 3010 | end | 2374 | 424 | 0 | 0 | 15 |  |
| 462 | #108 | narrate | c169/text | 1 |  | claude-haiku-5-5 | 5536 | end | 1027 | 817 | 0 | 0 | 253 |  |
| 463 | #109 | judge | c170/judge | 1 |  | claude-haiku-5-5 | 2843 | end | 491 | 303 | 570 | 0 | 226 |  |
| 464 | #109 | reward | c170/reward | 1 |  | claude-haiku-5-5 | 2773 | end | 2370 | 358 | 0 | 0 | 132 |  |
| 465 | #109 | relate | c170/relate | 1 |  | claude-haiku-5-5 | 3961 | end | 512 | 280 | 599 | 0 | 100 |  |
| 466 | #109 | narrate | c170/text | 1 |  | claude-haiku-5-5 | 7745 | end | 1341 | 1289 | 0 | 0 | 476 |  |
| 467 | #109 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 10597 | end | 1146 | 2043 | 583 | 0 | 347 |  |
| 468 | #110 | judge | c171/judge | 1 |  | claude-haiku-5-5 | 1701 | end | 500 | 142 | 570 | 0 | 199 |  |
| 469 | #110 | reward | c171/reward | 1 |  | claude-haiku-5-5 | 3424 | end | 2260 | 523 | 0 | 0 | 234 |  |
| 470 | #110 | narrate | c171/text | 1 |  | claude-haiku-5-5 | 8013 | end | 1037 | 1178 | 0 | 0 | 612 |  |
| 471 | #111 | judge | c172/judge | 1 |  | claude-haiku-5-5 | 2449 | end | 498 | 240 | 570 | 0 | 276 |  |
| 472 | #111 | reward | c172/reward | 1 |  | claude-haiku-5-5 | 3511 | end | 2348 | 502 | 0 | 0 | 226 |  |
| 473 | #111 | narrate | c172/text | 1 |  | claude-haiku-5-5 | 6461 | end | 1061 | 924 | 0 | 0 | 433 |  |
| 474 | #112 | judge | c173/judge | 1 |  | claude-haiku-5-5 | 2841 | end | 511 | 367 | 570 | 0 | 230 |  |
| 475 | #112 | reward | c173/reward | 1 |  | claude-haiku-5-5 | 6059 | end | 2312 | 781 | 0 | 0 | 328 |  |
| 476 | #112 | narrate | c173/text | 1 |  | claude-haiku-5-5 | 9030 | end | 1061 | 1152 | 0 | 0 | 669 |  |
| 477 | #113 | judge | c174/judge | 1 |  | claude-haiku-5-5 | 1657 | end | 501 | 187 | 570 | 0 | 229 |  |
| 478 | #113 | reward | c174/reward | 1 |  | claude-haiku-5-5 | 3799 | end | 2350 | 318 | 0 | 0 | 15 |  |
| 479 | #113 | narrate | c174/text | 1 |  | claude-haiku-5-5 | 5118 | end | 1003 | 734 | 0 | 0 | 279 |  |
| 480 | #114 | judge | c175/judge | 1 |  | claude-haiku-5-5 | 3086 | end | 494 | 299 | 570 | 0 | 178 |  |
| 481 | #114 | reward | c175/reward | 1 |  | claude-haiku-5-5 | 3926 | end | 2272 | 457 | 0 | 0 | 145 |  |
| 482 | #114 | narrate | c175/text | 1 |  | claude-haiku-5-5 | 3239 | end | 1033 | 498 | 0 | 0 | 189 |  |
| 483 | #115 | narrate | c176/text | 1 |  | claude-haiku-5-5 | 4429 | end | 785 | 617 | 0 | 0 | 275 |  |
| 484 | #115 | narrate | / | 1 |  | claude-haiku-5-5 | 17751 | end | 1285 | 960 | 0 | 0 | 167 |  |
| 485 | #115 | narrate | / | 1 |  | claude-haiku-5-5 | 17378 | end | 1477 | 1228 | 0 | 0 | 237 |  |
| 486 | #115 | narrate | / | 1 |  | claude-haiku-5-5 | 13039 | end | 1373 | 1167 | 0 | 0 | 186 |  |
| 487 | #115 | narrate | / | 1 |  | claude-haiku-5-5 | 5875 | end | 1237 | 1073 | 0 | 0 | 160 |  |
| 488 | #115 | narrate | c177/text | 1 |  | claude-haiku-5-5 | 9656 | end | 3715 | 1601 | 0 | 0 | 375 |  |
| 489 | #115 | narrate | / | 1 |  | claude-haiku-5-5 | 6789 | end | 757 | 1252 | 0 | 0 | 353 |  |
| 490 | #115 | narrate | c178/text | 1 |  | claude-haiku-5-5 | 2664 | end | 901 | 278 | 0 | 0 | 230 |  |
| 491 | #115 | scene_gate | c179/gate | 1 | 是 | claude-haiku-5-5 | 4138 | end | 912 | 483 | 927 | 0 | 147 |  |
| 492 | #115 | narrate | c179/text | 1 | 是 | claude-haiku-5-5 | 5807 | end | 905 | 909 | 0 | 0 | 310 |  |
| 493 | #115 | sex_record | c180/sex | 1 | 是 | claude-haiku-5-5 | 3981 | end | 680 | 599 | 638 | 0 | 97 |  |
| 494 | #115 | sink | c180/sink | 1 | 是 | claude-haiku-5-5 | 3056 | end | 627 | 289 | 601 | 0 | 92 |  |
| 495 | #115 | tendency | c180/tend | 1 | 是 | claude-haiku-5-5 | 939 | end | 460 | 10 | 527 | 0 | 11 |  |
| 496 | #115 | relate | c180/relate | 1 |  | claude-haiku-5-5 | 2239 | end | 454 | 111 | 535 | 0 | 41 |  |
| 497 | #115 | sex_record | c180/sex | 2 | 是 | claude-haiku-5-5 | 3041 | end | 725 | 344 | 638 | 0 | 104 |  |
| 498 | #115 | narrate | c180/text | 1 | 是 | claude-haiku-5-5 | 9475 | end | 1401 | 1662 | 0 | 0 | 451 |  |
| 499 | #115 | narrate | c181/text | 1 |  | claude-haiku-5-5 | 3147 | end | 747 | 398 | 0 | 0 | 162 |  |
| 500 | #116 | judge | c182/judge | 1 |  | claude-haiku-5-5 | 3500 | end | 496 | 402 | 570 | 0 | 244 |  |
| 501 | #116 | reward | c182/reward | 1 |  | claude-haiku-5-5 | 3345 | end | 2366 | 438 | 0 | 0 | 149 |  |
| 502 | #116 | narrate | c182/text | 1 |  | claude-haiku-5-5 | 7248 | end | 1019 | 1175 | 0 | 0 | 353 |  |
| 503 | #117 | narrate | c183/text | 1 |  | claude-haiku-5-5 | 5720 | end | 785 | 825 | 0 | 0 | 349 |  |
| 504 | #117 | narrate | / | 1 |  | claude-haiku-5-5 | 24144 | end | 1123 | 1283 | 0 | 0 | 193 |  |
| 505 | #117 | narrate | / | 1 |  | claude-haiku-5-5 | 19351 | end | 943 | 810 | 0 | 0 | 123 |  |
| 506 | #117 | narrate | / | 1 |  | claude-haiku-5-5 | 19265 | end | 1163 | 1183 | 0 | 0 | 170 |  |
| 507 | #117 | narrate | / | 1 |  | claude-haiku-5-5 | 4447 | end | 957 | 773 | 0 | 0 | 124 |  |
| 508 | #117 | narrate | / | 1 |  | claude-haiku-5-5 | 7843 | end | 1171 | 1298 | 0 | 0 | 211 |  |
| 509 | #117 | narrate | / | 1 |  | claude-haiku-5-5 | 6954 | end | 1013 | 1137 | 0 | 0 | 167 |  |
| 510 | #117 | narrate | c184/text | 1 |  | claude-haiku-5-5 | 6854 | end | 3551 | 978 | 0 | 0 | 497 |  |
| 511 | #117 | narrate | / | 1 |  | claude-haiku-5-5 | 4239 | end | 757 | 584 | 0 | 0 | 253 |  |
| 512 | #117 | narrate | c185/text | 1 |  | claude-haiku-5-5 | 2110 | end | 847 | 188 | 0 | 0 | 163 |  |
| 513 | #117 | scene_gate | c186/gate | 1 | 是 | claude-haiku-5-5 | 3554 | end | 896 | 399 | 927 | 0 | 148 |  |
| 514 | #117 | narrate | c186/text | 1 | 是 | claude-haiku-5-5 | 6768 | end | 913 | 924 | 0 | 0 | 347 |  |
| 515 | #117 | sex_record | c187/sex | 1 | 是 | claude-haiku-5-5 | 3581 | end | 692 | 468 | 638 | 0 | 101 |  |
| 516 | #117 | sink | c187/sink | 1 | 是 | claude-haiku-5-5 | 3728 | end | 637 | 355 | 601 | 0 | 102 |  |
| 517 | #117 | tendency | c187/tend | 1 | 是 | claude-haiku-5-5 | 962 | end | 468 | 10 | 527 | 0 | 11 |  |
| 518 | #117 | relate | c187/relate | 1 |  | claude-haiku-5-5 | 2543 | end | 460 | 170 | 535 | 0 | 41 |  |
| 519 | #117 | narrate | c187/text | 1 | 是 | claude-haiku-5-5 | 8392 | end | 1477 | 1164 | 0 | 0 | 514 |  |
| 520 | #117 | narrate | c188/text | 1 |  | claude-haiku-5-5 | 2922 | end | 747 | 281 | 0 | 0 | 248 |  |
| 521 | #118 | judge | c189/judge | 1 |  | claude-haiku-5-5 | 2484 | end | 490 | 260 | 570 | 0 | 305 |  |
| 522 | #118 | reward | c189/reward | 1 |  | claude-haiku-5-5 | 2826 | end | 2413 | 358 | 0 | 0 | 242 |  |
| 523 | #118 | relate | c189/relate | 1 |  | claude-haiku-5-5 | 3276 | end | 552 | 331 | 599 | 0 | 105 |  |
| 524 | #118 | narrate | c189/text | 1 |  | claude-haiku-5-5 | 8481 | end | 1335 | 1364 | 0 | 0 | 482 |  |
| 525 | #118 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 5749 | end | 1128 | 834 | 583 | 0 | 319 |  |
| 526 | #118 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 7220 | end | 1157 | 1211 | 583 | 0 | 279 |  |
| 527 | #119 | narrate | c190/text | 1 |  | claude-haiku-5-5 | 5689 | end | 785 | 628 | 0 | 0 | 206 |  |
| 528 | #119 | narrate | c191/text | 1 |  | claude-haiku-5-5 | 6751 | end | 1741 | 811 | 0 | 0 | 324 |  |
| 529 | #119 | narrate | / | 1 |  | claude-haiku-5-5 | 5645 | end | 757 | 722 | 0 | 0 | 307 |  |
| 530 | #119 | narrate | c192/text | 1 |  | claude-haiku-5-5 | 4178 | end | 947 | 651 | 0 | 0 | 187 |  |
| 531 | #119 | scene_gate | c193/gate | 1 | 是 | claude-haiku-5-5 | 1638 | end | 891 | 120 | 927 | 0 | 150 |  |
| 532 | #119 | narrate | c193/text | 1 | 是 | claude-haiku-5-5 | 6709 | end | 913 | 991 | 0 | 0 | 347 |  |
| 533 | #119 | sex_record | c194/sex | 1 | 是 | claude-haiku-5-5 | 3626 | end | 660 | 380 | 638 | 0 | 104 |  |
| 534 | #119 | sink | c194/sink | 1 | 是 | claude-haiku-5-5 | 3581 | end | 607 | 364 | 601 | 0 | 99 |  |
| 535 | #119 | tendency | c194/tend | 1 | 是 | claude-haiku-5-5 | 617 | end | 444 | 10 | 527 | 0 | 11 |  |
| 536 | #119 | relate | c194/relate | 1 |  | claude-haiku-5-5 | 1912 | end | 442 | 127 | 535 | 0 | 41 |  |
| 537 | #119 | narrate | c194/text | 1 | 是 | claude-haiku-5-5 | 10965 | end | 1367 | 1794 | 0 | 0 | 473 |  |
| 538 | #119 | narrate | c195/text | 1 |  | claude-haiku-5-5 | 3212 | end | 747 | 438 | 0 | 0 | 177 |  |
| 539 | #120 | judge | c196/judge | 1 |  | claude-haiku-5-5 | 2016 | end | 487 | 183 | 570 | 0 | 231 |  |
| 540 | #120 | reward | c196/reward | 1 |  | claude-haiku-5-5 | 2712 | end | 2250 | 144 | 0 | 0 | 15 |  |
| 541 | #120 | narrate | c196/text | 1 |  | claude-haiku-5-5 | 5670 | end | 903 | 839 | 0 | 0 | 418 |  |
| 542 | #121 | judge | c197/judge | 1 |  | claude-haiku-5-5 | 3690 | end | 482 | 449 | 570 | 0 | 215 |  |
| 543 | #121 | reward | c197/reward | 1 |  | claude-haiku-5-5 | 4115 | end | 2216 | 643 | 0 | 0 | 242 |  |
| 544 | #121 | narrate | c197/text | 1 |  | claude-haiku-5-5 | 5116 | end | 953 | 716 | 0 | 0 | 331 |  |
| 545 | #121 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8972 | end | 1152 | 1477 | 583 | 0 | 332 |  |
| 546 | #122 | judge | c198/judge | 1 |  | claude-haiku-5-5 | 2379 | end | 490 | 215 | 570 | 0 | 247 |  |
| 547 | #122 | reward | c198/reward | 1 |  | claude-haiku-5-5 | 3003 | end | 2322 | 329 | 0 | 0 | 15 |  |
| 548 | #122 | narrate | c198/text | 1 |  | claude-haiku-5-5 | 5362 | end | 1005 | 823 | 0 | 0 | 327 |  |
| 549 | #122 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 4277 | end | 1120 | 470 | 583 | 0 | 412 |  |
| 550 | #122 | memory_merge | / | 1 |  | claude-haiku-5-5 | 7561 | end | 4195 | 1515 | 592 | 0 | 385 |  |
| 551 | #122 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 7124 | end | 1149 | 1088 | 583 | 0 | 309 |  |
| 552 | #123 | judge | c199/judge | 1 |  | claude-haiku-5-5 | 2833 | end | 502 | 362 | 570 | 0 | 199 |  |
| 553 | #123 | reward | c199/reward | 1 |  | claude-haiku-5-5 | 3417 | end | 2248 | 559 | 0 | 0 | 265 |  |
| 554 | #123 | narrate | c199/text | 1 |  | claude-haiku-5-5 | 6307 | end | 993 | 938 | 0 | 0 | 392 |  |
| 555 | #123 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6810 | end | 1150 | 1112 | 583 | 0 | 314 |  |
| 556 | #124 | judge | c200/judge | 1 |  | claude-haiku-5-5 | 4341 | end | 490 | 582 | 570 | 0 | 177 |  |
| 557 | #124 | reward | c200/reward | 1 |  | claude-haiku-5-5 | 2410 | end | 2250 | 205 | 0 | 0 | 15 |  |
| 558 | #124 | narrate | c200/text | 1 |  | claude-haiku-5-5 | 6209 | end | 903 | 936 | 0 | 0 | 227 |  |
| 559 | #125 | narrate | c201/text | 1 |  | claude-haiku-5-5 | 4621 | end | 785 | 605 | 0 | 0 | 207 |  |
| 560 | #125 | narrate | c202/text | 1 |  | claude-haiku-5-5 | 5589 | end | 2101 | 701 | 0 | 0 | 212 |  |
| 561 | #125 | narrate | / | 1 |  | claude-haiku-5-5 | 8372 | end | 757 | 1386 | 0 | 0 | 322 |  |
| 562 | #125 | narrate | c203/text | 1 |  | claude-haiku-5-5 | 8141 | end | 985 | 1266 | 0 | 0 | 221 |  |
| 563 | #125 | scene_gate | c204/gate | 1 | 是 | claude-haiku-5-5 | 3877 | end | 913 | 463 | 927 | 0 | 159 |  |
| 564 | #125 | narrate | c204/text | 1 | 是 | claude-haiku-5-5 | 6809 | end | 905 | 1026 | 0 | 0 | 479 |  |
| 565 | #125 | sex_record | c205/sex | 1 | 是 | claude-haiku-5-5 | 3502 | end | 654 | 466 | 638 | 0 | 110 |  |
| 566 | #125 | sink | c205/sink | 1 | 是 | claude-haiku-5-5 | 3366 | end | 602 | 446 | 601 | 0 | 109 |  |
| 567 | #125 | tendency | c205/tend | 1 | 是 | claude-haiku-5-5 | 1097 | end | 440 | 10 | 527 | 0 | 11 |  |
| 568 | #125 | relate | c205/relate | 1 |  | claude-haiku-5-5 | 2586 | end | 439 | 157 | 535 | 0 | 41 |  |
| 569 | #125 | narrate | c205/text | 1 | 是 | claude-haiku-5-5 | 9940 | end | 1425 | 1862 | 0 | 0 | 521 |  |
| 570 | #125 | narrate | c206/text | 1 |  | claude-haiku-5-5 | 4042 | end | 747 | 429 | 0 | 0 | 367 |  |
| 571 | #126 | judge | c207/judge | 1 |  | claude-haiku-5-5 | 2157 | end | 524 | 185 | 570 | 0 | 230 |  |
| 572 | #126 | reward | c207/reward | 1 |  | claude-haiku-5-5 | 1501 | end | 2299 | 86 | 0 | 0 | 15 |  |
| 573 | #126 | relate | c207/relate | 1 |  | claude-haiku-5-5 | 1125 | end | 486 | 76 | 599 | 0 | 91 |  |
| 574 | #126 | narrate | c207/text | 1 |  | claude-haiku-5-5 | 5985 | end | 1227 | 892 | 0 | 0 | 436 |  |
| 575 | #126 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6294 | end | 1107 | 1195 | 583 | 0 | 322 |  |
| 576 | #127 | judge | c208/judge | 1 |  | claude-haiku-5-5 | 2430 | end | 543 | 296 | 570 | 0 | 230 |  |
| 577 | #127 | reward | c208/reward | 1 |  | claude-haiku-5-5 | 3259 | end | 2320 | 539 | 0 | 0 | 135 |  |
| 578 | #127 | relate | c208/relate | 1 |  | claude-haiku-5-5 | 3513 | end | 512 | 244 | 599 | 0 | 85 |  |
| 579 | #127 | narrate | c208/text | 1 |  | claude-haiku-5-5 | 7383 | end | 1293 | 972 | 0 | 0 | 389 |  |
| 580 | #127 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 9721 | end | 1130 | 1710 | 583 | 0 | 364 |  |
| 581 | #127 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 6582 | end | 1159 | 1277 | 583 | 0 | 332 |  |
| 582 | #128 | judge | c209/judge | 1 |  | claude-haiku-5-5 | 2986 | end | 496 | 314 | 570 | 0 | 215 |  |
| 583 | #128 | reward | c209/reward | 1 |  | claude-haiku-5-5 | 3464 | end | 2284 | 541 | 0 | 0 | 202 |  |
| 584 | #128 | narrate | c209/text | 1 |  | claude-haiku-5-5 | 6390 | end | 949 | 913 | 0 | 0 | 449 |  |
| 585 | #128 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 4047 | end | 1106 | 505 | 583 | 0 | 455 |  |
| 586 | #128 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 5320 | end | 1135 | 972 | 583 | 0 | 324 |  |
| 587 | #129 | judge | c210/judge | 1 |  | claude-haiku-5-5 | 3721 | end | 492 | 445 | 570 | 0 | 186 |  |
| 588 | #129 | reward | c210/reward | 1 |  | claude-haiku-5-5 | 3418 | end | 2340 | 395 | 0 | 0 | 199 |  |
| 589 | #129 | narrate | c210/text | 1 |  | claude-haiku-5-5 | 5183 | end | 993 | 915 | 0 | 0 | 190 |  |
| 590 | #130 | judge | c211/judge | 1 |  | claude-haiku-5-5 | 2917 | end | 488 | 304 | 570 | 0 | 170 |  |
| 591 | #130 | reward | c211/reward | 1 |  | claude-haiku-5-5 | 3295 | end | 2292 | 493 | 0 | 0 | 107 |  |
| 592 | #130 | narrate | c211/text | 1 |  | claude-haiku-5-5 | 5402 | end | 945 | 791 | 0 | 0 | 257 |  |
| 593 | #131 | judge | c212/judge | 1 |  | claude-haiku-5-5 | 4409 | end | 510 | 582 | 570 | 0 | 284 |  |
| 594 | #131 | reward | c212/reward | 1 |  | claude-haiku-5-5 | 2599 | end | 2446 | 433 | 0 | 0 | 238 |  |
| 595 | #131 | narrate | c212/text | 1 |  | claude-haiku-5-5 | 8385 | end | 1143 | 1254 | 0 | 0 | 665 |  |
| 596 | #131 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8554 | end | 1129 | 1399 | 583 | 0 | 313 |  |
| 597 | #132 | judge | c213/judge | 1 |  | claude-haiku-5-5 | 2170 | end | 507 | 209 | 570 | 0 | 244 |  |
| 598 | #132 | reward | c213/reward | 1 |  | claude-haiku-5-5 | 3142 | end | 2328 | 470 | 0 | 0 | 127 |  |
| 599 | #132 | narrate | c213/text | 1 |  | claude-haiku-5-5 | 4819 | end | 1003 | 721 | 0 | 0 | 382 |  |
| 600 | #132 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6703 | end | 1174 | 1081 | 583 | 0 | 321 |  |
| 601 | #133 | judge | c214/judge | 1 |  | claude-haiku-5-5 | 3593 | end | 489 | 442 | 570 | 0 | 204 |  |
| 602 | #133 | reward | c214/reward | 1 |  | claude-haiku-5-5 | 3570 | end | 2308 | 440 | 0 | 0 | 220 |  |
| 603 | #133 | narrate | c214/text | 1 |  | claude-haiku-5-5 | 6472 | end | 1015 | 942 | 0 | 0 | 418 |  |
| 604 | #133 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 5594 | end | 1259 | 898 | 583 | 0 | 202 |  |
| 605 | #134 | narrate | c215/text | 1 |  | claude-haiku-5-5 | 5696 | end | 785 | 771 | 0 | 0 | 303 |  |
| 606 | #134 | narrate | / | 1 |  | claude-haiku-5-5 | 9063 | end | 1237 | 879 | 0 | 0 | 133 |  |
| 607 | #134 | narrate | c216/text | 1 |  | claude-haiku-5-5 | 7742 | end | 2367 | 914 | 0 | 0 | 434 |  |
| 608 | #134 | narrate | / | 1 |  | claude-haiku-5-5 | 7224 | end | 757 | 1113 | 0 | 0 | 317 |  |
| 609 | #134 | narrate | c217/text | 1 |  | claude-haiku-5-5 | 4011 | end | 937 | 586 | 0 | 0 | 234 |  |
| 610 | #134 | scene_gate | c218/gate | 1 | 是 | claude-haiku-5-5 | 1340 | end | 918 | 117 | 927 | 0 | 160 |  |
| 611 | #134 | narrate | c218/text | 1 | 是 | claude-haiku-5-5 | 7275 | end | 905 | 1095 | 0 | 0 | 356 |  |
| 612 | #134 | reward | c219/reward | 1 |  | claude-haiku-5-5 | 2573 | end | 2368 | 148 | 0 | 0 | 15 |  |
| 613 | #134 | sex_record | c219/sex | 1 | 是 | claude-haiku-5-5 | 3713 | end | 652 | 523 | 638 | 0 | 87 |  |
| 614 | #134 | sink | c219/sink | 1 | 是 | claude-haiku-5-5 | 4162 | end | 602 | 487 | 601 | 0 | 98 |  |
| 615 | #134 | tendency | c219/tend | 1 | 是 | claude-haiku-5-5 | 826 | end | 440 | 10 | 527 | 0 | 11 |  |
| 616 | #134 | relate | c219/relate | 1 |  | claude-haiku-5-5 | 3010 | end | 498 | 287 | 535 | 0 | 41 |  |
| 617 | #134 | sex_record | c219/sex | 2 | 是 | claude-haiku-5-5 | 3108 | end | 697 | 368 | 638 | 0 | 98 |  |
| 618 | #134 | narrate | c219/text | 1 | 是 | claude-haiku-5-5 | 11395 | end | 1373 | 1599 | 0 | 0 | 412 |  |
| 619 | #134 | narrate | c220/text | 1 |  | claude-haiku-5-5 | 2507 | end | 747 | 339 | 0 | 0 | 118 |  |
| 620 | #135 | narrate | c221/text | 1 |  | claude-haiku-5-5 | 6254 | end | 785 | 874 | 0 | 0 | 437 |  |
| 621 | #135 | narrate | / | 1 |  | claude-haiku-5-5 | 12044 | end | 1313 | 915 | 0 | 0 | 161 |  |
| 622 | #135 | narrate | / | 1 |  | claude-haiku-5-5 | 12507 | end | 1271 | 1664 | 0 | 0 | 176 |  |
| 623 | #135 | narrate | c222/text | 1 |  | claude-haiku-5-5 | 7154 | end | 3285 | 864 | 0 | 0 | 309 |  |
| 624 | #135 | narrate | / | 1 |  | claude-haiku-5-5 | 8940 | end | 689 | 1576 | 0 | 0 | 408 |  |
| 625 | #135 | narrate | c223/text | 1 |  | claude-haiku-5-5 | 5943 | end | 947 | 957 | 0 | 0 | 268 |  |
| 626 | #135 | scene_gate | c224/gate | 1 | 是 | claude-haiku-5-5 | 3379 | end | 843 | 403 | 927 | 0 | 129 |  |
| 627 | #135 | narrate | c224/text | 1 | 是 | claude-haiku-5-5 | 6719 | end | 911 | 861 | 0 | 0 | 327 |  |
| 628 | #135 | sex_record | c225/sex | 1 | 是 | claude-haiku-5-5 | 2882 | end | 642 | 267 | 638 | 0 | 94 |  |
| 629 | #135 | sink | c225/sink | 1 | 是 | claude-haiku-5-5 | 3743 | end | 632 | 502 | 601 | 0 | 114 |  |
| 630 | #135 | tendency | c225/tend | 1 | 是 | claude-haiku-5-5 | 741 | end | 464 | 10 | 527 | 0 | 11 |  |
| 631 | #135 | relate | c225/relate | 1 |  | claude-haiku-5-5 | 2356 | end | 457 | 159 | 535 | 0 | 41 |  |
| 632 | #135 | narrate | c225/text | 1 | 是 | claude-haiku-5-5 | 10263 | end | 1427 | 1725 | 0 | 0 | 487 |  |
| 633 | #135 | narrate | c226/text | 1 |  | claude-haiku-5-5 | 3928 | end | 747 | 459 | 0 | 0 | 235 |  |
| 634 | #136 | judge | c227/judge | 1 |  | claude-haiku-5-5 | 3759 | end | 508 | 391 | 570 | 0 | 196 |  |
| 635 | #136 | reward | c227/reward | 1 |  | claude-haiku-5-5 | 2932 | end | 2388 | 412 | 0 | 0 | 109 |  |
| 636 | #136 | narrate | c227/text | 1 |  | claude-haiku-5-5 | 7898 | end | 1041 | 1210 | 0 | 0 | 437 |  |
| 637 | #137 | narrate | c228/text | 1 |  | claude-haiku-5-5 | 4630 | end | 785 | 634 | 0 | 0 | 160 |  |
| 638 | #137 | narrate | c229/text | 1 |  | claude-haiku-5-5 | 7211 | end | 1781 | 835 | 0 | 0 | 361 |  |
| 639 | #137 | narrate | / | 1 |  | claude-haiku-5-5 | 6658 | end | 757 | 894 | 0 | 0 | 243 |  |
| 640 | #137 | narrate | c230/text | 1 |  | claude-haiku-5-5 | 2837 | end | 885 | 311 | 0 | 0 | 258 |  |
| 641 | #137 | scene_gate | c231/gate | 1 | 是 | claude-haiku-5-5 | 1437 | end | 898 | 167 | 927 | 0 | 203 |  |
| 642 | #137 | narrate | c231/text | 1 | 是 | claude-haiku-5-5 | 5905 | end | 913 | 856 | 0 | 0 | 360 |  |
| 643 | #137 | narrate | c232/text | 1 |  | claude-haiku-5-5 | 3118 | end | 747 | 449 | 0 | 0 | 173 |  |
| 644 | #138 | narrate | c233/text | 1 |  | claude-haiku-5-5 | 5151 | end | 785 | 705 | 0 | 0 | 331 |  |
| 645 | #138 | narrate | / | 1 |  | claude-haiku-5-5 | 14309 | end | 1333 | 1057 | 0 | 0 | 191 |  |
| 646 | #138 | narrate | / | 1 |  | claude-haiku-5-5 | 12769 | end | 1109 | 1235 | 0 | 0 | 190 |  |
| 647 | #138 | narrate | / | 1 |  | claude-haiku-5-5 | 8887 | end | 1243 | 1095 | 0 | 0 | 176 |  |
| 648 | #138 | narrate | c234/text | 1 |  | claude-haiku-5-5 | 5593 | end | 3485 | 804 | 0 | 0 | 276 |  |
| 649 | #138 | narrate | / | 1 |  | claude-haiku-5-5 | 5601 | end | 757 | 772 | 0 | 0 | 344 |  |
| 650 | #138 | narrate | c235/text | 1 |  | claude-haiku-5-5 | 5479 | end | 947 | 745 | 0 | 0 | 310 |  |
| 651 | #138 | scene_gate | c236/gate | 1 | 是 | claude-haiku-5-5 | 1490 | end | 921 | 118 | 927 | 0 | 156 |  |
| 652 | #138 | narrate | c236/text | 1 | 是 | claude-haiku-5-5 | 4945 | end | 945 | 760 | 0 | 0 | 296 |  |
| 653 | #138 | reward | c237/reward | 1 |  | claude-haiku-5-5 | 2473 | end | 2368 | 96 | 0 | 0 | 15 |  |
| 654 | #138 | sex_record | c237/sex | 1 | 是 | claude-haiku-5-5 | 3605 | end | 658 | 439 | 638 | 0 | 100 |  |
| 655 | #138 | sink | c237/sink | 1 | 是 | claude-haiku-5-5 | 3195 | end | 610 | 313 | 601 | 0 | 98 |  |
| 656 | #138 | tendency | c237/tend | 1 | 是 | claude-haiku-5-5 | 1207 | end | 448 | 10 | 527 | 0 | 11 |  |
| 657 | #138 | relate | c237/relate | 1 |  | claude-haiku-5-5 | 2167 | end | 498 | 157 | 535 | 0 | 41 |  |
| 658 | #138 | narrate | c237/text | 1 | 是 | claude-haiku-5-5 | 7081 | end | 1443 | 1045 | 0 | 0 | 422 |  |
| 659 | #138 | narrate | c238/text | 1 |  | claude-haiku-5-5 | 2611 | end | 747 | 277 | 0 | 0 | 246 |  |
| 660 | #139 | judge | c239/judge | 1 |  | claude-haiku-5-5 | 1858 | end | 496 | 183 | 570 | 0 | 221 |  |
| 661 | #139 | reward | c239/reward | 1 |  | claude-haiku-5-5 | 1863 | end | 2300 | 153 | 0 | 0 | 15 |  |
| 662 | #139 | narrate | c239/text | 1 |  | claude-haiku-5-5 | 6504 | end | 947 | 887 | 0 | 0 | 314 |  |
| 663 | #140 | narrate | c240/text | 1 |  | claude-haiku-5-5 | 3616 | end | 785 | 529 | 0 | 0 | 188 |  |
| 664 | #140 | narrate | / | 1 |  | claude-haiku-5-5 | 22786 | end | 1443 | 1278 | 0 | 0 | 164 |  |
| 665 | #140 | narrate | / | 1 |  | claude-haiku-5-5 | 17928 | end | 1025 | 1095 | 0 | 0 | 203 |  |
| 666 | #140 | narrate | / | 1 |  | claude-haiku-5-5 | 15370 | end | 1325 | 1293 | 0 | 0 | 204 |  |
| 667 | #140 | narrate | / | 1 |  | claude-haiku-5-5 | 7189 | end | 1097 | 1157 | 0 | 0 | 213 |  |
| 668 | #140 | narrate | c241/text | 1 |  | claude-haiku-5-5 | 6531 | end | 3585 | 912 | 0 | 0 | 327 |  |
| 669 | #140 | narrate | / | 1 |  | claude-haiku-5-5 | 6643 | end | 689 | 930 | 0 | 0 | 452 |  |
| 670 | #140 | memory_merge | / | 1 |  | claude-haiku-5-5 | 6049 | end | 1929 | 1084 | 592 | 0 | 172 |  |
| 671 | #140 | narrate | c242/text | 1 |  | claude-haiku-5-5 | 4357 | end | 937 | 566 | 0 | 0 | 262 |  |
| 672 | #140 | scene_gate | c243/gate | 1 | 是 | claude-haiku-5-5 | 1766 | end | 836 | 115 | 927 | 0 | 150 |  |
| 673 | #140 | narrate | c243/text | 1 | 是 | claude-haiku-5-5 | 5960 | end | 911 | 946 | 0 | 0 | 313 |  |
| 674 | #140 | reward | c244/reward | 1 |  | claude-haiku-5-5 | 1758 | end | 2370 | 117 | 0 | 0 | 15 |  |
| 675 | #140 | sex_record | c244/sex | 1 | 是 | claude-haiku-5-5 | 2686 | end | 622 | 263 | 638 | 0 | 97 |  |
| 676 | #140 | sink | c244/sink | 1 | 是 | claude-haiku-5-5 | 3313 | end | 617 | 317 | 601 | 0 | 83 |  |
| 677 | #140 | tendency | c244/tend | 1 | 是 | claude-haiku-5-5 | 712 | end | 454 | 10 | 527 | 0 | 11 |  |
| 678 | #140 | relate | c244/relate | 1 |  | claude-haiku-5-5 | 1771 | end | 501 | 161 | 535 | 0 | 42 |  |
| 679 | #140 | narrate | c244/text | 1 | 是 | claude-haiku-5-5 | 9036 | end | 1447 | 1320 | 0 | 0 | 529 |  |
| 680 | #140 | narrate | c245/text | 1 |  | claude-haiku-5-5 | 4032 | end | 747 | 434 | 0 | 0 | 373 |  |
| 681 | #141 | narrate | c246/text | 1 |  | claude-haiku-5-5 | 5375 | end | 785 | 761 | 0 | 0 | 346 |  |
| 682 | #141 | narrate | / | 1 |  | claude-haiku-5-5 | 12621 | end | 1083 | 1612 | 0 | 0 | 157 |  |
| 683 | #141 | narrate | c247/text | 1 |  | claude-haiku-5-5 | 6222 | end | 2155 | 821 | 0 | 0 | 274 |  |
| 684 | #141 | narrate | / | 1 |  | claude-haiku-5-5 | 7590 | end | 757 | 1265 | 0 | 0 | 336 |  |
| 685 | #141 | narrate | c248/text | 1 |  | claude-haiku-5-5 | 2037 | end | 847 | 192 | 0 | 0 | 167 |  |
| 686 | #141 | scene_gate | c249/gate | 1 | 是 | claude-haiku-5-5 | 955 | end | 909 | 100 | 927 | 0 | 143 |  |
| 687 | #141 | narrate | c249/text | 1 | 是 | claude-haiku-5-5 | 5326 | end | 913 | 876 | 0 | 0 | 284 |  |
| 688 | #141 | reward | c250/reward | 1 |  | claude-haiku-5-5 | 2347 | end | 2368 | 149 | 0 | 0 | 15 |  |
| 689 | #141 | sex_record | c250/sex | 1 | 是 | claude-haiku-5-5 | 3196 | end | 670 | 411 | 638 | 0 | 102 |  |
| 690 | #141 | sink | c250/sink | 1 | 是 | claude-haiku-5-5 | 3276 | end | 610 | 262 | 601 | 0 | 76 |  |
| 691 | #141 | tendency | c250/tend | 1 | 是 | claude-haiku-5-5 | 1156 | end | 448 | 10 | 527 | 0 | 11 |  |
| 692 | #141 | relate | c250/relate | 1 |  | claude-haiku-5-5 | 2953 | end | 498 | 202 | 535 | 0 | 42 |  |
| 693 | #141 | narrate | c250/text | 1 | 是 | claude-haiku-5-5 | 8670 | end | 1393 | 1108 | 0 | 0 | 466 |  |
| 694 | #141 | narrate | c251/text | 1 |  | claude-haiku-5-5 | 2903 | end | 747 | 413 | 0 | 0 | 136 |  |
| 695 | #143 | judge | c252/judge | 1 |  | claude-haiku-5-5 | 2294 | end | 497 | 305 | 570 | 0 | 181 |  |
| 696 | #143 | reward | c252/reward | 1 |  | claude-haiku-5-5 | 3618 | end | 2344 | 413 | 0 | 0 | 238 |  |
| 697 | #143 | narrate | c252/text | 1 |  | claude-haiku-5-5 | 4900 | end | 1027 | 728 | 0 | 0 | 226 |  |
| 698 | #144 | judge | c253/judge | 1 |  | claude-haiku-5-5 | 3681 | end | 511 | 493 | 570 | 0 | 222 |  |
| 699 | #144 | reward | c253/reward | 1 |  | claude-haiku-5-5 | 1815 | end | 2282 | 112 | 0 | 0 | 15 |  |
| 700 | #144 | narrate | c253/text | 1 |  | claude-haiku-5-5 | 5827 | end | 935 | 892 | 0 | 0 | 400 |  |
| 701 | #144 | memory_merge | / | 1 |  | claude-haiku-5-5 | 1473 | end | 2430 | 149 | 592 | 0 | 137 |  |
| 702 | #145 | judge | c254/judge | 1 |  | claude-haiku-5-5 | 1930 | end | 488 | 182 | 570 | 0 | 230 |  |
| 703 | #145 | reward | c254/reward | 1 |  | claude-haiku-5-5 | 2922 | end | 2294 | 223 | 0 | 0 | 15 |  |
| 704 | #145 | narrate | c254/text | 1 |  | claude-haiku-5-5 | 4591 | end | 947 | 596 | 0 | 0 | 89 |  |
| 705 | #146 | judge | c255/judge | 1 |  | claude-haiku-5-5 | 2891 | end | 500 | 314 | 570 | 0 | 173 |  |
| 706 | #146 | reward | c255/reward | 1 |  | claude-haiku-5-5 | 3639 | end | 2302 | 612 | 0 | 0 | 241 |  |
| 707 | #146 | narrate | c255/text | 1 |  | claude-haiku-5-5 | 6309 | end | 955 | 895 | 0 | 0 | 142 |  |
| 708 | #147 | judge | c256/judge | 1 |  | claude-haiku-5-5 | 1829 | end | 502 | 189 | 570 | 0 | 242 |  |
| 709 | #147 | reward | c256/reward | 1 |  | claude-haiku-5-5 | 2704 | end | 2314 | 352 | 0 | 0 | 158 |  |
| 710 | #147 | narrate | c256/text | 1 |  | claude-haiku-5-5 | 6543 | end | 1089 | 981 | 0 | 0 | 474 |  |
| 711 | #147 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7185 | end | 1178 | 1268 | 583 | 0 | 339 |  |
| 712 | #148 | judge | c257/judge | 1 |  | claude-haiku-5-5 | 2707 | end | 496 | 359 | 570 | 0 | 200 |  |
| 713 | #148 | reward | c257/reward | 1 |  | claude-haiku-5-5 | 2815 | end | 2312 | 450 | 0 | 0 | 236 |  |
| 714 | #148 | narrate | c257/text | 1 |  | claude-haiku-5-5 | 8418 | end | 1043 | 1125 | 0 | 0 | 627 |  |
| 715 | #149 | judge | c258/judge | 1 |  | claude-haiku-5-5 | 2297 | end | 508 | 236 | 570 | 0 | 271 |  |
| 716 | #149 | reward | c258/reward | 1 |  | claude-haiku-5-5 | 3030 | end | 2402 | 304 | 0 | 0 | 107 |  |
| 717 | #149 | narrate | c258/text | 1 |  | claude-haiku-5-5 | 5791 | end | 1077 | 920 | 0 | 0 | 404 |  |
| 718 | #149 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6575 | end | 1125 | 1159 | 583 | 0 | 381 |  |
| 719 | #149 | memory_merge | / | 1 |  | claude-haiku-5-5 | 1891 | end | 1024 | 183 | 592 | 0 | 172 |  |
| 720 | #150 | judge | c259/judge | 1 |  | claude-haiku-5-5 | 3261 | end | 503 | 416 | 570 | 0 | 197 |  |
| 721 | #150 | reward | c259/reward | 1 |  | claude-haiku-5-5 | 2903 | end | 2260 | 234 | 0 | 0 | 15 |  |
| 722 | #150 | narrate | c259/text | 1 |  | claude-haiku-5-5 | 5199 | end | 913 | 860 | 0 | 0 | 266 |  |
