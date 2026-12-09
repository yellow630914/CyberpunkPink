# 0s 長局 under 帳本

自動產生（tests/real-ai；2026-12-09T17:41:09.126Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 202 | 220114 | 130971 | 31669 | 3228 | 3 | 0 | 1052.5 | 0.0882 |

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
