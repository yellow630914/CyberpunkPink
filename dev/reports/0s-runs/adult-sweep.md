# 0s 成人互動巡覽帳本

自動產生（tests/real-ai；2026-12-10T04:30:18.346Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 48 | 64276 | 31615 | 28147 | 2049 | 0 | 0 | 220.8 | 0.0228 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| 第 1 輪：flirt | 8 | narrate、flavor_roster、judge、reward、relate | 21042 | 0 | 0.0048 |
| 第 2 輪：mutual | 6 | sex_record、sink、tendency、relate、narrate | 15051 | 0 | 0.0026 |
| 第 3 輪：trade | 7 | reward、sex_record、sink、tendency、relate、narrate | 18157 | 0 | 0.0030 |
| 第 4 輪：work | 7 | reward、sex_record、sink、tendency、relate、narrate | 19055 | 0 | 0.0029 |
| 第 5 輪：contract | 6 | sex_record、sink、tendency、relate、narrate | 14201 | 0 | 0.0024 |
| 第 6 輪：trio | 8 | narrate、flavor_roster、sex_record、sink、tendency、relate | 24100 | 0 | 0.0047 |
| 第 7 輪：mutual_simple | 6 | sex_record、sink、tendency、relate、narrate | 14481 | 0 | 0.0024 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 第 1 輪：flirt | narrate | c1/text | 1 |  | claude-haiku-5-5 | 8918 | end | 727 | 1471 | 738 | 0 | 404 |  |
| 2 | 第 1 輪：flirt | narrate | c2/text | 1 |  | claude-haiku-5-5 | 7148 | end | 658 | 1182 | 738 | 0 | 212 |  |
| 3 | 第 1 輪：flirt | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7121 | end | 1214 | 1204 | 0 | 682 | 400 |  |
| 4 | 第 1 輪：flirt | judge | c3/judge | 1 |  | claude-haiku-5-5 | 4040 | end | 527 | 638 | 0 | 669 | 199 |  |
| 5 | 第 1 輪：flirt | judge | c3/judge | 2 |  | claude-haiku-5-5 | 1302 | end | 607 | 143 | 669 | 0 | 187 |  |
| 6 | 第 1 輪：flirt | reward | c3/reward | 1 |  | claude-haiku-5-5 | 4060 | end | 3498 | 510 | 0 | 0 | 196 |  |
| 7 | 第 1 輪：flirt | relate | c3/relate | 1 |  | claude-haiku-5-5 | 4081 | end | 466 | 508 | 0 | 698 | 97 |  |
| 8 | 第 1 輪：flirt | narrate | c3/text | 1 |  | claude-haiku-5-5 | 8819 | end | 1245 | 1512 | 738 | 0 | 417 |  |
| 9 | 第 2 輪：mutual | sex_record | c4/sex | 1 | 是 | claude-haiku-5-5 | 3847 | end | 1326 | 410 | 737 | 0 | 110 |  |
| 10 | 第 2 輪：mutual | sink | c4/sink | 1 | 是 | claude-haiku-5-5 | 2166 | end | 1225 | 227 | 601 | 0 | 85 |  |
| 11 | 第 2 輪：mutual | tendency | c4/tend | 1 | 是 | claude-haiku-5-5 | 889 | end | 1060 | 10 | 527 | 0 | 11 |  |
| 12 | 第 2 輪：mutual | relate | c4/relate | 1 | 是 | claude-haiku-5-5 | 3826 | end | 496 | 366 | 634 | 0 | 117 |  |
| 13 | 第 2 輪：mutual | sex_record | c4/sex | 2 | 是 | claude-haiku-5-5 | 3163 | end | 1364 | 339 | 737 | 0 | 111 |  |
| 14 | 第 2 輪：mutual | narrate | c4/text | 1 | 是 | claude-haiku-5-5 | 13596 | end | 2065 | 2189 | 738 | 0 | 706 |  |
| 15 | 第 3 輪：trade | reward | c5/reward | 1 | 是 | claude-haiku-5-5 | 2737 | end | 3575 | 206 | 0 | 0 | 15 |  |
| 16 | 第 3 輪：trade | sex_record | c5/sex | 1 | 是 | claude-haiku-5-5 | 3361 | end | 1118 | 414 | 737 | 0 | 94 |  |
| 17 | 第 3 輪：trade | sink | c5/sink | 1 | 是 | claude-haiku-5-5 | 3980 | end | 1111 | 596 | 601 | 0 | 133 |  |
| 18 | 第 3 輪：trade | tendency | c5/tend | 1 | 是 | claude-haiku-5-5 | 942 | end | 950 | 10 | 527 | 0 | 11 |  |
| 19 | 第 3 輪：trade | relate | c5/relate | 1 | 是 | claude-haiku-5-5 | 2076 | end | 483 | 151 | 634 | 0 | 49 |  |
| 20 | 第 3 輪：trade | sex_record | c5/sex | 2 | 是 | claude-haiku-5-5 | 2860 | end | 1159 | 90 | 737 | 0 | 112 |  |
| 21 | 第 3 輪：trade | narrate | c5/text | 1 | 是 | claude-haiku-5-5 | 13005 | end | 1861 | 2459 | 738 | 0 | 686 |  |
| 22 | 第 4 輪：work | reward | c6/reward | 1 | 是 | claude-haiku-5-5 | 2175 | end | 3577 | 163 | 0 | 0 | 15 |  |
| 23 | 第 4 輪：work | sex_record | c6/sex | 1 | 是 | claude-haiku-5-5 | 2860 | end | 1374 | 425 | 737 | 0 | 97 |  |
| 24 | 第 4 輪：work | sink | c6/sink | 1 | 是 | claude-haiku-5-5 | 4424 | end | 1394 | 603 | 601 | 0 | 115 |  |
| 25 | 第 4 輪：work | tendency | c6/tend | 1 | 是 | claude-haiku-5-5 | 1007 | end | 1234 | 10 | 527 | 0 | 11 |  |
| 26 | 第 4 輪：work | relate | c6/relate | 1 | 是 | claude-haiku-5-5 | 637 | end | 487 | 31 | 634 | 0 | 49 |  |
| 27 | 第 4 輪：work | sex_record | c6/sex | 2 | 是 | claude-haiku-5-5 | 3190 | end | 1415 | 544 | 737 | 0 | 107 |  |
| 28 | 第 4 輪：work | narrate | c6/text | 1 | 是 | claude-haiku-5-5 | 10652 | end | 2177 | 1647 | 738 | 0 | 619 |  |
| 29 | 第 5 輪：contract | sex_record | c7/sex | 1 | 是 | claude-haiku-5-5 | 2991 | end | 1146 | 326 | 737 | 0 | 100 |  |
| 30 | 第 5 輪：contract | sink | c7/sink | 1 | 是 | claude-haiku-5-5 | 3955 | end | 1136 | 462 | 601 | 0 | 139 |  |
| 31 | 第 5 輪：contract | tendency | c7/tend | 1 | 是 | claude-haiku-5-5 | 695 | end | 976 | 10 | 527 | 0 | 11 |  |
| 32 | 第 5 輪：contract | relate | c7/relate | 1 | 是 | claude-haiku-5-5 | 3247 | end | 483 | 259 | 634 | 0 | 112 |  |
| 33 | 第 5 輪：contract | sex_record | c7/sex | 2 | 是 | claude-haiku-5-5 | 3506 | end | 1187 | 480 | 737 | 0 | 110 |  |
| 34 | 第 5 輪：contract | narrate | c7/text | 1 | 是 | claude-haiku-5-5 | 11052 | end | 1875 | 1887 | 738 | 0 | 493 |  |
| 35 | 第 6 輪：trio | narrate | c8/text | 1 |  | claude-haiku-5-5 | 6912 | end | 670 | 1026 | 738 | 0 | 319 |  |
| 36 | 第 6 輪：trio | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8842 | end | 1195 | 1524 | 682 | 0 | 406 |  |
| 37 | 第 6 輪：trio | sex_record | c9/sex | 1 | 是 | claude-haiku-5-5 | 4588 | end | 1712 | 767 | 737 | 0 | 211 |  |
| 38 | 第 6 輪：trio | sink | c9/sink | 1 | 是 | claude-haiku-5-5 | 1501 | end | 1659 | 116 | 601 | 0 | 119 |  |
| 39 | 第 6 輪：trio | tendency | c9/tend | 1 | 是 | claude-haiku-5-5 | 755 | end | 1448 | 10 | 527 | 0 | 11 |  |
| 40 | 第 6 輪：trio | relate | c9/relate | 1 | 是 | claude-haiku-5-5 | 682 | end | 674 | 53 | 634 | 0 | 87 |  |
| 41 | 第 6 輪：trio | sex_record | c9/sex | 2 | 是 | claude-haiku-5-5 | 4055 | end | 1774 | 577 | 737 | 0 | 204 |  |
| 42 | 第 6 輪：trio | narrate | c9/text | 1 | 是 | claude-haiku-5-5 | 14823 | end | 2693 | 2808 | 738 | 0 | 738 |  |
| 43 | 第 7 輪：mutual_simple | sex_record | c10/sex | 1 | 是 | claude-haiku-5-5 | 3231 | end | 1215 | 375 | 737 | 0 | 98 |  |
| 44 | 第 7 輪：mutual_simple | sink | c10/sink | 1 | 是 | claude-haiku-5-5 | 4543 | end | 1210 | 328 | 601 | 0 | 127 |  |
| 45 | 第 7 輪：mutual_simple | tendency | c10/tend | 1 | 是 | claude-haiku-5-5 | 642 | end | 1043 | 10 | 527 | 0 | 11 |  |
| 46 | 第 7 輪：mutual_simple | relate | c10/relate | 1 | 是 | claude-haiku-5-5 | 2122 | end | 524 | 161 | 634 | 0 | 49 |  |
| 47 | 第 7 輪：mutual_simple | sex_record | c10/sex | 2 | 是 | claude-haiku-5-5 | 3127 | end | 1256 | 389 | 737 | 0 | 123 |  |
| 48 | 第 7 輪：mutual_simple | narrate | c10/text | 1 | 是 | claude-haiku-5-5 | 12616 | end | 2007 | 1989 | 738 | 0 | 707 |  |
