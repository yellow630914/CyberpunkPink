# 0s 重驗 0dn 帳本

自動產生（tests/real-ai；2026-12-10T09:03:36.890Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 68 | 78214 | 93327 | 77588 | 0 | 0 | 0 | 586.1 | 0.0553 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| （開局前） | 68 | narrate | 249129 | 0 | 0.0553 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 7715 | end | 1341 | 1148 | 1141 | 0 | 527 |  |
| 2 | （開局前） | narrate | c3/text | 1 |  | claude-haiku-5-5 | 8955 | end | 1111 | 1331 | 1141 | 0 | 504 |  |
| 3 | （開局前） | narrate | c4/text | 1 |  | claude-haiku-5-5 | 10096 | end | 1060 | 1694 | 1141 | 0 | 399 |  |
| 4 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 8546 | end | 774 | 1227 | 1141 | 0 | 151 |  |
| 5 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 8718 | end | 562 | 1307 | 1141 | 0 | 137 |  |
| 6 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 9121 | end | 830 | 1357 | 1141 | 0 | 173 |  |
| 7 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 5919 | end | 688 | 1002 | 1141 | 0 | 141 |  |
| 8 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 7473 | end | 648 | 1272 | 1141 | 0 | 136 |  |
| 9 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 7645 | end | 670 | 1389 | 1141 | 0 | 142 |  |
| 10 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 7482 | end | 1090 | 1347 | 1141 | 0 | 221 |  |
| 11 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 8782 | end | 572 | 1395 | 1141 | 0 | 156 |  |
| 12 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 6774 | end | 874 | 1210 | 1141 | 0 | 177 |  |
| 13 | （開局前） | narrate | c5/text | 1 |  | claude-haiku-5-5 | 9999 | end | 3628 | 1500 | 1141 | 0 | 557 |  |
| 14 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 10192 | end | 1381 | 1739 | 1141 | 0 | 409 |  |
| 15 | （開局前） | narrate | c3/text | 1 |  | claude-haiku-5-5 | 9978 | end | 1142 | 1439 | 1141 | 0 | 527 |  |
| 16 | （開局前） | narrate | c4/text | 1 |  | claude-haiku-5-5 | 7156 | end | 1099 | 1112 | 1141 | 0 | 330 |  |
| 17 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 11627 | end | 756 | 1791 | 1141 | 0 | 202 |  |
| 18 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 9037 | end | 800 | 1422 | 1141 | 0 | 157 |  |
| 19 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 7398 | end | 634 | 1104 | 1141 | 0 | 143 |  |
| 20 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 6720 | end | 734 | 1169 | 1141 | 0 | 160 |  |
| 21 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 7119 | end | 584 | 1127 | 1141 | 0 | 177 |  |
| 22 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 5442 | end | 1014 | 1009 | 1141 | 0 | 193 |  |
| 23 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 7739 | end | 812 | 1212 | 1141 | 0 | 159 |  |
| 24 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 6777 | end | 540 | 1143 | 1141 | 0 | 154 |  |
| 25 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 8330 | end | 894 | 1376 | 1141 | 0 | 185 |  |
| 26 | （開局前） | narrate | c5/text | 1 |  | claude-haiku-5-5 | 9102 | end | 3796 | 1312 | 1141 | 0 | 552 |  |
| 27 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 7132 | end | 1349 | 1052 | 1141 | 0 | 456 |  |
| 28 | （開局前） | narrate | c3/text | 1 |  | claude-haiku-5-5 | 9840 | end | 1029 | 1425 | 1141 | 0 | 690 |  |
| 29 | （開局前） | narrate | c4/text | 1 |  | claude-haiku-5-5 | 8393 | end | 986 | 1246 | 1141 | 0 | 436 |  |
| 30 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 8350 | end | 780 | 1311 | 1141 | 0 | 155 |  |
| 31 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 8157 | end | 628 | 1209 | 1141 | 0 | 180 |  |
| 32 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 7908 | end | 642 | 1292 | 1141 | 0 | 185 |  |
| 33 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 5758 | end | 468 | 915 | 1141 | 0 | 112 |  |
| 34 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 6884 | end | 554 | 1205 | 1141 | 0 | 164 |  |
| 35 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 8604 | end | 562 | 1515 | 1141 | 0 | 189 |  |
| 36 | （開局前） | narrate | c5/text | 1 |  | claude-haiku-5-5 | 16639 | end | 3133 | 2556 | 1141 | 0 | 902 |  |
| 37 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 12186 | end | 1341 | 1947 | 1141 | 0 | 545 |  |
| 38 | （開局前） | narrate | c3/text | 1 |  | claude-haiku-5-5 | 12923 | end | 2905 | 2031 | 1141 | 0 | 861 |  |
| 39 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 7625 | end | 1381 | 1157 | 1141 | 0 | 351 |  |
| 40 | （開局前） | narrate | c3/text | 1 |  | claude-haiku-5-5 | 4944 | end | 2819 | 742 | 1141 | 0 | 627 |  |
| 41 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 7162 | end | 1349 | 1034 | 1141 | 0 | 478 |  |
| 42 | （開局前） | narrate | c3/text | 1 |  | claude-haiku-5-5 | 11300 | end | 2922 | 1659 | 1141 | 0 | 957 |  |
| 43 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 9462 | end | 1341 | 1338 | 1141 | 0 | 600 |  |
| 44 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 12241 | end | 1381 | 2085 | 1141 | 0 | 503 |  |
| 45 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 10296 | end | 1349 | 1796 | 1141 | 0 | 460 |  |
| 46 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 7942 | end | 1419 | 1201 | 1141 | 0 | 391 |  |
| 47 | （開局前） | narrate | c3/text | 1 |  | claude-haiku-5-5 | 8115 | end | 1072 | 1218 | 1141 | 0 | 469 |  |
| 48 | （開局前） | narrate | c4/text | 1 |  | claude-haiku-5-5 | 9629 | end | 921 | 1602 | 1141 | 0 | 353 |  |
| 49 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 8650 | end | 572 | 1396 | 1141 | 0 | 186 |  |
| 50 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 7704 | end | 532 | 1289 | 1141 | 0 | 202 |  |
| 51 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 8782 | end | 602 | 1313 | 1141 | 0 | 134 |  |
| 52 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 5879 | end | 468 | 908 | 1141 | 0 | 92 |  |
| 53 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 7083 | end | 536 | 1266 | 1141 | 0 | 122 |  |
| 54 | （開局前） | narrate | c5/text | 1 |  | claude-haiku-5-5 | 13422 | end | 2267 | 2296 | 1141 | 0 | 538 |  |
| 55 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 9975 | end | 1341 | 1750 | 1141 | 0 | 443 |  |
| 56 | （開局前） | narrate | c4/text | 1 |  | claude-haiku-5-5 | 8722 | end | 1115 | 1287 | 1141 | 0 | 550 |  |
| 57 | （開局前） | narrate | c5/text | 1 |  | claude-haiku-5-5 | 10257 | end | 1136 | 1736 | 1141 | 0 | 354 |  |
| 58 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 7726 | end | 774 | 1127 | 1141 | 0 | 175 |  |
| 59 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 7504 | end | 628 | 1176 | 1141 | 0 | 150 |  |
| 60 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 7712 | end | 680 | 1303 | 1141 | 0 | 176 |  |
| 61 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 7657 | end | 598 | 1372 | 1141 | 0 | 183 |  |
| 62 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 6432 | end | 554 | 950 | 1141 | 0 | 130 |  |
| 63 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 8859 | end | 532 | 1428 | 1141 | 0 | 130 |  |
| 64 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 7269 | end | 584 | 1304 | 1141 | 0 | 186 |  |
| 65 | （開局前） | narrate | c6/text | 1 |  | claude-haiku-5-5 | 10920 | end | 3529 | 1653 | 1141 | 0 | 669 |  |
| 66 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 7862 | end | 1337 | 1134 | 1141 | 0 | 484 |  |
| 67 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 10353 | end | 1337 | 1779 | 1141 | 0 | 484 |  |
| 68 | （開局前） | narrate | c1/text | 1 |  | claude-haiku-5-5 | 7981 | end | 727 | 1190 | 1141 | 0 | 460 |  |
