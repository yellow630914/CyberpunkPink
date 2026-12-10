# 0s 任務巡覽 片 2 帳本

自動產生（tests/real-ai；2026-12-10T02:33:36.504Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 24 | 16689 | 21573 | 15825 | 0 | 0 | 0 | 142.0 | 0.0126 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| rg_tail | 1 | narrate | 2815 | 0 | 0.0008 |
| bq_mugi | 14 | narrate、scene_gate、sex_record、sink、tendency、relate | 29797 | 0 | 0.0063 |
| bq_lian | 4 | narrate | 9203 | 0 | 0.0022 |
| bq_mara | 5 | narrate | 12272 | 0 | 0.0032 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | rg_tail | narrate | c1/text | 1 |  | claude-haiku-5-5 | 8092 | end | 727 | 1443 | 645 | 0 | 341 |  |
| 2 | bq_mugi | narrate | c2/text | 1 |  | claude-haiku-5-5 | 7263 | end | 626 | 976 | 645 | 0 | 409 |  |
| 3 | bq_mugi | narrate | / | 1 |  | claude-haiku-5-5 | 6014 | end | 504 | 871 | 645 | 0 | 309 |  |
| 4 | bq_mugi | narrate | c3/text | 1 |  | claude-haiku-5-5 | 5425 | end | 670 | 764 | 645 | 0 | 256 |  |
| 5 | bq_mugi | narrate | c4/text | 1 |  | claude-haiku-5-5 | 7883 | end | 831 | 1292 | 645 | 0 | 278 |  |
| 6 | bq_mugi | narrate | c5/text | 1 |  | claude-haiku-5-5 | 5541 | end | 684 | 843 | 645 | 0 | 220 |  |
| 7 | bq_mugi | narrate | c6/text | 1 |  | claude-haiku-5-5 | 6663 | end | 680 | 1006 | 645 | 0 | 341 |  |
| 8 | bq_mugi | scene_gate | c7/gate | 1 | 是 | claude-haiku-5-5 | 1114 | end | 747 | 108 | 979 | 0 | 138 |  |
| 9 | bq_mugi | narrate | c7/text | 1 | 是 | claude-haiku-5-5 | 10207 | end | 817 | 1508 | 645 | 0 | 493 |  |
| 10 | bq_mugi | sex_record | c8/sex | 1 | 是 | claude-haiku-5-5 | 1007 | end | 704 | 77 | 737 | 0 | 98 |  |
| 11 | bq_mugi | sink | c8/sink | 1 | 是 | claude-haiku-5-5 | 3474 | end | 671 | 397 | 601 | 0 | 104 |  |
| 12 | bq_mugi | tendency | c8/tend | 1 | 是 | claude-haiku-5-5 | 944 | end | 508 | 10 | 527 | 0 | 11 |  |
| 13 | bq_mugi | relate | c8/relate | 1 | 是 | claude-haiku-5-5 | 1027 | end | 450 | 28 | 634 | 0 | 43 |  |
| 14 | bq_mugi | sex_record | c8/sex | 2 | 是 | claude-haiku-5-5 | 1507 | end | 742 | 74 | 737 | 0 | 85 |  |
| 15 | bq_mugi | narrate | c8/text | 1 | 是 | claude-haiku-5-5 | 13889 | end | 1307 | 2527 | 645 | 0 | 545 |  |
| 16 | bq_lian | narrate | c10/text | 1 |  | claude-haiku-5-5 | 4594 | end | 455 | 679 | 645 | 0 | 223 |  |
| 17 | bq_lian | narrate | c11/text | 1 |  | claude-haiku-5-5 | 5534 | end | 640 | 842 | 645 | 0 | 263 |  |
| 18 | bq_lian | narrate | c12/text | 1 |  | claude-haiku-5-5 | 8585 | end | 826 | 1332 | 645 | 0 | 299 |  |
| 19 | bq_lian | narrate | c13/text | 1 |  | claude-haiku-5-5 | 7613 | end | 834 | 1015 | 645 | 0 | 332 |  |
| 20 | bq_mara | narrate | c15/text | 1 |  | claude-haiku-5-5 | 5910 | end | 560 | 845 | 645 | 0 | 290 |  |
| 21 | bq_mara | narrate | c16/text | 1 |  | claude-haiku-5-5 | 8103 | end | 869 | 1306 | 645 | 0 | 313 |  |
| 22 | bq_mara | narrate | / | 1 |  | claude-haiku-5-5 | 6395 | end | 434 | 924 | 645 | 0 | 436 |  |
| 23 | bq_mara | narrate | c17/text | 1 |  | claude-haiku-5-5 | 6631 | end | 631 | 1180 | 645 | 0 | 334 |  |
| 24 | bq_mara | narrate | c18/text | 1 |  | claude-haiku-5-5 | 8599 | end | 772 | 1526 | 645 | 0 | 353 |  |
