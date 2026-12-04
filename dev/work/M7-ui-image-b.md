# M7-ui-image-b（第 38 張；cpp-ui；2026-12-04）

- 目標：生圖進到遊戲畫面裡：**立繪框**（主角、人物頁）、**正文插圖**（每一則紀錄的「插圖」按鈕、圖插在分鏡指定的段落之後、同一張圖的多個版本左右切換）、**一般模式與進階模式**、**自動的設定**。
- 前置：第 37 張（M7-ui-image-a：生圖分頁、佇列面板）、第 34 張（M7-image-subjects-2：人物資料指紋）。
- 規格：PROMPTS 第 10 節（10.2 路由、10.3 分鏡、10.6 版本與微調、10.7 自動、10.8 指紋）、UI 15.4、DATA 第 16 節、ADR 0024 D11。引擎介面：`Game.images`（`portrait`、`illustrate`、`tweak`、`studio`、`redraw`、`upload`、`attach`、`versions`、`current`、`image`、`setCurrent`、`removeVersion`、`stale`、`preview`、`confirm`、`sceneKey`、`portraitKey`）。
- **最高準則**：不審核。介面不加任何詞的檢查、不鎖負面提示詞、不擋玩家上傳的圖或畫的遮罩；既有的年齡限制（H5）只在引擎。介面不寫規則：能不能畫、走哪條路、夾幾號、評級上限、張數上限（手動 6）都是引擎的答案，介面只呼叫並顯示引擎給的句子。

## 做什麼

1. **立繪框 `PortraitFrame`**（`components/image/`）：主角（角色與義體的角色卡）、人物（關係的詳情、說話的左欄）。
   - 沒有圖：顯示隨遊戲附的預設剪影（向量，不在遊戲裡生）、按「生成」→ `images.portrait`。
   - 有圖：顯示目前那一版、版本左右切換、設成目前、刪這一版、重畫（新種子）、微調（預設的一句與強度；服務不支援圖生圖就不顯示）、進階。
   - **`Game.images.stale(key)` 為真時**框上寫「身體變了，要重畫嗎？」，按鈕「重畫」；**不自動重畫**。
   - 工作還在跑時顯示狀態、進度、錯誤句（引擎給的原句）、取消；等你確認時顯示審稿（見 3）。
2. **正文插圖**（`LogView` 多一個 `illustrate` 屬性，主畫面開、談話框關）：
   - 每一則有正文的紀錄一顆「插圖」。按開一條小面板：張數（1～6；上限與「不超過段數」是引擎夾的，介面只把 6 當輸入框的 max 提示）、第一人稱鏡頭、進階（「預處理完先等我確認」）、「畫」→ `images.illustrate(reportId, { count, pov, review })`。
   - 圖插在分鏡指定的段落之後：鍵 `…@<戳記>#<n>` 的 `n` 是 `after`（第幾段之後，1 起算）。**段落照引擎的 `reportParagraphs`（換行分）**，`logEntryOf` 的 `prose` 改成同一個分法（原本照空行分，單換行的正文會對不上；兩個分法對空行分段的正文結果相同）。
   - 工作還沒畫完的位置先放一格佔位（狀態、進度、取消、審稿）。分鏡中的 `scenes` 母工作顯示在插圖按鈕旁。
   - 同一張插圖的版本左右切換（`ImageVersions` 共用元件，立繪也用它）；「設成目前」記在每一版的 meta，**不在存檔裡**（UI 15.4）。
   - 回退之後報告的戳記對不上：舊的圖不顯示（鍵帶戳記，自然查不到）；佇列裡的工作引擎取消，原因「這段紀錄被回退了。」照顯示。
3. **一般模式與進階模式**：
   - **一般**：按了就排進佇列；生成後可重畫（新種子 `redraw`）、微調預設（`tweak`）、換版本、設成目前、刪這一版。
   - **進階**：
     - 生成前：排的時候勾「預處理完先等我確認」（`review: true`；設定頁的總開關也行）。工作停在「等你確認」，行內審稿改正向、負向、尺寸、種子、步數、cfg、取樣器、排程，送出 → `images.confirm`。
     - 生成後：「進階」按開 `ImageStudio`：把那一版的提示詞與參數帶進來改；種子沿用或指定；模式三選一：重畫、圖生圖（強度，底圖是這一版）、局部重繪（在圖上塗遮罩）；指定立繪當參考（服務支援參考圖時，`references` 張數內）；上傳一張當起點（`images.upload`）。送出 → `images.studio`。
     - **服務不支援的欄位灰掉並寫「這個服務不支援」**（讀能力表 `caps`；不偷偷丟掉）；一般模式不顯示進階的按鈕。夾值由引擎做（`clampRequest`），夾了什麼引擎寫進工作的 `notes`，介面照顯示。
4. **自動的設定**：設定的「生圖來源」頁已有（M7-image-providers：自動畫立繪、自動插圖、張數、預處理完先等我確認、最多版數、同時張數、總量）。這一張補：插圖面板與立繪框旁顯示現在的自動狀態（「自動插圖：關」）與「到設定改」的連結；沒有設定生圖服務時按鈕灰掉並寫引擎的原因句（`images.route('general')` 的 `reason`）。自動排進來的工作與手動的同一個佇列、同一個佇列面板，沒有第二套顯示。

## 資料格式與存取（store）

`stores/engine.ts` 的 `images` 多這些，**全是轉呼叫引擎**；快取是為了讓畫面同步讀：

| 項目 | 意思 |
|---|---|
| `load(key)`、`loadScenes(reportId)` | 讀這張圖的所有版本（meta、圖的網址、是否 stale）進快取；`loadScenes` 先列出這則紀錄所有 `…#<n>` 的鍵再各讀一次 |
| `view(key)` | 同步讀快取：`{ versions, current, stale }`；`urlOf(version)` 圖的網址（Blob 建 object URL，其他的值是 null，畫面畫「圖（無法預覽）」） |
| `scenesOf(reportId)` | 這則紀錄現在有圖的 `[{ key, after }]`，照 `after` 排 |
| `jobsFor({ key?, report? })` | 這張圖或這則紀錄的工作（`ImageJobView`） |
| `paragraphs(reportId)` | 引擎的 `reportParagraphs`（插圖的 `after` 數的是它） |
| `setCurrent`、`removeVersion`、`redraw`、`tweak`、`studio`、`upload`、`attach`、`stale` | 轉呼叫；變動後自動重讀那張圖 |
| `tweaks()`、`route(kind)` | 微調預設（提示詞組的 `tweaks`）、這條路由的能力表與原因句（灰掉欄位用） |
| `loadAllScenes()`、`ensureUrl(key, version)`、`figuresOf(reportId)` | 一趟掃描列出這一局所有紀錄的插圖；要顯示哪一版才讀那一版的圖；有版本的加上還沒畫完的格子 |
| `tick()` | 響應式計數：工作變動、狀態提交時加一，立繪框據此重查 `stale` |

工作做完（`status === 'done'`）時，store 自動重讀那張圖與那則紀錄的插圖清單；每一次狀態提交時重查已載入的立繪的 `stale`。圖的位元組只在 store 與 `ai/image/store.ts` 之間；元件只看網址。

## 暫定

- **遮罩的約定：白色是要重畫的地方，黑色是保留的**（ComfyUI、NovelAI 的慣例）。畫遮罩的畫布背景黑、筆刷白，輸出 PNG 經 `images.attach` 放進存放。OpenAI 要的是「透明處重畫」，**由它的服務層轉換**（`ai/image/mask.ts`：白 → alpha 0、黑 → 不透明；沒有畫布的環境丟「這個環境不能轉換遮罩」）。
- 局部重繪的遮罩與底圖要同尺寸：畫布用底圖的 `w × h`。
- 「上傳一張當起點」存成這張圖的一版（`from: 'upload'`），之後可以選它當底圖；不自動設成目前。
- 預設立繪：先用向量剪影（`PortraitSilhouette` 的 SVG，用設計代幣上色）；正式的預設立繪圖由 ART 做好再換（ART_STYLE：隨遊戲附）。
- 立繪框在談話框與關係詳情用小尺寸（高 220），角色卡用大尺寸；手機上整個框撐滿寬度。
- 「身體變了」的提醒沒有「不用了」的關閉鈕（暫定：重畫之後指紋對上才消失；不重畫就一直提醒，因為不自動重畫又不提醒就沒人知道）。要不要加「先不管」交使用者（回報裡 Q）。
- 插圖的位置：`after` 超過段數的（不該發生，引擎已檢查）放在最後一段之後。
- 同一則紀錄被背景重寫（`text.fill`）段數變少時，超出的圖放在最後一段之後。

## 要轉給架構師的（不在這張改）

見回報。`lib/` 裡沒有新增規則；既有的規則殘留另列。

## 測試

- pending：`ui/tests/pending/M7-ui-image-b.test.ts`；全過後搬到 `ui/tests/image/M7-ui-image-b.test.ts`。真引擎＋假的生圖服務（`fakeImageFactory`）；AI 關著。畫面用伺服器端渲染檢查（先 `await images.load*` 把快取填好再渲染）。
- 驗收：`npx vitest run tests/image tests/ai`、`npx vue-tsc --noEmit`、`python3 tools/docs/check.py`。不跑全套。
- 截圖：Playwright，1440 與 390 寬，deviceScaleFactor 1，存到 scratchpad。
