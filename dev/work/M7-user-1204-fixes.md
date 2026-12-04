# M7-user-1204-fixes（cpp-feature，介面一項交 cpp-ui 或同一位做；總指揮 2026-12-04；使用者「全照建議」）

M7-plan 第 9 節九題使用者全照建議。要改程式的三項：

1. **戒嚴不能付錢過，只能硬闖，DC 20**：
   - 區域狀態的 `bridges.fee` 收 `null`，代表「不收錢、不能付錢過」：要改核心的格式檢查（`core/rules/district.ts`）、欄位表 `engine/data/schemas/district_state.json` 的說明。
   - `features/world/bridges.ts`：`bridgeToll` 回 `fee: number | null`；`fee` 是 null 時 `hereUses` 不列 `world.pay`，`payBridge` 擋下並說「<狀態名>：這座橋不收錢，只能硬闖。」；`worldView().exits[].closed.fee` 跟著可為 null。
   - 資料 `engine/data/rules/district_states.json` 的 `martial_law`：`bridges` 加 `"dc": 20, "fee": null`。
   - 介面（`ui/src/lib/worldView.ts` 的 `hereItems`、封住出口的提示）在 fee 是 null 時不列付錢過的兩項。
   - 設計書 DOWNTIME 第 6 節戒嚴那一列、ADR 0025 第十節補一句。
2. **時段直播接區域狀態**：`features/live/slot.ts` 的 `slotStart` 照一般直播在開播那一刻記 `district_mult`，`viewersFrom`（約 549 行）乘 `viewsMultOf(s)`；開播預覽也顯示。（如果 M7-engine-followups-2 第 14 項已經做了，這項跳過。）
3. **生圖年齡段的提示**：AI 工坊生圖分頁的年齡段，`min` 填低於 18 時那一段照舊被引擎丟掉，介面在那一列消失前（或輸入當下）顯示一句「年齡段要 18 以上，低於 18 的不會存下來。」（`ui/src/components/workshop/ImagePane.vue`）。不改引擎的限制。

其餘六題（每週開始日錯開、沒給數字的倍率、蜂巢東側、鄰里門檻、月台市集現金價、擅自發布用在上架）照暫定，只是把設計書的「暫定」旁補「使用者 2026-12-04 照建議」，不改程式（擅自發布由發文後果的 ADR 處理）。

驗收：每項補一條測試；相關測試、`npx tsc --noEmit`、介面有改加 `npx vue-tsc --noEmit`；不跑全套；不 commit、不 stash。
排程：等 M7-engine-followups-2 回來再派（兩張都碰 world／live／ui）。
