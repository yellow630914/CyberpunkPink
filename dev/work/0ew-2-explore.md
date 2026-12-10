# 0ew-2：委託副本大修・探索——守衛的視線距離、遭遇卡與它的動作、一組守衛、每一筆警戒的原因、給畫面的守衛與門

- 上層：0ew（設計稿 `dev/work/0ew-commission-overhaul.md` 第三節、7.1 節「探索」）
- 交給：cpp-feature
- 目標：現實面的委託地圖照 SITES 12.5 節（0ew）走：守衛看得到的距離有限、開戰之前一定先跳遭遇卡、可以潛行繞過或繞過去、一組守衛一場戰鬥、每一筆警戒都寫原因；給畫面守衛、門、遭遇卡的視圖。
- 依賴：0ew-1（核心的視線、`gridWalk` 的 `blocked`、ext 的慣例與 ADR、待過測試）已提交。可以和 0ew-3、0ew-4、0ew-7 同時做（不改同一個檔）。
- 規格出處（只讀這幾節）：
  - [SITES](../../docs/world/SITES.md) 12.5 節全節（主表、「什麼時候開戰」、「強攻、潛行、交涉在地圖上」、「警戒從哪來」）
  - [DATA](../../docs/systems/DATA.md) 9.5 節（`explore_rule`）
  - [COMMISSION_MAPS](../../docs/content/COMMISSION_MAPS.md) 1.1 節（哪些格子擋視線）、1.5 節
  - 0ew-1 的 ADR（`dev/adr/` 裡標題有 0ew 的那一份）：ext 的鍵與形狀以它為準
- 可以改的路徑：
  - `engine/src/features/explore/*`
  - `engine/tests/features/`：把 `engine/tests/pending/0ew-2-explore.test.ts` 搬過來；explore 原有的測試（`engine/tests/features/M2-explore.test.ts` 裡驗 `spotted` 的幾條）「被看到就當場開打」改成新的期待（同一張單改，不另外留）
- 可以用的介面（0ew-1 定案後回頭改這一節）：
  - 核心 `engine/src/core/grid/sight.ts`：`sees(sheet, a, b, range?)`、`sightCells(sheet, from, range)`、`guardSight(content, { patrol, dark })`、`GUARD_SIGHT`、`pickSpot(sheets, sheet, post, wanted?)`
  - 核心 `sightHere(k, ctx)`、`sightOf(def)`（判斷黑暗與隊上有沒有光）
  - 核心 `gridWalk` 的 `stop`（遭遇卡停下）、`blocked`（擋路的門）
  - 登錄表：`k.grid.onEnter`、`k.grid.passRule`、`k.grid.usesOf`、`k.battle.onEnd`、`k.hooks.on('map.arrive' | 'report.before')`、`k.activity.allow`、`k.content`（登記 `explore_rule`）
  - explore 現有的 `rollFor`（`uses.ts`，有 `roller` 參數）、`dcBase`、`extOf`、`extChange`
- 不可以做的事：
  - 不 import 別的功能（commission、netrun、sites…）；委託寫什麼只從 ext 讀。
  - 不改 `ui/`、不改核心、不改資料。
  - 不改戰鬥規則（我方先機只用現有的 `edge`，對方先發現只用現有的 `pre.spotted`）。
  - 不 commit、不 stash。

## 一、要做的事

### 1. 規則表 `explore_rule`

- 在 explore 的 `install` 登記內容種類 `explore_rule`（id `default`，可蓋），`validate` 照 DATA 9.5 節：`sight_post`、`sight_patrol` 1～9 的整數，`sight_dark` 0～9 的整數；都是選填，沒寫用 `GUARD_SIGHT`。
- 規則表的資料檔與欄位表由 0ew-4 寫；這張用測試自帶的資料。

### 2. 視線（`sight.ts`、`walk.ts`）

- `sees` 換成核心的，帶距離：站崗的用 `guardSight(content, { patrol: false, dark })`，巡邏的用 `{ patrol: true, dark }`。
- 黑暗：這一張圖的預設視野比平常短（`sightOf(sheet.def) < 5`），而且沒有照明把隊伍的視野拉長（`sightHere(k, ctx) <= sightOf(sheet.def)`）。隊上有光就不減（SITES 12.5 節「黑暗」）。
- explore 自己的 `between`、`sees`、`pickSpot` 拿掉（改用核心的）；巡邏的 `patrolOf`、`stepMover` 留著。

### 3. 一組守衛（`ext.ts`、`walk.ts`）

- 讀 `ext.guards` 的新形狀（組 → 成員；0ew-1 ADR）。舊形狀（鍵是 G 的 id、沒有 `members`）當成一組一個成員。
- 每個成員一個位置：站崗的在那個 G；那個 G 有巡邏路線（`patrols[].guard` 是它）的照路線走，位置存在 `movers[<G 的 id>]`（和現在一樣）。
- 任何一個成員觸發，開的是這一組的一場戰鬥（`foes` 全部），遭遇點照「那個成員所在區塊的」（`pickSpot`）。
- 打贏（`k.battle.onEnd`）：這一組每一個成員都拿掉（站崗的格子記 `used`，巡邏的 `movers` 記 `gone`）。戰鬥的 `origin.ext` 帶 `group` 與成員清單，讓 onEnd 知道要清誰。
- 詞條那一組（`extra`）是另一組，規則一樣。

### 4. 遭遇卡（`ext.contact`）與它的動作

照 SITES 12.5 節「什麼時候開戰」的表。**任何情況都不直接開戰**，只寫 `ext.contact` 並在這一步 `stop`：

| 情況 | 強攻（`ext.stealth` 不是 true） | 潛行、交涉過了（`ext.stealth === true`） |
|---|---|---|
| 這一步結束時，有成員看得到你（含進圖那一步 `arrive`） | `contact.how = 'seen'` | 每個成員一次警戒 +5（`ext.seen_by`，照舊）、日誌一行，不跳卡 |
| 走到成員上下左右相鄰的一格，他沒看到你 | `how = 'near'` | `how = 'ask'`（`ext.waved` 裡的成員不再問） |
| 想走進成員站的那一格 | 走不進去：放行規則回「<守衛>擋在那裡。」（走到旁邊時已經照上一列跳過卡；SITES 12.5 節「一次走好幾格」的「巡邏的人擋在路上」） | 同左 |
| 巡邏的成員走進你那一格或你旁邊 | 照上面兩列（看到你是 `seen`，相鄰而沒看到是 `near`） | 照上面兩列 |
| 代勞：`ext.direct` 而且進圖那一格就在成員旁邊 | `how = 'direct'` | 同左 |

- `ext.slipped` 裡的組（潛行繞過成功）：走出這一組全部成員的視線之前不再擲、不再跳卡；走出去就從 `slipped` 拿掉。
- 日誌的寫法：潛行「<守衛>看了你一眼，你低頭走過去」，交涉（`ext.cover === 'talk'`）「<守衛>擺擺手讓你過去」。

新的動作（函式從 `engine/src/features/explore/index.ts` 匯出；報告的 `action` 都用 `grid.` 開頭，委託的放行清單 `commit:grid.` 已經包含）：

| 函式 | 報告的 action | 什麼時候可以 | 做什麼 |
|---|---|---|---|
| `contactView(k, state)` | — | 隨時 | 待選的遭遇卡，沒有是 null：標題（被發現了／你們摸到他們旁邊／要先動手嗎）、組的名字與交代、勢力、成員（兵種、等級、人數）、發現的那一個成員與所在的區塊名、怎麼發現的一句、誰先手、增援（警戒 ≥ 60 而且還沒加過時「增援一起來：多 N 個」）、可以選的動作與每一個的原因（不能選是一句原因） |
| `contactAct(k, state, choice)` | `grid.contact` | 有待選的遭遇卡 | `choice` 是下面五個之一 |
| ・`engage` | | 每一種卡 | 開戰：`seen` 帶 `pre.spotted: true`（`ext.edge` 照舊）；`near`、`ask`、`direct` 帶 `edge: 'ally'`、不帶 `pre.spotted`。卡片的標籤：`seen`、`near` 是「開戰」，`ask`、`direct` 是「先動手」 |
| ・`slip` | | `near` | 全隊潛行：隊上每個人用 `rollFor(['stealth'], dc, …, roller)` 擲一次，對 DC 基準（`dcBase(ext)`），都過才過。過了：這一組進 `ext.slipped`、清掉卡。沒過：開戰，對方先手（`edge: 'foe'`）。和內海的 `teamStealth` 同一條規則（0ew-1 ADR 第三節） |
| ・`pass` | | `ask` | 不擲；那個成員進 `ext.waved`、清掉卡 |
| ・`back` | | `near` | 退回 `contact.back`、清掉卡；退開那一步照一般走路結算（監視器、巡邏都算） |
| ・`cancel` | | 點守衛那一格開出來的 `ask` | 清掉卡，人不動 |
| `askGuard(k, state, member)` | `grid.ask` | 沒有待選的卡、那個成員在你上下左右相鄰 | 主動找他打：寫 `how: 'ask'` 的卡（選項是先動手、算了） |
| `waitTurn(k, state)` | `grid.wait` | 沒有待選的卡 | 原地等一拍：巡邏的人走一格；不算監視器的警戒；之後照樣看有沒有被看到、有沒有人走到你旁邊 |

- `contact` 待選時：`k.grid.passRule` 對任何格子回「先決定要不要動手。」；巡邏不動；`waitTurn`、`askGuard`、撬鎖、駭開、用標記都擋（原因同一句）。
- 跳卡的那一步本身是一份報告（回退回到跳卡之前，SITES 12.5 節「遭遇卡」）；開戰那一步另一份。
- 開戰的 `origin.ext` 多 `foe: { name, why }`（組的 `name`、`why`；沒寫用 ext 給的預設——commission 寫好預設才交過來，這裡沒有就不帶）。
- 遭遇卡的內容同時寫一則日誌（報告的摘要寫是誰、怎麼發現的、誰先手）。

### 5. 每一筆警戒的原因（`ext.alert_log`）

- explore 自己加的每一筆都寫一筆：監視器（`camera`；同一個區塊連續走的合成一筆，`steps` 加一、`n` 加二，`text` 是「在<區塊>的監視器底下走了 N 格（警戒 +X）」）、潛行或交涉過了被看到（`seen`）、撬鎖失敗（`pick_fail`）、破門（`break`）、駭開失敗（`hack_fail`）、迴圈失敗（`loop_fail`）。寫法照 SITES 12.5 節「警戒從哪來」的表。
- 報告的 `outcome.summary` 照原因寫（不要只寫「監視器拍到你了。」）。
- 別人加的（事件、AI 的效果、連動）：掛 `k.hooks.on('report.before')`，草稿裡對這張地圖警戒的變更、而這份草稿沒有同時寫 `alert_log` 的，補一筆 `why: 'other'`，`text` 用報告的摘要（0ew-1 ADR 第六節）。
- `n` 是夾在 0～100 之後實際加上去的量，加總等於警戒的變化。

### 6. 給畫面的視圖（都是純讀，不提交）

- `guardView(k, state)`：這張圖上每一組（還在的）——`id`、`name`、`why`、勢力、打倒了沒；每個成員：位置、站崗或巡邏、人數、看得到的格子（`sightCells`）、巡邏的路線與下一步、接下來往哪個區塊走、有沒有看到你、`ext.waved`／`slipped` 的狀態。沒放人的 G 不列（UI 7.4.2 節「沒放人的崗位不畫」）。
- `doorView(k, state, at)`：一扇門的每一種開法：撬鎖、破門（只有強攻）、駭開、用憑證、接管控制面板；每一種的成功率（和真的擲骰同一個算法：DC、加值、擲幾顆；用同一個函式算，不要另外寫一份）、會加的警戒、不能用的原因（`unlockBlock` 的句子）、憑證在哪個 `K`、哪個 `C` 管這一區、有沒有被連動打開。
- `gridWalk` 停在門旁邊時，報告的摘要寫「<門>鎖著。」（`passRule('door_locked')` 的原因句改成這樣開頭，後面的辦法交給 `doorView`）。

### 7. 按鈕的名字（待修 0ew 第 ⑥ 點）

- T 格的 use 名字從「拿取／動手」改成「拿取」（`USES`）。目標的「★ <目標>」那顆在 commission 與畫面（0ew-3、0ew-5），這裡不管。

## 二、驗收條件

- `engine/tests/pending/0ew-2-explore.test.ts` 全過，搬到 `engine/tests/features/`。
- explore 原有的測試：期待被看到就開戰的那幾條改成「先有 contact、選了 engage 才開戰」，其他照舊過。
- `npx tsc --noEmit` 對 `src` 與你改的測試沒有新的錯；`npm run layers` 綠。

## 三、不變式（待編號）

- (待編號) 強攻走在委託地圖上，被看到或走到守衛旁邊時一定先有 `contact`，沒有任何一步直接開戰；`contact` 待選時走路被擋、巡邏不動。
- (待編號) 一段只有一組主守衛：組裡任何一人觸發，開的是同一場遭遇，打完整組都不在地圖上。
- (待編號) 現實面的警戒每一次變化都有一筆原因（`alert_log`），加總等於警戒的變化。

## 四、完成時回報

改了哪些檔、測試結果（含改掉的舊測試與原因）、`contactView` 與 `guardView`、`doorView` 的實際欄位（給 0ew-5 綁定）、和規格對不上而先定的（標暫定）。
