# 白箱第 4 批：combat、netcombat、battle、defeat、live、media、channel

範圍與做法見 `dev/work/whitebox-plan.md` 第 4 批；起點是 `dev/reports/whitebox/coverage-0.md`。測試都在 `engine/tests/whitebox/wb4-*.whitebox.test.ts`，每條測試的名字寫它測的規格（文件與節）。defeat 避開了天使急救那一段（0kq-AN 同時在改）。

## 覆蓋率（分支，限定這七個資料夾）

| 範圍 | 前 | 後 |
|---|---|---|
| core/battle | 94.7% | 95.2% |
| channel | 88.9% | 93.1% |
| combat | 95.2% | 95.7% |
| defeat | 86.5% | 93.6% |
| live | 91.5% | 93.8% |
| media | 90.7% | 92.5% |
| netcombat | 91.4% | 92.3% |
| 合計 | 92.0% | 93.8% |

（前後是同一組相關測試量的，數字和 coverage-0.md 的全套數字不同。述句 96.3%→97.6%、函式 97.8%→98.4%、行 99.1%→99.3%。）

## 補的測試（490 條）

| 檔 | 條數 | 內容 |
|---|---|---|
| `wb4-channel` | 107 | `channel.*` 變更的格式、效果的夾值、條件、規則表、讀存檔、每週線人、裝卸與撤資的擋法、開一集的擋法 |
| `wb4-media` | 106 | `media.*` 變更的格式與套用、素材效果在 AI 上限下的處理、`media_rule`、讀存檔的容錯（含 M6 之前的舊 `cams`）、重剪改標題偽造的擋法、車上的「看帶子」 |
| `wb4-live` | 92 | 五種 `live.*` 變更、模板與目標的格式、篩選、讀存檔、時段直播的擋法、不回退、車上的「開直播」 |
| `wb4-battle` | 74 | `battle_mode`、`damage_type`、`battle_status` 的每一條格式檢查；`sitOut` 只能在開場用 |
| `wb4-defeat` | 60 | 戰敗事件的格式與段落展開、可能的損失、不演版、勝者判定、流程的錯誤路徑、戰後掛點 |
| `wb4-combat` | 32 | 效果格式（vs、order、count、negate、detonate、implant、cover、aim）與 op 做不到時的退路 |
| `wb4-netcombat` | 19 | 構裝體的啟動條件與武器（B130）、構裝的條件小工具、干擾的類別 |

## 不變式（4060～4099）

已編號 4060～4099，搬進 `dev/invariants.md`。

1. （不變式 4060）**`battle_mode` 的格式錯誤都擋**（COMBAT_SYSTEM 8.5；DATA 第 11 節；M7-DD3） 測試：`tests/whitebox/wb4-battle.whitebox.test.ts` W4-1
2. （不變式 4061）**`damage_type` 的格式錯誤都擋**（COMBAT_SYSTEM 8.3；DATA 第 11 節） 測試：`tests/whitebox/wb4-battle.whitebox.test.ts` W4-2
3. （不變式 4062）**`battle_status` 的格式錯誤都擋**（M7-DD1、DD2、DD7；0km-W1） 測試：`tests/whitebox/wb4-battle.whitebox.test.ts` W4-3
4. （不變式 4063）**`sitOut` 只能在開場用，不在 battle.start 裡呼叫就丟錯、單位不動**（dev/adr/0028 第一節） 測試：`tests/whitebox/wb4-battle.whitebox.test.ts` W4-4
5. （不變式 4064）**頻道的變更格式錯誤整份報告不套、狀態不動**（GAME_DESIGN 3 第 3、13 條；MEDIA 4.2、4.4、4.6） 測試：`tests/whitebox/wb4-channel.whitebox.test.ts` W4-5
6. （不變式 4065）**效果 `aired`、`channel_fund`、`sponsor` 的格式錯誤都擋、數值夾在範圍內**（EVENTS 2.4；MEDIA 4.2） 測試：`tests/whitebox/wb4-channel.whitebox.test.ts` W4-6
7. （不變式 4066）**頻道的條件：格式錯誤都擋；沒有頻道不算任何一級；`has_sponsor` 的 plug_due 要寫了 plug_every 且集數滿了才成立；編制與路數要位子有人才成立**（EVENTS 3；MEDIA 4.1、4.4） 測試：`tests/whitebox/wb4-channel.whitebox.test.ts` W4-7
8. （不變式 4067）**`channel_rule` 與節目 `show` 的壞寫法都列出**（MEDIA 4.1～4.8；DATA 的 overridable 規則表） 測試：`tests/whitebox/wb4-channel.whitebox.test.ts` W4-8
9. （不變式 4068）**讀存檔時 `state.ext.channel` 壞掉的部分當成空的、不丟錯**（MEDIA 第 4 節） 測試：`tests/whitebox/wb4-channel.whitebox.test.ts` W4-9
10. （不變式 4069）**每週結算：領到薪水的線人帶回一段素材，沒領到不帶**（MEDIA 4.5、4.8；V15） 測試：`tests/whitebox/wb4-channel.whitebox.test.ts` W4-10
11. （不變式 4070）**設備、贊助、拿錢做不成時擋下、原因寫成一句話**（MEDIA 4.2、4.6） 測試：`tests/whitebox/wb4-channel.whitebox.test.ts` W4-11
12. （不變式 4071）**開一集做不成時丟 `ActionBlocked`、原因一句話、狀態不動**（MEDIA 4.3、4.3a、4.4） 測試：`tests/whitebox/wb4-channel.whitebox.test.ts` W4-12
13. （不變式 4072）**直播收播記進頻道；頻道事件的回答格式不對時略過、不丟錯**（V12；M7-media-gaps） 測試：`tests/whitebox/wb4-channel.whitebox.test.ts` W4-13
14. （不變式 4073）**戰鬥效果的格式錯誤都擋**（vs、order、count、negate、detonate、implant、cover、aim；COMBAT_SYSTEM 8.5；dev/adr/0015 第一節） 測試：`tests/whitebox/wb4-combat.whitebox.test.ts` W4-14
15. （不變式 4074）**效果 op 做不到時什麼都不做、不丟錯**（回滿要說出來、彈匣與餘韻夾上限、遮蔽落點、對調順序、次數、擋下、代幣、重創、逃走；COMBAT_SYSTEM 8.3、8.4） 測試：`tests/whitebox/wb4-combat.whitebox.test.ts` W4-15
16. （不變式 4075）**戰敗事件的格式錯誤都擋**（段落的 patch、more，版本的 requires 與 cast；DATA 第 5 節；ADR 0056 1.1、1.2） 測試：`tests/whitebox/wb4-defeat.whitebox.test.ts` W4-16
17. （不變式 4076）**段落展開時 inherit、swap、patch、more 的每一條錯誤都丟出來**（ADR 0056 1.2） 測試：`tests/whitebox/wb4-defeat.whitebox.test.ts` W4-17
18. （不變式 4077）**「最多會被拿多少」取每段最壞的選項的最壞一格相加；接另一件事、錢不是數字、段落解不開時回 null（看不準）**（0ik⑩、COMBAT_SYSTEM 8.3） 測試：`tests/whitebox/wb4-defeat.whitebox.test.ts` W4-18
19. （不變式 4078）**不演版：預覽不擲、寫一句提醒；真的擲每段一次記一拍；need 不成立的選項跳過，整段沒得選就略過；段落解不開回原因、不丟錯**（COMBAT_SYSTEM 8.3 的「不演」；AI_TASKS 3.14） 測試：`tests/whitebox/wb4-defeat.whitebox.test.ts` W4-19
20. （不變式 4079）**敵人的戰敗欄：每種寫法都認、壞的忽略；只寫 inherit 的看同場其他人；none 與白蕾絲不算贏的人；全是機器時勢力用機器自己的**（M7-engine-followups-5 U11；ENEMIES 第 6、9 節） 測試：`tests/whitebox/wb4-defeat.whitebox.test.ts` W4-20
21. （不變式 4080）**戰敗入口：沒有主角、setup 壞掉、已有戰敗在等時擋下且不寫任何東西；沒有可用的事件時當場當成接受了結果**（dev/work/M5-defeat-entry.md） 測試：`tests/whitebox/wb4-defeat.whitebox.test.ts` W4-21
22. （不變式 4081）**三選一與看不看的錯誤選擇丟錯、狀態不動**（COMBAT_SYSTEM 8.4；UI 4.1） 測試：`tests/whitebox/wb4-defeat.whitebox.test.ts` W4-22
23. （不變式 4082）**戰敗流程的掛點：事件做完、chain 的對象、打贏時清掉被取代的戰敗、待處理清單**（COMBAT_SYSTEM 8.4；ADR 0060 第三節；UI 3.3） 測試：`tests/whitebox/wb4-defeat.whitebox.test.ts` W4-23
24. （不變式 4083）**直播的變更格式錯誤整份報告不套、狀態不動**（GAME_DESIGN 3 第 3、13 條；dev/adr/0020 第三節） 測試：`tests/whitebox/wb4-live.whitebox.test.ts` W4-24
25. （不變式 4084）**直播模板、目標與規則表的壞寫法都列出**（DATA 第 11 節、9.2 節；M7-engine-G BL1） 測試：`tests/whitebox/wb4-live.whitebox.test.ts` W4-25
26. （不變式 4085）**直播目標的篩選：沒有篩選回 undefined；事件、結果、鍵、決定性、數字範圍有一條不合就不算**（M7-engine-G BL1） 測試：`tests/whitebox/wb4-live.whitebox.test.ts` W4-26
27. （不變式 4086）**讀存檔時 `state.ext.live` 壞掉的部分當成空的、不丟錯**（dev/adr/0020 第三節） 測試：`tests/whitebox/wb4-live.whitebox.test.ts` W4-27
28. （不變式 4087）**時段直播的收播與開始表演做不成時擋下、原因一句話**（MEDIA 第 6 節；M5-live-slot、V66） 測試：`tests/whitebox/wb4-live.whitebox.test.ts` W4-28
29. （不變式 4088）**回退時直播的收穫不被抹掉：還在播的當場收掉標 lost，訂閱、打賞與 log 補在回退後的狀態上；回退前沒有新東西就不補**（MEDIA 第 3 節；dev/adr/0020 第三節） 測試：`tests/whitebox/wb4-live.whitebox.test.ts` W4-29
30. （不變式 4089）**車上的「開直播」：能開就沒有擋；已經在直播時擋，原因是開播選項的第一句**（DISTRICTS 1.2.1；M7-engine-followups-feature 第二節） 測試：`tests/whitebox/wb4-live.whitebox.test.ts` W4-30
31. （不變式 4090）**媒體的變更格式錯誤整份報告不套、狀態不動**（GAME_DESIGN 3 第 3、13 條；MEDIA 第 2、3 節） 測試：`tests/whitebox/wb4-media.whitebox.test.ts` W4-31
32. （不變式 4091）**素材效果與條件的格式錯誤都擋，AI 給的超過上限就夾掉**（EVENTS 2.4；MEDIA 第 2 節、2.2） 測試：`tests/whitebox/wb4-media.whitebox.test.ts` W4-32
33. （不變式 4092）**`media_rule` 的壞寫法列出，讀的時候不合格的欄位用預設**（MEDIA 5.1；DATA 第 11 節） 測試：`tests/whitebox/wb4-media.whitebox.test.ts` W4-33
34. （不變式 4093）**讀存檔時媒體形狀不對的部分丟掉或夾值，舊的 `cams` 照讀，不丟錯**（DATA 第 5 節；MEDIA 第 2 節） 測試：`tests/whitebox/wb4-media.whitebox.test.ts` W4-34
35. （不變式 4094）**重剪、改標題、偽造做不成時擋下、狀態不動**（MEDIA 第 3 節） 測試：`tests/whitebox/wb4-media.whitebox.test.ts` W4-35
36. （不變式 4095）**車上的「看帶子」：身上有能用的料就放行；全部用完回「你身上沒有可以看的帶子。」**（DISTRICTS 1.2.1；M7-engine-followups-feature 第二節） 測試：`tests/whitebox/wb4-media.whitebox.test.ts` W4-36
37. （不變式 4096）**啟動構裝體的條件一條一個原因**（沒有構裝體、專屬構裝、打爛、同步、編隊、一場一次、深檔；ITEMS 11.6；CYBERSPACE 第 5 節） 測試：`tests/whitebox/wb4-netcombat.whitebox.test.ts` W4-37
38. （不變式 4097）**構裝體的耐久或武器解不出來（含武器指到不是武器的構裝）時條件寫「資料不完整」、按鈕灰著，不會按下去才中斷**（B130；ITEMS 11.6；DATA 7.3） 測試：`tests/whitebox/wb4-netcombat.whitebox.test.ts` W4-38
39. （不變式 4098）**構裝的子網、vs、檔位、traitNum、範圍的小工具：沒寫是成立或預設，不認得的當沒寫，不丟錯**（CYBERSPACE 4.2；M6-construct） 測試：`tests/whitebox/wb4-netcombat.whitebox.test.ts` W4-39
40. （不變式 4099）**干擾的類別：沒寫或不認得的是武器；去重、照順序、最多 count 類**（CYBERSPACE 6.4） 測試：`tests/whitebox/wb4-netcombat.whitebox.test.ts` W4-40

## 找到的問題

- **B130（已修）**：構裝體的武器指到不是武器的構裝，條件不擋、按下啟動時丟一般的 `Error`。見 `dev/bugs/B130-body-weapon-not-weapon.md`。

## 沒補的

要走完整局或完整戰鬥才到得了的地方：media 的 `ai.ts`、`publish.ts`、`record.ts`、`cut.ts` 的一部分；netcombat 的 `admin.ts`、`crowd.ts`、`construct.ts` 在戰鬥中執行的部分；core/battle 的 `run.ts`（大多已由 `tests/core/` 涵蓋）。defeat 的天使急救（0kq-AN 在改）。
