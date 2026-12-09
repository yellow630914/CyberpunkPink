# 0ak：介面接上收合的查詢，拿掉和引擎重複的處理

- 交給：cpp-ui（小）。不變式 2794～2795（dev/invariants.md「0ak」）。沒有動 engine/。

## 改了什麼

1. `ui/src/stores/engine.ts` 的 `media.byReport()`：鍵改成 `resolveReport(game.state, r.source.report)?.id ?? r.source.report`，戰鬥或活動結束那一則對得到錄影紅點。
2. 任務鏈清單：介面裡找不到「由任務鏈的格子找報告」的地方（`ChainBar`、`ChainFlow` 只讀 `steps` 與引擎的 `ChainRun`，工作坊的鏈頁只讀模板與 `chainUses`，沒有人讀 `state.chains` 或 `Report.chain`），沒有東西要改。介面將來要做就用 `resolveChainReport`。
3. `describeChanges` 直接回 `k.changes.describe(s, changes)`，刪 `ITEM_KINDS`、`stackName`；刪 `lib/peopleView.ts` 的 `withoutPassers` 與它用的 `PASSER_ROLE`；store 的 `people.nearby()` 直接回 `nearbyPeople`。
4. docs/art/UI.md 紀錄分頁那一列拿掉「⚠ 介面待改」。

## 測試

- `tests/media/M5-ui-media.test.ts` 新增「不變式 2794」：沒被收的鍵不變、store 用 `resolveReport`（原始碼比對；收合本身引擎的 `0af-fold-refs` 已測）。
- `tests/fix/FIX-ui-1.test.ts`、`tests/people/M6-people-ui.test.ts`：只測 `withoutPassers` 的兩條改成看元件原始碼與 `people.nearby()` 結果；0n 的 `describeChanges` 名稱測試不改，照樣過。
- 跑過 media、log、quest、chains、people、FIX-ui-1：12 檔 203 條過；`vue-tsc --noEmit` 0 錯；`tools/docs/check.py` 0 個問題。
