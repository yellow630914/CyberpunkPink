# 0s 成人互動巡覽帳本

自動產生（tests/real-ai；2026-12-10T06:27:08.055Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 47 | 61555 | 30219 | 30199 | 0 | 0 | 0 | 211.7 | 0.0216 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| 第 1 輪：flirt | 8 | narrate、flavor_roster、judge、reward、relate | 21609 | 0 | 0.0046 |
| 第 2 輪：mutual | 6 | sex_record、sink、tendency、relate、narrate | 13823 | 0 | 0.0021 |
| 第 3 輪：trade | 7 | reward、sex_record、sink、tendency、relate、narrate | 17600 | 0 | 0.0028 |
| 第 4 輪：work | 7 | reward、sex_record、sink、tendency、relate、narrate | 19004 | 0 | 0.0029 |
| 第 5 輪：contract | 6 | sex_record、sink、tendency、relate、narrate | 14117 | 0 | 0.0024 |
| 第 6 輪：trio | 8 | narrate、flavor_roster、sex_record、sink、tendency、relate | 24328 | 0 | 0.0048 |
| 第 7 輪：mutual_simple | 5 | sex_record、sink、tendency、relate、narrate | 11492 | 0 | 0.0021 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 第 1 輪：flirt | narrate | c1/text | 1 |  | claude-haiku-5-5 | 6287 | end | 727 | 879 | 812 | 0 | 354 |  |
| 2 | 第 1 輪：flirt | narrate | c2/text | 1 |  | claude-haiku-5-5 | 8183 | end | 658 | 1271 | 812 | 0 | 549 |  |
| 3 | 第 1 輪：flirt | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8379 | end | 1214 | 1236 | 682 | 0 | 377 |  |
| 4 | 第 1 輪：flirt | judge | c3/judge | 1 |  | claude-haiku-5-5 | 3997 | end | 527 | 593 | 669 | 0 | 203 |  |
| 5 | 第 1 輪：flirt | judge | c3/judge | 2 |  | claude-haiku-5-5 | 3545 | end | 607 | 495 | 669 | 0 | 229 |  |
| 6 | 第 1 輪：flirt | reward | c3/reward | 1 |  | claude-haiku-5-5 | 3730 | end | 3594 | 517 | 0 | 0 | 183 |  |
| 7 | 第 1 輪：flirt | relate | c3/relate | 1 |  | claude-haiku-5-5 | 4345 | end | 562 | 605 | 698 | 0 | 138 |  |
| 8 | 第 1 輪：flirt | narrate | c3/text | 1 |  | claude-haiku-5-5 | 9601 | end | 1327 | 1643 | 812 | 0 | 353 |  |
| 9 | 第 2 輪：mutual | sex_record | c4/sex | 1 | 是 | claude-haiku-5-5 | 3849 | end | 1260 | 488 | 737 | 0 | 98 |  |
| 10 | 第 2 輪：mutual | sink | c4/sink | 1 | 是 | claude-haiku-5-5 | 3580 | end | 1149 | 412 | 601 | 0 | 129 |  |
| 11 | 第 2 輪：mutual | tendency | c4/tend | 1 | 是 | claude-haiku-5-5 | 692 | end | 984 | 10 | 527 | 0 | 11 |  |
| 12 | 第 2 輪：mutual | relate | c4/relate | 1 | 是 | claude-haiku-5-5 | 2280 | end | 496 | 244 | 634 | 0 | 122 |  |
| 13 | 第 2 輪：mutual | sex_record | c4/sex | 2 | 是 | claude-haiku-5-5 | 1450 | end | 1301 | 91 | 737 | 0 | 113 |  |
| 14 | 第 2 輪：mutual | narrate | c4/text | 1 | 是 | claude-haiku-5-5 | 8451 | end | 1993 | 1347 | 812 | 0 | 521 |  |
| 15 | 第 3 輪：trade | reward | c5/reward | 1 | 是 | claude-haiku-5-5 | 1999 | end | 3575 | 154 | 0 | 0 | 15 |  |
| 16 | 第 3 輪：trade | sex_record | c5/sex | 1 | 是 | claude-haiku-5-5 | 1401 | end | 1106 | 78 | 737 | 0 | 96 |  |
| 17 | 第 3 輪：trade | sink | c5/sink | 1 | 是 | claude-haiku-5-5 | 7231 | end | 1101 | 490 | 601 | 0 | 116 |  |
| 18 | 第 3 輪：trade | tendency | c5/tend | 1 | 是 | claude-haiku-5-5 | 720 | end | 940 | 10 | 527 | 0 | 11 |  |
| 19 | 第 3 輪：trade | relate | c5/relate | 1 | 是 | claude-haiku-5-5 | 2200 | end | 483 | 159 | 634 | 0 | 49 |  |
| 20 | 第 3 輪：trade | sex_record | c5/sex | 2 | 是 | claude-haiku-5-5 | 3528 | end | 1147 | 385 | 737 | 0 | 112 |  |
| 21 | 第 3 輪：trade | narrate | c5/text | 1 | 是 | claude-haiku-5-5 | 11958 | end | 1731 | 2193 | 812 | 0 | 495 |  |
| 22 | 第 4 輪：work | reward | c6/reward | 1 | 是 | claude-haiku-5-5 | 2137 | end | 3577 | 162 | 0 | 0 | 15 |  |
| 23 | 第 4 輪：work | sex_record | c6/sex | 1 | 是 | claude-haiku-5-5 | 3799 | end | 1374 | 601 | 737 | 0 | 97 |  |
| 24 | 第 4 輪：work | sink | c6/sink | 1 | 是 | claude-haiku-5-5 | 4492 | end | 1394 | 588 | 601 | 0 | 111 |  |
| 25 | 第 4 輪：work | tendency | c6/tend | 1 | 是 | claude-haiku-5-5 | 1047 | end | 1234 | 10 | 527 | 0 | 11 |  |
| 26 | 第 4 輪：work | relate | c6/relate | 1 | 是 | claude-haiku-5-5 | 615 | end | 487 | 31 | 634 | 0 | 49 |  |
| 27 | 第 4 輪：work | sex_record | c6/sex | 2 | 是 | claude-haiku-5-5 | 3470 | end | 1415 | 490 | 737 | 0 | 104 |  |
| 28 | 第 4 輪：work | narrate | c6/text | 1 | 是 | claude-haiku-5-5 | 8756 | end | 2167 | 1426 | 812 | 0 | 582 |  |
| 29 | 第 5 輪：contract | sex_record | c7/sex | 1 | 是 | claude-haiku-5-5 | 3396 | end | 1124 | 416 | 737 | 0 | 94 |  |
| 30 | 第 5 輪：contract | sink | c7/sink | 1 | 是 | claude-haiku-5-5 | 3947 | end | 1142 | 553 | 601 | 0 | 123 |  |
| 31 | 第 5 輪：contract | tendency | c7/tend | 1 | 是 | claude-haiku-5-5 | 1087 | end | 982 | 10 | 527 | 0 | 11 |  |
| 32 | 第 5 輪：contract | relate | c7/relate | 1 | 是 | claude-haiku-5-5 | 3297 | end | 483 | 274 | 634 | 0 | 49 |  |
| 33 | 第 5 輪：contract | sex_record | c7/sex | 2 | 是 | claude-haiku-5-5 | 3922 | end | 1165 | 452 | 737 | 0 | 118 |  |
| 34 | 第 5 輪：contract | narrate | c7/text | 1 | 是 | claude-haiku-5-5 | 9914 | end | 1877 | 1591 | 812 | 0 | 613 |  |
| 35 | 第 6 輪：trio | narrate | c8/text | 1 |  | claude-haiku-5-5 | 8436 | end | 670 | 1358 | 812 | 0 | 400 |  |
| 36 | 第 6 輪：trio | flavor_roster | / | 1 |  | claude-haiku-5-5 | 5967 | end | 1195 | 1065 | 682 | 0 | 274 |  |
| 37 | 第 6 輪：trio | sex_record | c9/sex | 1 | 是 | claude-haiku-5-5 | 3891 | end | 1712 | 605 | 737 | 0 | 185 |  |
| 38 | 第 6 輪：trio | sink | c9/sink | 1 | 是 | claude-haiku-5-5 | 1293 | end | 1659 | 127 | 601 | 0 | 126 |  |
| 39 | 第 6 輪：trio | tendency | c9/tend | 1 | 是 | claude-haiku-5-5 | 752 | end | 1448 | 10 | 527 | 0 | 11 |  |
| 40 | 第 6 輪：trio | relate | c9/relate | 1 | 是 | claude-haiku-5-5 | 789 | end | 674 | 53 | 634 | 0 | 87 |  |
| 41 | 第 6 輪：trio | sex_record | c9/sex | 2 | 是 | claude-haiku-5-5 | 4250 | end | 1804 | 618 | 737 | 0 | 212 |  |
| 42 | 第 6 輪：trio | narrate | c9/text | 1 | 是 | claude-haiku-5-5 | 17882 | end | 2453 | 3335 | 812 | 0 | 912 |  |
| 43 | 第 7 輪：mutual_simple | sex_record | c10/sex | 1 | 是 | claude-haiku-5-5 | 3777 | end | 981 | 543 | 737 | 0 | 114 |  |
| 44 | 第 7 輪：mutual_simple | sink | c10/sink | 1 | 是 | claude-haiku-5-5 | 2614 | end | 976 | 259 | 601 | 0 | 100 |  |
| 45 | 第 7 輪：mutual_simple | tendency | c10/tend | 1 | 是 | claude-haiku-5-5 | 633 | end | 809 | 10 | 527 | 0 | 11 |  |
| 46 | 第 7 輪：mutual_simple | relate | c10/relate | 1 | 是 | claude-haiku-5-5 | 587 | end | 504 | 31 | 634 | 0 | 49 |  |
| 47 | 第 7 輪：mutual_simple | narrate | c10/text | 1 | 是 | claude-haiku-5-5 | 13579 | end | 1767 | 2301 | 812 | 0 | 700 |  |
