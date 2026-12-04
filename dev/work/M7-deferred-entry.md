# M7-deferred-entry（推遲功能補接 第一張；cpp-ui；總指揮 2026-12-04；使用者 2026-12-04「先排推遲功能補接那五項」）

出處：dev/work/audit-deferred.md「最重要」第 1～3 項。三個功能的引擎都做好了，只缺遊戲入口與畫面。

1. **預備技能**（M2-abilities-m2；ABILITIES 的預備技能一節）：引擎 `engine/src/features/abilities/prep.ts` 的 `prep`、`prepBlock`（戰鬥開打時 `bringPrep`／`startPrep` 已經接）。介面：技能樹（SkillTreeDialog）或角色的技能頁上，預備技能有「準備」按鈕，`prepBlock` 不為 null 時灰掉並顯示原因；按下去走 `prep`（經 stores/engine.ts 一個新的 `abilities.prep` 呼叫，產生報告進 feed）；顯示目前準備好的、還剩多久（照引擎的 view；沒有 view 就回報要引擎補）。SkillTreeDialog.vue:11 的過時註解一起改。
2. **戰鬥外的姿態**（偽裝、入戲；M2）：`abilities/out.ts` 的 `stance`、`stanceBlock`（戰鬥開打時 `carryStance` 已接）。介面：同一處有「進入姿態」，顯示目前的姿態；灰掉照 `stanceBlock`。
3. **感官擂台**（M4-venues；LEWD_SYSTEM 第 6 節；EVENTS 4.7）：`engine/src/features/arena` 的 `arenaOptions`、`arenaBlock`、`enterBlock`、`enterProblems`、`enterQuote`、`enterDraft`、`arenaView`、`oddsOf`。介面：在設施種類 `arena` 的格子上（主畫面「這裡」或設施的對話框，照現有的設施入口慣例），打開擂台對話框：今天的對手與級別、賠率、押多少（上限照規則）、報名開打（走 `enterDraft`，launch 開戰後照現有的戰鬥畫面）、戰績（wins／losses）。成人內容：擂台屬於成人系統，內容篩選關掉時照引擎的回答不出現。
- 不改引擎規則；入口需要引擎補的（例如預備的 view、擂台的格子 use）回報，不自己改 engine/。
- `ui/src/stores/engine.ts` 只加 `abilities.prep`、`abilities.stance`、`arena` 三組轉呼叫。
- 驗收：自己寫 `ui/tests/deferred/M7-deferred-entry.test.ts`（真引擎）；`npx vitest run tests/deferred tests/editor tests/workshop`；`npx vue-tsc --noEmit`；`npm run build`。不跑全套。截圖（1440 寬，scratchpad）：預備、姿態、擂台對話框。

## 追加（總指揮 2026-12-04；M7-engine-followups 的介面那一半，同一張做完）
4. 編輯器的空白值改用引擎的 `blankField`（`ui/src/components/editor/blank.ts` 的 `blankFor` 換掉）。
5. `NpcLifeReach.vue` 改用 `lifeRowReach`（展開身分類包括誰、列出世界裡沒有的 id）。
6. `ui/src/lib/counterView.ts` 改讀 `UsageIndex.undeclaredCounters`，刪掉介面自己的差集。
7. 世界包的載入報告改用 `previewWorld`（不必建 Game）。
8. 開新局改呼叫 `newGame({ packs, setup })`（建角不過時進行中的局完全不動）；換 kernel 之後重新套用綁在 kernel 上的設定（例如 `setSceneMode`）。
9. `ui/src/lib/chainView.ts` 的 `CHAIN_NAMES` 改讀引擎（鏈的名字；引擎沒有就回報）。
