# M7-context-ui（M7-context-design 的介面；總指揮 2026-12-05）

- 交給：cpp-ui（sonnet）
- 目標：服務商把 user 分段送、標場景斷點；世界編輯器顯示描述欄位與字數；AI 工坊的預覽分三層、標快取段；配方的新調整與世界書的開關；用量統計看每一層的命中率。
- 規格出處：dev/adr/0036 第四、五、六節；docs/systems/PROMPTS.md 2.2（預覽）、2.11（用量）、2.13（快取分段）、3.4（各家怎麼標）、3.5 節、13.2 節；docs/systems/DATA.md 1.4 節；docs/systems/UI.md 的 AI 工坊與世界編輯器的版面（照現有的元件風格）。
- 先決：
  - 第 1、3、4、5 項：**M7-context-core 做完**（`AiMessage.parts`、`MAX_CACHE_BREAKPOINTS`、`GamePrompts.describers()`、`SCENE_KIND_NAMES`、`RecipeTune` 的新欄位、提示詞組的 `lore.on`／`form`）與 **M7-context-features 做完**（預覽列的 `layer`、`scene`、`sceneRebuilt`；`TaskLoreView.on`／`form`；`layerHits` 與用量的三欄；表單的 `desc`、`suggest`、`maxLength`）。
  - 第 2 項（世界編輯器）另外要等 **M7-context-data**（欄位表標了 `desc`）。
  - `ui/src/stores/engine.ts` 一次只給一張單改（dev/project.md）：派工前確認沒有別張單在改它。
- 建議的不變式號碼：2235～2239。

## 可以改的路徑

- `ui/src/ai/providers/anthropic.ts`、`openai.ts`（`gemini.ts`、`vertex.ts` 只確認，原則上不改）
- `ui/src/components/editor/FieldRow.vue` 與世界編輯器畫表單的元件、`ui/src/stores/editor.ts`
- `ui/src/components/workshop/PreviewPane.vue`、`TaskPage.vue`、`LorePane.vue`、`UsagePane.vue`、新的 `RecipePanel.vue`、`ui/src/lib/promptEdit.ts`、`ui/src/stores/workshop.ts`（或 AI 工坊實際用的 store）、`ui/src/stores/engine.ts`（只在需要時）
- `ui/tests/pending/M7-context-ui.test.ts`（新），做完照 `ui/vitest.pending.config.ts` 的說明搬到對應的位置
- `dev/invariants.md`（新的一節「M7-context-ui」）

## 可以用的介面

- `AiRequest`、`AiMessage.parts`、`SystemPart`（`engine/src/shell/ai/provider.ts`）；`cacheMarkFor`（`ui/src/ai/providers/openai.ts`）。
- `GamePrompts.describers()`、`SCENE_KIND_NAMES`、`RecipeItem`／`RecipeTune`（`engine/src/shell`）。
- `previewView`、`PreviewRow`（`engine/src/studio/prompts/preview.ts`）；`taskLoreOf`（`lore.ts`）；用量的彙整（`usage.ts`）；表單的 `FormField`（`engine/src/studio/schema/form.ts`）。

## 不可以做的事

- 不改 `engine/`。少了介面就停下來回報。
- 不在介面算規則：字數上限、建議字數、筆數範圍、命中率的估計都讀引擎給的，不寫死。
- 不篩選、不改寫玩家寫的描述（字數超過建議只提醒，不擋；超過上限照引擎的檢查顯示）。
- 不寫死色碼（照 dev/project.md 的介面原則用現有的樣式變數）。

## 範圍

### 1. 服務商（`ui/src/ai/providers`）

- **Anthropic**（`anthropic.ts` 的 `toMessages`）：user 訊息有 `parts` 時送成內容陣列，每一段一個 text 區塊，`cache: true` 的那一段加 `cache_control: { type: 'ephemeral' }`（不帶 ttl）。沒有 `parts` 時照舊送字串。system 照舊。
- **相容 OpenAI 的服務**（`openai.ts` 的 `toMessages`）：`cacheMarkFor(source)` 有值、而且模型名稱（小寫）不含 `gemini` 時，user 的 `parts` 送成內容陣列，`cache: true` 的那一段加 `cache_control: { type: 'ephemeral' }`；**場景這一段不帶 ttl**（`on_1h` 的 `ttl: '1h'` 只加在 system 的區塊）。模型名稱含 `gemini`、或 `cacheMarkFor` 是 null 時，user 照舊送 `content` 字串。
- **OpenAI 官方、DeepSeek、Gemini、Vertex**：user 照舊送 `content` 字串（`parts` 接起來和 `content` 一模一樣）。確認 `gemini.ts`、`vertex.ts` 讀的是 `content`。
- 整份請求標了 `cache_control` 的區塊不超過引擎的 `MAX_CACHE_BREAKPOINTS`（4）；多的照順序從後面拿掉並在主控台警告一次（正常不會發生）。

### 2. 世界編輯器

- 表單照 `FormModel` 的分組，把描述欄位放在「描述（給 AI 看的）」一組，組的說明一句：「短、清楚、乾淨的事實。程式依情況挑幾欄送給 AI；寫得糟的描述會帶偏 AI 的文字。」（照 DATA 1.4 節的意思）。
- 每一個描述欄位（`FormField.desc`）顯示字數「N／建議 S」；超過建議時字數變成提醒的樣式並加一句「比建議的長，AI 可能只拿到前面幾欄」；超過上限（`maxLength`）照現有的檢查顯示錯誤。台詞（list）每一句各自計數、句數顯示「N／建議 4 句」。
- `note`（備註）旁邊加一句小字「不會送給 AI」。

### 3. AI 工坊的預覽（`PreviewPane.vue`）

- 列照 `PreviewRow.layer` 分成三段，段標題：「每局（system）」「場景」「每次」；成人的 system 與尾巴歸在「每局」。
- 每一個快取斷點畫一條線，標「① 斷點」「② 斷點」「場景斷點」。
- 場景層的每一塊標「留著的」或「這一次新加的」；`sceneRebuilt` 時整段上方一行「這一次會重排（換了場景、或超過上限）」。
- 世界書開關關著時，世界書那一組顯示「這個任務的世界書關著」與打開的連結（到第 4 項的開關）。

### 4. 配方與世界書的開關（`TaskPage.vue`、新的 `RecipePanel.vue`、`promptEdit.ts`）

- `RecipePanel`：列出這個任務的配方（預設資料的 `recipe`），每一類一列：中文名（場景層的三種用 `SCENE_KIND_NAMES`、標「場景層」）、筆數（在下限～上限之間調；下限是 0 的可以關掉）、這一類的字數上限、場景層的另有「一筆的上限」與「欄位」。
- 欄位：照 `GamePrompts.describers()` 列出這一類的每一個描述 kind 與它的欄位（中文名），勾或不勾；預設勾的是預設資料的 `fields`；`adult` 的欄位旁標「只在成人路由」。
- `promptEdit.ts` 加 `withRecipe(set, key, kind, tune | null)`（null 是恢復預設），寫進提示詞組的 `tasks[key].recipe[kind]`；只寫和預設不同的欄位。
- 世界書：`LorePane` 或任務頁的世界書一節加開關「這個任務帶世界書」與「全文／短版」，讀 `TaskLoreView.on`、`onFrom`、`form`；`withTaskLore` 擴成可以寫 `on`、`form`（恢復預設時拿掉）。寫正文以外的任務打開時提示一句「會多送世界書的字（短版）」。

### 5. 用量統計（`UsagePane.vue`）

- 每個任務一列多三欄：「每局」「場景」「每次」的命中率，欄名後標「（估計）」；沒有分層資料的列顯示「—」。
- 命中率偏低的提示照引擎彙整的 `hints` 顯示（多了 `low_system_hit`、`low_scene_hit` 兩種，文字由引擎給；PROMPTS 2.11）。介面不自己判斷門檻。

## 驗收測試

測試沒有寫成檔（這次派工限定只做設計）。做的代理先寫 `ui/tests/pending/M7-context-ui.test.ts`，確認照預期失敗再實作：

1. **Anthropic**：`buildAnthropicBody` 遇到有 `parts` 的 user（三塊場景、最後一塊 `cache`）時，messages 的內容陣列有四個 text 區塊、只有第三個帶 `cache_control`；沒有 `parts` 時是字串；整份最多 4 個 `cache_control`。（2235）
2. **相容服務**：`cacheMark: 'on_1h'`、模型 `claude-…` 時，system 的區塊帶 `ttl: '1h'`、場景那一塊的 `cache_control` 沒有 ttl；模型 `gemini-…` 時 user 是字串、只有 system 有標；`cacheMark: 'off'` 與 DeepSeek 的網址時 user 是字串，而且等於 `content`。（2236）
3. **世界編輯器**：描述欄位在「描述（給 AI 看的）」一組；字數超過建議時有提醒、不擋存；`note` 旁有「不會送給 AI」。（2237）
4. **預覽**：三段標題、斷點的線（①②與場景）、「留著的／這一次新加的」標記、重排的提示都照 `previewView` 的資料畫出來。（2238）
5. **配方與用量**：`withRecipe` 只寫和預設不同的欄位、`null` 恢復預設；欄位的勾選照 `describers()`；世界書開關寫進 `tasks[key].lore.on`；用量多三欄、沒有分層資料顯示「—」。（2239）

## 完成時回報

- 改了哪些檔、新的不變式號碼；測試結果（自己的新測試、`npm test` 裡相關的、`vue-tsc`）。
- 介面上拿不到、要引擎補的資料（例：命中率偏低的門檻）。
- 截圖或文字描述：預覽的三段與斷點、配方表、世界編輯器的描述一組。

---

## 完成回報（cpp-ui；2026-12-05）

### 改了哪些檔

- 服務商：`ui/src/ai/providers/common.ts`（`userBlocks`、`capCacheBreakpoints`）、`anthropic.ts`、`openai.ts`；`gemini.ts`、`vertex.ts` 讀 `content`，沒改。
- 世界編輯器：`ui/src/lib/descView.ts`（新）、`components/editor/FieldRow.vue`、`screens/WorldEditorScreen.vue`；載入報告 `components/WorldReport.vue`、`lib/packView.ts`、`dialogs/PackReportDialog.vue`（列 `dropped`）。
- 預覽：`ui/src/lib/previewLayers.ts`（新）、`components/workshop/PreviewPane.vue`。
- 配方與世界書：`ui/src/lib/recipeView.ts`（新）、`components/workshop/RecipePanel.vue`（新）、`TaskPage.vue`、`lib/promptEdit.ts`（`withRecipe`、`withTaskLore` 加 `on`、`form`）。
- 用量：`components/workshop/UsagePane.vue`（三欄；提示的 key 加 `code`）。
- store：`ui/src/stores/engine.ts` 只加 `prompts.describers()`、`prompts.dataName(kind)`。
- 測試：`ui/tests/workshop/M7-context-ui.test.ts`（新，20 條，不變式 2235～2239；已從 pending 搬出）；`dev/invariants.md` 新的一節。

### 測試結果

- 自己的新測試 20 條全過；`npx vue-tsc --noEmit` 乾淨；`python3 tools/docs/check.py` 0 個問題。全套 `npx vitest run`（ui）：2161 條、紅 5～6（兩次跑不同）：`src/data/demo/demo.test.ts` 與 `tests/fixui/M6-fix-ui-first.test.ts`、`tests/opinion/M5-ui-opinion.test.ts` 的「資料檢查沒有警告」（計數器 `mascot` 沒有任何任務線或事件推它，引擎／內容的資料警告）、`src/stores/engine.fix.test.ts`（起始的錢多一個 cyber 的項目，疑似引擎工單 B/D 在改）、`tests/followups/M4-ui-followups.test.ts` 送禮（全套同時跑時逾時 5 秒，單跑不確定）。都不碰這張改的檔案；這張的 20 條與工坊、編輯器、服務商的既有測試全過。

### 問題與建議（CU）

- **CU1**：描述（`DescriberInfo`）沒有中文名，配方表的欄位組只能顯示 kind 的 id（npc、district……）。建議引擎的 `DescribeDef` 加 `name`，`describers()` 帶出來；介面再換成中文名。
- **CU2**：句數的建議（「N／建議 4 句」）不在 `FormField`（表單只有每一句的 `suggest`、不寫 `maxItems`），介面改從 `describers()` 取同一欄的 `DescField.list.suggest`，用 `descFieldNotes` 算提醒。可行但讀兩處；建議之後讓 `FormField` 帶 `listSuggest`，就不必查登錄表。
- **CU3**：`PromptTaskInfo` 沒有 `prose`（寫正文）旗標，任務頁的「全文／短版」預設值只能靠預設資料有沒有寫 `form`（現在 narrate 有寫，所以顯示正確）。建議 `PromptTaskInfo` 加 `prose`，`taskLoreOf` 的 `o.prose` 由介面照它傳。
- **CU4**：配方的 `fields` 沒寫（全部）時，勾掉一個欄位要把這個角色的每一個描述 kind 都寫成列表（沒列到的 kind 不送），之後登記的新描述不會自動跟著送。建議照現狀；或引擎讓 `fields` 能寫「全部，除了……」。
- 用量的三欄對每個彙整（任務、來源、每天）都顯示，不只「每個任務」；工單只要求任務那一列，這樣比較一致。

### 畫面描述

- 預覽：「請求的每一塊」下分成三段（每局（system）／場景／每次），每段一條標題；斷點是塊後一條「── ① 斷點 ──」「── 場景斷點 ──」；場景塊右側標「留著的」或「這一次新加的」；重排時場景段首一行提示；世界書關著時「這個任務的世界書關著。[打開]」，按鈕跳到任務頁的世界書開關。
- 任務頁：「注入配方」一節，每類一張卡（中文名、場景層標籤、筆數、字數上限、場景層另有一筆的上限、每個描述 kind 的欄位勾選、成人欄位標「只在成人路由」）；「世界書的開關」一節（帶世界書、全文／短版、恢復預設）。
- 世界編輯器：一般欄位之後有「描述（給 AI 看的）」一組，附說明句；每個描述欄位下一行「N／建議 S」，超過變警告色並加提醒，list 每一句各自計數；`note` 旁小字「不會送給 AI」。

## 總指揮審定 CU1～CU4（2026-12-05）
- CU1～CU3 照建議，併入 M7-engine-followups-6（`DescribeDef.name`、`FormField.listSuggest`、`PromptTaskInfo.prose`），之後介面換上。CU4 照現狀。
- ui 全套的紅（mascot 計數器警告、engine.fix 起始錢多 cyber 項、M4 送禮逾時）併入 followups-6 查修。
