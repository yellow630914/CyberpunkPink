# M7-image-core（生圖・引擎那一半；寫的人 cpp-architect，2026-12-04；**草稿**，生圖線第一張）

- 交給：**cpp-architect 角色**（opus、xhigh 以上）。改的是 `coreDirs`：`engine/src/shell` 與 `core` 的掛點表。
- 目標：把生圖的引擎那一半做出來，讓介面只要注入「生圖服務」與「存圖的地方」就能用。要做的有：
  - 型別：生圖服務、服務的能力、請求、結果、版本。
  - 核心掛點 `image.subject`：問「這個人物長什麼樣」，由各功能回答（M7-image-subjects）。
  - 兩個 AI 任務 `image_prompt`（預處理）與 `storyboard`（分鏡），照 PROMPTS 第 10 節，AI 關著時有規則的退路。
  - 組提示詞：人物資料 → 標籤、畫風、視角、負面提示詞；照服務的能力夾參數。
  - 成人與非成人的路由。
  - **生圖佇列**：排隊、依序送出、狀態、取消、重試、調順序、並行上限與速率限制、快照與還原。
  - 版本：每一張圖最多留幾版、哪一版是目前的、回退的紀錄怎麼認。
  - 給下游的 pending 測試（M7-image-subjects、M7-image-providers；ComfyUI 的第 39 張自己寫）。
- **使用者的要求**（2026-12-04，總指揮轉達）：生圖完整排進 M7；要有佇列；正文插圖要能在生成前後進階微調。**負面提示詞的裁決**（DECISIONS 2026-12-04「生圖的負面提示詞」）：模板與負面提示詞的預設**不寫**未成年、幼態類的標籤；全員成年由預處理的規則與人物資料本身（成年的體型、年齡）保證。**第二批裁決**（DECISIONS 2026-12-04「M7 第二批裁決」第 5～7 條）：不做送出前的詞表檢查（我們不做內容審查，交給服務商）；負面提示詞預設不放血腥標籤；硬規則做成玩家可關的開關，**H5 全員成年例外，是引擎固定的規則、沒有開關**。
- 參考：ElondiaRPG（`/home/user/yellow630914/elondiarpg`，唯讀）的 `docs/PORTRAITS.md`、`src/narrator/imageInfo.ts`、`imageProviders.ts`、`sceneInfo.ts`、`src/stores/` 裡立繪與插圖的 store。**它沒有真的佇列**（每一張各自一個 promise 串、取消用 AbortController、不存進度），所以佇列是我們自己設計的；版本、微調的預設、分鏡的格式照它的思路。對照寫在 ADR 0024 D11。
- 規格出處：
  - PROMPTS 第 10 節（生圖）、2.1（生圖分頁）、2.6（提示詞組含生圖）、13.3（`image.style`）、第 8 節（內容篩選）、H5、H16。
  - AI_TASKS 4.6（`image_prompt`、`storyboard`、`submit_storyboard`）。
  - MEDIA（紀錄的視角 POV：第一人稱就是第一人稱的鏡頭）。
  - CHARACTER 1.2、DATA 的 `look.body`（生圖讀這一組）；ART_STYLE（人物與背景交給生圖管線）。
  - dev/adr/0024 D6（服務商在介面、由 `GameOptions` 注入）、D11（生圖）。
- 前置：**M6 甲二做完**；M7-ai-core（錯誤分類、`retryAfterMs`、注入的寫法）。不必等 M7-core-prompts：兩個任務先照現在的任務一樣把規則寫在 `build` 裡，M7-core-prompts 再照段落 id 搬進提示詞組（和其他任務一起）。
- 可以改的路徑：
  - `engine/src/shell/image/**`（新）
  - `engine/src/shell/game.ts`：`GameOptions`、建構函式、`Game.images`。
  - `engine/src/shell/ai/tasks.ts`：只有註冊兩個任務的地方。
  - `engine/src/core/state/hooks.ts`（`HookMap` 加 `image.subject`）、`engine/src/core/types/`（`ImageSubjectRef`、`ImageSubjectPart`）。
  - `engine/src/index.ts`、`engine/src/shell/index.ts`。
  - 測試：`engine/tests/shell/M7-image-core.test.ts`（新）、`engine/tests/pending/M7-image-subjects.test.ts`（新）、`ui/tests/pending/M7-image-providers.test.ts`（新）。
  - `dev/invariants.md`、`dev/adr/0024`（D11 文末補記）。
- 不可以做的事：
  - 引擎不 import 任何套件、不碰瀏覽器 API（IndexedDB、`fetch`、`Blob` 的建構）。圖的位元組只當不透明的值（`unknown`）在服務與存放之間傳。
  - 佇列與版本**不進 `GameState`**、不進存檔，也不改遊戲狀態。
  - 不改 `features/**`、`ui/`、`docs/`、`engine/data/`。
  - **不在任何預設的文字或標籤裡寫未成年、幼態類的詞**（裁決）。
  - 不寫血腥的標籤或規則例子（H16）。
  - 不 commit。
- 不變式：待甲二重編後分配。

## 新的格式與鍵

### 服務與能力（`shell/image/types.ts`）

```ts
type ImageProviderId = 'comfyui' | 'novelai' | 'openai_image' | 'fake'
interface ImageSource {                 // 和 ProviderSource 同一套規矩：金鑰只在介面，不進存檔
  name: string; provider: ImageProviderId
  baseUrl?: string; apiKey?: string; model?: string
  options?: Record<string, unknown>     // 各家自己的設定（ComfyUI 的設定組：模式、模型、LoRA、高解析修復、自訂流程；NovelAI 的取樣器……），引擎不解讀
}
interface ImageCaps {
  negative: boolean; seed: boolean
  steps?: { min: number; max: number }; cfg?: { min: number; max: number }
  samplers?: string[]; schedulers?: string[]
  sizes: { fixed: Array<{ w: number; h: number }> } | { min: number; max: number; step: number }
  img2img: boolean; inpaint: boolean; references: number   // 參考圖最多幾張；0 是不支援
  multiChar: boolean                                        // 一張圖裡分開描述好幾個人（NovelAI V4）
  adult: boolean                                            // 能不能當成人路由的服務
  promptMode: 'tags' | 'sentence'                           // 預處理要產生標籤還是英文句子
  maxConcurrent: number; minIntervalMs: number
}
interface ImageParams { w: number; h: number; seed?: number; steps?: number; cfg?: number; sampler?: string; scheduler?: string; strength?: number }
interface ImageRequest {
  positive: string; negative?: string; params: ImageParams
  init?: ImageRef; mask?: ImageRef; refs?: ImageRef[]       // img2img、inpaint、參考圖（存放的鍵）
  chars?: Array<{ prompt: string; center?: { x: number; y: number } }>
  adult: boolean
}
interface ImageRef { key: string }
interface ImageResult { data: unknown; w: number; h: number; seed?: number; mime: string; bytes: number }
interface ImageProvider {
  source: ImageSource; caps: ImageCaps
  render(req: ImageRequest, o: { signal: AbortSignal }): Promise<ImageResult>   // 失敗丟 AiError（同一套分類）
}
type ImageProviderFactory = (s: ImageSource) => ImageProvider
interface ImageStore {                   // 介面用 IndexedDB 實作；測試用記憶體
  put(key: string, data: unknown, meta: ImageVersionMeta): Promise<void>
  get(key: string): Promise<{ data: unknown; meta: ImageVersionMeta } | null>
  list(prefix: string): Promise<ImageVersionMeta[]>
  remove(key: string): Promise<void>
}
```

- `GameOptions` 加 `imageProviders?: Partial<Record<ImageProviderId, ImageProviderFactory>>`、`imageStore?: ImageStore`、`imageSources?: Record<string, ImageSource>`。`Game` 加 `setImageSources(...)`。
- 沒有注入時：`Game.images` 照樣存在，加進佇列的工作直接失敗，原因「還沒有設定生圖服務。」（`fake` 給測試與冒煙用，畫一張固定大小的假圖。）

### 生圖的設定（`ImageSettings`；介面存在瀏覽器，和 `AiSettings` 同樣不進存檔）

| 鍵 | 預設 | 意思 |
|---|---|---|
| `route.general` | 無 | 一般的服務（來源的名字） |
| `route.adult` | 無 | 成人的服務；要 `caps.adult` 是 true 才收 |
| `auto.portrait` | `false` | 第一次在紀錄裡出現、還沒有立繪的人，自動排一張立繪 |
| `auto.scenes` | `'off'` | 紀錄的插圖：`off`、`adult`（只有成人場景）、`all` |
| `auto.count` | `1` | 自動插圖一次幾張：1～4，或 `'length'`（照正文長度：每 600 字一張，最多 4） |
| `review` | `false` | 進階：預處理完先停下來等玩家確認再送出 |
| `maxVersions` | 8 | 一張圖最多留幾版（目前那一版不算在被刪的裡面） |
| `concurrency` | 2 | 整個佇列同時送出的上限（再受每個服務自己的 `maxConcurrent` 限制） |

提示詞那一部分（預處理與分鏡的規則、畫風、標籤對照、負面提示詞、微調的預設）是**提示詞組**的一部分（PROMPTS 2.6、13.3 的 `image`），格式由 M7-core-prompts 定；這一張先用程式裡的預設與 `engine/data/image/`（M7-image-data）的格式。

### 人物（核心掛點 `image.subject`）

```ts
// core/types
interface ImageSubjectRef { kind: string; id: string }      // 例：{ kind: 'player', id: <actorId> }、{ kind: 'npc', id }
interface ImageSubjectPart {
  from: string                    // 回答的功能
  name?: string; sex?: string
  age?: number                    // 年齡（歲）；有人給就用最小的那個
  facts: Array<{ key: string; value: string; adult?: boolean }>   // 例：{ key: 'look.body.bust_size', value: '中' }、{ key: 'cyberware', value: '左臂・軍規' }
  text?: string                   // 給預處理讀的一段描述
}
// HookMap
'image.subject': [{ state: GameState; subject: ImageSubjectRef }, ImageSubjectPart | ImageSubjectPart[] | void]
```

- 外殼把所有回答併成一張 `SubjectSheet`（`shell/image/subject.ts`），照 `from` 排序、同一個 `key` 後面的不蓋前面的。
- 沒有人回答：這個人物不能畫，原因「這個人物沒有可以畫的資料。」
- **年齡**：有 `age` 而且小於 18 → 不畫，原因「這個人物的年齡資料不到 18 歲，不畫。」（H5；內容資料本來就擋 18 以下，這裡是第二道）。沒有 `age` 的照成年人處理。
- **成人的事實**（TS 線追加，2026-12-04；計畫 Q38）：`facts` 標了 `adult: true` 的（性別、私處、器官），只在**成人路由**而且「身體的私密描寫」（`CONTENT_TAG_INTIMATE_BODY`）開著時進預處理與標籤對照。其餘情況，合併成 `SubjectSheet` 時就拿掉。一般路由的提示詞裡不會出現它們。
- **人物資料的指紋**（TS 線追加，2026-12-04）：
  - `subjectPrint(sheet)` 把合併後的 `facts`（含標了 `adult` 的）照 `key` 排序後做雜湊，得到短字串。`text` 不算。
  - 畫立繪時記進版本的 `sheet`。
  - 身體、性別、器官、義體、穿著變了，指紋就不同。介面用 `Game.images.stale(key)` 決定要不要在立繪上顯示「身體變了，要重畫嗎？」。
  - **不自動重畫**：自動重畫會在玩家沒注意時花錢，和 Q22 同一個理由。

### 版本與鍵（`shell/image/versions.ts`）

- 鍵：`<run>:<subject>`，`run` 是 `String(state.rng.seed)`（**暫定**：GameState 沒有局的 id；同一個種子開的兩局會共用圖，回報時寫一句）。
  - 立繪：`<run>:p:<kind>:<id>`。
  - 紀錄插圖：`<run>:r:<reportId>@<stamp>#<n>`。`stamp` 是報告的 `time.start`、`time.end`、`action`、`input`、`chain` 的雜湊（短字串）。**回退之後報告的 id 會重用**，靠 `stamp` 分辨；正文被背景重寫（`text.fill`）不改 `stamp`。
  - 背景：`<run>:bg:<district>:<block>:<slot>`（留位置，M7 先不做，見計畫的可延後）。
- 每一版：`<鍵>~<毫秒>`。`ImageVersionMeta`：

  ```ts
  { key: string; version: string; subject: string; current: boolean
    from: 'generate' | 'tweak' | 'studio' | 'img2img' | 'inpaint' | 'upload'
    source: string; model?: string; positive: string; negative?: string; params: ImageParams; seed?: number
    adult: boolean; rating: 'general' | 'suggestive' | 'explicit'
    parent?: string; note?: string; time: number; bytes: number; w: number; h: number
    sheet?: string }              // 立繪：畫的時候人物資料的指紋（subjectPrint；TS 線追加）。插圖不記
  ```
- `pruneVersions(metas, max)`：同一個鍵的版本超過 `max` 時，刪最舊的、不是目前的那幾版。純函式，回要刪的版本。
- `planStorage(metas, capBytes)`：總量超過上限時，回要刪的版本（照時間從舊的刪、不刪任何一張的目前那一版）；刪完還超過就回 `{ over: true }`，介面提醒。

## 要做的

1. **型別與注入**（上面的「服務與能力」）。`ImageHub` 照 `ProviderHub` 的寫法：照路由拿服務、快取、`setImageSources` 清快取。
2. **核心掛點 `image.subject`**：加進 `HookMap`，寫註解說明回答的規則（唯讀、不要改狀態、`age` 的意思）。`shell/image/subject.ts` 問掛點、合併成 `SubjectSheet`、做年齡的檢查。
3. **兩個 AI 任務**（`shell/image/tasks.ts`，照 `TaskDef` 註冊；不走成人路由的固定設定，`adult` 看工作的路由）：
   - `image_prompt`：輸入 `SubjectSheet`、用途（立繪或一張分鏡的人物）、畫風、`promptMode`、標籤對照的摘錄；輸出 `{ positive: string }`。
     - **H5 的生圖那一側由引擎接**：「所有人物都是成年人，寫成年的體型」這一句不放在任務可以被覆寫的段落裡，由 `shell/image/` 的常數接在規則的最後。之後第 20 張（M7-core-prompts）把它併進引擎接硬規則的地方，照樣沒有開關、提示詞組與匯入都蓋不掉（第二批裁決第 7 條；ADR 0024 D4）。
     - **H16 的生圖那一側**（不寫血腥）：這一張先寫成規則裡一段 id 是 `hard.H16` 的段落，一律帶著。第 20 張搬進提示詞組時，它變成玩家可以關的硬規則開關（預設開著；匯入的提示詞組照原樣用，不攔）。
     - **退路**（AI 關著或失敗）：不用 AI，照標籤對照把 `facts` 換成標籤，接上畫風。
   - `storyboard`：輸入一段正文（分段）、候選人物（主角、`report.party`、`report.args` 裡的對象；每個人一行摘要）、張數、視角（POV）、評級的上限；用工具 `submit_storyboard` 回：

     ```ts
     { images: Array<{ after: number          // 插在第幾段之後
                       rating: 'general' | 'suggestive' | 'explicit'
                       scene: string            // 場景的標籤或句子
                       characters: Array<{ ref: string; position?: string; prompt: string }> }> }  // 最多 4 人
     ```
     - 檢查：`after` 在段落的範圍內、人物的 `ref` 在候選名單裡、張數不超過要求（手動最多 6、自動最多 4）、評級不超過上限（超過就夾下來並記一筆 clamp）。
     - **退路**：一張，`after` 是最後一段，人物是主角加隊伍，場景用地點的標籤。
4. **組提示詞**（`shell/image/compose.ts`），純函式：
   - 正向：畫風（提示詞組的 `image.style`）→ 視角（POV 第一人稱時加第一人稱鏡頭的標籤、主角不入鏡）→ 場景 → 每個人物（預處理的結果，加上**照人物資料固定接上的標籤**：年齡段與成年的體型，來自標籤對照；這是 H5 的保證，不靠負面提示詞）。`caps.multiChar` 時人物放進 `chars`，否則接成一串。
   - 負面：提示詞組的負面提示詞（一般與成人各一組；**預設只有畫質類的標籤**）→ 這一張自己加的。不另外接任何年齡或幼態的標籤。`caps.negative` 是 false 時不送。
   - **不做送出前的詞表檢查**（第二批裁決第 5 條：我們不做內容審查，交給服務商）。H5 的保證只有三件，都是引擎固定的、沒有開關：人物資料的年齡下限 18（第 2 項，小於 18 不畫）、照人物資料固定接上成年的年齡段與體型標籤（上一點）、預處理與分鏡的規則最後由引擎接上的 H5 那一句（第 3 項）。
   - 內容篩選（PROMPTS 第 8 節）：關掉的題材，標籤對照裡那一類的標籤不接。
   - 參數：照 `caps` 夾（尺寸不在固定清單就取最接近的、步數與 cfg 夾範圍、不支援的欄位拿掉並記一筆「這個服務不支援 <參數>」）。
5. **路由**（`shell/image/route.ts`）：
   - 立繪：一般。玩家在進階裡明確選成人時，走成人。
   - 紀錄插圖：`report.adult` 是 false → 評級上限 `general`，走一般。`report.adult` 是 true → 上限 `explicit`；`explicit` 那幾張走成人，其餘走一般。
   - 成人路由沒有設定、或設定的服務 `caps.adult` 是 false：那幾張失敗，原因「成人場景沒有設定生圖服務。」
   - 預處理與分鏡（文字的 AI）走文字那邊的路由：成人的那幾張走 `AiSettings.adult`（PROMPTS 7.2）。
   - 生圖的服務**沒有備用**（PROMPTS 2.13 的備用只管文字）。
6. **生圖佇列**（`shell/image/queue.ts`）。
   - 工作的種類：`portrait { subject }`、`scenes { report, count }`（跑分鏡，再展開成幾張 `scene`）、`scene { report, stamp, n, plan }`、`tweak { key, version, preset | text, strength }`、`studio { key, request }`（進階模式改過的請求，直接送）。
   - 狀態：`queued`（排隊）→ `preprocess`（預處理或分鏡中）→ `review`（進階：等玩家確認；只有 `ImageSettings.review` 或這一張指定要確認時）→ `waiting`（等服務的空位或速率）→ `render`（生成中）→ `done`（完成）／`failed`（失敗）／`canceled`（取消）；`paused`（暫停）可以從任何沒開始生成的狀態進來。介面顯示的中文：排隊、預處理、等你確認、等空位、生成中、完成、失敗、取消、暫停。
   - 操作：`enqueue`、`cancel`（生成中的用 `AbortSignal` 中斷）、`retry`（失敗或取消的回到排隊；預處理的結果留著，除非指定「重新預處理」）、`move(id, index)`（只能動還沒開始的）、`pause`／`resume`（單張或全部）、`confirm(id, edits)`（`review` 的那一張：帶著玩家改過的正向、負向、參數送出）、`clearFinished`。
   - 依序：照佇列的順序取下一張；同一時間最多 `ImageSettings.concurrency` 張，而且每個服務不超過自己的 `caps.maxConcurrent`；同一個服務兩次送出之間至少 `caps.minIntervalMs`。預處理與分鏡走 `runTask`，受文字那邊的 `Limiter` 管。
   - 失敗與重試：
     - `rate_limit`：等 `retryAfterMs`（沒有就 5 秒、10 秒、20 秒），最多 3 次。
     - `network`、`timeout`、`overloaded`：等 2 秒、8 秒，最多 2 次。
     - `auth`、`bad_request`、`refusal`：不重試，直接失敗，訊息照 `AiError`。
   - 完成：`store.put` 一版；這一張原本沒有目前的版本，或工作指定「設成目前」，就把它設成目前；跑 `pruneVersions`。
   - **快照與還原**：`snapshot()` 回可以 JSON 化的佇列（不含圖的位元組、不含金鑰）；介面每次變動後存起來。`restore(snap, { run })`：
     - 別的局（`run` 不同）的工作丟掉，回報被丟掉幾張。
     - 這一局的沒做完的工作**全部變成暫停**，生成中的退回排隊再暫停；不自動續跑。介面顯示「上次有 N 張沒畫完」與「繼續」「全部丟掉」。（理由見 ADR 0024 D11：自動續跑會在玩家沒注意時花錢，成人的圖也可能在不對的場合跑出來。）
     - 完成、失敗、取消的只留最近 50 筆。
   - **讀檔與回退**：`Game` 讀檔、回退之後通知佇列：`scene` 工作的報告不在了、或 `stamp` 對不上，就取消，原因「這段紀錄被回退了。」別的局的工作照「還原」那一條處理。
   - 事件：`on(listener)`，每次狀態改變送一份 `JobView[]`（id、種類、狀態、中文、進度 0～1 或 null、錯誤句、目標的鍵、建立時間）。
   - 探針：`shell/image/queue` 的 `job.status { id, kind, from, to, reason? }`。
7. **自動觸發**（`shell/image/auto.ts`）：`Game` 提交帶正文的報告之後：
   - `auto.scenes` 是 `all`，或是 `adult` 而且 `report.adult`：排一個 `scenes` 工作，張數照 `auto.count`。
   - `auto.portrait`：這份報告的候選人物裡還沒有目前立繪的，各排一個 `portrait`（同一個人不重複排）。
   - AI 關著時預處理走退路；生圖服務沒有設定時不排。
8. **`Game.images`**（對介面的入口）：`portrait(subject, o?)`、`illustrate(reportId, o?: { count?; review? })`、`tweak(key, version, o)`、`studio(key, request)`、佇列的操作、`versions(key)`、`setCurrent(key, version)`、`removeVersion(key, version)`、`preview(job)`（只預處理、組好提示詞、不送出：給進階模式與工坊的試跑）、`caps(sourceName)`、`stale(key)`（TS 線追加：立繪目前那一版的 `sheet` 和現在的人物資料指紋不同就是 true；沒有 `sheet` 的舊版本、插圖、沒有人回答的人物都是 false）。
9. **pending 測試**：
   - `engine/tests/pending/M7-image-subjects.test.ts`：照 M7-image-subjects 的驗收（計畫第 34 張那一列：主角、NPC、隊伍成員的 `image.subject` 各有回答；`look.body` 的十四欄都在 `facts`；義體、裝備、化身各一條；拿掉其中一個功能不崩）。
   - `ui/tests/pending/M7-image-providers.test.ts`：照計畫第 36 張那一列（NovelAI 與 OpenAI 圖片的請求形狀、能力表、錯誤分類、IndexedDB 存放的上限與修剪、佇列快照的存取）。ComfyUI 是第 39 張（M7-image-comfy），照 ElondiaRPG 的整套流程，由做的人自己寫測試，這裡不寫。從 `../../src/ai/image` import，現在還不存在，照預期是紅的；用注入的 `fetch`。

## 驗收條件（`engine/tests/shell/M7-image-core.test.ts`，用假的生圖服務與記憶體的存放）

- **注入**：`new Game({ imageProviders: { fake: f }, imageStore, imageSources })` 會用到 `f`；沒有注入時加工作直接失敗，原因句對。
- **人物**：兩個假功能回答 `image.subject`，合併的順序與「後面的不蓋前面的」；沒有人回答不能畫；`age: 17` 不畫。
- **成人的事實與指紋**（TS 線追加）：
  - 標了 `adult: true` 的事實，只在成人路由而且 `intimate_body` 開著時出現在預處理的輸入裡。一般路由、或關掉篩選時都沒有。
  - 畫一張立繪之後，`stale(key)` 是 false；回答 `image.subject` 的假功能改了一條事實之後，變成 true；改回來又是 false。
- **任務**：`image_prompt` 與 `storyboard` 的檢查（`after` 超出範圍、`ref` 不在名單、張數過多、評級超過上限被夾下）；AI 關著時兩個退路的結果固定。
- **組提示詞**：
  - 人物資料的固定標籤一定在正向裡（年齡段、體型），預處理的結果裡沒有也一樣。
  - 負面提示詞只有提示詞組的那一段加上這一張自己加的：提示詞組的負面是空的、這一張沒加時，組出來的負面是空的（引擎不另外接任何標籤）。
  - H5 那一句：`image_prompt` 與 `storyboard` 組好的請求裡都有，而且在規則的最後；它不在任務宣告的任何段落 id 底下（之後的提示詞組覆寫不到它）。
  - H16 那一段的段落 id 是 `hard.H16`（給第 20 張接開關用）。
  - 正向提示詞不被引擎改寫或擋下（沒有詞表檢查）：測試給一段任意的預處理結果，組出來照原樣在裡面。
  - `caps` 的夾值：固定尺寸取最接近的、不支援的參數拿掉並記一筆。
  - 第一人稱的 POV：主角不在人物裡、有第一人稱鏡頭的標籤。
- **路由**：非成人的紀錄全部 `general`、走一般；成人的紀錄 `explicit` 那幾張走成人；成人路由沒設或服務不收成人 → 那幾張失敗、其餘照常。
- **佇列**：
  - 三張依序：同一個服務 `maxConcurrent: 1` 時一次一張；`minIntervalMs` 生效（注入的計時）。
  - 取消排隊中的、取消生成中的（假服務收到中斷）；重試失敗的；調順序之後照新順序送；暫停與繼續。
  - `rate_limit` 照 `retryAfterMs` 等、最多 3 次；`auth` 不重試。
  - `review`：停在等你確認，`confirm` 帶著改過的正向送出，結果的 `meta.from` 是 `studio`。
  - 快照與還原：還原之後全部暫停、生成中的退回；別的局的被丟掉並回報張數；快照的 JSON 裡沒有金鑰、沒有圖的資料。
  - 回退：回退到那份報告之前，它的插圖工作被取消，原因句對；重用了同一個 id 的新報告 `stamp` 不同。
- **版本**：完成後第一版自動成為目前；第 9 版進來時刪最舊的不是目前的；`setCurrent` 換目前；`planStorage` 不刪任何目前的那一版。
- **自動觸發**：四種設定各一條；同一個人不重複排立繪。
- **不改遊戲狀態**：整串生圖前後，`GameState` 深度相等（`strict` 模式的檢查照開）。
- 分層檢查通過（沒有瀏覽器 API、沒有套件）；既有的 AI 測試全部通過；`npx tsc --noEmit` 0 錯。

## 完成時回報

- 改了哪些檔、測試的結果。
- `run` 的鍵用了什麼、有沒有更好的做法（要不要在 GameState 加局的 id）。
- H5 那一句接在哪、H16 的段落 id；給第 20 張的交接（怎麼併進硬規則的接法與開關）。
- 給下游的 pending 測試各幾條。
- 分開列出：暫定讀法、工單沒寫但做了的、和設計書不一致的、設計書要跟著改的（PROMPTS 第 10 節：H5 那一條、佇列、版本、進階模式；UI：生圖分頁、正文插圖；DATA：`engine/data/image/`）。
