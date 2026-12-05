# M7-drone-tree（推遲功能補接 B6；寫的人 cpp-architect，2026-12-05）

- 交給：cpp-feature（sonnet）。
- 目標：
  - 機師樹的現實欄合成一份：無人機那一半與機甲那一半寫在同一筆，兩半在同一場戰鬥都對。
  - 機師樹的內海欄（構裝體）八筆寫好。
  - abilities 補兩個被動鍵。
- 規格出處（只讀這幾節）：
  - SKILL_TREES「機師：編隊」整節（docs/content/SKILL_TREES.md 第 100～160 行附近，現實欄與內海欄）。
  - ITEMS 11.6 節（構裝體：「耐久就是構裝體自己的感載上限」）。
  - COMBAT_SYSTEM 9.3 節（機甲）。
  - dev/adr/0028 第四、七、九節。
- 開工條件：
  - M7-net-gaps 第 1～5、7 項與核心的 `hull_backlash` 已經在 repo（架構師 2026-12-05 做完）。
  - 和 M7-net-gaps 的功能那一半（mech、deck、netcombat、hack）可以並行。這一張只改 abilities 與測試的 fixture。
- 驗收測試：`engine/tests/pending/M7-drone-tree.test.ts`（15 條，不變式 1720～1727）。
  - 開工時搬到 `engine/tests/features/M7-drone-tree.test.ts`（import 的相對路徑不變），必須全部通過。
  - 跑法：`cd engine && npx vitest run tests/features/M7-drone-tree.test.ts`。
  - 再跑：`M1b-skill-pilot.test.ts`、`M6-mech-skills.test.ts`、`M3-skill-net-a.test.ts`、`M6-construct.test.ts`，以及 `npx tsc --noEmit -p .`。不跑整套。
  - 這一張要另外**自己補**一份行為測試：見第一節最後的「要補的行為測試」，寫在同一個檔的「一」底下。
- 可以改的路徑：
  - `engine/src/features/abilities/`：`types.ts`、`format.ts`、`hull.ts`；alter 要擴充時加 `battle.ts`。
  - `engine/tests/fixtures/skills/pilot.ts`（內海欄）。
  - 新檔 `engine/tests/fixtures/skills/pilot_meat.ts`（現實欄）。
  - `engine/tests/features/M3-skill-net-a.test.ts`（只改第 973 行那一條「構裝體的技能標了 pending」：改成只剩共鳴駕駛）。
  - `dev/invariants.md`（只改 1720～1727 的「哪裡驗」路徑）。
- 可以用的介面：
  - 核心的修正 `hull_backlash`（`engine/src/core/battle/rules.ts`，ADR 0028 第四節）。
  - 核心的掛點 `hull.mount`、`hull.end`；`run.patchHull`（`engine/src/core/battle/run.ts`）。
  - abilities 既有的鍵：`when.hull`、`alter`、`mods` 的 `who: 'behind'`、效果 `ap`、`shift`、`buff` 的 `ap_regen`。
  - summons 既有的效果：`drone.act`、`drone.ram`。
  - mech 的衍生數值：`mech_backlash_pct`、`mech_hull_battle`、`mech_turns_bonus`。
- 不可以做的事：
  - 不改核心、不 import 別的 L6 功能。覺得核心少了什麼，停下來回報。
  - 不改 `engine/data/`。機師樹的正式資料等內容匯入；這一張的資料都在測試的 fixture。
  - 共鳴駕駛的內海欄不做（ADR 0028 第九節第 3 題）。
  - 不動 `ui/`、`features/npcs`。

## 一、現實欄合成一份（不變式 1720）

現況：

- 機師樹的現實欄分在兩個測試裡，各寫一半：
  - `M1b-skill-pilot.test.ts` 的 `PILOT`：無人機那一半，機甲的部分標「要 M6」。
  - `M6-mech-skills.test.ts` 的 `SKILLS`：機甲那一半，無人機的部分標「要 summons，這裡不寫」。
- SKILL_TREES 的 ⚠ 說「召喚那一段的效果待補」。其實效果都在了（`drone.act` 的 `same_slot`、`drone.ram`、`overlay_backlash`、`overlay_hp`、`overlay_armor`），差的是**合在同一筆**之後兩半會不會打架。

要做：

1. 新檔 `engine/tests/fixtures/skills/pilot_meat.ts`，匯出：
   - `PILOT_PATH`：照 M1b 的 `TREE`。
   - `PILOT_MEAT`：照 M1b 的 `PILOT`，一筆一個技能，共 27 筆（招牌加 26 個）。
   - 每一筆把 M6 那一半合進去：

| 技能 | 合起來的寫法 |
|---|---|
| 雙聯火控 `dual_fire` | `meat: { target: 'enemy', attack: {}, do: [{ op: 'drone.act', which: 'same_slot', at: 'target' }], alter: [{ ability: 自己, when: { hull: true }, set: { attack: { each_weapon: true, hit: -1 }, do: [] } }] }`（機甲狀態下無人機不射） |
| 回灌緩衝 `feedback_buffer` | `meat: { mods: [{ kind: 'overlay_backlash', value: -3 }] }`、`stats: [{ stat: 'mech_backlash_pct', amount: -5 }]` |
| 撞過去 `ram_in` | 沒有機甲：照 M1b（`target: 'own_overlay'`、`picks` 撞誰、`drone.ram`）。機甲：`alter` 的 `set` 照 M6（`target: 'enemy'`、`do: [shift push if hit]`、`attack: { any_weapon: 'melee', cover_double: true }`、`range: [1, 1]`、`when: { hull: true, slot: 1 }`），`picks: []` |
| 突擊姿態 `assault` | 照兩邊都一樣的那一筆（`hit +1` 不帶標籤：無人機的射擊是機師打的，帶 `drone` 標籤，照樣吃到） |
| 堡壘姿態 `bastion` | 照 M6（機甲時護甲上限 8） |
| 同步衝刺、神經硬化、遠端火力、共鳴駕駛、女武神、人機一體 | 照 M6 |
| 整備 `overhaul` | `prep: { slot: 1, scope: 'next_battle', meat: { mods: [overlay_hp 6, overlay_armor 1] }, stats: [{ stat: 'mech_hull_battle', amount: 10 }] }` |
| 其餘 | 照 M1b |

2. `alter` 的 `set` 現在收不收 `target`、`picks`、`do: []`，先查 `abilities/battle.ts` 的 alter 套用與 `format.ts` 的檢查。
   - 收不了的就擴充：`set` 多收 `target`、`picks`，`do` 可以是空陣列，表示這個版本沒有額外效果。
   - 擴充之後改 `format.ts` 對 alter 的檢查，並在 `abilities/index.ts` 開頭的註解記一句。
3. 要補的行為測試（寫在 `M7-drone-tree.test.ts` 的「一」底下）：
   - 場地：features `[combatFeature, summonsFeature, mechFeature, abilitiesFeature]` 加 mech 需要的替身（照 `M7-gaps-feature.test.ts` 第 7 節的 `spiritGame`、`activated` 的做法：`makeGame`、`ext.mech.units`、`mech.activate`）。內容用 `PILOT_PATH`、`PILOT_MEAT`。
   - 每一條都要過：
     1. 雙聯火控，沒有機甲：機師射一次，和他同一格的那台無人機也射同一個目標，那台算已經指揮過。
     2. 雙聯火控，機甲狀態下：機甲兩件武器各擲一次命中，兩下都 −1，無人機不射。
     3. 回灌緩衝：機師的無人機被擊落時感載 +2（原本 5）。機甲啟動後回灌是骨架的百分比 −5。
     4. 撞過去，沒有機甲：一台無人機撞敵方第 1 格，那台被擊落（感載照算）、目標往後一格。
     5. 撞過去，機甲狀態下：機師不在第 1 格時灰掉，原因「要站在第 1 格才能用。」。
     6. 突擊姿態：無人機射擊的命中比沒有開時多 1。
     7. 整備：下一場無人機耐久 +6、護甲 +1，機甲啟動時機體耐久 +10（只在這一場）。

## 二、內海欄（構裝體；不變式 1721～1726）

改 `engine/tests/fixtures/skills/pilot.ts` 這八筆。`HULL(...)` 的 pending 換成真的資料，status 從 `'wait'` 改成 `'done'`（有暫定讀法的寫 `'approx'`，note 寫讀法）。

| 技能 | 內海欄 | 備註 |
|---|---|---|
| 突擊姿態 | `net: { mods: [{ kind: 'hit', value: 1, when: { hull: true } }] }`，`use.net.ap: 1` 照舊 | 姿態 |
| 堡壘姿態 | `net: { mods: [{ kind: 'armor', value: 1, who: 'behind', when: { hull: true } }] }` | `when` 要看**放的人**（機師）有沒有構裝體，不是後面那位。先查 `abilities/mods.ts` 的 who 與 when 的順序；看錯人就改 mods.ts（`when` 一律看 holder） |
| 同步衝刺 | `net: { when: { hull: true }, target: 'none', do: [{ op: 'ap', who: 'self', amount: 1 }] }`，`use.net: { ap: 0, per_fight: 1 }` | |
| 女武神 | `net: { when: { hull: true }, target: 'none', do: [{ op: 'buff', who: 'self', id: 'valkyrie_net', name: '女武神', mods: [{ kind: 'ap_regen', value: 1 }], … }] }` | buff 的 `turns`／`until` 要讓「下一個自己的回合開始回行動點時」算到、再下一個回合沒有。先看核心回合開始時 `ap_regen` 與 buff 到期的先後再挑值 |
| 神經硬化 | `net: { hull_hp: 4 }` | 暫定讀法：構裝體的耐久＝它的感載上限 +4（ADR 0028 第九節第 2 題） |
| 回灌緩衝 | `net: { mods: [{ kind: 'hull_backlash', value: -2 }] }` | 核心已做 |
| 撞過去 | `net: { target: 'enemy', when: { hull: true }, attack: {}, range: [1, 1], do: [{ op: 'shift', dir: 'push', n: 1, if: 'hit' }] }`，`use.net: { ap: 2, per_fight: 1 }` | 用構裝體的武器（現在手上那一件）。範圍 1 讀成「近戰」（暫定） |
| 人機一體 | `net: { hull_turns: 1 }` | |
| 共鳴駕駛 | 照舊 `wait` | 這一張不做 |

`M3-skill-net-a.test.ts` 第 973 行那一條改成：`ids` 只剩 `sk_pilot_resonant_pilot`，`wait` 的清單也只剩它。

## 三、abilities 的被動新鍵（不變式 1727）

`hull_hp`、`hull_turns`：只在被動技能，現實與內海欄都能寫；整數、不能是 0。格式不對的原因要帶鍵名。

1. `types.ts`：欄位型別加 `hull_hp?: number`、`hull_turns?: number`，註解寫意思。
2. `format.ts`：
   - 照 `hull_load_max` 那兩行的寫法加檢查。
   - 現在 `hull_load_max` 只在現實欄能寫（`meat.hull_load_max`）。新的兩個鍵要兩欄都收：找出現實欄與內海欄的欄位清單，兩邊都加。
3. `hull.ts` 的 `hull.mount` 處理函式（`registerHull`），在 `hull_load_max` 那一段旁邊加：
   - `hull_hp`：`liveCols(run, unit)` 裡所有被動的 `hull_hp` 加總，不是 0 就把 `unit.hull.hp.max` 與 `unit.hull.hp.now` 一起加（最少 1），記在 `dataOf(unit).hullHp`。拿下機體時不用還原，機體已經沒了。
   - `hull_turns`：加總，不是 0 而且 `hull.turns` 有值就 `run.patchHull(unit, { turns: Math.max(1, hull.turns + 加總) })`。
   - mech 自己的 `mech_turns_bonus`、`mech_hull_battle` 照舊。現實欄的人機一體、整備還是用 mech 的衍生數值，不要兩邊都加。
4. `abilities/index.ts` 開頭的註解加這兩個鍵。

## 完成時回報

- 改了哪些檔、測試結果：15 條，加上自己補的行為測試幾條。
- alter 有沒有擴充、擴充了什麼。
- 暫定讀法：
  - 神經硬化讀成耐久 +4。
  - 撞過去的「近戰」讀成範圍 1。
  - 女武神的 buff 時機。
- 設計書要跟著改的：
  - SKILL_TREES 機師一節的 ⚠：雙聯火控、回灌緩衝、撞過去、突擊姿態、整備，與八筆「構裝體欄待做」。
  - ABILITIES 或 DATA 裡技能欄位的清單：`hull_hp`、`hull_turns`、alter 的新欄位。
