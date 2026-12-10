# 0s 成人互動巡覽帳本

自動產生（tests/real-ai；2026-12-10T06:46:11.111Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 74 | 130699 | 38197 | 49099 | 698 | 0 | 0 | 279.2 | 0.0327 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| 第 1 輪：flirt | 8 | narrate、flavor_roster、judge、reward、relate | 20910 | 0 | 0.0040 |
| 第 2 輪：mutual | 10 | scene_talk、scene_turn、sex_record、sink、tendency、relate、narrate | 24421 | 0 | 0.0032 |
| 第 3 輪：trade | 11 | scene_talk、scene_turn、reward、sex_record、sink、tendency、relate、narrate | 30527 | 0 | 0.0048 |
| 第 4 輪：work | 14 | scene_talk、scene_turn、reward、sex_record、sink、tendency、relate、narrate | 44688 | 0 | 0.0067 |
| 第 5 輪：contract | 11 | scene_talk、scene_turn、sex_record、sink、tendency、relate、narrate | 27523 | 0 | 0.0038 |
| 第 6 輪：trio | 20 | narrate、flavor_roster、scene_talk、scene_turn、sex_record、sink、tendency、relate | 70624 | 0 | 0.0102 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 第 1 輪：flirt | narrate | c1/text | 1 |  | claude-haiku-5-5 | 6590 | end | 727 | 978 | 812 | 0 | 334 |  |
| 2 | 第 1 輪：flirt | narrate | c2/text | 1 |  | claude-haiku-5-5 | 8853 | end | 658 | 1568 | 812 | 0 | 348 |  |
| 3 | 第 1 輪：flirt | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3364 | end | 1214 | 445 | 682 | 0 | 395 |  |
| 4 | 第 1 輪：flirt | flavor_roster | / | 2 |  | claude-haiku-5-5 | 3524 | end | 1243 | 371 | 682 | 0 | 348 |  |
| 5 | 第 1 輪：flirt | judge | c3/judge | 1 |  | claude-haiku-5-5 | 4334 | end | 527 | 580 | 669 | 0 | 266 |  |
| 6 | 第 1 輪：flirt | reward | c3/reward | 1 |  | claude-haiku-5-5 | 3421 | end | 3612 | 464 | 0 | 0 | 179 |  |
| 7 | 第 1 輪：flirt | relate | c3/relate | 1 |  | claude-haiku-5-5 | 2849 | end | 580 | 269 | 0 | 698 | 110 |  |
| 8 | 第 1 輪：flirt | narrate | c3/text | 1 |  | claude-haiku-5-5 | 7650 | end | 1343 | 1164 | 812 | 0 | 413 |  |
| 9 | 第 2 輪：mutual | scene_talk | c4/talk | 1 | 是 | claude-haiku-5-5 | 3063 | end | 520 | 274 | 516 | 0 | 83 |  |
| 10 | 第 2 輪：mutual | scene_turn | c5/t1 | 1 | 是 | claude-haiku-5-5 | 3657 | end | 2866 | 563 | 960 | 0 | 193 |  |
| 11 | 第 2 輪：mutual | scene_talk | c5/k1 | 1 | 是 | claude-haiku-5-5 | 2758 | end | 553 | 251 | 516 | 0 | 81 |  |
| 12 | 第 2 輪：mutual | scene_turn | c6/t1 | 1 | 是 | claude-haiku-5-5 | 1454 | end | 3488 | 79 | 960 | 0 | 86 |  |
| 13 | 第 2 輪：mutual | scene_talk | c6/k1 | 1 | 是 | claude-haiku-5-5 | 2043 | end | 545 | 211 | 516 | 0 | 63 |  |
| 14 | 第 2 輪：mutual | sex_record | c7/sex | 1 | 是 | claude-haiku-5-5 | 3897 | end | 1354 | 552 | 737 | 0 | 104 |  |
| 15 | 第 2 輪：mutual | sink | c7/sink | 1 | 是 | claude-haiku-5-5 | 1123 | end | 1243 | 99 | 601 | 0 | 107 |  |
| 16 | 第 2 輪：mutual | tendency | c7/tend | 1 | 是 | claude-haiku-5-5 | 1049 | end | 1078 | 10 | 527 | 0 | 11 |  |
| 17 | 第 2 輪：mutual | relate | c7/relate | 1 | 是 | claude-haiku-5-5 | 2250 | end | 496 | 174 | 634 | 0 | 49 |  |
| 18 | 第 2 輪：mutual | narrate | c7/text | 1 | 是 | claude-haiku-5-5 | 8162 | end | 2073 | 1213 | 812 | 0 | 482 |  |
| 19 | 第 3 輪：trade | scene_talk | c8/talk | 1 | 是 | claude-haiku-5-5 | 1730 | end | 510 | 82 | 516 | 0 | 79 |  |
| 20 | 第 3 輪：trade | scene_turn | c9/t1 | 1 | 是 | claude-haiku-5-5 | 5779 | end | 2954 | 906 | 960 | 0 | 293 |  |
| 21 | 第 3 輪：trade | scene_talk | c9/k1 | 1 | 是 | claude-haiku-5-5 | 3745 | end | 521 | 472 | 516 | 0 | 98 |  |
| 22 | 第 3 輪：trade | scene_turn | c10/t1 | 1 | 是 | claude-haiku-5-5 | 5617 | end | 3321 | 737 | 960 | 0 | 232 |  |
| 23 | 第 3 輪：trade | scene_talk | c10/k1 | 1 | 是 | claude-haiku-5-5 | 3063 | end | 543 | 257 | 516 | 0 | 71 |  |
| 24 | 第 3 輪：trade | reward | c11/reward | 1 | 是 | claude-haiku-5-5 | 3091 | end | 3575 | 168 | 0 | 0 | 15 |  |
| 25 | 第 3 輪：trade | sex_record | c11/sex | 1 | 是 | claude-haiku-5-5 | 4588 | end | 1344 | 606 | 737 | 0 | 102 |  |
| 26 | 第 3 輪：trade | sink | c11/sink | 1 | 是 | claude-haiku-5-5 | 4407 | end | 1339 | 552 | 601 | 0 | 123 |  |
| 27 | 第 3 輪：trade | tendency | c11/tend | 1 | 是 | claude-haiku-5-5 | 630 | end | 1178 | 10 | 527 | 0 | 11 |  |
| 28 | 第 3 輪：trade | relate | c11/relate | 1 | 是 | claude-haiku-5-5 | 632 | end | 483 | 31 | 634 | 0 | 49 |  |
| 29 | 第 3 輪：trade | narrate | c11/text | 1 | 是 | claude-haiku-5-5 | 11338 | end | 2083 | 2076 | 812 | 0 | 606 |  |
| 30 | 第 4 輪：work | scene_talk | c12/talk | 1 | 是 | claude-haiku-5-5 | 1052 | end | 508 | 75 | 516 | 0 | 70 |  |
| 31 | 第 4 輪：work | scene_turn | c13/t1 | 1 | 是 | claude-haiku-5-5 | 3960 | end | 3838 | 628 | 960 | 0 | 235 |  |
| 32 | 第 4 輪：work | scene_talk | c13/k1 | 1 | 是 | claude-haiku-5-5 | 2939 | end | 523 | 287 | 516 | 0 | 67 |  |
| 33 | 第 4 輪：work | scene_turn | c14/t1 | 1 | 是 | claude-haiku-5-5 | 4523 | end | 4483 | 686 | 960 | 0 | 159 |  |
| 34 | 第 4 輪：work | scene_talk | c14/k1 | 1 | 是 | claude-haiku-5-5 | 856 | end | 509 | 50 | 516 | 0 | 50 |  |
| 35 | 第 4 輪：work | scene_turn | c15/t1 | 1 | 是 | claude-haiku-5-5 | 5668 | end | 4585 | 795 | 960 | 0 | 155 |  |
| 36 | 第 4 輪：work | scene_talk | c15/k1 | 1 | 是 | claude-haiku-5-5 | 2345 | end | 525 | 208 | 516 | 0 | 84 |  |
| 37 | 第 4 輪：work | reward | c16/reward | 1 | 是 | claude-haiku-5-5 | 2006 | end | 3577 | 142 | 0 | 0 | 15 |  |
| 38 | 第 4 輪：work | sex_record | c16/sex | 1 | 是 | claude-haiku-5-5 | 3496 | end | 1705 | 394 | 737 | 0 | 91 |  |
| 39 | 第 4 輪：work | sink | c16/sink | 1 | 是 | claude-haiku-5-5 | 4391 | end | 1725 | 553 | 601 | 0 | 125 |  |
| 40 | 第 4 輪：work | tendency | c16/tend | 1 | 是 | claude-haiku-5-5 | 684 | end | 1565 | 10 | 527 | 0 | 11 |  |
| 41 | 第 4 輪：work | relate | c16/relate | 1 | 是 | claude-haiku-5-5 | 637 | end | 487 | 31 | 634 | 0 | 49 |  |
| 42 | 第 4 輪：work | sex_record | c16/sex | 2 | 是 | claude-haiku-5-5 | 2763 | end | 1746 | 431 | 737 | 0 | 113 |  |
| 43 | 第 4 輪：work | narrate | c16/text | 1 | 是 | claude-haiku-5-5 | 17599 | end | 2401 | 3229 | 812 | 0 | 784 |  |
| 44 | 第 5 輪：contract | scene_talk | c17/talk | 1 | 是 | claude-haiku-5-5 | 1194 | end | 510 | 86 | 516 | 0 | 79 |  |
| 45 | 第 5 輪：contract | scene_turn | c18/t1 | 1 | 是 | claude-haiku-5-5 | 4438 | end | 3198 | 830 | 960 | 0 | 254 |  |
| 46 | 第 5 輪：contract | scene_talk | c18/k1 | 1 | 是 | claude-haiku-5-5 | 911 | end | 531 | 63 | 516 | 0 | 69 |  |
| 47 | 第 5 輪：contract | scene_turn | c19/t1 | 1 | 是 | claude-haiku-5-5 | 1537 | end | 3227 | 99 | 960 | 0 | 109 |  |
| 48 | 第 5 輪：contract | scene_talk | c19/k1 | 1 | 是 | claude-haiku-5-5 | 2112 | end | 549 | 155 | 516 | 0 | 62 |  |
| 49 | 第 5 輪：contract | sex_record | c20/sex | 1 | 是 | claude-haiku-5-5 | 3412 | end | 1319 | 384 | 737 | 0 | 108 |  |
| 50 | 第 5 輪：contract | sink | c20/sink | 1 | 是 | claude-haiku-5-5 | 4176 | end | 1337 | 622 | 601 | 0 | 129 |  |
| 51 | 第 5 輪：contract | tendency | c20/tend | 1 | 是 | claude-haiku-5-5 | 619 | end | 1177 | 10 | 527 | 0 | 11 |  |
| 52 | 第 5 輪：contract | relate | c20/relate | 1 | 是 | claude-haiku-5-5 | 2345 | end | 483 | 193 | 634 | 0 | 49 |  |
| 53 | 第 5 輪：contract | sex_record | c20/sex | 2 | 是 | claude-haiku-5-5 | 3238 | end | 1360 | 473 | 737 | 0 | 113 |  |
| 54 | 第 5 輪：contract | narrate | c20/text | 1 | 是 | claude-haiku-5-5 | 9526 | end | 1953 | 1448 | 812 | 0 | 560 |  |
| 55 | 第 6 輪：trio | narrate | c21/text | 1 |  | claude-haiku-5-5 | 7396 | end | 670 | 1106 | 812 | 0 | 440 |  |
| 56 | 第 6 輪：trio | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6951 | end | 1195 | 1330 | 682 | 0 | 424 |  |
| 57 | 第 6 輪：trio | flavor_roster | / | 2 |  | claude-haiku-5-5 | 7120 | end | 1224 | 1067 | 682 | 0 | 343 |  |
| 58 | 第 6 輪：trio | scene_talk | c22/talk | 1 | 是 | claude-haiku-5-5 | 1117 | end | 626 | 82 | 516 | 0 | 78 |  |
| 59 | 第 6 輪：trio | scene_talk | c23/talk | 1 | 是 | claude-haiku-5-5 | 1544 | end | 612 | 102 | 516 | 0 | 91 |  |
| 60 | 第 6 輪：trio | scene_turn | c24/t1 | 1 | 是 | claude-haiku-5-5 | 4395 | end | 3584 | 679 | 960 | 0 | 267 |  |
| 61 | 第 6 輪：trio | scene_talk | c24/k1 | 1 | 是 | claude-haiku-5-5 | 2440 | end | 627 | 214 | 516 | 0 | 63 |  |
| 62 | 第 6 輪：trio | scene_turn | c24/t2 | 1 | 是 | claude-haiku-5-5 | 4686 | end | 3876 | 768 | 960 | 0 | 231 |  |
| 63 | 第 6 輪：trio | scene_talk | c24/k2 | 1 | 是 | claude-haiku-5-5 | 1215 | end | 633 | 90 | 516 | 0 | 80 |  |
| 64 | 第 6 輪：trio | scene_turn | c25/t1 | 1 | 是 | claude-haiku-5-5 | 1509 | end | 4416 | 46 | 960 | 0 | 81 |  |
| 65 | 第 6 輪：trio | scene_turn | c25/t2 | 1 | 是 | claude-haiku-5-5 | 1604 | end | 4474 | 131 | 960 | 0 | 150 |  |
| 66 | 第 6 輪：trio | scene_turn | c26/t1 | 1 | 是 | claude-haiku-5-5 | 4140 | end | 4416 | 709 | 960 | 0 | 248 |  |
| 67 | 第 6 輪：trio | scene_talk | c26/k1 | 1 | 是 | claude-haiku-5-5 | 2842 | end | 693 | 242 | 516 | 0 | 66 |  |
| 68 | 第 6 輪：trio | scene_turn | c26/t2 | 1 | 是 | claude-haiku-5-5 | 4377 | end | 4364 | 635 | 960 | 0 | 131 |  |
| 69 | 第 6 輪：trio | sex_record | c27/sex | 1 | 是 | claude-haiku-5-5 | 5044 | end | 2457 | 757 | 737 | 0 | 188 |  |
| 70 | 第 6 輪：trio | sink | c27/sink | 1 | 是 | claude-haiku-5-5 | 1141 | end | 2404 | 126 | 601 | 0 | 127 |  |
| 71 | 第 6 輪：trio | tendency | c27/tend | 1 | 是 | claude-haiku-5-5 | 1151 | end | 2193 | 10 | 527 | 0 | 11 |  |
| 72 | 第 6 輪：trio | relate | c27/relate | 1 | 是 | claude-haiku-5-5 | 3111 | end | 669 | 369 | 634 | 0 | 168 |  |
| 73 | 第 6 輪：trio | sex_record | c27/sex | 2 | 是 | claude-haiku-5-5 | 4084 | end | 2549 | 679 | 737 | 0 | 203 |  |
| 74 | 第 6 輪：trio | narrate | c27/text | 1 | 是 | claude-haiku-5-5 | 12204 | end | 3225 | 2011 | 812 | 0 | 781 |  |
