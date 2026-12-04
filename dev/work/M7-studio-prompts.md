# M7-studio-prompts（第 23 張；cpp-feature；總指揮 2026-12-04）

- 目標：給 AI 工坊（第 25 張）用的純函式層 `engine/src/studio/prompts/**`，畫面只做編排。
- 介面來源：`dev/work/M7-core-prompts.md`「第 23 張 M7-studio-prompts、第 24 張 M7-studio-trial」那一節（`game.prompts.preview/defaultsAt/defaults/vars/use`、`unknownVars`、`varsIn`、`sanitizePromptset`、`exportPromptset`、`effectiveStyles`、`effectiveRegex`）；`engine/data/prompts/README.md`；世界書的格式見 `engine/src/features/lore/README.md`。
- 規格：PROMPTS 2.3～2.10、3.1～3.4、9.3～9.6、13.2～13.4；ADR 0024 D4。
- 範圍：
  1. **預覽**：把 `game.prompts.preview` 的 `composed.blocks` 整理成畫面要的列（每一塊的位置、來源、字數、快取斷點、是不是成人區塊），加上世界書每一條的狀態與字數、各段的總字數與預算（9.6）。
  2. **三方比較**：舊預設（`basedOn`）、新預設、玩家的提示詞組，逐段（任務的段落、硬規則、文風、共用區塊、自訂條目、正則、清理）給出「沒改／玩家改了／預設改了／兩邊都改（衝突）」，並給「套用新預設、保留我的」的合併結果（純函式，不改原物件）。
  3. **變數字典**：`game.prompts.vars(task?)` 加上每個變數現在的值（預覽用），以及字典外的變數清單。
  4. **靜態檢查**（只提醒、不擋；不做詞表檢查）：字典外的變數、空段落、正則編不過或太慢的樣式（只看語法與長度，不跑）、自訂條目的目標任務不存在、文風 id 不存在、字數超過預算、`basedOn` 比現在的預設舊。每一條有位置（任務、段落 id）與一句白話。
  5. 從 `engine/src/studio/index.ts`（或現有的 studio 入口）匯出。
- 不做：試跑、用量、`connection_test`、`prompt_review`（第 24 張）；不碰 `engine/src/shell/**`、`core/**`（要改就回報）、`ui/`。
- 驗收：自己寫 `engine/tests/studio/M7-studio-prompts.test.ts`（用 `makeGame` 加 `PROMPT_DEFAULTS`）；`npx vitest run tests/studio tests/shell/M7-core-prompts.test.ts`；`npx tsc --noEmit`；分層檢查（studio 不能 import features 的內部）。不跑全套。不變式從 1459 起，最多 1463。
