# 0s 任務巡覽 片 1 帳本

自動產生（tests/real-ai；2026-12-09T20:55:20.992Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 89 | 62784 | 78677 | 49468 | 0 | 0 | 0 | 523.5 | 0.0461 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| org_corp | 1 | narrate | 1901 | 0 | 0.0005 |
| org_sakura | 1 | narrate | 1913 | 0 | 0.0004 |
| pth_pilot | 11 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 21921 | 0 | 0.0041 |
| pth_fixer | 2 | narrate | 3949 | 0 | 0.0010 |
| cp_cheng | 3 | narrate | 5524 | 0 | 0.0013 |
| cp_akari | 1 | narrate | 1942 | 0 | 0.0005 |
| cp_rei | 5 | narrate | 11647 | 0 | 0.0031 |
| ntr_ray | 1 | narrate | 1896 | 0 | 0.0004 |
| fc_nectar | 17 | narrate | 35620 | 0 | 0.0090 |
| fc_blackspring | 20 | narrate | 41842 | 0 | 0.0109 |
| bq_nagi | 3 | narrate | 5734 | 0 | 0.0014 |
| bq_fengfeng | 2 | narrate | 5111 | 0 | 0.0015 |
| bq_sanmao | 3 | narrate | 8319 | 0 | 0.0024 |
| bq_shentang | 2 | narrate | 5014 | 0 | 0.0014 |
| bq_enya | 2 | narrate | 6001 | 0 | 0.0019 |
| bq_dolly | 11 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 24134 | 0 | 0.0050 |
| os_touka | 4 | narrate、scene_gate | 8461 | 0 | 0.0014 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | org_corp | narrate | c1/text | 1 |  | claude-haiku-5-5 | 5932 | end | 556 | 799 | 546 | 0 | 329 |  |
| 2 | org_sakura | narrate | c3/text | 1 |  | claude-haiku-5-5 | 5293 | end | 613 | 754 | 546 | 0 | 286 |  |
| 3 | pth_pilot | narrate | c5/text | 1 |  | claude-haiku-5-5 | 6955 | end | 527 | 935 | 546 | 0 | 364 |  |
| 4 | pth_pilot | narrate | / | 1 |  | claude-haiku-5-5 | 5387 | end | 490 | 838 | 546 | 0 | 311 |  |
| 5 | pth_pilot | scene_gate | c6/gate | 1 | 是 | claude-haiku-5-5 | 1080 | end | 1156 | 110 | 979 | 0 | 143 |  |
| 6 | pth_pilot | narrate | c6/text | 1 | 是 | claude-haiku-5-5 | 7478 | end | 825 | 1108 | 546 | 0 | 396 |  |
| 7 | pth_pilot | reward | c7/reward | 1 | 是 | claude-haiku-5-5 | 697 | end | 2334 | 8 | 0 | 0 | 13 |  |
| 8 | pth_pilot | sex_record | c7/sex | 1 | 是 | claude-haiku-5-5 | 4876 | end | 800 | 703 | 638 | 0 | 102 |  |
| 9 | pth_pilot | sink | c7/sink | 1 | 是 | claude-haiku-5-5 | 3367 | end | 719 | 483 | 601 | 0 | 125 |  |
| 10 | pth_pilot | tendency | c7/tend | 1 | 是 | claude-haiku-5-5 | 985 | end | 562 | 10 | 527 | 0 | 11 |  |
| 11 | pth_pilot | relate | c7/relate | 1 | 是 | claude-haiku-5-5 | 2486 | end | 443 | 180 | 535 | 0 | 40 |  |
| 12 | pth_pilot | narrate | c7/text | 1 | 是 | claude-haiku-5-5 | 8530 | end | 1391 | 1349 | 546 | 0 | 507 |  |
| 13 | pth_pilot | narrate | c8/text | 1 |  | claude-haiku-5-5 | 3133 | end | 625 | 315 | 546 | 0 | 260 |  |
| 14 | pth_fixer | narrate | c10/text | 1 |  | claude-haiku-5-5 | 5457 | end | 572 | 808 | 546 | 0 | 245 |  |
| 15 | pth_fixer | narrate | c11/text | 1 |  | claude-haiku-5-5 | 5820 | end | 611 | 866 | 546 | 0 | 157 |  |
| 16 | cp_cheng | narrate | c13/text | 1 |  | claude-haiku-5-5 | 2817 | end | 457 | 294 | 546 | 0 | 240 |  |
| 17 | cp_cheng | narrate | / | 1 |  | claude-haiku-5-5 | 6778 | end | 508 | 1261 | 546 | 0 | 290 |  |
| 18 | cp_cheng | narrate | c14/text | 1 |  | claude-haiku-5-5 | 5147 | end | 580 | 786 | 546 | 0 | 258 |  |
| 19 | cp_akari | narrate | c15/text | 1 |  | claude-haiku-5-5 | 5941 | end | 564 | 832 | 546 | 0 | 238 |  |
| 20 | cp_rei | narrate | c16/text | 1 |  | claude-haiku-5-5 | 7403 | end | 630 | 1272 | 546 | 0 | 273 |  |
| 21 | cp_rei | narrate | c17/text | 1 |  | claude-haiku-5-5 | 7574 | end | 691 | 1053 | 546 | 0 | 395 |  |
| 22 | cp_rei | narrate | c18/text | 1 |  | claude-haiku-5-5 | 8146 | end | 652 | 1393 | 546 | 0 | 294 |  |
| 23 | cp_rei | narrate | c19/text | 1 |  | claude-haiku-5-5 | 5979 | end | 734 | 851 | 546 | 0 | 265 |  |
| 24 | cp_rei | narrate | c20/text | 1 |  | claude-haiku-5-5 | 6251 | end | 738 | 903 | 546 | 0 | 280 |  |
| 25 | ntr_ray | narrate | c21/text | 1 |  | claude-haiku-5-5 | 4832 | end | 646 | 704 | 546 | 0 | 264 |  |
| 26 | fc_nectar | narrate | c1/text | 1 |  | claude-haiku-5-5 | 6108 | end | 622 | 891 | 546 | 0 | 263 |  |
| 27 | fc_nectar | narrate | c2/text | 1 |  | claude-haiku-5-5 | 5657 | end | 706 | 773 | 546 | 0 | 261 |  |
| 28 | fc_nectar | narrate | c3/text | 1 |  | claude-haiku-5-5 | 7089 | end | 652 | 1016 | 546 | 0 | 400 |  |
| 29 | fc_nectar | narrate | c4/text | 1 |  | claude-haiku-5-5 | 6340 | end | 701 | 916 | 546 | 0 | 305 |  |
| 30 | fc_nectar | narrate | c5/text | 1 |  | claude-haiku-5-5 | 4549 | end | 457 | 619 | 546 | 0 | 196 |  |
| 31 | fc_nectar | narrate | c6/text | 1 |  | claude-haiku-5-5 | 5785 | end | 706 | 826 | 546 | 0 | 276 |  |
| 32 | fc_nectar | narrate | c7/text | 1 |  | claude-haiku-5-5 | 6582 | end | 652 | 1116 | 546 | 0 | 268 |  |
| 33 | fc_nectar | narrate | c8/text | 1 |  | claude-haiku-5-5 | 7806 | end | 701 | 1175 | 546 | 0 | 350 |  |
| 34 | fc_nectar | narrate | c9/text | 1 |  | claude-haiku-5-5 | 4688 | end | 457 | 694 | 546 | 0 | 183 |  |
| 35 | fc_nectar | narrate | c10/text | 1 |  | claude-haiku-5-5 | 6098 | end | 706 | 921 | 546 | 0 | 364 |  |
| 36 | fc_nectar | narrate | c11/text | 1 |  | claude-haiku-5-5 | 5361 | end | 652 | 797 | 546 | 0 | 284 |  |
| 37 | fc_nectar | narrate | c12/text | 1 |  | claude-haiku-5-5 | 8462 | end | 701 | 1363 | 546 | 0 | 300 |  |
| 38 | fc_nectar | narrate | c13/text | 1 |  | claude-haiku-5-5 | 4298 | end | 457 | 620 | 546 | 0 | 173 |  |
| 39 | fc_nectar | narrate | c14/text | 1 |  | claude-haiku-5-5 | 6653 | end | 706 | 1021 | 546 | 0 | 344 |  |
| 40 | fc_nectar | narrate | c15/text | 1 |  | claude-haiku-5-5 | 6679 | end | 652 | 1028 | 546 | 0 | 285 |  |
| 41 | fc_nectar | narrate | c16/text | 1 |  | claude-haiku-5-5 | 6509 | end | 701 | 839 | 546 | 0 | 351 |  |
| 42 | fc_nectar | narrate | c17/text | 1 |  | claude-haiku-5-5 | 6551 | end | 457 | 1037 | 546 | 0 | 247 |  |
| 43 | fc_blackspring | narrate | c1/text | 1 |  | claude-haiku-5-5 | 6076 | end | 648 | 950 | 546 | 0 | 317 |  |
| 44 | fc_blackspring | narrate | c2/text | 1 |  | claude-haiku-5-5 | 8493 | end | 752 | 1447 | 546 | 0 | 337 |  |
| 45 | fc_blackspring | narrate | c3/text | 1 |  | claude-haiku-5-5 | 7156 | end | 657 | 1229 | 546 | 0 | 289 |  |
| 46 | fc_blackspring | narrate | c4/text | 1 |  | claude-haiku-5-5 | 6233 | end | 599 | 963 | 546 | 0 | 288 |  |
| 47 | fc_blackspring | narrate | c5/text | 1 |  | claude-haiku-5-5 | 5820 | end | 611 | 874 | 546 | 0 | 240 |  |
| 48 | fc_blackspring | narrate | c6/text | 1 |  | claude-haiku-5-5 | 4224 | end | 457 | 676 | 546 | 0 | 165 |  |
| 49 | fc_blackspring | narrate | c7/text | 1 |  | claude-haiku-5-5 | 6331 | end | 657 | 957 | 546 | 0 | 324 |  |
| 50 | fc_blackspring | narrate | c8/text | 1 |  | claude-haiku-5-5 | 5893 | end | 599 | 858 | 546 | 0 | 219 |  |
| 51 | fc_blackspring | narrate | c9/text | 1 |  | claude-haiku-5-5 | 6120 | end | 611 | 953 | 546 | 0 | 248 |  |
| 52 | fc_blackspring | narrate | c10/text | 1 |  | claude-haiku-5-5 | 2922 | end | 457 | 455 | 546 | 0 | 115 |  |
| 53 | fc_blackspring | narrate | c11/text | 1 |  | claude-haiku-5-5 | 6533 | end | 657 | 997 | 546 | 0 | 318 |  |
| 54 | fc_blackspring | narrate | c12/text | 1 |  | claude-haiku-5-5 | 8382 | end | 599 | 1563 | 546 | 0 | 390 |  |
| 55 | fc_blackspring | narrate | / | 1 |  | claude-haiku-5-5 | 4966 | end | 384 | 921 | 546 | 0 | 238 |  |
| 56 | fc_blackspring | narrate | c13/text | 1 |  | claude-haiku-5-5 | 5409 | end | 663 | 822 | 546 | 0 | 326 |  |
| 57 | fc_blackspring | narrate | c14/text | 1 |  | claude-haiku-5-5 | 6368 | end | 611 | 1002 | 546 | 0 | 243 |  |
| 58 | fc_blackspring | narrate | c15/text | 1 |  | claude-haiku-5-5 | 4781 | end | 457 | 828 | 546 | 0 | 173 |  |
| 59 | fc_blackspring | narrate | c16/text | 1 |  | claude-haiku-5-5 | 7354 | end | 657 | 1074 | 546 | 0 | 406 |  |
| 60 | fc_blackspring | narrate | c17/text | 1 |  | claude-haiku-5-5 | 6788 | end | 599 | 988 | 546 | 0 | 348 |  |
| 61 | fc_blackspring | narrate | c18/text | 1 |  | claude-haiku-5-5 | 6587 | end | 611 | 980 | 546 | 0 | 287 |  |
| 62 | fc_blackspring | narrate | c19/text | 1 |  | claude-haiku-5-5 | 4713 | end | 457 | 642 | 546 | 0 | 227 |  |
| 63 | bq_nagi | narrate | c1/text | 1 |  | claude-haiku-5-5 | 6141 | end | 652 | 859 | 546 | 0 | 355 |  |
| 64 | bq_nagi | narrate | / | 1 |  | claude-haiku-5-5 | 5085 | end | 498 | 768 | 546 | 0 | 292 |  |
| 65 | bq_nagi | narrate | c2/text | 1 |  | claude-haiku-5-5 | 5633 | end | 527 | 792 | 546 | 0 | 232 |  |
| 66 | bq_fengfeng | narrate | c3/text | 1 |  | claude-haiku-5-5 | 4173 | end | 523 | 591 | 546 | 0 | 217 |  |
| 67 | bq_fengfeng | narrate | c4/text | 1 |  | claude-haiku-5-5 | 11618 | end | 844 | 2061 | 546 | 0 | 356 |  |
| 68 | bq_sanmao | narrate | c6/text | 1 |  | claude-haiku-5-5 | 7125 | end | 632 | 1033 | 546 | 0 | 409 |  |
| 69 | bq_sanmao | narrate | c7/text | 1 |  | claude-haiku-5-5 | 6878 | end | 697 | 1127 | 546 | 0 | 277 |  |
| 70 | bq_sanmao | narrate | c8/text | 1 |  | claude-haiku-5-5 | 12158 | end | 989 | 2203 | 546 | 0 | 420 |  |
| 71 | bq_shentang | narrate | c9/text | 1 |  | claude-haiku-5-5 | 5746 | end | 640 | 812 | 546 | 0 | 248 |  |
| 72 | bq_shentang | narrate | c10/text | 1 |  | claude-haiku-5-5 | 10881 | end | 822 | 1648 | 546 | 0 | 416 |  |
| 73 | bq_enya | narrate | c12/text | 1 |  | claude-haiku-5-5 | 10311 | end | 664 | 1527 | 546 | 0 | 357 |  |
| 74 | bq_enya | narrate | c13/text | 1 |  | claude-haiku-5-5 | 10900 | end | 818 | 1900 | 546 | 0 | 397 |  |
| 75 | bq_dolly | narrate | c14/text | 1 |  | claude-haiku-5-5 | 4277 | end | 459 | 571 | 546 | 0 | 256 |  |
| 76 | bq_dolly | narrate | / | 1 |  | claude-haiku-5-5 | 4366 | end | 498 | 673 | 546 | 0 | 283 |  |
| 77 | bq_dolly | scene_gate | c15/gate | 1 | 是 | claude-haiku-5-5 | 1691 | end | 1179 | 131 | 979 | 0 | 162 |  |
| 78 | bq_dolly | narrate | c15/text | 1 | 是 | claude-haiku-5-5 | 7793 | end | 905 | 1135 | 546 | 0 | 485 |  |
| 79 | bq_dolly | reward | c16/reward | 1 | 是 | claude-haiku-5-5 | 1615 | end | 2336 | 136 | 0 | 0 | 15 |  |
| 80 | bq_dolly | sex_record | c16/sex | 1 | 是 | claude-haiku-5-5 | 5021 | end | 850 | 601 | 638 | 0 | 109 |  |
| 81 | bq_dolly | sink | c16/sink | 1 | 是 | claude-haiku-5-5 | 3880 | end | 762 | 449 | 601 | 0 | 91 |  |
| 82 | bq_dolly | tendency | c16/tend | 1 | 是 | claude-haiku-5-5 | 1074 | end | 604 | 10 | 527 | 0 | 11 |  |
| 83 | bq_dolly | relate | c16/relate | 1 | 是 | claude-haiku-5-5 | 2708 | end | 446 | 125 | 535 | 0 | 40 |  |
| 84 | bq_dolly | narrate | c16/text | 1 | 是 | claude-haiku-5-5 | 13117 | end | 1531 | 2301 | 546 | 0 | 530 |  |
| 85 | bq_dolly | narrate | c17/text | 1 |  | claude-haiku-5-5 | 11053 | end | 756 | 1666 | 546 | 0 | 332 |  |
| 86 | os_touka | narrate | c19/text | 1 |  | claude-haiku-5-5 | 5293 | end | 519 | 762 | 546 | 0 | 237 |  |
| 87 | os_touka | narrate | c20/text | 1 |  | claude-haiku-5-5 | 5953 | end | 619 | 890 | 546 | 0 | 239 |  |
| 88 | os_touka | scene_gate | c21/gate | 1 | 是 | claude-haiku-5-5 | 1320 | end | 1056 | 98 | 979 | 0 | 127 |  |
| 89 | os_touka | scene_gate | c21/gate | 2 | 是 | claude-haiku-5-5 | 2967 | end | 1105 | 362 | 979 | 0 | 112 |  |
