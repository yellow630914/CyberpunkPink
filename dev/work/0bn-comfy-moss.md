# 0bn 生圖：ComfyUI 的 MOSS-Image 適配（照抄 ElondiaRPG）（cpp-ui）

使用者原話（2026-12-09）：「Elondia現在有特別對comfyui moss生圖做適配，我希望你也照抄一個過來」

來源：ElondiaRPG（yellow630914/ElondiaRPG，公開；唯讀 clone 在 /home/user/yellow630914/elondiarpg，commit 46794da）
- `src/narrator/mossLayout.ts`（相對版面：AI 寫每個框佔畫面的百分比；程式換算成 MOSS 要的中心原點、像素、[y1,x1,y2,x2]；修正 AI 給錯的框；高解析第二遍重算）
- `src/narrator/comfy.ts`：`ComfyMode` 多 `moss`、`mossDefaults`、`MOSS_PROFILES`／`applyMossProfile`、`buildMoss`（UNETLoader → LoraLoaderModelOnly ×N →（ModelSamplingAuraFlow）→（SkipLayerGuidanceDiTSimple）→ KSampler；CLIPLoader type moss_image、EmptyFlux2LatentImage、VAELoader）、匯入工作流程時辨認 MOSS（moss_image 或 EmptyFlux2LatentImage）
- `src/components/ComfySettings.vue`、`ImagePromptSettings.vue`（設定介面與「MOSS 版面」提示詞寫法）、`src/narrator/imageInfo.ts`／`sceneInfo.ts`（給 AI 寫版面的指示）
- 規格：`docs/PORTRAITS.md` 第 5.1 節與 119～187 行；測試 `src/__tests__/moss.spec.ts`

CyberpunkPink 對應：`ui/src/ai/image/comfy.ts`、`comfyImport.ts`、`comfyProfile.ts`、`comfyInfo.ts`、`components/image/ComfyPanel.vue`，規格在 docs 的生圖相關章節（ImageSourceEditor、生圖佇列）。
要做：照 Elondia 的做法移植 MOSS 模式（版面換算、工作流程組裝、匯入辨認、設定組合、AI 寫版面的提示詞），名詞與介面照本專案；附 moss 的單元測試；規格同步。
