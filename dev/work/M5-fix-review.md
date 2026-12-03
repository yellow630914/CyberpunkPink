# M5-fix-review（M5 收尾修正批・引擎；寫的人 cpp-architect，2026-12-03）

- 交給：分三組做。**甲組（核心）→ cpp-architect 角色**（sonnet）；**乙組、丙組 → cpp-feature**（sonnet）。同時最多兩個子代理（dev/project.md）。三組的檔案範圍不重疊，見下面的分組表。
- 目標：把引擎審查（dev/reviews/2026-12-02-M5.md）的必修 1、應修 4、值得做的建議，和 dev/work/M5-closeout-notes.md 裡屬於引擎、M5 範圍內的欠帳做完；使用者 2026-12-03 的 12 條收尾裁決（dev/status.md 最後一筆）裡屬於引擎的部分一併做。全套回到 0 紅。
- 規格出處：dev/reviews/2026-12-02-M5.md；dev/work/M5-closeout-notes.md；dev/status.md「2026-12-03｜M5 收尾裁決」①～⑫；dev/adr/0020（第十三節接縫一覽與各「實作補記」）；docs/systems 的 MEDIA（2.1、4.5、4.6 節）、OPINION（第 2、4.3b、6 節）、COMMISSIONS（2.3、8 節）、DOWNTIME（4.3、7.2、7.8、7.11 節）、CYBERSPACE（8.8 節）、AI_TASKS（4.8 節）。每一條下面寫了指哪一節。
- 本張負責的裁決：①（偽造不能賣斷或談判換現金）、②（素材與片各算各的）、③（上架與帶牌**不**加內容篩選，審查建議 2 作廢）、④（升席破關歸零，已實作，只確認）、⑥（頻道編制、店長、派工互斥）、⑩（輿論戰入口：引擎不用改）。⑤⑦⑧ 在 M5-fix-bugs（B049、B070、B071）；⑨⑪⑫ 在 M5-fix-ui。
- 不可以做的事：不改 `docs/`（設計書由總指揮跟著回報同步）、不改 `ui/`；不 commit、不 push；不寫 L6 功能的內容資料（只改規則表與格式）；不 import 別的功能（功能之間只走登錄表與掛點）；遇到設計書和程式相反、或設計書沒寫的，停下來在回報列出，不自己裁決（工單裡寫了「暫定」的除外）。
- 這一批的設計取捨寫進 `dev/adr/0020` 文末「實作補記：M5 收尾修正批・甲／乙／丙組」；新的不變式接在第 776 條後面：**甲組 777～789、乙組 790～809、丙組 810～829**（各組先讀檔尾再追加；撞到就重讀）。

## 施工分組（檔案範圍；組與組之間不碰對方的檔）

| 組 | 做什麼 | 檔案範圍 | 角色 |
|---|---|---|---|
| 甲 | 全套紅燈清零、核心介面（報告的 texts／triggers、rest.done 的 spot、戰鬥中放行 text.fill、判讀與文字槽的格式）、狀況 busy 的 `by`／`note`（⑥ 的核心那一半）；順手也做 M5-fix-bugs 的 B045、B046、B050（同一批核心檔） | `engine/src/core/**`、`engine/src/shell/**`、`engine/src/testkit/**`、`engine/src/index.ts`；功能只動 `features/rest/*`（含 `rest_rule` 三個鍵）、`engine/data/rules/rest_rules.json`、`features/home/sleep.ts`、`features/home/peopleInstall.ts`（只改 `rest.done` 那一段）、`features/live/ai.ts`（文字槽的限制）；測試 `engine/tests/core/**`、`tests/probe/contract.probe.test.ts`、`tests/features/M1-picks.test.ts`、`tests/features/M2-fix-bugs.test.ts`、三條逾時的測試檔 | cpp-architect |
| 乙 | 媒體、頻道（編制以外）、輿論戰、直播、偶像、戰敗入口、委託；M5-fix-bugs 的 B044、B047、B048、B070、B071 | `engine/src/features/{media,channel（除 staff.ts）,opinion,live（除 ai.ts）,idol,defeat,commission,social}/**`；`engine/data/rules/{commission,channel,opinion,media,live}_rules.json`；`dev/invariants.md`、`dev/work/M5-plan.md`、`dev/work/M5-smoke.md`（字面改動）；測試 `engine/tests/features/M5-*`（與這些功能有關的）、`tests/smoke/m5-*`、`tests/boundary/M5-media-uses.boundary.test.ts`（只讀、確認）、`tests/whitebox/B044~B048`、`tests/probe/bugs-B070-B071` | cpp-feature |
| 丙 | 家園、派工、店面、簾後館的榜與落幕、規則資料的清理；M5-fix-bugs 的 B049（寄放處）；⑥ 的功能那一半 | `engine/src/features/{home,away,curtain,bills,contract（只加測試）}/**`、`features/channel/staff.ts`（⑥）、`features/fixer/`（只改盯梢的 `LOCKED_METHODS` 那一處）；`engine/data/rules/{home,away,curtain}_rules.json`；測試 `engine/tests/features/M5-home-*`、`M5-away*`、`M5-shop*`、`M5-curtain-board*`、`tests/whitebox/B049*` | cpp-feature |

規則：功能的 `index.ts` 只由「那個功能所屬的組」改；甲組不改乙、丙組的功能檔（上面列的那幾處例外）。`features/{auction,live,opinion}/index.ts` 的 `allowEverywhere('commit:text.fill', OWNER, ['battle', 'defeat'])` 例外參數**不用動**（核心自己放行了，留著無害）；註解過時的由碰到那個檔的組順手改。

## 要做的

### 甲組：核心與紅燈（cpp-architect 角色）

**紅燈清零**（全套現在 8 紅：5 條舊的加 3 條逾時；做完後全套 0 紅，之後的紅都是真的）

1. **「掃原始碼：run 讀了、picks 沒寫」是誤判**（`tests/core/battle-m1-followups.test.ts` 約 100～110 行）。命中的三筆是 `features/commission/run.ts:409` 的 `run.pick?.desk／bring／outsource`，那是副本自己的 `RunPick`（選輿論面時帶的編輯台與料），不是戰鬥行動的 `input.pick`。把掃描式改成只認 `input\.pick\?\.([A-Za-z_]+)`；`seen` 的下限（現在 > 5）照舊要成立。**不改 commission 的程式與存檔欄位名。** 出處：dev/adr/0014；審查應修 4。
2. **media 的 `run.say('…', 'media', …)` 標籤不在 BATTLE_EVENTS**（`tests/core/battle-m1b-review-core.test.ts` 的「掃原始碼：…每一個 run.say 的標籤都在 BATTLE_EVENTS」，命中 `features/media/battle.ts` 94～97 行四處）。BATTLE_EVENTS 是封閉清單（`core/types/battle.ts:416`，「新的事件加在這裡」）：加 `'media'`，註解寫「攝影臂收合、展開、夾上、收回（MEDIA 2.2）」。確認聽事件的人只認自己列舉的標籤、不會因此多算：`features/curtain/heat.ts`（場熱）、`features/live/events.ts`（亮點）各補一條測試（一拍 `media` 不產生亮點、不改場熱）。不變式第 54 條補一句。
3. **`tests/features/M1-picks.test.ts:149` 的「還沒有圖的鍵」清單少一個 `camera`**（media 的攝影臂行動的圖示）：清單加進去（照字母序），`dev/adr/0014` 的對照表補一列（`camera`：媒體的攝影臂行動，介面沒有圖時走退路）。不要求畫圖（介面那邊見 M5-fix-ui）。
4. **B022 清單沒跟上**（`tests/features/M2-fix-bugs.test.ts` 121～131 行「aiKinds 沒有…」那一串）：補 `home_burgle`、`home_expose`、`home_take`、`home_visitor`（四個本來就是 `ai: false`，是清單沒更新）。照字母序放。
5. **contract 探針的例外清單少 `defeat.entry`**（`tests/probe/contract.probe.test.ts` 70～72 行）：`features/contract/index.ts:83` 本來就把 `battle`、`defeat`、`defeat.entry` 排除（使用者 2026-11-27 裁決）；探針與別處（`tests/smoke/m4-whitelist`、`tests/features/M4-contract-props*` 若有同樣的迴圈）的例外清單加上 `defeat.entry`。
6. **三條逾時**：`tests/features/M2-validators.whitebox.test.ts:13`（`testTimeout: 30_000`，兩條 fuzz 在全套下 35.9、35.2 秒）改 120_000；`tests/boundary/m2-meters-ai.boundary.test.ts:146` 那條（預設 10 秒，全套下 11.6 秒）加 `{ timeout: 120_000 }`。單獨跑本來就過，這裡只是放寬。出處：審查應修 4。

**核心介面**（欠帳；M5-closeout-notes 的 M5-core-ai、M5-ai-media、M5-home-people、M5-home-links 各段）

7. **`ReportBeforeAnswer` 加選填 `texts`、`triggers`**：`core/state/hooks.ts:37` 的 `ReportBeforeAnswer` 加 `texts?: ReportText[]`、`triggers?: ReportTrigger[]`（型別在 `core/types/report.ts`）；`core/state/commit.ts` 約 90～101 行把它們**接在這份報告自己的 `texts`、`triggers` 後面**（不去重；格式檢查和報告自己帶的同一套；回傳壞格式整份不收，錯誤訊息點名是哪個掛點的哪個功能）。用途：功能不必改別人的草稿，就能在報告上宣告文字槽的代辦（例：stream_chat）、替睡醒那份報告補觸發點（丙組第 8 項）。測試：測試用的掛點回 `{ changes: [], texts, triggers }`，提交後報告帶著它們；壞格式（`slot` 不是字串）整份不收。
8. **`rest.done` 加 `spot`，拿掉狀態副本上的旗標繞法**（closeout：M5-home-links；DOWNTIME 2.3 節「睡在哪」）。
   - 核心：`HookMap['rest.done']` 的 payload 加選填 `spot?: string`（只有睡覺帶：`home`、`facility`、`wild`，是 rest 的 `SleepSpotId`）；`core/state/rest.ts` 的 `restDone(k, state, kind, spot?)` 一起改。
   - rest：`features/rest/ops.ts` 的 `sleepDraft`（約 205～235 行）不再 `clone(state)` 加 `flags['rest.sleeping_at']`，改成 `restDone(k, state, 'sleep', spot.id)`；`SLEEPING_AT_FLAG` 在 `rest/model.ts`、`home/sleep.ts` 兩處的常數整個拿掉。
   - 回復率加成（原本 home 用衍生數值 `sleep_recover_pct` 的 provider 在帶旗標的副本上算）：rest 新宣告掛點 `rest.sleep_bonus`（`declare module '../../core'` 寫在 rest；payload `{ state, who, spot }` → `{ pct: number; label: string } | void`），`sleepDraft` 把每個回答的 `pct` 加進 `rate`（和 `sleep_recover_pct` 衍生數值並列，藥的被動效果還走衍生數值）；home 把 `home/sleep.ts` 那個 provider 搬成這個掛點的回答，只在 `spot === 'home'` 時答。`sleepBase(k, state, spot?)` 改成吃參數：給了 `spot` 就看它（只有 `'home'` 才可能回一處）、沒給（平常查、預覽）照人所在的那一處。`home/peopleInstall.ts` 約 209 行（家的溫暖、吃得好）同樣改吃 `spot`。
   - 測試：在家、旅館（設施）、露宿各睡一覺，家的加成（回復率、`rested_*`、`snug` 計數器、溫暖）只在睡在家時出現；任何狀態副本、存檔裡都沒有 `rest.sleeping_at`；`M5-home-links`、`M5-home-furnish` 現有的睡覺測試不改仍過。
9. **戰鬥中、等著三選一時放行 `commit:text.fill`**（使用者 2026-12-02：AI 補寫的文字已保證不動數字，戰鬥直播的 stream_goal／stream_chat 要寫得回去）：`core/action/coreActivities.ts` 的 `battleActivity.allow` 加 `'commit:text.fill'`、`defeatActivity.allow`（現在是 `[]`）加 `'commit:text.fill'`；`defeatActivity.allows` 與核心「戰鬥中不收別的報告」的說明補一句例外（system 的 text.fill、不能動數字）。測試：戰鬥進行中與等著三選一時 `blockOf('commit:text.fill')` 是 null，`blockOf('commit:別的')` 照舊有原因；用 testkit 的假服務商讓戰鬥直播的 stream_chat 在戰鬥中寫回成功、報告多一份 `text.fill`、戰鬥狀態逐位元組不變。不變式一條。
10. **`IntentDef.askWithoutText`、判讀收重複值**（M5-ai-media 回報）：
    - `core/action/intents.ts:30` 的 `IntentDef` 加選填 `askWithoutText?: boolean`（預設 false）；`shell/game.ts` 的 `readIntent`（約 686 行）把「玩家沒寫字就直接走退路」改成「沒寫字而且 `askWithoutText !== true` 才走退路」；沒字時 `shell/ai/intentTask.ts` 給 AI 的請求寫一句「（玩家沒有寫字：照現況挑最合理的）」。
    - **先讀** `features/opinion/ai.ts` 的 `foePlanText` 與 `MOVE_INTENT`（`pr_move`）的呼叫點（`ui/src/stores/engine.ts` 搜 `MOVE_INTENT`）：如果 `pr_move` 在輪到對手時 text 永遠非空，就只做核心，**不在 `pr_move` 上設旗標**，回報寫一句；若確實有「沒字也要問」的呼叫，在 `pr_move` 上設旗標。
    - `checkIntentPicks`（`intents.ts` 約 55～70 行）：重複的值**先去重**（保留第一次出現的順序）再比數量與清單，不再報「不能挑重複的值」；原本斷言那一條的測試跟著改（去重後仍在 min～max 才算過）。
11. **`TextLimit.lines` 允許 0、`limits` 可以照狀態算**（M5-ai-media 回報；MEDIA 直播那一節「句數要剛好等於這一場的目標數」）：
    - `core/action/texts.ts` 的 `define`（約 183～189 行）把 `lines[0] >= 1` 放寬成 `>= 0`；`checkTextOut` 的 `lines` 為 0 時（`[0, n]`）空陣列算過（每一句各自不能是空字串的規則不變）。
    - `TextSlotDef.limits` 型別改成 `Record<string, TextLimit> | ((state: GameState, ref: string) => Record<string, TextLimit>)`；加 `limitsOf(def, state, ref)`；`shell/texts.ts`、`shell/ai/textTask.ts` 用它（函式丟錯或回壞格式 → 這一格當「現在寫不了」丟掉，探針記 `text.skip`）。`define` 遇到函式只驗它是函式。
    - 消費者（也在甲組）：`features/live/ai.ts` 的 `stream_goal` 改成 `limits: (state, ref) => ({ goals: { max: GOAL_LINE_MAX, lines: [n, n] } })`（n 是那一場的目標數）、`stream_chat` 的 `CHAT_LINES` 下限改 0（這一次沒有亮點可以 0 句）。
    - 測試：`lines: [0, 3]` 收空陣列；函式型的 `limits` 隨狀態變；`stream_goal` 句數不等於目標數整批不收。
12. **`apply` 回空陣列時外殼不提交 `text.fill`**（M5-ai-media 回報）：`shell/texts.ts` 的 `settle()` 在 `def.apply` 回 `[]` 時直接丟掉（探針記 `text.drop`，reason `empty`；`TextSkip` 型別補上），不提交空報告、不推進 `seq.report`。測試：`apply` 回 `[]`，`reports.length` 與 `seq.report` 都不變。
13. **狀況 `busy` 帶 `by` 與 `note`（⑥ 的核心那一半）**：`core/types/state.ts:65` 的 `conditions: Array<{ id; until? }>` 加選填 `by?: string`（哪個功能放的）、`note?: string`（給玩家看的「在忙什麼」，一個名詞片語，例：「頻道的製作」「店面的店長」「派去收帳」）；核心變更 `actor.condition`（`core/state/coreChanges.ts` 約 260 行）加選填 `by`、`note`（字串、非空、`note` 最長 40 字，壞的整筆不收），`apply` 把它們寫進那一筆；讀檔的修復（`core/state/` 或 `shell/save.ts` 對 `conditions` 的清理）要留得住這兩個欄位。**舊的沒有 `by`／`note` 的 busy 照舊有效。** 再加一個純函式（放 `core/state/`，匯出）`busyBy(state, id, now)`：回這個人身上沒過期的 `busy` 的 `{ by?, note? }`，沒有是 null——三個功能（頻道、店面、派工）都用它。測試：變更寫得進、壞值整筆不收；存讀之後留得住；`busyBy` 認得過期。不變式一條。

14. **`rest_rule` 的三個鍵移除**（M5-home-base／M5-data-rules 回報）：`features/rest/model.ts` 的 `DEFAULT_REST_RULES`（67～76 行）與格式檢查表（81 行）拿掉 `deposit_weeks`、`lock_weeks`、`rent_order`（home 讀的是 `home_rule`，`engine/data/rules/home_rules.json` 已經有）；`engine/data/rules/rest_rules.json` 與註解（`rest/model.ts:8`）同步；舊資料包裡還寫這三個鍵時 `ruleProblems` 給一句「這個鍵搬到 home_rule 了」的警告而不是整份不收（避免舊資料載不進來）。測試：`tests/data` 的 rest 與 home 規則測試跟著改；全規則表逐格對預設的測試仍過。

**順手（先確認有沒有，沒有就刪掉不用做；工單作者沒有逐條核對）**

15. testkit `DRUG_GAPS` 裡「睡覺回復率那一條」若因為 `sleep_recover_pct` 已經能寫而可以刪，就刪（`src/testkit/drugCatalog.ts:172`）；`checkExtReads`（`src/testkit/layers.ts:164`）若 home 的 `const …` 命名繞法還在，換成明確的例外清單；`grid.usesOf` 在家的地圖上被 work／trade／dive 誤列的話，加家的地圖篩選（核心 `core/grid`）。每一項做不做都寫進回報。

**甲組做完了**（2026-12-03，cpp-architect 角色）：第 1～15 項全做（第 15 項的三小項：`DRUG_GAPS`「睡覺回復率」不能刪、`checkExtReads` 的例外清單機制備好但 home 的 `LEGACY_SLOT` 改名要丙組、家的地圖沒有誤列只補測試）；B045、B046、B050 轉正。不變式 777～788（789 沒用；第 54 條補一句）；ADR 0020「實作補記：M5 收尾修正批・甲組」；新測試 `tests/core/M5-fix-review-core.test.ts`、`tests/features/M5-fix-review-core.test.ts`。**設計書要跟著改的與留下的**都寫在那一段 ADR 補記裡。下游要用的：丙組第 1 項用 `busyBy`（`core/state/busy.ts`）與 `actor.condition` 的 `by`／`note`；丙組第 8 項、乙組第 13 項用 `ReportBeforeAnswer.texts`／`triggers`；丙組請把 `home/model.ts` 的 `LEGACY_SLOT` 改名 `LEGACY_EXT`（`EXT_READ_EXCEPTIONS` 已經列了 `home:rest`）。

### 乙組：媒體、頻道、輿論戰、直播、委託

1. **① 偽造的料不能賣斷、不能談判換現金**（審查必修 1；使用者裁決①）：`features/media/publish.ts`。
   - `sellBlock`（約 250 行）：`m.forged` 時擋，原因一句完整的話：「這是假料，買家不收：只能拿去上架、發文、開節目或進輿論戰，風險自己扛。」；`sellPrice` 對假料回 `null`；`sell()` 裡不必重複檢查（它先呼叫 `sellBlock`）。
   - `dealBlock`（約 315 行）：`take` 是 `cash`（**包含沒寫、預設就是 cash**）而且料是假的時擋，原因：「假料換不到現金：談判只能換人情。」；`take: 'favor'` 照舊可以。`deal()` 在 `cash` 分支再保險擋一次（不能只靠畫面先問）。
   - 不動：上架、發文、開節目、進輿論戰、保命符（`keepMaterial`）對假料照舊；**假料能不能當保命符**現況是可以，回報寫一句請總指揮裁決。
   - 測試（`tests/features/M5-fix-review-media.test.ts`，新）：偽造→`sellBlock` 是那一句、`sell` 丟 `ActionBlocked`；`deal` cash 擋、favor 過、沒寫 take 擋；真料不受影響；**審查寫的迴圈**（`MEDIA_SETUPS.recorder`，偽造後立刻賣斷重複 6 次）帳戶不增加。不變式一條。
2. **`defeat.entry` 的骰面不能取決於 `state.reports.length`**（審查應修 1；GAME_DESIGN 第 3 節、不變式第 5 條）：`features/defeat/entry.ts:98` 的 `const id = \`entry:${s.reason}:${state.reports.length}\`` 改成用 `state.seq.uid + 1`（慣例見 `features/maze/ops.ts:165`），而且 `enterDefeat` 兩條路（開事件視窗的、`acceptedAtOnce` 當場交回的）回傳的草稿都在 `changes` 加 `{ op: 'uid', advance: 1 }`；`deriveRng(state.rng, \`defeat/${id}\`)` 照用新 id。測試：同一個種子、同一個狀態，先塞三份 `text.fill` 的 system 報告再進 `defeat.entry`，抽到的事件與版本和不塞時一樣；AI 開（假服務商）與關結果相同。
3. **② 素材與片各算各的：只改字面，性質測試已經有了**（審查應修 2；使用者裁決②；MEDIA 2.1 節「素材 3 次；片＝來源剪完後最少的那個（最多 2）」）。審查之後邊界測試已經補了 fast-check 的性質測試 `tests/boundary/M5-media-uses.boundary.test.ts`（九列邊界表，含「片的成立次數 ≤ 出生次數」「賣斷之後那一件是 0、其餘不變」「重剪不動次數」），不要重寫。這一項只做：
   - 字面改三處：`dev/invariants.md` 第 760 條（現在寫「一段素材與它剪出的片，各種用法合計不超過設計書允許的次數」）改成「**素材與片各算各的**：素材 3 次、片最多 2 次（取來源剪完扣過之後最少的那個），用片只扣片、不動來源；（其餘照舊）」；`dev/work/M5-plan.md:135` 的「性質測試：…一段素材與它剪出的片合計不會被用超過…」與 `dev/work/M5-smoke.md:35` 的同一句，改成「性質測試：任意順序的用法之後，每一段素材的次數在 0～3、每一支片在 0～2，只減不增，用片不動來源」。
   - 讀一遍那支邊界測試，確認它的斷言就是上面這個意思（第 2 列「合計 ≤ 3」是指**一段素材自己**一生最多被用 3 次，沒有把片算進去）；有含糊的註解順手改清楚。測試本身不改行為。
4. **`opinion/lost.ts` 的說明寫反了、測試用替身驗**（審查應修 3；OPINION 第 6 節「素材的次數在引擎裡還不回來」；ADR 0020「實作補記：M5-opinion-face」第 4 點）：`features/opinion/lost.ts:3` 改成「帶進牌庫的料扣掉的次數**不退**（media 的 `rewind.keep` 保留回去之前的素材庫；退次數是之後的事）」；`tests/features/M5-opinion-face.test.ts` 的真 media 那一條（約 617 行）補斷言「重來之後 `footage.uses` 仍是扣過的數字」（釘住現況，註解寫「media 開始退次數時翻過來」），用替身 `toyMedia` 的幾條在名稱標「替身驗接縫」。**不實作退次數。**
5. **AI 給的 `footage` 效果多夾兩個欄位**（審查建議 1）：`features/media/effects.ts:68-87`，`ctx.level === 'cap'`（AI 路徑）時一併拿掉 `pov`、`origin`，`exclusive` 強制預設（false），`forged` 保留（故事需要）。補一條 AI 對抗測試（帶 `pov: { kind: 'cctv' }`、`exclusive: true`、`origin` 的 AI 效果，寫進去的素材都沒有）。
6. **開一集的掛點答案加上限**（審查建議 3）：`features/channel/episode.ts:369-370` 的 `extra_slots` 相加、`tips_mult` 相乘各夾上限；上限放 `channel_rule` 新的一組 `cap: { extra_slots: 3, tips_mult: 4 }`（暫定，現有 idol 最大是 1 與 2.25，不會被夾到；`channel/model.ts` 的預設、格式檢查表、`engine/data/rules/channel_rules.json` 一起補）；被夾到時在 `plan.lines` 提醒一句。測試：測試用的掛點回 `extra_slots: 99`、`tips_mult: 99`，結果被夾住並有提醒。
7. **花了料卻靜默丟掉效果的兩處**（審查建議 4）：`features/media/publish.ts:192-196` 的 `lineOf`（`k.effects.resolve` 有 `errors` 時現在回空變更，而 `upload` 已經併了 `spend`）與 `features/idol/sing.ts:102`（沒看 `res.errors`）：有 `errors` 就丟 `ActionBlocked`（整份不成立、料不扣）。測試：用一個會讓 resolve 回 errors 的效果驗兩處都不扣料。
8. **「拿掉一個功能」的探針留在 repo**（審查建議 5）：審查寫的探針（八個新功能各拿掉一次，呼叫其餘功能的 15 個畫面資料函式與 5 個入口的 `…Block`：開頻道、時段直播、發文、上架、開一集）補進 `tests/smoke/m5-world.test.ts`，只准丟 `ActionBlocked`。相依的功能（沒有 media 時 channel／social／opinion／idol 的入口；沒有 channel 時 live／idol）都要在裡面。
9. **③ 上架與帶進輿論戰不加內容篩選**（使用者裁決③，審查建議 2 作廢）：`features/media/publish.ts` 的 `planUpload`、`features/opinion/bring.ts:136-146` **不要**加 `tagsAllowed`。不寫程式；加一條測試把現況釘住（關掉某題材的內容篩選，該題材的素材照樣能上架、能帶進牌庫；發文與開節目照舊被擋）。回報寫「③ 已照裁決不做」。
10. **opinion 開場手牌可以超過上限**（使用者 2026-12-02；OPINION 第 4 節「開場手牌與上限」：開場可以超過手牌上限，上限只管每回合抽牌那一步）：`features/opinion/run.ts:81` 的 `draw(n)` 加選填參數 `{ cap: boolean }`（預設 true）；`start.ts:266` 開場發牌用 `{ cap: false }`；每回合抽牌那一步（`run.ts:166`）與其餘的效果抽牌（`fx.ts:163`）照舊受 `hand_max` 管。測試：開場 3＋技能（`open_hand`）＋義體（`open_hand_bonus`）合計 6 張，開場就是 6 張；第一回合抽牌那一步手牌已 ≥ 5 就不再抽、不丟牌；沒加成時照舊 3 張＋抽 2 張。
11. **輿論戰被帶走也給三選一（自己發起的那種也要有「重來」）**（使用者 2026-12-02；OPINION 第 6 節；COMBAT_SYSTEM 8.4 節）：現況 `visit.ts` 的 `takenDraft` 只有 `face` 模式帶 `retry: OPINION_SNAPSHOT`，自己發起（`solo`）的沒有開戰前的快照所以沒有「重來」。做法：`opinion/start.ts` 開戰時（`solo` 也）第一筆變更是 `snapshot.take`（種類 `opinion`、`replace: true`、`label: '輿論戰開打前'`、`data: { setup, origin }`，和 `faceopen.ts` 的 `snapshotChange` 同一個格式，函式改成兩種模式共用）；`visit.ts:54` 的 `retry` 兩種模式都帶。「回到階段開始」在 solo 沒有階段快照所以不出現（`lost.ts` 的 `hasSnapshot('stage')` 判斷已經擋）。commission、defeat 不用改，只補測試。測試：solo 被帶走→等著三選一，選項有「重來」「接受」；「重來」回到開戰前（狀態逐位元組等於開戰前，不在戰役中）；接受照舊結算（標準結果列的敗）；face 模式的既有測試不變。
12. **`ReportRewind.reason` 要有人填、media 改讀它**（M5-core-ai 回報）：`features/commission/close.ts` 的 `RETREAT_REWIND`（187 行）加 `reason: 'retreat'`、`failReturn` 的 rewind（355 行）加 `reason: 'fail'`；`features/media/record.ts:259-275` 的 `onRewind` 不再讀 `carrier.outcome.result === 'retreat'`、`summary.startsWith('你從副本撤退')`，改讀 `reason`（`rewind.keep` 的 payload 已經帶）。行為不變（撤退的紀錄轉素材品質 −1、失敗不扣），只是不再靠比對句子。測試：撤退與失敗各一次，素材品質與紀錄標記同前；改了 `summary` 的字也不影響。
13. **idol／channel／opinion／media 之間四個小對接**（M5-idol 回報）：① channel 的 `EpisodeAnswer` 加選填 `triggers`（`features/channel/episode.ts`；開一集那份報告把答案裡的觸發點接上，握手會的 `handshake`），idol 的 `channel.episode` 回答（`idol/hooks.ts`）在握手會那一集回 `triggers: [{ point: 'handshake', where: { show, host } }]`；② channel 解 `on_grade` 的效果時帶 `actor: 上鏡的人`（現在落在主角，夥伴上鏡的「感載」落錯人）；③ media 的 `spend` 認 `how: 'sing'`（唱出來）標成「非獨家的用法」；④ opinion 的不花點水軍那一拍加 `data.free: true`（`features/opinion` 水軍的 `note`；idol 現在靠掃 `data.cost === 0` 認，改成認 `free` 也行，兩個都認）。每項一條測試。
14. **view 欄位**（ui 各工單回報的「引擎缺」＋使用者裁決⑨「介面說明數字讀引擎，view 缺的欄位由引擎補」）：全部是**選填、只加不改**的欄位；介面那一半在 M5-fix-ui 的丁組對照表。逐條（路徑從 `features/` 起）：
    - media：`media/view.ts` 的 `RecordRow` 加 `source: { kind: string; ref: string | null }`（紀錄的來源種類與來源 id；場景、事件、階段的紀錄沒有報告 id）；`media/cut.ts` 的 `AngleOption` 加 `needs_target?: 'faction' | 'person'`（這個角度要指定抹黑的對象；現在畫面寫死 `smear`）；`ForgeQuote` 加 `attr_name`、`skill_name`（擲骰用的屬性與基本功的名字）；匯出 `FORGE_TYPES`（`cut.ts:28`，從 `media/index.ts` 匯出）；風險出事會惹到誰：`uploadPreview` 加 `trouble: Array<{ kind: 'faction' | 'person'; id: string; name: string }>`；風險的警告門檻（介面現在寫死 `>= 5`）：`uploadPreview`／`cut` 的預覽加 `risk_warn: number`（取規則表 `risk.forged`）。
    - channel：`ShowOption` 加 `hidden?: boolean`、`path_locked?: boolean`（路數鎖住的節目要列出來灰掉）；預算畫面「已撥總額度」與額度內外的拆分（`budget` 的 view 加 `granted_total`、每列 `free`、`over`）；開一集預覽加每一種事件的機率（`episodePreview` 的結果 `events: Array<{ id: string; name: string; chance: number }>`）；`staffSlots` 的每一列加 `loyalty: number | null`（名冊上的人的忠誠）；`Episode`（`channel/model.ts:330`）的紀錄加 `report: string | null`（報告 id）與 `subs_after`（當下訂閱）；`channel.weekly` 的結構化結果（`weekly.ts` 回傳 `{ wages, subs, churn, … }`，給畫面的「上週」）；「可以請誰進編制」清單 `hireOptions(k, state, role)`（名冊上有空的人與他們的原因、薪水預覽）；「這一家業配現在掛得了嗎」`sponsorOptions`／`sponsorBlock`；`dc_parts` 每一項加 `warn?: boolean`（沒有媒體型技能的 +3，審查 S4：介面現在靠比對句子判斷橘字）；`channelView` 加 `reco: { min: number; max: number; step: number }`（推薦權重的範圍與每次的變動量，介面的說明現在寫死「−3～+3、±1」）。
    - idol：`idolView` 加 `far: { unseen_pop: number }`（人氣到這一級以上而且這一週沒露面，親衛隊做過頭的機率更高；介面現在寫死「人氣 60 以上」；取規則表 `far.unseen_pop`）。
    - opinion：`OpinionView` 加 `pending_out: string[]`（花錢與人情的招在戰役結算才扣，出招時記「待扣」的句子）；`HandView` 加 `fake: boolean`（假牌記號）；view 加 `stay: string[]`（留守的人，用 `visit.ts` 的 `stayOf`）；匯出 `SLOTS`（`model.ts:71`）與每回合時段名；`MoveView`（`moves.ts:120`）的 `links`、`OpMove.block` 照 closeout 補欄位、`reserve`／`passives` 帶 `need`、`out` 細節；匯出 `TopicLike`（`bring.ts:43`）；對手步驟的標籤；`deskOptions` 加 `max`（編輯台最多幾人，`desk.ts:94`）、`bringOptions` 加 `max`（`bring_max`）；commission 的 `index.ts` 匯出分支的 `FaceSetup` 型別。
    - live：宿主結束時收播要有 `live.end` 那一拍（`ActivityEndReturn.beats` 核心已經支援，`live` 的宿主結束處理函式回傳它）；`Settled`（`live/settle.ts`）加 `goals: Array<{ text: string; done: boolean }>`；`engine/data/event_scopes.json`（資料）加 `live` 範圍（M5-data-rules 沒補；EVENTS 3.1 補 `live` 觸發點的範圍）。
    - 每個欄位至少一條測試（有值、沒有值）。**做不到的（例如要大改核心才給得出來）列在回報，不硬做。**

**乙組做完了**（cpp-feature，2026-12-03）：第 1～14 項與 M5-fix-bugs 的 B044、B047、B048、B070、B071 都做了；第 14 項 view 欄位有幾條沒做（事件機率、對手步驟標籤、`reserve`／`passives` 的 need／out 細節、commission 匯出 `FaceSetup`、`MoveView` 新欄位），原因與細節見乙組回報與 ADR 0020「實作補記：M5 收尾修正批・乙組」；使用者 2026-12-03 的補充裁決（最後一場輸了對手勢力也 +3、假料不能當保命符、自有串流伺服器＝串流類設備、欠薪不給加成）已照做。

### 丙組：家園、派工、簾後館

1. **⑥ 頻道編制、店長、派工互斥**（使用者裁決⑥；MEDIA 4.5 節、DOWNTIME 4.3 與 7.11 節、FIXER 第 7 節：「一個人一週只做一件事」；原因「他已經在 ○○ 忙了。」，○○ 是那件事）。用甲組第 13 項的 `busy` 的 `by`／`note`：
   - **誰放 busy**：派工（`features/away/jobs.ts` 的 `assign`，`by: 'away'`、`note` 是那件事的名字，例「派去收帳」）；名冊上的人當店長（`features/home/shop.ts`，`by: 'home'`、`note: '店面的店長'`，現況就放 busy，補上 `by`、`note`）；**頻道編制坐上去也放 busy**（`features/channel/staff.ts` 的 `seatStaff`，`by: 'channel'`、`note: '頻道的製作'／'頻道的線人'／'頻道的公關'`）。
   - **誰擋**：三處的「這個人現在能不能」都用甲組的 `busyBy`：`channel/staff.ts` 的 `hireBlock` 與 `busyReason`、`home/shop.ts` 的 `rosterBlock`、`away/jobs.ts` 的 `personBlocks`（`BUSY_REASON` 的 `busy` 那一條）。身上有 busy 而且 `by` 不是自己、`note` 有寫：原因一律是「**${人名}已經在${note}忙了。**」（例：「鮑已經在頻道的製作忙了。」；設計書寫的「他已經在 ○○ 忙了。」的「他」實作成人名，因為這句會出現在好幾個人的清單裡；整句完整、原因由引擎給，介面不另寫；回報請列「設計書要把『他』改成『（人名）』」）；`note` 沒寫的舊 busy 維持原句「正在忙別的事，現在沒空。」。**自己放的 busy 不算擋自己**（頻道的 `busyReason` 現在把編制裡的人也當 busy 擋掉，要排除 `by === 'channel'`，否則帶著製作開一集會被自己擋）；店面已有同樣的做法（`mine`），改成看 `by`。
   - **換下來之後**（MEDIA 4.5「換下來之後，要到下週一才能做別的事」）：`dismissStaff` 把 busy 換成帶 `until`（下一個週一 06:00，用 `weeklyRule(k.timeRules)` 算總分鐘）與 `note: '頻道的交接'` 的 busy；店長放走、派工叫回來維持現狀（叫回來這一週本來就不能再派）。
   - 反過來也成立：當著店長的人派不了工、放不進編制；在編制裡的人派不了工、指定不了店長。
   - 測試：三個方向兩兩一條（先編制再派工、先店長再編制、先派工再店長，各擋並寫那一句）；換下來之後當週擋、過了週一可以；自己放的 busy 不擋自己（帶著製作開一集仍成立）；舊存檔的沒有 `note` 的 busy 仍擋。不變式一條。
2. **home 與 away 的內建種類登記進 `k.content`**（M5-contract-link 回報：契約的 `hasEntry(k, 'staff_job' | 'away_job', job)` 認不出內建的 `maid` 等）：`features/home/index.ts` 的 `install` 在 `defineKind('staff_job', …)` 之後 `k.content.load('staff_job', DEFAULT_STAFF_JOBS)`；`features/away/index.ts` 對 `away_job` 與 `DEFAULT_AWAY_JOBS` 同樣；`staffJobs(k)`（`home/model.ts:589`）、`awayJobs(k)`（`away/model.ts:141`）改成只讀 `k.content`（兩種種類都是 `overridable`，資料同 id 整筆取代，載入順序不影響）。測試：沒載任何資料包時 `k.content.has('staff_job', 'maid')`、`has('away_job', <內建五筆>)` 成立；契約的「工作的安排」（`contract/holder.ts` 的 `jobKindOf`）把 `maid` 認成家務、內建派工認成派工；資料包同 id 蓋掉內建的。出處：dev/adr/0020 第九、十節。
3. **簾後館檔期榜改成帳單之後才算**（M5-curtain-board 回報，建議）：`features/curtain/board.ts` 檔頭說「time.passed，順序 12：帳單 10、頻道 11 之後」，但週一才因欠費停權的人（`bill.settled` 才寫 `suspended`）那一週仍上榜。查 `curtain/index.ts` 的 `time.passed` 註冊順序與 `bill.settled` 的先後：榜要讀到 `bill.settled` 套用之後的 `member.suspended`；做不到靠順序的話，`settleWeek` 開頭自己再看一次「這一週的帳單有沒有讓他停權」。測試：欠費滿 `fee_grace_weeks` 的那個週一，停權的人不上榜、沒有獎金。**④ 月榜升席後破關次數歸零：已經照此實作**（`curtain/patch.ts:122` 的 `promote` 寫 `clears: 0`、`tests/features/M5-curtain-board.test.ts:236` 有測），這一批只確認這條測試還在、把 `board.ts` 檔頭與 `dev/adr/0020`「M5-curtain-board 補記」裡的「暫定」字樣拿掉。
4. **討債：欠繳滿 2 週起每個週一一件**（使用者 2026-12-02；DOWNTIME 7.10 表「第 2 週」）：確認 `features/home/weekly.ts` 約 208～222 行的判斷：現況讀的是**結算之前**的 `arrears`（`b.arrears >= debt_arrears`），所以欠繳剛好到 2 週的那個週一（結算之後才是 2）不來，下一個週一才開始。設計書的「欠繳滿 2 週起」指結算這一個週一的帳單**之後**欠繳週數 ≥ 2：改成「這個週一沒付成功而且（原本的欠繳 + 1）≥ `debt_arrears`」或讀結算之後的狀態（做法由你選，要能讓 `rolls: false` 的重算與 `rolls: true` 的觸發點一致）；之後每個週一照樣一件，補齊就停。測試：欠 1→2 的那個週一有討債觸發點、補齊後下個週一沒有。若你確認現況已經符合設計書，只補測試釘住並回報。
5. **home 的 view 欄位**（M5-ui-home、M5-home-furnish、M5-home-links 回報＋裁決⑨；選填、只加不改）：`home/rooms.ts` 的 `roomsView` 每間房加 `cells: Array<{ sheet: string; x: number; y: number }>`（或外框 `rect`）；`home/peopleView.ts` 的家務列加 `job_id`、`mode`（編號與模式）；`home/view.ts` 的 `Listing` 加 `facility?: string`、`BaseView.pending` 每筆加 `w`、`h`（佔地）、`homeView` 加每件請人搬的價錢 `move_each` 與合計；店面的預覽（`home/shop.ts` 的 `shopView`／預估的 `p`，加盟那一列）加 `franchise_cut`（取 `shop_rule.franchise_cut`；介面現在寫死「抽三成」）；`home/comfort.ts` 的 `ComfortTierView` 加 `effect_text`（那一段的效果說明句，由規則表組出，介面不再自己拼）；`home/index.ts` 匯出 `SocialOdds` 型別（定義在 `lodge.ts:50`）；`layoutProblems`（`layouts.ts`）加一條「每間房從大門走得到」的檢查（資料檢查，一條一句）。每個欄位一條測試。
6. **away 的欄位與小對接**（M5-away 回報）：定義衍生數值 `roster_reliability`（可靠度，目前 away 當 50；名冊功能若有可靠度就接它，沒有就基礎 50，`k.stats` 登記並有 provider 介面；可靠度低於 40 的出事要真的能發生）；`bills` 的 `BillLine` 加選填 `detail?: string`（`features/bills/model.ts`；店面營收與營運費旁「?」的式子，home 的 `bill.collect` 回答帶它）；`features/fixer` 的 `LOCKED_METHODS`（盯梢那條）沒裝 away 時應換回原句（「還沒有開放。」），裝了才是「到名冊上派他去盯梢，週一帶回來。」（改 `fixer` 的一處；原句與新句的出處見 `fixer/index.ts`）。
7. **簾後館 `FallView` 欄位與館方抽成核對**（M5-live-houses 回報）：`features/curtain/fall.ts:496` 的 `FallView` 加 `house: { live_mult: number; tape: boolean }`（內場直播的倍數與內場帶有沒有給）；核對 `house.cut`（館方抽兩成）怎麼套在訂閱與打賞上，把規則表的預設值與實際套用的位置寫進 DATA 11 節要補的說明（回報裡寫，不改 docs）。
8. **睡醒的居家觸發點帶住戶與家務**（建議；M5-home-people 回報；依甲組第 7 項）：`rest` 睡一覺那份報告本來就帶 `rest` 與 `home` 觸發點；`home` 用 `report.before` 的新 `triggers` 欄位，補上 `where`（`residents`、`cohabit`、`staff`、`visitors`），並確認不會讓 `home` 觸發點重複出現（要的話改成由 home 補、rest 在有 home 時不再自己帶）。先讀現況再決定；做不到不擋，列回報。
9. **`shop_trouble` 的 `where` 帶店的種類**（M5-shop 回報）：`features/home/shop.ts` 發 `shop_trouble` 觸發點時 `where` 帶 `shop: <店的種類 id>`（和 `work` 的 `where.own_shop` 對稱）；順手核對 DATA 第 13 節的 `Base.store` 形狀與規則名跟引擎一致，不一致的列回報。
10. **順手（先確認有沒有；工單作者沒有逐條核對）**：bills 補繳後 `arrears` 重複收的問題（closeout：M5-home-base「bills 沒有銷帳入口」）；升級換實例保留 `seen` 與家具補丁（M5-home-furnish）。確認得出來就修並補測試，確認不出來就刪掉、回報寫「查過，沒有」。

**⑤ 寄放處與搬家（B049）也在丙組**，完整寫在 `M5-fix-bugs.md` 的 B049；做的時候先讀那一條再動 `home/ops.ts`、`place.ts`、`stash.ts`、`model.ts`，避免和上面第 2、5 項重複改同一個檔（建議順序：丙 2 → B049 → 丙 5 → 其餘）。

**丙組做完了**（2026-12-03，cpp-feature 角色）：丙 1～10 全做（丙 3 的做法與工單不同：榜的變更改在 `report.before` 接，見 ADR；丙 4 確認現況不符、改成看帳單結完之後；丙 10 的「升級換實例保留 seen 與家具補丁」查過，已經有了）；B049（寄放處）全做；`LEGACY_SLOT` → `LEGACY_EXT`；總指揮追加的兩件：躲風頭（名冊成員的狀態，`home/lowprofile.ts` 加 security 的消退 ×2；「他身上的敵對值」先讀成主角對勢力的敵對值，見 ADR 的「要裁決的」）與睡覺回復率可以是負的（下限 −50）。不變式 802～813（共 12 條；甲 789、乙 803～809 沒用，`tests/smoke/invariants-doc.test.ts`「編號連續」因此紅，等總指揮合併編號）；ADR 0020「實作補記：M5 收尾修正批・丙組」；新測試 `M5-home-depot`、`M5-home-busy`、`M5-home-fix-review`、`M5-curtain-board-bills`。**設計書要跟著改的與留下的**都在那一段 ADR 補記裡。

## 這一批不做（留單，各寫一句為什麼）

- **security 讀住戶的「躲風頭 ×2」**（DOWNTIME 7.8「留宿的名冊成員」那一列；使用者 2026-12-02 說要接）：**停下來，要先問**。現況 `lying_low` 這個狀況整個引擎沒有任何地方設它也沒有任何地方消費它（只出現在「現在沒空」的清單裡），`security/standing.ts` 的 `decayDraft` 只有 FACTIONS 6.3 的「每週 −5、沒有新的敵對值 −10」，**「躲風頭：一週不接委託、不進它的地盤，再 −10」本身在 M2 就沒做**。要先決定兩件事：①「躲風頭」是主角的狀態還是名冊成員的狀態（設計書兩處寫法不同：FACTIONS 6.3 是主角；DOWNTIME 7.8 的「躲風頭的人在這裡」像是名冊成員）；②「敵對值消退 ×2」是主角對勢力的敵對值、還是別的東西。決定之後才有東西可以接 `home_resident { npc }`。回報請總指揮問使用者；程式這批不動。
- **media：階段紀錄反映收合與夾上（`StagePending` 多記調整）、夾上的攝影臂與針孔真的留在現場**（使用者 2026-12-02 裁決「排 M5 收尾修正批」；MEDIA 2.2）：不在這次派的清單裡；各是一個小功能（要新的狀態與地點上的記錄、發現規則）。建議下一輪（M5-fix-2）單獨做。
- **內海化身外觀只能在特定設施換**（使用者第 17 點）、**NPC 自己的日子改成資料加 requires／tags／cooldown 與存檔規則三項、事件與任務點的 `feed` 進動態牆**、**延遲的世界結果 `later`（含每週續排與帶親密度）**：`later` 在引擎裡**整個還不存在**（`engine/src` 搜不到），不是只差續排與親密度。它要先有底子（排程記錄、到時間生效、`life`／`feed`／`state`／`flags`／`event`／`requires`）才談得到續排；DATA 第 4 節寫成事件結果的陣列鍵，而引擎的事件結果是效果清單（`outcomes: { key: Effect[] }`），格式要先定（建議做成一種效果 `later`，由 director 或 npcs 擁有）。這是一個新功能，不是修正；建議和 M6 的任務線一起做，需要時由總指揮另開工單。
- `opinion` 的 `OpinionView`／commission 的 `opinionSetupRequired` 一律嚴格、開場表的 `deny_first_null`、`opponent_pr_per_round` 等欄位、「同一件事兩邊都有人接」（`double_booked`、`rival_crew`）、8 家主要企業強度 +1（M5-fixer-opinion 留下的）；名媛「讀人」、掮客「情報網」寫不出來的效果（M5-skill-opinion-b）；crowd 的 `WhenDef.pop_min` 與 `load.before`、釘住發 `check.before` 等核心掛點（M5-crowd；`whenBlocks` 呼叫 netcombat 的 `rallyBlocks` 會違反分層，要先設計）；`RecordHint.quality`、`DroneDef.rec`、`BLUEPRINT_KINDS` 加 `drone`（核心 `product.ts`，要先定）；統一的人名表（文字槽名字驗證只比 `state.actors`）；退素材次數（`rewind.keep`）；`bill.settled` 帶觸發點；簽公司公演製作費減半；內海戰鬥開播（追蹤度上升）。都是設計還沒定或要新設計，不是修正。
- 設計書不一致（`COMMISSION_TEMPLATES` 的 `firefight` 對 `douse`、OPINION 第 7 節的假身分／買版面／擋對 SKILL_TREES）：總指揮同步 docs，不在程式裡。

## 驗收

- `cd engine && npx tsc --noEmit` 0 個錯。
- 全套 0 紅：`npm test`、`npm run test:smoke`；`npm run test:pending` 只剩 B009。**各組自己只跑下面「測試準則」的指令；全套由總指揮在收尾跑一次。**
- 每一項至少一條行為測試（測行為，不掃原始碼字串；掃原始碼只留負向檢查）；新的不變式照分配的號碼接在第 776 條之後；ADR 0020「實作補記：M5 收尾修正批」每組一段，寫取捨與「設計書要跟著改的」。

## 測試準則（dev/project.md「測試準則」：只跑相關，紅燈記下）

- 每組做完：`cd engine && npx tsc --noEmit`，加該組的測試指令；不跑全套。
  - 甲：`npx vitest run tests/core tests/data tests/features/M1-picks.test.ts tests/features/M2-fix-bugs.test.ts tests/features/M5-ai-media.test.ts tests/features/M5-core-ai.whitebox.test.ts tests/probe/contract.probe.test.ts tests/features/M2-validators.whitebox.test.ts tests/boundary/m2-meters-ai.boundary.test.ts tests/features/M5-home-links.test.ts tests/features/M5-home-furnish.test.ts`（`tests/core/layers.test.ts` 與 `tests/smoke/m5-layers.test.ts` 一定要在內）。
  - 乙：`npx vitest run tests/features/M5-fix-review-media.test.ts tests/features/M5-media-* tests/features/M5-channel* tests/features/M5-opinion* tests/features/M5-commission-opinion.test.ts tests/features/M5-defeat-entry.test.ts tests/features/M5-idol.test.ts tests/features/M5-live* tests/boundary/M5-media-uses.boundary.test.ts tests/smoke/m5-world.test.ts tests/smoke/m5-layers.test.ts`。
  - 丙：`npx vitest run tests/features/M5-home-* tests/features/M5-away.test.ts tests/features/M5-shop* tests/features/M5-curtain-board.test.ts tests/features/M5-contract-link.test.ts tests/data tests/features/M4-curtain-*`。
- 紅燈：照實記在回報（檔案、條數、疑似原因），**不擋進度**；不為此另外花時間跑全套。
- 回報裡要寫：每一項做完了沒（做完／部分／沒做＋原因）、改了哪些檔、測試結果與紅燈、設計書與程式不一致的地方、設計書要跟著改的地方、介面要跟著改的地方（丁組會用）。

## 並行

- 甲、乙、丙三組的檔案範圍不重疊：**甲 ∥ 乙** 可以同時（建議第一輪：這兩組最大）；丙等其中一組回來再開（同時最多兩個），或和介面的丁組「先做」那一半同時跑。
- 相依：乙組第 13 項（觸發點）與丙組第 8 項要等甲組第 7 項；丙組第 1 項（⑥）要等甲組第 13 項；甲組第 11 項的消費者（`live/ai.ts`）由甲組自己改，乙組不要碰 `live/ai.ts`；丙組的 `features/channel/staff.ts` 乙組不要碰。
- 和 M5-fix-bugs 的關係：B045、B046、B050 在甲組做；B044、B047、B048、B070、B071 在乙組做；B049 在丙組做；B043 在介面那張（丁組）。**這兩張工單不要各派一個代理，要按組派**（見 M5-fix-bugs 開頭的對照）。
- 和 M5-fix-ui 的關係：介面等相關的引擎組回來再做「後」那一半（見那張的對照）。
