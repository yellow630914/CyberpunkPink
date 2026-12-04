# M7-post-social

- 交給：cpp-feature
- 目標：發文第一次有後果：判讀 `post_take`（AI 從清單挑數字）、AI 關著時照素材種類的固定表、夾值、每日上限、打碼、併進 media 給的擅自發布、預覽與發文一致、放閒話、動態牆的城市傳聞。
- 規格出處：dev/adr/0026 第一～五節、6.4 節最後兩條、7.6 節、第八節的「動態牆」、第九節的表；MEDIA 13.1、13.2 節；NPC_SYSTEM 7.3 節；AI_TASKS 4.8 節；不變式 1546～1555。
- 相依：M7-post-core（`buzz` 效果、`buzzView`、`meterPushWithin`）與 M7-post-media（`media.spend` 收 `blur`、回 `consent`；`Material` 帶 `unconsented`、`blame`）都提交之後。
  - `engine/data/schemas/` 底下的檔等 M7-data-params-2 提交之後再改：那張工單正在改那裡的每一張表。程式與規則表的 JSON 可以先做。
- 可以改的路徑：
  - `engine/src/features/social/`：新檔 `take.ts`（判讀、固定表、夾值、每日上限、閒話）；`post.ts`（`sourceOf`、`spendOf`、`postPreview`、`post`）；`model.ts`（規則表 `take`、`Source`、`Post`、`SocialState.today`、`engagement`／`numbersOf` 收額外的項目）；`feed.ts`（城市傳聞）；`ops.ts`（`social.post` 收 `today`）；`ai.ts`（登記判讀）；`index.ts`（匯出、檔頭的說明）；`view.ts`（如有需要）
  - `engine/data/rules/social_rules.json`（加 `take`，資料要等於預設：`tests/data/M5-data-rules.test.ts` 驗）、`engine/data/schemas/social_rule.json`（欄位表加 `take`）
  - `engine/tests/features/M5-social.test.ts`：只換掉「發文不給街頭信譽、不動公信力、不加敵對值、不動親密度」那一段（見下面第 9 項）
  - 做完把 `engine/tests/pending/M7-post-social.test.ts` 搬到 `engine/tests/features/M7-post-social.test.ts`（import 的相對路徑不變）
- 可以用的介面：
  - 核心：`k.intents.define(def)`（`engine/src/core/action/intents.ts`；先例 `engine/src/features/opinion/ai.ts` 的 `pr_move`、`foePlanText`）；`meterPushWithin(k, state, kind, key, amount, { min?, max? })`；`k.effects.resolve(list, effectCtx(k, state, { source: 'builtin' }))`；`buzzView(k, state, query)`；`k.conditions.test({ kind: 'knows', npc }, ctx)`（沒有人註冊 `knows` 時當誰都不認識）；`meterOf`、`k.meters.get(kind)?.name`。
  - media 的回答（只用字串名字問掛點，不 import media）：`media.spend` 的 payload `{ state, ref, how: 'post', blur }`；回答 `{ changes, material, consent? }`，`consent = { charged: [{ who, name, roster }], forgiven: [{ who, name, why }], done: [{ who, name }] }`；`material` 多 `unconsented: string[]`、`blame?: string`、`angle?: string`、`forged: boolean`。

## 要做的

### 1. 規則表 `social_rule.take`（暫定；ADR 第四、五、7.6 節）

```ts
take: {
  table: {
    praise: { affinity: 1, hostility: -1, standing: 1, e: 0, pop: 0 },
    share:  { affinity: 0, hostility: 0, standing: 0, e: 0, pop: 0, heavy: { hostility: 1, standing: -1 } },
    slam:   { affinity: -3, hostility: 2, standing: -1, e: 2, pop: -1, heavy: { hostility: 3, standing: -2 } },
  },
  heavy: ['crime', 'scandal'],
  angles: { hero: 'praise', expose: 'slam', smear: 'slam' },
  band: { affinity: [-49, 39], hostility: 59 },
  blur_e: -1,
  daily_buzz: 2,
  buzz_types: ['scandal', 'crime', 'intimate'],
  buzz_e: [6, 10],
  buzz_text: {
    praise: '有人在網上誇{who}：「{title}」。',
    share: '「{title}」在網上傳開了，說的是{who}。',
    slam: '有人在網上爆{who}的料：「{title}」。',
    adult: '有人在網上傳一段不方便細說的影片。',
  },
}
```

- `ruleProblems` 擋：`table` 的三種語氣每一格要是整數（`heavy` 選填，只能有 `hostility`、`standing`）；`heavy`、`buzz_types` 是素材類型的陣列；`angles` 的值只能是 `praise`、`share`、`slam`；`band.affinity` 是 `[低, 高]` 而且低 ≤ 高；`band.hostility` 是 0～100 的整數；`blur_e` 是整數；`daily_buzz` 是 0 以上的整數；`buzz_e` 是兩個遞增的整數；`buzz_text` 四句都是非空文字。
- `socialRules` 照其他欄位合併（只寫一部分時其他照預設）。

### 2. 來源多讀幾欄（`post.ts` 的 `sourceOf`、`model.ts` 的 `Source`）

`Source` 加 `angle?: string`、`forged: boolean`、`blame?: string`、`unconsented: string[]`（照 material 讀；沒有當空的）。`spendOf` 問 `media.spend` 時帶 `blur`，回傳裡多帶 `consent`（沒有就是三份空清單）。

### 3. 判讀 `post_take`（`ai.ts` 登記，算法寫在 `take.ts`；ADR 第三節）

- 匯出 `POST_TAKE_INTENT = 'post_take'`。`k.intents.define({ id: 'post_take', owner: 'social', name: '發文的後果', describe: '發一篇貼文之前，判斷這一篇對每個被提到的人與勢力的影響：每一欄挑一個數字。', fields, fallback, adult })`。
- ctx 是 `{ ref: string, blur: boolean }`。
- `fields(state, ctx)`（純函式；沒有這件料是 `{}`）：
  - `tone`：`[praise 捧, share 分享, slam 嗆]`。
  - `e`：`table` 三種語氣的 `e` 從最小到最大的每一個整數。
  - `pop`：有 `popularity` 量表、今天還沒動過人氣、沒打碼時才有；範圍照 `pop`。
  - 沒打碼時，每一個 `npc:<id>`：`involves.people` 裡主角認識的、不是主角、不在這一次的 `consent.charged`、今天還沒算過的；有 `affinity` 量表才有；範圍照 `affinity`。
  - 沒打碼時，每一個 `hostility:<f>` 與 `standing:<f>`：`involves.factions` 加上 `blame`（不重複），今天還沒算過的；各自有那張量表才有；素材的類型有 `take.heavy` 裡的時，那一格用 `heavy` 的值算範圍（三種語氣各取 `heavy?.<量表> ?? <量表>`）。
  - 每一欄 `min: 1, max: 1`。選項 id 是整數的十進位字串（`"-3"`、`"0"`、`"1"`），由小到大；name 寫「−3」「0」「+1」（負號用 U+2212），hint 可以寫一句「得罪他」「沒影響」「說他好話」之類。
- `fallback(state, ctx)`：第 4 項的固定表，換成同樣的字串；要過得了 `k.intents.check`。
- `adult(state, ctx)`：素材的 `adult`。
- 不設 `askWithoutText`。

匯出 `postTakeText(k, state, ref, { blur } = {})`：沒有這件料或打碼是 `''`；否則是一段給 AI 看的情況描述（只放玩家在畫面上看得到的）：標題、類型、角度、品質、真的或偽造、視角（`pov_text`）、畫面裡有沒有你；每個欄位裡的人：名字、親密度（數字）、在不在名冊；每個勢力：短名、敵對值、聲望。

### 4. 算一篇的後果（`take.ts`）

匯出 `postTake(k, state, ref, o: { blur?: boolean; take?: Record<string, string[]> | null } = {}): TakePlan | null`（沒有這件料是 null；純函式）：

```ts
type Tone = 'praise' | 'share' | 'slam'
interface TakeLine {
  target: 'npc' | 'faction' | 'pc'
  id: string           // 人、勢力的 id；主角是 state.pc
  name: string         // 人的名字、勢力的短名、主角是「你」
  meter: string        // affinity、loyalty、hostility、standing、popularity
  want: number         // 想推的量（表或 picks 給的；擅自發布是規則表的 −6、−10）
  delta: number        // 實際會動的量
  note: null | 'today' | 'edge' | 'unauthorized'
  text: string
}
interface TakePlan {
  source: 'ai' | 'table'
  tone: Tone
  blur: boolean
  e: number            // 語氣那一項加的互動分
  lines: TakeLine[]
  consent: { charged: [...], forgiven: [...], done: [...] }   // media 給的，原樣
  buzz: TakeBuzz | null
  effects: Effect[]    // 要套用的效果（內建；post 用）
}
```

1. **語氣（固定表）**：片的 `angle` 在 `take.angles` 裡 → 那個；否則類型有 `crime` 或 `scandal` → `slam`；否則 `share`。
2. **每一欄的值**：重新算 `fields`；`o.take` 那一欄是一個字串、而且在清單裡 → 用它；否則用 `fallback` 的值。`source` 是 `'ai'` 只在 `o.take` 有給、而且每一欄都用了它的值。
3. **列**，順序固定：
   - 人（照 `involves.people` 的順序；只看主角認識的、不是主角的）：
     - 在 `consent.charged` → 擅自發布的列：親密度一列；`roster` 而且 media 的變更裡有忠誠那一筆時，忠誠一列。`want` 是規則的量，`delta` 是 media 給的變更裡那個人那一張量表的 delta 合計，`note: 'unauthorized'`。不再算語氣那一筆。
     - 今天算過了 → 一列 `note: 'today'`、`delta: 0`、`meter: 'affinity'`、`want` 是固定表的值（固定表的值是 0 時不列）。
     - 其他：`want` 是 `npc:<id>` 那一欄的值；0 不列。現值在 `band.affinity` 外 → `delta: 0`、`note: 'edge'`；否則 `meterPushWithin(…, 'affinity', id, want, { min, max })`，null 是 `edge`。
   - 勢力（`involves.factions` 加 `blame`）：今天算過了 → 一列 `today`（`meter` 是第一個固定表的值不是 0 的那一張）；否則敵對值、聲望各一列（0 不列）：敵對值用 `meterPushWithin(…, { max: band.hostility })`，聲望用 `meterPushWithin(…, {})`。
   - 主角：有 `pop` 那一欄、或今天動過人氣而固定表的值不是 0 時：今天動過 → `today`；否則 `meterPushWithin(…, 'popularity', state.pc, want, {})`。
   - 打碼時沒有任何列（`consent` 也是空的：media 收到 `blur` 會回空的）。
4. **實際的量**：語氣那幾筆（不是 `edge`、`today`、`unauthorized` 的）的效果一次丟進 `k.effects.resolve(…, builtin)`，照結果的 `effects` 按 `kind`＋`key` 對回每一列的 `delta`（被整筆拿掉的是 0，`note` 改成 `edge`）。這一步保證預覽列的 `delta` 就是發文會動的量。
5. **字**：`<名字>：<量表名> <+n|−n>`（量表名是 `k.meters.get(kind).name`；負號 U+2212）；`edge` 是 `<名字>：<量表名>不動（已經到頭了）`；`today` 是 `<名字>：今天已經算過了`；擅自發布是 `<名字>：擅自發布，<量表名> −6`。例：「安：親密度 −3」「甲幫：敵對值 +2」「你：人氣 −1」「安：擅自發布，忠誠 −10」。
6. **互動分**：`numbersOf` 多收一串額外的項目，接在原本五項之後、夾 0～max 之前：`{ label: '語氣', value: e }`（`e` 不是 0 才有）、`{ label: '打碼', value: take.blur_e }`（打碼才有）。觸及、愛心、新追蹤照新的 E 算。
7. **閒話**（7.6 節）：沒打碼，而且語氣是 `slam` 或類型和 `take.buzz_types` 有交集，今天放的還不到 `daily_buzz`，而且有對象：
   - 對象：類型有 `intimate` 而且 `self` → `{ pc: true, people: [第一個認識的人]（有的話）, factions: [] }`；否則第一個認識的人；沒有就第一個勢力（`involves.factions` 的第一個，再來 `blame`）；都沒有不放。
   - 熱度 1；E 到 `buzz_e[0]` 以上 +1，到 `buzz_e[1]` 以上再 +1（E 是第 6 項算完的）。
   - 字：素材 `adult` → `buzz_text.adult`；否則 `buzz_text[語氣]`，`{who}` 換成對象的名字（主角是「你」）、`{title}` 換成標題。
   - `TakeBuzz = { district: string | null, heat, about, text, fact: !forged, adult, tags?, line }`；`line`：熱度 3 是「這一篇會讓全城都在傳」，有區是「這一篇會在<區名>放出一則閒話」，主角不在任何一區是「這一篇會在城裡放出一則閒話」。
   - 效果：`{ kind: 'buzz', text, ...(about.pc ? { pc: true } : {}), ...(人 ? { npc } : {}), ...(勢力 ? { faction } : {}), heat, ...(forged ? { fake: true } : {}), ...(adult ? { adult: true } : {}), ...(tags.length ? { tags } : {}), ref: 'sp<下一篇的號碼>', from: 'post' }`。沒有人註冊 `buzz` 效果時不放。

### 5. 每日上限（ADR 第五節）

- `SocialState.today?: { day: number; people: string[]; factions: string[]; pop: boolean; buzz: number }`；`today.day` 不是 `state.time.day` 時當空的。讀檔時壞掉的當沒有。
- 「今天算過了」= 這一天的 `today` 裡有他。
- 發文的 `social.post` 變更多帶 `today`（整份新的值）：`day` 是發文那一刻（加 10 分鐘之前）的 `state.time.day`；把這一篇有列的人（任何 `note`，`today` 那幾列本來就在）、有列的勢力加進去；有人氣那一列時 `pop: true`；放了閒話 `buzz + 1`。打碼也照寫（沒有列就只是換天）。
- `ops.ts` 的 `social.post` 收 `today`（格式不對擋下），套用時寫進 `state.ext.social.today`。

### 6. 預覽與發文（`post.ts`）

- `postPreview(k, state, ref, o: { blur?: boolean; take?: Record<string, string[]> | null } = {})`：原本的欄位，數字照第 6 項的 E；多 `take: TakePlan`。
- `post(k, state, ref, o = {})`：變更依序是時間、`media.spend` 的回答的變更（含擅自發布的扣分與 `media.charge`）、追蹤、豔名、`take.effects` 的 `resolve` 結果、閒話效果的 `resolve` 結果、`social.post`（多帶 `tone`、`blur: true`（打碼才寫）、`today`）。
  - `Post` 加 `tone?: Tone`、`blur?: true`；`readPost` 收這兩欄。
  - 報告的第一拍 `data` 多 `take: { source, tone, blur, lines: [{ target, id, meter, delta, note }] }`。
  - `narration.results` 多每一列 `delta` 不是 0 的字，與閒話的那一句（效果的 describe）。
  - 不給街頭信譽、不動公信力（照舊）。

### 7. 動態牆的城市傳聞（`feed.ts`）

`buzzView(k, state, { here: true })` 裡 `at` 在往回看的天數之內的每一則，變成一則 `{ id: 'bz:' + key, at, source: 'rumor', text, adult }`（成人的照現有規則只留 `feed.adult_text`；AI 的字照現有的 `feed_text` 快取讀）。愛心照現有的 `rumor` 基數算。`feedFillRefs` 會自然列到 `bz:<key>`：確認文字槽的 ref 檢查收這種 id。

### 8. 匯出（`index.ts`）

`POST_TAKE_INTENT`、`postTake`、`postTakeText`、型別 `TakePlan`、`TakeLine`、`TakeBuzz`、`Tone`。檔頭的說明改掉「沒有任何入口……加敵對值、動親密度」那一句，照這張工單寫現在會動什麼。

### 9. 舊測試

`engine/tests/features/M5-social.test.ts` 的「發文不給街頭信譽、不動公信力、不加敵對值、不動親密度」那一段換成「發文不給街頭信譽、不動公信力」：rep、credibility 前後不變；變更的 op 只能是 `time`、`media.use`、`media.charge`、`meter`、`buzz.add`、`social.post`；`meter` 的 kind 只能是 `followers`、`fame`、`affinity`、`loyalty`、`hostility`、`standing`、`popularity`。其他段落不改；其他段落紅了就回報。

## 不可以做的事

- 不改 `engine/src/core/**`、`engine/src/features/media/**`。
- 不 import 別的功能（npcs、roster、security、opinion、idol、media 都只經核心的查詢、量表、條件、效果與掛點）。
- 不開放玩家寫字（題 2）；語氣不是玩家的選項，玩家只選打碼。
- 不讓閒話動任何數字（題 4）。
- 不加任何過濾或審核：玩家素材的標題、標籤原樣用（內容篩選照現有的 `tagsAllowed`）。

## 驗收測試

- `engine/tests/pending/M7-post-social.test.ts` 全過。跑法：`cd engine && npx vitest run --config vitest.pending.config.ts M7-post-social`。
- 另跑：`npx tsc --noEmit`；`npx vitest run tests/features/M5-social.test.ts tests/features/M5-ai-media*.test.ts tests/boundary/M5-ai-adversarial.boundary.test.ts tests/data/M5-data-rules.test.ts tests/data/schemas.test.ts tests/shell/M7-engine-followups.test.ts tests/studio/M7-engine-followups.test.ts`；分層檢查 `npx vitest run tests/core/layers.test.ts`。

## 完成時回報

改了哪些檔、測試結果；固定表的哪幾格在實機上看起來太重或太輕（數字暫定）；`postTakeText` 的寫法；ADR 0026 沒寫到而先定的細節。
