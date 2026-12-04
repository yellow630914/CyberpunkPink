# M7-post-readers

- 交給：cpp-feature
- 目標：讀閒話的兩個地方。事件效果 `rumor` 沒寫字時，挑一則傳到那一區的閒話當那一行的字。和 NPC 聊天成功（今天第一次）時，可能多聽到一則傳聞。
- 規格出處：dev/adr/0026 第八節；NPC_SYSTEM 6.1 節；EVENTS 2.4 節（`rumor` 那一列）；不變式 1556、1557。
- 相依：M7-post-core 的程式那一半（`buzzList`、`buzzView`、`buzz` 效果）。可以和 M7-post-media 平行（改的檔不重疊）。不必等 M7-post-social。
  - `engine/data/schemas/` 底下的檔等 M7-data-params-2 提交之後再改：那張工單正在改那裡的每一張表。程式與規則表的 JSON 可以先做。
- 可以改的路徑：
  - `engine/src/features/director/rumor.ts`（`clamp` 補字；檔頭的「暫定佔位」說明改成現在的做法）
  - `engine/data/schemas/params/effect/rumor.json`（只改 help：`text` 沒寫時從閒話挑、`district` 現在會用）
  - `engine/src/features/npcs/interact.ts`（`DEFAULT_INTERACT_RULES.chat.rumor_pct`、`interactRuleProblems` 的範圍檢查、`tableEffects` 的 `npc_chat`）
  - `engine/data/rules/npc_interact_rules.json`（`chat` 加 `"rumor_pct": 50`；資料要等於預設：`tests/data/M2-data-rules.test.ts` 驗）
  - `engine/data/schemas/npc_interact_rule.json`（`chat` 的欄位表加 `rumor_pct`：整數、0～100、label「聊天聽到傳聞的機會」、help「成功時有幾成機會多聽到一則閒話（大成功一定有；暫定，使用者 2026-12-04）」；最後一個完整的 example 也加上；`tests/data/schemas.test.ts` 要照舊過）
  - 做完把 `engine/tests/pending/M7-post-readers.test.ts` 搬到 `engine/tests/features/M7-post-readers.test.ts`（import 的相對路徑不變）
- 可以用的介面：核心的 `buzzList(state, q)`、`buzzView(k, state, q)`、`tagsAllowed(state.rules, tags)`、`hash32(...parts)`；`k.effects.has('rumor')`；npcs 自己的 `doneToday`、`interactRules`。

## 要做的

### 1. `rumor` 挑閒話的字（`director/rumor.ts`）

在效果定義加 `clamp(e, ctx)`：

- `e.text` 已經有（事件、AI 寫的，或前一層的 clamp 填過的）→ 原樣回傳。`clamp` 每一層（builtin、cap、floor）都會被叫到，只能在第一次填。
- 否則：
  - `district = e.district ?? ctx.state.location.district ?? null`。
  - 候選 = `buzzView(k, ctx.state, { district })`（已經略過內容篩選關掉的；排序照核心）。`district` 是 null 時只有全城的。
  - 候選是空的 → 原樣回傳（那一行照舊是「聽到一則傳聞。」）。
  - 否則挑 `候選[(hash32(ctx.state.rng.seed, 'rumor', ctx.state.counters[RUMOR_HEARD] ?? 0) >>> 0) % 候選.length]`（種子在 `state.rng.seed`；`hash32` 回傳有正負的 32 位元整數，先 `>>> 0` 再取餘，否則會挑到負的位置），回傳 `{ ...e, text: 那一則的 text }`。
- `ctx.state` 是這一批的工作中狀態：同一批第二筆 `rumor` 看得到第一筆加過的計數器，所以兩筆會挑不同的位置。
- 不提醒（`notes` 不加）；`toChanges`、`describe`、`validate` 不改。
- 回傳的效果不加 `district` 這一欄（沒寫的就不寫）。

### 2. 聊天聽到一則傳聞（`npcs/interact.ts`）

- `DEFAULT_INTERACT_RULES.chat` 加 `rumor_pct: 50`（型別 `InteractRules` 跟著加）。
- `interactRuleProblems`：形狀照舊檢查之外，`chat.rumor_pct` 寫了而不是 0～100 的整數時多一則問題（例：「npc_interact_rule.chat.rumor_pct 要是 0～100 的整數」）。
- `tableEffects` 的 `case 'npc_chat'`：原本那一筆親密度照舊，之後再看：
  - 全部成立才可能有：`ok`（大成功或成功）；`!doneToday(state, n.id).includes('chat')`（今天第一次）；`k.effects.has('rumor')`；`buzzList(state, { here: true }).some((b) => tagsAllowed(state.rules, b.tags))`（有閒話傳到主角所在的這一區）。
  - 大成功 → 一定有；成功 → `(hash32(state.rng.seed, 'chat_rumor', n.id, state.time.day) >>> 0) % 100 < rules.chat.rumor_pct`。
  - 有的話多一筆 `{ kind: 'rumor' }`（不寫 text，字由第 1 項在套用時挑）。
- 這一筆只有字，不動任何數字。AI 開著或關著都一樣（AI 判讀的聊天也走這張表）。

## 不可以做的事

- 不改 `engine/src/core/**`、別的功能的檔。
- 不 import 別的功能；director 與 npcs 只用核心的閒話查詢。
- 不讓閒話變成線索、不推進系列、不算「得知」（SERIES 5.3 節）。
- 不加過濾：候選只照現有的內容篩選（`tagsAllowed`），不另外挑字。

## 驗收測試

- `engine/tests/pending/M7-post-readers.test.ts` 全過。跑法：`cd engine && npx vitest run --config vitest.pending.config.ts M7-post-readers`。
- 另跑：`npx tsc --noEmit`；`npx vitest run tests/data/M2-data-rules.test.ts tests/data/schemas.test.ts tests/data/M7-data-params.test.ts tests/features/M2-npc-interact.test.ts tests/features/M7-event-effects.test.ts`；分層檢查 `npx vitest run tests/core/layers.test.ts`。

## 完成時回報

改了哪些檔、測試結果；`rumor_pct` 50 在實機上聽起來會不會太頻繁（數字暫定）；ADR 0026 沒寫到而先定的細節。
