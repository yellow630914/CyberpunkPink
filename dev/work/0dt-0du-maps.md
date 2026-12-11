# 0dt + 0du：區域地圖、城市地圖重畫與設施圖標

狀態：實作完成，**等 `ui/src/stores/engine.ts` 接線**後才看得到新畫面（目前走後備）。

## 做了什麼
- 引擎（唯讀檢視，不改規則）：
  - `engine/src/features/world/region.ts`：`regionView(k, state, districtId?)`，從目前街區 BFS 排版，出口方位決定鄰居位置；衝突或斷開的塊放到最近空格並標 `uncertain`，不報錯。設施、地點與區域入口數只列看過的街區；車站一律列；`outs` 是出區出口（含 `closed` 原因）。
  - `engine/src/features/transit/network.ts`：`networkView`（路線、停靠、累計分鐘、換乘、步行段）與 `routeBetween`（Dijkstra：平均候車、停駛線排除、步行邊）。`WALK_MINUTES_PER_BLOCK = 8`（同街區 4）為估計常數。
  - `FacilityDef.icon?`（只檢查格式）；`block.json` 與 DATA.md 加 `icon` 欄；匯入把轉乘線的站寫上線種圖標，pack 已重建。
  - 測試：`engine/tests/features/0dt-region-network.test.ts`（8 項）。
- 圖標（0du）：`tools/art/subjects/basics.py` 新增 19 個設施圖標（共 50）；sprite 與 icon-centers 已重生並複製到 `ui/`。`ui/src/lib/facilityIcon.ts` 把 47 種設施類型對到圖標，`worldView.facilityIcons` 改用它（`f.icon` 優先）。
- UI：`RegionMap.vue`、`CityTransit.vue`、`BlockPanel.vue`（右欄從舊 CityDialog 抽出，原 data 掛鉤都在）、`CityDialog.vue` 改成「區域／城市」兩頁；`lib/mapApi.ts`、`lib/mapView.ts`；`tokens.css` 加 `--ln-*`、`--map-site`；工具列「城市」改「地圖」。
- 測試：`ui/tests/world/0dt-0du-maps.test.ts`（12 項）；改了四個舊測試的引用字串。

## 要補的 store（本單沒動 stores/engine.ts）
```ts
import { regionView as worldRegion } from '@engine/src/features/world'
import { networkView as transitNetwork, routeBetween as transitRoute } from '@engine/src/features/transit'
// world 內：
region: (district?: string) => { void state.value; return worldRegion(game.k, game.state, district) },
// transit 內：
network: () => { void state.value; return transitNetwork(game.k, game.state) },
route: (from: string, to: string) => { void state.value; return transitRoute(game.k, game.state, from, to) },
```
接上後 `lib/mapApi.ts` 自動生效；之後可刪後備 `CityMap` 與 `city-map.svg`。

## 新不變式（3137～3138）
- 3137：區域排版不丟棄也不報錯：任何出口配對正確的資料都排得出圖，衝突的節點標 `uncertain`。
- 3138：未看過的街區不洩漏設施與地點名稱。

## 重驗步驟（給測試 session）
1. 接好 store 後，用正式世界開局，網址 `#/?dialog=city`（城市頁加 `&tab=city`），寬 390 與 1280（deviceScaleFactor 1）各截圖。
2. 區域頁：上方區切換列可切區；目前街區有「你」標示；看過的街區有設施圖標、未看過的虛線框且沒有設施名；出區箭頭在節點右上，點了切到那一區；手機上圖可橫向捲動並自動置中在你。
3. 城市頁：查路線選起訖（例：蜂巢天井 → 舊港碼頭，約 47 分、轉乘 2 次）；路線卡有站、轉乘標籤；步行段是灰色虛線；「怎麼去」有計程車、開車。
4. 街區圖與右欄設施圖標：加油站、澡堂、賭場、警局等不再是通用圖標；轉乘線車站用線種圖標。
5. 跑：`engine/tests/features/0dt-region-network.test.ts`、`ui/tests/world/` 全部。
截圖（我這邊用 shim 接引擎拍的）：scratchpad `0dtu/` 下 `region-1280.png`、`region-390.png`、`city-1280.png`、`city-390.png`、`icons.png`。

## 需要使用者決定
- 區域圖：未看過的街區只顯示名稱（虛線），地點入口只數個數不給名；若要完全隱藏未看過街區請告知。
- 步行時間 8 分／街區是估計常數。
- 工具列標籤由「城市」改「地圖」。
- 後備 CityMap 與 city-map.svg 何時刪。
