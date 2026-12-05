# M7-DD1（戰鬥狀態的層數、疊滿換成另一種、自然到期的效果、相反的狀態、預設的豁免、記號、免疫；總指揮 2026-12-05）

- 交給：cpp-architect（自己設計並實作；**不改 `ui/`、`tools/import/`**；介面與轉換器要接的列在文末「之後要接的」）
- 目標：戰鬥狀態多七個旋鈕——最多疊幾層（`stacks_max`）與照層數乘（`per_stack`）、疊滿換成另一種（`on_max`）、自然到期時做的效果（`on_end`）、相反的狀態一層抵一層（`opposite`）、狀態自己的預設豁免（`save`）、給條件讀的記號（`tags`）；加上單位的免疫標籤（`immune:`）。效果 `status` 多 `stacks`、`turn_start`、`save: false`，`unstatus` 多 `stacks`。
- 來由（都已審定）：
  - `dev/work/AUDIT-dd2.md` 開頭審定（AR1 補 DD1～DD7；AR2：疊層預設 1，流血、燃燒、感載持續傷害先開 3 層）、第 3 節 DD1 的規格、第 1 節 M40（連段：DD1 之後記號可以帶層數）、M42（每次給的強度）、M74（敵人特徵給不了抗性與免疫）。
  - `dev/work/AUDIT-dd2.md` 第 5 節：技能內容裡寫的「疊層、可疊幾次、疊滿變成另一種、到期之後怎樣、某某不吃這個」歸 DD1。
  - `dev/work/M7-DD5.md` 第 6 節：DD5 留給 DD1 的接點（`statusMatches`、`statusSelectorProblem` 讀 `tags`）。
  - 排程：DD5 → **DD1** → DD2（同一人連做，同檔）。DD2 的接點寫在第 11 節。
- 原則：技能保留機制（dev/project.md「技能保留機制」）。缺的引擎能力補上，數字標暫定。現實與內海同一套（MIGRATION 第 5 節）：全部做在核心的戰鬥。
- 規格出處：COMBAT_SYSTEM 第 4、5、6 節；SKILLS 1.8、1.9 節；CORE_RULES 7.4 節；ENEMIES 第 5 節；DATA 第 1、2 節；新的 dev/adr/0048。
- 可以改的路徑：`engine/src/core/battle/{rules,run,turn,registry}.ts`、`engine/src/core/types/battle.ts`、`engine/src/core/state/coreChanges.ts`、`engine/src/core/kernel.ts`；功能 `combat/ops.ts`（`status`、`unstatus` 兩個效果）、`abilities/conditions.ts`（灰掉原因句的名字一行）；`engine/data/rules/battle_statuses.json`（流血、燃燒）；`engine/data/schemas/{battle_status,ability,enemy_trait}.json`、`engine/data/schemas/params/battle/{status,unstatus}.json`；`engine/tests/**`；`docs/systems/{COMBAT_SYSTEM,SKILLS,CORE_RULES,DATA,ENEMIES}.md`；`dev/**`；`docs/log/DECISIONS.md`。
- 不可以做的事：改 `ui/`、`tools/import/`；DD2 的 `on_turn_start`、`on_attacked`、`on_hit_taken`、`charges` 與防連鎖的旗標；DD4 的代幣登錄表、偷取、反轉；把快駭的持續傷害（`hack.dot`）改成戰鬥狀態；寫舊存檔的遷移；commit、stash、開 PR。
- 同時進行的工單：其他代理在動 `docs/log/DECISIONS.md`、`docs/world/*`、`dev/work/*`。同檔只做小塊的編輯、不整檔覆蓋。
- 驗收測試：`engine/tests/features/M7-DD1.test.ts`（不變式 2454～2469）。
- 只跑：這個測試檔、`tests/features/M7-DD5.test.ts`、`tests/features/M7-DD3.test.ts`、`tests/core/battle-*.test.ts`、`tests/core/layers.test.ts`、`tests/data/schemas.test.ts`、`tests/data/M7-data-params*.test.ts`、`tests/data/M1*-data-rules.test.ts`、`tests/data/M3-data-rules.test.ts`、`tests/data/M4-data-rules.test.ts`、`tests/smoke/invariants-doc.test.ts`、`tests/repro/replay.test.ts`，以及引用 `applyStatus`、`battle_statuses`、流血、燃燒、熱能、`unstatus` 的 features、whitebox、boundary 測試；`npx tsc --noEmit`；`python3 tools/docs/check.py` 0 個問題。

## 1. `battle_status` 的新欄位

全部選填；沒寫的狀態照舊（42 個舊狀態只有流血、燃燒改了）。

| 欄位 | 值 | 說明 |
|---|---|---|
| `stacks_max` | 1～9 的整數（`STATUS_STACKS_MAX`） | 最多疊幾層；預設 1＝再得一次整筆換新、只重算時間（原本的行為） |
| `per_stack` | 布林 | `mods` 與 `turn_start` 照層數乘；沒寫時 `stacks_max` 2 以上就乘（`perStackOf`） |
| `on_max` | 狀態 id | 疊到上限時換成它；要和 `stacks_max` 2 以上一起寫、不能是自己 |
| `on_end` | 效果的陣列（至少一筆，每筆 `{ op, ... }`） | 自然到期時做；`who` 不能寫 `attacker`、`victim`（ready 查） |
| `opposite` | 狀態 id | 相反的狀態；不能是自己；兩邊寫一邊就夠 |
| `save` | `{ attr, skill?, dc, tags? }`，`dc` 1～40 的整數，不認得的鍵擋 | 預設的豁免 |
| `tags` | 小寫英文開頭的字的陣列（小寫英文、數字、底線，最多 40 字） | 給條件讀的記號；不能和五種 kind、`dot` 同名；不重複 |

- 載入時的格式檢查在 `registerBattleKinds`（`battle_status` 的 `validate`）；要等效果登錄完才查得到的放核心的 `battleStatusContentProblems(k)`，由 `readyFeatures`（兩種模式）在 `passiveContentProblems` 之後呼叫：`on_end` 過 `k.battle.effectProblems`、`who` 擋 `attacker`／`victim`、`on_max` 與 `opposite` 指的狀態要查得到（`statusRuleOf`：資料或核心預設的 `lose_turn`、`flash`）。訊息開頭「battle_status/<id>：」。
- `BattleStatusRule` 多 `stacksMax?`、`perStack?`、`onMax?`、`onEnd?`、`opposite?`、`save?`（`StatusSave`）、`tags?`；`statusRuleOf` 照抄（`stacks_max: 1` 不寫 `stacksMax`）。`DEFAULT_STATUSES` 不動。

## 2. 單位身上的一筆

- `BattleStatus` 多 `stacks?`（2 以上才寫）與 `turnStart?: { ap?, hp?, hpDice?, load? }`（這一筆自己的每回合強度，逐鍵蓋掉資料的）。
- 小工具（核心 `rules.ts`）：`stacksOf(s)`、`perStackOf(rule)`、`stackMult(rule, s)`、`statusTurnStart(rule, s)`。
- `battleProblems`：`statuses[i].stacks` 要是 1 以上的整數；`turnStart` 只收那四個鍵、值是整數。

## 3. `run.applyStatus` 的順序

1. 退出的人、替身給不上（照舊）。
2. 免疫（`!o.force`）：`statusImmunity(rule, target.tags, o.turnStart)` 對到就記一拍「某某不吃X。」（`tag: 'status'`，`data { target, status, blocked: true, immune: <標籤>, by? }`，`quiet` 也記），回傳 false。
3. 豁免（`!o.force`）：`o.save` 是 `'default'` 用資料的 `save`（沒寫不擲）、是物件照它擲、沒給不擲。擲法照原本效果 `status` 的：label 是基本功的名字（沒寫是屬性的名字）、控制類多帶 `resist_control`、`tags` 有 `persuade` 多帶 `resist_lure`、給的人不是自己時是 `other`。過了回傳 false。
4. 相反（`!o.force`）：身上任何一個和它相反的（`statusOpposes`：任何一邊的 `opposite` 寫了另一邊），照身上的順序一層抵一層；抵掉的記一拍 `status.end`（「某某的易傷被格擋抵掉了（ N 層（剩 M 層））。」，`data { target, status, left, cancel, stacks }`）。抵完沒剩回傳 false。
5. 首領的控制保護（照舊）。
6. 疊上去：`stacks_max` 1 的整筆換新（照舊，`data` 也換新）。大於 1 的：`stacks = min(上限, 原本的層數 + n)`（`n` 是 `o.stacks`，沒寫、0、非有限數當 1）、時間重算、`by` 換成這一次的、`data` 與 `turnStart` 逐鍵留絕對值大的、排到最後。
7. 疊滿：寫了 `on_max` 而且 `stacks` 到上限：記一拍「某某的X疊滿了（N 層）。」（`tag: 'status'`，`data { target, status, stacks, full: true, to, by? }`）→ 安靜地 `removeStatus` → `applyStatus(on_max, { by })`（照一般的規則，不擲豁免）→ 回傳 true。
8. 那一拍：`stacks_max` 1 的照舊「某某：X。」；大於 1 的「某某：X（N 層）。」，`data.stacks`。

`StatusOpts` 多 `stacks?`、`turnStart?`、`save?: StatusSave | 'default'`；`force` 跳過免疫、豁免、相反與首領的保護（過載的失去回合；閃斷也改成 `force`）。

## 4. 照層數乘

- `statusMod(rule, status, kind)` ＝（`status.data[kind]` ?? `rule.mods[kind]` ?? 0）× `stackMult(rule, status)`。
- `beginTurn` 的每回合發作：`t = statusTurnStart(rule, s)`、`mult = stackMult(rule, s)`；`ap`、`load`、`hp` 乘 `mult`，`hp_dice` 擲 `hpDice × mult` 顆。兩層以上的那一拍「某某 X（N 層）：生命 −M。」，`data.stacks`；一層的照舊（骰子顆數不變，骰序不變）。

## 5. 拿掉幾層、自然到期

- `run.removeStatus(target, id, quiet = false, layers?)`：`layers` 小於層數就減（剩 1 層拿掉 `stacks`）、記一拍「某某的X少了 N 層（剩 M 層）。」（`status.end`，`data { target, status, left }`）；不少於層數整個拿掉（照舊的那一拍）；0 以下回傳 false；沒給整個拿掉。這是「被拿掉」，不做 `on_end`。
- 新的 `run.expireStatus(target, id, quiet = false, layers?)`：自然到期的唯一出口。拿掉的方式同 `removeStatus`；整個拿掉了、帶著的人沒退出、戰鬥沒分出結果，做 `on_end`（`run.statusEffects`）。
- 改走 `expireStatus` 的地方：`tickStatuses`（整疊）、`endRound` 的 `round_end`（整疊）、`once` 發作完（整疊）、失去回合用掉的（一層）、`endAttackStatuses`（一層）、`endHitStatuses`（一層）、過載的 `next_overload`（一層）。
- `tickStatuses`、`endRound` 先數完再一個一個到期（`on_end` 新給的狀態不在同一次被數到）。
- 照舊走 `removeStatus`（不做 `on_end`）：`cleanse`、效果 `unstatus`、`cleanse`、相反抵掉、疊滿換掉、`leave` 拿掉「時鐘看離場的人」的狀態、整筆換新。

## 6. `run.statusEffects`（狀態做效果的共用入口）

`statusEffects(holder, st, list, more?)`：做的人是給的人（`st.by` 還在場上），不在了就是帶著的人；`target` 是 `{ unit: holder.id }`；`source { kind: 'status', id, name }`（`BattleEffectSource.kind` 多 `status`）；`n` 是 `{}`；`more` 可以補 `attacker`、`victim`、`last`、`n`、`pick`。戰鬥分出結果之後、一層套一層超過 `STATUS_EFFECT_DEPTH`（4）層的不做（回傳 undefined）。

## 7. 選擇子與免疫

- 選擇子多 `tag:<字>`（`STATUS_TAG_PREFIX`）：`statusMatches` 的第三種（`rule.tags` 有那個字）；光寫字不算。`statusSelectorProblem` 收字形對的 `tag:<字>`（不查有沒有狀態宣告過：載入時看不到別的種類），原因句改成「「X」不是狀態的種類（可以寫：control、debuff、buff、wound、mark、dot，或 tag:<狀態的 tags 裡的字>）」。
- `statusIs(rule, s, sel)`：同 `statusMatches`，`dot` 照這一筆的 `turnStart` 判斷；`unitStatusesOf` 與 `unstatus` 改用它。
- `statusSelectorName(sel)`：種類用 `STATUS_KIND_NAMES`，`tag:mind` 是 `mind`；`abilities/conditions.ts` 的 `statusKindBlock` 用它。
- 免疫：單位標籤 `immune:<狀態 id>` 或 `immune:<選擇子>`（`IMMUNE_PREFIX`；`statusImmunity`）。來源是敵人特徵的 `tags` 與被動效果的 `{ unit_tag }`，不必新欄位。

## 8. 效果 `status`、`unstatus`

- `status`：豁免的擲法搬到核心（第 3 節第 3 步）；`save` 沒寫給 `'default'`、`false` 不給、物件照它擲（`dc` 用 `qty` 算好）。新鍵 `stacks`（數字或公式，至少 1）、`turn_start { ap?, hp?, hp_dice?, load? }`（數字或公式，給的那一刻算好 → `StatusOpts.turnStart`）。格式：`save: (v) => v === false ? null : SAVE(v)`、`stacks: F`、`turn_start: shape({ ap: F, hp: F, hp_dice: F, load: F })`。
- `unstatus`：新鍵 `stacks`（每一個對到的狀態拿掉幾層；沒寫整個拿掉）；`kinds` 的格式改用 `statusSelectorProblem`。
- 傷害類型的 `on_hit` 給 `save: 'default'`。其他程式直接呼叫 `applyStatus` 的不給（掃射、壓制自己擲過豁免）。

## 9. 資料與欄位表

- `battle_statuses.json`：`bleeding`、`burning` 加 `stacks_max: 3`，說明寫到「每層」「最多 3 層」。
- `schemas/battle_status.json`：七個新欄位（`on_max`、`opposite` 的 `x-cpp.ref` 是 `battle_status`；`on_end` 是 `cpp:effects`、dialect `battle`；`save` 的 `required`、`additionalProperties: false`）、`turn_start` 補 `load` 並改正四個說明；例子補流血、燃燒的 `stacks_max`，加恍惚（`on_max`、`save`、`tags`）、格擋（`opposite`、`per_stack: false`）、重擊暈眩（`on_end`）、殘留電流（`turn_start.load`）。
- `params/battle/status.json`：`stacks`、`turn_start`、`save` 改成 `oneOf`（物件或 `false`）；兩個新例子。`params/battle/unstatus.json`：`stacks`；`kinds.items` 改成 `oneOf`（六個字的 `enum`，或 `^tag:` 的字形）；兩個新例子。
- `ability.json` 的 `needs.status_kind`、`when.other_status_kind` 說明補 `tag:<字>`；`enemy_trait.json` 的 `tags` 說明補 `immune:`。

## 10. 跟著改的既有測試（M7-red-sweep RS2）

- `engine/tests/features/M7-DD5.test.ts`「2446」：`statusSelectorProblem('poison')` 的原因句逐字相等，多「，或 tag:<狀態的 tags 裡的字>」。

其餘既有測試不必改：一層的狀態行為、拍子與骰序都不變；用到資料流血、燃燒的測試都只給一次。

## 11. 給 DD2 的接點

- 狀態做效果一律走 `run.statusEffects`（`more` 帶 `attacker`、`victim`）；`on_turn_start` 在 `beginTurn` 的每回合發作那一段呼叫，`on_attacked` 聽 `attack.before`，`on_hit_taken` 聽 `damage.taken`（DD3 的掛點）。
- `charges` 用完走 `run.expireStatus`（`on_end` 自然接上）；或者把 `charges` 做成層數（`stacks`）＋「觸發一次掉一層」，和 `next_hit_taken` 同一條路。
- 防連鎖的旗標是 DD2 自己的（`STATUS_EFFECT_DEPTH` 只是保險）。
- 公式的 `tier` 在狀態效果裡是 0：要照給的人的階算，`BattleStatus` 多記 `n`，`statusEffects` 讀它。
- 新欄位的格式在 `battle_status` 的 `validate` 加；要等效果登錄完的檢查加進 `battleStatusContentProblems`。
- DD5 的 GDD5-4（反應的 `trigger.pct`）也歸 DD2。

## 12. 不變式（2454～2469）

見 dev/invariants.md「M7-DD1」一節。

## 13. 文件

- COMBAT_SYSTEM 第 4 節：「狀態的層數、疊滿、到期、相反與免疫」一段；第 5 節熱能那一列（再燒一次多一層）；第 6 節軀幹那一列（流血每層、最多 3 層）。
- SKILLS 1.8（效果清單：給幾層、這一次的強度、只解掉幾層；連段的記號帶層數；「狀態的層數……」一段）、1.9（疊層的格價，暫定）。
- CORE_RULES 7.4：免疫一個狀態、一整類的格價（暫定）；疊層的折算指到 SKILLS 1.9。
- ENEMIES 第 5 節：老兵寫 `immune:suppressed`；「不吃某個狀態」的寫法。
- DATA 第 2 節：「M7-DD1 加的」一段；DD5 那一段的「之後也收 tags」改成指到這裡。

## 完成筆記

2026-12-05 完成（cpp-architect）。ADR 0048；不變式 2454～2469；驗收 `engine/tests/features/M7-DD1.test.ts` 28 條全過。

**改了什麼**
- 核心 `battle/rules.ts`：`BattleStatusRule` 七個欄位、`StatusSave`、`StatusTurnStart`、`STATUS_STACKS_MAX`、`STATUS_TAG_PREFIX`、`IMMUNE_PREFIX`、`STATUS_EFFECT_DEPTH`、`stacksOf`、`perStackOf`、`stackMult`、`statusTurnStart`、`statusSelectorName`、`statusIs`、`statusImmunity`、`statusOpposes`、`battleStatusContentProblems`；`statusMatches` 讀 `tags`；`statusSelectorProblem` 收 `tag:<字>`；`unitStatusesOf` 用 `statusIs`；`BattleStatusEntry` 七個鍵與 `validate`；`statusRuleOf` 照抄；`statusMod` 乘層數。
- 核心 `types/battle.ts`：`BattleStatus.stacks`、`turnStart`。`battle/registry.ts`：`BattleEffectSource.kind` 多 `status`。`battle/run.ts`：`StatusOpts` 三個鍵；`applyStatus` 改寫（第 3 節）；`statusSave`、`cancelOpposite`（私有）；`removeStatus` 多 `layers`；新的 `expireStatus`、`statusEffects`；`endAttackStatuses`、`endHitStatuses`、過載的 `next_overload` 改走 `expireStatus`（一層）；傷害類型的 `on_hit` 給 `save: 'default'`；閃斷加 `force`；`strongerEach`。`battle/turn.ts`：`tickStatuses`、`endRound` 先數完再到期；每回合發作照層數乘與這一筆的強度；`once`、失去回合走 `expireStatus`。`state/coreChanges.ts`：`battleProblems` 查 `stacks`、`turnStart`。`kernel.ts`：`readyFeatures` 呼叫 `battleStatusContentProblems`。
- combat `ops.ts`：`status`（豁免交給核心、`stacks`、`turn_start`、`save: false`）、`unstatus`（`stacks`、`kinds` 走 `statusSelectorProblem`、比對走 `statusIs`）。abilities `conditions.ts`：`statusKindBlock` 的名字用 `statusSelectorName`。
- 資料與欄位表：第 9 節。
- 既有測試跟著改：第 10 節。
- 文件：第 13 節；DECISIONS 一行。

**驗證**：`npx tsc --noEmit` 無錯；`python3 tools/docs/check.py` 0 個問題。相關測試（本檔、`M7-DD5`、`M7-DD3`、`tests/core` 的戰鬥、`tests/data` 的規則與欄位表、`M7-data-params*`、`tests/smoke`、`tests/repro/replay`，與引用狀態、流血、燃燒、熱能、`unstatus` 的 features、whitebox、boundary、probe 測試）122 個檔、4007 條全過。

**和設計時不一樣的地方**
- AUDIT 寫的 `data.turn_start` 改成效果的新鍵 `turn_start`：`data` 是「名字 → 數字」、蓋的是 `mods`（ADR 0048 第一節）。
- 記號當選擇子寫 `tag:<字>`，不是光寫字：載入時查不到別的種類，光寫字會讓種類寫錯也擋不到（ADR 0048 第三節；問題 GDD1-2）。
- AR2 的「感載的持續傷害先開 3 層」沒做：那是內海快駭的 `hack.dot`（功能 `hack` 記在 `ext`，同一個人只有一筆、後來的蓋掉），不是戰鬥狀態（問題 GDD1-1）。
- `leave` 拿掉「時鐘看離場的人」的狀態不算自然到期，不做 `on_end`（問題 GDD1-6）。
- GDD3-2 提過的 `hit_track`（記被打了幾次的軌）沒有加：沒有內容要它。

## 之後要接的

**轉換器（`tools/import/`，cpp-data）**
- 現在沒有技能與敵人特徵的轉換（技能是手寫的 `engine/data`，`enemy_trait` 沒有資料）；不必改程式。寫技能、敵人特徵、招牌行動時照下面對應（AUDIT-dd2 第 5 節歸到 DD1 的缺口）：
  - 「可疊 N 層」→ 狀態的 `stacks_max: N`；「每層 …」→ 照層數乘（預設）；「疊滿變成 …」→ `on_max`；「到期時 …」「結束後 …」→ `on_end`；「和 … 互相抵消」→ `opposite`；「（意志）DC N 豁免」寫在狀態上 → `save`；一招「給 2 層」→ 效果 `status { stacks: 2 }`；「這一招的流血每回合 −3」→ `status { turn_start: { hp: -3 } }`；「移除一層」→ `unstatus { stacks: 1 }`。
  - 「不吃壓制」「免疫控制」「不會燃燒」→ 特徵或被動效果的標籤 `immune:suppressed`、`immune:control`、`immune:burning`（ENEMIES 第 5 節老兵、第 8 節孤星連）。「不吃誘惑與勸降」不是戰鬥狀態，照舊用 `needs.no_tag` 與抵抗的標籤。
  - 新的記號（`tags`）用小寫英文，寫進狀態之前先查 `battle_statuses.json` 有沒有同義的；技能條件寫 `tag:<字>`。
- 世界編輯器（若有用 `x-cpp.ref` 的下拉）：`on_max`、`opposite` 的下拉要多核心預設的 `lose_turn`、`flash`（資料裡已經有 `lose_turn`、`flash` 兩列，現在不缺）。

**介面（`ui/`，cpp-ui；不改 `ui/src/stores/engine.ts`）**
- `ui/src/lib/battleView.ts`：`statuses` 現在只有名字；多帶 `stacks`（`u.statuses[i].stacks ?? 1`），狀態的小牌子兩層以上顯示「流血 ×2」。`BattleBoard.vue` 跟著畫。
- 戰鬥紀錄的新拍子（第 3、5 節）：`status` 的 `data.stacks`、`data.full`／`to`（疊滿）、`data.immune`（不吃）；`status.end` 的 `data.left`（還剩幾層，大於 0 時狀態沒有消失，不要拿掉小牌子）、`data.cancel`（被相反的抵掉）。依 `status.end` 拿掉小牌子的程式要看 `left`。
- 狀態的說明（`battle_status.desc`）已經寫了「每層」「最多 N 層」；滑過去的提示可以多一行「現在 N 層」。
- 技能的條件說明（`skillView.ts`）：選擇子用核心的 `statusSelectorName`（`tag:mind` 顯示 `mind`）。

## 問題

- **GDD1-1：感載的持續傷害沒有開 3 層。** 前因：AR2 寫「流血、燃燒、感載持續傷害先開 3 層」。流血、燃燒是戰鬥狀態，照做了；「感載的持續傷害」在引擎裡是內海快駭的 `hack.dot`（`features/hack` 記在 `u.ext.hack.dot`，一個目標只有一筆，後來的蓋掉；量是公式、照施放者的階），不是 `battle_status`，核心的層數管不到它。後果：內海的持續傷害照舊不疊，`unstatus { kinds: ['dot'] }` 也解不掉它（GDD5-3 同一件事）。選項：(a) 等 DD2 做好 `on_turn_start`，把 `hack.dot` 改成一個戰鬥狀態（給的人做效果，公式與歸屬照舊），自然就有層數、解除、免疫；(b) 在 `hack` 裡自己做層數；(c) 不疊。**建議** (a)，排在 DD2 之後的一張小單（cpp-feature），DD4 的代幣登錄表就不必特別處理它。
- **GDD1-2：記號寫錯擋不到。** 前因：選擇子 `tag:<字>` 在載入時只看字形（同一個包的狀態還沒寫進去，查不到）。後果：技能寫 `tag:mnd` 不會報錯，只是永遠不成立。選項：(a) 世界編輯器的下拉只列 `battle_statuses` 裡出現過的記號；(b) `check-pack`（IMP-8）多一條警告：條件裡的 `tag:<字>` 沒有任何狀態宣告；(c) 讓 abilities 在 ready 時再查一次。**建議** (a)＋(b)：不動載入的規則，作者在編輯器與檢查包時就看得到；(c) 要 abilities 走遍每個技能的條件，等真的有人踩到再做。
- **GDD1-3：疊滿換成的狀態被擋下時，原本的也沒了。** 前因：恍惚疊滿換成失去回合；目標免疫失去回合、或首領剛被控制過，失去回合給不上。後果：照現在的做法，恍惚三層也一起拿掉，玩家疊了三層什麼都沒得到（但會看到「疊滿了」與「不吃」兩拍）。選項：(a) 照現在；(b) 被擋下就留在上限（再疊只重算時間）；(c) 被擋下就退回上限減一。**建議** (a)：簡單、紀錄清楚，首領的控制保護本來就是「這一回合不行」；要 (b) 只改 `applyStatus` 的一段（看 `on_max` 那一次的回傳）。
- **GDD1-4：`per_stack` 的預設。** 前因：AUDIT 寫「`stacks_max` 大於 1 時預設乘」。格擋、蓄勢這類用一次就掉一層的，層數是「次數」，照預設會變成「兩層格擋 −100%」。後果：寫資料的人要記得寫 `per_stack: false`。選項：(a) 照 AUDIT；(b) `until` 是用一次就掉的（`next_attack`、`next_hit_taken`、`next_overload`）預設不乘；(c) 一律預設不乘。**建議** (b)：多一條規則，但少一類常見的寫錯；改的地方只有 `perStackOf`（多讀 `until`）。這張先照 AUDIT（a），等總指揮定。
- **GDD1-5：疊層時這一次的強度怎麼合。** 前因：M42「各招寫各的量」；同一個狀態被兩招以不同強度疊上去（強的流血 −4、弱的 −2）。後果：現在逐鍵留絕對值大的：弱的那一招只加層數、不把強度改弱。選項：(a) 留大的（現在）；(b) 後來的蓋掉；(c) 每一層記自己的強度（`BattleStatus` 變成層的陣列）。**建議** (a)：符合直覺（疊上去不會變弱），也不必改存檔形狀；(c) 要到真的有「每層不同」的內容再說。
- **GDD1-6：給的人離場而提早結束算不算到期。** 前因：「到給的人下一回合開始」這類狀態，給的人倒下時核心在 `leave` 裡直接拿掉（他不會再有回合）。後果：這時候不做 `on_end`；`on_end` 在 `leave` 的半途（還沒發 `out`、還沒補位）做效果容易連鎖出錯。選項：(a) 不做（現在）；(b) 記下來，等 `leave` 做完再補做；(c) 照做。**建議** (a)；有內容要「施法者倒下時爆開」的，DD2 用 `out` 掛點寫一個專用的效果，不經過 `on_end`。
- **GDD1-7：記號沒有中文名。** 前因：`tags` 是給條件讀的字；技能灰掉的原因句會寫「要帶著任何一種mind類的狀態才能用」。後果：玩家看到英文字。選項：(a) 規則表多一張小表（記號 → 中文名）；(b) 記號直接用中文（id 的規則要放寬）；(c) 灰掉的原因改寫成列出符合的狀態名（「要帶著恍惚或恐懼」）。**建議** (c)：不必新資料；`statusKindBlock` 遇到 `tag:` 時從內容找出有這個記號的狀態名列出來（abilities 一處，cpp-feature 的小單）。
- **GDD1-8：疊層與免疫的格價。** 前因：SKILLS 1.9、CORE_RULES 7.4 暫定「一次給 N 層 × N」「疊滿那一層照換成的狀態算」「到期的效果算一半」「免疫一個狀態算那個狀態的格數、一整類 4 格」。後果：沒有模擬過，恍惚三層換失去回合（前兩層 2＋2、最後一層 6）在一階的每場一次（3 格）根本放不下。**建議**：先這樣寫，平衡模擬（`tools/balance`）加「疊層的持續傷害、疊滿控制」兩組之後再定。

## 總指揮審定 GDD1-1～8（2026-12-05）

- GDD1-1：(a) DD2 做好 `on_turn_start` 後，感載持續傷害改成戰鬥狀態，開 cpp-feature 小單（排在 DD2 之後；一併解 GDD5-3 的 `dot`）。
- GDD1-2：(a)＋(b)：世界編輯器下拉只列出現過的記號（UI 小修）、`check-pack` 多一條警告（下一張資料單）。
- GDD1-3：(a) 照現在。
- GDD1-4：(b) `until` 是用一次就掉的那幾種時預設不乘；DD2 開頭先改 `perStackOf`。
- GDD1-5：(a) 留大的。
- GDD1-6：(a) 不做；施法者倒下時爆開由 DD2 用 `out` 掛點。
- GDD1-7：(c) 原因句列出有這個記號的狀態名；併進 DD2。
- GDD1-8：暫定；`tools/balance` 加兩組模擬後再定。
- 附帶提醒三條知悉。介面要接的（battleView、netView、BattleBoard、skillView、紀錄新拍子）排進下一批 UI 小修。
