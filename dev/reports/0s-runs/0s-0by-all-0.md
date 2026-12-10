# 0s 任務巡覽 片 0 帳本

自動產生（tests/real-ai；2026-12-10T02:28:23.571Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 11 | 7897 | 12556 | 7095 | 0 | 0 | 0 | 81.7 | 0.0071 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| bq_chihaya | 1 | narrate | 2985 | 0 | 0.0009 |
| bq_camilla | 10 | narrate | 24563 | 0 | 0.0063 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | bq_chihaya | narrate | c1/text | 1 |  | claude-haiku-5-5 | 9669 | end | 727 | 1613 | 645 | 0 | 358 |  |
| 2 | bq_camilla | narrate | c2/text | 1 |  | claude-haiku-5-5 | 5982 | end | 624 | 938 | 645 | 0 | 213 |  |
| 3 | bq_camilla | narrate | / | 1 |  | claude-haiku-5-5 | 4492 | end | 390 | 698 | 645 | 0 | 346 |  |
| 4 | bq_camilla | narrate | c3/text | 1 |  | claude-haiku-5-5 | 6887 | end | 671 | 1068 | 645 | 0 | 323 |  |
| 5 | bq_camilla | narrate | c4/text | 1 |  | claude-haiku-5-5 | 7211 | end | 763 | 1153 | 645 | 0 | 396 |  |
| 6 | bq_camilla | narrate | c5/text | 1 |  | claude-haiku-5-5 | 5677 | end | 718 | 844 | 645 | 0 | 271 |  |
| 7 | bq_camilla | narrate | c6/text | 1 |  | claude-haiku-5-5 | 9076 | end | 796 | 1318 | 645 | 0 | 350 |  |
| 8 | bq_camilla | narrate | c7/text | 1 |  | claude-haiku-5-5 | 7839 | end | 765 | 1125 | 645 | 0 | 395 |  |
| 9 | bq_camilla | narrate | c8/text | 1 |  | claude-haiku-5-5 | 8264 | end | 808 | 1257 | 645 | 0 | 409 |  |
| 10 | bq_camilla | narrate | c9/text | 1 |  | claude-haiku-5-5 | 9191 | end | 797 | 1439 | 645 | 0 | 429 |  |
| 11 | bq_camilla | narrate | c10/text | 1 |  | claude-haiku-5-5 | 7429 | end | 838 | 1103 | 645 | 0 | 416 |  |
