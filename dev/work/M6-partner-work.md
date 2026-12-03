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

## 做完了（cpp-feature，2026-12-03）

**改的檔**
- `engine/src/features/work/partner.ts`（新）：夥伴的條件 `partnerBlocks`、一班的結算 `partnerShift`、他自己的帳 `readPartner`／`PartnerRecord`（`actor.ext.work`）、`partnersFor`（畫面）、`rosterMembers`、`weekOf`。不 import 別的功能：名冊只問條件 `in_roster`、`npc_here`，親密度只問量表，`refuse_tags` 讀 npc 內容。
- `engine/src/features/work/shift.ts`：`shift`、`shiftBlock` 多最後一個參數 `withId`；`checkPlan` 多選填的 `actor`（預設主角）。不帶人的路徑一個位元組都沒變。
- `engine/src/features/work/uniform.ts`：`issueEffect`／`issueDress` 多選填的夥伴（鎖 id `work:<打工>:<夥伴>`、`actor` 是他）、`partnerUniformBlock`（own）、`partnerGone`、`uniformOff` 多「提早走的夥伴當場換回」。
- `engine/src/features/work/model.ts`：`work_rule` 多 `partner_affinity`（預設 40，−100～100 的整數）。`view.ts`：`jobView.partners`。`index.ts`：匯出與檔頭說明。
- `engine/tests/features/M6-partner-work.test.ts`（新，47 條）、`dev/invariants.md`（1072～1077）。

**測試**：M6-partner-work 47/47；work／gear／roster／contract／away 相關既有 15 檔（M2-work、M2-work.boundary、M4-venues、M4-followups、M5-shop、M6-dress、M5-away、M2-roster、M5-contract-link、M4-contract-holder、M2-fuzzplay／misuse／ext-corrupt／validators 白箱、smoke m2、m4-contract）加 `tests/core/layers.test.ts` 全過；`npx tsc --noEmit` 0 錯。紅燈 2（都不是這張的測試）：`tests/data/M2-data-rules.test.ts` 的 `work_rule`（資料檔 `engine/data/rules` 還沒有 `partner_affinity: 40`，M6-data-rules 補；不在這張的路徑）、`npc_rule`（已知，npc-rel 留的）；`tests/smoke/invariants-doc.test.ts` 的編號連續（已知，M6-smoke 重編）。

**怎麼做、錢記在哪**
- 入口：`shift(k, state, job, hours, mode?, withId?)`、`shiftBlock(…, withId?)`；`jobView.partners` 是名冊上的人各一列 `{ id, name, ok, reason? }`（`reason` 是第一個原因）。
- **夥伴的錢記在他自己身上**：`state.actors[他].ext.work`＝`{ shifts, minutes, day（最近一次加親密度的天）, week, week_earned: { cash, cred }（這一週，週一 06:00 換週）, earned（累計）, last }`；`readPartner`、`partnerWeekEarned` 讀。**不進主角的帳**，報告裡 `cash`／`cred` 的變更只有主角那一筆；他那份在 timeline 的 `work.partner` 拍子（`data: { job, with, hours, degree, amount, pay }`）與 `work.partner_roll`。報告的 `party` 是 `[{ id, name }]`。如果之後要真的把錢發到他的某個帳戶（例如 roster 的週薪、他自己的錢包），讀這個欄位即可，目前沒有任何功能讀它。
- 順序：忙、親密度、他的帳接在主角的錢那一筆後面；他的制服排在主角的制服後面、`time` 前面。
- 亂數：他的 purpose 是 `work/<打工>/<時間>/<班數>/with/<他>`，和主角的不同；`rng` 前進擲的次數。

**director 的 cast 要不要讀 `where.with`（給總指揮）**：建議要。現在事件寫 `where: { with: 'npc_xxx' }` 已經能放行（`matchesWhere` 讀觸發點的 `where`），測試過；但事件的 `cast` 要把他當 `$b` 需要 director 動：`resolveCast`（`features/director/run.ts`）的 `director.cast` 掛點只收 `{ event, role, spec }`，拿不到觸發點的 `where`。最小的做法：開事件時把觸發點的 `where` 帶進 `resolveCast`，多一種 spec（例如 `{ trigger: 'with' }`）由 director 自己回答 `where.with`（在 `state.actors` 才算，不然退回臨時角色），不必經過 npcs。這一張沒有改 director。

**暫定讀法、工單沒寫但做了的**
1. 同意不夠的兩種原因：親密度不到寫「（名）不想去。」（DOWNTIME 4.1d 原文），`refuse_tags` 擋寫「（名）不想做這份工作。」（工單原文）。設計書 4.1d 的「不想去」只有一句，兩個條件各一句比較有用：建議 4.1d 補成兩句。
2. 「那份工作他符合（性別、`need`）」：目前 `job` 內容**沒有**性別或 `need` 這類給人的條件（午夜騎兵還寫明不看性別；`stages[].need` 是主角升階用的），所以沒有東西可問。要的話是 job 多一個 `requires`（條件，問誰就用誰當 `actor`），這張沒有擅自發明；唯一照他問的是 `uniform.own`。
3. `refuse_tags` 讀 npc 內容的選填欄位（字串陣列）；現有的 npcs 內容格式不認得它也不擋（只在欄位出現時才驗新欄位），生成的人沒有內容、當作沒寫。設計書要把它寫進 NPC_SYSTEM／DATA 的 npc 欄位。
4. 階段的題材只看這一班主角在的階段的 `tags`（模式的 `tags` 不看）。
5. 「同一處」＝在隊上（`state.party`）或條件 `npc_here` 成立（npcs 登記，照出沒表）；沒有登記 `in_roster` 的局沒有人可帶。
6. **那一班 busy 到下班**：一班是一次性的時間跳躍（報告的 `time` 變更），報告提交完時間已經在下班那一刻，`busyBy` 是 `until > 現在` 才算忙，所以提交之後「現在」他已經不忙；只有問班中的時間才看得到（測試用 `busyBy(state, 他, 開始 + 60)` 與把狀態時間倒回班中問 away 的 `personBlocks` 驗：「喬已經在一起打工忙了。」）。對玩家實際的效果只有：同一個回合內、時間已經在下班之後才被問的人看不到。這是 busy 的語意與「一班是一個瞬間」的結果，不是 bug；如果要讓下班當下仍擋（例如到下班後一分鐘），要改 `until`＋1，我沒有擅自改。
7. 每天第一班親密度 +1 在**開班那一刻**給（記在 `ext.work.day`）；沒有「班中途離開就不算」的時間點可以退，所以離開不退這 +1。親密度被關係模板的門檻夾住時照 `affinity` 效果的結算。
8. 大失敗的雇主親密度 −3、附帶效果（`perks`、階段的、模式的 `every`）、階段與累計時數都只算主角。夥伴不扣雇主的親密度。
9. 提早走（`partnerGone`）＝不在名冊上、親密度掉到門檻以下、別的功能放了 `busy`（`by` 不是 `work`）。他人不在身邊不算（下班後出沒表會把他帶走）。早走時只換回他那一道鎖，主角的照舊；這一份「換回」是 `report.after` 掛鉤回的 `work.uniform_off`，事件進行中也會發（測試用 `event.` 開頭的行動模擬離隊）。這就是 M6-dress 留 (d) 的處理：鎖跟著角色走，`worklocks` 掃的是全部 `state.actors`，所以離隊、甚至不在名冊上的人身上的 `work:` 鎖一樣會被換回。
10. `own` 制服不符合的原因：「（名）沒有穿著符合的衣服（要穿櫻町系的衣服）。」（括號裡是 `uniform.text` 或條件自己的說明句）。沒有穿著資料（沒有 `ext.gear`）的人 `wearing` 不成立，所以帶不了；`issue` 則照樣換（空的格位可以穿借來的制服）。
11. 工單的「三份成人打工」：用測試資料寫了三份三階段的工作，第三階段 `need.extra` 都是 `{ kind: 'any', of: [...] }`，條件都寫得出來、升階照算（做滿 72 小時、親密度 40、其一成立就問、選升進第三階段並照 ×2.5；都不成立不問）。用到的條件：`fame { key: 區, min }`（lewd）、`style { tag }`（gear）、`favor { key: 勢力, min }`（security 的量表）、`tendency_tag { tag }`（lewd）。**要定的 id**：風格「畫報系」設計書沒有 id，測試暫用 `pictorial`（gear 的風格就是設計圖與飾品 `style.tag` 的字串）；勢力用 `f_star`（星旗）、`f_rose`（野薔薇），傾向用 `tg_voyeur`（窺視），區用 `d_hive`、`d_rust`——匯入時照實際的 id。
12. 小缺口（不擋）：條件 `style` 與 `tendency_tag` 沒有 `describe`，所以 `any` 裡有它們時 `conditions.explain` 出不來整句（`needProgress.extra` 是 boolean，不受影響；畫面要寫「還差什麼」時才會缺）。豔名與好感的有說明句，`any` 會用「，或」接。

**沒做的（DOWNTIME 4.1d 有寫、不在這張的路徑）**：「在自己的店工作也可以帶」與「店長與派工的人不能同時當陪班的人」。前者是 `features/home` 的 `workShift`，後者需要 home 的店長與 away 的派工回答「他在陪班」——現在靠 `busy`（`by: work`）已經擋掉派工與店長（兩邊都問 `busyBy`），但 home 的店內班沒有 `with`。要做的話是 home 一張小單。

**設計書要跟著改（給總指揮當下同步）**：DOWNTIME 4.1d：兩種原因分兩句（不想去／不想做這份工作）、一班的結算記在夥伴自己的 `actor.ext.work`（累計與這一週）、`work_rule.partner_affinity`（預設 40）、報告多 `work.partner` 拍子與 `party`、`where.with`、早走換回的三種情況（離隊、親密度掉到門檻以下、有事）、每天第一班 +1 在開班給、夥伴不扣雇主親密度；NPC_SYSTEM／DATA：npc 選填 `refuse_tags`；DOWNTIME 4.1a 或內容書：三份成人打工第三階段 `any` 的寫法與風格 id（`pictorial` 暫定）、勢力與傾向 id；DOWNTIME 4.1d「性別」一句：目前沒有 job 層的條件可問。
