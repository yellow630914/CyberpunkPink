# 0s 重驗 0ds 帳本

自動產生（tests/real-ai；2026-12-10T09:45:25.712Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 61 | 84881 | 47765 | 44783 | 1351 | 1 | 0 | 333.5 | 0.0330 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| （開局前） | 8 | narrate | 24088 | 0 | 0.0050 |
| 自己的甲板 dive.go 鯨落 | 2 | narrate | 6355 | 0 | 0.0014 |
| ①現實的街 第 1 局 | 4 | judge、reward、narrate | 12340 | 0 | 0.0020 |
| ①現實的街 第 2 局 | 3 | judge、reward、narrate | 8901 | 0 | 0.0016 |
| ①現實的街 第 3 局 | 8 | judge、reward、narrate、flavor_roster | 23704 | 0 | 0.0042 |
| ④前往鄰街 第 1 局 | 4 | judge、reward、narrate | 13027 | 0 | 0.0023 |
| ④前往鄰街 第 2 局 | 4 | judge、reward、narrate | 12097 | 0 | 0.0023 |
| ⑤提到地名 第 1 局 | 4 | judge、reward、narrate、flavor_roster | 13003 | 0 | 0.0027 |
| ⑤提到地名 第 2 局 | 4 | judge、reward、narrate、flavor_roster | 12645 | 0 | 0.0025 |
| ⑤提到地名 第 3 局 | 5 | judge、reward、narrate | 13228 | 0 | 0.0022 |
| ⑥普通 第 1 局 | 5 | judge、reward、narrate、flavor_roster | 13834 | 0 | 0.0027 |
| ⑥普通 第 2 局 | 4 | judge、reward、narrate、flavor_roster | 8579 | 1 | 0.0014 |
| ⑥普通 第 3 局 | 3 | judge、reward、narrate | 8055 | 0 | 0.0012 |
| ⑥普通 第 4 局 | 3 | judge、reward、narrate | 8924 | 0 | 0.0016 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | （開局前） | narrate | c1/text | 1 |  | claude-haiku-5-5 | 9655 | end | 727 | 1323 | 1283 | 0 | 529 |  |
| 2 | （開局前） | narrate | c1/text | 1 |  | claude-haiku-5-5 | 5994 | end | 659 | 915 | 1283 | 0 | 327 |  |
| 3 | （開局前） | narrate | c1/text | 1 |  | claude-haiku-5-5 | 9571 | end | 727 | 1349 | 1283 | 0 | 587 |  |
| 4 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 6659 | end | 462 | 1300 | 1283 | 0 | 357 |  |
| 5 | （開局前） | narrate | c2/text | 1 |  | claude-haiku-5-5 | 7165 | end | 652 | 1003 | 1283 | 0 | 349 |  |
| 6 | （開局前） | narrate | c1/text | 1 |  | claude-haiku-5-5 | 6863 | end | 659 | 1003 | 1283 | 0 | 381 |  |
| 7 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 5553 | end | 442 | 792 | 1283 | 0 | 295 |  |
| 8 | （開局前） | narrate | c2/text | 1 |  | claude-haiku-5-5 | 6523 | end | 734 | 1077 | 1283 | 0 | 306 |  |
| 9 | 自己的甲板 dive.go 鯨落 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 7868 | end | 654 | 1319 | 1283 | 0 | 335 |  |
| 10 | 自己的甲板 dive.go 鯨落 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 7684 | end | 727 | 1089 | 1283 | 0 | 453 |  |
| 11 | ①現實的街 第 1 局 | judge | c2/judge | 1 |  | claude-haiku-5-5 | 3471 | end | 423 | 341 | 0 | 669 | 160 |  |
| 12 | ①現實的街 第 1 局 | reward | c2/reward | 1 |  | claude-haiku-5-5 | 3743 | end | 3457 | 490 | 0 | 0 | 100 |  |
| 13 | ①現實的街 第 1 局 | reward | c2/reward | 2 |  | claude-haiku-5-5 | 3365 | end | 3494 | 339 | 0 | 0 | 15 |  |
| 14 | ①現實的街 第 1 局 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 5980 | end | 890 | 954 | 1283 | 0 | 282 |  |
| 15 | ①現實的街 第 2 局 | judge | c2/judge | 1 |  | claude-haiku-5-5 | 1431 | end | 424 | 166 | 669 | 0 | 208 |  |
| 16 | ①現實的街 第 2 局 | reward | c2/reward | 1 |  | claude-haiku-5-5 | 3587 | end | 3485 | 547 | 0 | 0 | 215 |  |
| 17 | ①現實的街 第 2 局 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 9019 | end | 899 | 1428 | 1283 | 0 | 341 |  |
| 18 | ①現實的街 第 3 局 | judge | c2/judge | 1 |  | claude-haiku-5-5 | 2177 | end | 424 | 206 | 669 | 0 | 248 |  |
| 19 | ①現實的街 第 3 局 | reward | c2/reward | 1 |  | claude-haiku-5-5 | 3683 | end | 3497 | 437 | 0 | 0 | 100 |  |
| 20 | ①現實的街 第 3 局 | reward | c2/reward | 2 |  | claude-haiku-5-5 | 3472 | end | 3534 | 505 | 0 | 0 | 163 |  |
| 21 | ①現實的街 第 3 局 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 7975 | end | 1029 | 1205 | 1283 | 0 | 374 |  |
| 22 | ①現實的街 第 3 局 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 4426 | end | 1105 | 451 | 0 | 682 | 413 |  |
| 23 | ①現實的街 第 3 局 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 4487 | end | 1134 | 431 | 682 | 0 | 390 |  |
| 24 | ①現實的街 第 3 局 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 7924 | end | 727 | 1159 | 1283 | 0 | 490 |  |
| 25 | ①現實的街 第 3 局 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 9121 | end | 727 | 1251 | 1283 | 0 | 556 |  |
| 26 | ④前往鄰街 第 1 局 | judge | c2/judge | 1 |  | claude-haiku-5-5 | 1447 | end | 425 | 137 | 669 | 0 | 189 |  |
| 27 | ④前往鄰街 第 1 局 | reward | c2/reward | 1 |  | claude-haiku-5-5 | 3460 | end | 3437 | 556 | 0 | 0 | 200 |  |
| 28 | ④前往鄰街 第 1 局 | reward | c2/reward | 2 |  | claude-haiku-5-5 | 3437 | end | 3475 | 380 | 0 | 0 | 130 |  |
| 29 | ④前往鄰街 第 1 局 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 10421 | end | 878 | 1787 | 1283 | 0 | 358 |  |
| 30 | ④前往鄰街 第 2 局 | judge | c2/judge | 1 |  | claude-haiku-5-5 | 2965 | end | 426 | 403 | 669 | 0 | 176 |  |
| 31 | ④前往鄰街 第 2 局 | reward | c2/reward | 1 |  | claude-haiku-5-5 | 3088 | end | 3459 | 364 | 0 | 0 | 105 |  |
| 32 | ④前往鄰街 第 2 局 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 6390 | end | 885 | 952 | 1283 | 0 | 390 |  |
| 33 | ④前往鄰街 第 2 局 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 9957 | end | 727 | 1646 | 1283 | 0 | 365 |  |
| 34 | ⑤提到地名 第 1 局 | judge | c2/judge | 1 |  | claude-haiku-5-5 | 3155 | end | 449 | 449 | 669 | 0 | 194 |  |
| 35 | ⑤提到地名 第 1 局 | reward | c2/reward | 1 |  | claude-haiku-5-5 | 3630 | end | 3495 | 621 | 0 | 0 | 333 |  |
| 36 | ⑤提到地名 第 1 局 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 11555 | end | 1135 | 1997 | 1283 | 0 | 507 |  |
| 37 | ⑤提到地名 第 1 局 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7447 | end | 1105 | 1118 | 682 | 0 | 350 |  |
| 38 | ⑤提到地名 第 2 局 | judge | c2/judge | 1 |  | claude-haiku-5-5 | 2257 | end | 451 | 195 | 669 | 0 | 237 |  |
| 39 | ⑤提到地名 第 2 局 | reward | c2/reward | 1 |  | claude-haiku-5-5 | 3730 | end | 3547 | 560 | 0 | 0 | 293 |  |
| 40 | ⑤提到地名 第 2 局 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 10208 | end | 1189 | 1730 | 1283 | 0 | 504 |  |
| 41 | ⑤提到地名 第 2 局 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8266 | end | 1105 | 1234 | 682 | 0 | 395 |  |
| 42 | ⑤提到地名 第 3 局 | judge | c2/judge | 1 |  | claude-haiku-5-5 | 3441 | end | 461 | 425 | 669 | 0 | 208 |  |
| 43 | ⑤提到地名 第 3 局 | judge | c2/judge | 2 |  | claude-haiku-5-5 | 2298 | end | 516 | 165 | 669 | 0 | 209 |  |
| 44 | ⑤提到地名 第 3 局 | reward | c2/reward | 1 |  | claude-haiku-5-5 | 4352 | end | 3487 | 554 | 0 | 0 | 154 |  |
| 45 | ⑤提到地名 第 3 局 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 5867 | end | 981 | 888 | 1283 | 0 | 349 |  |
| 46 | ⑤提到地名 第 3 局 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 7985 | end | 727 | 1120 | 1283 | 0 | 411 |  |
| 47 | ⑥普通 第 1 局 | judge | c2/judge | 1 |  | claude-haiku-5-5 | 3144 | end | 445 | 325 | 669 | 0 | 163 |  |
| 48 | ⑥普通 第 1 局 | judge | c2/judge | 2 |  | claude-haiku-5-5 | 2696 | end | 500 | 149 | 669 | 0 | 185 |  |
| 49 | ⑥普通 第 1 局 | reward | c2/reward | 1 |  | claude-haiku-5-5 | 3013 | end | 3491 | 427 | 0 | 0 | 161 |  |
| 50 | ⑥普通 第 1 局 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 11231 | end | 939 | 2069 | 1283 | 0 | 515 |  |
| 51 | ⑥普通 第 1 局 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6937 | end | 1105 | 1081 | 682 | 0 | 350 |  |
| 52 | ⑥普通 第 2 局 | judge | c2/judge | 1 |  | claude-haiku-5-5 | 1779 | end | 439 | 174 | 669 | 0 | 220 |  |
| 53 | ⑥普通 第 2 局 | reward | c2/reward | 1 |  | claude-haiku-5-5 | 2507 | end | 3471 | 420 | 0 | 0 | 160 |  |
| 54 | ⑥普通 第 2 局 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 6685 | end | 929 | 1194 | 1283 | 0 | 264 |  |
| 55 | ⑥普通 第 2 局 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6733 |  | 0 | 0 | 0 | 0 | 0 | network：串流中斷：沒有收到結束的事件。  |
| 56 | ⑥普通 第 3 局 | judge | c2/judge | 1 |  | claude-haiku-5-5 | 1495 | end | 421 | 167 | 669 | 0 | 217 |  |
| 57 | ⑥普通 第 3 局 | reward | c2/reward | 1 |  | claude-haiku-5-5 | 2347 | end | 3453 | 130 | 0 | 0 | 15 |  |
| 58 | ⑥普通 第 3 局 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 7267 | end | 830 | 1102 | 1283 | 0 | 314 |  |
| 59 | ⑥普通 第 4 局 | judge | c2/judge | 1 |  | claude-haiku-5-5 | 3600 | end | 451 | 427 | 669 | 0 | 154 |  |
| 60 | ⑥普通 第 4 局 | reward | c2/reward | 1 |  | claude-haiku-5-5 | 3335 | end | 3489 | 507 | 0 | 0 | 251 |  |
| 61 | ⑥普通 第 4 局 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 7954 | end | 866 | 1232 | 1283 | 0 | 420 |  |
