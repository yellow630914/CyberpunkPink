# 0s 任務巡覽 片 1 帳本

自動產生（tests/real-ai；2026-12-10T02:58:09.732Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 352 | 250235 | 317590 | 230323 | 0 | 0 | 0 | 2101.0 | 0.1861 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| pth_pilot | 28 | narrate | 55700 | 0 | 0.0134 |
| fd_monroe | 12 | narrate | 28285 | 0 | 0.0074 |
| fd_eliza | 2 | narrate | 4816 | 0 | 0.0013 |
| cp_rei | 6 | narrate | 12996 | 0 | 0.0033 |
| fc_nectar | 17 | narrate | 36783 | 0 | 0.0094 |
| fc_blackspring | 20 | narrate | 38040 | 0 | 0.0088 |
| fc_tokko | 124 | narrate、sex_record、sink、tendency、relate、scene_gate | 295473 | 0 | 0.0691 |
| fc_festival | 22 | narrate | 56601 | 0 | 0.0143 |
| fc_guard | 12 | narrate | 28926 | 0 | 0.0077 |
| bq_fengfeng | 23 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 52887 | 0 | 0.0110 |
| bq_sanmao | 19 | narrate、scene_gate、sex_record、sink、tendency、relate | 41423 | 0 | 0.0086 |
| bq_shentang | 18 | narrate、scene_gate、sex_record、sink、tendency、relate | 40351 | 0 | 0.0091 |
| bq_dolly | 3 | narrate | 7082 | 0 | 0.0018 |
| os_touka | 11 | narrate、scene_gate、sex_record、sink、tendency、relate | 22710 | 0 | 0.0045 |
| os_baiwei | 11 | narrate、scene_gate、sex_record、sink、tendency、relate | 23243 | 0 | 0.0048 |
| os_runa | 11 | narrate、scene_gate、sex_record、sink、tendency、relate | 23080 | 0 | 0.0047 |
| os_jess | 11 | narrate、scene_gate、sex_record、sink、tendency、relate | 25296 | 0 | 0.0058 |
| ex_kate | 2 | narrate | 4456 | 0 | 0.0011 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | pth_pilot | narrate | c1/text | 1 |  | claude-haiku-5-5 | 6563 | end | 727 | 943 | 645 | 0 | 373 |  |
| 2 | pth_pilot | narrate | c2/text | 1 |  | claude-haiku-5-5 | 5301 | end | 558 | 824 | 645 | 0 | 285 |  |
| 3 | pth_pilot | narrate | / | 1 |  | claude-haiku-5-5 | 6328 | end | 490 | 1044 | 645 | 0 | 350 |  |
| 4 | pth_pilot | narrate | c3/text | 1 |  | claude-haiku-5-5 | 8526 | end | 597 | 1558 | 645 | 0 | 393 |  |
| 5 | pth_pilot | narrate | c4/text | 1 |  | claude-haiku-5-5 | 7261 | end | 625 | 1238 | 645 | 0 | 300 |  |
| 6 | pth_pilot | narrate | c6/text | 1 |  | claude-haiku-5-5 | 6112 | end | 558 | 939 | 645 | 0 | 298 |  |
| 7 | pth_pilot | narrate | / | 1 |  | claude-haiku-5-5 | 3395 | end | 376 | 390 | 645 | 0 | 299 |  |
| 8 | pth_pilot | narrate | c7/text | 1 |  | claude-haiku-5-5 | 5883 | end | 547 | 653 | 645 | 0 | 287 |  |
| 9 | pth_pilot | narrate | c8/text | 1 |  | claude-haiku-5-5 | 6158 | end | 499 | 865 | 645 | 0 | 351 |  |
| 10 | pth_pilot | narrate | c9/text | 1 |  | claude-haiku-5-5 | 3131 | end | 465 | 429 | 645 | 0 | 113 |  |
| 11 | pth_pilot | narrate | / | 1 |  | claude-haiku-5-5 | 6244 | end | 384 | 1041 | 645 | 0 | 285 |  |
| 12 | pth_pilot | narrate | c10/text | 1 |  | claude-haiku-5-5 | 4350 | end | 529 | 601 | 645 | 0 | 210 |  |
| 13 | pth_pilot | narrate | c11/text | 1 |  | claude-haiku-5-5 | 6652 | end | 514 | 1037 | 645 | 0 | 209 |  |
| 14 | pth_pilot | narrate | c12/text | 1 |  | claude-haiku-5-5 | 4746 | end | 457 | 808 | 645 | 0 | 192 |  |
| 15 | pth_pilot | narrate | c13/text | 1 |  | claude-haiku-5-5 | 4879 | end | 499 | 689 | 645 | 0 | 163 |  |
| 16 | pth_pilot | narrate | c14/text | 1 |  | claude-haiku-5-5 | 5783 | end | 465 | 799 | 645 | 0 | 358 |  |
| 17 | pth_pilot | narrate | c15/text | 1 |  | claude-haiku-5-5 | 3220 | end | 514 | 376 | 645 | 0 | 357 |  |
| 18 | pth_pilot | narrate | c16/text | 1 |  | claude-haiku-5-5 | 4767 | end | 457 | 662 | 645 | 0 | 161 |  |
| 19 | pth_pilot | narrate | c17/text | 1 |  | claude-haiku-5-5 | 4702 | end | 499 | 709 | 645 | 0 | 184 |  |
| 20 | pth_pilot | narrate | c18/text | 1 |  | claude-haiku-5-5 | 5308 | end | 465 | 777 | 645 | 0 | 266 |  |
| 21 | pth_pilot | narrate | / | 1 |  | claude-haiku-5-5 | 5822 | end | 384 | 1020 | 645 | 0 | 257 |  |
| 22 | pth_pilot | narrate | c19/text | 1 |  | claude-haiku-5-5 | 5741 | end | 518 | 843 | 645 | 0 | 271 |  |
| 23 | pth_pilot | narrate | c20/text | 1 |  | claude-haiku-5-5 | 8127 | end | 514 | 1281 | 645 | 0 | 316 |  |
| 24 | pth_pilot | narrate | c21/text | 1 |  | claude-haiku-5-5 | 4249 | end | 457 | 657 | 645 | 0 | 172 |  |
| 25 | pth_pilot | narrate | c22/text | 1 |  | claude-haiku-5-5 | 5405 | end | 499 | 787 | 645 | 0 | 271 |  |
| 26 | pth_pilot | narrate | c23/text | 1 |  | claude-haiku-5-5 | 6168 | end | 465 | 965 | 645 | 0 | 326 |  |
| 27 | pth_pilot | narrate | c24/text | 1 |  | claude-haiku-5-5 | 6397 | end | 514 | 939 | 645 | 0 | 382 |  |
| 28 | pth_pilot | narrate | c25/text | 1 |  | claude-haiku-5-5 | 4944 | end | 457 | 733 | 645 | 0 | 260 |  |
| 29 | fd_monroe | narrate | c27/text | 1 |  | claude-haiku-5-5 | 4863 | end | 457 | 778 | 645 | 0 | 267 |  |
| 30 | fd_monroe | narrate | c28/text | 1 |  | claude-haiku-5-5 | 7477 | end | 572 | 1240 | 645 | 0 | 282 |  |
| 31 | fd_monroe | narrate | c29/text | 1 |  | claude-haiku-5-5 | 6456 | end | 583 | 919 | 645 | 0 | 235 |  |
| 32 | fd_monroe | narrate | / | 1 |  | claude-haiku-5-5 | 6720 | end | 420 | 1005 | 645 | 0 | 269 |  |
| 33 | fd_monroe | narrate | c30/text | 1 |  | claude-haiku-5-5 | 6325 | end | 590 | 869 | 645 | 0 | 440 |  |
| 34 | fd_monroe | narrate | c31/text | 1 |  | claude-haiku-5-5 | 5062 | end | 802 | 805 | 645 | 0 | 237 |  |
| 35 | fd_monroe | narrate | c33/text | 1 |  | claude-haiku-5-5 | 6491 | end | 548 | 951 | 645 | 0 | 373 |  |
| 36 | fd_monroe | narrate | / | 1 |  | claude-haiku-5-5 | 8564 | end | 534 | 1395 | 645 | 0 | 330 |  |
| 37 | fd_monroe | narrate | c34/text | 1 |  | claude-haiku-5-5 | 8892 | end | 594 | 1524 | 645 | 0 | 393 |  |
| 38 | fd_monroe | narrate | c35/text | 1 |  | claude-haiku-5-5 | 6139 | end | 625 | 914 | 645 | 0 | 398 |  |
| 39 | fd_monroe | narrate | c37/text | 1 |  | claude-haiku-5-5 | 9405 | end | 858 | 1681 | 645 | 0 | 334 |  |
| 40 | fd_monroe | narrate | c39/text | 1 |  | claude-haiku-5-5 | 6304 | end | 798 | 1083 | 645 | 0 | 172 |  |
| 41 | fd_eliza | narrate | c41/text | 1 |  | claude-haiku-5-5 | 7892 | end | 562 | 1403 | 645 | 0 | 308 |  |
| 42 | fd_eliza | narrate | c42/text | 1 |  | claude-haiku-5-5 | 6183 | end | 617 | 944 | 645 | 0 | 252 |  |
| 43 | cp_rei | narrate | c44/text | 1 |  | claude-haiku-5-5 | 6362 | end | 523 | 941 | 645 | 0 | 351 |  |
| 44 | cp_rei | narrate | c45/text | 1 |  | claude-haiku-5-5 | 6752 | end | 730 | 1078 | 645 | 0 | 378 |  |
| 45 | cp_rei | narrate | c46/text | 1 |  | claude-haiku-5-5 | 7580 | end | 638 | 1112 | 645 | 0 | 384 |  |
| 46 | cp_rei | narrate | / | 1 |  | claude-haiku-5-5 | 4792 | end | 380 | 794 | 645 | 0 | 198 |  |
| 47 | cp_rei | narrate | c47/text | 1 |  | claude-haiku-5-5 | 5766 | end | 534 | 759 | 645 | 0 | 279 |  |
| 48 | cp_rei | narrate | c48/text | 1 |  | claude-haiku-5-5 | 7174 | end | 561 | 1076 | 645 | 0 | 376 |  |
| 49 | fc_nectar | narrate | c50/text | 1 |  | claude-haiku-5-5 | 5472 | end | 459 | 756 | 645 | 0 | 323 |  |
| 50 | fc_nectar | narrate | c51/text | 1 |  | claude-haiku-5-5 | 7018 | end | 589 | 913 | 645 | 0 | 372 |  |
| 51 | fc_nectar | narrate | c52/text | 1 |  | claude-haiku-5-5 | 7909 | end | 535 | 1386 | 645 | 0 | 329 |  |
| 52 | fc_nectar | narrate | c53/text | 1 |  | claude-haiku-5-5 | 7448 | end | 584 | 1046 | 645 | 0 | 357 |  |
| 53 | fc_nectar | narrate | c54/text | 1 |  | claude-haiku-5-5 | 5000 | end | 457 | 741 | 645 | 0 | 239 |  |
| 54 | fc_nectar | narrate | c55/text | 1 |  | claude-haiku-5-5 | 5759 | end | 589 | 842 | 645 | 0 | 306 |  |
| 55 | fc_nectar | narrate | c56/text | 1 |  | claude-haiku-5-5 | 9279 | end | 535 | 1617 | 645 | 0 | 355 |  |
| 56 | fc_nectar | narrate | c57/text | 1 |  | claude-haiku-5-5 | 8770 | end | 584 | 1440 | 645 | 0 | 367 |  |
| 57 | fc_nectar | narrate | c58/text | 1 |  | claude-haiku-5-5 | 6156 | end | 457 | 1032 | 645 | 0 | 250 |  |
| 58 | fc_nectar | narrate | c59/text | 1 |  | claude-haiku-5-5 | 6238 | end | 589 | 882 | 645 | 0 | 267 |  |
| 59 | fc_nectar | narrate | c60/text | 1 |  | claude-haiku-5-5 | 7673 | end | 535 | 1230 | 645 | 0 | 280 |  |
| 60 | fc_nectar | narrate | c61/text | 1 |  | claude-haiku-5-5 | 6589 | end | 584 | 951 | 645 | 0 | 315 |  |
| 61 | fc_nectar | narrate | c62/text | 1 |  | claude-haiku-5-5 | 3902 | end | 457 | 564 | 645 | 0 | 188 |  |
| 62 | fc_nectar | narrate | c63/text | 1 |  | claude-haiku-5-5 | 5182 | end | 589 | 772 | 645 | 0 | 263 |  |
| 63 | fc_nectar | narrate | c64/text | 1 |  | claude-haiku-5-5 | 5758 | end | 535 | 839 | 645 | 0 | 313 |  |
| 64 | fc_nectar | narrate | c65/text | 1 |  | claude-haiku-5-5 | 6228 | end | 584 | 868 | 645 | 0 | 310 |  |
| 65 | fc_nectar | narrate | c66/text | 1 |  | claude-haiku-5-5 | 5200 | end | 457 | 820 | 645 | 0 | 147 |  |
| 66 | fc_blackspring | narrate | c68/text | 1 |  | claude-haiku-5-5 | 5295 | end | 529 | 738 | 645 | 0 | 268 |  |
| 67 | fc_blackspring | narrate | c69/text | 1 |  | claude-haiku-5-5 | 5952 | end | 626 | 839 | 645 | 0 | 387 |  |
| 68 | fc_blackspring | narrate | c70/text | 1 |  | claude-haiku-5-5 | 5661 | end | 523 | 798 | 645 | 0 | 301 |  |
| 69 | fc_blackspring | narrate | c71/text | 1 |  | claude-haiku-5-5 | 6177 | end | 465 | 893 | 645 | 0 | 215 |  |
| 70 | fc_blackspring | narrate | c72/text | 1 |  | claude-haiku-5-5 | 5205 | end | 477 | 754 | 645 | 0 | 258 |  |
| 71 | fc_blackspring | narrate | c73/text | 1 |  | claude-haiku-5-5 | 3077 | end | 457 | 470 | 645 | 0 | 142 |  |
| 72 | fc_blackspring | narrate | c74/text | 1 |  | claude-haiku-5-5 | 5513 | end | 523 | 776 | 645 | 0 | 228 |  |
| 73 | fc_blackspring | narrate | c75/text | 1 |  | claude-haiku-5-5 | 4860 | end | 465 | 733 | 645 | 0 | 217 |  |
| 74 | fc_blackspring | narrate | / | 1 |  | claude-haiku-5-5 | 3878 | end | 380 | 566 | 645 | 0 | 292 |  |
| 75 | fc_blackspring | narrate | c76/text | 1 |  | claude-haiku-5-5 | 4390 | end | 532 | 594 | 645 | 0 | 210 |  |
| 76 | fc_blackspring | narrate | c77/text | 1 |  | claude-haiku-5-5 | 7126 | end | 477 | 1024 | 645 | 0 | 421 |  |
| 77 | fc_blackspring | narrate | c78/text | 1 |  | claude-haiku-5-5 | 3838 | end | 457 | 648 | 645 | 0 | 138 |  |
| 78 | fc_blackspring | narrate | c79/text | 1 |  | claude-haiku-5-5 | 6686 | end | 523 | 941 | 645 | 0 | 317 |  |
| 79 | fc_blackspring | narrate | c80/text | 1 |  | claude-haiku-5-5 | 5396 | end | 465 | 841 | 645 | 0 | 253 |  |
| 80 | fc_blackspring | narrate | c81/text | 1 |  | claude-haiku-5-5 | 6647 | end | 477 | 969 | 645 | 0 | 316 |  |
| 81 | fc_blackspring | narrate | c82/text | 1 |  | claude-haiku-5-5 | 5160 | end | 457 | 757 | 645 | 0 | 237 |  |
| 82 | fc_blackspring | narrate | c83/text | 1 |  | claude-haiku-5-5 | 5635 | end | 523 | 724 | 645 | 0 | 304 |  |
| 83 | fc_blackspring | narrate | c84/text | 1 |  | claude-haiku-5-5 | 5233 | end | 465 | 788 | 645 | 0 | 306 |  |
| 84 | fc_blackspring | narrate | c85/text | 1 |  | claude-haiku-5-5 | 6287 | end | 477 | 903 | 645 | 0 | 332 |  |
| 85 | fc_blackspring | narrate | c86/text | 1 |  | claude-haiku-5-5 | 4096 | end | 457 | 629 | 645 | 0 | 183 |  |
| 86 | fc_tokko | narrate | c1/text | 1 |  | claude-haiku-5-5 | 6909 | end | 663 | 1246 | 645 | 0 | 342 |  |
| 87 | fc_tokko | narrate | c2/text | 1 |  | claude-haiku-5-5 | 5775 | end | 622 | 847 | 645 | 0 | 263 |  |
| 88 | fc_tokko | narrate | c3/text | 1 |  | claude-haiku-5-5 | 8248 | end | 805 | 1253 | 645 | 0 | 397 |  |
| 89 | fc_tokko | narrate | c4/text | 1 |  | claude-haiku-5-5 | 7482 | end | 690 | 1174 | 645 | 0 | 469 |  |
| 90 | fc_tokko | narrate | / | 1 |  | claude-haiku-5-5 | 9917 | end | 1266 | 1734 | 645 | 0 | 237 |  |
| 91 | fc_tokko | narrate | / | 1 |  | claude-haiku-5-5 | 12265 | end | 1248 | 2187 | 645 | 0 | 244 |  |
| 92 | fc_tokko | narrate | c5/text | 1 |  | claude-haiku-5-5 | 11214 | end | 3100 | 1964 | 645 | 0 | 600 |  |
| 93 | fc_tokko | narrate | / | 1 |  | claude-haiku-5-5 | 9121 | end | 454 | 1722 | 645 | 0 | 417 |  |
| 94 | fc_tokko | narrate | c6/text | 1 |  | claude-haiku-5-5 | 6308 | end | 675 | 997 | 645 | 0 | 368 |  |
| 95 | fc_tokko | narrate | c7/text | 1 |  | claude-haiku-5-5 | 6926 | end | 722 | 1209 | 645 | 0 | 242 |  |
| 96 | fc_tokko | narrate | c8/text | 1 | 是 | claude-haiku-5-5 | 10800 | end | 903 | 1746 | 645 | 0 | 440 |  |
| 97 | fc_tokko | sex_record | c9/sex | 1 | 是 | claude-haiku-5-5 | 3153 | end | 784 | 456 | 737 | 0 | 101 |  |
| 98 | fc_tokko | sink | c9/sink | 1 | 是 | claude-haiku-5-5 | 3155 | end | 715 | 435 | 611 | 0 | 102 |  |
| 99 | fc_tokko | tendency | c9/tend | 1 | 是 | claude-haiku-5-5 | 1030 | end | 548 | 10 | 527 | 0 | 11 |  |
| 100 | fc_tokko | relate | c9/relate | 1 | 是 | claude-haiku-5-5 | 2467 | end | 448 | 144 | 634 | 0 | 40 |  |
| 101 | fc_tokko | narrate | c9/text | 1 | 是 | claude-haiku-5-5 | 12261 | end | 1429 | 2145 | 645 | 0 | 575 |  |
| 102 | fc_tokko | narrate | c10/text | 1 |  | claude-haiku-5-5 | 11937 | end | 650 | 1899 | 645 | 0 | 446 |  |
| 103 | fc_tokko | narrate | c11/text | 1 |  | claude-haiku-5-5 | 6569 | end | 690 | 993 | 645 | 0 | 297 |  |
| 104 | fc_tokko | narrate | c12/text | 1 |  | claude-haiku-5-5 | 8621 | end | 1228 | 1532 | 645 | 0 | 333 |  |
| 105 | fc_tokko | narrate | / | 1 |  | claude-haiku-5-5 | 9159 | end | 366 | 1588 | 645 | 0 | 440 |  |
| 106 | fc_tokko | narrate | c13/text | 1 |  | claude-haiku-5-5 | 6439 | end | 727 | 944 | 645 | 0 | 248 |  |
| 107 | fc_tokko | narrate | c14/text | 1 |  | claude-haiku-5-5 | 5753 | end | 722 | 849 | 645 | 0 | 210 |  |
| 108 | fc_tokko | narrate | c15/text | 1 | 是 | claude-haiku-5-5 | 9683 | end | 903 | 1403 | 645 | 0 | 578 |  |
| 109 | fc_tokko | sex_record | c16/sex | 1 | 是 | claude-haiku-5-5 | 4956 | end | 780 | 650 | 737 | 0 | 84 |  |
| 110 | fc_tokko | sink | c16/sink | 1 | 是 | claude-haiku-5-5 | 3002 | end | 737 | 363 | 611 | 0 | 105 |  |
| 111 | fc_tokko | tendency | c16/tend | 1 | 是 | claude-haiku-5-5 | 994 | end | 568 | 10 | 527 | 0 | 11 |  |
| 112 | fc_tokko | relate | c16/relate | 1 | 是 | claude-haiku-5-5 | 2605 | end | 454 | 182 | 634 | 0 | 40 |  |
| 113 | fc_tokko | sex_record | c16/sex | 2 | 是 | claude-haiku-5-5 | 4969 | end | 825 | 739 | 737 | 0 | 107 |  |
| 114 | fc_tokko | narrate | c16/text | 1 | 是 | claude-haiku-5-5 | 7464 | end | 1477 | 1201 | 645 | 0 | 496 |  |
| 115 | fc_tokko | narrate | c17/text | 1 |  | claude-haiku-5-5 | 7585 | end | 650 | 1369 | 645 | 0 | 318 |  |
| 116 | fc_tokko | narrate | c18/text | 1 |  | claude-haiku-5-5 | 6930 | end | 690 | 1083 | 645 | 0 | 411 |  |
| 117 | fc_tokko | narrate | c19/text | 1 |  | claude-haiku-5-5 | 7411 | end | 1160 | 999 | 645 | 0 | 449 |  |
| 118 | fc_tokko | narrate | / | 1 |  | claude-haiku-5-5 | 9350 | end | 454 | 1626 | 645 | 0 | 378 |  |
| 119 | fc_tokko | narrate | c20/text | 1 |  | claude-haiku-5-5 | 6649 | end | 779 | 984 | 645 | 0 | 332 |  |
| 120 | fc_tokko | narrate | c21/text | 1 |  | claude-haiku-5-5 | 6488 | end | 757 | 972 | 645 | 0 | 379 |  |
| 121 | fc_tokko | narrate | c22/text | 1 | 是 | claude-haiku-5-5 | 11725 | end | 903 | 1981 | 645 | 0 | 447 |  |
| 122 | fc_tokko | sex_record | c23/sex | 1 | 是 | claude-haiku-5-5 | 4820 | end | 766 | 672 | 737 | 0 | 98 |  |
| 123 | fc_tokko | sink | c23/sink | 1 | 是 | claude-haiku-5-5 | 3411 | end | 726 | 380 | 611 | 0 | 123 |  |
| 124 | fc_tokko | tendency | c23/tend | 1 | 是 | claude-haiku-5-5 | 1256 | end | 558 | 10 | 527 | 0 | 11 |  |
| 125 | fc_tokko | relate | c23/relate | 1 | 是 | claude-haiku-5-5 | 2676 | end | 451 | 221 | 634 | 0 | 40 |  |
| 126 | fc_tokko | sex_record | c23/sex | 2 | 是 | claude-haiku-5-5 | 4069 | end | 803 | 609 | 737 | 0 | 98 |  |
| 127 | fc_tokko | narrate | c23/text | 1 | 是 | claude-haiku-5-5 | 8795 | end | 1311 | 1395 | 645 | 0 | 509 |  |
| 128 | fc_tokko | narrate | c24/text | 1 |  | claude-haiku-5-5 | 6793 | end | 650 | 1041 | 645 | 0 | 462 |  |
| 129 | fc_tokko | narrate | c25/text | 1 |  | claude-haiku-5-5 | 5916 | end | 690 | 831 | 645 | 0 | 328 |  |
| 130 | fc_tokko | narrate | c26/text | 1 |  | claude-haiku-5-5 | 7155 | end | 1212 | 990 | 645 | 0 | 406 |  |
| 131 | fc_tokko | narrate | / | 1 |  | claude-haiku-5-5 | 5727 | end | 454 | 868 | 645 | 0 | 363 |  |
| 132 | fc_tokko | narrate | c27/text | 1 |  | claude-haiku-5-5 | 7475 | end | 721 | 1059 | 645 | 0 | 388 |  |
| 133 | fc_tokko | narrate | c28/text | 1 |  | claude-haiku-5-5 | 8599 | end | 819 | 1239 | 645 | 0 | 471 |  |
| 134 | fc_tokko | narrate | c29/text | 1 | 是 | claude-haiku-5-5 | 8340 | end | 903 | 1310 | 645 | 0 | 443 |  |
| 135 | fc_tokko | sex_record | c30/sex | 1 | 是 | claude-haiku-5-5 | 4470 | end | 758 | 714 | 737 | 0 | 94 |  |
| 136 | fc_tokko | sink | c30/sink | 1 | 是 | claude-haiku-5-5 | 3894 | end | 715 | 541 | 611 | 0 | 119 |  |
| 137 | fc_tokko | tendency | c30/tend | 1 | 是 | claude-haiku-5-5 | 868 | end | 548 | 10 | 527 | 0 | 11 |  |
| 138 | fc_tokko | relate | c30/relate | 1 | 是 | claude-haiku-5-5 | 2993 | end | 448 | 263 | 634 | 0 | 100 |  |
| 139 | fc_tokko | sex_record | c30/sex | 2 | 是 | claude-haiku-5-5 | 5425 | end | 803 | 726 | 737 | 0 | 100 |  |
| 140 | fc_tokko | narrate | c30/text | 1 | 是 | claude-haiku-5-5 | 8089 | end | 1297 | 1278 | 645 | 0 | 534 |  |
| 141 | fc_tokko | narrate | c31/text | 1 |  | claude-haiku-5-5 | 5893 | end | 650 | 981 | 645 | 0 | 243 |  |
| 142 | fc_tokko | narrate | c32/text | 1 |  | claude-haiku-5-5 | 6935 | end | 690 | 1091 | 645 | 0 | 419 |  |
| 143 | fc_tokko | narrate | c33/text | 1 |  | claude-haiku-5-5 | 7885 | end | 1144 | 1062 | 645 | 0 | 440 |  |
| 144 | fc_tokko | narrate | / | 1 |  | claude-haiku-5-5 | 10124 | end | 454 | 1712 | 645 | 0 | 462 |  |
| 145 | fc_tokko | narrate | c34/text | 1 |  | claude-haiku-5-5 | 9328 | end | 779 | 1558 | 645 | 0 | 375 |  |
| 146 | fc_tokko | narrate | c35/text | 1 |  | claude-haiku-5-5 | 7019 | end | 765 | 1061 | 645 | 0 | 288 |  |
| 147 | fc_tokko | scene_gate | c36/gate | 1 | 是 | claude-haiku-5-5 | 1387 | end | 774 | 106 | 979 | 0 | 138 |  |
| 148 | fc_tokko | narrate | c36/text | 1 | 是 | claude-haiku-5-5 | 7556 | end | 866 | 1086 | 645 | 0 | 338 |  |
| 149 | fc_tokko | sex_record | c37/sex | 1 | 是 | claude-haiku-5-5 | 1370 | end | 728 | 76 | 737 | 0 | 90 |  |
| 150 | fc_tokko | sink | c37/sink | 1 | 是 | claude-haiku-5-5 | 5362 | end | 733 | 323 | 611 | 0 | 132 |  |
| 151 | fc_tokko | tendency | c37/tend | 1 | 是 | claude-haiku-5-5 | 1016 | end | 566 | 10 | 527 | 0 | 11 |  |
| 152 | fc_tokko | relate | c37/relate | 1 | 是 | claude-haiku-5-5 | 3052 | end | 448 | 260 | 634 | 0 | 41 |  |
| 153 | fc_tokko | sex_record | c37/sex | 2 | 是 | claude-haiku-5-5 | 3823 | end | 765 | 404 | 737 | 0 | 105 |  |
| 154 | fc_tokko | narrate | c37/text | 1 | 是 | claude-haiku-5-5 | 11365 | end | 1441 | 1887 | 645 | 0 | 424 |  |
| 155 | fc_tokko | narrate | c38/text | 1 |  | claude-haiku-5-5 | 6728 | end | 650 | 1061 | 645 | 0 | 418 |  |
| 156 | fc_tokko | narrate | c39/text | 1 |  | claude-haiku-5-5 | 8000 | end | 690 | 1505 | 645 | 0 | 317 |  |
| 157 | fc_tokko | narrate | c40/text | 1 |  | claude-haiku-5-5 | 8032 | end | 1110 | 1315 | 645 | 0 | 254 |  |
| 158 | fc_tokko | narrate | / | 1 |  | claude-haiku-5-5 | 7797 | end | 454 | 1379 | 645 | 0 | 317 |  |
| 159 | fc_tokko | narrate | c41/text | 1 |  | claude-haiku-5-5 | 6419 | end | 773 | 1012 | 645 | 0 | 245 |  |
| 160 | fc_tokko | narrate | c42/text | 1 |  | claude-haiku-5-5 | 8239 | end | 765 | 1458 | 645 | 0 | 346 |  |
| 161 | fc_tokko | scene_gate | c43/gate | 1 | 是 | claude-haiku-5-5 | 1376 | end | 773 | 102 | 979 | 0 | 141 |  |
| 162 | fc_tokko | narrate | c43/text | 1 | 是 | claude-haiku-5-5 | 7754 | end | 864 | 1207 | 645 | 0 | 328 |  |
| 163 | fc_tokko | sex_record | c44/sex | 1 | 是 | claude-haiku-5-5 | 3865 | end | 740 | 507 | 737 | 0 | 97 |  |
| 164 | fc_tokko | sink | c44/sink | 1 | 是 | claude-haiku-5-5 | 3016 | end | 744 | 419 | 611 | 0 | 122 |  |
| 165 | fc_tokko | tendency | c44/tend | 1 | 是 | claude-haiku-5-5 | 1148 | end | 576 | 10 | 527 | 0 | 11 |  |
| 166 | fc_tokko | relate | c44/relate | 1 | 是 | claude-haiku-5-5 | 3168 | end | 449 | 213 | 634 | 0 | 40 |  |
| 167 | fc_tokko | sex_record | c44/sex | 2 | 是 | claude-haiku-5-5 | 3516 | end | 777 | 425 | 737 | 0 | 99 |  |
| 168 | fc_tokko | narrate | c44/text | 1 | 是 | claude-haiku-5-5 | 13505 | end | 1445 | 2395 | 645 | 0 | 607 |  |
| 169 | fc_tokko | narrate | c45/text | 1 |  | claude-haiku-5-5 | 8451 | end | 650 | 1568 | 645 | 0 | 449 |  |
| 170 | fc_tokko | narrate | c46/text | 1 |  | claude-haiku-5-5 | 8619 | end | 690 | 1343 | 645 | 0 | 596 |  |
| 171 | fc_tokko | narrate | c47/text | 1 |  | claude-haiku-5-5 | 4435 | end | 880 | 599 | 645 | 0 | 183 |  |
| 172 | fc_tokko | narrate | / | 1 |  | claude-haiku-5-5 | 7112 | end | 454 | 1104 | 645 | 0 | 293 |  |
| 173 | fc_tokko | narrate | c48/text | 1 |  | claude-haiku-5-5 | 7391 | end | 761 | 1011 | 645 | 0 | 338 |  |
| 174 | fc_tokko | narrate | c49/text | 1 |  | claude-haiku-5-5 | 6067 | end | 722 | 911 | 645 | 0 | 298 |  |
| 175 | fc_tokko | narrate | c50/text | 1 | 是 | claude-haiku-5-5 | 10591 | end | 903 | 1651 | 645 | 0 | 539 |  |
| 176 | fc_tokko | sex_record | c51/sex | 1 | 是 | claude-haiku-5-5 | 4850 | end | 778 | 709 | 737 | 0 | 91 |  |
| 177 | fc_tokko | sink | c51/sink | 1 | 是 | claude-haiku-5-5 | 4363 | end | 726 | 562 | 611 | 0 | 89 |  |
| 178 | fc_tokko | tendency | c51/tend | 1 | 是 | claude-haiku-5-5 | 1007 | end | 558 | 10 | 527 | 0 | 11 |  |
| 179 | fc_tokko | relate | c51/relate | 1 | 是 | claude-haiku-5-5 | 3747 | end | 451 | 188 | 634 | 0 | 41 |  |
| 180 | fc_tokko | sex_record | c51/sex | 2 | 是 | claude-haiku-5-5 | 4943 | end | 823 | 662 | 737 | 0 | 94 |  |
| 181 | fc_tokko | narrate | c51/text | 1 | 是 | claude-haiku-5-5 | 15084 | end | 1311 | 2613 | 645 | 0 | 574 |  |
| 182 | fc_tokko | narrate | c52/text | 1 |  | claude-haiku-5-5 | 10400 | end | 650 | 1893 | 645 | 0 | 534 |  |
| 183 | fc_tokko | narrate | c53/text | 1 |  | claude-haiku-5-5 | 6249 | end | 690 | 872 | 645 | 0 | 269 |  |
| 184 | fc_tokko | narrate | c54/text | 1 |  | claude-haiku-5-5 | 4406 | end | 880 | 676 | 645 | 0 | 210 |  |
| 185 | fc_tokko | narrate | / | 1 |  | claude-haiku-5-5 | 7209 | end | 454 | 1106 | 645 | 0 | 409 |  |
| 186 | fc_tokko | narrate | c55/text | 1 |  | claude-haiku-5-5 | 6180 | end | 675 | 882 | 645 | 0 | 333 |  |
| 187 | fc_tokko | narrate | c56/text | 1 |  | claude-haiku-5-5 | 6870 | end | 722 | 1063 | 645 | 0 | 264 |  |
| 188 | fc_tokko | scene_gate | c57/gate | 1 | 是 | claude-haiku-5-5 | 1172 | end | 765 | 96 | 979 | 0 | 130 |  |
| 189 | fc_tokko | narrate | c57/text | 1 | 是 | claude-haiku-5-5 | 8028 | end | 864 | 1178 | 645 | 0 | 309 |  |
| 190 | fc_tokko | sex_record | c58/sex | 1 | 是 | claude-haiku-5-5 | 3328 | end | 740 | 421 | 737 | 0 | 99 |  |
| 191 | fc_tokko | sink | c58/sink | 1 | 是 | claude-haiku-5-5 | 2741 | end | 744 | 374 | 611 | 0 | 139 |  |
| 192 | fc_tokko | tendency | c58/tend | 1 | 是 | claude-haiku-5-5 | 608 | end | 576 | 10 | 527 | 0 | 11 |  |
| 193 | fc_tokko | relate | c58/relate | 1 | 是 | claude-haiku-5-5 | 2350 | end | 451 | 163 | 634 | 0 | 41 |  |
| 194 | fc_tokko | sex_record | c58/sex | 2 | 是 | claude-haiku-5-5 | 3488 | end | 777 | 447 | 737 | 0 | 96 |  |
| 195 | fc_tokko | narrate | c58/text | 1 | 是 | claude-haiku-5-5 | 13564 | end | 1431 | 2320 | 645 | 0 | 603 |  |
| 196 | fc_tokko | narrate | c59/text | 1 |  | claude-haiku-5-5 | 10060 | end | 650 | 1900 | 645 | 0 | 507 |  |
| 197 | fc_tokko | narrate | c60/text | 1 |  | claude-haiku-5-5 | 5583 | end | 690 | 816 | 645 | 0 | 264 |  |
| 198 | fc_tokko | narrate | c61/text | 1 |  | claude-haiku-5-5 | 5667 | end | 880 | 817 | 645 | 0 | 250 |  |
| 199 | fc_tokko | narrate | / | 1 |  | claude-haiku-5-5 | 6013 | end | 454 | 905 | 645 | 0 | 341 |  |
| 200 | fc_tokko | narrate | c62/text | 1 |  | claude-haiku-5-5 | 8102 | end | 675 | 1445 | 645 | 0 | 291 |  |
| 201 | fc_tokko | narrate | c63/text | 1 |  | claude-haiku-5-5 | 6173 | end | 722 | 968 | 645 | 0 | 134 |  |
| 202 | fc_tokko | narrate | c64/text | 1 | 是 | claude-haiku-5-5 | 11393 | end | 903 | 2007 | 645 | 0 | 544 |  |
| 203 | fc_tokko | sex_record | c65/sex | 1 | 是 | claude-haiku-5-5 | 4355 | end | 774 | 619 | 737 | 0 | 91 |  |
| 204 | fc_tokko | sink | c65/sink | 1 | 是 | claude-haiku-5-5 | 3261 | end | 726 | 492 | 611 | 0 | 111 |  |
| 205 | fc_tokko | tendency | c65/tend | 1 | 是 | claude-haiku-5-5 | 1747 | end | 558 | 10 | 527 | 0 | 11 |  |
| 206 | fc_tokko | relate | c65/relate | 1 | 是 | claude-haiku-5-5 | 3451 | end | 451 | 278 | 634 | 0 | 41 |  |
| 207 | fc_tokko | sex_record | c65/sex | 2 | 是 | claude-haiku-5-5 | 3091 | end | 819 | 436 | 737 | 0 | 95 |  |
| 208 | fc_tokko | narrate | c65/text | 1 | 是 | claude-haiku-5-5 | 10774 | end | 1311 | 1656 | 645 | 0 | 566 |  |
| 209 | fc_tokko | narrate | c66/text | 1 |  | claude-haiku-5-5 | 6347 | end | 650 | 968 | 645 | 0 | 400 |  |
| 210 | fc_festival | narrate | c67/text | 1 |  | claude-haiku-5-5 | 5359 | end | 642 | 848 | 645 | 0 | 285 |  |
| 211 | fc_festival | narrate | c68/text | 1 |  | claude-haiku-5-5 | 7344 | end | 758 | 1023 | 645 | 0 | 369 |  |
| 212 | fc_festival | narrate | c69/text | 1 |  | claude-haiku-5-5 | 6643 | end | 744 | 923 | 645 | 0 | 325 |  |
| 213 | fc_festival | narrate | c70/text | 1 |  | claude-haiku-5-5 | 6106 | end | 746 | 941 | 645 | 0 | 341 |  |
| 214 | fc_festival | narrate | c71/text | 1 |  | claude-haiku-5-5 | 5076 | end | 733 | 711 | 645 | 0 | 309 |  |
| 215 | fc_festival | narrate | c72/text | 1 |  | claude-haiku-5-5 | 7896 | end | 730 | 1207 | 645 | 0 | 353 |  |
| 216 | fc_festival | narrate | c73/text | 1 |  | claude-haiku-5-5 | 5355 | end | 632 | 779 | 645 | 0 | 228 |  |
| 217 | fc_festival | narrate | / | 1 |  | claude-haiku-5-5 | 3816 | end | 474 | 465 | 645 | 0 | 350 |  |
| 218 | fc_festival | narrate | c74/text | 1 |  | claude-haiku-5-5 | 6210 | end | 670 | 906 | 645 | 0 | 265 |  |
| 219 | fc_festival | narrate | c75/text | 1 |  | claude-haiku-5-5 | 9960 | end | 686 | 1777 | 645 | 0 | 430 |  |
| 220 | fc_festival | narrate | c76/text | 1 |  | claude-haiku-5-5 | 7184 | end | 623 | 1100 | 645 | 0 | 385 |  |
| 221 | fc_festival | narrate | c77/text | 1 |  | claude-haiku-5-5 | 6468 | end | 561 | 936 | 645 | 0 | 301 |  |
| 222 | fc_festival | narrate | c78/text | 1 |  | claude-haiku-5-5 | 8270 | end | 615 | 1476 | 645 | 0 | 346 |  |
| 223 | fc_festival | narrate | c79/text | 1 |  | claude-haiku-5-5 | 5992 | end | 571 | 876 | 645 | 0 | 259 |  |
| 224 | fc_festival | narrate | / | 1 |  | claude-haiku-5-5 | 11980 | end | 1008 | 1219 | 645 | 0 | 238 |  |
| 225 | fc_festival | narrate | / | 1 |  | claude-haiku-5-5 | 13272 | end | 732 | 1753 | 645 | 0 | 168 |  |
| 226 | fc_festival | narrate | / | 1 |  | claude-haiku-5-5 | 13400 | end | 1032 | 1730 | 645 | 0 | 237 |  |
| 227 | fc_festival | narrate | / | 1 |  | claude-haiku-5-5 | 7723 | end | 786 | 1283 | 645 | 0 | 234 |  |
| 228 | fc_festival | narrate | / | 1 |  | claude-haiku-5-5 | 7354 | end | 786 | 1230 | 645 | 0 | 211 |  |
| 229 | fc_festival | narrate | / | 1 |  | claude-haiku-5-5 | 7615 | end | 716 | 1366 | 645 | 0 | 192 |  |
| 230 | fc_festival | narrate | c80/text | 1 |  | claude-haiku-5-5 | 7873 | end | 2856 | 1045 | 645 | 0 | 435 |  |
| 231 | fc_festival | narrate | / | 1 |  | claude-haiku-5-5 | 6885 | end | 474 | 1242 | 645 | 0 | 336 |  |
| 232 | fc_guard | narrate | c81/text | 1 |  | claude-haiku-5-5 | 8803 | end | 653 | 1550 | 645 | 0 | 354 |  |
| 233 | fc_guard | narrate | c82/text | 1 |  | claude-haiku-5-5 | 8519 | end | 559 | 1363 | 645 | 0 | 287 |  |
| 234 | fc_guard | narrate | c83/text | 1 |  | claude-haiku-5-5 | 6421 | end | 535 | 1069 | 645 | 0 | 229 |  |
| 235 | fc_guard | narrate | c84/text | 1 |  | claude-haiku-5-5 | 5469 | end | 523 | 845 | 645 | 0 | 256 |  |
| 236 | fc_guard | narrate | / | 1 |  | claude-haiku-5-5 | 7732 | end | 410 | 1168 | 645 | 0 | 334 |  |
| 237 | fc_guard | narrate | c85/text | 1 |  | claude-haiku-5-5 | 9377 | end | 685 | 1574 | 645 | 0 | 373 |  |
| 238 | fc_guard | narrate | c86/text | 1 |  | claude-haiku-5-5 | 5960 | end | 644 | 878 | 645 | 0 | 257 |  |
| 239 | fc_guard | narrate | c87/text | 1 |  | claude-haiku-5-5 | 8275 | end | 676 | 1399 | 645 | 0 | 362 |  |
| 240 | fc_guard | narrate | c88/text | 1 |  | claude-haiku-5-5 | 6120 | end | 676 | 946 | 645 | 0 | 346 |  |
| 241 | fc_guard | narrate | c89/text | 1 |  | claude-haiku-5-5 | 5419 | end | 643 | 745 | 645 | 0 | 231 |  |
| 242 | fc_guard | narrate | c91/text | 1 |  | claude-haiku-5-5 | 6951 | end | 688 | 989 | 645 | 0 | 406 |  |
| 243 | fc_guard | narrate | c92/text | 1 |  | claude-haiku-5-5 | 9110 | end | 724 | 1244 | 645 | 0 | 530 |  |
| 244 | bq_fengfeng | narrate | c1/text | 1 |  | claude-haiku-5-5 | 7337 | end | 741 | 1107 | 645 | 0 | 383 |  |
| 245 | bq_fengfeng | narrate | c2/text | 1 |  | claude-haiku-5-5 | 5333 | end | 644 | 805 | 645 | 0 | 224 |  |
| 246 | bq_fengfeng | narrate | c3/text | 1 |  | claude-haiku-5-5 | 8376 | end | 698 | 1466 | 645 | 0 | 282 |  |
| 247 | bq_fengfeng | narrate | c4/text | 1 |  | claude-haiku-5-5 | 4681 | end | 695 | 762 | 645 | 0 | 134 |  |
| 248 | bq_fengfeng | narrate | c5/text | 1 |  | claude-haiku-5-5 | 8432 | end | 655 | 1492 | 645 | 0 | 352 |  |
| 249 | bq_fengfeng | scene_gate | c6/gate | 1 | 是 | claude-haiku-5-5 | 1399 | end | 764 | 113 | 979 | 0 | 160 |  |
| 250 | bq_fengfeng | narrate | c6/text | 1 | 是 | claude-haiku-5-5 | 11640 | end | 816 | 1918 | 645 | 0 | 448 |  |
| 251 | bq_fengfeng | reward | c7/reward | 1 | 是 | claude-haiku-5-5 | 1991 | end | 3613 | 132 | 0 | 0 | 15 |  |
| 252 | bq_fengfeng | sex_record | c7/sex | 1 | 是 | claude-haiku-5-5 | 2759 | end | 750 | 357 | 737 | 0 | 99 |  |
| 253 | bq_fengfeng | sink | c7/sink | 1 | 是 | claude-haiku-5-5 | 3390 | end | 722 | 482 | 601 | 0 | 94 |  |
| 254 | bq_fengfeng | tendency | c7/tend | 1 | 是 | claude-haiku-5-5 | 1094 | end | 558 | 10 | 527 | 0 | 11 |  |
| 255 | bq_fengfeng | relate | c7/relate | 1 | 是 | claude-haiku-5-5 | 3855 | end | 518 | 316 | 634 | 0 | 44 |  |
| 256 | bq_fengfeng | sex_record | c7/sex | 2 | 是 | claude-haiku-5-5 | 3321 | end | 788 | 364 | 737 | 0 | 109 |  |
| 257 | bq_fengfeng | narrate | c7/text | 1 | 是 | claude-haiku-5-5 | 8628 | end | 1392 | 1377 | 645 | 0 | 632 |  |
| 258 | bq_fengfeng | narrate | c8/text | 1 |  | claude-haiku-5-5 | 10446 | end | 661 | 1785 | 645 | 0 | 367 |  |
| 259 | bq_fengfeng | scene_gate | c9/gate | 1 | 是 | claude-haiku-5-5 | 1033 | end | 814 | 105 | 979 | 0 | 136 |  |
| 260 | bq_fengfeng | narrate | c9/text | 1 | 是 | claude-haiku-5-5 | 10471 | end | 1072 | 1459 | 645 | 0 | 465 |  |
| 261 | bq_fengfeng | sex_record | c10/sex | 1 | 是 | claude-haiku-5-5 | 3811 | end | 702 | 590 | 737 | 0 | 95 |  |
| 262 | bq_fengfeng | sink | c10/sink | 1 | 是 | claude-haiku-5-5 | 4735 | end | 698 | 511 | 601 | 0 | 139 |  |
| 263 | bq_fengfeng | tendency | c10/tend | 1 | 是 | claude-haiku-5-5 | 1021 | end | 534 | 10 | 527 | 0 | 11 |  |
| 264 | bq_fengfeng | relate | c10/relate | 1 | 是 | claude-haiku-5-5 | 2446 | end | 461 | 137 | 634 | 0 | 45 |  |
| 265 | bq_fengfeng | sex_record | c10/sex | 2 | 是 | claude-haiku-5-5 | 2967 | end | 740 | 319 | 737 | 0 | 104 |  |
| 266 | bq_fengfeng | narrate | c10/text | 1 | 是 | claude-haiku-5-5 | 11106 | end | 1298 | 2056 | 645 | 0 | 518 |  |
| 267 | bq_sanmao | narrate | c12/text | 1 |  | claude-haiku-5-5 | 6026 | end | 636 | 977 | 645 | 0 | 329 |  |
| 268 | bq_sanmao | narrate | c13/text | 1 |  | claude-haiku-5-5 | 5560 | end | 645 | 756 | 645 | 0 | 196 |  |
| 269 | bq_sanmao | narrate | c14/text | 1 |  | claude-haiku-5-5 | 8555 | end | 744 | 1306 | 645 | 0 | 385 |  |
| 270 | bq_sanmao | scene_gate | c15/gate | 1 | 是 | claude-haiku-5-5 | 1084 | end | 755 | 94 | 979 | 0 | 128 |  |
| 271 | bq_sanmao | narrate | c15/text | 1 | 是 | claude-haiku-5-5 | 11241 | end | 810 | 2059 | 645 | 0 | 465 |  |
| 272 | bq_sanmao | sex_record | c16/sex | 1 | 是 | claude-haiku-5-5 | 3347 | end | 690 | 411 | 737 | 0 | 97 |  |
| 273 | bq_sanmao | sink | c16/sink | 1 | 是 | claude-haiku-5-5 | 3079 | end | 690 | 456 | 601 | 0 | 145 |  |
| 274 | bq_sanmao | tendency | c16/tend | 1 | 是 | claude-haiku-5-5 | 1125 | end | 528 | 10 | 527 | 0 | 11 |  |
| 275 | bq_sanmao | relate | c16/relate | 1 | 是 | claude-haiku-5-5 | 1921 | end | 447 | 168 | 634 | 0 | 42 |  |
| 276 | bq_sanmao | sex_record | c16/sex | 2 | 是 | claude-haiku-5-5 | 3096 | end | 727 | 382 | 737 | 0 | 101 |  |
| 277 | bq_sanmao | narrate | c16/text | 1 | 是 | claude-haiku-5-5 | 10892 | end | 1172 | 2041 | 645 | 0 | 501 |  |
| 278 | bq_sanmao | narrate | c17/text | 1 |  | claude-haiku-5-5 | 6882 | end | 814 | 1130 | 645 | 0 | 351 |  |
| 279 | bq_sanmao | scene_gate | c18/gate | 1 | 是 | claude-haiku-5-5 | 1228 | end | 807 | 99 | 979 | 0 | 129 |  |
| 280 | bq_sanmao | narrate | c18/text | 1 | 是 | claude-haiku-5-5 | 10632 | end | 1172 | 1552 | 645 | 0 | 403 |  |
| 281 | bq_sanmao | sex_record | c19/sex | 1 | 是 | claude-haiku-5-5 | 1358 | end | 708 | 86 | 737 | 0 | 105 |  |
| 282 | bq_sanmao | sink | c19/sink | 1 | 是 | claude-haiku-5-5 | 3022 | end | 706 | 345 | 601 | 0 | 112 |  |
| 283 | bq_sanmao | tendency | c19/tend | 1 | 是 | claude-haiku-5-5 | 657 | end | 544 | 10 | 527 | 0 | 11 |  |
| 284 | bq_sanmao | relate | c19/relate | 1 | 是 | claude-haiku-5-5 | 735 | end | 447 | 75 | 634 | 0 | 97 |  |
| 285 | bq_sanmao | narrate | c19/text | 1 | 是 | claude-haiku-5-5 | 12210 | end | 1396 | 2175 | 645 | 0 | 499 |  |
| 286 | bq_shentang | narrate | c20/text | 1 |  | claude-haiku-5-5 | 5483 | end | 607 | 805 | 645 | 0 | 317 |  |
| 287 | bq_shentang | narrate | c21/text | 1 |  | claude-haiku-5-5 | 8354 | end | 828 | 1288 | 645 | 0 | 328 |  |
| 288 | bq_shentang | narrate | / | 1 |  | claude-haiku-5-5 | 4842 | end | 442 | 714 | 645 | 0 | 313 |  |
| 289 | bq_shentang | narrate | c22/text | 1 |  | claude-haiku-5-5 | 7432 | end | 631 | 1317 | 645 | 0 | 328 |  |
| 290 | bq_shentang | narrate | c24/text | 1 |  | claude-haiku-5-5 | 5140 | end | 607 | 715 | 645 | 0 | 226 |  |
| 291 | bq_shentang | narrate | / | 1 |  | claude-haiku-5-5 | 4134 | end | 382 | 579 | 645 | 0 | 321 |  |
| 292 | bq_shentang | narrate | c25/text | 1 |  | claude-haiku-5-5 | 6140 | end | 773 | 940 | 645 | 0 | 305 |  |
| 293 | bq_shentang | scene_gate | c26/gate | 1 | 是 | claude-haiku-5-5 | 961 | end | 757 | 98 | 979 | 0 | 136 |  |
| 294 | bq_shentang | narrate | c26/text | 1 | 是 | claude-haiku-5-5 | 9264 | end | 859 | 1391 | 645 | 0 | 371 |  |
| 295 | bq_shentang | sex_record | c27/sex | 1 | 是 | claude-haiku-5-5 | 3164 | end | 740 | 467 | 737 | 0 | 96 |  |
| 296 | bq_shentang | sink | c27/sink | 1 | 是 | claude-haiku-5-5 | 4275 | end | 712 | 621 | 601 | 0 | 105 |  |
| 297 | bq_shentang | tendency | c27/tend | 1 | 是 | claude-haiku-5-5 | 1097 | end | 548 | 10 | 527 | 0 | 11 |  |
| 298 | bq_shentang | relate | c27/relate | 1 | 是 | claude-haiku-5-5 | 1103 | end | 461 | 29 | 634 | 0 | 46 |  |
| 299 | bq_shentang | sex_record | c27/sex | 2 | 是 | claude-haiku-5-5 | 2788 | end | 778 | 293 | 737 | 0 | 100 |  |
| 300 | bq_shentang | narrate | c27/text | 1 | 是 | claude-haiku-5-5 | 12424 | end | 1373 | 2400 | 645 | 0 | 669 |  |
| 301 | bq_shentang | narrate | c28/text | 1 |  | claude-haiku-5-5 | 9428 | end | 789 | 1329 | 645 | 0 | 502 |  |
| 302 | bq_shentang | narrate | c29/text | 1 |  | claude-haiku-5-5 | 8885 | end | 814 | 1292 | 645 | 0 | 425 |  |
| 303 | bq_shentang | narrate | c30/text | 1 |  | claude-haiku-5-5 | 7019 | end | 954 | 1053 | 645 | 0 | 353 |  |
| 304 | bq_dolly | narrate | c31/text | 1 |  | claude-haiku-5-5 | 4236 | end | 527 | 623 | 645 | 0 | 241 |  |
| 305 | bq_dolly | narrate | c32/text | 1 |  | claude-haiku-5-5 | 8819 | end | 589 | 1316 | 645 | 0 | 324 |  |
| 306 | bq_dolly | narrate | c33/text | 1 |  | claude-haiku-5-5 | 8170 | end | 760 | 1332 | 645 | 0 | 390 |  |
| 307 | os_touka | narrate | c35/text | 1 |  | claude-haiku-5-5 | 5573 | end | 558 | 820 | 645 | 0 | 307 |  |
| 308 | os_touka | scene_gate | c36/gate | 1 | 是 | claude-haiku-5-5 | 2469 | end | 750 | 230 | 979 | 0 | 138 |  |
| 309 | os_touka | narrate | c36/text | 1 | 是 | claude-haiku-5-5 | 7400 | end | 901 | 1078 | 645 | 0 | 403 |  |
| 310 | os_touka | sex_record | c37/sex | 1 | 是 | claude-haiku-5-5 | 856 | end | 714 | 81 | 737 | 0 | 96 |  |
| 311 | os_touka | sink | c37/sink | 1 | 是 | claude-haiku-5-5 | 3297 | end | 718 | 424 | 601 | 0 | 95 |  |
| 312 | os_touka | tendency | c37/tend | 1 | 是 | claude-haiku-5-5 | 667 | end | 556 | 10 | 527 | 0 | 11 |  |
| 313 | os_touka | relate | c37/relate | 1 | 是 | claude-haiku-5-5 | 2462 | end | 455 | 212 | 634 | 0 | 96 |  |
| 314 | os_touka | sex_record | c37/sex | 2 | 是 | claude-haiku-5-5 | 850 | end | 752 | 94 | 737 | 0 | 107 |  |
| 315 | os_touka | narrate | c37/text | 1 | 是 | claude-haiku-5-5 | 12256 | end | 1455 | 2078 | 645 | 0 | 545 |  |
| 316 | os_touka | narrate | / | 1 |  | claude-haiku-5-5 | 7673 | end | 432 | 1245 | 645 | 0 | 304 |  |
| 317 | os_touka | narrate | c38/text | 1 |  | claude-haiku-5-5 | 7604 | end | 613 | 1094 | 645 | 0 | 492 |  |
| 318 | os_baiwei | narrate | c39/text | 1 |  | claude-haiku-5-5 | 5134 | end | 564 | 822 | 645 | 0 | 250 |  |
| 319 | os_baiwei | narrate | c40/text | 1 |  | claude-haiku-5-5 | 7387 | end | 730 | 1139 | 645 | 0 | 404 |  |
| 320 | os_baiwei | narrate | c41/text | 1 |  | claude-haiku-5-5 | 7549 | end | 683 | 1148 | 645 | 0 | 406 |  |
| 321 | os_baiwei | narrate | c42/text | 1 |  | claude-haiku-5-5 | 7184 | end | 799 | 1143 | 645 | 0 | 410 |  |
| 322 | os_baiwei | scene_gate | c43/gate | 1 | 是 | claude-haiku-5-5 | 1194 | end | 751 | 102 | 979 | 0 | 134 |  |
| 323 | os_baiwei | narrate | c43/text | 1 | 是 | claude-haiku-5-5 | 8269 | end | 811 | 1317 | 645 | 0 | 470 |  |
| 324 | os_baiwei | sex_record | c44/sex | 1 | 是 | claude-haiku-5-5 | 1610 | end | 720 | 87 | 737 | 0 | 104 |  |
| 325 | os_baiwei | sink | c44/sink | 1 | 是 | claude-haiku-5-5 | 3509 | end | 720 | 420 | 601 | 0 | 95 |  |
| 326 | os_baiwei | tendency | c44/tend | 1 | 是 | claude-haiku-5-5 | 1095 | end | 558 | 10 | 527 | 0 | 11 |  |
| 327 | os_baiwei | relate | c44/relate | 1 | 是 | claude-haiku-5-5 | 1003 | end | 453 | 90 | 634 | 0 | 110 |  |
| 328 | os_baiwei | narrate | c44/text | 1 | 是 | claude-haiku-5-5 | 9568 | end | 1359 | 1469 | 645 | 0 | 666 |  |
| 329 | os_runa | narrate | c45/text | 1 |  | claude-haiku-5-5 | 4780 | end | 560 | 742 | 645 | 0 | 199 |  |
| 330 | os_runa | scene_gate | c46/gate | 1 | 是 | claude-haiku-5-5 | 987 | end | 742 | 97 | 979 | 0 | 127 |  |
| 331 | os_runa | narrate | c46/text | 1 | 是 | claude-haiku-5-5 | 9037 | end | 837 | 1403 | 645 | 0 | 468 |  |
| 332 | os_runa | sex_record | c47/sex | 1 | 是 | claude-haiku-5-5 | 890 | end | 714 | 83 | 737 | 0 | 103 |  |
| 333 | os_runa | sink | c47/sink | 1 | 是 | claude-haiku-5-5 | 4922 | end | 716 | 425 | 601 | 0 | 89 |  |
| 334 | os_runa | tendency | c47/tend | 1 | 是 | claude-haiku-5-5 | 1056 | end | 552 | 10 | 527 | 0 | 11 |  |
| 335 | os_runa | relate | c47/relate | 1 | 是 | claude-haiku-5-5 | 1387 | end | 461 | 73 | 634 | 0 | 93 |  |
| 336 | os_runa | sex_record | c47/sex | 2 | 是 | claude-haiku-5-5 | 2981 | end | 752 | 418 | 737 | 0 | 102 |  |
| 337 | os_runa | narrate | c47/text | 1 | 是 | claude-haiku-5-5 | 12187 | end | 1383 | 2262 | 645 | 0 | 583 |  |
| 338 | os_runa | narrate | / | 1 |  | claude-haiku-5-5 | 7020 | end | 424 | 1150 | 645 | 0 | 311 |  |
| 339 | os_runa | narrate | c48/text | 1 |  | claude-haiku-5-5 | 7174 | end | 762 | 1074 | 645 | 0 | 517 |  |
| 340 | os_jess | narrate | c50/text | 1 |  | claude-haiku-5-5 | 5190 | end | 529 | 777 | 645 | 0 | 254 |  |
| 341 | os_jess | narrate | c51/text | 1 |  | claude-haiku-5-5 | 8592 | end | 828 | 1565 | 645 | 0 | 385 |  |
| 342 | os_jess | narrate | c52/text | 1 |  | claude-haiku-5-5 | 6945 | end | 751 | 1126 | 645 | 0 | 303 |  |
| 343 | os_jess | narrate | c53/text | 1 |  | claude-haiku-5-5 | 9660 | end | 816 | 1531 | 645 | 0 | 470 |  |
| 344 | os_jess | scene_gate | c54/gate | 1 | 是 | claude-haiku-5-5 | 1161 | end | 750 | 94 | 979 | 0 | 120 |  |
| 345 | os_jess | narrate | c54/text | 1 | 是 | claude-haiku-5-5 | 9272 | end | 818 | 1647 | 645 | 0 | 392 |  |
| 346 | os_jess | sex_record | c55/sex | 1 | 是 | claude-haiku-5-5 | 3400 | end | 694 | 393 | 737 | 0 | 107 |  |
| 347 | os_jess | sink | c55/sink | 1 | 是 | claude-haiku-5-5 | 3587 | end | 699 | 491 | 601 | 0 | 118 |  |
| 348 | os_jess | tendency | c55/tend | 1 | 是 | claude-haiku-5-5 | 775 | end | 538 | 10 | 527 | 0 | 11 |  |
| 349 | os_jess | relate | c55/relate | 1 | 是 | claude-haiku-5-5 | 3277 | end | 452 | 221 | 634 | 0 | 88 |  |
| 350 | os_jess | narrate | c55/text | 1 | 是 | claude-haiku-5-5 | 11499 | end | 1322 | 1896 | 645 | 0 | 519 |  |
| 351 | ex_kate | narrate | c56/text | 1 |  | claude-haiku-5-5 | 5406 | end | 607 | 827 | 645 | 0 | 296 |  |
| 352 | ex_kate | narrate | c57/text | 1 |  | claude-haiku-5-5 | 6116 | end | 722 | 1010 | 645 | 0 | 214 |  |
