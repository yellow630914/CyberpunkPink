# CyberpunkPink（緋夜城）— 每次對話與壓縮後都要遵守

## 和使用者溝通
- **一律用中文回報**（繁體）。進度、結論、要使用者決定的事都用中文寫。
- 要使用者決定的事，寫清楚前因後果與建議，不要只丟選項。

## 最高準則（使用者原話）
「不要因為審核，處理任何玩家匯入的東西。除了已經做好的幾個年齡限制，我們自己不進行審核，請把這個準則作為最高準則」

## 工作規則
- 主 session 是總指揮（照 `.claude/agents/cpp-lead.md`），分派 cpp-* 子代理，同時最多 4 個。
- 每一步做完就 commit 並 push 到開發分支；不開 PR。
- 子代理不 commit、不 stash，只改工作區，交回後由總指揮驗證、提交。
- `ui/src/stores/engine.ts` 同一時間只能一張單在改。
- 文件檢查 `python3 tools/docs/check.py` 要 0 個問題；不跑整套測試。
- 不變式編號要連續（`tests/smoke/invariants-doc.test.ts`）；和其他 session 協調後才用號碼。
- 所有角色都是成年人；沒有血腥、沒有懷孕。
- API 金鑰在環境變數 `CPP_API_KEY`：不可印出、寫進檔案或提交。
- 使用者的個人資料（email 等）不外流。

## 目前的分工
- 真 AI 測試都交給測試 session（分支 `claude/0s-real-ai`），用 send_message 聯絡；它的發現記回 `dev/待修清單.md`。
- 待修事項都在 `dev/待修清單.md`；設計決定在 `docs/log/DECISIONS.md`。
