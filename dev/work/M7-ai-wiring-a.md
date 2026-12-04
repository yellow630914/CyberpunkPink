# M7-ai-wiring-a（B3 的功能那一半・事件、戰敗、委託；寫的人 cpp-architect，2026-12-04）

- 交給：cpp-feature（sonnet）。
- 目標：
  - 事件的開頭由 AI 改寫（director 的散文槽 `event_open`）。
  - 戰敗的前半段由 AI 寫（defeat 的散文槽 `defeat_cliffhanger`）；戰敗事件自己的開頭不再改寫。
  - 中間人的開場（fixer 的散文槽 `commission_pitch`）。
  - 委託的內容（fixer 的讀表 `commission_gen`；接案時帶 `gen`）。
  - 注入配方的資料種類 `commission`（fixer：手上的委託）。
- 規格出處（只讀這幾節）：
  - AI_TASKS 3.12（第 2 步）、3.14（前半第 2 步）、3.17（第 2、4 步）、4.3 節。
  - PROMPTS 3.2（注入配方的表）、5.2（模式的表）、5.7 節（commission_gen）。
  - dev/adr/0027 第一、三、七節。
  - dev/work/M7-ai-wiring.md 第四節（共同的規則）。
- 開工條件：
  - 第一、二節（director、defeat）現在可以做。
  - 第三～五節（fixer）現在也可以做：M7-economy-gaps（B10）已經提交（fa1488e），它改的 `fixer/board.ts`、`fixer/gen.ts` 以提交後的版本為準。開工前 `git status` 確認 `engine/src/features/fixer/` 沒有別人未提交的修改。
- 驗收測試：`engine/tests/pending/M7-ai-wiring-a.test.ts`（18 條，不變式 1623～1627）。
  - 開工時搬到 `engine/tests/features/M7-ai-wiring-a.test.ts`（import 的相對路徑不變），必須全部通過。
  - 跑法：`cd engine && npx vitest run tests/features/M7-ai-wiring-a.test.ts`；再跑 director、defeat、fixer 自己的測試（`npx vitest run tests/features/<檔>`，用 `ls engine/tests/features | grep -i "director\|event\|defeat\|fixer\|commission"` 找）與 `npx tsc --noEmit -p .`。不跑整套。
- 可以改的路徑：
  - `engine/src/features/director/`（`run.ts` 的 `startEvent` 與 `eventActivity`；新檔 `ai.ts`；`index.ts` 登記）
  - `engine/src/features/defeat/`（`flow.ts` 的 `tryLaunch`、`openPending`；`index.ts` 登記與放行）
  - `engine/src/features/fixer/`（`board.ts` 的 `accept`、`AcceptOpts`；`model.ts` 的 `Job`；新檔 `ai.ts`；`index.ts` 登記）
  - 上面這些功能自己的測試；`dev/invariants.md`（只改 1623～1627 那幾列的「哪裡驗」路徑）。
- 可以用的介面（都從 `'../../core'` import）：
  - `reportProse(spec)`、`ReportProseSpec`、`REPORT_SELF`、`k.texts.define`。
  - `FormDef`、`FormFields`、`FormOut`、`k.forms.define`、`k.forms.check(def, state, ctx, raw)`（回 `{ out, problems }`）。
  - `PromptDataDef`、`k.prompts.data.define`。
  - `k.activity.allow(kind, prefix, owner)`（放行；defeat 的 `index.ts` 約 93～128 行有現成的寫法）。
- 不可以做的事：
  - 不改核心（`engine/src/core`）與外殼（`engine/src/shell`）。核心這一半已經做好，見 dev/work/M7-ai-wiring.md 第一節；覺得核心少了什麼，停下來回報。
  - 不 import 別的 L6 功能（director、defeat、fixer 之間也不行；defeat 只經 launch 的 setup 告訴 director）。
  - 不改報酬、付法、詞條、未知、委託的結構：AI 只寫字（標題、簡報、階段的名字與說明）。
  - 不加詞表、不檢查字的內容；AI 交回來的只經 `k.forms.check` 驗格式與範圍。
  - 不動 `ui/`、`engine/data/`。

## 一、事件的開頭：director 的散文槽 event_open（不變式 1623）

1. 新檔 `director/ai.ts`，匯出 `registerDirectorAi(k)`，在 director 的 `install` 裡呼叫：
   ```ts
   k.texts.define(reportProse({
     id: 'event_open', owner: 'director', mode: 'event_open', max: 600,
     describe: '事件的開頭：把模板寫的開頭寫成一段，停在選項之前，不替主角選。',
     context: (state, report) => …,
   }))
   ```
   - owner 是 `'director'`（`director/model.ts` 的 `OWNER`）。`startEvent` 與事件視窗屬於 `eventRunFeature`（owner `event_run`），散文槽仍然由 `directorFeature` 登記。
2. `context(state, report)`：
   - `report.action !== 'event.open'` 回 null。
   - `開頭`：`report.outcome.summary`（就是模板的開頭與第一階段的字）。
   - `登場的人`：那一份 timeline 裡 `tag === 'event.open'` 那一拍的 `data.cast`（`Record<角色, actor id>`），照它的順序換成 `state.actors[id]?.name`，查不到的跳過。一個都沒有時**不帶這個鍵**。
   - 回 `{ 開頭, 登場的人? }`。
   - 成人路由：`reportProse` 預設照報告自己的 `adult`（`event.open` 已經會帶 `adult: true`），不必另寫。
3. `run.ts` 的 `startEvent`：回傳的 `event.open` 草稿多一個 `texts: [{ slot: 'event_open', ref: REPORT_SELF }]`。
   - 例外：`setup.ai_open === false` 時不帶（戰敗事件用，見第二節）。
   - 不改摘要、時間軸、變更；refuse 的那幾條不帶。
4. 事件視窗的活動 `eventActivity`（`run.ts` 約 589 行）的 `allow` 陣列加 `'commit:text.fill'`。
   - 原因：散文槽的字回來時事件視窗還開著；沒放行，寫回會被擋（探針 text.drop blocked）。text.fill 不能動數字（外殼前後比對），放行安全。戰鬥、戰敗本來就放行它。
5. AI 關著：照樣宣告 texts（外殼記 text.skip off，不發請求）；那一份沒有正文，畫面顯示摘要。

## 二、戰敗的前半段：defeat 的散文槽 defeat_cliffhanger（不變式 1626）

1. 在 defeat 的 `install` 登記：
   ```ts
   k.texts.define(reportProse({
     id: 'defeat_cliffhanger', owner: 'defeat', mode: 'defeat_cliffhanger', max: 600,
     describe: '戰敗的前半：照模板的開頭寫到對方動手之前，停在那裡。',
     context: (state, report) => (report.action === 'defeat.pending' ? { 開頭: report.outcome.summary } : null),
   }))
   ```
2. `flow.ts` 的 `openPending`：`defeat.pending` 草稿多一個 `texts: [{ slot: 'defeat_cliffhanger', ref: REPORT_SELF }]`。
   - 戰鬥打輸（`afterBattleEnd`）與入口（entry.ts 也用 `openPending`）兩條都會帶到；確認 entry 那條也有。
3. `flow.ts` 的 `tryLaunch`：`setup` 多 `ai_open: false`，變成 `{ inline, version, ai_open: false }`。
   - 這樣戰敗事件的 `event.open` 不再宣告 `event_open`：戰敗的開頭已經由 `defeat_cliffhanger` 寫了，不寫兩次。
4. 放行：
   - 戰敗事件 always 的時候事件視窗會跟著開，第一節第 4 步已經放行。
   - defeat 自己的入口活動（`entry.ts` 的 `entryActivity`）也放行：在 `index.ts` 約 98 行旁邊加 `k.activity.allow(ENTRY_ACTIVITY, 'commit:text.fill', OWNER)`。
5. AI 關著：照樣宣告，不寫；`narration.results`（結果那幾行）永遠不動。

## 三、中間人的開場：fixer 的散文槽 commission_pitch（不變式 1624）

1. 新檔 `fixer/ai.ts`，匯出 `registerFixerAi(k)`，在 fixer 的 `install` 裡呼叫。第三～五節都寫在這個檔。
2. 散文槽：
   ```ts
   k.texts.define(reportProse({
     id: 'commission_pitch', owner: 'fixer', mode: 'pitch', max: 400,
     describe: '中間人的開場：用中間人的口吻把這件委託交給主角。委託的內容照「委託」「簡報」寫，不加新的條件與數字。',
     context: (state, report) => …,
   }))
   ```
3. `context(state, report)`：
   - `report.action !== 'fixer.accept'` 回 null。
   - 從 `report.changes` 找 `op === 'fixer.take'` 的那一筆，取 `job.id`。
   - 用 `jobsOf(state)` 找這件委託，要 `status === 'active'`。找不到（已經放棄、做完）回 null。外殼會記 text.skip gone 或 text.drop，不寫。
   - 回 `{ 中間人: 名字, 委託: job.title, 簡報: job.brief }`。
     - `名字` 和 `board()` 的 `name` 一樣：`fixerEntry(k, job.fixer).name ?? job.fixer`。
     - 用接案之後的 title、brief：帶了 gen 的話就是 AI 寫的。
4. `board.ts` 的 `accept`：草稿多一個 `texts: [{ slot: 'commission_pitch', ref: REPORT_SELF }]`。

## 四、委託的內容：fixer 的讀表 commission_gen（不變式 1625）

1. 登記（`k.forms.define`）：
   - `id: 'commission_gen'`、`owner: 'fixer'`、`name: '委託的內容'`、`group: 'pr'`、`size: 'M'`、`submit: 'submit_commission'`。
   - `describe`：`'你替中間人把一件委託寫成玩家看得到的樣子：標題、簡報、每一段的名字與一句說明。委託的種類、階段、報酬與未知都已經定好，你只寫字。'`
   - `rules`（框架的程式退路；預設資料可以蓋）：
     1. 段數和順序照 <skeleton>；
     2. 簡報只寫中間人知道、肯說的，未知的部分不寫破；
     3. 照 <fixer> 的口吻；
     4. 數字（報酬、人數、時間）不寫進字裡，由畫面顯示。
   - **沒有 `apply`**：只能讀。
   - `fallback`：一律回 `null`（AI 不可用時照模板接）。
2. `ctx` 是 `{ fixer: string, offer: string }`。先寫一個純函式 `rowOf(k, state, ctx)`：
   - 取 `board(k, state, ctx.fixer).offers.find((r) => r.id === ctx.offer)`。
   - `ctx` 的欄不是字串、`board` 丟錯（查不到這位中間人）、找不到這一列：都回 `undefined`。
3. `fields(state, ctx)`：`n` 是那一列的 `offer.commission.stages.length`；找不到時 `n = 1`（不丟錯）。
   ```ts
   {
     title:  { type: 'text', name: '標題', max: 24 },
     brief:  { type: 'text', name: '簡報', max: 300 },
     stages: { type: 'rows', name: '各階段', min: n, max: n, of: {
       name: { type: 'text', name: '這一段的名字', max: 16 },
       line: { type: 'text', name: '這一段的一句說明', max: 60 },
     } },
   }
   ```
4. `input(state, ctx)`：找不到那一列回 `null`。找得到時回：
   - `sections`（照這個順序）：
     - `['skeleton', JSON]`：`{ 階段數: n, 階段: [{ 名字, 面 }], 勢力, 區, 未知幾項 }`。
       - `名字` 是 `s.name ?? ''`；`面` 是 `Object.keys(s.faces)`。
       - `勢力`、`區` 是 `commission.target_faction`、`commission.district`，沒寫是 null。
       - `未知幾項` 是 `offer.unknowns.length`。**不放未知的內容**：玩家還沒看到。
     - `['fixer', 一段字]`：`中間人：<名字>\n門路：<kinds 用「、」接>`。名字同第三節。
     - `['template', 一段字]`：`標題：<offer.title>\n簡報：<offer.brief>\n階段：<各段 name 用「→」接，沒有名字寫「第 i 段」>`。
   - `who`：`[fixerEntry.npc]`，只在 `state.actors` 有這個人時放；沒有就是 `[]`。
5. `AcceptOpts` 多 `gen?: unknown`。`accept` 裡，組 `job` 之前：
   1. `opts.gen` 是 `undefined` 或 `null`：照模板，和現在逐位元組相同。
   2. 否則 `const c = k.forms.check(k.forms.get('commission_gen')!, state, { fixer: row.fixer, offer: o.id }, opts.gen)`。
      - `c.problems.length > 0`：照模板接，**不丟錯**。不另外寫報告，畫面本來就會顯示模板的字。
   3. 通過時用 `c.out`：
      - `job.title = out.title`；`job.brief = out.brief`。
      - `job.commission.stages[i].name = out.stages[i].name`：用 clone 過的 commission，不改 offer。
      - `job.stage_lines = out.stages.map((s) => s.line)`。
   4. 結果那一行與摘要用新的標題：`接了「${job.title}」…`。
   5. 其餘全部照舊：報酬、付法、抽成、未知、詞條、`extra`、交涉。
   - `Job` 型別多 `stage_lines?: string[]`（各階段的一句說明，AI 寫的；沒有是模板）。
   - 如果 `fixer.take` 變更的驗證擋到新欄位，照型別放行。
6. 事件開出來的指名委託（`start_commission`，`push.ts`）：也在桌上，接的時候一樣可以帶 gen。這一張**不必**另外接。
   - `push.ts` 開頭的註解「AI 那一半的 commission_gen 之後再接」改成「接案時帶 gen（M7-ai-wiring-a）」。

## 五、注入配方的資料種類 commission（不變式 1627）

```ts
k.prompts.data.define({
  id: 'commission', owner: 'fixer', name: '手上的委託',
  rows: (state) => …,
})
```

- 只算進行中的委託（`status === 'active'`），最近接的在前（`seq` 大的在前）。
- 一件一行：`「<title>」 中間人：<名字>；<n> 段：<各段名字用「→」接>`。
  - 出發過（`departed`）的接「；已經出發」。
  - 有 `stage_lines` 的，後面接「；」與第一段的說明。
- 沒有就是 `[]`。純函式。

## 六、暫定（寫在程式註解裡，回報時列出）

- AI 只換標題、簡報、階段的名字與一句說明；報酬、未知、詞條仍是程式生成（dev/adr/0027 第七節）。
- `commission_pitch` 不帶勢力、地點；要的話之後加進 context。
- `defeat_cliffhanger` 的 `<report>` 只有 `開頭`。結果那幾行不給 AI，免得 AI 寫到結果。

## 完成時回報

- 改了哪些檔；`engine/tests/features/M7-ai-wiring-a.test.ts` 與 director、defeat、fixer 自己的測試各幾條通過；tsc 結果。
- 紅燈（有的話）：哪一條、疑似原因。
- dev/invariants.md 1623～1627 的「哪裡驗」改成 `engine/tests/features/M7-ai-wiring-a.test.ts`。
- 要架構師或介面接的事；照規格做不下去、停下來的地方。
