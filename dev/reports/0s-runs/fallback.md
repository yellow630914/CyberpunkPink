# 0s 退路與重試（故障注入）

自動產生（tests/real-ai；2026-12-09T16:29:54.626Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 27 | 22307 | 11017 | 4016 | 0 | 9 | 0 | 84.6 | 0.0078 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| 暖身 | 3 | judge、reward、narrate | 5936 | 0 | 0.0011 |
| A judge network×1 | 5 | judge、reward、narrate、flavor_roster | 8662 | 1 | 0.0018 |
| B judge overloaded×2 | 4 | judge、reward、narrate | 4139 | 2 | 0.0009 |
| C narrate refusal×1 | 4 | judge、reward、narrate | 6065 | 1 | 0.0012 |
| D narrate hang×1 | 4 | judge、reward、narrate | 6331 | 1 | 0.0013 |
| E reward garbage×2 | 6 | judge、reward、narrate、flavor_roster | 6207 | 3 | 0.0014 |
| G 進行中關 AI | 1 | judge | 0 | 1 | 0.0000 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 暖身 | judge | c1/judge | 1 |  | claude-haiku-5-5 | 4671 | end | 454 | 568 | 570 | 0 | 179 |  |
| 2 | 暖身 | reward | c1/reward | 1 |  | claude-haiku-5-5 | 1709 | end | 2292 | 100 | 0 | 0 | 15 |  |
| 3 | 暖身 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 4503 | end | 1125 | 827 | 0 | 0 | 157 |  |
| 4 | A judge network×1 | judge | c2/judge | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：network |
| 5 | A judge network×1 | judge | c2/judge | 2 |  | claude-haiku-5-5 | 2031 | end | 435 | 198 | 570 | 0 | 234 |  |
| 6 | A judge network×1 | reward | c2/reward | 1 |  | claude-haiku-5-5 | 3109 | end | 2238 | 339 | 0 | 0 | 15 |  |
| 7 | A judge network×1 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 5946 | end | 1069 | 953 | 0 | 0 | 294 |  |
| 8 | A judge network×1 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 7170 | end | 1139 | 1138 | 583 | 0 | 336 |  |
| 9 | B judge overloaded×2 | judge | c3/judge | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：overloaded |
| 10 | B judge overloaded×2 | judge | c3/judge | 2 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：overloaded |
| 11 | B judge overloaded×2 | reward | c3/reward | 1 |  | claude-haiku-5-5 | 2337 | end | 2093 | 200 | 0 | 0 | 15 |  |
| 12 | B judge overloaded×2 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 5510 | end | 890 | 956 | 0 | 0 | 172 |  |
| 13 | C narrate refusal×1 | judge | c4/judge | 1 |  | claude-haiku-5-5 | 4262 | end | 432 | 436 | 570 | 0 | 175 |  |
| 14 | C narrate refusal×1 | reward | c4/reward | 1 |  | claude-haiku-5-5 | 2638 | end | 2310 | 187 | 0 | 0 | 15 |  |
| 15 | C narrate refusal×1 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：refusal |
| 16 | C narrate refusal×1 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 6354 | end | 1139 | 991 | 0 | 0 | 301 |  |
| 17 | D narrate hang×1 | judge | c5/judge | 1 |  | claude-haiku-5-5 | 2881 | end | 431 | 181 | 570 | 0 | 233 |  |
| 18 | D narrate hang×1 | reward | c5/reward | 1 |  | claude-haiku-5-5 | 3807 | end | 2314 | 374 | 0 | 0 | 200 |  |
| 19 | D narrate hang×1 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：hang |
| 20 | D narrate hang×1 | narrate | c5/text | 2 |  | claude-haiku-5-5 | 8866 | end | 1154 | 1307 | 0 | 0 | 531 |  |
| 21 | E reward garbage×2 | judge | c6/judge | 1 |  | claude-haiku-5-5 | 4289 | end | 476 | 598 | 570 | 0 | 215 |  |
| 22 | E reward garbage×2 | reward | c6/reward | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：garbage |
| 23 | E reward garbage×2 | reward | c6/reward | 2 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：garbage |
| 24 | E reward garbage×2 | narrate | c6/text | 1 |  | claude-haiku-5-5 | 7259 | end | 1152 | 1126 | 0 | 0 | 462 |  |
| 25 | E reward garbage×2 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 4879 | end | 1164 | 538 | 583 | 0 | 467 |  |
| 26 | E reward garbage×2 | flavor_roster | / | 2 |  | claude-haiku-5-5 | 2402 |  | 0 | 0 | 0 | 0 | 0 | network：串流中斷：沒有收到結束的事件。  |
| 27 | G 進行中關 AI | judge | c8/judge | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：hang |

## 觀察

- A：applied；judge 試了 2 次（network：（注入）連不到服務。、ok）
- B：paused；judge failed（overloaded：（注入）服務忙碌。（HTTP 529））；試了 2 次；stepActions {"retry":null,"useRules":null,"reroll":"這一步不是擲骰，不能重擲。"}
- B 用規則：applied；judge byRules=true；骰 1/13 → fumble；之後又打了 2 次（reward、narrate）；正文 148 字
- B 日誌：skips=[]；roll={"skill":"智識","die":1,"mod":1,"dc":13,"result":"大失敗"}
- C：applied；text failed（refusal）；narrate 打了 1 次；正文 0 字；日誌 prose=["露：自由行動，大失敗（骰 4，合計 5，對 DC 13）。窗框鏽死卡住，她用力一拉，整片玻璃連同積灰一起晃落，灰塵撲了她滿臉，嗆得咳個不停，房間裡的空氣反而更悶了。"]；hasText=false；skips=[]
- C stepActions(text)={"retry":null,"useRules":"正文在套用之後才寫：可以停止或重寫，不能用規則代替或重擲。","reroll":"正文在套用之後才寫：可以停止或重寫，不能用規則代替或重擲。"}
- C 重試：applied；正文 287 字
- D：applied；text done；試了 2 次（timeout、ok）；花 45.7 秒；正文 509 字
- E：applied；reward fallback（format：回應不是 JSON）；試了 2 次
- E：reward 沒有停下（fallback），直接 applied
- F：applied；請求 0 次；步驟 roll:done judge:fallback hint:done person:skipped reward:fallback relate:fallback text:fallback apply:done；日誌 prose=["露：自由行動，大失敗（骰 2，合計 3，對 DC 13）。"]
- G：cancelled；報告 14 → 14；狀態雜湊相同
- 注入：#4 judge network、#9 judge overloaded、#10 judge overloaded、#15 narrate refusal、#19 narrate hang、#22 reward garbage、#23 reward garbage、#27 judge hang
