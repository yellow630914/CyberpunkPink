# M7-arena-foes

- 交給：cpp-data
- 目標：寫感官擂台的常客（內容種類 `arena_foe`）的正式資料，讓擂台每天有自己的對手名單（`arenaToday`）。
- 規格出處：LEWD_SYSTEM 第 6 節（感官擂台：兩個人接上同一條線，比誰先過載；可以下注）；格式 `engine/data/schemas/arena_foe.json` 與 `engine/src/features/arena/model.ts` 的 `ArenaFoeEntry`、`foeProblems`、`arenaToday`（M7-engine-followups-2 第 2 項）。
- 相依：無。
- 可以改的路徑：
  - `engine/data/world/arena_foes.json`（新檔）
  - `engine/data/index.ts`（import 新檔、在 CORE_PACK 的內容加 `arena_foe`、`SOURCES` 加出處一句）
  - 驗收測試：`engine/tests/pending/M7-arena-foes.test.ts` 做完搬到 `engine/tests/data/M7-arena-foes.test.ts`（import 的相對路徑不變）。
- 可以用的介面：`arenaToday(k, state)`、`arenaView(k, state, { stake })`（`engine/src/features/arena`）；敵人 `engine/data/world/enemies.json`；擂台的設施種類 `engine/data/rules/facility_types.json` 的 `arena`（`grades: [1, 2, 3]`）。
- 不可以做的事：不改 `engine/src/**`、`engine/tests/**`（搬測試檔除外）、`ui/**`；不改敵人與設施種類的資料；**不寫 `tags`**（擂台與常客要不要掛題材標籤等使用者裁決，見 M7-engine-followups-2 的回報）。

## 要做的

1. 八到十二筆 `arena_foe`：
   - `id` 前綴 `af_`；`foe` 是 `enemies.json` 裡的敵人 id（擂台比感載：挑開打時有感載的，驗收測試會用敵人的來源實際組一次單位查 `load`）。
   - `grades`：選填；寫的話要和擂台的 `[1, 2, 3]` 有交集，而且至少一級落在那個敵人的 `grades` 範圍裡。擂台的每一級至少有兩個能打的常客。
   - `name`、`text`：選填。`name` 是場上叫他的名字（擂台的藝名），`text` 一句介紹（列在名字下面）。照 docs/plan/STYLE.md 的文字規則；人物一律成年人。
   - `weight`：選填，大於 0（預設 1）；招牌人物可以寫小一點（不常出現）。
   - `venues`：先不寫（現在只有一種擂台）。
2. `engine/data/index.ts`：`import arenaFoes from './world/arena_foes.json'`，CORE_PACK 的內容加 `arena_foe: arenaFoes`；`SOURCES.arena_foe` 寫出處（LEWD_SYSTEM 第 6 節；M7-engine-followups-2 第 2 項；名單是暫定）。
3. 參考：介面的示意包現在用的五個（`ui/src/data/demo/arena.ts`：`en_rouge_thug`、`en_hz_hk_maid`、`en_sb_mustang`、`en_kl_senior`、`en_honey_head`）都有感載，可以沿用再加幾個。

## 驗收

`engine/tests/pending/M7-arena-foes.test.ts` 全過（現在 2 條紅）；`engine/tests/data/schemas.test.ts`（欄位表的 (f)：資料要過欄位表）照樣過；`npx tsc --noEmit` 過。

## 完成時回報

改了哪些檔、測試結果；挑了哪幾個敵人與理由（一行一個）。
