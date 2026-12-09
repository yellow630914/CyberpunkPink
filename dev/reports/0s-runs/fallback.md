# 0s 退路與重試（故障注入）

自動產生（tests/real-ai；2026-12-09T12:39:06.338Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 32 | 22376 | 15526 | 0 | 0 | 10 | 0 | 102.8 | 0.0100 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| 暖身 | 6 | judge、reward、narrate | 6847 | 2 | 0.0018 |
| A judge network×1 | 6 | judge、reward、narrate、flavor_roster | 9709 | 1 | 0.0026 |
| B judge overloaded×2 | 5 | judge、reward、narrate | 4531 | 2 | 0.0013 |
| C narrate refusal×1 | 5 | judge、reward、narrate | 6863 | 1 | 0.0018 |
| D narrate hang×1 | 5 | judge、reward、narrate | 5949 | 1 | 0.0014 |
| E reward garbage×2 | 4 | judge、reward、narrate | 4003 | 2 | 0.0011 |
| G 進行中關 AI | 1 | judge | 0 | 1 | 0.0000 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 暖身 | judge | c1/judge | 1 |  | claude-haiku-5-5 | 738 |  | 0 | 0 | 0 | 0 | 0 | bad_request：請求不被接受（模型名稱、參數或請求大小有問題）（HTTP 400）。 output_config.format.schema: For 'object' type, 'additionalProperties' must be explicitly set to false |
| 2 | 暖身 | judge | c1/judge | 1 |  | claude-haiku-5-5 | 4458 | end | 910 | 694 | 0 | 0 | 253 |  |
| 3 | 暖身 | reward | c1/reward | 1 |  | claude-haiku-5-5 | 81 |  | 0 | 0 | 0 | 0 | 0 | bad_request：請求不被接受（模型名稱、參數或請求大小有問題）（HTTP 400）。 output_config.format.schema: For 'object' type, 'additionalProperties' must be explicitly set to false |
| 4 | 暖身 | reward | c1/reward | 1 |  | claude-haiku-5-5 | 4099 | end | 1047 | 677 | 0 | 0 | 145 |  |
| 5 | 暖身 | reward | c1/reward | 2 |  | claude-haiku-5-5 | 2905 | end | 1072 | 465 | 0 | 0 | 113 |  |
| 6 | 暖身 | narrate | c1/text | 1 |  | claude-haiku-5-5 | 5702 | end | 1149 | 833 | 0 | 0 | 305 |  |
| 7 | A judge network×1 | judge | c2/judge | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：network |
| 8 | A judge network×1 | judge | c2/judge | 2 |  | claude-haiku-5-5 | 2493 | end | 842 | 338 | 0 | 0 | 249 |  |
| 9 | A judge network×1 | reward | c2/reward | 1 |  | claude-haiku-5-5 | 4082 | end | 998 | 523 | 0 | 0 | 158 |  |
| 10 | A judge network×1 | reward | c2/reward | 2 |  | claude-haiku-5-5 | 3263 | end | 1072 | 518 | 0 | 0 | 145 |  |
| 11 | A judge network×1 | narrate | c2/text | 1 |  | claude-haiku-5-5 | 8705 | end | 1147 | 1407 | 0 | 0 | 377 |  |
| 12 | A judge network×1 | flavor_roster | / | 1 |  | claude-haiku-5-5 | 8387 | end | 1531 | 1333 | 0 | 0 | 356 |  |
| 13 | B judge overloaded×2 | judge | c3/judge | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：overloaded |
| 14 | B judge overloaded×2 | judge | c3/judge | 2 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：overloaded |
| 15 | B judge overloaded×2 | reward | c3/reward | 1 |  | claude-haiku-5-5 | 4238 | end | 775 | 506 | 0 | 0 | 84 |  |
| 16 | B judge overloaded×2 | reward | c3/reward | 2 |  | claude-haiku-5-5 | 2956 | end | 819 | 250 | 0 | 0 | 12 |  |
| 17 | B judge overloaded×2 | narrate | c3/text | 1 |  | claude-haiku-5-5 | 7878 | end | 900 | 1281 | 0 | 0 | 356 |  |
| 18 | C narrate refusal×1 | judge | c4/judge | 1 |  | claude-haiku-5-5 | 3360 | end | 839 | 477 | 0 | 0 | 206 |  |
| 19 | C narrate refusal×1 | reward | c4/reward | 1 |  | claude-haiku-5-5 | 3249 | end | 1040 | 535 | 0 | 0 | 127 |  |
| 20 | C narrate refusal×1 | reward | c4/reward | 2 |  | claude-haiku-5-5 | 4653 | end | 1114 | 713 | 0 | 0 | 99 |  |
| 21 | C narrate refusal×1 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：refusal |
| 22 | C narrate refusal×1 | narrate | c4/text | 1 |  | claude-haiku-5-5 | 6149 | end | 1150 | 995 | 0 | 0 | 218 |  |
| 23 | D narrate hang×1 | judge | c5/judge | 1 |  | claude-haiku-5-5 | 2260 | end | 838 | 306 | 0 | 0 | 177 |  |
| 24 | D narrate hang×1 | reward | c5/reward | 1 |  | claude-haiku-5-5 | 3056 | end | 912 | 484 | 0 | 0 | 181 |  |
| 25 | D narrate hang×1 | reward | c5/reward | 2 |  | claude-haiku-5-5 | 3477 | end | 1016 | 568 | 0 | 0 | 269 |  |
| 26 | D narrate hang×1 | narrate | c5/text | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：hang |
| 27 | D narrate hang×1 | narrate | c5/text | 2 |  | claude-haiku-5-5 | 4881 | end | 1059 | 766 | 0 | 0 | 208 |  |
| 28 | E reward garbage×2 | judge | c6/judge | 1 |  | claude-haiku-5-5 | 4087 | end | 883 | 646 | 0 | 0 | 268 |  |
| 29 | E reward garbage×2 | reward | c6/reward | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：garbage |
| 30 | E reward garbage×2 | reward | c6/reward | 2 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：garbage |
| 31 | E reward garbage×2 | narrate | c6/text | 1 |  | claude-haiku-5-5 | 7635 | end | 1263 | 1211 | 0 | 0 | 286 |  |
| 32 | G 進行中關 AI | judge | c8/judge | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：hang |

## 觀察

- A：applied；judge 試了 2 次（network、ok）
- B：paused；judge failed（overloaded：（注入）服務忙碌。（HTTP 529））；試了 2 次；stepActions {"retry":null,"useRules":null,"reroll":"這一步不是擲骰，不能重擲。"}
- B 用規則：applied；judge byRules=true；骰 1/13 → fumble；之後又打了 3 次（reward、reward、narrate）；正文 332 字
- B 日誌：skips=[]；roll={"skill":"智識","die":1,"mod":1,"dc":13,"result":"大失敗"}
- C：applied；text failed（refusal）；narrate 打了 1 次；正文 0 字；日誌 prose=["露：自由行動，大失敗（骰 4，合計 5，對 DC 13）。窗戶雖然開了，但鉸鏈鬆脫，半扇窗歪斜地掛在外面。風灌進來，樓下傳來有人抬頭的腳步聲，而那聲音停在了你的窗下。"]；hasText=false；skips=[]
- C stepActions(text)={"retry":null,"useRules":"正文在套用之後才寫：可以停止或重寫，不能用規則代替或重擲。","reroll":"正文在套用之後才寫：可以停止或重寫，不能用規則代替或重擲。"}
- C 重試：applied；正文 194 字
- D：applied；text done；試了 2 次（timeout、ok）；花 17.8 秒；正文 184 字
- E：applied；reward fallback（format：回應不是 JSON）；試了 2 次
- E：reward 沒有停下（fallback），直接 applied
- F：applied；請求 0 次；步驟 roll:done judge:fallback hint:done person:skipped reward:fallback relate:fallback text:fallback apply:done；日誌 prose=["露：自由行動，大失敗（骰 2，合計 3，對 DC 13）。"]
- G：cancelled；報告 14 → 14；狀態雜湊相同
- 【retry】［］行動：我在走廊上伸個懶腰，看看窗外的天色：judge（judge）失敗（bad_request：服務商不接受這個請求：請求不被接受（模型名稱、參數或請求大小有問題）（HTTP 400）。／output_config.format.schema: For 'object' type, 'additionalProperties' must be explicitly set to false），重試
- 【retry】［］行動：我在走廊上伸個懶腰，看看窗外的天色：reward（reward）失敗（bad_request：服務商不接受這個請求：請求不被接受（模型名稱、參數或請求大小有問題）（HTTP 400）。／output_config.format.schema: For 'object' type, 'additionalProperties' must be explicitly set to false），重試
- 【retry】［］行動：我在走廊上伸個懶腰，看看窗外的天色：reward 第 1 次 validation：驗證不過 reward.items[0].from：H14 每一筆都要有依據（source 與 quote） reward.items[1].from：H14 每一筆都要有依據（source 與 quote）
- 【retry】［］行動：我在走廊上伸個懶腰，看看窗外的天色：reward 第 2 次 validation：驗證不過 reward.items[0].from.source：只能是 degree、judgment、player
- 注入：#7 judge network、#13 judge overloaded、#14 judge overloaded、#21 narrate refusal、#26 narrate hang、#29 reward garbage、#30 reward garbage、#32 judge hang
