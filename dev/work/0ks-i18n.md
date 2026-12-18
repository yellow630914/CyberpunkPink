# 工單 0ks：介面繁簡轉換（照 ElondiaRPG 的模組套過來；使用者 2026-12-18）

負責：cpp-ui。排序：0km 收尾之後、測試加速之前（使用者：「放到測試前面」）。不 commit、不 stash。

## 參考
ElondiaRPG（唯讀 clone 在 `/home/user/yellow630914/elondiarpg`）：
- 規格：`docs/I18N.md`（整份照它的設計走）。
- 介面轉換：`src/i18n/uiScript.ts`（OpenCC 逐字轉、`UI_TERMS` 小用語表、MutationObserver、切回繁體還原、不轉的元素、`<html lang>` 與字型）；測試 `src/__tests__/uiScript.spec.ts`。
- 「鍊」先分辨：`src/engine/chainChar.ts`；測試 `src/__tests__/chainChar.spec.ts`。
- 提示詞：`src/narrator/script.ts`（`toOutputScript`：輸出簡體時整份逐字轉；輸出繁體時只轉世界書區塊，cn2t 延遲載入）。
- 名字比對與搜尋繁簡不分：`src/engine/script.ts`（`canonicalName`、`textHas`）。
- 設定：`src/stores/settings.ts` 的 `uiLanguage`、`language`（AI 的輸出語言）。
- 依賴：`opencc-js`（Elondia 用 ^1.4.2；新增到 ui/package.json，鎖定版本）。

## 要做的（照現成系統對應，不照搬檔名）
1. 設定：介面語言（繁／簡）與 AI 的輸出語言，兩個分開；存在這台機器的偏好（`ui/src/stores/settings.ts`），舊設定讀進來預設繁體。
2. 介面顯示時轉換（範圍與不轉的地方照 I18N.md 第 2、3 節；輸入框、`<pre>`、AI 正文標 `data-no-convert` 不轉）；語言切換的入口放在現有設定畫面，手機版也要點得到。
3. `UI_TERMS`：只收介面用語；新增前用本專案的 `engine/packs/base/pack.json` 與世界書全文掃過，確認不會改到名字與故事（「設定」維持「设定」）。
4. 「鍊」：本專案資料若有當鏈子用的「鍊」，照 chainChar 的規則先分辨。
5. 提示詞：找本專案組提示詞的地方（`ui/src/ai`），照 4.4 節：輸出簡體整份逐字轉；輸出繁體只轉世界書區塊（若本專案世界書本來是繁體，這一步就不用）。AI 回傳寫進存檔的照原樣存。
6. AI 回傳的物品、能力等名稱和資料比對時繁簡不分（找本專案比對名字的地方，若沒有就略過並回報）；搜尋框繁簡不分。
7. 資料、存檔、匯出的檔案一律維持繁體。

## 限制
- 最高準則：不因審核處理玩家匯入的東西（玩家匯入的內容只做顯示轉換，不改、不擋）。
- `ui/src/stores/engine.ts` 盡量不改；非改不可時只動必要的幾行並在回報說明（目前沒有別的單在改它）。
- 不改引擎核心。

## 驗收
- 移植並改寫 Elondia 的兩個測試成 `ui/tests/i18n/`；加上提示詞轉換、設定預設值與舊設定讀入的測試。
- `cd ui && npx vue-tsc --noEmit`、新測試與受影響的既有 UI 測試（只跑相關的）、`python3 tools/docs/check.py` 0 個問題。
- 文件：在 docs 適當處（UI 或 AI 相關系統文件）加一節繁簡轉換，寫明做法與不轉的地方。
