# 0s 任務巡覽 片 3 帳本

自動產生（tests/real-ai；2026-12-09T20:53:13.009Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 61 | 39077 | 62033 | 33306 | 0 | 0 | 0 | 395.5 | 0.0353 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| org_pleasure | 1 | narrate | 2080 | 0 | 0.0005 |
| pth_netrunner | 6 | narrate | 13438 | 0 | 0.0038 |
| fx_kuga | 2 | narrate | 3873 | 0 | 0.0009 |
| fx_eliza | 4 | narrate | 7949 | 0 | 0.0019 |
| cp_jo | 1 | narrate | 2011 | 0 | 0.0005 |
| cp_nana | 1 | narrate | 1851 | 0 | 0.0004 |
| cp_ray | 1 | narrate | 2024 | 0 | 0.0005 |
| ntr_club | 4 | narrate | 9716 | 0 | 0.0025 |
| fc_starbelle | 3 | narrate | 6758 | 0 | 0.0018 |
| fc_kaleido | 4 | narrate | 8426 | 0 | 0.0021 |
| fc_rouge | 9 | narrate | 19320 | 0 | 0.0050 |
| fc_whisper | 5 | narrate | 11963 | 0 | 0.0034 |
| fc_strippers | 3 | narrate | 6738 | 0 | 0.0018 |
| fc_bare | 5 | narrate | 10456 | 0 | 0.0027 |
| bq_debbie | 3 | narrate | 6462 | 0 | 0.0017 |
| bq_dandelion | 2 | narrate | 4584 | 0 | 0.0012 |
| bq_suzuran | 2 | narrate | 5329 | 0 | 0.0015 |
| bq_rin | 5 | narrate | 11438 | 0 | 0.0031 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | org_pleasure | narrate | c1/text | 1 |  | claude-haiku-5-5 | 6261 | end | 644 | 890 | 546 | 0 | 286 |  |
| 2 | pth_netrunner | narrate | c2/text | 1 |  | claude-haiku-5-5 | 6730 | end | 568 | 1002 | 546 | 0 | 411 |  |
| 3 | pth_netrunner | narrate | / | 1 |  | claude-haiku-5-5 | 7004 | end | 446 | 1275 | 546 | 0 | 338 |  |
| 4 | pth_netrunner | narrate | c3/text | 1 |  | claude-haiku-5-5 | 6870 | end | 652 | 1042 | 546 | 0 | 323 |  |
| 5 | pth_netrunner | narrate | / | 1 |  | claude-haiku-5-5 | 7182 | end | 488 | 1362 | 546 | 0 | 359 |  |
| 6 | pth_netrunner | narrate | c4/text | 1 |  | claude-haiku-5-5 | 5618 | end | 626 | 826 | 546 | 0 | 206 |  |
| 7 | pth_netrunner | narrate | c5/text | 1 |  | claude-haiku-5-5 | 7127 | end | 610 | 1265 | 546 | 0 | 296 |  |
| 8 | fx_kuga | narrate | c7/text | 1 |  | claude-haiku-5-5 | 5318 | end | 642 | 764 | 546 | 0 | 284 |  |
| 9 | fx_kuga | narrate | c8/text | 1 |  | claude-haiku-5-5 | 5321 | end | 616 | 759 | 546 | 0 | 160 |  |
| 10 | fx_eliza | narrate | c10/text | 1 |  | claude-haiku-5-5 | 4352 | end | 521 | 612 | 546 | 0 | 251 |  |
| 11 | fx_eliza | narrate | c11/text | 1 |  | claude-haiku-5-5 | 5775 | end | 627 | 923 | 546 | 0 | 317 |  |
| 12 | fx_eliza | narrate | c12/text | 1 |  | claude-haiku-5-5 | 5436 | end | 631 | 773 | 546 | 0 | 316 |  |
| 13 | fx_eliza | narrate | c13/text | 1 |  | claude-haiku-5-5 | 6516 | end | 698 | 980 | 546 | 0 | 271 |  |
| 14 | cp_jo | narrate | c15/text | 1 |  | claude-haiku-5-5 | 5250 | end | 636 | 829 | 546 | 0 | 300 |  |
| 15 | cp_nana | narrate | c16/text | 1 |  | claude-haiku-5-5 | 4779 | end | 566 | 739 | 546 | 0 | 202 |  |
| 16 | cp_ray | narrate | c17/text | 1 |  | claude-haiku-5-5 | 5909 | end | 630 | 848 | 546 | 0 | 278 |  |
| 17 | ntr_club | narrate | c18/text | 1 |  | claude-haiku-5-5 | 6432 | end | 636 | 1109 | 546 | 0 | 250 |  |
| 18 | ntr_club | narrate | c19/text | 1 |  | claude-haiku-5-5 | 7861 | end | 859 | 1242 | 546 | 0 | 384 |  |
| 19 | ntr_club | narrate | c20/text | 1 |  | claude-haiku-5-5 | 8295 | end | 806 | 1160 | 546 | 0 | 459 |  |
| 20 | ntr_club | narrate | c21/text | 1 |  | claude-haiku-5-5 | 5493 | end | 796 | 924 | 546 | 0 | 273 |  |
| 21 | fc_starbelle | narrate | c1/text | 1 |  | claude-haiku-5-5 | 5475 | end | 638 | 897 | 546 | 0 | 278 |  |
| 22 | fc_starbelle | narrate | c2/text | 1 |  | claude-haiku-5-5 | 5829 | end | 692 | 851 | 546 | 0 | 270 |  |
| 23 | fc_starbelle | narrate | c3/text | 1 |  | claude-haiku-5-5 | 8173 | end | 698 | 1344 | 546 | 0 | 273 |  |
| 24 | fc_kaleido | narrate | c5/text | 1 |  | claude-haiku-5-5 | 5580 | end | 638 | 900 | 546 | 0 | 295 |  |
| 25 | fc_kaleido | narrate | / | 1 |  | claude-haiku-5-5 | 8262 | end | 444 | 1493 | 546 | 0 | 388 |  |
| 26 | fc_kaleido | narrate | c6/text | 1 |  | claude-haiku-5-5 | 4870 | end | 773 | 716 | 546 | 0 | 317 |  |
| 27 | fc_kaleido | narrate | c7/text | 1 |  | claude-haiku-5-5 | 4275 | end | 636 | 642 | 546 | 0 | 249 |  |
| 28 | fc_rouge | narrate | c1/text | 1 |  | claude-haiku-5-5 | 6322 | end | 624 | 940 | 546 | 0 | 306 |  |
| 29 | fc_rouge | narrate | c2/text | 1 |  | claude-haiku-5-5 | 8443 | end | 657 | 1402 | 546 | 0 | 273 |  |
| 30 | fc_rouge | narrate | c3/text | 1 |  | claude-haiku-5-5 | 6869 | end | 556 | 1021 | 546 | 0 | 374 |  |
| 31 | fc_rouge | narrate | / | 1 |  | claude-haiku-5-5 | 6681 | end | 494 | 1023 | 546 | 0 | 430 |  |
| 32 | fc_rouge | narrate | c4/text | 1 |  | claude-haiku-5-5 | 7454 | end | 736 | 1169 | 546 | 0 | 351 |  |
| 33 | fc_rouge | narrate | c5/text | 1 |  | claude-haiku-5-5 | 5055 | end | 754 | 774 | 546 | 0 | 239 |  |
| 34 | fc_rouge | narrate | c6/text | 1 |  | claude-haiku-5-5 | 5256 | end | 644 | 757 | 546 | 0 | 279 |  |
| 35 | fc_rouge | narrate | / | 1 |  | claude-haiku-5-5 | 4400 | end | 438 | 594 | 546 | 0 | 257 |  |
| 36 | fc_rouge | narrate | c7/text | 1 |  | claude-haiku-5-5 | 7249 | end | 738 | 1085 | 546 | 0 | 329 |  |
| 37 | fc_whisper | narrate | c8/text | 1 |  | claude-haiku-5-5 | 5556 | end | 650 | 827 | 546 | 0 | 264 |  |
| 38 | fc_whisper | narrate | c9/text | 1 |  | claude-haiku-5-5 | 9802 | end | 607 | 1674 | 546 | 0 | 417 |  |
| 39 | fc_whisper | narrate | c10/text | 1 |  | claude-haiku-5-5 | 5576 | end | 641 | 786 | 546 | 0 | 243 |  |
| 40 | fc_whisper | narrate | c11/text | 1 |  | claude-haiku-5-5 | 8459 | end | 621 | 1448 | 546 | 0 | 333 |  |
| 41 | fc_whisper | narrate | c12/text | 1 |  | claude-haiku-5-5 | 8985 | end | 689 | 1290 | 546 | 0 | 539 |  |
| 42 | fc_strippers | narrate | c13/text | 1 |  | claude-haiku-5-5 | 5895 | end | 568 | 869 | 546 | 0 | 290 |  |
| 43 | fc_strippers | narrate | c14/text | 1 |  | claude-haiku-5-5 | 6975 | end | 664 | 1034 | 546 | 0 | 339 |  |
| 44 | fc_strippers | narrate | c15/text | 1 |  | claude-haiku-5-5 | 7957 | end | 692 | 1273 | 546 | 0 | 288 |  |
| 45 | fc_bare | narrate | c16/text | 1 |  | claude-haiku-5-5 | 5983 | end | 613 | 923 | 546 | 0 | 375 |  |
| 46 | fc_bare | narrate | c17/text | 1 |  | claude-haiku-5-5 | 5609 | end | 613 | 893 | 546 | 0 | 226 |  |
| 47 | fc_bare | narrate | c18/text | 1 |  | claude-haiku-5-5 | 7351 | end | 613 | 1222 | 546 | 0 | 249 |  |
| 48 | fc_bare | narrate | c19/text | 1 |  | claude-haiku-5-5 | 4935 | end | 609 | 792 | 546 | 0 | 220 |  |
| 49 | fc_bare | narrate | c20/text | 1 |  | claude-haiku-5-5 | 5601 | end | 613 | 835 | 546 | 0 | 253 |  |
| 50 | bq_debbie | narrate | c1/text | 1 |  | claude-haiku-5-5 | 5585 | end | 644 | 762 | 546 | 0 | 254 |  |
| 51 | bq_debbie | narrate | / | 1 |  | claude-haiku-5-5 | 7018 | end | 442 | 1235 | 546 | 0 | 311 |  |
| 52 | bq_debbie | narrate | c2/text | 1 |  | claude-haiku-5-5 | 7170 | end | 613 | 1128 | 546 | 0 | 308 |  |
| 53 | bq_dandelion | narrate | c3/text | 1 |  | claude-haiku-5-5 | 4773 | end | 523 | 715 | 546 | 0 | 235 |  |
| 54 | bq_dandelion | narrate | c4/text | 1 |  | claude-haiku-5-5 | 9418 | end | 915 | 1339 | 546 | 0 | 333 |  |
| 55 | bq_suzuran | narrate | c5/text | 1 |  | claude-haiku-5-5 | 5282 | end | 642 | 766 | 546 | 0 | 240 |  |
| 56 | bq_suzuran | narrate | c6/text | 1 |  | claude-haiku-5-5 | 10434 | end | 947 | 1882 | 546 | 0 | 416 |  |
| 57 | bq_rin | narrate | c7/text | 1 |  | claude-haiku-5-5 | 5231 | end | 646 | 800 | 546 | 0 | 238 |  |
| 58 | bq_rin | narrate | c8/text | 1 |  | claude-haiku-5-5 | 8712 | end | 707 | 1518 | 546 | 0 | 353 |  |
| 59 | bq_rin | narrate | c9/text | 1 |  | claude-haiku-5-5 | 5177 | end | 703 | 751 | 546 | 0 | 247 |  |
| 60 | bq_rin | narrate | c10/text | 1 |  | claude-haiku-5-5 | 8840 | end | 623 | 1514 | 546 | 0 | 332 |  |
| 61 | bq_rin | narrate | c11/text | 1 |  | claude-haiku-5-5 | 5494 | end | 621 | 825 | 546 | 0 | 239 |  |
