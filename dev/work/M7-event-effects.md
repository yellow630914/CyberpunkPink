# M7-event-effects

- 交給：cpp-feature
- 目標：EVENTS 第 3 節的表裡還沒有人註冊的事件效果與條件補上：鄰里（量表）、病歷外流、一則傳聞（暫定佔位）、搜家沒收違禁品、事件開出委託。
- 規格出處：EVENTS 2.2 節（條件的種類）、2.4 節（效果的種類）、4.6 節（居家事件與上門）、第 3 節的表（147、152、157 行附近）、631、638 行；DISTRICTS 第 3 節（鄰里）；FIXER 第 2 節（中間人的板子）；dev/adr/0025「後果」最後一條；不變式 1512～1516。
- 相依：無（不靠區域狀態）。可以和 M7-district-economy、street、move、aftermath 平行（改的檔不重疊；注意 street 改 `security/`、`director/model.ts`，這張改 `director/index.ts` 或新檔，不要動 `director/model.ts` 的 `eventWeight`）。
- 可以改的路徑：
  - `engine/src/features/home/`（鄰里的量表、`neighborhoodBand`；`home_seize`，寫在 `peopleInstall.ts` 旁邊或新檔 `seize.ts`）、`engine/src/features/home/index.ts`（匯出）
  - `engine/src/features/medical/`（`record_leak` 的效果與條件；新檔 `leak.ts`，在 `index.ts` 的 install 呼叫）
  - `engine/src/features/director/`（`rumor` 效果；新檔 `rumor.ts`，在 `index.ts` 的 install 呼叫；不要改 `model.ts`）
  - `engine/src/features/fixer/`（`start_commission`；`gen.ts` 的 `GenOpts`、`board.ts`／`index.ts` 的 `fixer.offers`、`model.ts` 的 `readFixer` 與變更）
  - `engine/tests/features/M2-fix-bugs.test.ts`：只改「AI 不能用的效果」那一條的清單（加 `home_seize`、`start_commission`，照字母排）
  - 做完把 `engine/tests/pending/M7-event-effects.test.ts` 搬到 `engine/tests/features/M7-event-effects.test.ts`
- 可以用的介面：
  - 量表：`k.meters.define({ kind, owner, name, min, max, start, keyed, cap })`（`engine/src/core/rules/meters.ts`；會自動帶出同名的效果與條件 `{ kind, min?, max? }`）。
  - 效果：`k.effects.register({ kind, owner, ai?, validate, clamp?, toChanges, describe })`；`ai: false` 是只有內建的能用；`clamp` 回 `{ effect: null, note: { from: 1, to: 0, notice } }` 是整筆拿掉並提醒（寫法照 `home/peopleInstall.ts` 的 `home_burgle`）。
  - 條件：`k.conditions.register({ kind, owner, validate, test, describe })`。
  - 核心的變更：`{ op: 'flag', key, value }`、`{ op: 'counter', key, delta }`、`{ op: 'rng', advance: 1 }`。

## 要做的

1. **鄰里**（home）：
   - `k.meters.define({ kind: 'neighborhood', owner: 'home', name: '鄰里', min: -20, max: 20, start: 0, keyed: 'none', cap: { down: 3, up: 3 } })`。
   - 匯出 `neighborhoodBand(v: number): 'bad' | 'ok' | 'good'`：`v <= -5` 是 bad、`v >= 5` 是 good，其餘 ok；門檻寫成匯出的常數 `NEIGHBORHOOD_BAD = -5`、`NEIGHBORHOOD_GOOD = 5`（暫定，DISTRICTS 第 3 節沒給數字）。
   - 註解寫「鄰里不差」在事件資料裡寫成 `{ kind: 'neighborhood', min: -4 }`；EVENTS 157 行的 `neighborhood` ±3 就是這個量表的效果（AI 一件最多 ±3）。
2. **病歷外流**（medical，`leak.ts`）：
   - 效果 `record_leak { faction }`（AI 可以用）：欄位只有 faction（多的鍵擋下）、勢力要查得到（`ctx.content.has('faction', …)`）；`toChanges` 是 `[{ op: 'flag', key: `record_leak:${faction}`, value: true }]`；`describe` 是 `你的病歷流到了${勢力的短名或名字}手上。`。
   - 條件 `record_leak { faction }`：`state.flags['record_leak:<勢力>'] === true`；`describe` 是 `${勢力的短名}手上要有你的病歷`。
3. **一則傳聞**（director，`rumor.ts`；暫定佔位，SERIES 的線索池做好之後改成從池子挑）：
   - 效果 `rumor { text?, district? }`（AI 可以用）：text 是非空、最多 80 字的一句話；district 有寫時，有 `district` 內容種類就要查得到；多的鍵擋下。
   - `toChanges` 是 `[{ op: 'counter', key: 'rumor:heard', delta: 1 }]`；`describe` 有 text 是 `聽到一則傳聞：${text}`，沒有是 `聽到一則傳聞。`。
4. **搜家沒收違禁品**（home，`ai: false`）：
   - 效果 `home_seize { legal?, n? }`：legal 是 `LEGALITIES`（core）的非空陣列，預設 `['banned']`；n 是 1 以上的整數（最多拿幾種），預設全部。
   - `clamp`：沒有家 → `{ effect: null, note: { from: 1, to: 0, notice: '你沒有家，這一筆沒有算。' } }`。
   - 拿的範圍和 `home_burgle` 一樣：主角的家（`readHome(state).main`）裡不在保險箱與暗格（`HIDDEN` 與 `boxesOf` 裡 kind 不是 box 的）的每一個箱子；物品的 legal（`k.content.get('item', id)?.legal`）在 legal 清單裡的那幾種整種拿走。有 n 而且超過 n 種時，用 `new Rng(hash32(state.rng.seed, state.rng.cursor, `home.seize/${now}/pick`))` 不放回挑 n 種，變更多帶 `{ op: 'rng', advance: 1 }`；沒有 n 不用亂數。
   - 變更是 `writeHome(h)`（同 burgle）；這一行是 `有人來搜，沒收了${物品名 ×數量、…}。保險箱與暗格沒有被動到。`，什麼都沒拿到是 `有人來搜，沒有找到要沒收的東西。`。寫一個 `seizePlan(k, ctx, e)` 給 `toChanges` 與 `describe` 共用（照 `burglePlan`）。
5. **事件開出委託**（fixer，`ai: false`；AI 那一半的 commission_gen 之後再接）：
   - 效果 `start_commission { fixer?, type?, why? }`：fixer 要查得到（`fixer` 內容）；type 要是那位中間人的 `kinds` 裡的委託類型（沒寫 fixer 時，用下面挑到的那一位查；挑不到就只查 type 是 `commission_type` 的 id）；why 最多 80 字；多的鍵擋下。
   - 沒寫 fixer：主角所在那一區（`state.location.district`）的中間人，照 id 排第一位；沒有 → `clamp` 整筆拿掉，notice `這一區沒有中間人，這一筆沒有算。`。
   - 生成：`GenOpts` 加 `type?: string`（有寫時 `build` 用這個類型，不抽）；`generate(k, { ...state, rng: { seed: state.rng.seed, cursor: 0 } }, { fixer, seed: `push/${fixer.id}/${now}/${已經指名的件數}`, ...(type ? { type } : {}) })`，再照 `offersFor` 的寫法過 `withReward`。生成不成（null）→ `clamp` 整筆拿掉，notice `${中間人的名字}這次湊不出一件委託，這一筆沒有算。`。
   - 存法：`readFixer(state)` 加 `pushed?: Array<{ fixer: string; offer: Offer; until: number; why?: string }>`；新的變更 `fixer.push { entry }`（格式：offer 過 `offerProblems`、fixer 查得到、until 是整數）把它加在最後，順手清掉 `until <= 現在` 的。`until = 現在 + 7 天`。
   - 板子：`fixer.offers` 的回答先列這位中間人沒過期的指名委託（照加進來的順序），再列每天的三件；已經接走的（手上有同 id 的）照 `board` 原本的寫法不列。接案（`fixer.take`）時把同 id 的指名委託從 `pushed` 拿掉。
   - 這一行：`${中間人的名字}那裡多了一件指名給你的委託。`（有 why 時接在後面）。
   - 同一份存檔同一刻結果一樣（亂數只看種子與 seed 字串）。

## 不可以做的事

- 不改 `engine/src/core/**`。
- 功能之間不互相 import（fixer 生成委託用自己的 `generate`；home 不 import fixer）。
- 不做「藏匿量」（暗格容量當搜家檢定的 DC）與「戰鬥在據點裡」：規格不夠（EVENTS 631 行），已列給使用者裁決。
- 不改 `engine/tests/features/M2-fix-bugs.test.ts` 其他的判準。

## 驗收測試

- `engine/tests/pending/M7-event-effects.test.ts`；必須全部通過。跑法：`cd engine && npx vitest run --config vitest.pending.config.ts M7-event-effects`。
- 另跑：`npx tsc --noEmit`；`npx vitest run tests/features/M2-fix-bugs.test.ts tests/features/M2-fixer.test.ts tests/features/M2-commission-gen.test.ts tests/features/M5-home-people.test.ts tests/features/M4-medical.test.ts tests/features/M2-director.test.ts`；分層檢查 `npx vitest run tests/core/layers.test.ts`。
- 新的效果與條件會被 M7-data-params 的「涵蓋」那一條要求參數表（那張工單自己照 `kindCatalog` 列，不在這張做）。

## 完成時回報

改了哪些檔、測試結果、規格與這張工單對不上的地方。
