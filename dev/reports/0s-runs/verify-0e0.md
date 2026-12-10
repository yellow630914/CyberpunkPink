# 0s 重驗 0e0 帳本

自動產生（tests/real-ai；2026-12-10T13:32:02.627Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 87 | 96184 | 98294 | 126684 | 5042 | 0 | 0 | 634.6 | 0.0607 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| （開局前） | 87 | narrate、scene_gate、sex_record、sink、tendency、relate | 326204 | 0 | 0.0607 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 10671 | end | 1595 | 1514 | 0 | 1564 | 581 |  |
| 2 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 7929 | end | 1557 | 1174 | 1564 | 0 | 501 |  |
| 3 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 13775 | end | 1525 | 2255 | 1564 | 0 | 602 |  |
| 4 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 13844 | end | 1517 | 2359 | 1564 | 0 | 593 |  |
| 5 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 8737 | end | 1519 | 1353 | 1564 | 0 | 421 |  |
| 6 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 12297 | end | 1525 | 2208 | 1564 | 0 | 560 |  |
| 7 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 9662 | end | 1513 | 1449 | 1564 | 0 | 607 |  |
| 8 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 12910 | end | 1595 | 2249 | 1564 | 0 | 515 |  |
| 9 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 14879 | end | 1525 | 2640 | 1564 | 0 | 552 |  |
| 10 | （開局前） | narrate | c3/text | 1 |  | claude-haiku-5-5 | 7777 | end | 1619 | 1221 | 1564 | 0 | 230 |  |
| 11 | （開局前） | narrate | c4/text | 1 |  | claude-haiku-5-5 | 7755 | end | 1140 | 1248 | 1564 | 0 | 402 |  |
| 12 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 8468 | end | 951 | 1134 | 1564 | 0 | 147 |  |
| 13 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 6442 | end | 929 | 932 | 1564 | 0 | 139 |  |
| 14 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 6739 | end | 833 | 1008 | 1564 | 0 | 157 |  |
| 15 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 5052 | end | 633 | 730 | 1564 | 0 | 109 |  |
| 16 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 6528 | end | 891 | 1152 | 1564 | 0 | 155 |  |
| 17 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 6134 | end | 911 | 994 | 1564 | 0 | 151 |  |
| 18 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 6053 | end | 737 | 952 | 1564 | 0 | 128 |  |
| 19 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 10155 | end | 1199 | 1823 | 1564 | 0 | 222 |  |
| 20 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 5784 | end | 607 | 926 | 1564 | 0 | 100 |  |
| 21 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 5920 | end | 1029 | 979 | 1564 | 0 | 165 |  |
| 22 | （開局前） | narrate | c5/text | 1 |  | claude-haiku-5-5 | 9779 | end | 3731 | 1497 | 1564 | 0 | 551 |  |
| 23 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 6314 | end | 593 | 1198 | 1564 | 0 | 308 |  |
| 24 | （開局前） | narrate | c6/text | 1 |  | claude-haiku-5-5 | 7639 | end | 871 | 1301 | 1564 | 0 | 166 |  |
| 25 | （開局前） | scene_gate | c7/gate | 1 | 是 | claude-haiku-5-5 | 1360 | end | 679 | 113 | 0 | 979 | 142 |  |
| 26 | （開局前） | narrate | c7/text | 1 | 是 | claude-haiku-5-5 | 6035 | end | 880 | 921 | 1564 | 0 | 283 |  |
| 27 | （開局前） | sex_record | c8/sex | 1 | 是 | claude-haiku-5-5 | 3002 | end | 588 | 292 | 0 | 737 | 100 |  |
| 28 | （開局前） | sink | c8/sink | 1 | 是 | claude-haiku-5-5 | 3299 | end | 555 | 410 | 0 | 601 | 91 |  |
| 29 | （開局前） | tendency | c8/tend | 1 | 是 | claude-haiku-5-5 | 827 | end | 394 | 10 | 0 | 527 | 11 |  |
| 30 | （開局前） | relate | c8/relate | 1 |  | claude-haiku-5-5 | 2416 | end | 436 | 143 | 0 | 634 | 40 |  |
| 31 | （開局前） | narrate | c8/text | 1 | 是 | claude-haiku-5-5 | 14169 | end | 1414 | 2562 | 1564 | 0 | 674 |  |
| 32 | （開局前） | narrate | c9/text | 1 |  | claude-haiku-5-5 | 6246 | end | 775 | 1026 | 1564 | 0 | 332 |  |
| 33 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 10035 | end | 1525 | 1425 | 1564 | 0 | 619 |  |
| 34 | （開局前） | narrate | c3/text | 1 |  | claude-haiku-5-5 | 8118 | end | 1631 | 1320 | 1564 | 0 | 402 |  |
| 35 | （開局前） | narrate | c4/text | 1 |  | claude-haiku-5-5 | 7636 | end | 1152 | 1191 | 1564 | 0 | 407 |  |
| 36 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 9093 | end | 949 | 1125 | 1564 | 0 | 145 |  |
| 37 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 7359 | end | 761 | 870 | 1564 | 0 | 115 |  |
| 38 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 9658 | end | 967 | 1311 | 1564 | 0 | 175 |  |
| 39 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 6194 | end | 651 | 927 | 1564 | 0 | 107 |  |
| 40 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 7299 | end | 1055 | 1146 | 1564 | 0 | 130 |  |
| 41 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 6159 | end | 793 | 855 | 1564 | 0 | 113 |  |
| 42 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 7599 | end | 851 | 1275 | 1564 | 0 | 156 |  |
| 43 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 6644 | end | 639 | 805 | 1564 | 0 | 94 |  |
| 44 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 5433 | end | 901 | 847 | 1564 | 0 | 117 |  |
| 45 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 6863 | end | 651 | 1152 | 1564 | 0 | 72 |  |
| 46 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 6100 | end | 1017 | 1061 | 1564 | 0 | 188 |  |
| 47 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 2367 | end | 771 | 199 | 1564 | 0 | 156 |  |
| 48 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 5895 | end | 789 | 923 | 1564 | 0 | 96 |  |
| 49 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 6067 | end | 877 | 872 | 1564 | 0 | 130 |  |
| 50 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 5904 | end | 643 | 867 | 1564 | 0 | 113 |  |
| 51 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 8770 | end | 981 | 1405 | 1564 | 0 | 159 |  |
| 52 | （開局前） | narrate | c5/text | 1 |  | claude-haiku-5-5 | 10557 | end | 3823 | 1711 | 1564 | 0 | 400 |  |
| 53 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 6903 | end | 593 | 1261 | 1564 | 0 | 269 |  |
| 54 | （開局前） | narrate | c6/text | 1 |  | claude-haiku-5-5 | 7039 | end | 877 | 1091 | 1564 | 0 | 270 |  |
| 55 | （開局前） | narrate | c7/text | 1 |  | claude-haiku-5-5 | 8336 | end | 880 | 1134 | 1564 | 0 | 196 |  |
| 56 | （開局前） | narrate | c8/text | 1 |  | claude-haiku-5-5 | 7546 | end | 787 | 1390 | 1564 | 0 | 297 |  |
| 57 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 11484 | end | 1513 | 2059 | 1564 | 0 | 475 |  |
| 58 | （開局前） | narrate | c3/text | 1 |  | claude-haiku-5-5 | 8002 | end | 1671 | 1224 | 1564 | 0 | 389 |  |
| 59 | （開局前） | narrate | c4/text | 1 |  | claude-haiku-5-5 | 6722 | end | 1164 | 1110 | 1564 | 0 | 291 |  |
| 60 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 9616 | end | 947 | 1026 | 1564 | 0 | 107 |  |
| 61 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 6530 | end | 877 | 980 | 1564 | 0 | 150 |  |
| 62 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 8796 | end | 837 | 1108 | 1564 | 0 | 149 |  |
| 63 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 7039 | end | 801 | 1193 | 1564 | 0 | 129 |  |
| 64 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 8872 | end | 1091 | 1446 | 1564 | 0 | 168 |  |
| 65 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 6273 | end | 809 | 1017 | 1564 | 0 | 143 |  |
| 66 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 7093 | end | 961 | 1110 | 1564 | 0 | 162 |  |
| 67 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 6782 | end | 731 | 1031 | 1564 | 0 | 93 |  |
| 68 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 5839 | end | 721 | 877 | 1564 | 0 | 139 |  |
| 69 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 2137 | end | 865 | 233 | 1564 | 0 | 201 |  |
| 70 | （開局前） | narrate | c5/text | 1 |  | claude-haiku-5-5 | 5808 | end | 3873 | 942 | 1564 | 0 | 243 |  |
| 71 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 10276 | end | 1513 | 1521 | 1564 | 0 | 631 |  |
| 72 | （開局前） | narrate | c3/text | 1 |  | claude-haiku-5-5 | 7831 | end | 1659 | 1267 | 1564 | 0 | 277 |  |
| 73 | （開局前） | narrate | c4/text | 1 |  | claude-haiku-5-5 | 7124 | end | 1152 | 1113 | 1564 | 0 | 520 |  |
| 74 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 8052 | end | 905 | 1161 | 1564 | 0 | 145 |  |
| 75 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 2070 | end | 759 | 150 | 1564 | 0 | 113 |  |
| 76 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 9089 | end | 813 | 1376 | 1564 | 0 | 164 |  |
| 77 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 5367 | end | 651 | 757 | 1564 | 0 | 91 |  |
| 78 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 6089 | end | 951 | 1107 | 1564 | 0 | 182 |  |
| 79 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 1535 | end | 651 | 127 | 1564 | 0 | 102 |  |
| 80 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 6501 | end | 1003 | 1107 | 1564 | 0 | 172 |  |
| 81 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 7547 | end | 1189 | 1209 | 1564 | 0 | 199 |  |
| 82 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 5937 | end | 607 | 803 | 1564 | 0 | 87 |  |
| 83 | （開局前） | narrate | c5/text | 1 |  | claude-haiku-5-5 | 8552 | end | 3677 | 1270 | 1564 | 0 | 484 |  |
| 84 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 9473 | end | 497 | 1723 | 1564 | 0 | 464 |  |
| 85 | （開局前） | narrate | c6/text | 1 |  | claude-haiku-5-5 | 6678 | end | 855 | 1001 | 1564 | 0 | 261 |  |
| 86 | （開局前） | narrate | c7/text | 1 |  | claude-haiku-5-5 | 4907 | end | 852 | 624 | 1564 | 0 | 178 |  |
| 87 | （開局前） | narrate | c8/text | 1 |  | claude-haiku-5-5 | 4433 | end | 759 | 686 | 1564 | 0 | 159 |  |
