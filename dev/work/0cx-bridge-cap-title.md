# 0cx：還沒裝的橋帶容量；桃桃七號頭銜改「店員」

- 狀態：完成（待總指揮驗收與重建）
- 執行：cpp-ui

## 1. 橋的容量
`ui/src/stores/engine.ts` 的 `gear.info`：設計圖是橋（`kind: 'cyberware'`、`slot: 'bridge'`）時多帶 `bridge: cyberware.capacityOfProduct(game.k, id, undefined, cyberware.cyberRules(game.k).cap_min)`（原廠組合）。`lib/itemInfo.ts` 的 `bridgeCapRows` 畫成容量列。測試 `ui/tests/fix/0cx-bridge-cap.test.ts`。不變式 (待編號)。

## 2. 桃桃七號頭銜（使用者裁決：24 小時營業）
「夜班店員」改「店員」，只改頭銜：`docs/world/NPCS.md`（桃桃七號小節標題）、`docs/content/QUESTS.md`（一處）、`docs/systems/DOWNTIME.md`（一處）、`tools/import/lore/prose.json` 的 comment 與 `reref.json` 的 section（與標題同步）。其他「夜班店員」（街坊生成表、桃桃款式）不是她的頭銜，不改。
重建（build_all）由總指揮做；`engine/tests/data/0cx-peachy-title.test.ts` 在重建前是紅的（正常）。
