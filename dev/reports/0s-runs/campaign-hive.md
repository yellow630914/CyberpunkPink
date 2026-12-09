# 0s 長局 hive 帳本

自動產生（tests/real-ai；2026-12-09T19:43:21.536Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 443 | 492327 | 287025 | 182746 | 546 | 0 | 0 | 2086.4 | 0.1946 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| #2 | 2 | narrate | 3925 | 0 | 0.0010 |
| #3 | 4 | judge、reward、narrate、flavor_roster | 10040 | 0 | 0.0022 |
| #4 | 5 | narrate、judge、relate、reward | 9658 | 0 | 0.0018 |
| #6 | 3 | narrate | 6504 | 0 | 0.0017 |
| #7 | 3 | judge、reward、narrate | 7014 | 0 | 0.0015 |
| #8 | 4 | judge、reward、narrate、flavor_roster | 9278 | 0 | 0.0019 |
| #9 | 3 | narrate | 7760 | 0 | 0.0023 |
| #10 | 6 | narrate、flavor_roster、judge、relate、reward | 14699 | 0 | 0.0034 |
| #11 | 4 | narrate | 7948 | 0 | 0.0020 |
| #15 | 1 | narrate | 2529 | 0 | 0.0007 |
| #16 | 4 | narrate、judge、reward | 8422 | 0 | 0.0018 |
| #17 | 3 | judge、reward、narrate | 6807 | 0 | 0.0014 |
| #19 | 1 | narrate | 2392 | 0 | 0.0006 |
| #20 | 1 | narrate | 1907 | 0 | 0.0005 |
| #21 | 3 | narrate | 6663 | 0 | 0.0015 |
| #22 | 12 | narrate、judge、reward | 28869 | 0 | 0.0072 |
| #23 | 6 | narrate | 14841 | 0 | 0.0038 |
| #26 | 1 | narrate | 1789 | 0 | 0.0004 |
| #27 | 4 | judge、relate、reward、narrate | 7650 | 0 | 0.0013 |
| #28 | 4 | judge、relate、reward、narrate | 7521 | 0 | 0.0012 |
| #29 | 3 | judge、reward、narrate | 6467 | 0 | 0.0012 |
| #30 | 3 | judge、reward、narrate | 6162 | 0 | 0.0011 |
| #31 | 4 | judge、relate、reward、narrate | 7368 | 0 | 0.0012 |
| #32 | 3 | judge、reward、narrate | 7181 | 0 | 0.0017 |
| #33 | 5 | judge、relate、reward、narrate | 8519 | 0 | 0.0013 |
| #34 | 3 | judge、reward、narrate | 6428 | 0 | 0.0012 |
| #35 | 3 | judge、reward、narrate | 5562 | 0 | 0.0009 |
| #36 | 3 | judge、reward、narrate | 6529 | 0 | 0.0013 |
| #37 | 3 | judge、reward、narrate | 6605 | 0 | 0.0013 |
| #38 | 3 | judge、reward、narrate | 6498 | 0 | 0.0012 |
| #39 | 4 | judge、relate、reward、narrate | 8245 | 0 | 0.0016 |
| #40 | 3 | judge、reward、narrate | 5999 | 0 | 0.0010 |
| #42 | 3 | judge、reward、narrate | 6155 | 0 | 0.0011 |
| #43 | 4 | judge、relate、reward、narrate | 7926 | 0 | 0.0014 |
| #44 | 3 | judge、reward、narrate | 6723 | 0 | 0.0014 |
| #45 | 3 | judge、reward、narrate | 6570 | 0 | 0.0014 |
| #46 | 4 | judge、relate、reward、narrate | 7328 | 0 | 0.0012 |
| #47 | 5 | judge、reward、narrate、flavor_roster | 12886 | 0 | 0.0030 |
| #48 | 5 | judge、reward、narrate、flavor_roster | 10881 | 0 | 0.0019 |
| #49 | 4 | judge、reward、narrate、flavor_roster | 10097 | 0 | 0.0024 |
| #50 | 4 | judge、reward、narrate、flavor_roster | 10254 | 0 | 0.0024 |
| #51 | 4 | judge、reward、narrate、flavor_roster | 10056 | 0 | 0.0023 |
| #52 | 3 | judge、reward、narrate | 6339 | 0 | 0.0012 |
| #53 | 4 | judge、relate、reward、narrate | 7728 | 0 | 0.0013 |
| #54 | 3 | judge、reward、narrate | 5795 | 0 | 0.0010 |
| #55 | 3 | judge、reward、narrate | 6431 | 0 | 0.0013 |
| #56 | 3 | judge、reward、narrate | 6254 | 0 | 0.0012 |
| #57 | 3 | judge、reward、narrate | 6842 | 0 | 0.0014 |
| #58 | 3 | judge、reward、narrate | 6015 | 0 | 0.0011 |
| #59 | 3 | judge、reward、narrate | 7390 | 0 | 0.0017 |
| #60 | 3 | judge、reward、narrate | 6284 | 0 | 0.0012 |
| #61 | 6 | judge、reward、narrate、flavor_roster | 14040 | 0 | 0.0030 |
| #62 | 3 | judge、reward、narrate | 7051 | 0 | 0.0016 |
| #63 | 3 | judge、reward、narrate | 6539 | 0 | 0.0013 |
| #64 | 3 | judge、reward、narrate | 6470 | 0 | 0.0013 |
| #65 | 3 | judge、reward、narrate | 6276 | 0 | 0.0012 |
| #66 | 3 | judge、reward、narrate | 6301 | 0 | 0.0012 |
| #67 | 3 | judge、reward、narrate | 6368 | 0 | 0.0012 |
| #68 | 3 | judge、reward、narrate | 6165 | 0 | 0.0011 |
| #70 | 4 | judge、relate、reward、narrate | 7582 | 0 | 0.0013 |
| #71 | 4 | judge、relate、reward、narrate | 7722 | 0 | 0.0014 |
| #73 | 4 | judge、reward、narrate、flavor_roster | 9992 | 0 | 0.0023 |
| #74 | 3 | judge、reward、narrate | 7347 | 0 | 0.0017 |
| #75 | 3 | judge、reward、narrate | 6004 | 0 | 0.0011 |
| #76 | 4 | judge、relate、reward、narrate | 7675 | 0 | 0.0014 |
| #77 | 4 | judge、relate、reward、narrate | 8209 | 0 | 0.0016 |
| #78 | 4 | judge、reward、narrate、flavor_roster | 9583 | 0 | 0.0021 |
| #79 | 5 | judge、reward、narrate、flavor_roster | 11467 | 0 | 0.0022 |
| #80 | 3 | judge、reward、narrate | 6432 | 0 | 0.0013 |
| #81 | 3 | judge、reward、narrate | 6420 | 0 | 0.0013 |
| #83 | 3 | judge、reward、narrate | 6798 | 0 | 0.0014 |
| #85 | 3 | judge、reward、narrate | 6258 | 0 | 0.0012 |
| #87 | 3 | judge、reward、narrate | 6971 | 0 | 0.0015 |
| #88 | 4 | judge、relate、reward、narrate | 8155 | 0 | 0.0015 |
| #89 | 4 | judge、relate、reward、narrate | 7393 | 0 | 0.0012 |
| #90 | 4 | judge、reward、narrate、flavor_roster | 9634 | 0 | 0.0021 |
| #91 | 5 | judge、reward、relate、narrate、flavor_roster | 10742 | 0 | 0.0022 |
| #92 | 5 | judge、reward、narrate、flavor_roster | 11019 | 0 | 0.0020 |
| #94 | 4 | judge、relate、reward、narrate | 7596 | 0 | 0.0013 |
| #95 | 3 | judge、reward、narrate | 6332 | 0 | 0.0012 |
| #96 | 3 | judge、reward、narrate | 6957 | 0 | 0.0015 |
| #99 | 4 | judge、relate、reward、narrate | 7502 | 0 | 0.0013 |
| #101 | 3 | judge、reward、narrate | 5651 | 0 | 0.0009 |
| #102 | 3 | judge、reward、narrate | 6362 | 0 | 0.0012 |
| #103 | 3 | judge、reward、narrate | 6032 | 0 | 0.0011 |
| #105 | 3 | judge、reward、narrate | 6252 | 0 | 0.0012 |
| #106 | 4 | judge、reward、narrate、flavor_roster | 7716 | 0 | 0.0012 |
| #107 | 3 | judge、reward、narrate | 6636 | 0 | 0.0014 |
| #108 | 3 | judge、reward、narrate | 6552 | 0 | 0.0013 |
| #109 | 4 | judge、reward、narrate、flavor_roster | 8529 | 0 | 0.0016 |
| #110 | 4 | judge、reward、narrate、flavor_roster | 9626 | 0 | 0.0021 |
| #111 | 4 | judge、reward、narrate、flavor_roster | 9976 | 0 | 0.0021 |
| #113 | 4 | judge、reward、narrate、flavor_roster | 10708 | 0 | 0.0025 |
| #114 | 4 | judge、reward、narrate | 8906 | 0 | 0.0016 |
| #115 | 4 | judge、reward、narrate、flavor_roster | 8748 | 0 | 0.0017 |
| #116 | 3 | judge、reward、narrate | 6612 | 0 | 0.0014 |
| #117 | 3 | judge、reward、narrate | 6070 | 0 | 0.0011 |
| #118 | 3 | judge、reward、narrate | 6481 | 0 | 0.0013 |
| #119 | 3 | judge、reward、narrate | 6502 | 0 | 0.0013 |
| #120 | 5 | judge、reward、narrate、flavor_roster | 10754 | 0 | 0.0018 |
| #121 | 3 | judge、reward、narrate | 6774 | 0 | 0.0014 |
| #122 | 3 | judge、reward、narrate | 7371 | 0 | 0.0017 |
| #123 | 3 | judge、reward、narrate | 6711 | 0 | 0.0014 |
| #124 | 3 | judge、reward、narrate | 6512 | 0 | 0.0013 |
| #125 | 4 | judge、reward、narrate、flavor_roster | 8710 | 0 | 0.0017 |
| #126 | 3 | judge、reward、narrate | 7041 | 0 | 0.0015 |
| #127 | 3 | judge、reward、narrate | 6823 | 0 | 0.0015 |
| #128 | 3 | judge、reward、narrate | 6762 | 0 | 0.0014 |
| #130 | 4 | judge、reward、narrate、flavor_roster | 10079 | 0 | 0.0023 |
| #131 | 4 | judge、relate、reward、narrate | 9253 | 0 | 0.0021 |
| #132 | 4 | judge、relate、reward、narrate | 8250 | 0 | 0.0017 |
| #133 | 3 | judge、reward、narrate | 5752 | 0 | 0.0009 |
| #135 | 3 | judge、reward、narrate | 6770 | 0 | 0.0014 |
| #136 | 3 | judge、reward、narrate | 6979 | 0 | 0.0015 |
| #137 | 3 | judge、reward、narrate | 6701 | 0 | 0.0014 |
| #138 | 4 | judge、relate、reward、narrate | 7366 | 0 | 0.0012 |
| #139 | 3 | judge、reward、narrate | 6245 | 0 | 0.0011 |
| #140 | 4 | judge、relate、reward、narrate | 8229 | 0 | 0.0016 |
| #141 | 3 | judge、reward、narrate | 6056 | 0 | 0.0011 |
| #142 | 4 | judge、relate、reward、narrate | 7458 | 0 | 0.0013 |
| #143 | 3 | judge、reward、narrate | 6168 | 0 | 0.0011 |
| #145 | 3 | judge、reward、narrate | 6400 | 0 | 0.0012 |
| #146 | 3 | judge、reward、narrate | 6635 | 0 | 0.0014 |
| #148 | 4 | judge、relate、reward、narrate | 7167 | 0 | 0.0012 |
| #149 | 3 | judge、reward、narrate | 7283 | 0 | 0.0017 |
| #150 | 3 | judge、reward、narrate | 6303 | 0 | 0.0012 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | #2 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 6057 | end | 609 | 850 | 0 | 546 | 328 |  |
| 2 | #2 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 5159 | end | 583 | 791 | 546 | 0 | 187 |  |
| 3 | #3 | judge | c3/judge | 1 |  | claude-haiku-5-5 | 3799 | end | 455 | 484 | 570 | 0 | 269 |  |
| 4 | #3 | reward | c3/reward | 1 |  | claude-haiku-5-5 | 3035 | end | 2412 | 382 | 0 | 0 | 143 |  |
| 5 | #3 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 9075 | end | 890 | 1345 | 546 | 0 | 656 |  |
| 6 | #3 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6759 | end | 1152 | 1221 | 583 | 0 | 370 |  |
| 7 | #4 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 5621 | end | 551 | 868 | 546 | 0 | 239 |  |
| 8 | #4 | judge | c5/judge | 1 |  | claude-haiku-5-5 | 1610 | end | 497 | 206 | 570 | 0 | 242 |  |
| 9 | #4 | relate | c5/relate | 1 |  | claude-haiku-5-5 | 3808 | end | 526 | 330 | 599 | 0 | 82 |  |
| 10 | #4 | reward | c5/reward | 1 |  | claude-haiku-5-5 | 2426 | end | 2340 | 256 | 0 | 0 | 15 |  |
| 11 | #4 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 5456 | end | 996 | 827 | 546 | 0 | 285 |  |
| 12 | #6 | narrate | / | 1 |  | claude-haiku-5-5 | 4729 | end | 452 | 694 | 546 | 0 | 293 |  |
| 13 | #6 | narrate | c7/text | 1 |  | claude-haiku-5-5 | 8123 | end | 694 | 1215 | 546 | 0 | 544 |  |
| 14 | #6 | narrate | c8/text | 1 |  | claude-haiku-5-5 | 6561 | end | 850 | 961 | 546 | 0 | 335 |  |
| 15 | #7 | judge | c10/judge | 1 |  | claude-haiku-5-5 | 1675 | end | 464 | 174 | 570 | 0 | 224 |  |
| 16 | #7 | reward | c10/reward | 1 |  | claude-haiku-5-5 | 4276 | end | 2320 | 645 | 0 | 0 | 15 |  |
| 17 | #7 | narrate | c10/text | 1 |  | claude-haiku-5-5 | 8669 | end | 944 | 1351 | 546 | 0 | 536 |  |
| 18 | #8 | judge | c11/judge | 1 |  | claude-haiku-5-5 | 3282 | end | 470 | 355 | 570 | 0 | 231 |  |
| 19 | #8 | reward | c11/reward | 1 |  | claude-haiku-5-5 | 3925 | end | 2318 | 611 | 0 | 0 | 249 |  |
| 20 | #8 | narrate | c11/text | 1 |  | claude-haiku-5-5 | 9570 | end | 935 | 1413 | 546 | 0 | 542 |  |
| 21 | #8 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8236 | end | 1074 | 403 | 583 | 0 | 385 |  |
| 22 | #9 | narrate | / | 1 |  | claude-haiku-5-5 | 9947 | end | 512 | 1648 | 546 | 0 | 444 |  |
| 23 | #9 | narrate | c12/text | 1 |  | claude-haiku-5-5 | 9545 | end | 825 | 1613 | 546 | 0 | 352 |  |
| 24 | #9 | narrate | c13/text | 1 |  | claude-haiku-5-5 | 5720 | end | 702 | 822 | 546 | 0 | 316 |  |
| 25 | #10 | narrate | c14/text | 1 |  | claude-haiku-5-5 | 7077 | end | 692 | 1020 | 546 | 0 | 432 |  |
| 26 | #10 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 10656 | end | 1145 | 2205 | 583 | 0 | 386 |  |
| 27 | #10 | judge | c15/judge | 1 |  | claude-haiku-5-5 | 3314 | end | 515 | 424 | 570 | 0 | 227 |  |
| 28 | #10 | relate | c15/relate | 1 |  | claude-haiku-5-5 | 3553 | end | 500 | 353 | 599 | 0 | 77 |  |
| 29 | #10 | reward | c15/reward | 1 |  | claude-haiku-5-5 | 2883 | end | 2304 | 291 | 0 | 0 | 210 |  |
| 30 | #10 | narrate | c15/text | 1 |  | claude-haiku-5-5 | 8033 | end | 1151 | 1255 | 546 | 0 | 365 |  |
| 31 | #11 | narrate | / | 1 |  | claude-haiku-5-5 | 3511 | end | 564 | 454 | 546 | 0 | 376 |  |
| 32 | #11 | narrate | c16/text | 1 |  | claude-haiku-5-5 | 6723 | end | 720 | 949 | 546 | 0 | 347 |  |
| 33 | #11 | narrate | / | 1 |  | claude-haiku-5-5 | 6677 | end | 444 | 1161 | 546 | 0 | 285 |  |
| 34 | #11 | narrate | c17/text | 1 |  | claude-haiku-5-5 | 5587 | end | 633 | 839 | 546 | 0 | 238 |  |
| 35 | #15 | narrate | c20/text | 1 |  | claude-haiku-5-5 | 8113 | end | 848 | 1135 | 546 | 0 | 487 |  |
| 36 | #16 | narrate | / | 1 |  | claude-haiku-5-5 | 6864 | end | 462 | 1141 | 546 | 0 | 296 |  |
| 37 | #16 | judge | c22/judge | 1 |  | claude-haiku-5-5 | 1472 | end | 454 | 139 | 570 | 0 | 189 |  |
| 38 | #16 | reward | c22/reward | 1 |  | claude-haiku-5-5 | 2744 | end | 2250 | 428 | 0 | 0 | 161 |  |
| 39 | #16 | narrate | c22/text | 1 |  | claude-haiku-5-5 | 6319 | end | 866 | 1020 | 546 | 0 | 320 |  |
| 40 | #17 | judge | c23/judge | 1 |  | claude-haiku-5-5 | 3331 | end | 460 | 451 | 570 | 0 | 208 |  |
| 41 | #17 | reward | c23/reward | 1 |  | claude-haiku-5-5 | 2833 | end | 2350 | 341 | 0 | 0 | 15 |  |
| 42 | #17 | narrate | c23/text | 1 |  | claude-haiku-5-5 | 7383 | end | 956 | 1133 | 546 | 0 | 435 |  |
| 43 | #19 | narrate | c25/text | 1 |  | claude-haiku-5-5 | 7204 | end | 824 | 1022 | 546 | 0 | 418 |  |
| 44 | #20 | narrate | c27/text | 1 |  | claude-haiku-5-5 | 4947 | end | 559 | 802 | 546 | 0 | 205 |  |
| 45 | #21 | narrate | c28/text | 1 |  | claude-haiku-5-5 | 5681 | end | 529 | 846 | 546 | 0 | 300 |  |
| 46 | #21 | narrate | c29/text | 1 |  | claude-haiku-5-5 | 4998 | end | 578 | 622 | 546 | 0 | 186 |  |
| 47 | #21 | narrate | c30/text | 1 |  | claude-haiku-5-5 | 7694 | end | 1381 | 1069 | 546 | 0 | 406 |  |
| 48 | #22 | narrate | c31/text | 1 |  | claude-haiku-5-5 | 4848 | end | 465 | 727 | 546 | 0 | 227 |  |
| 49 | #22 | narrate | / | 1 |  | claude-haiku-5-5 | 6338 | end | 398 | 1128 | 546 | 0 | 331 |  |
| 50 | #22 | judge | c32/judge | 1 |  | claude-haiku-5-5 | 1676 | end | 453 | 156 | 570 | 0 | 211 |  |
| 51 | #22 | reward | c32/reward | 1 |  | claude-haiku-5-5 | 2335 | end | 2274 | 171 | 0 | 0 | 15 |  |
| 52 | #22 | narrate | c32/text | 1 |  | claude-haiku-5-5 | 7283 | end | 707 | 1211 | 546 | 0 | 292 |  |
| 53 | #22 | narrate | c33/text | 1 |  | claude-haiku-5-5 | 6334 | end | 514 | 905 | 546 | 0 | 273 |  |
| 54 | #22 | narrate | / | 1 |  | claude-haiku-5-5 | 9153 | end | 556 | 965 | 546 | 0 | 184 |  |
| 55 | #22 | narrate | / | 1 |  | claude-haiku-5-5 | 11178 | end | 726 | 1349 | 546 | 0 | 184 |  |
| 56 | #22 | narrate | / | 1 |  | claude-haiku-5-5 | 12360 | end | 640 | 1438 | 546 | 0 | 151 |  |
| 57 | #22 | narrate | / | 1 |  | claude-haiku-5-5 | 7235 | end | 482 | 1188 | 546 | 0 | 159 |  |
| 58 | #22 | narrate | / | 1 |  | claude-haiku-5-5 | 7713 | end | 666 | 1261 | 546 | 0 | 210 |  |
| 59 | #22 | narrate | c34/text | 1 |  | claude-haiku-5-5 | 12017 | end | 2747 | 1712 | 546 | 0 | 700 |  |
| 60 | #23 | narrate | c35/text | 1 |  | claude-haiku-5-5 | 4703 | end | 465 | 708 | 546 | 0 | 246 |  |
| 61 | #23 | narrate | c36/text | 1 |  | claude-haiku-5-5 | 4630 | end | 514 | 631 | 546 | 0 | 197 |  |
| 62 | #23 | narrate | / | 1 |  | claude-haiku-5-5 | 11247 | end | 822 | 1489 | 546 | 0 | 176 |  |
| 63 | #23 | narrate | / | 1 |  | claude-haiku-5-5 | 8859 | end | 548 | 1210 | 546 | 0 | 119 |  |
| 64 | #23 | narrate | / | 1 |  | claude-haiku-5-5 | 7226 | end | 568 | 1058 | 546 | 0 | 132 |  |
| 65 | #23 | narrate | c37/text | 1 |  | claude-haiku-5-5 | 9936 | end | 2131 | 1421 | 546 | 0 | 578 |  |
| 66 | #26 | narrate | c38/text | 1 |  | claude-haiku-5-5 | 5087 | end | 457 | 786 | 546 | 0 | 164 |  |
| 67 | #27 | judge | c39/judge | 1 |  | claude-haiku-5-5 | 2329 | end | 496 | 184 | 570 | 0 | 232 |  |
| 68 | #27 | relate | c39/relate | 1 |  | claude-haiku-5-5 | 3447 | end | 474 | 295 | 599 | 0 | 101 |  |
| 69 | #27 | reward | c39/reward | 1 |  | claude-haiku-5-5 | 3759 | end | 2288 | 600 | 0 | 0 | 229 |  |
| 70 | #27 | narrate | c39/text | 1 |  | claude-haiku-5-5 | 3805 | end | 996 | 602 | 546 | 0 | 201 |  |
| 71 | #28 | judge | c40/judge | 1 |  | claude-haiku-5-5 | 3300 | end | 483 | 466 | 570 | 0 | 222 |  |
| 72 | #28 | relate | c40/relate | 1 |  | claude-haiku-5-5 | 3051 | end | 474 | 314 | 599 | 0 | 87 |  |
| 73 | #28 | reward | c40/reward | 1 |  | claude-haiku-5-5 | 1980 | end | 2338 | 170 | 0 | 0 | 104 |  |
| 74 | #28 | narrate | c40/text | 1 |  | claude-haiku-5-5 | 3985 | end | 958 | 603 | 546 | 0 | 230 |  |
| 75 | #29 | judge | c41/judge | 1 |  | claude-haiku-5-5 | 2644 | end | 471 | 348 | 570 | 0 | 242 |  |
| 76 | #29 | reward | c41/reward | 1 |  | claude-haiku-5-5 | 3229 | end | 2378 | 388 | 0 | 0 | 104 |  |
| 77 | #29 | narrate | c41/text | 1 |  | claude-haiku-5-5 | 6558 | end | 875 | 891 | 546 | 0 | 366 |  |
| 78 | #30 | judge | c42/judge | 1 |  | claude-haiku-5-5 | 2018 | end | 475 | 183 | 570 | 0 | 225 |  |
| 79 | #30 | reward | c42/reward | 1 |  | claude-haiku-5-5 | 2351 | end | 2298 | 192 | 0 | 0 | 15 |  |
| 80 | #30 | narrate | c42/text | 1 |  | claude-haiku-5-5 | 8163 | end | 795 | 1103 | 546 | 0 | 536 |  |
| 81 | #31 | judge | c43/judge | 1 |  | claude-haiku-5-5 | 1347 | end | 492 | 160 | 570 | 0 | 199 |  |
| 82 | #31 | relate | c43/relate | 1 |  | claude-haiku-5-5 | 3490 | end | 434 | 332 | 599 | 0 | 96 |  |
| 83 | #31 | reward | c43/reward | 1 |  | claude-haiku-5-5 | 3407 | end | 2248 | 415 | 0 | 0 | 230 |  |
| 84 | #31 | narrate | c43/text | 1 |  | claude-haiku-5-5 | 4366 | end | 962 | 610 | 546 | 0 | 282 |  |
| 85 | #32 | judge | c44/judge | 1 |  | claude-haiku-5-5 | 3824 | end | 464 | 480 | 570 | 0 | 197 |  |
| 86 | #32 | reward | c44/reward | 1 |  | claude-haiku-5-5 | 3938 | end | 2212 | 464 | 0 | 0 | 146 |  |
| 87 | #32 | narrate | c44/text | 1 |  | claude-haiku-5-5 | 10215 | end | 709 | 1736 | 546 | 0 | 385 |  |
| 88 | #33 | judge | c45/judge | 1 |  | claude-haiku-5-5 | 1475 | end | 481 | 152 | 570 | 0 | 209 |  |
| 89 | #33 | relate | c45/relate | 1 |  | claude-haiku-5-5 | 1410 | end | 398 | 78 | 599 | 0 | 94 |  |
| 90 | #33 | reward | c45/reward | 1 |  | claude-haiku-5-5 | 2254 | end | 2262 | 313 | 0 | 0 | 103 |  |
| 91 | #33 | relate | c45/relate | 2 |  | claude-haiku-5-5 | 3877 | end | 430 | 295 | 599 | 0 | 88 |  |
| 92 | #33 | narrate | c45/text | 1 |  | claude-haiku-5-5 | 5956 | end | 874 | 922 | 546 | 0 | 324 |  |
| 93 | #34 | judge | c46/judge | 1 |  | claude-haiku-5-5 | 3906 | end | 479 | 566 | 570 | 0 | 189 |  |
| 94 | #34 | reward | c46/reward | 1 |  | claude-haiku-5-5 | 2333 | end | 2328 | 173 | 0 | 0 | 15 |  |
| 95 | #34 | narrate | c46/text | 1 |  | claude-haiku-5-5 | 6184 | end | 825 | 941 | 546 | 0 | 326 |  |
| 96 | #35 | judge | c47/judge | 1 |  | claude-haiku-5-5 | 1062 | end | 453 | 120 | 570 | 0 | 179 |  |
| 97 | #35 | reward | c47/reward | 1 |  | claude-haiku-5-5 | 3107 | end | 2202 | 184 | 0 | 0 | 15 |  |
| 98 | #35 | narrate | c47/text | 1 |  | claude-haiku-5-5 | 5443 | end | 699 | 788 | 546 | 0 | 316 |  |
| 99 | #36 | judge | c48/judge | 1 |  | claude-haiku-5-5 | 3370 | end | 461 | 317 | 570 | 0 | 175 |  |
| 100 | #36 | reward | c48/reward | 1 |  | claude-haiku-5-5 | 4407 | end | 2268 | 716 | 0 | 0 | 221 |  |
| 101 | #36 | narrate | c48/text | 1 |  | claude-haiku-5-5 | 6004 | end | 790 | 861 | 546 | 0 | 227 |  |
| 102 | #37 | judge | c49/judge | 1 |  | claude-haiku-5-5 | 2651 | end | 461 | 338 | 570 | 0 | 185 |  |
| 103 | #37 | reward | c49/reward | 1 |  | claude-haiku-5-5 | 3208 | end | 2332 | 592 | 0 | 0 | 234 |  |
| 104 | #37 | narrate | c49/text | 1 |  | claude-haiku-5-5 | 6005 | end | 852 | 914 | 546 | 0 | 397 |  |
| 105 | #38 | judge | c50/judge | 1 |  | claude-haiku-5-5 | 2062 | end | 476 | 191 | 570 | 0 | 236 |  |
| 106 | #38 | reward | c50/reward | 1 |  | claude-haiku-5-5 | 2929 | end | 2366 | 506 | 0 | 0 | 265 |  |
| 107 | #38 | narrate | c50/text | 1 |  | claude-haiku-5-5 | 6626 | end | 836 | 1007 | 546 | 0 | 452 |  |
| 108 | #39 | judge | c51/judge | 1 |  | claude-haiku-5-5 | 1519 | end | 450 | 177 | 570 | 0 | 218 |  |
| 109 | #39 | relate | c51/relate | 1 |  | claude-haiku-5-5 | 2571 | end | 436 | 221 | 599 | 0 | 73 |  |
| 110 | #39 | reward | c51/reward | 1 |  | claude-haiku-5-5 | 2455 | end | 2297 | 288 | 0 | 0 | 104 |  |
| 111 | #39 | narrate | c51/text | 1 |  | claude-haiku-5-5 | 10017 | end | 910 | 1751 | 546 | 0 | 342 |  |
| 112 | #40 | judge | c52/judge | 1 |  | claude-haiku-5-5 | 2237 | end | 463 | 167 | 570 | 0 | 210 |  |
| 113 | #40 | reward | c52/reward | 1 |  | claude-haiku-5-5 | 2280 | end | 2306 | 190 | 0 | 0 | 15 |  |
| 114 | #40 | narrate | c52/text | 1 |  | claude-haiku-5-5 | 6154 | end | 803 | 954 | 546 | 0 | 386 |  |
| 115 | #42 | judge | c53/judge | 1 |  | claude-haiku-5-5 | 3654 | end | 476 | 416 | 570 | 0 | 180 |  |
| 116 | #42 | reward | c53/reward | 1 |  | claude-haiku-5-5 | 1491 | end | 2274 | 95 | 0 | 0 | 15 |  |
| 117 | #42 | narrate | c53/text | 1 |  | claude-haiku-5-5 | 7081 | end | 771 | 1007 | 546 | 0 | 408 |  |
| 118 | #43 | judge | c54/judge | 1 |  | claude-haiku-5-5 | 2109 | end | 483 | 187 | 570 | 0 | 226 |  |
| 119 | #43 | relate | c54/relate | 1 |  | claude-haiku-5-5 | 2970 | end | 460 | 253 | 599 | 0 | 98 |  |
| 120 | #43 | reward | c54/reward | 1 |  | claude-haiku-5-5 | 2360 | end | 2324 | 194 | 0 | 0 | 104 |  |
| 121 | #43 | narrate | c54/text | 1 |  | claude-haiku-5-5 | 8102 | end | 950 | 1360 | 546 | 0 | 342 |  |
| 122 | #44 | judge | c55/judge | 1 |  | claude-haiku-5-5 | 2621 | end | 459 | 351 | 570 | 0 | 209 |  |
| 123 | #44 | reward | c55/reward | 1 |  | claude-haiku-5-5 | 3611 | end | 2276 | 678 | 0 | 0 | 355 |  |
| 124 | #44 | narrate | c55/text | 1 |  | claude-haiku-5-5 | 6937 | end | 778 | 1065 | 546 | 0 | 388 |  |
| 125 | #45 | judge | c56/judge | 1 |  | claude-haiku-5-5 | 3186 | end | 449 | 360 | 570 | 0 | 232 |  |
| 126 | #45 | reward | c56/reward | 1 |  | claude-haiku-5-5 | 3799 | end | 2260 | 529 | 0 | 0 | 220 |  |
| 127 | #45 | narrate | c56/text | 1 |  | claude-haiku-5-5 | 8503 | end | 730 | 1126 | 546 | 0 | 478 |  |
| 128 | #46 | judge | c57/judge | 1 |  | claude-haiku-5-5 | 2116 | end | 482 | 166 | 570 | 0 | 206 |  |
| 129 | #46 | relate | c57/relate | 1 |  | claude-haiku-5-5 | 3824 | end | 418 | 355 | 599 | 0 | 67 |  |
| 130 | #46 | reward | c57/reward | 1 |  | claude-haiku-5-5 | 3048 | end | 2242 | 378 | 0 | 0 | 140 |  |
| 131 | #46 | narrate | c57/text | 1 |  | claude-haiku-5-5 | 4734 | end | 846 | 726 | 546 | 0 | 266 |  |
| 132 | #47 | judge | c58/judge | 1 |  | claude-haiku-5-5 | 2863 | end | 465 | 354 | 570 | 0 | 225 |  |
| 133 | #47 | reward | c58/reward | 1 |  | claude-haiku-5-5 | 4033 | end | 2312 | 598 | 0 | 0 | 275 |  |
| 134 | #47 | narrate | c58/text | 1 |  | claude-haiku-5-5 | 8186 | end | 868 | 1214 | 546 | 0 | 551 |  |
| 135 | #47 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7727 | end | 1111 | 1276 | 583 | 0 | 359 |  |
| 136 | #47 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 7512 | end | 1140 | 1266 | 583 | 0 | 338 |  |
| 137 | #48 | judge | c59/judge | 1 |  | claude-haiku-5-5 | 4004 | end | 469 | 514 | 570 | 0 | 226 |  |
| 138 | #48 | reward | c59/reward | 1 |  | claude-haiku-5-5 | 2677 | end | 2358 | 339 | 0 | 0 | 110 |  |
| 139 | #48 | narrate | c59/text | 1 |  | claude-haiku-5-5 | 6162 | end | 848 | 950 | 546 | 0 | 364 |  |
| 140 | #48 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 4365 | end | 1131 | 454 | 583 | 0 | 417 |  |
| 141 | #48 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 3816 | end | 1160 | 376 | 583 | 0 | 358 |  |
| 142 | #49 | judge | c60/judge | 1 |  | claude-haiku-5-5 | 3603 | end | 450 | 364 | 570 | 0 | 164 |  |
| 143 | #49 | reward | c60/reward | 1 |  | claude-haiku-5-5 | 3222 | end | 2222 | 400 | 0 | 0 | 131 |  |
| 144 | #49 | narrate | c60/text | 1 |  | claude-haiku-5-5 | 8515 | end | 702 | 1430 | 546 | 0 | 387 |  |
| 145 | #49 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8665 | end | 1263 | 1567 | 583 | 0 | 342 |  |
| 146 | #50 | judge | c61/judge | 1 |  | claude-haiku-5-5 | 2829 | end | 459 | 390 | 570 | 0 | 240 |  |
| 147 | #50 | reward | c61/reward | 1 |  | claude-haiku-5-5 | 3216 | end | 2350 | 560 | 0 | 0 | 200 |  |
| 148 | #50 | narrate | c61/text | 1 |  | claude-haiku-5-5 | 8197 | end | 856 | 1086 | 546 | 0 | 519 |  |
| 149 | #50 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 9105 | end | 1154 | 1700 | 583 | 0 | 316 |  |
| 150 | #51 | judge | c62/judge | 1 |  | claude-haiku-5-5 | 2501 | end | 477 | 197 | 570 | 0 | 239 |  |
| 151 | #51 | reward | c62/reward | 1 |  | claude-haiku-5-5 | 2931 | end | 2302 | 409 | 0 | 0 | 140 |  |
| 152 | #51 | narrate | c62/text | 1 |  | claude-haiku-5-5 | 10692 | end | 866 | 1765 | 546 | 0 | 457 |  |
| 153 | #51 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7773 | end | 1141 | 1200 | 583 | 0 | 342 |  |
| 154 | #52 | judge | c63/judge | 1 |  | claude-haiku-5-5 | 1666 | end | 473 | 175 | 570 | 0 | 221 |  |
| 155 | #52 | reward | c63/reward | 1 |  | claude-haiku-5-5 | 2473 | end | 2332 | 286 | 0 | 0 | 227 |  |
| 156 | #52 | narrate | c63/text | 1 |  | claude-haiku-5-5 | 7567 | end | 802 | 1155 | 546 | 0 | 570 |  |
| 157 | #53 | judge | c64/judge | 1 |  | claude-haiku-5-5 | 4087 | end | 483 | 595 | 570 | 0 | 220 |  |
| 158 | #53 | relate | c64/relate | 1 |  | claude-haiku-5-5 | 3254 | end | 452 | 271 | 599 | 0 | 99 |  |
| 159 | #53 | reward | c64/reward | 1 |  | claude-haiku-5-5 | 1704 | end | 2316 | 183 | 0 | 0 | 129 |  |
| 160 | #53 | narrate | c64/text | 1 |  | claude-haiku-5-5 | 4993 | end | 936 | 777 | 546 | 0 | 226 |  |
| 161 | #54 | judge | c65/judge | 1 |  | claude-haiku-5-5 | 2001 | end | 456 | 149 | 570 | 0 | 198 |  |
| 162 | #54 | reward | c65/reward | 1 |  | claude-haiku-5-5 | 3586 | end | 2228 | 353 | 0 | 0 | 202 |  |
| 163 | #54 | narrate | c65/text | 1 |  | claude-haiku-5-5 | 4878 | end | 710 | 783 | 546 | 0 | 224 |  |
| 164 | #55 | judge | c66/judge | 1 |  | claude-haiku-5-5 | 3124 | end | 464 | 355 | 570 | 0 | 222 |  |
| 165 | #55 | reward | c66/reward | 1 |  | claude-haiku-5-5 | 3022 | end | 2280 | 240 | 0 | 0 | 15 |  |
| 166 | #55 | narrate | c66/text | 1 |  | claude-haiku-5-5 | 8599 | end | 777 | 1199 | 546 | 0 | 529 |  |
| 167 | #56 | judge | c67/judge | 1 |  | claude-haiku-5-5 | 1319 | end | 463 | 164 | 570 | 0 | 209 |  |
| 168 | #56 | reward | c67/reward | 1 |  | claude-haiku-5-5 | 3166 | end | 2300 | 450 | 0 | 0 | 226 |  |
| 169 | #56 | narrate | c67/text | 1 |  | claude-haiku-5-5 | 6696 | end | 782 | 979 | 546 | 0 | 280 |  |
| 170 | #57 | judge | c68/judge | 1 |  | claude-haiku-5-5 | 3380 | end | 469 | 410 | 570 | 0 | 211 |  |
| 171 | #57 | reward | c68/reward | 1 |  | claude-haiku-5-5 | 2899 | end | 2340 | 387 | 0 | 0 | 104 |  |
| 172 | #57 | narrate | c68/text | 1 |  | claude-haiku-5-5 | 8754 | end | 818 | 1302 | 546 | 0 | 422 |  |
| 173 | #58 | judge | c69/judge | 1 |  | claude-haiku-5-5 | 1767 | end | 467 | 184 | 570 | 0 | 234 |  |
| 174 | #58 | reward | c69/reward | 1 |  | claude-haiku-5-5 | 3166 | end | 2268 | 270 | 0 | 0 | 15 |  |
| 175 | #58 | narrate | c69/text | 1 |  | claude-haiku-5-5 | 7474 | end | 761 | 949 | 546 | 0 | 405 |  |
| 176 | #59 | judge | c70/judge | 1 |  | claude-haiku-5-5 | 2164 | end | 474 | 245 | 570 | 0 | 291 |  |
| 177 | #59 | reward | c70/reward | 1 |  | claude-haiku-5-5 | 3810 | end | 2370 | 613 | 0 | 0 | 342 |  |
| 178 | #59 | narrate | c70/text | 1 |  | claude-haiku-5-5 | 11311 | end | 836 | 1736 | 546 | 0 | 510 |  |
| 179 | #60 | judge | c71/judge | 1 |  | claude-haiku-5-5 | 1605 | end | 462 | 186 | 570 | 0 | 232 |  |
| 180 | #60 | reward | c71/reward | 1 |  | claude-haiku-5-5 | 2564 | end | 2312 | 402 | 0 | 0 | 220 |  |
| 181 | #60 | narrate | c71/text | 1 |  | claude-haiku-5-5 | 6644 | end | 778 | 1028 | 546 | 0 | 448 |  |
| 182 | #61 | judge | c72/judge | 1 |  | claude-haiku-5-5 | 3434 | end | 465 | 381 | 570 | 0 | 246 |  |
| 183 | #61 | judge | c72/judge | 2 |  | claude-haiku-5-5 | 1562 | end | 500 | 157 | 570 | 0 | 188 |  |
| 184 | #61 | reward | c72/reward | 1 |  | claude-haiku-5-5 | 2801 | end | 2274 | 369 | 0 | 0 | 109 |  |
| 185 | #61 | narrate | c72/text | 1 |  | claude-haiku-5-5 | 9917 | end | 744 | 1722 | 546 | 0 | 510 |  |
| 186 | #61 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 4408 | end | 1233 | 557 | 583 | 0 | 489 |  |
| 187 | #61 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 8265 | end | 1262 | 1524 | 583 | 0 | 305 |  |
| 188 | #62 | judge | c73/judge | 1 |  | claude-haiku-5-5 | 4028 | end | 465 | 468 | 570 | 0 | 192 |  |
| 189 | #62 | reward | c73/reward | 1 |  | claude-haiku-5-5 | 3018 | end | 2308 | 372 | 0 | 0 | 99 |  |
| 190 | #62 | narrate | c73/text | 1 |  | claude-haiku-5-5 | 8460 | end | 786 | 1536 | 546 | 0 | 383 |  |
| 191 | #63 | judge | c74/judge | 1 |  | claude-haiku-5-5 | 3506 | end | 462 | 372 | 570 | 0 | 217 |  |
| 192 | #63 | reward | c74/reward | 1 |  | claude-haiku-5-5 | 2913 | end | 2362 | 354 | 0 | 0 | 153 |  |
| 193 | #63 | narrate | c74/text | 1 |  | claude-haiku-5-5 | 6962 | end | 855 | 1018 | 546 | 0 | 410 |  |
| 194 | #64 | judge | c75/judge | 1 |  | claude-haiku-5-5 | 2976 | end | 456 | 378 | 570 | 0 | 208 |  |
| 195 | #64 | reward | c75/reward | 1 |  | claude-haiku-5-5 | 3030 | end | 2266 | 446 | 0 | 0 | 303 |  |
| 196 | #64 | narrate | c75/text | 1 |  | claude-haiku-5-5 | 7250 | end | 740 | 1068 | 546 | 0 | 323 |  |
| 197 | #65 | judge | c76/judge | 1 |  | claude-haiku-5-5 | 2426 | end | 456 | 196 | 570 | 0 | 272 |  |
| 198 | #65 | reward | c76/reward | 1 |  | claude-haiku-5-5 | 2956 | end | 2284 | 484 | 0 | 0 | 203 |  |
| 199 | #65 | narrate | c76/text | 1 |  | claude-haiku-5-5 | 6773 | end | 766 | 974 | 546 | 0 | 437 |  |
| 200 | #66 | judge | c77/judge | 1 |  | claude-haiku-5-5 | 1850 | end | 465 | 148 | 570 | 0 | 199 |  |
| 201 | #66 | reward | c77/reward | 1 |  | claude-haiku-5-5 | 3489 | end | 2268 | 448 | 0 | 0 | 205 |  |
| 202 | #66 | narrate | c77/text | 1 |  | claude-haiku-5-5 | 7393 | end | 750 | 1106 | 546 | 0 | 237 |  |
| 203 | #67 | judge | c78/judge | 1 |  | claude-haiku-5-5 | 3499 | end | 469 | 303 | 570 | 0 | 162 |  |
| 204 | #67 | reward | c78/reward | 1 |  | claude-haiku-5-5 | 3113 | end | 2290 | 444 | 0 | 0 | 109 |  |
| 205 | #67 | narrate | c78/text | 1 |  | claude-haiku-5-5 | 6645 | end | 772 | 974 | 546 | 0 | 306 |  |
| 206 | #68 | judge | c79/judge | 1 |  | claude-haiku-5-5 | 1324 | end | 477 | 160 | 570 | 0 | 207 |  |
| 207 | #68 | reward | c79/reward | 1 |  | claude-haiku-5-5 | 2138 | end | 2304 | 168 | 0 | 0 | 15 |  |
| 208 | #68 | narrate | c79/text | 1 |  | claude-haiku-5-5 | 7740 | end | 801 | 1139 | 546 | 0 | 500 |  |
| 209 | #70 | judge | c80/judge | 1 |  | claude-haiku-5-5 | 1781 | end | 450 | 187 | 570 | 0 | 229 |  |
| 210 | #70 | relate | c80/relate | 1 |  | claude-haiku-5-5 | 3294 | end | 416 | 304 | 599 | 0 | 87 |  |
| 211 | #70 | reward | c80/reward | 1 |  | claude-haiku-5-5 | 2577 | end | 2277 | 289 | 0 | 0 | 104 |  |
| 212 | #70 | narrate | c80/text | 1 |  | claude-haiku-5-5 | 6924 | end | 930 | 1014 | 546 | 0 | 352 |  |
| 213 | #71 | judge | c81/judge | 1 |  | claude-haiku-5-5 | 1397 | end | 497 | 166 | 570 | 0 | 209 |  |
| 214 | #71 | relate | c81/relate | 1 |  | claude-haiku-5-5 | 3730 | end | 446 | 366 | 599 | 0 | 84 |  |
| 215 | #71 | reward | c81/reward | 1 |  | claude-haiku-5-5 | 3777 | end | 2260 | 329 | 0 | 0 | 140 |  |
| 216 | #71 | narrate | c81/text | 1 |  | claude-haiku-5-5 | 6760 | end | 918 | 1025 | 546 | 0 | 404 |  |
| 217 | #73 | judge | c82/judge | 1 |  | claude-haiku-5-5 | 2102 | end | 478 | 196 | 570 | 0 | 234 |  |
| 218 | #73 | reward | c82/reward | 1 |  | claude-haiku-5-5 | 3941 | end | 2308 | 455 | 0 | 0 | 214 |  |
| 219 | #73 | narrate | c82/text | 1 |  | claude-haiku-5-5 | 9843 | end | 810 | 1770 | 546 | 0 | 439 |  |
| 220 | #73 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6461 | end | 1099 | 1177 | 583 | 0 | 299 |  |
| 221 | #74 | judge | c83/judge | 1 |  | claude-haiku-5-5 | 2924 | end | 475 | 411 | 570 | 0 | 215 |  |
| 222 | #74 | reward | c83/reward | 1 |  | claude-haiku-5-5 | 3518 | end | 2318 | 553 | 0 | 0 | 107 |  |
| 223 | #74 | narrate | c83/text | 1 |  | claude-haiku-5-5 | 9279 | end | 815 | 1659 | 546 | 0 | 398 |  |
| 224 | #75 | judge | c84/judge | 1 |  | claude-haiku-5-5 | 3363 | end | 456 | 357 | 570 | 0 | 150 |  |
| 225 | #75 | reward | c84/reward | 1 |  | claude-haiku-5-5 | 4180 | end | 2220 | 168 | 0 | 0 | 15 |  |
| 226 | #75 | narrate | c84/text | 1 |  | claude-haiku-5-5 | 6585 | end | 717 | 970 | 546 | 0 | 339 |  |
| 227 | #76 | judge | c85/judge | 1 |  | claude-haiku-5-5 | 1884 | end | 492 | 162 | 570 | 0 | 212 |  |
| 228 | #76 | relate | c85/relate | 1 |  | claude-haiku-5-5 | 3785 | end | 438 | 278 | 599 | 0 | 76 |  |
| 229 | #76 | reward | c85/reward | 1 |  | claude-haiku-5-5 | 4603 | end | 2252 | 671 | 0 | 0 | 225 |  |
| 230 | #76 | narrate | c85/text | 1 |  | claude-haiku-5-5 | 5967 | end | 888 | 779 | 546 | 0 | 436 |  |
| 231 | #77 | judge | c86/judge | 1 |  | claude-haiku-5-5 | 1323 | end | 450 | 161 | 570 | 0 | 198 |  |
| 232 | #77 | relate | c86/relate | 1 |  | claude-haiku-5-5 | 4352 | end | 426 | 324 | 599 | 0 | 81 |  |
| 233 | #77 | reward | c86/reward | 1 |  | claude-haiku-5-5 | 3285 | end | 2287 | 324 | 0 | 0 | 104 |  |
| 234 | #77 | narrate | c86/text | 1 |  | claude-haiku-5-5 | 9686 | end | 938 | 1584 | 546 | 0 | 399 |  |
| 235 | #78 | judge | c87/judge | 1 |  | claude-haiku-5-5 | 2447 | end | 477 | 196 | 570 | 0 | 244 |  |
| 236 | #78 | reward | c87/reward | 1 |  | claude-haiku-5-5 | 3023 | end | 2316 | 409 | 0 | 0 | 243 |  |
| 237 | #78 | narrate | c87/text | 1 |  | claude-haiku-5-5 | 8708 | end | 792 | 1504 | 546 | 0 | 382 |  |
| 238 | #78 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 5686 | end | 1158 | 1032 | 583 | 0 | 274 |  |
| 239 | #79 | judge | c88/judge | 1 |  | claude-haiku-5-5 | 2428 | end | 455 | 305 | 570 | 0 | 216 |  |
| 240 | #79 | reward | c88/reward | 1 |  | claude-haiku-5-5 | 2698 | end | 2318 | 410 | 0 | 0 | 114 |  |
| 241 | #79 | narrate | c88/text | 1 |  | claude-haiku-5-5 | 7000 | end | 804 | 1002 | 546 | 0 | 424 |  |
| 242 | #79 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3906 | end | 1179 | 465 | 583 | 0 | 410 |  |
| 243 | #79 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 6616 | end | 1208 | 1039 | 583 | 0 | 306 |  |
| 244 | #80 | judge | c89/judge | 1 |  | claude-haiku-5-5 | 2309 | end | 455 | 272 | 570 | 0 | 170 |  |
| 245 | #80 | reward | c89/reward | 1 |  | claude-haiku-5-5 | 3689 | end | 2262 | 456 | 0 | 0 | 219 |  |
| 246 | #80 | narrate | c89/text | 1 |  | claude-haiku-5-5 | 8107 | end | 726 | 1145 | 546 | 0 | 537 |  |
| 247 | #81 | judge | c90/judge | 1 |  | claude-haiku-5-5 | 3000 | end | 455 | 302 | 570 | 0 | 189 |  |
| 248 | #81 | reward | c90/reward | 1 |  | claude-haiku-5-5 | 3414 | end | 2302 | 464 | 0 | 0 | 219 |  |
| 249 | #81 | narrate | c90/text | 1 |  | claude-haiku-5-5 | 7320 | end | 766 | 1015 | 546 | 0 | 510 |  |
| 250 | #83 | judge | c91/judge | 1 |  | claude-haiku-5-5 | 3471 | end | 462 | 438 | 570 | 0 | 176 |  |
| 251 | #83 | reward | c91/reward | 1 |  | claude-haiku-5-5 | 3783 | end | 2314 | 548 | 0 | 0 | 152 |  |
| 252 | #83 | narrate | c91/text | 1 |  | claude-haiku-5-5 | 6979 | end | 854 | 1066 | 546 | 0 | 359 |  |
| 253 | #85 | judge | c92/judge | 1 |  | claude-haiku-5-5 | 2184 | end | 461 | 163 | 570 | 0 | 212 |  |
| 254 | #85 | reward | c92/reward | 1 |  | claude-haiku-5-5 | 2523 | end | 2246 | 377 | 0 | 0 | 178 |  |
| 255 | #85 | narrate | c92/text | 1 |  | claude-haiku-5-5 | 7762 | end | 744 | 1151 | 546 | 0 | 515 |  |
| 256 | #87 | judge | c93/judge | 1 |  | claude-haiku-5-5 | 2279 | end | 477 | 194 | 570 | 0 | 240 |  |
| 257 | #87 | reward | c93/reward | 1 |  | claude-haiku-5-5 | 4561 | end | 2372 | 657 | 0 | 0 | 164 |  |
| 258 | #87 | narrate | c93/text | 1 |  | claude-haiku-5-5 | 8838 | end | 869 | 1286 | 546 | 0 | 555 |  |
| 259 | #88 | judge | c94/judge | 1 |  | claude-haiku-5-5 | 1550 | end | 450 | 180 | 570 | 0 | 202 |  |
| 260 | #88 | relate | c94/relate | 1 |  | claude-haiku-5-5 | 5760 | end | 444 | 256 | 599 | 0 | 86 |  |
| 261 | #88 | reward | c94/reward | 1 |  | claude-haiku-5-5 | 3487 | end | 2305 | 506 | 0 | 0 | 238 |  |
| 262 | #88 | narrate | c94/text | 1 |  | claude-haiku-5-5 | 9145 | end | 1050 | 1249 | 546 | 0 | 582 |  |
| 263 | #89 | judge | c95/judge | 1 |  | claude-haiku-5-5 | 2956 | end | 482 | 301 | 570 | 0 | 188 |  |
| 264 | #89 | relate | c95/relate | 1 |  | claude-haiku-5-5 | 3856 | end | 428 | 346 | 599 | 0 | 88 |  |
| 265 | #89 | reward | c95/reward | 1 |  | claude-haiku-5-5 | 2915 | end | 2252 | 224 | 0 | 0 | 15 |  |
| 266 | #89 | narrate | c95/text | 1 |  | claude-haiku-5-5 | 6292 | end | 906 | 739 | 546 | 0 | 337 |  |
| 267 | #90 | judge | c96/judge | 1 |  | claude-haiku-5-5 | 3071 | end | 465 | 377 | 570 | 0 | 232 |  |
| 268 | #90 | reward | c96/reward | 1 |  | claude-haiku-5-5 | 2753 | end | 2322 | 365 | 0 | 0 | 217 |  |
| 269 | #90 | narrate | c96/text | 1 |  | claude-haiku-5-5 | 7808 | end | 872 | 1120 | 546 | 0 | 584 |  |
| 270 | #90 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7129 | end | 1115 | 1299 | 583 | 0 | 296 |  |
| 271 | #91 | judge | c97/judge | 1 |  | claude-haiku-5-5 | 1330 | end | 482 | 157 | 570 | 0 | 208 |  |
| 272 | #91 | reward | c97/reward | 1 |  | claude-haiku-5-5 | 3867 | end | 2234 | 560 | 0 | 0 | 228 |  |
| 273 | #91 | relate | c97/relate | 1 |  | claude-haiku-5-5 | 3104 | end | 410 | 256 | 599 | 0 | 98 |  |
| 274 | #91 | narrate | c97/text | 1 |  | claude-haiku-5-5 | 6264 | end | 938 | 928 | 546 | 0 | 341 |  |
| 275 | #91 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8510 | end | 1141 | 1338 | 583 | 0 | 364 |  |
| 276 | #92 | judge | c98/judge | 1 |  | claude-haiku-5-5 | 2046 | end | 478 | 195 | 570 | 0 | 233 |  |
| 277 | #92 | reward | c98/reward | 1 |  | claude-haiku-5-5 | 2759 | end | 2316 | 448 | 0 | 0 | 140 |  |
| 278 | #92 | narrate | c98/text | 1 |  | claude-haiku-5-5 | 7844 | end | 810 | 1179 | 546 | 0 | 652 |  |
| 279 | #92 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 4768 | end | 1139 | 540 | 583 | 0 | 486 |  |
| 280 | #92 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 3741 | end | 1168 | 464 | 583 | 0 | 410 |  |
| 281 | #94 | judge | c99/judge | 1 |  | claude-haiku-5-5 | 3591 | end | 483 | 546 | 570 | 0 | 222 |  |
| 282 | #94 | relate | c99/relate | 1 |  | claude-haiku-5-5 | 4231 | end | 408 | 328 | 599 | 0 | 91 |  |
| 283 | #94 | reward | c99/reward | 1 |  | claude-haiku-5-5 | 2995 | end | 2272 | 252 | 0 | 0 | 126 |  |
| 284 | #94 | narrate | c99/text | 1 |  | claude-haiku-5-5 | 4912 | end | 894 | 698 | 546 | 0 | 333 |  |
| 285 | #95 | judge | c100/judge | 1 |  | claude-haiku-5-5 | 2983 | end | 478 | 341 | 570 | 0 | 171 |  |
| 286 | #95 | reward | c100/reward | 1 |  | claude-haiku-5-5 | 3112 | end | 2326 | 356 | 0 | 0 | 102 |  |
| 287 | #95 | narrate | c100/text | 1 |  | claude-haiku-5-5 | 6250 | end | 808 | 907 | 546 | 0 | 426 |  |
| 288 | #96 | judge | c101/judge | 1 |  | claude-haiku-5-5 | 1455 | end | 467 | 160 | 570 | 0 | 216 |  |
| 289 | #96 | reward | c101/reward | 1 |  | claude-haiku-5-5 | 3040 | end | 2296 | 345 | 0 | 0 | 219 |  |
| 290 | #96 | narrate | c101/text | 1 |  | claude-haiku-5-5 | 10552 | end | 766 | 1807 | 546 | 0 | 515 |  |
| 291 | #99 | judge | c102/judge | 1 |  | claude-haiku-5-5 | 1423 | end | 449 | 146 | 570 | 0 | 189 |  |
| 292 | #99 | relate | c102/relate | 1 |  | claude-haiku-5-5 | 3341 | end | 386 | 266 | 599 | 0 | 83 |  |
| 293 | #99 | reward | c102/reward | 1 |  | claude-haiku-5-5 | 2464 | end | 2208 | 172 | 0 | 0 | 15 |  |
| 294 | #99 | narrate | c102/text | 1 |  | claude-haiku-5-5 | 9053 | end | 864 | 1296 | 546 | 0 | 478 |  |
| 295 | #101 | judge | c103/judge | 1 |  | claude-haiku-5-5 | 1258 | end | 467 | 127 | 570 | 0 | 193 |  |
| 296 | #101 | reward | c103/reward | 1 |  | claude-haiku-5-5 | 1717 | end | 2230 | 154 | 0 | 0 | 15 |  |
| 297 | #101 | narrate | c103/text | 1 |  | claude-haiku-5-5 | 5684 | end | 727 | 830 | 546 | 0 | 387 |  |
| 298 | #102 | judge | c104/judge | 1 |  | claude-haiku-5-5 | 1542 | end | 473 | 170 | 570 | 0 | 218 |  |
| 299 | #102 | reward | c104/reward | 1 |  | claude-haiku-5-5 | 3073 | end | 2322 | 301 | 0 | 0 | 113 |  |
| 300 | #102 | narrate | c104/text | 1 |  | claude-haiku-5-5 | 8370 | end | 786 | 1194 | 546 | 0 | 547 |  |
| 301 | #103 | judge | c105/judge | 1 |  | claude-haiku-5-5 | 3058 | end | 456 | 292 | 570 | 0 | 178 |  |
| 302 | #103 | reward | c105/reward | 1 |  | claude-haiku-5-5 | 2821 | end | 2296 | 286 | 0 | 0 | 15 |  |
| 303 | #103 | narrate | c105/text | 1 |  | claude-haiku-5-5 | 5812 | end | 793 | 793 | 546 | 0 | 364 |  |
| 304 | #105 | judge | c106/judge | 1 |  | claude-haiku-5-5 | 3207 | end | 465 | 408 | 570 | 0 | 146 |  |
| 305 | #105 | reward | c106/reward | 1 |  | claude-haiku-5-5 | 3376 | end | 2264 | 260 | 0 | 0 | 107 |  |
| 306 | #105 | narrate | c106/text | 1 |  | claude-haiku-5-5 | 6716 | end | 761 | 978 | 546 | 0 | 323 |  |
| 307 | #106 | judge | c107/judge | 1 |  | claude-haiku-5-5 | 2817 | end | 450 | 337 | 570 | 0 | 161 |  |
| 308 | #106 | reward | c107/reward | 1 |  | claude-haiku-5-5 | 652 | end | 2216 | 10 | 0 | 0 | 15 |  |
| 309 | #106 | narrate | c107/text | 1 |  | claude-haiku-5-5 | 5602 | end | 690 | 823 | 546 | 0 | 226 |  |
| 310 | #106 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3073 | end | 1149 | 342 | 583 | 0 | 306 |  |
| 311 | #107 | judge | c108/judge | 1 |  | claude-haiku-5-5 | 2163 | end | 478 | 325 | 570 | 0 | 230 |  |
| 312 | #107 | reward | c108/reward | 1 |  | claude-haiku-5-5 | 2673 | end | 2282 | 311 | 0 | 0 | 13 |  |
| 313 | #107 | narrate | c108/text | 1 |  | claude-haiku-5-5 | 7471 | end | 775 | 1349 | 546 | 0 | 367 |  |
| 314 | #108 | judge | c109/judge | 1 |  | claude-haiku-5-5 | 2847 | end | 463 | 192 | 570 | 0 | 232 |  |
| 315 | #108 | reward | c109/reward | 1 |  | claude-haiku-5-5 | 3343 | end | 2306 | 364 | 0 | 0 | 101 |  |
| 316 | #108 | narrate | c109/text | 1 |  | claude-haiku-5-5 | 9684 | end | 784 | 1327 | 546 | 0 | 686 |  |
| 317 | #109 | judge | c110/judge | 1 |  | claude-haiku-5-5 | 1459 | end | 471 | 151 | 570 | 0 | 204 |  |
| 318 | #109 | reward | c110/reward | 1 |  | claude-haiku-5-5 | 3024 | end | 2256 | 448 | 0 | 0 | 220 |  |
| 319 | #109 | narrate | c110/text | 1 |  | claude-haiku-5-5 | 7639 | end | 798 | 1123 | 546 | 0 | 517 |  |
| 320 | #109 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 4229 | end | 1142 | 441 | 583 | 0 | 398 |  |
| 321 | #110 | judge | c111/judge | 1 |  | claude-haiku-5-5 | 1704 | end | 462 | 183 | 570 | 0 | 235 |  |
| 322 | #110 | reward | c111/reward | 1 |  | claude-haiku-5-5 | 4114 | end | 2286 | 692 | 0 | 0 | 410 |  |
| 323 | #110 | narrate | c111/text | 1 |  | claude-haiku-5-5 | 9760 | end | 898 | 1408 | 546 | 0 | 626 |  |
| 324 | #110 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 5890 | end | 1102 | 896 | 583 | 0 | 370 |  |
| 325 | #111 | judge | c112/judge | 1 |  | claude-haiku-5-5 | 2193 | end | 479 | 249 | 570 | 0 | 287 |  |
| 326 | #111 | reward | c112/reward | 1 |  | claude-haiku-5-5 | 5022 | end | 2378 | 742 | 0 | 0 | 208 |  |
| 327 | #111 | narrate | c112/text | 1 |  | claude-haiku-5-5 | 8478 | end | 978 | 1241 | 546 | 0 | 694 |  |
| 328 | #111 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6525 | end | 1183 | 1027 | 583 | 0 | 342 |  |
| 329 | #113 | judge | c113/judge | 1 |  | claude-haiku-5-5 | 3710 | end | 459 | 444 | 570 | 0 | 224 |  |
| 330 | #113 | reward | c113/reward | 1 |  | claude-haiku-5-5 | 3596 | end | 2324 | 621 | 0 | 0 | 323 |  |
| 331 | #113 | narrate | c113/text | 1 |  | claude-haiku-5-5 | 11652 | end | 880 | 1718 | 546 | 0 | 696 |  |
| 332 | #113 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7870 | end | 1277 | 1286 | 583 | 0 | 415 |  |
| 333 | #114 | judge | c114/judge | 1 |  | claude-haiku-5-5 | 1715 | end | 454 | 162 | 570 | 0 | 205 |  |
| 334 | #114 | reward | c114/reward | 1 |  | claude-haiku-5-5 | 811 | end | 2286 | 83 | 0 | 0 | 159 |  |
| 335 | #114 | reward | c114/reward | 2 |  | claude-haiku-5-5 | 2864 | end | 2330 | 237 | 0 | 0 | 78 |  |
| 336 | #114 | narrate | c114/text | 1 |  | claude-haiku-5-5 | 9723 | end | 800 | 1438 | 546 | 0 | 628 |  |
| 337 | #115 | judge | c115/judge | 1 |  | claude-haiku-5-5 | 2266 | end | 463 | 171 | 570 | 0 | 227 |  |
| 338 | #115 | reward | c115/reward | 1 |  | claude-haiku-5-5 | 3417 | end | 2272 | 426 | 0 | 0 | 15 |  |
| 339 | #115 | narrate | c115/text | 1 |  | claude-haiku-5-5 | 5457 | end | 742 | 800 | 546 | 0 | 300 |  |
| 340 | #115 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6438 | end | 1131 | 1044 | 583 | 0 | 292 |  |
| 341 | #116 | judge | c116/judge | 1 |  | claude-haiku-5-5 | 2478 | end | 465 | 312 | 570 | 0 | 217 |  |
| 342 | #116 | reward | c116/reward | 1 |  | claude-haiku-5-5 | 4052 | end | 2288 | 653 | 0 | 0 | 357 |  |
| 343 | #116 | narrate | c116/text | 1 |  | claude-haiku-5-5 | 6664 | end | 766 | 1012 | 546 | 0 | 289 |  |
| 344 | #117 | judge | c117/judge | 1 |  | claude-haiku-5-5 | 3693 | end | 460 | 369 | 570 | 0 | 190 |  |
| 345 | #117 | reward | c117/reward | 1 |  | claude-haiku-5-5 | 2566 | end | 2236 | 222 | 0 | 0 | 103 |  |
| 346 | #117 | narrate | c117/text | 1 |  | claude-haiku-5-5 | 6211 | end | 718 | 949 | 546 | 0 | 245 |  |
| 347 | #118 | judge | c118/judge | 1 |  | claude-haiku-5-5 | 3308 | end | 461 | 316 | 570 | 0 | 163 |  |
| 348 | #118 | reward | c118/reward | 1 |  | claude-haiku-5-5 | 3394 | end | 2276 | 427 | 0 | 0 | 141 |  |
| 349 | #118 | narrate | c118/text | 1 |  | claude-haiku-5-5 | 7380 | end | 773 | 1112 | 546 | 0 | 342 |  |
| 350 | #119 | judge | c119/judge | 1 |  | claude-haiku-5-5 | 1722 | end | 459 | 186 | 570 | 0 | 226 |  |
| 351 | #119 | reward | c119/reward | 1 |  | claude-haiku-5-5 | 3732 | end | 2340 | 310 | 0 | 0 | 83 |  |
| 352 | #119 | narrate | c119/text | 1 |  | claude-haiku-5-5 | 8256 | end | 810 | 1281 | 546 | 0 | 464 |  |
| 353 | #120 | judge | c120/judge | 1 |  | claude-haiku-5-5 | 2288 | end | 477 | 186 | 570 | 0 | 231 |  |
| 354 | #120 | reward | c120/reward | 1 |  | claude-haiku-5-5 | 2685 | end | 2290 | 210 | 0 | 0 | 15 |  |
| 355 | #120 | narrate | c120/text | 1 |  | claude-haiku-5-5 | 6878 | end | 772 | 1022 | 546 | 0 | 354 |  |
| 356 | #120 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3793 | end | 1259 | 479 | 583 | 0 | 426 |  |
| 357 | #120 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 3747 | end | 1288 | 489 | 583 | 0 | 452 |  |
| 358 | #121 | judge | c121/judge | 1 |  | claude-haiku-5-5 | 3361 | end | 462 | 430 | 570 | 0 | 196 |  |
| 359 | #121 | reward | c121/reward | 1 |  | claude-haiku-5-5 | 3232 | end | 2346 | 352 | 0 | 0 | 15 |  |
| 360 | #121 | narrate | c121/text | 1 |  | claude-haiku-5-5 | 8170 | end | 843 | 1225 | 546 | 0 | 582 |  |
| 361 | #122 | judge | c122/judge | 1 |  | claude-haiku-5-5 | 5237 | end | 462 | 415 | 570 | 0 | 201 |  |
| 362 | #122 | reward | c122/reward | 1 |  | claude-haiku-5-5 | 3586 | end | 2312 | 605 | 0 | 0 | 243 |  |
| 363 | #122 | narrate | c122/text | 1 |  | claude-haiku-5-5 | 9201 | end | 794 | 1667 | 546 | 0 | 415 |  |
| 364 | #123 | judge | c123/judge | 1 |  | claude-haiku-5-5 | 1892 | end | 460 | 189 | 570 | 0 | 234 |  |
| 365 | #123 | reward | c123/reward | 1 |  | claude-haiku-5-5 | 4036 | end | 2314 | 677 | 0 | 0 | 187 |  |
| 366 | #123 | narrate | c123/text | 1 |  | claude-haiku-5-5 | 7739 | end | 811 | 1144 | 546 | 0 | 445 |  |
| 367 | #124 | judge | c124/judge | 1 |  | claude-haiku-5-5 | 3349 | end | 477 | 450 | 570 | 0 | 175 |  |
| 368 | #124 | reward | c124/reward | 1 |  | claude-haiku-5-5 | 3488 | end | 2332 | 296 | 0 | 0 | 15 |  |
| 369 | #124 | narrate | c124/text | 1 |  | claude-haiku-5-5 | 6715 | end | 829 | 1012 | 546 | 0 | 394 |  |
| 370 | #125 | judge | c125/judge | 1 |  | claude-haiku-5-5 | 2981 | end | 462 | 273 | 570 | 0 | 201 |  |
| 371 | #125 | reward | c125/reward | 1 |  | claude-haiku-5-5 | 3694 | end | 2268 | 301 | 0 | 0 | 83 |  |
| 372 | #125 | narrate | c125/text | 1 |  | claude-haiku-5-5 | 9472 | end | 766 | 1355 | 546 | 0 | 626 |  |
| 373 | #125 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3875 | end | 1149 | 437 | 583 | 0 | 403 |  |
| 374 | #126 | judge | c126/judge | 1 |  | claude-haiku-5-5 | 2426 | end | 474 | 195 | 570 | 0 | 238 |  |
| 375 | #126 | reward | c126/reward | 1 |  | claude-haiku-5-5 | 2914 | end | 2312 | 426 | 0 | 0 | 211 |  |
| 376 | #126 | narrate | c126/text | 1 |  | claude-haiku-5-5 | 10900 | end | 782 | 1736 | 546 | 0 | 473 |  |
| 377 | #127 | judge | c127/judge | 1 |  | claude-haiku-5-5 | 1840 | end | 454 | 208 | 570 | 0 | 263 |  |
| 378 | #127 | reward | c127/reward | 1 |  | claude-haiku-5-5 | 3119 | end | 2290 | 372 | 0 | 0 | 239 |  |
| 379 | #127 | narrate | c127/text | 1 |  | claude-haiku-5-5 | 10177 | end | 760 | 1623 | 546 | 0 | 460 |  |
| 380 | #128 | judge | c128/judge | 1 |  | claude-haiku-5-5 | 1520 | end | 459 | 162 | 570 | 0 | 193 |  |
| 381 | #128 | reward | c128/reward | 1 |  | claude-haiku-5-5 | 2680 | end | 2288 | 430 | 0 | 0 | 150 |  |
| 382 | #128 | narrate | c128/text | 1 |  | claude-haiku-5-5 | 9362 | end | 785 | 1522 | 546 | 0 | 358 |  |
| 383 | #130 | judge | c129/judge | 1 |  | claude-haiku-5-5 | 1947 | end | 471 | 185 | 570 | 0 | 231 |  |
| 384 | #130 | reward | c129/reward | 1 |  | claude-haiku-5-5 | 3924 | end | 2308 | 458 | 0 | 0 | 199 |  |
| 385 | #130 | narrate | c129/text | 1 |  | claude-haiku-5-5 | 11259 | end | 894 | 1663 | 546 | 0 | 623 |  |
| 386 | #130 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6696 | end | 1152 | 1249 | 583 | 0 | 335 |  |
| 387 | #131 | judge | c130/judge | 1 |  | claude-haiku-5-5 | 4039 | end | 450 | 554 | 570 | 0 | 237 |  |
| 388 | #131 | relate | c130/relate | 1 |  | claude-haiku-5-5 | 3005 | end | 452 | 245 | 599 | 0 | 81 |  |
| 389 | #131 | reward | c130/reward | 1 |  | claude-haiku-5-5 | 3280 | end | 2313 | 480 | 0 | 0 | 249 |  |
| 390 | #131 | narrate | c130/text | 1 |  | claude-haiku-5-5 | 11452 | end | 1036 | 2008 | 546 | 0 | 608 |  |
| 391 | #132 | judge | c131/judge | 1 |  | claude-haiku-5-5 | 1781 | end | 492 | 148 | 570 | 0 | 195 |  |
| 392 | #132 | relate | c131/relate | 1 |  | claude-haiku-5-5 | 3334 | end | 410 | 240 | 599 | 0 | 73 |  |
| 393 | #132 | reward | c131/reward | 1 |  | claude-haiku-5-5 | 2952 | end | 2224 | 527 | 0 | 0 | 249 |  |
| 394 | #132 | narrate | c131/text | 1 |  | claude-haiku-5-5 | 9643 | end | 854 | 1640 | 546 | 0 | 451 |  |
| 395 | #133 | judge | c132/judge | 1 |  | claude-haiku-5-5 | 2901 | end | 461 | 327 | 570 | 0 | 162 |  |
| 396 | #133 | reward | c132/reward | 1 |  | claude-haiku-5-5 | 3065 | end | 2270 | 450 | 0 | 0 | 222 |  |
| 397 | #133 | narrate | c132/text | 1 |  | claude-haiku-5-5 | 2715 | end | 804 | 324 | 546 | 0 | 273 |  |
| 398 | #135 | judge | c133/judge | 1 |  | claude-haiku-5-5 | 2749 | end | 454 | 165 | 570 | 0 | 213 |  |
| 399 | #135 | reward | c133/reward | 1 |  | claude-haiku-5-5 | 2862 | end | 2292 | 348 | 0 | 0 | 212 |  |
| 400 | #135 | narrate | c133/text | 1 |  | claude-haiku-5-5 | 9091 | end | 762 | 1633 | 546 | 0 | 487 |  |
| 401 | #136 | judge | c134/judge | 1 |  | claude-haiku-5-5 | 3159 | end | 461 | 370 | 570 | 0 | 194 |  |
| 402 | #136 | reward | c134/reward | 1 |  | claude-haiku-5-5 | 4332 | end | 2308 | 657 | 0 | 0 | 225 |  |
| 403 | #136 | narrate | c134/text | 1 |  | claude-haiku-5-5 | 8621 | end | 834 | 1233 | 546 | 0 | 488 |  |
| 404 | #137 | judge | c135/judge | 1 |  | claude-haiku-5-5 | 3080 | end | 476 | 320 | 570 | 0 | 188 |  |
| 405 | #137 | reward | c135/reward | 1 |  | claude-haiku-5-5 | 3883 | end | 2312 | 368 | 0 | 0 | 134 |  |
| 406 | #137 | narrate | c135/text | 1 |  | claude-haiku-5-5 | 7975 | end | 809 | 1300 | 546 | 0 | 521 |  |
| 407 | #138 | judge | c136/judge | 1 |  | claude-haiku-5-5 | 1561 | end | 481 | 179 | 570 | 0 | 226 |  |
| 408 | #138 | relate | c136/relate | 1 |  | claude-haiku-5-5 | 3229 | end | 434 | 229 | 599 | 0 | 94 |  |
| 409 | #138 | reward | c136/reward | 1 |  | claude-haiku-5-5 | 4497 | end | 2298 | 313 | 0 | 0 | 103 |  |
| 410 | #138 | narrate | c136/text | 1 |  | claude-haiku-5-5 | 5729 | end | 914 | 803 | 546 | 0 | 321 |  |
| 411 | #139 | judge | c137/judge | 1 |  | claude-haiku-5-5 | 1569 | end | 461 | 168 | 570 | 0 | 225 |  |
| 412 | #139 | reward | c137/reward | 1 |  | claude-haiku-5-5 | 3063 | end | 2306 | 339 | 0 | 0 | 15 |  |
| 413 | #139 | narrate | c137/text | 1 |  | claude-haiku-5-5 | 7116 | end | 803 | 1052 | 546 | 0 | 382 |  |
| 414 | #140 | judge | c138/judge | 1 |  | claude-haiku-5-5 | 1727 | end | 450 | 198 | 570 | 0 | 232 |  |
| 415 | #140 | relate | c138/relate | 1 |  | claude-haiku-5-5 | 4709 | end | 432 | 406 | 599 | 0 | 89 |  |
| 416 | #140 | reward | c138/reward | 1 |  | claude-haiku-5-5 | 3509 | end | 2293 | 266 | 0 | 0 | 104 |  |
| 417 | #140 | narrate | c138/text | 1 |  | claude-haiku-5-5 | 8866 | end | 960 | 1509 | 546 | 0 | 367 |  |
| 418 | #141 | judge | c139/judge | 1 |  | claude-haiku-5-5 | 2923 | end | 456 | 288 | 570 | 0 | 164 |  |
| 419 | #141 | reward | c139/reward | 1 |  | claude-haiku-5-5 | 1790 | end | 2264 | 117 | 0 | 0 | 15 |  |
| 420 | #141 | narrate | c139/text | 1 |  | claude-haiku-5-5 | 7015 | end | 761 | 1054 | 546 | 0 | 345 |  |
| 421 | #142 | judge | c140/judge | 1 |  | claude-haiku-5-5 | 1670 | end | 449 | 156 | 570 | 0 | 204 |  |
| 422 | #142 | relate | c140/relate | 1 |  | claude-haiku-5-5 | 4431 | end | 436 | 417 | 599 | 0 | 82 |  |
| 423 | #142 | reward | c140/reward | 1 |  | claude-haiku-5-5 | 3818 | end | 2258 | 338 | 0 | 0 | 15 |  |
| 424 | #142 | narrate | c140/text | 1 |  | claude-haiku-5-5 | 5829 | end | 910 | 779 | 546 | 0 | 294 |  |
| 425 | #143 | judge | c141/judge | 1 |  | claude-haiku-5-5 | 2840 | end | 479 | 383 | 570 | 0 | 193 |  |
| 426 | #143 | reward | c141/reward | 1 |  | claude-haiku-5-5 | 2464 | end | 2324 | 227 | 0 | 0 | 15 |  |
| 427 | #143 | narrate | c141/text | 1 |  | claude-haiku-5-5 | 6408 | end | 821 | 818 | 546 | 0 | 409 |  |
| 428 | #145 | judge | c142/judge | 1 |  | claude-haiku-5-5 | 3095 | end | 475 | 320 | 570 | 0 | 168 |  |
| 429 | #145 | reward | c142/reward | 1 |  | claude-haiku-5-5 | 3137 | end | 2298 | 450 | 0 | 0 | 223 |  |
| 430 | #145 | narrate | c142/text | 1 |  | claude-haiku-5-5 | 6211 | end | 795 | 946 | 546 | 0 | 306 |  |
| 431 | #146 | judge | c143/judge | 1 |  | claude-haiku-5-5 | 1564 | end | 458 | 142 | 570 | 0 | 197 |  |
| 432 | #146 | reward | c143/reward | 1 |  | claude-haiku-5-5 | 2767 | end | 2250 | 368 | 0 | 0 | 156 |  |
| 433 | #146 | narrate | c143/text | 1 |  | claude-haiku-5-5 | 9454 | end | 747 | 1554 | 546 | 0 | 352 |  |
| 434 | #148 | judge | c144/judge | 1 |  | claude-haiku-5-5 | 1713 | end | 481 | 139 | 570 | 0 | 193 |  |
| 435 | #148 | relate | c144/relate | 1 |  | claude-haiku-5-5 | 3848 | end | 370 | 274 | 599 | 0 | 81 |  |
| 436 | #148 | reward | c144/reward | 1 |  | claude-haiku-5-5 | 3001 | end | 2194 | 401 | 0 | 0 | 235 |  |
| 437 | #148 | narrate | c144/text | 1 |  | claude-haiku-5-5 | 4574 | end | 886 | 707 | 546 | 0 | 203 |  |
| 438 | #149 | judge | c145/judge | 1 |  | claude-haiku-5-5 | 3561 | end | 476 | 325 | 570 | 0 | 161 |  |
| 439 | #149 | reward | c145/reward | 1 |  | claude-haiku-5-5 | 3396 | end | 2296 | 319 | 0 | 0 | 15 |  |
| 440 | #149 | narrate | c145/text | 1 |  | claude-haiku-5-5 | 11473 | end | 793 | 1958 | 546 | 0 | 574 |  |
| 441 | #150 | judge | c146/judge | 1 |  | claude-haiku-5-5 | 3682 | end | 470 | 446 | 570 | 0 | 189 |  |
| 442 | #150 | reward | c146/reward | 1 |  | claude-haiku-5-5 | 2004 | end | 2288 | 130 | 0 | 0 | 15 |  |
| 443 | #150 | narrate | c146/text | 1 |  | claude-haiku-5-5 | 5849 | end | 785 | 1068 | 546 | 0 | 234 |  |
