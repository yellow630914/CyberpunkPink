# 0s 重驗 0e5 帳本（份 N）

自動產生（tests/real-ai；2026-12-10T12:50:56.238Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 10 | 13293 | 13750 | 51433 | 32541 | 0 | 0 | 91.2 | 0.0128 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| N・pleasure 開場 | 1 | narrate | 14871 | 0 | 0.0013 |
| N・pleasure 自由行動 | 3 | judge、reward、narrate | 26431 | 0 | 0.0038 |
| N・pleasure 第一週 4 | 1 | narrate | 15041 | 0 | 0.0019 |
| N・nomad 開場 | 1 | narrate | 13913 | 0 | 0.0012 |
| N・nomad 自由行動 | 3 | judge、reward、narrate | 25473 | 0 | 0.0026 |
| N・nomad 第一週 4 | 1 | narrate | 15288 | 0 | 0.0020 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | N・pleasure 開場 | narrate | opening/text | 1 |  | claude-haiku-5-5 | 12048 | end | 1678 | 2046 | 11147 | 0 | 565 |  |
| 2 | N・pleasure 自由行動 | judge | c3/judge | 1 |  | claude-haiku-5-5 | 4570 | end | 574 | 700 | 0 | 3734 | 224 |  |
| 3 | N・pleasure 自由行動 | reward | c3/reward | 1 |  | claude-haiku-5-5 | 3585 | end | 950 | 222 | 0 | 5060 | 15 |  |
| 4 | N・pleasure 自由行動 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 15516 | end | 1250 | 2477 | 5988 | 5476 | 669 |  |
| 5 | N・pleasure 第一週 4 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 12711 | end | 2075 | 1992 | 5988 | 4986 | 482 |  |
| 6 | N・nomad 開場 | narrate | opening/text | 1 |  | claude-haiku-5-5 | 12765 | end | 1671 | 1789 | 10453 | 0 | 852 |  |
| 7 | N・nomad 自由行動 | judge | c3/judge | 1 |  | claude-haiku-5-5 | 2727 | end | 569 | 217 | 3570 | 145 | 238 |  |
| 8 | N・nomad 自由行動 | reward | c3/reward | 1 |  | claude-haiku-5-5 | 4393 | end | 1002 | 700 | 2311 | 2734 | 170 |  |
| 9 | N・nomad 自由行動 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 9351 | end | 1367 | 1390 | 5988 | 5480 | 537 |  |
| 10 | N・nomad 第一週 4 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 13577 | end | 2157 | 2217 | 5988 | 4926 | 473 |  |
