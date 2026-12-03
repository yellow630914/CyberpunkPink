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
