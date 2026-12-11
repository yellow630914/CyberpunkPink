# 0ew-1：委託副本大修・核心與合約——走到擋路的門旁邊停下、守衛的視線搬進核心、ext 的新慣例與 ADR、給下游的待過測試

- 上層：0ew（設計稿 `dev/work/0ew-commission-overhaul.md` 第七節；使用者裁決見 `docs/log/DECISIONS.md` 2026-12-10 的兩筆 0ew）
- 交給：cpp-architect（`engine/src/core`、`engine/src/shell` 是 coreDirs）
- 目標：把 0ew-2～0ew-7 要用的核心能力與資料慣例定下來，寫成一份 ADR，並交出每張下游工單已經寫好、目前會失敗的驗收測試。
- 依賴：0ew-0（規格）已提交。
- 規格出處：
  - [SITES](../../docs/world/SITES.md) 12.5 節全節（「守衛」「被看到」「走到守衛旁邊」「遭遇卡」「門鎖」「一次走好幾格」「什麼時候開戰」「每一段的目標」「警戒從哪來」）
  - [COMMISSIONS](../../docs/systems/COMMISSIONS.md) 2.3 節、第 4 節（代勞）、第 9 節（入口不挑在視線裡、一件委託只有一個名字）
  - [DATA](../../docs/systems/DATA.md) 9.3、9.5 節
  - [COMBAT_SYSTEM](../../docs/systems/COMBAT_SYSTEM.md) 第 10 節
  - [AI_TASKS](../../docs/plan/AI_TASKS.md) 3.17、3.18 節
  - [UI](../../docs/art/UI.md) 7.4 節（給 UI 的驗收測試）
  - [MIGRATION](../../docs/plan/MIGRATION.md) 第 5 節（現實與內海同一套）
- 可以改的路徑：
  - `engine/src/core/grid/`（`walk.ts`；新的 `sight.ts`；`index.ts` 匯出）
  - `engine/src/shell/battle.ts`（寫正文的輸入多 `foe`）
  - `engine/schemas/`（只在欄位表的格式本身要改時）
  - `dev/adr/`（新的一份；號碼用 `ls dev/adr | tail -1` 的下一個，寫這張單時最後一份是 0110）
  - `engine/tests/features/`（核心的新測試）、`engine/tests/pending/0ew-*.test.ts`、`ui/tests/pending/0ew-*.test.ts`（新）
  - `docs/systems/PROMPTS.md`（戰鬥正文的輸入一列）、`docs/systems/DATA.md` 9.5 節（欄位名定案時同步、拿掉「暫定」）
  - 本系列的工單 `dev/work/0ew-2-*.md`～`0ew-7-*.md`：把定案的型別與函式名寫回各張的「可以用的介面」
  - `dev/invariants.md`：**不加**（編號要和其他 session 協調，由總指揮給號碼）；測試裡的不變式先寫「(待編號)」
- 不可以做的事：
  - 不改 L6 功能（`engine/src/features/**`）、不改 `ui/src/**`、不改資料與轉換器；那是 0ew-2～0ew-7 的事。
  - 不 commit、不 stash（總指揮提交）。
  - 不加審核（最高準則）：視線與入口的檢查只是載入警告與生成時挑選，玩家匯入的圖照收。

## 一、核心：點走不到的格子時，走到擋路的地方停下並給原因（`engine/src/core/grid/walk.ts`）

現在 `gridWalk` 走一個目的地、`findPath` 找不到路就丟 `GridBlocked('走不到那裡。')`。改成：

1. 照舊先用放行規則（`passBlock`）找路，找得到就照舊走。
2. 找不到時，再找一次「地形走得過去、或是上鎖的門」的路（判斷和 explore 的 `guardPass` 一樣：`sheet.walkable(x, y) || sheet.traitsAt(x, y).locked`；連接格、店門照舊）。
   - 有路：沿這條路一格一格走，碰到第一個 `passBlock` 不是 null 的格子，就停在它前一格。回傳多一欄 `blocked: { at: [x, y]; reason: string }`（`reason` 是那條放行規則的原因句），報告的摘要寫成「走了 N 格。<原因>」。
   - 第一格就被擋：照舊丟 `GridBlocked(原因)`，和走一個方向被擋一樣。
3. 兩次都找不到：丟 `GridBlocked`，原因要寫出為什麼：
   - 目的地本身站不上去：「那一格站不上去。」
   - 只要把水當成走得過去就有路：「那裡被水隔開了。」
   - 其他：「那裡被牆隔開了，走不到。」
   - 句子可以調，但不可以是空的，也不可以只寫「走不到那裡。」
4. 路上某一步的掛點回傳 `stop`（explore 的遭遇卡會用它），照舊停在那一格。核心不必知道遭遇卡。

型別：`gridWalk` 的回傳多 `blocked?: { at: [number, number]; reason: string }`。呼叫它的地方（`shell/game.ts` 的移動）照舊提交草稿；`blocked` 只是給畫面與測試讀。

## 二、核心：守衛的視線（新檔 `engine/src/core/grid/sight.ts`）

explore 的 `sees()` 現在在 L6（`engine/src/features/explore/sight.ts`），但 fixer（生成避開視線）、commission（地圖預覽、載入警告）、資料測試都要用，L6 之間不能互相 import，所以搬進核心：

- `lineBetween(a, b)`：Bresenham，不含兩端（照 explore 現在的 `between`）。
- `sees(sheet, a, b, range?)`：同一個區塊、中間沒有擋視線的格子（`traitsAt(x, y).see`；兩頭畫線任何一條通就算），而且 `range` 有給時 Chebyshev 距離（x、y 差取大的）≤ `range`。沒給 `range` 是不限距離（和現在一樣）。
- `sightCells(sheet, from, range)`：從 `from` 看得到的每一格（同一區塊、`sees` 成立），不含 `from` 自己。給畫面畫淡紅、給生成與載入警告用。
- 守衛看多遠：`GUARD_SIGHT = { post: 3, patrol: 2, dark: 1 }`（DATA 9.5 節的預設）與 `guardSight(content, o: { patrol: boolean; dark: boolean }): number`。讀 `explore_rule` 的 `default`（有寫、是整數、在範圍內才用；範圍照 DATA 9.5 節），黑暗時減 `sight_dark`，最少 1。`explore_rule` 這個種類由 explore 登記（0ew-2）；核心只讀，沒有這筆就用預設。
- 用哪個遭遇點：`pickSpot(sheets, sheet, post, wanted?)` 也搬進核心（照 explore 現在 `walk.ts` 的 `pickSpot`：指定的先、同一區走路最近的、再來整張最近的；參數從 `GridCtx` 改成地圖的圖頁清單與這一張 `Sheet`）。commission 算 ★（打倒守衛的段放在遭遇點）要和 explore 開戰用的是同一個點，所以兩邊都呼叫核心這一份。
- explore 自己那一份 `sees`、`pickSpot` 由 0ew-2 換成核心的（這張不改 explore）。

## 三、規則：潛行繞過的全隊擲骰

規則和內海的 `teamStealth`（`engine/src/features/netrun/rounds.ts`）一樣：隊上每個人擲一次，取技能清單裡合計最高的那一項，對 DC，都過才過。現實面的技能只有 `stealth`（SITES 12.5 節「潛行繞過」）。**決定：不搬進核心**，由 0ew-2 用 explore 現有的 `rollFor` 對每個人擲（`roller` 參數已經有）。理由：netrun 的那一份綁著 netrun 自己的規則表（`sneak_skills`）與紀錄的標籤，搬進核心要連 `checkBeat`、`skillAttr` 一起搬；規則一樣就算「同一套」。寫進 ADR；之後要合併另開單。

## 四、外殼：戰鬥正文拿得到「是誰、為什麼在這裡」（`engine/src/shell/battle.ts`）

- 寫正文那一步（`battleEndChain` 的 `aiInput`，`narrate`）的 `report` 多一欄 `foe?: { name: string; why: string }`，從這一場戰鬥的 `origin.ext.foe` 讀（0ew-2 的 `battleFor` 寫進去）；沒有就沒有這個鍵（其他戰鬥逐位元組不變）。
- 結算那一步會把戰鬥收掉的話，在收掉之前讀（照現有的 `narrateFrame` 怎麼拿的做）。
- `docs/systems/PROMPTS.md`：寫正文的輸入（`report` 的欄位）補一列 `foe`：「現實面委託的戰鬥：這一組守衛的名字與一句交代（AI_TASKS 3.18 節）」。

## 五、ext 與存檔的新慣例（寫進 ADR；下面是建議的形狀，定案以 ADR 為準）

開圖的人（commission）寫、explore 讀：

```ts
ext.guards: Record<string /* 組的 id：主遭遇 'main'、詞條多的 'extra' */, {
  foes: UnitRef[]
  faction?: string
  name?: string            // 這一組的名字（encounter_name，沒寫用預設；DATA 9.5 節）
  why?: string             // 一句交代（encounter_why，沒寫用預設）
  members: Array<{
    post: string           // 站在哪個 G（標記 id）；巡邏的照那個 G 的路線（patrols[].guard）走
    count: number          // 站在這裡的人數（畫成「×2」）；全部加起來等於 foes 的人數
  }>
}>
ext.direct?: true          // 代勞：出發就站在守衛旁邊，進圖那一步跳「要先動手嗎」（只有先動手）
```

- 舊格式（鍵是 G 的 id、沒有 `members`）讀成一組、一個成員站在那個 G、`count` 是 `foes` 的人數（舊存檔讀得進來；不寫遷移）。
- `ext.stealth`、`ext.edge`、`ext.spot`、`ext.reinforce`、`ext.origin`、`ext.patrol_half` 照舊。
- 交涉過了：`ext.stealth` 照舊是 true，另寫 `ext.cover: 'talk'`（只換日誌與畫面的寫法；COMMISSIONS 2.3 節）。

explore 自己寫：

```ts
ext.contact?: {
  group: string            // 哪一組
  by: string               // 哪一個成員（G 的 id）
  how: 'seen' | 'near' | 'ask' | 'direct'   // 被發現了／你們摸到他們旁邊／要先動手嗎（潛行過了，或點守衛那一格）／代勞
  at: [number, number]     // 那個守衛現在站的格子
  back?: [number, number]  // 退開回到的那一格（走進來之前那一格）
}
ext.waved?: string[]       // 這些成員不再問（選了「繞過去」）
ext.slipped?: string[]     // 潛行繞過成功的組：走出這一組全部成員的視線之前不再擲、不再跳卡
ext.alert_log?: Array<{
  why: 'camera' | 'seen' | 'pick_fail' | 'break' | 'hack_fail' | 'loop_fail' | 'other'
  n: number                // 實際加上去的量（夾在 0～100 之後）
  text: string             // 日誌那一行
  sheet?: string; zone?: string; steps?: number   // 監視器：同一區連續的合成一筆，steps 是格數
}>
```

- 誰先手：`seen` 是對方（`pre.spotted: true`；沒被踩點看過的 `ext.edge: 'foe'` 照舊）；`near`、`ask`、`direct` 是我方（`edge: 'ally'`，不設 `pre.spotted`）。
- `ext.contact` 待選時：explore 的放行規則對任何一格回「先決定要不要動手。」，巡邏不動。
- 起始警戒的明細寫在委託的 run 上（commission 自己的狀態，不在地圖的 ext）：

```ts
run.alert_parts?: Array<{ why: 'scout' | 'modifier' | 'leak' | 'route_fail' | 'carry' | 'link' | 'other'; n: number; text: string }>
```

- ★（每一段的目標）執行時算，不存（SITES 12.5 節）。
- 規則表 `explore_rule`（id `default`，登記者 explore）：`sight_post`、`sight_patrol`、`sight_dark`（DATA 9.5 節）。欄位表 `engine/data/schemas/explore_rule.json` 由 0ew-4 寫。
- 委託的現實面多兩個選填字串 `encounter_name`、`encounter_why`（`stages[].faces.meat`，和 `encounter` 同一層；DATA 9.5 節）。commission 的 `validate` 由 0ew-3 收；欄位表 `engine/data/schemas/commission.json` 由 0ew-4 補。

## 六、ADR

一份，寫背景、選項、決定、後果。至少包含：

1. `gridWalk` 走到擋路格前停下（第一節）。
2. 視線搬進核心、`explore_rule` 由 explore 登記而核心只讀（第二節）。
3. 潛行繞過不搬核心（第三節）。
4. ext 與 run 的新鍵（第五節），以及舊格式怎麼讀。
5. L6 之間怎麼接：commission 寫 ext、explore 讀；畫面要的守衛資料從 explore 的 `guardView` 拿，**不放進 `commissionView`**（設計稿 7.1 節寫了 `commissionView.guards`，因為 L6 不能互相 import 而改這樣；0ew-3、0ew-5 照這個）。
6. 警戒的每一筆原因：explore 自己加的寫 `alert_log`；別人加的（事件、AI 的效果、連動）由 explore 掛 `report.before`，把草稿裡對這張地圖的警戒變更補一筆 `why: 'other'`（`text` 用報告的摘要）。決定加總怎麼對得起來（夾值之後的實際量）。

## 七、給下游的驗收測試（寫好、目前會失敗）

每張一個檔（0ew-7 只搬版面、可以在這張之前開工，不寫待過測試；它的驗收是現有測試、vue-tsc 與瀏覽器），`describe` 的標題寫工單名；測試裡的不變式寫「(待編號)」。最小假資料用 `engine/src/testkit`（`makeGame`、`makeState`）與測試自帶的小地圖；資料類的才讀正式包。

| 檔 | 驗什麼（至少） |
|---|---|
| `engine/tests/pending/0ew-2-explore.test.ts` | 站崗 3 格、巡邏 2 格、黑暗減 1、有光不減；強攻被看到 → `ext.contact.how === 'seen'`、這一步沒有 `battle`；走到旁邊沒被看到 → `near`；潛行過了被看到 → 警戒 +5 一次、沒有 contact；潛行過了走到旁邊 → `ask`，選「繞過去」後同一個人不再問；`contact` 待選時 `grid.move` 被擋、原因「先決定要不要動手。」、巡邏不動；開戰：`seen` 帶 `pre.spotted`、`near` 帶 `edge: 'ally'`；潛行繞過全隊都過才過、沒過開戰對方先手；退開回到上一格；等一格巡邏走一步、不加監視器的警戒；一組兩個人任何一人觸發都是同一場、打完兩人都不在；`alert_log` 每一筆的 `n` 加總等於警戒的變化（監視器同一區連續合成一筆）；`guardView` 的每個成員有位置、站崗或巡邏、`sightCells`、下一步；`doorView` 的撬鎖、破門、駭開成功率和真的擲骰同一個算法；T 格 use 的名字是「拿取」 |
| `engine/tests/pending/0ew-3-commission.test.ts` | 守衛分站（崗位一人、另一個帶 `patrols` 的 G 一人、其餘疊在崗位；詞條那一組不被佔）；`ext.guards.main.name/why` 照資料、沒寫用預設；★ 的位置照 SITES 12.5 節的表（fight／reach／take 拿到後移到 X／check／scene），從那一段每一個入口都走得到；fight 段強攻要打贏而且走到 ★；潛行過了走到 ★ 就算；目標是 `check` 的最後一段沒有主遭遇（詞條、事件加的人照放）、`warnings` 有一句；`run.alert_parts` 起始的每一筆加總等於起始警戒；`commissionView` 有 `brief`、`goal.at`、`goal.text`、`preview`、`alert.parts`、`place`；代勞 → 出發站在守衛旁邊、`ext.direct`；接案後 `commission.name` 是 AI 的標題（假的 AI 服務商）、委託台與 `commissionView.name` 一樣；生成的委託每一段的入口不在任何守衛的視線裡（能挑的時候） |
| `engine/tests/pending/0ew-4-data.pack.test.ts` | 讀正式包：每一件委託的每一個現實面階段，入口不在守衛視線裡（換不掉的列在測試的已知清單，和資料的註明對得上）；目標是 `check` 的最後一段沒有 `encounter`；押金照設計稿 3.10 節（三條路、入口、★、`encounter_name`、`encounter_why`、第 3 段沒有遭遇）；`explore_rule/default` 存在而且數字合法；check-pack 沒有錯誤 |
| `engine/tests/pending/0ew-1-*`（自己的） | 第一、二、四節的核心測試直接放 `engine/tests/features/`，這張做完就要綠 |
| `ui/tests/pending/0ew-5-run-mode.test.ts` | 只測 lib 與 store（不掛元件）：進行中的活動是委託而且這一段在現實面時，主畫面是副本模式（`lib/` 的判斷函式，名字由這張定）；`netrunView.leaveTo('face.net')` 與 `opinionView.returnTo(…, true)` 是 `'/'`；`App.vue` 用的切頁判斷不再送到 `/commission`；store 的 `commission` 那一組有 `guards`、`door`、`contact`、`contactAct`、`askGuard`、`wait`、`goal`、`alertParts`、`preview`（名字照 0ew-5 第一節的表） |
| `ui/tests/pending/0ew-6-flow.test.ts` | 委託頁的分頁是接案、踩點、召集、結算（lib 的清單）；`/commission?tab=run` 導回 `/`；階段對話框的三步與「上一段做完了」頁的資料從 `commissionView` 算（lib 函式）；`RunTab.vue` 不存在 |

## 八、驗收條件

- 第一、二、四節的核心測試在 `engine/tests/features/` 綠；`npx tsc --noEmit` 對 `src` 沒有新的錯。
- `npm run test:pending -- 0ew` 的每一個檔都能跑（失敗是預期的，但不能是語法或 import 錯誤以外的原因卡住整檔——import 新函式失敗算預期）。
- `npm run layers` 綠（核心沒有 import 功能）。
- ADR 寫好；0ew-2～0ew-7 的工單「可以用的介面」照 ADR 改好。
- `python3 tools/docs/check.py` 0 個問題。

## 九、不變式（待編號，總指揮協調後給號碼）

- (待編號) 點走不到的格子，回傳的原因不是空的；擋路的是鎖著的門時，人停在那扇門旁邊（`blocked.at` 是那扇門）。
- (待編號) `sees` 給了距離時，看得到的格子和守衛的 Chebyshev 距離不超過那個距離；不同區塊一定看不到。

## 十、完成時回報

改了哪些檔、ADR 的號碼與重點、每個待過測試檔的件數與目前失敗的原因、和設計稿或規格不一致而先定的（標暫定）、要總指揮協調號碼的不變式。
