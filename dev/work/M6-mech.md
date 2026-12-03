# M6-mech

- 交給：cpp-feature（sonnet）
- 目標：新功能 `mech`：兩邊共用的機甲規則——骨架與機甲武器的內容、啟動、換檔、手動解除、主砲充能、開艙、部位、停機、損毀、電磁。敵方的 AI 與招牌（M6-mech-enemy）、己方的存檔與帶法（M6-mech-own）不在這一張。
- 規格出處：COMBAT_SYSTEM 9.3、9.4 節；ENEMIES 11.1、11.2 節；ITEMS 14.1、14.2、14.4 節；DATA 7.6 節；CORE_RULES 第 5 節（同步的四檔）；dev/adr/0021 第二節、W1～W6、W13、W83。
- 可以改的路徑：`engine/src/features/mech/`（新）、`engine/src/features/combat/`（只有瞄準的行動宣告 `hull_part` 的 pick，幾行）、`engine/src/features/index.ts`（加 `mechFeature`，排在 `enemiesFeature`、`summonsFeature` 之後、`abilitiesFeature` 之前）、`engine/tests/features/M6-mech.test.ts`（新）、`tests/features/M1-picks.test.ts` 的圖示清單、dev/invariants.md（840～859）。
- 可以用的介面：M6-core-hull 的 `mountHull`／`dropHull`／`patchHull`、`hull.hit`／`hull.end`／`hull.break`、`AttackOpts.hullPart`；`k.battle.action`（dev/adr/0014）、`overload` 掛點、`k.battle.modifier`、`run.save`、`run.applyStatus`；核心 `sync_rule`（`core/rules/sync.ts` 的 `syncGearRule`、`SYNC_GEARS`）；`k.content.defineKind`；`k.stats`。
- 不可以做的事：不改核心；不寫敵方的 AI 與招牌；不寫己方的存檔、取得、帶法、帳單；不 import 別的功能；共同的規定見 dev/work/M6-plan.md。

## 新的格式與鍵

- 內容種類 `mech_frame`（DATA 7.6 的欄位；`grade` 1～5；`duration` 是 `"2+sync"`、`"2+sync+1"` 或整數；`backlash` 四個值，`null` 是那一檔開不了；`hardpoints` `[武器, 板, 輔助]`；`traits` 只收格式，解讀在 M6-mech-enemy）、`mech_weapon`（ITEMS 14.4：`class`、`grade`、`dice`、`far?`、`type`、`range`、`mag`、`cover_mult`、`traits`（`melee`、`blast`、`push`、`push2`、`pierce`、`charge`、`sweep`、`burn`、`lockable`）、`price`、`legal`）、`mech_rule`（`overridable`，id `default`：`activate_ap` 3、`release_ap` 1、`hatch_ap` 2、`charge_ap` 1、`armor_cap` 8、`break_load` 15、`ally_max` 2、`fist`、`em_step` 1、`backlash_min` 10、`backlash_max` 75、`full_ap` 1、`full_backlash` 75、`part` 的持續、`heavy_turns` −1）。
- 單位身上的資料慣例 `unit.ext.mech_ready`（0021 第二節）：`{ frame, grade, sync, weapons?: string[], traits?: string[], durability_now?, max_cut?, source: 'enemy' | 'own', ref? }`。這一張**只讀**它；誰寫在 M6-mech-enemy、M6-mech-own。測試自己寫。
- 單位身上 `unit.ext.mech`（這個功能自己的）：`{ used: boolean, gear, shifted_round?, charge?: { cells, round }, left?: number, broke?: string, parts: { leg?, sensor?, link? } }`。

## 要做的

1. **啟動** `mech.activate`（`group: 'system'`、`icon: 'mech'`、3 點）：條件一條一個原因——有 `mech_ready`；這一場還沒啟動過（`ext.mech.used`）；同步 ≥ 機甲的級（W6；「同步不夠：要 4，你是 3。」）；機體不是 0（「機甲損毀了，要大修。」）；同一方啟動中的不到 `ally_max`（只算 `side: 'ally'`；「場上已有兩具己方機甲。」）；這張地圖放得進去（戰場的 `mode` 或 origin 標 `narrow: true` 時擋：「這裡太窄，機甲進不來。」）。
   - 掛上（`mountHull`）：`name` 是骨架的名字；`hp.max` ＝ 骨架耐久（照級）＋（`mech_ready.max_cut` 是負的上限修正）＋衍生數值 `mech_hull_bonus`（有人定義才加）；`hp.now` ＝ `durability_now`（沒寫是滿）；`armor` ＝ min(骨架的 `armor_bonus`, `armor_cap` − 本人的護甲)，最少 0；`ap` ＝ 骨架的 `ap_bonus`；`turns` ＝ `duration` 算出來（`sync` 是 `mech_ready.sync`）＋衍生數值 `mech_turns_bonus`，重損（耐久不到上限一半）再 `heavy_turns`；`weapons` 是 `mech_ready.weapons`（沒寫用骨架的 `stock`）換成 `BattleWeapon`（W13：命中 ＝ `mod(反應)`＋操縱＋武器修正；`attr: 'reflex'`、`skill: 'piloting'`；傷害骰照資料，不加體格）；`tags: ['machine', 'hull']`；`links: 2`；`owner: 'mech'`；`ext.gear: 'standard'`。
   - 回灌（W5）：`backlash` ＝ 型號那一檔的 % ＋ 衍生數值 `mech_backlash_pct`（負的是減）＋ 這一輪的電磁升檔，夾在 `backlash_min`～`backlash_max`，再除 100。全檔而且單位這一輪有全檔同步的 +1 行動點時用 `full_backlash`。
2. **換檔** `mech.shift`（自由動作 0 點、每輪一次、`picks.gear`）：只在啟動中；要的同步照 `sync_rule`（`need_skill`；不夠的那一檔灰掉、原因句）；骨架的 `backlash` 那一檔是 `null` 的不能選；`sync_cap` 是 `"pilot-1"` 時最高比機師能開的低一檔。換了重算 `backlash`（`patchHull`）。檢定加減：啟動期間這個單位的命中與檢定加上那一檔的 `check`（`k.battle.modifier`，只在 `hull.owner === 'mech'` 時算；淺檔另外「機甲的進階動作不能用」：資料標 `advanced` 的機甲行動灰掉）。
3. **手動解除** `mech.release`（1 點）：`dropHull(u, 'manual')`；不算損毀；這一場不能再啟動。
4. **主砲** `mech.charge`（1 點；武器帶 `charge`）：選相鄰兩格（`picks.cells`），記在 `ext.mech.charge`、發一拍讓畫面標出來；下一個自己的回合才能用那把武器開火，打的就是那兩格（人換走了落空），開火之後清掉（W4）。
5. **開艙** `mech.hatch`（2 點、近身、目標的機甲停機中）：機械檢定（`run.save`，基本功 `mechanics`、屬性照基本功的預設）對機甲等級的標準 DC（I 10、II 13、III 16、IV 19、V 22）；成功 `patchHull({ open: true })`、一拍（W3）。
6. **停機**：聽 `overload`：過載的人有 `owner: 'mech'` 的機體 → `patchHull({ stalled: true })`、一拍「機甲停了一回合。」；他下一個自己的回合開始（`turn.start` 的 `lost` 照算）→ `stalled: false`、`open: false`。
7. **部位**（W2）：瞄準過的攻擊打帶機體的目標時，combat 的瞄準行動多宣告一個 pick `hull_part`（`arm`、`leg`、`sensor`、`link`，目標沒有機體時不出現）並帶進 `AttackOpts.hullPart`。`hull.hit` 的回答：**`crit` 才算打中部位**（沒選就照固定亂數四選一）——`arm`：隨機一件還能用的掛點武器進 `off`；`leg`：`ext.mech.parts.leg = 下一個回合`，那一回合不給 `ap`（`patchHull` 暫時改 `ap` 再還原）；`sensor`：到這次啟動結束命中 −3；`link`：見下一條。一拍說明打中哪裡。
8. **電磁**：`hull.hit` 的 `type` 是 `em` → 這一輪回灌升一檔（`em_step`），最多到 50%（全檔的 75% 不受影響），下一輪開始還原。
9. **損毀與結束**：聽 `hull.end`：`break` → 機師感載 +`break_load`（`addLoad`，`exact`）、掛點武器照固定亂數壞一件記進 `ext.mech.broke`；所有原因都記 `ext.mech.left = hull.hp.now`（`break` 是 0）。`hull.end` 的 `why: 'manual'` 不算損毀。
10. 報告與拍子：戰鬥裡的一拍都用標籤 `hull`；給畫面的 `mechView(run, unitId)`（這一具的檔位、可以換的檔、充能的格、部位的狀態、灰掉的原因）。

## 驗收條件（`engine/tests/features/M6-mech.test.ts`；測試自帶兩筆骨架、三把機甲武器，單位直接寫 `mech_ready`）

- 啟動：五個條件各自擋下、原因句對；成功後機體的耐久、護甲（含上限 8）、行動點、回合數（`2+sync`、重損 −1）、武器、回灌（標準檔）逐項對；同一場第二次被擋；己方第三具被擋、敵方不受己方的名額管。
- 換檔：每輪一次、同步不夠灰掉、`null` 的檔不能選、`pilot-1`；回灌照檔位變；全檔疊 +1 行動點時 75%；淺檔的 `advanced` 行動灰掉。
- 手動解除：不算損毀、`left` 記對、這一場不能再啟動。
- 主砲：充能那一回合不能開火；下一回合打那兩格；人換走落空。
- 開艙：只在停機中、近身；成功之後傷害直接打機師。
- 停機：機師過載 → 停機一回合、下一個自己的回合恢復、停的那一回合不倒數。
- 部位：沒有要害不算打中；四種各自的效果與持續；電磁升一檔到 50% 為止、下一輪還原。
- 損毀：感載 +15、壞一件武器、`left` 0。
- 機甲武器的命中用操縱與反應、傷害不加體格。
- 拿掉 `mech`（不裝這個功能）：帶 `mech_ready` 的單位沒有啟動鈕，其餘戰鬥照常。
- `npm test` 的戰鬥測試、`npx tsc --noEmit`、分層檢查全過；`M1-picks` 的圖示清單補 `mech`（與這一張其他新圖示鍵）。

## 依賴

M6-core-hull。

## 完成時回報

改了哪些檔、測試結果、combat 改了哪幾行、圖示鍵清單、COMBAT 9.4／ENEMIES 11 和實作不一致的地方。

## 做完了（2026-12-03，cpp-feature）

- 新功能 `engine/src/features/mech/`（`index.ts`、`model.ts`、`actions.ts`、`hooks.ts`、`view.ts`），`FEATURES` 加 `mechFeature`（排在 `summonsFeature` 之後、`abilitiesFeature` 之前）；測試 `engine/tests/features/M6-mech.test.ts`（47 條）；不變式 840～856。
- 內容種類 `mech_frame`、`mech_weapon`、`mech_rule`（`overridable`）；衍生數值 `mech_hull_bonus`、`mech_turns_bonus`、`mech_backlash_pct`（這裡定義、基礎 0）；行動 `mech.activate`、`mech.shift`、`mech.release`、`mech.charge`、`mech.hatch`，**多一個 `mech.fire`（主砲齊射；工單沒寫，充能之後要有地方開火）**；`mechView(run, unitId)`。
- combat 改的行：`features/combat/attack.ts`（`HULL_PART_IDS`、`hullPartPick`、`hullPartOf`；`shoot` 的 `picks` 對每一槍都瞄準的武器〔`aimed` 特性〕加 `hull_part`；`run` 把部位帶進 `hullPart`）、`features/combat/ops.ts`（效果 `attack` 讀 `pick.hull_part`，3 行＋1 個 import）。
- 圖示鍵：`mech`、`mech_shift`、`mech_release`、`mech_charge`、`mech_fire`、`mech_hatch`（`M1-picks` 的清單已補）。
- 沒做／留給後面：敵方 AI 與招牌（`tough`、`show`、`spirit`、`external_link`、`unstable`、開場深檔、`blast` 對非主砲的武器）在 M6-mech-enemy；`mech_link_jam`、`mech_gear_push`、鎖槍在 M6-mech-counter；技能的瞄準行動（abilities）要自己宣告 `pick.hull_part`（M6-mech-skills，combat 的效果 `attack` 已經會讀）；`mech_ready` 的寫入在 M6-mech-enemy／own。
