# M7-image-comfy（第 39 張；cpp-ui；總指揮 2026-12-04）

- 規格：dev/work/M7-plan.md 第 39 列；PROMPTS 10.4（ComfyUI 那一段）；UI 15.4；DATA 第 16 節（`ImageSource.options`）；dev/work/M7-image-providers.md（服務的共用層：`ui/src/ai/image/http.ts`、能力表、佇列怎麼用）。
- 驗收：`ui/tests/pending/M7-image-comfy.test.ts` 全過後搬到 `ui/tests/ai/`。測試全用注入的 `fetch`，不連真的 ComfyUI。
- 最高準則（使用者原話）：「不要因為審核，處理任何玩家匯入的東西。除了已經做好的幾個年齡限制，我們自己不進行審核」。匯入的工作流程、模型名、提示詞原樣用：不做詞表、不做內容檢查。年齡段限制是引擎的（H5），這裡不碰。

## 範圍

1. `ui/src/ai/image/comfyProfile.ts`：設定組的型別與清理、能力表照設定組算、組工作流程圖（Checkpoint、UNet 分開載入、自訂的佔位代換）、設定組的新增／複製／改名／刪除。
2. `ui/src/ai/image/comfyInfo.ts`：讀 `/object_info`（下拉清單）、送出前檢查節點與檔名在不在、400 與執行錯誤翻成白話。
3. `ui/src/ai/image/comfyImport.ts`：從 API 格式的工作流程匯入成設定組（列出略過的節點），或原樣存成自訂流程並自動換上佔位。
4. `ui/src/ai/image/comfy.ts`：`makeComfy(deps)`：`/upload/image` → `/prompt` → `/history/<id>` → `/view`；取消時 `/interrupt` 或從佇列拿掉；`loadComfyInfo`。
5. 設定的「生圖來源」頁：服務選 ComfyUI 時，卡片裡多一塊「ComfyUI 設定組」（`ui/src/components/image/ComfyPanel.vue`）。
6. 登記：`makeImageProviders` 加 `comfyui`；拿掉「下一張工單」的灰字。

## 資料（存在 `ImageSource.options`，只在這台機器；引擎不解讀）

```
options = { profiles: ComfyProfile[]（最多 12 組）, active: 設定組名字 }
ComfyProfile = { name, mode: 'checkpoint'|'unet'|'custom', checkpoint, unet, weightDtype, clip, clip2, clipType, vae,
                 loras: [{ name, strength, on }]（最多 16 條）, hires: { on, scale, steps, denoise, method },
                 defaults: { steps, cfg, sampler, scheduler }, workflow（自訂流程的 JSON 文字，≤ 200000 字）, model（`%model%` 用） }
```

## 規則

- **能力表照設定組算**：Checkpoint 與 UNet 兩種：負面、種子、步數 1～150、cfg 0～30、取樣器與排程（內建清單，加上設定組預設值）、尺寸 64～4096 步進 8、圖生圖與局部重繪都有、成人路由可以、同時 1 張、標籤。自訂流程：負面＝有 `%negative%`；種子＝有 `%seed%`；步數、cfg、取樣器、排程各看 `%steps%`、`%scale%`、`%sampler%`、`%scheduler%`；圖生圖＝有 `%image%`；局部重繪＝有 `%mask%`；尺寸有 `%width%` 與 `%height%` 才是自由的，否則照流程裡寫死的（找得到 EmptyLatentImage 的字面值就是那一種固定尺寸）。
- **佔位**：用在 JSON 裡的字串值（`"%width%"`），也容忍沒加引號。整個值剛好是佔位時換成原本的型別（數字或字串），夾在字串中間時換成文字。`%image%`、`%mask%` 是上傳後的檔名。工作流程要底圖或遮罩但這一張沒有，丟 `bad_request`，說清楚缺什麼。遮罩約定：白色是要重畫的地方。
- **內建兩種模式的圖**：載入模型（Checkpoint，或 UNet＋一或兩個文字編碼器＋VAE）→ LoRA 串（只串開著的）→ 兩個 CLIPTextEncode → 潛空間（文生圖：EmptyLatentImage；圖生圖：LoadImage→ImageScale→VAEEncode；局部重繪再加遮罩的 LoadImage→ImageScale→ImageToMask→SetLatentNoiseMask）→ KSampler（denoise：文生圖 1，圖生圖用強度）→ 高解析修復（只有文生圖：LatentUpscaleBy→第二個 KSampler）→ VAEDecode → PreviewImage（暫存，不留在使用者的 output 資料夾）。
- **送出前檢查**：讀 `/object_info`（30 秒內快取）；工作流程用到的節點類型不在伺服器上，列出來並說明要裝哪種自訂節點；內建模式與自訂流程裡填的檔名（下拉型的欄位）不在伺服器的清單裡，指名是哪個節點哪個欄位。LoadImage 的檔名不查（剛上傳）。讀不到 `/object_info`（非 2xx）就跳過檢查，照送，由 400 的翻譯兜底；連不上才是 network 錯誤。
- **400 的翻譯**：`missing_node_type`、`prompt_no_outputs`、`invalid_prompt`、`prompt_outputs_failed_validation` 與 `node_errors` 裡的 `value_not_in_list`、`required_input_missing`、`return_type_mismatch`、`bad_linked_input`、`value_smaller_than_min`／`value_bigger_than_max`、`exception_during_validation`；其餘照原話附在後面。最多列 5 條。執行時出錯（history 的 `execution_error`）：記憶體不夠有專門一句。
- **取消**：已經在跑就 `/interrupt`、還在排隊就 `/queue` 刪掉，只動自己的 prompt id；失敗不影響取消。
- **種子**：沒給就挑一個 32 位元的新種子（`crypto.getRandomValues`），回報在結果裡。
- **不審核**：提示詞、負面、工作流程、模型名、LoRA 名原樣送；沒有詞表、沒有內容檢查。

## 暫定（回報給使用者）

- 內建模式用 PreviewImage 不用 SaveImage。
- 高解析修復只用在文生圖。
- 遮罩白色＝重畫（引擎沒有定義，跟 NovelAI 一致）。
- 自訂流程有 `%image%` 時，沒有底圖的請求（立繪）會失敗；想兩種都做就存兩個設定組、各選一個來源。
- UNet 模式不處理需要額外節點的模型（例如 Flux 的引導、AuraFlow 的取樣設定）；那種用自訂流程。
- 沒有接 WebSocket 的進度，只回報開始與結束。
