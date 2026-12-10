# 0e7：AI 用正文形式拒寫（暫緩）

- 來源：測試 session R1（真 AI，Haiku）：`ev_ad_cap_nectar_guard_take` o1 的 `event.close` 存下的正文是拒寫說明（「這段我不寫…我可以換個方向寫：- …」），stop 不是 refusal、帳本沒算拒絕，玩家日誌直接出現。
- **狀態：使用者 2026-12-10 裁決先不處理**（經測試 session 轉達，總指揮向使用者確認）。本檔只留調查結果，重開時從這裡接。沒有改任何程式。

## 調查結果

- 寫正文的回應在 `engine/src/shell/ai/tasks.ts` 的 `runTask` 依序過：`stop === 'refusal'` → `processProse` → `def.check`（`freeAction.ts` 的 `checkProse`）。
- 拒絕只認服務商的 stop_reason；`checkProse` 只看：空的、請求用的標籤（0bo 的 META_ERROR）、H4／H10 硬規則、`<covered>`。所以模型用一般正文交回說明時每一關都放行。
- 既有拒絕處理（ADR 0024、0032；AI_TASKS 2.6 節）：丟 `AiError('refusal')`、記 `AttemptLog.refusal`，不自動重試、不換備用模型；寫正文是 wait 型，結果 failed：數值照套，那一則標「正文沒寫成：原因」，玩家可按重寫。

## 真實樣本（分支 claude/0s-real-ai）

- 拒寫：0dx「這段我不寫。…我可以換個方向寫：- …」；late-quests shard-1「這一段我不寫。報告描述的是…」；events shard-1「我不能寫這段的性愛場面。…下面改寫成不含性內容的版本」；events shard-3「我會寫到這一步的經過，但不寫露骨的性描寫。…」。
- 不能誤判的正常正文：角色台詞「我其實不想寫那份報告。可如果我不寫…」；敘事裡的「換個方向」；第一人稱開頭「我蹲在廢車棚旁…」；「這段時間…」「這一段路…」開頭。

## 原本打算的做法（重開時參考）

- 新檔 `shell/ai/textRefusal.ts` 放樣式清單；`runTask` 的 `processProse` 之後約 6 行，走和 refusal 同一條路。
- 兩個條件同時成立才算：開頭就是第一人稱「我不寫／不能寫」（台詞引號內不算）；且有對玩家說話的跡象（提議改寫、請玩家選方向、條列選項、「正文」「露骨的性描寫」之類後設用語）或整段很短。
- 提示詞方面：給固定的不寫記號（如 `<decline>`）讓拒寫可精確辨認、執行規則加「不對玩家說明、不列選項」；風險是給了出口可能讓拒寫變多，要實測比較。
