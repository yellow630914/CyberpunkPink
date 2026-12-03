# M6-wall-colony：牆邊的群落「渡口」

使用者 2026-12-03 裁決（DECISIONS 同日）。設計書：CYBERSPACE 8.6 節「過牆的實作」「一趟潛水」「牆邊的群落：渡口」、DATA 第 10 節（`colony` 欄位、`colony_rule`）、NPCS 8.3 節。全部標「⚠ 待實作（M6-wall-colony）」。

**排程**：等 M6-trace-scope（動 wreck）與 M6-deep-seas（動 deep）都合併後才開工。

## 範圍

- `features/wreck`：過牆成功後 launch 改成 colony `{ kind: 'colony', setup: { from: 'wall' }, origin: { by: 'wreck', ref } }`，目標是內容裡唯一的 `colony.wall: true` 的群落；沒有渡口（或沒有群落功能）時退回現在的行為（直接 launch 深海 `from: 'wall'`），並在回報寫明。
- `features/colony`：
  - 格式：`colony.wall: true` 不寫 `axis`／`doors`／`residents`；最多一筆；地圖至少 `wall_ais` 個 `rogue_spot`、至少一個 `colony_rest`；`colony_stall` 選填；不能有 `colony_door`／`rogue_door`。違反是載入錯誤。
  - 進入：`from: 'wall'` 或 `from: 'deep'`（回渡口）到渡口都不查 `enter_sink`。四軸群落照舊。
  - 三位流竄 AI：進入時從居民（排除五位中間人；中間人的判斷照 NPCS 8.2／`rogue_ai` 現有欄位，讀不到就在回報寫讀法）抽 `colony_rule.wall_ais`（3），篩選關掉的不抽，用可重現的 rng；存檔記這一次的名單，離開再進才重抽。觸發點 `colony` 的 where 帶 `{ site, wall: true, ais }`；`rogue_spot` 的「搭話」發 `colony_ai`（範圍 `rogue_ai`，where `{ site, rogue }`）。
  - 長休格「睡一覺」：生命值全滿、感載歸零、餘韻全消、RAM 回滿，不動沉溺；花 `rest_minutes`（480）；每次進來一次（用過灰掉「這次已經睡過了。」）；報告 `colony.rest`。不呼叫現實長休（不發 agent_night、不清 rel_pending、不重設上次長休時間）。
  - 攤子：「看看攤子」發 `colony_stall`（where `{ site }`）；沒有事件回應時灰掉「攤子上今天什麼也沒有。」。
  - 入口：「潛入深海」launch deep `{ from: 'colony' }`、origin `{ by: 'colony', ref }`（沒有深海功能灰掉「海還沒有開。」）；「前往<固定子網>」照四軸群落；渡口沒有「回到海流」。
  - 離開：只有潛入深海與拔線（照深海的沉溺拔線規則）。
  - `colony_rule` 加 `wall_ais`（3，0～10）、`rest_minutes`（480，0～1440）。
- `features/deep`：
  - trip.ts 的入口條件接受 `from: 'colony'`（新的一趟，深度 1）。
  - 三選一加「回渡口」：有渡口時每個海域都列、不查沉溺；選了這一趟以收尾 `colony` 結束（新的收尾種類，人不登出、東西在身上），`deep.end` 報告照發，然後 launch 渡口 `{ from: 'deep' }`。
- 內容：一筆渡口的 `net_site`（id 自訂，例如 `ns_wall_ferry`）與它的地圖（入口 E、3 個 `rogue_spot`、1 個 `colony_rest`、1 個 `colony_stall`；一張小圖即可）。攤子事件 `nt_colony_stall` 的內容交 M6-data-rules，這張只用測試事件驗收。
- 不改核心（L0～L5）。

## 驗收

- 過牆 → 到渡口（不查 50）→ 潛入深海 → 走完一個海域 → 回渡口 → 睡一覺 → 再潛入深海是深度 1 的新一趟。
- 三位流竄 AI：篩選關掉的不出現；不足三位照放；同一次停留名單不變，重進重抽；同種子可重現。
- 長休格的效果與一次限制；沉溺不變。
- 四軸群落的既有測試全綠（`enter_sink` 照查、「回到海流」照舊）。
- 沒有渡口內容時，過牆照舊直接進深海（舊測試不動）。

## 設計書要跟著改（回報給總指揮）

拿掉上面三處的 ⚠ 標記；照實作的讀法補細節（例如中間人怎麼排除、渡口的 id）。
