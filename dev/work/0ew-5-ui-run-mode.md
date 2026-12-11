# 0ew-5：委託副本大修・畫面（一）——引擎綁定、切頁、主畫面的副本模式（抬頭、地圖圖層、狀態列、這裡）

- 上層：0ew（設計稿 `dev/work/0ew-commission-overhaul.md` 第一、二節、7.2 節）
- 交給：cpp-ui
- 目標：現實面的副本在主畫面玩：進副本就換成副本模式（抬頭、委託地圖與它的圖層、狀態列、副本的「這裡」，中欄日誌不變），戰鬥、內海、輿論打完都回主畫面；畫面要的引擎資料全部在 `ui/src/stores/engine.ts` 綁好（包含 0ew-6、0ew-7 要用的）。
- 依賴：0ew-2、0ew-3 已提交；**0eh 已提交**（0eh 改過 `RunTab.vue`、`engine.ts`）。**`ui/src/stores/engine.ts` 同一時間只能一張單在改**：開工前問總指揮有沒有別的單在改它。
- 規格出處（只讀這幾節）：
  - [UI](../../docs/art/UI.md) 3.1 節（「副本模式」那一條）、3.4 節（「副本模式的手機版」）、7.4 節的導言、7.4.1、7.4.2、7.4.5、7.4.7 節
  - [SITES](../../docs/world/SITES.md) 12.5 節（畫面上每一個東西的規則；只讀，不在畫面算）
  - [COMBAT_SYSTEM](../../docs/systems/COMBAT_SYSTEM.md) 第 10 節（打完回到開戰之前那一頁）
- 可以改的路徑：
  - `ui/src/stores/engine.ts`（**這張是 0ew 系列唯一改它的單**）
  - `ui/src/App.vue`、`ui/src/screens/MainScreen.vue`
  - `ui/src/components/GridMap.vue`
  - `ui/src/components/commission/RunHeader.vue`、`RunStatusBar.vue`、`RunHere.vue`（新）
  - `ui/src/components/commission/StageDialog.vue`、`ContactCard.vue`、`AlertBreakdown.vue`（新；**這張只做能用的最小版**，完整版面是 0ew-6）
  - `ui/src/lib/`：`commissionView.ts`、`netrunView.ts`（`leaveTo`）、`opinionView.ts`（`returnTo`）、`keys.ts`（空白鍵「等一格」）、新的 lib 檔（副本模式的判斷與圖層的整理）
  - `ui/tests/`：把 `ui/tests/pending/0ew-5-run-mode.test.ts` 搬到對應的位置；你新寫的測試
- 可以用的介面（最少的欄位以 dev/adr/0111 第五節為準；0ew-2、0ew-3 交回後照它們回報的實際欄位補這一節）：
  - explore（`@engine/src/features/explore`）：`guardView(k, state)`、`doorView(k, state, at)`、`contactView(k, state)`（純讀）；`contactAct(k, state, choice)`、`askGuard(k, state, post)`、`waitTurn(k, state)`（回 `ReportDraft`，照 `commitDrafts` 提交）；現有的 `unlock`、`unlockBlock`、`cameras`、`loopCamera`、`masterOf`、`exploreFeature.useHere`
  - commission（`@engine/src/features/commission`）：`commissionView` 的新欄位 `place?`、`brief`、`goal.at`、`goal.text`、`alert.parts`（`{ start, stage }`）、`preview`（`{ map, sheet, entries, guards, goal } | null`）、`cover`；`goalAt(k, state, run)`
  - 走路：`game.gridMove()` 回傳的 `blocked?: { at, reason }`（停在擋路的門前；報告照舊提交、日誌已經寫原因）；`GridBlocked` 的原因句（第一步就走不了）
  - 這張要定的名字（待過測試 `ui/tests/pending/0ew-5-run-mode.test.ts` 照這些驗；dev/adr/0111 第九節）：`ui/src/lib/runMode.ts` 的 `inRunMode(view)`、`routeOnRunStart(prevId, nextId, path)`、`routeOnRunEnd(prevId, nextId, lastAction, settledJob)`；store 的 `commission.guards`、`door`、`contact`、`contactAct`、`askGuard`、`wait`、`goal`、`alertParts`、`preview`
  - store 現有的寫法：`commitDrafts`、`ask`、`game.blockOf`（照 `engine.ts` 第 2300 行附近 `commission` 那一組）
- 不可以做的事：
  - 不在畫面算規則：成功率、視線格子、巡邏的下一步、★ 的位置、能不能按的原因，一律讀引擎。
  - 不改引擎（`engine/**`）。
  - 不動委託頁（`CommissionScreen.vue`、`ScoutTab`、`CallTab`、`TakePanel`、`RunTab.vue`）：那是 0ew-6。
  - 不動 `SubnetScreen.vue`、`OpinionScreen.vue`：那是 0ew-7。
  - 不 commit、不 stash。

## 一、要做的事

### 1. 引擎綁定（`ui/src/stores/engine.ts`）

在 `commission` 那一組（`checkBlock` 附近）加，寫法照現有的（讀的包 `ask`、做的包 `commitDrafts`、讀之前 `void state.value`）：

| 名字 | 包什麼 | 給誰 |
|---|---|---|
| `guards()` | explore 的 `guardView` | 地圖圖層、這裡的守衛卡、狀態列的守衛數 |
| `door(at)` | explore 的 `doorView` | 這裡的門那一塊 |
| `contact()` | explore 的 `contactView` | 遭遇卡 |
| `contactAct(choice)` | explore 的 `contactAct`（提交） | 遭遇卡的按鈕 |
| `askGuard(member)` | explore 的 `askGuard`（提交） | 點守衛那一格 |
| `wait()` | explore 的 `waitTurn`（提交） | 狀態列的「等一格」、空白鍵 |
| `goal()` | `commissionView().goal`（含 `at`、`text`） | ★、狀態列 |
| `alertParts()` | `commissionView().alert.parts` | 警戒明細（0ew-6 的 `AlertBreakdown`） |
| `preview()` | `commissionView().preview` | 階段對話框的地圖預覽（0ew-6） |

- 走路（現有的移動）：`gridWalk` 有 `blocked` 時，報告照舊提交；畫面不另外跳錯誤（日誌那一則已經寫了原因）。丟 `GridBlocked` 時照舊顯示原因（現在的提示）。
- 0ew-6、0ew-7 不改 `engine.ts`：它們要的綁定都在這裡做完。0ew-7 讀日誌用主畫面現在用的同一份（`g.log`），不需要新綁定；不夠的話在回報裡寫，總指揮另排。

### 2. 切頁（`App.vue`、lib）

- 新的 lib 函式 `lib/runMode.ts` 的 `inRunMode(view)`：有副本、`step` 不是 `done`，而且是選面或選路（`face`、`branch`，不管選了哪一面：階段對話框在主畫面跳），或在玩（`play`）而這一段選的是現實面（`faces[].chosen`）時是 true。換頁的判斷也放在這個檔：`routeOnRunStart`、`routeOnRunEnd`（下面兩條；`App.vue` 的 `watch` 只呼叫它們）。
- 委託從「沒有」變成「有」（`commissionView()?.id` 從 null 變成有值，例如召集頁按「出發」）而且人在 `/commission`：換到 `/`。任務線開出來的委託本來就在 `/`，不用換。
- 戰鬥：現在的 `watch` 送 `/combat` 時帶 `from: route.fullPath`，主畫面開戰就是 `/`，打完回 `/`（確認戰鬥頁回去讀的是 `from`；`RunTab.vue` 帶的 `from: '/commission'` 之後拿掉，那是 0ew-6）。
- `netrunView.leaveTo('face.net')` 改成 `'/'`；`netBattleLeaveTo`（內海戰鬥打完、行程沒了時去哪）最後一行原本「副本還在或手上有委託回 `/commission`」改成回 `/`（副本還在時就是副本模式）。改了期待的測試（`ui/tests/net/` 裡的）一起改，回報列出來。
- `opinionView.returnTo(from, inCommission)`：在副本裡回 `/`（不再回 `/commission`）。`OpinionScreen.vue` 第 189 行「回到哪裡」的字跟著變成「主畫面」——那一行在 0ew-7 的檔裡，這張只改 lib，字由 lib 決定的話一起對。
- 委託結束時（`commissionView()?.id` 從有值變成 null）：最新一份委託的報告是做完（`commission.finish`）或失敗（`commission.failed`）就換到 `/commission?tab=settle`（中間人的委託另帶 `settled=<job id>`，照 `CommissionScreen.vue` 現在 `settledId` 的讀法）；撤退留在主畫面（換回街區）。結算分頁由 0ew-6 做；這張先送過去。
- `MainScreen.vue` 第 377、437 行點了會去 `/commission` 的按鈕：副本進行中改成留在主畫面（打開抬頭的階段軌），沒有副本時照舊。

### 3. 主畫面的副本模式（`MainScreen.vue`）

照家園模式（`homeOn`、`HomeMapPane`、`HomeSidePane`）的做法，`inRunMode` 時換：

- 狀態列下面多一條 `RunHeader`。
- 左欄地圖區：委託地圖（`GridMap` 加下面第 5 節的圖層）＋地圖下面的 `RunStatusBar`；小隊照舊。
- 右欄：`RunHere` 取代城裡的「這裡」（附近的人、地點、任務、出口、進行中收起來）。
- 中欄不變（工具列、日誌、自由行動；白名單照引擎）。
- 有待選的遭遇卡（`contact()` 不是 null）：蓋一張 `ContactCard`（地圖暫停是引擎做的，畫面只顯示）。
- 階段開頭（`step` 是選面、輔助、選路那幾步）：蓋一張 `StageDialog`。
- 手機（UI 3.4、7.4.7 節）：分頁照現在的四個（地圖、紀錄、這裡、工具）；**地圖**分頁是委託地圖加狀態列，下面固定一條最新的日誌；**這裡**是 `RunHere`；進副本時自動切到「地圖」；抬頭縮成三行。

### 4. 三個新元件

| 元件 | 內容（UI 7.4.2 節的表） |
|---|---|
| `RunHeader.vue` | 第一行：委託名（`commissionView().name`，只有一個）、地點（`place`）、等級、類型、主面、附帶條件、縮小的階段軌（現有的 `StageTrack`）、第幾段。第二行：警戒條（刻度 60、100）與數字（點了展開 `AlertBreakdown`）、追蹤度、拿到的連動小標、開播、喘口氣、撤退（按鈕的原因讀引擎） |
| `RunStatusBar.vue` | 目標（`goal.text`；點了讓地圖上的 ★ 閃一下）、走法（`cover`：「強攻：被看到就開打」「潛行：被看到只加警戒」「交涉：他們當你是收帳的」）、守衛還剩幾個、光線、帶著的東西；「等一格」按鈕（空白鍵，`lib/keys.ts` 在主畫面副本模式時把空白鍵給它） |
| `RunHere.vue` | 腳下這一格能做的事（★ 上那一顆寫「★ <目標>」，和格子本身的「拿取」分開）；身邊鎖著的門（`door(at)` 的每一種開法、成功率、會加的警戒、不能用的原因）；這一區與前面那一區的監視器（迴圈）；看得到的守衛卡（名字、每個人站崗或巡邏、接下來往哪走、有沒有看到你、打倒了沒；「先動手」按鈕叫 `askGuard`）；拿到的連動；小隊；輔助面的人。現在 `RunTab.vue` 裡「身邊上鎖的門」「監視器」「這一格」「連動」「小隊」「輔助」那幾塊的寫法搬過來（`RunTab.vue` 本身由 0ew-6 拿掉） |

### 5. 地圖的圖層（`GridMap.vue`）

- 守衛（站崗、巡邏；同一格好幾個人寫「×2」；打倒的不畫；沒放人的 `G` 不畫）——讀 `guards()`。
- 每個守衛看得到的格子（淡紅；強攻時深一點、潛行與交涉過了淡一點）——讀 `guards()` 的 `sightCells`，畫面不算。
- 巡邏路線（虛線）與下一步的箭頭。
- ★（`goal().at`）。
- 鎖著的門畫鎖頭；被連動打開的門畫成開的（薄荷色），滑過寫是哪個連動（讀 `door(at)`）。
- 監視器拍得到的區塊（黃色斜紋；迴圈或接管了的拿掉、圖示變灰）——讀現有的 `cameras()`。
- 點守衛那一格：`askGuard`；點鎖著的門或門後面：照一般的點格子走（引擎會停在門邊）。
- 圖層只在委託地圖上畫；街區、家園、子網的 `GridMap` 行為不變。

### 6. 最小版的對話框（0ew-6 會換成完整版）

- `StageDialog.vue`：照 `commissionView()` 列出這一步能做的事（選面、輔助結算的結果、選路與「出發」），按鈕叫現有的 `chooseFace`、`chooseBranch`、`breathe`；原因讀引擎。只要流程走得通。
- `ContactCard.vue`：標題、是誰、為什麼、怎麼發現的、誰先手、增援，與 `contact().choices` 的按鈕（叫 `contactAct`）。
- `AlertBreakdown.vue`：把 `alertParts()` 的兩段（起始、這一段）各列成一行一筆。

## 二、驗收條件

- `ui/tests/pending/0ew-5-run-mode.test.ts` 全過，搬到 `ui/tests/` 對應的資料夾（或改成 `*.test.ts` 跟著 lib 檔）。
- 現有的 ui 測試照舊過；`RunTab` 相關的測試不在這張改（0ew-6 拿掉 `RunTab.vue` 時一起改）。
- `npx vue-tsc --noEmit`（在 `ui/`）0 個錯。
- 自己用開發伺服器走一遍押金第 1 段（AI 關）：出發 → 主畫面副本模式 → 對話框 → 走 → 遭遇卡 → 戰鬥 → 回主畫面 → 走到 ★ → 第 2 段的對話框。截圖放 scratchpad，不進 repo。

## 三、不變式

- 不變式 3065 進行中的活動是委託而且這一段在現實面時，畫面在主畫面的副本模式；戰鬥、內海、輿論打完都回主畫面，不回委託頁。

## 四、完成時回報

改了哪些檔、`engine.ts` 加了哪些綁定（名字與型別，給 0ew-6、0ew-7）、測試與 vue-tsc 結果、瀏覽器走一遍看到的問題、和 UI 7.4 節對不上而先定的（標暫定）。

## 五、工作紀錄（cpp-ui，2026-12-11；同一張單做了 0go-3）

### 改了哪些檔

- `ui/src/stores/engine.ts`（這張是唯一改它的單）：
  - `commission` 那一組新增 9 個綁定（給 0ew-6、0ew-7，之後不必再改 engine.ts）：
    | 名字 | 型別 | 說明 |
    |---|---|---|
    | `guards()` | `GroupView[]` | explore 的 `guardView`；不在地圖上是 `[]` |
    | `door(at)` | `DoorView \| null` | explore 的 `doorView`；不是上鎖的門是 null |
    | `contact()` | `ContactView \| null` | 待選的遭遇卡 |
    | `contactAct(choice)` | `Promise<ActOutcome>` | 提交；被擋回 `refused` 與引擎的原因 |
    | `askGuard(member)` | `Promise<ActOutcome>` | 提交；member 是守衛 G 的 id（`GroupView.members[].post`） |
    | `wait()` | `Promise<ActOutcome>` | 提交；不在副本被擋（refused） |
    | `goal()` | `GoalView \| null` | `commissionView().goal`（`kind/text/done/at`） |
    | `alertParts()` | `AlertPartsView \| null` | `{ start, stage }` |
    | `preview()` | `PreviewView \| null` | 選路預覽 |
  - `commission.cameras()` 的每一列多了 `at: [x, y]`（監視器的位置；原本沒給，圖層要用）。
  - `world.blockPlaces(blockId)`（0go-3）：`Array<{ marker, name, type, typeName, hours, open }>`；只讀引擎的 `facilityHours`／`facilityOpen`／`hoursText`（world 的 index 本來就匯出），沒改 engine/。
  - 走路：`game.gridMove()` 的 `blocked` 本來就是 `status: 'applied'`（報告已提交、日誌已寫原因），`world.walk` 回 `ok: true`，畫面不跳錯誤；`GridBlocked`（第一步就走不了）是 `refused`，照舊 toast 原因。這一條不必改程式。
- 新檔：`ui/src/lib/runMode.ts`（`inRunMode`、`routeOnRunStart`、`routeOnRunEnd`、`settleRoute`、`lastCommissionAction`、`COVER_TEXT`）、`ui/src/lib/runLayers.ts`（圖層整理與 `guardPostAt`）、`ui/src/components/commission/{RunHeader,RunStatusBar,RunHere,StageDialog,ContactCard,AlertBreakdown}.vue`。
- 改：`App.vue`（監看委託 id：出發換 `/`、結束換結算頁；空白鍵「等一格」）、`screens/MainScreen.vue`（副本模式：抬頭、左欄委託地圖與狀態列、右欄 `RunHere`、階段對話框、遭遇卡；「委託」那兩處按鈕在副本模式改成打開抬頭的階段軌）、`components/GridMap.vue`（新的選用 prop `layer`；沒給就沒有任何圖層，街區、家園、子網不變）、`lib/keys.ts`（`runMode` 與 `{type:'wait'}`）、`lib/netrunView.ts`（`leaveTo` 一律 `/`、`netBattleLeaveTo` 回 `/`）、`lib/opinionView.ts`（`returnTo` 沒有 from 回 `/`）、`dialogs/CityDialog.vue`（0go-3：右欄「店與設施」）。
- 測試：`ui/tests/pending/0ew-5-run-mode.test.ts` 搬到 `ui/tests/commission/0ew-5-run-mode.test.ts`；新寫 `ui/tests/commission/0ew-5-run-screen.test.ts`（圖層、空白鍵、副本模式的畫面、階段對話框、`blockPlaces`）。
- 改了期待的既有測試（只因換頁目的地從 `/commission` 變 `/`）：`tests/net/M3-ui-subnet.test.ts`（`leaveTo('face.net')`、`watchRunEnd` 兩處）、`tests/net/M3-ui-dive.test.ts`（`netBattleLeaveTo` 副本還在）、`tests/opinion/M5-ui-opinion.test.ts`（`returnTo('', true)`）。

### 暫定／和 UI 7.4 節對不上的地方

1. 選面與選路時（`step` 是 `face`、`branch`）副本地圖還沒開、人還在街上：左欄的地圖區只寫一句提示，地圖等「玩」才畫；選路預覽的地圖是 0ew-6。
2. 「監視器拍得到的區塊（黃色斜紋）」**沒畫區塊**：引擎沒有「每一格屬於哪一區」的純讀（`gridView` 只給 `here.zone`；`cameras()` 只給 `zone` 字元，沒有那一區的格子）。目前只在監視器那一格畫「監」小標（拿掉斜紋、灰掉照迴圈／接管）。**要請 cpp-architect／cpp-feature 在 `cameras` 或 `guardView` 旁補「這一區的格子」**，補了畫面再加斜紋。
3. 狀態列的「帶著的東西（憑證、文件、人質）」**沒做**：引擎沒有純讀（憑證在 `ext.keys`、人質在 `ext.carry`，沒有視圖）。「光線」暫時寫「光線：看 N 格」（`gridView.sight`）。
4. 「巡邏減半」的虛線只剩一半：引擎的 `route` 本來就照減半算，畫面照畫，沒另外處理。
5. 空白鍵「等一格」在 `lib/keys.ts` 只在主畫面副本模式給；戰鬥畫面的空白鍵（結束回合）不變。
6. `RunHere` 與左欄都有「小隊」（工單兩邊都寫了），桌機會重複一次；要不要拿掉其中一個請總指揮決定。
7. 門的圖層：對每個看過的 `door`／`door_locked` 格子問一次 `door(at)`（引擎只有這個查法，開過的鎖門格子也要靠它認出來）；每次狀態變動重算一次。地圖很大、門很多時可能要換成引擎給一次整張。
8. `RunTab.vue`、`CommissionScreen.vue` 沒動（0ew-6）。`RunTab` 裡「打完回 `/commission`」的 `from` 還在，委託頁上開戰仍回委託頁。

### 引擎不變式要請 cpp-architect 看的

- 沒有新的規則進畫面。圖層的視線格子、路線、下一步、門鎖、成功率、原因句一律逐字讀 `guardView`／`doorView`／`cameras`／`goal`。

### 驗證

- `npx vue-tsc --noEmit`（ui）：0 個錯。
- `python3 tools/docs/check.py`：見交回報告。
- vitest（只跑相關範圍）：見交回報告。
- 瀏覽器走一遍押金第 1 段：見交回報告（若沒做會寫原因）。

### 給測試 session 的確切重驗步驟

前提：AI 關閉、固定種子、用正式包（開新局選「基本世界（正式）」）；押金任務線第 1 段（`fx_lian_c_1a`）。

1. 到中間人那裡接「押金」，到召集頁按「出發」：**畫面要換到主畫面**（網址 `#/`），上面多一條副本抬頭（委託名只有一個、地點、等級、類型、主面「現實」、階段軌、第 1／3 段），中欄日誌不變，右欄是「腳下／守衛／拿到的連動／小隊／輔助面的人」，不是「附近的人／地點／出口」。
2. 階段對話框蓋在上面：先選面（現實／內海／輿論；選不了的面寫引擎的原因），選現實後列出分支；選「強攻」按「出發」。對話框關掉，地圖打開：有入口（E）、★、守衛（紅色「守」；同一格好幾人寫 ×N）、淡紅的視線（強攻比較深）、巡邏的守衛有虛線與箭頭。
3. 狀態列（地圖下面）：目標一句、「強攻：被看到就開打」、守衛 N、光線；點目標，★ 閃一下；按「等一格」或空白鍵：巡邏的守衛走一格、警戒不加。
4. 走到被看到或守衛旁邊：跳「遭遇卡」（標題、是誰、為什麼、怎麼發現的、誰先手），選「開戰」：換到戰鬥頁；**打完回主畫面**（不是委託頁）。
5. 走到 ★（點格子一格一格走）：第 1 段做完，彈出第 2 段的階段對話框。
6. 抬頭：點警戒條展開「警戒明細」（起始的來源、這一段的每一筆）；撤退會問一次確認；喘口氣只有階段之間亮。
7. 點守衛那一格：「要先動手嗎」卡；點上鎖的門：走到門邊停下，右欄「身邊上鎖的門」列撬鎖／破門／駭開與成功率。
8. 選內海面的階段：出發後換到子網頁；登出或打完回主畫面（不是委託頁）。輿論面同理。
9. 做完全部三段：換到 `#/commission?tab=settle`（結算分頁由 0ew-6 做，這張只送過去）；撤退：留在主畫面。
10. 手機寬度（<= 720px）：進副本自動切「地圖」分頁，地圖加狀態列，下面一條最新日誌；「這裡」分頁是 `RunHere`；抬頭縮成三行（名字與段數、警戒與按鈕）。
11. 0go-3：開城市地圖（M），點一個有店的街區：右欄「店與設施」每一列寫名字（種類）與營業時間（帶鐘點，例「黃金時段～深夜（19:00～03:00）」），休息中的標「現在休息」。
