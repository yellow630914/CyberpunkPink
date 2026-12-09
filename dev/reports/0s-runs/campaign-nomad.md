# 0s 長局 nomad 帳本

自動產生（tests/real-ai；2026-12-09T17:13:44.486Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 830 | 933052 | 528800 | 193343 | 0 | 3 | 0 | 4295.1 | 0.3596 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| #2 | 3 | judge、reward、narrate | 6279 | 0 | 0.0013 |
| #3 | 3 | judge、reward、narrate | 5918 | 0 | 0.0011 |
| #4 | 1 | narrate | 1594 | 0 | 0.0005 |
| #5 | 3 | judge、reward、narrate | 5865 | 0 | 0.0011 |
| #9 | 1 | narrate | 1672 | 0 | 0.0006 |
| #11 | 4 | judge、reward、narrate、flavor_roster | 9504 | 0 | 0.0021 |
| #15 | 10 | narrate | 19395 | 0 | 0.0053 |
| #16 | 4 | judge、reward、narrate、flavor_roster | 9252 | 0 | 0.0020 |
| #17 | 4 | judge、reward、narrate、flavor_roster | 9863 | 0 | 0.0024 |
| #18 | 7 | narrate | 15576 | 0 | 0.0041 |
| #19 | 3 | judge、reward、narrate | 5611 | 0 | 0.0011 |
| #20 | 9 | narrate | 11810 | 3 | 0.0030 |
| #21 | 6 | narrate、flavor_roster、judge、relate、reward | 11420 | 0 | 0.0022 |
| #22 | 6 | narrate、flavor_roster、judge、relate、reward | 12837 | 0 | 0.0029 |
| #24 | 1 | narrate | 1339 | 0 | 0.0004 |
| #32 | 5 | narrate、judge、reward、relate | 9285 | 0 | 0.0019 |
| #34 | 7 | narrate、flavor_roster、judge、relate、reward | 13543 | 0 | 0.0026 |
| #35 | 2 | relate、narrate | 3412 | 0 | 0.0009 |
| #37 | 3 | judge、reward、narrate | 5951 | 0 | 0.0012 |
| #39 | 7 | narrate | 13681 | 0 | 0.0036 |
| #40 | 3 | judge、reward、narrate | 5752 | 0 | 0.0012 |
| #41 | 6 | narrate | 11067 | 0 | 0.0028 |
| #42 | 4 | judge、reward、narrate、flavor_roster | 8641 | 0 | 0.0018 |
| #43 | 4 | judge、reward、narrate、flavor_roster | 8567 | 0 | 0.0018 |
| #44 | 4 | judge、reward、narrate | 8070 | 0 | 0.0017 |
| #45 | 3 | judge、reward、narrate | 5938 | 0 | 0.0012 |
| #46 | 3 | judge、reward、narrate | 5896 | 0 | 0.0012 |
| #47 | 12 | narrate | 26810 | 0 | 0.0073 |
| #48 | 3 | judge、reward、narrate | 5766 | 0 | 0.0011 |
| #49 | 3 | narrate | 3770 | 0 | 0.0009 |
| #50 | 1 | narrate | 1481 | 0 | 0.0005 |
| #51 | 4 | judge、relate、reward、narrate | 6819 | 0 | 0.0010 |
| #52 | 6 | narrate、flavor_roster、judge、relate、reward | 11475 | 0 | 0.0024 |
| #53 | 6 | narrate、flavor_roster、judge、relate、reward | 11861 | 0 | 0.0025 |
| #54 | 8 | narrate、judge、reward | 13903 | 0 | 0.0033 |
| #55 | 3 | judge、reward、narrate | 5634 | 0 | 0.0011 |
| #56 | 14 | narrate | 31551 | 0 | 0.0087 |
| #57 | 3 | judge、reward、narrate | 5667 | 0 | 0.0011 |
| #58 | 3 | judge、reward、narrate | 6084 | 0 | 0.0013 |
| #59 | 18 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 36761 | 0 | 0.0082 |
| #60 | 4 | judge、reward、narrate、flavor_roster | 9627 | 0 | 0.0022 |
| #61 | 17 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 33345 | 0 | 0.0074 |
| #62 | 3 | judge、reward、narrate | 6050 | 0 | 0.0012 |
| #63 | 3 | judge、reward、narrate | 6246 | 0 | 0.0013 |
| #64 | 3 | judge、reward、narrate | 6283 | 0 | 0.0014 |
| #65 | 5 | judge、reward、narrate、flavor_roster | 9949 | 0 | 0.0017 |
| #66 | 3 | judge、reward、narrate | 5881 | 0 | 0.0012 |
| #67 | 3 | judge、reward、narrate | 5827 | 0 | 0.0012 |
| #68 | 4 | judge、reward、narrate、flavor_roster | 8601 | 0 | 0.0018 |
| #69 | 4 | judge、reward、narrate、flavor_roster | 8335 | 0 | 0.0017 |
| #70 | 3 | judge、reward、narrate | 5939 | 0 | 0.0012 |
| #71 | 3 | judge、reward、narrate | 5848 | 0 | 0.0011 |
| #72 | 3 | judge、reward、narrate | 6179 | 0 | 0.0014 |
| #73 | 14 | narrate、scene_gate、sex_record、sink、tendency、relate | 26305 | 0 | 0.0060 |
| #74 | 15 | narrate、scene_gate、sex_record、sink、tendency、relate | 28334 | 0 | 0.0064 |
| #75 | 3 | judge、reward、narrate | 6826 | 0 | 0.0016 |
| #76 | 20 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 38584 | 0 | 0.0089 |
| #77 | 5 | judge、reward、narrate、flavor_roster | 11640 | 0 | 0.0024 |
| #78 | 5 | judge、reward、relate、narrate、flavor_roster | 9265 | 0 | 0.0016 |
| #79 | 13 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 23842 | 0 | 0.0051 |
| #80 | 3 | judge、reward、narrate | 5713 | 0 | 0.0011 |
| #81 | 16 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 32469 | 0 | 0.0074 |
| #82 | 12 | narrate、scene_gate、sex_record、sink、tendency、relate | 20797 | 0 | 0.0048 |
| #83 | 3 | judge、reward、narrate | 5451 | 0 | 0.0010 |
| #84 | 13 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 23910 | 0 | 0.0052 |
| #85 | 13 | narrate、scene_gate、sex_record、sink、tendency、relate | 24358 | 0 | 0.0057 |
| #86 | 3 | judge、reward、narrate | 5154 | 0 | 0.0008 |
| #87 | 3 | judge、reward、narrate | 5889 | 0 | 0.0012 |
| #89 | 15 | narrate、scene_gate、sex_record、sink、tendency、relate | 29571 | 0 | 0.0066 |
| #90 | 3 | judge、reward、narrate | 6008 | 0 | 0.0012 |
| #92 | 3 | judge、reward、narrate | 5832 | 0 | 0.0011 |
| #93 | 6 | judge、reward、relate、narrate、flavor_roster | 12459 | 0 | 0.0024 |
| #94 | 5 | judge、relate、reward、narrate | 8735 | 0 | 0.0015 |
| #95 | 3 | judge、reward、narrate | 5968 | 0 | 0.0013 |
| #96 | 7 | narrate、scene_gate | 12316 | 0 | 0.0028 |
| #97 | 4 | judge、reward、narrate、flavor_roster | 8707 | 0 | 0.0018 |
| #98 | 3 | judge、reward、narrate | 6654 | 0 | 0.0015 |
| #99 | 3 | judge、reward、narrate | 6170 | 0 | 0.0013 |
| #100 | 3 | judge、reward、narrate | 5924 | 0 | 0.0012 |
| #101 | 19 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 36659 | 0 | 0.0083 |
| #102 | 3 | judge、reward、narrate | 5387 | 0 | 0.0009 |
| #103 | 15 | narrate、scene_gate、sex_record、sink、tendency、relate | 28282 | 0 | 0.0064 |
| #104 | 3 | judge、reward、narrate | 5424 | 0 | 0.0010 |
| #105 | 3 | judge、reward、narrate | 5479 | 0 | 0.0010 |
| #106 | 5 | judge、reward、relate、narrate、flavor_roster | 10581 | 0 | 0.0021 |
| #107 | 4 | judge、reward、narrate、flavor_roster | 9666 | 0 | 0.0023 |
| #108 | 5 | judge、reward、relate、narrate、flavor_roster | 10176 | 0 | 0.0021 |
| #109 | 17 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 33679 | 0 | 0.0072 |
| #110 | 18 | narrate、memory_merge、scene_gate、reward、sex_record、sink、tendency、relate | 40745 | 0 | 0.0091 |
| #111 | 12 | narrate、scene_gate、sex_record、sink、tendency、relate | 20367 | 0 | 0.0043 |
| #112 | 3 | judge、reward、narrate | 6273 | 0 | 0.0013 |
| #113 | 14 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 24919 | 0 | 0.0052 |
| #114 | 3 | judge、reward、narrate | 6113 | 0 | 0.0013 |
| #115 | 5 | judge、reward、narrate、flavor_roster | 11149 | 0 | 0.0022 |
| #116 | 5 | judge、reward、narrate、flavor_roster | 9993 | 0 | 0.0017 |
| #117 | 5 | judge、reward、relate、narrate、flavor_roster | 10152 | 0 | 0.0019 |
| #119 | 12 | narrate、scene_gate、sex_record、sink、tendency、relate | 20189 | 0 | 0.0044 |
| #120 | 3 | judge、reward、narrate | 5565 | 0 | 0.0010 |
| #121 | 4 | judge、relate、reward、narrate | 8583 | 0 | 0.0018 |
| #122 | 13 | narrate、scene_gate、sex_record、sink、tendency、relate | 22772 | 0 | 0.0048 |
| #123 | 4 | judge、reward、narrate、flavor_roster | 9318 | 0 | 0.0021 |
| #124 | 5 | judge、reward、narrate、flavor_roster | 12156 | 0 | 0.0027 |
| #125 | 4 | judge、reward、narrate、flavor_roster | 8997 | 0 | 0.0020 |
| #127 | 4 | judge、reward、narrate、flavor_roster | 9068 | 0 | 0.0020 |
| #128 | 3 | judge、reward、narrate | 5843 | 0 | 0.0011 |
| #129 | 3 | judge、reward、narrate | 5949 | 0 | 0.0012 |
| #130 | 3 | judge、reward、narrate | 6614 | 0 | 0.0015 |
| #131 | 3 | judge、reward、narrate | 5713 | 0 | 0.0011 |
| #132 | 16 | narrate、memory_merge、scene_gate、sex_record、sink、tendency、relate | 35711 | 0 | 0.0080 |
| #133 | 5 | judge、reward、narrate、flavor_roster | 12124 | 0 | 0.0027 |
| #134 | 5 | judge、reward、relate、narrate、flavor_roster | 10258 | 0 | 0.0021 |
| #136 | 4 | judge、reward、narrate、flavor_roster | 8616 | 0 | 0.0017 |
| #137 | 3 | judge、reward、narrate | 6028 | 0 | 0.0013 |
| #138 | 17 | narrate、scene_gate、memory_merge、sex_record、sink、tendency、relate | 38373 | 0 | 0.0088 |
| #139 | 19 | narrate、memory_merge、scene_gate、reward、sex_record、sink、tendency、relate | 44863 | 0 | 0.0090 |
| #141 | 3 | judge、reward、narrate | 5791 | 0 | 0.0011 |
| #142 | 18 | narrate、scene_gate、memory_merge、sex_record、sink、tendency、relate | 33843 | 0 | 0.0072 |
| #143 | 24 | narrate、memory_merge、scene_gate、reward、sex_record、sink、tendency、relate | 49902 | 0 | 0.0108 |
| #144 | 7 | judge、reward、relate、narrate、flavor_roster、memory_merge | 15905 | 0 | 0.0033 |
| #145 | 4 | judge、relate、reward、narrate | 7694 | 0 | 0.0014 |
| #146 | 3 | judge、reward、narrate | 5838 | 0 | 0.0012 |
| #147 | 6 | judge、reward、relate、narrate、flavor_roster、memory_merge | 12222 | 0 | 0.0022 |
| #148 | 21 | narrate、memory_merge、scene_gate、sex_record、sink、tendency、relate | 40434 | 0 | 0.0079 |
| #149 | 3 | judge、reward、narrate | 6348 | 0 | 0.0014 |
| #150 | 18 | narrate、memory_merge、scene_gate、sex_record、sink、tendency、relate | 35123 | 0 | 0.0074 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | #2 | judge | c1/judge | 1 |  | claude-haiku-5-5 | 2286 | end | 446 | 173 | 570 | 0 | 210 |  |
| 2 | #2 | reward | c1/reward | 1 |  | claude-haiku-5-5 | 3757 | end | 2284 | 572 | 0 | 0 | 338 |  |
| 3 | #2 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 6630 | end | 1214 | 1020 | 0 | 0 | 348 |  |
| 4 | #3 | judge | c2/judge | 1 |  | claude-haiku-5-5 | 1554 | end | 460 | 178 | 570 | 0 | 217 |  |
| 5 | #3 | reward | c2/reward | 1 |  | claude-haiku-5-5 | 2612 | end | 2338 | 278 | 0 | 0 | 15 |  |
| 6 | #3 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 6480 | end | 1101 | 993 | 0 | 0 | 325 |  |
| 7 | #4 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 4864 | end | 867 | 727 | 0 | 0 | 317 |  |
| 8 | #5 | judge | c4/judge | 1 |  | claude-haiku-5-5 | 2912 | end | 444 | 365 | 570 | 0 | 199 |  |
| 9 | #5 | reward | c4/reward | 1 |  | claude-haiku-5-5 | 3185 | end | 2288 | 458 | 0 | 0 | 240 |  |
| 10 | #5 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 3890 | end | 1119 | 621 | 0 | 0 | 109 |  |
| 11 | #9 | narrate | / | 1 |  | claude-haiku-5-5 | 5720 | end | 677 | 995 | 0 | 0 | 234 |  |
| 12 | #11 | judge | c7/judge | 1 |  | claude-haiku-5-5 | 1938 | end | 457 | 204 | 570 | 0 | 247 |  |
| 13 | #11 | reward | c7/reward | 1 |  | claude-haiku-5-5 | 3179 | end | 2330 | 400 | 0 | 0 | 221 |  |
| 14 | #11 | narrate | c7/text | 1 |  | claude-haiku-5-5 | 8721 | end | 1202 | 1272 | 0 | 0 | 660 |  |
| 15 | #11 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7059 | end | 1136 | 1350 | 583 | 0 | 358 |  |
| 16 | #15 | narrate | c8/text | 1 |  | claude-haiku-5-5 | 4888 | end | 867 | 712 | 0 | 0 | 255 |  |
| 17 | #15 | narrate | / | 1 |  | claude-haiku-5-5 | 4612 | end | 767 | 714 | 0 | 0 | 309 |  |
| 18 | #15 | narrate | c9/text | 1 |  | claude-haiku-5-5 | 3371 | end | 989 | 504 | 0 | 0 | 143 |  |
| 19 | #15 | narrate | c10/text | 1 |  | claude-haiku-5-5 | 3903 | end | 893 | 507 | 0 | 0 | 210 |  |
| 20 | #15 | narrate | c11/text | 1 |  | claude-haiku-5-5 | 6411 | end | 834 | 953 | 0 | 0 | 331 |  |
| 21 | #15 | narrate | c12/text | 1 |  | claude-haiku-5-5 | 6823 | end | 933 | 971 | 0 | 0 | 367 |  |
| 22 | #15 | narrate | / | 1 |  | claude-haiku-5-5 | 8166 | end | 1165 | 1035 | 0 | 0 | 167 |  |
| 23 | #15 | narrate | / | 1 |  | claude-haiku-5-5 | 4717 | end | 793 | 572 | 0 | 0 | 138 |  |
| 24 | #15 | narrate | / | 1 |  | claude-haiku-5-5 | 5181 | end | 831 | 854 | 0 | 0 | 172 |  |
| 25 | #15 | narrate | c13/text | 1 |  | claude-haiku-5-5 | 11139 | end | 2829 | 1672 | 0 | 0 | 639 |  |
| 26 | #16 | judge | c14/judge | 1 |  | claude-haiku-5-5 | 2686 | end | 462 | 219 | 570 | 0 | 255 |  |
| 27 | #16 | reward | c14/reward | 1 |  | claude-haiku-5-5 | 3282 | end | 2364 | 304 | 0 | 0 | 228 |  |
| 28 | #16 | narrate | c14/text | 1 |  | claude-haiku-5-5 | 5743 | end | 1051 | 896 | 0 | 0 | 506 |  |
| 29 | #16 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8125 | end | 1198 | 1605 | 583 | 0 | 336 |  |
| 30 | #17 | judge | c15/judge | 1 |  | claude-haiku-5-5 | 1943 | end | 449 | 203 | 570 | 0 | 240 |  |
| 31 | #17 | reward | c15/reward | 1 |  | claude-haiku-5-5 | 4054 | end | 2326 | 704 | 0 | 0 | 275 |  |
| 32 | #17 | narrate | c15/text | 1 |  | claude-haiku-5-5 | 7461 | end | 1087 | 1185 | 0 | 0 | 437 |  |
| 33 | #17 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8441 | end | 1112 | 1644 | 583 | 0 | 344 |  |
| 34 | #18 | narrate | c16/text | 1 |  | claude-haiku-5-5 | 3282 | end | 685 | 478 | 0 | 0 | 118 |  |
| 35 | #18 | narrate | c17/text | 1 |  | claude-haiku-5-5 | 5245 | end | 785 | 684 | 0 | 0 | 315 |  |
| 36 | #18 | narrate | / | 1 |  | claude-haiku-5-5 | 7925 | end | 1143 | 1083 | 0 | 0 | 208 |  |
| 37 | #18 | narrate | / | 1 |  | claude-haiku-5-5 | 7032 | end | 1093 | 952 | 0 | 0 | 134 |  |
| 38 | #18 | narrate | / | 1 |  | claude-haiku-5-5 | 6146 | end | 1033 | 972 | 0 | 0 | 171 |  |
| 39 | #18 | narrate | / | 1 |  | claude-haiku-5-5 | 6088 | end | 993 | 1052 | 0 | 0 | 170 |  |
| 40 | #18 | narrate | c18/text | 1 |  | claude-haiku-5-5 | 8376 | end | 3475 | 1148 | 0 | 0 | 512 |  |
| 41 | #19 | judge | c19/judge | 1 |  | claude-haiku-5-5 | 1849 | end | 442 | 113 | 570 | 0 | 155 |  |
| 42 | #19 | reward | c19/reward | 1 |  | claude-haiku-5-5 | 4048 | end | 2216 | 527 | 0 | 0 | 241 |  |
| 43 | #19 | narrate | c19/text | 1 |  | claude-haiku-5-5 | 6158 | end | 887 | 856 | 0 | 0 | 398 |  |
| 44 | #20 | narrate | c20/text | 1 |  | claude-haiku-5-5 | 3790 | end | 685 | 562 | 0 | 0 | 151 |  |
| 45 | #20 | narrate | / | 1 |  | claude-haiku-5-5 | 5078 | end | 691 | 740 | 0 | 0 | 337 |  |
| 46 | #20 | narrate | c21/text | 1 |  | claude-haiku-5-5 | 3278 | end | 863 | 481 | 0 | 0 | 154 |  |
| 47 | #20 | narrate | c22/text | 1 |  | claude-haiku-5-5 | 4802 | end | 789 | 680 | 0 | 0 | 259 |  |
| 48 | #20 | narrate | / | 1 |  | claude-haiku-5-5 | 3863 |  | 0 | 0 | 0 | 0 | 0 | cancel：取消  |
| 49 | #20 | narrate | / | 1 |  | claude-haiku-5-5 | 3519 |  | 0 | 0 | 0 | 0 | 0 | cancel：取消  |
| 50 | #20 | narrate | / | 1 |  | claude-haiku-5-5 | 3097 |  | 0 | 0 | 0 | 0 | 0 | cancel：取消  |
| 51 | #20 | narrate | c23/text | 1 |  | claude-haiku-5-5 | 7485 | end | 3487 | 1269 | 0 | 0 | 342 |  |
| 52 | #20 | narrate | c24/text | 1 |  | claude-haiku-5-5 | 5444 | end | 807 | 756 | 0 | 0 | 345 |  |
| 53 | #21 | narrate | c25/text | 1 |  | claude-haiku-5-5 | 4396 | end | 887 | 706 | 0 | 0 | 133 |  |
| 54 | #21 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6274 | end | 1113 | 881 | 583 | 0 | 312 |  |
| 55 | #21 | judge | c26/judge | 1 |  | claude-haiku-5-5 | 2041 | end | 471 | 178 | 570 | 0 | 222 |  |
| 56 | #21 | relate | c26/relate | 1 |  | claude-haiku-5-5 | 1049 | end | 456 | 84 | 599 | 0 | 97 |  |
| 57 | #21 | reward | c26/reward | 1 |  | claude-haiku-5-5 | 1726 | end | 2320 | 140 | 0 | 0 | 108 |  |
| 58 | #21 | narrate | c26/text | 1 |  | claude-haiku-5-5 | 7339 | end | 1394 | 1038 | 0 | 0 | 552 |  |
| 59 | #22 | narrate | c27/text | 1 |  | claude-haiku-5-5 | 3528 | end | 891 | 566 | 0 | 0 | 119 |  |
| 60 | #22 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8285 | end | 1127 | 1407 | 583 | 0 | 336 |  |
| 61 | #22 | judge | c28/judge | 1 |  | claude-haiku-5-5 | 3050 | end | 483 | 376 | 570 | 0 | 222 |  |
| 62 | #22 | relate | c28/relate | 1 |  | claude-haiku-5-5 | 3333 | end | 478 | 279 | 599 | 0 | 93 |  |
| 63 | #22 | reward | c28/reward | 1 |  | claude-haiku-5-5 | 1788 | end | 2332 | 195 | 0 | 0 | 133 |  |
| 64 | #22 | narrate | c28/text | 1 |  | claude-haiku-5-5 | 8503 | end | 1408 | 1543 | 0 | 0 | 384 |  |
| 65 | #24 | narrate | / | 1 |  | claude-haiku-5-5 | 4300 | end | 651 | 688 | 0 | 0 | 145 |  |
| 66 | #32 | narrate | c32/text | 1 |  | claude-haiku-5-5 | 4927 | end | 905 | 739 | 0 | 0 | 267 |  |
| 67 | #32 | judge | c33/judge | 1 |  | claude-haiku-5-5 | 2086 | end | 477 | 163 | 570 | 0 | 206 |  |
| 68 | #32 | reward | c33/reward | 1 |  | claude-haiku-5-5 | 1780 | end | 2271 | 179 | 0 | 0 | 106 |  |
| 69 | #32 | relate | c33/relate | 1 |  | claude-haiku-5-5 | 3741 | end | 410 | 438 | 599 | 0 | 90 |  |
| 70 | #32 | narrate | c33/text | 1 |  | claude-haiku-5-5 | 7956 | end | 1358 | 1176 | 0 | 0 | 571 |  |
| 71 | #34 | narrate | c34/text | 1 |  | claude-haiku-5-5 | 4681 | end | 809 | 757 | 0 | 0 | 219 |  |
| 72 | #34 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3573 | end | 1155 | 494 | 583 | 0 | 444 |  |
| 73 | #34 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 2888 | end | 1184 | 381 | 583 | 0 | 354 |  |
| 74 | #34 | judge | c35/judge | 1 |  | claude-haiku-5-5 | 2074 | end | 441 | 150 | 570 | 0 | 203 |  |
| 75 | #34 | relate | c35/relate | 1 |  | claude-haiku-5-5 | 994 | end | 432 | 79 | 599 | 0 | 100 |  |
| 76 | #34 | reward | c35/reward | 1 |  | claude-haiku-5-5 | 3152 | end | 2288 | 258 | 0 | 0 | 101 |  |
| 77 | #34 | narrate | c35/text | 1 |  | claude-haiku-5-5 | 9052 | end | 1315 | 1465 | 0 | 0 | 317 |  |
| 78 | #35 | relate | c36/relate | 1 |  | claude-haiku-5-5 | 3222 | end | 258 | 276 | 599 | 0 | 81 |  |
| 79 | #35 | narrate | c36/text | 1 |  | claude-haiku-5-5 | 8131 | end | 1069 | 1210 | 0 | 0 | 538 |  |
| 80 | #37 | judge | c38/judge | 1 |  | claude-haiku-5-5 | 4179 | end | 438 | 477 | 570 | 0 | 169 |  |
| 81 | #37 | reward | c38/reward | 1 |  | claude-haiku-5-5 | 3436 | end | 2290 | 461 | 0 | 0 | 103 |  |
| 82 | #37 | narrate | c38/text | 1 |  | claude-haiku-5-5 | 5378 | end | 943 | 772 | 0 | 0 | 273 |  |
| 83 | #39 | narrate | / | 1 |  | claude-haiku-5-5 | 4399 | end | 731 | 630 | 0 | 0 | 277 |  |
| 84 | #39 | narrate | c39/text | 1 |  | claude-haiku-5-5 | 4022 | end | 1004 | 558 | 0 | 0 | 148 |  |
| 85 | #39 | narrate | c40/text | 1 |  | claude-haiku-5-5 | 4689 | end | 910 | 648 | 0 | 0 | 263 |  |
| 86 | #39 | narrate | c41/text | 1 |  | claude-haiku-5-5 | 4628 | end | 859 | 691 | 0 | 0 | 264 |  |
| 87 | #39 | narrate | c42/text | 1 |  | claude-haiku-5-5 | 8852 | end | 958 | 1185 | 0 | 0 | 592 |  |
| 88 | #39 | narrate | / | 1 |  | claude-haiku-5-5 | 5947 | end | 1309 | 913 | 0 | 0 | 172 |  |
| 89 | #39 | narrate | c43/text | 1 |  | claude-haiku-5-5 | 7847 | end | 2211 | 1074 | 0 | 0 | 448 |  |
| 90 | #40 | judge | c44/judge | 1 |  | claude-haiku-5-5 | 2216 | end | 441 | 179 | 570 | 0 | 223 |  |
| 91 | #40 | reward | c44/reward | 1 |  | claude-haiku-5-5 | 3923 | end | 2242 | 621 | 0 | 0 | 151 |  |
| 92 | #40 | narrate | c44/text | 1 |  | claude-haiku-5-5 | 5195 | end | 895 | 804 | 0 | 0 | 253 |  |
| 93 | #41 | narrate | c45/text | 1 |  | claude-haiku-5-5 | 3980 | end | 685 | 551 | 0 | 0 | 189 |  |
| 94 | #41 | narrate | c46/text | 1 |  | claude-haiku-5-5 | 4270 | end | 785 | 561 | 0 | 0 | 256 |  |
| 95 | #41 | narrate | / | 1 |  | claude-haiku-5-5 | 7807 | end | 1139 | 803 | 0 | 0 | 160 |  |
| 96 | #41 | narrate | / | 1 |  | claude-haiku-5-5 | 5417 | end | 813 | 593 | 0 | 0 | 126 |  |
| 97 | #41 | narrate | / | 1 |  | claude-haiku-5-5 | 7067 | end | 781 | 990 | 0 | 0 | 160 |  |
| 98 | #41 | narrate | c47/text | 1 |  | claude-haiku-5-5 | 3992 | end | 2687 | 679 | 0 | 0 | 177 |  |
| 99 | #42 | judge | c48/judge | 1 |  | claude-haiku-5-5 | 2457 | end | 464 | 303 | 570 | 0 | 187 |  |
| 100 | #42 | reward | c48/reward | 1 |  | claude-haiku-5-5 | 2916 | end | 2312 | 314 | 0 | 0 | 15 |  |
| 101 | #42 | narrate | c48/text | 1 |  | claude-haiku-5-5 | 5167 | end | 991 | 781 | 0 | 0 | 398 |  |
| 102 | #42 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6532 | end | 1154 | 1169 | 583 | 0 | 318 |  |
| 103 | #43 | judge | c49/judge | 1 |  | claude-haiku-5-5 | 2584 | end | 442 | 209 | 570 | 0 | 242 |  |
| 104 | #43 | reward | c49/reward | 1 |  | claude-haiku-5-5 | 3826 | end | 2304 | 607 | 0 | 0 | 193 |  |
| 105 | #43 | narrate | c49/text | 1 |  | claude-haiku-5-5 | 6098 | end | 981 | 873 | 0 | 0 | 449 |  |
| 106 | #43 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 5810 | end | 1141 | 857 | 583 | 0 | 378 |  |
| 107 | #44 | judge | c50/judge | 1 |  | claude-haiku-5-5 | 3875 | end | 466 | 437 | 570 | 0 | 214 |  |
| 108 | #44 | judge | c50/judge | 2 |  | claude-haiku-5-5 | 3003 | end | 501 | 318 | 570 | 0 | 198 |  |
| 109 | #44 | reward | c50/reward | 1 |  | claude-haiku-5-5 | 4112 | end | 2336 | 680 | 0 | 0 | 232 |  |
| 110 | #44 | narrate | c50/text | 1 |  | claude-haiku-5-5 | 7770 | end | 1087 | 1105 | 0 | 0 | 575 |  |
| 111 | #45 | judge | c51/judge | 1 |  | claude-haiku-5-5 | 3684 | end | 444 | 331 | 570 | 0 | 156 |  |
| 112 | #45 | reward | c51/reward | 1 |  | claude-haiku-5-5 | 3558 | end | 2252 | 566 | 0 | 0 | 147 |  |
| 113 | #45 | narrate | c51/text | 1 |  | claude-haiku-5-5 | 5555 | end | 905 | 870 | 0 | 0 | 340 |  |
| 114 | #46 | judge | c52/judge | 1 |  | claude-haiku-5-5 | 2177 | end | 444 | 158 | 570 | 0 | 211 |  |
| 115 | #46 | reward | c52/reward | 1 |  | claude-haiku-5-5 | 3402 | end | 2280 | 597 | 0 | 0 | 294 |  |
| 116 | #46 | narrate | c52/text | 1 |  | claude-haiku-5-5 | 5692 | end | 1001 | 846 | 0 | 0 | 321 |  |
| 117 | #47 | narrate | c53/text | 1 |  | claude-haiku-5-5 | 3456 | end | 685 | 502 | 0 | 0 | 143 |  |
| 118 | #47 | narrate | / | 1 |  | claude-haiku-5-5 | 5320 | end | 661 | 568 | 0 | 0 | 230 |  |
| 119 | #47 | narrate | c54/text | 1 |  | claude-haiku-5-5 | 3426 | end | 751 | 467 | 0 | 0 | 142 |  |
| 120 | #47 | narrate | c55/text | 1 |  | claude-haiku-5-5 | 4036 | end | 785 | 579 | 0 | 0 | 176 |  |
| 121 | #47 | narrate | / | 1 |  | claude-haiku-5-5 | 14411 | end | 1083 | 847 | 0 | 0 | 216 |  |
| 122 | #47 | narrate | / | 1 |  | claude-haiku-5-5 | 14883 | end | 1617 | 1315 | 0 | 0 | 216 |  |
| 123 | #47 | narrate | / | 1 |  | claude-haiku-5-5 | 12408 | end | 941 | 860 | 0 | 0 | 167 |  |
| 124 | #47 | narrate | / | 1 |  | claude-haiku-5-5 | 5071 | end | 1537 | 874 | 0 | 0 | 202 |  |
| 125 | #47 | narrate | / | 1 |  | claude-haiku-5-5 | 6212 | end | 1021 | 1023 | 0 | 0 | 185 |  |
| 126 | #47 | narrate | / | 1 |  | claude-haiku-5-5 | 7866 | end | 1427 | 1326 | 0 | 0 | 232 |  |
| 127 | #47 | narrate | / | 1 |  | claude-haiku-5-5 | 5668 | end | 1155 | 1015 | 0 | 0 | 178 |  |
| 128 | #47 | narrate | c56/text | 1 |  | claude-haiku-5-5 | 14183 | end | 3673 | 2098 | 0 | 0 | 905 |  |
| 129 | #48 | judge | c57/judge | 1 |  | claude-haiku-5-5 | 3829 | end | 449 | 433 | 570 | 0 | 188 |  |
| 130 | #48 | reward | c57/reward | 1 |  | claude-haiku-5-5 | 3009 | end | 2302 | 279 | 0 | 0 | 15 |  |
| 131 | #48 | narrate | c57/text | 1 |  | claude-haiku-5-5 | 5423 | end | 955 | 778 | 0 | 0 | 381 |  |
| 132 | #49 | narrate | c58/text | 1 |  | claude-haiku-5-5 | 2689 | end | 971 | 357 | 0 | 0 | 165 |  |
| 133 | #49 | narrate | / | 1 |  | claude-haiku-5-5 | 3207 | end | 631 | 581 | 0 | 0 | 134 |  |
| 134 | #49 | narrate | c59/text | 1 |  | claude-haiku-5-5 | 3082 | end | 749 | 481 | 0 | 0 | 119 |  |
| 135 | #50 | narrate | / | 1 |  | claude-haiku-5-5 | 5865 | end | 651 | 830 | 0 | 0 | 160 |  |
| 136 | #51 | judge | c61/judge | 1 |  | claude-haiku-5-5 | 1711 | end | 488 | 177 | 570 | 0 | 217 |  |
| 137 | #51 | relate | c61/relate | 1 |  | claude-haiku-5-5 | 1520 | end | 474 | 77 | 599 | 0 | 88 |  |
| 138 | #51 | reward | c61/reward | 1 |  | claude-haiku-5-5 | 2568 | end | 2328 | 137 | 0 | 0 | 109 |  |
| 139 | #51 | narrate | c61/text | 1 |  | claude-haiku-5-5 | 4634 | end | 1211 | 758 | 0 | 0 | 311 |  |
| 140 | #52 | narrate | c62/text | 1 |  | claude-haiku-5-5 | 4713 | end | 699 | 661 | 0 | 0 | 116 |  |
| 141 | #52 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6760 | end | 1084 | 1167 | 583 | 0 | 282 |  |
| 142 | #52 | judge | c63/judge | 1 |  | claude-haiku-5-5 | 1524 | end | 480 | 181 | 570 | 0 | 233 |  |
| 143 | #52 | relate | c63/relate | 1 |  | claude-haiku-5-5 | 3684 | end | 446 | 317 | 599 | 0 | 99 |  |
| 144 | #52 | reward | c63/reward | 1 |  | claude-haiku-5-5 | 2896 | end | 2259 | 384 | 0 | 0 | 111 |  |
| 145 | #52 | narrate | c63/text | 1 |  | claude-haiku-5-5 | 5690 | end | 1209 | 836 | 0 | 0 | 329 |  |
| 146 | #53 | narrate | c64/text | 1 |  | claude-haiku-5-5 | 4425 | end | 715 | 594 | 0 | 0 | 62 |  |
| 147 | #53 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7644 | end | 1153 | 1152 | 583 | 0 | 324 |  |
| 148 | #53 | judge | c65/judge | 1 |  | claude-haiku-5-5 | 1667 | end | 446 | 175 | 570 | 0 | 218 |  |
| 149 | #53 | relate | c65/relate | 1 |  | claude-haiku-5-5 | 3478 | end | 454 | 305 | 599 | 0 | 94 |  |
| 150 | #53 | reward | c65/reward | 1 |  | claude-haiku-5-5 | 2760 | end | 2310 | 374 | 0 | 0 | 102 |  |
| 151 | #53 | narrate | c65/text | 1 |  | claude-haiku-5-5 | 7794 | end | 1247 | 1184 | 0 | 0 | 417 |  |
| 152 | #54 | narrate | c66/text | 1 |  | claude-haiku-5-5 | 3010 | end | 737 | 294 | 0 | 0 | 259 |  |
| 153 | #54 | narrate | c67/text | 1 |  | claude-haiku-5-5 | 3698 | end | 685 | 545 | 0 | 0 | 109 |  |
| 154 | #54 | narrate | / | 1 |  | claude-haiku-5-5 | 5167 | end | 689 | 901 | 0 | 0 | 195 |  |
| 155 | #54 | judge | c68/judge | 1 |  | claude-haiku-5-5 | 1880 | end | 441 | 140 | 570 | 0 | 207 |  |
| 156 | #54 | reward | c68/reward | 1 |  | claude-haiku-5-5 | 3509 | end | 2242 | 500 | 0 | 0 | 200 |  |
| 157 | #54 | narrate | c68/text | 1 |  | claude-haiku-5-5 | 6055 | end | 895 | 858 | 0 | 0 | 283 |  |
| 158 | #54 | narrate | c69/text | 1 |  | claude-haiku-5-5 | 4709 | end | 785 | 631 | 0 | 0 | 293 |  |
| 159 | #54 | narrate | c70/text | 1 |  | claude-haiku-5-5 | 6783 | end | 1991 | 999 | 0 | 0 | 360 |  |
| 160 | #55 | judge | c71/judge | 1 |  | claude-haiku-5-5 | 3590 | end | 438 | 435 | 570 | 0 | 196 |  |
| 161 | #55 | reward | c71/reward | 1 |  | claude-haiku-5-5 | 2490 | end | 2288 | 172 | 0 | 0 | 15 |  |
| 162 | #55 | narrate | c71/text | 1 |  | claude-haiku-5-5 | 5092 | end | 941 | 790 | 0 | 0 | 225 |  |
| 163 | #56 | narrate | c72/text | 1 |  | claude-haiku-5-5 | 5385 | end | 685 | 774 | 0 | 0 | 242 |  |
| 164 | #56 | narrate | c73/text | 1 |  | claude-haiku-5-5 | 3534 | end | 785 | 512 | 0 | 0 | 137 |  |
| 165 | #56 | narrate | / | 1 |  | claude-haiku-5-5 | 25653 | end | 1629 | 2090 | 0 | 0 | 210 |  |
| 166 | #56 | narrate | / | 1 |  | claude-haiku-5-5 | 20353 | end | 1093 | 1300 | 0 | 0 | 168 |  |
| 167 | #56 | narrate | / | 1 |  | claude-haiku-5-5 | 15912 | end | 1501 | 1063 | 0 | 0 | 171 |  |
| 168 | #56 | narrate | / | 1 |  | claude-haiku-5-5 | 5601 | end | 1175 | 913 | 0 | 0 | 143 |  |
| 169 | #56 | narrate | / | 1 |  | claude-haiku-5-5 | 7042 | end | 1059 | 1122 | 0 | 0 | 161 |  |
| 170 | #56 | narrate | / | 1 |  | claude-haiku-5-5 | 5083 | end | 929 | 732 | 0 | 0 | 117 |  |
| 171 | #56 | narrate | / | 1 |  | claude-haiku-5-5 | 4408 | end | 1033 | 782 | 0 | 0 | 148 |  |
| 172 | #56 | narrate | / | 1 |  | claude-haiku-5-5 | 5978 | end | 1017 | 918 | 0 | 0 | 126 |  |
| 173 | #56 | narrate | / | 1 |  | claude-haiku-5-5 | 5508 | end | 989 | 908 | 0 | 0 | 119 |  |
| 174 | #56 | narrate | / | 1 |  | claude-haiku-5-5 | 5202 | end | 799 | 768 | 0 | 0 | 166 |  |
| 175 | #56 | narrate | / | 1 |  | claude-haiku-5-5 | 5936 | end | 989 | 832 | 0 | 0 | 146 |  |
| 176 | #56 | narrate | c74/text | 1 |  | claude-haiku-5-5 | 8049 | end | 3949 | 1205 | 0 | 0 | 522 |  |
| 177 | #57 | judge | c75/judge | 1 |  | claude-haiku-5-5 | 3259 | end | 488 | 313 | 570 | 0 | 200 |  |
| 178 | #57 | reward | c75/reward | 1 |  | claude-haiku-5-5 | 2277 | end | 2276 | 223 | 0 | 0 | 15 |  |
| 179 | #57 | narrate | c75/text | 1 |  | claude-haiku-5-5 | 5849 | end | 929 | 868 | 0 | 0 | 332 |  |
| 180 | #58 | judge | c76/judge | 1 |  | claude-haiku-5-5 | 2396 | end | 497 | 174 | 570 | 0 | 212 |  |
| 181 | #58 | reward | c76/reward | 1 |  | claude-haiku-5-5 | 3298 | end | 2290 | 461 | 0 | 0 | 213 |  |
| 182 | #58 | narrate | c76/text | 1 |  | claude-haiku-5-5 | 9659 | end | 969 | 1123 | 0 | 0 | 532 |  |
| 183 | #59 | narrate | c77/text | 1 |  | claude-haiku-5-5 | 4484 | end | 685 | 643 | 0 | 0 | 292 |  |
| 184 | #59 | narrate | c78/text | 1 |  | claude-haiku-5-5 | 5332 | end | 789 | 744 | 0 | 0 | 264 |  |
| 185 | #59 | narrate | / | 1 |  | claude-haiku-5-5 | 15631 | end | 1711 | 1278 | 0 | 0 | 219 |  |
| 186 | #59 | narrate | / | 1 |  | claude-haiku-5-5 | 12209 | end | 1107 | 1075 | 0 | 0 | 166 |  |
| 187 | #59 | narrate | / | 1 |  | claude-haiku-5-5 | 11929 | end | 1619 | 1511 | 0 | 0 | 231 |  |
| 188 | #59 | narrate | c79/text | 1 |  | claude-haiku-5-5 | 7917 | end | 3889 | 988 | 0 | 0 | 510 |  |
| 189 | #59 | narrate | / | 1 |  | claude-haiku-5-5 | 6599 | end | 757 | 915 | 0 | 0 | 435 |  |
| 190 | #59 | narrate | c80/text | 1 |  | claude-haiku-5-5 | 4970 | end | 955 | 593 | 0 | 0 | 233 |  |
| 191 | #59 | scene_gate | c81/gate | 1 | 是 | claude-haiku-5-5 | 1489 | end | 892 | 116 | 927 | 0 | 154 |  |
| 192 | #59 | narrate | c81/text | 1 | 是 | claude-haiku-5-5 | 6830 | end | 883 | 970 | 0 | 0 | 400 |  |
| 193 | #59 | reward | c82/reward | 1 |  | claude-haiku-5-5 | 1839 | end | 2370 | 114 | 0 | 0 | 15 |  |
| 194 | #59 | sex_record | c82/sex | 1 | 是 | claude-haiku-5-5 | 4523 | end | 684 | 602 | 638 | 0 | 93 |  |
| 195 | #59 | sink | c82/sink | 1 | 是 | claude-haiku-5-5 | 3536 | end | 601 | 333 | 601 | 0 | 85 |  |
| 196 | #59 | tendency | c82/tend | 1 | 是 | claude-haiku-5-5 | 1089 | end | 438 | 10 | 527 | 0 | 11 |  |
| 197 | #59 | relate | c82/relate | 1 |  | claude-haiku-5-5 | 2099 | end | 501 | 125 | 535 | 0 | 41 |  |
| 198 | #59 | sex_record | c82/sex | 2 | 是 | claude-haiku-5-5 | 3112 | end | 729 | 328 | 638 | 0 | 87 |  |
| 199 | #59 | narrate | c82/text | 1 | 是 | claude-haiku-5-5 | 10057 | end | 1373 | 1566 | 0 | 0 | 501 |  |
| 200 | #59 | narrate | c83/text | 1 |  | claude-haiku-5-5 | 2568 | end | 747 | 254 | 0 | 0 | 226 |  |
| 201 | #60 | judge | c84/judge | 1 |  | claude-haiku-5-5 | 1825 | end | 484 | 200 | 570 | 0 | 249 |  |
| 202 | #60 | reward | c84/reward | 1 |  | claude-haiku-5-5 | 3966 | end | 2340 | 681 | 0 | 0 | 316 |  |
| 203 | #60 | narrate | c84/text | 1 |  | claude-haiku-5-5 | 7037 | end | 1077 | 1058 | 0 | 0 | 421 |  |
| 204 | #60 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8677 | end | 1149 | 1485 | 583 | 0 | 403 |  |
| 205 | #61 | narrate | c85/text | 1 |  | claude-haiku-5-5 | 5358 | end | 789 | 751 | 0 | 0 | 314 |  |
| 206 | #61 | narrate | / | 1 |  | claude-haiku-5-5 | 11510 | end | 1097 | 976 | 0 | 0 | 168 |  |
| 207 | #61 | narrate | / | 1 |  | claude-haiku-5-5 | 9873 | end | 1019 | 782 | 0 | 0 | 160 |  |
| 208 | #61 | narrate | / | 1 |  | claude-haiku-5-5 | 9464 | end | 1081 | 1104 | 0 | 0 | 168 |  |
| 209 | #61 | narrate | c86/text | 1 |  | claude-haiku-5-5 | 9643 | end | 3439 | 1371 | 0 | 0 | 640 |  |
| 210 | #61 | narrate | / | 1 |  | claude-haiku-5-5 | 7095 | end | 757 | 1036 | 0 | 0 | 254 |  |
| 211 | #61 | narrate | c87/text | 1 |  | claude-haiku-5-5 | 2980 | end | 893 | 275 | 0 | 0 | 231 |  |
| 212 | #61 | scene_gate | c88/gate | 1 | 是 | claude-haiku-5-5 | 997 | end | 895 | 117 | 927 | 0 | 162 |  |
| 213 | #61 | narrate | c88/text | 1 | 是 | claude-haiku-5-5 | 4442 | end | 913 | 695 | 0 | 0 | 231 |  |
| 214 | #61 | reward | c89/reward | 1 |  | claude-haiku-5-5 | 2232 | end | 2370 | 140 | 0 | 0 | 15 |  |
| 215 | #61 | sex_record | c89/sex | 1 | 是 | claude-haiku-5-5 | 1472 | end | 660 | 79 | 638 | 0 | 97 |  |
| 216 | #61 | sink | c89/sink | 1 | 是 | claude-haiku-5-5 | 3024 | end | 601 | 382 | 601 | 0 | 102 |  |
| 217 | #61 | tendency | c89/tend | 1 | 是 | claude-haiku-5-5 | 747 | end | 438 | 10 | 527 | 0 | 11 |  |
| 218 | #61 | relate | c89/relate | 1 |  | claude-haiku-5-5 | 3007 | end | 501 | 256 | 535 | 0 | 41 |  |
| 219 | #61 | sex_record | c89/sex | 2 | 是 | claude-haiku-5-5 | 4169 | end | 698 | 519 | 638 | 0 | 108 |  |
| 220 | #61 | narrate | c89/text | 1 | 是 | claude-haiku-5-5 | 12425 | end | 1459 | 2178 | 0 | 0 | 581 |  |
| 221 | #61 | narrate | c90/text | 1 |  | claude-haiku-5-5 | 3673 | end | 747 | 451 | 0 | 0 | 229 |  |
| 222 | #62 | judge | c91/judge | 1 |  | claude-haiku-5-5 | 1594 | end | 497 | 147 | 570 | 0 | 207 |  |
| 223 | #62 | reward | c91/reward | 1 |  | claude-haiku-5-5 | 4157 | end | 2280 | 552 | 0 | 0 | 81 |  |
| 224 | #62 | narrate | c91/text | 1 |  | claude-haiku-5-5 | 7239 | end | 963 | 1041 | 0 | 0 | 416 |  |
| 225 | #63 | judge | c92/judge | 1 |  | claude-haiku-5-5 | 2378 | end | 477 | 309 | 570 | 0 | 186 |  |
| 226 | #63 | reward | c92/reward | 1 |  | claude-haiku-5-5 | 3180 | end | 2334 | 475 | 0 | 0 | 200 |  |
| 227 | #63 | narrate | c92/text | 1 |  | claude-haiku-5-5 | 6953 | end | 1013 | 1068 | 0 | 0 | 412 |  |
| 228 | #64 | judge | c93/judge | 1 |  | claude-haiku-5-5 | 3313 | end | 477 | 509 | 570 | 0 | 210 |  |
| 229 | #64 | reward | c93/reward | 1 |  | claude-haiku-5-5 | 3704 | end | 2292 | 627 | 0 | 0 | 202 |  |
| 230 | #64 | narrate | c93/text | 1 |  | claude-haiku-5-5 | 5694 | end | 945 | 863 | 0 | 0 | 250 |  |
| 231 | #65 | judge | c94/judge | 1 |  | claude-haiku-5-5 | 1619 | end | 495 | 177 | 570 | 0 | 222 |  |
| 232 | #65 | reward | c94/reward | 1 |  | claude-haiku-5-5 | 3151 | end | 2284 | 292 | 0 | 0 | 104 |  |
| 233 | #65 | narrate | c94/text | 1 |  | claude-haiku-5-5 | 5821 | end | 959 | 784 | 0 | 0 | 430 |  |
| 234 | #65 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3870 | end | 1124 | 449 | 583 | 0 | 405 |  |
| 235 | #65 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 3549 | end | 1153 | 496 | 583 | 0 | 444 |  |
| 236 | #66 | judge | c95/judge | 1 |  | claude-haiku-5-5 | 1696 | end | 485 | 184 | 570 | 0 | 227 |  |
| 237 | #66 | reward | c95/reward | 1 |  | claude-haiku-5-5 | 3484 | end | 2294 | 481 | 0 | 0 | 145 |  |
| 238 | #66 | narrate | c95/text | 1 |  | claude-haiku-5-5 | 6058 | end | 947 | 920 | 0 | 0 | 223 |  |
| 239 | #67 | judge | c96/judge | 1 |  | claude-haiku-5-5 | 2292 | end | 483 | 179 | 570 | 0 | 226 |  |
| 240 | #67 | reward | c96/reward | 1 |  | claude-haiku-5-5 | 2582 | end | 2276 | 397 | 0 | 0 | 208 |  |
| 241 | #67 | narrate | c96/text | 1 |  | claude-haiku-5-5 | 6653 | end | 947 | 975 | 0 | 0 | 398 |  |
| 242 | #68 | judge | c97/judge | 1 |  | claude-haiku-5-5 | 2192 | end | 489 | 186 | 570 | 0 | 224 |  |
| 243 | #68 | reward | c97/reward | 1 |  | claude-haiku-5-5 | 3144 | end | 2298 | 387 | 0 | 0 | 144 |  |
| 244 | #68 | narrate | c97/text | 1 |  | claude-haiku-5-5 | 3721 | end | 973 | 585 | 0 | 0 | 247 |  |
| 245 | #68 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7983 | end | 1103 | 1427 | 583 | 0 | 354 |  |
| 246 | #69 | judge | c98/judge | 1 |  | claude-haiku-5-5 | 2116 | end | 481 | 166 | 570 | 0 | 210 |  |
| 247 | #69 | reward | c98/reward | 1 |  | claude-haiku-5-5 | 3181 | end | 2246 | 347 | 0 | 0 | 144 |  |
| 248 | #69 | narrate | c98/text | 1 |  | claude-haiku-5-5 | 5221 | end | 921 | 704 | 0 | 0 | 340 |  |
| 249 | #69 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6789 | end | 1156 | 1161 | 583 | 0 | 339 |  |
| 250 | #70 | judge | c99/judge | 1 |  | claude-haiku-5-5 | 1731 | end | 489 | 184 | 570 | 0 | 227 |  |
| 251 | #70 | reward | c99/reward | 1 |  | claude-haiku-5-5 | 3809 | end | 2290 | 568 | 0 | 0 | 158 |  |
| 252 | #70 | narrate | c99/text | 1 |  | claude-haiku-5-5 | 5978 | end | 943 | 895 | 0 | 0 | 325 |  |
| 253 | #71 | judge | c100/judge | 1 |  | claude-haiku-5-5 | 1829 | end | 478 | 230 | 570 | 0 | 270 |  |
| 254 | #71 | reward | c100/reward | 1 |  | claude-haiku-5-5 | 3128 | end | 2366 | 554 | 0 | 0 | 208 |  |
| 255 | #71 | narrate | c100/text | 1 |  | claude-haiku-5-5 | 3894 | end | 1049 | 601 | 0 | 0 | 181 |  |
| 256 | #72 | judge | c101/judge | 1 |  | claude-haiku-5-5 | 4233 | end | 480 | 523 | 570 | 0 | 194 |  |
| 257 | #72 | reward | c101/reward | 1 |  | claude-haiku-5-5 | 3008 | end | 2246 | 479 | 0 | 0 | 216 |  |
| 258 | #72 | narrate | c101/text | 1 |  | claude-haiku-5-5 | 6855 | end | 917 | 964 | 0 | 0 | 454 |  |
| 259 | #73 | narrate | c102/text | 1 |  | claude-haiku-5-5 | 5557 | end | 789 | 751 | 0 | 0 | 332 |  |
| 260 | #73 | narrate | / | 1 |  | claude-haiku-5-5 | 10518 | end | 1255 | 1423 | 0 | 0 | 185 |  |
| 261 | #73 | narrate | c103/text | 1 |  | claude-haiku-5-5 | 8948 | end | 2403 | 1331 | 0 | 0 | 306 |  |
| 262 | #73 | narrate | / | 1 |  | claude-haiku-5-5 | 6906 | end | 757 | 1129 | 0 | 0 | 301 |  |
| 263 | #73 | narrate | c104/text | 1 |  | claude-haiku-5-5 | 5448 | end | 945 | 717 | 0 | 0 | 265 |  |
| 264 | #73 | scene_gate | c105/gate | 1 | 是 | claude-haiku-5-5 | 1678 | end | 908 | 119 | 927 | 0 | 152 |  |
| 265 | #73 | narrate | c105/text | 1 | 是 | claude-haiku-5-5 | 7100 | end | 905 | 975 | 0 | 0 | 327 |  |
| 266 | #73 | sex_record | c106/sex | 1 | 是 | claude-haiku-5-5 | 3340 | end | 680 | 488 | 638 | 0 | 94 |  |
| 267 | #73 | sink | c106/sink | 1 | 是 | claude-haiku-5-5 | 2689 | end | 626 | 380 | 601 | 0 | 90 |  |
| 268 | #73 | tendency | c106/tend | 1 | 是 | claude-haiku-5-5 | 1361 | end | 458 | 10 | 527 | 0 | 11 |  |
| 269 | #73 | relate | c106/relate | 1 |  | claude-haiku-5-5 | 2318 | end | 457 | 132 | 535 | 0 | 41 |  |
| 270 | #73 | sex_record | c106/sex | 2 | 是 | claude-haiku-5-5 | 3529 | end | 725 | 480 | 638 | 0 | 82 |  |
| 271 | #73 | narrate | c106/text | 1 | 是 | claude-haiku-5-5 | 6921 | end | 1447 | 1042 | 0 | 0 | 448 |  |
| 272 | #73 | narrate | c107/text | 1 |  | claude-haiku-5-5 | 3521 | end | 747 | 360 | 0 | 0 | 311 |  |
| 273 | #74 | narrate | c108/text | 1 |  | claude-haiku-5-5 | 5061 | end | 789 | 740 | 0 | 0 | 262 |  |
| 274 | #74 | narrate | / | 1 |  | claude-haiku-5-5 | 12083 | end | 1319 | 1372 | 0 | 0 | 187 |  |
| 275 | #74 | narrate | / | 1 |  | claude-haiku-5-5 | 8890 | end | 1189 | 1101 | 0 | 0 | 203 |  |
| 276 | #74 | narrate | c109/text | 1 |  | claude-haiku-5-5 | 9942 | end | 3167 | 1306 | 0 | 0 | 523 |  |
| 277 | #74 | narrate | / | 1 |  | claude-haiku-5-5 | 7403 | end | 689 | 1251 | 0 | 0 | 333 |  |
| 278 | #74 | narrate | c110/text | 1 |  | claude-haiku-5-5 | 6856 | end | 937 | 900 | 0 | 0 | 419 |  |
| 279 | #74 | scene_gate | c111/gate | 1 | 是 | claude-haiku-5-5 | 879 | end | 817 | 86 | 927 | 0 | 115 |  |
| 280 | #74 | narrate | c111/text | 1 | 是 | claude-haiku-5-5 | 5843 | end | 911 | 835 | 0 | 0 | 296 |  |
| 281 | #74 | sex_record | c112/sex | 1 | 是 | claude-haiku-5-5 | 3921 | end | 594 | 308 | 638 | 0 | 100 |  |
| 282 | #74 | sink | c112/sink | 1 | 是 | claude-haiku-5-5 | 4141 | end | 591 | 428 | 601 | 0 | 111 |  |
| 283 | #74 | tendency | c112/tend | 1 | 是 | claude-haiku-5-5 | 582 | end | 430 | 10 | 527 | 0 | 11 |  |
| 284 | #74 | relate | c112/relate | 1 |  | claude-haiku-5-5 | 1189 | end | 436 | 28 | 535 | 0 | 41 |  |
| 285 | #74 | sex_record | c112/sex | 2 | 是 | claude-haiku-5-5 | 1319 | end | 632 | 73 | 638 | 0 | 93 |  |
| 286 | #74 | narrate | c112/text | 1 | 是 | claude-haiku-5-5 | 8188 | end | 1365 | 1191 | 0 | 0 | 510 |  |
| 287 | #74 | narrate | c113/text | 1 |  | claude-haiku-5-5 | 2536 | end | 747 | 226 | 0 | 0 | 200 |  |
| 288 | #75 | judge | c114/judge | 1 |  | claude-haiku-5-5 | 3786 | end | 498 | 318 | 570 | 0 | 184 |  |
| 289 | #75 | reward | c114/reward | 1 |  | claude-haiku-5-5 | 6018 | end | 2340 | 945 | 0 | 0 | 234 |  |
| 290 | #75 | narrate | c114/text | 1 |  | claude-haiku-5-5 | 8360 | end | 1011 | 1144 | 0 | 0 | 683 |  |
| 291 | #76 | narrate | c115/text | 1 |  | claude-haiku-5-5 | 5754 | end | 789 | 748 | 0 | 0 | 360 |  |
| 292 | #76 | narrate | / | 1 |  | claude-haiku-5-5 | 26618 | end | 1245 | 1072 | 0 | 0 | 204 |  |
| 293 | #76 | narrate | / | 1 |  | claude-haiku-5-5 | 22860 | end | 905 | 893 | 0 | 0 | 154 |  |
| 294 | #76 | narrate | / | 1 |  | claude-haiku-5-5 | 20080 | end | 1121 | 935 | 0 | 0 | 129 |  |
| 295 | #76 | narrate | / | 1 |  | claude-haiku-5-5 | 4104 | end | 943 | 556 | 0 | 0 | 137 |  |
| 296 | #76 | narrate | / | 1 |  | claude-haiku-5-5 | 6553 | end | 1219 | 1125 | 0 | 0 | 199 |  |
| 297 | #76 | narrate | / | 1 |  | claude-haiku-5-5 | 6630 | end | 905 | 856 | 0 | 0 | 112 |  |
| 298 | #76 | narrate | / | 1 |  | claude-haiku-5-5 | 6404 | end | 1161 | 890 | 0 | 0 | 160 |  |
| 299 | #76 | narrate | c116/text | 1 |  | claude-haiku-5-5 | 5812 | end | 3623 | 878 | 0 | 0 | 170 |  |
| 300 | #76 | narrate | / | 1 |  | claude-haiku-5-5 | 7069 | end | 689 | 983 | 0 | 0 | 495 |  |
| 301 | #76 | narrate | c117/text | 1 |  | claude-haiku-5-5 | 4029 | end | 899 | 621 | 0 | 0 | 231 |  |
| 302 | #76 | scene_gate | c118/gate | 1 | 是 | claude-haiku-5-5 | 2753 | end | 819 | 428 | 927 | 0 | 144 |  |
| 303 | #76 | narrate | c118/text | 1 | 是 | claude-haiku-5-5 | 7025 | end | 911 | 960 | 0 | 0 | 338 |  |
| 304 | #76 | reward | c119/reward | 1 |  | claude-haiku-5-5 | 1763 | end | 2370 | 141 | 0 | 0 | 15 |  |
| 305 | #76 | sex_record | c119/sex | 1 | 是 | claude-haiku-5-5 | 1512 | end | 606 | 74 | 638 | 0 | 94 |  |
| 306 | #76 | sink | c119/sink | 1 | 是 | claude-haiku-5-5 | 2665 | end | 601 | 255 | 601 | 0 | 91 |  |
| 307 | #76 | tendency | c119/tend | 1 | 是 | claude-haiku-5-5 | 531 | end | 438 | 10 | 527 | 0 | 11 |  |
| 308 | #76 | relate | c119/relate | 1 |  | claude-haiku-5-5 | 2811 | end | 501 | 189 | 535 | 0 | 41 |  |
| 309 | #76 | narrate | c119/text | 1 | 是 | claude-haiku-5-5 | 9722 | end | 1423 | 1358 | 0 | 0 | 524 |  |
| 310 | #76 | narrate | c120/text | 1 |  | claude-haiku-5-5 | 3707 | end | 747 | 469 | 0 | 0 | 210 |  |
| 311 | #77 | judge | c121/judge | 1 |  | claude-haiku-5-5 | 1598 | end | 489 | 189 | 570 | 0 | 233 |  |
| 312 | #77 | reward | c121/reward | 1 |  | claude-haiku-5-5 | 3643 | end | 2284 | 509 | 0 | 0 | 130 |  |
| 313 | #77 | narrate | c121/text | 1 |  | claude-haiku-5-5 | 6578 | end | 1021 | 924 | 0 | 0 | 439 |  |
| 314 | #77 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3754 | end | 1276 | 520 | 583 | 0 | 452 |  |
| 315 | #77 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 7875 | end | 1305 | 1387 | 583 | 0 | 279 |  |
| 316 | #78 | judge | c122/judge | 1 |  | claude-haiku-5-5 | 2056 | end | 470 | 148 | 570 | 0 | 204 |  |
| 317 | #78 | reward | c122/reward | 1 |  | claude-haiku-5-5 | 2955 | end | 2259 | 210 | 0 | 0 | 106 |  |
| 318 | #78 | relate | c122/relate | 1 |  | claude-haiku-5-5 | 3572 | end | 396 | 269 | 599 | 0 | 91 |  |
| 319 | #78 | narrate | c122/text | 1 |  | claude-haiku-5-5 | 6010 | end | 1157 | 923 | 0 | 0 | 456 |  |
| 320 | #78 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 5106 | end | 1224 | 457 | 583 | 0 | 414 |  |
| 321 | #79 | narrate | c123/text | 1 |  | claude-haiku-5-5 | 4896 | end | 789 | 721 | 0 | 0 | 257 |  |
| 322 | #79 | narrate | c124/text | 1 |  | claude-haiku-5-5 | 7143 | end | 2115 | 1107 | 0 | 0 | 236 |  |
| 323 | #79 | narrate | / | 1 |  | claude-haiku-5-5 | 9094 | end | 757 | 1404 | 0 | 0 | 342 |  |
| 324 | #79 | narrate | c125/text | 1 |  | claude-haiku-5-5 | 3866 | end | 899 | 544 | 0 | 0 | 189 |  |
| 325 | #79 | scene_gate | c126/gate | 1 | 是 | claude-haiku-5-5 | 1141 | end | 915 | 130 | 927 | 0 | 160 |  |
| 326 | #79 | narrate | c126/text | 1 | 是 | claude-haiku-5-5 | 6371 | end | 913 | 985 | 0 | 0 | 320 |  |
| 327 | #79 | reward | c127/reward | 1 |  | claude-haiku-5-5 | 2270 | end | 2372 | 164 | 0 | 0 | 15 |  |
| 328 | #79 | sex_record | c127/sex | 1 | 是 | claude-haiku-5-5 | 4559 | end | 672 | 554 | 638 | 0 | 93 |  |
| 329 | #79 | sink | c127/sink | 1 | 是 | claude-haiku-5-5 | 3749 | end | 618 | 400 | 601 | 0 | 119 |  |
| 330 | #79 | tendency | c127/tend | 1 | 是 | claude-haiku-5-5 | 1170 | end | 454 | 10 | 527 | 0 | 11 |  |
| 331 | #79 | relate | c127/relate | 1 |  | claude-haiku-5-5 | 584 | end | 504 | 28 | 535 | 0 | 41 |  |
| 332 | #79 | narrate | c127/text | 1 | 是 | claude-haiku-5-5 | 7445 | end | 1455 | 1097 | 0 | 0 | 388 |  |
| 333 | #79 | narrate | c128/text | 1 |  | claude-haiku-5-5 | 2913 | end | 747 | 260 | 0 | 0 | 237 |  |
| 334 | #80 | judge | c129/judge | 1 |  | claude-haiku-5-5 | 3740 | end | 477 | 338 | 570 | 0 | 160 |  |
| 335 | #80 | reward | c129/reward | 1 |  | claude-haiku-5-5 | 2871 | end | 2270 | 435 | 0 | 0 | 193 |  |
| 336 | #80 | narrate | c129/text | 1 |  | claude-haiku-5-5 | 4844 | end | 953 | 670 | 0 | 0 | 311 |  |
| 337 | #81 | narrate | c130/text | 1 |  | claude-haiku-5-5 | 6396 | end | 789 | 944 | 0 | 0 | 349 |  |
| 338 | #81 | narrate | / | 1 |  | claude-haiku-5-5 | 16220 | end | 1311 | 1264 | 0 | 0 | 179 |  |
| 339 | #81 | narrate | / | 1 |  | claude-haiku-5-5 | 12880 | end | 1127 | 1137 | 0 | 0 | 194 |  |
| 340 | #81 | narrate | / | 1 |  | claude-haiku-5-5 | 11038 | end | 1185 | 1328 | 0 | 0 | 196 |  |
| 341 | #81 | narrate | c131/text | 1 |  | claude-haiku-5-5 | 4079 | end | 3545 | 616 | 0 | 0 | 151 |  |
| 342 | #81 | narrate | / | 1 |  | claude-haiku-5-5 | 7016 | end | 757 | 988 | 0 | 0 | 391 |  |
| 343 | #81 | narrate | c132/text | 1 |  | claude-haiku-5-5 | 3932 | end | 899 | 566 | 0 | 0 | 211 |  |
| 344 | #81 | scene_gate | c133/gate | 1 | 是 | claude-haiku-5-5 | 2014 | end | 893 | 138 | 927 | 0 | 173 |  |
| 345 | #81 | narrate | c133/text | 1 | 是 | claude-haiku-5-5 | 5098 | end | 913 | 825 | 0 | 0 | 159 |  |
| 346 | #81 | reward | c134/reward | 1 |  | claude-haiku-5-5 | 2014 | end | 2378 | 153 | 0 | 0 | 15 |  |
| 347 | #81 | sex_record | c134/sex | 1 | 是 | claude-haiku-5-5 | 4473 | end | 676 | 461 | 638 | 0 | 91 |  |
| 348 | #81 | sink | c134/sink | 1 | 是 | claude-haiku-5-5 | 3425 | end | 621 | 449 | 601 | 0 | 89 |  |
| 349 | #81 | tendency | c134/tend | 1 | 是 | claude-haiku-5-5 | 863 | end | 454 | 10 | 527 | 0 | 11 |  |
| 350 | #81 | relate | c134/relate | 1 |  | claude-haiku-5-5 | 3275 | end | 513 | 147 | 535 | 0 | 41 |  |
| 351 | #81 | narrate | c134/text | 1 | 是 | claude-haiku-5-5 | 10260 | end | 1409 | 1666 | 0 | 0 | 392 |  |
| 352 | #81 | narrate | c135/text | 1 |  | claude-haiku-5-5 | 3458 | end | 747 | 332 | 0 | 0 | 281 |  |
| 353 | #82 | narrate | c136/text | 1 |  | claude-haiku-5-5 | 5425 | end | 789 | 743 | 0 | 0 | 357 |  |
| 354 | #82 | narrate | c137/text | 1 |  | claude-haiku-5-5 | 7322 | end | 1865 | 984 | 0 | 0 | 399 |  |
| 355 | #82 | narrate | / | 1 |  | claude-haiku-5-5 | 8564 | end | 689 | 1057 | 0 | 0 | 551 |  |
| 356 | #82 | narrate | c138/text | 1 |  | claude-haiku-5-5 | 4740 | end | 899 | 618 | 0 | 0 | 278 |  |
| 357 | #82 | scene_gate | c139/gate | 1 | 是 | claude-haiku-5-5 | 3782 | end | 817 | 355 | 927 | 0 | 142 |  |
| 358 | #82 | narrate | c139/text | 1 | 是 | claude-haiku-5-5 | 6927 | end | 911 | 957 | 0 | 0 | 297 |  |
| 359 | #82 | sex_record | c140/sex | 1 | 是 | claude-haiku-5-5 | 3928 | end | 600 | 372 | 638 | 0 | 104 |  |
| 360 | #82 | sink | c140/sink | 1 | 是 | claude-haiku-5-5 | 3397 | end | 597 | 304 | 601 | 0 | 92 |  |
| 361 | #82 | tendency | c140/tend | 1 | 是 | claude-haiku-5-5 | 1045 | end | 436 | 10 | 527 | 0 | 11 |  |
| 362 | #82 | relate | c140/relate | 1 |  | claude-haiku-5-5 | 1707 | end | 436 | 153 | 535 | 0 | 41 |  |
| 363 | #82 | narrate | c140/text | 1 | 是 | claude-haiku-5-5 | 10028 | end | 1345 | 1585 | 0 | 0 | 427 |  |
| 364 | #82 | narrate | c141/text | 1 |  | claude-haiku-5-5 | 3044 | end | 747 | 300 | 0 | 0 | 264 |  |
| 365 | #83 | judge | c142/judge | 1 |  | claude-haiku-5-5 | 1640 | end | 485 | 162 | 570 | 0 | 211 |  |
| 366 | #83 | reward | c142/reward | 1 |  | claude-haiku-5-5 | 2386 | end | 2296 | 231 | 0 | 0 | 15 |  |
| 367 | #83 | narrate | c142/text | 1 |  | claude-haiku-5-5 | 5376 | end | 949 | 758 | 0 | 0 | 237 |  |
| 368 | #84 | narrate | c143/text | 1 |  | claude-haiku-5-5 | 6229 | end | 789 | 830 | 0 | 0 | 326 |  |
| 369 | #84 | narrate | c144/text | 1 |  | claude-haiku-5-5 | 8026 | end | 2061 | 1053 | 0 | 0 | 513 |  |
| 370 | #84 | narrate | / | 1 |  | claude-haiku-5-5 | 8487 | end | 757 | 1369 | 0 | 0 | 335 |  |
| 371 | #84 | narrate | c145/text | 1 |  | claude-haiku-5-5 | 4475 | end | 847 | 630 | 0 | 0 | 167 |  |
| 372 | #84 | scene_gate | c146/gate | 1 | 是 | claude-haiku-5-5 | 1144 | end | 915 | 140 | 927 | 0 | 174 |  |
| 373 | #84 | narrate | c146/text | 1 | 是 | claude-haiku-5-5 | 6212 | end | 913 | 888 | 0 | 0 | 308 |  |
| 374 | #84 | reward | c147/reward | 1 |  | claude-haiku-5-5 | 1745 | end | 2366 | 156 | 0 | 0 | 15 |  |
| 375 | #84 | sex_record | c147/sex | 1 | 是 | claude-haiku-5-5 | 4337 | end | 646 | 500 | 638 | 0 | 95 |  |
| 376 | #84 | sink | c147/sink | 1 | 是 | claude-haiku-5-5 | 3894 | end | 591 | 414 | 601 | 0 | 102 |  |
| 377 | #84 | tendency | c147/tend | 1 | 是 | claude-haiku-5-5 | 1112 | end | 430 | 10 | 527 | 0 | 11 |  |
| 378 | #84 | relate | c147/relate | 1 |  | claude-haiku-5-5 | 2256 | end | 495 | 146 | 535 | 0 | 41 |  |
| 379 | #84 | narrate | c147/text | 1 | 是 | claude-haiku-5-5 | 9704 | end | 1407 | 1349 | 0 | 0 | 651 |  |
| 380 | #84 | narrate | c148/text | 1 |  | claude-haiku-5-5 | 2246 | end | 747 | 233 | 0 | 0 | 211 |  |
| 381 | #85 | narrate | c149/text | 1 |  | claude-haiku-5-5 | 5885 | end | 789 | 806 | 0 | 0 | 296 |  |
| 382 | #85 | narrate | / | 1 |  | claude-haiku-5-5 | 8703 | end | 1195 | 998 | 0 | 0 | 157 |  |
| 383 | #85 | narrate | c150/text | 1 |  | claude-haiku-5-5 | 8809 | end | 2459 | 1077 | 0 | 0 | 445 |  |
| 384 | #85 | narrate | / | 1 |  | claude-haiku-5-5 | 8330 | end | 689 | 1410 | 0 | 0 | 361 |  |
| 385 | #85 | narrate | c151/text | 1 |  | claude-haiku-5-5 | 3845 | end | 847 | 573 | 0 | 0 | 122 |  |
| 386 | #85 | scene_gate | c152/gate | 1 | 是 | claude-haiku-5-5 | 3500 | end | 839 | 299 | 927 | 0 | 137 |  |
| 387 | #85 | narrate | c152/text | 1 | 是 | claude-haiku-5-5 | 6727 | end | 943 | 1073 | 0 | 0 | 254 |  |
| 388 | #85 | sex_record | c153/sex | 1 | 是 | claude-haiku-5-5 | 3689 | end | 630 | 526 | 638 | 0 | 108 |  |
| 389 | #85 | sink | c153/sink | 1 | 是 | claude-haiku-5-5 | 3523 | end | 621 | 455 | 601 | 0 | 95 |  |
| 390 | #85 | tendency | c153/tend | 1 | 是 | claude-haiku-5-5 | 1020 | end | 454 | 10 | 527 | 0 | 11 |  |
| 391 | #85 | relate | c153/relate | 1 |  | claude-haiku-5-5 | 1970 | end | 454 | 125 | 535 | 0 | 41 |  |
| 392 | #85 | narrate | c153/text | 1 | 是 | claude-haiku-5-5 | 8807 | end | 1463 | 1235 | 0 | 0 | 561 |  |
| 393 | #85 | narrate | c154/text | 1 |  | claude-haiku-5-5 | 3148 | end | 747 | 413 | 0 | 0 | 166 |  |
| 394 | #86 | judge | c155/judge | 1 |  | claude-haiku-5-5 | 1510 | end | 487 | 159 | 570 | 0 | 213 |  |
| 395 | #86 | reward | c155/reward | 1 |  | claude-haiku-5-5 | 2453 | end | 2264 | 214 | 0 | 0 | 15 |  |
| 396 | #86 | narrate | c155/text | 1 |  | claude-haiku-5-5 | 3852 | end | 917 | 543 | 0 | 0 | 256 |  |
| 397 | #87 | judge | c156/judge | 1 |  | claude-haiku-5-5 | 2110 | end | 481 | 188 | 570 | 0 | 229 |  |
| 398 | #87 | reward | c156/reward | 1 |  | claude-haiku-5-5 | 3834 | end | 2312 | 578 | 0 | 0 | 260 |  |
| 399 | #87 | narrate | c156/text | 1 |  | claude-haiku-5-5 | 5754 | end | 965 | 795 | 0 | 0 | 177 |  |
| 400 | #89 | narrate | c157/text | 1 |  | claude-haiku-5-5 | 5727 | end | 789 | 741 | 0 | 0 | 236 |  |
| 401 | #89 | narrate | / | 1 |  | claude-haiku-5-5 | 15834 | end | 1369 | 1401 | 0 | 0 | 201 |  |
| 402 | #89 | narrate | / | 1 |  | claude-haiku-5-5 | 10939 | end | 1327 | 1269 | 0 | 0 | 184 |  |
| 403 | #89 | narrate | c158/text | 1 |  | claude-haiku-5-5 | 6227 | end | 3661 | 746 | 0 | 0 | 267 |  |
| 404 | #89 | narrate | / | 1 |  | claude-haiku-5-5 | 6878 | end | 757 | 1171 | 0 | 0 | 283 |  |
| 405 | #89 | narrate | c159/text | 1 |  | claude-haiku-5-5 | 4928 | end | 899 | 725 | 0 | 0 | 243 |  |
| 406 | #89 | scene_gate | c160/gate | 1 | 是 | claude-haiku-5-5 | 1604 | end | 901 | 136 | 927 | 0 | 166 |  |
| 407 | #89 | narrate | c160/text | 1 | 是 | claude-haiku-5-5 | 6025 | end | 913 | 753 | 0 | 0 | 292 |  |
| 408 | #89 | sex_record | c161/sex | 1 | 是 | claude-haiku-5-5 | 3947 | end | 660 | 476 | 638 | 0 | 94 |  |
| 409 | #89 | sink | c161/sink | 1 | 是 | claude-haiku-5-5 | 3087 | end | 606 | 357 | 601 | 0 | 108 |  |
| 410 | #89 | tendency | c161/tend | 1 | 是 | claude-haiku-5-5 | 735 | end | 442 | 10 | 527 | 0 | 11 |  |
| 411 | #89 | relate | c161/relate | 1 |  | claude-haiku-5-5 | 2658 | end | 445 | 126 | 535 | 0 | 41 |  |
| 412 | #89 | sex_record | c161/sex | 2 | 是 | claude-haiku-5-5 | 2747 | end | 705 | 335 | 638 | 0 | 94 |  |
| 413 | #89 | narrate | c161/text | 1 | 是 | claude-haiku-5-5 | 10371 | end | 1405 | 1619 | 0 | 0 | 422 |  |
| 414 | #89 | narrate | c162/text | 1 |  | claude-haiku-5-5 | 2155 | end | 747 | 214 | 0 | 0 | 199 |  |
| 415 | #90 | judge | c163/judge | 1 |  | claude-haiku-5-5 | 3309 | end | 477 | 457 | 570 | 0 | 182 |  |
| 416 | #90 | reward | c163/reward | 1 |  | claude-haiku-5-5 | 3551 | end | 2280 | 523 | 0 | 0 | 239 |  |
| 417 | #90 | narrate | c163/text | 1 |  | claude-haiku-5-5 | 5434 | end | 963 | 738 | 0 | 0 | 162 |  |
| 418 | #92 | judge | c164/judge | 1 |  | claude-haiku-5-5 | 2261 | end | 493 | 175 | 570 | 0 | 229 |  |
| 419 | #92 | reward | c164/reward | 1 |  | claude-haiku-5-5 | 2141 | end | 2330 | 271 | 0 | 0 | 212 |  |
| 420 | #92 | narrate | c164/text | 1 |  | claude-haiku-5-5 | 7191 | end | 1001 | 992 | 0 | 0 | 442 |  |
| 421 | #93 | judge | c165/judge | 1 |  | claude-haiku-5-5 | 1535 | end | 501 | 181 | 570 | 0 | 222 |  |
| 422 | #93 | reward | c165/reward | 1 |  | claude-haiku-5-5 | 3368 | end | 2271 | 274 | 0 | 0 | 15 |  |
| 423 | #93 | relate | c165/relate | 1 |  | claude-haiku-5-5 | 3452 | end | 448 | 353 | 599 | 0 | 99 |  |
| 424 | #93 | narrate | c165/text | 1 |  | claude-haiku-5-5 | 5155 | end | 1219 | 776 | 0 | 0 | 251 |  |
| 425 | #93 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 5415 | end | 1131 | 893 | 583 | 0 | 440 |  |
| 426 | #93 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 5906 | end | 1160 | 917 | 583 | 0 | 307 |  |
| 427 | #94 | judge | c166/judge | 1 |  | claude-haiku-5-5 | 1873 | end | 514 | 163 | 570 | 0 | 209 |  |
| 428 | #94 | relate | c166/relate | 1 |  | claude-haiku-5-5 | 911 | end | 446 | 85 | 599 | 0 | 106 |  |
| 429 | #94 | reward | c166/reward | 1 |  | claude-haiku-5-5 | 4997 | end | 2257 | 894 | 0 | 0 | 351 |  |
| 430 | #94 | relate | c166/relate | 2 |  | claude-haiku-5-5 | 3286 | end | 499 | 341 | 599 | 0 | 95 |  |
| 431 | #94 | narrate | c166/text | 1 |  | claude-haiku-5-5 | 4429 | end | 1185 | 583 | 0 | 0 | 307 |  |
| 432 | #95 | judge | c167/judge | 1 |  | claude-haiku-5-5 | 1816 | end | 479 | 131 | 570 | 0 | 192 |  |
| 433 | #95 | reward | c167/reward | 1 |  | claude-haiku-5-5 | 3701 | end | 2212 | 679 | 0 | 0 | 364 |  |
| 434 | #95 | narrate | c167/text | 1 |  | claude-haiku-5-5 | 7079 | end | 883 | 1014 | 0 | 0 | 417 |  |
| 435 | #96 | narrate | c168/text | 1 |  | claude-haiku-5-5 | 4554 | end | 789 | 644 | 0 | 0 | 237 |  |
| 436 | #96 | narrate | c169/text | 1 |  | claude-haiku-5-5 | 8711 | end | 2179 | 1078 | 0 | 0 | 445 |  |
| 437 | #96 | narrate | / | 1 |  | claude-haiku-5-5 | 6843 | end | 757 | 1104 | 0 | 0 | 307 |  |
| 438 | #96 | narrate | c170/text | 1 |  | claude-haiku-5-5 | 2400 | end | 899 | 230 | 0 | 0 | 193 |  |
| 439 | #96 | scene_gate | c171/gate | 1 | 是 | claude-haiku-5-5 | 1387 | end | 883 | 113 | 927 | 0 | 132 |  |
| 440 | #96 | narrate | c171/text | 1 | 是 | claude-haiku-5-5 | 5774 | end | 905 | 782 | 0 | 0 | 363 |  |
| 441 | #96 | narrate | c172/text | 1 |  | claude-haiku-5-5 | 2677 | end | 747 | 279 | 0 | 0 | 257 |  |
| 442 | #97 | judge | c173/judge | 1 |  | claude-haiku-5-5 | 1839 | end | 497 | 190 | 570 | 0 | 235 |  |
| 443 | #97 | reward | c173/reward | 1 |  | claude-haiku-5-5 | 2921 | end | 2300 | 349 | 0 | 0 | 149 |  |
| 444 | #97 | narrate | c173/text | 1 |  | claude-haiku-5-5 | 6651 | end | 977 | 962 | 0 | 0 | 531 |  |
| 445 | #97 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7108 | end | 1158 | 1121 | 583 | 0 | 348 |  |
| 446 | #98 | judge | c174/judge | 1 |  | claude-haiku-5-5 | 1772 | end | 481 | 190 | 570 | 0 | 231 |  |
| 447 | #98 | reward | c174/reward | 1 |  | claude-haiku-5-5 | 3408 | end | 2350 | 566 | 0 | 0 | 220 |  |
| 448 | #98 | narrate | c174/text | 1 |  | claude-haiku-5-5 | 8362 | end | 1119 | 1378 | 0 | 0 | 456 |  |
| 449 | #99 | judge | c175/judge | 1 |  | claude-haiku-5-5 | 3443 | end | 489 | 355 | 570 | 0 | 177 |  |
| 450 | #99 | reward | c175/reward | 1 |  | claude-haiku-5-5 | 3587 | end | 2332 | 472 | 0 | 0 | 91 |  |
| 451 | #99 | narrate | c175/text | 1 |  | claude-haiku-5-5 | 6191 | end | 985 | 967 | 0 | 0 | 331 |  |
| 452 | #100 | judge | c176/judge | 1 |  | claude-haiku-5-5 | 1581 | end | 483 | 185 | 570 | 0 | 230 |  |
| 453 | #100 | reward | c176/reward | 1 |  | claude-haiku-5-5 | 3146 | end | 2306 | 435 | 0 | 0 | 218 |  |
| 454 | #100 | narrate | c176/text | 1 |  | claude-haiku-5-5 | 6240 | end | 985 | 960 | 0 | 0 | 391 |  |
| 455 | #101 | narrate | c177/text | 1 |  | claude-haiku-5-5 | 4749 | end | 789 | 622 | 0 | 0 | 244 |  |
| 456 | #101 | narrate | / | 1 |  | claude-haiku-5-5 | 22812 | end | 1273 | 1071 | 0 | 0 | 174 |  |
| 457 | #101 | narrate | / | 1 |  | claude-haiku-5-5 | 20012 | end | 921 | 767 | 0 | 0 | 129 |  |
| 458 | #101 | narrate | / | 1 |  | claude-haiku-5-5 | 17306 | end | 1227 | 1025 | 0 | 0 | 117 |  |
| 459 | #101 | narrate | / | 1 |  | claude-haiku-5-5 | 5835 | end | 981 | 1045 | 0 | 0 | 180 |  |
| 460 | #101 | narrate | / | 1 |  | claude-haiku-5-5 | 7631 | end | 1177 | 1259 | 0 | 0 | 198 |  |
| 461 | #101 | narrate | / | 1 |  | claude-haiku-5-5 | 5880 | end | 987 | 878 | 0 | 0 | 188 |  |
| 462 | #101 | narrate | c178/text | 1 |  | claude-haiku-5-5 | 5705 | end | 3525 | 847 | 0 | 0 | 275 |  |
| 463 | #101 | narrate | / | 1 |  | claude-haiku-5-5 | 6326 | end | 757 | 805 | 0 | 0 | 404 |  |
| 464 | #101 | narrate | c179/text | 1 |  | claude-haiku-5-5 | 4205 | end | 899 | 592 | 0 | 0 | 205 |  |
| 465 | #101 | scene_gate | c180/gate | 1 | 是 | claude-haiku-5-5 | 1836 | end | 896 | 121 | 927 | 0 | 159 |  |
| 466 | #101 | narrate | c180/text | 1 | 是 | claude-haiku-5-5 | 7360 | end | 905 | 1025 | 0 | 0 | 409 |  |
| 467 | #101 | reward | c181/reward | 1 |  | claude-haiku-5-5 | 2388 | end | 2370 | 85 | 0 | 0 | 15 |  |
| 468 | #101 | sex_record | c181/sex | 1 | 是 | claude-haiku-5-5 | 4088 | end | 660 | 473 | 638 | 0 | 93 |  |
| 469 | #101 | sink | c181/sink | 1 | 是 | claude-haiku-5-5 | 3342 | end | 611 | 418 | 601 | 0 | 77 |  |
| 470 | #101 | tendency | c181/tend | 1 | 是 | claude-haiku-5-5 | 958 | end | 448 | 10 | 527 | 0 | 11 |  |
| 471 | #101 | relate | c181/relate | 1 |  | claude-haiku-5-5 | 1949 | end | 501 | 146 | 535 | 0 | 41 |  |
| 472 | #101 | narrate | c181/text | 1 | 是 | claude-haiku-5-5 | 6960 | end | 1375 | 1007 | 0 | 0 | 395 |  |
| 473 | #101 | narrate | c182/text | 1 |  | claude-haiku-5-5 | 2178 | end | 747 | 186 | 0 | 0 | 179 |  |
| 474 | #102 | judge | c183/judge | 1 |  | claude-haiku-5-5 | 2220 | end | 471 | 170 | 570 | 0 | 211 |  |
| 475 | #102 | reward | c183/reward | 1 |  | claude-haiku-5-5 | 2663 | end | 2298 | 310 | 0 | 0 | 146 |  |
| 476 | #102 | narrate | c183/text | 1 |  | claude-haiku-5-5 | 4104 | end | 951 | 617 | 0 | 0 | 283 |  |
| 477 | #103 | narrate | c184/text | 1 |  | claude-haiku-5-5 | 6022 | end | 789 | 786 | 0 | 0 | 383 |  |
| 478 | #103 | narrate | / | 1 |  | claude-haiku-5-5 | 20055 | end | 1165 | 1173 | 0 | 0 | 194 |  |
| 479 | #103 | narrate | / | 1 |  | claude-haiku-5-5 | 19350 | end | 1209 | 1521 | 0 | 0 | 236 |  |
| 480 | #103 | narrate | / | 1 |  | claude-haiku-5-5 | 12588 | end | 1059 | 1009 | 0 | 0 | 178 |  |
| 481 | #103 | narrate | c185/text | 1 |  | claude-haiku-5-5 | 5621 | end | 3607 | 794 | 0 | 0 | 345 |  |
| 482 | #103 | narrate | / | 1 |  | claude-haiku-5-5 | 6141 | end | 689 | 943 | 0 | 0 | 364 |  |
| 483 | #103 | narrate | c186/text | 1 |  | claude-haiku-5-5 | 4388 | end | 899 | 554 | 0 | 0 | 262 |  |
| 484 | #103 | scene_gate | c187/gate | 1 | 是 | claude-haiku-5-5 | 3983 | end | 829 | 369 | 927 | 0 | 145 |  |
| 485 | #103 | narrate | c187/text | 1 | 是 | claude-haiku-5-5 | 6472 | end | 911 | 982 | 0 | 0 | 327 |  |
| 486 | #103 | sex_record | c188/sex | 1 | 是 | claude-haiku-5-5 | 2789 | end | 608 | 290 | 638 | 0 | 92 |  |
| 487 | #103 | sink | c188/sink | 1 | 是 | claude-haiku-5-5 | 3844 | end | 604 | 506 | 601 | 0 | 96 |  |
| 488 | #103 | tendency | c188/tend | 1 | 是 | claude-haiku-5-5 | 677 | end | 442 | 10 | 527 | 0 | 11 |  |
| 489 | #103 | relate | c188/relate | 1 |  | claude-haiku-5-5 | 2172 | end | 439 | 121 | 535 | 0 | 41 |  |
| 490 | #103 | narrate | c188/text | 1 | 是 | claude-haiku-5-5 | 4268 | end | 1335 | 458 | 0 | 0 | 397 |  |
| 491 | #103 | narrate | c189/text | 1 |  | claude-haiku-5-5 | 1790 | end | 747 | 206 | 0 | 0 | 189 |  |
| 492 | #104 | judge | c190/judge | 1 |  | claude-haiku-5-5 | 1986 | end | 487 | 144 | 570 | 0 | 198 |  |
| 493 | #104 | reward | c190/reward | 1 |  | claude-haiku-5-5 | 2813 | end | 2264 | 278 | 0 | 0 | 15 |  |
| 494 | #104 | narrate | c190/text | 1 |  | claude-haiku-5-5 | 5309 | end | 911 | 770 | 0 | 0 | 188 |  |
| 495 | #105 | judge | c191/judge | 1 |  | claude-haiku-5-5 | 1536 | end | 475 | 163 | 570 | 0 | 208 |  |
| 496 | #105 | reward | c191/reward | 1 |  | claude-haiku-5-5 | 3790 | end | 2252 | 371 | 0 | 0 | 15 |  |
| 497 | #105 | narrate | c191/text | 1 |  | claude-haiku-5-5 | 5080 | end | 905 | 743 | 0 | 0 | 333 |  |
| 498 | #106 | judge | c192/judge | 1 |  | claude-haiku-5-5 | 1931 | end | 523 | 192 | 570 | 0 | 234 |  |
| 499 | #106 | reward | c192/reward | 1 |  | claude-haiku-5-5 | 3413 | end | 2357 | 224 | 0 | 0 | 133 |  |
| 500 | #106 | relate | c192/relate | 1 |  | claude-haiku-5-5 | 3112 | end | 504 | 259 | 599 | 0 | 80 |  |
| 501 | #106 | narrate | c192/text | 1 |  | claude-haiku-5-5 | 7083 | end | 1267 | 1014 | 0 | 0 | 491 |  |
| 502 | #106 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7147 | end | 1145 | 1344 | 583 | 0 | 376 |  |
| 503 | #107 | judge | c193/judge | 1 |  | claude-haiku-5-5 | 2671 | end | 483 | 223 | 570 | 0 | 264 |  |
| 504 | #107 | reward | c193/reward | 1 |  | claude-haiku-5-5 | 3168 | end | 2332 | 463 | 0 | 0 | 195 |  |
| 505 | #107 | narrate | c193/text | 1 |  | claude-haiku-5-5 | 9999 | end | 1073 | 1425 | 0 | 0 | 570 |  |
| 506 | #107 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8104 | end | 1140 | 1374 | 583 | 0 | 383 |  |
| 507 | #108 | judge | c194/judge | 1 |  | claude-haiku-5-5 | 1073 | end | 510 | 142 | 570 | 0 | 199 |  |
| 508 | #108 | reward | c194/reward | 1 |  | claude-haiku-5-5 | 3709 | end | 2213 | 639 | 0 | 0 | 271 |  |
| 509 | #108 | relate | c194/relate | 1 |  | claude-haiku-5-5 | 3237 | end | 400 | 279 | 599 | 0 | 94 |  |
| 510 | #108 | narrate | c194/text | 1 |  | claude-haiku-5-5 | 5376 | end | 1179 | 896 | 0 | 0 | 270 |  |
| 511 | #108 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 5644 | end | 1107 | 1059 | 583 | 0 | 297 |  |
| 512 | #109 | narrate | c195/text | 1 |  | claude-haiku-5-5 | 5448 | end | 789 | 729 | 0 | 0 | 272 |  |
| 513 | #109 | narrate | / | 1 |  | claude-haiku-5-5 | 18622 | end | 1303 | 1143 | 0 | 0 | 166 |  |
| 514 | #109 | narrate | / | 1 |  | claude-haiku-5-5 | 14347 | end | 1477 | 1162 | 0 | 0 | 164 |  |
| 515 | #109 | narrate | / | 1 |  | claude-haiku-5-5 | 11074 | end | 1227 | 1099 | 0 | 0 | 192 |  |
| 516 | #109 | narrate | c196/text | 1 |  | claude-haiku-5-5 | 4851 | end | 3709 | 701 | 0 | 0 | 160 |  |
| 517 | #109 | narrate | / | 1 |  | claude-haiku-5-5 | 5076 | end | 757 | 725 | 0 | 0 | 316 |  |
| 518 | #109 | narrate | c197/text | 1 |  | claude-haiku-5-5 | 4474 | end | 899 | 621 | 0 | 0 | 186 |  |
| 519 | #109 | scene_gate | c198/gate | 1 | 是 | claude-haiku-5-5 | 895 | end | 883 | 128 | 927 | 0 | 171 |  |
| 520 | #109 | narrate | c198/text | 1 | 是 | claude-haiku-5-5 | 6767 | end | 905 | 820 | 0 | 0 | 399 |  |
| 521 | #109 | reward | c199/reward | 1 |  | claude-haiku-5-5 | 3701 | end | 2366 | 171 | 0 | 0 | 15 |  |
| 522 | #109 | sex_record | c199/sex | 1 | 是 | claude-haiku-5-5 | 3561 | end | 646 | 484 | 638 | 0 | 87 |  |
| 523 | #109 | sink | c199/sink | 1 | 是 | claude-haiku-5-5 | 3971 | end | 597 | 437 | 601 | 0 | 85 |  |
| 524 | #109 | tendency | c199/tend | 1 | 是 | claude-haiku-5-5 | 995 | end | 436 | 10 | 527 | 0 | 11 |  |
| 525 | #109 | relate | c199/relate | 1 |  | claude-haiku-5-5 | 2741 | end | 495 | 154 | 535 | 0 | 41 |  |
| 526 | #109 | sex_record | c199/sex | 2 | 是 | claude-haiku-5-5 | 3379 | end | 691 | 426 | 638 | 0 | 94 |  |
| 527 | #109 | narrate | c199/text | 1 | 是 | claude-haiku-5-5 | 9807 | end | 1355 | 1491 | 0 | 0 | 526 |  |
| 528 | #109 | narrate | c200/text | 1 |  | claude-haiku-5-5 | 2244 | end | 747 | 230 | 0 | 0 | 207 |  |
| 529 | #110 | narrate | c201/text | 1 |  | claude-haiku-5-5 | 4634 | end | 789 | 596 | 0 | 0 | 194 |  |
| 530 | #110 | narrate | / | 1 |  | claude-haiku-5-5 | 19345 | end | 1349 | 968 | 0 | 0 | 220 |  |
| 531 | #110 | narrate | / | 1 |  | claude-haiku-5-5 | 17703 | end | 1061 | 1110 | 0 | 0 | 138 |  |
| 532 | #110 | narrate | / | 1 |  | claude-haiku-5-5 | 16548 | end | 1093 | 1454 | 0 | 0 | 173 |  |
| 533 | #110 | narrate | / | 1 |  | claude-haiku-5-5 | 6680 | end | 999 | 1093 | 0 | 0 | 172 |  |
| 534 | #110 | narrate | c202/text | 1 |  | claude-haiku-5-5 | 6599 | end | 3609 | 947 | 0 | 0 | 428 |  |
| 535 | #110 | narrate | / | 1 |  | claude-haiku-5-5 | 9522 | end | 757 | 1555 | 0 | 0 | 447 |  |
| 536 | #110 | memory_merge | / | 1 |  | claude-haiku-5-5 | 7960 | end | 4450 | 1602 | 592 | 0 | 433 |  |
| 537 | #110 | narrate | c203/text | 1 |  | claude-haiku-5-5 | 4295 | end | 899 | 622 | 0 | 0 | 225 |  |
| 538 | #110 | scene_gate | c204/gate | 1 | 是 | claude-haiku-5-5 | 1153 | end | 908 | 131 | 927 | 0 | 168 |  |
| 539 | #110 | narrate | c204/text | 1 | 是 | claude-haiku-5-5 | 6545 | end | 913 | 957 | 0 | 0 | 318 |  |
| 540 | #110 | reward | c205/reward | 1 |  | claude-haiku-5-5 | 2283 | end | 2372 | 110 | 0 | 0 | 15 |  |
| 541 | #110 | sex_record | c205/sex | 1 | 是 | claude-haiku-5-5 | 3197 | end | 656 | 442 | 638 | 0 | 99 |  |
| 542 | #110 | sink | c205/sink | 1 | 是 | claude-haiku-5-5 | 3161 | end | 606 | 332 | 601 | 0 | 89 |  |
| 543 | #110 | tendency | c205/tend | 1 | 是 | claude-haiku-5-5 | 836 | end | 442 | 10 | 527 | 0 | 11 |  |
| 544 | #110 | relate | c205/relate | 1 |  | claude-haiku-5-5 | 2263 | end | 504 | 142 | 535 | 0 | 41 |  |
| 545 | #110 | narrate | c205/text | 1 | 是 | claude-haiku-5-5 | 7778 | end | 1395 | 1050 | 0 | 0 | 494 |  |
| 546 | #110 | narrate | c206/text | 1 |  | claude-haiku-5-5 | 3010 | end | 747 | 255 | 0 | 0 | 222 |  |
| 547 | #111 | narrate | c207/text | 1 |  | claude-haiku-5-5 | 4107 | end | 789 | 626 | 0 | 0 | 127 |  |
| 548 | #111 | narrate | c208/text | 1 |  | claude-haiku-5-5 | 8987 | end | 2247 | 1111 | 0 | 0 | 437 |  |
| 549 | #111 | narrate | / | 1 |  | claude-haiku-5-5 | 6175 | end | 757 | 790 | 0 | 0 | 328 |  |
| 550 | #111 | narrate | c209/text | 1 |  | claude-haiku-5-5 | 3865 | end | 899 | 555 | 0 | 0 | 238 |  |
| 551 | #111 | scene_gate | c210/gate | 1 | 是 | claude-haiku-5-5 | 1179 | end | 902 | 122 | 927 | 0 | 157 |  |
| 552 | #111 | narrate | c210/text | 1 | 是 | claude-haiku-5-5 | 6929 | end | 913 | 1073 | 0 | 0 | 352 |  |
| 553 | #111 | sex_record | c211/sex | 1 | 是 | claude-haiku-5-5 | 3127 | end | 654 | 365 | 638 | 0 | 97 |  |
| 554 | #111 | sink | c211/sink | 1 | 是 | claude-haiku-5-5 | 3275 | end | 601 | 418 | 601 | 0 | 110 |  |
| 555 | #111 | tendency | c211/tend | 1 | 是 | claude-haiku-5-5 | 691 | end | 438 | 10 | 527 | 0 | 11 |  |
| 556 | #111 | relate | c211/relate | 1 |  | claude-haiku-5-5 | 2167 | end | 442 | 151 | 535 | 0 | 41 |  |
| 557 | #111 | narrate | c211/text | 1 | 是 | claude-haiku-5-5 | 6587 | end | 1345 | 934 | 0 | 0 | 422 |  |
| 558 | #111 | narrate | c212/text | 1 |  | claude-haiku-5-5 | 2365 | end | 747 | 250 | 0 | 0 | 217 |  |
| 559 | #112 | judge | c213/judge | 1 |  | claude-haiku-5-5 | 2561 | end | 485 | 321 | 570 | 0 | 205 |  |
| 560 | #112 | reward | c213/reward | 1 |  | claude-haiku-5-5 | 3917 | end | 2356 | 424 | 0 | 0 | 141 |  |
| 561 | #112 | narrate | c213/text | 1 |  | claude-haiku-5-5 | 6887 | end | 1009 | 1108 | 0 | 0 | 284 |  |
| 562 | #113 | narrate | c214/text | 1 |  | claude-haiku-5-5 | 4872 | end | 789 | 677 | 0 | 0 | 244 |  |
| 563 | #113 | narrate | c215/text | 1 |  | claude-haiku-5-5 | 5774 | end | 1823 | 677 | 0 | 0 | 207 |  |
| 564 | #113 | narrate | / | 1 |  | claude-haiku-5-5 | 8487 | end | 757 | 1255 | 0 | 0 | 333 |  |
| 565 | #113 | narrate | c216/text | 1 |  | claude-haiku-5-5 | 5283 | end | 899 | 702 | 0 | 0 | 313 |  |
| 566 | #113 | scene_gate | c217/gate | 1 | 是 | claude-haiku-5-5 | 1148 | end | 899 | 119 | 927 | 0 | 158 |  |
| 567 | #113 | narrate | c217/text | 1 | 是 | claude-haiku-5-5 | 7217 | end | 913 | 1091 | 0 | 0 | 379 |  |
| 568 | #113 | reward | c218/reward | 1 |  | claude-haiku-5-5 | 2424 | end | 2368 | 101 | 0 | 0 | 15 |  |
| 569 | #113 | sex_record | c218/sex | 1 | 是 | claude-haiku-5-5 | 3727 | end | 654 | 524 | 638 | 0 | 93 |  |
| 570 | #113 | sink | c218/sink | 1 | 是 | claude-haiku-5-5 | 3529 | end | 604 | 429 | 601 | 0 | 101 |  |
| 571 | #113 | tendency | c218/tend | 1 | 是 | claude-haiku-5-5 | 1091 | end | 442 | 10 | 527 | 0 | 11 |  |
| 572 | #113 | relate | c218/relate | 1 |  | claude-haiku-5-5 | 3211 | end | 498 | 212 | 535 | 0 | 41 |  |
| 573 | #113 | sex_record | c218/sex | 2 | 是 | claude-haiku-5-5 | 3699 | end | 692 | 474 | 638 | 0 | 97 |  |
| 574 | #113 | narrate | c218/text | 1 | 是 | claude-haiku-5-5 | 7887 | end | 1323 | 1062 | 0 | 0 | 463 |  |
| 575 | #113 | narrate | c219/text | 1 |  | claude-haiku-5-5 | 2837 | end | 747 | 312 | 0 | 0 | 277 |  |
| 576 | #114 | judge | c220/judge | 1 |  | claude-haiku-5-5 | 2620 | end | 483 | 329 | 570 | 0 | 190 |  |
| 577 | #114 | reward | c220/reward | 1 |  | claude-haiku-5-5 | 3176 | end | 2302 | 426 | 0 | 0 | 196 |  |
| 578 | #114 | narrate | c220/text | 1 |  | claude-haiku-5-5 | 8277 | end | 1001 | 1002 | 0 | 0 | 457 |  |
| 579 | #115 | judge | c221/judge | 1 |  | claude-haiku-5-5 | 2325 | end | 495 | 206 | 570 | 0 | 243 |  |
| 580 | #115 | reward | c221/reward | 1 |  | claude-haiku-5-5 | 2505 | end | 2344 | 305 | 0 | 0 | 112 |  |
| 581 | #115 | narrate | c221/text | 1 |  | claude-haiku-5-5 | 6658 | end | 1031 | 1003 | 0 | 0 | 467 |  |
| 582 | #115 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 5209 | end | 1143 | 560 | 583 | 0 | 478 |  |
| 583 | #115 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 6787 | end | 1172 | 1154 | 583 | 0 | 303 |  |
| 584 | #116 | judge | c222/judge | 1 |  | claude-haiku-5-5 | 2088 | end | 483 | 178 | 570 | 0 | 229 |  |
| 585 | #116 | reward | c222/reward | 1 |  | claude-haiku-5-5 | 3627 | end | 2294 | 431 | 0 | 0 | 15 |  |
| 586 | #116 | narrate | c222/text | 1 |  | claude-haiku-5-5 | 6520 | end | 971 | 963 | 0 | 0 | 340 |  |
| 587 | #116 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3023 | end | 1112 | 342 | 583 | 0 | 323 |  |
| 588 | #116 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 3176 | end | 1141 | 342 | 583 | 0 | 329 |  |
| 589 | #117 | judge | c223/judge | 1 |  | claude-haiku-5-5 | 1914 | end | 496 | 229 | 570 | 0 | 258 |  |
| 590 | #117 | reward | c223/reward | 1 |  | claude-haiku-5-5 | 3226 | end | 2360 | 300 | 0 | 0 | 104 |  |
| 591 | #117 | relate | c223/relate | 1 |  | claude-haiku-5-5 | 3513 | end | 508 | 352 | 599 | 0 | 89 |  |
| 592 | #117 | narrate | c223/text | 1 |  | claude-haiku-5-5 | 8334 | end | 1349 | 1308 | 0 | 0 | 470 |  |
| 593 | #117 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3037 | end | 1102 | 396 | 583 | 0 | 377 |  |
| 594 | #119 | narrate | c224/text | 1 |  | claude-haiku-5-5 | 5652 | end | 835 | 803 | 0 | 0 | 385 |  |
| 595 | #119 | narrate | c225/text | 1 |  | claude-haiku-5-5 | 7515 | end | 1607 | 810 | 0 | 0 | 265 |  |
| 596 | #119 | narrate | / | 1 |  | claude-haiku-5-5 | 6399 | end | 757 | 842 | 0 | 0 | 319 |  |
| 597 | #119 | narrate | c226/text | 1 |  | claude-haiku-5-5 | 2172 | end | 847 | 226 | 0 | 0 | 196 |  |
| 598 | #119 | scene_gate | c227/gate | 1 | 是 | claude-haiku-5-5 | 1649 | end | 905 | 121 | 927 | 0 | 155 |  |
| 599 | #119 | narrate | c227/text | 1 | 是 | claude-haiku-5-5 | 5837 | end | 913 | 852 | 0 | 0 | 245 |  |
| 600 | #119 | sex_record | c228/sex | 1 | 是 | claude-haiku-5-5 | 3615 | end | 658 | 485 | 638 | 0 | 101 |  |
| 601 | #119 | sink | c228/sink | 1 | 是 | claude-haiku-5-5 | 3781 | end | 601 | 470 | 601 | 0 | 94 |  |
| 602 | #119 | tendency | c228/tend | 1 | 是 | claude-haiku-5-5 | 601 | end | 438 | 10 | 527 | 0 | 11 |  |
| 603 | #119 | relate | c228/relate | 1 |  | claude-haiku-5-5 | 1932 | end | 442 | 138 | 535 | 0 | 42 |  |
| 604 | #119 | narrate | c228/text | 1 | 是 | claude-haiku-5-5 | 11421 | end | 1409 | 1691 | 0 | 0 | 466 |  |
| 605 | #119 | narrate | c229/text | 1 |  | claude-haiku-5-5 | 3314 | end | 747 | 354 | 0 | 0 | 312 |  |
| 606 | #120 | judge | c230/judge | 1 |  | claude-haiku-5-5 | 2723 | end | 494 | 239 | 570 | 0 | 146 |  |
| 607 | #120 | reward | c230/reward | 1 |  | claude-haiku-5-5 | 1992 | end | 2256 | 155 | 0 | 0 | 15 |  |
| 608 | #120 | narrate | c230/text | 1 |  | claude-haiku-5-5 | 6356 | end | 909 | 942 | 0 | 0 | 293 |  |
| 609 | #121 | judge | c231/judge | 1 |  | claude-haiku-5-5 | 3968 | end | 521 | 549 | 570 | 0 | 223 |  |
| 610 | #121 | relate | c231/relate | 1 |  | claude-haiku-5-5 | 4050 | end | 516 | 424 | 599 | 0 | 97 |  |
| 611 | #121 | reward | c231/reward | 1 |  | claude-haiku-5-5 | 3158 | end | 2370 | 441 | 0 | 0 | 140 |  |
| 612 | #121 | narrate | c231/text | 1 |  | claude-haiku-5-5 | 8504 | end | 1271 | 1322 | 0 | 0 | 579 |  |
| 613 | #122 | narrate | c232/text | 1 |  | claude-haiku-5-5 | 4232 | end | 835 | 623 | 0 | 0 | 196 |  |
| 614 | #122 | narrate | c233/text | 1 |  | claude-haiku-5-5 | 7900 | end | 2303 | 894 | 0 | 0 | 371 |  |
| 615 | #122 | narrate | / | 1 |  | claude-haiku-5-5 | 7168 | end | 757 | 1085 | 0 | 0 | 295 |  |
| 616 | #122 | narrate | c234/text | 1 |  | claude-haiku-5-5 | 4838 | end | 899 | 664 | 0 | 0 | 254 |  |
| 617 | #122 | scene_gate | c235/gate | 1 | 是 | claude-haiku-5-5 | 1776 | end | 918 | 118 | 927 | 0 | 152 |  |
| 618 | #122 | narrate | c235/text | 1 | 是 | claude-haiku-5-5 | 6496 | end | 945 | 894 | 0 | 0 | 355 |  |
| 619 | #122 | sex_record | c236/sex | 1 | 是 | claude-haiku-5-5 | 4227 | end | 670 | 570 | 638 | 0 | 97 |  |
| 620 | #122 | sink | c236/sink | 1 | 是 | claude-haiku-5-5 | 3870 | end | 616 | 319 | 601 | 0 | 83 |  |
| 621 | #122 | tendency | c236/tend | 1 | 是 | claude-haiku-5-5 | 929 | end | 450 | 10 | 527 | 0 | 11 |  |
| 622 | #122 | relate | c236/relate | 1 |  | claude-haiku-5-5 | 1743 | end | 451 | 113 | 535 | 0 | 42 |  |
| 623 | #122 | sex_record | c236/sex | 2 | 是 | claude-haiku-5-5 | 3496 | end | 715 | 501 | 638 | 0 | 99 |  |
| 624 | #122 | narrate | c236/text | 1 | 是 | claude-haiku-5-5 | 7042 | end | 1435 | 992 | 0 | 0 | 424 |  |
| 625 | #122 | narrate | c237/text | 1 |  | claude-haiku-5-5 | 2471 | end | 747 | 382 | 0 | 0 | 114 |  |
| 626 | #123 | judge | c238/judge | 1 |  | claude-haiku-5-5 | 3733 | end | 483 | 401 | 570 | 0 | 257 |  |
| 627 | #123 | reward | c238/reward | 1 |  | claude-haiku-5-5 | 3864 | end | 2332 | 417 | 0 | 0 | 150 |  |
| 628 | #123 | narrate | c238/text | 1 |  | claude-haiku-5-5 | 10165 | end | 1009 | 1394 | 0 | 0 | 609 |  |
| 629 | #123 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6390 | end | 1156 | 973 | 583 | 0 | 305 |  |
| 630 | #124 | judge | c239/judge | 1 |  | claude-haiku-5-5 | 1973 | end | 489 | 200 | 570 | 0 | 245 |  |
| 631 | #124 | reward | c239/reward | 1 |  | claude-haiku-5-5 | 4317 | end | 2312 | 691 | 0 | 0 | 271 |  |
| 632 | #124 | narrate | c239/text | 1 |  | claude-haiku-5-5 | 5071 | end | 1069 | 786 | 0 | 0 | 327 |  |
| 633 | #124 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7446 | end | 1178 | 1283 | 583 | 0 | 352 |  |
| 634 | #124 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 7252 | end | 1207 | 1205 | 583 | 0 | 341 |  |
| 635 | #125 | judge | c240/judge | 1 |  | claude-haiku-5-5 | 1740 | end | 482 | 168 | 570 | 0 | 222 |  |
| 636 | #125 | reward | c240/reward | 1 |  | claude-haiku-5-5 | 3445 | end | 2270 | 524 | 0 | 0 | 341 |  |
| 637 | #125 | narrate | c240/text | 1 |  | claude-haiku-5-5 | 7723 | end | 969 | 1148 | 0 | 0 | 546 |  |
| 638 | #125 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6530 | end | 1125 | 1158 | 583 | 0 | 333 |  |
| 639 | #127 | judge | c241/judge | 1 |  | claude-haiku-5-5 | 1993 | end | 497 | 192 | 570 | 0 | 243 |  |
| 640 | #127 | reward | c241/reward | 1 |  | claude-haiku-5-5 | 2632 | end | 2290 | 269 | 0 | 0 | 15 |  |
| 641 | #127 | narrate | c241/text | 1 |  | claude-haiku-5-5 | 6278 | end | 963 | 850 | 0 | 0 | 458 |  |
| 642 | #127 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8136 | end | 1205 | 1649 | 583 | 0 | 349 |  |
| 643 | #128 | judge | c242/judge | 1 |  | claude-haiku-5-5 | 1798 | end | 485 | 214 | 570 | 0 | 243 |  |
| 644 | #128 | reward | c242/reward | 1 |  | claude-haiku-5-5 | 4123 | end | 2328 | 512 | 0 | 0 | 109 |  |
| 645 | #128 | narrate | c242/text | 1 |  | claude-haiku-5-5 | 4551 | end | 981 | 753 | 0 | 0 | 181 |  |
| 646 | #129 | judge | c243/judge | 1 |  | claude-haiku-5-5 | 2589 | end | 495 | 211 | 570 | 0 | 255 |  |
| 647 | #129 | reward | c243/reward | 1 |  | claude-haiku-5-5 | 3890 | end | 2344 | 339 | 0 | 0 | 15 |  |
| 648 | #129 | narrate | c243/text | 1 |  | claude-haiku-5-5 | 6496 | end | 997 | 993 | 0 | 0 | 360 |  |
| 649 | #130 | judge | c244/judge | 1 |  | claude-haiku-5-5 | 3698 | end | 488 | 428 | 570 | 0 | 205 |  |
| 650 | #130 | reward | c244/reward | 1 |  | claude-haiku-5-5 | 3306 | end | 2296 | 612 | 0 | 0 | 345 |  |
| 651 | #130 | narrate | c244/text | 1 |  | claude-haiku-5-5 | 8382 | end | 1059 | 1161 | 0 | 0 | 662 |  |
| 652 | #131 | judge | c245/judge | 1 |  | claude-haiku-5-5 | 1768 | end | 477 | 156 | 570 | 0 | 206 |  |
| 653 | #131 | reward | c245/reward | 1 |  | claude-haiku-5-5 | 4071 | end | 2278 | 271 | 0 | 0 | 83 |  |
| 654 | #131 | narrate | c245/text | 1 |  | claude-haiku-5-5 | 6949 | end | 949 | 1012 | 0 | 0 | 511 |  |
| 655 | #132 | narrate | c246/text | 1 |  | claude-haiku-5-5 | 6081 | end | 835 | 860 | 0 | 0 | 344 |  |
| 656 | #132 | narrate | / | 1 |  | claude-haiku-5-5 | 18120 | end | 1195 | 1084 | 0 | 0 | 160 |  |
| 657 | #132 | narrate | / | 1 |  | claude-haiku-5-5 | 17119 | end | 1195 | 1596 | 0 | 0 | 234 |  |
| 658 | #132 | narrate | / | 1 |  | claude-haiku-5-5 | 9241 | end | 1129 | 686 | 0 | 0 | 178 |  |
| 659 | #132 | narrate | c247/text | 1 |  | claude-haiku-5-5 | 6788 | end | 3573 | 964 | 0 | 0 | 373 |  |
| 660 | #132 | narrate | / | 1 |  | claude-haiku-5-5 | 6286 | end | 689 | 924 | 0 | 0 | 434 |  |
| 661 | #132 | memory_merge | / | 1 |  | claude-haiku-5-5 | 8294 | end | 4532 | 1394 | 592 | 0 | 303 |  |
| 662 | #132 | narrate | c248/text | 1 |  | claude-haiku-5-5 | 5500 | end | 937 | 768 | 0 | 0 | 306 |  |
| 663 | #132 | scene_gate | c249/gate | 1 | 是 | claude-haiku-5-5 | 3635 | end | 825 | 435 | 927 | 0 | 161 |  |
| 664 | #132 | narrate | c249/text | 1 | 是 | claude-haiku-5-5 | 6925 | end | 903 | 916 | 0 | 0 | 356 |  |
| 665 | #132 | sex_record | c250/sex | 1 | 是 | claude-haiku-5-5 | 3511 | end | 606 | 315 | 638 | 0 | 102 |  |
| 666 | #132 | sink | c250/sink | 1 | 是 | claude-haiku-5-5 | 3371 | end | 601 | 422 | 601 | 0 | 99 |  |
| 667 | #132 | tendency | c250/tend | 1 | 是 | claude-haiku-5-5 | 1121 | end | 438 | 10 | 527 | 0 | 11 |  |
| 668 | #132 | relate | c250/relate | 1 |  | claude-haiku-5-5 | 653 | end | 442 | 28 | 535 | 0 | 42 |  |
| 669 | #132 | narrate | c250/text | 1 | 是 | claude-haiku-5-5 | 8068 | end | 1351 | 1077 | 0 | 0 | 557 |  |
| 670 | #132 | narrate | c251/text | 1 |  | claude-haiku-5-5 | 2725 | end | 747 | 414 | 0 | 0 | 155 |  |
| 671 | #133 | judge | c252/judge | 1 |  | claude-haiku-5-5 | 1976 | end | 495 | 209 | 570 | 0 | 259 |  |
| 672 | #133 | reward | c252/reward | 1 |  | claude-haiku-5-5 | 2960 | end | 2370 | 360 | 0 | 0 | 159 |  |
| 673 | #133 | narrate | c252/text | 1 |  | claude-haiku-5-5 | 6951 | end | 1053 | 1008 | 0 | 0 | 435 |  |
| 674 | #133 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8977 | end | 1131 | 1599 | 583 | 0 | 426 |  |
| 675 | #133 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 6075 | end | 1160 | 1003 | 583 | 0 | 294 |  |
| 676 | #134 | judge | c253/judge | 1 |  | claude-haiku-5-5 | 3691 | end | 513 | 325 | 570 | 0 | 207 |  |
| 677 | #134 | reward | c253/reward | 1 |  | claude-haiku-5-5 | 3179 | end | 2236 | 377 | 0 | 0 | 236 |  |
| 678 | #134 | relate | c253/relate | 1 |  | claude-haiku-5-5 | 3388 | end | 424 | 279 | 599 | 0 | 96 |  |
| 679 | #134 | narrate | c253/text | 1 |  | claude-haiku-5-5 | 4788 | end | 1187 | 743 | 0 | 0 | 303 |  |
| 680 | #134 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6756 | end | 1124 | 1298 | 583 | 0 | 320 |  |
| 681 | #136 | judge | c254/judge | 1 |  | claude-haiku-5-5 | 2060 | end | 493 | 217 | 570 | 0 | 250 |  |
| 682 | #136 | reward | c254/reward | 1 |  | claude-haiku-5-5 | 3224 | end | 2352 | 200 | 0 | 0 | 15 |  |
| 683 | #136 | narrate | c254/text | 1 |  | claude-haiku-5-5 | 6192 | end | 1031 | 921 | 0 | 0 | 385 |  |
| 684 | #136 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 5881 | end | 1153 | 1096 | 583 | 0 | 327 |  |
| 685 | #137 | judge | c255/judge | 1 |  | claude-haiku-5-5 | 2992 | end | 487 | 290 | 570 | 0 | 155 |  |
| 686 | #137 | reward | c255/reward | 1 |  | claude-haiku-5-5 | 3792 | end | 2252 | 603 | 0 | 0 | 83 |  |
| 687 | #137 | narrate | c255/text | 1 |  | claude-haiku-5-5 | 6709 | end | 923 | 903 | 0 | 0 | 468 |  |
| 688 | #138 | narrate | c256/text | 1 |  | claude-haiku-5-5 | 4591 | end | 835 | 591 | 0 | 0 | 266 |  |
| 689 | #138 | narrate | / | 1 |  | claude-haiku-5-5 | 22781 | end | 1235 | 1217 | 0 | 0 | 210 |  |
| 690 | #138 | narrate | / | 1 |  | claude-haiku-5-5 | 18657 | end | 1183 | 1165 | 0 | 0 | 177 |  |
| 691 | #138 | narrate | / | 1 |  | claude-haiku-5-5 | 13997 | end | 1129 | 1159 | 0 | 0 | 192 |  |
| 692 | #138 | narrate | / | 1 |  | claude-haiku-5-5 | 7624 | end | 1235 | 1320 | 0 | 0 | 209 |  |
| 693 | #138 | narrate | c257/text | 1 |  | claude-haiku-5-5 | 4993 | end | 3551 | 685 | 0 | 0 | 300 |  |
| 694 | #138 | narrate | / | 1 |  | claude-haiku-5-5 | 6197 | end | 689 | 879 | 0 | 0 | 430 |  |
| 695 | #138 | narrate | c258/text | 1 |  | claude-haiku-5-5 | 4882 | end | 899 | 632 | 0 | 0 | 253 |  |
| 696 | #138 | scene_gate | c259/gate | 1 | 是 | claude-haiku-5-5 | 4219 | end | 815 | 595 | 927 | 0 | 153 |  |
| 697 | #138 | narrate | c259/text | 1 | 是 | claude-haiku-5-5 | 7821 | end | 903 | 1014 | 0 | 0 | 360 |  |
| 698 | #138 | memory_merge | / | 1 |  | claude-haiku-5-5 | 6495 | end | 4564 | 1198 | 592 | 0 | 365 |  |
| 699 | #138 | sex_record | c260/sex | 1 | 是 | claude-haiku-5-5 | 2940 | end | 606 | 314 | 638 | 0 | 97 |  |
| 700 | #138 | sink | c260/sink | 1 | 是 | claude-haiku-5-5 | 3678 | end | 601 | 375 | 601 | 0 | 86 |  |
| 701 | #138 | tendency | c260/tend | 1 | 是 | claude-haiku-5-5 | 892 | end | 438 | 10 | 527 | 0 | 11 |  |
| 702 | #138 | relate | c260/relate | 1 |  | claude-haiku-5-5 | 2167 | end | 442 | 140 | 535 | 0 | 42 |  |
| 703 | #138 | narrate | c260/text | 1 | 是 | claude-haiku-5-5 | 10191 | end | 1391 | 1511 | 0 | 0 | 429 |  |
| 704 | #138 | narrate | c261/text | 1 |  | claude-haiku-5-5 | 3551 | end | 747 | 485 | 0 | 0 | 204 |  |
| 705 | #139 | narrate | c262/text | 1 |  | claude-haiku-5-5 | 5487 | end | 835 | 777 | 0 | 0 | 196 |  |
| 706 | #139 | narrate | / | 1 |  | claude-haiku-5-5 | 13986 | end | 1211 | 1106 | 0 | 0 | 181 |  |
| 707 | #139 | narrate | / | 1 |  | claude-haiku-5-5 | 12005 | end | 1019 | 1224 | 0 | 0 | 211 |  |
| 708 | #139 | narrate | c263/text | 1 |  | claude-haiku-5-5 | 6636 | end | 3153 | 815 | 0 | 0 | 231 |  |
| 709 | #139 | narrate | / | 1 |  | claude-haiku-5-5 | 8723 | end | 757 | 1232 | 0 | 0 | 318 |  |
| 710 | #139 | memory_merge | / | 1 |  | claude-haiku-5-5 | 8477 | end | 4580 | 1549 | 592 | 0 | 480 |  |
| 711 | #139 | narrate | c264/text | 1 |  | claude-haiku-5-5 | 4593 | end | 899 | 660 | 0 | 0 | 274 |  |
| 712 | #139 | scene_gate | c265/gate | 1 | 是 | claude-haiku-5-5 | 1037 | end | 889 | 125 | 927 | 0 | 170 |  |
| 713 | #139 | narrate | c265/text | 1 | 是 | claude-haiku-5-5 | 7273 | end | 913 | 1048 | 0 | 0 | 318 |  |
| 714 | #139 | memory_merge | / | 1 |  | claude-haiku-5-5 | 1647 | end | 1897 | 246 | 592 | 0 | 207 |  |
| 715 | #139 | reward | c266/reward | 1 |  | claude-haiku-5-5 | 2078 | end | 2368 | 116 | 0 | 0 | 15 |  |
| 716 | #139 | sex_record | c266/sex | 1 | 是 | claude-haiku-5-5 | 4945 | end | 654 | 711 | 638 | 0 | 101 |  |
| 717 | #139 | sink | c266/sink | 1 | 是 | claude-haiku-5-5 | 3478 | end | 604 | 411 | 601 | 0 | 101 |  |
| 718 | #139 | tendency | c266/tend | 1 | 是 | claude-haiku-5-5 | 740 | end | 442 | 10 | 527 | 0 | 11 |  |
| 719 | #139 | relate | c266/relate | 1 |  | claude-haiku-5-5 | 3014 | end | 498 | 204 | 535 | 0 | 42 |  |
| 720 | #139 | narrate | c266/text | 1 | 是 | claude-haiku-5-5 | 7521 | end | 1387 | 1026 | 0 | 0 | 402 |  |
| 721 | #139 | memory_merge | / | 1 |  | claude-haiku-5-5 | 4620 | end | 1897 | 700 | 592 | 0 | 157 |  |
| 722 | #139 | narrate | c267/text | 1 |  | claude-haiku-5-5 | 2876 | end | 747 | 420 | 0 | 0 | 143 |  |
| 723 | #139 | memory_merge | / | 1 |  | claude-haiku-5-5 | 2185 | end | 1909 | 228 | 592 | 0 | 188 |  |
| 724 | #141 | judge | c268/judge | 1 |  | claude-haiku-5-5 | 2901 | end | 485 | 329 | 570 | 0 | 169 |  |
| 725 | #141 | reward | c268/reward | 1 |  | claude-haiku-5-5 | 3473 | end | 2310 | 438 | 0 | 0 | 236 |  |
| 726 | #141 | narrate | c268/text | 1 |  | claude-haiku-5-5 | 4331 | end | 993 | 666 | 0 | 0 | 275 |  |
| 727 | #142 | narrate | c269/text | 1 |  | claude-haiku-5-5 | 5369 | end | 835 | 714 | 0 | 0 | 287 |  |
| 728 | #142 | narrate | / | 1 |  | claude-haiku-5-5 | 15699 | end | 1189 | 1026 | 0 | 0 | 179 |  |
| 729 | #142 | narrate | / | 1 |  | claude-haiku-5-5 | 13665 | end | 953 | 1160 | 0 | 0 | 152 |  |
| 730 | #142 | narrate | / | 1 |  | claude-haiku-5-5 | 8775 | end | 911 | 943 | 0 | 0 | 140 |  |
| 731 | #142 | narrate | c270/text | 1 |  | claude-haiku-5-5 | 5718 | end | 3073 | 853 | 0 | 0 | 343 |  |
| 732 | #142 | narrate | / | 1 |  | claude-haiku-5-5 | 4170 | end | 757 | 654 | 0 | 0 | 236 |  |
| 733 | #142 | narrate | c271/text | 1 |  | claude-haiku-5-5 | 4583 | end | 899 | 672 | 0 | 0 | 248 |  |
| 734 | #142 | scene_gate | c272/gate | 1 | 是 | claude-haiku-5-5 | 1648 | end | 897 | 119 | 927 | 0 | 151 |  |
| 735 | #142 | narrate | c272/text | 1 | 是 | claude-haiku-5-5 | 5582 | end | 913 | 825 | 0 | 0 | 346 |  |
| 736 | #142 | memory_merge | / | 1 |  | claude-haiku-5-5 | 2147 | end | 1159 | 257 | 592 | 0 | 211 |  |
| 737 | #142 | memory_merge | / | 1 |  | claude-haiku-5-5 | 1277 | end | 1159 | 200 | 592 | 0 | 170 |  |
| 738 | #142 | sex_record | c273/sex | 1 | 是 | claude-haiku-5-5 | 3271 | end | 644 | 384 | 638 | 0 | 100 |  |
| 739 | #142 | sink | c273/sink | 1 | 是 | claude-haiku-5-5 | 3383 | end | 596 | 312 | 601 | 0 | 91 |  |
| 740 | #142 | tendency | c273/tend | 1 | 是 | claude-haiku-5-5 | 961 | end | 434 | 10 | 527 | 0 | 11 |  |
| 741 | #142 | relate | c273/relate | 1 |  | claude-haiku-5-5 | 2629 | end | 439 | 194 | 535 | 0 | 42 |  |
| 742 | #142 | narrate | c273/text | 1 | 是 | claude-haiku-5-5 | 8200 | end | 1393 | 1155 | 0 | 0 | 561 |  |
| 743 | #142 | memory_merge | / | 1 |  | claude-haiku-5-5 | 5606 | end | 1192 | 831 | 592 | 0 | 211 |  |
| 744 | #142 | narrate | c274/text | 1 |  | claude-haiku-5-5 | 2461 | end | 747 | 340 | 0 | 0 | 128 |  |
| 745 | #143 | narrate | c275/text | 1 |  | claude-haiku-5-5 | 4355 | end | 835 | 583 | 0 | 0 | 258 |  |
| 746 | #143 | narrate | / | 1 |  | claude-haiku-5-5 | 26727 | end | 1251 | 1270 | 0 | 0 | 190 |  |
| 747 | #143 | narrate | / | 1 |  | claude-haiku-5-5 | 21874 | end | 1035 | 1051 | 0 | 0 | 164 |  |
| 748 | #143 | narrate | / | 1 |  | claude-haiku-5-5 | 18448 | end | 1099 | 1045 | 0 | 0 | 210 |  |
| 749 | #143 | narrate | / | 1 |  | claude-haiku-5-5 | 7443 | end | 1217 | 1311 | 0 | 0 | 188 |  |
| 750 | #143 | narrate | / | 1 |  | claude-haiku-5-5 | 5959 | end | 1129 | 1039 | 0 | 0 | 193 |  |
| 751 | #143 | memory_merge | / | 1 |  | claude-haiku-5-5 | 2229 | end | 1143 | 303 | 592 | 0 | 258 |  |
| 752 | #143 | narrate | c276/text | 1 |  | claude-haiku-5-5 | 6582 | end | 3639 | 923 | 0 | 0 | 328 |  |
| 753 | #143 | narrate | / | 1 |  | claude-haiku-5-5 | 6411 | end | 757 | 1090 | 0 | 0 | 273 |  |
| 754 | #143 | narrate | c277/text | 1 |  | claude-haiku-5-5 | 3453 | end | 899 | 475 | 0 | 0 | 163 |  |
| 755 | #143 | memory_merge | / | 2 |  | claude-haiku-5-5 | 10241 | end | 1176 | 2228 | 592 | 0 | 206 |  |
| 756 | #143 | scene_gate | c278/gate | 1 | 是 | claude-haiku-5-5 | 1183 | end | 927 | 140 | 927 | 0 | 178 |  |
| 757 | #143 | narrate | c278/text | 1 | 是 | claude-haiku-5-5 | 6596 | end | 913 | 947 | 0 | 0 | 267 |  |
| 758 | #143 | memory_merge | / | 1 |  | claude-haiku-5-5 | 2763 | end | 1143 | 238 | 592 | 0 | 201 |  |
| 759 | #143 | reward | c279/reward | 1 |  | claude-haiku-5-5 | 1699 | end | 2374 | 144 | 0 | 0 | 15 |  |
| 760 | #143 | sex_record | c279/sex | 1 | 是 | claude-haiku-5-5 | 1481 | end | 664 | 82 | 638 | 0 | 97 |  |
| 761 | #143 | sink | c279/sink | 1 | 是 | claude-haiku-5-5 | 3201 | end | 611 | 332 | 601 | 0 | 91 |  |
| 762 | #143 | tendency | c279/tend | 1 | 是 | claude-haiku-5-5 | 1216 | end | 446 | 10 | 527 | 0 | 11 |  |
| 763 | #143 | relate | c279/relate | 1 |  | claude-haiku-5-5 | 551 | end | 507 | 28 | 535 | 0 | 42 |  |
| 764 | #143 | sex_record | c279/sex | 2 | 是 | claude-haiku-5-5 | 3728 | end | 702 | 412 | 638 | 0 | 99 |  |
| 765 | #143 | narrate | c279/text | 1 | 是 | claude-haiku-5-5 | 6527 | end | 1409 | 910 | 0 | 0 | 398 |  |
| 766 | #143 | memory_merge | / | 1 |  | claude-haiku-5-5 | 2314 | end | 1143 | 238 | 592 | 0 | 202 |  |
| 767 | #143 | narrate | c280/text | 1 |  | claude-haiku-5-5 | 3564 | end | 747 | 474 | 0 | 0 | 179 |  |
| 768 | #143 | memory_merge | / | 1 |  | claude-haiku-5-5 | 4742 | end | 1289 | 748 | 592 | 0 | 117 |  |
| 769 | #144 | judge | c281/judge | 1 |  | claude-haiku-5-5 | 2012 | end | 518 | 167 | 570 | 0 | 211 |  |
| 770 | #144 | reward | c281/reward | 1 |  | claude-haiku-5-5 | 3227 | end | 2307 | 323 | 0 | 0 | 132 |  |
| 771 | #144 | relate | c281/relate | 1 |  | claude-haiku-5-5 | 1144 | end | 454 | 76 | 599 | 0 | 91 |  |
| 772 | #144 | narrate | c281/text | 1 |  | claude-haiku-5-5 | 7501 | end | 1221 | 1051 | 0 | 0 | 564 |  |
| 773 | #144 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7244 | end | 1248 | 1348 | 583 | 0 | 350 |  |
| 774 | #144 | memory_merge | / | 1 |  | claude-haiku-5-5 | 3199 | end | 966 | 476 | 592 | 0 | 119 |  |
| 775 | #144 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 8874 | end | 1277 | 1546 | 583 | 0 | 343 |  |
| 776 | #145 | judge | c282/judge | 1 |  | claude-haiku-5-5 | 2242 | end | 476 | 238 | 570 | 0 | 273 |  |
| 777 | #145 | relate | c282/relate | 1 |  | claude-haiku-5-5 | 3367 | end | 512 | 299 | 599 | 0 | 94 |  |
| 778 | #145 | reward | c282/reward | 1 |  | claude-haiku-5-5 | 2929 | end | 2370 | 256 | 0 | 0 | 123 |  |
| 779 | #145 | narrate | c282/text | 1 |  | claude-haiku-5-5 | 6413 | end | 1305 | 1069 | 0 | 0 | 377 |  |
| 780 | #146 | judge | c283/judge | 1 |  | claude-haiku-5-5 | 1517 | end | 481 | 176 | 570 | 0 | 221 |  |
| 781 | #146 | reward | c283/reward | 1 |  | claude-haiku-5-5 | 3846 | end | 2286 | 540 | 0 | 0 | 141 |  |
| 782 | #146 | narrate | c283/text | 1 |  | claude-haiku-5-5 | 5891 | end | 939 | 846 | 0 | 0 | 207 |  |
| 783 | #147 | judge | c284/judge | 1 |  | claude-haiku-5-5 | 2307 | end | 520 | 185 | 570 | 0 | 224 |  |
| 784 | #147 | reward | c284/reward | 1 |  | claude-haiku-5-5 | 1948 | end | 2343 | 155 | 0 | 0 | 106 |  |
| 785 | #147 | relate | c284/relate | 1 |  | claude-haiku-5-5 | 3717 | end | 484 | 350 | 599 | 0 | 92 |  |
| 786 | #147 | narrate | c284/text | 1 |  | claude-haiku-5-5 | 5941 | end | 1305 | 906 | 0 | 0 | 457 |  |
| 787 | #147 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6371 | end | 1133 | 1180 | 583 | 0 | 342 |  |
| 788 | #147 | memory_merge | / | 1 |  | claude-haiku-5-5 | 1796 | end | 1107 | 210 | 592 | 0 | 186 |  |
| 789 | #148 | narrate | c285/text | 1 |  | claude-haiku-5-5 | 4222 | end | 835 | 538 | 0 | 0 | 278 |  |
| 790 | #148 | narrate | / | 1 |  | claude-haiku-5-5 | 19276 | end | 1269 | 838 | 0 | 0 | 160 |  |
| 791 | #148 | narrate | / | 1 |  | claude-haiku-5-5 | 15666 | end | 1145 | 990 | 0 | 0 | 155 |  |
| 792 | #148 | narrate | / | 1 |  | claude-haiku-5-5 | 11672 | end | 1127 | 971 | 0 | 0 | 217 |  |
| 793 | #148 | narrate | c286/text | 1 |  | claude-haiku-5-5 | 8106 | end | 3723 | 1071 | 0 | 0 | 440 |  |
| 794 | #148 | narrate | / | 1 |  | claude-haiku-5-5 | 6459 | end | 757 | 970 | 0 | 0 | 422 |  |
| 795 | #148 | memory_merge | / | 1 |  | claude-haiku-5-5 | 1909 | end | 1142 | 199 | 592 | 0 | 176 |  |
| 796 | #148 | narrate | c287/text | 1 |  | claude-haiku-5-5 | 1693 | end | 847 | 165 | 0 | 0 | 149 |  |
| 797 | #148 | memory_merge | / | 1 |  | claude-haiku-5-5 | 4593 | end | 1142 | 828 | 592 | 0 | 189 |  |
| 798 | #148 | scene_gate | c288/gate | 1 | 是 | claude-haiku-5-5 | 1568 | end | 876 | 117 | 927 | 0 | 154 |  |
| 799 | #148 | narrate | c288/text | 1 | 是 | claude-haiku-5-5 | 6004 | end | 913 | 885 | 0 | 0 | 322 |  |
| 800 | #148 | memory_merge | / | 1 |  | claude-haiku-5-5 | 4756 | end | 1235 | 232 | 592 | 0 | 205 |  |
| 801 | #148 | memory_merge | / | 1 |  | claude-haiku-5-5 | 2288 | end | 1235 | 168 | 592 | 0 | 159 |  |
| 802 | #148 | sex_record | c289/sex | 1 | 是 | claude-haiku-5-5 | 3995 | end | 638 | 453 | 638 | 0 | 90 |  |
| 803 | #148 | sink | c289/sink | 1 | 是 | claude-haiku-5-5 | 2730 | end | 591 | 365 | 601 | 0 | 90 |  |
| 804 | #148 | tendency | c289/tend | 1 | 是 | claude-haiku-5-5 | 1220 | end | 430 | 10 | 527 | 0 | 11 |  |
| 805 | #148 | relate | c289/relate | 1 |  | claude-haiku-5-5 | 2585 | end | 436 | 149 | 535 | 0 | 42 |  |
| 806 | #148 | sex_record | c289/sex | 2 | 是 | claude-haiku-5-5 | 3647 | end | 683 | 419 | 638 | 0 | 93 |  |
| 807 | #148 | narrate | c289/text | 1 | 是 | claude-haiku-5-5 | 8599 | end | 1369 | 1121 | 0 | 0 | 508 |  |
| 808 | #148 | memory_merge | / | 1 |  | claude-haiku-5-5 | 2708 | end | 1325 | 208 | 592 | 0 | 189 |  |
| 809 | #148 | narrate | c290/text | 1 |  | claude-haiku-5-5 | 3024 | end | 747 | 446 | 0 | 0 | 137 |  |
| 810 | #149 | judge | c291/judge | 1 |  | claude-haiku-5-5 | 4424 | end | 488 | 349 | 570 | 0 | 169 |  |
| 811 | #149 | reward | c291/reward | 1 |  | claude-haiku-5-5 | 4052 | end | 2284 | 640 | 0 | 0 | 371 |  |
| 812 | #149 | narrate | c291/text | 1 |  | claude-haiku-5-5 | 6512 | end | 1087 | 930 | 0 | 0 | 491 |  |
| 813 | #150 | narrate | c292/text | 1 |  | claude-haiku-5-5 | 5467 | end | 835 | 731 | 0 | 0 | 258 |  |
| 814 | #150 | narrate | c293/text | 1 |  | claude-haiku-5-5 | 5594 | end | 1613 | 694 | 0 | 0 | 194 |  |
| 815 | #150 | narrate | / | 1 |  | claude-haiku-5-5 | 7744 | end | 757 | 1272 | 0 | 0 | 363 |  |
| 816 | #150 | memory_merge | / | 1 |  | claude-haiku-5-5 | 6043 | end | 1201 | 696 | 592 | 0 | 171 |  |
| 817 | #150 | narrate | c294/text | 1 |  | claude-haiku-5-5 | 4578 | end | 899 | 655 | 0 | 0 | 142 |  |
| 818 | #150 | memory_merge | / | 1 |  | claude-haiku-5-5 | 5609 | end | 1201 | 818 | 592 | 0 | 134 |  |
| 819 | #150 | scene_gate | c295/gate | 1 | 是 | claude-haiku-5-5 | 3480 | end | 913 | 392 | 927 | 0 | 149 |  |
| 820 | #150 | narrate | c295/text | 1 | 是 | claude-haiku-5-5 | 5949 | end | 913 | 891 | 0 | 0 | 314 |  |
| 821 | #150 | memory_merge | / | 1 |  | claude-haiku-5-5 | 4255 | end | 1234 | 698 | 592 | 0 | 152 |  |
| 822 | #150 | memory_merge | / | 1 |  | claude-haiku-5-5 | 5844 | end | 1234 | 875 | 592 | 0 | 155 |  |
| 823 | #150 | sex_record | c296/sex | 1 | 是 | claude-haiku-5-5 | 4353 | end | 682 | 576 | 638 | 0 | 97 |  |
| 824 | #150 | sink | c296/sink | 1 | 是 | claude-haiku-5-5 | 3364 | end | 626 | 316 | 601 | 0 | 85 |  |
| 825 | #150 | tendency | c296/tend | 1 | 是 | claude-haiku-5-5 | 1051 | end | 458 | 10 | 527 | 0 | 11 |  |
| 826 | #150 | relate | c296/relate | 1 |  | claude-haiku-5-5 | 2109 | end | 457 | 130 | 535 | 0 | 42 |  |
| 827 | #150 | sex_record | c296/sex | 2 | 是 | claude-haiku-5-5 | 3620 | end | 727 | 365 | 638 | 0 | 92 |  |
| 828 | #150 | narrate | c296/text | 1 | 是 | claude-haiku-5-5 | 6439 | end | 1273 | 761 | 0 | 0 | 332 |  |
| 829 | #150 | memory_merge | / | 1 |  | claude-haiku-5-5 | 6938 | end | 1374 | 993 | 592 | 0 | 157 |  |
| 830 | #150 | narrate | c297/text | 1 |  | claude-haiku-5-5 | 2369 | end | 747 | 280 | 0 | 0 | 253 |  |
