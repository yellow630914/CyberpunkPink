# ADR 0051：代幣登錄表放核心、buff 由 abilities 登記、偷取時間重算、反轉照相反與取負號、引爆照剩下的回合、感載持續傷害是核心狀態帶 dose、反應裡的攻擊看距離與彈匣

日期：2026-12-05　狀態：**已實作**（[M7-DD4](../work/M7-DD4.md)；不變式 2482～2494）。

## 背景

AUDIT-dd2 的 DD4：驅散要打得到技能的 buff，還要偷取、反轉、引爆（暗黑地牢 II 的代幣操作；`dev/work/ref-dd2-mechanics.md`）。技能內容的缺口「驅散對方增益、偷走、反轉、引爆」歸到這裡（AUDIT-dd2 第 5 節）。AR3 已經定了做法：核心加「代幣來源」登錄表，戰鬥狀態與技能的 buff 兩套都登記，資料不動。

總指揮另外併進三件：
- GDD1-1 (a)：快駭的持續型（`hack.dot`，原本記在 `unit.ext.hack.dot`、一個目標一筆、後來的蓋掉）改成戰鬥狀態，照 AR2 疊 3 層。
- GDD5-3：「帶著某一類」（`statusKindBlock`）與 `unstatus` 改問登錄表。
- GDD2-2 (b)：反應裡的 `attack` 照武器的近戰距離與彈匣檢查，打不到記一拍略過。

原則：L6 的功能之間只透過登錄表與掛鉤互相用到（dev/project.md）；現實與內海是同一套戰鬥（MIGRATION 第 5 節）。

## 一、代幣登錄表放核心

**選項**：
- (a) 核心的 `BattleRegistry` 多一張「代幣來源」表，每個來源給 `list`、`remove`、`take`（會反轉的再給 `flip`），核心的戰鬥狀態是內建的第一個來源。
- (b) 把 buff 併進戰鬥狀態：buff 的條件、光環、每回合次數都要搬進核心，動到 44 處資料（AR3 ①）。
- (c) combat 直接讀 `ext.abilities.buffs`：功能互相讀資料，違反分層。

**決定**：(a)。

**後果**：
- `k.battle.tokens(id, owner, def)` 登記（重複丟錯）、`tokensOf(content, unit)` 列出（照登記的順序：核心的 `status` 在 `createKernel` 最先登記，abilities 的 `buff` 其次；每個來源照身上的順序）、`getTokenSource`、`tokenSourceIds`。名字照 AUDIT 的 `k.battle.tokens`。
- 一個代幣（`BattleToken`）是 `{ source, id, name, kind, tags, stacks, dot, by?, flipTo? }`；選擇子用 `tokenMatches`（和 `statusIs` 同一套：`kind`、`dot`、`tag:<字>`）。`flipTo` 是反轉之後的名字，沒有就是反轉不了，介面也能直接顯示。
- 第三個來源（例：之後的「標記」或功能自己的計時物）只要登記，驅散、偷取、反轉、條件就一起涵蓋，不必改 combat 或 abilities。
- 拍子的分工：來源的 `remove` 記自己的「結束了」；「偷走了」「被反轉成」由核心的 `stealToken`、`flipToken` 記，文字一致。
- 同一個 id 兩個來源都有時（戰鬥狀態 `x` 與 buff `x`），`unstatus { status }`、`cleanse { status }` 先解戰鬥狀態（照登記的順序第一個；`findToken`）。

## 二、技能的 buff 當成代幣

- `kind`：效果 `buff` 多一個 `kind`（五種，沒寫是 `buff`），資料可以把「給敵人的負面 buff」標成 `debuff`；現有 44 處資料不改。
- `remove`：拿掉、記「某某的X結束了。」，**不做 `on_end`**（被拿掉不是到期，和戰鬥狀態的 `removeStatus` 一致）。
- `take`（偷取）：整筆搬到做的人身上，給的人（`by`）與數回合的人（`of`）都換成他；時間照給的時候的回合數重算——`UnitBuff` 多存 `span`（給的時候的 `turns`），沒有 `span` 的舊 buff 照現在剩的；他在自己的回合裡偷到的 `own_turn_end` 這一回合的結束不算（`skip`，同核心的規則）；樹階（`tier`）照原本的（給的那一刻的數字跟著 buff 走，和戰鬥狀態的 `n` 一樣）。綁機體的（`hull: true`）做的人沒有機體就搬不過去、原本的留著。
- `flip`（AR3）：每一筆修正取負號（`valueOf` 最後乘 −1）、名字前加「反」、增益與減益互換；再反轉一次還原（拿掉「反」、拿掉 `flipped`）。沒有修正的 buff（只有 `on_end` 或面具）反轉不了。`on_end`、面具（`mask`）、`hull` 照留（問題 GDD4-3）。
- `list` 的 buff 一律一層、沒有記號、不算持續傷害。

## 三、戰鬥狀態的偷取與反轉

- 偷取：先看做的人吃不吃（`statusImmunity`，含這一筆的 `dose`），不吃就不搬、原本的留著；吃的話從原本的人身上拿掉（不做 `on_end`），照一般的規則給做的人（不擲豁免；相反的狀態照樣抵；首領的控制保護照算），層數、`data`、`turnStart`、`n`、`dose` 照搬，給的人是做的人，時間照資料重算（效果 `status` 當初寫的 `turns` 不保留；問題 GDD4-4）。
- 反轉：狀態的相反是自己寫的 `opposite`，沒寫的話找資料裡 `opposite` 寫了自己的（兩邊寫一邊就夠，DD1；`statusOppositeOf`）。拿掉自己、給相反的那一種同樣的層數，給的人是做反轉的人，不擲豁免；相反的那一種被免疫擋下，原本的照樣沒了（「反轉」本身成功，只是對方不吃）。沒有相反的不動（AUDIT）。
- 偷取預設只偷 `buff` 類；反轉預設挑任何反轉得了的。兩個都有 `count`（沒寫 1）與 `kinds`。

## 四、感載的持續傷害是核心的狀態，量帶在那一筆（dose）

**選項**：
- (a) 核心預設狀態 `load_dot`，每一筆帶自己的公式 `BattleStatus.dose = { load, tags?, label? }`；`beginTurn` 在數字的發作之後擲（`run.statusDose`）。
- (b) 照 DD2 的建議用 `on_turn_start: [{ op: 'load', ... }]`：狀態的效果是資料，公式寫死在狀態上，迴圈的現實欄（1d6＋1）與內海欄（2d6）要兩個狀態；`dot` 推不出來（核心看不懂功能的 op）；`withActing` 的標籤（謝謝招待要的 `hack:neural`）帶不進去。
- (c) 給的時候先擲好、記成 `turnStart.load`：每回合不再擲骰（現在的資料與測試是每次發作時擲），而且 `turnStart.load` 是 exact、沒有歸屬。
- (d) 功能自己先載入一筆 `battle_status`：會讓資料測試的「條數」「來源只有 rules 或 base」紅掉。

**決定**：(a)。

**後果**：
- `DEFAULT_STATUSES.load_dot`：「感載持續傷害」、減益、到自己的回合開始、3 回合、最多疊 3 層（AR2）。資料寫了同一個 id 的照資料。
- `hack.dot` 給 `load_dot`：`dose.load` 是那一招的公式、`dose.tags` 是施放時的行動標籤、`dose.label` 是招式名；時間是 `turns`（至少 1）；`n` 照給的那一刻（樹階）。再掛一次（同一招或別招）多一層、時間重算、公式與名字換成新的。紀錄寫「某某：迴圈（感載持續傷害 2 層），之後 3 個回合開始時各受一次感載。」。
- 每回合：每層擲一次公式（每次四捨五入、負的當 0）加起來；做的人是給的人（已經退出的也算，歸屬照舊），用 `dose.tags` 包著加感載，所以他讓人過載時 `overload` 的 `tags` 還是 `hack:neural`；照帶著的人的敏感度換算（不是 exact）；給的人不在這一場就沒有歸屬。
- 時間的倒數改成戰鬥狀態的（`until.turns`），存在 `unit.statuses`；`ext.hack.dot`、hack 的 `turn.start` 與 `revive` 處理都拿掉（核心的 `revive` 本來就清空 `statuses`）。
- 順序：原本在 `turn.start` 掛點（「輪到某某」那一拍之後）跳，現在在 `beginTurn` 的狀態迴圈裡跳（「輪到」之前），和流血、燃燒同一刻。失去回合也照跳（B015 的要求不變）。
- 自然得到：解除（`unstatus { kinds: ['dot'] }`）、免疫（`immune:dot`、`immune:load_dot`、`immune:debuff`）、引爆、條件「帶著持續傷害」、`statusIs(…, 'dot')`。以前 `hack.dot` 不看免疫，現在看（問題 GDD4-2）。
- `dose` 只有感載。要「每筆不同公式的扣血」時照同一個形狀加 `hp`（小）。

## 五、引爆

- 量：剩下的「每回合的量 × 層數（照層數乘的）× 剩下的回合」乘 `pct`%（沒寫 100），四捨五入。生命是 `turn_start.hp`（負的那一份）與 `hp_dice` 顆 d6（一次擲完）；感載是 `turn_start.load`（exact）與 `dose`（每層每回合擲一次，照敏感度）。
- 剩下的回合（`statusTurnsLeft`）：`once` 是 1；到某人的回合開始或結束是 `until.turns`；到第幾輪結束是那一輪減現在加一；到戰鬥結束、到下一次某件事的算 `DETONATE_OPEN_TURNS`（3，暫定；流血是整場的）。
- 結算：先拿掉狀態（不做 `on_end`：引爆不是自然到期），記「某某身上的X（N 層）被引爆了。」，再扣生命（直接扣、不看護甲與百分比，和每回合的發作一樣；扣到 0 倒下，擊倒算做的人的），再加感載（歸給做的人）。
- 效果 `detonate { status? | kinds?, pct? }`：沒寫 `status` 引爆每一個對到 `kinds`（沒寫 `['dot']`）而且算持續傷害的；不是持續傷害的跳過。

## 六、反應裡的攻擊看近戰距離與彈匣（GDD2-2 (b)）

- 效果 `attack` 在 `run.reacting` 時（技能的反應、狀態的 `on_attacked`、`on_hit_taken`）先問 `reachBlock`：兩個人都要在場上；近戰武器要近身（距離 1）；要花彈藥的（`spend` 沒寫或大於 0）彈匣要有（卡彈時彈匣已經清空，原因另外說）。射程是軟的（遠了只是命中變差，COMBAT_SYSTEM 2.2 節），不擋。
- 打不到：記一拍「某某打不到某某（原因）。」，**不帶 tag**（不加新的 `BATTLE_EVENTS`，直播、聲音、成就不必跟著改；`data { attacker, target, weapon, unreachable, reaction: true }`），`last` 記成沒有發生的一擊（`aborted`），不扣彈匣、不擲骰、不發掛點。
- 不在反應裡的 `attack`（主動技能、回合開始的效果）照舊，由行動自己的條件擋（問題 GDD4-5）。

## 七、格價（暫定，CORE_RULES 7.4 節）

移除一個代幣＝那個代幣的價；偷取、反轉＝×2；引爆照「4 點傷害＝1 格」換算（剩下的量 × pct）。

## 沒有做的

- 介面：代幣的顯示（`tokensOf` 給得出來）、`flipTo`、「偷走」「反轉」「引爆」「打不到」的拍子分類、`load_dot` 的 `dose.label`——列在工單「之後要接的」（UI 代理）。
- 資料：現有 buff 哪些該標 `kind: 'debuff'`（cpp-data；問題 GDD4-1）。
- 舊存檔的遷移：不寫（dev/project.md）。舊存檔裡還在跑的 `ext.hack.dot` 讀回來就不再跳（戰鬥中存檔才會有）。
