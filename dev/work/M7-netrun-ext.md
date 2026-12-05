# M7-netrun-ext（推遲功能補接 B7；寫的人 cpp-architect，2026-12-05）

- 交給：cpp-feature（sonnet）。第一、二節現在就能做；第三節等使用者回答第九節第 3 題。
- 目標：
  - 一、帶潛：有甲板的人把自己甲板上的構裝借給沒有甲板的隊友。
  - 二、戰鬥外對裝置快駭：在探索地圖上駭開上鎖的門、迴圈監視器。
  - 三、控制節點連到要地：要地那一層的子網裡接管的控制節點，讓那一層的門與監視器放行。
- 規格出處（只讀這幾節）：
  - NETRUNNING 第 2 節（快駭的表：裝置類）、第 3 節（「帶潛」那一句）、第 4 節（控制節點）。
  - CYBERSPACE 第 2 節（接入的表：被帶潛那一列）。
  - ITEMS 11.9 節「怎麼存、怎麼裝」（被帶潛的人借的是構裝槽，借來的槽不能裝快駭程式）。
  - SITES 1.3 節（權限層）、12.5 節（監視器、門鎖）。
  - dev/adr/0028 第三、七節。
- 開工條件：
  - 第一、二節：無。和 M7-net-gaps 的功能那一半有一個檔重疊（`deck/model.ts`），兩張不要同時開；先做完的提交之後再開另一張。
  - 第三節：使用者回答第九節第 3 題之後，架構師補那一節的測試再開。
- 驗收測試：`engine/tests/pending/M7-netrun-ext.test.ts`（6 條，不變式 1730～1735；第一、二節）。
  - 開工時搬到 `engine/tests/features/M7-netrun-ext.test.ts`，必須全部通過。
  - 跑法：`cd engine && npx vitest run tests/features/M7-netrun-ext.test.ts`。
  - 再跑：`M3-deck.test.ts`、`M3-deck-battle.whitebox.test.ts`、`M2-explore.test.ts`、`M1-explore.test.ts`、`tests/data/schemas.test.ts`，以及 `npx tsc --noEmit -p .`。
- 可以改的路徑：
  - `engine/src/features/deck/`：`model.ts`、`state.ts`、`ops.ts`、`battle.ts`、`index.ts`；新檔 `lend.ts`。
  - `engine/src/features/explore/`：`uses.ts`、`walk.ts`、`ext.ts`、`index.ts`。
  - `engine/data/schemas/deck_rule.json`（`carry_slots`）。
  - 這兩個功能自己的測試；`dev/invariants.md`（只改 1730～1735 的「哪裡驗」路徑）。
- 可以用的介面：
  - deck 自己的 `deckOf`、`extValue`、`extOf`。
  - 衍生數值 `master_tier`（abilities 定義；讀之前先 `k.stats.hasStat('master_tier')`，沒有當 0，照 `netrun/checks.ts` 的 `masterTier` 寫法，不 import）。
  - 核心的 `rollCheck`、`ActionBlocked`、`map.sheet` 與 `meter` 變更。
- 不可以做的事：
  - 不改核心、不 import 別的 L6 功能。
  - 不改 `engine/data/` 的內容資料。
  - 不動 `ui/`、`features/npcs`。

## 一、帶潛（不變式 1730～1732）

讀法（暫定，ADR 0028 第九節第 5 題）：

- 「借用帶他的人的構裝槽」讀成：帶的人把自己甲板上**已經裝著**的幾件構裝借給隊友。
- 被帶的人用帶的人那一副甲板的等級、防火牆、RAM，槽數就是借的槽數。
- 帶的人自己能用的槽少那幾槽。

資料：

- 帶的人的 `actor.ext.deck` 多一個 `lend?: { to: <角色 id>, ids: <構裝 id 陣列> }`。
  - 讀的時候整理：ids 去重、只收字串；空的不寫。
  - `extValue` 的 patch 收 `lend`（`null` 是拿掉）。
- 規則表 `deck_rule` 多一個 `carry_slots`（整數 1～8，預設 2）：一次最多借幾槽。
  - 一件構裝佔的槽照它的 `slots`（沒寫 1）。
  - `DeckRules`、預設、格式檢查、`deck_rule.json` 都要加。

程式：

1. 新檔 `deck/lend.ts`，匯出 `lendBlock(k, state, from, to, ids)` 與 `lendDraft(k, state, from, to, ids)`，從 `deck/index.ts` 匯出。
   - `lendBlock` 回原因的句子或 null。照這個順序回第一條：
     1. `to` 不在隊伍裡：`${to 的名字，查不到用 id} 不在隊伍裡。`
     2. 帶的人沒有甲板：`你沒有甲板。`
     3. `to` 自己有甲板（`deckOf(to)` 的 has，不算借來的）：`${名字}自己有甲板，不用帶。`
     4. ids 裡有快駭程式（Piece 的 kind 是快駭、或構裝的 class 是 `hack`）：`借來的槽不能裝快駭程式。`
     5. 有一件不在帶的人現在 `equipped` 裡：`那一件沒有裝在你的甲板上。`
     6. 槽數加起來超過 `carry_slots`：`最多借 ${n} 槽。`
     - ids 是空陣列表示收回來，一律 null（只檢查前兩條）。
   - `lendDraft`：`kind: 'action'`、`action: 'deck.lend'`，變更是帶的人的 `actor.ext` deck（`lend` 換成新的；空陣列拿掉）。
     - 摘要：`你把${名字們}借給${名字}，帶他潛。`；收回：`你把借給${名字}的構裝收回來了。`
     - 不花時間。擋下丟 `ActionBlocked`。
2. `deck/state.ts` 的 `deckOf`：
   - `DeckInfo.source` 多 `'borrowed'`，多一個選填 `from?: string`。
   - 一個人自己沒有甲板，而隊伍裡有人的 `lend.to` 是他（取隊伍順序第一個），而且那個人有甲板：回 borrowed。
     - `has: true`、`source: 'borrowed'`、`from`。
     - `deck`、`name`、`grade`、`firewall` 照帶的人的甲板。
     - `slotsTotal`、`capacity` ＝ 借的槽數，`reserved: 0`。
     - `equipped` 是借的那幾件（照帶的人那邊的 Piece）。
     - `scriptLimit: 0`、`scripts: []`、`skin` 照他自己的。
   - 帶的人自己的：`equipped` 拿掉借出去的那幾件，`capacity` 減借出去的槽數（最少 0）。
   - `lend.to` 不在隊伍裡、或他自己有了甲板，借出去的就不算：帶的人照舊，被帶的人照舊沒有。
3. 衍生數值與戰鬥：
   - 甲板的 RAM、防火牆、等級（`deck/stats.ts`）照 `deckOf` 算。borrowed 的人拿到帶的人那一副甲板的 RAM 加值（暫定：一份複本，不和帶的人共用一池）。
   - 戰鬥的 `unit.ext.deck`（`deck/battle.ts`）照 `deckOf`。`slots` 是空的（快駭程式沒有），`constructs` 是借的那幾件。
   - 先查 `stats.ts`、`battle.ts` 是不是都經過 `deckOf`。沒有的地方改成經過它。
4. 改 `deck/index.ts` 開頭的註解。

## 二、戰鬥外對裝置快駭（不變式 1733～1735）

讀法（暫定）：

- 只在探索地圖上（explore 管的現實地圖；委託的現實面這一類）。
- 要隊上有人會「主控」（衍生數值 `master_tier` ≥ 1），不看甲板與程式，戰鬥外不算 RAM。
- 檢定是智識＋介面對這張圖的 DC 基準（`dcBase`），擲的人是隊上主控最高的那一位（同分取隊伍順序前面的）。
- 不加追蹤度。被發現就是檢定失敗：加警戒。

程式（`explore/uses.ts`、`walk.ts`、`ext.ts`）：

1. `rollFor` 多一個選填的 `roller` 參數（沒給是主角，照舊）。
2. `masterOf(k, state)`：隊伍裡 `master_tier` 最高、而且 ≥ 1 的那一位，沒有是 null。
   - 值夾在 0～5、取整數，不是有限數當 0。
   - netrun 的 `masterTier` 另外讀 `actor.ext.paths` 的備援，要讀 netrun 的規則表，explore 不讀（沒有裝技能的功能時，戰鬥外快駭就沒有人會）。
3. `unlock(k, state, at, how)` 的 `how` 多 `'hack'`：
   - 錯的 how 原因改成「只能撬鎖（pick）、破門（break）或駭開（hack）。」
   - 前面的檢查照舊（同一個順序）。
   - 沒有主控：丟 `ActionBlocked('沒有人會快駭（要有「主控」）。')`，在「那一格不是上鎖的門」與「要站在旁邊」之後、DC 之前。
   - 擲 `['interface']`、tags `['explore', 'hack']`。
   - 成功門開、不加警戒；失敗警戒 +5（`OPEN_ALERT.hack_fail`）。
   - 名字「駭開」；報告 `grid.unlock`，和撬鎖同一個格式。
4. 監視器迴圈：
   - `loopBlock(k, state, markerId)` 回原因或 null。順序：
     1. 不在格子地圖上：`現在不在格子地圖上。`
     2. 這張圖沒有這個 id 的 S 標記：`這裡沒有這支監視器。`
     3. 沒有主控：`沒有人會快駭（要有「主控」）。`
     4. 那一區已經接管（`isControlled`）或已經迴圈：`這支監視器已經迴圈了。`
     5. 主角站的區和監視器的區不同：`要站在「${監視器的名字}」拍得到的那一區。`
   - `loopCamera(k, state, markerId)`：擋下丟 `ActionBlocked`。
     - 擲智識＋介面對 `dcBase`，用途 `explore/loop/${map}/${markerId}`。
     - 成功：圖的 ext 多 `looped: [..., "<圖的 id>:<區>"]`（`zoneKey`），結果 `looped`。
     - 失敗：警戒 +2（`SURVEILLANCE_ALERT`），結果 `failed`。
     - 報告 `action: 'explore.loop'`，一拍檢定加一拍結果，帶 `rng` 推進。
   - `walk.ts` 的監視器那一段：那一區 `isControlled` **或** `isLooped` 都不加警戒。`isLooped` 在 `ext.ts`。
5. 從 `explore/index.ts` 匯出 `loopCamera`、`loopBlock`，開頭註解加這兩件。
6. 這一格能做的事（`useHere` 的清單）不加，介面直接呼叫這兩個函式（B12）。

## 三、控制節點連到要地（等使用者；不變式 1736、1737 保留）

現況：

- 委託的現實面已經有這條連動：內海面接管的控制節點變成現實地圖的 `controlled`（`commission/run.ts` 的 `controlledZones`），explore 的門與監視器認它。
- 要地（sites）沒有：SITES 1.3「子網的控制節點也不連到要地的門（暫定，使用者 2026-12-03）」。固定子網也沒有（CYBERSPACE 8.10「⚠ 未做」）。

暫定的做法：

1. 要地那一層的圖照舊寫 `controls`（`ControlDef`：`id`、`at`、`zones`、`node`、`devices`；核心 `SheetDef.controls`）。
2. 要地資料多一欄 `net: { region, grade?, layers? }`：那一處的子網，`layers` 照每一層的權限層。
3. 站在那一層的資料埠（`D` 標記）上，sites 列「接上這一層的子網」：
   - launch netrun，`setup.controls` 是這一層的 `controls`（`{ node, name, layer }`）。
   - `origin: { by: 'sites', ref: '<要地 id>:<層>' }`。
4. netrun 的 `netrun.close` 掛點的 payload 多 `controls`（`controlsTaken` 的結果）。
5. sites 接 `netrun.close`：
   - origin 是自己的，就把接管了的 node 對回那一層的 `controls`。
   - 照 `commission/run.ts` 的格式寫進那張圖的 ext `controlled`（`"<圖的 id>:<區>"`）。
   - explore 的門與監視器就認得。

要等的：

- 使用者 2026-12-03 說過 M6 不做。B7 要不要做到這一步（第九節第 3 題）。
- 要地的子網從哪裡進：資料埠，還是潛網點。

## 九、等使用者（暫定照上面先做）

1. **帶潛的 RAM**：
   - 暫定：被帶的人用帶的人那一副甲板的 RAM 加值，自己一池（複本）。
   - 另一個讀法：兩人共用帶的人那一池。要新的共用池機制，核心要改。
2. **帶潛一次帶幾個人**：暫定一位帶一位，最多借 2 槽（規則表 `carry_slots`）。
3. **控制節點連到要地**：
   - 這一批要不要做（使用者 2026-12-03 說 M6 不做）。
   - 要做的話，要地的子網從資料埠進（暫定）還是另開潛網點。
4. **戰鬥外快駭的範圍**：
   - 暫定：只在探索地圖、只有駭門與迴圈監視器、要主控、不要程式。
   - 另一個讀法：要裝著裝置類的程式（甲板的槽）、在街上也能用（被發現時那一區的勢力敵對值照程式的「追蹤」加）。

## 完成時回報

- 改了哪些檔、測試結果（6 條）。
- 暫定讀法。
- 設計書要跟著改的：
  - NETRUNNING 第 3 節「帶潛」的做法。
  - ITEMS 11.9 節。
  - SITES 12.5 節（駭開、迴圈）。
  - DATA 的 deck_rule（`carry_slots`）、deck ext（`lend`）。
