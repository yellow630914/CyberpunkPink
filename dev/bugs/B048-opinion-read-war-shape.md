# B048：`readWar` 只看「是不是物件」，形狀不對的輿論戰（缺 topic 或 topic 不是物件）讓 `opinionView` 與 `k.activity.active` 丟例外
- 發現者：cpp-tester-whitebox（M5 收尾的白箱：`M5-ext-corrupt`：把每個功能的 ext 鍵與底下每一層鍵換成壞值再呼叫所有讀取函式與畫面資料）
- 嚴重度：錯誤（但要手改存檔或舊版存檔才碰得到；碰到的時候整局打不開：活動表丟例外，所有入口都跟著丟）
- 規格出處：dev/invariants.md 第 6 條（讀進來的存檔就要能玩，形狀不對的當沒有）；`features/opinion/model.ts` 的 `readWar` 註解「沒有、或形狀不對回 null」；其他功能（M4 的 `M4-ext-corrupt.whitebox.test.ts`、M5 其餘七個功能）都容得下壞形狀。
- 實際行為：`readWar`（`engine/src/features/opinion/model.ts` 約 932 行）只檢查 `raw.war` 是物件（`isRecord`），然後補上缺的選填欄位就回傳。
  1. `ext.opinion.war = {}`（或 `{ a: 1 }`、`{ id: 'x' }`）：`opinionView` 丟 `Cannot read properties of undefined (reading 'doujin')`。
  2. `ext.opinion.war.topic = null`（原本有一場戰役）：`k.activity.active(state)`、`Game.blockOf`、`mediaView`、`channelView`、`listings` 等所有會問活動的入口都丟 `Cannot read properties of null (reading 'name')`——一場壞掉的戰役讓整局的畫面都打不開；`topic` 是 `'x'`、`-1`、`[]`、`{}` 時 `opinionView` 丟例外。
  3. 其餘子鍵（foe、cells、voice、desk……）換成壞值時，沒有任何讀取丟例外；會丟的只有「war 缺 topic、topic 不是物件」這兩類（共 22 個壞值組合）。
- 重現：`engine/tests/whitebox/fixtures/B048-opinion-read-war-shape.json`；會失敗的測試：`engine/tests/whitebox/B048-opinion-read-war-shape.test.ts`（`it.fails`）。`M5-ext-corrupt.whitebox.test.ts` 的 `KNOWN` 把這一條擋在外面，修好之後清掉。
- 可能的位置（只寫推測，不改）：`readWar` 回傳前用 `warProblems(raw.war)`（同檔已經有，開局與變更都在用）檢查，有問題回 null（等於這一場戰役沒有了：活動結束、快照還在）；或至少檢查 `topic`、`foe`、`cells`、`desk` 是物件／陣列。
- 狀態：開著。
