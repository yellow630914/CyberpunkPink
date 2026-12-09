# 0s 退路與重試（故障注入）

自動產生（tests/real-ai；2026-12-09T12:52:22.920Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 24 | 11712 | 8165 | 2280 | 0 | 10 | 0 | 71.0 | 0.0053 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| 暖身 | 3 | judge、reward、narrate | 4552 | 0 | 0.0010 |
| A judge network×1 | 2 | judge | 0 | 2 | 0.0000 |
| B judge overloaded×2 | 5 | judge、reward、narrate | 4907 | 2 | 0.0014 |
| C narrate refusal×1 | 5 | judge、reward、narrate | 4815 | 2 | 0.0011 |
| D narrate hang×1 | 4 | judge、reward、narrate | 4575 | 1 | 0.0010 |
| E reward garbage×2 | 4 | judge、reward、narrate | 3308 | 2 | 0.0007 |
| G 進行中關 AI | 1 | judge | 0 | 1 | 0.0000 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 暖身 | judge | c1/judge | 1 |  | claude-haiku-5-5 | 4368 | end | 454 | 549 | 570 | 0 | 203 |  |
| 2 | 暖身 | reward | c1/reward | 1 |  | claude-haiku-5-5 | 3079 | end | 998 | 257 | 0 | 0 | 15 |  |
| 3 | 暖身 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 3671 | end | 1109 | 615 | 0 | 0 | 108 |  |
| 4 | A judge network×1 | judge | c2/judge | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：network |
| 5 | A judge network×1 | judge | c2/judge | 2 |  | claude-haiku-5-5 | 4013 |  | 0 | 0 | 0 | 0 | 0 | network：串流中斷：沒有收到結束的事件。  |
| 6 | B judge overloaded×2 | judge | c2/judge | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：overloaded |
| 7 | B judge overloaded×2 | judge | c2/judge | 2 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：overloaded |
| 8 | B judge overloaded×2 | reward | c2/reward | 1 |  | claude-haiku-5-5 | 3336 | end | 813 | 602 | 0 | 0 | 204 |  |
| 9 | B judge overloaded×2 | reward | c2/reward | 2 |  | claude-haiku-5-5 | 3938 | end | 875 | 680 | 0 | 0 | 154 |  |
| 10 | B judge overloaded×2 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 7087 | end | 898 | 1039 | 0 | 0 | 311 |  |
| 11 | C narrate refusal×1 | judge | c3/judge | 1 |  | claude-haiku-5-5 | 3875 | end | 432 | 459 | 570 | 0 | 181 |  |
| 12 | C narrate refusal×1 | reward | c3/reward | 1 |  | claude-haiku-5-5 | 3642 | end | 990 | 353 | 0 | 0 | 15 |  |
| 13 | C narrate refusal×1 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：refusal |
| 14 | C narrate refusal×1 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 6140 |  | 0 | 0 | 0 | 0 | 0 | network：串流中斷：沒有收到結束的事件。  |
| 15 | C narrate refusal×1 | narrate | c3/text | 2 |  | claude-haiku-5-5 | 6397 | end | 1060 | 951 | 0 | 0 | 268 |  |
| 16 | D narrate hang×1 | judge | c4/judge | 1 |  | claude-haiku-5-5 | 3517 | end | 432 | 373 | 570 | 0 | 154 |  |
| 17 | D narrate hang×1 | reward | c4/reward | 1 |  | claude-haiku-5-5 | 3359 | end | 962 | 201 | 0 | 0 | 15 |  |
| 18 | D narrate hang×1 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：hang |
| 19 | D narrate hang×1 | narrate | c4/text | 2 |  | claude-haiku-5-5 | 6148 | end | 1069 | 968 | 0 | 0 | 342 |  |
| 20 | E reward garbage×2 | judge | c5/judge | 1 |  | claude-haiku-5-5 | 2202 | end | 475 | 180 | 570 | 0 | 227 |  |
| 21 | E reward garbage×2 | reward | c5/reward | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：garbage |
| 22 | E reward garbage×2 | reward | c5/reward | 2 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：garbage |
| 23 | E reward garbage×2 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 6224 | end | 1145 | 938 | 0 | 0 | 237 |  |
| 24 | G 進行中關 AI | judge | c7/judge | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：hang |

## 觀察

- A：paused；judge 試了 2 次（network、timeout）
- B：paused；judge failed（overloaded：（注入）服務忙碌。（HTTP 529））；試了 2 次；stepActions {"retry":null,"useRules":null,"reroll":"這一步不是擲骰，不能重擲。"}
- B 用規則：applied；judge byRules=true；骰 17/13 → critical；之後又打了 3 次（reward、reward、narrate）；正文 287 字
- B 日誌：skips=[]；roll={"skill":"智識","die":17,"mod":1,"dc":13,"result":"大成功"}
- C：applied；text failed（refusal）；narrate 打了 1 次；正文 0 字；日誌 prose=["露：自由行動，大失敗（骰 1，合計 2，對 DC 13）。窗框卡住又被用力過猛扯歪，整片窗板猛地彈回窗台，震落了桌上的紙張，露得花一段時間才把窗扇重新撬開。"]；hasText=false；skips=[]
- C stepActions(text)={"retry":null,"useRules":"正文在套用之後才寫：可以停止或重寫，不能用規則代替或重擲。","reroll":"正文在套用之後才寫：可以停止或重寫，不能用規則代替或重擲。"}
- C 重試：applied；正文 246 字
- D：applied；text done；試了 2 次（timeout、ok）；花 17.1 秒；正文 331 字
- E：applied；reward fallback（format：回應不是 JSON）；試了 2 次
- E：reward 沒有停下（fallback），直接 applied
- F：applied；請求 0 次；步驟 roll:done judge:fallback hint:done person:skipped reward:fallback relate:fallback text:fallback apply:done；日誌 prose=["露：自由行動，大失敗（骰 6，合計 7，對 DC 13）。"]
- G：cancelled；報告 12 → 12；狀態雜湊相同
- 注入：#4 judge network、#6 judge overloaded、#7 judge overloaded、#13 narrate refusal、#18 narrate hang、#21 reward garbage、#22 reward garbage、#24 judge hang
