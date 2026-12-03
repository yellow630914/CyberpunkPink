# M6-partner-work

- 交給：cpp-feature（sonnet）
- 目標：帶夥伴一起打工（使用者 2026-12-02 第 13 點；設計書沒有，照 0021 W55 的暫定讀法，**派工前總指揮確認使用者對「要使用者先定的事」第 2 題的裁決**）；有制服的打工夥伴也換制服（使用者 2026-12-03）；確認三份成人打工的第三階段條件寫得出來。
- 規格出處：DOWNTIME 4.1、4.1a、4.1c、4.2 節；NPC_SYSTEM 10.0 節（隊伍與同行）；EVENTS 3.1 節（觸發點 `work`）；dev/work/M5-closeout-notes.md「## M6」第 3 點；dev/adr/0021 第九節、W55、W92。
- 可以改的路徑：`engine/src/features/work/`（`shift.ts`、`model.ts`、`view.ts`、`index.ts`）、`engine/tests/features/M6-partner-work.test.ts`（新）、dev/invariants.md（1072～1077）。
- 可以用的介面：work 既有的 `shift`、`shiftBlock`、`checkPlan`、`wageOf`、`jobView`、觸發點 `work`；核心 `busyBy` 與 `actor.condition` 的 `by`／`note`；`meterOf`（`affinity`）、條件 `in_roster`、`in_party`、`npc_here`；M6-dress 的效果 `dress`／`undress`（`actor` 是夥伴）；`tagsAllowed`；`rollCheck`。
- 不可以做的事：不改核心；不改 director（觸發點的 `where.with` 讓事件讀，cast 怎麼用寫進回報）；不改派工（`away`）；不寫成人事件的內容；共同的規定見 dev/work/M6-plan.md。

## 要做的

1. **入口**：`shift` 的輸入多選填 `with: <npc id>`。條件一條一個原因：他在名冊上、在隊上或和主角同一處（`in_party` 或 `npc_here`）；沒有在忙（`busyBy`；原因用它的 `note`）；同意（W55：親密度 ≥ `work_rule.partner_affinity`（40），而且那份工作那一階段的 `tags` 沒被他的資料 `refuse_tags` 擋——沒寫就不擋；原因「（名字）不想做這份工作。」）；那份工作他符合（工作的條件用他的身分問：性別、`need`；有寫 `uniform.mode: 'own'` 的照 `wearing { actor }` 問他）。
2. **一班**：他自己擲一次（他的屬性與基本功、同一個 DC），錢照他的成功程度另算一份（時薪 × 時數 × 階段倍率 × 成功程度）**給他**（不進主角的帳；用 `actor.ext` 的變更記他這一週一起打工拿了多少，或回報要誰記）；主角的那一份不變。那一班他 `busy`（`by: 'work'`、`note: '一起打工'`，到這一班結束）。親密度每天第一班 +1（`affinity` 效果）。
3. **制服**：`uniform.mode: 'issue'` 的打工對夥伴也發 `dress { actor: 夥伴, id: 'work:<打工>:<夥伴>' }`，結束時一起 `undress`（照 M6-dress 第 6 項的「這一班結束」）。
4. **觸發點**：`work` 的 `where` 多 `with: <npc id>`（事件可以把他當 `$b`：寫進回報，director 的 cast 要不要讀它由總指揮決定，這一張不改 director）。
5. **畫面的資料**：`jobView` 多 `partners: Array<{ id, name, ok: boolean, reason?: string }>`（這一份工作現在可以帶誰）。
6. **三份成人打工**（DOWNTIME 4.1a 末、2026-12-03 裁決；內容不匯入）：用測試資料寫露露餐館、墳場表演場、藍月汽車旅館的第三階段 `need.extra`（蜂巢豔名 25 **或** 風格「畫報系」；鏽帶豔名 30 **或** 星旗好感 20；傾向「窺視」**或** 野薔薇好感 20），確認 `any` 的條件寫得出來、升階照算。寫不出來的回報（例：風格條件的 id）。

## 驗收條件（`engine/tests/features/M6-partner-work.test.ts`）

- 帶喬一起上 8 小時：兩人各擲、各拿各的錢；主角的錢和不帶時一樣；喬那一班在忙（別處派不出去，原因「喬已經在一起打工忙了。」）；親密度當天第一班 +1、第二班不加。
- 親密度 39 灰掉、40 可以；`refuse_tags` 擋；不在名冊、不在身邊、在忙各自灰掉。
- `issue` 制服：兩人都換上、班結束兩人都換回。
- `work` 觸發點的 `where.with`。
- 三份打工的第三階段條件（`any`）各自成立與不成立。
- 不帶人時 `work.shift` 的報告和現在逐位元組一樣（拿 `M2-work` 的測試當對照）。
- `npx tsc --noEmit` 0 錯；work 既有的測試全過。

## 依賴

M6-dress（夥伴換制服；同一個資料夾 `features/work`，依序）。

## 完成時回報

改了哪些檔、測試結果、夥伴的錢記在哪、director 的 cast 要不要讀 `where.with`、DOWNTIME 4.1 要補的一小節（第 2 題裁決之後）。
