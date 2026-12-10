# 0s 長局 sakura 帳本

自動產生（tests/real-ai；2026-12-10T10:11:50.437Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 194 | 197177 | 147717 | 192508 | 1952 | 0 | 0 | 1030.5 | 0.0957 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| 建角 | 1 | narrate | 4503 | 0 | 0.0012 |
| 出門 | 1 | narrate | 2966 | 0 | 0.0005 |
| #2 | 3 | judge、reward、narrate | 9172 | 0 | 0.0017 |
| #3 | 1 | narrate | 2505 | 0 | 0.0005 |
| #4 | 3 | judge、reward、narrate | 9900 | 0 | 0.0020 |
| #5 | 5 | narrate、judge、relate、reward | 13696 | 0 | 0.0023 |
| #7 | 2 | narrate | 6260 | 0 | 0.0014 |
| #8 | 9 | narrate | 27495 | 0 | 0.0051 |
| #9 | 11 | narrate | 30178 | 0 | 0.0048 |
| #10 | 10 | narrate | 31208 | 0 | 0.0058 |
| #11 | 4 | narrate、flavor_roster、relate | 10571 | 0 | 0.0022 |
| #12 | 2 | relate、narrate | 4465 | 0 | 0.0007 |
| #14 | 4 | judge、reward、narrate、flavor_roster | 12276 | 0 | 0.0024 |
| #15 | 3 | judge、reward、narrate | 8924 | 0 | 0.0015 |
| #17 | 3 | narrate | 8365 | 0 | 0.0016 |
| #18 | 3 | judge、reward、narrate | 8554 | 0 | 0.0014 |
| #19 | 1 | narrate | 2436 | 0 | 0.0004 |
| #20 | 3 | judge、reward、narrate | 9465 | 0 | 0.0018 |
| #21 | 3 | narrate | 7073 | 0 | 0.0011 |
| #23 | 1 | narrate | 2867 | 0 | 0.0005 |
| #24 | 1 | narrate | 2949 | 0 | 0.0005 |
| #25 | 11 | narrate、judge、reward | 32015 | 0 | 0.0053 |
| #26 | 26 | narrate、scene_gate、sex_record、sink、tendency、relate | 75552 | 0 | 0.0140 |
| #27 | 7 | narrate、scene_gate | 18961 | 0 | 0.0033 |
| #28 | 13 | narrate、scene_gate、sex_record、sink、tendency、relate | 31253 | 0 | 0.0055 |
| #29 | 13 | narrate、scene_gate、sex_record、sink、tendency、relate | 31019 | 0 | 0.0056 |
| #30 | 1 | narrate | 2282 | 0 | 0.0003 |
| #31 | 4 | judge、reward、narrate、flavor_roster | 12821 | 0 | 0.0026 |
| #32 | 1 | narrate | 2904 | 0 | 0.0006 |
| #34 | 2 | relate、narrate | 4544 | 0 | 0.0007 |
| #35 | 6 | narrate、flavor_roster、judge、relate、reward | 17399 | 0 | 0.0033 |
| #36 | 6 | judge、reward、narrate、flavor_roster | 15725 | 0 | 0.0028 |
| #37 | 4 | judge、reward、narrate | 9874 | 0 | 0.0016 |
| #38 | 1 | narrate | 3209 | 0 | 0.0007 |
| #40 | 2 | narrate | 5939 | 0 | 0.0011 |
| #41 | 3 | judge、reward、narrate | 8658 | 0 | 0.0014 |
| #42 | 4 | judge、reward、narrate | 9761 | 0 | 0.0015 |
| #43 | 5 | narrate、judge、relate、reward | 12975 | 0 | 0.0021 |
| #44 | 4 | judge、relate、reward、narrate | 9647 | 0 | 0.0013 |
| #47 | 3 | judge、reward、narrate | 7998 | 0 | 0.0011 |
| #48 | 1 | narrate | 2501 | 0 | 0.0004 |
| #50 | 3 | judge、reward、narrate | 8489 | 0 | 0.0013 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 建角 | narrate | opening/text | 1 |  | claude-haiku-5-5 | 12566 | end | 1349 | 1871 | 0 | 1283 | 455 |  |
| 2 | 出門 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 5156 | end | 903 | 780 | 1283 | 0 | 246 |  |
| 3 | #2 | judge | c3/judge | 1 |  | claude-haiku-5-5 | 2411 | end | 461 | 200 | 0 | 669 | 250 |  |
| 4 | #2 | reward | c3/reward | 1 |  | claude-haiku-5-5 | 3178 | end | 3607 | 472 | 0 | 0 | 196 |  |
| 5 | #2 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 8055 | end | 985 | 1495 | 1283 | 0 | 339 |  |
| 6 | #3 | narrate | / | 1 |  | claude-haiku-5-5 | 5074 | end | 400 | 822 | 1283 | 0 | 199 |  |
| 7 | #4 | judge | c5/judge | 1 |  | claude-haiku-5-5 | 2311 | end | 450 | 166 | 669 | 0 | 214 |  |
| 8 | #4 | reward | c5/reward | 1 |  | claude-haiku-5-5 | 3665 | end | 3529 | 609 | 0 | 0 | 349 |  |
| 9 | #4 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 12469 | end | 1025 | 2169 | 1283 | 0 | 577 |  |
| 10 | #5 | narrate | c6/text | 1 |  | claude-haiku-5-5 | 7396 | end | 678 | 1150 | 1283 | 0 | 519 |  |
| 11 | #5 | judge | c7/judge | 1 |  | claude-haiku-5-5 | 2220 | end | 485 | 194 | 669 | 0 | 234 |  |
| 12 | #5 | relate | c7/relate | 1 |  | claude-haiku-5-5 | 3268 | end | 510 | 335 | 698 | 0 | 106 |  |
| 13 | #5 | reward | c7/reward | 1 |  | claude-haiku-5-5 | 4034 | end | 3588 | 548 | 0 | 0 | 15 |  |
| 14 | #5 | narrate | c7/text | 1 |  | claude-haiku-5-5 | 7496 | end | 1195 | 1080 | 1283 | 0 | 410 |  |
| 15 | #7 | narrate | / | 1 |  | claude-haiku-5-5 | 6505 | end | 510 | 1242 | 1283 | 0 | 370 |  |
| 16 | #7 | narrate | c9/text | 1 |  | claude-haiku-5-5 | 7660 | end | 704 | 1238 | 1283 | 0 | 397 |  |
| 17 | #8 | narrate | / | 1 |  | claude-haiku-5-5 | 5769 | end | 446 | 828 | 1283 | 0 | 375 |  |
| 18 | #8 | narrate | c11/text | 1 |  | claude-haiku-5-5 | 6873 | end | 704 | 973 | 1283 | 0 | 435 |  |
| 19 | #8 | narrate | c12/text | 1 |  | claude-haiku-5-5 | 5175 | end | 659 | 732 | 1283 | 0 | 309 |  |
| 20 | #8 | narrate | c13/text | 1 |  | claude-haiku-5-5 | 8230 | end | 644 | 1360 | 1283 | 0 | 318 |  |
| 21 | #8 | narrate | c14/text | 1 |  | claude-haiku-5-5 | 7051 | end | 699 | 943 | 1283 | 0 | 442 |  |
| 22 | #8 | narrate | / | 1 |  | claude-haiku-5-5 | 6388 | end | 706 | 851 | 1283 | 0 | 153 |  |
| 23 | #8 | narrate | / | 1 |  | claude-haiku-5-5 | 2726 | end | 636 | 199 | 1283 | 0 | 164 |  |
| 24 | #8 | narrate | / | 1 |  | claude-haiku-5-5 | 7773 | end | 532 | 1158 | 1283 | 0 | 177 |  |
| 25 | #8 | narrate | c15/text | 1 |  | claude-haiku-5-5 | 9852 | end | 2363 | 1515 | 1283 | 0 | 594 |  |
| 26 | #9 | narrate | c16/text | 1 |  | claude-haiku-5-5 | 5794 | end | 465 | 858 | 1283 | 0 | 194 |  |
| 27 | #9 | narrate | / | 1 |  | claude-haiku-5-5 | 7696 | end | 398 | 1346 | 1283 | 0 | 395 |  |
| 28 | #9 | narrate | c17/text | 1 |  | claude-haiku-5-5 | 2956 | end | 581 | 328 | 1283 | 0 | 292 |  |
| 29 | #9 | narrate | c18/text | 1 |  | claude-haiku-5-5 | 601 | end | 520 | 11 | 1283 | 0 | 20 |  |
| 30 | #9 | narrate | c18/text | 2 |  | claude-haiku-5-5 | 5626 | end | 540 | 814 | 1283 | 0 | 313 |  |
| 31 | #9 | narrate | / | 1 |  | claude-haiku-5-5 | 7207 | end | 670 | 1008 | 1283 | 0 | 150 |  |
| 32 | #9 | narrate | / | 1 |  | claude-haiku-5-5 | 3700 | end | 588 | 291 | 1283 | 0 | 230 |  |
| 33 | #9 | narrate | / | 1 |  | claude-haiku-5-5 | 2734 | end | 586 | 201 | 1283 | 0 | 172 |  |
| 34 | #9 | narrate | / | 1 |  | claude-haiku-5-5 | 2782 | end | 588 | 313 | 1283 | 0 | 258 |  |
| 35 | #9 | narrate | / | 1 |  | claude-haiku-5-5 | 5982 | end | 562 | 902 | 1283 | 0 | 125 |  |
| 36 | #9 | narrate | c19/text | 1 |  | claude-haiku-5-5 | 10216 | end | 2898 | 1597 | 1283 | 0 | 614 |  |
| 37 | #10 | narrate | c20/text | 1 |  | claude-haiku-5-5 | 4889 | end | 465 | 701 | 1283 | 0 | 286 |  |
| 38 | #10 | narrate | c21/text | 1 |  | claude-haiku-5-5 | 3669 | end | 524 | 480 | 1283 | 0 | 147 |  |
| 39 | #10 | narrate | / | 1 |  | claude-haiku-5-5 | 8004 | end | 700 | 1025 | 1283 | 0 | 145 |  |
| 40 | #10 | narrate | / | 1 |  | claude-haiku-5-5 | 7527 | end | 738 | 1037 | 1283 | 0 | 173 |  |
| 41 | #10 | narrate | / | 1 |  | claude-haiku-5-5 | 6092 | end | 582 | 876 | 1283 | 0 | 131 |  |
| 42 | #10 | narrate | / | 1 |  | claude-haiku-5-5 | 6469 | end | 844 | 986 | 1283 | 0 | 166 |  |
| 43 | #10 | narrate | / | 1 |  | claude-haiku-5-5 | 5407 | end | 546 | 929 | 1283 | 0 | 140 |  |
| 44 | #10 | narrate | c22/text | 1 |  | claude-haiku-5-5 | 6358 | end | 3362 | 842 | 1283 | 0 | 417 |  |
| 45 | #10 | narrate | / | 1 |  | claude-haiku-5-5 | 8349 | end | 464 | 1541 | 1283 | 0 | 440 |  |
| 46 | #10 | narrate | c23/text | 1 |  | claude-haiku-5-5 | 7775 | end | 578 | 1158 | 1283 | 0 | 403 |  |
| 47 | #11 | narrate | c24/text | 1 |  | claude-haiku-5-5 | 7391 | end | 678 | 1061 | 1283 | 0 | 402 |  |
| 48 | #11 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6423 | end | 1113 | 1230 | 682 | 0 | 343 |  |
| 49 | #11 | relate | c25/relate | 1 |  | claude-haiku-5-5 | 4211 | end | 256 | 487 | 698 | 0 | 87 |  |
| 50 | #11 | narrate | c25/text | 1 |  | claude-haiku-5-5 | 5478 | end | 953 | 847 | 1283 | 0 | 277 |  |
| 51 | #12 | relate | c26/relate | 1 |  | claude-haiku-5-5 | 940 | end | 550 | 59 | 698 | 0 | 75 |  |
| 52 | #12 | narrate | c26/text | 1 |  | claude-haiku-5-5 | 5652 | end | 970 | 905 | 1283 | 0 | 306 |  |
| 53 | #14 | judge | c28/judge | 1 |  | claude-haiku-5-5 | 1481 | end | 445 | 179 | 669 | 0 | 218 |  |
| 54 | #14 | reward | c28/reward | 1 |  | claude-haiku-5-5 | 3490 | end | 3521 | 496 | 0 | 0 | 139 |  |
| 55 | #14 | narrate | c28/text | 1 |  | claude-haiku-5-5 | 9326 | end | 1013 | 1586 | 1283 | 0 | 419 |  |
| 56 | #14 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7402 | end | 1102 | 1300 | 682 | 0 | 337 |  |
| 57 | #15 | judge | c29/judge | 1 |  | claude-haiku-5-5 | 2170 | end | 449 | 241 | 669 | 0 | 270 |  |
| 58 | #15 | reward | c29/reward | 1 |  | claude-haiku-5-5 | 2277 | end | 3643 | 192 | 0 | 0 | 107 |  |
| 59 | #15 | narrate | c29/text | 1 |  | claude-haiku-5-5 | 7806 | end | 1031 | 1416 | 1283 | 0 | 375 |  |
| 60 | #17 | narrate | c30/text | 1 |  | claude-haiku-5-5 | 5680 | end | 810 | 861 | 1283 | 0 | 283 |  |
| 61 | #17 | narrate | / | 1 |  | claude-haiku-5-5 | 7129 | end | 354 | 1245 | 1283 | 0 | 358 |  |
| 62 | #17 | narrate | c31/text | 1 |  | claude-haiku-5-5 | 4782 | end | 599 | 647 | 1283 | 0 | 244 |  |
| 63 | #18 | judge | c32/judge | 1 |  | claude-haiku-5-5 | 3027 | end | 461 | 361 | 669 | 0 | 167 |  |
| 64 | #18 | reward | c32/reward | 1 |  | claude-haiku-5-5 | 3272 | end | 3543 | 446 | 0 | 0 | 100 |  |
| 65 | #18 | narrate | c32/text | 1 |  | claude-haiku-5-5 | 6604 | end | 821 | 970 | 1283 | 0 | 342 |  |
| 66 | #19 | narrate | c33/text | 1 |  | claude-haiku-5-5 | 4963 | end | 523 | 630 | 1283 | 0 | 249 |  |
| 67 | #20 | judge | c34/judge | 1 |  | claude-haiku-5-5 | 1930 | end | 460 | 224 | 669 | 0 | 259 |  |
| 68 | #20 | reward | c34/reward | 1 |  | claude-haiku-5-5 | 3684 | end | 3581 | 662 | 0 | 0 | 361 |  |
| 69 | #20 | narrate | c34/text | 1 |  | claude-haiku-5-5 | 9984 | end | 1011 | 1575 | 1283 | 0 | 507 |  |
| 70 | #21 | narrate | / | 1 |  | claude-haiku-5-5 | 3217 | end | 364 | 366 | 1283 | 0 | 310 |  |
| 71 | #21 | narrate | c35/text | 1 |  | claude-haiku-5-5 | 4722 | end | 531 | 696 | 1283 | 0 | 252 |  |
| 72 | #21 | narrate | / | 1 |  | claude-haiku-5-5 | 5961 | end | 374 | 893 | 1283 | 0 | 194 |  |
| 73 | #23 | narrate | c37/text | 1 |  | claude-haiku-5-5 | 5871 | end | 650 | 934 | 1283 | 0 | 371 |  |
| 74 | #24 | narrate | c38/text | 1 |  | claude-haiku-5-5 | 5348 | end | 846 | 820 | 1283 | 0 | 310 |  |
| 75 | #25 | narrate | c40/text | 1 |  | claude-haiku-5-5 | 4862 | end | 663 | 699 | 1283 | 0 | 211 |  |
| 76 | #25 | narrate | c41/text | 1 |  | claude-haiku-5-5 | 7952 | end | 656 | 1089 | 1283 | 0 | 458 |  |
| 77 | #25 | narrate | / | 1 |  | claude-haiku-5-5 | 2634 | end | 384 | 308 | 1283 | 0 | 233 |  |
| 78 | #25 | judge | c42/judge | 1 |  | claude-haiku-5-5 | 1648 | end | 447 | 171 | 669 | 0 | 222 |  |
| 79 | #25 | reward | c42/reward | 1 |  | claude-haiku-5-5 | 4947 | end | 3525 | 907 | 0 | 0 | 275 |  |
| 80 | #25 | narrate | c42/text | 1 |  | claude-haiku-5-5 | 5245 | end | 1047 | 742 | 1283 | 0 | 345 |  |
| 81 | #25 | narrate | c43/text | 1 |  | claude-haiku-5-5 | 6682 | end | 715 | 934 | 1283 | 0 | 371 |  |
| 82 | #25 | narrate | / | 1 |  | claude-haiku-5-5 | 7808 | end | 716 | 1034 | 1283 | 0 | 162 |  |
| 83 | #25 | narrate | / | 1 |  | claude-haiku-5-5 | 3230 | end | 646 | 166 | 1283 | 0 | 138 |  |
| 84 | #25 | narrate | / | 1 |  | claude-haiku-5-5 | 5773 | end | 594 | 756 | 1283 | 0 | 138 |  |
| 85 | #25 | narrate | c44/text | 1 |  | claude-haiku-5-5 | 8027 | end | 2478 | 1122 | 1283 | 0 | 627 |  |
| 86 | #26 | narrate | c45/text | 1 |  | claude-haiku-5-5 | 3515 | end | 465 | 517 | 1283 | 0 | 130 |  |
| 87 | #26 | narrate | c46/text | 1 |  | claude-haiku-5-5 | 7672 | end | 520 | 1138 | 1283 | 0 | 351 |  |
| 88 | #26 | narrate | / | 1 |  | claude-haiku-5-5 | 4003 | end | 414 | 621 | 1283 | 0 | 250 |  |
| 89 | #26 | narrate | c47/text | 1 |  | claude-haiku-5-5 | 5065 | end | 528 | 706 | 1283 | 0 | 250 |  |
| 90 | #26 | narrate | / | 1 |  | claude-haiku-5-5 | 13720 | end | 978 | 1230 | 1283 | 0 | 174 |  |
| 91 | #26 | narrate | / | 1 |  | claude-haiku-5-5 | 14681 | end | 912 | 1639 | 1283 | 0 | 168 |  |
| 92 | #26 | narrate | / | 1 |  | claude-haiku-5-5 | 12435 | end | 636 | 1157 | 1283 | 0 | 163 |  |
| 93 | #26 | narrate | / | 1 |  | claude-haiku-5-5 | 6242 | end | 698 | 1070 | 1283 | 0 | 168 |  |
| 94 | #26 | narrate | / | 1 |  | claude-haiku-5-5 | 6619 | end | 702 | 1139 | 1283 | 0 | 193 |  |
| 95 | #26 | narrate | / | 1 |  | claude-haiku-5-5 | 6210 | end | 666 | 1016 | 1283 | 0 | 141 |  |
| 96 | #26 | narrate | / | 1 |  | claude-haiku-5-5 | 7902 | end | 868 | 1338 | 1283 | 0 | 187 |  |
| 97 | #26 | narrate | / | 1 |  | claude-haiku-5-5 | 6988 | end | 874 | 1181 | 1283 | 0 | 182 |  |
| 98 | #26 | narrate | / | 1 |  | claude-haiku-5-5 | 6631 | end | 680 | 1069 | 1283 | 0 | 149 |  |
| 99 | #26 | narrate | c48/text | 1 |  | claude-haiku-5-5 | 595 | end | 3494 | 6 | 1283 | 0 | 9 |  |
| 100 | #26 | narrate | / | 1 |  | claude-haiku-5-5 | 6347 | end | 480 | 883 | 1283 | 0 | 369 |  |
| 101 | #26 | narrate | c48/text | 2 |  | claude-haiku-5-5 | 12049 | end | 3514 | 1640 | 1283 | 0 | 879 |  |
| 102 | #26 | narrate | c49/text | 1 |  | claude-haiku-5-5 | 7212 | end | 682 | 1025 | 1283 | 0 | 341 |  |
| 103 | #26 | scene_gate | c50/gate | 1 | 是 | claude-haiku-5-5 | 3632 | end | 787 | 572 | 979 | 0 | 154 |  |
| 104 | #26 | narrate | c50/text | 1 | 是 | claude-haiku-5-5 | 7484 | end | 618 | 1130 | 1283 | 0 | 401 |  |
| 105 | #26 | sex_record | c51/sex | 1 | 是 | claude-haiku-5-5 | 3207 | end | 650 | 455 | 737 | 0 | 94 |  |
| 106 | #26 | sink | c51/sink | 1 | 是 | claude-haiku-5-5 | 3321 | end | 568 | 375 | 601 | 0 | 82 |  |
| 107 | #26 | tendency | c51/tend | 1 | 是 | claude-haiku-5-5 | 655 | end | 406 | 10 | 527 | 0 | 11 |  |
| 108 | #26 | relate | c51/relate | 1 |  | claude-haiku-5-5 | 965 | end | 439 | 28 | 634 | 0 | 41 |  |
| 109 | #26 | sex_record | c51/sex | 2 | 是 | claude-haiku-5-5 | 2898 | end | 695 | 397 | 737 | 0 | 97 |  |
| 110 | #26 | narrate | c51/text | 1 | 是 | claude-haiku-5-5 | 11903 | end | 1118 | 2197 | 1283 | 0 | 570 |  |
| 111 | #26 | narrate | c52/text | 1 |  | claude-haiku-5-5 | 2502 | end | 482 | 264 | 1283 | 0 | 232 |  |
| 112 | #27 | narrate | c53/text | 1 |  | claude-haiku-5-5 | 6172 | end | 520 | 925 | 1283 | 0 | 268 |  |
| 113 | #27 | narrate | c54/text | 1 |  | claude-haiku-5-5 | 6400 | end | 1502 | 842 | 1283 | 0 | 435 |  |
| 114 | #27 | narrate | / | 1 |  | claude-haiku-5-5 | 6538 | end | 412 | 1033 | 1283 | 0 | 374 |  |
| 115 | #27 | narrate | c55/text | 1 |  | claude-haiku-5-5 | 5080 | end | 628 | 695 | 1283 | 0 | 256 |  |
| 116 | #27 | scene_gate | c56/gate | 1 | 是 | claude-haiku-5-5 | 1215 | end | 718 | 134 | 979 | 0 | 166 |  |
| 117 | #27 | narrate | c56/text | 1 | 是 | claude-haiku-5-5 | 8839 | end | 646 | 1435 | 1283 | 0 | 313 |  |
| 118 | #27 | narrate | c57/text | 1 |  | claude-haiku-5-5 | 3012 | end | 482 | 312 | 1283 | 0 | 277 |  |
| 119 | #28 | narrate | c58/text | 1 |  | claude-haiku-5-5 | 4445 | end | 520 | 705 | 1283 | 0 | 174 |  |
| 120 | #28 | narrate | c59/text | 1 |  | claude-haiku-5-5 | 10167 | end | 1644 | 1670 | 1283 | 0 | 444 |  |
| 121 | #28 | narrate | / | 1 |  | claude-haiku-5-5 | 6274 | end | 480 | 925 | 1283 | 0 | 386 |  |
| 122 | #28 | narrate | c60/text | 1 |  | claude-haiku-5-5 | 6958 | end | 628 | 986 | 1283 | 0 | 379 |  |
| 123 | #28 | scene_gate | c61/gate | 1 | 是 | claude-haiku-5-5 | 4389 | end | 810 | 607 | 979 | 0 | 156 |  |
| 124 | #28 | narrate | c61/text | 1 | 是 | claude-haiku-5-5 | 6249 | end | 648 | 870 | 1283 | 0 | 342 |  |
| 125 | #28 | sex_record | c62/sex | 1 | 是 | claude-haiku-5-5 | 4297 | end | 622 | 617 | 737 | 0 | 86 |  |
| 126 | #28 | sink | c62/sink | 1 | 是 | claude-haiku-5-5 | 1757 | end | 573 | 118 | 601 | 0 | 121 |  |
| 127 | #28 | tendency | c62/tend | 1 | 是 | claude-haiku-5-5 | 1076 | end | 410 | 10 | 527 | 0 | 11 |  |
| 128 | #28 | relate | c62/relate | 1 |  | claude-haiku-5-5 | 1159 | end | 442 | 28 | 634 | 0 | 41 |  |
| 129 | #28 | sex_record | c62/sex | 2 | 是 | claude-haiku-5-5 | 3542 | end | 667 | 557 | 737 | 0 | 96 |  |
| 130 | #28 | narrate | c62/text | 1 | 是 | claude-haiku-5-5 | 10390 | end | 1102 | 1719 | 1283 | 0 | 455 |  |
| 131 | #28 | narrate | c63/text | 1 |  | claude-haiku-5-5 | 2607 | end | 482 | 217 | 1283 | 0 | 194 |  |
| 132 | #29 | narrate | c64/text | 1 |  | claude-haiku-5-5 | 4807 | end | 520 | 637 | 1283 | 0 | 155 |  |
| 133 | #29 | narrate | c65/text | 1 |  | claude-haiku-5-5 | 6341 | end | 1274 | 1087 | 1283 | 0 | 272 |  |
| 134 | #29 | narrate | / | 1 |  | claude-haiku-5-5 | 8029 | end | 480 | 1486 | 1283 | 0 | 358 |  |
| 135 | #29 | narrate | c66/text | 1 |  | claude-haiku-5-5 | 7608 | end | 680 | 977 | 1283 | 0 | 505 |  |
| 136 | #29 | scene_gate | c67/gate | 1 | 是 | claude-haiku-5-5 | 1447 | end | 802 | 133 | 979 | 0 | 161 |  |
| 137 | #29 | narrate | c67/text | 1 | 是 | claude-haiku-5-5 | 7176 | end | 648 | 1097 | 1283 | 0 | 466 |  |
| 138 | #29 | sex_record | c68/sex | 1 | 是 | claude-haiku-5-5 | 4190 | end | 606 | 610 | 737 | 0 | 93 |  |
| 139 | #29 | sink | c68/sink | 1 | 是 | claude-haiku-5-5 | 3070 | end | 558 | 385 | 601 | 0 | 103 |  |
| 140 | #29 | tendency | c68/tend | 1 | 是 | claude-haiku-5-5 | 573 | end | 398 | 10 | 527 | 0 | 11 |  |
| 141 | #29 | relate | c68/relate | 1 |  | claude-haiku-5-5 | 2247 | end | 433 | 138 | 634 | 0 | 41 |  |
| 142 | #29 | sex_record | c68/sex | 2 | 是 | claude-haiku-5-5 | 4126 | end | 644 | 509 | 737 | 0 | 95 |  |
| 143 | #29 | narrate | c68/text | 1 | 是 | claude-haiku-5-5 | 10091 | end | 1016 | 1665 | 1283 | 0 | 477 |  |
| 144 | #29 | narrate | c69/text | 1 |  | claude-haiku-5-5 | 4318 | end | 482 | 548 | 1283 | 0 | 261 |  |
| 145 | #30 | narrate | c70/text | 1 |  | claude-haiku-5-5 | 3497 | end | 457 | 542 | 1283 | 0 | 133 |  |
| 146 | #31 | judge | c71/judge | 1 |  | claude-haiku-5-5 | 1684 | end | 443 | 194 | 669 | 0 | 230 |  |
| 147 | #31 | reward | c71/reward | 1 |  | claude-haiku-5-5 | 3366 | end | 3551 | 562 | 0 | 0 | 257 |  |
| 148 | #31 | narrate | c71/text | 1 |  | claude-haiku-5-5 | 7863 | end | 1077 | 1236 | 1283 | 0 | 420 |  |
| 149 | #31 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 9927 | end | 1277 | 1847 | 682 | 0 | 356 |  |
| 150 | #32 | narrate | c72/text | 1 |  | claude-haiku-5-5 | 5846 | end | 630 | 991 | 1283 | 0 | 205 |  |
| 151 | #34 | relate | c74/relate | 1 |  | claude-haiku-5-5 | 3881 | end | 676 | 294 | 698 | 0 | 38 |  |
| 152 | #34 | narrate | c74/text | 1 |  | claude-haiku-5-5 | 4450 | end | 890 | 703 | 1283 | 0 | 253 |  |
| 153 | #35 | narrate | c76/text | 1 |  | claude-haiku-5-5 | 6526 | end | 700 | 1043 | 1283 | 0 | 345 |  |
| 154 | #35 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7805 | end | 1141 | 1319 | 682 | 0 | 374 |  |
| 155 | #35 | judge | c77/judge | 1 |  | claude-haiku-5-5 | 4682 | end | 490 | 680 | 669 | 0 | 229 |  |
| 156 | #35 | relate | c77/relate | 1 |  | claude-haiku-5-5 | 3773 | end | 558 | 369 | 698 | 0 | 110 |  |
| 157 | #35 | reward | c77/reward | 1 |  | claude-haiku-5-5 | 3173 | end | 3641 | 393 | 0 | 0 | 15 |  |
| 158 | #35 | narrate | c77/text | 1 |  | claude-haiku-5-5 | 7099 | end | 1263 | 1187 | 1283 | 0 | 263 |  |
| 159 | #36 | judge | c78/judge | 1 |  | claude-haiku-5-5 | 4961 | end | 449 | 690 | 669 | 0 | 145 |  |
| 160 | #36 | judge | c78/judge | 2 |  | claude-haiku-5-5 | 3976 | end | 504 | 583 | 669 | 0 | 192 |  |
| 161 | #36 | reward | c78/reward | 1 |  | claude-haiku-5-5 | 4523 | end | 3525 | 604 | 0 | 0 | 188 |  |
| 162 | #36 | narrate | c78/text | 1 |  | claude-haiku-5-5 | 7956 | end | 810 | 1091 | 1283 | 0 | 521 |  |
| 163 | #36 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3867 | end | 1259 | 479 | 682 | 0 | 423 |  |
| 164 | #36 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 3494 | end | 1288 | 458 | 682 | 0 | 418 |  |
| 165 | #37 | judge | c79/judge | 1 |  | claude-haiku-5-5 | 3097 | end | 454 | 489 | 669 | 0 | 214 |  |
| 166 | #37 | judge | c79/judge | 2 |  | claude-haiku-5-5 | 3866 | end | 509 | 343 | 669 | 0 | 166 |  |
| 167 | #37 | reward | c79/reward | 1 |  | claude-haiku-5-5 | 2746 | end | 3477 | 258 | 0 | 0 | 123 |  |
| 168 | #37 | narrate | c79/text | 1 |  | claude-haiku-5-5 | 7156 | end | 768 | 955 | 1283 | 0 | 293 |  |
| 169 | #38 | narrate | c80/text | 1 |  | claude-haiku-5-5 | 7518 | end | 784 | 1142 | 1283 | 0 | 396 |  |
| 170 | #40 | narrate | c82/text | 1 |  | claude-haiku-5-5 | 5742 | end | 650 | 829 | 1283 | 0 | 300 |  |
| 171 | #40 | narrate | c83/text | 1 |  | claude-haiku-5-5 | 6809 | end | 865 | 1029 | 1283 | 0 | 346 |  |
| 172 | #41 | judge | c84/judge | 1 |  | claude-haiku-5-5 | 4959 | end | 461 | 168 | 669 | 0 | 209 |  |
| 173 | #41 | reward | c84/reward | 1 |  | claude-haiku-5-5 | 3501 | end | 3543 | 591 | 0 | 0 | 344 |  |
| 174 | #41 | narrate | c84/text | 1 |  | claude-haiku-5-5 | 7448 | end | 848 | 1095 | 1283 | 0 | 463 |  |
| 175 | #42 | judge | c85/judge | 1 |  | claude-haiku-5-5 | 2632 | end | 463 | 234 | 669 | 0 | 259 |  |
| 176 | #42 | judge | c85/judge | 2 |  | claude-haiku-5-5 | 2832 | end | 518 | 428 | 669 | 0 | 174 |  |
| 177 | #42 | reward | c85/reward | 1 |  | claude-haiku-5-5 | 3292 | end | 3543 | 325 | 0 | 0 | 200 |  |
| 178 | #42 | narrate | c85/text | 1 |  | claude-haiku-5-5 | 6098 | end | 800 | 829 | 1283 | 0 | 358 |  |
| 179 | #43 | narrate | c86/text | 1 |  | claude-haiku-5-5 | 5509 | end | 551 | 933 | 1283 | 0 | 212 |  |
| 180 | #43 | judge | c87/judge | 1 |  | claude-haiku-5-5 | 2338 | end | 479 | 204 | 669 | 0 | 234 |  |
| 181 | #43 | relate | c87/relate | 1 |  | claude-haiku-5-5 | 2920 | end | 522 | 251 | 698 | 0 | 89 |  |
| 182 | #43 | reward | c87/reward | 1 |  | claude-haiku-5-5 | 2523 | end | 3601 | 208 | 0 | 0 | 15 |  |
| 183 | #43 | narrate | c87/text | 1 |  | claude-haiku-5-5 | 7228 | end | 1002 | 1291 | 1283 | 0 | 345 |  |
| 184 | #44 | judge | c88/judge | 1 |  | claude-haiku-5-5 | 2197 | end | 469 | 192 | 669 | 0 | 232 |  |
| 185 | #44 | relate | c88/relate | 1 |  | claude-haiku-5-5 | 1070 | end | 456 | 72 | 698 | 0 | 85 |  |
| 186 | #44 | reward | c88/reward | 1 |  | claude-haiku-5-5 | 2941 | end | 3545 | 425 | 0 | 0 | 183 |  |
| 187 | #44 | narrate | c88/text | 1 |  | claude-haiku-5-5 | 5599 | end | 1036 | 802 | 1283 | 0 | 298 |  |
| 188 | #47 | judge | c90/judge | 1 |  | claude-haiku-5-5 | 2641 | end | 460 | 212 | 669 | 0 | 240 |  |
| 189 | #47 | reward | c90/reward | 1 |  | claude-haiku-5-5 | 2113 | end | 3587 | 163 | 0 | 0 | 81 |  |
| 190 | #47 | narrate | c90/text | 1 |  | claude-haiku-5-5 | 5321 | end | 780 | 844 | 1283 | 0 | 221 |  |
| 191 | #48 | narrate | c91/text | 1 |  | claude-haiku-5-5 | 3825 | end | 670 | 548 | 1283 | 0 | 179 |  |
| 192 | #50 | judge | c92/judge | 1 |  | claude-haiku-5-5 | 2242 | end | 447 | 176 | 669 | 0 | 229 |  |
| 193 | #50 | reward | c92/reward | 1 |  | claude-haiku-5-5 | 2296 | end | 3547 | 244 | 0 | 0 | 15 |  |
| 194 | #50 | narrate | c92/text | 1 |  | claude-haiku-5-5 | 8511 | end | 872 | 1251 | 1283 | 0 | 456 |  |
