# 0s 內海 ferry 帳本

自動產生（tests/real-ai；2026-12-10T09:00:29.763Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 58 | 49110 | 63543 | 65037 | 1141 | 0 | 0 | 422.5 | 0.0375 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| 清開場的事 | 1 | narrate | 2813 | 0 | 0.0007 |
| 搭話：到哪算哪 | 1 | narrate | 3630 | 0 | 0.0008 |
| 搭話：夜露死苦 | 1 | narrate | 3852 | 0 | 0.0008 |
| 搭話：愛與正義 | 1 | narrate | 3690 | 0 | 0.0008 |
| 睡一覺 | 3 | narrate | 13342 | 0 | 0.0033 |
| 看看攤子 | 5 | narrate | 13037 | 0 | 0.0022 |
| 攤子之後眼前的事 | 2 | narrate | 7049 | 0 | 0.0017 |
| 拔線 | 3 | narrate | 12159 | 0 | 0.0028 |
| 潛入深海（拔線沒成） | 4 | narrate | 12195 | 0 | 0.0026 |
| 深海入口的事 | 2 | narrate | 5859 | 0 | 0.0013 |
| 海域 sea_3（深度 1，海況 high_tide）：第 2 層之後 | 1 | narrate | 3260 | 0 | 0.0008 |
| 任務 rg_justice | 1 | narrate | 3018 | 0 | 0.0006 |
| 任務 rg_outlaw | 8 | narrate | 22753 | 0 | 0.0046 |
| 任務 rg_roam | 17 | narrate | 45612 | 0 | 0.0092 |
| 搭話：小仙 | 1 | narrate | 3552 | 0 | 0.0007 |
| 搭話：大家 | 1 | narrate | 3535 | 0 | 0.0007 |
| 搭話：寧死不屈 | 1 | narrate | 3443 | 0 | 0.0007 |
| 海域 sea_4（深度 1，海況 passing_ai）：第 2 層之後 | 1 | narrate | 3033 | 0 | 0.0006 |
| 搭話：姐姐大人 | 1 | narrate | 3339 | 0 | 0.0006 |
| 搭話：長官 | 1 | narrate | 3845 | 0 | 0.0008 |
| 搭話：這杯我請 | 1 | narrate | 3392 | 0 | 0.0007 |
| 繞過：過牆來到渡口 | 1 | narrate | 2423 | 0 | 0.0005 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 清開場的事 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 6932 | end | 727 | 945 | 0 | 1141 | 315 |  |
| 2 | 搭話：到哪算哪 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 9683 | end | 1208 | 1281 | 1141 | 0 | 540 |  |
| 3 | 搭話：夜露死苦 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 8829 | end | 1413 | 1298 | 1141 | 0 | 646 |  |
| 4 | 搭話：愛與正義 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 9192 | end | 1184 | 1365 | 1141 | 0 | 626 |  |
| 5 | 睡一覺 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 12188 | end | 1423 | 2223 | 1141 | 0 | 571 |  |
| 6 | 看看攤子 | narrate | c6/text | 1 |  | claude-haiku-5-5 | 5358 | end | 930 | 686 | 1141 | 0 | 262 |  |
| 7 | 看看攤子 | narrate | / | 1 |  | claude-haiku-5-5 | 3171 | end | 446 | 398 | 1141 | 0 | 349 |  |
| 8 | 攤子之後眼前的事 | narrate | c7/text | 1 |  | claude-haiku-5-5 | 8642 | end | 923 | 1335 | 1141 | 0 | 529 |  |
| 9 | 拔線 | narrate | c8/text | 1 |  | claude-haiku-5-5 | 11089 | end | 1433 | 1752 | 1141 | 0 | 462 |  |
| 10 | 潛入深海（拔線沒成） | narrate | c9/text | 1 |  | claude-haiku-5-5 | 8838 | end | 1187 | 1354 | 1141 | 0 | 515 |  |
| 11 | 潛入深海（拔線沒成） | narrate | / | 1 |  | claude-haiku-5-5 | 4151 | end | 346 | 586 | 1141 | 0 | 238 |  |
| 12 | 深海入口的事 | narrate | c10/text | 1 |  | claude-haiku-5-5 | 7864 | end | 682 | 1287 | 1141 | 0 | 315 |  |
| 13 | 海域 sea_3（深度 1，海況 high_tide）：第 2 層之後 | narrate | c11/text | 1 |  | claude-haiku-5-5 | 8764 | end | 788 | 1331 | 1141 | 0 | 395 |  |
| 14 | 任務 rg_justice | narrate | c12/text | 1 |  | claude-haiku-5-5 | 7030 | end | 890 | 987 | 1141 | 0 | 453 |  |
| 15 | 任務 rg_outlaw | narrate | c13/text | 1 |  | claude-haiku-5-5 | 6501 | end | 845 | 935 | 1141 | 0 | 406 |  |
| 16 | 任務 rg_outlaw | narrate | c14/text | 1 |  | claude-haiku-5-5 | 7590 | end | 962 | 1071 | 1141 | 0 | 551 |  |
| 17 | 任務 rg_outlaw | narrate | c15/text | 1 |  | claude-haiku-5-5 | 6498 | end | 648 | 888 | 1141 | 0 | 382 |  |
| 18 | 任務 rg_outlaw | narrate | c16/text | 1 |  | claude-haiku-5-5 | 6577 | end | 670 | 873 | 1141 | 0 | 383 |  |
| 19 | 任務 rg_outlaw | narrate | c17/text | 1 |  | claude-haiku-5-5 | 9451 | end | 774 | 1576 | 1141 | 0 | 365 |  |
| 20 | 任務 rg_outlaw | narrate | c18/text | 1 |  | claude-haiku-5-5 | 3997 | end | 455 | 586 | 1141 | 0 | 192 |  |
| 21 | 任務 rg_outlaw | narrate | c19/text | 1 |  | claude-haiku-5-5 | 5730 | end | 533 | 811 | 1141 | 0 | 327 |  |
| 22 | 任務 rg_outlaw | narrate | c20/text | 1 |  | claude-haiku-5-5 | 7242 | end | 807 | 1191 | 1141 | 0 | 276 |  |
| 23 | 任務 rg_roam | narrate | c21/text | 1 |  | claude-haiku-5-5 | 8181 | end | 849 | 1394 | 1141 | 0 | 312 |  |
| 24 | 任務 rg_roam | narrate | c22/text | 1 |  | claude-haiku-5-5 | 7167 | end | 748 | 1028 | 1141 | 0 | 425 |  |
| 25 | 任務 rg_roam | narrate | c23/text | 1 |  | claude-haiku-5-5 | 5448 | end | 541 | 830 | 1141 | 0 | 284 |  |
| 26 | 任務 rg_roam | narrate | c24/text | 1 |  | claude-haiku-5-5 | 7782 | end | 590 | 1000 | 1141 | 0 | 362 |  |
| 27 | 任務 rg_roam | narrate | c25/text | 1 |  | claude-haiku-5-5 | 5439 | end | 457 | 760 | 1141 | 0 | 259 |  |
| 28 | 任務 rg_roam | narrate | c26/text | 1 |  | claude-haiku-5-5 | 6564 | end | 748 | 942 | 1141 | 0 | 392 |  |
| 29 | 任務 rg_roam | narrate | c27/text | 1 |  | claude-haiku-5-5 | 5416 | end | 541 | 816 | 1141 | 0 | 254 |  |
| 30 | 任務 rg_roam | narrate | c28/text | 1 |  | claude-haiku-5-5 | 4671 | end | 590 | 680 | 1141 | 0 | 237 |  |
| 31 | 任務 rg_roam | narrate | c29/text | 1 |  | claude-haiku-5-5 | 4810 | end | 457 | 684 | 1141 | 0 | 270 |  |
| 32 | 任務 rg_roam | narrate | c30/text | 1 |  | claude-haiku-5-5 | 8524 | end | 748 | 1221 | 1141 | 0 | 498 |  |
| 33 | 任務 rg_roam | narrate | c31/text | 1 |  | claude-haiku-5-5 | 4999 | end | 541 | 793 | 1141 | 0 | 264 |  |
| 34 | 任務 rg_roam | narrate | c32/text | 1 |  | claude-haiku-5-5 | 8143 | end | 590 | 1130 | 1141 | 0 | 365 |  |
| 35 | 任務 rg_roam | narrate | c33/text | 1 |  | claude-haiku-5-5 | 3777 | end | 457 | 582 | 1141 | 0 | 165 |  |
| 36 | 任務 rg_roam | narrate | c34/text | 1 |  | claude-haiku-5-5 | 8318 | end | 748 | 1140 | 1141 | 0 | 450 |  |
| 37 | 任務 rg_roam | narrate | c35/text | 1 |  | claude-haiku-5-5 | 6163 | end | 541 | 944 | 1141 | 0 | 211 |  |
| 38 | 任務 rg_roam | narrate | c36/text | 1 |  | claude-haiku-5-5 | 10011 | end | 590 | 1338 | 1141 | 0 | 576 |  |
| 39 | 任務 rg_roam | narrate | c37/text | 1 |  | claude-haiku-5-5 | 4671 | end | 457 | 740 | 1141 | 0 | 157 |  |
| 40 | 搭話：小仙 | narrate | c39/text | 1 |  | claude-haiku-5-5 | 7958 | end | 1168 | 1243 | 1141 | 0 | 358 |  |
| 41 | 搭話：大家 | narrate | c40/text | 1 |  | claude-haiku-5-5 | 7017 | end | 1365 | 1029 | 1141 | 0 | 413 |  |
| 42 | 搭話：寧死不屈 | narrate | c41/text | 1 |  | claude-haiku-5-5 | 7582 | end | 1198 | 1104 | 1141 | 0 | 429 |  |
| 43 | 睡一覺 | narrate | c42/text | 1 |  | claude-haiku-5-5 | 6894 | end | 1433 | 1083 | 1141 | 0 | 390 |  |
| 44 | 看看攤子 | narrate | c43/text | 1 |  | claude-haiku-5-5 | 7222 | end | 934 | 1064 | 1141 | 0 | 387 |  |
| 45 | 拔線 | narrate | c44/text | 1 |  | claude-haiku-5-5 | 10200 | end | 1407 | 1695 | 1141 | 0 | 414 |  |
| 46 | 潛入深海（拔線沒成） | narrate | c45/text | 1 |  | claude-haiku-5-5 | 9200 | end | 1163 | 1502 | 1141 | 0 | 413 |  |
| 47 | 潛入深海（拔線沒成） | narrate | / | 1 |  | claude-haiku-5-5 | 6005 | end | 352 | 1141 | 1141 | 0 | 322 |  |
| 48 | 深海入口的事 | narrate | c46/text | 1 |  | claude-haiku-5-5 | 6468 | end | 655 | 953 | 1141 | 0 | 343 |  |
| 49 | 海域 sea_4（深度 1，海況 passing_ai）：第 2 層之後 | narrate | c47/text | 1 |  | claude-haiku-5-5 | 7857 | end | 788 | 1104 | 1141 | 0 | 492 |  |
| 50 | 搭話：姐姐大人 | narrate | c48/text | 1 |  | claude-haiku-5-5 | 6534 | end | 1196 | 1002 | 1141 | 0 | 368 |  |
| 51 | 搭話：長官 | narrate | c49/text | 1 |  | claude-haiku-5-5 | 8691 | end | 1395 | 1309 | 1141 | 0 | 512 |  |
| 52 | 搭話：這杯我請 | narrate | c50/text | 1 |  | claude-haiku-5-5 | 7734 | end | 1186 | 1065 | 1141 | 0 | 624 |  |
| 53 | 睡一覺 | narrate | c51/text | 1 |  | claude-haiku-5-5 | 13441 | end | 1459 | 2298 | 1141 | 0 | 500 |  |
| 54 | 看看攤子 | narrate | c52/text | 1 |  | claude-haiku-5-5 | 5338 | end | 952 | 774 | 1141 | 0 | 300 |  |
| 55 | 看看攤子 | narrate | / | 1 |  | claude-haiku-5-5 | 4851 | end | 446 | 702 | 1141 | 0 | 332 |  |
| 56 | 攤子之後眼前的事 | narrate | c53/text | 1 |  | claude-haiku-5-5 | 10262 | end | 945 | 1564 | 1141 | 0 | 600 |  |
| 57 | 拔線 | narrate | c54/text | 1 |  | claude-haiku-5-5 | 8104 | end | 1213 | 1236 | 1141 | 0 | 463 |  |
| 58 | 繞過：過牆來到渡口 | narrate | / | 1 |  | claude-haiku-5-5 | 5726 | end | 388 | 894 | 1141 | 0 | 245 |  |

## 觀察

- 拔線之後還在渡口：（沒拔成，渡口這次不能再拔）；改潛入深海再上浮
- ［繞過：過牆來到渡口］被擋下或出錯：眼前有一件事要先回應：選一個選項，或寫下你要做的別的事。
