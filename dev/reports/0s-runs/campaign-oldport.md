# 0s 長局 oldport 帳本

自動產生（tests/real-ai；2026-12-10T02:39:17.542Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 203 | 255930 | 149471 | 107203 | 0 | 0 | 0 | 1021.6 | 0.1014 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| #1 | 5 | judge、reward、narrate、flavor_roster | 13512 | 0 | 0.0028 |
| #3 | 1 | narrate | 2205 | 0 | 0.0005 |
| #5 | 4 | judge、reward、narrate、flavor_roster | 10345 | 0 | 0.0018 |
| #6 | 5 | narrate | 11763 | 0 | 0.0031 |
| #7 | 3 | narrate | 6040 | 0 | 0.0014 |
| #8 | 5 | judge、reward、narrate、flavor_roster | 13705 | 0 | 0.0026 |
| #9 | 4 | judge、reward、narrate | 9247 | 0 | 0.0015 |
| #12 | 1 | narrate | 2334 | 0 | 0.0005 |
| #14 | 10 | narrate、judge、reward、relate | 24050 | 0 | 0.0054 |
| #15 | 3 | narrate | 6806 | 0 | 0.0018 |
| #16 | 4 | narrate | 8365 | 0 | 0.0021 |
| #19 | 5 | narrate、judge、relate、reward | 11547 | 0 | 0.0020 |
| #20 | 3 | narrate | 7251 | 0 | 0.0019 |
| #21 | 3 | narrate | 6707 | 0 | 0.0017 |
| #24 | 1 | narrate | 2139 | 0 | 0.0005 |
| #25 | 7 | narrate | 19866 | 0 | 0.0051 |
| #26 | 5 | narrate | 12960 | 0 | 0.0032 |
| #27 | 9 | narrate、judge、reward | 21532 | 0 | 0.0046 |
| #28 | 5 | judge、reward、narrate、flavor_roster | 14190 | 0 | 0.0031 |
| #29 | 4 | judge、reward、narrate、flavor_roster | 11321 | 0 | 0.0023 |
| #30 | 6 | judge、reward、narrate、flavor_roster | 14900 | 0 | 0.0028 |
| #31 | 4 | judge、reward、narrate | 8747 | 0 | 0.0012 |
| #32 | 4 | judge、reward、narrate、flavor_roster | 11125 | 0 | 0.0022 |
| #33 | 4 | judge、reward、narrate | 9796 | 0 | 0.0018 |
| #34 | 4 | judge、reward、narrate、flavor_roster | 10788 | 0 | 0.0020 |
| #35 | 4 | judge、reward、narrate、flavor_roster | 10198 | 0 | 0.0017 |
| #36 | 4 | judge、reward、narrate | 9400 | 0 | 0.0016 |
| #37 | 3 | judge、reward、narrate | 7840 | 0 | 0.0014 |
| #38 | 4 | judge、reward、narrate | 8998 | 0 | 0.0014 |
| #39 | 4 | judge、reward、narrate | 9067 | 0 | 0.0015 |
| #40 | 3 | judge、reward、narrate | 7423 | 0 | 0.0012 |
| #41 | 4 | judge、reward、narrate、flavor_roster | 10965 | 0 | 0.0022 |
| #42 | 4 | judge、reward、narrate | 9578 | 0 | 0.0017 |
| #43 | 3 | judge、reward、narrate | 8296 | 0 | 0.0015 |
| #44 | 3 | judge、reward、narrate | 7460 | 0 | 0.0012 |
| #45 | 5 | judge、reward、narrate、flavor_roster | 12699 | 0 | 0.0021 |
| #46 | 3 | judge、reward、narrate | 7990 | 0 | 0.0015 |
| #47 | 3 | judge、reward、narrate | 8074 | 0 | 0.0015 |
| #48 | 3 | judge、reward、narrate | 7982 | 0 | 0.0015 |
| #49 | 4 | judge、reward、narrate、flavor_roster | 11366 | 0 | 0.0022 |
| #50 | 3 | judge、reward、narrate | 7669 | 0 | 0.0013 |
| #51 | 4 | judge、reward、narrate | 10007 | 0 | 0.0019 |
| #52 | 3 | judge、reward、narrate | 7710 | 0 | 0.0014 |
| #53 | 3 | judge、reward、narrate | 7527 | 0 | 0.0012 |
| #54 | 4 | judge、reward、narrate | 10427 | 0 | 0.0021 |
| #55 | 4 | judge、reward、narrate | 10140 | 0 | 0.0019 |
| #56 | 4 | judge、reward、narrate | 10042 | 0 | 0.0019 |
| #57 | 3 | judge、reward、narrate | 7802 | 0 | 0.0014 |
| #58 | 4 | judge、reward、narrate、flavor_roster | 11139 | 0 | 0.0022 |
| #59 | 3 | judge、reward、narrate | 8138 | 0 | 0.0015 |
| #60 | 5 | judge、reward、narrate、flavor_roster | 13426 | 0 | 0.0025 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | #1 | judge | c1/judge | 1 |  | claude-haiku-5-5 | 4913 | end | 436 | 546 | 669 | 0 | 219 |  |
| 2 | #1 | judge | c1/judge | 2 |  | claude-haiku-5-5 | 4358 | end | 491 | 646 | 669 | 0 | 210 |  |
| 3 | #1 | reward | c1/reward | 1 |  | claude-haiku-5-5 | 2987 | end | 3505 | 487 | 0 | 0 | 161 |  |
| 4 | #1 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 8900 | end | 957 | 1303 | 645 | 0 | 631 |  |
| 5 | #1 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7717 | end | 1136 | 1340 | 682 | 0 | 378 |  |
| 6 | #3 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 5664 | end | 692 | 868 | 645 | 0 | 321 |  |
| 7 | #5 | judge | c4/judge | 1 |  | claude-haiku-5-5 | 1400 | end | 451 | 154 | 669 | 0 | 200 |  |
| 8 | #5 | reward | c4/reward | 1 |  | claude-haiku-5-5 | 3639 | end | 3473 | 634 | 0 | 0 | 247 |  |
| 9 | #5 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 6719 | end | 999 | 1094 | 645 | 0 | 319 |  |
| 10 | #5 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3158 | end | 1130 | 414 | 682 | 0 | 382 |  |
| 11 | #6 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 5608 | end | 654 | 817 | 645 | 0 | 336 |  |
| 12 | #6 | narrate | / | 1 |  | claude-haiku-5-5 | 5747 | end | 488 | 954 | 645 | 0 | 279 |  |
| 13 | #6 | narrate | c6/text | 1 |  | claude-haiku-5-5 | 6262 | end | 720 | 988 | 645 | 0 | 313 |  |
| 14 | #6 | narrate | / | 1 |  | claude-haiku-5-5 | 6642 | end | 436 | 1189 | 645 | 0 | 301 |  |
| 15 | #6 | narrate | c7/text | 1 |  | claude-haiku-5-5 | 9425 | end | 684 | 1608 | 645 | 0 | 306 |  |
| 16 | #7 | narrate | / | 1 |  | claude-haiku-5-5 | 5694 | end | 444 | 1015 | 645 | 0 | 224 |  |
| 17 | #7 | narrate | c9/text | 1 |  | claude-haiku-5-5 | 4576 | end | 721 | 641 | 645 | 0 | 284 |  |
| 18 | #7 | narrate | c10/text | 1 |  | claude-haiku-5-5 | 4740 | end | 583 | 701 | 645 | 0 | 247 |  |
| 19 | #8 | judge | c11/judge | 1 |  | claude-haiku-5-5 | 4090 | end | 437 | 552 | 669 | 0 | 220 |  |
| 20 | #8 | reward | c11/reward | 1 |  | claude-haiku-5-5 | 2949 | end | 3533 | 390 | 0 | 0 | 163 |  |
| 21 | #8 | narrate | c11/text | 1 |  | claude-haiku-5-5 | 6692 | end | 904 | 981 | 645 | 0 | 387 |  |
| 22 | #8 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 4179 | end | 1198 | 460 | 682 | 0 | 414 |  |
| 23 | #8 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 7492 | end | 1227 | 1345 | 682 | 0 | 337 |  |
| 24 | #9 | judge | c12/judge | 1 |  | claude-haiku-5-5 | 1937 | end | 451 | 172 | 669 | 0 | 203 |  |
| 25 | #9 | judge | c12/judge | 2 |  | claude-haiku-5-5 | 2977 | end | 506 | 368 | 669 | 0 | 186 |  |
| 26 | #9 | reward | c12/reward | 1 |  | claude-haiku-5-5 | 3161 | end | 3535 | 459 | 0 | 0 | 164 |  |
| 27 | #9 | narrate | c12/text | 1 |  | claude-haiku-5-5 | 7829 | end | 807 | 966 | 645 | 0 | 361 |  |
| 28 | #12 | narrate | c15/text | 1 |  | claude-haiku-5-5 | 6686 | end | 779 | 910 | 645 | 0 | 364 |  |
| 29 | #14 | narrate | / | 1 |  | claude-haiku-5-5 | 7304 | end | 410 | 1213 | 645 | 0 | 306 |  |
| 30 | #14 | narrate | c16/text | 1 |  | claude-haiku-5-5 | 8507 | end | 795 | 1506 | 645 | 0 | 311 |  |
| 31 | #14 | narrate | / | 1 |  | claude-haiku-5-5 | 6920 | end | 476 | 1272 | 645 | 0 | 374 |  |
| 32 | #14 | judge | c17/judge | 1 |  | claude-haiku-5-5 | 3490 | end | 447 | 451 | 669 | 0 | 201 |  |
| 33 | #14 | reward | c17/reward | 1 |  | claude-haiku-5-5 | 3617 | end | 3497 | 219 | 0 | 0 | 15 |  |
| 34 | #14 | narrate | c17/text | 1 |  | claude-haiku-5-5 | 6971 | end | 771 | 1070 | 645 | 0 | 339 |  |
| 35 | #14 | relate | c18/relate | 1 |  | claude-haiku-5-5 | 4344 | end | 716 | 311 | 698 | 0 | 84 |  |
| 36 | #14 | narrate | c18/text | 1 |  | claude-haiku-5-5 | 4776 | end | 1160 | 714 | 645 | 0 | 306 |  |
| 37 | #14 | narrate | / | 1 |  | claude-haiku-5-5 | 7654 | end | 446 | 1305 | 645 | 0 | 293 |  |
| 38 | #14 | narrate | c19/text | 1 |  | claude-haiku-5-5 | 6196 | end | 580 | 809 | 645 | 0 | 390 |  |
| 39 | #15 | narrate | / | 1 |  | claude-haiku-5-5 | 5888 | end | 438 | 1032 | 645 | 0 | 286 |  |
| 40 | #15 | narrate | c21/text | 1 |  | claude-haiku-5-5 | 7412 | end | 641 | 1310 | 645 | 0 | 325 |  |
| 41 | #15 | narrate | c22/text | 1 |  | claude-haiku-5-5 | 5189 | end | 628 | 822 | 645 | 0 | 186 |  |
| 42 | #16 | narrate | / | 1 |  | claude-haiku-5-5 | 4783 | end | 402 | 704 | 645 | 0 | 256 |  |
| 43 | #16 | narrate | c24/text | 1 |  | claude-haiku-5-5 | 3776 | end | 459 | 561 | 645 | 0 | 116 |  |
| 44 | #16 | narrate | / | 1 |  | claude-haiku-5-5 | 6269 | end | 424 | 1035 | 645 | 0 | 291 |  |
| 45 | #16 | narrate | c25/text | 1 |  | claude-haiku-5-5 | 8319 | end | 714 | 1486 | 645 | 0 | 311 |  |
| 46 | #19 | narrate | c26/text | 1 |  | claude-haiku-5-5 | 5686 | end | 576 | 908 | 645 | 0 | 216 |  |
| 47 | #19 | judge | c27/judge | 1 |  | claude-haiku-5-5 | 4338 | end | 432 | 198 | 669 | 0 | 236 |  |
| 48 | #19 | relate | c27/relate | 1 |  | claude-haiku-5-5 | 5914 | end | 498 | 360 | 698 | 0 | 92 |  |
| 49 | #19 | reward | c27/reward | 1 |  | claude-haiku-5-5 | 2761 | end | 3584 | 339 | 0 | 0 | 101 |  |
| 50 | #19 | narrate | c27/text | 1 |  | claude-haiku-5-5 | 6321 | end | 1088 | 907 | 645 | 0 | 288 |  |
| 51 | #20 | narrate | / | 1 |  | claude-haiku-5-5 | 7289 | end | 478 | 1253 | 645 | 0 | 295 |  |
| 52 | #20 | narrate | c29/text | 1 |  | claude-haiku-5-5 | 8617 | end | 738 | 1617 | 645 | 0 | 336 |  |
| 53 | #20 | narrate | c30/text | 1 |  | claude-haiku-5-5 | 4055 | end | 612 | 618 | 645 | 0 | 106 |  |
| 54 | #21 | narrate | c32/text | 1 |  | claude-haiku-5-5 | 6854 | end | 838 | 930 | 645 | 0 | 415 |  |
| 55 | #21 | narrate | / | 1 |  | claude-haiku-5-5 | 5880 | end | 378 | 810 | 645 | 0 | 443 |  |
| 56 | #21 | narrate | c33/text | 1 |  | claude-haiku-5-5 | 7106 | end | 604 | 1212 | 645 | 0 | 309 |  |
| 57 | #24 | narrate | c36/text | 1 |  | claude-haiku-5-5 | 6201 | end | 559 | 935 | 645 | 0 | 293 |  |
| 58 | #25 | narrate | c37/text | 1 |  | claude-haiku-5-5 | 5993 | end | 529 | 858 | 645 | 0 | 205 |  |
| 59 | #25 | narrate | c38/text | 1 |  | claude-haiku-5-5 | 6866 | end | 578 | 984 | 645 | 0 | 251 |  |
| 60 | #25 | narrate | / | 1 |  | claude-haiku-5-5 | 9237 | end | 822 | 1260 | 645 | 0 | 167 |  |
| 61 | #25 | narrate | / | 1 |  | claude-haiku-5-5 | 9522 | end | 696 | 1370 | 645 | 0 | 221 |  |
| 62 | #25 | narrate | / | 1 |  | claude-haiku-5-5 | 6678 | end | 628 | 915 | 645 | 0 | 133 |  |
| 63 | #25 | narrate | / | 1 |  | claude-haiku-5-5 | 7403 | end | 644 | 1221 | 645 | 0 | 161 |  |
| 64 | #25 | narrate | c39/text | 1 |  | claude-haiku-5-5 | 13564 | end | 2765 | 2081 | 645 | 0 | 740 |  |
| 65 | #26 | narrate | c40/text | 1 |  | claude-haiku-5-5 | 4714 | end | 465 | 712 | 645 | 0 | 235 |  |
| 66 | #26 | narrate | c41/text | 1 |  | claude-haiku-5-5 | 5052 | end | 514 | 752 | 645 | 0 | 155 |  |
| 67 | #26 | narrate | / | 1 |  | claude-haiku-5-5 | 10601 | end | 824 | 1510 | 645 | 0 | 179 |  |
| 68 | #26 | narrate | / | 1 |  | claude-haiku-5-5 | 7577 | end | 430 | 917 | 645 | 0 | 107 |  |
| 69 | #26 | narrate | c42/text | 1 |  | claude-haiku-5-5 | 11007 | end | 2021 | 1590 | 645 | 0 | 683 |  |
| 70 | #27 | narrate | c43/text | 1 |  | claude-haiku-5-5 | 4872 | end | 465 | 751 | 645 | 0 | 211 |  |
| 71 | #27 | narrate | / | 1 |  | claude-haiku-5-5 | 6353 | end | 398 | 1149 | 645 | 0 | 351 |  |
| 72 | #27 | judge | c44/judge | 1 |  | claude-haiku-5-5 | 1374 | end | 441 | 144 | 669 | 0 | 200 |  |
| 73 | #27 | reward | c44/reward | 1 |  | claude-haiku-5-5 | 2831 | end | 3475 | 471 | 0 | 0 | 146 |  |
| 74 | #27 | narrate | c44/text | 1 |  | claude-haiku-5-5 | 5063 | end | 698 | 760 | 645 | 0 | 191 |  |
| 75 | #27 | narrate | c45/text | 1 |  | claude-haiku-5-5 | 6795 | end | 514 | 990 | 645 | 0 | 278 |  |
| 76 | #27 | narrate | / | 1 |  | claude-haiku-5-5 | 6602 | end | 948 | 973 | 645 | 0 | 149 |  |
| 77 | #27 | narrate | c46/text | 1 |  | claude-haiku-5-5 | 8296 | end | 1697 | 1213 | 645 | 0 | 494 |  |
| 78 | #27 | narrate | c47/text | 1 |  | claude-haiku-5-5 | 5435 | end | 457 | 804 | 645 | 0 | 326 |  |
| 79 | #28 | judge | c48/judge | 1 |  | claude-haiku-5-5 | 3954 | end | 446 | 583 | 669 | 0 | 216 |  |
| 80 | #28 | judge | c48/judge | 2 |  | claude-haiku-5-5 | 2191 | end | 501 | 220 | 669 | 0 | 251 |  |
| 81 | #28 | reward | c48/reward | 1 |  | claude-haiku-5-5 | 3590 | end | 3565 | 508 | 0 | 0 | 143 |  |
| 82 | #28 | narrate | c48/text | 1 |  | claude-haiku-5-5 | 10299 | end | 916 | 1930 | 645 | 0 | 492 |  |
| 83 | #28 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7613 | end | 1179 | 1677 | 682 | 0 | 372 |  |
| 84 | #29 | judge | c49/judge | 1 |  | claude-haiku-5-5 | 2164 | end | 458 | 233 | 669 | 0 | 271 |  |
| 85 | #29 | reward | c49/reward | 1 |  | claude-haiku-5-5 | 3530 | end | 3575 | 479 | 0 | 0 | 240 |  |
| 86 | #29 | narrate | c49/text | 1 |  | claude-haiku-5-5 | 8199 | end | 928 | 1457 | 645 | 0 | 401 |  |
| 87 | #29 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6576 | end | 1115 | 1080 | 682 | 0 | 327 |  |
| 88 | #30 | judge | c50/judge | 1 |  | claude-haiku-5-5 | 3332 | end | 452 | 498 | 669 | 0 | 218 |  |
| 89 | #30 | judge | c50/judge | 2 |  | claude-haiku-5-5 | 3138 | end | 507 | 460 | 669 | 0 | 198 |  |
| 90 | #30 | reward | c50/reward | 1 |  | claude-haiku-5-5 | 2331 | end | 3491 | 153 | 0 | 0 | 15 |  |
| 91 | #30 | narrate | c50/text | 1 |  | claude-haiku-5-5 | 7313 | end | 756 | 1070 | 645 | 0 | 384 |  |
| 92 | #30 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 4141 | end | 1141 | 482 | 682 | 0 | 441 |  |
| 93 | #30 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 8176 | end | 1170 | 1373 | 682 | 0 | 362 |  |
| 94 | #31 | judge | c51/judge | 1 |  | claude-haiku-5-5 | 3666 | end | 458 | 474 | 669 | 0 | 150 |  |
| 95 | #31 | judge | c51/judge | 2 |  | claude-haiku-5-5 | 2243 | end | 513 | 199 | 669 | 0 | 231 |  |
| 96 | #31 | reward | c51/reward | 1 |  | claude-haiku-5-5 | 3160 | end | 3575 | 302 | 0 | 0 | 152 |  |
| 97 | #31 | narrate | c51/text | 1 |  | claude-haiku-5-5 | 2699 | end | 892 | 351 | 645 | 0 | 292 |  |
| 98 | #32 | judge | c52/judge | 1 |  | claude-haiku-5-5 | 3268 | end | 438 | 367 | 669 | 0 | 177 |  |
| 99 | #32 | reward | c52/reward | 1 |  | claude-haiku-5-5 | 2896 | end | 3481 | 378 | 0 | 0 | 149 |  |
| 100 | #32 | narrate | c52/text | 1 |  | claude-haiku-5-5 | 7909 | end | 840 | 1137 | 645 | 0 | 492 |  |
| 101 | #32 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7605 | end | 1139 | 1349 | 682 | 0 | 339 |  |
| 102 | #33 | judge | c53/judge | 1 |  | claude-haiku-5-5 | 3533 | end | 436 | 394 | 669 | 0 | 179 |  |
| 103 | #33 | judge | c53/judge | 2 |  | claude-haiku-5-5 | 2397 | end | 491 | 174 | 669 | 0 | 216 |  |
| 104 | #33 | reward | c53/reward | 1 |  | claude-haiku-5-5 | 2861 | end | 3511 | 476 | 0 | 0 | 164 |  |
| 105 | #33 | narrate | c53/text | 1 |  | claude-haiku-5-5 | 8902 | end | 838 | 1493 | 645 | 0 | 409 |  |
| 106 | #34 | judge | c54/judge | 1 |  | claude-haiku-5-5 | 2068 | end | 464 | 221 | 669 | 0 | 261 |  |
| 107 | #34 | reward | c54/reward | 1 |  | claude-haiku-5-5 | 2519 | end | 3601 | 203 | 0 | 0 | 15 |  |
| 108 | #34 | narrate | c54/text | 1 |  | claude-haiku-5-5 | 6971 | end | 846 | 1069 | 645 | 0 | 444 |  |
| 109 | #34 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7684 | end | 1149 | 1239 | 682 | 0 | 298 |  |
| 110 | #35 | judge | c55/judge | 1 |  | claude-haiku-5-5 | 1540 | end | 450 | 160 | 669 | 0 | 210 |  |
| 111 | #35 | reward | c55/reward | 1 |  | claude-haiku-5-5 | 2837 | end | 3503 | 430 | 0 | 0 | 204 |  |
| 112 | #35 | narrate | c55/text | 1 |  | claude-haiku-5-5 | 7884 | end | 868 | 1259 | 645 | 0 | 428 |  |
| 113 | #35 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3024 | end | 1142 | 390 | 682 | 0 | 355 |  |
| 114 | #36 | judge | c56/judge | 1 |  | claude-haiku-5-5 | 3560 | end | 466 | 483 | 669 | 0 | 256 |  |
| 115 | #36 | judge | c56/judge | 2 |  | claude-haiku-5-5 | 3921 | end | 501 | 404 | 669 | 0 | 173 |  |
| 116 | #36 | reward | c56/reward | 1 |  | claude-haiku-5-5 | 2597 | end | 3559 | 256 | 0 | 0 | 15 |  |
| 117 | #36 | narrate | c56/text | 1 |  | claude-haiku-5-5 | 6096 | end | 827 | 921 | 645 | 0 | 305 |  |
| 118 | #37 | judge | c57/judge | 1 |  | claude-haiku-5-5 | 4427 | end | 444 | 587 | 669 | 0 | 167 |  |
| 119 | #37 | reward | c57/reward | 1 |  | claude-haiku-5-5 | 2702 | end | 3489 | 397 | 0 | 0 | 106 |  |
| 120 | #37 | narrate | c57/text | 1 |  | claude-haiku-5-5 | 5585 | end | 738 | 871 | 645 | 0 | 335 |  |
| 121 | #38 | judge | c58/judge | 1 |  | claude-haiku-5-5 | 2047 | end | 452 | 188 | 669 | 0 | 226 |  |
| 122 | #38 | judge | c58/judge | 2 |  | claude-haiku-5-5 | 1753 | end | 507 | 146 | 669 | 0 | 195 |  |
| 123 | #38 | reward | c58/reward | 1 |  | claude-haiku-5-5 | 3498 | end | 3489 | 423 | 0 | 0 | 15 |  |
| 124 | #38 | narrate | c58/text | 1 |  | claude-haiku-5-5 | 6616 | end | 761 | 1049 | 645 | 0 | 393 |  |
| 125 | #39 | judge | c59/judge | 1 |  | claude-haiku-5-5 | 3291 | end | 442 | 428 | 669 | 0 | 171 |  |
| 126 | #39 | judge | c59/judge | 2 |  | claude-haiku-5-5 | 1628 | end | 497 | 160 | 669 | 0 | 208 |  |
| 127 | #39 | reward | c59/reward | 1 |  | claude-haiku-5-5 | 2671 | end | 3463 | 220 | 0 | 0 | 15 |  |
| 128 | #39 | narrate | c59/text | 1 |  | claude-haiku-5-5 | 8020 | end | 729 | 1145 | 645 | 0 | 489 |  |
| 129 | #40 | judge | c60/judge | 1 |  | claude-haiku-5-5 | 2462 | end | 446 | 217 | 669 | 0 | 259 |  |
| 130 | #40 | reward | c60/reward | 1 |  | claude-haiku-5-5 | 1750 | end | 3517 | 149 | 0 | 0 | 15 |  |
| 131 | #40 | narrate | c60/text | 1 |  | claude-haiku-5-5 | 6651 | end | 789 | 991 | 645 | 0 | 389 |  |
| 132 | #41 | judge | c61/judge | 1 |  | claude-haiku-5-5 | 1808 | end | 464 | 176 | 669 | 0 | 219 |  |
| 133 | #41 | reward | c61/reward | 1 |  | claude-haiku-5-5 | 2299 | end | 3511 | 198 | 0 | 0 | 13 |  |
| 134 | #41 | narrate | c61/text | 1 |  | claude-haiku-5-5 | 9930 | end | 764 | 1685 | 645 | 0 | 463 |  |
| 135 | #41 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 5692 | end | 1102 | 1069 | 682 | 0 | 314 |  |
| 136 | #42 | judge | c62/judge | 1 |  | claude-haiku-5-5 | 3512 | end | 446 | 395 | 669 | 0 | 197 |  |
| 137 | #42 | judge | c62/judge | 2 |  | claude-haiku-5-5 | 2148 | end | 501 | 161 | 669 | 0 | 190 |  |
| 138 | #42 | reward | c62/reward | 1 |  | claude-haiku-5-5 | 5043 | end | 3495 | 903 | 0 | 0 | 271 |  |
| 139 | #42 | narrate | c62/text | 1 |  | claude-haiku-5-5 | 5373 | end | 916 | 778 | 645 | 0 | 335 |  |
| 140 | #43 | judge | c63/judge | 1 |  | claude-haiku-5-5 | 1793 | end | 447 | 213 | 669 | 0 | 259 |  |
| 141 | #43 | reward | c63/reward | 1 |  | claude-haiku-5-5 | 3290 | end | 3547 | 511 | 0 | 0 | 233 |  |
| 142 | #43 | narrate | c63/text | 1 |  | claude-haiku-5-5 | 9301 | end | 908 | 1356 | 645 | 0 | 433 |  |
| 143 | #44 | judge | c64/judge | 1 |  | claude-haiku-5-5 | 1942 | end | 442 | 176 | 669 | 0 | 225 |  |
| 144 | #44 | reward | c64/reward | 1 |  | claude-haiku-5-5 | 2826 | end | 3517 | 258 | 0 | 0 | 15 |  |
| 145 | #44 | narrate | c64/text | 1 |  | claude-haiku-5-5 | 6505 | end | 789 | 964 | 645 | 0 | 364 |  |
| 146 | #45 | judge | c65/judge | 1 |  | claude-haiku-5-5 | 1726 | end | 462 | 192 | 669 | 0 | 235 |  |
| 147 | #45 | reward | c65/reward | 1 |  | claude-haiku-5-5 | 2854 | end | 3561 | 453 | 0 | 0 | 172 |  |
| 148 | #45 | narrate | c65/text | 1 |  | claude-haiku-5-5 | 7354 | end | 926 | 1115 | 645 | 0 | 413 |  |
| 149 | #45 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 4741 | end | 1183 | 482 | 682 | 0 | 423 |  |
| 150 | #45 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 3763 | end | 1212 | 435 | 682 | 0 | 389 |  |
| 151 | #46 | judge | c66/judge | 1 |  | claude-haiku-5-5 | 1409 | end | 447 | 143 | 669 | 0 | 194 |  |
| 152 | #46 | reward | c66/reward | 1 |  | claude-haiku-5-5 | 4045 | end | 3451 | 792 | 0 | 0 | 420 |  |
| 153 | #46 | narrate | c66/text | 1 |  | claude-haiku-5-5 | 7074 | end | 830 | 1013 | 645 | 0 | 371 |  |
| 154 | #47 | judge | c67/judge | 1 |  | claude-haiku-5-5 | 2292 | end | 443 | 172 | 669 | 0 | 215 |  |
| 155 | #47 | reward | c67/reward | 1 |  | claude-haiku-5-5 | 4444 | end | 3461 | 873 | 0 | 0 | 406 |  |
| 156 | #47 | narrate | c67/text | 1 |  | claude-haiku-5-5 | 6207 | end | 850 | 961 | 645 | 0 | 300 |  |
| 157 | #48 | judge | c68/judge | 1 |  | claude-haiku-5-5 | 3116 | end | 444 | 405 | 669 | 0 | 164 |  |
| 158 | #48 | reward | c68/reward | 1 |  | claude-haiku-5-5 | 3510 | end | 3495 | 520 | 0 | 0 | 240 |  |
| 159 | #48 | narrate | c68/text | 1 |  | claude-haiku-5-5 | 7211 | end | 767 | 1037 | 645 | 0 | 456 |  |
| 160 | #49 | judge | c69/judge | 1 |  | claude-haiku-5-5 | 1986 | end | 448 | 217 | 669 | 0 | 259 |  |
| 161 | #49 | reward | c69/reward | 1 |  | claude-haiku-5-5 | 3410 | end | 3589 | 557 | 0 | 0 | 224 |  |
| 162 | #49 | narrate | c69/text | 1 |  | claude-haiku-5-5 | 7962 | end | 972 | 1180 | 645 | 0 | 573 |  |
| 163 | #49 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7461 | end | 1277 | 1130 | 682 | 0 | 335 |  |
| 164 | #50 | judge | c70/judge | 1 |  | claude-haiku-5-5 | 1562 | end | 442 | 177 | 669 | 0 | 217 |  |
| 165 | #50 | reward | c70/reward | 1 |  | claude-haiku-5-5 | 3503 | end | 3525 | 514 | 0 | 0 | 240 |  |
| 166 | #50 | narrate | c70/text | 1 |  | claude-haiku-5-5 | 7187 | end | 776 | 921 | 645 | 0 | 223 |  |
| 167 | #51 | judge | c71/judge | 1 |  | claude-haiku-5-5 | 4210 | end | 452 | 554 | 669 | 0 | 213 |  |
| 168 | #51 | judge | c71/judge | 2 |  | claude-haiku-5-5 | 3458 | end | 507 | 466 | 669 | 0 | 174 |  |
| 169 | #51 | reward | c71/reward | 1 |  | claude-haiku-5-5 | 4067 | end | 3553 | 795 | 0 | 0 | 250 |  |
| 170 | #51 | narrate | c71/text | 1 |  | claude-haiku-5-5 | 6409 | end | 910 | 787 | 645 | 0 | 450 |  |
| 171 | #52 | judge | c72/judge | 1 |  | claude-haiku-5-5 | 3653 | end | 454 | 396 | 669 | 0 | 172 |  |
| 172 | #52 | reward | c72/reward | 1 |  | claude-haiku-5-5 | 3169 | end | 3435 | 437 | 0 | 0 | 144 |  |
| 173 | #52 | narrate | c72/text | 1 |  | claude-haiku-5-5 | 6418 | end | 732 | 942 | 645 | 0 | 414 |  |
| 174 | #53 | judge | c73/judge | 1 |  | claude-haiku-5-5 | 1838 | end | 456 | 187 | 669 | 0 | 225 |  |
| 175 | #53 | reward | c73/reward | 1 |  | claude-haiku-5-5 | 3612 | end | 3527 | 252 | 0 | 0 | 105 |  |
| 176 | #53 | narrate | c73/text | 1 |  | claude-haiku-5-5 | 6801 | end | 784 | 1007 | 645 | 0 | 372 |  |
| 177 | #54 | judge | c74/judge | 1 |  | claude-haiku-5-5 | 4939 | end | 464 | 813 | 669 | 0 | 211 |  |
| 178 | #54 | judge | c74/judge | 2 |  | claude-haiku-5-5 | 3310 | end | 519 | 470 | 669 | 0 | 196 |  |
| 179 | #54 | reward | c74/reward | 1 |  | claude-haiku-5-5 | 2335 | end | 3535 | 163 | 0 | 0 | 15 |  |
| 180 | #54 | narrate | c74/text | 1 |  | claude-haiku-5-5 | 9663 | end | 807 | 1673 | 645 | 0 | 386 |  |
| 181 | #55 | judge | c75/judge | 1 |  | claude-haiku-5-5 | 3521 | end | 458 | 465 | 669 | 0 | 195 |  |
| 182 | #55 | judge | c75/judge | 2 |  | claude-haiku-5-5 | 2064 | end | 513 | 175 | 669 | 0 | 217 |  |
| 183 | #55 | reward | c75/reward | 1 |  | claude-haiku-5-5 | 3000 | end | 3545 | 533 | 0 | 0 | 159 |  |
| 184 | #55 | narrate | c75/text | 1 |  | claude-haiku-5-5 | 8571 | end | 888 | 1580 | 645 | 0 | 418 |  |
| 185 | #56 | judge | c76/judge | 1 |  | claude-haiku-5-5 | 4656 | end | 450 | 584 | 669 | 0 | 255 |  |
| 186 | #56 | judge | c76/judge | 2 |  | claude-haiku-5-5 | 4202 | end | 505 | 554 | 669 | 0 | 210 |  |
| 187 | #56 | reward | c76/reward | 1 |  | claude-haiku-5-5 | 2360 | end | 3523 | 365 | 0 | 0 | 234 |  |
| 188 | #56 | narrate | c76/text | 1 |  | claude-haiku-5-5 | 7505 | end | 780 | 1298 | 645 | 0 | 360 |  |
| 189 | #57 | judge | c77/judge | 1 |  | claude-haiku-5-5 | 3117 | end | 461 | 429 | 669 | 0 | 156 |  |
| 190 | #57 | reward | c77/reward | 1 |  | claude-haiku-5-5 | 3646 | end | 3513 | 230 | 0 | 0 | 105 |  |
| 191 | #57 | narrate | c77/text | 1 |  | claude-haiku-5-5 | 6077 | end | 770 | 1085 | 645 | 0 | 292 |  |
| 192 | #58 | judge | c78/judge | 1 |  | claude-haiku-5-5 | 2540 | end | 448 | 234 | 669 | 0 | 274 |  |
| 193 | #58 | reward | c78/reward | 1 |  | claude-haiku-5-5 | 3222 | end | 3571 | 481 | 0 | 0 | 181 |  |
| 194 | #58 | narrate | c78/text | 1 |  | claude-haiku-5-5 | 8434 | end | 938 | 1245 | 645 | 0 | 543 |  |
| 195 | #58 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6012 | end | 1131 | 1095 | 682 | 0 | 326 |  |
| 196 | #59 | judge | c79/judge | 1 |  | claude-haiku-5-5 | 3533 | end | 442 | 340 | 669 | 0 | 181 |  |
| 197 | #59 | reward | c79/reward | 1 |  | claude-haiku-5-5 | 3928 | end | 3509 | 724 | 0 | 0 | 300 |  |
| 198 | #59 | narrate | c79/text | 1 |  | claude-haiku-5-5 | 6494 | end | 840 | 969 | 645 | 0 | 409 |  |
| 199 | #60 | judge | c80/judge | 1 |  | claude-haiku-5-5 | 1603 | end | 464 | 185 | 669 | 0 | 226 |  |
| 200 | #60 | reward | c80/reward | 1 |  | claude-haiku-5-5 | 3070 | end | 3553 | 310 | 0 | 0 | 15 |  |
| 201 | #60 | narrate | c80/text | 1 |  | claude-haiku-5-5 | 9381 | end | 810 | 1280 | 645 | 0 | 655 |  |
| 202 | #60 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 4556 | end | 1259 | 604 | 682 | 0 | 523 |  |
| 203 | #60 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 6062 | end | 1288 | 995 | 682 | 0 | 287 |  |
