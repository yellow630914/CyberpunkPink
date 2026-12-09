# 0s 長局 nomad 帳本

自動產生（tests/real-ai；2026-12-09T22:46:16.181Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 376 | 407560 | 241163 | 187643 | 0 | 0 | 0 | 1730.3 | 0.1632 |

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
| #51 | 4 | judge、reward、narrate | 8127 | 0 | 0.0014 |
| #52 | 4 | judge、reward、narrate | 7359 | 0 | 0.0011 |
| #53 | 3 | judge、reward、narrate | 6369 | 0 | 0.0012 |
| #54 | 3 | judge、reward、narrate | 6456 | 0 | 0.0012 |
| #55 | 4 | judge、reward、narrate | 7642 | 0 | 0.0013 |
| #56 | 4 | judge、reward、narrate | 8622 | 0 | 0.0017 |
| #57 | 4 | judge、reward、narrate | 8176 | 0 | 0.0014 |
| #58 | 4 | judge、reward、narrate、flavor_roster | 9118 | 0 | 0.0017 |
| #59 | 3 | judge、reward、narrate | 6382 | 0 | 0.0011 |
| #60 | 4 | judge、reward、narrate、flavor_roster | 9144 | 0 | 0.0018 |
| #61 | 3 | judge、reward、narrate | 7493 | 0 | 0.0016 |
| #62 | 3 | judge、reward、narrate | 6554 | 0 | 0.0012 |
| #63 | 3 | judge、reward、narrate | 6045 | 0 | 0.0010 |
| #64 | 3 | judge、reward、narrate | 5920 | 0 | 0.0009 |
| #65 | 3 | judge、reward、narrate | 6689 | 0 | 0.0013 |
| #66 | 3 | judge、reward、narrate | 6964 | 0 | 0.0014 |
| #67 | 5 | judge、reward、narrate、flavor_roster | 11122 | 0 | 0.0022 |
| #68 | 3 | judge、reward、narrate | 6609 | 0 | 0.0013 |
| #69 | 3 | judge、reward、narrate | 6774 | 0 | 0.0013 |
| #70 | 3 | judge、reward、narrate | 6349 | 0 | 0.0011 |
| #71 | 3 | judge、reward、narrate | 6574 | 0 | 0.0012 |
| #72 | 5 | judge、reward、narrate、flavor_roster | 11671 | 0 | 0.0024 |
| #73 | 4 | judge、reward、narrate、flavor_roster | 9929 | 0 | 0.0021 |
| #74 | 6 | judge、reward、narrate、flavor_roster | 13773 | 0 | 0.0026 |
| #75 | 3 | judge、reward、narrate | 6265 | 0 | 0.0011 |
| #76 | 3 | judge、reward、narrate | 6370 | 0 | 0.0011 |
| #77 | 3 | judge、reward、narrate | 6516 | 0 | 0.0012 |
| #78 | 5 | judge、reward、narrate、flavor_roster | 13170 | 0 | 0.0029 |
| #79 | 4 | judge、reward、narrate | 8058 | 0 | 0.0014 |
| #80 | 3 | judge、reward、narrate | 7024 | 0 | 0.0015 |
| #81 | 4 | judge、reward、narrate、flavor_roster | 10124 | 0 | 0.0022 |
| #82 | 4 | judge、reward、narrate | 8374 | 0 | 0.0016 |
| #83 | 4 | judge、reward、narrate | 7681 | 0 | 0.0013 |
| #84 | 4 | judge、reward、narrate | 8639 | 0 | 0.0016 |
| #85 | 4 | judge、reward、narrate | 7748 | 0 | 0.0013 |
| #86 | 3 | judge、reward、narrate | 6519 | 0 | 0.0012 |
| #87 | 3 | judge、reward、narrate | 6612 | 0 | 0.0012 |
| #88 | 3 | judge、reward、narrate | 6046 | 0 | 0.0010 |
| #89 | 4 | judge、reward、narrate、flavor_roster | 9666 | 0 | 0.0020 |
| #90 | 3 | judge、reward、narrate | 6941 | 0 | 0.0014 |
| #91 | 4 | judge、reward、narrate | 7687 | 0 | 0.0012 |
| #92 | 4 | judge、reward、narrate、flavor_roster | 10098 | 0 | 0.0021 |
| #93 | 3 | judge、reward、narrate | 6059 | 0 | 0.0010 |
| #94 | 3 | judge、reward、narrate | 6362 | 0 | 0.0011 |
| #95 | 3 | judge、reward、narrate | 6513 | 0 | 0.0012 |
| #96 | 4 | judge、reward、narrate | 7622 | 0 | 0.0012 |
| #97 | 3 | judge、reward、narrate | 6914 | 0 | 0.0014 |
| #98 | 4 | judge、reward、narrate | 8055 | 0 | 0.0014 |
| #99 | 4 | judge、reward、narrate、flavor_roster | 9745 | 0 | 0.0021 |
| #100 | 3 | judge、reward、narrate | 6386 | 0 | 0.0012 |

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
| 198 | #51 | judge | c60/judge | 1 |  | claude-haiku-5-5 | 6689 | end | 463 | 393 | 669 | 0 | 206 |  |
| 199 | #51 | judge | c60/judge | 2 |  | claude-haiku-5-5 | 1742 | end | 518 | 191 | 669 | 0 | 232 |  |
| 200 | #51 | reward | c60/reward | 1 |  | claude-haiku-5-5 | 3295 | end | 2332 | 485 | 0 | 0 | 207 |  |
| 201 | #51 | narrate | c60/text | 1 |  | claude-haiku-5-5 | 6592 | end | 802 | 960 | 645 | 0 | 484 |  |
| 202 | #52 | judge | c61/judge | 1 |  | claude-haiku-5-5 | 2290 | end | 450 | 201 | 669 | 0 | 238 |  |
| 203 | #52 | judge | c61/judge | 2 |  | claude-haiku-5-5 | 1642 | end | 505 | 185 | 669 | 0 | 221 |  |
| 204 | #52 | reward | c61/reward | 1 |  | claude-haiku-5-5 | 4505 | end | 2326 | 504 | 0 | 0 | 210 |  |
| 205 | #52 | narrate | c61/text | 1 |  | claude-haiku-5-5 | 3171 | end | 808 | 397 | 645 | 0 | 342 |  |
| 206 | #53 | judge | c62/judge | 1 |  | claude-haiku-5-5 | 1495 | end | 443 | 158 | 669 | 0 | 211 |  |
| 207 | #53 | reward | c62/reward | 1 |  | claude-haiku-5-5 | 2868 | end | 2280 | 515 | 0 | 0 | 264 |  |
| 208 | #53 | narrate | c62/text | 1 |  | claude-haiku-5-5 | 6433 | end | 750 | 909 | 645 | 0 | 425 |  |
| 209 | #54 | judge | c63/judge | 1 |  | claude-haiku-5-5 | 1674 | end | 464 | 164 | 669 | 0 | 211 |  |
| 210 | #54 | reward | c63/reward | 1 |  | claude-haiku-5-5 | 3274 | end | 2312 | 446 | 0 | 0 | 109 |  |
| 211 | #54 | narrate | c63/text | 1 |  | claude-haiku-5-5 | 6349 | end | 809 | 947 | 645 | 0 | 388 |  |
| 212 | #55 | judge | c64/judge | 1 |  | claude-haiku-5-5 | 4278 | end | 442 | 196 | 669 | 0 | 241 |  |
| 213 | #55 | judge | c64/judge | 2 |  | claude-haiku-5-5 | 1574 | end | 518 | 185 | 669 | 0 | 227 |  |
| 214 | #55 | reward | c64/reward | 1 |  | claude-haiku-5-5 | 2313 | end | 2278 | 387 | 0 | 0 | 228 |  |
| 215 | #55 | narrate | c64/text | 1 |  | claude-haiku-5-5 | 5821 | end | 760 | 893 | 645 | 0 | 157 |  |
| 216 | #56 | judge | c65/judge | 1 |  | claude-haiku-5-5 | 3216 | end | 458 | 432 | 669 | 0 | 203 |  |
| 217 | #56 | judge | c65/judge | 2 |  | claude-haiku-5-5 | 1502 | end | 513 | 159 | 669 | 0 | 208 |  |
| 218 | #56 | reward | c65/reward | 1 |  | claude-haiku-5-5 | 4610 | end | 2296 | 590 | 0 | 0 | 223 |  |
| 219 | #56 | narrate | c65/text | 1 |  | claude-haiku-5-5 | 8599 | end | 778 | 1413 | 645 | 0 | 342 |  |
| 220 | #57 | judge | c66/judge | 1 |  | claude-haiku-5-5 | 2481 | end | 450 | 216 | 669 | 0 | 256 |  |
| 221 | #57 | judge | c66/judge | 2 |  | claude-haiku-5-5 | 2120 | end | 505 | 259 | 669 | 0 | 289 |  |
| 222 | #57 | reward | c66/reward | 1 |  | claude-haiku-5-5 | 2540 | end | 2456 | 361 | 0 | 0 | 233 |  |
| 223 | #57 | narrate | c66/text | 1 |  | claude-haiku-5-5 | 6100 | end | 938 | 1008 | 645 | 0 | 350 |  |
| 224 | #58 | judge | c67/judge | 1 |  | claude-haiku-5-5 | 2241 | end | 445 | 204 | 669 | 0 | 242 |  |
| 225 | #58 | reward | c67/reward | 1 |  | claude-haiku-5-5 | 2885 | end | 2310 | 201 | 0 | 0 | 15 |  |
| 226 | #58 | narrate | c67/text | 1 |  | claude-haiku-5-5 | 9274 | end | 788 | 1674 | 645 | 0 | 434 |  |
| 227 | #58 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3046 | end | 1142 | 358 | 682 | 0 | 333 |  |
| 228 | #59 | judge | c68/judge | 1 |  | claude-haiku-5-5 | 4066 | end | 463 | 466 | 669 | 0 | 232 |  |
| 229 | #59 | reward | c68/reward | 1 |  | claude-haiku-5-5 | 2552 | end | 2302 | 145 | 0 | 0 | 15 |  |
| 230 | #59 | narrate | c68/text | 1 |  | claude-haiku-5-5 | 5733 | end | 799 | 893 | 645 | 0 | 281 |  |
| 231 | #60 | judge | c69/judge | 1 |  | claude-haiku-5-5 | 2070 | end | 452 | 161 | 669 | 0 | 211 |  |
| 232 | #60 | reward | c69/reward | 1 |  | claude-haiku-5-5 | 2792 | end | 2238 | 213 | 0 | 0 | 15 |  |
| 233 | #60 | narrate | c69/text | 1 |  | claude-haiku-5-5 | 7449 | end | 716 | 1056 | 645 | 0 | 461 |  |
| 234 | #60 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7021 | end | 1102 | 1210 | 682 | 0 | 318 |  |
| 235 | #61 | judge | c70/judge | 1 |  | claude-haiku-5-5 | 3755 | end | 444 | 477 | 669 | 0 | 200 |  |
| 236 | #61 | reward | c70/reward | 1 |  | claude-haiku-5-5 | 2848 | end | 2366 | 219 | 0 | 0 | 100 |  |
| 237 | #61 | narrate | c70/text | 1 |  | claude-haiku-5-5 | 9818 | end | 848 | 1825 | 645 | 0 | 483 |  |
| 238 | #62 | judge | c71/judge | 1 |  | claude-haiku-5-5 | 2342 | end | 452 | 215 | 669 | 0 | 251 |  |
| 239 | #62 | reward | c71/reward | 1 |  | claude-haiku-5-5 | 3066 | end | 2344 | 502 | 0 | 0 | 228 |  |
| 240 | #62 | narrate | c71/text | 1 |  | claude-haiku-5-5 | 6273 | end | 826 | 901 | 645 | 0 | 225 |  |
| 241 | #63 | judge | c72/judge | 1 |  | claude-haiku-5-5 | 2462 | end | 452 | 190 | 669 | 0 | 217 |  |
| 242 | #63 | reward | c72/reward | 1 |  | claude-haiku-5-5 | 1494 | end | 2286 | 116 | 0 | 0 | 15 |  |
| 243 | #63 | narrate | c72/text | 1 |  | claude-haiku-5-5 | 5584 | end | 783 | 904 | 645 | 0 | 292 |  |
| 244 | #64 | judge | c73/judge | 1 |  | claude-haiku-5-5 | 2217 | end | 454 | 162 | 669 | 0 | 211 |  |
| 245 | #64 | reward | c73/reward | 1 |  | claude-haiku-5-5 | 3333 | end | 2266 | 553 | 0 | 0 | 138 |  |
| 246 | #64 | narrate | c73/text | 1 |  | claude-haiku-5-5 | 3425 | end | 798 | 373 | 645 | 0 | 311 |  |
| 247 | #65 | judge | c74/judge | 1 |  | claude-haiku-5-5 | 2221 | end | 446 | 184 | 669 | 0 | 228 |  |
| 248 | #65 | reward | c74/reward | 1 |  | claude-haiku-5-5 | 2682 | end | 2304 | 468 | 0 | 0 | 272 |  |
| 249 | #65 | narrate | c74/text | 1 |  | claude-haiku-5-5 | 8350 | end | 801 | 1172 | 645 | 0 | 517 |  |
| 250 | #66 | judge | c75/judge | 1 |  | claude-haiku-5-5 | 3890 | end | 464 | 511 | 669 | 0 | 182 |  |
| 251 | #66 | reward | c75/reward | 1 |  | claude-haiku-5-5 | 2618 | end | 2356 | 308 | 0 | 0 | 15 |  |
| 252 | #66 | narrate | c75/text | 1 |  | claude-haiku-5-5 | 7177 | end | 853 | 1158 | 645 | 0 | 365 |  |
| 253 | #67 | judge | c76/judge | 1 |  | claude-haiku-5-5 | 3115 | end | 442 | 253 | 669 | 0 | 282 |  |
| 254 | #67 | judge | c76/judge | 2 |  | claude-haiku-5-5 | 2341 | end | 477 | 192 | 669 | 0 | 225 |  |
| 255 | #67 | reward | c76/reward | 1 |  | claude-haiku-5-5 | 3178 | end | 2282 | 453 | 0 | 0 | 109 |  |
| 256 | #67 | narrate | c76/text | 1 |  | claude-haiku-5-5 | 8893 | end | 756 | 1337 | 645 | 0 | 516 |  |
| 257 | #67 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6469 | end | 1183 | 1082 | 682 | 0 | 337 |  |
| 258 | #68 | judge | c77/judge | 1 |  | claude-haiku-5-5 | 1775 | end | 451 | 156 | 669 | 0 | 218 |  |
| 259 | #68 | reward | c77/reward | 1 |  | claude-haiku-5-5 | 3606 | end | 2284 | 520 | 0 | 0 | 234 |  |
| 260 | #68 | narrate | c77/text | 1 |  | claude-haiku-5-5 | 7268 | end | 754 | 1130 | 645 | 0 | 308 |  |
| 261 | #69 | judge | c78/judge | 1 |  | claude-haiku-5-5 | 3331 | end | 450 | 421 | 669 | 0 | 202 |  |
| 262 | #69 | reward | c78/reward | 1 |  | claude-haiku-5-5 | 2695 | end | 2356 | 424 | 0 | 0 | 224 |  |
| 263 | #69 | narrate | c78/text | 1 |  | claude-haiku-5-5 | 6173 | end | 826 | 983 | 645 | 0 | 329 |  |
| 264 | #70 | judge | c79/judge | 1 |  | claude-haiku-5-5 | 2699 | end | 461 | 377 | 669 | 0 | 154 |  |
| 265 | #70 | reward | c79/reward | 1 |  | claude-haiku-5-5 | 2853 | end | 2268 | 196 | 0 | 0 | 15 |  |
| 266 | #70 | narrate | c79/text | 1 |  | claude-haiku-5-5 | 6048 | end | 765 | 968 | 645 | 0 | 343 |  |
| 267 | #71 | judge | c80/judge | 1 |  | claude-haiku-5-5 | 1707 | end | 462 | 190 | 669 | 0 | 240 |  |
| 268 | #71 | reward | c80/reward | 1 |  | claude-haiku-5-5 | 3007 | end | 2308 | 375 | 0 | 0 | 150 |  |
| 269 | #71 | narrate | c80/text | 1 |  | claude-haiku-5-5 | 7145 | end | 805 | 1120 | 645 | 0 | 458 |  |
| 270 | #72 | judge | c81/judge | 1 |  | claude-haiku-5-5 | 2075 | end | 457 | 160 | 669 | 0 | 201 |  |
| 271 | #72 | judge | c81/judge | 2 |  | claude-haiku-5-5 | 3792 | end | 512 | 482 | 669 | 0 | 198 |  |
| 272 | #72 | reward | c81/reward | 1 |  | claude-haiku-5-5 | 2551 | end | 2278 | 217 | 0 | 0 | 15 |  |
| 273 | #72 | narrate | c81/text | 1 |  | claude-haiku-5-5 | 8928 | end | 754 | 1513 | 645 | 0 | 374 |  |
| 274 | #72 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7542 | end | 1277 | 1356 | 682 | 0 | 360 |  |
| 275 | #73 | judge | c82/judge | 1 |  | claude-haiku-5-5 | 1912 | end | 466 | 211 | 669 | 0 | 249 |  |
| 276 | #73 | reward | c82/reward | 1 |  | claude-haiku-5-5 | 2764 | end | 2330 | 448 | 0 | 0 | 198 |  |
| 277 | #73 | narrate | c82/text | 1 |  | claude-haiku-5-5 | 9013 | end | 860 | 1299 | 645 | 0 | 583 |  |
| 278 | #73 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6461 | end | 1131 | 1188 | 682 | 0 | 355 |  |
| 279 | #74 | judge | c83/judge | 1 |  | claude-haiku-5-5 | 4456 | end | 437 | 597 | 669 | 0 | 212 |  |
| 280 | #74 | judge | c83/judge | 2 |  | claude-haiku-5-5 | 1681 | end | 492 | 190 | 669 | 0 | 232 |  |
| 281 | #74 | reward | c83/reward | 1 |  | claude-haiku-5-5 | 2676 | end | 2318 | 338 | 0 | 0 | 144 |  |
| 282 | #74 | narrate | c83/text | 1 |  | claude-haiku-5-5 | 8650 | end | 800 | 1268 | 645 | 0 | 702 |  |
| 283 | #74 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 3878 | end | 1259 | 456 | 682 | 0 | 410 |  |
| 284 | #74 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 5880 | end | 1288 | 983 | 682 | 0 | 320 |  |
| 285 | #75 | judge | c84/judge | 1 |  | claude-haiku-5-5 | 1654 | end | 442 | 140 | 669 | 0 | 201 |  |
| 286 | #75 | reward | c84/reward | 1 |  | claude-haiku-5-5 | 4217 | end | 2244 | 575 | 0 | 0 | 232 |  |
| 287 | #75 | narrate | c84/text | 1 |  | claude-haiku-5-5 | 5956 | end | 708 | 842 | 645 | 0 | 383 |  |
| 288 | #76 | judge | c85/judge | 1 |  | claude-haiku-5-5 | 2099 | end | 461 | 145 | 669 | 0 | 196 |  |
| 289 | #76 | reward | c85/reward | 1 |  | claude-haiku-5-5 | 3178 | end | 2272 | 330 | 0 | 0 | 142 |  |
| 290 | #76 | narrate | c85/text | 1 |  | claude-haiku-5-5 | 7301 | end | 769 | 1079 | 645 | 0 | 469 |  |
| 291 | #77 | judge | c86/judge | 1 |  | claude-haiku-5-5 | 2658 | end | 452 | 225 | 669 | 0 | 243 |  |
| 292 | #77 | reward | c86/reward | 1 |  | claude-haiku-5-5 | 2745 | end | 2326 | 284 | 0 | 0 | 109 |  |
| 293 | #77 | narrate | c86/text | 1 |  | claude-haiku-5-5 | 6826 | end | 823 | 1092 | 645 | 0 | 281 |  |
| 294 | #78 | judge | c87/judge | 1 |  | claude-haiku-5-5 | 5376 | end | 450 | 700 | 669 | 0 | 264 |  |
| 295 | #78 | reward | c87/reward | 1 |  | claude-haiku-5-5 | 4132 | end | 2398 | 281 | 0 | 0 | 15 |  |
| 296 | #78 | narrate | c87/text | 1 |  | claude-haiku-5-5 | 8384 | end | 876 | 1448 | 645 | 0 | 380 |  |
| 297 | #78 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 4458 | end | 1149 | 470 | 682 | 0 | 430 |  |
| 298 | #78 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 8356 | end | 1178 | 1542 | 682 | 0 | 363 |  |
| 299 | #79 | judge | c88/judge | 1 |  | claude-haiku-5-5 | 1714 | end | 455 | 195 | 669 | 0 | 232 |  |
| 300 | #79 | judge | c88/judge | 2 |  | claude-haiku-5-5 | 2574 | end | 531 | 183 | 669 | 0 | 219 |  |
| 301 | #79 | reward | c88/reward | 1 |  | claude-haiku-5-5 | 3118 | end | 2300 | 350 | 0 | 0 | 220 |  |
| 302 | #79 | narrate | c88/text | 1 |  | claude-haiku-5-5 | 8768 | end | 770 | 1291 | 645 | 0 | 425 |  |
| 303 | #80 | judge | c89/judge | 1 |  | claude-haiku-5-5 | 3374 | end | 464 | 452 | 669 | 0 | 233 |  |
| 304 | #80 | reward | c89/reward | 1 |  | claude-haiku-5-5 | 3358 | end | 2272 | 500 | 0 | 0 | 108 |  |
| 305 | #80 | narrate | c89/text | 1 |  | claude-haiku-5-5 | 7976 | end | 769 | 1253 | 645 | 0 | 301 |  |
| 306 | #81 | judge | c90/judge | 1 |  | claude-haiku-5-5 | 1878 | end | 449 | 199 | 669 | 0 | 241 |  |
| 307 | #81 | reward | c90/reward | 1 |  | claude-haiku-5-5 | 4093 | end | 2326 | 494 | 0 | 0 | 15 |  |
| 308 | #81 | narrate | c90/text | 1 |  | claude-haiku-5-5 | 8966 | end | 808 | 1309 | 645 | 0 | 401 |  |
| 309 | #81 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7422 | end | 1152 | 1391 | 682 | 0 | 364 |  |
| 310 | #82 | judge | c91/judge | 1 |  | claude-haiku-5-5 | 4695 | end | 462 | 632 | 669 | 0 | 192 |  |
| 311 | #82 | judge | c91/judge | 2 |  | claude-haiku-5-5 | 1729 | end | 517 | 172 | 669 | 0 | 202 |  |
| 312 | #82 | reward | c91/reward | 1 |  | claude-haiku-5-5 | 2713 | end | 2336 | 365 | 0 | 0 | 111 |  |
| 313 | #82 | narrate | c91/text | 1 |  | claude-haiku-5-5 | 6929 | end | 833 | 1074 | 645 | 0 | 359 |  |
| 314 | #83 | judge | c92/judge | 1 |  | claude-haiku-5-5 | 3401 | end | 441 | 378 | 669 | 0 | 153 |  |
| 315 | #83 | judge | c92/judge | 2 |  | claude-haiku-5-5 | 4007 | end | 496 | 430 | 669 | 0 | 158 |  |
| 316 | #83 | reward | c92/reward | 1 |  | claude-haiku-5-5 | 2326 | end | 2262 | 246 | 0 | 0 | 103 |  |
| 317 | #83 | narrate | c92/text | 1 |  | claude-haiku-5-5 | 5012 | end | 740 | 705 | 645 | 0 | 274 |  |
| 318 | #84 | judge | c93/judge | 1 |  | claude-haiku-5-5 | 2459 | end | 450 | 217 | 669 | 0 | 244 |  |
| 319 | #84 | judge | c93/judge | 2 |  | claude-haiku-5-5 | 2229 | end | 505 | 294 | 669 | 0 | 309 |  |
| 320 | #84 | reward | c93/reward | 1 |  | claude-haiku-5-5 | 3517 | end | 2526 | 546 | 0 | 0 | 247 |  |
| 321 | #84 | narrate | c93/text | 1 |  | claude-haiku-5-5 | 6549 | end | 1004 | 1114 | 645 | 0 | 285 |  |
| 322 | #85 | judge | c94/judge | 1 |  | claude-haiku-5-5 | 2158 | end | 446 | 178 | 669 | 0 | 211 |  |
| 323 | #85 | judge | c94/judge | 2 |  | claude-haiku-5-5 | 1941 | end | 522 | 154 | 669 | 0 | 194 |  |
| 324 | #85 | reward | c94/reward | 1 |  | claude-haiku-5-5 | 3679 | end | 2256 | 594 | 0 | 0 | 221 |  |
| 325 | #85 | narrate | c94/text | 1 |  | claude-haiku-5-5 | 6152 | end | 722 | 893 | 645 | 0 | 381 |  |
| 326 | #86 | judge | c95/judge | 1 |  | claude-haiku-5-5 | 2496 | end | 446 | 184 | 669 | 0 | 224 |  |
| 327 | #86 | reward | c95/reward | 1 |  | claude-haiku-5-5 | 3304 | end | 2290 | 388 | 0 | 0 | 158 |  |
| 328 | #86 | narrate | c95/text | 1 |  | claude-haiku-5-5 | 8422 | end | 783 | 1114 | 645 | 0 | 436 |  |
| 329 | #87 | judge | c96/judge | 1 |  | claude-haiku-5-5 | 2018 | end | 450 | 162 | 669 | 0 | 210 |  |
| 330 | #87 | reward | c96/reward | 1 |  | claude-haiku-5-5 | 4358 | end | 2296 | 510 | 0 | 0 | 15 |  |
| 331 | #87 | narrate | c96/text | 1 |  | claude-haiku-5-5 | 7500 | end | 789 | 1091 | 645 | 0 | 448 |  |
| 332 | #88 | judge | c97/judge | 1 |  | claude-haiku-5-5 | 1286 | end | 442 | 127 | 669 | 0 | 182 |  |
| 333 | #88 | reward | c97/reward | 1 |  | claude-haiku-5-5 | 3313 | end | 2218 | 476 | 0 | 0 | 231 |  |
| 334 | #88 | narrate | c97/text | 1 |  | claude-haiku-5-5 | 5154 | end | 690 | 779 | 645 | 0 | 222 |  |
| 335 | #89 | judge | c98/judge | 1 |  | claude-haiku-5-5 | 1545 | end | 452 | 151 | 669 | 0 | 191 |  |
| 336 | #89 | reward | c98/reward | 1 |  | claude-haiku-5-5 | 3409 | end | 2252 | 258 | 0 | 0 | 15 |  |
| 337 | #89 | narrate | c98/text | 1 |  | claude-haiku-5-5 | 8812 | end | 732 | 1538 | 645 | 0 | 436 |  |
| 338 | #89 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 5835 | end | 1264 | 1023 | 682 | 0 | 326 |  |
| 339 | #90 | judge | c99/judge | 1 |  | claude-haiku-5-5 | 2769 | end | 463 | 379 | 669 | 0 | 155 |  |
| 340 | #90 | reward | c99/reward | 1 |  | claude-haiku-5-5 | 2834 | end | 2274 | 202 | 0 | 0 | 15 |  |
| 341 | #90 | narrate | c99/text | 1 |  | claude-haiku-5-5 | 8856 | end | 771 | 1538 | 645 | 0 | 366 |  |
| 342 | #91 | judge | c100/judge | 1 |  | claude-haiku-5-5 | 2076 | end | 460 | 205 | 669 | 0 | 236 |  |
| 343 | #91 | judge | c100/judge | 2 |  | claude-haiku-5-5 | 2411 | end | 515 | 190 | 669 | 0 | 227 |  |
| 344 | #91 | reward | c100/reward | 1 |  | claude-haiku-5-5 | 2880 | end | 2322 | 300 | 0 | 0 | 204 |  |
| 345 | #91 | narrate | c100/text | 1 |  | claude-haiku-5-5 | 6535 | end | 792 | 920 | 645 | 0 | 451 |  |
| 346 | #92 | judge | c101/judge | 1 |  | claude-haiku-5-5 | 1784 | end | 465 | 224 | 669 | 0 | 264 |  |
| 347 | #92 | reward | c101/reward | 1 |  | claude-haiku-5-5 | 3482 | end | 2376 | 523 | 0 | 0 | 153 |  |
| 348 | #92 | narrate | c101/text | 1 |  | claude-haiku-5-5 | 8671 | end | 848 | 1233 | 645 | 0 | 515 |  |
| 349 | #92 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7993 | end | 1137 | 1296 | 682 | 0 | 399 |  |
| 350 | #93 | judge | c102/judge | 1 |  | claude-haiku-5-5 | 2209 | end | 454 | 152 | 669 | 0 | 205 |  |
| 351 | #93 | reward | c102/reward | 1 |  | claude-haiku-5-5 | 1919 | end | 2248 | 141 | 0 | 0 | 15 |  |
| 352 | #93 | narrate | c102/text | 1 |  | claude-haiku-5-5 | 7164 | end | 739 | 1011 | 645 | 0 | 416 |  |
| 353 | #94 | judge | c103/judge | 1 |  | claude-haiku-5-5 | 2203 | end | 443 | 163 | 669 | 0 | 215 |  |
| 354 | #94 | reward | c103/reward | 1 |  | claude-haiku-5-5 | 3023 | end | 2290 | 583 | 0 | 0 | 406 |  |
| 355 | #94 | narrate | c103/text | 1 |  | claude-haiku-5-5 | 5732 | end | 772 | 797 | 645 | 0 | 135 |  |
| 356 | #95 | judge | c104/judge | 1 |  | claude-haiku-5-5 | 2702 | end | 455 | 343 | 669 | 0 | 153 |  |
| 357 | #95 | reward | c104/reward | 1 |  | claude-haiku-5-5 | 3376 | end | 2270 | 373 | 0 | 0 | 15 |  |
| 358 | #95 | narrate | c104/text | 1 |  | claude-haiku-5-5 | 6558 | end | 767 | 991 | 645 | 0 | 371 |  |
| 359 | #96 | judge | c105/judge | 1 |  | claude-haiku-5-5 | 3659 | end | 455 | 452 | 669 | 0 | 165 |  |
| 360 | #96 | judge | c105/judge | 2 |  | claude-haiku-5-5 | 2107 | end | 510 | 159 | 669 | 0 | 186 |  |
| 361 | #96 | reward | c105/reward | 1 |  | claude-haiku-5-5 | 2683 | end | 2262 | 302 | 0 | 0 | 15 |  |
| 362 | #96 | narrate | c105/text | 1 |  | claude-haiku-5-5 | 5629 | end | 759 | 740 | 645 | 0 | 310 |  |
| 363 | #97 | judge | c106/judge | 1 |  | claude-haiku-5-5 | 2170 | end | 443 | 161 | 669 | 0 | 211 |  |
| 364 | #97 | reward | c106/reward | 1 |  | claude-haiku-5-5 | 3729 | end | 2286 | 735 | 0 | 0 | 513 |  |
| 365 | #97 | narrate | c106/text | 1 |  | claude-haiku-5-5 | 7363 | end | 854 | 1121 | 645 | 0 | 380 |  |
| 366 | #98 | judge | c107/judge | 1 |  | claude-haiku-5-5 | 3575 | end | 437 | 416 | 669 | 0 | 180 |  |
| 367 | #98 | judge | c107/judge | 2 |  | claude-haiku-5-5 | 4862 | end | 492 | 585 | 669 | 0 | 188 |  |
| 368 | #98 | reward | c107/reward | 1 |  | claude-haiku-5-5 | 2598 | end | 2316 | 189 | 0 | 0 | 15 |  |
| 369 | #98 | narrate | c107/text | 1 |  | claude-haiku-5-5 | 5819 | end | 813 | 824 | 645 | 0 | 389 |  |
| 370 | #99 | judge | c108/judge | 1 |  | claude-haiku-5-5 | 3402 | end | 456 | 410 | 669 | 0 | 187 |  |
| 371 | #99 | reward | c108/reward | 1 |  | claude-haiku-5-5 | 2872 | end | 2236 | 218 | 0 | 0 | 15 |  |
| 372 | #99 | narrate | c108/text | 1 |  | claude-haiku-5-5 | 8340 | end | 704 | 1480 | 645 | 0 | 365 |  |
| 373 | #99 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6166 | end | 1124 | 1121 | 682 | 0 | 359 |  |
| 374 | #100 | judge | c109/judge | 1 |  | claude-haiku-5-5 | 1350 | end | 451 | 149 | 669 | 0 | 206 |  |
| 375 | #100 | reward | c109/reward | 1 |  | claude-haiku-5-5 | 3144 | end | 2270 | 364 | 0 | 0 | 155 |  |
| 376 | #100 | narrate | c109/text | 1 |  | claude-haiku-5-5 | 7366 | end | 767 | 1071 | 645 | 0 | 409 |  |
