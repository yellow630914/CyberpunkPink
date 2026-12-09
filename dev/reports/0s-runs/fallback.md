# 0s 退路與重試（故障注入）

自動產生（tests/real-ai；2026-12-09T18:32:03.923Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 24 | 21022 | 9867 | 2850 | 0 | 8 | 0 | 74.5 | 0.0071 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| 暖身 | 3 | judge、reward、narrate | 6369 | 0 | 0.0013 |
| A judge network×1 | 4 | judge、reward、narrate | 6002 | 1 | 0.0011 |
| B judge overloaded×2 | 4 | judge、reward、narrate | 4882 | 2 | 0.0012 |
| C narrate refusal×1 | 4 | judge、reward、narrate | 6257 | 1 | 0.0013 |
| D narrate hang×1 | 4 | judge、reward、narrate | 6142 | 1 | 0.0012 |
| E reward garbage×2 | 4 | judge、reward、narrate | 4087 | 2 | 0.0010 |
| G 進行中關 AI | 1 | judge | 0 | 1 | 0.0000 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 暖身 | judge | c1/judge | 1 |  | claude-haiku-5-5 | 4162 | end | 454 | 543 | 570 | 0 | 180 |  |
| 2 | 暖身 | reward | c1/reward | 1 |  | claude-haiku-5-5 | 3005 | end | 2288 | 262 | 0 | 0 | 15 |  |
| 3 | 暖身 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 6520 | end | 1295 | 957 | 0 | 0 | 313 |  |
| 4 | A judge network×1 | judge | c2/judge | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：network |
| 5 | A judge network×1 | judge | c2/judge | 2 |  | claude-haiku-5-5 | 1686 | end | 435 | 162 | 570 | 0 | 207 |  |
| 6 | A judge network×1 | reward | c2/reward | 1 |  | claude-haiku-5-5 | 3597 | end | 2280 | 304 | 0 | 0 | 143 |  |
| 7 | A judge network×1 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 6266 | end | 1256 | 995 | 0 | 0 | 340 |  |
| 8 | B judge overloaded×2 | judge | c3/judge | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：overloaded |
| 9 | B judge overloaded×2 | judge | c3/judge | 2 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：overloaded |
| 10 | B judge overloaded×2 | reward | c3/reward | 1 |  | claude-haiku-5-5 | 3397 | end | 2093 | 277 | 0 | 0 | 15 |  |
| 11 | B judge overloaded×2 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 8930 | end | 1074 | 1438 | 0 | 0 | 305 |  |
| 12 | C narrate refusal×1 | judge | c4/judge | 1 |  | claude-haiku-5-5 | 3514 | end | 432 | 401 | 570 | 0 | 188 |  |
| 13 | C narrate refusal×1 | reward | c4/reward | 1 |  | claude-haiku-5-5 | 3155 | end | 2260 | 375 | 0 | 0 | 110 |  |
| 14 | C narrate refusal×1 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：refusal |
| 15 | C narrate refusal×1 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 6617 | end | 1226 | 993 | 0 | 0 | 227 |  |
| 16 | D narrate hang×1 | judge | c5/judge | 1 |  | claude-haiku-5-5 | 2082 | end | 431 | 167 | 570 | 0 | 223 |  |
| 17 | D narrate hang×1 | reward | c5/reward | 1 |  | claude-haiku-5-5 | 3139 | end | 2286 | 263 | 0 | 0 | 15 |  |
| 18 | D narrate hang×1 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：hang |
| 19 | D narrate hang×1 | narrate | c5/text | 2 |  | claude-haiku-5-5 | 7558 | end | 1289 | 1136 | 0 | 0 | 453 |  |
| 20 | E reward garbage×2 | judge | c6/judge | 1 |  | claude-haiku-5-5 | 3931 | end | 476 | 521 | 570 | 0 | 280 |  |
| 21 | E reward garbage×2 | reward | c6/reward | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：garbage |
| 22 | E reward garbage×2 | reward | c6/reward | 2 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：garbage |
| 23 | E reward garbage×2 | narrate | c6/text | 1 |  | claude-haiku-5-5 | 6908 | end | 1447 | 1073 | 0 | 0 | 431 |  |
| 24 | G 進行中關 AI | judge | c8/judge | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：hang |

## 觀察

- A：applied；judge 試了 2 次（network：（注入）連不到服務。、ok）
- B：paused；judge failed（overloaded：（注入）服務忙碌。（HTTP 529））；試了 2 次；stepActions {"retry":null,"useRules":null,"reroll":"這一步不是擲骰，不能重擲。"}
- B 用規則：applied；judge byRules=true；骰 1/13 → fumble；之後又打了 2 次（reward、narrate）；正文 283 字
- B 日誌：skips=[]；roll={"skill":"智識","die":1,"mod":1,"dc":13,"result":"大失敗"}
- C：applied；text failed（refusal）；narrate 打了 1 次；正文 0 字；日誌 prose=["露：自由行動，大失敗（骰 4，合計 5，對 DC 13）。窗框銹死卡住，露用力一拉，整扇玻璃發出刺耳的巨響，樓下巷口有人抬頭朝這邊看過來。"]；hasText=false；skips=[]
- C stepActions(text)={"retry":null,"useRules":"正文在套用之後才寫：可以停止或重寫，不能用規則代替或重擲。","reroll":"正文在套用之後才寫：可以停止或重寫，不能用規則代替或重擲。"}
- C 重試：applied；正文 205 字
- D：applied；text done；試了 2 次（timeout、ok）；花 42.9 秒；正文 432 字
- E：applied；reward fallback（format：回應不是 JSON）；試了 2 次
- E：reward 沒有停下（fallback），直接 applied
- F：applied；請求 0 次；步驟 roll:done judge:fallback hint:done person:skipped reward:fallback relate:fallback text:fallback apply:done；日誌 prose=["露：自由行動，大失敗（骰 2，合計 3，對 DC 13）。"]
- G：cancelled；報告 13 → 13；狀態雜湊相同
- 注入：#4 judge network、#8 judge overloaded、#9 judge overloaded、#14 narrate refusal、#18 narrate hang、#21 reward garbage、#22 reward garbage、#24 judge hang
