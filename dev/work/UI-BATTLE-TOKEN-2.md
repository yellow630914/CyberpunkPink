# UI-BATTLE-TOKEN-2（M7-DD7 的介面七項加 M7-engine-H 的 GH-3；總指揮 2026-12-05）

- 交給：cpp-ui。不改 `engine/`；不 commit、不 stash。`ui/src/stores/engine.ts` 這張單獨改。
- 來由：`dev/work/M7-DD7.md`「之後要接的」與總指揮審定、`dev/work/UI-BATTLE-TOKEN-1.md`（UT1、UT2）、ADR 0055、ADR 0054、`dev/work/M7-engine-H.md` 5.2 節與 GH-3。
- 驗收測試：`ui/tests/battle/UI-BATTLE-TOKEN-2.test.ts`（16 條）。
- 規則：元件只編排；顏色、間距用設計代幣；手機與桌機兩種版面都要能用。

## 範圍
1. 戰鬥代幣：`flags`（護衛、嘲諷、潛行）畫成圖示；`flipped: true` 的 buff 改讀這個欄位標「反」，不再看 `unit.ext.abilities.buffs`（UT2）。
2. 灰掉的目標：嘲諷、潛行的原因在 `targets` 與 picks 的 `blocks`，照現有的灰掉樣式顯示。
3. 紀錄的新拍子：護衛（`status` 帶 `data.guard`、`data.charges`）畫成「擋下」；解除（`status.end` 帶 `data.broken`）畫成「現形／解除」，和自然到期分開；`AttackResult.guard { from, to }` 顯示「被 X 擋下」。
4. UT1：回合開始的發作認 `data.turnStart`；拿掉 `battleLog.ts` 裡靠文字樣式推測的那段；`load_dot` 那一拍（`tag: 'load'`）也帶 `turnStart`。
5. 暫時狀態那一列：`ConditionView.vs` 顯示「只對某某」。
6. GH-3：契約面板加「談判」，用 `negotiateBlock`／`negotiateDraft`；同一份契約 7 天一次；不能談時灰掉並顯示引擎給的原因。

## 完成筆記

2026-12-05 完成（cpp-ui）。

### 做了什麼
- **圖示與反轉**（`lib/battleView.ts`、`BattleBoard.vue`、`data/combatIcons.ts`）：`StatusChip` 多 `flags`，牌子名字前面畫盾、喇叭、眼睛（`guard`、`taunt`、`stealth`，自繪的三條路徑，帶 `aria-label` 與 `data-flag`）；滑過去的提示先寫旗標的名字（`FLAG_NAMES`）。身上有潛行旗標的單位整張卡半透明（`CellUnit.stealth`，`data-stealth`）。`flipped` 改讀 `BattleToken.flipped`，`flippedBuffs`（讀 `unit.ext.abilities.buffs`）整段拿掉；名字沒有「反」開頭時牌子後面補一個「反」。store 的 `statusRule` 多回 `flags`（`statusFlags(rule)`）。
- **灰掉的目標**：沒有改元件。原因本來就是 `battlePicks.pickFlow` 把 `blocks` 逐字接成 `reason`、`useBattle` 的 `stateOf` 有原因就畫 `tg-no`；嘲諷與潛行的句子（「…在挑釁，這一步只能選他。」「…潛行中，單點指定不到他…」）已經走這條路。測試用 `pickFlow` 鎖住逐字。
- **紀錄的新拍子**（`lib/battleLog.ts`、`lib/netView.ts` 的 `statusBeat`、`battle.css`）：`TokenBeatKind` 多 `guard`（標籤「擋下」）、`broken`（標籤「解除」；解除的狀態帶潛行旗標時寫「現形」，旗標問 store 的 `statusRule(id).flags`）；兩種都不再套「新上身的狀態」或「自然到期」的樣式。護衛那一拍後面緊接的命中或落空（同一個攻擊的人、打的是護衛的人）字後補「（本來打 X，被 Y 擋下）」，並帶 `guard { from, to }`（`data-guard-from`、`data-guard-to`）。
- **UT1**：`isTurnStartBeat` 改成只認 `data.turnStart === true`；`/）感載 \+/` 那一段與「帶 target、不帶 attacker」的推測全部拿掉。`UI-BATTLE-TOKEN-1.test.ts` 的兩處（標籤名單、發作的假資料）跟著改成帶標記。
- **暫時狀態**：介面原本沒有任何地方顯示 `conditionView`（見問題 UT2-2）；新增 store 的 `contract.conditions(actor?)`、`lib/conditionRows.ts`、`components/ConditionRows.vue`，放在角色對話框概要頁底下「暫時狀態」一塊：名字、還有多久（沒有期限寫引擎的 `ends`）、說明；有 `vs` 的標「只對某某」（名字用角色的名字）。
- **GH-3 談判**：store 的 `contract.negotiateBlock()`（引擎的原因，查不到時退「現在談不了。」）與 `contract.negotiate()`（`commitMade` 包 `negotiateDraft`）；`BoundPanel.vue` 在「主動要一條指令」與「脫身」之間加「談判」一區：按鈕用 `ReasonButton`，不能談時灰掉，旁邊另寫那一句（`data-negotiate-why`）。UI.md 第 11 節的「持約人」列拿掉「提出談判」，新增「談判」一列。

### 測試結果
- `ui/tests/battle`（M6-ui-mech、UI-BATTLE-TOKEN-1、UI-BATTLE-TOKEN-2）加 `tests/contract/M4-ui-contract.test.ts`：4 個檔 66 條全過。
- 相關的 `tests/net`、`tests/wire`、`tests/fixui`、`tests/live/M5-ui-live`、`tests/ai/M7-live-text-ui-2`、`tests/gaps/M7-ui-gaps-world`、`src/stores/engine.battle.test.ts`、`src/lib/battleView.whitebox.test.ts`、`src/lib/battlePicks.whitebox.test.ts`：26 個檔 455 條全過。
- `npx vue-tsc --noEmit`：0 個錯。`python3 tools/docs/check.py`：0 個問題。沒有跑全套。

### 問題

**UT2-1　畫面看不到 `AttackResult.guard`，「被 X 擋下」是從前後兩拍接起來的。**
- 前因：`AttackResult` 只在引擎裡（效果的 `ctx.last`、`attack.after`）；介面拿到的只有報告的拍子。命中、落空那一拍的 `data` 是 `{ attacker, target, weapon, natural }`，沒有 `guard`。
- 後果：現在靠「護衛那一拍後面緊接同一個攻擊的人打向護衛的人的命中或落空」接起來，看起來對（護衛拍子與攻擊那一拍在 `run.attack` 裡是連著記的），但中間若有別的拍子插進來（例：護衛的 `on_attacked` 反應在命中之前記了一拍）就接不上，那一行只剩「擋下」那一拍的字。
- 選項：(a) 照現在；(b) 引擎在命中與落空那一拍的 `data` 加 `guard: <原本的目標 id>`（`ids` 裡多一欄，`run.ts` 一處），介面改讀它。
- **建議** (b)：一行引擎改動，介面就不必猜順序；介面那邊的接法留著當退路。

**UT2-2　暫時狀態那一列原本不存在；放哪裡請總指揮定。**
- 前因：工單寫「暫時狀態那一列：`ConditionView.vs` 顯示…」，但 `ui/` 沒有任何地方用 `conditionView`（搜尋 0 筆）；角色對話框、狀態列都沒有暫時狀態。
- 後果：我新增了一塊放在角色對話框「概要」頁底部（只顯示主角；`contract.conditions(actor)` 可以問別人，但沒有別的入口）。位置與要不要也顯示在狀態列、關係詳情（夥伴）是設計選擇。
- 選項：(a) 照現在（概要頁底部，只有主角）；(b) 另開單：狀態列的小標記、夥伴的關係詳情也顯示；(c) 放到別的頁籤（身體分頁）。
- **建議** (a) 先這樣，試玩覺得藏太深再開 (b)。

**UT2-3　「現形」與「解除」的分別靠查狀態規則的旗標。**
- 前因：解除那一拍的 `data` 是 `{ target, status, broken }`，不說被解除的是不是潛行；介面要標「現形」得用 `status` 去查規則表的 `stealth` 旗標。狀態規則查不到時（內容被拿掉）退成「解除」。
- 後果：功能正確，但畫面多一次查表。
- 選項：(a) 照現在；(b) 引擎在解除那一拍加 `data.flags`。
- **建議** (a)；UT2-1 若改了 (b) 再順手考慮。

**UT2-4　內容還沒有真的護衛、嘲諷、潛行狀態。**
- 前因：M7-DD7「之後要接的」資料那一組（`battle_statuses.json` 加實際的三種）還沒做（cpp-data）。
- 後果：現在玩的時候看不到這些牌子與灰掉的目標；測試用世界包（`role: player`）疊上測試自帶的三個狀態，走的是和編輯器一樣的路。資料進來之後畫面不必改。
- **建議** 照原計畫等資料單。

**UT2-5　（測試備忘，不是缺口）** `store.battle` 是 `battleShown` 的複本（`computed` 快取），改它的 `statuses` 只有畫面看得到、引擎的選單看不到；測試要讓兩邊都看到得從開場的 `BattleSetup` 給單位帶狀態（這張的測試就是這樣做）。

### 改了哪些檔
- `ui/src/lib/battleView.ts`、`ui/src/lib/battleLog.ts`、`ui/src/lib/netView.ts`、`ui/src/lib/useBattle.ts`
- `ui/src/lib/conditionRows.ts`（新）、`ui/src/components/ConditionRows.vue`（新）
- `ui/src/components/combat/BattleBoard.vue`、`ui/src/styles/battle.css`、`ui/src/data/combatIcons.ts`
- `ui/src/components/contract/BoundPanel.vue`、`ui/src/dialogs/CharacterDialog.vue`、`ui/src/stores/engine.ts`
- `ui/tests/battle/UI-BATTLE-TOKEN-2.test.ts`（新）、`ui/tests/battle/UI-BATTLE-TOKEN-1.test.ts`（跟著 UT1 與標籤名單改）
- `docs/art/UI.md`（代幣的那一條、第 11 節契約面板）
- 沒動 `engine/`。工作區裡 `docs/content/LURE_EVENTS.md` 與 engine 底下的改動不是這張單的。

### 使用者本機怎麼看
`cd ui && npm run dev`，開 http://localhost:5317 。
- **談判**：開新局，開局選項打開「示意模式」，起始選「契約人」（bound）；進主畫面後按 T（或工具列的「契約」），右欄「指令佇列」往下，「談判」按鈕在「主動要一條指令」與「脫身」之間。按一次之後按鈕變灰、旁邊寫「…再等 7 天」。
- **暫時狀態**：按 C 開角色對話框，「概要」頁最底下的「暫時狀態」（目前沒有狀態時寫「身上沒有暫時狀態」；有「枕邊話」之類帶 `vs` 的狀態時列上標「只對某某」）。
- **戰鬥的圖示、灰掉、紀錄**：資料裡還沒有真的護衛、嘲諷、潛行（見 UT2-4），所以現在在 `#/combat?enc=warehouse` 看不到牌子。這些畫面由 `ui/tests/battle/UI-BATTLE-TOKEN-2.test.ts` 用測試自帶的狀態驗；等資料單加了之後，用護衛、嘲諷、潛行的技能就看得到。

## 總指揮審定（2026-12-05）
- UT2-1：(b)。引擎在命中、落空那一拍的 `data` 加 `guard: <原本的目標 id>`，交 M7-small-1 一起做；介面等做完後改讀這個欄位。
- UT2-2：(a)，試玩後再看。
- UT2-3：(a)。
- UT2-4：開 DATA-1，資料單包含：護衛、嘲諷、潛行的實際狀態，首領的 `immune:taunt`，夜課 90，GH-13 的七個調校，BP6／DN2-1 的物品標籤與半機娘服裝。
