# 0s 內海 ferry 帳本

自動產生（tests/real-ai；2026-12-10T02:49:37.822Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 59 | 36168 | 47337 | 38055 | 0 | 0 | 0 | 319.3 | 0.0277 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| 清開場的事 | 1 | narrate | 2673 | 0 | 0.0007 |
| 搭話：到哪算哪 | 1 | narrate | 1923 | 0 | 0.0004 |
| 搭話：夜露死苦 | 1 | narrate | 2139 | 0 | 0.0005 |
| 搭話：愛與正義 | 1 | narrate | 2188 | 0 | 0.0005 |
| 睡一覺 | 5 | narrate | 12428 | 0 | 0.0029 |
| 看看攤子 | 6 | narrate | 10095 | 0 | 0.0019 |
| 攤子之後眼前的事 | 1 | narrate | 1874 | 0 | 0.0004 |
| 拔線 | 5 | narrate | 13136 | 0 | 0.0033 |
| 潛入深海（拔線沒成） | 5 | narrate | 11031 | 0 | 0.0027 |
| 海域 sea_3（深度 1，海況 high_tide）：第 2 層之後 | 1 | narrate | 2058 | 0 | 0.0005 |
| 繞過：過牆來到渡口 | 4 | narrate | 6778 | 0 | 0.0015 |
| 第 2 次進渡口：眼前的事 | 3 | narrate | 5865 | 0 | 0.0014 |
| 搭話：鎖匠 | 1 | narrate | 1586 | 0 | 0.0002 |
| 搭話：好多手 | 1 | narrate | 1829 | 0 | 0.0003 |
| 搭話：今晚幾位 | 1 | narrate | 2060 | 0 | 0.0005 |
| 海域 sea_7（深度 1，海況 wall_quake）：第 2 層之後 | 1 | narrate | 2096 | 0 | 0.0005 |
| 第 3 次進渡口：眼前的事 | 3 | narrate | 5972 | 0 | 0.0014 |
| 搭話：女僕長 | 1 | narrate | 1595 | 0 | 0.0002 |
| 搭話：大家 | 1 | narrate | 2077 | 0 | 0.0005 |
| 搭話：噓 | 1 | narrate | 2032 | 0 | 0.0005 |
| 海域 sea_6（深度 1，海況 calm）：第 2 層之後 | 1 | narrate | 2017 | 0 | 0.0004 |
| 第 4 次進渡口：眼前的事 | 3 | narrate | 5941 | 0 | 0.0014 |
| 搭話：典藏室 | 1 | narrate | 2056 | 0 | 0.0005 |
| 搭話：神父不在 | 1 | narrate | 2246 | 0 | 0.0006 |
| 搭話：請低頭 | 1 | narrate | 1950 | 0 | 0.0004 |
| 海域 sea_2（深度 1，海況 passing_ai）：第 2 層之後 | 1 | narrate | 2209 | 0 | 0.0005 |
| 第 5 次進渡口：眼前的事 | 3 | narrate | 6424 | 0 | 0.0017 |
| 搭話：初見 | 1 | narrate | 2040 | 0 | 0.0005 |
| 搭話：這杯我請 | 1 | narrate | 2035 | 0 | 0.0004 |
| 搭話：小尾巴 | 1 | narrate | 1567 | 0 | 0.0002 |
| 海域 sea_5（深度 1，海況 dream_rain）：第 2 層之後 | 1 | narrate | 1640 | 0 | 0.0002 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 清開場的事 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 8577 | end | 727 | 1301 | 645 | 0 | 511 |  |
| 2 | 搭話：到哪算哪 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 4388 | end | 617 | 661 | 645 | 0 | 156 |  |
| 3 | 搭話：夜露死苦 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 5642 | end | 656 | 838 | 645 | 0 | 291 |  |
| 4 | 搭話：愛與正義 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 6079 | end | 609 | 934 | 645 | 0 | 253 |  |
| 5 | 睡一覺 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 5847 | end | 873 | 873 | 645 | 0 | 183 |  |
| 6 | 看看攤子 | narrate | c6/text | 1 |  | claude-haiku-5-5 | 3273 | end | 544 | 484 | 645 | 0 | 156 |  |
| 7 | 看看攤子 | narrate | / | 1 |  | claude-haiku-5-5 | 3526 | end | 446 | 378 | 645 | 0 | 320 |  |
| 8 | 攤子之後眼前的事 | narrate | c7/text | 1 |  | claude-haiku-5-5 | 4414 | end | 537 | 692 | 645 | 0 | 164 |  |
| 9 | 拔線 | narrate | c8/text | 1 |  | claude-haiku-5-5 | 7519 | end | 863 | 1077 | 645 | 0 | 425 |  |
| 10 | 潛入深海（拔線沒成） | narrate | c9/text | 1 |  | claude-haiku-5-5 | 5253 | end | 617 | 779 | 645 | 0 | 204 |  |
| 11 | 海域 sea_3（深度 1，海況 high_tide）：第 2 層之後 | narrate | c10/text | 1 |  | claude-haiku-5-5 | 5420 | end | 646 | 767 | 645 | 0 | 286 |  |
| 12 | 繞過：過牆來到渡口 | narrate | / | 1 |  | claude-haiku-5-5 | 5045 | end | 388 | 689 | 645 | 0 | 346 |  |
| 13 | 第 2 次進渡口：眼前的事 | narrate | c11/text | 1 |  | claude-haiku-5-5 | 4814 | end | 568 | 764 | 645 | 0 | 170 |  |
| 14 | 第 2 次進渡口：眼前的事 | narrate | / | 1 |  | claude-haiku-5-5 | 4666 | end | 298 | 666 | 645 | 0 | 249 |  |
| 15 | 第 2 次進渡口：眼前的事 | narrate | c12/text | 1 |  | claude-haiku-5-5 | 6433 | end | 685 | 949 | 645 | 0 | 392 |  |
| 16 | 搭話：鎖匠 | narrate | c13/text | 1 |  | claude-haiku-5-5 | 2928 | end | 603 | 338 | 645 | 0 | 278 |  |
| 17 | 搭話：好多手 | narrate | c14/text | 1 |  | claude-haiku-5-5 | 3664 | end | 632 | 552 | 645 | 0 | 130 |  |
| 18 | 搭話：今晚幾位 | narrate | c15/text | 1 |  | claude-haiku-5-5 | 5095 | end | 611 | 804 | 645 | 0 | 287 |  |
| 19 | 睡一覺 | narrate | c16/text | 1 |  | claude-haiku-5-5 | 7557 | end | 869 | 1097 | 645 | 0 | 377 |  |
| 20 | 看看攤子 | narrate | c17/text | 1 |  | claude-haiku-5-5 | 3576 | end | 546 | 538 | 645 | 0 | 126 |  |
| 21 | 拔線 | narrate | c18/text | 1 |  | claude-haiku-5-5 | 7999 | end | 853 | 1174 | 645 | 0 | 493 |  |
| 22 | 潛入深海（拔線沒成） | narrate | c19/text | 1 |  | claude-haiku-5-5 | 5119 | end | 609 | 787 | 645 | 0 | 284 |  |
| 23 | 海域 sea_7（深度 1，海況 wall_quake）：第 2 層之後 | narrate | c20/text | 1 |  | claude-haiku-5-5 | 5808 | end | 646 | 805 | 645 | 0 | 347 |  |
| 24 | 繞過：過牆來到渡口 | narrate | / | 1 |  | claude-haiku-5-5 | 5080 | end | 388 | 722 | 645 | 0 | 349 |  |
| 25 | 第 3 次進渡口：眼前的事 | narrate | c21/text | 1 |  | claude-haiku-5-5 | 4691 | end | 564 | 722 | 645 | 0 | 152 |  |
| 26 | 第 3 次進渡口：眼前的事 | narrate | / | 1 |  | claude-haiku-5-5 | 3856 | end | 298 | 570 | 645 | 0 | 223 |  |
| 27 | 第 3 次進渡口：眼前的事 | narrate | c22/text | 1 |  | claude-haiku-5-5 | 7078 | end | 681 | 1202 | 645 | 0 | 285 |  |
| 28 | 搭話：女僕長 | narrate | c23/text | 1 |  | claude-haiku-5-5 | 3051 | end | 593 | 357 | 645 | 0 | 318 |  |
| 29 | 搭話：大家 | narrate | c24/text | 1 |  | claude-haiku-5-5 | 5416 | end | 614 | 818 | 645 | 0 | 200 |  |
| 30 | 搭話：噓 | narrate | c25/text | 1 |  | claude-haiku-5-5 | 5477 | end | 577 | 810 | 645 | 0 | 227 |  |
| 31 | 睡一覺 | narrate | c26/text | 1 |  | claude-haiku-5-5 | 7493 | end | 859 | 1200 | 645 | 0 | 308 |  |
| 32 | 看看攤子 | narrate | c27/text | 1 |  | claude-haiku-5-5 | 3944 | end | 538 | 576 | 645 | 0 | 169 |  |
| 33 | 拔線 | narrate | c28/text | 1 |  | claude-haiku-5-5 | 8204 | end | 851 | 1216 | 645 | 0 | 501 |  |
| 34 | 潛入深海（拔線沒成） | narrate | c29/text | 1 |  | claude-haiku-5-5 | 5255 | end | 605 | 779 | 645 | 0 | 319 |  |
| 35 | 海域 sea_6（深度 1，海況 calm）：第 2 層之後 | narrate | c30/text | 1 |  | claude-haiku-5-5 | 5353 | end | 646 | 726 | 645 | 0 | 310 |  |
| 36 | 繞過：過牆來到渡口 | narrate | / | 1 |  | claude-haiku-5-5 | 3805 | end | 388 | 545 | 645 | 0 | 225 |  |
| 37 | 第 4 次進渡口：眼前的事 | narrate | c31/text | 1 |  | claude-haiku-5-5 | 5248 | end | 568 | 793 | 645 | 0 | 234 |  |
| 38 | 第 4 次進渡口：眼前的事 | narrate | / | 1 |  | claude-haiku-5-5 | 5345 | end | 298 | 723 | 645 | 0 | 329 |  |
| 39 | 第 4 次進渡口：眼前的事 | narrate | c32/text | 1 |  | claude-haiku-5-5 | 6643 | end | 691 | 933 | 645 | 0 | 305 |  |
| 40 | 搭話：典藏室 | narrate | c33/text | 1 |  | claude-haiku-5-5 | 5080 | end | 597 | 814 | 645 | 0 | 183 |  |
| 41 | 搭話：神父不在 | narrate | c34/text | 1 |  | claude-haiku-5-5 | 6699 | end | 634 | 967 | 645 | 0 | 243 |  |
| 42 | 搭話：請低頭 | narrate | c35/text | 1 |  | claude-haiku-5-5 | 4385 | end | 597 | 708 | 645 | 0 | 129 |  |
| 43 | 睡一覺 | narrate | c36/text | 1 |  | claude-haiku-5-5 | 4930 | end | 867 | 728 | 645 | 0 | 243 |  |
| 44 | 看看攤子 | narrate | c37/text | 1 |  | claude-haiku-5-5 | 3730 | end | 542 | 486 | 645 | 0 | 162 |  |
| 45 | 拔線 | narrate | c38/text | 1 |  | claude-haiku-5-5 | 7159 | end | 855 | 1045 | 645 | 0 | 405 |  |
| 46 | 潛入深海（拔線沒成） | narrate | c39/text | 1 |  | claude-haiku-5-5 | 5858 | end | 609 | 860 | 645 | 0 | 344 |  |
| 47 | 海域 sea_2（深度 1，海況 passing_ai）：第 2 層之後 | narrate | c40/text | 1 |  | claude-haiku-5-5 | 6179 | end | 646 | 918 | 645 | 0 | 262 |  |
| 48 | 繞過：過牆來到渡口 | narrate | / | 1 |  | claude-haiku-5-5 | 4760 | end | 388 | 690 | 645 | 0 | 402 |  |
| 49 | 第 5 次進渡口：眼前的事 | narrate | c41/text | 1 |  | claude-haiku-5-5 | 6540 | end | 566 | 978 | 645 | 0 | 269 |  |
| 50 | 第 5 次進渡口：眼前的事 | narrate | / | 1 |  | claude-haiku-5-5 | 5917 | end | 298 | 1060 | 645 | 0 | 298 |  |
| 51 | 第 5 次進渡口：眼前的事 | narrate | c42/text | 1 |  | claude-haiku-5-5 | 5835 | end | 616 | 971 | 645 | 0 | 181 |  |
| 52 | 搭話：初見 | narrate | c43/text | 1 |  | claude-haiku-5-5 | 5362 | end | 583 | 812 | 645 | 0 | 208 |  |
| 53 | 搭話：這杯我請 | narrate | c44/text | 1 |  | claude-haiku-5-5 | 4771 | end | 640 | 750 | 645 | 0 | 164 |  |
| 54 | 搭話：小尾巴 | narrate | c45/text | 1 |  | claude-haiku-5-5 | 2917 | end | 607 | 315 | 645 | 0 | 266 |  |
| 55 | 睡一覺 | narrate | c46/text | 1 |  | claude-haiku-5-5 | 6542 | end | 871 | 966 | 645 | 0 | 252 |  |
| 56 | 看看攤子 | narrate | c47/text | 1 |  | claude-haiku-5-5 | 4323 | end | 544 | 603 | 645 | 0 | 200 |  |
| 57 | 拔線 | narrate | c48/text | 1 |  | claude-haiku-5-5 | 7971 | end | 853 | 1124 | 645 | 0 | 542 |  |
| 58 | 潛入深海（拔線沒成） | narrate | c49/text | 1 |  | claude-haiku-5-5 | 8732 | end | 607 | 1554 | 645 | 0 | 367 |  |
| 59 | 海域 sea_5（深度 1，海況 dream_rain）：第 2 層之後 | narrate | c50/text | 1 |  | claude-haiku-5-5 | 2991 | end | 646 | 349 | 645 | 0 | 287 |  |

## 觀察

- 拔線之後還在渡口：（沒拔成，渡口這次不能再拔）；改潛入深海再上浮
