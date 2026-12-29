# 0kw：敵卡顯示我方放的狀態；豁免紀錄寫自然 1／20（使用者 2026-12-18）

- 做的人：cpp-architect（動核心，小改）；不提交；沒有改 `ui/src/stores/engine.ts`。
- 出處：白箱第 4 批的兩件待決定（dev/待修清單-已完成.md「白箱-4」）；真 AI 測試 r40 的「⑤網內斷路／標記／停用敵卡看不到」「自然 1 豁免紀錄沒標」（0ku 那一列）。
- 規格：dev/adr/0033 第七節（已補）；COMBAT_SYSTEM 第 10 節（已補一句）；CORE_RULES 的檢定（自然 20／自然 1，`engine/src/core/rules/check.ts` 的 `computeDegree`）。

## 一、使用者的決定（2026-12-18）

1. 戰鬥中**自己這一方放的狀態在敵卡看得到**，敵方自己的照樣藏；現實戰鬥同樣適用。剩幾回合一起露出可以。
2. 豁免的紀錄寫出**自然 1／自然 20**，句型比照命中骰（「自然 1，失手。」）。

## 二、做了什麼

### 核心（L5）

- `engine/src/core/battle/shown.ts`
  - 新的 `placedBySide(battle, status, viewer)`：`status.by` 的單位在 `battle.units` 裡、而且在 `viewer` 那一方才是 true（沒寫 `by`、名單裡沒有這個人都是 false）。
  - `hideUnit(u, hideExt?, keep?)` 多第三個參數：`keep` 回 true 的狀態照實留著（複本），沒給就一筆不留（原本的行為）。
  - `shownBattle` 藏單位時帶 `keep = placedBySide(b, s, viewer)`。其餘（量條比例、重創、姿態、監視、功能登記的祕密、攤開、單一目標看穿）都沒變。
- `engine/src/core/battle/run.ts` 的 `save()`：自然 20 而且過了寫「自然 20，過了」，自然 1 而且沒過寫「自然 1，沒過」，其餘照舊「過了／沒過」。判定沒有動。

### 介面

- `ui/src/lib/battleView.ts` 的 `cellUnit`：藏起來的單位的 `statusChips` 照它身上的 `statuses`（引擎已經篩成我方放的）用 `statusChip` 畫，**不呼叫 `tokensOf`**；沒藏的照舊走代幣登錄表。`CellUnit.hidden` 的說明跟著改。
- `ui/src/components/combat/BattleBoard.vue` 的 `marksOf`：拿掉 `|| u.hidden`，內海卡片的標記對藏起來的敵人也畫（理由見三）。

### 文件

- dev/adr/0033 第七節：第一條改成「`statuses` 只留 viewer 那一方放的」，最後補「我方放的狀態看得到」一條（做法、取捨、沒做的）；「暫定」那一段註明這一條是使用者定的。
- docs/systems/COMBAT_SYSTEM.md 第 10 節「敵方的細節平常看不到」那一條：看得到的多「自己這一方放在他身上的戰鬥狀態」（技能的 buff 還是全藏）。

## 三、確認過的事

- **豁免的自然 1／20 本來就是自動失敗／成功**：`save()` 用 `computeDegree(natural, total, dc)`，自然 20 一律 `critical`（過）、自然 1 一律 `fumble`（不過），不只是總值比較。所以紀錄照實寫；程式另外只在「骰面和結果一致」時才加字，日後規則改了也不會寫出和判定矛盾的句子。
- **`tokensOf` 不會漏**（現在）：store 的 `tokensOf` 把傳進來的單位（畫面那一份）交給 `k.battle.tokensOf`；三個來源——核心的戰鬥狀態讀 `statuses`（已篩）、netcombat 的標記讀 `ext.net.marked`、abilities 的 buff 讀 `ext.abilities.buffs`（abilities 登記成祕密，藏起來的單位上已拿掉）——都只讀畫面那一份。但之後新的代幣來源若讀沒登記成祕密的 `ext` 就會漏，所以藏起來的單位照建議只認 `statuses`，不問 `tokensOf`。
- **網戰的三樣東西各在哪裡**：
  - 停用（`jam_weapon`、`jam_defense`、`jam_tool`）：戰鬥狀態，`jamUnit` 帶 `by`（打的人）→ 這張單之後看得到。
  - 標記（管理行動 `adm_mark`）：**不是戰鬥狀態**，在 `ext.net.marked`（`{ by, side, bonus }`）；`ext.net` 沒登記成祕密，本來就在畫面那一份裡，只是 `BattleBoard.marksOf` 對藏起來的單位整個不畫。標記只會打在對方身上，所以拿掉 `u.hidden` 的判斷就看得到「標記 +N」。
  - 斷路（`adm_cut`）：**不是單位的狀態**，是格子的（`battle.field` 的 `cut:<方>:<格>`）；`shownBattle` 本來就不藏 `field`。戰鬥畫面目前沒有在任何一格（我方或敵方）畫斷路——這是介面沒做，不是藏起來（見五）。
- `marksOf` 對藏起來的敵人不會多露東西：檔位、破損、重創來自 `netBattleView`，它只列我方單位（`u.side !== 'ally'` 跳過）；閃斷、停用來自篩過的狀態。
- 核心過載時給的閃斷、失去回合帶 `by`（加感載時記下的打的人），所以我方打到對方過載後，敵卡也看得到閃斷（和「我方放的」一致）。
- 剩幾回合、層數、`data` 都跟著露出（整筆照抄）。

## 四、改到的既有測試與不變式

- **不變式 2002**（`engine/tests/features/M7-engine-followups-3.test.ts`「不變式 2002」）意思改了，建議新字：
  「**畫面看到的戰鬥**：沒攤開的敵方的狀態只留我方放的（`by` 是我方單位；敵方自己給的、沒寫 `by` 的藏），沒有重創、姿態、監視，生命、感載、機體是 5% 一格的比例、`hidden: true`，功能登記的祕密照藏（abilities 藏 `buffs`）；自己這一方照實；純函式不動狀態；沒有戰鬥時 `battleShown()` 是 null」。
  測試本身沒改也照過（它推的狀態沒有 `by`）。
- **不變式 2075**（`ui/tests/wire/M7-ui-wire-3.test.ts`「2075」）意思改了，建議把最後一句「畫面模型的敵方 `hidden`、狀態是空的」改成「畫面模型的敵方 `hidden`、狀態只有我方放的（開戰時沒有就是空的）」。測試沒改、照過。
- **不變式 2076** 字不用改；它的測試「元件在 hidden 時不畫數字與標記的程式結構」原本檢查 `!isNet.value || u.hidden`，改成檢查 `if (!isNet.value) return []`、而且不再有 `u.hidden` 的那一句（標題跟著改）。
- `ui/tests/battle/UI-BATTLE-TOKEN-1.test.ts`「藏起來的敵人不畫牌子」：只改標題（「不問代幣登錄表、只畫引擎留下的狀態」），斷言照舊過（那個敵人身上沒有我方放的狀態；`tokensOf` 對敵人一問就丟錯，現在也確實沒問）。

## 五、沒做、交回總指揮

1. **我方給敵人的技能 buff 照藏**：abilities 的 buff（`ext.abilities.buffs`）由 `k.battle.secret` 藏，secret 的函式只拿到那一格的值與單位，不知道看的人是哪一方。像「敵方下一次攻擊的命中 −2」掛在每個敵人身上的 buff（`by` 是我方）現在看不到。要露出：核心把 `viewer` 與戰鬥傳給 `hideExt`／secret（`BattleSecret` 多一個參數），abilities 照 `buff.by` 的單位在哪一方篩（cpp-feature）。建議等試玩時看玩家有沒有在意再做。
2. **斷路沒有畫在格子上**（我方、敵方都沒有）：引擎有（`battle.field` 的 `cut:<方>:<格>`、`field.ts` 的 `cutUntil`），畫面的 `BattleCell` 沒有這一欄。要畫是介面單：`battleView` 的格子多 `cut?: { until: number }`，`BattleBoard` 在遮蔽那一列加一個標記（cpp-ui）。
3. 藏起來的單位的小牌子沒有種類的顏色與旗標圖示（`statusChip` 的 `kind` 是空字串）：store 的 `statusRule` 沒有給 `kind`，要補得改 `ui/src/stores/engine.ts`（這張不碰）。小事，可以併到下次動 store 的單。
4. 看到但沒改（既有）：攤開或沒藏的單位身上有管理行動的標記時，內海卡片會同時出現「標記 +2」（`marksOf`）與「標記」小牌子（代幣來源 `net_mark` 的牌子沒有被 `plainStatuses` 濾掉）。藏起來的單位不會（不問 `tokensOf`）。要修是 `BattleBoard.plainStatuses` 多濾 `source === 'net_mark'`（cpp-ui）。
5. 看到但沒改（既有）：`ext.net`（同步檔位、破損、傷害骰少幾顆）沒登記成祕密，藏起來的敵人的這些資料在畫面那一份裡；畫面目前不畫（`netBattleView` 只列我方），所以玩家看不到。之後若有介面直接讀敵人的 `ext.net` 會漏，可以請 netcombat 登記一個 secret 只留 `marked`。

## 新不變式（4104～4106）

1. （不變式 4104）**藏起來的單位身上只留看的人那一方放的戰鬥狀態**：`shownBattle` 對 `viewer` 看不到細節的單位，`statuses` 只留 `by` 的單位在 `battle.units` 裡而且在 `viewer` 那一方的（整筆照抄：剩幾回合、層數一起）；敵方自己給的、沒寫 `by` 的、給的人不在名單裡的藏；放的人退出了照樣留；從敵方看也一樣（只留敵方放的）；攤開、單一目標看穿照舊全部照實；現實、內海同一個函式；純函式。（`engine/tests/core/0kw-shown-natural.test.ts` 第一個 describe 與「完整的局」）
2. （不變式 4105）**豁免的紀錄寫出自然骰**：`run.save` 擲出自然 20 一定過，紀錄寫「<名字> <標籤>：<總值> 對 <DC>，自然 20，過了。」；自然 1 一定不過，寫「…，自然 1，沒過。」；其餘骰面照舊「過了／沒過」，不提自然骰。（同上，最後一個 describe）
3. （不變式 4106）**畫面照引擎留下的狀態畫藏起來的敵人**：`battleView` 對 `hidden` 的單位的小牌子照它的 `statuses` 畫、不呼叫 `tokensOf`；現實的敵卡看得到我方放的狀態、看不到敵人自己的與沒寫 `by` 的；內海的敵卡畫我方打上的停用與管理行動的「標記 +N」，不畫敵人自己的停用、不畫檔位；攤開之後照舊全部畫。（`ui/tests/fixui/0kw-enemy-chips.test.ts`）

## 六、驗證

- `cd engine && npx tsc --noEmit -p .`：0 錯。
- engine vitest：`tests/core/0kw-shown-natural.test.ts`（11）、`tests/features/M7-engine-followups-3.test.ts`、`tests/core/0km-W1.test.ts`、`tests/core/layers.test.ts`、`tests/smoke/m5-layers.test.ts`、`tests/smoke/m6-layers.test.ts`、`tests/whitebox/core-battle-m1b.whitebox.test.ts`、`tests/whitebox/battle-run.whitebox.test.ts`、`tests/features/M3-netcombat-jam.whitebox.test.ts`、`tests/features/M7-perk-stats.test.ts` 全過。
- `cd ui && npx vue-tsc --noEmit`：0 錯。
- ui vitest：`tests/fixui/0kw-enemy-chips.test.ts`（6）、`tests/wire/M7-ui-wire-3.test.ts`、`tests/battle/UI-BATTLE-TOKEN-1.test.ts`、`tests/battle/UI-BATTLE-TOKEN-2.test.ts`、`tests/net/M3-ui-netcombat.test.ts`、`tests/battle/M6-ui-mech.test.ts`、`tests/fixui/UI-FIX-1.test.ts`、`tests/fixui/UI-FIX-2.test.ts`、`tests/net/M7-ui-net.test.ts`、`tests/net/M3-ui-fixbatch.test.ts`、`src/lib/battleView.whitebox.test.ts`、`src/stores/engine.battle.test.ts` 全過。
- `python3 tools/docs/check.py`：0 個問題。
