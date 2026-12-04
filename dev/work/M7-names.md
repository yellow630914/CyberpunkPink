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
