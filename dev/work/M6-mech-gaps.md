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
