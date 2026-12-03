# M6-mech-gaps

- 交給：cpp-feature（sonnet）
- 目標：M6-mech-own 回報的兩個缺口的功能那一半：(1) 己方的殘響接手（核心的出口由 M6-core-gaps 補好之後，mech 回答 `turn.control` 的 `auto`）；(2) 臨檢沒收機甲（接縫開在 security 的掛點 `scan.carried`：回答多一個選填的 `seize`，mech 用它改寫存檔的機甲）。
- 規格出處：ENEMIES 第 537 行（殘響接手）；ITEMS 14.6 節（通用備援路線一的 `echo`、「最壞的情況」）與第 3165 行（待補）；COMBAT_SYSTEM 第 542、549 行（待補）；dev/work/M6-plan.md「總指揮補充（M6-mech-own 回報後）」；dev/adr/0021 文末「M6-sites 的讀法」W106、W107。
- 可以改的路徑：`engine/src/features/mech/`（`traits.ts` 的 `echo_takeover` 一段、`loadout.ts` 帶 `echo`、`carry.ts` 的 `scan.carried` 回答、`own.ts` 的 `WHERES`、`PATCHABLE` 與格式檢查、M6-mech-garage 做的整備費與 `garageView`／`routeOffers` 幾行）、`engine/src/features/security/scan.ts`（接縫，幾行）、`engine/tests/features/M6-mech-gaps.test.ts`（新）、dev/invariants.md（1237～1244）。
- 可以用的介面：M6-core-gaps 的 `turn.control` 的 `out.auto`／`out.why`（`k.battle.on('turn.control', …)`；寫法照 `features/malware/passive.ts`）；mech 自己的 `aiExt(unit).takeover`、`mech_ready.traits`、`mech.patch`；security 的 `scan.carried`、`itemsStep`。
- 不可以做的事：不改核心；不改 gear 對 `scan.carried` 的回答；security 除了下面寫的接縫不動；不做贖回（之後的內容）；共同的規定見 dev/work/M6-plan.md。

## 要做的

1. **己方的殘響接手**（W106）：
   - 帶進戰鬥：存檔裡 `echo: true` 的那一具，`mech_ready.traits` 多 `echo_takeover`（`loadout.ts`）。`mech.reboot` 成功拿掉 `echo` 之後就不帶。
   - 啟動時照舊擲 d6（`traits.ts` 已經寫 `aiExt(unit).takeover = 回合` 與那一句話；那一句改成兩邊都對的說法：「殘響接手了這一回合：機甲自己打最近的敵人，不聽機師的。」）。
   - mech 回答核心的 `turn.control`：這個單位有 `takeover`、還沒用掉、而且不是敵方 → `out.auto = true`、`out.why = '的殘響接手了這一回合'`（核心組句時接在單位名後面，照 core-gaps 的回報調整），記成用掉（只一回合；在 `aiExt` 記 `takeover_used`）。啟動那一回合已經是這個單位自己的回合時，接手的是**下一個**屬於他的回合（核心在回合開始時才問）。
   - 擲到 6：照舊持續 +1。
2. **臨檢沒收機甲**（W107）：
   - `scan.ts`：掛點 `scan.carried` 的參數多 `faction?: string`（這一次掃描的勢力，`p.setup.faction`）；回答的每一筆多選填 `seize?: Change[]`（`HookMap` 的宣告跟著改）；`carriedOf` 把它帶在 `Carried` 上；`itemsStep` 沒收時用 `c.seize ?? [{ op: 'item', id: c.item, qty: -1 }]`（`seize` 不是陣列、空的、或有一筆不是物件或沒有 `op`，就當沒寫）。
   - mech 的回答（`carry.ts`）：背著的那一具多 `seize: [{ op: 'mech.patch', id, patch: { where: 'seized', seized: { faction?, day }, core: <拿掉> } }]`（`day` 是 `state.time.day`）。
   - `where: 'seized'`（**W107 等使用者定**，先照這個做）：`WHERES` 多 `seized`；`seized: { faction?, day }` 是新欄位（`PATCHABLE` 加上、格式檢查加上）；核心從骨架上拆回機師身上（`core` 拿掉；ITEMS 14.6「最壞的情況」：核心不會壞、不會卡死）。被扣押的那一具：不能帶出、帶不進戰鬥、不收整備費、不佔名額、不能修、不能換裝；`garageView` 寫「被<勢力名>扣押」（沒有勢力寫「被扣押」）；機師因此算「沒有接著核心的機甲」，備援路線與 `mech_grant` 可以給他新的一具。
   - 使用者若改定成「整筆刪掉」：回報要改的地方（要一個刪除的變更）。
3. 不變式（1237～1244）：接手只一回合、只對己方；`seize` 沒寫時沒收照舊扣物品；扣押的機甲沒有 `core`、帶不進戰鬥、不收整備費。

## 驗收條件（`engine/tests/features/M6-mech-gaps.test.ts`；測試自帶一具 `echo: true` 的骨架、一個臨檢點）

- `echo: true` 的那一具啟動擲到 1：機師的下一個回合 `control` 是 `ai`、打的是敵方、回合結束換回玩家、再下一回合照常由玩家操作；擲到 2～5 沒事；擲到 6 持續 +1；重啟拿掉 `echo` 之後不擲；敵方的回收者照舊（敵人本來就是 AI，沒有那一句以外的變化）。
- 臨檢：背著掛武器的那一具被掃到 → `where: 'seized'`、`seized.faction` 是那一個勢力、`core` 拿掉、背包沒有少東西；拆光武器、有執照時放行；放在車庫、載具上的掃不到；扣押之後整備費不收、帶不進戰鬥、`routeOffers` 把那位機師列為可以選的人。
- gear 的武器（沒有 `seize`）照舊扣物品；security 既有的測試原樣全過。
- `npx tsc --noEmit` 0 錯；M6-mech、M6-mech-own、M6-mech-garage 的測試全過。

## 依賴

M6-core-gaps（核心的 `auto`）；M6-mech-garage（都改 `features/mech`，排在它之後）。

## 完成時回報

改了哪些檔、測試結果、security 改的幾行、核心 AI 在接手的那一回合打得對不對、ITEMS 14.6 與 COMBAT 9.4 的兩項「待補」要怎麼改寫。

## 做完了（2026-12-03，cpp-feature）

- 改的檔：`engine/src/features/mech/own.ts`（`WHERES` 多 `seized`、`MechUnit.seized?: { faction?, day }`、`PATCHABLE` 加 `seized`、格式檢查、`seizedText`）、`carry.ts`（`scan.carried` 帶 `seize`、`moveBlock` 的扣押原因）、`loadout.ts`（`echo: true` 帶 `traits: ['echo_takeover']`）、`traits.ts`（殘響那一句、`takeover_used`、`turn.control` 的回答）、`ai.ts`（放寬看 `u.autopilot`）、`garage.ts`（`garageView.seized`、`garageBlock`）、`repair.ts`（`commonBlock`，修理、大修、換裝、升級、換骨架、緊急處理共用）、`routes.ts`（重啟核心）、`upkeep.ts`（不收）、`ownview.ts`（`WHERE_BLOCK`）、`grant.ts`（`where` 不收 `seized`）、`index.ts`（匯出 `peekAi`、`seizedText`）；`engine/src/features/security/scan.ts`（接縫，見下）；新測試 `engine/tests/features/M6-mech-gaps.test.ts`（20 條）；`engine/tests/features/M6-mech-own.test.ts` 改三處（見下）；dev/invariants.md 1237～1244。
- security 改的：`scan.carried` 的 `HookMap` 宣告（問題多 `faction?`、回答多 `seize?: Change[]`）、`Carried.seize`、`seizeOk`（非空陣列、每一筆是有 `op` 的物件）、`carriedOf` 多一個 `faction` 參數、`itemsStep` 一行 `flatMap(c => c.seize ?? [item −1])`，共約 12 行。
- 殘響接手：`hull.mount` 擲 d6 照舊（1 記 `takeover`、6 +1 回合）；`turn.control` 的回答在 `traits.ts`：有 `takeover`、沒用掉、有機體、沒倒下、`control` 不是 `ai`、不是敵方、`out.puppet` 沒設 → `out.auto = true`、`out.why = '的機甲由殘響接手了這一回合'`、`takeover_used = true`。啟動那一回合已經問過了，所以接手的是之後第一個他的回合。啟動那一句改成「<名> 的殘響接手了這一回合：機甲自己打最近的敵人，不聽機師的。」兩邊共用。
- 核心 AI 在接手那一回合打得對：目標只有敵方（`hostiles`）；`ai.ts` 認 `source: 'own'` 而且 `u.autopilot`，會換檔、充能主砲（測試用主砲骨架驗到 `charge`）；己方機甲沒有 `autopilot` 時 `ai.step` 回 false；己方不會被 AI 啟動。
- 扣押：`scan.carried` 對背著的那一具回答 `seize: [{ op: 'mech.patch', id, patch: { where: 'seized', seized: { faction?, day }, core: null } }]`。`unitProblems`：`where: 'seized'` 一定要有 `seized`、不能有 `core`。不能修、換裝、領走、放上車、放車庫、重啟核心（原因「這具機甲被<勢力名>扣押，拿不到。」），不收整備費，帶不進戰鬥，`pilotMech` 沒有 → `routeOffers.pilots`、`mech_grant` 可以再給新的一具。
- 測試：`M6-mech-gaps` 20 條全過；`M6-mech*`（mech、own、garage、enemy、counter）、`M2-security`、`M4-security-m4`、`M2-gear`、`core/layers`、`core-gaps-m6` 共 10 檔 396 條全過；再加 `tests/whitebox`、`tests/boundary`、`M2-fix-bugs`、`M1-picks` 共 85 檔 1979 條：紅 2（`boundary/m2-meters-ai` 的 fame、rep 兩條性質測試逾時 10 秒，和另一位同時跑全套搶 CPU，測試檔自己的註解說過全套平行時偶爾超時，與這一張無關）。`npx tsc --noEmit` 只剩 `tests/features/M6-quest-run.test.ts` 的 `GameState` 未使用（M6-quest-run，不是這一張）。
- 改既有測試（`M6-mech-own.test.ts`）：(1) 殘響那條原本斷言「不帶 `echo_takeover`」，改成斷言帶；(2) 臨檢那條的 `toEqual` 改 `toMatchObject`（回答多了 `seize`）；(3)「被沒收時」那條只改標題（內容仍成立：預設那一筆套不上機甲）。
- 設計書要跟著改：ITEMS 14.6 與 COMBAT_SYSTEM 9.4（第 542、549 行）兩項「待補」：(a) 殘響接手＝啟動時擲 d6、1 的話機師的下一個回合（不是啟動那一回合）由機甲 AI 打最近的敵人，只一回合，AI 會換檔與充能主砲；(b) 臨檢沒收＝機甲被扣押（`where: 'seized'`，記勢力與日子），核心拆回機師身上，不收整備費、不能出戰、不能修，機師可以再走備援路線拿新的；贖回是之後的內容。ENEMIES 第 537 行「第一回合由 AI 接手」對己方要寫成「下一個回合」。DATA 7.6 的 `where` 補 `seized` 與 `seized` 欄位。dev/work/M6-plan.md 第 12 項（W107）標已做（暫定）。
- 暫定讀法：(1) 己方的接手是「啟動之後下一個他的回合」，不是啟動那一回合（核心在回合開始時才問，工單如此）；(2) 傀儡已答 `puppet`（在 mech 的回答之前跑）時不用掉接手，沒有保證兩邊的先後；(3) 啟動的訊息對己方是在啟動那一刻說「接手了這一回合」，實際是下一回合，工單指定的句子照用，之後潤飾可以對己方改成「下一個回合」；(4) 扣押記勢力用 id、畫面名取 `faction` 的 `short`，再 `name`，查不到用 id；(5) 沒有 `seize` 的 gear 武器行為不變。
- 留給後續：贖回（之後的內容）；W107 若使用者改定成「整筆刪掉」：要一個刪除機甲的變更（現在沒有 `mech.delete`），`carry.ts` 的 `seizeOf` 換成它、`WHERES`／`seized` 欄位／`garageView.seized` 拿掉；扣押的機甲目前永遠留在存檔裡（不佔名額也不收費）。
