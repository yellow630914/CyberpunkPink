# M6-smoke

- 交給：cpp-architect 角色（**改的是核心的測試基礎建設**；可以改 `engine/src/testkit/`、`engine/tests/smoke/m6*.test.ts`（新）、`engine/tests/fixtures/`（種子重播的固定檔）、`engine/tests/core/layers.test.ts`（只加新功能的分層規則，若需要）、dev/test-harness.md、dev/invariants.md（1163～1179，與 M6 全段的重編））
- 目標：M6 的收尾第一步：具名的情境（testkit）、冒煙主幹、種子重播、分層檢查、test-harness 與不變式對一次（M6 的不變式重編成連續）。斷掉的地方寫 bug 報告，不在這一張修功能。
- 規格出處：dev/test-harness.md 第 1、4、5、6 節；dev/work/M6-plan.md「建議的順序」每一波做完時走得通的那一段、「審查與測試的重點」；dev/adr/0021 第十二節（示意線）；dev/work/M5-smoke.md 的做法。
- 可以用的介面：testkit 既有的 `makeState`、`makeGame`、`BATTLE_SETUPS`、`playOut`、`fixDice`、`observed`、M5-smoke 的情境；每個 M6 功能匯出的視圖與入口；`FEATURES`。
- 不可以做的事：不改 `engine/src/features`、`engine/src/core`（除了 testkit）；修 bug 不在這一張；共同的規定見 dev/work/M6-plan.md。

## 要做的

1. **具名的情境**（testkit；dev/test-harness.md 第 1 節補）：`mech_duel`（徒步四人對女武神＋戰姬機咲）、`mech_own`（主角與喬各一具、示意的骨架與武器）、`quest_demo`（0021 第十二節的示意線的引擎版：NPC、三個任務點、互斥、計數器、`feed`、`later`、任務點的 `dress`、結局的 `mech_grant`）、`dress_shift`（一份 `issue` 制服的打工）、`reef_wall`（有水道圖、沉溺 50 的一隊站在暗礁的入口）、`deep_two`（沉溺 55 的一隊在深海第一個海域、兩個群落）、`evergleam_door`（沉溺 65、在門町的園門前）。情境的內容是測試資料（`engine/src/testkit/` 的小目錄），不讀 `engine/data` 的內容類。
2. **冒煙主幹**（`engine/tests/smoke/m6-*.test.ts`，固定種子、AI 關閉）：
   - `m6-mech`：`mech_duel` 跑完（敵方照時機啟動、主砲充能、電磁與部位、開艙、時間到與歸零兩種下來）；`mech_own`：兩具同場、第三位灰掉、戰後寫回、週一付整備費、送修、大修。
   - `m6-quest`：`quest_demo` 從話題開頭走到結局；日誌、牆報、地圖標記的視圖每一步都對；隔幾小時貼文出現、隔天近況一則；穿著鎖住到任務點結束換回；讀檔、回退一步、再走一次結果一樣。
   - `m6-npc`：`relation_tag`、`npc_desc`、`lover`；NPC 日子的三個數字改了之後的擲；`body_step`。
   - `m6-dress`：`dress_shift` 上班換上、事件、下班換回；帶夥伴一起。
   - `m6-outside`：`reef_wall` 過三段 → 沉船帶 → 接縫過牆 → 深海兩個海域（一整趟不碰誘惑與快感的人沉溺不動）→ 去群落 → 回來 → 上浮。
   - `m6-evergleam`：`evergleam_door` 進園走完四層（或在出口鈴離開），沉溺的加總和 8.9「估一趟」對得上。
   - **拿掉一個功能照樣跑**：七個新功能各自拿掉一次，跑 M6 以前的冒煙全過。
   - **白名單**：每個新活動（`quest`、`deep`、`colony`、`reef`）進行中，`allowEverywhere` 放行的前綴照樣放行；不該做的被擋、原因句對。
3. **種子重播**：`mech_duel`、`quest_demo`、`deep_two` 各錄一份固定檔（`engine/tests/fixtures/`）。
4. **分層檢查**：新功能（mech、quest、later、wreck、deep、colony、evergleam）不 import 別的功能、不讀別的功能的 `state.ext`（`checkExtReads` 有例外要列清單）。
5. **不變式**：M6 每張工單加的不變式（814～1162）逐條確認指到一個存在、會過的測試；重編成連續（從 814 起），各工單、ADR 0021 的實作補記、test-harness 引用的號碼一起改；M6 修正批從重編後的下一號起。
6. 斷掉的地方：寫 dev/bugs/<日期>-<id>.md（照 dev/project.md 的格式，附重現的固定檔），冒煙裡標 `it.fails` 並指到 bug。

## 驗收條件

- 七個情境建得起來；六個冒煙檔全過（除了寫成 `it.fails` 而且有 bug 報告的）。
- 三份種子重播固定檔重播一致。
- 分層檢查全過。
- dev/invariants.md 的 M6 段連續、每一條的測試路徑存在。
- `npm run test:smoke` 跑得完；`npx tsc --noEmit` 0 錯。

## 依賴

M6 全部的引擎工單與 M6-data-rules。

## 完成時回報

改了哪些檔、測試結果、bug 報告清單、不變式重編的對照（舊號 → 新號）、test-harness 改了哪幾節。

## 總指揮補充（使用者 2026-12-03 的裁決：M6-sites）

- 情境多兩個：`site_floors`（一塊街區、一處三層的要地（兩個入口）、一個 `at: { where: 'site', floor: 2 }` 的任務點）、`chute`（垃圾滑道照引擎格式的三層、一件帶 `light` 標籤的物品、一張兩層的固定子網與通往它的群落）。
- 冒煙主幹多一檔 `m6-sites.test.ts`：進要地、換層、任務點在第 2 層成立、出來；進垃圾滑道、踩陷阱、翻藏貨、短休、出來再進去重擺；事件的 `move { site }` 與 `move { net }`；群落走路線到固定子網再回來（第三波有做才寫）；殘響接手一回合、臨檢扣押背著的機甲。
- 不變式第 5 項的確認範圍改成 814～1244（新的幾張：1180～1244）；重編之後收尾修正批從重編後的下一號起（原本寫的 1250 只是重編前的佔位）。
