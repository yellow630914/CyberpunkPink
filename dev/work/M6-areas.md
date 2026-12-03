# M6-areas

- 交給：cpp-feature（sonnet）
- 目標：`sites` 的任務區域那一半：內容種類 `area` 與規則表 `area_rule`；四種格子（遭遇、陷阱、藏貨、安全點）；光線；刷新（把介面裡的地下城洗牌搬進引擎，寫成純函式）；從街上的入口進出；事件的 `move { area }`。
- 規格出處：SITES 第 11 節（共通規則與十個區的表）；DISTRICTS 1.3 節；EVENTS 3.1 節（`enter_floor`、`open`、`rest`）、3.3 節；COMBAT_SYSTEM 第 8 節；舊介面的 `ui/src/lib/dungeon.ts`（`refreshFloor`、`rng`）、`ui/src/data/dungeon.ts`（垃圾滑道）、`ui/src/screens/DungeonScreen.vue`（陷阱 DC 13、黑暗 +3、頭燈三格、短休）——**只讀**：搬的是規則，介面的檔由 M6-ui-sites 刪；dev/adr/0021 文末「M6-sites 的讀法」W103～W105、W108、W109。
- 可以改的路徑：`engine/src/features/sites/`（新檔 `areas.ts`、`refresh.ts`；`model.ts`、`index.ts` 補 `area` 的部分）、`engine/tests/features/M6-areas.test.ts`（新）、dev/invariants.md（1086～1097）。
- 可以用的介面：M6-sites 的活動 `site`、`run`、入口與離開、戰敗回到門外、`director.move` 的回答；M6-sites-core 的四種格子（`M`、`P`、`L`、`R`）、`k.grid.lightOf`、`k.grid.onSheet`、`placeOf`、`openMap` 的 `place`；核心 `k.grid.onMark`、`usesOf`、`openMap`（整筆定義＝存進 `gen`，`by: 'sites'`）、`closeMap`、`markersInLayout`、`rollCheck`、`restDone`、`deriveRng`＋`{ op: 'rng', advance: 1 }`、`time` 變更、`segmentOf`（夜晚＝`prime`、`late`）、`k.effects`（內建來源）、`k.battle.onEnd`、核心條件 `has_item { tag }`。
- 不可以做的事：不改核心；不改 `ui/`（M6-ui-sites）；不做長休與營地（W109）、「每週輪替的幾張小圖」與「淹水」（W108）、開關燈（W105）；不寫區域的內容（測試自帶；垃圾滑道的示意資料由 M6-ui-sites 放進 `ui/src/data/demo/`）；共同的規定見 dev/work/M6-plan.md。

## 新的格式與鍵

- 內容種類 `area`（內容；不 `overridable`）：

  ```
  { id, name, district, grade: 1～5,
    map: special_map 的 id（kind 'area'；1～4 張）,
    entrance: { block, facility },
    requires?: 條件或條件的陣列,
    light: 'dark' | 'lit' | 'night',
    refresh: { mode: 'never' | 'leave' | 'days', days?: 1 以上的整數 },
    encounters: { <鍵>: { foes: UnitRef[], faction?, cover? } },
    traps:      { <鍵>: { name?, check?: { attr, skill, dc? }, fail: 效果[], fight?: <encounters 的鍵> } },
    caches:     { <鍵>: { give: 效果[] } | { table: Array<{ weight, give: 效果[] }> } } }
  ```

  - 版面上的 `M`、`P`、`L` 標記用 `cells[].kind` 寫它對到 `encounters`、`traps`、`caches` 的哪一個鍵（W104）；`R` 是安全點；`E` 是入口（只在第 1 層、恰好一個；離開也在這裡）。上下層用樓梯（`<`、`>` 與 `links`）。
  - `light: 'dark'` 與 `'night'` 的每一張圖要寫 `dark: true`；`'lit'` 的不能寫。
  - 載入檢查：地圖存在、種類 `area`、1～4 張；每個 `M`／`P`／`L` 的 `kind` 查得到；`fight` 查得到；`fail`、`give` 的每一筆效果驗得過（`k.effects` 的驗證）；`entrance` 查得到；每一層至少一個 `R`；第 1 層恰好一個 `E`、其他層沒有；`days` 只和 `mode: 'days'` 一起。
- 規則表 `area_rule`（`overridable`，id `default`；`DEFAULT_AREA_RULES`）：`trap_dc` 13、`dark_dc` 3、`trap_check` `{ attr: 'intellect', skill: 'investigate' }`、`light_if`（條件，預設 `{ kind: 'has_item', tag: 'light' }`）、`light_sight` 3、`lit_sight` 5、`rest_minutes` 30、`keep_away` 1（重擺時離 `E`、`<`、`>`、`H`、`R` 的曼哈頓距離至少要大於這個數）。
- `run.kind: 'area'`；地點 `place: { where: 'area', id }`。
- 報告：`sites.enter`、`sites.leave`、`sites.floor`（照 M6-sites）；新的 `sites.trap`、`sites.loot`、`sites.rest`。
- 觸發點：`enter_floor`（`where: { place: 'area', area, district, floor }`）、`open`（翻藏貨）、`rest`（安全點），後兩個的 `where` 同第一個。

## 要做的

1. 內容與規則表、`areaProblems`、`areaRules(k)`、`areaOf(k, id)`。
2. **進出**：街上的 `entrance.facility` 上 `usesOf` 列「進入<區名>」（`requires` 不成立灰掉）→ `launch` 活動 `site`，`setup: { area }`（同一個活動，`start` 認 `area`）。第 1 層的 `E` 上「離開<區名>」→ 回到 `entrance`（M6-sites 第 5 項的做法）。事件 `move { area, floor?, at? }`：回答 `director.move`（`{ kind: 'site', setup: { area, floor?, at? } }`）。
3. **開哪一份地圖**（W108）：
   - `never`：第一次進去開一份，**離開時不關**（`owner: 'sites:area:<id>'`；`maps.at` 換回街上）；之後進去用同一份：打倒的遭遇、翻過的藏貨、踩過的陷阱都還在（格子的 `used`）。存在 `state.ext.sites.kept[<區 id>] = <實例 id>`；讀檔時那份實例不在了就當沒有。
   - `leave`：每次進去都重擺一次（第 4 項）、開一份新的（整筆定義、`by: 'sites'`），離開時關掉。
   - `days`：同 `never`，另外記開的那一天（實例的 `ext.opened`，第幾天）；進去時距離那一天 ≥ `days` → 關掉舊的、重擺、開新的。SITES 的「每天（整張重新生成）」讀成 `days: 1` 的重擺、「記號每四週重排」讀成 `days: 28`（W108）。
4. **重擺** `refreshSheet(def: SheetDef, rand: () => number, keepAway: number): SheetDef`（`refresh.ts`，匯出；純函式）：照 `ui/src/lib/dungeon.ts` 的 `refreshFloor` 改成引擎的格子：
   - 只搬 `M` 與 `L`（SITES：「重新擺放遭遇與藏貨（版面不變）」；舊介面連陷阱也搬，這裡照 SITES，W108）。
   - 放得下的格子：原本的 `M`、`L` 與 `.`（地板），而且離 `E`、`<`、`>`、`H`、`R` 的曼哈頓距離大於 `keepAway`。不夠放時丟錯（載入檢查先擋：每一層放得下的格子數 ≥ 要搬的數量）。
   - 洗牌照 `rand`（Fisher–Yates，同舊介面）；搬完 `cells` 照掃描順序重新編號（`markersInLayout`），每一個標記的 `name` 與 `kind` 跟著它走。
   - `rand` 由 `deriveRng(state.rng, 'sites/area/<id>/<第幾次進去>')` 導出（次數記在 `state.ext.sites.visits[<區 id>]`），報告帶 `{ op: 'rng', advance: 1 }`：同一個存檔、同一次進去，擺出來一樣。
5. **光線**（W105）：
   - 有光＝`area_rule.light_if` 對主角成立（那種條件沒有人註冊就當沒有光）。暗＝`light: 'dark'`，或 `'night'` 而且現在是夜晚（`segmentOf` 是 `prime` 或 `late`）。
   - `k.grid.lightOf`：只在 `run.map` 上回答：暗而有光 → `light_sight`；`'night'` 在白天 → `lit_sight`；其餘不回答（圖的 `dark: true` 是 1）。
   - 暗而沒有光時開打：戰鬥的 `field` 帶 `dark: true`（命中 −2 是 combat 對 `dark` 的處理；回報 combat 有沒有做）；陷阱的 DC 加 `dark_dc`。
6. **遭遇 `M`**：`k.grid.onMark('M', …)`：在 `run.map` 上、那一格沒有 `used` → 開打：`mode: 'meat'`、`allies` 是隊伍、`foes`、`cover`（沒寫是 `'medium'`）、`field`（第 5 項）、`origin: { escapable: true, place: <標記名>, faction?, ext: { sites: { area, sheet, marker, at } } }`、`stop`。`k.battle.onEnd`：`win` 而且 `origin.ext.sites.marker` 在 → 那一格 `used`（`map.sheet` 的 `cells`）。輸了照戰敗走（M6-sites 第 7 項）。
7. **陷阱 `P`**：`onMark('P', …)`：沒有 `used` → 主角擲 `check`（沒寫用 `trap_check`；`rollCheck`；DC ＝ `check.dc ?? trap_dc`，暗而沒有光再加 `dark_dc`）：成功 →「你看到了<名字>，繞過去。」；失敗 → `fail` 的效果（內建來源）；兩種都把那一格記 `used`；失敗而且有 `fight` → 開那一場（同第 6 項，`origin.ext.sites.trap: true`）。報告 `sites.trap`（一拍 `grid.roll`）。
8. **藏貨 `L`**：`usesOf`「翻找」（`used` 的灰掉「已經翻過了。」）→ `sites.loot`：`give`，或 `table` 照權重擲一次（`deriveRng`）；效果照內建來源套；那一格 `used`；觸發點 `open`。
9. **安全點 `R`**：`usesOf`「短休」→ `sites.rest`：`restDone(k, state, 'breath')` 的變更＋時間 `rest_minutes`＋觸發點 `rest`。長休不做（W109：`R` 上不列「睡一覺」）。
10. `areaView(k, state)`：區名、第幾層／共幾層、暗不暗、有沒有光、看得多遠、刷新的方式與下次重擺的日子、這一層看過而還沒處理的遭遇與藏貨的數量。
11. 不變式（1086～1097）：`refreshSheet` 是純函式、只動 `M` 與 `L`、其餘格子逐格不變、標記的數量與名字集合不變、不放在 `keep_away` 以內；`never` 的區用過的格子離開再進去還是用過；照明只在 `run.map` 上回答；沒有任何 `area` 內容時要地照常。

## 驗收條件（`engine/tests/features/M6-areas.test.ts`；測試自帶一個 3 層的黑暗區（`leave`）、一個 2 層的亮區（`never`）、一個 `days: 2` 的區、一件帶 `light` 標籤的物品；把 `ui/src/data/dungeon.ts` 的垃圾滑道照引擎的格式改寫一份當其中一個測試資料）

- 進去、走樓梯、從第 1 層的 `E` 出來；`placeOf` 是 `area`；`enter_floor` 每層一次。
- 黑暗：沒有光時視野 1、帶著 `light` 物品時 3；`night` 的區白天 5、夜晚沒有光 1；暗而沒有光開打時戰鬥有 `dark`。
- 陷阱：DC 13（暗而沒有光 16）；成功繞過、失敗照 `fail`；踩過的不再觸發；有 `fight` 的失敗之後開打。
- 遭遇：踩到開打、贏了那一格 `used`、輸了被丟回入口外。
- 藏貨：`give` 與 `table` 各一；同一個存檔同一次擲出來一樣；翻過的灰掉；觸發點 `open`。
- 安全點：短休的變更與時間；觸發點 `rest`；沒有「睡一覺」。
- 刷新：`leave` 的區兩次進去 `M`、`L` 的位置不同、其餘版面逐格相同、不在 `E`／樓梯／`R` 的隔壁；`never` 的區打過的遭遇離開再進去還是 `used`；`days: 2` 的區隔一天還在、隔兩天重擺。
- `refreshSheet` 的性質測試（任意種子）：標記數量、`name` 與 `kind` 的集合不變；`M`、`L` 以外的格子不動；過 `sheetProblems`。
- 事件 `move { area, floor: 2 }` 開進第 2 層。
- 沒有任何物品時一律沒有光；拿掉 `area` 的內容時 M6-sites 的測試照常。
- `npx tsc --noEmit` 0 錯；M6-sites 的測試全過。

## 依賴

M6-sites。

## 完成時回報

改了哪些檔、測試結果、combat 對 `field.dark` 的處理（命中 −2 有沒有）、舊介面的規則和這一張不一樣的地方（陷阱不重擺、沒有開關燈、陷阱失敗改成資料的效果）、SITES 第 11 節要跟著改的、DATA 要補的內容種類 `area` 與規則表 `area_rule`。

## 做完了

### 改了哪些檔

新增（`engine/src/features/sites/`）：`refresh.ts`（`refreshSheet`、`refreshMap`、`refreshRoom`；純函式）、`areas.ts`（規則表 `area_rule` 與預設值、`areaProblems`／`areaReadyProblems`、照明 `lightingOf`／`areaLight`、`areaView`）、`areaRun.ts`（進入、換層、離開、被丟出來、M／P／L／R 的處理、`answerAreaMove`、`areaUseHere`）。

修改：`engine/src/features/sites/{index,model,enter}.ts`（內容種類 `area`、`area_rule`；`site` 活動認 `isAreaSetup`；第二個 `onSheet`、`lightOf`、`onMark('M'|'P')`、`battle.onEnd`；`director.move` 先答 site 再答 area；`SitesState` 加 `kept`、`visits`；匯出幾個共用的小函式）、`dev/invariants.md`（1086～1097）。沒有動 core、`ui/`、`features/director`、別的 L6 功能。

測試：`engine/tests/features/M6-areas.test.ts`（43 條；自帶街區、六個區：3 層黑暗 `leave`、同圖的 `never` 洞穴、2 層亮區 `never`、`days: 2`、`night`、舊介面垃圾滑道改寫成引擎格式的 3 層 `leave`）。

### 測試結果

- `M6-areas`（43）、`M6-sites`、M6-quest、M6-quest-run、M6-quest-start、M2-explore、M6-director-seams、M2-director、`layers`：9 檔 420 條全過；`sites-core-m6`、`seams-m6`、M3-dive、smoke m3：113 條全過。
- `npx tsc --noEmit`：0 錯。

### combat 對 `field.dark`

有處理。`engine/src/core/battle/run.ts`（約 320、538 行）：戰場 `dark` 而攻擊者看不見黑暗（沒有夜視／see_dark）時，目標的迴避加 `darkEvade`（`rules.ts` 預設 2），也就是命中等效 −2；有夜視者不受影響。這一張只負責在「暗而沒有光」時把 `field.dark: true` 放進 `battle.field`，沒有改 combat。

### 舊介面的規則和這一張不一樣的地方

- 陷阱不重擺：舊介面 `refreshFloor` 連陷阱一起洗，這裡只搬 M 與 L（SITES 第 11 節）。
- 沒有開關燈：舊介面可以開關燈；這裡有沒有光只看 `area_rule.light_if`（預設帶 `light` 標籤的物品），視野 3／5（W105）。
- 陷阱失敗改成資料的效果（`traps.<kind>.fail`，內建來源），可再接 `fight`；舊介面是寫死的扣血。
- 舊介面的短休／睡覺：這裡只有短休（30 分鐘＋`restDone('breath')`），沒有「睡一覺」（W109）。

### SITES 第 11 節要跟著改的

- 寫明 `refresh.mode`（`never`／`leave`／`days: n`）與 `kept`、`visits` 的存法；「每天整張重新生成」讀成 `days: 1`、「每四週重排」讀成 `days: 28`。
- 寫明重擺只搬 M、L，離錨點（E、樓梯、H、R、連接格）要大於 `keep_away`，放不下就是載入錯誤。
- 寫明照明規則：暗＝`dark` 或夜晚的 `night`；有光＝`light_if`；暗而沒光時視野 1、戰場 `dark`、陷阱 DC +`dark_dc`。
- 寫明報告 `sites.trap`（一拍 `grid.roll`）、`sites.loot`、`sites.rest`，與觸發點 `enter_floor`／`open`／`rest` 的 `where`。

### DATA 要補的

- 內容種類 `area`：`id、name、district、grade(1–5)、map(special_map，kind: area，1–4 張)、entrance { block, facility }、light(dark|lit|night)、refresh { mode, days? }、requires?、encounters?、traps?、caches?`；`encounters.<k>` 是 `{ foes, faction?, cover? }`，`traps.<k>` 是 `{ name, check?, fail, fight? }`，`caches.<k>` 是 `{ give }` 或 `{ table: [{ weight, give }] }`。圖上 M／P／L 的 `kind` 對這三張表的鍵；第 1 層恰一個 E、其餘層沒有 E、每層至少一個 R；`dark` 與 `light` 要一致。`area` 不是 overridable。
- 規則表 `area_rule`（overridable，id `default`）：`trap_dc` 13、`dark_dc` 3、`trap_check { attr: 'intellect', skill: 'investigate' }`、`light_if`（預設 `has_item { tag: 'light' }`）、`light_sight` 3、`lit_sight` 5、`rest_minutes` 30、`keep_away` 1。
- 舊介面 `ui/src/data/dungeon.ts` 的垃圾滑道要照測試裡 `chuteMap()` 的轉法（S→E、U→`<`、D→`>`、E→M、T→P）搬成正式內容。

### 暫時的讀法與沒做的

- `days` 第一次進去用作者寫的版面，到期才第一次重擺。
- 戰鬥的 `grade` 用區的 `grade`。
- `encounters`、`traps`、`caches` 可以省略（圖上沒有對應標記就不用寫）。
- 短休本身不補 HP，只有時間、`restDone('breath')` 掛點與觸發點 `rest`。
- `hazard`、`alarm_minutes`（SITES 第 15 節）這張工單的「要做的」沒有列，沒做（W100）。
- 長休、營地（W109）、週輪換與淹水（W108）、開關燈（W105）、區的內容本身都沒做；測試自帶最小假資料。
