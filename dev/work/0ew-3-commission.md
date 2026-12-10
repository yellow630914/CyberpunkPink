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

## 三、不變式（待編號）

- (待編號) 委託地圖上的每一個入口，進圖那一格不在任何守衛的視線裡（生成的委託，能挑的時候）。
- (待編號) 每一段都有 ★（`goal.at`），而且從那一段選得到的每一個入口都走得到（鎖著的門算走得到）。
- (待編號) 目標是動手檢定的最後一段，不放主遭遇。
- (待編號) 一件委託接案之後只有一個名字：委託台、委託頁、副本抬頭、日誌、結算讀到的都一樣。

## 四、完成時回報

改了哪些檔、測試結果（含改掉的舊測試與原因）、`commissionView` 新欄位的實際形狀（給 0ew-5、0ew-6 綁定）、`alert_start` 拆不開的地方怎麼處理、和規格對不上而先定的（標暫定）。
