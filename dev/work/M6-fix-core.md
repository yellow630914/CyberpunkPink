# M6-fix-core（M6 收尾修正批・核心；寫的人 cpp-architect，2026-12-04）

- 交給：**cpp-architect 角色**（改的是 `coreDirs`；使用者 2026-12-03：至少 opus、xhigh）。分兩段派：**甲一**（第一步，別的組要用它的介面）與**甲二**（最後一步，全套清零）。兩段可以是同一位，也可以分開派。
- 目標：審查與 bug 裡屬於核心的部分做完（同輪接續草稿互相蓋掉、量表的兩個新欄位、物品的擋、存檔規則、回灌的四捨五入、句號、條件說明露鍵名），給乙丙丁組要用的介面；最後把全套（含 21 條負載逾時、m6-outside 187 秒）清到 0 紅、不變式重編成連續。
- 規格出處：dev/adr/0022（F1、F3、F4、F10、F13；本張的設計依據）；dev/reviews/2026-12-03-M6.md 應修 3、4、10，可選 14；dev/reviews/2026-12-03-M6-outside.md 應修 7、可選 5；dev/bugs/2026-12-03-B083、B090、B094、B113、B114；dev/work/M6-plan.md 末尾的「留」（M6-npc-life、M6-dress (b)、M6-quest-start、M6-npc-rel、M6-ui-look-merge (b)、M6-ui-mech、M6-ui-quest (5)）；docs/DECISIONS.md「2026-12-04 M6 收尾裁決」第 11 題；CORE_RULES 第 5 節；AI_TASKS 第 2 節。
- 可以改的路徑：`engine/src/core/**`、`engine/src/shell/**`、`engine/src/testkit/**`、`engine/src/index.ts`、`engine/schemas/**`、`engine/package.json`、`engine/vitest.config.ts`、`engine/vitest.pending.config.ts`、新檔 `engine/vitest.long.config.ts`；測試 `engine/tests/core/**`、`engine/tests/smoke/**`、新資料夾 `engine/tests/long/**`、`engine/tests/repro/**`、`engine/tests/fixtures/repro/**`；甲一第 13 項列的那幾個逾時測試檔（只改時限）；`dev/invariants.md`、`dev/adr/0022`（文末補記）、`dev/test-harness.md`。
- 不可以做的事：不改 `engine/src/features/**`（功能那一半由乙丙丁組做，每一項寫了交給誰）、不改 `engine/data`、`ui/`、`docs/`；不 commit、不 push；核心不讀不寫任何功能的 `state.ext`（存檔遷移那一處例外，見第 3 項）；遇到 ADR 0022 做不到的停下來回報。
- 不變式：**1247～1259**（甲一 1247～1255、甲二 1256～1259）。甲二最後把 1247 之後各組用的號碼重編成連續（見甲二第 4 項）。
- 一覽：甲一 13 項、甲二 5 項。

## 甲一（第一步；做完回報，乙丙丁組才開工）

1. **同輪接續草稿：衝突時重算**（B113、B114；審查應修 4；ADR 0022 F1）。
   - `core/state/changes.ts` 的 `ChangeDef` 加選填 `claims?(change, state): string[]`（這筆變更**整份換掉**的狀態位置的鍵）；`ChangeRegistry` 加 `claimsOf(change, state): string[]`（沒宣告是空）。核心的 `ext` 變更（`coreChanges.ts` 約 380 行）宣告 `[`ext:${c.key}`]`；順手看核心其他整份換掉一塊的變更（`actor.ext` 之類若有），有的一併宣告。功能的變更由各功能自己宣告（gear 的 `gear.wardrobe` 是乙組第 12 項）。
   - `core/state/hooks.ts` 的 `HookBus.run` 的每一筆回傳多 `index`（這個處理函式在那個掛點的序號）；加 `runOne(name, index, payload)`（只跑那一個，回傳同格式的一筆或 null）。
   - `core/state/commit.ts` 的 `commitInto`：`report.after`、`time.passed` 的回傳改記成「批」（掛點名、序號、owner、草稿）。依原本的順序提交；每一批提交之前，把這一批每份草稿的每筆變更的 `claimsOf` 合起來，若其中有鍵**已經被這一輪、別的 owner 先提交的報告**（含它們接著的報告）宣告過，就用 `runOne` 以現在的 `work` 重跑那一個處理函式（payload 其餘欄位不變：`report`／`from`、`to`、`before`），用新的結果取代這一批；一批最多重跑一次。同一個 owner 的批次之間不比。探針記一筆 `commit.rerun`（掛點、owner、撞到的鍵）。
   - 沒有衝突時行為不變：`tests/fixtures/repro/**` 的固定檔**不重錄就要全過**（這是本項的驗收之一）。
   - 測試（`tests/core/M6-fix-core.test.ts`，新）：兩個測試用的功能在同一份報告的 `report.after` 各回一份整份換掉 `ext.toy` 的草稿（一個加 a、一個加 b）→ 提交後 `ext.toy` 同時有 a、b，探針有一筆 `commit.rerun`；同一個 owner 的兩批不重跑；`time.passed` 也一樣（B114 的形狀：一個掛鉤在掛鉤當下用效果算草稿）；沒有衝突時報告序列與改之前逐位元組相同。
   - B113 的轉正要等乙組替 `gear.wardrobe` 宣告 `claims`（乙組第 12 項）；B114（`tests/probe/quest-trace.probe.test.ts` 的 `it.fails('B114：…')`）本項做完就該過，改成 `it`。
   - 不變式一條。
2. **量表的 `refuse` 與 `ceilAtFloor`**（B090 的核心那一半；裁決 11 的核心那一半；ADR 0022 F4）。`core/rules/meters.ts`、型別在 `core/types`：
   - `MeterDef.refuse?(state, key): string | null`：`clamp` 與 `budget` 對**所有**來源（含 builtin）先問它；拒收時整筆拿掉、提醒「「<量表名>」這一筆沒有算：<原因>」（和 `accepts` 同格式）。`accepts` 照舊只管非內建。
   - `MeterDef.ceilAtFloor?: boolean`、`ceilNotice?(state, key, at): string`：`ceilAtFloor` 為 true 時 `ceilOf` 在 `level: 'floor'` 也夾（約 109 行那個 `ctx.level !== 'floor'` 的例外不適用）；`level` 是 `floor` 而且被 `ceilOf` 夾掉（`target` 因 ceil 變小）時，`clamp` 回 `note`（`notice` 用 `ceilNotice` 的句子，沒寫用「「<量表名>」停在 <at>，多的沒有算。」）。其他來源被 ceil 夾住照舊不回 note。
   - 功能那一半：netrun 設 `refuse`（丁組第 15 項，轉正 B090）；npcs 的 `affinity` 設 `ceilAtFloor`、`ceilNotice`（丙組第 13 項）。
   - 測試：測試用的量表各一條（builtin 被 refuse 拿掉並有 note；floor 被 ceil 夾住並有 note；沒寫 `ceilAtFloor` 時 floor 照舊不夾）。不變式一條。
3. **存檔規則收 NPC 的日子三鍵與穿著鎖**（M6-plan 留：M6-npc-life「核心」、M6-dress (b)）。
   - `core/types/state.ts` 的 `SaveRules` 加 `npcLifeEvery: number`（預設 3，0～14 的整數，0 是關）、`npcLifeCatchup: number`（10，0～30）、`npcLifeIntimate: number | null`（60，null 或 0～100）、`dressLock: boolean`（true）；`core/state/blank.ts` 的 `DEFAULT_RULES`、`core/state/saveRules.ts` 的 `sanitizeRules` 同步（壞值回預設）；`rules` 變更（`coreChanges.ts` 約 259 行）收得到這四個鍵。
   - 存檔版本加一，遷移（`shell/save.ts`）：舊存檔的 `ext.npcs.life`（`every`、`catchup`、`intimate`，先讀 `features/npcs/life.ts` 確認欄位名）與 `ext.gear.dress_lock` 搬進 `rules`，搬完刪掉那兩個鍵（`ext.npcs` 的其餘、`ext.gear` 的其餘不動）。這是核心唯一碰功能 `ext` 的地方，註解寫明「一次性的遷移，M6 收尾」。
   - 功能那一半：npcs 改讀 `state.rules.npcLife*`、`setLifeSettings` 改成 `{ op: 'rules' }`、拿掉 `npcs.life.settings` 變更與 `ext.npcs.life`（丙組第 12 項）；gear 改讀 `state.rules.dressLock`、拿掉自己的那一份（乙組第 13 項）。
   - 測試：預設值、壞值回預設、舊存檔搬得過來（兩個鍵各一份手寫的舊存檔）、存讀之後還在。`ui/` 的存檔設定畫面由 M6-fix-ui 跟改。不變式一條。
4. **核心掛點 `item.block`**（審查應修 6 的核心那一半；ADR 0022 F3）：`core/state/hooks.ts` 的 `HookMap` 加 `'item.block': [{ state: GameState; actor: ActorId | null; item: string; uid?: string; use: 'sell' | 'craft' | 'dye' | 'give' | 'drop' | 'store' }, string | void]`；匯出 `itemBlock(k, state, q): string | null`（第一個非空字串，沒有是 null）。測試用一個假的回答者驗兩種結果。功能那一半：gear 回答、trade 與 craft 呼叫（乙組第 14 項）。
5. **條件的說明不露內部的鍵**（M6-plan 留：M6-quest-start「原因句露出 story:fx_ok」、M6-ui-quest (5)；ADR 0022 F10）：`core/rules/conditions.ts` 的 `flag`、`counter` 多選填 `text`（非空字串、最多 80 字；壞的照 validate 擋），`describe` 有 `text` 就回它；沒有時：`flag` 回「還沒有發生過需要的那件事」（`eq` 是 false：「已經發生的事讓這裡走不通」；其他值：「還沒到需要的那一步」），`counter` 回「需要的進度<rangeText>」。**不再出現 `c.key`**。`schemas/` 若有條件的 schema 一起補 `text`。改這兩句會讓少數測試的字串對不上：照新句子改，不要回退。quest 補名字是丙組第 14 項。
6. **句子的接法：戰鬥結算不重複句號**（B083；B115 用同一個工具）：新檔 `core/util/text.ts`，匯出 `endSentence(s)`（最後一個字是 `。！？!?…」』` 之一就原樣，否則加「。」）與 `joinSentences(lines)`；`core/battle/step.ts` 約 278 行的 `lines.map((l) => \`${l}。\`)` 改用它。`BattleEndExtra.lines` 的註解寫「行尾有沒有句號都可以」。轉正：`tests/probe/mech.probe.test.ts` 最後一條 `it.fails('B083：…')` 改 `it`；`tests/features/M6-mech-own.test.ts` 若比對了含「。。」的整行一起改（測試檔可以改）。
7. **回灌的四捨五入**（B094；CORE_RULES 第 5 節）：`core/battle/run.ts` 約 702 行 `Math.round(soaked * ratio)` 改成整數算法：`pct = Math.round(ratio * 100)`、`back = Math.floor((soaked * pct + 50) / 100)`。轉正：`tests/boundary/M6-hull.boundary.test.ts` 的 H2b 六條 `it.fails` 改 `it`，H5 拿掉跳過 .5 的那一行。不變式一條（回灌＝吃下的量 × 整數百分比，.5 進位，對所有整數 % 10～75 × 1～120 成立）。
8. **`hull.hit` 帶 `aimed`**（審查可選 14 的核心那一半）：`core/battle/registry.ts` 的 `hull.hit` payload 加選填 `aimed?: boolean`（這一擊算瞄準過：`AttackOpts.aimed`、武器的 `aimed` 特性、`tags` 含 `aimed` 三者任一），`run.ts` 約 694 行發 `hull.hit` 時帶上。功能那一半：mech 拿掉 `hooks.ts:27` 的模組層 `WeakMap`（乙組第 10 項）。
9. **`BATTLE_EVENTS` 補 deep 的三個標籤**（全套紅燈之一：不變式 54；`tests/core/battle-m1b-review-core.test.ts`）：`core/types/battle.ts:474` 的清單加 `'deep.call'`、`'deep.pollen'`、`'deep.tether'`，註解寫「深海的地形：呼名、花粉、繫線（CYBERSPACE 8.6）」；不變式第 54 條補一句。確認聽事件的人（curtain 的場熱、live 的亮點）只認自己列的標籤，各補一條測試（一拍 `deep.call` 不產生亮點、不改場熱）。
10. **`MarkerDef.rogue_door`**（M6-plan 留：M6-quest-start「rogue_door 不在核心 MarkerDef 型別裡」）：`core/types/grid.ts:43` 加選填 `rogue_door?: string`（群落居民的門：流竄 AI 的 id；給 colony 與 quest 讀）；`grid` 的載入檢查認得它（字串）。
11. **外殼：唯讀的戰鬥視圖入口**（M6-plan 留：M6-ui-mech「Game 給唯讀 battleView 入口」）：`shell/game.ts` 加 `battleView()`：沒有戰鬥回 null，有的話回功能的畫面函式要的那個唯讀視圖（先讀 `features/mech` 的 `mechView` 收什麼型別；介面現在自己 new 一個 `BattleRun` 去叫它），呼叫前後狀態逐位元組相同。測試一條。介面那一半在 M6-fix-ui。
12. **外殼的 AI 人物資料**（M6-plan 留：M6-npc-rel「shell 組 AI 人物資料要改用 npcDescOf／npcView」、M6-ui-look-merge (b)「成人場景／AI 正文改用 adultLookText」；AI_TASKS 第 2 節）：`shell/ai/people.ts` 現在只給稱呼與頭像。NPC 加描述與關係標籤（`features/npcs` 匯出的 `npcDescOf`、`npcView`，先讀它們的形狀），主角與夥伴加外觀（`features/creation` 匯出的 `adultLookText`；內容篩選關掉「身體的私密描寫」時用不含私處的 `bodyText`）。外殼可以 import 功能的 index（現在就 import 了 deck、npcs、scene）。給 AI 的欄位長度照 AI_TASKS 的上限夾。做不到（例如函式沒有從 index 匯出）就列回報，不硬做。測試：假的 AI 服務商收到的請求裡有那幾段，篩選關掉時沒有私處。
13. **測試的時限（設定的那一半）**（審查應修 10；ADR 0022 F13）：`engine/vitest.config.ts` 的 `testTimeout` 10_000 改 30_000、加 `hookTimeout: 30_000`、`exclude` 加 `tests/long/**`；新檔 `engine/vitest.long.config.ts`（`include: ['tests/long/**/*.test.ts']`、`testTimeout: 300_000`、`fileParallelism: false`）；`package.json` 的 `test:smoke` 改成 `vitest run tests/smoke && vitest run --config vitest.long.config.ts`。這一步**不搬**測試（搬 m6-outside 在甲二第 2 項，等丁組改完牆外）。順手把 dev/project.md「engine/ 怎麼跑」要補的一句寫進回報（長冒煙在 `test:smoke`）。

**甲一的測試**：`cd engine && npx tsc --noEmit`；`npx vitest run tests/core tests/data tests/probe/quest-trace.probe.test.ts tests/probe/mech.probe.test.ts tests/boundary/M6-hull.boundary.test.ts tests/features/M6-mech-own.test.ts tests/features/M2-fix-bugs.test.ts tests/repro tests/smoke/m6-replay.test.ts tests/smoke/m5-layers.test.ts tests/smoke/m6-layers.test.ts`（`tests/core/layers.test.ts` 一定要在內）。紅燈照實記，不擋進度。

## 甲二（最後一步：乙、丙、丁、庚組與 M6-fix-ui 都回來之後；2026-12-04 起也要等「NPC 站在格子上」那一批（`M6-people-core.md` 格甲二、`M6-people.md`、`M6-people-ui.md`）回來，見 M6-plan）

1. **分層檢查加「讀別的功能存在角色身上的東西」**（審查應修 3 的檢查那一半）：`testkit/layers.ts` 的檢查多掃 `actor.ext.<鍵>`／`a.ext.<鍵>`／`.ext.gear` 這類讀法：讀的鍵屬於別的功能（照 `EXT_READ_EXCEPTIONS` 同一套「鍵認得出主人」的規則）就是違規。例外清單（每一筆寫理由）：trade 讀 `worn`／`acc`／`carry`（M4 定的共用慣例）、roster 讀主角的 `ext.origin.roster`（建角的共用資料慣例），以及跑一次之後找到的其他既有用法（逐筆判斷是慣例還是違規；違規的列回報，不在這裡修功能）。乙組第 11 項做完之後 work、contract 不應再出現。測試放 `tests/smoke/m6-layers.test.ts`。
2. **牆外的長冒煙拆段**（牆外審查應修 7；ADR 0022 F13）：`tests/smoke/m6-outside.test.ts` 拆成三個檔：`m6-outside-reef`（買水道圖、過三段暗礁、沉船帶走到船心、過牆）、`m6-outside-deep`（渡口潛入、深海兩個海域、去一次群落）、`m6-outside-float`（群落走深海路到固定子網再回群落、浮點上浮），每段從 testkit 的具名情境或固定檔開始（沒有合適的情境就在 `testkit/m6` 補一個），各自在 30 秒內（單獨跑）；原本從頭走到尾的那一整趟搬到 `tests/long/m6-outside-full.test.ts`。拆完之後主套件裡牆外的斷言一條都不能少（列一張對照：原本每個 `expect` 在哪一段）。`m6-evergleam` 若單跑超過 30 秒照同樣的做法。
3. **冒煙裡的 `it.fails` 轉正**：`tests/smoke/m6-whitelist.test.ts` 的 B072、B073 兩條（丙組修 B072、丁組修 B073）、同檔「colony（門町）」那一條的放行清單多 `quest`；`tests/smoke/m6-sites.test.ts` 的 B074（丁組）。這三條的功能由各組修，冒煙檔只在這裡改（避免兩組同時改冒煙檔）；確認 B113（乙組轉正）、B110～B112、B078、B079、B075～B077、B080、B090～B093 都已經是 `it`，`grep -rn "it\.fails(" tests` 一筆都不剩（M6 以前的 bug 都已轉正）。
4. **不變式的號碼與出處**：各組用的保留號段（甲 1247～1259、乙 1260～1274、丙 1275～1289、丁 1290～1304、庚 1305～1309、戊 1310～1312）重編成從 1247 起連續（「NPC 站在格子上」那一批的 1320～1357 接在後面一起編（甲二已重編：器靈訂閱與這一批成了 1313～1349，對照見 `dev/adr/0022` 補記・甲二），引用包括 `dev/adr/0023` 與 `M6-people*.md`），改掉所有引用（`dev/adr/0022` 的補記、各組的測試註解、工單）；`tests/core/invariants-doc` 那一條要過。順手：第 1211 條的出處 W75 改成 W58（休息室「留一會兒」對到 W73；牆外審查可選 5）。
5. **全套清零**：`npm test`、`npm run test:smoke`、`npm run test:pending`（只剩 B009）各跑一次；剩下的紅逐條判斷（屬於哪一組的漏做、還是時限），能在核心或測試裡修的修掉，屬於功能的列回報給總指揮。固定檔：B091 的 `tests/pending/fixtures/B091.json` 由乙組搬到 `tests/fixtures/repro/`，這裡確認它在重播裡過；有因本批行為改變而必須重錄的固定檔，逐份寫原因。量一次全套的時間寫進回報。

**甲二的測試**：就是全套（這一張是本批唯一跑全套的）。

## 驗收

- `npx tsc --noEmit` 0 錯；甲二之後 `npm test`、`npm run test:smoke` 全綠，`npm run test:pending` 只剩 B009；主套件單條沒有超過 30 秒的。
- 甲一第 1 項：重播固定檔不重錄全過；B114 轉正。第 6、7 項：B083、B094 轉正。
- 每一項至少一條行為測試（測行為；掃原始碼只留負向檢查）；不變式照號段；`dev/adr/0022` 文末「實作補記：M6 收尾修正批・甲一／甲二」寫做法與 ADR 不同的地方、暫定讀法、設計書要跟著改的。

## 設計書要跟著改的（總指揮同步）

- DATA：條件 `flag`、`counter` 的選填 `text`（第 1 節的條件表）；存檔規則的四個新鍵（第 1 節或存檔那一節；NPC_SYSTEM 9.1「三個存檔設定」改成「存檔規則」、EQUIPMENT／EVENTS 2.4.2 的 `dress_lock` 改名 `dressLock` 並寫在存檔規則裡）；格子標記 `rogue_door`（DATA 14.x 群落那一段）。
- CORE_RULES 第 5 節：回灌「.5 進位」寫明。
- UI.md 第 15 節（存檔設定）：NPC 的日子三項與穿著鎖在存檔規則裡。
- dev/project.md「engine/ 怎麼跑」：主套件時限 30 秒；長冒煙在 `tests/long/`，`npm run test:smoke` 一起跑。
- dev/test-harness.md：同輪重算（`commit.rerun` 探針事件）、`tests/long/`。
