# 0024 M7 的地基：世界包、欄位表、studio、提示詞組、服務商（草稿）

- 日期：2026-12-04
- 狀態：**草稿**。標「待裁決」的，要等 dev/work/M7-plan.md 第 5 節的題目定了才算數；其餘等 M6 甲二做完、第一波工單派出去時定稿。
- 延續的 ADR：
  - 0001：目錄與分層。
  - 0006：AI 任務的管線。
  - 0017：規則表可以被後載入的包取代。
  - 0021 第十三節：L6 功能自己宣告掛點。
  - 0023 P4：格子的登錄。
- 輸入：
  - MIGRATION 第 6 節 M7 那一列；PLAN 第 1、2 節。
  - dev/work/M6-M7-scope.md 第 3、4 節，其中有使用者的裁決 ⑥ 與 ⑨。
  - DATA 14.12；UI 15.2；PROMPTS 第 2、3、9、13 節；AI_TASKS 第 8 節。
  - DECISIONS 2026-12-04 留到 M7 的各條。
- 這一份只寫**架構上的取捨**。工單裡的細節（欄位名、原因句）以工單為準。

## 背景

M7 要做三件大事：世界編輯器、AI 工坊、酒館預設相容。另外要收掉 M6 留下的雜項。現在的引擎在這三件事上的狀態如下：

1. **內容的載入只有兩種行為**：
   - `loadPack`：有錯就整批擋下。
   - `applyOverlays`：快照 → 還原 → 套用；有錯也是整組不套。
   - 沒有 manifest、沒有逐筆剔除、沒有載入報告，也不知道一筆內容是哪個包寫的。存檔不記用了哪些包。DATA 14.12 寫明「逐筆剔除留給 M7 的世界包」。
2. **146 種內容種類，各自用手寫的 `validate` 驗證**（59 種內容、88 種可整筆取代的規則表）。
   - 沒有任何機器讀得懂的欄位說明。
   - 介面的 `ui/src/lib/schemas.ts` 是手寫的假欄位表，鍵（`kind2`、`tree`、`trait`）和引擎對不上。
3. **AI 這邊**：
   - `TaskDef.build` 回 `{ system, sections }`，`renderPrompt` 寫死。
   - 沒有提示詞組、注入配方、世界書、正則、變數字典。
   - 只有假的服務商；`ProviderHub.resolve` 沒有備用模型。
4. **工具的程式放哪**：編輯器與工坊要很多「讀內容、算給畫面看」的純函式：表單、檢查、用在哪、組好的請求預覽、三方比較、酒館的解析。
   - 放 `core` 或 `shell`：只有架構師能改，M7 的核心工單會多一倍。
   - 放 `features`：它們不是遊戲規則，也不該被 `FEATURES` 安裝。
5. **載具**：介面暫留了目錄、買賣與擲骰（`ui/src/data/vehicles.ts`、GarageDialog 的 `Math.random`）。
   - summons 的 `vehicle.call` 讀 `u.ext.summons.vehicle`，可是沒有人寫這個欄位。
   - mech 問條件 `has_vehicle`，可是沒有人註冊這個條件。

## 選項與決定

### D1　新目錄 `engine/src/studio/`（待裁決：Q7）

- 選項：
  - A：放 `shell/`。只有架構師能改；工坊與編輯器的函式多，架構師的額度不夠。
  - B：放 `ui/src/lib/`。介面的測試慢；而且這些函式要讀引擎的內部型別，介面也不該判規則。
  - **C（建議）：新開 `engine/src/studio/`**。
- 決定 C 的規矩：
  - studio 只能 import `core` 與 `shell` 對外匯出的東西。
  - engine/src 的其他地方都不能 import studio；只有 `engine/src/index.ts` 把它匯出給介面。
  - studio 只寫純函式，不改遊戲狀態。要試載入的時候，自己建 kernel 或 Game。
  - 不在 `coreDirs` 裡，所以 cpp-feature 可以寫（守門 hook 的 no-core）。
  - 分層檢查加一條規則 `studio`：
    - `core`、`features`、`shell` import studio：擋下。
    - studio import 套件或瀏覽器 API：照現在的規則擋下。
- 後果：`.claude/cpp/project.json` 的 `layers` 加一行說明；`layers.test.ts` 加三種情況（M7-core-schema）。

### D2　世界包的格式與疊法（待裁決：Q4、Q5、Q9）

- **格式**：`WorldPack = PackManifest + content + remove?`。manifest 的欄位：
  - `format: 'cpp-worldpack'`
  - `id`、`name`
  - `version`：正整數。
  - `role`：`rules`、`base`、`player` 三種。
  - `author?`
  - `adult?`：只給介面提醒，每一筆的成人旗標照舊。
  - `needs?: { format?, packs? }`
  - 舊的 `ContentPack` 照舊能載入，當作內建的規則包。
- **疊的順序**：規則包 → 基本世界 → 玩家的包（照使用者排的順序）。
  - 內建包照現在的 `loadPack`：規則表後載入的取代前面的；內容類的 id 重複就整批擋下。
  - 玩家的包：同一個 id **整筆取代**（內容類與規則表都一樣，DATA 14.12「世界包可以整條覆寫一條內建的線」），新的 id 加進去，`remove` 拿掉。
- **錯誤**：
  - 選項：
    - (a)（建議）：玩家的包逐筆剔除、連鎖剔除；內建的包照舊整批擋下。
    - (b)：玩家的包也整批擋下。
  - 決定 (a)，算法如下：
    1. 每一輪都**用新的 kernel** 重建，因為功能的 `ready` 只能跑一次。
    2. 每一輪收集 load、refs、ready 三段的 `ContentProblem`（D10），把每一個問題歸到「某個包的某一個動作」上：
       1. 這一筆是某個玩家的包寫的：排除那一筆的 `set`。
       2. 它引用的那一筆被某個玩家的包 `remove` 了：排除那個 `remove`。
       3. 這一筆是內建的、它引用的那一筆是某個玩家的包改的：排除那個 `set`。這就是連鎖。
       4. 都歸屬不了：排除最後一個還在套的玩家的包整包。
    3. 有排除就重來。每一輪至少排除一樣東西，所以一定會停。
    4. 一筆被排除之後，它回到內建的版本（如果內建有），引用它的照新的版本重新檢查。
  - 理由：
    - UI 15.2.3「有格式錯誤也可以存，只是這件內容不會在遊戲裡出現」。
    - 玩家寫錯一筆，不該讓整個包都不見。
    - 內建的錯是我們的錯，整批擋下才會在測試裡被看到。
  - 代價：載入時要建好幾次 kernel。只在開局與換包時發生；M7-core-pack 的回報要量時間。
- **來源索引**：registry 記每一筆是哪幾個包寫的。編輯器的「來源」「和內建比較」、載入報告的「這條警告是哪個包造成的」都讀它。
- **載入報告**：`game.loadReport`。每包一列，寫狀態（`ok`、`partial`、`rejected`）、套了幾筆、排除了哪幾筆與原因，再加上警告、讀檔時的比對。
- **存檔**：
  - `GameState.packs?: Array<{ id, version }>`，只記玩家的包。
  - 讀檔時，存檔記的包不在 → 提醒，不擋。引用斷掉的照各功能的讀檔修復處理（quest 已經有 `orphans`）。
  - 世界包本身不進存檔；介面存在瀏覽器裡（Q4）。
- **CORE_PACK 拆成規則包與基本世界包**（Q9）：由 cpp-data 做（M7-data-packs）。`CORE_PACK` 留作兩者合併的別名。

### D3　欄位表（待裁決：Q3、Q6）

- 選項：
  - A：每個功能註冊種類時順便寫欄位表，放在程式裡。要改 50 多個功能，而且和 M6 的功能程式撞在一起。
  - B：從 `validate` 自動推。做不到：validate 是手寫的函式。
  - **C（建議）：欄位表是資料，加上一致性測試**。
- 決定 C 的內容：
  - **兩層**：
    - `engine/schemas/` 放欄位表的格式（meta-schema）與說明。它本來就在 `coreDirs`，歸架構師。
    - `engine/data/schemas/<種類>.json` 放每個種類的欄位表，cpp-data 寫。
  - **格式**：用 JSON Schema 的一個子集，只收固定的幾個關鍵字。另外有：
    - `x-cpp`：分類、標籤、能不能編、元件、引用哪個種類、`readonly`、`lenient`。
    - 三個共用的 `$ref`：`cpp:effects`、`cpp:requires`、`cpp:text`。
    - `examples`：至少兩筆，「最小的」與「完整的」。
  - **`validate` 照舊是唯一的真相**。欄位表只給編輯器產生表單與即時提醒；遊戲載入時不讀欄位表。
  - **一致性測試**（`engine/tests/data/schemas.test.ts`）：
    - 樣本要通過 `validate`。
    - 拿掉必填的欄位、換掉清單外的值，`validate` 都要擋下；沒擋的要標 `lenient` 並寫原因。
    - `engine/data` 的真資料要通過欄位表。
    - 還沒寫的種類列在 `PENDING` 清單，只能減。
  - **規則表**（Q3 的 (a)）：分類是 `rules`，或照 UI 15.2.2 歸到那一類。內容的部分（清單、文字、引用）能編，數字欄用 `x-cpp.readonly` 擋。

### D4　提示詞組與組裝（M7-core-prompts 的方向；細節到那一張定稿）

- 組裝放在 `shell/ai/compose.ts`：
  - 照 PROMPTS 3.1 的順序，把任務的段落、提示詞組、注入配方（3.2）、世界書、變數排成請求，標出快取斷點①②③，放進 `AiRequest.systemParts`（M7-ai-core 先加欄位）。
- 提示詞組的格式照 PROMPTS 13.1（`format: 'cpp-promptset'`、`basedOn`）。
  - 預設存在 `engine/data/prompts/`，由 cpp-data 寫（Q10：現在寫死在程式裡的搬過去；缺的先寫一版、標暫定）。
- **不能改的**（PROMPTS 2.5）由引擎在組裝的最後接上，提示詞組蓋不掉：
  - 硬規則 H1～H17（現在的 `worldRulesText`）。
  - 輸出格式。
  - `<previous_error>`。
- 每一個 `TaskDef` 宣告自己的段落 id，提示詞組照段落 id 覆寫。工坊的「能改與不能改」照這個顯示。
- 變數字典（2.9）：
  - 變數由宣告的人提供。外殼與功能都可能要提供（例：`{{district}}`），所以登記表放在核心（`k.prompts.vars`），功能照登記表的慣例登記。
  - 組裝時才算值。
- 任務鏈每一步存任務的**輸入**，給試跑用（PROMPTS 2.8）。只存在記憶體，最多五樓。

### D5　世界書是 L6 功能 `lore`

- 選項：
  - A：放在外殼。世界書條目是內容，外殼不能註冊內容種類，所以只能放在核心的 kinds，核心工單又多一張。
  - **B（建議）：新功能 `lore`**。
- 決定 B 的內容：
  - 註冊內容種類 `lore_entry`：酒館的格式，加上 `extensions.cpp` 的 `mode`、`adult`、`topics`、`tasks`、`districts`、`layer`、`gate`、`variants`（PROMPTS 第 9 節）。
  - 回答核心的掛點 `ai.lore`：`{ state, task, scan: string, budget: number }` → 條目的清單。關鍵字比對、常駐、預算 12,000、`gate` 都在 lore 裡。
  - 組裝的人（外殼）只問掛點，不認得世界書的格式。
- 後果：
  - 世界包可以帶世界書的條目（待補 PROMPTS 第 9 節）。
  - 拿掉 lore 這個功能時，請求裡就沒有世界書，其餘照常。

### D6　真的服務商寫在介面，用官方 SDK（待裁決：Q1、Q14、Q15）

- 選項：
  - A：寫在引擎的 `shell/ai/providers/`，用注入的 `fetch` 自己解析 SSE。
    - 好處：引擎自己就測得到。
    - 壞處：要自己維護各家的串流格式、錯誤型別、結構化輸出與快取的欄位；這些變得很快，各家官方也建議用 SDK。
  - **B（建議）：寫在介面的 `ui/src/ai/providers/`，用 `@anthropic-ai/sdk` 與 `openai` 兩個官方的 SDK**。
- 決定 B 的內容：
  - 介面把它們當成 `ProviderFactory`，從 `GameOptions.providers` 注入。
  - 引擎只保留四樣：`Provider` 介面、錯誤分類、備用模型的規則、連線測試的流程。引擎照舊不 import 任何套件。
  - 理由：
    - `ProviderHub.factories` 本來就留了注入點（provider.ts 第 2 行）。
    - 金鑰本來就只在介面。
    - SDK 的 `fetch` 選項讓測試一樣不必打網路。
  - 從瀏覽器直接連（Q14），兩家 SDK 都要打開 `dangerouslyAllowBrowser`。
  - SDK 自己不重試（`maxRetries: 0`），重試由 `runTask` 管。
- **錯誤分類**：加 `auth`、`bad_request`、`rate_limit`、`overloaded`（M7-ai-core 第 1 項）。
  - `rate_limit` 與 `overloaded` 和網路錯誤一樣：會重試、會換備用。
  - `auth` 與 `bad_request` 不重試、不換備用。
  - 這兩種的處理是暫定的，PROMPTS 2.13 要補。
- **備用模型**（PROMPTS 2.13）：
  - 最後一次重試一定用備用。
  - 連線類的錯誤之後，剩下的每一次都用備用；發生在最後一次而且還沒用過備用時，多給一次。
  - 被拒絕不換。成人路由沒有備用。
- **現在的 Claude 模型**：
  - 不收 `temperature` 與預填，思考不能關，強制用工具會被拒絕。
  - 每個任務的參數以 `effort` 為主（PROMPTS 2.13 要改「溫度等參數」那一句）。
  - 新建來源時的預設模型：「主力」`claude-opus-5-5`、「便宜的小模型」`claude-haiku-5-5`。
- **Anthropic 伺服器端的拒絕備援**（Q15）：
  - 預設打開，每個來源可以關。
  - 換了模型時，`done.model` 記實際回答的模型，任務鏈列顯示。
  - 它不離開 Anthropic；我們自己的備用模型照 PROMPTS 2.13「被拒絕不換」。
- 後果：
  - 介面多兩個套件，發布的檔案會變大。
  - Vertex 從瀏覽器很難做（要 Google Cloud 的登入），放進可延後。

### D7　酒館預設：匯入時轉換，執行時只有一個轉接層

- 選項：
  - A：做一個「酒館模式」，執行時照酒館的規則組請求。這會變成兩套組裝，工坊的預覽、比較、檢查都要做兩份。
  - **B（建議）：匯入時轉換**。
- 決定 B 的內容：
  - studio 的 `st/` 把酒館的預設轉成我們的提示詞組（`cpp-promptset`），世界書轉成 `lore_entry`，正則轉成輸出清理的規則，並出一份匯入報告：哪幾段對到哪裡、哪幾段丟掉、為什麼。
  - 執行時只有一個轉接層（M7-st-chat，在 `compose.ts`）：對話紀錄的轉接、`{{lastUserMessage}}`、深度注入。
  - 預填在現在的 Claude 模型不收：轉成指示，或在報告裡寫「這一段對 Anthropic 無效」。
- 這些細節大多待使用者回答（M7-plan 第 6 節的酒館缺口），M7-st-import 開工前要先定。

### D8　載具是 L6 功能 `vehicles`

- 載具不併進 mech。理由：
  - 機甲是戰鬥單位，載具是掩體加上城裡的移動。
  - 兩者的存檔、帳單、修理都不同。
  - mech 已經很大。
- summons 宣告兩個掛點（照 transit 宣告 `transit.passengers` 的寫法），vehicles 回答：
  - `summons.vehicle`：開打時問「這個人帶哪一台、掩體耐久多少、叫來要幾點」。summons 自己寫自己的 `unit.ext.summons.vehicle`。
  - `summons.vehicle_end`：戰後告訴 vehicles「叫了沒、被打爛了沒」，vehicles 回變更。
- 條件 `has_vehicle` 由 vehicles 註冊，加 `{ mech: true }` 問能不能載機甲。mech 的查詢改一行。
- 自己開車不在 M7 的主線（M7-vehicles-drive，可延後）。

### D9　編輯器的範圍（待裁決：Q3）

- M7 只編引擎有的種類。
- UI 15.2.2 列了、引擎沒有種類的七項，顯示「之後」：系列、線索池與線索事件、城市的大事、動態牆的路人模板、稱呼範例、競技場的場地、指南。
- 規則表照 D3 的最後一點處理。
- 框架裡的設定照 15.2.3，不開放。

### D10　結構化的問題，分四段

- `ContentProblem { stage: 'manifest' | 'load' | 'refs' | 'ready', msg, kind?, id?, pack?, ref? }`。
- registry 的 `validate` 與 `checkRefs` 照舊回字串（舊的程式與測試不必改），另外加回傳結構的版本。
- 功能 `ready` 丟出的 `ContentError` 是字串，用前綴「`<kind>/<id>：`」歸屬（DATA 14.12 已經這樣規定 quest）。
- 歸屬不了的，整包排除。M7-core-pack 要回報哪些功能的訊息沒照格式，交給收尾的審查。

## 後果

- 開局要先決定疊哪些包，存檔多一個選填的欄位 `packs`。沒有玩家的包時，行為和現在完全一樣：重播固定檔、冒煙都不必重錄。
- 編輯器的表單完全由資料驅動。欄位表和 `validate` 不一致時，一致性測試會紅，不會在玩家面前才發現。
- 欄位表約 146 張，是 M7 最大的工作量（M6-M7-scope 第 4 節的風險）。拆成五張資料工單，加上 `PENDING` 清單追進度。
- AI 工坊與酒館匯入都建立在同一種提示詞組的格式上；組裝只有一套。
- 介面多兩個官方 SDK；引擎照舊沒有任何套件。
- `engine/src/studio/` 是新的一層，cpp-feature 可以寫，但它不是遊戲規則：不被 `FEATURES` 安裝，引擎的其他地方也不能用它。

## 待使用者裁決（照 dev/work/M7-plan.md 第 5 節）

| 題 | 影響這一份的哪裡 |
|---|---|
| Q1 | D6：做哪幾家 |
| Q3 | D3、D9：規則表怎麼編、七項「之後」 |
| Q4 | D2：世界包存在哪、能不能中途換 |
| Q5 | D2：逐筆剔除 |
| Q6 | D3：欄位表放哪、誰寫 |
| Q7 | D1：studio 目錄 |
| Q9 | D2：拆 CORE_PACK |
| Q10 | D4：預設的提示詞從哪來 |
| Q14 | D6：瀏覽器直連 |
| Q15 | D6：Anthropic 伺服器端的拒絕備援 |
