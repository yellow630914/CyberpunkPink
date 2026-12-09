# 0s 退路與重試（故障注入）

自動產生（tests/real-ai；2026-12-09T13:00:50.828Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 27 | 17011 | 12212 | 3433 | 0 | 8 | 0 | 87.7 | 0.0078 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| 暖身 | 3 | judge、reward、narrate | 5521 | 0 | 0.0014 |
| A judge network×1 | 5 | judge、reward、narrate | 6136 | 1 | 0.0014 |
| B judge overloaded×2 | 4 | judge、reward、narrate | 2901 | 2 | 0.0008 |
| C narrate refusal×1 | 4 | judge、reward、narrate | 4582 | 1 | 0.0010 |
| D narrate hang×1 | 5 | judge、reward、narrate | 6044 | 1 | 0.0013 |
| E reward garbage×2 | 5 | judge、reward、narrate、flavor_roster | 7472 | 2 | 0.0020 |
| G 進行中關 AI | 1 | judge | 0 | 1 | 0.0000 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 暖身 | judge | c1/judge | 1 |  | claude-haiku-5-5 | 4868 | end | 454 | 755 | 570 | 0 | 286 |  |
| 2 | 暖身 | reward | c1/reward | 1 |  | claude-haiku-5-5 | 3064 | end | 1130 | 286 | 0 | 0 | 13 |  |
| 3 | 暖身 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 6863 | end | 1241 | 1085 | 0 | 0 | 345 |  |
| 4 | A judge network×1 | judge | c2/judge | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：network |
| 5 | A judge network×1 | judge | c2/judge | 2 |  | claude-haiku-5-5 | 4849 | end | 435 | 342 | 570 | 0 | 199 |  |
| 6 | A judge network×1 | reward | c2/reward | 1 |  | claude-haiku-5-5 | 2723 | end | 996 | 386 | 0 | 0 | 141 |  |
| 7 | A judge network×1 | reward | c2/reward | 2 |  | claude-haiku-5-5 | 3045 | end | 1034 | 532 | 0 | 0 | 185 |  |
| 8 | A judge network×1 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 5302 | end | 1076 | 765 | 0 | 0 | 189 |  |
| 9 | B judge overloaded×2 | judge | c3/judge | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：overloaded |
| 10 | B judge overloaded×2 | judge | c3/judge | 2 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：overloaded |
| 11 | B judge overloaded×2 | reward | c3/reward | 1 |  | claude-haiku-5-5 | 3615 | end | 815 | 167 | 0 | 0 | 15 |  |
| 12 | B judge overloaded×2 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 6863 | end | 890 | 1029 | 0 | 0 | 288 |  |
| 13 | C narrate refusal×1 | judge | c4/judge | 1 |  | claude-haiku-5-5 | 3114 | end | 432 | 307 | 570 | 0 | 149 |  |
| 14 | C narrate refusal×1 | reward | c4/reward | 1 |  | claude-haiku-5-5 | 3321 | end | 970 | 364 | 0 | 0 | 15 |  |
| 15 | C narrate refusal×1 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：refusal |
| 16 | C narrate refusal×1 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 5066 | end | 1077 | 862 | 0 | 0 | 228 |  |
| 17 | D narrate hang×1 | judge | c5/judge | 1 |  | claude-haiku-5-5 | 2206 | end | 431 | 149 | 570 | 0 | 205 |  |
| 18 | D narrate hang×1 | reward | c5/reward | 1 |  | claude-haiku-5-5 | 3445 | end | 972 | 436 | 0 | 0 | 245 |  |
| 19 | D narrate hang×1 | reward | c5/reward | 2 |  | claude-haiku-5-5 | 3499 | end | 1034 | 501 | 0 | 0 | 145 |  |
| 20 | D narrate hang×1 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：hang |
| 21 | D narrate hang×1 | narrate | c5/text | 2 |  | claude-haiku-5-5 | 5418 | end | 1073 | 878 | 0 | 0 | 192 |  |
| 22 | E reward garbage×2 | judge | c6/judge | 1 |  | claude-haiku-5-5 | 4567 | end | 476 | 520 | 570 | 0 | 286 |  |
| 23 | E reward garbage×2 | reward | c6/reward | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：garbage |
| 24 | E reward garbage×2 | reward | c6/reward | 2 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：garbage |
| 25 | E reward garbage×2 | narrate | c6/text | 1 |  | claude-haiku-5-5 | 9021 | end | 1336 | 1654 | 0 | 0 | 358 |  |
| 26 | E reward garbage×2 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6853 | end | 1139 | 1194 | 583 | 0 | 366 |  |
| 27 | G 進行中關 AI | judge | c8/judge | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：hang |

## 觀察

- A：applied；judge 試了 2 次（network、ok）
- B：paused；judge failed（overloaded：（注入）服務忙碌。（HTTP 529））；試了 2 次；stepActions {"retry":null,"useRules":null,"reroll":"這一步不是擲骰，不能重擲。"}
- B 用規則：applied；judge byRules=true；骰 1/13 → fumble；之後又打了 2 次（reward、narrate）；正文 266 字
- B 日誌：skips=[]；roll={"skill":"智識","die":1,"mod":1,"dc":13,"result":"大失敗"}
- C：applied；text failed（refusal）；narrate 打了 1 次；正文 0 字；日誌 prose=["露：自由行動，大失敗（骰 4，合計 5，對 DC 13）。窗框突然鬆脫，整扇窗板砸向窗台，外頭的噪音引來了走廊另一頭的腳步聲。"]；hasText=false；skips=[]
- C stepActions(text)={"retry":null,"useRules":"正文在套用之後才寫：可以停止或重寫，不能用規則代替或重擲。","reroll":"正文在套用之後才寫：可以停止或重寫，不能用規則代替或重擲。"}
- C 重試：applied；正文 204 字
- D：applied；text done；試了 2 次（timeout、ok）；花 44.7 秒；正文 170 字
- E：applied；reward fallback（format：回應不是 JSON）；試了 2 次
- E：reward 沒有停下（fallback），直接 applied
- F：applied；請求 0 次；步驟 roll:done judge:fallback hint:done person:skipped reward:fallback relate:fallback text:fallback apply:done；日誌 prose=["露：自由行動，大失敗（骰 2，合計 3，對 DC 13）。"]
- G：cancelled；報告 14 → 14；狀態雜湊相同
- 注入：#4 judge network、#9 judge overloaded、#10 judge overloaded、#15 narrate refusal、#20 narrate hang、#23 reward garbage、#24 reward garbage、#27 judge hang
