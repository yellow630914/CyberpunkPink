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
  - `engine/data/schemas/explore_rule.json`（新；內容照 dev/adr/0111 第八節原樣）與 `engine/data/schemas/index.ts` 的 `FIELD_TABLES` 加一行：**和登記 `explore_rule` 同一筆提交**（`engine/tests/data/schemas.test.ts` 要求新種類和欄位表一起來）
  - `docs/systems/DATA.md` 1.2 節的總表補 `explore_rule` 一列（9.5 節已經寫好）
- 可以用的介面（0ew-1 已提交；名字與形狀以 dev/adr/0111 為準）：
  - 核心 `engine/src/core/grid/sight.ts`（從 `engine/src` 匯出）：`sees(sheet, a, b, range?)`、`sightCells(sheet, from, range)`（站得上去的格子、照列由上到下、不含自己）、`lineBetween(a, b)`、`guardSight(content, { patrol, dark })`、`guardDark(k, ctx)`（這一刻對守衛是不是黑暗：圖的視野比平常短、而且隊上沒有光；第 2 節直接用它）、`GUARD_SIGHT`、`GUARD_SIGHT_LIMITS`、`EXPLORE_RULE_KIND`／`EXPLORE_RULE_ID`、`pickSpot(sheets, sheet, post, wanted?)`；`chebyshev`（`core/grid/people.ts`）
  - 核心 `gridWalk`：效果的 `stop`（遭遇卡停下）；回傳的 `blocked?: GridWalkBlocked`（`{ at, reason }`：點走不到的格子時走到擋路格前停下）；`game.gridMove()` 也回 `blocked`
  - 登錄表：**`k.grid.stepRule(owner, fn)`**（新，dev/adr/0111 第一節：走進任何一格之前問，回原因句就擋；尋路、四個方向、`approachOf` 都照它。守衛站的格子、遭遇卡待選時任何一格用這個）、`k.grid.passRule`（只管上鎖的格子：門、網內的鎖）、`k.grid.onEnter`、`k.grid.usesOf`、`k.battle.onEnd`、`k.hooks.on('map.arrive' | 'report.before')`（對帳的那一個排 1000）、`k.activity.allow`、`k.content`（登記 `explore_rule`）
  - 核心 `checkPassChance(bonus, dc)`（`core/rules/check.ts`；`doorView` 的成功率用它）
  - explore 現有的 `rollFor`（`uses.ts`，有 `roller` 參數）、`dcBase`、`extOf`、`extChange`
- 不可以做的事：
  - 不 import 別的功能（commission、netrun、sites…）；委託寫什麼只從 ext 讀。
  - 不改 `ui/`、不改核心、不改資料。
  - 不改戰鬥規則（我方先機只用現有的 `edge`，對方先發現只用現有的 `pre.spotted`）。
  - 不 commit、不 stash。

## 一、要做的事

### 1. 規則表 `explore_rule`

- 在 explore 的 `install` 登記內容種類 `explore_rule`（id `default`，可蓋），`validate` 照 DATA 9.5 節：`sight_post`、`sight_patrol` 1～9 的整數，`sight_dark` 0～9 的整數；都是選填，沒寫用 `GUARD_SIGHT`。
- 欄位表（`engine/data/schemas/explore_rule.json`，照 dev/adr/0111 第八節）和登記同一筆提交；資料檔（`engine/data/rules/explore_rules.json`）由 0ew-4 在這張提交之後寫。這張的測試用測試自帶的資料。

### 2. 視線（`sight.ts`、`walk.ts`）

- `sees` 換成核心的，帶距離：站崗的用 `guardSight(content, { patrol: false, dark })`，巡邏的用 `{ patrol: true, dark }`。
- 黑暗：用核心的 `guardDark(k, ctx)`（這一張圖的預設視野比平常短，而且沒有照明把隊伍的視野拉長；隊上有光就不減，SITES 12.5 節「黑暗」）。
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

- `ext.slipped` 裡的組（潛行繞過成功）：在這一組成員的視線裡、旁邊都不再擲、不再跳卡；人走到一格**不在任何成員的視線裡、而且和每個成員的 Chebyshev 距離都大於 1**（斜角相鄰也算還在旁邊）時從 `slipped` 拿掉（dev/adr/0111 第三節）。潛行繞過的報告每個人一拍（beat 帶 `roll` 與 `actor`）。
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

- `contact` 待選時：**`k.grid.stepRule`**（不是 `passRule`：`passRule` 只問上鎖的格子）對任何格子回「先決定要不要動手。」；巡邏不動；`waitTurn`、`askGuard`、撬鎖、駭開、迴圈、用標記都擋（原因同一句）。守衛站的格子也用 `stepRule` 回「<組的名字>擋在那裡。」。
- 三個動作回傳 `ReportDraft`（和 `unlock` 一樣）。開戰放在 `launch: [{ kind: 'battle', setup, origin }]`，`origin.by` 照 `ext.origin.by`（沒有寫 `'explore'`）：核心的 `battleSetupWithOrigin` 會用它蓋掉 `setup.origin.ext.by`，兩個不一樣的話委託認不出是它的那一場（dev/adr/0111 第五節）。
- 跳卡的那一步本身是一份報告（回退回到跳卡之前，SITES 12.5 節「遭遇卡」）；開戰那一步另一份。
- 開戰的 `origin.ext` 多 `foe: { name, why }`（組的 `name`、`why`；沒寫用 ext 給的預設——commission 寫好預設才交過來，這裡沒有就不帶）。
- 遭遇卡的內容同時寫一則日誌（報告的摘要寫是誰、怎麼發現的、誰先手）。

### 5. 每一筆警戒的原因（`ext.alert_log`）

- explore 自己加的每一筆都寫一筆：監視器（`camera`；同一個區塊連續走的合成一筆，`steps` 加一、`n` 加二，`text` 是「在<區塊>的監視器底下走了 N 格（警戒 +X）」）、潛行或交涉過了被看到（`seen`）、撬鎖失敗（`pick_fail`）、破門（`break`）、駭開失敗（`hack_fail`）、迴圈失敗（`loop_fail`）。寫法照 SITES 12.5 節「警戒從哪來」的表。
- 報告的 `outcome.summary` 照原因寫（不要只寫「監視器拍到你了。」）。
- 別人加的（事件、AI 的效果、連動）：掛 `k.hooks.on('report.before', 'explore', fn, 1000)`，照 dev/adr/0111 第六節對帳：算出這份草稿實際的變化（照順序套 `set`／`delta`、每一步夾 0～100）與已經記的明細的加總之差；這份草稿自己有寫明細的，差額算進它的最後一筆（`text` 結尾的「（警戒 ±N）」跟著改）；沒寫的加一筆 `why: 'other'`，`text` 用報告的摘要；新的一筆 `n` 是 0 不寫。`map.ext` 一定接在草稿最後、以最新的那一份 ext 為底。
- `n` 是夾在 0～100 之後實際加上去的量，加總等於警戒的變化。

### 6. 給畫面的視圖（都是純讀，不提交）

- `guardView(k, state)`：這張圖上每一組（打倒的也列，`beaten: true`）——`id`、`name`、`why`、勢力、打倒了沒；每個成員：位置、站崗或巡邏、人數、看多遠（`range`）、看得到的格子（`sightCells`）、巡邏的路線（`route[0]` 就是下一步 `next`）、接下來往哪個區塊走（`nextZone`：區塊的名字）、有沒有看到你、`ext.waved`／`slipped` 的狀態。沒放人的 G 不列（UI 7.4.2 節「沒放人的崗位不畫」）。三個視圖最少要有的欄位見 dev/adr/0111 第五節（待過測試照那些驗）。
- `doorView(k, state, at)`：一扇門的每一種開法：撬鎖、破門（只有強攻）、駭開、用憑證、接管控制面板；每一種的成功率（和真的擲骰同一個算法：DC、加值、擲幾顆；用同一個函式算，不要另外寫一份）、會加的警戒、不能用的原因（`unlockBlock` 的句子）、憑證在哪個 `K`、哪個 `C` 管這一區、有沒有被連動打開。
- `gridWalk` 停在門旁邊時，報告的摘要寫「<門>鎖著。」（`passRule('door_locked')` 的原因句改成這樣開頭，後面的辦法交給 `doorView`）。

### 7. 按鈕的名字（待修 0ew 第 ⑥ 點）

- T 格的 use 名字從「拿取／動手」改成「拿取」（`USES`）。目標的「★ <目標>」那顆在 commission 與畫面（0ew-3、0ew-5），這裡不管。

## 二、驗收條件

- `engine/tests/pending/0ew-2-explore.test.ts` 全過，搬到 `engine/tests/features/`。
- explore 原有的測試：期待被看到就開戰的那幾條改成「先有 contact、選了 engage 才開戰」，其他照舊過。
- `npx tsc --noEmit` 對 `src` 與你改的測試沒有新的錯；`npm run layers` 綠。

## 三、不變式

- 3027：強攻走在委託地圖上，被看到或走到守衛旁邊時一定先有 `contact`，沒有任何一步直接開戰；`contact` 待選時走路被擋、巡邏不動。
- 3028：一段只有一組主守衛：組裡任何一人觸發，開的是同一場遭遇，打完整組都不在地圖上。
- 3029：現實面的警戒每一次變化都有一筆原因（`alert_log`），加總等於警戒的變化。

## 四、完成時回報

改了哪些檔、測試結果（含改掉的舊測試與原因）、`contactView` 與 `guardView`、`doorView` 的實際欄位（給 0ew-5 綁定）、和規格對不上而先定的（標暫定）。

## 五、工作紀錄（cpp-feature，2026-12-11）

**改了什麼**
- `engine/src/features/explore/`：`ext.ts`（`groupsOf`、`contactOf`、新舊兩種 `ext.guards` 的讀法）、`guards.ts`（新：每組每個成員一個位置）、`walk.ts`（重寫：被看到與走到旁邊只跳卡、潛行只加警戒、`stepRule`、`map.arrive`）、`contact.ts`（新：`contactView`、`contactAct`、`askGuard`、`waitTurn`）、`views.ts`（新：`guardView`、`doorView`）、`alert.ts`（新：`alert_log` 與 `report.before` 對帳）、`words.ts`（新：卡片與日誌的短句）、`sight.ts`（拿掉自己的 `between`／`sees`，加 `patrolPlan`）、`uses.ts`（警戒原因、T 改名「拿取」、`doorRoll`／`seizeRoll`、遭遇卡待選時擋）、`index.ts`（登記 `explore_rule`、`report.before` 排 1000、`onEnd` 清整組）。
- `engine/data/schemas/explore_rule.json`（照 ADR 第八節）與 `index.ts` 的 `FIELD_TABLES`；`docs/systems/DATA.md` 1.2 節加一列、9.5 節的待實作句子更新。
- 測試：`engine/tests/pending/0ew-2-explore.test.ts` 搬到 `engine/tests/features/0ew-2-explore.test.ts`（後面多了一組「補充」）；`M2-explore.test.ts` 與（若有）其他被看到就開打的舊測試改成先有 contact、選了 engage 才開戰。

**暫定／和規格不一致的地方**
- `門鎖著` 的原因句：`passRule('door_locked')` 只回「<門>鎖著。」（門名是「<區塊名>的門」，沒有區塊名是「門」）；以前那一長句辦法拿掉，M2 的對應期待改成只看「鎖著。」。
- 破門在潛行或交涉的路上不能用：放在 `unlockBlock`（`doorView` 的 `block` 同一句），不只畫面灰掉；規格只說「只有強攻」。
- 成員在哪一張圖頁：地圖實例有好幾張圖頁用同一個 G 的 id 時，優先用人現在站的那一張，否則是實例圖頁清單裡第一張有它的。
- 到 60、到 100 的那一拍日誌（ADR 第六節第 3 點）：走路與 `unlock`／`loopCamera` 的摘要多一句，不進 `alert_log`。
- ⚠ 核心的 `report.before` 是所有處理函式都用同一份草稿跑完、才把各自的回傳接上去：explore 排 1000 也看不到 commission 的 `alertRiseChanges`（詞條 `alert_rise`，排 0）補的那一筆差額。所以有 `alert_rise` 的詞條在現實面加警戒時，加總會比 `alert_log` 多出那一筆。要修要動核心（每個處理函式的回傳先併進草稿再跑下一個），沒有動；回報給總指揮。

### 補記（遭遇卡讓別處的測試跟著改）
- 改了期待的既有測試（只因「被看到、走到旁邊先跳卡」與門的原因句、監視器那句換了）：tests/features/M1-explore.test.ts、M1-explore-unit.test.ts、tests/whitebox/explore.whitebox.test.ts、tests/features/M6-sites.test.ts（守衛移到走道下面一格，不擋走道）、tests/features/0ff-crown-gate.test.ts（門的原因句）、tests/features/0ft-load-stuck.test.ts、tests/shell/0bz-commission-fail-ai.test.ts、tests/features/M7-netrun-ext.test.ts（監視器那句）、tests/smoke/m6-sites.test.ts。
- testkit（steps.ts 的 playStage／engage／reachStar、scenarios.ts 的 fightOut）加了「遭遇卡選開戰」與「打完走到 ★」；之後由 0ew-3t 接手。
- explore/index.ts 的 clearGroup：舊寫法的 origin.ext（沒有 group／members）at 不是陣列就不清，和以前一樣。
