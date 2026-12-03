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
