# 0eb：`Game.textsIdle()` 不等開場白的錨與 `rewriteText`（T1）

來源：待修 0eb（`dev/待修清單.md`；測試 session T1，分支 `claude/0s-real-ai` 的 `engine/tests/real-ai/verify-0cw-fallback.test.ts` 與 `dev/reports/0s-verify/0cw-fallback.md`）：`textsIdle` 回來時錨還在 writing，開場白在 0.5 秒（失敗）／8.5～11.5 秒（重寫）之後才寫好。
執行：cpp-architect（總指揮派）。不打真的 API；真 AI 重驗交給測試 session。

- 狀態：完成（待總指揮驗收、提交）
- 規格出處：`dev/adr/0104`（這一張的決定）、`dev/adr/0032`（即時正文、寫正文在套用之後）、`dev/adr/0095`（開場白）；`dev/test-harness.md` 第 4 節（補了一條）。設計書沒寫 `textsIdle`／`textIdle`（API 層），不用改。
- 最高準則：只動「等」，不碰任何正文與玩家的字。

## 一、查證：`textsIdle` 以前等什麼、每一條寫正文的路走哪裡

引擎有兩個名字很像的函式：`textsIdle()` 只等文字槽（`this.textFiller.idle()`）；`textIdle()` 照即時正文的登錄表等 writing 的那幾條。

| 寫正文的路 | 入口（`engine/src/shell/`） | 以前 `textsIdle` | 以前 `textIdle` | 現在（兩個都） |
|---|---|---|---|---|
| 任務鏈套用之後寫正文那一段 | `ai/chain.ts` `ChainRun.startText`（`textBegin`／`textEnd`） | ✘ | ✔（`run.textDone`） | ✔ `ChainEnv.textJob` |
| 潤色 | 同上（`withPolish` 把 polish 接在 text 後面，同一段） | ✘ | ✔ | ✔ |
| `rewriteText`：記憶體裡的鏈整段重跑；`retryStep('text')` | `ChainRun.retryText` → `startText` | ✘ | ✔ | ✔ |
| `rewriteText`：照報告寫一段新的（讀檔後、更早的樓、開場白的錨） | `game.ts` `writeFromInput('rewrite')` | ✘ | ✔（`entry.done`） | ✔ |
| 開場白（0cw） | `game.ts` `startOpening` → `writeFromInput('opening')` | ✘ | ✔ | ✔ |
| 續寫、重寫 | `game.ts` `moreText`（沒有即時正文；只有 `moreBusy`） | ✘ | ✘ | ✔ |
| 文字槽（散文槽、戰鬥回合的小段、`fillTexts`、槽的 `rewriteText`） | `texts.ts` `TextFiller`（`filler.ts`） | ✔ | ✘（那一條的 `done` 是 `Promise.resolve()`，空轉 64 輪就回來） | ✔ |
| 填表 | `forms.ts` `FormFiller` | 不是正文 | — | 照舊 `formsIdle` |
| 生圖、判讀（`readIntent`）、填表的讀（`readForm`） | — | 不是正文／呼叫的人自己等 | — | 不收 |

T1 的原因：dev/test-harness.md 第 4 節（M5）叫測試用 `textsIdle`，測試 session 的 `verify-*`、`origin-door` 都照它；開場白與重寫走 `writeFromInput`／`retryText`，只有 `textIdle` 等得到。

## 二、改法（dev/adr/0104）

1. **登記處** `engine/src/shell/work.ts`（新）：`WorkSet` 的 `track(job)` 登記一份工作（回傳原本那一個 Promise）、`watch(source)` 接上自己記著在跑的來源、`idle()` 等到全部落定（等的時候新登記的也等；落定就算，寫好、失敗、被拒、被停掉、逾時都一樣；永遠不丟錯；寫壞的來源轉滿 `IDLE_ROUNDS` 輪就回來）。
2. **Game 的 `textWork`**：
   - 任務鏈：`ChainEnv.textJob(run, job, phase)`（新的掛點；`ChainRun.startText` 建好這一輪的工作之後叫）。
   - `writeFromInput`：登記 `entry.done`（開場白、照報告重寫）。
   - `moreText`：整個呼叫登記；本體改名 `moreTextNow`（private），對外不變。
   - 文字槽：`this.textWork.watch(this.textFiller)`。
3. `textsIdle()` 等 `textWork`；`textIdle()` 改成 `return this.textsIdle()`（同一件事，兩個名字都留著）。
4. **以後新加的寫正文路徑**：把那一份工作的 Promise 交給 `this.textWork.track(...)`；在 Game 外面跑的，照 `ChainEnv.textJob` 開一個 hook 交進來。不靠即時正文的狀態。

## 三、改了哪些檔

- 外殼：`engine/src/shell/work.ts`（新）、`engine/src/shell/game.ts`、`engine/src/shell/ai/chain.ts`
- 測試：`engine/tests/shell/0eb-texts-idle.test.ts`（新，24 項）
- 文件：`dev/adr/0104-…md`（新）、`dev/test-harness.md` 第 4 節（補一條）、本檔
- 沒動：核心、功能、`ui/`、`engine/data`、`engine/packs`、`docs/`、`dev/invariants.md`。存檔格式、報告、亂數、回退都不變。模組層級沒有新的 let／Set／Map（`WorkSet` 的狀態在實例上），`0dj-step-queries` 的 GUARDS 不用加。

## 四、不變式（2949～2952）

- 2949 ①`Game.textsIdle()` 回來時，沒有一則正文是 writing：任務鏈套用之後寫正文那一段（含潤色）、`rewriteText`（整段重跑與照報告寫）、開場白的錨、`moreText`（續寫、重寫；呼叫的人沒等也一樣）、文字槽都已經落定（寫好的寫回報告；判定中先留著的是 done）。
- 2950 ②寫失敗、被拒、逾時、被停掉（`stopText`、`stopAllText`）、`moreText` 丟錯都讓 `textsIdle` 回來；沒有在寫時馬上回來。
- 2951 ③`Game.textIdle()` 與 `Game.textsIdle()` 等的是同一件事。
- 2952 ④登記處（`WorkSet`）：等登記的工作與接上的來源全部落定（失敗的也算），等的時候新登記的也等；`track` 回傳原本那一個 Promise；寫壞的來源（`pending` 不是 0、`idle` 馬上回來）不卡死。

## 五、測試

`engine/tests/shell/0eb-texts-idle.test.ts`（24 項，假服務商；`hold` 讓串流停在一半，放行之前 idle 不能回來）：
- ①開場白的錨；`rewriteText` 三種（記憶體裡的鏈整段重跑、讀檔之後照報告寫、開場白的錨沒寫成之後重寫）；`moreText` 續寫、重寫（呼叫的人沒等）；潤色（寫正文寫完、潤色還在寫）；一般的寫正文。回來時那一則不是 writing、正文寫回了。
- ②散文槽：`textsIdle`、`textIdle` 各一條都等到；`textIdle` 也等開場白。
- ③失敗：開場白被拒、逾時（`hang`＋閒置上限 30 毫秒）、網路錯誤；任務鏈被拒、重寫逾時；續寫被拒、逾時；`moreText` 模式寫錯丟錯；`stopText`、`stopAllText`；沒有在寫。
- ④`WorkSet` 的單元：失敗的也算、等的時候新登記的也等、來源、寫壞的來源轉滿輪數就回來、不是 Promise 的。
- 改之前（`textsIdle` 只等文字槽、`textIdle` 用舊的迴圈）跑這一檔：15 項失敗（①全部、②的 `textIdle` 散文槽、③除了「丟錯」「沒在寫」的全部）；改之後全過，連跑三次穩定。

跑過的：`tests/shell`（43 檔 787 項全過）、`tests/smoke`（37 檔 460 項全過）、`npm run layers`（30 項過）、`tests/features/0dj-step-queries`（35 項過）、`npx tsc --noEmit`（src 0 個錯；tests 有別張單的既有錯，這一張的檔沒有）。另外跑了 boundary／whitebox／features 裡用到 `textIdle`／`textsIdle` 的 21 檔：**紅 3**，都在 `tests/boundary/ai-tasks-2.5-effects.boundary.test.ts` 的三條性質測試，21 檔一起跑時超過 30 秒時限；單獨跑全過，且修改前後同一檔各量一次時間相同（約 12、16、12 秒），是負載造成，不是這張的改動。

## 六、介面（ui）的等法（查了，沒改）

- `ui/src/stores/engine.ts` 的 `textIdle`（1023 行附近）包 `game.textIdle()` 再 `refreshLive()`；`ai.idle`（3868 行附近）包 `game.textsIdle()`，註解寫「背景的文字槽都結束了」——現在其實等全部寫正文的工作，下次有單改這個檔時順手把註解改成「背景寫正文的工作都結束了（引擎的 textsIdle，和 textIdle 同一件事）」。
- 畫面元件都不等這兩個：寫作中、寫好、失敗照 `game.onLive` → `refreshLive` 抄 `liveTexts`／`textInfo`，所以介面的行為不變。只有 ui 的測試（`ui/src/stores/engine.test.ts`、`ui/tests/**` 裡用 `textIdle`／`ai.idle` 的）會等得比較完整；這一張沒跑 ui 的測試，ui 收尾跑全套時留意等待時間。

## 七、請測試 session 重驗

1. `verify-0cw-fallback`：兩種故障各一局，「textsIdle 之後錨還在 writing 的時間」與「重寫後 textsIdle 之後還在 writing 的時間」都應該是 0 ms（`waitDone` 的輪詢可以拿掉）；錨的 status、coveredBy 結果照舊。
2. 開局之後馬上讀錨的：`origin-door`、`verify-0dk-0da`、`verify-0dk-mate`、`verify-0dn`、`verify-0dq`、`verify-0dx` 在 `newGame` 之後 `await g.textsIdle()`，回來時開場白應該已經寫好（`textInfo(錨).status` 是 written 或 missing，不是 writing）；有為了等開場白另外輪詢的可以拿掉。
3. `rewriteText`、`retryStep('text')`、`moreText`（續寫、重寫；故意不 await）之後 `await g.textsIdle()`：回來時那一則不是 writing、正文已經寫回。
4. 開了潤色（`polish`）的一步：`textsIdle` 等到潤色寫完（寫回的是潤色的）。
5. 故障注入（network、refusal、逾時）：`textsIdle` 都會回來；逾時的那一種要等閒置上限乘重試次數（真的服務商預設閒置上限 180 秒），帳本記一下實際等了多久。
6. `player.ts` 第 66～68 行（`textIdle`＋`textsIdle`＋`formsIdle`）：前兩個現在是同一件事，留一個即可，`formsIdle` 照留；第 140 行的 `NO_IDLE_WAIT` 跳過的話，每一步之後背景的正文不會被等（和以前一樣）；沒跳過時每一步可能多等一次寫正文（8～11 秒），總時間會變長，屬預期。

## 完成時回報

改了哪些檔、測試結果見三、五節。規格問題：沒有。ADR 編號 0104 是寫這張時最新的下一號（0ec 用了 0103，未提交）；別張單同時也要新 ADR 的話，總指揮提交前對一下號碼。
