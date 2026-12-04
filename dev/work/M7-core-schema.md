# M7-core-schema（欄位表的格式、一致性測試、studio 目錄；寫的人 cpp-architect，2026-12-04）

- 交給：**cpp-architect 角色**。改的是 `coreDirs`（`engine/schemas/`、`testkit`、`index.ts`），以及 `.claude/cpp/project.json`。要用 opus、xhigh 以上。
- 目標：讓世界編輯器能照欄位表產生表單。具體是：
  - 定好欄位表的格式。這份格式本身（meta-schema）放 `engine/schemas/`，歸核心。
  - 寫一個小的欄位表驗證器。
  - 寫一致性測試：每一張欄位表都要和那個種類自己的 `validate` 對得上。
  - 開 `engine/src/studio/` 目錄，並接上分層檢查。
  - 先示範寫三張欄位表，給 cpp-data 的五張工單照抄。
- 規格出處：
  - dev/adr/0024 D1、D3（本張的設計依據）。
  - UI 15.2.1～15.2.3（十類、表單與 JSON、只擋格式與年齡、規則數值不進編輯器）。
  - DATA 第 1 節（id 前綴）、7.6（載具）、14.12。
  - dev/adr/0001（目錄與分層）；CODESCAN 第 3 節。
- 前置：**M6 甲二做完**；M7-core-pack；第 5 節 Q3、Q6、Q7 的裁決。
- 可以改的路徑：
  - `engine/schemas/**`（新）：meta-schema 與 README。
  - `engine/src/studio/**`（新）：這一張只放欄位表的驗證器與讀取。
  - `engine/src/testkit/**`（分層檢查）、`engine/src/index.ts`。
  - `engine/data/schemas/{index.ts,vehicle.json,item.json,quest.json}`：三張示範。
  - `engine/tests/core/layers.test.ts`（加 studio 的規則）、`engine/tests/core/M7-core-schema.test.ts`（新）、`engine/tests/data/schemas.test.ts`（新，一致性測試）。
  - `.claude/cpp/project.json`（`layers` 加 studio 一行）。
  - `dev/invariants.md`、`dev/adr/0024`（文末補記）、`dev/test-harness.md`（一致性測試的說明）。
- 不可以做的事：
  - 不改 `features/**`、`ui/`、`docs/`。
  - 引擎不因為欄位表而改驗證：`validate` 照舊是唯一的真相，欄位表只給編輯器用。
  - 不寫其餘 140 多張欄位表（那是 M7-schema-* 五張的工作）。
  - 不 commit。
- 不變式：待甲二重編後分配。

## 要做的

1. **欄位表的格式**（`engine/schemas/field-table.schema.json` 與 `engine/schemas/README.md`）。
   - 一個種類一個檔：`engine/data/schemas/<kind>.json`。
   - 用 JSON Schema 的一個子集。**只收下面這些關鍵字**，其餘一律當成錯誤：
     - `type`：string、number、integer、boolean、object、array，或這些組成的陣列。
     - `enum`、`const`。
     - `minimum`、`maximum`、`minLength`、`maxLength`、`pattern`。
     - `items`、`minItems`、`maxItems`。
     - `properties`、`required`、`additionalProperties`（布林或一個欄位表）。
     - `oneOf`：只能拿來分「這一格可以是 A 或 B」。
     - `$ref`：只能指 `#/$defs/<名>`，或共用的 `cpp:effects`、`cpp:requires`、`cpp:text`。
     - `$defs`、`description`、`default`、`examples`。
   - 最外層多三個鍵：
     - `kind`：要和檔名一樣。
     - `x-cpp`：
       - `category`：`world`、`net`、`people`、`items`、`skills`、`enemies`、`events`、`quests`、`media`、`guides`、`rules`、`system` 之一。前十個對到 UI 15.2.2 的十類。`rules` 是規則表；`system` 是不給玩家看的。
       - `group`：UI 15.2.2 那一列的名字，例如「構裝與快駭」。
       - `label`：種類的中文名。
       - `edit`：`form`、`json`、`readonly`、`hidden` 之一。
       - `prefix`：id 的前綴。
       - `title`：清單上顯示哪一欄，預設 `name`。
       - `order`：數字。
     - `examples`：至少兩筆。第一筆是「最小的」（只有必填的欄位），第二筆是「完整的」（每一個欄位都寫）。
   - 每一個欄位可以帶 `x-cpp`：
     - `label`、`help`。
     - `widget`：`text`、`longtext`、`number`、`enum`、`ref`、`list`、`effects`、`requires`、`json`、`color`、`tags` 之一。
     - `ref`：引用哪一個或哪幾個內容種類。
     - `labels`：`enum` 每個值的中文名。
     - `readonly`：Q3 的 (a)：規則表裡的數字欄唯讀。
     - `lenient`：`validate` 其實沒有擋、但編輯器要提醒的欄位，要寫原因。
   - 三個共用的 `$ref`：
     - `cpp:effects`：效果的陣列。編輯器用 JSON 的子編輯器；能用的效果種類讀 `k.battle.effectIds()` 或 `k.effects`。
     - `cpp:requires`：條件。能用的條件種類讀 `k.conditions.kinds()`。
     - `cpp:text`：給玩家看的文字。
   - README 用一頁說清楚，並附 `vehicle.json` 當完整的例子。
2. **studio 目錄**（ADR 0024 D1，Q7）。
   - `engine/src/studio/index.ts`。
   - 分層檢查：`layerOf('studio/x.ts')` 回 `{ layer: 8, studio: true }`，或 ADR 補記裡定的表示法。規則如下：
     - studio 可以 import `core` 與 `shell`。
     - `core`、`features`、`shell` import studio：擋下，規則名 `studio`。
     - studio import 套件或瀏覽器 API：照現在的規則擋下。
   - `layers.test.ts` 補這三種情況的測試。
   - `.claude/cpp/project.json` 的 `layers` 加 `"studio": "engine/src/studio（世界編輯器與 AI 工坊的純函式；只 import core 與 shell，引擎的其他地方不 import 它；cpp-feature 可寫）"`。`featureDirs` 不動：守門 hook 的 no-core 本來就讓 cpp-feature 寫 coreDirs 以外的地方。
3. **欄位表的驗證器**（`engine/src/studio/schema/`）。
   - `fieldTableProblems(table)`：檢查格式本身，照 meta-schema。
   - `checkEntry(table, entry): Array<{ path: string; msg: string }>`：照欄位表驗一筆。路徑寫成 `traits[1].license_lock` 這種形式，訊息是給玩家看的中文句子。
   - `blankEntry(table)`：照必填欄位與 `default` 產生一筆空白的。
   - `formModel(table)`：給表單的欄位清單，照 `order`、`label`、`widget`。只有 `edit: 'form'` 的種類才產生。
   - 這一張只做這四個函式。編輯器其餘的函式是 M7-studio-world 的工作。
4. **讀取**：`engine/data/schemas/index.ts` 匯出 `FIELD_TABLES: Record<string, FieldTable>`，import 每一個 JSON。這一張只放三張示範；cpp-data 的工單照著加。
5. **一致性測試**（`engine/tests/data/schemas.test.ts`）。放在 data 的測試目錄，是為了讓 cpp-data 能改它的待辦清單。用 `createKernel(allFeatures())` 列出全部的種類，逐一檢查：
   - (a) 每一個種類都有欄位表；還沒有的列在檔頭的 `PENDING` 清單。cpp-data 每寫一張，就從清單刪一項。清單只能減。
   - (b) 欄位表本身合法；`kind` 和檔名一樣；`x-cpp.ref` 指到的種類都存在。
   - (c) `examples` 的每一筆，都通過那個種類的 `validate`（`k.content.validate(kind, [ex])` 是空的），也通過 `checkEntry`。
   - (d) 「完整的」那一筆，每次拿掉一個 `required` 的欄位，`validate` 都要擋下。沒擋的要在欄位表寫 `x-cpp.lenient` 並說明原因，否則測試失敗。
   - (e) 「完整的」那一筆，每一個 `enum` 欄位換成清單外的值，`validate` 都要擋下（`lenient` 的除外）。
   - (f) `engine/data` 裡那個種類的每一筆，都通過 `checkEntry`。也就是欄位表不能比真的資料還嚴。
   - 失敗訊息寫清楚是哪一種、哪一欄、哪一條。
6. **三張示範**：`vehicle`（不大）、`item`（欄位多、有 `oneOf`）、`quest`（巢狀、有效果與條件）。這三張要讓一致性測試全部通過。
   - `vehicle` 要等 M7-vehicles 做完才有這個種類。如果那時候還沒有，改用 `faction`，並在回報裡寫一句。
   - 寫的時候發現 `validate` 和 DATA 對不上的，列進回報，不要改功能。

## 驗收條件（`engine/tests/core/M7-core-schema.test.ts`、`engine/tests/data/schemas.test.ts`、`engine/tests/core/layers.test.ts`）

- **meta-schema**：每一種格式錯誤都抓得到：不收的關鍵字、`kind` 和檔名不同、`category` 不在清單裡、`examples` 少於兩筆。
- **`checkEntry`**：型別、`enum`、範圍、必填、`additionalProperties: false`、`oneOf`、`$ref`，以及巢狀陣列裡的路徑。
- **`blankEntry`**：產生的那一筆通過 `checkEntry`。
- **`formModel`**：照 `order` 排；`readonly` 的欄位標好。
- **一致性測試**：三張示範全部通過；`PENDING` 清單是其餘全部的種類。故意弄壞一張（測試裡用假的欄位表），(c)～(f) 各自會紅。
- **分層**：studio import shell 可以；features import studio 擋下；studio import `vue` 擋下。
- 全套、`npx tsc --noEmit` 0 錯。

## 完成時回報

- 改了哪些檔、測試的結果。
- `PENDING` 清單有幾種，照十類加上 `rules`、`system` 分好的清單，給總指揮切成 M7-schema-* 五張。
- 寫示範時發現 `validate` 與 DATA 對不上的地方。
- 分開列出：暫定讀法、工單沒寫但做了的、和設計書不一致的、設計書要跟著改的。DATA 要補「欄位表以 `engine/data/schemas/` 為準」與格式的那一節。
