# 欄位表的格式

欄位表告訴**世界編輯器**一種內容長什麼樣：表單上有哪些欄、叫什麼、用什麼元件、哪些必填、引用哪個種類。

- 一個種類一個檔：`engine/data/schemas/<kind>.json`（cpp-data 寫），再加進 `engine/data/schemas/index.ts` 的 `FIELD_TABLES`。
- 格式本身（這一頁與 `field-table.schema.json`）歸 cpp-architect。
- **`validate` 照舊是唯一的真相。** 遊戲載入時不讀欄位表。欄位表和 `validate` 不一致時，一致性測試（`engine/tests/data/schemas.test.ts`）會紅。
- 檢查與表單的程式在 `engine/src/studio/schema/`：`fieldTableProblems`、`checkEntry`、`blankEntry`、`formModel`。
- 設計依據：dev/adr/0024 D1、D3 與文末「實作補記：M7-core-schema」「實作補記：M7-schema-fix」「實作補記：M7-names」；DATA 1.3；UI 15.2。

## 關鍵字（JSON Schema 2020-12 的子集，其餘一律是錯誤）

| 關鍵字 | 怎麼用 |
|---|---|
| `type` | `string`、`number`、`integer`、`boolean`、`object`、`array`、`null`，或這些組成的陣列（例 `["integer", "null"]`）。`null` 是「寫了 null」，和沒寫不同（例：住處的 `buy` 寫 null 是不賣） |
| `enum`、`const` | 值的清單；只能放字串、數字、布林、`null`（可以是 null 的欄位用 `enum` 時，`type` 與 `enum` 都要列 null） |
| `minimum`、`maximum`、`exclusiveMinimum`、`exclusiveMaximum`、`minLength`、`maxLength`、`pattern` | 範圍與格式；`exclusive…` 是嚴格的（不含等號，數字寫法：「大於 0」是 `"exclusiveMinimum": 0`），和同一邊的 `minimum`、`maximum` 只寫一個；`pattern` 是 JavaScript 的正規式，比對字串的任一處（要整串比就寫 `^…$`） |
| `items`、`minItems`、`maxItems` | 陣列的一筆、筆數 |
| `properties`、`required`、`additionalProperties` | 物件。`additionalProperties` 沒寫＝**多的鍵照收**；`false`＝不收；一個欄位表＝自己取名的鍵（地圖、計數器） |
| `oneOf` | 只用來分「這一格可以是 A 或 B」；剛好一支合格才算。有好幾個種類時，每一支用 `const` 的 `kind`、或各自必填的鍵分開，並寫 `additionalProperties: false` |
| `$ref` | 只能指 `#/$defs/<名>`，或三個共用的 `cpp:effects`、`cpp:requires`、`cpp:text`；旁邊可以再寫別的關鍵字（兩邊都要過），`x-cpp` 合起來、寫在旁邊的優先 |
| `$defs` | 只能放在最外層 |
| `description`、`default`、`examples` | 說明、預設值（`blankEntry` 用）、例子（照欄位表要合格） |

## 最外層

```json
{
  "kind": "vehicle",
  "x-cpp": { "category": "items", "group": "構裝與快駭", "label": "載具", "edit": "form", "prefix": "vh_", "order": 90 },
  "type": "object",
  "properties": { "id": { "type": "string", "pattern": "^vh_[a-z0-9_.:-]{0,77}$" }, "…": {} },
  "required": ["id", "…"],
  "examples": [ { "最小的": "只寫必填的" }, { "完整的": "每一個欄位都寫到" } ]
}
```

- `kind`：和檔名一樣，也要是引擎真的有的種類。
- `x-cpp`（種類）：
  - `category`：`world`、`net`、`people`、`items`、`skills`、`enemies`、`events`、`quests`、`media`、`guides`（UI 15.2.2 的十類）、`rules`（規則表）、`system`（不給玩家看的）。
  - `group`：UI 15.2.2 那一列的名字。`label`：種類的中文名。`order`：同一類裡的順序。
  - `edit`：`form`（表單，也能切 JSON）、`json`、`readonly`、`hidden`。只有 `form` 產生表單模型。
  - `prefix`：id 的前綴（例子的 id 要照它）；沒有固定前綴的不寫。`title`：清單上顯示哪一欄，預設 `name`（沒有 `name` 欄位時，那一筆寫了 `name` 就顯示它，否則是 `id`）。
  - `tier`：`common`（編輯器平常就列）或 `advanced`（收進「進階」；規則表全部是）。每一張都要寫。
  - `layout`：最外層的欄位哪些常用、其餘怎麼分組，見下面「分層」。
- `properties` 一定有 `id`（字串、必填）。

## 名稱（M7-names）

- **每一種內容都可以寫 `name`**（不空的文字）。核心的內容載入統一收：格式由核心查；功能的 `validate` 看得到 `name` 的值，但不把它當成多的鍵（最外層不收多鍵的規則表、`npc_life` 也收）。`validate` 這一層 `name` 是選填（`quest` 的名稱是 `title`）。
- 欄位表的名稱欄位：`name`（`quest` 是 `title`），列在 `required`，`x-cpp.label` 寫「名稱」（已經有的照原本的叫法）；`validate` 不擋沒寫的種類，那一格寫 `x-cpp.editorRequired: true`（見下表）。
- 世界編輯器（`engine/src/studio/world`）：名稱那一格（`nameKeyOf`：欄位表有 `name` 就是 `name`，沒有就看 `x-cpp.title`，指 `id` 的不算）沒寫或是空白，檢查報一條**提醒**（warning），不算錯、不擋存。清單的顯示名沒有名稱時照舊是 `id`。

## 欄位的 `x-cpp`

| 鍵 | 意思 |
|---|---|
| `label`、`help` | 表單上的名字與一句說明 |
| `widget` | `text`、`longtext`、`number`、`enum`、`ref`、`list`、`effects`、`requires`、`json`、`color`、`tags`、`toggle`（布林）、`group`（有 `properties` 的物件）。沒寫照格式推（型別先拿掉 `null`；有 `null` 的表單另外標「可以清成 null」）：`cpp:effects`→effects、`cpp:requires`→requires、`cpp:text`→longtext、有 `ref` 的陣列→list、字串的陣列→tags、有 `ref`→ref、`enum`→enum、`oneOf` 或多種型別→json、布林→toggle、數字→number、字串→text、有 `properties` 的物件→group、只有 `null`→json |
| `ref` | 值是哪一個（或哪幾個）種類的 id；一致性測試會查這些種類存在 |
| `labels` | `enum` 每個值的中文名（鍵要在 `enum` 裡）；內建的每一個值都要有名字，`true`／`false`／`null` 沒寫就是 是／否／沒有（v0.1.9 E2d） |
| `readonly` | 唯讀（Q3 的 (a)：規則表裡的數字欄）。底下的欄位跟著唯讀 |
| `lenient` | `validate` 其實沒有擋、編輯器只提醒的欄位：**寫原因**。一致性測試的 (d)、(e)、(g)、(h) 略過它與它底下的每一格 |
| `editorRequired` | 布林。**只在編輯器要求必填**：這一欄列在同一格的 `required`（表單標必填），但 `validate` 不擋沒寫的（遊戲照樣收）。一致性測試的 (d) 拿掉它時不和 `validate` 比（(e)、(g)、(h) 照跑）；`checkEntry` 沒寫它不算錯，給了 `CheckOptions.soft` 就放進去，世界編輯器報成提醒。只寫在物件的欄位上，而且那一欄要列在 `required`。用在每一種內容的名稱（M7-names）；`validate` 本來就擋的欄位不用寫 |
| `dialect` | 用 `cpp:effects` 一定要寫 `event` 或 `battle`；用 `cpp:requires` 一定要寫 `story` 或 `condition` |
| `order` | 表單上的順序（小的在前；沒寫的照宣告的順序排在後面） |
| `requiredWhen` | **條件必填**：同一個物件裡別的欄位符合條件時，這一欄要寫；不成立時照選填。這一欄不再列在 `required`（見下面「條件」） |
| `onlyWhen` | **只在條件成立時寫**：不成立時寫了算錯，表單把它藏起來。「只在 X 時寫、那時必填」就兩個都寫同一個條件 |
| `layout` | 這一格物件底下的欄位哪些常用、其餘怎麼分組（只寫在有 `properties` 的那一格），見下面「分層」 |
| `keys` | 名字對到一個值的物件（`additionalProperties` 是一格；例：基本功、行情）的名字怎麼來：`{ "ref": "skill" }` 是那一種內容的 id，`{ "labels": { "food": "食物" } }` 是固定的幾個名字。只給表單選名字、寫中文（`FormField.map`），不多擋；不寫就自己打名字（v0.1.9 E2b）。值是什麼看名字的（事件的 `where`）再寫 `values`：`{ "block": { "ref": "block" }, "layer": { "extra": { "meat": "現實" } } }`（v0.1.9 E2d） |
| `extra` | 配 `ref`：不在內容裡也可以寫的值與名字（`{ "none": "沒有勢力" }`）；選單列得出來，「用在哪」不算查不到（v0.1.9 E2c）。不配 `ref`、寫在寫字的格子（清單寫在 `items`）：沒有固定清單的字裡，已知的那幾個與名字；沒列的字照收、照原字顯示，不算查不到（v0.1.9 E2d） |
| `cond` | 這一格是條件，表單先選種類再填格子（`FormField.cond`；讀寫用 `readConds`、`addCond`、`putCond`、`dropCond`、`joinConds`、`flipCond`，種類用 `condKinds`）：`one` 一個條件、`list` 一串、`either` 一個或一串，`flags` 另收 `{ flags, flags_any, flags_none }`，`gate`（親密度門檻）再多收字串 `relation_event`。用 `cpp:requires` 的不寫，照 `dialect`（v0.1.9 E2c） |
| `check` | 這一格是檢定，表單給基本功、屬性、難度三格（`FormField.check`；讀寫用 `readCheck`、`writeCheck`）：`tuple` 是 `[基本功, 屬性, 難度]`、`[基本功, 難度]`（要配 `type: array`），`object` 是 `{ skill, attr, dc, … }`（要有這三個欄位） |
| `late` | `true`，要配 `lenient`：`validate` 沒擋，但是內容全部載入之後還會查、寫錯那一筆進不了遊戲；表單不標「只提醒」 |
| `desc` | 布林。**描述欄位**（給 AI 的事實；DATA 1.4 節、dev/adr/0036、M7-context-core）：世界編輯器放在「描述（給 AI 看的）」一組。欄位表標的描述欄位要和程式登記的描述欄位（`k.prompts.desc` 的 `fields`）一樣，一致性測試比對（M7-context-features） |
| `suggest` | 正整數。**建議字數**：世界編輯器顯示字數，超過時提醒、不擋（list 的是每一句的字數）。描述欄位的**上限**也只提醒（M7-plan 9.41 W10）：數字以程式登記的 `DescField.max` 為準（`NPC_DESC_FIELDS`、`FACTION_DESC_FIELDS`、`GamePrompts.describers()`），編輯器照它提醒。JSON Schema 的 `maxLength` 寫**硬上限** 4,000（`DESC_HARD_MAX`；list 寫在 `items.maxLength`，不寫 `maxItems`）：超過才算載入錯誤，而且只丟那一欄 |
| `listSuggest` | 正整數。**陣列的描述欄位**（台詞、認識的人）的**建議筆數**：世界編輯器顯示「N／建議 K 句」，超過時提醒、不擋（M7-engine-followups-6）。要和程式登記的 `DescField.list.suggest` 一樣，一致性測試比對；句數的上限只在程式登記（`DescField.list.max`），欄位表不寫 `maxItems`。不是陣列的欄位不寫 |

## 分層（`layout`；v0.1.9 E2a）

```json
"layout": {
  "common": ["title", "kind", "text", "at", "requires"],
  "more": [
    { "label": "現實戰鬥", "when": { "kind": ["combat"] }, "keys": ["combat"] },
    { "label": "條件與期限", "keys": ["allies", "deadline", "wait_for"] }
  ]
}
```

- 每一個欄位剛好出現一次；`required` 的在 `common`（`id`、`uid` 自動產生，收在「編號」）。超過 10 個欄位的物件一定要分，`common` 最多 10 格（必填更多的照必填）；欄位少的不寫，全部都是常用。
- 組名寫給玩家看的短中文。`when` 的寫法同下面的「條件」，看同一個物件的兄弟欄位：成立時那一組和常用的一起攤開。**只管顯示**：不成立時寫了不算錯，寫過的照樣看得到。
- 讀它的程式：`FormModel.layout`、`FormField.layout`，交給 `splitFields(fields, layout, 目前的值)`，回傳現在攤開的 `shown` 與收著的 `more`。

## 條件（`requiredWhen`、`onlyWhen`）

互斥或看種類才必填的欄位（例：`net_region` 的 `sink` 只給沉溺區、`auction_lot` 每種 `kind` 各有必填）用這兩個鍵，不用 `oneOf` 拆整筆（拆了表單只能畫成 json）。

```json
"sink":   { "type": "object", "…": "…", "x-cpp": { "label": "沉溺", "requiredWhen": { "pressure": ["sink"] }, "onlyWhen": { "pressure": ["sink"] } } },
"item":   { "type": "string", "x-cpp": { "label": "物品", "requiredWhen": [{ "kind": ["art"] }, { "kind": ["secret"], "effects": "absent" }] } },
"wage":   { "type": "integer", "x-cpp": { "label": "時薪", "requiredWhen": { "modes": "absent", "wage_formula": "absent" } } }
```

- 一個條件是物件：鍵是**同一個物件裡的別的欄位**（同一格 `properties` 裡的兄弟；不能看自己、不能看上一層），值是：
  - 值的陣列：那一欄有寫，而且是其中一個（可以放 `null`，表示寫了 null）；
  - `"absent"`：那一欄沒寫；`"present"`：那一欄有寫（任何值，含 null）。
  - 一個條件裡的每一項都成立才算（且）。寫成條件的陣列時，其中一個成立就算（或）。
- 只寫在物件的欄位上（`properties` 底下那一格），不寫在 `$defs`、`items`、`oneOf` 的分支。
- `checkEntry` 照條件查：條件成立沒寫是「…時，要填「…」」；`onlyWhen` 不成立卻寫了是「只有…時才寫這一格」。
- 表單模型帶著原樣的條件（`requiredWhen`、`onlyWhen`，都包成陣列；介面用 `whenHolds(條件, 同一個物件)` 照目前填的值算）與一句 `whenText`（例：「只在「壓力條」是 沉溺（sink）時寫，那時必填。」）。
- `blankEntry` 補條件成立的條件必填、拿掉條件不成立的 `onlyWhen` 欄位。

## 三個共用的 `$ref`（只查寫法；種類查不查得到是 `validate` 的事）

- `cpp:text`：給玩家看的一段文字，不能是空白。
- `cpp:effects`：效果的陣列。`event`（事件、任務、委託：`["種類", 參數…]` 或 `{ "kind": … }`；種類讀 `k.effects.kinds()`）；`battle`（戰鬥：`{ "op": … }`；種類讀 `k.battle.effectIds()`）。
- `cpp:requires`：條件。`story`（事件與任務線的鍵值物件：`flags`、`counters`、`rep`……）；`condition`（`{ "kind": … }`，`all`、`any`、`not` 帶 `of`；種類讀 `k.conditions.kinds()`）。

## 例子（至少兩筆）

- `examples[0]` 是**最小的**：最外層只寫 `required` 的鍵，加上條件成立的條件必填（例：`auction_lot` 的最小例子是 `kind: part`，就要寫 `part`）。
- `examples[1]` 起是**完整的**，可以有好幾筆：**合起來**每一格的每一個欄位都至少寫到一次（同一格出現好幾次、在好幾筆裡時合起來算）；陣列那一格至少有一次寫了一筆；`additionalProperties` 是欄位表的至少有一次寫了一個自己取名的鍵；`oneOf` 只看選到的那一支；`cpp:*` 不往下看。互斥的欄位（例：沉溺區的 `sink` 與追蹤度的區的 `pursuit`）分在不同筆。
- 有條件的欄位另外要（所有的例子合起來，含第一筆）：`requiredWhen` 的欄位至少有一筆在條件成立時寫了它；`onlyWhen` 的欄位至少有一筆條件不成立。這樣一致性測試的 (d)、(h) 才驗得到。
- 每一筆都要照欄位表合格、都要通過 `validate`；id 照 `prefix`。路徑寫成 `examples[2].sink.lock`。

## 欄位表本身的檢查（`fieldTableProblems`）

meta-schema 之外：`$ref` 指得到、不繞圈、`$defs` 每一個都有人用；`editorRequired` 只寫在物件的欄位上、那一欄列在 `required`；`required` 不重複、都在 `properties`；`minimum` 不比 `maximum` 大、嚴格的上下限湊得出值；`pattern` 編得過；`enum` 不重複、型別對；`labels` 的鍵在 `enum` 裡；`widget` 和格式對得上；`default` 與欄位的 `examples` 合格；`dialect` 該寫的有寫；`title` 是一個欄位；`requiredWhen`、`onlyWhen` 只寫在物件的欄位上、條件不是空的、看的是兄弟不是自己、條件裡的值那一欄收得下、條件必填的不再列在 `required`；最外層的例子照上一節。

## 一致性測試（`engine/tests/data/schemas.test.ts`；失敗寫「種類（步驟）欄位：原因」）

- (a) 每一個種類都有欄位表，或還在檔頭的 `PENDING`。寫好一張就從 `PENDING` 刪掉；**只能減**（原始清單在 `engine/src/testkit/schemas.ts` 的 `PENDING_BASELINE`）。
- (b) 欄位表合格、`kind` 和檔名一樣、`x-cpp.ref` 的種類存在。
- (c) `examples` 每一筆都通過 `validate`。
- (d)、(e)、(g)、(h) 拿**每一筆例子**變形（同一格同一個欄位只報第一次）：
- (d) 每次拿掉一個 `required`、或條件成立時拿掉一個條件必填（`requiredWhen`）的欄位，`validate` 要擋（`x-cpp.editorRequired` 的欄位不比）。
- (e) 每一個 `enum` 換成清單外的值，`validate` 要擋。
- (g) `additionalProperties: false` 的物件多一個鍵，`validate` 要擋。
- (h) 只在條件成立時寫（`onlyWhen`）的欄位，在條件不成立的那一筆多寫它（值拿例子裡別處寫的），`validate` 要擋。
- (f) `engine/data` 裡那個種類的每一筆都通過 `checkEntry`（欄位表不能比真的資料還嚴）。
- (d)、(e)、(g)、(h) 沒擋時：`validate` 真的應該擋，就開 bug 給功能；不該擋，就拿掉那條限制（或那個條件），或寫 `x-cpp.lenient` 說明原因。

## 寫法的建議

- `validate` 多鍵照收（只警告舊欄位）的，最外層不要寫 `additionalProperties: false`。
- 有好幾種寫法的（任務的開頭、被動效果），用 `oneOf`；表單畫成 json，即時檢查照選到的那一支。表單要一格一格畫的（任務點、選項），寫成平的一格、列出全部的鍵。
- 載入時只查格式、`ready` 才查引用或內容的欄位（地點、效果的種類），寫 `lenient`。

## 參數表（效果與條件的一種一張；M7-engine-followups 第 5 項）

欄位表描述一種**內容**；參數表描述一種**效果或條件**的參數，給世界編輯器的子編輯器（效果的列表、條件的樹）畫表單。

- 一種一個檔：`engine/data/schemas/params/<of>/<kind>.json`，`of` 是 `effect`（事件、任務、委託的效果，`k.effects`）、`battle`（戰鬥的效果，`k.battle`，鍵是 `op`）、`condition`（條件，`k.conditions`）、`outcome`（只有事件與戰敗事件的選項結果能寫的指示：開戰、接事件、開活動；`features/director` 自己管，`outcomeKinds` 把它們和 `effect` 併成一份清單）；再加進 `engine/data/schemas/params/index.ts` 的 `PARAM_TABLES`（cpp-data 寫，工單 dev/work/M7-data-params.md）。
- **validate 照舊是唯一的真相**（效果的 `validate`、條件的 `validate`、戰鬥效果的 `problems`）：參數表只給表單用，遊戲載入時不讀。
- 讀它的程式：`studio/schema` 的 `kindCatalog(k, paramIndex(PARAM_TABLES))`（種類以 kernel 的登錄表為準；有參數表的才有 `fields`、`blank`）、`paramTableProblems`（格式檢查，meta-schema 是 `PARAM_TABLE_META`）。

```json
{
  "of": "effect",
  "kind": "flag",
  "label": "記下旗標",
  "help": "AI 與玩家要的只能寫 ai: 開頭的旗標。",
  "type": "object",
  "properties": {
    "key": { "type": "string", "minLength": 1, "x-cpp": { "label": "旗標" } },
    "value": { "type": ["boolean", "number", "string", "null"], "default": true, "x-cpp": { "label": "值" } }
  },
  "required": ["key", "value"],
  "additionalProperties": false,
  "examples": [{ "kind": "flag", "key": "met_nana", "value": true }]
}
```

- 最外層只有 `of`、`kind`（和檔名一樣；小寫英文、數字、底線，可以用點分段，例 `drone.act`）、`label`（中文名）、`help`、`common`（常用的種類在選單裡的順序，1 起；少用的不寫）、`layout`（參數超過 10 格時的分層）、`description`、`type`（固定 `object`）、`properties`、`required`、`additionalProperties`、`$defs`、`examples`。
- `properties` 底下每一格和欄位表的欄位**同一套寫法與檢查**（關鍵字、`x-cpp`、條件、三個共用的 `$ref`、`$defs`）。
- **不寫分辨的鍵**：效果與條件的 `kind`、戰鬥效果的 `op` 是種類本身，不放進 `properties`（子編輯器自己加）。
- `examples`：至少一筆，寫成**完整的一筆**（含 `kind` 或 `op`），照參數表要合格，也要過得了 kernel 的檢查（驗收測試 `engine/tests/pending/M7-data-params.test.ts`）。
- 沒有參數的種類照樣寫一張：`"properties": {}`、`"required": []`。
- 效果的位置參數寫法（任務線的 `["flag", key, value]`）不在參數表裡：參數表描述物件寫法，位置參數由各自的轉換（`features/quest/convert.ts` 的 `EFFECT_ARGS`）對到同名的參數。
- `examples` 要過的 kernel 檢查跑在驗收測試 `engine/tests/data/M7-data-params.test.ts` 的世界裡：`CORE_PACK` 加測試自帶的最小內容 `PARAM_WORLD`（藥、街區、店、拍賣行、設計圖、機甲骨架……），EffectCtx 帶 `content`。例子引用的內容要在這兩份裡；要新的，找 cpp-architect 加進 `PARAM_WORLD`。少數要看狀態才過得了的種類（現在是 `away_trouble`、`scout_reveal`）列在同一支測試的 `STATEFUL`，只准那一句原因。

### 表達不出的規則怎麼寫（M7-engine-followups-2 第 7 項的決定）

**決定**：參數表與欄位表只加 `exclusiveMinimum`、`exclusiveMaximum`（JSON Schema 2020 的數字寫法）；「至少寫一個」「只能寫一個」用已經有的 `x-cpp.requiredWhen`、`x-cpp.onlyWhen` 寫，不另外加 `x-cpp.oneOf`、`anyRequired` 這類關鍵字。真的表達不出的留在檢查函式擋、help 寫一句。

| 規則 | 寫法 |
|---|---|
| 嚴格大於、小於（「大於 0」） | `"exclusiveMinimum": 0`（小於用 `exclusiveMaximum`）；和同一邊的 `minimum`、`maximum` 只寫一個 |
| 至少寫一個（例：`min`、`max`） | 每一個鍵寫 `x-cpp.requiredWhen`：「其他幾個都沒寫時要寫我」。兩個鍵：`min` 寫 `{ "max": "absent" }`、`max` 寫 `{ "min": "absent" }`；三個鍵（`slot`、`bp`、`uid`）：`slot` 寫 `{ "bp": "absent", "uid": "absent" }`，其餘照推 |
| 只能寫一個（互斥） | 每一個鍵寫 `x-cpp.onlyWhen`：其他的都是 `"absent"` |
| 剛好一個（二選一） | 上面兩條一起寫 |
| 聯合型別 | 純量用 `type` 的陣列（`["string", "number"]`）；有物件或陣列的用 `oneOf`（表單畫成 json，即時檢查照選到的那一支） |
| 自由物件（鍵是 id、值都是同一種） | `"type": "object"`、`"additionalProperties": { 值的那一格 }`、`x-cpp.widget: "json"`；鍵要是哪一種 id 寫在 help |
| 有前綴的字串（`pick:<鍵>`） | `pattern`（例：`^(target|pick:[a-z0-9_]+)$`），能寫的幾種列在 help |
| 兩個欄位互相比（`min` 不大於 `max`）、引用內容的欄位要存在、要看狀態才知道的限制 | 不寫進表：檢查函式擋（validate 是唯一的真相），help 寫一句。子編輯器的即時檢查看不到這幾條，存檔前跑 kernel 的檢查會擋 |

**為什麼不加 `anyRequired`、`x-cpp.oneOf`**：

- `requiredWhen`、`onlyWhen` 已經表達得出這幾種規則，而且錯誤落在**那一格**（表單能把紅字放在欄位旁邊）；另外一套「整個物件」的寫法會讓同一條規則有兩種寫法。
- 欄位表的一致性檢查（(d) 拿掉條件必填的欄位、(h) 條件不成立時多寫一個欄位）已經會拿這兩個 `x-cpp` 去試 validate；新的關鍵字要再寫一套試法。
- 代價：三個以上的鍵「至少一個」寫起來長一點（每個鍵各寫一次條件）；現有的參數表裡這種只有少數幾張。
- `exclusiveMinimum` 不同：它是 JSON Schema 本來就有的關鍵字，表單與即時檢查都只是多一個比較；「大於 0」在參數表裡很常見，用 `minimum` 寫不出來（`minimum: 0` 會收 0，`minimum: 0.01` 是假的數字）。

舊的參數表照這一節改（help 裡寫「至少寫一個」「大於 0」「二選一」的那些），工單 dev/work/M7-data-params-2.md。

## 完整的例子：`engine/data/schemas/vehicle.json`

```json
{
  "kind": "vehicle",
  "description": "載具的型號（DATA 7.6、ITEMS 14.3）：在城裡是快速移動與後車廂，在戰鬥裡是叫來的掩體。一個型號一筆；二手車行與改裝版是另一筆。",
  "x-cpp": {
    "category": "items", "group": "構裝與快駭", "label": "載具", "edit": "form", "prefix": "vh_", "order": 90, "tier": "advanced",
    "layout": {
      "common": ["name", "class", "brand", "grade", "price", "trip_min", "cargo", "cover_hp"],
      "more": [
        { "label": "其他", "keys": ["seats", "mech_carry", "traits", "on_call", "effects", "hackable"] },
        { "label": "編號", "keys": ["id"] }
      ]
    }
  },
  "type": "object",
  "properties": {
    "id": {
      "type": "string", "pattern": "^vh_[a-z0-9_.:-]{0,77}$", "description": "id：前綴 vh_，後面是小寫英文、數字與底線",
      "x-cpp": { "label": "id", "help": "前綴 vh_，例：vh_yozakura_2。", "order": 0 }
    },
    "name": { "$ref": "cpp:text", "x-cpp": { "label": "名字", "widget": "text", "order": 1 } },
    "class": {
      "type": "string", "enum": ["motorcycle", "car", "hover"],
      "x-cpp": { "label": "類", "labels": { "motorcycle": "機車", "car": "汽車", "hover": "浮空車" }, "help": "決定能不能載機甲的預設、哪些區開不進去、裝得上哪些改裝。", "order": 2 }
    },
    "brand": {
      "type": "string", "pattern": "\\S", "description": "牌子的 id（不能是空的）",
      "x-cpp": { "label": "牌子", "order": 3, "ref": "faction", "extra": {"generic": "無牌", "sanctum": "聖堂", "tokkou": "特攻", "whiteglove": "白手套", "couture": "玻璃岸工坊"} }
    },
    "grade": { "type": "integer", "minimum": 1, "maximum": 3, "x-cpp": { "label": "等級", "order": 4 } },
    "price": { "type": "integer", "minimum": 1, "x-cpp": { "label": "買價", "help": "正整數；賣回價、修理費都從它算。", "order": 5 } },
    "trip_min": { "type": "integer", "minimum": 1, "maximum": 240, "x-cpp": { "label": "一趟幾分鐘", "help": "城裡開一趟要幾分鐘；改裝的 trip_mult 乘在它上面。", "order": 6 } },
    "cargo": { "type": "integer", "minimum": 0, "maximum": 40, "x-cpp": { "label": "後車廂", "help": "能放幾種東西（數量不限；物品 id 加實例資料不同算不同種）。", "order": 7 } },
    "cover_hp": { "type": "integer", "minimum": 1, "maximum": 200, "x-cpp": { "label": "掩體耐久", "help": "叫進戰鬥時那一格掩體的耐久。", "order": 8 } },
    "mech_carry": { "type": "boolean", "x-cpp": { "label": "載得下機甲", "help": "沒寫時機車不行，汽車與浮空車可以。", "order": 9 } },
    "seats": { "type": "integer", "minimum": 1, "x-cpp": { "label": "座位", "help": "只顯示。", "order": 10 } },
    "traits": {
      "type": "array", "items": { "type": "object", "x-cpp": { "label": "一個招牌" } },
      "x-cpp": { "label": "招牌", "help": "物件的陣列；引擎只存、不讀。", "widget": "json", "order": 11 }
    },
    "on_call": {
      "$ref": "cpp:effects", "minItems": 1,
      "x-cpp": { "label": "叫進場的效果", "help": "叫進戰鬥（vehicle.call）的那一刻對敵方第 1 格的人做一次，做的人是叫車的機師；那一格沒有人就不做。例：咆哮的撞擊 strike 加 shift。", "dialect": "battle", "order": 12 }
    },
    "effects": {
      "type": "array", "items": { "type": "object", "x-cpp": { "label": "一筆被動效果" } },
      "x-cpp": {
        "label": "擁有時的被動效果", "help": "主角擁有的車（打爛的也算）一直生效；一筆剛好是被動效果七種的其中一種（rules/passive.ts），來源算裝備。同款的新車與二手寫同一個 best，不疊。例：夜櫻在櫻町表演與威嚇 +1。",
        "widget": "json", "lenient": "validate 只查是物件的陣列；每一筆的格式由 vehicles 功能在 ready 階段照 passiveProblems 檢查。", "order": 13
      }
    },
    "hackable": { "type": "boolean", "x-cpp": { "label": "駭得了嗎", "help": "false 是沒有電子零件、駭不了（騾子）。現在沒有任何行動能駭載具，引擎只存、不讀。", "order": 14 } }
  },
  "required": ["id", "name", "class", "brand", "grade", "price", "trip_min", "cargo", "cover_hp"],
  "examples": [
    {
      "id": "vh_scrap_1", "name": "拼裝機車", "class": "motorcycle", "brand": "junk", "grade": 1, "price": 1800,
      "trip_min": 14, "cargo": 1, "cover_hp": 20
    },
    {
      "id": "vh_yozakura_2", "name": "夜櫻", "class": "motorcycle", "brand": "hizakura", "grade": 2, "price": 11250,
      "trip_min": 10, "cargo": 2, "cover_hp": 35, "mech_carry": false, "seats": 2,
      "traits": [{ "note": "四缸的重機；騎著它進櫻町，表演與威嚇 +1" }],
      "effects": [{ "check": { "skills": ["perform", "intimidate"], "at": ["sakuramachi"] }, "amount": 1, "best": "vehicle:yozakura" }],
      "hackable": false,
      "on_call": [
        { "op": "strike", "dice": 3, "type": "physical", "hit": "mod:reflex+skill:piloting" },
        { "op": "shift", "dir": "push", "n": 1, "if": "hit" }
      ]
    }
  ]
}
```

另外幾張示範：`item.json`（`oneOf` 的被動效果、`cpp:effects` 的 battle、`lenient`）、`quest.json`（巢狀的節點、`oneOf` 的開頭、`cpp:effects` 的 event 與 `cpp:requires` 的 story、`additionalProperties` 的計數器）；條件與多筆完整的例子看 `net_region.json`（`sink` 只給沉溺區、`pursuit` 只給追蹤度的區，三筆例子）、`auction_lot.json`（每種 `kind` 各有必填，或的條件）、`job.json`（`"absent"` 的條件）；`null` 看 `residence.json` 的 `buy`。
