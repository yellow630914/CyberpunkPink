# M6-fix-ui（cpp-ui，sonnet；M6 收尾修正批・介面；寫的人 cpp-architect，2026-12-04）

- 交給：cpp-ui（己組）。**分兩段做**：【先】（己 1～12）只動 `ui/`、不依賴引擎這一批的新東西，等 `M6-fix-data.md`（戊）回來就可以開，和引擎的組同時跑（同時最多兩個子代理）；【後】（己 13～24）要等對應的引擎組回來（每條寫了等誰），派第二次。
- 目標：介面審查（dev/reviews/2026-12-03-M6-ui.md）的必修 M2、M3，應修 S1～S13，便宜的可選；使用者 2026-12-04 裁決在介面上的 12、13、14；引擎修正批（M6-fix-core、M6-fix-review、M6-fix-data）帶來的跟改與新入口；M6-plan「留」裡屬於介面的；B043；介面全套回到 0 紅。
- 規格出處：dev/reviews/2026-12-03-M6-ui.md；docs/DECISIONS.md「2026-12-04 M6 收尾裁決」；docs/art/UI.md（第 1 節原則 2、4、5；2.3 斷點；第 12 節無障礙；第 15 節存檔設定）；M6-plan 末尾「留」（ui-garage、ui-quest、ui-sites、ui-outside、ui-evergleam、ui-people、ui-look-merge、介面示意去重）；dev/adr/0022。
- 可以改的路徑：`ui/src/**`、`ui/tests/**`、`ui/scripts/**`、`ui/README.md`。**不改 `engine/`**（這一批介面要的匯出都由引擎的組加好；缺的停下來回報）。
- 不可以做的事：不改 `engine/`、`docs/`；不 commit；畫面不寫規則（數字、機率、原因句都讀引擎，原則 2、4）；不 import 引擎功能的內部檔（只從 `@engine/src`、`@engine/src/features`、各功能的 index、`@engine/src/core`、`@engine/data`）；測**行為**，不用 `?raw` 掃原始碼釘字串（只留負向的掃描，例如「不含 `Math.random`」）；示意包不整筆蓋掉 `engine/data` 的規則表（複製 default 再改要改的鍵）。
- 不變式：1313～1315（介面通常不用；有就寫）。ADR：沒有取捨不用寫；有的寫進 `dev/adr/0022` 文末「實作補記：M6 收尾修正批・己」。
- 一覽：**共 24 條**（【先】12、【後】12）。

## 使用者裁決在這一張的分配

| 裁決 | 在這張的哪一條 |
|---|---|
| 12 載具排 M7；示意的被打爛街車只在示意模式 | 己 4 |
| 13 小麥的「朋友」只在示意模式 | 己 5 |
| 14 任務日誌的線索欄先拿掉 | 己 6 |
| 8 開場夥伴不被挖角 | 引擎（丙 2）；己 2 的 away-shop 紅燈可能與它有關 |
| 3、11 原因句、好感被夾的提醒 | 引擎給句子；畫面照顯示（己 18、己 22 順手確認） |

## 【先】只動 ui/（等戊回來就可以開）

1. **必修 M2：M6-ui-people 的驗收測試**（`ui/tests/people/M6-ui-people.test.ts`）。M1（npc_life 重複推 `roster.leave`，e172770）修好之後這 8 條已經綠。要做的：(a) 確認根因（7 條 SSR 看不到狀態是不是因為 `useGame()` 開局推進時丟錯、狀態停在半套；把確認的方法與結論寫進回報與 README）；(b) 每條斷言改成「不成立就一定紅」：畫面上要看得到引擎 `e.work.here()` 的那份工、`e.gear.dress()` 鎖住的那一格與夥伴的名字（不是只斷言元件掛得上去）；(c) 用一條測試證明它們會紅：在測試裡把鎖解開，同一個斷言要變。
2. **S12：其餘紅燈分類修掉**（介面全套現在 4 紅；也含 ui-look-merge 留 (c) 的確認）：
   - `tests/away/M5-ui-away-shop.test.ts:253`（`r_ann` 那一列不見了）：先看推進那一週的報告有沒有 `roster.leave`／`npcs.life.leave` 是 `r_ann`。是的話是 NPC 的日子把他挖走（引擎行為正確），測試的前置把他的忠誠設高或把存檔規則 `npcLifeEvery` 設 0（甲一之後才有；之前用 `npcs` 匯出的設定函式），**不改引擎**；不是的話追到哪一份報告讓他消失，寫回報。
   - `tests/creation/M4-ui-creation.test.ts`「快速開始的預設角色不做」：`ui/src/stores/engine.ts:480` 的 `look()` 在還沒有建角草稿時把 `undefined` 傳給引擎的 `creationLook`（`NewGameScreen.vue:173`）；介面這邊沒有草稿就不問（回空的外觀），不改引擎。
   - `tests/live/M5-ui-live-houses.test.ts` 兩條（`ActionBlocked`「眼前有一件事要先回應」，卡在 testkit 的 `netUse`）：推測是環礁四件事件沒有 `where`、在簾後館那一趟的 `enter_floor` 抽到（牆外審查必修 2）。戊把 `where` 補上之後重跑；仍紅就印出那件待回應事件的 id，寫回報（屬於資料或 director，不在介面修）。
   - 全套跑完逐條記：哪一條、原因、誰修。
3. **S1：示意包不整筆蓋掉 `mech_rule`**（`ui/src/data/demo/mech.ts:62`、`:67`）：照 `demo/outside.ts`、`evergleam.ts` 的寫法，複製引擎資料的 default 之後只改 `routes`。測試：示意局的 `mech_rule` 除了 `routes` 之外每個鍵都等於 `engine/data` 的值。
4. **S4、裁決 12：被打爛的街車只在示意模式；載具留到 M7**（`ui/src/stores/game.ts:103`、`:247`；`GarageDialog.vue:40-49`）：`wrecked` 的初值看示意模式（非示意是空陣列），每次開新局重設，讀檔照存檔。載具的買賣、修理、擲骰仍在介面（M7 開引擎工單）：在 `GarageDialog.vue` 那一段與 `ui/src/data/vehicles.ts` 檔頭寫「M7 載具工單前的暫留（裁決 12）」，掃 `Math.random` 的測試把這兩個檔**明列**為已知例外（不是把整個對話框排除在掃描外）。測試：非示意的新局沒有被打爛的車；示意局有；開第二局時重設。
5. **裁決 13：小麥的「朋友」只在示意模式**（`ui/src/data/demo/people.ts:163`，`demoPeopleChanges` 裡的 `npcs.rel friend`）：放進 `demo.on` 的分支。測試：非示意局有小麥時沒有這個標籤。
6. **裁決 14：任務日誌的線索欄拿掉**（`QuestJournal.vue` 與相關的 store、樣式、測試）。測試：日誌沒有線索欄。
7. **S9：無障礙**（UI.md 第 1、12 節）：`QuestJournal.vue:32` 可點的 `<article>` 改成按鈕語意（`role="button"`、`tabindex="0"`、Enter／Space 打開）；`:35` 的 `<i aria-label>` 加 `role="img"`；`QuestCellPopover.vue:15` 加 `aria-modal`、Esc 關閉、打開時焦點移入、關掉時歸還；`BattleBoard.vue:132` 單位卡的 `aria-label` 加機體耐久（有機甲時）。測試：鍵盤打得開任務、Esc 關得掉小視窗、焦點回到原本的格子。
8. **S10：關係標籤的下拉失敗要回到原值**（`RelationsDialog.vue:116`、`:59`）：引擎拒絕時把下拉強制重繪成引擎的值（例：`key` 跟著引擎的值變）。測試：拒絕之後下拉顯示原本的標籤。
9. **示意包的去重**（M6-plan 留「介面示意去重」）：示意仍整筆蓋掉的 `transit_rule`、`event_scope`（street、transit）、`net_region` 的 subnet、`maze_rule`、`unreg_rule`，照第 3 條的寫法改成複製 default 再改要改的鍵；8 位核心 NPC 不整筆蓋掉（示意要加的欄位用補丁，或改用示意自己的 id）；`en_demo_ev_welcome`／`_bath` 與正式碎片重疊的，改 id 或拿掉。測試：一條掃示意包的每一筆規則表，除了列出的鍵之外都等於 `engine/data`。
10. **便宜的可選**（介面審查可選 1、3、4、5、6、9）：`OutsideScreen.vue:146`、`SiteScreen.vue:176` 的 `1100px` 改用 UI.md 2.3 的斷點（SubnetScreen、HomeScreen 同一個慣例一起改）；`ReefDialog.vue:42`、`:52` 的「蚌殼市」改讀引擎視圖的地名；`outsideView.ts:136` 的 `void here`、`SiteScreen.vue:170-171` 的 `.kv` 拿掉；兩頭撐開的樣式（`SiteScreen.vue:170`、`RepairPanel.vue:67`、`BattleBoard.vue` 的 `.bt-charge small`）改成照 tokens 的排法；`SiteScreen.vue` 入口列的座標拿掉；`SubnetScreen.vue:264-265` 兩句相同時只顯示一次；`demo/outside.ts` 的註解數字、`DEMO_DOOR_SINK = 65` 改讀引擎規則；`BattleBoard.vue:127` 縮排。可選 2（寫死的地形名、首領名、`CHOICE_HINT`）、7（`siteMarkerLayout` 在己 15）、8（「氣質」改名要改內容表）不在這一條。
11. **委託與準備的小缺口**（M6-ui-quest 的 UI 留；M6-ui-garage 留 (c)）：(a) 委託貼文的「接」現在只開中間人店：照 UI.md 委託那一節，引擎有直接接受的動作就接上，沒有就照現狀並列回報；(b) 等待小視窗蓋在委託編輯台、輿論戰頁上：改位置或層級，不擋操作；(c)「出發前」檢查（引擎 `mech` 的 `START_CHECKS`／`ownView`）接進委託召集與戰鬥前準備畫面；(d) `ui/src/lib` 的舊檔（odds、price、dungeon……）逐檔看：沒用到的刪掉，有規則嫌疑的列一張表在回報（檔、函式、該由引擎哪裡給），本條不搬。
12. **夥伴的換、脫、染**（M6-ui-people 留 (3)）：引擎的 equip／unequip／dye 已經收 `actor`：關係詳情的穿著區加入口（原因句讀引擎）。夥伴自己的角色卡（留 (4)）不做。測試：替夥伴脫下一件，引擎的狀態跟著變；鎖住的那一格灰掉、原因是引擎的句子。

## 【後】等引擎的組回來

13. **永晝園的標頭與往下一層**（介面審查 M3、S2；M6-ui-evergleam 留 (a)）【等丁 19】：`EvergleamHead.vue:20` 改顯示 `boss_name`；`evergleamView.ts` 的 `EVERGLEAM_LAYERS`、`origin` 的算法、`TOLL_BLOCK`、`withTollGate`、`stayCost` 拿掉，改讀引擎的 `layers`、`origin`、`tollBlock`、`stayLine`。測試：標頭的字不是 id（斷言等於內容表的名字）；帳沒結清時「往下一層」灰掉、原因等於 `tollBlock`。
14. **暗礁的成功率**（介面審查 S7、S8）【等丁 20】：`outsideView.ts:32` 的 `chanceText` 照引擎固定的 0～1 單位顯示（不再猜）；`ReefPanel.vue:39`、`:45` 選了協助的人之後顯示 `chance_with`，不再寫「另加」。測試：顯示的成功率等於引擎預覽的值。
15. **格子上的標記**（M6-ui-sites 留 (2)；介面可選 7）【等丁 21、庚 7】：要地、區域、網內地圖的標記改讀視圖的 `markers`，`siteView.ts:133` 的 `siteMarkerLayout`（「沒寫 marker 就標在第一個 E」）與直接讀 Sheet 的地方拿掉。`SiteScreen.vue:74` 由介面決定的預設自動行動（`sites.loot`、`sites.rest`）：引擎視圖有對應欄位就改讀，沒有就照現狀列回報。
16. **改裝**（介面審查 S6；M6-ui-mech 留 `hint.desc`）【等乙 11】：`stores/engine.ts:2426` 起的 `garage.refitChoices` 改用引擎的 `refitOptions`、`refitPreview`、`reframeOptions`（介面不再用 `AUX_TYPES` 篩）；機甲部位挑選顯示 `hint.desc`；車庫用到的型別改從 `@engine/src/features/mech` 拿。測試：放不進的零件灰掉、原因等於引擎的句子。
17. **穿著與打工**（M6-ui-people 留 (1)(2)；fix-carry-ui 留「dye 報價」）【等乙 13】：打工對話框的制服改讀 `JobView.uniform`（store 不再自己拼）；脫下的灰掉原因改讀 `unequipBlock`；染色的價錢改讀 `dyeQuote`。測試各一條。
18. **任務**（介面審查 S11；M6-ui-quest 留 (1)(2)(4)(5)）【等丙 5、丙 8】：`QuestDialog.vue:117`、`:75` 的句子改讀 `leaveBlock`；BoardDialog 的「接」照 `BoardPost.block` 灰掉；日誌「看過」改走引擎的 `quest.seen`（store 的暫記拿掉，讀檔後還在）；任務標記改用 `questMarkers` 的 `at`（不再 1＋N 次問）；`orphans` 改用 `questOrphans`。測試：灰掉原因句沒有 `story:`、`fd_`、`oth_` 開頭的鍵；看過的任務讀檔後還是看過。
19. **私處改進引擎**（介面審查 S5）【等丙 10】：`AdultTab.vue:28-48` 改用引擎的 `creation.private`（`g.character.privates` 這份舊欄位拿掉或只留給沒有引擎的舊畫面，寫明）。測試：改完之後引擎的 `adultLookText` 照新的寫。
20. **B043：不 import 引擎功能的內部檔**【等乙 11、丙 8、丙 10】：`stores/engine.ts:25`（`quest/model` 的 `readStore` → `questOrphans`）、`:48`（`mech/parts` → mech 的 index）、`data/types.ts:4` 與 `dialogs/character/AdultTab.vue:4`（`creation/model` 的 `LookPrivate` → creation 的 index）。驗收：`engine/tests/smoke/m5-layers.test.ts` 的 B043 那一條綠。
21. **輿論戰、頻道、貞網局的欄位**（fix-carry-ui 留）【等庚】：編輯台座位數讀 `desk_max`；`reserve`／`passives` 的說明讀 `need`／`out`；對手步驟讀 `label`；`stores/engine.ts:2875` 的通用公關備用句拿掉，讀引擎的 `desc`；頻道編制的候選人讀 `staffCandidates`；一集預覽顯示 `events`；敵意列顯示 `floor_days`。測試各一條（數字與句子等於引擎的）。
22. **存檔設定與戰鬥的唯讀視圖**【等甲一 3、11；乙 9；丙 4】：存檔設定畫面（UI.md 第 15 節）的 NPC 的日子三項與穿著鎖，確認存讀之後還在（引擎改存到存檔規則；介面呼叫的函式名不變，只確認與補測試）；機甲畫面不再自己 new `BattleRun` 去叫 `mechView`，改用 `Game.battleView()`。
23. **示意包拿掉 engine/data 已經有的**（M6-plan 留「介面示意去重」；M6-ui-outside 留 (d)）【等戊】：`ui/src/data/demo/outside.ts:58-67` 用 `lace()` 補的 11 隻敵人拿掉（戊已經搬進 `engine/data/world/enemies.json`）；示意的渡口與群落用永不成立的 `when` 藏起來的寫法，正式的 `ns_wall_ferry` 有 `when` 之後改成只在示意需要時加。測試：示意局載入沒有重複 id 的警告；`wreck_rule`／`reef_rule` 點名的敵人都查得到。
24. **掃描、說明與結算頁**（介面審查 S3、S13；M6-ui-evergleam 留 (b)）：(a) 掃描測試擴大到真的會出現的畫面：永晝園的選項也掃 `SubnetScreen`；`Math.random` 的掃描套到 `ui/src` 全部（己 4 列的兩個暫留檔明列為例外）；(b) `ui/README.md` 補 ui-mech、ui-outside、ui-evergleam、fix-carry-ui、ui-look-merge、示意包去重、本批的段落，各自留下的事列在段落末；(c) 永晝園的散場結算頁：引擎收尾的報告已經有內容（層數、帶走的、沉溺）就做一頁，沒有就列回報（不在介面算）。

## 驗收

- `cd ui && npm run typecheck` 0 錯；`npx vitest run` 全綠（0 紅；有引擎造成而介面不能修的，逐條寫原因與該誰修）。
- 每一條至少一條行為測試；新增的掃描只做負向檢查。
- README 跟上（己 24）；回報列：做了哪幾條、做法與工單不同的地方、留下的事（含要引擎補的欄位）。

## 設計書要跟著改的（總指揮同步）

- UI.md：永晝園標頭（層主傾向的名字）、暗礁成功率（顯示選了協助之後的值）、任務日誌沒有線索欄、存檔設定（NPC 的日子三項與穿著鎖在存檔規則）、載具的畫面在 M7 之前是暫留。
