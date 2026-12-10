# 0s 任務巡覽 片 0 帳本

自動產生（tests/real-ai；2026-12-10T02:28:26.386Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 14 | 10427 | 12237 | 9283 | 0 | 0 | 0 | 78.5 | 0.0073 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| bq_chihaya | 5 | narrate | 11312 | 0 | 0.0028 |
| bq_camilla | 9 | narrate、scene_gate、sex_record、sink、tendency、relate | 20635 | 0 | 0.0045 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | bq_chihaya | narrate | c1/text | 1 |  | claude-haiku-5-5 | 7328 | end | 663 | 1303 | 645 | 0 | 326 |  |
| 2 | bq_chihaya | narrate | c2/text | 1 |  | claude-haiku-5-5 | 5754 | end | 644 | 804 | 645 | 0 | 285 |  |
| 3 | bq_chihaya | narrate | c3/text | 1 |  | claude-haiku-5-5 | 4137 | end | 562 | 607 | 645 | 0 | 181 |  |
| 4 | bq_chihaya | narrate | c4/text | 1 |  | claude-haiku-5-5 | 8615 | end | 812 | 1587 | 645 | 0 | 305 |  |
| 5 | bq_chihaya | narrate | c5/text | 1 |  | claude-haiku-5-5 | 3743 | end | 558 | 547 | 645 | 0 | 124 |  |
| 6 | bq_camilla | narrate | c6/text | 1 |  | claude-haiku-5-5 | 6514 | end | 566 | 1163 | 645 | 0 | 278 |  |
| 7 | bq_camilla | narrate | c7/text | 1 |  | claude-haiku-5-5 | 7659 | end | 946 | 1201 | 645 | 0 | 398 |  |
| 8 | bq_camilla | scene_gate | c8/gate | 1 | 是 | claude-haiku-5-5 | 1452 | end | 769 | 129 | 979 | 0 | 158 |  |
| 9 | bq_camilla | narrate | c8/text | 1 | 是 | claude-haiku-5-5 | 12740 | end | 895 | 1945 | 645 | 0 | 633 |  |
| 10 | bq_camilla | sex_record | c9/sex | 1 | 是 | claude-haiku-5-5 | 3709 | end | 770 | 483 | 737 | 0 | 113 |  |
| 11 | bq_camilla | sink | c9/sink | 1 | 是 | claude-haiku-5-5 | 3922 | end | 745 | 496 | 601 | 0 | 112 |  |
| 12 | bq_camilla | tendency | c9/tend | 1 | 是 | claude-haiku-5-5 | 643 | end | 580 | 10 | 527 | 0 | 11 |  |
| 13 | bq_camilla | relate | c9/relate | 1 | 是 | claude-haiku-5-5 | 1042 | end | 464 | 81 | 634 | 0 | 101 |  |
| 14 | bq_camilla | narrate | c9/text | 1 | 是 | claude-haiku-5-5 | 11249 | end | 1453 | 1881 | 645 | 0 | 479 |  |
