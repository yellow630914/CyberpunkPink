# M7-DD7（護衛、嘲諷、潛行：戰鬥狀態的旗標與核心的目標規則；併 GDD4-1 (b)、UI-BATTLE-TOKEN-1 的 UT1 (b)、UT2 (b)、GNS-1 (a)；總指揮 2026-12-05）

- 交給：cpp-architect（自己設計並實作；**不改 `ui/`**；介面與資料要接的列在文末「之後要接的」）
- 目標：前排保護者、吸引火力、光學迷彩三種定位。參考暗黑地牢 II：三種都是代幣（戰鬥狀態），可以被驅散、偷走、反轉；技能保留機制，當平衡工具用。
- 併進來的（總指揮 2026-12-05）：
  1. GDD4-1 (b)：效果 `buff` 沒寫 `kind` 時，做的人和目標不同一方就當 `debuff`。
  2. UI-BATTLE-TOKEN-1 的 UT1 (b)：回合開始的發作拍帶 `data.turnStart: true`；UT2 (b)：`BattleToken.flipped?: true`。
  3. GNS-1 (a)：夜課「說悄悄話（日常）」——abilities 加 `on: 'scene_end'`，B 的暫時狀態加 `vs`，近況用 `npc_news`；做完夜課逐筆清單 45／45。
- 來由（都已審定）：`dev/work/AUDIT-dd2.md` 第 3 節 DD7 的規格、AR7（首領不受嘲諷）；`dev/work/M7-DD1.md`、`M7-DD2.md`、`M7-DD4.md`、`M7-DD5.md` 的總指揮審定；ADR 0046、0048、0049、0051；`dev/work/M7-night-skills.md` 的 GNS-1；`dev/work/UI-BATTLE-TOKEN-1.md` 的審定。
- 原則：L6 的功能之間只透過登錄表與掛鉤互相用到（dev/project.md）；現實與內海是同一套戰鬥（MIGRATION 第 5 節）：三種旗標與目標規則都在核心的戰鬥裡，兩個戰場、每一個功能的行動自動涵蓋。
- 規格出處：COMBAT_SYSTEM 第 4 節「護衛、嘲諷、潛行」；DATA 第 2 節「M7-DD7 加的」；SKILLS 1.8 節（buff 的 `kind`）、1.11 節「日常的觸發」；ENEMIES 4.1、4.5 節；EVENTS 2.4.1 節（「枕邊話」）；NPC_SYSTEM 9.1 節（近況）；新的 dev/adr/0055。
- 可以改的路徑：`engine/src/core/battle/*`、`engine/src/core/rules/passive.ts`、`engine/src/core/index.ts`；功能 `combat/{ops,throw}.ts`、`mech/{actions,traits}.ts`、`summons/auto.ts`、`enemies/overlays.ts`、`abilities/*`、`condition/*`、`npcs/{life,ai}.ts`；`engine/data/schemas/{battle_status,ability}.json`、`params/effect/{condition,npc_news}.json`、`engine/data/rules/condition_defs.json`；docs/systems 的上述各節。
- 不可以做的事：改 `ui/`；動 features/director、commission、contract、home、world（M7-engine-H 在改）；動 tools/import/、docs/content/ 的事件檔（DOC-EV3）；在 `battle_statuses.json` 加內容（cpp-data）；寫舊存檔的遷移；commit、stash。
- 同時進行的工單：M7-engine-H、DOC-EV3／DOC-EV4；其他代理在動 `docs/log/DECISIONS.md`、`dev/invariants.md`、`dev/work/*`：同檔只做小塊的編輯、不整檔覆蓋。
- 驗收測試：`engine/tests/features/M7-DD7.test.ts`（不變式 2536～2549）。
- 只跑：這個測試檔、引用戰鬥狀態、buff、反應、AI、監視、無人機、暫時狀態、場景結束、近況的測試；`npx tsc --noEmit`；`python3 tools/docs/check.py` 0 個問題。

## 1. 三個旗標與 `breaks_on`（`core/battle/rules.ts`、`battle_status.json`）

`battle_status` 多四個欄位（`BattleStatusRule` 照抄，`breaks_on` 抄成 `breaksOn`）：

| 欄位 | 型別 | 意思 |
|---|---|---|
| `guard` | 布林 | 護衛：帶著的人被敵方單點攻擊時，這一擊改打**給這個狀態的人**（`BattleStatus.by`） |
| `taunt` | 布林 | 嘲諷：敵方單點指定的行動打得到帶著的人時，只能選帶嘲諷的人 |
| `stealth` | 布林 | 潛行：敵方不能單點指定他 |
| `breaks_on` | 字的陣列（不重複） | 做了什麼就結束：`attack`（他自己打出一擊）或行動的標籤（行動 id、`group:<圈>`、行動的 `tags`）。帶 `stealth` 沒寫時是 `["attack"]`；寫 `[]` 是做什麼都不結束。不限潛行 |

- `charges` 多一種用法：和 `guard` 一起寫時，擋下一次算一次（格式訊息改成「charges 要和 on_turn_start、on_attacked、on_hit_taken、guard 其中一個一起寫（觸發或擋下才會用掉）」）。
- 匯出：`STATUS_FLAGS = ['guard', 'taunt', 'stealth']`、`type StatusFlag`、`statusFlags(rule)`（照 `STATUS_FLAGS` 的順序）、`STATUS_BREAK_ATTACK = 'attack'`。
- 欄位表的示範：`bodyguard`（護衛，`until: source_turn_start`、`charges: 2`）、`taunting`（嘲諷，`opposite: cloaked`）、`cloaked`（光學迷彩，`breaks_on: [attack, group:item]`）。
- 一個狀態可以同時有好幾個旗標（「挺身而出」可以同時護衛與嘲諷）。

## 2. 核心的目標規則（`core/battle/targeting.ts`）

```ts
const AREA_TAG = 'area'                       // 範圍的一擊：攻擊的 tags 帶它就不被護衛改打
const isAreaStrike: (tags?: readonly string[]) => boolean
const IGNORE_TAUNT = 'immune:taunt'           // 單位標籤：不受嘲諷牽著走（首領）
const SEE_STEALTH = 'immune:stealth'          // 單位標籤：看得穿潛行（熱感、偵測）
const IGNORE_GUARD = 'immune:guard'           // 單位標籤：他的攻擊不會被護衛改打
function flagStatus(view, u, flag: StatusFlag): BattleStatus | undefined
function isHostileTo(by, t): boolean          // t 是不是 by 的敵方（hostileSide；不是自己）
function targetBlocks(view, by, t): string[]  // 單點指定 t 被擋的原因（潛行）；其餘空的
function targetRules(view, by, options: BattleTargetOption[]): BattleTargetOption[]   // 行動的目標套上潛行與嘲諷（回傳複本）
function pickRules(view, by, picks: BattlePick[]): BattlePick[]                       // 選人的 picks（kind foe、unit）套上潛行
function pickRuleBlocks(view, by, picks, chosen): string[]                            // battleAct：選了潛行的人的原因
function aiCandidates(view, by, list: BattleUnit[], reach?: (t) => boolean): BattleUnit[]  // AI 與自動的東西挑人的候選
```

- 套用的地方（核心）：`step.ts` 的 `battleOptions`（每個行動的 `targets` 經過 `targetRules`、`picks` 經過 `pickRules`）與 `battleAct`（照原因丟 `BattleBlocked`）；`ai.ts`（`aiStep` 挑人走 `aiCandidates`，`reach` 是 `aiReaches`：AI 有沒有會打分數的行動打得到他；`usable` 照 `targetRules` 驗那一個目標；`targetWeight` 對擋下的給 0）；監視（`run.flushWatch` 不朝看不穿的潛行者開火，監視保留）。
- 套用的地方（功能）：無人機的自動攻擊（summons `auto.ts`）、敵人掛著的東西的指揮（enemies `overlays.ts`）走 `aiCandidates`；指揮選了潛行的人時改照 AI 的權重挑。
- 功能的 `targets` 不必知道這三種；新的行動自動涵蓋。被擋的選項照樣列出、灰掉、寫原因。
- 「敵方」照 `hostileSide`（被遠端操控的回合是自己這一方）；自己這一方一律不受影響（隊友照樣能替潛行的人補血）。

## 3. 護衛（`run.attack`）

- 時機：`attack.before`（反應、取消）之後、`on_attacked` 與擲命中之前；之後的被攻擊的反應、命中、傷害、被打到都是護衛的人的。
- 照目標身上的順序，第一筆帶 `guard`、給的人還在場上（沒退出、站在格子上）、和目標同一方、不是目標也不是攻擊的人的狀態。
- 不轉：攻擊的人不是目標的敵方（誤傷）、範圍的一擊（`AREA_TAG`）、攻擊的人帶 `immune:guard`、目標是替身（打掛著的東西）、有人先把這一擊改打掛著的東西（`opts.redirect`，擋槍優先）。只轉一次（不連鎖）。
- 結果 `AttackResult.guard = { from, to }`；拍子「G 擋在 T 前面，替他挨這一擊（這一層還能再擋 N 次）。」`tag: 'status'`、`data { target, status, guard, attacker, charges? }`。
- `charges`：擋一次算一次（打沒打中都算），用完這一層算到期（做 `on_end`）。
- 同一串效果：核心效果的 `ctx.last.swap` 記下改打；同一串後面 `who: target` 指到原本那個人的落在護衛的人身上。
- 範圍怎麼認：核心效果落點是一群或一塊地方的 `who`（`EFFECT_AREA_WHO`：`allies`、`others`、`adjacent`、`near`、`foes`、`foes_bridged`、`foe_overlays`、`area`）每個落點 `ctx.area` 是 true；combat 的 `attack`、`strike` 帶上 `AREA_TAG`。投擲（`throw`）、機甲主砲、濺射本來就是範圍，也帶。
- 資料怎麼寫：護衛的技能用效果 `{ op: 'status', status: 'bodyguard', who: 'target' }` 指到被保護的隊友，給的人（`by`）就是用技能的人。

## 4. 嘲諷

- 玩家：一個行動的目標裡，敵方有帶嘲諷的人、而且他那一個選項沒有被擋（這一步打得到他）時，其餘指到敵方的人與掛著的東西加原因「丁在挑釁，這一步只能選他。」（好幾個人：「丁、戊在挑釁，這一步只能選他們。」）。打不到他的行動（近戰不近身、射程外）不受影響。格子、節點、自己這一方、選人的 picks 不管。
- AI 與自動的東西：`aiCandidates` 先去掉潛行的，再只留打得到的帶嘲諷的人；`by` 帶 `immune:taunt` 時不受影響。

## 5. 潛行

- 擋的是**敵方的單點指定**：玩家的目標與選人的 picks（`kind: foe`、`unit`）灰掉、`battleAct` 擋（原因「丙潛行中，單點指定不到他（範圍攻擊打得到）。」）；AI、無人機、敵人的指揮不挑；監視不朝他開火。`immune:stealth` 看得穿。
- 打得到的：範圍（`who: foes`、`area`、投擲、主砲、濺射）、照格子打的、反應裡的 `who: attacker`、隨機的落點。
- 解除（`breaks_on`）：`attack` 在 `run.attack`、`attackOverlay`、改打掛著的東西結算完時解除（沒有發生的一擊不算）；行動的標籤在 `act.ts` 的 `performAction` 做完行動時解除，只看行動開始之前就帶著的（`carried`）。解除算自然到期（做 `on_end`），拍子「某某的潛行解除了。」`tag: 'status.end'`、`data { target, status, broken }`。`run.breakStatuses(u, words, carried?)` 公開，功能也可以叫。

## 6. 代幣、驅散、偷取、反轉

- 三種都是戰鬥狀態，代幣登錄表的 `status` 來源照舊；`BattleToken` 多 `flags?: StatusFlag[]`（有旗標才帶）。
- 驅散（`unstatus`、`cleanse`）、偷取（`steal`）、反轉（`flip`）照 DD4，不必新增效果。偷取把給的人換成偷的人：偷來的護衛 `by` 是偷的人自己，沒有作用——等於「拆掉對方的保護」。
- 反轉的對應（ADR 0055 第六節）：

| 狀態 | 相反 | 理由 |
|---|---|---|
| 嘲諷 | 潛行 | 反轉敵人的嘲諷讓他躲起來、反轉敵人的潛行讓他把火力引過去，兩個方向都合理；`opposite` 寫一邊就夠 |
| 護衛 | 不設 | 「替人挨打」沒有自然的反面；要拆護衛用驅散或偷取 |

## 7. 和 AI、反應、範圍、監視的互動（一覽）

| 情形 | 護衛 | 嘲諷 | 潛行 |
|---|---|---|---|
| 玩家單點指定（行動的目標） | 選擇不受影響；打下去時改打 | 打得到嘲諷者時其餘敵方目標灰掉 | 灰掉、`battleAct` 擋 |
| 選人的 picks（第二個目標） | 不管 | 不管（GDD7-4） | 灰掉、`battleAct` 擋 |
| AI（`ai.ts`） | 不避開被護衛的人（GDD7-8）；打下去時改打 | 只在打得到的嘲諷者裡挑；`immune:taunt` 不受影響 | 不挑；敵方全部潛行就沒有單點目標（GDD7-6） |
| 無人機、敵人的指揮 | 打下去時改打 | `aiCandidates`（沒給 `reach`，當成都打得到） | 不挑 |
| 監視 | 開火是單點的一擊：改打 | 不管（監視不是挑目標） | 看不穿的監視者不開火、監視保留 |
| 反應（`on_attacked` 的反擊、`who: attacker`） | 反擊是單點的一擊：攻擊的人被護衛著就改打 | 不管 | 打得到（反擊不是指定）；潛行者的那一擊結算完才解除 |
| 範圍（`who: foes`、`area`、投擲、主砲、濺射） | 不轉 | 不管 | 打得到 |
| 照格子打的單一落點（`who: slot`、照格子瞄準） | 轉（不算範圍；GDD7-7） | 不管 | 打得到 |
| 隨機落點（`pick_random` 這類） | 轉 | 不管 | 打得到（GDD7-5） |
| 自己這一方（誤傷、補血、加護） | 不轉 | 不管 | 不管 |
| 被遠端操控的回合 | 照 `hostileSide` | 照 `hostileSide` | 照 `hostileSide` |

## 8. GDD4-1 (b)（abilities `mods.ts`）

- `buffKindOf(kind, user, unit)`：寫了照寫的；沒寫時 `user.side !== unit.side` 是 `debuff`，同一方是 `buff`。存的時候 `buff` 不存 `kind`（同 DD4）。代幣、驅散、「帶著某一類」都跟著。

## 9. UT1、UT2

- UT1（`core/battle/turn.ts`）：`beginTurn` 發作那一段記的每一拍（流血、燃燒的扣血、每回合感載、`load_dot` 的 `dose`、`on_turn_start` 與它做出來的事、因此過載或倒下）加 `data.turnStart: true`；失去回合的人，失去之前的發作也帶。「輪到」（`tag: 'turn'`）與到期的拍不帶。
- UT2（`core/battle/tokens.ts`、abilities `mods.ts`）：`BattleToken.flipped?: true`；`buffTokens.list` 對反轉過的 buff 帶出來（再反轉一次就沒有）。戰鬥狀態反轉是換成另一個狀態，不帶。

## 10. GNS-1：說悄悄話（日常）

- **技能的 `daily` 多四個鍵**（技能本身與夜課的 `outside.daily` 都可以寫；abilities `sceneend.ts`）：
  - `on: 'scene_end'`：一場成人場景結束（掛點 `activity.end`，`kind: 'scene'`）時，主角裝著（`holdingOf` 的 `equipped`）就做一次。
  - `do`：效果陣列（`k.effects` 的格式，落在主角）。
  - `fit_min`（0～100 的整數）＋`fit_do`：和這一場的對象（`result.with`）的契合到了才做（多人的場景看 `pairs[對象].fit`，沒有就看 `result.fit`）。
  - 效果裡整個字串是 `$with` 的換成這一場的對象、`$pc` 換成主角（核心的 `fillPlaceholders`）。
  - 不做：失憶的場景（`result.amnesia`）、沒有對象、對象是主角自己或不是存檔裡的角色。結算時驗不過或套不上去，整個技能這一次跳過（場景已經結束，不讓收尾失敗）；沒有人註冊的效果種類略過那一筆。格式在 ready 時用 `formatCtx` 驗（`sceneEndReadyProblems`，`checkAbilities` 叫）；形狀在 `abilityProblems`／`outsideProblems` 驗（`dailyTriggerProblems`）。
  - 結束那一份報告多一行「說悄悄話：……」（技能名＋效果的白話）。
- **暫時狀態的 `vs`**（condition）：效果 `condition` 多 `vs`（角色 id；不能是落在的人自己；那一列要有檢定的效果）。那一筆只剩檢定的被動效果、每一筆帶 `check.vs`；核心 `PassiveRegistry.checkParts` 只在 `CheckCtx.target` 是那個人時算。白話多「（只對某某）」。
- **狀態表多一列**「枕邊話」（`cd_whisper`：下一次對那個人的調查或交涉 +2，7 天或用掉），接在「對方醉了」後面；EVENTS 2.4.1 跟著加一列（共 71 列）。
- **近況**（npcs `life.ts`）：效果 `npc_news { npc, tell: true }`：主角聽到他最舊的一則沒聽過的近況（`upto` 之後的），寫進 `actor.ext.npc_news = { text, upto }`（和重逢時的填表同一格，聽過的重逢時不再問）；沒有就整筆拿掉、提醒一句。`tell` 只能是 `true`、寫了不寫 `text`。`untoldNewsOf` 搬到 `life.ts`，`ai.ts` 照舊用。
- **資料的寫法**（夜課 90「說悄悄話」，`dev/work/M7-night-skills.md` 第 12 節 AUD-S8）：
  ```json
  "outside": { "cap": 1, "kind": "daily", "daily": { "kind": "whisper", "on": "scene_end",
    "do": [{ "kind": "condition", "id": "cd_whisper", "vs": "$with" }],
    "fit_min": 60, "fit_do": [{ "kind": "npc_news", "npc": "$with", "tell": true }] } }
  ```
- 夜課逐筆清單改成 45／45（`M7-night-skills.md` 第 12 節標題）。

## 11. 參數表與文件

- `engine/data/schemas/battle_status.json`：`guard`、`taunt`、`stealth`、`breaks_on` 與三個示範。
- `engine/data/schemas/ability.json`：`daily` 的 `on`、`do`、`fit_min`、`fit_do`，示範 `sk_demo_daily3`。
- `params/effect/condition.json`：`vs`；`params/effect/npc_news.json`：`tell`（`text` 與 `tell` 擇一，`requiredWhen`／`onlyWhen`）。
- 文件：COMBAT_SYSTEM 第 4 節（新的一段「護衛、嘲諷、潛行」；驅散那一句改 GDD4-1）、DATA 第 2 節「M7-DD7 加的」、SKILLS（代幣操作那一句、1.11「日常的觸發」）、ENEMIES（4.1 表一列、4.5 首領 `immune:taunt` 的建議）、EVENTS 2.4.1（「枕邊話」與 `vs`）、NPC_SYSTEM 9.1（`tell`）、NIGHT_LESSONS（GNS-1 那一句）。

## 跟著改的既有測試

| 測試 | 改了什麼、為什麼 |
|---|---|
| `engine/tests/features/M7-DD2.test.ts`（`charges` 的格式訊息） | 訊息多 `guard`：`charges` 現在也可以和 `guard` 一起寫（第 1 節） |
| `engine/tests/features/M7-DD4.test.ts` | GDD4-1：測試裡「我方給敵人加的增益」`UP` 原本靠 `kind` 預設 `buff`，現在沒寫會算 `debuff`，改成明寫 `kind: 'buff'`（2482、2485、2486 照原意）；2484 的 `b_note` 改成同一方給、另加一筆敵方給的 `b_curse` 驗 `debuff` |
| `engine/tests/features/M7-engine-B.test.ts` | 狀態表 70 → 71 列（多「枕邊話」） |
| `engine/tests/data/M7-data-params.test.ts` | `STATEFUL` 多 `effect:condition`：`vs` 的示範要存檔裡有那個角色，空的存檔驗出「查不到」是預期的 |

## 完成筆記

2026-12-05 完成（cpp-architect）。ADR 0055；不變式 2536～2549；驗收 `engine/tests/features/M7-DD7.test.ts` 27 條全過。

**改了什麼**
- 核心：新的 `battle/targeting.ts`；`rules.ts`（三個旗標、`breaks_on`、`STATUS_FLAGS`、`statusFlags`、`STATUS_BREAK_ATTACK`、`charges` 配 `guard`）；`run.ts`（`guardSwap`、`AttackResult.guard`、`breakStatuses`、`endAttackStatuses` 解除 `attack`、監視跳過潛行）；`effects.ts`（`EFFECT_AREA_WHO`、`ctx.area`、`last.swap`）；`registry.ts`（`BattleEffectCtx.area`、`BattleLast.swap`）；`step.ts`（選單與 `battleAct` 套目標規則）；`ai.ts`（`aiCandidates`、`aiReaches`、`targetWeight`）；`act.ts`（行動的標籤解除）；`turn.ts`（UT1）；`tokens.ts`（`flags`、`flipped`）；`index.ts` 匯出；`rules/passive.ts`（`check.vs`）。
- 功能：combat `ops.ts`（`attack`、`strike` 的範圍帶 `AREA_TAG`）、`throw.ts`；mech `actions.ts`（主砲）、`traits.ts`（濺射）；summons `auto.ts`、enemies `overlays.ts`（`aiCandidates`）；abilities `mods.ts`（GDD4-1、UT2）、新的 `sceneend.ts`、`kinds.ts`、`outside.ts`、`index.ts`；condition `effect.ts`、`model.ts`、`ops.ts`、`time.ts`、`view.ts`（`vs`）；npcs `life.ts`（`tell`、`untoldNewsOf`）、`ai.ts`（改 import）。
- 資料與文件：第 11 節；`condition_defs.json` 多「枕邊話」。

**和設計時不一樣的地方**
- AUDIT 寫「首領可以帶 `immune:taunt`（DD1 的免疫）」；做成**單位標籤的意思是「不受別人的嘲諷影響」**，不是「不吃嘲諷這個狀態」（DD1 的免疫只擋 id 剛好是 `taunt` 的狀態；問題 GDD7-1）。另外加 `immune:stealth`、`immune:guard`。
- AUDIT 寫「功能的 `targets`、`ai.ts` 的 `targetWeight` 都問 `targetBlocks`」；做成核心在 `step.ts`、`ai.ts` 統一套（`targetRules`），功能不必各自問——新的行動不會漏。
- 潛行的解除用通用的 `breaks_on`（不只潛行；寫行動的標籤可以做「用道具就現形」）。
- 護衛的改打在 `on_attacked` 之前，被攻擊的反應也是護衛的人的。

**驗證**：`npx tsc --noEmit` 無錯；`python3 tools/docs/check.py` 0 個問題。DD1～DD5、DD7、engine-B、夜課、NS-FOLLOW-1、近況與夜課相關 17 個檔 532 條全過；用到戰鬥狀態、buff、AI、監視、`beginTurn`、驅散、攻擊的 features 80 個檔 2949 條全過；`tests/{core,data,whitebox,smoke}` 168 個檔 3828 條，紅 3 條都是 `order_state.json`（GDD7-15，不是這張的；別人改好後重跑全過）。用到成人場景、暫時狀態、近況、`activity.end` 的 features 65 個檔 2990 條，紅 1 條：`M2-fix-bugs.test.ts` B022 的 AI 封閉清單多了 contract 的 `contract_relation`、`contract_rule`、`order_state`（M7-engine-H 新加的效果，不是這張的）。

## 之後要接的

**介面（`ui/`，cpp-ui）**
- **代幣的圖示**：`k.battle.tokensOf(k.content, unit)` 的代幣多 `flags`（`guard`、`taunt`、`stealth`）：小牌子加盾、喇叭、眼睛之類的圖示；`flipped: true` 的 buff 標「反」（UT2；不必再看名字前面的字）。
- **灰掉的目標**：嘲諷、潛行的原因已經在 `BattleTargetOption.blocks` 與 picks 的 `blocks` 裡（「丁在挑釁，這一步只能選他。」「丙潛行中，單點指定不到他（範圍攻擊打得到）。」），照現有的灰掉樣式顯示即可；潛行的敵人在畫面上可以半透明。
- **紀錄的新拍子**：護衛（`tag: 'status'`、`data.guard` 是護衛的人、`data.target` 是被保護的人、`data.charges` 剩幾次）——不是「新上身的狀態」，畫成「擋下」；解除（`tag: 'status.end'`、`data.broken` 是對到的字）——畫成「現形／解除」，和自然到期區分。
- **UT1**：回合開始的發作認 `data.turnStart: true`（UI-BATTLE-TOKEN-1 的推測那一行改掉）；`load_dot` 那一拍是 `tag: 'load'`、沒有 `data.status`（問題 GDD7-12）。
- **攻擊的結果**：`AttackResult.guard { from, to }`：命中的數字是護衛的人的，提示可以寫「被 X 擋下」。
- **暫時狀態的一列**：`ConditionView` 多 `vs`（角色 id）：列上加「只對某某」。
- **場景結束**：結束那一份報告多「說悄悄話：……」的白話（照現有的 `narration.results` 顯示即可）。

**資料（`engine/data`，cpp-data）**
- `battle_statuses.json` 照欄位表的三個示範加實際的護衛、嘲諷、潛行（數值等平衡）；技能給護衛寫 `{ op: 'status', status: <護衛>, who: 'target' }`（給的人是用技能的人）、嘲諷寫 `who: 'self'`；嘲諷與潛行寫一邊的 `opposite`。
- 首領要不要預設 `immune:taunt`（AR7）、熱感與偵測類敵人的 `immune:stealth`：寫在敵人特徵的 `tags`。
- 夜課 90「說悄悄話」照第 10 節的寫法寫進夜課資料。
- 想讓「用道具就現形」的潛行寫 `breaks_on: ["attack", "group:item"]`。

**平衡（`tools/balance`）**
- AUDIT 的格價（護衛一回合 2 格、嘲諷 2 格、潛行 3 格）與 GDD1-8、GDD2-8、GDD4-9、GDD4-10 一起等模擬。

## 問題

- **GDD7-1：`immune:` 字首兼兩種意思。** 前因：DD1 的單位標籤 `immune:<x>` 是「不吃 x 這個狀態」；這張的 `immune:taunt`、`immune:stealth`、`immune:guard` 是「不受別人的嘲諷影響、看得穿潛行、攻擊不被護衛改打」（AUDIT 寫「DD1 的免疫」）。後果：狀態的 id 剛好叫 `taunt`、`stealth`、`guard` 時，帶這個標籤的人也不吃它（選擇子只認種類、`dot`、`tag:`，所以只有 id 撞名才會）；寫資料的人可能以為 `immune:taunt` 是「不能被給嘲諷」。選項：(a) 照現在，文件寫清楚、資料不用這三個字當狀態 id；(b) 換字首（`ignore:taunt`、`see:stealth`、`ignore:guard`）；(c) (a) 再加格式檢查：`battle_status` 的 id 不能是這三個字。**建議** (c)：保留 AUDIT 的寫法，一行檢查擋掉撞名。
- **GDD7-2：沒有「這一招無視嘲諷／打得到潛行」。** 前因：不受影響只看單位標籤；標籤由敵人特徵與被動效果給，技能不能只對一招給。後果：狙擊手「無視挑釁的一槍」、「熱感手雷照出潛行的人」寫不出來（後者可以用範圍的 `unstatus` 驅散潛行代替）。選項：(a) 照現在；(b) 行動或效果寫 `ignore: ['taunt', 'stealth']`，`targetRules` 讀行動的定義。**建議** (a)：現有技能清單沒有這種；有了再做 (b)。
- **GDD7-3：同一串效果跟著改打。** 前因：「打一槍再上標記」被護衛擋下時，標記該落在誰身上。後果：照現在，同一串後面 `who: target` 的效果落在護衛的人身上（包括「打中就治療目標」這種少見寫法也一樣跟過去）。選項：(a) 照現在；(b) 只有攻擊改、後面的照原本的人。**建議** (a)：「這一擊打在誰身上，後續就是誰的」最好預期。
- **GDD7-4：嘲諷不管選人的 picks。** 前因：picks 是「第二個目標」（例：從誰身上偷、把誰拉過來），不是攻擊的對象。後果：帶嘲諷的敵人在場時，偷取的 pick 還是可以選別人。選項：(a) 照現在；(b) picks 也套嘲諷。**建議** (a)。
- **GDD7-5：隨機落點不擋潛行。** 前因：`pick_random` 這類不經過選擇；潛行擋的是「指定」。後果：隨機彈跳可能打到潛行的人。選項：(a) 照現在；(b) 隨機也跳過潛行。**建議** (a)：隨機就是沒有瞄，和範圍一致。
- **GDD7-6：敵方全部潛行時沒有單點目標。** 前因：沒有暗黑地牢「全部潛行就無效」的例外。後果：AI 只剩不指定目標的行動，玩家只剩範圍、照格子打。選項：(a) 照現在；(b) 全部潛行時潛行無效。**建議** (a)：靠時間與 `breaks_on` 平衡；模擬出問題再加 (b)。
- **GDD7-7：照格子打的單一落點會被護衛改打、卻不擋潛行。** 前因：護衛只認 `AREA_TAG`，`who: slot` 與照格子瞄準的射擊不是範圍；潛行擋的是「指定人」，格子不是人。後果：對著格子開一槍，潛行擋不住、護衛擋得住。選項：(a) 照現在；(b) 照格子打的也算範圍（護衛不轉）。**建議** (a)：護衛是「人擋在他前面」，打那一格一樣擋得到；潛行是「看不見」，盲打那一格照樣打得到。
- **GDD7-8：AI 不避開被護衛的人；位置分照舊算潛行的人。** 前因：只做了挑候選（潛行、嘲諷）；`targetWeight` 沒有降低被護衛的人，`positionScore` 的「打得到幾個人」不扣潛行的。後果：AI 會一直打被護衛的人（實際打在護衛身上）。選項：(a) 照現在；(b) 被護衛的人權重打折、位置分扣掉潛行的。**建議** (a)，和平衡模擬一起看；真的變成白打再做 (b)。
- **GDD7-9：GDD4-1 用 `side` 比，不看 `hostileSide`。** 前因：總指揮的審定是「不同一方」。後果：被遠端操控的敵人在操控的回合用「加護」給我方的人，存成 `debuff`（我方的淨化會拿掉它）。選項：(a) 照現在；(b) 用 `hostileSide`。**建議** (a)：操控的回合本來就短，存的種類以「原本是誰的人」為準比較穩定。
- **GDD7-10：`npc_news` 的 `tell` 蓋掉 `ext.npc_news` 的那一段。** 前因：重逢時的填表把幾則近況寫成一段存在 `ext.npc_news.text`；`tell` 寫同一格（`upto` 往後推）。後果：之前填表寫的一段被換成悄悄話聽到的那一則；之後的重逢只問 `upto` 之後的（聽過的不再問，這是想要的）。選項：(a) 照現在；(b) `tell` 另存一格，介面把兩格接起來。**建議** (a)：`npc_news.text` 是「最近聽到的」，換成最新的一則合理。
- **GDD7-11：只有主角觸發場景結束的日常。** 前因：日常技能是主角的；同場的隊友不跑。後果：隊友裝著同一個技能也不會做。選項：(a) 照現在；(b) 同場的每個角色都跑。**建議** (a)。
- **GDD7-12：`load_dot` 的發作拍沒有 `data.status`。** 前因：感載走 `run.addLoad`，那一拍是 `tag: 'load'`、`data` 沒有狀態 id（DD4）。後果：介面認得出它是回合開始的發作（UT1），但要顯示是哪個狀態得看文字。選項：(a) 照現在；(b) `statusDose` 那一拍補 `data.status: 'load_dot'`。**建議** (b)，下次動 `run.addLoad` 時順手做（會動到比對整個 `data` 的既有測試，這張不擴）。
- **GDD7-13：狀態表新增了一列。** 前因：EVENTS 2.4.1「`condition` 只能用這張表裡的名稱，不能新創名稱」是給事件的規定；GNS-1 要「下一次對那個人的調查或交涉 +2」，表上沒有合適的一列。後果：狀態表 71 列，多「枕邊話」（`cd_whisper`）。選項：(a) 照現在；(b) 用現有的一列加覆寫（名字會不對）。**建議** (a)，請總指揮確認表可以這樣擴。
- **GDD7-14：同一份報告裡兩個 `activity.end` 處理函式都寫整個 `actor.ext.condition`。** 前因：condition 的 `gainPlan` 用「整格寫回」，每個處理函式都從同一個報告前的狀態算。後果：場景結束時，若另一個處理函式也給主角暫時狀態（現在沒有：condition 自己的場景結束只拿掉 `until: scene` 的兩列，它們沒有 `again` 與 `on_end`），後寫的會蓋掉先寫的附註（例：`vs` 不見，變成對誰都 +2）。選項：(a) 照現在；(b) condition 的附註改成逐鍵寫（`actor.ext` 支援路徑）。**建議** (a)，記著；有第二個場景結束時給狀態的內容時做 (b)。
- **GDD7-15（不是這張的，已經有人改好）：`effect/order_state.json` 的格式。** 做這張時 `properties.hours.x-cpp.onlyWhen.to` 寫的是 `"delay"`（要是陣列或 absent／present），`tests/data/M7-data-params.test.ts` 兩條、`M7-data-params-2.test.ts`「改完的表照樣合格」紅（91847eb 進來的；`order_state` 是 contract 的效果，M7-engine-H 的範圍）。回報前工作區裡已經改成 `["delay"]`（不是這張改的），兩個檔重跑 8 條全過。不必處理，只是記下來。

## 總指揮審定（2026-12-05）
- GDD7-1：(c)。加一行格式檢查，禁止 taunt、stealth、guard 當狀態 id。排進下一張戰鬥小單。
- GDD7-2～GDD7-11：(a) 照現在。GDD7-6、GDD7-8 併入平衡模擬。
- GDD7-12：(b)。下次動 `addLoad` 時補 `data.status`，排進同一張戰鬥小單。
- GDD7-13：可以擴，「枕邊話」留著。EVENTS 2.4.1 指的是事件不能自創名稱，狀態表本身由引擎維護。
- GDD7-14：(a) 先記著。
- GDD7-15：已處理。
- 回報裡的紅燈 B022：M7-engine-H 新加的契約效果沒加進「AI 不能用」清單，交給 M7-engine-I 在改名時一起修。
- ui 要接的部分開 UI-BATTLE-TOKEN-2：圖示、擋下與解除兩種拍子、`turnStart`、`flipped`、`guard`、`vs`。
