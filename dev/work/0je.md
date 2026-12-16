# 0je：0iz 剩下的小介面問題（地點與人在哪）

來源：測試 session 瀏覽器實測（`0iu-filters.md` 新問題 4、8；`0iu-misc.md` 新問題 3）。只修文字與顯示，不新增系統。

## 問題與改法

1. **坐地鐵到站後，頂端列與紀錄的地點還寫出發站**
   - 原因：引擎的 `state.location` 在車上本來就不動（還是上車的街區），下車才用 `move` 搬到那一站（設計如此）。所以到站後狀態列、日誌的地點都讀到出發站。不是顯示讀錯，是沒有任何東西說「現在停在哪一站」。
   - 改法（最小）：不動 location。`transit/view.ts` 新增 `rideWhere(k, state, index?)`，回 `[區名, 線名・站名站]`（只有在車上 aboard 才有，月台上是 null）；`RideView` 多一欄 `where`。`transit/index.ts` 掛 `report.where`（rank 5，核心既有的掛點，報告的 `location.label`）：在車上的每份報告寫現在停的站；「坐一站」那份報告用草稿裡的站序，寫到站之後的那一站。
   - UI：`ui/src/stores/game.ts` 的 `districtName`、`blockName`、`placeLabel` 在車上時讀 `eng.transit.ride().where`（頂端列顯示「鏽帶・地鐵紅線・東門站」這類）。沒改 `stores/engine.ts`。

2. **琥珀在街上時說話面板寫「琥珀不在這裡。」，名冊寫「現在在這一塊（半夢…）」**
   - 原因：`npcs/cells.ts` 的 `nearBlock`，人在格子圖上但不在 gridPeople 時一律「不在這裡」；店裡的人在街的格子圖上本來就不出現。
   - 改法：新增 `inFacilityHere`：他現在（出沒表）在這一塊街區的某一間設施裡，就回「<名>在<設施名>裡：走進去找找。」，設施名照街區內容的設施（標記或種類），和名冊同一個寫法。通用，不只琥珀。不在這一塊的人照舊「不在這裡」。

3. **第 1 天 19:28 走進半夢看不到琥珀**
   - 查證：寫了探針（正式世界、歡場、第 1 天 19:36 進半夢）：琥珀在店裡（gridPeople 有她，dist 4），只是 `seen: false`（店內視野），這是看不到、不是不在。出沒表（`b_kabuki42_mid_north` F1，時段 prime、late）第 1 天就生效，不是第一天旗標或機率問題；0g9 工單與待修清單寫的「第 1 天約 23:00 才出現」是推測，實際是第 1 天 19:00 就在。
   - 結論：資料與出現邏輯沒問題，沒改。進店後說話面板與名冊本來就寫「在這一塊裡，只是你現在看不到：走近一點找找。」（0iu-C）；街上時第 2 點補了指路句。第 2 天 21:16 看得到是視野與她站的格子不同（每個時段重挑格子），不是出現邏輯。待修清單那句「約 23:00」可以刪（總指揮決定）。

## 不變式（3630～3631）
- （3630）坐在車上時，路線條的 `where` 與每一份報告的 `location.label` 寫現在停的站（區名、線名・站名站），`state.location` 不動、下車才搬；月台上沒有。測試：`engine/tests/features/M2-transit.test.ts` 的「在車上的地名」。
- （3631）人在這一塊街區的設施裡、主角站在街上時，對他做事的原因句是「<名>在<設施名>裡：走進去找找。」，不寫「不在這裡」；不在這一塊的人照舊。測試：`engine/tests/features/0je-place-text.test.ts`。

## 驗證
- engine：`M2-transit.test.ts`、`M2-transit.boundary.test.ts`、`M6-people-ride-home.test.ts`、`0je-place-text.test.ts` 通過。
- `vue-tsc --noEmit`、engine `tsc --noEmit -p .`、`python3 tools/docs/check.py` 見回報。

## 拿不準
- 頂端列在車上寫成「區名・地鐵紅線・東門站」（區是那一站所在的區）；若想只寫「地鐵紅線・東門站」要改 `rideWhere` 的第一格。
- 沒有 UI 單元測試（顯示只是讀引擎的 `where`）；引擎測試已涵蓋這個值。
- 日誌過去的報告不會回頭改（只有新的報告帶 label）。
