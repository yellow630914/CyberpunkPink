# 0s 重驗 0dx 帳本

自動產生（tests/real-ai；2026-12-10T09:45:49.666Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 133 | 85878 | 101803 | 129539 | 6070 | 0 | 0 | 734.0 | 0.0615 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| 清掉存檔裡開著的事 | 12 | narrate | 34159 | 0 | 0.0074 |
| drug_spiked o1 失敗 → honey o3 失敗 | 18 | narrate、scene_gate、sex_record、sink、tendency、relate | 44945 | 0 | 0.0091 |
| 鏡廳 o3 大成功 → both o1 | 15 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 38298 | 0 | 0.0072 |
| 鏡廳 o3 成功 → one o1 | 13 | narrate、scene_gate、sex_record、sink、tendency、relate | 31626 | 0 | 0.0062 |
| 燈籠巷 o1 失敗 → after o2 認了 | 13 | narrate、scene_gate、sex_record、sink、tendency、relate | 30377 | 0 | 0.0056 |
| 蜜腺警衛 o3 → take o1 | 12 | narrate、sex_record、sink、tendency、relate | 28187 | 0 | 0.0051 |
| 泥坑 o1 → bout o1 | 13 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 31795 | 0 | 0.0056 |
| df_polluted_blacklace ignore → trusted | 13 | narrate、relate、scene_gate、sex_record、sink、tendency | 29068 | 0 | 0.0053 |
| df_polluted_deep whisper → trusted | 13 | narrate、relate、scene_gate、sex_record、sink、tendency | 29286 | 0 | 0.0052 |
| df_police_cell call（owed $d） | 11 | narrate、relate、sex_record、sink、tendency | 25549 | 0 | 0.0048 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 清掉存檔裡開著的事 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 9827 | end | 727 | 1454 | 0 | 1283 | 564 |  |
| 2 | 清掉存檔裡開著的事 | narrate | / | 1 |  | claude-haiku-5-5 | 14163 | end | 484 | 1629 | 1283 | 0 | 397 |  |
| 3 | 清掉存檔裡開著的事 | narrate | / | 1 |  | claude-haiku-5-5 | 11338 | end | 432 | 1212 | 1283 | 0 | 355 |  |
| 4 | 清掉存檔裡開著的事 | narrate | / | 1 |  | claude-haiku-5-5 | 9091 | end | 484 | 773 | 1283 | 0 | 365 |  |
| 5 | 清掉存檔裡開著的事 | narrate | / | 1 |  | claude-haiku-5-5 | 10492 | end | 484 | 1360 | 1283 | 0 | 296 |  |
| 6 | 清掉存檔裡開著的事 | narrate | / | 1 |  | claude-haiku-5-5 | 8227 | end | 432 | 735 | 1283 | 0 | 373 |  |
| 7 | 清掉存檔裡開著的事 | narrate | / | 1 |  | claude-haiku-5-5 | 7523 | end | 484 | 763 | 1283 | 0 | 335 |  |
| 8 | 清掉存檔裡開著的事 | narrate | / | 1 |  | claude-haiku-5-5 | 9310 | end | 432 | 1330 | 1283 | 0 | 306 |  |
| 9 | 清掉存檔裡開著的事 | narrate | / | 1 |  | claude-haiku-5-5 | 7003 | end | 484 | 783 | 1283 | 0 | 283 |  |
| 10 | 清掉存檔裡開著的事 | narrate | / | 1 |  | claude-haiku-5-5 | 7746 | end | 432 | 939 | 1283 | 0 | 351 |  |
| 11 | 清掉存檔裡開著的事 | narrate | / | 1 |  | claude-haiku-5-5 | 6363 | end | 484 | 889 | 1283 | 0 | 253 |  |
| 12 | 清掉存檔裡開著的事 | narrate | / | 1 |  | claude-haiku-5-5 | 7932 | end | 432 | 1105 | 1283 | 0 | 447 |  |
| 13 | drug_spiked o1 失敗 → honey o3 失敗 | narrate | / | 1 |  | claude-haiku-5-5 | 5335 | end | 484 | 780 | 1283 | 0 | 327 |  |
| 14 | drug_spiked o1 失敗 → honey o3 失敗 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 6820 | end | 743 | 1066 | 1283 | 0 | 300 |  |
| 15 | drug_spiked o1 失敗 → honey o3 失敗 | narrate | / | 1 |  | claude-haiku-5-5 | 6962 | end | 432 | 1273 | 1283 | 0 | 331 |  |
| 16 | drug_spiked o1 失敗 → honey o3 失敗 | scene_gate | c3/gate | 1 | 是 | claude-haiku-5-5 | 1501 | end | 723 | 114 | 0 | 979 | 137 |  |
| 17 | drug_spiked o1 失敗 → honey o3 失敗 | narrate | c3/text | 1 | 是 | claude-haiku-5-5 | 6656 | end | 724 | 976 | 1283 | 0 | 337 |  |
| 18 | drug_spiked o1 失敗 → honey o3 失敗 | sex_record | c4/sex | 1 | 是 | claude-haiku-5-5 | 3173 | end | 610 | 304 | 0 | 737 | 90 |  |
| 19 | drug_spiked o1 失敗 → honey o3 失敗 | sink | c4/sink | 1 | 是 | claude-haiku-5-5 | 3570 | end | 583 | 457 | 0 | 611 | 95 |  |
| 20 | drug_spiked o1 失敗 → honey o3 失敗 | tendency | c4/tend | 1 | 是 | claude-haiku-5-5 | 801 | end | 414 | 10 | 0 | 527 | 11 |  |
| 21 | drug_spiked o1 失敗 → honey o3 失敗 | relate | c4/relate | 1 |  | claude-haiku-5-5 | 2909 | end | 432 | 168 | 0 | 634 | 40 |  |
| 22 | drug_spiked o1 失敗 → honey o3 失敗 | sex_record | c4/sex | 2 | 是 | claude-haiku-5-5 | 2693 | end | 647 | 234 | 737 | 0 | 95 |  |
| 23 | drug_spiked o1 失敗 → honey o3 失敗 | narrate | c4/text | 1 | 是 | claude-haiku-5-5 | 12212 | end | 1279 | 2211 | 1283 | 0 | 568 |  |
| 24 | drug_spiked o1 失敗 → honey o3 失敗 | narrate | / | 1 |  | claude-haiku-5-5 | 11064 | end | 490 | 1214 | 1283 | 0 | 369 |  |
| 25 | drug_spiked o1 失敗 → honey o3 失敗 | narrate | / | 1 |  | claude-haiku-5-5 | 10918 | end | 490 | 1311 | 1283 | 0 | 383 |  |
| 26 | drug_spiked o1 失敗 → honey o3 失敗 | narrate | / | 1 |  | claude-haiku-5-5 | 7660 | end | 490 | 630 | 1283 | 0 | 271 |  |
| 27 | drug_spiked o1 失敗 → honey o3 失敗 | narrate | / | 1 |  | claude-haiku-5-5 | 8370 | end | 490 | 1111 | 1283 | 0 | 299 |  |
| 28 | drug_spiked o1 失敗 → honey o3 失敗 | narrate | / | 1 |  | claude-haiku-5-5 | 8110 | end | 490 | 1191 | 1283 | 0 | 356 |  |
| 29 | drug_spiked o1 失敗 → honey o3 失敗 | narrate | / | 1 |  | claude-haiku-5-5 | 5634 | end | 490 | 781 | 1283 | 0 | 352 |  |
| 30 | drug_spiked o1 失敗 → honey o3 失敗 | narrate | / | 1 |  | claude-haiku-5-5 | 7069 | end | 424 | 1058 | 1283 | 0 | 245 |  |
| 31 | 鏡廳 o3 大成功 → both o1 | narrate | / | 1 |  | claude-haiku-5-5 | 4953 | end | 490 | 796 | 1283 | 0 | 400 |  |
| 32 | 鏡廳 o3 大成功 → both o1 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 9098 | end | 895 | 1310 | 1283 | 0 | 380 |  |
| 33 | 鏡廳 o3 大成功 → both o1 | narrate | / | 1 |  | claude-haiku-5-5 | 5871 | end | 424 | 845 | 1283 | 0 | 412 |  |
| 34 | 鏡廳 o3 大成功 → both o1 | scene_gate | c3/gate | 1 | 是 | claude-haiku-5-5 | 4214 | end | 754 | 692 | 979 | 0 | 176 |  |
| 35 | 鏡廳 o3 大成功 → both o1 | narrate | c3/text | 1 | 是 | claude-haiku-5-5 | 6500 | end | 676 | 1115 | 1283 | 0 | 216 |  |
| 36 | 鏡廳 o3 大成功 → both o1 | reward | c4/reward | 1 |  | claude-haiku-5-5 | 2038 | end | 3563 | 158 | 0 | 0 | 15 |  |
| 37 | 鏡廳 o3 大成功 → both o1 | sex_record | c4/sex | 1 | 是 | claude-haiku-5-5 | 4381 | end | 678 | 621 | 737 | 0 | 90 |  |
| 38 | 鏡廳 o3 大成功 → both o1 | sink | c4/sink | 1 | 是 | claude-haiku-5-5 | 2972 | end | 597 | 347 | 0 | 601 | 108 |  |
| 39 | 鏡廳 o3 大成功 → both o1 | tendency | c4/tend | 1 | 是 | claude-haiku-5-5 | 637 | end | 434 | 10 | 527 | 0 | 11 |  |
| 40 | 鏡廳 o3 大成功 → both o1 | relate | c4/relate | 1 |  | claude-haiku-5-5 | 628 | end | 492 | 28 | 634 | 0 | 40 |  |
| 41 | 鏡廳 o3 大成功 → both o1 | sex_record | c4/sex | 2 | 是 | claude-haiku-5-5 | 3814 | end | 716 | 459 | 737 | 0 | 97 |  |
| 42 | 鏡廳 o3 大成功 → both o1 | narrate | c4/text | 1 | 是 | claude-haiku-5-5 | 10481 | end | 1225 | 1398 | 1283 | 0 | 657 |  |
| 43 | 鏡廳 o3 大成功 → both o1 | narrate | / | 1 |  | claude-haiku-5-5 | 8757 | end | 490 | 1344 | 1283 | 0 | 434 |  |
| 44 | 鏡廳 o3 大成功 → both o1 | narrate | / | 1 |  | claude-haiku-5-5 | 5840 | end | 490 | 789 | 1283 | 0 | 345 |  |
| 45 | 鏡廳 o3 大成功 → both o1 | narrate | / | 1 |  | claude-haiku-5-5 | 9295 | end | 402 | 1581 | 1283 | 0 | 349 |  |
| 46 | 鏡廳 o3 成功 → one o1 | narrate | / | 1 |  | claude-haiku-5-5 | 6468 | end | 490 | 1287 | 1283 | 0 | 368 |  |
| 47 | 鏡廳 o3 成功 → one o1 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 7610 | end | 822 | 1192 | 1283 | 0 | 366 |  |
| 48 | 鏡廳 o3 成功 → one o1 | narrate | / | 1 |  | claude-haiku-5-5 | 6972 | end | 402 | 1067 | 1283 | 0 | 382 |  |
| 49 | 鏡廳 o3 成功 → one o1 | scene_gate | c3/gate | 1 | 是 | claude-haiku-5-5 | 1644 | end | 681 | 102 | 979 | 0 | 132 |  |
| 50 | 鏡廳 o3 成功 → one o1 | narrate | c3/text | 1 | 是 | claude-haiku-5-5 | 7169 | end | 660 | 1039 | 1283 | 0 | 352 |  |
| 51 | 鏡廳 o3 成功 → one o1 | sex_record | c4/sex | 1 | 是 | claude-haiku-5-5 | 2868 | end | 624 | 319 | 737 | 0 | 86 |  |
| 52 | 鏡廳 o3 成功 → one o1 | sink | c4/sink | 1 | 是 | claude-haiku-5-5 | 3407 | end | 589 | 359 | 601 | 0 | 102 |  |
| 53 | 鏡廳 o3 成功 → one o1 | tendency | c4/tend | 1 | 是 | claude-haiku-5-5 | 685 | end | 426 | 10 | 527 | 0 | 11 |  |
| 54 | 鏡廳 o3 成功 → one o1 | relate | c4/relate | 1 |  | claude-haiku-5-5 | 3185 | end | 436 | 284 | 634 | 0 | 92 |  |
| 55 | 鏡廳 o3 成功 → one o1 | sex_record | c4/sex | 2 | 是 | claude-haiku-5-5 | 3077 | end | 661 | 305 | 737 | 0 | 98 |  |
| 56 | 鏡廳 o3 成功 → one o1 | narrate | c4/text | 1 | 是 | claude-haiku-5-5 | 12621 | end | 1261 | 2156 | 1283 | 0 | 633 |  |
| 57 | 鏡廳 o3 成功 → one o1 | narrate | / | 1 |  | claude-haiku-5-5 | 7109 | end | 496 | 970 | 1283 | 0 | 303 |  |
| 58 | 鏡廳 o3 成功 → one o1 | narrate | / | 1 |  | claude-haiku-5-5 | 7861 | end | 416 | 1376 | 1283 | 0 | 330 |  |
| 59 | 燈籠巷 o1 失敗 → after o2 認了 | narrate | / | 1 |  | claude-haiku-5-5 | 7592 | end | 496 | 1057 | 1283 | 0 | 339 |  |
| 60 | 燈籠巷 o1 失敗 → after o2 認了 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 6180 | end | 726 | 986 | 1283 | 0 | 183 |  |
| 61 | 燈籠巷 o1 失敗 → after o2 認了 | narrate | / | 1 |  | claude-haiku-5-5 | 7858 | end | 416 | 1405 | 1283 | 0 | 347 |  |
| 62 | 燈籠巷 o1 失敗 → after o2 認了 | scene_gate | c3/gate | 1 | 是 | claude-haiku-5-5 | 976 | end | 679 | 68 | 979 | 0 | 91 |  |
| 63 | 燈籠巷 o1 失敗 → after o2 認了 | narrate | c3/text | 1 | 是 | claude-haiku-5-5 | 6812 | end | 644 | 1004 | 1283 | 0 | 496 |  |
| 64 | 燈籠巷 o1 失敗 → after o2 認了 | sex_record | c4/sex | 1 | 是 | claude-haiku-5-5 | 3102 | end | 592 | 379 | 737 | 0 | 92 |  |
| 65 | 燈籠巷 o1 失敗 → after o2 認了 | sink | c4/sink | 1 | 是 | claude-haiku-5-5 | 3174 | end | 566 | 368 | 611 | 0 | 89 |  |
| 66 | 燈籠巷 o1 失敗 → after o2 認了 | tendency | c4/tend | 1 | 是 | claude-haiku-5-5 | 841 | end | 398 | 10 | 527 | 0 | 11 |  |
| 67 | 燈籠巷 o1 失敗 → after o2 認了 | relate | c4/relate | 1 |  | claude-haiku-5-5 | 2146 | end | 429 | 152 | 634 | 0 | 40 |  |
| 68 | 燈籠巷 o1 失敗 → after o2 認了 | sex_record | c4/sex | 2 | 是 | claude-haiku-5-5 | 2964 | end | 629 | 310 | 737 | 0 | 96 |  |
| 69 | 燈籠巷 o1 失敗 → after o2 認了 | narrate | c4/text | 1 | 是 | claude-haiku-5-5 | 12593 | end | 1261 | 2236 | 1283 | 0 | 575 |  |
| 70 | 燈籠巷 o1 失敗 → after o2 認了 | narrate | / | 1 |  | claude-haiku-5-5 | 7346 | end | 476 | 1175 | 1283 | 0 | 307 |  |
| 71 | 燈籠巷 o1 失敗 → after o2 認了 | narrate | / | 1 |  | claude-haiku-5-5 | 3627 | end | 366 | 343 | 1283 | 0 | 286 |  |
| 72 | 蜜腺警衛 o3 → take o1 | narrate | / | 1 |  | claude-haiku-5-5 | 6831 | end | 476 | 1213 | 1283 | 0 | 343 |  |
| 73 | 蜜腺警衛 o3 → take o1 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 6139 | end | 636 | 926 | 1283 | 0 | 284 |  |
| 74 | 蜜腺警衛 o3 → take o1 | narrate | / | 1 |  | claude-haiku-5-5 | 3192 | end | 366 | 382 | 1283 | 0 | 311 |  |
| 75 | 蜜腺警衛 o3 → take o1 | narrate | c3/text | 1 | 是 | claude-haiku-5-5 | 5578 | end | 726 | 787 | 1283 | 0 | 223 |  |
| 76 | 蜜腺警衛 o3 → take o1 | sex_record | c4/sex | 1 | 是 | claude-haiku-5-5 | 3403 | end | 642 | 504 | 737 | 0 | 90 |  |
| 77 | 蜜腺警衛 o3 → take o1 | sink | c4/sink | 1 | 是 | claude-haiku-5-5 | 3097 | end | 617 | 471 | 611 | 0 | 122 |  |
| 78 | 蜜腺警衛 o3 → take o1 | tendency | c4/tend | 1 | 是 | claude-haiku-5-5 | 745 | end | 450 | 10 | 527 | 0 | 11 |  |
| 79 | 蜜腺警衛 o3 → take o1 | relate | c4/relate | 1 |  | claude-haiku-5-5 | 2613 | end | 420 | 169 | 634 | 0 | 40 |  |
| 80 | 蜜腺警衛 o3 → take o1 | sex_record | c4/sex | 2 | 是 | claude-haiku-5-5 | 3080 | end | 679 | 331 | 737 | 0 | 86 |  |
| 81 | 蜜腺警衛 o3 → take o1 | narrate | c4/text | 1 | 是 | claude-haiku-5-5 | 12284 | end | 1201 | 2050 | 1283 | 0 | 571 |  |
| 82 | 蜜腺警衛 o3 → take o1 | narrate | / | 1 |  | claude-haiku-5-5 | 7202 | end | 702 | 1045 | 1283 | 0 | 442 |  |
| 83 | 蜜腺警衛 o3 → take o1 | narrate | / | 1 |  | claude-haiku-5-5 | 5097 | end | 478 | 679 | 1283 | 0 | 291 |  |
| 84 | 泥坑 o1 → bout o1 | narrate | / | 1 |  | claude-haiku-5-5 | 8871 | end | 702 | 1511 | 1283 | 0 | 373 |  |
| 85 | 泥坑 o1 → bout o1 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 5064 | end | 632 | 841 | 1283 | 0 | 242 |  |
| 86 | 泥坑 o1 → bout o1 | narrate | / | 1 |  | claude-haiku-5-5 | 5804 | end | 478 | 1046 | 1283 | 0 | 277 |  |
| 87 | 泥坑 o1 → bout o1 | scene_gate | c3/gate | 1 | 是 | claude-haiku-5-5 | 4160 | end | 702 | 448 | 979 | 0 | 135 |  |
| 88 | 泥坑 o1 → bout o1 | narrate | c3/text | 1 | 是 | claude-haiku-5-5 | 6171 | end | 755 | 944 | 1283 | 0 | 241 |  |
| 89 | 泥坑 o1 → bout o1 | reward | c4/reward | 1 |  | claude-haiku-5-5 | 1989 | end | 3498 | 162 | 0 | 0 | 15 |  |
| 90 | 泥坑 o1 → bout o1 | sex_record | c4/sex | 1 | 是 | claude-haiku-5-5 | 1444 | end | 582 | 78 | 737 | 0 | 89 |  |
| 91 | 泥坑 o1 → bout o1 | sink | c4/sink | 1 | 是 | claude-haiku-5-5 | 4025 | end | 547 | 483 | 601 | 0 | 94 |  |
| 92 | 泥坑 o1 → bout o1 | tendency | c4/tend | 1 | 是 | claude-haiku-5-5 | 665 | end | 386 | 10 | 527 | 0 | 11 |  |
| 93 | 泥坑 o1 → bout o1 | relate | c4/relate | 1 |  | claude-haiku-5-5 | 2388 | end | 429 | 152 | 634 | 0 | 40 |  |
| 94 | 泥坑 o1 → bout o1 | sex_record | c4/sex | 2 | 是 | claude-haiku-5-5 | 3099 | end | 619 | 323 | 737 | 0 | 105 |  |
| 95 | 泥坑 o1 → bout o1 | narrate | c4/text | 1 | 是 | claude-haiku-5-5 | 11496 | end | 1247 | 2052 | 1283 | 0 | 570 |  |
| 96 | 泥坑 o1 → bout o1 | narrate | / | 1 |  | claude-haiku-5-5 | 6118 | end | 458 | 797 | 1283 | 0 | 326 |  |
| 97 | df_polluted_blacklace ignore → trusted | narrate | / | 1 |  | claude-haiku-5-5 | 6575 | end | 458 | 1199 | 1283 | 0 | 314 |  |
| 98 | df_polluted_blacklace ignore → trusted | relate | c2/relate | 1 |  | claude-haiku-5-5 | 1631 | end | 250 | 74 | 0 | 698 | 13 |  |
| 99 | df_polluted_blacklace ignore → trusted | narrate | c2/text | 1 |  | claude-haiku-5-5 | 6058 | end | 696 | 952 | 1283 | 0 | 276 |  |
| 100 | df_polluted_blacklace ignore → trusted | scene_gate | c3/gate | 1 | 是 | claude-haiku-5-5 | 1130 | end | 686 | 105 | 979 | 0 | 138 |  |
| 101 | df_polluted_blacklace ignore → trusted | narrate | c3/text | 1 | 是 | claude-haiku-5-5 | 9564 | end | 743 | 1355 | 1283 | 0 | 506 |  |
| 102 | df_polluted_blacklace ignore → trusted | sex_record | c4/sex | 1 | 是 | claude-haiku-5-5 | 3210 | end | 608 | 333 | 737 | 0 | 91 |  |
| 103 | df_polluted_blacklace ignore → trusted | sink | c4/sink | 1 | 是 | claude-haiku-5-5 | 3567 | end | 583 | 429 | 601 | 0 | 107 |  |
| 104 | df_polluted_blacklace ignore → trusted | tendency | c4/tend | 1 | 是 | claude-haiku-5-5 | 856 | end | 422 | 10 | 527 | 0 | 11 |  |
| 105 | df_polluted_blacklace ignore → trusted | relate | c4/relate | 1 |  | claude-haiku-5-5 | 1252 | end | 430 | 26 | 634 | 0 | 42 |  |
| 106 | df_polluted_blacklace ignore → trusted | sex_record | c4/sex | 2 | 是 | claude-haiku-5-5 | 1410 | end | 646 | 73 | 737 | 0 | 93 |  |
| 107 | df_polluted_blacklace ignore → trusted | narrate | c4/text | 1 | 是 | claude-haiku-5-5 | 10238 | end | 1285 | 1886 | 1283 | 0 | 534 |  |
| 108 | df_polluted_blacklace ignore → trusted | narrate | c5/text | 1 |  | claude-haiku-5-5 | 5488 | end | 632 | 747 | 1283 | 0 | 274 |  |
| 109 | df_polluted_blacklace ignore → trusted | narrate | / | 1 |  | claude-haiku-5-5 | 8336 | end | 446 | 1383 | 1283 | 0 | 309 |  |
| 110 | df_polluted_deep whisper → trusted | narrate | / | 1 |  | claude-haiku-5-5 | 7249 | end | 446 | 1281 | 1283 | 0 | 305 |  |
| 111 | df_polluted_deep whisper → trusted | relate | c2/relate | 1 |  | claude-haiku-5-5 | 3100 | end | 406 | 225 | 698 | 0 | 12 |  |
| 112 | df_polluted_deep whisper → trusted | narrate | c2/text | 1 |  | claude-haiku-5-5 | 7702 | end | 785 | 1200 | 1283 | 0 | 473 |  |
| 113 | df_polluted_deep whisper → trusted | scene_gate | c3/gate | 1 | 是 | claude-haiku-5-5 | 1309 | end | 686 | 90 | 979 | 0 | 124 |  |
| 114 | df_polluted_deep whisper → trusted | narrate | c3/text | 1 | 是 | claude-haiku-5-5 | 8196 | end | 743 | 1150 | 1283 | 0 | 449 |  |
| 115 | df_polluted_deep whisper → trusted | sex_record | c4/sex | 1 | 是 | claude-haiku-5-5 | 2807 | end | 608 | 346 | 737 | 0 | 105 |  |
| 116 | df_polluted_deep whisper → trusted | sink | c4/sink | 1 | 是 | claude-haiku-5-5 | 3834 | end | 583 | 514 | 601 | 0 | 108 |  |
| 117 | df_polluted_deep whisper → trusted | tendency | c4/tend | 1 | 是 | claude-haiku-5-5 | 1051 | end | 422 | 10 | 527 | 0 | 11 |  |
| 118 | df_polluted_deep whisper → trusted | relate | c4/relate | 1 |  | claude-haiku-5-5 | 1374 | end | 430 | 26 | 634 | 0 | 42 |  |
| 119 | df_polluted_deep whisper → trusted | sex_record | c4/sex | 2 | 是 | claude-haiku-5-5 | 2977 | end | 646 | 250 | 737 | 0 | 96 |  |
| 120 | df_polluted_deep whisper → trusted | narrate | c4/text | 1 | 是 | claude-haiku-5-5 | 8532 | end | 1287 | 1284 | 1283 | 0 | 599 |  |
| 121 | df_polluted_deep whisper → trusted | narrate | c5/text | 1 |  | claude-haiku-5-5 | 6369 | end | 632 | 939 | 1283 | 0 | 297 |  |
| 122 | df_polluted_deep whisper → trusted | narrate | / | 1 |  | claude-haiku-5-5 | 8330 | end | 456 | 1230 | 1283 | 0 | 317 |  |
| 123 | df_police_cell call（owed $d） | narrate | / | 1 |  | claude-haiku-5-5 | 6217 | end | 456 | 1057 | 1283 | 0 | 244 |  |
| 124 | df_police_cell call（owed $d） | relate | c2/relate | 1 |  | claude-haiku-5-5 | 3537 | end | 444 | 260 | 698 | 0 | 84 |  |
| 125 | df_police_cell call（owed $d） | narrate | c2/text | 1 |  | claude-haiku-5-5 | 12088 | end | 1053 | 2026 | 1283 | 0 | 521 |  |
| 126 | df_police_cell call（owed $d） | narrate | c3/text | 1 | 是 | claude-haiku-5-5 | 6376 | end | 731 | 1000 | 1283 | 0 | 276 |  |
| 127 | df_police_cell call（owed $d） | sex_record | c4/sex | 1 | 是 | claude-haiku-5-5 | 3806 | end | 618 | 550 | 737 | 0 | 91 |  |
| 128 | df_police_cell call（owed $d） | sink | c4/sink | 1 | 是 | claude-haiku-5-5 | 3158 | end | 581 | 348 | 601 | 0 | 101 |  |
| 129 | df_police_cell call（owed $d） | tendency | c4/tend | 1 | 是 | claude-haiku-5-5 | 613 | end | 424 | 10 | 527 | 0 | 11 |  |
| 130 | df_police_cell call（owed $d） | relate | c4/relate | 1 |  | claude-haiku-5-5 | 3155 | end | 426 | 200 | 634 | 0 | 40 |  |
| 131 | df_police_cell call（owed $d） | sex_record | c4/sex | 2 | 是 | claude-haiku-5-5 | 3244 | end | 655 | 394 | 737 | 0 | 92 |  |
| 132 | df_police_cell call（owed $d） | narrate | c4/text | 1 | 是 | claude-haiku-5-5 | 7681 | end | 1242 | 1254 | 1283 | 0 | 466 |  |
| 133 | df_police_cell call（owed $d） | narrate | c5/text | 1 |  | claude-haiku-5-5 | 5544 | end | 611 | 860 | 1283 | 0 | 302 |  |
