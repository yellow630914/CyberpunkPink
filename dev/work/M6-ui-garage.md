# M6-ui-garage

- 交給：cpp-ui（sonnet）
- 目標：機甲整備的對話框（`GarageDialog`、`MechDialog`）從假資料換成引擎：機庫、全身圖、耐久條、三種槽、修理估價、大修、換裝、升級、換骨架、緊急處理、領走與車庫、帳單的整備費一行；通用備援路線的清單；出發前的機甲摘要。
- 規格出處：UI 9.1 節（機甲整備）、3.10 節（帳單）；CRAFTING 15.7 節（畫面要顯示的東西）；ITEMS 14.6 節；COMBAT_SYSTEM 9.4 節「戰鬥之外」；dev/adr/0021 第三節、第十二節。
- 可以改的路徑：`ui/src/`（`dialogs/GarageDialog.vue`、`dialogs/MechDialog.vue`、`lib/garage*`、`data/garage.ts`（拿掉或縮成示意）、`stores/engine.ts` 的機甲那一段、帳單的一行、`data/demo/`）、`ui/tests/garage/M6-ui-garage.test.ts`（新）、`ui/src/data/garage.test.ts` 等跟著改。
- 可以用的介面：mech 匯出的 `ownView`、`garageView`、`repairQuote`、`routeOffers`、`mechsOf`；入口 `mech.repair`、`mech.overhaul`、`mech.refit`、`mech.upgrade`、`mech.reframe`、`mech.patch`、`mech.garage`、`mech.take`、`mech.stow`、`mech.buy`、`mech.reboot`；帳單的 `BillLine`（`mech_upkeep`）。
- 不可以做的事：不改 `engine/`；不在元件裡算修理費、耐久上限、回合數（全部讀 view）；共同的規定見 dev/work/M6-plan.md（第 11 條示意模式）。

## 要做的

1. **機庫**（左欄）：每具一列（名字、級的顏色、牌子、機師、在哪：背著、車上、車庫、整備坑；狀態與耐久）；核心不會壞的提示；點一列切換。
2. **全身圖與耐久條**：骨架名、牌子、級、要的同步與「機師的同步夠不夠」；耐久條分段（骨架、板材、技能加值、欠整備費扣掉的）；狀態四段（W83）。
3. **三種槽**：武器掛點、板槽、輔助槽，每格裝了什麼；點空格或已裝的開選擇（背包裡合用的），換之前預覽耐久、命中、持續、回灌怎麼變（讀引擎給的預覽；引擎沒給預覽的欄位列在回報）。
4. **修理與大修**：兩欄估價（自己修：錢、板材、時間、DC、成功率；送修：錢、板材、時間），可以只修一部分；不在能修的地方時整頁的原因句（讀引擎）。
5. **升級、換骨架、緊急處理、領走、放回車庫、放上車**：按鈕與灰掉的原因都讀引擎。
6. **備援路線**：在整備坑（墳場）列這一週的三具；標售的日子與擔保夠不夠；黑市拍賣的一筆（出價與交涉）；買的時候指定機師（只列還沒有機甲的機師）；重啟核心。
7. **帳單**：每週帳單多「<機甲名>整備」一行（夥伴的寫人名），欠的週數。
8. **出發前**（委託的召集或戰鬥前的準備，現有的畫面放得下就放）：每位機師帶著哪一具、能不能啟動的五項各自的結果。
9. **示意模式**：開新局的選項「開局給一具機甲」（只有示意模式開著才出現；用 `mech_grant`）；`data/garage.ts` 的假資料拿掉，必要的示意骨架放 `data/demo/`。

## 驗收條件（`ui/tests/garage/M6-ui-garage.test.ts`，用引擎跑）

- 示意模式開局拿一具：機庫有一列、數字和 `garageView` 一樣。
- 修理兩欄的數字和 `repairQuote` 一樣；按送修之後耐久、錢、板材、時間都照引擎變。
- 換一件板材：預覽與實際的耐久一樣；拆下來的回背包。
- 備援路線三具與標售的日子讀引擎；沒有可以當機師的人時整頁灰掉、原因句對。
- 帳單多整備費一行。
- 掃原始碼：`GarageDialog`、`MechDialog` 不再 import `data/garage.ts` 的假資料、沒有修理費的算式。
- `vue-tsc` 0 錯。

## 依賴

M6-mech-own、M6-mech-garage。

## 完成時回報

改了哪些檔、測試結果、引擎缺的 view 欄位（預覽、估價）、UI 9.1 與 CRAFTING 15.7 要跟著改的地方。

## 做完了（2026-12-03，cpp-ui）

- **新檔**：`ui/src/components/garage/{MechList,HullFigure,SlotsPanel,RepairPanel,ChangePanel,RoutesPanel,StartSummary}.vue`、`ui/src/lib/garageView.ts`（只排字與耐久條寬度）、`ui/src/data/vehicles.ts`（載具目錄，從舊 `data/garage.ts` 拆出）、`ui/tests/garage/M6-ui-garage.test.ts`（15 條）。
- **改的檔**：`dialogs/MechDialog.vue`（整個重寫，三頁：機庫、備援路線、出發前）、`dialogs/GarageDialog.vue`（改讀 `data/vehicles`，被打爛的載具修理從 MechDialog 搬到這裡）、`dialogs/BillsDialog.vue`（整備費那一行多「欠了 N 週」）、`stores/engine.ts`（新的 `garage` 轉接、`DemoOpts.mechOwn`、`simulate` 預覽）、`stores/game.ts`（拿掉假機甲 `mech`，留 `wrecked` 載具清單）、`screens/NewGameScreen.vue`（示意選項「開局給一具機甲」）、`data/demo/mech.ts`（野馬 II～IV 系列、偵察機、獵犬、機甲武器、板材與四種輔助零件、殘件、`mech_rule` 只補備援路線清單、`demoMechOwnChanges`）、`data/demo/world.ts` 與 `facilityTypes.ts`（修車廠、真白的車廠 `mech_service: 'shop'`，新增舊港「機甲墳場・整備坑」`yard`）、`data/districts.ts`、`ui/README.md`。刪掉：`data/garage.ts`、`lib/garage.test.ts`（舊假資料與它的測試）。
- **測試**：`ui/tests/garage/M6-ui-garage.test.ts` 15 條全過；UI 全套（74 檔、1159 條）過；`vue-tsc` 我這邊 0 錯（剩下的錯在 `engine/src/features/work/`，是同時在跑的 M6-partner-work）；`npm run build:preview` 過。
- **引擎缺的 view 欄位 / 想要的東西**（沒有改引擎）：
  1. 換裝沒有「預覽」入口：我用「複本上套 `refitDraft` 的變更再問 `garageView`」自己做（`stores/engine.ts` 的 `refitPreview`），結果是引擎的數字，但每次滑過一件就跑一次報告。想要引擎給 `refitPreview(k, state, opts)`。
  2. 換裝的候選清單（背包裡放得進這一格的）沒有引擎入口：我讀背包與 `part` 內容的 `type`（板槽 = `plate`、輔助槽 = `AUX_TYPES`）過濾，再用 `refitBlock` 問能不能裝；「哪些零件算這個槽的」是一點規則，想要引擎給 `refitChoices`。
  3. `garageView.frame.brand` 是勢力 id，名字我用 `content.get('faction')` 查；`RepairColumn`、`GarageSlot`、`RouteView`、`BuyOpts` 型別沒從 `features/mech` 匯出（我在 UI 用索引型別湊）。
  4. 換骨架沒有候選清單：我列內容裡所有 `mech_frame` 各問一次 `reframeQuote`，想要引擎給「可換的骨架」。
  5. 重啟核心、領走、放上車的 `mech.*` 報告的 `outcome.result` 我只讀 `rebooted`／`failed`（沒有別的欄位）；成功率顯示用 `check.chance`。
- **UI 9.1、CRAFTING 15.7 要跟著改**：9.1 的整備畫面現在是三頁（機庫／備援路線／出發前），載具那一列已搬回修車廠對話框；15.7 的「換之前預覽」是耐久上限、現在耐久、持續回合、回灌四檔、輔助效果、出廠武器（`previewRows`）。「每週的帳」那一區改成只列欠幾週與開帳單的按鈕（金額在帳單裡）。
- **介面裡仍有的規則（回報給 cpp-architect 搬進引擎）**：載具（`GarageDialog`、`data/vehicles.ts`）的買賣價、二手 ×0.65、被打爛的拖車費與修理費（目錄價 15%、自己修半價、DC 10＋級×2、`Math.random` 擲骰）全是介面自己算的，載具還沒有引擎功能；`stores/game.ts` 的 `vehicles`、`wrecked` 同。
- **沒做**：出發前的摘要只放在 MechDialog 的第三頁與可重用的 `StartSummary` 元件，沒有塞進委託的召集畫面與戰鬥前的準備（現有畫面沒有放得下的位置，要動 commission 的畫面，留給 M6-ui-quest／ui-mech 順手放）；機庫的「家裡的整備架」與車庫路徑在測試裡只驗了「沒有家時灰掉」，home 的車庫實際走通沒測（需要完整家園內容）；帳單頁的整備費只加了欠週數的標籤，名字與式子本來就是引擎的 `BillLine`。
