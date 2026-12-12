# 0ek-U：生圖照 ElondiaRPG（介面）——插圖格與狀態、立繪框與版本、手動分段、工作台、設定頁、存檔帶圖、ComfyUI 設定組寬高分兩組

- 併了 `dev/work/0ek-image-vs-elondia.md` 第 5 節的 0ek-2、0ek-4、0ek-9、0ek-10、0ek-11、0ek-14（對照項寫在括號裡），加上使用者 2026-12-12 的決定。
- 負責：cpp-ui。**這一張是 `ui/src/stores/engine.ts` 唯一在改的**。引擎那一半是 `dev/work/0ek-e.md`（API 表在第二節）。
- 決定：`dev/adr/0117`（引擎）；介面這一半沒有新的 ADR，做法與待決定寫在這份。設計書：UI.md 15.4 節與第 8 節（R2 的例外）。
- **使用者 2026-12-12 的決定**：ComfyUI 設定組的寬高分成立繪、插圖兩組（0ek-C 原本是一組固定尺寸，兩種共用）。引擎的服務已經有 `sizes { portrait?, scene? }`；設定組也分兩組，能力表照種類給尺寸。設定頁寫清楚設定組與服務兩層尺寸、負面的關係。

## 一、先修會壞的

介面刪「目前那一版」還在呼叫 `removeVersion`，引擎 0ek-E 之後會回「找不到這一版」。改成：立繪用 `removeCurrent`、插圖用 `removeScene`（刪整張，先確認）；`removeVersion` 只留在進階工作台刪「不是目前的」版本。

## 二、做法

### 引擎（只動了兩處，有測試）

- **能力表照圖的種類給尺寸**（使用者決定）：`ImageCaps.kindSizes?: { portrait?: ImageSizes; scene?: ImageSizes }`，有的那一種蓋過 `sizes`。新的純函式 `capsFor(caps, kind)`、`kindOfKey(key)`（`compose.ts`）；組請求（`composeRequest`）、確認送出、佇列送出前夾值、微調、進階送出都照圖的種類夾（立繪的鍵是 portrait，其餘 scene）。`normalizeCaps` 收這一欄、壞的丟掉。測試：`engine/tests/shell/0ek-u-image-sizes.test.ts`（5 條）。
- **文字來源的狀態**（J3）：`GameImages.textSources(adult?)`，回預處理與分鏡的文字來源用不用得上、名字、玩家到哪裡換（只是把原本私有的 `textSource` 公開，唯讀）。

### store（`ui/src/stores/engine.ts`）

- 插圖清單快取存 `{ key, after, stale }`（引擎的 `scenesOf`），`scenesOf` 回 `{ key, after, stale }`；`figuresOf` 只回「現在有版本的鍵」（H11）；新的 `jobsOf(reportId)`（整則的分鏡工作加上還沒有圖的那幾張）、`sceneBusy`。分鏡展開、失敗、取消時清單先重讀一次（自動分段換掉整則的舊圖）。
- 新的：`removeCurrent`、`removeScene`（刪完重讀清單與快取）、`fileOf`（下載）、`illustrateBlock`、`writingOf`、`writings`、`textSources`、`describe`、`remember`、`replan`、`otherUsage`（立繪預處理的 token 記到「其他」）、`run`、`saveImages`、`countImages`、`importSaved`、`inSave`、`pruneRuns`；`route(kind, purpose)` 多了 purpose（紀錄插圖的路由）；`redraw` 的 version 變選填；`save(images?)`。
- `stores/saves.ts`：`pack(kind, images?)`、`loadRaw(raw, { restoreImages })`、`imageCountOf`、`pruneImages`（刪存檔時、`App.vue` 啟動時叫）。

### 0ek-2：插圖格與狀態（H11、E2、H10、D9）

- `SceneFigure`／`ImageVersions`：沒有圖又沒有空狀態的格子不畫框（沒有空的黑框）；圖下面一行「人物名・一般／暗示／成人」（`figureCaption`，人物與評級是分鏡記在版本上的）；點圖放大；舊的（stale）標「這張是舊的經過畫的」。
- 新的 `SceneStatus`（整則的工作狀態寫在日誌最後）：整理分鏡中、排隊中（前面還有 N 張）、生成插圖中（k／N）、第 n／共 m 張、等你確認、失敗的原因與「重試」「去設定」、手動分段漏掉的位置。字由 `lib/imageView.ts` 的 `jobText` 用引擎的 `ahead`、`batch`、`part`、`prep` 組。`ImageQueuePanel` 也用同一個 `jobText`。
- `IllustrateBar`：能不能畫與原因是引擎的 `illustrateBlock`；張數照設定（沒有張數欄）。

### 0ek-4：立繪框與版本列（D3、D7、D8、F3、F4、D1、D2）

- 「進階」一直顯示；`useImageMode`（沒有地方能打開的模式開關）拿掉；生成前要不要等確認是設定的「預處理完先等我確認」。
- 重畫呼叫引擎的 `redraw(key)`（立繪重新取資料預處理、插圖照記下的分鏡；沒有分鏡的舊圖在工作上寫原因）；新的一版都是目前（不再傳 `current: false`）。
- 翻版本即設成目前；立繪「上傳」（成為目前）；每一版「下載」；刪除先確認（立繪刪目前那一版、插圖刪整張）。
- 微調：立繪給全部預設、插圖只給標了 `scene` 的；只有 id 是 `custom` 才要打字（小幅變化的句子也是空的，以前被誤判成要打字）；一般的微調不給強度。

### 0ek-9：手動分段、張數、舊圖（A7、A8、A9、H2）

- 新的 `dialogs/SceneSplitDialog.vue`（註冊成對話框 `scenesplit`）：每段後面勾位置（最多 `MANUAL_SCENES_MAX`）、每個位置寫方向（`SCENE_NOTE_MAX`）、已有圖的位置預先勾好、取消勾選的舊圖會刪掉的提示、第一人稱鏡頭；送出是 `illustrate(reportId, { spots, notes, pov })`。
- 「插圖」按鈕照設定的張數；已經有兩張以上先確認「會換掉這則日誌的 N 張插圖」。
- 重寫後對不上的舊圖放在最後一段之後（`groupAfter`），標示。

### 0ek-10：工作台（D4、D11）

- `ImageStudio`：立繪多「描述」（改描述、只預處理看結果、預處理並生圖、記住描述、依角色資料重組）；插圖多「重新分鏡」（寫一句、看新的分鏡與正向、「用這個分鏡送出」帶 `plan`）；每一版有設成目前、下載、刪除（目前的灰掉，寫引擎的 `REMOVE_CURRENT_BLOCK`）。尺寸選項照這種圖的尺寸（`sizeChoices(caps, key)`）。

### 0ek-11：設定頁（J3、R3、I4、I6、I7、B3、I2、A4、A5）

- `ImageSourceEditor`（設定的「生圖來源」）：每個用途一列選服務並寫接不接得上（立繪與一般、紀錄插圖〔R3〕、成人場景）；文字模型來源的狀態；每個來源的預處理寫法、負面、尺寸（立繪、插圖各一組）、步數、CFG、取樣器、排程、額外參數（JSON）與「恢復預設」；「每個服務同時畫幾張」；自動畫圖的說明與選項（關／只畫成人場景／每一則；1、最多 2～4、照正文長度）。
- **尺寸與負面的兩層**寫在 ComfyUI 的卡片上（`data-two-layers`）：提示詞組（最底）→ 服務這一層 → 設定組（立繪、插圖各一組）；負面是疊起來的，設定組的在前，兩段一樣只留一段。
- `ImagePane`（AI 工坊的「生圖」分頁）：立繪的描述模板（代號說明、恢復預設）；預處理的寫法（內建四種可複製、自己的可新增、改名、改指示與回覆整理方式、刪除）；微調預設可寫負面與「插圖也給」；路由唯讀多一列紀錄插圖。
- 額外參數（I7）：`ai/image/sources.ts` 的 `extraParamsOf`、`parseExtraText`；NovelAI 併進 `parameters`、OpenAI 圖片併進請求本文（內容原樣，不檢查）。

### 0ek-12 續：設定組的寬高分兩組（使用者 2026-12-12）

- `ComfyProfile` 多 `sceneWidth`、`sceneHeight`（插圖），原本的 `width`、`height` 改成立繪；舊的只有一組的設定組讀進來時，插圖那一組照它補（兩種共用的行為不變）；匯入工作流程的尺寸兩組都帶。
- `comfyCaps` 照設定組填 `kindSizes`（設了的那一種固定一個尺寸；沒設的那一種照 `sizes` 的範圍）。自訂流程要有 `%width%`、`%height%` 才用設定組的尺寸；寫死尺寸的流程兩種圖都照它。
- `ComfyPanel`：立繪、插圖各一組寬高、各自的尺寸預設與「照遊戲」。

### 0ek-14：存檔帶圖與清理（M1、M2、F6）

- `SaveDialog`「匯出與匯入」：匯出的「帶圖」勾選（預設不勾，寫這一局有幾張）；匯入的檔案帶著圖時先問「還原形象圖與插圖（N 張）」（預設勾）再「讀入」。
- `lib/imageData.ts`：位元組與 data URL 互換，只看形狀；`lib/imageSave.ts`：從存檔讀出它是哪一局。
- 清掉沒用到的圖：刪快速存檔與手動格時、`App.vue` 啟動時，把所有存檔的局交給引擎的 `pruneRuns`（現在這一局引擎自己留著）。

## 三、新不變式（待編號；每條有測試）

測試檔：`ui/tests/image/0ek-u-image-ui.test.ts`（下稱 U）、`engine/tests/shell/0ek-u-image-sizes.test.ts`（下稱 E）、`ui/tests/image/0ek-c-comfy-avatar.test.ts`（下稱 C，兩條照新行為改、加一條）。

1. （3294）正文裡只畫「現在有版本的鍵」；還沒有圖的工作（排隊、預處理、等確認、失敗）不佔格子，狀態寫在那則紀錄的最後（`jobsOf`）；已經有圖的單張重畫的狀態寫在那張圖底下。測試：U「不變式 1」。
2. （3295）插圖的「刪除」是 `removeScene`：整張消失、清單與快取重讀，不留空框；立繪的「刪除」是 `removeCurrent`；元件不用 `removeVersion` 刪目前的那一版。測試：U「不變式 2」「不變式 7」「不變式 8」。
3. （3296）工作的字照引擎給的數字組：排隊寫前面還有幾張、一則寫第幾張、展開的寫第 n／共 m 張、AI 全關的立繪等確認時說是規則組組的。測試：U「不變式 3」。
4. （3297）圖下面寫「人物名・評級」，人物與評級是分鏡記在版本上的；沒有分鏡的（立繪、舊圖、上傳的）不寫。測試：U「不變式 4」。
5. （3298）「插圖」按鈕能不能畫是引擎的 `illustrateBlock`，介面不自己看路由；張數照設定、不另外問；已有兩張以上重新分段先確認。測試：U「不變式 5」「不變式 16」。
6. （3299）「進階」一直顯示；上傳只有立繪；每一版有「下載」；翻版本即設成目前；刪除先確認；介面不再有「進階模式」的開關。測試：U「不變式 6」「不變式 7」「0 不寫規則…」。
7. （3300）立繪的重畫走 `portrait()`、插圖的重畫照記下的分鏡；沒有分鏡的舊插圖在工作上寫原因，不偷偷重送舊的字；新的一版是目前。測試：U「不變式 9」。
8. （3301）微調的預設照圖的種類給（立繪全給、插圖只給標了 `scene` 的），只有 `custom` 要打字，一般的微調不給強度，結果是目前的一版。測試：U「不變式 10」。
9. （3302）上傳的立繪是目前的那一版；下載讀這一版的位元組，不是位元組的（假服務）說沒有。測試：U「不變式 11」。
10. （3303）手動分段：已有圖的位置預先勾好、舊的（stale）不算；位置與方向原樣交給引擎；舊的圖放在最後一段之後。測試：U「不變式 13」「不變式 14」「不變式 15」。
11. （3304）進階工作台：立繪有「描述」（只預處理不送生圖、記住、依資料重組），插圖有「重新分鏡」（沒有分鏡回引擎的原因、有的帶 `plan` 送出）；每一版目前的那一版刪不了；尺寸選項照這種圖的尺寸。測試：U「不變式 17」～「不變式 20」。
12. （3305）設定頁：每個用途（立繪、紀錄插圖、成人場景）一列寫接不接得上；文字來源的狀態；每個來源自己的寫法、負面、尺寸、步數等、額外參數；額外參數只看形狀、原樣併進請求；ComfyUI 的卡片寫出兩層的關係。測試：U「不變式 21」～「不變式 24」。
13. （3306）能力表照圖的種類給尺寸（`kindSizes`、`capsFor`）：設了的那一種只有設定的尺寸，沒設的照 `sizes`；組請求與送出前夾值都照種類。測試：E 全部；C「寬高變成能力表的固定尺寸（立繪、插圖各一組）」。
14. （3307）ComfyUI 設定組的寬高立繪、插圖各一組；舊的一組讀進來兩組都補；缺一邊算沒設；匯入的尺寸兩組都帶。測試：C「舊的設定組…」「設了寬高…」；U「不變式 25」。
15. （3308）存檔帶圖：匯出預設不帶、勾了帶這一局每張目前的那一版；匯入帶著圖時問「還原 N 張」、勾了才還原；圖與 data URL 只看形狀，不看內容。測試：U「不變式 26」「不變式 27」「不變式 28」。
16. （3309）清掉沒用到的圖：不屬於任何存檔、也不是現在這一局的才刪；刪存檔與啟動時做；讀不出來的存檔略過。測試：U「不變式 29」。
17. （3310）立繪預處理的 token（沒有紀錄可記）記到「其他」；分鏡的有紀錄，引擎已經記進那一則，介面不重複記。測試：U「不變式 30」。

## 四、既有測試改了什麼

- `ui/tests/image/M7-ui-image-b.test.ts`：拿掉 `useImageMode`；「一般模式沒有進階」改成「進階一直顯示」；等確認的那一則改成在 `IllustrateBar`（`SceneStatus`）裡看；`scenesOf` 多 `stale`；檔案數 11 → 13（多 `SceneStatus`、`imageData`、`imageSave`，少 `useImageMode`）。
- `ui/tests/image/0ek-c-comfy-avatar.test.ts`：寬高的能力表改成照種類（`kindSizes`）；多一條舊設定組讀進來的測試。
- `ui/tests/ai/M7-live-text-ui-2.test.ts`：`<ReasonButton free` 的清單多 `dialogs/SceneSplitDialog.vue`。

## 五、待決定與交接

1. **額外參數（I7）**：Elondia 的「額外參數 JSON」我們以前沒有欄位。這次存在來源的 `options.extra`，NovelAI 併進 `parameters`、OpenAI 圖片併進請求本文。ComfyUI 用設定組，不用這個。要不要別的併法（例如併進最外層）請 cpp-architect 看。
2. **用量（L1）**：立繪預處理的 token 現在只記在佇列面板的「其他的用量」（這一次開啟的合計）。AI 工坊的用量帳（`workshop.addUsage`）只收任務鏈的請求，生圖的預處理不經那裡；要記進去得在工坊 store 接 `images.onUsage`（`UsageRecord` 要補來源、模型名等欄位）。建議另開一張。
3. **`SceneSplitDialog` 放在 `ui/src/dialogs/`**（工單寫 `components/image/`）：它是註冊的對話框（`scenesplit`），照其他對話框的位置放。
4. **整則的狀態「知道了」**：Elondia 的錯誤附「知道了」把訊息收掉。我們的失敗留在佇列裡（有「重試」），做完的整則工作留下來的提示（例如漏掉的位置）會一直顯示到佇列被清掉；要不要加「知道了」請使用者決定。
5. **預設值**：舊設定組讀進來，插圖那一組照立繪的補（兩種共用的行為不變）；新的設定組兩組都是空的（照遊戲）。
6. **已知與這一張無關、原本就失敗的測試**：`ui/tests/followups/M4-ui-followups.test.ts`（clinicGate）、`ui/tests/followups/M7-engine-followups-ui.test.ts`（ENGINE_SERVICES）、`ui/tests/ai/M7-live-text-ui-2.test.ts` 的「ReasonButton free」清單（這一張已照新檔修好）。前兩個檢查的原始碼字串這個基準 commit 裡本來就沒有。
7. **瀏覽器查**：SSR 測不到點擊與放大。請測試 session 在真的瀏覽器重驗：翻版本設成目前、刪除的確認、點圖放大、手動分段勾位置、匯出帶圖與匯入還原、畫完不再有空的黑框（對照表 1.2 的畫完就黑框，這一張的做法讓它不可能發生：沒有版本就不畫框）。
