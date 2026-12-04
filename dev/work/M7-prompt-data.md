# M7-prompt-data（第 21 張；cpp-data；總指揮 2026-12-04）

- 格式與規則：`engine/data/prompts/README.md`（架構師寫的，照它做；這張只補範圍與驗收）。
- 規格：PROMPTS 第 1 節、2.5、2.6、2.9、3.1、第 4 節、第 5 節、6.1～6.8、第 7 節、第 8 節、9.6、13.4；文字規則 docs/plan/STYLE.md（標題可以隱喻、內文要露骨；成人區塊與 adult_sense 文風照這條寫）。
- 範圍：
  1. `version.json`、`shared/{hard,limits,blocks,vars,clean}.json`、每個任務一個 `tasks/<任務>.json`（含生圖的 image_prompt、storyboard）、`styles/` 六種（neon_noir、terminal_log、light_novel、dark_real、adult_sense、doll_house）、`index.ts`。
  2. 現在寫死在程式裡的退路文字（各任務檔的 `ruleSections({...})`）搬過來改寫；缺的照 PROMPTS 第 5 節先寫一版，回報裡標「暫定」。全部自己寫，不複製 ElondiaRPG 的原文。
  3. `shared/limits.json`：十二個 `CONTENT_TAGS` 各一句白話，描述「不寫什麼」，**不點題材的 id 或名字**（第 334 條；架構師回報第 1 點）。
  4. `engine/data/index.ts` 再匯出 `PROMPT_DEFAULTS`、`PROMPT_HISTORY`。
- 不碰：`engine/src/**`（要改程式就回報，不自己改）、`ui/`。
- 驗收：`engine/tests/pending/M7-prompt-data.test.ts` 全過後搬到 `engine/tests/data/`；`npx vitest run tests/data tests/shell` 全過；`npx tsc --noEmit` 乾淨。不跑全套。
