# B122：任務線自己的委託做完，故事系列不記 done，成員從備忘錄消失
- 發現者：cpp-tester-whitebox（白箱第 2 批 series：`wb2-series` W2-S8）
- 嚴重度：小（不卡；少記一筆 `series.done`，備忘錄「任務」頁照系列分組時，任務線的委託做完就不見了）
- 規格出處：DATA 20.4 節（故事系列由任務線推出來，成員是那條線與 `series` 等於它的委託；成員的 `status` 有 `done`、`failed`）；DATA 20.2 節最後一點（做完或失敗記進 `state.ext.series.done[成員]`）；SERIES 第 4 節「故事系列與傳奇系列由任務線推出來，不寫資料」。
- 實際行為：`engine/src/features/series/index.ts` 的 `membersOfEnd`（`activity.end` 用）只在 `dataSeries(k)`（資料寫的系列）裡找成員；`origin.by === 'quest'` 那一條同樣只看 `dataSeries`。推出來的故事系列（`seriesDefs` 才有）不在裡面，任務線開的委託做完或失敗時不記 `series.done`。`memberStatus` 對這件委託：進行中是 `active`（看活動），結束之後 `done` 沒記、沒有 `issuer` 也不是 `waiting` → `null`（不列）。任務線本身沒開著時，整個系列也跟著從 `seriesLog` 消失。
- 預期：結束之後那件委託在故事系列裡是 `done`（失敗是 `failed`）。
- 重現：`engine/tests/whitebox/wb2-series.whitebox.test.ts`「W2-S8 … 任務線開的委託做完：故事系列裡那件是 done（B122）」（假資料在同一個檔：任務線 `fx_wb`、委託 `cm_wb_q` 的 `series` 是 `fx_wb`；`g.launch('commission', { def: 'cm_wb_q' }, { by: 'quest', ref: 'fx_wb' })`、三個階段打完）。拿到 `{}`，預期 `{ cm_wb_q: 'done' }`。
- 修法：`membersOfEnd` 的 `origin.by === 'quest'` 那一條改在 `seriesDefs(k)`（資料寫的系列加推出來的故事系列）裡找同 id 的委託成員；推出來的成員沒有 `on_done`／`on_fail`，只記 done。`fixer`／`series` 兩條帶的是資料寫的系列 id，不動。`series.done` 的 apply 本來就只記第一次，同一件同時是資料系列與故事系列的成員時不會記兩次。
- 測試：`wb2-series` W2-S8 由 `it.fails` 改成 `it`；不變式 4011（dev/work/whitebox-2.md）。
- 狀態：已修（白箱第 2 批；編號待總指揮確認）。
