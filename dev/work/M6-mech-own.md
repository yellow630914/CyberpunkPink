# M6-mech-own

- 交給：cpp-feature（sonnet）
- 目標：己方的機甲：存檔裡的一具、取得（效果 `mech_grant`）、帶進戰鬥（背著佔主武器格、放在車上）、臨檢、主角與夥伴與名冊的機師、同時兩具的名額、夥伴由玩家下令、戰後寫回、連結量。整備與修理在 M6-mech-garage。
- 規格出處：COMBAT_SYSTEM 9.4 節（能不能啟動的五項、夥伴、啟動期間、怎麼下來、戰鬥之外）；ITEMS 14.1 節（核心、骨架、掛件、平常怎麼帶、合法性）、14.6 節（機甲跟著機師、落腳處、開發用的取得）；DATA 7.6 節（存檔裡的一具）；CRAFTING 15.1 節；dev/adr/0021 第三節、W6、W15、W16、W83。
- 可以改的路徑：`engine/src/features/mech/`（`own.ts`、`grant.ts`、`loadout.ts` 等新檔與 `index.ts`）、`engine/src/features/gear/`（只加掛點 `gear.slots_taken` 的宣告、穿戴時擋、帶進戰鬥時略過主武器，幾行）、`engine/src/features/summons/`（只有連結量讀 `hull.links` 那一處）、`engine/tests/features/M6-mech-own.test.ts`（新）、dev/invariants.md（902～916）。
- 可以用的介面：M6-mech 的 `mech_ready` 慣例與行動；`k.battle.loadout`、`k.battle.onEnd`、`unit.ready`；`k.effects.register`；掛點 `scan.carried`、`defeat.gear`；`actor.ext.paths`（路數與階）；條件 `ability`（有沒有「編隊」；abilities 註冊）；summons 的叫載具記號（先確認 `unit.uses` 的鍵名，W16）。
- 不可以做的事：不改核心；不寫整備費、修理、大修、備援路線（M6-mech-garage）；不寫技能的機甲效果（M6-mech-skills）；共同的規定見 dev/work/M6-plan.md。

## 新的格式與鍵

- 狀態 `state.ext.mech = { units: Record<id, MechUnit>, seq }`（0021 第三節的 `MechUnit`；`where` 收 `carried`、`vehicle`、`garage`、`yard`）。
- 效果 `mech_grant { frame, grade?, pilot, where?: 'yard', unique?: boolean, overhauled?: boolean, weapons? }`（`ai: false`）：寫一具（`overhauled` 預設 true、`durability_now` 滿、`state: 'intact'`、`mounts.weapons` 照骨架的 `stock`、`since` 現在）；`pilot` 已經綁了一具「接著核心的」→ 整筆落空、記一行「（人名）已經有一具機甲了。」。`pilot` 不在 `state.actors` → 落空。
- 掛點（gear 宣告、mech 回答）：`gear.slots_taken`：`{ state, actor } → Array<{ slot, by, name, size }> | void`。
- 報告：`mech.take`（在整備坑「領走」：`where` 從 `yard` 變 `carried`）、`mech.stow`（`carried` 變 `vehicle`：有載具時）。

## 要做的

1. **帶進戰鬥**（`k.battle.loadout` 的回答）：機師是主角、或在隊上的名冊成員，他綁的那一具 `where` 是 `carried`（或 `vehicle`）、`overhauled`、不是 `wrecked` → 單位寫 `mech_ready = { frame, grade, sync, weapons: 掛著的, traits, durability_now, max_cut: −5 × min(upkeep_owed, 3), source: 'own', ref: id }`。`sync`（W6、W15）：主角是基本功 `sync`；名冊成員是 `actor.ext.paths` 裡機師路數的階（主或副取高）。
2. **啟動的另外兩項**（9.4 第 2、4 項）：主角要有技能「編隊」（條件 `ability { id: <編隊的 id> }`；沒有人註冊就當作有）；名冊成員有機師路數就算有。`vehicle` 的那一具：這一場機師叫了載具才能啟動（讀 summons 的記號，W16；原因「機甲在車上，要先叫車。」）。這兩項在 `mech.activate` 的 `blocks` 加（改 M6-mech 的 `activate.ts` 幾行）。
3. **夥伴由玩家下令**：己方的機師一律由玩家在他的回合按（敵方的 AI 只管 `source: 'enemy'`）；確認 `ai.step` 不會替我方啟動（有自動戰鬥的設定也不替）。
4. **主武器格**（ITEMS 14.1）：`carried` 的那一具回答 `gear.slots_taken`（`slot: 'primary'`、`size: 4`、`name: '摺起來的<骨架名>'`）；gear 穿戴主武器時擋下（原因「主武器格背著摺起來的<骨架名>。」）、帶進戰鬥時主武器那一格不帶。
5. **臨檢**：`carried` 的回答 `scan.carried`（違禁，`item` 用 `mech_<id>`、`name` 是骨架名）；被沒收的話照 security 既有的流程（這一張不改它；沒收時機甲怎麼處理寫進回報）。
6. **寫回**（`k.battle.onEnd`）：每一具 `source: 'own'` 啟動過的機甲，照 `unit.ext.mech.left` 寫 `durability_now`、`state`（W83）、`broken`；`wrecked` 的 `overhauled: false`；沒啟動過的不動。報告的結果一行（「野馬剩 18 點，重損。」）。
7. **戰敗**：回答 `defeat.gear`（`stripped` 拆走一件掛點武器；先確認這個掛點的格式，對不上就回報）。
8. **連結量**：summons 算同時連得住的台數時，單位有機體就扣 `hull.links`（機甲 2；`links` 沒寫當 0）。
9. **領走與放上車**：`mech.take`（站在整備坑的設施 `mech_service: 'yard'` 上）、`mech.stow`／`mech.unstow`（有載具時；沒有載具就沒有這兩項）。
10. 對外：`mechsOf(state)`、`mechOf(state, id)`、`pilotMech(state, actor)`、`ownView(k, state)`（每一具：骨架、級、機師、在哪、耐久、狀態、能不能啟動的五項各自的結果）。

## 驗收條件（`engine/tests/features/M6-mech-own.test.ts`）

- `mech_grant` 寫進去的欄位逐項對；同一位機師第二次落空、句子對；`ai` 的來源整批驗證不過。
- 背著的那一具：戰鬥裡有啟動鈕；主武器格穿不上、原因對；戰鬥裡沒有主武器。放在車上的：沒叫車時灰掉、叫車之後可以。`yard`、`garage` 的不帶進戰鬥。
- 主角沒學編隊灰掉；夥伴（名冊、副職機師 3 階）同步 3：III 級開得動、IV 級灰掉。
- 主角與喬同場各啟動一具；第三位灰掉、原因「場上已有兩具己方機甲。」；一具解除之後第三位可以、解除的那一具這一場不能再啟動。
- 戰後寫回：耐久與狀態（四段）；損毀 → `overhauled: false`，下一場啟動不了。
- 欠整備費兩週：上限 −10（`max_cut`）。
- 臨檢掃到背著的機甲（違禁）。
- summons：開著機甲的同步 4 機師還能帶 1 台無人機。
- 拿掉 `mech`：gear 的主武器照常、summons 照常。
- gear、summons 既有的測試全過；`npx tsc --noEmit` 0 錯。

## 依賴

M6-mech（第一波）。

## 完成時回報

改了哪些檔、測試結果、gear 與 summons 各改了哪幾行、summons 叫載具的記號是哪一個鍵、`defeat.gear` 的格式、被沒收時機甲怎麼了。

## 總指揮補充（M6-mech-enemy 完成後）
- 回收者殘響「接手第一回合」：mech-enemy 只記 `ext.mech_ai.takeover`；己方要讓 AI 接手需要這張讀這個記號。核心 `turn.control` 只有傀儡模式，沒有「AI 替他打一般敵我」——要做先找 cpp-architect 加操縱方式，或改設計。
- 「不穩」每次啟動沉溺 +2 只給己方（source 不是 enemy），這張接上。

## 做完了

做完了（M6-mech-own）。新檔 `engine/src/features/mech/{own,grant,loadout,carry,ownview}.ts`；改 `model.ts`（`mech_rule` 多 `pilot_path`、`formation`、`formation_name`）、`actions.ts`（啟動多 `ownBlocks` 一行）、`index.ts`（接上並匯出）；gear 改 `numbers.ts`（宣告 `gear.slots_taken`、`slotsTaken()`、`carriedBattleWeapons` 略過被佔的格）、`equip.ts`（`planEquip` 一個擋）；summons 改 `drones.ts`（`linksOf`、`capOf` 減連結量、`capSentence`）；`M2-fix-bugs.test.ts` 的 B022 清單加 `mech_grant`、`mech_strip`。
- summons 叫載具的記號：`u.uses['vehicle.call']`（目前沒有人寫入，載具功能做時寫這個鍵）。
- `defeat.gear`：機甲這邊回答「效果 `mech_strip` → true」，格式 `({ effect }) => boolean | undefined`。
- 被沒收：security 開 `{ op: 'item', id: 'mech_<id>', qty: -1 }`，機甲不在背包裡所以套不上去；需要接縫（見回報）。
- 沒做：己方殘響接手（核心 `turn.control` 只有傀儡）；`echo` 只存在存檔裡。
