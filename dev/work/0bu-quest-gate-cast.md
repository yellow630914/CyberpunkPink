# 0bu：任務場景走 scene_gate 時 cast 是空的（Q7）、成功那一拍 trigger 沒說這一步寫好要進場景（Q6）

來源：測試 session 的 0bt 重驗（分支 claude/0s-real-ai 的 `dev/待修清單.md`，Q6～Q7）。執行：cpp-feature。不打真的 API；真 AI 重驗交給測試 session。

- 狀態：完成（待總指揮驗收）
- 改動的路徑：
  - `engine/src/shell/ai/eventGate.ts`（`castStateOf` 搬進來；`eventGateInput`、`applyGate` 看套過草稿的狀態；`questLeads`）、`engine/src/shell/draftChains.ts`（`castStateOf` 改從 eventGate import）、`engine/src/shell/ai/sceneTasks.ts`（`GateInput.trigger.leadsOk`、`gateTriggerLine`）。沒有改核心（L0～L5）。
  - 設計書：`docs/systems/PROMPTS.md`（5.5 節 scene_gate 的變動後段）。
  - 測試：`engine/tests/shell/0bu-quest-gate-cast.test.ts`、`engine/tests/features/0bu-quest-gate-cast.test.ts`（新）；`engine/tests/shell/0bt-gate-leads.test.ts` 只加一行註解（事件那條路的測試仍鎖「成功一字不變」）。
- 不可以做的事：不改核心；quest 不 import scene、npcs；不動 `ui/`（含 `engine.ts`）、`dev/待修清單.md`、`dev/invariants.md`、`docs/log/DECISIONS.md`；不變式寫「(待編號)」。
- 最高準則：不審核、不改寫玩家匯入或寫的任何東西。這裡只是把資料寫的事實（場景對象、這一步寫好要進場景）交給 scene_gate；進不進仍由 AI 判，`GATE_RULES` 不動。

## 一、Q7：任務場景的 gate 輸入 cast 是空的

### 現象
os_selin、os_ayame（對象是固定 NPC、不在隊伍）：scene_gate 的 `<input>.cast` 是空的。AI 第一次照 <trigger> 寫 `circles: [["pc","npc_selene_wu"]]`，被驗證擋下（「circles：只能用 <cast> 裡的人與主角」），第二次改寫 `[["pc"]]` 才過；而且看不到對方的親密度與傾向。

### 根因
cast 的組法本身沒錯：`gateInput` 取場景設定的 `with`／`circles`（`castOf`，去掉主角），再**從 state.actors 查**名字、親密度、傾向標籤。任務這條路是空的是因為**查的是鏈開始時的狀態**：

- 0br 讓任務場景的固定 NPC 在結算時才經 `director.cast` 請到場，他的 `actor.add` 排在**這份任務草稿的 changes 裡**，要到 commit 才進 state.actors。
- scene_gate 是在 commit 之前問的（鏈的 gate 那一步，`eventGateInput(k, ctx.state, draft)`），這時 state.actors 還沒有他，`gateInput` 的 `filter((id) => !!state.actors[id])` 把他濾掉，cast 空了。
- 事件的場景沒有這個問題：事件的登場角色在導演開事件時就先 commit 過。成人行動那條鏈（`sceneChains.ts`）早有同類做法：`sceneStateOf` 先套上行動的起手變更（待修 #27）。打工第一次生雇主、算關係也是同一種缺口，已有 `castStateOf`（待修 #26）。

另一個同源的缺口：`applyGate` 把 AI 交的 circles 換進設定前要過 `startProblems(k, state, setup)`，同樣用 commit 之前的 state，對象還不是角色就判有問題，AI 的答案被丟掉、退回照寫的設定。一併改。

### 做法
- `castStateOf`（原在 `draftChains.ts`）搬到 `eventGate.ts`（`draftChains` 本來就 import eventGate；反過來會循環），`draftChains` 改從那裡 import，行為不變：草稿有 `actor.add` 時才複製一份套過草稿的狀態，同一份草稿與狀態只算一次，套不起來退回原本的。
- `eventGateInput`：`gateInput(k, castStateOf(k, state, draft), …)`；`applyGate`：`startProblems` 用同一份狀態。草稿沒有 `actor.add`（事件、AI 一般情況）時是原本那一份狀態，行為不變。
- cast 的內容照 `gateInput`：選項場景的 `with`／`circles` 裡的人（不含主角），帶名字、稱呼、親密度、傾向標籤（已依內容篩選刪過），和事件場景一致。

## 二、Q6：bq_jo_3「用平穩的口氣下令」大成功 3 次 1 進 2 不進

### 現象與判斷
成功那一拍 <trigger> 只有結果的摘要，沒有提到這一步寫好要進場景；加上 cast 是空的（Q7），AI 沒有關係與傾向可以判，所以進不進幾乎看運氣。0bt 查證過引擎沒問題（成功一律帶場景），這一步補資訊。

### 做法
- 任務點或任務選項寫的場景（開出來的 launch 的 `origin.ext.quest`），這一拍不是失敗時，`trigger.leadsOk: true`；`gateTriggerLine` 多一行「這一步寫好了：這個結果本來就走向這一場。」（場所之後、被迫之前；措辭不含「失敗也算」）。
- 為什麼任務一律說：任務場景的 launch 只有在 `adult_scene.when` 對得上這個結果時才會有（`sceneWhen`），所以有這筆 launch 就表示「這個結果本來就走向這一場」，是資料寫的事實。
- 失敗那一拍仍是 0bt 的 `leads`（「失敗也算…」），優先於 `leadsOk`。
- 事件的場景（沒有 `origin.ext.quest`）成功那一拍一個字不多（0bt 鎖著的行為）。
- gate 仍是 `ai`：輸入沒有替它決定的欄位；`GATE_RULES` 的規則文字沒動（動它會變所有 scene_gate 請求的 system）。

## 測試

- `engine/tests/shell/0bu-quest-gate-cast.test.ts`（9 條）：草稿生了對象時 cast 有他（名字、親密度、傾向標籤、主角不在裡面、不改原本的狀態）；AI 第一次照 cast 寫 `circles: [[主角, 對象]]` 通過驗證；沒套草稿的對照（修之前的現象：cast 空、同樣的 circles 被擋）；`castStateOf` 沒有 `actor.add` 時是同一份狀態；`applyGate` 用套過草稿的狀態驗 AI 的 circles；`leadsOk` 只給任務的場景成功、失敗給 `leads`、事件不給；`gateTriggerLine` 的行文與順序；輸入不替 AI 決定。
- `engine/tests/features/0bu-quest-gate-cast.test.ts`（3 條，讀正式包）：os_selin、os_ayame 走到「搭上」擲過檢定後，gate 輸入的 cast 就是 `[對象]`、AI 第一次寫 `[[主角, 對象]]` 通過、trigger 有「這一步寫好了：這個結果本來就走向這一場。」；bq_jo_3 第一個選項成功時 `leadsOk`、行文不含「失敗也算」、cast 有喬。

## 請測試 session 重驗

1. os_selin、os_ayame、bq_jo_3：scene_gate 的 `<input>.cast` 應有對象（名字、親密度、傾向標籤）；AI 第一次寫 `circles: [["pc","<對象>"]]` 應直接通過（不再多一次呼叫）。
2. bq_jo_3「用平穩的口氣下令」大成功：<trigger> 應多「這一步寫好了：這個結果本來就走向這一場。」；多跑幾次看進場景的比例，不進時貼 scene_gate 的 `reason`（那是 AI 對關係與情境的判斷，程式不替它決定）。
3. AI 交的 circles 現在不會因為對象「還沒到場」被 `applyGate` 丟掉：看實際開出來的場景是不是照 AI 給的性質與分圈。
