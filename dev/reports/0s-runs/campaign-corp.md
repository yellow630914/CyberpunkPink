# 0s 長局 corp 帳本

自動產生（tests/real-ai；2026-12-09T22:33:14.559Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 179 | 195763 | 123941 | 89726 | 1351 | 0 | 0 | 877.3 | 0.0826 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| #1 | 4 | judge、reward、narrate、flavor_roster | 8712 | 0 | 0.0016 |
| #2 | 7 | narrate、flavor_roster、judge、reward、relate | 14869 | 0 | 0.0025 |
| #3 | 3 | narrate | 6377 | 0 | 0.0016 |
| #5 | 2 | narrate | 3914 | 0 | 0.0009 |
| #6 | 6 | narrate | 14273 | 0 | 0.0033 |
| #7 | 5 | narrate | 13192 | 0 | 0.0033 |
| #8 | 6 | narrate | 16018 | 0 | 0.0039 |
| #11 | 1 | narrate | 1662 | 0 | 0.0003 |
| #12 | 3 | judge、reward、narrate | 7002 | 0 | 0.0014 |
| #13 | 3 | judge、reward、narrate | 6435 | 0 | 0.0011 |
| #14 | 3 | judge、reward、narrate | 6379 | 0 | 0.0012 |
| #15 | 3 | judge、reward、narrate | 6482 | 0 | 0.0012 |
| #16 | 6 | judge、reward、narrate、flavor_roster | 14378 | 0 | 0.0029 |
| #17 | 3 | judge、reward、narrate | 6307 | 0 | 0.0012 |
| #18 | 4 | judge、reward、narrate | 7943 | 0 | 0.0014 |
| #19 | 3 | judge、reward、narrate | 6516 | 0 | 0.0012 |
| #20 | 3 | judge、reward、narrate | 6459 | 0 | 0.0012 |
| #21 | 4 | judge、reward、narrate | 8370 | 0 | 0.0016 |
| #22 | 4 | judge、reward、narrate、flavor_roster | 9889 | 0 | 0.0021 |
| #23 | 3 | judge、reward、narrate | 6711 | 0 | 0.0013 |
| #24 | 4 | judge、reward、narrate | 7963 | 0 | 0.0014 |
| #25 | 4 | judge、reward、narrate | 8751 | 0 | 0.0018 |
| #26 | 7 | judge、reward、narrate、flavor_roster | 16973 | 0 | 0.0037 |
| #27 | 4 | judge、reward、narrate、flavor_roster | 10134 | 0 | 0.0022 |
| #28 | 4 | judge、reward、narrate、flavor_roster | 10044 | 0 | 0.0021 |
| #29 | 3 | judge、reward、narrate | 6111 | 0 | 0.0010 |
| #30 | 3 | judge、reward、narrate | 6250 | 0 | 0.0011 |
| #31 | 3 | judge、reward、narrate | 6970 | 0 | 0.0014 |
| #32 | 3 | judge、reward、narrate | 7180 | 0 | 0.0015 |
| #33 | 3 | judge、reward、narrate | 6601 | 0 | 0.0012 |
| #34 | 3 | judge、reward、narrate | 6495 | 0 | 0.0012 |
| #35 | 4 | judge、reward、narrate、flavor_roster | 10448 | 0 | 0.0023 |
| #36 | 3 | judge、reward、narrate | 6396 | 0 | 0.0012 |
| #37 | 5 | judge、reward、narrate、flavor_roster | 11612 | 0 | 0.0021 |
| #38 | 5 | judge、reward、narrate、flavor_roster | 13885 | 0 | 0.0031 |
| #39 | 4 | judge、reward、narrate、flavor_roster | 10465 | 0 | 0.0023 |
| #40 | 3 | judge、reward、narrate | 6671 | 0 | 0.0013 |
| #41 | 3 | judge、reward、narrate | 6370 | 0 | 0.0012 |
| #42 | 4 | judge、reward、narrate、flavor_roster | 8939 | 0 | 0.0016 |
| #43 | 5 | judge、reward、narrate、flavor_roster | 12456 | 0 | 0.0025 |
| #44 | 4 | judge、reward、narrate、flavor_roster | 9543 | 0 | 0.0020 |
| #45 | 3 | judge、reward、narrate | 7133 | 0 | 0.0015 |
| #46 | 4 | judge、reward、narrate | 8371 | 0 | 0.0016 |
| #47 | 3 | judge、reward、narrate | 6813 | 0 | 0.0014 |
| #48 | 4 | judge、reward、narrate | 8327 | 0 | 0.0016 |
| #49 | 5 | judge、reward、narrate、flavor_roster | 11561 | 0 | 0.0020 |
| #50 | 3 | judge、reward、narrate | 6431 | 0 | 0.0012 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | #1 | judge | c1/judge | 1 |  | claude-haiku-5-5 | 2535 | end | 464 | 179 | 0 | 669 | 217 |  |
| 2 | #1 | reward | c1/reward | 1 |  | claude-haiku-5-5 | 2317 | end | 2278 | 175 | 0 | 0 | 15 |  |
| 3 | #1 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 3456 | end | 834 | 406 | 645 | 0 | 347 |  |
| 4 | #1 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7571 | end | 1152 | 1228 | 0 | 682 | 341 |  |
| 5 | #2 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 5672 | end | 672 | 898 | 645 | 0 | 295 |  |
| 6 | #2 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3896 | end | 1122 | 553 | 682 | 0 | 489 |  |
| 7 | #2 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 3309 | end | 1165 | 376 | 682 | 0 | 349 |  |
| 8 | #2 | judge | c3/judge | 1 |  | claude-haiku-5-5 | 2266 | end | 476 | 199 | 669 | 0 | 234 |  |
| 9 | #2 | reward | c3/reward | 1 |  | claude-haiku-5-5 | 2738 | end | 2368 | 327 | 0 | 0 | 139 |  |
| 10 | #2 | relate | c3/relate | 1 |  | claude-haiku-5-5 | 986 | end | 506 | 81 | 698 | 0 | 93 |  |
| 11 | #2 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 6352 | end | 1173 | 932 | 645 | 0 | 294 |  |
| 12 | #3 | narrate | / | 1 |  | claude-haiku-5-5 | 5845 | end | 444 | 917 | 645 | 0 | 247 |  |
| 13 | #3 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 7170 | end | 614 | 1026 | 645 | 0 | 414 |  |
| 14 | #3 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 5515 | end | 587 | 854 | 645 | 0 | 271 |  |
| 15 | #5 | narrate | c7/text | 1 |  | claude-haiku-5-5 | 5926 | end | 525 | 913 | 645 | 0 | 297 |  |
| 16 | #5 | narrate | c8/text | 1 |  | claude-haiku-5-5 | 4646 | end | 559 | 627 | 645 | 0 | 192 |  |
| 17 | #6 | narrate | c9/text | 1 |  | claude-haiku-5-5 | 6041 | end | 529 | 799 | 645 | 0 | 231 |  |
| 18 | #6 | narrate | / | 1 |  | claude-haiku-5-5 | 5168 | end | 414 | 893 | 645 | 0 | 244 |  |
| 19 | #6 | narrate | c10/text | 1 |  | claude-haiku-5-5 | 6278 | end | 592 | 968 | 645 | 0 | 168 |  |
| 20 | #6 | narrate | c11/text | 1 |  | claude-haiku-5-5 | 7036 | end | 578 | 999 | 645 | 0 | 345 |  |
| 21 | #6 | narrate | / | 1 |  | claude-haiku-5-5 | 6436 | end | 840 | 1050 | 645 | 0 | 143 |  |
| 22 | #6 | narrate | c12/text | 1 |  | claude-haiku-5-5 | 6618 | end | 1785 | 956 | 645 | 0 | 363 |  |
| 23 | #7 | narrate | c13/text | 1 |  | claude-haiku-5-5 | 4094 | end | 465 | 559 | 645 | 0 | 139 |  |
| 24 | #7 | narrate | c14/text | 1 |  | claude-haiku-5-5 | 8219 | end | 514 | 1200 | 645 | 0 | 252 |  |
| 25 | #7 | narrate | / | 1 |  | claude-haiku-5-5 | 7213 | end | 740 | 1208 | 645 | 0 | 186 |  |
| 26 | #7 | narrate | / | 1 |  | claude-haiku-5-5 | 7062 | end | 652 | 1223 | 645 | 0 | 160 |  |
| 27 | #7 | narrate | c15/text | 1 |  | claude-haiku-5-5 | 10295 | end | 1883 | 1523 | 645 | 0 | 496 |  |
| 28 | #8 | narrate | c16/text | 1 |  | claude-haiku-5-5 | 4784 | end | 465 | 762 | 645 | 0 | 197 |  |
| 29 | #8 | narrate | c17/text | 1 |  | claude-haiku-5-5 | 8387 | end | 514 | 1266 | 645 | 0 | 351 |  |
| 30 | #8 | narrate | / | 1 |  | claude-haiku-5-5 | 8378 | end | 834 | 1331 | 645 | 0 | 185 |  |
| 31 | #8 | narrate | / | 1 |  | claude-haiku-5-5 | 6855 | end | 482 | 851 | 645 | 0 | 160 |  |
| 32 | #8 | narrate | / | 1 |  | claude-haiku-5-5 | 8204 | end | 750 | 1245 | 645 | 0 | 179 |  |
| 33 | #8 | narrate | c18/text | 1 |  | claude-haiku-5-5 | 8699 | end | 2518 | 1130 | 645 | 0 | 543 |  |
| 34 | #11 | narrate | c19/text | 1 |  | claude-haiku-5-5 | 3760 | end | 457 | 560 | 645 | 0 | 124 |  |
| 35 | #12 | judge | c20/judge | 1 |  | claude-haiku-5-5 | 2876 | end | 458 | 452 | 669 | 0 | 243 |  |
| 36 | #12 | reward | c20/reward | 1 |  | claude-haiku-5-5 | 3929 | end | 2332 | 493 | 0 | 0 | 15 |  |
| 37 | #12 | narrate | c20/text | 1 |  | claude-haiku-5-5 | 6959 | end | 829 | 1124 | 645 | 0 | 329 |  |
| 38 | #13 | judge | c21/judge | 1 |  | claude-haiku-5-5 | 2509 | end | 456 | 197 | 669 | 0 | 233 |  |
| 39 | #13 | reward | c21/reward | 1 |  | claude-haiku-5-5 | 2853 | end | 2330 | 338 | 0 | 0 | 15 |  |
| 40 | #13 | narrate | c21/text | 1 |  | claude-haiku-5-5 | 6558 | end | 827 | 973 | 645 | 0 | 359 |  |
| 41 | #14 | judge | c22/judge | 1 |  | claude-haiku-5-5 | 3087 | end | 441 | 336 | 669 | 0 | 218 |  |
| 42 | #14 | reward | c22/reward | 1 |  | claude-haiku-5-5 | 2571 | end | 2248 | 179 | 0 | 0 | 15 |  |
| 43 | #14 | narrate | c22/text | 1 |  | claude-haiku-5-5 | 7563 | end | 745 | 1116 | 645 | 0 | 424 |  |
| 44 | #15 | judge | c23/judge | 1 |  | claude-haiku-5-5 | 3915 | end | 463 | 455 | 669 | 0 | 175 |  |
| 45 | #15 | reward | c23/reward | 1 |  | claude-haiku-5-5 | 2872 | end | 2288 | 208 | 0 | 0 | 15 |  |
| 46 | #15 | narrate | c23/text | 1 |  | claude-haiku-5-5 | 6902 | end | 785 | 969 | 645 | 0 | 443 |  |
| 47 | #16 | judge | c24/judge | 1 |  | claude-haiku-5-5 | 3881 | end | 446 | 475 | 669 | 0 | 227 |  |
| 48 | #16 | judge | c24/judge | 2 |  | claude-haiku-5-5 | 2225 | end | 501 | 250 | 669 | 0 | 275 |  |
| 49 | #16 | reward | c24/reward | 1 |  | claude-haiku-5-5 | 2995 | end | 2352 | 399 | 0 | 0 | 138 |  |
| 50 | #16 | narrate | c24/text | 1 |  | claude-haiku-5-5 | 9697 | end | 922 | 1708 | 645 | 0 | 501 |  |
| 51 | #16 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3604 | end | 1175 | 490 | 682 | 0 | 444 |  |
| 52 | #16 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 6847 | end | 1204 | 1109 | 682 | 0 | 352 |  |
| 53 | #17 | judge | c25/judge | 1 |  | claude-haiku-5-5 | 3472 | end | 443 | 427 | 669 | 0 | 162 |  |
| 54 | #17 | reward | c25/reward | 1 |  | claude-haiku-5-5 | 3072 | end | 2222 | 438 | 0 | 0 | 108 |  |
| 55 | #17 | narrate | c25/text | 1 |  | claude-haiku-5-5 | 4769 | end | 704 | 759 | 645 | 0 | 244 |  |
| 56 | #18 | judge | c26/judge | 1 |  | claude-haiku-5-5 | 3901 | end | 449 | 469 | 669 | 0 | 171 |  |
| 57 | #18 | judge | c26/judge | 2 |  | claude-haiku-5-5 | 3146 | end | 504 | 389 | 669 | 0 | 193 |  |
| 58 | #18 | reward | c26/reward | 1 |  | claude-haiku-5-5 | 2564 | end | 2246 | 305 | 0 | 0 | 15 |  |
| 59 | #18 | narrate | c26/text | 1 |  | claude-haiku-5-5 | 6383 | end | 743 | 855 | 645 | 0 | 361 |  |
| 60 | #19 | judge | c27/judge | 1 |  | claude-haiku-5-5 | 1638 | end | 444 | 204 | 669 | 0 | 222 |  |
| 61 | #19 | reward | c27/reward | 1 |  | claude-haiku-5-5 | 2946 | end | 2332 | 314 | 0 | 0 | 15 |  |
| 62 | #19 | narrate | c27/text | 1 |  | claude-haiku-5-5 | 6837 | end | 829 | 1079 | 645 | 0 | 365 |  |
| 63 | #20 | judge | c28/judge | 1 |  | claude-haiku-5-5 | 1505 | end | 451 | 158 | 669 | 0 | 204 |  |
| 64 | #20 | reward | c28/reward | 1 |  | claude-haiku-5-5 | 1700 | end | 2288 | 93 | 0 | 0 | 15 |  |
| 65 | #20 | narrate | c28/text | 1 |  | claude-haiku-5-5 | 7708 | end | 781 | 1374 | 645 | 0 | 336 |  |
| 66 | #21 | judge | c29/judge | 1 |  | claude-haiku-5-5 | 4913 | end | 452 | 710 | 669 | 0 | 170 |  |
| 67 | #21 | judge | c29/judge | 2 |  | claude-haiku-5-5 | 4784 | end | 507 | 581 | 669 | 0 | 163 |  |
| 68 | #21 | reward | c29/reward | 1 |  | claude-haiku-5-5 | 2421 | end | 2304 | 186 | 0 | 0 | 15 |  |
| 69 | #21 | narrate | c29/text | 1 |  | claude-haiku-5-5 | 5761 | end | 797 | 850 | 645 | 0 | 324 |  |
| 70 | #22 | judge | c30/judge | 1 |  | claude-haiku-5-5 | 2415 | end | 447 | 218 | 669 | 0 | 251 |  |
| 71 | #22 | reward | c30/reward | 1 |  | claude-haiku-5-5 | 3295 | end | 2330 | 513 | 0 | 0 | 145 |  |
| 72 | #22 | narrate | c30/text | 1 |  | claude-haiku-5-5 | 8163 | end | 806 | 1208 | 645 | 0 | 431 |  |
| 73 | #22 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7681 | end | 1102 | 1269 | 682 | 0 | 401 |  |
| 74 | #23 | judge | c31/judge | 1 |  | claude-haiku-5-5 | 1793 | end | 436 | 152 | 669 | 0 | 211 |  |
| 75 | #23 | reward | c31/reward | 1 |  | claude-haiku-5-5 | 3429 | end | 2262 | 394 | 0 | 0 | 15 |  |
| 76 | #23 | narrate | c31/text | 1 |  | claude-haiku-5-5 | 8578 | end | 755 | 1398 | 645 | 0 | 399 |  |
| 77 | #24 | judge | c32/judge | 1 |  | claude-haiku-5-5 | 5389 | end | 443 | 563 | 669 | 0 | 145 |  |
| 78 | #24 | judge | c32/judge | 2 |  | claude-haiku-5-5 | 3044 | end | 498 | 391 | 669 | 0 | 205 |  |
| 79 | #24 | reward | c32/reward | 1 |  | claude-haiku-5-5 | 2955 | end | 2244 | 179 | 0 | 0 | 15 |  |
| 80 | #24 | narrate | c32/text | 1 |  | claude-haiku-5-5 | 6313 | end | 737 | 925 | 645 | 0 | 384 |  |
| 81 | #25 | judge | c33/judge | 1 |  | claude-haiku-5-5 | 4529 | end | 452 | 630 | 669 | 0 | 211 |  |
| 82 | #25 | judge | c33/judge | 2 |  | claude-haiku-5-5 | 3145 | end | 487 | 467 | 669 | 0 | 167 |  |
| 83 | #25 | reward | c33/reward | 1 |  | claude-haiku-5-5 | 3407 | end | 2308 | 427 | 0 | 0 | 225 |  |
| 84 | #25 | narrate | c33/text | 1 |  | claude-haiku-5-5 | 7757 | end | 840 | 1157 | 645 | 0 | 372 |  |
| 85 | #26 | judge | c34/judge | 1 |  | claude-haiku-5-5 | 4080 | end | 450 | 627 | 669 | 0 | 298 |  |
| 86 | #26 | judge | c34/judge | 2 |  | claude-haiku-5-5 | 4161 | end | 485 | 526 | 669 | 0 | 197 |  |
| 87 | #26 | judge | c34/judge | 1 |  | claude-haiku-5-5 | 2430 | end | 505 | 194 | 669 | 0 | 233 |  |
| 88 | #26 | reward | c34/reward | 1 |  | claude-haiku-5-5 | 3242 | end | 2314 | 533 | 0 | 0 | 222 |  |
| 89 | #26 | narrate | c34/text | 1 |  | claude-haiku-5-5 | 12080 | end | 908 | 1934 | 645 | 0 | 691 |  |
| 90 | #26 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3948 | end | 1126 | 522 | 682 | 0 | 464 |  |
| 91 | #26 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 8188 | end | 1155 | 1678 | 682 | 0 | 427 |  |
| 92 | #27 | judge | c35/judge | 1 |  | claude-haiku-5-5 | 2715 | end | 465 | 206 | 669 | 0 | 254 |  |
| 93 | #27 | reward | c35/reward | 1 |  | claude-haiku-5-5 | 3183 | end | 2342 | 477 | 0 | 0 | 245 |  |
| 94 | #27 | narrate | c35/text | 1 |  | claude-haiku-5-5 | 9682 | end | 836 | 1435 | 645 | 0 | 700 |  |
| 95 | #27 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6875 | end | 1194 | 1183 | 682 | 0 | 360 |  |
| 96 | #28 | judge | c36/judge | 1 |  | claude-haiku-5-5 | 2348 | end | 452 | 188 | 669 | 0 | 225 |  |
| 97 | #28 | reward | c36/reward | 1 |  | claude-haiku-5-5 | 3632 | end | 2302 | 582 | 0 | 0 | 225 |  |
| 98 | #28 | narrate | c36/text | 1 |  | claude-haiku-5-5 | 8467 | end | 858 | 1342 | 645 | 0 | 405 |  |
| 99 | #28 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6851 | end | 1154 | 1170 | 682 | 0 | 338 |  |
| 100 | #29 | judge | c37/judge | 1 |  | claude-haiku-5-5 | 1680 | end | 452 | 151 | 669 | 0 | 198 |  |
| 101 | #29 | reward | c37/reward | 1 |  | claude-haiku-5-5 | 3508 | end | 2274 | 178 | 0 | 0 | 15 |  |
| 102 | #29 | narrate | c37/text | 1 |  | claude-haiku-5-5 | 6395 | end | 771 | 971 | 645 | 0 | 316 |  |
| 103 | #30 | judge | c38/judge | 1 |  | claude-haiku-5-5 | 1645 | end | 449 | 199 | 669 | 0 | 248 |  |
| 104 | #30 | reward | c38/reward | 1 |  | claude-haiku-5-5 | 3144 | end | 2326 | 397 | 0 | 0 | 211 |  |
| 105 | #30 | narrate | c38/text | 1 |  | claude-haiku-5-5 | 5706 | end | 796 | 769 | 645 | 0 | 343 |  |
| 106 | #31 | judge | c39/judge | 1 |  | claude-haiku-5-5 | 4939 | end | 437 | 450 | 669 | 0 | 228 |  |
| 107 | #31 | reward | c39/reward | 1 |  | claude-haiku-5-5 | 3512 | end | 2360 | 371 | 0 | 0 | 15 |  |
| 108 | #31 | narrate | c39/text | 1 |  | claude-haiku-5-5 | 8145 | end | 857 | 1181 | 645 | 0 | 432 |  |
| 109 | #32 | judge | c40/judge | 1 |  | claude-haiku-5-5 | 1554 | end | 443 | 156 | 669 | 0 | 211 |  |
| 110 | #32 | reward | c40/reward | 1 |  | claude-haiku-5-5 | 3903 | end | 2276 | 641 | 0 | 0 | 293 |  |
| 111 | #32 | narrate | c40/text | 1 |  | claude-haiku-5-5 | 8890 | end | 778 | 1572 | 645 | 0 | 440 |  |
| 112 | #33 | judge | c41/judge | 1 |  | claude-haiku-5-5 | 2317 | end | 444 | 195 | 669 | 0 | 228 |  |
| 113 | #33 | reward | c41/reward | 1 |  | claude-haiku-5-5 | 3779 | end | 2318 | 514 | 0 | 0 | 143 |  |
| 114 | #33 | narrate | c41/text | 1 |  | claude-haiku-5-5 | 6483 | end | 815 | 1001 | 645 | 0 | 392 |  |
| 115 | #34 | judge | c42/judge | 1 |  | claude-haiku-5-5 | 1544 | end | 462 | 172 | 669 | 0 | 213 |  |
| 116 | #34 | reward | c42/reward | 1 |  | claude-haiku-5-5 | 2531 | end | 2328 | 205 | 0 | 0 | 15 |  |
| 117 | #34 | narrate | c42/text | 1 |  | claude-haiku-5-5 | 8234 | end | 825 | 1189 | 645 | 0 | 472 |  |
| 118 | #35 | judge | c43/judge | 1 |  | claude-haiku-5-5 | 2433 | end | 451 | 190 | 669 | 0 | 244 |  |
| 119 | #35 | reward | c43/reward | 1 |  | claude-haiku-5-5 | 3529 | end | 2320 | 532 | 0 | 0 | 270 |  |
| 120 | #35 | narrate | c43/text | 1 |  | claude-haiku-5-5 | 7757 | end | 870 | 1199 | 645 | 0 | 511 |  |
| 121 | #35 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8729 | end | 1111 | 1779 | 682 | 0 | 379 |  |
| 122 | #36 | judge | c44/judge | 1 |  | claude-haiku-5-5 | 1670 | end | 456 | 169 | 669 | 0 | 221 |  |
| 123 | #36 | reward | c44/reward | 1 |  | claude-haiku-5-5 | 3257 | end | 2286 | 509 | 0 | 0 | 221 |  |
| 124 | #36 | narrate | c44/text | 1 |  | claude-haiku-5-5 | 5726 | end | 768 | 894 | 645 | 0 | 358 |  |
| 125 | #37 | judge | c45/judge | 1 |  | claude-haiku-5-5 | 2504 | end | 465 | 203 | 669 | 0 | 251 |  |
| 126 | #37 | reward | c45/reward | 1 |  | claude-haiku-5-5 | 3978 | end | 2326 | 618 | 0 | 0 | 140 |  |
| 127 | #37 | narrate | c45/text | 1 |  | claude-haiku-5-5 | 8646 | end | 912 | 1293 | 645 | 0 | 468 |  |
| 128 | #37 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 2966 | end | 1131 | 405 | 682 | 0 | 387 |  |
| 129 | #37 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 3595 | end | 1160 | 421 | 682 | 0 | 398 |  |
| 130 | #38 | judge | c46/judge | 1 |  | claude-haiku-5-5 | 2188 | end | 462 | 203 | 669 | 0 | 241 |  |
| 131 | #38 | reward | c46/reward | 1 |  | claude-haiku-5-5 | 2806 | end | 2350 | 326 | 0 | 0 | 189 |  |
| 132 | #38 | narrate | c46/text | 1 |  | claude-haiku-5-5 | 9984 | end | 862 | 1807 | 645 | 0 | 445 |  |
| 133 | #38 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7219 | end | 1263 | 1285 | 682 | 0 | 407 |  |
| 134 | #38 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 7457 | end | 1292 | 1357 | 682 | 0 | 393 |  |
| 135 | #39 | judge | c47/judge | 1 |  | claude-haiku-5-5 | 2502 | end | 462 | 231 | 669 | 0 | 272 |  |
| 136 | #39 | reward | c47/reward | 1 |  | claude-haiku-5-5 | 3013 | end | 2366 | 478 | 0 | 0 | 225 |  |
| 137 | #39 | narrate | c47/text | 1 |  | claude-haiku-5-5 | 10122 | end | 864 | 1687 | 645 | 0 | 511 |  |
| 138 | #39 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 11185 | end | 1154 | 1227 | 682 | 0 | 326 |  |
| 139 | #40 | judge | c48/judge | 1 |  | claude-haiku-5-5 | 2068 | end | 450 | 223 | 669 | 0 | 257 |  |
| 140 | #40 | reward | c48/reward | 1 |  | claude-haiku-5-5 | 2862 | end | 2326 | 361 | 0 | 0 | 146 |  |
| 141 | #40 | narrate | c48/text | 1 |  | claude-haiku-5-5 | 8102 | end | 823 | 1174 | 645 | 0 | 483 |  |
| 142 | #41 | judge | c49/judge | 1 |  | claude-haiku-5-5 | 3456 | end | 447 | 383 | 669 | 0 | 157 |  |
| 143 | #41 | reward | c49/reward | 1 |  | claude-haiku-5-5 | 2493 | end | 2222 | 190 | 0 | 0 | 15 |  |
| 144 | #41 | narrate | c49/text | 1 |  | claude-haiku-5-5 | 8305 | end | 719 | 1095 | 645 | 0 | 416 |  |
| 145 | #42 | judge | c50/judge | 1 |  | claude-haiku-5-5 | 1337 | end | 456 | 163 | 669 | 0 | 206 |  |
| 146 | #42 | reward | c50/reward | 1 |  | claude-haiku-5-5 | 4257 | end | 2266 | 488 | 0 | 0 | 15 |  |
| 147 | #42 | narrate | c50/text | 1 |  | claude-haiku-5-5 | 8534 | end | 742 | 1284 | 645 | 0 | 575 |  |
| 148 | #42 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 2947 | end | 1141 | 403 | 682 | 0 | 365 |  |
| 149 | #43 | judge | c51/judge | 1 |  | claude-haiku-5-5 | 1895 | end | 461 | 214 | 669 | 0 | 252 |  |
| 150 | #43 | reward | c51/reward | 1 |  | claude-haiku-5-5 | 3092 | end | 2346 | 330 | 0 | 0 | 213 |  |
| 151 | #43 | narrate | c51/text | 1 |  | claude-haiku-5-5 | 11455 | end | 840 | 2164 | 645 | 0 | 534 |  |
| 152 | #43 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3914 | end | 1233 | 464 | 682 | 0 | 420 |  |
| 153 | #43 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 3212 | end | 1262 | 464 | 682 | 0 | 413 |  |
| 154 | #44 | judge | c52/judge | 1 |  | claude-haiku-5-5 | 1588 | end | 444 | 193 | 669 | 0 | 234 |  |
| 155 | #44 | reward | c52/reward | 1 |  | claude-haiku-5-5 | 2886 | end | 2294 | 269 | 0 | 0 | 15 |  |
| 156 | #44 | narrate | c52/text | 1 |  | claude-haiku-5-5 | 7294 | end | 770 | 1181 | 645 | 0 | 302 |  |
| 157 | #44 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7719 | end | 1099 | 1297 | 682 | 0 | 379 |  |
| 158 | #45 | judge | c53/judge | 1 |  | claude-haiku-5-5 | 1329 | end | 443 | 161 | 669 | 0 | 206 |  |
| 159 | #45 | reward | c53/reward | 1 |  | claude-haiku-5-5 | 4446 | end | 2250 | 634 | 0 | 0 | 295 |  |
| 160 | #45 | narrate | c53/text | 1 |  | claude-haiku-5-5 | 8337 | end | 846 | 1485 | 645 | 0 | 400 |  |
| 161 | #46 | judge | c54/judge | 1 |  | claude-haiku-5-5 | 4358 | end | 458 | 554 | 669 | 0 | 232 |  |
| 162 | #46 | judge | c54/judge | 2 |  | claude-haiku-5-5 | 3300 | end | 513 | 417 | 669 | 0 | 154 |  |
| 163 | #46 | reward | c54/reward | 1 |  | claude-haiku-5-5 | 3942 | end | 2268 | 516 | 0 | 0 | 137 |  |
| 164 | #46 | narrate | c54/text | 1 |  | claude-haiku-5-5 | 6312 | end | 806 | 856 | 645 | 0 | 355 |  |
| 165 | #47 | judge | c55/judge | 1 |  | claude-haiku-5-5 | 4957 | end | 442 | 620 | 669 | 0 | 177 |  |
| 166 | #47 | reward | c55/reward | 1 |  | claude-haiku-5-5 | 3756 | end | 2238 | 453 | 0 | 0 | 232 |  |
| 167 | #47 | narrate | c55/text | 1 |  | claude-haiku-5-5 | 7473 | end | 720 | 1026 | 645 | 0 | 376 |  |
| 168 | #48 | judge | c56/judge | 1 |  | claude-haiku-5-5 | 4455 | end | 452 | 621 | 669 | 0 | 169 |  |
| 169 | #48 | judge | c56/judge | 2 |  | claude-haiku-5-5 | 2468 | end | 507 | 207 | 669 | 0 | 232 |  |
| 170 | #48 | reward | c56/reward | 1 |  | claude-haiku-5-5 | 3976 | end | 2304 | 445 | 0 | 0 | 15 |  |
| 171 | #48 | narrate | c56/text | 1 |  | claude-haiku-5-5 | 6850 | end | 801 | 1007 | 645 | 0 | 351 |  |
| 172 | #49 | judge | c57/judge | 1 |  | claude-haiku-5-5 | 2686 | end | 466 | 249 | 669 | 0 | 265 |  |
| 173 | #49 | reward | c57/reward | 1 |  | claude-haiku-5-5 | 6609 | end | 2426 | 460 | 0 | 0 | 139 |  |
| 174 | #49 | narrate | c57/text | 1 |  | claude-haiku-5-5 | 7217 | end | 902 | 1075 | 645 | 0 | 426 |  |
| 175 | #49 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3832 | end | 1158 | 488 | 682 | 0 | 429 |  |
| 176 | #49 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 4191 | end | 1187 | 472 | 682 | 0 | 411 |  |
| 177 | #50 | judge | c58/judge | 1 |  | claude-haiku-5-5 | 1909 | end | 450 | 195 | 669 | 0 | 229 |  |
| 178 | #50 | reward | c58/reward | 1 |  | claude-haiku-5-5 | 3380 | end | 2302 | 169 | 0 | 0 | 15 |  |
| 179 | #50 | narrate | c58/text | 1 |  | claude-haiku-5-5 | 8107 | end | 799 | 1202 | 645 | 0 | 476 |  |
