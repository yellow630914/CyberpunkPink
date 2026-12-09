# 0s 長局 hive 帳本

自動產生（tests/real-ai；2026-12-09T22:45:15.902Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 349 | 356238 | 245547 | 184030 | 645 | 0 | 0 | 1770.3 | 0.1603 |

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
| #51 | 4 | judge、reward、narrate、flavor_roster | 10276 | 0 | 0.0022 |
| #52 | 3 | judge、reward、narrate | 6484 | 0 | 0.0011 |
| #53 | 3 | judge、reward、narrate | 6570 | 0 | 0.0012 |
| #54 | 3 | judge、reward、narrate | 6383 | 0 | 0.0011 |
| #55 | 3 | judge、reward、narrate | 6588 | 0 | 0.0012 |
| #56 | 3 | judge、reward、narrate | 6991 | 0 | 0.0013 |
| #57 | 4 | judge、reward、narrate | 8224 | 0 | 0.0015 |
| #58 | 7 | judge、relate、reward、narrate | 14665 | 0 | 0.0031 |
| #59 | 5 | judge、reward、narrate、flavor_roster | 12206 | 0 | 0.0027 |
| #60 | 5 | judge、reward、narrate、flavor_roster | 12241 | 0 | 0.0026 |
| #61 | 3 | judge、reward、narrate | 6394 | 0 | 0.0011 |
| #62 | 3 | judge、reward、narrate | 6690 | 0 | 0.0012 |
| #63 | 4 | judge、reward、narrate、flavor_roster | 8826 | 0 | 0.0015 |
| #64 | 3 | judge、reward、narrate | 6704 | 0 | 0.0012 |
| #65 | 4 | judge、reward、narrate | 8877 | 0 | 0.0018 |
| #67 | 4 | judge、relate、reward、narrate | 9389 | 0 | 0.0020 |
| #68 | 4 | judge、relate、reward、narrate | 8574 | 0 | 0.0014 |
| #69 | 5 | judge、relate、reward、narrate | 10934 | 0 | 0.0021 |
| #70 | 3 | judge、reward、narrate | 6807 | 0 | 0.0012 |
| #71 | 3 | judge、reward、narrate | 6735 | 0 | 0.0013 |
| #72 | 4 | judge、reward、narrate | 8227 | 0 | 0.0015 |
| #73 | 3 | judge、reward、narrate | 6917 | 0 | 0.0013 |
| #74 | 3 | judge、reward、narrate | 6678 | 0 | 0.0012 |
| #75 | 4 | judge、reward、narrate | 8182 | 0 | 0.0015 |
| #76 | 6 | judge、relate、reward、narrate | 11575 | 0 | 0.0019 |
| #77 | 4 | judge、relate、reward、narrate | 9265 | 0 | 0.0019 |
| #78 | 5 | judge、relate、reward、narrate | 10349 | 0 | 0.0020 |
| #79 | 3 | judge、reward、narrate | 6510 | 0 | 0.0012 |
| #80 | 4 | judge、reward、narrate | 8169 | 0 | 0.0015 |
| #81 | 4 | judge、reward、narrate | 8234 | 0 | 0.0014 |
| #82 | 4 | judge、reward、narrate、flavor_roster | 10318 | 0 | 0.0022 |
| #83 | 4 | judge、reward、narrate | 8563 | 0 | 0.0016 |
| #85 | 6 | judge、reward、narrate、flavor_roster | 14190 | 0 | 0.0030 |
| #87 | 5 | judge、relate、reward、narrate | 9751 | 0 | 0.0015 |
| #88 | 5 | judge、reward、narrate、flavor_roster | 11802 | 0 | 0.0022 |
| #89 | 5 | judge、relate、reward、narrate | 9293 | 0 | 0.0014 |
| #90 | 4 | judge、reward、narrate | 8061 | 0 | 0.0014 |
| #91 | 4 | judge、relate、reward、narrate | 8960 | 0 | 0.0017 |
| #92 | 4 | judge、relate、reward、narrate | 7688 | 0 | 0.0012 |
| #93 | 4 | judge、reward、narrate | 8225 | 0 | 0.0014 |
| #94 | 3 | judge、reward、narrate | 6570 | 0 | 0.0012 |
| #97 | 5 | judge、relate、reward、narrate | 9691 | 0 | 0.0016 |
| #98 | 5 | judge、relate、reward、narrate | 9860 | 0 | 0.0017 |
| #99 | 3 | judge、reward、narrate | 6553 | 0 | 0.0012 |
| #100 | 3 | judge、reward、narrate | 6416 | 0 | 0.0011 |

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
| 170 | #51 | judge | c72/judge | 1 |  | claude-haiku-5-5 | 2303 | end | 490 | 232 | 669 | 0 | 263 |  |
| 171 | #51 | reward | c72/reward | 1 |  | claude-haiku-5-5 | 3451 | end | 2348 | 446 | 0 | 0 | 221 |  |
| 172 | #51 | narrate | c72/text | 1 |  | claude-haiku-5-5 | 9031 | end | 946 | 1622 | 645 | 0 | 460 |  |
| 173 | #51 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6510 | end | 1141 | 1055 | 682 | 0 | 341 |  |
| 174 | #52 | judge | c73/judge | 1 |  | claude-haiku-5-5 | 2590 | end | 497 | 191 | 669 | 0 | 229 |  |
| 175 | #52 | reward | c73/reward | 1 |  | claude-haiku-5-5 | 2667 | end | 2354 | 173 | 0 | 0 | 15 |  |
| 176 | #52 | narrate | c73/text | 1 |  | claude-haiku-5-5 | 7542 | end | 851 | 1104 | 645 | 0 | 527 |  |
| 177 | #53 | judge | c74/judge | 1 |  | claude-haiku-5-5 | 4340 | end | 497 | 481 | 669 | 0 | 167 |  |
| 178 | #53 | reward | c74/reward | 1 |  | claude-haiku-5-5 | 2695 | end | 2258 | 273 | 0 | 0 | 15 |  |
| 179 | #53 | narrate | c74/text | 1 |  | claude-haiku-5-5 | 6148 | end | 755 | 992 | 645 | 0 | 297 |  |
| 180 | #54 | judge | c75/judge | 1 |  | claude-haiku-5-5 | 3513 | end | 501 | 442 | 669 | 0 | 149 |  |
| 181 | #54 | reward | c75/reward | 1 |  | claude-haiku-5-5 | 2960 | end | 2254 | 297 | 0 | 0 | 15 |  |
| 182 | #54 | narrate | c75/text | 1 |  | claude-haiku-5-5 | 5577 | end | 751 | 824 | 645 | 0 | 280 |  |
| 183 | #55 | judge | c76/judge | 1 |  | claude-haiku-5-5 | 2259 | end | 502 | 167 | 669 | 0 | 211 |  |
| 184 | #55 | reward | c76/reward | 1 |  | claude-haiku-5-5 | 2780 | end | 2310 | 353 | 0 | 0 | 144 |  |
| 185 | #55 | narrate | c76/text | 1 |  | claude-haiku-5-5 | 7505 | end | 807 | 1135 | 645 | 0 | 385 |  |
| 186 | #56 | judge | c77/judge | 1 |  | claude-haiku-5-5 | 3957 | end | 508 | 452 | 669 | 0 | 272 |  |
| 187 | #56 | reward | c77/reward | 1 |  | claude-haiku-5-5 | 3126 | end | 2418 | 314 | 0 | 0 | 104 |  |
| 188 | #56 | narrate | c77/text | 1 |  | claude-haiku-5-5 | 6926 | end | 915 | 1070 | 645 | 0 | 360 |  |
| 189 | #57 | judge | c78/judge | 1 |  | claude-haiku-5-5 | 3377 | end | 495 | 435 | 669 | 0 | 161 |  |
| 190 | #57 | judge | c78/judge | 2 |  | claude-haiku-5-5 | 3366 | end | 550 | 472 | 669 | 0 | 208 |  |
| 191 | #57 | reward | c78/reward | 1 |  | claude-haiku-5-5 | 3614 | end | 2288 | 195 | 0 | 0 | 15 |  |
| 192 | #57 | narrate | c78/text | 1 |  | claude-haiku-5-5 | 6943 | end | 785 | 1021 | 645 | 0 | 403 |  |
| 193 | #58 | judge | c79/judge | 1 |  | claude-haiku-5-5 | 4393 | end | 515 | 543 | 669 | 0 | 165 |  |
| 194 | #58 | judge | c79/judge | 2 |  | claude-haiku-5-5 | 4685 | end | 593 | 622 | 669 | 0 | 205 |  |
| 195 | #58 | relate | c79/relate | 1 |  | claude-haiku-5-5 | 3219 | end | 412 | 277 | 698 | 0 | 92 |  |
| 196 | #58 | reward | c79/reward | 1 |  | claude-haiku-5-5 | 1770 | end | 2236 | 143 | 0 | 0 | 15 |  |
| 197 | #58 | narrate | c79/text | 1 |  | claude-haiku-5-5 | 6479 | end | 898 | 1174 | 645 | 0 | 272 |  |
| 198 | #58 | narrate | / | 1 |  | claude-haiku-5-5 | 7071 | end | 424 | 1288 | 645 | 0 | 282 |  |
| 199 | #58 | narrate | c80/text | 1 |  | claude-haiku-5-5 | 5967 | end | 628 | 941 | 645 | 0 | 332 |  |
| 200 | #59 | judge | c81/judge | 1 |  | claude-haiku-5-5 | 3310 | end | 494 | 387 | 669 | 0 | 216 |  |
| 201 | #59 | judge | c81/judge | 2 |  | claude-haiku-5-5 | 1499 | end | 549 | 154 | 669 | 0 | 194 |  |
| 202 | #59 | reward | c81/reward | 1 |  | claude-haiku-5-5 | 4076 | end | 2288 | 478 | 0 | 0 | 203 |  |
| 203 | #59 | narrate | c81/text | 1 |  | claude-haiku-5-5 | 12537 | end | 788 | 2241 | 645 | 0 | 641 |  |
| 204 | #59 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 5428 | end | 1149 | 1013 | 682 | 0 | 330 |  |
| 205 | #60 | judge | c82/judge | 1 |  | claude-haiku-5-5 | 3722 | end | 496 | 478 | 669 | 0 | 278 |  |
| 206 | #60 | judge | c82/judge | 2 |  | claude-haiku-5-5 | 2649 | end | 572 | 220 | 669 | 0 | 245 |  |
| 207 | #60 | reward | c82/reward | 1 |  | claude-haiku-5-5 | 3104 | end | 2374 | 354 | 0 | 0 | 110 |  |
| 208 | #60 | narrate | c82/text | 1 |  | claude-haiku-5-5 | 10544 | end | 884 | 1934 | 645 | 0 | 445 |  |
| 209 | #60 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6428 | end | 1142 | 1122 | 682 | 0 | 391 |  |
| 210 | #61 | judge | c83/judge | 1 |  | claude-haiku-5-5 | 1329 | end | 490 | 166 | 669 | 0 | 208 |  |
| 211 | #61 | reward | c83/reward | 1 |  | claude-haiku-5-5 | 3400 | end | 2290 | 377 | 0 | 0 | 229 |  |
| 212 | #61 | narrate | c83/text | 1 |  | claude-haiku-5-5 | 6803 | end | 772 | 985 | 645 | 0 | 435 |  |
| 213 | #62 | judge | c84/judge | 1 |  | claude-haiku-5-5 | 1751 | end | 490 | 185 | 669 | 0 | 224 |  |
| 214 | #62 | reward | c84/reward | 1 |  | claude-haiku-5-5 | 3245 | end | 2334 | 428 | 0 | 0 | 241 |  |
| 215 | #62 | narrate | c84/text | 1 |  | claude-haiku-5-5 | 6664 | end | 816 | 1123 | 645 | 0 | 308 |  |
| 216 | #63 | judge | c85/judge | 1 |  | claude-haiku-5-5 | 2359 | end | 498 | 213 | 669 | 0 | 250 |  |
| 217 | #63 | reward | c85/reward | 1 |  | claude-haiku-5-5 | 3384 | end | 2338 | 253 | 0 | 0 | 102 |  |
| 218 | #63 | narrate | c85/text | 1 |  | claude-haiku-5-5 | 5208 | end | 848 | 809 | 645 | 0 | 306 |  |
| 219 | #63 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 5226 | end | 1102 | 769 | 682 | 0 | 365 |  |
| 220 | #64 | judge | c86/judge | 1 |  | claude-haiku-5-5 | 2254 | end | 502 | 182 | 669 | 0 | 219 |  |
| 221 | #64 | reward | c86/reward | 1 |  | claude-haiku-5-5 | 2948 | end | 2340 | 374 | 0 | 0 | 146 |  |
| 222 | #64 | narrate | c86/text | 1 |  | claude-haiku-5-5 | 7434 | end | 837 | 1155 | 645 | 0 | 471 |  |
| 223 | #65 | judge | c87/judge | 1 |  | claude-haiku-5-5 | 3640 | end | 508 | 498 | 669 | 0 | 200 |  |
| 224 | #65 | judge | c87/judge | 2 |  | claude-haiku-5-5 | 2361 | end | 563 | 202 | 669 | 0 | 238 |  |
| 225 | #65 | reward | c87/reward | 1 |  | claude-haiku-5-5 | 4902 | end | 2354 | 562 | 0 | 0 | 220 |  |
| 226 | #65 | narrate | c87/text | 1 |  | claude-haiku-5-5 | 9500 | end | 818 | 1389 | 645 | 0 | 616 |  |
| 227 | #67 | judge | c88/judge | 1 |  | claude-haiku-5-5 | 3459 | end | 486 | 454 | 669 | 0 | 208 |  |
| 228 | #67 | relate | c88/relate | 1 |  | claude-haiku-5-5 | 3775 | end | 484 | 331 | 698 | 0 | 95 |  |
| 229 | #67 | reward | c88/reward | 1 |  | claude-haiku-5-5 | 2604 | end | 2345 | 263 | 0 | 0 | 104 |  |
| 230 | #67 | narrate | c88/text | 1 |  | claude-haiku-5-5 | 12246 | end | 1014 | 2000 | 645 | 0 | 486 |  |
| 231 | #68 | judge | c89/judge | 1 |  | claude-haiku-5-5 | 2377 | end | 531 | 249 | 669 | 0 | 274 |  |
| 232 | #68 | relate | c89/relate | 1 |  | claude-haiku-5-5 | 3851 | end | 612 | 276 | 698 | 0 | 82 |  |
| 233 | #68 | reward | c89/reward | 1 |  | claude-haiku-5-5 | 2340 | end | 2466 | 304 | 0 | 0 | 138 |  |
| 234 | #68 | narrate | c89/text | 1 |  | claude-haiku-5-5 | 7093 | end | 1090 | 1034 | 645 | 0 | 396 |  |
| 235 | #69 | judge | c90/judge | 1 |  | claude-haiku-5-5 | 2376 | end | 485 | 200 | 669 | 0 | 220 |  |
| 236 | #69 | relate | c90/relate | 1 |  | claude-haiku-5-5 | 1307 | end | 550 | 76 | 698 | 0 | 87 |  |
| 237 | #69 | reward | c90/reward | 1 |  | claude-haiku-5-5 | 3881 | end | 2372 | 537 | 0 | 0 | 224 |  |
| 238 | #69 | relate | c90/relate | 2 |  | claude-haiku-5-5 | 3686 | end | 582 | 426 | 698 | 0 | 90 |  |
| 239 | #69 | narrate | c90/text | 1 |  | claude-haiku-5-5 | 10881 | end | 1058 | 1938 | 645 | 0 | 467 |  |
| 240 | #70 | judge | c91/judge | 1 |  | claude-haiku-5-5 | 3142 | end | 512 | 411 | 669 | 0 | 205 |  |
| 241 | #70 | reward | c91/reward | 1 |  | claude-haiku-5-5 | 4396 | end | 2412 | 254 | 0 | 0 | 15 |  |
| 242 | #70 | narrate | c91/text | 1 |  | claude-haiku-5-5 | 6743 | end | 909 | 995 | 645 | 0 | 394 |  |
| 243 | #71 | judge | c92/judge | 1 |  | claude-haiku-5-5 | 1574 | end | 501 | 202 | 669 | 0 | 241 |  |
| 244 | #71 | reward | c92/reward | 1 |  | claude-haiku-5-5 | 3078 | end | 2346 | 273 | 0 | 0 | 109 |  |
| 245 | #71 | narrate | c92/text | 1 |  | claude-haiku-5-5 | 7392 | end | 824 | 1275 | 645 | 0 | 353 |  |
| 246 | #72 | judge | c93/judge | 1 |  | claude-haiku-5-5 | 4018 | end | 489 | 551 | 669 | 0 | 152 |  |
| 247 | #72 | judge | c93/judge | 2 |  | claude-haiku-5-5 | 1867 | end | 544 | 191 | 669 | 0 | 220 |  |
| 248 | #72 | reward | c93/reward | 1 |  | claude-haiku-5-5 | 3362 | end | 2320 | 434 | 0 | 0 | 108 |  |
| 249 | #72 | narrate | c93/text | 1 |  | claude-haiku-5-5 | 5886 | end | 798 | 917 | 645 | 0 | 305 |  |
| 250 | #73 | judge | c94/judge | 1 |  | claude-haiku-5-5 | 2144 | end | 494 | 249 | 669 | 0 | 276 |  |
| 251 | #73 | reward | c94/reward | 1 |  | claude-haiku-5-5 | 3457 | end | 2434 | 532 | 0 | 0 | 236 |  |
| 252 | #73 | narrate | c94/text | 1 |  | claude-haiku-5-5 | 6485 | end | 912 | 982 | 645 | 0 | 292 |  |
| 253 | #74 | judge | c95/judge | 1 |  | claude-haiku-5-5 | 1774 | end | 509 | 221 | 669 | 0 | 262 |  |
| 254 | #74 | reward | c95/reward | 1 |  | claude-haiku-5-5 | 3672 | end | 2426 | 367 | 0 | 0 | 233 |  |
| 255 | #74 | narrate | c95/text | 1 |  | claude-haiku-5-5 | 6839 | end | 904 | 937 | 645 | 0 | 306 |  |
| 256 | #75 | judge | c96/judge | 1 |  | claude-haiku-5-5 | 3760 | end | 493 | 475 | 669 | 0 | 223 |  |
| 257 | #75 | judge | c96/judge | 2 |  | claude-haiku-5-5 | 3724 | end | 548 | 391 | 669 | 0 | 198 |  |
| 258 | #75 | reward | c96/reward | 1 |  | claude-haiku-5-5 | 3076 | end | 2270 | 305 | 0 | 0 | 15 |  |
| 259 | #75 | narrate | c96/text | 1 |  | claude-haiku-5-5 | 6657 | end | 767 | 950 | 645 | 0 | 244 |  |
| 260 | #76 | judge | c97/judge | 1 |  | claude-haiku-5-5 | 4224 | end | 515 | 515 | 669 | 0 | 193 |  |
| 261 | #76 | judge | c97/judge | 2 |  | claude-haiku-5-5 | 4449 | end | 594 | 611 | 669 | 0 | 228 |  |
| 262 | #76 | relate | c97/relate | 1 |  | claude-haiku-5-5 | 1539 | end | 504 | 89 | 698 | 0 | 100 |  |
| 263 | #76 | reward | c97/reward | 1 |  | claude-haiku-5-5 | 3070 | end | 2328 | 453 | 0 | 0 | 197 |  |
| 264 | #76 | relate | c97/relate | 2 |  | claude-haiku-5-5 | 3319 | end | 536 | 315 | 698 | 0 | 90 |  |
| 265 | #76 | narrate | c97/text | 1 |  | claude-haiku-5-5 | 5666 | end | 988 | 748 | 645 | 0 | 381 |  |
| 266 | #77 | judge | c98/judge | 1 |  | claude-haiku-5-5 | 2182 | end | 486 | 229 | 669 | 0 | 249 |  |
| 267 | #77 | relate | c98/relate | 1 |  | claude-haiku-5-5 | 3526 | end | 486 | 304 | 698 | 0 | 94 |  |
| 268 | #77 | reward | c98/reward | 1 |  | claude-haiku-5-5 | 3003 | end | 2347 | 301 | 0 | 0 | 104 |  |
| 269 | #77 | narrate | c98/text | 1 |  | claude-haiku-5-5 | 12727 | end | 1026 | 2074 | 645 | 0 | 463 |  |
| 270 | #78 | judge | c99/judge | 1 |  | claude-haiku-5-5 | 4674 | end | 515 | 547 | 669 | 0 | 200 |  |
| 271 | #78 | judge | c99/judge | 2 |  | claude-haiku-5-5 | 2922 | end | 593 | 419 | 669 | 0 | 193 |  |
| 272 | #78 | relate | c99/relate | 1 |  | claude-haiku-5-5 | 3257 | end | 386 | 336 | 698 | 0 | 80 |  |
| 273 | #78 | reward | c99/reward | 1 |  | claude-haiku-5-5 | 3650 | end | 2210 | 524 | 0 | 0 | 129 |  |
| 274 | #78 | narrate | c99/text | 1 |  | claude-haiku-5-5 | 7803 | end | 848 | 1290 | 645 | 0 | 327 |  |
| 275 | #79 | judge | c100/judge | 1 |  | claude-haiku-5-5 | 3935 | end | 496 | 474 | 669 | 0 | 181 |  |
| 276 | #79 | reward | c100/reward | 1 |  | claude-haiku-5-5 | 2601 | end | 2274 | 269 | 0 | 0 | 115 |  |
| 277 | #79 | narrate | c100/text | 1 |  | claude-haiku-5-5 | 5464 | end | 756 | 927 | 645 | 0 | 263 |  |
| 278 | #80 | judge | c101/judge | 1 |  | claude-haiku-5-5 | 3638 | end | 497 | 504 | 669 | 0 | 203 |  |
| 279 | #80 | judge | c101/judge | 2 |  | claude-haiku-5-5 | 1355 | end | 552 | 146 | 669 | 0 | 195 |  |
| 280 | #80 | reward | c101/reward | 1 |  | claude-haiku-5-5 | 3162 | end | 2264 | 497 | 0 | 0 | 218 |  |
| 281 | #80 | narrate | c101/text | 1 |  | claude-haiku-5-5 | 6447 | end | 746 | 980 | 645 | 0 | 385 |  |
| 282 | #81 | judge | c102/judge | 1 |  | claude-haiku-5-5 | 4057 | end | 491 | 536 | 669 | 0 | 198 |  |
| 283 | #81 | judge | c102/judge | 2 |  | claude-haiku-5-5 | 2203 | end | 546 | 237 | 669 | 0 | 271 |  |
| 284 | #81 | reward | c102/reward | 1 |  | claude-haiku-5-5 | 2965 | end | 2370 | 223 | 0 | 0 | 15 |  |
| 285 | #81 | narrate | c102/text | 1 |  | claude-haiku-5-5 | 6024 | end | 867 | 981 | 645 | 0 | 330 |  |
| 286 | #82 | judge | c103/judge | 1 |  | claude-haiku-5-5 | 2185 | end | 493 | 216 | 669 | 0 | 243 |  |
| 287 | #82 | reward | c103/reward | 1 |  | claude-haiku-5-5 | 3666 | end | 2352 | 437 | 0 | 0 | 212 |  |
| 288 | #82 | narrate | c103/text | 1 |  | claude-haiku-5-5 | 9227 | end | 846 | 1388 | 645 | 0 | 622 |  |
| 289 | #82 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8134 | end | 1183 | 1407 | 682 | 0 | 381 |  |
| 290 | #83 | judge | c104/judge | 1 |  | claude-haiku-5-5 | 4323 | end | 512 | 528 | 669 | 0 | 174 |  |
| 291 | #83 | judge | c104/judge | 2 |  | claude-haiku-5-5 | 3635 | end | 567 | 406 | 669 | 0 | 157 |  |
| 292 | #83 | reward | c104/reward | 1 |  | claude-haiku-5-5 | 2533 | end | 2294 | 266 | 0 | 0 | 116 |  |
| 293 | #83 | narrate | c104/text | 1 |  | claude-haiku-5-5 | 7932 | end | 791 | 1216 | 645 | 0 | 417 |  |
| 294 | #85 | judge | c105/judge | 1 |  | claude-haiku-5-5 | 4197 | end | 510 | 538 | 669 | 0 | 259 |  |
| 295 | #85 | judge | c105/judge | 2 |  | claude-haiku-5-5 | 3080 | end | 545 | 431 | 669 | 0 | 180 |  |
| 296 | #85 | judge | c105/judge | 1 |  | claude-haiku-5-5 | 1955 | end | 565 | 249 | 669 | 0 | 283 |  |
| 297 | #85 | reward | c105/reward | 1 |  | claude-haiku-5-5 | 3345 | end | 2444 | 512 | 0 | 0 | 149 |  |
| 298 | #85 | narrate | c105/text | 1 |  | claude-haiku-5-5 | 9876 | end | 920 | 1655 | 645 | 0 | 471 |  |
| 299 | #85 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6760 | end | 1277 | 1210 | 682 | 0 | 353 |  |
| 300 | #87 | judge | c106/judge | 1 |  | claude-haiku-5-5 | 1786 | end | 515 | 207 | 669 | 0 | 253 |  |
| 301 | #87 | relate | c106/relate | 1 |  | claude-haiku-5-5 | 1308 | end | 506 | 89 | 698 | 0 | 99 |  |
| 302 | #87 | reward | c106/reward | 1 |  | claude-haiku-5-5 | 3142 | end | 2387 | 482 | 0 | 0 | 207 |  |
| 303 | #87 | relate | c106/relate | 2 |  | claude-haiku-5-5 | 3569 | end | 538 | 336 | 698 | 0 | 91 |  |
| 304 | #87 | narrate | c106/text | 1 |  | claude-haiku-5-5 | 6150 | end | 1062 | 919 | 645 | 0 | 366 |  |
| 305 | #88 | judge | c107/judge | 1 |  | claude-haiku-5-5 | 1712 | end | 498 | 211 | 669 | 0 | 250 |  |
| 306 | #88 | reward | c107/reward | 1 |  | claude-haiku-5-5 | 2748 | end | 2362 | 359 | 0 | 0 | 218 |  |
| 307 | #88 | narrate | c107/text | 1 |  | claude-haiku-5-5 | 8524 | end | 928 | 1614 | 645 | 0 | 411 |  |
| 308 | #88 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 2714 | end | 1131 | 393 | 682 | 0 | 357 |  |
| 309 | #88 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 4618 | end | 1160 | 468 | 682 | 0 | 412 |  |
| 310 | #89 | judge | c108/judge | 1 |  | claude-haiku-5-5 | 4279 | end | 516 | 638 | 669 | 0 | 228 |  |
| 311 | #89 | judge | c108/judge | 2 |  | claude-haiku-5-5 | 1540 | end | 595 | 179 | 669 | 0 | 224 |  |
| 312 | #89 | relate | c108/relate | 1 |  | claude-haiku-5-5 | 3586 | end | 438 | 268 | 698 | 0 | 91 |  |
| 313 | #89 | reward | c108/reward | 1 |  | claude-haiku-5-5 | 1797 | end | 2302 | 189 | 0 | 0 | 104 |  |
| 314 | #89 | narrate | c108/text | 1 |  | claude-haiku-5-5 | 3940 | end | 932 | 555 | 645 | 0 | 225 |  |
| 315 | #90 | judge | c109/judge | 1 |  | claude-haiku-5-5 | 4080 | end | 510 | 501 | 669 | 0 | 207 |  |
| 316 | #90 | judge | c109/judge | 2 |  | claude-haiku-5-5 | 1464 | end | 565 | 149 | 669 | 0 | 192 |  |
| 317 | #90 | reward | c109/reward | 1 |  | claude-haiku-5-5 | 2727 | end | 2294 | 253 | 0 | 0 | 15 |  |
| 318 | #90 | narrate | c109/text | 1 |  | claude-haiku-5-5 | 6614 | end | 791 | 1015 | 645 | 0 | 363 |  |
| 319 | #91 | judge | c110/judge | 1 |  | claude-haiku-5-5 | 2601 | end | 526 | 238 | 669 | 0 | 262 |  |
| 320 | #91 | relate | c110/relate | 1 |  | claude-haiku-5-5 | 3400 | end | 554 | 277 | 698 | 0 | 91 |  |
| 321 | #91 | reward | c110/reward | 1 |  | claude-haiku-5-5 | 2664 | end | 2408 | 374 | 0 | 0 | 123 |  |
| 322 | #91 | narrate | c110/text | 1 |  | claude-haiku-5-5 | 9453 | end | 1052 | 1519 | 645 | 0 | 471 |  |
| 323 | #92 | judge | c111/judge | 1 |  | claude-haiku-5-5 | 2033 | end | 516 | 190 | 669 | 0 | 225 |  |
| 324 | #92 | relate | c111/relate | 1 |  | claude-haiku-5-5 | 1142 | end | 464 | 77 | 698 | 0 | 84 |  |
| 325 | #92 | reward | c111/reward | 1 |  | claude-haiku-5-5 | 1639 | end | 2328 | 128 | 0 | 0 | 104 |  |
| 326 | #92 | narrate | c111/text | 1 |  | claude-haiku-5-5 | 7262 | end | 938 | 1035 | 645 | 0 | 563 |  |
| 327 | #93 | judge | c112/judge | 1 |  | claude-haiku-5-5 | 4196 | end | 511 | 484 | 669 | 0 | 215 |  |
| 328 | #93 | judge | c112/judge | 2 |  | claude-haiku-5-5 | 1644 | end | 566 | 193 | 669 | 0 | 220 |  |
| 329 | #93 | reward | c112/reward | 1 |  | claude-haiku-5-5 | 2963 | end | 2398 | 275 | 0 | 0 | 15 |  |
| 330 | #93 | narrate | c112/text | 1 |  | claude-haiku-5-5 | 6514 | end | 895 | 920 | 645 | 0 | 417 |  |
| 331 | #94 | judge | c113/judge | 1 |  | claude-haiku-5-5 | 1677 | end | 502 | 188 | 669 | 0 | 228 |  |
| 332 | #94 | reward | c113/reward | 1 |  | claude-haiku-5-5 | 4021 | end | 2306 | 581 | 0 | 0 | 269 |  |
| 333 | #94 | narrate | c113/text | 1 |  | claude-haiku-5-5 | 6212 | end | 803 | 876 | 645 | 0 | 375 |  |
| 334 | #97 | judge | c114/judge | 1 |  | claude-haiku-5-5 | 1542 | end | 484 | 187 | 669 | 0 | 231 |  |
| 335 | #97 | relate | c114/relate | 1 |  | claude-haiku-5-5 | 911 | end | 452 | 79 | 698 | 0 | 91 |  |
| 336 | #97 | reward | c114/reward | 1 |  | claude-haiku-5-5 | 1849 | end | 2314 | 197 | 0 | 0 | 104 |  |
| 337 | #97 | relate | c114/relate | 2 |  | claude-haiku-5-5 | 3138 | end | 484 | 288 | 698 | 0 | 89 |  |
| 338 | #97 | narrate | c114/text | 1 |  | claude-haiku-5-5 | 9203 | end | 940 | 1556 | 645 | 0 | 435 |  |
| 339 | #98 | judge | c115/judge | 1 |  | claude-haiku-5-5 | 4187 | end | 486 | 469 | 669 | 0 | 173 |  |
| 340 | #98 | relate | c115/relate | 1 |  | claude-haiku-5-5 | 1597 | end | 446 | 101 | 698 | 0 | 105 |  |
| 341 | #98 | reward | c115/reward | 1 |  | claude-haiku-5-5 | 3162 | end | 2307 | 356 | 0 | 0 | 104 |  |
| 342 | #98 | relate | c115/relate | 2 |  | claude-haiku-5-5 | 3439 | end | 478 | 367 | 698 | 0 | 91 |  |
| 343 | #98 | narrate | c115/text | 1 |  | claude-haiku-5-5 | 8116 | end | 968 | 1172 | 645 | 0 | 447 |  |
| 344 | #99 | judge | c116/judge | 1 |  | claude-haiku-5-5 | 2592 | end | 501 | 230 | 669 | 0 | 256 |  |
| 345 | #99 | reward | c116/reward | 1 |  | claude-haiku-5-5 | 2712 | end | 2312 | 349 | 0 | 0 | 242 |  |
| 346 | #99 | narrate | c116/text | 1 |  | claude-haiku-5-5 | 6915 | end | 794 | 1053 | 645 | 0 | 319 |  |
| 347 | #100 | judge | c117/judge | 1 |  | claude-haiku-5-5 | 3429 | end | 507 | 408 | 669 | 0 | 182 |  |
| 348 | #100 | reward | c117/reward | 1 |  | claude-haiku-5-5 | 2391 | end | 2344 | 209 | 0 | 0 | 103 |  |
| 349 | #100 | narrate | c117/text | 1 |  | claude-haiku-5-5 | 5469 | end | 826 | 808 | 645 | 0 | 386 |  |
