# 0s 內海 ferry 帳本

自動產生（tests/real-ai；2026-12-10T12:55:33.134Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 40 | 59872 | 60467 | 308030 | 47374 | 0 | 0 | 372.3 | 0.0452 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| 清開場的事 | 1 | narrate | 14672 | 0 | 0.0018 |
| 搭話：到哪算哪 | 1 | narrate | 14182 | 0 | 0.0018 |
| 搭話：夜露死苦 | 1 | narrate | 13844 | 0 | 0.0019 |
| 搭話：愛與正義 | 2 | narrate | 25190 | 0 | 0.0018 |
| 睡一覺 | 3 | narrate | 41551 | 0 | 0.0041 |
| 看看攤子 | 4 | narrate | 48156 | 0 | 0.0036 |
| 攤子之後眼前的事 | 1 | narrate | 12915 | 0 | 0.0012 |
| 拔線 | 3 | narrate | 40636 | 0 | 0.0033 |
| 潛入深海（拔線沒成） | 4 | narrate | 46929 | 0 | 0.0039 |
| 深海入口的事 | 2 | narrate | 25024 | 0 | 0.0019 |
| 海域 sea_3（深度 1，海況 high_tide）：第 2 層之後 | 1 | narrate | 12807 | 0 | 0.0010 |
| 任務 rg_justice | 1 | narrate | 14509 | 0 | 0.0017 |
| 搭話：安可 | 1 | narrate | 14026 | 0 | 0.0013 |
| 搭話：嗷 | 1 | narrate | 13518 | 0 | 0.0009 |
| 搭話：再一口 | 1 | narrate | 13700 | 0 | 0.0011 |
| 海域 sea_6（深度 1，海況 calm）：第 2 層 | 1 | narrate | 11507 | 0 | 0.0012 |
| 海域 sea_6（深度 1，海況 calm）：第 2 層之後 | 10 | narrate、reward、sex_record、sink、tendency、relate | 86954 | 0 | 0.0105 |
| 搭話：請入座 | 1 | narrate | 12893 | 0 | 0.0011 |
| 搭話：神父不在 | 1 | narrate | 12730 | 0 | 0.0010 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 清開場的事 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 12482 | end | 903 | 1766 | 5988 | 6015 | 483 |  |
| 2 | 搭話：到哪算哪 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 11588 | end | 1763 | 2071 | 5988 | 4360 | 543 |  |
| 3 | 搭話：夜露死苦 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 13086 | end | 1954 | 2391 | 5988 | 3511 | 596 |  |
| 4 | 搭話：愛與正義 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 8678 | end | 1717 | 1280 | 9499 | 0 | 605 |  |
| 5 | 睡一覺 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 13996 | end | 1926 | 2552 | 9499 | 0 | 493 |  |
| 6 | 看看攤子 | narrate | c6/text | 1 |  | claude-haiku-5-5 | 10095 | end | 1409 | 1834 | 9499 | 0 | 485 |  |
| 7 | 看看攤子 | narrate | / | 1 |  | claude-haiku-5-5 | 3975 | end | 1038 | 493 | 5988 | 1441 | 411 |  |
| 8 | 攤子之後眼前的事 | narrate | c7/text | 1 |  | claude-haiku-5-5 | 11598 | end | 1395 | 2021 | 9499 | 0 | 406 |  |
| 9 | 拔線 | narrate | c8/text | 1 |  | claude-haiku-5-5 | 11617 | end | 1930 | 1814 | 10348 | 0 | 620 |  |
| 10 | 潛入深海（拔線沒成） | narrate | c9/text | 1 |  | claude-haiku-5-5 | 12495 | end | 1679 | 2178 | 10348 | 0 | 554 |  |
| 11 | 潛入深海（拔線沒成） | narrate | / | 1 |  | claude-haiku-5-5 | 10555 | end | 1014 | 1955 | 7429 | 0 | 409 |  |
| 12 | 深海入口的事 | narrate | c10/text | 1 |  | claude-haiku-5-5 | 6881 | end | 1121 | 1052 | 9551 | 0 | 343 |  |
| 13 | 海域 sea_3（深度 1，海況 high_tide）：第 2 層之後 | narrate | c11/text | 1 |  | claude-haiku-5-5 | 10604 | end | 1419 | 1538 | 9850 | 0 | 504 |  |
| 14 | 任務 rg_justice | narrate | c12/text | 1 |  | claude-haiku-5-5 | 10825 | end | 1485 | 1755 | 5988 | 5281 | 334 |  |
| 15 | 搭話：安可 | narrate | c13/text | 1 |  | claude-haiku-5-5 | 10691 | end | 1684 | 1994 | 10348 | 0 | 482 |  |
| 16 | 搭話：嗷 | narrate | c14/text | 1 |  | claude-haiku-5-5 | 7934 | end | 1919 | 1251 | 10348 | 0 | 455 |  |
| 17 | 搭話：再一口 | narrate | c15/text | 1 |  | claude-haiku-5-5 | 9647 | end | 1707 | 1645 | 10348 | 0 | 517 |  |
| 18 | 睡一覺 | narrate | c16/text | 1 |  | claude-haiku-5-5 | 11503 | end | 1964 | 1834 | 10348 | 0 | 593 |  |
| 19 | 看看攤子 | narrate | c17/text | 1 |  | claude-haiku-5-5 | 9592 | end | 1725 | 1671 | 10348 | 0 | 401 |  |
| 20 | 拔線 | narrate | c18/text | 1 |  | claude-haiku-5-5 | 11380 | end | 1908 | 1634 | 10348 | 0 | 665 |  |
| 21 | 潛入深海（拔線沒成） | narrate | c19/text | 1 |  | claude-haiku-5-5 | 9878 | end | 1635 | 1367 | 10348 | 0 | 618 |  |
| 22 | 潛入深海（拔線沒成） | narrate | / | 1 |  | claude-haiku-5-5 | 3612 | end | 1116 | 431 | 7429 | 0 | 375 |  |
| 23 | 深海入口的事 | narrate | c20/text | 1 |  | claude-haiku-5-5 | 10276 | end | 1156 | 1796 | 10348 | 0 | 425 |  |
| 24 | 海域 sea_6（深度 1，海況 calm）：第 2 層 | narrate | / | 1 |  | claude-haiku-5-5 | 10241 | end | 1055 | 1779 | 7429 | 1244 | 374 |  |
| 25 | 海域 sea_6（深度 1，海況 calm）：第 2 層之後 | narrate | c21/text | 1 |  | claude-haiku-5-5 | 8436 | end | 1205 | 1265 | 9551 | 0 | 491 |  |
| 26 | 海域 sea_6（深度 1，海況 calm）：第 2 層之後 | narrate | c22/text | 1 | 是 | claude-haiku-5-5 | 24179 | end | 1335 | 4448 | 5988 | 5236 | 1165 |  |
| 27 | 海域 sea_6（深度 1，海況 calm）：第 2 層之後 | reward | c23/reward | 1 | 是 | claude-haiku-5-5 | 2498 | end | 3370 | 267 | 0 | 2194 | 15 |  |
| 28 | 海域 sea_6（深度 1，海況 calm）：第 2 層之後 | sex_record | c23/sex | 1 | 是 | claude-haiku-5-5 | 3980 | end | 768 | 483 | 0 | 4032 | 112 |  |
| 29 | 海域 sea_6（深度 1，海況 calm）：第 2 層之後 | sink | c23/sink | 1 | 是 | claude-haiku-5-5 | 1239 | end | 826 | 98 | 0 | 3861 | 107 |  |
| 30 | 海域 sea_6（深度 1，海況 calm）：第 2 層之後 | tendency | c23/tend | 1 | 是 | claude-haiku-5-5 | 811 | end | 562 | 10 | 0 | 3530 | 11 |  |
| 31 | 海域 sea_6（深度 1，海況 calm）：第 2 層之後 | relate | c23/relate | 1 | 是 | claude-haiku-5-5 | 632 | end | 589 | 28 | 0 | 2606 | 40 |  |
| 32 | 海域 sea_6（深度 1，海況 calm）：第 2 層之後 | sex_record | c23/sex | 2 | 是 | claude-haiku-5-5 | 3437 | end | 805 | 460 | 4032 | 0 | 117 |  |
| 33 | 海域 sea_6（深度 1，海況 calm）：第 2 層之後 | narrate | c23/text | 1 | 是 | claude-haiku-5-5 | 13441 | end | 2171 | 2490 | 7662 | 4063 | 450 |  |
| 34 | 海域 sea_6（深度 1，海況 calm）：第 2 層之後 | narrate | c24/text | 1 |  | claude-haiku-5-5 | 12488 | end | 1335 | 1834 | 9850 | 0 | 637 |  |
| 35 | 搭話：請入座 | narrate | c25/text | 1 |  | claude-haiku-5-5 | 10882 | end | 1733 | 1661 | 9499 | 0 | 668 |  |
| 36 | 搭話：愛與正義 | narrate | c26/text | 1 |  | claude-haiku-5-5 | 8309 | end | 1897 | 1298 | 9499 | 0 | 590 |  |
| 37 | 搭話：神父不在 | narrate | c27/text | 1 |  | claude-haiku-5-5 | 10249 | end | 1663 | 1568 | 9499 | 0 | 414 |  |
| 38 | 睡一覺 | narrate | c28/text | 1 |  | claude-haiku-5-5 | 11819 | end | 1911 | 2018 | 9499 | 0 | 454 |  |
| 39 | 看看攤子 | narrate | c29/text | 1 |  | claude-haiku-5-5 | 6596 | end | 1387 | 975 | 10348 | 0 | 389 |  |
| 40 | 拔線 | narrate | c30/text | 1 |  | claude-haiku-5-5 | 10068 | end | 1693 | 1462 | 9499 | 0 | 496 |  |

## 觀察

- 拔線之後還在渡口：（沒拔成，渡口這次不能再拔）；改潛入深海再上浮
