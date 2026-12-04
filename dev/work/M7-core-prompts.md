# M7-core-prompts（提示詞組與組裝；寫的人 cpp-architect，2026-12-04；M7-plan 第 20 張）

- 交給：**cpp-architect 角色**（opus、xhigh 以上）。改的是 `coreDirs`：`engine/src/shell/ai`、`engine/src/shell/image/tasks.ts`、`engine/src/shell/game.ts`、`engine/src/core`（掛點與登錄表）、`engine/src/testkit`。
- 目標：把每個 AI 任務的提示詞從 `build` 裡寫死的字串，改成「任務宣告段落、組裝來排」，讓 AI 工坊（第 23～26 張）、預設資料（第 21 張）、世界書（第 22 張）、酒館匯入（第 27、28 張）有地方接。要做的有：
  - 提示詞組的格式（`cpp-promptset`）與清理、匯出；預設資料的格式與讀取。
  - 組裝：照 PROMPTS 3.1 的順序排出 system、快取分段、user 訊息；段落的取法；硬規則的開關；H5 與輸出格式由引擎接在最後。
  - 內容界線、文風、自訂條目、變數字典、世界書的掛點、正文正則與輸出清理。
  - 任務鏈每一步存輸入（只在記憶體）；預覽與試跑。
  - 生圖的兩個任務（`image_prompt`、`storyboard`）一起搬（D11）。
  - 給下游的格式說明（`engine/data/prompts/README.md`）與 pending 測試。
- **使用者的裁決**（總指揮轉達；DECISIONS 2026-12-04）：
  - 我們不做內容審查、不做詞表檢查（第二批第 5 條；「生圖的性別與人數標籤」第 3 條）；匯入的提示詞組照原樣用、不攔，檢查只提醒（第二批第 7 條）。
  - 硬規則 H1～H4、H6～H17 是玩家可關的開關，預設開；關掉只是不送那一句，程式的檢查與夾值照舊（第三批第 2 條）。**H5 全員成年沒有開關**，由引擎固定接在最後，提示詞組蓋不掉；人物資料年齡下限 18、未滿 18 不畫維持不變。
  - 輸出格式、工具定義、`<previous_error>`、退路由引擎在組裝最後接上，提示詞組蓋不掉。
  - 預設提示詞的內容由第 21 張（cpp-data）寫到 `engine/data/prompts/`；這一張只定格式、讀取與組裝，現有寫死在程式裡的文字先留作退路。**內容自己寫，不複製 ElondiaRPG 的提示詞原文**（只讀它的組織方式）。
- 參考：ElondiaRPG（`/home/user/yellow630914/elondiarpg`，唯讀）`src/narrator/promptConfig.ts`、`compose.ts`、`prompt.ts`、`src/stores/prompts.ts`。只讀組織方式；對照表在 ADR 0024 D4。
- 規格出處：
  - PROMPTS 2.2（預覽）、2.5（硬規則開關）、2.6（提示詞組、輸出清理）、2.8（試跑、每一步存輸入）、2.9（變數字典）、2.10（變數存不存在）、3.1（請求的順序與快取斷點）、3.4（快取）、第 4 節（硬規則的表與適用）、6.1（共用區塊）、6.6（文風）、6.8（正文正則）、第 8 節（內容界線）、第 9 節（世界書）、13.3（提示詞組的格式）、13.4（一個任務的設定）。
  - dev/adr/0024 D4（提示詞組與組裝；與 ElondiaRPG 的對照表）、D5（世界書是功能 `lore`）、D11（生圖的兩個任務）。
  - DECISIONS 2026-12-04 M7 第二批裁決第 5、7 條；第三批第 2 條；「生圖的性別與人數標籤」；M7 開工前的設計書補寫 A 段第 3 條（2.3、2.6、2.8 的暫定）。
- 前置：M7-ai-core（`AiRequest.systemParts`、`joinSystem`）、M7-image-core 與 M7-image-fix（`ImagePrompts.rules`、`IMAGE_H5_RULE`）。
- 可以改的路徑：
  - `engine/src/shell/ai/**`：新檔 `promptset.ts`、`compose.ts`、`vars.ts`、`regex.ts`、`promptRuntime.ts`；改 `tasks.ts`、`chain.ts`、`freeAction.ts`、`sceneTasks.ts`、`intentTask.ts`、`textTask.ts`、`partTask.ts`、`index.ts`。
  - `engine/src/shell/image/tasks.ts`（兩個任務改宣告段落；`prompts.ts` 不動）。
  - `engine/src/shell/game.ts`：`GameOptions`、`Game.prompts`、鏈的紀錄。
  - `engine/src/core/state/hooks.ts`（`ai.lore`）、`engine/src/core/action/promptVars.ts`（新）、`engine/src/core/action/index.ts`、`engine/src/core/kernel.ts`（`k.prompts.vars`）。
  - `engine/src/testkit/factory.ts`（`makeGame` 的 `promptDefaults`、`promptHistory`、`promptset`）。
  - 測試：`engine/tests/shell/M7-core-prompts.test.ts`（新）、`engine/tests/pending/M7-prompt-data.test.ts`（新）、`engine/tests/pending/M7-lore.test.ts`（新）。
  - `engine/data/prompts/README.md`（新；只有這一個檔）。
  - `dev/invariants.md`、`dev/adr/0024`（文末補記）。
- 不可以做的事：
  - 不改 `ui/`、`docs/`、`engine/src/features/**`、`engine/data/schemas/**`、`engine/tests/data/schemas.test.ts`。
  - 不寫 `engine/data/prompts/` 的資料（第 21 張）；不建 `engine/data/prompts/index.ts`（建了 tsc 會要它的 JSON）。
  - **不做詞表檢查**：引擎與測試都不掃提示詞或玩家文字裡的詞；清理只看結構（型別、鍵、長度）。
  - 不讓任何資料、提示詞組或匯入蓋掉 H5、輸出格式、工具定義、`<previous_error>`、退路。
  - 不改任務的輸入、輸出、驗證與退路（只改提示詞怎麼組）；不改既有測試的期待。
  - 不 commit、不 `git stash`。只跑和改動相關的測試與 `tests/core`、`tests/smoke/invariants-doc.test.ts`、`npx tsc --noEmit`。
- 不變式：1438～1450（13 條都用了）。

## 新的格式與鍵

### 任務宣告（`TaskDef.prompt: TaskPromptSpec`；`shell/ai/compose.ts`）

```ts
interface TaskPromptSpec {
  sections: readonly PromptSlot[]          // ruleSections({ role, framework, extra, style, execution, negative }) 照標準順序排
  hard: readonly HardId[]                  // 適用的硬規則（不含 H5）；hardList(HARD_ALL, HARD_WRITES, …)
  output: string                           // 輸出格式那一句：引擎接在 system 的 H5 之前
  h5?: 'text' | 'image'                    // 生圖用 IMAGE_H5_RULE
  hardText?: Partial<Record<HardId, string>> // 任務自己的硬規則退路（生圖的 H16）
  styles?: readonly string[]               // 文風的分類：narrate、judge、media
  city?: boolean; lore?: boolean; limits?: boolean // 預設都帶；生圖的兩個 city、lore 是 false
  adult?: readonly string[]                // 成人路由帶的共用區塊（預設資料 shared 的鍵：adult_scene）
  prose?: boolean                          // 寫正文：輸出經過 processProse
  vars?: Readonly<Record<string, string>>  // 任務自己給的變數（名字 → 說明）
}
type PromptSlot = '$hard' | '$style' | { id: string; text: string | readonly string[]; when?: string; unless?: string }
```

`build` 回傳的 `TaskPrompt`：`{ sections, on?, vars?, target?, scan?, rules?, output?, system? }`（`system` 只給沒有宣告 `prompt` 的任務）。

### 提示詞組（`Promptset`；`shell/ai/promptset.ts`）

```ts
{ format: 'cpp-promptset', version: 1, name, basedOn?: 'defaults@0.1.0',
  hard: { H16?: false, … },                         // H1～H4、H6～H17；沒寫的當開；H5 不收
  tasks: { [任務或 text:<槽>]: { rules: { diff: [{ at: 段落 id, replace }] }, pre?, post?, recipe?, retries?(0～5), lore? } },
  styles: [{ id, name?, text?, on?, applies?, adult? }],   // 照 id 改內建的；新的要有 text；這裡的順序在前
  custom: [{ id, name, text, on, tasks: [], position: 'system' | 'end', adult? }],
  shared: { city?, adult_scene?, defeat? }, vars: { city?, currency?, language? },
  regex: RegexRule[], clean?: CleanTag[], lore?, image?, imported?: { on }, routing?, keys: null }
```

- `sanitizePromptset(raw) → { set, notes }`：只清結構；型別不對的丟掉並寫進 notes（例：`hard.H5`、`diff[1]`、`regex[0]`）；文字照原樣。
- `exportPromptset(set)`：`keys` 是 null、`routing` 底下的 `apiKey`、`baseUrl`、`headers` 拿掉。
- `RegexRule { id, name?, find, flags?, replace, on, builtin?: 'think' | 'net', places?: ('input'|'output')[], scope?: 'store'|'prompt'|'display', tasks?, minDepth?, maxDepth?, trimStrings?, substituteRegex?, from?, note? }`；`CleanTag { tag, mode: 'strip' | 'unwrap', on }`（也收 `{ strip: [], unwrap: [] }`）。第 27 張的匯入照這兩個寫。

### 預設資料（`PromptDefaults`；`sanitizePromptDefaults`）

`{ version, hard, limits, shared, vars, tasks: { [鍵]: { sections, hard, pre, post } }, styles, clean }`。tasks 收陣列（每筆有 `task`）或物件；段落文字可以是字串陣列。檔案的排法見 `engine/data/prompts/README.md`。

### 世界書的掛點（`core/state/hooks.ts`）

`'ai.lore': [LoreQuery, LoreHit[] | void]`。

```ts
interface LoreQuery { state; task; target; adult: boolean; scan: string; budget: number /* 12,000 */; overrides?: unknown; taskLore?: unknown; explain: boolean }
interface LoreHit { id; name; text; status: 'constant'|'triggered'|'idle'|'off'|'adult'|'filtered'|'gated'|'over_budget'; adult?: boolean }
```

### 變數（`k.prompts.vars`：`PromptVarRegistry`）

`define({ id /* PROMPT_VAR_PATTERN */, owner, name, example?, volatile?, value(state) })`；`values(state)`（丟錯或不是文字當空字串）。外殼登記 player、date、time、slot、district、block、facility。

### Game

- `GameOptions.promptDefaults`、`promptHistory`、`promptset`。
- `game.prompts`（`GamePrompts`）：`use(raw | null) → notes`、`promptset`、`defaults`、`history`、`defaultsAt(version)`、`vars(task?)`、`preview(task, input, { adult?, promptset?, previousError? })`、`trial(task, input, { …, signal? })`、`recent(task?)`。

## 要做的

1. **格式**：`promptset.ts`（上面的型別、`HARD_IDS`、`SWITCHABLE_HARD`、`HARD_NAMES`、`HARD_CODE_TEXT`（H16、H17）、`HARD_H5_TEXT`、`HARD_ALL`、`HARD_WRITES`、`HARD_RESULTS`、`hardList`、`hardOff`、`hardOn`、`DEFAULT_CLEAN_TAGS`、`sanitizePromptDefaults`、`sanitizePromptset`、`exportPromptset`、`blankPromptset`）。
2. **組裝**：`compose.ts` 的 `composePrompt(env, def, prompt, { adult, explain? })` 照 3.1 排：
   - system：規則（段落；`$hard` 展開成「H16 …」一行一條；`$style` 是 `<style>`）→ `<content_limits>` → `<city>` → `<lore>`（常駐）→ `<instructions>`（pre＋位置 system 的自訂）＝斷點① →（成人路由）`<adult_style>`、共用的成人區塊、成人的常駐 `<lore>`、成人的 `<instructions>`＝斷點② → 輸出格式那一句 → H5。
   - user：`<worldbook>`（觸發的）、任務的段落、`<notes>`（post＋位置 end 的自訂）、`<previous_error>`（最後）。
   - 段落的取法：提示詞組的 diff → 這一次的 `rules` → 預設資料 → 程式。硬規則的文字：預設資料的任務 → 任務的 `hardText` → 預設資料的共用 → 程式。
   - 內容界線：第一行是開著的硬規則摘要（H5 固定），之後是 `contentOff` 裡有句子的題材；不寫題材的 id 或名字。
   - 變數：登錄表 → 組裝給的 → 任務的；不認得的換成空字串；酒館的巨集原樣留。
3. **任務**：每一個註冊的任務都宣告 `prompt`，`build` 改回 `{ sections, on?, vars?, target? }`；`runTask` 用 `composePrompt`，請求帶 `systemParts`，探針 `task.compose`。生圖的兩個任務照 D11 搬（玩家的 `ImagePrompts.rules` 是「這一次的覆寫」）。
4. **正文**：`regex.ts`：`processProse` 在 prose 任務驗證之前跑（`<covered>` 先取出；內建兩條；提示詞組的正則；輸出清理；清完是空的退回）。
5. **世界書的掛點**：`ai.lore`；嚴格模式下回答的掛鉤改了狀態就丟錯；生圖不問。
6. **變數的登錄表**：`core/action/promptVars.ts`、`k.prompts.vars`；外殼的內建變數（`vars.ts` 的 `registerBuiltinVars`）。
7. **每一步存輸入**：`ChainRun` 記 `{ step, task, input, adult }`（狀態是鏈開始時的一份複本）；Game 留最近五樓、最多 100 條；讀檔、開新局、回退清空。
8. **Game.prompts**：`promptRuntime.ts`；預覽不送、試跑不套用。
9. **給下游**：`engine/data/prompts/README.md`；pending 測試兩個；不變式、ADR 補記。

## 驗收

- `engine/tests/shell/M7-core-prompts.test.ts`（25 條；不變式 1438～1450 各一組）。
- 既有的 `tests/core`、`tests/shell`、AI 的邊界與功能測試照舊全過（提示詞的文字沒有變的地方期待不變）。
- `npx tsc --noEmit` 乾淨。

## 給下游的交接

### 第 21 張 M7-prompt-data（cpp-data）

- 照 `engine/data/prompts/README.md` 寫：`version.json`、`shared/{hard,limits,blocks,vars,clean}.json`、`tasks/<任務>.json`（每一個註冊的任務一個檔；`text`、`intent` 各一個，某一槽要不同時另加 `text__<槽>.json`）、`styles/<id>.json`（6.6 節的六種，id 照 README 的表）、`index.ts`；`engine/data/index.ts` 再匯出 `PROMPT_DEFAULTS`、`PROMPT_HISTORY`。
- 驗收：`engine/tests/pending/M7-prompt-data.test.ts`（做完搬到 `engine/tests/data/`）。只驗結構與位置，不比對文字。
- 不寫 H5、輸出格式、工具；不寫年齡類的詞；不寫題材的 id 與名字表的名字；只用變數字典裡有的變數（`{{pronoun}}`、`{{pov}}`、`{{sink_stage}}`、`{{length}}` 還沒有）。
- 介面（第 25 張）建 Game 時傳 `promptDefaults: PROMPT_DEFAULTS, promptHistory: PROMPT_HISTORY`。

### 第 22 張 M7-lore（cpp-feature）

- 新功能 `engine/src/features/lore`，匯出 `loreFeature`：登記內容種類 `lore_entry`（PROMPTS 13.1 的格式加一個字串 `id`；`extensions.cpp` 的 `mode`、`adult`、`topics`、`tasks`、`districts`、`layer`、`gate`、`variants`），回答 `ai.lore`。
- 回答的規則：`mode: off` 或 `disable` → `off`；`topics` 有被 `state.rules.contentOff` 關掉的 → `filtered`；`gate`（`flags` 全部要有、`minSink`）沒達到 → `gated`；`tasks` 不含 `q.task`（也比 `q.target`）的不回或回 `idle`；`constant` → `constant`；`keyword` 在 `q.scan` 裡命中 `key` → `triggered`，沒命中 → `idle`；`district`、`layer` 照 9.3 節；成人的照樣回（`adult: true`，組裝在一般路由改成 `adult`）；預算照 9.6 節（常駐 3,500、依區＋依層 2,000、關鍵字 5,000、合計 `q.budget`、成人常駐 2,000 另計），超出的 `over_budget`。`q.explain` 是 false 時可以只回 constant 與 triggered。
- 掛鉤只讀狀態（嚴格模式會抓）。`q.overrides`（提示詞組的 `lore`）與 `q.taskLore`（任務頁的世界書範圍）的格式由這一張定，寫進 README 或 ADR。
- 驗收：`engine/tests/pending/M7-lore.test.ts`（做完搬到 `engine/tests/features/`）。

### 第 23 張 M7-studio-prompts、第 24 張 M7-studio-trial（cpp-feature）

- 預覽：`game.prompts.preview(task, input, { adult, promptset, previousError })` 回 `{ request, composed, hard }`；`composed.blocks` 每一塊有 `id`、`where`（system、messages）、`source`（promptset、request、defaults、code、filter、lore、engine、task）、`text`、`cache`（斷點）；`composed.lore` 是每一條世界書與狀態。字數自己算。
- 三方比較：`game.prompts.defaultsAt(set.basedOn)`（舊版）、`game.prompts.defaults`（新版）、玩家的提示詞組。
- 變數字典：`game.prompts.vars(task?)`；檢查用 `unknownVars(text, 字典的 id)`、`varsIn`。
- 檢查只提醒、不擋（不做詞表檢查）。
- 試跑：`game.prompts.recent(task?)`（最近五樓的輸入）、`game.prompts.trial(task, input, { promptset, adult, signal })`（`TaskOutcome`；請求的 `meta.chain` 是 `trial`，用量另外標）。
- 提示詞組的存放、切換在介面（瀏覽器）；換的時候呼叫 `game.prompts.use(raw)`，把 notes 顯示成提醒。

## 完成時回報

每一項做了什麼、改的檔、測試結果、給下游的介面與 pending 測試、暫定讀法、和設計書不一致要改的地方。
