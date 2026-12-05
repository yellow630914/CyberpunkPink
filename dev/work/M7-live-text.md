# M7-live-text（套用之後寫正文：判定卡、即時正文、串流開關；M7-plan 9.28 ③；使用者 2026-12-05 試玩回報）

- 交給：cpp-architect（引擎與介面都由架構師做完；介面沒做完的列在第五節）。
- 目標：一條鏈在「套用」切開。決定結果的步驟先跑、擋玩家（判定中）；結果定了立刻套用。寫正文與潤色在背景串流、不擋玩家。判定中看得到在判定什麼與思考；正文一段一段進來，看得到思考，可以停止、重寫。照 ElondiaRPG 的做法。
- 規格出處：
  - AI_TASKS 2.1、2.2、2.4、2.6、**2.9（新）**、3.23、5.1、5.3 節；
  - PROMPTS 2.13 節（`showThinking`、`stream`）；
  - GAME_DESIGN 第 9 節（報告的 `narration.thinking`、存檔只存寫好的正文、判定中不能回退）；
  - UI 3.1、3.2 節與第 15 節的預設表；
  - dev/adr/0032。
- 參考（只讀）：/home/user/yellow630914/elondiarpg 的 `game.ts`（run、judge、narrate、NarrationState、epoch）、`providers.ts`、`continuity.ts`、`PendingActionCard`、`ReportCard`、`ModelSourceEditor`。
- 最高準則（使用者 2026-12-05）：玩家匯入的東西不做任何審核，只保留已有的年齡限制。正文與思考原樣顯示、原樣存，不篩選、不改寫。畫面只拿掉結尾給程式對照的 `<covered>`。
- 不變式：1940～1963（1964～1969 保留）。測試：
  - 引擎：`engine/tests/shell/M7-live-text.test.ts`（describe 標題「不變式 19xx」）；
  - 畫面：`ui/tests/ai/M7-live-text-ui.test.ts`、`ui/tests/parts/M4-ui-parts.test.ts`「1963」。

## 一、做法

### 1. 在套用切開（`engine/src/shell/ai/chain.ts`）

- `TEXT_PHASE_TASKS = ['narrate', 'polish']`。`textPhaseSteps(template)` 找出寫正文那一段：這兩種任務的步驟，加上依賴它們的步驟。
- `run()` 分兩段：
  - 先跑不在那一段的步驟。
  - 全部定了以後，`tailLive()` 決定挪不挪。條件全部成立才挪：
    - AI 開著；
    - 那一步的任務有服務商接得住；
    - 不是照規則；
    - `when` 成立。
- 不挪：退路照舊在套用之前跑完。AI 全關時和以前逐位元組相同（不變式 1941）。
- 挪：
  - `preApply()` 先留一份套用前的狀態，和判定用的那一份相同，沒變時共用同一份複本（不變式 1839、1942）。
  - 接著套用，然後 `startText()` 背景跑尾巴。尾巴有自己的 AbortController 與 phase。
  - 開始、結束各叫 `env.textBegin` / `env.textEnd`。
- 套用時把套用之前每一步的思考寫進草稿的 `narration.thinking.judge`。
- 鏈多了 `textStatus`、`textDone`（Promise）、`textDeferred`、`stopText()`、`retryText()`。
- `reopen()`（重試、用規則代替要把套用退回去時）停掉尾巴，那幾步回到等待。

### 2. 悄悄寫回（`engine/src/shell/game.ts`）

- 尾巴寫好時，`applyText` 用 `commitAtomic` 只寫兩種變更：那一份報告的 `narration`（正文、漏寫的行、寫正文的思考）與任務鏈的細節。
- 寫回時下列都不動：
  - 不另開報告，不跑掛鉤；
  - 流水號、樓層、亂數、回退步數；
  - 呼叫 `notifyListeners([])`（沒有新的報告）。
- 判定中寫好的先留著（`held`），判定結束、下一次通知時才寫回（不變式 1944）。

### 3. 即時登錄表（`Game.live`）

- 一筆的 key 是報告的 id；散文槽的是 `slot:<槽>:<ref>`。
- 每筆帶 `token`。回退、重寫、開新局之後，回來的結果對不上 token 就丟掉。
- 輔助函式：
  - 回退與重試時：`carryText`、`carryNarration` 把前面那幾則之後才寫好的正文帶到新的狀態；
  - `pruneLive` 拿掉指不到報告的；
  - `stopAllText` 在開新局、讀檔、換包、關掉 AI 時呼叫，也公開給回到標題用。
- 公開的方法：
  - `judging()`、`judgeBlock()`、`cancelJudging()`；
  - `liveTexts()`、`liveText(key)`、`onLive(fn)`、`textIdle()`；
  - `stopText(key)`、`rewriteBlock(key)`、`textMissing(key)`、`rewriteText(key)`、`stopAllText()`。
- 判定中：`judgeBlock`、`undoBlock`、`rewriteBlock` 回 `JUDGING_BLOCK`（「正在判定，等它結束。」），提交丟錯。
- 寫正文失敗不再停在半路（不變式 1954）：
  - 鏈照樣 applied，`textStatus` 是 failed，那一筆即時正文是 failed，帶原因。
  - `stepActions('text')` 是 `{ retry: null, useRules: 原因, reroll: 原因 }`。對寫正文那一步按重試就是重寫。

### 4. 判定卡與正文的形狀（`engine/src/shell/live.ts`，新）

見第二節。`judgingOf(k, state, run, label, cache)` 是純函式。每一種成功程度大概會怎樣，用 `core/action/action.ts` 的 `degreeOutcomes`，同一顆骰子只算一次。

### 5. 服務商的「串流」開關（`ui/src/ai/providers/*`）

- `options.stream`（`streamOf()`，沒寫當成開）。
- 關掉時各家怎麼送：

  | 服務商 | 請求 | 回應怎麼換成事件 |
  |---|---|---|
  | Anthropic | `stream: false`；SDK 的逾時設 10 分鐘 | `anthropicMessageEvents` |
  | OpenAI 與相容 | `stream: false`，不帶 `stream_options` | `openAiCompletionEvents` |
  | Gemini | `generateContent`（`once()`） | 同上的順序 |
  | Vertex | `vertexModelUrl(..., false)` → `:generateContent` | 同上的順序 |

- 整段回應照順序換成事件：思考 → 正文 → 工具 → 結束。
- 閒置逾時照舊 3 分鐘。
- 來源編輯器多一個「串流」開關（`data-f="stream"`）。「顯示思考」本來就有（`showThinking`）。

### 6. 任務鏈列預設展開

- 引擎 `chainbar` 預設 1。
- 介面 `chainRow` 預設「一直展開」。
- `ChainBar` 多一個選填的 `name`（引擎的 `stepName`）。

## 二、資料的形狀

```ts
// engine/src/shell/live.ts
type LiveTextStatus = 'writing' | 'done' | 'failed' | 'cancelled'
interface LiveText { key: string; report: string; slot?: string; status: LiveTextStatus; text: string; thinking: { judge?: string; text?: string }; step?: string; error?: string }
interface JudgingStep { id: string; name: string; status: StepStatus; after: boolean; thinking?: string; error?: string }
interface JudgingCheck { natural: number; total: number; dc: number; refDc: number; parts: Array<{ label: string; value: number }>; degree: string; rerolls: number; outcomes: DegreeOutcome[] }
interface JudgingView { status: 'running' | 'paused'; chain: string; run: string; title: string; target?: string; text?: string; check?: JudgingCheck; steps: JudgingStep[]; current?: string; thinking?: string; failed?: string }
function shownText(raw: string): string   // 只拿掉結尾的 <covered>（寫到一半的半個標籤也拿掉）
const JUDGING_BLOCK = '正在判定，等它結束。'

// 報告（存檔）：ReportNarration 多選填的 thinking
narration.thinking?: { judge?: string; text?: string }   // 原文；不升存檔版本

// 來源（介面）：ProviderConfig.stream?: boolean → ProviderSource.options.stream（沒寫不帶，服務商當成開）
// 介面的紀錄：EngineLogEntry 多 hasText?、thinking?
```

## 三、改了的檔案

**引擎（src）**

- `engine/src/shell/ai/chain.ts`：切開、`preApply`、`startText`、`stopText`、`retryText`、`reopen`、`tailLive`、`TEXT_PHASE_TASKS`、`textPhaseSteps`。
- `engine/src/shell/game.ts`：即時登錄表、寫回、判定中全擋、判定卡、停止、重寫、`textMissing`、`stopAllText`。
- `engine/src/shell/live.ts`（新）。
- `engine/src/shell/filler.ts`：散文槽的串流與思考接上登錄表。
- `engine/src/shell/texts.ts`。
- `engine/src/shell/index.ts`：匯出。
- `engine/src/shell/ai/settings.ts`：`chainbar: 1`。
- `engine/src/core/action/action.ts`：`degreeOutcomes`。
- `engine/src/testkit/invariants.ts`：`observed` 等背景的正文。

**引擎（tests）**

- 新：`engine/tests/shell/M7-live-text.test.ts`。
- 改成新的語意（寫正文失敗是「套用＋沒寫成」；讀正文前先 `textIdle`）：
  - boundary：`ai-tasks-2.5`、`ai-tasks-2.5-effects`、`chain-pipeline`、`combat-battle`、`decisions-1122`、`m2-meters-ai`、`undo-retry`；
  - core：`M4-part-ai`、`battle-flow`、`battle-m1-followups`、`chain`、`game`、`settings`、`shell-m2`；
  - features：`M3-net.boundary`、`M7-chains-a`；
  - shell：`M4-scene-ai`、`M7-ai-wiring`、`M7-chains`、`M7-core-prompts`、`M7-engine-followups-r2`、`M7-st-chat`；
  - studio：`M7-studio-trial`；
  - whitebox：`shell-m2.whitebox`。

**介面**

- `ui/src/stores/engine.ts`：
  - 新的狀態：`judging`、`liveTexts`（`onLive` 每 60ms 抄一次）、`judgeWhy`；`undoWhy` 判定中是 `JUDGING_BLOCK`。
  - 新的函式：`liveOf`、`textMissing`、`stopText`、`rewriteBlock`、`rewriteText`、`cancelJudging`、`stopAllText`、`textIdle`、`stepName`。
- 新元件：
  - `ui/src/components/JudgingCard.vue`：判定卡；判定開始、換步、停在半路時捲進畫面；思考框跟著捲到底。
  - `ui/src/components/LogLiveText.vue`：一則的正文狀態、停止、重寫、思考。
- 改的元件與畫面：
  - `ui/src/components/LogView.vue`：寫作中換上寫到的字，最後一段有游標。
  - `ui/src/components/ChainBar.vue`：`name`。
  - `ui/src/screens/MainScreen.vue`：
    - 判定卡放在任務鏈列下、紀錄上；
    - 輸入與送出帶 `judgeWhy`；
    - 休息、潛入、暗礁、直播、輿論戰判定中灰掉；
    - 原因寫在行動列。
  - `ui/src/App.vue`：回到標題時 `stopAllText`。
  - `ui/src/components/ModelSourceEditor.vue`：「串流」開關。
  - `ui/src/components/PendingParts.vue`、`ui/src/lib/lifeView.ts`：「停在寫正文那一步」的字改成一般的「停在半路」。
- 設定與資料：
  - `ui/src/stores/settings.ts`：`chainRow` 預設「一直展開」。
  - `ui/src/lib/engineView.ts`：`hasText`、`thinking`。
- 服務商：`ui/src/ai/providers/{common,sources,anthropic,openai,gemini,vertex}.ts`。
- 測試：
  - 新：`ui/tests/ai/M7-live-text-ui.test.ts`；
  - 改：`ui/src/stores/engine.test.ts`、`ui/tests/parts/M4-ui-parts.test.ts`、`ui/tests/workshop/M7-ui-workshop-b.test.ts`。

**文件**

- `docs/plan/AI_TASKS.md`：2.1、2.2、2.4、2.6、2.9（新）、3.23、5.1、5.3。
- `docs/systems/PROMPTS.md`：2.13。
- `docs/GAME_DESIGN.md`：第 9 節。
- `docs/art/UI.md`：3.1、3.2、第 15 節的預設表。
- `docs/log/DECISIONS.md`。
- `dev/adr/0032-…`。
- `dev/invariants.md`。
- `dev/work/M7-plan.md`：9.28 ③。

## 四、測試

- 引擎：`M7-live-text.test.ts` 18 個 describe（1940～1957）；改過的相關測試檔都綠。
  - 唯一的紅燈是 `M2-fix-review`「睡覺與喘口氣…不會停在半路」。改之前就紅（那條鏈只有套用一步），不是這張單造成的。
- 介面：`M7-live-text-ui.test.ts` 10 條：
  - store；
  - 判定卡（判定中、停在半路）；
  - 紀錄的正文與游標；
  - 停止、重寫、`stopAllText`；
  - 任務鏈列預設；
  - 串流開關與 OpenAI、Anthropic、Vertex 不串流的請求。
- 型別：`npx tsc --noEmit`（engine）、`vue-tsc`（ui）。

## 五、介面接了什麼、還缺什麼

接了：

- 主畫面：
  - 判定卡（重試、照規則判、取消、自動捲動）；
  - 紀錄的即時正文與游標；
  - 停止、重寫、思考（判定、寫正文兩段，預設收起來）；
  - 任務鏈列預設展開與白話名字；
  - 判定中送出與情境按鈕灰掉、顯示原因；
  - 回退判定中灰掉。
- 回到標題停掉所有串流。
- 來源的「串流」開關。

還缺（給 cpp-ui 的後續）：

1. 主畫面以外的入口判定中沒有灰掉。引擎照樣擋（提交丟錯、`act` 回 busy）。這些入口是：
   - 地點的服務、附近的人；
   - 事件與任務視窗的選項；
   - 工具列的各對話框裡會提交的按鈕；
   - 戰鬥、場景、輿論戰畫面。

   要逐一接 `e.judgeWhy`（`ReasonButton` 的 `reason`）。
2. 戰鬥畫面、成人場景畫面、事件視窗自己不顯示寫作中的正文。它們的報告正文在主畫面的紀錄裡串流，畫面上那一塊在寫好之前是摘要。要不要在這些畫面也放 `LogLiveText`，由介面單決定。
3. 判定卡與即時正文還沒有在瀏覽器裡實際看過：
   - 手機寬度、減少動態、長思考的捲動；
   - 只有伺服器端渲染的測試。
4. 四家服務商的不串流只用假的 fetch 測過：
   - OpenAI、Anthropic 的事件順序、Vertex 的網址；
   - Gemini 的不串流沒有測；
   - 沒有打過真的 API。
5. 主畫面「判定中灰掉」沒有自動測試，只有 store 的 `judgeWhy`。

## 六、待決題（等使用者；目前照「建議」做了）

- EH. **寫好的正文怎麼進存檔**。
  - 背景：套用在前，正文後到，要寫進某個地方。
  - 選項：
    - (a) 悄悄寫回原來那一份報告的 narration：不另開報告、不算一步、不推進亂數；
    - (b) 照 4.8 節另提交一份 `text.fill` 的 system 報告（多一份報告，紀錄與回退都要認得它）。
  - 建議：(a)（現在）。
- EI. **停在半路（判定被拒絕）時能不能回退**。
  - 背景：判定中全擋；停在半路不算判定中。
  - 選項：
    - (a) 可以回退（和任務鏈列一致，回退就是放棄這一次）；
    - (b) 也擋，只能重試、照規則判或取消。
  - 建議：(a)（現在）。
- EJ. **散文槽（例：戰鬥每回合一小段、背景的文字槽）單獨一格停不了**。
  - 背景：散文槽是 filler 一起管的佇列。
  - 選項：
    - (a) 維持，只有重寫；
    - (b) 加單格停止（要改 filler 的佇列）。
  - 建議：(a)。
- EK. **讀檔之後（或更早的樓）的重寫怎麼寫**。
  - 背景：讀檔之後原本的鏈不在記憶體裡。
  - 選項：
    - (a) 照那一份報告寫一段新的（寫正文的 `new` 模式，輸入是那一份報告的 `<report>` 與 `<results>`，和「寫出經過」同一份）；
    - (b) 把鏈的輸入也存進存檔，整段重跑（存檔變大、要升版本）。
  - 建議：(a)（現在）。
- EL. **開了潤色時畫面顯示哪一段**。
  - 選項：
    - (a) 先顯示寫正文的字，潤色的字一進來就換成潤色的；
    - (b) 寫正文的字顯示到底，潤色寫完一次換掉；
    - (c) 只顯示潤色的。
  - 建議：(a)（現在）。
- EM. **寫正文失敗的退路**。
  - 背景：以前失敗會停在半路，可以用規則代替，代替的是一句淡出。
  - 選項：
    - (a) 沒有規則的退路：結果照樣套用，標「正文沒寫成」與原因，可以重寫；
    - (b) 保留一句淡出當正文。
  - 建議：(a)（現在）。
- EN. **回退後面那一步時，前面那一則在這之後才寫好的正文**。
  - 選項：
    - (a) 留著（正文不是回退的一步，`carryText`）；
    - (b) 跟著回退丟掉、要重寫。
  - 建議：(a)（現在）。
- EO. **判定卡的位置**。
  - 背景：使用者寫「放在日誌最下面，判定中時自動捲到底」。我們的紀錄是新的在上。
  - 選項：
    - (a) 放在最新的那一頭（任務鏈列下、最新一則上），判定開始時捲到卡；
    - (b) 把紀錄改成舊的在上、新的在下，卡放在最下面、捲到底（整個主畫面的閱讀方向都變）。
  - 建議：(a)（現在），試玩後再看。
- EP. **正文的硬規則（AI_TASKS 4.1 的 H4、H10）**。
  - 背景：最高準則是正文原樣存、不篩選。硬規則只擋格式（狀態欄、骰值與檢定語彙、機制的數字），不審內容；不過就重試，試到最後沒過，現在是「正文沒寫成」，最後那一次的字只留在畫面上。
  - 選項：
    - (a) 維持；
    - (b) 拿掉這個檢查，模型寫什麼存什麼；
    - (c) 照樣檢查與重試，但試到最後沒過時把最後那一次的原文存成正文。
  - 建議：(c)，最符合「原樣存」。要改的是 chain.ts 的寫正文失敗那一支，下一張架構師單。
- EQ. **不串流時的逾時**。
  - 背景：閒置 3 分鐘照舊（使用者指定）。不串流時中間沒有事件，等於整段要在 3 分鐘內回來，思考長的模型可能逾時。
  - 選項：
    - (a) 維持 3 分鐘；
    - (b) 不串流的請求另外放寬（例：10 分鐘）。
  - 建議：(a)，逾時多了再說。
- ER. **任務鏈列與判定卡同時顯示每一步**。
  - 背景：使用者要任務鏈列預設顯示，判定卡也列每一步，判定中兩處重複。
  - 選項：
    - (a) 維持「一直展開」；
    - (b) 判定卡出現時任務鏈列收起來，套用之後再出現；
    - (c) 預設改回出錯時展開，判定卡負責判定中的顯示。
  - 建議：(a)（照使用者），試玩後再看要不要 (b)。

## 完成時回報

- 2026-12-05：完成（cpp-architect）。引擎與介面都做了；介面還缺的見第五節。不變式 1940～1963（1964～1969 保留）；ADR 0032。
