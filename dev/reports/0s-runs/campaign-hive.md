# 0s 長局 hive 帳本

自動產生（tests/real-ai；2026-12-09T22:33:19.042Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 169 | 160228 | 140765 | 94217 | 645 | 0 | 0 | 1001.9 | 0.0874 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| #2 | 2 | narrate | 4139 | 0 | 0.0010 |
| #3 | 4 | judge、reward、narrate | 8334 | 0 | 0.0016 |
| #4 | 5 | narrate、judge、relate、reward | 9677 | 0 | 0.0017 |
| #6 | 3 | narrate | 6892 | 0 | 0.0017 |
| #7 | 3 | judge、reward、narrate | 6772 | 0 | 0.0012 |
| #8 | 4 | judge、reward、narrate | 9049 | 0 | 0.0018 |
| #9 | 7 | narrate | 15849 | 0 | 0.0041 |
| #10 | 6 | narrate、flavor_roster、judge、relate、reward | 14175 | 0 | 0.0030 |
| #13 | 2 | narrate | 4211 | 0 | 0.0010 |
| #14 | 2 | narrate | 3302 | 0 | 0.0007 |
| #15 | 3 | narrate | 6596 | 0 | 0.0016 |
| #16 | 3 | judge、reward、narrate | 6940 | 0 | 0.0013 |
| #17 | 1 | narrate | 2230 | 0 | 0.0005 |
| #18 | 2 | narrate | 4493 | 0 | 0.0012 |
| #21 | 4 | narrate | 9574 | 0 | 0.0026 |
| #23 | 18 | narrate | 49686 | 0 | 0.0129 |
| #24 | 1 | narrate | 1704 | 0 | 0.0004 |
| #25 | 4 | narrate、flavor_roster、relate | 10983 | 0 | 0.0030 |
| #27 | 3 | judge、reward、narrate | 7361 | 0 | 0.0016 |
| #28 | 1 | narrate | 2265 | 0 | 0.0005 |
| #29 | 4 | judge、reward、narrate | 9128 | 0 | 0.0019 |
| #30 | 3 | narrate | 5677 | 0 | 0.0012 |
| #31 | 5 | narrate | 13455 | 0 | 0.0032 |
| #32 | 12 | narrate | 32041 | 0 | 0.0082 |
| #33 | 7 | narrate | 17559 | 0 | 0.0042 |
| #34 | 5 | judge、reward、narrate、flavor_roster | 11971 | 0 | 0.0025 |
| #35 | 3 | judge、reward、narrate | 6849 | 0 | 0.0013 |
| #36 | 4 | judge、relate、reward、narrate | 8410 | 0 | 0.0016 |
| #37 | 4 | judge、reward、narrate | 8106 | 0 | 0.0014 |
| #39 | 3 | judge、reward、narrate | 6397 | 0 | 0.0011 |
| #40 | 4 | judge、relate、reward、narrate | 7693 | 0 | 0.0012 |
| #41 | 3 | judge、reward、narrate | 6387 | 0 | 0.0011 |
| #42 | 4 | judge、reward、narrate | 8745 | 0 | 0.0017 |
| #43 | 4 | judge、relate、reward、narrate | 8288 | 0 | 0.0015 |
| #44 | 3 | judge、reward、narrate | 7053 | 0 | 0.0015 |
| #45 | 4 | judge、reward、narrate、flavor_roster | 9724 | 0 | 0.0020 |
| #46 | 4 | judge、reward、narrate、flavor_roster | 9749 | 0 | 0.0021 |
| #47 | 4 | judge、reward、narrate | 8084 | 0 | 0.0014 |
| #48 | 3 | judge、reward、narrate | 8511 | 0 | 0.0020 |
| #49 | 4 | judge、reward、narrate、flavor_roster | 9993 | 0 | 0.0021 |
| #50 | 4 | judge、relate、reward、narrate | 7803 | 0 | 0.0013 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | #2 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 6079 | end | 609 | 959 | 0 | 645 | 211 |  |
| 2 | #2 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 4888 | end | 583 | 698 | 645 | 0 | 257 |  |
| 3 | #3 | judge | c3/judge | 1 |  | claude-haiku-5-5 | 3996 | end | 455 | 571 | 669 | 0 | 195 |  |
| 4 | #3 | judge | c3/judge | 2 |  | claude-haiku-5-5 | 2275 | end | 510 | 182 | 669 | 0 | 227 |  |
| 5 | #3 | reward | c3/reward | 1 |  | claude-haiku-5-5 | 3950 | end | 2326 | 509 | 0 | 0 | 231 |  |
| 6 | #3 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 7049 | end | 808 | 990 | 645 | 0 | 414 |  |
| 7 | #4 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 5927 | end | 551 | 803 | 645 | 0 | 220 |  |
| 8 | #4 | judge | c5/judge | 1 |  | claude-haiku-5-5 | 2183 | end | 497 | 171 | 669 | 0 | 214 |  |
| 9 | #4 | relate | c5/relate | 1 |  | claude-haiku-5-5 | 1195 | end | 452 | 76 | 698 | 0 | 84 |  |
| 10 | #4 | reward | c5/reward | 1 |  | claude-haiku-5-5 | 3205 | end | 2266 | 307 | 0 | 0 | 148 |  |
| 11 | #4 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 5551 | end | 922 | 975 | 645 | 0 | 223 |  |
| 12 | #6 | narrate | / | 1 |  | claude-haiku-5-5 | 7630 | end | 510 | 1216 | 645 | 0 | 305 |  |
| 13 | #6 | narrate | c7/text | 1 |  | claude-haiku-5-5 | 6100 | end | 628 | 829 | 645 | 0 | 321 |  |
| 14 | #6 | narrate | c8/text | 1 |  | claude-haiku-5-5 | 9585 | end | 850 | 924 | 645 | 0 | 481 |  |
| 15 | #7 | judge | c10/judge | 1 |  | claude-haiku-5-5 | 3127 | end | 464 | 415 | 669 | 0 | 260 |  |
| 16 | #7 | reward | c10/reward | 1 |  | claude-haiku-5-5 | 2012 | end | 2380 | 154 | 0 | 0 | 15 |  |
| 17 | #7 | narrate | c10/text | 1 |  | claude-haiku-5-5 | 6539 | end | 1000 | 1045 | 645 | 0 | 439 |  |
| 18 | #8 | judge | c11/judge | 1 |  | claude-haiku-5-5 | 4164 | end | 470 | 516 | 669 | 0 | 176 |  |
| 19 | #8 | judge | c11/judge | 2 |  | claude-haiku-5-5 | 2678 | end | 525 | 219 | 669 | 0 | 243 |  |
| 20 | #8 | reward | c11/reward | 1 |  | claude-haiku-5-5 | 2607 | end | 2350 | 184 | 0 | 0 | 15 |  |
| 21 | #8 | narrate | c11/text | 1 |  | claude-haiku-5-5 | 9453 | end | 974 | 1828 | 645 | 0 | 456 |  |
| 22 | #9 | narrate | / | 1 |  | claude-haiku-5-5 | 6359 | end | 402 | 1146 | 645 | 0 | 338 |  |
| 23 | #9 | narrate | c12/text | 1 |  | claude-haiku-5-5 | 3960 | end | 527 | 606 | 645 | 0 | 182 |  |
| 24 | #9 | narrate | / | 1 |  | claude-haiku-5-5 | 6909 | end | 424 | 1200 | 645 | 0 | 288 |  |
| 25 | #9 | narrate | c13/text | 1 |  | claude-haiku-5-5 | 9099 | end | 782 | 1536 | 645 | 0 | 330 |  |
| 26 | #9 | narrate | / | 1 |  | claude-haiku-5-5 | 3986 | end | 576 | 477 | 645 | 0 | 390 |  |
| 27 | #9 | narrate | c14/text | 1 |  | claude-haiku-5-5 | 6050 | end | 672 | 872 | 645 | 0 | 331 |  |
| 28 | #9 | narrate | c15/text | 1 |  | claude-haiku-5-5 | 7877 | end | 733 | 1381 | 645 | 0 | 308 |  |
| 29 | #10 | narrate | c16/text | 1 |  | claude-haiku-5-5 | 8388 | end | 676 | 1216 | 645 | 0 | 452 |  |
| 30 | #10 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7283 | end | 1071 | 1114 | 682 | 0 | 347 |  |
| 31 | #10 | judge | c17/judge | 1 |  | claude-haiku-5-5 | 3656 | end | 501 | 536 | 669 | 0 | 216 |  |
| 32 | #10 | relate | c17/relate | 1 |  | claude-haiku-5-5 | 4134 | end | 462 | 341 | 698 | 0 | 100 |  |
| 33 | #10 | reward | c17/reward | 1 |  | claude-haiku-5-5 | 2413 | end | 2317 | 213 | 0 | 0 | 113 |  |
| 34 | #10 | narrate | c17/text | 1 |  | claude-haiku-5-5 | 7925 | end | 1153 | 1236 | 645 | 0 | 524 |  |
| 35 | #13 | narrate | / | 1 |  | claude-haiku-5-5 | 6990 | end | 458 | 1007 | 645 | 0 | 302 |  |
| 36 | #13 | narrate | c19/text | 1 |  | claude-haiku-5-5 | 6067 | end | 635 | 821 | 645 | 0 | 292 |  |
| 37 | #14 | narrate | / | 1 |  | claude-haiku-5-5 | 3502 | end | 332 | 378 | 645 | 0 | 301 |  |
| 38 | #14 | narrate | c21/text | 1 |  | claude-haiku-5-5 | 4939 | end | 573 | 729 | 645 | 0 | 185 |  |
| 39 | #15 | narrate | c22/text | 1 |  | claude-haiku-5-5 | 5818 | end | 870 | 864 | 645 | 0 | 290 |  |
| 40 | #15 | narrate | / | 1 |  | claude-haiku-5-5 | 6551 | end | 378 | 1090 | 645 | 0 | 293 |  |
| 41 | #15 | narrate | c23/text | 1 |  | claude-haiku-5-5 | 5354 | end | 718 | 741 | 645 | 0 | 323 |  |
| 42 | #16 | judge | c25/judge | 1 |  | claude-haiku-5-5 | 4137 | end | 451 | 557 | 669 | 0 | 208 |  |
| 43 | #16 | reward | c25/reward | 1 |  | claude-haiku-5-5 | 2724 | end | 2368 | 195 | 0 | 0 | 15 |  |
| 44 | #16 | narrate | c25/text | 1 |  | claude-haiku-5-5 | 7725 | end | 961 | 1094 | 645 | 0 | 408 |  |
| 45 | #17 | narrate | c26/text | 1 |  | claude-haiku-5-5 | 6065 | end | 658 | 927 | 645 | 0 | 321 |  |
| 46 | #18 | narrate | / | 1 |  | claude-haiku-5-5 | 6503 | end | 404 | 1112 | 645 | 0 | 311 |  |
| 47 | #18 | narrate | c28/text | 1 |  | claude-haiku-5-5 | 6820 | end | 703 | 984 | 645 | 0 | 311 |  |
| 48 | #21 | narrate | / | 1 |  | claude-haiku-5-5 | 9836 | end | 448 | 1590 | 645 | 0 | 393 |  |
| 49 | #21 | narrate | c30/text | 1 |  | claude-haiku-5-5 | 5396 | end | 708 | 834 | 645 | 0 | 297 |  |
| 50 | #21 | narrate | / | 1 |  | claude-haiku-5-5 | 6185 | end | 394 | 984 | 645 | 0 | 311 |  |
| 51 | #21 | narrate | c31/text | 1 |  | claude-haiku-5-5 | 7628 | end | 660 | 1376 | 645 | 0 | 268 |  |
| 52 | #23 | narrate | / | 1 |  | claude-haiku-5-5 | 6041 | end | 380 | 1066 | 645 | 0 | 330 |  |
| 53 | #23 | narrate | c33/text | 1 |  | claude-haiku-5-5 | 6228 | end | 769 | 985 | 645 | 0 | 201 |  |
| 54 | #23 | narrate | / | 1 |  | claude-haiku-5-5 | 15273 | end | 840 | 1332 | 645 | 0 | 243 |  |
| 55 | #23 | narrate | / | 1 |  | claude-haiku-5-5 | 13547 | end | 854 | 1207 | 645 | 0 | 170 |  |
| 56 | #23 | narrate | / | 1 |  | claude-haiku-5-5 | 16715 | end | 738 | 1808 | 645 | 0 | 208 |  |
| 57 | #23 | narrate | / | 1 |  | claude-haiku-5-5 | 8213 | end | 750 | 1350 | 645 | 0 | 181 |  |
| 58 | #23 | narrate | / | 1 |  | claude-haiku-5-5 | 8226 | end | 874 | 1502 | 645 | 0 | 204 |  |
| 59 | #23 | narrate | / | 1 |  | claude-haiku-5-5 | 8092 | end | 808 | 1294 | 645 | 0 | 228 |  |
| 60 | #23 | narrate | / | 1 |  | claude-haiku-5-5 | 8339 | end | 854 | 1320 | 645 | 0 | 180 |  |
| 61 | #23 | narrate | / | 1 |  | claude-haiku-5-5 | 8723 | end | 792 | 1531 | 645 | 0 | 223 |  |
| 62 | #23 | narrate | / | 1 |  | claude-haiku-5-5 | 5718 | end | 654 | 954 | 645 | 0 | 139 |  |
| 63 | #23 | narrate | / | 1 |  | claude-haiku-5-5 | 6134 | end | 758 | 1002 | 645 | 0 | 150 |  |
| 64 | #23 | narrate | / | 1 |  | claude-haiku-5-5 | 6711 | end | 674 | 1124 | 645 | 0 | 166 |  |
| 65 | #23 | narrate | c34/text | 1 |  | claude-haiku-5-5 | 9739 | end | 3120 | 1273 | 645 | 0 | 505 |  |
| 66 | #23 | narrate | / | 1 |  | claude-haiku-5-5 | 5372 | end | 486 | 735 | 645 | 0 | 286 |  |
| 67 | #23 | narrate | c35/text | 1 |  | claude-haiku-5-5 | 9775 | end | 903 | 1372 | 645 | 0 | 450 |  |
| 68 | #23 | narrate | c36/text | 1 |  | claude-haiku-5-5 | 9048 | end | 821 | 1479 | 645 | 0 | 367 |  |
| 69 | #23 | narrate | c37/text | 1 |  | claude-haiku-5-5 | 6657 | end | 652 | 1015 | 645 | 0 | 399 |  |
| 70 | #24 | narrate | c38/text | 1 |  | claude-haiku-5-5 | 4263 | end | 459 | 600 | 645 | 0 | 197 |  |
| 71 | #25 | narrate | c39/text | 1 |  | claude-haiku-5-5 | 8057 | end | 662 | 1377 | 645 | 0 | 337 |  |
| 72 | #25 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 9416 | end | 1132 | 1729 | 682 | 0 | 367 |  |
| 73 | #25 | relate | c40/relate | 1 |  | claude-haiku-5-5 | 3225 | end | 262 | 337 | 698 | 0 | 87 |  |
| 74 | #25 | narrate | c40/text | 1 |  | claude-haiku-5-5 | 11170 | end | 933 | 1881 | 645 | 0 | 594 |  |
| 75 | #27 | judge | c41/judge | 1 |  | claude-haiku-5-5 | 4219 | end | 497 | 553 | 669 | 0 | 242 |  |
| 76 | #27 | reward | c41/reward | 1 |  | claude-haiku-5-5 | 2324 | end | 2332 | 156 | 0 | 0 | 15 |  |
| 77 | #27 | narrate | c41/text | 1 |  | claude-haiku-5-5 | 9058 | end | 876 | 1633 | 645 | 0 | 420 |  |
| 78 | #28 | narrate | c42/text | 1 |  | claude-haiku-5-5 | 5887 | end | 757 | 863 | 645 | 0 | 315 |  |
| 79 | #29 | judge | c43/judge | 1 |  | claude-haiku-5-5 | 3740 | end | 490 | 519 | 669 | 0 | 143 |  |
| 80 | #29 | judge | c43/judge | 2 |  | claude-haiku-5-5 | 2139 | end | 545 | 202 | 669 | 0 | 245 |  |
| 81 | #29 | reward | c43/reward | 1 |  | claude-haiku-5-5 | 3615 | end | 2368 | 357 | 0 | 0 | 232 |  |
| 82 | #29 | narrate | c43/text | 1 |  | claude-haiku-5-5 | 8963 | end | 940 | 1724 | 645 | 0 | 448 |  |
| 83 | #30 | narrate | / | 1 |  | claude-haiku-5-5 | 3367 | end | 462 | 365 | 645 | 0 | 311 |  |
| 84 | #30 | narrate | c44/text | 1 |  | claude-haiku-5-5 | 6694 | end | 596 | 977 | 645 | 0 | 415 |  |
| 85 | #30 | narrate | c45/text | 1 |  | claude-haiku-5-5 | 5229 | end | 559 | 783 | 645 | 0 | 213 |  |
| 86 | #31 | narrate | c46/text | 1 |  | claude-haiku-5-5 | 5984 | end | 529 | 886 | 645 | 0 | 334 |  |
| 87 | #31 | narrate | c47/text | 1 |  | claude-haiku-5-5 | 6887 | end | 578 | 969 | 645 | 0 | 248 |  |
| 88 | #31 | narrate | / | 1 |  | claude-haiku-5-5 | 9289 | end | 872 | 1189 | 645 | 0 | 144 |  |
| 89 | #31 | narrate | / | 1 |  | claude-haiku-5-5 | 7682 | end | 672 | 1096 | 645 | 0 | 143 |  |
| 90 | #31 | narrate | c48/text | 1 |  | claude-haiku-5-5 | 7916 | end | 2299 | 1140 | 645 | 0 | 490 |  |
| 91 | #32 | narrate | c49/text | 1 |  | claude-haiku-5-5 | 4503 | end | 465 | 755 | 645 | 0 | 130 |  |
| 92 | #32 | narrate | c50/text | 1 |  | claude-haiku-5-5 | 6119 | end | 514 | 833 | 645 | 0 | 201 |  |
| 93 | #32 | narrate | / | 1 |  | claude-haiku-5-5 | 16160 | end | 850 | 1226 | 645 | 0 | 194 |  |
| 94 | #32 | narrate | / | 1 |  | claude-haiku-5-5 | 14972 | end | 698 | 1110 | 645 | 0 | 136 |  |
| 95 | #32 | narrate | / | 1 |  | claude-haiku-5-5 | 15203 | end | 636 | 1377 | 645 | 0 | 145 |  |
| 96 | #32 | narrate | / | 1 |  | claude-haiku-5-5 | 7969 | end | 608 | 1384 | 645 | 0 | 199 |  |
| 97 | #32 | narrate | / | 1 |  | claude-haiku-5-5 | 7546 | end | 526 | 1338 | 645 | 0 | 174 |  |
| 98 | #32 | narrate | / | 1 |  | claude-haiku-5-5 | 8673 | end | 654 | 1399 | 645 | 0 | 181 |  |
| 99 | #32 | narrate | / | 1 |  | claude-haiku-5-5 | 6392 | end | 608 | 1056 | 645 | 0 | 121 |  |
| 100 | #32 | narrate | / | 1 |  | claude-haiku-5-5 | 7595 | end | 648 | 1355 | 645 | 0 | 175 |  |
| 101 | #32 | narrate | / | 1 |  | claude-haiku-5-5 | 5576 | end | 484 | 949 | 645 | 0 | 141 |  |
| 102 | #32 | narrate | c51/text | 1 |  | claude-haiku-5-5 | 10311 | end | 3380 | 1448 | 645 | 0 | 684 |  |
| 103 | #33 | narrate | c52/text | 1 |  | claude-haiku-5-5 | 6036 | end | 465 | 846 | 645 | 0 | 325 |  |
| 104 | #33 | narrate | c53/text | 1 |  | claude-haiku-5-5 | 6784 | end | 514 | 917 | 645 | 0 | 226 |  |
| 105 | #33 | narrate | / | 1 |  | claude-haiku-5-5 | 10574 | end | 812 | 1187 | 645 | 0 | 145 |  |
| 106 | #33 | narrate | / | 1 |  | claude-haiku-5-5 | 8513 | end | 606 | 964 | 645 | 0 | 134 |  |
| 107 | #33 | narrate | / | 1 |  | claude-haiku-5-5 | 7442 | end | 670 | 1052 | 645 | 0 | 197 |  |
| 108 | #33 | narrate | c54/text | 1 |  | claude-haiku-5-5 | 7114 | end | 2483 | 1048 | 645 | 0 | 426 |  |
| 109 | #33 | narrate | c55/text | 1 |  | claude-haiku-5-5 | 6578 | end | 457 | 1023 | 645 | 0 | 251 |  |
| 110 | #34 | judge | c56/judge | 1 |  | claude-haiku-5-5 | 3388 | end | 494 | 473 | 669 | 0 | 209 |  |
| 111 | #34 | judge | c56/judge | 2 |  | claude-haiku-5-5 | 1733 | end | 549 | 214 | 669 | 0 | 247 |  |
| 112 | #34 | reward | c56/reward | 1 |  | claude-haiku-5-5 | 4779 | end | 2368 | 564 | 0 | 0 | 356 |  |
| 113 | #34 | narrate | c56/text | 1 |  | claude-haiku-5-5 | 8440 | end | 936 | 1446 | 645 | 0 | 367 |  |
| 114 | #34 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7519 | end | 1099 | 1163 | 682 | 0 | 359 |  |
| 115 | #35 | judge | c57/judge | 1 |  | claude-haiku-5-5 | 3545 | end | 510 | 547 | 669 | 0 | 221 |  |
| 116 | #35 | reward | c57/reward | 1 |  | claude-haiku-5-5 | 3534 | end | 2358 | 331 | 0 | 0 | 104 |  |
| 117 | #35 | narrate | c57/text | 1 |  | claude-haiku-5-5 | 7018 | end | 855 | 934 | 645 | 0 | 351 |  |
| 118 | #36 | judge | c58/judge | 1 |  | claude-haiku-5-5 | 2038 | end | 485 | 172 | 669 | 0 | 217 |  |
| 119 | #36 | relate | c58/relate | 1 |  | claude-haiku-5-5 | 3365 | end | 422 | 419 | 698 | 0 | 99 |  |
| 120 | #36 | reward | c58/reward | 1 |  | claude-haiku-5-5 | 2923 | end | 2244 | 237 | 0 | 0 | 15 |  |
| 121 | #36 | narrate | c58/text | 1 |  | claude-haiku-5-5 | 8386 | end | 918 | 1501 | 645 | 0 | 360 |  |
| 122 | #37 | judge | c59/judge | 1 |  | claude-haiku-5-5 | 2907 | end | 496 | 335 | 669 | 0 | 153 |  |
| 123 | #37 | judge | c59/judge | 2 |  | claude-haiku-5-5 | 3524 | end | 551 | 370 | 669 | 0 | 159 |  |
| 124 | #37 | reward | c59/reward | 1 |  | claude-haiku-5-5 | 2759 | end | 2278 | 257 | 0 | 0 | 15 |  |
| 125 | #37 | narrate | c59/text | 1 |  | claude-haiku-5-5 | 7724 | end | 775 | 1061 | 645 | 0 | 387 |  |
| 126 | #39 | judge | c60/judge | 1 |  | claude-haiku-5-5 | 3587 | end | 509 | 505 | 669 | 0 | 208 |  |
| 127 | #39 | reward | c60/reward | 1 |  | claude-haiku-5-5 | 2006 | end | 2358 | 103 | 0 | 0 | 15 |  |
| 128 | #39 | narrate | c60/text | 1 |  | claude-haiku-5-5 | 4783 | end | 855 | 753 | 645 | 0 | 261 |  |
| 129 | #40 | judge | c61/judge | 1 |  | claude-haiku-5-5 | 2022 | end | 516 | 169 | 669 | 0 | 214 |  |
| 130 | #40 | relate | c61/relate | 1 |  | claude-haiku-5-5 | 3133 | end | 426 | 267 | 698 | 0 | 102 |  |
| 131 | #40 | reward | c61/reward | 1 |  | claude-haiku-5-5 | 2005 | end | 2290 | 158 | 0 | 0 | 104 |  |
| 132 | #40 | narrate | c61/text | 1 |  | claude-haiku-5-5 | 6273 | end | 908 | 947 | 645 | 0 | 334 |  |
| 133 | #41 | judge | c62/judge | 1 |  | claude-haiku-5-5 | 4147 | end | 494 | 564 | 669 | 0 | 179 |  |
| 134 | #41 | reward | c62/reward | 1 |  | claude-haiku-5-5 | 3517 | end | 2318 | 460 | 0 | 0 | 137 |  |
| 135 | #41 | narrate | c62/text | 1 |  | claude-haiku-5-5 | 3219 | end | 856 | 381 | 645 | 0 | 331 |  |
| 136 | #42 | judge | c63/judge | 1 |  | claude-haiku-5-5 | 4856 | end | 484 | 641 | 669 | 0 | 250 |  |
| 137 | #42 | judge | c63/judge | 2 |  | claude-haiku-5-5 | 1988 | end | 539 | 230 | 669 | 0 | 272 |  |
| 138 | #42 | reward | c63/reward | 1 |  | claude-haiku-5-5 | 3903 | end | 2394 | 538 | 0 | 0 | 165 |  |
| 139 | #42 | narrate | c63/text | 1 |  | claude-haiku-5-5 | 7333 | end | 891 | 1045 | 645 | 0 | 439 |  |
| 140 | #43 | judge | c64/judge | 1 |  | claude-haiku-5-5 | 1575 | end | 515 | 165 | 669 | 0 | 206 |  |
| 141 | #43 | relate | c64/relate | 1 |  | claude-haiku-5-5 | 3984 | end | 434 | 287 | 698 | 0 | 93 |  |
| 142 | #43 | reward | c64/reward | 1 |  | claude-haiku-5-5 | 2827 | end | 2258 | 315 | 0 | 0 | 109 |  |
| 143 | #43 | narrate | c64/text | 1 |  | claude-haiku-5-5 | 7368 | end | 958 | 1344 | 645 | 0 | 353 |  |
| 144 | #44 | judge | c65/judge | 1 |  | claude-haiku-5-5 | 4324 | end | 498 | 563 | 669 | 0 | 190 |  |
| 145 | #44 | reward | c65/reward | 1 |  | claude-haiku-5-5 | 1798 | end | 2286 | 140 | 0 | 0 | 15 |  |
| 146 | #44 | narrate | c65/text | 1 |  | claude-haiku-5-5 | 8521 | end | 783 | 1469 | 645 | 0 | 282 |  |
| 147 | #45 | judge | c66/judge | 1 |  | claude-haiku-5-5 | 2086 | end | 502 | 182 | 669 | 0 | 223 |  |
| 148 | #45 | reward | c66/reward | 1 |  | claude-haiku-5-5 | 2918 | end | 2306 | 269 | 0 | 0 | 15 |  |
| 149 | #45 | narrate | c66/text | 1 |  | claude-haiku-5-5 | 9443 | end | 782 | 1356 | 645 | 0 | 409 |  |
| 150 | #45 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7160 | end | 1158 | 1173 | 682 | 0 | 347 |  |
| 151 | #46 | judge | c67/judge | 1 |  | claude-haiku-5-5 | 3373 | end | 483 | 444 | 669 | 0 | 182 |  |
| 152 | #46 | reward | c67/reward | 1 |  | claude-haiku-5-5 | 2839 | end | 2208 | 200 | 0 | 0 | 15 |  |
| 153 | #46 | narrate | c67/text | 1 |  | claude-haiku-5-5 | 7459 | end | 694 | 1135 | 645 | 0 | 501 |  |
| 154 | #46 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7299 | end | 1179 | 1410 | 682 | 0 | 365 |  |
| 155 | #47 | judge | c68/judge | 1 |  | claude-haiku-5-5 | 3899 | end | 491 | 473 | 669 | 0 | 192 |  |
| 156 | #47 | judge | c68/judge | 2 |  | claude-haiku-5-5 | 1694 | end | 546 | 186 | 669 | 0 | 223 |  |
| 157 | #47 | reward | c68/reward | 1 |  | claude-haiku-5-5 | 2878 | end | 2348 | 271 | 0 | 0 | 15 |  |
| 158 | #47 | narrate | c68/text | 1 |  | claude-haiku-5-5 | 6256 | end | 845 | 941 | 645 | 0 | 328 |  |
| 159 | #48 | judge | c69/judge | 1 |  | claude-haiku-5-5 | 4577 | end | 510 | 533 | 669 | 0 | 258 |  |
| 160 | #48 | reward | c69/reward | 1 |  | claude-haiku-5-5 | 3288 | end | 2480 | 549 | 0 | 0 | 248 |  |
| 161 | #48 | narrate | c69/text | 1 |  | claude-haiku-5-5 | 11960 | end | 1024 | 2101 | 645 | 0 | 513 |  |
| 162 | #49 | judge | c70/judge | 1 |  | claude-haiku-5-5 | 2309 | end | 508 | 242 | 669 | 0 | 271 |  |
| 163 | #49 | reward | c70/reward | 1 |  | claude-haiku-5-5 | 3411 | end | 2402 | 275 | 0 | 0 | 15 |  |
| 164 | #49 | narrate | c70/text | 1 |  | claude-haiku-5-5 | 10044 | end | 878 | 1422 | 645 | 0 | 587 |  |
| 165 | #49 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7026 | end | 1115 | 1155 | 682 | 0 | 288 |  |
| 166 | #50 | judge | c71/judge | 1 |  | claude-haiku-5-5 | 3523 | end | 514 | 419 | 669 | 0 | 192 |  |
| 167 | #50 | relate | c71/relate | 1 |  | claude-haiku-5-5 | 951 | end | 376 | 84 | 698 | 0 | 93 |  |
| 168 | #50 | reward | c71/reward | 1 |  | claude-haiku-5-5 | 2419 | end | 2257 | 366 | 0 | 0 | 179 |  |
| 169 | #50 | narrate | c71/text | 1 |  | claude-haiku-5-5 | 6092 | end | 944 | 831 | 645 | 0 | 414 |  |
