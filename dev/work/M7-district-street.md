# M7-district-street

- 交給：cpp-feature
- 目標：區域狀態接到街上的六個地方：敵對值的倍率、閘門的掃描強度與鎮溺隊清查、事件的權重、豔名漲的速度、直播的觀眾、發文的觸及。
- 規格出處：DOWNTIME 6.2 節（臨檢、戒嚴、火拼、抗議、斷電、祭典、降流、鎮溺隊清查、掃蕩那幾列）、6.3 節；EQUIPMENT 6.3 節（掃描強度 0～3）；EVENTS 3.7 節；dev/adr/0025（第五節）；不變式 1506～1508。
- 相依：核心那一半已經做完。不靠 M7-district-data。可以和 M7-district-economy、M7-event-effects、M7-district-aftermath 平行（改的檔不重疊）。**和 M7-district-move 不要同時做**：兩張都改 `engine/src/features/transit/trip.ts`（這張改 `board`，move 改 `taxiQuote`、`taxiBlock`、`advance`）；先做這張。
- 可以改的路徑：
  - `engine/src/features/security/index.ts`（敵對值量表的 `adjust`）、`engine/src/features/security/model.ts`（`ScanSetup.sink_stop`、`readScanSetup`）、`engine/src/features/security/person.ts`（`planPerson` 的沉溺）
  - `engine/src/features/transit/trip.ts`（`board` 的掃描）
  - `engine/src/features/director/model.ts`（`eventWeight`）
  - `engine/src/features/lewd/index.ts`（豔名量表的 `adjust`）
  - `engine/src/features/live/open.ts`、`engine/src/features/live/model.ts`、`engine/src/features/live/ops.ts`、`engine/src/features/live/settle.ts`、`engine/src/features/live/view.ts`、`engine/src/features/live/conditions.ts`（直播的觀眾）
  - `engine/src/features/social/model.ts`（`numbersOf`）
  - 做完把 `engine/tests/pending/M7-district-street.test.ts` 搬到 `engine/tests/features/M7-district-street.test.ts`
- 可以用的介面（都從 `'../../core'` import；`engine/src/core/rules/district.ts`）：
  - `districtMods(k, state, place?)`：合起來的 `hostility_mult`、`fame_mult`、`live_audience`、`reach_mult`、`scan`（合計，讀的人自己夾）、`sink_check`（最小的那個或 null）。`place = { district?, block? }`；沒給是主角所在的區與街區；只給 district 時只算整區的狀態（限定街區的不算）。
  - `districtEventMult(k, state, { id, scope?, category?, tags? }, place?)`：事件的權重倍率（沒有是 1）。

## 要做的

1. **敵對值**（`security/index.ts` 的 hostility 量表 `adjust`）：`delta > 0` 時，在區的 `hostility_mult` 之後再乘 `districtMods(k, state).hostility_mult`（主角所在的地方）；`delta <= 0` 照舊原樣回。沒有 `state.location.district` 時也要乘區域狀態（`districtMods` 自己處理沒有區的情況，回 1）——但原本「沒有區就原樣回」的那一行要改成只跳過區的倍率。
2. **閘門的掃描**（`transit/trip.ts` 的 `board`）：
   - `const mods = districtMods(k, state, { district: <那一站的街區的 district>, block: plan.stop.block })`（街區的 district 用 `k.content.get('block', plan.stop.block)?.district`；查不到就只用 `{}`）。
   - `strength = Math.min(3, Math.max(0, (plan.line.scan ?? 0) + mods.scan))`；`mods.sink_check !== null` 時 `strength = Math.max(1, strength)`。
   - `strength > 0` 而且有人登記掃橋時照原本的寫法 launch，`setup.strength` 用新的值；`mods.sink_check !== null` 時 setup 多帶 `sink_stop: mods.sink_check`。
   - 更新 `board` 的註解（強度的來源、清查）。`transit/view.ts` 的 `scan` 欄位不動（那是線本身的）。
3. **掃描的 setup 收 sink_stop**（`security/model.ts`）：`ScanSetup` 加 `sink_stop?: number`（註解：「這個點的沉溺門檻（鎮溺隊清查；DOWNTIME 6.2 節）：讀到的沉溺到它就攔；比規則表的 sink_stop 低時用它」）；`readScanSetup` 收 0～100 的整數，不合格回 `'sink_stop 要是 0～100 的整數。'`，合格的帶進回傳的物件。
4. **清查的沉溺**（`security/person.ts` 的 `planPerson`）：`setup.sink_stop` 有值時，`reads` 一定包含 `'sink'`（照 `readsOf` 算完再補上）；比較時用 `Math.min(rules.sink_stop, setup.sink_stop)` 當攔下的門檻（`sink_notice` 照舊）。
5. **事件的權重**（`director/model.ts` 的 `eventWeight`）：最後再乘 `districtEventMult(k, state, { id: e.id, scope: e.scope, ...(e.category ? { category: e.category } : {}), ...(e.tags ? { tags: e.tags } : {}) })`（地方是主角所在的區與街區：事件發生在主角身邊）。更新註解。
6. **豔名**（`lewd/index.ts` 的 fame 量表）：加 `adjust(state, key, delta) { return delta > 0 ? delta * districtMods(k, state, { district: key }).fame_mult : delta }`（量表的鍵就是區）。
7. **直播的觀眾**（live）：
   - `LivePreview` 加 `district_mult: number`：`districtMods(k, state).live_audience`，`Number(x.toFixed(6))`；沒有狀態是 1。
   - `LiveSession` 加 `district_mult?: number`：開播（`goLive` 寫 session 的地方）時，預覽的值不是 1 才寫進去；`ops.ts` 的 session 格式檢查收它（大於 0 的數字）。
   - 算觀看數的四個地方（`conditions.ts`、`settle.ts`、`view.ts` 兩處、`model.ts` 的 `viewersOf`）傳給 `viewersFrom` 的倍率改成 `(s.house?.viewers_mult ?? 1) * (s.district_mult ?? 1)`；寫一個小函式 `viewsMultOf(s)` 放在 `model.ts`，五個地方都用它。
   - 開播那一刻定下來，之後換區、狀態結束都不改這一場（和館的倍率一樣）。
8. **發文的觸及**（`social/model.ts` 的 `numbersOf`）：`reach` 的乘式最後再乘 `districtMods(k, state).reach_mult`（再四捨五入；愛心、留言、新追蹤照原本的寫法跟著 reach 算）。更新函式的註解。

## 不可以做的事

- 不改 `engine/src/core/**`（核心的查詢不夠用時停下來回報給 cpp-architect）。
- 功能之間不互相 import。
- 不改既有測試的判準。沒有區域狀態時，每一個既有的數字都要和以前一樣。
- 不做街上的臨檢事件、搜身（遊戲沒有獨立的搜身，掃蕩的「搜身的機率 +」由 ADR 0025 改成掃描 +1）。

## 驗收測試

- `engine/tests/pending/M7-district-street.test.ts`；必須全部通過。跑法：`cd engine && npx vitest run --config vitest.pending.config.ts M7-district-street`。
- 另跑：`npx tsc --noEmit`；`npx vitest run tests/features/M2-security.test.ts tests/features/M4-security-m4.test.ts tests/features/M2-transit.test.ts tests/features/M2-director.test.ts tests/features/M2-lewd.test.ts tests/features/M5-live.test.ts tests/features/M5-social.test.ts`；分層檢查 `npx vitest run tests/core/layers.test.ts`。

## 完成時回報

改了哪些檔、測試結果、規格與這張工單對不上的地方。
