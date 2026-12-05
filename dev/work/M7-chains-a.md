# M7-chains-a（B4 的功能那一半：把報告接到 AI_TASKS 第 3 節的鏈；寫的人 cpp-architect，2026-12-05）

- 交給：cpp-feature（sonnet）。
- 目標：十個功能各加幾行登記，讓自己的報告走對的任務鏈；四個功能回答「算關係要看誰」。
  - 路由：`k.chainRoutes.route({ action, chain, owner })`（第一節的表）。
  - 算關係的人選：回答掛點 `relate.cast`（第二節）。
- 規格出處（只讀這幾節）：
  - dev/adr/0029 第一、二、三節（路由表、`relate.cast`、12 條草稿鏈各有哪幾步）。
  - AI_TASKS 3.2、3.3、3.4、3.11、3.12、3.13、3.17、3.18、3.21 節（只看步驟表，知道哪一條寫不寫正文、算不算關係）。
  - dev/work/M7-chains.md 第二節（23 節的盤點）。
- 開工條件：無。和 M7-netrun-ext 不重疊（netrun、netcombat、deck、hack 都不在這一張）。開工前 `git status` 看一下要改的檔有沒有別人未提交的修改；有就停下來回報。
- 驗收測試：`engine/tests/pending/M7-chains-a.test.ts`（7 條，不變式 1766～1768）。
  - 開工時搬到 `engine/tests/features/M7-chains-a.test.ts`（import 的相對路徑不變），必須全部通過。
  - 跑法：`cd engine && npx vitest run tests/features/M7-chains-a.test.ts`；再跑每一個改到的功能自己的測試（`ls engine/tests/features | grep -iE "world|transit|trade|rest|director|opinion|fixer|commission|live|work"`）與 `npx tsc --noEmit -p .`。不跑整套。
- 可以改的路徑：
  - `engine/src/features/{world,transit,trade,rest,director,opinion,fixer,commission,live,work}/index.ts`（install 裡加登記）；要寫回答的函式時，放在那個功能自己的新檔 `chains.ts`。
  - 上面十個功能自己的測試（只改因為「走了別的鏈」而變的斷言，見第三節）。
  - `dev/invariants.md`（只改 1766～1768 那幾列的「哪裡驗」路徑）。
- 可以用的介面（都從 `'../../core'` import）：
  - `k.chainRoutes.route({ action, chain, owner, when? })`；`ChainRoute`、`ChainRouteAt`。
  - `k.hooks.on('relate.cast', OWNER, (q: RelateCastQuery) => string[] | undefined)`；`RelateCastQuery` 是 `{ state, action, draft?, input? }`。
- 不可以做的事：
  - 不改核心與外殼（`engine/src/core/`、`engine/src/shell/`）；覺得少了什麼，停下來回報。
  - 不 import 別的 L6 功能（director 讀自己的 `openEventOf`、commission 讀自己的 `readRun`、work 讀自己的 `jobEntry`，都在自己的資料夾裡）。
  - 不改報告的 action 名字、不改草稿的內容；不改資料（`engine/data/`）。
  - `relate.cast` 與 `when` 的函式不改狀態、不改草稿（嚴格模式會丟錯）；同一份輸入回同一個答案。
  - 不檢查字的內容；不動 `ui/`。

## 一、路由（不變式 1766、1768）

每個功能在自己的 install 裡登記（owner 都是自己的 OWNER）。前綴寫 `'xxx.*'`；完整的優先於前綴。

| 功能 | action | chain | 說明（AI_TASKS） |
|---|---|---|---|
| world | `world.*` | `move` | 3.2：只有走進新的區、街區或設施的那一份寫正文（外殼看草稿裡最後一筆 location 變更判斷，功能不用做什麼） |
| transit | `transit.*` | `move` | 3.2 搭車 |
| trade | `trade.*` | `trade` | 3.3；設定 `trade_text` 關掉時不寫 |
| rest | `rest.breath` | `rest_short` | 3.4 喘口氣：不寫正文、不算一樓 |
| rest | `rest.sleep` | `rest_long` | 3.4 睡一覺 |
| director | `event.choose` | `event` | 3.12（戰敗的後半、俘虜也是事件的選項） |
| opinion | `opinion.*` | `pr_round` | 3.11 的每一步：不寫正文、不算一樓 |
| opinion | `opinion.end` | `pr_end` | 3.11 戰役結束：算關係、寫正文 |
| opinion | `opinion.concede`、`opinion.bribe`、`opinion.accept`、`opinion.outsource` | `pr_end`，寫 `when` | 這幾種只有「這一份收掉戰役」（走 `closeDraft` 的那一份）才是結束；`when(state, draft)` 自己判斷（例：草稿的變更把戰役的狀態清掉、或 timeline 有 `opinion.after`／結算那一拍）。回 false 就落回 `opinion.*` 的 pr_round |
| fixer | `fixer.accept` | `commission_accept` | 3.17：鏈上不寫正文；正文只由散文槽 `commission_pitch` 寫一次（修掉「寫兩次」） |
| commission | `commission.*` | `gig_stage` | 3.18 的階段 |
| commission | `commission.finish`、`commission.failed` | `gig_end` | 3.18 副本結束：算關係、寫正文（gig） |
| commission | `commission.breathe` | `rest_short` | 階段之間的喘口氣 |
| live | `live.end` | `stream_end` | 3.21 收播（broadcast）。開播（`live.go`、`live.start`）不登記，照舊 |
| work | `work.shift` | `work_shift` | 3.13：算關係、寫正文（判定照舊由程式，見 dev/work/M7-chains.md 題 1） |

沒列的（`event.open`、`live.go`、`defeat.accept`、`work.promote`、`fixer.hire`……）不登記，照舊走 narrated。

## 二、`relate.cast` 的回答（不變式 1767）

只回角色 id 的陣列，不是自己的報告回 `undefined`。外殼會去重、只留 role 是 npc 的、最多 8 位，並且接在草稿的 actor、party 後面；所以 party 裡已經有的人不用再回。

- **director**：`q.action === 'event.choose'`，或 `q.input` 有值（事件進行中的「我要做別的」）：讀 `openEventOf(q.state)`，有開著的事件就回 `Object.values(open.cast)`，去掉臨時角色（`state.actors[id]?.ext?.event_temp === true` 的）。沒有開著的事件不回答。
- **opinion**：`q.action` 走 pr_end 的那幾種（第一節）：讀這一場的戰役（`readWar(q.state)`），對手 `w.foe.id` 是狀態裡的角色（`q.state.actors[w.foe.id]`）就回 `[w.foe.id]`；不是就不回答（大多數對手是內容裡的一筆，不是角色）。
- **commission**：`q.action` 是 `commission.finish` 或 `commission.failed`：讀 `readRun(q.state)`，回 `run.aux?.log` 每一筆的 `people` 接起來（去掉主角）。沒有副本、沒有輔助面的紀錄不回答。
- **work**：`q.action === 'work.shift'` 而且有 `q.draft`：在 `q.draft.timeline` 找 `tag === 'work.shift'` 的那一拍，讀 `data.job`，查 `jobEntry(k, id)?.employer`；雇主是狀態裡的角色就回 `[employer]`。帶去的夥伴已經在草稿的 party 裡，不用回。

## 三、會變的既有測試

路由接上之後，這幾種報告不再走 narrated。AI 關著時套用的草稿逐位元組相同（不變式 1753），只有下面幾件事會變；既有測試斷言到它們時，照新的規則改斷言，在回報裡列出改了哪幾條：

- 報告的任務鏈紀錄（`chain` 變更的 `detail.chain`、`r.run.template.chain`）是新的鏈的 id。
- 喘口氣、輿論戰的每一步、同一個街區裡的移動、`commission.breathe`：不算新的一樓（`state.seq.floor` 不加；報告併進上一樓）。
- AI 開著（假的服務商）時：上面那幾種不發寫正文的請求；fixer.accept 不發 `narrate` 的 `new`（只有散文槽 `commission_pitch` 的那一次）；event、pr_end、gig_end、work_shift 在有人選時多一次 `relate` 請求；交易在 `trade_text: false` 時不發寫正文。
- `ui/tests/` 裡斷言到這些的不歸你改：跑 `cd ui && npx vitest run tests/<相關的檔>` 看哪幾條紅，列在回報裡交給 cpp-ui（dev/work/M7-chains-ui.md 第三項）。

## 四、暫定（寫在程式註解裡，回報時列出）

- opinion 的 `when` 怎麼判斷「這一份收掉戰役」。
- commission 的人選只算輔助面去過的人（不含委託人：`employer` 是勢力的 id）。
- director 不回臨時角色。

## 完成時回報

- 改了哪些檔；每個功能登記了哪幾條路由、`relate.cast` 回什麼。
- 驗收測試搬到哪裡、幾條通過；每個功能自己的測試跑了哪些、改了哪幾條斷言（為什麼）。
- `ui/tests/` 紅了哪幾條（給 cpp-ui）。
- 第四節的暫定各怎麼做的。
