# M7-names（每一種內容都有 id 與名稱；寫的人總指揮，2026-12-04）

- 使用者要求（2026-12-04）：「所有編輯器物件請確保都有 id 與名稱」。
- 盤點（總指揮，151 張欄位表、規則包＋基本世界的資料）：
  - **id**：151 種全部有，資料每一筆都有。
  - **名稱**：68 種的欄位表沒有名稱欄位（`name` 或 `x-cpp.title`）。資料裡缺名稱的：規則表 58 種各 1 筆（id 都是 `default`）、`effect_cap`、`event`（10 筆）、`event_scope`（13）、`maze_table`（2）、`npc_life`（2）、`special_map`（4）；另外 `affinity_template`、`curtain_table`、`npc_gen`、`vehicle_shop`、`transit_rule` 等欄位表沒有名稱欄位。名稱選填的 9 種：auction_lot、commission、counter、enemy、evergleam_zone、fixer、pr_action、quest（title）、topic_kind。
- 做法（兩段）：
  - **A. 架構師（核心）**：每一種內容都可以寫 `name`（非空字串）：核心的內容載入統一接受 `name`，不讓功能的 validate 因為多一個 `name` 鍵而報錯或警告（npc_life、rogue_ai 這類最外層不收多鍵的也一樣）；`studio/world` 的檢查對「沒有名稱」的筆報一條警告（不是錯，不擋存）；`titleOf` 沒有 name 時照舊退回 id。不改舊測試的資料（名稱在 validate 層仍是選填，避免數千條測試的假資料要補）。
  - **B. cpp-data（資料與欄位表）**：
    - 151 張欄位表都有名稱欄位：沒有的加 `name`（`x-cpp.label: 名稱`，order 放在 id 後面），`quest` 用既有的 `title`；欄位表裡 `name` 一律列在 `required`。一致性步驟 (d) 會因為 validate 不擋而紅：在 meta-schema 的規則上，`name` 這一格用新的 `x-cpp.editorRequired`（只在編輯器要求、不和 validate 比），由架構師在 A 段加上。
    - 規則包與基本世界的每一筆都補中文名稱：規則表寫成「<功能>的規則」（例：transit_rule「交通規則」）、event 照 DATA 的事件名、event_scope 照範圍的意思……照設計書，沒有現成名字的寫一個看得懂的中文名，回報列出。
    - 新增資料測試：規則包與基本世界的每一筆都有 id 與非空的 name（quest 是 title）。
- 不變式：A 段 1451～1453（core-prompts 用到 1450）。

## A 段做完了：給 B 段（cpp-architect，2026-12-04）

- 交給：cpp-data
- 規格出處：本工單「B. cpp-data」；DATA 第 1 節「`name`（名稱）」、1.3 節 `editorRequired`；engine/schemas/README.md「名稱（M7-names）」；dev/adr/0024「實作補記：M7-names」。
- 可以改的路徑：`engine/data/schemas/*.json`、`engine/data/rules/*.json`、`engine/data/world/**`（規則包與基本世界的資料）、`engine/tests/pending/M7-names-data.test.ts`（做完搬到 `engine/tests/data/`）、`engine/tests/data/schemas.test.ts`（只有在需要時改說明）。
- 不可以做的事：不改 `engine/src/**`（核心、功能、studio 都不用改）；不改功能的 `validate`；不改舊測試的假資料；不在 quest 加 `name`（quest 的名稱是 `title`）。

**核心已經收 `name`**：每一種內容的每一筆都可以直接加 `"name": "…"`（不空的文字），包括最外層不收多鍵的 14 種（`sync_rule`、`net_enemy_rule`、`mech_rule`、`netcombat_rule`、`mark_rule`、`npc_interact_rule`、`npc_life_rule`、`scene_rule`、`night_rule`、`malware_rule`、`contract_rule`、`lure_rule`、`npc_life`、`quest`）。規則表照原本的欄位寫，`name` 放在 `id` 後面，例：`{ "id": "default", "name": "交通規則", "taxi_base": 25, … }`。不用、也不要去改那些功能的允許欄位清單。

**每一張欄位表的名稱欄位**（`quest` 用既有的 `title`，其餘是 `name`）：
1. 沒有 `name` 欄位的（2026-12-04 數是 71 張，`quest` 不算；含 `lifepath_entry`、`stream_goal`、`name_pool`）在 `properties` 裡 `id` 的下一個加：
   `"name": { "$ref": "cpp:text", "x-cpp": { "label": "名稱", "widget": "text", "order": <id 的 order 加 0.5>, "editorRequired": true } }`
   `id` 沒寫 `order` 的，`name` 也不寫 `order`（照宣告的順序排在 `id` 後面）。`required` 在 `"id"` 後面加 `"name"`。
2. 已經有 `name`、但不在 `required` 的（`auction_lot`、`commission`、`counter`、`enemy`、`evergleam_zone`、`fixer`、`pr_action`、`topic_kind`）：把 `name` 加進 `required`，那一格的 `x-cpp` 加 `"editorRequired": true`。`quest` 的 `title` 同樣加進 `required` 並寫 `editorRequired: true`。已經在 `required` 的不動（validate 本來就擋）。
3. `editorRequired` 的意思：只在編輯器要求必填，validate 不擋沒寫的；一致性測試的 (d) 不拿它和 validate 比。判斷要不要寫：加進 `required` 之後跑 `npx vitest run tests/data/schemas.test.ts`，(d) 對 `examples[i].name`（quest 是 `title`）紅的就要寫；照上面 1、2 寫就不會紅。
4. 每一筆例子（**含 `examples[0]` 最小的那一筆**）都寫名稱。
5. `x-cpp.title` 指 `text` 或 `id` 的三張（`lifepath_entry`、`stream_goal`、`name_pool`）加了 `name` 之後拿掉 `x-cpp.title`（清單顯示名稱）；`counter` 的 `title: "name"` 可以留著。

**資料**：規則包與基本世界的每一筆補中文名稱（`quest` 補 `title`）。規則表寫「<功能>的規則」這類（例 `transit_rule`「交通規則」）；`event` 照 DATA 的事件名；`event_scope` 照範圍的意思；沒有現成名字的寫一個看得懂的中文名，回報列出。

**驗收測試**（已經寫好、目前會失敗）：`engine/tests/pending/M7-names-data.test.ts`，跑法 `cd engine && npx vitest run --config vitest.pending.config.ts M7-names`。五條：每一張欄位表的名稱欄位（列在 `required`、有 `label`、是文字、世界編輯器認得）；`x-cpp.title` 只能不寫、`name`，或 quest 的 `title`；每一筆例子都寫了名稱；規則包與基本世界每一筆都有 id 與名稱；世界編輯器整包檢查（只看欄位表與年齡）沒有任何錯誤或提醒。另外 `npx vitest run tests/data/schemas.test.ts` 要全過、`npx tsc --noEmit` 沒有錯。做完把測試檔搬到 `engine/tests/data/`。

- 完成時回報：改了哪些檔、測試結果、每一個自己取的中文名稱（沒有現成名字的）、遇到的規格問題。
