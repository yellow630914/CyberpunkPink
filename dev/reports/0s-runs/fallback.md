# 0s 退路與重試（故障注入）

自動產生（tests/real-ai；2026-12-09T14:49:40.345Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 26 | 21517 | 10492 | 4003 | 0 | 8 | 0 | 75.7 | 0.0074 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| 暖身 | 3 | judge、reward、narrate | 6385 | 0 | 0.0013 |
| A judge network×1 | 5 | judge、reward、narrate | 7043 | 1 | 0.0013 |
| B judge overloaded×2 | 4 | judge、reward、narrate | 4821 | 2 | 0.0012 |
| C narrate refusal×1 | 4 | judge、reward、narrate | 5993 | 1 | 0.0012 |
| D narrate hang×1 | 4 | judge、reward、narrate | 5528 | 1 | 0.0010 |
| E reward garbage×2 | 5 | judge、reward、narrate、flavor_roster | 6242 | 2 | 0.0014 |
| G 進行中關 AI | 1 | judge | 0 | 1 | 0.0000 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 暖身 | judge | c1/judge | 1 |  | claude-haiku-5-5 | 4825 | end | 454 | 572 | 570 | 0 | 168 |  |
| 2 | 暖身 | reward | c1/reward | 1 |  | claude-haiku-5-5 | 4257 | end | 2314 | 490 | 0 | 0 | 15 |  |
| 3 | 暖身 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 4824 | end | 1147 | 838 | 0 | 0 | 202 |  |
| 4 | A judge network×1 | judge | c2/judge | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：network |
| 5 | A judge network×1 | judge | c2/judge | 2 |  | claude-haiku-5-5 | 2099 | end | 435 | 167 | 570 | 0 | 208 |  |
| 6 | A judge network×1 | judge | c2/judge | 1 |  | claude-haiku-5-5 | 2119 | end | 470 | 175 | 570 | 0 | 213 |  |
| 7 | A judge network×1 | reward | c2/reward | 1 |  | claude-haiku-5-5 | 3613 | end | 2240 | 593 | 0 | 0 | 271 |  |
| 8 | A judge network×1 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 4627 | end | 1109 | 714 | 0 | 0 | 277 |  |
| 9 | B judge overloaded×2 | judge | c3/judge | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：overloaded |
| 10 | B judge overloaded×2 | judge | c3/judge | 2 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：overloaded |
| 11 | B judge overloaded×2 | reward | c3/reward | 1 |  | claude-haiku-5-5 | 2676 | end | 2093 | 197 | 0 | 0 | 15 |  |
| 12 | B judge overloaded×2 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 9408 | end | 890 | 1641 | 0 | 0 | 332 |  |
| 13 | C narrate refusal×1 | judge | c4/judge | 1 |  | claude-haiku-5-5 | 3844 | end | 432 | 530 | 570 | 0 | 178 |  |
| 14 | C narrate refusal×1 | reward | c4/reward | 1 |  | claude-haiku-5-5 | 2446 | end | 2262 | 257 | 0 | 0 | 104 |  |
| 15 | C narrate refusal×1 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：refusal |
| 16 | C narrate refusal×1 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 5555 | end | 1091 | 851 | 0 | 0 | 179 |  |
| 17 | D narrate hang×1 | judge | c5/judge | 1 |  | claude-haiku-5-5 | 2118 | end | 431 | 148 | 570 | 0 | 202 |  |
| 18 | D narrate hang×1 | reward | c5/reward | 1 |  | claude-haiku-5-5 | 2879 | end | 2248 | 398 | 0 | 0 | 168 |  |
| 19 | D narrate hang×1 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：hang |
| 20 | D narrate hang×1 | narrate | c5/text | 2 |  | claude-haiku-5-5 | 4223 | end | 1106 | 627 | 0 | 0 | 218 |  |
| 21 | E reward garbage×2 | judge | c6/judge | 1 |  | claude-haiku-5-5 | 2456 | end | 476 | 195 | 570 | 0 | 229 |  |
| 22 | E reward garbage×2 | reward | c6/reward | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：garbage |
| 23 | E reward garbage×2 | reward | c6/reward | 2 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：garbage |
| 24 | E reward garbage×2 | narrate | c6/text | 1 |  | claude-haiku-5-5 | 7122 | end | 1180 | 1090 | 0 | 0 | 470 |  |
| 25 | E reward garbage×2 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 6608 | end | 1139 | 1009 | 583 | 0 | 318 |  |
| 26 | G 進行中關 AI | judge | c8/judge | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：hang |

## 觀察

- A：paused；judge 試了 2 次（network：（注入）連不到服務。、validation：驗證不過 judgment.skill：沒有 "none" 這項基本功）
- B：paused；judge failed（overloaded：（注入）服務忙碌。（HTTP 529））；試了 2 次；stepActions {"retry":null,"useRules":null,"reroll":"這一步不是擲骰，不能重擲。"}
- B 用規則：applied；judge byRules=true；骰 1/13 → fumble；之後又打了 2 次（reward、narrate）；正文 308 字
- B 日誌：skips=[]；roll={"skill":"智識","die":1,"mod":1,"dc":13,"result":"大失敗"}
- C：applied；text failed（refusal）；narrate 打了 1 次；正文 0 字；日誌 prose=["露：自由行動，大失敗（骰 4，合計 5，對 DC 13）。窗框卡死，你用力一拉，整扇窗發出刺耳的巨響，樓下有人探頭張望，屋裡的灰塵也跟著揚了一身。"]；hasText=false；skips=[]
- C stepActions(text)={"retry":null,"useRules":"正文在套用之後才寫：可以停止或重寫，不能用規則代替或重擲。","reroll":"正文在套用之後才寫：可以停止或重寫，不能用規則代替或重擲。"}
- C 重試：applied；正文 155 字
- D：applied；text done；試了 2 次（timeout、ok）；花 39.3 秒；正文 196 字
- E：applied；reward fallback（format：回應不是 JSON）；試了 2 次
- E：reward 沒有停下（fallback），直接 applied
- F：applied；請求 0 次；步驟 roll:done judge:fallback hint:done person:skipped reward:fallback relate:fallback text:fallback apply:done；日誌 prose=["露：自由行動，大失敗（骰 2，合計 3，對 DC 13）。"]
- G：cancelled；報告 14 → 14；狀態雜湊相同
- 【note】［］A：網路錯誤後的自動重試又驗證不過，停下等玩家
- 【retry】［］A：judge（judge）失敗（validation：驗證不過／judgment.skill：沒有 "none" 這項基本功），重試
- 注入：#4 judge network、#9 judge overloaded、#10 judge overloaded、#15 narrate refusal、#19 narrate hang、#22 reward garbage、#23 reward garbage、#26 judge hang
