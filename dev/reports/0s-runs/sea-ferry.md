# 0s 內海 ferry 帳本

自動產生（tests/real-ai；2026-12-10T04:38:14.957Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 85 | 52654 | 67777 | 62730 | 0 | 0 | 0 | 468.4 | 0.0398 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| 清開場的事 | 1 | narrate | 2912 | 0 | 0.0008 |
| 搭話：到哪算哪 | 1 | narrate | 2606 | 0 | 0.0007 |
| 搭話：夜露死苦 | 1 | narrate | 2097 | 0 | 0.0004 |
| 搭話：愛與正義 | 1 | narrate | 2446 | 0 | 0.0006 |
| 睡一覺 | 8 | narrate | 18514 | 0 | 0.0036 |
| 看看攤子 | 11 | narrate | 20858 | 0 | 0.0042 |
| 攤子之後眼前的事 | 3 | narrate | 6369 | 0 | 0.0015 |
| 拔線 | 8 | narrate | 20564 | 0 | 0.0047 |
| 潛入深海（拔線沒成） | 7 | narrate | 14829 | 0 | 0.0032 |
| 海域 sea_3（深度 1，海況 high_tide）：第 2 層之後 | 1 | narrate | 2008 | 0 | 0.0004 |
| 繞過：過牆來到渡口 | 4 | narrate | 6752 | 0 | 0.0013 |
| 第 2 次進渡口：眼前的事 | 3 | narrate | 6150 | 0 | 0.0014 |
| 搭話：鎖匠 | 1 | narrate | 2095 | 0 | 0.0004 |
| 搭話：好多手 | 1 | narrate | 2129 | 0 | 0.0005 |
| 搭話：今晚幾位 | 1 | narrate | 2097 | 0 | 0.0004 |
| 海域 sea_7（深度 1，海況 wall_quake）：第 2 層之後 | 1 | narrate | 2458 | 0 | 0.0006 |
| 第 3 次進渡口：眼前的事 | 3 | narrate | 5877 | 0 | 0.0012 |
| 搭話：女僕長 | 2 | narrate | 3741 | 0 | 0.0007 |
| 搭話：大家 | 1 | narrate | 2069 | 0 | 0.0004 |
| 搭話：噓 | 1 | narrate | 2295 | 0 | 0.0006 |
| 海域 sea_6（深度 1，海況 calm）：第 2 層之後 | 1 | narrate | 1711 | 0 | 0.0002 |
| 第 4 次進渡口：眼前的事 | 3 | narrate | 6721 | 0 | 0.0017 |
| 搭話：典藏室 | 3 | narrate | 6110 | 0 | 0.0013 |
| 搭話：神父不在 | 1 | narrate | 2535 | 0 | 0.0007 |
| 搭話：請低頭 | 1 | narrate | 2158 | 0 | 0.0005 |
| 海域 sea_2（深度 1，海況 passing_ai）：第 2 層之後 | 1 | narrate | 2116 | 0 | 0.0004 |
| 第 5 次進渡口：眼前的事 | 3 | narrate | 5967 | 0 | 0.0013 |
| 搭話：初見 | 2 | narrate | 4241 | 0 | 0.0009 |
| 搭話：這杯我請 | 2 | narrate | 4697 | 0 | 0.0011 |
| 搭話：小尾巴 | 2 | narrate | 4082 | 0 | 0.0008 |
| 海域 sea_5（深度 1，海況 dream_rain）：第 2 層之後 | 1 | narrate | 2201 | 0 | 0.0005 |
| 搭話：安可 | 1 | narrate | 2446 | 0 | 0.0006 |
| 海域 sea_7（深度 1，海況 neap）：第 2 層之後 | 1 | narrate | 2262 | 0 | 0.0005 |
| 搭話：嗷 | 1 | narrate | 2245 | 0 | 0.0005 |
| 海域 sea_3（深度 1，海況 dream_rain）：第 2 層之後 | 1 | narrate | 2296 | 0 | 0.0005 |
| 搭話：媽咪 | 1 | narrate | 2507 | 0 | 0.0006 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 清開場的事 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 10019 | end | 727 | 1447 | 738 | 0 | 581 |  |
| 2 | 搭話：到哪算哪 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 8175 | end | 617 | 1251 | 738 | 0 | 458 |  |
| 3 | 搭話：夜露死苦 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 4404 | end | 656 | 703 | 738 | 0 | 145 |  |
| 4 | 搭話：愛與正義 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 6233 | end | 609 | 1099 | 738 | 0 | 217 |  |
| 5 | 睡一覺 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 4991 | end | 873 | 758 | 738 | 0 | 177 |  |
| 6 | 看看攤子 | narrate | c6/text | 1 |  | claude-haiku-5-5 | 2906 | end | 544 | 370 | 738 | 0 | 184 |  |
| 7 | 看看攤子 | narrate | / | 1 |  | claude-haiku-5-5 | 4732 | end | 446 | 684 | 738 | 0 | 305 |  |
| 8 | 攤子之後眼前的事 | narrate | c7/text | 1 |  | claude-haiku-5-5 | 4833 | end | 537 | 775 | 738 | 0 | 133 |  |
| 9 | 拔線 | narrate | c8/text | 1 |  | claude-haiku-5-5 | 6900 | end | 863 | 951 | 738 | 0 | 300 |  |
| 10 | 潛入深海（拔線沒成） | narrate | c9/text | 1 |  | claude-haiku-5-5 | 6053 | end | 617 | 882 | 738 | 0 | 265 |  |
| 11 | 海域 sea_3（深度 1，海況 high_tide）：第 2 層之後 | narrate | c10/text | 1 |  | claude-haiku-5-5 | 4360 | end | 646 | 624 | 738 | 0 | 212 |  |
| 12 | 繞過：過牆來到渡口 | narrate | / | 1 |  | claude-haiku-5-5 | 5271 | end | 388 | 786 | 738 | 0 | 341 |  |
| 13 | 第 2 次進渡口：眼前的事 | narrate | c11/text | 1 |  | claude-haiku-5-5 | 4730 | end | 568 | 682 | 738 | 0 | 228 |  |
| 14 | 第 2 次進渡口：眼前的事 | narrate | / | 1 |  | claude-haiku-5-5 | 5663 | end | 298 | 768 | 738 | 0 | 362 |  |
| 15 | 第 2 次進渡口：眼前的事 | narrate | c12/text | 1 |  | claude-haiku-5-5 | 6458 | end | 685 | 935 | 738 | 0 | 292 |  |
| 16 | 搭話：鎖匠 | narrate | c13/text | 1 |  | claude-haiku-5-5 | 5155 | end | 603 | 754 | 738 | 0 | 215 |  |
| 17 | 搭話：好多手 | narrate | c14/text | 1 |  | claude-haiku-5-5 | 5197 | end | 632 | 759 | 738 | 0 | 302 |  |
| 18 | 搭話：今晚幾位 | narrate | c15/text | 1 |  | claude-haiku-5-5 | 5058 | end | 611 | 748 | 738 | 0 | 280 |  |
| 19 | 睡一覺 | narrate | c16/text | 1 |  | claude-haiku-5-5 | 5674 | end | 869 | 791 | 738 | 0 | 279 |  |
| 20 | 看看攤子 | narrate | c17/text | 1 |  | claude-haiku-5-5 | 4004 | end | 546 | 495 | 738 | 0 | 149 |  |
| 21 | 拔線 | narrate | c18/text | 1 |  | claude-haiku-5-5 | 6598 | end | 853 | 1028 | 738 | 0 | 382 |  |
| 22 | 潛入深海（拔線沒成） | narrate | c19/text | 1 |  | claude-haiku-5-5 | 6951 | end | 609 | 965 | 738 | 0 | 358 |  |
| 23 | 海域 sea_7（深度 1，海況 wall_quake）：第 2 層之後 | narrate | c20/text | 1 |  | claude-haiku-5-5 | 6745 | end | 646 | 1074 | 738 | 0 | 280 |  |
| 24 | 繞過：過牆來到渡口 | narrate | / | 1 |  | claude-haiku-5-5 | 3160 | end | 388 | 343 | 738 | 0 | 300 |  |
| 25 | 第 3 次進渡口：眼前的事 | narrate | c21/text | 1 |  | claude-haiku-5-5 | 4413 | end | 564 | 662 | 738 | 0 | 181 |  |
| 26 | 第 3 次進渡口：眼前的事 | narrate | / | 1 |  | claude-haiku-5-5 | 4535 | end | 298 | 628 | 738 | 0 | 254 |  |
| 27 | 第 3 次進渡口：眼前的事 | narrate | c22/text | 1 |  | claude-haiku-5-5 | 5729 | end | 681 | 830 | 738 | 0 | 275 |  |
| 28 | 搭話：女僕長 | narrate | c23/text | 1 |  | claude-haiku-5-5 | 5093 | end | 593 | 781 | 738 | 0 | 195 |  |
| 29 | 搭話：大家 | narrate | c24/text | 1 |  | claude-haiku-5-5 | 4949 | end | 614 | 717 | 738 | 0 | 214 |  |
| 30 | 搭話：噓 | narrate | c25/text | 1 |  | claude-haiku-5-5 | 6429 | end | 577 | 980 | 738 | 0 | 314 |  |
| 31 | 睡一覺 | narrate | c26/text | 1 |  | claude-haiku-5-5 | 7072 | end | 859 | 975 | 738 | 0 | 386 |  |
| 32 | 看看攤子 | narrate | c27/text | 1 |  | claude-haiku-5-5 | 3296 | end | 538 | 442 | 738 | 0 | 166 |  |
| 33 | 拔線 | narrate | c28/text | 1 |  | claude-haiku-5-5 | 8026 | end | 851 | 1329 | 738 | 0 | 375 |  |
| 34 | 潛入深海（拔線沒成） | narrate | c29/text | 1 |  | claude-haiku-5-5 | 5321 | end | 605 | 802 | 738 | 0 | 280 |  |
| 35 | 海域 sea_6（深度 1，海況 calm）：第 2 層之後 | narrate | c30/text | 1 |  | claude-haiku-5-5 | 3203 | end | 646 | 327 | 738 | 0 | 268 |  |
| 36 | 繞過：過牆來到渡口 | narrate | / | 1 |  | claude-haiku-5-5 | 3083 | end | 388 | 343 | 738 | 0 | 286 |  |
| 37 | 第 4 次進渡口：眼前的事 | narrate | c31/text | 1 |  | claude-haiku-5-5 | 4981 | end | 568 | 774 | 738 | 0 | 217 |  |
| 38 | 第 4 次進渡口：眼前的事 | narrate | / | 1 |  | claude-haiku-5-5 | 4800 | end | 298 | 679 | 738 | 0 | 302 |  |
| 39 | 第 4 次進渡口：眼前的事 | narrate | c32/text | 1 |  | claude-haiku-5-5 | 8788 | end | 691 | 1497 | 738 | 0 | 352 |  |
| 40 | 搭話：典藏室 | narrate | c33/text | 1 |  | claude-haiku-5-5 | 2622 | end | 597 | 288 | 738 | 0 | 260 |  |
| 41 | 搭話：神父不在 | narrate | c34/text | 1 |  | claude-haiku-5-5 | 7060 | end | 634 | 1163 | 738 | 0 | 192 |  |
| 42 | 搭話：請低頭 | narrate | c35/text | 1 |  | claude-haiku-5-5 | 6155 | end | 597 | 823 | 738 | 0 | 92 |  |
| 43 | 睡一覺 | narrate | c36/text | 1 |  | claude-haiku-5-5 | 2782 | end | 867 | 291 | 738 | 0 | 239 |  |
| 44 | 看看攤子 | narrate | c37/text | 1 |  | claude-haiku-5-5 | 3546 | end | 542 | 543 | 738 | 0 | 151 |  |
| 45 | 拔線 | narrate | c38/text | 1 |  | claude-haiku-5-5 | 6122 | end | 855 | 901 | 738 | 0 | 333 |  |
| 46 | 潛入深海（拔線沒成） | narrate | c39/text | 1 |  | claude-haiku-5-5 | 5034 | end | 609 | 690 | 738 | 0 | 299 |  |
| 47 | 海域 sea_2（深度 1，海況 passing_ai）：第 2 層之後 | narrate | c40/text | 1 |  | claude-haiku-5-5 | 5435 | end | 646 | 732 | 738 | 0 | 333 |  |
| 48 | 繞過：過牆來到渡口 | narrate | / | 1 |  | claude-haiku-5-5 | 6069 | end | 388 | 776 | 738 | 0 | 445 |  |
| 49 | 第 5 次進渡口：眼前的事 | narrate | c41/text | 1 |  | claude-haiku-5-5 | 4877 | end | 566 | 777 | 738 | 0 | 137 |  |
| 50 | 第 5 次進渡口：眼前的事 | narrate | / | 1 |  | claude-haiku-5-5 | 4443 | end | 298 | 700 | 738 | 0 | 213 |  |
| 51 | 第 5 次進渡口：眼前的事 | narrate | c42/text | 1 |  | claude-haiku-5-5 | 5692 | end | 616 | 796 | 738 | 0 | 131 |  |
| 52 | 搭話：初見 | narrate | c43/text | 1 |  | claude-haiku-5-5 | 5610 | end | 583 | 876 | 738 | 0 | 229 |  |
| 53 | 搭話：這杯我請 | narrate | c44/text | 1 |  | claude-haiku-5-5 | 6987 | end | 640 | 1191 | 738 | 0 | 293 |  |
| 54 | 搭話：小尾巴 | narrate | c45/text | 1 |  | claude-haiku-5-5 | 3604 | end | 607 | 390 | 738 | 0 | 328 |  |
| 55 | 睡一覺 | narrate | c46/text | 1 |  | claude-haiku-5-5 | 6197 | end | 871 | 908 | 738 | 0 | 308 |  |
| 56 | 看看攤子 | narrate | c47/text | 1 |  | claude-haiku-5-5 | 4627 | end | 544 | 554 | 738 | 0 | 179 |  |
| 57 | 拔線 | narrate | c48/text | 1 |  | claude-haiku-5-5 | 6664 | end | 853 | 989 | 738 | 0 | 455 |  |
| 58 | 潛入深海（拔線沒成） | narrate | c49/text | 1 |  | claude-haiku-5-5 | 4975 | end | 607 | 689 | 738 | 0 | 250 |  |
| 59 | 海域 sea_5（深度 1，海況 dream_rain）：第 2 層之後 | narrate | c50/text | 1 |  | claude-haiku-5-5 | 5647 | end | 646 | 817 | 738 | 0 | 311 |  |
| 60 | 搭話：初見 | narrate | c51/text | 1 |  | claude-haiku-5-5 | 5476 | end | 577 | 729 | 738 | 0 | 233 |  |
| 61 | 搭話：安可 | narrate | c52/text | 1 |  | claude-haiku-5-5 | 7915 | end | 614 | 1094 | 738 | 0 | 255 |  |
| 62 | 搭話：典藏室 | narrate | c53/text | 1 |  | claude-haiku-5-5 | 5603 | end | 593 | 860 | 738 | 0 | 197 |  |
| 63 | 睡一覺 | narrate | c54/text | 1 |  | claude-haiku-5-5 | 5057 | end | 863 | 795 | 738 | 0 | 297 |  |
| 64 | 看看攤子 | narrate | c55/text | 1 |  | claude-haiku-5-5 | 2952 | end | 542 | 350 | 738 | 0 | 304 |  |
| 65 | 看看攤子 | narrate | / | 1 |  | claude-haiku-5-5 | 6547 | end | 446 | 1164 | 738 | 0 | 315 |  |
| 66 | 攤子之後眼前的事 | narrate | c56/text | 1 |  | claude-haiku-5-5 | 7841 | end | 535 | 863 | 738 | 0 | 184 |  |
| 67 | 拔線 | narrate | c57/text | 1 |  | claude-haiku-5-5 | 6818 | end | 845 | 931 | 738 | 0 | 414 |  |
| 68 | 潛入深海（拔線沒成） | narrate | c58/text | 1 |  | claude-haiku-5-5 | 5755 | end | 601 | 843 | 738 | 0 | 253 |  |
| 69 | 海域 sea_7（深度 1，海況 neap）：第 2 層之後 | narrate | c59/text | 1 |  | claude-haiku-5-5 | 7387 | end | 646 | 878 | 738 | 0 | 416 |  |
| 70 | 搭話：小尾巴 | narrate | c60/text | 1 |  | claude-haiku-5-5 | 6795 | end | 603 | 1006 | 738 | 0 | 308 |  |
| 71 | 搭話：嗷 | narrate | c61/text | 1 |  | claude-haiku-5-5 | 6480 | end | 630 | 877 | 738 | 0 | 259 |  |
| 72 | 搭話：這杯我請 | narrate | c62/text | 1 |  | claude-haiku-5-5 | 5256 | end | 603 | 787 | 738 | 0 | 260 |  |
| 73 | 睡一覺 | narrate | c63/text | 1 |  | claude-haiku-5-5 | 2711 | end | 867 | 293 | 738 | 0 | 243 |  |
| 74 | 看看攤子 | narrate | c64/text | 1 |  | claude-haiku-5-5 | 4080 | end | 544 | 635 | 738 | 0 | 147 |  |
| 75 | 拔線 | narrate | c65/text | 1 |  | claude-haiku-5-5 | 8103 | end | 855 | 1109 | 738 | 0 | 435 |  |
| 76 | 潛入深海（拔線沒成） | narrate | c66/text | 1 |  | claude-haiku-5-5 | 3582 | end | 609 | 535 | 738 | 0 | 191 |  |
| 77 | 海域 sea_3（深度 1，海況 dream_rain）：第 2 層之後 | narrate | c67/text | 1 |  | claude-haiku-5-5 | 6261 | end | 646 | 912 | 738 | 0 | 330 |  |
| 78 | 搭話：典藏室 | narrate | c68/text | 1 |  | claude-haiku-5-5 | 6373 | end | 597 | 961 | 738 | 0 | 298 |  |
| 79 | 搭話：媽咪 | narrate | c69/text | 1 |  | claude-haiku-5-5 | 6522 | end | 634 | 1135 | 738 | 0 | 270 |  |
| 80 | 搭話：女僕長 | narrate | c70/text | 1 |  | claude-haiku-5-5 | 2504 | end | 597 | 294 | 738 | 0 | 255 |  |
| 81 | 睡一覺 | narrate | c71/text | 1 |  | claude-haiku-5-5 | 8758 | end | 867 | 863 | 738 | 0 | 295 |  |
| 82 | 看看攤子 | narrate | c72/text | 1 |  | claude-haiku-5-5 | 4269 | end | 542 | 651 | 738 | 0 | 169 |  |
| 83 | 看看攤子 | narrate | / | 1 |  | claude-haiku-5-5 | 6587 | end | 446 | 1172 | 738 | 0 | 307 |  |
| 84 | 攤子之後眼前的事 | narrate | c73/text | 1 |  | claude-haiku-5-5 | 5687 | end | 535 | 910 | 738 | 0 | 178 |  |
| 85 | 拔線 | narrate | c74/text | 1 |  | claude-haiku-5-5 | 4961 | end | 649 | 798 | 738 | 0 | 152 |  |

## 觀察

- 拔線之後還在渡口：（沒拔成，渡口這次不能再拔）；改潛入深海再上浮
