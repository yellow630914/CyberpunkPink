# M7-post-core

- 交給：cpp-architect
- 目標：發文的後果與閒話的核心那一半：閒話清單 `state.buzz`、變更 `buzz.add`、唯一的查詢入口 `buzzList`、`buzzView`、效果與條件 `buzz`、提示詞變數 `{{buzz}}`、願意上鏡 `willingOnCamera`、往一個範圍裡推量表 `meterPushWithin`。
- 規格出處：dev/adr/0026 第五節（夾值的做法）、6.4 節最後一條（願意上鏡）、第七節（閒話）；MEDIA 13.2 節；NPC_SYSTEM 7.3 節；EVENTS 2.2、2.4 節；PROMPTS 2.9 節；DATA 第 8 節（npc 的 `stream_ok`）；不變式 1532～1539。
- 相依：
  - 程式那一半（`engine/src/core/**`）沒有相依，可以馬上做。
  - 資料那四個檔（`npc.json` 的 `stream_ok`，參數表 `params/effect/buzz.json`、`params/condition/buzz.json` 與 `params/index.ts`）等 M7-data-params-2 提交之後再改：那張工單正在改 `engine/data/schemas/` 底下的每一張表與 `params/index.ts`。
  - 可以和 M7-post-media 平行：media 只用到 `willingOnCamera`，那張工單寫了核心還沒好時怎麼辦。
- 可以改的路徑：
  - `engine/src/core/types/buzz.ts`（新檔，L0）、`engine/src/core/types/state.ts`（加 `buzz?: BuzzLog`）、`engine/src/core/types/index.ts`（匯出）
  - `engine/src/core/rules/buzz.ts`（新檔，L4）、`engine/src/core/rules/consent.ts`（新檔，L4）、`engine/src/core/rules/meters.ts`（加 `meterPushWithin`）、`engine/src/core/rules/index.ts`（匯出）、`engine/src/core/rules/kernel.ts`（登記）
  - `engine/src/core/kernel.ts`（登記 `{{buzz}}`，寫在 `district_state` 那一行旁邊）
  - `engine/src/core/content/kinds.ts`（`NpcEntry` 加 `stream_ok?: boolean`）
  - `engine/data/schemas/npc.json`（加 `stream_ok` 一格）
  - `engine/data/schemas/params/effect/buzz.json`、`engine/data/schemas/params/condition/buzz.json`（新檔）、`engine/data/schemas/params/index.ts`
  - 做完把 `engine/tests/pending/M7-post-core.test.ts` 搬到 `engine/tests/core/M7-post-core.test.ts`（import 的相對路徑不變）
- 可以用的介面：
  - 先例：區域狀態（`engine/src/core/rules/district.ts` 的 `districtLogOf`、`district.add`、`districtStateView`、`districtLeftText`、`registerDistrictChanges`、`registerDistrictRules`；`engine/src/core/types/district.ts`）。照它的寫法寫。
  - 變更：`ChangeRegistry.register({ op, owner, validate, apply })`（`engine/src/core/state/changes.ts`）。
  - 效果：`EffectDef`（`engine/src/core/rules/effects.ts`）的 `validate`、`budget`、`clamp`、`toChanges`、`describe`；條件：`ConditionDef`（`engine/src/core/rules/conditions.ts`）的 `describe`。
  - 量表：`MeterRegistry.get(kind)`、`meterValue`、`roundMeterAmount`（`engine/src/core/state/meters.ts`）；量表的 `adjust(state, key, amount)`。
  - 內容篩選：`tagsAllowed(state.rules, tags)`（`engine/src/core/rules/versions.ts`）。
  - 時間：`toMinutes`、`MINUTES_PER_DAY`（`engine/src/core/util/time.ts`）。

## 要做的

### 1. 型別（`core/types/buzz.ts`）

```ts
export type BuzzHeat = 1 | 2 | 3
export interface BuzzAbout { pc?: true; people: string[]; factions: string[] }
export interface BuzzEntry {
  key: string            // b<seq>，套用時發號
  at: number             // 產生的時刻（總分鐘）
  district?: string      // 產生的區；沒有是全城
  heat: BuzzHeat
  about: BuzzAbout       // 至少一個對象
  text: string           // 1～80 字
  fact: boolean          // 素材是偽造的就是 false
  source: string         // 'post' | 'event' | 'ai'（不限這三個，非空文字）
  ref?: string           // 來源（發文是 sp<n>）
  adult?: true
  tags?: string[]        // 最多 8 個
}
export interface BuzzLog { seq: number; list: BuzzEntry[] }
export interface BuzzQuery { here?: boolean; district?: string | null; npc?: string; faction?: string; pc?: boolean; min_heat?: number; fact?: boolean; at?: number; limit?: number }
```

`GameState` 加選填的 `buzz?: BuzzLog`（不升存檔版本；沒有等於空的）。

### 2. 常數與讀法（`core/rules/buzz.ts`）

- `BUZZ_MAX = 30`、`BUZZ_TEXT_MAX = 80`、`BUZZ_SPREAD_MINUTES = 24 * 60`、`BUZZ_TAGS_MAX = 8`；`buzzKeepDays(heat)`：1、2 是 7，3 是 14。
- `buzzLogOf(state)`：沒有、不是物件的當 `{ seq: 0, list: [] }`；`seq` 不是 0 以上的整數當 0；壞掉的單筆略過（每一欄照第 1 節的型別檢查）。回傳新物件。
- `buzzUntil(b) = b.at + buzzKeepDays(b.heat) * MINUTES_PER_DAY`；`now < until` 才算還在傳。
- `buzzReaches(b, district: string | null, now)`：`b.district` 沒有，或熱度 3，或熱度 2 而且 `now - b.at >= BUZZ_SPREAD_MINUTES` 時是全城，任何 district（含 null）都對上；否則只有 `district === b.district` 對上。
- `buzzList(state, q = {})`（純函式，不帶 kernel）：`now = q.at ?? toMinutes(state.time)`；還在傳的，而且：
  - `q.here`：`buzzReaches(b, state.location.district ?? null, now)`。
  - `q.district !== undefined`：`buzzReaches(b, q.district, now)`（`null` 只算全城的）。
  - `q.npc`：`about.people` 有他；`q.faction`：`about.factions` 有它；`q.pc`：`about.pc === true`；`q.min_heat`：熱度到那個數；`q.fact`（布林）：`fact` 相同。
  - 排序：熱度大的在前；同熱度 `at` 大的在前；再照 key 的數字由大到小。`q.limit` 取前幾則。
  - 不看內容篩選（條件要用它）。
- `buzzView(k, state, q = {})`：`buzzList` 的結果去掉 `tagsAllowed(state.rules, b.tags)` 不過的，每一則轉成
  `{ key, text, heat, district: b.district ?? null, districtName, citywide, until, left, leftText, source, adult: b.adult === true, about: { pc: about.pc === true, people: [{ id, name }], factions: [{ id, name }] } }`：
  - `districtName`：區的內容的 name（沒有內容照 id；沒有區是 null）；`citywide`：`buzzReaches(b, null, now)`。
  - `left = until - now`；`leftText = districtLeftText(left)`。
  - 人的名字：npc 內容的 name，或存檔裡角色的 name，都沒有照 id；勢力的名字：faction 內容的 `short`，沒有照 name，再沒有照 id。
- `buzzText(k, state)`：`buzzView(k, state, { here: true, limit: 3 })` 的 text，一行一則，用 `\n` 接；沒有是空字串。（limit 要在略過內容篩選**之後**算：先拿全部再取前 3。）

### 3. 變更 `buzz.add`（`registerBuzzChanges(changes)`，在 `rules/kernel.ts` 登記）

- 格式 `{ op: 'buzz.add', entry: Omit<BuzzEntry, 'key'> }`。`validate` 擋：entry 不是物件、多的鍵（只收 `at, district, heat, about, text, fact, source, ref, adult, tags`）、`at` 不是整數、`district` 寫了不是 id、`heat` 不是 1～3、`about` 不是 `{ pc?: true, people: id[], factions: id[] }` 或三個都空、`text` 空或超過 80 字、`fact` 不是布林、`source` 空、`ref` 寫了不是非空文字、`adult` 寫了不是 true、`tags` 不是最多 8 個非空文字。
- `apply`：讀 `buzzLogOf(state)`；先丟掉在 `toMinutes(state.time)` 已經到期的；`seq + 1`，加上 `key: 'b' + seq`；還超過 `BUZZ_MAX` 就丟最舊的（照 `at`，同時的照 key 的數字小的先丟）；寫回 `state.buzz`。

### 4. 效果 `buzz`（`registerBuzzRules(base, effects, conditions)`，在 `rules/kernel.ts` 登記）

- 欄位：`text`（必填，1～80 字）、`npc?`、`faction?`、`pc?: true`（三個至少一個）、`heat?`（1～3，預設 1）、`district?`、`fake?: boolean`、`adult?: boolean`、`tags?`（最多 8 個）、`ref?`、`from?`（非空文字）、`asked?`（照其他效果收）。多的鍵是格式錯。
- `npc` 要是 npc 內容（有 npc 種類時）或 `ctx.state.actors` 裡的角色；`faction` 有 faction 種類時要查得到；`district` 有 district 種類時要查得到。查不到是格式錯。
- `clamp`（每一筆都會被呼叫，照 `ctx.level`）：
  - `level === 'cap'`（AI）：拿掉 `ref`、`from`（不提醒）；寫了 `district` 而且不是 `ctx.state.location.district`，或主角不在任何一區 → 整筆拿掉，提醒「閒話只能從你現在所在的這一區傳出去，這一筆沒有算。」；熱度大於 1 → 夾成 1，提醒「AI 放出的閒話熱度最多 1，這一筆照 1 算。」。同一筆最多一則提醒（熱度與區都有問題時，整筆拿掉那一則優先）。
  - 其他等級照寫。
- `budget`：只有 `level === 'cap'` 回 `{ group: 'buzz', amount: 1, min: 0, max: 1, resize: (e) => e, notice: () => '一件事最多放出一則閒話，多的沒有算。' }`；其他回 null。
- `toChanges`：`{ op: 'buzz.add', entry }`：`at` 是 `toMinutes(ctx.state.time)`；`district` 是 `e.district ?? ctx.state.location.district`（都沒有就不寫）；`heat` 預設 1；`about = { ...(e.pc ? { pc: true } : {}), people: e.npc ? [e.npc] : [], factions: e.faction ? [e.faction] : [] }`；`fact: e.fake !== true`；`source`：AI 是 `'ai'`，其他是 `e.from ?? 'event'`；`ref`、`adult`、`tags` 照寫。
- `describe`：熱度 3 是「全城都在傳：<text>」；有區是「<區名>開始有人在傳：<text>」；沒有區是「城裡開始有人在傳：<text>」（區名照 buzzView 的寫法）。
- `ai` 不設（AI 可以用）。

### 5. 條件 `buzz`

- 欄位 `npc?`、`faction?`、`pc?: true`、`here?: true`、`min_heat?`（1～3）、`fact?`（布林）；多的鍵是格式錯。
- `test`：`buzzList(ctx.state, { ...寫了的那幾個 }).length > 0`。不看內容篩選。
- `describe`：對象是 npc 的名字、勢力的短名、「你」三擇一（照 npc、faction、pc 的順序，第一個寫了的）；`要有${對象 ? `關於${對象}的` : ''}閒話${here ? '傳到這一區' : '在傳'}`。例：「要有關於安的閒話在傳」。

### 6. 提示詞變數 `{{buzz}}`（`core/kernel.ts`）

`k.prompts.vars.define({ id: 'buzz', owner: 'core', name: '傳到主角所在那一區的閒話（最多 3 則，一行一則）', example: '聽說有人在碼頭被拍到了。', volatile: true, value: (s) => buzzText(k, s) })`。

### 7. 願意上鏡（`core/rules/consent.ts`）

`willingOnCamera(k: { content }, state, who): boolean`：npc 內容（有 npc 種類時）的 `stream_ok === true`，或 `state.actors[who]?.ext.stream_ok === true`。其他都是 false（`'yes'` 也是 false）。`NpcEntry` 加 `stream_ok?: boolean`；`engine/data/schemas/npc.json` 加一格（布林，label「願意上鏡」，help「直播與發文不必先問他：沒同意也不算擅自發布、成人直播也算同意」）。

### 8. `meterPushWithin`（`core/rules/meters.ts`）

`meterPushWithin(k, state, kind, key, amount, band: { min?: number; max?: number }): MeterEffect | null`：
1. 沒有這種量表、`amount === 0` → null。
2. `adj = def.adjust ? roundMeterAmount(def, def.adjust(state, key, amount)) : amount`；`now = meterValue(def, state, key)`。
3. 範圍 `lo = max(band.min ?? -Infinity, def.min)`、`hi = min(band.max ?? Infinity, def.max)`。
4. `adj > 0`：`target = min(now + adj, hi)`，`target <= now` → null。`adj < 0`：`target = max(now + adj, lo)`，`target >= now` → null。（方向各管各的：從範圍下面往上推照樣推得動，到不了的那一邊才擋。「已經在範圍外的整筆不動」是呼叫的人自己判斷。）
5. 回 `{ kind, key, amount: target - now, adjusted: true }`。

純函式；不夾 ceilOf、floor（之後照常走 `k.effects.resolve`，會再夾一次）。

### 9. 參數表（等 M7-data-params-2 提交之後）

- `params/effect/buzz.json`、`params/condition/buzz.json`：照 `params/effect/district_state.json` 與 `params/effect/rumor.json` 的寫法；每個欄位有 label 與 help；`asked` 照收；例子各一個（效果：`{ "kind": "buzz", "text": "聽說有人在碼頭被拍到了。", "npc": "<資料裡有的人>", "heat": 1 }`）。
- `params/index.ts` 照字母順序各加一行。

## 不可以做的事

- 不改 `engine/src/features/**`（social、media、director、npcs 的部分是別張工單）。
- 不加「壓下閒話」的變更或效果（ADR 7.3 節：這一版沒有 `buzz.end`）。
- 閒話不碰任何量表（題 4：沒有持續的數值效果）。
- `buzzList` 不看內容篩選；只有畫面與 AI 的讀法（`buzzView`、`{{buzz}}`）略過被玩家關掉的標籤。不新增任何別的過濾。

## 驗收測試

- `engine/tests/pending/M7-post-core.test.ts` 全過。跑法：`cd engine && npx vitest run --config vitest.pending.config.ts M7-post-core`。
- 另跑：`npx tsc --noEmit`；分層檢查 `npx vitest run tests/core/layers.test.ts`；`npx vitest run tests/data/M7-data-params.test.ts tests/data/schemas.test.ts`（參數表涵蓋新的效果與條件）；`npm test` 的核心那幾組（`tests/core`）。

## 完成時回報

改了哪些檔、測試結果；`state.buzz` 有沒有被存讀檔的檢查擋下（`tests/shell` 的存讀檔那幾組有沒有紅）；ADR 0026 沒寫到而先定的細節。
