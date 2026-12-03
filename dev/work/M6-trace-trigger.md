# M6-trace-trigger：觸發點 `trace`（追蹤度跨門檻）

使用者 2026-12-03 選 B（DECISIONS 同日）。設計書：EVENTS 3.1 節 `trace` 一列、EVENTS_CITY「委託副本內」的 `cm_net_trace30`／`60`／`90`。

## 範圍
- `features/netrun/close.ts` 的 `thresholdDraft`：追蹤度往上跨過 t1／t2／t3（30／60／90）的那一刻，各在那份報告的 `triggers` 加 `{ point: 'trace', where: { ...where, trace: 30|60|90 } }`。同一趟同一道門檻只發一次（t1、t2 用既有的 `t30`／`t60` 旗標；t3 另記一個旗標，不要用 `located`——沉船帶 `pursuit: false` 沒有 `located`，但也要發）。一步跨過兩道時兩個都發，由低到高。
- 只在有追蹤度的一趟（`runRegion(...).pressure === 'trace'`，M6-trace-scope 之後已只剩委託與沉船帶）。
- netcombat 裡追蹤度跨門檻：若戰鬥的 `field.trace` 跨門檻時 netrun 那邊也會在戰後的 `thresholdDraft` 看到，確認只發一次；若戰鬥裡跨過、戰後才結算，照戰後那份報告發即可，寫進回報。
- 觸發點名稱要登記到導演認得的清單（若有清單；找 `enter_floor` 在哪登記）。不改核心；若觸發點清單在核心，回報給總指揮，不要動。
- 委託報告逐位元組：沒跨門檻的委託趟報告不變；有跨的多一個 trigger（預期）。

## 驗收
- 委託子網追蹤度 25→35：發一次 `trace`（30）；再 35→65：發 60；同一趟再掉回 20 又上 35：不再發 30。
- 一步 25→95：發 30、60、90 三個。
- 沉船帶也發；自己挖的子網（沒有追蹤度）不發。
- 用一件測試事件（requires 追蹤度 30～59、觸發點 `trace`）確認導演會擲到。
- 回報設計書要拿掉的標記：EVENTS 3.1、EVENTS_CITY 三件。
