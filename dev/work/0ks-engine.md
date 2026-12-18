# 工單 0ks-engine：繁簡轉換的引擎那一半（接續 0ks）

負責：cpp-architect。不 commit、不 stash；`ui/src/stores/engine.ts` 若要改只動必要幾行（目前沒有別的單在改）。

0ks 介面端已完成（`ui/src/i18n/`，見 docs/art/UI.md 1.1 節「繁簡轉換」、ElondiaRPG `/home/user/yellow630914/elondiarpg/docs/I18N.md` 4.4 節）。剩下在引擎裡的三件：
1. **AI 回傳的名稱比對繁簡不分**：判定回傳的物品、能力名稱，以及商店特別商品的目錄名稱，和資料比對時，原文對不上就逐字轉簡體再比一次，相同就換成資料裡的寫法（照 Elondia `canonicalName`；UI 的 `ui/src/i18n/script.ts` 已有實作與測試）。引擎不能 import ui；照分層規則決定放哪裡（例如引擎開一個可注入的名稱正規化掛點，UI 在設定輸出簡體時注入），不要讓引擎直接依賴 opencc。
2. **引擎裡的搜尋繁簡不分**：世界編輯器 ⌘K（`searchWorld`）與任務設計師找人（`designerPeopleGroups`）用同一個注入的比對函式（`textHas`）。
3. **工坊的提示詞預覽**顯示實際送出的內容：輸出簡體時預覽也套 `toOutputRequest`（UI 層即可就放 UI 層）。

驗收：對應的引擎與 UI 測試；tsc、vue-tsc、`python3 tools/docs/check.py` 0 個問題；只跑相關測試。新不變式寫在 `dev/invariants.md` 最末「（待編號）」。
