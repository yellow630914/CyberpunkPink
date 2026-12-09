# 0s 退路與重試（故障注入）

自動產生（tests/real-ai；2026-12-09T14:39:30.940Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 22 | 16578 | 7939 | 2850 | 0 | 8 | 0 | 60.4 | 0.0057 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| 暖身 | 3 | judge、reward、narrate | 6103 | 0 | 0.0012 |
| A judge network×1 | 2 | judge | 1192 | 1 | 0.0001 |
| B judge overloaded×2 | 4 | judge、reward、narrate | 4590 | 2 | 0.0011 |
| C narrate refusal×1 | 4 | judge、reward、narrate | 5955 | 1 | 0.0012 |
| D narrate hang×1 | 4 | judge、reward、narrate | 5864 | 1 | 0.0011 |
| E reward garbage×2 | 4 | judge、reward、narrate | 3663 | 2 | 0.0009 |
| G 進行中關 AI | 1 | judge | 0 | 1 | 0.0000 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 暖身 | judge | c1/judge | 1 |  | claude-haiku-5-5 | 3863 | end | 454 | 542 | 570 | 0 | 230 |  |
| 2 | 暖身 | reward | c1/reward | 1 |  | claude-haiku-5-5 | 1697 | end | 2336 | 139 | 0 | 0 | 15 |  |
| 3 | 暖身 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 5699 | end | 1169 | 893 | 0 | 0 | 343 |  |
| 4 | A judge network×1 | judge | c2/judge | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：network |
| 5 | A judge network×1 | judge | c2/judge | 2 |  | claude-haiku-5-5 | 1831 | end | 435 | 187 | 570 | 0 | 223 |  |
| 6 | B judge overloaded×2 | judge | c2/judge | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：overloaded |
| 7 | B judge overloaded×2 | judge | c2/judge | 2 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：overloaded |
| 8 | B judge overloaded×2 | reward | c2/reward | 1 |  | claude-haiku-5-5 | 2661 | end | 2091 | 390 | 0 | 0 | 208 |  |
| 9 | B judge overloaded×2 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 8406 | end | 951 | 1158 | 0 | 0 | 463 |  |
| 10 | C narrate refusal×1 | judge | c3/judge | 1 |  | claude-haiku-5-5 | 3506 | end | 432 | 358 | 570 | 0 | 162 |  |
| 11 | C narrate refusal×1 | reward | c3/reward | 1 |  | claude-haiku-5-5 | 3256 | end | 2272 | 333 | 0 | 0 | 103 |  |
| 12 | C narrate refusal×1 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：refusal |
| 13 | C narrate refusal×1 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 5948 | end | 1064 | 926 | 0 | 0 | 265 |  |
| 14 | D narrate hang×1 | judge | c4/judge | 1 |  | claude-haiku-5-5 | 3743 | end | 432 | 482 | 570 | 0 | 157 |  |
| 15 | D narrate hang×1 | reward | c4/reward | 1 |  | claude-haiku-5-5 | 3517 | end | 2242 | 237 | 0 | 0 | 106 |  |
| 16 | D narrate hang×1 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：hang |
| 17 | D narrate hang×1 | narrate | c4/text | 2 |  | claude-haiku-5-5 | 5133 | end | 1096 | 805 | 0 | 0 | 181 |  |
| 18 | E reward garbage×2 | judge | c5/judge | 1 |  | claude-haiku-5-5 | 3685 | end | 475 | 370 | 570 | 0 | 212 |  |
| 19 | E reward garbage×2 | reward | c5/reward | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：garbage |
| 20 | E reward garbage×2 | reward | c5/reward | 2 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：garbage |
| 21 | E reward garbage×2 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 7458 | end | 1129 | 1119 | 0 | 0 | 387 |  |
| 22 | G 進行中關 AI | judge | c7/judge | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：hang |

## 觀察

- A：paused；judge 試了 2 次（network、validation）
- B：paused；judge failed（overloaded：（注入）服務忙碌。（HTTP 529））；試了 2 次；stepActions {"retry":null,"useRules":null,"reroll":"這一步不是擲骰，不能重擲。"}
- B 用規則：applied；judge byRules=true；骰 17/13 → critical；之後又打了 2 次（reward、narrate）；正文 439 字
- B 日誌：skips=[]；roll={"skill":"智識","die":17,"mod":1,"dc":13,"result":"大成功"}
- C：applied；text failed（refusal）；narrate 打了 1 次；正文 0 字；日誌 prose=["露：自由行動，大失敗（骰 1，合計 2，對 DC 13）。窗框卡住又猛然彈開，窗扇撞上旁邊的架子，震倒一排罐子，發出很大的聲響，樓下傳來有人敲牆的回應。"]；hasText=false；skips=[]
- C stepActions(text)={"retry":null,"useRules":"正文在套用之後才寫：可以停止或重寫，不能用規則代替或重擲。","reroll":"正文在套用之後才寫：可以停止或重寫，不能用規則代替或重擲。"}
- C 重試：applied；正文 243 字
- D：applied；text done；試了 2 次（timeout、ok）；花 42.5 秒；正文 159 字
- E：applied；reward fallback（format：回應不是 JSON）；試了 2 次
- E：reward 沒有停下（fallback），直接 applied
- F：applied；請求 0 次；步驟 roll:done judge:fallback hint:done person:skipped reward:fallback relate:fallback text:fallback apply:done；日誌 prose=["露：自由行動，大失敗（骰 6，合計 7，對 DC 13）。"]
- G：cancelled；報告 12 → 12；狀態雜湊相同
- 注入：#4 judge network、#6 judge overloaded、#7 judge overloaded、#12 narrate refusal、#16 narrate hang、#19 reward garbage、#20 reward garbage、#22 judge hang
