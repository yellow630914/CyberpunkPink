# 0s 重驗 0e8 帳本

自動產生（tests/real-ai；2026-12-10T13:04:10.777Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 58 | 56996 | 38590 | 57047 | 0 | 0 | 0 | 277.0 | 0.0256 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| 清掉存檔裡開著的事 | 2 | narrate | 6970 | 0 | 0.0014 |
| studio s2 o1（由你慢慢主導，改 guest） | 11 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 29384 | 0 | 0.0053 |
| studio s2 o2（照劇本走，維持 worker） | 11 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 28554 | 0 | 0.0049 |
| peach s3 o2（反過來讓她用嘴，改 guest） | 12 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 30895 | 0 | 0.0048 |
| peach s3 o1（照她的節奏含，維持 worker） | 12 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 32858 | 0 | 0.0058 |
| cheer s2 o1（讓她留下來看，不改 worker） | 10 | narrate、scene_gate、reward、sex_record、sink、tendency、relate | 23972 | 0 | 0.0035 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 清掉存檔裡開著的事 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 7539 | end | 862 | 1121 | 1564 | 0 | 378 |  |
| 2 | 清掉存檔裡開著的事 | narrate | / | 1 |  | claude-haiku-5-5 | 9024 | end | 567 | 1292 | 1564 | 0 | 324 |  |
| 3 | studio s2 o1（由你慢慢主導，改 guest） | narrate | / | 1 |  | claude-haiku-5-5 | 5041 | end | 567 | 694 | 1564 | 0 | 221 |  |
| 4 | studio s2 o1（由你慢慢主導，改 guest） | scene_gate | c2/gate | 1 | 是 | claude-haiku-5-5 | 4266 | end | 738 | 556 | 979 | 0 | 184 |  |
| 5 | studio s2 o1（由你慢慢主導，改 guest） | narrate | c2/text | 1 | 是 | claude-haiku-5-5 | 9627 | end | 929 | 1733 | 1564 | 0 | 359 |  |
| 6 | studio s2 o1（由你慢慢主導，改 guest） | reward | c3/reward | 1 |  | claude-haiku-5-5 | 1522 | end | 3558 | 103 | 0 | 0 | 15 |  |
| 7 | studio s2 o1（由你慢慢主導，改 guest） | sex_record | c3/sex | 1 | 是 | claude-haiku-5-5 | 3413 | end | 652 | 304 | 737 | 0 | 94 |  |
| 8 | studio s2 o1（由你慢慢主導，改 guest） | sink | c3/sink | 1 | 是 | claude-haiku-5-5 | 4022 | end | 615 | 509 | 601 | 0 | 102 |  |
| 9 | studio s2 o1（由你慢慢主導，改 guest） | tendency | c3/tend | 1 | 是 | claude-haiku-5-5 | 911 | end | 456 | 10 | 527 | 0 | 11 |  |
| 10 | studio s2 o1（由你慢慢主導，改 guest） | relate | c3/relate | 1 |  | claude-haiku-5-5 | 842 | end | 488 | 28 | 634 | 0 | 40 |  |
| 11 | studio s2 o1（由你慢慢主導，改 guest） | sex_record | c3/sex | 2 | 是 | claude-haiku-5-5 | 3172 | end | 688 | 375 | 737 | 0 | 97 |  |
| 12 | studio s2 o1（由你慢慢主導，改 guest） | narrate | c3/text | 1 | 是 | claude-haiku-5-5 | 13590 | end | 1502 | 2492 | 1564 | 0 | 711 |  |
| 13 | studio s2 o1（由你慢慢主導，改 guest） | narrate | / | 1 |  | claude-haiku-5-5 | 9667 | end | 567 | 1349 | 1564 | 0 | 274 |  |
| 14 | studio s2 o2（照劇本走，維持 worker） | narrate | / | 1 |  | claude-haiku-5-5 | 7258 | end | 567 | 958 | 1564 | 0 | 197 |  |
| 15 | studio s2 o2（照劇本走，維持 worker） | scene_gate | c2/gate | 1 | 是 | claude-haiku-5-5 | 1588 | end | 683 | 109 | 979 | 0 | 151 |  |
| 16 | studio s2 o2（照劇本走，維持 worker） | narrate | c2/text | 1 | 是 | claude-haiku-5-5 | 8425 | end | 840 | 1314 | 1564 | 0 | 318 |  |
| 17 | studio s2 o2（照劇本走，維持 worker） | reward | c3/reward | 1 |  | claude-haiku-5-5 | 1293 | end | 3560 | 83 | 0 | 0 | 15 |  |
| 18 | studio s2 o2（照劇本走，維持 worker） | sex_record | c3/sex | 1 | 是 | claude-haiku-5-5 | 3274 | end | 632 | 425 | 737 | 0 | 89 |  |
| 19 | studio s2 o2（照劇本走，維持 worker） | sink | c3/sink | 1 | 是 | claude-haiku-5-5 | 3086 | end | 595 | 448 | 601 | 0 | 96 |  |
| 20 | studio s2 o2（照劇本走，維持 worker） | tendency | c3/tend | 1 | 是 | claude-haiku-5-5 | 577 | end | 436 | 10 | 527 | 0 | 11 |  |
| 21 | studio s2 o2（照劇本走，維持 worker） | relate | c3/relate | 1 |  | claude-haiku-5-5 | 1090 | end | 490 | 28 | 634 | 0 | 40 |  |
| 22 | studio s2 o2（照劇本走，維持 worker） | sex_record | c3/sex | 2 | 是 | claude-haiku-5-5 | 3150 | end | 669 | 355 | 737 | 0 | 103 |  |
| 23 | studio s2 o2（照劇本走，維持 worker） | narrate | c3/text | 1 | 是 | claude-haiku-5-5 | 14242 | end | 1504 | 2519 | 1564 | 0 | 568 |  |
| 24 | studio s2 o2（照劇本走，維持 worker） | narrate | / | 1 |  | claude-haiku-5-5 | 7494 | end | 697 | 1161 | 1564 | 0 | 248 |  |
| 25 | peach s3 o2（反過來讓她用嘴，改 guest） | narrate | / | 1 |  | claude-haiku-5-5 | 6820 | end | 697 | 1182 | 1564 | 0 | 256 |  |
| 26 | peach s3 o2（反過來讓她用嘴，改 guest） | scene_gate | c2/gate | 1 | 是 | claude-haiku-5-5 | 1510 | end | 731 | 127 | 979 | 0 | 164 |  |
| 27 | peach s3 o2（反過來讓她用嘴，改 guest） | narrate | c2/text | 1 | 是 | claude-haiku-5-5 | 8406 | end | 984 | 1238 | 1564 | 0 | 513 |  |
| 28 | peach s3 o2（反過來讓她用嘴，改 guest） | reward | c3/reward | 1 |  | claude-haiku-5-5 | 2135 | end | 3564 | 125 | 0 | 0 | 15 |  |
| 29 | peach s3 o2（反過來讓她用嘴，改 guest） | sex_record | c3/sex | 1 | 是 | claude-haiku-5-5 | 4702 | end | 656 | 367 | 737 | 0 | 101 |  |
| 30 | peach s3 o2（反過來讓她用嘴，改 guest） | sink | c3/sink | 1 | 是 | claude-haiku-5-5 | 3599 | end | 614 | 378 | 601 | 0 | 96 |  |
| 31 | peach s3 o2（反過來讓她用嘴，改 guest） | tendency | c3/tend | 1 | 是 | claude-haiku-5-5 | 702 | end | 450 | 10 | 527 | 0 | 11 |  |
| 32 | peach s3 o2（反過來讓她用嘴，改 guest） | relate | c3/relate | 1 |  | claude-haiku-5-5 | 2755 | end | 499 | 126 | 634 | 0 | 40 |  |
| 33 | peach s3 o2（反過來讓她用嘴，改 guest） | sex_record | c3/sex | 2 | 是 | claude-haiku-5-5 | 991 | end | 693 | 80 | 737 | 0 | 99 |  |
| 34 | peach s3 o2（反過來讓她用嘴，改 guest） | narrate | c3/text | 1 | 是 | claude-haiku-5-5 | 8616 | end | 1530 | 1305 | 1564 | 0 | 422 |  |
| 35 | peach s3 o2（反過來讓她用嘴，改 guest） | narrate | / | 1 |  | claude-haiku-5-5 | 7265 | end | 697 | 912 | 1564 | 0 | 309 |  |
| 36 | peach s3 o2（反過來讓她用嘴，改 guest） | narrate | / | 1 |  | claude-haiku-5-5 | 7427 | end | 697 | 1198 | 1564 | 0 | 268 |  |
| 37 | peach s3 o1（照她的節奏含，維持 worker） | narrate | / | 1 |  | claude-haiku-5-5 | 5756 | end | 697 | 1003 | 1564 | 0 | 227 |  |
| 38 | peach s3 o1（照她的節奏含，維持 worker） | scene_gate | c2/gate | 1 | 是 | claude-haiku-5-5 | 1311 | end | 728 | 117 | 979 | 0 | 159 |  |
| 39 | peach s3 o1（照她的節奏含，維持 worker） | narrate | c2/text | 1 | 是 | claude-haiku-5-5 | 8730 | end | 972 | 1280 | 1564 | 0 | 503 |  |
| 40 | peach s3 o1（照她的節奏含，維持 worker） | reward | c3/reward | 1 |  | claude-haiku-5-5 | 1669 | end | 3566 | 112 | 0 | 0 | 15 |  |
| 41 | peach s3 o1（照她的節奏含，維持 worker） | sex_record | c3/sex | 1 | 是 | claude-haiku-5-5 | 3616 | end | 676 | 538 | 737 | 0 | 89 |  |
| 42 | peach s3 o1（照她的節奏含，維持 worker） | sink | c3/sink | 1 | 是 | claude-haiku-5-5 | 3120 | end | 634 | 337 | 601 | 0 | 87 |  |
| 43 | peach s3 o1（照她的節奏含，維持 worker） | tendency | c3/tend | 1 | 是 | claude-haiku-5-5 | 592 | end | 470 | 10 | 527 | 0 | 11 |  |
| 44 | peach s3 o1（照她的節奏含，維持 worker） | relate | c3/relate | 1 |  | claude-haiku-5-5 | 737 | end | 501 | 28 | 634 | 0 | 40 |  |
| 45 | peach s3 o1（照她的節奏含，維持 worker） | sex_record | c3/sex | 2 | 是 | claude-haiku-5-5 | 2724 | end | 713 | 283 | 737 | 0 | 93 |  |
| 46 | peach s3 o1（照她的節奏含，維持 worker） | narrate | c3/text | 1 | 是 | claude-haiku-5-5 | 12693 | end | 1548 | 2076 | 1564 | 0 | 527 |  |
| 47 | peach s3 o1（照她的節奏含，維持 worker） | narrate | / | 1 |  | claude-haiku-5-5 | 10710 | end | 713 | 1612 | 1564 | 0 | 399 |  |
| 48 | peach s3 o1（照她的節奏含，維持 worker） | narrate | / | 1 |  | claude-haiku-5-5 | 9161 | end | 713 | 1496 | 1564 | 0 | 354 |  |
| 49 | cheer s2 o1（讓她留下來看，不改 worker） | narrate | / | 1 |  | claude-haiku-5-5 | 5990 | end | 713 | 794 | 1564 | 0 | 429 |  |
| 50 | cheer s2 o1（讓她留下來看，不改 worker） | scene_gate | c2/gate | 1 | 是 | claude-haiku-5-5 | 1324 | end | 740 | 134 | 979 | 0 | 176 |  |
| 51 | cheer s2 o1（讓她留下來看，不改 worker） | narrate | c2/text | 1 | 是 | claude-haiku-5-5 | 9046 | end | 1012 | 1322 | 1564 | 0 | 472 |  |
| 52 | cheer s2 o1（讓她留下來看，不改 worker） | reward | c3/reward | 1 |  | claude-haiku-5-5 | 1582 | end | 3558 | 125 | 0 | 0 | 15 |  |
| 53 | cheer s2 o1（讓她留下來看，不改 worker） | sex_record | c3/sex | 1 | 是 | claude-haiku-5-5 | 1556 | end | 644 | 84 | 737 | 0 | 97 |  |
| 54 | cheer s2 o1（讓她留下來看，不改 worker） | sink | c3/sink | 1 | 是 | claude-haiku-5-5 | 3420 | end | 606 | 359 | 601 | 0 | 78 |  |
| 55 | cheer s2 o1（讓她留下來看，不改 worker） | tendency | c3/tend | 1 | 是 | claude-haiku-5-5 | 941 | end | 446 | 10 | 527 | 0 | 11 |  |
| 56 | cheer s2 o1（讓她留下來看，不改 worker） | relate | c3/relate | 1 |  | claude-haiku-5-5 | 634 | end | 489 | 28 | 634 | 0 | 40 |  |
| 57 | cheer s2 o1（讓她留下來看，不改 worker） | sex_record | c3/sex | 2 | 是 | claude-haiku-5-5 | 2910 | end | 681 | 374 | 737 | 0 | 83 |  |
| 58 | cheer s2 o1（讓她留下來看，不改 worker） | narrate | c3/text | 1 | 是 | claude-haiku-5-5 | 9725 | end | 1502 | 1444 | 1564 | 0 | 501 |  |
