# ADR 0117：生圖照 ElondiaRPG（二）：描述模板與每個服務的寫法、分鏡一次寫完每個人、新的一版設成目前與刪除的語意、自動立繪的核心掛點 `image.newcomers`、描繪的事實、存檔帶圖、用量記進紀錄

- 工單：dev/work/0ek-e.md（併了 dev/work/0ek-image-vs-elondia.md 第 5 節的 0ek-0、0ek-3、0ek-5、0ek-6、0ek-7、0ek-8）
- 日期：2026-12-12
- 不變式：（待編號）寫在 dev/work/0ek-e.md 第三節，總指揮編號
- 依據：使用者「圖片處理系統請完全參照Elondia不要有任何功能上的不同，不要遺漏任何東西，有CyberpunkPink獨有的系統也要保留」；裁定 R1～R5（dev/work/0ek-image-vs-elondia.md 第 4 節）；前一張 dev/adr/0110。
- 改掉的：`engine/src/shell/image/*`（新檔 `describe.ts`）、`engine/src/shell/game.ts`、`engine/src/shell/save.ts`、`engine/src/core/types/image.ts`、`engine/src/core/state/hooks.ts`、功能 gear、cyberware、lewd、npcs 的 `image.subject` 回答，資料 `engine/data/image/tweaks.json`、`engine/data/prompts/tasks/image_prompt.json`、`storyboard.json`；設計書 PROMPTS 第 10 節、DATA 第 16 節、AI_TASKS 生圖那一列。存檔格式多一個選填欄位，不升版。

## 背景

0ek-1（dev/adr/0110）改了失敗與路由之後，和 ElondiaRPG 的差別還剩對照表的 A、B、D、E、F、G、H、I、K、L、M、O 各項（dev/work/0ek-image-vs-elondia.md 第 2 節）。大的幾項：

- 我們的預處理把人物資料的事實逐條給 AI，Elondia 先照一份可改的模板組成「角色形象描述」，再照每個服務選的寫法（Danbooru 標籤、英文句子、JSON、MOSS 版面、不預處理）改寫，並且有「先鏡頭、再人體、最後才是細節」的規則。
- 我們的分鏡只寫每個人的位置，再對每個人各問一次預處理；Elondia 的分鏡一次寫完每個人的提示詞，輸入有地點、時間、經過、做法與分段的正文，分自動、手動、重新分鏡三種。
- 我們的新版本預設不是目前的；Elondia 的新版就是目前的，目前那一版不能單獨刪，立繪刪除換前一版，插圖刪除刪整張。
- 自動立繪我們看「紀錄裡出現、還沒有立繪的人」，Elondia 看「第一次產生關係的人」，性別變了時自動重畫（R2）。
- Elondia 有構圖、背面、穿在裡面、真空、氣質這幾種描繪的事實；匯出存檔可以帶圖；預處理與分鏡的 token 記進用量。

## 選項與決定

### 1. 描述與寫法

選項：(a) 照舊逐條給事實；(b) **照 Elondia：模板組描述，寫法另外選**。

決定 (b)。`ImagePrompts.template`（預設 `DEFAULT_PORTRAIT_TEMPLATE`）、`ImagePrompts.writings`（自訂的寫法），內建四種寫法與鏡頭優先的規則在 `describe.ts`。每個來源選一種寫法（`ImageSettings.writing`；沒選照服務的預設：OpenAI 圖片不預處理、`promptMode` 是 tags 的 Danbooru、sentence 的英文句子）。寫法放在請求的 `<writing>` 段，H5 照舊由引擎接在系統提示的最後。AI 全關時立繪照規則組（R1 不變）。

### 2. 分鏡

選項：(a) 照舊每人預處理；(b) **照 Elondia 一次寫完**。

決定 (b)。`image_prompt` 只給立繪。分鏡的輸入、三種請求與 `<rules>` 照 Elondia 的 `scenePrompt`。組提示詞的順序改成視角、場景、人物、畫風（畫風接在最後）。插圖的每一版記分鏡、位置與錨點，重畫照分鏡重組、不問 AI，重新分鏡是新的 `replan`。

**和 Elondia 不同的一處：段落照換行分，不照空行分。** Elondia 的畫面照空行分段，我們的日誌（LogView）一行畫一段。插圖的 `after` 要和玩家看到的段落對得上，所以照我們的顯示分（`textParagraphs`）。

### 3. 版本

選項：(a) 照舊；(b) **照 Elondia**。

決定 (b)：

- 生成、重畫、微調的新一版預設設成目前。
- `removeVersion` 不收目前的那一版（回 false，原因 `REMOVE_CURRENT_BLOCK`）。
- `removeCurrent` 給立繪：刪目前的那一版，前一版變成目前。
- `removeScene` 給插圖：刪整張。
- meta 多 `semantic`、`prep`（多一種 `none`）、`writing`、`plan`、`after`、`anchor`、`gender`。
- 記住的描述存在 `<鍵>!desc`，不是版本（`isVersionMeta` 分辨）。

### 4. 自動立繪看「第一次產生關係」：新的核心掛點

選項：

- (a) 外殼直接讀 npcs 的 `rel`。這不行，外殼不碰功能的狀態。
- (b) 照舊用登場名單。這和 Elondia 不同，路人也會被畫。
- (c) **新的核心掛點 `image.newcomers`**：`{ state, report } → ImageSubjectRef[]`。由認得「關係」的功能回答，外殼合併。

決定 (c)。npcs 回答這一則裡 `npcs.meet` 的變更，條件是關係的 `first` 就是那一刻（`answerNewcomers`）。以後別的功能（例如召喚、化身）有「第一次見面」時也接這個掛點，外殼不用改。掛點照嚴格模式只讀。

### 5. 描繪的事實

選項：(a) 外殼自己猜；(b) **功能回答 `image.subject` 時帶上**。

決定 (b)：

- `ImageSubjectFact` 多 `back`、`frame`（`IMAGE_FRAMES`），`hidden` 合併時留著（0ei 原本拿掉）。
- `ImageSubjectPart` 多 `allure`。
- 指紋（`subjectPrint`）不看這幾個記號與氣質，所以舊立繪不會因此被標成「身體變了」。
- 真空的 key 用 `vacuum.` 開頭，不用 `gear.`：核心的 `seenWear`（寫正文的「現在穿著」）照前綴讀穿著，真空不是一件衣服。真空標成人，一般路由看不到；外套扣上蓋住那一側時不寫；男性沒有上半身的真空。
- 氣質只給主角，來源是現在這一區的豔名（Elondia 的放蕩度三段）。NPC 沒有對應的量表，先不給。
- 背面（O2）目前沒有功能有資料，只有欄位。

### 6. 存檔帶圖與清理

選項：

- (a) 介面自己另存一個圖的檔。這樣讀檔要兩個檔。
- (b) **存檔多一個選填的 `images`**，不升版。

決定 (b)。`SaveFile.images?: SaveImage[]`（`{ meta, data }`，`data` 是介面換好的 data URL）。

- `Game.save(kind, savedAt, label?, images?)` 寫，`unpackSave` 只看形狀（`sanitizeSaveImages`，壞的筆丟掉、不擋讀檔）。
- 還原用 `GameImages.importImages`。
- `exportImages`、`countImages` 給介面取圖與數字，`pruneRuns(keep)` 清掉不屬於任何一局的圖。
- 引擎不看圖與文字的內容（最高準則：不審核玩家匯入的東西）。

### 7. 用量

選項：(a) 不記；(b) **照 Elondia 記進那一則紀錄**。

決定 (b)。分鏡用掉的 token 經 `GameImagesHost.spent` 記進那一則紀錄的用量（`Game.spendUsage`）。立繪的預處理沒有紀錄，經 `onUsage` 給介面記到「其他」。

這是生圖第一次改遊戲狀態。只改報告的 `narration.usage`，不影響回退與重擲。不變式 1409「整串生圖前後 GameState 深度相等」要改成「除了用量」。

### 8. 服務自己的設定

`ImageSource` 多 `negative`、`sizes`（立繪、插圖各一組）、`params`（步數、cfg、取樣器、排程）。0ek-C 的 ComfyUI 設定組也有負面與寬高，兩者疊著用：

- 設定組的負面接在遊戲的負面（含服務的）前面。
- 設定組的寬高讓能力表只剩一種尺寸，蓋過服務的 `sizes`。

想要立繪與插圖分開的尺寸，用服務的 `sizes`。這也回答了 0ek-C 待決定的「立繪與插圖分開尺寸」。

## 後果

- 玩家看到的行為和 Elondia 一致（除了上面寫的分段）。所有新 API 列在 dev/work/0ek-e.md，介面單（0ek-2、4、9、10、11、14）照著接。
- **暫時的落差**：介面的 `ImageVersions.vue` 目前刪目前那一版時呼叫 `removeVersion`，會顯示「找不到這一版」，要等 0ek-4 改成立繪用 `removeCurrent`、插圖用 `removeScene`。
- 既有不變式要改的文字列在 dev/work/0ek-e.md 第四節：1409、1411、1836、2973、2975、2978。
- 舊的版本沒有 `plan`，插圖重畫會失敗並說清楚（`SCENE_NO_PLAN`），玩家用日誌的插圖按鈕重畫。
