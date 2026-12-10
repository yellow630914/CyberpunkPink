# ADR 0094：launch 開出來的報告交給導演；核心掛點 turn.launched；Game.launch 也算；turn: false 照舊不算

- 工單：dev/work/0cu-launch-director.md（待修 S5：測試 session 內海巡覽，2026-12-10）
- 日期：2026-12-10
- 不變式：(待編號)
- 編號：0092 是 0cr（district.ts、world 引用）、0093 是 0dd（core/battle/ai.ts 引用），兩張都還沒交 ADR 檔；這一張用下一個空號 0094。
- 改掉的：核心 `engine/src/core/state/hooks.ts`（`HookMap` 多 `turn.launched`）、`engine/src/core/action/turn.ts`（`turnLaunchedIn`）；外殼 `engine/src/shell/game.ts`（`settleIn`、`launchAll` 改回傳、新的 `launchTurn`、`launch`、`gridMove` 的開打）；功能 `engine/src/features/director/index.ts`（聽 `turn.launched`，觸發點的收集拆成 `turnTriggers` 與 `turn.end` 共用）；設計書 `docs/systems/EVENTS.md` 3.1 節一句。存檔格式不變。

## 背景

測試 session S5：`Game.launch('colony', { from: 'wall' })` 開渡口 12 次，蠱惑事件（範圍 `rogue_ai`，觸發點 `colony` 機率 0.5）0 次；補一份帶同樣觸發點的根報告，30 次開了 14 次。真的過牆（沉船帶的報告帶 `launch` colony）一樣。

查證（工單第一節的表）：外殼提交報告的路都經過 `settleIn`（`commit`、任務鏈的套用、介面的 `commitDrafts`→`commitNarrated`、開局的 `setup`、走地圖）或 `Game.launch`。`settleIn` 先 `commitTurnIn`（提交根報告、跑 `turn.end`、提交接著的），**再** `launchAll` 開活動。導演只在 `turn.end` 收觸發點，那時 launch 還沒開；`Game.launch` 連 `turn.end` 都不跑。所以每一段「被 launch 開出來的活動」的開始報告上的觸發點都沒有人看：渡口與群落的 `colony`、深海的 `deep_sea`（第一個海域）、潛入的 `login`、網內一趟的 `login`、要地與區域的 `enter_floor`（第一層）。

規格：0016 第二節「`triggers`：這一回合碰到的觸發點……事件導演在 `turn.end` 讀它」，`launch`「和這份報告是同一步回退、不另算一個回合」；EVENTS 3.1「觸發點寫在引擎的回合管線裡」、3.4「一回合是一個會推進時間的玩家動作」。開出來的報告是同一步、同一個回合，它的觸發點就是這一回合碰到的；規格沒有寫「launch 開出來的不算」，是實作的順序（turn.end 在 launch 之前）漏掉的。

## 一、導演怎麼拿到開出來的報告

**選項**：
- (a) 把 `turn.end` 挪到 launch 開完之後，讓它看到整步的報告。
- (b) 開出來的報告再跑一次 `turn.end`。
- (c) 核心多一個掛點 `turn.launched`：`turn.end` 照舊，launch 開完之後把開出來的報告交給它；導演聽它。
- (d) 外殼補一份帶同樣觸發點的報告（測試 session 的繞過做法）。

**決定 (c)**。

- (a) 會改掉別人的結果：`turn.end` 還有三個聽的人（world 的打烊請出去、cyberware 的重刻、work 的下班標記），它們現在看的是「launch 之前」的狀態；挪到之後，例如打烊請出去會被剛開的活動擋下。導演自己的 `launchPending`（有活動要開，擋住型全部延後）也會變成另一種意思。工單限定「遊戲結果除了這個修正之外不變」。
- (b) 一個回合跑兩次 `turn.end`，那三個聽的人得各自分辨，等於 (a) 的問題換個地方。
- (d) 日誌多一份不存在的報告，其他回合的掛鉤又跑一次；只是繞過。
- (c) 只多一個時間點，誰要讀開出來的報告誰聽，其餘的掛鉤一行都不動。

`turn.launched` 的形狀：`{ state, report, reports }`，回傳接著要提交的草稿（同 `turn.end`）。

- `report` 是回合的記號：報告帶的 launch 是根報告（`turn.end` 的那一份）；`Game.launch` 沒有根報告，是開出來的第一份。導演拿它當 `turnKey`，所以根報告與開出來的報告**共用每回合的上限**（擋住型一件、通知兩則），0016「同一步」的意思。
- `reports` 是**這一輪**開出來的報告（活動開始的那一份，連同 `report.after`、`time.passed` 接著提交的），照提交的順序；唯讀。
- 掛點接著的報告帶的 launch 照樣開，開出來的**再交一輪**（只交新開的）；最多 `MAX_LAUNCH_DEPTH`（4）輪，超過丟一般的錯（整步不成立，同 launch 連開超過四層）。
- 核心給 `turnLaunchedIn(k, tx, report, launched)`（`core/action/turn.ts`，和 `commitTurnIn` 同一個位置、同一個 `guardHooks`）；外殼的 `launchTurn` 負責「開、交、再開」的迴圈。

## 二、哪些路算回合

| 路 | 根報告的觸發點 | 開出來的報告的觸發點 |
|---|---|---|
| `commit`（預設）、任務鏈的套用（`commitNarrated`、`act`、`runChain`；介面的 `commitDrafts`） | `turn.end`（不變） | **`turn.launched`**（改） |
| 開局的 `setup`、走地圖每一份（`settleIn(…, true)`） | `turn.end`（不變） | **`turn.launched`**（改） |
| 走地圖走到敵人（`walked.battle` 的開打那一份與它再開的） | — | **`turn.launched`**，回合的記號是走路那一份（改；開打等於 `GridEffect.launch` 一場戰鬥，0016 第一節） |
| `Game.launch`（介面的任務點、過礁、網內一趟；`sceneBegin` 給設定時） | 沒有根報告；`turn.end` 照舊不跑 | **`turn.launched`**，回合的記號是開出來的第一份（改） |
| `commit(…, { turn: false })`（戰鬥裡的每一步、開戰 `startBattle`、測試的設定） | 不進（不是回合） | 不進（照舊；不是回合） |
| 文字槽、指南、續寫重寫（`commitAtomic` 直接 `tx.commit`） | 沒有 launch | — |

`Game.launch` 算回合是因為它是玩家的一個動作（留一步回退，0016 第一節），EVENTS 3.4 的「一回合」就是玩家的動作；它不跑 `turn.end` 照舊（沒有行動自己那一份，改了會動到那三個聽的人）。

## 三、導演怎麼處理

`features/director/index.ts` 聽 `turn.launched`：

- 觸發點照 `turn.end` 同一套收（`turnTriggers`：W015 的 weekly 去重一起搬過去共用）。
- **開出來的報告沒有觸發點就不走**。導演平常只要有排著的事（延後的事件、排隊的通知），沒有觸發點的回合也會放；`Game.launch` 以前完全不走導演，現在若照「每一回合都走」，開任務點的視窗、開戰都會把排著的事放出來，超出這張單的範圍。所以只有開出來的報告帶觸發點時才走（和把那幾個觸發點寫在根報告上的結果一樣）。
- 有一份帶 `rewind` 不走（同 `turn.end`：狀態馬上換成快照那一刻）。
- `launchPending` 是 false：這時這一步的 launch 都開完了。開出來的活動不放行導演開事件（`event.start`）的，照「活動進行中」把擋住型的延後；放行的（渡口、群落、車上）當場開事件視窗。
- 照一般回合的流程，**延後的先放**：根報告的回合因為有 launch 而延後的擋住型事件，在開出來的那一份帶觸發點、活動又放行的時候，同一步就放出來（以前要等下一個回合）。每回合一件的上限照算，所以不會一步開兩件。

## 後果

- 渡口、群落、深海第一個海域、潛入與網內一趟的登入、要地與區域的第一層，開場的觸發點開始會擲：這是修正本身。資料的機率、冷卻、每天上限照舊；同一步最多一件擋住型、兩則通知。
- 開場那一份接著提交的報告也算開出來的（`report.after` 接的）：網內一趟起跳就過了門檻（委託後面幾個內海段帶著累計的追蹤度、預備的起跳），開場時 `netrun.pressure` 帶的 `trace` 30／60、`pressure` 現在會擲；正式資料的範圍 `commission` 是 `unique_in_commission`，同一件委託已經出過的不會再出。最小假資料的 `tests/features/M6-data-seams.test.ts` 靠舊行為搭場景，跟著改（工單第五節）。
- 正式資料範圍 `net` 的 `deep_sea` 機率是 1：渡口潛入深海的第一個海域從此一定擲一次（以前第一個海域永遠不擲）。
- `commit(turn: false)` 與沒有觸發點的開場，導演的狀態和以前逐位元組一樣；`turn.end` 的三個聽的人看到的狀態與順序不變。
- 走地圖的開打再開出來的報告，以前沒有接進 `gridMove` 回傳的報告（狀態有、回傳漏了），現在照提交的順序接上（只影響回傳值）。
- 之後新的功能要「看這一步開出來的報告」（例：開場的成就、開場的散文槽）也聽 `turn.launched`，不必改外殼。
- 新的範圍、觸發點的資料不用改；EVENTS 3.1 節補一句「launch 開出來的報告帶的觸發點也算這一回合」。
