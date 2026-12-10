# 0dr：自己有一段正文的那一則不算「併進上一條」（開場白的錨、建角畫面的固定句；textInfo.merged）

來源：dev/待修清單.md 0dr（0dl 查到錨）；總指揮追加（測試 session 的截圖：AI 開、蜂巢、開場白寫完，紀錄有兩則都標「併進上一條」：錨與建角畫面的固定句）；dev/work/0dl-opening-ui.md；dev/work/0cw-opening-narration.md 第二節第 5 點；決定記在 dev/adr/0095 的「補充（0dr）」。執行：cpp-architect（一行的引擎修正，設計與實作同一張）。不變式：2923。

- 狀態：完成（待總指揮驗收、提交）
- 交給：cpp-architect（外殼 L7 `Game.textInfo`）
- 目標：`status` 是 `written`、`writing`、`missing` 的那一份（自己有一段正文、正在寫、或本來要寫而沒寫成）`textInfo(id).merged` 是 false，畫面不再標「併進上一條」；沒有正文的報告（日常、同一個地方的走動、輿論戰的一步、系統紀錄……）的 `merged` 不變。
- 規格出處：`docs/plan/AI_TASKS.md` 3.24 節（`textInfo` 那一段）、3.25 節「寫回與畫面」；`docs/art/UI.md` 3.2 節（正文的狀態標記、開場白）；dev/adr/0095 第二節與補充
- 可以改的路徑：`engine/src/shell/game.ts`（`TextInfo.merged` 的說明、`textInfo`）、`engine/tests/shell/0dr-opening-anchor-merged.test.ts`（新）、`ui/tests/fix/0dr-opening-anchor-merged.test.ts`（新）、上面兩本設計書對應的那幾句、dev/adr/0095（補充一節）
- 可以用的介面：`Game.textInfo`、`Game.textMissing`、`Report.narration.covers`（`engine/src/core/types/report.ts`）、`OPENING_MODE`（`engine/src/shell/opening.ts`）
- 不可以做的事：不改 `ui/src/`（介面照舊讀 `merged`）；不改 `engine/src/shell/ai/freeAction.ts`（0ds 在改）、`engine/packs`、`tools/import`、`docs/content`、`docs/world`、`dev/invariants.md`、`docs/log/DECISIONS.md`、`dev/待修清單.md`。

## 一、原因

`Game.textInfo` 的 `merged` 是「這一份沒有算新的一樓、併進上一樓」：`merged = !slot || 同一樓已經有更早的鏈`。沒有任務鏈的報告（`!slot`）一律是 true。一般的系統紀錄 `status` 是 `none`，`LogView.marksOf` 遇到 `none` 什麼都不標，所以沒顯示出來。有兩種沒有任務鏈、`status` 卻不是 `none` 的報告：

1. **開場白的錨**（`creation.commit`，截圖的 ②）：0cw 之後 AI 開著時它有正文、正在寫，或記了 `narration.covers` 而沒寫成（`textMissing` 認 `covers`），`status` 是 `written`／`writing`／`missing`。
2. **建角畫面的固定句**（`ui.legacy`，截圖的 ①）：`ui/src/screens/NewGameScreen.vue` 的 `start()` 在建角成功後呼叫 `useGame().addLog({ prose: ['露，24 歲，巨型公寓裡長大的孩子，現在是大人了。故事從蜂巢四號塔的單位開始。'], place: 出身的 home })`。`addLog`（`ui/src/stores/game.ts`）交給 `useEngine().commit`（`ui/src/stores/engine.ts`），提交一份 `kind: 'system'`、`action: 'ui.legacy'`、`location.facility` 是出身的 `home`、`narration.text` 是那一句、沒有任務鏈的報告。
   - 它不是 `game.new`，也不在建角之前：它是 `newGame`（含 setup 的建角、名冊、進門與開場白的請求）之後才提交的，所以不在開場白合成的那幾份裡。
   - `status` 是 `written`：`textInfo` 先看 `narration.text`，有字就是 `written`（所以有插圖與續寫的工具列），輪不到「沒有任務鏈 → `none`」那一句。
   - `merged` 是 true：沒有任務鏈。這一種在 0cw 之前、AI 關時也一樣被標。
   - 同一條路還有收回（`rollback`）時、快照沒有引擎存檔的備用一句「這一段經歷被收回了：……」。

兩者都是自己有一段正文、獨立的一則，標「併進上一條」語意不對。

## 二、改法（dev/adr/0095 補充，選項 (a)）

`engine/src/shell/game.ts` 的 `textInfo`：先算出 `status` 前三個分支的條件，兩處共用：

```ts
const written = !!report.narration?.text
const writing = !written && this.live.get(reportId)?.view.status === 'writing'
const missing = !written && !writing && this.textMissing(reportId)
const merged = !(written || writing || missing) && (!slot || this.state.chains.slice(0, at).some((c) => c.floor === slot.floor))
```

為什麼是這一個：
- 最貼近語意：「併進上一條」說的是這一份的事寫在上一條的正文裡，自己沒有一段；自己有一段正文（或正在寫、本來要寫）的那一份正好相反。條件和 `status` 綁在一起，`merged` 與 `status` 不會再互相矛盾（`written` 又「併進上一條」）。
- 一個條件涵蓋錨的三種狀態（`writing`、`missing` 時還沒有正文，但錨記了 `covers`，`textMissing` 已經認它），不用另外認 `covers`；第一版只認 `covers`，修不到固定句。
- 範圍最小：只有「自己有正文、卻沒有新的一樓」的報告結果會變。`status` 的判斷順序與結果完全沒變。

## 三、檢查過、不受影響的種類（本來就該標的照樣標）

- **沒有正文的任務鏈報告照樓層**（走到 `quiet`、`off` 時前三個條件都是 false，`merged` 與以前相同；`quiet` 判斷裡用到的 `merged` 也相同）：
  - 日常 `daily`（喘口氣、進出家門……；第二次之後併進同一樓，照樣標）。
  - 同一個地方的走動（`move` 的 `writes` 是 false）。
  - 輿論戰的一步（`pr_round`）。
  - 場景沒結束的那幾輪（`scene_round`，沒結束不寫）。
  - AI 關時套用的寫正文鏈（`off`；有寫正文那一步的鏈照樣算新的一樓，本來就是 false）。
- **寫了正文的任務鏈報告**本來就在新的一樓（`ChainRun`：`hasText` 是真才往上加一樓），本來就是 false：
  - 自由行動、`narrated`、事件、睡一覺。
  - 委託的階段與結束、收播、打工、戰鬥結束。
  - 接委託（`floor: true`）。
- **系統紀錄**（`none`，沒有任務鏈也沒有正文：開新遊戲、開局的名冊與配裝、記帳、回退……）：照舊 true，畫面不標。
- **改變的**只有自己有正文、卻沒有新的一樓的報告：
  - 開場白的錨。
  - 帶正文的 `ui.legacy`（建角畫面的固定句、收回的備用一句）。
  - 程式照意圖重寫（`moreText` 的 `rewrite`）而有了正文的日常報告。畫面的工具列只在有正文時出現，平常走不到。

## 四、驗收測試

- `engine/tests/shell/0dr-opening-anchor-merged.test.ts`（12 條；只把 `merged` 那一行換回原本的判斷時紅 8 條）：
  - **正式包、蜂巢出身，錨的四種狀態**：寫好 `{ written, false }`，沒有 `coveredBy`；正在寫 `{ writing, false }`；寫失敗 `{ missing, false }`；寫到一半存檔讀回來 `{ missing, false }`。
  - **正式包，其餘照舊**：其餘每一份的 `merged` 和 AI 關時一樣；併進來的那幾則照舊 true；AI 關時建角 `{ none, true }`。
  - **正式包，任務鏈**：出門、門口那一幕選「接下來」之後，每一份的 `merged` 和 AI 關時一樣；`quest.start` 是 `{ written, false }`；接著喘口氣 `{ quiet, true, daily }`。
  - **最小資料，`ui.legacy`**：帶固定正文是 `{ written, false }`；不帶正文的系統紀錄 `{ none, true }`。
  - **最小資料，記上 `covers`**：三則系統紀錄都是 true，記上之後只有錨變 false；日常記上之後也是 false。
  - **最小資料，本來該標的照舊**：寫正文的一樓 false、日常 `{ quiet, true }`、系統紀錄 `{ none, true }`、AI 關時 `{ off, false }` 與 `{ quiet, true }`。
  - **最小資料，重寫出正文**：日常照意圖重寫出正文後是 `{ written, false, daily }`。
- `ui/tests/fix/0dr-opening-anchor-merged.test.ts`（7 條；同樣換回時紅 6 條）：
  - 錨正在寫、寫好、沒寫成：`merged` false，紀錄裡沒有 `data-text-mark="merged"`。
  - AI 關：錨 `{ none, true }`，不標。
  - 開場白寫好之後照建角畫面的路 `useGame().addLog` 交固定句：`ui.legacy`、`{ written, false }`、畫出那一句但不標；AI 關時也一樣。
  - 喘口氣兩次：第二次 `{ quiet, true, daily }`，整頁只有它一個「併進上一條」。

## 五、另外查到（給總指揮；這張不改 `ui/src`）

建角畫面的固定句（`NewGameScreen.vue` 第 419 行的 `g.addLog`）是引擎還沒有建角報告時留下的舊路徑：
- 0cw 之後 AI 開著時，它和開場白同時出現，內容重疊（出身的一句話、從哪裡開始）。
- 它是「written」，所以有插圖與續寫的工具列。
- 地點寫在 `location.facility`（是出身的 `home` 名字，不是設施 id）。

要不要拿掉（建角那一份的摘要「露的故事從蜂巢開始。」與開場白已經涵蓋）或改成別的，建議另開介面單決定。

## 完成時回報

見總指揮收到的回報（測試結果、改了哪些檔）。
