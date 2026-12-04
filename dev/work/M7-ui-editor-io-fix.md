# M7-ui-editor-io-fix（開新局選包的兩個修正；寫的人總指揮，2026-12-04）

- 交給：**cpp-ui**（S）。
- 背景：M7-ui-editor-io 回報。
- 要做的：
  1. **不要動到進行中的局**：現在離開開新局的「世界」頁就會對目前這一局呼叫 `Game.setPacks`（換 kernel、不能回退）。改成只有按「開始」建新局時才套用選的包；離開世界頁只更新預覽（`previewPacks`）。如果目前有進行中的局，開新局的流程不碰它，直到真的開始新局。
  2. **編輯器和遊戲的內建世界一致**：編輯器用 `[RULES_PACK, BASE_PACK]`，遊戲用 `CORE_PACK`＋介面示意包（`demo_world`）。在 `ui/src/stores/editor.ts` 的 `WorldContext.builtin` 加上遊戲實際疊的示意包（用 `ui/src/data/demo` 的同一份），讓編輯器看到的世界、檢查與「用在哪」和遊戲一致；清單上示意包的筆標成內建（不能存成玩家包的新增，只能覆寫）。UI 15.3 的「內建世界」畫成一列，報告照引擎給的列。
  3. `demo_world` 也算保留的 id（ui 已經做了存檔時換 id，保留；匯入撞到也換 id）。
- 可以改的路徑：`ui/src/stores/editor.ts`、`ui/src/stores/engine.ts`、`ui/src/screens/NewGameScreen.vue` 與開新局的元件、`ui/src/components/editor/**`、`ui/tests/**`、`ui/README.md`。
- 不可以做的事：不改 `engine/**`、`docs/`；不 commit、不 git stash。
- 驗收：測試涵蓋「有進行中的局時進出世界頁，那一局的 kernel 不變」「編輯器清單看得到示意包的街區、標成內建」；`npx vue-tsc --noEmit` 0 錯；相關測試綠；`npm run build` 成功。
