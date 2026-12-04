# M7-district-move

- 交給：cpp-feature
- 目標：區域狀態接到移動：封橋（走上出口被擋、付錢過、硬闖）、移動時間的倍率（走路、計程車、地鐵、開車）、不能開車與叫車、停電時接入艙不能用。
- 規格出處：DOWNTIME 6.2 節（封鎖、戒嚴、沙暴、抗議、斷電那幾列）；DISTRICTS 1.2 節（橋接區）；dev/adr/0025（第五節）；不變式 1509～1511。
- 相依：核心那一半已經做完。不靠 M7-district-data。可以和 M7-district-economy、M7-event-effects、M7-district-aftermath 平行（改的檔不重疊）。**等 M7-district-street 做完再開工**：兩張都改 `engine/src/features/transit/trip.ts`（street 改 `board`，這張改 `taxiQuote`、`taxiBlock`、`advance`）。
- 可以改的路徑：
  - `engine/src/features/world/`（新建 `bridges.ts` 放封橋的查詢與兩個動作；`index.ts` 的走路、`hereUses`、`worldView`、匯出）
  - `engine/src/features/transit/trip.ts`（`taxiQuote`、`taxiBlock`、`advance`）
  - `engine/src/features/vehicles/drive.ts`（`driveQuote`、`driveBlock`）
  - `engine/src/features/dive/options.ts`（`diveOptions`）
  - 做完把 `engine/tests/pending/M7-district-move.test.ts` 搬到 `engine/tests/features/M7-district-move.test.ts`
- 可以用的介面（都從 `'../../core'` import；`engine/src/core/rules/district.ts`）：
  - `districtBridgeMods(k, state, district)` → `Array<{ state: ActiveDistrictState; bridges: { close: number | 'all'; open?: string[]; dc?: number; fee?: [number, number] } }>`（那一區進行中、有 `bridges` 的每一個狀態；包含限定街區的）。
  - `districtMods(k, state, place?)` → `travel_mult`、`no_drive`、`power_out`（合起來的）。
  - `districtStatesAt(k, state, place?)` → 這個地方適用的狀態（要知道是哪一個狀態造成的，用它找 `s.def.no_drive`／`s.def.power_out`）。
  - `hash32`（core 的 util）、`rollCheck(k.stats, state, { actor, attr, skill, dc, purpose, tags })`（`engine/src/core/rules/check.ts`）。

## 要做的

### 一、封橋（`world/bridges.ts`，`world/index.ts` 匯出）

1. `bridgesOf(k, district): string[]`：kind 是 `bridge` 的街區裡，`district` 是它的、或這一區（kind 不是 bridge）的街區有出口通往它的；照 id 排序（`compareText`）、不重複。
2. `bridgeClosed(k, state, bridge: string): ActiveDistrictState | null`：
   - 候選的區：橋自己的 district，加上有出口通往它的街區的 district；照 id 排序、不重複。
   - 每一區照 `districtBridgeMods(k, state, 區)` 的順序看每一個 `{ state: s, bridges: b }`，封住的橋是：
     - `s.blocks` 有寫：`s.blocks` 和 `bridgesOf(k, 區)` 都有的那幾座（限定街區的封鎖＝封那幾座橋）；
     - 否則 `b.close === 'all'`：`bridgesOf(k, 區)` 扣掉 `b.open`；
     - 否則：`bridgesOf(k, 區)` 照 `hash32('district_bridge', s.key, 橋) >>> 0` 由小到大排（一樣的照 id），取前 `b.close` 座。
   - 第一個封住這座橋的狀態就回傳；都沒有回 `null`。
3. `bridgeToll(s: ActiveDistrictState): { dc: number; fee: number }`：`dc = b.dc ?? 16`；`const [lo, hi] = b.fee ?? [50, 200]`；`fee = lo + (hash32('district_bridge_fee', s.key) >>> 0) % (hi - lo + 1)`。16 與 [50, 200] 寫成匯出的常數 `DEFAULT_BRIDGE_DC`、`DEFAULT_BRIDGE_FEE`（DOWNTIME 6.2 節封鎖那一列）。
4. **走上出口**（`index.ts` 的 `onEnter`）：出口通往的街區 kind 是 bridge、而且 `bridgeClosed` 不是 null 時，不帶 `followUps`，回 `{ changes, triggers, stop: true, line: `${s.name}：${橋名}封住了，過不去。` }`（人停在出口那一格）。
5. **畫面**（`worldView`）：`exits` 每一列加 `closed: { reason: string; state: string; dc: number; fee: number } | null`；reason 是 `${s.name}：${橋名}封住了。`，state 是狀態的 id。
6. **站在出口上能做的事**（`hereUses`）：出口封住時，`world.go` 那一項的 `block` 是 closed.reason；另外列兩項：`{ id: 'world.pay', name: `付錢過（${formatAmount(fee)}）`, block: null }`、`{ id: 'world.force', name: '硬闖', block: null }`。
7. **付錢過** `payBridge(k, state, marker: string, pay: 'cred' | 'cash'): ReportDraft[]`：
   - 擋下（丟 `ActionBlocked`，一條一句）：現在的街區沒有這個出口 → `這裡沒有 ${marker} 這個出口。`；出口沒封 → `這個出口沒有封住。`；錢不夠 → `${帳戶或現金晶片}不夠：要 ${formatAmount(fee)}，你有 ${formatAmount(有的)}。`。
   - 回兩份：第一份 action `world.pay`（kind `action`），changes `[{ op: pay, delta: -fee }]`，摘要 `你付了 ${formatAmount(fee)}，${s.name}的關卡放你過去。`；第二份是 `arrive(k, state, 出口的 to, 出口的 arrive)`。
8. **硬闖** `forceBridge(k, state, marker: string, skill: 'intimidate' | 'negotiate'): ReportDraft[]`：
   - 擋下：沒有這個出口、出口沒封（同上）；skill 不是這兩個 → `硬闖只能用威嚇或交涉。`。
   - `rollCheck(k.stats, state, { actor: state.pc, attr: <技能的 attr，k.content.get('skill', skill)?.attr，沒有用 'charm'>, skill, dc, purpose: `district_bridge/${s.key}/${橋}`, tags: ['bridge', 'force'] })`。
   - 第一份 action `world.force`，changes `[{ op: 'time', minutes: 10 }, { op: 'rng', advance: 1 }]`，timeline 第一拍的 `data` 是 `{ bridge, state: s.id, dc, skill, natural, total, degree }`，outcome.result 是 `passed`（degree 是 success 或 critical）或 `failed`；摘要寫結果（過了：`你${技能名}過了${s.name}的關卡。`；沒過：`${s.name}的關卡不讓你過。`）。過了才接第二份 `arrive(...)`。
   - 在 `index.ts` 的註解與 world 的對外清單加上這兩個動作與報告 `world.pay`、`world.force`。

### 二、移動時間

9. **走路**（`onEnter`）：`{ op: 'time', minutes: walkStepMinutes(k, state, block) }`；`walkStepMinutes = Math.ceil(stepMinutes(k, block) × districtMods(k, state, { district: block.district, block: block.id }).travel_mult)`，匯出。
10. **計程車**（`taxiQuote`）：`minutes = Math.ceil(rules.taxi_minutes × districtMods(k, state).travel_mult)`（出發的地方）。
11. **地鐵坐一站**（`advance`）：`line.minutes_per_stop` 換成 `Math.ceil(line.minutes_per_stop × districtMods(k, state, { district: <現在這一站的街區的 district>, block: <那塊街區> }).travel_mult)`，`time` 變更與觸發點的 `arrives` 都用它。
12. **開車**（`driveQuote`）：原本的分鐘數再乘 `districtMods(k, state).travel_mult`（出發的地方），`Math.max(1, Math.ceil(…))`。

### 三、不能開車、停電

13. **不能開車與叫車**：`taxiBlock` 在「存檔規則關掉了快速移動」那一條之後、其餘之前；`driveBlock` 同樣在快速移動那一條之後、「你沒有車」之前：出發的地方（`districtStatesAt(k, state)`）或目的地（`districtStatesAt(k, state, { district: 目的地的區, block: 目的地的街區 })`）有 `def.no_drive` 的狀態時，回 `${s.name}：${s.text}`（先看出發地）。
14. **停電**（`diveOptions`）：有接入點（`here`，潛艙店或家裡的接入艙）而且 `districtStatesAt(k, state)` 有 `def.power_out` 的狀態時，blocks 加 `${s.name}：接入艙沒電。`。「有獨立電源的除外」現在沒有欄位，不做（回報裡寫一句）。

## 不可以做的事

- 不改 `engine/src/core/**`（核心的查詢不夠用時停下來回報給 cpp-architect）。
- 功能之間不互相 import（transit、vehicles、dive 不 import world；它們自己查 `k.content.get('block', …)`）。
- 不改既有測試的判準。沒有區域狀態時，走路、搭車、開車的分鐘數和以前一樣。
- 不做「走地下層繞路」「外環公路封閉」（只寫在狀態的 text）。

## 驗收測試

- `engine/tests/pending/M7-district-move.test.ts`；必須全部通過。跑法：`cd engine && npx vitest run --config vitest.pending.config.ts M7-district-move`。
- 另跑：`npx tsc --noEmit`；`npx vitest run tests/features/M2-world.test.ts tests/features/M2-transit.test.ts tests/features/M7-vehicles.test.ts tests/features/M3-dive.test.ts`；分層檢查 `npx vitest run tests/core/layers.test.ts`。

## 完成時回報

改了哪些檔、測試結果、規格與這張工單對不上的地方。介面要接「付錢過」「硬闖」兩個項目（`world.pay`、`world.force`）：外殼與畫面這次不改，回報裡列出來給總指揮排 cpp-ui。
