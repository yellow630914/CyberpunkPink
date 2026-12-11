# 0ek：生圖系統和 ElondiaRPG 的逐項對照

- 來源：使用者 2026-12-10「圖片處理系統請完全參照Elondia不要有任何功能上的不同，不要遺漏任何東西，有CyberpunkPink獨有的系統也要保留」（DECISIONS 2026-12-10 最後幾條）。起因是立繪「重畫」拿上一版的提示詞換種子直接送出。
- 這一輪只對照，**沒有改任何程式**。對照的對象：ElondiaRPG v0.7.7 唯讀副本（`/home/user/yellow630914/elondiarpg`）。
- 已經列為本專案獨有、要保留的（DECISIONS 2026-12-10）：年齡的硬限制、成人路由、人物資料的指紋與「身體變了」提醒、義體與甲板化身的人物資料。

## 0. 讀法

路徑的簡寫（表格裡的「檔案:行」都照這個寫）：

| 簡寫 | 指的是 |
|---|---|
| `E:` | Elondia 的 `src/`（例：`E:stores/portraits.ts:430` 是 `/home/user/yellow630914/elondiarpg/src/stores/portraits.ts` 第 430 行） |
| `ED:` | Elondia 的 `docs/PORTRAITS.md` |
| `I:` | 我們的 `engine/src/shell/image/` |
| `C:` | 我們的 `ui/src/components/image/` |
| `A:` | 我們的 `ui/src/ai/image/` |
| `S:` | 我們的 `ui/src/stores/engine.ts` |
| 其他 | 從 repo 根目錄寫的完整路徑 |

建議只有四種：**照 Elondia 改**、**我們獨有，保留**、**一樣**、**要使用者裁決**（我們的做法是先前的使用者裁決或硬規則，和 Elondia 衝突）。

### 統計

| 建議 | 項數 |
|---|---|
| 照 Elondia 改 | 55 |
| 一樣 | 17 |
| 我們獨有，保留 | 21 |
| 要使用者裁決 | 6 |
| 合計 | 99 |

## 1. 使用者回報的三個實例（根因）

### 1.1 成人場景的插圖只有畫風加地點（對照表 B6、K2、K3）

現象：成人場景（主角一人在房間對著直播鏡頭）按「插圖」，確認畫面的正向只有 `cyberpunk, neon lights, …`（畫風）加 `cyberpunk city, neon signs, rainy street, night`（地點），畫出雨夜街頭一個人。

根因（我們）：

1. 分鏡任務（`storyboard`）沒有拿到可用的結果時，`I:images.ts:604-608` 一律安靜地換成 `storyboardFallback`（`I:tasks.ts:136-142`）。走到這裡的情況有：AI 關著、這個任務沒有可用的來源（`engine/src/shell/ai/tasks.ts:420`）、模型拒絕（softFail，`engine/src/shell/ai/tasks.ts:519`）、檢查一直不過（`engine/src/shell/ai/tasks.ts:544`）。
2. 成人的紀錄會走文字 AI 的成人路由；成人路由沒指定時用一般的來源（`engine/src/shell/ai/settings.ts:353-359`），一般的模型拒寫成人分鏡，於是被當成「被拒絕」走退路。
3. 退路完全不看段落：`scene` 是地點的標籤（`engine/data/image/tags/scene.json` 的 `place`），`rating` 一律 `general`，所以成人紀錄被送到**一般**的生圖路由（`I:images.ts:613`：只有 `explicit` 才走成人）；人物的 `prompt` 是空的；第一人稱時主角也不入鏡（`I:tasks.ts:138`），只剩畫風加地點。
4. 立繪與每個人物的預處理（`image_prompt`）同理：失敗就安靜地換成標籤對照（`I:images.ts:529-536`、`I:tasks.ts:105-107`）。
5. 畫面上完全不說這次走了退路。

Elondia 的做法：

- **沒有退路**。整理分鏡與預處理用「插圖提示詞預處理」這一個文字來源（`E:stores/settings.ts:42`、`E:stores/settings.ts:435-440`），沒有另外的成人文字路由。
- 來源沒設定好：直接停，說「整理插圖的分鏡要用「插圖提示詞預處理」的模型來源（名稱），還沒設定好」（`E:stores/scenes.ts:217`）；預處理同樣（`E:stores/portraits.ts:380`）。
- 回覆是空的：「整理分鏡的 AI 回覆是空的：可能被模型拒絕（成人內容）或輸出額度被思考用完。可以到「⚙️ 設定」換「插圖提示詞預處理」的模型來源，或調高它的輸出上限」；沒有 JSON：引用回覆的前 80 字；被截斷：留下寫完的幾張，一張都沒有才報錯（`E:narrator/sceneInfo.ts:280-315`）；沒寫出畫面：「AI 沒有寫出畫面（scene）」（`E:narrator/sceneInfo.ts:234`、`:342`）。預處理回空的：「模型沒有回傳預處理的結果（名稱）」（`E:stores/portraits.ts:386`）。
- 錯誤寫在那則日誌的最後，附「知道了」（`E:components/SceneStatus.vue:29-32`）；立繪寫在立繪框上。不自動重試，玩家再按一次。
- 讀回覆很寬鬆：after 寫成「第 7 段」「"7"」、多餘的逗號、程式碼框都讀得懂（`E:narrator/sceneInfo.ts:280-298`）；不認識的人略過、兩個人同一邊自動拉開（`E:narrator/sceneInfo.ts:231-255`）。
- 成人場景的判斷看日誌（判定標的 adult_scene、寫正文標的 intimate_note、記下的性經歷），**整則日誌**都用「成人場景」的生圖服務（`E:narrator/sceneInfo.ts:221-223`、`E:stores/scenes.ts:253-263`）；分鏡判成 explicit 而服務是 ChatGPT 時，換成人服務重新整理分鏡，成人服務也是 ChatGPT 就停下說明要指定 NovelAI 或 ComfyUI。
- 設定頁直接寫出文字來源的狀態：「整理日誌插圖的分鏡、生圖提示詞的預處理用「模型」頁功能分配的「插圖提示詞預處理」：名稱（還沒設定好）」（`E:components/ImageSettings.vue:105-108`）。
- 自動插圖在文字來源沒設定好、成人場景只有 ChatGPT 時不畫（`E:stores/scenes.ts:415-424`）。

建議：照 Elondia 改（B5、B6、B7、K2、K3）。AI 全關時要不要保留規則的退路，見第 4 節 R1。

### 1.2 畫好之後正文裡只有一個空的黑框（對照表 H11）

現象：插圖畫好後，正文的插圖位置只有空的黑框：沒有圖、沒有「圖（無法預覽）」、沒有版本按鈕、沒有狀態或錯誤；下面有「插圖 · 1」。

我們的結構：

- 正文要畫哪幾格是 `S:4228-4233` 的 `figuresOf`：「插圖清單快取」`imageScenes`（`S:251`，由 `scenesOf` 填，`S:294-303`）的鍵，加上還沒結束的 scene 工作的鍵。
- 每一格是 `C:SceneFigure.vue:9-11` 包 `C:ImageVersions.vue`；版本來自另一個「版本快取」`imageCache`（`S:249`，由 `loadImageKey` 填，`S:265-275`）。
- 版本快取裡這個鍵沒有版本時，`ImageVersions` 走 `iv-empty`（`C:ImageVersions.vue:83`），那是一個空的 slot，`SceneFigure` 沒有給內容，外框照 1216:832 的比例畫出深色底（`C:ImageVersions.vue:127`），就是黑框。版本列（`C:ImageVersions.vue:90`）與工作狀態（`:110-121`）都不出現。
- 「插圖 · 1」是 `C:IllustrateBar.vue:25`、`:43` 數插圖清單快取的鍵，所以當時清單快取有這個鍵、版本快取沒有版本。

根因：兩個快取各自更新，中間沒有對齊；任何時候「清單有鍵、版本是空的」，畫面就是一個沒有任何字的黑框。

- 刪光版本的情況（1.3）已經用假的生圖服務重現（記憶體存放、AI 關著）：刪掉唯一的一版後，`figuresOf` 照舊回這個鍵、`view(key).versions` 是 0、`scenesOf` 是 1。
- 畫完就黑框的情況：用同樣的設定（假服務、記憶體存放）跑「插圖 → 畫完」，畫面正常（版本 1 張、清單 1 張），**沒有重現**。差別在瀏覽器用 IndexedDB 與真的服務。要用 Playwright 在真的瀏覽器裡查是哪一步讓版本快取變空（候選：`loadImageKey` 丟錯沒有接住、`g !== game` 時提早返回、較早送出的讀取比較晚回來蓋掉）。不論哪一個，修法都一樣（見建議）。

Elondia 的做法：

- 插圖元件**只有圖存在時才畫**（`E:components/SceneImage.vue:85` 的 `v-if="url"`）。沒有圖就整格不出現，不會有空框。
- 整則的工作狀態放在那則日誌的最後（`E:components/SceneStatus.vue:12-33`）：「整理分鏡中…」→「排隊中（前面還有 N 張）」→「生成插圖中（2／3）…」，附「取消」；出錯寫原因附「知道了」；手動分段 AI 漏掉的位置另外提示（`E:stores/scenes.ts:282-284`）。畫好一張就出現一張。
- 單張重畫、微調時，狀態寫在那張圖底下，舊圖變暗（`E:components/SceneImage.vue:87-95`）。
- 讀檔、重開頁面：日誌一掛上就掃這一局的圖（`E:components/ReportCard.vue:228-230`、`E:stores/scenes.ts:92-103`）；佇列不保留（重開就沒了）。

建議：照 Elondia 改。插圖格只在「這個鍵有版本」或「有還沒結束、或失敗的工作」時才畫；版本快取是空的就重讀一次，仍是空的就不畫這一格（或寫一句原因與「重畫」）。工作狀態要有字（排隊、前面幾張、第幾張）。

### 1.3 刪掉那張插圖後，黑框還在（對照表 F4、H11）

根因（已重現）：`S:4246` 的 `removeVersion` 刪完只重讀那個鍵的版本，插圖清單快取 `imageScenes` 沒有重讀（只有工作完成 `S:306-317`、換局、或強制重讀時才重讀），所以 `figuresOf` 還列著這個鍵，版本卻是空的 → 1.2 的黑框；「插圖 · 1」也還在。

Elondia 的做法：插圖底下的垃圾桶是**刪掉整張插圖（所有版本）**，先問「刪除這張插圖？」（`E:components/SceneImage.vue:78-80`、`:107`；`E:stores/scenes.ts:134-138`）；刪完整格消失。單一版本只能在進階工作台裡刪，而且**目前那一版不能刪**（`E:stores/portraits.ts:305-311`）。立繪的「刪除」是刪目前那一版、換成前一版，只剩一版就沒有形象圖（`E:stores/portraits.ts:317-330`，先確認 `E:components/PortraitBox.vue:80-84`）。

建議：照 Elondia 改（F4）：插圖的垃圾桶刪整張並確認，刪完整格消失、清單重讀；版本只在工作台刪，目前那一版不能刪。

## 2. 功能對照總表

### A. 觸發與張數

| # | 項目 | Elondia 怎麼做（檔案:行） | 我們怎麼做（檔案:行） | 差異 | 建議 |
|---|---|---|---|---|---|
| A1 | 立繪手動生成 | 「生成形象圖」`E:components/PortraitBox.vue:116-118` → `generate`：組描述 → 預處理 → 生圖 → 新的一版並設成目前 `E:stores/portraits.ts:430-446` | 空的立繪框「生成」`C:PortraitFrame.vue:65` → `portrait()` 排佇列 → 預處理 → 組提示詞 → 生圖 `I:images.ts:237-245` | 流程相同；我們多排佇列、可等確認 | 一樣 |
| A2 | 立繪已經有圖時「重畫」 | 「重新生成」就是 `generate`：照**現在**的角色資料（或記住的描述）重組描述、重新預處理、新的一版設成目前 `E:components/PortraitBox.vue:116-118`、`E:stores/portraits.ts:430-446` | 版本列「重畫」`C:ImageVersions.vue:44-50`、`:95` → `redraw` 拿那一版的正向、刪種子、走 studio 而且 `confirmed: true` `I:images.ts:299-306`、`I:images.ts:279-296`：不預處理、不等確認、換了穿著或身體也不反映。只有「身體變了」橫幅的「重畫」走 `portrait()` `C:PortraitFrame.vue:52-59` | 重畫不重新讀人物資料、不預處理 | 照 Elondia 改：立繪的重畫一律走 `portrait()`（重新取人物資料、預處理、照設定等確認），新的一版設成目前 |
| A3 | 插圖單張「重畫這張」 | 分鏡照舊（不再問 AI），換種子，用**現在**的畫風與服務重組提示詞；整則在畫時不能按 `E:components/SceneImage.vue:104`、`E:stores/scenes.ts:294-316` | 同一個「重畫」：整段舊的正向照送（畫風、負面都是當時的）；整則在畫時也能按 `I:images.ts:299-306` | 我們沒存分鏡，只能重送舊字串 | 照 Elondia 改：版本記下分鏡（F5），重畫照分鏡重組；整則在畫時擋下 |
| A4 | 自動立繪 | 設定「第一次和 NPC 產生關係時自動畫他的形象圖」`E:components/ImageSettings.vue:193-196`；觸發：人際關係第一次出現的人（認識、雇用、入隊、店主、俘虜）`E:stores/game.ts:454-456`；有內建或已有圖就不畫，一張一張排 `E:stores/portraits.ts:453-469` | 紀錄的登場名單（主角、隊伍、對象、行動者）裡還沒有立繪的人 `I:images.ts:486-499`、`I:report.ts:288-302` | 觸發來源不同；我們會畫主角，Elondia 不畫主角 | 照 Elondia 改：觸發改成「人際關係第一次出現這個人」 |
| A5 | 自動插圖的條件 | 關／只畫成人場景／每一則 `E:components/ImageSettings.vue:198-205`；正文第一次寫完才畫（重寫不畫）`E:stores/game.ts:1260`、`:1449`；已經有圖、正在畫、服務或文字來源沒設定好、成人場景只有 ChatGPT 時安靜地不畫 `E:stores/scenes.ts:405-424` | 紀錄有正文就畫，只看生圖服務有沒有 `I:images.ts:477-485` | 我們不檢查文字來源，分鏡失敗又走退路（1.1） | 照 Elondia 改 |
| A6 | 續寫之後自動補一張 | `autoContinued`：只畫續寫的段落，插在最後一段之後，原本的插圖留著 `E:stores/scenes.ts:432-444`、`E:stores/game.ts:1349` | 沒有 | 缺 | 照 Elondia 改 |
| A7 | 一則畫幾張 | 設定：1／照長度（約每 400 字一張）／最多 2／最多 3／最多 4，AI 在上限內挑 `E:narrator/sceneInfo.ts:77-86`；日誌的插圖按鈕照設定，不另外問 | 插圖面板自己填 1～6 `C:IllustrateBar.vue:19`、`:56-57`；自動照設定 1～4 或每 600 字一張 `I:report.ts:309-313` | 400 對 600；按鈕要填張數；我們的張數是「要幾張」不是上限 | 照 Elondia 改 |
| A8 | 手動分段（指定位置與方向） | 「手動分段插圖」對話框：在段落後面勾位置（最多 6）、每個位置可寫一句方向（200 字內）；已有的位置預先勾好、留著；取消勾選的刪掉；已有的位置寫了方向就照著重畫成新的一版；AI 漏掉的位置提示 `E:components/SceneSplitDialog.vue:1-66`、`E:stores/scenes.ts:201-291` | 沒有 | 缺 | 照 Elondia 改 |
| A9 | 重新整則插圖 | 自動分段會換掉這則全部的插圖，有兩張以上先確認「會換掉這則日誌的 N 張插圖」`E:components/ReportCard.vue:213-219`、`E:stores/scenes.ts:266-268` | 新的分鏡同一段之後的變成同一張的新版本，其他段的舊圖留著 `I:images.ts:610-615` | 舊圖不清、不確認 | 照 Elondia 改 |
| A10 | 正文還沒寫完不能畫 | 串流、續寫、重寫中不給畫 `E:components/ReportCard.vue:211-212` | 正文寫好才顯示插圖按鈕 `ui/src/components/LogView.vue:259-260` | 無 | 一樣 |

### B. 預處理與分鏡的 AI

| # | 項目 | Elondia 怎麼做（檔案:行） | 我們怎麼做（檔案:行） | 差異 | 建議 |
|---|---|---|---|---|---|
| B1 | 用哪個文字 AI | 一個「插圖提示詞預處理」來源，預處理與分鏡共用，沒有成人的另一條 `E:stores/settings.ts:42`、`:435-440` | 兩個任務 `image_prompt`（S）、`storyboard`（M），各自照 AI 路由選來源，成人的紀錄走成人路由 `I:tasks.ts:109-133`、`:189-222`、`engine/src/shell/ai/settings.ts:353-359` | 我們多了每個任務的來源與成人路由 | 我們獨有，保留（成人路由；失敗的處理照 B5、B6、K3 改） |
| B2 | 預處理的輸入 | 用模板組一段角色描述：名字、性別、種族、職業、等級、外貌、個性、背景、裝備（內衣被蓋住標「穿在裡面」）、刺青（背面標「身體背面」）、構圖（自動選）、氣質、畫風 `E:narrator/imageInfo.ts:179-215`、`:231-268`；可以記住改過的描述 `E:stores/portraits.ts:348-369` | 人物資料的事實（key、value）＋標籤對照的摘錄＋畫風＋寫法 `I:images.ts:538-542`、`I:subject.ts:289-350`、`I:tasks.ts:97-101` | 沒有模板、構圖、個性、背景、氣質；事實送給 AI 時丟掉了 hidden 旗標 | 照 Elondia 改：加可改的描述模板（代號照 Elondia，內容從我們的人物資料填；義體、獸化、甲板化身的事實照舊進來） |
| B3 | 預處理的寫法 | 每個生圖服務各選：不預處理／Danbooru 標籤／英文句子／JSON／MOSS 版面／自訂（複製、新增、刪除；回覆整理方式 tags、text、layout）`E:narrator/imageInfo.ts:357-388`、`E:stores/image.ts:296-331`、`E:components/ImagePromptSettings.vue:54-100`；預設 OpenAI 不預處理，NovelAI、ComfyUI 用 Danbooru `E:narrator/imageInfo.ts:71-103` | 一個任務，寫法由能力表的 `promptMode`（tags、sentence）決定 `I:tasks.ts:109-133`；規則在 AI 工坊的任務頁改 `ui/src/components/workshop/ImagePane.vue` | 不能每個服務選、沒有 JSON、沒有 MOSS 版面輸出、沒有自訂清單 | 照 Elondia 改 |
| B4 | 不預處理、AI 關著 | 服務選「不預處理」時模板組好的描述原樣送出 `E:stores/portraits.ts:373-377`；插圖一定要分鏡，文字來源沒設定好就不畫 | AI 關著或任務失敗時走規則：標籤對照換成標籤 `I:tasks.ts:105-107`；插圖走地點標籤的退路 `I:tasks.ts:136-142` | 我們有「AI 關著也能畫」的退路 | 要使用者裁決（R1） |
| B5 | 立繪預處理失敗 | 停下，原因寫在立繪框（來源沒設定好、模型沒回結果、MOSS 版面壞掉）`E:stores/portraits.ts:373-388`、`:411-427`、`E:narrator/imageInfo.ts:399-413` | 任何失敗（被拒、沒有來源、檢查不過）都安靜地換成標籤對照 `I:images.ts:529-536` | 失敗看不到 | 照 Elondia 改：停下、寫原因、可重試 |
| B6 | 分鏡失敗（實例 1.1） | 沒有退路：停下並寫原因（空回覆提示可能被拒、沒有 JSON 引用原文、截斷留下寫完的）`E:narrator/sceneInfo.ts:280-315`、`E:components/SceneStatus.vue:29-32` | 安靜地走 `storyboardFallback`：一張、最後一段之後、general、地點標籤、人物提示詞是空的 `I:images.ts:604-608`、`I:tasks.ts:136-142` | 畫出和正文無關的圖，成人紀錄被送到一般路由 | 照 Elondia 改 |
| B7 | 回覆的整理 | 標籤去重、拿掉程式碼框與「tags:」字頭 `E:narrator/imageInfo.ts:416-433`；分鏡寬鬆讀（after 的寫法、多餘逗號、截斷）`E:narrator/sceneInfo.ts:280-344` | 預處理只檢查不是空的、不超過 4000 字 `I:tasks.ts:122-129`；分鏡嚴格檢查，有一處錯就重問，用完次數走退路 `I:tasks.ts:145-187` | 我們更嚴，錯一點就整份作廢 | 照 Elondia 改 |
| B8 | 鏡頭優先的規則 | 所有內建寫法與分鏡都帶「先鏡頭、再人體、最後才是細節」：看不到的部位、被蓋住的衣物、背面的刺青完全不寫 `E:narrator/imageInfo.ts:295-301`；測試 `E:__tests__/underwear.spec.ts:82` | 規則沒有這一段 `I:prompts.ts:31-52` | 缺 | 照 Elondia 改 |

### C. 等確認

| # | 項目 | Elondia 怎麼做（檔案:行） | 我們怎麼做（檔案:行） | 差異 | 建議 |
|---|---|---|---|---|---|
| C1 | 「預處理完先等我確認」 | 沒有這個停點；想先看預處理結果時在進階工作台按「只預處理」`E:components/PortraitStudio.vue:131-144` | 設定與插圖面板可開；工作停在「等你確認」`I:queue.ts:566-569`、`C:ImageReview.vue`、`C:IllustrateBar.vue:59` | 我們多一個停點；重畫、studio 不會停（`I:queue.ts:566-569`） | 我們獨有，保留（重畫改走 `portrait()` 後照設定停，見 A2） |
| C2 | 確認畫面能改的 | 無（工作台見 D4、D5） | 正向、負面、寬高、種子、步數、CFG、取樣器、排程器 `C:ImageReview.vue`；佇列面板可改正負向 `C:ImageQueuePanel.vue` | 我們多 | 我們獨有，保留 |

### D. 微調、局部重繪、以圖生圖、上傳、進階

| # | 項目 | Elondia 怎麼做（檔案:行） | 我們怎麼做（檔案:行） | 差異 | 建議 |
|---|---|---|---|---|---|
| D1 | 微調的預設 | 立繪：小幅變化 0.35、微笑／害羞／生氣／難過 0.5（各有標籤）、修正崩壞 0.3（另加負面 `bad hands, …`）、自己寫一句 0.55 `E:narrator/tweaks.ts:15-24`；插圖只有小幅變化、修正崩壞 `E:stores/scenes.ts:47` | 小幅變化 0.35、換表情 0.5（不指定哪種）、修正崩壞 0.45（沒有負面）、自己寫一句 0.5；立繪與插圖共用 `engine/data/image/tweaks.json` | 表情不分、強度不同、修正沒加負面 | 照 Elondia 改 |
| D2 | 微調的流程 | 以目前的圖為底，縮成服務的尺寸 `E:narrator/imageUtils.ts:26-35`；結果是新的一版**並設成目前**；自己寫一句而且有預處理時，把「這次要改的」接在描述後重新預處理；OpenAI 寫成改圖指示 `E:stores/portraits.ts:495-526`、`E:narrator/tweaks.ts:27-31`；一般模式不給強度 | 結果不設成目前 `C:ImageVersions.vue:62-72`；自己寫的一句直接接在舊正向後面，不預處理 `I:images.ts:648-664`；進階模式可填強度；OpenAI 也是接字 | 設成目前、重新預處理、OpenAI 的寫法都不同 | 照 Elondia 改 |
| D3 | 「進階」入口 | 立繪框與每張插圖**一直有**「進階」`E:components/PortraitBox.vue:124-126`、`E:components/SceneImage.vue:106` | 只有進階模式開著才有 `C:ImageVersions.vue:97`；進階模式的開關 `ui/src/lib/useImageMode.ts` 在介面裡**沒有任何地方能打開**（`set()` 沒有被呼叫） | 玩家拿不到進階、等確認、立繪的成人勾選 | 照 Elondia 改：「進階」一直顯示 |
| D4 | 工作台：描述與預處理 | 第一步改描述（可記住）、「只預處理」看結果、「預處理並生圖」、「依角色資料重組」清掉記住的描述 `E:components/PortraitStudio.vue:131-187`、`E:stores/portraits.ts:529-532` | 沒有描述這一步，只能改送出的正向 `C:ImageStudio.vue` | 缺 | 照 Elondia 改 |
| D5 | 工作台：提示詞、負面、種子、參數 | 正向、負面、種子（隨機／沿用／指定）`E:components/PortraitStudio.vue:109-116`、`:324-470` | 正向、負面、寬高、種子、沿用種子、步數、CFG、取樣器、排程器 `C:ImageStudio.vue:121-131` | 我們多幾個參數 | 一樣 |
| D6 | 以圖生圖與遮罩 | 底圖選一版或上傳、整張或塗遮罩、強度 0.1～0.95、紅筆 8～90 `E:components/PortraitStudio.vue:190-282` | 底圖選一版或上傳（存成一版）、遮罩筆刷 6～160、橡皮擦、復原、清除、強度 `C:ImageStudio.vue:64-92`、`C:MaskPainter.vue` | 無實質差異 | 一樣 |
| D7 | 上傳（一般模式） | 立繪框有「上傳」，上傳的圖成為目前的形象圖 `E:components/PortraitBox.vue:122`、`E:stores/portraits.ts:340-343` | 只有進階工作台能上傳，而且只當底圖 `C:ImageStudio.vue:64-70` | 缺 | 照 Elondia 改 |
| D8 | 下載 | 工作台的各版可以下載 `E:components/PortraitStudio.vue:324-470` | 沒有 | 缺 | 照 Elondia 改 |
| D9 | 點圖放大 | 立繪與插圖點一下放大 `E:components/PortraitBox.vue:143`、`E:components/SceneImage.vue:87`、`:119` | 沒有 | 缺 | 照 Elondia 改 |
| D10 | 參考圖 | 插圖用 ChatGPT 時，登場角色的形象圖自動當參考圖（最多 4 張），提示詞加「照參考圖的順序」`E:stores/scenes.ts:154-162`、`:173-175` | 工作台裡手動勾參考圖 `C:ImageStudio.vue:49-53`、`:138-142`；插圖不自動帶 | 插圖缺自動參考圖（手動勾選是我們多的） | 照 Elondia 改（手動勾選留著） |
| D11 | 重新分鏡（插圖的工作台） | 寫一句想改的，AI 照原本的分鏡改寫，回新的分鏡與提示詞，再由工作台送出 `E:stores/scenes.ts:367-399`、`E:components/PortraitStudio.vue:157-178` | 沒有 | 缺 | 照 Elondia 改 |

### E. 佇列

| # | 項目 | Elondia 怎麼做（檔案:行） | 我們怎麼做（檔案:行） | 差異 | 建議 |
|---|---|---|---|---|---|
| E1 | 同時幾張 | 每個服務一次一張 `E:stores/imageQueue.ts:51-80` | 全部同時 2 張，每個服務照能力表（ComfyUI 1、NovelAI 1、OpenAI 2）與最短間隔 `I:queue.ts:571-613`（Q26 暫定） | OpenAI 可以同時 2 張 | 照 Elondia 改：每個服務預設一次一張（總數的設定留著） |
| E2 | 排隊與進度的字 | 「排隊中（前面還有 N 張）」`E:stores/imageQueue.ts:21-23`、`:86-92`；整則「生成插圖中（2／3）…」`E:components/SceneStatus.vue:12-20`；立繪「整理提示詞中／生成中」`E:components/PortraitBox.vue:85-93` | 「排隊、預處理、等空位、生成中」＋進度條 `I:queue.ts:29-31`、`C:ImageVersions.vue:110-116` | 沒有前面幾張、第幾張 | 照 Elondia 改 |
| E3 | 被拒絕的重試 | 同時太多（429 之類）等 5 秒重試一次 `E:stores/imageQueue.ts:15-18`、`E:stores/portraits.ts:394-408` | 頻率限制 5、10、20 秒三次，網路 2、8 秒兩次 `I:queue.ts:46-47` | 我們重試得多 | 我們獨有，保留 |
| E4 | 暫停、繼續、排序、面板 | 沒有，只有取消 | 單張與全部暫停、繼續、拖曳排序、清掉已結束的；狀態列的佇列按鈕 `I:queue.ts:300-365`、`:409`、`C:ImageQueuePanel.vue`、`ui/src/dialogs/ImageQueueDialog.vue`、`ui/src/components/StatusBar.vue:74-76` | 我們多 | 我們獨有，保留 |
| E5 | 取消 | 立繪、插圖、整則都有「取消」 | 圖底下與佇列面板都有 | 無 | 一樣 |
| E6 | 失敗後重試 | 寫原因與「知道了」，玩家再按一次原本的按鈕 | 「重試」與「重新預處理再試」`I:queue.ts:334-354`、`C:ImageVersions.vue:117-121` | 我們多 | 我們獨有，保留 |
| E7 | 關頁面、讀檔之後 | 佇列只在這個分頁，重開就沒了 | 存快照，還原成暫停，橫幅「上次有 N 張沒畫完」`I:queue.ts:419-454`、`C:ImageQueuePanel.vue`（Q22 暫定） | 我們多 | 我們獨有，保留 |
| E8 | 時間回退 | 無（Elondia 沒有回退） | 回退掉的紀錄的工作取消「這段紀錄被回退了。」`I:queue.ts:459-478` | 我們多 | 我們獨有，保留 |

### F. 版本與存放

| # | 項目 | Elondia 怎麼做（檔案:行） | 我們怎麼做（檔案:行） | 差異 | 建議 |
|---|---|---|---|---|---|
| F1 | 每張最多幾版 | 8 版，不刪目前那一版 `E:stores/portraits.ts:272-289` | 預設 8（設定 1～50），不刪目前那一版 `I:versions.ts:52-67`、`I:settings.ts:11-44` | 我們可以改上限 | 一樣 |
| F2 | 總量上限 | 沒有 | 500 MB，超過從最舊的非目前版本刪，刪完還超過提醒 `I:versions.ts:73-84` | 我們多 | 我們獨有，保留 |
| F3 | 翻版本 | ‹ › 翻到哪一版，那一版就是目前的（立繪與插圖）`E:components/PortraitBox.vue:103-107`、`E:components/SceneImage.vue:47-56` | ‹ › 只是看，要另外按「設成目前」`C:ImageVersions.vue:85-86`、`:94` | 多一步 | 照 Elondia 改 |
| F4 | 刪除（實例 1.3） | 立繪「刪除」先確認、刪目前那一版、換成前一版 `E:stores/portraits.ts:317-330`、`E:components/PortraitBox.vue:80-84`；插圖的垃圾桶刪整張並確認 `E:components/SceneImage.vue:78-80`；工作台只能刪非目前的版本 `E:stores/portraits.ts:305-311` | 「刪這一版」任何一版、不確認，刪掉目前那一版就換成最新的 `C:ImageVersions.vue:38-43`、`:98`、`I:versions.ts:139-150`；插圖刪光後留黑框 | 語意不同、沒有確認、留空框 | 照 Elondia 改 |
| F5 | 每一版記下什麼 | 圖、送出的提示詞、預處理前的描述、服務、種子、負面、來源、備註；插圖另有分鏡、段落位置與錨點、多角色提示、魔物娘 `E:stores/portraits.ts:36-52`、`E:stores/scenes.ts:25-34` | 來源、模型、正負向、參數、種子、評級、成人、上一版、備註、大小、指紋 `I:types.ts:117-151` | 沒有描述與分鏡 | 照 Elondia 改（A3、D4、D11 都要用） |
| F6 | 清掉沒有存檔用到的圖 | 刪存檔、啟動時清掉不屬於任何存檔的圖 `E:stores/game.ts:856-868`、`E:stores/portraits.ts:603-613` | 沒有（只有總量上限） | 缺 | 照 Elondia 改 |

### G. 立繪

| # | 項目 | Elondia 怎麼做（檔案:行） | 我們怎麼做（檔案:行） | 差異 | 建議 |
|---|---|---|---|---|---|
| G1 | 誰有、顯示在哪 | 隊伍每個人的角色卡 `E:components/party/CharacterDialog.vue:375`、人際關係 `E:components/RelationDetail.vue:186`；另有小頭像（有圖顯示圖，沒有顯示名字第一個字）用在隊伍條、隊伍卡、人物、酒館、關係清單等 8 處 `E:components/ui/Avatar.vue:1-31` | 主角的角色卡 `ui/src/dialogs/CharacterDialog.vue:78`、關係 `ui/src/dialogs/RelationsDialog.vue:123`、對話 `ui/src/dialogs/TalkDialog.vue:151`；清單沒有小頭像 | 隊員的角色卡與清單的小頭像都沒有 | 照 Elondia 改 |
| G2 | 固定 NPC 的內建形象圖 | 232 張內建圖，玩家沒畫自己的之前顯示內建的，微調可以從內建圖起 `E:stores/portraits.ts:99-123` | 只有剪影 `C:PortraitSilhouette.vue` | 要美術素材 | 要使用者裁決（R6） |
| G3 | 身體變了 | 只有性別被改時退成舊版（見 G7） | 人物資料的指紋：變了就顯示「身體變了，要重畫嗎？」與「先不管」`I:images.ts:417-441`、`C:PortraitFrame.vue:52-59` | 我們多 | 我們獨有，保留（DECISIONS 2026-12-10） |
| G4 | 生成中與錯誤 | 狀態字與「取消」，錯誤附「知道了」`E:components/PortraitBox.vue:85-93` | 工作列：狀態、進度、取消、提醒、錯誤與重試 `C:ImageVersions.vue:110-121` | 前面幾張見 E2 | 一樣 |
| G5 | 沒有圖時 | 「生成形象圖」按鈕（有內建圖時顯示內建） | 剪影＋「生成」＋自動的說明與「到設定改」`C:PortraitFrame.vue:65-73` | 無 | 一樣 |
| G6 | 立繪的成人 | 立繪一律用形象插圖的服務，氣質寫進描述 | 預設一般路由；進階模式勾「成人」才走成人路由 `C:PortraitFrame.vue:66` | 我們的成人路由 | 我們獨有，保留 |
| G7 | 性別被改時 | 目前的圖退成舊版、清掉記住的描述、開了自動畫就排一張新的 `E:stores/portraits.ts:475-483`、`E:stores/game.ts:1965` | 只提醒，不自動重畫（PROMPTS 10.8） | 我們不自動重畫 | 要使用者裁決（R2） |

### H. 紀錄插圖與分鏡

| # | 項目 | Elondia 怎麼做（檔案:行） | 我們怎麼做（檔案:行） | 差異 | 建議 |
|---|---|---|---|---|---|
| H1 | 分段 | 照日誌顯示的樣子以空行分段（不含關係變化），每段用前 24 字當錨點；交給 AI 的最多 6000 字 `E:stores/scenes.ts:112-131`、`E:narrator/sceneInfo.ts:89-92` | 以換行分段，沒有正文用摘要 `I:report.ts:278-282`；位置只記第幾段之後 | 分法不同、沒有錨點 | 照 Elondia 改 |
| H2 | 正文重寫之後 | 對不上錨點的插圖搬到最後，標「這張是舊的經過畫的」`E:components/SceneImage.vue:86`、`E:components/ReportCard.vue:387` | 戳記不看正文 `I:report.ts:71-74`，插圖照舊插在第 n 段之後 | 重寫後圖文對不上 | 照 Elondia 改 |
| H3 | 分鏡的輸入 | 地點、時間、經過的摘要、主角的行動、玩家描述的做法、成人場景的說明、分段編號的正文、可登場的人（性別、種族、職業、外貌、裝備、刺青）、登場的怪物、重新分鏡時原本的分鏡與玩家的一句 `E:narrator/sceneInfo.ts:94-110`、`:118-195` | 段落、每人一行摘要、張數、鏡頭、評級上限、地點、寫法 `I:tasks.ts:66-79`、`:189-222` | 少了經過、行動、成人場景的說明 | 照 Elondia 改 |
| H4 | 分鏡的規則 | 八條：人只從名單挑最多 4 人、scene 寫人數（2girls, 1boy）與地點時段光線氣氛鏡頭、照外貌描述寫不改、位置、不能分開描述的服務在 scene 交代位置、評級規則、不寫名字、鏡頭優先；同一角色每張外貌一字不差；照服務的寫法 `E:narrator/sceneInfo.ts:162-181` | 三行框架 `I:prompts.ts:42-50` | 太薄 | 照 Elondia 改 |
| H5 | 每個人的提示詞 | 分鏡直接寫好每個人的 prompt，一則只問一次 AI；NovelAI V4 分角色並給位置，其他服務接成一段 `E:narrator/sceneInfo.ts:347-385` | 分鏡之後每個人再問一次 `image_prompt`（N＋1 次）`I:images.ts:619-646` | 多花呼叫；每人的寫法不一致 | 照 Elondia 改（一次寫完；成年的固定標籤照舊由程式接） |
| H6 | 畫風接的位置 | 畫風原樣接在最後 `E:narrator/sceneInfo.ts:363-385`；模板也是最後一行 | 畫風在最前面 `I:compose.ts:314-331` | 順序不同 | 照 Elondia 改 |
| H7 | 第一人稱鏡頭 | 沒有 | 插圖面板「第一人稱鏡頭（主角不入鏡）」`C:IllustrateBar.vue:58`、`I:images.ts:631` | 我們多 | 我們獨有，保留 |
| H8 | 人數與張數上限 | 每張 4 人；自動 4 張、手動 6 張 `E:narrator/sceneInfo.ts:36-39` | 每張 4 人；自動 4、手動 6 `I:report.ts` 的 `SCENE_CHARS_MAX`、`AUTO_SCENES_MAX`、`MANUAL_SCENES_MAX` | 無 | 一樣 |
| H9 | 評級 | 每張 general／suggestive／explicit；不是成人場景的日誌一律 general `E:narrator/sceneInfo.ts:231-255` | 每張評級，照紀錄的上限夾下來；一般紀錄上限 general `I:tasks.ts:145-187`、`I:report.ts:305` | 無 | 一樣 |
| H10 | 圖下面的人物與評級 | 「人物名・一般／暗示／成人」`E:components/SceneImage.vue:97` | 沒有 | 缺 | 照 Elondia 改 |
| H11 | 插圖在正文的顯示（實例 1.2、1.3） | 有圖才畫；整則的狀態在日誌最後；單張的狀態在那張底下；讀檔時掃一次 `E:components/SceneImage.vue:85-95`、`E:components/SceneStatus.vue:12-33`、`E:components/ReportCard.vue:228-230` | 清單快取有鍵就畫一格，版本是空的就是黑框 `S:4228-4233`、`C:SceneFigure.vue:9-11`、`C:ImageVersions.vue:83`；刪版本後清單不重讀 `S:4246` | 空框、刪後殘留 | 照 Elondia 改 |
| H12 | 魔物娘的負面 | 有魔物娘登場時負面加 `blood, corpse, guro`（重畫、微調也加）`E:narrator/sceneInfo.ts:199-205`、`E:stores/scenes.ts:171-172` | 沒有魔物娘；預設負面不放血腥類（DECISIONS 2026-12-04「生圖的負面提示詞」） | 和先前的裁決衝突 | 要使用者裁決（R4） |

### I. 提示詞組（畫風、模板、標籤、負面、尺寸）

| # | 項目 | Elondia 怎麼做（檔案:行） | 我們怎麼做（檔案:行） | 差異 | 建議 |
|---|---|---|---|---|---|
| I1 | 畫風 | 一段文字，可恢復預設 `E:components/ImagePromptSettings.vue:106-107`、`E:narrator/imageInfo.ts:247` | 幾種具名的畫風可選、可增刪 `engine/data/image/styles.json`、`ui/src/components/workshop/ImagePane.vue` | 我們多 | 我們獨有，保留 |
| I2 | 立繪的提示詞模板 | 可以改的模板，有代號說明與恢復預設 `E:components/ImagePromptSettings.vue:109-112`、`E:narrator/imageInfo.ts:231-268` | 沒有 | 缺 | 照 Elondia 改 |
| I3 | 標籤對照 | 種族資料裡的生圖標籤 | 身體、義體、私處、場景、性、穿著的對照表與編輯器 `engine/data/image/tags/`、`ui/src/components/workshop/ImagePane.vue` | 取代種族特徵（PROMPTS 10.1） | 我們獨有，保留 |
| I4 | 負面提示詞放哪 | 每個服務一組（NovelAI 設定、ComfyUI 每個設定組；OpenAI 沒有）`E:components/ImageSettings.vue:173`、`E:stores/image.ts:209-212`；MOSS 版面每張可另帶；微調可另加 | 一般、成人兩組 `engine/data/image/negative.json` | 不能每個服務設 | 照 Elondia 改（兩組留著，服務的接在後面） |
| I5 | 預設的負面內容 | 只有畫質類 `E:narrator/imageInfo.ts:52` | 只有畫質類 `engine/data/image/negative.json` | 無 | 一樣 |
| I6 | 尺寸 | 每個服務設寬高（NovelAI 有預設清單、OpenAI 固定幾種、ComfyUI 看設定組）；插圖取長邊當寬，OpenAI 用 1536×1024 `E:stores/image.ts:199-206` | 提示詞組裡立繪 832×1216、插圖 1216×832，再照能力表夾 `engine/data/image/sizes.json`、`I:compose.ts:344-435` | 不能每個服務設 | 照 Elondia 改 |
| I7 | 步數、CFG、取樣器、額外參數 | 每個服務設，另有額外參數 JSON 與「恢復預設」`E:components/ImageSettings.vue:166-179` | 來源只有名字、服務、模型、金鑰、網址 `ui/src/components/ImageSourceEditor.vue`；參數只在工作台改單張 | 缺 | 照 Elondia 改 |
| I8 | MOSS 版面 | MOSS 是預處理的一種寫法：AI 寫 plan、caption、items 框，程式修正；分鏡也帶框 `E:narrator/imageInfo.ts:321-354`；測試 `E:__tests__/moss.spec.ts:124-164` | 版面的讀寫與換算已有 `A:mossLayout.ts:73-195`；框只由人物位置自動排 `A:mossLayout.ts:166-195`；MOSS 寫法只是可貼上的文字 `A:mossLayout.ts:196-221` | AI 不排框 | 照 Elondia 改（併 B3） |

### J. 生圖服務

| # | 項目 | Elondia 怎麼做（檔案:行） | 我們怎麼做（檔案:行） | 差異 | 建議 |
|---|---|---|---|---|---|
| J1 | 支援的服務 | NovelAI、OpenAI、ComfyUI `E:narrator/imageInfo.ts:71-103` | 同三家 `A:index.ts` | 無 | 一樣 |
| J2 | 多個具名來源 | 每家一份設定 | 最多 8 個具名來源，同一家可以多個 `I:settings.ts:105-125`、`ui/src/components/ImageSourceEditor.vue` | 我們多 | 我們獨有，保留 |
| J3 | 設定好了沒 | 每個用途一列：選服務＋狀態（✓ 或缺什麼）；ChatGPT 不畫成人的提醒；文字來源的狀態 `E:components/ImageSettings.vue:87-110` | 每個來源一行能力說明；路由選單；插圖按鈕灰掉時寫原因 `ui/src/components/ImageSourceEditor.vue`、`C:IllustrateBar.vue:26-27` | 沒有每個用途的狀態、沒有文字來源的狀態 | 照 Elondia 改 |
| J4 | ComfyUI 設定組 | 每組有固定前綴、負面、寬高、LoRA 觸發詞、高解析修復、自訂流程與輸出節點、MOSS 兩套參數；連線讀清單；匯入流程 `E:narrator/comfy.ts:49-81`、`:221-227`、`E:components/ComfySettings.vue` | 有模型、LoRA、高解析修復、預設參數、自訂流程、MOSS；**沒有**前綴、負面、寬高、LoRA 觸發詞、輸出節點 `A:comfyProfile.ts:38-61`（PROMPTS 10.4 寫成刻意不同） | 缺五個欄位 | 照 Elondia 改 |
| J5 | NovelAI 介接 | 讀 ZIP、V4 分角色、圖生圖、局部重繪換 inpainting 模型 `E:__tests__/imageStudio.spec.ts:82` | 同 `A:novelai.ts` | 無 | 一樣 |
| J6 | OpenAI 介接 | 生成；改圖用 multipart 帶底圖、參考圖、遮罩 `E:__tests__/imageStudio.spec.ts:108` | 同 `A:openai.ts` | 微調的寫法見 D2 | 一樣 |
| J7 | 能力表 | 每家的限制寫在各自的程式裡 | 能力表統一夾參數、灰掉欄位、寫提醒 `I:settings.ts:136-165`、`I:compose.ts:344-435` | 我們多 | 我們獨有，保留 |

### K. 路由

| # | 項目 | Elondia 怎麼做（檔案:行） | 我們怎麼做（檔案:行） | 差異 | 建議 |
|---|---|---|---|---|---|
| K1 | 路由的結構 | 三個用途各選服務：形象插圖、日誌插圖（預設和形象插圖一樣）、成人場景（預設和日誌插圖一樣，不能選 ChatGPT）`E:stores/image.ts:215-218`、`E:components/ImageSettings.vue:87-104` | 一般、成人兩條 `I:hub.ts:236-247`、PROMPTS 10.2 | 少「日誌插圖另外指定」 | 要使用者裁決（R3） |
| K2 | 成人紀錄的插圖走哪條（實例 1.1） | 整則用成人場景的服務；explicit 而服務是 ChatGPT 時換服務重整分鏡，換不了就停 `E:stores/scenes.ts:253-263` | 每張看評級：只有 explicit 走成人，其他走一般；退路一律 general `I:images.ts:613`、`I:tasks.ts:141` | 成人紀錄會被畫在一般路由 | 照 Elondia 改：成人的紀錄整則走成人路由 |
| K3 | 文字 AI 的成人路由沒設、被拒 | 沒有成人文字路由；被拒就是空回覆，報錯並建議換來源或調高輸出上限 `E:narrator/sceneInfo.ts:285` | 成人路由沒設時用一般的來源；被拒走退路，不說 `engine/src/shell/ai/settings.ts:353-359`、`engine/src/shell/ai/tasks.ts:519` | 看不到被拒 | 照 Elondia 改：停下寫原因（被拒、哪個來源），成人路由本身留著 |
| K4 | ChatGPT 不畫成人 | 成人場景不能選 ChatGPT，設定頁提醒 `E:components/ImageSettings.vue:105` | 成人路由要能力表標 adult 的服務，否則「沒有成人的服務」`I:hub.ts:236-247` | 無 | 一樣 |

### L. 用量

| # | 項目 | Elondia 怎麼做（檔案:行） | 我們怎麼做（檔案:行） | 差異 | 建議 |
|---|---|---|---|---|---|
| L1 | 預處理與分鏡的 token | 分鏡記在那則日誌，立繪預處理記在「其他」`E:stores/portraits.ts:381-384`、`E:stores/scenes.ts:239-246` | 不記（`I:` 沒有用量；PROMPTS 10.9「還沒做」） | 缺 | 照 Elondia 改 |

### M. 匯出與匯入

| # | 項目 | Elondia 怎麼做（檔案:行） | 我們怎麼做（檔案:行） | 差異 | 建議 |
|---|---|---|---|---|---|
| M1 | 匯出帶圖 | 勾選（預設不勾）：這一局所有目前的形象圖與插圖（不含舊版與記住的描述）`E:components/SaveDialog.vue:76`、`:149`、`E:stores/game.ts:1056-1060`、`E:stores/portraits.ts:578-588` | 沒做（PROMPTS 10.9；使用者 2026-12-04：玩家選、預設不帶） | 缺 | 照 Elondia 改（和使用者的裁決一致） |
| M2 | 匯入還原 | 勾選（預設勾）「還原形象圖與插圖（N 張）」`E:components/SaveDialog.vue:91`、`:159`、`E:stores/portraits.ts:590-601` | 沒有 | 缺 | 照 Elondia 改 |

### N. 介面的其他按鈕與設定

| # | 項目 | Elondia 怎麼做（檔案:行） | 我們怎麼做（檔案:行） | 差異 | 建議 |
|---|---|---|---|---|---|
| N1 | 設定放在哪 | 一頁四塊：用途與狀態、服務設定（分頁）、提示詞怎麼寫、自動生成 `E:components/ImageSettings.vue:81-216` | 設定的「生圖」頁（來源、路由、自動、版本與容量）＋AI 工坊的生圖頁（提示詞組）`ui/src/components/ImageSourceEditor.vue`、`ui/src/components/workshop/ImagePane.vue` | 位置不同；內容的差異已列在各項 | 一樣 |
| N2 | 試跑預處理 | 工作台「只預處理」 | 工坊用主角試跑預處理（可勾成人）`ui/src/components/workshop/ImagePane.vue` | 我們多一個入口 | 我們獨有，保留 |
| N3 | 自動的說明與花費提醒 | 設定的提示寫明每張都要花錢 `E:components/ImageSettings.vue:199-210` | 「按下去才會花錢或算力」`C:IllustrateBar.vue:67` | 無 | 一樣 |

### O. 人物的描繪規則

| # | 項目 | Elondia 怎麼做（檔案:行） | 我們怎麼做（檔案:行） | 差異 | 建議 |
|---|---|---|---|---|---|
| O1 | 構圖自動選 | 大腿、小腿的刺青或腿部飾品 → full body；小腹刺青或露出的內褲 → cowboy shot；其他 upper body `E:narrator/imageInfo.ts:142-152`；測試 `E:__tests__/underwear.spec.ts:50-57` | 沒有 | 缺 | 照 Elondia 改 |
| O2 | 背面的部位 | 背、臀的刺青標「身體背面」，不影響構圖，正面的圖不畫 `E:narrator/imageInfo.ts:206-211`；測試 `E:__tests__/underwear.spec.ts:71` | 事實不分前後 | 缺 | 照 Elondia 改 |
| O3 | 穿在裡面 | 內衣、內褲被外衣蓋住時標「穿在裡面」，預處理照鏡頭不寫 `E:narrator/imageInfo.ts:161-176` | 事實有 `hidden` 旗標（0ei）`engine/src/core/types/image.ts`，但送給 AI 時丟掉 `I:tasks.ts:97-101` | AI 分不出來 | 照 Elondia 改 |
| O4 | 真空 | 內衣或內褲的欄位空著時寫「沒穿內衣（no bra）」「沒穿內褲（no panties）」`E:narrator/imageInfo.ts:155` | 沒有 | 缺 | 照 Elondia 改 |
| O5 | 氣質 | 淫亂與曝露的名聲換成氣質描述（Allure 一行）`E:narrator/imageInfo.ts:133-137`、`:213` | 沒有（我們有 `engine/src/features/lewd/`） | 缺 | 照 Elondia 改 |
| O6 | 種族特徵 | 種族後面括號的英文標籤一定照寫 `E:narrator/imageInfo.ts:313` | 標籤對照（身體、義體、獸化）取代 | 系統不同 | 我們獨有，保留 |
| O7 | 年齡的硬限制 | 沒有 | 規則最後一句「所有人物都是成年人」、成年的年齡段與體型標籤固定接上、未滿 18 不畫 `I:prompts.ts`、`I:compose.ts` 的 `fixedTags`、`I:subject.ts` | 我們多 | 我們獨有，保留（H5） |
| O8 | 成人事實的篩選 | 氣質、內衣都進一般的描述 | 性別、私處、器官、私密義體只在成人路由而且「身體的私密描寫」開著時給 `I:subject.ts:332-338` | 我們多 | 我們獨有，保留 |
| O9 | 義體、獸化、甲板化身 | 沒有 | 由 `image.subject` 掛鉤各功能回答 `engine/src/features/cyberware/` 等 | 我們多 | 我們獨有，保留 |
| O10 | 懷孕、泌乳的外觀 | 接在外貌後面 `E:narrator/imageInfo.ts:200-201` | 沒有懷孕（CLAUDE.md 硬規則） | 和硬規則衝突 | 要使用者裁決（R5） |

## 3. 本專案獨有、要保留的清單

1. 年齡的硬限制：規則的最後一句、成年的年齡段與體型標籤固定接上、未滿 18 不畫（O7）。
2. 成人路由：生圖的一般／成人兩條、文字 AI 的成人路由、立繪預設一般（B1、G6、K1 的現況）。
3. 成人事實的篩選與「身體的私密描寫」開關（O8）。
4. 人物資料的指紋、「身體變了，要重畫嗎？」與「先不管」（G3）。
5. 義體、獸化、甲板化身經 `image.subject` 掛鉤進人物資料（O9）；標籤對照與它的編輯器（I3、O6）。
6. 「預處理完先等我確認」與確認畫面能改的欄位（C1、C2）。
7. 佇列：暫停、繼續、排序、佇列面板、狀態列的按鈕、「重新預處理再試」、比較多的重試、關頁面之後還原成暫停、時間回退時取消（E3、E4、E6、E7、E8）。
8. 版本總量上限 500 MB、每張版本數可以設（F1、F2）。
9. 多個具名的生圖來源、能力表統一夾值（J2、J7）。
10. 具名的畫風清單（I1）、工坊的試跑（N2）、第一人稱鏡頭（H7）、工作台的進階參數與手動參考圖（D5、D10）。

## 4. 要使用者裁決的清單

**R1　分鏡與預處理沒有結果時怎麼辦（B4；實例 1.1）**
- 前因：Elondia 沒有退路，失敗就停下寫原因。我們的生圖照全專案「AI 關著也能玩」的做法，AI 關著或失敗都換成規則拼的提示詞；插圖的規則退路不看正文，畫出和正文無關的圖，成人紀錄還被送到一般路由。
- 後果：全照 Elondia，AI 關著時立繪與插圖都畫不了。保留退路但不提示，就會再發生 1.1。
- 建議：AI 開著時，任何失敗（沒有來源、被拒、空回覆、讀不出來）都照 Elondia 停下，寫原因與「重試」，另給「用規則代替」（照 DECISIONS 2026-11-20「成人路由被拒時不淡出，標成失敗由玩家手動重試；也可以按『用規則代替』」的作法）。AI 全關時：立繪照規則（等於 Elondia 選「不預處理」）；紀錄插圖照 Elondia 不畫，按鈕灰掉寫「要用 AI 整理分鏡」。

**R2　性別被改時要不要自動重畫（G7）**
- 前因：Elondia 在性別被改時把目前的圖退成舊版，開了自動畫就排一張新的。我們只提醒「身體變了」、不自動重畫（PROMPTS 10.8，理由和 Q22 相同：不替玩家花錢）。
- 後果：照 Elondia，開了自動立繪的玩家會在性別改變時自動花一次生圖。
- 建議：保留提醒；只有「自動立繪」開著、而且是性別（`sex`、`look.gender`）變了時，照 Elondia 自動排一張並設成目前；其他身體變化照舊只提醒。

**R3　路由要不要加「紀錄插圖另外指定」（K1）**
- 前因：Elondia 有三個用途各選服務（形象插圖、日誌插圖、成人場景）。我們只有一般、成人兩條，立繪與一般插圖一定用同一個服務。成人路由已列為我們要保留的。
- 後果：不加就少一個 Elondia 的功能（一般插圖不能用和立繪不同的服務）。
- 建議：保留一般、成人兩條，另加「紀錄插圖的一般服務（沒指定就和立繪一樣）」；成人路由照舊只給插圖與進階的立繪。

**R4　魔物娘的負面標籤（H12）**
- 前因：Elondia 有魔物娘登場時負面加 `blood, corpse, guro`。我們沒有魔物娘，而且使用者裁決過預設負面不放血腥類（DECISIONS 2026-12-04「生圖的負面提示詞」、第二批第 6 條），不畫血腥由 H16 的規則處理。
- 建議：不加。

**R5　懷孕、泌乳的外觀註記（O10）**
- 前因：Elondia 把懷孕中期以後與泌乳接在外貌後面。本專案硬規則：沒有懷孕。
- 建議：不做。

**R6　固定 NPC 的內建形象圖（G2）**
- 前因：Elondia 附 232 張內建圖，玩家沒畫之前顯示內建的，微調可以從內建圖起。我們沒有這批素材，只有剪影。
- 後果：機制可以照做，但沒有素材就沒有效果；做素材要另外的美術工作。
- 建議：先照 Elondia 做機制（內容包可以附固定 NPC 的預設圖，顯示到玩家畫了自己的為止、可以當微調的底圖），素材是否製作由使用者另外決定。

## 5. 實作計畫

先做 0ek-0（規格），R1、R3 有了答案再開 0ek-1、0ek-11。引擎的單大多改 `engine/src/shell/image/images.ts`，所以排成一條；介面的單大多改 `ui/src/stores/engine.ts`，同一時間只能一張，也排成一條（而且要等 0eh 交回）。不碰 `ui/src/stores/engine.ts` 而且檔案不重疊的單可以和兩條並行，同時最多 4 個子代理。

| 單 | 一句話 | 改的檔案 | 子代理 | 動 `engine.ts` | 前置 |
|---|---|---|---|---|---|
| 0ek-0 | 照這份對照與裁決改寫 PROMPTS 第 10 節、DATA 第 16 節（拿掉「和 ElondiaRPG 不同的地方」裡要改的項目） | `docs/systems/PROMPTS.md`、`docs/systems/DATA.md` | cpp-architect | 否 | 裁決 |
| 0ek-1 | 分鏡與預處理失敗時停下寫原因（B5、B6、K3）、分鏡寬鬆讀與標籤去重（B7）、成人紀錄整則走成人路由（K2）、AI 全關照 R1、工作的檢視加「前面還有幾張」與「第幾張／共幾張」（E2 的引擎部分） | `I:images.ts`、`I:tasks.ts`、`I:queue.ts`、`I:report.ts` | cpp-architect | 否 | R1 |
| 0ek-2 | 插圖格只在有版本或有工作時畫、刪除後重讀清單（H11、實例 1.2、1.3；先用 Playwright 在真的瀏覽器查畫完就黑框的那一步）、排隊與第幾張的字（E2）、圖下的人物與評級（H10）、點圖放大（D9） | `C:SceneFigure.vue`、`C:ImageVersions.vue`、`C:IllustrateBar.vue`、`S:` | cpp-ui | 是（第 1 張） | 0eh 交回、0ek-1 |
| 0ek-3 | 立繪重畫走 `portrait()`、插圖重畫照分鏡重組（A2、A3）、版本記下描述與分鏡（F5）、微調照 Elondia（D1、D2）、刪除的語意（立繪刪目前換前一版、插圖刪整張、目前那一版不能單獨刪；F4 引擎部分）、ChatGPT 插圖自動帶參考圖（D10）、每個服務預設一次一張（E1） | `I:images.ts`、`I:versions.ts`、`I:types.ts`、`I:prompts.ts`、`I:settings.ts`、`engine/data/image/tweaks.json` | cpp-architect | 否 | 0ek-1 |
| 0ek-4 | 立繪框與版本列照 Elondia：重畫、微調的按鈕與選項、「進階」一直顯示（D3）、一般模式上傳（D7）、下載（D8）、翻版本即設成目前（F3）、刪除先確認（F4） | `C:PortraitFrame.vue`、`C:ImageVersions.vue`、`ui/src/lib/useImageMode.ts`、`ui/src/lib/imageView.ts`、`S:` | cpp-ui | 是（第 2 張） | 0ek-2、0ek-3 |
| 0ek-5 | 描述模板與預處理寫法：可改的立繪模板（B2、I2）、每個服務選寫法與自訂寫法（B3、I8）、鏡頭優先規則（B8）、記住描述／只預處理／依資料重組的引擎 API（D4）、送給 AI 的事實帶「穿在裡面」「身體背面」 | `I:prompts.ts`、`I:tasks.ts`、`I:images.ts`、`I:settings.ts`、新檔 `I:describe.ts`、`engine/data/image/`、`engine/src/core/types/image.ts` | cpp-architect | 否 | 0ek-3 |
| 0ek-6 | 分鏡照 Elondia：空行分段與錨點、重寫後舊圖搬到最後（H1、H2）、輸入與規則（H3、H4）、一次寫完每個人（H5）、畫風接在最後（H6）、張數 400 字與「最多 N」（A7）、手動位置與方向、整則換掉（A8、A9）、重新分鏡（D11）的引擎 API | `I:tasks.ts`、`I:report.ts`、`I:images.ts`、`I:compose.ts`、`I:prompts.ts` | cpp-architect | 否 | 0ek-5 |
| 0ek-7 | 自動觸發照 Elondia（A4 第一次產生關係、A5 條件、A6 續寫後補一張、R2）、預處理與分鏡的 token 記進用量（L1）、匯出匯入帶圖與清掉沒用到的圖的引擎 API（M1、M2、F6） | `I:images.ts`、`I:settings.ts`、`engine/src/shell/game.ts`、存檔匯出的引擎檔 | cpp-architect | 否 | 0ek-6 |
| 0ek-8 | 人物資料補 Elondia 的描繪事實：構圖（O1）、背面的部位（O2）、穿在裡面（O3）、真空（O4）、氣質（O5） | `engine/src/features/lewd/`、`engine/src/features/cyberware/`、`engine/src/features/npcs/genLook.ts` 等回答 `image.subject` 的功能 | cpp-feature | 否 | 0ek-5、0ej 交回 |
| 0ek-9 | 手動分段對話框（A8）、插圖按鈕照設定的張數並在換掉多張前確認（A7、A9）、重寫後的舊圖放最後並標示（H2） | 新檔 `C:SceneSplitDialog.vue`、`C:IllustrateBar.vue`、`ui/src/components/LogView.vue`、`S:` | cpp-ui | 是（第 3 張） | 0ek-4、0ek-6 |
| 0ek-10 | 工作台照 Elondia：描述這一步、只預處理、預處理並生圖、記住描述、依資料重組（D4）、插圖的重新分鏡（D11） | `C:ImageStudio.vue`、`S:` | cpp-ui | 是（第 4 張） | 0ek-9 |
| 0ek-11 | 設定頁照 Elondia：每個用途的服務與狀態、文字來源的狀態（J3）、紀錄插圖另外指定（R3）、每個服務的負面、尺寸、步數、CFG、取樣器、額外參數、恢復預設（I4、I6、I7）、寫法管理與模板編輯（B3、I2）、自動的選項與說明（A4、A5） | `ui/src/components/ImageSourceEditor.vue`、`ui/src/components/workshop/ImagePane.vue`、`A:persist.ts`、`A:sources.ts`、`A:novelai.ts`、`A:openai.ts`、`S:` | cpp-ui | 是（第 5 張） | 0ek-10、0ek-7、R3 |
| 0ek-12 | ComfyUI 設定組補前綴、負面、寬高、LoRA 觸發詞、輸出節點（J4） | `A:comfyProfile.ts`、`A:comfy.ts`、`A:comfyImport.ts`、`C:ComfyPanel.vue` | cpp-ui | 否 | 無（隨時可做） |
| 0ek-13 | 小頭像元件，用在隊伍、人物、關係清單；隊員的角色卡也有立繪框（G1） | 新檔 `C:PortraitAvatar.vue`、`ui/src/dialogs/CharacterDialog.vue`、清單元件（不碰 `RunTab.vue`） | cpp-ui | 否 | 無（隨時可做） |
| 0ek-14 | 存檔匯出、匯入的「帶圖」「還原圖」勾選（M1、M2） | `ui/src/dialogs/SaveDialog.vue`、`S:` | cpp-ui | 是（第 6 張） | 0ek-11、0ek-7 |

並行的安排：

- 現在可以同時開：0ek-0、0ek-12、0ek-13（R1 有答案後加 0ek-1）。
- 引擎一條：0ek-1 → 0ek-3 → 0ek-5 → 0ek-6 → 0ek-7；0ek-8 在 0ek-5 之後、0ej 交回之後，和引擎那一條並行。
- `ui/src/stores/engine.ts` 一條（等 0eh 交回）：0ek-2 → 0ek-4 → 0ek-9 → 0ek-10 → 0ek-11 → 0ek-14。
- 黑框（0ek-2）與實例 1.1（0ek-1）是使用者正在碰到的，排最前面。
