# M7-context-core（M7-context-design 的第一張；總指揮 2026-12-05）

- 交給：**cpp-architect 角色**（opus、xhigh 以上；改的是 `coreDirs`：`engine/src/core`、`engine/src/shell`、`engine/schemas`）
- 目標：描述欄位的登錄表、場景層（三種內建的查法、場景備忘、黏著）、user 分段與場景斷點、世界書的開關與放的位置、system 不隨請求變、每一層的字數（`meta.layers`）。
- 規格出處：dev/adr/0036（全文）；docs/systems/PROMPTS.md 3.1、3.2、3.4、3.5、6.1 節、第 9 節的「開關與放的位置」與 9.6 節；docs/systems/DATA.md 1.3、1.4 節；docs/plan/AI_TASKS.md 2.8 節、第 4 節開頭。所有標「（M7-context-design，⚠ 待實作）」的段落。
- 先決：無。使用者的 W1、W2、W3（dev/work/M7-context-design.md 第四節）如果沒照建議，這張要先改。
- 建議的不變式號碼：2200～2219（寫進 dev/invariants.md 新的一節「M7-context-core」）。

## 可以改的路徑

- `engine/src/core/action/describe.ts`（新）、`engine/src/core/content/desc.ts`（新）、`engine/src/core/rules/reveal.ts`（新）、`engine/src/core/kernel.ts`、`engine/src/core/content/kinds.ts`、`engine/src/core/state/hooks.ts`、`engine/src/core/index.ts`、`engine/src/core/action/promptData.ts`
- `engine/src/shell/ai/scene.ts`（新）、`compose.ts`、`recipe.ts`、`promptData.ts`、`promptset.ts`、`provider.ts`、`tasks.ts`、`promptRuntime.ts`、`freeAction.ts`、`sceneTasks.ts`、`people.ts`、`formTask.ts`、`stchat.ts`、`engine/src/shell/game.ts`、`engine/src/shell/index.ts`
- `engine/schemas/field-table.schema.json`、`engine/schemas/README.md`
- 既有的測試：因為這張的行為改變而要跟著改的（`engine/tests/shell/M7-ai-core.test.ts` 的 joinSystem、`M7-core-prompts.test.ts` 裡 `<worldbook>` 的期望等），回報裡逐條列出。
- `dev/invariants.md`、`.claude/cpp/project.json`（有新的路徑時）

## 可以用的介面

- 注入配方：`engine/src/core/action/promptData.ts`（`PromptDataRegistry`）、`engine/src/shell/ai/recipe.ts`（`RecipeItem`、`recipeData`、`clipRows`）。
- 組裝：`engine/src/shell/ai/compose.ts`（`composePrompt`、`requestMessages`、`PromptBlock`、`ComposedPrompt`）。
- 服務商的請求：`engine/src/shell/ai/provider.ts`（`AiRequest`、`AiMessage`、`SystemPart`、`joinSystem`、`MAX_CACHE_BREAKPOINTS`）。
- 世界書的掛點：`engine/src/core/state/hooks.ts` 的 `ai.lore`（`LoreQuery`、`LoreHit`）。
- 在場的人：`engine/src/core/grid/people.ts` 的 `gridPeople`（有 id、`seen`、`dist`）。
- 人物描述的現況：`engine/src/shell/ai/people.ts`（`profileFor`、`peopleFor`；這張會把描述的部分搬到場景層）。

## 不可以做的事

- 不寫任何功能的描述（`npc`、`district`、`site`、`net_region` 的描述由 M7-context-features 登記；這張只登記外殼內建的 `pc` 與 `faction`）。
- 不改 `engine/data`（欄位表、任務的預設資料由 M7-context-data 改）、`ui/`（服務商的轉接在 `ui/src/ai/providers`，由 M7-context-ui 改）、`engine/src/features`、`engine/src/studio`。
- 不篩選、不改寫任何描述或世界書的字（最高準則）。唯一的例外是標籤屬性裡的半形雙引號與角括號換成全形（格式的需要），見第 3 項。
- 不把場景備忘寫進存檔。

## 範圍

### 1. 描述欄位的登錄表 `k.prompts.desc`（L5：`core/action/describe.ts`）

```ts
export interface DescField {
  id: string            // /^[a-z][a-z0-9_]{1,39}$/
  name: string          // 送給 AI 的標籤，也是編輯器的中文名（外觀、性格……）
  suggest: number       // 建議字數（編輯器提醒，不擋）
  max: number           // 上限（validate 擋）；suggest <= max
  list?: { suggest: number; max: number }  // 字串的陣列（台詞）：建議與上限的「幾句」；每句的字數照 suggest／max
  special?: 'secret' | 'knows'             // 不是字串的兩欄：secret 是 { text, gate }，knows 是 [{ npc, rel }]
  adult?: true          // 只在成人路由送
}
export interface DescRef { kind: string; id: string }
export interface DescQuery { task: string; target: string; adult: boolean }
export interface DescText { name: string; fields: Array<[field: string, text: string]> } // 照 fields 的順序，只列有字的
export interface DescribeDef {
  kind: string          // 內容種類（npc、faction、district……），或 pc
  owner: string
  role: 'place' | 'person' | 'faction'
  rank: number          // 同一個 role 裡的順序（小的在前）
  fields: readonly DescField[]
  /** 純讀。place、faction 的 id 是內容的 id；person 的 id 是 actor id（不是我管的人回 null） */
  read(state: GameState, id: string, q: DescQuery): DescText | null
  /** 只有 place：主角現在在的那幾筆（外到內） */
  here?(state: GameState): string[]
  /** 這一筆連到的勢力（人 → 他的勢力、要地 → 擁有者、區 → district.factions） */
  links?(state: GameState, id: string): DescRef[]
}
```

- `DescribeRegistry`：`define`（id 格式、同一個 kind 只能登記一次、role 合法、`fields` 的 id 不重複、`suggest <= max`、`read` 是函式；錯了丟錯，訊息點名 kind 與 owner）、`get(kind)`、`list()`、`byRole(role)`（照 rank 再照 kind）。發探針 `registry.register`（registry: `prompt_desc`），照 `PromptDataRegistry` 的寫法。
- `kernel.ts`：`prompts: { vars, data, desc }`。
- 給介面的讀法（`shell/ai/promptRuntime.ts` 的 `GamePrompts`）：`describers()` 回 `[{ kind, role, rank, fields: DescField[] }]`（照 role 再照 rank）；`SCENE_KIND_NAMES`（`place_desc` 地點、`person_desc` 人、`faction_desc` 勢力）從 `shell/index.ts` 匯出。AI 工坊的配方表與世界編輯器靠這兩個，不自己寫死欄位。
- `read`、`here`、`links` 是純函式：組裝時在嚴格模式用 `readGuard` 包起來，改了狀態丟錯（照 `recipeData` 的寫法）。

### 2. 欄位、檢查與揭露（L2、L4）

- `core/content/desc.ts`：
  - `NPC_DESC_FIELDS`、`FACTION_DESC_FIELDS`：照 DATA 1.4 節的表與順序（id、中文名、建議、上限；`lines` 是 list：4／6 句、每句 40／80；`adult_notes` 標 adult；`secret` 標 `special: 'secret'`（中文名「秘密」，120／300）；最後一欄 `knows` 標 `special: 'knows'`（中文名「認識」，每筆的關係 40 字、最多 8 筆））。兩個 special 欄位和其他欄位一樣可以被配方的 `fields` 勾或不勾；怎麼送由回答描述的功能決定（npcs：秘密沒揭露時這一欄不存在、認識的人組成一行）。
  - `descFieldProblems(entry, fields)`：有寫的描述欄位要是字串（list 是字串的陣列），字數不超過上限、句數不超過上限；special 的欄位交給下面兩個。**不看建議字數、不看內容**。
  - `secretProblems(v)`：`{ text, gate: { flags?: string[], minSink?: 0～100 的整數 } }`，text 照 120／300。
  - `knowsProblems(v)`：`[{ npc, rel }]`，npc 是 `npc_` 開頭的 id，rel 是 1～40 字的字串，最多 8 筆（暫定）。
- `kinds.ts`：`npc` 與 `faction` 的 validate 接上面三個（`faction` 只有 `descFieldProblems`）。
- `core/rules/reveal.ts`：`gateHolds(state, gate)`：旗標全部成立而且主角的沉溺到下限。旗標的讀法和世界書一樣（`features/lore/answer.ts` 的 `flagHolds`：`filter:no_<題材>` 是虛擬旗標，其餘讀 `state.flags`，`undefined`／`false`／`0`／`''` 是不成立）；搬到這裡，lore 之後改用它（M7-context-features）。
- `engine/schemas/field-table.schema.json` 的 `fieldMeta` 多兩個鍵：`desc`（boolean，這一欄是描述欄位）、`suggest`（正整數，建議字數；list 的是每一句）。上限用 JSON Schema 原本的 `maxLength`（list 用 `maxItems` 與 `items.maxLength`）。README 補一段。

### 3. 場景層（L7：`shell/ai/scene.ts`）

- 三種內建的配方種類 `SCENE_KINDS = ['place_desc', 'person_desc', 'faction_desc']`。`PromptDataRegistry.define` 拒絕這三個 id；`recipeData` 略過它們（它們不進 `<data>`）。
- `TaskPrompt` 多兩個選填的欄位（`tasks.ts`）：`where?: DescRef[]`（這一次講的地方，例：委託所在的區）、`factions?: string[]`（這一次講的勢力，例：對手）。`FormDef.input` 也可以回這兩個，`formTaskInput` 照樣帶過去。
- **挑法**（全部照順序、同一筆只算一次，再取配方的筆數）：
  - 地點：`where` 有給就照它；沒給時，每一個 role 是 place 的描述照 rank 問 `here(state)`，接起來。
  - 人：主角（只有這一類的 `fields` 有 `pc` 這個鍵才有）→ `who`（照給的順序）→ `gridPeople` 裡 `seen` 的人（不含主角與已經挑到的），照 `dist` 再照 id。一個人問每一個 role 是 person 的描述（照 rank），有回答的都算，欄位接在一起（例：夥伴同時有 `pc` 描述的外觀與 `npc` 的欄位）。
  - 勢力：`factions` → 挑到的人的 `links`（照人的順序）→ 挑到的地點的 `links`（地點由內到外，所以要地的擁有者在區的勢力前面）。
- **欄位**：配方的一類多 `fields?: Record<描述的 kind, 欄位 id[]>`（第 7 項）。這一類有 `fields` 時，只送列到的描述 kind 與欄位，照描述登記的順序（不照 `fields` 寫的順序）；沒寫 `fields` 是全部。`adult` 的欄位只在成人路由送。
- **截字**：一筆超過 `each` 時，從最後一欄整欄拿掉，直到放得下；只剩第一欄還超過時，截到 `each` 以內最後一個「。」（沒有句號就照 `each` 硬截）。整類超過 `chars` 時，照挑的順序拿掉後面整筆（和 `clipRows` 一樣，不挑小的補）。字數一律用 `Array.from(text).length`。
- **一筆一塊**：
  - `<place id="d_x" kind="district" name="名字">`、`<person id="npc_x" name="名字">`、`<faction id="f_x" name="名字">`、`<lore name="名字">`；不包外層的標籤。
  - 每一欄一行「`欄位名：內容`」；list 一行「`台詞：`」後接每一句，句子之間用「／」。
  - 屬性值裡的 `"`、`<`、`>` 換成 `＂`、`＜`、`＞`（只為了標籤的格式）。
- **場景鍵**：`[target, 路由, ...所有 place 描述 here() 的結果]`（不含 `where`）。
- **場景備忘** `SceneMemoStore`（`get(slot)`、`set(slot, memo)`、`clear()`；slot 是 `${target}|general` 或 `${target}|adult`），掛在 `ComposeEnv.scene`；`Game` 建一個，開新局與讀檔時 `clear()`。`SceneMemo = { key: string; items: Array<{ kind: 'place' | 'faction' | 'person' | 'lore'; ref: string }> }`。
- **排法**（`planScene(memo, picked, o: { sticky, chars, blocks })` 純函式，回 `{ blocks: Array<{ kind, ref, text, status: 'kept' | 'new' }>, rebuilt: boolean, next: SceneMemo }`）：
  1. 不黏著（任務的 `scene.cache` 不是 true，或酒館匯入生效）：照固定的順序 地點 → 勢力 → 人 → 世界書，每一類照挑法；`status` 全是 `new`，`next` 不用。
  2. 黏著、沒有備忘或鍵不同：同 1，`rebuilt: true`。
  3. 黏著、鍵相同：備忘裡的每一筆照原本的順序留著（這一次沒挑到也留著，字照這一次重讀；讀不到了就整個重排），這一次新挑到的照固定的順序接在後面。
  4. 3 的結果合計超過 `chars`（這個任務場景層的種類調過之後的 `chars` 加總，世界書開著時另加 `SCENE_LORE_CHARS = 4_000`）或超過 `SCENE_MAX_BLOCKS = 12` 塊：照 2 重排一次。
  5. 一筆的字在場景中變了（`npc_desc`、flavor 補上）：照新的字送，位置不動。
- **提交**：`composePrompt` 只算、不寫備忘；`ComposedPrompt.scene = { slot, next, rebuilt }`。`runTask` 在第一次嘗試送出時 `env.prompts.scene?.set(slot, next)`；預覽與試跑不寫。

### 4. 世界書的開關與放的位置（`compose.ts`、`promptset.ts`、`hooks.ts`）

- `TaskDefaults` 多 `lore?: { on?: boolean; form?: 'full' | 'brief' }`、`scene?: { cache?: boolean }`；`sanitizePromptDefaults` 照收。提示詞組的 `tasks[鍵].lore` 也讀 `on`、`form`（其餘照舊原樣轉交 `taskLore`）。
- 開不開：提示詞組 → 預設資料 → 沒寫是**關**。`TaskPromptSpec.lore === false` 照舊是永遠不問。`form`：提示詞組 → 預設資料 → 寫正文的任務（`spec.prose`）是 `full`、其他是 `brief`。
- `LoreQuery` 多三個欄位：`off?: true`（開關關著；只有 `explain` 時才會問，回答每一條都是 `idle`）、`form: 'full' | 'brief'`、`keep?: readonly string[]`（這個場景已經送過的條目 id，照備忘的順序）。`LORE_BUDGET` 改成 6,000。
- 關著而且不是預覽：不問掛點。
- 放的位置：常駐（一般）照舊在 system 第 4 項；成人常駐照舊在第 6 項，**也跟著開關**（W7 (a)）；觸發的（關鍵字、依區、依層）進場景層，一條一塊 `<lore name>`，排在地點、勢力、人之後；黏著的任務把它們記進備忘，下一次用 `keep` 帶回去。
- `<worldbook>` 這一段拿掉（`DATA_AFTER_TAGS`、`own()`、預覽的 `worldbook` 塊都跟著改）。

### 5. system 不隨請求變（`compose.ts`、`freeAction.ts`、`sceneTasks.ts`）

- `PromptSectionSpec` 多 `stable?: true`。system 的段落帶 `when`／`unless` 時一定要 `stable`（整條鏈固定的條件）；`composePrompt` 在嚴格模式遇到沒有 `stable` 的條件段落丟錯，點名任務與段落。
- 寫正文 `NARRATE_PROMPT`：`direction` 與 `bystanders` 拿掉 `when`，程式的退路文字改成「`<direction>`（有才有）是……」「`<bystanders>`（有才有）是……」。reward、relate 的 `scene` 段落加 `stable: true`。其他任務照同一條檢查一次。
- `TaskDefaults.volatile?: string[]`：每次不同的變數（變數字典裡 `volatile` 的），每一個在每次的那一層放自己一段 `<變數 id>`（排在 `<data>` 之後、任務其餘的段落之前；值是空的不送）。不是 volatile 的 id 略過。
- `TaskDefaults.shared?: string[]`：一般的共用區塊（`shared/blocks.json` 的鍵，`city` 與成人的不算），照順序放在 system 第 3 項的城市常駐之後，各包 `<鍵>`（P3：`style`）。
- 場景層的說明句 `SCENE_NOTE`（預設資料 `shared.scene_note` 蓋過）：任務的配方有場景層的種類（調過之後沒有全部關掉）或世界書開著時，放在城市常駐與共用區塊之後；不看這一次有沒有內容。
- 新的不變式：同一個任務、同一個路由、提示詞組與預設資料沒變時，不同的請求（有沒有導演意圖、身邊有沒有人、閒話、場景層、`who`）組出的 `systemParts` 逐字相同。

### 6. user 分段與斷點（`provider.ts`、`compose.ts`）

- `AiMessage.parts?: Array<{ text: string; cache?: boolean }>`：有 `parts` 時 `content === parts.map((p) => p.text).join('\n\n')`（`USER_PART_SEPARATOR`）。
- `requestMessages`：沒有匯入時，本次要求那一則 user 的 `parts` 是場景層的每一塊（黏著的任務在最後一塊標 `cache: true`）加上其餘的段落接成的一段（含 `<previous_error>`）。沒有場景層時不給 `parts`。匯入生效時不給 `parts`，場景層照樣接在最後一則 user 的最前面（相鄰同角色合併之後）。
- `joinSystem` 的上限改成 `MAX_SYSTEM_BREAKPOINTS = 2`；`MAX_CACHE_BREAKPOINTS` 改成 4（整份請求：①、②、場景、③ 留給 Agent），註解照改。
- `AttemptLog.prompt` 照舊存本次要求那一則的全文。

### 7. 配方的新欄位（`recipe.ts`）

- `RecipeItem` 多 `each?: number`（1～`RECIPE_MAX_CHARS`，只有場景層的種類用）與 `fields?: Record<string, string[]>`（鍵是描述的 kind，值是欄位 id；每個 kind 最多 24 個）。`sanitizeRecipe` 收，格式不對的那一欄丟掉（整筆照收）。
- `RecipeTune` 多 `chars?`、`each?`（1～`RECIPE_MAX_CHARS` 的整數）與 `fields?`（同上的形狀）。玩家勾的欄位只認那個描述有登記的，其餘在組裝時略過。`countOf` 照舊；`charsOf(item, tune)`、`eachOf(item, tune)`、`fieldsOf(item, tune)` 新增。

### 8. 描述與數字分開（`promptData.ts`、`people.ts`、`freeAction.ts`）

- 外殼內建的兩個描述：`pc`（role person、rank 10；主角與夥伴的 `look`，照現在 `profileFor` 的規則：私處只在成人路由而且篩選開著）、`faction`（role faction、rank 10；讀內容 `faction` 的 `FACTION_DESC_FIELDS`；`name` 是勢力的全名）。`Game.prepareKernel` 在功能都裝好之後登記（已經有人登記同一個 kind 就不登記，照 `registerBuiltinData`）。
- 內建的資料種類只留數字與身分：`actor` 拿掉外觀那一行；`cast` 一行改成「id：名字（關係）」（性格、外觀拿掉）。寫正文 `<report>` 的 `people` 只留 id、名字、關係標籤（AI_TASKS 2.8 節）。
- 自己的任務照新的挑法填 `who`（對象放第一個）：judge、narrate、reward 用報告的對象、做的人（不是主角時）、`people`；scene_gate、scene_turn、scene_talk 用場景的對方（照場景的順序）；relate 照舊。

### 9. 每一層的字數（`compose.ts`、`tasks.ts`、`provider.ts`）

- `ComposedPrompt.layers: Array<{ layer: 'system' | 'adult' | 'tail' | 'scene' | 'request'; chars: number; cache: boolean }>`，照請求的順序：一般的 system（含匯入的開頭）、成人的 system、尾巴（輸出格式與 H5）、場景層、其餘（匯入的對話紀錄、本次要求的其餘部分）。字數用 `Array.from().length`，空的那一層不列。
- `AiRequest.meta.layers` 同上；`AttemptLog.layers` 存一份（每一次嘗試都存）。

## 驗收測試

這次派工限定「只做設計」，測試沒有寫成檔。做的代理先照下面的清單寫進 `engine/tests/pending/M7-context-core.test.ts`，確認照預期失敗，再實作；做完搬到 `engine/tests/core/` 與 `engine/tests/shell/`。用 `engine/src/testkit` 的狀態工廠與假的服務商；不要依賴 `engine/data` 的內容（自己登記假的描述與假的任務）。

1. **登錄表**：同一個 kind 登記兩次丟錯；`suggest > max` 丟錯；`byRole` 照 rank 再照 kind。（2200）
2. **欄位的檢查**：`npc` 的 `appearance` 401 字 validate 回錯、400 字沒有；`lines` 7 句回錯；`secret.gate.minSink` 101 回錯；`knows` 的 npc 不是 `npc_` 開頭回錯；含任何字詞的描述都不回錯（不篩選）。（2201）
3. **揭露**：`gateHolds` 旗標缺一個是 false；沉溺不到下限是 false；`filter:no_x` 在篩選關掉 x 時成立。（2202）
4. **meta-schema**：`fieldMeta` 收 `desc`、`suggest`；寫成字串的 `desc` 被 `fieldTableProblems` 擋。（2203）
5. **挑法**：假的 place 描述兩個（rank 10 的 here 回區、rank 20 的回街區）、person 描述一個、faction 描述靠 links：`who` 給 [B, A] 時人的順序是 B、A、再來是看得到的人照距離；`where` 有給時不問 here；勢力照「人的 links → 地點由內到外的 links」，同一個只出一次。（2204）
6. **欄位與截字**：`fields` 沒列的描述 kind 不送；`adult` 欄位一般路由不送；一筆超過 `each` 時從最後一欄整欄拿掉；只剩第一欄時截到最後一個「。」；整類超過 `chars` 拿掉後面整筆。（2205）
7. **一筆一塊**：每一筆一個標籤、沒有外層標籤；名字裡的 `"` 變成 `＂`；描述裡的字原樣（含任何詞）。（2206）
8. **黏著**：同一個任務、同一個場景連續三次，第二次多一個人、第三次少一個人：第三次的塊序列以第二次的序列開頭（只往後加、走了的人還在）；換了街區之後重排；第 13 塊時重排；一筆的字變了位置不動。（2207）
9. **不黏著**：`scene.cache` 沒開的任務每次照固定的順序，不讀也不寫備忘。（2208）
10. **提交**：`preview` 與試跑不改備忘；`runTask` 第一次嘗試送出時寫，自動重試不再寫一次；`Game` 讀檔之後備忘是空的。（2209）
11. **世界書的開關**：預設資料沒寫 `lore` 的任務不問 `ai.lore`；預覽時問而且帶 `off: true`；開著時 `form` 照「提示詞組 → 預設資料 → prose 是 full、其他 brief」；觸發的條目在場景層、不在 system，`<worldbook>` 不存在；第二次請求帶 `keep`；成人常駐關著時不送。（2210）
12. **system 不變**：寫正文的同一個任務，三份請求（有導演意圖／沒有、有身邊的人／沒有、閒話不同、場景層不同）的 `systemParts` 逐字相同；`volatile: ['buzz']` 時 `<buzz>` 在每次的那一層、值空時不送；嚴格模式下 system 段落帶 `when` 卻沒有 `stable` 丟錯。（2211）
13. **共用區塊與說明句**：`shared: ['style']` 的任務在城市常駐之後有 `<style>`；配方有場景層的種類時有說明句，即使這一次場景層是空的。（2212）
14. **user 分段**：有場景層時 `parts` 接起來等於 `content`；黏著的任務只有最後一塊場景標 `cache`；匯入生效時沒有 `parts`、場景層在最後一則 user 的開頭；`joinSystem` 最多 2 個斷點。（2213）
15. **配方的新欄位**：`sanitizeRecipe` 收 `each`、`fields`，壞的那一欄丟掉；`RecipeTune` 的 `chars`、`each`、`fields` 夾在範圍內；玩家勾了沒登記的欄位被略過。（2214）
16. **描述與數字分開**：內建 `cast` 的一行沒有性格與外觀；寫正文 `<report>` 的 `people` 只有 id、名字、關係；場景層不出現好感、親密度、沉溺的數字（假的描述不給數字時）。（2215）
17. **`meta.layers`**：五層的字數加起來等於 system 加上 messages 的字數（加上分隔的空行）；`AttemptLog.layers` 每一次嘗試都有。（2216）
18. **重現**：同一個存檔、同樣的請求順序，兩個 `Game` 組出的請求逐字相同。（2217）

## 完成時回報

- 改了哪些檔；新增的不變式號碼與 dev/invariants.md 的那一節。
- 測試結果：自己的新測試、`npx tsc --noEmit`、`npx vitest run tests/core tests/shell`；跟著改的既有測試逐條列出（為什麼改）。
- 遇到的規格問題、暫定的讀法、和設計書不一致的地方（尤其第 8 項各任務的 `who` 實際怎麼填）。
- 給 M7-context-features、M7-context-data、M7-context-ui 的介面清單（型別與函式的路徑），三張開工時照它。
