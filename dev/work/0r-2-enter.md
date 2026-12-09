# 0r-2-enter：設施的小地圖（world：進出、營業時間、打烊請出去、帶進店、worldView、功能盤點、載入檢查）

- 交給：**cpp-feature**。
- 狀態：待派（2026-12-09 開）。
- 前置與順序：
  - **等 0r-1-core 提交**（要用 `facilityRoomDef`、`inFacilityRoom`、`isFacilityMapKind`、`FACILITY_DEFAULT_MAP`、`post` 格子）。
  - 0r-3-host（npcs）等這張提交；0r-4-ui 第 2 步以後等這張與 0r-3。0r-5 的資料單可以和這張同時做，但**重建正式包等這張與 0r-3 都提交**。
  - 和別張不撞檔：別張正在改的 `engine/src/features/scene/`、`engine/data/prompts/`，這張不碰。
- 目標：
  - **F 是連接格**（D4）：在街上走上有小地圖、開著的 F（路上任何一格），這一段路停在那一格，接著提交 `world.enter` 進到店裡；在店裡走上門口 `E`，接著提交 `world.leave` 回到街上那一格 F。店裡走路不花時間、不發 `walk`。
  - **營業時間**（D9）：種類的 `hours`＋各店的 `open`；原因句帶營業時段的字。
  - **打烊請出去**（D10）：回合結束時人在打烊的店裡，請回街上，日誌一句。
  - **帶進店**（D13）：`arrive`／效果 `move` 帶到有小地圖的 F 直接放進店裡；帶到別處時關掉店的小地圖。
  - `worldView` 多 `room` 與每一間的 `room`、`hours`。
  - 功能盤點的三處：任務的 `hereMatches`、逛街直播的 `kindBlocks`、商店的「進店」。
  - 載入檢查：`facility_type.hours`／`map`／`staff`，街區那一間的 `map`／`staff`／`bgm`。
- 規格出處（都已經改好）：docs/world/SITES.md 16.6 節（營業時間的算法、字、打烊時）、17.1～17.3 節；docs/systems/DATA.md 9.4、12 節（欄位與載入檢查）；docs/art/UI.md 3.16 節（worldView 給畫面的）。
- 決定：dev/adr/0081 第二、四、五、六節；不變式 2763～2770。總覽 dev/work/SPEC-0r.md。
- 可以改的路徑：
  - `engine/src/features/world/`（`model.ts`、`index.ts`、`arrive.ts`、新檔 `room.ts`）
  - `engine/src/features/quest/nodes.ts`（只有 `hereMatches` 的第 173 行）
  - `engine/src/features/live/slot.ts`（只有 `kindBlocks` 的第 200 行）
  - `engine/src/features/trade/index.ts`（只有第 77～78 行的 `usesOf`）
  - `engine/data/schemas/block.json`、`engine/data/schemas/facility_type.json`
  - 既有測試：`engine/tests/features/M2-world.test.ts` 第 373、379、501～503 行（見第 9 步）；其他因為原因句或 worldView 多欄位而紅的，照第 9 步的規則改，逐一列在回報。
  - 搬 `engine/tests/pending/0r-2-enter.test.ts` 到 `engine/tests/features/0r-2-enter.test.ts`；dev/invariants.md 2763～2770 的測試路徑；本檔的回報段落。
- 可以用的介面：
  - 核心：`facilityRoomDef`、`inFacilityRoom`、`isFacilityMapKind`、`FACILITY_DEFAULT_MAP`、`openMap`、`closeMap`、`gridHere`、`Sheet`、`ActionBlocked`、`segmentOf`、`segmentWeekdayOf`、`SEGMENT_IDS`、`isId`、`k.activity.blockOf`、`k.hooks.on`。
  - world 自己的（`planArrive`、`blockEntry`、`facilitiesOf`、`sheetOfBlock`、`markerOf`、`worldOf`、`OWNER`）。
- 不可以做的事：
  - 改核心、改 npcs（顧店的人是 0r-3）、改介面、改資料包與 `tools/import`。
  - 改存檔格式、加讀檔修復、加新的變更種類（進出只用既有的 `map.open`、`map.close`、`map.at`、`map.sheet`、`location`）。
  - 讓沒寫 `map` 的設施行為改變（除了打烊的原因句）。
  - 功能之間互相 import（quest、live、trade 只 import 核心的 `isFacilityMapKind`）。
  - commit、stash。
- 驗收測試（寫好、現在會失敗，做完要全過）：`engine/tests/pending/0r-2-enter.test.ts`，不變式 2763～2770。
  - 跑法（在 `engine/`）：`npx vitest run --config vitest.pending.config.ts 0r-2-enter`
  - 回歸：`npx vitest run`、`npm run typecheck`。
- 完成時回報：改了哪些檔、測試結果、既有測試改了哪些檔哪幾行（照第 9 步分類）、遇到的規格問題；寫在本檔最後的「回報」。

## 名詞

- **店的實例**：小地圖的地圖實例，`owner: 'world:room'`（匯出常數 `ROOM_OWNER`），`ext.room = { block, facility, open }`（`open` 是開這份實例那一刻店開不開）。
- **街區的實例**：world 原本開的那一份（`owner: 'world'`，`ext.block`，記在 `worldOf(state).instances[block]`）。人在店裡時它照舊開著。
- **有小地圖的 F**：`facilityRoomDef(k, block, marker) !== null` 的設施標記。其他的設施叫「一格的設施」，完全照舊。

## 要做的（照順序）

### 1. 營業時間（`model.ts`）

- `FacilityDef` 加 `map?: string | boolean`、`staff?: string | false`、`bgm?: string`；`FacilityTypeEntry` 加 `hours?: OpenDef`、`map?: string | boolean`、`staff?: string | false`。
- 常數（只在 world 裡；核心沒有時段的中文名）：

  ```ts
  export const SEGMENT_TEXT: Record<SegmentId, string> = { dawn: '清晨', morning: '上午', noon: '中午', afternoon: '下午', prime: '黃金時段', late: '深夜' }
  export const WEEKDAY_TEXT = ['週一', '週二', '週三', '週四', '週五', '週六', '週日'] as const
  ```

- `hoursText(h: OpenDef | undefined): string`（SITES 16.6「營業時段的字」；驗收測試有 15 個例子）：
  - 時段：沒寫或六個都有是「全天」。否則把有的時段放在一圈（`SEGMENT_IDS` 的順序，`late` 之後接 `dawn`）上切成**連續的段**；每段從「前一格沒有」的那一格開始；段照起點在 `SEGMENT_IDS` 裡的位置排；一格的段寫名字，兩格以上寫「起～迄」；段之間用「、」。例：`dawn, noon, late` → 「中午、深夜～清晨」。
  - 星期：沒寫或七天都有就不寫。否則同樣在一圈（週日之後接週一）上切段，寫法同上（「週六～週日」「週一、週三、週五」）。
  - 合起來：沒有星期 → 時段的字；有星期而時段是全天 → `<星期>全天`；都有 → `<星期>的<時段>`。
- `closedReason(text: string): string` → `現在沒有開。營業時間：${text}。`（`CLOSED_REASON` 常數拿掉；匯出它的地方一起改）。
- `facilityHours(k: Pick<Kernel, 'content'>, f: FacilityDef): OpenDef | undefined` → `f.open !== undefined ? f.open : 種類的 hours`。
- `facilityOpen(k: Pick<Kernel, 'content' | 'timeRules'>, state, f)`：改成讀 `facilityHours`（`{}` 與 `undefined` 都是全天），其餘照舊。三個呼叫處（index.ts 第 113、223、330 行）傳的 `k` 本來就有 `content`。
- `export const ROOM_OWNER = 'world:room'`。

### 2. 單筆的載入檢查（`model.ts`）

- 把 `facilityProblems` 裡 `open` 的檢查（第 156～162 行）抽成 `hoursProblems(v: unknown, label: string): string[]`，`open` 傳 `` `${at}：open` ``、種類傳 `'hours'`：
  - 原本的三句照原本的字，只把 `${at}：open` 換成 `${label}`：`${label} 要是 { time?, weekday? }`、`${label}.time 要是時段 id 的陣列（${SEGMENT_IDS.join('、')}）`、`${label}.weekday 要是 0～6 的陣列（0 是週一）`；
  - 新加三句（DATA 12 節「物件、只收這兩個鍵、陣列非空、值不重複」）：值重複 `${label}.time 有重複的時段`、`${label}.weekday 有重複的星期`；多了別的鍵 `${label} 只收 time 與 weekday`。
- `facilityProblems` 加：
  - `map`：非空字串、`true` 或 `false`，否則 `${at}：map 要是 special_map 的 id、true 或 false`；
  - `staff`：非空字串或 `false`，否則 `${at}：staff 要是非空字串（無名店員的稱呼）或 false`；
  - `bgm`：`isId`，否則 `${at}：bgm 要是曲子的 id（小寫英文、數字、底線）`。
- `facilityTypeProblems` 加 `hours`（`hoursProblems(e.hours, 'hours')`）、`map`、`staff`（訊息同上、不帶 `${at}：`）。
- 驗收測試用正規式比對（`/block\/b_market.*facilities\/F1：map/`、`/facility_type\/fac_shop.*hours\.time/`……）；前綴 `block/<id>：`、`facility_type/<id>：` 是內容登錄表自己加的。

### 3. 跨筆的檢查與引用（`model.ts` 的 `worldProblems`、`index.ts` 的 `defineKind`）

- `block` 的 `refs` 多：每一間 `map` 是字串時 `['special_map', map]`。`facility_type` 的 `defineKind` 加 `refs: (e) => typeof e.map === 'string' ? [['special_map', e.map]] : []`。
- `worldProblems` 多：
  - 每一塊街區的每一間：`map` 是字串、查得到、但 `kind` 不是 facility → `block/<id>：設施 <標記>（<店名>）的 map <map> 不是設施的小地圖（kind 要是 facility，現在是 <kind>）`；
  - 每一種設施：同樣 → `facility_type/<id>：map <map> 不是設施的小地圖（kind 要是 facility，現在是 <kind>）`。
  - 判斷用 `isFacilityMapKind`。

### 4. 進出（新檔 `room.ts`，`index.ts` 匯出 `ROOM_OWNER`、`enterFacility`、`leaveFacility`、`closedReason`、`hoursText`、`facilityHours`、`SEGMENT_TEXT`）

- 常數：`ENTER_USE = 'world.enter'`、`LEAVE_USE = 'world.leave'`、`CLOSED_OUT = 'world.closed_out'`。
- `roomsOf(state)`：`state.maps.instances` 裡 `owner === ROOM_OWNER` 的實例（照 id 數字排）。
- `currentRoom(state)`：人站的那一份是店的實例就回它，否則 `undefined`。
- `enterFacility(k, state, facility?: string): ReportDraft`
  1. `block = blockEntry(k, state.location.block)`；`marker = facility ?? 人現在站在街區的實例上、腳下那一格的標記 id`（`gridHere` 的實例 `owner` 要是 `OWNER`，標記要在 `facilitiesOf(block)` 裡）。
  2. `def = facilityRoomDef(k, block.id, marker)`；拿不到 → `throw new ActionBlocked('這裡沒有可以進去的店。')`。
  3. `f = facilitiesOf(block)[marker]`；`facilityOpen` 是 false → `throw new ActionBlocked(closedReason(hoursText(facilityHours(k, f))))`。
  4. 變更：每一份 `roomsOf(state)` 先 `closeMap(state, id)`（打烊請出去留下的舊實例在這裡清掉）；接著 `openMap(k, state, def.builtin ? def.map : def.map.id, { owner: ROOM_OWNER, by: OWNER, ext: { room: { block: block.id, facility: marker, open: true } } })` 的變更（它會站到第一張圖的第一個 `E`）；最後 `{ op: 'location', to: { district: block.district, block: block.id, facility: marker } }`。
  5. 草稿：`kind: 'action'`、`action: ENTER_USE`、`actor`（有 `state.pc` 時）、摘要 `走進${f.name}。`、`triggers: [{ point: 'enter_facility', where: { district, block, facility: f.type } }]`（只有這一個）。
  - 傳 `facility` 的那一種是給 onEnter 用的：那時人還沒走到 F（草稿是照走之前的狀態做的），所以不看腳下，直接用它。
- `leaveFacility(k, state): ReportDraft`
  1. 不在店的實例上 → `throw new ActionBlocked('你不在店裡。')`。
  2. 從 `ext.room` 拿 `block`、`facility`；街區的實例 id 是 `worldOf(state).instances[block]`；F 的座標從 `sheetOfBlock` 的那一張找。
  3. 變更：`closeMap(state, 店的實例 id)`（會先 `map.at: null`）→ `{ op: 'map.at', to: { map: 街區實例, sheet, x, y } }` → `location` 是 `{ district, block }`（不帶 `facility`）。
  4. 草稿：`action: LEAVE_USE`、摘要 `從${f.name}出來，回到街上。`。
- `closedOutDraft(k, state): ReportDraft`：同 `leaveFacility` 但**不關實例**（只 `map.at` 到街上的 F、改 `location`），`kind: 'system'`、`action: CLOSED_OUT`、摘要 `${f.name}打烊了，你被請回街上。`。為什麼不關：同一回合的其他 `turn.end` 草稿（事件的 `move`……）是照還在店裡的狀態算的，裡面可能有關這份實例的變更；先關掉它們會不合法。舊實例在下次進店、出店或 `planArrive` 時清掉。

### 5. 走路與「這裡」（`index.ts` 的 `onEnter`、`hereUses`）

- `onEnter` 一開頭多一段**店裡**：`ctx.at.map` 那一份的 `owner === ROOM_OWNER` 時：腳下是 `E` 標記 → `return { stop: true, followUps: [leaveFacility(k, ctx.state)] }`；其他格 `return`（不加時間、不加 `world.steps`、不發 `walk`）。
- 街上（原本的流程）走到**有小地圖的 F**（`fac` 有、`facilityRoomDef` 不是 null；不管是不是 `ctx.last`）：
  - `location` 照「沒有設施」那樣寫（不設 `facility`），不發 `enter_facility`；
  - 開著：`return { changes, triggers, stop: true, followUps: [enterFacility(k, ctx.state, marker.id)] }`；
  - 關著：`return { changes, triggers, stop: true, line: `到了${fac.name}。${closedReason(hoursText(facilityHours(k, fac)))}` }`（驗收測試的摘要是「走了 2 格。到了霓虹酒吧。現在沒有開。營業時間：黃金時段～深夜。」）。
  - 一格的設施照原本的。
- `hereUses`：
  - 店裡（`owner === ROOM_OWNER`）：標記是 `E` → `[{ id: LEAVE_USE, name: '回到街上', block: null }]`；其他 `[]`。
  - 街上有小地圖的 F → `[{ id: ENTER_USE, name: `進去：${fac.name}`, block: 開著 ? null : closedReason(...) }]`。
  - 一格的設施打烊 → `[{ id: 'closed', name: '進去', block: closedReason(...) }]`（只換原因句）。

### 6. 打烊請出去（`index.ts` 的 `install`）

```ts
// 打烊請出去（D10；SITES 16.6）：排在導演前面（order -10），這一回合的事做完、事件開出來之前先請出去
k.hooks.on('turn.end', OWNER, ({ state }) => closedOut(k, state), -10)
```

`closedOut`：人在店的實例上、`ext.room.open === true`、那一間現在 `facilityOpen` 是 false、`k.activity.blockOf(state, `commit:${CLOSED_OUT}`) === null` → `[closedOutDraft(k, state)]`，否則 `undefined`。被事件帶進打烊中的店（`open: false`）不請；活動進行中延到之後的回合（驗收測試有）。

**使用者 2026-12-09 追加：只請客人。** 主角在這一間有打工的工作（工作地點是這一間）就不請。world 不能 import work：用條件掛點（例 `works_here { facility }`），work 註冊回答「主角有沒有一份工作的工作地點是這一間」；沒有人註冊時當成客人。closedOut 在其他條件都成立後先問它，回 true 就 `undefined`。補驗收測試：在這一間打工的人打烊不被請出去；同一間店的客人被請出去；換一間沒有工作的店照請。規格見 SITES 16.6、ADR 0081 第五節。

### 7. 帶進店與清掉（`arrive.ts` 的 `planArrive`）

- 最前面：每一份 `roomsOf(state)` 的 `closeMap(state, id)`。
- 原本的街區實例與 `map.at` 照舊。
- `marker` 是有小地圖的 F 時，再開店的實例：**這一批裡剛開了街區的實例時**，用 `{ ...state, maps: { ...state.maps, seq: state.maps.seq + 1 } }` 去叫 `openMap`（兩份實例的 id 才會接著、不撞；驗收測試查「店的 id 是街區的加一」）；`ext.room.open` 是 `facilityOpen(k, state, f)`；`location` 帶 `facility`。
- 其他情形（一格的設施、出口）照舊，只是前面多了關店的實例。
- 效果 `move` 本來就呼叫 `planArrive`，不用另外改。

### 8. worldView（`index.ts`）

- 每一間多 `room: facilityRoomDef(k, block.id, marker) !== null`、`hours: hoursText(facilityHours(k, f))`；`reason` 改成 `open ? null : closedReason(hours)`。
- `WorldView` 多 `room: { marker, name, type, typeName, hours, open } | null`：人站的實例 `owner === ROOM_OWNER` 而且 `location.facility` 有值時是那一間，否則 `null`。（這裡不必呼叫 `inFacilityRoom`：world 認得自己的 owner。）`facility`、`exits`、`facilities` 照舊。

### 9. 功能盤點與既有測試

- `quest/nodes.ts` 第 173 行：`const street = mapKind === null || isStreetMapKind(mapKind) || isFacilityMapKind(mapKind)`（店裡也算在街區：任務點掛在顧店的人身上時才對得上）。
- `live/slot.ts` 第 200 行：`if (!g || !(isStreetMapKind(g.map.kind) || isFacilityMapKind(g.map.kind)))`。
- `trade/index.ts` 第 77～78 行：只有 `ctx.state.location.facility === marker.id` 時才列「進店」（站在門上不列；店裡由核心轉過來的那一次 `location.facility` 就是它；一格的店站上去本來就是它）。
- `engine/data/schemas/block.json`：`facilities` 每一間的 properties 加 `map`（`["string", "boolean"]`）、`staff`（`["string", "boolean"]`）、`bgm`（字串，pattern 同 id）；說明照 DATA 12 節。`facility_type.json` 加 `hours`（同 `open` 的形狀）、`map`、`staff`。
- 既有測試只改「因為這張的規則改了」的那幾行，三類：
  1. 原因句：`'現在沒有開。'` → `'現在沒有開。營業時間：<字>。'`（M2-world 第 373 行是「上午～下午」，第 379 行是「週六全天」）；
  2. worldView 的設施列多 `room`、`hours`（M2-world 第 501～503 行：三間都是 `room: false`，`hours` 依序「上午～下午」「全天」「週六全天」，F3 的 `reason` 是「現在沒有開。營業時間：週六全天。」）；
  3. 商店的「進店」：沒站在那一格（`location.facility` 不是那一間）卻期待列出來的。
  - 其他紅的先停下來回報，不要改。

### 10. 收尾

- 搬驗收測試到 `engine/tests/features/0r-2-enter.test.ts`，改 dev/invariants.md 2763～2770 的路徑。
- 跑 `npx vitest run`、`npm run typecheck`、`python3 tools/docs/check.py`。

## 回報

做完（2026-12-09，cpp-feature）。

- 改的檔：`engine/src/features/world/{model,index,arrive}.ts`、新檔 `world/room.ts`；`quest/nodes.ts`（`hereMatches` 一行與 import）、`live/slot.ts`（`kindBlocks` 一行與 import）、`trade/index.ts`（「進店」只在 `location.facility` 是它時列）；`engine/data/schemas/block.json`、`facility_type.json`；`engine/tests/features/0r-2-enter.test.ts`（從 pending 搬來，多一組「只請客人」）；`engine/tests/features/M2-world.test.ts` 第 373、379、501～503 行（第 9 步的 1、2 類，共 5 行）；`dev/invariants.md` 2763～2770 的路徑（2766 加「只請客人」）與 0r 節頭一行。
- 測試：`0r-2-enter` 36 全過（原 31 + 只請客人 5）；world、grid、work、quest、live、trade 相關檔與所有 import 世界功能的測試檔共 85 檔 2805 條全過；`layers`、`invariants-doc`、`m5-layers` 過；`python3 tools/docs/check.py` 0 個問題。`tsc --noEmit` 沒有新增錯誤（剩 4 個舊的：`tests/long/formal-full-game.test.ts`、`tests/probe/commission-defeat.probe.test.ts`）。`tests/smoke/m6-layers.test.ts` 甲二有 1 條紅，是 `features/gear/creation.ts` 讀 `actor.ext.deck`，不是這張造成的。
- 只請客人：world 問條件 `works_here { block, facility（標記）, type（設施種類）}`（`WORKS_HERE` 常數、`worksHere()`），沒人註冊（`k.conditions.kinds()` 沒有它）當客人。**work 還沒註冊它**（work 不在這張的路徑裡）：驗收測試用替身註冊。
- 工單沒寫但做了：（1）`turn.end` 這一份帶 `report.rewind` 時不請（不變式 2766 寫了「這一份不是 rewind」，工單沒寫，照不變式加了）；（2）在店裡時核心轉過來問的街上那一格（`facilityUsesHere`）world 不再列「進去：<店名>」（用 `inFacilityRoom` 擋），不然顧店的人身上會多一個「進去」。

## 總指揮審定（2026-12-09）

- 收。隔離 worktree 驗過：`0r-2-enter`、`M2-world` 93 條全過；`m5-layers` 過；tsc 只剩舊錯（SC-contact 提早搬檔的 24 個、formal-full-game 3 個、commission-defeat 1 個）；`invariants-doc` 只剩 2737～2744 指向 pending 的舊紅，SC-contact 提交後消。
- 工單外做的兩項（rewind 不請、店裡不列「進去」）同意。
- `works_here` 的 work 註冊開成待修 0ag：受雇但今天沒班算客人；m6-layers 甲二的舊紅開成 0ah。
