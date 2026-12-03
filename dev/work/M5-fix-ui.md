# M5-fix-ui（cpp-ui，sonnet；M5 收尾修正批・介面；寫的人 cpp-architect，2026-12-03）

- 交給：cpp-ui（丁組）。**分兩段做**：【先】的條目只動 `ui/`、不依賴引擎這一批的新東西，可以和引擎的甲、乙、丙組同時跑（同時最多兩個子代理）；【後】的條目要等對應的引擎組回來（每條寫了等誰），可以拆成第二個代理。
- 目標：介面審查（dev/reviews/2026-12-02-M5-ui.md）的必修 1、應修 7、值得做的建議，加上使用者 2026-12-03 裁決在介面上的部分（⑤⑥⑨⑪⑫ 與 ①⑦ 的畫面跟改），和引擎修正批（M5-fix-review、M5-fix-bugs）帶來的跟改。
- 規格出處：dev/reviews/2026-12-02-M5-ui.md；dev/work/M5-closeout-notes.md 裡 ui 的每一段；dev/status.md「2026-12-03｜M5 收尾裁決」；docs/art/UI.md（第 1 節原則 2、4、5；2.2 節 tokens；3.1 節；第 6 節；第 12 節）、DOWNTIME 7.13 節；dev/adr/0020 第十二節。
- 可以改的路徑：`ui/src/**`、`ui/tests/**`、`ui/scripts/**`。**只有丁 13（B043）可以動兩個引擎檔的匯出行**：`engine/src/features/away/index.ts`、`engine/src/features/abilities/index.ts`（只加重新匯出，不改別的）。
- 不可以做的事：不改 `engine/`（上面那兩行匯出除外）、不改 `docs/`、不 commit；畫面不寫任何規則（數字、機率、原因句子都讀引擎，原則 2）；不 import 引擎功能的內部檔案（只從 `@engine/src`、各功能的 `index`、`@engine/data`、核心型別）；測**行為**，不用 `?raw` 掃原始碼去釘字串（只留「不含 `Math.random`」「不 import 某檔」這種負向檢查）。
- 一覽：**共 18 條**（【先】丁 1～8、【後】丁 9～18）。

## 使用者裁決在這一張的分配

| 裁決 | 在這張的哪一條 |
|---|---|
| ①偽造不能賣斷、談判換現金 | 丁 15（上架面板：偽造的料賣斷灰掉、談判預設換人情） |
| ⑤寄放處 | 丁 14（家具分頁、箱子面板、沒有家時的儲物面板） |
| ⑥編制、店長、派工互斥 | 丁 16（原因讀引擎、挑人清單） |
| ⑦輿論委託做完的收穫 | 丁 15（委託結算卡） |
| ⑨說明數字讀引擎 | 丁 9（view 缺的欄位由引擎補，見 M5-fix-review 乙 14、丙 5） |
| ⑩輿論戰入口放行動列 | 丁 7（確認不改，補測試） |
| ⑪px 間距這次清 | 丁 2 |
| ⑫假頻道事件拿掉、字串釘的測試改測行為 | 丁 1、丁 5 |
| ②③④⑧ | 沒有介面部分（②③ 是引擎的字面與不做；④⑧ 是引擎的數字） |

## 【先】可以馬上做（只動 ui/）

1. **必修 M1／⑫：假的待處理頻道事件出現在每一局真局**（D4 裁決 A：先拿掉、引擎有事件佇列查詢再接；UI.md 3.1 節、6.2 節「沒有待處理的頻道事件就整塊不顯示」）。
   - 位置：`ui/src/stores/game.ts:99`（`pending = ref(structuredClone(PENDING))`）改成空陣列（型別 `PendingItem[]`）；`ui/src/data/weekly.ts` 的 `p_scoop` 與 `PENDING` 常數刪掉（`PendingItem` 型別留著給 `PendingDialog` 用，可以搬到 `lib/`）；`ui/src/screens/MainScreen.vue:184` 工具列頻道徽章不再數 `g.pending` 裡的「頻道」；`ui/src/dialogs/ChannelDialog.vue:36` 不再餵 `events`；`ui/src/components/channel/SidePanels.vue:47-50` 的事件塊保留（有 `events` 才顯示，之後接引擎），現在永遠不顯示。讀檔時丟掉 id 是 `p_scoop` 的舊資料。
   - 測試：新局（不開示意模式）沒有頻道徽章、頻道對話框沒有 `data-events`；`ui/tests/channel/M5-ui-channel.test.ts:440-445` 那條只斷言 `Array.isArray(g.pending)` 的測試改成上面兩個真斷言（掛載 `ChannelDialog` 與主畫面，不是只掛 `SidePanels`）。
2. **應修 S2／⑪＋建議 7：元件裡的 px 間距清掉、加掃描測試**（UI.md 第 1 節原則 5、2.2 節）。
   - 範圍：`ui/src/components`、`ui/src/dialogs`、`ui/src/screens` 的 `.vue`（含 `<style>`）與 `.css`，`gap`、`padding`、`margin`（含 `-top/-left…` 與簡寫）裡的 `NNpx`。現在約 126 個檔、1,000 多處。
   - 代幣（`ui/src/styles/tokens.css:7`）：`--space-1` 2px、`--space-2` 4px、`--space-3` 8px、`--space-4` 12px、`--space-5` 16px、`--space-6` 24px、`--space-7` 32px、`--space-8` 48px。（審查報告裡「2/4/8/12/16/24 換成 `--space-2/3/4/5/6`」的對照寫錯了，以這一行為準。）
   - 規則（**四捨五入到最近的代幣，平手往大的**）：1→`--space-1`、2→`--space-1`、3→`--space-2`、4→`--space-2`、5→`--space-2`、6→`--space-3`、7→`--space-3`、8→`--space-3`、9→`--space-3`、10→`--space-4`、11→`--space-4`、12→`--space-4`、13→`--space-4`、14→`--space-5`、16→`--space-5`、18→`--space-5`、20→`--space-6`、24→`--space-6`、32→`--space-7`、48→`--space-8`。`0` 不動。負值寫成 `calc(-1 * var(--space-N))`。一條宣告裡有好幾個值（`padding: 6px 11px`）每個各換各的。
   - **不換、列進掃描測試的白名單（每一筆寫檔案與一句理由）**：幾何用的（例：`CityMap.vue:43` 標記置中的 `margin: -13px 0 0 -13px`、`ActionRing.vue` 的提示寬度那種不是間距的）。其餘一律換。
   - 做法：寫一支一次性的轉換腳本放 scratchpad（**不進 repo**），跑完看 `git diff --stat`，抽 20 個檔的 diff 人眼對過；不改任何版面以外的東西。**順手**（建議 7，UI.md 1.1「不做撐滿整列、兩頭分開的列」）：審查點名的五處 `justify-content: space-between`（`dialogs/character/GuardPanel.vue`、`components/home/ShiftBox.vue`、`ShopPanel.vue` 的 `.kv`、`components/live/SlotForm.vue` 的 `.parts li`、`components/media/PublishPane.vue` 的 `.hd`）改成靠左排、中間用 `gap`；`LiveGo.vue:104` 的 `#0b0810` 遮罩色換成代幣（沒有合適的就在 `tokens.css` 加一個 `--scrim`，UI.md 2.2 節要補一句回報給總指揮）。
   - 掃描測試：`ui/tests/fixui/M5-fix-ui.scan.test.ts`（新）：用 `import.meta.glob(…?raw)` 掃上面三個資料夾，`(gap|padding|margin)[a-z-]*\s*:[^;{}]*\b\d+(\.\d+)?px` 不得出現（白名單例外），訊息列出檔案與行。
   - 驗證：改完跑 `npx vue-tsc --noEmit` 與 `npm test`（這一條動到全部元件，破例跑一次 ui 全套）；做得到就用 `npm run build:preview` 加截圖看主畫面、家園、頻道、輿論戰準備四個畫面沒有明顯跑版，做不到就在回報寫沒截。
3. **應修 S5：場景開不起來的分支從未執行**：`ui/tests/live/M5-ui-live-houses.test.ts:347-361`。`const why = e.live.slotSceneBlock(); if (why === null) { …; return }` 在這個最小世界永遠是 `null`，後半整段（`refused`、原因逐字相同、收播解鎖）從沒跑。真的造出擋下的局：先關掉成人內容的內容篩選（走引擎的設定入口，不要手改狀態），或先佔住場景（開一場別的活動）；然後**無條件**斷言 `r.status === 'refused'`、`r.reason === why`、收播按鈕可按。造不出來就把測試改名成它實際驗的（「按鈕沒灰」），並在回報寫「擋下分支未驗」。
4. **應修 S6：結算卡的測試餵手捏的資料**：`ui/tests/live/M5-ui-live-houses.test.ts:185-201`（`const base = { outcome: 'done', heat: 80, … tips: 1080, … }`）。`ui/tests/helpers/curtainWorld.ts` 已經能讓引擎真的跑一趟簾後館：用它（或把引擎 `curtain.result` 那一拍的 `data` 原樣取出來餵 `ResultCard`），斷言卡片上的打賞、`live_mult`、內場帶的有沒有，**等於那一拍的 `data.tips`、`live_mult`、`tape`**。
5. **應修 S7／⑫／D5：測試只釘實作字串**（只保留負向掃描，正向的字串釘改成行為測試）：
   - `ui/tests/opinion/M5-ui-opinion.test.ts:335-351`：掛載 `OpinionScreen`，對 `window` 送 `new KeyboardEvent('keydown', { key: '1' })`，斷言引擎報告多了一份出牌、手牌少一張；送空白鍵斷言回合前進；**刪掉** `readSrc(...)` 的三個 `toContain`。
   - `ui/tests/live/M5-ui-live-houses.test.ts:262-268`（`toContain("via: 'house'")`、`"via: 'public'"`、`'...viaOpts.value'`）與 `:363-369`（`toContain('e.live.slotScene()')`、`'e.live.slotSceneBlock()'`）：刪掉字串釘；上架 `via` 改成「選了 via 之後 `e.media.upload` 被引擎收下、沒選被擋（同檔 227、251 行已有）」；`LiveDialog` 保留 `not.toMatch(/Math\.random|…/)` 那條負向檢查。
   - 同樣的模式在別處（`rg "\?raw" ui/tests` 看一遍）：正向的 `toContain('某段程式')` 一律改成行為，負向的留。
6. **建議 1～5**（小的，順手做）：
   - `grade()` 夾 1..5 的小函式複製了 4 份（`components/media/LensPanel.vue:21`、`live/LiveGo.vue:35`、`live/SlotForm.vue:55`、`body/BridgePanel.vue:23`）：抽成共用（放進 `GradeBadge` 內部夾值最乾淨）。
   - `pct`（`lib/mediaView.ts`、`homeView.ts`、`liveView.ts`、`shopView.pctText`、`channelView.pctText`、`awayView.pctOf`）與 `signed`（`channelView`、`opinionView`、`liveView`、`socialView.signedPart`）各自重複，而且符號字元不一致（`−` 與 `-`）：合併成 `ui/src/lib/format.ts`，統一用 `−`（U+2212）。
   - `stores/engine.ts:2473` 的 `EMPTY_SLOT_PREVIEW` 寫死 `cap: 12`、`:2391` 的 `usesMax` 退路寫死 3：退路值引用引擎的 `DEFAULT_*` 規則常數（`DEFAULT_LIVE_RULES`、`DEFAULT_MEDIA_RULES.uses`）。
   - 忙碌旗標沒有 `finally`：`screens/OpinionScreen.vue:50-57`（`act` 的 `working`）、`components/live/SlotForm.vue` 的 `start`（`busy`）、`LiveGo.vue` 的 `go`：改 `try/finally`。
   - `components/live/LiveGoals.vue` 目標列 `:key="g.text"`（同字的兩個目標會重複 key）改用索引或引擎給的 id；小窗位置視窗縮小時重新夾回可見範圍。
   - 每項一條行為測試（忙碌旗標：讓引擎丟程式錯誤，旗標會放開；key：兩個同字目標都渲染出來）。
7. **⑩輿論戰入口：照實作放行動列，不改程式**（使用者裁決⑩；審查建議 6／D2＝A；UI.md 3.1 節總指揮已經改好）：確認 `screens/MainScreen.vue:279` 的行動列有「輿論戰」入口（和「錄影」並排、進行中變粉），工具列 `tools`（約 174～186 行）有「城市」「技能樹」。加兩條行為測試（掛載 `MainScreen`、讀按鈕文字與 `data-*`，不掃原始碼）守住。回報寫「⑩已確認，沒有改程式」。
8. **`ActOutcome` 帶回報告**（M5-ai-media 畫面回報；**不需要引擎改**：`Game.commit` 本來就回 `Report[]`、`ActResult.reports` 本來就有）：`stores/engine.ts:117` 的 `ActOutcome` 加 `reports: Report[]`；`run()`（約 499 行）與 `commitDrafts`（約 1102 行）把它們填進回傳；加一個小函式 `lastReport(r)`（取最後一份 `action !== 'text.fill'` 的報告）。把「剛做完那一份」改讀它：`components/commission/TakePanel.vue:33`、`PendingParts.vue:22,27`、`auction/AuctionLobby.vue:42,47`、`home/PeoplePanel.vue:33`、`home/ShiftBox.vue:23`、`home/HomeHead.vue:22`、`home/BasesPanel.vue:26`、`home/ShopPanel.vue:32`、`live/SlotForm.vue`（夾值提示；`rg "reports.at\(-1\)|reports\[" ui/src` 全部找一遍）。測試：背景填字在 `await` 之前提交了一份 `text.fill`，toast 與提示仍是行動本身那一份的句子。

## 【後】要等引擎組

9. **應修 S1／⑨：說明文字與資料欄位寫死規則數字**（UI.md 原則 2、6 節開頭「數字、機率、原因句子都讀引擎」；**等乙組、丙組的 view 欄位**）。每一處改成模板，數字從引擎讀；引擎真的沒有的，先拿掉數字只留文字說明（審查 D1 的第二個辦法），並在回報列出。逐條（括號是讀的來源）：
   - `lib/channelView.ts:18`（`ROLE_HOW`）與 `components/channel/EpisodePanel.vue:110`：「檢定 +2（他是主播或偶像的路數 +4）」（`e.channel.rules().producer.bonus`、`.media_bonus`）。
   - `components/channel/SidePanels.vue:54`：「位子數 = 頻道等級 + 1」「名冊上的人是他出場費的一半」（位子數用 `view.staff.seats` 與 `rules.level_at`；一半是 `1 ÷ rules.wage.roster_div`；雇來的 `rules.wage.hired`）。
   - `components/channel/BudgetPanel.vue:33`：「額度增加撥款的 20%」「每超過 500」（`rules.quota_pct`、`rules.over_step`）。
   - `components/channel/StatusPanel.vue:26`：「−3～+3」「±1」（乙組新給的 `channelView.reco`：`min`、`max`、`step`）。
   - `components/opinion/PrepPanel.vue:43`：「雙方聲量各 −2」（`e.opinion.rules().shift`）。
   - `dialogs/character/GuardPanel.vue:30`：「人氣 60 以上」（乙組新給的 `idolView.far.unseen_pop`）。
   - `lib/shopView.ts:28`：加盟「抽三成」（丙組新給的店面預覽 `franchise_cut`）。
   - `components/home/ShiftBox.vue:29`：「一班 2、4、6 或 8 小時」（同檔別處已經讀 `v.hours`，改用它）。
   - `components/media/CutTab.vue:99`：風險 `>= 5` 變橘字（乙組新給的 `risk_warn`）。
   - 掃描測試：`ui/tests/fixui/M5-fix-ui.scan.test.ts` 加一段，`components/{channel,opinion,home,media,away}` 與 `dialogs/character` 的 `<Hint>` 內不得出現 `[+−±×]\d` 或 `\d+%`（白名單例外要列名並寫理由）。
10. **應修 S3：開戰準備的編輯台人數上限寫死、超過時沒有原因、還直接改 props**（UI.md 原則 4；**等乙組的 `deskOptions.max`、`bringOptions.max`**）：`components/opinion/PrepPanel.vue:27-31`（`else if (props.pick.desk.length < 2) props.pick.desk.push(id)`，超過時什麼都不發生）：選第三個人時用引擎的原因（`opinion/desk.ts:94` 的 `ActionBlocked('編輯台最多坐兩個人。')`，用 `deskOptions` 回的 `max` 與原因）toast 或灰掉並寫原因；上限讀引擎；`stores/engine.ts:2611` 的 `bringMax` 退路 3 改引用 `DEFAULT_OPINION_RULES.bring_max`（引擎預設是 6）；`pick` 改成 `defineModel` 或 emit，不要直接改 props。測試：第三個人點下去有原因；`bringMax` 退路和引擎預設一致。
11. **應修 S4：頻道預覽靠中文標籤字串判斷橘字**（**等乙組的 `dc_parts[].warn` 與 `AngleOption.needs_target`**）：`components/channel/PreviewPanel.vue:27`（`isWarn = label.includes('沒有媒體型技能')`）改讀 `warn` 欄位；`lib/useCutDraft.ts:15` 的 `BLAME_ANGLE` 寫死 `smear` 改讀 `AngleOption.needs_target`。測試：改引擎的句子字也不影響橘字。
12. **引擎新欄位的跟改**（M5-fix-review 乙 14、丙 5～7 給的欄位；**做到哪裡算到哪裡：開工時引擎那個欄位還沒有就跳過，回報寫「等 X」**）。每個欄位至少一條測試（有值、沒有值）：

    | 引擎欄位 | 介面要改的地方 |
    |---|---|
    | media `RecordRow.source` | `components/media/RecordsTab.vue` 紀錄列的來源記號 |
    | media `ForgeQuote.attr_name`／`skill_name`、`FORGE_TYPES` | `components/media/ForgeForm.vue` 擲骰說明與類型選項 |
    | media `uploadPreview.trouble`／`risk_warn` | `components/media/PublishPane.vue` 風險那一列：出事會惹到誰（名字） |
    | channel `ShowOption.hidden`／`path_locked` | `components/channel/EpisodePanel.vue` 節目列（鎖住的灰掉並寫原因） |
    | channel `budget.granted_total`、每列 `free`／`over` | `components/channel/BudgetPanel.vue`；`lib/channelView.ts:54` 的 `quotaBar` 不再自己拆額度內外 |
    | channel `episodePreview.events` | `components/channel/PreviewPanel.vue` 事件機率 |
    | channel `staffSlots` 每列 `loyalty` | `components/channel/SidePanels.vue` 編制列 |
    | channel `Episode.report`／`subs_after` | 頻道紀錄與訂閱曲線（`StatusPanel.vue`） |
    | channel `channel.weekly` 結構化結果 | `StatusPanel.vue`「上週」 |
    | channel `hireOptions`、`sponsorOptions` | `SidePanels.vue` 請人清單（只列有空的人與原因）、`EpisodePanel.vue` 業配（現在掛不掛得了） |
    | opinion `pending_out`、`HandView.fake`、`stay`、`SLOTS`、`MoveView.links`、`reserve`／`passives` 的 `need`／`out`、對手步驟標籤、`TopicLike` | `components/opinion/OpSide.vue`（待扣）、`OpHand.vue`（假牌記號）、`OpBoard.vue`／`OpLog.vue`（時段名、對手步驟）、`PrepPanel.vue`（留守的人）；`lib/opinionView.ts` 拿掉自己猜的部分 |
    | commission 匯出的 `FaceSetup`、`result.opinion_reward`（丁 15） | `lib/commissionView.ts`、結算卡 |
    | live `Settled.goals` | `components/live/LiveSettle.vue` 結算卡的目標清單（讀檔後也有）；宿主結束時的 `live.end` 那一拍進紀錄列 |
    | home：`roomsView` 的 `cells`、家務的 `job_id`／`mode`、`Listing.facility`、`BaseView.pending` 的 `w`／`h`、`move_each`、`ComfortTierView.effect_text`、`SocialOdds`、`layoutProblems` | `components/home/RoomsPanel.vue`（房間外框）、`PeoplePanel.vue`（家務編號與模式）、`BasesPanel.vue`（搬家每件價錢）、`FurniturePanel.vue`（待擺放的佔地）、`HomeStats.vue`（舒適度每一段的效果句，不再自己拼）；`lib/home.ts` 裡和引擎重複的判斷（堵死句、家具位訊息、路徑相對檢查、倉庫加成逐箱捨去、後場看 `rooms.store`、擁擠算主角）換成讀引擎（M5-closeout-notes「M5-home-furnish 回報」那一段） |
    | curtain `FallView.house` | `components/curtain/` 落幕面板的內場標示（UI 5.1 節 `FallView` 缺欄位那一句） |
    | bills `BillLine.detail` | 帳單店面營收與營運費旁的「?」式子（`lib/bills.ts`）；「?」的欄位名和引擎對一次 |
13. **B043：`ui` 的兩個檔案深 import 引擎功能的內部檔案**（dev/bugs/B043；**等丙組**，因為 `features/away/index.ts` 丙組也改）：`engine/src/features/away/index.ts` 補 `export { OUTCOME_NAME, TROUBLE_NAME } from './model'`、`engine/src/features/abilities/index.ts` 補 `export { CATEGORIES, CATEGORY_NAME } from './types'` 與 `export type { Category } from './types'`（只加匯出行）；`ui/src/lib/awayView.ts:2` 與 `ui/src/lib/skillView.ts:8-9` 的 import 改成從各功能的 `index`。轉正：`engine/tests/smoke/m5-layers.test.ts` 的 `it.fails('B043：…')` 改 `it`（這一個檔的這一行 `it.fails` 允許你改）。
14. **⑤寄放處的畫面**（使用者裁決⑤；DOWNTIME 7.13 節、UI 第 12 節；**等丙組的 `depotView`、`depotTakeDraft`、`depotCashDraft`**）：
    - `stores/engine.ts` 的 `home` 加 `depot()`、`depotTake(req)`、`depotCash(req)`、`depotTakeBlock(req)`（轉接引擎，不加規則）。
    - 新元件 `components/home/DepotPanel.vue`：列寄放處的每一疊（名稱、數量）、現金；每一疊有「取到背包」與「放進箱子」（下拉選家裡的箱子）；現金有「存進保險箱」；灰掉的原因全部讀引擎（`depotTakeBlock`、`depotView.why`：沒有家、不在家裡、放不下）；**取用不必站在箱子旁邊**。
    - 放的位置：`FurniturePanel.vue` 的「待擺放」旁加一條「寄放處：家具 N 件、東西 N 種」（`empty` 時整條不顯示），點開 `DepotPanel`；`StashPanel.vue`（箱子小面板）下方加「寄放處」一列（有東西時顯示件數，點開可以把東西放進**這個**箱子）；**沒有家時**：玩家進得去的儲物面板（`dialogs/BagDialog.vue` 的背包頁，`data-bag-pending` 旁；UI.md 12 節寫「主畫面的儲物面板」，以玩家沒有家也進得去的那個為準）也有這一列，**只看、不能取**，原因寫引擎給的 `why`。
    - 超載進寄放處與搬進新家的句子是引擎報告裡的（紀錄列照常顯示），畫面不另外寫。
    - 測試（用引擎真的情境，`HOME_SETUPS` 加收走箱子造超載、退租造沒有家）：超載之後箱子面板下方有「寄放處」一列、件數對；沒有家時 `DepotPanel` 全灰且原因逐字是引擎的；有家取到背包成功、`StashPanel` 的容量更新；現金存進保險箱；寄放處是空的就整條不顯示。
15. **①⑦的畫面跟改**：
    - **① 偽造的料不能賣斷也不能談判換現金**（引擎：M5-fix-review 乙 1）：`components/media/PublishPane.vue`：賣斷按鈕的灰掉原因讀 `e.media.sellBlock`（已經是）；談判的「成功後拿什麼」：料是假的時預設選「人情」、「現金」那一個選項灰掉並寫 `dealBlock({ …, take: 'cash' })` 的原因（不要自己寫句子）；賣價欄位對假料顯示引擎給的 `null`（「不收」）。測試：偽造一段料，賣斷灰掉並寫那一句、談判選現金灰掉、選人情可以送出。
    - **⑦ 輿論面做完的收穫**（引擎：M5-fix-bugs B070）：委託結算卡（`components/commission/` 的做完畫面，讀 `result.opinion_reward`）有一行「輿論面的收穫：訂閱 +N、公信力 +M」（有才顯示）；`lib/commissionView.ts` 的路線後果句不再提「公開的敵人」那一份（B071 把它拿掉了，`Fallout.opinion` 沒有了）。測試：輿論委託走完，結算卡上有那一行、數字等於 `result.opinion_reward`。
16. **⑥編制、店長、派工互斥的畫面**（使用者裁決⑥；**等丙組**）：原因由引擎給（「鮑已經在頻道的製作忙了。」那一類），畫面不自己寫：三個入口——頻道的請人（`components/channel/SidePanels.vue`，用乙組的 `hireOptions`）、店長的指定（`components/home/ShopPanel.vue`）、派工（`components/away/AwayMenu.vue`）——的按鈕與下拉選項，被佔用的人灰掉、原因逐字是對應 `…Block` 回的句子。檢查這三處現在有沒有自己重新判斷 busy 或自己拼「正在忙」之類的句子，有就拿掉改讀引擎。測試（引擎真的情境）：把同一個人先坐進編制，再到店長與派工兩處，兩處都灰、原因逐字等於引擎的；先派工再到另外兩處同理；換下來之後當週三處都灰。
17. **建議 8：`quotaBar`**（等乙組的 `budget.free`／`over`，併在丁 12 那一列做；這裡只是提醒不要漏）。
18. **`camera` 圖示不畫**（M5-fix-review 甲 3 把它列進「還沒有圖的鍵」）：確認戰鬥行動圓環對沒有圖的鍵有退路（`drone_command`、`pump` 那些現在怎麼處理，`camera` 照同樣處理），加一條測試（掛載一個 `icon: 'camera'` 的行動不丟錯、顯示退路圖示與名字）。不畫新圖。

## 這一批不做（留單）

- **待處理（`pendingEvents`）接引擎**：D4 裁決 A 只拿掉假事件；引擎沒有事件佇列查詢，要接得另開一張核心工單。`data/roster.ts`、`data/weekly.ts` 的其餘假資料（`MORE_NPCS`、契約人、頻道的）等契約、頻道、待處理換引擎再刪。
- 示意包的補強（示意包的 opinion 欄、二級住處＋工作台、`kabuki42` 區、四號塔）：內容決定，之後補。
- `dialogs/MechDialog.vue:71,129`、`screens/DungeonScreen.vue:95` 仍在畫面擲 d20（審查建議 9；M4 以前就有）：要先有引擎的擲骰入口，排 M6。
- UI.md 要改的條目（6.1 的開戰前準備三入口、右欄待扣／保留點、6.2 的十一點、6.3、6.4 補視角與鏡頭面板、第 12 節「店面（三級）是第二張地圖」舊句與店面分頁合併）：總指揮同步 docs，不在這張。

## 驗收

- `cd ui && npx vue-tsc --noEmit` 0 個錯；跑自己新增與改過的測試檔全過；【先】那一半收尾時 `npm run build` 能過；丁 2 破例跑一次 `npm test`（ui 全套）。
- 掃描測試兩條（px 間距、`<Hint>` 裡沒有規則數字）在 `ui/tests/fixui/M5-fix-ui.scan.test.ts`，白名單每筆有理由。
- 每一條至少一條**行為**測試（有引擎參與的用引擎真的情境與真的函式，不手捏引擎該給的資料；不用 `?raw` 掃原始碼去釘字串）。
- 每條【後】的寫「等誰、等到了沒」：沒等到的跳過並記進回報，不阻擋其他條。

## 測試準則（dev/project.md「測試準則」：只跑相關，紅燈記下）

- 每一條做完跑那一條動到的測試檔與 `npx vue-tsc --noEmit`；不在條與條之間跑全套。
- 紅燈照實記在回報（檔案、條數、疑似原因），**不擋進度**；ui 全套與 `npm run build` 由總指揮在收尾跑。
- 回報要寫：每一條做完了沒（做完／跳過等誰／沒做＋原因）、改了哪些檔、測試結果與紅燈、介面這邊看到的引擎問題、UI.md 要跟著改的。

## 並行

- 【先】（丁 1～8）只動 `ui/`，和引擎的甲、乙、丙組任何一組都不衝突，可以和它們同時派（建議：第一輪 甲 ∥ 乙，第二輪 丙 ∥ 丁【先】，第三輪 丁【後】）。
- 【後】要等：丁 9、10、11、12、15（⑦）、17 等乙組；丁 12（home 與 curtain 與 bills 的欄位）、14、16 等丙組；丁 13 等丙組（同檔 `features/away/index.ts`）；丁 15（①）等乙組第 1 項。拆成兩個代理也行：一個做「等乙組」的，一個做「等丙組」的，檔案幾乎不重疊（唯一的共用檔是 `ui/src/stores/engine.ts`，兩邊各改自己那一段 `home`／`media`／`channel`／`opinion`，不要同時改）。
- 和 M5-fix-review、M5-fix-bugs：**不同目錄（`ui/` 對 `engine/`），沒有同檔**；只有相依（上面標的）。這三張的並行總表在 M5-fix-review 最後一段。
