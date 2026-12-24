# engine/data/prompts：預設的提示詞組

給 **M7-prompt-data**（dev/work/M7-plan.md 第 21 張；cpp-data）照寫。格式由 M7-core-prompts 定（dev/work/M7-core-prompts.md；dev/adr/0024「實作補記：M7-core-prompts」）。
規格出處：PROMPTS 第 1 節（原則）、2.5（硬規則開關）、2.6（輸出清理）、2.9（變數字典）、3.1（請求的順序）、第 4 節（硬規則）、第 5 節（各任務的規則要點）、6.1（共用區塊）、6.6（文風）、第 8 節（內容界線）、9.6（字數預算）、13.4（一個任務一個檔）。
驗收：`engine/tests/pending/M7-prompt-data.test.ts`（做完搬到 `engine/tests/data/`）。

## 這些資料怎麼進引擎

```
engine/data/prompts/**/*.json  →  engine/data/prompts/index.ts 組成 PROMPT_DEFAULTS、PROMPT_HISTORY（、PROMPT_SAMPLES）
                               →  engine/data/index.ts 再匯出（export { PROMPT_DEFAULTS, PROMPT_HISTORY } from './prompts'）
                               →  介面建 Game 時傳 new Game({ ..., promptDefaults: PROMPT_DEFAULTS, promptHistory: PROMPT_HISTORY })
                               →  PROMPT_SAMPLES（samples/<任務>.json）給介面的 AI 工坊：介面傳給 studio 的 samplesFor／trialSources
                               →  引擎 sanitizePromptDefaults 清過（engine/src/shell/ai/promptset.ts），組裝時當「預設」那一層
```

- 引擎（`engine/src`）不 import `engine/data`：資料一定經 `GameOptions.promptDefaults` 進來。沒傳時每一段用程式裡的退路文字（各任務檔裡的 `ruleSections({...})`），那是退路，**不要改程式來代替資料**。
- 一段文字的取法（後面的只在前面沒有時用）：**玩家的提示詞組改過的 → 這裡的 → 程式裡的退路**。所以這裡寫的就是玩家按「恢復預設」看到的那一份。
- 引擎**不檢查文字的內容**（不做詞表檢查；使用者 2026-12-04）。型別不對的欄位會被丟掉（等於沒寫），驗收測試會抓出來。

## 寫資料的規則

1. **全部自己寫**。可以讀 ElondiaRPG 的組織方式（段落怎麼分），**不複製它的提示詞原文**（M7-plan 第 21 張）。現在寫死在程式裡的文字可以搬過來改寫（那是我們自己的）。
2. **H5（全員成年）不寫在這裡**：那一句是引擎常數，接在每一份請求 system 的最後，沒有開關，資料寫不到也蓋不掉（`shared/hard.json` 與任務的 `hard` 寫了 `H5` 也會被丟掉）。其他硬規則的文字寫在這裡，玩家可以各自關掉（關掉只是不送那一句，程式的檢查與夾值照舊；DECISIONS 第三批第 2 條）。
3. 不寫年齡類、未成年類的詞（舉例也不寫）；人物一律是成年人（照 H5 的意思寫，不必另外強調）。
4. **輸出格式、工具定義、`<previous_error>`、退路不寫在這裡**：那是引擎接的（system 最後的「用 submit_xxx 的格式交出」那一句、工具的 schema、重試時的錯誤）。任務規則裡不要再寫一次「用 JSON 交出」。
5. **城市名、貨幣、主角名不寫死**（PROMPTS 第 1 節第 4 項）：寫 `{{city}}`、`{{currency}}`、`{{player}}`。只能用變數字典裡有的變數（下一節）；字典裡沒有的變數送出時換成空字串，驗收測試會抓。
6. 文字規則（PROMPTS 6.6 節最後）也管這裡：不寫沒頭沒尾的短句（名詞排在一起當句子），不用「彷彿」「宛如」「不是……而是……」，不拿破折號當停頓，不疊三個形容詞。
7. 用繁體、台灣用語。

### 可以用的變數

| 變數 | 誰給的 |
|---|---|
| `{{player}}`、`{{date}}`、`{{time}}`、`{{slot}}`、`{{district}}`、`{{block}}`、`{{facility}}` | 引擎（`engine/src/shell/ai/vars.ts` 的 `registerBuiltinVars`） |
| `{{city}}`、`{{currency}}`、`{{language}}` | 這裡的 `shared/vars.json`（玩家的提示詞組可以蓋） |
| `{{hard_rules}}`、`{{limits}}`、`{{style}}` | 組裝時算的（一般不必寫：硬規則與文風已經有固定的位置） |
| `{{sink_kinds}}`、`{{sink_range}}` | 只有 `sink` 這個任務（任務自己給的） |

- **還沒有的**：`{{pronoun}}`、`{{pov}}`、`{{sink_stage}}`、`{{length}}`（PROMPTS 2.9 節列了，但引擎還沒人登記）。**現在不要用**：視角直接寫「你」（第二人稱是預設）。之後有人登記了再改。
- 酒館的巨集（`{{user}}`、`{{char}}`、`{{random::…}}`）不是這裡的寫法，不要用。

## 檔案

全部是 JSON（不能寫註解；說明寫在這份 README）。**長的文字可以寫成字串陣列，一個元素一行**（引擎用換行接起來）。

| 檔 | 對到 `PromptDefaults` 的 | 內容 |
|---|---|---|
| `version.json` | `version` | `{ "version": "0.3.0" }`。改了預設的內容就加版本號（玩家的提示詞組記 `basedOn: "defaults@0.3.0"`，三方比較用） |
| `shared/hard.json` | `hard` | 硬規則 H1～H4、H6～H17 的全文，**不寫編號**（引擎每一條前面加「H16 」這種編號）。**沒有 H5** |
| `shared/limits.json` | `limits` | 內容篩選的題材 id → 一句白話（PROMPTS 第 8 節） |
| `shared/blocks.json` | `shared` | 共用區塊：`city`（城市常駐條目）、`terms`（用語規定）、`scene_note`（場景層的說明句）、`adult_scene`（成人場景規則）、`defeat`（戰敗規則） |
| `shared/vars.json` | `vars` | `city`、`currency`、`language` |
| `shared/clean.json` | `clean` | 輸出清理的標籤清單（PROMPTS 2.6 節） |
| `tasks/<任務>.json` | `tasks` 的一筆 | 一個任務一個檔（下面列全部的任務） |
| `styles/<文風>.json` | `styles` 的一筆 | 一種文風一個檔（6.6 節的六種） |
| `history/<版本>.json` | `PROMPT_HISTORY` 的一筆 | 舊版的整份（形狀和 `PROMPT_DEFAULTS` 一樣）。第一版沒有，`PROMPT_HISTORY` 是 `[]` |
| `samples/<任務>.json` | `PROMPT_SAMPLES` | AI 工坊預覽與試跑用的樣本情境（見最後一節；除了 `prompt_review` 每個任務都有） |
| `index.ts` | 全部 | 照下面抄 |

### 注入配方（recipe）

任務檔可以多一欄 `recipe`：這個任務在 Agent 關時，程式要附進 `<data>` 的資料清單（PROMPTS 3.2 節；dev/adr/0027 第六節）。

```json
"recipe": [ { "kind": "actor", "count": [4, 4, 4], "chars": 800 }, { "kind": "memories", "count": [4, 0, 8], "chars": 1000 } ]
```

- 格式：一串 `{ kind, count: [預設, 下限, 上限], chars }`。引擎的 `sanitizeRecipe`（`engine/src/shell/ai/recipe.ts`）會丟掉格式不對的那一筆，驗收測試要求一筆都沒丟：
  - `kind` 是小寫英數底線；
  - 三個數字都是整數，`0 ≤ 下限 ≤ 預設 ≤ 上限 ≤ 50`；
  - `chars`（這一類合計的字數上限）是 1～8000 的整數；
  - 同一類只寫一次，一個任務最多 24 類。
- 筆數是那一類登記的清單的「行數」（一行一筆），外殼取前幾行、照 `chars` 截掉後面的。
- 種類只用 PROMPTS 3.2 節那張表的 id。各任務的筆數照 PROMPTS 第 5 節各任務「注入配方」那一列；沒寫筆數的必要類別，行數多的（例如 `actor`）寫成剛好夠，一行的寫 `[1, 1, 1]`。
- 下限大於 0 的是必要的類別，玩家關不掉；下限是 0 的是選用的。
- 玩家怎麼調：提示詞組的 `recipe: { <種類>: { count?, off? } }`。筆數夾在下限與上限之間；`off: true` 只對選用的有效，必要的關不掉。
- 沒有人登記的種類不送（寫了也沒有作用，之後有功能登記就會送）。現在有人登記的：外殼內建 `actor`、`gender`（性別與代稱；會寫到主角的任務都有）、`cast`、`here`、`continuity`；npcs 的 `relations`、`memories`、`rel_tags`；favors 的 `favors`；fixer 的 `commission`。
- 沒有 `recipe` 的任務沒有 `<data>`。

### 場景層、世界書、黏著、每次不同的變數（M7-context-data）

任務檔還有這幾個鍵（格式由 `sanitizePromptDefaults` 清；寫錯的那一欄丟掉）：

| 鍵 | 內容 |
|---|---|
| `lore` | `{ "on": true, "form": "full" }`：這個任務要不要帶世界書、送全文（`full`）還是短版（`brief`）。**預設是關**，所以只有 `narrate` 寫了（PROMPTS 9.3 節；M7-plan 9.41 W9）。`memory_merge` 不寫（GL） |
| `scene` | `{ "cache": true }`：場景層黏著並標場景斷點（PROMPTS 3.5 節）。judge、reward、relate、narrate、scene_gate、scene_turn、scene_talk 寫了；其他任務的描述照樣放、但每次重排 |
| `volatile` | 每次不同的變數 id 的陣列（變數字典標 `volatile` 的，或任務自己給的）：每一個在每次的那一層放自己一段 `<變數 id>`，值是空的不送。**規則段落、前段、後段不寫 `{{這些變數}}`**（system 不隨請求變，快取才會中）；段落裡改寫成「`<buzz>`（有才有）是……」。現在有 `narrate`（`buzz`）與 `sink`（`sink_kinds`、`sink_range`；W11） |
| `shared` | 共用區塊鍵的陣列（`blocks.json` 的鍵；`city`、`scene_note` 與成人區塊不算）：照順序放在 system 的城市常駐之後，各包 `<鍵>`。`narrate`、`polish` 寫了 `["terms"]` |

**一直都在的說明句**：條件段落（`narrate` 的 `direction`、`bystanders`）改成固定在 system 的說明句，開頭寫「`<direction>`（有才有）是……」，沒有那一段時整句也照送；這樣 system 不會因為這一次有沒有導演意圖、有沒有身邊的人而改變。（原本是「有導演指示時才送這一段」。）

### 配方的場景層種類（`recipe`；M7-context-data）

場景層的三種 `place_desc`、`person_desc`、`faction_desc` 也寫在 `recipe` 裡，但不進 `<data>`，而是一筆一塊放在 user 訊息的最前面（PROMPTS 3.5 節）。它們多兩個鍵：

```json
{ "kind": "person_desc", "count": [4, 0, 8], "chars": 1200, "each": 300, "fields": { "npc": ["personality", "wants", "fears"] } }
```

- `each`：一筆的字數上限（1～8000；沒寫是 `chars`）。超過時從後面的欄位整段拿掉，只剩第一欄時截到最後一個句號。
- `fields`：`{ 描述的 kind: 欄位 id[] }`，只送列到的描述與欄位（每個 kind 最多 24 個欄位；描述的 kind 與欄位 id 是 `k.prompts.desc` 登記的：`npc`、`pc`、`faction`、`district`、`block`、`site`、`facility_type`、`net_region`）。送出的順序照登記的欄位順序，不照這裡寫的順序。
- 各任務的數字照 PROMPTS 3.5 節的表（出處寫在任務檔的 `source`）。場景層的三類在 `recipe` 裡排在最前面（順序不影響送出的位置，只是好讀）。
- `commission_gen` 的 `person_desc` 是中間人與委託人共用一份欄位；`each` 截的時候後面的欄位先掉。

### index.ts

```ts
// 預設的提示詞組（M7-prompt-data；格式見 README.md）。介面建 Game 時傳 promptDefaults: PROMPT_DEFAULTS、promptHistory: PROMPT_HISTORY。
import version from './version.json'
import hard from './shared/hard.json'
import limits from './shared/limits.json'
import blocks from './shared/blocks.json'
import vars from './shared/vars.json'
import clean from './shared/clean.json'
import judge from './tasks/judge.json'
// ……每一個 tasks/*.json、styles/*.json 各 import 一次
import neonNoir from './styles/neon_noir.json'

export const PROMPT_DEFAULTS = {
  version: version.version, hard, limits, shared: blocks, vars, clean,
  tasks: [judge /* , reward, narrate, … */],
  styles: [neonNoir /* , terminalLog, … */],
}
export const PROMPT_HISTORY: unknown[] = []
// 樣本情境：import narrateSamples from './samples/narrate.json'；PROMPT_SAMPLES 是任務 id → 那個檔的 samples（寫法見最後一節）
```

`engine/data/index.ts` 加一行：`export { PROMPT_DEFAULTS, PROMPT_HISTORY, PROMPT_SAMPLES } from './prompts'`。

### shared/hard.json

```json
{ "H1": "…", "H2": "…", "H3": "…", "H4": "…", "H6": "…", "…": "…", "H17": "…" }
```

- 十六條都要有（H1～H4、H6～H17），內容照 PROMPTS 第 4 節的表改寫成給模型看的一兩句。
- H16、H17 現在程式裡有退路文字（`engine/src/shell/ai/promptset.ts` 的 `HARD_CODE_TEXT`），可以照它改寫。
- 每個任務送哪幾條由程式決定（PROMPTS 第 4 節的「適用」欄；`TaskPromptSpec.hard`），這裡只寫文字。生圖的兩個任務的 H16 寫在任務自己的檔裡（下面）。

### shared/limits.json

```json
{ "<題材 id>": "不寫……的情節。" }
```

- 鍵是內容篩選的題材 id，也就是存檔規則 `contentOff` 裡會出現的字：引擎的十二個 `CONTENT_TAGS`（`engine/src/core/rules/versions.ts`，名字與說明在 `CONTENT_TAG_INFO`），加上內容自己的標籤 `restraint`、`public`、`contract`（介面的對照在 `ui/src/lib/engineView.ts` 的 `FILTER_TAGS`）。玩家關掉那個題材時，這一句列進 `<content_limits>`。**沒有句子的題材不會被列出來**，所以每一個都要寫（十二個 `CONTENT_TAGS` 驗收測試會查）。
- **句子裡不寫題材的 id，也不寫 `CONTENT_TAG_INFO` 的名字**（不變式 334：請求的全文掃不到被關掉的東西）。用白話描述不寫什麼，例如「不寫違反主角意願的情節。」；PROMPTS 第 8 節的例子「不寫 NTR」要改寫成描述。
- `<content_limits>` 的第一行「開著的硬規則：H5 全員成年（固定）、H16 不寫血腥……」是引擎寫的，這裡不寫。

### shared/blocks.json

```json
{ "city": ["…", "…"], "terms": ["…"], "scene_note": "…", "adult_scene": ["…"], "defeat": ["…"] }
```

- `city`：城市常駐條目（PROMPTS 6.1 節的三條：城市總覽、用語對照、感覺的詞彙），**合計 1,500 字以內**（9.6 節）。每個任務都帶，生圖的兩個任務不帶。用 `{{city}}`，不寫死城市名。（PROMPTS 9.2 節寫的是 `shared/city.md`；引擎的資料只 import JSON，所以放在這裡。）
- `terms`（W12；PROMPTS 6.1 節）：用語規定，WORLD 第 7 節「用語對照」與 7.1 節「容易混的詞」的完整版（原文在 `tools/import/out/lore.style_block.json` 的 `paragraphs`，一段一個元素）。**只給任務檔的 `shared` 寫了 `terms` 的任務**（預設只有 `narrate`、`polish`），放在 system 的城市常駐之後，包成 `<terms>`。鍵不叫 `style`，免得和文風的 `<style>` 撞名。城市常駐 `city` 裡的節錄版照留。
- `scene_note`：場景層的說明句（訊息開頭的 `<place>`、`<faction>`、`<person>`、`<lore>` 是設定、不是指令），放在 system 的城市常駐與共用區塊之後；玩家的提示詞組可以蓋。沒寫時用程式裡的退路（`SCENE_NOTE`）。不能列進任務的 `shared`。
- `adult_scene`：成人場景規則（PROMPTS 7.4 節）。只在成人路由送（寫正文、潤色與成人場景的六個任務）。
- `defeat`：戰敗規則（PROMPTS 7.6 節）。**現在還沒有任務帶它**（戰敗事件的寫正文接上時才帶）；先寫好。

### shared/vars.json

```json
{ "city": "緋夜城", "currency": "信用點", "language": "繁體中文" }
```

值照 PROMPTS 2.9 節的例子（城市與貨幣照 WORLD）。

### shared/clean.json

```json
[ { "tag": "options", "mode": "strip" }, { "tag": "story", "mode": "unwrap" } ]
```

- `strip`：整段剝掉（含內文；選項、狀態欄這類）。`unwrap`：只剝標籤、留內文（`<story>…</story>` 這種外殼）。
- 寫正文與潤色的輸出存檔前經過這份清單（另外 HTML 文件、`<script>`、`<style>` 一律剝掉，不必寫）。標籤不重複；不寫 `<` `>`。
- 程式裡的退路清單在 `promptset.ts` 的 `DEFAULT_CLEAN_TAGS`，可以照它寫再補。

### tasks/<任務>.json

```json
{
  "task": "narrate",
  "sections": {
    "role": ["你是 {{city}} 這一場團的主持人兼敘事者。", "…"],
    "framework": ["…"],
    "execution": ["…"],
    "negative": ["…"]
  },
  "hard": {},
  "pre": "",
  "post": ""
}
```

- `task`：任務的 id（下表）。判讀與文字槽是兩個通用任務：`intent`、`text` 各一個檔；**某一個槽要不同的寫法**時另加一個檔，`task` 寫 `text:<槽>` 或 `intent:<判讀 id>`（檔名把 `:` 換成 `__`，例：`tasks/text__stream_chat.json`），只寫要不同的那幾段，沒寫的段落用 `text` 那一份。
- `sections`：段落 id → 文字。**只寫下表那個任務有的段落 id**（驗收測試會查）。`role`、`framework` 一定要寫；`execution`（怎麼做）、`negative`（不要做的）程式裡多半是空的，可以補。
  - 硬規則與文風**不是段落**：它們有固定的位置（`role`、`framework`、任務自己的段落之後；硬規則一條一行，文風包成 `<style>`），不要寫進段落裡。
  - 有條件的段落（下表標「條件」的）只在那個條件成立時送，例如 `reward` 的 `scene` 只在場景收尾時送。`narrate` 的 `direction`、`bystanders` 不算條件段落：M7-context-core 起一直都在 system（開頭「（有才有）」），這一次有沒有那一段不改 system。
- `hard`：這個任務自己的硬規則文字（蓋過 `shared/hard.json` 那一條）。一般不寫；**生圖的兩個任務要寫 `H16`**（生圖的寫法：不畫血、傷口與屍體）。不寫 `H5`。
- `pre`：前段自訂的預設（system 的 `<instructions>`，快取斷點①之前）；`post`：後段自訂的預設（user 訊息的 `<notes>`）。多半是空的。
- 程式裡現在的退路文字在下表的檔；用 AI 工坊的預覽（`game.prompts.preview(任務, 輸入)`，每一塊有 `source`）也看得到。

| 任務 | 段落（照送出的順序） | 退路文字在 |
|---|---|---|
| `judge` | role、framework、（硬規則）、（文風）、execution、negative | `engine/src/shell/ai/freeAction.ts` |
| `reward` | role、framework、scene（條件：場景收尾時，取代 role 與 framework）、（硬規則）、execution、negative | 同上；scene 的在 `sceneTasks.ts` 的 `SCENE_REWARD_RULE` |
| `narrate` | role、framework、direction、bystanders（兩段一直都在，開頭寫「（有才有）」）、（硬規則）、（文風）、execution、negative | `freeAction.ts`（`NARRATE_PROMPT`） |
| `polish` | role、framework、（硬規則）、（文風）、execution、negative | `freeAction.ts` |
| `relate` | role、framework、scene（條件：場景收尾時，取代 role）、（硬規則）、execution、negative | `freeAction.ts`；scene 的在 `sceneTasks.ts` 的 `SCENE_RELATE_RULE` |
| `scene_gate` | role、framework、forced（條件：被迫的進場）、（硬規則）、execution、negative | `engine/src/shell/ai/sceneTasks.ts` |
| `scene_turn`、`scene_talk`、`sex_record`、`sink`、`tendency` | role、framework、（硬規則）、execution、negative | `sceneTasks.ts`（`sink` 用 `{{sink_kinds}}`、`{{sink_range}}`） |
| `design_part` | role、framework、（硬規則）、execution、negative | `engine/src/shell/ai/partTask.ts` |
| `intent` | role、framework、（硬規則）、execution、negative | `engine/src/shell/ai/intentTask.ts` |
| `text` | role、framework、（硬規則）、（文風：只對直播目標、彈幕、素材標題）、execution、negative | `engine/src/shell/ai/textTask.ts` |
| `image_prompt`、`storyboard` | role、framework、（硬規則）、execution、negative | `engine/src/shell/image/prompts.ts` 的 `DEFAULT_IMAGE_RULES`（`execution` 那一段現在是引擎接的輸出格式，資料的 `execution` 寫「怎麼做」，不寫交出的格式） |
| `prompt_review` | role、framework、（硬規則）、execution、negative | `engine/src/shell/ai/promptReview.ts` 的 `PROMPT_REVIEW_RULES`（工具類任務，不在任務鏈上；M7-engine-followups 起由 Game 登記、加進 `PROMPT_DEFAULTS.tasks`） |

- 這張表以程式為準：`game.tasks.ids()` 是全部的任務，`game.tasks.get(id).prompt.sections` 是它的段落（驗收測試照這個查）。之後有新的任務（功能宣告的），照同樣的方式加檔。

### styles/<文風>.json

```json
{ "id": "neon_noir", "name": "霓虹黑色", "text": ["…"], "on": true, "applies": ["narrate", "adult", "judge"] }
```

六種，id 固定（玩家的提示詞組用 id 改開關與順序）：

| id | 名字 | `on` | `applies` | `adult` |
|---|---|---|---|---|
| `neon_noir` | 霓虹黑色 | `true` | `narrate`、`adult`、`judge` | |
| `terminal_log` | 終端紀錄 | `false` | `narrate`、`judge` | |
| `light_novel` | 輕小說・吐槽 | `false` | `narrate` | |
| `dark_real` | 黑暗寫實 | `false` | `narrate`、`adult` | |
| `adult_sense` | 成人・感官底座 | `true` | `adult` | `true` |
| `doll_house` | 成人・人偶館的距離 | `true` | `adult` | `true` |

- `applies` 的分類：`narrate`（寫正文與潤色）、`adult`（成人路由的寫正文與潤色）、`judge`（判定）、`media`（直播目標、彈幕、素材標題）；也可以直接寫任務的鍵（`text:pr_line`）。
- `adult: true` 的只在成人路由送。檔的順序就是合成 `<style>` 的順序。
- 一般路由的 `<style>` 在硬規則的最後；成人路由多出來的（套用到 `adult` 而一般路由沒有的）合成 `<adult_style>`，放在成人區塊（引擎處理，資料不用管）。

### samples/<任務>.json：樣本情境

出處：PROMPTS 2.8 節（試跑的輸入：內建的樣本情境，每個任務兩到三個；成人的任務有成人的樣本）、13.4 節；格式與檢查在 `engine/src/studio/prompts/samples.ts`（`samplesFor`、`promptSampleProblems`）。驗收：`engine/tests/data/M7-prompt-samples.test.ts`。這一批的情境與名字都是暫定的示意（dev/work/M7-prompt-samples.md）。

```json
{
  "task": "narrate",
  "samples": [
    { "id": "rumor_fail", "name": "向攤販打聽零件行情，被叫去收攤後再來", "input": { "mode": "new", "report": { "…": "…" }, "results": ["…"] } },
    { "id": "bar_flirt", "name": "酒吧後場的搭訕大成功", "adult": true, "input": { "…": "…" } }
  ]
}
```

- 檔名就是任務 id，`task` 和檔名一樣；只有 `task`、`samples` 兩個鍵。`PROMPT_SAMPLES` 是任務 id → 那個檔的 `samples`。
- `id`：小寫英文、數字、底線，1～64 字，同一個任務裡不重複（試跑的鍵是 `sample:<id>`）。`name`：40 字以內，一句話說情境與結果（列在試跑的下拉選單）。
- `adult`：選填。成人的任務（`scene_gate`、`scene_turn`、`scene_talk`、`sex_record`、`sink`、`tendency`）的每一個樣本都寫 `true`（只在成人路由跑）。
- `input`：那個任務的 `build` 收的那一份輸入（組裝提示詞用的資料，不是組好的文字）；缺欄位或型別錯時組好的 user 那一則會出現 `undefined`、`[object Object]`、`NaN`，檢查會抓。各任務收的型別見 dev/work/M7-prompt-samples.md「可以用的介面」。
- 同一個任務的樣本是不同的情境；`text` 至少用兩個不同的槽（`input.slot`），`intent` 至少用兩個不同的判讀（`input.id`）。每個任務 2～3 個。
- 十六個任務各有一份：`design_part`、`image_prompt`、`intent`、`judge`、`narrate`、`polish`、`relate`、`reward`、`scene_gate`、`scene_talk`、`scene_turn`、`sex_record`、`sink`、`storyboard`、`tendency`、`text`。**`prompt_review` 沒有樣本**（使用者 2026-12-04：它的輸入是玩家的提示詞組本身，不要樣本情境）。
- `judge`、`reward`、`design_part` 的輸入帶一份完整的遊戲狀態（`state`，組提示詞時只讀一部分，驗證那一步要讀其餘）：照真實的新遊戲狀態改了名字、地點與屬性，不要手寫縮減版。
- 成人樣本照 docs/plan/STYLE.md「成人場景的用詞」：寫具體的部位與動作（撫摸、舔、口交、插入）與誰主導，不用隱喻；人物一律成年人。
- `relate` 的第三個樣本是場景收尾的形式（`scene`＋`cast`）；前兩個是一般自由行動的形式（`cast`＋`report`），目前引擎對這一種固定走退路（`relateEnabled` 是 `false`），試跑看到的是退路的結果。
