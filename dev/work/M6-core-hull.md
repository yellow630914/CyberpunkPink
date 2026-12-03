# M6-core-hull

- 交給：cpp-architect 角色（**改的是核心**；可以改 `engine/src/core/types/battle.ts`、`engine/src/core/battle/`（`run.ts`、`turn.ts`、`registry.ts`、`field.ts`、`units.ts`、`index.ts`、戰鬥的 view）、`engine/src/core/index.ts`（匯出）、`engine/src/testkit/`（機體的情境）、`engine/tests/core/hull-m6.test.ts`（新）、dev/invariants.md（824～839）、dev/test-harness.md）
- 目標：核心的 `BattleHull` 從「只留接口」變成能用的強化狀態容器：欄位、掛上與拿下、傷害怎麼吃、溢出、停機、開艙、機甲的武器、部位的 pick、回合的行動點與倒數、三個掛點、畫面的欄位。啟動的條件與數字不在這裡（那是 M6-mech）。
- 規格出處：dev/adr/0021 第一節、W1；COMBAT_SYSTEM 9.3、9.4 節（啟動期間的表、怎麼下來的表、受擊那一列）；ENEMIES 11.1 節；ITEMS 11.6 節（構裝體：吃感載）；dev/adr/0010、0011、0014、0015。
- 可以用的介面：現有的 `BattleRun`（`damage`、`hpDamage`、`addLoad`、`say`、`setOut`、`leave`）、`k.battle.emit`／`on`、`BATTLE_EVENTS`、`unitTracks`、`wielded`、`TEMPO_SOURCES` 與 `regenTotal`、`AttackOpts`、戰鬥的 view。
- 不可以做的事：不寫任何機甲或構裝體的規則（啟動、檔位、部位的後果、招牌）；不改現有沒有機體的單位的任何行為（全部既有的戰鬥測試原樣過）；不改敵人資料的格式（enemies 的 `hull` 欄位檢查由 M6-mech-enemy 處理）；共同的規定見 dev/work/M6-plan.md。

## 新的型別與鍵（`core/types/battle.ts` 的 `BattleHull`）

| 欄位 | 意思 |
|---|---|
| `track?: 'hp' \| 'load'` | 吃哪一類傷害：現實的機甲 `hp`（預設）、內海的構裝體 `load` |
| `ap?: number` | 每個自己的回合開始多回的行動點；**不算進** `TEMPO_SOURCES` 的全身 +1，仍受 `ap.max` 管；停機時不給 |
| `stalled?: boolean` | 停機：護甲加值不算、行動點加值不給、`turns` 不倒數、機甲的武器不能開火 |
| `open?: boolean` | 開艙：傷害不經機體、護甲加值不算 |
| `weapons?: BattleWeapon[]`、`off?: string[]` | 機甲的武器（啟動期間換掉單位的武器）；被打掉的武器 id（不能開火） |
| `tags?: string[]` | 機體自己的標籤（`machine`、`hull`）：機體在場、沒開艙時，生命類傷害的 `vs` 倍率看「單位標籤＋這一組」 |
| `links?: number` | 連結量（summons 讀；這一張只存） |
| `owner?: string` | 掛上它的功能 id |

## 要做的

1. **基本動作**（`BattleRun`）：
   - `mountHull(u, init: BattleHullInit, o?: { text? })`：已經有機體的丟錯；記下 `u.weapons`、`u.wield`（存在 `hull` 的內部欄位，例 `saved`，型別上標成核心專用），有 `init.weapons` 就換成它（`wield` 指到第一把），沒有就換成一把拳頭（近戰 2d6 物理，`id: 'fist'`）；發 `hull.mount { run, unit, hull }`；一拍 `hull`（`data: { target, mount: true, name, hp }`）。
   - `dropHull(u, why, o?: { text? })`：`why` 是 `time`、`break`、`manual`、`eject`、`out`、`battle_end`；沒有機體時什麼都不做；先發 `hull.end { run, unit, why, hull }`（**這時 `u.hull` 還在**），再把武器換回記下的、刪掉 `u.hull`；一拍 `hull`（`data: { target, end: why }`）。
   - `patchHull(u, patch)`：只收 `stalled`、`open`、`backlash`、`off`、`turns`、`ap`、`ext`；其他鍵丟錯。不說話（呼叫的人自己說）。
2. **傷害**（`run.damage`）：
   - 生命類（`type.track === 'hp'`）：目標有機體、`track` 是 `hp`、沒開艙 → `hpDamage` 用的標籤是 `[...target.tags, ...(hull.tags ?? [])]`；**整筆打在機體上**（`soaked = min(hull.hp.now, dm)`，多的丟掉，W1）；回灌照舊 `Math.round(soaked * hull.backlash)`；歸零 → 發 `hull.break`，再 `dropHull(u, 'break')`。不再「多的才打到本人」。開艙或 `track: 'load'` 的機體在場時生命類傷害照舊打本人。
   - 感載類（`type.track === 'load'`）：目標有 `track: 'load'` 的機體、沒開艙 → 先打機體（`soaked = min(hull.hp.now, 算好的感載)`，多的丟掉；回灌照 `backlash` 加在本人的感載上，`exact`，不帶沉溺）；歸零同上。`track: 'hp'` 的機體：照舊打本人（神經與快感打不到機甲）。
   - 護甲：`armorBase` 的 `hull.armor` 只在沒停機、沒開艙時加。
   - 打中機體之後（`soaked > 0` 或歸零）發 `hull.hit { run, unit, by?, amount: soaked, type, part?, crit }`：`part` 是 `AttackOpts.hullPart`（這一擊的攻擊者選的；沒選是 undefined），`crit` 是這一擊有沒有要害。`run.attack` 把 `o.hullPart` 帶到 `damage`（`damage` 的 `o` 多 `hullPart?`、`crit?`）。
3. **武器**：`wielded(u)` 與核心的攻擊行動：機體在場時用的是換上去的武器；`off` 裡的那一把、以及機體停機時，核心的攻擊行動 `blocks` 回原因（「機甲停機了，武器不能用。」「這一件被打掉了。」）。
4. **回合**（`turn.ts`）：回合開始的行動點加 `hull.ap`（沒停機才加，仍夾在 `ap.max`）；`turns` 只在沒停機時倒數，到 0 改成 `dropHull(u, 'time')`（原本是 `delete u.hull`）。
5. **退出與結束**：`setOut`／`leave` 讓單位退出時，有機體先 `dropHull(u, 'out')`；戰鬥結束（`finish` 之後、`k.battle.onEnd` 的處理函式被叫之前）還掛著機體的每個單位 `dropHull(u, 'battle_end')`。
6. **畫面**：`BattleView` 的單位多 `hull?: { name, hp: { now, max }, armor, backlashPct, turns?, stalled, open, off: string[], track }`；`unitTracks` 多 `hull`。`BATTLE_EVENTS` 加 `hull.mount`、`hull.end`；`BattleHookMap` 加 `hull.mount`、`hull.end`、`hull.hit`（`hull.break` 已有）。
7. **testkit**：`BATTLE_SETUPS` 多一個 `hull_duel`（我方一人對一個帶機體的敵人；機體用 `mountHull` 在開打後掛上）；dev/test-harness.md 第 1 節補一行。
8. 不變式（824～839）：機體在場時生命類傷害不打本人；溢出丟掉；`dropHull` 的六種原因都發 `hull.end` 而且武器換回；停機不倒數；行動點加值不算在全身 +1 裡。

## 驗收條件（`engine/tests/core/hull-m6.test.ts`）

- `mountHull` 之後武器換成機甲的；沒有武器時是拳頭；`dropHull` 之後換回原本的、`wield` 也回原本的。重複 `mountHull` 丟錯；`patchHull` 給不收的鍵丟錯。
- 生命類傷害 30 打在剩 10 的機體：機體 0、本人生命不變、發 `hull.break` 與 `hull.end { why: 'break' }`、回灌照 `backlash` 的 10 點算。
- 電磁（`vs.machine: 2`）打機體加倍；同一個人機體拿下之後電磁不加倍。
- 神經與快感打 `track: 'hp'` 的機體：直接打本人；打 `track: 'load'` 的：先扣機體、回灌是準確的感載、本人不加沉溺。
- 停機：護甲加值不算、回合開始不加 `ap`、`turns` 不倒數、攻擊行動被擋（原因句）；`stalled: false` 之後恢復。開艙：傷害直接打本人、護甲加值不算。
- `ap: 2` 的機體加上全身已經 +1 的義體：回合開始回復 = 基本 + 1 + 2（夾 `ap.max`）。
- `turns: 1` 的機體：自己的下一個回合開始 `hull.end { why: 'time' }`。
- 帶機體的單位倒下：`hull.end { why: 'out' }`；戰鬥結束還掛著的：`k.battle.onEnd` 的處理函式被叫時單位已經沒有 `hull`、`hull.end { why: 'battle_end' }` 已經發過。
- `hull.hit` 帶 `part`（攻擊帶 `hullPart` 時）與 `crit`。
- `BattleView` 帶 `hull` 的欄位；戰鬥的快照與存讀之後機體還在。
- 既有的全部 `tests/core/battle*`、`tests/features/M1-*` 戰鬥測試原樣過；`npm test`（核心的那幾個檔）、`npx tsc --noEmit`、分層檢查全過。

## 依賴

無。第一步。

## 完成時回報

改了哪些檔、測試結果、`hull` 內部記下武器的欄位叫什麼、ADR 0021 第一節做不到或改了的地方（寫進 0021 文末「實作補記：M6-core-hull」）。

## 做完了（2026-12-03，cpp-architect）

- 八項都做完；ADR 0021 文末「實作補記：M6-core-hull」寫了做的時候定的細節與和第一節、工單不一樣的地方；不變式 824～837；dev/test-harness.md 第 1 節補了一條。
- 改的檔：`core/types/battle.ts`（`BattleHull` 的新欄位、`saved`、`BattleHullInit`、`HullPatch`、`HULL_PATCH_KEYS`、`HULL_END_REASONS`、`HULL_DEFAULT_TAGS`、`BATTLE_EVENTS` 加 `hull.mount`、`hull.end`）、`core/battle/run.ts`（`mountHull`、`dropHull`、`patchHull`、`damage` 與 `soakHull`、攻擊帶 `hullPart`／`crit`、武器不能開火、退出與結束拿下、`hullInitProblems`、`hullPatchProblems`）、`field.ts`（`hullView`、`hullWeaponBlock`、`hullArmor`、`hullTags`、`hullTrack`、`unitTracks` 多 `hull`）、`registry.ts`（`hullBlock`、三個新掛點、`hull.break` 多 `by`）、`turn.ts`、`step.ts`、`ai.ts`、`act.ts`、`units.ts`（`hullFist`）、`index.ts`；testkit `battle.ts`（`hull_duel`、`TEST_HULL`、`testHull`、`testMechWeapon`、`hullPilot`）；`vitest.pending.config.ts`（`passWithNoTests`）。
- `hull` 內部記下武器的欄位叫 **`saved`**（`{ weapons, wield }`）。
- 測試：`engine/tests/core/hull-m6.test.ts` 29 條全過；B009 從 pending 搬到 `tests/core/` 過了；`tests/core`、`tests/features/M1*`、`tests/whitebox/battle*`、`tests/smoke/M1*`、`tests/features/M3*`、`M4-cyber-battle`、`M2-defeat` 全過；`npx tsc --noEmit` 0 錯；分層檢查過。紅 0。
- 既有測試改了兩處（W1 的直接結果）：`tests/core/battle.test.ts`「機體」、`tests/whitebox/battle-run.whitebox.test.ts`「機體耐久歸零」原本斷言溢出打到本人。
