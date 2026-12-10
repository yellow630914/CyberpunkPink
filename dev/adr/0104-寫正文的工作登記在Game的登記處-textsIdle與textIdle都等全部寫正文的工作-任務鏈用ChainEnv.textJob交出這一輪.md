# ADR 0104：寫正文的工作登記在 Game 的登記處（`shell/work.ts` 的 `WorkSet`）；`textsIdle` 與 `textIdle` 都等全部寫正文的工作；任務鏈用 `ChainEnv.textJob` 交出這一輪

- 工單：dev/work/0eb-texts-idle.md（待修 0eb；測試 session T1）
- 日期：2026-12-10
- 不變式：（待編號）
- 改掉的：外殼 `engine/src/shell/work.ts`（新）、`engine/src/shell/game.ts`（`textWork`、`textsIdle`、`textIdle`、`moreText`、`writeFromInput`、任務鏈的環境）、`engine/src/shell/ai/chain.ts`（`ChainEnv.textJob`）

## 背景

測試 session 的 T1：`Game.textsIdle()` 回來時，開場白的錨（0cw，dev/adr/0095）與 `rewriteText` 那一則還是 writing，要再 8～11 秒才寫好。測試工具與介面用它判斷「正文都寫完了」，拿到的是還沒寫完的結果。

查下去，引擎有兩個名字很像、等的東西不一樣的函式：

| 寫正文的路 | 入口 | 以前 `textsIdle` | 以前 `textIdle` |
|---|---|---|---|
| 任務鏈套用之後寫正文那一段（含潤色） | `ChainRun.startText`（`textBegin`／`textEnd`） | 不等 | 等（`run.textDone`） |
| `rewriteText`：記憶體裡的鏈整段重跑 | `ChainRun.retryText` → `startText` | 不等 | 等 |
| `rewriteText`：照報告寫一段新的（讀檔後、更早的樓、開場白的錨） | `writeFromInput('rewrite')` | 不等 | 等（`entry.done`） |
| 開場白 | `startOpening` → `writeFromInput('opening')` | 不等 | 等 |
| 續寫、重寫 | `moreText`（呼叫的人自己等；沒有即時正文） | 不等 | 不等 |
| 文字槽（散文槽、戰鬥回合的小段、`fillTexts`、槽的 `rewriteText`） | `TextFiller`（`Filler`） | 等 | 不等（即時正文的 `done` 是 `Promise.resolve()`，空轉 64 輪就回來） |

`textsIdle` 是 M5 文字槽的時候定的，`textIdle` 是 M7-live-text 加的；dev/test-harness.md 第 4 節叫測試用 `textsIdle`，測試 session 大多照它，所以開場白與重寫都沒等到。

## 選項

1. **`textsIdle` 補上 `textIdle` 的做法**：等 `textFiller.idle()`，再照即時正文的登錄表等 writing 的那幾條。靠狀態判斷：`moreText` 沒有即時正文等不到；散文槽的那一條沒有自己的 Promise 照樣空轉；新的寫正文路徑要記得開即時正文、把 `done` 接對，漏了就又是一個 T1。
2. **登記處**：每一條寫正文的路開始時把自己那一份工作（一個 Promise）登記在 Game 的登記處，idle 等到登記的全部落定。不看狀態、不看結果；新的路照同一個方式登記就等得到。
3. **讓呼叫的人自己等**（`rewriteText`、`newGame` 回傳寫正文的 Promise）：改 API 的形狀（`rewriteText` 回傳擋住的原因，介面在用），開局要另外交出一個 Promise，而且不是「全部寫完了沒」的答案。

## 決定

選 2。

1. **`WorkSet`**（`engine/src/shell/work.ts`，外殼）：`track(job)` 登記一份工作（回傳原本那一個 Promise，呼叫的人照樣等它、照樣收到它的錯）；`watch(source)` 接上一個自己記著在跑的來源（`pending`＋`idle()`）；`idle()` 等到登記的工作與來源都結束，等的時候新登記的也等。落定就算結束：寫好、失敗、被拒、被停掉、逾時都一樣，永遠不丟錯。保險：寫壞的來源（`pending` 一直不是 0、`idle` 卻馬上回來）轉滿 `IDLE_ROUNDS`（1000）輪就回來，不讓事件迴圈空轉卡死。
2. **Game 的 `textWork`** 登記這幾條：
   - 任務鏈寫正文那一段：`ChainRun.startText` 建好這一輪的工作之後，經新的 `ChainEnv.textJob(run, job, phase)` 交出來（`textBegin` 在工作建好之前叫，那時 `textDone` 還是上一輪的，所以另開一個掛點，不靠呼叫順序）。重寫換掉的上一輪、打開重來的那一輪也會落定。
   - `writeFromInput`（開場白、照報告重寫）：登記 `entry.done`。
   - `moreText`：整個呼叫（從開始到寫回或不寫）登記；本體改名 `moreTextNow`（private），對外的簽名與回傳不變。
   - 文字槽：`TextFiller` 用 `watch` 接成來源（它自己記著在跑與「跑完再跑一次」的格子）。
3. **`textsIdle()` 等 `textWork`**；**`textIdle()` 改成和 `textsIdle()` 同一件事**（兩個名字都留著：測試、介面、testkit 的 `observed` 都在用）。「判定中先留著的不算」照舊：寫好但判定還在跑的那一條是 done，不是 writing，判定結束才寫回。
4. 不收的：填表（不是正文，照舊 `formsIdle`）、生圖、判讀與填表的讀（`readIntent`、`readForm`：呼叫的人自己等，不是背景工作）。

## 後果

- `textsIdle`／`textIdle` 回來時沒有一則是 writing；以後新加的寫正文路徑只要把那一份工作交給 `textWork.track`（在 Game 外面跑的用 hook 交進來，照 `ChainEnv.textJob`），就會被等到。
- `textIdle` 現在也等文字槽與 `moreText`，`textsIdle` 現在也等任務鏈、開場白、重寫：兩者都可能比以前等得久（真 AI 一次 8～11 秒；逾時要等閒置上限乘重試次數）。單獨跑時間不變（`tests/boundary/ai-tasks-2.5-effects` 修改前後各量一次相同）。
- `moreText` 沒有取消的信號：開新局、讀檔之後它還在等 AI，`textsIdle` 會等它回來（回來時換過局，正文與用量都不寫）。
- 介面（`ui/src/stores/engine.ts`）的 `textIdle` 包 `game.textIdle`、`ai.idle` 包 `game.textsIdle`，畫面本身不等它們（照 `onLive` 抄即時正文）；行為不變，只有 ui 的測試等得比較完整。
- 存檔、報告、亂數、回退都不變。
