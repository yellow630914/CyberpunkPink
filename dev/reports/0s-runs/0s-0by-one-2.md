# 0s 任務巡覽 片 2 帳本

自動產生（tests/real-ai；2026-12-10T02:33:44.225Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 33 | 24553 | 23731 | 22228 | 0 | 0 | 0 | 165.3 | 0.0145 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| rg_tail | 1 | narrate | 2217 | 0 | 0.0005 |
| bq_mugi | 10 | narrate、scene_gate、sex_record、sink、tendency、relate | 21743 | 0 | 0.0045 |
| bq_lian | 11 | narrate、scene_gate、sex_record、sink、tendency、relate | 22266 | 0 | 0.0042 |
| bq_mara | 11 | narrate、scene_gate、sex_record、sink、tendency、relate | 24286 | 0 | 0.0053 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | rg_tail | narrate | c1/text | 1 |  | claude-haiku-5-5 | 5291 | end | 741 | 831 | 645 | 0 | 242 |  |
| 2 | bq_mugi | narrate | c2/text | 1 |  | claude-haiku-5-5 | 7890 | end | 626 | 1284 | 645 | 0 | 285 |  |
| 3 | bq_mugi | narrate | c3/text | 1 |  | claude-haiku-5-5 | 11008 | end | 931 | 1781 | 645 | 0 | 366 |  |
| 4 | bq_mugi | scene_gate | c4/gate | 1 | 是 | claude-haiku-5-5 | 1345 | end | 746 | 117 | 979 | 0 | 147 |  |
| 5 | bq_mugi | narrate | c4/text | 1 | 是 | claude-haiku-5-5 | 11734 | end | 813 | 1870 | 645 | 0 | 467 |  |
| 6 | bq_mugi | sex_record | c5/sex | 1 | 是 | claude-haiku-5-5 | 3954 | end | 704 | 492 | 737 | 0 | 98 |  |
| 7 | bq_mugi | sink | c5/sink | 1 | 是 | claude-haiku-5-5 | 3568 | end | 671 | 449 | 601 | 0 | 121 |  |
| 8 | bq_mugi | tendency | c5/tend | 1 | 是 | claude-haiku-5-5 | 1039 | end | 508 | 10 | 527 | 0 | 11 |  |
| 9 | bq_mugi | relate | c5/relate | 1 | 是 | claude-haiku-5-5 | 877 | end | 452 | 29 | 634 | 0 | 44 |  |
| 10 | bq_mugi | sex_record | c5/sex | 2 | 是 | claude-haiku-5-5 | 983 | end | 742 | 87 | 737 | 0 | 105 |  |
| 11 | bq_mugi | narrate | c5/text | 1 | 是 | claude-haiku-5-5 | 7801 | end | 1317 | 1319 | 645 | 0 | 503 |  |
| 12 | bq_lian | narrate | c7/text | 1 |  | claude-haiku-5-5 | 4551 | end | 455 | 653 | 645 | 0 | 229 |  |
| 13 | bq_lian | narrate | c8/text | 1 |  | claude-haiku-5-5 | 8028 | end | 640 | 1252 | 645 | 0 | 364 |  |
| 14 | bq_lian | narrate | c9/text | 1 |  | claude-haiku-5-5 | 7368 | end | 888 | 1099 | 645 | 0 | 424 |  |
| 15 | bq_lian | scene_gate | c10/gate | 1 | 是 | claude-haiku-5-5 | 1081 | end | 772 | 97 | 979 | 0 | 124 |  |
| 16 | bq_lian | narrate | c10/text | 1 | 是 | claude-haiku-5-5 | 10686 | end | 872 | 1762 | 645 | 0 | 314 |  |
| 17 | bq_lian | sex_record | c11/sex | 1 | 是 | claude-haiku-5-5 | 2303 | end | 762 | 69 | 737 | 0 | 84 |  |
| 18 | bq_lian | sink | c11/sink | 1 | 是 | claude-haiku-5-5 | 2822 | end | 742 | 341 | 601 | 0 | 101 |  |
| 19 | bq_lian | tendency | c11/tend | 1 | 是 | claude-haiku-5-5 | 939 | end | 580 | 10 | 527 | 0 | 11 |  |
| 20 | bq_lian | relate | c11/relate | 1 | 是 | claude-haiku-5-5 | 734 | end | 447 | 25 | 634 | 0 | 40 |  |
| 21 | bq_lian | sex_record | c11/sex | 2 | 是 | claude-haiku-5-5 | 837 | end | 800 | 62 | 737 | 0 | 72 |  |
| 22 | bq_lian | narrate | c11/text | 1 | 是 | claude-haiku-5-5 | 7621 | end | 1344 | 1154 | 645 | 0 | 448 |  |
| 23 | bq_mara | narrate | c13/text | 1 |  | claude-haiku-5-5 | 8300 | end | 560 | 1367 | 645 | 0 | 335 |  |
| 24 | bq_mara | narrate | c14/text | 1 |  | claude-haiku-5-5 | 8196 | end | 726 | 1275 | 645 | 0 | 471 |  |
| 25 | bq_mara | narrate | c15/text | 1 |  | claude-haiku-5-5 | 8351 | end | 804 | 1300 | 645 | 0 | 461 |  |
| 26 | bq_mara | narrate | c16/text | 1 |  | claude-haiku-5-5 | 10957 | end | 724 | 1894 | 645 | 0 | 449 |  |
| 27 | bq_mara | scene_gate | c17/gate | 1 | 是 | claude-haiku-5-5 | 1433 | end | 745 | 96 | 979 | 0 | 124 |  |
| 28 | bq_mara | narrate | c17/text | 1 | 是 | claude-haiku-5-5 | 8119 | end | 728 | 1213 | 645 | 0 | 404 |  |
| 29 | bq_mara | sex_record | c18/sex | 1 | 是 | claude-haiku-5-5 | 1578 | end | 728 | 85 | 737 | 0 | 102 |  |
| 30 | bq_mara | sink | c18/sink | 1 | 是 | claude-haiku-5-5 | 3314 | end | 708 | 392 | 601 | 0 | 108 |  |
| 31 | bq_mara | tendency | c18/tend | 1 | 是 | claude-haiku-5-5 | 3186 | end | 546 | 10 | 527 | 0 | 11 |  |
| 32 | bq_mara | relate | c18/relate | 1 | 是 | claude-haiku-5-5 | 2654 | end | 455 | 169 | 634 | 0 | 41 |  |
| 33 | bq_mara | narrate | c18/text | 1 | 是 | claude-haiku-5-5 | 6799 | end | 1276 | 1137 | 645 | 0 | 436 |  |
