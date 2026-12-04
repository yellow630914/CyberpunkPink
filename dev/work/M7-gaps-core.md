# M7-gaps-core（M6 留下的雜項・核心；寫的人 cpp-architect，2026-12-04）

- 交給：**cpp-architect 角色**。改的是 `coreDirs`，要用 opus、xhigh 以上。和 `M7-ai-core.md` 同一次派，先做這一張。
- 目標：
  - 補三個核心的欄位，給 M7-gaps-feature 用：格子用途的「自動」、機體的部位說明、自訂難度的公關點偏移。
  - 寫好 M7-gaps-feature 與 M7-vehicles 的 pending 驗收測試。
- 規格出處：
  - dev/work/M7-plan.md 第 2 節第 4、5 張。
  - dev/status.md M6 收尾段的「留」：部位 `hint.desc` 要戰鬥那邊接 `hullPartDesc`、器靈換彈、questMarkers 多 `at`。
  - DECISIONS 2026-12-04 第一批第 12 條（載具的引擎排 M7）。
  - BALANCE 7.2、7.3（公關點偏移，自訂的範圍是 −3～+3）。
  - UI 15.1（自訂難度）。
  - dev/adr/0012（格子地圖）、0021 第十三節（M6 的掛點表）、0023 P4（`GridUse` 的用法）。
- 前置：**M6 甲二做完、總指揮「己」發布之後**。
- 可以改的路徑：
  - `engine/src/core/grid/registry.ts`
  - `engine/src/core/types/battle.ts`
  - `engine/src/core/state/saveRules.ts`
  - `engine/src/core/index.ts`、`engine/src/index.ts`
  - 測試：`engine/tests/core/M7-gaps-core.test.ts`（新）、`engine/tests/pending/M7-gaps-feature.test.ts`（新）、`engine/tests/pending/M7-vehicles.test.ts`（新）。
  - `dev/invariants.md`、`dev/adr/0024`（文末補記）。
- 不可以做的事：
  - 不改 `engine/src/features/**`、`engine/data`、`ui/`、`docs/`。
  - 不 commit。
  - 核心不讀、不寫任何功能的 `state.ext`。
- 不變式：待甲二重編後分配。

## 要做的

1. **格子用途的「自動」**。
   - `GridUse` 加 `auto?: boolean`。註解照抄：「站上這一格就自動做，不必按（例：要地的搜刮與休息點）。介面看到 `auto` 就在玩家走上這一格時代按一次；`block` 不是 null 時不代按」。
   - 核心不解讀這個欄位，只存、只傳。
   - 現在 `ui/src/screens/SiteScreen.vue` 約 74 行，是介面自己把 `sites.loot`、`sites.rest` 當成自動的。
2. **機體的部位說明**。
   - `BattleHull` 加 `parts?: Array<{ id: string; name: string; desc: string }>`。
   - 註解：「部位（瞄準時可以選的那幾個）的名稱與說明，給選目標的提示用。掛上機體的功能寫（mech 在啟動時寫），核心只存；戰鬥的功能（combat 的瞄準）讀它來填 `hint.desc`，不必 import 別的功能」。
   - `run.mountHull` 照原樣存下來。快照與重播的格式照舊（這是選填的欄位）。
3. **自訂難度的公關點偏移**（BALANCE 7.2、7.3）。
   - `SaveRules` 加 `prOffset: number`。
   - 預設的五個難度照 BALANCE 7.2 那一欄，寫成常數 `DIFFICULTY_PR_OFFSET`：故事 −1、簡單 −1、普通 0、困難 +1、傳奇 +2。
   - 自訂難度：`CUSTOM_PR_OFFSET_RANGE = [-3, 3]`，用 `sanitizeRules` 夾值、取整數。
   - 舊的存檔讀進來時，`sanitizeRules` 會補上預設值，不另寫 migration（照現在 `dcOffset` 的做法）。如果 `validateState` 擋下來，再加一步 migration，`from` 用甲二之後的 `SAVE_VERSION`。
   - 讀它的是 opinion（M7-gaps-feature 第 8 項）。核心只存。
4. **給下游的 pending 測試**：照 `M7-gaps-feature.md` 與 `M7-vehicles.md` 的驗收條件，逐條寫成 `it`。
   - 測試要自帶最小的假資料：骨架、零件、載具（三筆，含一筆便宜的同款）、車店（`vehicle_shop` 兩家，對到兩種設施）、兩個區三塊街區、設施種類、永晝園的區、要地的地圖。照 `engine/tests/helpers` 現有的工廠寫。
   - M7-vehicles 的驗收在 2026-12-04 依 Q11 改寫過（只剩買賣、選車、開車過去、後車廂）。照改寫後的版本寫，不要寫養車費、被打爛、修理、叫車、`has_vehicle` 的測試；反過來要有一條「`k.conditions.kinds()` 沒有 `has_vehicle`」。
   - 只要條件寫成測試讀不出來（例：「畫面看得懂」），就在測試檔開頭的註解列出來，不寫。
   - 每個檔開頭寫：規格出處、對應的工單、跑法（`npx vitest run --config vitest.pending.config.ts M7-gaps-feature`）。

## 驗收條件（`engine/tests/core/M7-gaps-core.test.ts`）

- `GridUse.auto` 從 `usesOf` 原樣傳出來。
- `BattleHull.parts` 掛上之後讀得到；拿下之後跟著機體一起不見；舊的快照（沒有 `parts`）讀得進來。
- `prOffset`：
  - 預設的五個難度各是 −1、−1、0、+1、+2。
  - 自訂難度的 9、−9、2.6、`'x'`，各夾成 3、−3、3、0。
  - 甲二之前格式的存檔讀進來，會補上 `prOffset`。
- 兩個 pending 測試檔照預期是紅的，紅的原因是「功能還沒做」，不是語法或 import 錯誤。用 `npm run test:pending` 確認。
- 全套的分層檢查、`npx tsc --noEmit` 0 錯；`tests/core/**` 全部通過。

## 完成時回報

- 改了哪些檔、測試的結果。
- 兩個 pending 測試檔各有幾條、哪些條件沒能寫成測試。
- `prOffset` 有沒有用到 migration。
- 分開列出：暫定讀法、工單沒寫但做了的、和設計書不一致的、設計書要跟著改的。
