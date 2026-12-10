# 0s 重驗 0e5 帳本（份 B）

自動產生（tests/real-ai；2026-12-10T12:56:49.767Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 35 | 57195 | 68417 | 213381 | 87950 | 0 | 0 | 417.4 | 0.0531 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| B・hive 開場 | 1 | narrate | 14014 | 0 | 0.0012 |
| B・hive 自由行動 | 3 | judge、reward、narrate | 25975 | 0 | 0.0027 |
| B・hive 第一週 4 | 1 | narrate | 20274 | 0 | 0.0035 |
| B・corp 開場 | 1 | narrate | 14725 | 0 | 0.0015 |
| B・corp 自由行動 | 3 | judge、reward、narrate | 27574 | 0 | 0.0028 |
| B・corp 第一週 4 | 1 | narrate | 20459 | 0 | 0.0034 |
| B・nomad 開場 | 1 | narrate | 13870 | 0 | 0.0011 |
| B・nomad 自由行動 | 3 | judge、reward、narrate | 26396 | 0 | 0.0028 |
| B・nomad 第一週 4 | 1 | narrate | 18751 | 0 | 0.0030 |
| B・pleasure 開場 | 1 | narrate | 14923 | 0 | 0.0013 |
| B・pleasure 自由行動 | 3 | judge、reward、narrate | 25987 | 0 | 0.0027 |
| B・pleasure 第一週 4 | 1 | narrate | 18753 | 0 | 0.0029 |
| B・oldport 開場 | 1 | narrate | 14921 | 0 | 0.0015 |
| B・oldport 自由行動 | 3 | judge、reward、narrate | 25808 | 0 | 0.0025 |
| B・oldport 第一週 4 | 1 | narrate | 19719 | 0 | 0.0034 |
| B・sakura 開場 | 1 | narrate | 14064 | 0 | 0.0013 |
| B・sakura 自由行動 | 3 | judge、reward、narrate | 27644 | 0 | 0.0034 |
| B・sakura 第一週 4 | 1 | narrate | 20271 | 0 | 0.0034 |
| B・under 開場 | 1 | narrate | 14912 | 0 | 0.0018 |
| B・under 自由行動 | 3 | judge、reward、narrate | 28056 | 0 | 0.0034 |
| B・under 第一週 4 | 1 | narrate | 19847 | 0 | 0.0036 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | B・hive 開場 | narrate | opening/text | 1 |  | claude-haiku-5-5 | 11512 | end | 1761 | 1756 | 10497 | 0 | 645 |  |
| 2 | B・hive 自由行動 | judge | c3/judge | 1 |  | claude-haiku-5-5 | 2254 | end | 572 | 237 | 3715 | 0 | 277 |  |
| 3 | B・hive 自由行動 | reward | c3/reward | 1 |  | claude-haiku-5-5 | 6371 | end | 899 | 1034 | 5049 | 0 | 132 |  |
| 4 | B・hive 自由行動 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 12647 | end | 1292 | 2008 | 5988 | 5181 | 664 |  |
| 5 | B・hive 第一週 4 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 26690 | end | 3649 | 4660 | 5988 | 5977 | 1173 |  |
| 6 | B・corp 開場 | narrate | opening/text | 1 |  | claude-haiku-5-5 | 14264 | end | 1725 | 2539 | 10461 | 0 | 690 |  |
| 7 | B・corp 自由行動 | judge | c3/judge | 1 |  | claude-haiku-5-5 | 2833 | end | 568 | 274 | 3715 | 0 | 307 |  |
| 8 | B・corp 自由行動 | reward | c3/reward | 1 |  | claude-haiku-5-5 | 2367 | end | 1021 | 170 | 5049 | 0 | 15 |  |
| 9 | B・corp 自由行動 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 15362 | end | 1370 | 2479 | 5988 | 6940 | 757 |  |
| 10 | B・corp 第一週 4 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 24917 | end | 3648 | 4308 | 5988 | 6515 | 1360 |  |
| 11 | B・nomad 開場 | narrate | opening/text | 1 |  | claude-haiku-5-5 | 10469 | end | 1684 | 1733 | 10453 | 0 | 455 |  |
| 12 | B・nomad 自由行動 | judge | c3/judge | 1 |  | claude-haiku-5-5 | 2432 | end | 561 | 246 | 3715 | 0 | 284 |  |
| 13 | B・nomad 自由行動 | reward | c3/reward | 1 |  | claude-haiku-5-5 | 5245 | end | 1042 | 865 | 5045 | 0 | 172 |  |
| 14 | B・nomad 自由行動 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 13425 | end | 1359 | 2338 | 5988 | 5237 | 499 |  |
| 15 | B・nomad 第一週 4 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 21503 | end | 3508 | 3693 | 5988 | 5562 | 1330 |  |
| 16 | B・pleasure 開場 | narrate | opening/text | 1 |  | claude-haiku-5-5 | 13025 | end | 1689 | 2087 | 11147 | 0 | 596 |  |
| 17 | B・pleasure 自由行動 | judge | c3/judge | 1 |  | claude-haiku-5-5 | 2026 | end | 579 | 206 | 3734 | 0 | 255 |  |
| 18 | B・pleasure 自由行動 | reward | c3/reward | 1 |  | claude-haiku-5-5 | 3547 | end | 896 | 516 | 5060 | 0 | 159 |  |
| 19 | B・pleasure 自由行動 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 16358 | end | 1262 | 2608 | 5988 | 5138 | 589 |  |
| 20 | B・pleasure 第一週 4 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 21488 | end | 3641 | 3446 | 5988 | 5678 | 1366 |  |
| 21 | B・oldport 開場 | narrate | opening/text | 1 |  | claude-haiku-5-5 | 15437 | end | 1685 | 2482 | 10754 | 0 | 482 |  |
| 22 | B・oldport 自由行動 | judge | c3/judge | 1 |  | claude-haiku-5-5 | 1621 | end | 574 | 204 | 3715 | 0 | 247 |  |
| 23 | B・oldport 自由行動 | reward | c3/reward | 1 |  | claude-haiku-5-5 | 3209 | end | 938 | 433 | 5045 | 0 | 127 |  |
| 24 | B・oldport 自由行動 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 13897 | end | 1256 | 2164 | 5988 | 5491 | 620 |  |
| 25 | B・oldport 第一週 4 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 27106 | end | 3610 | 4456 | 5988 | 5665 | 1627 |  |
| 26 | B・sakura 開場 | narrate | opening/text | 1 |  | claude-haiku-5-5 | 13063 | end | 1690 | 1968 | 10406 | 0 | 884 |  |
| 27 | B・sakura 自由行動 | judge | c3/judge | 1 |  | claude-haiku-5-5 | 1975 | end | 574 | 218 | 3570 | 149 | 262 |  |
| 28 | B・sakura 自由行動 | reward | c3/reward | 1 |  | claude-haiku-5-5 | 4607 | end | 942 | 648 | 2311 | 2746 | 161 |  |
| 29 | B・sakura 自由行動 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 16481 | end | 1307 | 2809 | 5988 | 6382 | 583 |  |
| 30 | B・sakura 第一週 4 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 24369 | end | 3629 | 4284 | 5988 | 6370 | 1080 |  |
| 31 | B・under 開場 | narrate | opening/text | 1 |  | claude-haiku-5-5 | 17068 | end | 1668 | 3017 | 10227 | 0 | 520 |  |
| 32 | B・under 自由行動 | judge | c3/judge | 1 |  | claude-haiku-5-5 | 2264 | end | 572 | 227 | 3570 | 128 | 262 |  |
| 33 | B・under 自由行動 | reward | c3/reward | 1 |  | claude-haiku-5-5 | 3640 | end | 1034 | 623 | 2311 | 2718 | 181 |  |
| 34 | B・under 自由行動 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 16060 | end | 1300 | 2733 | 5988 | 6852 | 611 |  |
| 35 | B・under 第一週 4 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 27854 | end | 3690 | 4948 | 5988 | 5221 | 1312 |  |
