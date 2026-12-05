# M7-ui-wire-3（把 M7-engine-followups-3 做好的引擎介面接進 ui/；寫的人 cpp-ui，2026-12-05）

- 來源：`dev/work/M7-engine-followups-3.md`「介面要接的」九項與一個紅燈；M7-plan 9.27（DV）、9.29（DY）、9.30（EA～EF）、9.31（EG）、9.33（FA～FE）使用者全照建議。
- 規則：介面只編排；`engine/` 沒動；`ui/src/lib` 沒有新規則。
- 不變式：1924、1925（接 M7-small-al-p 保留的兩號）、2070～2082；2083～2089 保留。測試：`ui/tests/wire/M7-ui-wire-3.test.ts`（27 條）。

## 一、做了什麼

| # | 項目 | 做法 |
|---|---|---|
| 1 | DY 鏈名 | 介面本來就沒有自己用 `detail.chain` 查鏈的地方（`game.chains.get` 只在工坊的「用在哪」，吃模板 id）。紀錄的狀態標記的說明讀 `textInfo().chainName`（引擎已過 `RENAMED_CHAINS`），所以舊紀錄顯示「日常」 |
| 2 | DV／AL | `PortraitFrame`：「先不管」`data-stale-snooze`（標 `data-judge-free`）；store `images.snooze(key)` = `game.images.snooze` 後重讀那張圖的 stale；沒有立繪可記時提示一句 |
| 3 | EG | `NewGameScreen` 第 4 步讀 `creationBlocks` 那一條的 `over`（`skillsOver`）；`AbilitiesStep` 讀 `summary.xp.over`；`M7-ui-creation-knobs.test.ts` 紅燈改成比開頭 `建角時單項最高 N 級：`，並把比原始碼的那條跟著改 |
| 4 | EP | 新元件 `components/UncheckedNote.vue`：`narration.unchecked` 有字才畫（標籤「沒過格式檢查」、展開原因、「重寫」走 `rewriteText`，不能的原因是 `rewriteBlock`）；LogView 每則掛一個，store 加 `uncheckedOf` |
| 5 | EA | store 的 `battle` 改讀 `game.battleShown()`；`lib/battleView.ts` 帶 `hidden`（單位、機體、和人重疊的東西）；`BattleBoard` 在 hidden 時生命、感載、機體只畫條（`data-bar-only`）、不寫數字、機體的護甲回灌剩幾回合不畫、標記不畫、aria-label 不報數字；`mechOf` 對藏起來的敵方機體只留主砲標的格。戰鬥紀錄照舊（FA (a)） |
| 6 | 8a | store 加 `textInfo`；LogView 的工具列只在 `written` 畫；系統行標記：`quiet`「不寫正文」、`off`「沒有正文」、`merged`「併進上一樓」（說明是 `why` 加鏈名）；`none` 與找不到不標 |
| 7 | 8b | `quest.markerSet` 的牆報板改 `questFx.boardsHere(game.k, game.state, w.block.id)` |
| 8 | 8c | `pendingTarget` 多收 `who`：有 `who` 直接開那位中間人的店，沒有才用 `fixer.job`，再沒有開第一位 |
| 9 | 8d | `lib/pendingView.ts` 的 `pendingCallable`；store 的 `event.callBlock`、`event.call`（`commitDrafts(() => callEvent(…), '叫出來')`）；`PendingDialog` 的 `director:deferred:` 列多「叫出來」（`ReasonButton`，灰掉的原因是 `callEventBlock`；成功後這個對話框關掉讓事件視窗接手） |

## 二、改了的檔案

新增：`ui/src/components/UncheckedNote.vue`、`ui/tests/wire/M7-ui-wire-3.test.ts`、本工單。
修改：`ui/src/stores/engine.ts`、`ui/src/components/LogView.vue`、`ui/src/components/image/PortraitFrame.vue`、`ui/src/components/combat/BattleBoard.vue`、`ui/src/lib/battleView.ts`、`ui/src/lib/pendingView.ts`、`ui/src/dialogs/PendingDialog.vue`、`ui/src/screens/NewGameScreen.vue`、`ui/src/components/creation/AbilitiesStep.vue`、`ui/tests/creation/M7-ui-creation-knobs.test.ts`、`ui/tests/battle/M6-ui-mech.test.ts`、`ui/tests/net/M3-ui-netcombat.test.ts`（這兩支原本斷言敵方的數字與狀態，改成開局設 `field['reveal:foe']`，意思是「攤開之後照實畫」）、`docs/art/UI.md`（3.2、4、14、15.4、第 1518 與 1520 行的待接說明）、`docs/log/DECISIONS.md`、`dev/invariants.md`、`dev/work/M7-plan.md`。

## 三、測試

- 新測試 27 條全過。相關舊測試（`tests/battle`、`net`、`creation`、`log`、`image`、`chains`、`pending`、`deferred`、`ai`、`followups`、`commission`、`sites`、`scene`、`curtain`、`live`、`quest`、`world`、`opinion`、`fix`、`fixui`、`gaps`、`src/stores`、`src/lib`）除 `M4-ui-followups` 一條單獨跑會過、成套跑時逾時（5 秒，疑似機器忙）外全過。
- `vue-tsc --noEmit`：ui 沒有錯。`../engine/src/shell/forms.ts` 曾報型別錯（M7-log-memory 同時在改 engine，不是這張單）；後來重跑沒有了。
- 沒有 DOM 的測試看不到真畫面，所以另外用真瀏覽器看了（vite 5733，已關）：`/tmp/claude-0/-home-user-CyberpunkPink/59ded358-0440-5225-ba4d-18b6cdad343b/scratchpad/wire3-shots/`（`desk-` 1280×900、`phone-` 390×800，deviceScaleFactor 2）：`*-1-log-marks.png` 紀錄的「不寫正文」「併進上一樓」標記、`*-2-combat-hidden.png` 戰鬥畫面敵方只有條沒有數字。量到：敵方卡片 4 張都 `data-hidden`、沒有 `data-hull-hp`、敵方 `.num` 為 0；沒有 console 錯誤。

## 四、引擎要補的

1. **第 6、7 步的「超出 N」**：`CyberStep` 的義體點數（`:over="Math.max(0, -summary.cyber.left)"`）、`NewGameScreen` 的特質點（`:over="Math.max(0, -tr.left)"`）介面還是自己用剩餘點數算。引擎目前只給第 4、8 步的 `over`。要請 cpp-architect 給 `creationSummary().cyber.over`、`perks` 的超出（或 `creationBlocks` 那兩條帶 `over`）。
2. **`TextInfo` 沒從 `@engine/src` 匯出**：LogView 用 `ReturnType<typeof eng.textInfo>` 湊型別（分層測試只准 import `@engine/src`、`features`、`core`、`data`）。建議 `engine/src/index.ts` 匯出 `TextInfo`。
3. **`mechOf` 的縮減只能驗程式結構**：`TEST_HULL` 的機體不是真機甲（沒有 `mech_ready`），`mechView` 回 null。真的敵方機甲要有 mech 內容才能測；現在是看原始碼加人工確認。
4. **沒看到介面在重算規則的新地方**：本次碰到的檔案裡，`ui/src/lib` 沒有需要搬進引擎的規則。第 6、7 步的剩餘點數相減是上面第 1 點。

## 五、待決題（等使用者；目前照「建議」做了；編號從 GA 起）

- **GA. 紀錄上的狀態標記要不要每則都顯示**。前因：日常、輿論戰的一步、同地方的走動都是「不寫正文、併進上一樓」，連續幾十則的時候每一則系統行都多兩個小標，有點吵。選項：(a) 照現在每則都標，說明放在 `title`／(b) 只在滑過或展開時才看到／(c) 設定裡加一個開關。建議：(a)，試玩後再看吵不吵。
- **GB. 「叫出來」成功之後待處理對話框要不要保留**。前因：事件視窗自己打開並擋住操作，對話框留著會疊在事件視窗後面。選項：(a) 關掉讓路（現在）／(b) 保留，事件做完回來還在。建議：(a)。
- **GC. 藏起來的敵人卡片要不要明寫「看不清」**。前因：現在只是條沒有數字，旁邊沒有字；新手可能以為是壞了。選項：(a) 只有條（現在，滑過條的 `title` 寫「只看得出大概」）／(b) 卡片角落加小字「？」。建議：(a)，等試玩回饋。
