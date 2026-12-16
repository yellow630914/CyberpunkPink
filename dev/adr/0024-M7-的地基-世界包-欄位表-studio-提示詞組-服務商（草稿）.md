# 0024 M7 的地基：世界包、欄位表、studio、提示詞組、服務商、生圖、TS、聲音（草稿）

- 日期：2026-12-04
- 狀態：**草稿**。標「待裁決」的，要等 dev/work/M7-plan.md 第 5 節的題目定了才算數；其餘等 M6 甲二做完、第一波工單派出去時定稿。
- 2026-12-04 修訂：使用者裁決 Q1、Q8、Q10、Q11 與生圖的負面提示詞（DECISIONS）；D4、D6、D7 加 ElondiaRPG 的對照與樣本的重點，D8 改寫成簡化的載具，新增 D11 生圖。
- 2026-12-04 第二次修訂（DECISIONS「M7 第二批裁決」）：D4 硬規則改成開關、H5 由引擎固定、匯入不攔；D6 預設模型；D7 腳本只數個數；D8 加回叫進戰鬥、打爛與修理、改裝、`has_vehicle`；D11 拿掉送出前的詞表檢查、ComfyUI 照 ElondiaRPG 的整套流程。
- 2026-12-04 第三次修訂（使用者把兩件事加進 M7，先評估工作量）：新增 D12 TS 系統（身體的接縫進核心、療程與手術是 L6 功能 `bodywork`）、D13 聲音的接口（語意提示由外殼從報告推、四種內容進核心、播放層在介面）；D11 補人物資料的成人事實與指紋。題目是 M7-plan 第 5 節 Q30～Q43，全部待裁決。
- 2026-12-04 第四次修訂（DECISIONS「M7 第四批裁決」Q39～Q43）：D13 改寫成固定的聲音槽（兩種內容、引擎的固定表、不做拍子的 `cue` 與 `audio.mood`、音樂先不放）。實作見文末「實作補記：M7-audio-core」。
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
  - DECISIONS 2026-12-04 留到 M7 的各條；「M7 開工前的裁決」；「生圖的負面提示詞」；「M7 第二批裁決」。
  - ElondiaRPG（`/home/user/yellow630914/elondiarpg`，唯讀）：服務商、提示詞、生圖的接法。只參考設計與結構，不複製程式與提示詞原文。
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
6. **生圖**：PROMPTS 第 10 節、MEDIA 的 POV、`look.body`、ART_STYLE 都指向生圖管線；介面有生圖分頁的假資料；引擎裡完全沒有。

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

### D4　提示詞組與組裝（M7-core-prompts 的方向；細節到那一張定稿；Q10 已裁決：參考 ElondiaRPG）

- 組裝放在 `shell/ai/compose.ts`：
  - 照 PROMPTS 3.1 的順序，把任務的段落、提示詞組、注入配方（3.2）、世界書、變數排成請求，標出快取斷點①②③，放進 `AiRequest.systemParts`（M7-ai-core 先加欄位）。
- 提示詞組的格式照 PROMPTS 13.1（`format: 'cpp-promptset'`、`basedOn`）。
  - 預設存在 `engine/data/prompts/`，由 cpp-data 寫（M7-prompt-data）：一個任務一個檔、文風一種一個檔、帶版本號。現在寫死在程式裡的搬過去；缺的先寫一版、標暫定。**內容自己寫，不複製 ElondiaRPG 的提示詞原文。**
- **硬規則與引擎接的部分**（第二批裁決第 5、7 條；PROMPTS 2.5 由 M7-docs 改）：
  - 我們只提供預設，**不做內容審查**（交給服務商）；匯入的提示詞組照原樣用，不換回預設、不攔，檢查只提醒。
  - 硬規則 H1～H4、H6～H17（現在的 `worldRulesText` 加世界的固定規則）是**玩家可以關的開關**，預設開著；存在提示詞組裡（`hard: Record<'H1'|…, boolean>`，沒寫的當開著）。關掉只是不送那一句；程式的驗證、夾值、輸出格式照舊，所以 H1、H15 這類關掉也改不了結果。
  - **H5 全員成年沒有開關**：它不是一段可刪的模板文字，而是引擎固定的規則：人物資料的年齡下限 18（內容的 `validate` 與 `image.subject` 的檢查）；生圖照人物資料接成年的年齡段與體型（D11）；年齡小於 18 不畫；H5 那一句由引擎接在硬規則的最後，提示詞組與匯入都蓋不掉。
  - 輸出格式、工具定義、`<previous_error>`、退路：引擎在組裝的最後接上，提示詞組蓋不掉（它們是結構，不是硬規則）。
  - 選項：A 全部鎖住（原本的 PROMPTS 2.5）；B 全部可關；**C（裁決）H5 以外可關**。理由：使用者要把取捨交給玩家與服務商；H5 牽涉的是資料與生圖的固定行為，不是一句話，關掉提示詞也擋不住，所以做成引擎的規則而不是開關。
- 每一個 `TaskDef` 宣告自己的段落 id，提示詞組照段落 id 覆寫。工坊的「能改與不能改」照這個顯示。
- 變數字典（2.9）：
  - 變數由宣告的人提供。外殼與功能都可能要提供（例：`{{district}}`），所以登記表放在核心（`k.prompts.vars`），功能照登記表的慣例登記。
  - 組裝時才算值。
- 任務鏈每一步存任務的**輸入**，給試跑用（PROMPTS 2.8）。只存在記憶體，最多五樓。

**和 ElondiaRPG 的對照**（`src/narrator/promptConfig.ts`、`compose.ts`、`prompt.ts`、`src/stores/prompts.ts`、`tavernPreset.ts`；只讀）：

| 項目 | ElondiaRPG | 我們 | 為什麼 |
|---|---|---|---|
| 預設放哪 | 程式裡的字串常數 | 資料檔 `engine/data/prompts/` | 三方比較要讀舊版的預設；世界包與 cpp-data 要能寫；不必派架構師改字 |
| 規則怎麼分 | 一份規則用幾個 XML 樣子的標籤分段（角色、框架、硬規則、執行、不要做的），中間一個文風的槽位 | **照搬分法**；每一段有 id | 13.3 的段落差異（`at: 'execution'`）與工坊的逐段顯示要靠 id |
| 文風 | 內建十幾種加自訂，接進槽位；可以同時開幾種 | 照搬（PROMPTS 6.6 的內建文風） | 同 |
| 自訂條目 | 每條有目標（敘事、成人、判定）、位置（system 或最後）、成人才用 | 照搬三欄；目標是任務 id | 同 |
| 整段覆寫 | 規則可以整段換掉 | 段落差異為主，也收整段；引擎接的部分照接 | 輸出格式與 H5 不能被蓋掉 |
| 不能改的 | 沒有，全部能改 | 硬規則是開關（H5 除外）；輸出格式、工具、退路由引擎接 | 第二批裁決第 7 條 |
| 巨集 | 三個（玩家名、語言、貨幣） | 變數字典的登記表（PROMPTS 2.9） | 變數多、由各功能提供 |
| 世界書 | 酒館格式加自己的擴充；常駐、關鍵字、旅行、關閉；成人旗標；預算 | 功能 `lore`（D5）；PROMPTS 第 9 節的欄位；預算 12,000 | 同思路，接到我們的掛點 |
| 排法 | 不變的放 system（規則、文風、常駐條目、指示），會變的放 user | PROMPTS 3.1 的順序與三個快取斷點 | 同思路，斷點更細 |
| 提示詞組 | 瀏覽器裡 `{ active, sets }`，隨時切換；設定有版本號與搬移 | 照搬；`format: 'cpp-promptset'`、`basedOn` | 同 |
| 內建的清理 | 一條正則剝掉 `think` 開頭的標籤 | 照搬，放在提示詞組的輸出清理（涵蓋 `think_nya` 這類） | 同 |
| 酒館的匯入 | 選 `prompt_order`（100001 → 100000 → 第一組）；條目可以挑進文風或自訂；整理巨集（註解、`trim`、`newline`、`user`）；正則只收 AI 輸出 | 選法照搬；條目整組匯進「匯入」區塊；巨集送出時才算；正則收玩家輸入與 AI 輸出 | PROMPTS 2.6 要保留預設的開關與深度 |
| 語言 | 有語言的變數 | 只有繁體中文（PROMPTS 2.12） | |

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

### D6　真的服務商寫在介面，用官方 SDK（Q1 已裁決：參考 ElondiaRPG；Q14、Q15 暫照建議）

- 選項：
  - A：寫在引擎的 `shell/ai/providers/`，用注入的 `fetch` 自己解析 SSE。
    - 好處：引擎自己就測得到。
    - 壞處：要自己維護各家的串流格式、錯誤型別、結構化輸出與快取的欄位；這些變得很快，各家官方也建議用 SDK。
  - **B（建議）：寫在介面的 `ui/src/ai/providers/`，用官方的 SDK**（`@anthropic-ai/sdk`、`openai`；Gemini 與 Vertex 用 `@google/genai`，Vertex 的服務帳戶用 `fetch`）。ElondiaRPG 也是這樣做。
- 決定 B 的內容：
  - 介面把它們當成 `ProviderFactory`，從 `GameOptions.providers` 注入。
  - 引擎只保留：`Provider` 介面、錯誤分類、備用模型的規則、連線測試的流程、來源的消毒（`sanitizeSources`）。引擎照舊不 import 任何套件。
  - **五家**（Q1）：引擎一次照五家設計；介面分兩張（M7-ai-providers 三家、M7-ai-providers-g 兩家，後者可以砍）。
  - 各家自己的設定放在 `ProviderSource.options`，引擎不解讀（思考深度、顯示思考、相容服務的思考參數寫法、自訂請求參數、快取標記、Vertex 的區域）。金鑰與服務帳戶的 JSON 放 `apiKey`，不放 `options`。
  - SDK 在第一次送請求時才載入。
  - 理由：
    - `ProviderHub.factories` 本來就留了注入點（provider.ts 第 2 行）。
    - 金鑰本來就只在介面。
    - SDK 的 `fetch` 選項讓測試一樣不必打網路。
  - 從瀏覽器直接連（Q14），SDK 要打開 `dangerouslyAllowBrowser`。
  - SDK 自己不重試（`maxRetries: 0`），重試由 `runTask` 管。
- **錯誤分類**：加 `auth`、`bad_request`、`rate_limit`、`overloaded`（M7-ai-core 第 1 項）；`rate_limit` 帶 `retryAfterMs`。
  - `rate_limit` 與 `overloaded` 和網路錯誤一樣：會重試、會換備用。
  - `auth` 與 `bad_request` 不重試、不換備用。
  - 這兩種的處理是暫定的，PROMPTS 2.13 要補。
  - 先看 SDK 的錯誤類別與 HTTP 狀態；只有沒有狀態的連線錯誤照**網址**給提示（https 連 http、本機要開 CORS 與私人網路、可能不接受瀏覽器直連）。
- **備用模型**（PROMPTS 2.13）：
  - 最後一次重試一定用備用。
  - 連線類的錯誤之後，剩下的每一次都用備用；發生在最後一次而且還沒用過備用時，多給一次。
  - 被拒絕不換。成人路由沒有備用。
- **現在的 Claude 模型**：
  - 不收 `temperature` 與預填，思考不能用 `disabled` 關、不收思考的預算，強制用工具會被拒絕。
  - 思考用 `adaptive`，要在思考欄顯示就要 `display: 'summarized'`（預設是 `omitted`）。
  - 每個任務的參數以 `effort` 為主（PROMPTS 2.13 要改「溫度等參數」那一句）；任務的 `effort` 優先，沒有才用來源的預設。
  - 介面有一張模型的能力表，認不得的模型照「現在的模型」處理。
  - 新建來源時的預設模型（第二批裁決第 8 條）：Anthropic 的新來源預設 `claude-sonnet-5-5`（有伺服器端的拒絕備援，不送 `effort` 時是 `high`）；便宜的任務（AI_TASKS 第 4 節標「小」的）用 `claude-haiku-5-5`（沒有伺服器端的拒絕備援，不送 `effort` 時是 `medium`）。
- **Anthropic 伺服器端的拒絕備援**（Q15）：
  - 預設打開，每個來源可以關；只對有這個功能的模型帶（能力表）。
  - 換了模型時，`done.model` 記實際回答的模型，任務鏈列顯示。
  - 它不離開 Anthropic；我們自己的備用模型照 PROMPTS 2.13「被拒絕不換」。
- 後果：
  - 介面多兩到三個套件；延後載入，沒用到的不下載。
  - Vertex 的服務帳戶要在瀏覽器裡簽 JWT（WebCrypto），金鑰檔照樣只在本機。

**和 ElondiaRPG 的對照**（`src/narrator/providers.ts`、`providerInfo.ts`、`connectionHint.ts`、`src/stores/settings.ts`；只讀）：

| 項目 | ElondiaRPG | 我們 | 為什麼 |
|---|---|---|---|
| 幾家 | 五家 | 五家（三家先做，兩家可以砍） | Q1 |
| 程式放哪 | 前端，和遊戲邏輯同一個專案 | 介面；引擎只有介面型別與規則 | 引擎不 import 套件 |
| SDK 與載入 | 官方 SDK，用到才 `await import` | **照搬** | 發布的檔不會因為五家變大 |
| 設定 | 每個來源每一家各留一份設定；思考深度、顯示思考、思考參數的寫法（照網址猜）、自訂請求參數、快取標記、區域 | **照搬**，放進 `options` | 切換服務商不丟金鑰；相容服務的差異很多 |
| 相容服務的預設網址 | OpenRouter、DeepSeek、智譜、通義千問、Moonshot、Ollama、LM Studio | **照搬清單**（網址對官方文件） | |
| OpenAI 與相容的差別 | `max_completion_tokens` 與 `include_usage` 只給 OpenAI；思考的增量從 `reasoning_content` 或 `reasoning` 讀 | **照搬** | 相容服務收到不認得的欄位會報錯 |
| 串流的形狀 | 只吐文字，思考與用量用回呼 | `AiEvent`（文字、思考、工具、結束） | 引擎的介面已經有；我們要工具與結構化輸出 |
| 重試 | SDK 預設的重試；沒有備用模型 | SDK 不重試；`runTask` 重試、換備用 | PROMPTS 2.13 |
| 錯誤 | 不分類；比對訊息文字給連線提示 | 照狀態與類別分類；提示照網址 | 重試與備用要靠分類；訊息文字會變 |
| 被拒絕 | 丟例外 | `done(refusal)` 加類別 | 任務鏈統一處理、不必每個呼叫的地方接例外 |
| 伺服器端的拒絕備援 | 只對名單裡的模型 | **照搬**；每個來源可以關 | Q15 |
| 思考 | 照模型名稱判斷；部分模型送 `disabled` | 能力表；現在的模型不送 `disabled`、不送預算 | 現在的模型會拒絕（ElondiaRPG 這一段對部分新模型會出錯） |
| 快取 | system 一塊、一個斷點 | 最多三個斷點（PROMPTS 3.1） | 前段比較長 |
| 用量 | 快取併進輸入 | 快取的讀與寫分開 | 用量統計要分開顯示 |
| 列模型、連線測試 | 有；測試只要它回一句 | 有；測三項（文字、結構化、工具） | 我們的任務要結構化與工具 |
| 金鑰 | 瀏覽器 | 瀏覽器（`cpp.ai.sources`），不進存檔、匯出、佇列快照 | 同 |

### D7　酒館預設：匯入時轉換，執行時只有一個轉接層（Q8 已裁決：樣本已入庫）

- 選項：
  - A：做一個「酒館模式」，執行時照酒館的規則組請求。這會變成兩套組裝，工坊的預覽、比較、檢查都要做兩份。
  - **B（建議）：匯入時轉換**。
- 決定 B 的內容：
  - studio 的 `st/` 把酒館的預設轉成我們的提示詞組（`cpp-promptset` 的「匯入」區塊），世界書轉成 `lore_entry`，正則轉成我們的正則，並出一份匯入報告：哪幾段照原樣、哪幾段改用遊戲的做法、哪幾段略過、為什麼。
  - 巨集**不在匯入時展開**，送出時由轉接層照組裝的順序算（`setvar`／`getvar` 只活在那一份請求）。
  - 執行時只有一個轉接層（M7-st-chat，在 `compose.ts`）：對話紀錄的轉接、`{{lastUserMessage}}`、聊天紀錄之後的條目與深度注入、巨集。
  - 預填在現在的 Claude 模型不收：轉成指示，或在報告裡寫「這一段對 Anthropic 無效」。預填只在「最後一條開著的條目是 assistant」時才算；兩份樣本都沒有。
  - **腳本一律不執行，不偵測、不分類**（第二批裁決第 3 條）：tavern_helper 的腳本與 SPreset 放程式碼的位置，照位置數個數，報告只寫「有 N 個腳本，未執行」；不看內容、不列名字與網址、不下載、不保存原文。SPreset 裡我們沒有對應的設定（含 `LogUpload`）只列鍵名、略過。
- 兩份樣本讀到的重點（細節在 dev/work/M7-st-import.md）：
  - 兩份都用 `prompt_order` 的 `100001`；聊天紀錄之後還有很多開著的條目（19、22 條），所以「聊天紀錄之後」要當成一種位置，不能只看深度注入。
  - Meowssiah 用 SPreset 自己的 `<<<|catgodml|menu|radio:...>>>` 標記做選單：匯入時變成條目的分組（radio 只能開一個），其他標記拿掉。
  - 兩份都帶 JS（Meowssiah 還有連外部網址的）：照上一條只數個數（Izumi 1 個、Meowssiah 5 個）。
  - 正則有一半以上是前端美化（替換成 HTML）：匯入但停用；有用後顧與具名群組的（JS 編得過）、有編不過的。
  - 有 17 萬字的設定 JSON 當成條目、1.7 MB 的腳本：要有大小上限。
- Q17 (c) 已裁決（腳本），其餘細項暫照建議；其餘照 PROMPTS 2.6。

### D8　載具是 L6 功能 `vehicles`；叫進戰鬥經過 summons 的兩個掛點（Q11、第二批裁決第 1、2 條；打爛之後的處理暫定 Q29）

- 使用者的裁決：
  - Q11：不做買二手（「二手車店」只是另一家賣比較便宜、比較弱或改裝過的同款的店）、不做拖車、不做叫車的費用（隨時叫得到自己的車）；車有兩件事：①快速旅行，每台車一個參數決定速度；②臨時倉庫。
  - 第二批第 1 條：**叫進戰鬥當掩體保留**（編隊：2 行動點、每場一次、耐久照車；野薔薇的「橫車」也用到）。車要能被打爛，「打爛之後」取最小的處理。
  - 第二批第 2 條：**改裝保留但簡化**，像詞綴，每台最多 3 個。
- 現在的設計：
  - 新功能 `vehicles`，不併進 mech、transit、home 或 summons：它要自己的內容種類（`vehicle`、`vehicle_mod`、`vehicle_shop`）、存檔（`ext.vehicles`）與規則表；L6 功能之間不 import。
  - 快速旅行照 transit 的計程車寫：出發與抵達兩份報告、觸發點 `vehicle_drive`、用 world 的 `move` 效果。存檔規則 `fastTravel` 關掉時不能用。
  - 後車廂照 home 的儲物「以種算」，但程式各寫各的（不 import home）。
  - 車店、修車廠用 world 的條件 `at_facility` 認：一筆 `vehicle_shop` 對到一種設施，賣車（`sells`）或做改裝（`mods`）；修車廠是規則表的 `repair_at`（預設 `gas_garage`）。
  - **叫進戰鬥**：summons 宣告兩個掛點（`declare module` 補在核心的 `HookMap`，照 transit 的 `transit.passengers`）：
    - `summons.vehicle`（問）：`unit.ready` 時問「這個人這一場叫得來哪一台車」，vehicles 對主角、學會編隊、現在開的那一台沒打爛時回答 `{ ref, name, hp }`；summons 寫進自己的 `ext.summons.vehicle`，`vehicle.call` 照舊。
    - `summons.vehicle_end`（告訴）：戰鬥結束時，summons 照 `BattleCover.tag` 判斷叫進來的那一格掩體還在不在，告訴回答者 `{ ref, wrecked }`；vehicles 回一筆 `vehicle.wreck` 變更與一行報告，接在戰鬥結束的報告上。
  - **核心補 `BattleCover.tag`**（M7-gaps-core）：遮蔽上的記號，補位時跟著格子走、被打成暴露時清掉。這是判斷「那台車打爛了沒有」最小的核心改動；不加的話，summons 要自己追補位，會很脆。
  - 掩體的耐久用 `[0, hp]`：打穿直接變暴露（ITEMS 14.3）。耐久不存檔，每一場都是滿的。
  - **打爛與修理**（暫定，M7-plan Q29）：打爛的車不能開、叫不來、`has_vehicle` 不成立，後車廂照用；到修車廠付買價 ×0.15 當場修好。沒有養車費、拖車、自己修。
  - **改裝**：`vehicle_mod` 一筆一種詞綴（`trip_mult`、`cargo_add`、`cover_add`），每台最多 3 個、不重複；野薔薇的折扣是規則表的 `mod_discounts`（條件加倍率）。
  - 條件 `vehicle_owned`（事件與任務用）與 **`has_vehicle`**（現在開的那一台載得下機甲、沒打爛）。mech 的「放上車」本來就問 `has_vehicle`，vehicles 註冊之後就接上；mech 一行都不改。
- 選項（叫進戰鬥怎麼接）：
  - A：vehicles 在 `unit.ready` 直接寫 `ext.summons.vehicle`。少一個掛點，但兩個功能共用一塊資料的形狀，打爛的判斷還是要讀 summons 的 `uses`。
  - **B（決定）：summons 宣告「問」與「告訴」兩個掛點**。資料的形狀與判斷都留在 summons，vehicles 只回答；第二個會叫東西進來的功能（例：之後的坐騎、夥伴的車）也接得上同一個掛點。
- 後果：
  - summons 多一個檔與兩個掛點；`vehicle.call` 的 `raiseCover` 多帶 `tag`。M1、M3 的 summons 測試照舊（單位上已經有 `ext.summons.vehicle` 時不問掛點）。
  - 設計書：COMBAT 9 節、SKILL_TREES「編隊」、ENEMY_ROSTER「橫車」照舊；ITEMS 14.3、CRAFTING 15.6、DATA 7.6、DISTRICTS、SITES、STORY_QUESTS 與 QUESTS 的改裝折扣要改，清單在 M7-docs B 段。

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

### D11　生圖：引擎管任務、佇列與版本，介面管服務與存圖（使用者 2026-12-04 追加；Q19、Q23、Q24 已裁決，其餘暫照建議）

- 背景：使用者要把生圖完整排進 M7，要有佇列，正文插圖要能在生成前後進階微調。設計書 PROMPTS 第 10 節只寫了兩個任務、分頁的項目與路由；引擎裡完全沒有。參考 ElondiaRPG（`docs/PORTRAITS.md`、`src/narrator/imageInfo.ts`、`imageProviders.ts`、`sceneInfo.ts`、立繪與插圖的 store）。
- **分層**（照 D6）：
  - 引擎 `shell/image/`：型別、兩個 AI 任務（`image_prompt`、`storyboard`）、組提示詞、路由、**佇列**、版本、自動觸發；核心掛點 `image.subject`（各功能回答「這個人長什麼樣」）。
  - 介面 `ui/src/ai/image/`：三家服務的介接（`ImageProviderFactory`）、存圖（`ImageStore`，IndexedDB）、佇列快照的存取、畫面。
  - 圖的位元組在引擎裡只是不透明的值，引擎不碰 IndexedDB 與 `fetch`。
- **佇列放哪**：
  - 選項：
    - A：放介面的 store。畫面好接；可是重試的分類、速率、讀檔與回退時哪些工作失效、預處理要用的報告與人物，都是引擎的知識，介面要重做一份，而且測試要有 DOM。
    - **B（建議）：放引擎的外殼**。和 `runTask`、`Limiter`、錯誤分類同一層；介面注入服務與存放、訂閱狀態、存快照。
  - 決定 B。佇列**不進 `GameState`、不進存檔**，不改遊戲狀態（生圖不是遊戲規則；回退與重擲不該因為圖而不同）。
  - ElondiaRPG 沒有真的佇列（每一張各自一個 promise 串、取消用 AbortController、關頁面就沒了），這一塊是我們自己的設計。
- **佇列的規則**：
  - 狀態：排隊、預處理、等你確認、等空位、生成中、完成、失敗、取消、暫停。
  - 操作：取消（生成中的中斷）、重試、調順序（只能動還沒開始的）、暫停與繼續、確認（等你確認的那一張帶著修改送出）。
  - 並行：整體預設 2；每個服務照能力表的上限與最短間隔。被限流照服務給的等待時間，最多重試 3 次；金鑰錯與請求錯不重試。
  - **關頁面或讀檔之後**：介面在每次變動後存快照（不含圖、不含金鑰）；還原時這一局沒做完的**全部暫停**，玩家按「繼續」才跑；別的局的丟掉；被回退的紀錄的插圖取消。理由：自動續跑會在玩家沒注意時花錢，成人的圖也可能在不對的場合跑出來。
- **全員成年**（H5；DECISIONS 2026-12-04「生圖的負面提示詞」與「M7 第二批裁決」第 5～7 條）：
  - 模板與負面提示詞的預設**不寫**未成年、幼態類的標籤（較弱的模型會被這些標籤吸走注意力）。
  - H5 是**引擎固定的規則，沒有開關**（D4）：組提示詞時照人物資料固定接上年齡段與成年體型的標籤（不靠預處理）；人物資料的年齡小於 18 不畫；預處理與分鏡的規則最後由引擎接「所有人物都是成年人，寫成年的體型」，提示詞組與匯入蓋不掉。
  - **沒有送出前的詞表檢查**：我們不做內容審查，交給服務商（第二批第 5 條）。
  - 不寫血腥（H16）：是玩家可關的硬規則開關；負面提示詞的預設不放血腥類的標籤（第二批第 6 條）。
- **路由**：立繪走一般（玩家在進階裡明確選才走成人）。紀錄插圖：非成人的紀錄評級上限 general、走一般；成人場景的紀錄 explicit 那幾張走成人。成人路由要設一個能收成人的服務；沒有就那幾張失敗。預處理與分鏡走文字那邊的路由（成人的走 `AiSettings.adult`）。生圖沒有備用。
- **版本**：鍵 `<局>:<對象>`，每一版 `~<時間>`，最多 8 版，目前那一版不會被刪；紀錄插圖的鍵帶報告的戳記（回退之後報告的 id 會重用）。總量上限預設 500 MB，超過從最舊的非目前版本刪。
- **各家服務支援的參數**（介面的能力表；引擎照它夾參數、介面照它灰掉欄位）：

  | | ComfyUI（本機） | NovelAI | OpenAI 圖片 |
  |---|---|---|---|
  | 怎麼接 | `fetch`：送流程、輪詢結果、取圖、中斷 | `fetch`：送出、回一個壓縮檔 | `openai` SDK 的產生與編輯 |
  | 負面提示詞 | 有 | 有 | 沒有 |
  | 種子 | 有 | 有 | 沒有 |
  | 步數、cfg、取樣器、排程 | 有（看模型） | 步數、scale、取樣器 | 沒有 |
  | 尺寸 | 自由（8 的倍數） | 固定幾種 | 固定三種 |
  | 模式 | 設定組：Checkpoint、UNet 分開載入、自訂工作流程（`%佔位%`）；LoRA、高解析修復（照 ElondiaRPG） | 模型與取樣器 | 模型 |
  | 圖生圖（強度） | 有（Checkpoint、UNet；自訂流程要有 `%image%`、`%denoise%`） | 有 | 有（編輯） |
  | 局部重繪（遮罩） | 有（Checkpoint、UNet；自訂流程要有 `%mask%`） | 有（專用模型） | 看模型 |
  | 參考圖 | 沒有（要用的話寫死在自訂流程裡；照 ElondiaRPG） | 沒有 | 最多 4 張 |
  | 一張多人分開描述 | 沒有 | 有（每人一段、中心點） | 沒有 |
  | 成人路由 | 可以 | 可以 | 不可以 |
  | 同時幾張 | 1 | 1 | 2 |
  | 預處理產生 | 標籤 | 標籤 | 英文句子 |

- **一般模式與進階模式**（介面；第 38 張）：

  | | 一般 | 進階 |
  |---|---|---|
  | 在哪 | 紀錄的「插圖」、立繪框的按鈕 | 從圖上的「進階」打開的工作室 |
  | 生成前 | 按了就排進佇列 | 先只跑預處理或分鏡：每一張的標籤或句子、場景、人物、負面、尺寸、種子、步數、cfg、取樣器都能改，再送出；或在設定開「預處理完先等我確認」 |
  | 生成後 | 重畫（新種子）、微調的預設（小幅變化、換表情、修正崩壞、自己寫一句；要服務支援圖生圖）、上一版與下一版、設成目前、刪這一版 | 把那一版的提示詞與參數帶進來改；種子沿用或指定；圖生圖（強度）；局部重繪（畫遮罩）；指定立繪當參考（服務支援時）；上傳一張當起點；版本清單（每一版的參數）；設成目前 |
  | 服務不支援的 | 不顯示那顆按鈕 | 欄位灰掉，寫「這個服務不支援」 |
  | 負面提示詞 | 不顯示 | 顯示組好的全文；這一張自己加的可以加、可以刪；預設的那一段在工坊改 |

- **觸發**：預設全部手動。設定可以開：第一次出現、還沒有立繪的人自動排一張；紀錄自動插圖（關、只有成人場景、全部；一次 1～4 張或照長度）。背景 M7 不生（ElondiaRPG 的背景也是離線做好的素材）。
- **和 ElondiaRPG 的對照**：

  | 項目 | ElondiaRPG | 我們 | 為什麼 |
  |---|---|---|---|
  | 服務 | ComfyUI、NovelAI、OpenAI 圖片，全部 `fetch` | 同三家；OpenAI 圖片用已經有的 `openai` SDK | |
  | 預處理 | 三種寫法（標籤、英文句子、JSON），回來的字照模式清理 | 照搬兩種（標籤、句子，照服務的能力表決定） | |
  | 分鏡 | 回 `after`、評級、場景、人物（最多 4）；張數自動 1、照長度、2～4，手動最多 6 | **照搬** | |
  | 立繪的資料 | 一個樣板填名字、種族、外觀、裝備…… | 核心掛點 `image.subject`，各功能回答；標籤對照是資料 | L6 功能不能互相 import；第二、第三個功能也接得上 |
  | 年齡 | 負面提示詞的預設沒有年齡類標籤 | 同（裁決）；加上人物資料的固定標籤、小於 18 不畫、引擎接的 H5 那一句（沒有開關）；不做送出前的詞表檢查 | H5；第二批第 5、7 條 |
  | ComfyUI | 設定組、三種模式、`%佔位%`、LoRA、高解析修復、`/object_info` 的下拉、從流程匯入、節點檢查 | **照搬思路**，程式自己寫（M7-plan 第 39 張） | 第二批第 4 條 |
  | 版本 | IndexedDB、每張 8 版、記提示詞與種子、從哪來 | **照搬**；加報告的戳記 | 我們的報告 id 回退後會重用 |
  | 微調的預設 | 小幅變化、換表情、修正崩壞、自己寫 | **照搬思路**，強度與文字自己定（資料） | |
  | 進階 | 改描述、只預處理、改最後的提示詞、負面、種子、圖生圖、遮罩重繪、設成目前 | **照搬**，加尺寸、步數、取樣器、參考圖 | 使用者要求 |
  | 佇列 | 沒有 | 引擎的佇列（上面） | 使用者要求 |
  | 成人 | 成人場景改用另一個服務；非成人的紀錄只畫 general | **照搬** | PROMPTS 10.2 |
  | 背景 | 離線做好的素材 | 同（M7 不生） | |

- 後果：
  - 引擎多一個外殼的模組與一個核心掛點；佇列與版本不進存檔，重播與冒煙不受影響。
  - 介面多 IndexedDB 的存圖與三家服務；ComfyUI 照 ElondiaRPG 的整套流程，單獨一張（第 39 張）。
  - 設計書要補的在 M7-docs B 段「生圖的改法」與「硬規則的改法」；PROMPTS 10.2 的 H5 那一條要照裁決改。
- **第三次修訂補**（TS 線）：
  - `ImageSubjectPart.facts` 每一條可以標 `adult: true`（性別、私處、器官）。只在成人路由而且「身體的私密描寫」開著時進提示詞。
  - 立繪的版本記下人物資料的指紋（`sheet`），`Game.images.stale(key)` 告訴介面「身體變了」。
  - 不自動重畫（Q38）。
  - AI 寫正文的外觀（`shell/ai/people.ts`）本來就是每次即時讀 `look`，不必改。

### D12　TS 系統：身體的接縫進核心，療程與手術是 L6 功能 `bodywork`（使用者 2026-12-04 追加；Q30～Q38 待裁決）

- **背景**：
  - PLAN 3.1 第 48 行：蜜腺生技好感夠高開放療程，慢慢改身體部位，也能一併調整類型；好感更高可以做生殖器拆裝手術。
  - 前置 `look.body` 在 M6 做完：十四欄，值是中文詞，陣列的順序就是級數（W51）。效果 `body_step` 一次一級，只改主角。
  - `look` 的主人是 creation（`actor.ext.profile`，整格用 `actor.ext` 換）。npcs 自己抄了一份欄位表，由測試對齊。
  - 私處的格照**性別**定（女 vulva；男、男娘、TS penis；扶他兩者）。性別存在 `actor.gender`，**沒有任何變更能改它**。
  - 性別決定事件的版本（`core/rules/versions.ts`）。
- **選項**：
  - **A　效果都由 creation 提供**：bodywork 寫事件或報告，用 `body_step` 一級一級改。
    - 好處：不動核心。
    - 壞處：
      - bodywork 讀不到欄位表與現在的值，報價、天數算不出來（L6 不能 import creation）。
      - 器官與性別沒有效果可以改。
      - 第三個想讀身體的功能（生圖、之後的夥伴）又要再抄一份表。
  - **B　欄位表進核心，讀寫走核心掛點**（決定）：
    - `core/types/body.ts`（L0）放：
      - 十四欄、私處兩組的值、器官 `penis`／`vulva`；
      - 每種性別的預設器官 `DEFAULT_ORGANS`。
    - `core/rules/body.ts`（L4）放純函式：級數、預設值、往目標走一級、差幾級、`organsOf`。
    - 三個掛點：
      - `body.of`：這個人的身體現在是什麼，回 `BodySheet`。
      - `body.patch`：把身體改成這樣要哪些變更；歸我管就回變更或原因，不歸我管不回答。
      - `body.block`：任何功能都可以擋。cyberware 在私密部位還有義體時擋器官的變更。
    - 一個人的身體只歸一個功能管：M7 只有 creation 替主角回答。之後夥伴要做，npcs 回答同兩個掛點就好，bodywork 不必改。
    - 核心變更 `actor.gender`（validate 照 `GENDER_IDS`，claims `actor:<id>:gender`）。
    - `look.private.organs`：有寫時私處的格照器官，沒寫照性別。舊存檔、建角都不變，不必遷移。
  - **C　把 `look` 搬進核心的 `Actor`**：
    - 好處：最直接。
    - 壞處：
      - `Actor` 的骨架只放檢定與報告要讀的最小欄位（`core/types/state.ts` 的註解）。
      - 搬家要改存檔版本、遷移、creation 與 npcs 的大半。
      - 和「外觀是功能的」這條既有的分工（0021 第七節）衝突。
    - 不選。
- **器官與性別**（Q35 建議 (a)）：
  - 相容表放在 `bodywork_rule.fit`（資料，世界包可以改）：
    - 只有陰莖 → 男、男娘、TS；
    - 只有陰部 → 女、TS；
    - 兩者 → 扶他。
  - 手術之後原本的性別還相容就不變；不相容時只剩一個就自動換，兩個以上由玩家選。
  - 事件的版本從下一件起照新的性別。內海的化身（`ext.deck.avatar`）不受影響。
- **時間怎麼走**：
  - 療程每 7 天每一格長一級：bodywork 在 `time.passed` 回答報告草稿，一級一拍，帶觸發點 `body_change`。
  - 人在副本裡時照 bills 的 G3（0016）先記著，出來之後補。
  - 不用亂數：長的時刻只看開始的時間，重擲、讀檔都一樣。
- **門檻與篩選都是資料**：
  - 好感、敵對值用既有的條件（`favor`、量表），寫在 `bodywork_rule`。
  - 手術要開著的篩選標籤（「身體的私密描寫」、「性別流動」）也列在規則表。
  - 身形療程不受篩選（`look.body` 本來就不受）。
- **描寫與生圖**：都即時讀現在的身體，不另外存描述。
  - AI 正文的外觀、成人描寫（`adultLookText` 改照器官）、`image.subject` 都跟著變。
  - 「長合中」「術後休養」是兩個狀況，只給描寫，沒有數值。
  - 立繪看指紋提示重畫（D11 第三次修訂補）。
- **硬規則**：
  - 全員成年（H5）照舊：所有值都是成年的身體，「小」「平」只指尺寸。
  - 療程與手術的文字只寫身體的感覺與結果，不寫手術的過程與血腥（H16，照現在診所的尺度）。
- **工單**：M7-plan 第 40～44 張。
  - 40 核心（cpp-architect，M）。
  - 41 creation、npcs、cyberware 接上（M）。
  - 42 `features/bodywork`（L）。
  - 43 資料（S）。
  - 44 介面（M）。
- **後果**：
  - 核心多一個 L0 檔、一個 L4 檔、三個掛點、一種變更。creation 照舊匯出同樣的名字，畫面與資料不必改。
  - 欄位表只剩核心一份（npcs 的那一份拿掉）。
  - 性別第一次會在遊戲中途改變。讀 `.gender` 的 15 個檔先看過一遍（表在 M7-ts-core 步驟 5）。都是當下讀；只有場景結束時記一筆 `look_gender`，那是當時的紀錄，不必改。有沒有別的地方把性別存進 ext 或旗標，由第 40 張再找一遍。
  - 可延後：
    - NPC 的療程（M7-ts-npc）；
    - 車庫生技的機械殼路線；
    - K 那種維持劑（Q33 (b)）；
    - 療養院的事件與台詞。

### D13　聲音的接口：固定的聲音槽，外殼照固定表推，播放層在介面（第四批裁決 Q39～Q43 之後改寫）

- **背景**：
  - PLAN 3.1 把動畫特效、背景音樂、音效排在潤色。使用者要這次先做「接口」：引擎發出聲音的語意事件；介面有播放層（BGM 照場景、地點、戰鬥切換，音效照事件，音量與開關，手機的自動播放，預載與快取）；世界包或資料能指定音檔，玩家可以替換。
  - ElondiaRPG 沒有任何聲音的程式，沒有可以照搬的。
  - 引擎已經有的語意：報告的拍子有 `tag`（戰鬥事件，直播的亮點與成就已經在聽它）；報告有 `kind`、`changes`；活動的登錄表知道現在在打仗、在網內、在成人場景還是在委託裡。
  - 草稿（第三次修訂）的做法是資料驅動：四種內容（`audio_asset`、`cue_rule`、`bgm_rule`、`audio_rule`）、拍子選填的 `cue`、掛點 `audio.mood`。使用者第四批裁決 Q40 要「聲音的位置先定好、固定下來」「任務或事件的資料不能自己指定播放聲音」，Q41「音樂先不放」，所以改寫。
- **選項**：
  - A　每個功能在報告裡寫 `cues`：五十多個功能都要改；改一個音要改程式。不選。
  - B　外殼照**資料的規則**推（草稿）：世界包能改「哪一拍放哪個音」。和 Q40 的「固定下來」相反。不選。
  - **C　外殼照引擎的固定表推，資料只決定「每一槽放哪個檔」**（決定）：
    - 槽是一張固定清單（`AUDIO_SLOTS`）加四族（區的白天與夜晚、設施種類、區域狀態）；素材的 id 就是槽的 id。
    - 拍子、整份報告、活動對到哪一槽寫成 L2 的常數表（`BEAT_SLOTS`、`ROLL_SLOTS`、`REPORT_SLOTS`、`ACTIVITY_MUSIC`）；地點與戰鬥的順序寫在外殼的 `musicFor`。
    - 不做拍子的 `cue`、`audio.mood`、`bgm_rule` 的條件：任務、事件、劇情都改不到聲音。
  - D　全部做在介面：世界包蓋不到素材的對照，無頭環境測不到。不選。
- **兩種內容放核心 L2**（`core/content/audio.ts`，owner `core`，都可蓋）：`audio_asset`（一槽放哪個檔）與 `audio_rule`（淡入淡出、上限、夜晚的時段、預設音量、播放層的上限）。理由：聲音不是遊戲規則，不必是 L6 功能；世界包要能蓋（D2）；外殼的純函式要讀它們。
- **活動的 kind 只是字**：`ACTIVITY_MUSIC` 的鍵是功能登記的活動名字，核心不 import 功能；測試確認裝了全部功能時每一個都真的有人登記。活動的 `order` 不一定是巢狀的順序（深海 52 裡的竄網 50），表上用 `over` 表示「外層蓋過內層」。
- **族的對象不是引用**：核心包沒有區；寫了不存在的區只是不會出聲（清單標 `orphan`），不擋世界包（同 ADR 0025 對區的處理）。
- **不進存檔、不用遊戲的亂數**：音效提示與候選的槽都是外殼從報告與狀態算的；一個提示一槽，不必挑。讀檔、回退不放音效（播放層只吃新提交的報告）。
- **播放層在介面**（`ui/src/audio/`）：後端介面（Web Audio，測試用假的）；四個頻道加總音量；淡入淡出、循環點；音效的同時上限與冷卻；第一次互動才解鎖、背景靜音；預載群組、有上限的解碼快取；網址的順序是玩家換的在前、再來是素材（世界包蓋過的就是包裡的）；空槽安靜；合成音只給音效與介面音。
- **素材**（Q41、Q42）：repo 只放對照與內建的合成音（`synth:<名字>`）。M7 的音效與介面音全部是合成音，音樂與環境音的槽留空。真的音檔放 repo 外（潤色）。玩家可以換任何一槽（IndexedDB，合計 200 MB）；世界包只改對照、不帶音檔。
- **最高準則**：玩家的檔與世界包的聲音素材原樣用；`validate` 只查格式（是不是一槽、欄位、播放層讀不讀得了那種網址）。授權只對內建資料要求，寫在第 46 張的資料測試，不在載入流程（草稿寫「沒有授權欄擋下」，改掉）。
- **工單**：M7-plan 第 45～48 張。45 核心與外殼（cpp-architect）；46 資料（cpp-data）；47 播放層（cpp-ui）；48 設定頁、素材頁、靜音鍵、製作名單、聲音紀錄（cpp-ui，派工前另寫）。
- **後果**：
  - 核心多兩種內容與幾張常數表；外殼多一個模組與 `Game.audio`。`TimelineBeat` 不動，沒有新掛點。
  - 加一槽要改程式（核心的表、AUDIO.md、DATA 第 17 節），資料與世界包加不了。
  - 介面多一個 store 與播放層。`stores/engine.ts` 只加一個轉呼叫的小物件。
  - 自動播放在 iOS 的行為 CI 測不到：要一份手動的檢查清單，放在第 47 張的回報。
  - 可延後：真的音檔與下載腳本、動畫特效（照同一組槽的 id 接）。語音不做（Q43）。

## 後果

- 開局要先決定疊哪些包，存檔多一個選填的欄位 `packs`。沒有玩家的包時，行為和現在完全一樣：重播固定檔、冒煙都不必重錄。
- 編輯器的表單完全由資料驅動。欄位表和 `validate` 不一致時，一致性測試會紅，不會在玩家面前才發現。
- 欄位表約 146 張，是 M7 最大的工作量（M6-M7-scope 第 4 節的風險）。拆成五張資料工單，加上 `PENDING` 清單追進度。
- AI 工坊與酒館匯入都建立在同一種提示詞組的格式上；組裝只有一套。
- 介面多兩到三個官方 SDK（用到才載入）與 IndexedDB 的存圖；引擎照舊沒有任何套件。
- 生圖的佇列與版本在引擎的外殼，但不進存檔。
- `engine/src/studio/` 是新的一層，cpp-feature 可以寫，但它不是遊戲規則：不被 `FEATURES` 安裝，引擎的其他地方也不能用它。
- TS 系統讓性別第一次能在遊戲中途改變：核心多 `actor.gender` 與身體的三個掛點，欄位表只剩核心一份（D12）。
- 聲音的提示與挑選都不進存檔、不用遊戲的亂數；槽是固定的，資料只改對照；repo 不放音檔，M7 的音效全部用合成音、音樂先不放（D13）。
- 第三次修訂讓 M7 從 18 步變 21 步（Q39 選 (b) 時是 20 步）。工作量多約 21%：TS 約 11%，聲音約 9%。

## 待使用者裁決（照 dev/work/M7-plan.md 第 5 節）

| 題 | 狀態 | 影響這一份的哪裡 |
|---|---|---|
| Q1 | **已裁決**（參考 ElondiaRPG：五家；預設 Sonnet 5.5，便宜的任務 Haiku 5.5） | D6 |
| Q3 | 暫照建議 | D3、D9：規則表怎麼編、七項「之後」 |
| Q4 | 暫照建議 | D2：世界包存在哪、能不能中途換 |
| Q5 | 暫照建議 | D2：逐筆剔除 |
| Q6 | 暫照建議 | D3：欄位表放哪、誰寫 |
| Q7 | 暫照建議 | D1：studio 目錄 |
| Q8 | **已裁決**（樣本已入庫） | D7 |
| Q9 | 暫照建議 | D2：拆 CORE_PACK |
| Q10 | **已裁決**（參考 ElondiaRPG） | D4 |
| Q11 | **已裁決**（簡化；第二批加回叫進戰鬥與改裝） | D8 |
| Q14 | 暫照建議 | D6：瀏覽器直連 |
| Q15 | 暫照建議 | D6：Anthropic 伺服器端的拒絕備援 |
| 生圖的負面提示詞 | **已裁決** | D11：不寫年齡類標籤 |
| Q16 | (a) **已裁決**（保留編隊的掩體）；其餘暫照建議 | D8：賣回價、後車廂、能去哪 |
| Q17 | (c) **已裁決**（腳本只數個數）；其餘暫照建議 | D7：SPreset 的分組、輸出標籤 |
| Q19 | **已裁決**（ComfyUI 照 ElondiaRPG） | D11 |
| Q23 | **已裁決**（不做詞表檢查；H5 引擎固定；其他硬規則可關；匯入不攔） | D4、D11 |
| Q24 | **已裁決**（負面提示詞預設不放血腥標籤） | D11 |
| Q18、Q20～Q22、Q25～Q28 | 暫照建議 | D11：服務、存圖、自動、佇列還原、背景、並行、用量、評級上限 |
| **Q29** | **要使用者確認** | D8：打爛之後的處理（暫定：不能開、叫不來，到修車廠付買價 ×0.15 當場修好） |
| **Q30～Q34、Q36** | **要使用者決定**（第三次修訂） | D12：入口與門檻、週期、費用、副作用與可逆、手術的條件、男性主角的受體 |
| **Q35** | **要使用者決定**（M7-ts-core 的前置） | D12：器官與性別怎麼對（建議 `organs` 加相容表、玩家選） |
| **Q37、Q38** | **要使用者決定** | D12：NPC 適不適用（建議只做主角）；篩選、描寫、生圖（建議即時讀、不自動重畫） |
| Q39 | **已裁決**（放 M7 第 18～20 步） | D13 |
| Q40～Q43 | **已裁決**（第四批：固定的聲音槽、不做拍子的 `cue`；音效用合成音、音樂先不放、授權照建議；玩家可換任何一個音、世界包只改對照；第一次互動才出聲、背景靜音、預設音量、不做語音） | D13；實作的讀法見「實作補記：M7-audio-core」 |

## 實作補記：M7-gaps-core

不變式 1350～1354。驗收測試是 `engine/tests/core/M7-gaps-core.test.ts`。另外寫了兩個 pending 檔給下游：`engine/tests/pending/M7-gaps-feature.test.ts`（22 條）與 `engine/tests/pending/M7-vehicles.test.ts`（41 條）。

**第 1 項 `GridUse.auto`。** 核心只存、只傳，不替任何用途自動執行，代按由介面決定。
- 工單沒列到 `core/grid/people.ts`，但也改了它。站在格子上的人的 `uses` 是 AI 給的，讀回來時只留 `auto: true`，`auto: false` 不寫出來，和不寫是一樣的。
- 人不在旁邊時，`block` 換成核心的那一句，`auto` 照留。介面只有在 `block` 是 null 時才代按，所以不會誤觸。

**第 2 項 `BattleHull.parts`。** 由掛上的功能寫，核心只存，`dropHull` 時跟著拿掉。
- 工單沒要求格式檢查，這裡加了：`hullInitProblems`、`hullStateProblems` 會查是不是陣列、每一筆的 `id`、`name` 是不是非空字串、`desc` 是不是字串、`id` 有沒有重複。
- 理由是 `parts` 會進存檔的戰鬥快照。壞資料應該在讀檔時就說清楚，不要等到畫面上才出事。

**第 3 項 `SaveRules.prOffset`。**
- 選項：(a) 加 migration 並升存檔版本；(b) 照 `dcOffset` 的做法，`sanitizeRules` 一律補值。
- 決定：(b)。舊存檔讀進來就補上，存檔版本不變，重播固定檔也不必重錄。
- 預設五個難度照 `DIFFICULTY_PR_OFFSET`（−1、−1、0、+1、+2），玩家寫的值不算數。`custom` 夾在 `CUSTOM_PR_OFFSET_RANGE`（−3～+3 的整數），壞值當 0。
- 這一欄是必填，所以工單沒列的 `core/types/state.ts`、`core/state/blank.ts`、`core/state/coreChanges.ts`（遮蔽記號的快照檢查也在這裡）也一起改了。
- 核心不讀它，讀它的是 opinion（M7-gaps-feature 第 8 項）。

**第 4 項 `BattleCover.tag`。**
- `raiseCover` 加了第五個參數。帶了就寫上；沒帶時保留原本的，因為工兵補一格車的掩體，車還是那台車。
- 暴露的格子不寫 tag：升完還是 0 級時拿掉；`hurtCover`、`lowerCover` 打成或拆成暴露時清掉。所以「掩體被打爛」等於「這一格沒有 tag 了」，車的功能不必自己追。
- 已知的漏洞：netcombat 的 `crowd.ts` `endRally` 直接把 `level` 設回 0，沒有經過 `hurtCover`，所以不會清 tag。目前內海沒有人帶 tag 立遮蔽，不會出事；cpp-feature 下次碰 crowd 時，在 `was === 0` 的分支補一行 `delete c.tag`。

**第 5 項 `indoor`（新增，工單沒有；DECISIONS M7 第三批第 4 項「室內叫不來車」要的）。** `SheetDef.indoor`、`SpecialMapEntry.indoor` 都是選填的布林，`isIndoor(map, sheet)` 是唯一的判斷：圖有寫就用圖的，否則看地圖，都沒寫就是室外。
- 選項 A：每個發起戰鬥的地方都寫 `field.indoor`。會漏，新的發起點也要記得寫。
- 選項 B：`setupBattle` 自己去問 grid。battle 與 grid 同在 L5，grid 已經 import battle 的型別，battle 再 import grid 就成了循環。
- 選項 C（採用）：用 `indoorHere(k, state)` 問玩家站的那一張圖。車的功能在 `unit.ready` 或叫車的條件裡自己問。
- 後果：任務用 `combat.map` 換了戰場時，室內室外仍照玩家站的地方判斷。生成的地圖沒有這一欄，一律室外。DATA 的 special_map 與圖的欄位表要補這一欄。

**pending 測試的讀法。**
- M7-gaps-feature：工單字面沒寫死的六條讀法寫在檔頭，包括報告的 data 是哪一拍、永晝園的出口鈴改成 [1, 2, 3]、sink 的 from、換彈的 costTags 是函式等。
- M7-gaps-feature 第 3 項（questMarkers 帶設施上的任務點）甲二還沒做，pending 測試照常要求。
- 搬進主套件時要一起改的既有測試：
  - `tests/features/M6-fix-views.test.ts` 的 markersOfSheet：用 `toEqual` 比，多了 `used`、`kind` 之後要跟著改。
  - `tests/features/M6-areas.test.ts` 的 sites.loot：多了 `auto: true` 之後要跟著改。
- M7-vehicles：匯出名稱、視圖的形狀與錢的格式寫在 `dev/work/M7-vehicles.md` 文末「匯出與視圖的形狀」。測試的數字照工單算：
  - 賣回 10,290，打爛了的賣回 5,540
  - 修車 4,750
  - 打 8 折的車頂架 1,630

## 實作補記：M7-ai-core

不變式 1355～1362。驗收測試是 `engine/tests/shell/M7-ai-core.test.ts`（35 條）。另外寫了一個 pending 檔給 M7-ai-providers：`ui/tests/pending/M7-ai-providers.test.ts`。

**錯誤的分類。**
- `auth` 給玩家看的是固定的 `AUTH_ERROR_MESSAGE`（**暫定**），服務商的原話放在 `details` 最前面。
- `bad_request` 是 `BAD_REQUEST_PREFIX` 接服務商的訊息（**暫定**）。PROMPTS 2.13 只寫了逾時與網路錯誤的句子，這兩句要回寫。
- 介面不逐一判斷分類，只顯示 `message`。目前 `ui/src` 沒有 switch `AiErrorKind`。

**rate_limit 的 retry-after。**
- 用注入的 `TaskEnv.sleep` 等，測試不必真的等。等的時候不佔同時跑的名額。
- 超過 60 秒（`RETRY_AFTER_MAX_MS`）就不等，這個來源也不再重試，照 `onExhausted` 處理。不等不重試，是因為讓玩家盯著畫面等一分鐘以上，比直接用規則代替更糟。
- 下一次換到備用模型時不等，限流的是主要的來源。

**備用模型的三條規則（暫定讀法）。** PROMPTS 2.13 的字面是「自動重試的最後一次改用備用模型；逾時與網路錯誤也直接換備用的。被服務商拒絕時不換」。我們的做法：
1. 重試 ≥ 1 次的任務，最後一次用備用。
2. 連線類的錯誤之後，剩下的每一次都用備用。連線類多算了 `rate_limit` 與 `overloaded`：主要的來源忙不過來，換一家才有用。
3. 連線類的錯誤發生在最後一次、而且還沒用過備用時，多給一次用備用的機會，只多這一次。所以重試 0 次的任務，網路錯誤之後也會用備用試一次；否則「直接換備用」對它們不成立。

被拒絕、`auth`、`bad_request` 都不換。成人路由沒有備用。第一次換到備用時，探針發 `task.fallback_model`。

**served 與 refusal。**
- `done.model` 有值就記進 `AttemptLog.served`，不只在和請求的模型不同時才記。這樣任務鏈列不必猜，伺服器端的拒絕備援換了模型時也看得出來。
- 被拒絕時記 `refusal: { category? }`，錯誤訊息也帶類別：「服務商拒絕了這次請求（<類別>）」。

**任務參數。**
- `paramsFor` 照「任務自己的 → `*`」一欄一欄蓋，不是整列取代：任務只設了 effort 時，溫度照用 `*` 的。PROMPTS 2.13 沒寫兩列怎麼疊，這是暫定讀法。
- `AiSettings.params` 是選填的，預設設定沒有它。工單寫的是必填，改成選填是為了讓舊的設定檔照讀，不必遷移。

**其他和工單不同的地方。**
- `connectionTest` 多一個選項 `timeoutMs`，預設 60 秒。測試可以縮短，也讓介面可以讓玩家調。
- `sanitizeSources` 除了陣列，也收 `{ 名字: 來源 }` 的物件形式，名字從鍵補。舊的 cpp-ai-v1 這樣存。
- `fakeProvider` 的回應多了 `error`（指定分類，可以帶 `retryAfterMs`）、`model`、`refusalCategory`、`toolCall`；選項多了 `source`、`supports`。給測試分出主要的與備用的，以及測連線測試的「不支援」。

**給 M7-ai-providers 的 pending 測試。**
- 介面的匯出名稱寫在 `dev/work/M7-ai-providers.md` 文末「pending 測試用到的匯出」：`makeProviders(deps)`、`PROVIDERS`、`connectionHint`、`claudeModelInfo`、`COMPAT_PRESETS`，以及來源的增刪改存讀。
- 測試用注入的 `fetch` 與 SSE 造假回應，用 `vi.mock` 數 SDK 被載入幾次（用到才載入）。
- `connectionHint` 的判斷順序照 ElondiaRPG：先看網址壞不壞，再看是不是本機（CORS 那一句），再看 https 頁面連 http，最後其他。

## 實作補記：M7-vehicles

不變式 1363～1371。驗收測試是 `engine/tests/features/M7-vehicles.test.ts`（41 條，從 pending 搬來，預期沒改）。程式在 `engine/src/features/vehicles/`（`model.ts` 型別與格式、規則、存檔的讀與夾值、`specOf`；`shop.ts` 買賣選修改；`stash.ts` 後車廂；`drive.ts` 快速旅行；`view.ts` 視圖；`index.ts` 註冊與匯出），summons 新增 `features/summons/vehicle.ts`。

**存檔怎麼寫。**
- 選項：(a) 每個動作各登記一個變更 op；(b) 照 home，用核心的 `ext` 變更整份換掉 `state.ext.vehicles`。
- 決定：(b)，另外只登記兩個 op：`vehicle.add { id, since }`（uid 在套用時才發，所以事件一次給兩台、同一批報告裡買兩台都不會撞號）與 `vehicle.wreck { uid }`（戰後的報告用，名字照工單）。
- `readVehicles(state, modSlots?)` 每次讀都夾值；`modSlots` 不寫時用預設的 3，功能自己的呼叫一律帶規則表的 `mod_slots`。`seq` 讀進來時取「存的」與「已用 uid（`v<數字>`）」的較大者，所以手改存檔也不會發出重複的 uid。

**叫進戰鬥。**
- summons 的 `unit.ready` 只在現實（`layerOf === 'meat'`）問 `summons.vehicle`，內海不問。
- 掛點在 vehicles 這邊用 `k.hooks.on.bind(...)` 以不帶型別的方式註冊（照 npcs 回答 `transit.passengers` 的寫法），所以 vehicles 不靠 summons 的 `declare module` 型別，兩邊真的沒有 import。
- `vehicle.call` 的 `hp` 檢查改成「第一個數 ≥ 0、第二個數 > 0」，M1、M3 的測試（`[30, 60]`、`[0, 50]`）都成立；`SummonsExt.vehicle` 多一個選填的 `ref`。summons 動了三處：`drones.ts` 的型別一行、`index.ts` 的 `vehicleCall.run` 兩行與 `install` 一行、新檔 `vehicle.ts`。
- 戰後的「打爛」只看 `battle.cover[side]` 有沒有 `tag === 'vehicle:' + u.id` 而且 `level > 0` 的格子；`summons.vehicle_end` 的 `actor` 在單位沒有角色時傳空字串。

**暫定讀法（工單沒寫死、先這樣做）。**
- 打爛的車的賣回價是「賣回價 − 修理費，最少 0」；修理費最少 `sell_round`（工單寫「最少 `sell_round`」）。
- `activeOf`：`active` 指到的；沒有就是第一台資料還在的；再沒有就是第一台（資料不見的），所以「資料不見」的原因句能出現在只有一台壞車的存檔上。視圖的 `active` 回的是這個有效的那一台，不是存檔裡寫的原字。
- 賣車的原因順序：不在車店、資料不見、後車廂有東西（工單的列表順序是車店、後車廂、資料不見；資料不見的車後車廂的東西本來就拿得出來，所以先說資料不見）。
- 修理的原因順序：不在修車廠、資料不見、沒打爛、錢不夠。
- 改裝：一次只能裝或拆一個（`add` 與 `remove` 同時有或都沒有，回「一次只能裝或拆一個改裝。」）；裝的順序是不在店裡、這家不做、（資料不見、打爛）、裝不上、已經裝了、位子滿、錢不夠。拆掉一個改裝後後車廂放不下，只在車資料還在時檢查（資料不見的車算不出上限，一律拆得掉）。
- 每個動作的 `xxxBlock` 最前面多一條活動的原因（`k.activity.blockOf(state, 'commit:vehicle.<動作>')`），好讓畫面灰掉按鈕；`commit` 本來就會擋，所以結果一樣。
- 後車廂：背包裡有實例資料但沒有 `data.uid` 的那一疊放不進去（`item` 變更沒辦法指名那一疊，會拿到別疊），回「這一疊…沒有編號，放不進後車廂。」。
- `driveQuote` 在沒有可開的車（沒有車或資料不見）時是 `null`，打爛的車照樣算；`driveTargets` 這時每一塊的分鐘數是 0、`why` 是灰掉的原因。
- `vehicle_shop` 的 `id` 不查 `facility_type` 存不存在（world 不一定裝，查了會在沒有 world 的組合上載入失敗）；`vehicle_rule` 的 `repair_at`、`no_drive`、`district_mult` 也只查格式、不查設施與區。
- 內容 id 前綴照工單強制：`vehicle` 要 `vh_`、`vehicle_mod` 要 `vm_`。
- `contentWarnings`：`vehicle` 寫了 `summon_ap`、`leg_time_min`、`chase` 各提醒一次；`vehicle_mod.effect` 有引擎不認得的鍵提醒一次。

**網內叫不到車。** `state.location` 沒有分現實與網內的欄位，只靠活動的白名單（網內的活動不放行 `commit:vehicle.`）；`vehicle.call` 本來就只在現實（`modes: ['meat']`）。

**機甲放在車上、車被賣掉或打爛。** 本功能不管：mech 的「卸下」不問 `has_vehicle`，照舊卸得下來；叫不來車的那一場（車打爛、賣掉、沒編隊、浮空車在室內），機甲照舊灰掉「機甲在車上，要先叫車。」。測試 `機甲放在打爛的車上啟動不了` 驗了這一條。

**設計書要跟著改（M7-docs B 段對照）。**
- ITEMS 14.3：機車寫的「叫車 1 行動點」改成一律 2；沒有編隊的人「開打時停在第 4 格」標「之後」；「掩體耐久」欄是 `cover_hp`；`mech_carry` 預設（機車否，汽車與浮空車是）。
- DATA 7.6：`vehicle`、`vehicle_mod`、`vehicle_shop`、`vehicle_rule` 四張欄位表（格式見工單「新的格式與鍵」）；舊欄位 `summon_ap`、`leg_time_min`、`chase` 載入時警告。
- DATA 的觸發點與效果清單：`vehicle_drive`、`vehicle_grant`；條件清單：`vehicle_owned`、`has_vehicle`。
- 規則：浮空車只有室外叫得進來（`SheetDef.indoor` 與 `SpecialMapEntry.indoor`，M7-gaps-core 已補）。

## 實作補記：M7-gaps-feature

不變式 1372～1381（原派 1373～1382，總指揮壓緊）。驗收測試是 `engine/tests/features/M7-gaps-feature.test.ts`（22 條，由 pending 搬進主套件，預期沒改）。另外 `M5-crowd.test.ts` 補一條 `endRally` 清 tag。

**第 1 項：標記的 name／used／kind。**
- sites 的 `markersOfSheet(def, seen, cells?, sheet?)` 多了兩個選填參數，`areaView`、`siteView` 把這一層的 `sheetState.cells` 與 Sheet 傳進去；`kind` 用 `sheet.kindAt(x, y)`（格子在圖例裡的種類，不是 `mark` 字母）。沒給 `sheet` 時自己用 `def` 建一個，建不起來當 `'floor'`。
- netrun 的 `kind` 照工單寫的 `NET_LEGEND[mark] ?? 'floor'`（網內的格子是用字母 `mark` 對圖例）。
- 沒看過的格子：`kind: 'unknown'`、`used: false`、沒有 `name`。

**第 2 項：`auto`。** `sites.loot`、`sites.rest` 一律帶 `auto: true`，翻過了也標（`block` 是「已經翻過了。」）。

**第 3 項：questMarkers 蓋設施。** 甲二沒做，這裡做了。`placeIs` 對 block／bridge／net 的點，只問街區（`place.facility` 沒給）時不再要求設施相同。`at` 本來就由 `markerAt` 照 `where.facility` 找，不必改。
- 副作用：問設施時照舊只回那個設施的與街區層級的點；問街區時會多回設施的。介面如果原本「問街區再逐一問每個設施」，會拿到重複的，M7-gaps-ui 要改成只問一次。
- 兩條既有測試（M6-quest 的「設施要對得上」、M6-quest-start 的「四種標得出來」）原本斷言街區不含設施點，已改成新的結果。

**第 4 項：大修逐件價。** `Filled.price` 在 `fillNeeds`（所有用到它的地方都有：修理、大修、升級）。零件價讀 `partInfo().price`、殘件價讀物品的 `price`（沒寫 0），缺的取內容裡 `part` 最便宜那件（`cheapestFor`，要求種類相同、等級夠、授權鎖的牌子對）。`ScrapInfo` 沒動（既有測試用 `toEqual` 比）。總價算式沒碰。

**第 5 項：永晝園散場結算。**
- `EvRun.sink0`（進場時全隊的沉溺）、`max_layer`（下樓時 `max(原本, 新層)`）；`EvLast` 多 `max_layer`、`sink`、`got`、`lost`。
- 工單寫「用 `meterOf` 讀沉溺」，但沉溺不是量表，是角色的 `sink` 欄位（核心 `actors[id].sink`，永晝園其他地方也是讀它），所以讀 `state.actors[id].sink`。
- `last` 的寫入分兩步：`activity.end` 時（`onActivityEnd`）先寫 `{ how, layer, max_layer, sink（to 先用當下的）, got: [], lost: [] }`；收尾那份報告套用之後（`report.after`）才知道最後的沉溺與背包，`evergleam.end`／`evergleam.close` 的草稿再用一筆 ext 變更把 `last` 補完整。報告的 `data`、`lines`、`state.ext.evergleam.last` 是同一份。
- `got` 的讀法（暫定）：從最近一份 `evergleam.enter` 到收尾報告之間的所有報告，item 變更（加、減）的合計，再取背包現在還有的。工單寫「evergleam 自己的報告與 netrun 這一趟的報告」，但遭遇的戰利品是在 `battle.end` 報告裡加進背包的（測試要求 `got` 含它們），所以不再按報告的種類篩；進園之後網內的行程是活動，這一段沒有這一趟以外的報告。
- `lost`：收尾那份報告裡 item 變更的負數。戰敗時 netrun 的 `lossOf` 與 evergleam 的 `closeLoss` 都併在接受戰敗的那一份報告裡，所以不必另外追。只算物品，不算錢。
- `sink` 只列進場時有記的人（照現在的隊伍順序）；中途加入的人、舊存檔沒有 `sink0` 的不列。
- 讀檔夾值：`run.sink0`、`run.max_layer`、`last.*` 的壞值丟掉或退回 `layer`。

**第 6 項：機甲部位。** `mountMech` 把 `HULL_PARTS` 四筆 `{ id, name, desc }` 寫進 `hull.parts`（`desc` 缺時空字串）。`BattlePickOption.hint` 核心本來就有，沒停下來。
- 還沒做的：`features/enemies` 的墳場殘骸（`owner: mech`、沒有機師）與 netcombat 的構裝體自己 `mountHull`，不寫 `parts`；瞄準這些時選項沒有 `hint`。要補要在 enemies 那邊做（不能 import mech）。

**第 7 項：器靈換彈。**
- `spirit.ts` 本來就存在（訂閱），新增 `installSpirit`，在 `mech/index.ts` 的 `installHooks` 後面裝。
- 「有招牌且訂閱沒斷」的判斷：`spiritBranded`（骨架牌子）＋ `hullTraits(u)` 含 `spirit`（啟動時 `ready.mute` 已經把訂閱斷了的己方拿掉；敵方沒有 mute）＋ 己方再問一次 `spiritLapsed(mechOf(ref))`。三者擇一失敗就照價。
- 「用過」記在 `ext.mech.reloaded`（`MechExt` 新欄位）。
- `reload` 的 `costTags: () => ['reload']` 是函式（工單「只動這一行」）；行動 id 本來就在 tags 裡，這一行讓以後改行動 id 或別的行動帶 `reload` 時不會斷。
- 暫定：訂閱沒付時這一項失效，和命中 +1 同一個開關。

**第 8 項：公關點偏移。** `prPoints` 在 `difficulty === 'custom'` 時讀 `state.rules.prOffset`。預設表的 `custom: 0` 留著不動，加了註解。

**不在工單裡但做了。** `crowd.ts` `endRally` 補 `delete c.tag`（M7-gaps-core 記的已知漏洞）；`M6-mech.whitebox` 的假內容補了 `list`（`fillNeeds` 現在會列內容）。

**設計書要跟著改。**
- ITEMS 14.2：器靈「每回合第一次換彈不花行動點」的 ⚠ 可以拿掉；加一句「訂閱沒付時這一項與命中 +1 一起失效」。
- CRAFTING 15.7 第 729 行的 ⚠：大修的零件清單每一件有參考價（缺的取最便宜的那一件），不進總價；暫定。
- CYBERSPACE 8.9：散場的結算（最深層、沉溺前後、帶走、丟掉）；暫定讀法是上面第 5 項。
- DATA：`evergleam_rule` 不變；`state.ext.evergleam.last` 的欄位；格子標記視圖的 `name`、`used`、`kind`。
- BALANCE 7.2：自訂難度的公關點偏移來自存檔規則 `prOffset`，不是規則表的 `custom` 那一項。

## 實作補記：M7-core-pack

不變式 1382～1391。驗收測試是 `engine/tests/core/M7-core-pack.test.ts`（34 條）。給 M7-data-packs 的 pending 測試是 `engine/tests/pending/M7-data-packs.test.ts`（6 條，照預期全紅：`RULES_PACK`、`BASE_PACK` 還沒有）。

**程式放哪。**
- L2 `core/content/problems.ts`：`ContentProblem`、`parseProblem`、`problemOf`。
- L2 `core/content/pack.ts`：格式（`WorldPack`、`manifestProblems`、`isWorldPack`、`CONTENT_FORMAT`）、一輪的套用（`applyPlayerPacks`）、歸屬（`attributeProblems`）、排除清單。歸屬只要登錄表（`originOf`、`removedBy`、`refsOf`），所以放 L2。
- L7 `shell/packs.ts`（新檔，工單沒列）：`buildKernel`、`loadWorld`（整個迴圈）、`LoadReport` 的型別、`packWarnings`、`compareSavePacks`。`game.ts` 已經 1,250 行，另開一檔。
- 登錄表：`validateEntries`、`refProblems`、`refsOf`、`setEntry`、`removeEntry`、`sourcesOf`、`originOf`、`removedBy`；`load` 多一個選項 `source`，`loadPack` 用包的 id 填。

**探針共用（工單沒列的檔）。** `createKernel(features, { probe })`，一路傳到 `createRulesKernel`、`createStateKernel`（都是選填的參數）。
- 理由：逐筆剔除每一輪都建新的 kernel，`setPacks` 也換 kernel。探針不共用的話，`packs.loaded` 發在一個沒人開的探針上，換包之後外面拿著的探針也接不到。
- `GameOptions.probe` 可以傳一個先 `start()` 過的探針。`game.k.probe === game.probe`，換包之後也一樣。

**`Game.k`、`Game.tasks` 改成 getter。** 換包要換 kernel；任務的登錄表登記時抓著 kernel，跟著重建。任務鏈的環境（`chainEnv`）與文字槽（`TextHost`）改用 getter 讀現在的。外面讀 `game.k` 的寫法不變，只是不要一直拿著舊的。

**歸屬的暫定讀法（DATA 15.3 第 2 條）。**
- 第 0 條：load 階段的問題（格式、年齡、id、重複、沒有種類、拿不掉）在套用時就知道是哪個包的哪個動作，這一輪就不套（被剔除的筆在同一輪就回到前一個版本）。所以 `ContentProblem` 多一個 `op`。
- 第 1 條：訊息只寫種類的（規則表的「`evergleam_rule：…`」），那一種是可蓋的、而且只有一筆是玩家的包寫的時，就算那一筆（照 testkit `worldFor` 的讀法）。
- 第 3 條（連鎖）的嫌疑：問題的 `ref`、種類的 `refs(entry)`，加上訊息裡提到、這一輪被玩家的包動過的 id。只認含底線的字，避開 `default` 這類通用的字。功能在 `ready` 自己查引用、種類沒寫 `refs` 的（quest 的 npc、敵人）才接得上。嫌疑有幾個就全部剔除。
- 第 4 條（整包）**只在這一輪沒有任何逐筆剔除時才做**。逐筆剔除之後，歸屬不了的問題常常跟著消失；同一輪就整包剔除會誤殺。工單的字面是「每一個問題照順序歸屬」，這裡多等一輪。
- 內建內容自己的引用（`checkRefs`）在套玩家的包之前查，斷了照舊丟「內容的引用斷了」。所以套完之後的 refs 問題一定和玩家的包有關。
- 玩家的包這一輪什麼都沒套上時，走以前的路（`readyFeatures` 丟出）。內建自己的 `ready` 錯，在有玩家的包時會先把玩家的包一個一個整包剔除，到沒有包時照舊丟出。結果一樣是開不了局，載入報告不會被看到。

**其他工單沒寫死的。**
- 同一個包裡，先做 `remove` 再做 `set`：又拿掉又寫同一筆時，寫的算數。
- `remove` 一筆不存在的、或沒有這個種類：那個動作剔除（`partial`），原因「`<kind>/<id>`：沒有這一筆，拿不掉。」。
- 一個包被剔除到一筆都沒套上：`rejected`，原因「這個包的每一筆都沒有套上。」。它不算疊上了：之後的包的 `needs.packs` 不認它，也不記進存檔。
- `needs.packs` 每一輪照「已經疊上的包」查。整包被剔除的包，疊在它後面、needs 它的包也不套。
- `core` 算有 `rules` 與 `base`（`PACK_ALIASES`）：M7-data-packs 拆開之前，DATA 15.7 樣本的 `needs.packs: ['base']` 才成立。
- 包的 id 照 DATA 15.1 用 `^[a-z0-9][a-z0-9_]*$`，比內容的 `isId` 嚴。工單寫的是 isId。
- `GameOptions.packs` 裡 `role` 不是 player 的整包不套；id 和內建或前面的包重複的也是。
- 寫成世界包格式的內建包：manifest 要合格、`role` 是 rules 或 base、不能 `remove`；不合格丟 `ContentError`（「世界包 <id>：…」）。
- 讀檔之後 `state.packs` 改記現在套上的包。提醒只出一次；之後再存，存的是現在這組。（**2026-12-16 由 dev/adr/0121 改掉**：讀檔保留存檔記的、現在找不到的包，提醒每次讀都會再出；換包照這裡的記法。）
- `setPacks` 回傳 `string | null`：失敗（戰鬥對不上、修復丟錯）什麼都不換。
- `readyFeatures` 的收集模式：功能丟的不是 `ContentError` 的，記成「`<功能>`：`<訊息>`」，沒有 kind，所以歸屬不了。

**和工單不同的地方。**
- `loadReport.warnings` 是物件的陣列 `{ msg, kind?, id?, pack? }`，不是 `string[]`：介面要知道是哪個包，不必再拆字串。第一次讀 `loadReport` 才算，開局不多花時間。
- 載入報告多 `rounds`（跑了幾輪）；每一列多 `author`、`adult`（開新局的清單要顯示）。內建包也有一列：舊的 ContentPack 的名字是 id、版本沒寫是 1、角色是 rules；`applied` 是筆數。
- 存檔的 `packs` 讀檔時清乾淨（`sanitizePackRefs`：壞的筆丟掉，全壞就拿掉欄位）。`validateState` 不查不認得的欄位，所以不必加遷移，存檔版本不升。

**量測（CORE_PACK＋`allFeatures()`，平均五次）。**

| 情形 | 時間 | 輪數 |
|---|---|---|
| 沒有玩家的包 | 45 ms | 1 |
| 50 筆乾淨的 npc | 39 ms | 1 |
| 45 筆好的、5 筆年齡低於 18 | 75 ms | 2 |
| 加拿掉兩位出身引用的 npc | 68 ms | 2 |
| 兩個包連鎖（A 的出身引用 B 寫錯的 npc） | 64 ms | 2 |

- 一般是 1～2 輪。連鎖的深度是 d 時最多 d＋1 輪。

**ready 錯誤訊息沒有照「`<kind>/<id>：`」的（歸屬不了，給 M7 的審查）。**
- `features/roster` 的 `ready`：「行動 `<id>`：…」。應該是 `action_kind/<id>：`。
- `features/maze` 的 `ready`：「maze_rule 的 `<id>` 組：比賽甲板…」。應該是 `maze_rule/default：brackets.<id>…`。同一處的「`maze_rule`：寶箱表…」只寫種類，照第 1 條的規則表讀法歸得到。
- `features/colony` 的 `readyProblems`：「net_site：`<軸>` 這一軸有 N 個群落」「net_site：渡口…有 N 個」。這是跨筆的衝突，`net_site` 又不可蓋，所以整包剔除。要逐筆，得點名後到的那一筆。
- `features/deep`、`features/evergleam`：「效果 `<id>` 沒有登記」。這是功能沒裝齊，不是內容的錯，歸屬不了是對的。
- 功能在 `ready` 丟的不是 `ContentError` 的錯，一律歸屬不了。

## 實作補記：M7-core-schema

不變式 1392～1401。驗收測試是 `engine/tests/core/M7-core-schema.test.ts`（格式與四個函式）、`engine/tests/data/schemas.test.ts`（一致性與 PENDING）、`engine/tests/core/layers.test.ts`「studio」。格式的說明是 `engine/schemas/README.md`。

**程式放哪。**
- `engine/schemas/field-table.schema.json`：meta-schema。它自己也只用欄位表的子集，由同一個 `checkNode` 驗（不另外裝 JSON Schema 的套件；分層規定 engine/src 不 import 套件）。
- `engine/src/studio/schema/`：`types.ts`（封閉清單與型別）、`check.ts`（`checkNode`、`checkEntry`、`resolveNode`）、`meta.ts`（`fieldTableProblems`、`eachNode`、`coverageProblems`）、`blank.ts`、`form.ts`（`formModel`、`widgetOf`）、`walk.ts`（`walkEntry`、`valueAt`、`withValue`、`pathText`、`pickBranch`）。`engine/src/index.ts` 用 `export * from './studio'` 匯出給介面。
- `engine/src/testkit/schemas.ts`：`schemaConsistency`、`pendingProblems`、`PENDING_BASELINE`、`consistencyText`。
- `engine/data/schemas/index.ts`：`FIELD_TABLES`（三張示範：`vehicle`、`item`、`quest`）。

**分層的表示法（D1）。** `layerOf('studio/x.ts')` 回 `{ layer: 8, studio: true }`；testkit 從 8 改成 9、`index.ts` 從 9 改成 10（層的編號只在 testkit 裡用）。規則 `studio`：第 0～7 層（core、features 與總表、shell）import studio 擋下；**studio import `features/` 也擋下**（工單只寫「可以 import core 與 shell」，這裡寫死：功能的東西經由 kernel 的登錄表讀）。套件、瀏覽器 API、testkit 照原本的規則。

**格式：工單沒寫、這裡定的。**
- `widget` 多兩種：`toggle`（布林）、`group`（有 `properties` 的物件，底下一格一格畫）。沒寫 `widget` 時照格式推（`widgetOf`，README 有表）。
- 欄位的 `x-cpp` 多兩個鍵：`dialect` 與 `order`。
  - 引擎有兩種效果的寫法（事件的 `["種類", …]`、戰鬥的 `{ op }`）與兩種條件（任務線的鍵值物件、核心的 `{ kind }`）。編輯器要知道是哪一種才查得了寫法、列得出種類，所以用 `cpp:effects`、`cpp:requires` 的欄位**一定要寫** `dialect`。
  - `order` 給表單排序；沒寫的照宣告的順序排在後面。
- 種類的 `x-cpp` 必填 `category`、`group`、`label`、`edit`、`order`；`prefix`、`title` 選填（任務的 id 前綴可以由 `story_rule` 擴充，所以 `quest` 不寫 `prefix`）。
- `additionalProperties` 沒寫＝多的鍵照收（JSON Schema 的原意）。很多 `validate` 對多的鍵只警告（舊欄位），最外層就不寫 `false`。
- `$ref` 旁邊可以再寫別的關鍵字（2020-12 的讀法：`$ref` 指的那一格與旁邊的都要過）；`x-cpp` 兩邊合起來，寫在 `$ref` 旁邊的優先。
- `pattern` 照 JavaScript 的 `RegExp.test`，不自動加 `^…$`。
- `fieldTableProblems(table, name?)`：工單寫一個參數；多一個選填的檔名，`kind` 和檔名不同時回報。回 `EntryProblem[]`（`{ path, msg }`），和 `checkEntry` 同一個形狀。

**兩筆例子（工單只寫「最小的」「完整的」，這裡定成可以檢查的規則）。**
- 最小的：最外層只寫 `required` 的鍵（巢狀的不管，必填的物件本來就要寫它自己的必填欄位）。
- 完整的：每一格的每一個欄位都至少寫到一次。同一格出現好幾次時合起來算（任務的九個節點合起來寫到節點的每一個欄位就算）；陣列至少一筆；`additionalProperties` 是一格時至少一個鍵；`oneOf` 只看選到的那一支（其他支不強迫，否則一筆寫不完）；`cpp:*` 不往下看。
- 理由：(d)、(e)、(g) 都只拿完整的那一筆變形。沒寫到的欄位就沒被測到。

**一致性測試的讀法。**
- (b) 有問題就不往下跑（欄位表本身壞了，後面的比對沒有意義）。工單 (c) 的「也通過 `checkEntry`」併在 (b)：`fieldTableProblems` 本來就照欄位表驗兩筆例子。
- (g) 是多做的：`additionalProperties: false` 的物件多一個鍵 `zz_unknown_key`，`validate` 也要擋。否則欄位表會比 `validate` 嚴，編輯器擋玩家、遊戲卻收。
- `x-cpp.lenient` 讓 (d)、(e)、(g) 略過**那一格與它底下的每一格**。理由：`lenient` 多半寫在「載入只查外形、`ready` 才查內容」的欄位上（任務的地點、物品的被動效果），底下每一格都一樣沒擋。
- 清單外的值（`outOfList`）：字串的清單用 `zz_not_listed`，數字用最大的加一，布林用另一個。
- (f) 讀 `CORE_PACK` 加 `AREA_PACK` 的那一種。M7-data-packs 拆包之後要改成拆出來的包。

**PENDING 只能減。** PENDING 放在測試檔頭，cpp-data 改得到；原始清單 `PENDING_BASELINE`（148 種：151 種減三張示範）放在 testkit，cpp-data 改不到。`pendingProblems` 查 PENDING 是它的子集。新的種類要和欄位表一起來；真的要先列待辦，找 cpp-architect 加進 `PENDING_BASELINE`，寫理由。

**三張示範的取捨。**
- `vehicle`：M7-vehicles 已經做完，用它，不必改用 `faction`。最外層不寫 `additionalProperties: false`（`validate` 對舊欄位 `summon_ap`、`leg_time_min`、`chase` 只警告）。`traits` 是物件的陣列、引擎只存不讀，用 json 元件。
- `item`：
  - `available`、`use` 是有 `properties` 的物件（group）。
  - `effects` 是被動效果，用 `oneOf` 五支（`passive_attr`、`passive_stat`、`passive_check`、`passive_mod`、`passive_tag`；每一支 `additionalProperties: false`，用各自必填的鍵 `attr`、`stat`、`check`、`mod`、`unit_tag` 分開）。
  - `effects` 寫 `lenient`：`validate` 只查是陣列、只有飾品能寫；每一筆的格式由 gear 在 `ready` 查。
  - `use.effects` 是 `cpp:effects` 的 battle。
- `quest`：
  - 節點、地點、選項都用**平的**模型：一格列出全部的鍵，不照 `kind` 拆 `oneOf`。理由：表單畫得出來；`validate` 也是平的，照 `kind` 查不同的必填欄位。
  - 只有開頭（`start`，七種）與期限（`deadline`）用 `oneOf`。
  - `place` 與 `extra.tags` 寫 `lenient`：載入只查外形，地點的種類與 id 在 `ready` 查；`extra.tags` 只查是字串的陣列。

**量測。** 151 種裡有欄位表的 3 種、PENDING 148 種。兩個測試檔合計約 0.3 秒（不含載入 kernel）。

## 實作補記：M7-image-core

**做了什麼。**
- 核心：掛點 `image.subject`（`core/state/hooks.ts`，只加這一個）與型別 `ImageSubjectRef`、`ImageSubjectFact`、`ImageSubjectPart`（`core/types/image.ts`）。
- 外殼 `shell/image/`：
  - `types.ts`：服務、能力表、請求、結果、存放、版本的 meta。
  - `settings.ts`：生圖設定與來源的整理。
  - `prompts.ts`：提示詞組、H5 與 H16、規則的組裝。
  - `subject.ts`：問人物、合併、年齡、指紋。
  - `report.ts`：段落、名單、戳記、評級上限。
  - `compose.ts`：組請求與夾值。
  - `tasks.ts`：`image_prompt` 與 `storyboard`，含檢查與退路。
  - `hub.ts`：路由。
  - `versions.ts`：鍵、版本、修剪、記憶體的存放。
  - `queue.ts`：佇列。
  - `fake.ts`：假的生圖服務。
  - `images.ts`：`Game.images`。
- `Game` 接上：
  - `GameOptions` 多 `imageProviders`、`imageStore`、`imageSources`、`imageSettings`、`imagePrompts` 五個選項。
  - 每個 kernel 登錄兩個任務。
  - `notify` 之後跑 `images.observe`，做對帳與自動觸發。
  - 多一個 `setImageSources`。

**H5 放在哪。**
- `imageSystem(task, prompts)` 依序接 `role`、`framework`、`hard.H16`、`execution` 四段。最後一段一定是引擎常數 `IMAGE_H5_RULE`「所有人物都是成年人，寫成年的體型。」，它不在任何段落 id 底下。
- 提示詞組的 `rules` 只能蓋 `role`、`framework`、`execution` 三段。`hard.*` 與不認得的 id 由 `sanitizeImagePrompts` 丟掉。
- 第 20 張（硬規則）做的時候：
  - 把 `hard.H16` 與 H5 接進引擎的硬規則組裝。
  - H16 變成玩家可關的開關。
  - H5 照舊沒有開關，而且照舊接在最後。

**年齡與標籤。**
- 裁決說「照人物資料固定接上年齡段與成年體型的標籤」。可是使用者的硬性要求是預設不寫年齡類的詞。
- 做法：
  - 機制做好了：提示詞組的 `tags.age` 是 `[{ min, tags }]`（`min` 小於 18 的丟掉），`tags.body` 是成年體型的標籤，組請求時一定接在每個人物的正向裡，不靠預處理。
  - `DEFAULT_IMAGE_PROMPTS` 的這兩格是空的。
  - 要填由 M7-image-data（或玩家的提示詞組）決定。
  - 預設的負面提示詞只有畫質類。
- 沒有送出前的詞表檢查。預處理回的正向照原樣進請求，引擎只修頭尾空白、用 `, ` 或換行接。

**暫定的讀法（之後可以改）。**
- 局的鍵（run）是 `String(state.rng.seed)`。`GameState` 沒有局的 id，同一個種子開的兩局會共用圖。建議之後在 `GameState` 加一個開局時產生的 id，`runOf` 改讀它。
- 第一人稱（POV）是 `illustrate` 的選項。`Report` 沒有記鏡頭。
- 一般路由沒設時，用第一個能用的來源（照 `sources` 的順序）。
- 分鏡的張數不超過段落數。`after` 重複的不收，因為鍵 `#<n>` 用 `after`。
- 退路的正向不含畫風，畫風在組請求時接在最前面。工單寫「接上畫風」，結果相同，只是接的地方不同。

**比工單多的。**
- 介面：
  - `ImageStore.setMeta?`，可以不實作，沒有時用 get 再 put。
  - 版本的 `mime`。
  - render 的 `load(ref)`：讀底圖、遮罩、參考圖。
  - render 的 `progress`。
- `Game.images` 的方法：
  - `upload`：上傳一張當一版。
  - `attach`：遮罩與參考圖的附件，鍵 `<run>:x:<毫秒>`。
  - `redraw`：用新種子重畫。
- 設定與佇列：
  - 生圖設定多 `storageMB`（預設 500）。
  - 佇列的 `kick`。
  - 沒有注入存放時用 `MemoryImageStore`。
- 動到 `shell/ai/` 兩處：
  - `ADULT_SOURCE_KEY` 加 `image_prompt`、`storyboard`，兩個都對到 `image_adult`。
  - 假的文字服務 `goodReply` 加兩個任務的回答。
- 假的生圖服務可以用來源的 `options.caps` 逐個來源蓋能力表。

**量測。** `tests/shell/M7-image-core.test.ts` 35 條，約 2.7 秒，大多是載入時間。

## 實作補記：M7-image-fix

**背景。** M7-image-core、M7-image-subjects 回報三件：性別沒有經過成人過濾、預設寫死在程式裡、局的鍵用種子。工單 dev/work/M7-image-fix.md。

**一、性別是成人的事實。**
- 選項：
  - A：`SubjectSheet` 留頂層的 `sex`，`sheetView` 在一般路由時拿掉它。
  - **B（採用）：合併時把回答的 `sex` 換成一條事實 `{ key: 'sex', value, adult: true }`**，排在最前面；`SubjectSheet` 沒有頂層的 `sex`。功能直接寫 key 是 `sex` 的事實也一律標成人。
- 理由：
  - 和私處、器官走同一條過濾（`sheetView`），不必在每一個讀的地方（預處理的輸入、分鏡的摘要、退路）各記一次「也要拿掉 sex」。
  - 標籤對照用同一個 key（`sex`）就能對到五種性別，不必另開一格。
  - 指紋（`subjectPrint`）本來就算全部的事實，性別變了立繪就會顯示「身體變了」；A 的寫法原本漏了性別。
- 功能那一側不用改：`ImageSubjectPart.sex` 照舊，由外殼換。
- 順手補的漏洞：分鏡的候選人物摘要（`subjectLine`）原本用沒篩過的人物資料，一般的紀錄也看得到性別與私處。現在先照紀錄的路由 `sheetView` 再摘要。
- 後果：一般路由（非成人的立繪與插圖）的預處理看不到性別，只能從 `look.body.face_gender` 與身體欄位推。設計書 PROMPTS 10.8 就是這樣寫的；要不要另給一條「外觀上的性別」（不算成人）留給使用者裁決。

**二、預設從資料讀。**
- 選項：
  - A：`engine/data/image/` 做成世界包的一種內容（內容種類）。要在 L2 加種類、寫欄位表、驗證函式；可是這些是提示詞組（PROMPTS 2.6）的一塊，不是世界的內容，玩家也不是用世界包改它。
  - **B（採用）：`GameOptions.imageDefaults`**。`engine/data/image/index.ts` 組成 `IMAGE_DEFAULTS`、`engine/data/index.ts` 再匯出，介面建 `Game` 時傳進來（和 `CORE_PACK` 一樣由介面拿）。引擎不 import `engine/data`。
- 清法：
  - `sanitizeImageDefaults(raw)`：照 `sanitizeImagePrompts` 清，缺的欄位用程式裡的 `DEFAULT_IMAGE_PROMPTS`；**再把年齡段（`tags.age`）與成年的體型（`tags.body`）一律清空**。預設的提示詞組不寫任何年齡類的詞（使用者裁決），資料寫了也不收；要填只能由玩家自己的提示詞組。
  - `sanitizeImagePrompts(raw, base)` 多一個 `base`：玩家的提示詞組缺的欄位用 base（資料的預設）。**一格是一整格**（`tags.facts` 整格，不逐條合併；`negative` 的一般與成人各一格），和原本「缺的用預設」同一個粒度。
  - `Game.images.defaults`：預設的副本，給介面的「恢復預設」「和預設比較」。
- 程式裡的 `DEFAULT_IMAGE_PROMPTS` 留作沒有資料時的退路。微調「小幅變化」的句子從 `minor variation` 改成 `slight variation`（`minor` 也是未成年的意思，硬性規則不留模稜兩可的字）。
- 用詞檢查放在測試基礎建設（`src/testkit/imageWords.ts` 的 `AGE_WORDS`、`GORE_WORDS`、`wordHits`），只掃**我們自己寫的預設**（程式裡的與 `engine/data/image/`）。引擎照舊沒有送出前的詞表檢查（第二批裁決第 5 條），玩家的提示詞組與預處理的結果不經過它。
- 和第 20、21 張（提示詞組）的關係：`imageDefaults` 就是預設提示詞組的 image 那一塊。第 20 張定 `cpp-promptset` 的格式時，可以保留這個選項，或把 `engine/data/image/` 併進 `engine/data/prompts/`；任務的規則（`rules`）不在 `engine/data/image/`，照原計畫由第 21 張寫。
- 格式給 cpp-data 的說明：`engine/data/image/README.md`；驗收：`engine/tests/pending/M7-image-data.test.ts`（已用一份照 README 寫的樣本試過，15 條全綠）。

**三、局的 id。**
- `GameState.run?: string`。`Game.newGame({ seed, run? })` 時用 `newRunId(rng, run)`（`core/state/run.ts`）產生：
  - 開局參數給了合格的 run（英數、底線、連字號，1～64 字；鍵裡不能有 `:` 與 `~`）就用它。
  - 沒給或不合格：從種子推（`deriveRng(rng, 'game.run')` 兩次，`g` 開頭 15 字），**不推進 `state.rng`**。
- 選項：沒給 run 時要不要混進時鐘。**不混**：狀態要是開局參數的純函式，種子重播與冒煙比的是狀態雜湊；同一組參數得到同一個 id。所以「同一個種子的兩局不共用圖」要靠介面開局時給 run（介面可以用自己的亂數）。介面還沒改：`ui/src/stores/engine.ts` 的 `newGame` 要帶 run（另開單）。
- 選填、不升存檔版本（照 `packs` 的先例）：`blankState` 不放它；讀檔時寫法不合格的拿掉（`unpackSave`），不擋讀檔。
- `runOf(state)` 改讀 `state.run`；沒有（舊存檔）或不合格退回 `String(state.rng.seed)`，舊存檔的圖照舊找得到。
- 動到的地方比工單列的多三處：`core/types/state.ts`（`GameState` 的型別在這裡，不在 `core/state/`）、`shell/save.ts`（讀檔時清這個選填的欄位，和 `packs` 同一個地方），以及 `core/types/image.ts` 的 `ImageSubjectPart.sex` 註解（只改說明）。

**不變式。** 1416～1419（原本空著的 1420 由 M7-schema-fix 壓緊後補上）。

## 實作補記：M7-schema-fix

工單 dev/work/M7-schema-fix.md。M7-schema-world 回報欄位表寫不出兩種情況：互斥的欄位（一筆「完整的例子」寫不下）、`null`。不變式 1420～1424。驗收測試是 `engine/tests/core/M7-core-schema.test.ts` 文末一節「M7-schema-fix」、`engine/tests/data/schemas.test.ts`（(d) 的條件必填、(h)、「補回的五張」）。

**背景與選項。** 互斥的欄位有三種寫法可選：
1. 最外層用 `oneOf` 照 `kind`／`pressure` 拆成幾支：JSON Schema 的正統寫法，但 README 定的 `oneOf` 表單畫成 json，整筆都不能一格一格填；每一支還要重抄共用的欄位。
2. JSON Schema 的 `if`／`then`、`dependentRequired`：子集要多收三個關鍵字，語意（`if` 不合格時 `then` 不看、`else`）對寫資料的人不直觀，表單也還是要自己解讀。
3. **欄位的 `x-cpp` 加條件**（選這個）：`requiredWhen`（條件成立時必填）、`onlyWhen`（只在條件成立時寫），條件只看同一個物件裡的兄弟欄位。表單可以照目前填的值即時藏、顯示必填；`checkEntry`、一致性測試都照它查；JSON Schema 的關鍵字不動，meta-schema 只多 `x-cpp` 的兩個鍵。代價是這兩個鍵不是標準的 JSON Schema（外部的驗證器看不到條件；本來就只有 studio 讀欄位表）。

**決定。**
- 條件的寫法：`{ 兄弟欄位: 值的陣列 | "absent" | "present" }`，每一項都成立才算（且）；寫成條件的陣列時其中一個成立就算（或）。`auction_lot` 的 secret「item 或 effects」要「或」：`item` 的 `requiredWhen: [{ kind: [art] }, { kind: [secret], effects: absent }]`；`job.wage` 要「沒寫 modes 也沒寫 wage_formula」：`{ modes: absent, wage_formula: absent }`；`sink` 的 `layer_deep` 與 `deep_from` 要一起寫：互相 `present`。值的陣列可以放 null（寫了 null）；`absent` 是沒寫，和 null 分開（住處的 `buy` 沒寫是照週租算、null 是不賣）。
- 只寫在物件的欄位上（`properties` 底下那一格）；不看上一層、不看自己；條件必填的不再列在 `required`；條件裡的值要過那一個兄弟欄位自己的檢查（打錯字會紅）。不做「看上一層」：五張用不到，要的話再加。
- `checkEntry` 照條件查（訊息寫出條件與兄弟的中文名）；`blankEntry` 補條件成立的條件必填、拿掉條件不成立的 `onlyWhen` 欄位；`formModel` 帶原樣的條件（包成陣列）與一句 `whenText`，介面用匯出的 `whenHolds` 即時算。
- `type` 多 `null`（`JSON_TYPES` 第七個），型別可以寫陣列；`enum`、`const` 可以放 null。`widgetOf` 先拿掉 null 再推（`["integer", "null"]` 是 number），表單另標 `nullable`；只有 null 的推成 json。`blankEntry` 照**第一個**型別填空白值，第一個是 null 就填 null。
- 例子：`examples[0]` 照舊是最小的（最外層只寫 `required`，**加上條件成立的條件必填**——`auction_lot` 最小的一筆是 `kind: part`，不寫 `part` 就過不了 `validate`）；`examples[1..]` 每一筆都要合格、**合起來**覆蓋（覆蓋的讀法照舊，只是把「同一格出現好幾次合起來算」延伸到好幾筆；陣列與自己取名的鍵也改成同一格合起來至少一次有寫）。只有第一筆走到的格（例：完整的例子都挑了 `oneOf` 的另一支）不強迫。
- 有條件的欄位另外要例子（含第一筆）：`requiredWhen` 至少一筆在條件成立時寫了它、`onlyWhen` 至少一筆條件不成立。理由：否則 (d)、(h) 沒有東西可以變形，等於沒驗。
- 一致性：(d)、(e)、(g) 從「只拿 `examples[1]`」改成**拿每一筆例子**變形（含第一筆；現有的 27 張照跑都過），路徑寫 `examples[i].…`，同一格同一個欄位同一步只報第一次（否則一個錯在好幾筆各報一次）。(d) 加上條件必填：條件成立時拿掉要擋。新的一步 **(h)**：`onlyWhen` 的欄位在條件不成立的物件裡多寫它（值拿例子裡同一格第一次寫的，每一格每一個欄位試一次），`validate` 要擋——否則欄位表比 `validate` 嚴。字母接在 (g) 後面，不改原本的字母。
- `outOfList` 順手修：null 不算；`[true, false]` 兩個都有時原本會回清單裡的 false，改成用字。

**補回的五張。**
- `net_region`：`sink`（沉溺的各項數字，`additionalProperties: false`；`layer_deep`、`deep_from` 互相條件必填；`lock.dc` 是 `oneOf` 的 `grade` 或 0～60）`requiredWhen`＋`onlyWhen` `pressure: [sink]`；`pursuit`、`unplug_trace` `onlyWhen` `pressure: [trace]`；`temper` 的值改成 `$defs.fx`（照 `net_affix` 的 fx，`additionalProperties: false`）。三筆例子：最小（none）、完整的追蹤度區（temper 寫齊十七個鍵）、沉溺區。`sink` 底下的 `step`、`unplug`、`lock` 不寫 `additionalProperties: false`（`validate` 對它們多的鍵不擋）。
- `net_site`：`block`（條件必填＋只給 `kind: block`）、`marker`（只給 block）、`setup`（只給 netrun）。三筆例子。
- `auction_lot`：`required` 只剩 `id`、`kind`；`part`、`blueprint`、`item`、`contract`、`effects`、`market` 都是條件必填；拿掉了 `part` 的 `lenient`。六筆例子（最小的零件、完整的機密、義體、藝術品、契約、只有效果的機密）。
- `residence.buy`：`type: ["integer", "null"]`，第三筆例子寫 null。
- `job.wage`：不在 `required`，`requiredWhen: { modes: absent, wage_formula: absent }`；拿掉 `lenient`。

**後果。**
- 後面的 schema 工單：互斥或看種類必填的欄位一律用 `requiredWhen`／`onlyWhen`，不再寫「請在 JSON 分頁寫」或為了最小的例子把條件必填寫成 `lenient` 的必填。
- `coverageProblems(table, examples?)` 的第二個參數從一筆改成例子的陣列（預設是欄位表自己的），回的路徑帶 `examples[i]`；`schemaConsistency` 的路徑也帶 `examples[i]`。目前只有測試用到。
- 介面（世界編輯器）要接：`FormField.nullable`、`requiredWhen`、`onlyWhen`、`whenText`，與 `whenHolds`。
- DATA 1.3 要跟著改的地方見工單回報（總指揮同步）。

## 實作補記：M7-names

工單 dev/work/M7-names.md 的 A 段（使用者 2026-12-04「所有編輯器物件請確保都有 id 與名稱」）。不變式 1451～1453。驗收測試：`engine/tests/core/M7-names-core.test.ts`、`engine/tests/studio/M7-names-studio.test.ts`；給 B 段（cpp-data）的 `engine/tests/pending/M7-names-data.test.ts`。

**背景。** 每一種內容都要能寫 `name`，可是 14 種的 `validate` 最外層不收多的鍵（12 張規則表：`sync_rule`、`net_enemy_rule`、`mech_rule`、`netcombat_rule`、`mark_rule`、`npc_interact_rule`、`npc_life_rule`、`scene_rule`、`night_rule`、`malware_rule`、`contract_rule`、`lure_rule`；加上 `npc_life`、`quest`），多一個 `name` 就整筆擋下（2026-12-04 拿規則包與基本世界每一筆加上 name 試載入量到的）。有的功能讀規則表時還會**重跑自己的格式檢查**（例：`nightRules` 不合格就整筆不用），所以只讓 `validate` 放行不夠，讀的時候也不能看到它。

**選項。**
1. 改 14 個 `validate`（與讀的那一頭）各自收 `name`：明白，但要動十幾個功能的檔，新的功能寫了最外層不收多鍵的 `validate` 又會漏。
2. 核心在 `validate` 之前把 `name` 拿掉：要 name 的種類（物品、人物……）反而讀不到它。
3. **核心給功能看的那一筆 name 不可列舉**（選這個）：`e.name` 讀得到（要 name 的種類照舊查），Object.keys、for…in、展開、JSON 看不到（最外層不收多鍵的種類不會把它當成多的鍵）；存進登錄表時，validate 不收可列舉 name 的種類，存的那一筆的 name 也不可列舉（讀規則表時重跑格式檢查、照鍵合併預設都看不到它）。功能一行都不用改，之後新的功能也自動收。代價：那幾種的 name 在 `JSON.stringify`、展開之後會不見（`get(...).name` 照樣讀得到）；目前沒有任何地方要讀規則表或 npc_life 的名稱。

**決定。**
- `NAME_FIELD`、`hideName` 在 `core/content/registry.ts`。`validateEntries`：功能的 `validate` 拿 `hideName(e)`；核心查格式（有寫就要是不空的文字；功能自己已經說了 name 的問題就不重複）。validate 這一層 name 仍是選填——舊測試的假資料不用補，「每一筆都有名稱」由 B 段的資料測試與世界編輯器的提醒管。
- 存的時候（`load`、`setEntry`、`applyOverlays`）：這一種收不收可列舉的 name，看第一筆有 name、本身合格的那一筆（可列舉的 name 讓 validate 多出問題就是不收），之後記住；快照、還原保留不可列舉的 name。量過：1,184 筆例子與資料，改前改後 validate 的結果完全一樣。
- 世界編輯器的提醒：名稱那一格 `nameKeyOf`（有 `name` 欄位是 `name`；沒有看 `x-cpp.title`，quest 是 `title`；指 `id` 的不算；都沒有不提醒）。沒寫或空白時 `checkEntryQuick` 報一條 warning（source `schema`、path 是那一格）；同一格已經有錯就不再加。不提醒沒有欄位表、或欄位表沒有名稱欄位的種類：不知道名稱放在哪（B 段之後每一張都有）。
- 欄位表 `x-cpp.editorRequired`（布林）：名稱欄位要在表單標必填、validate 又不擋時用。選「列在 `required`＋標記」而不是「不列在 `required`、只標記」：工單 B 段的寫法（`name` 一律列在 `required`），表單與介面現有的必填判斷不用改。語意：一致性 (d) 不比；`checkEntry` 沒寫它不算錯（放進 `CheckOptions.soft`，世界編輯器報成提醒）；`formModel` 另標 `editorRequired`。`blankEntry` 不變（照 `required` 填，空白值過不了的換成最小例子的值）。
- `titleKeyOf`：欄位表沒有 `name` 欄位、也沒寫 `x-cpp.title` 時，那一筆寫了 name 就顯示 name（B 段之前的規則表）。

**後果。**
- B 段（cpp-data）：每一張欄位表加名稱欄位（validate 不擋的寫 `editorRequired: true`），資料補名稱；`x-cpp.title` 指 `text`、`id` 的三張（`lifepath_entry`、`stream_goal`、`name_pool`）加了 name 之後拿掉 title（pending 測試要求清單顯示名稱）。
- 功能：不用改。要讀某一種的名稱就讀 `e.name`；不要靠 `JSON.stringify`、展開或 `Object.keys` 去拿。
- 介面：`FormField.editorRequired`（＊的說明）；提醒照既有的 warning 畫。

## 實作補記：M7-core-prompts

工單 dev/work/M7-core-prompts.md（M7-plan 第 20 張）。不變式 1438～1450。驗收測試：`engine/tests/shell/M7-core-prompts.test.ts`；給下游的 `engine/tests/pending/M7-prompt-data.test.ts`（第 21 張）、`engine/tests/pending/M7-lore.test.ts`（第 22 張）。資料的格式：`engine/data/prompts/README.md`。

**背景。** 每個任務的提示詞原本寫死在 `build` 裡（一段 system 字串加幾段 user），H5、H16、H17 是 `worldRulesText` 的常數；沒有提示詞組、沒有預設資料、沒有世界書的掛點，生圖的兩個任務自己拼 system（M7-image-core）。D4 定了方向，這一張定格式與組裝。

**決定。**
- **任務宣告、組裝來排**：`TaskDef.prompt`（`TaskPromptSpec`）宣告規則的段落（id 加程式裡的退路文字，`ruleSections` 照 role、framework、任務自己的段落、`$hard`、`$style`、execution、negative 排）、適用的硬規則、文風的分類、輸出格式那一句、成人路由帶的共用區塊、要不要城市與世界書、是不是正文（prose）、任務自己給的變數。`build` 只給這一次的 user 段落（`sections`）、條件（`on`）、變數（`vars`）、目標（`target`：`text:<槽>`、`intent:<id>`）、比對文字（`scan`）、生圖的覆寫（`rules`）。`composePrompt`（`shell/ai/compose.ts`）照 PROMPTS 3.1 排出 `system`、`systemParts`、user 段落與逐塊的來源。沒有宣告 `prompt` 的任務（只有測試的）照舊用 build 的 system，後面接 H5。
- **段落的取法**：提示詞組的段落差異 → 這一次的覆寫（生圖的 `ImagePrompts.rules`）→ 預設資料 → 程式。選「預設資料一層、程式退路一層」而不是把程式的文字整批搬到資料：第 21 張之前與沒傳 `promptDefaults` 的測試照舊有完整的提示詞，資料只要寫了就蓋過。
- **H5 是引擎的尾巴**：system 的最後一行一定是 `H5 …`（文字任務 `HARD_H5_TEXT`，生圖 `IMAGE_H5_RULE`），前一行是輸出格式那一句。PROMPTS 第 4 節說 H5 在「硬規則的最後」；放在整份 system 的最後更硬（世界書、自訂、成人區塊都在它前面，蓋不掉），而硬規則的行仍在規則塊裡。提示詞組的 `hard.H5`、`hard` 開頭的段落差異、預設資料的 H5 都在清理時丟掉（只提醒）。
- **硬規則的開關**：`Promptset.hard: Partial<Record<H1～H4、H6～H17, boolean>>`，沒寫的當開。每個任務送哪幾條照 PROMPTS 第 4 節的「適用」欄讀成 `HARD_ALL`（H1、H6～H10）、`HARD_WRITES`（H4、H13、H16、H17）、`HARD_RESULTS`（H11、H14）加各任務自己的（H2、H3、H12、H15）；生圖只送 H6、H9、H16。文字照「預設資料的這個任務 → 任務的退路（生圖的 H16）→ 預設資料的共用 → 程式（只有 H16、H17 有）」；沒有文字的那一條不送（第 21 張之前其他十四條不會出現）。
- **內容界線**：第一行是開著的硬規則摘要，之後只放預設資料 `limits` 裡有句子的題材；**引擎不寫題材的 id 或名字**。PROMPTS 第 8 節要「列出關掉的題材」，可是第 334 條要請求全文掃不到被關掉的東西；兩者合起來讀成「用描述不寫什麼的白話句子，不點名」，句子由資料寫。
- **文風的位置**：規則塊裡的 `<style>`（`$style` 槽位，在硬規則之後，6.6 節）照一般路由選、不含成人向的；成人路由多的合成 `<adult_style>` 放在第 6 項。這樣一般與成人路由在斷點①之前一字不差（3.1 節），代價是只套用到 narrate、不套用到 adult 的文風（終端紀錄、輕小說）在成人路由照樣送。
- **世界書**：核心的掛鉤 `ai.lore`（`core/state/hooks.ts`：`LoreQuery`、`LoreHit`、`LORE_STATUSES`）；組裝只看狀態：constant 進 system 的 `<lore>`、triggered 進 user 訊息最前面的 `<worldbook>`、成人的常駐只在成人路由（第 6 項）、其他狀態只在預覽列出。嚴格模式下回答的掛鉤改了狀態就丟錯。生圖的兩個任務不問。
- **正文正則與輸出清理**（`shell/ai/regex.ts`）：只對 prose 的任務（narrate、polish），在驗證之前、`<covered>` 先取出。清理的標籤清單合成一份 `CleanTag { tag, mode: 'strip' | 'unwrap', on }`（2.6 節說兩份清單；兩份的寫法清理時也收）。`<net>` 的段落標記暫定「〔網〕」。
- **變數**：核心的登錄表 `k.prompts.vars`（`PromptVarRegistry`，`core/action/promptVars.ts`），外殼登記 player、date、time、slot、district、block、facility；city、currency、language 來自預設資料與提示詞組；hard_rules、limits、style 是組出來的；任務自己的寫在 `TaskPromptSpec.vars`。只認 `{{小寫英數與底線}}`，酒館的巨集原樣留著（第 28 張處理）。
- **每一步存輸入**：`ChainRun` 在每個 AI 步驟送出前記下輸入（狀態是鏈開始時的一份複本，同一條鏈共用），只在記憶體；Game 留最近五樓、最多 100 條；讀檔、開新局、回退清空。只有任務鏈的步驟記；文字槽、判讀、生圖的單發任務不記。
- **Game.prompts（`GamePrompts`）**：`use`（換提示詞組，照原樣用，回傳提醒；有 image 那一塊交給 `GameImages.setPrompts`）、`defaultsAt`、`vars`、`preview`、`trial`、`recent`。`GameOptions.promptDefaults`、`promptHistory`、`promptset`。

**後果。**
- 第 21 張（cpp-data）照 `engine/data/prompts/README.md` 寫；`engine/data/index.ts` 再匯出 `PROMPT_DEFAULTS`、`PROMPT_HISTORY`；介面建 Game 時傳進來。PROMPTS 9.2 的 `shared/city.md` 改成 `shared/blocks.json` 的 `city`（引擎的資料只 import JSON）。
- 第 22 張（cpp-feature）做 `features/lore`：登記 `lore_entry`、回答 `ai.lore`，預算、gate、topics、變體都在功能裡。
- 第 23、24 張（studio）用 `game.prompts` 的 preview、trial、recent、vars、defaultsAt 與 `sanitizePromptset`、`exportPromptset`、`unknownVars`、`effectiveStyles`、`effectiveRegex`。
- 提示詞組的 `recipe`、`retries`、`routing`、`lore`、`imported` 這一張只清結構、原樣帶著；路由與重試照舊以 `AiSettings` 為準（第 25、26 張接）。
- 還沒有的變數：`{{pronoun}}`、`{{pov}}`、`{{sink_stage}}`、`{{length}}`（狀態裡還沒有稱呼與視角；由管那一塊的功能或之後的工單登記）。
- `shared.defeat`（戰敗規則）還沒有任務帶：戰敗事件的寫正文接上時在它的 `TaskPromptSpec.adult` 加上。
- 舊的 `WORLD_RULES_DEFAULT`、`worldRulesText` 不再送，留著給舊的程式讀；第 334 條裡那一句由硬規則的槽位與 H5 常數取代（第 1443 條）。

## 實作補記：M7-engine-followups

工單 dev/work/M7-engine-followups.md（M7 各張回報要引擎補的小介面，第 1～8 項；第 25 張 AI 工坊回報加的第 9～12 項）。不變式 1469～1480。驗收測試：`engine/tests/shell/M7-engine-followups.test.ts`、`engine/tests/studio/M7-engine-followups.test.ts`；給下游的 `engine/tests/pending/M7-data-params.test.ts`（工單 dev/work/M7-data-params.md）。都是補介面，不改規則與數值。

**背景。** 介面那幾張為了往前做，自己寫了幾份引擎該給的東西：「誰會擲」照抄 whoMatches、計數器頁自己做差集、清單加一格自己猜空白值、試載入世界包要建一個 Game、開新局先換包再建角（建角被擋時原本那一局的 kernel 已經換掉）、任務與槽的中文名字表、單列恢復預設與文風的規則邏輯、讀 ChainRegistry 的內部表。另外 prompt_review 是補登的（studio 在第一次用時往 Game 的登錄表塞），請求標成 trial；`VAR_RE` 把小寫的 `{{user}}`、`{{char}}` 換成空字串，和 PROMPTS 2.9 不合。

**決定。**
- **工具任務的執行入口 `GamePrompts.run(task, input, { chain? })`**：和 `trial` 同一條路（runTask、驗證夾值重試照舊、不套用），差別只在 `meta.chain`：預設 `TOOL_CHAIN`（`tool`），請 AI 看一下傳 `REVIEW_CHAIN`（`review`）。選「通用的 run 加 chain 參數」而不是開 `review()`：之後的工具任務（quest_designer 之類）不用再改 Game。prompt_review 改由 `Game.prepareKernel` 登記（每次換 kernel 都有），`ensurePromptReviewTask` 留著不做事（介面還在呼叫）。
- **`lifeRowReach` 放在功能 npcs、不放在 studio**：分層規則 studio 不 import 功能，比對又必須和執行時同一條，所以把比對抽成 `lifeRows.ts` 的 `whoHits`，`life.ts` 的 whoMatches 與 `reach.ts` 的 lifeRowReach 都用它；view 寫成和 studio 的 WorldView 結構相同的 `ReachView`，經 `engine/src/index.ts` 的功能匯出給介面。只看資料：執行時才生成的人、會不會過自己的日子、機率與條件都不判斷，用 `runtime` 標出來。寫了空的 who 照執行時算「誰都不擲」（不是「所有人」）。
- **沒宣告的計數器放在 usage、不放在 checkWorld**：`buildUsage` 的 `undeclaredCounters` 與 `usageOf` 的同名欄。放進 checkWorld 會讓清單的警告數與「真的基本世界沒有任何提醒」的測試跟著變，而計數器頁與用在哪的圖本來就讀 usage。功能自己的計數器（id 有冒號）不算。
- **`blankField` 與 `blankEntry` 同一套**：單格的空白值照 blankOf，過不了這一格的檢查才用這一格自己的 examples；可以是 null 的照型別或列舉的第一個，`notNull` 給介面「從 null 換成有值」用。
- **效果與條件的參數寫成資料（參數表）**：`validate` 是手寫的函式，讀不出欄位；在每個 `register` 上加欄位描述要改一百多處程式、而且和 validate 兩份真相。照 D3「欄位表另寫、validate 是唯一的真相、一致性測試把關」同一個原則，參數表是 `engine/data/schemas/params/<of>/<kind>.json`，格式是欄位表的一格物件加 `of`、`kind`（`ParamTable`、`PARAM_TABLE_META`、`paramTableProblems`），種類清單以 kernel 的登錄表為準（`kindCatalog`），參數表由呼叫端傳進來（studio 不 import data）。資料交給 cpp-data（M7-data-params）。代價：參數表寫完之前子編輯器只能給 JSON。
- **`previewWorld` 是 loadWorld 加 packWarnings**：和 Game 的建構同一條路，所以報告一模一樣；`saved` 讓「讀檔前先比對」也不用建 Game。
- **`newGame` 帶 packs 是暫時換上、失敗換回**：game.new 的掛鉤、setup 與開局報告的提交都要讀新的 kernel（建角的檢查看的是新世界的內容），所以先換上 kernel 與任務登錄表，整件事在旁邊的狀態上做完才換進來；任何一步丟錯就把 kernel 與任務登錄表換回去再丟。setup 多收一個參數 `k`（舊的呼叫照常）。注意：kernel 上的設定（例：介面的 `setSceneMode(g.k, …)`）換 kernel 之後要重設，和 setPacks 一樣。
- **酒館巨集照名字留著**：`ST_MACROS`（和 M7-st-import 的 `ST_KNOWN_MACROS` 同一份名字）不在字典裡時原樣留下、不列成字典外；字典裡有同名的照字典換（time、date 是內建的變數，照遊戲的時間）。`VAR_RE` 不改（只認小寫，大寫的巨集本來就不會被換）。
- **ChainRegistry 開 `list()`、`ids()`**：照註冊的順序，回新的陣列。
- **任務、槽、判讀的名字寫在登記上**：`TaskDef.name`、`TaskDef.group`（`TASK_GROUPS` 照 AI_TASKS 第 4 節與 PROMPTS 2.3：每一回合、成人場景、輿論戰與委託、按需、媒體、Agent 支線、工具類、文字槽、判讀）、`TextSlotDef.name`、`IntentDef.name`（PROMPTS 2.3「項目名是功能宣告的名字」）。選登記而不是預設資料：名字跟著程式的有無走（功能沒裝就沒有那一頁），玩家也不該在提示詞組改名字。studio 的 `promptsCtx` 多一個 `targets`（每一個提示詞組的鍵一筆），`targetLabel`、`promptTree` 給介面畫樹。六個功能的槽與判讀補了 name。
- **比較的列帶 `restore`**：每一列多 `restorable` 與不可列舉的 `restore(set)`，恢復的寫法和「套用新預設」拿掉玩家那一格的是同一個函式（合併與單列恢復不會各說各話）；玩家自己的東西恢復是刪掉。不可列舉是為了列照樣是可以存、可以比的資料。文風的 `styleRows`、`withStyle`、`moveStyle` 搬進 studio，順序與內容和組裝的 `effectiveStyles` 同一套。

**後果。**
- 介面：AI 工坊改讀引擎的名字與樹、單列恢復、文風的三個函式，`ui/src/lib/workshopView.ts` 的名字表與 `ui/src/lib/promptEdit.ts` 的 restoreRow、canRestore、styleRows、withStyle、moveStyle 已經拿掉（這一張順手改了）。還沒換的：`ui/src/components/editor/blank.ts` 改用 `blankField`、`NpcLifeReach.vue` 改用 `lifeRowReach`、`ui/src/lib/counterView.ts` 改用 `undeclaredCounters`、世界包對話框改用 `previewWorld`、開新局改成 `newGame({ packs, setup })` 並在 setup 裡用 `k` 跑建角（換 kernel 之後重設場景模式之類的 kernel 設定）。任務鏈的中文名字（`ui/src/lib/chainView.ts` 的 `CHAIN_NAMES`）還是介面的表，之後要的話照同樣的寫法在 `ChainTemplate` 加 name。
- 資料：M7-data-params 寫完參數表之前，`kindCatalog` 的每一種 `fields` 是 null。
- 第 27 張（M7-st-import）的 `ST_KNOWN_MACROS` 可以改成讀 shell 的 `ST_MACROS`（加上 `//`），兩份名字就只有一份。

## 實作補記：M7-engine-followups-2

工單 dev/work/M7-engine-followups-2.md（M7-deferred-entry、M7-data-params、M7-ui-image-a、區域狀態那一批回報要引擎補的，第 1～14 項；第 11 項介面已做）。不變式 1519～1531。驗收測試：`engine/tests/features/M7-engine-followups-2.test.ts`、`engine/tests/studio/M7-engine-followups-2.test.ts`、搬好的 `engine/tests/data/M7-data-params.test.ts`；給下游的 `engine/tests/pending/M7-prompt-samples.test.ts`、`M7-data-params-2.test.ts`、`M7-arena-foes.test.ts`（cpp-data）與 `ui/tests/pending/M7-engine-followups-2-ui.test.ts`（cpp-ui；原文在工單裡）。

**背景。** 介面接推遲的入口時自己補了幾樣引擎該給的：預備技能只有 id、scope、key、target，剩多久由介面猜；擂台的對手是示意包的固定五個、入口是主畫面自己判斷；任務鏈的中文名是介面的表；試跑的樣本情境在介面。參數表寫完後，有一批規則（嚴格大於、至少寫一個、只能寫一個）只能寫在 help。車站畫面的掃描只有線本身的值，臨檢加掃看不到。

**決定。**
- **`prepView` 放在功能 abilities**：剩多久的說法要和用掉的規則（`bringPrep`、end.ts、opinion.ts 的 `usedPrep`）同一套，所以寫在同一個功能裡，一筆一句 `left`，介面照抄。只要 `content` 與 `activity`（找進行中的委託），純函式。
- **擂台的對手是內容種類 `arena_foe`，不是設施種類上的欄位**：常客是世界的內容（名字、一句介紹、哪幾級、多常出現、哪幾種擂台），玩家的世界包要能加；寫在 `facility_type.arena` 上會讓每一種擂台各抄一份名單，也不能單獨加一個人。`venues` 沒寫是每一種擂台。每天幾個是規則表 `arena_rule.daily`（預設 5）。
- **今天的對手用 `deriveRng(seed, 'arena/today/<種類>/<街區>/<設施>', 第幾天)`**：和 `state.rng.cursor` 無關，所以擲過骰子、讀檔重來都一樣；不同的擂台各自一份。照 id 排序再抽，內容載入的順序不影響結果。
- **擂台的題材標籤預設不寫**：引擎支援 `facility_type.arena.tags` 與 `arena_foe.tags`，被關掉的擋報名、不抽那個常客；內建資料先不寫，擂台與常客要不要掛標籤、掛哪個，是使用者的裁決（LEWD_SYSTEM 第 9 節的十二個標籤沒有一個直接對上「感官過載的對打」；可能用得上的是對象的性別那幾個〔male_partner、femboy_partner……〕，那要看每一個常客是誰，寫在常客的 tags）。內容篩選是玩家自己開關的偏好，不是審核（dev/project.md 最高準則）。
- **常客的 foe 找不到敵人是警告、不是 `ready` 的錯**：常客可以是只在狀態裡的角色（開局生成的 NPC），載入內容時查不到；用 feature 的 `warnings`。venues 是設施種類，照常在 `ready` 擋。
- **格子項目 `arena.enter` 由功能自己用 `grid.usesOf` 掛**，原因是 `arenaBlock`；名字「報名（<擂台名>）」。
- **任務鏈的名字寫在 `ChainTemplate.name`**（照 TaskDef 的做法），`chainLabel` 統一退路。
- **參數表的表達力（第 7 項）：只加 `exclusiveMinimum`、`exclusiveMaximum`**。「至少寫一個」用既有的 `x-cpp.requiredWhen`（其他的都 absent）、「只能寫一個」用 `x-cpp.onlyWhen`、「二選一」兩個都寫；聯合型別用 type 陣列或 oneOf、自由物件用 additionalProperties 加 json 小工具、`pick:<鍵>` 用 pattern；跨欄位比大小、要看內容或狀態的照舊只在 validate 擋、help 寫清楚。不加 `anyRequired`、`x-cpp.oneOf`：既有的條件已經寫得出來，多一種寫法表單、空白值、meta 檢查都要多一條路，而且兩種寫法會在資料裡混用。對照表寫在 engine/schemas/README.md「表達不出的規則怎麼寫」，改資料是 M7-data-params-2。
- **樣本情境是資料（`engine/data/prompts/samples/<任務>.json`），格式與檢查在 studio**：一筆 `{ id, name, adult?, input }`，input 是任務 `build` 收的輸入（不是組好的文字），換提示詞組照樣能預覽。不放進 GameOptions：只有工坊用，`samplesFor` 收資料當參數。`promptSampleProblems` 用 `prompts.preview` 實際組一次，抓缺欄位露出的 `undefined`／`[object Object]`／`NaN`。prompt_review 不寫樣本（輸入是玩家的提示詞組本身）。
- **車站的掃描抽成 `gateScan`**：上車與車站畫面同一個函式，畫面不再自己加區域狀態。
- **第 14 項時段直播吃不吃區域狀態**：使用者已裁決「要接，和一般直播一樣」；本張沒有動 live/slot.ts，排在 M7-user-1204-fixes。
- **M7-data-params 的驗收測試（第 6 項）**：例子在「CORE_PACK 加測試自己的最小內容（PARAM_WORLD）」的世界裡驗，EffectCtx 帶 content；要執行時的狀態才過得了的種類（STATEFUL）只准剩那一句。搬到 `engine/tests/data/`。
- **介面的兩處 Math.random（M7-gaps-ui 的掃描）**：`ui/src/ai/image/novelai.ts` 沒給種子時、`ui/src/lib/runId.ts` 的退路，都改用 `crypto.getRandomValues`（runId 的退路是時間與計數器混出來的）。兩處都不是遊戲狀態，用不上存檔的種子；但掃描的目的是讓「亂數只有一個來源」一眼看得出來，改程式比加允許清單便宜。

**後果。**
- 介面：dev/work/M7-engine-followups-2-ui.md（八項）。那張做完之前，站在擂台上右欄會有兩項擂台（介面自己 push 的那一項，和引擎的 `arena.enter`；後者點了是「這一項的畫面還沒有接上引擎」）。
- 資料：M7-arena-foes（正式的常客名單）、M7-prompt-samples（每個任務 2～3 個樣本）、M7-data-params-2（把 help 裡的規則改成表單看得懂的寫法）。
- `engine/data/rules/arena_rules.json` 加了 `daily: 5`（M4-data-rules 要求資料每一格等於預設）。

## 實作補記：M7-st-chat

工單 dev/work/M7-st-chat.md（M7-plan 第 28 張；架構師自己做）。不變式 1560～1575。驗收測試：`engine/tests/shell/M7-st-chat.test.ts`（先寫在 tests/pending、做完搬過來）。程式：`engine/src/shell/ai/stchat.ts`（新）、`compose.ts`、`tasks.ts`、`promptRuntime.ts`、`provider.ts`、`settings.ts`、`freeAction.ts`，studio 的 `prompts/preview.ts` 只加名字。

**背景。** 第 27 張把酒館的預設轉成提示詞組的「匯入」區塊（`StBlock` 加 `on`），條目照原文、巨集不展開；送出時怎麼排是這一張（D7「執行時只有一個轉接層」）。本遊戲的請求原本只有一則 user（PROMPTS 3.1），酒館的預設卻假設有一串對話：前段條目、對話紀錄、深度注入、聊天紀錄之後的條目、最後一則 assistant 的預填，巨集用 `setvar`／`getvar` 在條目之間傳值。兩份樣本都依賴這些（Izumi 的 `<history>` 包住對話紀錄、`<Master_input>{{lastUserMessage}}`，前段有 assistant 的對白；Meowssiah 全是 system 條目、靠 `{{user}}` 與 `{{trim}}`）。

**選項與決定。**
- **轉接在哪裡做**：A 在 runTask 另開一條「酒館模式」；B 在組裝（`composePrompt`）裡多組一份 `ComposedPrompt.st`，送出時由 `requestMessages` 接成 messages。選 B：預覽、試跑、正式送出都走同一個組裝與同一個 `requestMessages`，預覽等於送出（1573）；沒有生效時 `st` 不存在，請求逐位元組相同（1560）。代價是 `ComposedPrompt` 多一個選填欄位、`PromptBlock` 多 `role`、`BlockSource` 多 `imported`、`history`（studio 的預覽表要跟著加名字）。
- **只有開頭那一段 system 條目進 system**：酒館接 Claude 時把開頭連續的 system 訊息併進 system、其餘的 system 改成 user；我們照做，後面接 PROMPTS 2.6 原文的橋接句，再接本遊戲的 system，H5 仍在最後（1562）。另一個做法是「所有 system 條目都進 system」，但會把 late 的條目（樣本裡 19、22 條，多是「現在開始寫」這類收尾指令）搬離它們本來的位置，失去預設作者要的順序，所以不採用。前段一條都沒送出時不接橋接句（橋接句說的是「以上」）。
- **對話紀錄怎麼來**：本遊戲沒有聊天紀錄，用最近 5 份有正文、沒被收回的報告（PROMPTS 2.6「取最近幾樓」的暫定讀法；常數 `ST_HISTORY_FLOORS` 另寫，避免 compose 依賴 promptRuntime 的 `RECENT_FLOORS` 造成循環引用，測試保證兩個一樣）。user 是玩家的原話，沒有原話用行動摘要 `（名字）`；這一步的 user 由 narrate、polish 的 build 給（`TaskPrompt.chat`：原話 → 寫法指令 → 行動摘要）。只有預設裡開著 `chatHistory` 槽位才帶，沒有槽位的預設等於作者不要對話紀錄。被收回的報告不算（它的變更已經不算數，正文也不該當成發生過；暫定）。
- **合併相鄰同角色**：不少服務要 user／assistant 交替、第一則是 user；合起來各家都收，也和酒館接這些服務時的做法一樣。合併時中間空一行。合完第一則是 assistant（Izumi 的前段就是）時補一則 `ST_FIRST_USER`「（開始）」（暫定）。
- **預填看服務商的能力**：`Provider.supports.prefill`（選填，沒寫是不收）。不收的照 PROMPTS 2.6 改成本次要求最後一段「請以下面這段開頭寫：」，放在 `<previous_error>` 之前（`<previous_error>` 一定在最後，3.1）；收的才送最後一則 assistant。預覽照不收的排（預覽沒有選定的服務商）。`AttemptLog.prompt` 照舊只存本次要求那一則，存檔不因條目與對話紀錄變大。
- **巨集只算匯入的字**：本遊戲自己的提示詞與玩家的自訂照舊不算酒館巨集（M7-engine-followups 的 `fillVars` 留著它們）。PROMPTS 2.9 原本寫「送出時才算」沒說範圍；只算匯入的字，玩家才不會在自己的自訂裡被意外代換（例：寫給 AI 看的 `{{user}}` 說明）。等使用者確認。
- **巨集照請求裡的最後順序算、一份請求一份變數**：順序是前段條目 → 深度條目（照插的位置）→ late → 預填，這和酒館「照送出的順序算」一致；Izumi 前段 `setvar`、late `getvar` 才拿得到。`random`、`roll` 用 `deriveRng(state.rng, 'st_macros/<目標>')`：同一個狀態的預覽與送出一樣、自動重試沿用同一份組好的請求、不動存檔的亂數。`{{trim}}` 在一條條目裡先整段處理（拿掉它與前後的換行），再算其他的。
- **正則照深度只改送給模型的對話紀錄**：深度從對話紀錄尾端算（這一步的 user 是 0），store 的輸入正則不看深度（酒館在輸入那一刻就改了存起來的字；我們不改存檔的原話，在送出時補套），display 的不套、內建的兩條不套（存檔時已經套過）。條目與本次要求不套正則。替換字串照 `applyRegex`（JS 的 `$1`），不算巨集；`substituteRegex`（比對字串裡算巨集）照原樣存著、不做。
- **取樣**：`TaskParams` 多 `topP`、`topK`、`frequencyPenalty`、`presencePenalty`，`sanitizeTaskParams` 照範圍清（設定裡也可以寫）。疊法逐欄 `*` → 匯入的 → 任務自己的（暫定）：玩家在設定或工坊替這個任務設的最優先，匯入的取樣是預設作者的建議，比「所有任務」那一列具體。只有寫正文、匯入生效時才給。用不上的欄位由服務商自己不送（現在的 Claude 模型不收溫度、top_p、top_k）。
- **給畫面的開關是純函式**：`setStEntry`（radio 只留一條）、`setStImported`；radio 的規則只寫一次，介面不自己判。

**沒做的。**
- **思考欄**（PROMPTS 2.6「只有預設裡有拿工具當思考管道的寫法時才開」）：要判斷「有沒有這種寫法」就得看腳本或工具的內容，和第二批裁決第 3 條「腳本不偵測、不分類」衝突，第 27 張也照它只記個數。所以不開；`<think_nya>` 這類思考標籤照舊由內建的思考標籤清理拿掉。等使用者決定拿掉這一條或改成玩家手動開。
- `squashSystem`：我們的排法本來就把相鄰同角色合成一則，不另外處理。

**後果。**
- 第 29 張（M7-ui-st）：開關用 `setStEntry`、`setStImported`；預覽讀 `game.prompts.preview` 的 `composed.blocks`（新的塊有 `role`，分組 `imported`、`history`）；`ComposedPrompt.st` 給「這一次送了哪些條目」。
- 服務商（M7-ai-providers）：收預填的服務商把 `supports.prefill` 設成 true；相容 OpenAI 的服務照能力表送 `top_p`、`top_k`、`frequency_penalty`、`presence_penalty`，Anthropic 不送溫度與 top_p、top_k（`TaskParams` 的註解）。
- 前段條目有每次都不同的巨集（`random`、`roll`、`time`、`date`、`lastUserMessage`）時，system 的前綴每次不同、快取斷點①之前的快取失效：照 PROMPTS 2.6「只提醒、不改」（Q17(b)），提醒由匯入報告與工坊負責。
- 暫定（等使用者）：`ST_CHAR_FALLBACK`「主持人」、`ST_FIRST_USER`「（開始）」、`ST_KIND_NAME`、被收回的不算、取樣的疊法、巨集只算匯入的字、思考欄。

## 實作補記：M7-ts-core

工單 dev/work/M7-ts-core.md（M7-plan 第 40 張；架構師自己做）。不變式 1576～1590：1576～1584 是這一張的，1585～1587 給第 41 張、1588～1590 給第 42 張（pending）。驗收測試：`engine/tests/core/M7-ts-core.test.ts`；給下游的 `engine/tests/pending/M7-ts-body.test.ts`、`engine/tests/pending/M7-ts-bodywork.test.ts`。程式：`core/types/body.ts`（新，L0）、`core/rules/body.ts`（新，L4）、`core/state/hooks.ts`（三個掛點的型別）、`core/state/coreChanges.ts`（`actor.gender`）、`core/types/report.ts`（只改註解）。

**背景。** 草稿照 Q35 建議 (a) 寫：器官與性別的相容表放 bodywork 的規則表（`bodywork_rule.fit`，世界包可改），手術後相容的性別有兩個以上時由玩家選（`BodyPatch.gender`），療程可以分期、中途停退錢。使用者第四批裁決與「性別照身體查表」（含同日的補）改成：

- 性別由「胸 × 性器官 × 臉」查表，**每一格只對到一個性別**，不需要玩家選。
- 療程一次付清，中途可以停、不退錢；療程期間有每日事件。
- 私處加裝的義體不算進查表（「M7 延後項目的處置」第 11 條）。
- 舊存檔讀檔不改性別，只有身體改變時才查表。

**選項與決定。**
- **查表放哪裡**：A 照草稿放 bodywork 的規則表；B 放核心的純函式（`genderOfBody`）。選 B：
  - 每一格唯一之後，表上沒有可以讓資料調的選擇。
  - 建角（creation）、NPC 生成（npcs）、療程與手術（bodywork）、事件的 `body_step` 四處都要查同一張表；放在任何一個 L6 功能裡，其他功能都讀不到（L6 之間不能 import）。
  - 代價：世界包不能改性別的界線。界線是使用者定的規則，不是數值；兩個門檻寫成 L0 的常數 `GENDER_BUST_TS_FROM`（中）、`GENDER_FACE_MALE_UPTO`（偏陽剛）。
- **沒存的胸與臉怎麼查**：A 把沒存的格子當成「每一級都可能」，取聯集；B 每種性別一份確定的預設 `GENDER_BODY_DEFAULTS`（男：胸平、臉偏陽剛；男娘：胸平；其餘取清單中間偏小那一級），而且每種性別的預設都落在自己的格子裡。選 B：
  - A 讓「什麼都沒寫的男性」同時落在男與男娘兩格，查表就不唯一，又回到要玩家選。
  - B 讓空白的身體查表一定回到原本的性別，舊存檔不必遷移。
  - 代價：男性的臉預設從「中性」變「偏陽剛」，男娘的胸預設從「中」變「平」。creation 的 `defaultValue` 只差這兩格（測試逐格比過），第 41 張改用核心的。描寫與 `body_step` 從這裡起算。**暫定，等使用者。**
- **什麼時候查表**：只有胸（`bust_size`）、臉（`face_gender`）、性器官三者之一**存的值**真的變了才查（`genderInputsChanged`）。讀檔不查；改腰、改臀也不查。所以舊存檔裡 M6 允許的「男性、胸大」，做腰的療程時不會被換性別；只有動到胸、臉或器官才照表走。這是 DECISIONS「只有身體改變時才查表」的讀法：只算會影響查表的那幾格。**暫定。**
- **性別換了時把預設寫死**：性別換了，沒存的胸與臉照**原本**性別的預設寫進改完的 `look.body`（`planBody`）。不寫的話，男變男娘之後，沒存的臉預設會從「偏陽剛」跳成「中性」：畫面與描寫的值自己變了，下一次查表也可能不同。
- **誰接 `actor.gender`**：核心的 `bodyPatch` 在回答的功能給的變更最後接一筆。條件是這個人在 `state.actors` 裡，而且回答裡還沒有這一筆。
  - 回答的功能（現在是 creation，之後的 npcs）不必各自查表。
  - `BodyPatch` 不收 `gender`：草稿的「玩家選」沒有了，呼叫的人只能改身體，不能指定性別。
- **呼叫的函式放 L4**：`bodyOf`、`planBody`、`bodyPatch` 要查表（L4 的純函式），L3 不能 import L4，所以三個都放 `core/rules/body.ts`，不放草稿寫的 `hooks.ts`。`hooks.ts` 只加三個掛點的型別。
- **`body.block` 與 `body.patch` 拿到算好的結果**：問題 `BodyQuery` 帶 `sheet`（現在）與 `next`（改完、含性別與 `genderChanged`），擋的與寫的功能不必自己重算。例：之後要擋「成人場景中不能換性別」，看 `next.genderChanged` 就好。
- **`body.patch` 只看 owner 的回答**：別的功能回答也不算；owner 回答原因就回傳原因。一個人的身體只歸一個功能管：嚴格模式下兩個功能都回答 `body.of` 就丟錯。
- **療程的 G3（給第 42 張）**：bills 的寫法是直接看委託副本。bodywork 改成問 `k.activity.blockOf(state, 'commit:bodywork.grow')`：任何擋這個提交的活動（委託副本，或之後的別種活動）進行中，都先記著不長，出來之後的下一次 `time.passed` 補一次。測試用替身活動驗。
- **每日事件（給第 42 張）**：專用觸發點 `bodywork_day`（`where.day` 是療程的第幾天）。觸發點只能掛在報告上（導演在 `turn.end` 讀），所以放在一份 `bodywork.day` 的報告上。
  - 每跨過一個 08:00 一個。
  - 一次跨很多天最多補最近 3 個（同導演的 MAX_CATCH_UP）。
  - 人在活動裡不出、之後也不補。
  - 事件內容由資料工單寫（EVENTS 的事件 `when` 聽 `bodywork_day`）。**暫定。**
- **折扣只用在療程**：規則表 `course.discounts`；手術不打折（Q32 只講療程的價目）。**暫定，等使用者。**
- **術後休養擋手術、療程進行中擋手術**：狀況 `bodywork_recovery` 帶 `until`，休養完才能再動手術；療程不看休養。停療程不必回療養院。**暫定。**

**沒做的。**
- 相容表 `bodywork_rule.fit`、`BodyPatch.gender`、分期、中途停退錢：被第四批裁決取代。
- NPC 的療程（Q37 只做主角）：之後 npcs 回答同兩個掛點就好，bodywork 不必改。

**`.gender` 審查（只讀）。**
- 讀 `.gender` 的地方都是當下讀：defeat、enemies、scene 的模型、creation、npcs、`shell/ai/people.ts`。
- 存起來的只有兩處，都不受影響：
  - 場景結束時寫進紀錄的 `look_gender`：那一刻的紀錄，夜課讀它也是讀當時的。
  - 內海場景開始時記的 `genders`：只在 net 層，讀的是化身。
- 化身（`ext.deck.avatar`）有自己的性別，不受 TS 影響。
- 沒有地方把主角的性別存進 `ext` 或旗標。
- `shell/ai/people.ts` 用 `adultLookText(look, gender)`：第 41 張讓它照 `organsOf` 之後自動跟著器官，shell 不必改。

**後果。**
- 第 41 張（dev/work/M7-ts-body.md）：
  - creation 替主角回答 `body.of`、`body.patch`；`look.private.organs`；私處的組字照 `organsOf`。
  - cyberware 回答 `body.block`。
  - 建角照查表擋；`bodyDefaults` 改成 `GENDER_BODY_DEFAULTS`。
  - NPC 生成照表抽。
  - `body_step` 走 `planBody` 並接 `actor.gender`。
  - 欄位表改從核心匯入。
  - M6-body 有三條測試的期望要跟著改（工單列了）。
- 第 42 張（dev/work/M7-ts-bodywork.md）：功能 `bodywork`，介面與句子寫在工單與 pending 測試。
- 暫定（等使用者）：
  - `GENDER_BODY_DEFAULTS` 的兩格（男的臉、男娘的胸）。
  - 只有胸、臉、器官變了才查表。
  - 折扣只用在療程。
  - 每日事件的頻率、補的上限，以及活動中的天數不補。

## 實作補記：M7-ts-bodywork

工單 dev/work/M7-ts-bodywork.md（M7-plan 第 42 張；cpp-feature）。不變式 1588～1590。驗收測試：`engine/tests/features/M7-ts-bodywork.test.ts`。程式：`engine/src/features/bodywork/`（`index.ts`、`model.ts`、`course.ts`、`surgery.ts`、`time.ts`、`view.ts`）、`engine/src/features/index.ts`（加一行）。核心、creation、cyberware、npcs 都沒改：缺的介面沒有出現。

**照工單做的。** 規則表 `bodywork_rule`（可蓋）、設施種類的 `bodywork` 欄位、療程（報價、開始、長、停）、受體檢驗、手術（報價、做）、`time.passed` 順序 18、給畫面的 `bodyworkView`。改身體一律走核心的 `bodyPatch`；手術的義體擋由 cyberware 的 `body.block` 回答，原因句原樣回傳。

**實作時定的細節（暫定）。**
- **規則表「每個欄位都要寫」**：載入時檢查（格式不對載入失敗），讀的時候整筆照資料；沒有載入（沒有 `default` 那一筆）才用 `DEFAULT_BODYWORK_RULE`。預設的勢力是 `nectar`，所以只在載入了規則表時才查勢力在不在內容裡（`ready`），否則沒有蜜腺的測試世界會整個載入失敗。
- **查好感與敵對值看不到量表**：沒登記 `favor`、`hostility` 量表時當 0（好感不夠擋下），不丟錯。
- **報價的檢查順序**：工單的第 6 項（格子）需要現在的身體才能判斷「已經是那個值」，所以格式、重複、欄位與值先驗（純的），再取身體（取不到是 `BODY_UNAVAILABLE`），最後才比「已經是那個值」。和工單的順序只在「身體取不到」與「已經是那個值」之間不同（身體取不到時，後者沒得比，所以先回 `BODY_UNAVAILABLE`）。
- **模擬狀態**：長的每一份用前一份套完變更的複製往下算（同 bills 的 settle）；每一次重新問 `bodyOf`，所以性別在療程中途換了，後面的「現在的值」照新性別的預設。
- **每日事件那一份的摘要**：「身體療程第 N 天。」，連續幾天寫「第 N～M 天。」；被 G3 擋的那一次整個不出（長與每日事件都不出）。
- **長完的判定**：`grown + 1 >= max(steps)`（至少 1）；所有格子都已經被別的事改到目標時，也算一次 `grown`，沒有觸發點，摘要寫「這一次沒有要長的地方」。
- **手術的 `from`／`to`／觸發點**：`organKey`（`penis`、`vulva`、`both`）；「換」是同時有拆有裝；`plan.private` 裡給了現有器官的值會被忽略（手術不改留著的器官）。
- **狀況沒有登記**：`bodywork_growing`、`bodywork_recovery` 只寫在 `actor.conditions`（只給描寫用，沒有條件種類）。
- **`bodywork.day` 沒有 changes**：`kind: 'system'`；觸發點之外只有一句摘要。

**給後面的。**
- 第 43 張（資料）：`bodywork.json` 要等於 `DEFAULT_BODYWORK_RULE` 再加性別流動的標籤；`faction` 是 `nectar`；療養院設施種類加 `bodywork: {}`；`event_scopes` 收 `body_change`、`bodywork_day`；事件的 `when` 聽 `bodywork_day` 時 `where.day` 是第幾天（數字）。
- 第 44 張（介面）：只呼叫 `courseQuote`／`courseDraft`／`stopDraft`／`receptorDraft`／`surgeryQuote`／`surgeryDraft`／`bodyworkView`（從 `features/bodywork` 匯出，不從內部檔 import）；原因句、價錢、天數都用引擎給的；手術的「做完之後的性別」是 `SurgeryQuote.gender`；進度的下一次與結束時刻是遊戲總分鐘（`toMinutes` 的算法）。


## 實作補記：M7-ts-data

工單 dev/work/M7-ts-data.md（M7-plan 第 43 張；cpp-data）。驗收測試：`engine/tests/data/M7-ts-data.test.ts`。沒有改 `engine/src`。

- 規則表 `data/rules/bodywork.json`（id `default`）等於 `DEFAULT_BODYWORK_RULE`，只有 `surgery.requires_tags` 多 **`tendency:性別流動`**（題材標籤照既有的 `tendency:<標籤>` 寫法；暫定，見 M7-plan 9.7 的 AA）。欄位表 `schemas/bodywork_rule.json`，療養院 `sanatorium` 加 `bodywork: {}`，事件範圍 `bodywork`（`body_change` 0.5、`bodywork_day` 0.3，暫定）。
- 身體感覺的事件 78 筆（`data/world/bodywork_events.json`）：`where` 是精確比對，往上與往下沒辦法用陣列分開，所以有級數的欄位每一個相鄰的級別各一筆。要縮成每欄兩筆，需要 `body_change` 的 `where` 多帶 `dir`（`features/bodywork` 的 `grow`；建議併進下一張 engine followups，不在這一張）。
- 第 44 張：設定的內容篩選要有「性別流動」一項，對到 `tendency:性別流動`（`ui/src/lib/engineView.ts` 的 `FILTER_TAGS` 現在沒有）。

## 實作補記：M7-ts-ui

工單 dev/work/M7-ts-ui.md（M7-plan 第 44 張；cpp-ui）。驗收測試：`ui/tests/body/M7-ts-ui.test.ts`。沒有改 `engine/`。

- 診所對話框多「身體療程」「手術」；蜜腺療養院不是診所，所以 `body.clinicGate()` 多算「腳下是療養院」（原本的義體閘門留成 `body.cyberGate()`），站在療養院時對話框只有這兩個分頁。手術分頁照 `bodyworkView().surgeryOffered`，好感不夠由報價的原因句說。角色卡多「長合中」「術後休養」，身體分頁多「體態」，成人分頁的私處照器官。示意世界的刀巷多蜜腺療養院。
- **引擎的兩個問題（沒有動，等架構師）**：(1) `sanitizeRules` 用 `isId`（只收小寫英數與 `_.:-`）過濾 `contentOff`，`tendency:性別流動` 這種中文標籤 id 會被整個丟掉，玩家關掉「性別流動」不會讓手術消失；選項：放寬 `contentOff` 的字元（建議，標籤 id 本來就是玩家看不到的鍵）／改用 ASCII 的標籤（例：`tendency:fluid`，要改第 43 張的資料與設計書各處）。(2) `bodyworkView` 沒給「共幾次」、`privateOptions` 不吃器官，介面各自用現有的匯出補了（`readBodywork` 取各格 `steps` 最大值；`privateOptions('futa')` 再照 `organsOf` 挑）。

## 實作補記：M7-audio-core

工單 dev/work/M7-audio-core.md（M7-plan 第 45 張；架構師自己做；草稿照第四批裁決改成定稿）。不變式 1591～1600：1591～1598 是這一張的，1599 給第 46 張、1600 給第 47 張（pending）。驗收測試：`engine/tests/shell/M7-audio-core.test.ts`；給下游的 `engine/tests/pending/M7-audio-data.test.ts`、`ui/tests/pending/M7-audio-player.test.ts`。程式：`core/content/audio.ts`（新，L2）、`core/kernel.ts`（登記）、`shell/audio/index.ts`（新，L7）、`shell/game.ts`（`Game.audio`）；欄位表 `engine/data/schemas/audio_asset.json`、`audio_rule.json`。設計書：docs/art/AUDIO.md（新）、DATA 第 17 節。

**和草稿不同的地方**（照 Q40～Q43；逐條列在工單第 1 節）：四種內容收成兩種；推的規則從資料改成引擎的常數表；拿掉拍子的 `cue`、掛點 `audio.mood`、`bgm_rule` 的條件、`cue_rule.fx`、`audioProblems`；`musicFor` 回候選的槽（播放層放第一個有東西的），因為音樂槽在 M7 都是空的；`license` 不在載入時擋。`TimelineBeat` 與 `core/state/hooks.ts` 都沒有動。

**選項與決定。**
- **槽的清單怎麼定**：A 粗的幾槽（戰鬥一首、城裡一首）；B 照引擎已經有的語意分得細（拍子的戰鬥事件、整份報告的四種結果、每一種有自己畫面的活動、區與時段、設施種類、區域狀態）。選 B：槽是空的不出聲、也不花錢，之後放音檔時只要往槽裡放；反過來，粗的槽之後要拆就要改程式。細到「同一個畫面不同的事」為止，不細到「哪一個任務、哪一個敵人」（Q40：資料不能自己指定）。**清單本身暫定，等使用者確認。**
- **四族**：區（白天、夜晚）、設施種類、區域狀態會隨世界包增加，固定清單寫不完，所以用「前綴＋內容的 id」。族的對象不是引用（核心包沒有區；ADR 0025 同樣處理），設定頁照內容展開、查不到的標 `orphan`。
- **推的表放 L2 常數、順序放外殼**：拍子、整份報告、活動對到哪一槽是純資料（`BEAT_SLOTS` 等），放在 `core/content/audio.ts` 和槽的清單一起，測試可以逐條比；地點與戰鬥的順序要讀 `modeOf`、條件、區域狀態，放外殼的 `musicFor`。
- **活動的 order 不是巢狀**：深海（52）的每一片海是一段竄網（50），照 `k.activity.active` 的順序會先問到竄網，深海的音樂永遠放不到。加 `ActivityMusic.over`（深海 `over: ['netrun']`）：外層明說要蓋過哪幾種內層。比改活動的 order 安全（order 也管放行）。
- **設施種類與住處用條件問**：外殼不能 import 功能（世界、家園）；`at_facility` 是世界功能登記的條件，照設施種類的 id 排一個一個問，第一個成立的就是；`at_home` 同理。沒有人登記、或丟錯，都當成不成立（無頭測試、沒裝世界的局照樣能算）。
- **夜晚**：`audio_rule.night_segments`，預設黃金時段與深夜（`prime`、`late`）。**暫定**：DOWNTIME 的時段沒有「夜晚」這個分法，這是聲音自己的。
- **整份報告的音**：錢看 `cred`、`cash` 的 `delta` 合計（同一份有收有付時只看淨額）；升級看主角的 `actor.skill` 加級或 `actor.perk` 加一個；拿到東西看 `item` 的 `qty > 0`。`system` 的報告（開新局、建角、讀檔修復）不出聲，免得開局一串錢聲。**暫定。**
- **上限**：一份報告最多 8 個拍子的音、2 個整份的音；同時 8 個音效；淡入淡出 1.5 秒；解碼快取 64 MB。**數字暫定**；音量（Q43）與 200 MB（Q42）是裁決的。
- **`src` 收什麼**：照最高準則只查「播放層讀不讀得了」：`synth:`（名字要對）、`http:`、`https:`、`data:`、相對路徑（含 `../`、開頭的 `/`）都收；`blob:`、`file:` 這類讀不了的不收（玩家的包逐筆剔除，前一個包的那一筆留著，比收了之後安靜好）。草稿擋 `http:`、`..`、開頭的 `/`，那是安全性的檢查，最高準則之下拿掉。**`data:` 照收是暫定**：Q42「世界包不帶音檔」可以讀成「擋 `data:`」，也可以讀成「包的格式沒有附檔」；拿不準時照最高準則選不處理（等使用者）。
- **授權**：Q41「授權照建議」的建議是「不是合成音的素材沒有授權欄就擋下；只收 CC0、CC BY、買斷」。載入時擋會擋到世界包，和最高準則衝突（最高準則優先於所有規則），所以載入只查格式（有寫才查），規定寫在第 46 張的資料測試、只管內建資料。製作名單只列有授權、而且不全是合成音的。
- **欄位表**：兩張都在編輯器的「規則」類：`audio_asset` 歸「種類表」（不唯讀，世界包要改對照）、`audio_rule` 歸「規則表」（數字欄唯讀，同其他規則表）。架構師自己寫（同 M7-district-state 的先例），`PENDING` 照舊是空的。
- **一個 tag 好幾種意思**：掃過每一個 `say` 的呼叫，`hull`（掛上、受傷、解除，加上機甲功能的二十幾種事）與 `overlay`（召喚物與無人機的十幾種事）一個 tag 管很多事，照 tag 一律放召喚的聲音會一直響。表的格式從草稿的「一個鍵對幾個值」改成「照順序的幾條（某個鍵有寫、或等於某個值）→ 槽或不出聲」，這兩個 tag 只有掛上、損毀、受傷、放出來這幾種出聲。其他的（`status` 的 `blocked`、`damage` 的 `negated`）照 tag 放。`hull.mount`、`hull.end`、`hull.hit`、`hull.break` 是戰鬥的掛點名字，不是拍子的 tag，不在表上。`graze` 在 `BATTLE_EVENTS` 裡但現在沒有地方發，`sfx_graze` 先留著。**暫定。**
- **沒有對到的戰鬥事件不出聲**：`round`、`turn`、`field`、`wound`、`node`、`watch` 等。

**等使用者。**
1. **世界包的 `src` 收不收 `data:` 網址**（見上）。現狀收。選「擋」只要在 `audioSrcProblem` 加回一行、測試改一行。
2. **槽的清單與對照**：AUDIO.md 第 2、3 節的槽（介面 6、音效 41、音樂 18、環境 4、四族）、活動對到哪一槽、夜晚的時段。之後放音檔時才看得出缺什麼；不確認不卡任何工單（第 46、47 張照現在的清單做）。
3. **動畫特效的接法**：PLAN 3.1 原本寫「M7 只留 `cue_rule.fx` 欄位」（2026-12-04 再確認），Q40 拿掉 `cue` 之後 `cue_rule` 整個不做，這個欄位也跟著不在。現在寫成「特效照聲音的槽 id 接」（AUDIO 第 6 節、ART_STYLE 3.1）。要留資料欄位就要另開一種內容（例：`fx_rule`，槽 id → 特效），M7 不必做；不決定不卡任何工單，只影響潤色階段特效怎麼掛。
4. **切到背景時靜音要不要做成開關**：Q43 只說切到背景靜音；第 47 張做成固定的，M7-plan 第 48 張那一列寫了「背景時靜音」。做成開關只要 `AudioSettings` 多一欄；第 48 張派工前要定。

**給下游。**
- 第 46 張只寫資料（AUDIO.md 第 5 節的表照抄）；放 `data/rules/`，不是草稿寫的 `data/audio/`。
- 第 47 張的播放層不碰瀏覽器 API、後端注入；測試用假的後端。`stores/engine.ts` 只加 `audio` 一個物件。
- 第 48 張（設定頁、聲音素材頁、靜音鍵、製作名單、聲音紀錄）派工前另寫：照 `AudioManifest.slots`（含族的槽與 `orphan`）列，聲音紀錄用 `AudioCue.why`。

## 實作補記：M7-audio-player

工單 dev/work/M7-audio-player.md（M7-plan 第 47 張；cpp-ui）。不變式 1600。驗收測試已搬到 `ui/tests/audio/M7-audio-player.test.ts`（17 條）。程式：`ui/src/audio/`（`player`、`webBackend`、`synth`、`urls`、`settings`、`overrides`）、`ui/src/stores/audio.ts`、`stores/engine.ts` 的 `audio` 物件、`App.vue` 建立 store 一次。設計書：AUDIO.md 4.1 節、UI.md 15.1 節。

- 規則不落在介面：哪一拍放哪一槽、候選順序全讀引擎（`cuesOf`、`musicFor`）；介面只做「放不放得出來」與音量。
- 音樂與環境音的挑選照序列化（連續換狀態不會同時挑到兩次）。
- 切到背景時靜音是固定值 `MUTE_IN_BACKGROUND`（Q43；M7-plan 9.8 AF 未定）。
- 預載的時機（群組對應到畫面與狀態）是介面暫定的，見 AUDIO.md 4.1。
- 玩家換的檔網址（`blob:`）與世界包的 `src` 原樣播，不檢查（最高準則）。
