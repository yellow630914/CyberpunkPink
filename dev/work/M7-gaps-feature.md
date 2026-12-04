# M7-gaps-feature（M6 留下的雜項・功能；寫的人 cpp-architect，2026-12-04）

- 交給：cpp-feature（sonnet）。
- 目標：補齊介面要的引擎欄位，讓 M7-gaps-ui 能拿掉介面裡自己組的規則。內容如下：
  - 標記的名稱、用過沒、種類。
  - 自動的格子用途。
  - 任務標記蓋在設施上。
  - 大修的逐件價。
  - 永晝園散場時的結算資料。
  - 機甲部位的說明。
  - 器靈「每回合第一次換彈不花行動點」。
  - 自訂難度的公關點偏移。
- 規格出處：
  - dev/work/M7-plan.md 第 2 節第 4 張。
  - dev/status.md M6 收尾段的「留」：部位 `hint.desc`、器靈換彈、questMarkers 多 `at`、大修沒有逐件單價。
  - ITEMS 14.2（器靈：每回合第一次換彈不花行動點；訂閱沒付時器靈不說話）。
  - DECISIONS 2026-12-04「崑崙器靈訂閱」第 2 條。
  - CRAFTING 15.5、15.7（第 729 行的 ⚠：大修的零件清單）。
  - CYBERSPACE 8.9（永晝園）。
  - BALANCE 7.2、7.3。
  - dev/adr/0023 P4（`GridUse`）。
- 前置：**M6 甲二做完**；M7-gaps-core（`GridUse.auto`、`BattleHull.parts`、`SaveRules.prOffset`）。
- 驗收測試：`engine/tests/pending/M7-gaps-feature.test.ts`，由 M7-gaps-core 寫好。開工時搬到 `engine/tests/features/M7-gaps-feature.test.ts`，必須全部通過。
- 可以改的路徑：
  - `engine/src/features/sites/`（`views.ts`、登記 `GridUse` 的地方）
  - `engine/src/features/netrun/view.ts`
  - `engine/src/features/quest/views.ts`
  - `engine/src/features/mech/`（`parts.ts`、`repair.ts`、`hooks.ts` 或 `activate.ts`、新檔 `spirit.ts`）
  - `engine/src/features/combat/attack.ts`：只改 `hullPartPick` 與 `reload` 的 `costTags`。
  - `engine/src/features/evergleam/`（`model.ts`、`trip.ts`）
  - `engine/src/features/opinion/foe.ts`
  - 上面這些功能自己的測試；`dev/invariants.md`。
- 可以用的介面：
  - `GridUse.auto`、`BattleHull.parts`、`SaveRules.prOffset`（M7-gaps-core）。
  - `k.battle.modifier`，查詢的種類是 `action_ap`。
  - 戰鬥掛點 `action.done`、`turn.start`。
  - `meterOf`、`gridHere`。
  - `spiritBranded`、`spiritLapsed`：mech 自己的。
- 不可以做的事：
  - 不改核心。
  - 功能之間不 import；combat 不 import mech。
  - 不改 `FEATURES` 的順序。
  - 不讀別的功能的 `state.ext`。
  - 其餘照 dev/work/M7-plan.md 第 1 節。
- 不變式：待甲二重編後分配。

## 要做的

1. **標記的名稱、用過沒、種類**。
   - `sites` 的 `MarkerView` 與 `netrun` 的 `MarkerView` 都加三個欄位：
     - `name?: string`：格子定義裡寫的名字。
     - `used: boolean`：這一層的格子狀態 `cells["x,y"].used`。
     - `kind: string`：圖例的種類。netrun 照 `NET_LEGEND[mark] ?? 'floor'`；sites 照它自己的圖例。
   - 沒看過的標記（`mark: 'unknown'`）：`kind` 是 `'unknown'`，不給 `name`，`used` 是 `false`。不洩漏內容。
   - 現在 `ui/src/stores/engine.ts` 約 1283 行（`net.sheet`），是介面自己組這三欄。這一張做完以後，M7-gaps-ui 會改成直接讀視圖。
2. **自動的格子用途**。sites 登記的 `sites.loot`、`sites.rest` 兩種用途，加上 `auto: true`。用不了的時候（`block` 不是 null）照樣標 `auto`，由介面決定不代按。
3. **任務標記蓋在設施上**。
   - `questMarkers` 只問街區（`place.facility` 沒給）時，這塊街區裡各設施上的任務點也要一起回。每一筆的 `at` 是那個設施在街區圖上的 F 格。
   - 介面不必再逐一問每個設施。
   - 先看甲二之後的程式：已經做了的話，這一項跳過，在回報裡寫一句。
4. **大修的逐件價**。
   - `Filled` 加 `price?: number`，是這一件的目錄價：
     - `by: 'part'`：用到的那件零件的目錄價。
     - `by: 'scrap'`：殘件的目錄價。
     - `by: null`（缺的）：能補上這一格的零件裡（種類相同、等級夠），目錄價最便宜的那一件。內容裡一件都沒有時不給。
   - 這是給畫面顯示的參考，**不改大修的總價算式**（CRAFTING 15.5）。暫定，回報時寫進「設計書要跟著改的」：CRAFTING 15.7 第 729 行的 ⚠。
5. **永晝園散場時的結算資料**（CYBERSPACE 8.9；UI 的散場結算頁）。
   - `EvRun` 加兩欄：
     - `sink0: Record<string, number>`：進場時全隊每個人的沉溺，用 `meterOf` 讀。
     - `max_layer: number`：這一趟到過最深的一層。
   - `EvLast` 加四欄：
     - `max_layer`。
     - `sink: Array<{ id, name, from, to }>`：每個人的沉溺，從進場到散場。
     - `got: Array<{ item, name, qty }>`：帶走的。這一趟裡，evergleam 自己的報告與 netrun 這一趟的報告，在變更裡加進背包、散場時還在的東西。
     - `lost: Array<{ item, name, qty }>`：丟掉的。戰敗時 netrun 丟的，加上 evergleam 補丟的（`closeLoss`）。
   - `evergleam.end` 與 `evergleam.close` 兩種報告：`data` 帶 `{ how, layer, max_layer, sink, got, lost }`。`lines` 照現在的第一句，再接三句：「沉溺：A 40 → 55、B 32 → 38。」「帶走：……。」「丟掉：……。」沒有的那一句不寫。
   - 讀舊的存檔：`run` 沒有 `sink0` 時，散場的 `sink` 是空陣列；沒有 `max_layer` 時，用 `layer`。
   - 存檔多出來的欄位，在 `readEvergleam` 裡夾值、丟掉壞的值。
6. **機甲部位的說明**。
   - mech 在掛上機體時，把四個部位的 `{ id, name, desc }` 寫進 `hull.parts`。`desc` 用 `hullPartDesc`；`id` 與 `name` 和 combat 的 `HULL_PART_IDS` 一樣。己方、敵方、構裝體都要寫。內海的構裝體沒有部位就不寫。
   - combat 的 `hullPartPick`：每一個選項加 `hint: { desc }`。`desc` 讀第一個目標（`for` 的那幾個）的 `hull.parts`，找同一個 `id`；找不到就不給 `hint`。
   - 如果 `BattlePickOption` 沒有 `hint` 這一欄，**停下來回報**（要改核心），不要自己加。
7. **器靈：每回合第一次換彈不花行動點**（ITEMS 14.2）。
   - combat 的 `reload` 加 `costTags: ['reload']`。這一項只動這一行，不改 `reload` 的其他地方。
   - mech 新檔 `spirit.ts`，用 `k.battle.modifier` 回答 `action_ap`：tags 有 `reload` 而且下面四條都成立時，回 `-base`，讓這一次換彈不花行動點。
     1. 這個單位現在掛著 mech 的機體（`hull.owner === 'mech'`），而且沒有停機、沒有開艙。
     2. 骨架有器靈的招牌（`spiritBranded`）。
     3. 這個回合還沒用過。
     4. 是己方的機甲時，訂閱沒有斷（`spiritLapsed` 是 false）。敵方的機甲沒有訂閱，當作有付。
   - 「這個回合用過了」記在 mech 自己的單位資料：
     - `turn.start` 把它歸零。
     - `action.done` 的 tags 有 `reload`、而且這一次的 `base.ap > cost.ap` 時，記為用過。
   - 訂閱沒付時器靈不說話，這一條也跟著失效。和命中 +1 用同一個開關（DECISIONS「崑崙器靈訂閱」第 2 條；**暫定**，等 ITEMS 14.2 補寫）。
8. **自訂難度的公關點偏移**。opinion 的 `foe.ts`：
   - 自訂難度時，讀 `rules.prOffset`。
   - 其餘的難度照舊讀 `opinion_rule.pr_by_difficulty`。
   - 預設表的 `custom: 0` 那一項留著，但不再用到。註解寫明。

## 驗收條件（`engine/tests/features/M7-gaps-feature.test.ts`）

- **標記**：sites 與 netrun 的視圖，看過的標記有 `name`、`used`、`kind`；用過的格子 `used: true`；沒看過的只有 `kind: 'unknown'`。
- **自動**：`usesOf` 回的 `sites.loot`、`sites.rest` 有 `auto: true`。
- **任務標記**：只問街區時，設施上的任務點有 `at`，而且是那個 F 格。
- **大修**：`overhaulQuote` 的每一件有 `price`：用零件的、用殘件的、缺的（最便宜那件）、缺而且內容裡沒有的（沒有 `price`）；總價和現在一樣。
- **永晝園**：
  - 走到第 3 層後用出口鈴離開：`evergleam.close` 的 `data.max_layer` 是 3，`sink` 每個人的 `from`、`to` 都對。
  - 通關：`evergleam.end` 一樣。
  - 戰敗：`lost` 有丟掉的東西。
  - 舊的 `run` 沒有 `sink0`：不會崩，`sink` 是空的。
- **部位**：瞄準機甲時，選項有 `hint.desc`，而且和 `hullPartDesc` 一樣；目標不是機甲時沒有部位的選項（照舊）。
- **器靈換彈**：
  - 帶器靈的機甲啟動中：第一次換彈花 0 點，同一回合第二次照價；下一個回合又是 0 點。
  - 訂閱斷了：照價。
  - 停機、開艙、沒有招牌：照價。
  - 敵方的器靈骨架：0 點。
- **公關點**：自訂難度、`prOffset` 是 +2 時，對手每回合的公關點多 2（最少 1 點照舊）；普通難度照表。
- `npx tsc --noEmit` 0 錯；M6-mech、M6-mech-garage、M6-evergleam、M6-sites、M6-quest、M5 opinion 的測試全部通過。

## 完成時回報

- 改了哪些檔、測試的結果。
- 第 3 項是不是已經在甲二做了。
- `got` 的讀法（從哪些報告抓）。
- 分開列出：暫定讀法、工單沒寫但做了的、和設計書不一致的、設計書要跟著改的。
