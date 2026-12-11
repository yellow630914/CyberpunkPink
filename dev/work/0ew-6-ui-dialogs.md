# 0ew-6：委託副本大修・畫面（二）——階段對話框、遭遇卡、警戒明細的完整版，委託頁改成接案、踩點、召集、結算，拿掉 RunTab

- 上層：0ew（設計稿 `dev/work/0ew-commission-overhaul.md` 2.2、2.3、2.5、2.6 節、7.2 節）
- 交給：cpp-ui
- 目標：每個階段開頭的三步、開戰前的遭遇卡、警戒的明細照 UI 7.4 節做成完整的畫面（桌面與手機）；委託頁只管接案、踩點、召集與結算，副本進行中頂端一條「回到副本」；舊的副本分頁 `RunTab.vue` 拿掉。
- 依賴：0ew-5 已提交（綁定、副本模式、三個元件的最小版都在那裡）。
- 規格出處（只讀這幾節）：
  - [UI](../../docs/art/UI.md) 第 7 節導言、7.2 節最後一條、7.3 節「出發」、7.4.1、7.4.3、7.4.4、7.4.6、7.4.7 節；6.1 節「開戰前的準備」那一列（準備頁整頁搬進對話框）
  - [COMMISSIONS](../../docs/systems/COMMISSIONS.md) 2.3 節（①～⑤ 在哪個畫面）、6.2 節（喘口氣）、第 8 節（評價的加減）
  - [SITES](../../docs/world/SITES.md) 12.5 節「什麼時候開戰」「警戒從哪來」（卡片與明細寫什麼）
- 可以改的路徑：
  - `ui/src/components/commission/StageDialog.vue`、`ContactCard.vue`、`AlertBreakdown.vue`（把 0ew-5 的最小版換成完整版）
  - `ui/src/screens/CommissionScreen.vue`、`ui/src/components/commission/ScoutTab.vue`、`CallTab.vue`、`TakePanel.vue`
  - `ui/src/components/commission/RunTab.vue`（刪掉）
  - `ui/src/lib/commissionView.ts` 與新的 lib 檔（對話框的步驟、結算的整理）
  - `ui/src/lib/fullPages.ts`（如果「委託」的說明要改）
  - `ui/tests/`：把 `ui/tests/pending/0ew-6-flow.test.ts` 搬過來；引用 `RunTab` 的測試（`ui/tests/commission/M2-ui-commission.test.ts`、`M3-ui-commission-net.test.ts`、`0eh-check-reason.test.ts`、`ui/tests/net/M7-ui-net.test.ts`、`ui/tests/followups/M7-engine-followups-ui.test.ts`、`ui/tests/engineI/UI-ENGINE-I-1.test.ts`、`ui/tests/opinion/M5-ui-opinion.test.ts`、`ui/tests/fixui/M2-fix-ui.test.ts`、`M2-fix-ui-b.test.ts`）改成測新的元件或 lib，原本驗的東西不能少驗
- 可以用的介面：0ew-5 在 `ui/src/stores/engine.ts` 加的綁定（`guards`、`door`、`contact`、`contactAct`、`askGuard`、`wait`、`goal`、`alertParts`、`preview`；看 0ew-5 的回報）與現有的 `commission` 那一組（`chooseFace`、`chooseBranch`、`breathe`、`retreat`、`replay`、`checkBlock`）；`fixer` 那一組（`job`、`settledJob`、`pitch`、`drop`）。
- 這張要定的名字（待過測試 `ui/tests/pending/0ew-6-flow.test.ts` 照這些驗；dev/adr/0111 第九節）：新的 lib 檔 `ui/src/lib/commissionFlow.ts` 的 `COMMISSION_TABS`、`tabRedirect(tab)`、`stageSteps(view)`、`prevStage(view)`、`latestSettle(reports)`。
- 不可以做的事：
  - **不改 `ui/src/stores/engine.ts`**。少了綁定就停下回報，不要自己加。
  - 不改 `MainScreen.vue`、`App.vue`、`GridMap.vue`、`RunHeader`、`RunStatusBar`、`RunHere`（0ew-5 的）；`SubnetScreen.vue`、`OpinionScreen.vue`（0ew-7 的）。
  - 不在畫面算規則（成功率、原因、能不能按一律讀引擎）。
  - 不改引擎。不 commit、不 stash。

## 一、要做的事

### 1. 階段對話框（`StageDialog.vue`；UI 7.4.3 節）

- 步驟條：「上一段做完了」（第 2 段起）→ ① 選面 → ② 輔助結算 → ③ 選路（輿論是 ③ 準備）。做完的打勾。
- **上一段做完了**：上一段在哪一面、走哪條路、做到什麼、城裡過了多久、警戒與追蹤度的變化、拿到的連動；「喘口氣」（和抬頭同一件事）、「開始這一段」。
- **① 選面**：這一段的介紹（`commissionView().brief`）；每一面一張面卡（`RunTab.vue` 現在的面卡搬過來）；沒開的面斜紋、變淡、寫「這一段沒有開這一面」；選不了的寫引擎的原因。
- **② 輔助結算**：每個輔助面一行（誰、骰值、算式、對多少、拿到什麼連動、對哪一段有用）；沒有輔助面時整步跳過。
- **③ 選路**：每一條路一列（圖示字、名字、入口、要擲什麼與成功率、在地圖上的效果、壓力的變化；連動薄荷、踩點金色的小標；條件不夠的變淡寫原因；沒揭開的寫「不存在」）；下面一行寫這一段的守衛（踩點看過的寫位置）。滑過一條路，後面的地圖預覽亮出那個入口。代勞的連動多一條「代勞：直接到守衛那裡」。
- **③ 準備**（輿論）：6.1 節的 `PrepPanel` 原封不動放進來。
- 對話框後面是這一段的地圖預覽（`preview()`：版面、每條路的入口、踩點看過的守衛、★）；預覽用 `GridMap`，給 `:pad="false"`、`:keys="false"`、不接點格子的事件（不改 `GridMap`；0ew-5 加的圖層照樣能用就用）。
- **縮小**：縮成畫面底下一條（「第 N 階段：選路 ▸ 點開繼續」），可以看日誌與地圖，還不能走（走路由引擎擋）。
- 出發的那一下才擲潛行或交涉（引擎做）；結果寫在日誌。

### 2. 遭遇卡（`ContactCard.vue`；UI 7.4.4 節）

- 照 `contact()` 寫：標題、是誰（名字、勢力、兵種與等級、幾個人）、為什麼在這裡、怎麼發現的、誰先手、增援。
- 按鈕照 `contact().choices`（開戰／潛行繞過／退開，或先動手／繞過去／算了），每一顆的原因讀引擎；按了叫 `contactAct`。
- 卡片蓋在地圖上，地圖暫停（引擎擋走路；畫面不另外鎖）。

### 3. 警戒明細（`AlertBreakdown.vue`；SITES 12.5 節「警戒從哪來」）

- 兩段：**進來的時候**（`alertParts().start`，每一筆一行：來源、多少）、**這一段**（`alertParts().stage`，每一筆一行：日誌那一句、多少）。最下面一行合計，和抬頭的數字對得起來。
- 從抬頭的警戒條點開（0ew-5 已經接好開關）。

### 4. 委託頁（`CommissionScreen.vue`；UI 第 7 節導言、7.4.6 節）

- 分頁改成：接案 → 踩點 → 召集 → **結算**（頂端一排箭頭形的分頁）。拿掉「4 副本」。
- 副本進行中：頂端一條「回到副本」（按了回 `/`；寫委託名與第幾段）。這時接案、踩點、召集照引擎的白名單（按鈕的原因讀引擎）。
- 網址 `/commission?tab=run`（舊存檔、舊連結）：導回 `/`。
- **結算**分頁：
  - 中間人的委託：現在畫面上方的結算框（`settledId`、`settledPay`、`settledParts`）搬進這一頁：評價與每一項加減、報酬、街頭信譽、輿論面收穫（`opinion_reward`，沒有輿論面不顯示）、歷練點、路線留下的後果、拿到的東西。
  - 任務線的委託（沒有中間人的入帳）：讀日誌裡這件委託最新一份 `commission.finish`（或 `commission.failed`）報告的摘要與結果行（lib 函式從日誌找；不改 `engine.ts`）。
  - 「回到街上」：回 `/`。
- `CallTab.vue` 的「出發」：照舊叫引擎；換頁由 0ew-5 的 `App.vue` 做（委託開始時從 `/commission` 換到 `/`），這裡不要另外 push。
- 踩點揭開的路與看到的守衛：踩點頁加一句「之後會畫在階段對話框的地圖預覽上」（UI 7.2 節最後一條）。

### 5. 拿掉 `RunTab.vue`

- 面卡、輔助結算、分支 → `StageDialog`；這一格、門、監視器、連動、小隊、輔助面的人 → `RunHere`（0ew-5 已經搬）；警戒條、喘口氣、撤退 → `RunHeader`（0ew-5）。對照一遍 `RunTab.vue`，確定每一塊都有新的家，回報列出對照。
- 刪檔，`CommissionScreen.vue` 不再 import。引用它的測試照上面「可以改的路徑」改。

### 6. 手機（UI 7.4.7 節）

- 階段對話框與遭遇卡是整頁的面板，從底下拉上來；按鈕放大；面卡直向排，沒開的面不顯示。
- 委託頁的四個分頁在頂端橫向捲動。

## 二、驗收條件

- `ui/tests/pending/0ew-6-flow.test.ts` 全過並搬走。
- 改過的舊測試照舊驗到原本驗的東西（回報列出每一條改成測什麼）。
- `npx vue-tsc --noEmit`（在 `ui/`）0 個錯。
- 自己用開發伺服器（AI 關）把押金三段走完：每段的對話框三步、遭遇卡的每一種按鈕至少按過一次、警戒明細打開對得起來、最後切到結算分頁、「回到街上」。另外走一件只有一個面的委託。截圖放 scratchpad，不進 repo。

## 三、不變式（3077、3078）

- 3077 委託頁沒有副本分頁；`/commission?tab=run` 導回主畫面。

## 四、完成時回報

改了哪些檔、`RunTab.vue` 每一塊搬到哪裡、改過的舊測試與原因、vue-tsc 與測試結果、瀏覽器走一遍看到的問題、少了哪些綁定（若有）、和 UI 7.4 節對不上而先定的（標暫定）。

## 五、工作紀錄（cpp-ui，2026-12-11；併做 0h8 與測試 session 重驗的畫面問題）

### 改了哪些檔

- 引擎（0h8，只加純讀，不改規則）：`engine/src/features/explore/uses.ts`（`CameraView.cells`：監視器拍得到的每一格、`zoneCells`）、`views.ts`（`doorsView` 整張圖頁每一扇門、`carryView` 帶著的憑證與人）、`index.ts`（匯出）；測試 `engine/tests/features/0h8-explore-views.test.ts`。
- `ui/src/stores/engine.ts`（獨佔）：`commission.doors()`、`commission.carry()`、`commission.cameras()` 每列多 `cells`、`commission.previewSheet()`（選路預覽那張圖頁的版面；只讀內容的地圖定義）。
- 新：`ui/src/lib/commissionFlow.ts`（`COMMISSION_TABS`、`tabRedirect`、`stageSteps`、`prevStage`、`latestSettle`、`previewLayers`、`prevRouteText`）。
- 換完整版：`StageDialog.vue`（步驟條、上一段做完了、①②③、地圖預覽、縮小成底下一條、手機底部面板）、`ContactCard.vue`（手機底部面板、區塊名）、`AlertBreakdown.vue`（合計一行）。
- `CommissionScreen.vue`（四個分頁、「回到副本」、結算分頁、`?tab=run` 導回 `/`）、`ScoutTab.vue`（預覽說明一句）。
- 拿掉 `RunTab.vue`。對照：面卡、輔助結算、分支、輿論準備 → `StageDialog`；這一格、門、監視器、連動、輔助面的人、小隊 → `RunHere`；「現在做完的話」（預估評價、歷練點、每一項加減、路線後果、信譽預告）與輿論戰結果行 → `RunHere` 新增兩塊；警戒條、追蹤度、喘口氣、撤退、開播 → `RunHeader`；目標 → `RunStatusBar`；上一段內海的離開帳（`data-net-last`）→ `StageDialog` 的「上一段做完了」；舊的「回到子網」「回到輿論戰」鈕不再有（內海與輿論面不在副本模式裡玩；入口是工具列的「回到子網」與「輿論」鈕）。
- 0h8 畫面：`GridMap.vue`（圖層 `zone` 黃色斜紋、`entry` 預覽入口；有鎖頭的格子不再畫格子自己的字）、`runLayers.ts`（斜紋）、`RunStatusBar.vue`（帶著的東西；光線仍寫「看 N 格」）、`MainScreen.vue`（門圖層改 `doors()` 一次給；副本模式左欄不放小隊——小隊只放 `RunHere` 一處）。
- 重驗問題：①戰後回主畫面（`lib/battleReturn.ts`：委託的戰鬥也回 `/`）、②結算分頁（任務線的委託讀日誌最新一份 finish／failed）、③階段對話框遮罩不擋頂列（`pointer-events`）、⑤階段軌不再被切、⑥門格只剩一個「鎖」、⑦右欄按鈕換行、⑨小隊只一處。
- 測試：`ui/tests/commission/0ew-6-flow.test.ts`（搬自 pending）、`0ew-6-dialogs.test.ts`（新）、`runPage.ts`（舊測試用的合成頁）；改過的舊測試：`0ew-5-run-screen`（小隊）、`M2-ui-commission`（`data-goal`→`data-run-goal`、整頁、檔案數 13→12）、`M3-ui-commission-net`（追蹤度刻度改驗條上的 left%、「回到子網」改驗不進副本模式、`data-net-last` 在對話框）、`M7-ui-net`／`M7-engine-followups-ui`（原始碼檢查改到 RunHere 的 `w.block`）、`M5-ui-opinion`（回到輿論戰改驗不進副本模式與工具列入口）、`0fv-battle-return`（委託戰鬥回 `/`）、其餘 `RunTab` 引用改 import `runPage`。

### 不變式（3077、3078）

- 3077 委託頁沒有副本分頁；`/commission?tab=run` 導回主畫面。
- 3078 監視器拍得到的格子、整張圖頁的門、帶著的東西是引擎的純讀（`cameras().cells`、`doorsView`、`carryView`），畫面不逐格去問、不判斷哪一格屬於哪一區。

### 沒做完的與原因（要總指揮決定）

1. 選路列的「成功率」「壓力的變化」：`BranchView` 沒有這兩個欄位（引擎只給條件與原因），畫面不算，所以只寫條件、「出發時擲潛行／交涉」、在地圖上的效果。要補需要 cpp-feature 在 `branchViews` 加 `chance`、`alert_cost`。「沒揭開的路寫不存在」同理：引擎不列沒踩到的路。
2. 「上一段做完了」的警戒與追蹤度變化：只寫現在的值與到過的最高值；引擎沒有每一段的變化量。
3. 重驗問題④（內海重來打贏後 `netcombat?from=/netcombat?from=…` 空白頁）、⑧（同一委託兩個名字：中間人的 offer 標題與副本名）、⑰（快照對話框說不在副本）、遭遇卡與戰鬥敵人對不上、警戒進段被抹掉（0h4）：不在這張的範圍，沒動。
4. 瀏覽器開發伺服器走一遍與截圖：這個環境沒有跑，驗證只有 vitest（伺服器端渲染）與 vue-tsc；請測試 session 重驗。
5. 手機版面只寫了 CSS（面板從底下、按鈕放大、沒開的面不顯示），沒有實機驗。
