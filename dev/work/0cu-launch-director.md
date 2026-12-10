# 0cu：launch 開出來的報告的觸發點進導演（待修 S5）

來源：測試 session 內海巡覽（分支 `claude/0s-real-ai` 的 `dev/待修清單.md` S4～S9 那一列的 S5、`dev/reports/0s-sea/ferry.md` 的繞過 `colony.sea_trigger`，2026-12-10）：`Game.launch` 開渡口 12 次，蠱惑事件 0 次；補一份帶同樣觸發點的根報告，30 次開 14 次。真的過牆（報告帶 launch colony）一樣，`deep.sea` 可能也是。
執行：cpp-architect（總指揮指定：設計與實作同一張）。不打真的 API；真 AI 與正式存檔的重驗交給測試 session。

- 狀態：完成（待總指揮驗收、提交）
- 交給：cpp-architect（核心 L3、L5 的掛點，外殼 L7 的提交路）＋ L6 `features/director`（聽新的掛點，十幾行）
- 規格出處：`dev/adr/0016` 第二節（`triggers` 是這一回合碰到的觸發點；`launch` 和這份報告同一步、不另算一個回合）；`docs/systems/EVENTS.md` 3.1 節（觸發點在引擎的回合管線）、3.4 節（一回合、每回合的上限）；決定記在 `dev/adr/0094`
- 可以改的路徑：`engine/src/core/state/hooks.ts`、`engine/src/core/action/turn.ts`、`engine/src/shell/game.ts`、`engine/src/features/director/index.ts`、`docs/systems/EVENTS.md`（3.1 節一句）、`dev/adr/0094-*.md`、本工單、`engine/tests/shell/0cu-launch-director.test.ts`；跟著行為改的既有測試：`engine/tests/features/M6-data-seams.test.ts`（第五節）
- 可以用的介面：核心 `commitTurnIn`／`turnLaunchedIn`（`engine/src/core/action/turn.ts`）、`guardHooks`（`engine/src/core/state/commit.ts`）、掛點表 `HookMap`（`engine/src/core/state/hooks.ts`）、導演 `runPasses`（`engine/src/features/director/flow.ts`）
- 不可以做的事：不改 `ui/src/stores/engine.ts`、`engine/src/features/combat/`、`engine/src/core/battle/`、`engine/src/features/world/`、`engine/src/features/quest/start.ts`、`engine/src/features/quest/ferry.ts`、`engine/packs/`、`tools/import/`、`dev/invariants.md`、`docs/log/DECISIONS.md`、`dev/待修清單.md`。遊戲結果除了這個修正之外不變（`turn.end` 的其他聽的人、`turn: false`、沒有觸發點的開場都和以前一樣）。不變式寫「(待編號)」。
- 最高準則：不因為審核處理任何玩家匯入的東西。這張只動提交的順序與導演讀哪些報告，不碰任何內容。

## 一、查證：每一條提交報告的路，報告有沒有交給導演

導演只在核心的掛點 `turn.end`（`features/director/index.ts`）收 `report.triggers`，另外 `time.passed` 收 `daily`、`weekly`。`turn.end` 由核心的 `commitTurnIn`（`core/action/turn.ts`）在「提交根報告、提交 report.after／time.passed 接著的」之後發，**launch 還沒開**。

| 路 | 走哪裡 | 根報告的觸發點 | launch 開出來的報告的觸發點（改前） |
|---|---|---|---|
| `Game.commit`／`commitNow`（預設） | `commitWithLaunch` → `settleIn(…, true)`：`commitTurnIn` 再 `launchAll` | 進（`turn.end`） | **不進**（`launchAll` 在 `turn.end` 之後） |
| `commitNarrated`、`act`、`runChain`（任務鏈的套用 `ChainEnv.commit`） | `commitWithLaunch(draft, true)` | 進 | **不進** |
| 介面 `commitDrafts`（世界、網內、渡口、深海、暗礁、要地的格子動作……） | `commitNarrated` | 進 | **不進** |
| 開局的 `setup`（建角） | `settleIn(…, true)` | 進 | **不進**（建角沒有 launch，實際沒影響） |
| `gridMove` 走路與它的接續 | 每一份 `settleIn(…, true)` | 進 | **不進** |
| `gridMove` 走到敵人的開打 | `tx.commit(startBattle)` + `launchAll` | — | **不進**（再開出來的報告也沒接進回傳值） |
| `Game.launch`（介面的任務點視窗 `quest.open`、過礁、網內一趟；`sceneBegin` 給設定時） | `launchIn` + `launchAll`，**不跑 `turn.end`** | 沒有根報告 | **不進** |
| `commit(…, { turn: false })`（戰鬥每一步 `battleStep`、開戰 `startBattle`、戰鬥收尾） | `settleIn(…, false)` | 不進（照設計：不是回合） | 不進（照設計） |
| 文字槽、指南、續寫重寫 | `commitAtomic` 直接 `tx.commit` | 沒有 launch | — |

開始的那一份帶觸發點、因此受影響的活動（`k.activity.define` 的 `start`）：渡口 `colony.enter`（`colony`，`colony/ferry.ts` 的 `ferryStart`）、群落 `colony.enter`（`colony`，`colony/visit.ts`）、深海第一個海域 `deep.sea`（`deep_sea`，`deep/trip.ts` 的 `seaReport`）、潛入 `dive`（`login`，`dive/ops.ts` 的 `enter`）、網內一趟 `netrun.enter`（`login`，`netrun/start.ts`；人在潛入中時不帶）、要地與區域的第一層（`enter_floor`，`sites/enter.ts`、`sites/areaRun.ts`）。委託（`commission`）、任務點（`quest`）、輿論戰（`opinion`）、場景、戰鬥的開始報告沒有觸發點，不受影響；委託選面 `chooseFace` 的 `stage` 是根報告，本來就進（但有 launch 所以擋住型延後，見第二節最後一點）。

**用正式包重現**（`engine/tests/shell/0cu-launch-director.test.ts` 組二，改前紅）：正式包、hive 出身建角、出門、立 `story:wall_crossed`，`Game.launch('colony', { from: 'wall' }, { by: 'wreck', ref: 'wall' })`：
- `rogue_ai` 的 `colony` 照原本 0.5：種子 11～18 八局，改前 0 次由 `colony` 開出事件（S5 的 12 次 0 次）。
- `colony` 改成 1：種子 1～3，`Game.launch` 與「根報告帶 launch colony」兩條路，改前都是 0 次。

## 二、設計（dev/adr/0094）

1. **核心掛點 `turn.launched`**（`HookMap`）：`{ state, report, reports }` → `ReportDraft[] | void`。`report` 是回合的記號（報告帶的 launch 是根報告；`Game.launch` 是開出來的第一份），`reports` 是這一輪開出來的報告（開始的那一份加上 report.after、time.passed 接著的），照提交的順序、唯讀。只在回合裡發：`turn: false` 不發，什麼都沒開也不發。
2. **核心 `turnLaunchedIn(k, tx, report, launched)`**（`core/action/turn.ts`）：發掛點（`guardHooks` 把關唯讀）、提交回傳的草稿，回傳提交的報告。`launched` 是空的不發。
3. **外殼 `launchTurn(tx, root, from, pre?)`**（`shell/game.ts`）：`launchAll(from)` 開活動 → 這一輪開出來的（加上 `pre`）交給 `turnLaunchedIn` → 接著的報告的 launch 再開 → 開出來的再交，直到沒有新的；最多 `MAX_LAUNCH_DEPTH` 輪，超過丟錯（整步不成立）。`launchAll` 改成回傳開出來的報告（不再改傳進來的陣列）。
   - `settleIn(…, true)`：`commitTurnIn` 之後 `launchTurn(tx, 根報告, 回合的報告)`；`settleIn(…, false)` 照舊只 `launchAll`。
   - `Game.launch`：`launchTurn(tx, 開出來的第一份, made, made)`；`turn.end` 照舊不跑。
   - `gridMove` 的開打：`launchTurn(tx, 走路那一份, started, started)`（開打那一份與它再開的都交；再開出來的報告接進回傳值）。
4. **導演聽 `turn.launched`**（`features/director/index.ts`）：觸發點照 `turn.end` 同一套收（拆出 `turnTriggers`，W015 的 weekly 去重共用）；**沒有觸發點就不走**（排著的事不因為開了一段活動就放出來，`Game.launch` 以前完全不走導演）；有 `rewind` 不走；`turnKey` 是 `report.id`（和 `turn.end` 共用每回合的上限：擋住型一件、通知兩則）；`launchPending: false`（launch 都開完了；開出來的活動不放行 `event.start` 的，照「活動進行中」延後）。照一般回合的流程，延後的先放：根報告因為有 launch 而延後的擋住型事件，開出來的那一份帶觸發點、活動又放行時，同一步就放出來。

## 三、改動的路徑

- 核心：`engine/src/core/state/hooks.ts`（`turn.launched`、檔頭的提交當中的掛鉤清單）；`engine/src/core/action/turn.ts`（`turnLaunchedIn`、檔頭一句）。
- 外殼：`engine/src/shell/game.ts`（`settleIn`、`launchAll`、`launchTurn`、`launch`、`gridMove` 的開打）。
- 功能：`engine/src/features/director/index.ts`（`turnTriggers`、`turn.launched` 的處理、檔頭的掛鉤說明）。
- 設計書：`docs/systems/EVENTS.md` 3.1 節開頭多一段「開場的那一份也算這一回合（暫定）」。

## 四、驗收測試

`engine/tests/shell/0cu-launch-director.test.ts`（不變式 2902；改前 12 個裡 11 個紅，改後 12 個全過）：

- 組一（最小假資料；替身活動 `room` 放行導演開事件、`hall` 不放行、`quiet` 開始沒有觸發點；替身事件視窗）：
  - `Game.launch('room')`：開始的那一份帶的觸發點進導演，報告依序 `room.enter`、`event.notice`、`event.start`；origin 帶範圍與觸發點；回合的記號是 `room.enter`；回退一步。
  - `commit` 帶 launch room：`test.go`、`room.enter`、`event.notice`、`event.start`，回合的記號是根報告。
  - 根報告與開出來的都帶觸發點：同一回合只放一件擋住型（根報告那件因為有 launch 延後、開完之後先放），另一件延後。
  - 開出來的活動不放行導演開事件：擋住型延後，不開事件視窗。
  - `commit(…, { turn: false })` 帶 launch：照舊不進導演。
  - 開出來的報告沒有觸發點：排著的事照舊排著（和改前一樣）。
  - 掛點的形狀：`report`／`reports` 對；`turn: false`、沒開任何活動的不發；接著的報告帶 launch 再交一輪；一直接著開超過上限丟錯、狀態與回退步數不動。
- 組二（正式包重現 S5）：見第一節最後。

跑：`npx vitest run tests/shell/0cu-launch-director.test.ts tests/shell tests/core tests/smoke` 與相關功能（導演、事件視窗、渡口、過牆、深海、潛入、網內、要地、沉船帶、委託、任務、交通、輿論戰）、`npm run layers`、`npx tsc --noEmit`（`src/` 沒有錯；`tests/` 裡別張單的檔案原本就有的錯不在這張）、`python3 tools/docs/check.py`。

## 五、跟著改的既有測試

- `engine/tests/features/M6-data-seams.test.ts`：`at90`（起跳 85）與「不擋的通知」（起跳 50）以前靠「開場那一份的觸發點沒人看」：網內一趟起跳就過了 30（`netrun.pressure` 在開場的那一份接著提交，帶 `trace` 30、60），改前導演看不到，改後照規格開出 `ev_t30`。測試多一個 `passStart`：開場若開了 `ev_t30` 就選「趕在牠到之前過閘門」（`rush`，不動敵對值）關掉，再照原本的步驟跨 90、60。要測的東西（代號、登出優先、通知當場結算）不變。

## 六、要請測試 session 重驗

1. 重跑內海巡覽（`tests/real-ai/inner-sea.test.ts`）時**拿掉繞過 `colony.sea_trigger`**（`SEA_ENTER_TRIGGER=0`）：`launch` 開渡口後，蠱惑事件照 `colony` 0.5 出現（S5 的補報告是 30 次開 14 次，次數應該相近）；`wa_col_*` 要等 S4 的旗標鍵、S6、S7 的資料修好才看得到完整的內容。
2. 真的過牆（沉船帶的報告帶 launch colony）同一步進渡口時，`colony` 的事件會擲；牆那一邊的 `wall` 事件若因為 launch 而延後，現在可能在同一步、進渡口之後就放出來（每回合最多一件擋住型）。
3. 渡口「潛入深海」（launch deep）的第一個海域 `deep.sea`：`deep_sea` 的事件會擲（以前第一個海域永遠不擲，只有之後的海域擲）。
4. 現實的潛入（`login`）、自己潛進網內一趟（`login`）、走進要地或區域的第一層（`enter_floor`）：開場就可能有事件或通知，頻率照資料的機率；同一步最多一件擋住型、兩則通知。看事件視窗是不是開在活動的畫面上（活動不放行 `event.start` 的會延後到下一步）。
5. 委託的內海段起跳就過 30（第二個以後的內海段帶著累計的追蹤度、或預備的起跳）：開場那一份接著的 `netrun.pressure` 帶的 `trace`、`pressure` 現在會擲（`cm_net_trace*`；同一件委託不重複）。
6. 任務點視窗（`quest.open`）、開戰、委託開場、輿論戰開場：開始的報告沒有觸發點，行為應和以前一樣（排著的事不會因為開了視窗就跳出來）。
