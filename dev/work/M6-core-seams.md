# M6-core-seams

- 交給：cpp-architect 角色（**改的是核心**；可以改 `engine/src/core/state/`（`coreChanges.ts`、新檔 `place.ts`、`index.ts`）、`engine/src/core/battle/run.ts`（只有 `gainSink` 與 `sink.before` 那一段）、`engine/src/core/battle/registry.ts`（`sink.before` 的型別）、`engine/src/core/grid/model.ts`（`NET_MAP_KINDS`）、`engine/src/core/index.ts`（匯出）、`engine/tests/core/seams-m6.test.ts`（新）、dev/invariants.md（890～901））
- 目標：第二、三波要核心補的四處小機制：(1) 劇情計數器的保護與變更 `story_counter`；(2) 地點的比對 `placeMatch`；(3) `sink.before` 可以改量（`mult`、`cap`）；(4) 地圖種類 `evergleam`。
- 規格出處：DATA 14.8 節（存放、夾值、`applied`、誰能改）、14.4 節（`at.where` 的六種）；CYBERSPACE 8.1 節「壓力條的種類」與「沉溺條怎麼漲」的夾值、8.9 節；DATA 第 10 節（`pleasure_mult`、`hit_cap`）；dev/adr/0021 第四節「核心補的」、第十節、W56。
- 可以用的介面：核心的變更登錄表（`counter` 變更）、`state.location`、`state.maps`（`at`、實例的 `def`、`sheet`）、`k.content`（街區、要地、地圖模板）、`BattleRun.gainSink`、`sinkRise`、`BattleHookMap['sink.before']`、`NET_MAP_KINDS`、`isNetMapKind`。
- 不可以做的事：不寫任務線、計數器的內容種類與效果（那是 M6-quest）；不寫 `sink` 區的規則（M6-netrun-sink）；不改既有變更與掛點的行為（沒有人回答 `mult`／`cap` 時 `gainSink` 逐位元組照舊）；共同的規定見 dev/work/M6-plan.md。

## 要做的

1. **劇情計數器**（DATA 14.8）：
   - 核心的變更 `counter` 的驗證：鍵以 `story:` 開頭時**整筆不收**（錯誤訊息「劇情計數器只能用效果 counters 改。」）。
   - 新變更 `story_counter { id, delta, applied, min, max }`（`owner: 'core'`）：驗證 `id` 是小寫英文、數字、底線；`delta` 是非 0 整數；`applied` 是整數而且 |applied| ≤ |delta|、同號或 0；`min < max` 是整數。套用：`state.counters['story:' + id] = clamp(舊值 + applied, min, max)`（舊值沒有時用 0；這裡的再夾一次是保險，正常的 `applied` 已經算好）。`forLog` 原樣。
   - 讀的函式 `storyCounter(state, id): number`（沒有是 0）、匯出。
2. **地點的比對** `placeMatch(state, where): boolean`（新檔 `core/state/place.ts`，匯出；只讀狀態）。`where` 是 DATA 14.4 的寫法：
   - `{ where: 'block', block, facility? }`：`state.location.block === block`，有 `facility` 時 `state.location.facility === facility`。
   - `{ where: 'bridge', bridge }`、`{ where: 'site', site, floor? }`、`{ where: 'area', area }`、`{ where: 'net', net }`：**先查這幾種地方在狀態裡怎麼表示**（橋接區是不是 `kind: 'bridge'` 的街區、要地與任務區域是不是 `state.maps.at` 指的地圖實例的 `def`、樓層是不是 `sheet`、網內的固定區與子網是 `location.subnet.id` 還是地圖實例），照查到的寫；查不到的那一種回 false，並寫進回報與 0021 的實作補記。
   - `{ where: 'npc', ... }`：核心不認（回 false；quest 用條件 `npc_here` 自己處理），文件寫清楚。
   - 另匯出 `placeProblems(content, where): string[]`（格式與 id 查不查得到，給 quest 的載入檢查用）。
3. **`sink.before` 可以改量**（W56）：`BattleHookMap['sink.before']` 的 `out` 多 `mult?: number`、`cap?: number`；`gainSink`：發完掛點之後 `v = Math.ceil(v * (out.mult ?? 1))`、再 `v = Math.min(v, out.cap ?? Infinity)`；多個處理函式各自設的時候 `mult` 相乘、`cap` 取最小（處理函式只能「乘上去」與「取最小」：提供 `out.mul(m)`、`out.capAt(c)` 兩個小函式，或在文件寫明照這個規則改）。`block` 照舊最優先。
4. **地圖種類**：`NET_MAP_KINDS` 加 `'evergleam'`（`isNetMapKind` 跟著認）。`reef` 沒有地圖，不加。
5. 不變式（890～901）：`counter` 變更碰 `story:` 整筆不收；`story_counter` 的值永遠在 `min`～`max`；`placeMatch` 是純函式；沒有人設 `mult`／`cap` 時沉溺的增量照舊。

## 驗收條件（`engine/tests/core/seams-m6.test.ts`）

- `{ op: 'counter', key: 'story:wall', delta: 1 }` 整筆不收；`{ op: 'counter', key: 'sleeps:3', delta: 1 }` 照舊收。
- `story_counter`：`applied` 比 `delta` 大、異號、`min >= max` 都不收；套用之後夾在範圍；回退之後回到原值。
- `placeMatch` 每一種各一條成立、一條不成立；呼叫前後狀態逐位元組相同；`placeProblems` 抓到查不到的 id。
- `sink.before` 兩個處理函式各設 `mult: 1.5`、`cap: 6`：快感的 +1 變 2；一次 +5 的乘完是 8、夾成 6；`block` 時 0；沒有人設時和之前一樣（拿既有的沉溺測試當對照，原樣全過）。
- `isNetMapKind('evergleam')` 是 true；既有的地圖測試原樣全過。
- `npm test`（核心的那幾個檔）、`npx tsc --noEmit`、分層檢查全過。

## 依賴

無（第五步；M6-core-hull 已經做完）。

## 完成時回報

改了哪些檔、測試結果、`placeMatch` 每一種地方查到的表示法（M6-quest-run 要照這個寫）、ADR 0021 做不到的地方（寫進 0021 文末「實作補記：M6-core-seams」）。

## 總指揮補充（M6-core-hull 完成後）
- 存檔格式檢查 `battleProblems`（core/state/coreChanges.ts）補 `hull`（耐久、`saved` 的形狀），用 core 匯出的 `hullInitProblems`／`hullPatchProblems`。
- （M6-mech 回報）核心 `BattleMode` 加 `narrow` 欄位（mech 目前讀 `origin.ext.narrow`）。

## 做完了（2026-12-03，cpp-architect 角色）

- 四項照做；總指揮補充的兩項也做了。細節、查到的表示法與做不到的寫在 dev/adr/0021「實作補記：M6-core-seams」。
- 改的檔：`engine/src/core/state/coreChanges.ts`（`counter` 擋 `story:`、`story_counter`、`storyCounter` 等；三個機體的格式檢查從 `run.ts` 搬來、`hullStateProblems`、`battleProblems` 查 `hull`）、`engine/src/core/state/place.ts`（新）、`engine/src/core/state/index.ts`、`engine/src/core/battle/run.ts`（`gainSink`；機體格式檢查改從 L3 import）、`engine/src/core/battle/registry.ts`（`SinkBeforeOut`）、`engine/src/core/battle/rules.ts`（`BattleMode.narrow`；補充）、`engine/src/core/grid/model.ts`（`evergleam`）、`engine/tests/core/seams-m6.test.ts`（新）、`engine/tests/core/grid-m3.test.ts`（`NET_MAP_KINDS` 的斷言改成五種）、dev/invariants.md 第 890～901 條。
- 做不到：`at.where` 的 `site`、`area` 一律 false（引擎沒有要地與任務區域），`net` 只認網內的固定街區（沒有固定子網）。要總指揮定：先做要地／任務區域／固定子網，或匯入前把那些任務點改寫（0021 補記「做不到的」1～3）。
