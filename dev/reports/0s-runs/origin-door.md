# 0s 0cg 重驗帳本

自動產生（tests/real-ai；2026-12-10T08:55:13.574Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 20 | 19870 | 19621 | 20538 | 2282 | 0 | 0 | 126.9 | 0.0123 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| （開局前） | 20 | narrate | 62311 | 0 | 0.0123 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 11672 | end | 1510 | 2172 | 0 | 1141 | 462 |  |
| 2 | （開局前） | narrate | c1/text | 1 |  | claude-haiku-5-5 | 2670 | end | 680 | 235 | 0 | 1141 | 193 |  |
| 3 | （開局前） | narrate | c3/text | 1 |  | claude-haiku-5-5 | 7099 | end | 944 | 1072 | 1141 | 0 | 375 |  |
| 4 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 7833 | end | 1472 | 1222 | 1141 | 0 | 445 |  |
| 5 | （開局前） | narrate | c1/text | 1 |  | claude-haiku-5-5 | 3231 | end | 680 | 498 | 1141 | 0 | 210 |  |
| 6 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 11013 | end | 1442 | 1855 | 1141 | 0 | 537 |  |
| 7 | （開局前） | narrate | c1/text | 1 |  | claude-haiku-5-5 | 2203 | end | 788 | 182 | 1141 | 0 | 149 |  |
| 8 | （開局前） | narrate | c3/text | 1 |  | claude-haiku-5-5 | 6270 | end | 890 | 919 | 1141 | 0 | 384 |  |
| 9 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 9177 | end | 1436 | 1375 | 1141 | 0 | 562 |  |
| 10 | （開局前） | narrate | c1/text | 1 |  | claude-haiku-5-5 | 2288 | end | 704 | 250 | 1141 | 0 | 213 |  |
| 11 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 9750 | end | 1436 | 1627 | 1141 | 0 | 413 |  |
| 12 | （開局前） | narrate | c1/text | 1 |  | claude-haiku-5-5 | 2888 | end | 788 | 309 | 1141 | 0 | 244 |  |
| 13 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 5405 | end | 410 | 765 | 1141 | 0 | 398 |  |
| 14 | （開局前） | narrate | c2/text | 1 |  | claude-haiku-5-5 | 6896 | end | 548 | 1104 | 1141 | 0 | 215 |  |
| 15 | （開局前） | narrate | c4/text | 1 |  | claude-haiku-5-5 | 7628 | end | 925 | 1245 | 1141 | 0 | 395 |  |
| 16 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 10066 | end | 1442 | 1797 | 1141 | 0 | 470 |  |
| 17 | （開局前） | narrate | c1/text | 1 |  | claude-haiku-5-5 | 2160 | end | 698 | 235 | 1141 | 0 | 207 |  |
| 18 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 8898 | end | 1426 | 1316 | 1141 | 0 | 499 |  |
| 19 | （開局前） | narrate | c1/text | 1 |  | claude-haiku-5-5 | 4519 | end | 692 | 637 | 1141 | 0 | 276 |  |
| 20 | （開局前） | narrate | c3/text | 1 |  | claude-haiku-5-5 | 5277 | end | 959 | 806 | 1141 | 0 | 283 |  |
