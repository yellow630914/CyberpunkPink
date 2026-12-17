# QD-4：任務設計師的預設提示詞與樣本

> 狀態：待做。設計定稿是 dev/adr/0125（以下簡稱 ADR）。

- 交給：cpp-data
- 目標：把 `quest_designer` 的規則段落放進預設的提示詞資料（玩家按「恢復預設」看到的那一份），加三個階段各一個樣本，升預設的版本號。
- 規格出處：ADR 決定第 1、2 節；`engine/data/prompts/README.md`（**全部照它的規則**）；PROMPTS 5.11（`quest_designer` 那一列）、2.8 與 13.4（樣本）。
- 依賴：QD-1（段落的文字以 QD-1 寫在 `engine/src/shell/ai/questDesigner.ts` 的 `QUEST_DESIGNER_RULES` 為準，這裡原樣搬；測試比對兩邊一致）。可以和 QD-2、QD-5 同時做。
- 可以改的路徑：
  - `engine/data/prompts/tasks/quest_designer.json`（新）
  - `engine/data/prompts/samples/quest_designer.json`（新）
  - `engine/data/prompts/index.ts`（import 兩個檔；`PROMPT_DEFAULTS.tasks` 接在 `promptReview` 後面；`SAMPLE_FILES` 加樣本；`PROMPT_SOURCES` 的 `version` 加 0.3.27 那一句、`samples` 那一句把「prompt_review 沒有樣本」後面補「quest_designer 三個階段各一個」）
  - `engine/data/prompts/version.json`（0.3.26 → 0.3.27）
  - 測試搬家：`engine/tests/pending/QD-4-data.test.ts` → `engine/tests/data/QD-4-quest-designer-data.test.ts`
- 可以用的介面：`QUEST_DESIGNER_TASK`、`QUEST_DESIGNER_RULES`、`QuestDesignerInput` 與目錄的型別（`engine/src/shell/ai/questDesigner.ts`）；前例 `engine/data/prompts/tasks/prompt_review.json`（格式：`task`、`source`、`sections`、`hard`、`pre`、`post`）、`samples/design_part.json`（格式：`task`、`samples[{ id, name, input }]`）。
- 不可以做的事：
  - 不改程式（`engine/src/`）；要改文字先請 cpp-architect 改 `QUEST_DESIGNER_RULES`，再搬。
  - 不寫輸出格式那一句、`<previous_error>`、H5（README 第 2、4 條）；`hard` 寫 `{}`。
  - 樣本的需求只寫示意（一兩句、暫定的情境），不寫年齡類的詞；人物都是成年人。成人的樣本不寫（成人路由的樣本等真 AI 驗過再說）。
- 驗收測試：`engine/tests/pending/QD-4-data.test.ts` 全過（`cd engine && npx vitest run -c vitest.pending.config.ts tests/pending/QD-4-data.test.ts`）；另跑提示詞資料既有的測試：`engine/tests/data/M7-prompt-data.test.ts`、`M7-prompt-samples.test.ts`（預設資料有規則檔的任務都要有樣本）、`M7-post-prompts.test.ts`、`engine/tests/shell/0bq-prose-language.test.ts`、`0s-f1-schema.test.ts`（照樣本算的 schema 合規定）。不跑整套。
- 完成時回報：改了哪些檔、測試結果；不變式寫「（待編號）」，列在回報裡。

## 1. `tasks/quest_designer.json`

```json
{
  "task": "quest_designer",
  "source": "暫定（QD-4）：規格見 dev/adr/0125 與 PROMPTS 5.11；role、framework、outline、nodes、rewards、adult、execution、negative 搬自 engine/src/shell/ai/questDesigner.ts 的退路文字",
  "sections": { "role": "…", "framework": ["…"], "outline": ["…"], "nodes": ["…"], "rewards": ["…"], "adult": ["…"], "execution": ["…"], "negative": ["…"] },
  "hard": {},
  "pre": "",
  "post": ""
}
```

`sections` 和 `QUEST_DESIGNER_RULES` 逐字一樣（鍵也一樣）。

## 2. `samples/quest_designer.json`

三個樣本，`input` 是 `QuestDesignerInput`，`settings.tags` 都是空陣列：

| id | name | input.stage |
|---|---|---|
| `outline_hive` | 蜂巢的一件小事：大綱 | `outline` |
| `nodes_hive` | 同一條：任務點 | `nodes`（`outline` 是一份合格的 2～3 點大綱，`keys` 是全部） |
| `rewards_hive` | 同一條：報酬 | `rewards`（`slots` 照那份大綱與任務點列） |

`catalog` 用正式世界（`engine/packs/base/pack.json`）蜂巢（`hive`）的真實 id，各組放幾筆就好（街區 2 個、人 3 位、敵人 2 種、物品 3 樣……），`boardTextMax: 40`。樣本裡用到的 id 都要在同一個樣本的 `catalog` 裡（測試會對）。

## 3. 不變式（待編號）

見 `engine/tests/pending/QD-4-data.test.ts` 的 describe 標題。
