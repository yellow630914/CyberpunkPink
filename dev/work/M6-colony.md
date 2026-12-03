# M6-colony

- 交給：cpp-feature（sonnet）
- 目標：新功能 `colony`：深海的群落（手工的網內地圖，資料）——從海域的最後走過去、在群落裡走、回來接著海流的選擇；居民（流竄 AI）的門給任務線的 `rogue` 開頭；園門（M6 只開門町與湯屋街兩扇）；觸發點。
- 規格出處：CYBERSPACE 8.6 節「生成的海域與群落」、8.9 節「怎麼進去」與「M6 的範圍」的入口那一列；NPCS 8.3 節（四個群落）；QUESTS 流竄 AI 的開頭的共同條件；LURE_EVENTS（觸發點的範圍）；dev/adr/0021 第十節「群落」、W80～W82。
- 可以改的路徑：`engine/src/features/colony/`（新）、`engine/src/features/index.ts`（加 `colonyFeature`，排在 `deepFeature` 之後）、`engine/tests/features/M6-colony.test.ts`（新）、dev/invariants.md（1183～1190）。
- 可以用的介面：dive 的內容種類 `net_site`（只讀格式、多讀欄位 `colony`）；`k.activity.define`（活動 `colony`）、`k.activity.allow('dive', 'commit:colony.', 'colony')`；核心的格子地圖（`map.open`、`map.at`、`gridHere`）、`k.grid.usesOf`；報告的 `triggers`；條件 `tendency_tag`（npcs 或 lewd 註冊；有才問）、角色的 `sink`；`k.content`（`rogue_ai` 的 `axis`、`filter`）；`tagsAllowed`。
- 不可以做的事：不改核心、不改 dive、不改 deep；不寫群落的手工地圖內容（測試資料）；居民不戰鬥；園門的那一頭（永晝園）是 M6-evergleam 的事：這一張只放格子標記與判斷「開不開」；共同的規定見 dev/work/M6-plan.md。

## 新的格式與鍵

- `net_site` 多欄位 `colony?: { axis: 'relation' | 'sense' | 'body' | 'look', name, doors?: Array<{ cell, zone: 'welcome' | 'bath' | 'specimen' | 'parade' }>, residents?: Array<{ cell, rogue }> }`（dive 的載入檢查不認得這個欄位的話，colony 在 `ready` 自己查；**不改 dive**）。
- 規則表 `colony_rule`（`overridable`）：`enter_sink` 50、`door_sink` 65、`open_zones`（M6：`['welcome', 'bath']`）。
- 活動 `colony`（order 53；`start` 收 `{ axis, back: 'deep' }`；進行中＝`state.ext.colony.visit` 在；放行自己的、走格子、事件、場景、自由行動、`netrun.start`（園門開永晝園）；原因「你在群落裡，先走回海流那裡。」）。
- 格子標記（資料慣例，0021 第十三節）：`rogue_door: <流竄 AI id>`（居民的門）、`colony_door: <zone>`（園門）。
- 觸發點 `colony`（範圍 `rogue_ai`；`where` 帶 `axis`、`site`）。
- 報告：`colony.enter`、`colony.leave`。

## 要做的

1. **進來**：活動 `colony` 的 `start`：那一軸有群落（`net_site` 的 `colony.axis`）、隊伍每個人的沉溺 ≥ `enter_sink`（W80；不到的人照 8.6「牆勸回頭」的方向：整隊不能去，原因「（名字）還不想過去。」）→ 開那一張地圖（`map.open` 固定的版面）、站在入口、報告 `colony.enter` 帶觸發點 `colony`。
2. **在群落裡**：照一般的格子走；居民的門（`rogue_door`）由 quest 回答「敲門」（M6-quest-start；這一張只放標記，測試用替身回答）；**不戰鬥**（群落的地圖沒有遭遇點）。
3. **回去**：入口那一格 `usesOf` 列「回到海流」→ `colony.leave`、`activity.end`（交回給 deep，deep 還在三選一）。
4. **園門**（W81）：`colony_door` 的那一格：`open_zones` 有這個 zone、這一軸任一標籤是「有」或「深」（條件 `tendency_tag`；沒有人註冊當作不成立）或沉溺 ≥ `door_sink`、**兩個 M6 園區**（歡迎回來廳、湯屋）各至少有一位流竄 AI 沒被篩掉 → 門開；否則門的格子上「推門」灰掉，原因「門推不開。居民笑著說還不到時候。」（篩選擋的另一句：「這扇門今天不開。」）。**門開之後做什麼交給 evergleam**（evergleam 回答 `usesOf` 的「走進去」；沒有裝 evergleam 時只有灰掉的「推門」，原因「這扇門後面還沒有路。」）。
5. 給畫面的：`colonyView(k, state)`（群落的名字與軸、門開不開與原因、居民的門的位置）。

## 驗收條件（`engine/tests/features/M6-colony.test.ts`；兩個群落（關係、感官）的測試地圖）

- 沉溺 50 的整隊去得了、有一人 49 去不了（原因點名）；進去報告帶觸發點 `colony`。
- 走格子、回到海流之後 deep 還在三選一（用真的 deep 或替身）。
- 園門：標籤「有」開、沉溺 65 開、兩者都沒有關；`specimen` 的門 M6 一律不開；某一個園區的流竄 AI 全被篩掉 → 兩扇門都關。
- 居民的門的標記讀得到（替身的 `usesOf` 回答出現在那一格）。
- 拿掉 `evergleam`：門開的條件成立時仍只有灰掉的「推門」、原因句對。
- dive 既有的測試全過；`npx tsc --noEmit` 0 錯。

## 依賴

M6-deep。

## 完成時回報

改了哪些檔、測試結果、dive 的 `net_site` 檢查認不認得多的欄位、NPCS 8.3 與 CYBERSPACE 8.9 要跟著改的地方。

## 總指揮補充（使用者 2026-12-03 的裁決：M6-sites）

- 依賴多 **M6-net-maps**（固定子網）與 M6-sites-core（地圖實例的 `place`）。可以用的介面多：`openMap` 的 `place`；netrun 的 `setup.fixed`、`setup.route`；內容種類 `net_map`（只讀格式：`name`、`requires`、`route.from`）。
- **1. 群落是一個地點**（dev/adr/0021 文末 W97）：開群落的地圖時給 `place: { where: 'net', id: <那一筆 net_site 的 id> }`。任務點 `at: { where: 'net', net: <群落> }` 在群落裡成立（quest 的「任務：…」與標記由 M6-sites 補的那幾處接）。回報裡寫群落的地圖放在 `net_site` 的哪一個鍵（M6-sites-core 的 `placeProblems` 解 `floor` 要讀它）。
- **2. 往固定子網的路**（W111）：入口那一格 `usesOf` 列每一個 `route.from` 是這個群落的 `net_map`：「前往<名字>」；`requires` 不成立灰掉（`k.conditions.explain`）；沒有人定義 `net_map` 就不列。點了 → `launch` 活動 `netrun`，`setup: { fixed: <id>, route: true }`（前面那一段隨機的深海路由 netrun 生成，QUESTS 第 2756 行）。
- **3. 回來**：`activity.end kind netrun`、origin 是群落發的這一趟 → 人回到群落入口那一格（netrun 收掉地圖時把 `maps.at` 清成空的，這裡給 `map.at` 指回群落的實例）。戰敗、拔線、登出都一樣回到入口（深海的戰敗規則是 deep 的事；群落只負責把人放回來）。
- **4. 放行**：活動 `colony` 的放行清單要涵蓋 netrun 那一趟裡的報告（`commit:netrun.`、`grid.`、`commit:grid.`、戰鬥、事件、戰敗、場景、自由行動；園門開永晝園本來也要）。
- 驗收多：群落入口列「前往<固定子網>」、`requires` 不成立灰掉、沒有 `net_map` 時不列；走完（真的 netrun）回到群落入口、`colony` 還在、deep 還在三選一；`placeMatch({ where: 'net', net: <群落> })` 在群落裡成立、離開之後不成立。不變式照原本的範圍（1183～1190）。
