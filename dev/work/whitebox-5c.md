# 白箱第 5c 批：cityevent、evergleam、tuning、favors、condition、explore、sites、arena、deep

範圍與做法見 `dev/work/whitebox-plan.md` 第 5 批（「其餘」的一部分；leads、series 第 2 批已做，testkit、shell 不在這批）；起點是 `dev/reports/whitebox/coverage-0.md`。測試都在 `engine/tests/whitebox/wb5c-*.whitebox.test.ts`，每條測試的名字寫它測的規格（文件與節）。

## 覆蓋率（分支，限定這九個資料夾）

| 功能 | 前 | 後 |
|---|---|---|
| arena | 83.7%（690/824） | 92.8%（765/824） |
| cityevent | 79.3%（348/439） | 92.9%（408/439） |
| condition | 84.1%（557/662） | 88.4%（585/662） |
| deep | 88.5%（1242/1403） | 92.7%（1300/1403） |
| evergleam | 84.9%（1077/1268） | 90.5%（1148/1268） |
| explore | 87.1%（963/1106） | 89.3%（988/1106） |
| favors | 84.1%（217/258） | 96.9%（250/258） |
| sites | 88.0%（1584/1799） | 90.0%（1619/1799） |
| tuning | 85.1%（917/1078） | 90.0%（970/1078） |
| 合計 | 85.9%（7595/8837） | 90.9%（8033/8837） |

（前後都在同一份程式上量（這一批沒改 `src/`），`--coverage.include` 只含這九個資料夾：前是 `node tools/tests/related.mjs` 列出的 123 個相關測試檔（3623 條），後再加這一批的 9 個檔（3765 條）。數字和 coverage-0.md 的全套數字不同。）

## 補的測試（142 條）

| 檔 | 條數 | 內容 |
|---|---|---|
| `wb5c-deep` | 23 | `deep_rule`、`deep_sea`、地形規則的每一條格式檢查；壞的鍵退回預設、region 與 terrain 往下合併一層、bosses 只寫一種；讀存檔的容錯（last、marks、run 的每一欄）；倒影與敵人等級照深度挑；海域的篩選；`ai.net` 與 `report.where` 的回答；開一趟的擋法 |
| `wb5c-evergleam` | 19 | 園區與規則表的格式、壞鍵退回預設；讀存檔的容錯；出口鈴、休息室、帳、格子上項目的擋法；netrun 的掛點與收尾只管這一趟（含習慣標籤）；載入的檢查 |
| `wb5c-cityevent` | 18 | `city_event` 的格式；條件與效果的錯誤路徑與描述；推進的退路（沒在進行就結束、重開、預告 0 天、補擲最多 3 天）；讀存檔時內容拿掉了（預告中、進行中都收掉）；查不到的大事的警告 |
| `wb5c-condition` | 17 | 狀態表一列的格式與期限；效果 `condition` 的格式、AI 的夾法（最多一個、24 小時、±2）、描述；`has_condition`；期限的文字；讀存檔；事件型的到期（場景結束、休息後的宿醉） |
| `wb5c-arena` | 16 | 擂台規則表、設施欄位、排名賽、敵人、場地的格式；讀存檔；報名的擋法（篩選、沒有主角、武器類別）；結算的退路（不經橋的 KO、網內模式沒有導演的回答、輸了扣錢夾在手上的現金）；排名賽每週一的獎金只發一次、0 元不報告 |
| `wb5c-tuning` | 16 | 裝、拆、換成一般版、靜室的每一條擋法；調校與規則表的格式；讀存檔的容錯；換橋、搭檔離開的退路 |
| `wb5c-sites` | 14 | 進要地、進任務區域的每一條擋法；入口條件沒有說明時退回「條件還沒有成立。」；任務區域 `gen`、`flood` 的格式；層的 `hazard`；讀存檔（kept、visits、警報、camped）；載入之後查別的內容的每一條；入口與警報的警告 |
| `wb5c-explore` | 10 | 守衛的組（members 濾掉、同一個 G 只算前面那一組、退回舊寫法）；遭遇卡、等級、DC 基準；巡邏狀態；卡上敵人名字與等級的退路；警戒明細與跨過 60、100 的那一句；會快駭的人；不在格子地圖上時每一個動作的擋法 |
| `wb5c-favors` | 9 | `favor.add`／`favor.spend` 的格式與描述；`favor_spend` 效果、`has_favor`；用掉與被討的錯誤路徑；規則表 |

## 找到的問題

沒有找到要修的錯（卡死、算錯、丟資料）；這一批沒改 `src/`，沒有 bug 報告。

相關測試裡有一條在這一批之前就失敗、和這九個資料夾無關：`engine/tests/data/M2-data-rules.test.ts` 的「trade_rule：資料的每一格等於預設，功能讀出來的也一樣」（`engine/data` 的 `trade_rule` 和 `features/trade` 的預設不一致）。這一批沒動 `src/` 也沒動資料，交給總指揮判斷是記進待修清單還是已有人在改。

## 新不變式（4185～4232）

總指揮編號後搬進 `dev/invariants.md`；測試裡用「W5c-n」當組名。

1. （不變式 4185）**`city_event` 的格式錯誤一條一個原因**（0cs-1「二、格式」；DATA 14.5） 測試：`tests/whitebox/wb5c-cityevent.whitebox.test.ts` W5c-1
2. （不變式 4186）**條件與效果 `city_event` 的格式錯誤都擋，描述與說明照狀態寫**（0cs-1「介面」第 1、2 點） 測試：`tests/whitebox/wb5c-cityevent.whitebox.test.ts` W5c-2
3. （不變式 4187）**城市大事的推進：沒在進行就結束什麼都不做、進行中再開不重開、預告 0 天直接開始、補擲最多 3 天**（0cs-1「推進」） 測試：`tests/whitebox/wb5c-cityevent.whitebox.test.ts` W5c-3
4. （不變式 4188）**讀存檔時大事的內容拿掉了：預告中的到了開始那天收掉、進行中的到期收掉，不卡著也不丟錯**（0cs-1「推進」1、2） 測試：`tests/whitebox/wb5c-cityevent.whitebox.test.ts` W5c-4
5. （不變式 4189）**內容寫到查不到的城市大事只是警告，不擋載入**（0cs-1「介面」第 1、2 點） 測試：`tests/whitebox/wb5c-cityevent.whitebox.test.ts` W5c-5
6. （不變式 4190）**`evergleam_zone` 與 `evergleam_rule` 的格式錯誤一條一個原因**（CYBERSPACE 8.9「園區表」；DATA 第 10 節） 測試：`tests/whitebox/wb5c-evergleam.whitebox.test.ts` W5c-6
7. （不變式 4191）**永晝園的規則表與園區：壞的鍵退回預設、好的照蓋**（CYBERSPACE 8.9；DATA 第 10 節） 測試：`tests/whitebox/wb5c-evergleam.whitebox.test.ts` W5c-7
8. （不變式 4192）**讀存檔時 `state.ext.evergleam` 壞掉的部分丟掉、不丟錯**（dev/adr/0021 第十一節） 測試：`tests/whitebox/wb5c-evergleam.whitebox.test.ts` W5c-8
9. （不變式 4193）**出口鈴、休息室、帳、格子上的項目做不成時擋下、原因一句話**（CYBERSPACE 8.9） 測試：`tests/whitebox/wb5c-evergleam.whitebox.test.ts` W5c-9
10. （不變式 4194）**永晝園的 netrun 掛點與收尾只管自己開的那一趟；別人的、沒有一趟的什麼都不做**（CYBERSPACE 8.9「打輸會怎樣」；dev/adr/0021 W71～W77） 測試：`tests/whitebox/wb5c-evergleam.whitebox.test.ts` W5c-10
11. （不變式 4195）**永晝園的沉積與敵人寫到查不到的 id 時載入擋下**（CYBERSPACE 8.9） 測試：`tests/whitebox/wb5c-evergleam.whitebox.test.ts` W5c-11
12. （不變式 4196）**裝調校做不成時擋下、原因一句話、狀態不動**（M4-tuning 第 1 點；LEWD_SYSTEM 第 4 節第 5、9 條；M7-tuning-engine E5） 測試：`tests/whitebox/wb5c-tuning.whitebox.test.ts` W5c-12
13. （不變式 4197）**拆與換成一般版做不成時擋下；換成一般版帶著指定的人**（M4-tuning 第 2 點；dev/adr/0059 第四節；DOC2-2） 測試：`tests/whitebox/wb5c-tuning.whitebox.test.ts` W5c-13
14. （不變式 4198）**靜室做不成時擋下、原因一句話**（M4-tuning 第 7 點；LEWD_SYSTEM 第 6 節） 測試：`tests/whitebox/wb5c-tuning.whitebox.test.ts` W5c-14
15. （不變式 4199）**`tuning` 與 `tuning_rule` 的格式錯誤都擋**（M7-tuning-engine E5） 測試：`tests/whitebox/wb5c-tuning.whitebox.test.ts` W5c-15
16. （不變式 4200）**讀存檔時 `actor.ext.tuning` 壞掉的部分丟掉、不丟錯；寫回去讀得回來**（M4-tuning；dev/adr/0059 第四節） 測試：`tests/whitebox/wb5c-tuning.whitebox.test.ts` W5c-16
17. （不變式 4201）**換橋時上鎖或焊死的調校留在槽裡並多寫一句、沒裝東西的人不出報告；搭檔離開只對 roster.leave 的報告出報告**（M4-tuning 第 2 點；0km-W11） 測試：`tests/whitebox/wb5c-tuning.whitebox.test.ts` W5c-17
18. （不變式 4202）**`favor.add`、`favor.spend` 的格式錯誤整份報告不套、描述照數字寫**（FIXER 第 8 節） 測試：`tests/whitebox/wb5c-favors.whitebox.test.ts` W5c-18
19. （不變式 4203）**`favor_spend` 效果與 `has_favor` 條件的格式錯誤都擋；手上沒有那一筆時整筆拿掉、不讓結算失敗；讀存檔壞掉的人情當沒有**（EVENTS 2.4；dev/adr/0015 E2） 測試：`tests/whitebox/wb5c-favors.whitebox.test.ts` W5c-19
20. （不變式 4204）**用掉、被討做不成時擋下或丟錯、原因一句話（沒有主角、沒有那一筆、沒說大小、對象欠的大小頂不了）；規則表壞寫法都列出**（FIXER 第 8 節；TRADE 4.4） 測試：`tests/whitebox/wb5c-favors.whitebox.test.ts` W5c-20
21. （不變式 4205）**狀態表一列的格式與期限錯誤都擋**（EVENTS 2.4.1；dev/adr/0038） 測試：`tests/whitebox/wb5c-condition.whitebox.test.ts` W5c-21
22. （不變式 4206）**效果 `condition` 的格式錯誤一條一個原因**（EVENTS 2.4；M7-DD7） 測試：`tests/whitebox/wb5c-condition.whitebox.test.ts` W5c-22
23. （不變式 4207）**AI 給的狀態一件事最多一個、期限夾到 24 小時、強度夾到 ±2；拿掉只有內建能做**（EVENTS 2.4） 測試：`tests/whitebox/wb5c-condition.whitebox.test.ts` W5c-23
24. （不變式 4208）**`has_condition` 與查表的小工具對壞資料不丟錯**（EVENTS 2.4.1；dev/adr/0038） 測試：`tests/whitebox/wb5c-condition.whitebox.test.ts` W5c-24
25. （不變式 4209）**事件型的狀態在場景結束或休息時到期，接著的狀態照表接上**（EVENTS 2.4.1） 測試：`tests/whitebox/wb5c-condition.whitebox.test.ts` W5c-25
26. （不變式 4210）**擂台相關內容（規則表、設施欄位、排名賽、敵人、場地）的格式錯誤都擋**（LEWD_SYSTEM 第 6 節；dev/work/0cs-5-arena-fields.md） 測試：`tests/whitebox/wb5c-arena.whitebox.test.ts` W5c-26
27. （不變式 4211）**讀存檔時 `state.ext.arena` 壞掉的部分當成沒有、不丟錯**（LEWD_SYSTEM 第 6 節） 測試：`tests/whitebox/wb5c-arena.whitebox.test.ts` W5c-27
28. （不變式 4212）**擂台報名做不成時擋下、原因一句話（篩選、沒有主角、武器類型查不到）；KO 制不要求有橋；網內擂台不在網內的一趟裡時照樣開、不帶 net**（LEWD_SYSTEM 第 6、9 節；dev/adr/0019 P62） 測試：`tests/whitebox/wb5c-arena.whitebox.test.ts` W5c-28
29. （不變式 4213）**擂台結算的退路：不是擂台開的不結算；沒打完時錢、勝敗、名次都不動；輸了扣的錢不超過手上的現金**（LEWD_SYSTEM 第 6 節；CORE_RULES 4.2 節） 測試：`tests/whitebox/wb5c-arena.whitebox.test.ts` W5c-29
30. （不變式 4214）**排名賽的獎金每週一只發一次，0 元不寫報告**（0cs-5「排名賽」） 測試：`tests/whitebox/wb5c-arena.whitebox.test.ts` W5c-30
31. （不變式 4215）**`deep_rule` 的格式錯誤一條一個原因**（DATA 第 10 節；CYBERSPACE 8.6 節） 測試：`tests/whitebox/wb5c-deep.whitebox.test.ts` W5c-31
32. （不變式 4216）**`deep_sea` 的格式錯誤一條一個原因；地形是封閉的八個鍵、值是 true**（M6-deep-seas） 測試：`tests/whitebox/wb5c-deep.whitebox.test.ts` W5c-32
33. （不變式 4217）**深海的規則表蓋在預設上：壞的鍵退回預設；region、terrain 往下合併一層；bosses 只寫一種時另一種是空的**（dev/adr/0021 第十節） 測試：`tests/whitebox/wb5c-deep.whitebox.test.ts` W5c-33
34. （不變式 4218）**讀存檔時 `state.ext.deep` 壞的欄位當沒有；寫回什麼都沒有時清掉**（CYBERSPACE 8.6 節；dev/work/M6-deep.md） 測試：`tests/whitebox/wb5c-deep.whitebox.test.ts` W5c-34
35. （不變式 4219）**倒影與敵人等級照深度挑：深度 0 當 1、超過清單用最後一項；清單空的有退路**（M6-deep-seas；CYBERSPACE 8.6 節） 測試：`tests/whitebox/wb5c-deep.whitebox.test.ts` W5c-35
36. （不變式 4220）**一軸的流竄 AI 全被篩掉時那一軸的海域不出現；內容裡沒有那一軸的碎片時照樣出現；沒有擲得到的海域回 null**（CYBERSPACE 8.6 節；dev/adr/0021 W64） 測試：`tests/whitebox/wb5c-deep.whitebox.test.ts` W5c-36
37. （不變式 4221）**深海的 `ai.net` 與 `report.where` 只在一趟進行中（或開一趟的草稿）回答；海域查不到用 id、層數壞了夾住**（0cv；CYBERSPACE 8.6 節） 測試：`tests/whitebox/wb5c-deep.whitebox.test.ts` W5c-37
38. （不變式 4222）**開一趟深海做不成時擋下、原因一句話、狀態不動**（dev/work/M6-deep.md） 測試：`tests/whitebox/wb5c-deep.whitebox.test.ts` W5c-38
39. （不變式 4223）**進要地做不成時擋下、原因一句話、狀態不動；入口條件不成立又沒有說明時退回「條件還沒有成立。」**（SITES 1.3 節；dev/work/M6-sites.md 第 3、6 項） 測試：`tests/whitebox/wb5c-sites.whitebox.test.ts` W5c-39
40. （不變式 4224）**進任務區域做不成時擋下、原因一句話**（SITES 第 11 節；dev/work/M6-areas.md） 測試：`tests/whitebox/wb5c-sites.whitebox.test.ts` W5c-40
41. （不變式 4225）**任務區域 `gen`、`flood` 的格式錯誤一條一個原因**（M7-world-gaps） 測試：`tests/whitebox/wb5c-sites.whitebox.test.ts` W5c-41
42. （不變式 4226）**層的 `hazard` 格式錯誤都擋；讀存檔時 `state.ext.sites` 壞掉的部分丟掉、不丟錯**（M7-world-gaps；dev/adr/0021 W108） 測試：`tests/whitebox/wb5c-sites.whitebox.test.ts` W5c-42
43. （不變式 4227）**要地的載入檢查每一條寫出是哪處要地、哪一格；只是警告的不擋**（dev/work/M6-sites.md 第 1 項；SITES 1.3 節） 測試：`tests/whitebox/wb5c-sites.whitebox.test.ts` W5c-43
44. （不變式 4228）**地圖實例的守衛組：壞掉的欄位當沒寫，同一個 G 只算前面那一組**（dev/adr/0111 第四節） 測試：`tests/whitebox/wb5c-explore.whitebox.test.ts` W5c-44
45. （不變式 4229）**遭遇卡、等級、DC 基準壞掉時當沒寫；卡上的敵人名字與等級有退路、同名同級合併**（SITES 12.5 節；0hf） 測試：`tests/whitebox/wb5c-explore.whitebox.test.ts` W5c-45
46. （不變式 4230）**警戒明細壞的筆丟掉；跨過 60、100 各一句，同時跨過只寫到頂那一句**（dev/adr/0111 第六節；SITES 12.5 節） 測試：`tests/whitebox/wb5c-explore.whitebox.test.ts` W5c-46
47. （不變式 4231）**會快駭的人是 `master_tier` 最高而且 ≥ 1 的人，同分取隊伍前面；夾在 0～5，不是有限的數當 0**（M7-netrun-ext 第二節） 測試：`tests/whitebox/wb5c-explore.whitebox.test.ts` W5c-47
48. （不變式 4232）**不在格子地圖上時每一個格子動作都擋下、原因一句話、狀態不動**（SITES 12.5 節） 測試：`tests/whitebox/wb5c-explore.whitebox.test.ts` W5c-48

## 沒補的

要走完整局、完整戰鬥或完整地圖才到得了的地方：deep 的 `terrain.ts`（八種地形在戰鬥與走格子中的部分）、`foes.ts`（抽敵人時的權重退路）、`trip.ts` 的三選一與上浮；sites 的 `areaRun.ts`（區裡的撿東西、營地、休息、被丟出來）、`enter.ts` 的地下通道與換層、`refresh.ts`、`regen.ts`；explore 的 `walk.ts`、`views.ts`、`contact.ts` 的選項（巡邏、視線、門的檢視）；evergleam 的事件與沉積在一趟裡的部分。

純防呆、不補：
- deep `mirrorFoeAt` 陣列是空的、`gradeAt` 清單是空的（格式檢查已經擋，只有直接呼叫才到得了；測試順手走過一次）。
- arena 規則表蓋上去時的檢查（`arenaRules` 的每一格；載入時 `ruleProblems` 已擋）。
- cityevent、evergleam 夾值時定義查不到（定義是功能自己註冊的）。
- sites `standOn` 的「這個區沒有那一層」、`openChanges` 的「地圖打不開」（進去之前 `landingOf`、`startSite` 已擋）。
- explore `clearGroup` 舊寫法沒有 `at` 的分支（戰鬥自己寫的 ext，只在很舊的存檔出現）。
