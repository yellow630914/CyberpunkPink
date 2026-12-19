# 白箱第 5a 批：bodywork、cyberware、gear、mech、vehicles、wreck

範圍與做法見 `dev/work/whitebox-plan.md` 第 5 批；起點是 `dev/reports/whitebox/coverage-0.md`。測試都在 `engine/tests/whitebox/wb5a-*.whitebox.test.ts`，每條測試的名字寫它測的規格（文件與節）。

## 覆蓋率（分支，限定這六個資料夾）

| 功能 | 前 | 後 |
|---|---|---|
| bodywork | 84.8%（479/565） | 94.3%（533/565） |
| cyberware | 87.2%（3209/3682） | 87.9%（3237/3682） |
| gear | 87.6%（2963/3382） | 90.7%（3066/3382） |
| mech | 86.9%（2975/3424） | 88.3%（3022/3424） |
| vehicles | 83.0%（589/710） | 94.5%（671/710） |
| wreck | 85.7%（895/1044） | 93.0%（971/1044） |
| 合計 | 86.7%（11110/12807） | 89.8%（11500/12807） |

（`--coverage.include` 只含這六個資料夾：前是 `tools/tests/related.mjs` 找出的 165 個相關測試檔（3806 條），後再加這一批的 6 個檔（4132 條）。數字和 coverage-0.md 的全套數字不同。述句 93.3%→95.7%、函式 96.5%→97.6%。兩次都有一條先前就失敗的測試，見「找到的問題」。）

## 補的測試（326 條）

| 檔 | 條數 | 內容 |
|---|---|---|
| `wb5a-gear` | 74 | 效果 `dress`、`undress` 與條件 `dress_locked` 的每一種壞寫法；換上與解除的入口擋法（狀態不動）；`gear.wardrobe` 變更的格式；讀存檔時 `ext.gear` 壞掉的部分；資料的警告（until 只有 manual、contract 不是契約發的）；飾品與工具的戰鬥動作 `battle_use` 的格式與擋法 |
| `wb5a-mech` | 63 | 骨架與機甲武器的每一種壞寫法；單位上的 `mech_ready` 壞掉時不當機甲；讀存檔時壞掉的一具略過；換裝的每一條擋法（原因一句話、狀態不動）；修理的人手、地方與機甲的狀態 |
| `wb5a-wreck` | 62 | `reef_rule`、`wreck_rule` 的每一種壞寫法；讀存檔時 `ext.wreck` 壞掉的部分；水道圖的格式與買的擋法；過礁的擋法；沉船帶的動作在別處或收尾時擋下；效果結算的退路 |
| `wb5a-bodywork` | 55 | `bodywork_rule` 的每一種壞寫法與 ready 的檢查；付錢挑哪一種、錢不夠的句子；讀存檔時 `ext.bodywork` 壞掉的部分；勢力名與好感的退路；受體檢驗、療程、停療程、手術的擋法；夥伴的句子 |
| `wb5a-vehicles` | 48 | 活動進行中時每一種車的動作都擋；查不到的車、型號、改裝；後車廂放拿的格式；讀存檔時 `ext.vehicles` 壞掉的部分；開車的退路；車的變更、條件、效果的格式；型號、改裝、車店、規則表的壞寫法與退回預設 |
| `wb5a-cyberware` | 24 | 裝、拆、修、偽造、換零件的每一條擋法；授權鎖紀錄的讀與校驗；壞掉、鎖住的義體讀檔前後擋法一樣 |

## 新不變式（4119～4158）

總指揮編號後搬進 `dev/invariants.md`；測試檔頭寫「不變式：見 dev/work/whitebox-5a.md（4119～4158）」，測試的群組名是 W5a-n。

1. （不變式 4119）**`bodywork_rule` 的每一種壞寫法都列出；整備設施與勢力查不到時 ready 擋下**（DATA 第 8 節末；CHARACTER 1.4） 測試：`tests/whitebox/wb5a-bodywork.whitebox.test.ts` W5a-1
2. （不變式 4120）**改身體付錢：沒指定時先帳戶、不夠再現金；指定的那一種不夠時擋下，句子寫要多少、付不起；價錢 0 不出錢的變更**（CHARACTER 1.4「一次付清」；Q31） 測試：`tests/whitebox/wb5a-bodywork.whitebox.test.ts` W5a-2
3. （不變式 4121）**讀存檔時 `ext.bodywork` 壞掉的部分當成沒有、不丟錯**（DATA 第 8 節末） 測試：`tests/whitebox/wb5a-bodywork.whitebox.test.ts` W5a-3
4. （不變式 4122）**勢力查不到時原因句用 id（有 short 用 short、只有 name 用 name）；沒有好感、敵對值的量表時當 0，不丟錯**（CHARACTER 1.4） 測試：`tests/whitebox/wb5a-bodywork.whitebox.test.ts` W5a-4
5. （不變式 4123）**受體檢驗與療程的格子做不成時擋下、原因一句話、狀態不動**（CHARACTER 1.4；Q36） 測試：`tests/whitebox/wb5a-bodywork.whitebox.test.ts` W5a-5
6. （不變式 4124）**沒有療程時停療程擋下；夥伴的停療程用夥伴的句子**（Q33） 測試：`tests/whitebox/wb5a-bodywork.whitebox.test.ts` W5a-6
7. （不變式 4125）**手術的每一條擋法：不在設施、車庫、方案不對、夥伴療程或休養中、自己休養中；休養期滿就不擋**（CHARACTER 1.4；Q34、Q35） 測試：`tests/whitebox/wb5a-bodywork.whitebox.test.ts` W5a-7
8. （不變式 4126）**夥伴已經是選的樣子時，長的那一次寫一句、不帶 body_change；沒有親密度量表時夥伴名單的親密度當 0**（UI 8.5） 測試：`tests/whitebox/wb5a-bodywork.whitebox.test.ts` W5a-8
9. （不變式 4127）**活動進行中時每一種車的動作都擋，原因是活動的那一句**（M7-vehicles 第 3～11 項；dev/adr/0016 G3） 測試：`tests/whitebox/wb5a-vehicles.whitebox.test.ts` W5a-9
10. （不變式 4128）**查不到的車、型號、改裝各一句；資料裡已經沒有那個型號的車照樣拆得下改裝**（M7-vehicles 第 3～7、12 項） 測試：`tests/whitebox/wb5a-vehicles.whitebox.test.ts` W5a-10
11. （不變式 4129）**後車廂放拿的格式錯誤擋下，數量夾在手上有的與車廂裡有的，帶資料的東西照 uid 分疊**（M7-vehicles 第 11 項） 測試：`tests/whitebox/wb5a-vehicles.whitebox.test.ts` W5a-11
12. （不變式 4130）**讀存檔時 `ext.vehicles` 壞掉的部分當成空的、uid 重複去掉、序號往上補，不丟錯**（M7-vehicles「新的格式與鍵」） 測試：`tests/whitebox/wb5a-vehicles.whitebox.test.ts` W5a-12
13. （不變式 4131）**開車的退路：抵達查不到的街區丟 ActionBlocked；沒有車時報價是 null、分鐘數是 0、原因「你沒有車。」；規則表沒寫的區照 1 倍**（M7-vehicles 第 10 項） 測試：`tests/whitebox/wb5a-vehicles.whitebox.test.ts` W5a-13
14. （不變式 4132）**車的變更、條件、效果的格式錯誤都擋；描述有退路**（M7-vehicles「新的格式與鍵」） 測試：`tests/whitebox/wb5a-vehicles.whitebox.test.ts` W5a-14
15. （不變式 4133）**型號、改裝、車店、規則表的每一種壞寫法都列出；規則表壞的欄位退回預設、折扣倍率夾在 0.1～1**（M7-vehicles「新的格式與鍵」） 測試：`tests/whitebox/wb5a-vehicles.whitebox.test.ts` W5a-15
16. （不變式 4134）**`reef_rule`、`wreck_rule` 的每一種壞寫法都列出**（DATA 第 10 節；CYBERSPACE 8.4、8.5） 測試：`tests/whitebox/wb5a-wreck.whitebox.test.ts` W5a-16
17. （不變式 4135）**讀存檔時 `ext.wreck` 壞掉的部分當成沒有、不丟錯；空的寫回是 null**（CYBERSPACE 8.4、8.5） 測試：`tests/whitebox/wb5a-wreck.whitebox.test.ts` W5a-17
18. （不變式 4136）**水道圖的格式錯誤都擋；買的擋法（不在攤位、錢不夠、手上已有一張有效的）各一句**（CYBERSPACE 8.4；DATA 第 10 節） 測試：`tests/whitebox/wb5a-wreck.whitebox.test.ts` W5a-18
19. （不變式 4137）**過礁做不成時擋下、原因一句話**（CYBERSPACE 8.4；dev/adr/0021 W60） 測試：`tests/whitebox/wb5a-wreck.whitebox.test.ts` W5a-19
20. （不變式 4138）**沉船帶的動作不在沉船帶或正在收尾時擋下；查不到的動作說沒有這件事**（CYBERSPACE 8.5；dev/adr/0021 W61、W62） 測試：`tests/whitebox/wb5a-wreck.whitebox.test.ts` W5a-20
21. （不變式 4139）**殘骸表照等級縮放；效果結算做不成的略過、不丟錯**（CYBERSPACE 8.5） 測試：`tests/whitebox/wb5a-wreck.whitebox.test.ts` W5a-21
22. （不變式 4140）**效果 `dress` 的每一種壞寫法都列出（含 until 的各種寫法與查不到的任務節點）**（EVENTS 2.4.2） 測試：`tests/whitebox/wb5a-gear.whitebox.test.ts` W5a-22
23. （不變式 4141）**效果 `undress`、條件 `dress_locked` 的每一種壞寫法都列出；`dress_locked` 對查不到的角色不成立**（EVENTS 2.4.2） 測試：`tests/whitebox/wb5a-gear.whitebox.test.ts` W5a-23
24. （不變式 4142）**換上與解除的入口做不成時擋下、狀態不動**（EVENTS 2.4.2；dev/adr/0021 W87） 測試：`tests/whitebox/wb5a-gear.whitebox.test.ts` W5a-24
25. （不變式 4143）**變更 `gear.wardrobe` 的格式錯誤整份不套、狀態不動**（EVENTS 2.4.2；dev/adr/0022 F1） 測試：`tests/whitebox/wb5a-gear.whitebox.test.ts` W5a-25
26. （不變式 4144）**讀存檔時 `ext.gear` 壞掉的部分丟掉、不丟錯，壞掉的 ext 照樣能換裝**（EQUIPMENT 第 2、10 節；dev/adr/0021 W53） 測試：`tests/whitebox/wb5a-gear.whitebox.test.ts` W5a-26
27. （不變式 4145）**資料的警告：until 只有 manual 而沒有對應的解除、contract 不是契約發的都列出**（EVENTS 2.4.2；dev/adr/0021 W89） 測試：`tests/whitebox/wb5a-gear.whitebox.test.ts` W5a-27
28. （不變式 4146）**飾品與工具的 `battle_use` 格式錯誤都擋；戰鬥中用的時候目標不對、沒選、身上沒有都擋下，原因一句話**（0km-plan 2 G11、3.24） 測試：`tests/whitebox/wb5a-gear.whitebox.test.ts` W5a-28
29. （不變式 4147）**骨架與機甲武器的每一種壞寫法都列出**（ITEMS 14.4、14.6；DATA mech_frame、mech_weapon） 測試：`tests/whitebox/wb5a-mech.whitebox.test.ts` W5a-29
30. （不變式 4148）**單位上的 `mech_ready` 壞掉時不當成機甲**（dev/adr/0021 第二節） 測試：`tests/whitebox/wb5a-mech.whitebox.test.ts` W5a-30
31. （不變式 4149）**讀存檔時 `ext.mech` 壞掉的一具略過、不丟錯**（ITEMS 14.1；dev/work/M6-mech-own.md） 測試：`tests/whitebox/wb5a-mech.whitebox.test.ts` W5a-31
32. （不變式 4150）**機甲換裝的每一條擋法：原因一句話、狀態不動**（CRAFTING 15.4；ITEMS 14.6；dev/adr/0021 W18） 測試：`tests/whitebox/wb5a-mech.whitebox.test.ts` W5a-32
33. （不變式 4151）**機甲修理：動手的人要是主角或隊上的人；骨架沒大修、損毀、滿的、被扣押、地方不對都擋**（CRAFTING 15.3、15.5；dev/adr/0021 W19） 測試：`tests/whitebox/wb5a-mech.whitebox.test.ts` W5a-33
34. （不變式 4152）**裝義體的擋法：找不到角色與沒說誰動刀只回一句；不是成品、不是義體、換橋、手臂不說左右、槽滿了各一句；不用橋的不擋「要接在橋上」**（CYBERWARE 2.1、2.2） 測試：`tests/whitebox/wb5a-cyberware.whitebox.test.ts` W5a-34
35. （不變式 4153）**拆義體的擋法：橋不能這樣拆、有授權鎖要先解鎖**（CYBERWARE 2.1、第 5 節） 測試：`tests/whitebox/wb5a-cyberware.whitebox.test.ts` W5a-35
36. （不變式 4154）**修理義體的擋法：沒壞、不在那一級的診所、自己修的人不存在或不在隊上、地方不對；擋下時草稿丟第一條、狀態不動**（DOWNTIME 3.1；CYBERWARE 第 5 節） 測試：`tests/whitebox/wb5a-cyberware.whitebox.test.ts` W5a-36
37. （不變式 4155）**偽造授權的擋法：沒有鎖、沒選夥伴、夥伴不在隊上、中間人的錢不夠；沒選夥伴時報價不算 DC**（CYBERWARE 第 5 節） 測試：`tests/whitebox/wb5a-cyberware.whitebox.test.ts` W5a-37
38. （不變式 4156）**換零件的擋法：沒有這一類的槽、位置超出、背包沒有、不是零件、有授權鎖、設計圖查不到各一句**（CRAFTING 8.1） 測試：`tests/whitebox/wb5a-cyberware.whitebox.test.ts` W5a-38
39. （不變式 4157）**授權鎖紀錄：讀的時候壞欄位丟掉、owed 不是正整數當 0；校驗列出每一種壞寫法；cyber_install 帶壞的 lock 不裝**（CYBERWARE 第 5 節；dev/adr/0019 P11） 測試：`tests/whitebox/wb5a-cyberware.whitebox.test.ts` W5a-39
40. （不變式 4158）**壞掉、鎖住的義體在存讀檔前後擋法一樣**（dev/adr/0019 P45） 測試：`tests/whitebox/wb5a-cyberware.whitebox.test.ts` W5a-40

## 找到的問題

沒有找到要修的錯（卡死、算錯、丟資料）；B126～B129 沒用。程式都沒改。

觀察（不是引擎的錯）：
- testkit 的世界載入會濾掉 ready 不過的那一筆，所以 ready 的錯誤在測試裡會變成「內容的引用斷了」；要測 ready 的句子得用替身的 kernel（`wb5a-bodywork` W5a-1 就是這樣做）。
- 量「前」的時候，乾淨的 HEAD 上 `tests/features/0ib-items-content.test.ts`「147 張義體設計圖……」失敗（`by('battle')` 預期 13、實際 17），是資料多了戰鬥用的義體、測試的數字沒跟上，和這一批無關。

## 沒補的

走不到或要走完整局才到得了的，這一批沒補：

- cyberware：`battle.ts`（戰鬥中義體的效果、藥泵與現場安裝，要一場完整的戰鬥；M4-cyber-battle 的白箱已補過一輪）、`creation.ts` 的 `availableBlock`（建角第 6 步的出身與企業限制，走建角流程才到）、`crack.ts` 破解擲骰後的分支、`passive.ts`、`trace.ts`、`recall.ts`、`upkeep.ts` 的每週結算。這一批 cyberware 只補了擋法，分支數大（3682）所以比例變化小。
- gear：`creation.ts`（建角的裝備點數）、`wardrobe.ts` 裡換裝時和事件的 until 一起解除的分支、`battleuse.ts` 在戰鬥中真的用下去的結算。
- mech：`routes.ts`、`copilot.ts`、`garage_rules.ts`（整備坑與副駕駛，要走委託副本）、`model.ts` 的戰鬥換算。
- vehicles：`model.ts` 的車戰數值換算（要一場車戰）。
- wreck：`ship.ts` 潛下去之後的格子結算、`view.ts` 的畫面細節。
- bodywork：`time.ts` 的跨日結算的少數分支。

純防禦（載入時已經校驗過、玩家走不到），只列不測：
- bodywork `bodyworkRule`：載入的規則表 `ruleProblems` 不過時退回預設（載入時已擋）。
- wreck `chartShopHere`：設施的 `reef_chart` 壞掉時略過（ready 已擋）。
- vehicles 後車廂：kindKey 收到 undefined 的退路。
