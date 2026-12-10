# 0dl：開場白的介面（紀錄列併進錨、封存的 covers）

來源：dev/work/0cw-opening-narration.md 第六節；dev/adr/0095。執行：cpp-ui。不變式：2915。

- 狀態：完成（待總指揮驗收、提交）
- 改的路徑：`ui/src/components/LogView.vue`、`ui/src/components/LogArchiveRow.vue`、`ui/src/lib/engineView.ts`（封存列）、`ui/tests/fix/0dl-opening-ui.test.ts`（新）。沒有動 `ui/src/stores/engine.ts`、沒有動引擎。

## 做了什麼（元件只編排；判斷全是引擎的）

1. 紀錄列：`textInfo(id).coveredBy` 有值的那一則不畫（摘要、晶片、狀態標記都不畫），也不佔分頁的名額（先過濾再分頁、算「載入更早」）。
   錨的摘要區在自己的摘要後面，照時間順序接上併進來那幾則的摘要（`data-log-covered-summary`，樣式同摘要）；「日誌顯示摘要」關掉、錨有正文時跟自己的摘要一起不畫（正文才是主體）。
2. 錨正在寫：LogView 本來就用 `liveOf(錨 id)` 換正文；其餘幾則引擎已給 `coveredBy`，跟著藏。
3. 錨沒有正文：引擎不給 `coveredBy`，一則一則照舊；錨 `missing` 時 LogLiveText 畫「這一段還沒有正文。」（讀檔後）或「正文沒寫成」（本局失敗）與「重寫」（`rewriteText`，不能的原因 `rewriteBlock`）。AI 關時錨是 `none`，不標。這一段本來就有，沒改。
4. 封存：`archiveRows` 把「有正文的那一則 `covers` 列的幾則」略過，簡述放到錨那一列的 `covered`（LogArchiveRow 畫 `data-archive-covered-summary`）；錨沒有正文時 `covers` 不算。
5. 既有介面測試：跑過 tests/ai、log、fix、flow、creation、formal，沒有因開局多一個 narrate 請求而壞的（用測試自己的 FakeProvider 腳本，`byTask.narrate` 沒給時用預設回覆）。

## 測試

`ui/tests/fix/0dl-opening-ui.test.ts`：錨正在寫（假服務商卡住）、錨寫好、錨沒寫成、AI 關、開局只有一個 narrate 請求（模式 opening）、分頁不佔名額、封存的 covers（純函式與畫面）。

## 回報給 cpp-architect 的

ui/src/lib 的規則搬遷這張單沒有碰（本單沒新增規則）。
