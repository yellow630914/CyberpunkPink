# CyberpunkPink 互動介面（第四版）

這是遊戲介面的**參考實作**：Vue 3 + Pinia + Vite + TypeScript，和引擎預定的技術相同（[IMPLEMENTATION](../docs/plan/IMPLEMENTATION.md) 第 1 節）。它取代 `docs/mockups/` 的靜態樣稿，當作寫引擎時的介面依據；兩者不一致時以這裡為準（規則寫在 [UI](../docs/art/UI.md) 的「互動版介面」一節）。

資料全部是假的：沒有後端、沒有 AI 呼叫。狀態放在 Pinia 的 store 裡，之後換成引擎狀態的投影。

## 怎麼跑

```bash
cd ui
npm install
npm run dev       # 開發伺服器，http://localhost:5317（固定；被佔用會直接報錯）
npm test          # Vitest：格子、家具、價格、技能樹、建角（點數、外觀推出來的三樣）、組裝、帳單、存檔（到第 4 版）、世界編輯器（頁簽筆數、清單分頁與分組、表單產生、存下來與還原、⌘K、用在哪）、街區、要地與任務區域（地點畫面）、快捷鍵、到達的選單、搭車、三個戰場（第四版的技能、機甲、無人機、下載撐回合、城市事件、收買、找上門、片進牌庫）、成人場景、委託（模板、連動、直播目標）、診所、機甲（大修、升級、修車）、住處的地圖與搬家、商店的事件、染色、難度、世界書、任務鏈、未登錄零件（報酬欄與交貨、背包與組裝、委託台、勢力窗口、學工藝、partAi）、拍賣行（階段、會員、目錄與看貨、競價、結算）、派工與店面（名冊的派工、上一週的結果、帳單、店面分頁、在自己的店工作、親衛隊）
npm run test:push # 每次推送那一層：和上游比，只跑改到的檔直接相關的測試（-- --since <ref> 指定別的版；dev/test-harness.md 第 8 節）
npm run test:nightly  # 每晚那一層＝npm test；test:manual 是手動那一層（tests/pending）
npm run build     # 從文件產生內容＋抽圖標＋型別檢查＋建置到 ui/dist/
npm run content   # 只重新產生 src/data/content.generated.ts
npm run guide-images        # 只重新產生指南示意圖的清單 src/data/guideImages.generated.ts（dev、build 會先跑；開著 dev 時加了圖要自己跑一次）
npm run guide-images:check  # 檢查 public/guide/ 的圖：檔名、寬度、大小、清單有沒有過期，列出還缺哪幾頁（-- --dir <資料夾> 檢查別的資料夾）
npm run preview   # 在本機看建置結果
```

- `vite.config.ts` 設了 `base: './'`，路由用 hash，所以 `dist/` 放在任何路徑底下、用任何靜態伺服器打開都能用。瀏覽器不讓 `file://` 跑模組腳本，直接雙擊 `index.html` 打不開，要經過伺服器（`npm run preview` 或 `python3 -m http.server`）。
- **啟動流程**（M7-fix-creation-start）：打開遊戲落在標題畫面（`#/title`），不再自動進入一局示範的存檔。沒有進行中的局（主角還不存在）時，主畫面、家園、子網、地點、委託、戰鬥這些要有一局的頁面一律導回 `#/title`（`src/lib/entry.ts` 的 `entryRedirect`，`main.ts` 註冊成進場守衛）；標題、開新局（`#/newgame`）、世界編輯器、AI 工坊不需要局。標題的「繼續」有局時回主畫面，沒有就讀最新的存檔，沒有存檔就灰掉；開新局的世界那一步只有「基本世界（正式）」（`engine/packs/base/pack.json`；0cy：示意世界已整個拿掉，`src/data/demo` 與 store 裡的示意路徑都刪了，舊的示意世界存檔拒絕載入）。`stores/game.ts` 仍會替 store 墊一局沒有主角的引擎（測試與下面的深連結用），畫面上不會看到它：狀態列在沒有局的開新局、編輯器、工坊頁不顯示時間、所在、錢。
- 下面這些帶查詢參數的深連結不被導回標題（測試與截圖用，直接看墊底的那一局）。
- 直接打開某個對話框：`#/?dialog=shop&shopId=gunshop`、`#/?dialog=character&tab=bridge`、`#/?dialog=skills&tree=night`、`#/?dialog=saves&tab=snap`、`#/?dialog=mech`、`#/?dialog=clinic`（測試與截圖用；對話框的名字見 `src/stores/ui.ts` 的 `DialogName`）。
- 戰鬥畫面：`#/combat?enc=warehouse|chute|capture|mech`、`#/netcombat`（內海戰鬥：開哪一場由引擎決定，網址只是深連結與內海皮；沒有進行中的戰鬥就只寫一句話）、`#/opinion`（輿論戰：接 `features/opinion`；進行中的戰役由引擎決定，沒有進行中的就是自己發起的準備；`?bring=<素材編號>` 或 `?scoop=<素材編號>` 把那件料先勾進牌庫；`from=` 是打完回哪一頁）；成人場景 `#/scene`（`solo=1` 在住處獨處（單人）；0cy：`?scene=amber|rin|trio` 的示範場景入口已刪，沒有示範用的技能、體位、道具捷徑；`gate=0` 跳過確認框；`fast=1` 對方的回合不等；引擎開了場景時 App 會自動換到這一頁，`from=` 是結束後回哪一頁）；`from=` 是打完回哪一頁，`seed=` 固定亂數，`fast=1` 讓敵人的回合不等（自動測試用）；委託帶過來的 `minus=`（少幾個敵人）、`va=`、`cells=`、`inside=`、`pr=`、`rounds=`（輿論戰的開場）、`goal0=`（場景目的的起始）。
- `npm run build` 先跑 `scripts/build-content.mjs`：從 `docs/content/SKILL_TREES.md`、`NIGHT_LESSONS.md`、`GUIDES.md`、`docs/art/UI.md` 3.6 節與 `docs/art/icons/skills.csv` 抽出技能樹、夜課、指南，寫成 `src/data/content.generated.ts`（不要手改）。表格的格式對不上的那一列印出警告並略過，建置照樣成功；找不到文件時保留現有的輸出。
- `npm run build` 會先跑 `scripts/build-icons.mjs`：從 `docs/art/style/icons-l3-sprite.svg` 抽出資料用到的第 3 層圖標，攤平成 `public/icons-items.svg`（外部 sprite 裡巢狀的 `<use>` 瀏覽器不畫，原檔也有幾個重複的屬性，當成外部 SVG 讀時是 XML 錯誤）。資料加了新的物品，重新建置就會帶進來。

## 資料夾

| 位置 | 放什麼 |
|---|---|
| `src/components/` | 通用元件：`opinion/`（輿論戰：`OpBoard` 棋盤、`OpHand` 手牌、`OpSide` 右欄與技能、`OpBribe`、`OpVisit`、`OpLost`、`OpEnd`、`PrepPanel` 開戰前的準備、`SelfStart` 自己發起、`OpEmblem` 勢力徽記）、`HereOptions`（「這裡」的選單：預設黃框、帶 E）、`combat/ActionRing`（行動圓環，1～9）、`combat/BattleBoard`（現實與內海戰鬥共用的戰鬥畫面本體：`CombatScreen`、`NetCombatScreen` 只是外殼）、`combat/NetSync`／`NetTrace`／`NetAdmin`（內海的同步檔位、追蹤度條、管理行動）、`combat/HoldButton`（長按的脫離、投降、拔線）、`live/`（直播：`LiveBar` 頂列、`LiveGoals` 目標小窗、`LiveLayer` 彈幕與小窗的疊層、`LiveGo` 開播入口與小卡、`LiveSettle` 結算卡、`SlotForm` 時段直播的表單、`UndoButton` 回退；全讀引擎的 live，M5-ui-live）、`audio/`（設定的「聲音」分頁：`SoundTab` 掛四個子頁 `SoundVolumes` 音量與靜音、`SoundAssets` 聲音素材（試聽、換檔或網址、還原、用量、找不到的檔）、`SoundLog` 聲音紀錄、`SoundCredits` 製作名單，讀 `stores/audio`，M7-audio-ui）、`editor/`（世界編輯器：`FieldRow` 照引擎的表單模型畫 13 種元件、`EntryList`、`CheckPanel`、`UsagePanel`、`DiffPanel`、`SearchPalette`，M7-ui-editor）、`ChainFlow`（任務鏈的流程圖）、`Dialog`（對話框的外框）、`DialogHost`（對話框層、Esc）、`Hint`（「?」提示）、`ItemSlot`（物品格：等級色＋圖標；放在別的按鈕裡時加 `inert`）、`GradeBadge`、`Icon`（sprite 圖標）、`Tabs`、`GridMap`（共用的格子地圖與方向鈕；掛上時登記成這一頁的移動目標）、`AbilityTreeView`（技能樹的本體：對話框與建角第 8 步共用，讀引擎；建角時讀草稿）、`creation/`（建角第 5、6、8、9 步：`LifepathStep`、`CyberStep`、`AbilitiesStep`、`GearStep`、`OwnedList` 身上已經有的、`PickBar` 第 6 與第 9 步共用的排序與篩選列〔搜尋、分類、部位、曝露度、只看買得到的；0bb〕，全讀引擎的 creation，M4-ui-creation）、`ItemInfo`（義體與裝備的詳細性能與功用：規格、被動效果、戰鬥行動、道具的用法；建角兩步的卡片、背包、裝備、商店、診所、身體分頁共用，讀 `gear.info`；0bb；0cd 補上子網、診所拆除與換零件與修理與鎖、名冊與夥伴穿著〔`WornInfo`〕、組裝、箱子、送禮、建角已經有的，橋多寫容量）、`TrackBar`、`MoneyTag`、`ReasonButton`（做不到的按鈕說原因）、`RuleFields`（存檔規則：設定、建角第 10 步共用）、`PartyRow`、`BodyFigure`、`CityMap`（區域地圖接上引擎前的後備）、`RegionMap`（區域地圖節點圖，0dt）、`CityTransit`（城市分頁：路線卡與查路線）、`BlockPanel`（地圖右欄：出口、地點、搭車、開車）、`LogView`、`StatusBar` |
| `src/screens/` | 全頁（家園不是全頁：0az 起放在主畫面的地圖區，`#/home` 轉到主畫面；狀態在 `lib/useHomeBoard.ts`，元件是 `components/home/HomeMapPane`、`HomeSidePane`）：標題、主畫面、委託、現實戰鬥、內海戰鬥、輿論戰、成人場景（`AdultSceneScreen`）、開新局與建角、世界編輯器、AI 工坊、子網地圖、地下城 |
| `src/dialogs/` | 對話框：背包、角色與義體（`character/` 是內海、橋、成人三個分頁）、和 NPC 說話、商店、設定、名冊、關係、技能樹、組裝、頻道、契約、每週帳單、指南、備忘錄、待處理、讀檔與存檔、城市地圖、搭車、中間人的店、直播、素材與剪片、機甲整備、診所、修車廠、自訂難度、染色 |
| `src/stores/` | Pinia：`game`（假存檔；`serialize()`／`hydrate()` 是存檔的進出口，第 3 版的存檔裡有 `home` 欄位，家園搬進引擎之後讀到就略過、不再存出去；另有進行中的委託 `job`、機甲 `mech`；媒體不在這裡：紀錄、素材、片在引擎，`engine` store 的 `media` 轉接 `features/media`）、`saves`（存檔的格子）、`ui`（對話框堆疊、提示訊息）、`home`、`settings`（設定與 AI 工坊共用） |
| `src/data/` | 有型別的假資料：物品（ITEMS；`items2.ts` 是零件、設計圖、構裝、SKIN）、主角與部位、主角第二版的資料（`profile.ts`）、NPC 與名冊、區與街區、商店、建角、組裝、頻道、契約、帳單與待處理、世界編輯器、AI 工坊；`content.generated.ts` 由文件產生 |
| `src/lib/` | 純邏輯，有測試：`scene/sceneView.ts`（成人場景只整理引擎給的：部位標籤與內容篩選、預覽的字、選部位的點選狀態、戰報卡的欄位；規則在 `engine/src/features/scene`）、`here`（到達的選單與 E）、`dye`（染色的顏色、價錢、外觀的一句）、`shopEvents`（殺價、特別交易、店內事件）、`combat/`（`field` 兩排四格的共用部分、`opinion` 輿論戰、`rng` 有種子的擲骰；現實與內海戰鬥的舊 Demo 規則已拿掉）、`useBattle`（現實與內海戰鬥共用的畫面驅動：選行動與目標、敵人的回合節奏、按鍵、結算，全讀引擎）、`netView`（內海三塊：同步檔位、追蹤度條、管理行動，與卡片上的標記；只整理引擎給的）、`commission`（怎麼付、分帳、踩點、輔助面、連動的效果 `linkMods`、直播目標）、`clinic`（手術費、沉溺成本、休養）、`difficulty`（難度的係數表）、`lorebook`（世界書的預算、逐行差異）、`keys`（全域快捷鍵）、`transit`（搭車與計程車的車資）、`grid`（尋路、視野）、`home`（佔地、轉向、擺放的檢查、用途、舒適度、儲物）、`grade`、`price`、`gearPickView`（建角清單的搜尋、分類、部位、排序）、`itemInfo`（義體與裝備的詳細性能與功用的整理，0bb）、`creation`（調整值的正負號、外觀推出來的三樣 `derivedLooks`；點數、原因、換多少現金全是引擎的）、`crafting`（槽、難度、成功率）、`bills`（帳單的結算與下坡路）、`save`（存檔的格式、回退）、`snapRows`（存檔視窗的委託副本快照：只整理引擎的 `state.snapshots`，按下去走引擎的撤退、重來）、`siteView`（地點畫面的整理：格子的圖示、迷霧、標頭、任務標記放在哪一格）、`useWalk`、`useGuides` |
| `src/styles/` | `tokens.css`（顏色、兩套皮、等級色、間距、字級）、`base.css`（斜切角、面板、按鈕、標籤） |
| `public/` | `icons-sprite.svg`（第 1、2 層）、`icons-items.svg`（第 3 層的子集）、`icon-centers.json`、`city-map.svg`、`legacy/`（四個舊 Demo 的原檔，第四版起都不再連過去） |

## 做了什麼

**全頁**：標題畫面（`#/title`）、主畫面與城市地圖、開新局與建角（世界 → 內容篩選 → 建角十步，最後一頁是總覽）、世界編輯器（三級頁簽、清單、表單與 JSON、檢查、用在哪、差異、⌘K；匯入與匯出是占位，見下）、AI 工坊（任務、任務鏈、模型與路由、紀錄與回報、變數字典、提示詞組）、子網地圖、牆外（`#/outside`，`OutsideScreen`：過礁、海域走完的三選一、群落與渡口）、地點（`SiteScreen`：要地與任務區域共用）、現實戰鬥、內海戰鬥、輿論戰、委託（第三版，見下）、成人場景（第四版重做成元件）。

**對話框**：背包、角色與義體（概要含基本功、身體、裝備含快取格、內海、橋、成人）、和 NPC 說話、商店、設定、名冊、關係、技能樹（八棵樹與夜課）、組裝、頻道、契約（持約人與契約人兩面）、每週帳單、指南、備忘錄（筆記與指南）、待處理、讀檔與存檔（三個手動格、兩個自動格、匯出與匯入、委託副本的快照、紀錄的回退）。

**街區**：每一區至少一塊手畫的街區：四號塔、刀巷、千本通、中央廣場、倉庫區、俱樂部街、薔薇驛、月台市（SITES 第 3～9 節的設施）。其他街區用通用的版面。

**移動與快捷鍵**（第三版，`src/lib/keys.ts`、`App.vue`）：方向鍵與 WASD 隨時走一格、E 和腳下的東西互動，不必先點地圖（打字時、對話框開著時不作用）；手機與觸控的地圖下面有方向鈕。C 角色、B 背包、K 技能樹、R 名冊、L 關係、J 備忘錄、N 待處理、G 組裝、V 頻道、T 契約、Y 帳單、H 家園、M 城市地圖；F5／Ctrl+S 快速存檔（固定的快速存檔格，`stores/saves.ts` 的 `quick`、鍵 `cpp-engine-quicksave-v1`，不屬於自動輪替）、F9 快速讀檔（空的時提示，不讀自動格）；Esc 關對話框，沒有對話框時開選單。完整的表在設定的「顯示」分頁。

**區域與城市地圖（0dt／0du）**：`lib/mapApi.ts` 從 `useEngine()` 讀 `world.region`、`transit.network`、`transit.route`（缺時回 null，區域頁退回舊 `CityMap`、城市頁顯示「路網還沒有接上引擎」）；`lib/mapView.ts` 只算畫面座標；`lib/facilityIcon.ts` 是設施類型到圖標的表。**城市地圖與搭車**（M2-ui-world 起接引擎）：街區圖、走路、「這裡」、出口、城市地圖、搭車、事件視窗、掃橋都是引擎的（`features/world`、`transit`、`director`、`security`）；`stores/engine.ts` 的 `world`、`transit`、`event` 只轉接，`lib/worldView.ts` 只整理與排序，元件不算機率、車資、DC。街區圖畫引擎的 `gridView`（看過的格子，沒看過的蓋霧），方向鍵與點格子走 `gridMove`，被擋下時提示列是引擎的原因；走上出口那一格引擎就換到隔壁的街區（所以出口只列在右欄「出口」，點了是走過去）。城市地圖是對話框（M；地圖上的圓點＝區按鈕，點了選那一區），只能叫浮空計程車（只去在那一站搭車上過或下過的車站，同名的站標地鐵、渡輪；車資只收帳戶，畫面寫明；原因與車資是引擎的）；自己的車引擎還沒有，按鈕灰掉。地鐵、輕軌、巴士、渡輪在街區圖上的車站，走上去按 E 開選站；上車之後地圖區換成路線條（等車、坐一站、坐到目的地、下車；坐到目的地是一站一站呼叫引擎，路上開了事件就停）。引擎有開著的事件時 `EventDialog` 自動打開、擋住別的操作（正文、選項與灰掉的原因、檢定的成功率、「我要做別的」、選完的擲骰與結果）；事件是掃橋發起的時候換成 `ScanDialog`（四步、身上被掃到的東西、怎麼過）。

**第三版的樣式規則**：做不到的一律 `.is-unavailable`（灰掉）；清單用 `.grid2`（寬的一列兩個）；字級用 `tokens.css` 的階層（`--fs-page`／`--fs-section`／`--fs-card`／`--fs-body`／`--fs-label`／`--fs-fine`）。

**和設定共用的值**：AI 工坊與設定讀寫同一個 `settings` store（PROMPTS 2.14 節）；建角第 10 步、設定的「遊戲」分頁用同一個 `RuleFields`（建角與標題改的是設定的預設值；一局進行中加 `run`，讀寫這個存檔的規則：store 的 `saveRules`；建角的起始數字不在裡面：各步驟就地調，`components/creation/KnobRow.vue`，範圍與對應的存檔規則鍵在 `lib/creationKnobs.ts`，第 10 步只唯讀摘要）；讀檔與存檔對話框和設定的「存檔」分頁用同一組格子。

**做完寫了日誌就關**（0be）：對話框做成一件事、結果只寫進主畫面日誌，就關回主畫面；規則表在 `src/lib/closeOnLog.ts`（每個 `DialogName` 一列：close／keep／只有幾種報告不關），`components/DialogHost.vue` 看引擎的 `feed` 統一關（`stores/ui.ts` 的 `closeOnLog`），失敗不關。測試 `tests/fix/0be-close-on-log.test.ts`。

**等 AI 的時候先回主畫面**（0bk）：判定一開始（`lib/aiWait.ts` 的 `waitingOnAi`）`DialogHost` 就照 `closeOnLog.ts` 同一張表（`closesOnWait`）先關玩家沒有下一步的視窗，主畫面日誌先顯示判定卡；事件與任務視窗判定中收起來（`v-show`）；`components/AiWaitBar.vue`（App 層）在看不到日誌判定卡的地方（別的全頁、對話框上）顯示在等什麼、等多久，有「回主畫面」「取消」與停在半路的「重試」「照規則判」。測試 `tests/fix/0bk-ai-in-background.test.ts`。

**五條介面規則**的做法見 [UI](../docs/art/UI.md) 的「互動版介面」一節。

**第三版**（現實與內海戰鬥的規則在引擎；輿論戰的舊 Demo（`lib/combat/opinion.ts` 等）已經拿掉，畫面接 `features/opinion`（M5-ui-opinion））：

- **三個戰場重做成元件**：現實戰鬥（`#/combat`：兩排四格、先攻條、行動圓環、遮蔽、監視、制伏、要活的、長按的脫離與投降、敵人的 AI、急救噴劑、戰鬥剛開始可以開直播：頂列、目標小窗、彈幕、收播的結算卡）、內海戰鬥（`#/netcombat`，內海皮：RAM、防火牆、同步檔位、餘韻、追蹤度與增援、管理行動、彈幕、拔線）、輿論戰（`#/opinion`：棋盤、手牌、帶風向與追擊、佔領、六個時段；對手有一般的公關、萬華鏡、緋櫻、第一手的潔絲）。舊的 `#/demo/*` 路由與 `public/legacy/` 的檔案已刪（0cy）。子網的蕾絲、巡邏，地點裡的遭遇，委託的每一段都連到新的畫面。
- **自動戰鬥**（v0.1.9 H2）：`useBattle` 的 `auto`／`setAuto`，只活在這一頁這一場；和敵人的回合同一個 `scheduleAi`，輪到玩家時呼叫 `battleNext({ anyone: true })`。換場、讀檔、重來、這一步被引擎擋下都會關；有視窗或在判定時先等。
- **戰鬥的鍵**：1～9 按行動圓環的九格、空白鍵結束回合、Tab 換目標、Enter 確定、Esc 取消（自動戰鬥中是停下來）；輿論戰 1～5 出牌。
- **委託**（`#/commission`，全頁）：接案（簡報、談判、怎麼付）、踩點（未知清單、七種手段、次數）、召集（隊伍、技能配置、分帳、輔助面）、副本（壓力條、階段軌、選面、輔助結算、分支、進入這一段、里程碑、連動、喘口氣、撤退、快照）。
- **對話框**：中間人的店、直播、素材與剪片（`components/media/`：紀錄、素材庫、剪片、發布、在場的鏡頭；狀態在 `lib/useCutDraft.ts`）、機甲整備、診所（義體與調校）、修車廠（買車，城市地圖可以自己開車）、自訂難度（BALANCE 7.3 節）。
- **家園**：（舊的假資料版本在 M5-ui-home 拿掉，見文末「家園接引擎」）**子網**：巡邏（你走一步牠走一步、遭遇、斷路）。
- **AI 工坊**的世界書（條目、注入方式、字數預算）、生圖、和預設比較、任務鏈的流程圖。
- **存檔第 3 版**：存檔與快照帶著家園與子網；第 2 版的存檔照樣讀得回來（`migrateSave`）。
- 方向鈕只在手機與觸控。鍵值列與清單列不再撐滿整列。建角可以寫私處（成人內容，受內容篩選控制）。

**第四版**（2026-11-21）：

- **先修的三件事**：建角外觀的「改造與風格」不再自己選，由第 6 步裝的義體（牌子的外觀照 NPC_SYSTEM 13.11 節）、獸耳與尾巴、第 9 步的穿著推出來，第 1 步只顯示結果；**到了就看得到選單、按 E 才做**（「這裡」立刻列出能做的事，不自動執行；E 在出口換地圖、其他地方做預設選項；預設選項黃框、帶 E 的鍵帽；街區、家園、子網、地點都一樣）；鈴鐺與工具列的角標整個露在按鈕外面（`.cut-bg`、`.badge-n`、`.badge-dot`）。
- **使用者的決定**：輿論戰的數字照 OPINION 3.3、4.3b、4.3c 節（防守最少 0、編輯點照路數、豔名）；難度名稱照 BALANCE（故事、簡單、普通、困難、傳奇、自訂）；**染色**（主色調與副色調，`DyeDialog`、`lib/dye.ts`，存檔第 4 版）。
- **成人場景**重做成元件（`#/scene`）：scene_gate 的確認框（進入或略過）、部位與連接（一個部位一條、換部位或換體位就斷）、體位與主動權、感載與餘韻（過載就是高潮）、契合與目的、說話、道具、同步檔位、停下之後的戰報（契合的評價、體悟、關係）；內容篩選關掉的技能不出現。
- **戰鬥**：技能清單（要害射擊、連射、看我的！、快駭的標記、短路、癱瘓、奪取控制節點，關燈與防爆門、接管砲塔、煙霧彈）、機甲（玩家啟動、敵方第 2 回合啟動，機體耐久、回灌、損毀）、無人機（攻擊型、護盾型，和人重疊、永遠暴露、擊落時感載 +5）；新的遭遇 `mech`（夜裡的試射場，黑暗）。**內海**：`download`（守著節點撐三回合，每兩回合一波），追蹤度 60 的增援排隊、現實警戒。**輿論戰**：城市事件、收買、找上門（留守的隊友擋人，直播中擋住多一張料）、片進牌庫（全額、減半、無關）、星旗、崑崙、夜鶯的招牌。
- **委託**照模板跑（`src/data/templates.ts`）：竊密（藍鯨的帳本）、暗殺、蜜罐（決定性的一步是成人場景）、救援、網內打撈（決定性的一步是下載撐回合）、滅火（決定性的一步是六回合的輿論戰）、破壞；連動的效果（不必探索、壓力減半、少一個敵人、輿論戰的開場……）；副本直播的目標。
- **其他**：機甲的大修與升級、載具被打爛之後的修理；其他住處的地圖、請人搬家、打包的家具；任務鏈 23 條的流程圖；商店的殺價（TRADE 第 5 節）、當日特別交易、店內事件；角色成人分頁可以改私處的描述。

**人接引擎**（M2-ui-people）：「這裡的人」、說話與互動、關係、名冊與招募、人情、橋分頁的換配置只編排（`TalkDialog`、`RelationsDialog`、`RosterDialog`、`components/StatusBar` 與 `MoneyTag` 的人情、`character/BridgeTab`），`stores/engine.ts` 的 `people` 只轉接 `features/npcs`、`roster`、`favors`、`abilities`；`lib/peopleView.ts` 只整理（已知的事沒揭開的寫問號、互動列的 DC 與成功率字樣、記憶與近況的列、名單的篩選、人情的列），沒有 DC、成功率、親密度階段、容量的算式。主畫面右欄是「附近的人」（M6-people-ui，見下）；站在設施上時，只有出沒表寫了那一種設施的人才在。互動送出去走主動行動（送禮選背包裡的東西、讀橋選類別、「我要做別的」帶著對象）；威嚇中間人、沒有甲板讀橋、名冊滿了的原因都是引擎的；關係線、傳訊息、邀約、採訪、請教、派工還沒有開放。人情欠你的可以用掉、你欠的可以答應或回絕（引擎的 `favors.call`），錢包旁列出兩種數字（你欠的橘字）。橋分頁最下面一行寫現在能不能換（引擎的原因）與要花幾分鐘（衍生數值 `loadout_minutes`）。示意世界包多了 `data/demo/people.ts`：固定 NPC 用 `engine/data` 已有的 id（那邊只有 id 與名字；`npc` 可覆寫，示意包整筆取代同 id 的）、八區的生成規則與三份名字池、候選人（奈奈、喬）在開局那份報告裡由引擎自己的 `meetChanges` 放進去；名冊的成員（小麥、雷）是建角時照出身的名冊由引擎放進去（沒有主角的示意局才由 `demoPeopleChanges` 給）。

- （0cy 已刪）示意（M6-ui-people）：小麥的「朋友」標籤、雷的好感度門檻與露露餐館的示意打工都在示意包裡，示意包已整個刪掉；正式世界的人與餐館是正式包的內容。

**NPC 站在格子上的介面**（M6-people-ui；dev/adr/0023 P4、P5、P8、P9、P11～P13）：人站哪一格、誰在旁邊、能不能互動、為什麼不能、怎麼走過去全是引擎的，畫面不挑格子、不判相鄰（不變式 1355～1357）。`stores/engine.ts` 的 `people.nearby()` 轉接 npcs 的 `nearbyPeople`（`{ near, folded }`）、`people.messageOptions`／`people.message` 轉接遠端傳訊、`world.approach` 轉接核心的 `approachOf`、`colony.use` 多收 `at`、`quest.talk` 多收 `{ remote }`。**`components/people/NearbyPeople.vue`**（主畫面右欄與手機的「這裡」分頁、家園側欄、車廂、子網、渡口共用）：`near` 每人一列（`PersonRow`：名字、身分小字、親密度與關係標籤；具名的人有「談」「關係」，其他人列 `uses`，有 `block` 的灰掉）；`folded` 預設收起，一行「還有 N 位在附近（現在不能互動）」，展開寫引擎的 `why` 與「走過去」（`grid` 的走路走 `approach.to`）；展開與否記在 localStorage；都空是「附近沒有人。」。人的格子動作走 `lib/peopleView.ts` 的 `PERSON_USE_ROUTES`（`netrun` → `net.use(id, ref)`、`colony` → `colony.use(id, ref)`；其他 `by` 按了說「這件事還沒有畫面。」）。**地圖畫人**：只讀 `gridView().people`，`lib/peopleView.ts` 的 `gridTokens` 把同一格的人合成一個棋子加數字角標、相鄰的加細框（`GridMap` 的 `MapToken.person／count／near`），主角畫在最上面、角標照樣是那一格的人數；點有兩人以上的那一格（或長按）列出那一格的人。`lib/questView.ts` 的 `markerLayout` 多收 `people`，npc 標記蓋在人的格子上；`markersOf` 照 role、quest、node 去重。**家**：人的格子是引擎的 `gridView().people`（`spotIn`、`stepToward` 與換位置的 ticker 拿掉）；**車廂**：`RidePanel` 在 `gridView().kind` 是 `ride` 時畫車廂的格子圖（`worldView.rideCellOf`），可以走；**網內與渡口**：人節點與流竄 AI 畫成人、從「附近的人」交涉快駭與搭話。**關係頁**的「傳訊」（`components/people/MessagePanel.vue`）：傳訊聊天、問近況、約見面與任務話題（`quest.talk` 帶 `remote`），能不能做與原因是引擎的 `messageOptions`。**機庫頁**多一列崑崙器靈訂閱（`components/garage/SpiritSub.vue`，讀 `ownView`／`garageView` 的 `spirit_sub`；欠著或停掉寫「器靈不說話」）。測試：`tests/people/M6-people-ui.test.ts`；`tests/helpers/near.ts` 是舊測試在互動之前站到那個人旁邊的小工具。

**成人場景接引擎**（M2-ui-scene）：`AdultSceneScreen` 與 `components/scene/` 只編排，感載、契合、主動權、預覽、能不能做與原因全是 `features/scene` 的（`stores/engine.ts` 的 `scene` 只轉接）。開場先出確認框（進入或略過；略過直接算結果、紀錄多一份）；一對一的回合，玩家做完一步就呼叫對方的一步；結束後出戰報卡（評價、體悟、關係、餘韻，AI 開著時有整場的正文）；場景進行中引擎不收別的報告，App 也不讓人停在別的全頁。設定的「成人場景的操作」（遊戲分頁）：**精簡版**（預設）由引擎自動接線，畫面只顯示持續效果的條數與大概數值；**完整版**自己選部位（技能、說話、道具要選時，照引擎宣告的選項點卡上的部位）。兩種的規則與數值相同，下一場生效。同步檔位固定「標準」（還沒有開放）；直播的入口在標題列旁（還沒有做任何行動時才開得了，引擎說了算）。「身體的私密描寫」關掉時私密部位的名字收起來換成編號。

**過日子接引擎**（M2-ui-life）：商店、每週帳單、打工、休息與住處（`ShopDialog`、`BillsDialog`、`WorkDialog`、`RestDialog`）只編排，`stores/engine.ts` 的 `trade`、`bills`、`work`、`rest` 只轉接 `features/trade`、`bills`、`work`、`rest`；`lib/lifeView.ts` 只整理與排序（購物車列、拆解的字、帳單分支出與收入、下坡的四格、升階的條件進度），沒有價錢、報酬、回復量的算式。站在店、打工的設施、自己的住處或有床位的設施上，「這裡」列引擎給的項目（`trade.shop:<店>`、`work.shift`、`rest.sleep`、`rest.breath`），點了打開對應的對話框（`#/?dialog=shop&shopId=alian`、`dialog=work`、`dialog=rest`、`dialog=bills`）；有活動進行時入口灰掉，原因是引擎的 `blockOf`。結帳之後買到的進引擎的背包、存檔帶著走。引擎出了 `bill.settle`（跨過週一）App 把帳單打開、`bill.notice`（週日晚上）顯示成通知。價錢的拆解、殺價（每間店每天一次）、結帳都是引擎的；洗錢、AI 的當日優惠、派別人去打工、家園的地圖還沒有開放。

**子網接引擎**（M3-ui-subnet）：`SubnetScreen` 只編排，`stores/engine.ts` 的 `net` 只轉接 `features/netrun`（`netrunView`、`useNode`、`descend`、`logout`）與核心的格子（`gridView`、`gridMove`）；`lib/netrunView.ts` 只整理（格子種類的圖示與顏色、迷霧、巡邏代幣、追蹤度刻度的說明、「這裡」與按 E 的選項、結束後離開這一頁）。地圖畫引擎看過的格子（沒看過的蓋霧、看過但不在視野裡的變暗、處理過的節點打勾、目標加星），巡邏的代幣在 `netrunView.patrols` 說的位置（只畫 `visible` 的）；遭遇節點站不上去，站在旁邊時右欄列開戰與潛行繞過；層的分頁只有目前這一層能選，換層只經由閘門的「往下一層」；登出先跳確認框（委託的那一段寫「會回到進副本之前」）。開戰之後 `App.vue` 換到內海戰鬥，打完回到這一頁；這一趟結束（引擎沒有行程了）離開：委託的那一段回副本頁，其餘回主畫面。自己潛進去的入口是接入點（潛艙店等，`dive`）與迷宮館（M3-ui-dive）；已經在網內時主畫面與工具列變成「回到子網」。舊的 `stores/subnet.ts`、`data/subnet.ts`（藍鯨物流、自己算的巡邏與追蹤度）已刪除，存檔不再帶子網（舊存檔的 `subnet` 欄位讀到就略過）。

**身體接引擎**（M4-ui-body）：角色的「身體」「橋」分頁與診所對話框（`dialogs/character/BodyTab.vue`、`BridgeTab.vue`、`ClinicDialog.vue`、`components/body/`：`QuoteCard`、`SinkPanel`、`DrugPanel`、`MedicalPanel`、`BridgePanel`、`HpBar`、`BodyFigure`）只編排，`stores/engine.ts` 的 `body` 只轉接 `features/cyberware`（`cyberView`、`surgeons`、`installQuote`、`bridgeQuote`、`removeQuote`、`modifyQuote`、`repairQuote`、`lockView`、`crackQuote`）、`medical`（`medicalView`）、`drugs`（`drugView`）、`sink`（`sinkView`、`therapyQuote`）、`lewd`（`bridgeOf`）與核心的 `k.passives`；`lib/bodyView.ts` 只整理（部位的順序與圖標、報價的列、被動效果照來源分組、下限的組成），沒有費用、成本、休養、機率與 DC 的算式（成功率用引擎的 `computeDegree` 逐面判一次）。診所對話框站在帶 `clinic` 的設施上才開得了（`body.clinicGate()`；自己動刀的入口在住處，條件是引擎的）；每一項先寫報價、按確認才送，擋住的原因逐字用引擎的。痛覺編輯器（設計圖的 `tags` 有 `pain_editor`）讓生命值只剩模糊的分段（`HpBar`、`PartyRow`）。示意包的義體、零件、藥在 `data/demo/body.ts`，開新局橋、甲板、義眼已經裝在身上。調校與惡意韌體在 M4-ui-contract 接上引擎（見下）。

**組裝接引擎**（M4-ui-craft）：組裝對話框（`dialogs/CraftDialog.vue`，四個分頁：組裝、換零件、拆解、解剖；`dialogs/craft/` 是各分頁與共用的零件清單、誰來做、結果）、染色對話框、背包的成品詳情（設計圖、每個槽的零件、品質、怪癖、狀態、目錄價；授權書有「學會」）、裝備分頁的曝露度與風格與重量，都只編排。`stores/engine.ts` 的 `craft` 只轉接 `features/craft`（`knownBlueprints`、`makers`、`assemblyPreview`、`assembleDraft`、`salvagePreview`／`salvageDraft`、`swapPreview`／`swapDraft`、`learnDraft`）、核心的 `productOf`、`productPrice`、`slotProblems` 與 `features/enemies` 的 `dissectOptions`／`dissectDraft`；`dye` 轉接 `features/gear` 的 `dyeOf`、`dyeBlock`、`dyeDraft`（價錢與時間讀引擎給的草稿）。難度的每一項、成功率、能不能放進槽、超規、工錢、價錢都是引擎的，不能放的零件灰掉、原因逐字用 `slotProblems` 的那一句；精工的項目由玩家選（讀預覽的 `result.polishable`，送 `polish`）。`lib/craftView.ts` 只整理（名字、色票、數值列、前後對照），沒有規則；舊的 `lib/crafting.ts`、`lib/dye.ts` 已經拿掉。站在帶 `craft` 的設施上，主畫面的「這裡」多一項「組裝」；打贏之後一小時內有東西可以拆，「戰後」多一項「解剖」。示意包的設計圖、零件、怪癖、授權書與三間做的地方（槍店、同人攤、原廠）在 `data/demo/craft.ts`，開新局會做手槍、背包裡有兩張授權書與各種零件。內海 SKIN 的染色引擎還沒有，維持介面自己的純外觀做法。

**成人場景第二版**（M4-ui-scene）：`AdultSceneScreen` 與 `components/scene/` 改接 `Game.sceneBegin`／`sceneStep`／`sceneFinish({ how, direction })`（`stores/engine.ts` 的 `scene.act`／`next`／`finish`／`skip`／`begin`），讀引擎第二版的 `seats`、`pairs`、`circles`、`pace`、`audience`、`PersonView.known`（`SceneView.people.partner` 在單人與多人時不讀，畫面讀 `othersOf(view)`）。確認框的摘要是 `startProblems().summary`（`scene.gate()`；引擎不存開場的設定，`lib/scene/sceneView.ts` 的 `setupOf` 把場景狀態翻回設定的形狀），要不要出確認框問引擎略過那一步會不會被擋下（`scene.skipBlock()`），畫面不數第幾步。多人：主角這一圈每個人一張卡（感載、餘韻、契合與主動權、到了幾次、退出的變暗）、行動要選對象時多一排「對象」（自動＝引擎挑）、別的圈在連接上面一行字（`SceneCircles`）、換圈與叫人過來是行動列的兩個行動；精簡版遇到多人設定時顯示引擎那一句（`scene.simpleNote()`）。單人：沒有對象卡、契合換成節奏、行動是引擎給的那一組。內海的場景（`layer` 是 `net`）套內海皮（`App.vue` 的 `netSkin`）、部位來自化身（角色的內海分頁加 `AvatarEditor`）。結算頁每個對象一列（`debriefOf` 的 `rows`；單人是節奏）。角色的成人分頁加夜課的學習（`NightClassPanel`，`stores/engine.ts` 的 `night` 只轉接 `features/nightclass`）。設定：「AI 開關」加場景的 AI（關、只有進場與收尾、每回合都問，引擎的 `sceneAi`）、「內容篩選」補齊引擎認得的題材（`lib/engineView.ts` 的 `FILTER_ROWS` 與 `FILTER_TAGS`，每一項直接對到 `contentOff`）。**想怎麼發生（選填）**：`DirectionField`（最多 200 字、即時字數、AI 關著灰掉並說明）在略過旁邊、戰鬥結束與戰敗事件各一格，玩家的字原樣送出、不篩選、不提示（`Game.sceneFinish({ direction })`、`finishBattle({ direction })`、`commitNarrated({ direction })`）。示意世界包補了三人的體位、十個夜課技能（五個分支都有）、兩筆共鳴、一個三人場景的事件，臥室多一個「獨處」（單人）的選項。測試在 `tests/scene/M4-ui-scene.test.ts`。

**契約接引擎**（M4-ui-contract）：契約面板（`dialogs/ContractDialog.vue`，內容在 `components/contract/BoundPanel.vue` 與 `HolderPanel.vue`）、掃橋對話框、橋分頁與診所的調校、惡意韌體、請教與上課，全部只編排，`stores/engine.ts` 的 `contract`、`malware`、`tuning`、`lure`、`training` 只轉接 `features/contract`（`boundView`、`chooseDraft`、`arriveDraft`、`completeDraft`、`askOrderDraft`、`payoffQuote`／`payoffDraft`、`coverMarkDraft`、`holderEvents`、`holderContractView`、`triggerDraft`、`adjustDraft`、`releaseDraft`）、`malware`（`malwareView`、`cleanDraft`）、`tuning`（`bridgeView`、`tuningList`、`installDraft`／`removeDraft`、`quietDraft`、`tuningHere`）、`lure`（`lureView`）、`abilities`（`teachOptions`、`lessonDraft`）與 `cyberware` 的 `cyberView`；`lib/contractView.ts` 只整理（倒數的字樣、規矩一行、佇列每一條的列、逾期處置的字、掃橋讀到的人整理成列），沒有 DC、成功率、價錢、能不能做的算式。主角是契約人：工具列的「契約」鈕在 `boundView` 有東西（或持有別人的契約）時才出現；契約寫了什麼（種類、持約人、債或期限、紙上勾的指令、規矩、滿意、光紋）、佇列每一條（種類、倒數、逾期會怎樣；已經逾期的紅色並寫引擎記的處置）、照做與抗拒（抗拒旁是引擎的 DC 與成功率）、「到了，去做」與「做完了」、主動要一條、還清與先談價（價錢與資格是引擎的）；人在指令指定的地方時，主畫面「這裡」多一項「去做：〈指令〉」（`arriveBlock` 成立才列）；每天或每週送達的指令是一則通知（`freshEffects` 認 `contract.order`，主動要的不算）。主角是持約人：名冊卡與說話頁多一顆「契約」；事件頁（五種事能不能做與引擎的原因、他可能抗命的 DC 與成功率、紙上劃掉的標出來；觸發之後那一份報告顯示在下面，他抗命時就是 `contract.refuse`）、契約頁（來歷、債、橋參數、親密度與忠誠、**身上被裝了什麼**、能調的每一項各自的控制與擋住的原因、解約要先確認）。掃橋：`ScanDialog` 多一塊「讀到你身上的」（`scanView.person`：義體件數、強度夠時逐件與處置如「會被鎖住 24 小時」、沉溺讀到多少與有沒有被看穿、契約的持約人與級別，被遮住時引擎不給就不列）。成人分頁列出找過主角的流竄 AI（順著、拒絕、問過幾次，「牠的事」四格揭開幾格，沒揭開的寫問號）；蠱惑事件走原本的事件視窗。橋分頁最下面與診所的「調校」「清除韌體」分頁用同一組元件：`components/body/TuningPanel.vue`（槽、裝著什麼、裝不穩、鎖、能裝的清單、橋參數的來源、靜室）與 `MalwarePanel.vue`（階段、效果、清除的每一條路與 DC、成功率、價錢）。請教：NPC 互動選單的「請教」（引擎 `interactions` 的 `handoff`）換成 `components/TeachPanel.vue`（能學的基本功、三種付法與原因、上課進度），站在教課的設施上主畫面「這裡」多一項「上課」（`dialogs/LessonDialog.vue`）。新局畫面的「世界」步驟多「開局的契約」：一般、契約人開局（`demoBoundChanges`：欠伊甸園 C$24,000 的債務契約、佇列三條）、持約人開局（`demoHolderChanges`：買下阿音的債）；`stores/engine.ts` 的 `newGame({ start })` 在建角那份報告後面接示意包給的變更。示意包 `data/demo/contract.ts` 多了三件指令事件、流竄 AI 與兩件蠱惑事件（登入、長休）、牠的吻、調校靜水（兩筆被動效果加 `no_full_sync`，照 0019 P65）與聚光、可以請教的老何（槍械 6 級），`world.ts` 的診所多 `tuning`、`craft.ts` 的槍店多 `teach`。舊的 `data/contracts.ts`（假的持約人與範例）已刪，存檔不再帶 `contracts`（舊存檔的欄位讀到就略過）；「靜水」「每回合感載自然消退加倍」的舊文字（`data/profile.ts`、`data/items2.ts`）改成「每回合感載消退 +2 點」。測試在 `tests/contract/M4-ui-contract.test.ts`。

**簾後館接引擎**（M4-ui-curtain）：簾後館對話框（`dialogs/CurtainDialog.vue`：面談或會員頁、口味單、報名、帳與母帶）、一趟裡的面板（`components/curtain/CurtainPanel.vue`、`HeatBar.vue`、`CurtainRoom.vue`；子網頁在簾後館的一趟裡換上它）、落幕（`FallPanel.vue`：補演的確認可以喊停、之後三條路）、結算卡（`ResultCard.vue`，併進離開結算 `EndCard`）只編排，`stores/engine.ts` 的 `curtain` 只轉接 `features/curtain`（`memberView`、`interviewDraft`、`tasteOptions`／`tasteDraft`、`nightPool`、`enterQuote`／`enterBlocks`／`enterDraft`、`curtainView`、`useCurtain`、`orderChoices`、`restDraft`、`encoreDraft`、`fallView`、`replayDraft`、`callOffDraft`、`settleDraft({ how })`、`payTabDraft`、`buybackDraft`、`doorBlock`）與 `enemies` 的 `unitFormView`；`lib/curtainView.ts` 只整理（場熱刻度、這裡的選項、口味單分組、結算欄位），沒有場熱、打賞、DC、價錢、能不能做的算式。遭遇的開戰與潛行繞過仍讀 `netrunView`。入口在潛入頁的「簾後館」一段；落幕之後引擎有等著處理的一筆時 App 會自動打開簾後館對話框。戰鬥的敵人名牌讀 `unitFormView`（引擎沒有「敵人現在鎖定誰」，暫時一律照主角）。示意包：`data/demo/curtain.ts`（簾口設施與去處、兩個夜、雙形象的敵人與層主、三張表、落幕事件）。測試：`tests/curtain/M4-ui-curtain.test.ts`。

## 世界編輯器接引擎（M7-ui-editor，2026-12-04）

`screens/WorldEditorScreen.vue` 只編排，資料與草稿在 `stores/editor.ts`，元件在 `components/editor/`。引擎的 `studio`（`engine/src/studio/schema`、`world`）全是純函式，從 `@engine/src` 根匯入；欄位表是 `@engine/data/schemas` 的 `FIELD_TABLES`，世界是 `[RULES_PACK, BASE_PACK]` 加正在編的那一個玩家包（預設 id `mine`；存在瀏覽器，見文末「世界包存在瀏覽器」）。

- **頁簽與種類**：一級內容／匯入與匯出。種類由清單頂端的 `KindPicker` 選（v0.1.9 E2b）：常用的列出來、其餘收在「進階」（`kindRows`，照欄位表的 `tier`）。沒有欄位表的種類（D9「之後」）只給 JSON 檢視，不能存、不能新增。
- **清單**：`listEntries`，一次 50 筆，「載入更多」再加一批，自己包裡的在最前；上面的格子篩這份清單（`listQuery`）、下拉切「全部／只看這個世界包／只看有錯的」；有分組欄位（`groupable`）才給「依區／勢力／等級」。
- **編輯區**：表單照 `formModel` 畫（v0.1.9 E2b）：`FieldGroup` 是一格物件（先看到引擎 `splitFields` 說要攤開的，其餘收在「更多欄位」；最外層也是它），`FieldRow` 是一格，`ItemList` 一串（欄位多的一筆一張卡）、`MapList` 名字對到一個值、`EffectList` 一串效果、`CondList` 條件（種類由 `lib/condKinds.ts` 交給引擎排）、`CheckRow` 檢定、`RefInput` 引用、`PlainInput` 一個值或一串；讀不懂的用 `JsonBox`（給 `path` 就會告訴 store 寫壞了、不能存）。表單包在 `FormHints` 裡：「?」不佔 Tab，F1 看說明（`lib/formHints.ts`）。收合、標題與重點的算法在 `lib/formShow.ts`；換一筆靠 `ed.opened` 當 key 重來。JSON 分頁打字能解析就換草稿，不能解析記原因、不動草稿。「存下來」（Ctrl+S）是 `saveSoon`：先寫進包、馬上提示，整組檢查下一拍才跑，有錯就帶到第一個錯的那一格；「還原」回到上一次存的樣子；「複製一份」`copyEntry`；「新增」`newEntry`。打字時用 `checkEntryQuick`（欄位表與年齡）。
- **換掉還沒存的一筆先問**（v0.1.9 E1）：問在 store 的換筆動作裡（`guard`；select、setKind、setCategory、add、copy、placeDesign、open、create、commitImport），元件直接叫就好；確認框只有畫面層的 `UnsavedConfirm host` 一個。跳到某一格叫 `goField(path)`，畫面照 `data-path` 找那一格。
- **右欄**（桌機平常收著，標題列的「檢查」打開）：「檢查」分這一件與這個世界包的其他地方（改到一半是即時檢查，存下來之後是試載入的結果）；「用在哪」是 `usageOf`（讀什麼、寫什麼、它引用的、誰引用我、later、feed、讀了卻沒人寫的旗標），編輯到一半的樣子也算進去；「差異」是草稿和內建（前面的版本）逐欄比（`diffEntries`），每一欄可以單獨還原（`revertField`），也能整筆還原成內建（`dropEntry`）。
- **⌘K**（Ctrl+K）：`searchWorld`，Enter 或點一筆跳過去（會換大類與種類）。
- **手機**：窄螢幕（720px 以下）三欄改成「清單／編輯／檢查」三個頁簽；整頁一個畫面高，各欄自己捲。
- 測試：`tests/editor/M7-ui-editor.test.ts`（用真的基本世界與欄位表；畫面用伺服器端渲染看 HTML）。舊的假欄位表 `lib/schemas.ts`、`lib/worldCheck.ts`、`data/editor.ts`、`components/SchemaForm.vue` 已刪。

## 發文的後果與閒話（M7-post-ui，2026-12-04）

`dialogs/SocialDialog.vue`、`RelationsDialog.vue` 只編排；`stores/engine.ts` 的 `social.preview／post` 收 `{ blur, take }`、`social.take(ref, blur)` 問判讀 `post_take`（打碼、AI 或這個判讀關著、沒有被提到的人與勢力、AI 沒成都是 null，不發別的請求）、`buzz.view(q)` 轉接核心的 `buzzView`。社群對話框：打碼開關、預覽的「後果」（每一列、數字的來源、原諒、閒話那一句）、判讀中先顯示固定表並擋發文（序號防舊回答蓋新的）、抬頭「城裡在傳你的事」；人物卡與敵對值那一列「最近在傳」；設定的 AI 開關多 `post_take`。玩家只選打碼，不選語氣。測試：`tests/social/M7-post-ui.test.ts`。

## 還沒做（第五版）

- 戰鬥其餘的主動技能、機甲的部位與開艙、載具叫來當掩體、其他三種無人機；輿論戰其餘的對手與城市事件、公信力。
- 委託其餘十二型、中型與大型的 2a／2b 階段、附帶條件與報酬公式、詞條、踩點開出來的路。
- 機甲武器與零件的買賣；另外三處住處、買斷與假身分；商店的長期折扣；染色接上 AI 的外觀描述。
- 紀錄的逐樓回退要等引擎存每一樓的快照。

## M2 介面修正批（2026-11-23）

- **佇列**：`stores/engine.ts` 的 `commitDrafts` 只在「同一個動作的前一份已提交、後面那份被擋」時才留草稿（計程車的抵達，放行時照當下狀態重做）；整個動作被擋下的不留。開新局、讀檔、回退、undo、重來戰鬥、回到階段開始都清空。
- **全域換頁**：`App.vue` 看 `inBattle` 與等著選的戰敗，不在戰鬥相關頁面就換到 `/combat`；帳單與通知看 store 的 `feed`（這一步提交新產生的報告），不靠報告 id。
- **讀引擎**：小隊（`partyRows`）、狀態列的敵對值（`hostilityTop`）、中間人的店的人情、召集的人數上限（`fixer.crewRules`）、互動列的 `note`、勢力人情的名字；主畫面「休息」開休息對話框、臥室睡一覺走 `rest.sleep`。設定的快速移動與名冊會死經 `rulesFromUi` 交給引擎。

## M3 介面修正批（2026-11-24）

- **內海戰鬥結束回哪頁**：`useBattle.leave()` 在 `/netcombat` 時用 `lib/netrunView.ts` 的 `netBattleLeaveTo` 照引擎的狀態決定：行程還在回子網；行程沒了而副本還在或手上有委託回 `/commission`；其餘主畫面（全員拔線、接受戰敗、回到階段開始都不再落在空的子網頁）。戰敗等三選一時內海戰鬥頁藏「← 主畫面」。
- **子網離開結算**：`leaveSettlement` 先換完頁才打開「去處」對話框；登出確認抽成 `logoutFlow`（按登出只開框、取消不送、確認才送），兩個都有真的走一遍的測試。
- **這一趟的帳**：store 的 `runMemo`、`lastEnd`、`netStageMemo` 在開新局、讀檔、回退、undo、重來戰鬥、回到階段開始時清掉並重抄引擎現在的行程；行程沒了又沒有結束報告收走時也清。
- **內海分頁**：潛入中整頁鎖只套甲板、構裝、腳本；SKIN 用引擎 `deckView().skins[].block`（`skinBlock`）。
- **說明文字**：不再寫死「1 分鐘」「甲板等級 ＋1」「七天內」「不限」這些會被資料蓋掉的數字；追蹤度三道刻度的說明照 NETRUNNING 第 5 節，內海戰鬥與子網頁同一份。副本頁讀檔後沒有「這一段拿到的東西」的記錄時只寫追蹤度，不寫「沒有帶東西出來」。
- 測試：`tests/commission/M3-fix-ui.test.ts`（新）；`netFixtures.ts` 是委託內海面測試共用的假資料與開局。沒有 DOM 環境，「點」是呼叫 `useBattle` 與 lib 的流程函式。

## M4 介面待辦（「二十之二」乙欄，2026-11-25）

- **人物詳情**（`TalkDialog`）：認識之後左欄多「你怎麼叫他／他怎麼叫你」兩格（引擎的 `callNamesDraft`，上限 `CALL_MAX`）；送禮多「附一句話」（`note`，上限 `GIFT_NOTE_MAX`）；化身分頁（`scene/AvatarEditor`）多外觀描述（`avatar.text`，上限 `AVATAR_TEXT_MAX`）。玩家寫的字原樣送出，不篩選、不提示。
- **請教**：拿掉 `peopleView.UNOPENED_ACTIONS` 灰掉的「請教」，`npc_consult` 的 handoff 打開 `TeachPanel`；handoff 帶 `also: ['abilities.tutorOptions']` 時同一頁多列向 NPC 學工藝的課（`training.tutorOptions`／`tutorLesson`）。
- **診所與修理構裝**：主畫面與家園開診所之前先問 `body.clinicGate()`（開不了就灰掉並寫原因）；站在有 `repair_construct` 的設施上，引擎在格子上列「修理構裝」，打開新的 `RepairDialog`（主角與隊上的隊友一人一段：`repair.crew`／`block`／`fix`；格子那一項能不能按問 `repair.entryBlock`；現實收現金、網內付帳戶）。
- **背包**：藥的詳情多「使用」（`drugView.usable`、`useDraft`）。
- **成人場景**：行動列列出 `once`、`dress`（`once` 的選項 id 由 `lib/scene/sceneView.ts` 的 `onceInput` 拆成輸入），並列出 `SceneOptions.inserted`（視窗插進來的選項）。
- **組裝的動手人**：組裝、換零件、拆解、解剖多「動手的人」（`craft/CrewPicker`，主角與隊友，送引擎的 `by`）。
- **讀引擎**：沒有橋的說明改讀 `NO_BRIDGE_NOTE`；藥泵圖示 `pump` 進 `data/combatIcons.ts`。
- 測試：`tests/followups/M4-ui-followups.test.ts`。

## M4 收尾修正批・介面（2026-11-26）

依據 dev/work/M4-fix-ui.md、dev/reviews/2026-11-26-M4-ui.md、dev/work/M4-closing-notes.md。元件只編排；規則一律問引擎。

- **世界：只有正式（0cy 之後）**（UI-formal-load）：開新局預設載正式基本世界（`src/data/formal.ts`：規則包加 `engine/packs/base/pack.json`，約 3.5 MB、4700 筆，打包成單獨一塊 `formal-world`）；原本的「示意世界」（核心包加 `src/data/demo`）已整個刪掉（0cy）。`stores/engine.ts` 的 `worldKind`／`pickWorld(kind)`／`releaseWorld()`：開新局畫面選了世界就先換引擎（建角的選項讀現在的引擎），離開畫面沒開局就換回原本那一局；`newGame({ world })` 失敗時原樣換回。存檔記著世界（`BundleMeta.world`）；沒有這欄的舊存檔與記著示意世界的存檔一律拒絕載入（`lib/engineSave.ts` 的 `worldRetiredWhy`，由 `stores/saves.ts` 的 `loadRaw` 擋下，原因寫「示意世界已經退役」；只看世界欄，不看存檔內容），現在的局不動。正式世界的開局住哪、站在哪由引擎決定（M7-small-16：建角提交時 home 照出身的 `residence` 換家、放到那一處的街區；介面原本接的 `formalStartFeature` 拿掉了）；出身的白給（`kit_free`）與建議組合（`suggested`）是正式 origin 自己的。`WorldKind` 只有 `formal`；`lib/worldDefault.ts` 與 `VITE_WORLD_DEFAULT` 已刪；`newGame({ testContent })` 的引擎是「核心包加測試自帶內容」，只給測試用。編輯器的「內建」是規則包加正式基本世界。
- **存檔跨世界、建角的出身讀引擎、B043**（UI-formal-2）：存到已有存檔、而且 `meta.world` 不同的手動格，先出現 `components/SaveClashNote.vue`（寫兩邊的世界、「再想想」「覆蓋」），確認了才 `saveTo`；兩邊比不比得出來問 `stores/saves.ts` 的 `worldClash(i)`（空格、讀不出來的格子不提醒），存檔對話框與設定的存檔分頁共用。建角「出身」那一步的名稱、說明、身分、住處、白給、建議組合都讀引擎現在的 origin（`lib/originCard.ts`，只排版），`src/data/creation.ts` 不再有 `ORIGINS`；`NewGameScreen` 的屬性、基本功、出身、特質清單改成跟著 `e.worldKind` 重讀（原本在 setup 只讀一次，換世界不會跟著換）。`engine/tests/smoke/m5-layers.test.ts` 的 B043 允許清單多了 `@engine/packs/base/pack.json`，只給 `src/data/formal.ts`。正式包已能整包載入，測試直接讀 `src/data/formal.ts`（原本的 `tests/helpers/formalPatched.ts` 已刪）。
- **存檔放 IndexedDB**（0ke-S，原本放 localStorage）：`lib/saveStore.ts`，資料庫 `cpp-saves`、一個 store、一份存檔一筆（key：`slot-0..2` 手動、`auto-0..1` 自動、`quick` 快速、`current` 最近一局），存檔文字原樣放進去、不再包第二層 JSON；寫入一次一個交易（自動存檔輪替兩格同進同退）。沒有 IndexedDB 或測試時退回記憶體（`setSaveStorage` 換掉）。舊版放在 localStorage 的四個鍵（`cpp-engine-saves-v1`、`-autosaves-v1`、`-quicksave-v1`、`-current-v1`）第一次啟動時搬進來（`migrateLegacy`），搬成功才刪舊鍵；壞掉的舊鍵不搬也不刪。`stores/saves.ts` 的寫入全是非同步：寫成功了才改記憶體裡的格子，寫失敗回傳原因（手動、快速、自動、刪除都一樣），格子維持原樣，畫面跳警告；啟動時讀完才 `ready`（`whenReady`），標題與讀檔對話框在這之前顯示「讀取存檔中…」，清圖（`pruneImages`）也等它。自動存檔與快速存檔都有刪除鈕。頁面關掉或轉到背景（`pagehide`、`visibilitychange`）照樣送出「最近一局」的寫入，最壞丟最後幾步。
- **示意模式**（0cy 已刪）：開新局的示意模式開關、契約開局、簾後館的邀請函、拍賣行常客的交情、開好的家、機甲示範戰鬥等示意捷徑與 store 的 `DemoOpts`／`demoMode`／`startDemo` 都拿掉了，不在正式世界重做（使用者 2026-12-11）。測試要這些情境時用 `ui/tests/helpers` 的自足夾具。
- **斷線靜修**是進行中的活動：`components/body/RetreatPanel.vue`（待下去、提早離開；主畫面中欄與沉溺面板都有）。
- **角色的成人分頁與角色卡**：傾向（橋參數只在「橋」分頁一份，0ll-a）、性經歷、豔名、體悟全讀引擎（`adult`、`night`、`bridgeParams`、`partyRows`）；沒有介面自己的公式。
- **建角**：第 6、9 步買得到什麼、出身的建議組合、外觀裡推出來的三樣都是引擎的 `creationCatalog`、`suggestedKit`、`creationLook`（示意包把 `look`、`style`、`suggested` 寫在設計圖、物品與出身自己的欄位上）。
- **拍賣**：廳裡有「自動跟到 C$___」（`bidDraft({ auto: { max } })`）；結算頁讀引擎的 `auctionSummary`；進行中其他入口灰掉（引擎的 `blockOf`）。
- **契約**：了結的逾期那一條的處置讀 `OrderView.outcome`、「走過去」讀 `goto`；契約人面板在手機版指令佇列排第一。
- **寫法指令**：不在瀏覽器擋字數（沒有 `maxlength`）；超過上限字數變紅、照樣送出，由引擎截斷並提醒（上限是引擎的 `DIRECTION_MAX`）。玩家寫的字原樣送出。
- **其他讀引擎**：名字表（`statName`、`modName`、`partTypeName`）、`coveredSlots`、SKIN 染色（`dyeDraft` 收 SKIN id，拿掉 `where: 'net'` 舊做法）、鎖定目標的名牌（`lockedTarget`）、痛覺編輯器的模糊（衍生數值 `hp_blur`）、未登錄零件（`pendingView`、`Game.unregPaused`）、帳與母帶（`accountView`）。
- 測試：`tests/fix/M4-fix-ui.test.ts`（新）；寫法指令的行為測試在 `tests/after/M2-ui-battle-after.test.ts`。

## 家園接引擎（M5-ui-home，2026-12-02）

家園頁（`screens/HomeScreen.vue`，加 `components/home/` 的 `HomeHead`、`HomeStats`、`RoomsPanel`、`FurniturePanel`、`PeoplePanel`、`BasesPanel`、`StashPanel`）只編排：`stores/engine.ts` 的 `home` 轉接 `features/home`（`homeView`、`listings`、住處的買賣升改、`placeCheck`／`place`／`move`／`rotate`／`pickUp`、`roomsView`／`setRoomUse`、`comfortView`、`stashView`／`stashPut`／`stashTake`／`stashCash`、`hereUses`、`peopleView`、請人與家務與訪客的機率與動作、`visitChance`、`enter`／`exit`）與核心的 `gridView`／`gridMove`；舊的 `stores/home.ts`、`data/home.ts` 與 `lib/home.ts` 裡的規則（擺放檢查、用途、舒適度、儲物、價格、路徑相對檢查）都拿掉了。
- `lib/home.ts` 只有幾何小函式（房間的格子、房名的位置、人的標記站哪一格與怎麼走過去：是動畫，不寫回引擎）；`lib/homeView.ts` 是整理（格子種類換樣式、入口 id 換畫面、舒適度拆解與一段的效果寫成字、機率寫成百分比）。
- 地圖：走進家的地圖（`home.enter`，主畫面「這裡」的「回家」）之後畫引擎的 gridView；不在家裡時畫版面的原樣（`home.layout`），擺設不用站在家裡。擺設時游標下的預覽每移一格問一次 `placeCheck`：綠的放得下，紅的直接寫引擎的原因。
- （0cy 已刪）示意包的家園夾具與開新局選項「開好的家」；家園畫面測試用 `ui/tests/helpers/cy2b2-home.ts`。
- 測試：`tests/home/M5-ui-home.test.ts`。


**AI 的判讀與文字槽接畫面**（M5-ai-media 畫面那一半）：`stores/engine.ts` 的 `ai` 只包 `Game.readIntent`／`fillTexts`／`textsIdle` 與引擎的 `intentOn`／`textOn`（`aiTick` 讓設定改了之後畫面重算）；AI 的結果只換成字與選項，退路、驗證、數字都是引擎的。紀錄列（`log`、`people.talkLog`）略過 `text.fill` 這種背景填字的系統報告。時段直播的開播表單（`SlotForm`）描述有字且 `live_plan` 開著時，按「開播」先判讀、顯示判出的標籤與方向（可以改）、再「確認開播」；剪片（`useCutDraft` 的 `story`、`CutTab`）多一格選填的「你想怎麼講這個故事」，`cut_angle` 判出的角度標成選中；輿論戰按「結束回合」先 `opinion.foePlan()`（`pr_move`，AI 沒成就是沒有計畫）再 `endTurn(reserve, plan)`，右欄 `OpSide` 顯示對手的一句說法 `foe.line`；社群的貼文列出 `remarks`，動態牆與拍賣目錄打開時各自請引擎補 `feed_text`、`auction_cert`；直播的疊層（`LiveLayer`）每份報告之後補 `stream_chat`，有 `session.chat` 就用它當彈幕、沒有用預寫的句子池。設定的「AI 開關」分頁逐列列出判讀與文字槽（`lib/aiSwitches.ts`；有舊背景開關的三槽，背景開關與該槽開關兩邊都開才算開）；設定存在 `aiIntents`、`aiTexts`（和 AI 工坊的 `aiRecord` 三項對到引擎的 `bg_*`）。

## 直播接三個館與簾後館檔期榜（M5-live-houses、M5-curtain-board 畫面那一半，2026-12-02）

- 子網頁（`SubnetScreen`）放直播頂列與開播入口（宿主是 `netrun` 時）；迷宮館與簾後館的條件句在 `LiveGo` 小卡（`lib/liveView.ts` 的 `houseLines`、`houseName` 只排字，數字是引擎 `house` 的欄位）；頂列有館的小標，內場直播的打賞格寫「算在館方的打賞裡」。
- 簾後館面板（`HeatBar`）多內場直播那一行，結算卡（`ResultCard`）多「內場直播 ×N」與「拿到一段內場帶」。
- 素材：`MaterialLine` 的「館方授權」小標、`PublishPane` 上架先選「只上內場／過限幅上萬華鏡」（預覽與上架都帶 `via`）。
- 成人時段直播：`LiveDialog` 的「開始表演」（`slotScene`）→ 單人場景 → 回主畫面（`MainScreen` 自動開直播對話框）→ 收播。
- 簾後館對話框的「檔期榜」分頁（`components/curtain/BoardPanel.vue`，讀 `boardView`；有會員證且沒停權才有）。
- 測試：`tests/live/M5-ui-live-houses.test.ts`、`tests/curtain/M5-ui-curtain-board.test.ts`；共用假資料 `tests/helpers/curtainWorld.ts`、`mazeWorld.ts`、`giveLive.ts`。

## 機甲整備接引擎（M6-ui-garage，2026-12-03）

機甲整備對話框（`dialogs/MechDialog.vue`，三頁：機庫、備援路線、出發前；元件在 `components/garage/`：`MechList`、`HullFigure`、`SlotsPanel`、`RepairPanel`、`ChangePanel`、`RoutesPanel`、`StartSummary`）只編排：`stores/engine.ts` 的 `garage` 轉接 `features/mech` 的 `ownView`、`garageView`、`repairQuote`、`overhaulQuote`、`upgradeQuote`、`reframeQuote`、`routeOffers` 與各動作（`repairDraft`、`overhaulDraft`、`refitDraft`、`upgradeDraft`、`reframeDraft`、`patchDraft`、`garageDraft`、`takeDraft`、`stowDraft`、`unstowDraft`、`buyDraft`、`rebootDraft`）；`lib/garageView.ts` 只排字與畫耐久條的寬度，沒有修理費、耐久上限、回合數、成功率的算式。
- 換裝的預覽：`garage.refitPreview` 把引擎做好的換裝報告套在一份存檔複本上，再問 `garageView`，所以耐久上限、持續、回灌、輔助效果都是引擎算的；換不上去的零件灰掉，原因是引擎的 `refitBlock`。
- 帳單：`BillsDialog` 的 `mech_upkeep:<id>` 那一行多「欠了 N 週」（`garage.owedOf`）；一行的名字（夥伴寫人名）與式子是引擎 `BillLine` 的。
- 載具（`GarageDialog` 與 `data/vehicles.ts`）還沒有搬進引擎：買車與被打爛的修理維持介面自己的舊算法（見工單 M6-ui-garage 的回報）；舊的 `data/garage.ts`（機甲假資料）與 `game.mech` 已拿掉。
- （0cy 已刪）示意模式的開局選項「開局給一具機甲」與示意包 `data/demo/mech.ts`。
- 測試：`tests/garage/M6-ui-garage.test.ts`。

## 任務線的畫面（M6-ui-quest，2026-12-03）

任務線的畫面都只編排：`stores/engine.ts` 的 `quest` 轉接 `features/quest` 的 `questMarkers`、`questLog`、`boardPosts`、`windowView`、`introView`、`openNode`（經活動 `quest` 的 `game.launch`）、`actNode`、`leaveNode`、`acceptIntro`、`skipIntro`、`acceptPost`、`talkQuest`、`knockDoor`，加上 gear 的 `dressView`（穿著鎖）；標記的狀態與順序、能不能做與原因、檢定的難度與成功率、結算的字都是引擎的，畫面不判斷。

- **地圖標記**：引擎的標記只有區塊層級的 `where`（街區、設施標記，沒有格子座標），所以 store 的 `quest.markerSet()` 問引擎的 `questMarkers`（不指定設施一次、這塊街區的每個設施標記各一次），`lib/questView.ts` 的 `markerLayout` 照 `where.facility` 對到設施的格子（牆報貼文對到設施種類帶 `board` 的那一格），`GridMap` 只畫 `CellView.quest`（圖示、數字角標、紅）。沒有格子的（人、整個街區、流竄 AI 的門）畫在地圖上方的一條。圖示：開啟點是朝上的三角（`!`）、回報點是圓（`?`），緊急換 `--danger`；任務圖示蓋過設施、出口的圖標。長按（450ms，`GridMap` 的 `press`）或同一格好幾條線時點一下，彈出 `components/quest/QuestCellPopover.vue`：任務清單（開頭在前、回報在後、新的在上，引擎給的順序）加被蓋住的設施與出口名；右欄多一區「任務」，同樣點得到。
- **「這裡」的項目**：站在設施上，引擎的 `grid.here.uses` 會列「任務：…」（`quest.open:<線>:<點>`）、「看牆報」（`quest.board`）、「敲門」；`MainScreen.runUse` 經 `quest.useOf` 辨認，開視窗、開牆報或敲門。
- **任務視窗**（`dialogs/QuestDialog.vue`，掛在 `DialogHost`，和事件視窗一樣引擎有開著的就自動打開）：任務點的視窗（標題、地名、正文、選項灰掉帶原因、檢定的基本功與難度與成功率、「先放著」）、街區開頭那一幕（接下來／現在不管）、開出去的玩法進行中的「等待中」（只留角落一張不吃點擊的小卡，不蓋住畫面）、結算之後的結果卡、傳奇終幕的一句預告、任務點 `dress` 的穿著鎖（「這一點要你穿著……」）。結算與擲骰的字從報告的拍子（`quest.node`、`quest.end`、`quest.roll`）撈，記在 store 的 `questResult`、`questRoll`。
- **日誌**（備忘錄的「任務」頁籤，`components/quest/QuestJournal.vue`）：依線分組、進行中／已完成／已停住三段；紅點是引擎的 `new` 加畫面端的「看過」（引擎沒有把日誌條目標成看過的入口，`seen` 只能在畫面端記：以進度簽名存在 store 裡，不隨存檔走）；失效的進度（`state.ext.quest.orphans`，引擎沒有視圖，用 `readStore` 讀）放最下面標「已失效」。
- **牆報板**（`dialogs/BoardDialog.vue`，對話框名 `board`）：任務、委託兩欄合在一張（線索欄 2026-12-04 拿掉，裁決 14）。任務的「接」是 `acceptPost`；委託是這一區中間人的案子（引擎的 `board`），「接」打開中間人的店（接案要選付法）。
- **對話選單**：`TalkDialog` 的互動清單裡 `npc_topic` 的列（話題 id `quest:<線>`）顯示引擎的名字「談那件事」，灰掉的帶引擎的原因，按「談」呼叫 `quest.talk`。
- （0cy 已刪）**示意線**：`data/demo/quest.ts` 的三條示意任務線與開新局的選項「示意任務線」；任務畫面測試用 `ui/tests/helpers/cy2d-quest-lane.ts` 的小任務線。
- 測試：`tests/quest/M6-ui-quest.test.ts`。

## 要地、任務區域與固定子網接引擎（M6-ui-sites，2026-12-03）

地點畫面（`screens/SiteScreen.vue`，路徑 `#/site`；要地與任務區域共用，`lib/siteView.ts` 只整理）取代舊的地下城（`DungeonScreen`、`lib/dungeon.ts`、`data/dungeon.ts` 的亂數洗牌都拿掉，`stores/game.ts` 沒有 `dungeonSeed` 了，舊存檔帶這一欄直接略過）。`stores/engine.ts` 的 `sites` 只轉接 `features/sites`（`siteView`、`areaView`、`siteEntries`、`sitesFeature.useHere`）與核心的格子與 `questMarkers`；看得到哪幾格、陷阱的 DC、藏貨的結果、重擺的位置、任務標記的位置都是引擎的。
- **進去與出來**：街上設施的「這裡」照引擎的 `usesOf` 列「進入<要地>：<入口>」「進入<區名>」（要旗標的入口灰掉、原因是引擎的），點了走 `sites.use`；引擎開了活動 `site`，`App.vue` 換到 `#/site`；離開或被丟出來（`placeOf` 沒了）地點畫面回主畫面。
- **標頭**：地點名、等級、第幾層／共幾層、層名；任務區域再加光線（暗不暗、你有沒有光）、看得多遠（`areaView.sight`）、刷新的方式與還沒處理的遭遇與藏貨數。沒有「開燈／關燈」（W105：有光就亮，頭燈是帶 `light` 標籤的物品）。換層是走上樓梯那一格，引擎換圖，層的分頁只有目前這一層能選。
- **格子**：`gridView` 的格子加 `lib/siteView.ts` 的圖示；四種新格子 `lurk`（遭遇）、`snare`（陷阱）、`cache`（藏貨）、`rest_spot`（安全點）借用現有的通用圖標（遭遇的傷害類型、電磁、貨物、旅館），專屬的圖還沒畫；處理過了（`used`）的格子淡掉打勾。
- **右欄**：「這裡」是引擎在這一格列的項目（離開、前往、翻找、短休、任務），E 做預設的那一個；紀錄列進出、換層、陷阱、藏貨、短休的報告，陷阱的檢定那一拍（`grid.roll`）的字接在後面。
- **任務標記**：地點畫面與固定子網的子網頁照 `questMarkers`（`place` 帶 `site`／`area`／`net` 與 `floor`）標：有 `where.marker` 標在那一格，沒有標在這一層掃描順序第一個 `E`；任務圖示蓋過格子原本的圖示（UI 3.1 節）。
- **固定子網**：子網頁標頭讀 `netrunView.fixed`（名字、第幾張／共幾張，在路線上寫「路上（還剩幾層）」）；沉溺區（`pressure: 'sink'`）換成每個人一條沉溺條（超過 100 寫「100＋N」）與拔線 DC；登出區多寫拔線要過的 DC 與擋住的原因（`unplug`）。
- **示意包**（`data/demo/sites.ts`）（0cy：示意包已刪，以下是當時的紀錄）：垃圾滑道（三層、黑、離開後重擺：三種遭遇、兩種陷阱、兩種藏貨，用示意包已有的敵人與物品）、四號塔的設備層（兩層的要地，兩個入口：電梯井要旗標、維修口不用）、舊機房（兩層的固定子網與它的潛網點）。頭燈 `it_5e3de4` 在 `data/demo/life.ts` 補了 `light` 標籤。測試：`tests/sites/M6-ui-sites.test.ts`。

## M6 收尾修正批・己【先】（2026-12-04）

只動 `ui/`；規則仍在引擎，下面是這一批改了什麼、留下什麼。測試：`tests/fixui/M6-fix-ui-first.test.ts`（示意包去重、被打爛的街車、小麥的「朋友」、關係標籤下拉、夥伴穿著），其餘跟著各自元件（`tests/quest`、`tests/battle`、`tests/people`）。
- **M6-ui-people 的 8 條紅（審查 M2）**：根因確認是引擎的 npc_life 補推多天時重複 `roster.leave`（審查 M1），不是畫面。確認方法：把 `engine/src/features/npcs/life.ts` 換回修正前（5c9abb4 之前）的版本、其餘不動，同一份 `M6-ui-people.test.ts` 重跑，剛好 8 條紅（1 條 `npc_ray 不在名冊上`，7 條 SSR 看到空畫面）；`useGame()` 與引擎在一次推進跨過兩個以上的 NPC 日子時整份報告被拒（`ChangeError`），元件的 setup 丟錯、狀態停在半套，畫面就是空的。修正之後 28 條全綠。斷言改強：打工要看得到引擎 `work.here()` 的那份工與夥伴的名字、穿著要看得到鎖的原因句；並加「驗收會紅」兩條（鎖解開、離開餐館之後同一個斷言要翻過來）。
- **示意包不整筆蓋掉**（0cy：示意包已刪，以下是當時的紀錄）（`data/demo/core.ts` 的 `coreRow`／`patchCore`）：`mech_rule`（只改 `routes`）、`transit_rule`（`taxi_same_km`、`km`、`no_taxi`）、`event_scope` 的 street／transit（機率、冷卻、擲骰的人）、`net_region` subnet（名字）、`maze_rule`（兩組比賽版與兩張表）、8 位核心 NPC（只加欄位，核心有的鍵一個不蓋）都複製 engine/data 再改要改的鍵；掃描測試把每一筆與核心同 id 的示意資料列出「可以改的鍵」，沒列的鍵要等於核心。`outside.ts` 補的 11 隻敵人拿掉（戊已搬進 `engine/data/world/enemies.json`）；永晝園示意碎片改名（「示意・…」）避免和正式碎片同名。
- **載具暫留（裁決 12）**（0cy：示意包已刪，以下是當時的紀錄）：被打爛的街車只在示意模式（`stores/game.ts` 的 `wrecked`，開新局看 `engine.newGameSeq` 重設，讀檔照存檔）；載具的買賣、修理、擲骰仍在介面，`GarageDialog.vue` 與 `data/vehicles.ts` 檔頭寫明「M7 載具工單前的暫留」，`Math.random` 的掃描明列這兩個檔為已知例外。
- （0cy 已刪）小麥的「朋友」只在示意模式（裁決 13）。
- **牆報板沒有線索欄（裁決 14）**：「任務日誌」本身沒有線索欄，空的線索欄在牆報板（`BoardDialog`），拿掉了；等引擎有線索視圖再加。
- **無障礙**：日誌的任務是 `role="button" tabindex="0"`（Enter／Space）、紅點 `role="img"`；`QuestCellPopover` 有 `aria-modal`、Esc 關閉、打開時焦點移入、關掉時還給原本的元素；戰鬥單位卡的 aria-label 有機體耐久。
- **其他**：關係標籤下拉被引擎拒絕時整個重畫成引擎的值（`selectKey`）；「等待中」的任務不再是蓋住畫面的視窗，只留角落一張不吃點擊的小卡；委託召集頁掛出發前的機甲檢查（`StartSummary`）；關係詳情的穿著區多夥伴的換上、脫下、染色（`PartnerDress`，`gear.equip／unequip` 多 `actor`、`DyeDialog` 多 `actor`）；斷點 1100px 在 Outside／Site／Subnet／Home 改 1180（UI.md 2.3）。
- **測試修正**：`M5-ui-away-shop` 的前置把 NPC 日子「幾天擲一次」關掉（nl_poached 在跨週時把忠誠低的 r_ann 挖走，引擎行為正確）；`NewGameScreen` 私處的組只看性別（原本 `derived → draft → privDraft → derived` 繞成一圈，第一次算時草稿是 undefined），`creation.look` 沒有草稿時回空的外觀。
- **留下的事**：委託貼文的「接」仍打開中間人的店（`fixerAccept` 要選付法，牆報板沒有付法可選）；戰鬥前沒有「準備」畫面（戰鬥從事件、委託階段直接開），出發前檢查只在召集與機甲整備；暫留的 `lib/difficulty.ts`（`scaleEnemy`、`prPoints`、`dcWith`、`applyDifficulty`、`tableFor` 沒人呼叫，只有預設表與夾值被自訂難度對話框用）、`data/vehicles.ts` 的 `carRepairQuote` 是介面裡的規則；`ReefDialog` 的攤位地名要引擎視圖多一個欄位（目前只寫「賣水道圖的攤位」）；其餘 10 個檔仍用 1100px 斷點。

## AI 來源（M7-ai-providers，2026-12-04）

只動 `ui/`。設定的「AI 來源」頁與服務商介接。規則見 [PROMPTS](../docs/systems/PROMPTS.md) 2.13 節、[UI](../docs/art/UI.md) 15.1。
- **`src/ai/providers/`**：`anthropic.ts`、`openai.ts`（含相容 OpenAI 的服務）、`gemini.ts`（Gemini，也放 Vertex 共用的請求組法與串流解讀）、`vertex.ts`（快速模式走 SDK；服務帳戶 JSON 走 `fetch` 加 WebCrypto 簽 JWT、換 token、快取）五個服務商，各自把引擎的請求送出去、讀串流；`sources.ts`（來源的存取與攤平）、`claudeModels.ts`（Claude 模型能力表）、`errors.ts`（錯誤分類，照狀態碼不比對文字）、`connectionHint.ts`（連線失敗照網址給的提示）、`common.ts`、`presets.ts`（相容服務的預設網址）、`useSourceEditor.ts`（編輯器的邏輯：新增、改、刪、一次建兩個、連線測試）、`index.ts`。Gemini、Vertex 還沒做（M7-ai-providers-g）。
- **儲存**：來源存在這台機器的 localStorage，鍵 `cpp.ai.sources`（`SOURCES_KEY`）。**來源不進存檔**；金鑰也不進匯出：`redactSources` 把金鑰蓋掉，給匯出用。規則的數字（最多 8 個、名字不重複）是引擎的 `sanitizeSources`。
- **`components/ModelSourceEditor.vue`**：來源的清單與每個來源的各家設定、列出模型、連線測試（三項，每項 ✓／✕／不支援與毫秒數）、「全部測一次」、「一次建好 Sonnet 5.5 與 Haiku 5.5」（一把金鑰兩個來源），以及每個任務的來源、備用、成人路由的下拉。
- **設定新欄位**（`stores/settings.ts`）：`taskFallback`（任務 → 備用來源的名字）、`adultSource`（成人任務的鍵 → 來源的名字）；和既有的 `taskSource` 一起經 `lib/engineView.ts` 轉給引擎。
- **留下的事**：`claudeModels.ts` 的能力表會過時，檔頭寫明之後可改成執行時查 `models.list`。

## M6 收尾修正批・己【後】（2026-12-04）

只動 `ui/`。測試：`tests/fixui/M6-fix-ui-after.test.ts`（17 條加 23 項 2 條）；其餘跟著各自元件測試。
- **永晝園（13）**：標頭用引擎 `EvergleamView` 的 `boss_name`、`layers`、`origin`；過路費的原因句用 `tollBlock`；「留一晚」的字用 `stayLine`。介面不再有層數、費用常數。
- **暗礁成功率（14）**：顯示含協助者之後的 `chance_with`（`rollChance`），旁邊寫「每一次的加值」。
- **標記（15）**：位置照引擎 `QuestMarker.at`（`markerLayout`），比對用 `world.mapKey()`（`gridView.map` 是實例 id，`at.map` 是內容 id）。`sheet.scan` 只留給測試與除錯。
- **機甲（16）**：改裝、改機架、預覽用引擎的 `refitOptions`、`refitPreview`、`reframeOptions`、`partInfo`；戰鬥選部位的說明（`hint.desc`）由 `pickDesc` 呼叫 `hullPartDesc` 補上。不再深引 `mech/parts`。
- **穿著與打工（17）**：脫下原因 `unequipBlock`，染色報價 `dyeQuote`，制服 `JobView.uniform`。
- **任務（18）**：新紅點 `q.new`、`quest.see`、孤兒 `questOrphans`、接不了的原因 `BoardPost.block`、離開原因 `leaveBlock`。
- **私處（19）**：`AdultTab` 與開新局都走引擎的 `privateOf`／`privateDraft`／`privateBlock`；`creation.setPrivate`。
- **分層（20，B043）**：`LookPrivate` 從 creation 索引引入，ui 與 tests 沒有深引。
- **意見與敵意（21）**：`need`／`out`、`foe.steps`、`foeDesc`、`staffCandidates`、`floor_days`、預覽 `events`。
- **存檔設定（22）**：戰鬥用 `game.battleView()`；設定頁的「穿著鎖」讀寫 `state.rules.dressLock`；NPC 日子三項早就在存檔規則。
- **示意包（23）**（0cy：示意包已刪，以下是當時的紀錄）：渡口用引擎 `ns_wall_ferry`，示意只留自己的門町（`when` 永不成立，只能走路進）；規則表點名的敵人都查得到。
- **留下的事**：`MarkerView` 沒有名字、`used`、種類，介面還讀 Sheet 定義；`GridUse` 沒有自動動作欄位；`questMarkers` 要 `place.facility`，街上仍 1+N 次查詢；引擎戰鬥的 `hullPartPick` 沒有 `hint.desc`；永晝園的結束報告只有一行（走到第幾層），沒有層、取得、沉溺內容，所以沒有結算頁；大修畫面列部位清單、靈魂訂閱顯示在車庫（乙的兩條裁決）還沒做；暫留的 `GarageDialog.vue`、`data/vehicles.ts` 等 M7；`lib/difficulty.ts`、`carRepairQuote` 仍是介面裡的規則。

## 世界包存在瀏覽器、匯入匯出、開新局選包（M7-ui-editor-io，2026-12-04）

元件只編排：包讀不讀得進來（`parsePackJson`）、有錯的筆（`exportPack`）、哪一筆被剔除與原因（`Game.loadReport`）、存檔對不對得上（`loadReport.save`）都是引擎的，畫面照 stage 與原句列出、不改寫。

- **存放**：`lib/packStore.ts`。玩家的包存在 IndexedDB（資料庫 `cpp-world-packs`、一個 store、一包一筆，key 是包的 id），不進存檔；`PackStorage` 介面有 IndexedDB 版與記憶體版（沒有 IndexedDB 或測試時退回記憶體，畫面說「只放在記憶體」）。偏好（正在編哪個包、開新局勾了哪些包與順序）放 localStorage，讀寫都包 try/catch。任務設計師的草稿另放一個資料庫（`lib/designStore.ts`，`cpp-quest-designs`，一個包一份；SD-2），存什麼、讀不讀得懂是引擎的 `packDraft`、`unpackDraft`；第 2 版起多一張表 `series` 放系列的稿，鍵是［包 id, 系列 id］，一個包可以有好幾份，舊的草稿原樣留著；SD-7，`lib/seriesDraft.ts`、`stores/seriesDesign.ts`，稿的本體是引擎的 `packSeries`、`unpackSeries`。
- **編輯器**：`stores/editor.ts` 的 `pack` 是正在編的包，`packId` 取代寫死的 `mine`；`load()`（進畫面時讀）、`create`／`rename`／`remove`／`open`、`importText`／`commitImport`（同 id 覆蓋或另存換 id；撞到內建的 id 一律換）、`exported`（`exportPack`）。存下來與還原成內建都會寫回瀏覽器。「匯入與匯出」頁簽是 `components/editor/PackIoPanel.vue`：我的世界包、匯入（檔案或貼上文字；問題照 `parse`／`manifest`／`shape` 列出）、匯出（有錯的筆列出，照樣下載）。
- **開新局選包**：「世界」頁（`NewGameScreen.vue`）第一列是內建世界（鎖住），底下是瀏覽器裡的包，每列有開關與上移／下移（手機桌機相同，沒做拖曳）、成人標記、「疊在 X 之後」；選完自動跑載入報告（`stores/engine.ts` 的 `previewPacks`：另外建一個引擎試載入，不動現在的這一局），`components/WorldReport.vue` 畫每包的狀態、套了幾筆、剔除的每一筆與原因、警告、輪數。只有按「開始」建新局時才用 `usePacks`（`Game.setPacks`）真的重建世界；進出「世界」頁只更新預覽，進行中的那一局不動（M7-ui-editor-io-fix）；開局帶 `run`（`lib/runId.ts`，`crypto.getRandomValues`）。
- **失效的項目與讀檔提醒**：`dialogs/PackReportDialog.vue`（對話框 `packs`，讀檔與存檔的對話框裡有入口）顯示引擎現在的載入報告；讀檔之後存檔記的包不見或版本變了，`stores/saves.ts` 提醒一次並打開它。失效的任務線仍在備忘錄的任務日誌。
- **其他**：建 Game 時帶 `imageDefaults: IMAGE_DEFAULTS`（`stores/engine.ts` 的 `imageDefaults()` 讀引擎的預設）。
- 測試：`tests/editor/M7-ui-editor-io.test.ts`。
- **編輯器的內建世界（M7-ui-editor-io-fix；0cy 之後）**：`stores/editor.ts` 的 `WorldContext.builtin` 是 `[RULES_PACK, FORMAL_BASE]`，和遊戲實際疊的一致：清單、檢查、「用在哪」看得到基本世界的筆，清單標成「內建」，玩家的包只能覆寫。`core`、規則包、基本世界是保留的 id（存檔換 id、匯入撞到換 id）；示意包已刪，`demo_world` 不再保留。開新局的「內建世界」仍是一列。

## 推遲功能補接的入口（M7-deferred-entry，2026-12-04）

引擎早就做好、只缺入口的三塊，與追加的六項介面改接。元件只編排，`stores/engine.ts` 只加 `abilities.prep`、`abilities.stance`、`arena` 三組轉呼叫。

- **預備與姿態**（`components/abilities/OutOfFight.vue`，放在技能樹對話框最上面，學會了預備或姿態才出現）：預備技能一張卡（花幾個時段、範圍、要選人的有對象下拉）與「準備」；灰掉的原因逐字是引擎的 `prepBlock`；「現在準備好的」讀角色身上的 `prepared`。姿態一張卡與「進入姿態／收起姿態」，目前開著的姿態在欄頭，灰掉照 `stanceBlock`。報告 `ability.prep`、`ability.stance` 進紀錄。示意包多一個「偽裝」（`data/demo/abilities.ts`，戰鬥外能開的姿態；正式的偽裝、入戲內容還沒匯入）。
- **感官擂台**（`dialogs/ArenaDialog.vue`，對話框名 `arena`）：設施種類帶 `arena` 的格子（示意：倉庫區的「黑拳的報名處」，`fac_arena`）上，主畫面「這裡」多一項；對話框顯示戰績、你的感載上限、擂台發的武器、報名費、一場最多押，場次的級別、押多少，每個對手的賠率與贏了拿多少，「報名開打」走 `enterDraft`（開一場現實戰場的一對一，App 換到戰鬥畫面）。能不能報名與原因是引擎的 `arenaOptions`、`arenaView`；對手名單是示意資料（`data/demo/arena.ts`，引擎沒有「今天的對手」）。
- **追加**：編輯器的空白值用 `blankField`（`components/editor/blank.ts` 刪了）；`NpcLifeReach` 用 `lifeRowReach`；`lib/counterView.ts` 讀 `UsageIndex.undeclaredCounters`；開新局的世界包載入報告用 `previewWorld`；開新局把選的包交給 `newGame({ packs, setup })`（建角的檢查在新的世界上做，失敗進行中的局完全不動；換世界後重新套成人場景的模式）。`CHAIN_NAMES` 引擎沒有名字表，維持介面的對照表。
- 測試：`tests/deferred/M7-deferred-entry.test.ts`。

## 酒館預設的匯入（M7-ui-st，2026-12-04）

AI 工坊「共用的提示詞」多一個分頁「酒館預設」（`components/workshop/StPanel.vue`）。只編排：匯入在 module Worker 裡跑（`lib/stImport.ts` 的 `runStImport`、`lib/stImport.worker.ts` 呼叫引擎的 `importSt`；`vite.config.ts` 的 `worker.format: 'es'`），逾時 `ST_IMPORT_TIMEOUT_MS = 10_000`（暫定，等使用者）；`stores/workshop.ts` 的 `stImportFile／stApply／stEntry／stOn／stCancel／stDismiss` 轉接引擎的 `applyStImport`、`setStEntry`、`setStImported`（radio 不在介面判）；`lib/stView.ts` 只整理列與分組。`PreviewPane.vue` 讀 `composed.st` 標「照不收預填排」與送了哪些條目。匯入的東西原樣顯示、不做內容檢查；條目文字、替換字串一律文字插值（整個 `ui/src` 沒有 `v-html`）。測試：`tests/st/M7-ui-st.test.ts`。
- 留下的事：條目文字不能編輯；沒有「拿掉整份匯入」的按鈕；前段快取提醒的條目標記是介面用引擎的 `scanStMacros`、`ST_VOLATILE_MACROS` 重算的（建議引擎給 `stVolatileEntries`）。

## 身體療程與生殖器手術（M7-ts-ui，2026-12-04）

診所對話框（`ClinicDialog`）在蜜腺療養院（設施種類帶 `bodywork` 欄位）多「身體療程」與「手術」兩個分頁；站在療養院時只有這兩個分頁（療養院不是診所）。只編排：`stores/engine.ts` 的 `bodywork` 轉接 `features/bodywork`（`view`、`running`、`sheet`、`current`、`rule`、`quote`／`surgeryQuote`、各動作與 `*Block`、`lastSummary`；`body.cyberGate` 是原本的義體手術閘門，`body.clinicGate` 多算療養院）；價錢、天數、折扣、好感門檻、性別、原因句全是引擎的。

- 元件在 `components/body/`：`CoursePanel`（選格、付款、報價卡、先驗受體）、`CourseProgress`（進度）、`CourseStop`（停止與確認，角色卡共用）、`SurgeryPanel`、`BodyShape`（身體分頁的「體態」與「第 N／M 次」）、`BodyworkStatus`（角色卡的「長合中」「術後休養」）。`lib/bodyworkView.ts` 只有深連結參數與名字（`#/?dialog=clinic&tab=course&cells=bust_size:爆,hip_shape:心形`、`tab=surgery&organs=vulva&priv=vulva:小:花瓣狀`）。
- 成人分頁的私處照器官（核心的 `organsOf`）；內容篩選多 `filterFluid`（`tendency:性別流動`）。
- （0cy 已刪）示意世界：刀巷的「蜜腺療養院」（`fac_sanatorium`）。
- 留下的事：`bodyworkView` 沒給「共幾次」（介面取 `readBodywork` 的各格 `steps` 最大值）；`privateOptions` 不吃器官（介面用 `privateOptions('futa')` 的兩組再照器官挑）；引擎的 `sanitizeRules` 會丟掉中文的篩選標籤 id（`tendency:性別流動`），所以關掉「性別流動」現在不會讓手術消失（`tests/body/M7-ts-ui.test.ts` 的 `it.fails` 記著，引擎改了就拿掉 `.fails`）。
- 測試：`tests/body/M7-ts-ui.test.ts`。

## 補洞（M7-ui-gaps，2026-12-05）

接上 B3 的 AI 填表與散文槽、B8 近況與路人、B10 黑市與洗錢與合夥與拍賣、B11 淹水與警報、角色卡改讀引擎。細節與沒做的項見 dev/work/M7-ui-gaps.md。
- 只編排：`stores/engine.ts` 多 `fixer.gen/accept(gen)`、`trade.fillDeals/escort*/launder*/long*`、`shop.shift`、`garage.bid*`、`home.reflash*`、`people.flavor/newsText/askBig*`、`moreText`、`textOf`、`characterCard`；`event.openText()`、`sites.alarmLeft()`。
- AI 的字原樣顯示（文字插值）；戰敗、事件、接案有 `narration.text` 就用它，沒有用引擎的摘要。
- 新元件：`MoreTextBar`（續寫、重寫）、`shop/ShopBlack`、`shop/ShopLaunder`。
- 測試：`tests/gaps/`。

## 網內補接（M7-ui-net，2026-12-05）

接上引擎 B5～B7：換回花探索輪、構裝體原廠修（`dialogs/BodyRepairDialog.vue`）、帶潛（`NetTab` 的「帶潛」；`stores/engine.ts` 的 `deck.lend`）、輔助槽效果句（`SlotsPanel`）、探索駭開與監視器迴圈（`RunTab`；`commission.master/hackDoorBlock/cameras/loop`）、`skillView.hullLine`、`HoldButton` 的 `desc`。只編排；原因句全是引擎的。測試：`tests/net/M7-ui-net.test.ts`。細節見 dev/work/M7-ui-net.md。

## 開局穿著與換衣候選（FIX-wear，2026-12-09）

開局穿著是引擎的（建角提交時白給的衣服、選的護甲、襪與武器直接穿上、帶上；dev/adr/0077）。介面只讀：`lib/gearView.ts` 的 `wearGroupOf`（服裝寫了 `covers` 屬於穿著格，標籤 `acc:leg`／`acc:neck` 與飾品屬於飾品格；只決定歸哪一組格子，能不能穿與原因仍問引擎的 `equipBlock`）、`slotCandidates` 收服裝物品、`carriedItem` 對穿著格認物品 id、服裝依 `covers` 第一格的圖示。`withOtherKinds(look, eng.contentName)` 補查 SKIN、構裝、快駭、甲板的名字：**背包不列 SKIN**（它是背包種類，在內海分頁的 SKIN 列管理；背包的件數也不算它），構裝與甲板顯示名字與類別。`BagDialog`、`GearTab` 用它包 `eng.gear.look`（`stores/engine.ts` 沒動）。測試：`tests/fix/FIX-wear.test.ts`。

## 建角流程、主畫面互動與手機版面（0ap，2026-12-09）

依據 dev/work/0ap-ui-flow.md、dev/reports/ui-playtest-2026-12-09.md。元件只編排，沒有新規則。

- **標題**（U1）：沒有局也沒有存檔時「繼續」灰掉、不帶 ENTER；ENTER 的提示與 Enter 鍵改給「新遊戲」。
- **建角底部列**（U2～U4）：步數寫成「第 N 步／共 10 步・名稱」，編號和上方分頁一致（世界、內容篩選不編號，寫「開始建角之前」）；「下一步」被擋時原因直接印在底部（`data-next-why`，是引擎的 blocks）；第一步的「上一步」是灰的（aria-disabled，沒有動作；專案規定不用 disabled 屬性）。
- **草稿暫存**（U5）：`lib/creationDraft.ts` 把名字、外觀、出身、屬性、基本功、生命軌跡、橋與義體、技能、裝備、特質、身體的選擇與停在第幾步存在 sessionStorage（鍵 `cpp.creation-draft.v1`），重新整理後 `NewGameScreen` 在 setup 還原（先換回草稿當時的世界，出身不在這個世界就退回預設）；開局成功清掉。存不了、讀不了都當沒有，不丟錯；對不對、夠不夠點數仍是引擎照常檢查。
- **開局的現金**（U8）：引擎的 `creationSummary.money` 是 `base ＋ cyber ＋ gear ＝ total`，建角提交時就是 `cash +total`（測試驗過進遊戲後的現金等於最後一步的 total）。`components/creation/StartMoney.vue` 把四個數字列在第 6、9 步側欄與最後一步總覽，右側摘要只留合計；第 9 步的旋鈕改名「基本現金」（原本叫「起始的錢」，和合計撞名）。
- **版面**（U9、U10、U11）：右側摘要的標籤不斷行、屬性改成三欄小格；難度那一步的「每週帳單」一列放不下時換行；快速開始的灰掉原因直接印在標題下（`data-quick-why`）。
- **睡一覺與喘口氣**（U18）：「這裡」列的 `rest.sleep`、`rest.breath` 直接做（`lib/lifeView.ts` 的 `quickRestOf`、`runQuickRest`；睡處照引擎的預設，也就是站的位置），不再先開休息視窗；工具列的「休息」仍開視窗（要選睡處、租房時）。
- **住處的押金**（U19）：休息視窗的住處抬頭寫「已付押金」（開局給的住處不收押金，所以是 0），租房清單寫「新租要付押金」；兩個數字都是引擎的，意思不同。
- **右上選單**（0hq，取代 U20）：只留玩家用的：回退一步、設定、讀檔與存檔、每週帳單、備忘錄、回標題（待處理有鈴鐺，不在選單）。不再列任何全頁：`lib/fullPages.ts` 的 `FULL_PAGES` 只供路由與測試，標 `dev` 的整頁（子網、地點、牆外、委託、現實戰鬥、內海戰鬥、輿論戰、成人場景）只剩網址入口，路由保留到 0cy。世界編輯器、AI 工坊在標題畫面。`menuPages`、`devPagesOn`、`VITE_DEV_PAGES` 已拿掉。
- **長按看說明**（玩家回饋①；`lib/pressTip.ts`、`PressTip.vue`）：觸控按住約半秒，任何帶 `title` 的東西跳出自己的說明，放開不算點擊（沒有說明的也一樣，放開什麼都不做）；元件只要寫 `title`。自己管長按的標 `data-press-own`，長按生效時呼叫 `eatClick`；說明不在 `title` 的標 `data-press-hold` 並接 `presshold`。哪些東西長按不選字在 `styles/base.css`。
- **手機**（U24）：頂列帳戶與現金都顯示（≤400px 收靜音鈕，≤340px 再收 Logo）；分頁列疊在日誌條之上、每格至少 44px 高；地區的「規矩」預設收起、點了展開（桌面一直展開）。
- 測試：`tests/flow/0ap-ui-flow.test.ts`。

## 換頁與狀態列（fix-r52 E3，2026-12-24）

- **那件事沒有了就換到該在的那一頁**：牆外、子網、地點、成人場景、戰鬥這幾頁離開時（做完、打輸收掉、讀進另一份存檔）都用 `lib/landingPage.ts` 的 `activityPage(activityOf(engine))`，不直接寫回 `/`；牆外、子網、地點三頁一打開就沒有事可看時自己離開。
- **副本不見了不一定是結算**：撤退、回退「出發」、讀檔都會讓委託 id 變成沒有。要在「結算之後」做事走 `lib/watchRun.ts`。
- **手機版面與返回鍵**（fix-v014 P1）：斷點只在 `lib/breakpoints.ts`，樣式寫 `@media (--bp-phone)`；底部分頁用 `lib/useMobileTabs.ts`；清單與詳情上下排時用 `SplitView` 的 `data-reveal`（或 `lib/revealDetail.ts`）把詳情捲進畫面。蓋住畫面的新浮層要用 `ui.addLayer` 登記，Esc 與瀏覽器的返回鍵（`lib/backGuard.ts`）才關得到它。
- **清單裡選的那一樣**（fix-v014 P3）：用 `lib/usePick.ts`，不要寫「找不到就用第一樣」。它不在清單上了就是沒選；換篩選時呼叫 `reset()`。
- **狀態列放不下時**（`StatusBar`、`lib/tighten.ts`）：量了再一級一級收（`data-tight`，順序寫在樣式裡），不切字、不折行；手機寬度照舊折行。整頁的 scoped 樣式不要用 `.back`、`.status`：會套到狀態列的外框。
