# 0ip-I：生圖介面返工（batch10：重新分段、放大、0ek 新問題 13 項、用量帳、「知道了」）

- 交給：cpp-ui（總指揮派工，2026-12-12）。狀態：做完，待總指揮驗收。工作區改動，沒有 commit、沒有 stash。這一批只有這張單動 `ui/src/stores/engine.ts`。
- 來源：`dev/待修清單.md` 0ip 列（生圖那一部分）、`dev/work/0ek-u.md`、`dev/work/0ek-e.md`、測試報告 `dev/reports/0s-verify/batch10-image.md`（claude/0s-real-ai）、DECISIONS 2026-12-12 最後兩條。
- 最高準則：不因審核處理玩家匯入的東西。這一批沒有新增任何檢查、詞表或年齡判斷；下載只換檔名，不看圖。

## 一、每一項的原因與修法

| 項 | 原因 | 修法（檔案） |
|---|---|---|
| ① 重新分段「換掉」失敗後舊圖沒了（最優先） | 引擎 `prepareScenes` 在分鏡成功之後、新圖還沒畫之前就 `removeImage` 刪光舊圖（自動分段全刪；手動分段刪沒勾的） | 引擎：不在這時刪，改把舊圖的鍵記在展開的每一張工作上（`ImageJob.retire`）；**第一張新圖存好之後**才刪（`queue.ts` `retireOld`，存好之後、設成完成之前；同一批共用名單只刪一次，刪不掉就留著）。失敗、取消、整批都失敗時舊圖留著，重試畫好才換。手動分段「沒勾又沒有要重畫的」（不會有新圖）照舊立刻刪。`images.ts` `prepareScenes`、`queue.ts` |
| ② 點圖放大 | 放大框 `position: fixed` 但掛在正文欄裡（被欄的裁切與堆疊內容困住）；Esc 走 App 的全域快捷鍵（開選單）；「關閉」被自由行動列蓋住 | `ImageVersions.vue`：放大 `Teleport` 到 body、`z-index` 比 toast 還高；放大開著時在 window 的捕獲階段接 Esc（`preventDefault`＋`stopPropagation`，只關放大，不開選單、不關底下的視窗）；「關閉（Esc）」改成主要按鈕、圖高扣掉按鈕的空間 |
| ③-1 立繪工作台擠在窄欄 | 工作台直接長在立繪框下面 | `ImageVersions.vue`：進階工作台 `Teleport` 到 body 的視窗（最寬 880px，手機滿版、內部捲動）；`ImageStudio.vue` Esc 只收它（捕獲階段，不開選單） |
| ③-2「✓ 接得上」只看有沒有填 | `routeState` 只轉引擎的 `route.ok`（來源存在） | 說法改成「○ 已填，未測連線：X（…）」，不再打勾；用途與服務的 ? 寫明只看設定、金鑰對不對與服務有沒有開要真的畫一張才知道。沒有真的測：引擎沒有測連線的能力，不在這張單加。`ImageSourceEditor.vue` |
| ③-3 連不到只說 CORS | `connectionHint` 對本機位址只寫 CORS | 先寫「先確認服務有沒有開、網址與埠有沒有打對」，再寫「服務有開的話，本機的服務要允許跨來源請求（CORS）……」（原句保留，文字 AI 的來源編輯與用量也共用這一句）。`ai/providers/connectionHint.ts` |
| ③-4 說明文字過時 | 「版本與存放」寫圖不進存檔、IndexedDB；兩處寫「進階模式」 | 改成「圖存在這個瀏覽器裡，預設不進存檔；匯出存檔時可以勾「帶圖」，匯入時再選要不要還原」；「進階模式」改成圖的「進階」。`ImageSourceEditor.vue`、`ImagePane.vue`、`ComfyPanel.vue` |
| ③-5 ComfyUI 金鑰的「?」空白 | 說明只有一句「只存在這台機器。」，ComfyUI 那列沒有講為什麼可以留空 | ComfyUI 的 ? 寫「ComfyUI 是你自己機器上的服務，一般不用金鑰；只有前面加了需要驗證的代理才填」，其他來源寫存在哪裡。`ImageSourceEditor.vue` |
| ③-6 立繪必要標籤混進中文物品名 | 標籤對照 `gear.worn` 的 `{v}` 換成中文物品名，放進給預處理讀的 `Required tags:` | 引擎：`tagExcerpt(..., { latinOnly: true })` 只留沒有中日韓字元的標籤，預處理的描述（`portraitValues`、立繪預處理與重新預處理）用它；物品名還在描述的 gear 欄，由 AI 寫成英文標籤。AI 全關的規則組退路照舊寫名字（0g3 J4 的決定、測試不動）。`compose.ts`、`describe.ts`、`images.ts` |
| ③-7 失敗訊息沒寫第幾張、沒指向設定 | 失敗列只寫原因；沒有來源的原因句沒說去哪裡改；單張圖的失敗沒有「去設定」；佇列的微調、進階列沒有名字 | 失敗句前面寫「第 2／3 張：」（`lib/imageView.ts` `failLead`，只在一組超過一張時）；`NO_IMAGE_SERVICE`、`NO_ADULT_SERVICE` 後面接「到「設定 → 生圖來源」…」（引擎 `hub.ts`）；單張圖的失敗列也有「去設定」；佇列的列標題由目標的鍵認出是誰的圖（`lib/imageQueueView.ts` `jobTitle`） |
| ③-8 重新分鏡進行中沒提示 | 只有 `aria-busy`，畫面沒變 | 按鈕寫「整理中…」並灰掉、旁邊一句「AI 在照原本的分鏡改寫，通常要幾秒」；「只預處理」同樣。`ImageStudio.vue` |
| ③-9 只預處理的結果沒有送出鈕 | 結果只顯示 | 每一項結果加「用這個送出」（直接 `images.studio`，不再預處理一次）與「帶進下面的正向欄再改」。`ImageStudio.vue` |
| ③-10 雙人插圖沒有微調 | `canTweak` 用立繪那一條路由（`purpose` 預設 portrait）查，紀錄插圖另外指定服務時查錯；不能微調時整個按鈕不見 | 路由照圖的種類查（插圖用 scene）；仍不能微調時留一個灰掉的「微調」，點了、滑過都寫原因（沒有服務，或「X 不支援圖生圖」）。`ImageVersions.vue`。沒有找到「兩個人才不能」的規則：引擎對人數沒有限制，報告裡的現象很可能是那一則走成人路由、成人服務不支援圖生圖，現在會寫原因 |
| ③-11 最後一版「›」仍亮 | 只加 `.off` 的透明度，看起來還像能按 | 真的 `disabled`，顏色與底色也變灰。`ImageVersions.vue` |
| ③-12 下載檔名 | 瀏覽器拿到「download」：`<a>` 沒放進頁面、網址 1 秒就收 | 新 `lib/fileDownload.ts`：`saveFile`（放進頁面再點、30 秒後才收網址）、`imageFileName`（「名字-立繪-版本.副檔名」，名字是人物名或入鏡的人，路徑字元換掉）、`safeFileName`；圖的下載（兩處）與存檔匯出（`SaveDialog.vue`）都改走它 |
| ③-13 自訂流程 LoRA | 自訂流程不顯示 LoRA 區塊，但 `promptPrefix` 仍把 LoRA 的觸發詞接進正向 | 兩者一致，選「看得到的才送出」：自訂流程不接觸發詞（`ai/image/comfyProfile.ts`）；畫面上寫一句「自訂流程沒有 LoRA 這幾塊：LoRA 串在你的工作流程裡，觸發詞寫進固定前綴；之前填的會留著，換回內建模式才用」。`ComfyPanel.vue` |
| ④-a 預處理的 token 記進用量帳 | `images.onUsage` 只被「其他」的合計用，沒有進 AI 工坊的用量 | 引擎 `ImageUsage` 多帶 `outcome`（每次請求的 attempts、狀態）；store 新 `images.onUsage(fn)`；`stores/workshop.ts` 聽它，用 `usageRecordsOf` 一次請求記一筆（任務 image_prompt、storyboard；立繪預處理與紀錄插圖的分鏡都記）。「其他」的合計與記到那一則紀錄照舊 |
| ④-b 生圖佇列的提示「知道了」 | 失敗與留下來的提示只能整批清掉 | 引擎 `clearJob(id)`（只清已結束的）；日誌最後的失敗列、做完的整則留下的提示（例如漏掉的位置）、佇列面板每一列都有「知道了」。`SceneStatus.vue`、`ImageQueuePanel.vue`、`stores/engine.ts` |

## 二、測試

- 新：`engine/tests/shell/0ip-i-image-replace.test.ts`（一、③-6、④）、`ui/tests/image/0ip-i-image-ui.test.ts`（其餘）。
- 改了既有測試：`engine/tests/shell/M7-image-core.test.ts`、`ui/tests/image/M7-ui-image-b.test.ts`（兩句原因句多了「到設定…」，`toBe` 改 `toContain`）、`ui/tests/image/0ek-u-image-ui.test.ts`（「接得上」改「已填，未測連線」）、`ui/tests/fix/0gz-0gj-0gg-ui.test.ts`（用途列的名字在 `ROUTE_ROWS`，原本就紅，改成比對資料）。

## 三、不變式（待編號）

A. 重新分段換掉舊圖
1. （3311）重新分段（自動或手動）換掉舊插圖時，舊圖在新圖第一次存好之後才刪；生圖失敗或取消時舊圖還在，重試畫好才換掉；手動分段沒有要重畫的位置時，沒勾的舊圖直接刪。測試：`engine/tests/shell/0ip-i-image-replace.test.ts`。

B. 放大與工作台
2. （3312）放大的圖與進階工作台都放在最上層（Teleport 到 body），放大比自由行動列與 toast 還高；放大開著時 Esc 只關放大、不開遊戲選單；工作台開著時 Esc 只收工作台。測試：`ui/tests/image/0ip-i-image-ui.test.ts`（原始碼檢查）。
3. （3313）版本的「›」在最後一版、「‹」在第一版標 aria-disabled（全站規則：按鈕不用 disabled 屬性，UI-FIX-1）、灰掉、按了不動。測試：同上（畫面渲染）。
4. （3314）只預處理的結果可以「用這個送出」或帶進正向欄；重新分鏡與只預處理進行中，按鈕寫進行中並灰掉。測試：同上。
5. （3315）不能微調時留一個灰掉的「微調」並寫原因；紀錄插圖的微調照插圖那一條路由判斷。測試：同上（畫面渲染）。

C. 設定頁與訊息
6. （3316）用途與服務一列只說「已填，未測連線」，不打勾、不說接得上；連不到本機服務時先說服務有沒有開、網址與埠，再說 CORS；圖存放的說明不寫 IndexedDB、不說圖一定不進存檔、不提「進階模式」。測試：同上。
7. （3317）失敗句在一組多張時前面寫第幾張；沒有來源的原因句指向「設定 → 生圖來源」；佇列的微調、進階列由鍵認出是誰的圖。測試：同上；`engine/tests/shell/M7-image-core.test.ts`。
8. （3318）日誌最後與佇列面板的失敗、提示都有「知道了」，引擎只清已結束的工作。測試：`0ip-i-image-ui.test.ts`、`0ip-i-image-replace.test.ts`。

D. 提示詞與檔名
9. （3319）給立繪預處理讀的 Required tags 不含中日韓字元（物品名留在 gear 欄）；AI 全關的規則組退路照舊寫名字。測試：`0ip-i-image-replace.test.ts`；`engine/tests/shell/0g3-image-tags.test.ts` 不變。
10. （3320）下載的圖檔名是「名字-立繪（或插圖）-版本.副檔名」，存檔是「cyberpunkpink-第 N 天.json」；`<a>` 放進頁面再點、網址留 30 秒。測試：`0ip-i-image-ui.test.ts`。
11. （3321）自訂流程不接 LoRA 觸發詞（只剩固定前綴），畫面上寫明；內建模式照舊。測試：同上。

E. 用量帳
12. （3322）立繪預處理與紀錄插圖分鏡的每次請求記進 AI 工坊用量帳（任務名 image_prompt、storyboard），「其他」的合計與記到那一則紀錄照舊。測試：`0ip-i-image-ui.test.ts`、`0ip-i-image-replace.test.ts`。

## 四、待決定與觀察

1. **舊圖什麼時候刪**：做成「第一張新圖存好」就刪整批舊圖。一次畫 3 張、第 1 張成功第 2、3 張失敗時，舊圖已經沒了，新圖只有 1 張（失敗的可以重試）。要改成「整批都畫完才刪」也行，但畫得慢時日誌裡新舊並列的時間會比較長。目前選前者（玩家按「換掉」就是要新的）。
2. **「接得上」沒有真的測**：引擎沒有測連線的能力（ComfyUI 的「讀取清單」才連線）。要真的測要引擎給一個 `ping(source)`，是新能力，先沒做。
3. **雙人插圖沒有微調的真正原因沒重現**：引擎對人數沒有限制，推測是那一則走成人路由、成人服務不支援圖生圖。現在會寫原因；如果驗證時還是「兩個人才沒有」，請附那一則的路由與服務設定。
4. 用量帳的來源名與模型：預處理用的是文字模型來源，名字照 AI 設定的來源對；找不到時顯示「服務商/模型」。
