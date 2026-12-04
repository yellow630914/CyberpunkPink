# M7-lore（第 22 張；cpp-feature；總指揮 2026-12-04）

- 掛點與組裝由 M7-core-prompts 定：`dev/work/M7-core-prompts.md`「給第 22 張」、`core/state/hooks.ts` 的 `ai.lore`（`LoreQuery`、`LoreHit`、`LORE_STATUSES`）。組裝那一側（常駐進 system、觸發進 `<worldbook>`）是核心的事，不改。
- 規格：PROMPTS 9.1～9.6、13.1；DATA 第 15 節（世界包帶 `lore_entry`）。
- 範圍：
  1. 新功能 `engine/src/features/lore/`，匯出 `loreFeature`，加進 `features/index.ts` 的 `FEATURES`。
  2. 登記內容種類 `lore_entry`（13.1 的格式加字串 id，`name` 照 M7-names 可選）；validate 照 13.1。
  3. 回答 `ai.lore`：八種狀態、比對文字（9.4）、變體（9.5）、預算（9.6）、篩選題材與 gate、只給指定任務、成人條目只在成人路由。
  4. `engine/data/schemas/lore_entry.json` 欄位表（name 寫 editorRequired，照 M7-names）；規則包或基本世界的示範條目留給第 30 張，這張不寫資料。
- 不碰：`engine/src/shell/**`、`core/**`（要改就回報）、`engine/data/prompts/**`（第 21 張在寫）。
- 驗收：`engine/tests/pending/M7-lore.test.ts` 全過後搬到 `engine/tests/features/`；`tests/data/schemas.test.ts` 全過；`npx tsc --noEmit` 乾淨。不跑全套。不變式從 1454 起，最多 1458。
