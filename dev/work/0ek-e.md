# 0ek-E：生圖照 ElondiaRPG（引擎與規格）——描述與寫法、分鏡、版本、自動、描繪的事實、匯出帶圖

- 併了 dev/work/0ek-image-vs-elondia.md 第 5 節的 0ek-0、0ek-3、0ek-5、0ek-6、0ek-7、0ek-8（對照項寫在括號裡）。
- 負責：cpp-architect。**沒有動 `ui/src/stores/engine.ts`**。介面（0ek-2、4、9、10、11、12、13、14）不在這一張，照第二節的 API 接。
- 決定：dev/adr/0117（另見 0ek-1 的 dev/adr/0110）。設計書：PROMPTS 第 10 節、DATA 第 16 節、AI_TASKS 生圖那一列。

## 一、做法

### 0ek-0：規格

- PROMPTS 第 10 節照新的行為改寫：描述模板與寫法（10.1、10.3）、`route.scene`（10.2）、分鏡的輸入與三種請求（10.3）、每個服務的寫法與自己的負面、尺寸、參數（10.4）、`perSource`（10.5）、版本與刪除（10.6）、自動（10.7）、描繪的事實（10.8）、匯出帶圖、清理與用量（10.9）。
- 10.4 的「和 ElondiaRPG 不同的地方」照 0ek-C 改寫：設定組有固定前綴、負面、寬高、LoRA 觸發詞、輸出節點（只改規格，`ui/src/ai/image/*` 沒動）。
- DATA 第 16 節：設定、來源、提示詞組、版本的新欄位，記住的描述 `<鍵>!desc`，存檔的 `images`、清理；「匯出帶圖還沒做」那一句換掉。
- AI_TASKS 生圖那一列、PROMPTS 第 2 節三處提到生圖分頁與設定的地方跟著改。

### 0ek-3：版本、重畫、微調、刪除（A2、A3、D1、D2、D10、E1、F4、F5）

- **新的一版設成目前**：`portrait`、`tweak`、`redraw` 預設 `current: true`（`current: false` 才不設）。
- **立繪重畫走 `portrait()`**：照現在的資料或記住的描述重組、重新預處理、照設定等確認。
- **插圖重畫照分鏡重組**：照那一版的 `plan`，用現在的畫風與服務、不帶種子、不問 AI（AI 全關也可以）。沒有分鏡回 `SCENE_NO_PLAN`；整則還在畫回 `SCENE_BUSY`。
- **版本記下**描述 `semantic`、寫法 `writing`、`prep`、性別 `gender`，以及分鏡 `plan`、位置 `after`、錨點 `anchor`。
- **微調**照 Elondia 七種預設（`engine/data/image/tweaks.json`，修正崩壞帶負面）：
  - 強度：自己寫一句是 0.55，其餘照預設。
  - 自己寫一句而且有 AI 預處理過的描述時，接「Change in this version (must be reflected): …」重新預處理。
  - OpenAI 圖片寫成改圖的指示（`editInstruction`）。
- **刪除**：
  - `removeVersion` 不刪目前的那一版。
  - `removeCurrent`（立繪）刪目前的那一版，前一版變成目前。
  - `removeScene`（插圖）刪整張。
- **ChatGPT 插圖帶參考圖**：OpenAI 圖片的插圖自動帶入鏡的人目前的立繪，正向最後說明順序。
- **每個服務同時 1 張**：`perSource`（1～8，預設 1）。

### 0ek-5：描述與寫法（B1、B2、B3、B8、D4、I2、I8）

- 新檔 `describe.ts`：
  - 模板的代號與填法：`portraitValues`、`fillTemplate`、`portraitDescription`。
  - 構圖 `compositionOf`；「（穿在裡面）」「（身體背面）」的標記。
  - 鏡頭優先的規則 `CAMERA_FIRST_RULES`；內建四種寫法 `BUILTIN_WRITINGS`（MOSS 的規則與版面指示照 Elondia）。
  - 每個來源的寫法 `writingIdFor`；回覆的整理 `cleanWritten`、`cleanTags`、`readLayout`。
  - 分鏡的人物描述 `castDescription`。
- `ImagePrompts` 多 `template`、`writings`，`ImageSettings` 多 `writing`。
- `image_prompt` 的請求：`<writing>` 是寫法的指示，`<input>` 是「角色形象描述：」接描述。舊的輸入沒有寫法時照 mode 用內建的。
- 寫法是 `none` 時不問 AI，描述原樣送（`prep: 'none'`）。AI 全關照規則組，畫風接在最後（`prep: 'rules'`）。
- **引擎 API**：
  - `describe`：描述、有沒有記住的、照資料重組的那一份。
  - `remember`：記住或清掉描述。
  - `preview({ kind: 'portrait', description })`：只預處理。
  - `portrait(subject, { description })`：預處理並生圖。

### 0ek-6：分鏡（H1～H6、A7～A9、D11）

- 分鏡的請求照 Elondia 的 `scenePrompt`：`<task>`、`<rules>`、`<writing>`、`<input>`。輸入有地點、時間、經過、做法、成人場景、分段編號的正文（6000 字）與可以登場的人。
- 三種請求：自動（「挑出 1～N 個」）、手動（位置、已有的、續寫從哪段起、方向）、重新分鏡（原本的分鏡與玩家的一句）。
- **一次寫完每個人**：`image_prompt` 不再給插圖用。人物用 `id`；MOSS 版面另寫 `x`、`y`、`items`、`negative`。
- 組提示詞：視角、場景、人物（加固定標籤）、**畫風在最後**；MOSS 版面寫成版面 JSON。
- **段落照換行分**（`textParagraphs`，和日誌顯示一樣；和 Elondia 照空行分不同，見 ADR 0117 第 2 節）。
- 錨點是開頭 24 個不是空白的字。`scenesOf` 照位置排，對不上的標 `stale` 排到最後。
- 張數：`auto.count` 是 1～4 或 `length`（400 字一張）。
- 自動分段在分鏡成功後換掉整則的插圖。手動分段：
  - 對得上而沒寫方向的留著。
  - 寫了方向的重畫成那一張的新版。
  - 沒勾的刪掉。
  - AI 漏掉的位置記一筆（`missedSpots`）。
- 重新分鏡：`replan(key, note)` 回新的分鏡與請求，由 `studio(key, request, { plan })` 送出。

### 0ek-7：自動、用量、匯出匯入（A4、A5、A6、L1、M1、M2、F6、R2、R3）

- **自動立繪**：新的核心掛點 `image.newcomers`（`{ state, report } → ImageSubjectRef[]`），npcs 回答「這一則裡第一次產生關係的人」（`answerNewcomers`）；主角不畫、同一個人只排一次。
- **R2**：自動立繪開著而登場的人的性別變了時，目前的退成舊版、清掉記住的描述、排一張新的。
- **自動插圖**照 `autoAllowed`；續寫之後 `Game` 叫 `images.continued(reportId, since)`，只畫續寫的段落。
- **R3**：`route.scene` 是一般的紀錄插圖用的服務（`hub.resolve(settings, route, purpose)`）。
- **用量**：分鏡的 token 經 `GameImagesHost.spent` 記進那一則紀錄（`Game.spendUsage`）；每一次都通知 `onUsage`（立繪的預處理沒有紀錄）。
- **匯出匯入**：
  - `exportImages`、`countImages`、`importImages`、`pruneRuns`。
  - `Game.save(..., images?)`；存檔的 `images`、`sanitizeSaveImages`、`unpackSave(...).file.images`。
- **每個服務自己的設定**：`ImageSource` 多 `negative`、`sizes`、`params`（I4、I6、I7）。

### 0ek-8：描繪的事實（O1～O5）

- 核心型別：`ImageSubjectFact` 多 `back`、`frame`（`IMAGE_FRAMES`）；`ImageSubjectPart` 多 `allure`。合併時 `hidden`、`back`、`frame` 留著，`allure` 用「、」接起來；指紋不看它們。
- **gear**：
  - 看得到的內褲標 `cowboy_shot`、看得到的腿部飾品標 `full_body`。
  - 真空：`vacuumSides`，在 `look.ts`；事實 `vacuum.top`、`vacuum.bottom`，值照 Elondia，標成人。外套扣上蓋住那一側時不寫，男性沒有上半身的真空。
- **cyberware**：腿上的義體標 `full_body`（`FULL_BODY_PARTS`）。
- **lewd**：主角在這一區的豔名到 40、60、80 時給一句氣質（`ALLURE_ROWS`、`allureOf`），NPC 沒有。
- **背面（O2）**：沒有功能有資料，只有欄位。

## 二、新的引擎 API（給介面單）

都在 `game.images`（`GameImages`），除非另外寫。

| API | 參數 | 回傳 | 給哪一張 |
|---|---|---|---|
| `portrait(subject, o?)` | `{ adult?, review?, current? = true, description? }` | 工作 id | 0ek-4、0ek-10 |
| `illustrate(reportId, o?)` | `{ count?, review?, pov?, manual?, spots?: number[], notes?: Record<number, string>, since? }` | scenes 工作 id | 0ek-9 |
| `illustrateBlock(reportId?)` | — | `{ reason, kind } \| null` | 0ek-2、0ek-9 |
| `tweak(key, version, o?)` | `{ preset?, text?, strength?, current? = true, review? }` | 工作 id | 0ek-4 |
| `studio(key, request, o?)` | `{ from?, base?, current?, note?, rating?, plan? }` | 工作 id | 0ek-10 |
| `redraw(key, version?, o?)` | `{ current? }` | `Promise<工作 id>`（插圖沒有分鏡、正在畫時是失敗的工作） | 0ek-4 |
| `continued(reportId, since)` | 續寫的第一段（從 1 起） | `Promise<工作 id \| null>`（`Game` 已經在續寫之後叫） | — |
| `writingOf(sourceName)` | — | 寫法 id（`none` 是不預處理） | 0ek-11 |
| `onUsage(fn)` | `fn({ task, usage, report? })` | 取消的函式 | 介面的用量（`report` 沒有時記到「其他」；有的 `Game` 已記進紀錄） |
| `scenesOf(reportId)` | — | `SceneImages[]`：`{ key, n, after, anchor?, stale, current, versions }`，照位置排、舊的在最後 | 0ek-2、0ek-9 |
| `removeVersion(key, version)` | — | `Promise<boolean>`（目前的那一版回 false，原因 `REMOVE_CURRENT_BLOCK`） | 0ek-4 |
| `removeCurrent(key)` | — | `Promise<boolean>`（立繪的刪除） | 0ek-4 |
| `removeScene(key)` | — | `Promise<number>`（插圖的刪除：刪了幾版） | 0ek-2、0ek-4 |
| `describe(subject, o?)` | `{ adult? }` | `{ ok: true, text, remembered, base } \| { ok: false, reason }` | 0ek-10 |
| `remember(subject, text \| null)` | null 或空的是清掉 | `Promise<void>` | 0ek-10 |
| `replan(key, note, o?)` | `{ version?, signal? }` | `{ ok: true, plan, request, source, notes } \| { ok: false, reason }`（不送出；用 `studio(key, request, { plan })` 送） | 0ek-10 |
| `preview(spec)` | 立繪多 `description?`；插圖多 `spots?`、`notes?` | 每一項多 `semantic?`、`writing?`、`prep?` | 0ek-10 |
| `exportImages(run?)` | — | `Promise<{ meta, data }[]>`（這一局每張目前的那一版） | 0ek-14 |
| `countImages(run?)` | — | `Promise<number>` | 0ek-14 |
| `importImages(items, o?)` | `{ run? }` | `Promise<{ added, skipped }>` | 0ek-14 |
| `pruneRuns(keep)` | 還在的每一局的 run | `Promise<number>`（刪了幾筆） | 0ek-14（刪存檔、啟動時） |
| `Game.save(kind, savedAt, label?, images?)` | `images: SaveImage[]`（`{ meta, data: data URL }`） | 存檔文字 | 0ek-14 |
| `packSave(state, meta, images?)`、`sanitizeSaveImages(raw)`、`unpackSave(...).file.images` | — | — | 0ek-14 |

常數：`REMOVE_CURRENT_BLOCK`、`SCENE_NO_PLAN`、`SCENE_BUSY`、`missedSpots(list)`、`TWEAK_TEXT_STRENGTH`、`editInstruction(change)`、`SCENE_NOTE_MAX`（200）。

設定與資料（0ek-11）：

- `ImageSettings`：
  - `route.scene`
  - `writing: Record<來源, 寫法 id>`
  - `perSource`（1～8，預設 1）
  - `auto.count: number | 'length'`
- `ImageSource`：`negative`、`sizes { portrait?, scene? }`、`params { steps?, cfg?, sampler?, scheduler? }`。
- `ImagePrompts`：`template`、`writings: ImageWriting[]`（`{ id, name, instructions, output: 'tags' | 'text' | 'layout' }`）；`tweaks` 每筆可帶 `negative`、`scene`。
- `describe.ts` 的匯出：`BUILTIN_WRITINGS`、`writingsOf`、`defaultWritingId`、`TEMPLATE_CODES`、`MOSS_LAYOUT_INSTRUCTIONS`、`CAMERA_FIRST_RULES`、`DEFAULT_PORTRAIT_TEMPLATE`（在 `prompts.ts`）。

功能的匯出：

- gear：`vacuumSides`、`VACUUM_FACT_PREFIX`、`VACUUM_IMAGE`
- cyberware：`FULL_BODY_PARTS`
- lewd：`ALLURE_ROWS`、`allureOf`
- npcs：`answerNewcomers`

核心：掛點 `image.newcomers`、`IMAGE_FRAMES`。

## 三、新不變式（待編號；每條有測試）

測試檔：`engine/tests/shell/0ek-e-image.test.ts`（下稱 E）、`engine/tests/features/0ek-e-image-facts.test.ts`（下稱 F）。

1. （3278）立繪的描述照提示詞組的模板組（一行的代號全空就拿掉）。穿在裡面的事實標「（穿在裡面）」、身體背面的標「（身體背面）」。構圖照看得到的事實：有 `full_body` 是 full body，有 `cowboy_shot` 是 cowboy shot，否則 upper body；穿在裡面、背面的不算。記住的描述優先於重組的，`remember(null)` 清掉。測試：E「describe 照模板組…」「穿在裡面、身體背面照 Elondia 標出來…」。
2. （3279）預處理的請求是寫法的指示（`<writing>`）加「角色形象描述：」接描述（`<input>`），H5 照舊是 system 的最後一句。每個來源的寫法照 `ImageSettings.writing`，沒寫照服務的預設：OpenAI 圖片 `none`、`sentence` 是 english、其餘 danbooru。寫法是 `none` 時不送文字請求，正向就是描述。新的一版記 `semantic`、`writing`、`prep`、`gender`，而且是目前的。測試：E「預處理照這個服務的寫法…」「寫法照服務…」「指定的描述…」「OpenAI 圖片：立繪預設不預處理…」。
3. （3280）紀錄插圖只送一次分鏡請求、不送 `image_prompt`。每個人的正向是分鏡寫的提示詞接固定標籤，畫風在正向的最後。展開的每一張記 `plan`、`after`、`anchor` 而且是目前的。手動分段只畫勾的位置：沒勾的舊圖刪掉，對得上而沒寫方向的留著。錨點對不上的 `stale` 排在最後。測試：E「一次分鏡、不問預處理…」「手動分段…」「正文改過、錨點對不上的…」。
4. （3281）`route.scene` 有設時，一般的紀錄插圖用它、立繪照 `route.general`。OpenAI 圖片的插圖帶入鏡的人目前的立繪當參考圖，照位置說明順序。測試：E「紀錄插圖另外指定服務…」「OpenAI 圖片：…」。
5. （3282）插圖的重畫照那一版的 `plan` 重組：不送文字請求、不帶種子、新的一版是目前的，AI 全關也照畫。沒有 `plan` 的失敗，原因是 `SCENE_NO_PLAN`。`replan` 送一次分鏡（改一張），位置不變；`studio` 帶 `plan` 之後新的一版記新的分鏡。測試：E「插圖重畫照記下的分鏡重組…」「重新分鏡…」。
6. （3283）微調以那一版為底圖、不帶種子。預設的一句接在正向後面、另加它的負面；強度：給的優先，自己寫一句 0.55，否則照預設。結果是目前的一版。測試：E「微調照 Elondia…」。
7. （3284）`removeVersion` 對目前的那一版回 false、什麼都不刪。`removeCurrent` 刪目前的、前一版（沒有就後一版）變成目前。`removeScene` 刪那一張全部的版本。測試：E「刪除：…」。
8. （3285）自動立繪只排 `image.newcomers` 回答的人：主角不排、同一個人只排一次、已經有立繪的不排。自動立繪開著而登場的人的性別和目前那一版記的不同時，目前的退成舊版、記住的描述清掉、排一張新的。npcs 的回答只算這一則裡新建了關係條目的 `npcs.meet`（`first` 等於那一條的時間），不重複。測試：E「自動立繪只畫第一次出現在人際關係裡的人…」；F「這份紀錄的 npcs.meet 新建了關係條目的人…」。
9. （3286）`continued(reportId, since)` 只在自動插圖能畫時排。手動分段的位置是對得上的舊插圖加最後一段，分鏡的 `<task>` 寫「第 since 段起是這次續寫的段落」，原本的插圖留著。測試：E「續寫之後（continued）…」。
10. （3287）分鏡用掉的 token 加進那一則紀錄的 `narration.usage`，並通知 `onUsage`（帶 `report`）；立繪的預處理只通知、沒有 `report`。除了紀錄的用量，生圖不改遊戲狀態。測試：E「分鏡用掉的 token…」；`tests/shell/M7-image-core.test.ts`「不改遊戲狀態」。
11. （3288）`exportImages` 只給這一局每張立繪與插圖目前的那一版。`importImages` 只收形狀對的、這一局的、還沒有的；那一張沒有目前的那一版時設成目前；不看內容。`pruneRuns` 刪掉不屬於給的局與現在這一局的所有筆。測試：E「exportImages…」「pruneRuns…」。
12. （3289）`packSave` 帶 `images` 時存檔有這個欄位，沒給或空的就沒有。`unpackSave` 照形狀清 `images`：壞的筆丟掉、一筆都不剩就沒有欄位，不擋讀檔。測試：E「存檔帶圖…」。
13. （3290）設定的清理：`writing` 只收非空的文字；`perSource` 只收 1～8 的整數（其餘用預設 1）；`route.scene` 是非空的文字；`auto.count` 是 1～4 或 `length`。測試：E「設定：…」。
14. （3291）真空：有外衣、那一側沒穿內衣褲、外衣曝露度 ≥ 1 時寫 `vacuum.top`／`vacuum.bottom`（標成人）。什麼都沒穿不算；男性沒有上半身的；外套扣上蓋住那一側不寫；不算看得到的穿著；一般路由看不到。測試：F「0ek-8 真空（O4）」三條。
15. （3292）構圖：看得到的內褲標 `cowboy_shot`（穿在裡面的是 `hidden`、沒有構圖）；看得到的腿部飾品與腿上的義體標 `full_body`，其他沒有。測試：F「0ek-8 構圖（O1）」三條。
16. （3293）氣質：主角在這一區的豔名到 40、60、80 時，人物資料的 `allure` 是那一段的句子。不是事實、指紋不變；NPC 沒有。測試：F「0ek-8 氣質（O5）」兩條。

## 四、既有不變式要改的文字（總指揮改 dev/invariants.md）

| 號碼 | 現在的寫法 | 要改成 |
|---|---|---|
| 1409 | 整串生圖前後 GameState 深度相等 | 除了分鏡用掉的 token 記進那一則紀錄的 `narration.usage`，GameState 深度相等（測試已改成比對時拿掉用量，另驗用量增加；刪版本改用 `removeCurrent`） |
| 1411 | `auto.portrait` 開著時還沒有立繪的人各排一張 | 只排 `image.newcomers` 回答的人（第一次產生關係）；性別變了照 R2 重畫；`auto.count` 可以是 `length` |
| 1836 | `scenesOf` 照 n 排，給鍵、n、目前、版數 | 另給 `after`、`anchor`、`stale`；照 `after` 排，`stale` 在最後 |
| 2973 | AI 全關的立繪正向等於畫風＋`imagePromptFallback`＋固定標籤 | `imagePromptFallback`＋固定標籤＋畫風（畫風在最後） |
| 2975 | 人物的 `ref` 在候選名單裡 | 人物的 `id`（也收 `ref` 與名字）照候選名單認；手動時 `after` 只收勾的位置；MOSS 的框夾在 0～100 |
| 2978 | `prep` 是 `ai` 或 `rules`；微調沒有 | 多 `none`（服務選了不預處理）；插圖是 `ai`；自己寫一句重新預處理的微調是 `ai` |

## 五、改了哪些檔

- 引擎外殼：
  - `engine/src/shell/image/`：`types.ts`、`settings.ts`、`hub.ts`、`prompts.ts`、`subject.ts`、`report.ts`、`compose.ts`、`tasks.ts`、`queue.ts`、`versions.ts`、`images.ts`、`index.ts`，新檔 `describe.ts`
  - `engine/src/shell/game.ts`、`engine/src/shell/save.ts`、`engine/src/shell/ai/fakeProvider.ts`
- 核心：`engine/src/core/types/image.ts`、`engine/src/core/state/hooks.ts`
- 功能：
  - `engine/src/features/gear/look.ts`、`gear/subject.ts`
  - `cyberware/subject.ts`
  - `lewd/index.ts`，新檔 `lewd/subject.ts`
  - `npcs/index.ts`、`npcs/subject.ts`
- 資料：`engine/data/image/tweaks.json`、`README.md`；`engine/data/prompts/tasks/image_prompt.json`、`storyboard.json`
- 設計書：`docs/systems/PROMPTS.md`（第 10 節與第 2 節三處）、`docs/systems/DATA.md`（第 16 節）、`docs/plan/AI_TASKS.md`（生圖那一列）
- ADR：`dev/adr/0117-…`
- 測試：
  - 新檔 `engine/tests/shell/0ek-e-image.test.ts`、`engine/tests/features/0ek-e-image-facts.test.ts`
  - 照新行為改：`engine/tests/shell/M7-image-core.test.ts`、`0ek-1-image-failures.test.ts`、`engine/tests/data/M7-image-data.test.ts`、`ui/tests/image/M7-ui-image-a.test.ts`、`M7-ui-image-b.test.ts`

## 六、待決定與交接

1. **段落照換行分**（和 Elondia 照空行分不同）。理由：插圖位置要對得上日誌一行一段的顯示。建議保留。
2. **真空標成人**：一般路由看不到，key 用 `vacuum.` 開頭（不進「現在穿著」）。Elondia 沒有分路由，我們照私密描寫的規則放成人。建議保留。
3. **氣質只給主角**（豔名）：NPC 沒有對應的量表。要給 NPC 得另開一張（例如 NPC 的沉溺或職業）。
4. **背面（O2）沒有資料來源**：只有欄位，等有背上的刺青、部位資料再接。
5. **畫風的位置**：AI 預處理與不預處理的立繪照模板的 Art style 那一行；規則組的立繪與插圖接在最後；固定標籤一律接。
6. **生圖會改遊戲狀態的一處**：分鏡的用量記進紀錄（照 Elondia），不變式 1409 要改文字。
7. **暫時的落差**：介面的 `ImageVersions.vue` 刪目前那一版還呼叫 `removeVersion`，現在會說「找不到這一版」。要等 0ek-4 改成立繪用 `removeCurrent`、插圖用 `removeScene`（先確認）。
8. **ComfyUI 有兩層負面與尺寸**：服務的 `negative`、`sizes`（0ek-E）與設定組的負面、寬高（0ek-C）疊著用。建議 0ek-11 的設定頁對 ComfyUI 寫清楚兩者的關係：要立繪與插圖分開的尺寸用服務的，不填設定組的寬高。
9. **AI 全關的規則組不再畫「穿在裡面」的那一件**：合併時留下 `hidden`，`seenWearOf` 本來就略過它（以前 `hidden` 在合併時被拿掉，所以穿在裡面的內衣褲會進規則組的標籤）。照鏡頭優先的規則，這是對的。
10. **UI.md 1041 行**「不自動重畫」要補 R2 的例外（介面單順手改）。

## 七、和 Elondia 還不同的地方

- 段落照換行分（上面第 1 條）。
- 失敗時錯誤句帶進下一次請求、自動重試（我們獨有，0ek-1 保留）。
- MOSS 的收尾放大後重繪、臉與手的局部重繪、近景貼回全景還沒做（介面）。
- 固定 NPC 的內建形象圖（R6）還沒做。
- 生圖本身的用量（張數、尺寸、步數）還沒記。
