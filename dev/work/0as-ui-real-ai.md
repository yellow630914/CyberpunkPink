# 0as：真 AI 操作介面找到的 U25～U33

出處：測試 session 報告 `dev/reports/0s-ui-2026-12-09.md`（分支 claude/0s-real-ai）。只改 ui/，不改 engine/。

## 根因與處理

| 編號 | 根因 | 處理 |
|---|---|---|
| U28（嚴重） | `run()` 先把 busy 設成真，再呼叫引擎；引擎在同步段就換了新的一條鏈（`lastRun`），畫面卻要等 120 毫秒的計時才換任務鏈列的步驟複本。busy 引起的重畫拿「上一條鏈的步驟 id」去問新鏈的 `stepName`、`stepActions`，引擎找不到那一步丟例外，ChainBar 的渲染中斷，Vue 的樹留下沒掛好的子節點，之後每次更新都是 `reading 'emitsOptions'`，卸載時是 `reading 'type'`。AI 關時任務鏈列預設不展開、不會被問，所以沒有。 | `stores/engine.ts`：`run()` 在 `f()` 的同步段之後馬上 `refreshSteps()`；`stepName`、`stepActions` 查不到不丟例外（名字退回 id、按鈕都不能按）。ChainBar 名字退回自己的小表。 |
| U33 | SDK 1.17.0 對 `apiKey` 一律送 `Authorization: Bearer <key>`（瀏覽器與 Node 一樣，見 node_modules/@anthropic-ai/sdk/client.js 的 `apiKeyAuth`）；我們傳的是 `apiKey`。Anthropic 的 API 金鑰要走 `x-api-key`。 | `anthropicClientOptions`：金鑰明確放 `defaultHeaders['x-api-key']`、`Authorization` 設 null；`dangerouslyAllowBrowser` 照舊帶瀏覽器直連標頭。401 的文字改成「金鑰錯誤或沒有權限（也可能是帳單有問題）」。 |
| U31 | 任務鏈列一條鏈每一步一顆；故障那一則被前面的渲染錯誤拖累，判定卡也沒捲到。 | ChainBar 只放現在卡住的一步（出錯、其次進行中、其次最後一步），其餘收進「其他 N 步」；判定卡停在半路時捲進畫面並隔 300 毫秒再確認一次。 |
| U27 | 判定卡的思考 `<details open>`。 | 拿掉 open；寫作中的思考本來就收著。 |
| U25 | 判定那一步完成前，引擎給的骰子框（總值、DC、成功程度）是程式先算的草稿。 | 判定卡在判定那一步（judge、judge_by_rules）還沒完成時只顯示骰面與「暫定」。 |
| U30 | 重寫要指令，按鈕看不出來；框被截。 | 沒填指令時重寫按鈕灰掉並寫原因；工具列的框加寬、提示字縮短。 |
| U29 | 見報告：沒有查出根因，疑似引擎狀態（location 與格子地圖）在事件開著時不一致。 | 未修，交回。 |
| U32 | 畫面沒收到結束不是主因，多半是引擎對該步驟的重試與等待；畫面沒有任何提示。 | 判定卡顯示「已等 N 秒」，超過 20 秒加說明，取消鈕一直在。 |
| U26 | 摘要是引擎接的句子（`outcome.summary`），句子已帶句號又接一次，轉折與傳聞同一句。 | 介面只整理顯示（`tidySummary`：連續句號收成一個、某句是另一句的後半只留一次）；來源在引擎，交回。 |

## 測試
`ui/tests/ai/0as-ui-real-ai.test.ts`（U28 換鏈、U31 任務鏈列、U27／U25 判定卡、U26 摘要）、`ui/tests/ai/U33-anthropic-key-header.test.ts`（攔 fetch 看標頭、401 文字、不含金鑰）。不變式：(待編號)。
