# 0ci：遭遇縮減進核心並用在內海面（待修 1）、敵人挑目標跳過倒下的人（待修 3 的引擎那一半，B120）、委託生成只挑走得通的組合（待修 18）

- 交給：cpp-architect（本單自己實作：核心與兩個功能一起改；總指揮 2026-12-10 派工）
- 狀態：做完（2026-12-10），待總指揮驗收
- 目標：
  1. 遭遇的點數與照人數縮減的函式放進核心（L4），委託的現實面與內海面共用；內海面照進網的人數縮減。
  2. 查清 B120 的引擎那一半：敵人挑目標要跳過倒下的人；倒下的主角照正式規則是不是本來就該結束戰鬥。規格沒寫的列給總指揮決定。
  3. 委託生成只挑入口、保全崗、目標彼此走得通的組合；fits 的圖全部走不通時不卡死、給一句讀得懂的原因。
- 規格出處：ENEMIES 第 13 節（點數、每少一人 −1.5、執行時縮減）、4.1～4.3 節（AI 挑目標、位置分、挑行動）；CYBERSPACE 8.1 節「遭遇」兩條；COMBAT_SYSTEM 2.3、2.4 節（後撤、補位）、8.1 節（倒下）、8.5 節（投降）；COMMISSIONS 6.1 節、第 9 節；COMMISSION_MAPS 第 1 節；dev/adr/0075（FIX-scale）、0076（FIX-reach）；dev/bugs/2026-12-06-B120.md；dev/work/FIX-scale.md、FIX-reach.md 的「要總指揮決定的問題」。
- 可以改的路徑：`engine/src/core/rules/`（新檔 encounter.ts 與 index.ts）、`engine/src/features/commission/model.ts`、`engine/src/features/netrun/`（start.ts、fixed.ts）、`engine/src/features/fixer/`（gen.ts、reach.ts）、`engine/tests/`（0ci- 開頭的三檔，與因內海縮減而要補人數的既有測試）、`docs/systems/`（ENEMIES、CYBERSPACE、COMMISSIONS、COMBAT_SYSTEM 的相關段落）、`docs/content/COMMISSION_MAPS.md` 第 1 節、`dev/work/`、`dev/adr/`。
- 可以用的介面：核心的 `RANK_POINTS`、`SQUAD_FULL`、`SQUAD_POINTS_PER_MISSING`、`encounterPoints`、`squadBudget`、`scaleEncounter`（`engine/src/core/rules/encounter.ts`，由 `'../../core'` 匯出）；`features/fixer/reach.ts` 的 `reachPlan`、`compatible`（同功能內）；`features/netrun/start.ts` 的 `drawnRanks`（同功能內，fixed.ts 也用）。
- 不可以做的事：改 `ui/src/stores/engine.ts`、`engine/src/shell/game.ts`、`engine/src/core/grid/`、`engine/src/core/state/commit.ts`、`engine/src/core/util/clone.ts`、`engine/src/core/rules/passive.ts`、`engine/src/features/quest/`、`creation/`、`lure/`、`engine/packs/`、`tools/import/`、`dev/invariants.md`、`docs/log/DECISIONS.md`、`dev/待修清單.md`；動「開場夥伴補武器」（另一張單）；為了內容或年齡的理由處理玩家匯入的東西（可達性是為了不卡死，不是審核：匯入的圖照收、不改，只是生成時挑走得通的組合）。不變式寫「(待編號)」。
- 驗收測試（開工時先寫好；第一、三節的在改之前會失敗，第二節的查證時已經成立、當回歸用）：
  - `engine/tests/features/0ci-net-scale.test.ts`（第一節，13 條；改之前 9 條失敗）
  - `engine/tests/core/0ci-battle-down-target.test.ts`（第二節，3 條；已經成立）
  - `engine/tests/features/0ci-gen-reach.test.ts`（第三節，7 條；改之前 5 條失敗，另 2 條是不該變的：上鎖的門照常用、亂數用法不變）
- 完成時回報：改了哪些檔、測試結果、遇到的規格問題、要總指揮決定的事、請測試 session 重驗的點。

## 一、遭遇的點數與縮減進核心，內海面也縮（待修 1，FIX-scale 問題 1）

### 規格

- ENEMIES 第 13 節：預算是對四人的面算的，每少一人 −1.5；執行時縮減從尾巴砍、至少留 1 個、四人以上不加。
- CYBERSPACE 8.1 節：內海的遭遇照 ENEMIES 第 13 節的點數組（一般 4 點、閘門前的層主 6 點、最後一場首領戰 8 點）；「人數少於四人時，預算照 ENEMIES 第 13 節扣」。規格寫了，只是引擎沒做。

### 做法

| 項 | 做法 |
|---|---|
| 核心 | 新檔 `core/rules/encounter.ts`（L4）：`RANK_POINTS`、`SQUAD_FULL`、`SQUAD_POINTS_PER_MISSING`、`encounterPoints`、`squadBudget`、`scaleEncounter`，內容原封不動從 `commission/model.ts` 搬過來；`core/rules/index.ts` 匯出 |
| 委託 | `commission/model.ts` 刪掉自己那一份，改成從核心轉出去（`commission` 原本對外的名字照舊，FIX-scale 的測試不用改）；`run.ts` 不動 |
| 內海的人數 | 進網的人：`partyOf(state, setup.party)`（委託的內海階段只算有橋、有甲板、真的潛進去的人），至少 1 |
| 內海縮哪幾場 | `netrun/start.ts` 的 `build`（生成的子網：每一層的一般遭遇、守閘門的層主、最後一層的首領戰；`setup.encounter` 指定的守閘門組合也算，迷宮館的組別組合走這裡）與 `netrun/fixed.ts` 的 `buildFixed`（固定子網裡靠抽的那幾場）。先套連動（少一半、少幾個、蕾絲降一級；`encounterAfter`），再照人數縮；預算基準是模板那一組自己的點數（和現實面同一個讀法） |
| 內海不縮的 | 巡邏（規則表的 `patrol`）、追蹤度到 30／60 叫來的、被定位之後的增援（`dig.ts`）、`net_map.foes` 寫死的、稽核週加的白蕾絲、目標「打倒」加進去的指定敵人。理由：現實面的增援也不縮（ADR 0075）；寫死的與指定的是內容作者點名要在的 |
| 報告 | 縮減過的那一趟，進網的報告（`netrun.enter`）的摘要與 `narration.results` 多一句「隊伍只有 N 人，網內的守備照人數縮減：A 個減成 B 個。」（A、B 是這一趟所有靠抽的遭遇加總）；沒有縮不說 |
| 掛點 | `netrun.foe_ref` 的 `ranks` 收到的是縮減之後的那一組（`index` 照縮減之後的順序） |

### 讀法（工單沒寫、我定的；要改請總指揮說）

1. 內海的「出戰人數」是進網的人，不是整隊。委託的內海階段，沒有橋或甲板、留在現實當輔助的人不算。
2. 巡邏、追蹤度叫來的、定位之後的增援不縮（同現實面的增援）。巡邏本身就是 2～2.5 點的輕遭遇。
3. `net_map.foes` 寫死的不縮：那是固定子網的作者點名放的（固定的劇情戰）。
4. 永晝園、迷宮館、簾後館這些用 netrun 生成的地方一樣縮（CYBERSPACE 8.1 節沒有排除）：永晝園原點的「推薦」照留下來的那幾個位置推（兩個人的首領戰只剩接待員，沒有推薦）。
5. 自己去挖的子網七天內再進去用留著的那一份，照第一次進去的人數（不重新生成）。

### 要總指揮決定的（第一節）

| # | 題目 | 現況 | 建議 |
|---|---|---|---|
| A1 | 迷宮館的特別賽「雙人賽」（CYBERSPACE 8.2 節：只能兩個人報名，獎金照四人算） | 引擎還沒有做這一條特別賽；照本單的讀法，做了之後遭遇會照兩人縮減，獎金又照四人算，等於兩頭好處 | 建議寫明雙人賽的遭遇不縮（照四人的量打，所以獎金照四人算）；做那一條時在 setup 給一個「照四人算」的旗標，netrun 的 `squad` 用 4。現在不用動 |
| A2 | 單人、兩人打首領戰只剩首領 | 首領照 ENEMIES 第 13 節「對決的修正」打折（enemies 的 `strengthOf` 已經照上場人數算：一個人生命 ×0.35、傷害 ×0.5） | 不用改；平衡重跑時把內海單人、兩人的首領戰一起量 |

## 二、B120 的引擎那一半：敵人挑目標跳過倒下的人

### 查證結果

1. **倒下的主角不結束戰鬥，這是規格**：COMBAT_SYSTEM 8.1 節「個別的人倒下不算戰敗……主角倒下、夥伴還站著，戰鬥繼續，由玩家操縱剩下的人」「全隊倒下才是戰敗」。引擎照做（`run.checkResult` 看我方還站著的人數是 0 才判輸）。不改。
2. **敵人挑目標本來就跳過倒下的人**：AI 的候選是 `hostiles` → `unitsOf` → `onField`（`!u.out && u.slot >= 1`），倒下（`out: 'down'`）的人不在裡面；招牌行動、制伏、無人機、監視挑目標也都走 `unitsOf`。`prefer_slots` 是 ENEMIES 4.2 節的「偏好格」（敵人自己想站哪一格），不是挑目標，沒有「指到倒下的人」這回事。
   - 探針看到的「鎖定倒下的主角」是 `BattleUnit.lock`：它記的是這個敵人**最後一次**指定的目標；敵人之後一步都沒有做（見下面），它就一直留著倒下的主角。畫面用的 `lockedTarget` 對退出的人回傳 null，不會顯示。
   - 所以這一半**不用改程式**；`engine/tests/core/0ci-battle-down-target.test.ts` 把它固定下來（候選、偏好第 1 格的敵人打第 2、3 格的夥伴、主角倒下戰鬥繼續、全隊倒下才輸）。
3. **B120 真正卡住的原因**（2026-12-10 用 `commission-defeat.probe` 的 `party = true` 重現：FIX-scale 之後 hive、sakura 不再卡，corp 的 solo 仍卡在第 280 回合）：
   - 我方：主角在第 1 格倒下；夥伴潘妮、雷在第 2、3 格，空手（`1d+0`，近戰，射程 [1,1]）、**沒有橋**（沒有感載）。我方第 1 格有掩體，所以後排不補位（COMBAT_SYSTEM 2.4 節：空格的遮蔽還在，後面的人可以留在原地）。
   - 敵方：野犬逃走了；剩下屋頂的信差在敵方第 2 格（敵方第 1 格也有遮蔽），手上只有**自製感官彈槍（神經）**。
   - 每一輪：信差朝夥伴開槍 →「沒有橋，神經傷害對他無效」→ 換彈；兩個夥伴碰不到第 2 格的敵人，每回合「進入監視」。雙方都打不動對方，永遠分不出結果。
   - 舊的那一輪（FIX-scale 之前，四個敵人）多了近戰的野犬與扒手（偏好第 1 格）：近戰只打得到對方第 1 格（COMBAT_SYSTEM 2.4 節「近戰打不到第 2 格以後的人」），我方第 1 格空著，他們沒事可做，`lock` 留在倒下的主角身上——這就是 B120 寫的「只鎖定倒下的主角」。
4. 真人玩不會卡：玩家隨時可以**投降**（COMBAT_SYSTEM 8.5 節，副本裡也可以），只是算戰敗。卡住的是自動代打（`playOut` 的 `battleNext({ anyone: true })`，冒煙與探針用）。

### 要總指揮決定的（規格沒寫）

| # | 題目 | 現況 | 建議 |
|---|---|---|---|
| B1 | 神經、快感武器打**沒有橋**的目標：AI 要不要還挑他、還用這把打 | ENEMIES 4.1、4.3 節的權重與分數沒有「打不動」這一項；AI 會一直朝沒有橋的人開神經槍（0 傷害） | 建議加：AI 挑目標時，手上這把對他打不出傷害（神經、快感對沒有感載的人）的權重 ×0；全部都打不動時，改用有分數的別的行動（換武器、打遮蔽、監視）。是核心 ai.ts 的改動，要先改 ENEMIES 4.1 節 |
| B2 | 敵人要不要**打遮蔽**（COMBAT_SYSTEM 2.4 節「要逼後排上前，先把空格的遮蔽打掉」） | `hit_cover` 沒有 `aiScore`，AI 從來不用；ENEMIES 4.3 節的表也沒有這一列 | 建議加一列：近戰型或手上的武器打不到任何人、而且對方第 1 格空著但有遮蔽時，打遮蔽 2.5（只有遠程武器能打遮蔽；近戰型自己打不了，要靠同伴） |
| B3 | 雙方都打不動對方的**僵局** | 規格沒有回合上限；真人有投降 | 建議遊戲規則不加回合上限（真人有投降與脫離）；自動代打（testkit 的 `playOut`、冒煙的 `fightOut`）另外處理：連續 N 輪雙方都沒有造成傷害、狀態、站位改變，就替我方投降，報告寫「僵局，代打投降」。這是測試工具（核心目錄的 testkit），要的話開一張小單 |
| B4 | 開場夥伴的武器與 `ai` | 開場夥伴（`npc_xiaomai` 等）沒有裝備，空手 `1d+0` 打不穿護甲 1 | 另一張單（待修 3 的資料那一半），本單沒動 |

B1、B2 任一個做了，B120 的這一種（遠程的神經槍對沒有橋、空手的夥伴）還是可能卡（信差換不了武器、也打不到遮蔽後的近戰夥伴）；真正能保證打得完的是 B3 或 B4。

## 三、委託生成只挑走得通的組合（待修 18，FIX-reach 問題 1）

### 做法

| 項 | 做法 |
|---|---|
| 走法 | 重用 `fixer/reach.ts` 的 BFS（和載入時的可達性警告同一套）：上鎖的門算過得去（憑證、撬鎖、破門、接管）、連接格換圖站在落點、其他不能走的格當牆 |
| reach.ts | 新 `reachPlan(map, sheetId, goalMark?)`：這一頁每個入口走得到的崗與目標（`reach`）、走得通的入口（走得到至少一個崗，要目標時也走得到至少一個目標標記），照版面的順序；`compatible(plan, ordered)`：從洗好的入口順序裡挑出彼此相容的一組（第一個當錨，之後的入口要和目前留下的入口有共同走得到的崗與目標），回傳這一組入口、它們都走得到的崗與目標（照版面的順序）。每張地圖的結果照 `map.sheets` 這個陣列記在 WeakMap 裡（內容不就地改，不重算）；讀不了回 null |
| 挑圖 | `sheetsFor`：每一個用到的圖頁除了要有 E、G（最後一個現實面的階段還要有目標標記），還要至少一個走得通的入口；走不通的圖不進籤筒 |
| 挑入口、崗、目標 | 每個現實面的階段：洗牌只洗走得通的入口；分支輪流用 `compatible` 留下的入口；崗從它們都走得到的崗挑；決定性的目標從它們都走得到的目標挑 |
| 亂數 | 每個入口都走得到每個崗與目標的圖（正常的圖），候選的清單和以前一模一樣、亂數用法不變：同一個種子生成同一件（測試用示意世界的辦公室比對改之前的 12 件） |
| 退路 | fits 的圖都走不通時，這一次生成不成立，原因是「fits 含 <類型> 的地圖都走不通：<圖 id>（圖頁 <id> 的入口都走不到保全崗或目標），這一件放不下。」；照原本的重抽（換類型、勢力；最多 GEN_RETRIES 次），還是不行那一天少給一件（`offersFor`），事件指名的委託走原本的「這次湊不出一件委託，這一筆沒有算」。不丟例外、不卡死 |
| 載入的警告 | `reachWarnings` 照舊（每個走不通的入口一句），句尾改成「生成委託時不會挑這個入口」；說明的註解同步 |

### 讀法

1. 只有一張圖頁裡的入口、崗、目標（生成本來就只在同一頁挑）；跨圖頁走得到的（樓梯上樓再下來）照 BFS 算。
2. 圖的格式壞掉讀不了時（核心載入另外擋），當成不知道、照以前的挑法（不因此把圖剔掉）。
3. 不擋載入、不改匯入的圖：玩家匯入的圖照收，只是生成時不挑走不通的組合。
4. 核心載入時已經要求每一格地板都從「某個」入口或連接格走得到（`core/grid/model.ts` 的 `sheetProblems`），所以單一圖頁裡的崗、目標不會整個封死；實際會遇到的是入口封在口袋裡（那個入口不挑）與崗、目標只能從別張圖的樓梯下來（那一頁一個走得通的入口都沒有，整張圖這一件不挑）。驗收測試的圖照這個畫。

## 不變式（2883～2885）

- 2883 遭遇的點數與照人數縮減的算法只有核心一份（`core/rules/encounter.ts`）；委託的現實面與內海面都用它。內海面照進網的人數縮減一般遭遇、層主、首領戰（生成的與固定子網抽出來的），巡邏、追蹤度叫來的、定位之後的增援、`net_map.foes` 寫死的不縮；縮過的那一趟進網的報告多一句。（`engine/tests/features/0ci-net-scale.test.ts`）
- 2884 敵人 AI 挑目標的候選不含退出（倒下、逃走、被制伏……）的單位；主角倒下、夥伴還站著，戰鬥繼續，全隊倒下才是戰敗。（`engine/tests/core/0ci-battle-down-target.test.ts`）
- 2885 委託生成的每個現實面的階段，分支的入口、保全崗、決定性的目標彼此走得通（上鎖的門算過得去）；fits 的圖全部走不通時生成不成立、帶讀得懂的原因，不丟例外；每個入口都走得通的圖，生成結果和亂數用法不變。（`engine/tests/features/0ci-gen-reach.test.ts`）

## 規格同步（已改）

- ENEMIES 第 13 節「執行時縮減」：內海面也縮（核心共用）；ENEMIES 4.1 節：候選只有還站著的人，偏好格不是挑目標。
- CYBERSPACE 8.1 節「遭遇」：人數怎麼數、縮哪幾場、不縮哪幾種、報告的一句。
- COMMISSIONS 6.1 節：縮減也用在內海面；第 9 節：生成只挑走得通的組合與退路。
- COMMISSION_MAPS 第 1 節（1.5 節）：入口封住的圖照收，生成不挑走不通的入口。
- COMBAT_SYSTEM 8.1 節：敵人不挑倒下的人（一句）。
- ADR 草稿：dev/adr/0090。

## 結果

- 驗收測試：`0ci-net-scale` 13 條、`0ci-gen-reach` 7 條、`0ci-battle-down-target` 3 條全過（改之前分別 9、5、0 條失敗）；`FIX-scale`、`FIX-reach` 照過。
- 相關的既有測試（名字含 net、commission、fixer、maze、scale、reach、gen、battle、enem、defeat、curtain、wreck、deep、arena、evergleam 的 145 個檔，加 tests/smoke，再加其餘用到 netrun、委託、看板的 48 個檔）：照「不縮」寫的 7 個檔、12 條改了（下表），其餘全過。唯一失敗的是別的 session 還在做的 `0cl-sea-gaps`（資料還沒進，和本單無關）。
- `npx tsc --noEmit`（src 沒有錯）、`npm run layers`、`python3 tools/docs/check.py`（0 個問題）都過。

| 檔 | 哪幾條 | 怎麼改 | 為什麼 |
|---|---|---|---|
| `tests/features/M6-evergleam.test.ts` | 原點：推薦、接待員…… | `rigIn({ ...TAGGED, party: 3 })` | 兩個人的首領戰只剩接待員，看不到推薦；三個人留接待員加一個，推薦給同伴 1 |
| 同上 | 戰敗的三條（全隊倒下被接受、還沒接受、規則表可以改） | `WEAK` 的武器命中 1 → −50 | 兩個人只對上一個雜兵，命中 1 的武器慢慢磨也打得贏；要的是「打不動、打輸」 |
| `tests/features/M3-maze.test.ts` | 館主廳的守閘門那一場的組合 | `party: 4` | 看的是組合本身 |
| `tests/features/M4-curtain-run.test.ts` | 任何種子生成的四幕都合格 | `companions: 3` | 守閘門的組合看模板本身 |
| `tests/features/M3-netrun-nodes.test.ts` | 打倒：沒指定 foe 就是那一場 | 後半 `party: 4` | 兩個雜兵原樣 |
| `tests/features/M3-netrun-dig.test.ts` | 每層的遭遇……首領戰的預算 | 加 `party` 選項（預設 2，和原本一樣），這一條 `party: 4` | 看預算本身 |
| `tests/features/M3-netrun.test.ts` | 開戰、encounter 加 fx、每一個敵人是一筆 enemy_pick | `party: 4`；開戰那一條我方的名單改成四個人 | 看連動與 enemy_pick 本身 |
| `tests/features/M6-net-maps.test.ts` | 寫了 foes 的 f 照資料……首領戰的組合 | 加 `party` 選項（預設 1，和原本一樣），這一條 `party: 4` | 抽的組合原樣；寫死的不縮在 0ci-net-scale |

## 請測試 session 重驗

- 內海：單人、兩人、三人潛進委託的內海階段與自己去挖的子網，每一層遭遇的人數（一般 1／1／2 個雜兵，層主 1／1／1 個精英，首領戰只剩首領／只剩首領／首領加一個雜兵）；進網的那一則有「隊伍只有 N 人……」一句；四人照原樣。
- 迷宮館新手組、公開組單人、兩人、三人進去：守閘門的組合（精英、精英、雜兵，6 點）都剩一個精英（三人的預算 4.5，兩個精英 5 點還是超過）。
- 委託生成：用正式世界看板抽幾十件，每件每個現實面的階段都走得到崗與目標（冒煙的 `playStageSafe` 不再因為入口封住走不到）。
- B120：B1～B4 總指揮決定前不用重驗；開場夥伴補武器那一張做完之後，`commission-defeat.probe` 的 `party = true` 七個出身都應該分得出勝負。
