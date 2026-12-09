# 0ax：介面跟改（0au、0at 交回的四項）

- 交給：cpp-ui（2026-12-09，總指揮派工）。獨佔 `ui/src/stores/engine.ts`。
- 不 commit、不 stash；不改 engine/、tools/import、engine/packs；不改 `dev/待修清單.md` 的表格。沒有新增不變式（待編號：無）。

## 項目

1. 住處「現在的家」：`ResidenceView` 加 `current: boolean`（store 用 `homeFx.readHome(state).main` 比對，和引擎 `listings` 的 `current` 同一個定義）；`RestDialog.vue` 改讀 `r.current`，不再用 `e.rest.home().id` 比對。
2. 封存列最後一則的地點：`archivedRows` 傳 `state.value.reports[0]?.location`（`state.reports` 是舊到新，`[0]` 是最舊的完整報告，緊接在封存的最後一則之後）。
3. 物品名與等級徽章重複：只在旁邊有等級徽章的地方用 `withoutGradeMark` 去掉名字尾巴的羅馬數字（資料不改）。ShopDialog 買與賣、GearTab 快取格與裝備詳情、BagDialog 詳情、GarageDialog 車輛、MechList、HullFigure、RoutesPanel、ItemSlot（showName 且有徽章時）。
4. 移動同步任務鏈列：`world.walk` 在 `gridMove` 之後呼叫 `refresh()`（狀態與步驟複本）。走路不換鏈，所以不碰 `run()` 同步段的新鏈處理（0as U28）。

## 測試

- `ui/tests/fix/0ax-ui-followups.test.ts`。
- 相關：`npx vue-tsc --noEmit`、`python3 tools/docs/check.py`。
