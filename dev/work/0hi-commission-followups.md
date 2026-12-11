# 0hi 工作紀錄：0ew-6 後續與跨街區帶路（含 0i2）

來源：`dev/待修清單.md` 的 0hi、0i2；`dev/work/0ew-6-ui-dialogs.md`；`dev/work/0hj-0hb-0hc*.md`；0h9 與 batch3（0i6）回報。
規則：不 commit；新不變式一律「（待編號）」，總指揮編號；不改待修清單、invariants、DECISIONS。

## 一、做了什麼

### 1. 引擎 BranchView 成功率與警戒代價；StageDialog 接上
- `engine/src/features/commission/run.ts`：`BranchView` 多 `roll?`（`{ skills, dc, dcs, chance }`：潛行、交涉才有）、`alert_cost`（沒成功警戒加多少＝`stealth_fail_alert`，強攻、連動、踩點的路是 0）、`fail_text`。`chance` 的算法：自然骰 1～20 逐點算，每種技能的差取最好的，用核心 `computeDegree` 判成功（和 `chooseBranch` 實際擲法同一套）。`chooseBranch` 改用同一組 `rollSkills`／`rollDcs`，行為不變。
- 沒揭開的路：`CommissionView.hidden`（條數，只在選了面、選路時才非 0）；名字與條件不給。畫面寫「還有 N 條路沒揭開，踩點之後才看得到。」
- 每一段警戒與追蹤度：`Run.open`、`Run.stage_log`（`StageLogEntry`：`stage, face, branch?, alert_from, alert_to, trace_from, trace_to`），進副本與每個里程碑記；`CommissionView.stage_log`。「上一段做完了」多一行「警戒 20 → 35（+15）；追蹤度 0 → 2（+2）」。
- UI：`StageDialog.vue`、`lib/commissionFlow.ts`（`chanceText`、`rollLine`、`hiddenText`、`stageLogText`）。舊的 `ROLL_TEXT`（只寫「出發時擲潛行」）拿掉。

### 2. 內海重來打贏後落到空白頁
- 根因：待處理的戰敗入口（`App.vue` 的 pending 監看）在已經站在 `/netcombat` 時還是推 `/combat?from=<整個網址>`，換成 `/netcombat` 之後 from 套了一層（`/netcombat?from=/subnet`）；重來打贏，`netBattleLeaveTo` 把這個套住的網址當離開的頁，回到 `/netcombat`，空白。
- 修：`lib/battleReturn.ts` 新 `unwrapFrom`（沿 from 往回拆，最多四層，拆不出能用的就是 `/`）；`battleReturn`、`netBattleLeaveTo` 都先拆；`App.vue` 已在戰鬥頁時不再推 `/combat`。

### 3. 同一委託兩個名字
- 先查：0hw（0f2）之後接案時 `commission.name = job.title`（`fixer/board.ts accept`），副本、日誌、委託單都讀同一個；任務給的委託（押金）沒有中間人的委託單，名字只有副本自己一個；畫面 `jobTitle` 是「委託單的標題，否則副本的名字」。**現在查不到兩個名字，沒有改程式**。補一個測試鎖住（`0hi-commission-followups.test.ts`）。接案前的「委託單」標題與接案後 AI 重寫的標題不同是設計（接案時才問 AI），不算兩個名字。

### 4. 跨街區的「下一步」沿街區帶路
- 引擎 `shell/whereabouts.ts`：新 `routeToBlock(k, state, blockId)`（`{ block, here, next, hops, path[] }`，沿街區之間的走道 BFS，不看橋現在封不封）、`routeToHome(k, state)`（家所在街區＋有設施的那一間）；`whereNowView` 改用它。
- store：`ui/src/stores/engine.ts` 的 `people.routeToBlock`、`people.routeToHome`（只多這兩行與 import）。
- UI：
  - `lib/questNext.ts`：`tripToPlace`（在這一塊走到設施、在別的街區走向通往下一塊的出口並說一共要過幾個）、`placeBlockOf`、`markerOfOpen`；`nextStepMarkers` 新參數 `shown`（這塊街區標記已經列了的點不重複）。
  - `MainScreen.vue`：`pickMarker` 對 `block`／`bridge`／`home` 走 `goToPlace`（每過一個出口，再點同一列接著走）；「下一步」那一節不再因為這塊街區有標記就消失（0i6：「跟著」那列消失、過第一個出口後沒處可點）；接 `ui.guideReq`。
  - 備忘錄沒反應：`QuestJournal.vue` 開著、有寫在哪的任務點多「帶我去」鈕（`data-journal-guide`），點了關掉備忘錄、回主畫面並照同一套帶路（`stores/ui.ts` 新 `guideReq`、`requestGuide`）；開著但做不了的點寫「還缺：…」（`data-journal-waiting`）。

### 5. 0i2
1. **AI 模式聊天、誘惑成功的親密度下限**（`shell/ai/freeAction.ts`）：`finalReward` 新 `withAffinityFloor`：`npc_chat`、`npc_seduce` 的成功或大成功，若算關係（relate）與寫結果（reward）都沒給目標親密度的變動（或是 0），補規則表 `tableEffects` 的數字（聊天 +2／+4、誘惑 +3／+5），用同一套效果結算；AI 給了非 0 就照 AI 的，不拉高；失敗不補。
2. **任務日誌不在家時列「回家」**（`features/quest/views.ts`）：`QuestWhere.kind` 多 `'home'`；`OpenNodeView.waiting`（還缺什麼，非旗標條件的 `describe` 接起來）；缺的是 `at_home` 而且這一點沒寫 `at` 時，`where` 是 `{ kind: 'home', id: 'main', name: '回家' }`，畫面（右欄下一步、備忘錄）照它帶路。記憶卡（org_pleasure 第 4 點）就是這一種。
3. **event_seed 與 repeat_days 7**（`features/director/model.ts eligibleEvents`）：實測**會互相擋**（上一次放過的事件被 `event_seed` 重新排上，7 天內被 `repeat_days` 擋掉，這一次白排）。修：`event_seed` 長出來的那一次略過 `repeat_days`（`o.seeded !== true` 才查）；其餘條件照查。

## 二、改了哪些檔

引擎：`src/features/commission/{run,model,view,index}.ts`、`src/features/quest/views.ts`、`src/features/director/model.ts`、`src/shell/whereabouts.ts`、`src/shell/ai/freeAction.ts`
UI：`src/App.vue`、`src/stores/engine.ts`（兩行）、`src/stores/ui.ts`、`src/screens/MainScreen.vue`、`src/components/commission/StageDialog.vue`、`src/components/quest/QuestJournal.vue`、`src/lib/{battleReturn,netrunView,commissionFlow,questNext}.ts`
文件：`docs/systems/{COMMISSIONS,DATA,EVENTS,NPC_SYSTEM}.md`、`docs/art/UI.md`（都標暫定）
測試（新）：`engine/tests/features/0hi-commission-followups.test.ts`（11）、`engine/tests/features/0hi-seed-repeat.test.ts`（3）、`engine/tests/shell/0i2-affinity-floor.test.ts`（10）、`ui/tests/fix/0hi-ui-followups.test.ts`（14）
測試（改）：`ui/tests/commission/0ew-6-dialogs.test.ts`（成功率與代價）、`ui/tests/fix/0h9-quest-next.test.ts`（下一步一直列）

沒有改資料、沒有重建資料包。沒有新的效果種類、掛點或報告欄位（`BranchView`／`CommissionView`／`OpenNodeView` 加欄位是視圖，不是核心）。

## 三、新不變式（3131～3136）

- 3131：選路的成功率與沒成功的警戒代價是引擎 `branchViews` 算的：`roll.chance` 與 `chooseBranch` 實際擲法同一套，畫面不估；沒揭開的路不洩漏名字，只給條數。
- 3132：`stage_log` 每一段一筆：開始與做完的警戒、追蹤度；第 N+1 段的起點等於第 N 段的終點。
- 3133：`event_seed` 長出來的事件略過 `repeat_days`（其餘條件照查）。
- 3134：AI 開著、聊天與誘惑成功時，relate 與 reward 都沒給親密度就補規則表的數字；AI 給了非 0 的不改。
- 3135：開著但現在做不了的任務點有 `waiting`；缺「在家」又沒寫地點的點，下一步是 `home`。
- 3136：戰鬥離開的頁（`battleReturn`、`netBattleLeaveTo`）永遠不是戰鬥頁，套了幾層 from 都拆回原頁。

## 四、測試結果

- engine `npx tsc --noEmit`、ui `npx vue-tsc --noEmit`：乾淨。
- engine：`0hi-commission-followups`、`0hi-seed-repeat`、`0i2-affinity-floor`、`0hw-commission-leftovers`、`M2-commission-run`、`0ew-3-commission`、`0eh-deposit-commission`、`M6-quest`、`M6-quest-run`、`M6-fix-quest-people`、`M6-quest.whitebox`、`M6-director-seams`、`M7-engine-G`、`tests/core/layers`、`smoke/m5-layers`、`smoke/invariants-doc`：全過。
- ui：`0hi-ui-followups`、`0ew-6-dialogs`、`0ew-6-flow`、`0ew-5-run-mode`、`0ew-5-run-screen`、`0h9-quest-next`、`0fv-battle-return`、`0ew-7-subnet-runhead`、`M3-ui-dive`、`tests/quest`、`0hw-commission-leftovers`、`0hd-misc-ui`、`0bc-main-controls`、`M3-fix-ui`、`M2-ui-world`：全過。
- `python3 tools/docs/check.py`：0 個問題。
- 先確認過會失敗：0i2 下限測試去掉修正有 4 個失敗；event_seed 測試去掉修正，重排的事件當天不出。
- 沒跑整套測試、沒有真 AI。

## 五、給測試 session 的重驗步驟（瀏覽器）

1. **選路數字**：接一件委託、出發，選現實面。潛行與交涉那兩列應寫「出發時擲 X・成功率約 N%」，下一行寫「沒成功警戒 +10，照強攻走。」；強攻寫「不擲骰」。成功率要落在合理範圍（同一把技能高的人高）。同一個存檔多次出發統計過關比例，應在 N% 附近。
2. **沒揭開的路**：有踩點揭開的路的委託，沒踩點時選路對話框底下應寫「還有 N 條路沒揭開…」，名字不出現；踩點之後那條路列出來，N 少一。（押金委託本來就沒有踩點的路，不會出現這行。）
3. **每段變化**：做完第 1 段到第 2 段開頭，「上一段做完了」應有「這一段：警戒 a → b（+x）」；有內海階段的委託再加追蹤度。第 2 段起點的警戒等於第 1 段的終點。
4. **內海重來**：內海戰鬥輸掉、按重來、打贏；離開後應回子網或原頁，不是空白頁。再試：戰敗後從待處理清單進戰敗入口、重來、打贏。
5. **一個名字**：接中間人的委託，委託單、主畫面抬頭、副本日誌、結算都是同一個標題。
6. **跨街區帶路**：接有「去某街區／回家」任務點的任務（記憶卡 org_pleasure 在不在家都試）。在別的街區時右欄「下一步」要列出，點一列：toast 說到哪、一共過幾個出口，並走向出口；過了出口再點接著走，直到到達。走到有標記的街區，「下一步」那一節仍在（標記已列的點不重複）。「跟著」人的那列也不能消失。
7. **備忘錄**：備忘錄「任務」頁的開著的點有「帶我去」，點了備忘錄關掉、回主畫面並照右欄同一套帶路；做不了的點寫「還缺：…」（例如要在自己的住處）。
8. **AI 模式聊天／誘惑**（真 AI）：成功時 relate 沒給親密度的那一回，報告應出現 +2（大成功 +4）／+3（+5）的變化，不是 +0；AI 自己給了數字就照它的。
9. **event_seed**：給一件有 `repeat_days` 的事件，用 `event_seed` 在 7 天內重排，下一個觸發點應直接放出來。

## 六、要使用者決定的事

1. **沒揭開的路要不要顯示條數**：UI.md 原本寫「不存在」。我給了條數（「還有 N 條路沒揭開」），好處是玩家知道踩點有用，壞處是洩漏有隱藏路徑。不想洩漏就把 `StageDialog` 的 `hiddenNote` 拿掉（一行）。建議保留。
2. **親密度下限只補沒有的**：AI 給了 +1 就照 +1，不拉到 +2。若要「至少 +2」，要改成取較大值；我選前者是怕蓋掉 AI 刻意給的小數字（例如關係很淺時）。
3. **`event_seed` 一律略過 `repeat_days`**：所有 `event_seed` 長出來的事件都這樣，不分事件。若有事件想要「連續出現也要隔 7 天」，要另外加欄位。
4. **`stage_log` 只記每段開始與結束的警戒、追蹤度**，沒有「這一段中途到過多少」（總的到過值仍在原本的 `peak`）。要每段的峰值要多記一欄。
5. 跨街區帶路只管街區、橋、回家與跟著人走的點；要地（site、area）與內海（net）的點仍只說「到某某去」，因為它們沒有街區座標可帶路（要的話要先給它們一個入口街區）。
