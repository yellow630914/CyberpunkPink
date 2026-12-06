# 探針紀錄：正式世界委託第一階段在地面面輸了之後（工單 PROBE-commission-defeat）

- 腳本：`engine/tests/probe/commission-defeat.probe.test.ts`（36 個 `it`：七個出身 × 五種開法 + 寫檔；`cd engine && PROBE_OUT=<檔案> npx vitest run tests/probe/commission-defeat.probe.test.ts`，約 2～3 分鐘；`-t "solo"`、`-t "trim"` 可只跑一組）。腳本只讀、不改 `engine/src`；`trim` 那組會在記憶體裡改保全崗的守備人數，用來模擬修法。
- 內容：正式世界（`engine/packs/base/pack.json` 疊在規則包上），種子 20261121，AI 關閉，建角草稿和冒煙的 `draftFor` 一樣。
- 對照的日誌：`/home/user/claude_formal_run49.log`；冒煙程式 `engine/tests/long/formal-full-game.test.ts`。

## 情境與事件順序（每個出身都一樣）

1. 建角（`newGame`）→ 清掉開場事件。
2. 中間人看板挑第一件有地面面、沒有指定街區的（和冒煙的 `acceptMeat` 同一個條件）→ `accept` → `place`（放到委託的街區，等於冒煙的 `goToCommission`）→ `go` → `chooseFace meat` → 清事件 → `chooseBranch assault`。
3. 照 `playStageSafe`：先打眼前的戰鬥，沒有就走到 `post`（保全崗）、再走到 `goal.at`，每一步之後清事件、有戰鬥就 `fightOut`。
4. 輸了（`outcome: lose`）之後記：`defeatOf`、活動堆疊、眼前的事件，再照冒煙的 `takeDefeat` 做一遍，最後記「接受之後」的狀態。

### 輸了之後實際發生的事（solo：冒煙的建角，沒買裝備）

| 出身 | 委託（等級、勢力） | 戰敗事件 | `fails_commission` | 事件之後的活動 | `acceptDefeat` | 接受後 `jobsOf` |
|---|---|---|---|---|---|---|
| hive | 護送・商店街一段（1、nora） | `df_robbed_nora_roof` | false | 成人場景進行中 | 被擋「成人場景進行中：先按「停下」…」 | 停下後接受成功；委託仍是 active，run 回到選分支 |
| corp | 同上（同一件） | 同上 | false | 同上 | 同上 | 同上 |
| nomad | 奪取（實體）（2、starbelle） | `df_pow_starbelle` | true | 成人場景進行中 | 被擋，同上 | 停下後接受成功；`failed`，`latestJob` 為 null |
| pleasure | 蜜罐・客房層（2、eden） | `df_pinned_eden` | true | 成人場景進行中 | 被擋，同上 | `failed` |
| oldport | 破壞・下層（1、strippers） | `df_stripped_oldport_van` | true | 沒有場景 | 直接成功 | `failed`，`latestJob` 為 null |
| sakura | 護送・檢查哨（1、guard） | `df_lesson_guard_underground` | true | 成人場景進行中 | 被擋，同上 | `failed` |
| under | 抹除・目標樓層（2、nora） | `df_robbed_nora_roof` | false | 成人場景進行中 | 被擋，同上 | 停下後接受成功；委託仍是 active |

- 等著的戰敗都是戰鬥來的：`defeatOf(...).entry` 是 undefined，`origin.by` 是 `commission`（oldport 是 `core`），所以擋住別的事的活動是核心的 `defeat`（`engine/src/core/action/coreActivities.ts:46-57`，訊息「重來這**場**戰鬥」），不是 `defeat.entry`（`engine/src/features/defeat/entry.ts:153`，訊息「重來這**一**場」）。日誌裡的訊息是前者。
- `defeatOf` 的 `stage` 在事件選完之後是 `played`；`choices` 都是 `accept、retry、stage`。事件的每個選項（例如 `df_robbed_nora_roof` 的 `chase` 再接 `stay`）選完之後事件視窗關掉、換成成人場景。
- 冒煙的 `takeDefeat`（`formal-full-game.test.ts:134-145`）：`eventView` 迴圈把事件選完 → 第 143 行 `acceptDefeat` → `defeat/flow.ts:354` 的 `acceptBlock` → `k.activity.blockOf(state, 'commit:defeat.accept', …)` 回傳 `scene/index.ts:667` 的 `reason`（「成人場景進行中：先按「停下」結束這一場，才能做別的事。」）→ 丟 `ActionBlocked`。`takeDefeat` 沒有 catch，這一步整個失敗；等待中的戰敗還在 → 之後每一個 `go`、`chooseFace`、`startBattle` 都被核心的 `defeat` 活動擋，就是日誌裡「先在戰敗的三個選擇裡選一個」。
- 正確的順序在探針裡驗過（七個出身全部成功）：事件選項 → `sceneAct(k, state, { kind: 'stop' })` → `acceptDefeat`。`sceneAct stop` 在場景剛開、還沒做任何行動時也成立。

### oldport 為什麼是另一種斷法

- `df_stripped_oldport_van` 沒有成人場景，`takeDefeat` 成功，日誌也寫「已接受結果」。
- 但接受之後委託 `failed`，而 `latestJob`（`engine/src/features/fixer/model.ts:665`）只回 `status === 'active'` 的。冒煙 `formal-full-game.test.ts:479-481` 用 `latestJob(g.state)` 讀「階段打完之後的狀態」，委託一結束（不論 done 或 failed）它就是 null → 「階段打完但委託狀態是 沒有」→ 下一步 485 行 `latestJob(g.state)!.status` 變成「Cannot read properties of null」。
- 第二件「打輸一次」（`formal-full-game.test.ts:492-501`）：`go`、`chooseFace`、`chooseBranch` 之後直接 `surrender`。第一階段的保全要走到 `post` 才開戰（oldport 這一件是入口被看到就開戰，其他不是），沒有戰鬥就「surrender：現在沒有在戰鬥」。這一步丟錯的時候委託的 run 還開著 → 之後 BOND、商店、存讀、推進 14 天都被「討債／回收・超商進行中，只能做副本裡的事」擋住（日誌第 129-132 行）。`testkit/steps.ts:93` 的 `engage(g)` 就是做這件事的。

## B-新1：第一件委託單人打不打得過

看板與敵人（正式世界，七個出身，種子固定）：

| 出身 | 委託 | 等級 | 第一階段遭遇 | 開打時的敵人 | 我方 |
|---|---|---|---|---|---|
| hive、corp | 護送・商店街一段 | 1 | 4 雜兵 | 4 個 1 級（野犬 54hp、信差 36hp、扒手 36hp） | 露 52hp、空手 1d+3 |
| nomad | 奪取（實體） | 2 | 4 雜兵 | 4 個 2 級（傭兵步兵 55hp 護甲 3、步槍 4d；突擊女郎 5d） | 同上，空手 |
| pleasure | 蜜罐・客房層 | 2 | 4 雜兵 | 2 契約保全 + 2 看門人（護甲 2～3） | 同上 |
| oldport | 破壞・下層 | 1 | 4 雜兵 | 4 個 2 級（該勢力的雜兵最低 2 級，`pick.ts` 取最近的一級）55hp | 同上 |
| sakura | 護送・檢查哨 | 1 | 4 雜兵 | 4 個同擔 1 級 41hp 4d | 同上 |
| under | 抹除・目標樓層 | 2 | 4 雜兵 | 4 個 2 級（net 主面，第一階段選現實面） | 同上 |

- 委託等級 = 信譽階 ± 1（`fixer/gen.ts:813-814`）；新角色是 1 級，所以抽到 1 或 2 級。規格 FIXER 與 COMMISSIONS 沒有「第一件要保證打得過」的條文；信譽加分的規則（FIXER.md 142 行）還鼓勵高一級。
- 每個階段的 `encounter` 是模板寫死的位階陣列（`["minion","minion","minion","minion"]`），`commission/run.ts:348-350` 原樣放，不看隊伍人數。
- 新角色的隊伍是主角一人（`state.party = ['pc']`）；名冊上有開場夥伴（hive 小麥、corp 潘妮、nomad 真白、pleasure 琥珀、oldport 奈奈、sakura 燈、under 零，另外每個出身都有雷），都沒有進隊伍，要 `muster`。
- 主角是空手：`kit_free` 沒有武器（CHARACTER.md 277 行「沒有武器」）；建角的 `gear`（12 點）要玩家買，冒煙的 `draftFor` 沒給。買了也「沒穿也沒帶」（`engine/src/features/gear/creation.ts:6`），要 `equip(k, state, 'pc', uid)` 才進戰鬥。

| 開法 | hive | corp | nomad | pleasure | oldport | sakura | under |
|---|---|---|---|---|---|---|---|
| solo（空手，4 個敵人） | 輸 | 輸 | 輸 | 輸 | 輸 | 輸 | 輸 |
| gear（照 `suggested` 買、穿上，4 個敵人） | 輸 | 輸 | 輸 | 輸 | 輸 | 輸 | 輸 |
| trim3（穿上，守備砍成 3） | 輸 | 輸 | 輸 | 輸 | 來不及砍 | 輸 | 輸 |
| trim2（砍成 2） | 贏 | 贏 | 贏 | 輸 | 來不及砍 | 輸 | 輸 |
| trim1（砍成 1） | 贏 | 贏 | 贏 | 贏 | 來不及砍 | 輸 | 贏 |

- 「來不及砍」：oldport 這件入口就被看到、`chooseBranch` 的同一步就開戰。
- 帶夥伴的另一輪（`muster` 開場夥伴與雷，三人隊，沒裝備）：oldport、nomad、pleasure、under 照樣輸；hive、corp、sakura 的自動戰鬥 170 回合都分不出勝負（`playOut` 2000 步上限）：夥伴也是空手（`1d+0`，沒有 `ai`），主角倒下之後，敵人（`prefer_slots: [1]`）不再打夥伴，場面卡住。這是另一件事，見 B120。

## 和規格不一致的地方

1. **遭遇沒有照隊伍人數縮減**：ENEMIES.md 第 13 節「預算是對四人的面算的，人越少預算越少（每少一人 −1.5）」、COMMISSION_TEMPLATES.md「遭遇的寫法」第 36 行「隊伍少於四人時每少一人 −1.5」。引擎 `commission/run.ts:348-350` 沒有任何隊伍人數的判斷，只有內海的 `allyCount`。單人（預算 4 − 4.5 < 0）和三人（預算 2.5）都打 4 個雜兵。→ B119。
2. **自動戰鬥分不出結果**：開場夥伴空手、沒有 `ai`，敵人鎖定倒下的主角。規格（COMBAT_SYSTEM）沒有寫這種情況，也沒有查到回合上限的條文；是不是不一致要請戰鬥的人判斷。→ B120（待查，原因沒有追到底）。
3. 沒有其他不一致：戰敗的順序（先事件、成人場景要先停下、再三選一）、`fails_commission` 對委託狀態的影響（COMBAT_SYSTEM.md 8.4：失敗是旗標、事件決定）、入口與核心戰敗的訊息，引擎都符合規格；冒煙的卡關全是測試呼叫順序與讀狀態的方式（見工單）。
