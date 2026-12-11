# 0ew-3：委託副本大修・委託與中間人——守衛分站、每一段的 ★、最後一段的動手檢定不放遭遇、起始警戒的明細、委託視圖的新欄位、一件委託一個名字（0f2）、生成避開視線

- 上層：0ew（設計稿 `dev/work/0ew-commission-overhaul.md` 第三節、7.1 節「委託」；待修 0f2 併進來）
- 交給：cpp-feature
- 目標：委託在開現實面的地圖時，照 SITES 12.5 節（0ew）把一組守衛分站、交代寫進 ext；每一段算出 ★ 並照新的完成條件判定；畫面要的說明（這一段的介紹、目標、起始警戒的每一筆、選路時的地圖預覽、地點）都從 `commissionView` 拿得到；接案後委託只有一個名字。
- 依賴：0ew-1 已提交；**0eh 已提交**（0eh 改過 `commission/run.ts`、`commission/index.ts`）。可以和 0ew-2、0ew-4、0ew-7 同時做。
- 規格出處（只讀這幾節）：
  - [COMMISSIONS](../../docs/systems/COMMISSIONS.md) 2.3 節（「在哪個畫面」、每一面玩什麼、決定性的一步是動手的檢定時沒有主遭遇、潛行與交涉成功在地圖上的意思、每個副本要寫的欄位）、第 4 節（代勞）、第 9 節（入口不挑在視線裡、一件委託只有一個名字）、第 11 節
  - [SITES](../../docs/world/SITES.md) 12.5 節：「守衛」「每一段的目標」「警戒從哪來」（起始那張表）、「踩點看過的守衛」
  - [DATA](../../docs/systems/DATA.md) 9.3 節（`patrols`、資料檢查）、9.5 節（`encounter_name`、`encounter_why`）
  - [AI_TASKS](../../docs/plan/AI_TASKS.md) 3.17 節（一件委託只有一個名字）、3.18 節（守衛的交代給正文）
  - [UI](../../docs/art/UI.md) 7.4.2、7.4.3 節（畫面要讀哪些欄位）
  - 0ew-1 的 ADR：ext 與 `run.alert_parts` 的形狀以它為準
- 可以改的路徑：
  - `engine/src/features/commission/*`
  - `engine/src/features/fixer/board.ts`、`engine/src/features/fixer/gen.ts`、`engine/src/features/fixer/reach.ts`
  - `engine/tests/features/`：把 `engine/tests/pending/0ew-3-commission.test.ts` 搬過來；`engine/tests/features/0eh-deposit-commission.test.ts` 與 `engine/tests/features/M2-commission-run.test.ts` 裡驗「進圖就 spotted」的那幾條改成新的期待；`engine/tests/smoke/` 裡跑委託現實面的（`m2.test.ts`、`m3.test.ts` 等，跑起來紅了才改）照新規則改
- 可以用的介面（0ew-1 已提交；名字與形狀以 dev/adr/0111 為準）：
  - 核心 `engine/src/core/grid/sight.ts`（從 `engine/src` 匯出）：`sees(sheet, a, b, range?)`、`sightCells(sheet, from, range)`、`guardSight(content, { patrol, dark })`（生成與載入警告照白天：`dark: false`）、`GUARD_SIGHT`、`pickSpot(sheets, sheet, post, wanted?)`（★ 與探索開戰用同一份，兩邊一定是同一個點）
  - 核心 `Sheet`（`marker`、`zoneAt`、`walkable`、`traitsAt().locked`、`findPath(from, to, pass)`、`def.patrols`、`def.spots`）、`openMap`；「鎖著的門算走得到」的走法：`pass = (x, y) => sheet.walkable(x, y) || !!sheet.traitsAt(x, y).locked`（和 `gridWalk` 找擋路格的那一份一樣）
  - `Feature.warnings`（載入警告；`engine/src/core/kernel.ts`）；句子照 dev/adr/0111 第五節
  - explore 的 `placeGuards` **不用了**：ext 由這裡直接寫（形狀照 ADR 第四節：`ext.guards.<組>.members`、`ext.direct`、`ext.cover`、`ext.controlled_by`）；commission 不 import explore
  - `commissionView` 新欄位與 `goalAt` 的形狀照 ADR 第五節（待過測試照那些驗）
- 不可以做的事：
  - 不 import 別的功能（explore、netrun…）；守衛的畫面資料（位置、視線、巡邏）由 explore 的 `guardView` 給，**不放進 `commissionView`**（0ew-1 ADR 第五節）。
  - 不改 `ui/`、核心、資料檔、轉換器。
  - 不改階段、面、輔助、連動、評價、壓力條的門檻（COMMISSIONS 2.3 節「規則不變」）。
  - 不 commit、不 stash。

## 一、要做的事

### 1. 守衛分站（`run.ts` 的 `planMeat`）

照 SITES 12.5 節「守衛」：

1. 主遭遇（`main`）的第一個人站崗位（`face.post`，沒寫是版面上第一個 `G`）。
2. 還有人、而且版面上另有帶巡邏路線（`sheet.def.patrols[].guard`）的 `G`，第二個人去那裡（那個人照路線巡邏）。詞條那一組（`extra`）佔掉的 `G` 不算；詞條那一組照舊挑第二個 `G`，而且**先挑**（避開崗位）。
3. 其餘的人和崗位上的站在一起（`count` 加上去）。
4. 寫進 `ext.guards.main = { foes, faction, name, why, members }`；`extra` 一樣。人數縮減（`scaleEncounter`）照舊，縮完再分站。
5. `name`、`why`：`face.encounter_name`、`face.encounter_why`；沒寫用預設——`name`「<目標勢力的名字>的人」、`why`「<目標勢力的名字>派來看守這裡的人。」（DATA 9.5 節）。`extra` 的預設同樣照它自己的勢力。
6. 交涉過了：`ext.stealth` 照舊是 true，另寫 `ext.cover = 'talk'`。
7. 代勞（`fx.skip`）：不再把人放在崗位那一格；放在崗位上下左右相鄰、站得上去的一格（挑法寫清楚：上、右、下、左第一個站得上去的），並寫 `ext.direct = true`（explore 進圖時跳「要先動手嗎」）。

### 2. 最後一段是動手的檢定時沒有主遭遇

- 最後一段、目標 `kind: 'check'`：主遭遇（`face.encounter` 與 `run.setup.encounter_plus` 加的雜兵）不放。詞條的 `extra_encounter` 與事件加的人（`fx.plus`）照放：沒有主遭遇時，`fx.plus` 自己成為 `main` 那一組站崗位。
- 增援照舊跟著這一段碰到的那一場；這一段沒有任何一場就不另外生。
- 載入警告（`commission` 功能的 `warnings`）：「<委託 id>第 N 段的目標是動手的檢定，寫了的遭遇不會放」。一件一段一句。

### 3. 每一段的 ★

新函式 `goalAt(k, state, run)`（匯出），回傳 `{ sheet: string; at: [number, number]; marker?: string; moved?: boolean } | null`，照 SITES 12.5 節「每一段的目標」：

| `goal.kind` | ★ |
|---|---|
| `fight`（沒寫目標也是） | 核心的 `pickSpot`（崗位、`ext.spot`）選出的遭遇點；那張圖沒有遭遇點時放在崗位上下左右相鄰、站得上去的一格；版面沒有崗位時放在第一個遭遇點（守衛也站在那裡） |
| `reach` | `goal.at` 的標記 |
| `take` | 先是 `goal.at`；拿到之後（`ext.carry` 或那一格 `used`，照現在 `goalView` 判斷拿到的方法）移到第一個 `X`（`moved: true`） |
| `check` | `goal.at` |
| `scene` | `goal.at`；沒寫是這張圖頁第一個 `T`（暫定新規則：走到 ★ 才開場景） |

- 執行時算，不存。
- 完成條件（`goalView` 的 `done`）：
  - `fight`：強攻（或沒過）是打贏**而且**人站在 ★ 上或 ★ 上下左右相鄰；潛行、交涉過了是走到 ★（站上去）。
  - `scene`：站在 ★ 上才能開場景（`playScene` 的原因句：「要先走到<★ 的名字>。」）。
  - 其他照舊。
- `goalView` 多 `at`（上面那個結果）與 `text`（這一段的目標一句，給狀態列與日誌第一則用；例：「打倒欠租人找來的兩個打手，走到主管室門口」「走到牆上的保險櫃，威嚇一次」）。
- 進一段（`chooseBranch` 開地圖的那一份報告）的摘要第一句寫這一段的目標（和 `goal.text` 一樣），讓日誌的第一則和 ★ 對得起來。

### 4. 起始警戒的明細（`run.alert_parts`）

- 這一段開始時的警戒由哪幾筆組成，寫進 `run.alert_parts`（形狀照 ADR）。來源照 SITES 12.5 節「警戒從哪來」的第一張表：踩點擲出 1 與委託的詞條（`setup.alert_start` 裡的；拆不開時中間人那邊要另給明細——看 `fixer/board.ts` 開副本時怎麼算 `alert_start`，拆成 `scout`、`modifier` 兩筆）、惡意韌體的竊聽（`leak`）、選路時潛行或交涉沒過（`route_fail`）、前一段留下來的（`carry`）、連動加減（`link`）。
- 加總等於這一段的起始警戒（夾值之後）。夾值吃掉的量寫在最後一筆的 `text`（「到頂了，多的不算」）。
- 每一段開始時重寫（上一段的不留）。

### 5. `commissionView` 的新欄位（`view.ts`）

| 欄位 | 內容 |
|---|---|
| `place` | 地點（`def.place`；沒有就不寫） |
| `brief` | 這一段的介紹（`stage_lines` 有就用它；沒有用階段的名字） |
| `goal.at`、`goal.text` | 第 3 節 |
| `alert.parts` | `{ start: run.alert_parts, stage: 這張地圖的 ext.alert_log }`（後者只讀 ext，不 import explore） |
| `preview` | 選路時的地圖預覽：這一段現實面用的地圖與圖頁 id、每一條分支的入口（標記 id、座標、是不是踩點開出來的）、踩點看過的守衛（`setup.scouted.guards` 含這一段時，列崗位與巡邏起點的座標與人數；沒踩到是空的）、★ 的位置。還沒選面、或這一段沒有現實面時是 null |
| `cover` | 這一段的走法：`'assault' \| 'stealth' \| 'talk'`（狀態列寫「強攻：被看到就開打」等，UI 7.4.2 節） |

`name` 照舊（第 6 節之後它就是唯一的名字）。

### 6. 一件委託只有一個名字（0f2；`fixer/board.ts`、`fixer/gen.ts`）

- `accept`：AI 的標題驗過（`g` 有值）就寫回 `commission.name`（`const commission = clone(o.commission)` 之後 `commission.name = title`）；`Job.title` 照舊同一個值。
- `gen.ts`：`commission.place` 寫生成時的地點名（現在 `title = ${type.name}・${place}` 的那個 `place`）；`name` 照舊是預設的標題。
- 委託台、委託頁、副本抬頭、日誌、結算讀到的都是 `commission.name`（`commissionView.name`）：查一遍 commission 與 fixer 裡另外拼名字的地方，改成讀它。
- `commission` 的 `validate` 收 `place`（選填字串）。

### 7. 生成避開視線（`fixer/gen.ts`、`fixer/reach.ts`）

- 生成時挑入口（和 `reachPlan` 一起看）：先挑進圖那一格不在這一段任何一個守衛（崗位、巡邏起點）視線裡的入口；視線用核心的 `sees` 加 `guardSight`（白天、不黑暗；站崗的距離看崗位、巡邏的看巡邏起點）。
- 走得通的入口全都在視線裡時照樣可以用，不放棄那張圖（COMMISSIONS 第 9 節）。
- 載入警告（`fixer` 的 `genWarnings` 旁邊加一段，或 `reach.ts` 加一個函式）：fits 非空的地圖，某個入口進圖那一格在某個 `G` 的視線裡（照站崗的距離；那個 G 有巡邏路線的也照站崗算），一個入口一句。正式包的委託自己寫的入口，在 `commission` 的 `warnings` 也照同樣的算法列（「<委託>第 N 段的入口 <E> 在 <G> 的視線裡」）。

### 7b. 遭遇卡待選時擋地圖上的動作

- 這張地圖的 `ext.contact` 有值（探索的遭遇卡還沒選）時，`checkBlock`（動手的檢定）與 `playScene` 都擋，原因「先決定要不要動手。」（dev/adr/0111 第四節；commission 讀得到 ext，不必 import explore）。
- `ext.controlled_by`：內海那邊接管的區（`ext.controlled` 的每一筆）寫上是哪個連動的名字，畫面滑過門時寫它。

### 8. 戰鬥的 origin 帶交代

- 這一張的事只有寫 `ext.guards.*.name/why`（第 1 節）；explore 開戰時把它放進 `origin.ext.foe`（0ew-2），外殼讀它（0ew-1）。這裡確認 `ext.origin` 不會把 `foe` 蓋掉。

### 9. `validate`

- `stages[].faces.meat.encounter_name`、`encounter_why`：選填字串（只有現實面讀；內海、輿論面寫了不讀、不是錯誤）。
- `place`：選填字串。

## 二、驗收條件

- `engine/tests/pending/0ew-3-commission.test.ts` 全過，搬到 `engine/tests/features/`。
- `0eh-deposit-commission.test.ts`：驗「進圖就 spotted」的改成「進圖跳遭遇卡或不跳（看入口）」；其餘照舊過（任務視窗的放行那幾條不能壞）。
- commission、fixer 原有的測試照舊過；改了期待的逐條在回報裡列出原因。
- `npx tsc --noEmit` 對 `src` 與你改的測試沒有新的錯；`npm run layers` 綠。

## 三、不變式

- 3030：委託地圖上的每一個入口，進圖那一格不在任何守衛的視線裡（生成的委託，能挑的時候）。
- 3031：每一段都有 ★（`goal.at`），而且從那一段選得到的每一個入口都走得到（鎖著的門算走得到）。
- 3032：目標是動手檢定的最後一段，不放主遭遇。
- 3033：一件委託接案之後只有一個名字：委託台、委託頁、副本抬頭、日誌、結算讀到的都一樣。

## 四、完成時回報

改了哪些檔、測試結果（含改掉的舊測試與原因）、`commissionView` 新欄位的實際形狀（給 0ew-5、0ew-6 綁定）、`alert_start` 拆不開的地方怎麼處理、和規格對不上而先定的（標暫定）。

## 五、工作紀錄（cpp-feature，0ew-3 實作）

### 改了哪些檔

- `engine/src/features/commission/`：`model.ts`（`place`、`alert_start` 以外的新欄位：`encounter_name/why`、stage `line`、scene goal `at`、`AlertPart`、`Run.alert_parts/alert_from`、驗證）、`run.ts`（`planMeat`、`chooseBranch`、`replay`、`checkBlock`、`playScene` 等）、`view.ts`、`index.ts`（匯出與 `warnings`）；新檔 `alert.ts`（警戒起始與每段的來源拆解）、`guards.ts`（分站）、`goal.ts`（`goalAt` 與完成條件）、`preview.ts`（選路預覽）、`warn.ts`（載入警告）。
- `engine/src/features/fixer/`：`board.ts`（`accept` 把 AI 標題、階段名、階段一句話寫回委託）、`gen.ts`（`place`、入口先挑不在視線裡的、載入警告接 `sightWarnings`）、`reach.ts`（`sightOfEntries`、`sightWarnings`）。
- 測試：`engine/tests/features/0ew-3-commission.test.ts`（從 pending 搬來）；改期待：`0eh-deposit-commission.test.ts`、`M2-commission-run.test.ts`、`M2-commission-close.test.ts`、`M2-commission-gen.test.ts`、`FIX-reach.test.ts`（新增一條視線警戒、舊的一條只排除視線警戒）。

### 暫定的決定（和規格對不上或規格沒寫，標暫定）

1. **`alert_start` 的拆法（暫定）**：算 `alert_start` 的 `go` 在 `fixer/scout.ts`，不在這張單可改的路徑裡，所以沒動它。commission 自己拆：詞條（`commission_modifier` 的 `alert_start`）= 一筆 `modifier`，剩下的 = 一筆 `scout`（追殺的 +20 也混在這一筆）。`setup.alert_parts` 若有給而且加起來剛好等於 `alert_start` 就照它用（讓 `go` 之後可以直接帶明細），否則忽略。**建議 `go` 之後把追殺、踩點分開寫進 `setup.alert_parts`。**
2. **階段一句話**：commission 不能 import fixer，所以 `accept` 把 AI 的 `stage_lines` 抄進 `commission.stages[i].line`，`commissionView.brief` 讀它（沒有就用階段名）。
3. **舊存檔的警戒明細**：沒有 `run.alert_parts` 的舊存檔，`alert.parts.start` 退成一筆 `other`，地圖上 `alert_log` 加不到現在值的差額補一筆 `other`「之前的紀錄沒有細目」。新存檔不補。
4. **動手的 fight 目標沒有守衛時**（資料沒寫遭遇、或 `fx` 全部縮掉）：視為「已經打倒」，只要站到 ★（或旁邊一格）就算。
5. **潛行／交涉（有 `stealth`）的 fight 目標**：站上 ★ 就算（不必打）；強攻：打贏之後站在 ★ 或 ★ 旁邊一格就算。
6. **scene 目標沒寫 `at`、地圖又沒有 T**：不擋（沒有 ★ 就不要求站位）。
7. **`checkBlock` 的順序**：先「這一段的目標不是動手的檢定」「已經動過手」，再「先決定要不要動手。」，再「要先走到…」。`playScene` 是先「先決定要不要動手。」再「要先走到…」。

### 規格問題 / 要總指揮決定的

- **潛行的 ★ 可能被守衛擋住走不到**：`pickSpot` 選的遭遇點可能在守衛擋路那格的後面（`M2-commission-run` 的小辦公室：入口走道只有守衛站的那一格通得過去）。0ew-2 的走格規則不讓人走進守衛站的格子，所以潛行的人到不了 ★，只能繞或打。生成端（`reach.ts` 的可達性）目前算的是「入口走得到崗」，沒有算「守衛站著擋路時走不走得到 ★」。建議 0ew-4 的資料檢查或 `reach.ts` 之後補一條。
- **`src/testkit` 還沒跟上遭遇卡（要總指揮或測試那一張改）**：`playStage`、`fightOut`、`untilIdle`、`engage`（`src/testkit/steps.ts`、`scenarios.ts`）都假設「走到守衛旁邊就開戰」。0ew-2 之後會先跳遭遇卡，這些 helper 要先選「開戰」（`contactAct(k, state, 'engage')`）再打，打完還要走到 ★。這張單沒有權限改 `src/testkit`，所以用 testkit 的測試（`M2-fix-review`、`M3-fix-review`、冒煙 m2/m3/m4/m5、probe、long）會紅，紅燈清單見回報。建議的 helper：`engageContact(game)`（有待選的卡且卡上有「開戰」就提交 `contactAct(..., 'engage')`，回報告）；`fightOut` 開頭、`playStage` 的 `settle` 開頭、`untilIdle` 迴圈裡先呼叫；`playStage` 打完後若 `commissionView().goal.at` 還沒完成就 `walkTo` 過去。
- **押金等任務線的委託資料還沒改入口**（0ew-4）：`fx_lian_c_1a` 的 E1 在 G1 視線裡，所以 0eh 測試的第 1、2 段仍然跳遭遇卡（這條測試現在驗的是「先跳卡、選開戰才開打、打完走到 ★」）；0ew-4 把入口改掉之後，那兩段不會再跳卡，測試裡 `stage < 3` 的「一定有卡」那幾句要跟著改成「有卡就選開戰」。

### 改掉的舊測試期待（逐條與原因）

- `0eh-deposit-commission.test.ts`：進圖不再是 `spotted`+直接開打，而是 `contact` 遭遇卡；改成「先有卡、選開戰才開打、打完要走到 ★ 才換下一段」。「撤退之後」「副本裡開打」「主管室的門」「一進圖就開戰」幾條都先選開戰。67 個任務點走一步的那條：進圖有卡時略過走路探測（卡開著地圖暫停是核心的規則，主線測試驗過）。
- `M2-commission-run.test.ts`：`guards.G1` 改 `guards.main`；`fightHere` 加選開戰與走到 ★；潛行那條改成「走到守衛旁邊先跳『要先動手嗎』，選繞過去，把人放到 ★ 才有里程碑」（警戒 9 變 7：不再多走一格監視器）；「入口被保全看到」改成先是 `grid.arrive contact`、選開戰才有 `battle.start`；`skip_explore` 改成站在守衛旁邊（不是守衛那格）、跳卡、我方先手；scene 目標要先站到 ★；「重來這場戰鬥」打完要走到 ★。
- `M2-commission-close.test.ts`、`M2-commission-gen.test.ts`：同上（`engage`、`toStar`、`guards.main`）。
- `FIX-reach.test.ts`：「示意世界原本的圖也不警告」排除新增的「視線裡」警告（`tw_room` 的 E1、E3 本來就在 G1 視線裡）。

### 不變式

- 3030：委託地圖上的每一個入口，進圖那一格不在任何守衛的視線裡（生成的委託，能挑的時候）。
- 3031：每一段都有 ★（`goal.at`），而且從那一段選得到的每一個入口都走得到（鎖著的門算走得到）。
- 3032：目標是動手檢定的最後一段，不放主遭遇。
- 3033：一件委託接案之後只有一個名字：委託台、委託頁、副本抬頭、日誌、結算讀到的都一樣。
- 3034：special_map 的入口在守衛視線裡時載入出警告（`FIX-reach.test.ts`）。

### 驗證結果與紅燈（cpp-feature 交回時）

- 綠：`0ew-3-commission.test.ts` 36 條、`0eh-deposit-commission`、`M2-commission-run`（72）、`M2-commission-close`、`M2-commission-gen`、`M2-commission-aux`、`FIX-reach`（16）、`FIX-fits`、`FIX-scale`、`M3-commission-net`、`M5-commission-opinion`；`npm run -s layers` 綠；`tsc --noEmit` 對 `src` 與改的測試 0 錯；`tools/docs/check.py` 0 個問題。
- 紅（原因：`src/testkit` 的 `playStage`／`fightOut`／`untilIdle`／`engage` 還是舊流程——走到守衛旁邊就開戰、打完就換下一段；新流程要先選「開戰」、打完走到 ★。這張單不能改 testkit，所以沒動）：
  - `tests/smoke/m2.test.ts` 10、`m2-world.test.ts` 6、`m3.test.ts` 4、`m4-market.test.ts` 2、`m5.test.ts` 4、`m5-replay.test.ts` 1、`m5-whitelist.test.ts` 1
  - `tests/features/M2-fix-review.test.ts` 3、`M3-fix-review.test.ts` 1、`M2-commission-order.whitebox.test.ts` 1、`tests/whitebox/W014-W015-fix-review.test.ts` 1
  - `tests/smoke/m6-sites.test.ts` 1（`gridMove` 被拒；多半是遭遇卡待選，未逐條確認）
  - 後三項（order.whitebox、W014、m6-sites）自己手寫走路，沒有用 playStage；錯誤訊息都指向同一類（沒選開戰、沒走到 ★），但沒有逐條確認。
  - 修法：testkit 加 `engageContact` 並接進 `fightOut`、`playStage`、`untilIdle`，`playStage` 打完走到 ★（見上面「規格問題」）；手寫走路的幾條各加一次選開戰與走到 ★。

## 六、testkit 跟上（0ew-3t，cpp-architect，2026-12-11）

0ew-2 交回時已經在 testkit 加了一版（`playStage`、`engage`、`fightOut` 選開戰，新增 `reachStar`）；這張單照它往上接，整理成一套，並處理總指揮追加的 0ew-2／0ew-3 連帶紅燈。

### testkit 現在的一套（`engine/src/testkit/`）

| 函式 | 在哪 | 做什麼 |
|---|---|---|
| `engageContact(game)`（新） | `scenarios.ts` | 有待選的遭遇卡、卡上的「開戰／先動手」選得了，就選它開戰；已在戰鬥或沒有卡什麼都不做。回傳開戰那一份報告 |
| `fightOut(game)` | `scenarios.ts` | 還沒開戰但有卡時先 `engageContact`，再打完、結算（開戰的報告排最前面） |
| `untilIdle(game)` | `scenarios.ts` | 迴圈裡多一步：遭遇卡選開戰（log 記 `contact engage`），其餘照舊 |
| `starCell(game)`（新） | `steps.ts` | 這一段的 ★（`goalAt`）在現在這張圖頁上的格子；階段過了、★ 在別的圖頁是 null |
| `walkThrough(game, to, { mayStay, between })`（新） | `steps.ts` | 在副本地圖上走到一個地方：路上的卡一律選開戰、打完再走（最多八趟）；核心照出發那一刻的守衛位置擋路，巡邏的人走開了就再走一次；同一處被同一個原因擋兩次（鎖著的門）丟錯，訊息和 `walkTo` 一樣；地圖收起來或換了一張就停；打輸停下回傳 `lost` |
| `clearStage(game, { between })`（新） | `steps.ts` | 選好分支之後強攻打到底：入口的卡 → 走到保全崗 → 打倒守衛的段走到 ★（還沒完成、圖頁上還有沒碰上的守衛就去找他打：走到旁邊沒跳卡就 `askGuard`「先動手」，再回 ★）→ 有目標的段走到目標（★；scene 沒寫 at 是第一個 T）、take 拿東西、走到撤離點。打輸回傳 `lost`，不丟錯 |
| `playStage(game, branch)` | `steps.ts` | 選現實面、選分支、`clearStage`；打輸丟錯（和以前一樣） |
| `reachStar(game)` | `steps.ts` | 0ew-2 加的，改成用 `walkThrough(★, { mayStay: true })`（路上又跳卡也會打完再走） |
| `engage(game)` | `steps.ts` | 卡已經在就選開戰；否則走到保全崗、路上的卡選開戰 |

`between` 給呼叫的人在每走一趟、每打完一場之後做自己的事（`formal-full-game` 用它把眼前的事件先走完）；`playStage` 不用。

### 改了的測試（只補流程步驟，斷言的意義不變）

- `tests/long/formal-full-game.test.ts`：`playStageSafe` 原本自己手寫走路（走到守衛旁邊就開戰、打完換段），改成選面、選分支、守備縮減之後交給 `clearStage(g, { between: clearPending })`；打輸照舊記「階段的戰鬥輸了」交給呼叫的人走戰敗。
- `tests/smoke/m6-sites.test.ts`：0ew-2 的本地 `through` 改用 testkit 的 `engageContact`、`fightOut`（行為一樣）。
- `tests/features/M7-engine-I.test.ts` 兩條（0ew-3 造成）：`ext.guards.G1` 改 `ext.guards.main`（鍵改成組名，人數 5 的斷言照舊）；`playScene` 之前用 `map.at` 站到 ★（0ew-3：scene 要先站到 ★；這條測的是 setup 的加總）。
- `tests/studio/IMP-1-cli.test.ts`、`tests/features/M7-tuning-engine-import.test.ts`、`tests/features/M7-skill-mech-a-import.test.ts`：多出的 2 條警告逐字釘住（`SIGHT_WARNINGS_0EW4`），其餘警告仍要是 0。

### 2 條「入口在守衛視線裡」的警告：資料真的有問題（交 0ew-4）

兩條都來自暫定世界 `engine/data/world/maps.json`（`--fill-legacy` 與 IMP-1 的 `@base` 都會帶進來），照 0ew-3 第 7 節的條件（站崗的距離 3、`sees`）逐格看過，都是真的在視線裡，不是條件太寬：

- `map_office_small`（office）：入口 E1「二樓的窗」在 (5,0)，進圖那一格 (5,1) 緊貼 G1「主管室門口」(5,2)，同一直行、中間沒有牆。
- `map_club`（dance）：入口 E4「正門」在 (6,8)，G2 就叫「正門」、站在 (6,7)，正門一進來就是他。

測試先照實際的兩句改期待；0ew-4 改資料（把入口或守衛挪開）之後這兩句會消失，三個測試要改回 0 個警告（常數旁邊有註解）。另外正式包 `packs/base/pack.json` 用 `--mode base` 查有 56 條同類警告（委託自己寫的入口 27 條，例：`fx_lian_c_1a` 第 1、2 段的 E1；地圖 29 條），目前沒有測試鎖它，一併交 0ew-4。

### m6 灰塔的守衛（`src/testkit/m6/world.ts`）不下移

灰塔三層的 G1 貼在走道下面 (1,2)，走道上會跳 near 卡。決定**不動共用的固定檔**：

- 這張圖還有 `M6-fix-views`（在二樓走到任務點）、`M6-people-npcs`、`M7-npc-gaps`（開這張圖放人）在用；改版面（多一列、size 改 [7,5]）會連帶動到它們的座標。
- 「走道旁邊站著守衛、經過會跳卡」本身就是 0ew-2 之後的正常玩法；冒煙 `m6-sites` 用 `through`（選開戰、打完再走）照樣走得完。`tests/features/M6-sites.test.ts` 用的是它自己檔內的圖，0ew-2 在那裡下移一格不受影響。

### 給 0ew-2 的觀察（沒有改 explore）

- 巡邏的守衛擋路：核心照「出發那一刻」守衛的位置擋路（`stepRule`），巡邏的人在路上走開了，玩家還是停在他原本那一格前面、摘要寫「<組名>擋在那裡。」，但人已經不在那裡、也沒有跳卡。正式包 `map_office_floor`（G1 有巡邏路線）實際碰到。testkit 用「沒跳卡就再走一次」繞過；要不要改成每一步照當下的位置判斷，請 0ew-2 或總指揮決定。

### 驗證結果

- 綠：`tests/smoke` 全部與 `tests/probe` 全部（57 檔，572 條，另 1 條是預期失敗）；`0eh`、`0ew-2`、`0ew-3`、`0ff`、`0ft`、`FIX-*`（9 檔）、`M1-explore`、`M1-explore-unit`、`M2-explore`、`M2-commission-*`（5 檔）、`M2/M3-fix-review`、`M2-*.whitebox`、`M3-patrol.whitebox`、`M6-sites`、`M6-sites.whitebox`、`M7-netrun-ext`（兩檔）、`M7-engine-I`、`M7-engine-I-defeat`、三個 import 測試、`tests/shell/0bz`、`tests/whitebox/` 全部，共 80 檔 2061 條。其中 `IMP-1-cli` 的「真正的入口 npm run check-pack」那條在 80 檔一起跑時逾時（60 秒內要啟動兩次 node），單獨跑 42 條全過。
- `npm run -s layers` 綠；`npx tsc --noEmit`：`src` 0 錯，測試檔的錯和 HEAD 一樣（都是別的單的舊錯，`formal-full-game` 的 3 個也是 HEAD 就有）。
- 在 HEAD 就紅的（另開 HEAD 的 worktree 比對過，數值一樣）：
  - `tests/repro/replay.test.ts` 3 份：`m2-commission`（現金 1427，期望 2044）、`m3-dive`（時間 13:06，期望 13:01）、`m3-net-commission`（現金 1514，期望 1669）。HEAD 上數值完全一樣，不是 0ew-2／0ew-3 造成，這張單沒有修。
  - `tests/long/formal-full-game.test.ts` 7 條：七個出身的軟斷點（計程車、地鐵、委託被鎖著的門擋住、BOND、外海平台……）逐條比對，和 HEAD 的標籤、數量完全一樣（7／10／4／7／7／6／7）。委託那一步在 HEAD 就斷（門鎖著、這個階段沒有開這一面、正在戰鬥），改完之後斷在同樣的地方。
