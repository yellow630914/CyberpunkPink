# M7-DD2（戰鬥狀態掛效果：回合開始、被攻擊、被打到；每層發動幾次；共用的反應旗標；併 GDD1-4 (b)、GDD1-7 (c)、GDD5-4、UIF-1 (a)；總指揮 2026-12-05）

- 交給：cpp-architect（和 DD1 同一人連做；自己設計並實作；**不改 `ui/`、`tools/import/`**；介面與轉換器要接的列在文末「之後要接的」）
- 目標：戰鬥狀態可以在三個時候做一串效果：`on_turn_start`（帶著的人的回合開始）、`on_attacked`（被敵人攻擊、擲命中之前）、`on_hit_taken`（被敵人打到之後），加上 `charges`（每一層發動幾次就用掉）。反擊、荊棘、持續回復變成「可以給別人的代幣」，不必綁在裝著的技能上。核心多一個反應旗標（`run.reacting`、`run.reaction`），技能的反應與狀態的觸發共用：反擊不會引來反擊。狀態記給的那一刻的數字（`BattleStatus.n`），效果的公式照給的人的樹階算。
- 併進來的（總指揮 2026-12-05）：
  1. GDD1-4 (b)：`perStackOf` 在 `until` 是用一次就掉的（`next_attack`、`next_hit_taken`、`next_overload`）時預設不乘。
  2. GDD1-7 (c)：技能條件「帶著某一類狀態」寫 `tag:<字>` 時，灰掉的原因列出帶著那個記號的狀態名。
  3. GDD5-4：反應的 `trigger` 多 `pct`（預設 50）；`hp_half` 是它的簡寫（新的 `on: 'hp_below'`）。
  4. GDD1-6：施法者倒下時爆開，用 `out` 掛點寫——**AUDIT 的 DD2 範圍沒有，這張不做**；做法寫在 ADR 0049 第七節（問題 GDD2-6）。
  5. DD1 留的接點（`statusEffects`、`expireStatus`、`charges`、狀態效果裡 `tier` 是 0）照 M7-DD1 第 11 節處理。
  6. UIF-1 (a)：`engine/src/features/abilities/index.ts` 匯出 `cooldownOf`。
- 來由（都已審定）：`dev/work/AUDIT-dd2.md` 第 3 節 DD2 的規格、第 5 節「被打時反擊、反彈傷害、每回合回血、可以給隊友的『下次被打時……』歸 DD2」；`dev/work/M7-DD1.md` 第 11 節與「總指揮審定 GDD1-1～8」；`dev/work/M7-DD3.md` 第 8 節（`damage.taken` 之後才用掉 `next_hit_taken`）；`dev/work/M7-DD5.md` GDD5-4 與審定。
- 原則：技能保留機制（dev/project.md「技能保留機制」）。現實與內海同一套（MIGRATION 第 5 節）：全部做在核心的戰鬥。
- 規格出處：COMBAT_SYSTEM 第 4 節；SKILLS 1.8、1.9 節；CORE_RULES 7.4 節；DATA 第 1、2 節；新的 dev/adr/0049。
- 可以改的路徑：`engine/src/core/battle/{rules,run,turn}.ts`、`engine/src/core/types/battle.ts`、`engine/src/core/state/coreChanges.ts`；功能 `abilities/{reactions,format,types,conditions,battle,index}.ts`、`combat/ops.ts`（效果 `status` 給 `n` 一行）；`engine/data/schemas/{battle_status,ability}.json`；`engine/tests/**`；`docs/systems/{COMBAT_SYSTEM,SKILLS,CORE_RULES,DATA}.md`；`dev/**`；`docs/log/DECISIONS.md`。
- 不可以做的事：改 `ui/`（UI 小修代理正在改）、`tools/import/`；DD4 的代幣登錄表、偷取、反轉、引爆；DD7 的護衛、嘲諷、潛行；把快駭的持續傷害（`hack.dot`）改成戰鬥狀態（GDD1-1 (a) 的後續小單）；在 `battle_statuses.json` 加內容（cpp-data）；寫舊存檔的遷移；commit、stash、開 PR。
- 同時進行的工單：UI 小修（`ui/`）；其他代理在動 `docs/log/DECISIONS.md`、`docs/world/*`、`dev/work/*`。同檔只做小塊的編輯、不整檔覆蓋。
- 驗收測試：`engine/tests/features/M7-DD2.test.ts`（不變式 2470～2481）。
- 只跑：這個測試檔、`tests/features/M7-DD1.test.ts`、`M7-DD3`、`M7-DD5`、`M1b-skill-*`、引用狀態、反應、`hp_half`、`status_kind`、`beginTurn` 的 features、whitebox、boundary、probe 測試，`tests/core`、`tests/data`、`tests/smoke`、`tests/repro`、`tests/studio`、`tests/shell`；`npx tsc --noEmit`；`python3 tools/docs/check.py` 0 個問題。

## 1. `battle_status` 的新欄位

全部選填；沒寫的狀態照舊（`battle_statuses.json` 這張不加內容）。

| 欄位 | 值 | 說明 |
|---|---|---|
| `on_turn_start` | 效果的陣列（至少一筆，每筆 `{ op, ... }`） | 帶著的人每個自己的回合開始時做；`who` 不能寫 `attacker`、`victim` |
| `on_attacked` | 同上 | 被敵人攻擊、擲命中之前做；`who: attacker` 是攻擊的人、`victim` 是帶著的人 |
| `on_hit_taken` | 同上 | 被敵人打到、生命或感載真的扣了之後做；`who` 同上 |
| `charges` | 1～9 的整數（`STATUS_CHARGES_MAX`） | 每一層發動幾次（三個觸發任何一個都算一次）就用掉一層；要和三個觸發其中一個一起寫 |

- 載入時的格式檢查在 `battle_status` 的 `validate`；效果本身與 `who` 在 ready 查（`battleStatusContentProblems`，DD1 已經在 `readyFeatures` 呼叫）。訊息：
  - 「on_turn_start 要是效果的陣列（每一筆 { op, ... }，至少一筆）」（另外兩個鍵同句）
  - 「charges 要是 1～9 的整數（每一層觸發幾次就用掉）」
  - 「charges 要和 on_turn_start、on_attacked、on_hit_taken 其中一個一起寫（觸發才會用掉）」
  - ready：「battle_status/<id>：on_attacked：<effectProblems 的那一句>」、「battle_status/<id>：on_turn_start 第 N 筆：回合開始的時候沒有攻擊的人與被打的人（who 不能寫 attacker）」
- `BattleStatusRule` 多 `onTurnStart?`、`onAttacked?`、`onHitTaken?`、`charges?`；`statusRuleOf` 照抄。新的常數與小工具（核心 `rules.ts`）：`STATUS_TRIGGERS = ['turn_start', 'attacked', 'hit_taken']`、`StatusTriggerOn`、`statusTriggerList(rule, on)`、`STATUS_CHARGES_MAX`、`STATUS_UNTILS_ONCE`。

## 2. 單位身上的一筆

- `BattleStatus` 多 `used?`（這一層發動過幾次，1 以上才寫）與 `n?: { tier?, grade?, spent? }`（給的那一刻的數字）。
- `battleProblems`：「units.<id>：statuses[i] 的 used 要是 1 以上的整數」、「units.<id>：statuses[i] 的 n 只收 tier、grade、spent（數字）」。

## 3. 核心的觸發（`run.statusTrigger`、`run.statusReact`）

`run.statusTrigger(holder, id, on, attacker?)`（公開）：
1. 身上沒有這個狀態、資料沒寫這個時候的效果、帶著的人退出了、戰鬥分出結果了：回傳 false。
2. 記一拍「某某的X發動。」（寫了 `charges` 而且這一次之後這一層還能再發動：「某某的X發動（這一層還能再發動 N 次）。」），`tag: 'status'`，`data { target, status, trigger: on, charges? }`（`charges` 是這一次之後這一層還剩幾次）。
3. 做效果（`run.statusEffects`）：`turn_start` 的做的人是給的人（不在了是帶著的人）；`attacked`、`hit_taken` 的做的人是帶著的人，`attacker` 是打他的人、`victim` 是帶著的人，用 `run.reaction` 包著做。
4. 寫了 `charges`：`used` 加一；到 `charges` 就拿掉 `used`、`run.expireStatus(holder, id, false, 1)`（最後一層用掉算自然到期，做 `on_end`）。

`run.statusReact(target, on, by, tags, only?)`（私有）：`by` 沒有、和 `target` 同一方（含自己）、`target` 是替身、`run.reacting`、`tags` 有 `reaction` 時不做；照身上的順序每個狀態問一次 `statusTrigger`；`only` 給了只問那幾個 id；打他的人倒下、他退出、戰鬥分出結果就停。

呼叫的地方：
- `run.attack`：`attack.before`、取消與「攻擊的人倒下、目標退出、戰鬥結束」的檢查之後，擋槍（`redirect`）之前：`statusReact(target, 'attacked', attacker, opts.tags)`；有觸發的話再檢查一次，攻擊的人被打倒（或目標退出、戰鬥結束）就回傳 `aborted`。
- `run.damage`：`damageOn` 之前記下身上的狀態 id；扣到東西、發完 `damage.taken`、`track` 是 `hp` 或 `load` 時：先 `statusReact(target, 'hit_taken', by, o.tags, 之前的 id)`，再 `endHitStatuses`。
- `beginTurn`（`turn.ts`）：每回合發作的迴圈，資料寫了 `turn_start` 數字或 `on_turn_start` 的都進來；數字發作完之後，帶著的人沒退出、戰鬥沒結束、身上還有這個 id 時 `run.statusTrigger(u, id, 'turn_start')`；之後才是 `once` 的到期。迴圈開始時的那一份才發作（發作裡新給的下一次才做）。失去回合也照做。

## 4. 共用的反應旗標

- 核心 `BattleRun`：`get reacting(): boolean`、`reaction<T>(fn: () => T): T`（計數，可以疊；丟錯也還原）。不是戰鬥狀態，不存檔。
- `features/abilities/reactions.ts`：原本的 `WeakSet` 拿掉；`inReaction = (run) => run.reacting`；`fire` 與舊寫法 `legacy` 問 `run.reacting`；反應的 `do` 用 `run.reaction(() => run.effects(...))`。
- 狀態的 `on_attacked`、`on_hit_taken` 也用它；`on_turn_start` 不算反應。

## 5. 給的那一刻的數字

- `StatusOpts.n?: BattleEffectNumbers`。`applyStatus`：狀態帶著自己的效果（`on_end` 或三個觸發）時，把 `o.n` 的有限數 `tier`、`grade`、`spent` 記成 `BattleStatus.n`；其他狀態不記（存檔形狀不變）。疊層時換成這一次的（沒給就拿掉）；`used` 在疊層時留著、整筆換新時不留。
- 效果 `status`（`combat/ops.ts`）給 `n: ctx.n`；技能的舊寫法 `meat.apply`（`abilities/battle.ts`）給 `{ tier: tierIn(u, ab.path) }`。
- `run.statusEffects(holder, st, list, more?)`：`n` 預設是 `st.n`（沒有是 `{}`）；`more` 多收 `user`。

## 6. 併進來的四件

- **GDD1-4 (b)**：`perStackOf(rule)` ＝ `per_stack` 有寫照寫；沒寫時 `stacks_max` 大於 1 而且 `until` 不在 `STATUS_UNTILS_ONCE`。`stackMult` 的型別多收 `until`。
- **GDD1-7 (c)**：核心 `statusSelectorPhrase(content, sels)`：種類 →「任何一種控制或減益類的狀態」（和原本一樣）；`tag:<字>` → 資料裡帶著那個記號的狀態名，依資料順序、不重複（「恍惚或恐懼」），沒有人帶 →「帶 <字> 記號的狀態」；兩種都有用「或」接。`abilities/conditions.ts` 的 `statusKindBlock` 改成「<誰>要帶著<statusSelectorPhrase>才能用。」。
- **GDD5-4**：`TRIGGER_ON` 多 `hp_below`；`TriggerDef.pct?`；`TRIGGER_WHO.hp_below = ['self', 'near']`。格式：`pct` 只有 `hp_below` 能寫（「meat.trigger.pct 只有 hp_below 用（生命第一次低於上限的百分之幾；hp_half 就是 50）」）、1～99 的整數（「meat.trigger.pct 要是 1～99 的整數（生命第一次低於上限的百分之幾）」）。執行：`hp_half` 當成 `hp_below` 的 `pct` 50；場上用到的門檻由大到小，每個門檻每個人第一次低於（`now × 100 < max × pct`，50 用 `isWounded`）時記號、觸發一次；記號 50 是原本的 `uses.hp_half`，其他是 `uses.hp_below_<pct>`。`ability.json` 的 `trigger.on` 加 `hp_below`、多 `pct`，例子多一筆 `sk_demo_re6`。
- **UIF-1 (a)**：`features/abilities/index.ts` 的 `export { adminCap, adminLeft, cooldownOf, usesOf } from './use'`。

## 7. 欄位表

- `schemas/battle_status.json`：`on_turn_start`、`on_attacked`、`on_hit_taken`（`$ref: cpp:effects`、`minItems: 1`、dialect `battle`）、`charges`（integer 1～9）；例子多三筆：反擊架式 `riposte`（`on_attacked` 的 `attack who: attacker`、`charges: 1`）、荊棘 `thorns`（`stacks_max: 3`、`on_hit_taken` 的 `damage who: attacker`、`charges: 3`）、持續回復 `mending`（`on_turn_start` 的 `heal 1d4+tier`）。例子只在欄位表，不是資料。
- `schemas/ability.json`：見第 6 節。

## 8. 跟著改的既有測試（M7-red-sweep RS2）

- `engine/tests/features/M7-DD1.test.ts`「2466」：`statusKindBlock(run, f, 'tag:mind', '敵・保全')` 從「敵・保全要帶著任何一種mind類的狀態才能用。」改成「敵・保全要帶著恍惚或恐懼才能用。」（GDD1-7 (c)）。

其餘既有測試不必改：沒有寫新欄位的狀態行為、存檔形狀、拍子與骰序都不變；`hp_half` 的記號沿用 `uses.hp_half`；反應旗標的行為不變。

## 9. 不變式（2470～2481）

見 dev/invariants.md「M7-DD2」一節。DD1 那一節的 2457、2466 加註了 DD2 的改動。

## 10. 文件

- COMBAT_SYSTEM 第 4 節：「狀態自己帶的效果」一段；層數那一句改成「用一次就掉的預設不乘」。
- SKILLS 1.8（效果清單「狀態也可以自己帶效果」；新的一段「狀態自己帶的效果」，含反應的 `hp_below`）、1.9（「狀態自己帶的效果」的格價，暫定）。
- CORE_RULES 7.4：表下那一句多指到狀態自己帶的效果。
- DATA 第 2 節：反應的表多 `hp_below`、`pct` 的說明；DD1 那一段的 `per_stack` 預設；新的「M7-DD2 加的」一段。

## 完成筆記

2026-12-05 完成（cpp-architect）。ADR 0049；不變式 2470～2481；驗收 `engine/tests/features/M7-DD2.test.ts` 24 條全過。

**改了什麼**
- 核心 `battle/rules.ts`：`BattleStatusRule`、`BattleStatusEntry` 的四個欄位與 `validate`、`battleStatusContentProblems` 查三個觸發、`statusRuleOf` 照抄；`STATUS_CHARGES_MAX`、`STATUS_UNTILS_ONCE`、`STATUS_TRIGGERS`、`StatusTriggerOn`、`statusTriggerList`、`statusSelectorPhrase`；`perStackOf`、`stackMult` 讀 `until`。
- 核心 `battle/run.ts`：`StatusOpts.n`；`reacting`、`reaction`；`applyStatus` 記 `n`、留 `used`；`statusEffects` 收 `user`、預設 `n`；新的 `statusTrigger`（公開）與 `statusReact`（私有）；`attack` 與 `damage` 呼叫；`numbersOf`。`battle/turn.ts`：`beginTurn` 做 `on_turn_start`。`types/battle.ts`：`BattleStatus.used`、`n`。`state/coreChanges.ts`：`battleProblems` 查 `used`、`n`。
- abilities：`reactions.ts`（核心旗標；`hp_below` 與 `pct`）、`format.ts`（`pct`、`TRIGGER_WHO.hp_below`）、`types.ts`（`TRIGGER_ON`、`TriggerDef.pct`）、`conditions.ts`（`statusKindBlock` 用 `statusSelectorPhrase`）、`battle.ts`（`meat.apply` 給 `n`）、`index.ts`（匯出 `cooldownOf`）。combat：`ops.ts`（效果 `status` 給 `n`）。
- 欄位表：第 7 節。文件：第 10 節；DECISIONS 一行。

**驗證**：`npx tsc --noEmit` 無錯；`python3 tools/docs/check.py` 0 個問題。相關測試（引用狀態、反應、`hp_half`、`status_kind`、`beginTurn` 的 features、whitebox、boundary、probe 測試 126 個檔，加上 `tests/core`、`tests/data`、`tests/smoke`、`tests/repro`）256 個檔、7406 條，7405 條過；紅 1：`tests/smoke/m5-layers.test.ts` 的 B043（`ui/src/stores/engine.ts` 從 `@engine/data/schemas/params` import，是 `ui/` 正在進行的改動，和這張無關）。`tests/studio`、`tests/shell` 23 個檔、646 條全過。用突變確認過：拿掉 `statusReact` 的 `run.reacting` 檢查，2474、2476 三條會紅。

**和設計時不一樣的地方**
- AUDIT 的 `charges` 寫「觸發幾次就拿掉」；做成「每一層觸發幾次就用掉一層」（`stacks_max` 1 時就是「觸發幾次就拿掉」；ADR 0049 第四節）。
- 每次觸發多記一拍「某某的X發動。」（AUDIT 沒寫；紀錄與介面要看得到為什麼多了一擊）。
- `on_hit_taken` 只算敵人打的（和反應一樣）；DD3 的 `next_hit_taken` 算任何一筆扣到的傷害（問題 GDD2-1）。
- `n` 只記在帶著效果的狀態上（避免改動其他狀態的存檔形狀與既有測試）。
- GDD5-4 做成新的 `on: 'hp_below'`，`hp_half` 不收 `pct`（`hp_half` 收 `pct: 30` 會名不符實）。
- GDD1-6 的「施法者倒下時爆開」沒有做（AUDIT 的 DD2 範圍沒有；問題 GDD2-6）。

## 之後要接的

**資料（`engine/data`，cpp-data）與轉換器（`tools/import/`）**
- 現在沒有技能、敵人特徵的轉換程式（技能是手寫的 `engine/data`），不必改程式。寫技能與敵人時照下面對應（AUDIT-dd2 第 5 節歸 DD2 的缺口）：
  - 「被攻擊時反擊（一次）」→ 戰鬥狀態 `{ on_attacked: [{ op: 'attack', who: 'attacker' }], charges: 1 }`，技能用 `status` 給自己或隊友。
  - 「被打到時反彈 N 點傷害」→ `{ on_hit_taken: [{ op: 'damage', who: 'attacker', amount: N }] }`。
  - 「每回合回 N 點生命」→ `{ on_turn_start: [{ op: 'heal', amount: N }] }`（公式可以用 `tier`：照給的人的樹階）。
  - 「下次被打時……」→ `until: 'next_hit_taken'` 加 `on_hit_taken`（先做效果、再用掉）。
  - 「擋 N 次」→ `charges: N`；「每層擋一次、最多疊 3 層」→ `stacks_max: 3`、`charges: 1`。
  - 「生命第一次低於 X% 時」的反應 → `trigger { on: 'hp_below', pct: X }`。
- 正式的狀態列（反擊架式、荊棘、持續回復……）由寫技能內容的工單加進 `battle_statuses.json`；欄位表的例子 `riposte`、`thorns`、`mending` 可以照抄。
- GDD1-1 (a) 的後續小單（cpp-feature）：快駭的持續傷害（`hack.dot`）改成一個帶 `on_turn_start` 的戰鬥狀態（給的人做效果，公式照 `n`），一併解 GDD5-3 的 `dot`。

**介面（`ui/`，cpp-ui；不改 `ui/src/stores/engine.ts`）**
- 冷卻：`ui/src/lib/battleView.ts` 的 `cooldownOfUnit` 改用引擎的 `cooldownOf`（`import { cooldownOf } from '@engine/src/features/abilities'`），不要自己讀 `uses` 的 `cd:`、`cd_skip:` 鍵（UIF-1 (a)）。
- 紀錄的新拍子：`tag: 'status'` 而 `data.trigger` 有值的是「發動」（不是狀態上身），不要當成新給的狀態；`data.charges` 是這一層還剩幾次。回合開始每回合都會有一拍「回春發動」，可以和緊接的效果那一拍併成一行。
- 狀態的小牌子：寫了 `charges` 的狀態可以顯示還能發動幾次（`charges − (used ?? 0)`，`charges` 從狀態資料讀）。
- 技能說明（`skillView.ts`）：`hp_below` 的反應寫「生命第一次低於 X% 時」（`pct` 沒寫是 50）。技能灰掉的原因句已經在引擎改好（`statusKindBlock`）；介面若自己組句子，改用核心的 `statusSelectorPhrase`。

## 問題

- **GDD2-1：`on_hit_taken` 只算敵人打的。** 前因：AUDIT 寫「被命中而且受了傷之後」；DD3 的 `next_hit_taken` 算任何一筆扣到生命或感載的傷害（效果、場地也算）。後果：「受到任何傷害時回血」寫不出來（陷阱、場地、自己人誤傷不觸發）；同一個狀態寫了 `until: next_hit_taken` 與 `on_hit_taken` 的，被場地打到時會被用掉、卻沒有發動。選項：(a) 照現在；(b) 任何一筆都觸發，沒有攻擊的人時 `who: attacker` 那一筆略過；(c) 另外加一個 `on_hurt`。**建議** (a)：荊棘、反擊都要有打的人，和技能的反應一致；真的有「任何傷害」的內容再做 (c)。
- **GDD2-2：反擊不看射程與近戰距離。** 前因：效果 `attack` 本來就不看射程與近戰距離，也不另外檢查彈匣（`run.attack` 只把彈匣扣到 0 為止）；狀態的觸發不花行動點。後果：拿刀的人被第 4 格的狙擊手打，反擊代幣照樣砍得到。選項：(a) 照現在（反擊是代幣的能力）；(b) 效果 `attack` 在反應裡（`run.reacting`）照武器的射程與近戰距離、彈匣檢查，不合就記一拍「打不到」略過；(c) 交給資料寫條件。**建議** (b)：一張 cpp-feature 小單，改 `combat/ops.ts` 的 `attackOp`，技能的反應一起受惠。
- **GDD2-3：同一擊可能同時用掉兩次。** 前因：同一個狀態同時寫了 `on_attacked` 與 `on_hit_taken`，一擊打中會各發動一次、`used` 加兩次。選項：(a) 照現在；(b) 一擊最多算一次。**建議** (a)：寫資料的人挑一個觸發就好；要改再加一個「這一擊已經算過」的記號。
- **GDD2-4：擋槍時反擊照樣發動。** 前因：`on_attacked` 在擋槍（`redirect`）之前；技能的反應把這一擊轉給無人機時，被攻擊的人的反擊還是會打。選項：(a) 照現在（他確實被攻擊了）；(b) 改到擋槍之後，轉走了就不發動。**建議** (a)：「被攻擊時」照字面；要「真的被打到才反擊」寫 `on_hit_taken`。
- **GDD2-5：功能直接給的狀態不帶數字。** 前因：只有效果 `status` 與技能的 `meat.apply` 記 `n`；敵人的綁、無人機的標記、快駭等直接呼叫 `applyStatus` 的不帶。後果：那些狀態若之後寫了效果，公式裡的 `tier` 是 0。**建議**：等內容真的需要時，由那個功能在呼叫時帶 `n`（一行）。
- **GDD2-6：施法者倒下時爆開（GDD1-6 的後續）沒有做。** 前因：總指揮交代「若 AUDIT 的 DD2 範圍有」；DD2 的範圍只有三個觸發與 `charges`，第 5 節也沒有這類技能內容。選項：(a) 等內容要再做（ADR 0049 第七節寫了做法：`on_giver_out`，`leave` 拿掉之前先記下、`out` 發完再觸發）；(b) 現在就加。**建議** (a)。
- **GDD2-7：每回合一拍「發動」會讓紀錄變長。** 前因：持續回復每回合記「回春發動」再記回復。選項：(a) 照現在，介面把兩拍併成一行；(b) `on_turn_start` 不記「發動」那一拍。**建議** (a)：紀錄要看得到效果從哪裡來（反擊尤其需要），併行交給介面。
- **GDD2-8：格價是暫定的。** 前因：SKILLS 1.9 暫定「效果的格數 × 最多發動幾次（`charges` × 層數；沒寫的照持續回合數，整場算 3 次）；反擊一次＝一次普通攻擊」。後果：整場的荊棘、持續回復可能偏便宜。**建議**：先這樣寫，`tools/balance` 加「反擊代幣、荊棘、持續回復」一組模擬之後再定（和 GDD1-8 一起）。

## 總指揮審定 GDD2-1～8（2026-12-05）

- GDD2-1：(a) 照現在；真有內容再加 `on_hurt`。
- GDD2-2：(b) 反應裡的 `attack` 照武器射程、近戰距離、彈匣檢查，不合記「打不到」略過；併進 DD4。
- GDD2-3：(a)。GDD2-4：(a)。
- GDD2-5：內容需要時由那個功能帶 `n`。
- GDD2-6：(a) 等內容要；做法照 ADR 0049 第七節。
- GDD2-7：(a) 介面把兩拍併成一行（UI-FIX-2）。
- GDD2-8：和 GDD1-8 一起，`tools/balance` 加模擬後再定。
- 介面要接的五項（cooldownOf、發動那一拍、剩餘次數、`hp_below` 說明、`statusSelectorPhrase`）＋ DD1 的介面項 ＋ smoke B043（`stores/engine.ts` 引用 `@engine/data/schemas/params` 違反分層）交 UI-FIX-2。
- GDD1-1（感載持續傷害改戰鬥狀態）與 GDD5-3 併進 DD4。
