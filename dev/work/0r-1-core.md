# 0r-1-core：設施的小地圖（核心：地圖種類、服務點、內建小房間、轉用途、尋路避開 F、每間的曲子）

- 交給：**核心（L5）與外殼的音訊是 cpp-architect 的範圍**。派工規則說架構師這次只做設計，**誰來做這張請總指揮定**（SPEC-0r 第五節問題 1）。照這張單做不需要設計判斷，Sonnet 等級照做得完。
- 狀態：待派（2026-12-09 開）。
- 前置與順序：
  - 不依賴別張。**0r-2～0r-6 都要等這張**。
  - **和 0r-4 第 1 步綁在一起**：這張在 `CELL_TRAITS` 加 `post`（走不過去），`ui/tests/fix/FIX-ui-3.test.ts` 逐種檢查「每一種 walk:false 的格子介面都畫得出擋住的樣子」，介面還沒有 `BLOCKED_CELL.post` 時那條會紅。**0r-4 第 1 步（兩行）先提交或同一批提交**，這張才提交。
  - 同時進行的：別張單正在改 `engine/src/features/scene/`、`engine/data/prompts/`；這張不碰。
- 目標：
  - 新的地圖種類 `facility`（店裡）與格子 `post`（服務點 N），版面檢查。
  - 內建的通用小房間 `FACILITY_DEFAULT_MAP`。
  - 找一間設施的小地圖 `facilityRoomDef`；人在不在店裡 `inFacilityRoom`；把「街上那一格」的用途轉出來 `facilityStreetCtx`、`facilityUsesHere`（給 npcs 掛到顧店的人身上）。
  - 尋路先繞開「有小地圖、不是終點」的 F。
  - 音訊第五族 `bgm_p_<曲子 id>`，`MusicContext.facility_bgm`，選曲順序。
- 規格出處（都已經改好）：docs/world/SITES.md 17.2 節（資料、內建小房間、誰用哪一張）、17.3 節（路過不會被拉進去）、17.7 節；docs/systems/DATA.md 9.4 節（`facility`、`post`）；docs/art/AUDIO.md 2.3 節（五族）、第 3 節第 4 點（地點的順序）。
- 決定：dev/adr/0081 第一節；不變式 2758～2762（dev/invariants.md「0r 設施的小地圖」）。總覽 dev/work/SPEC-0r.md。
- 可以改的路徑：
  - `engine/src/core/types/grid.ts`（`MarkerDef` 加 `post?`）
  - `engine/src/core/grid/model.ts`、`engine/src/core/grid/walk.ts`、`engine/src/core/grid/index.ts`
  - 新檔 `engine/src/core/grid/facility.ts`
  - `engine/src/core/content/audio.ts`、`engine/src/shell/audio/index.ts`
  - `engine/src/testkit/layers.ts`（只有 `GRID_GUARD_FUNCTIONS` 那一行）
  - `engine/data/schemas/special_map.json`（說明文字與 cells 的 `post`）
  - `engine/tests/shell/M7-audio-core.test.ts` 第 68 行（`ctxOf` 多一個 `facility_bgm: null`）
  - 搬 `engine/tests/pending/0r-1-core.test.ts` 到 `engine/tests/core/0r-1-core.test.ts`；dev/invariants.md 2758～2762 的測試路徑；本檔的回報段落。
- 可以用的介面：核心自己的（`Sheet`、`sheetProblems`、`openMap`、`gridHere`、`isBlockMapHere`、`k.grid.listUses`、`k.content.get`）。**核心不 import 任何功能**：街區與設施種類照內容種類的名字 `'block'`、`'facility_type'` 用 `k.content.get` 讀（和 `isBlockMapHere` 同一個做法）。
- 不可以做的事：
  - 改 `engine/src/features/`（world、npcs 的事在 0r-2、0r-3）；改 `ui/`；改資料包、`tools/import`。
  - 改存檔格式、加讀檔修復、加新的變更種類。
  - 讓沒寫 `map` 的設施行為改變（測試包、世界包、正式包現在都沒寫：除了尋路，什麼都不能變；尋路也只在有小地圖的 F 才繞）。
  - commit、stash。
- 驗收測試（寫好、現在會失敗，做完要全過）：`engine/tests/pending/0r-1-core.test.ts`，不變式 2758～2762。
  - 跑法（在 `engine/`）：`npx vitest run --config vitest.pending.config.ts 0r-1-core`
  - 回歸：`npx vitest run`、`npm run typecheck`；介面 `cd ui && npx vitest run tests/fix/FIX-ui-3.test.ts`（0r-4 第 1 步沒進來會紅，見上面「前置」）。
- 完成時回報：改了哪些檔、測試結果、既有測試改了哪幾行、遇到的規格問題；寫在本檔最後的「回報」。

## 要做的（照順序）

### 1. 型別與格子（`types/grid.ts`、`grid/model.ts`）

- `MarkerDef` 加一個選填欄位：

  ```ts
  /** 服務點（設施的小地圖；SITES 17.2）：這一點站的是誰。現在只有 'host'（顧店的人）。只寫在 N 上；別的種類寫了只存、不讀 */
  post?: string
  ```

- `DEFAULT_LEGEND` 加 `N: 'post'`；`CELL_TRAITS` 加 `post: { walk: false, see: true, mark: 'N' }`（照 `half_cover` 那一列的寫法）。
- 照 `STREET_MAP_KINDS`／`isStreetMapKind` 的寫法加：

  ```ts
  /** 設施的小地圖（店裡；SITES 第 17 節；0r）。用它的功能（world、npcs）自己問 isFacilityMapKind。 */
  export const FACILITY_MAP_KINDS: readonly string[] = ['facility']
  export const isFacilityMapKind = (kind: unknown): boolean => typeof kind === 'string' && FACILITY_MAP_KINDS.includes(kind)
  ```

- `sheetShapeProblems`：cells 的每一筆寫了 `post` 時要是非空字串，不然報 `${at}：標記 ${id} 的 post 要是非空字串（現在只有 host）`（**每一種地圖都查**；驗收測試用街區圖試）。
- `specialMapProblems`：
  - `facility` 也不要求遭遇點（`minSpots: 0`，加進那一串 `||`）。
  - 每一張圖：寬 5～13、高 4～9，超出報 `sheets/<id>：設施的小地圖每張圖寬 5～13、高 4～9（現在是 <寬>×<高>）`。
  - 每一張圖：不能畫 `F`、`X`。照 `SITE_FORBIDDEN` 的做法另寫一張 `FACILITY_FORBIDDEN`，兩句是
    - `設施的小地圖不能畫設施（F）：人在店裡時 state.location.facility 是街上那一間，同名的標記會讓別的功能以為人站在另一間上。`
    - `設施的小地圖不能畫撤離點（X）：店裡從門口 E 出去。`
  - **第一張圖**：至少一個 `E`，沒有報 `sheets/<id>：設施的小地圖的第一張圖至少要有一個門口（E）`；至少一個 `mark: 'N'` 而且 `post === 'host'` 的標記，沒有報 `sheets/<id>：設施的小地圖的第一張圖至少要有一個寫了 "post": "host" 的服務點（N）`。
  - 只有 `sheetProblems` 沒報問題的圖才往下查（同要地的寫法 `if (site && !own.length)`）。
- 匯出：`grid/index.ts` 已經 `export * from './model'`，不用改。

### 2. 新檔 `grid/facility.ts`（`grid/index.ts` 加 `export * from './facility'`）

```ts
// 設施的小地圖（0r；SITES 第 17 節；dev/adr/0081 第一節）：內建的通用小房間、找版面、人在不在店裡、街上那一格的用途。
// 核心不 import world：街區與設施種類照內容種類的名字讀（同 isBlockMapHere）。
```

- `FACILITY_DEFAULT_MAP: SpecialMapEntry`（`Object.freeze` 不必）：

  ```ts
  {
    id: 'facility_default', name: '店裡', kind: 'facility', indoor: true, size: [7, 5],
    sheets: [{
      id: 'main', name: '店裡', size: [7, 5],
      layout: ['#######', '#.o.o.#', '#.....#', '#N....#', '###E###'],
      cells: [{ id: 'N1', at: [1, 3], mark: 'N', name: '櫃台', post: 'host' }, { id: 'E1', at: [3, 4], mark: 'E', name: '門口' }],
    }],
  }
  ```

- `facilityRoomDef(k: Pick<Kernel, 'content'>, block: string | undefined, marker: string): { map: SpecialMapEntry; builtin: boolean } | null`
  1. `block` 不是字串、查不到 `k.content.get('block', block)`、那一筆的 `facilities[marker]` 不是物件：`null`。
  2. `pick = f.map !== undefined ? f.map : k.content.get('facility_type', f.type)?.map`（那一間寫了就不看種類的，**包括 `false`**）。
  3. `pick === true`：`{ map: FACILITY_DEFAULT_MAP, builtin: true }`；字串：`k.content.get<SpecialMapEntry>('special_map', pick)`，查得到而且 `isFacilityMapKind(entry.kind)` 回 `{ map: entry, builtin: false }`，否則 `null`；其他（`false`、沒寫、壞的）`null`。
- `inFacilityRoom(k: GridKernel, state: GameState): boolean`：`state.location.block`、`state.location.facility` 都是非空字串，而且 `gridHere(k, state)?.map.kind` 是 facility。
- `facilityStreetCtx(k: GridKernel, state: GameState): GridCtx | null`：
  1. 不 `inFacilityRoom` 回 `null`。
  2. 在 `state.maps.instances` 裡找**街上那一份**：`isBlockMapHere(k, state, inst)` 成立的第一份（照實例 id 的數字排）；找不到 `null`。
  3. 定義用 `instanceDef(k, inst)`（walk.ts 第 32 行，已經匯出），在它的每一張圖找 `id === state.location.facility` 而且 `mark === 'F'` 的標記；找不到 `null`。
  4. 回 `{ k, state, map, sheet: new Sheet(那一張的定義, inst.sheets[那一張]?.cells ?? {}), at: { map: inst.id, sheet: 那一張的 id, x, y }, step: 0, last: true }`。
- `facilityUsesHere(k: GridKernel, state: GameState): GridUse[]`：`facilityStreetCtx` 是 `null` 回 `[]`；否則 `k.grid.listUses(ctx, 那個 F 標記)`。
  - **防重入**：模組層一個計數器 `let depth = 0`；進來時 `depth > 0` 直接回 `[]`；`try { depth += 1; ... } finally { depth -= 1 }`。理由：功能的 `usesOf` 會問 `npc_near`、`gridPeople`，npcs 回答 `peopleOn` 時又會呼叫 `facilityUsesHere`（顧店的人身上的用途），不擋會無限遞迴（驗收測試的 USES 在裡面再問一次，要拿到 `[]`）。
- 三個查詢都是純函式，不改狀態。

### 3. 尋路避開 F（`walk.ts` 的 `gridWalk`）

在 `if (Array.isArray(to))` 那一段（約第 172 行）：

```ts
// 路過不被拉進店（0r；SITES 17.3）：有小地圖、不是終點的 F 先當成走不過去找一次；沒有路才照原本的
const avoid = roomDoors(k, state, start, to)
const found = (avoid.size ? sheet.findPath(from, dest, (x, y, f) => !avoid.has(pointKey(x, y)) && pass(x, y, f)) : null) ?? sheet.findPath(from, dest, pass)
```

- `roomDoors(k, state, start, to)`：`start.instance` 不是 `isBlockMapHere` 的街區圖回空的 `Set`；否則這一張圖上每個 `mark === 'F'` 的標記，`facilityRoomDef(k, state.location.block, marker.id) !== null`、而且座標不是 `to` 的，放進 Set（`pointKey(x, y)`）。
- 一個方向的一步不變。走路的其他部分（掛點、連接格、標記）不變：**進店是 world 的 onEnter 做的（0r-2）**，核心只負責繞路。

### 4. 守門名單（`testkit/layers.ts` 第 388 行）

`GRID_GUARD_FUNCTIONS` 後面加 `'isFacilityMapKind', 'inFacilityRoom'`。

### 5. 音訊第五族（`core/content/audio.ts`）

- `AUDIO_SLOT_FAMILIES` 在 `bgm_f_` 那一列**前面**加：

  ```ts
  { prefix: 'bgm_p_', kind: 'facility_bgm', channel: 'bgm', group: 'place', label: '在{name}（這一間自己的曲子）' },
  ```

- `AudioSlotFamily.kind` 的型別要是收得下 `'facility_bgm'`（它不是內容種類；註解寫「街區那一間的 bgm 欄位，shell 的 audioManifest 另外列舉」）。

### 6. 外殼的選曲（`shell/audio/index.ts`）

- `MusicContext` 在 `facility_type` 後面加（必填）：

  ```ts
  /** 這一間設施自己的曲子（block.facilities[標記].bgm；SITES 17.7；不是 id 格式、沒寫、不在設施上是 null） */
  facility_bgm: string | null
  ```

- `musicContextOf`：`location.block` 與 `location.facility` 都有時，讀 `k.content.get('block', block)?.facilities?.[facility]?.bgm`，符合 `isId`（`core/util/sanitize.ts` 第 40 行）就給，否則 `null`。
- `musicFor` 的地點那一段（第 243～244 行的 `bgm_home`、`bgm_f_` 之間插一行）：順序是 `bgm_home`（在家）→ `bgm_p_<facility_bgm>`（有才加）→ `bgm_f_<facility_type>` → 區。驗收測試有三個例子。
- `audioManifest`：族的 `kind` 是 `facility_bgm` 時不叫 `content.list`，改成：所有 `block`（照 id 排）的 `facilities`（照標記的自然順序：`F2` 在 `F10` 前面）裡寫了合格 `bgm` 的，每個曲子 id 一個槽，`label` 用**第一間**寫了它的店名代進 `{name}`；照曲子 id 排。沒人寫就沒有。
- 既有測試 `tests/shell/M7-audio-core.test.ts` 第 68 行的 `ctxOf` 加 `facility_bgm: null`（只改這一處；其餘照原樣過）。

### 7. 資料的格式說明（`engine/data/schemas/special_map.json`）

- 檔頭 `description` 與 `kind` 的 help 在列舉的種類裡加 `facility`（店裡）。
- `sheets[].cells[]` 的 properties 加 `post`：`{ "type": "string", "pattern": "\\S", "x-cpp": { "label": "服務點", "help": "設施的小地圖：這一點站的是誰。現在只有 host（顧店的人）；只寫在 N 上。" } }`。
- 版面的 help（`#牆 .地板 …`）加 `N服務點`。

### 8. 收尾

- 搬驗收測試到 `engine/tests/core/0r-1-core.test.ts`，改 dev/invariants.md 2758～2762 的路徑。
- 跑 `npx vitest run`、`npm run typecheck`、`python3 tools/docs/check.py`（在 repo 根目錄）。

## 回報

2026-12-09，cpp-architect（總指揮指定）。做完；驗收測試 22 條全過，已搬到 `engine/tests/core/0r-1-core.test.ts`。

- 改的檔：`engine/src/core/types/grid.ts`、`core/grid/model.ts`、`core/grid/walk.ts`、`core/grid/index.ts`、新檔 `core/grid/facility.ts`、`core/content/audio.ts`、`shell/audio/index.ts`、`testkit/layers.ts`（`GRID_GUARD_FUNCTIONS` 與它的說明註解）、`engine/data/schemas/special_map.json`、`dev/invariants.md`（2758～2762 的「哪裡驗」，2758 的「整份」改「第一張圖」）、dev/adr/0081 文末「實作補記：0r-1」。
- 既有測試改的地方：`tests/shell/M7-audio-core.test.ts` 第 68 行（`facility_bgm: null`，照工單）；工單沒列、跟著改的三處：`tests/core/grid.test.ts` 第 42 行（預設圖例多 `N`）、`tests/whitebox/grid.whitebox.test.ts` 第 104～107 行（「標記格走得上去」除外 `post`，另驗 `post` 的性質）、`tests/core/M6-people-core.test.ts` 第 527、531 行（守門訊息列十個函式）。欄位表的範例 2 的 C1 多寫 `"post": "host"`（一致性檢查要範例寫到每一個欄位）。
- 和工單不同：第一張圖的門口與 `post: host` 兩句不等版面檢查過關就查（沒有門口時 `sheetProblems` 先報「走不進來」，照工單那一句出不來，驗收測試要它）；`bgm_p_` 有素材、沒人寫那首曲子時照其他族標 `orphan`；`roomDoors` 寫在 walk.ts 不匯出（walk↔facility↔people 模組循環，只在函式裡用）；`facilityRoomDef` 的參數型別寫 `Pick<GridKernel, 'content'>`；多匯出常數 `FACILITY_BGM_TARGET`。細節見 ADR 0081「實作補記：0r-1」。
- 測試：相關 16 個檔（grid、grid-m2、grid-m3、mapgen、seams-m5、sites-core-m6、M6-people-core、layers、grid 白箱、M2-world、M7-world-gaps、M7-audio-core、M7-audio-data、schemas、invariants-doc、0r-1-core）630 條全過；另跑 M7-engine-E、M6-people-ride-home 也過。`npx tsc --noEmit` 和開工前一樣是 4 個既有錯誤（`tests/long/formal-full-game.test.ts` 3 個、`tests/probe/commission-defeat.probe.test.ts` 1 個），沒有新增。`python3 tools/docs/check.py` 0 個問題。沒跑整套。
- 介面：`ui/tests/fix/FIX-ui-3.test.ts` 還紅 1 條：`post` 在「委託」那一種畫法（`ui/src/lib/commissionView.ts` 的 `mapCell`）落到 `default` 變成 `fac`（看起來走得過去）；0r-4 第 1 步只改了 `worldView.ts` 的 `BLOCKED_CELL` 與 `GridMap.vue`，`mapCell` 那一串 `case 'water': … case 'furniture':` 要再加 `case 'post':`（介面的檔，這張不碰）。

## 總指揮審定（2026-12-09）

收下。和工單不同的四點都同意，第 1 點（沒有門口的店報兩句）保留。FIX-ui-3 那條紅燈由總指揮補上 `ui/src/lib/commissionView.ts` 的 `case 'post':`，ui 的 FIX-ui-3 加 world 共 84 條全過。SC-contact 同時改了 dev/invariants.md，等它交回後一起提交。
