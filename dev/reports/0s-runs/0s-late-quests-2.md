# 0s 任務巡覽 片 2 帳本

自動產生（tests/real-ai；2026-12-10T02:57:12.060Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 368 | 295022 | 375196 | 240403 | 0 | 0 | 0 | 2603.6 | 0.2195 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| pth_ripper | 7 | narrate | 16936 | 0 | 0.0045 |
| pth_streamer | 7 | narrate | 15173 | 0 | 0.0036 |
| cp_penny | 18 | narrate | 38519 | 0 | 0.0098 |
| cp_shiori | 3 | narrate | 6959 | 0 | 0.0019 |
| fc_hizakura | 137 | narrate | 352393 | 0 | 0.0865 |
| fc_nightingale | 52 | narrate、sex_record、sink、tendency、relate、scene_gate | 132549 | 0 | 0.0302 |
| fc_honey | 24 | narrate | 57092 | 0 | 0.0149 |
| fc_nora | 26 | narrate | 74461 | 0 | 0.0197 |
| bq_peach7 | 1 | narrate | 2268 | 0 | 0.0006 |
| bq_min | 18 | narrate、scene_gate、sex_record、sink、tendency、relate | 37202 | 0 | 0.0070 |
| bq_norashin | 14 | narrate、scene_gate、sex_record、sink、tendency、relate | 32107 | 0 | 0.0072 |
| bq_hongxiao | 23 | narrate、scene_gate | 64584 | 0 | 0.0170 |
| os_ayame | 11 | narrate、scene_gate、sex_record、sink、tendency、relate | 22419 | 0 | 0.0044 |
| os_kate | 9 | narrate、scene_gate、sex_record、sink、tendency、relate | 17802 | 0 | 0.0032 |
| os_greta | 2 | narrate | 5337 | 0 | 0.0015 |
| os_odette | 11 | narrate、scene_gate、sex_record、sink、tendency、relate | 22730 | 0 | 0.0047 |
| os_carmen | 5 | narrate | 12090 | 0 | 0.0030 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | pth_ripper | narrate | c1/text | 1 |  | claude-haiku-5-5 | 9351 | end | 727 | 1407 | 645 | 0 | 611 |  |
| 2 | pth_ripper | narrate | c2/text | 1 |  | claude-haiku-5-5 | 5825 | end | 626 | 904 | 645 | 0 | 207 |  |
| 3 | pth_ripper | narrate | c3/text | 1 |  | claude-haiku-5-5 | 6445 | end | 605 | 941 | 645 | 0 | 392 |  |
| 4 | pth_ripper | narrate | c4/text | 1 |  | claude-haiku-5-5 | 5215 | end | 664 | 837 | 645 | 0 | 244 |  |
| 5 | pth_ripper | narrate | c6/text | 1 |  | claude-haiku-5-5 | 5829 | end | 640 | 883 | 645 | 0 | 309 |  |
| 6 | pth_ripper | narrate | c7/text | 1 |  | claude-haiku-5-5 | 7817 | end | 683 | 1345 | 645 | 0 | 345 |  |
| 7 | pth_ripper | narrate | c8/text | 1 |  | claude-haiku-5-5 | 9042 | end | 564 | 1595 | 645 | 0 | 393 |  |
| 8 | pth_streamer | narrate | c9/text | 1 |  | claude-haiku-5-5 | 4230 | end | 523 | 542 | 645 | 0 | 171 |  |
| 9 | pth_streamer | narrate | c10/text | 1 |  | claude-haiku-5-5 | 7743 | end | 653 | 1180 | 645 | 0 | 335 |  |
| 10 | pth_streamer | narrate | c11/text | 1 |  | claude-haiku-5-5 | 4646 | end | 649 | 688 | 645 | 0 | 233 |  |
| 11 | pth_streamer | narrate | c12/text | 1 |  | claude-haiku-5-5 | 5577 | end | 680 | 887 | 645 | 0 | 270 |  |
| 12 | pth_streamer | narrate | c14/text | 1 |  | claude-haiku-5-5 | 5524 | end | 630 | 895 | 645 | 0 | 308 |  |
| 13 | pth_streamer | narrate | c15/text | 1 |  | claude-haiku-5-5 | 6965 | end | 723 | 1127 | 645 | 0 | 406 |  |
| 14 | pth_streamer | narrate | c16/text | 1 |  | claude-haiku-5-5 | 5400 | end | 641 | 840 | 645 | 0 | 232 |  |
| 15 | cp_penny | narrate | c18/text | 1 |  | claude-haiku-5-5 | 4962 | end | 568 | 730 | 645 | 0 | 169 |  |
| 16 | cp_penny | narrate | c19/text | 1 |  | claude-haiku-5-5 | 6833 | end | 571 | 871 | 645 | 0 | 382 |  |
| 17 | cp_penny | narrate | c20/text | 1 |  | claude-haiku-5-5 | 5779 | end | 541 | 905 | 645 | 0 | 325 |  |
| 18 | cp_penny | narrate | / | 1 |  | claude-haiku-5-5 | 4740 | end | 380 | 847 | 645 | 0 | 242 |  |
| 19 | cp_penny | narrate | c21/text | 1 |  | claude-haiku-5-5 | 6707 | end | 602 | 912 | 645 | 0 | 388 |  |
| 20 | cp_penny | narrate | c22/text | 1 |  | claude-haiku-5-5 | 10716 | end | 590 | 1594 | 645 | 0 | 371 |  |
| 21 | cp_penny | narrate | c23/text | 1 |  | claude-haiku-5-5 | 4733 | end | 457 | 718 | 645 | 0 | 180 |  |
| 22 | cp_penny | narrate | c24/text | 1 |  | claude-haiku-5-5 | 6068 | end | 571 | 892 | 645 | 0 | 332 |  |
| 23 | cp_penny | narrate | c25/text | 1 |  | claude-haiku-5-5 | 7669 | end | 541 | 1270 | 645 | 0 | 304 |  |
| 24 | cp_penny | narrate | c26/text | 1 |  | claude-haiku-5-5 | 8417 | end | 590 | 1152 | 645 | 0 | 346 |  |
| 25 | cp_penny | narrate | c27/text | 1 |  | claude-haiku-5-5 | 4747 | end | 457 | 734 | 645 | 0 | 245 |  |
| 26 | cp_penny | narrate | c28/text | 1 |  | claude-haiku-5-5 | 9027 | end | 571 | 1262 | 645 | 0 | 539 |  |
| 27 | cp_penny | narrate | c29/text | 1 |  | claude-haiku-5-5 | 7434 | end | 541 | 1084 | 645 | 0 | 379 |  |
| 28 | cp_penny | narrate | c30/text | 1 |  | claude-haiku-5-5 | 5782 | end | 590 | 701 | 645 | 0 | 213 |  |
| 29 | cp_penny | narrate | c31/text | 1 |  | claude-haiku-5-5 | 4231 | end | 457 | 668 | 645 | 0 | 128 |  |
| 30 | cp_penny | narrate | c32/text | 1 |  | claude-haiku-5-5 | 6213 | end | 571 | 1007 | 645 | 0 | 352 |  |
| 31 | cp_penny | narrate | c33/text | 1 |  | claude-haiku-5-5 | 6730 | end | 541 | 916 | 645 | 0 | 371 |  |
| 32 | cp_penny | narrate | / | 1 |  | claude-haiku-5-5 | 5918 | end | 410 | 1097 | 645 | 0 | 317 |  |
| 33 | cp_shiori | narrate | c34/text | 1 |  | claude-haiku-5-5 | 5817 | end | 543 | 862 | 645 | 0 | 336 |  |
| 34 | cp_shiori | narrate | c35/text | 1 |  | claude-haiku-5-5 | 11693 | end | 590 | 1897 | 645 | 0 | 465 |  |
| 35 | cp_shiori | narrate | c36/text | 1 |  | claude-haiku-5-5 | 4373 | end | 457 | 675 | 645 | 0 | 121 |  |
| 36 | fc_hizakura | narrate | c38/text | 1 |  | claude-haiku-5-5 | 6327 | end | 529 | 1072 | 645 | 0 | 230 |  |
| 37 | fc_hizakura | narrate | c39/text | 1 |  | claude-haiku-5-5 | 5626 | end | 579 | 833 | 645 | 0 | 294 |  |
| 38 | fc_hizakura | narrate | c40/text | 1 |  | claude-haiku-5-5 | 6599 | end | 537 | 926 | 645 | 0 | 337 |  |
| 39 | fc_hizakura | narrate | c41/text | 1 |  | claude-haiku-5-5 | 8032 | end | 586 | 1078 | 645 | 0 | 390 |  |
| 40 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 11165 | end | 916 | 1085 | 645 | 0 | 165 |  |
| 41 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 8813 | end | 874 | 804 | 645 | 0 | 152 |  |
| 42 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 8730 | end | 582 | 911 | 645 | 0 | 112 |  |
| 43 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5857 | end | 580 | 908 | 645 | 0 | 112 |  |
| 44 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7252 | end | 582 | 1061 | 645 | 0 | 125 |  |
| 45 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6427 | end | 682 | 1074 | 645 | 0 | 173 |  |
| 46 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7108 | end | 638 | 1130 | 645 | 0 | 132 |  |
| 47 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5993 | end | 564 | 996 | 645 | 0 | 115 |  |
| 48 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5515 | end | 534 | 921 | 645 | 0 | 152 |  |
| 49 | fc_hizakura | narrate | c42/text | 1 |  | claude-haiku-5-5 | 9413 | end | 3296 | 1618 | 645 | 0 | 430 |  |
| 50 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 10021 | end | 486 | 1484 | 645 | 0 | 392 |  |
| 51 | fc_hizakura | narrate | c43/text | 1 |  | claude-haiku-5-5 | 9443 | end | 868 | 1486 | 645 | 0 | 324 |  |
| 52 | fc_hizakura | narrate | c44/text | 1 |  | claude-haiku-5-5 | 7863 | end | 636 | 1076 | 645 | 0 | 417 |  |
| 53 | fc_hizakura | narrate | c45/text | 1 |  | claude-haiku-5-5 | 3081 | end | 452 | 358 | 645 | 0 | 324 |  |
| 54 | fc_hizakura | narrate | c46/text | 1 |  | claude-haiku-5-5 | 5818 | end | 579 | 845 | 645 | 0 | 303 |  |
| 55 | fc_hizakura | narrate | c47/text | 1 |  | claude-haiku-5-5 | 6559 | end | 537 | 960 | 645 | 0 | 343 |  |
| 56 | fc_hizakura | narrate | c48/text | 1 |  | claude-haiku-5-5 | 6337 | end | 586 | 867 | 645 | 0 | 282 |  |
| 57 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 11173 | end | 888 | 1095 | 645 | 0 | 142 |  |
| 58 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 11110 | end | 446 | 1267 | 645 | 0 | 173 |  |
| 59 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 8634 | end | 678 | 837 | 645 | 0 | 157 |  |
| 60 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7327 | end | 664 | 1301 | 645 | 0 | 163 |  |
| 61 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 1641 | end | 494 | 162 | 645 | 0 | 142 |  |
| 62 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6010 | end | 578 | 1024 | 645 | 0 | 104 |  |
| 63 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6387 | end | 558 | 1138 | 645 | 0 | 164 |  |
| 64 | fc_hizakura | narrate | c49/text | 1 |  | claude-haiku-5-5 | 12205 | end | 3069 | 1876 | 645 | 0 | 536 |  |
| 65 | fc_hizakura | narrate | c50/text | 1 |  | claude-haiku-5-5 | 5268 | end | 465 | 801 | 645 | 0 | 276 |  |
| 66 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6165 | end | 398 | 1108 | 645 | 0 | 314 |  |
| 67 | fc_hizakura | narrate | c51/text | 1 |  | claude-haiku-5-5 | 3851 | end | 471 | 597 | 645 | 0 | 91 |  |
| 68 | fc_hizakura | narrate | c52/text | 1 |  | claude-haiku-5-5 | 6540 | end | 514 | 887 | 645 | 0 | 315 |  |
| 69 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7961 | end | 972 | 869 | 645 | 0 | 174 |  |
| 70 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7093 | end | 818 | 876 | 645 | 0 | 139 |  |
| 71 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6439 | end | 776 | 1009 | 645 | 0 | 138 |  |
| 72 | fc_hizakura | narrate | c53/text | 1 |  | claude-haiku-5-5 | 14494 | end | 2947 | 2282 | 645 | 0 | 675 |  |
| 73 | fc_hizakura | narrate | c54/text | 1 |  | claude-haiku-5-5 | 5348 | end | 465 | 853 | 645 | 0 | 277 |  |
| 74 | fc_hizakura | narrate | c55/text | 1 |  | claude-haiku-5-5 | 5169 | end | 514 | 721 | 645 | 0 | 253 |  |
| 75 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 9195 | end | 862 | 1293 | 645 | 0 | 145 |  |
| 76 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 8961 | end | 890 | 1290 | 645 | 0 | 167 |  |
| 77 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6508 | end | 614 | 978 | 645 | 0 | 131 |  |
| 78 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6227 | end | 612 | 905 | 645 | 0 | 146 |  |
| 79 | fc_hizakura | narrate | c56/text | 1 |  | claude-haiku-5-5 | 15102 | end | 2943 | 2636 | 645 | 0 | 592 |  |
| 80 | fc_hizakura | narrate | c57/text | 1 |  | claude-haiku-5-5 | 4682 | end | 457 | 680 | 645 | 0 | 171 |  |
| 81 | fc_hizakura | narrate | c58/text | 1 |  | claude-haiku-5-5 | 5421 | end | 579 | 788 | 645 | 0 | 235 |  |
| 82 | fc_hizakura | narrate | c59/text | 1 |  | claude-haiku-5-5 | 5291 | end | 537 | 739 | 645 | 0 | 231 |  |
| 83 | fc_hizakura | narrate | c60/text | 1 |  | claude-haiku-5-5 | 7618 | end | 586 | 1057 | 645 | 0 | 349 |  |
| 84 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 17491 | end | 794 | 1317 | 645 | 0 | 169 |  |
| 85 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 18036 | end | 612 | 1587 | 645 | 0 | 174 |  |
| 86 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 16135 | end | 776 | 1402 | 645 | 0 | 175 |  |
| 87 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7020 | end | 628 | 1277 | 645 | 0 | 174 |  |
| 88 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6424 | end | 444 | 861 | 645 | 0 | 128 |  |
| 89 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 4728 | end | 750 | 917 | 645 | 0 | 130 |  |
| 90 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5573 | end | 512 | 963 | 645 | 0 | 146 |  |
| 91 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 9592 | end | 630 | 1603 | 645 | 0 | 181 |  |
| 92 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5792 | end | 444 | 864 | 645 | 0 | 104 |  |
| 93 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6047 | end | 590 | 1054 | 645 | 0 | 156 |  |
| 94 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 1646 | end | 486 | 179 | 645 | 0 | 156 |  |
| 95 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6966 | end | 562 | 1049 | 645 | 0 | 127 |  |
| 96 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7122 | end | 506 | 1246 | 645 | 0 | 148 |  |
| 97 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7493 | end | 504 | 1122 | 645 | 0 | 177 |  |
| 98 | fc_hizakura | narrate | c61/text | 1 |  | claude-haiku-5-5 | 10674 | end | 3164 | 1556 | 645 | 0 | 736 |  |
| 99 | fc_hizakura | narrate | c62/text | 1 |  | claude-haiku-5-5 | 5679 | end | 465 | 865 | 645 | 0 | 248 |  |
| 100 | fc_hizakura | narrate | c63/text | 1 |  | claude-haiku-5-5 | 6484 | end | 514 | 860 | 645 | 0 | 300 |  |
| 101 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 10197 | end | 878 | 1330 | 645 | 0 | 160 |  |
| 102 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7839 | end | 852 | 972 | 645 | 0 | 165 |  |
| 103 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7056 | end | 662 | 919 | 645 | 0 | 138 |  |
| 104 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6071 | end | 612 | 973 | 645 | 0 | 132 |  |
| 105 | fc_hizakura | narrate | c64/text | 1 |  | claude-haiku-5-5 | 10935 | end | 2969 | 1354 | 645 | 0 | 677 |  |
| 106 | fc_hizakura | narrate | c65/text | 1 |  | claude-haiku-5-5 | 3625 | end | 465 | 550 | 645 | 0 | 123 |  |
| 107 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5576 | end | 380 | 971 | 645 | 0 | 269 |  |
| 108 | fc_hizakura | narrate | c66/text | 1 |  | claude-haiku-5-5 | 5027 | end | 533 | 702 | 645 | 0 | 335 |  |
| 109 | fc_hizakura | narrate | c67/text | 1 |  | claude-haiku-5-5 | 8874 | end | 514 | 1381 | 645 | 0 | 376 |  |
| 110 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 16771 | end | 820 | 1222 | 645 | 0 | 155 |  |
| 111 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 17222 | end | 668 | 1611 | 645 | 0 | 172 |  |
| 112 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 14535 | end | 634 | 1197 | 645 | 0 | 133 |  |
| 113 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6113 | end | 784 | 805 | 645 | 0 | 180 |  |
| 114 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7110 | end | 484 | 1199 | 645 | 0 | 149 |  |
| 115 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7240 | end | 682 | 1236 | 645 | 0 | 170 |  |
| 116 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5131 | end | 540 | 872 | 645 | 0 | 119 |  |
| 117 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5926 | end | 662 | 961 | 645 | 0 | 160 |  |
| 118 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7597 | end | 554 | 1328 | 645 | 0 | 181 |  |
| 119 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6394 | end | 554 | 804 | 645 | 0 | 117 |  |
| 120 | fc_hizakura | narrate | c68/text | 1 |  | claude-haiku-5-5 | 4697 | end | 3122 | 508 | 645 | 0 | 427 |  |
| 121 | fc_hizakura | narrate | c69/text | 1 |  | claude-haiku-5-5 | 5867 | end | 457 | 919 | 645 | 0 | 220 |  |
| 122 | fc_hizakura | narrate | c70/text | 1 |  | claude-haiku-5-5 | 6777 | end | 579 | 1095 | 645 | 0 | 267 |  |
| 123 | fc_hizakura | narrate | c71/text | 1 |  | claude-haiku-5-5 | 7702 | end | 537 | 1323 | 645 | 0 | 381 |  |
| 124 | fc_hizakura | narrate | c72/text | 1 |  | claude-haiku-5-5 | 6836 | end | 586 | 1037 | 645 | 0 | 314 |  |
| 125 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 11635 | end | 830 | 1070 | 645 | 0 | 179 |  |
| 126 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 11937 | end | 810 | 1296 | 645 | 0 | 162 |  |
| 127 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 10339 | end | 662 | 1202 | 645 | 0 | 174 |  |
| 128 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6331 | end | 612 | 1046 | 645 | 0 | 163 |  |
| 129 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6367 | end | 636 | 1048 | 645 | 0 | 152 |  |
| 130 | fc_hizakura | narrate | c73/text | 1 |  | claude-haiku-5-5 | 7403 | end | 3470 | 1109 | 645 | 0 | 350 |  |
| 131 | fc_hizakura | narrate | c74/text | 1 |  | claude-haiku-5-5 | 4313 | end | 465 | 684 | 645 | 0 | 163 |  |
| 132 | fc_hizakura | narrate | c75/text | 1 |  | claude-haiku-5-5 | 6898 | end | 514 | 843 | 645 | 0 | 254 |  |
| 133 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 14366 | end | 830 | 1261 | 645 | 0 | 168 |  |
| 134 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 11850 | end | 890 | 1045 | 645 | 0 | 167 |  |
| 135 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 10702 | end | 600 | 864 | 645 | 0 | 125 |  |
| 136 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7314 | end | 678 | 1086 | 645 | 0 | 124 |  |
| 137 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5419 | end | 588 | 833 | 645 | 0 | 120 |  |
| 138 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6775 | end | 548 | 1157 | 645 | 0 | 143 |  |
| 139 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7984 | end | 532 | 1147 | 645 | 0 | 165 |  |
| 140 | fc_hizakura | narrate | c76/text | 1 |  | claude-haiku-5-5 | 5701 | end | 3468 | 741 | 645 | 0 | 606 |  |
| 141 | fc_hizakura | narrate | c77/text | 1 |  | claude-haiku-5-5 | 4152 | end | 465 | 683 | 645 | 0 | 185 |  |
| 142 | fc_hizakura | narrate | c78/text | 1 |  | claude-haiku-5-5 | 6944 | end | 514 | 1168 | 645 | 0 | 288 |  |
| 143 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 11174 | end | 914 | 1238 | 645 | 0 | 177 |  |
| 144 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 10601 | end | 776 | 1328 | 645 | 0 | 174 |  |
| 145 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 8833 | end | 758 | 1181 | 645 | 0 | 151 |  |
| 146 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6945 | end | 792 | 1130 | 645 | 0 | 163 |  |
| 147 | fc_hizakura | narrate | c79/text | 1 |  | claude-haiku-5-5 | 10055 | end | 3363 | 1413 | 645 | 0 | 668 |  |
| 148 | fc_hizakura | narrate | c80/text | 1 |  | claude-haiku-5-5 | 4789 | end | 457 | 887 | 645 | 0 | 214 |  |
| 149 | fc_hizakura | narrate | c81/text | 1 |  | claude-haiku-5-5 | 6942 | end | 579 | 969 | 645 | 0 | 351 |  |
| 150 | fc_hizakura | narrate | c82/text | 1 |  | claude-haiku-5-5 | 5958 | end | 537 | 861 | 645 | 0 | 291 |  |
| 151 | fc_hizakura | narrate | c83/text | 1 |  | claude-haiku-5-5 | 6612 | end | 586 | 913 | 645 | 0 | 427 |  |
| 152 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 8477 | end | 942 | 1378 | 645 | 0 | 184 |  |
| 153 | fc_hizakura | narrate | c84/text | 1 |  | claude-haiku-5-5 | 6538 | end | 1681 | 972 | 645 | 0 | 318 |  |
| 154 | fc_hizakura | narrate | c85/text | 1 |  | claude-haiku-5-5 | 6352 | end | 465 | 910 | 645 | 0 | 349 |  |
| 155 | fc_hizakura | narrate | c86/text | 1 |  | claude-haiku-5-5 | 6018 | end | 514 | 753 | 645 | 0 | 309 |  |
| 156 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 14185 | end | 794 | 1257 | 645 | 0 | 190 |  |
| 157 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 13321 | end | 600 | 1121 | 645 | 0 | 150 |  |
| 158 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 12725 | end | 658 | 1291 | 645 | 0 | 136 |  |
| 159 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 8707 | end | 532 | 1535 | 645 | 0 | 161 |  |
| 160 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5881 | end | 558 | 1027 | 645 | 0 | 132 |  |
| 161 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 8450 | end | 696 | 1140 | 645 | 0 | 130 |  |
| 162 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6715 | end | 544 | 1143 | 645 | 0 | 178 |  |
| 163 | fc_hizakura | narrate | c87/text | 1 |  | claude-haiku-5-5 | 11732 | end | 3022 | 2013 | 645 | 0 | 521 |  |
| 164 | fc_hizakura | narrate | c88/text | 1 |  | claude-haiku-5-5 | 5506 | end | 465 | 813 | 645 | 0 | 280 |  |
| 165 | fc_hizakura | narrate | c89/text | 1 |  | claude-haiku-5-5 | 8023 | end | 514 | 1235 | 645 | 0 | 362 |  |
| 166 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 13487 | end | 794 | 1329 | 645 | 0 | 151 |  |
| 167 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 11219 | end | 612 | 1189 | 645 | 0 | 154 |  |
| 168 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 11971 | end | 588 | 1511 | 645 | 0 | 208 |  |
| 169 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 8743 | end | 828 | 1506 | 645 | 0 | 209 |  |
| 170 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6223 | end | 462 | 1073 | 645 | 0 | 128 |  |
| 171 | fc_hizakura | narrate | c90/text | 1 |  | claude-haiku-5-5 | 9873 | end | 3129 | 1421 | 645 | 0 | 649 |  |
| 172 | fc_hizakura | narrate | c91/text | 1 |  | claude-haiku-5-5 | 4054 | end | 457 | 599 | 645 | 0 | 180 |  |
| 173 | fc_nightingale | narrate | c93/text | 1 |  | claude-haiku-5-5 | 6161 | end | 647 | 932 | 645 | 0 | 318 |  |
| 174 | fc_nightingale | narrate | c94/text | 1 |  | claude-haiku-5-5 | 5054 | end | 623 | 752 | 645 | 0 | 283 |  |
| 175 | fc_nightingale | narrate | c95/text | 1 |  | claude-haiku-5-5 | 5517 | end | 668 | 786 | 645 | 0 | 293 |  |
| 176 | fc_nightingale | narrate | c96/text | 1 |  | claude-haiku-5-5 | 4812 | end | 579 | 803 | 645 | 0 | 225 |  |
| 177 | fc_nightingale | narrate | / | 1 |  | claude-haiku-5-5 | 12367 | end | 1272 | 1482 | 645 | 0 | 200 |  |
| 178 | fc_nightingale | narrate | / | 1 |  | claude-haiku-5-5 | 11001 | end | 964 | 1486 | 645 | 0 | 152 |  |
| 179 | fc_nightingale | narrate | / | 1 |  | claude-haiku-5-5 | 10962 | end | 1186 | 1734 | 645 | 0 | 190 |  |
| 180 | fc_nightingale | narrate | c97/text | 1 |  | claude-haiku-5-5 | 8008 | end | 3482 | 1159 | 645 | 0 | 370 |  |
| 181 | fc_nightingale | narrate | / | 1 |  | claude-haiku-5-5 | 6130 | end | 444 | 843 | 645 | 0 | 370 |  |
| 182 | fc_nightingale | narrate | c98/text | 1 | 是 | claude-haiku-5-5 | 8500 | end | 681 | 1192 | 645 | 0 | 373 |  |
| 183 | fc_nightingale | sex_record | c99/sex | 1 | 是 | claude-haiku-5-5 | 3938 | end | 770 | 510 | 737 | 0 | 86 |  |
| 184 | fc_nightingale | sink | c99/sink | 1 | 是 | claude-haiku-5-5 | 4693 | end | 741 | 380 | 611 | 0 | 98 |  |
| 185 | fc_nightingale | tendency | c99/tend | 1 | 是 | claude-haiku-5-5 | 814 | end | 570 | 10 | 527 | 0 | 11 |  |
| 186 | fc_nightingale | relate | c99/relate | 1 | 是 | claude-haiku-5-5 | 882 | end | 460 | 73 | 634 | 0 | 86 |  |
| 187 | fc_nightingale | sex_record | c99/sex | 2 | 是 | claude-haiku-5-5 | 3412 | end | 807 | 318 | 737 | 0 | 102 |  |
| 188 | fc_nightingale | narrate | c99/text | 1 | 是 | claude-haiku-5-5 | 10138 | end | 1244 | 1653 | 645 | 0 | 506 |  |
| 189 | fc_nightingale | narrate | c100/text | 1 |  | claude-haiku-5-5 | 5653 | end | 539 | 895 | 645 | 0 | 300 |  |
| 190 | fc_nightingale | narrate | c101/text | 1 |  | claude-haiku-5-5 | 4633 | end | 579 | 726 | 645 | 0 | 194 |  |
| 191 | fc_nightingale | narrate | / | 1 |  | claude-haiku-5-5 | 14180 | end | 1342 | 1920 | 645 | 0 | 265 |  |
| 192 | fc_nightingale | narrate | / | 1 |  | claude-haiku-5-5 | 8059 | end | 982 | 1072 | 645 | 0 | 180 |  |
| 193 | fc_nightingale | narrate | c102/text | 1 |  | claude-haiku-5-5 | 8263 | end | 3520 | 1171 | 645 | 0 | 399 |  |
| 194 | fc_nightingale | narrate | / | 1 |  | claude-haiku-5-5 | 7294 | end | 506 | 1325 | 645 | 0 | 382 |  |
| 195 | fc_nightingale | narrate | c103/text | 1 | 是 | claude-haiku-5-5 | 8830 | end | 684 | 1287 | 645 | 0 | 544 |  |
| 196 | fc_nightingale | sex_record | c104/sex | 1 | 是 | claude-haiku-5-5 | 3746 | end | 724 | 435 | 737 | 0 | 95 |  |
| 197 | fc_nightingale | sink | c104/sink | 1 | 是 | claude-haiku-5-5 | 4120 | end | 729 | 606 | 611 | 0 | 101 |  |
| 198 | fc_nightingale | tendency | c104/tend | 1 | 是 | claude-haiku-5-5 | 1147 | end | 562 | 10 | 527 | 0 | 11 |  |
| 199 | fc_nightingale | relate | c104/relate | 1 | 是 | claude-haiku-5-5 | 3053 | end | 446 | 304 | 634 | 0 | 40 |  |
| 200 | fc_nightingale | sex_record | c104/sex | 2 | 是 | claude-haiku-5-5 | 3599 | end | 761 | 460 | 737 | 0 | 97 |  |
| 201 | fc_nightingale | narrate | c104/text | 1 | 是 | claude-haiku-5-5 | 13634 | end | 1200 | 2502 | 645 | 0 | 601 |  |
| 202 | fc_nightingale | narrate | c105/text | 1 |  | claude-haiku-5-5 | 7808 | end | 539 | 1340 | 645 | 0 | 326 |  |
| 203 | fc_nightingale | narrate | c106/text | 1 |  | claude-haiku-5-5 | 4843 | end | 579 | 769 | 645 | 0 | 197 |  |
| 204 | fc_nightingale | narrate | c107/text | 1 |  | claude-haiku-5-5 | 11794 | end | 1338 | 1582 | 645 | 0 | 344 |  |
| 205 | fc_nightingale | narrate | / | 1 |  | claude-haiku-5-5 | 7800 | end | 506 | 1335 | 645 | 0 | 372 |  |
| 206 | fc_nightingale | narrate | c108/text | 1 | 是 | claude-haiku-5-5 | 8576 | end | 681 | 1214 | 645 | 0 | 312 |  |
| 207 | fc_nightingale | sex_record | c109/sex | 1 | 是 | claude-haiku-5-5 | 4103 | end | 692 | 510 | 737 | 0 | 97 |  |
| 208 | fc_nightingale | sink | c109/sink | 1 | 是 | claude-haiku-5-5 | 3577 | end | 697 | 503 | 611 | 0 | 105 |  |
| 209 | fc_nightingale | tendency | c109/tend | 1 | 是 | claude-haiku-5-5 | 845 | end | 530 | 10 | 527 | 0 | 11 |  |
| 210 | fc_nightingale | relate | c109/relate | 1 | 是 | claude-haiku-5-5 | 2953 | end | 448 | 263 | 634 | 0 | 72 |  |
| 211 | fc_nightingale | sex_record | c109/sex | 2 | 是 | claude-haiku-5-5 | 4545 | end | 729 | 591 | 737 | 0 | 102 |  |
| 212 | fc_nightingale | narrate | c109/text | 1 | 是 | claude-haiku-5-5 | 7689 | end | 1280 | 1292 | 645 | 0 | 461 |  |
| 213 | fc_nightingale | narrate | c110/text | 1 |  | claude-haiku-5-5 | 6482 | end | 539 | 1165 | 645 | 0 | 309 |  |
| 214 | fc_nightingale | narrate | c111/text | 1 |  | claude-haiku-5-5 | 5110 | end | 579 | 782 | 645 | 0 | 270 |  |
| 215 | fc_nightingale | narrate | / | 1 |  | claude-haiku-5-5 | 10816 | end | 1290 | 1037 | 645 | 0 | 208 |  |
| 216 | fc_nightingale | narrate | / | 1 |  | claude-haiku-5-5 | 12092 | end | 964 | 1502 | 645 | 0 | 170 |  |
| 217 | fc_nightingale | narrate | / | 1 |  | claude-haiku-5-5 | 11264 | end | 1166 | 1636 | 645 | 0 | 206 |  |
| 218 | fc_nightingale | narrate | / | 1 |  | claude-haiku-5-5 | 10197 | end | 1006 | 1848 | 645 | 0 | 195 |  |
| 219 | fc_nightingale | narrate | c112/text | 1 |  | claude-haiku-5-5 | 9762 | end | 3702 | 1492 | 645 | 0 | 414 |  |
| 220 | fc_nightingale | narrate | / | 1 |  | claude-haiku-5-5 | 5055 | end | 506 | 756 | 645 | 0 | 338 |  |
| 221 | fc_nightingale | narrate | c113/text | 1 |  | claude-haiku-5-5 | 8212 | end | 680 | 1432 | 645 | 0 | 375 |  |
| 222 | fc_nightingale | narrate | c114/text | 1 |  | claude-haiku-5-5 | 9089 | end | 702 | 1462 | 645 | 0 | 342 |  |
| 223 | fc_nightingale | scene_gate | c115/gate | 1 | 是 | claude-haiku-5-5 | 2941 | end | 623 | 350 | 979 | 0 | 150 |  |
| 224 | fc_nightingale | scene_gate | c115/gate | 2 | 是 | claude-haiku-5-5 | 3634 | end | 657 | 436 | 979 | 0 | 129 |  |
| 225 | fc_honey | narrate | c1/text | 1 |  | claude-haiku-5-5 | 8810 | end | 663 | 1651 | 645 | 0 | 479 |  |
| 226 | fc_honey | narrate | c2/text | 1 |  | claude-haiku-5-5 | 5911 | end | 626 | 862 | 645 | 0 | 281 |  |
| 227 | fc_honey | narrate | c3/text | 1 |  | claude-haiku-5-5 | 7312 | end | 624 | 1342 | 645 | 0 | 308 |  |
| 228 | fc_honey | narrate | c4/text | 1 |  | claude-haiku-5-5 | 9362 | end | 718 | 1450 | 645 | 0 | 433 |  |
| 229 | fc_honey | narrate | c6/text | 1 |  | claude-haiku-5-5 | 7304 | end | 718 | 1153 | 645 | 0 | 352 |  |
| 230 | fc_honey | narrate | c7/text | 1 |  | claude-haiku-5-5 | 7159 | end | 660 | 1093 | 645 | 0 | 382 |  |
| 231 | fc_honey | narrate | / | 1 |  | claude-haiku-5-5 | 3703 | end | 380 | 545 | 645 | 0 | 239 |  |
| 232 | fc_honey | narrate | c8/text | 1 |  | claude-haiku-5-5 | 7463 | end | 773 | 1102 | 645 | 0 | 434 |  |
| 233 | fc_honey | narrate | c9/text | 1 |  | claude-haiku-5-5 | 7577 | end | 709 | 1086 | 645 | 0 | 416 |  |
| 234 | fc_honey | narrate | c10/text | 1 |  | claude-haiku-5-5 | 3897 | end | 457 | 547 | 645 | 0 | 215 |  |
| 235 | fc_honey | narrate | c11/text | 1 |  | claude-haiku-5-5 | 8395 | end | 718 | 1581 | 645 | 0 | 424 |  |
| 236 | fc_honey | narrate | c12/text | 1 |  | claude-haiku-5-5 | 6658 | end | 660 | 1029 | 645 | 0 | 300 |  |
| 237 | fc_honey | narrate | c13/text | 1 |  | claude-haiku-5-5 | 6799 | end | 709 | 985 | 645 | 0 | 371 |  |
| 238 | fc_honey | narrate | c14/text | 1 |  | claude-haiku-5-5 | 4155 | end | 457 | 583 | 645 | 0 | 209 |  |
| 239 | fc_honey | narrate | c15/text | 1 |  | claude-haiku-5-5 | 8920 | end | 718 | 1524 | 645 | 0 | 314 |  |
| 240 | fc_honey | narrate | c16/text | 1 |  | claude-haiku-5-5 | 6889 | end | 660 | 916 | 645 | 0 | 285 |  |
| 241 | fc_honey | narrate | / | 1 |  | claude-haiku-5-5 | 7485 | end | 384 | 1330 | 645 | 0 | 339 |  |
| 242 | fc_honey | narrate | c17/text | 1 |  | claude-haiku-5-5 | 7855 | end | 787 | 1132 | 645 | 0 | 434 |  |
| 243 | fc_honey | narrate | c18/text | 1 |  | claude-haiku-5-5 | 9473 | end | 709 | 1537 | 645 | 0 | 293 |  |
| 244 | fc_honey | narrate | c19/text | 1 |  | claude-haiku-5-5 | 5121 | end | 457 | 778 | 645 | 0 | 212 |  |
| 245 | fc_honey | narrate | c20/text | 1 |  | claude-haiku-5-5 | 9056 | end | 718 | 1602 | 645 | 0 | 429 |  |
| 246 | fc_honey | narrate | c21/text | 1 |  | claude-haiku-5-5 | 6617 | end | 660 | 1044 | 645 | 0 | 316 |  |
| 247 | fc_honey | narrate | c22/text | 1 |  | claude-haiku-5-5 | 7532 | end | 709 | 1012 | 645 | 0 | 259 |  |
| 248 | fc_honey | narrate | c23/text | 1 |  | claude-haiku-5-5 | 3837 | end | 457 | 597 | 645 | 0 | 140 |  |
| 249 | fc_nora | narrate | c25/text | 1 |  | claude-haiku-5-5 | 5670 | end | 648 | 814 | 645 | 0 | 345 |  |
| 250 | fc_nora | narrate | c26/text | 1 |  | claude-haiku-5-5 | 7292 | end | 746 | 1068 | 645 | 0 | 278 |  |
| 251 | fc_nora | narrate | c27/text | 1 |  | claude-haiku-5-5 | 9405 | end | 746 | 1644 | 645 | 0 | 421 |  |
| 252 | fc_nora | narrate | c28/text | 1 |  | claude-haiku-5-5 | 7193 | end | 826 | 1115 | 645 | 0 | 345 |  |
| 253 | fc_nora | narrate | c29/text | 1 |  | claude-haiku-5-5 | 6620 | end | 690 | 964 | 645 | 0 | 370 |  |
| 254 | fc_nora | narrate | / | 1 |  | claude-haiku-5-5 | 10313 | end | 938 | 1506 | 645 | 0 | 170 |  |
| 255 | fc_nora | narrate | / | 1 |  | claude-haiku-5-5 | 11166 | end | 806 | 1671 | 645 | 0 | 175 |  |
| 256 | fc_nora | narrate | / | 1 |  | claude-haiku-5-5 | 9851 | end | 650 | 1559 | 645 | 0 | 182 |  |
| 257 | fc_nora | narrate | / | 1 |  | claude-haiku-5-5 | 6692 | end | 650 | 1007 | 645 | 0 | 193 |  |
| 258 | fc_nora | narrate | / | 1 |  | claude-haiku-5-5 | 6984 | end | 580 | 1128 | 645 | 0 | 150 |  |
| 259 | fc_nora | narrate | / | 1 |  | claude-haiku-5-5 | 8372 | end | 910 | 1419 | 645 | 0 | 210 |  |
| 260 | fc_nora | narrate | c30/text | 1 |  | claude-haiku-5-5 | 5959 | end | 3012 | 850 | 645 | 0 | 359 |  |
| 261 | fc_nora | narrate | / | 1 |  | claude-haiku-5-5 | 9386 | end | 438 | 1686 | 645 | 0 | 473 |  |
| 262 | fc_nora | narrate | c31/text | 1 |  | claude-haiku-5-5 | 14008 | end | 841 | 2490 | 645 | 0 | 640 |  |
| 263 | fc_nora | narrate | c32/text | 1 |  | claude-haiku-5-5 | 7787 | end | 693 | 1339 | 645 | 0 | 310 |  |
| 264 | fc_nora | narrate | c33/text | 1 |  | claude-haiku-5-5 | 6526 | end | 578 | 970 | 645 | 0 | 357 |  |
| 265 | fc_nora | narrate | c34/text | 1 |  | claude-haiku-5-5 | 5556 | end | 564 | 815 | 645 | 0 | 245 |  |
| 266 | fc_nora | narrate | c35/text | 1 |  | claude-haiku-5-5 | 6181 | end | 692 | 911 | 645 | 0 | 315 |  |
| 267 | fc_nora | narrate | / | 1 |  | claude-haiku-5-5 | 10496 | end | 900 | 1555 | 645 | 0 | 158 |  |
| 268 | fc_nora | narrate | / | 1 |  | claude-haiku-5-5 | 8746 | end | 656 | 1300 | 645 | 0 | 145 |  |
| 269 | fc_nora | narrate | / | 1 |  | claude-haiku-5-5 | 9479 | end | 728 | 1605 | 645 | 0 | 167 |  |
| 270 | fc_nora | narrate | / | 1 |  | claude-haiku-5-5 | 9118 | end | 826 | 1402 | 645 | 0 | 185 |  |
| 271 | fc_nora | narrate | c36/text | 1 |  | claude-haiku-5-5 | 9952 | end | 3134 | 1445 | 645 | 0 | 531 |  |
| 272 | fc_nora | narrate | c37/text | 1 |  | claude-haiku-5-5 | 7967 | end | 638 | 1323 | 645 | 0 | 322 |  |
| 273 | fc_nora | narrate | c38/text | 1 |  | claude-haiku-5-5 | 7880 | end | 632 | 1257 | 645 | 0 | 334 |  |
| 274 | fc_nora | narrate | c39/text | 1 |  | claude-haiku-5-5 | 8864 | end | 678 | 1648 | 645 | 0 | 421 |  |
| 275 | bq_peach7 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 6471 | end | 663 | 960 | 645 | 0 | 415 |  |
| 276 | bq_min | narrate | c2/text | 1 |  | claude-haiku-5-5 | 4497 | end | 644 | 745 | 645 | 0 | 180 |  |
| 277 | bq_min | narrate | c3/text | 1 |  | claude-haiku-5-5 | 9261 | end | 884 | 1479 | 645 | 0 | 378 |  |
| 278 | bq_min | narrate | c4/text | 1 |  | claude-haiku-5-5 | 9795 | end | 771 | 1681 | 645 | 0 | 352 |  |
| 279 | bq_min | scene_gate | c5/gate | 1 | 是 | claude-haiku-5-5 | 1159 | end | 746 | 89 | 979 | 0 | 127 |  |
| 280 | bq_min | narrate | c5/text | 1 | 是 | claude-haiku-5-5 | 9473 | end | 907 | 1466 | 645 | 0 | 458 |  |
| 281 | bq_min | sex_record | c6/sex | 1 | 是 | claude-haiku-5-5 | 918 | end | 722 | 80 | 737 | 0 | 96 |  |
| 282 | bq_min | sink | c6/sink | 1 | 是 | claude-haiku-5-5 | 4584 | end | 708 | 537 | 601 | 0 | 115 |  |
| 283 | bq_min | tendency | c6/tend | 1 | 是 | claude-haiku-5-5 | 712 | end | 550 | 10 | 527 | 0 | 11 |  |
| 284 | bq_min | relate | c6/relate | 1 | 是 | claude-haiku-5-5 | 636 | end | 435 | 24 | 634 | 0 | 39 |  |
| 285 | bq_min | sex_record | c6/sex | 2 | 是 | claude-haiku-5-5 | 3402 | end | 760 | 448 | 737 | 0 | 97 |  |
| 286 | bq_min | narrate | c6/text | 1 | 是 | claude-haiku-5-5 | 6694 | end | 1422 | 1102 | 645 | 0 | 403 |  |
| 287 | bq_min | scene_gate | c7/gate | 1 | 是 | claude-haiku-5-5 | 3027 | end | 777 | 269 | 979 | 0 | 139 |  |
| 288 | bq_min | narrate | c7/text | 1 | 是 | claude-haiku-5-5 | 7875 | end | 1089 | 1240 | 645 | 0 | 470 |  |
| 289 | bq_min | sex_record | c8/sex | 1 | 是 | claude-haiku-5-5 | 1485 | end | 658 | 77 | 737 | 0 | 96 |  |
| 290 | bq_min | sink | c8/sink | 1 | 是 | claude-haiku-5-5 | 2845 | end | 660 | 398 | 601 | 0 | 105 |  |
| 291 | bq_min | tendency | c8/tend | 1 | 是 | claude-haiku-5-5 | 1013 | end | 502 | 10 | 527 | 0 | 11 |  |
| 292 | bq_min | relate | c8/relate | 1 | 是 | claude-haiku-5-5 | 673 | end | 435 | 24 | 634 | 0 | 39 |  |
| 293 | bq_min | narrate | c8/text | 1 | 是 | claude-haiku-5-5 | 7949 | end | 1327 | 1318 | 645 | 0 | 498 |  |
| 294 | bq_norashin | narrate | c9/text | 1 |  | claude-haiku-5-5 | 4688 | end | 601 | 748 | 645 | 0 | 324 |  |
| 295 | bq_norashin | narrate | c10/text | 1 |  | claude-haiku-5-5 | 7736 | end | 716 | 1174 | 645 | 0 | 355 |  |
| 296 | bq_norashin | narrate | c11/text | 1 |  | claude-haiku-5-5 | 9155 | end | 901 | 1496 | 645 | 0 | 490 |  |
| 297 | bq_norashin | narrate | c12/text | 1 |  | claude-haiku-5-5 | 7903 | end | 845 | 1295 | 645 | 0 | 336 |  |
| 298 | bq_norashin | narrate | / | 1 |  | claude-haiku-5-5 | 6181 | end | 420 | 995 | 645 | 0 | 267 |  |
| 299 | bq_norashin | narrate | c13/text | 1 |  | claude-haiku-5-5 | 7780 | end | 665 | 1177 | 645 | 0 | 219 |  |
| 300 | bq_norashin | scene_gate | c14/gate | 1 | 是 | claude-haiku-5-5 | 1592 | end | 802 | 110 | 979 | 0 | 137 |  |
| 301 | bq_norashin | narrate | c14/text | 1 | 是 | claude-haiku-5-5 | 12324 | end | 1093 | 1928 | 645 | 0 | 796 |  |
| 302 | bq_norashin | sex_record | c15/sex | 1 | 是 | claude-haiku-5-5 | 3054 | end | 752 | 442 | 737 | 0 | 106 |  |
| 303 | bq_norashin | sink | c15/sink | 1 | 是 | claude-haiku-5-5 | 3375 | end | 719 | 448 | 601 | 0 | 112 |  |
| 304 | bq_norashin | tendency | c15/tend | 1 | 是 | claude-haiku-5-5 | 760 | end | 552 | 10 | 527 | 0 | 11 |  |
| 305 | bq_norashin | relate | c15/relate | 1 | 是 | claude-haiku-5-5 | 1096 | end | 464 | 29 | 634 | 0 | 45 |  |
| 306 | bq_norashin | sex_record | c15/sex | 2 | 是 | claude-haiku-5-5 | 2869 | end | 790 | 287 | 737 | 0 | 97 |  |
| 307 | bq_norashin | narrate | c15/text | 1 | 是 | claude-haiku-5-5 | 11015 | end | 1385 | 1888 | 645 | 0 | 521 |  |
| 308 | bq_hongxiao | narrate | c17/text | 1 |  | claude-haiku-5-5 | 5129 | end | 558 | 801 | 645 | 0 | 215 |  |
| 309 | bq_hongxiao | narrate | / | 1 |  | claude-haiku-5-5 | 7175 | end | 380 | 1323 | 645 | 0 | 412 |  |
| 310 | bq_hongxiao | narrate | c18/text | 1 |  | claude-haiku-5-5 | 7596 | end | 675 | 1099 | 645 | 0 | 364 |  |
| 311 | bq_hongxiao | narrate | / | 1 |  | claude-haiku-5-5 | 13900 | end | 962 | 1376 | 645 | 0 | 210 |  |
| 312 | bq_hongxiao | narrate | / | 1 |  | claude-haiku-5-5 | 13924 | end | 798 | 1654 | 645 | 0 | 222 |  |
| 313 | bq_hongxiao | narrate | / | 1 |  | claude-haiku-5-5 | 12087 | end | 628 | 1453 | 645 | 0 | 158 |  |
| 314 | bq_hongxiao | narrate | / | 1 |  | claude-haiku-5-5 | 10455 | end | 848 | 1797 | 645 | 0 | 178 |  |
| 315 | bq_hongxiao | narrate | / | 1 |  | claude-haiku-5-5 | 8379 | end | 766 | 1479 | 645 | 0 | 231 |  |
| 316 | bq_hongxiao | narrate | / | 1 |  | claude-haiku-5-5 | 7871 | end | 646 | 1285 | 645 | 0 | 184 |  |
| 317 | bq_hongxiao | narrate | / | 1 |  | claude-haiku-5-5 | 7804 | end | 996 | 1314 | 645 | 0 | 180 |  |
| 318 | bq_hongxiao | narrate | / | 1 |  | claude-haiku-5-5 | 7397 | end | 664 | 1112 | 645 | 0 | 186 |  |
| 319 | bq_hongxiao | narrate | / | 1 |  | claude-haiku-5-5 | 8692 | end | 860 | 1368 | 645 | 0 | 173 |  |
| 320 | bq_hongxiao | narrate | c19/text | 1 |  | claude-haiku-5-5 | 8201 | end | 3006 | 1158 | 645 | 0 | 351 |  |
| 321 | bq_hongxiao | narrate | / | 1 |  | claude-haiku-5-5 | 8402 | end | 486 | 1523 | 645 | 0 | 437 |  |
| 322 | bq_hongxiao | narrate | c20/text | 1 |  | claude-haiku-5-5 | 9408 | end | 800 | 1481 | 645 | 0 | 476 |  |
| 323 | bq_hongxiao | narrate | c21/text | 1 |  | claude-haiku-5-5 | 8263 | end | 658 | 1412 | 645 | 0 | 319 |  |
| 324 | bq_hongxiao | narrate | c22/text | 1 |  | claude-haiku-5-5 | 7779 | end | 605 | 1355 | 645 | 0 | 365 |  |
| 325 | bq_hongxiao | narrate | c23/text | 1 |  | claude-haiku-5-5 | 6687 | end | 679 | 970 | 645 | 0 | 375 |  |
| 326 | bq_hongxiao | narrate | c24/text | 1 |  | claude-haiku-5-5 | 7406 | end | 864 | 1156 | 645 | 0 | 352 |  |
| 327 | bq_hongxiao | narrate | c25/text | 1 |  | claude-haiku-5-5 | 10731 | end | 796 | 1832 | 645 | 0 | 396 |  |
| 328 | bq_hongxiao | narrate | c26/text | 1 |  | claude-haiku-5-5 | 7885 | end | 959 | 1325 | 645 | 0 | 379 |  |
| 329 | bq_hongxiao | scene_gate | c27/gate | 1 | 是 | claude-haiku-5-5 | 1476 | end | 814 | 109 | 979 | 0 | 137 |  |
| 330 | bq_hongxiao | narrate | c27/text | 1 | 是 | claude-haiku-5-5 | 8345 | end | 1171 | 1414 | 645 | 0 | 450 |  |
| 331 | os_ayame | narrate | c28/text | 1 |  | claude-haiku-5-5 | 4142 | end | 566 | 566 | 645 | 0 | 232 |  |
| 332 | os_ayame | scene_gate | c29/gate | 1 | 是 | claude-haiku-5-5 | 1111 | end | 737 | 111 | 979 | 0 | 140 |  |
| 333 | os_ayame | narrate | c29/text | 1 | 是 | claude-haiku-5-5 | 9332 | end | 738 | 1571 | 645 | 0 | 436 |  |
| 334 | os_ayame | sex_record | c30/sex | 1 | 是 | claude-haiku-5-5 | 3880 | end | 754 | 518 | 737 | 0 | 103 |  |
| 335 | os_ayame | sink | c30/sink | 1 | 是 | claude-haiku-5-5 | 4260 | end | 728 | 379 | 601 | 0 | 106 |  |
| 336 | os_ayame | tendency | c30/tend | 1 | 是 | claude-haiku-5-5 | 1064 | end | 562 | 10 | 527 | 0 | 11 |  |
| 337 | os_ayame | relate | c30/relate | 1 | 是 | claude-haiku-5-5 | 995 | end | 467 | 70 | 634 | 0 | 92 |  |
| 338 | os_ayame | sex_record | c30/sex | 2 | 是 | claude-haiku-5-5 | 4316 | end | 792 | 395 | 737 | 0 | 108 |  |
| 339 | os_ayame | narrate | c30/text | 1 | 是 | claude-haiku-5-5 | 9887 | end | 1392 | 1468 | 645 | 0 | 574 |  |
| 340 | os_ayame | narrate | / | 1 |  | claude-haiku-5-5 | 6487 | end | 432 | 1188 | 645 | 0 | 271 |  |
| 341 | os_ayame | narrate | c31/text | 1 |  | claude-haiku-5-5 | 5747 | end | 650 | 885 | 645 | 0 | 362 |  |
| 342 | os_kate | narrate | c32/text | 1 |  | claude-haiku-5-5 | 4390 | end | 564 | 599 | 645 | 0 | 202 |  |
| 343 | os_kate | scene_gate | c33/gate | 1 | 是 | claude-haiku-5-5 | 1211 | end | 745 | 104 | 979 | 0 | 137 |  |
| 344 | os_kate | narrate | c33/text | 1 | 是 | claude-haiku-5-5 | 7009 | end | 768 | 1031 | 645 | 0 | 328 |  |
| 345 | os_kate | sex_record | c34/sex | 1 | 是 | claude-haiku-5-5 | 4217 | end | 752 | 393 | 737 | 0 | 106 |  |
| 346 | os_kate | sink | c34/sink | 1 | 是 | claude-haiku-5-5 | 3027 | end | 721 | 397 | 601 | 0 | 102 |  |
| 347 | os_kate | tendency | c34/tend | 1 | 是 | claude-haiku-5-5 | 949 | end | 554 | 10 | 527 | 0 | 11 |  |
| 348 | os_kate | relate | c34/relate | 1 | 是 | claude-haiku-5-5 | 2152 | end | 464 | 113 | 634 | 0 | 48 |  |
| 349 | os_kate | sex_record | c34/sex | 2 | 是 | claude-haiku-5-5 | 3352 | end | 790 | 328 | 737 | 0 | 105 |  |
| 350 | os_kate | narrate | c34/text | 1 | 是 | claude-haiku-5-5 | 11835 | end | 1356 | 1963 | 645 | 0 | 531 |  |
| 351 | os_greta | narrate | c36/text | 1 |  | claude-haiku-5-5 | 5441 | end | 650 | 820 | 645 | 0 | 239 |  |
| 352 | os_greta | narrate | c37/text | 1 |  | claude-haiku-5-5 | 10559 | end | 745 | 1832 | 645 | 0 | 376 |  |
| 353 | os_odette | narrate | c38/text | 1 |  | claude-haiku-5-5 | 5960 | end | 564 | 869 | 645 | 0 | 282 |  |
| 354 | os_odette | scene_gate | c39/gate | 1 | 是 | claude-haiku-5-5 | 1076 | end | 755 | 93 | 979 | 0 | 125 |  |
| 355 | os_odette | narrate | c39/text | 1 | 是 | claude-haiku-5-5 | 8296 | end | 816 | 1213 | 645 | 0 | 501 |  |
| 356 | os_odette | sex_record | c40/sex | 1 | 是 | claude-haiku-5-5 | 4114 | end | 700 | 477 | 737 | 0 | 108 |  |
| 357 | os_odette | sink | c40/sink | 1 | 是 | claude-haiku-5-5 | 2805 | end | 704 | 365 | 601 | 0 | 94 |  |
| 358 | os_odette | tendency | c40/tend | 1 | 是 | claude-haiku-5-5 | 743 | end | 542 | 10 | 527 | 0 | 11 |  |
| 359 | os_odette | relate | c40/relate | 1 | 是 | claude-haiku-5-5 | 2907 | end | 449 | 250 | 634 | 0 | 104 |  |
| 360 | os_odette | sex_record | c40/sex | 2 | 是 | claude-haiku-5-5 | 3464 | end | 738 | 470 | 737 | 0 | 108 |  |
| 361 | os_odette | narrate | c40/text | 1 | 是 | claude-haiku-5-5 | 12333 | end | 1338 | 2101 | 645 | 0 | 511 |  |
| 362 | os_odette | narrate | / | 1 |  | claude-haiku-5-5 | 4732 | end | 424 | 819 | 645 | 0 | 192 |  |
| 363 | os_odette | narrate | c41/text | 1 |  | claude-haiku-5-5 | 6131 | end | 638 | 955 | 645 | 0 | 280 |  |
| 364 | os_carmen | narrate | c43/text | 1 |  | claude-haiku-5-5 | 5858 | end | 656 | 858 | 645 | 0 | 297 |  |
| 365 | os_carmen | narrate | c44/text | 1 |  | claude-haiku-5-5 | 5808 | end | 784 | 948 | 645 | 0 | 346 |  |
| 366 | os_carmen | narrate | c45/text | 1 |  | claude-haiku-5-5 | 7195 | end | 804 | 1090 | 645 | 0 | 382 |  |
| 367 | os_carmen | narrate | c46/text | 1 |  | claude-haiku-5-5 | 6685 | end | 755 | 971 | 645 | 0 | 338 |  |
| 368 | os_carmen | narrate | c47/text | 1 |  | claude-haiku-5-5 | 8067 | end | 765 | 1234 | 645 | 0 | 418 |  |
