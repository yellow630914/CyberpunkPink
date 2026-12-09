# 0au：租房清單標「你住這裡」、睡醒提示句、移動報告的地點（介面實際操作 U 剩下的 (1)(2)＋使用者裁決 (1)）

- 交給：cpp-feature／cpp-ui（2026-12-09，總指揮派工）。
- 來源：dev/待修清單.md「U（介面…剩下的）」、docs/log/DECISIONS.md 2026-12-09「介面實際操作的五個待定（1）」。
- 不 commit、不 stash；不改 `ui/src/stores/engine.ts`（0as 獨佔）、`engine/src/shell/ai`、`engine/src/core/rules`、`engine/data/prompts`、`tools/import`、`engine/packs`；不改 `dev/待修清單.md` 的表格。不變式寫「(待編號)」。

## 1. 租房清單標出「你現在住的這間」

- 引擎：`engine/src/features/home/view.ts` 的 `Listing` 多一個 `current: boolean`（這一處是不是現在的家，即 `readHome(state).main`）。
- 介面：`ui/src/dialogs/RestDialog.vue` 租房清單那一列標「你住這裡」，那一列不放「租」鈕、改寫「你已經住在這裡了。」。住處抬頭「已付押金」的說明（開局給的住處押金 0）保留。
- store（`ui/src/stores/engine.ts`）的 `rest.residences()` 目前不是走 `listings`，是自己組 `ResidenceView`；這次不能改 store，元件先用既有的 `e.rest.home().id`（引擎 `homeOf` 給的）比對。交回報告建議 store 之後直接帶 `current`。

## 2. 睡醒的提示句

- `engine/src/features/rest/ops.ts` 的 `sleepGapBlock`：改成「剛睡醒，要再過 N 小時才能再睡；累了可以先喘口氣。」N 用 `spanText`（照實算，不到一小時寫「45 分」）。
- `engine/src/features/sites/areaRun.ts` 的 `campBlock`：同類句子（營地版）：「剛在營地睡醒，要再過 N 才能再睡；累了可以先短休。」
- 更新測試的期望字串。

## 3. 移動報告的 location

- 規格：`docs/systems/DATA.md` 任務點「走進」的定義明寫「動身前（報告自己的 `location`）」，報告的 `location` 是做之前的位置；到了哪裡看報告的 `location` 變更（`{ op: 'location', to }`）。所以**不改引擎**。
- 介面：`logEntryOf` 已用 changes 補救（0ao）；封存列（`archiveRows`）沒有 changes，改用「下一則的 location」（下一則動身前的位置就是這一則做完之後的位置）。

## 驗收

- engine：相關測試（rest、sites 營地、home view）與 `npx tsc --noEmit`。
- ui：相關測試與 `npx vue-tsc --noEmit`。
- `python3 tools/docs/check.py` 0 問題。
