# 0s 重驗 0eb 帳本

自動產生（tests/real-ai；2026-12-10T12:50:43.368Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 16 | 18631 | 13728 | 21134 | 0 | 0 | 0 | 88.6 | 0.0089 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| （開局前） | 16 | narrate、judge、reward、polish | 53493 | 0 | 0.0089 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 11902 | end | 1595 | 1819 | 1564 | 0 | 672 |  |
| 2 | （開局前） | narrate | c1/text | 1 |  | claude-haiku-5-5 | 4656 | end | 815 | 675 | 1564 | 0 | 205 |  |
| 3 | （開局前） | narrate | / | 1 |  | claude-haiku-5-5 | 3775 | end | 509 | 447 | 1564 | 0 | 359 |  |
| 4 | （開局前） | narrate | c1/text | 1 |  | claude-haiku-5-5 | 561 | end | 815 | 70 | 1564 | 0 | 86 |  |
| 5 | （開局前） | narrate | more_text/continue | 1 |  | claude-haiku-5-5 | 3351 | end | 769 | 379 | 1564 | 0 | 324 |  |
| 6 | （開局前） | narrate | more_text/rewrite | 1 |  | claude-haiku-5-5 | 2433 | end | 782 | 208 | 1564 | 0 | 158 |  |
| 7 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 10738 | end | 1519 | 1773 | 1564 | 0 | 458 |  |
| 8 | （開局前） | narrate | c1/text | 1 |  | claude-haiku-5-5 | 5988 | end | 923 | 872 | 1564 | 0 | 334 |  |
| 9 | （開局前） | narrate | c1/text | 1 |  | claude-haiku-5-5 | 4650 | end | 923 | 680 | 1564 | 0 | 224 |  |
| 10 | （開局前） | narrate | more_text/continue | 1 |  | claude-haiku-5-5 | 5002 | end | 1091 | 762 | 1564 | 0 | 160 |  |
| 11 | （開局前） | narrate | more_text/rewrite | 1 |  | claude-haiku-5-5 | 4648 | end | 890 | 809 | 1564 | 0 | 150 |  |
| 12 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 12236 | end | 1595 | 2085 | 1564 | 0 | 576 |  |
| 13 | （開局前） | judge | c1/judge | 1 |  | claude-haiku-5-5 | 3435 | end | 457 | 434 | 802 | 0 | 155 |  |
| 14 | （開局前） | reward | c1/reward | 1 |  | claude-haiku-5-5 | 3127 | end | 3652 | 307 | 0 | 0 | 15 |  |
| 15 | （開局前） | narrate | c1/text | 1 |  | claude-haiku-5-5 | 7276 | end | 852 | 1264 | 1564 | 0 | 297 |  |
| 16 | （開局前） | polish | c1/polish | 1 |  | claude-haiku-5-5 | 4789 | end | 1444 | 1144 | 0 | 0 | 296 |  |
