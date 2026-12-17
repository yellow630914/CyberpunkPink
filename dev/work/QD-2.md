# QD-2：任務設計師的 studio 那一半（切目錄、組任務線、整條檢查與回送、三個階段的編排）

> 狀態：待做。設計定稿是 dev/adr/0125（以下簡稱 ADR）。型別 QD-0 已經放在 `engine/src/studio/designer/types.ts` 與 `engine/src/shell/ai/questDesigner.ts`，**不改型別的名字與欄位**（QD-5 照它寫）；要改先找 cpp-architect。

- 交給：cpp-feature
- 目標：在 `engine/src/studio/designer/` 寫純函式：照玩家選的區切目錄、把三個階段的稿組成一筆任務線、整條檢查並把錯誤歸回階段寫成白話、用 `Game.prompts.run` 編排三個階段與回送。
- 規格出處：ADR 決定第 2（結果格、分批）、3（程式做的事，**逐條照做**）、4（目錄）、5（驗證與回送）、6（成人）、8 節；DATA 14.2～14.4、14.12（任務線的格式與檢查）。
- 依賴：
  - 第 1～3 節（目錄、組合、錯誤字）只用型別，**現在就可以做**，和 QD-1 同時。
  - 第 4 節（編排）要 QD-1 做完（任務登記、`previousError` 那一行、`nearestIds`、`isAdultDesign`）。QD-1 沒做完前，第 4 節的測試會失敗，是正常的。
- 可以改的路徑：
  - `engine/src/studio/designer/`（新增檔案：建議 `catalog.ts`、`assemble.ts`、`problems.ts`、`run.ts`；`types.ts` 只能加、不能改既有的）、`engine/src/studio/designer/index.ts`（匯出）
  - 測試搬家：`engine/tests/studio/QD-2-designer.test.ts、tests/studio/QD-2-run.test.ts` → `engine/tests/studio/QD-2-designer.test.ts`
- 可以用的介面：
  - 型別與常數：`shell/ai/questDesigner.ts`（`DesignerSettings`、`DesignerCatalog`、`DesignerOutline`、`DesignerNode`、`DesignerSlot`、`DesignerSlotReward`、`QuestDesignerInput`、`DESIGNER_*`、`QUEST_DESIGNER_TASK`、`QUEST_DESIGNER_CHAIN`）；QD-1 做完後的 `nearestIds`、`isAdultDesign`。
  - 世界編輯器：`WorldView`、`WorldContext`、`WorldProblem`（`studio/world/types.ts`）；`buildView`、`uniqueId`、`takenIds`（`studio/world/view.ts`）；`checkEntryInPack(ctx, packId, 'quest', entry)`（`studio/world/check.ts`，回 `{ self, elsewhere, hasErrors }`）。
  - 跑 AI：`game.prompts.run(QUEST_DESIGNER_TASK, input, { chain: QUEST_DESIGNER_CHAIN, adult, previousError, signal })`（`shell/ai/promptRuntime.ts`）；`usageRecordsOf(task, outcome, { trial: false, save })`（`studio/prompts/usage.ts`）。前例：`studio/prompts/review.ts` 的 `runPromptReview`（**但不要傳 `promptset: null`**：設計師用玩家目前的提示詞組，玩家可以在 AI 工坊調它）。
- 不可以做的事：
  - 不 import features（studio 只 import core 與 shell；`testkit/layers.ts` 的規則 studio）。故事規則讀 `view.kinds.story_rule` 的 `default`。
  - 不夾值、不掃字（最高準則）：AI 交的數字與字原樣組進任務線。
  - 不寫旗標以外的條件；不新增前綴；不改 `checkEntryInPack` 與世界編輯器既有的函式。
  - 不改 `ui/`、外殼（`shell/`，那是 cpp-architect）。
- 驗收測試：`engine/tests/studio/QD-2-designer.test.ts、tests/studio/QD-2-run.test.ts` 全過（`cd engine && npx vitest run -c vitest.pending.config.ts tests/studio/QD-2-designer.test.ts、tests/studio/QD-2-run.test.ts`）；另跑 `engine/tests/studio/M7-studio-world.test.ts` 與 `npx tsc --noEmit -p .`。不跑整套。
- 完成時回報：改了哪些檔、測試結果、遇到的規格問題；不變式寫「（待編號）」，列在回報裡。

## 1. 目錄（`catalog.ts`）

```ts
export function designerCatalog(view: WorldView, settings: DesignerSettings): DesignerCatalog
export function designerSettingsProblems(view: WorldView, settings: DesignerSettings): string[]
```

- `designerCatalog` 照 ADR 決定第 4 節的表。每一筆取生效的那一層（`WorldEntry.layers` 的最後一個的 `entry`）；`view.removed` 裡的不算。各組照 id 排序。
  - `npcs` 的 note 是 `occupation`（沒有就 `note`，再沒有就空字串）。「在選的區裡」：`home.district` 或任何一筆 `haunts[].district` 是選的區。點名的人一定在 `npcs` 裡（不論住哪）。
  - `people`：點名的人照 `settings.people` 的順序；`text` 一行一項「性格：…」「想要：…」「怕：…」「本業：…」，欄位是 npc 的 `personality`、`wants`、`fears`、`work`（DATA 1.4 的描述欄位，有才寫）；四個都沒有時寫「說明：<note>」。
  - `enemies`：沒有 `npc` 欄；`grades` 和選的區的 `grade` 有交集；`faction` 沒寫或在選的區的 `factions` 裡；最多 `DESIGNER_ENEMIES_MAX` 筆。
  - `defeats`：`isAdultDesign(settings)` 才給（全部的 `defeat_event`），否則空陣列。
  - `items`：`category` 在 `DESIGNER_ITEM_CATEGORIES`、`grade` 不超過選的區最高的 `grade`（沒寫等級的算 1）；最多 `DESIGNER_ITEMS_MAX` 筆。
  - `boardTextMax`：`story_rule` 的 `default` 的 `board_text_max`，沒有用 40。
- `designerSettingsProblems`：一條一句。需求是空白的；區是 0 個或超過 `DESIGNER_DISTRICTS_MAX`、查不到；點名的人超過 `DESIGNER_PEOPLE_MAX`、查不到；前綴不在 `DESIGNER_PREFIXES`。**不看需求寫了什麼**。

## 2. 組合（`assemble.ts`）

```ts
export function rewardSlots(outline: DesignerOutline, nodes: readonly DesignerNode[]): DesignerSlot[]
export function assembleQuest(parts: { settings: DesignerSettings; outline: DesignerOutline; nodes: readonly DesignerNode[]; rewards: readonly DesignerSlotReward[] }, taken: ReadonlySet<string>): ContentEntry
```

- `rewardSlots`：照 ADR 決定第 2 節（結局 `end:<key>` 在前，照結局的順序；再來照大綱的順序：不是 `choice` 的點 `beat:<key>`，`choice` 的每個選項 `beat:<key>:<n>`）。`label` 一句（例：「結局「done」（完成）」「任務點「deal」（談條件）成功」「任務點「deal」第 2 個選項「付錢了事」」）。
- `assembleQuest`：照 ADR 決定第 3 節**逐條**做（id、line、tags、任務點 id、旗標、結局與葉子、開頭、檢定與戰鬥與選項、效果、成人場景）。`taken` 是 `takenIds(view, 'quest')`。輸出欄位的順序照 DATA 14.2（`id`、`title`、`summary`、`line`、`tags`、`start`、`nodes`、`endings`），空的欄位不寫。同一份輸入組出來的一定一樣。

## 3. 整條檢查與錯誤字（`problems.ts`）

```ts
export function stageOfPath(path: string): DesignerStage | null
export function designerProblems(ctx: WorldContext, packId: string, quest: ContentEntry, design: Pick<QuestDesign, 'outline' | 'catalog'>): DesignerProblem[]
export function designerErrorLines(problems: readonly WorldProblem[], design: Pick<QuestDesign, 'outline' | 'catalog'>, questId: string): DesignerProblem[]
```

- `stageOfPath`：ADR 決定第 5 節第 2 點的規則，照①～⑥的順序看（先看程式寫的 `requires`／`set_flags`／`complete`／`tags`／`line`，再看 `effects`／`xp`／`reward`，再看 `nodes[i].at`，再看 `nodes[i]` 底下的其他欄位，再看頂層）。
- `designerProblems`：`checkEntryInPack(ctx, packId, 'quest', quest).self` 交給 `designerErrorLines`。
- `designerErrorLines`：每一條 `WorldProblem` 變成 `{ problem, stage, line }`。路徑：`problem.path` 不空就用它；空的從 `msg` 的字頭「quest/<questId>：<路徑>：」取。`line` 的寫法照 ADR 決定第 5 節第 5 點：拿掉字頭；`nodes[i]` 換成「任務點「<大綱第 i 個 beat 的 key>」」；`options[j]` 換成「第 j+1 個選項」；「查不到<名詞> <id>」後面接「；可以用：」與 `nearestIds` 的 3 個（「id（名字）」用「、」接）。名詞對目錄的組：人→`npcs`、街區→`blocks`、區→`districts`、要地→`sites`、敵人→`enemies`、戰敗事件→`defeats`、基本功→`skills`、物品→`items`、勢力→`factions`；對不到的不附。一條一句、不換行。

## 4. 三個階段的編排（`run.ts`）

```ts
export function startDesign(view: WorldView, settings: DesignerSettings): QuestDesign
export async function runOutline(game: Game, design: QuestDesign, o?: DesignerRunOpts): Promise<QuestDesign>
export function editOutline(design: QuestDesign, outline: DesignerOutline): QuestDesign
export async function runRest(game: Game, ctx: WorldContext, packId: string, design: QuestDesign, o?: DesignerRunOpts): Promise<QuestDesign>
export async function runFix(game: Game, ctx: WorldContext, packId: string, design: QuestDesign, o?: DesignerRunOpts): Promise<QuestDesign>
```

共通：**都回新的一份，不改傳進來的**（測試會 deep freeze）；永遠不丟錯。每一次 `run` 的紀錄用 `usageRecordsOf(QUEST_DESIGNER_TASK, outcome, { trial: false, save })` 接在 `records` 後面。成人路由是 `isAdultDesign(settings)`，三個階段都傳 `adult`。每一次送出前叫 `o.onProgress`。

- 一次 `run` 的結果：`done` → 存稿、這一階段 `done`、`errors` 清空；`fallback` → `outcome: 'unavailable'`、這一階段不變；`failed` → 這一階段 `failed`、`errors[stage]` 是 `error.details`（驗證錯誤；沒有就 `[error.message]`），`error` 記下來，`outcome: 'failed'`；`error.kind` 是 `cancel` 時 `outcome: 'cancelled'`、**之前的稿都留著**、這一階段不變。
- `startDesign`：`designerCatalog` 切目錄；三階段 `todo`；其他空的；`outcome: 'none'`。
- `runOutline`：跑大綱。成功時任務點與報酬如果已經有稿就標 `stale`，`quest` 清成 `null`。
- `editOutline`：換成玩家改過的大綱（不驗、不跑 AI），`status.outline` 設成 `done`；任務點與報酬有稿的標 `stale`；`quest` 清成 `null`。
- `runRest`（大綱要是 `done`，否則原樣回）：
  1. 任務點：大綱的 beats 超過 `DESIGNER_BATCH_OVER` 時分批（每批 `DESIGNER_BATCH_SIZE`，照順序），每批一次 `run`，輸入的 `keys` 是這一批；全部成功才合成 `nodes`（照大綱的順序）。任何一批失敗或取消就停，`nodes` 保持原來的。
  2. 報酬：`slots = rewardSlots(...)`，跑一次。
  3. 組合：`assembleQuest(..., takenIds(buildView(ctx), 'quest'))`；`problems = designerProblems(...)`。
  4. 自動回送（ADR 決定第 5 節第 3 點）：`problems` 裡有 `level: 'error'` 而且 `stage` 是 `nodes` 或 `rewards`，`feedback < DESIGNER_FEEDBACK_MAX` 時回送一輪：有錯的最早那一階段重跑（輸入帶 `draft`，`previousError` 是歸到它的那幾條的 `line`）；報酬在任務點重跑之後結果格變了、或本身有錯時才重跑。重跑完再組、再檢查；`feedback + 1`。**大綱不自動回送**。
  5. `outcome: 'done'`（有沒有錯都算跑完；錯誤在 `problems`）。
- `runFix`（玩家按「請 AI 再修一次」）：`problems` 裡有歸到大綱的錯誤時，重跑大綱（`draft` 是目前的大綱、`previousError` 是那幾條），任務點與報酬標 `stale`、`quest` 清成 `null`，停下；否則照 `runRest` 第 4 步回送一輪（不受 `DESIGNER_FEEDBACK_MAX` 管）。沒有錯誤時原樣回。

## 5. 不變式（待編號）

見 `engine/tests/studio/QD-2-designer.test.ts、tests/studio/QD-2-run.test.ts` 的 describe 標題。
