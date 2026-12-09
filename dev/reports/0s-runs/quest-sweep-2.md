# 0s 任務巡覽 片 2 帳本

自動產生（tests/real-ai；2026-12-09T21:11:20.472Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 319 | 251697 | 332236 | 173724 | 979 | 0 | 0 | 2422.0 | 0.1931 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| org_nomad | 1 | narrate | 1646 | 0 | 0.0003 |
| org_under | 1 | narrate | 1610 | 0 | 0.0003 |
| pth_streamer | 4 | narrate | 9108 | 0 | 0.0025 |
| cp_mugi | 5 | narrate | 8838 | 0 | 0.0020 |
| fc_hizakura | 262 | narrate、reward、sex_record、sink、tendency、relate | 628814 | 0 | 0.1598 |
| fc_honey | 4 | narrate | 8667 | 0 | 0.0022 |
| fc_nora | 9 | narrate | 23834 | 0 | 0.0062 |
| fc_maids | 17 | narrate | 36731 | 0 | 0.0095 |
| bq_haruka | 4 | narrate | 10252 | 0 | 0.0030 |
| bq_min | 2 | narrate | 4933 | 0 | 0.0013 |
| bq_norashin | 4 | narrate | 10332 | 0 | 0.0030 |
| bq_hongxiao | 2 | narrate | 4297 | 0 | 0.0010 |
| os_ayame | 4 | narrate、scene_gate | 9574 | 0 | 0.0020 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | org_nomad | narrate | c1/text | 1 |  | claude-haiku-5-5 | 4067 | end | 521 | 579 | 546 | 0 | 139 |  |
| 2 | org_under | narrate | c3/text | 1 |  | claude-haiku-5-5 | 3744 | end | 521 | 543 | 546 | 0 | 205 |  |
| 3 | pth_streamer | narrate | c5/text | 1 |  | claude-haiku-5-5 | 6662 | end | 517 | 891 | 546 | 0 | 276 |  |
| 4 | pth_streamer | narrate | / | 1 |  | claude-haiku-5-5 | 5824 | end | 442 | 828 | 546 | 0 | 338 |  |
| 5 | pth_streamer | narrate | c6/text | 1 |  | claude-haiku-5-5 | 8492 | end | 779 | 1492 | 546 | 0 | 343 |  |
| 6 | pth_streamer | narrate | c7/text | 1 |  | claude-haiku-5-5 | 7262 | end | 680 | 1295 | 546 | 0 | 257 |  |
| 7 | cp_mugi | narrate | c9/text | 1 |  | claude-haiku-5-5 | 4151 | end | 632 | 671 | 546 | 0 | 151 |  |
| 8 | cp_mugi | narrate | c10/text | 1 |  | claude-haiku-5-5 | 4212 | end | 547 | 607 | 546 | 0 | 210 |  |
| 9 | cp_mugi | narrate | c11/text | 1 |  | claude-haiku-5-5 | 4247 | end | 547 | 589 | 546 | 0 | 197 |  |
| 10 | cp_mugi | narrate | c12/text | 1 |  | claude-haiku-5-5 | 4756 | end | 551 | 751 | 546 | 0 | 194 |  |
| 11 | cp_mugi | narrate | c13/text | 1 |  | claude-haiku-5-5 | 4764 | end | 551 | 662 | 546 | 0 | 223 |  |
| 12 | fc_hizakura | narrate | c1/text | 1 |  | claude-haiku-5-5 | 4745 | end | 634 | 698 | 546 | 0 | 179 |  |
| 13 | fc_hizakura | narrate | c2/text | 1 |  | claude-haiku-5-5 | 6027 | end | 708 | 894 | 546 | 0 | 282 |  |
| 14 | fc_hizakura | narrate | c3/text | 1 |  | claude-haiku-5-5 | 6638 | end | 666 | 1036 | 546 | 0 | 355 |  |
| 15 | fc_hizakura | narrate | c4/text | 1 |  | claude-haiku-5-5 | 6100 | end | 715 | 842 | 546 | 0 | 297 |  |
| 16 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7189 | end | 1014 | 1205 | 546 | 0 | 124 |  |
| 17 | fc_hizakura | narrate | c5/text | 1 |  | claude-haiku-5-5 | 7245 | end | 1891 | 1026 | 546 | 0 | 428 |  |
| 18 | fc_hizakura | narrate | c6/text | 1 |  | claude-haiku-5-5 | 4535 | end | 465 | 632 | 546 | 0 | 205 |  |
| 19 | fc_hizakura | narrate | c7/text | 1 |  | claude-haiku-5-5 | 5783 | end | 514 | 818 | 546 | 0 | 245 |  |
| 20 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 9326 | end | 794 | 1091 | 546 | 0 | 164 |  |
| 21 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7681 | end | 662 | 774 | 546 | 0 | 164 |  |
| 22 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 8526 | end | 578 | 991 | 546 | 0 | 129 |  |
| 23 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6038 | end | 514 | 1011 | 546 | 0 | 176 |  |
| 24 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6759 | end | 514 | 1105 | 546 | 0 | 138 |  |
| 25 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6138 | end | 580 | 1061 | 546 | 0 | 134 |  |
| 26 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6084 | end | 670 | 1105 | 546 | 0 | 178 |  |
| 27 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 8217 | end | 586 | 1282 | 546 | 0 | 160 |  |
| 28 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7378 | end | 594 | 1188 | 546 | 0 | 197 |  |
| 29 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 8384 | end | 696 | 1380 | 546 | 0 | 203 |  |
| 30 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 8427 | end | 606 | 1543 | 546 | 0 | 145 |  |
| 31 | fc_hizakura | narrate | c8/text | 1 |  | claude-haiku-5-5 | 6101 | end | 3036 | 688 | 546 | 0 | 578 |  |
| 32 | fc_hizakura | narrate | c9/text | 1 |  | claude-haiku-5-5 | 5201 | end | 465 | 705 | 546 | 0 | 257 |  |
| 33 | fc_hizakura | narrate | c10/text | 1 |  | claude-haiku-5-5 | 9032 | end | 514 | 1388 | 546 | 0 | 378 |  |
| 34 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 10126 | end | 862 | 1466 | 546 | 0 | 172 |  |
| 35 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 8280 | end | 704 | 937 | 546 | 0 | 164 |  |
| 36 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 9924 | end | 832 | 1426 | 546 | 0 | 174 |  |
| 37 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7682 | end | 564 | 1227 | 546 | 0 | 127 |  |
| 38 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6004 | end | 534 | 873 | 546 | 0 | 130 |  |
| 39 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6281 | end | 612 | 1136 | 546 | 0 | 141 |  |
| 40 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5997 | end | 612 | 1038 | 546 | 0 | 153 |  |
| 41 | fc_hizakura | narrate | c11/text | 1 |  | claude-haiku-5-5 | 14426 | end | 3329 | 2457 | 546 | 0 | 650 |  |
| 42 | fc_hizakura | narrate | c12/text | 1 |  | claude-haiku-5-5 | 4289 | end | 457 | 620 | 546 | 0 | 172 |  |
| 43 | fc_hizakura | narrate | c13/text | 1 |  | claude-haiku-5-5 | 6915 | end | 708 | 996 | 546 | 0 | 377 |  |
| 44 | fc_hizakura | narrate | c14/text | 1 |  | claude-haiku-5-5 | 8275 | end | 666 | 1495 | 546 | 0 | 361 |  |
| 45 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 4159 | end | 380 | 597 | 546 | 0 | 277 |  |
| 46 | fc_hizakura | narrate | c15/text | 1 |  | claude-haiku-5-5 | 5335 | end | 727 | 797 | 546 | 0 | 264 |  |
| 47 | fc_hizakura | narrate | c16/text | 1 |  | claude-haiku-5-5 | 5728 | end | 715 | 827 | 546 | 0 | 267 |  |
| 48 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 10031 | end | 750 | 1428 | 546 | 0 | 175 |  |
| 49 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 8400 | end | 594 | 1089 | 546 | 0 | 128 |  |
| 50 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 9673 | end | 832 | 1397 | 546 | 0 | 180 |  |
| 51 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6982 | end | 584 | 1234 | 546 | 0 | 199 |  |
| 52 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6361 | end | 462 | 1036 | 546 | 0 | 136 |  |
| 53 | fc_hizakura | narrate | c17/text | 1 |  | claude-haiku-5-5 | 10642 | end | 3127 | 1685 | 546 | 0 | 669 |  |
| 54 | fc_hizakura | narrate | c18/text | 1 |  | claude-haiku-5-5 | 4663 | end | 465 | 701 | 546 | 0 | 194 |  |
| 55 | fc_hizakura | narrate | c19/text | 1 |  | claude-haiku-5-5 | 6419 | end | 514 | 796 | 546 | 0 | 394 |  |
| 56 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 12310 | end | 794 | 1192 | 546 | 0 | 161 |  |
| 57 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 12843 | end | 620 | 1339 | 546 | 0 | 197 |  |
| 58 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 8810 | end | 454 | 659 | 546 | 0 | 110 |  |
| 59 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6244 | end | 736 | 1042 | 546 | 0 | 155 |  |
| 60 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6766 | end | 620 | 1190 | 546 | 0 | 139 |  |
| 61 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6394 | end | 500 | 1008 | 546 | 0 | 147 |  |
| 62 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 9459 | end | 622 | 1657 | 546 | 0 | 138 |  |
| 63 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5396 | end | 514 | 873 | 546 | 0 | 145 |  |
| 64 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6353 | end | 532 | 1035 | 546 | 0 | 127 |  |
| 65 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6726 | end | 556 | 1122 | 546 | 0 | 134 |  |
| 66 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5627 | end | 570 | 967 | 546 | 0 | 93 |  |
| 67 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 8363 | end | 740 | 1388 | 546 | 0 | 144 |  |
| 68 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6196 | end | 462 | 1010 | 546 | 0 | 122 |  |
| 69 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6239 | end | 648 | 914 | 546 | 0 | 133 |  |
| 70 | fc_hizakura | narrate | c20/text | 1 |  | claude-haiku-5-5 | 6636 | end | 3156 | 1037 | 546 | 0 | 319 |  |
| 71 | fc_hizakura | narrate | c21/text | 1 |  | claude-haiku-5-5 | 6577 | end | 465 | 1152 | 546 | 0 | 271 |  |
| 72 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7107 | end | 398 | 1244 | 546 | 0 | 357 |  |
| 73 | fc_hizakura | narrate | c22/text | 1 |  | claude-haiku-5-5 | 5395 | end | 573 | 730 | 546 | 0 | 289 |  |
| 74 | fc_hizakura | narrate | c23/text | 1 |  | claude-haiku-5-5 | 5748 | end | 514 | 794 | 546 | 0 | 237 |  |
| 75 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 11414 | end | 794 | 1363 | 546 | 0 | 153 |  |
| 76 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 9954 | end | 514 | 1120 | 546 | 0 | 187 |  |
| 77 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 10726 | end | 704 | 1335 | 546 | 0 | 141 |  |
| 78 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6080 | end | 538 | 1006 | 546 | 0 | 140 |  |
| 79 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5990 | end | 666 | 955 | 546 | 0 | 163 |  |
| 80 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5940 | end | 576 | 1085 | 546 | 0 | 191 |  |
| 81 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6197 | end | 598 | 914 | 546 | 0 | 167 |  |
| 82 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7581 | end | 558 | 1279 | 546 | 0 | 166 |  |
| 83 | fc_hizakura | narrate | c24/text | 1 |  | claude-haiku-5-5 | 9792 | end | 3071 | 1398 | 546 | 0 | 605 |  |
| 84 | fc_hizakura | narrate | c25/text | 1 |  | claude-haiku-5-5 | 5037 | end | 457 | 712 | 546 | 0 | 246 |  |
| 85 | fc_hizakura | narrate | c26/text | 1 |  | claude-haiku-5-5 | 6253 | end | 708 | 933 | 546 | 0 | 389 |  |
| 86 | fc_hizakura | narrate | c27/text | 1 |  | claude-haiku-5-5 | 6552 | end | 666 | 1000 | 546 | 0 | 366 |  |
| 87 | fc_hizakura | narrate | c28/text | 1 |  | claude-haiku-5-5 | 7715 | end | 715 | 1071 | 546 | 0 | 437 |  |
| 88 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 17141 | end | 888 | 1357 | 546 | 0 | 137 |  |
| 89 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 17191 | end | 792 | 1547 | 546 | 0 | 171 |  |
| 90 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 14537 | end | 668 | 1140 | 546 | 0 | 125 |  |
| 91 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7155 | end | 774 | 1308 | 546 | 0 | 178 |  |
| 92 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6006 | end | 636 | 1085 | 546 | 0 | 158 |  |
| 93 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 1795 | end | 564 | 188 | 546 | 0 | 155 |  |
| 94 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5906 | end | 688 | 1017 | 546 | 0 | 127 |  |
| 95 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6006 | end | 608 | 1055 | 546 | 0 | 131 |  |
| 96 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 8195 | end | 810 | 1432 | 546 | 0 | 165 |  |
| 97 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6762 | end | 668 | 1134 | 546 | 0 | 155 |  |
| 98 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6531 | end | 502 | 953 | 546 | 0 | 122 |  |
| 99 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7555 | end | 726 | 1407 | 546 | 0 | 177 |  |
| 100 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 2308 | end | 642 | 234 | 546 | 0 | 187 |  |
| 101 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5276 | end | 532 | 999 | 546 | 0 | 129 |  |
| 102 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6261 | end | 648 | 917 | 546 | 0 | 150 |  |
| 103 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6559 | end | 620 | 1155 | 546 | 0 | 176 |  |
| 104 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 9320 | end | 724 | 1532 | 546 | 0 | 166 |  |
| 105 | fc_hizakura | narrate | c29/text | 1 |  | claude-haiku-5-5 | 6346 | end | 3412 | 891 | 546 | 0 | 264 |  |
| 106 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5840 | end | 438 | 838 | 546 | 0 | 391 |  |
| 107 | fc_hizakura | narrate | c30/text | 1 |  | claude-haiku-5-5 | 6298 | end | 718 | 930 | 546 | 0 | 289 |  |
| 108 | fc_hizakura | narrate | c31/text | 1 |  | claude-haiku-5-5 | 4808 | end | 514 | 737 | 546 | 0 | 182 |  |
| 109 | fc_hizakura | narrate | c32/text | 1 |  | claude-haiku-5-5 | 5687 | end | 577 | 815 | 546 | 0 | 364 |  |
| 110 | fc_hizakura | narrate | c33/text | 1 |  | claude-haiku-5-5 | 7442 | end | 708 | 1131 | 546 | 0 | 490 |  |
| 111 | fc_hizakura | narrate | c34/text | 1 |  | claude-haiku-5-5 | 5722 | end | 666 | 872 | 546 | 0 | 268 |  |
| 112 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 3997 | end | 380 | 590 | 546 | 0 | 247 |  |
| 113 | fc_hizakura | narrate | c35/text | 1 |  | claude-haiku-5-5 | 6522 | end | 727 | 914 | 546 | 0 | 455 |  |
| 114 | fc_hizakura | narrate | c36/text | 1 |  | claude-haiku-5-5 | 6778 | end | 715 | 896 | 546 | 0 | 374 |  |
| 115 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 12076 | end | 830 | 1402 | 546 | 0 | 175 |  |
| 116 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 10174 | end | 802 | 1173 | 546 | 0 | 155 |  |
| 117 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 8993 | end | 824 | 1216 | 546 | 0 | 151 |  |
| 118 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5526 | end | 634 | 934 | 546 | 0 | 124 |  |
| 119 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5377 | end | 534 | 910 | 546 | 0 | 143 |  |
| 120 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5571 | end | 660 | 919 | 546 | 0 | 126 |  |
| 121 | fc_hizakura | narrate | c37/text | 1 |  | claude-haiku-5-5 | 9338 | end | 3456 | 1308 | 546 | 0 | 547 |  |
| 122 | fc_hizakura | narrate | c38/text | 1 |  | claude-haiku-5-5 | 5196 | end | 465 | 768 | 546 | 0 | 225 |  |
| 123 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6179 | end | 398 | 1082 | 546 | 0 | 290 |  |
| 124 | fc_hizakura | narrate | c39/text | 1 |  | claude-haiku-5-5 | 6091 | end | 585 | 970 | 546 | 0 | 246 |  |
| 125 | fc_hizakura | narrate | c40/text | 1 |  | claude-haiku-5-5 | 6832 | end | 514 | 966 | 546 | 0 | 248 |  |
| 126 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 15902 | end | 750 | 1356 | 546 | 0 | 191 |  |
| 127 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 13833 | end | 628 | 1116 | 546 | 0 | 182 |  |
| 128 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 12627 | end | 622 | 1009 | 546 | 0 | 150 |  |
| 129 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 8790 | end | 514 | 1536 | 546 | 0 | 192 |  |
| 130 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6564 | end | 598 | 982 | 546 | 0 | 136 |  |
| 131 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6847 | end | 576 | 1174 | 546 | 0 | 180 |  |
| 132 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6188 | end | 512 | 1042 | 546 | 0 | 161 |  |
| 133 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7679 | end | 514 | 1277 | 546 | 0 | 173 |  |
| 134 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5635 | end | 598 | 851 | 546 | 0 | 132 |  |
| 135 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7304 | end | 512 | 1280 | 546 | 0 | 163 |  |
| 136 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6763 | end | 514 | 1091 | 546 | 0 | 205 |  |
| 137 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 9589 | end | 644 | 1568 | 546 | 0 | 198 |  |
| 138 | fc_hizakura | narrate | c41/text | 1 |  | claude-haiku-5-5 | 9092 | end | 2930 | 1565 | 546 | 0 | 379 |  |
| 139 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7440 | end | 486 | 1242 | 546 | 0 | 308 |  |
| 140 | fc_hizakura | narrate | c42/text | 1 |  | claude-haiku-5-5 | 9407 | end | 868 | 1371 | 546 | 0 | 393 |  |
| 141 | fc_hizakura | narrate | c43/text | 1 | 是 | claude-haiku-5-5 | 9061 | end | 622 | 1280 | 546 | 0 | 598 |  |
| 142 | fc_hizakura | reward | c44/reward | 1 | 是 | claude-haiku-5-5 | 459 | end | 2345 | 9 | 0 | 0 | 12 |  |
| 143 | fc_hizakura | sex_record | c44/sex | 1 | 是 | claude-haiku-5-5 | 2831 | end | 786 | 408 | 638 | 0 | 104 |  |
| 144 | fc_hizakura | sink | c44/sink | 1 | 是 | claude-haiku-5-5 | 4624 | end | 747 | 625 | 601 | 0 | 116 |  |
| 145 | fc_hizakura | tendency | c44/tend | 1 | 是 | claude-haiku-5-5 | 1051 | end | 586 | 10 | 527 | 0 | 11 |  |
| 146 | fc_hizakura | relate | c44/relate | 1 | 是 | claude-haiku-5-5 | 2964 | end | 455 | 205 | 535 | 0 | 40 |  |
| 147 | fc_hizakura | sex_record | c44/sex | 2 | 是 | claude-haiku-5-5 | 2880 | end | 823 | 280 | 638 | 0 | 96 |  |
| 148 | fc_hizakura | narrate | c44/text | 1 | 是 | claude-haiku-5-5 | 9705 | end | 1298 | 1547 | 546 | 0 | 480 |  |
| 149 | fc_hizakura | narrate | c45/text | 1 |  | claude-haiku-5-5 | 4254 | end | 452 | 547 | 546 | 0 | 271 |  |
| 150 | fc_hizakura | narrate | c46/text | 1 |  | claude-haiku-5-5 | 6553 | end | 708 | 973 | 546 | 0 | 374 |  |
| 151 | fc_hizakura | narrate | c47/text | 1 |  | claude-haiku-5-5 | 7947 | end | 666 | 1381 | 546 | 0 | 308 |  |
| 152 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 4252 | end | 380 | 677 | 546 | 0 | 249 |  |
| 153 | fc_hizakura | narrate | c48/text | 1 |  | claude-haiku-5-5 | 6917 | end | 734 | 1049 | 546 | 0 | 371 |  |
| 154 | fc_hizakura | narrate | c49/text | 1 |  | claude-haiku-5-5 | 5942 | end | 715 | 868 | 546 | 0 | 277 |  |
| 155 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 16299 | end | 786 | 1383 | 546 | 0 | 142 |  |
| 156 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 13199 | end | 568 | 1023 | 546 | 0 | 163 |  |
| 157 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 13732 | end | 684 | 1286 | 546 | 0 | 157 |  |
| 158 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7770 | end | 514 | 1335 | 546 | 0 | 187 |  |
| 159 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 9146 | end | 732 | 1458 | 546 | 0 | 178 |  |
| 160 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5765 | end | 544 | 962 | 546 | 0 | 146 |  |
| 161 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7124 | end | 606 | 1228 | 546 | 0 | 169 |  |
| 162 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6313 | end | 544 | 1022 | 546 | 0 | 173 |  |
| 163 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7267 | end | 664 | 1281 | 546 | 0 | 188 |  |
| 164 | fc_hizakura | narrate | c50/text | 1 |  | claude-haiku-5-5 | 6526 | end | 3030 | 765 | 546 | 0 | 615 |  |
| 165 | fc_hizakura | narrate | c51/text | 1 |  | claude-haiku-5-5 | 5157 | end | 465 | 778 | 546 | 0 | 204 |  |
| 166 | fc_hizakura | narrate | c52/text | 1 |  | claude-haiku-5-5 | 6994 | end | 514 | 1014 | 546 | 0 | 277 |  |
| 167 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 14067 | end | 798 | 1394 | 546 | 0 | 181 |  |
| 168 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 10252 | end | 550 | 906 | 546 | 0 | 124 |  |
| 169 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 12658 | end | 690 | 1541 | 546 | 0 | 208 |  |
| 170 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 8610 | end | 462 | 1349 | 546 | 0 | 137 |  |
| 171 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5823 | end | 630 | 978 | 546 | 0 | 154 |  |
| 172 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5841 | end | 512 | 951 | 546 | 0 | 121 |  |
| 173 | fc_hizakura | narrate | c53/text | 1 |  | claude-haiku-5-5 | 13518 | end | 3159 | 2244 | 546 | 0 | 578 |  |
| 174 | fc_hizakura | narrate | c54/text | 1 |  | claude-haiku-5-5 | 5704 | end | 465 | 875 | 546 | 0 | 199 |  |
| 175 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5993 | end | 384 | 1015 | 546 | 0 | 259 |  |
| 176 | fc_hizakura | narrate | c55/text | 1 |  | claude-haiku-5-5 | 4627 | end | 535 | 657 | 546 | 0 | 269 |  |
| 177 | fc_hizakura | narrate | c56/text | 1 |  | claude-haiku-5-5 | 4577 | end | 514 | 635 | 546 | 0 | 173 |  |
| 178 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 10184 | end | 776 | 1305 | 546 | 0 | 176 |  |
| 179 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7356 | end | 610 | 997 | 546 | 0 | 120 |  |
| 180 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7729 | end | 662 | 1130 | 546 | 0 | 143 |  |
| 181 | fc_hizakura | narrate | c57/text | 1 |  | claude-haiku-5-5 | 8605 | end | 2251 | 1217 | 546 | 0 | 447 |  |
| 182 | fc_hizakura | narrate | c58/text | 1 |  | claude-haiku-5-5 | 4109 | end | 457 | 575 | 546 | 0 | 152 |  |
| 183 | fc_hizakura | narrate | c59/text | 1 |  | claude-haiku-5-5 | 6117 | end | 708 | 956 | 546 | 0 | 344 |  |
| 184 | fc_hizakura | narrate | c60/text | 1 |  | claude-haiku-5-5 | 5672 | end | 666 | 870 | 546 | 0 | 270 |  |
| 185 | fc_hizakura | narrate | c61/text | 1 |  | claude-haiku-5-5 | 7242 | end | 715 | 1026 | 546 | 0 | 322 |  |
| 186 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 10649 | end | 838 | 1388 | 546 | 0 | 140 |  |
| 187 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 10484 | end | 568 | 1620 | 546 | 0 | 196 |  |
| 188 | fc_hizakura | narrate | c62/text | 1 |  | claude-haiku-5-5 | 7681 | end | 2127 | 1116 | 546 | 0 | 432 |  |
| 189 | fc_hizakura | narrate | c63/text | 1 |  | claude-haiku-5-5 | 5477 | end | 465 | 861 | 546 | 0 | 219 |  |
| 190 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6176 | end | 380 | 992 | 546 | 0 | 220 |  |
| 191 | fc_hizakura | narrate | c64/text | 1 |  | claude-haiku-5-5 | 4086 | end | 533 | 602 | 546 | 0 | 118 |  |
| 192 | fc_hizakura | narrate | c65/text | 1 |  | claude-haiku-5-5 | 4739 | end | 514 | 689 | 546 | 0 | 211 |  |
| 193 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 13615 | end | 782 | 1158 | 546 | 0 | 171 |  |
| 194 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 12530 | end | 816 | 875 | 546 | 0 | 172 |  |
| 195 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 10976 | end | 764 | 1157 | 546 | 0 | 156 |  |
| 196 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7197 | end | 564 | 1187 | 546 | 0 | 139 |  |
| 197 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7178 | end | 502 | 1121 | 546 | 0 | 142 |  |
| 198 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7426 | end | 580 | 1163 | 546 | 0 | 152 |  |
| 199 | fc_hizakura | narrate | c66/text | 1 |  | claude-haiku-5-5 | 7748 | end | 3472 | 1060 | 546 | 0 | 478 |  |
| 200 | fc_hizakura | narrate | c67/text | 1 |  | claude-haiku-5-5 | 5529 | end | 465 | 842 | 546 | 0 | 194 |  |
| 201 | fc_hizakura | narrate | c68/text | 1 |  | claude-haiku-5-5 | 4620 | end | 514 | 685 | 546 | 0 | 193 |  |
| 202 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 8728 | end | 792 | 945 | 546 | 0 | 158 |  |
| 203 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 9122 | end | 922 | 1153 | 546 | 0 | 182 |  |
| 204 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6613 | end | 710 | 990 | 546 | 0 | 123 |  |
| 205 | fc_hizakura | narrate | c69/text | 1 |  | claude-haiku-5-5 | 10934 | end | 2647 | 1675 | 546 | 0 | 481 |  |
| 206 | fc_hizakura | narrate | c70/text | 1 |  | claude-haiku-5-5 | 5284 | end | 457 | 779 | 546 | 0 | 198 |  |
| 207 | fc_hizakura | narrate | c71/text | 1 |  | claude-haiku-5-5 | 6539 | end | 708 | 1024 | 546 | 0 | 486 |  |
| 208 | fc_hizakura | narrate | c72/text | 1 |  | claude-haiku-5-5 | 7224 | end | 666 | 1286 | 546 | 0 | 297 |  |
| 209 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6641 | end | 384 | 1089 | 546 | 0 | 273 |  |
| 210 | fc_hizakura | narrate | c73/text | 1 |  | claude-haiku-5-5 | 4155 | end | 730 | 660 | 546 | 0 | 182 |  |
| 211 | fc_hizakura | narrate | c74/text | 1 |  | claude-haiku-5-5 | 7672 | end | 715 | 1227 | 546 | 0 | 191 |  |
| 212 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 9733 | end | 820 | 1134 | 546 | 0 | 160 |  |
| 213 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 9571 | end | 618 | 1311 | 546 | 0 | 189 |  |
| 214 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6526 | end | 626 | 896 | 546 | 0 | 140 |  |
| 215 | fc_hizakura | narrate | c75/text | 1 |  | claude-haiku-5-5 | 10131 | end | 2267 | 1317 | 546 | 0 | 673 |  |
| 216 | fc_hizakura | narrate | c76/text | 1 |  | claude-haiku-5-5 | 5674 | end | 465 | 836 | 546 | 0 | 245 |  |
| 217 | fc_hizakura | narrate | c77/text | 1 |  | claude-haiku-5-5 | 5262 | end | 514 | 749 | 546 | 0 | 235 |  |
| 218 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 9178 | end | 878 | 1194 | 546 | 0 | 120 |  |
| 219 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 11539 | end | 792 | 1722 | 546 | 0 | 147 |  |
| 220 | fc_hizakura | narrate | c78/text | 1 |  | claude-haiku-5-5 | 9023 | end | 2569 | 1206 | 546 | 0 | 595 |  |
| 221 | fc_hizakura | narrate | c79/text | 1 |  | claude-haiku-5-5 | 4704 | end | 465 | 679 | 546 | 0 | 192 |  |
| 222 | fc_hizakura | narrate | c80/text | 1 |  | claude-haiku-5-5 | 6275 | end | 514 | 836 | 546 | 0 | 256 |  |
| 223 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 12397 | end | 880 | 962 | 546 | 0 | 162 |  |
| 224 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 9186 | end | 694 | 984 | 546 | 0 | 137 |  |
| 225 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 11253 | end | 814 | 1209 | 546 | 0 | 151 |  |
| 226 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5841 | end | 564 | 727 | 546 | 0 | 124 |  |
| 227 | fc_hizakura | narrate | c81/text | 1 |  | claude-haiku-5-5 | 6240 | end | 3070 | 872 | 546 | 0 | 320 |  |
| 228 | fc_hizakura | narrate | c82/text | 1 |  | claude-haiku-5-5 | 3329 | end | 457 | 504 | 546 | 0 | 166 |  |
| 229 | fc_hizakura | narrate | c83/text | 1 |  | claude-haiku-5-5 | 6445 | end | 708 | 1029 | 546 | 0 | 441 |  |
| 230 | fc_hizakura | narrate | c84/text | 1 |  | claude-haiku-5-5 | 8358 | end | 666 | 1232 | 546 | 0 | 540 |  |
| 231 | fc_hizakura | narrate | c85/text | 1 |  | claude-haiku-5-5 | 7864 | end | 715 | 1039 | 546 | 0 | 441 |  |
| 232 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 23168 | end | 844 | 1164 | 546 | 0 | 167 |  |
| 233 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 22065 | end | 586 | 1107 | 546 | 0 | 154 |  |
| 234 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 16739 | end | 598 | 1208 | 546 | 0 | 171 |  |
| 235 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7341 | end | 588 | 1292 | 546 | 0 | 187 |  |
| 236 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 9582 | end | 684 | 1689 | 546 | 0 | 190 |  |
| 237 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5073 | end | 514 | 874 | 546 | 0 | 114 |  |
| 238 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6828 | end | 564 | 1157 | 546 | 0 | 167 |  |
| 239 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 4818 | end | 444 | 759 | 546 | 0 | 111 |  |
| 240 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5099 | end | 684 | 920 | 546 | 0 | 119 |  |
| 241 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7144 | end | 512 | 1065 | 546 | 0 | 145 |  |
| 242 | fc_hizakura | narrate | c86/text | 1 |  | claude-haiku-5-5 | 6535 | end | 3158 | 901 | 546 | 0 | 330 |  |
| 243 | fc_hizakura | narrate | c87/text | 1 |  | claude-haiku-5-5 | 4908 | end | 465 | 761 | 546 | 0 | 246 |  |
| 244 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5840 | end | 398 | 1031 | 546 | 0 | 305 |  |
| 245 | fc_hizakura | narrate | c88/text | 1 |  | claude-haiku-5-5 | 3890 | end | 471 | 556 | 546 | 0 | 101 |  |
| 246 | fc_hizakura | narrate | c89/text | 1 |  | claude-haiku-5-5 | 6528 | end | 514 | 1039 | 546 | 0 | 223 |  |
| 247 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 17816 | end | 732 | 1135 | 546 | 0 | 127 |  |
| 248 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 17108 | end | 568 | 1063 | 546 | 0 | 177 |  |
| 249 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 17640 | end | 728 | 1547 | 546 | 0 | 183 |  |
| 250 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7628 | end | 584 | 1102 | 546 | 0 | 167 |  |
| 251 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5814 | end | 462 | 898 | 546 | 0 | 127 |  |
| 252 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7344 | end | 648 | 1213 | 546 | 0 | 151 |  |
| 253 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5077 | end | 562 | 845 | 546 | 0 | 135 |  |
| 254 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 5985 | end | 582 | 1004 | 546 | 0 | 139 |  |
| 255 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 1456 | end | 504 | 138 | 546 | 0 | 121 |  |
| 256 | fc_hizakura | narrate | c90/text | 1 |  | claude-haiku-5-5 | 11884 | end | 3225 | 1613 | 546 | 0 | 732 |  |
| 257 | fc_hizakura | narrate | c91/text | 1 |  | claude-haiku-5-5 | 5222 | end | 465 | 717 | 546 | 0 | 237 |  |
| 258 | fc_hizakura | narrate | c92/text | 1 |  | claude-haiku-5-5 | 7966 | end | 514 | 1231 | 546 | 0 | 293 |  |
| 259 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 23666 | end | 776 | 1047 | 546 | 0 | 159 |  |
| 260 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 23196 | end | 578 | 1102 | 546 | 0 | 158 |  |
| 261 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 20780 | end | 666 | 1022 | 546 | 0 | 190 |  |
| 262 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7728 | end | 532 | 1257 | 546 | 0 | 125 |  |
| 263 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6606 | end | 514 | 1257 | 546 | 0 | 144 |  |
| 264 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7442 | end | 514 | 1211 | 546 | 0 | 184 |  |
| 265 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6953 | end | 642 | 1156 | 546 | 0 | 156 |  |
| 266 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 4849 | end | 512 | 742 | 546 | 0 | 139 |  |
| 267 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 4699 | end | 524 | 766 | 546 | 0 | 123 |  |
| 268 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 2705 | end | 578 | 306 | 546 | 0 | 289 |  |
| 269 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 6900 | end | 514 | 1195 | 546 | 0 | 160 |  |
| 270 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7581 | end | 642 | 1174 | 546 | 0 | 158 |  |
| 271 | fc_hizakura | narrate | / | 1 |  | claude-haiku-5-5 | 7004 | end | 558 | 1117 | 546 | 0 | 150 |  |
| 272 | fc_hizakura | narrate | c93/text | 1 |  | claude-haiku-5-5 | 9183 | end | 3059 | 1246 | 546 | 0 | 577 |  |
| 273 | fc_hizakura | narrate | c94/text | 1 |  | claude-haiku-5-5 | 3673 | end | 457 | 563 | 546 | 0 | 118 |  |
| 274 | fc_honey | narrate | c1/text | 1 |  | claude-haiku-5-5 | 6287 | end | 628 | 780 | 546 | 0 | 361 |  |
| 275 | fc_honey | narrate | / | 1 |  | claude-haiku-5-5 | 5965 | end | 500 | 964 | 546 | 0 | 326 |  |
| 276 | fc_honey | narrate | c2/text | 1 |  | claude-haiku-5-5 | 6234 | end | 669 | 935 | 546 | 0 | 323 |  |
| 277 | fc_honey | narrate | c3/text | 1 |  | claude-haiku-5-5 | 8283 | end | 755 | 1252 | 546 | 0 | 274 |  |
| 278 | fc_nora | narrate | c5/text | 1 |  | claude-haiku-5-5 | 4068 | end | 521 | 596 | 546 | 0 | 213 |  |
| 279 | fc_nora | narrate | c6/text | 1 |  | claude-haiku-5-5 | 6796 | end | 790 | 970 | 546 | 0 | 337 |  |
| 280 | fc_nora | narrate | c7/text | 1 |  | claude-haiku-5-5 | 8190 | end | 794 | 1382 | 546 | 0 | 232 |  |
| 281 | fc_nora | narrate | c8/text | 1 |  | claude-haiku-5-5 | 8139 | end | 752 | 1207 | 546 | 0 | 489 |  |
| 282 | fc_nora | narrate | c9/text | 1 |  | claude-haiku-5-5 | 5787 | end | 700 | 910 | 546 | 0 | 269 |  |
| 283 | fc_nora | narrate | / | 1 |  | claude-haiku-5-5 | 11430 | end | 754 | 1639 | 546 | 0 | 173 |  |
| 284 | fc_nora | narrate | / | 1 |  | claude-haiku-5-5 | 6877 | end | 684 | 919 | 546 | 0 | 157 |  |
| 285 | fc_nora | narrate | / | 1 |  | claude-haiku-5-5 | 10914 | end | 852 | 1808 | 546 | 0 | 181 |  |
| 286 | fc_nora | narrate | c10/text | 1 |  | claude-haiku-5-5 | 7837 | end | 2498 | 1144 | 546 | 0 | 276 |  |
| 287 | fc_maids | narrate | c11/text | 1 |  | claude-haiku-5-5 | 7739 | end | 644 | 1075 | 546 | 0 | 436 |  |
| 288 | fc_maids | narrate | c12/text | 1 |  | claude-haiku-5-5 | 7156 | end | 712 | 1043 | 546 | 0 | 390 |  |
| 289 | fc_maids | narrate | c13/text | 1 |  | claude-haiku-5-5 | 8057 | end | 666 | 1010 | 546 | 0 | 368 |  |
| 290 | fc_maids | narrate | c14/text | 1 |  | claude-haiku-5-5 | 6230 | end | 715 | 883 | 546 | 0 | 280 |  |
| 291 | fc_maids | narrate | c15/text | 1 |  | claude-haiku-5-5 | 3059 | end | 457 | 449 | 546 | 0 | 104 |  |
| 292 | fc_maids | narrate | c16/text | 1 |  | claude-haiku-5-5 | 6464 | end | 712 | 962 | 546 | 0 | 409 |  |
| 293 | fc_maids | narrate | c17/text | 1 |  | claude-haiku-5-5 | 5971 | end | 666 | 870 | 546 | 0 | 335 |  |
| 294 | fc_maids | narrate | c18/text | 1 |  | claude-haiku-5-5 | 6798 | end | 715 | 1000 | 546 | 0 | 275 |  |
| 295 | fc_maids | narrate | c19/text | 1 |  | claude-haiku-5-5 | 4059 | end | 457 | 591 | 546 | 0 | 121 |  |
| 296 | fc_maids | narrate | c20/text | 1 |  | claude-haiku-5-5 | 9472 | end | 712 | 1693 | 546 | 0 | 429 |  |
| 297 | fc_maids | narrate | c21/text | 1 |  | claude-haiku-5-5 | 7066 | end | 666 | 1106 | 546 | 0 | 347 |  |
| 298 | fc_maids | narrate | c22/text | 1 |  | claude-haiku-5-5 | 8623 | end | 715 | 1216 | 546 | 0 | 258 |  |
| 299 | fc_maids | narrate | c23/text | 1 |  | claude-haiku-5-5 | 4315 | end | 457 | 610 | 546 | 0 | 209 |  |
| 300 | fc_maids | narrate | c24/text | 1 |  | claude-haiku-5-5 | 6276 | end | 712 | 1045 | 546 | 0 | 237 |  |
| 301 | fc_maids | narrate | c25/text | 1 |  | claude-haiku-5-5 | 7697 | end | 666 | 1177 | 546 | 0 | 599 |  |
| 302 | fc_maids | narrate | c26/text | 1 |  | claude-haiku-5-5 | 8529 | end | 715 | 1050 | 546 | 0 | 220 |  |
| 303 | fc_maids | narrate | c27/text | 1 |  | claude-haiku-5-5 | 5047 | end | 457 | 825 | 546 | 0 | 193 |  |
| 304 | bq_haruka | narrate | c1/text | 1 |  | claude-haiku-5-5 | 6626 | end | 558 | 964 | 546 | 0 | 330 |  |
| 305 | bq_haruka | narrate | / | 1 |  | claude-haiku-5-5 | 6818 | end | 442 | 1130 | 546 | 0 | 280 |  |
| 306 | bq_haruka | narrate | c2/text | 1 |  | claude-haiku-5-5 | 9515 | end | 787 | 875 | 546 | 0 | 348 |  |
| 307 | bq_haruka | narrate | c3/text | 1 |  | claude-haiku-5-5 | 15091 | end | 831 | 2481 | 546 | 0 | 604 |  |
| 308 | bq_min | narrate | c4/text | 1 |  | claude-haiku-5-5 | 8547 | end | 734 | 1203 | 546 | 0 | 221 |  |
| 309 | bq_min | narrate | c5/text | 1 |  | claude-haiku-5-5 | 6906 | end | 879 | 1025 | 546 | 0 | 289 |  |
| 310 | bq_norashin | narrate | c6/text | 1 |  | claude-haiku-5-5 | 5491 | end | 630 | 819 | 546 | 0 | 242 |  |
| 311 | bq_norashin | narrate | c7/text | 1 |  | claude-haiku-5-5 | 7851 | end | 633 | 1411 | 546 | 0 | 306 |  |
| 312 | bq_norashin | narrate | c8/text | 1 |  | claude-haiku-5-5 | 7480 | end | 629 | 1161 | 546 | 0 | 259 |  |
| 313 | bq_norashin | narrate | c9/text | 1 |  | claude-haiku-5-5 | 12268 | end | 824 | 2041 | 546 | 0 | 446 |  |
| 314 | bq_hongxiao | narrate | c11/text | 1 |  | claude-haiku-5-5 | 4903 | end | 558 | 765 | 546 | 0 | 202 |  |
| 315 | bq_hongxiao | narrate | c12/text | 1 |  | claude-haiku-5-5 | 6167 | end | 918 | 964 | 546 | 0 | 280 |  |
| 316 | os_ayame | narrate | c13/text | 1 |  | claude-haiku-5-5 | 5760 | end | 609 | 766 | 546 | 0 | 307 |  |
| 317 | os_ayame | narrate | c14/text | 1 |  | claude-haiku-5-5 | 7022 | end | 728 | 1117 | 546 | 0 | 246 |  |
| 318 | os_ayame | scene_gate | c15/gate | 1 | 是 | claude-haiku-5-5 | 3575 | end | 1087 | 442 | 0 | 979 | 131 |  |
| 319 | os_ayame | scene_gate | c15/gate | 2 | 是 | claude-haiku-5-5 | 4476 | end | 1136 | 639 | 979 | 0 | 118 |  |
