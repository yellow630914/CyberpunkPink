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
- M6 加的（`src/testkit/battle.ts`；dev/work/M6-core-hull.md、dev/adr/0021 第一節）：**機體**（機甲、構裝體）的情境不必等 `features/mech`。`BATTLE_SETUPS.hull_duel(grade?)`：我方一人（同級的主力，霰彈槍）對一個敵方的機師（`hullPilot`：精英，生命 ×0.7、傷害倍率 0.5），雙方站第 1 格、全部暴露、不能脫離；機師的 `ext.test_hull` 由 `TEST_HULL` 在開打時（`battle.start`）用 `run.mountHull` 掛上（`makeBattleGame` 看到情境裡有人帶 `ext.test_hull`、又沒給 `features` 時自動加 `TEST_HULL`；自己給 `features` 的要自己放）。`testHull(grade?, 覆蓋?)` 是一具標準的機體（耐久＝同級精英生命 × 0.3、護甲 +4、`ap` 2、`turns` 2 ＋ 等級、回灌 20%、標籤 `machine`、`hull`、連結量 2、`owner: 'test_hull'`、武器一把 `testMechWeapon`），核心的測試直接 `run.mountHull(u, testHull(1, { … }))`；`hullPilot(grade?, { mount? })` 的 `mount` 是那一具的覆蓋。核心給畫面與功能的：`hullView(u)`、`hullBlock(u, def)`、`hullWeaponBlock(u, w)`、`hullInitProblems`、`hullPatchProblems`、`HULL_END_REASONS`、`hullFist`。範例是 `engine/tests/core/hull-m6.test.ts`；機體的不變式是 `dev/invariants.md` 第 824～837 條。
- M6-smoke 加的（`src/testkit/m6/`：`world.ts`、`mech.ts`、`scenarios.ts`；dev/work/M6-smoke.md）：**M6 的具名情境**，全部是 `makeBodyGame({ world: m6World() })`（`mediaWorld()` 加 `m6Content()`：機甲的武器與骨架、零件、機師路數、四號塔一帶的街區與設施、示意線「何伯的鑰匙」與灰塔二樓那一條、何伯、咖啡店的 issue 制服與打工、網內的區與固定子網、流竄 AI 與傾向標籤、八個海域、碎片、永晝園的規則表與兩個園區、灰塔（三層的要地）與垃圾滑道（三層的任務區域）、頭燈）。M6 的街區圖種類是 `block`（`STREET_MAP_KINDS` 只認 `block`、`bridge`；M4、M5 的假世界寫的是 `street`，任務的街區開頭、要地的入口、直播的格子在那裡都不認）。敵人的 `mods`（hp、load 0.5～1.5，attack、evade 整數）寫錯會被整筆濾掉並連帶濾掉引用它的筆：`M6_SETUPS.*().droppedEntries` 要是空的。
  - `M6_SETUPS`（選項 `{ seed?, ai?, without?, world? }`；`world` 換一份改過的 `m6World()`）：`mech_duel`（回傳 `setup: MECH_DUEL`：徒步四人〔I 級、生命 400〕對女武神＋戰姬機咲，由測試 `startBattle`）、`mech_own`（第 13 天；主角、喬、路人各一具背著的標準機，第 1 天取得；`MECH_OWN_BATTLE` 是三人對兩個一碰就倒的精英）、`quest_demo`（四號塔巷子的樓長室，何伯在、線還沒開頭）、`dress_shift`（咖啡店；主角穿白襯衫與百褶裙、喬在名冊與隊上）、`reef_wall`（兩人各一副甲板、潛入中、站在暗礁的水道口、買好水道圖、沉溺 50）、`ferry`（同一隊、沉溺 50，剛過了牆、站在渡口〔`colony.wall`，origin wreck／wall〕的入口，潛入還開著；M6 收尾甲二）、`deep_two`（沉溺 55，從牆開進深海第一個海域）、`evergleam_door`（沉溺 65，在門町的園門前；`COLONY_CELLS` 是入口、園門、居民的門）、`site_floors`（後巷；灰塔的入口在 F1；任務線早上 08:00 自動開頭；主角帶一副甲板，事件的 `move { net }` 用）、`chute`（後巷；滑道的投口在 F2；背包有頭燈）。`M6_SETUP_NAMES`、`M6_PC`、`M6_PILOTS`、`M6_BLOCKS`、`M6_QUEST`、`M6_HEBO`、`M6_SITE`、`M6_CHUTE`、`M6_NET_MAP`、`M6_COLONY`、`FERRY_CELLS` 是常數。
  - 網內的小工具：`clearNetLayer(game, last?)`（這一層的遭遇打贏〔守閘門的優先、走得到旁邊的才打〕、走到閘門、往下一層或通過；最後一層由首領收掉這一趟的〔永晝園的接待員〕就不走閘門）、`winNetFoe`、`walkNet(game, cell)`（走到一格，路上撞上的戰鬥打完；一般地圖也能用）。
  - 報告前綴：`M6_ACTION_PREFIXES` ＝ M5 的加 `M6_NEW_PREFIXES`（`mech`、`quest`、`later`、`reef`、`wreck`、`deep`、`colony`、`evergleam`、`sites`）。
- M6 收尾「NPC 站在格子上」加的（`src/testkit/people.ts`；dev/work/M6-people-core.md 格甲一第 9 項；dev/adr/0023 P13）：站在格子上的人是推導的（核心的 `gridPeople`，回答者是各功能的 `k.grid.peopleOn`），測試要「站到某個人旁邊」用這三個：
  - **`standOn(game, x, y)`**：同一張圖、同一張 sheet 只換座標（提交一份 `test.stand`：看過的格子跟著記、`map.at`）；不走路，所以不觸發進格的掛點與標記、不換圖、不改 `location`（站上 F 不算進了設施）。那一格要走得上去，不在格子圖上丟錯。活動進行中照樣可以（第一次用到時替這一局的 kernel 放行 `commit:test.stand`，戰鬥與等著選的戰敗照擋）。
  - **`peopleOf(game)`**（就是 `gridPeople`）與 `personOf(game, id)`（找不到是 undefined）：這一刻站在這張圖上的人，含 `by`、`dist`、`near`、`seen`。
  - **`meet(game, id)`**：在 `gridPeople` 找到他（找不到丟「<id> 不在這張圖上」），照 `approachOf` 的 `to` 用 `standOn` 站過去（已經相鄰不動；走不到丟錯），回傳站好之後的他（`near` 一定是 true）。
  - **舊測試因為「要相鄰」而紅**（子組做完之後：在格子圖上聊天、送禮、交涉、主動行動指定 NPC、任務的「談那件事」都要站在旁邊）：在互動之前加一行 `meet(game, id)`，**不要改互動的預期**。互動要過時間的（上課、打工），人會換格子：每一次互動之前都 `meet`（`tests/smoke/m4-market.test.ts` 的學工藝）。
  - 重播的步驟 `meet { npc }`（`M2_STEPS`，M3～M6 的步驟表都展開它；M6 收尾格甲二）：固定檔因為「要相鄰」而紅時，在那一步互動之前加 `{ "type": "m4", "do": "meet", "npc": "<id>" }`（`type` 照那份固定檔），其他輸入與 `expect` 不動；例：`m4-market.json` 每一堂課之前一個。
  - `HOME_FLAT`、`HOME_FLAT_CONTENT`（`worldHome.ts`）：住宅街 F2 沒有版面圖的小單位 `r_smoke_flat`（一級、最高二級），不在 `HOME_CONTENT` 裡，要的測試放進 `content`。
- M7-core-pack 加的（`src/testkit/packs.ts`；dev/work/M7-core-pack.md 第 8 項；dev/adr/0024 D2）：**世界包**。`makePack(role, content?, opts?)` 回一個合格的 `WorldPack`（`format: 'cpp-worldpack'`、`version: 1`；`id` 沒給時玩家的包是 `test_pack`、內建的是角色名 `rules`／`base`；`name` 沒給是 `id`；`opts` 可以給 `id`、`name`、`version`、`author`、`adult`、`needs`、`remove`）。`content` 原樣放進去、不驗證，要測寫錯的筆直接寫錯的。玩家的包放 `makeGame({ packs: [...] })` 或 `new Game({ packs })`，內建的放 `content`（舊的 `ContentPack` 照收，當規則包）。看結果讀 `game.loadReport`（每包一列：`status`、`applied`、`excluded[]`、`problems[]`；`rounds`；`warnings[]` 帶 `pack`；讀檔或 `setPacks` 之後有 `save`）、來源索引 `game.k.content.sourcesOf／originOf／removedBy`、狀態的 `state.packs`。要看逐筆剔除每一輪的探針，先 `const probe = new Probe(); probe.start()` 再 `new Game({ probe, ... })`（`packs.round`、`packs.loaded`、`packs.limit`；kernel 每一輪重建，探針共用同一個，`game.k.probe === game.probe`）。範例在 `engine/tests/core/M7-core-pack.test.ts`（最小的假功能 `KINDS`：四個內容種類加一張規則表，`t_job` 在 ready 才查人物）。

## 2. 探針介面
- 在 L3～L5 開唯讀的觀察點：提交報告前後、每一個掛鉤被呼叫時、登錄表註冊時、任務鏈每一步的狀態變化。
- `probe.start()` / `probe.stop()` 回傳一串事件；正式版建置時不啟用、不影響效能。
- 事件帶時間順序、來源模組、內容的快照。
- 嚴格模式的「只讀」守門（`readGuard`，`core/util/clone.ts`；M6 收尾甲二）：掛鉤（`report.after`、`time.passed`）、`item.block`、`action.target`、`gridPeople` 的回答者、外殼的 `readIntent` 在呼叫前記下狀態的 JSON、呼叫後比，改了就丟「…的掛鉤直接改了狀態：<路徑>」。比的是存檔的 JSON：白箱故意塞進狀態的 NaN、Infinity 原封不動不算改（以前用 `clone` 留底會把 NaN 變成 null，誤判成被改）。寫唯讀回答者的測試不必避開壞值。
- 同輪接續草稿的重算（dev/adr/0022 F1；M6 收尾）：提交時一批接續草稿撞到這一輪別的 owner 先換過的位置、用 `runOne` 重跑時，`core/state/commit` 發一筆 `commit.rerun`（`{ hook, owner, keys, report, drafts }`：哪個掛點、誰被重跑、撞到哪幾個 claims 的鍵、在哪一份報告的接續裡、重跑之後回了幾份草稿）。探針測試要看「同輪有沒有互相蓋掉」就濾這種事件；寫給探針用的掛鉤處理函式要能對同一份 payload 再被叫一次（不要用呼叫次數記狀態）。

## 3. 假的 AI 服務商
- 實作和真的服務商同一個介面。
- 劇本模式：照測試給的回應依序回傳。
- 對抗模式：壞掉的 JSON、超出上限的數值、不存在的 id、少欄位、多欄位、拒絕（refusal）、逾時、串流中斷、`asked` 對不上、少交 `<covered>`。
- 自動模式的任務（M4-core-scene-ai 加的六個成人場景任務與 `relate`、`reward` 的場景收尾形式）：`goodReply` 照請求的 `<input>` 回合規的結果。成人場景的對抗劇本不放進 `ADVERSARIAL_MODES`（那一組會被每個任務的測試逐個跑），另外放 `SCENE_ADVERSARIES`（`turn_stop`、`turn_other_circle`、`sink_over`、`gate_bad_nature`、`tendency_untouched`、`talk_over`）：`sceneAdversary(名字)` 是一份壞的回應，`sceneScript(名字)` 排成幾份（自動重試也拿到同一份壞的），用法 `new FakeProvider({ byTask: { sink: sceneScript('sink_over') } })`。
- 自動模式再加 `design_part`（M4-core-part-ai；未登錄零件的起名）：`goodReply` 回名字「測試件」加流水號的國字（流水號取 `<input>.id` 裡的數字，每一件不同）、說明與怪癖各一句、沒有數字（框架沒有怪癖時 `quirk` 是空字串）。對抗劇本同樣不放進 `ADVERSARIAL_MODES`，另外放 `PART_ADVERSARIES`（`bad_json`、`name_digit`、`name_dup`、`desc_long`、`extra_stats`、`refusal`）：`partAdversary(名字, req, { dup? })` 是一份壞的回應（`name_dup` 的 `dup` 是內容裡一個零件的名字，沒給就用 `<input>.samples` 的第一筆），`partScript(名字, { dup?, times? })` 排成幾份，用法 `new FakeProvider({ byTask: { design_part: partScript('desc_long') } })`；`design_part` 自己固定重試 2 次，所以一個劇本最多被請求 3 次（`refusal` 一次）。
- 自動模式再加 `intent` 與 `text`（M5-core-ai；判讀與文字槽的通用任務）：`intent` 每一欄回 `<input>.fields` 清單的第一個（那一欄要挑 min 個就挑前 min 個）；`text` 每一欄回固定的一句 `AUTO_TEXT`（超過上限就截短；有 `lines` 的欄回句數下限那麼多句）。十種對抗模式對這兩個任務也有意義：`bad_json`、`over_cap`（挑太多／超長）、`unknown_id`（判讀：清單以外的值）、`missing_field`、`extra_field`（文字槽：夾帶 `viewers`、`heat` 數字欄位）、`refusal`、`timeout`、`stream_break`；`asked_mismatch` 與 `no_covered` 對它們不適用（回合格的）。名字不在清單裡這種對抗要看遊戲裡的角色，用自己的劇本（`byTask.text`）。劇本的回應可以帶 `delayMs`，讓背景的任務在途中停一下（測讀檔、回退、同一格排隊）。
- 記錄每一次收到的請求，讓測試檢查請求裡有沒有 `<results>`、`<previous_error>` 等；請求的 `adult` 欄位記下它走的是不是成人路由。
- **照真的服務商擋 schema**（0an；dev/adr/0086；`strictSchema`，預設開）：`supports.structured` 是 true 時，請求帶的 schema 不合 `outputSchemaProblems`（每一層 object 要 `additionalProperties: false` 等，PROMPTS 2.13「結構化輸出的 schema」）就丟 `bad_request`，和真的 Anthropic 回 400 一樣；請求照樣記下、劇本不用掉。只有要測「寫壞的 schema」以外的事又非送壞 schema 不可時才傳 `strictSchema: false`。真的服務商在這時會當場改「只回 JSON」重送一次（`ui/src/ai/providers/common.ts` 的 `withSchemaFallback`），假的服務商不重送：引擎這一層看到的就是 `bad_request`。
- **0aq 的兩處**（dev/adr/0087）：對抗模式 `missing_field` 對 `reward` 改成拿掉 `kind`（`{ items: [{ amount: 5, from: { source: 'degree' } }] }`）：拿掉 `from` 現在會在驗證前被補成 degree，不再是壞掉的例子。測試要模擬真的服務商的 `alive` 事件（模型在想、沒有字）時，自己包一層 Provider，在 `request` 裡先 `yield { type: 'alive', phase: 'thinking' }` 再交給假的服務商（例：`engine/tests/shell/0aq-ai-quality.test.ts` 的 #32）；假的服務商自己不送 alive。

## 4. 種子重播
- 測試失敗時把種子、初始狀態的建構方式與輸入序列存成 `engine/tests/fixtures/repro/<id>.json`。
- 一個共用的測試（`tests/repro/replay.test.ts`）會自動把 repro 資料夾裡的每一份重播兩次（結果的雜湊要一樣、不變式沒有違規），再對照 `expect`（`paths`：狀態裡幾個位置的值，或 `hash`、`throws`），變成回歸測試。
- M2 加的：`setup.named`（`city`、`commission`：具名的情境，見第 1 節；`scenario` 與 `features` 不用寫）與輸入 `{ "type": "m2", "do": "<步驟名>", …參數 }`（步驟表 `M2_STEPS`，見第 1 節）。固定檔有兩份：`m2-city.json`（走到另一區、搭地鐵、買東西、打工、中途存檔讀檔、睡一覺跨週一）與 `m2-commission.json`（踩點、出發、三個階段、中途存檔讀檔、做完入帳）。`expect.paths` 只記時間、錢、`rng.cursor`、位置、隊伍與背包：改了規則、功能多發了一份報告不會讓它紅，骰面或結算變了才會。要重錄：照 `tests/smoke/m2.test.ts` 的流程跑一遍，把這幾個位置的值抄進去。
- M3 加的：輸入 `{ "type": "m3", "do": "<步驟名>", …參數 }`（步驟表 `M3_STEPS` ＝ `M2_STEPS` 加六個：`net_stage { branch?, no_face?, layers?, stop_at?: 'foe' | 'gate', save_at?: 'download' }`、`net_walk { to }`、`net_use { what, at? }`、`net_logout`、`dive { op: 'enter' | 'go' | 'exit', site? }`、`maze { op: 'refit' | 'enter' | 'play', bracket?, seed? }`；細節在 `src/testkit/steps.ts`），`setup.named` 多 `net_commission`（`makeNetCommissionGame`）與 `dive`（`makeDiveGame`）。固定檔兩份：`m3-net-commission.json`（出發、第一階段內海走到遭遇旁邊、`net_walk` 退回入口、再走一次、存檔讀檔、開戰、`until_idle` 打完、通過閘門、兩個現實階段、第四階段內海下載到一半存檔讀檔、入帳；`expect.paths` 是時間、錢、`rng.cursor`、位置、隊伍、背包）與 `m3-dive.json`（換比賽版構裝、潛入、自己去挖走完一層登出、再進去、存檔讀檔、迷宮館報名、存檔讀檔、走完三層、登出）。要重錄：改了假世界的內容（骰面、數字會變）之後 `tests/repro/replay.test.ts` 會紅，失敗訊息裡有新的值，確認是預期的改動就抄進 `expect.paths`。給下游的失敗重現（B024）放 `tests/pending/fixtures/`，不放 `tests/fixtures/repro/`（後者每次主套件都重播，會讓主套件變紅）。

- M4 加的：輸入 `{ "type": "m4", "do": "<步驟名>", …參數 }`（步驟表 `M4_STEPS` ＝ `M3_STEPS` 加 `create { draft }`、`give_product { bp, uid }`、`give_item { id, qty? }`、`give_money { cred, cash? }`、`stand { block, marker }`、`install { uid, via, side? }`、`effect { effects, actor? }`、`drug_use { item }`、`detox { drug }`、`insight { n }`、`night_learn { id }`、`scene_open { setup }`、`scene_do { input }`、`scene_end_turn`、`scene_stop`、`tutor { npc, skill }`、`order { part_type, grade, want?, quirk? }`、`deliver { id? }`、`contract_choose { how }`）；`setup.named` 多 `body_creation`（還沒建角）、`body_scene`（四位 NPC）、`body_contract`（定力很低的主角）、`body_market`（帶主角的武器、站在市場）。固定檔四份，都是基準（不是 bug）：`m4-body.json`（建角 → 裝義臂 → 休養 → 存讀 → 吃兩劑雲絲 → 戒斷 → 存讀 → 戒斷療程）、`m4-scene.json`（學夜課 → 一對一 → 三人與換圈 → 單人，中間存讀）、`m4-contract.json`（簽債務契約 → 收到指令 → 抗拒 → 存讀 → 過幾天）、`m4-market.json`（訂做 → 存讀 → 三天後交貨 → 學義體學）。簾後館的一趟與拍賣、委託報酬那一條沒有錄成固定檔（要打好幾場戰鬥／要走完整個委託，步驟表還沒有對應的步驟）：它們在 `tests/smoke/m4-curtain.test.ts`、`m4-market.test.ts` 裡逐欄比「中途存讀」與「不中斷」的 `stateHash`，每一條都有。固定檔的重錄用 `tests/helpers/record-m4-repro.ts`（檔頭寫了跑法）。
- 中途存讀：每一條 M4 主幹在檢查點呼叫 `roundTrip`（存檔、讀檔、狀態雜湊讀前讀後一樣），再把整條主幹跑兩遍（一遍有檢查點、一遍沒有）比最後的 `stateHash`；身體、成人場景、契約（契約人）、簾後館（一趟與落幕）、市集與工藝（訂做、報酬零件）各一組。

- M5-core-ai 加的：背景的文字槽（`Game.fillTexts`、報告的 `texts` 代辦）寫回去的那份報告是 `kind: 'system'`、`action: 'text.fill'`，不進回退步數、不推進亂數：重播比對狀態位置與雜湊時，`text.fill` 照 `system` 類的報告處理（固定檔的 `expect.paths` 不含報告數，所以多一份不讓它紅）；重播時 AI 是假的服務商的固定劇本，背景的填字用 `await game.textsIdle()` 等它做完再比。
- 0eb 改的（dev/adr/0104）：`Game.textsIdle()` 與 `Game.textIdle()` 是同一件事，等**所有**寫正文的工作落定：文字槽、任務鏈套用之後寫正文那一段（含潤色、`rewriteText`／`retryStep('text')` 的整段重跑）、開場白的錨、照報告重寫、`moreText`（續寫、重寫）。寫失敗、被拒、逾時、被停掉都算落定。回來時沒有一則是 `writing`（判定中先留著的是 `done`，判定結束才寫回）。新的寫正文路徑要把那一份工作登記在 Game 的 `textWork`（`shell/work.ts` 的 `WorkSet.track`；在 Game 外面跑的用 hook 交進來，例：`ChainEnv.textJob`），idle 才等得到；驗收照 `tests/shell/0eb-texts-idle.test.ts` 的寫法（`hold` 停住，放行之前 idle 不能回來）。

- M6-smoke 加的：`setup.named` 多 `m6_<情境>`（`makeM6Named`，`M6_SETUPS` 的九個）與輸入 `{ "type": "m6", "do": "<步驟名>", …參數 }`（步驟表 `M6_STEPS` ＝ `M5_STEPS` 加 `mech_fight`、`mech_start`、`battle_rounds { to }`、`battle_finish`、`quest_talk`、`quest_open { node, at? }`、`quest_act { option? }`、`quest_leave`、`hebo_here`、`deep_sea`、`deep_layer`、`deep_choose { use }`、`colony_of { axis }`；`doStep6`）。固定檔 `m6-mech-duel.json`（前五輪、戰鬥中存讀）、`m6-quest-demo.json`（走到結局、過到第 8 天）、`m6-deep-two.json`（第一層、存讀）。重播每份的時限是 10 秒（跑兩次）：整場機甲對決（約 13 秒）與整個海域（約 6 秒）放不進去，固定檔只錄前段，整段在冒煙。
- M6-smoke 重錄：`m5-media.json`、`m5-opinion.json`、`m5-commission.json` 的期望（M6-fix-carry 把 `ext.media` 的 `cams` 改名 `placed`，行為變更，不是 bug；其餘不變）。
- M6 收尾格甲二重錄：`m4-market.json`（上課要站在阿鉚旁邊：每一堂課之前多一個 `meet`；`expect.paths` 與重錄前相同）。乙組搬進來的 `B091.json` 照舊重播。

## 5. 分層檢查腳本
- 掃描 import，違反 CODESCAN 第 3 節的規則就讓測試失敗（L6 之間互相 import、下層 import 上層）。`src/testkit/layers.ts` 的 `checkLayers`，測試在 `tests/core/layers.test.ts`。
- M2 加的（dev/adr/0016 第三節；不變式第 107 條）：`checkExtReads` 掃 `features/` 底下有沒有「讀或寫別的功能的 `state.ext.<鍵>`」（`state.ext.鍵`、`state.ext['鍵']`、`state.ext[常數]`、報告的 `{ op: 'ext', key }`；鍵是誰的看哪個功能寫了 `const EXT = '鍵'`；`actor`、`unit`、地圖實例、`origin` 的 `ext` 不算）。測試用真的原始碼、故意寫的反例，以及「在真的原始碼上加一個違規的檔案」都驗過。同一個檔還守著 M2-plan 的兩條規定：每個功能的資料夾都在 `FEATURES` 裡、各功能的驗收測試不 import `engine/data`。
- M3 加的（`src/testkit/layers.ts`；測試在 `tests/core/layers.test.ts`「M3 每一張都適用的規定」；dev/work/M3-plan.md 規定第 2、3、6、7 條）：`checkCoreOnlyImports(files, 功能的名字)`（`deck`、`netcombat`、`netrun`、`dive`、`maze` 只 import 自己的檔案與核心）；`scanActionDefs` 與 `checkActionModes`（`features/` 底下每一個戰鬥行動的定義都寫了 `modes`：掃物件字面最外層同時有 `owner`、`group`、`run` 的；核心自己的兩個行動在 `core/battle`，不在範圍）；`checkGridWorldGuards(files, 功能的名字)`（`netrun`、`maze`、`explore` 的 `k.grid` 處理函式前 600 個字裡先看是哪個世界的地圖：`isNetMapKind`、`inRun`、`hereOf`、`isMazeInstance`；只是轉給同一個功能裡別的函式的，看那個函式）。三個檢查都用真的原始碼、故意寫的反例、「在真的原始碼上加一個違規的檔案」驗過，也驗過「寫錯功能名字會紅」（不會變成什麼都沒掃）。`checkExtReads` 掃得到的鍵多了 `netrun`、`dive`、`maze`（三個功能的 `const EXT`），別的功能讀或寫它們抓得到。同一個檔還守著 M3 規則表與區的內容種類都是 `overridable`、M3 各功能的驗收測試不 import `engine/data`。

- M4 加的（`tests/core/layers.test.ts`「M4 每一張都適用的規定」；dev/work/M4-plan.md 規定第 3、4 條）：十四個新功能資料夾（`cyberware`、`craft`、`medical`、`drugs`、`sink`、`lure`、`malware`、`tuning`、`contract`、`nightclass`、`arena`、`curtain`、`unreg`、`auction`）都只 import 核心（`checkCoreOnlyImports`）、都在總表 `FEATURES` 裡、沒有一處讀寫別的功能的 `state.ext.<鍵>`、彼此沒有互相 import。

- M6 加的（`tests/smoke/m6-layers.test.ts`；dev/work/M6-smoke.md 第 4 點）：`mech`、`quest`、`later`、`wreck`、`deep`、`colony`、`evergleam`、`sites` 只 import 核心、彼此不 import、都在 `FEATURES`；`checkExtReads` 對它們沒有違規、`EXT_READ_EXCEPTIONS` 沒有 M6 的（M6 不需要例外；網內地圖實例的 `ext.net` 由 netrun 寫、deep 與 evergleam 只讀格式，是地圖實例的資料，不算）；對照組：假的別的功能讀它們的鍵會被抓到。

- M6 收尾甲二加的（`tests/smoke/m6-layers.test.ts`「甲二」；審查應修 3）：`checkActorExtReads(files)` 掃 `features/` 底下「讀別的功能存在角色身上的東西」：`actor.ext.<鍵>`、`a.ext.<鍵>`、`pc`／`patient`／`who`／`member`／`partner`／`person` 的 `.ext`、`state.actors[id]?.ext['<鍵>']`（`u.ext`、`unit.ext` 是戰鬥單位，不算）。鍵是誰的看 `actorExtOwners`：功能裡名字正好是 `EXT` 的常數優先，其次其他寫明 ext 的常數，最後是鍵等於功能的名字（gear、deck 直接寫字面的鍵）；認不出主人的鍵（`bridge`、`paths`、`origin`、`identity`、`body`……）是共用的角色資料慣例，不查。只認格式的共用慣例列在 `ACTOR_EXT_EXCEPTIONS`（功能、鍵、理由；每一筆都要真的用到，測試會查）。對照組：假的功能讀 `gear`、`deck`、`scene` 會被抓到，讀 `bridge` 不會。
- M6 收尾「NPC 站在格子上」加的（`tests/core/layers.test.ts`「第 7 條」、`tests/core/M6-people-core.test.ts`「格甲一 9」；dev/adr/0023 P13）：第 7 條（地圖）的掛點多 `peopleOn`，守門函式多認 `isStreetMapKind`、`isHomeMapKind`、`isRideMapKind`、`isBlockMapHere`（`GRID_GUARD_FUNCTIONS`）；受檢的功能由 `gridGuardFeatures(files)` 算：`GRID_GUARDED_FEATURES`（netrun、maze、explore）加上程式碼裡有 `k.grid.peopleOn(` 的功能（註解與字串裡的不算），它的 `onEnter`、`usesOf`、`onMark` 也一起查。`checkGridWorldGuards(files)` 不給清單時就用它。格甲二（`tests/smoke/m6-layers.test.ts`「格甲二」）確認 npcs、home、transit、netrun、colony 都在這份清單裡、沒有違規。

- M7 加的（M7-core-schema；dev/adr/0024 D1 與文末「實作補記：M7-core-schema」；`tests/core/layers.test.ts`「studio」）：`engine/src/studio/` 是第 8 層（`layerOf` 回 `{ layer: 8, studio: true }`；`testkit` 改成第 9 層、`index.ts` 第 10 層）。規則 `studio`：`core`、`features`（含總表）、`shell` import studio 擋下；studio import `features/` 也擋下（只能用 core 與 shell）；studio import 套件、瀏覽器 API、testkit 照原本的規則（`package`、`browser`、`testkit`）擋下；`index.ts` 與 testkit 可以 import studio。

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

**白箱包括串接 API、使用 AI 功能**（使用者 2026-12-08；docs/log/DECISIONS.md）：
- 單獨測 AI 沒有意義，要把基礎功能和 AI 串接結合起來一起測。
- 用正式世界走整局流程，每一步都讓真的 AI 判定、寫正文、算回報與關係，然後檢查：
  - AI 的結果有沒有正確寫回遊戲狀態；
  - 退路與重試；
  - 畫面與日誌是否一致。
- 真 AI 的那一組：
  - 只在環境變數 `CPP_API_KEY` 存在時執行，沒有就略過；
  - 金鑰不印、不寫檔；
  - 每局記下花費。
- 固定種子的假服務商測試保留，當作不花錢的回歸。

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

### M6 加的冒煙（`engine/tests/smoke/m6-*.test.ts`；dev/work/M6-smoke.md）
- 固定種子、AI 關閉；情境見第 1 節。主幹用 `observed` 包住（不變式沒有違規），收尾 `prefixProblems(g, M6_ACTION_PREFIXES)`。
- `m6-mech.test.ts`：`mech_duel`（種子 1、2：咲第 1 輪、女武神第 2 輪起啟動；主砲先充能；下來的原因有歸零與時間到；電磁武器瞄部位；開艙被擋）；`mech_own`（兩具同場、第三位灰掉、戰後寫回、週一整備費、送修、大修、中途存讀）。
- `m6-quest.test.ts`：示意線從話題開頭走到結局，每一步看日誌、牆報、地圖標記；feed 兩小時後、later 隔天；紅圍巾鎖到任務點結束；讀檔重走、回退一步重做，雜湊一樣。`m6-npc.test.ts`：relation_tag、lover、npc_desc；NPC 日子的三個數字；body_step。`m6-dress.test.ts`：issue 制服換上換回、帶夥伴。
- 牆外（M6 收尾甲二拆成三段，各從具名情境開始；一段裡的幾條 `it` 照順序共用同一局，各自有時限）：`m6-outside-reef.test.ts`（`reef_wall`：礁 → 沉船帶〔追蹤度只在這裡〕→ 接縫 → 渡口睡一覺、存讀；渡口拔線）、`m6-outside-deep.test.ts`（`ferry`：渡口潛入〔沉溺區、沒有追蹤度〕→ 兩個海域 → 去群落、存讀）、`m6-outside-float.test.ts`（`deep_two` 種子 8：第一個海域 → 門町 → 路線到固定子網再回入口 → 回海流 → 上浮）；三段都看沉溺不動。從頭走到尾的那一整趟在 `tests/long/m6-outside-full.test.ts`（原本的 `m6-outside.test.ts`，斷言不改）。`m6-evergleam.test.ts`：永晝園四層、接待員散場；沉溺分項照 8.9；8.1 密度的一趟約 +30；第 1 層出口鈴。
- `m6-sites.test.ts`：要地（正門、換層、第 2 層任務點、離開）；滑道（陷阱、藏貨、短休、離開再進去重擺）；事件的 `move { site }`、`move { net }`；群落路線到固定子網再回來；殘響接手一回合（`mech_own` 種子 5）；臨檢扣押背著的機甲。
- `m6-world.test.ts`：九個情境建得起來；八個功能各拿掉一次跑 M6 以前的主幹、其餘 M6 畫面只回傳或丟 ActionBlocked。`m6-whitelist.test.ts`：quest、deep、colony、reef 進行中的放行清單（疊在潛入上的取交集）與原因句。`m6-layers.test.ts`、`m6-replay.test.ts`：見第 5、4 節。
- 已知的斷點（`it.fails`）：B072（`start.rogue` 照 npc 查）、B073（群落裡的任務被潛入擋下）、B074（事件 `move { net }` 從街上進固定子網，走完 `maps.at` 是 null）；見 dev/bugs/2026-12-03-B07x.md。M6 收尾丙、丁組修好，甲二轉成 `it`：`tests/` 底下已經沒有 `it.fails`。
- 時間：M6 的幾個檔合計約 3 分鐘（最慢的是 `m6-outside` 與 `m6-mech`，各三四十秒：深海首領與機甲對決的戰鬥很長；`observed` 包住的戰鬥大約慢一倍）。
- 時限（M6 收尾；dev/adr/0022 F13）：主套件單條測試與 `beforeAll` 之類 30 秒（`vitest.config.ts` 的 `testTimeout`、`hookTimeout`）；單條要更久的在檔頭寫原因。從頭走到尾、一條要好幾分鐘的整趟長冒煙放 `engine/tests/long/`（主套件不跑），由 `vitest.long.config.ts` 跑（300 秒、一個檔一個檔跑、空的時候照樣算過）；`npm run test:smoke` 先跑 `tests/smoke` 再跑它。牆外的整趟（`m6-outside`）由甲二拆段、搬進 `tests/long/m6-outside-full.test.ts`（單獨跑約 30 秒）。

## 7. 欄位表的一致性（M7-core-schema、M7-schema-fix；dev/adr/0024 D3 與文末「實作補記：M7-core-schema」「實作補記：M7-schema-fix」；格式見 engine/schemas/README.md）
- 欄位表（`engine/data/schemas/<kind>.json`）只給世界編輯器用，`validate` 照舊是唯一的真相；一致性測試把兩邊綁在一起。程式在 `src/testkit/schemas.ts`：`schemaConsistency(k, 檔名, 欄位表, engine/data 的那一種的每一筆)` 回 `{ kind, step, path, msg }` 的陣列，`consistencyText` 寫成「種類（步驟）欄位：原因」；`pendingProblems(全部的種類, 有欄位表的, PENDING)`。
- 步驟：(b) 欄位表合格（`fieldTableProblems`：meta-schema、語意、例子：第一筆最小、第二筆起合起來寫到每一個欄位、條件必填有一筆在條件成立時寫了、`onlyWhen` 有一筆條件不成立）、`kind` 和檔名一樣、種類存在、`x-cpp.ref` 的種類存在（(b) 有問題就不往下跑）；(c) `examples` 每一筆都通過 `validate`；下面四步拿**每一筆例子**變形（M7-schema-fix 起；原本只拿 `examples[1]`），路徑寫成 `examples[i].…`，同一格同一個欄位同一步只報第一次：(d) 每次拿掉一個 `required`、或條件成立時拿掉一個條件必填（`x-cpp.requiredWhen`）的欄位，`validate` 要擋；(e) 每一個 `enum` 換成清單外的值（`outOfList`：null 不算，true、false 都有時用字），`validate` 要擋；(g) `additionalProperties: false` 的物件多一個鍵 `zz_unknown_key`，`validate` 要擋（工單沒寫、多做的）；(h) 只在條件成立時寫（`x-cpp.onlyWhen`）的欄位，在條件不成立的物件裡多寫它（值拿例子裡同一格第一次寫的；每一格每一個欄位試一次），`validate` 要擋；(f) `engine/data`（`CORE_PACK` 加 `AREA_PACK`）的每一筆都通過 `checkEntry`。(d)、(e)、(g)、(h) 略過寫了 `x-cpp.lenient` 的欄位與它底下的每一格；(d) 另外略過 `x-cpp.editorRequired` 的欄位（只在編輯器要求必填，validate 不擋沒寫的；M7-names 的名稱欄位）。`checkEntry` 沒寫 `editorRequired` 的欄位不算錯，所以 (f) 不會因為資料沒有名稱而紅。
- (a) PENDING：測試檔 `tests/data/schemas.test.ts` 的檔頭（cpp-data 改得到），寫好一張就刪一項。**只能減**：原始清單是 `src/testkit/schemas.ts` 的 `PENDING_BASELINE`（coreDirs，cpp-data 改不到），PENDING 不是它的子集就紅；新的種類要和它的欄位表一起來。
- 測試檔另外驗：`engine/data/schemas/*.json` 的檔名就是 `FIELD_TABLES` 的鍵；故意弄壞的假欄位表讓 (a)～(h) 各自變紅（每一步都抓得到；(d) 的條件必填、(h) 各有一個）；M7-schema-fix 補回的五張（`net_region`、`net_site`、`auction_lot`、`residence`、`job`）的條件、null 與沒有 `lenient`。格式本身與四個函式的驗收在 `tests/core/M7-core-schema.test.ts`（也驗 README 附的完整例子就是 `vehicle.json`；文末一節是 null、型別陣列、`requiredWhen`、`onlyWhen` 與多筆例子的反例）。

## 8. 測試的分類（業務／程式）與三層（0do；使用者 2026-12-10）

### 8.1 兩類
- **業務**（business）：遊戲規則、內容資料與玩家看得到的行為，照設計書。例：檢定與戰鬥的數字、事件與任務走得通、AI 正文該寫什麼、畫面該顯示什麼、正式包的內容、冒煙的主幹、探針、邊界的數值。
- **程式**（code）：實作面。例：分層與依賴、型別與欄位表、存檔與重播的格式、核心的登錄表與掛點的接法、報告與快取的內部、效能、工具（世界編輯器、AI 工坊、命令列、testkit）、轉換器（`tools/import` 的 python 全部）、服務商的串接、白箱的壞輸入與錯誤路徑、「拿掉一個功能照樣跑」。
- 怎麼判斷：看這個檔主要在驗什麼。設計書寫的規則、玩家看得到的結果 → 業務；規則不變、換一種寫法也該過的那種（格式、接縫、快取不改結果、模組化）→ 程式。拿不準的算業務（default）。
- **標記（機器讀得到）**：
  - 整檔：`dev/tests-index.json`。一個檔的類照這個順序：`files`（逐檔寫的）→ `mixed` → `rules`（第一條符合的 glob：`*` 不跨資料夾、`**` 跨任意層）→ `default`（業務）。新的測試檔不必登記；是程式而 rules 沒涵蓋的，在 `files.code` 加一行（路徑：一句理由）。
  - 一段（混合檔）：整檔照主要的那一類，另一類的那一段寫 vitest 的標記 `describe('…', { tags: ['code'] }, () => …)`，檔案列在 `mixed`（`tags` 寫標了哪幾類）。只在一整段的主題都是另一類時才標（例：業務檔裡的「欄位表」「分層」「效能」那一段）；一段裡兩類都有的不標。真的混很多才拆檔（0do 時判定沒有需要拆的）。標記定義在 `engine/vitest.kinds.ts`，engine 的四份 vitest 設定都帶（strictTags：只能用 `business`、`code`）；ui 目前沒有混合檔，要標時在 `ui/vite.config.ts` 的 `test.tags` 加同一組（cpp-ui）。
  - 查：在 repo 根 `node tools/tests/kinds.mjs`（每個資料夾兩類各幾檔）、`--kind code --pkg engine`（列檔，路徑從那個包算）、`--json`（每個檔的類、怎麼決定的、理由）、`--check`（清單的檢查）。只看標了的段落：`npx vitest list --tagsFilter code`。
  - 檢查：`engine/tests/smoke/tests-index.test.ts`（和 `--check` 同一套）：清單寫的路徑都是現有的測試檔、沒有重複、`files` 裡沒有照 rules 本來就是同一類的多寫、每一條 rules 都對得到檔、`mixed` 的標記和檔裡的 describe 對得上、沒列在 `mixed` 的檔沒有偷標。測試檔搬了、改名了、刪了而清單沒跟著改，它會紅。
- 0do 時的數字（2026-12-16）：

| 資料夾 | 業務 | 程式 |
|---|---|---|
| engine/tests/features | 557（混合 12） | 26 |
| engine/tests/core | 40（混合 2） | 29 |
| engine/tests/shell | 48 | 14 |
| engine/tests/smoke | 27 | 11 |
| engine/tests/data | 51（混合 2） | 4 |
| engine/tests/whitebox | 20（混合 1） | 19 |
| engine/tests/boundary | 58 | 2 |
| engine/tests/probe、long | 20、12 | 0 |
| engine/tests/studio、bench、repro | 0 | 11、2、1 |
| ui（src 與 tests） | 202 | 32 |
| tools/import（tests、pending） | 0 | 119 |
| 合計 | 1035 | 270 |

### 8.2 三層（照速度）
| 層 | 包含 | engine/ | ui/ | tools/import（在 repo 根） |
|---|---|---|---|---|
| 每次推送 | 冒煙（`tests/smoke`，含不變式編號 `invariants-doc`、分層 `m5-layers`／`m6-layers`、分類清單 `tests-index`）、分層（`tests/core/layers.test.ts`）、資料（`tests/data`），約 94 檔；＋改到的檔直接相關的測試 | `npm run test:push -- --since <ref>` | `npm run test:push -- --since <ref>`（只有直接相關的） | 不跑 |
| 每晚 | 全部（約 engine 993 檔（4 核約 14 分鐘，見 8.3）、ui 234 檔、python 1414 條） | `npm run test:nightly`（＝`npm test`：主套件，不含 pending、long、bench、real-ai） | `npm run test:nightly`（＝`npm test`） | `python3 -I -m unittest discover -s tools/import/tests -t tools/import` |
| 手動 | 長時間、效能、待完成、真 AI | `npm run test:manual`（long＋bench）；單項 `test:long`（12 檔）、`test:bench`（2 檔）、`test:pending`、`test:real-ai`（隨 0s 的分支合回來；讀 `CPP_API_KEY`，花錢） | `npm run test:manual`（＝`test:pending`，現在是空的） | `cd tools/import && python3 -I pending/test_m7_small_2.py` |

- **直接相關**（`tools/tests/related.mjs`；`test:push` 叫它）：只算直接用到改動的測試——測試檔自己改了（新檔也算）；它直接 `import`、`vi.mock`、或 `new URL(…, import.meta.url)` 讀的檔改了；它用到的檔在一個「單位」資料夾（repo 根算起第 4 層的資料夾，例 `engine/src/features/bodywork`、`engine/src/core/battle`、`ui/src/lib/scene`）而那個資料夾裡有檔改了。手動那一層的資料夾（`tests/pending`、`long`、`bench`、`real-ai`）一律不算。`--list` 只列不跑；`--exclude <glob>` 略過（engine 的 `test:push` 用它略過已經整批跑過的冒煙、資料、分層）；交給 vitest 時一次最多 150 個檔。
- **和 vitest 的 `--changed` 不同**：`npm run test:changed`（engine、ui 都有）照整張依賴圖算。這個專案的測試幾乎都經過功能總表 `allFeatures` 或 engine 的入口，改一個功能就牽到整套（0do 實測：高-3、高-4 那一次提交（bfda49d8）改了 bodywork、npcs 與正式包的 `pack.json`，`--changed` 牽到主套件 845 檔裡的 825 檔；直接相關是 220 檔，其中 141 檔是直接讀了 `pack.json`、77 檔直接 import 了 npcs 的入口）。間接的依賴留給每晚那一層。拼字串讀的檔（`readFileSync(join(…))`）也不算直接相關；正式包、資料表的改動另外由資料（`tests/data`）把關。
- **和哪一版比**（`--since`）：預設環境變數 `CPP_TEST_SINCE` → 上游分支 `@{u}`（推送之前就是還沒推上去的提交）→ `HEAD`；還沒提交的改動與新檔都算。CI 用推送之前的那一版。設定檔（`package.json`、`vitest*.config.ts`、`vite.config.ts`、`tsconfig.json`）改了只提醒「影響整套，另外跑每晚那一層」，不自動跑整套。
- 主套件的 `exclude` 補了 `tests/bench/**`（以前 `tests/**/*.test.ts` 其實把效能基準也收進 `npm test`）與 `tests/real-ai/**`（真 AI 只用 `vitest.real-ai.config.ts` 跑）。
- 留在每晚的計時：`tests/core/mapgen.test.ts`「效能與亂來的亂數」那一段（不變式 151，三輪取最好，一張圖幾毫秒），標 `code`。機器相關的絕對門檻（每步中位數）都在 `tests/bench`。
- GitHub 工作流程範本：`dev/ci/test.yml`（**先不啟用**；要用時複製到 `.github/workflows/`）。push 跑每次推送那一層（engine、ui 各一個 step，外加 `node tools/tests/kinds.mjs --check`），schedule 跑每晚那一層，workflow_dispatch 選一項手動的（long、bench、pending、real-ai、python-pending，或 nightly）。
- 專案規則照舊：代理與總指揮不跑每晚那一層（「不跑整套測試」）；工單照舊跑自己的測試，推送前要確認時跑 `test:push`。

### 8.3 主套件怎麼跑：不隔離、共用的資料凍結（0kt；使用者 2026-12-18）
- **量到的（改之前）**：主套件 993 檔、22,140 條，4 核的機器、vitest 預設 3 個 worker，整包約 31 分鐘。vitest 的分項：跑測試 75%、載入模組 24%、轉譯 1%。以前每個檔一個新的 worker，重新載入整個引擎（src 約 1,100 個檔、14 MB 的原始碼），一個檔約 1.2 秒。
  - 讀正式包（`packs/base/pack.json`，5 MB）本身不貴：讀約 30 毫秒、解析約 50 毫秒，約 190 個檔各讀一次合計約 15 秒 CPU，不到全部的 0.5%，所以沒有改成共用的載入。貴的是用它建一局：帶正式包的 `new Game` 約 0.6 秒（內容的格式檢查、功能的 ready 檢查；引擎那一邊，見下面最後一點）。
  - 測試本身最花時間的幾類（照檔加總）：跑多個種子的迴圈、正式包建一局、用 TEST_WORLD 建一局（`makeWorldGame` 這一系列，一局約 0.25 秒，其中約 0.15 秒是 `dataRules` 濾資料的規則表）、fast-check 的性質測試（每一輪建一局）。最慢的檔是 `tests/boundary/m2-meters-ai.boundary.test.ts`（每一輪性質測試建一局委託情境）與 `tests/features/M2-validators.whitebox.test.ts`。
- **現在的做法**：
  1. `vitest.config.ts` 的 `isolate: false`：同一個 worker 依序跑很多個檔，引擎、資料、testkit 只載入一次。載入模組從 24% 降到 2%。
  2. `tests/helpers/setup-shared.ts`（`setupFiles`；寫法在 `tests/helpers/freeze.ts`）：每個檔開始前把共用的純資料整棵凍結——engine/data 的每一個匯出、引擎入口（`src`、`src/features`）匯出的常數（`DEFAULT_NUMBERS` 這類數字表、種類清單）、testkit 匯出的純資料（`TEST_WORLD`、`CM_OFFICE`……）。誰去改它就當場丟 TypeError，不會默默污染同一個 worker 後面的檔。只凍結整棵都是純資料的（功能、類別、Map 不動）；已經凍結的直接跳過。`vitest.pending.config.ts` 也掛同一個，搬進主套件之前就知道。
  3. testkit 的 `dataRules`（`src/testkit/scenarios.ts`）照「功能的物件身分＋districtStates」快取：結果只看這兩樣（CORE_PACK 不變）。每次回傳新的包、content 與陣列；自己做出來的筆凍結。`makeWorldGame` 這一系列一局快約四成。
  4. `tests/helpers/0cs-pack.ts` 的 `packContent()`（同一個 worker 各檔共用）凍結。
- **結果**：同一台機器（4 核、15 GB）、同樣的 3 個 worker，整包約 31 分鐘 → 約 14 分鐘；測試的結果和改之前逐條一樣。打亂檔案的順序（`--sequence.shuffle.files`）再跑一次一樣、一樣快。每個 worker 的記憶體最多約 1.9 GB。worker 數照 vitest 的預設（核心數 − 1）：這台開到 4 個（`--maxWorkers=4`）整包只快 3%（13 分 14 秒；每個測試跟著變慢、CPU 多用 15%），記憶體多一個 worker，不值得。每次推送那一層的第一段（冒煙＋分層＋資料，104 檔）2 分 43 秒 → 1 分 33 秒。
- **寫測試的規矩（不隔離之後）**：
  - 不改共用的東西：engine/data 的匯出、引擎與 testkit 匯出的常數，和從它們拿到的物件（例：戰場的 `run.n` 沒有覆寫時就是核心的 `DEFAULT_NUMBERS`）。要改一份來測就先複製（`structuredClone`、展開），改複本。凍結的會丟 TypeError；引擎內部沒有匯出的常數凍結不到，改了照樣會污染後面的檔（0kt 時找到一個：`tests/whitebox/battle-run.whitebox.test.ts` 直接改 `run.n.pierceOverflow`，害 `tests/core/battle.test.ts` 紅，已改成換一份複本）。
  - 一個檔單獨跑綠、整包跑紅：先懷疑被前面的檔污染。`npx vitest run --isolate <檔…>` 照舊每個檔一個新的 worker；`--sequence.shuffle.files --sequence.seed=<數字>` 換順序重現。
  - `vi.spyOn`、`vi.setConfig` 不必自己還原也不會帶到下一個檔（vitest 每個檔結束時 `restoreAllMocks`、`resetConfig`）；同一個檔裡照舊自己還原。
  - 模組層級的可變狀態（`let`、`new Map()`）照舊登記在 `tests/features/0dj-step-queries.test.ts` 的 GUARDS。
- **引擎那一邊還能快的（改核心，要另開單）**：帶正式包建一局的時間大多在內容的檢查。一個 worker 跑正式包為主的 12 個檔（157 秒）的取樣：`ContentRegistry.loadPack` 約 41%（其中格式檢查 `validateEntries` 約 37%：`loadPack` 先整包檢查一次、裡面的 `load` 又每一種檢查一次，等於檢查兩遍）、`readyFeatures` 約 26%（任務的編譯與檢查約 19%、事件內文的檢查約 10%）、年齡的掃描 `underageAt` 約 6%（每一個節點都先組出路徑字串）。
