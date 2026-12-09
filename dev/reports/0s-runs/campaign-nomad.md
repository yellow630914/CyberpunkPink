# 0s 長局 nomad 帳本

自動產生（tests/real-ai；2026-12-09T22:34:28.345Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 197 | 206655 | 136283 | 102373 | 0 | 0 | 0 | 966.3 | 0.0898 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| #2 | 1 | narrate | 1963 | 0 | 0.0004 |
| #4 | 6 | judge、reward、narrate、flavor_roster | 14074 | 0 | 0.0029 |
| #5 | 2 | narrate | 4318 | 0 | 0.0011 |
| #6 | 3 | narrate | 7062 | 0 | 0.0019 |
| #7 | 9 | narrate | 22469 | 0 | 0.0049 |
| #8 | 4 | narrate | 11890 | 0 | 0.0033 |
| #9 | 6 | narrate | 13786 | 0 | 0.0032 |
| #10 | 4 | judge、reward、narrate | 7897 | 0 | 0.0014 |
| #11 | 3 | judge、reward、narrate | 6823 | 0 | 0.0013 |
| #12 | 3 | judge、reward、narrate | 6925 | 0 | 0.0014 |
| #13 | 4 | judge、reward、narrate、flavor_roster | 9852 | 0 | 0.0021 |
| #14 | 3 | judge、reward、narrate | 6155 | 0 | 0.0011 |
| #15 | 5 | judge、reward、narrate、flavor_roster | 12168 | 0 | 0.0024 |
| #16 | 4 | judge、reward、narrate | 8098 | 0 | 0.0014 |
| #17 | 4 | judge、reward、narrate、flavor_roster | 11172 | 0 | 0.0026 |
| #18 | 5 | judge、reward、narrate、flavor_roster | 10782 | 0 | 0.0020 |
| #19 | 4 | judge、reward、narrate、flavor_roster | 10510 | 0 | 0.0024 |
| #20 | 3 | judge、reward、narrate | 6587 | 0 | 0.0012 |
| #21 | 4 | judge、reward、narrate | 8199 | 0 | 0.0015 |
| #22 | 5 | judge、reward、narrate、flavor_roster | 11631 | 0 | 0.0025 |
| #23 | 4 | judge、reward、narrate | 8332 | 0 | 0.0015 |
| #24 | 5 | judge、reward、narrate、flavor_roster | 11842 | 0 | 0.0026 |
| #25 | 3 | judge、reward、narrate | 6987 | 0 | 0.0014 |
| #26 | 3 | judge、reward、narrate | 6497 | 0 | 0.0012 |
| #27 | 4 | judge、reward、narrate、flavor_roster | 10265 | 0 | 0.0023 |
| #28 | 4 | judge、reward、narrate | 7718 | 0 | 0.0012 |
| #29 | 5 | judge、reward、narrate、flavor_roster | 10036 | 0 | 0.0017 |
| #30 | 4 | judge、reward、narrate | 7615 | 0 | 0.0012 |
| #31 | 4 | judge、reward、narrate | 8428 | 0 | 0.0016 |
| #32 | 5 | judge、reward、narrate、flavor_roster | 11585 | 0 | 0.0021 |
| #33 | 4 | judge、reward、narrate | 8475 | 0 | 0.0017 |
| #34 | 4 | judge、reward、narrate | 8360 | 0 | 0.0015 |
| #35 | 6 | judge、reward、narrate、flavor_roster | 12576 | 0 | 0.0022 |
| #36 | 4 | judge、reward、narrate | 8074 | 0 | 0.0014 |
| #37 | 5 | judge、reward、narrate、flavor_roster | 10859 | 0 | 0.0021 |
| #38 | 4 | judge、reward、narrate | 7201 | 0 | 0.0011 |
| #39 | 4 | judge、reward、narrate | 8957 | 0 | 0.0018 |
| #40 | 5 | judge、reward、narrate、flavor_roster | 11654 | 0 | 0.0024 |
| #41 | 4 | judge、reward、narrate、flavor_roster | 9714 | 0 | 0.0020 |
| #42 | 4 | judge、reward、narrate | 8767 | 0 | 0.0018 |
| #43 | 4 | judge、reward、narrate、flavor_roster | 10475 | 0 | 0.0024 |
| #44 | 4 | judge、reward、narrate | 7822 | 0 | 0.0014 |
| #45 | 4 | judge、reward、narrate、flavor_roster | 9995 | 0 | 0.0021 |
| #46 | 4 | judge、reward、narrate | 7744 | 0 | 0.0013 |
| #47 | 5 | judge、reward、narrate、flavor_roster | 12028 | 0 | 0.0026 |
| #48 | 3 | judge、reward、narrate | 6729 | 0 | 0.0013 |
| #49 | 3 | judge、reward、narrate | 7223 | 0 | 0.0016 |
| #50 | 3 | judge、reward、narrate | 6992 | 0 | 0.0014 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | #2 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 5759 | end | 583 | 735 | 645 | 0 | 211 |  |
| 2 | #4 | judge | c3/judge | 1 |  | claude-haiku-5-5 | 3703 | end | 452 | 538 | 669 | 0 | 215 |  |
| 3 | #4 | judge | c3/judge | 2 |  | claude-haiku-5-5 | 3211 | end | 507 | 358 | 669 | 0 | 195 |  |
| 4 | #4 | reward | c3/reward | 1 |  | claude-haiku-5-5 | 6444 | end | 2254 | 881 | 0 | 0 | 240 |  |
| 5 | #4 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 9856 | end | 856 | 1797 | 645 | 0 | 462 |  |
| 6 | #4 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3431 | end | 1132 | 387 | 682 | 0 | 357 |  |
| 7 | #4 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 3445 | end | 1161 | 404 | 682 | 0 | 382 |  |
| 8 | #5 | narrate | / | 1 |  | claude-haiku-5-5 | 6182 | end | 498 | 1056 | 645 | 0 | 313 |  |
| 9 | #5 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 6423 | end | 640 | 834 | 645 | 0 | 266 |  |
| 10 | #6 | narrate | / | 1 |  | claude-haiku-5-5 | 6838 | end | 442 | 1178 | 645 | 0 | 296 |  |
| 11 | #6 | narrate | c6/text | 1 |  | claude-haiku-5-5 | 9036 | end | 699 | 1582 | 645 | 0 | 378 |  |
| 12 | #6 | narrate | c7/text | 1 |  | claude-haiku-5-5 | 4281 | end | 555 | 671 | 645 | 0 | 166 |  |
| 13 | #7 | narrate | c8/text | 1 |  | claude-haiku-5-5 | 5004 | end | 525 | 659 | 645 | 0 | 195 |  |
| 14 | #7 | narrate | / | 1 |  | claude-haiku-5-5 | 4632 | end | 380 | 654 | 645 | 0 | 276 |  |
| 15 | #7 | narrate | c9/text | 1 |  | claude-haiku-5-5 | 7029 | end | 586 | 888 | 645 | 0 | 386 |  |
| 16 | #7 | narrate | c10/text | 1 |  | claude-haiku-5-5 | 4315 | end | 574 | 604 | 645 | 0 | 160 |  |
| 17 | #7 | narrate | / | 1 |  | claude-haiku-5-5 | 9938 | end | 1024 | 1328 | 645 | 0 | 184 |  |
| 18 | #7 | narrate | / | 1 |  | claude-haiku-5-5 | 3439 | end | 616 | 216 | 645 | 0 | 169 |  |
| 19 | #7 | narrate | / | 1 |  | claude-haiku-5-5 | 6330 | end | 758 | 837 | 645 | 0 | 148 |  |
| 20 | #7 | narrate | / | 1 |  | claude-haiku-5-5 | 8790 | end | 696 | 1590 | 645 | 0 | 172 |  |
| 21 | #7 | narrate | c11/text | 1 |  | claude-haiku-5-5 | 8995 | end | 3492 | 1237 | 645 | 0 | 582 |  |
| 22 | #8 | narrate | c12/text | 1 |  | claude-haiku-5-5 | 4584 | end | 465 | 649 | 645 | 0 | 216 |  |
| 23 | #8 | narrate | c13/text | 1 |  | claude-haiku-5-5 | 8349 | end | 514 | 1162 | 645 | 0 | 471 |  |
| 24 | #8 | narrate | / | 1 |  | claude-haiku-5-5 | 9217 | end | 732 | 1376 | 645 | 0 | 162 |  |
| 25 | #8 | narrate | c14/text | 1 |  | claude-haiku-5-5 | 15359 | end | 1723 | 2689 | 645 | 0 | 630 |  |
| 26 | #9 | narrate | c15/text | 1 |  | claude-haiku-5-5 | 4641 | end | 465 | 622 | 645 | 0 | 217 |  |
| 27 | #9 | narrate | c16/text | 1 |  | claude-haiku-5-5 | 6057 | end | 514 | 897 | 645 | 0 | 238 |  |
| 28 | #9 | narrate | / | 1 |  | claude-haiku-5-5 | 6495 | end | 718 | 1040 | 645 | 0 | 152 |  |
| 29 | #9 | narrate | / | 1 |  | claude-haiku-5-5 | 6896 | end | 590 | 1086 | 645 | 0 | 175 |  |
| 30 | #9 | narrate | c17/text | 1 |  | claude-haiku-5-5 | 9163 | end | 1761 | 1291 | 645 | 0 | 487 |  |
| 31 | #9 | narrate | c18/text | 1 |  | claude-haiku-5-5 | 3742 | end | 457 | 475 | 645 | 0 | 118 |  |
| 32 | #10 | judge | c19/judge | 1 |  | claude-haiku-5-5 | 2090 | end | 446 | 175 | 669 | 0 | 207 |  |
| 33 | #10 | judge | c19/judge | 2 |  | claude-haiku-5-5 | 3503 | end | 522 | 365 | 669 | 0 | 171 |  |
| 34 | #10 | reward | c19/reward | 1 |  | claude-haiku-5-5 | 2843 | end | 2294 | 219 | 0 | 0 | 15 |  |
| 35 | #10 | narrate | c19/text | 1 |  | claude-haiku-5-5 | 8070 | end | 787 | 1106 | 645 | 0 | 470 |  |
| 36 | #11 | judge | c20/judge | 1 |  | claude-haiku-5-5 | 2592 | end | 442 | 236 | 669 | 0 | 266 |  |
| 37 | #11 | reward | c20/reward | 1 |  | claude-haiku-5-5 | 2953 | end | 2322 | 296 | 0 | 0 | 15 |  |
| 38 | #11 | narrate | c20/text | 1 |  | claude-haiku-5-5 | 9293 | end | 815 | 1398 | 645 | 0 | 328 |  |
| 39 | #12 | judge | c21/judge | 1 |  | claude-haiku-5-5 | 3323 | end | 444 | 343 | 669 | 0 | 161 |  |
| 40 | #12 | reward | c21/reward | 1 |  | claude-haiku-5-5 | 3358 | end | 2284 | 424 | 0 | 0 | 119 |  |
| 41 | #12 | narrate | c21/text | 1 |  | claude-haiku-5-5 | 7930 | end | 744 | 1372 | 645 | 0 | 361 |  |
| 42 | #13 | judge | c22/judge | 1 |  | claude-haiku-5-5 | 4276 | end | 448 | 475 | 669 | 0 | 211 |  |
| 43 | #13 | reward | c22/reward | 1 |  | claude-haiku-5-5 | 3696 | end | 2334 | 373 | 0 | 0 | 241 |  |
| 44 | #13 | narrate | c22/text | 1 |  | claude-haiku-5-5 | 6831 | end | 836 | 1013 | 645 | 0 | 291 |  |
| 45 | #13 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7987 | end | 1102 | 1275 | 682 | 0 | 367 |  |
| 46 | #14 | judge | c23/judge | 1 |  | claude-haiku-5-5 | 2034 | end | 444 | 160 | 669 | 0 | 208 |  |
| 47 | #14 | reward | c23/reward | 1 |  | claude-haiku-5-5 | 3241 | end | 2250 | 390 | 0 | 0 | 105 |  |
| 48 | #14 | narrate | c23/text | 1 |  | claude-haiku-5-5 | 6325 | end | 728 | 869 | 645 | 0 | 381 |  |
| 49 | #15 | judge | c24/judge | 1 |  | claude-haiku-5-5 | 5330 | end | 464 | 692 | 669 | 0 | 244 |  |
| 50 | #15 | reward | c24/reward | 1 |  | claude-haiku-5-5 | 4138 | end | 2354 | 519 | 0 | 0 | 224 |  |
| 51 | #15 | narrate | c24/text | 1 |  | claude-haiku-5-5 | 8414 | end | 928 | 1297 | 645 | 0 | 636 |  |
| 52 | #15 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3421 | end | 1126 | 466 | 682 | 0 | 414 |  |
| 53 | #15 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 4143 | end | 1155 | 489 | 682 | 0 | 426 |  |
| 54 | #16 | judge | c25/judge | 1 |  | claude-haiku-5-5 | 2265 | end | 460 | 198 | 669 | 0 | 228 |  |
| 55 | #16 | judge | c25/judge | 2 |  | claude-haiku-5-5 | 2464 | end | 515 | 204 | 669 | 0 | 234 |  |
| 56 | #16 | reward | c25/reward | 1 |  | claude-haiku-5-5 | 2797 | end | 2344 | 298 | 0 | 0 | 15 |  |
| 57 | #16 | narrate | c25/text | 1 |  | claude-haiku-5-5 | 8641 | end | 841 | 1255 | 645 | 0 | 548 |  |
| 58 | #17 | judge | c26/judge | 1 |  | claude-haiku-5-5 | 4101 | end | 449 | 517 | 669 | 0 | 265 |  |
| 59 | #17 | reward | c26/reward | 1 |  | claude-haiku-5-5 | 3497 | end | 2388 | 453 | 0 | 0 | 213 |  |
| 60 | #17 | narrate | c26/text | 1 |  | claude-haiku-5-5 | 10651 | end | 882 | 1804 | 645 | 0 | 510 |  |
| 61 | #17 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8099 | end | 1194 | 1489 | 682 | 0 | 351 |  |
| 62 | #18 | judge | c27/judge | 1 |  | claude-haiku-5-5 | 3563 | end | 457 | 449 | 669 | 0 | 190 |  |
| 63 | #18 | judge | c27/judge | 2 |  | claude-haiku-5-5 | 3164 | end | 512 | 159 | 669 | 0 | 200 |  |
| 64 | #18 | reward | c27/reward | 1 |  | claude-haiku-5-5 | 2857 | end | 2252 | 296 | 0 | 0 | 15 |  |
| 65 | #18 | narrate | c27/text | 1 |  | claude-haiku-5-5 | 6794 | end | 726 | 1048 | 645 | 0 | 313 |  |
| 66 | #18 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 5782 | end | 1154 | 1064 | 682 | 0 | 327 |  |
| 67 | #19 | judge | c28/judge | 1 |  | claude-haiku-5-5 | 1954 | end | 447 | 229 | 669 | 0 | 265 |  |
| 68 | #19 | reward | c28/reward | 1 |  | claude-haiku-5-5 | 3104 | end | 2374 | 478 | 0 | 0 | 254 |  |
| 69 | #19 | narrate | c28/text | 1 |  | claude-haiku-5-5 | 9826 | end | 870 | 1589 | 645 | 0 | 455 |  |
| 70 | #19 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7725 | end | 1111 | 1416 | 682 | 0 | 346 |  |
| 71 | #20 | judge | c29/judge | 1 |  | claude-haiku-5-5 | 3232 | end | 456 | 314 | 669 | 0 | 171 |  |
| 72 | #20 | reward | c29/reward | 1 |  | claude-haiku-5-5 | 2830 | end | 2310 | 350 | 0 | 0 | 143 |  |
| 73 | #20 | narrate | c29/text | 1 |  | claude-haiku-5-5 | 6760 | end | 807 | 1036 | 645 | 0 | 353 |  |
| 74 | #21 | judge | c30/judge | 1 |  | claude-haiku-5-5 | 3904 | end | 448 | 467 | 669 | 0 | 238 |  |
| 75 | #21 | judge | c30/judge | 2 |  | claude-haiku-5-5 | 4503 | end | 483 | 591 | 669 | 0 | 199 |  |
| 76 | #21 | reward | c30/reward | 1 |  | claude-haiku-5-5 | 2758 | end | 2318 | 251 | 0 | 0 | 107 |  |
| 77 | #21 | narrate | c30/text | 1 |  | claude-haiku-5-5 | 5644 | end | 800 | 858 | 645 | 0 | 297 |  |
| 78 | #22 | judge | c31/judge | 1 |  | claude-haiku-5-5 | 4464 | end | 438 | 564 | 669 | 0 | 169 |  |
| 79 | #22 | judge | c31/judge | 2 |  | claude-haiku-5-5 | 1940 | end | 493 | 170 | 669 | 0 | 219 |  |
| 80 | #22 | reward | c31/reward | 1 |  | claude-haiku-5-5 | 3763 | end | 2256 | 509 | 0 | 0 | 127 |  |
| 81 | #22 | narrate | c31/text | 1 |  | claude-haiku-5-5 | 9460 | end | 746 | 1645 | 645 | 0 | 362 |  |
| 82 | #22 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 9391 | end | 1131 | 1014 | 682 | 0 | 324 |  |
| 83 | #23 | judge | c32/judge | 1 |  | claude-haiku-5-5 | 3158 | end | 463 | 422 | 669 | 0 | 153 |  |
| 84 | #23 | judge | c32/judge | 2 |  | claude-haiku-5-5 | 3618 | end | 518 | 458 | 669 | 0 | 195 |  |
| 85 | #23 | reward | c32/reward | 1 |  | claude-haiku-5-5 | 2966 | end | 2330 | 382 | 0 | 0 | 139 |  |
| 86 | #23 | narrate | c32/text | 1 |  | claude-haiku-5-5 | 6633 | end | 827 | 949 | 645 | 0 | 392 |  |
| 87 | #24 | judge | c33/judge | 1 |  | claude-haiku-5-5 | 4331 | end | 436 | 473 | 669 | 0 | 151 |  |
| 88 | #24 | judge | c33/judge | 2 |  | claude-haiku-5-5 | 2850 | end | 491 | 425 | 669 | 0 | 189 |  |
| 89 | #24 | reward | c33/reward | 1 |  | claude-haiku-5-5 | 2544 | end | 2222 | 382 | 0 | 0 | 197 |  |
| 90 | #24 | narrate | c33/text | 1 |  | claude-haiku-5-5 | 5990 | end | 734 | 906 | 645 | 0 | 343 |  |
| 91 | #24 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 9225 | end | 1263 | 1845 | 682 | 0 | 398 |  |
| 92 | #25 | judge | c34/judge | 1 |  | claude-haiku-5-5 | 1837 | end | 450 | 197 | 669 | 0 | 242 |  |
| 93 | #25 | reward | c34/reward | 1 |  | claude-haiku-5-5 | 3026 | end | 2326 | 387 | 0 | 0 | 114 |  |
| 94 | #25 | narrate | c34/text | 1 |  | claude-haiku-5-5 | 8801 | end | 808 | 1505 | 645 | 0 | 366 |  |
| 95 | #26 | judge | c35/judge | 1 |  | claude-haiku-5-5 | 2199 | end | 442 | 151 | 669 | 0 | 208 |  |
| 96 | #26 | reward | c35/reward | 1 |  | claude-haiku-5-5 | 3548 | end | 2266 | 570 | 0 | 0 | 151 |  |
| 97 | #26 | narrate | c35/text | 1 |  | claude-haiku-5-5 | 6969 | end | 763 | 991 | 645 | 0 | 477 |  |
| 98 | #27 | judge | c36/judge | 1 |  | claude-haiku-5-5 | 2304 | end | 452 | 195 | 669 | 0 | 231 |  |
| 99 | #27 | reward | c36/reward | 1 |  | claude-haiku-5-5 | 3047 | end | 2310 | 412 | 0 | 0 | 222 |  |
| 100 | #27 | narrate | c36/text | 1 |  | claude-haiku-5-5 | 9769 | end | 820 | 1733 | 645 | 0 | 438 |  |
| 101 | #27 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7549 | end | 1154 | 1193 | 682 | 0 | 367 |  |
| 102 | #28 | judge | c37/judge | 1 |  | claude-haiku-5-5 | 2030 | end | 449 | 180 | 669 | 0 | 224 |  |
| 103 | #28 | judge | c37/judge | 2 |  | claude-haiku-5-5 | 2272 | end | 525 | 164 | 669 | 0 | 210 |  |
| 104 | #28 | reward | c37/reward | 1 |  | claude-haiku-5-5 | 3025 | end | 2278 | 496 | 0 | 0 | 367 |  |
| 105 | #28 | narrate | c37/text | 1 |  | claude-haiku-5-5 | 5004 | end | 868 | 775 | 645 | 0 | 328 |  |
| 106 | #29 | judge | c38/judge | 1 |  | claude-haiku-5-5 | 2869 | end | 450 | 371 | 669 | 0 | 209 |  |
| 107 | #29 | judge | c38/judge | 2 |  | claude-haiku-5-5 | 1328 | end | 505 | 138 | 669 | 0 | 184 |  |
| 108 | #29 | reward | c38/reward | 1 |  | claude-haiku-5-5 | 3441 | end | 2226 | 584 | 0 | 0 | 155 |  |
| 109 | #29 | narrate | c38/text | 1 |  | claude-haiku-5-5 | 5616 | end | 702 | 844 | 645 | 0 | 301 |  |
| 110 | #29 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3016 | end | 1141 | 410 | 682 | 0 | 369 |  |
| 111 | #30 | judge | c39/judge | 1 |  | claude-haiku-5-5 | 2569 | end | 449 | 235 | 669 | 0 | 277 |  |
| 112 | #30 | judge | c39/judge | 2 |  | claude-haiku-5-5 | 2162 | end | 504 | 166 | 669 | 0 | 210 |  |
| 113 | #30 | reward | c39/reward | 1 |  | claude-haiku-5-5 | 3148 | end | 2282 | 435 | 0 | 0 | 238 |  |
| 114 | #30 | narrate | c39/text | 1 |  | claude-haiku-5-5 | 5410 | end | 760 | 801 | 645 | 0 | 222 |  |
| 115 | #31 | judge | c40/judge | 1 |  | claude-haiku-5-5 | 5016 | end | 444 | 756 | 669 | 0 | 234 |  |
| 116 | #31 | judge | c40/judge | 2 |  | claude-haiku-5-5 | 4576 | end | 520 | 642 | 669 | 0 | 195 |  |
| 117 | #31 | reward | c40/reward | 1 |  | claude-haiku-5-5 | 3258 | end | 2314 | 522 | 0 | 0 | 220 |  |
| 118 | #31 | narrate | c40/text | 1 |  | claude-haiku-5-5 | 3262 | end | 862 | 385 | 645 | 0 | 317 |  |
| 119 | #32 | judge | c41/judge | 1 |  | claude-haiku-5-5 | 3736 | end | 461 | 484 | 669 | 0 | 227 |  |
| 120 | #32 | reward | c41/reward | 1 |  | claude-haiku-5-5 | 3250 | end | 2312 | 405 | 0 | 0 | 156 |  |
| 121 | #32 | narrate | c41/text | 1 |  | claude-haiku-5-5 | 6582 | end | 786 | 1034 | 645 | 0 | 423 |  |
| 122 | #32 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3799 | end | 1233 | 422 | 682 | 0 | 381 |  |
| 123 | #32 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 3738 | end | 1262 | 508 | 682 | 0 | 449 |  |
| 124 | #33 | judge | c42/judge | 1 |  | claude-haiku-5-5 | 2850 | end | 455 | 382 | 669 | 0 | 153 |  |
| 125 | #33 | judge | c42/judge | 2 |  | claude-haiku-5-5 | 3390 | end | 510 | 361 | 669 | 0 | 184 |  |
| 126 | #33 | reward | c42/reward | 1 |  | claude-haiku-5-5 | 2943 | end | 2240 | 221 | 0 | 0 | 15 |  |
| 127 | #33 | narrate | c42/text | 1 |  | claude-haiku-5-5 | 9156 | end | 737 | 1586 | 645 | 0 | 420 |  |
| 128 | #34 | judge | c43/judge | 1 |  | claude-haiku-5-5 | 2949 | end | 455 | 331 | 669 | 0 | 163 |  |
| 129 | #34 | judge | c43/judge | 2 |  | claude-haiku-5-5 | 1774 | end | 510 | 158 | 669 | 0 | 177 |  |
| 130 | #34 | reward | c43/reward | 1 |  | claude-haiku-5-5 | 3224 | end | 2328 | 477 | 0 | 0 | 199 |  |
| 131 | #34 | narrate | c43/text | 1 |  | claude-haiku-5-5 | 8706 | end | 864 | 1254 | 645 | 0 | 549 |  |
| 132 | #35 | judge | c44/judge | 1 |  | claude-haiku-5-5 | 4552 | end | 438 | 500 | 669 | 0 | 209 |  |
| 133 | #35 | judge | c44/judge | 2 |  | claude-haiku-5-5 | 3691 | end | 493 | 344 | 669 | 0 | 168 |  |
| 134 | #35 | reward | c44/reward | 1 |  | claude-haiku-5-5 | 2942 | end | 2238 | 303 | 0 | 0 | 104 |  |
| 135 | #35 | narrate | c44/text | 1 |  | claude-haiku-5-5 | 7971 | end | 720 | 1020 | 645 | 0 | 378 |  |
| 136 | #35 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 4518 | end | 1099 | 473 | 682 | 0 | 413 |  |
| 137 | #35 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 3660 | end | 1128 | 473 | 682 | 0 | 421 |  |
| 138 | #36 | judge | c45/judge | 1 |  | claude-haiku-5-5 | 1666 | end | 463 | 138 | 669 | 0 | 188 |  |
| 139 | #36 | judge | c45/judge | 2 |  | claude-haiku-5-5 | 1869 | end | 518 | 200 | 669 | 0 | 244 |  |
| 140 | #36 | reward | c45/reward | 1 |  | claude-haiku-5-5 | 3435 | end | 2358 | 522 | 0 | 0 | 335 |  |
| 141 | #36 | narrate | c45/text | 1 |  | claude-haiku-5-5 | 7324 | end | 828 | 1064 | 645 | 0 | 538 |  |
| 142 | #37 | judge | c46/judge | 1 |  | claude-haiku-5-5 | 3969 | end | 448 | 448 | 669 | 0 | 224 |  |
| 143 | #37 | judge | c46/judge | 2 |  | claude-haiku-5-5 | 2158 | end | 503 | 175 | 669 | 0 | 217 |  |
| 144 | #37 | reward | c46/reward | 1 |  | claude-haiku-5-5 | 2611 | end | 2282 | 228 | 0 | 0 | 109 |  |
| 145 | #37 | narrate | c46/text | 1 |  | claude-haiku-5-5 | 6842 | end | 790 | 983 | 645 | 0 | 381 |  |
| 146 | #37 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7564 | end | 1158 | 1179 | 682 | 0 | 335 |  |
| 147 | #38 | judge | c47/judge | 1 |  | claude-haiku-5-5 | 2356 | end | 441 | 191 | 669 | 0 | 228 |  |
| 148 | #38 | judge | c47/judge | 2 |  | claude-haiku-5-5 | 2137 | end | 496 | 138 | 669 | 0 | 175 |  |
| 149 | #38 | reward | c47/reward | 1 |  | claude-haiku-5-5 | 3758 | end | 2260 | 573 | 0 | 0 | 362 |  |
| 150 | #38 | narrate | c47/text | 1 |  | claude-haiku-5-5 | 3338 | end | 730 | 389 | 645 | 0 | 325 |  |
| 151 | #39 | judge | c48/judge | 1 |  | claude-haiku-5-5 | 5162 | end | 446 | 713 | 669 | 0 | 215 |  |
| 152 | #39 | judge | c48/judge | 2 |  | claude-haiku-5-5 | 5253 | end | 501 | 719 | 669 | 0 | 204 |  |
| 153 | #39 | reward | c48/reward | 1 |  | claude-haiku-5-5 | 3030 | end | 2388 | 403 | 0 | 0 | 207 |  |
| 154 | #39 | narrate | c48/text | 1 |  | claude-haiku-5-5 | 7027 | end | 870 | 934 | 645 | 0 | 432 |  |
| 155 | #40 | judge | c49/judge | 1 |  | claude-haiku-5-5 | 4217 | end | 437 | 517 | 669 | 0 | 198 |  |
| 156 | #40 | judge | c49/judge | 2 |  | claude-haiku-5-5 | 4068 | end | 492 | 470 | 669 | 0 | 218 |  |
| 157 | #40 | reward | c49/reward | 1 |  | claude-haiku-5-5 | 3281 | end | 2274 | 556 | 0 | 0 | 344 |  |
| 158 | #40 | narrate | c49/text | 1 |  | claude-haiku-5-5 | 7967 | end | 852 | 1194 | 645 | 0 | 381 |  |
| 159 | #40 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 5709 | end | 1179 | 1018 | 682 | 0 | 330 |  |
| 160 | #41 | judge | c50/judge | 1 |  | claude-haiku-5-5 | 4228 | end | 450 | 439 | 669 | 0 | 197 |  |
| 161 | #41 | reward | c50/reward | 1 |  | claude-haiku-5-5 | 3666 | end | 2240 | 533 | 0 | 0 | 236 |  |
| 162 | #41 | narrate | c50/text | 1 |  | claude-haiku-5-5 | 6348 | end | 808 | 928 | 645 | 0 | 387 |  |
| 163 | #41 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7241 | end | 1115 | 1205 | 682 | 0 | 327 |  |
| 164 | #42 | judge | c51/judge | 1 |  | claude-haiku-5-5 | 4073 | end | 450 | 496 | 669 | 0 | 161 |  |
| 165 | #42 | judge | c51/judge | 2 |  | claude-haiku-5-5 | 2088 | end | 505 | 197 | 669 | 0 | 228 |  |
| 166 | #42 | reward | c51/reward | 1 |  | claude-haiku-5-5 | 3987 | end | 2302 | 364 | 0 | 0 | 204 |  |
| 167 | #42 | narrate | c51/text | 1 |  | claude-haiku-5-5 | 9712 | end | 768 | 1702 | 645 | 0 | 495 |  |
| 168 | #43 | judge | c52/judge | 1 |  | claude-haiku-5-5 | 4011 | end | 452 | 414 | 669 | 0 | 221 |  |
| 169 | #43 | reward | c52/reward | 1 |  | claude-haiku-5-5 | 3380 | end | 2278 | 494 | 0 | 0 | 225 |  |
| 170 | #43 | narrate | c52/text | 1 |  | claude-haiku-5-5 | 9928 | end | 844 | 1756 | 645 | 0 | 485 |  |
| 171 | #43 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6594 | end | 1141 | 1100 | 682 | 0 | 352 |  |
| 172 | #44 | judge | c53/judge | 1 |  | claude-haiku-5-5 | 3897 | end | 445 | 459 | 669 | 0 | 201 |  |
| 173 | #44 | judge | c53/judge | 2 |  | claude-haiku-5-5 | 3383 | end | 500 | 374 | 669 | 0 | 161 |  |
| 174 | #44 | reward | c53/reward | 1 |  | claude-haiku-5-5 | 2500 | end | 2254 | 243 | 0 | 0 | 15 |  |
| 175 | #44 | narrate | c53/text | 1 |  | claude-haiku-5-5 | 6046 | end | 747 | 817 | 645 | 0 | 377 |  |
| 176 | #45 | judge | c54/judge | 1 |  | claude-haiku-5-5 | 1800 | end | 465 | 187 | 669 | 0 | 229 |  |
| 177 | #45 | reward | c54/reward | 1 |  | claude-haiku-5-5 | 2757 | end | 2308 | 401 | 0 | 0 | 233 |  |
| 178 | #45 | narrate | c54/text | 1 |  | claude-haiku-5-5 | 8638 | end | 818 | 1289 | 645 | 0 | 606 |  |
| 179 | #45 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6774 | end | 1139 | 1392 | 682 | 0 | 364 |  |
| 180 | #46 | judge | c55/judge | 1 |  | claude-haiku-5-5 | 3589 | end | 455 | 392 | 669 | 0 | 176 |  |
| 181 | #46 | judge | c55/judge | 2 |  | claude-haiku-5-5 | 2126 | end | 510 | 169 | 669 | 0 | 194 |  |
| 182 | #46 | reward | c55/reward | 1 |  | claude-haiku-5-5 | 3457 | end | 2278 | 285 | 0 | 0 | 15 |  |
| 183 | #46 | narrate | c55/text | 1 |  | claude-haiku-5-5 | 6027 | end | 771 | 901 | 645 | 0 | 363 |  |
| 184 | #47 | judge | c56/judge | 1 |  | claude-haiku-5-5 | 3308 | end | 457 | 391 | 669 | 0 | 171 |  |
| 185 | #47 | judge | c56/judge | 2 |  | claude-haiku-5-5 | 2294 | end | 512 | 174 | 669 | 0 | 211 |  |
| 186 | #47 | reward | c56/reward | 1 |  | claude-haiku-5-5 | 3405 | end | 2290 | 549 | 0 | 0 | 140 |  |
| 187 | #47 | narrate | c56/text | 1 |  | claude-haiku-5-5 | 10656 | end | 832 | 1766 | 645 | 0 | 518 |  |
| 188 | #47 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7242 | end | 1149 | 1243 | 682 | 0 | 323 |  |
| 189 | #48 | judge | c57/judge | 1 |  | claude-haiku-5-5 | 3083 | end | 460 | 364 | 669 | 0 | 172 |  |
| 190 | #48 | reward | c57/reward | 1 |  | claude-haiku-5-5 | 2912 | end | 2320 | 248 | 0 | 0 | 106 |  |
| 191 | #48 | narrate | c57/text | 1 |  | claude-haiku-5-5 | 8297 | end | 780 | 1243 | 645 | 0 | 608 |  |
| 192 | #49 | judge | c58/judge | 1 |  | claude-haiku-5-5 | 1907 | end | 454 | 140 | 669 | 0 | 190 |  |
| 193 | #49 | reward | c58/reward | 1 |  | claude-haiku-5-5 | 4082 | end | 2256 | 581 | 0 | 0 | 209 |  |
| 194 | #49 | narrate | c58/text | 1 |  | claude-haiku-5-5 | 10271 | end | 722 | 1756 | 645 | 0 | 495 |  |
| 195 | #50 | judge | c59/judge | 1 |  | claude-haiku-5-5 | 3633 | end | 466 | 471 | 669 | 0 | 202 |  |
| 196 | #50 | reward | c59/reward | 1 |  | claude-haiku-5-5 | 3538 | end | 2390 | 548 | 0 | 0 | 139 |  |
| 197 | #50 | narrate | c59/text | 1 |  | claude-haiku-5-5 | 5617 | end | 887 | 916 | 645 | 0 | 348 |  |
