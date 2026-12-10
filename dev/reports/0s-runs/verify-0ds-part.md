# 0s 重驗 0ds 帳本

自動產生（tests/real-ai；2026-12-10T09:50:25.436Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 45 | 62112 | 37870 | 35666 | 0 | 0 | 0 | 242.4 | 0.0255 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| （開局前） | 8 | narrate | 26599 | 0 | 0.0062 |
| 自己的甲板 dive.go 鯨落 | 2 | narrate | 5999 | 0 | 0.0012 |
| ②租的甲板潛入中 第 1 局 | 5 | judge、reward、narrate、flavor_roster | 16944 | 0 | 0.0033 |
| ②租的甲板潛入中 第 2 局 | 5 | judge、reward、narrate、flavor_roster | 16042 | 0 | 0.0029 |
| ②租的甲板潛入中 第 3 局 | 4 | judge、reward、narrate | 11835 | 0 | 0.0021 |
| ③已經在鯨落 第 1 局 | 3 | judge、reward、narrate | 8513 | 0 | 0.0013 |
| ③已經在鯨落 第 2 局 | 4 | judge、reward、narrate | 10850 | 0 | 0.0020 |
| ③已經在鯨落 第 3 局 | 4 | judge、reward、narrate | 12553 | 0 | 0.0025 |
| ⑦帶 id 第 1 局 | 3 | judge、reward、narrate | 8277 | 0 | 0.0012 |
| ⑦帶 id 第 2 局 | 3 | judge、reward、narrate | 8623 | 0 | 0.0014 |
| ⑦帶 id 第 3 局 | 4 | judge、reward、narrate | 9413 | 0 | 0.0013 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | （開局前） | narrate | c1/text | 1 |  | claude-haiku-5-5 | 13231 | end | 727 | 2258 | 1283 | 0 | 627 |  |
| 2 | （開局前） | narrate | c1/text | 1 |  | claude-haiku-5-5 | 7069 | end | 659 | 1031 | 1283 | 0 | 371 |  |
| 3 | （開局前） | narrate | c1/text | 1 |  | claude-haiku-5-5 | 11198 | end | 727 | 1966 | 1283 | 0 | 440 |  |
| 4 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 7265 | end | 462 | 1374 | 1283 | 0 | 393 |  |
| 5 | （開局前） | narrate | c2/text | 1 |  | claude-haiku-5-5 | 7429 | end | 652 | 1096 | 1283 | 0 | 337 |  |
| 6 | （開局前） | narrate | c1/text | 1 |  | claude-haiku-5-5 | 7669 | end | 659 | 1261 | 1283 | 0 | 326 |  |
| 7 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 6442 | end | 442 | 937 | 1283 | 0 | 428 |  |
| 8 | （開局前） | narrate | c2/text | 1 |  | claude-haiku-5-5 | 8026 | end | 734 | 1350 | 1283 | 0 | 294 |  |
| 9 | 自己的甲板 dive.go 鯨落 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 6417 | end | 654 | 947 | 1283 | 0 | 384 |  |
| 10 | 自己的甲板 dive.go 鯨落 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 7375 | end | 727 | 1105 | 1283 | 0 | 444 |  |
| 11 | ②租的甲板潛入中 第 1 局 | judge | c3/judge | 1 |  | claude-haiku-5-5 | 1961 | end | 424 | 202 | 669 | 0 | 245 |  |
| 12 | ②租的甲板潛入中 第 1 局 | reward | c3/reward | 1 |  | claude-haiku-5-5 | 4339 | end | 3519 | 584 | 0 | 0 | 83 |  |
| 13 | ②租的甲板潛入中 第 1 局 | reward | c3/reward | 2 |  | claude-haiku-5-5 | 3639 | end | 3556 | 595 | 0 | 0 | 188 |  |
| 14 | ②租的甲板潛入中 第 1 局 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 10582 | end | 1056 | 1864 | 1283 | 0 | 375 |  |
| 15 | ②租的甲板潛入中 第 1 局 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6892 | end | 1246 | 1264 | 682 | 0 | 369 |  |
| 16 | ②租的甲板潛入中 第 2 局 | judge | c3/judge | 1 |  | claude-haiku-5-5 | 1442 | end | 424 | 156 | 669 | 0 | 205 |  |
| 17 | ②租的甲板潛入中 第 2 局 | reward | c3/reward | 1 |  | claude-haiku-5-5 | 3630 | end | 3453 | 613 | 0 | 0 | 271 |  |
| 18 | ②租的甲板潛入中 第 2 局 | reward | c3/reward | 2 |  | claude-haiku-5-5 | 2770 | end | 3490 | 459 | 0 | 0 | 168 |  |
| 19 | ②租的甲板潛入中 第 2 局 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 9686 | end | 986 | 1639 | 1283 | 0 | 470 |  |
| 20 | ②租的甲板潛入中 第 2 局 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 4744 | end | 1246 | 942 | 682 | 0 | 341 |  |
| 21 | ②租的甲板潛入中 第 3 局 | judge | c3/judge | 1 |  | claude-haiku-5-5 | 1734 | end | 425 | 182 | 669 | 0 | 225 |  |
| 22 | ②租的甲板潛入中 第 3 局 | reward | c3/reward | 1 |  | claude-haiku-5-5 | 3230 | end | 3499 | 393 | 0 | 0 | 106 |  |
| 23 | ②租的甲板潛入中 第 3 局 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 6424 | end | 926 | 929 | 1283 | 0 | 301 |  |
| 24 | ②租的甲板潛入中 第 3 局 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 8955 | end | 659 | 1587 | 1283 | 0 | 437 |  |
| 25 | ③已經在鯨落 第 1 局 | judge | c4/judge | 1 |  | claude-haiku-5-5 | 1922 | end | 422 | 198 | 669 | 0 | 237 |  |
| 26 | ③已經在鯨落 第 1 局 | reward | c4/reward | 1 |  | claude-haiku-5-5 | 1853 | end | 3519 | 143 | 0 | 0 | 15 |  |
| 27 | ③已經在鯨落 第 1 局 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 8337 | end | 948 | 1331 | 1283 | 0 | 407 |  |
| 28 | ③已經在鯨落 第 2 局 | judge | c4/judge | 1 |  | claude-haiku-5-5 | 3473 | end | 424 | 471 | 669 | 0 | 166 |  |
| 29 | ③已經在鯨落 第 2 局 | judge | c4/judge | 2 |  | claude-haiku-5-5 | 1425 | end | 479 | 169 | 669 | 0 | 211 |  |
| 30 | ③已經在鯨落 第 2 局 | reward | c4/reward | 1 |  | claude-haiku-5-5 | 3120 | end | 3463 | 249 | 0 | 0 | 110 |  |
| 31 | ③已經在鯨落 第 2 局 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 11430 | end | 883 | 2091 | 1283 | 0 | 379 |  |
| 32 | ③已經在鯨落 第 3 局 | judge | c4/judge | 1 |  | claude-haiku-5-5 | 1948 | end | 424 | 152 | 669 | 0 | 201 |  |
| 33 | ③已經在鯨落 第 3 局 | reward | c4/reward | 1 |  | claude-haiku-5-5 | 3517 | end | 3473 | 483 | 0 | 0 | 110 |  |
| 34 | ③已經在鯨落 第 3 局 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 11904 | end | 893 | 2052 | 1283 | 0 | 496 |  |
| 35 | ③已經在鯨落 第 3 局 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 7796 | end | 727 | 1114 | 1283 | 0 | 472 |  |
| 36 | ⑦帶 id 第 1 局 | judge | c2/judge | 1 |  | claude-haiku-5-5 | 1427 | end | 445 | 136 | 669 | 0 | 188 |  |
| 37 | ⑦帶 id 第 1 局 | reward | c2/reward | 1 |  | claude-haiku-5-5 | 2906 | end | 3463 | 390 | 0 | 0 | 114 |  |
| 38 | ⑦帶 id 第 1 局 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 6332 | end | 957 | 934 | 1283 | 0 | 232 |  |
| 39 | ⑦帶 id 第 2 局 | judge | c2/judge | 1 |  | claude-haiku-5-5 | 1676 | end | 447 | 173 | 669 | 0 | 227 |  |
| 40 | ⑦帶 id 第 2 局 | reward | c2/reward | 1 |  | claude-haiku-5-5 | 3500 | end | 3499 | 537 | 0 | 0 | 225 |  |
| 41 | ⑦帶 id 第 2 局 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 6037 | end | 1031 | 984 | 1283 | 0 | 210 |  |
| 42 | ⑦帶 id 第 3 局 | judge | c2/judge | 1 |  | claude-haiku-5-5 | 2694 | end | 453 | 277 | 669 | 0 | 147 |  |
| 43 | ⑦帶 id 第 3 局 | judge | c2/judge | 2 |  | claude-haiku-5-5 | 1641 | end | 508 | 132 | 669 | 0 | 182 |  |
| 44 | ⑦帶 id 第 3 局 | reward | c2/reward | 1 |  | claude-haiku-5-5 | 2442 | end | 3461 | 365 | 0 | 0 | 189 |  |
| 45 | ⑦帶 id 第 3 局 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 4917 | end | 841 | 755 | 1283 | 0 | 226 |  |
