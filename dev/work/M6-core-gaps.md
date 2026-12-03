# M6-core-gaps

- 交給：cpp-architect 角色（**改的是核心**；可以改 `engine/src/core/battle/turn.ts`（`turn.control` 那一段與 `advance` 的還原）、`engine/src/core/battle/registry.ts`（`turn.control` 的 `out` 型別）、`engine/src/core/types/battle.ts`（單位多 `autopilot`）、`engine/src/core/state/coreChanges.ts`（`battleProblems` 查 `puppet`、`autopilot` 的形狀）、`engine/src/core/index.ts`（匯出）、`engine/tests/core/core-gaps-m6.test.ts`（新）、dev/invariants.md（1180～1184））。和 M6-sites-core 同一步、**同一位依序做**（先這張）。
- 目標：己方的殘響接手要的核心出口：`turn.control` 多一個「這一回合由 AI 替他打，敵我照舊」的回答 `auto`（傀儡 `puppet` 是「反過來打自己人」，兩個不一樣）。
- 規格出處：ENEMIES 第 537 行「殘響接手：回收者啟動時擲 d6，1 的話第一回合由 AI 接手」；COMBAT_SYSTEM 第 542 行（己方殘響接手待補）；ITEMS 14.6 節通用備援路線一（`echo`）；dev/work/M6-plan.md「總指揮補充（M6-mech-own 回報後）」核心缺口一；dev/adr/0021 文末「M6-sites 的讀法」W106。
- 可以用的介面：`BattleRun`、`run.k.battle.emit('turn.control', …)`、`hostileSide`（`core/battle/field.ts`，**不改**）、`unitTag`、`run.say`、核心的 AI（`ai.step`）。
- 不可以做的事：不改 `puppet` 的行為（`features/malware/passive.ts` 的回答、`features/combat/attack.ts` 的 `!u.puppet` 判斷照舊）；不改 `hostileSide`；不寫機甲的回答（M6-mech-gaps 第 1 項）；共同的規定見 dev/work/M6-plan.md。

## 臨檢沒收機甲（缺口二）不在這一張

總指揮補充的核心缺口二（臨檢沒收機甲要改寫 `mech.patch`）**不是核心的事**：沒收的變更是 `features/security/scan.ts` 第 205 行寫死的 `{ op: 'item', id: c.item, qty: -1 }`，核心只是照單套用。接縫開在 security 的掛點 `scan.carried`（每一筆回答多一個選填的 `seize: Change[]`，有寫就用它代替預設的那一筆），機甲回答 `mech.patch`。兩件都寫在 **M6-mech-gaps 第 2 項**（cpp-feature，可以改 security 那幾行；排在 M6-mech-garage 之後）。這一張不碰 `features/`。

## 要做的

1. **型別**：`BattleHookMap['turn.control']` 的 `out` 多 `auto?: boolean`（`{ puppet?: boolean; auto?: boolean; why?: string }`）。`BattleUnit` 多 `autopilot?: { control: <原本的 control>; why?: string }`（和 `puppet` 同形）。
2. **`turn.ts`**（現在第 129～136 行）：發完 `turn.control` 之後：
   - `ctl.puppet && !u.out`：照舊（傀儡優先；兩個都設時只當傀儡）。
   - 否則 `ctl.auto && !u.out && u.control !== 'ai'`：`u.autopilot = { control: u.control, ...(ctl.why ? { why: ctl.why } : {}) }`、`u.control = 'ai'`；說一句 `${unitTag(u)} ${ctl.why ?? '這一回合由 AI 接手'}。`（`'status'`，資料 `{ unit: u.id, auto: true }`）。
   - 已經是 `ai` 的單位（敵方、AI 的隊友）設 `auto` 不做事、不說話。
3. **還原**（現在第 153～155 行，`advance` 還原 `puppet` 的那裡）：同一處把 `autopilot` 還原（`u.control = u.autopilot.control`、刪掉欄位）。只接手一回合；下一回合要再接手由回答的人再設一次。
4. **敵我不變**：`hostileSide(u)` 只看 `puppet`，`autopilot` 的單位照自己這一邊打（AI 的選目標本來就用 `hostileSide`）。寫一條測試釘住：接手的己方單位攻擊的是敵方。
5. **存檔與畫面**：`battleProblems` 現在不查 `puppet`（不認得的欄位放過），這一張補一條兩個一起查的形狀檢查（`control` 是 `'player' | 'ai'`、`why` 選填非空字串）。畫面拿到的是整個單位的話不用改；有挑欄位的地方照 `puppet` 帶 `autopilot`（讓介面顯示「AI 接手中」），回報寫是哪一種。
6. 不變式（1180～1184）：`autopilot` 不改陣營；回合結束一定還原；`puppet` 與 `auto` 同時時只有傀儡；沒有人回答 `auto` 時戰鬥逐位元組照舊。

## 驗收條件（`engine/tests/core/core-gaps-m6.test.ts`；測試自己掛 `turn.control` 的回答）

- 己方單位被回答 `auto`：那一回合 `control` 是 `ai`、AI 打的是敵方（不是自己人）；回合結束 `control` 回到原本、`autopilot` 不見；下一回合沒有人回答就照舊由玩家操作。
- 同一回合同時回答 `puppet` 與 `auto`：只有傀儡（打自己人），`autopilot` 不出現。
- 敵方（本來就是 `ai`）被回答 `auto`：沒有變化、沒有那一句話。
- 倒下的單位不接手。
- 接手中的那一刻存檔再讀檔：`battleProblems` 不擋，還原照常。
- 沒有人回答 `auto` 的既有戰鬥測試原樣全過（拿 malware 的傀儡測試當對照）。
- `npx tsc --noEmit`、核心的測試、分層檢查全過。

## 依賴

無（第七步，接著同一位做 M6-sites-core）。

## 完成時回報

改了哪些檔、測試結果、`turn.control` 的新回答怎麼用（給 M6-mech-gaps 第 1 項）、核心的 AI 在己方單位上有沒有什麼不對（例：預設不攻擊、只防守）；寫進 dev/adr/0021 文末「實作補記：M6-core-gaps」。

## 做完了（2026-12-03，cpp-architect）

- 改的檔：`engine/src/core/types/battle.ts`（`BattleUnit.autopilot`）、`engine/src/core/battle/registry.ts`（`turn.control` 的 `out.auto`）、`engine/src/core/battle/turn.ts`（接手與還原）、`engine/src/core/state/coreChanges.ts`（`battleProblems` 查 `puppet`、`autopilot`）；新測試 `engine/tests/core/core-gaps-m6.test.ts`（8 條）；dev/invariants.md 1180～1184；dev/adr/0021 文末「實作補記：M6-core-gaps」。`core/index.ts` 不用改（型別本來就整批匯出）。
- 測試：新的 8 條全過；對照的 `M4-core-gaps`、`M4-core.whitebox`、`M4-malware`、`tests/core/battle*`、`save`、`hull-m6`、`battle-run.whitebox` 共 16 檔 620 條全過。`npx tsc --noEmit` 只有 `features/quest/nodes.ts` 找不到 `./deadline` 兩條（另一位正在做 M6-quest-run，不是這一張）。
- 給 M6-mech-gaps 第 1 項：怎麼答 `auto`、核心的 AI 在己方機甲上不換檔不充能主砲，見 0021「實作補記：M6-core-gaps」。
