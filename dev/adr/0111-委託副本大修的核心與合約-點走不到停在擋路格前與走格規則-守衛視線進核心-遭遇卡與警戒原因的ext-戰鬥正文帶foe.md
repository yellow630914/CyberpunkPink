# ADR 0111：委託副本大修（0ew）的核心與合約——點走不到的格子停在擋路格前、走格規則、守衛的視線進核心、遭遇卡與警戒原因的 ext、戰鬥正文帶 foe

- 工單：dev/work/0ew-1-core-contract.md（0ew 系列的第一張；上層 dev/work/0ew-commission-overhaul.md 第七節）
- 日期：2026-12-10
- 不變式：3004、3005 共兩條（第十節），寫在 `engine/tests/features/0ew-1-core.test.ts`；下游各張待過測試裡另有各自的 (待編號)。總指揮協調號碼。
- 依據：使用者 2026-12-10 的兩筆 0ew 裁決（docs/log/DECISIONS.md）；規格 SITES 12.5 節、COMMISSIONS 2.3／4／9 節、DATA 9.5 節、AI_TASKS 3.17／3.18 節、UI 7.4 節、MIGRATION 第 5 節。
- 改掉的程式：`engine/src/core/grid/walk.ts`（`gridWalk` 的 `blocked`、走不到的原因）、`pass.ts`（走格規則）、`registry.ts`（`stepRule`）、新檔 `sight.ts`（視線、遭遇點）、`index.ts`；`engine/src/shell/battle.ts`（`battleFoeOf`、寫正文的 `foe`）、`shell/game.ts`（`gridMove` 回傳 `blocked`）、`testkit/scenarios.ts`（`walkTo` 被擋也丟錯）、`core/types/battle.ts`（`origin.ext.foe` 的說明）。**存檔格式不變**：新的鍵都在地圖實例的 `ext`、委託的 run 與戰鬥的 `origin.ext` 裡（本來就是功能自己的資料），舊存檔照第四節讀。

## 背景

委託副本的現實面現在「被看到就當場開打」「點門後面的地方只說走不到那裡」「守衛看無限遠」「一場戰鬥只綁一個 G」，玩家不知道為什麼開打、為什麼走不過去、警戒從哪來。0ew 的規格（SITES 12.5 節）改成：守衛的視線有距離、開戰之前一定先跳遭遇卡、可以潛行繞過或繞過去、一組守衛一場戰鬥、點不到的地方走到擋路的門旁邊停下並列出開法、每一筆警戒都寫原因。

這些規則分在 explore（走路、守衛、警戒）、commission（開圖、守衛分站、★、起始警戒）、fixer（生成避開視線）、資料測試與畫面。L6 之間不能互相 import，所以要先定：哪些能力進核心、ext 與 run 上的資料長什麼樣、誰寫誰讀、畫面從哪裡拿。

## 選項

1. **點走不到的格子**：(a) 照舊丟「走不到那裡。」，畫面自己找路；(b) **核心照「門都打得開」再找一次，走到擋路格前停下，回傳 `blocked`**；(c) 畫面先算路再一格一格送。
2. **要擋「走進某一格」的功能規則**（遭遇卡待選時不能走、守衛擋在那一格）：(a) 照工單寫的用 `k.grid.passRule`——但放行規則只問要條件的格子（`locked`），擋不了地板；(b) 用活動的白名單擋整個 `grid.move`——擋不了「只有那一格」，也沒有原因句；(c) **核心加一種走格規則 `k.grid.stepRule`，任何走得上去的格子都問**。
3. **視線放哪裡**：(a) 留在 explore，fixer、commission、資料測試各寫一份；(b) **搬進核心 `core/grid/sight.ts`**；(c) 另開一個 L5 的規則模組。
4. **視線距離的數字**：(a) 寫死在核心；(b) **規則表 `explore_rule`，由 explore 登記，核心只讀**（沒有這筆用預設）；(c) 核心登記。
5. **潛行繞過的全隊擲骰**：(a) 把內海的 `teamStealth` 搬進核心；(b) **不搬，explore 用自己的 `rollFor` 照同一條規則擲**。
6. **畫面要的守衛資料**：(a) 照設計稿 7.1 節放進 `commissionView.guards`（commission 要 import explore 才算得出位置與視線，L6 不行）；(b) **explore 給 `guardView`，commission 不放**。
7. **別人加的警戒怎麼記原因**：(a) 每個會加警戒的功能自己寫 `alert_log`；(b) **explore 掛 `report.before` 對帳，explore 自己的寫明細，其餘補一筆 `other`**；(c) 核心的量表變更帶原因欄位。

## 決定

選 1(b)、2(c)、3(b)、4(b)、5(b)、6(b)、7(b)。逐項如下。

### 一、`gridWalk`：點走不到的格子走到擋路格前停下；走格規則

1. 走一個目的地：先照放行規則（`passBlock`）找路（店門照舊先繞，SITES 17.3），找得到照舊走。
2. 找不到時改用「門都打得開」的路：地形走得上去，或是要條件才過得去的格子（`sheet.walkable(x, y) || sheet.traitsAt(x, y).locked`；連接格、店門照舊）。沿這條路一格一格問 `passBlock`（用前一格當 `ctx.at`，單向鏈路照認），碰到第一個不放行的格子就停在它前一格，回傳 `blocked: { at, reason }`，報告的摘要是「走了 N 格。<原因>」，`outcome.result` 照舊 `'moved'`。第一格就被擋：丟 `GridBlocked(原因)`，和走一個方向被擋一樣，狀態不變。
3. 「門都打得開」也找不到路時，`GridBlocked` 的原因寫為什麼（不可以是空的，也不只是「走不到那裡。」）：目的地本身站不上去（版面外、牆、擺設、水、窗）「那一格站不上去。」→ 把水當成走得過去就有路「那裡被水隔開了。」→ 把牆以外的格子都當成走得過去就有路（擺設、家具擋住）「路被東西擋住了，走不到那裡。」→ 其他「那裡被牆隔開了，走不到。」
4. 路上的掛點先停下（`onEnter` 的 `stop`、開打、接著的報告、換圖）照掛點：停在那一格，**沒有** `blocked`（擋路的那一格還在前面，下次點再走到那裡）；停在門前一格的那一步也照掛點。
5. 現實與內海同一套（MIGRATION 第 5 節）：網內上鎖的節點（`net_foe`、`net_puzzle`、`net_valve`）也是 `locked`，一樣走到前一格停下、原因是那條放行規則的句子（「有東西守在這個節點上。」）。**暫定**：網內的遭遇節點以前點遠處是「走不到」，現在會走到它旁邊停下；內海的遭遇本來就要走上去才開打，停在旁邊不會開打。
6. `game.gridMove` 照舊提交草稿，回傳多 `blocked`；畫面讀它（日誌那一則已經寫了原因，不另外跳錯誤）。testkit 的 `walkTo` 被擋也丟錯（寫出那一格與原因），走不到終點的測試不會默默停在半路。
7. **走格規則** `k.grid.stepRule(owner, fn: StepRule)`，`StepRule = (ctx: GridCtx, x, y) => string | null`：走進任何走得上去的格子之前問，回原因就擋。`passBlock` 的順序是：版面外 →（地形走不上去）「那邊走不過去。」→ 每一條走格規則（照註冊順序，第一個回原因的算數）→ 上鎖格的放行規則。所以：
   - 一個方向的一步、點遠處、畫面的四個方向（`gridView().moves`）、`approachOf` 都照它；尋路（`findPath`）繞開被擋的格子；只有那一條路時照第 2 點走到前一格停下（「巡邏的人擋在路上」）。
   - 擋全部（遭遇卡待選）：點遠處時第一格就被擋，丟 `GridBlocked('先決定要不要動手。')`。
   - 牆照舊是牆的原因，不問走格規則。人（`k.grid.peopleOn` 的 presence）照舊不擋路（dev/adr/0023 P5）；要擋人的是功能自己的走格規則。
   - 規則是純函式、尋路時每一格都問，要便宜（讀 `ctx.state` 的 ext 就好）。走路途中巡邏的人換了位置，規則看的是走之前的狀態；巡邏走到旁邊由 `onEnter` 的遭遇卡停下。

型別：`gridWalk(...)` 回傳 `{ draft; followUps; battle?; blocked?: GridWalkBlocked }`，`GridWalkBlocked = { at: [number, number]; reason: string }`；`game.gridMove(...)` 回傳 `{ status; reason?; reports; blocked? }`。

### 二、守衛的視線搬進核心（`engine/src/core/grid/sight.ts`），`explore_rule` 由 explore 登記、核心只讀

| 匯出 | 內容 |
|---|---|
| `lineBetween(a, b)` | Bresenham，不含兩端（照 explore 原本的 `between`） |
| `sees(sheet, a, b, range?)` | 同一個區塊、中間沒有擋視線的格子（`traitsAt().see`；兩頭各畫一條，任何一條通就算），`range` 有給（有限數字）時 Chebyshev 距離 ≤ `range`；沒給不限距離（和以前一樣） |
| `sightCells(sheet, from, range)` | 從 `from` 看得到的每一格：只列**走得上去**的格子（人站得上去才會被看到；牆、擺設不畫），不含 `from` 自己，照列、再照行的順序 |
| `GUARD_SIGHT` | `{ post: 3, patrol: 2, dark: 1 }`（DATA 9.5 節的預設） |
| `GUARD_SIGHT_LIMITS` | `{ sight_post: [1, 9], sight_patrol: [1, 9], sight_dark: [0, 9] }`（DATA 9.5 節的範圍；explore 的 `validate` 用同一份） |
| `EXPLORE_RULE_KIND`、`EXPLORE_RULE_ID` | `'explore_rule'`、`'default'` |
| `guardSight(content, { patrol, dark })` | 讀 `explore_rule/default`：每一欄是整數而且在範圍內才用，否則那一欄用預設（逐欄，不是整筆不要）；站崗用 `sight_post`、巡邏用 `sight_patrol`，黑暗再減 `sight_dark`，最少 1。`content` 是 `k.content`（或任何有 `get(kind, id)` 的東西；沒登記的種類回 undefined → 全用預設） |
| `guardDark(k, ctx)` | 這一刻算不算黑暗（守衛視線要減）：這張圖的預設視野比平常短（`sightOf(def) < SIGHT.lit`），而且照明沒有把隊伍的視野拉長（`sightHere(k, ctx) <= sightOf(def)`）。`ctx` 可以不帶 `instance`（不帶時只看圖的預設）。工單沒有要求，加它是讓 explore、commission 的預覽、fixer 的生成用同一個判斷 |
| `pickSpot(sheets, sheet, post, wanted?)` | 照 explore 原本的算法：`wanted` 有寫而且在任何一張圖頁找得到就用它；否則同一區塊、**走路**最近的遭遇點（只算走得上去的路）；再來整張最近的（直線）；一樣近取排前面的；沒有遭遇點是 undefined。參數從 `GridCtx` 改成「地圖的圖頁清單（`map.sheets`）、這一張 `Sheet`、崗位的座標」 |
| `chebyshev`（本來就在 `core/grid/people.ts`） | x、y 差取大的 |

- explore 原本的 `between`、`sees`、`pickSpot` 由 0ew-2 換成核心這一份（這張不改 explore）。commission 算 ★（打倒守衛的段放在遭遇點）與 explore 開戰用同一個 `pickSpot`，兩邊不會對不上。
- `explore_rule` 是 explore 登記的可蓋種類（id `default`）。核心只讀不登記：核心不擁有規則表的內容，explore 沒裝時 `content.get` 回 undefined，一律用預設，不會壞。
- 資料測試（0ew-4 的 pack 測試）用核心這一份；轉換器（Python）照同一個算法寫一份，算出來不一樣以測試為準。

### 三、潛行繞過不搬核心

規則和內海的 `teamStealth`（`engine/src/features/netrun/rounds.ts`）一樣：隊上每個人（主角加 `state.party` 裡還在名冊的，去重）擲一次，取技能清單裡合計最高的那一項，對 DC，**都過才過**。現實面的技能只有 `stealth`，DC 是 `dcBase(ext)`。explore 用自己的 `rollFor(k, state, ['stealth'], dc, purpose, tags, roller)` 對每個人擲（`roller` 參數已經有）。

- 過了：這一組進 `ext.slipped`（和內海巡邏的 `calm` 同義：在這一組旁邊、視線裡都不再擲、不再跳卡）。沒過：開戰，對方先手（`edge: 'foe'`，和內海潛行失敗一樣）。
- **什麼時候拿掉 `slipped`**：人走到一格，不在這一組任何成員的視線裡、**而且**和每個成員的 Chebyshev 距離都大於 1（斜角相鄰也算還在旁邊）時拿掉。拿掉之後照一般規則：再被看到、再走到旁邊都會跳卡。
- 擲骰的報告：每個人一拍（timeline 的 beat 帶 `roll` 與 `actor`，和 `rollBeat` 同一個寫法），日誌看得到誰沒過。
- 不搬的理由：netrun 那一份綁著 netrun 自己的規則表（`sneak_skills`）、紀錄的標籤與 `checkBeat`、`skillAttr`；規則一樣就算「同一套」。之後要合併另開單。

### 四、ext 與 run 的新鍵（形狀定案）

讀的時候一律當作不可信的資料：壞掉的欄位當沒寫（照 `features/explore/ext.ts` 的慣例）。

**開圖的人（commission）寫、explore 讀**（地圖實例的 `ext`）：

```ts
ext.guards: Record<string /* 組的 id：主遭遇 'main'、詞條多的那一組 'extra' */, GuardGroup>
interface GuardGroup {
  foes: UnitRef[]                 // 這一組的全部敵人；開戰帶全部
  faction?: string                // 勢力 id
  name?: string                   // 這一組的名字（encounter_name；commission 填好預設才寫，DATA 9.5 節）
  why?: string                    // 一句交代（encounter_why；同上）
  members?: Array<{
    post: string                  // 站在哪個 G（標記 id）；那個 G 有巡邏路線（patrols[].guard 是它）就照路線走，位置在 movers[<G 的 id>]
    count: number                 // 站在這裡的人數（畫成「×2」）；整數 ≥ 1，壞掉當 1
  }>
}
ext.direct?: true                 // 代勞：出發就站在崗位旁邊，進圖那一步跳「要先動手嗎」（只有先動手）
ext.cover?: 'talk'                // 交涉過了（ext.stealth 照舊是 true；只換日誌與畫面的寫法）
ext.controlled_by?: Record<string /* 和 controlled 同一個寫法 "<圖的 id>:<區塊>" */, string /* 連動的名字 */>
                                  // 被連動接管的區是哪個連動（門畫成開的、滑過寫連動名；沒寫只說「已經接管」）
```

- **舊格式**：一組沒有 `members`（或不是陣列、或過濾完是空的）＝鍵是 G 的 id 的舊寫法：讀成一組，id 就是那個鍵，一個成員 `{ post: <鍵>, count: foes.length }`。舊存檔讀得進來，不寫遷移。`members` 裡的 `post` 不是這張圖頁的 `G` 的那一個成員略過；`count` 加總和 `foes` 人數對不上不是錯（`count` 只給畫面），開戰照樣帶 `foes` 全部。
- 同一個 `G` 只屬於一組：兩組寫到同一個 `post` 時，照 `ext.guards` 的鍵順序，前面那一組算數。
- `ext.stealth`、`ext.edge`、`ext.spot`、`ext.reinforce`、`ext.origin`、`ext.patrol_half`、`ext.controlled`、`ext.looped`、`ext.dc_base`、`ext.grade` 照舊。

**explore 自己寫**：

```ts
ext.contact?: {
  group: string                   // 哪一組
  by: string                      // 哪一個成員（G 的 id）
  how: 'seen' | 'near' | 'ask' | 'direct'   // 被發現了／你們摸到他們旁邊／要先動手嗎（潛行或交涉過了走到旁邊、或點守衛那一格）／代勞
  at: [number, number]            // 那個成員現在站的格子
  back?: [number, number]         // 「退開」回到的那一格（走進來之前那一格）；沒有（巡邏自己走過來）時「退開」不能選
  asked?: true                    // 點守衛那一格主動開的（askGuard）：選項是「先動手／算了」，不是「先動手／繞過去」
}
ext.waved?: string[]              // 選了「繞過去」的成員（G 的 id）：之後不再問
ext.slipped?: string[]            // 潛行繞過成功的組（組的 id）：不在任何成員的視線裡、也不在任何成員旁邊（含斜角）就拿掉（第三節）
ext.seen_by?: string[]            // 照舊：潛行或交涉過了，已經看到你的成員（G 的 id），警戒 +5 只算一次
ext.alert_log?: AlertLogEntry[]
interface AlertLogEntry {
  why: 'camera' | 'seen' | 'pick_fail' | 'break' | 'hack_fail' | 'loop_fail' | 'other'
  n: number                       // 實際加上去的量（夾在 0～100 之後；也可以是負的，例如事件降警戒）
  text: string                    // 日誌那一行（explore 自己的句子結尾一律是「（警戒 ±N）」）
  sheet?: string; zone?: string; steps?: number   // 監視器：同一區連續走的合成一筆，steps 是格數
}
```

- 遭遇卡的選項（`contactView().choices` 的 `id`；標籤照 SITES 12.5 節）：

| `how` | 選項 |
|---|---|
| `seen` | `engage`（開戰） |
| `near` | `engage`（開戰）、`slip`（潛行繞過）、`back`（退開） |
| `ask` | `engage`（先動手）、`pass`（繞過去）；`asked: true` 時 `engage`（先動手）、`cancel`（算了） |
| `direct` | `engage`（先動手） |

- 誰先手：`seen` 是對方（`pre.spotted: true`；沒被踩點看過的 `ext.edge: 'foe'` 照舊）；`near`、`ask`、`direct` 是我方（`edge: 'ally'`，不設 `pre.spotted`）；`slip` 沒過是對方（`edge: 'foe'`，不設 `pre.spotted`）。只用戰鬥現有的先機與「開打前被識破」，不加戰鬥規則。
- `ext.contact` 待選時：explore 的走格規則（第一節第 7 點）對任何一格回「先決定要不要動手。」；巡邏不動（沒有走就沒有 `onEnter`）；`waitTurn`、`askGuard`、撬鎖、駭開、迴圈、用標記由 explore 自己擋（同一句）。其他功能在地圖上的動作（commission 的動手檢定、場景）看到 `ext.contact` 也擋，原因同一句（commission 讀得到 ext，不必 import explore）。
- 守衛擋路：成員現在站的格子由 explore 的走格規則回「<組的名字>擋在那裡。」（SITES 12.5 節「一次走好幾格」）。

**開戰的 `origin.ext`**（explore 的 `battleFor` 寫；dev/adr/0016 第五節的慣例之外多的鍵）：

```ts
origin.ext = {
  ...ext.origin,                  // 開圖的人給的（by、commission、stage、face、defeat_event……），照舊
  map, sheet, at, spot, patrol?,  // 照舊（at 是觸發的那個成員站的格子）
  guard: string,                  // 照舊：觸發的那個成員（G 的 id）
  group: string,                  // 新：這一組的 id
  members: string[],              // 新：這一組每個成員的 G 的 id（打贏時清誰）
  pre?: { spotted: true },        // seen
  foe?: { name: string; why?: string },   // 新：組的 name、why（name 沒有就不帶整個 foe）
}
```

- 打贏（`k.battle.onEnd`）：`members` 裡每一個都拿掉——站崗的那一格記 `used`，巡邏的 `movers[<G>]` 記 `gone`。舊的 `origin.ext`（沒有 `group`）照以前只清 `guard` 那一個。

**委託的 run**（commission 自己的狀態）：

```ts
run.alert_parts?: Array<{ why: 'scout' | 'modifier' | 'leak' | 'route_fail' | 'carry' | 'link' | 'other'; n: number; text: string }>
```

- 每一次開這一段的地圖時重寫，加總等於開圖那一刻的警戒（夾值之後）。夾值吃掉的量算進最後一筆（`n` 改小，`text` 寫「到頂了，多的不算」）。
- 「再來一次」（`replay`，重開一份地圖、警戒照離開時的）：照舊的明細加一筆 `{ why: 'carry', n: <離開時的值 − 原本的起始>, text: '上一次進去時加的' }`（`n` 是 0 不加）。
- 舊存檔沒有 `alert_parts`：畫面看到的是一筆 `{ why: 'other', n: <開圖時的警戒>, text: '進來時的警戒' }`（`commissionView` 補，不存）。

**執行時算、不存**：每一段的 ★（`goalAt`）、守衛分站的位置（巡邏的人走到哪照舊在 `movers`）。

### 五、L6 之間怎麼接

- commission 開圖時寫 `ext.guards`（新形狀，`name`、`why` 填好預設）、`ext.direct`、`ext.cover`、`ext.controlled_by`；**不 import explore**，`placeGuards` 不用了。
- explore 只從 ext 讀，不知道委託是什麼；寫 `ext.contact`、`waved`、`slipped`、`seen_by`、`alert_log` 與開戰的 `origin.ext`。
- **畫面要的守衛、門、遭遇卡從 explore 拿**：`guardView`、`doorView`、`contactView`（純讀），動作是 `contactAct`、`askGuard`、`waitTurn`（報告的 action 是 `grid.contact`、`grid.ask`、`grid.wait`，委託的白名單 `commit:grid.` 已經包含）。**不放進 `commissionView`**（設計稿 7.1 節寫了 `commissionView.guards`，因為 commission 不能 import explore 算位置與視線而改這樣；0ew-3、0ew-5 照這個）。commission 自己的地圖預覽（`preview`，選路時、還沒開圖）只列崗位與巡邏起點的座標與人數，要畫視線時用核心的 `sightCells` 與 `guardSight`，不經過 explore。
- 警戒的明細：`commissionView().alert.parts = { start: run.alert_parts, stage: <這張地圖的 ext.alert_log> }`，commission 直接讀 ext（state），不 import explore。舊存檔 `alert_log` 加總和實際的變化對不上時，畫面看到多一筆 `{ why: 'other', n: <差額>, text: '之前的紀錄沒有細目' }`（`commissionView` 補，不存）。
- 戰鬥正文：外殼讀 `origin.ext.foe`（第七節）。
- **explore 的動作**（`contactAct(k, state, choice)`、`askGuard(k, state, post)`、`waitTurn(k, state)`）回傳 `ReportDraft`（和 `unlock` 一樣，由外殼或 store 提交）。開戰放在草稿的 `launch: [{ kind: 'battle', setup, origin }]`，`origin.by` 照 `ext.origin.by`（沒有寫 `'explore'`）：核心的 `battleSetupWithOrigin` 會用 launch 的 `origin.by` 蓋掉 `setup.origin.ext.by`，所以兩個要一樣，`mineOf` 才認得是這件委託的那一場。
- `guardView` 的 `route[0]` 就是 `next`（巡邏下一步要走的格子）；`nextZone` 是巡邏正要去的那個區塊的名字（`zone_names`；沒有名字寫區塊的字母）。
- **commission 給畫面的新欄位**（0ew-3；`commissionView` 與 `goalAt`）：

```ts
goalAt(k, state, run): { sheet: string; at: [number, number]; marker?: string; moved?: boolean } | null
  // 這一段的 ★（執行時算、不存）；這一段不是現實面、或地圖還沒開（選面、選路時）是 null
CommissionView += {
  place?: string                           // def.place；沒有就沒有這個鍵
  brief: string                            // 這一段的介紹：stage_lines 有就用它，沒有用階段的名字
  goal?: GoalView & { at: ReturnType<typeof goalAt>; text: string }   // text 是這一段的目標一句（commission.branch 那一份報告的摘要也寫它）
  alert: { ...; parts: { start: AlertPart[]; stage: AlertLogEntry[] } }   // start 是 run.alert_parts，stage 是這張地圖的 ext.alert_log（沒有是 []）
  preview: {                               // 選了現實面之後（選路時、玩的時候都有）；還沒選面、這一段選的不是現實面是 null
    map: string; sheet: string
    entries: Array<{ branch: string; marker: string; at: [number, number]; scouted: boolean }>   // 列得出來的每一條路（listed）照 branches 的順序；scouted 是踩點開出來的路（kind 'scouted'）
    guards: Array<{ post: string; at: [number, number]; patrol: boolean; count: number }>      // 踩點看過這一段的守衛才列（setup.scouted.guards 含這一段）；照分站的結果，一個 G 一列
    goal: { at: [number, number]; marker?: string } | null      // ★（地圖還沒開也照同一個算法算）
  } | null
  cover: 'assault' | 'stealth' | 'talk' | null                  // 這一段的走法：還沒選路是 null；潛行或踩點開的路過了是 stealth、交涉過了是 talk、其餘 assault
}
```

- 代勞（連動 `skip_explore`）：人站在崗位**上、右、下、左**第一個站得上去的格子，`ext.direct = true`。
- 載入警告的句子（0ew-3；資料測試與 0ew-4 的統計照這些找）：委託寫了遭遇、最後一段是動手的檢定——「commission/<id>：第 N 段的目標是動手的檢定，寫了的遭遇不會放」；委託自己寫的入口在視線裡——「commission/<id>：第 N 段的入口 <E> 在 <G> 的視線裡」；中間人用的地圖（fits 非空）——「special_map/<地圖 id>：<圖頁 id> 的入口 <E> 在 <G> 的視線裡」（照站崗的距離，一個入口一句）。
- explore 給畫面的視圖**至少**要有下面的欄位（0ew-2 可以多給；待過測試照這些驗；0ew-5 綁定照 0ew-2 回報的實際欄位）：

```ts
contactView(k, state): {
  how: 'seen' | 'near' | 'ask' | 'direct'; title: string
  group: string; name: string; why: string | null; faction: string | null
  foes: Array<{ name: string; grade: number | null; count: number }>   // 同兵種同等級合併
  by: string; zone: string | null          // 觸發的成員、他所在區塊的名字
  found: string                            // 怎麼發現的一句
  first: 'foe' | 'ally'                    // 誰先手
  reinforce: number                        // 增援會多幾個（警戒 ≥ 60 而且還沒加過；沒有是 0）
  choices: Array<{ id: 'engage' | 'slip' | 'pass' | 'back' | 'cancel'; label: string; block: string | null }>
} | null
guardView(k, state): Array<{              // 玩家所在那一份地圖實例的每一組（打倒的也列，beaten: true）
  id: string; name: string; why: string | null; faction: string | null; beaten: boolean; slipped: boolean
  members: Array<{
    post: string; sheet: string; at: [number, number]; patrol: boolean; count: number
    range: number                          // 這一刻看多遠（guardSight）
    sight: Array<[number, number]>         // sightCells（成員不在玩家那一張圖頁時是 []）
    route: Array<[number, number]>         // 巡邏接下來要走的格子（走完一圈）；站崗是 []
    next: [number, number] | null; nextZone: string | null   // 下一步、接下來往哪個區塊（名字）
    seesYou: boolean; waved: boolean; gone: boolean
  }>
}>
doorView(k, state, at): {                 // 不是門（不是上鎖的、也不是被打開的門）是 null
  at: [number, number]; name: string; locked: boolean
  opened: string | null                    // 為什麼是開的（「已經接管，門是開的」；有 controlled_by 時寫連動的名字）
  ways: Array<{
    how: 'pick' | 'break' | 'hack' | 'key' | 'control'; label: string
    dc: number | null; bonus: number | null; chance: number | null   // 擲骰的：DC、擲骰面以外的加值合計、成功率 = checkPassChance(bonus, dc)
    alert: number                          // 失敗會加的警戒（破門不論成敗）
    block: string | null                   // 不能用的原因（unlockBlock 的句子）
    where: string | null                   // 用憑證：憑證在哪個 K、哪一區；接管：哪個 C 管這一區
  }>
} | null
```

成功率一定用核心的 `checkPassChance`，`dc`、`bonus` 和真的擲骰（`rollFor` → `rollCheck`）同一個來源，不另外寫一份。

### 六、警戒的每一筆原因：怎麼對帳

不變式（0ew-2 的待過測試驗）：**一張委託地圖開圖之後，`ext.alert_log` 每一筆 `n` 的加總 ＝ 現在的警戒 − 開圖那一刻的警戒**（開圖那一刻的值由 `run.alert_parts` 說明）。

1. explore 自己加的，在同一份報告裡寫明細：監視器（`camera`；最後一筆是同一張圖、同一區的監視器就合成那一筆：`steps` +1、`n` 加上這一格的量、`text` 重寫）、潛行或交涉過了被看到（`seen`）、撬鎖失敗（`pick_fail`）、破門（`break`）、駭開失敗（`hack_fail`）、迴圈失敗（`loop_fail`）。
2. explore 掛 `k.hooks.on('report.before', 'explore', fn, 1000)`（排在所有功能的 `report.before` 之後；commission 的詞條 `alert_rise` 在預設的 0 補差額）。對草稿裡每一張被改到警戒的地圖 M（`{ op: 'meter', kind: 'alert', key: M }`；同一份草稿開了或關了 M 的跳過——開圖的那一下由 `alert_parts` 說明，關掉的不用記）：
   - **實際的變化**：從現在的值開始，照草稿的順序套每一筆（`set` 換掉、`delta` 加上），每一步照量表夾在 0～100（和 `nextMeterValue` 同一個算法），最後的值減開始的值。
   - **已經記的**：草稿裡 M 最後一筆 `map.ext` 的 `alert_log`（沒有就用狀態裡的）每一筆 `n` 的加總，減掉狀態裡的加總（用加總不用筆數：監視器合成時是改最後一筆）。
   - 差額不是 0：這份草稿自己有寫（或改了）明細的，差額算進它寫的最後一筆（`n` 加上差額、`text` 結尾的「（警戒 ±N）」跟著改）；沒寫的，加一筆 `{ why: 'other', n: <差額>, text: <報告的摘要> }`（事件、AI 的效果、委託的動手檢定沒過、連動）。`n` 變成 0 的新一筆不寫。
   - 改了就在草稿最後加一筆 `map.ext`，值是「草稿裡 M 最後一筆 `map.ext` 的值（沒有就用狀態裡的 ext）」換上新的 `alert_log`（ext 是整份換掉的，所以一定要接在最後、以最新的那一份為底）。
3. 到 60、到 100 的那一拍日誌另寫一則（SITES 12.5 節），不是一筆警戒的變化，不進 `alert_log`。

### 七、戰鬥正文拿得到「是誰、為什麼在這裡」

- 外殼新函式 `battleFoeOf(state): { name: string; why?: string } | undefined`：讀 `state.battle.origin.ext.foe`；`name` 要是去掉空白後不是空的字串，`why` 不是空字串才帶。
- 寫正文那一步（`battleEndChain` 的 `aiInput`，`narrate`）的 `report` 多一欄 `foe`；沒有就沒有這個鍵（其他戰鬥逐位元組不變）。結算那一步本來就在戰鬥收掉之前讀 `ctx.state`，所以拿得到。
- `PROMPTS` 寫正文的輸入表補一列 `foe`。

### 八、規則表 `explore_rule` 的欄位表（給 0ew-2 原樣放進 `engine/data/schemas/explore_rule.json`）

```json
{
  "kind": "explore_rule",
  "description": "規則表（features/explore 的 validate；數字欄唯讀，DATA 9.5 節與 1.2.1 節）。現實面探索：守衛看多遠。",
  "x-cpp": { "category": "rules", "group": "規則表", "label": "探索規則", "edit": "form", "order": 72 },
  "type": "object",
  "required": ["id", "name"],
  "examples": [
    { "id": "default", "name": "探索規則" },
    { "id": "default", "name": "探索規則", "sight_post": 3, "sight_patrol": 2, "sight_dark": 1 }
  ],
  "properties": {
    "id": { "type": "string", "pattern": "^[a-z0-9][a-z0-9_.:-]{0,79}$", "description": "id：小寫英文、數字與底線", "x-cpp": { "label": "id", "order": 0 } },
    "name": { "$ref": "cpp:text", "x-cpp": { "label": "名稱", "widget": "text", "order": 0.5, "editorRequired": true } },
    "sight_post": { "type": "integer", "minimum": 1, "maximum": 9, "x-cpp": { "label": "站崗的守衛看多遠（格）", "readonly": true } },
    "sight_patrol": { "type": "integer", "minimum": 1, "maximum": 9, "x-cpp": { "label": "巡邏的守衛看多遠（格）", "readonly": true } },
    "sight_dark": { "type": "integer", "minimum": 0, "maximum": 9, "x-cpp": { "label": "黑暗裡視線再減幾格", "readonly": true } }
  }
}
```

- **提交順序**：`engine/tests/data/schemas.test.ts` 的 (a) 要求「新的種類要和欄位表一起來」，欄位表的種類引擎沒有也紅。所以這張表和 explore 登記 `explore_rule` 要在同一筆提交：**改由 0ew-2 寫這張表並加進 `FIELD_TABLES`**；0ew-4 只寫資料檔 `engine/data/rules/explore_rules.json`（要在 0ew-2 提交之後，資料檔的種類要先有人登記）。
- 委託的欄位表（`commission.json`）的 `encounter_name`、`encounter_why`（`stages[].faces.meat`）與 `place`（最外層）都是選填字串，0ew-4 補；要等 0ew-3 的 `validate` 收了再提交。

### 九、畫面的 lib（0ew-5、0ew-6；待過測試定的名字）

- `ui/src/lib/runMode.ts`（0ew-5）：`inRunMode(view)`——有副本、`step` 不是 `done`，而且是選面或選路（不管哪一面），或在玩現實面時是 true；`routeOnRunStart(prevId, nextId, path)`——委託從沒有變成有、人在 `/commission…` 回 `'/'`，其餘 `null`；`routeOnRunEnd(prevId, nextId, lastAction, settledJob)`——委託從有變成沒有、最新一份是 `commission.finish`／`commission.failed` 回 `'/commission?tab=settle'`（有中間人的 job 再接 `&settled=<id>`），撤退與其餘 `null`。
- `ui/src/stores/engine.ts` 的 `commission` 那一組（0ew-5 加，0ew-6、0ew-7 只用不改）：`guards()`、`door(at)`、`contact()`、`contactAct(choice)`、`askGuard(post)`、`wait()`、`goal()`、`alertParts()`、`preview()`。不在副本裡：`guards()` 是 `[]`，其餘讀的是 `null`，做的被擋（`refused`）。
- `ui/src/lib/commissionFlow.ts`（0ew-6）：`COMMISSION_TABS`（`take`、`scout`、`call`、`settle`）、`tabRedirect(tab)`（`'run'` 回 `'/'`）、`stageSteps(view)`（`prev`（第 2 段起）、`face`、`aux`（有輔助面的人才有）、`branch`（選了輿論叫「準備」）；`state` 是 `done`／`now`／`todo`）、`prevStage(view)`（第 1 段 `null`；之後是上一段的 `{ stage, face, branch, kind, links: <那一段拿到的連動 id> }`）、`latestSettle(reports)`（最新一份 `commission.finish` 或 `commission.failed` 的 `{ id, action, summary, results }`）。

### 十、不變式

- 不變式 3004：點走不到的格子，回傳的原因不是空的；擋路的是鎖著的門時，人停在那扇門旁邊（`blocked.at` 是那扇門）。
- 不變式 3005：`sees` 給了距離時，看得到的格子和守衛的 Chebyshev 距離不超過那個距離；不同區塊一定看不到。

## 後果

- 點門後面的地方不再只說「走不到」：人會走到門旁邊停下，日誌寫原因，畫面在「這裡」列開法。真的走不到時原因說得出為什麼。這一條對街區、家、要地、內海都成立（同一個引擎）；以前測試裡「點門後面就整步擋下」的期待改成「走到旁邊停下」（`tests/core/grid.test.ts`、`grid-m3.test.ts`、`seams-m5.test.ts`、`whitebox/grid.whitebox.test.ts`、`features/0ff-crown-gate.test.ts`：閘門鎖著時點門後面，人走到閘門前停下、`blocked.at` 是閘門；已經站在門前再點一次才整步擋下）。
- 新的走格規則讓功能可以擋「走進某一格」而不必把格子改成上鎖的；尋路、四個方向、`approachOf` 都一致。代價：每一條規則在尋路時每一格都會被問，功能要寫得便宜。
- 視線、遭遇點只有一份，explore、commission、fixer、資料測試不會各算各的；`explore_rule` 沒有資料也能跑（預設）。
- ext 的鍵變多，但都有形狀與舊格式的讀法；ext 是整份換掉的，所以任何人寫 `map.ext` 都要以最新的那一份為底（第六節第 2 點的對帳也照這條）。
- 畫面要的守衛資料分在兩個地方（explore 的視圖、commission 的視圖）；store 的綁定（0ew-5）把它們接在同一組 `commission` 底下，元件不必知道來源。
- 潛行繞過的擲骰在 explore 與 netrun 各一份，規則一樣；改規則時兩邊一起改（之後要合併另開單）。
- 戰鬥正文多一欄 `foe`，只有現實面委託的戰鬥有；其他戰鬥的輸入不變。
