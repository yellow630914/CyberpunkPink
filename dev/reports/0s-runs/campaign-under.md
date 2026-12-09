# 0s 長局 under 帳本

自動產生（tests/real-ai；2026-12-09T18:00:25.053Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 512 | 563120 | 316977 | 102078 | 3820 | 3 | 0 | 2642.0 | 0.2163 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| #1 | 2 | narrate | 3460 | 0 | 0.0011 |
| #2 | 3 | judge、reward、narrate | 5353 | 0 | 0.0009 |
| #3 | 4 | narrate、flavor_roster、relate | 8163 | 0 | 0.0021 |
| #5 | 5 | narrate | 7367 | 0 | 0.0020 |
| #7 | 3 | narrate、relate | 5529 | 0 | 0.0016 |
| #9 | 4 | judge、reward、narrate、flavor_roster | 8591 | 0 | 0.0017 |
| #10 | 2 | narrate | 3028 | 0 | 0.0008 |
| #11 | 1 | narrate | 1340 | 0 | 0.0004 |
| #12 | 8 | narrate | 15190 | 0 | 0.0041 |
| #13 | 8 | narrate | 15597 | 0 | 0.0042 |
| #14 | 3 | judge、reward、narrate | 5996 | 0 | 0.0012 |
| #15 | 4 | judge、reward、narrate、flavor_roster | 9146 | 0 | 0.0021 |
| #16 | 3 | judge、reward、narrate | 5540 | 0 | 0.0010 |
| #17 | 4 | judge、reward、narrate、flavor_roster | 8835 | 0 | 0.0019 |
| #18 | 7 | narrate | 8737 | 3 | 0.0021 |
| #19 | 1 | narrate | 1636 | 0 | 0.0004 |
| #20 | 3 | narrate、relate | 4777 | 0 | 0.0013 |
| #21 | 5 | judge、scene_gate、reward、relate、narrate | 9325 | 0 | 0.0016 |
| #23 | 1 | narrate | 1450 | 0 | 0.0005 |
| #24 | 4 | narrate、relate | 6732 | 0 | 0.0017 |
| #27 | 5 | narrate、judge、relate、reward | 9877 | 0 | 0.0022 |
| #29 | 12 | narrate | 22907 | 0 | 0.0060 |
| #30 | 3 | judge、reward、narrate | 6370 | 0 | 0.0014 |
| #31 | 22 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 47658 | 0 | 0.0123 |
| #32 | 13 | narrate、scene_gate、sex_record、sink、tendency、relate | 22311 | 0 | 0.0049 |
| #33 | 4 | judge、reward、narrate、flavor_roster | 9075 | 0 | 0.0020 |
| #34 | 3 | judge、reward、narrate | 6117 | 0 | 0.0013 |
| #35 | 3 | judge、reward、narrate | 5295 | 0 | 0.0009 |
| #36 | 5 | judge、reward、narrate、flavor_roster | 10431 | 0 | 0.0019 |
| #37 | 3 | judge、reward、narrate | 5765 | 0 | 0.0011 |
| #38 | 4 | judge、reward、narrate、flavor_roster | 8608 | 0 | 0.0016 |
| #39 | 3 | judge、reward、narrate | 5695 | 0 | 0.0011 |
| #40 | 3 | judge、reward、narrate | 5454 | 0 | 0.0010 |
| #41 | 3 | judge、reward、narrate | 5674 | 0 | 0.0011 |
| #42 | 3 | judge、reward、narrate | 5844 | 0 | 0.0012 |
| #43 | 3 | judge、reward、narrate | 6077 | 0 | 0.0012 |
| #44 | 4 | judge、reward、narrate | 6821 | 0 | 0.0011 |
| #45 | 16 | narrate、scene_gate、sex_record、sink、tendency、relate | 31905 | 0 | 0.0078 |
| #46 | 3 | judge、reward、narrate | 5843 | 0 | 0.0012 |
| #47 | 3 | judge、reward、narrate | 5655 | 0 | 0.0011 |
| #48 | 3 | judge、reward、narrate | 5870 | 0 | 0.0011 |
| #49 | 3 | judge、reward、narrate | 5462 | 0 | 0.0010 |
| #50 | 3 | judge、reward、narrate | 5476 | 0 | 0.0010 |
| #51 | 14 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 24345 | 0 | 0.0048 |
| #52 | 3 | judge、reward、narrate | 5572 | 0 | 0.0010 |
| #53 | 15 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 28076 | 0 | 0.0061 |
| #54 | 3 | judge、reward、narrate | 6786 | 0 | 0.0016 |
| #55 | 3 | judge、reward、narrate | 6192 | 0 | 0.0012 |
| #56 | 3 | judge、reward、narrate | 5905 | 0 | 0.0011 |
| #57 | 3 | judge、reward、narrate | 5741 | 0 | 0.0011 |
| #58 | 3 | judge、reward、narrate | 5972 | 0 | 0.0012 |
| #59 | 3 | judge、reward、narrate | 5605 | 0 | 0.0011 |
| #60 | 3 | judge、reward、narrate | 6272 | 0 | 0.0014 |
| #61 | 3 | judge、reward、narrate | 6313 | 0 | 0.0013 |
| #62 | 3 | judge、reward、narrate | 5579 | 0 | 0.0010 |
| #63 | 3 | judge、reward、narrate | 6578 | 0 | 0.0015 |
| #64 | 4 | judge、reward、narrate、flavor_roster | 9210 | 0 | 0.0021 |
| #65 | 3 | judge、reward、narrate | 6084 | 0 | 0.0012 |
| #66 | 5 | judge、reward、narrate、flavor_roster | 11166 | 0 | 0.0023 |
| #67 | 3 | judge、reward、narrate | 5462 | 0 | 0.0010 |
| #68 | 3 | judge、reward、narrate | 6158 | 0 | 0.0013 |
| #69 | 3 | judge、reward、narrate | 5761 | 0 | 0.0011 |
| #71 | 3 | judge、reward、narrate | 5605 | 0 | 0.0011 |
| #72 | 4 | judge、reward、narrate、flavor_roster | 9016 | 0 | 0.0020 |
| #73 | 18 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 36040 | 0 | 0.0080 |
| #74 | 4 | judge、reward、narrate、flavor_roster | 9036 | 0 | 0.0020 |
| #75 | 3 | judge、reward、narrate | 5178 | 0 | 0.0009 |
| #76 | 3 | judge、reward、narrate | 5860 | 0 | 0.0012 |
| #77 | 3 | judge、reward、narrate | 5979 | 0 | 0.0012 |
| #78 | 3 | judge、reward、narrate | 6017 | 0 | 0.0012 |
| #79 | 13 | narrate、scene_gate、sex_record、sink、tendency、relate | 20950 | 0 | 0.0041 |
| #80 | 3 | judge、reward、narrate | 6063 | 0 | 0.0012 |
| #81 | 3 | judge、reward、narrate | 5723 | 0 | 0.0011 |
| #82 | 13 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 23172 | 0 | 0.0050 |
| #83 | 12 | narrate、scene_gate、sex_record、sink、tendency、relate | 21032 | 0 | 0.0047 |
| #84 | 3 | judge、reward、narrate | 5524 | 0 | 0.0010 |
| #85 | 3 | judge、reward、narrate | 5487 | 0 | 0.0010 |
| #86 | 13 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 23156 | 0 | 0.0050 |
| #87 | 14 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 25491 | 0 | 0.0052 |
| #88 | 15 | narrate、scene_gate、sex_record、sink、tendency、relate | 28455 | 0 | 0.0063 |
| #89 | 13 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 22681 | 0 | 0.0048 |
| #90 | 12 | narrate、scene_gate、sex_record、sink、tendency、relate | 20437 | 0 | 0.0045 |
| #91 | 3 | judge、reward、narrate | 5664 | 0 | 0.0010 |
| #92 | 24 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 49188 | 0 | 0.0119 |
| #93 | 3 | judge、reward、narrate | 5739 | 0 | 0.0011 |
| #94 | 3 | judge、reward、narrate | 5770 | 0 | 0.0011 |
| #95 | 3 | judge、reward、narrate | 5958 | 0 | 0.0012 |
| #96 | 3 | judge、reward、narrate | 5961 | 0 | 0.0012 |
| #97 | 3 | judge、reward、narrate | 5642 | 0 | 0.0010 |
| #98 | 5 | judge、reward、relate、narrate、flavor_roster | 11231 | 0 | 0.0025 |
| #99 | 19 | narrate、scene_gate、memory_merge、sex_record、sink、tendency、relate | 45733 | 0 | 0.0112 |
| #100 | 3 | judge、reward、narrate | 5448 | 0 | 0.0010 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | #1 | narrate | / | 1 |  | claude-haiku-5-5 | 6519 | end | 731 | 1138 | 0 | 0 | 248 |  |
| 2 | #1 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 4860 | end | 902 | 689 | 0 | 0 | 211 |  |
| 3 | #2 | judge | c2/judge | 1 |  | claude-haiku-5-5 | 1816 | end | 441 | 156 | 570 | 0 | 199 |  |
| 4 | #2 | reward | c2/reward | 1 |  | claude-haiku-5-5 | 3991 | end | 2218 | 355 | 0 | 0 | 147 |  |
| 5 | #2 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 3778 | end | 1008 | 605 | 0 | 0 | 127 |  |
| 6 | #3 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 4155 | end | 881 | 613 | 0 | 0 | 100 |  |
| 7 | #3 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7543 | end | 1258 | 1279 | 583 | 0 | 377 |  |
| 8 | #3 | relate | c4/relate | 1 |  | claude-haiku-5-5 | 3005 | end | 252 | 318 | 599 | 0 | 79 |  |
| 9 | #3 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 8161 | end | 1176 | 1204 | 0 | 0 | 548 |  |
| 10 | #5 | narrate | c6/text | 1 |  | claude-haiku-5-5 | 3956 | end | 879 | 599 | 0 | 0 | 152 |  |
| 11 | #5 | narrate | / | 1 |  | claude-haiku-5-5 | 3681 | end | 641 | 519 | 0 | 0 | 207 |  |
| 12 | #5 | narrate | c7/text | 1 |  | claude-haiku-5-5 | 6002 | end | 1040 | 861 | 0 | 0 | 369 |  |
| 13 | #5 | narrate | c8/text | 1 |  | claude-haiku-5-5 | 4449 | end | 815 | 612 | 0 | 0 | 238 |  |
| 14 | #5 | narrate | c9/text | 1 |  | claude-haiku-5-5 | 3629 | end | 927 | 474 | 0 | 0 | 227 |  |
| 15 | #7 | narrate | c11/text | 1 |  | claude-haiku-5-5 | 7168 | end | 873 | 1023 | 0 | 0 | 442 |  |
| 16 | #7 | relate | c12/relate | 1 |  | claude-haiku-5-5 | 3278 | end | 248 | 306 | 599 | 0 | 71 |  |
| 17 | #7 | narrate | c12/text | 1 |  | claude-haiku-5-5 | 9032 | end | 1152 | 1328 | 0 | 0 | 470 |  |
| 18 | #9 | judge | c13/judge | 1 |  | claude-haiku-5-5 | 1568 | end | 441 | 194 | 570 | 0 | 239 |  |
| 19 | #9 | reward | c13/reward | 1 |  | claude-haiku-5-5 | 1965 | end | 2248 | 164 | 0 | 0 | 83 |  |
| 20 | #9 | narrate | c13/text | 1 |  | claude-haiku-5-5 | 8112 | end | 1138 | 1072 | 0 | 0 | 525 |  |
| 21 | #9 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 5595 | end | 1135 | 1046 | 583 | 0 | 293 |  |
| 22 | #10 | narrate | c14/text | 1 |  | claude-haiku-5-5 | 4513 | end | 867 | 644 | 0 | 0 | 248 |  |
| 23 | #10 | narrate | c15/text | 1 |  | claude-haiku-5-5 | 4417 | end | 804 | 713 | 0 | 0 | 140 |  |
| 24 | #11 | narrate | / | 1 |  | claude-haiku-5-5 | 4300 | end | 677 | 663 | 0 | 0 | 123 |  |
| 25 | #12 | narrate | c17/text | 1 |  | claude-haiku-5-5 | 4041 | end | 809 | 546 | 0 | 0 | 270 |  |
| 26 | #12 | narrate | c18/text | 1 |  | claude-haiku-5-5 | 3900 | end | 750 | 598 | 0 | 0 | 148 |  |
| 27 | #12 | narrate | c19/text | 1 |  | claude-haiku-5-5 | 6362 | end | 849 | 912 | 0 | 0 | 373 |  |
| 28 | #12 | narrate | / | 1 |  | claude-haiku-5-5 | 7295 | end | 959 | 911 | 0 | 0 | 123 |  |
| 29 | #12 | narrate | / | 1 |  | claude-haiku-5-5 | 5791 | end | 835 | 720 | 0 | 0 | 128 |  |
| 30 | #12 | narrate | / | 1 |  | claude-haiku-5-5 | 6256 | end | 855 | 828 | 0 | 0 | 154 |  |
| 31 | #12 | narrate | / | 1 |  | claude-haiku-5-5 | 5957 | end | 971 | 945 | 0 | 0 | 143 |  |
| 32 | #12 | narrate | c20/text | 1 |  | claude-haiku-5-5 | 6937 | end | 2699 | 1003 | 0 | 0 | 453 |  |
| 33 | #13 | narrate | c21/text | 1 |  | claude-haiku-5-5 | 4416 | end | 685 | 615 | 0 | 0 | 176 |  |
| 34 | #13 | narrate | c22/text | 1 |  | claude-haiku-5-5 | 6265 | end | 785 | 732 | 0 | 0 | 318 |  |
| 35 | #13 | narrate | / | 1 |  | claude-haiku-5-5 | 9784 | end | 1075 | 1150 | 0 | 0 | 163 |  |
| 36 | #13 | narrate | / | 1 |  | claude-haiku-5-5 | 5165 | end | 717 | 414 | 0 | 0 | 83 |  |
| 37 | #13 | narrate | / | 1 |  | claude-haiku-5-5 | 4907 | end | 925 | 482 | 0 | 0 | 141 |  |
| 38 | #13 | narrate | / | 1 |  | claude-haiku-5-5 | 5842 | end | 855 | 824 | 0 | 0 | 128 |  |
| 39 | #13 | narrate | / | 1 |  | claude-haiku-5-5 | 5943 | end | 893 | 992 | 0 | 0 | 163 |  |
| 40 | #13 | narrate | c23/text | 1 |  | claude-haiku-5-5 | 7909 | end | 3159 | 1294 | 0 | 0 | 305 |  |
| 41 | #14 | judge | c24/judge | 1 |  | claude-haiku-5-5 | 2135 | end | 459 | 168 | 570 | 0 | 209 |  |
| 42 | #14 | reward | c24/reward | 1 |  | claude-haiku-5-5 | 2383 | end | 2318 | 300 | 0 | 0 | 223 |  |
| 43 | #14 | narrate | c24/text | 1 |  | claude-haiku-5-5 | 8388 | end | 989 | 1192 | 0 | 0 | 697 |  |
| 44 | #15 | judge | c25/judge | 1 |  | claude-haiku-5-5 | 3737 | end | 450 | 393 | 570 | 0 | 182 |  |
| 45 | #15 | reward | c25/reward | 1 |  | claude-haiku-5-5 | 3426 | end | 2228 | 274 | 0 | 0 | 15 |  |
| 46 | #15 | narrate | c25/text | 1 |  | claude-haiku-5-5 | 6810 | end | 907 | 997 | 0 | 0 | 446 |  |
| 47 | #15 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 10169 | end | 1140 | 1604 | 583 | 0 | 335 |  |
| 48 | #16 | judge | c26/judge | 1 |  | claude-haiku-5-5 | 2339 | end | 441 | 160 | 570 | 0 | 207 |  |
| 49 | #16 | reward | c26/reward | 1 |  | claude-haiku-5-5 | 3477 | end | 2282 | 315 | 0 | 0 | 104 |  |
| 50 | #16 | narrate | c26/text | 1 |  | claude-haiku-5-5 | 5190 | end | 965 | 807 | 0 | 0 | 234 |  |
| 51 | #17 | judge | c27/judge | 1 |  | claude-haiku-5-5 | 2504 | end | 447 | 193 | 570 | 0 | 236 |  |
| 52 | #17 | reward | c27/reward | 1 |  | claude-haiku-5-5 | 3608 | end | 2284 | 379 | 0 | 0 | 239 |  |
| 53 | #17 | narrate | c27/text | 1 |  | claude-haiku-5-5 | 6443 | end | 993 | 995 | 0 | 0 | 276 |  |
| 54 | #17 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7454 | end | 1173 | 1218 | 583 | 0 | 340 |  |
| 55 | #18 | narrate | c28/text | 1 |  | claude-haiku-5-5 | 4326 | end | 685 | 628 | 0 | 0 | 197 |  |
| 56 | #18 | narrate | c29/text | 1 |  | claude-haiku-5-5 | 4204 | end | 789 | 567 | 0 | 0 | 209 |  |
| 57 | #18 | narrate | / | 1 |  | claude-haiku-5-5 | 6829 |  | 0 | 0 | 0 | 0 | 0 | cancel：取消  |
| 58 | #18 | narrate | / | 1 |  | claude-haiku-5-5 | 6410 |  | 0 | 0 | 0 | 0 | 0 | cancel：取消  |
| 59 | #18 | narrate | / | 1 |  | claude-haiku-5-5 | 5837 |  | 0 | 0 | 0 | 0 | 0 | cancel：取消  |
| 60 | #18 | narrate | c30/text | 1 |  | claude-haiku-5-5 | 6923 | end | 3359 | 843 | 0 | 0 | 385 |  |
| 61 | #18 | narrate | c31/text | 1 |  | claude-haiku-5-5 | 7335 | end | 807 | 1059 | 0 | 0 | 439 |  |
| 62 | #19 | narrate | c32/text | 1 |  | claude-haiku-5-5 | 3749 | end | 1059 | 577 | 0 | 0 | 228 |  |
| 63 | #20 | narrate | c33/text | 1 |  | claude-haiku-5-5 | 5023 | end | 772 | 785 | 0 | 0 | 218 |  |
| 64 | #20 | relate | c34/relate | 1 |  | claude-haiku-5-5 | 3865 | end | 252 | 298 | 599 | 0 | 70 |  |
| 65 | #20 | narrate | c34/text | 1 |  | claude-haiku-5-5 | 7916 | end | 985 | 1086 | 0 | 0 | 604 |  |
| 66 | #21 | judge | c35/judge | 1 |  | claude-haiku-5-5 | 2471 | end | 471 | 202 | 570 | 0 | 240 |  |
| 67 | #21 | scene_gate | c35/gate | 1 | 是 | claude-haiku-5-5 | 1454 | end | 859 | 115 | 0 | 927 | 139 |  |
| 68 | #21 | reward | c35/reward | 1 |  | claude-haiku-5-5 | 3135 | end | 2322 | 433 | 0 | 0 | 244 |  |
| 69 | #21 | relate | c35/relate | 1 |  | claude-haiku-5-5 | 3393 | end | 460 | 304 | 599 | 0 | 94 |  |
| 70 | #21 | narrate | c35/text | 1 |  | claude-haiku-5-5 | 6006 | end | 1213 | 850 | 0 | 0 | 302 |  |
| 71 | #23 | narrate | / | 1 |  | claude-haiku-5-5 | 4827 | end | 651 | 799 | 0 | 0 | 219 |  |
| 72 | #24 | narrate | / | 1 |  | claude-haiku-5-5 | 3683 | end | 671 | 539 | 0 | 0 | 251 |  |
| 73 | #24 | narrate | c39/text | 1 |  | claude-haiku-5-5 | 6469 | end | 815 | 842 | 0 | 0 | 335 |  |
| 74 | #24 | relate | c40/relate | 1 |  | claude-haiku-5-5 | 3352 | end | 592 | 279 | 599 | 0 | 83 |  |
| 75 | #24 | narrate | c40/text | 1 |  | claude-haiku-5-5 | 6847 | end | 1329 | 1066 | 0 | 0 | 344 |  |
| 76 | #27 | narrate | c43/text | 1 |  | claude-haiku-5-5 | 7457 | end | 893 | 1037 | 0 | 0 | 490 |  |
| 77 | #27 | judge | c44/judge | 1 |  | claude-haiku-5-5 | 2168 | end | 433 | 186 | 570 | 0 | 215 |  |
| 78 | #27 | relate | c44/relate | 1 |  | claude-haiku-5-5 | 3730 | end | 440 | 307 | 599 | 0 | 91 |  |
| 79 | #27 | reward | c44/reward | 1 |  | claude-haiku-5-5 | 2686 | end | 2299 | 256 | 0 | 0 | 101 |  |
| 80 | #27 | narrate | c44/text | 1 |  | claude-haiku-5-5 | 10257 | end | 1367 | 1490 | 0 | 0 | 622 |  |
| 81 | #29 | narrate | c45/text | 1 |  | claude-haiku-5-5 | 3134 | end | 742 | 455 | 0 | 0 | 135 |  |
| 82 | #29 | narrate | / | 1 |  | claude-haiku-5-5 | 5938 | end | 749 | 917 | 0 | 0 | 416 |  |
| 83 | #29 | narrate | c46/text | 1 |  | claude-haiku-5-5 | 4227 | end | 1072 | 613 | 0 | 0 | 187 |  |
| 84 | #29 | narrate | c47/text | 1 |  | claude-haiku-5-5 | 4167 | end | 918 | 539 | 0 | 0 | 225 |  |
| 85 | #29 | narrate | c48/text | 1 |  | claude-haiku-5-5 | 4794 | end | 867 | 723 | 0 | 0 | 225 |  |
| 86 | #29 | narrate | c49/text | 1 |  | claude-haiku-5-5 | 6075 | end | 966 | 862 | 0 | 0 | 332 |  |
| 87 | #29 | narrate | / | 1 |  | claude-haiku-5-5 | 10514 | end | 1111 | 934 | 0 | 0 | 153 |  |
| 88 | #29 | narrate | / | 1 |  | claude-haiku-5-5 | 7658 | end | 917 | 783 | 0 | 0 | 115 |  |
| 89 | #29 | narrate | / | 1 |  | claude-haiku-5-5 | 7323 | end | 959 | 816 | 0 | 0 | 152 |  |
| 90 | #29 | narrate | / | 1 |  | claude-haiku-5-5 | 4869 | end | 893 | 711 | 0 | 0 | 147 |  |
| 91 | #29 | narrate | / | 1 |  | claude-haiku-5-5 | 5084 | end | 845 | 740 | 0 | 0 | 93 |  |
| 92 | #29 | narrate | c50/text | 1 |  | claude-haiku-5-5 | 8631 | end | 3479 | 1296 | 0 | 0 | 670 |  |
| 93 | #30 | judge | c51/judge | 1 |  | claude-haiku-5-5 | 4179 | end | 449 | 448 | 570 | 0 | 181 |  |
| 94 | #30 | reward | c51/reward | 1 |  | claude-haiku-5-5 | 2911 | end | 2292 | 429 | 0 | 0 | 194 |  |
| 95 | #30 | narrate | c51/text | 1 |  | claude-haiku-5-5 | 7215 | end | 1049 | 1133 | 0 | 0 | 368 |  |
| 96 | #31 | narrate | c52/text | 1 |  | claude-haiku-5-5 | 5001 | end | 685 | 745 | 0 | 0 | 208 |  |
| 97 | #31 | narrate | c53/text | 1 |  | claude-haiku-5-5 | 5293 | end | 785 | 690 | 0 | 0 | 290 |  |
| 98 | #31 | narrate | / | 1 |  | claude-haiku-5-5 | 23915 | end | 1693 | 1546 | 0 | 0 | 241 |  |
| 99 | #31 | narrate | / | 1 |  | claude-haiku-5-5 | 17986 | end | 1003 | 940 | 0 | 0 | 148 |  |
| 100 | #31 | narrate | / | 1 |  | claude-haiku-5-5 | 20330 | end | 1379 | 1489 | 0 | 0 | 215 |  |
| 101 | #31 | narrate | / | 1 |  | claude-haiku-5-5 | 6570 | end | 1077 | 1019 | 0 | 0 | 194 |  |
| 102 | #31 | narrate | / | 1 |  | claude-haiku-5-5 | 9309 | end | 1355 | 1421 | 0 | 0 | 194 |  |
| 103 | #31 | narrate | / | 1 |  | claude-haiku-5-5 | 8671 | end | 1029 | 1424 | 0 | 0 | 167 |  |
| 104 | #31 | narrate | / | 1 |  | claude-haiku-5-5 | 7415 | end | 1489 | 1150 | 0 | 0 | 234 |  |
| 105 | #31 | narrate | / | 1 |  | claude-haiku-5-5 | 7825 | end | 1119 | 1350 | 0 | 0 | 201 |  |
| 106 | #31 | narrate | c54/text | 1 |  | claude-haiku-5-5 | 10407 | end | 3787 | 1368 | 0 | 0 | 751 |  |
| 107 | #31 | narrate | / | 1 |  | claude-haiku-5-5 | 6059 | end | 689 | 900 | 0 | 0 | 433 |  |
| 108 | #31 | narrate | c55/text | 1 |  | claude-haiku-5-5 | 4702 | end | 943 | 580 | 0 | 0 | 268 |  |
| 109 | #31 | scene_gate | c56/gate | 1 | 是 | claude-haiku-5-5 | 1196 | end | 814 | 128 | 927 | 0 | 156 |  |
| 110 | #31 | narrate | c56/text | 1 | 是 | claude-haiku-5-5 | 6703 | end | 881 | 915 | 0 | 0 | 333 |  |
| 111 | #31 | reward | c57/reward | 1 |  | claude-haiku-5-5 | 3216 | end | 2372 | 176 | 0 | 0 | 15 |  |
| 112 | #31 | sex_record | c57/sex | 1 | 是 | claude-haiku-5-5 | 3631 | end | 642 | 299 | 0 | 638 | 96 |  |
| 113 | #31 | sink | c57/sink | 1 | 是 | claude-haiku-5-5 | 5023 | end | 606 | 549 | 0 | 601 | 102 |  |
| 114 | #31 | tendency | c57/tend | 1 | 是 | claude-haiku-5-5 | 1327 | end | 442 | 10 | 0 | 527 | 11 |  |
| 115 | #31 | relate | c57/relate | 1 |  | claude-haiku-5-5 | 2396 | end | 504 | 173 | 0 | 535 | 41 |  |
| 116 | #31 | narrate | c57/text | 1 | 是 | claude-haiku-5-5 | 9288 | end | 1413 | 1598 | 0 | 0 | 399 |  |
| 117 | #31 | narrate | c58/text | 1 |  | claude-haiku-5-5 | 3956 | end | 747 | 506 | 0 | 0 | 162 |  |
| 118 | #32 | narrate | c59/text | 1 |  | claude-haiku-5-5 | 5173 | end | 785 | 705 | 0 | 0 | 262 |  |
| 119 | #32 | narrate | c60/text | 1 |  | claude-haiku-5-5 | 5686 | end | 1959 | 803 | 0 | 0 | 233 |  |
| 120 | #32 | narrate | / | 1 |  | claude-haiku-5-5 | 8830 | end | 689 | 1470 | 0 | 0 | 374 |  |
| 121 | #32 | narrate | c61/text | 1 |  | claude-haiku-5-5 | 6211 | end | 993 | 809 | 0 | 0 | 304 |  |
| 122 | #32 | scene_gate | c62/gate | 1 | 是 | claude-haiku-5-5 | 3573 | end | 837 | 521 | 927 | 0 | 139 |  |
| 123 | #32 | narrate | c62/text | 1 | 是 | claude-haiku-5-5 | 5697 | end | 911 | 753 | 0 | 0 | 280 |  |
| 124 | #32 | sex_record | c63/sex | 1 | 是 | claude-haiku-5-5 | 3273 | end | 596 | 294 | 638 | 0 | 86 |  |
| 125 | #32 | sink | c63/sink | 1 | 是 | claude-haiku-5-5 | 3439 | end | 592 | 419 | 601 | 0 | 96 |  |
| 126 | #32 | tendency | c63/tend | 1 | 是 | claude-haiku-5-5 | 1151 | end | 430 | 10 | 527 | 0 | 11 |  |
| 127 | #32 | relate | c63/relate | 1 |  | claude-haiku-5-5 | 1777 | end | 439 | 135 | 535 | 0 | 41 |  |
| 128 | #32 | sex_record | c63/sex | 2 | 是 | claude-haiku-5-5 | 3091 | end | 633 | 347 | 638 | 0 | 96 |  |
| 129 | #32 | narrate | c63/text | 1 | 是 | claude-haiku-5-5 | 7168 | end | 1327 | 970 | 0 | 0 | 414 |  |
| 130 | #32 | narrate | c64/text | 1 |  | claude-haiku-5-5 | 2829 | end | 747 | 271 | 0 | 0 | 244 |  |
| 131 | #33 | judge | c65/judge | 1 |  | claude-haiku-5-5 | 3591 | end | 498 | 361 | 570 | 0 | 223 |  |
| 132 | #33 | reward | c65/reward | 1 |  | claude-haiku-5-5 | 3292 | end | 2310 | 330 | 0 | 0 | 15 |  |
| 133 | #33 | narrate | c65/text | 1 |  | claude-haiku-5-5 | 7577 | end | 1001 | 1063 | 0 | 0 | 534 |  |
| 134 | #33 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6554 | end | 1141 | 1218 | 583 | 0 | 351 |  |
| 135 | #34 | judge | c66/judge | 1 |  | claude-haiku-5-5 | 3625 | end | 482 | 399 | 570 | 0 | 194 |  |
| 136 | #34 | reward | c66/reward | 1 |  | claude-haiku-5-5 | 3104 | end | 2314 | 457 | 0 | 0 | 107 |  |
| 137 | #34 | narrate | c66/text | 1 |  | claude-haiku-5-5 | 6118 | end | 967 | 928 | 0 | 0 | 370 |  |
| 138 | #35 | judge | c67/judge | 1 |  | claude-haiku-5-5 | 1373 | end | 476 | 140 | 570 | 0 | 194 |  |
| 139 | #35 | reward | c67/reward | 1 |  | claude-haiku-5-5 | 2641 | end | 2246 | 196 | 0 | 0 | 15 |  |
| 140 | #35 | narrate | c67/text | 1 |  | claude-haiku-5-5 | 5646 | end | 899 | 768 | 0 | 0 | 379 |  |
| 141 | #36 | judge | c68/judge | 1 |  | claude-haiku-5-5 | 2973 | end | 481 | 382 | 570 | 0 | 224 |  |
| 142 | #36 | reward | c68/reward | 1 |  | claude-haiku-5-5 | 2993 | end | 2302 | 366 | 0 | 0 | 148 |  |
| 143 | #36 | narrate | c68/text | 1 |  | claude-haiku-5-5 | 6567 | end | 997 | 1003 | 0 | 0 | 387 |  |
| 144 | #36 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 4352 | end | 1139 | 454 | 583 | 0 | 407 |  |
| 145 | #36 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 3235 | end | 1168 | 403 | 583 | 0 | 379 |  |
| 146 | #37 | judge | c69/judge | 1 |  | claude-haiku-5-5 | 2544 | end | 479 | 301 | 570 | 0 | 182 |  |
| 147 | #37 | reward | c69/reward | 1 |  | claude-haiku-5-5 | 3992 | end | 2290 | 312 | 0 | 0 | 99 |  |
| 148 | #37 | narrate | c69/text | 1 |  | claude-haiku-5-5 | 5970 | end | 969 | 844 | 0 | 0 | 331 |  |
| 149 | #38 | judge | c70/judge | 1 |  | claude-haiku-5-5 | 2357 | end | 483 | 235 | 570 | 0 | 270 |  |
| 150 | #38 | reward | c70/reward | 1 |  | claude-haiku-5-5 | 3175 | end | 2408 | 614 | 0 | 0 | 354 |  |
| 151 | #38 | narrate | c70/text | 1 |  | claude-haiku-5-5 | 7653 | end | 1219 | 949 | 0 | 0 | 514 |  |
| 152 | #38 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3813 | end | 1149 | 398 | 583 | 0 | 348 |  |
| 153 | #39 | judge | c71/judge | 1 |  | claude-haiku-5-5 | 1527 | end | 481 | 171 | 570 | 0 | 221 |  |
| 154 | #39 | reward | c71/reward | 1 |  | claude-haiku-5-5 | 3039 | end | 2312 | 264 | 0 | 0 | 15 |  |
| 155 | #39 | narrate | c71/text | 1 |  | claude-haiku-5-5 | 6689 | end | 965 | 932 | 0 | 0 | 378 |  |
| 156 | #40 | judge | c72/judge | 1 |  | claude-haiku-5-5 | 1565 | end | 472 | 171 | 570 | 0 | 216 |  |
| 157 | #40 | reward | c72/reward | 1 |  | claude-haiku-5-5 | 2464 | end | 2304 | 210 | 0 | 0 | 15 |  |
| 158 | #40 | narrate | c72/text | 1 |  | claude-haiku-5-5 | 5243 | end | 957 | 770 | 0 | 0 | 333 |  |
| 159 | #41 | judge | c73/judge | 1 |  | claude-haiku-5-5 | 1305 | end | 486 | 161 | 570 | 0 | 211 |  |
| 160 | #41 | reward | c73/reward | 1 |  | claude-haiku-5-5 | 2350 | end | 2298 | 219 | 0 | 0 | 15 |  |
| 161 | #41 | narrate | c73/text | 1 |  | claude-haiku-5-5 | 7381 | end | 951 | 989 | 0 | 0 | 294 |  |
| 162 | #42 | judge | c74/judge | 1 |  | claude-haiku-5-5 | 2271 | end | 473 | 165 | 570 | 0 | 225 |  |
| 163 | #42 | reward | c74/reward | 1 |  | claude-haiku-5-5 | 3812 | end | 2234 | 435 | 0 | 0 | 140 |  |
| 164 | #42 | narrate | c74/text | 1 |  | claude-haiku-5-5 | 7769 | end | 887 | 1080 | 0 | 0 | 269 |  |
| 165 | #43 | judge | c75/judge | 1 |  | claude-haiku-5-5 | 2102 | end | 482 | 254 | 570 | 0 | 280 |  |
| 166 | #43 | reward | c75/reward | 1 |  | claude-haiku-5-5 | 3726 | end | 2372 | 360 | 0 | 0 | 15 |  |
| 167 | #43 | narrate | c75/text | 1 |  | claude-haiku-5-5 | 6722 | end | 1025 | 1014 | 0 | 0 | 435 |  |
| 168 | #44 | judge | c76/judge | 1 |  | claude-haiku-5-5 | 2667 | end | 493 | 273 | 570 | 0 | 171 |  |
| 169 | #44 | judge | c76/judge | 2 |  | claude-haiku-5-5 | 2244 | end | 548 | 313 | 570 | 0 | 213 |  |
| 170 | #44 | reward | c76/reward | 1 |  | claude-haiku-5-5 | 2161 | end | 2272 | 139 | 0 | 0 | 105 |  |
| 171 | #44 | narrate | c76/text | 1 |  | claude-haiku-5-5 | 5324 | end | 955 | 688 | 0 | 0 | 284 |  |
| 172 | #45 | narrate | c77/text | 1 |  | claude-haiku-5-5 | 4496 | end | 785 | 607 | 0 | 0 | 262 |  |
| 173 | #45 | narrate | / | 1 |  | claude-haiku-5-5 | 17564 | end | 1331 | 1619 | 0 | 0 | 207 |  |
| 174 | #45 | narrate | / | 1 |  | claude-haiku-5-5 | 12438 | end | 1005 | 1068 | 0 | 0 | 160 |  |
| 175 | #45 | narrate | / | 1 |  | claude-haiku-5-5 | 9510 | end | 1253 | 916 | 0 | 0 | 140 |  |
| 176 | #45 | narrate | / | 1 |  | claude-haiku-5-5 | 8753 | end | 1121 | 1355 | 0 | 0 | 192 |  |
| 177 | #45 | narrate | c78/text | 1 |  | claude-haiku-5-5 | 4876 | end | 3483 | 734 | 0 | 0 | 117 |  |
| 178 | #45 | narrate | / | 1 |  | claude-haiku-5-5 | 8195 | end | 689 | 1412 | 0 | 0 | 357 |  |
| 179 | #45 | narrate | c79/text | 1 |  | claude-haiku-5-5 | 7224 | end | 993 | 949 | 0 | 0 | 429 |  |
| 180 | #45 | scene_gate | c80/gate | 1 | 是 | claude-haiku-5-5 | 1938 | end | 833 | 120 | 927 | 0 | 147 |  |
| 181 | #45 | narrate | c80/text | 1 | 是 | claude-haiku-5-5 | 6322 | end | 903 | 914 | 0 | 0 | 347 |  |
| 182 | #45 | sex_record | c81/sex | 1 | 是 | claude-haiku-5-5 | 1460 | end | 576 | 84 | 638 | 0 | 102 |  |
| 183 | #45 | sink | c81/sink | 1 | 是 | claude-haiku-5-5 | 4036 | end | 574 | 410 | 601 | 0 | 95 |  |
| 184 | #45 | tendency | c81/tend | 1 | 是 | claude-haiku-5-5 | 926 | end | 414 | 10 | 527 | 0 | 11 |  |
| 185 | #45 | relate | c81/relate | 1 |  | claude-haiku-5-5 | 2451 | end | 433 | 107 | 535 | 0 | 41 |  |
| 186 | #45 | narrate | c81/text | 1 | 是 | claude-haiku-5-5 | 9579 | end | 1311 | 1642 | 0 | 0 | 432 |  |
| 187 | #45 | narrate | c82/text | 1 |  | claude-haiku-5-5 | 2798 | end | 747 | 279 | 0 | 0 | 249 |  |
| 188 | #46 | judge | c83/judge | 1 |  | claude-haiku-5-5 | 1490 | end | 482 | 180 | 570 | 0 | 220 |  |
| 189 | #46 | reward | c83/reward | 1 |  | claude-haiku-5-5 | 3240 | end | 2260 | 405 | 0 | 0 | 208 |  |
| 190 | #46 | narrate | c83/text | 1 |  | claude-haiku-5-5 | 7875 | end | 925 | 1021 | 0 | 0 | 603 |  |
| 191 | #47 | judge | c84/judge | 1 |  | claude-haiku-5-5 | 2247 | end | 476 | 172 | 570 | 0 | 218 |  |
| 192 | #47 | reward | c84/reward | 1 |  | claude-haiku-5-5 | 3906 | end | 2306 | 239 | 0 | 0 | 15 |  |
| 193 | #47 | narrate | c84/text | 1 |  | claude-haiku-5-5 | 6186 | end | 959 | 933 | 0 | 0 | 338 |  |
| 194 | #48 | judge | c85/judge | 1 |  | claude-haiku-5-5 | 3007 | end | 476 | 378 | 570 | 0 | 187 |  |
| 195 | #48 | reward | c85/reward | 1 |  | claude-haiku-5-5 | 3404 | end | 2332 | 331 | 0 | 0 | 104 |  |
| 196 | #48 | narrate | c85/text | 1 |  | claude-haiku-5-5 | 5469 | end | 1015 | 768 | 0 | 0 | 304 |  |
| 197 | #49 | judge | c86/judge | 1 |  | claude-haiku-5-5 | 4219 | end | 473 | 366 | 570 | 0 | 147 |  |
| 198 | #49 | reward | c86/reward | 1 |  | claude-haiku-5-5 | 2700 | end | 2228 | 211 | 0 | 0 | 15 |  |
| 199 | #49 | narrate | c86/text | 1 |  | claude-haiku-5-5 | 5671 | end | 881 | 733 | 0 | 0 | 332 |  |
| 200 | #50 | judge | c87/judge | 1 |  | claude-haiku-5-5 | 2007 | end | 472 | 160 | 570 | 0 | 215 |  |
| 201 | #50 | reward | c87/reward | 1 |  | claude-haiku-5-5 | 3323 | end | 2234 | 329 | 0 | 0 | 144 |  |
| 202 | #50 | narrate | c87/text | 1 |  | claude-haiku-5-5 | 6122 | end | 887 | 824 | 0 | 0 | 337 |  |
| 203 | #51 | narrate | c88/text | 1 |  | claude-haiku-5-5 | 5725 | end | 785 | 796 | 0 | 0 | 276 |  |
| 204 | #51 | narrate | c89/text | 1 |  | claude-haiku-5-5 | 7114 | end | 2073 | 925 | 0 | 0 | 464 |  |
| 205 | #51 | narrate | / | 1 |  | claude-haiku-5-5 | 5487 | end | 757 | 799 | 0 | 0 | 302 |  |
| 206 | #51 | narrate | c90/text | 1 |  | claude-haiku-5-5 | 2600 | end | 893 | 246 | 0 | 0 | 210 |  |
| 207 | #51 | scene_gate | c91/gate | 1 | 是 | claude-haiku-5-5 | 1028 | end | 904 | 143 | 927 | 0 | 182 |  |
| 208 | #51 | narrate | c91/text | 1 | 是 | claude-haiku-5-5 | 6371 | end | 905 | 944 | 0 | 0 | 377 |  |
| 209 | #51 | reward | c92/reward | 1 |  | claude-haiku-5-5 | 1869 | end | 2370 | 122 | 0 | 0 | 15 |  |
| 210 | #51 | sex_record | c92/sex | 1 | 是 | claude-haiku-5-5 | 1774 | end | 642 | 75 | 638 | 0 | 94 |  |
| 211 | #51 | sink | c92/sink | 1 | 是 | claude-haiku-5-5 | 4351 | end | 589 | 463 | 601 | 0 | 87 |  |
| 212 | #51 | tendency | c92/tend | 1 | 是 | claude-haiku-5-5 | 1171 | end | 426 | 10 | 527 | 0 | 11 |  |
| 213 | #51 | relate | c92/relate | 1 |  | claude-haiku-5-5 | 2436 | end | 501 | 176 | 535 | 0 | 41 |  |
| 214 | #51 | sex_record | c92/sex | 2 | 是 | claude-haiku-5-5 | 3536 | end | 680 | 451 | 638 | 0 | 98 |  |
| 215 | #51 | narrate | c92/text | 1 | 是 | claude-haiku-5-5 | 8487 | end | 1421 | 1348 | 0 | 0 | 383 |  |
| 216 | #51 | narrate | c93/text | 1 |  | claude-haiku-5-5 | 2957 | end | 747 | 288 | 0 | 0 | 249 |  |
| 217 | #52 | judge | c94/judge | 1 |  | claude-haiku-5-5 | 4033 | end | 487 | 376 | 570 | 0 | 165 |  |
| 218 | #52 | reward | c94/reward | 1 |  | claude-haiku-5-5 | 3080 | end | 2252 | 258 | 0 | 0 | 15 |  |
| 219 | #52 | narrate | c94/text | 1 |  | claude-haiku-5-5 | 5479 | end | 905 | 724 | 0 | 0 | 322 |  |
| 220 | #53 | narrate | c95/text | 1 |  | claude-haiku-5-5 | 4210 | end | 785 | 568 | 0 | 0 | 179 |  |
| 221 | #53 | narrate | / | 1 |  | claude-haiku-5-5 | 7238 | end | 1153 | 861 | 0 | 0 | 158 |  |
| 222 | #53 | narrate | c96/text | 1 |  | claude-haiku-5-5 | 6673 | end | 2311 | 877 | 0 | 0 | 403 |  |
| 223 | #53 | narrate | / | 1 |  | claude-haiku-5-5 | 6771 | end | 757 | 864 | 0 | 0 | 400 |  |
| 224 | #53 | narrate | c97/text | 1 |  | claude-haiku-5-5 | 5680 | end | 945 | 609 | 0 | 0 | 268 |  |
| 225 | #53 | scene_gate | c98/gate | 1 | 是 | claude-haiku-5-5 | 1107 | end | 876 | 125 | 927 | 0 | 159 |  |
| 226 | #53 | narrate | c98/text | 1 | 是 | claude-haiku-5-5 | 6944 | end | 913 | 1114 | 0 | 0 | 300 |  |
| 227 | #53 | reward | c99/reward | 1 |  | claude-haiku-5-5 | 1415 | end | 2366 | 93 | 0 | 0 | 15 |  |
| 228 | #53 | sex_record | c99/sex | 1 | 是 | claude-haiku-5-5 | 4539 | end | 626 | 602 | 638 | 0 | 87 |  |
| 229 | #53 | sink | c99/sink | 1 | 是 | claude-haiku-5-5 | 3320 | end | 579 | 349 | 601 | 0 | 89 |  |
| 230 | #53 | tendency | c99/tend | 1 | 是 | claude-haiku-5-5 | 952 | end | 418 | 10 | 527 | 0 | 11 |  |
| 231 | #53 | relate | c99/relate | 1 |  | claude-haiku-5-5 | 2419 | end | 495 | 171 | 535 | 0 | 41 |  |
| 232 | #53 | sex_record | c99/sex | 2 | 是 | claude-haiku-5-5 | 3907 | end | 671 | 483 | 638 | 0 | 95 |  |
| 233 | #53 | narrate | c99/text | 1 | 是 | claude-haiku-5-5 | 11783 | end | 1395 | 1982 | 0 | 0 | 646 |  |
| 234 | #53 | narrate | c100/text | 1 |  | claude-haiku-5-5 | 3222 | end | 747 | 465 | 0 | 0 | 152 |  |
| 235 | #54 | judge | c101/judge | 1 |  | claude-haiku-5-5 | 3463 | end | 479 | 374 | 570 | 0 | 235 |  |
| 236 | #54 | reward | c101/reward | 1 |  | claude-haiku-5-5 | 3698 | end | 2350 | 804 | 0 | 0 | 557 |  |
| 237 | #54 | narrate | c101/text | 1 |  | claude-haiku-5-5 | 8079 | end | 1063 | 1146 | 0 | 0 | 473 |  |
| 238 | #55 | judge | c102/judge | 1 |  | claude-haiku-5-5 | 3151 | end | 481 | 480 | 570 | 0 | 255 |  |
| 239 | #55 | reward | c102/reward | 1 |  | claude-haiku-5-5 | 2733 | end | 2414 | 373 | 0 | 0 | 221 |  |
| 240 | #55 | narrate | c102/text | 1 |  | claude-haiku-5-5 | 5250 | end | 1097 | 777 | 0 | 0 | 271 |  |
| 241 | #56 | judge | c103/judge | 1 |  | claude-haiku-5-5 | 3013 | end | 494 | 460 | 570 | 0 | 189 |  |
| 242 | #56 | reward | c103/reward | 1 |  | claude-haiku-5-5 | 3218 | end | 2352 | 239 | 0 | 0 | 15 |  |
| 243 | #56 | narrate | c103/text | 1 |  | claude-haiku-5-5 | 5226 | end | 1005 | 785 | 0 | 0 | 294 |  |
| 244 | #57 | judge | c104/judge | 1 |  | claude-haiku-5-5 | 2928 | end | 488 | 351 | 570 | 0 | 184 |  |
| 245 | #57 | reward | c104/reward | 1 |  | claude-haiku-5-5 | 2918 | end | 2282 | 467 | 0 | 0 | 132 |  |
| 246 | #57 | narrate | c104/text | 1 |  | claude-haiku-5-5 | 3968 | end | 995 | 588 | 0 | 0 | 203 |  |
| 247 | #58 | judge | c105/judge | 1 |  | claude-haiku-5-5 | 2865 | end | 490 | 317 | 570 | 0 | 168 |  |
| 248 | #58 | reward | c105/reward | 1 |  | claude-haiku-5-5 | 3133 | end | 2302 | 351 | 0 | 0 | 15 |  |
| 249 | #58 | narrate | c105/text | 1 |  | claude-haiku-5-5 | 6692 | end | 955 | 987 | 0 | 0 | 217 |  |
| 250 | #59 | judge | c106/judge | 1 |  | claude-haiku-5-5 | 3041 | end | 487 | 379 | 570 | 0 | 176 |  |
| 251 | #59 | reward | c106/reward | 1 |  | claude-haiku-5-5 | 2737 | end | 2248 | 265 | 0 | 0 | 15 |  |
| 252 | #59 | narrate | c106/text | 1 |  | claude-haiku-5-5 | 4951 | end | 901 | 755 | 0 | 0 | 146 |  |
| 253 | #60 | judge | c107/judge | 1 |  | claude-haiku-5-5 | 2915 | end | 488 | 322 | 570 | 0 | 212 |  |
| 254 | #60 | reward | c107/reward | 1 |  | claude-haiku-5-5 | 3935 | end | 2282 | 677 | 0 | 0 | 273 |  |
| 255 | #60 | narrate | c107/text | 1 |  | claude-haiku-5-5 | 5931 | end | 987 | 946 | 0 | 0 | 353 |  |
| 256 | #61 | judge | c108/judge | 1 |  | claude-haiku-5-5 | 3157 | end | 476 | 450 | 570 | 0 | 211 |  |
| 257 | #61 | reward | c108/reward | 1 |  | claude-haiku-5-5 | 2886 | end | 2362 | 361 | 0 | 0 | 15 |  |
| 258 | #61 | narrate | c108/text | 1 |  | claude-haiku-5-5 | 7265 | end | 1015 | 1079 | 0 | 0 | 455 |  |
| 259 | #62 | judge | c109/judge | 1 |  | claude-haiku-5-5 | 2226 | end | 475 | 201 | 570 | 0 | 246 |  |
| 260 | #62 | reward | c109/reward | 1 |  | claude-haiku-5-5 | 3571 | end | 2298 | 400 | 0 | 0 | 144 |  |
| 261 | #62 | narrate | c109/text | 1 |  | claude-haiku-5-5 | 4232 | end | 951 | 684 | 0 | 0 | 171 |  |
| 262 | #63 | judge | c110/judge | 1 |  | claude-haiku-5-5 | 3274 | end | 495 | 475 | 570 | 0 | 239 |  |
| 263 | #63 | reward | c110/reward | 1 |  | claude-haiku-5-5 | 2682 | end | 2340 | 444 | 0 | 0 | 178 |  |
| 264 | #63 | narrate | c110/text | 1 |  | claude-haiku-5-5 | 8845 | end | 1011 | 1243 | 0 | 0 | 629 |  |
| 265 | #64 | judge | c111/judge | 1 |  | claude-haiku-5-5 | 2390 | end | 468 | 189 | 570 | 0 | 239 |  |
| 266 | #64 | reward | c111/reward | 1 |  | claude-haiku-5-5 | 3560 | end | 2258 | 503 | 0 | 0 | 151 |  |
| 267 | #64 | narrate | c111/text | 1 |  | claude-haiku-5-5 | 7400 | end | 1025 | 1002 | 0 | 0 | 520 |  |
| 268 | #64 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7808 | end | 1137 | 1475 | 583 | 0 | 403 |  |
| 269 | #65 | judge | c112/judge | 1 |  | claude-haiku-5-5 | 5971 | end | 488 | 433 | 570 | 0 | 251 |  |
| 270 | #65 | reward | c112/reward | 1 |  | claude-haiku-5-5 | 3640 | end | 2358 | 573 | 0 | 0 | 231 |  |
| 271 | #65 | narrate | c112/text | 1 |  | claude-haiku-5-5 | 4075 | end | 1093 | 569 | 0 | 0 | 208 |  |
| 272 | #66 | judge | c113/judge | 1 |  | claude-haiku-5-5 | 3773 | end | 498 | 438 | 570 | 0 | 193 |  |
| 273 | #66 | reward | c113/reward | 1 |  | claude-haiku-5-5 | 3240 | end | 2332 | 392 | 0 | 0 | 15 |  |
| 274 | #66 | narrate | c113/text | 1 |  | claude-haiku-5-5 | 6691 | end | 1007 | 931 | 0 | 0 | 421 |  |
| 275 | #66 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 4029 | end | 1124 | 493 | 583 | 0 | 443 |  |
| 276 | #66 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 6347 | end | 1153 | 1062 | 583 | 0 | 337 |  |
| 277 | #67 | judge | c114/judge | 1 |  | claude-haiku-5-5 | 1965 | end | 483 | 162 | 570 | 0 | 208 |  |
| 278 | #67 | reward | c114/reward | 1 |  | claude-haiku-5-5 | 2591 | end | 2296 | 240 | 0 | 0 | 15 |  |
| 279 | #67 | narrate | c114/text | 1 |  | claude-haiku-5-5 | 5269 | end | 949 | 762 | 0 | 0 | 260 |  |
| 280 | #68 | judge | c115/judge | 1 |  | claude-haiku-5-5 | 3226 | end | 482 | 336 | 570 | 0 | 208 |  |
| 281 | #68 | reward | c115/reward | 1 |  | claude-haiku-5-5 | 3510 | end | 2322 | 526 | 0 | 0 | 325 |  |
| 282 | #68 | narrate | c115/text | 1 |  | claude-haiku-5-5 | 6019 | end | 1001 | 921 | 0 | 0 | 259 |  |
| 283 | #69 | judge | c116/judge | 1 |  | claude-haiku-5-5 | 2119 | end | 478 | 168 | 570 | 0 | 203 |  |
| 284 | #69 | reward | c116/reward | 1 |  | claude-haiku-5-5 | 3867 | end | 2284 | 498 | 0 | 0 | 152 |  |
| 285 | #69 | narrate | c116/text | 1 |  | claude-haiku-5-5 | 5263 | end | 937 | 826 | 0 | 0 | 190 |  |
| 286 | #71 | judge | c117/judge | 1 |  | claude-haiku-5-5 | 1964 | end | 487 | 146 | 570 | 0 | 194 |  |
| 287 | #71 | reward | c117/reward | 1 |  | claude-haiku-5-5 | 2507 | end | 2268 | 211 | 0 | 0 | 15 |  |
| 288 | #71 | narrate | c117/text | 1 |  | claude-haiku-5-5 | 6421 | end | 921 | 1002 | 0 | 0 | 377 |  |
| 289 | #72 | judge | c118/judge | 1 |  | claude-haiku-5-5 | 3253 | end | 498 | 369 | 570 | 0 | 208 |  |
| 290 | #72 | reward | c118/reward | 1 |  | claude-haiku-5-5 | 3540 | end | 2292 | 472 | 0 | 0 | 139 |  |
| 291 | #72 | narrate | c118/text | 1 |  | claude-haiku-5-5 | 5579 | end | 1057 | 856 | 0 | 0 | 381 |  |
| 292 | #72 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6644 | end | 1103 | 1216 | 583 | 0 | 334 |  |
| 293 | #73 | narrate | c119/text | 1 |  | claude-haiku-5-5 | 5040 | end | 785 | 684 | 0 | 0 | 274 |  |
| 294 | #73 | narrate | / | 1 |  | claude-haiku-5-5 | 17785 | end | 1427 | 1031 | 0 | 0 | 194 |  |
| 295 | #73 | narrate | / | 1 |  | claude-haiku-5-5 | 16433 | end | 1161 | 1274 | 0 | 0 | 197 |  |
| 296 | #73 | narrate | / | 1 |  | claude-haiku-5-5 | 12350 | end | 1309 | 1178 | 0 | 0 | 192 |  |
| 297 | #73 | narrate | / | 1 |  | claude-haiku-5-5 | 7208 | end | 1161 | 1276 | 0 | 0 | 206 |  |
| 298 | #73 | narrate | c120/text | 1 |  | claude-haiku-5-5 | 5101 | end | 3661 | 699 | 0 | 0 | 209 |  |
| 299 | #73 | narrate | / | 1 |  | claude-haiku-5-5 | 6163 | end | 757 | 912 | 0 | 0 | 368 |  |
| 300 | #73 | narrate | c121/text | 1 |  | claude-haiku-5-5 | 4302 | end | 945 | 580 | 0 | 0 | 256 |  |
| 301 | #73 | scene_gate | c122/gate | 1 | 是 | claude-haiku-5-5 | 1667 | end | 898 | 122 | 927 | 0 | 166 |  |
| 302 | #73 | narrate | c122/text | 1 | 是 | claude-haiku-5-5 | 6327 | end | 905 | 909 | 0 | 0 | 366 |  |
| 303 | #73 | reward | c123/reward | 1 |  | claude-haiku-5-5 | 1494 | end | 2366 | 98 | 0 | 0 | 15 |  |
| 304 | #73 | sex_record | c123/sex | 1 | 是 | claude-haiku-5-5 | 5039 | end | 626 | 584 | 638 | 0 | 95 |  |
| 305 | #73 | sink | c123/sink | 1 | 是 | claude-haiku-5-5 | 3836 | end | 579 | 358 | 601 | 0 | 86 |  |
| 306 | #73 | tendency | c123/tend | 1 | 是 | claude-haiku-5-5 | 833 | end | 418 | 10 | 527 | 0 | 11 |  |
| 307 | #73 | relate | c123/relate | 1 |  | claude-haiku-5-5 | 2146 | end | 495 | 147 | 535 | 0 | 41 |  |
| 308 | #73 | sex_record | c123/sex | 2 | 是 | claude-haiku-5-5 | 4201 | end | 671 | 514 | 638 | 0 | 93 |  |
| 309 | #73 | narrate | c123/text | 1 | 是 | claude-haiku-5-5 | 8824 | end | 1339 | 1185 | 0 | 0 | 556 |  |
| 310 | #73 | narrate | c124/text | 1 |  | claude-haiku-5-5 | 2361 | end | 747 | 363 | 0 | 0 | 110 |  |
| 311 | #74 | judge | c125/judge | 1 |  | claude-haiku-5-5 | 3763 | end | 470 | 422 | 570 | 0 | 220 |  |
| 312 | #74 | reward | c125/reward | 1 |  | claude-haiku-5-5 | 3360 | end | 2272 | 478 | 0 | 0 | 132 |  |
| 313 | #74 | narrate | c125/text | 1 |  | claude-haiku-5-5 | 7074 | end | 961 | 1030 | 0 | 0 | 431 |  |
| 314 | #74 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6156 | end | 1123 | 1127 | 583 | 0 | 337 |  |
| 315 | #75 | judge | c126/judge | 1 |  | claude-haiku-5-5 | 3124 | end | 473 | 397 | 570 | 0 | 161 |  |
| 316 | #75 | reward | c126/reward | 1 |  | claude-haiku-5-5 | 3243 | end | 2226 | 250 | 0 | 0 | 101 |  |
| 317 | #75 | narrate | c126/text | 1 |  | claude-haiku-5-5 | 3125 | end | 909 | 353 | 0 | 0 | 291 |  |
| 318 | #76 | judge | c127/judge | 1 |  | claude-haiku-5-5 | 2200 | end | 476 | 276 | 570 | 0 | 165 |  |
| 319 | #76 | reward | c127/reward | 1 |  | claude-haiku-5-5 | 3680 | end | 2276 | 469 | 0 | 0 | 15 |  |
| 320 | #76 | narrate | c127/text | 1 |  | claude-haiku-5-5 | 6129 | end | 929 | 864 | 0 | 0 | 320 |  |
| 321 | #77 | judge | c128/judge | 1 |  | claude-haiku-5-5 | 3881 | end | 483 | 416 | 570 | 0 | 187 |  |
| 322 | #77 | reward | c128/reward | 1 |  | claude-haiku-5-5 | 3154 | end | 2334 | 464 | 0 | 0 | 144 |  |
| 323 | #77 | narrate | c128/text | 1 |  | claude-haiku-5-5 | 5350 | end | 987 | 725 | 0 | 0 | 165 |  |
| 324 | #78 | judge | c129/judge | 1 |  | claude-haiku-5-5 | 6119 | end | 496 | 302 | 570 | 0 | 191 |  |
| 325 | #78 | reward | c129/reward | 1 |  | claude-haiku-5-5 | 3168 | end | 2296 | 380 | 0 | 0 | 140 |  |
| 326 | #78 | narrate | c129/text | 1 |  | claude-haiku-5-5 | 7296 | end | 949 | 1024 | 0 | 0 | 390 |  |
| 327 | #79 | narrate | c130/text | 1 |  | claude-haiku-5-5 | 4165 | end | 785 | 654 | 0 | 0 | 244 |  |
| 328 | #79 | narrate | c131/text | 1 |  | claude-haiku-5-5 | 7566 | end | 2057 | 943 | 0 | 0 | 349 |  |
| 329 | #79 | narrate | / | 1 |  | claude-haiku-5-5 | 6562 | end | 757 | 894 | 0 | 0 | 364 |  |
| 330 | #79 | narrate | c132/text | 1 |  | claude-haiku-5-5 | 4853 | end | 937 | 735 | 0 | 0 | 278 |  |
| 331 | #79 | scene_gate | c133/gate | 1 | 是 | claude-haiku-5-5 | 1312 | end | 886 | 109 | 927 | 0 | 143 |  |
| 332 | #79 | narrate | c133/text | 1 | 是 | claude-haiku-5-5 | 5305 | end | 905 | 793 | 0 | 0 | 302 |  |
| 333 | #79 | sex_record | c134/sex | 1 | 是 | claude-haiku-5-5 | 3976 | end | 630 | 521 | 638 | 0 | 92 |  |
| 334 | #79 | sink | c134/sink | 1 | 是 | claude-haiku-5-5 | 1525 | end | 579 | 101 | 601 | 0 | 106 |  |
| 335 | #79 | tendency | c134/tend | 1 | 是 | claude-haiku-5-5 | 573 | end | 418 | 10 | 527 | 0 | 11 |  |
| 336 | #79 | relate | c134/relate | 1 |  | claude-haiku-5-5 | 2644 | end | 436 | 107 | 535 | 0 | 41 |  |
| 337 | #79 | sex_record | c134/sex | 2 | 是 | claude-haiku-5-5 | 3731 | end | 668 | 439 | 638 | 0 | 90 |  |
| 338 | #79 | narrate | c134/text | 1 | 是 | claude-haiku-5-5 | 4823 | end | 1299 | 455 | 0 | 0 | 395 |  |
| 339 | #79 | narrate | c135/text | 1 |  | claude-haiku-5-5 | 2571 | end | 747 | 219 | 0 | 0 | 201 |  |
| 340 | #80 | judge | c136/judge | 1 |  | claude-haiku-5-5 | 3302 | end | 497 | 393 | 570 | 0 | 205 |  |
| 341 | #80 | reward | c136/reward | 1 |  | claude-haiku-5-5 | 3438 | end | 2350 | 344 | 0 | 0 | 112 |  |
| 342 | #80 | narrate | c136/text | 1 |  | claude-haiku-5-5 | 6414 | end | 1003 | 906 | 0 | 0 | 368 |  |
| 343 | #81 | judge | c137/judge | 1 |  | claude-haiku-5-5 | 1468 | end | 496 | 182 | 570 | 0 | 238 |  |
| 344 | #81 | reward | c137/reward | 1 |  | claude-haiku-5-5 | 3154 | end | 2306 | 336 | 0 | 0 | 111 |  |
| 345 | #81 | narrate | c137/text | 1 |  | claude-haiku-5-5 | 6463 | end | 959 | 874 | 0 | 0 | 355 |  |
| 346 | #82 | narrate | c138/text | 1 |  | claude-haiku-5-5 | 4596 | end | 785 | 596 | 0 | 0 | 243 |  |
| 347 | #82 | narrate | c139/text | 1 |  | claude-haiku-5-5 | 6825 | end | 1631 | 828 | 0 | 0 | 367 |  |
| 348 | #82 | narrate | / | 1 |  | claude-haiku-5-5 | 9273 | end | 757 | 1321 | 0 | 0 | 309 |  |
| 349 | #82 | narrate | c140/text | 1 |  | claude-haiku-5-5 | 6304 | end | 899 | 877 | 0 | 0 | 296 |  |
| 350 | #82 | scene_gate | c141/gate | 1 | 是 | claude-haiku-5-5 | 1109 | end | 890 | 129 | 927 | 0 | 163 |  |
| 351 | #82 | narrate | c141/text | 1 | 是 | claude-haiku-5-5 | 6459 | end | 913 | 916 | 0 | 0 | 336 |  |
| 352 | #82 | reward | c142/reward | 1 |  | claude-haiku-5-5 | 1620 | end | 2370 | 119 | 0 | 0 | 15 |  |
| 353 | #82 | sex_record | c142/sex | 1 | 是 | claude-haiku-5-5 | 3498 | end | 638 | 363 | 638 | 0 | 94 |  |
| 354 | #82 | sink | c142/sink | 1 | 是 | claude-haiku-5-5 | 3524 | end | 589 | 465 | 601 | 0 | 89 |  |
| 355 | #82 | tendency | c142/tend | 1 | 是 | claude-haiku-5-5 | 665 | end | 426 | 10 | 527 | 0 | 11 |  |
| 356 | #82 | relate | c142/relate | 1 |  | claude-haiku-5-5 | 2938 | end | 501 | 211 | 535 | 0 | 41 |  |
| 357 | #82 | narrate | c142/text | 1 | 是 | claude-haiku-5-5 | 7759 | end | 1421 | 1160 | 0 | 0 | 474 |  |
| 358 | #82 | narrate | c143/text | 1 |  | claude-haiku-5-5 | 2966 | end | 747 | 382 | 0 | 0 | 177 |  |
| 359 | #83 | narrate | c144/text | 1 |  | claude-haiku-5-5 | 4528 | end | 785 | 595 | 0 | 0 | 199 |  |
| 360 | #83 | narrate | c145/text | 1 |  | claude-haiku-5-5 | 5891 | end | 2281 | 769 | 0 | 0 | 207 |  |
| 361 | #83 | narrate | / | 1 |  | claude-haiku-5-5 | 9208 | end | 689 | 1527 | 0 | 0 | 366 |  |
| 362 | #83 | narrate | c146/text | 1 |  | claude-haiku-5-5 | 5390 | end | 899 | 802 | 0 | 0 | 301 |  |
| 363 | #83 | scene_gate | c147/gate | 1 | 是 | claude-haiku-5-5 | 3324 | end | 838 | 370 | 927 | 0 | 150 |  |
| 364 | #83 | narrate | c147/text | 1 | 是 | claude-haiku-5-5 | 6203 | end | 911 | 916 | 0 | 0 | 261 |  |
| 365 | #83 | sex_record | c148/sex | 1 | 是 | claude-haiku-5-5 | 3168 | end | 594 | 300 | 638 | 0 | 95 |  |
| 366 | #83 | sink | c148/sink | 1 | 是 | claude-haiku-5-5 | 3890 | end | 589 | 503 | 601 | 0 | 118 |  |
| 367 | #83 | tendency | c148/tend | 1 | 是 | claude-haiku-5-5 | 940 | end | 426 | 10 | 527 | 0 | 11 |  |
| 368 | #83 | relate | c148/relate | 1 |  | claude-haiku-5-5 | 3325 | end | 442 | 198 | 535 | 0 | 41 |  |
| 369 | #83 | narrate | c148/text | 1 | 是 | claude-haiku-5-5 | 6729 | end | 1321 | 910 | 0 | 0 | 457 |  |
| 370 | #83 | narrate | c149/text | 1 |  | claude-haiku-5-5 | 3447 | end | 747 | 382 | 0 | 0 | 328 |  |
| 371 | #84 | judge | c150/judge | 1 |  | claude-haiku-5-5 | 1983 | end | 492 | 175 | 570 | 0 | 217 |  |
| 372 | #84 | reward | c150/reward | 1 |  | claude-haiku-5-5 | 2613 | end | 2332 | 200 | 0 | 0 | 15 |  |
| 373 | #84 | narrate | c150/text | 1 |  | claude-haiku-5-5 | 4942 | end | 985 | 770 | 0 | 0 | 201 |  |
| 374 | #85 | judge | c151/judge | 1 |  | claude-haiku-5-5 | 3240 | end | 489 | 369 | 570 | 0 | 172 |  |
| 375 | #85 | reward | c151/reward | 1 |  | claude-haiku-5-5 | 2657 | end | 2240 | 241 | 0 | 0 | 15 |  |
| 376 | #85 | narrate | c151/text | 1 |  | claude-haiku-5-5 | 4071 | end | 893 | 685 | 0 | 0 | 154 |  |
| 377 | #86 | narrate | c152/text | 1 |  | claude-haiku-5-5 | 5712 | end | 785 | 780 | 0 | 0 | 321 |  |
| 378 | #86 | narrate | c153/text | 1 |  | claude-haiku-5-5 | 6526 | end | 1613 | 829 | 0 | 0 | 381 |  |
| 379 | #86 | narrate | / | 1 |  | claude-haiku-5-5 | 9281 | end | 689 | 1566 | 0 | 0 | 451 |  |
| 380 | #86 | narrate | c154/text | 1 |  | claude-haiku-5-5 | 1995 | end | 899 | 199 | 0 | 0 | 179 |  |
| 381 | #86 | scene_gate | c155/gate | 1 | 是 | claude-haiku-5-5 | 1786 | end | 854 | 122 | 927 | 0 | 154 |  |
| 382 | #86 | narrate | c155/text | 1 | 是 | claude-haiku-5-5 | 6623 | end | 943 | 1118 | 0 | 0 | 260 |  |
| 383 | #86 | reward | c156/reward | 1 |  | claude-haiku-5-5 | 1844 | end | 2368 | 119 | 0 | 0 | 15 |  |
| 384 | #86 | sex_record | c156/sex | 1 | 是 | claude-haiku-5-5 | 3418 | end | 596 | 339 | 638 | 0 | 100 |  |
| 385 | #86 | sink | c156/sink | 1 | 是 | claude-haiku-5-5 | 4108 | end | 592 | 461 | 601 | 0 | 112 |  |
| 386 | #86 | tendency | c156/tend | 1 | 是 | claude-haiku-5-5 | 1179 | end | 430 | 10 | 527 | 0 | 11 |  |
| 387 | #86 | relate | c156/relate | 1 |  | claude-haiku-5-5 | 1897 | end | 498 | 146 | 535 | 0 | 41 |  |
| 388 | #86 | narrate | c156/text | 1 | 是 | claude-haiku-5-5 | 9482 | end | 1373 | 1585 | 0 | 0 | 363 |  |
| 389 | #86 | narrate | c157/text | 1 |  | claude-haiku-5-5 | 2562 | end | 747 | 267 | 0 | 0 | 232 |  |
| 390 | #87 | narrate | c158/text | 1 |  | claude-haiku-5-5 | 5184 | end | 785 | 677 | 0 | 0 | 328 |  |
| 391 | #87 | narrate | c159/text | 1 |  | claude-haiku-5-5 | 7944 | end | 2409 | 1102 | 0 | 0 | 421 |  |
| 392 | #87 | narrate | / | 1 |  | claude-haiku-5-5 | 6146 | end | 757 | 780 | 0 | 0 | 346 |  |
| 393 | #87 | narrate | c160/text | 1 |  | claude-haiku-5-5 | 6031 | end | 899 | 876 | 0 | 0 | 300 |  |
| 394 | #87 | scene_gate | c161/gate | 1 | 是 | claude-haiku-5-5 | 1210 | end | 905 | 114 | 927 | 0 | 159 |  |
| 395 | #87 | narrate | c161/text | 1 | 是 | claude-haiku-5-5 | 7881 | end | 913 | 1055 | 0 | 0 | 289 |  |
| 396 | #87 | reward | c162/reward | 1 |  | claude-haiku-5-5 | 1674 | end | 2374 | 102 | 0 | 0 | 15 |  |
| 397 | #87 | sex_record | c162/sex | 1 | 是 | claude-haiku-5-5 | 4417 | end | 654 | 507 | 638 | 0 | 99 |  |
| 398 | #87 | sink | c162/sink | 1 | 是 | claude-haiku-5-5 | 3526 | end | 599 | 383 | 601 | 0 | 82 |  |
| 399 | #87 | tendency | c162/tend | 1 | 是 | claude-haiku-5-5 | 1294 | end | 434 | 10 | 527 | 0 | 11 |  |
| 400 | #87 | relate | c162/relate | 1 |  | claude-haiku-5-5 | 2310 | end | 507 | 157 | 535 | 0 | 41 |  |
| 401 | #87 | sex_record | c162/sex | 2 | 是 | claude-haiku-5-5 | 2865 | end | 699 | 371 | 638 | 0 | 101 |  |
| 402 | #87 | narrate | c162/text | 1 | 是 | claude-haiku-5-5 | 6989 | end | 1449 | 1035 | 0 | 0 | 415 |  |
| 403 | #87 | narrate | c163/text | 1 |  | claude-haiku-5-5 | 2906 | end | 747 | 325 | 0 | 0 | 283 |  |
| 404 | #88 | narrate | c164/text | 1 |  | claude-haiku-5-5 | 5009 | end | 785 | 677 | 0 | 0 | 272 |  |
| 405 | #88 | narrate | / | 1 |  | claude-haiku-5-5 | 16503 | end | 1503 | 1261 | 0 | 0 | 211 |  |
| 406 | #88 | narrate | / | 1 |  | claude-haiku-5-5 | 11787 | end | 1213 | 1018 | 0 | 0 | 173 |  |
| 407 | #88 | narrate | / | 1 |  | claude-haiku-5-5 | 8426 | end | 1261 | 1046 | 0 | 0 | 154 |  |
| 408 | #88 | narrate | c165/text | 1 |  | claude-haiku-5-5 | 4794 | end | 3651 | 712 | 0 | 0 | 202 |  |
| 409 | #88 | narrate | / | 1 |  | claude-haiku-5-5 | 4807 | end | 689 | 743 | 0 | 0 | 306 |  |
| 410 | #88 | narrate | c166/text | 1 |  | claude-haiku-5-5 | 4122 | end | 899 | 564 | 0 | 0 | 184 |  |
| 411 | #88 | scene_gate | c167/gate | 1 | 是 | claude-haiku-5-5 | 3547 | end | 826 | 376 | 927 | 0 | 128 |  |
| 412 | #88 | narrate | c167/text | 1 | 是 | claude-haiku-5-5 | 6070 | end | 911 | 858 | 0 | 0 | 359 |  |
| 413 | #88 | sex_record | c168/sex | 1 | 是 | claude-haiku-5-5 | 3182 | end | 576 | 343 | 638 | 0 | 103 |  |
| 414 | #88 | sink | c168/sink | 1 | 是 | claude-haiku-5-5 | 3595 | end | 574 | 322 | 601 | 0 | 96 |  |
| 415 | #88 | tendency | c168/tend | 1 | 是 | claude-haiku-5-5 | 577 | end | 414 | 10 | 527 | 0 | 11 |  |
| 416 | #88 | relate | c168/relate | 1 |  | claude-haiku-5-5 | 950 | end | 433 | 28 | 535 | 0 | 41 |  |
| 417 | #88 | narrate | c168/text | 1 | 是 | claude-haiku-5-5 | 8790 | end | 1309 | 1161 | 0 | 0 | 500 |  |
| 418 | #88 | narrate | c169/text | 1 |  | claude-haiku-5-5 | 2712 | end | 747 | 317 | 0 | 0 | 268 |  |
| 419 | #89 | narrate | c170/text | 1 |  | claude-haiku-5-5 | 4778 | end | 785 | 686 | 0 | 0 | 253 |  |
| 420 | #89 | narrate | c171/text | 1 |  | claude-haiku-5-5 | 5885 | end | 1549 | 643 | 0 | 0 | 253 |  |
| 421 | #89 | narrate | / | 1 |  | claude-haiku-5-5 | 8778 | end | 689 | 1298 | 0 | 0 | 336 |  |
| 422 | #89 | narrate | c172/text | 1 |  | claude-haiku-5-5 | 4646 | end | 899 | 667 | 0 | 0 | 257 |  |
| 423 | #89 | scene_gate | c173/gate | 1 | 是 | claude-haiku-5-5 | 1636 | end | 819 | 110 | 927 | 0 | 145 |  |
| 424 | #89 | narrate | c173/text | 1 | 是 | claude-haiku-5-5 | 5283 | end | 911 | 747 | 0 | 0 | 251 |  |
| 425 | #89 | reward | c174/reward | 1 |  | claude-haiku-5-5 | 1670 | end | 2370 | 149 | 0 | 0 | 15 |  |
| 426 | #89 | sex_record | c174/sex | 1 | 是 | claude-haiku-5-5 | 1436 | end | 594 | 82 | 638 | 0 | 98 |  |
| 427 | #89 | sink | c174/sink | 1 | 是 | claude-haiku-5-5 | 3273 | end | 589 | 335 | 601 | 0 | 86 |  |
| 428 | #89 | tendency | c174/tend | 1 | 是 | claude-haiku-5-5 | 1053 | end | 426 | 10 | 527 | 0 | 11 |  |
| 429 | #89 | relate | c174/relate | 1 |  | claude-haiku-5-5 | 3181 | end | 501 | 187 | 535 | 0 | 41 |  |
| 430 | #89 | narrate | c174/text | 1 | 是 | claude-haiku-5-5 | 10160 | end | 1427 | 1695 | 0 | 0 | 418 |  |
| 431 | #89 | narrate | c175/text | 1 |  | claude-haiku-5-5 | 4100 | end | 747 | 538 | 0 | 0 | 254 |  |
| 432 | #90 | narrate | c176/text | 1 |  | claude-haiku-5-5 | 5851 | end | 785 | 823 | 0 | 0 | 387 |  |
| 433 | #90 | narrate | c177/text | 1 |  | claude-haiku-5-5 | 8693 | end | 2101 | 1051 | 0 | 0 | 484 |  |
| 434 | #90 | narrate | / | 1 |  | claude-haiku-5-5 | 7537 | end | 689 | 1205 | 0 | 0 | 308 |  |
| 435 | #90 | narrate | c178/text | 1 |  | claude-haiku-5-5 | 3995 | end | 899 | 533 | 0 | 0 | 222 |  |
| 436 | #90 | scene_gate | c179/gate | 1 | 是 | claude-haiku-5-5 | 3655 | end | 817 | 348 | 927 | 0 | 147 |  |
| 437 | #90 | narrate | c179/text | 1 | 是 | claude-haiku-5-5 | 6488 | end | 911 | 882 | 0 | 0 | 337 |  |
| 438 | #90 | sex_record | c180/sex | 1 | 是 | claude-haiku-5-5 | 1318 | end | 582 | 70 | 638 | 0 | 89 |  |
| 439 | #90 | sink | c180/sink | 1 | 是 | claude-haiku-5-5 | 3014 | end | 579 | 343 | 601 | 0 | 101 |  |
| 440 | #90 | tendency | c180/tend | 1 | 是 | claude-haiku-5-5 | 1084 | end | 418 | 10 | 527 | 0 | 11 |  |
| 441 | #90 | relate | c180/relate | 1 |  | claude-haiku-5-5 | 2337 | end | 436 | 181 | 535 | 0 | 41 |  |
| 442 | #90 | narrate | c180/text | 1 | 是 | claude-haiku-5-5 | 7699 | end | 1293 | 1204 | 0 | 0 | 307 |  |
| 443 | #90 | narrate | c181/text | 1 |  | claude-haiku-5-5 | 2919 | end | 747 | 302 | 0 | 0 | 267 |  |
| 444 | #91 | judge | c182/judge | 1 |  | claude-haiku-5-5 | 1908 | end | 492 | 214 | 570 | 0 | 249 |  |
| 445 | #91 | reward | c182/reward | 1 |  | claude-haiku-5-5 | 2483 | end | 2370 | 210 | 0 | 0 | 15 |  |
| 446 | #91 | narrate | c182/text | 1 |  | claude-haiku-5-5 | 5378 | end | 1023 | 785 | 0 | 0 | 347 |  |
| 447 | #92 | narrate | c183/text | 1 |  | claude-haiku-5-5 | 3582 | end | 785 | 517 | 0 | 0 | 143 |  |
| 448 | #92 | narrate | / | 1 |  | claude-haiku-5-5 | 44532 | end | 1275 | 1073 | 0 | 0 | 200 |  |
| 449 | #92 | narrate | / | 1 |  | claude-haiku-5-5 | 40691 | end | 1143 | 1059 | 0 | 0 | 210 |  |
| 450 | #92 | narrate | / | 1 |  | claude-haiku-5-5 | 36381 | end | 1285 | 1064 | 0 | 0 | 181 |  |
| 451 | #92 | narrate | / | 1 |  | claude-haiku-5-5 | 7425 | end | 1063 | 1119 | 0 | 0 | 150 |  |
| 452 | #92 | narrate | / | 1 |  | claude-haiku-5-5 | 7254 | end | 1175 | 1217 | 0 | 0 | 206 |  |
| 453 | #92 | narrate | / | 1 |  | claude-haiku-5-5 | 7408 | end | 1055 | 1190 | 0 | 0 | 173 |  |
| 454 | #92 | narrate | / | 1 |  | claude-haiku-5-5 | 6073 | end | 1253 | 1050 | 0 | 0 | 181 |  |
| 455 | #92 | narrate | / | 1 |  | claude-haiku-5-5 | 6364 | end | 1063 | 1045 | 0 | 0 | 164 |  |
| 456 | #92 | narrate | / | 1 |  | claude-haiku-5-5 | 7467 | end | 1335 | 1389 | 0 | 0 | 210 |  |
| 457 | #92 | narrate | / | 1 |  | claude-haiku-5-5 | 5953 | end | 1113 | 1004 | 0 | 0 | 177 |  |
| 458 | #92 | narrate | c184/text | 1 |  | claude-haiku-5-5 | 4911 | end | 3739 | 720 | 0 | 0 | 299 |  |
| 459 | #92 | narrate | / | 1 |  | claude-haiku-5-5 | 4800 | end | 757 | 669 | 0 | 0 | 286 |  |
| 460 | #92 | narrate | c185/text | 1 |  | claude-haiku-5-5 | 5312 | end | 899 | 803 | 0 | 0 | 290 |  |
| 461 | #92 | scene_gate | c186/gate | 1 | 是 | claude-haiku-5-5 | 1044 | end | 878 | 121 | 927 | 0 | 159 |  |
| 462 | #92 | narrate | c186/text | 1 | 是 | claude-haiku-5-5 | 7317 | end | 913 | 1163 | 0 | 0 | 350 |  |
| 463 | #92 | reward | c187/reward | 1 |  | claude-haiku-5-5 | 1501 | end | 2366 | 108 | 0 | 0 | 15 |  |
| 464 | #92 | sex_record | c187/sex | 1 | 是 | claude-haiku-5-5 | 4088 | end | 636 | 542 | 638 | 0 | 86 |  |
| 465 | #92 | sink | c187/sink | 1 | 是 | claude-haiku-5-5 | 3300 | end | 585 | 360 | 601 | 0 | 88 |  |
| 466 | #92 | tendency | c187/tend | 1 | 是 | claude-haiku-5-5 | 998 | end | 424 | 10 | 527 | 0 | 11 |  |
| 467 | #92 | relate | c187/relate | 1 |  | claude-haiku-5-5 | 1779 | end | 495 | 103 | 535 | 0 | 41 |  |
| 468 | #92 | sex_record | c187/sex | 2 | 是 | claude-haiku-5-5 | 3377 | end | 681 | 431 | 638 | 0 | 91 |  |
| 469 | #92 | narrate | c187/text | 1 | 是 | claude-haiku-5-5 | 7550 | end | 1375 | 1073 | 0 | 0 | 419 |  |
| 470 | #92 | narrate | c188/text | 1 |  | claude-haiku-5-5 | 3311 | end | 747 | 452 | 0 | 0 | 202 |  |
| 471 | #93 | judge | c189/judge | 1 |  | claude-haiku-5-5 | 2096 | end | 487 | 178 | 570 | 0 | 222 |  |
| 472 | #93 | reward | c189/reward | 1 |  | claude-haiku-5-5 | 3930 | end | 2332 | 355 | 0 | 0 | 215 |  |
| 473 | #93 | narrate | c189/text | 1 |  | claude-haiku-5-5 | 5960 | end | 1015 | 802 | 0 | 0 | 325 |  |
| 474 | #94 | judge | c190/judge | 1 |  | claude-haiku-5-5 | 1499 | end | 480 | 174 | 570 | 0 | 222 |  |
| 475 | #94 | reward | c190/reward | 1 |  | claude-haiku-5-5 | 3113 | end | 2316 | 376 | 0 | 0 | 138 |  |
| 476 | #94 | narrate | c190/text | 1 |  | claude-haiku-5-5 | 6450 | end | 969 | 885 | 0 | 0 | 377 |  |
| 477 | #95 | judge | c191/judge | 1 |  | claude-haiku-5-5 | 3130 | end | 482 | 307 | 570 | 0 | 178 |  |
| 478 | #95 | reward | c191/reward | 1 |  | claude-haiku-5-5 | 3200 | end | 2292 | 361 | 0 | 0 | 106 |  |
| 479 | #95 | narrate | c191/text | 1 |  | claude-haiku-5-5 | 6163 | end | 975 | 971 | 0 | 0 | 363 |  |
| 480 | #96 | judge | c192/judge | 1 |  | claude-haiku-5-5 | 3223 | end | 486 | 316 | 570 | 0 | 186 |  |
| 481 | #96 | reward | c192/reward | 1 |  | claude-haiku-5-5 | 2640 | end | 2284 | 444 | 0 | 0 | 209 |  |
| 482 | #96 | narrate | c192/text | 1 |  | claude-haiku-5-5 | 6455 | end | 955 | 906 | 0 | 0 | 411 |  |
| 483 | #97 | judge | c193/judge | 1 |  | claude-haiku-5-5 | 2677 | end | 496 | 209 | 570 | 0 | 242 |  |
| 484 | #97 | reward | c193/reward | 1 |  | claude-haiku-5-5 | 3354 | end | 2328 | 229 | 0 | 0 | 15 |  |
| 485 | #97 | narrate | c193/text | 1 |  | claude-haiku-5-5 | 5704 | end | 981 | 829 | 0 | 0 | 335 |  |
| 486 | #98 | judge | c194/judge | 1 |  | claude-haiku-5-5 | 1798 | end | 514 | 159 | 570 | 0 | 215 |  |
| 487 | #98 | reward | c194/reward | 1 |  | claude-haiku-5-5 | 3678 | end | 2265 | 560 | 0 | 0 | 238 |  |
| 488 | #98 | relate | c194/relate | 1 |  | claude-haiku-5-5 | 3198 | end | 452 | 270 | 599 | 0 | 97 |  |
| 489 | #98 | narrate | c194/text | 1 |  | claude-haiku-5-5 | 8558 | end | 1213 | 1473 | 0 | 0 | 410 |  |
| 490 | #98 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7662 | end | 1262 | 1311 | 583 | 0 | 319 |  |
| 491 | #99 | narrate | c195/text | 1 |  | claude-haiku-5-5 | 5707 | end | 785 | 797 | 0 | 0 | 275 |  |
| 492 | #99 | narrate | / | 1 |  | claude-haiku-5-5 | 34103 | end | 1381 | 1259 | 0 | 0 | 227 |  |
| 493 | #99 | narrate | / | 1 |  | claude-haiku-5-5 | 31809 | end | 1189 | 1606 | 0 | 0 | 210 |  |
| 494 | #99 | narrate | / | 1 |  | claude-haiku-5-5 | 24094 | end | 1243 | 1017 | 0 | 0 | 155 |  |
| 495 | #99 | narrate | / | 1 |  | claude-haiku-5-5 | 6179 | end | 1303 | 1028 | 0 | 0 | 182 |  |
| 496 | #99 | narrate | / | 1 |  | claude-haiku-5-5 | 7725 | end | 1243 | 1316 | 0 | 0 | 144 |  |
| 497 | #99 | narrate | / | 1 |  | claude-haiku-5-5 | 7892 | end | 1215 | 1355 | 0 | 0 | 243 |  |
| 498 | #99 | narrate | c196/text | 1 |  | claude-haiku-5-5 | 7472 | end | 3629 | 1151 | 0 | 0 | 456 |  |
| 499 | #99 | narrate | / | 1 |  | claude-haiku-5-5 | 8572 | end | 757 | 1499 | 0 | 0 | 330 |  |
| 500 | #99 | narrate | c197/text | 1 |  | claude-haiku-5-5 | 5131 | end | 947 | 779 | 0 | 0 | 266 |  |
| 501 | #99 | scene_gate | c198/gate | 1 | 是 | claude-haiku-5-5 | 4575 | end | 893 | 541 | 927 | 0 | 146 |  |
| 502 | #99 | narrate | c198/text | 1 | 是 | claude-haiku-5-5 | 5716 | end | 905 | 786 | 0 | 0 | 351 |  |
| 503 | #99 | memory_merge | / | 1 |  | claude-haiku-5-5 | 6378 | end | 4788 | 1060 | 0 | 592 | 376 |  |
| 504 | #99 | sex_record | c199/sex | 1 | 是 | claude-haiku-5-5 | 3740 | end | 658 | 482 | 638 | 0 | 99 |  |
| 505 | #99 | sink | c199/sink | 1 | 是 | claude-haiku-5-5 | 3592 | end | 606 | 394 | 601 | 0 | 90 |  |
| 506 | #99 | tendency | c199/tend | 1 | 是 | claude-haiku-5-5 | 1207 | end | 442 | 10 | 527 | 0 | 11 |  |
| 507 | #99 | relate | c199/relate | 1 |  | claude-haiku-5-5 | 2159 | end | 445 | 88 | 535 | 0 | 41 |  |
| 508 | #99 | narrate | c199/text | 1 | 是 | claude-haiku-5-5 | 10344 | end | 1409 | 1743 | 0 | 0 | 452 |  |
| 509 | #99 | narrate | c200/text | 1 |  | claude-haiku-5-5 | 3149 | end | 747 | 417 | 0 | 0 | 174 |  |
| 510 | #100 | judge | c201/judge | 1 |  | claude-haiku-5-5 | 2013 | end | 482 | 145 | 570 | 0 | 190 |  |
| 511 | #100 | reward | c201/reward | 1 |  | claude-haiku-5-5 | 2129 | end | 2262 | 161 | 0 | 0 | 15 |  |
| 512 | #100 | narrate | c201/text | 1 |  | claude-haiku-5-5 | 5840 | end | 915 | 913 | 0 | 0 | 204 |  |
