# M6-sites

- 交給：cpp-feature（sonnet）
- 目標：新功能 `sites` 的要地那一半：內容種類 `site`、活動 `site`（從街上的入口進去、在多層的地圖裡走、換層、從入口出來、戰敗被丟回門外、要地之間的地下通道）、`enter_floor` 觸發點；事件的 `move` 可以寫要地、任務區域、固定子網（director 宣告掛點 `director.move`，誰的地方誰回答）；quest 認 `site`／`area`／`net` 的任務點（格子的「任務：…」與地圖標記）。任務區域在 M6-areas、固定子網在 M6-net-maps。
- 規格出處：SITES 1.3、10、10.1、15 節；DISTRICTS 1.3 節；EVENTS 2.4 節（`move`）、3.1 節（`enter_floor`）、3.3 節（範圍 `site`）、4.2 節；DATA 14.4 節；COMBAT_SYSTEM 第 8 節（戰敗）；dev/status.md「M6 第五步後的使用者裁決」；dev/adr/0021 第四節「`at.where`」與文末「M6-sites 的讀法」W93～W103。
- 可以改的路徑：`engine/src/features/sites/`（新：`index.ts`、`model.ts`、`enter.ts`、`floors.ts`、`move.ts` 等）、`engine/src/features/index.ts`（加 `sitesFeature`，排在 `worldFeature`、`exploreFeature`、`directorFeature` 之後）、`engine/src/features/director/`（`body.ts`、`run.ts`、`model.ts`：`move` 的指示與掛點的宣告，幾行）、`engine/src/features/quest/`（`views.ts` 的 `whereOf`、`QuestPlace`、`questMarkers`；M6-quest-run 放 `usesOf` 的那個檔比 `marker` 的一處；`index.ts` 放行兩行）、`engine/tests/features/M6-sites.test.ts`（新）、dev/invariants.md（1071～1085）。
- 可以用的介面：M6-sites-core 的 `openMap` 的 `place`、`placeOf`、`placeMatch`、`isSiteMapKind`、`k.grid.onSheet`；核心 `closeMap`、`k.grid.usesOf`、`k.activity.define`／`allow`、`activity.end`、`isStreetMapKind`、`k.battle.getUnitSource`；效果 `move`（world 註冊；先問 `k.effects.has('move')`）組回到街上的變更；探索的地圖實例 `ext` 慣例（`guards`、`grade`、`dc_base`、`origin`；格式看 `features/explore/ext.ts`，**不 import**，自己寫 `map.ext` 變更）；核心條件 `flag`、`k.conditions.test`／`explain`。
- 不可以做的事：不改核心；不 import 別的功能（director、quest 的改動只在下面寫的幾處）；不寫任務區域（M6-areas）、固定子網（M6-net-maps）；不寫要地的內容（測試自帶）；不做權限層 `access`、`hazard`、子網的控制節點、`alarm_minutes` 與增援（W100：資料可以寫，引擎不讀）；共同的規定見 dev/work/M6-plan.md。

## 新的格式與鍵

- 內容種類 `site`（內容；不 `overridable`）：

  ```
  { id, name, district, grade: 1～5, owner?: 勢力 id,
    map: special_map 的 id（kind 'site'）,
    floors: [{ id: 圖的 id, name, access? }],
    entries: [{ id, name,
                from: { block, facility } | { site, floor, at },
                land: { floor, at },
                requires?: 條件或條件的陣列,
                fight?: { foes: UnitRef[], faction?, cover? } }],
    guards?: { <圖的 id>: { <G 標記的 id>: { foes: UnitRef[], faction? } } },
    memory?: string[] }
  ```

  - `floors` 和地圖的 `sheets` 一一對應、同順序（樓層 id ＝ 圖的 id，W93）。`access` 只存、不讀（W100）。
  - `land.at` 是那一層的一個 `E` 標記：進來站在那裡，離開也從那裡。
  - `from.facility` 是街區 `facilities` 的鍵（版面上 F 的 id，同 `placeMatch` 的 `facility`）。`from: { site, floor, at }` 是從另一處要地那一層的那個標記走過來（地下通道，W99）。
  - `memory` 是記憶旗標的名字（`site:<id>:<事>` 的 `<事>`）：只給載入檢查與畫面列，旗標由事件寫（W98）。
  - 載入檢查（`ready`）：地圖存在、種類是 `site`、`floors` 對得上；每個 `land.at` 是那一層的 `E`；`from` 查得到；`guards` 的層與標記查得到而且是 `G`；`requires` 看得懂；`fight.foes` 每一筆的 `from` 有人提供單位來源。**警告**（不擋）：入口少於兩個、或每個入口都有 `fight`（SITES 1.3「至少兩種，其中一種不用打」）。
- 狀態 `state.ext.sites = { run?: { kind: 'site' | 'area', id, map, entry, floor, since }, seq }`（`area` 留給 M6-areas）。
- 活動 `site`（order 60；進行中＝`run` 在）。放行：`commit:sites.`、`site.start`（同一處裡換層，第 6 項）、`grid.`、`commit:grid.`、`battle.`、`commit:battle.`、`chain:battle_end`、`battle.retry`、`event.start`、`commit:event.`、`scene.start`、`commit:scene.`、`commit:defeat.`、`commit:gear.`、`commit:drug.`、`commit:medical.`、`chain:free_action`。原因「你在<名字>裡：只能做這裡的事（走、打、這裡的事件）；要出去就走到入口。」。
- 報告：`sites.enter`、`sites.floor`、`sites.leave`、`sites.thrown`。
- 觸發點 `enter_floor`（W102）：`where: { place: 'site', site, district, floor }`（`floor` 是圖的 id，字串：導演的 `where` 比字串）。範圍 `site` 已經在 `event_scopes.json`（`enter_floor` 0.25）。
- 掛點 `director.move`（director 宣告；W101）：

  ```ts
  'director.move': [{ state: GameState; move: Record<string, unknown>; phase: 'check' | 'run' }, { kind: string; setup: Record<string, unknown> } | string | void]
  ```

  回答的人認得這個 `move`（例：寫了 `site`）就回 `{ kind, setup }`（要開的活動與它的 setup）；認得但寫錯回一句原因；不是它的不回。sites 答 `site`；M6-areas 答 `area`；M6-net-maps（netrun）答 `net`。

## 要做的

1. **內容與檢查**：上面的格式、`siteProblems`、`siteOf(k, id)`。
2. **從街上進去**：`k.grid.usesOf`：只在街區地圖上（`isStreetMapKind(ctx.map.kind)`），站的標記是某個入口的 `from.facility`、而且 `state.location.block` 是 `from.block` → 每個入口一項「進入<要地名>：<入口名>」；`requires` 不成立灰掉（`k.conditions.explain` 接成句子）。點了 → `sites.enter` 的草稿：`launch` 活動 `site`，`setup: { site, entry }`。
3. **活動 `site` 的 `start`**（`setup: { site, entry } | { site, floor, at? }`）：
   - 檢查：要地存在；寫 `entry` 時入口存在、`requires` 成立；已經在別處要地或任務區域裡 → `ActionBlocked('先離開<那裡>。')`；已經在同一處裡 → 第 6 項。
   - 入口有 `fight`：`start` 回的草稿**只** `launch` 那一場（`mode: 'meat'`、`allies` 是隊伍、`foes`、`cover` 沒寫是 `'medium'`、`origin: { escapable: true, place: <入口名>, faction?, ext: { sites: { site, entry, gate: true } } }`），`run` 還不寫。`activity.end kind battle`、`origin.ext.sites.gate` 是這一場：`win` → 進去（下一條的變更，由這個回答給）；輸了照戰敗走，戰敗被接受之後人還在門外。
   - 進去：`openMap(k, state, site.map, { owner: 'sites:<id>', sheet: land.floor, at: land.at, place: { where: 'site', id }, ext: { grade, dc_base: 10 + grade × 2, origin: { sites: { site: id } }, guards: <這一層的 guards> } })`（探索把 `ext.origin` 整份放進它開的戰鬥的 `origin.ext`）；寫 `run`；報告 `sites.enter` 帶觸發點 `enter_floor`。
   - **每次進去都重開一份**（W98）：上次打倒的守衛、拿走的東西都回來。「記得你」由事件寫旗標 `site:<id>:<事>`，入口的 `requires` 讀它（通風口焊死了＝那個入口要「沒有那個旗標」）。
4. **換層**：`k.grid.onSheet`：實例是 `run.map` 而且換到的那一張在 `place.sheets` 裡 → 變更 `map.ext`（`guards` 換成新那一層的；探索的 `guards` 以標記 id 為鍵、每一層都有 `G1`，所以只放現在這一層的；其餘鍵照原樣）、`run.floor`；觸發點 `enter_floor`。「到了<層名>。」核心已經說了，不重複。
5. **離開**：`k.grid.usesOf`：實例是 `run.map`、站的標記是某個入口的 `land.at`（同一層）→「離開：<入口名>」。點了 → `sites.leave`：
   - `closeMap` 這一份、清掉 `run`；`from` 是街上 → 效果 `move { block: from.block, at: from.facility }` 的變更站回那一格（沒有人註冊 `move` 時灰掉，原因「回不到街上（城市的功能沒有裝）。」）。
   - `from` 是另一處要地 → 開那一處（同第 3 項的「進去」，落在 `from.floor` 的 `from.at`，`run` 換成那一處；不經過那一處的 `requires` 與 `fight`）。
   - 帶 `activity.end`（kind `site`，`outcome: 'left'`，`result: { site, entry }`）。
   - 地下通道的另一頭：`from: { site: B, floor, at }` 的入口，在 B 那一層那個標記上列「前往<這一處>：<入口名>」（`requires` 照查）。
6. **同一處裡換層**（事件的電梯、`move { site, floor }`；W101）：`start` 發現已經在同一處裡 → 不重開：`map.sheet`（`seen` 照落腳處看得到的）、`map.at`（`at` 沒寫是那一層掃描順序第一個 `E`，沒有 `E` 是第一個走得上去的格子）、`map.ext` 換守備、`run.floor`、觸發點 `enter_floor`；報告 `sites.floor`。**核心若不讓進行中的活動再被 `launch` 一次**（`site.start` 放行了，`start` 還是沒被呼叫或被擋），停下來回報，不要另外繞路。
7. **戰敗**（W103）：`activity.end kind defeat`、`outcome: 'accept'`、`run` 還在：
   - `state.maps.at` 還在 `run.map` 上 → `closeMap`、清掉 `run`、用 `move` 回到這一次入口的 `from`（入口是地下通道的話，回到那一處第一個在街上的入口外面）；報告 `sites.thrown`（「你被丟了出來。」）。
   - `maps.at` 已經不在這份實例上（戰敗的事件把人帶去別的地方）→ 只 `closeMap`、清掉 `run`。
   - 兩種都帶 `activity.end`（kind `site`，`outcome: 'thrown'`）。
8. **事件的 `move`**（director 的改動；W101）：
   - `body.ts`：效果清單裡 `kind: 'move'`、寫了 `site`、`area`、`net` 其中一個而沒有 `block` 的那一筆是**指示**（`isDirective` 認它，和 `fight`、`chain`、`start` 一起算「同一個選項只開一段活動」）；同時寫 `block` 和這三個之一是一條問題。內容檢查時問 `director.move`（`phase: 'check'`）：有人回 `{ kind, setup }` 就過；回字串就是那一句；沒有人回 → 「move 到<那個地方>：沒有功能接得了（要地、任務區域或固定子網的功能沒有裝）。」。
   - `run.ts`：指示變成 launch 的那一段（現在第 392 行 `start` 的旁邊）：問 `director.move`（`phase: 'run'`）→ `{ kind, setup, origin: from }`；沒有人回（之後才拿掉的）就略過，照 `start` 的做法。
   - sites 回答 `site`：`{ kind: 'site', setup: { site, floor?, at? } }`；`floor` 照 W93（整數或圖的 id）、`at` 是那一層的標記，寫了要查得到。這一張的測試用替身回答 `area`、`net` 各一條。
   - `move { block }` 照舊是 world 的效果，不經過這裡。
9. **quest 的幾處**（M6-quest-run、M6-quest-start 已做完）：
   - `whereOf`：`net` 的名字先查 `net_map`、再查 `net_site`、最後 `block`（有人定義那個種類才查）；`site`、`area`、`net` 寫了 `floor` 時 `QuestWhere` 多 `floor`（層名：`site` 的 `floors[].name`，沒有就圖的 `name`）與 `marker`。
   - 格子的「任務：…」：`site`、`area`、`net` 的任務點寫了 `marker` 時，`usesOf` 拿到的標記 id 也要對得上（W94）；沒寫 `marker` 是那一層的每一個標記都列（和 `block` 不寫 `facility` 一樣）。
   - `QuestPlace` 多 `site?`、`area?`、`net?`、`floor?`（圖的 id）；`questMarkers` 的回報點：開著的任務點 `at` 是這個地方（寫了 `floor` 的要是這一層）就給，`where` 帶 `floor`、`marker`；`QuestMarker` 的說明寫「有 `marker` 標在那一格，沒有就標在這一層掃描順序第一個 `E`」（畫面照做）。M6-quest-run 原本「`net` 不標」改成：網內街區照舊不標；固定子網與群落照這一條標。
   - 放行：`k.activity.allow('site', …, 'quest')`：quest 開視窗的那個 doing 與 `commit:quest.`（照 quest 自己在別的活動放行的寫法；沒有先例就照活動 `quest` 的 `start` doing）。
10. 給畫面的：`siteView(k, state)`（在哪一處、第幾層／共幾層、層名、這一層的入口位置、等級與主人）；`siteEntries(k, state)`（站在街上某個設施時，這裡的要地入口與灰掉的原因；畫面也可以直接讀 `usesOf`）。
11. 不變式（1071～1085）：在要地裡 `placeOf` 一定是那一處、`state.location` 不變（W95）；離開或被丟出來之後沒有殘留的地圖實例與 `run`；`enter_floor` 每換一層恰好一次；`move` 的指示沒有人接時載入擋下、執行時略過；拿掉 sites 照樣跑。

## 驗收條件（`engine/tests/features/M6-sites.test.ts`；測試自帶一塊街區、一處三層的要地（兩個街上的入口：一個要旗標、一個要先打一場）、一處從第一處第 2 層的地下通道進的兩層要地）

- 站在街上入口的設施上列兩個入口；要旗標的那個灰掉、原因句對；立了旗標之後能進。
- 進去：落在 `land` 的那一格；`placeOf` 是 `site`、第 1 層；`state.location` 和進去之前一樣；報告帶 `enter_floor`（`where.site`、`where.floor`）；活動 `site` 擋住交易（原因句對）、放行走格子與戰鬥。
- 先打一場的入口：贏了才進去；輸了、戰敗被接受之後人在門外、沒有開地圖。
- 走樓梯到第 2 層：`enter_floor` 一次；`ext.guards` 換成第 2 層的；裝了探索時第 2 層的 `G1` 照第 2 層的敵人開打。
- 從入口離開：回到街上的那一格、實例關掉、`run` 清掉、`activity.end` 一次。再進去：守衛回來了。
- 地下通道：第一處第 2 層的那個標記上列「前往第二處」；過去之後 `placeOf` 是第二處；從那一頭離開回到第一處的那一格。
- 戰敗：第 3 層打輸、接受 → 回到這一次的入口外面、`sites.thrown`；替身戰敗事件把 `maps.at` 換掉 → 只清掉要地。
- 事件的 `move`：`move { site, floor: 2 }` 在街上 → 開進那一處的第 2 層；人在那一處第 1 層時 → 只換層（不重開，第 1 層打倒守衛的記錄還在）；`move { site: 不存在 }` 載入擋下、句子對；`move { block, site }` 擋下；替身回答 `area`、`net` 各開出它要的活動；拿掉 sites 時 `move { site }` 的事件載入擋下、其餘事件照常。
- quest：任務點 `at: { where: 'site', site, floor: 2 }` 在第 2 層的標記上列「任務：…」、第 1 層沒有；寫了 `marker: 'E1'` 時只在那一格；`questMarkers({ site, floor })` 給這一點、`where.floor` 是層名；`block` 的任務點在要地裡不列（M6-quest-run 補充的那一條）。
- 拿掉 sites：quest、director、explore 的既有測試照常。
- `npx tsc --noEmit` 0 錯；M6-quest、M6-quest-run、M6-quest-start、director、explore 既有的測試全過。

## 依賴

M6-sites-core；M6-director-seams（都改 director）；M6-quest-start（都改 quest；這一張排在它之後、M6-legend 之前）。

## 完成時回報

改了哪些檔、測試結果、director 與 quest 各改了哪幾行、第 6 項核心讓不讓同一個活動再 `launch`、SITES 15 節的樣本對不上的欄位（`subnet`、`hazard`、`entries.kind`、`via`、`alarm_minutes`）、EVENTS 2.4 的 `move` 要補的寫法、DATA 要補的內容種類 `site`。


## 做完了

### 改了哪些檔

新增（`engine/src/features/sites/`）：`model.ts`（常數、`SiteEntity`、`readRun`、`siteProblems`、`siteReadyProblems`、`siteWarnings`）、`enter.ts`（入口、換層、離開、被丟出來的草稿與 `useHere`）、`floors.ts`（`onSheet`：換層時換守衛、發 `enter_floor`）、`move.ts`（回答 `director.move`）、`views.ts`（`siteView`、`siteEntries`）、`index.ts`（`sitesFeature`）。

修改：`engine/src/features/index.ts`（登錄 `sitesFeature`）、`engine/src/features/director/{body,run,index}.ts`、`engine/src/features/quest/{nodes,run,index,views}.ts`、`dev/invariants.md`（1071～1085）。

測試：`engine/tests/features/M6-sites.test.ts`（44 條）。

### 測試結果

- `M6-sites`、`layers`、`sites-core-m6`、M6-quest、M6-quest-run、M6-quest-start、M6-director-seams、M2-director、M2-event-run、M2-explore、M1-explore、M1-explore-unit、M2-world：13 檔 534 條全過。
- 戰敗相關（M1-defeat、M2-defeat、M3-defeat-net、M5-defeat-entry）：113 條全過。
- `npx tsc --noEmit`：除了 `tests/features/M6-mech-skills.test.ts`（M6-mech-skills 同時在跑）的型別錯誤，0 錯。
- 不是這張造成的紅：`tests/smoke/invariants-doc.test.ts` 的「編號連續」（表裡本來就有缺號，1200～1214 本身沒有重複）；`replay.test.ts` 的 m5-commission、m5-media、m5-opinion（拿掉 `sitesFeature` 一樣紅）。

### director 與 quest 改了哪幾行

- director：`body.ts` 加 `MOVE_TARGETS`、`MOVE_WHAT`、`isMoveDirective`、掛點 `director.move` 與 `askMove`，`directiveProblems` 加 `move` 一支，`outcomesProblems` 擋 `block` 與 site／area／net 同寫，「一組最多一個指示」的句子加上 move；`run.ts` 的 `launchesOf` 加 `move` 一支（呼叫 `askMove(..., 'run')`）；`index.ts` 補標頭說明與三個匯出。
- quest：`nodes.ts` 的 `hereMatches` 在 `placeMatch` 之後多比 `at.marker`（沒傳 marker 就用 `gridHere` 現在站的那一格）；`run.ts` 的 `questUses` 多一個 `marker` 參數、`usesOf` 那一行改傳 `marker.id`；`index.ts` 加 `activity.allow('site', 'quest.start')` 與 `'commit:quest.'` 兩行；`views.ts` 的 `QuestPlace` 加 `site`、`area`、`net`、`floor`，`QuestWhere` 加 `floor`、`marker`，`whereOf` 認 net，`questMarkers` 標 site、area、固定子網與群落。

### 第 6 項：核心讓不讓同一個活動再 `launch`

讓。site 進行中再 `launch` 同一個活動（換層與通道用），靠 `activity.allow('site', 'site.start', OWNER)` 放行 `blockOf('site.start')`，核心不用改；測試「進去」「地下通道」「事件的 move 只換層」都走這條。

### SITES 15 節樣本對不上的欄位

`subnet`、`hazard`、`alarm_minutes` 沒讀（不在這張的範圍，留給 M6-net-maps／M6-areas）；`entries.kind` 不讀（入口一律在街上或通道，由 `from` 的有無分）；`via` 改寫成 `from { site, floor, at }`；另外 `phase`、字串形式的 `facilities` 與 `exit` 也沒讀。SITES 15 節 894 行已經有說明這些沒讀的欄位。

### EVENTS 2.4 要補的 `move` 寫法

`move` 那一列補：「`{ kind: 'move', site, floor?, at? }`（沒有 `block`）是指示，走 `director.move`：`site` 由 sites 回答，`area`、`net` 由各自的功能回答；`floor` 寫整數（第幾層）或圖 id，`at` 是那一層的標記 id；載入時要地、floor、at 查不到就擋下，`block` 與 site／area／net 同寫擋下；執行時沒人回答就略過。人已在同一處時只換層、不重開。」

### DATA 要補的內容種類 `site`

DATA 14.4 已經有 `site`；小補：戰敗丟出去走 `report.after`（`defeat.accept`、`defeat.option`）、點擊報告 `sites.go`、入口要先打一場的 `fight` 欄位與 `cover`、`memory`。

### 四張清單

暫定的讀法：
1. 點擊的報告叫 `sites.go`，進去、換層、離開另有 `sites.enter`、`sites.floor`、`sites.thrown`。
2. 戰敗丟出去掛 `report.after`，不掛 `activity.end`。
3. 通道過去時對來源那一處發 `activity.end`（`left`）。
4. 從通道那一頭離開回來時，`run.entry` 是來源那一處的預設入口。
5. `move` 的 setup 把 `floor` 整理成圖 id。
6. 人被帶去別處（`maps.at` 換掉）的「只清掉」情形也用報告 `sites.thrown`，`result` 是 `cleared`。

多做的：
1. 進入口時不呼叫 `map.arrive`（守衛在入口那一格看見玩家這件事不查）。
2. 匯出 `siteView`、`siteEntries`。
3. 多兩條警告（入口少於兩個、每個入口都要先打一場）。

不一致：
- 工單寫戰敗在 `activity.end` 的 hook 裡處理，但那一刻戰敗事件改的狀態（例如 `maps.at`）看不到，無法分辨「被丟出來」與「被帶去別處」，所以改掛 `report.after`。

要改的文件：EVENTS 2.4（`move` 列）、DATA 14.4（上面的小補）。
