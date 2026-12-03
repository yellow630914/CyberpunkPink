# M6-director-seams

- 交給：cpp-feature（sonnet）
- 目標：事件導演補三處接縫：(1) 事件內文的 `feed`／`later` 在結算時換成效果；(2) 效果 `event_seed`（`later` 與 NPC 日子「長出一件事件」用）；(3) 掛點 `director.pool`（別的功能交給導演的合成候選；任務線的 `bond` 開頭用）。
- 規格出處：DATA 第 4 節（`feed`、`later` 的欄位與「玩家實際走過才排」）；EVENTS 2.4 節、3.1～3.3 節；NPC_SYSTEM 9.2 節（`spawn`）；dev/adr/0021 第五節「director 補的」、W34、W42、W44。
- 可以改的路徑：`engine/src/features/director/`（`body.ts`、`run.ts`、`model.ts`、`flow.ts`、`index.ts`；新檔 `seed.ts`、`pool.ts`）、`engine/tests/features/M6-director-seams.test.ts`（新）、`tests/features/M2-fix-bugs.test.ts`（B022 清單補 `event_seed`）、dev/invariants.md（1010～1017）。
- 可以用的介面：director 既有的 `runPasses`、`eligibleEvents`、`resolveBody`、`outcomeList`、事件視窗的結算；`k.effects`（`has`、`register`）；`declare module '../../core'` 宣告掛點；固定亂數（存檔種子＋事件 id＋那一筆的序號）。
- 不可以做的事：不改核心；不 import later、quest；沒有人註冊 `feed`／`later` 時行為和現在逐位元組一樣；共同的規定見 dev/work/M6-plan.md。

## 要做的

1. **`feed`／`later` 換成效果**：事件的選項、結果（`outcomes` 的每一組）與事件本身可以寫 `feed: [...]`、`later: [...]`（DATA 第 4 節）。事件視窗結算那一刻（玩家實際走過、結果結算），把這一份結果要排的 `feed`／`later` 各換成一筆效果 `{ kind: 'feed', ... }`／`{ kind: 'later', ... }` 接在結果的效果後面；`$a`／`$b`、地名的代號在這時換成實際的 id（W44）；`k.effects.has('feed' | 'later')` 是 false 時略過。不擋的通知事件（`event.notice`）同一條。格式的載入檢查：有人註冊那個效果時問它的 `validate`，沒有就只查是陣列。
2. **效果 `event_seed { id, p? }`**（`ai: false`；W42）：`p` 照固定亂數擲（沒寫是 1）；中了把事件 id 記進導演的狀態 `seeded[]`（`{ id, since }`）；那件事件下一次它的觸發點出現時**直接放行**：略過範圍的機率與冷卻、每回合的上限，`requires`、`where`、`when` 與內容篩選照查；放行一次就從 `seeded` 拿掉。一直沒有觸發的不過期（存檔裡留著）。
3. **掛點 `director.pool`**（director 宣告）：`{ state, scope, point } → EventLike[] | void`；`EventLike = { id, scope, triggers, weight, requires?, where?, when?, tags?, notice: 效果[] }`（`id` 要以 `<功能>:` 開頭，不能和事件的 id 撞）。`runPasses` 在挑候選時把回答併進去，照同一條流程過篩選、權重、冷卻（`repeat_days` 不寫就沒有冷卻）；被挑中的照不擋的通知處理（效果當場結算、一份 `event.notice`）。沒有人回答時候選與現在逐位元組一樣。
4. 對外：`seededOf(state)`。

## 驗收條件（`engine/tests/features/M6-director-seams.test.ts`）

- 事件的結果寫 `feed`、`later`：有人註冊那兩個效果（測試的替身）時結算的報告多兩筆效果、`$a` 換成實際的 id；選了沒寫的那一支不排；沒觸發、被篩掉的事件不排；沒人註冊時報告和現在一樣。
- `event_seed`：`p: 1` 之後那件事件在下一次觸發時不擲範圍的機率就出現、只一次；`requires` 不成立時不出現但留著；`p: 0.3` 照固定亂數（種子固定、測得到中與不中）；AI 的來源整批驗證不過。
- `director.pool`：替身回一筆合成候選，`bond` 觸發時進候選、權重照寫、被挑中後效果結算；`requires` 不成立不進；沒有人回答時和現在一樣。
- director 既有的全部測試原樣過；`npx tsc --noEmit` 0 錯。

## 依賴

無（第八步；和 M6-mech-skills 同時做）。

## 完成時回報

改了哪些檔、測試結果、`feed`／`later` 寫在事件的哪幾個位置收得到（選項、結果、事件本身）、EVENTS 2.4 要補的效果列。

## 做完了（cpp-feature，2026-12-03）

- **改的檔**（`engine/src/features/director/`）：新檔 `seams.ts`（feed／later 換成效果、代號替換、格式檢查）、`seed.ts`（效果 `event_seed`）、`pool.ts`（掛點 `director.pool` 與 `EventLike`）；改 `body.ts`（選項與事件多 `feed`／`later` 欄位、格式檢查、結果組裡的 feed／later 沒人註冊就略過）、`model.ts`（`DirectorState.seeded?`、`seededOf`、`eligibleEvents` 多選填 `extra`、通知事件的 `feed`／`later` 格式）、`run.ts`（`chooseOption` 結算時接 feed／later、收尾與換段以套用之後的導演狀態為底）、`flow.ts`（長出來的事件放行、合成候選併進候選、通知的 `event_seed` 併進最後一筆 ext）、`index.ts`（註冊效果、匯出）。測試：新 `engine/tests/features/M6-director-seams.test.ts`（35 項）；`engine/tests/features/M2-fix-bugs.test.ts` 的 B022 清單補 `event_seed`；`dev/invariants.md` 補 1010～1017。沒有動核心、沒有 import later 或 quest。
- **測試結果**：`M6-director-seams`（35）、`M2-director`、`M2-event-run`、`M2-fix-bugs` 全過（167）；分層檢查 `tests/core/layers.test.ts` 過；`tests/smoke/invariants-doc.test.ts` 只剩「編號連續」一項紅（M6 各工單保留號段，M6-smoke 重編，已知）。`npx tsc --noEmit`：director 與我的測試 0 錯；目前只有 `src/features/npcs/life.ts`、`lifeRows.ts`（M6-npc-life 進行中）的 5 條錯，不是這一張的。
- **`feed`／`later` 寫在哪裡收得到**：(1) 選項 `option.feed`／`option.later`（選了就排，不分成功程度）；(2) 結果的某一組（`outcomes.<組>` 的陣列）裡直接放 `{ kind: 'feed' | 'later', ... }`（只在那一組成立時排；沒人註冊那個效果就略過，載入也不擋）；(3) 事件本身 `event.feed`／`event.later`（事件收尾時排一次，多段中間那一段不排；「我要做別的」收尾不排；不擋的通知事件放行時也排）。順序：那一組結果的效果 → 選項的 feed → later → 事件本身的 feed → later。DATA 寫的 `feed`／`later` 是陣列，每一筆各換成一個效果。
- **EVENTS 2.4 要補的效果列**：`event_seed { id, p?, seq? }`——讓資料裡的一件事件「長出來」：照 `p`（沒寫 1，固定亂數）擲，中了那件事件下一次它的觸發點出現時直接放行（略過範圍的機率、冷卻與通知的每回合上限；`requires`、`where`、`when`、內容篩選照查），放行一次就拿掉；`ai: false`；沒有白話。另補一列掛點 `director.pool`（EVENTS 第 3 節導演）：別的功能交給導演的合成候選。
- **遇到的規格問題／我的讀法（請總指揮或使用者確認）**：
  1. 「略過每回合的上限」：通知照辦（不受 `per_turn.notices` 管）；擋住型的事件仍只開一個事件視窗（`per_turn.blocking` 是 0 或 1，規則表驗證就是這樣），有別的活動進行中、或這一回合已經放過一件擋住型時留在 `seeded` 等下一次，不另外延後。範圍每天的上限（`daily_cap`）也略過；城裡每天的擋住型上限（`city_daily_blocking`）與 `repeat_days` 照查。
  2. 「那一筆的序號」：效果本身沒有序號，用 `state.seq.report`；同一份報告裡要對同一件事件擲好幾次的呼叫者（later 一次跨多天生效）請在效果多帶選填的 `seq`（整數，例如 later 那一筆的 `seq`）錯開亂數——這是我加的選填欄位，M6-later 要用請照這個寫。
  3. 「地名的代號」：DATA 說 `text` 可以用地名的代號，但設計書沒寫代號的清單，也沒說由誰換；我只換 `$a`／`$b`／`$pc`（整個字串＝id、夾在句子裡＝名字），地名代號原樣留給 later 到時處理。要在導演這邊換的話要先定代號表。
  4. 合成候選的 `id` 一定帶冒號，資料裡的事件 id 不允許冒號，所以「不能和事件的 id 撞」天然成立；仍然查一次。`EventLike` 我多收了選填的 `text`、`repeat_days`、`category`、`adult`（工單的格式是子集）。
  5. 通知裡的 `event_seed` 要併進這一回合最後那一筆 ext（否則每則通知各寫一份整份的導演 ext 會互相蓋掉）；`event_seed` 的白話是空字串，`counters` 同樣，所以導演結算（事件視窗與通知）把空白話濾掉，這是對既有行為唯一的細微改變（以前 `counters` 的空白話會讓報告的 summary 多一個「。」）。
