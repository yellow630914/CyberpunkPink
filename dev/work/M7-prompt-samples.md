# M7-prompt-samples

- 交給：cpp-data
- 目標：每個 AI 任務寫兩到三個樣本情境（`engine/data/prompts/samples/<任務>.json`），組成 `PROMPT_SAMPLES`；AI 工坊在沒有最近紀錄時用它預覽與試跑。
- 規格出處：PROMPTS 2.8 節（試跑的輸入：內建的樣本情境，每個任務兩到三個；成人的任務有成人的樣本）、13.4 節（`samples/<任務>.json` 那一列）；格式由 M7-engine-followups-2 第 8 項定（`engine/src/studio/prompts/samples.ts` 檔頭）。
- 相依：無（引擎的格式與檢查已經在 `engine/src/studio/prompts/samples.ts`）。
- 可以改的路徑：
  - `engine/data/prompts/samples/*.json`（新的資料夾，一個任務一個檔）
  - `engine/data/prompts/index.ts`（加 `PROMPT_SAMPLES`、`PROMPT_SOURCES.samples`）
  - `engine/data/index.ts`（只改匯出那一行：`export { PROMPT_DEFAULTS, PROMPT_HISTORY, PROMPT_SAMPLES } from './prompts'`）
  - `engine/data/prompts/README.md`（加一節「樣本情境」，照下面的格式寫）
  - 驗收測試：`engine/tests/pending/M7-prompt-samples.test.ts` 做完搬到 `engine/tests/data/M7-prompt-samples.test.ts`（import 的相對路徑不變）。
- 可以用的介面：
  - 格式與檢查：`samplesFor(samples, task)`、`promptSampleProblems(game, samples, { tasks? })`、`SAMPLES_PER_TASK`、`SAMPLE_ID`、`SAMPLE_NAME_MAX`（`engine/src/studio/prompts/samples.ts`，從 `engine/src` 匯出）。
  - 每個任務的輸入長什麼樣：看那個任務的 `build` 收的型別。`judge`、`reward`、`narrate`、`polish`、`relate`：`engine/src/shell/ai/freeAction.ts` 的 `JudgeInput`、`RewardInput`、`NarrateInput`（`polish` 收 `NarrateInput` 加 `text`）、`RelateInput`；`scene_gate`、`scene_turn`、`scene_talk`、`sex_record`、`sink`、`tendency`：`engine/src/shell/ai/sceneTasks.ts` 的 `GateInput`、`TurnInput`、`TalkInput`、`SexRecordInput`、`SinkInput`、`TendencyInput`；`design_part`：`engine/src/shell/ai/partTask.ts` 的 `PartInput`；`intent`：`engine/src/shell/ai/intentTask.ts` 的 `IntentInput`；`text`：`engine/src/shell/ai/textTask.ts` 的 `TextInput`；`image_prompt`、`storyboard`：`engine/src/shell/image/tasks.ts` 的 `ImagePromptInput`、`StoryboardInput`。
  - 最省事的取法：跑一趟冒煙（AI 關著也會組輸入），讀 `game.prompts.recent(<任務>)` 的 `input`，挑兩三個改寫成樣本（名字、地點、人名換成示意的）。
- 不可以做的事：
  - 不改 `engine/src/**`、`engine/tests/**`（搬測試檔除外）、`ui/**`。
  - 不寫 `prompt_review` 的樣本（它的輸入是玩家的提示詞組本身）。
  - 不寫年齡類的詞；人物一律成年人（`engine/data/prompts/README.md` 寫資料的規則第 3 條照用）。

## 格式

```json
{
  "task": "narrate",
  "samples": [
    {
      "id": "neon_sign",
      "name": "抬頭看霓虹招牌（成功）",
      "input": { "mode": "new", "report": { "action": "抬頭看霓虹招牌", "where": "四十二番街・中城段", "time": "深夜" }, "results": ["你抬頭看那塊閃爍的招牌，認出了角落裡被人塗掉的店名。"] }
    },
    { "id": "bar_talk", "name": "在酒吧後場問價（失敗）", "adult": false, "input": { "...": "..." } }
  ]
}
```

- 檔名就是任務 id（`samples/narrate.json`），`task` 和檔名一樣；只有 `task`、`samples` 兩個鍵。
- `id`：小寫英文、數字、底線，1～64 字，同一個任務裡不重複（試跑的鍵是 `sample:<id>`）。`name`：40 字以內，一句話說這是什麼情境與結果（列在試跑的下拉選單）。
- `adult`：選填。成人的任務（`scene_gate`、`scene_turn`、`scene_talk`、`sex_record`、`sink`、`tendency`）的每一個樣本都寫 `true`（只在成人路由跑）；其他任務照情境寫。
- `input`：那個任務的 `build` 收的那一份輸入（組裝提示詞用的資料，不是組好的文字）。缺欄位或型別錯時，組好的 user 那一則會出現 `undefined`、`[object Object]`、`NaN`，檢查會抓。
- 同一個任務的幾個樣本要是不同的情境（`input` 不能一樣）；`text` 至少用兩個不同的槽（`input.slot`），`intent` 至少用兩個不同的判讀（`input.id`）。
- 每個任務 2～3 個（`SAMPLES_PER_TASK`）。要寫的任務：`design_part`、`image_prompt`、`intent`、`judge`、`narrate`、`polish`、`relate`、`reward`、`scene_gate`、`scene_talk`、`scene_turn`、`sex_record`、`sink`、`storyboard`、`tendency`、`text`（16 個）。

`engine/data/prompts/index.ts`：

```ts
import narrateSamples from './samples/narrate.json'
// ……每個任務一行
const SAMPLE_FILES = [narrateSamples, /* … */]
/** 任務的樣本情境（PROMPTS 2.8）：任務 id → 樣本。介面把它交給 studio 的 samplesFor／trialSources。 */
export const PROMPT_SAMPLES: Record<string, unknown[]> = Object.fromEntries(SAMPLE_FILES.map((f) => [f.task, f.samples]))
```

`PROMPT_SOURCES` 加 `samples: 'PROMPTS 2.8 節；輸入照各任務的 build 收的型別（暫定的情境）'` 這類一句。

## 驗收

`engine/tests/pending/M7-prompt-samples.test.ts` 全過（現在 5 條紅：沒有 `PROMPT_SAMPLES`、沒有檔）。`npx tsc --noEmit` 過。

## 完成時回報

改了哪些檔、測試結果；哪些任務的輸入型別看不懂或組出來的提示詞怪（列任務與欄位，給 cpp-architect）；介面那一半在 dev/work/M7-engine-followups-2-ui.md 第 6 項（把 `ui/src/data/prompts/samples.ts` 換成讀 `PROMPT_SAMPLES`），不用做。
