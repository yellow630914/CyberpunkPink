# 測試基礎建設規格（cpp-architect 在 M0 實作）

## 1. 狀態工廠
- `makeState(overrides)`：用最少的資料建立合法的遊戲狀態，不讀完整的內建世界。
- 預設情境：空房間、一位主角、固定種子。常用情境做成具名的建構函式（一場一般遭遇、一場首領戰、一個委託副本的第一階段、一場成人場景、一場輿論戰）。
- 理由：ElondiaRPG 的測試約 200 個檔靠「真實資料」建狀態，跟著搬得重寫（CODESCAN 2.8）。
- M1 已經有的（`engine/src/testkit/battle.ts`）：
  - 具名的情境 `BATTLE_SETUPS`：`encounter`（一般遭遇：四個雜兵）、`encounterElite`（兩個雜兵加一個精英）、`boss`（首領戰：一個首領加三個雜兵）、`capture`（敵人打感載、要活的）、`hopeless`（一定打輸，測戰敗用）。每一個都可以給等級。單位的數字是設計書的基準（敵人：ENEMIES 1.5 節的目標表；我方：BALANCE 2.2 節同級的主力），不讀資料檔。
  - `makeBattleGame({ battle, features, content, seed, … })`：一局已經開打的遊戲；`playOut(game)`：雙方都由程式選動作，打到分出結果；`fixDice(run, [骰面…])`：把一個 `BattleRun` 的骰釘死（規則的測試一顆一顆驗）。
  - `TEST_COMBAT`：一組最小的行動（攻擊、換彈、監視），讓核心的測試、冒煙、探針不必等現實戰鬥的功能。正式的行動表在 `features/combat`。
  - `engine/tests/helpers/battle.ts`（測試共用）：`arena()` 建一場不經過提交的戰鬥、`duel()` 幾對幾的小場地、`one()`／`foe()` 一個我方或敵方的單位。
- M3 加的（`engine/src/testkit/battle.ts`；dev/adr/0018 第一節、dev/work/M3-core-battle.md）：內海的戰鬥不必等 `features/netcombat`：
  - 具名的情境 `BATTLE_SETUPS.net(grade?)`：同級的四個化身對四個雜兵蕾絲，戰場 `net`，遮蔽（防火牆）是「中」。數字照 ENEMIES 1.5 節的內海表（`NET_TARGETS`：攻擊加值、防護、RAM 雜／精／首、每回合回 RAM；感載上限與現實同）與同級的主力：沒有生命，化身的防護是主力的護甲、RAM 5、每回合回 2，蕾絲的迴避（防火牆）是 11 ＋ 等級（N19），武器構裝是神經傷害、每次攻擊花 1 RAM、沒有彈匣，傷害骰位階定骰數（雜兵 4、精英 5、首領 6，再加等級骰；N18）。單位也單獨匯出：`netAvatar(i, grade?, overrides?)`（我方的化身）、`laceUnit(rank?, grade?, overrides?)`（敵方的蕾絲）、`netWeapon(hit, dice, overrides?)`。
  - `TEST_NET_COMBAT`：一組最小的內海行動，只在內海戰場（`modes: ['net']`）：攻擊（`test.net.attack`，2 行動點加 1 RAM，帶 `weapon_attack` 標籤；沒有攻擊構裝時灰掉，原因「手上沒有攻擊構裝。」）、回填（`test.net.refill`，1 行動點，RAM +2，吃 `refill` 的修正）。id 在 `TEST_NET_ACTIONS`。AI 的分數：攻擊 2（命中率低於 35% 時 1），回填在 RAM 不夠打一下時 3。`makeBattleGame` 看到內海的情境又沒給 `features` 時自動裝它（現實的情境裝 `TEST_COMBAT`）；測試要自己組內海的小場地時，用 `engine/tests/helpers/battle.ts` 的 `netDuel(allies, foes, more?)`（化身對蕾絲，遮蔽逐格給）加 `netArena(setup, prepare?)`（不經過提交的一場內海戰鬥，裝 `TEST_NET_COMBAT`）；範例是 `engine/tests/core/battle-m3.test.ts`。正式的行動表在 `features/netcombat`；裝了它就不要再裝這一組。
  - 閃斷、斷路、個人的脫離、`safe` 的場地、同步原則的表有哪些條件、怎麼驗，看 `dev/invariants.md` 第 139～145 條；`engine/tests/core/sync.test.ts` 是同步原則的範例（`makeKernel()` ＋ `makeState({ pc: { skills: { sync }, ext: { bridge: { sensitivity } } } })`，衍生數值用 `k.stats.defineStat` 臨時註冊）。
- M2 加的（`engine/src/testkit/activity.ts`；dev/adr/0016）：
  - `TEST_ACTIVITY`：玩具活動（種類 `toy`，狀態放 `state.ext.toy`：`{ id, steps, goal, origin }`），給核心與下游的測試當替身，不必等事件、成人場景、委託副本做完。裝在 `makeGame` 的 `features` 裡。放行 `toy.`、`commit:toy.`，其餘全擋（`玩具活動進行中，先把它做完。`，order 20）；要讓它放行別的事用 `game.k.activity.allow('toy', 前綴, 主人)`。
  - 開始：`game.launch('toy', setup, origin?)` 或一份報告的 `launch`；`setup` 是 `{ goal?, refuse?, then? }`（`refuse` 是開不成的原因，一條一句，測 `launch` 開不成的回滾；`then` 是開始的那份報告自己帶的 `launch`，測連開幾層）。走一步 `toyStep(state)`、結束 `toyEnd(k, state, outcome?)` 都回傳報告草稿；`toyEnd` 同時是「活動的主人怎麼用 `endActivity`、`attachActivityEnd` 組結束的那一份報告」的範例（發 `activity.end`，`kind: 'toy'`，`result: { steps, goal }`）。`toyOf(state)` 讀現在的狀態。
- M2 加的（`engine/src/testkit/factory.ts`；dev/work/M2-core-shell.md）：變更 `snapshot.take` 要核心有序列化函式（`k.serialize`）。`makeGame` 建的 `Game` 自己就帶了（外殼注入的 `snapshotText`）；只有核心、沒有外殼的測試用 `makeKernel(features?)`（`createKernel` 加上序列化函式）、`makeStateKernel()`（`createStateKernel` 加上序列化函式，只測 L3 用）或直接拿 `TEST_SERIALIZE`（和 Game 注入的同一個，寫出來的文字可以交給 `unpackSave`、`Game.rewind`）。沒注入時 `snapshot.take` 不合法。
- M2 加的（`engine/src/testkit/meters.ts`；dev/adr/0016 第三節、dev/work/M2-core-meters.md）：核心自己不定義任何一種量表，下游功能的測試要用敵對值、好感、警戒這類數字時不必等管它們的功能做完：`testMeter(覆蓋?)` 回傳一個預設的量表定義（種類 `mood`、名字「心情」、0～100、起始 0、不分對象），`meterFeature(...定義)` 把它們裝上去（`makeGame({ features: [meterFeature(testMeter({ kind: 'favor', keyed: 'faction' }))], content: [METER_CONTENT] })`）。勢力與人的鍵要在內容裡查得到：`METER_CONTENT` 是假的兩個勢力（`f_alpha`、`f_beta`）與一位具名的人（`npc_ann`）；區的鍵要 `district` 這種內容種類（測試自己 `content.defineKind` 一個，或裝世界的功能）。定義之後同名的效果與條件自動有（`k.effects.resolve`、`k.conditions.test`）；讀數字用 `meterOf(k, state, kind, key?)`。範例在 `engine/tests/core/meters.test.ts`；第 2 版的舊檔在 `engine/tests/fixtures/saves/v2-m1.json`（含一份第 2 版的階段快照）。
- M2 加的（`src/testkit/world.ts`、`scenarios.ts`、`steps.ts`、`flow.ts`；dev/work/M2-smoke.md）：**最小的假世界與具名的情境**，所有 M2 功能一起跑的測試用（單一功能的驗收測試照舊各自帶最小假資料，不用它）。
  - `TEST_WORLD`（`testWorld()` 每次回傳新的一份）：一包只給測試用的內容，不放進 `engine/data`，每一種只放驗主幹用得到的最少幾筆：兩個區（蜂巢 `tw_hive`、鏽帶 `tw_rust`，鏽帶走一格 2 分鐘）、三塊街區（市場、塔下、院子）加一塊橋接區（閘門），用出口接成一條線（市場 ─ 塔下 ─ 閘門 ─ 院子）；一條三站的地鐵（`tw_metro`）；一間店（`s_tw_stall`，店主與後台勢力都有）與六樣東西；一份兩階段的工作（`j_tw_porter`，碼頭）；一處住處（`r_tw_unit`，塔下）；兩個勢力；三個固定 NPC（街坊、街坊、中間人本人）與蜂巢的一條生成規則；一個中間人（`fx_tw_broker`，站在市場）、一種委託的類型（`t_tw_hit`，三階段、現實面）加兩個連動、一件寫好的三階段副本（`cm_tw_office`，DATA 9.3 的小辦公室；戰敗事件 `df_tw_pow` 算失敗）；三個假兵種（野良的雜兵、精英、首領：一碰就倒）；兩件街頭事件（`ev_tw_street` 帶檢定、`ev_tw_scene` 選項帶成人場景；兩件都要旗標 `tw_street_a`／`tw_street_b` 才會被導演挑到，平常不打擾主幹）；兩件戰敗事件（通用的、兩段的）；三個基本體位。**不放規則表**（`*_rule`）：每個功能自己帶預設，要資料的規則表走 `makeWorldGame` 預設載入的 `dataRules(features)`。
  - `worldFor(features, pack?)`：拿掉功能之後的世界：沒有人定義的內容種類整個濾掉，引用的東西跟著不見的幾筆也濾掉；回傳 `{ pack, dropped, droppedEntries }`（逐一拿掉每個功能的測試靠它，見第 6 節）。
  - `makeWorldGame({ without?, noRules?, noGear?, base?, … })`：帶著 `TEST_WORLD`、全部功能（`allFeatures()`）、主角的武器（`TEST_GEAR`：骰數特別多的一把槍，假兵種一碰就倒；真的裝備要組裝，冒煙不測那一段）與資料的規則表（`dataRules`）的一局，AI 關著；`without` 拿掉幾個功能。只有工廠的狀態，沒有情境的步驟。
  - `makeCityGame()`：建好角色（`CITY_PC`）、站在起點的街區（塔下的西口）、租了住處；星期日上午 10:00，帳戶 500、現金 300。`makeCommissionGame()`：強主角（`STRONG_PC`）、中間人桌上的第一件委託已經接了（付現金）、名冊上的行者（`makeRunner()`，分紅）已經進隊（隊伍兩個人）、站在市場；還沒出發；回傳多 `job`、`fixer`、`runner`。兩者的種子預設是 7、6（選的是踩點會過的種子）。
  - 小工具：`walkTo(game, 標記 或 [x, y])`（走到版面上的一個標記，走不過去丟錯並寫出原因）、`walkAcross(game)`（穿過這條街，一定經過一個「每走十格」的觸發點）、`passTime(game, 分鐘)`、`passUntil(game, { day, hour })`、`untilIdle(game)`（把引擎開起來的事件視窗選第一個選得了的選項、成人場景按「停下」、戰鬥打到分出結果並結算，一直做到沒有活動；等著選的戰敗不處理）、`fightOut(game)`、`markerAt(game, id)`。
  - 步驟（`steps.ts`，冒煙與種子重播共用）：`playStage(game)`（一個副本階段強攻到底：選面、選分支、走到保全崗、打贏、拿東西走到撤離點）、`engage`、`rideTo`、`surrender`；步驟表 `M2_STEPS` 與 `doStep(game, 名字, 參數)`（`walk`、`pass`、`pass_until`、`flag`、`rent`、`ride`、`buy`、`work`、`sleep`、`until_idle`、`offer`、`scout`、`muster`、`go`、`stage`、`retreat`、`surrender`、`accept_defeat`、`rewind_stage`）。
  - `flow(名字)`：冒煙的「斷在哪一步」。`await f.step('步名', () => …)`，任何一步丟錯（含 `expect` 沒過），訊息開頭寫「冒煙「條」斷在第 n 步「步名」（前面做完：…）：原因」。
  - 兩個陷阱：工廠做的主角沒有橋參數，第一次讀檔會被補上一份（`save.repair`），讀檔前後的狀態就不一樣——`CITY_PC`、`STRONG_PC` 已經帶了；街區之間的出口站著的那一格不算「走進去」，要先離開再走回去。
- M3 加的（`src/testkit/worldNet.ts`、`scenariosNet.ts`、`netPlay.ts`；dev/work/M3-smoke.md）：**假世界多了內海的幾筆**，加上內海的具名情境與小工具。單一功能的驗收測試照舊各自帶最小假資料，不用它。
  - 內容（`worldNet.ts` 的 `netContent()`，`testWorld()` 把它併進 `TEST_WORLD`；每一種只放驗主幹用得到的最少幾筆）：甲板兩副（`dk_tw_ii` II 級六槽；`dk_tw_rent` 租用的 I 級）、構裝七個（`cs_tw_gun`、`cs_tw_blade`、`cs_tw_jam`、`cs_tw_guard`、`cs_tw_probe`，加新手組的兩件比賽版 `cs_tw_gun_rent`、`cs_tw_blade_rent`）、一支腳本（`it_tw_script`：回填包）、一支快駭程式（`qh_tw_zap`）、野良幫（`f_gang`，蜂巢的那個勢力）的四種蕾絲（`en_tw_white`、`en_tw_pink_m`、`en_tw_pink_e`、`en_tw_gate` 粉蕾絲的首領當閘門守衛；`mods.load` 壓到 0.5、攻擊與防火牆壓低：一碰就倒）、一區小一點的子網（`tw_subnet`，9 × 7；委託的階段一場遭遇、一個陷阱、一個休息點、沒有巡邏；自己去挖只有守閘門那一場）、一種設施類型（`nf_tw_office`，兩層）、主面是內海的委託類型 `t_tw_steal`（`airgap: 1`）與一件寫好的四階段副本 `cm_tw_net`（前兩階段現實與內海都可選、第三階段現實拿到 `tw_airgap`、第四階段內海下載兩次而且是隔離區；現實面用 `tw_room`，內海面都寫 `lace: pink`）、一件 `pinned` 的戰敗事件 `df_tw_pinned`（算委託失敗；蕾絲自己寫 `defeat`，所以副本不必指定）。第二波：潛艙店（塔下的 F3，`fac_tw_pod`，帶 `dive`）、兩筆去處（`ns_tw_dig` 要有甲板、`ns_tw_guest` 訪客也進得去）、迷宮館的小表（`maze_rule` 新手組一種、館方發 `dk_tw_rent` 與比賽版構裝、每層只有守閘門的那一場；`maze_table` 兩筆固定給籌碼）。另一位中間人 `fx_tw_netbroker`（站在市場，門路是 `t_tw_steal`）；`TEST_NET_OFFER`（testkit 的功能，回答 `fixer.offers`）讓他桌上多一件寫好的 `cm_tw_net`。**假世界現在有兩份「規則表」例外**：三個 `jam_*` 的 `battle_status`（干擾的構裝載入時要，資料也有同樣三筆）與 `maze_rule`（新手組要能用假世界的構裝；資料的 `kit` 是空的）。
  - `worldFor` 多兩種濾法（M3）：格式不合的筆（例：構裝工具的效果 `load` 是 `combat` 註冊的）與第二段（`ready`）檢查不過的筆（例：腳本的效果 `net.ram` 是 `netcombat` 註冊的）整筆濾掉並記在 `droppedEntries`。**改假世界要看 `worldFor(worldFeatures())` 的 `droppedEntries` 是空的**（`m2-world.test.ts`「沒有拿掉任何功能時濾掉的是空的」守著）：內容寫壞（例如蕾絲首領寫了 `kind: 'program'` 又寫 `color`）會被當成「這個功能被拿掉」濾掉，不會丟錯。
  - 具名的情境（`scenariosNet.ts`）：`makeNetBattleGame({ foes?, color?, noBattle? })`（四個有甲板的化身：主角 `NET_PC` 加三個隊友，對四隻粉蕾絲，遮蔽「中」，已經開打；主角第一個輪到；種子 5）、`makeNetCommissionGame({ offer? })`（接了掮客桌上寫好的四階段內海委託、付現金；隊伍是主角加名冊上的行者，兩個人都有甲板；站在市場；還沒出發；種子 6；`offer: 'generated'` 是接桌上照類型生成的第一件）、`makeDiveGame({ noDeck? })`（站在潛艙店 F3、有自己的甲板、現金 500；種子 4；`noDeck` 是沒有甲板的人，租用）。三者都帶 `TEST_NET_ADMIN`（有 `actor.ext.test_admin` 的角色開戰時 `unit.ext.net.admin` 是那個數字並加 `admin`、`netrunner` 標籤：管理行動的真正來源是技能樹的內海欄，那一段有 abilities 自己的測試；冒煙只要戰鬥裡有人做得了管理行動）。`equipParty(game, ids)` 走真正的 deck 報告（`deck.install`、`deck.scripts`）給隊上的人裝構裝（第一個人全套，其他人槍加防護），穿甲板用 `wearDeck`（見下一條）；`netInventory(n)` 是背包要有的東西。
  - **`wearDeck(k, state, actor, uid)`、`unwearDeck(k, state, actor)`**（`src/testkit/wearDeck.ts`；M4-cyber-deck 之後；dev/adr/0019「實作補記：M4-cyber-deck」）：回傳報告草稿，讓測試「一開始就穿著（或拿掉）一副甲板」。沒有人掛 `deck.source`（沒裝 `cyberware` 的局）走 `equipDraft`（來源 `own`、報告 `deck.equip`，M3 的樣子）；有人掛（全部功能的局）直接把背包裡那一疊放進腦部（`actor.ext.cyber` 多一件 `kind_of: 'deck'`、`slot: 'brain'`，報告 `test.wear_deck`；不經手術：不收費、不花時間、不休養、不要診所與橋），沉溺成本照 `pieceSink`（內容那一筆的 `sink_cost`，沒寫是規則表 `deck_sink_default`）記在那一件上並把角色的沉溺補到新的下限，來源是 `implant`。**全部功能的局裡不要再直接呼叫 `equipDraft`**（一律回 `IMPLANT_ONLY`）；要測「背包甲板的裝上、換副、卸下」本身（`equipDraft`、`equipBlock`、`deckView().decks`）就用不含 `cyberware` 的局（`makeNetBattleGame({ without: ['cyberware'] })` 或自己 `createKernel` 不放它），要測手術就用真的 `cyberware` 的 `installDraft`（`tests/features/M4-cyber-deck.test.ts`）。斷言甲板來源時：全部功能的局是 `implant`，沒裝 `cyberware` 的局是 `own`。
  - 小工具：`netWalkTo(game, 節點的 id | 'entry' | [x, y])`、`netWalkCell`（路上踩到陷阱停在半路會接著走；戰鬥開了交給呼叫的人）、`netWalkRounds(game, n)`（在入口與旁邊一格之間來回走 n 個探索回合，被定位倒數用）、`netUse(game, 做什麼, 節點?)`（`fight`、`sneak`、`descend`、`pass`、`download`、`rest`……）、`standBeside`、`netMarkers`；`playNetStage(game, { branch?, noFace?, stopAt?: 'foe' | 'gate', layers?, allowLoss?, checkpoint? })`（一個內海階段強攻到底：選面、選分支、走到遭遇旁邊開戰、打贏、通過閘門；目標是下載的走到目標上做滿；`stopAt` 走到就停、`layers` 只走幾層、`checkpoint('download')` 在第一次下載之後叫）、`playMaze(game)`（迷宮館三層：機關、遭遇、寶箱、閘門，擋路的先處理）、`refitForRookie(game)`（把構裝換成新手組的比賽版；**潛入中不能換構裝，要在潛入之前**）、`mazeSignUp`、`diveIn`；`prefixProblems(game)` 與 `M3_ACTION_PREFIXES`（報告的前綴清單）。
  - **內海戰鬥的我方由 `playNetOut` 出手**（`netPlay.ts`）：有攻擊構裝就打、手上的破損了就換、RAM 不夠就回填、其餘結束回合；敵方照常 AI。`fightOut`／`untilIdle` 遇到內海的戰鬥自動走它。原因是 `playOut`（雙方都 AI）讓我方化身自己打時，構裝破損之後 AI 不會換（`net_swap` 沒有 `aiScore`，dev/bugs/B023），整場會拖成僵局。
  - `TEST_GEAR`（主角的現實武器）現在只在現實的戰場給（`mode === 'net'` 不給）：內海的武器是甲板上的構裝。
  - 範圍：內海的戰鬥在核心的測試用 `BATTLE_SETUPS.net`、`TEST_NET_COMBAT`（上面 M3 加的那一段）；只有要所有 M3 功能一起跑才用這裡的情境。
- 「像副本」的流程（測撤退、委託失敗、`rewindToStage`）：`makeGame({ features: [TEST_COMBAT] })`，先提交一份第一筆是 `{ op: 'snapshot.take', kind: 'entry', owner, label }` 的報告、再提交 `kind: 'stage'`（帶 `replace: true`）的報告，`game.startBattle(BATTLE_SETUPS.hopeless())` → `playOut` → `await game.finishBattle()` 就停在等著選的戰敗；範例在 `engine/tests/core/shell-m2.test.ts` 的「Game.rewindToStage」。帶 `rewind` 的報告、`game.commitNarrated(草稿, { mode })`（`makeGame({ fake: true })` 看服務商收到的請求：`sectionOf(req, 'mode')`、`req.adult`）的範例在同一個檔。

- M4 加的（`src/testkit/worldBody.ts`、`scenariosBody.ts`、`scenePlay.ts`、`curtainPlay.ts`、`saveCheck.ts`；dev/work/M4-smoke.md）：
  - **`bodyWorld()`**（`worldBody.ts`）：TEST_WORLD（含 M3 的內海）加 M4 的幾筆，全部是假資料、文字中性，不放進 `engine/data`；每次給新的複本。診所區 `tw_ward`（接在市場的西口後面：診所街 `tw_clinics`＝正規診所、無照診所、黑診所、調校診所；店街 `tw_shops`＝槍店、同人攤（同人社團，帶未登錄零件的委託台）、原廠櫃檯、互助診所（戒斷）；大廳 `tw_hall`＝拍賣行、感官擂台、療養院、街上的簾口 F4）、金庫街 `tw_vault`（等級 3 的區：中間人 `fx_tw_vault`，報酬欄帶未登錄零件的 III 級委託）、暗礁的簾口（net_site `ns_tw_curtain`，潛入之後選；B030、B031 的重現用）。內容：橋兩座、義體七件（義眼、義臂、皮下裝甲、反射加速器 III、藥泵、生體獸耳、光紋刺青）、零件十七個、手槍的設計圖、併發症兩筆與殘響、藥三種（雲絲、鎮靜劑、抑制劑）、調校兩種、惡意韌體兩種與流竄 AI 一個加登入與長休各一件蠱惑事件、夜課六個（五個分支）與兩個體位（三人的 `pos_tw_trio`）、契約的指令事件與持約人的事件、簾後館兩個夜（兩個文化各三種雙形象的敵人、規則表每一幕一場遭遇、三張表、落幕的事件五件加 `_plain`）、未登錄零件的小規則表（報酬機率 1）與四筆預設清單、拍賣行「白槌」與八件拍品與四位競標者與一位寫推薦函的 NPC、一位教義體學的 NPC、建角的出身與特質與生命軌跡每張表兩條。規則表（`*_rule`）只放為了主幹走得通改的幾筆：`unreg_rule`、`curtain_rule`、事件範圍 `contract` 與 `rogue_ai`（觸發機率 1）。
  - **`makeBodyGame(o)`**：帶著 `bodyWorld()` 與全部功能的一局（`makeWorldGame({ world })`；`WorldGameSetup.world` 是新加的選項）。強主角 `BODY_PC`、站在診所街、帳戶 20,000、現金 2,000；`noGear: true`（要主角的武器 TEST_GEAR 給 `noGear: false`）；`scenario: 'beforeCreation'` 加 `at: null` 是還沒建角（建角的主幹用）。小工具：`standAt`、`giveProduct`、`giveItem`、`giveMoney`、`installAtClinic`、`applyEffects`（內建來源的一串效果走和事件一樣的路）。
  - **場景的小工具**（`scenePlay.ts`）：`sceneCast`、`giveInsight`、`openScene`、`sceneDo`、`sceneEndTurn`、`sceneRounds`、`stopScene`（回傳每個人的沉溺與橋參數變化，給「結算在範圍裡」用）。**簾後館**（`curtainPlay.ts`、`makeCurtainGame`、`curtainPrelude`、`curtainEnter`）：`playCurtainRun`（一層一層打遭遇、順手做點單與賞箱、過閘門；擋路的遭遇先跳過）、`playNetSmart`（內海戰鬥的玩家，比 `playNetOut` 多會用工具構裝、不拿干擾打）。**存讀**（`saveCheck.ts`）：`roundTrip(game, 標籤)`。
  - **報告前綴**：`M4_ACTION_PREFIXES`（`scenariosNet.ts`）＝ M3 的清單加 `cyber`、`craft`（含 `craft.salvage`、`craft.swap`）、`medical`、`drug`、`sink`、`lure`、`malware`、`tuning`、`contract`、`nightclass`、`arena`、`curtain`、`unreg`、`auction`、`enemies`（`enemies.dissect`）、`creation`；`prefixProblems(game)` 預設用它。
  - **十個具名的情境**（`scenariosBody.ts`，每一個用真的功能做出來）：`makeRecoveringGame`（剛裝完義體在休養）、`makeHiddenSinkGame`（沉溺 65 而且藏著）、`makeDependentGame`（依賴一種藥）、`makeBoundGame`（債務契約、佇列兩條）、`makeHolderGame`（持有一個契約人）、`makeTrioSceneGame`（三個人的場景進行到第三回合）、`makeCurtainAct2Game`（簾後館第二幕、場熱 65；非同步）、`makeLegacySceneGame`（M2、M3 的兩格寫法的場景在進行；M3 存檔「甲板放在背包裡」那一半使用者 2026-11-25 裁決不做搬移，所以沒有）、`makePartsGame`（一件未登錄零件等著交貨、另一件訂做中）、`makeAuctionSecondLotGame`（拍賣進行到第二件、主角是最高的人）；`tests/smoke/m4-scenarios.test.ts` 逐一驗。
- M5 加的（`src/testkit/scenariosMedia.ts`、`opinionPlay.ts`、`scenariosHome.ts`、`scenariosM5.ts`、`worldMedia.ts`、`worldHome.ts`；dev/work/M5-smoke.md）：**M5 的具名情境與自動打法**，全部建在 M4 的假世界上（`makeBodyGame({ world: mediaWorld() })`：`bodyWorld()` 加 `MEDIA_CONTENT`〔帶舞台的地下室、住宅街與三級的家的版面、八件家具、兩件輿論委託〕與能錄影的義眼設計圖 `REC_EYE`；放在 `world` 而不是 `content`，拿掉功能時 `worldFor` 才會把它的內容一起濾掉）。AI 一律關著（AI 那幾條冒煙給假的服務商）。規則表由資料（`dataRules`）載。
  - `MEDIA_SETUPS.recorder()`：主角用 `cyber_install` 效果裝上一隻義眼（設計圖 `effects: [{ stat: 'rec_grade', amount: 3 }]`，錄影只認義體）、租了住處、開了頻道（訂閱 1,200、公信力 55、自有預算 3,000）、隊上一位主播路數 2 階的夥伴（`ANCHOR_BUDDY`）；種子 8。`MEDIA_SETUPS.library()`：上面那個加素材庫五段素材（五種類型、品質 1～5、剩餘次數 3、2、1、0、3）與兩支片（煽情、揭弊；用 `cut` 剪的，所以來源的次數照規則扣過）。`MEDIA_SETUPS.idol()`：偶像路數 3 階的夥伴（`IDOL_BUDDY`）、人氣 45。`SMOKE_STAGE`（內容）是帶舞台的設施（`fac_smoke_basement`，街區 `tw_smoke_stage` 的 F1），給公演用。`RECORDER_STUB`：義體被動效果的替身（角色 `ext.rec` 當 `rec_grade`），潛艙店與簾後館的情境不走診所裝義體時用；`SMOKE_BATTLE`：冒煙用的小戰鬥；`CURTAIN_NO_LIVE_HEAT`：簾後館的規則（每一幕一場遭遇、`heat.live: 0`，比開播與沒開播兩趟的館方打賞時用）。
  - `OPINION_SETUPS.basic()`：素材庫的一局加自己發起的議題（引爆、涉及野良幫與醜聞）、強度 2 的對手（`OP_FOE_BASIC`：放消息要等到第 99 回合，也就是基本牌打得贏；會動手的對手見 hard）、帶兩支片進牌庫；回傳 `{ game, setup }`，開戰用 `game.launch('opinion', setup, { by: 'shell' })`。`.hard()`：強度 3、會追擊、會收買（第 2 回合起）、會找上門（第 3 回合起）。`.commission({ lose? })`：中間人桌上多一件三階段、主面是輿論的委託（第一階段現實或輿論〔輿論短戰、對手不動〕、第二階段現實〔辦公室副本的一場〕、第三階段輿論），已經接好、站在市場、還沒出發；`lose: true` 是最後一階段對手強度 3 追擊（`opinionPlay` 打不贏，停在等著三選一）。（`TEST_OPINION_OFFER` 讓中間人 `fx_tw_broker` 桌上有那兩件。）
  - `opinionPlay(game, policy?)`：照簡單的策略把一場輿論戰打完：每個回合先把出得起的牌都出（要選格子的設防選第一格）、再能佔就佔（分數最高的先佔）、然後結束回合；對手開價收買、被找上門、等著三選一照 `policy`（`bribe`、`lost: 'stop' | 'retry' | 'back' | 'accept'`、`settle`、`until`〔每一輪開頭檢查，打到一半存檔用〕）。回傳 `{ stop: 'done' | 'ended' | 'lost' | 'stopped' | 'none', reports, cards, captures, turns }`。每一步都是真的提交。
  - 第二波：`HOME_SETUPS.furnished({ noLodger? })`：租了住宅街的單位、升到二級（工期過完）、六件家具擺好（床、沙發、植物、招牌、置物箱、工作台；`FURNITURE_AT` 是座標）、名冊上的艾咪留宿（`noLodger` 不要，床位留給契約人）；`HOME_SETUPS.shop()`：三級、一樓開著酒吧、名冊上的鮑當店長；`AWAY_SETUPS.out()`：艾咪打工、鮑盯梢派出去了、第 6 天（週日）22:00。`homeBase()`（二級、沒有家具）、`furnishHome(game)`、`joinRoster(game, id)`、`HAND`（艾咪、鮑）、`HOLDER_NPC`（持約人情境的阿音，一直在局裡，沒有契約時只是路人）。
  - 種子重播（`scenariosM5.ts`）：`makeM5Named(名字)`（`m5_recorder`、`m5_library`、`m5_idol`、`m5_opinion_basic`、`m5_opinion_hard`、`m5_commission`、`m5_commission_lose`、`m5_home`、`m5_away`）與 `M5_STEPS`、`doStep5`（repro 的 `type: 'm5'`）：M4 的全部加上 `battle { live? }`、`convert_last`、`cut_last { angle }`、`episode { show }`、`post_last`、`slot { kind, hours }`、`opinion_start { hard? }`、`opinion_play { until_round?, lost? }`、`retry_battle`、`go_job`、`face { face, branch? }`、`play_stage`、`pass_monday { day? }`。固定檔 `tests/fixtures/repro/m5-media.json`、`m5-opinion.json`、`m5-commission.json`；重錄的腳本 `tests/helpers/record-m5-repro.ts`（暫時改名成 `.test.ts` 再跑）。`M5_ACTION_PREFIXES`（M4 的清單加 `media`、`channel`、`live`、`social`、`opinion`、`idol`、`away`、`shop`、`text`）給 `prefixProblems(game, M5_ACTION_PREFIXES)`。


## 2. 探針介面
- 在 L3～L5 開唯讀的觀察點：提交報告前後、每一個掛鉤被呼叫時、登錄表註冊時、任務鏈每一步的狀態變化。
- `probe.start()` / `probe.stop()` 回傳一串事件；正式版建置時不啟用、不影響效能。
- 事件帶時間順序、來源模組、內容的快照。

## 3. 假的 AI 服務商
- 實作和真的服務商同一個介面。
- 劇本模式：照測試給的回應依序回傳。
- 對抗模式：壞掉的 JSON、超出上限的數值、不存在的 id、少欄位、多欄位、拒絕（refusal）、逾時、串流中斷、`asked` 對不上、少交 `<covered>`。
- 自動模式的任務（M4-core-scene-ai 加的六個成人場景任務與 `relate`、`reward` 的場景收尾形式）：`goodReply` 照請求的 `<input>` 回合規的結果。成人場景的對抗劇本不放進 `ADVERSARIAL_MODES`（那一組會被每個任務的測試逐個跑），另外放 `SCENE_ADVERSARIES`（`turn_stop`、`turn_other_circle`、`sink_over`、`gate_bad_nature`、`tendency_untouched`、`talk_over`）：`sceneAdversary(名字)` 是一份壞的回應，`sceneScript(名字)` 排成幾份（自動重試也拿到同一份壞的），用法 `new FakeProvider({ byTask: { sink: sceneScript('sink_over') } })`。
- 自動模式再加 `design_part`（M4-core-part-ai；未登錄零件的起名）：`goodReply` 回名字「測試件」加流水號的國字（流水號取 `<input>.id` 裡的數字，每一件不同）、說明與怪癖各一句、沒有數字（框架沒有怪癖時 `quirk` 是空字串）。對抗劇本同樣不放進 `ADVERSARIAL_MODES`，另外放 `PART_ADVERSARIES`（`bad_json`、`name_digit`、`name_dup`、`desc_long`、`extra_stats`、`refusal`）：`partAdversary(名字, req, { dup? })` 是一份壞的回應（`name_dup` 的 `dup` 是內容裡一個零件的名字，沒給就用 `<input>.samples` 的第一筆），`partScript(名字, { dup?, times? })` 排成幾份，用法 `new FakeProvider({ byTask: { design_part: partScript('desc_long') } })`；`design_part` 自己固定重試 2 次，所以一個劇本最多被請求 3 次（`refusal` 一次）。
- 自動模式再加 `intent` 與 `text`（M5-core-ai；判讀與文字槽的通用任務）：`intent` 每一欄回 `<input>.fields` 清單的第一個（那一欄要挑 min 個就挑前 min 個）；`text` 每一欄回固定的一句 `AUTO_TEXT`（超過上限就截短；有 `lines` 的欄回句數下限那麼多句）。十種對抗模式對這兩個任務也有意義：`bad_json`、`over_cap`（挑太多／超長）、`unknown_id`（判讀：清單以外的值）、`missing_field`、`extra_field`（文字槽：夾帶 `viewers`、`heat` 數字欄位）、`refusal`、`timeout`、`stream_break`；`asked_mismatch` 與 `no_covered` 對它們不適用（回合格的）。名字不在清單裡這種對抗要看遊戲裡的角色，用自己的劇本（`byTask.text`）。劇本的回應可以帶 `delayMs`，讓背景的任務在途中停一下（測讀檔、回退、同一格排隊）。
- 記錄每一次收到的請求，讓測試檢查請求裡有沒有 `<results>`、`<previous_error>` 等；請求的 `adult` 欄位記下它走的是不是成人路由。

## 4. 種子重播
- 測試失敗時把種子、初始狀態的建構方式與輸入序列存成 `engine/tests/fixtures/repro/<id>.json`。
- 一個共用的測試（`tests/repro/replay.test.ts`）會自動把 repro 資料夾裡的每一份重播兩次（結果的雜湊要一樣、不變式沒有違規），再對照 `expect`（`paths`：狀態裡幾個位置的值，或 `hash`、`throws`），變成回歸測試。
- M2 加的：`setup.named`（`city`、`commission`：具名的情境，見第 1 節；`scenario` 與 `features` 不用寫）與輸入 `{ "type": "m2", "do": "<步驟名>", …參數 }`（步驟表 `M2_STEPS`，見第 1 節）。固定檔有兩份：`m2-city.json`（走到另一區、搭地鐵、買東西、打工、中途存檔讀檔、睡一覺跨週一）與 `m2-commission.json`（踩點、出發、三個階段、中途存檔讀檔、做完入帳）。`expect.paths` 只記時間、錢、`rng.cursor`、位置、隊伍與背包：改了規則、功能多發了一份報告不會讓它紅，骰面或結算變了才會。要重錄：照 `tests/smoke/m2.test.ts` 的流程跑一遍，把這幾個位置的值抄進去。
- M3 加的：輸入 `{ "type": "m3", "do": "<步驟名>", …參數 }`（步驟表 `M3_STEPS` ＝ `M2_STEPS` 加六個：`net_stage { branch?, no_face?, layers?, stop_at?: 'foe' | 'gate', save_at?: 'download' }`、`net_walk { to }`、`net_use { what, at? }`、`net_logout`、`dive { op: 'enter' | 'go' | 'exit', site? }`、`maze { op: 'refit' | 'enter' | 'play', bracket?, seed? }`；細節在 `src/testkit/steps.ts`），`setup.named` 多 `net_commission`（`makeNetCommissionGame`）與 `dive`（`makeDiveGame`）。固定檔兩份：`m3-net-commission.json`（出發、第一階段內海走到遭遇旁邊、`net_walk` 退回入口、再走一次、存檔讀檔、開戰、`until_idle` 打完、通過閘門、兩個現實階段、第四階段內海下載到一半存檔讀檔、入帳；`expect.paths` 是時間、錢、`rng.cursor`、位置、隊伍、背包）與 `m3-dive.json`（換比賽版構裝、潛入、自己去挖走完一層登出、再進去、存檔讀檔、迷宮館報名、存檔讀檔、走完三層、登出）。要重錄：改了假世界的內容（骰面、數字會變）之後 `tests/repro/replay.test.ts` 會紅，失敗訊息裡有新的值，確認是預期的改動就抄進 `expect.paths`。給下游的失敗重現（B024）放 `tests/pending/fixtures/`，不放 `tests/fixtures/repro/`（後者每次主套件都重播，會讓主套件變紅）。

- M4 加的：輸入 `{ "type": "m4", "do": "<步驟名>", …參數 }`（步驟表 `M4_STEPS` ＝ `M3_STEPS` 加 `create { draft }`、`give_product { bp, uid }`、`give_item { id, qty? }`、`give_money { cred, cash? }`、`stand { block, marker }`、`install { uid, via, side? }`、`effect { effects, actor? }`、`drug_use { item }`、`detox { drug }`、`insight { n }`、`night_learn { id }`、`scene_open { setup }`、`scene_do { input }`、`scene_end_turn`、`scene_stop`、`tutor { npc, skill }`、`order { part_type, grade, want?, quirk? }`、`deliver { id? }`、`contract_choose { how }`）；`setup.named` 多 `body_creation`（還沒建角）、`body_scene`（四位 NPC）、`body_contract`（定力很低的主角）、`body_market`（帶主角的武器、站在市場）。固定檔四份，都是基準（不是 bug）：`m4-body.json`（建角 → 裝義臂 → 休養 → 存讀 → 吃兩劑雲絲 → 戒斷 → 存讀 → 戒斷療程）、`m4-scene.json`（學夜課 → 一對一 → 三人與換圈 → 單人，中間存讀）、`m4-contract.json`（簽債務契約 → 收到指令 → 抗拒 → 存讀 → 過幾天）、`m4-market.json`（訂做 → 存讀 → 三天後交貨 → 學義體學）。簾後館的一趟與拍賣、委託報酬那一條沒有錄成固定檔（要打好幾場戰鬥／要走完整個委託，步驟表還沒有對應的步驟）：它們在 `tests/smoke/m4-curtain.test.ts`、`m4-market.test.ts` 裡逐欄比「中途存讀」與「不中斷」的 `stateHash`，每一條都有。固定檔的重錄用 `tests/helpers/record-m4-repro.ts`（檔頭寫了跑法）。
- 中途存讀：每一條 M4 主幹在檢查點呼叫 `roundTrip`（存檔、讀檔、狀態雜湊讀前讀後一樣），再把整條主幹跑兩遍（一遍有檢查點、一遍沒有）比最後的 `stateHash`；身體、成人場景、契約（契約人）、簾後館（一趟與落幕）、市集與工藝（訂做、報酬零件）各一組。

- M5-core-ai 加的：背景的文字槽（`Game.fillTexts`、報告的 `texts` 代辦）寫回去的那份報告是 `kind: 'system'`、`action: 'text.fill'`，不進回退步數、不推進亂數：重播比對狀態位置與雜湊時，`text.fill` 照 `system` 類的報告處理（固定檔的 `expect.paths` 不含報告數，所以多一份不讓它紅）；重播時 AI 是假的服務商的固定劇本，背景的填字用 `await game.textsIdle()` 等它做完再比。

## 5. 分層檢查腳本
- 掃描 import，違反 CODESCAN 第 3 節的規則就讓測試失敗（L6 之間互相 import、下層 import 上層）。`src/testkit/layers.ts` 的 `checkLayers`，測試在 `tests/core/layers.test.ts`。
- M2 加的（dev/adr/0016 第三節；不變式第 107 條）：`checkExtReads` 掃 `features/` 底下有沒有「讀或寫別的功能的 `state.ext.<鍵>`」（`state.ext.鍵`、`state.ext['鍵']`、`state.ext[常數]`、報告的 `{ op: 'ext', key }`；鍵是誰的看哪個功能寫了 `const EXT = '鍵'`；`actor`、`unit`、地圖實例、`origin` 的 `ext` 不算）。測試用真的原始碼、故意寫的反例，以及「在真的原始碼上加一個違規的檔案」都驗過。同一個檔還守著 M2-plan 的兩條規定：每個功能的資料夾都在 `FEATURES` 裡、各功能的驗收測試不 import `engine/data`。
- M3 加的（`src/testkit/layers.ts`；測試在 `tests/core/layers.test.ts`「M3 每一張都適用的規定」；dev/work/M3-plan.md 規定第 2、3、6、7 條）：`checkCoreOnlyImports(files, 功能的名字)`（`deck`、`netcombat`、`netrun`、`dive`、`maze` 只 import 自己的檔案與核心）；`scanActionDefs` 與 `checkActionModes`（`features/` 底下每一個戰鬥行動的定義都寫了 `modes`：掃物件字面最外層同時有 `owner`、`group`、`run` 的；核心自己的兩個行動在 `core/battle`，不在範圍）；`checkGridWorldGuards(files, 功能的名字)`（`netrun`、`maze`、`explore` 的 `k.grid` 處理函式前 600 個字裡先看是哪個世界的地圖：`isNetMapKind`、`inRun`、`hereOf`、`isMazeInstance`；只是轉給同一個功能裡別的函式的，看那個函式）。三個檢查都用真的原始碼、故意寫的反例、「在真的原始碼上加一個違規的檔案」驗過，也驗過「寫錯功能名字會紅」（不會變成什麼都沒掃）。`checkExtReads` 掃得到的鍵多了 `netrun`、`dive`、`maze`（三個功能的 `const EXT`），別的功能讀或寫它們抓得到。同一個檔還守著 M3 規則表與區的內容種類都是 `overridable`、M3 各功能的驗收測試不 import `engine/data`。

- M4 加的（`tests/core/layers.test.ts`「M4 每一張都適用的規定」；dev/work/M4-plan.md 規定第 3、4 條）：十四個新功能資料夾（`cyberware`、`craft`、`medical`、`drugs`、`sink`、`lure`、`malware`、`tuning`、`contract`、`nightclass`、`arena`、`curtain`、`unreg`、`auction`）都只 import 核心（`checkCoreOnlyImports`）、都在總表 `FEATURES` 裡、沒有一處讀寫別的功能的 `state.ext.<鍵>`、彼此沒有互相 import。

## 6. 四種測試

### 冒煙（engine/tests/smoke/）
固定種子、AI 關閉。主幹隨批次長大：
- M0：開新遊戲 → 建角 → 空房間的自由行動 → 存檔 → 讀檔 → 回退
- M1 加：一場現實戰鬥打完、戰敗事件（略過版）。核心版在 `engine/tests/smoke/m1.test.ts`（測試用的行動表與具名的情境）；功能版在 `engine/tests/pending/M1-smoke-features.test.ts`，M1 的功能工單做完之後搬進 `tests/smoke/`
- M2 加（`engine/tests/smoke/m2.test.ts`、`m2-world.test.ts`、`invariants-doc.test.ts`；固定種子、AI 關著，用 `TEST_WORLD` 與全部功能；每一條是一串有名字的步驟，斷了會寫出斷在第幾步）：
  - 城市：走到另一區 → 搭地鐵 → 進店買東西 → 打工一班 → 睡一覺 → 跨過週一付帳單
  - 事件：走路觸發一件街頭事件 → 選帶檢定的選項 → 效果生效（要旗標；沒有旗標不會被打擾）
  - 場景：帶場景的事件 → 進場景 → 說話、主導、停下 → 結算
  - 委託：看委託 → 接案 → 踩點一次 → 召集 → 進副本 → 三個階段各選面與分支、走地圖、打贏 → 做完入帳（報酬、抽成、分紅對得上）
  - 撤退：走完一個階段 → 撤退 → 時間、錢、背包、旗標回到出發之前，紀錄留著並標成被收回，委託還在手上可以再出發
  - 戰敗：副本裡投降 → 戰敗事件（兩段）演完 → 接受 → 委託失敗、回到進去之前；另一條選「回到這個階段開始時」，再把委託走完
  - 週一在副本裡：記成到期、出副本之後才結算；撤退時跟著回去
  - 存檔讀檔：每一種活動的中途（車上、事件視窗、場景、戰鬥、等著選的戰敗）；整條主幹在城市做完與副本第一階段做完各存一次，最後的狀態和沒有中斷的一樣
  - 整體：整條主幹的每一份報告前綴都在 0016 第七節的清單裡、不變式（`observed`）沒有違規；兩份種子重播的固定檔在、步驟名對得上
  - `m2-world.test.ts`：`TEST_WORLD` 帶全部功能載入（嚴格模式）；`FEATURES` 的每一個功能逐一拿掉，其餘照樣載得起來（引用沒斷）、開新局、自由行動、回退、存檔讀檔、時間過一個週一都照常；每一個功能拿掉時濾掉什麼寫成表，新增功能或內容種類時這張表會紅
  - `invariants-doc.test.ts`：`dev/invariants.md` 的編號連續、每一條有出處與哪裡驗、寫的測試檔存在
- M3 加（`engine/tests/smoke/m3.test.ts`；`m2-world.test.ts` 補 M3 的拿掉；固定種子、AI 關著，用 `TEST_WORLD`——內海的幾筆在 `worldNet.ts`——與全部功能；每一條是一串有名字的步驟，斷了會寫出斷在第幾步）：
  - 內海戰鬥：開打 → 換檔 → 攻擊到一隻過載（閃斷）→ 回填 → 管理行動造牆 → 釘住 → 打贏；另一條全員拔線（`jack_out`）
  - 委託（內海）：接案（掮客桌上寫好的四階段）→ 出發 → 第一階段選內海、走子網、打一場（主角用一次管理行動：追蹤度 +1）、通過閘門 → 第二階段選現實 → 第三階段現實拿到開路的連動 → 第四階段內海下載（隔離區）→ 做完入帳；追蹤度整趟累計對得上（第一段交回的＝副本記的＝第四段開始時的量表值；做完的 `result.trace` ＝第四段交回的）。另一條：掮客桌上照類型生成的內海委託（竊密、小型、三階段、最後是隔離區）從接案走到入帳
  - 撤退：內海階段探索中登出 → 一份 `netrun.logout` 加 `rewind`，回到進副本之前、地圖實例沒了、委託還在手上可以再出發
  - 戰敗：內海階段投降 → `pinned` 的戰敗事件 → 接受 → 委託失敗、回到進去之前、只有 `defeat` 與 `commission` 發 `activity.end`；另一條選「回到這個階段開始時」，改選現實面走完
  - 被定位：追蹤度推到 90、走三個探索回合 → `netrun.located`、委託失敗、敵對值 +5
  - 存檔讀檔：子網走到一半、內海戰鬥打到一半、下載到一半各存一次，最後的狀態（雜湊）和沒有中斷的一遍一模一樣；戰敗的三選一與被定位的倒數也存得下
  - 潛入（第二波）：潛艙店潛入 → 自己去挖走完一層登出 → 再進去是同一張圖 → 迷宮館報新手組走完三層結算 → 登出回到現實；另一條沒有甲板的人租一副（費用加押金，登出退押金）
  - 整體：報告的前綴（`M3_ACTION_PREFIXES`：M2 的加 `deck`、`netrun`、`dive`、`maze`）、不變式（`observed`）沒有違規；兩份種子重播的固定檔在、步驟名對得上
  - `m2-world.test.ts`（M3 補的）：`TEST_WORLD` 帶全部功能（含內海的幾筆）嚴格載入；逐一拿掉每一個功能的表 `DROPS` 補上 `combat`、`netcombat`、`netrun`、`deck`、`hack`、`dive`、`maze`；另有三條：拿掉 `netrun`（現實的委託照樣跑、內海的委託進不去並寫原因）、拿掉 `deck`（沒有人有 RAM、現實的快駭回到沒有甲板的樣子）、拿掉 `netcombat`（內海戰鬥只剩移動與結束回合）
  - 起頭的 `vi.setConfig({ testTimeout: 60_000 })`：走完一整趟委託要打七八場真的內海戰鬥（約 2～5 秒），機器忙的時候（別的測試同時在跑）會慢好幾倍，預設的十秒不夠（M3-maze 的〈評價〉那一條就是這樣逾時過：一個測試走三趟迷宮館，單獨跑 7 秒多；已拆成三個測試並加了逾時）
- 之後每一批加一步
整套（`npm run test:smoke`）在一分鐘內跑完：M2 加了之後約 15 秒（多個檔案同時跑；最慢的 `m2.test.ts` 約 12 秒，大部分花在真的戰鬥：每一場打十幾步、每一步一次提交）；M3 加了之後約 19 秒（`m3.test.ts` 單獨約 16 秒；最慢的三條是生成的內海委託約 5 秒、內海委託中途三次存檔讀檔約 4 秒、`m2.test.ts` 的整條主幹約 4 秒）。主套件整體的時間主要是 `tests/boundary/combat-battle.boundary.test.ts` 與 `tests/whitebox/sweep-m1b.whitebox.test.ts`，不是冒煙。

### 探針（engine/tests/probe/）
每支腳本對一個系統：建情境 → 開探針 → 執行 → 輸出事件串。

### 白箱
`vitest --coverage` 只跑目標模組；目標是分支覆蓋，不是行數。

### 邊界
fast-check 做性質測試；AI 相關的用假服務商的對抗模式。

### M4 加的冒煙與性質（`engine/tests/smoke/m4-*.test.ts`；dev/work/M4-smoke.md）
- 五條主幹（固定種子、AI 關閉；每一條是 `flow` 的一串有名字的步驟，斷了寫出第幾步）：`m4-body`（建角 → 診所裝義體 → 沉溺補到下限 → 休養過完效果生效 → 組一把槍 → 現實戰鬥開反射加速器 → 受重創 → 診所治療與手術 → 吃藥到依賴 → 戒斷）、`m4-scene`（學夜課 → 一對一 → 三人的一圈加不展開的圈與換圈 → 單人 → 潛入裡的一場 → 每場結算在範圍裡：沉溺 ±4、橋參數最多一項 +1；另有舊的兩格場景）、`m4-contract`（契約人：簽 → 收到指令 → 抗拒失敗 → 走到地方事件做完 → 逾期 → 還清；持約人：持有 → 觸發 → 調整 → 解約；長線：惡意韌體潛伏 → 發作 → 清除；蠱惑：沉溺 66 → 長休醒來的 `rest` 觸發點與潛入登入的 `login` 觸發點各發出、事件來 → 順著五次）、`m4-curtain`（邀請函 → 面談 → 報名 → 走完四幕結算；第二幕全隊投降 → 落幕 → 補演 → 記帳）、`m4-market`（學義體學到 2 級、訂做三天後交貨、報酬零件的 III 級委託 → 交貨 → 組進槍 → 拆下來同一件 → 賣掉、週四預展 → 週五進場 → 標到零件與義體、退出一件）。
- 其他：`m4-properties`（fast-check：隨機的裝拆吃藥過週一之後沉溺不低於下限、任何種子的簾後館四幕合格、未登錄零件框架合格與裝拆逐欄相同、任何種子的拍賣每一件不超過 8 回合且付的錢不超過進場時的現金）、`m4-whitelist`（場景、簾後館一趟、擂台一場、拍賣進行中逐一試每個報告前綴）、`m4-scenarios`（十個具名情境）、`m4-world`（`bodyWorld()` 全載不濾掉、逐一拿掉每個功能）。
- 已知的斷點（`it.fails` 或 `tests/pending/`）：B030、B031（簾口放在潛入裡的網內街區：報名被潛入擋下、放行後一趟的場熱與落幕不啟動；dev/bugs/）；拍賣進行中的放行清單太寬（M4-closing-notes；`m4-whitelist` 的 `it.fails`）。

### M5 加的冒煙（`engine/tests/smoke/m5*.test.ts`；dev/work/M5-smoke.md）
- 固定種子、AI 關閉（只有「AI 開著」那一條接假的服務商）；每一條是 `flow` 的一串有名字的步驟，斷了寫出第幾步；一個檔的主幹用同一局，前一條的結尾是下一條的開頭。
- `m5.test.ts`（第一波）：
  - 媒體鏈：打一場小戰鬥（多一則有錄到的紀錄）→ 轉成素材（3 次）→ 回家剪成片（素材剩 2、片 2）→ 用片開一集雜談（片剩 1、素材不動、訂閱變了）→ 用素材發一篇文（追蹤變了、素材剩 1、公信力不動）→ 直接上架（素材 0）
  - 直播：時段直播（閒聊 2 小時：推進 60 分、收播再 60 分、訂閱與打賞進帳、多一則紀錄）；戰鬥上的活動直播（打贏收播）；開播之後重來這一場戰鬥（直播當場收、標 lost、結算留著、再打一場 id 不重複、只算一次）
  - 輿論戰：自己發起（帶兩支片）→ 打完（`opinionPlay`）→ 訂閱、公信力、敵對值變了、沒有街頭信譽的變更；強度 3 的對手（拒絕收買、被找上門）走得完
  - 輿論委託：第一階段選輿論（短戰）→ 第二階段現實 → 最後一階段輿論（贏）→ `commission.finish` 與 `fixer.payout`；另一條最後一階段打輸 → 三選一各走一次（重來、回到階段開始、接受）
  - 每週：過一個週一，`channel.weekly`、`social.weekly`、`bill.settle` 各一次，再過一週各再一次；整個檔每一局的前綴都在 `M5_ACTION_PREFIXES`、主幹的不變式（`commitViolations`）沒有違規
- `m5-home.test.ts`（第二波）：回家 → 擺床與其餘家具 → 睡一覺拿到 `rested_1` → 存東西進箱子 → 出門；派工（兩個人派出去 → 過週一 → 收入在帳單、busy 拿掉、out 清空）；二級升三級開酒吧、名冊上的人當店長 → 過週一有營收；持約人（設成據點 → 住戶有他 → 派工 → 過週一照契約分帳）；擺工作台 → 在家組裝得了、難度 −1
- `m5-live.test.ts`（第三波）：迷宮館一趟開播；簾後館（街上的簾口與潛入裡的簾口各一趟）：同一個種子開播與沒開播兩趟比，館方的打賞是兩倍、拿到一段內場帶、頻道訂閱沒變、這一週沒算開過；簾後館檔期榜（走完一趟、過週一、榜結一次）；成人時段直播（開播 → 開始表演〔單人場景〕→ 演完 → 收播）；AI 開著（假的服務商：`live_plan` 判讀的結果當計畫、`footage_caption` 換了標題、品質次數不動）
- `m5-world.test.ts`：八個新功能（`media`、`channel`、`live`、`social`、`opinion`、`idol`、`away`、`home`）各拿掉一次、跑一段不涉及它的主幹；`contract`、`curtain`、`scene` 各拿掉一次，`away`、`home`、`live` 照樣跑。`m5-whitelist.test.ts`：時段直播（`battle`、`defeat`、`event`、`scene`、`live`）、輿論戰（`opinion`、`live`）、`face.opinion`（同上）、等著三選一（同上）各自放行的前綴；`live` 是每一種活動都放行的（`allowEverywhere`），列在共同的那一段。`m5-replay.test.ts`：固定檔在、步驟名對得上；輿論戰進行中、直播進行中（時段與活動各一次）、等著三選一時各存讀一次，最後的雜湊和沒有中斷的一樣。`m5-layers.test.ts`：八個功能只 import 核心且彼此沒有互相 import、`features/` 沒有 import `shell/`、ui 非測試的檔案不碰 `shell`、`testkit`；掛點表（0020 第十三節）逐列對程式（宣告有 `declare module`、答的人用 `k.hooks.owners` 對）。
- 已知的斷點（`it.fails`）：B043（ui 的兩個檔案深入功能的內部檔案）、B044（掛點表寫的幾個答覆程式裡沒有）；見 dev/bugs/。
- 時間：整套 `npm run test:smoke` 約 60 秒（M5 加了之後；最慢的是 `m5-live.test.ts` 約 30 秒：簾後館每一種簾口各走兩趟完整的四幕、每趟十幾場內海戰鬥）。
