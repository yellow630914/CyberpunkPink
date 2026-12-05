# M7-DD4（代幣操作：登錄表 `k.battle.tokens`、驅散涵蓋技能 buff、偷取、反轉、引爆；感載的持續傷害改成戰鬥狀態；反應裡的攻擊看距離與彈匣；併 GDD1-1 (a)、GDD5-3、GDD2-2 (b)；總指揮 2026-12-05）

- 交給：cpp-architect（自己設計並實作；**不改 `ui/`**；介面與資料要接的列在文末「之後要接的」）
- 目標：單位身上「一段時間的東西」——核心的戰鬥狀態與技能的 buff——都是「代幣」，在核心的登錄表登記；驅散（`unstatus`、`cleanse`）、偷取（`steal`）、反轉（`flip`）、條件「帶著某一類」都問這張表，功能之間不互相 import。引爆（`detonate`）把持續傷害剩下的量一次結算。
- 併進來的（總指揮 2026-12-05）：
  1. GDD1-1 (a)：快駭的持續型（`hack.dot`，原本記在 `unit.ext.hack.dot`）改成核心的戰鬥狀態 `load_dot`，照 AR2 最多疊 3 層；`dot` 選擇子、驅散、免疫、引爆都看得到它。
  2. GDD5-3：技能的條件「帶著某一類」（`statusKindBlock`）與 `unstatus` 改問登錄表（技能 buff 照它的 `kind` 算）。
  3. GDD2-2 (b)：反應裡的效果 `attack` 照近戰距離與彈匣檢查（射程是軟的、不擋），打不到記一拍略過。
- 來由（都已審定）：`dev/work/AUDIT-dd2.md` 第 3 節 DD4 的規格、AR2（持續傷害疊 3 層）、AR3（buff 反轉取負號、偷取整筆搬）、第 5 節「驅散對方增益、偷走、反轉、引爆歸 DD4」；`dev/work/ref-dd2-mechanics.md`；`dev/work/M7-DD1.md`、`M7-DD2.md`、`M7-DD5.md` 的後續與審定；`dev/work/M7-red-sweep.md` RS2。
- 原則：L6 的功能之間只透過登錄表與掛鉤互相用到（dev/project.md）；現實與內海同一套（MIGRATION 第 5 節）：全部做在核心的戰鬥與 combat、abilities、hack 三個功能。
- 規格出處：COMBAT_SYSTEM 第 4 節「代幣操作」；SKILLS 1.8、1.9 節；CORE_RULES 7.4 節；DATA 第 2 節「M7-DD4 加的」；NETRUNNING 第 2 節（迴圈）；新的 dev/adr/0051。
- 可以改的路徑：`engine/src/core/battle/{tokens,registry,rules,run,turn,index}.ts`、`engine/src/core/kernel.ts`、`engine/src/core/types/battle.ts`、`engine/src/core/state/coreChanges.ts`；功能 `combat/{ops,attack}.ts`、`abilities/{mods,types,conditions}.ts`、`hack/ops.ts`；`engine/data/schemas/params/battle/*.json` 與 `params/index.ts`；`engine/data/rules/abilities.json`（迴圈的說明一句）；`engine/tests/**`；`docs/systems/{COMBAT_SYSTEM,SKILLS,CORE_RULES,DATA,NETRUNNING}.md`、`docs/content/SKILL_TREES.md`（迴圈一句）；`dev/**`；`docs/log/DECISIONS.md`。
- 不可以做的事：改 `ui/`（UI-FIX-2 在改）；動 M7-engine-G 的範圍（`features/events`、`features/stream` 類、`core/conditions`）與夜課的 `features/scene`；在 `battle_statuses.json` 加內容、替現有 buff 補 `kind`（cpp-data）；寫舊存檔的遷移；commit、stash、開 PR。
- 同時進行的工單：M7-engine-G（另一位架構師）、夜課技能的後續（`features/scene`）、UI-FIX-2（`ui/`）；其他代理在動 `docs/log/DECISIONS.md`、`dev/invariants.md`、`dev/work/*`。同檔只做小塊的編輯、不整檔覆蓋。
- 驗收測試：`engine/tests/features/M7-DD4.test.ts`（不變式 2482～2494）。
- 只跑：這個測試檔、引用狀態、buff、反應、快駭、`unstatus`、`cleanse`、`status_kind`、`beginTurn` 的 features 測試，`tests/{core,whitebox,data,repro,probe,boundary,smoke,studio,shell}`；`npx tsc --noEmit`；`python3 tools/docs/check.py` 0 個問題。

## 1. 代幣登錄表（核心 `battle/tokens.ts`、`battle/registry.ts`）

```ts
interface BattleToken {
  source: string            // 來源的 id：'status'（核心）、'buff'（abilities）
  id: string                // 來源裡的 id；同一個人身上同一個來源不重複
  name: string
  kind: BattleStatusKind    // control | debuff | buff | wound | mark
  tags: readonly string[]   // 選擇子 tag:<字>
  stacks: number            // 1 以上
  dot: boolean              // 算不算持續傷害
  by?: string               // 給的人
  flipTo?: string           // 反轉之後的名字；沒有就是反轉不了
}
interface BattleTokenSource {
  list(content: ContentRegistry, unit: BattleUnit): BattleToken[]
  remove(run: BattleRun, unit: BattleUnit, id: string, o: { layers?: number; quiet?: boolean }): boolean  // 自己記「結束了」（quiet 不記）；不做 on_end；回傳有沒有拿掉
  take(run: BattleRun, from: BattleUnit, to: BattleUnit, id: string): boolean                            // 搬不過去回傳 false、原本的留著；不記「偷走」
  flip?(run: BattleRun, unit: BattleUnit, id: string, by: BattleUnit): boolean                           // 不記「反轉」；回傳有沒有反轉
}
```

- `k.battle.tokens(id, owner, def)`：登記；同一個 id 再登記丟錯「代幣的來源重複登記：<id>（已經由 <owner> 登記）」。`k.battle.tokensOf(content, unit)`：照登記的順序、每個來源照身上的順序。`getTokenSource(id)`、`tokenSourceIds()`。
- 核心的戰鬥狀態是 `STATUS_TOKENS = 'status'`（`statusTokens`），`createKernel` 在核心的戰鬥行動之後馬上登記，所以永遠是第一個。abilities 在 `registerMods` 登記 `BUFF_TOKENS = 'buff'`。
- 小工具：`tokenMatches(tok, sel)`（和 `statusIs` 同一套：五種 `kind`、`dot`、`tag:<字>`）、`findToken(run, unit, id)`（照登錄表的順序第一個）、`removeToken(run, unit, tok, layers?)`、`stealToken(run, from, to, tok)`、`flipToken(run, unit, tok, by)`、`detonateStatus(run, unit, id, { pct?, by? })`、`statusTurnsLeft(run, st)`、`DETONATE_OPEN_TURNS`。
- 拍子：偷取「X 偷走了 Y 的Z（N 層）。」（`tag: 'status'`，`data { target, from, token, source, stolen: true, stacks?, status? }`；一層不寫括號）；反轉「某某的X被反轉成Y。」（`tag: 'status'`，`data { target, token, source, flipped, by }`），由核心記，來源不再記。

## 2. 戰鬥狀態這個來源（`statusTokens`）

- `list`：每一筆 `{ source: 'status', id, name: rule.name, kind: rule.kind, tags: rule.tags ?? [], stacks: stacksOf(s), dot: statusIs(rule, s, 'dot'), by: s.by, flipTo }`；`flipTo` 是 `statusOppositeOf(content, id)` 那一種的名字。
- `statusOppositeOf(content, id)`（`rules.ts`）：自己寫了 `opposite` 而且那一種存在就是它；沒寫找資料裡 `opposite` 寫了自己的第一個；都沒有是 `undefined`。
- `remove`：`run.removeStatus(unit, id, { layers, quiet })`（不做 `on_end`）。
- `take`：做的人吃不吃（`statusImmunity(rule, to.tags, { turnStart, dose })`）不吃回傳 false；吃的話從原本的人身上安靜地拿掉，`applyStatus(to, id, { by: to, stacks, data, turnStart, n, dose, quiet: true })`（不擲豁免；時間照資料重算；相反的狀態照抵、首領的控制保護照算），回傳 true。
- `flip`：安靜地拿掉，`applyStatus(unit, 相反的, { by, stacks, quiet: true })`；相反的被免疫擋下照記「不吃」，原本的照樣沒了。

## 3. 技能 buff 這個來源（abilities `mods.ts`）

- 效果 `buff` 多 `kind`（`BATTLE_STATUS_KINDS` 之一；`buffProblems`：「kind：「X」不是狀態的種類（可以寫：control、debuff、buff、wound、mark）」）；存的時候 `buff` 不寫。`UnitBuff` 多 `kind?`、`span?`（給的時候的 `turns`）、`flipped?: true`。
- `list`：`{ source: 'buff', id, name, kind: b.kind ?? 'buff', tags: [], stacks: 1, dot: false, by: b.by, flipTo }`；有 `mods` 的才有 `flipTo`（「反」＋名字；已經反轉的是拿掉「反」）。
- `remove`：拿掉整筆（buff 沒有層數），記「某某的X結束了。」（`tag: 'status.end'`，`data { target, buff }`）；`quiet` 不記；不做 `on_end`。
- `take`：做的人退出、是替身，或綁機體的（`hull`）而做的人沒有機體，回傳 false；不然整筆搬，`by`、`of` 換成做的人，`turns = span ?? turns`，`skip` 照 `skipsOwnTurnEnd(to, to)` 重算；同 id 的蓋掉。
- `flip`：名字加或拿掉「反」、`flipped` 開或關、`kind` 的 `buff`↔`debuff` 互換（變回 `buff` 時拿掉 `kind`）；`valueOf` 最後看 `flipped` 取負號。`on_end`、`mask`、`hull`、`by` 不動。

## 4. 驅散（combat `ops.ts`）

- `unstatus { status }`：`findToken` → `removeToken(…, stacks)`；`unstatus { kinds, count?, stacks? }`：照 `tokensOf` 的順序挑 `tokenMatches` 任何一個選擇子的，解 `count`（沒寫 1）個。
- `cleanse { status }`：同 `unstatus { status }`（戰鬥狀態優先、沒有再找 buff）；`cleanse { by }` 照舊走 `run.cleanse`（只看戰鬥狀態）。
- 參數表 `unstatus.json`、`cleanse.json` 的說明加「技能給的 buff 也解得掉」。

## 5. 偷取 `steal { kinds?, count? }`

- 做的人是 `user`、目標是 `target`；自己、退出的、替身（`stand`）不做。沒寫 `kinds` 是 `['buff']`；`count` 沒寫 1。照 `tokensOf(target)` 的順序挑對到的，每個 `stealToken`；`take` 回傳 false 的跳過、不算數。`last.ok` 是偷到沒有。
- 格式：`kinds` 每一個是狀態的選擇子（`statusSelectorProblem`）；`count` 是公式。

## 6. 反轉 `flip { kinds?, count? }`

- 只挑有 `flipTo` 的；`kinds` 沒寫任何一種都行；`count` 沒寫 1。每個 `flipToken(run, target, tok, user)`。`last.ok`。

## 7. 引爆 `detonate { status? | kinds?, pct? }`

- `statusTurnsLeft(run, st)`：`once` → 1；`until.on` 是 `turn_start`、`turn_end` → `max(1, until.turns)`；`round_end` → `until.round − 現在的輪 + 1`（至少 1）；其餘（`battle_end`、`next_*`）→ `DETONATE_OPEN_TURNS`（3）。
- `detonateStatus(run, unit, id, { pct = 100, by })`：不是持續傷害（`statusIs(rule, s, 'dot')`）、退出的、戰鬥分出結果回傳 `null`。`mult = stackMult(rule, s)`、`turns = statusTurnsLeft`；生命 `round((max(0, −turn_start.hp) × mult × turns + d6 × (hp_dice × mult × turns)) × pct / 100)`；感載 exact `round(turn_start.load × mult × turns × pct / 100)`；`dose` 擲 `mult × turns` 次（每次四捨五入、負的當 0）再乘 `pct`。先 `removeStatus(quiet)`，記「某某身上的X（N 層）被引爆了。」（`tag: 'status.end'`，`data { target, status, detonate: true, pct, turns, by? }`），扣生命（「某某 X（引爆）：生命 −N。」，`tag: 'damage'`；扣到 0 `setOut(unit, 'down', by)`），再加感載（exact 那一份與 `dose` 那一份，`label` 是「X引爆」，歸給 `by`）。回傳 `{ hp, load, turns }`。
- 效果：`status` 與 `kinds` 只能寫一個（「status、kinds：只能寫一個（status 是引爆那一個狀態，kinds 是引爆每一個對到的持續傷害）」）；沒寫 `status` 引爆每一個對到 `kinds`（沒寫 `['dot']`）而且算持續傷害的。`last.ok`、`last.dealt`（生命加起來）、`last.downed`。

## 8. 感載持續傷害 `load_dot`（GDD1-1 (a)）

- `BattleStatus.dose?: { load: number | string; tags?: string[]; label?: string }`；`battleProblems` 擋壞掉的（「units.<id>：statuses[i] 的 dose 要是 { load：數字或公式, tags?：字串陣列, label?：字串 }」）。
- `DEFAULT_STATUSES.load_dot`（`LOAD_DOT`）：「感載持續傷害」、`kind: debuff`、`until: own_turn_start`、3 回合、`stacksMax: 3`。
- `applyStatus` 的 `StatusOpts.dose`：給了就換成新的（`tags` 複製），沒給留著原本的；有 `dose` 才記 `n`；免疫看 `dose`（`statusIs(…, 'dot')` 有 `dose` 就是 true）。
- `run.statusDose(holder, st)`：每層擲一次 `amount({ run, user: 給的人 ?? 帶著的人, n, unit: 帶著的人 }, dose.load)`（四捨五入、負的當 0）加起來；給的人在這一場就 `withActing(給的人, dose.tags, () => addLoad(holder, v, 給的人, { label }))`，不在就沒有歸屬；`label` 是 `dose.label ?? rule.name`。
- `beginTurn`：迴圈多收有 `dose` 的；數字的發作之後、`on_turn_start` 之前做 `statusDose`（帶著的人沒退出、戰鬥沒結束、這一筆還在身上）。
- `hack.dot`：沒有橋的照舊無效；`turns = max(1, turns)`；`applyStatus(u, LOAD_DOT, { by: user, turns, n: ctx.n, quiet: true, dose: { load: e.amount, tags: 行動標籤, label: 招式名 } })`；記「某某：迴圈（感載持續傷害 N 層），之後 T 個回合開始時各受一次感載。」（一層不寫括號；`tag: 'status'`，`data { target, status: 'load_dot', hack, turns, by, stacks? }`）。被免疫擋下時只有「不吃」那一拍。拿掉 `ext.hack.dot`、hack 的 `turn.start` 與 `revive` 處理。
- 迴圈的說明（`abilities.json`、SKILL_TREES）改成「同一個目標身上的持續型快駭最多疊 3 層（每層各擲一次；再掛一次時間重算）。」

## 9. 反應裡的攻擊（GDD2-2 (b)）

- `reachBlock(u, t, w, spend?)`（combat `attack.ts`）：任何一個不在場上「不在場上」；近戰武器距離不是 1「近戰只能打近身」；要花彈藥（`spend` 沒給或大於 0）而彈匣空了「卡彈了」或「彈匣空了」；不然 `null`。射程不看。
- `attackOp`：算出 `spent` 之後，`run.reacting` 時問 `reachBlock(user, target, w, spend === 'all' ? undefined : spent)`；有原因就記「X 打不到 Y（原因）。」（**沒有 tag**，`data { attacker, target, weapon, unreachable, reaction: true }`），`last = { hit: false, crit: false, downed: false, dealt: 0, aborted: true }`，結束。

## 10. 參數表與文件

- 新的參數表 `engine/data/schemas/params/battle/{steal,flip,detonate}.json`（`params/index.ts` 照檔名排序加進 `PARAM_TABLES`）；`buff.json` 多 `kind`；`unstatus.json`、`cleanse.json`、`hack.dot.json` 改說明。
- 文件：COMBAT_SYSTEM 第 4 節「代幣操作」與層數一句；SKILLS 1.8（效果清單後的說明）、1.9（格價）；CORE_RULES 7.4（三列）；DATA 第 2 節「M7-DD4 加的」；NETRUNNING 第 2 節迴圈一句；DECISIONS 一行。

## 跟著改的既有測試

加了戰鬥 op（`steal`、`flip`、`detonate`）、預設狀態（`load_dot`）、把快駭的持續型搬進戰鬥狀態，下面這些照新的行為改（RS2）：

| 測試 | 改了什麼 |
|---|---|
| `engine/tests/features/M1b-ops.test.ts` | 效果清單逐字相等：加 `steal`、`flip`、`detonate`，標題改「三十二個 op」 |
| `engine/tests/features/M7-DD1.test.ts`「2454」 | `DEFAULT_STATUSES` 只有 `load_dot` 寫 `stacksMax`（3） |
| `engine/tests/features/M1b-hack.test.ts` | 持續型改看 `load_dot` 狀態、用 `beginTurn` 跳（`tickTurns`：意志 6 讓感載不自然消退）；「同一個目標同時只能掛一個」換成「疊到 3 層」；沒有橋的也看 `statuses` 是空的；存檔複本看 `load_dot` |
| `engine/tests/whitebox/hack-m1b.whitebox.test.ts` | `hack.dot` 的兩條改看 `load_dot`（層數 2、`dose`、「迴圈乙（感載持續傷害 2 層）」、給的人） |
| `engine/tests/features/B015-lost-turn-hack-summons-timers.test.ts` | 剩下幾回合改讀 `load_dot` 的 `until.turns` |
| `engine/tests/features/M1b-review-features.test.ts` W013 | 用 `applyStatus(load_dot)`，倒下後被救起來清掉 |
| `engine/tests/features/M3-skill-net-a.test.ts` | 迴圈改用 `beginTurn` 與狀態 |
| `engine/tests/features/M7-skill-netrunner-meat.test.ts` | 迴圈改用 `beginTurn`（意志 6） |
| `engine/tests/features/M7-skill-keys.test.ts` K13「謝謝招待」 | 迴圈每回合跳改用 `beginTurn`（`turn.start` 掛點不再跳） |
| `engine/tests/fixtures/skills/netrunner.ts` | 迴圈的說明一句 |

## 完成筆記

2026-12-05 完成（cpp-architect）。ADR 0051；不變式 2482～2494；驗收 `engine/tests/features/M7-DD4.test.ts` 21 條全過。

**改了什麼**
- 核心：新的 `battle/tokens.ts`（`BattleToken`、`BattleTokenSource`、`statusTokens`、`tokenMatches`、`findToken`、`removeToken`、`stealToken`、`flipToken`、`statusTurnsLeft`、`detonateStatus`、`DETONATE_OPEN_TURNS`）；`registry.ts`（`tokens`、`tokensOf`、`getTokenSource`、`tokenSourceIds`）；`kernel.ts` 登記 `status`；`rules.ts`（`statusOppositeOf`、`LOAD_DOT` 與預設狀態、`statusIs`／`statusImmunity` 看 `dose`）；`run.ts`（`StatusOpts.dose`、`statusDose`）；`turn.ts`（`beginTurn` 做 `dose`）；`types/battle.ts`（`BattleStatus.dose`）；`state/coreChanges.ts`（查 `dose`）。
- combat：`ops.ts`（`unstatus`、`cleanse` 走登錄表；新的 `steal`、`flip`、`detonate`；`attack` 在反應裡問 `reachBlock`）、`attack.ts`（`reachBlock`）。abilities：`types.ts`（`UnitBuff.kind`、`span`、`flipped`）、`mods.ts`（`buff` 的 `kind`、`span`；`valueOf` 看 `flipped`；`buffTokens` 登記）、`conditions.ts`（`statusKindBlock` 問登錄表）。hack：`ops.ts`（`hack.dot` 給 `load_dot`；拿掉 `ext.hack.dot` 與兩個掛點）。
- 參數表、文件：第 10 節。

**驗證**：`npx tsc --noEmit` 無錯；`python3 tools/docs/check.py` 0 個問題。引用狀態、buff、反應、快駭、`unstatus`、`status_kind` 的 features 與相關測試 54 個檔 2397 條（紅 1：K13 謝謝招待，照第「跟著改的既有測試」改好，23 條全過）；其餘有戰鬥的 features 60 個檔 2050 條全過；`tests/data` 32 個檔 609 條全過（`detonate.json` 的 `status`、`kinds` 補 `onlyWhen` 之後）；`tests/{core,whitebox,repro,probe,boundary}` 177 個檔 3805 條，紅 11：10 條是同時有別的代理在跑測試造成的逾時（單獨重跑 4 個檔 135 條全過），1 條是 `tests/core/battle-m1-followups.test.ts` 的「input.pick 的鍵都有宣告」抓到 `features/scene/play.ts：pick.their_part`（夜課代理正在改的，和這張無關）；`tests/{smoke,studio,shell}` 60 個檔 1106 條全過。

**和設計時不一樣的地方**
- AUDIT 寫 `k.battle.tokens(owner, { list, remove, take })`；做成 `tokens(id, owner, def)`：一個功能可能登記好幾個來源，代幣要帶來源的 id（`source`），重複登記才查得到。
- 多一個 `flip`（選填）：反轉的規則每個來源不一樣（戰鬥狀態照 `opposite`、buff 取負號），放在來源自己。
- 偷取戰鬥狀態先看做的人吃不吃，不吃的不搬（AUDIT 沒寫；不然原本的人白白少了增益，做的人什麼也沒拿到）。
- 感載持續傷害沒有照 DD2 的建議寫成 `on_turn_start`，改成每一筆帶 `dose`（ADR 0051 第四節：公式每一招不同、`dot` 要推得出來、過載要帶施放時的標籤）。
- 「打不到」那一拍沒有 tag（不加 `BATTLE_EVENTS`；問題 GDD4-8）。

## 之後要接的

**介面（`ui/`，cpp-ui；UI-FIX-2 之後）**
- **身上的代幣**：`ui/src/lib/battleView.ts` 的狀態小牌子可以改從 `k.battle.tokensOf(k.content, unit)` 拿（戰鬥狀態與技能 buff 一起；`kind` 決定顏色、`stacks` 層數、`dot` 持續傷害的記號、`flipTo` 可以放在提示「可被反轉成Y」）。敵方隱藏照舊讀 `Game.battleShown()` 的複本。
- **`load_dot` 的名字**：它不在內容裡（核心的預設狀態），`nameOf('battle_status', 'load_dot')` 拿不到；名字改用 `statusRuleOf(content, id).name`（核心的 fallback）或代幣的 `name`。小牌子可以加副標 `dose.label`（哪一招），層數最多 3。
- **反轉的 buff**：名字前面有「反」、`UnitBuff.flipped` 是 true、`kind` 是 `debuff`（原本是增益）；顏色照 `kind`。
- **紀錄的新拍子**：偷取（`tag: 'status'`、`data.stolen`、`data.from` 是被偷的人）、反轉（`tag: 'status'`、`data.flipped` 是反轉之後的名字）——兩個都不是「新上身的狀態」，不要用上身的樣式；引爆（`tag: 'status.end'`、`data.detonate`，接著一拍 `tag: 'damage'`、`data.detonate` 的扣血）；打不到（**沒有 tag**、`data.unreachable` 是原因、`data.reaction: true`），畫成落空的反擊。快駭的持續型那一拍 `data.status: 'load_dot'`、`data.stacks`。
- **發作的順序**：感載的持續傷害現在在「輪到某某」那一拍之前跳（和流血、燃燒一起），介面若依「輪到」切段，這一拍屬於新的回合。

**資料（`engine/data`，cpp-data）**
- 現有技能裡給敵人的負面 `buff`（減命中、減迴避、易傷類）補 `kind: "debuff"`，驅散減益與「帶著減益」的條件才看得到（問題 GDD4-1）。
- 想被反轉的戰鬥狀態補 `opposite`（兩邊寫一邊就夠）；沒寫的反轉不了。
- 寫技能時：「驅散對方的增益」→ `{ op: 'unstatus', kinds: ['buff'], count: N }`；「駭走增益」→ `{ op: 'steal' }`；「改寫」→ `{ op: 'flip', kinds: ['buff'] }`；「引爆持續傷害」→ `{ op: 'detonate', pct: 50 }`；只解持續型快駭 → `{ op: 'unstatus', status: 'load_dot' }`。

## 問題

- **GDD4-1：給敵人的負面 buff 沒有標 `kind`。** 前因：效果 `buff` 的 `kind` 沒寫是 `buff`；現有資料裡給敵人的 buff（減命中、易傷類）都沒寫。後果：`unstatus { kinds: ['debuff'] }`（淨化隊友）解不到它們、反而 `unstatus { kinds: ['buff'] }`（驅散敵人的增益）會把它們當增益拿掉；條件「帶著減益」看不到。選項：(a) cpp-data 逐條補 `kind: "debuff"`；(b) 引擎推：沒寫 `kind` 時，做的人和目標不同一方就當 `debuff`（寫了照寫的）；(c) 照現在。**建議** (b)：一行（`mods.ts` 的 `buff` 存 `kind` 時），之後的資料不必記得寫；少數「給敵人的增益」（例：魅惑類）明寫 `kind: "buff"`。
- **GDD4-2：快駭的持續型現在看免疫。** 前因：以前 `hack.dot` 不經過狀態，`immune:` 擋不到；現在是 `load_dot`，`immune:dot`、`immune:debuff`、`immune:load_dot` 都擋得下（被擋時只記「不吃」）。後果：帶「不吃持續傷害」的敵人也不吃迴圈。選項：(a) 照現在；(b) `load_dot` 不看 `immune:dot`（只看 `immune:load_dot`）。**建議** (a)：迴圈本來就是持續傷害，規則一致；要「只防流血不防迴圈」的寫 `immune:bleed`。
- **GDD4-3：反轉的 buff 留著 `on_end`、面具與給的人。** 前因：AR3 只定「修正取負號」。後果：反轉一個「到期時回 RAM」的 buff，到期照樣回給原本的人；給的人照舊是原本的人（時間照他的回合數）。選項：(a) 照現在；(b) 反轉時拿掉 `on_end`；(c) 給的人換成做反轉的人。**建議** (a)：只動修正最好預期；真有內容需要再加 (b)。
- **GDD4-4：偷到的戰鬥狀態時間照資料重算。** 前因：戰鬥狀態沒有存「給的時候寫了幾回合」（buff 有 `span`）。後果：效果 `status` 寫了 `turns: 1` 給的狀態，被偷之後變成資料預設的回合數。選項：(a) 照現在；(b) `BattleStatus` 也記 `span`（只在效果寫了 `turns` 時記）。**建議** (a)：現在的資料多半照預設；有內容靠 `turns` 時再做 (b)。
- **GDD4-5：只有反應裡的攻擊看距離與彈匣。** 前因：GDD2-2 (b) 只說反應；`on_turn_start` 的效果、主動技能的「多一次攻擊」照舊不檢查。後果：回合開始的效果拿刀攻擊第 3 格的人照樣打得到。選項：(a) 照現在（主動的由行動的條件擋）；(b) 只要不是行動本身的攻擊（效果裡的 `attack`）都檢查。**建議** (a)：主動技能已經有目標的條件；回合開始的攻擊目前沒有內容。
- **GDD4-6：疊上去時公式換成新的。** 前因：一筆 `load_dot` 只有一個 `dose`。後果：先掛現實欄的迴圈（1d6＋1）、再掛內海欄（2d6），兩層都擲 2d6。選項：(a) 照現在；(b) 每一層各記自己的 `dose`。**建議** (a)：同一場很少兩欄混用，簡單好懂。
- **GDD4-7：偷到身上的減益歸給做的人。** 前因：偷取把給的人換成做的人（buff 要這樣才照他的回合數）。後果：用 `steal { kinds: ['dot'] }` 把隊友的流血「吸」到自己身上時，流血算自己給自己的（擊倒不算敵人的）。選項：(a) 照現在；(b) 減益保留原本的給的人。**建議** (a)：現在沒有吸減益的內容；有了再看。
- **GDD4-8：「打不到」那一拍沒有 tag。** 前因：`BATTLE_EVENTS` 是封閉清單，加一個要動直播、聲音、成就。後果：介面要靠 `data.unreachable` 分辨。選項：(a) 照現在；(b) 加一個 `attack.unreachable`。**建議** (a)：和「取消的攻擊」一樣不帶 tag；真的要音效時再加。
- **GDD4-9：引爆「到戰鬥結束」的狀態算 3 回合。** 前因：流血這類整場的沒有剩下的回合。選項：(a) 3（`DETONATE_OPEN_TURNS`，和 SKILLS 1.9「整場的算 3 次」一致）；(b) 不能引爆。**建議** (a)，和 GDD1-8、GDD2-8 一起等 `tools/balance` 的模擬。
- **GDD4-10：格價是暫定的。** 前因：CORE_RULES 7.4 的三列（解除＝那個代幣、偷取與反轉 ×2、引爆 4 點＝1 格）照 AUDIT 暫定。**建議**：和 GDD1-8、GDD2-8 一起，`tools/balance` 加「驅散、偷取、引爆」一組模擬後再定。
- **GDD4-11：感載持續傷害的公式現在照帶著的人。** 前因：`dose` 的公式裡 `unit` 是帶著的人（以前是施法者）；現在的迴圈只寫骰子，沒影響。後果：之後寫「目標感載上限的 10%」會照目標算。**建議**：照現在（持續傷害本來就是看身上的人），記在 DATA 第 2 節。
- **GDD4-12：戰鬥中的舊存檔裡的迴圈不再跳。** 前因：`ext.hack.dot` 不再讀，照專案規則不寫遷移。後果：只有在戰鬥中存檔、身上正掛著迴圈的才會少幾下。**建議**：照現在（不寫遷移）。

## 總指揮審定（2026-12-05）
- GDD4-1：(b) 沒寫 `kind` 時，做的人與目標不同一方就當 `debuff`。交 M7-DD7 順手做。
- GDD4-2～8、GDD4-11、GDD4-12：照現在。
- GDD4-9、GDD4-10：併進平衡模擬（與 GDD1-8、GDD2-8、GDD5-7 一起）。
- GDD2-2 的射程：照這次的「射程軟、不擋」，DD2 審定原文同步改寫。
- 回報裡的紅燈 `pick.their_part`：總指揮修了。成人場景的 `input.pick` 是 PartPick（ADR 0050），不是戰鬥 picks；`tests/core/battle-m1-followups.test.ts` 的掃描跳過 features/scene，41 條全過。
- ui 的五項交 UI-BATTLE-TOKEN-1。
