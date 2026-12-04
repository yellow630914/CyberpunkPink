# M7-ts-bodywork（M7-plan 第 42 張；寫的人 cpp-architect，2026-12-04；定稿）

- 交給：**cpp-feature**（sonnet；L）。
- 目標：新的 L6 功能 `features/bodywork`。主角在蜜腺療養院做身體療程（每 7 天一格長一級）、生殖器手術（裝、拆、換），男性主角第一次療程前驗受體。改身體一律經過核心的 `bodyPatch`，性別由核心照表換。
- 規格出處：
  - docs/systems/CHARACTER.md **1.4 節**（整套規則）、1.3 節（查表、「實作的讀法」）、1.2 節（十四欄與私處的值）。
  - docs/systems/DATA.md 第 8 節末「身體療程與生殖器手術」（`bodywork_rule`、`ext.bodywork`、狀況、觸發點）、第 12 節的 `bodywork` 欄位。
  - docs/systems/EVENTS.md 3.1 節的 `body_change`、`bodywork_day`。
  - docs/DECISIONS.md「M7 第四批裁決」Q30～Q38、「性別照身體查表（補 Q35）」。
  - dev/adr/0016 G3（人在活動裡先記著）；dev/adr/0024 D12 與文末「實作補記：M7-ts-core」。
  - 不變式 1588～1590。
- 前置：第 40 張（M7-ts-core，已完成）、**第 41 張（M7-ts-body）完成**。41 讓 creation 回答 `body.of`、`body.patch`，讓 cyberware 回答 `body.block`；沒有它 `bodyPatch` 一律回傳「這個人的身體現在改不了。」。

## 可以改的路徑

- `engine/src/features/bodywork/`（新）：建議 `index.ts`（feature、匯出）、`model.ts`（常數、規則表、讀 ext）、`course.ts`（療程）、`surgery.ts`（手術與受體）、`time.ts`（`time.passed`）、`view.ts`（給畫面的）。檔案怎麼分可以自己決定。
- `engine/src/features/index.ts`：把 `bodyworkFeature` 加進 `FEATURES`（`allFeatures()` 要有它）。
- 測試：`engine/tests/pending/M7-ts-bodywork.test.ts` 做完搬到 `engine/tests/features/M7-ts-bodywork.test.ts`。
- `dev/invariants.md`：1588～1590 的「哪裡驗」改成搬過去的路徑。

## 可以用的介面

- 核心（`../../core`）：
  - 身體：`bodyOf(k, state, who)`、`planBody(sheet, patch)`、`bodyPatch(k, state, who, patch)`、`BODY_UNAVAILABLE`。
  - 欄位表與純函式：`BODY_FIELDS`、`BODY_FIELD_LABELS`、`isBodyField`、`isGradedField`、`bodyIndex`、`bodyValue`、`bodySteps`、`bodyToward`。
  - 器官：`ORGANS`、`isOrgan`、`organKey`。
  - 型別：`BodySheet`、`BodyPatch`。
  - 錢與篩選：`formatAmount`、`contentAllowed(state.rules, tag)`。
  - 時間：`toMinutes`、`dailyCrossings(from, to)`、`MINUTES_PER_DAY`（或 1440）。
  - 其他：`meterOf(k, state, 'favor' | 'hostility', 勢力 id)`、`k.activity.blockOf(state, 'commit:bodywork.grow')`、`ActionBlocked`、`clone`、`isRecord`、`k.content.defineKind`、`k.content.list`／`get`、`k.conditions.test({ kind: 'at_facility', types: [...] }, ctx)`。
- 參考寫法（不要 import，L6 之間不能互相用）：
  - `features/sink/therapy.ts`：`therapyHere` 找腳下的設施種類、報價與草稿同一份、`payPool`、`{ op: 'time', minutes }`。
  - `features/bills/settle.ts`：`time.passed` 的模擬狀態一份一份往下算（`sim = clone(sim); k.changes.applyAll(sim, draft.changes)`）、`last.rewind` 的防呆。
  - `features/arena`：規則表 `defineKind` 加 `validate` 的寫法。

## 不可以做的事

- 不改 `engine/src/core/**`、`features/creation`、`features/cyberware`、`features/npcs`。缺介面就停下來回報。
- 不直接寫 `actor.ext.profile`、不直接改 `actor.gender`：一律經過 `bodyPatch`（性別由核心接）。
- 不 import 其他 L6 功能。
- 不寫手術的過程與血腥（H16）：報告只寫身體的感覺、結果與休養。不用「刀、切開、血、縫合、麻醉、傷口」這幾個詞（測試會掃）。不寫任何幼態的詞（H5）。
- 不寫每日事件的內容與事件範圍（第 43 張的資料）：這一張只發觸發點。
- 不改 `ui/`、`docs/`、`engine/data/`（規則表的資料檔是第 43 張）。
- 不做分期、不退錢（第四批裁決）。不做 NPC 的療程（Q37）。
- 不 commit。

## 常數與匯出（測試會讀，名字照寫）

```ts
export const BODYWORK_RULE_KIND = 'bodywork_rule'
export const BODY_CHANGE_POINT = 'body_change'
export const BODYWORK_DAY_POINT = 'bodywork_day'
// 內部：OWNER = 'bodywork'；ext 的鍵 'bodywork'；狀況 'bodywork_growing'、'bodywork_recovery'
// 報告的 action：bodywork.course、bodywork.grow、bodywork.day、bodywork.stop、bodywork.receptor、bodywork.surgery
export const bodyworkFeature: Feature   // id: 'bodywork'
export function bodyworkHere(k, state): { type: string; name: string } | null
export function readBodywork(state): BodyworkExt        // 主角的 ext.bodywork；沒有是 {}
export function courseQuote(k, state, cells: Array<{ field: string; to: string }>): CourseQuote | string
export function courseDraft(k, state, cells, o?: { pay?: 'cred' | 'cash' }): ReportDraft        // 不成立丟 ActionBlocked
export function stopDraft(k, state): ReportDraft
export function receptorDraft(k, state, o?: { pay?: 'cred' | 'cash' }): ReportDraft
export function surgeryQuote(k, state, plan: SurgeryPlan): SurgeryQuote | string
export function surgeryDraft(k, state, plan: SurgeryPlan, o?: { pay?: 'cred' | 'cash' }): ReportDraft
export function bodyworkView(k, state): BodyworkView
```

型別：

```ts
interface BodyworkExt {
  course?: { start: number; cells: Array<{ field: BodyField; from: string | null; to: string; steps: number }>; grown: number; price: number }
  receptor?: true
}
interface CourseQuote {
  cells: Array<{ field: BodyField; from: string | null; to: string; steps: number; price: number }>
  base: number      // 每格 price 的和
  mult: number      // 折扣（沒有是 1）
  price: number     // Math.floor(base * mult + 1e-9)
  days: number      // 最多那一格的 steps × days_per_step
  minutes: number   // course.minutes
}
interface SurgeryPlan { organs: OrganId[]; private?: Partial<Record<OrganId, { size?: string; shape?: string }>> }
interface SurgeryQuote {
  kind: 'add' | 'remove' | 'swap'; price: number; minutes: number
  organs: OrganId[]                 // 排好的（陰莖在前）
  gender: GenderId                  // 做完的性別（planBody 算的）
  from: 'penis' | 'vulva' | 'both'; to: 'penis' | 'vulva' | 'both'
}
interface BodyworkView {
  here: { type: string; name: string } | null
  course: { cells: Array<{ field; label; from: string | null; now: string | null; to }>; grown: number; nextAt: number; endsAt: number; price: number } | null
  receptorNeeded: boolean           // 這個主角要驗、還沒驗
  surgeryOffered: boolean           // 只看篩選：requires_tags 都開著
  recoveryUntil: number | null      // 術後休養到什麼時候（沒有或已經過了是 null）
}
```

## 規則表 `bodywork_rule`（`k.content.defineKind`，可蓋，owner `bodywork`）

- 樣子照 DATA 第 8 節的樣本（`faction`、`favor`、`refuse_hostility`、`course`、`surgery`、`receptor`）。讀 id `default`。
- 程式裡放一份 `DEFAULT_BODYWORK_RULE`（數字同樣本，`faction: 'nectar'`，`requires_tags: ['intimate_body']`）。沒載入規則表時用它；載入了就整筆照資料（每個欄位都要寫）。第 43 張的資料檔要等於預設，再加上性別流動的標籤。
- `validate`（不合格就載入失敗，測試 `make({ rule: ... })` 要丟錯）：
  - `faction` 是非空字串。
  - `favor.course`、`favor.surgery`、`refuse_hostility` 是 0～100 的整數。
  - `course.max_cells` 是 1～14 的整數；`days_per_step`、`minutes` 是正整數。
  - 價錢都是非負整數。
  - `discounts` 照 `favor` 升序，`mult` 在 0（不含）～1（含）。
  - `surgery.recovery_days`、`minutes` 是正整數；`requires_tags` 是字串陣列。
  - `receptor.genders` 是性別 id 的陣列；`price`、`minutes` 是非負整數。
- 勢力的名字（原因句用）：內容種類 `faction` 的 `short`，沒有就 `name`，再沒有就 id。

## 在哪裡（`bodyworkHere`）

- 照 `therapyHere`：腳下的設施種類（`facility_type`）有 `bodywork` 欄位（物件）而且 `at_facility` 成立，回傳 `{ type: 種類 id, name }`。沒有是 null。
- 療程、受體檢驗、手術都要 `bodyworkHere` 不是 null。**停療程不必**。

## 療程

### 報價 `courseQuote(k, state, cells)` 的檢查順序（第一個不過就回傳那一句）

1. 不在療養院：`這裡沒有做身體療程的地方。`
2. 敵對值 `meterOf(k, state, 'hostility', faction) >= refuse_hostility`：`${勢力}現在不接你的療程。`
3. 好感 `meterOf(k, state, 'favor', faction) < favor.course`：`${勢力}還不願意替你安排療程（好感要 ${favor.course}）。`
4. 已經有療程：`你已經有一個療程在做了，先做完或停掉。`
5. 要驗受體（主角的性別在 `receptor.genders`、還沒驗）：`第一次做療程，要先驗受體。`
6. 格子：
   - 0 格：`至少要選一格。`
   - 多於 `max_cells`：`一次最多改 ${max_cells} 格。`
   - 同一欄兩次：`同一格不能選兩次。`
   - 欄位與值：用核心的句子。欄位不對 `身體沒有「${field}」這一格。`；值不對 `${BODY_FIELD_LABELS[f]}沒有「${to}」這個選項。`。可以用 `planBody(sheet, { body: { [f]: to } })` 拿句子，或照同樣的字自己寫。
   - 已經是那個值（`bodyValue(sheet.body, f, sheet.gender) === to`）：`${BODY_FIELD_LABELS[f]}已經是${to}了。`
7. `bodyOf(k, state, pc)` 是 null：`BODY_UNAVAILABLE`。

- 報價不查錢夠不夠（畫面照樣顯示價錢）；錢在草稿查。
- 每一格：
  - `from` 是**存的值**：`sheet.body[f]`，沒有是 null。
  - `steps = bodySteps(f, from, to, sheet.gender)`。沒存的有級數欄位從預設算，形狀類算 1。
  - `price = steps × (f === 'face_gender' ? price.face_gender : isGradedField(f) ? price.graded : price.shape)`。
- 折扣：`discounts` 裡 `favor <= 現在的好感` 的最後一條的 `mult`；沒有是 1。手術不打折（暫定）。
- 價錢不乘區的物價倍率。

### 開始 `courseDraft`

- 報價不成立丟 `ActionBlocked(原因)`。
- 錢：`payPool`（照 therapy；指定了 `pay` 只看那一池，否則先帳戶再現金）。不夠丟 `錢不夠：療程要 ${formatAmount(price)}，帳戶與現金付不起。`（指定了一池就寫那一池的名字：帳戶／現金）。
- 報告 `kind: 'downtime'`、`action: 'bodywork.course'`。changes 的順序：
  1. 付錢 `{ op: pool, delta: -price }`
  2. `actor.ext` 的 `bodywork`：寫 `course = { start: 現在 + minutes, cells: [{ field, from, to, steps }], grown: 0, price }`，`receptor` 照舊。
  3. `actor.condition` 掛 `bodywork_growing`（`by: 'bodywork'`）。
  4. `{ op: 'time', minutes }`（最後才過時間）。
- 身體這時候還不變。

### 長 `time.passed`（順序 **18**：在 NPC 的日子 16 之後、導演 20 之前）

- 照 bills 的防呆：最後一份報告是 `rewind` 就不做。
- 沒有療程 → 不回傳。
- **G3**：`k.activity.blockOf(state, 'commit:bodywork.grow')` 有原因 → 這一次什麼都不出（不長、不出每日事件）。下一次時間往前走再算。只看「長」這個提交能不能過，任何擋它的活動（委託副本、之後的別種）都算。
- 長幾次：`period = days_per_step × 1440`，`total = max(cells.steps)`，`due = min(total, floor((to − start) / period))`。`grown < due` 的每一次各出一份報告（一次跨 21 天就是三份），用模擬狀態一份一份往下算。每一次：
  - 對每一格：`now = bodyValue(sim 的 sheet.body, f, sheet.gender)`；`now !== to` 的格子新值是 `bodyToward(f, now, to, sheet.gender)`（形狀類直接到 `to`）。
  - `bodyPatch(k, sim, pc, { body: 新值 })`：
    - 回傳字串（有功能在 `body.block` 擋）→ 這一次停下來，不出這一份、也不出後面的，下一次時間往前走再補。
    - 回傳變更 → 報告 `kind: 'system'`、`action: 'bodywork.grow'`，changes 是：
      1. `bodyPatch` 的變更（含核心接的 `actor.gender`）
      2. `ext.bodywork`：`grown + 1`；長完了拿掉 `course`
      3. 長完時 `actor.condition` 拿掉 `bodywork_growing`（`remove: true`）
  - 每一格變了的各帶一個觸發點 `{ point: 'body_change', where: { field, from: now, to: 新值, kind: 'course' } }`。
  - 摘要寫哪幾格長成什麼。最後一份要有「療程做完了」。
  - 所有格子都已經到了（被別的事改過）也算一次 `grown`，只是沒有觸發點。
- **每日事件**：
  - `dailyCrossings(from, to)` 裡，時刻在 `(start, start + total × period)` 之間的。
  - 取最後 3 個（同導演的 `MAX_CATCH_UP`）。
  - 每個一個觸發點 `{ point: 'bodywork_day', where: { day } }`，`day = floor((時刻 − start) / 1440) + 1`。
  - 全部放在**一份** `kind: 'system'`、`action: 'bodywork.day'` 的報告上：沒有 changes，摘要一句（例：「身體療程第 8～10 天。」）。
  - 用的是這一次一開始的療程（同一次裡長完的，結束之後的時刻不算）。被 G3 擋的那一次不出、之後也不補。
  - 順序：長的那幾份在前，每日事件那一份在後。
- 不用亂數；長的時刻只看 `start`。存讀之後一樣。

### 停 `stopDraft`

- 沒有療程：`現在沒有在做的療程。`（`ActionBlocked`）。不必在療養院。
- 報告 `kind: 'downtime'`、`action: 'bodywork.stop'`：拿掉 `course`、拿掉 `bodywork_growing`。**不退錢**，已經長的留著。不花時間。

## 受體檢驗 `receptorDraft`

- 檢查：
  - 在療養院、敵對值、好感（同療程的 1～3）。
  - 主角的性別不在 `receptor.genders`：`不用驗受體。`
  - 已經驗過：`你已經驗過受體了。`
  - 錢：`錢不夠：受體檢驗要 …，帳戶與現金付不起。`
- 報告 `action: 'bodywork.receptor'`：付錢、`ext.bodywork.receptor = true`、`time` 加 `receptor.minutes`。
- 結果一律是有反應（Q36），文字要有「有反應」（例：「受體檢驗做完了：你的身體對療程有反應，可以開始做了。」）。

## 手術

### 報價 `surgeryQuote(k, state, plan)` 的檢查順序

1. 不在療養院：`這裡沒有做身體療程的地方。`
2. 篩選：`requires_tags` 任一個不在 `contentAllowed` → `你在內容篩選裡關掉了這一類，這一項不提供。`
3. 敵對值：`${勢力}現在不接你的療程。`
4. 好感 `< favor.surgery`：`${勢力}還不願意替你做這種手術（好感要 ${favor.surgery}）。`
5. 療程進行中：`療程還在進行，先做完或停掉才能動手術。`
6. 術後休養中（主角的 `bodywork_recovery` 狀況 `until > 現在`）：`你還在術後休養，休養完再來。`
7. 器官：
   - `organs` 是空陣列：`至少要留一種性器官。`
   - 格式不對（不是陣列、不認得、重複）：用核心的句子（`planBody` 回傳的）。
   - 和現在的一樣（`organKey` 相同）：`器官沒有要改的地方。`
   - 新裝的器官（現在沒有、`organs` 有）在 `plan.private` 裡沒有完整的 `size` 與 `shape`：`要先選${ORGANS[o].name}的大小與類型。`
8. 組成 `BodyPatch`：`{ organs, private: { 新裝的: { size, shape }, 拆掉的: null } }`。拆掉的那一組一定給 `null`。
   - `bodyPatch(k, state, pc, patch)` 回傳字串就回傳它（例：cyberware 的「私密部位還裝著……，要先拆下來。」）。
   - 這一步一定要真的問 `bodyPatch`，`body.block` 的原因才拿得到。
9. 種類：
   - 只多不少 → `add`，價錢 `price.add`。
   - 只少不多 → `remove`，價錢 `price.remove`。
   - 有拆有裝 → `swap`，價錢 `price.swap`。
- 回傳 `SurgeryQuote`：`gender` 用 `planBody(sheet, patch).gender`。

### 做 `surgeryDraft`

- 報價不成立丟 `ActionBlocked`；錢不夠丟 `錢不夠：手術要 ${formatAmount(price)}，帳戶與現金付不起。`。被擋時不扣錢、不走時間（草稿根本沒做出來）。
- 報告 `kind: 'downtime'`、`action: 'bodywork.surgery'`，changes 的順序：
  1. 付錢
  2. `bodyPatch` 的變更（含核心接的 `actor.gender`）
  3. `actor.condition` 掛 `bodywork_recovery`，`until = 現在 + minutes + recovery_days × 1440`，`by: 'bodywork'`
  4. `{ op: 'time', minutes }`
- 觸發點 `{ point: 'body_change', where: { field: 'organs', from: organKey(之前), to: organKey(之後), kind: 'surgery' } }`。
- 文字只寫在療養院待了多久、醒來之後身體的感覺與結果、接下來要休養幾天。性別換了寫一句「你現在是（性別名）。」（性別名用核心的 `genderLabel`）。不寫過程。

## 給畫面的 `bodyworkView`

- `course`：每一格的 `label = BODY_FIELD_LABELS[f]`、`from`（開始時存的）、`now = bodyValue(現在, f, 性別)`、`to`；`nextAt = start + (grown + 1) × period`；`endsAt = start + total × period`。沒有療程是 null。
- `receptorNeeded`：主角的性別在 `receptor.genders` 而且還沒驗。
- `surgeryOffered`：只看篩選（`requires_tags` 都開著）。好感不夠由 `surgeryQuote` 的原因說。

## 要注意

- 只替主角（`state.pc`）。`readBodywork` 讀的是主角的 `ext.bodywork`。
- 掛鉤處理函式只讀（嚴格模式）：`time.passed` 裡用 `clone` 出來的模擬狀態算，不要改 `state`。
- **性別流動的篩選標籤 id 還沒定**：測試用 `'fluid'` 代替，程式只讀規則表的 `requires_tags`，不要寫死任何 id。
- AI 的人物資料（`shell/ai/people.ts`）要不要寫「長合中」「術後休養」不是這一張的事（之後的工單）。
- 這一張用到的核心句子（「這個人的身體現在改不了。」與格式錯誤的句子）照原樣回傳，不要改字。

## 驗收測試

- `engine/tests/pending/M7-ts-bodywork.test.ts`（29 條，現在全紅）全部通過，搬到 `engine/tests/features/M7-ts-bodywork.test.ts`。檔頭的「pending」字樣改掉。
- 跑法：`cd engine && npx vitest run --config vitest.pending.config.ts tests/pending/M7-ts-bodywork.test.ts`。
- `npx vitest run tests/core/layers.test.ts`、`npx tsc --noEmit` 乾淨。
- `npx vitest run tests/smoke/invariants-doc.test.ts` 綠（1588～1590 的路徑改好之後）。
- 加了一個功能之後，跑一下全部功能一起載入的冒煙：`npx vitest run tests/smoke`。

## 完成時回報

- 改了哪些檔。
- 測試結果。
- 工單沒寫但做了的、暫定的讀法（尤其是報告的文字、`bodywork.day` 的摘要）。
- 給第 43 張（資料）與第 44 張（介面）的提醒。
