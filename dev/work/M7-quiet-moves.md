# M7-quiet-moves（日常小動作不叫 AI 寫正文；M7-plan 9.28 ①；使用者 2026-12-05 試玩回報）

- 交給：cpp-feature（sonnet）。
- 目標：進門、出門每次都叫 AI 寫正文——它們沒登記草稿路由（`k.chainRoutes`，ADR 0029），照預設走 narrated。改走不寫正文的那一條（`rest_short`，先例：`rest.breath`），並清點其他每次都寫、其實只是瑣碎小動作的報告，明顯瑣碎的一併改，有劇情價值或拿不準的列給使用者。
- 規格出處：AI_TASKS 3.2、3.4 節與新加的 3.24 節；dev/adr/0029 第一、三節（路由表、`rest_short` 不寫正文也不算一樓）；engine/src/shell/draftChains.ts（`DRAFT_CHAIN_SPECS` 的說明）；engine/src/features/rest/index.ts 第 41 行（先例）。
- 可以改的路徑：`engine/src/features/{home,npcs,bills,creation,quest,media,channel,vehicles}/index.ts`（install 加登記）；`engine/tests/features/M7-quiet-moves.test.ts`（新）；`engine/tests/features/M7-chains-a.test.ts`（只改「路由的 owner」那條對 owner 集合的斷言）；`dev/invariants.md`；docs。
- 不可以做的事：不改核心與外殼（任務鏈的名字想改要動 `draftChains.ts`，列在第四節）；不碰 M7-skill-keys 的範圍（abilities、netcombat、summons、roster、combat、away、commission 與相關資料、schemas/params）與 `ui/src/stores/engine.ts`；不改報告的 action 名字與草稿內容；不 import 別的 L6 功能。
- 不變式：1930～1937（續單用 1938、1939、1970～1978，1979 保留）；測試 `engine/tests/features/M7-quiet-moves.test.ts`。

## 一、怎麼找的

介面把功能算好的草稿交給 `Game.commitNarrated`（`ui/src/stores/engine.ts` 的 `commitDrafts`，約 160 處）；沒登記路由的照預設走 narrated（寫正文一步、算一樓）。擺設、存取、換裝、車上存取等走 `Game.commit`（`commitQuiet`、`commitGear`、`commitDone`、`commitMade`），本來就不寫正文，不用改。逐一對照 `commitDrafts` 的每個呼叫點、查它的報告 action、再看有沒有路由（world.*、transit.*、trade.*、opinion.*、commission.*、fixer.accept、live.end、work.shift、event.choose、rest.* 已有）。

## 二、改了的（登記 `rest_short`；`k.chainRoutes.route({ action, chain: 'rest_short', owner })`）

| 功能 | action | 為什麼瑣碎 |
|---|---|---|
| home | `home.enter`、`home.exit` | 使用者回報；進門的觸發點 `home` 照舊，居家事件自己有報告 |
| npcs | `npc.call`、`npc.watch`、`npc.memory`、`npc.rel`、`npc.life_rules` | 改稱呼、關注、改與刪記憶、關係標籤（改、確認、不採用）、NPC 日子的規則：設定頁的編輯 |
| bills | `bill.set` | 帳單改用現金付、不付了：設定 |
| creation | `creation.private` | 建角之後改私處：設定頁的編輯（kind system） |
| quest | `quest.seen` | 翻日誌：把條目標成看過（kind system） |
| media | `media.rec`、`media.retitle` | 錄影開關、改片的標題簡介：設定 |
| channel | `channel.fund`、`channel.withdraw`、`channel.gear` | 預算進出、裝拆設備：管理上的小動作 |

另外 vehicles 的 `vehicle.drive` 登記 `move`（不是 `rest_short`）：開車過去出發、抵達各一份，本來每一份都寫（一趟寫兩次）；走移動那一條之後出發不寫、抵達新的街區才寫（先例：world、transit）。

## 三、本來就不寫的（不用改）

擺設與搬動家具 `home.place`、存取與寄放處 `home.stash`／`home.depot`、換裝與脫裝 `gear.equip`／`gear.unequip`、穿著鎖、組裝與換零件的結果、車上存取 `vehicle.stash`、車上改目的地 `transit.dest`（介面用 `Game.commit`）；上下車、搭車 `transit.*` 與街區移動 `world.*` 已是 `move`（只有走進新的地方才寫）。

## 四、沒改的與建議（等使用者裁決）

| action（介面叫法） | 建議 | 理由 |
|---|---|---|
| `npc.meet`（認識） | 不改 | 第一次認識會生成細節（填表代辦 `flavor_roster`），可能是一段關係的開始 |
| `home.rent`、`home.leave`、`home.buy`、`home.sell`、`home.move`、`home.upgrade`、`home.mod`、`home.arrears` | 不改；或只把 `home.arrears`（補繳）、`home.mod`（改裝）改靜音 | 租、搬、買斷是人生大事；補繳、改裝比較像記帳，拿不準 |
| `home.resident`、`home.guest`、`home.staff`（請人住進來、請走、帶人回來、過夜、雇人、辭掉、換韌體） | 不改 | 有對象的互動，會動關係 |
| `shop.open`、`shop.close`、`shop.manager`、`shop.shift` | 不改；`shop.manager`（指定店長）可以靜音 | 開店關店有故事；指定店長比較像設定 |
| `media.cam`（架鏡頭、收鏡頭） | 拿不準 | 偷拍有劇情；單純架設沒有 |
| `media.convert`、`media.cut`、`media.recut`、`media.forge`、`media.upload`、`media.sell`、`media.deal` | 不改；`media.recut`（重剪）可以靜音 | 剪片、偽造、上架、賣斷、談判有結果與對象 |
| `channel.open`、`channel.episode`、`channel.sponsor_end` | 不改 | 開頻道、開一集、終止贊助有結果 |
| `channel.hire`、`channel.dismiss`（編制） | 拿不準；偏向靜音 | 把人放進或拿出職位，但可能動到那個人的關係 |
| `quest.leave`（先放著）、`quest.skip`（現在不管）、`quest.intro`（接下來） | `quest.leave`、`quest.skip` 偏向靜音；`quest.intro` 不改 | 前兩個是「先不做」，沒有劇情；`quest.intro` 是任務的開場，寫正文有價值 |
| `quest.act`、`quest.node`、`quest.open` | 不改 | 任務本體 |
| `grid.use`、`grid.unlock`、`explore.loop` | 不改 | `grid.use` 是格子上的一切互動（箱子、終端機、門），有判定與戰利品；撬鎖、駭開有結果 |
| `fixer.hire`、`fixer.unhire`、`fixer.drop`、`fixer.haggle`、`fixer.scout`、`fixer.buy_intel`、`fixer.go` | 不改；`fixer.drop`（放棄委託）、`fixer.unhire`（退人）偏向靜音 | 踩點、買情報、出發、交涉有故事；放棄與退人是整理委託板 |
| `favor.use`、`favor.called`（人情） | 不改 | 有對象 |
| `curtain.taste`（簾後館的口味單） | 拿不準 | 偏設定，但在成人場所，寫不寫看使用者 |
| `social.post`、`unreg.order`、`unreg.window`、`auction.ref`、`idol.guard`、`director.window`（看窗外） | 不改 | 都有內容或對象 |
| `roster.muster`（召集）、`roster.leave`（拿出名冊）、`away.assign`（派工）、`away.recall`（叫回來） | **偏向靜音，但這張單沒碰** | 屬 M7-skill-keys 正在改的功能（roster、away）；等它回來再由那邊登記。`commission.breathe` 已是 `rest_short` |

## 五、暫定

- 任務鏈分頁借用「喘口氣」這條鏈的名字：AI 工坊的「用在哪」會把 `home.enter` 等列在「喘口氣」底下。另開一條「小動作」（`quiet`，text: false）要動 `engine/src/shell/draftChains.ts`（外殼，架構師）與設定的潤色代號；這張單沒做。
- 不算一樓：這些報告併進最新一樓（和喘口氣一樣），AI 關著也是（寫不寫看草稿不看設定）；所以和舊版相比，AI 關著時這幾種報告的 `seq.floor` 也不再加一。
- 既有測試只動了 `M7-chains-a.test.ts` 的「路由的 owner」那一條（owner 集合多了八個功能，並認 npc→npcs、bill→bills、vehicle→vehicles 的名字差）；其餘相關測試（home、npcs、bills、media、channel、quest、creation、vehicles、rest、M7-chains、冒煙、ui 的相關檔）都沒有因此變紅。

## 六、續單 M7-quiet-moves-2（M7-plan 9.29 的 DX；使用者 2026-12-05：照建議做；cpp-feature，sonnet）

（使用者說的「第五節」：第五節已經是「暫定」，所以續單放在第六節。）

第四節的「偏向靜音」與「拿不準」的，再登記 `rest_short`（各功能在自己的 install，`owner` 是自己；名冊與派工是上一張因 M7-skill-keys 的範圍沒碰的，那張已經做完）。每一個 action 都先確認過：名字在原始碼裡真的有人報（測試 1978 守著）、沒有別的功能也用同一個名字出別種報告。

| 功能 | action | 登記的地方 | 為什麼瑣碎 |
|---|---|---|---|
| home | `home.arrears`（補繳）、`home.mod`（改裝） | `home/index.ts` | 像記帳；租、搬、買斷照舊 |
| home | `shop.manager`（指定店長） | `home/index.ts`（店面的報告在 home 功能裡，`MANAGER_ACTION`） | 設定；開店、關店、換班照舊 |
| media | `media.recut`（重剪）、`media.cam`（架鏡頭、收鏡頭） | `media/index.ts` | 整理與擺設；剪片、偽造、上架、賣斷、談判照舊 |
| channel | `channel.hire`、`channel.dismiss` | `channel/index.ts` | 編制；關係照算（見下）；開頻道、開一集、終止贊助照舊 |
| quest | `quest.leave`（先放著）、`quest.skip`（現在不管） | `quest/index.ts` | 「先不做」；`quest.intro`、`act`、`node`、`open` 照舊 |
| fixer | `fixer.drop`（放棄委託）、`fixer.unhire`（退人） | `fixer/index.ts` | 整理委託板；踩點、買情報、出發、交涉、請人照舊，`fixer.accept` 照舊走 `commission_accept` |
| curtain | `curtain.taste`（口味單） | `curtain/index.ts` | 設定頁的編輯 |
| roster | `roster.muster`（召集）、`roster.leave`（拿出名冊） | `roster/index.ts` | 整理人手 |
| away | `away.assign`（派工）、`away.recall`（叫回來） | `away/index.ts` | 整理人手 |

**關係的查證（使用者交代：靠寫正文那一段算的先回報，不硬改）**：不是。通用的 `narrated` 鏈只有「寫正文、套用」兩步，沒有算關係（`relate`）；算關係是 `event`、`pr_end`、`gig_end`、`work_shift` 那幾條鏈自己的步驟，另外是報告套用時的掛點（`report.before`／`report.after`、`relate.cast`）照 action 與變更在算，沒有任何地方讀 `narration.text`。頻道沒有回答 `relate.cast`。所以 `channel.hire`、`channel.dismiss` 改成 `rest_short` 之後關係與變更完全不變，只少了那段正文；測試 1970 守著（narrated 沒有 relate 步驟、編制的變更照套）。
**`roster.leave` 的另一個來源**：每週結算的離開（忠誠太低、沉溺到頂）是 `time.passed` 掛點直接交的報告（`weeklyDrafts`），不經 `commitNarrated`，登記路由不影響它們；玩家拿掉人的那一份（`reason: removed`）才走介面的 `commitDrafts`。測試 1974 守著（roster 沒有 `commitNarrated`）。沒有加 `when` 條件：目前沒有別的呼叫端會把忠誠或沉溺離開的報告交給寫正文。
**`away.assign` 與 idol**：idol 的 `report.before` 認 `away.assign` 的報告（派去行軍），看的是草稿的 action 與 timeline，不看鏈，不受影響（idol 測試通過）。
**既有測試**：`M7-chains-a.test.ts` 的「路由的 owner」那一條：owner 集合多了 curtain、roster、away，名字差多認 `shop→home`；上一張的 `M7-quiet-moves.test.ts` 裡 `KEPT` 拿掉移過去的那十幾個，1933、1936 的抽樣各換掉一個（`channel.hire／dismiss`、`quest.leave` → 不再列為照舊）。
**沒做**：「小動作」鏈（DY）要動外殼，另開；到時這些路由換 chain 就好（現在這 16 個功能 action 共用 `rest_short`，路由表裡的位置集中、好換）。介面沒動（`ui/src/stores/engine.ts` 在 M7-live-text 手上）。

不變式 1938、1939、1970～1978（1979 保留）；測試 `engine/tests/features/M7-quiet-moves.test.ts`。

## 完成時回報

改了哪些 action、沒改的與建議（第四節）、改了哪些檔、測試結果。
