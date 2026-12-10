# 0s 內海 ferry 帳本

自動產生（tests/real-ai；2026-12-10T07:46:03.330Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 69 | 43131 | 59716 | 56028 | 0 | 0 | 0 | 410.6 | 0.0347 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| 清開場的事 | 1 | narrate | 2667 | 0 | 0.0006 |
| 搭話：到哪算哪 | 1 | narrate | 2278 | 0 | 0.0005 |
| 搭話：夜露死苦 | 1 | narrate | 2756 | 0 | 0.0007 |
| 搭話：愛與正義 | 1 | narrate | 2694 | 0 | 0.0007 |
| 睡一覺 | 4 | narrate | 10163 | 0 | 0.0021 |
| 看看攤子 | 6 | narrate | 11915 | 0 | 0.0023 |
| 攤子之後眼前的事 | 2 | narrate | 4587 | 0 | 0.0011 |
| 拔線 | 4 | narrate | 10935 | 0 | 0.0026 |
| 潛入深海（拔線沒成） | 6 | narrate | 11926 | 0 | 0.0024 |
| 深海入口的事 | 3 | narrate | 5721 | 0 | 0.0011 |
| 海域 sea_3（深度 1，海況 high_tide）：第 2 層之後 | 1 | narrate | 2018 | 0 | 0.0004 |
| 任務 rg_justice | 1 | narrate | 2589 | 0 | 0.0005 |
| 任務 rg_outlaw | 8 | narrate | 20336 | 0 | 0.0047 |
| 任務 rg_roam | 17 | narrate | 40600 | 0 | 0.0095 |
| 搭話：小仙 | 1 | narrate | 2183 | 0 | 0.0005 |
| 搭話：大家 | 1 | narrate | 2041 | 0 | 0.0004 |
| 搭話：寧死不屈 | 1 | narrate | 2317 | 0 | 0.0005 |
| 海域 sea_4（深度 1，海況 passing_ai）：第 2 層之後 | 1 | narrate | 2259 | 0 | 0.0005 |
| 搭話：姐姐大人 | 1 | narrate | 2159 | 0 | 0.0004 |
| 搭話：長官 | 1 | narrate | 2341 | 0 | 0.0005 |
| 搭話：這杯我請 | 1 | narrate | 2365 | 0 | 0.0005 |
| 繞過：過牆來到渡口 | 1 | narrate | 1476 | 0 | 0.0002 |
| 第 4 次進渡口：眼前的事 | 1 | narrate | 2209 | 0 | 0.0005 |
| 搭話：嗷 | 1 | narrate | 1848 | 0 | 0.0003 |
| 搭話：安可 | 1 | narrate | 2790 | 0 | 0.0008 |
| 搭話：女僕長 | 1 | narrate | 1711 | 0 | 0.0002 |
| 海域 sea_3（深度 1，海況 passing_ai）：第 2 層之後 | 1 | narrate | 1991 | 0 | 0.0003 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 清開場的事 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 8052 | end | 727 | 1128 | 812 | 0 | 419 |  |
| 2 | 搭話：到哪算哪 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 6042 | end | 617 | 849 | 812 | 0 | 293 |  |
| 3 | 搭話：夜露死苦 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 8136 | end | 656 | 1288 | 812 | 0 | 223 |  |
| 4 | 搭話：愛與正義 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 7463 | end | 609 | 1273 | 812 | 0 | 208 |  |
| 5 | 睡一覺 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 6160 | end | 873 | 866 | 812 | 0 | 316 |  |
| 6 | 看看攤子 | narrate | c6/text | 1 |  | claude-haiku-5-5 | 3636 | end | 544 | 467 | 812 | 0 | 177 |  |
| 7 | 看看攤子 | narrate | / | 1 |  | claude-haiku-5-5 | 3346 | end | 446 | 387 | 812 | 0 | 330 |  |
| 8 | 攤子之後眼前的事 | narrate | c7/text | 1 |  | claude-haiku-5-5 | 5279 | end | 537 | 819 | 812 | 0 | 211 |  |
| 9 | 拔線 | narrate | c8/text | 1 |  | claude-haiku-5-5 | 5122 | end | 863 | 720 | 812 | 0 | 267 |  |
| 10 | 潛入深海（拔線沒成） | narrate | c9/text | 1 |  | claude-haiku-5-5 | 6991 | end | 617 | 1010 | 812 | 0 | 400 |  |
| 11 | 潛入深海（拔線沒成） | narrate | / | 1 |  | claude-haiku-5-5 | 4146 | end | 346 | 555 | 812 | 0 | 275 |  |
| 12 | 深海入口的事 | narrate | c10/text | 1 |  | claude-haiku-5-5 | 3127 | end | 506 | 338 | 812 | 0 | 280 |  |
| 13 | 海域 sea_3（深度 1，海況 high_tide）：第 2 層之後 | narrate | c11/text | 1 |  | claude-haiku-5-5 | 3926 | end | 646 | 560 | 812 | 0 | 215 |  |
| 14 | 任務 rg_justice | narrate | c12/text | 1 |  | claude-haiku-5-5 | 6266 | end | 890 | 887 | 812 | 0 | 403 |  |
| 15 | 任務 rg_outlaw | narrate | c13/text | 1 |  | claude-haiku-5-5 | 5360 | end | 845 | 796 | 812 | 0 | 271 |  |
| 16 | 任務 rg_outlaw | narrate | c14/text | 1 |  | claude-haiku-5-5 | 10069 | end | 962 | 1395 | 812 | 0 | 582 |  |
| 17 | 任務 rg_outlaw | narrate | c15/text | 1 |  | claude-haiku-5-5 | 7716 | end | 648 | 1056 | 812 | 0 | 412 |  |
| 18 | 任務 rg_outlaw | narrate | c16/text | 1 |  | claude-haiku-5-5 | 5495 | end | 670 | 799 | 812 | 0 | 264 |  |
| 19 | 任務 rg_outlaw | narrate | c17/text | 1 |  | claude-haiku-5-5 | 9852 | end | 774 | 1785 | 812 | 0 | 440 |  |
| 20 | 任務 rg_outlaw | narrate | c18/text | 1 |  | claude-haiku-5-5 | 4773 | end | 455 | 660 | 812 | 0 | 258 |  |
| 21 | 任務 rg_outlaw | narrate | c19/text | 1 |  | claude-haiku-5-5 | 6450 | end | 533 | 862 | 812 | 0 | 336 |  |
| 22 | 任務 rg_outlaw | narrate | c20/text | 1 |  | claude-haiku-5-5 | 5440 | end | 807 | 793 | 812 | 0 | 346 |  |
| 23 | 任務 rg_roam | narrate | c21/text | 1 |  | claude-haiku-5-5 | 7087 | end | 849 | 1039 | 812 | 0 | 520 |  |
| 24 | 任務 rg_roam | narrate | c22/text | 1 |  | claude-haiku-5-5 | 8412 | end | 748 | 1231 | 812 | 0 | 464 |  |
| 25 | 任務 rg_roam | narrate | c23/text | 1 |  | claude-haiku-5-5 | 5717 | end | 541 | 883 | 812 | 0 | 315 |  |
| 26 | 任務 rg_roam | narrate | c24/text | 1 |  | claude-haiku-5-5 | 7747 | end | 590 | 1059 | 812 | 0 | 460 |  |
| 27 | 任務 rg_roam | narrate | c25/text | 1 |  | claude-haiku-5-5 | 5000 | end | 457 | 687 | 812 | 0 | 289 |  |
| 28 | 任務 rg_roam | narrate | c26/text | 1 |  | claude-haiku-5-5 | 10746 | end | 748 | 1392 | 812 | 0 | 600 |  |
| 29 | 任務 rg_roam | narrate | c27/text | 1 |  | claude-haiku-5-5 | 5113 | end | 541 | 765 | 812 | 0 | 269 |  |
| 30 | 任務 rg_roam | narrate | c28/text | 1 |  | claude-haiku-5-5 | 9534 | end | 590 | 1555 | 812 | 0 | 418 |  |
| 31 | 任務 rg_roam | narrate | c29/text | 1 |  | claude-haiku-5-5 | 4477 | end | 457 | 644 | 812 | 0 | 210 |  |
| 32 | 任務 rg_roam | narrate | c30/text | 1 |  | claude-haiku-5-5 | 8067 | end | 748 | 1317 | 812 | 0 | 348 |  |
| 33 | 任務 rg_roam | narrate | c31/text | 1 |  | claude-haiku-5-5 | 6462 | end | 541 | 830 | 812 | 0 | 300 |  |
| 34 | 任務 rg_roam | narrate | c32/text | 1 |  | claude-haiku-5-5 | 7835 | end | 590 | 1091 | 812 | 0 | 344 |  |
| 35 | 任務 rg_roam | narrate | c33/text | 1 |  | claude-haiku-5-5 | 4909 | end | 457 | 713 | 812 | 0 | 268 |  |
| 36 | 任務 rg_roam | narrate | c34/text | 1 |  | claude-haiku-5-5 | 7380 | end | 748 | 935 | 812 | 0 | 372 |  |
| 37 | 任務 rg_roam | narrate | c35/text | 1 |  | claude-haiku-5-5 | 6084 | end | 541 | 935 | 812 | 0 | 313 |  |
| 38 | 任務 rg_roam | narrate | c36/text | 1 |  | claude-haiku-5-5 | 6450 | end | 590 | 958 | 812 | 0 | 289 |  |
| 39 | 任務 rg_roam | narrate | c37/text | 1 |  | claude-haiku-5-5 | 4110 | end | 457 | 569 | 812 | 0 | 186 |  |
| 40 | 搭話：小仙 | narrate | c39/text | 1 |  | claude-haiku-5-5 | 5219 | end | 585 | 786 | 812 | 0 | 157 |  |
| 41 | 搭話：大家 | narrate | c40/text | 1 |  | claude-haiku-5-5 | 4198 | end | 620 | 609 | 812 | 0 | 146 |  |
| 42 | 搭話：寧死不屈 | narrate | c41/text | 1 |  | claude-haiku-5-5 | 6044 | end | 609 | 896 | 812 | 0 | 229 |  |
| 43 | 睡一覺 | narrate | c42/text | 1 |  | claude-haiku-5-5 | 6731 | end | 867 | 984 | 812 | 0 | 377 |  |
| 44 | 看看攤子 | narrate | c43/text | 1 |  | claude-haiku-5-5 | 3870 | end | 546 | 536 | 812 | 0 | 174 |  |
| 45 | 拔線 | narrate | c44/text | 1 |  | claude-haiku-5-5 | 7767 | end | 847 | 1323 | 812 | 0 | 345 |  |
| 46 | 潛入深海（拔線沒成） | narrate | c45/text | 1 |  | claude-haiku-5-5 | 4743 | end | 603 | 659 | 812 | 0 | 200 |  |
| 47 | 潛入深海（拔線沒成） | narrate | / | 1 |  | claude-haiku-5-5 | 4432 | end | 352 | 610 | 812 | 0 | 311 |  |
| 48 | 深海入口的事 | narrate | c46/text | 1 |  | claude-haiku-5-5 | 4307 | end | 479 | 623 | 812 | 0 | 204 |  |
| 49 | 海域 sea_4（深度 1，海況 passing_ai）：第 2 層之後 | narrate | c47/text | 1 |  | claude-haiku-5-5 | 5686 | end | 646 | 801 | 812 | 0 | 248 |  |
| 50 | 搭話：姐姐大人 | narrate | c48/text | 1 |  | claude-haiku-5-5 | 4769 | end | 609 | 738 | 812 | 0 | 135 |  |
| 51 | 搭話：長官 | narrate | c49/text | 1 |  | claude-haiku-5-5 | 5869 | end | 624 | 905 | 812 | 0 | 188 |  |
| 52 | 搭話：這杯我請 | narrate | c50/text | 1 |  | claude-haiku-5-5 | 6171 | end | 601 | 952 | 812 | 0 | 137 |  |
| 53 | 睡一覺 | narrate | c51/text | 1 |  | claude-haiku-5-5 | 6168 | end | 895 | 857 | 812 | 0 | 341 |  |
| 54 | 看看攤子 | narrate | c52/text | 1 |  | claude-haiku-5-5 | 5935 | end | 544 | 876 | 812 | 0 | 161 |  |
| 55 | 看看攤子 | narrate | / | 1 |  | claude-haiku-5-5 | 7185 | end | 446 | 1133 | 812 | 0 | 330 |  |
| 56 | 攤子之後眼前的事 | narrate | c53/text | 1 |  | claude-haiku-5-5 | 7928 | end | 537 | 1070 | 812 | 0 | 363 |  |
| 57 | 拔線 | narrate | c54/text | 1 |  | claude-haiku-5-5 | 5117 | end | 649 | 791 | 812 | 0 | 315 |  |
| 58 | 繞過：過牆來到渡口 | narrate | / | 1 |  | claude-haiku-5-5 | 2423 | end | 388 | 276 | 812 | 0 | 229 |  |
| 59 | 第 4 次進渡口：眼前的事 | narrate | c55/text | 1 |  | claude-haiku-5-5 | 5709 | end | 631 | 766 | 812 | 0 | 323 |  |
| 60 | 搭話：嗷 | narrate | c56/text | 1 |  | claude-haiku-5-5 | 3923 | end | 585 | 451 | 812 | 0 | 379 |  |
| 61 | 搭話：安可 | narrate | c57/text | 1 |  | claude-haiku-5-5 | 8013 | end | 616 | 1362 | 812 | 0 | 350 |  |
| 62 | 搭話：女僕長 | narrate | c58/text | 1 |  | claude-haiku-5-5 | 2885 | end | 593 | 306 | 812 | 0 | 258 |  |
| 63 | 睡一覺 | narrate | c59/text | 1 |  | claude-haiku-5-5 | 5155 | end | 863 | 710 | 812 | 0 | 201 |  |
| 64 | 看看攤子 | narrate | c60/text | 1 |  | claude-haiku-5-5 | 3640 | end | 542 | 576 | 812 | 0 | 129 |  |
| 65 | 拔線 | narrate | c61/text | 1 |  | claude-haiku-5-5 | 9977 | end | 847 | 1647 | 812 | 0 | 428 |  |
| 66 | 潛入深海（拔線沒成） | narrate | c62/text | 1 |  | claude-haiku-5-5 | 5286 | end | 603 | 790 | 812 | 0 | 252 |  |
| 67 | 潛入深海（拔線沒成） | narrate | / | 1 |  | claude-haiku-5-5 | 4104 | end | 446 | 463 | 812 | 0 | 389 |  |
| 68 | 深海入口的事 | narrate | c63/text | 1 |  | claude-haiku-5-5 | 5540 | end | 548 | 791 | 812 | 0 | 300 |  |
| 69 | 海域 sea_3（深度 1，海況 passing_ai）：第 2 層之後 | narrate | c64/text | 1 |  | claude-haiku-5-5 | 3859 | end | 646 | 533 | 812 | 0 | 202 |  |

## 觀察

- 拔線之後還在渡口：（沒拔成，渡口這次不能再拔）；改潛入深海再上浮
