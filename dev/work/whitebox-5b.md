# 白箱第 5b 批：npcs、lewd、scene、contract、opinion、curtain

範圍與做法見 `dev/work/whitebox-plan.md` 第 5 批；起點是 `dev/reports/whitebox/coverage-0.md`。六個資料夾在 `engine/src/features/` 下都是這個名字。測試都在 `engine/tests/whitebox/wb5b-*.whitebox.test.ts`，每條測試的名字寫它測的規格（文件與節）。這一批只加測試，沒有改引擎。

## 覆蓋率（分支，限定這六個資料夾）

| 範圍 | 前 | 後 |
|---|---|---|
| contract | 87.9% | 90.8% |
| curtain | 86.2% | 87.5% |
| lewd | 92.1% | 96.9% |
| npcs | 87.4% | 87.6% |
| opinion | 85.8% | 89.1% |
| scene | 88.2% | 90.1% |
| 合計 | 87.4% | 89.1% |

（前後是同一組相關測試量的，數字和 coverage-0.md 的全套數字不同。述句 93.1%→94.3%、函式 96.7%→97.0%、行 98.5%→99.0%。沒走到的分支 2954→2553。）

## 補的測試（120 條）

| 檔 | 條數 | 內容 |
|---|---|---|
| `wb5b-scene-skills` | 27 | 夜課技能的效果、有回合數的效果、被動多的四個鍵、反應／說話／主動／姿態／道具的讀法；場景的條件（`scene_*`）的格式與判斷；揭露與落款的小工具 |
| `wb5b-contract` | 22 | 持約人寫成 id；`contract_term`、`order_state`、`contract_relation` 做不成時的原因與格式；條件 `contract` 的持約人那一面與 `order_pending`；讀存檔、宵禁的時間 |
| `wb5b-curtain` | 20 | 讀存檔；落幕之後補演、喊停、付清、簽檔期、記帳的擋法；還款與買回；不在地圖上的畫面；表與文化的小工具 |
| `wb5b-lewd` | 17 | 建角第 5 步的出身傾向、豔名、生命軌跡、自己挑的性癖、橋參數；出身資料多的兩欄的格式 |
| `wb5b-opinion` | 15 | 戰役效果、修正、反應、被動的一句說明；招、被動、反應、開場的格式 |
| `wb5b-scene-model` | 12 | 成人場景的骰（讀、文字、擲、範圍、升級）；性經歷的紀錄、最喜歡的人、多人與單人 |
| `wb5b-npcs` | 7 | 設施的營業時間字與「現在沒開」；關係標籤的確認與自己改的錯誤路徑 |

## 新不變式（4159～4184）

1. （不變式 4159）**建角第 5 步：出身的軸是「至少這一級」、不降；標籤是「有」且不降級；查不到的標籤、內容篩選關掉的不記、寫一句；生命軌跡加到上限為止；自己挑的性癖照 latent 記；出身的豔名區查不到時不算、寫一句**（CHARACTER 5.5 節；LEWD_SYSTEM 1.1 節、第 5 節；M4-creation-lifepath） 測試：`tests/whitebox/wb5b-lewd.whitebox.test.ts` W5b-1
2. （不變式 4160）**橋參數的微調：不認得的參數、不是整數的值寫進提醒；同一項相加後夾在 0～100；別人的鍵原樣留著；還沒有橋的從 default_bridge 起算；無橋的人略過**（CHARACTER 5.5 節；LEWD_SYSTEM 第 1 節） 測試：`tests/whitebox/wb5b-lewd.whitebox.test.ts` W5b-2
3. （不變式 4161）**出身資料的 tendency 與 fame 的壞寫法都列出**（DATA 第 8 節；M4-creation-lifepath） 測試：`tests/whitebox/wb5b-lewd.whitebox.test.ts` W5b-3
4. （不變式 4162）**持約人寫成 id 時照種類解出來（街頭勢力是 gang、其他勢力是 corp、人物是 person）；查不到的是格式錯誤；bridge_right 同一個持約人、同一級、同一個來源只記一筆**（M7-engine-H BO10；M4-contract） 測試：`tests/whitebox/wb5b-contract.whitebox.test.ts` W5b-4
5. （不變式 4163）**`contract_term` 做不成時落空、寫原因、狀態不動；同一條規矩不重複加；格式錯誤都擋**（M7-engine-H BN15；LEWD_SYSTEM 7.5 節） 測試：`tests/whitebox/wb5b-contract.whitebox.test.ts` W5b-5
6. （不變式 4164）**`order_state` 做不成時落空、寫原因；「主角非自願」關著時差事與工作以外的不能強制；now 只拉得回了結不到 24 小時的指令；格式錯誤都擋**（M7-engine-H BN15；M7-engine-I BR3；LEWD_SYSTEM 7.3 節） 測試：`tests/whitebox/wb5b-contract.whitebox.test.ts` W5b-6
7. （不變式 4165）**`contract_relation` 做不成時落空、寫原因；格式錯誤都擋**（M7-engine-H BN15；LEWD_SYSTEM 7.5 節） 測試：`tests/whitebox/wb5b-contract.whitebox.test.ts` W5b-7
8. （不變式 4166）**條件 `contract`：持約人那一面要 npc、type、holder_kind 都對得上才成立；被約的那一面勢力持約人寫了 npc 就不成立；`order_pending` 照種類；格式錯誤都擋**（M4-contract「條件」；M4-contract-holder） 測試：`tests/whitebox/wb5b-contract.whitebox.test.ts` W5b-8
9. （不變式 4167）**讀存檔時 `state.ext.curtain` 寫好的整份讀得回來；形狀不對的整筆丟掉、壞掉的小欄位丟掉或用預設，不丟錯**（CYBERSPACE 8.8 節；DATA 第 5 節） 測試：`tests/whitebox/wb5b-curtain.whitebox.test.ts` W5b-9
10. （不變式 4168）**落幕之後：沒有落幕時每一條路都說「現在沒有落幕之後等著處理的事。」；補演開演後不能喊停、不能再開；付清、簽檔期、記帳做不成時原因一句話；記帳的上限看會員的席次**（CYBERSPACE 8.8 節；M4-curtain-fall；B042） 測試：`tests/whitebox/wb5b-curtain.whitebox.test.ts` W5b-10
11. （不變式 4169）**還款與買回母帶做不成時原因一句話；還清之後欠款整筆拿掉；買回之後標成買回**（CYBERSPACE 8.8 節；M4 收尾修正批） 測試：`tests/whitebox/wb5b-curtain.whitebox.test.ts` W5b-11
12. （不變式 4170）**簾後館的畫面：沒有一趟或已經結算是 null；人不在地圖上時近處能做的、包場、化妝室都沒有；加演的幕從 1 數起**（M4-curtain-run；M5-live-houses） 測試：`tests/whitebox/wb5b-curtain.whitebox.test.ts` W5b-12
13. （不變式 4171）**表與文化的小工具：表的種類不對時是 null；照等級換數字含巢狀；文化照擲出來的位置分配；加演的等級照 encore.grades、最高 V 級；不是簾後館開的不答**（CYBERSPACE 8.8 節；dev/adr/0019 P58） 測試：`tests/whitebox/wb5b-curtain.whitebox.test.ts` W5b-13
14. （不變式 4172）**輿論戰效果的一句說明：每一種照欄位組句；沒有東西給玩家看的是 null；戰役外的效果不認得或寫壞時退回通用的一句**（dev/adr/0022；M6 收尾修正批庚 2） 測試：`tests/whitebox/wb5b-opinion.whitebox.test.ts` W5b-14
15. （不變式 4173）**修正、反應、被動的一句說明；反應要什麼：條件不成立時寫條件的說明，沒有說明或丟錯時寫通用的一句**（dev/adr/0022；M6 收尾修正批庚 2） 測試：`tests/whitebox/wb5b-opinion.whitebox.test.ts` W5b-15
16. （不變式 4174）**招、被動、反應、開場的壞寫法都列出；只能用在特定觸發點的反應寫在別處也擋**（dev/adr/0022；OPINION 第 4、5 節） 測試：`tests/whitebox/wb5b-opinion.whitebox.test.ts` W5b-16
17. （不變式 4175）**夜課技能的效果與有回合數的效果的壞寫法都列出；讀的時候只留認得的、壞的略過；scene.use 沒寫或不認得當 link**（dev/adr/0050；AUDIT-skills AUD-S8） 測試：`tests/whitebox/wb5b-scene-skills.whitebox.test.ts` W5b-17
18. （不變式 4176）**被動的 on、part_bonus、talk_link、focus 與 when 的壞寫法都列出；讀 on 時不認得的觸發略過、when 壞掉當沒寫**（M7-night-skills NK4、NK5） 測試：`tests/whitebox/wb5b-scene-skills.whitebox.test.ts` W5b-18
19. （不變式 4177）**反應、說話、主動、姿態、道具的讀法：每一種用法只收自己的鍵、壞的擋、沒寫的用預設**（dev/adr/0050；AUDIT-skills AUD-S3、S7、S9） 測試：`tests/whitebox/wb5b-scene-skills.whitebox.test.ts` W5b-19
20. （不變式 4178）**場景的條件（`scene_*`）：壞寫法都擋；all／any／not 照樹算；NPC 看的身分與主動權是反過來的；退場與不在場的對象不算；外觀與獸化沒人登記時不成立**（M7-night-skills NK4；M7-skill-mech-a NL1-3） 測試：`tests/whitebox/wb5b-scene-skills.whitebox.test.ts` W5b-20
21. （不變式 4179）**感載的三段、最敏感的部位、落款：上限 0 當還遠；一樣高取前面的；落款缺 by 或 fit 是 null**（M7-night-skills NK9；AUDIT-skills S7） 測試：`tests/whitebox/wb5b-scene-skills.whitebox.test.ts` W5b-21
22. （不變式 4180）**成人場景的骰：讀法的範圍（1～20 顆、2～100 面）、壞的是 null；文字、擲、範圍裡負的組扣掉；升級照階梯、已經最高不升、固定值不動**（LEWD_SYSTEM 3.4 節；M7-small-1 IN2；dev/adr/0057 第一節） 測試：`tests/whitebox/wb5b-scene-model.whitebox.test.ts` W5b-22
23. （不變式 4181）**性經歷的紀錄：讀存檔形狀不對當 0 或空、其他鍵留著；一場之後次數、第一次、去重、建角給的人數不被蓋掉；最喜歡的人照次數與 tie；一句話最多留 NOTES_MAX 筆；單人只動單人的欄位**（LEWD_SYSTEM 3.5 節；M4-scene-close；0ku-2） 測試：`tests/whitebox/wb5b-scene-model.whitebox.test.ts` W5b-23
24. （不變式 4182）**設施的營業時間字照時段與星期合起來寫；「現在沒開」時回營業時間字，開著或沒寫是 null**（0jj） 測試：`tests/whitebox/wb5b-npcs.whitebox.test.ts` W5b-24
25. （不變式 4183）**關係標籤：確認或不確認已經不在的提議擋下「這筆提議已經不在了。」；AI 提議清除確認後標籤與那筆提議都拿掉；自己改時沒得清、已經是那一個各一句**（NPC_SYSTEM 7.2 節；M6-npc-rel W46） 測試：`tests/whitebox/wb5b-npcs.whitebox.test.ts` W5b-25
26. （不變式 4184）**讀存檔時 `state.ext.contract` 寫好的整份讀得回來；壞掉的指令、規矩、橋權、通知丟掉，數字超出範圍用預設；宵禁的時間只收 0～23 整點與 HH:MM，其他照 22:00**（LEWD_SYSTEM 第 7 節；DATA 第 5 節） 測試：`tests/whitebox/wb5b-contract.whitebox.test.ts` W5b-26

## 找到的問題

沒有。讀了六個資料夾的讀存檔函式（curtain、contract、scene 的性經歷），寫好的每一欄都讀得回來；落幕之後加演的幕數、記帳上限、指令拉回的 24 小時都照規格算。

## 沒補的

要走完整場或整趟才到得了的地方：
- scene：`play.ts` 等場景進行中的回合（出牌、感載、結束）大多要開一場完整的成人場景，留給場景層的測試。
- curtain：一趟進行中的點單、節點、戰鬥與結算（`orders`、`nodes`、`battle`、`settle` 的大部分）。
- npcs：`interact`、`ai`、外觀生成、模板、格子、房間、訊息，要完整世界或 AI 回應。
- opinion：戰役進行中的效果、牌、對手與開場的執行。
- contract：`time.ts` 的時間掛點（逾期、宵禁）在時間推進時的分支。

純防呆（型別上到不了、或內部呼叫保證不會發生）的分支不補。
