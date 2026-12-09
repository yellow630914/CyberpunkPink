# FIX-scene-log：成人場景、輿論戰結束時把每一步收成一則；AI 關時日誌顯示戰報（0e，優先）

- 交給：**甲、乙：cpp-feature**（同一個代理照順序做：甲是成人場景，乙是輿論戰；驗收測試同一個檔）→ 做完再 **丙：cpp-ui**。
  - 丙的兩條（`logEntryOf` 的 `digest`、`LogView` 的戰報）不靠甲乙；其餘四條要甲乙做完才會綠。
  - `ui/src/stores/engine.ts` 一次只給一張單改（dev/project.md）：丙派出去時確認沒有別的單在改它。
- 狀態：待派。核心那一半架構師已經做好（見「已經做好的」）。
- 目標：
  - 成人場景、輿論戰和戰鬥一樣：進行中每一步照樣進日誌，結束時把每一步的報告收掉，日誌只留結束那一則。
  - 整場的經過接在結束那一則的 timeline 裡，寫正文整場一次。
  - AI 關著（或正文還沒寫）時，那一則顯示戰報：一拍一行，網內的加「〔網〕」。戰鬥結束那一則也一樣。
- 規格出處（**都已經改好**）：
  - dev/待修清單.md 0e；
  - docs/systems/LEWD_SYSTEM.md 3.5 節第六點「結束之後才出戰報」；
  - docs/plan/AI_TASKS.md 3.8 節（表格下面一段）、3.11 節「戰役結束」；
  - docs/systems/PROMPTS.md 5.5 節 scene_turn 第 7 點、7.4 節第 2 點、11.1 節；
  - docs/art/UI.md 3.2 節「一段活動收成一則」。
- 決定：**dev/adr/0082（必讀，做法以它為準）**；不變式 2746～2752（dev/invariants.md「FIX-scene-log」）。
- 排程：
  - 0p（SC-contact）的兩張單等這張提交再派（dev/work/SC-contact.md 第 8 行、SC-contact-ui.md 第 9 行）。
  - 這張甲**只改 `end.ts` 與 `index.ts` 的一行，不改 `play.ts`、`model.ts`、`view.ts`**。
- 可以改的路徑：
  - 甲：
    - `engine/src/features/scene/end.ts`（`sceneDraft`、`endDraft`、`soloEndDraft`、import 一行）；
    - `engine/src/features/scene/index.ts`（只有 `activity.end` 掛鉤回傳的那一行，約第 806 行）；
    - `engine/tests/shell/M4-scene-ai.test.ts` 第 204 行。
  - 乙：
    - `engine/src/features/opinion/run.ts`（`Run.draft`、import 一行）；
    - `engine/src/features/opinion/lost.ts`（`rewindDraft`、import 一行）；
    - `engine/tests/features/M5-opinion.test.ts` 第 959、1275 行；
    - `engine/tests/features/M5-opinion-face.test.ts` 第 475 行；
    - `engine/tests/features/M7-media-followups.test.ts` 第 456、469、480 行。
  - 甲乙都做完：
    - 搬 `engine/tests/pending/FIX-scene-log.test.ts` 到 `engine/tests/features/FIX-scene-log.test.ts`；
    - 改 dev/invariants.md 2749、2750 的路徑與那一節開頭的說明；
    - 本檔的回報段落。
  - 丙：
    - `ui/src/lib/engineView.ts`（`EngineLogEntry`、`logEntryOf`、import 一行）；
    - `ui/src/components/LogView.vue`（戰報那一塊）；
    - `ui/src/stores/engine.ts`（只有 `OpinionEndCard`、`recordOpinionEnd`、`sceneRun`、`opinion.log()` 四處）；
    - `ui/tests/scene/M2-ui-scene.test.ts` 第 53 行；
    - 搬 `ui/tests/pending/FIX-scene-log.test.ts` 到 `ui/tests/fix/FIX-scene-log.test.ts`；
    - 改 dev/invariants.md 2751、2752 的路徑；
    - 本檔的回報段落。
- 可以用的介面（核心，已經做好；從 `'../../core'`，介面從 `'@engine/src'`）：
  - `foldKey(kind, id)`、`foldBeats(state, key, { only?, keep? })`、`foldChange(key)`、`foldedOf(state, key)`、`FOLD_OP`、`FOLD_TAG`；
  - 介面再加 `foldDigest(report)`；
  - 都在 `engine/src/core/state/fold.ts`。
- 不可以做的事：
  - 改核心（`engine/src/core`）、外殼（`engine/src/shell`）、存檔格式的版本、加讀檔修復、加新的變更種類。
  - 改戰鬥（`engine/src/core/battle`、`features/battle*`）：戰鬥照 dev/adr/0011 收，不動。
  - 甲：改 `play.ts`、`model.ts`、`view.ts`、`night.ts`（0p 要改它們）。
  - 改 `docs/`（規格已經改好）。
  - 為了讓測試過而改驗收測試的期望；既有測試只改上面列的那幾行，而且照新規格改（見各段）。跑出來還有別的既有測試紅，先停下來回報，不要自己改。
  - 為了內容或年齡的理由處理玩家寫的字或匯入的東西。
  - commit、stash、跑整套測試。
- 驗收測試（寫好、現在會失敗，做完要全過）：
  - 甲乙：`engine/tests/pending/FIX-scene-log.test.ts`，15 條。
    - 現在 12 條紅、3 條綠。綠的三條是守門：相容 0079、網內行程被強制結束時不收、直播的事件只看這一步自己的拍子。
    - 不變式 2749、2750。
    - 跑法：在 `engine/` 跑 `npx vitest run --config vitest.pending.config.ts FIX-scene-log`。
  - 丙：`ui/tests/pending/FIX-scene-log.test.ts`，6 條，現在都紅。
    - 不變式 2751、2752。
    - 跑法：在 `ui/` 跑 `npx vitest run --config vitest.pending.config.ts FIX-scene-log`。
- 完成時回報：改了哪些檔、測試結果（含既有測試改了哪幾行）、遇到的規格問題；寫在本檔最後的「回報」。

## 根本原因（細節見 ADR 0082「背景」）

- 只有戰鬥有「結束時收掉每一步」的機制（`battle` 變更的 `fold`，步數記在 `state.battle.steps`）。
- 成人場景的 `scene.start`、`scene.act`、`scene.next` 與輿論戰的每一步都留在日誌裡。
- 輿論戰收掉戰役那一份的 timeline 只有最後一步，`pr_end` 寫的正文看不到整場。
- AI 關著時日誌只畫摘要，沒有戰報（三種都是）。

## 已經做好的（架構師，不要再改）

- `engine/src/core/types/report.ts`：`Report.fold?: string`。
- `engine/src/core/state/fold.ts`（新檔）：`FOLD_OP`、`FOLD_TAG`、`FOLD_KEEP`、`NET_BEAT_MARK`、`foldKey`、`foldedOf`、`foldBeat`、`foldBeats`、`foldChange`、`isFoldEnd`、`foldDigest`。
- `engine/src/core/state/coreChanges.ts`：變更 `report.fold { key }`。套用時收掉 `fold === key` 的報告。
- `engine/src/shell/ai/regex.ts`：`NET_MARK` 改成引用 `NET_BEAT_MARK`（字不變）。
- 測試 `engine/tests/core/FIX-scene-log-fold.test.ts`（不變式 2746～2748，8 條，已經過）。

下面甲、乙的程式在架構師的試作裡跑過：驗收 15 條全過。場景、輿論戰、直播、任務鏈的既有測試，除了下面列要改的那幾行，全過。照抄即可。

## 甲、cpp-feature：成人場景

### 1. `end.ts`

- 第 6 行的 import 換成：

```ts
import { attachActivityEnd, clone, contentAllowed, effectCtx, endActivity, foldBeats, foldChange, foldKey, meterOf } from '../../core'
```

- `sceneDraft`（約第 37 行）整個換成：

```ts
/** 一份報告共用的欄位。不是 scene.end 的都帶 fold（這一場的鍵）：結束時收掉，經過接進 scene.end（FIX-scene-log；dev/adr/0082）。 */
export function sceneDraft(state: GameState, p: Play, action: string, timeline: TimelineBeat[], changes: Change[], result: string, summary: string): ReportDraft {
  // 內海的場景每一拍標 net（M4-scene-net）
  const beats = p.s.layer === 'net' ? timeline.map((b): TimelineBeat => ({ ...b, layer: 'net' })) : timeline
  return {
    kind: 'social', action, location: clone(state.location), actor: p.s.pc, party: [], timeline: beats, changes, outcome: { result, summary }, adult: true,
    ...(action === 'scene.end' ? {} : { fold: sceneFoldKey(p) }),
  }
}

/** 這一場的 fold 鍵（FIX-scene-log）。 */
const sceneFoldKey = (p: Play): string => foldKey('scene', p.s.id)

/** 開場那一份（scene.start）的拍子：結束時接在 scene.end 的最前面（整場紀錄 logBeats 沒有開場那一句；FIX-scene-log）。 */
function openingBeats(state: GameState, p: Play): TimelineBeat[] {
  return foldBeats(state, sceneFoldKey(p), { only: (r) => r.action === 'scene.start' })
}
```

- `endDraft` 裡的 `const d = sceneDraft(state, p, 'scene.end', [...lead, ...p.beats, finalBeat], changes, reason, …契合…)` 換成：

```ts
  // 收掉這一場開場與每一步的報告，開場那一句接在最前面（FIX-scene-log；dev/adr/0082）
  const d = sceneDraft(state, p, 'scene.end', [...openingBeats(state, p), ...lead, ...p.beats, finalBeat], [...changes, foldChange(sceneFoldKey(p))], reason, `${END_NAME[reason]}。契合 ${fit}，${band.name}。`)
```

- `soloEndDraft` 裡的同一行（`…節奏 ${pace}…`）一樣換：

```ts
  // 收掉這一場開場與每一步的報告，開場那一句接在最前面（FIX-scene-log；dev/adr/0082）
  const d = sceneDraft(state, p, 'scene.end', [...openingBeats(state, p), ...lead, ...p.beats, finalBeat], [...changes, foldChange(sceneFoldKey(p))], reason, `${END_NAME[reason]}。節奏 ${pace}，${band.name}。`)
```

- 其餘（`input`、`narration.results`、`clamps`、`attachActivityEnd`）不動。

### 2. `index.ts`：網內行程被強制結束時不收

`activity.end` 掛鉤（約第 801～807 行）回傳那一行換成：

```ts
      // 結算併進別人的報告，那一份沒有這一場的經過：不收這一場的每一步（FIX-scene-log；dev/adr/0082 第二節）
      return { changes: d.changes.filter((c) => c.op !== FOLD_OP), lines: d.narration?.results ?? [], launch: d.launch ?? [], ...(d.rewind ? { rewind: d.rewind } : {}) }
```

`FOLD_OP` 加進 `index.ts` 從 `'../../core'` 的 import（照字母順序）。

### 3. 既有測試

`engine/tests/shell/M4-scene-ai.test.ts` 第 204 行：每一步已經收掉了。

- 原本：`expect(a.state.reports.length).toBeGreaterThan(base + 4)`
- 改成：
  ```ts
  expect(a.state.reports.slice(base).map((r) => r.action)).toContain('scene.end') // 每一步結束時收掉（FIX-scene-log）
  ```
- 下一行的逐欄相同照舊。

## 乙、cpp-feature：輿論戰

### 1. `run.ts`：`Run.draft`

- import 那一行換成 `import { clamp, clone, deriveRng, foldBeats, foldChange, foldKey, meterOf, type Rng } from '../../core'`。
- `draft(...)`（約第 223 行）整個換成：

```ts
  /**
   * 這一份報告的草稿。不收掉戰役的（war 不是 null）帶 fold（這一場的鍵）；收掉戰役的（war: null）把這一場每一步的報告收掉，
   * 經過接在 timeline 前面，摘要照舊是這一步自己的拍子（FIX-scene-log；dev/adr/0082 第三節）。
   */
  draft(action: string, result: string, summary: string, o: { war?: War | null; extra?: Change[]; first?: Change[] } = {}): ReportDraft {
    const war = o.war === undefined ? this.w : o.war
    const key = foldKey('opinion', this.w.id)
    const closing = war === null
    const changes: Change[] = [...(o.first ?? []), ...this.changes, { op: WAR_OP, war: closing ? null : clone(war) }, ...(closing ? [foldChange(key)] : []), ...(o.extra ?? []), { op: 'rng', advance: 1 }]
    return {
      kind: 'broadcast', action, location: clone(this.state.location), ...(this.state.pc ? { actor: this.state.pc } : {}), party: [],
      timeline: closing ? [...foldBeats(this.state, key), ...this.beats] : this.beats, changes,
      outcome: { result, summary }, ...(this.plain.length > 0 ? { narration: { results: this.plain } } : {}), ...(closing ? {} : { fold: key }),
    }
  }
```

- `snapshot.take` 照舊是第一筆（`o.first` 在最前面）。
- 呼叫的地方（`start.ts`、`cards.ts`、`moves.ts`、`turn.ts`、`visit.ts`、`outsource.ts`）都不用改。

### 2. `lost.ts`：重來、回到階段開始也收

- import 那一行換成 `import { ActionBlocked, clone, foldBeats, foldChange, foldKey } from '../../core'`。
- `rewindDraft` 換成（選項那一拍放最後；呼叫它的 `retryWar`、`backToStage` 都已經確認有戰役）：

```ts
function rewindDraft(state: GameState, action: string, kind: string, summary: string, text: string, fresh: boolean, refund: string[] = []): ReportDraft {
  // 收掉這一場每一步的報告，經過接在前面；回去之後這一份標成被收回，日誌裡這一場只剩它（FIX-scene-log；dev/adr/0082 第三節）
  const key = foldKey('opinion', readWar(state)!.id)
  return {
    kind: 'broadcast', action, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
    timeline: [...foldBeats(state, key), { layer: 'meat', text, tag: action, data: { kind, ...(refund.length > 0 ? { refund } : {}) } }], changes: [foldChange(key)],
    outcome: { result: 'rewound', summary: text }, rewind: { kind, summary, ...(fresh ? { fresh: true } : {}) },
    narration: { results: [text] },
  }
}
```

### 3. 既有測試（照新規格改，只改這幾行）

- `engine/tests/features/M5-opinion.test.ts`
  - 第 959 行：日誌只剩結束那一份。
    - 改成：`expect(g.state.reports.map((r) => r.action).filter((a) => a?.startsWith('opinion.'))).toEqual(['opinion.end'])`
    - 行尾加註解 `// 每一步收進結束那一份（FIX-scene-log）`。
  - 第 1275 行：白名單的陣列加 `'report.fold'`。
    - 改成 `['uid', 'rng', 'opinion.war', 'snapshot.take', 'report.fold']`。
- `engine/tests/features/M5-opinion-face.test.ts` 第 475 行：被收回的是重來那一份，不再是 `opinion.start`。
  - 改成：
    ```ts
    expect(g.state.reports.filter((x) => x.action?.startsWith('opinion.')).map((x) => [x.action, x.retracted === true])).toEqual([['opinion.retry', true]]) // 每一步收進重來那一份（FIX-scene-log）
    ```
- `engine/tests/features/M7-media-followups.test.ts` 第 456、469、480 行：選項那一拍現在是最後一拍。
  - `d.timeline[0]!.data` 改成 `d.timeline.at(-1)!.data`。
  - 第 480 行的 `backToStage(g.k, g.state).timeline[0]!.data` 改成 `backToStage(g.k, g.state).timeline.at(-1)!.data`。

### 4. 甲乙都做完

- 跑 `npx vitest run --config vitest.pending.config.ts FIX-scene-log`：15 條全過。
- 把 `engine/tests/pending/FIX-scene-log.test.ts` 搬到 `engine/tests/features/FIX-scene-log.test.ts`。
  - 檔頭那一句「做完之後搬到……」拿掉。
  - import 的相對路徑不用改（同一層深）。
- dev/invariants.md：2749、2750 的「哪裡驗」改成 `tests/features/FIX-scene-log.test.ts`；那一節開頭的說明跟著改。
- 回歸（只跑這些，不跑整套）：
  ```
  npx vitest run tests/features/FIX-scene-log.test.ts tests/features/FIX-scene-said.test.ts tests/features/M2-scene.test.ts tests/features/M3-scene-sync.test.ts \
    tests/features/M4-scene-circles.test.ts tests/features/M4-scene-close.test.ts tests/features/M4-scene-net.test.ts tests/features/M4-scene-seats.test.ts \
    tests/features/M4-scene-solo.test.ts tests/features/M4-scene.whitebox.test.ts tests/features/M4-nightclass.test.ts tests/features/M4-night-resonance.test.ts \
    tests/features/M7-night-skills.test.ts tests/features/B033-night-bridge-req-without-bridge.test.ts tests/shell/M4-scene-ai.test.ts tests/shell/FIX-scene-said-narrate.test.ts \
    tests/features/M5-opinion.test.ts tests/features/M5-opinion-face.test.ts tests/features/M5-opinion-desk.test.ts tests/features/M5-opinion-walk.whitebox.test.ts \
    tests/features/M5-abilities-opinion.test.ts tests/features/M5-channel-opinion.test.ts tests/features/M5-commission-opinion.test.ts tests/features/M5-fixer-opinion.test.ts \
    tests/features/M5-skill-opinion-a.test.ts tests/features/M5-skill-opinion-b.test.ts tests/features/M5-live.test.ts tests/features/M5-live-slot.test.ts \
    tests/features/M5-live-houses.test.ts tests/features/M7-chains-a.test.ts tests/features/M7-chains-a-cast.test.ts tests/features/M7-media-followups.test.ts \
    tests/shell/M7-chains.test.ts tests/core/FIX-scene-log-fold.test.ts tests/smoke/m5.test.ts tests/core/layers.test.ts
  ```
- `npx tsc --noEmit`。`tests/long/formal-full-game.test.ts`、`tests/probe/commission-defeat.probe.test.ts` 寫這張時已經有型別錯（別的單造成的），不用管；回報時照實寫。

## 丙、cpp-ui

### 1. `ui/src/lib/engineView.ts`：`digest`

- 第 3 行從 `'@engine/src'` 的 import 加 `foldDigest`。
- `EngineLogEntry` 在 `hasText?: boolean` 後面加：

```ts
  /**
   * 戰報（FIX-scene-log；dev/adr/0082；UI.md 3.2 節）：這一則收掉了一段活動（戰鬥、成人場景、輿論戰）而且沒有正文時，引擎的 foldDigest：
   * 整場的經過一拍一行，網內的前面加「〔網〕」。有正文、不是結束那一則時沒有這個欄位
   */
  digest?: string[]
```

- `logEntryOf` 在 `if (paras.length > 0) entry.hasText = true` 後面加：

```ts
  // AI 關著（或正文還沒寫）時的戰報：收掉一段活動的那一則才有（FIX-scene-log）
  if (paras.length === 0) {
    const digest = foldDigest(report)
    if (digest) entry.digest = digest
  }
```

- `archiveRows` 不改（封存不留戰報；ADR 0082 第四節）。

### 2. `ui/src/components/LogView.vue`：畫戰報

- `<script setup>` 在 `summaryOf` 後面加：

```ts
/** 戰報（FIX-scene-log）：有 digest、沒有正文區（沒有正文、沒有即時正文）時才畫 */
const digestOf = (e: LogEntry | EngineLogEntry): string[] | null => ('digest' in e && e.digest?.length && !hasBody(e) ? e.digest : null)
```

- 模板裡摘要區（`data-log-summary-box`）的 `.chg` 那一塊後面、`</div>` 前面加：

```html
        <div v-if="digestOf(e)" class="digest" data-log-digest>
          <p v-for="(d, i) in digestOf(e)!" :key="'d' + i" data-log-digest-line>{{ d }}</p>
        </div>
```

- `<style scoped>` 加：

```css
.digest { margin-top: var(--space-2); color: var(--ink-2); font-size: var(--fs-sm); line-height: 1.6; }
.digest p { margin: 0; }
```

### 3. `ui/src/stores/engine.ts`（只改這四處）

- `OpinionEndCard` 在 `beats: string[]` 前面加：

```ts
  /** 結束那一份報告的 id（戰役結束之後 opinion.log() 讀它的每一拍；FIX-scene-log） */
  report: string
```

  `beats` 的註解改成「這一步自己的拍子（收進來的整場經過不列；FIX-scene-log）」。

- `recordOpinionEnd`：`opinionEnd.value = { … }` 裡
  - 加 `report: r.id,`；
  - `beats: r.timeline.map((b) => b.text)` 換成 `beats: r.timeline.filter((b) => b.tag !== FOLD_TAG).map((b) => b.text)`。
  - `FOLD_TAG` 加進第 4 行從 `'@engine/src'` 的 import。

- `sceneRun`：`const fresh = reportsAfter(game.state.reports, before)` 與下一行換成：

```ts
    // 結束那一份從這一步回報的報告找：做之前最新的那一則可能已經被收掉了（FIX-scene-log）；找不到才照舊往後找
    const end = r.reports.find((x) => x.action === 'scene.end') ?? reportsAfter(game.state.reports, before).find((x) => x.action === 'scene.end')
```

- `opinion.log()`：`if (from < 0) return []` 前面加戰役結束之後的路，整段換成：

```ts
    log: (): Array<{ id: string; action: string; text: string; tag: string | null }> => {
      void state.value
      // 戰役結束之後：每一步已經收進結束那一份（FIX-scene-log）；給結算卡那一份的每一拍
      if (!opinionFx.readWar(game.state)) {
        const card = opinionEnd.value
        const end = card ? game.state.reports.find((r) => r.id === card.report) : undefined
        return end ? end.timeline.map((b, i) => ({ id: `${end.id}.${i}`, action: end.action ?? '', text: b.text, tag: b.tag ?? null })) : []
      }
      const list = game.state.reports.filter((r) => !r.retracted)
      let from = -1
      for (let i = list.length - 1; i >= 0; i--) if (list[i]!.action === 'opinion.start') { from = i; break }
      if (from < 0) return []
      return list.slice(from).filter((r) => r.action?.startsWith('opinion.')).flatMap((r) => r.timeline.map((b, i) => ({ id: `${r.id}.${i}`, action: r.action ?? '', text: b.text, tag: b.tag ?? null })))
    },
```

- 註解「這一場開始以來的紀錄」後面補一句「戰役結束之後是結束那一份的每一拍」。
- `OpEnd.vue` 不用改：它列的 `end.beats` 已經只有這一步自己的拍子。

### 4. 既有測試

`ui/tests/scene/M2-ui-scene.test.ts` 第 53 行：略過之後開場那一份被收掉、多一份 `scene.end`，總數不一定變多。

- 原本：`expect(s.e.state.reports.length).toBeGreaterThan(before)`
- 改成：
  ```ts
  expect(s.e.state.reports.length).toBeGreaterThanOrEqual(before) // 開場那一份收進 scene.end（FIX-scene-log）
  ```

### 5. 做完

- 跑 `npx vitest run --config vitest.pending.config.ts FIX-scene-log`：6 條全過。
- 搬到 `ui/tests/fix/FIX-scene-log.test.ts`。
  - 檔頭那一句「做完之後搬到……」拿掉。
  - import 的相對路徑不用改（同一層深）。
- 改 dev/invariants.md 2751、2752 的路徑。
- 回歸（只跑這些）：
  ```
  npx vitest run tests/fix/FIX-scene-log.test.ts tests/fix/FIX-scene-said.test.ts tests/scene tests/opinion tests/log tests/ai/M5-ui-ai.test.ts
  ```
- `npx vue-tsc --noEmit`。

## 回報

（做的代理寫在這裡：改了哪些檔、測試結果、既有測試改了哪幾行、遇到的規格問題。）

## 總指揮審定（2026-12-09，設計與核心）

收下（ADR 0082、不變式 2746～2752）。對交回的問題：
1. 「這一場」面板與整場紀錄維持每個動作一句；主日誌收成一則已經符合使用者的要求，不另開單。
2. 重來、回到階段開始也收合：同意。
3. 網內行程被強制結束時不收：同意，維持。
4. 封存不留戰報：同意。
5. 媒體素材 `source.report` 與任務鏈樓層指到被收掉的報告：列入待修 0af。
6. 甲乙交 cpp-feature；丙等甲乙完成後交 cpp-ui。

## 總指揮審定（2026-12-09，甲乙丙）

三段都收下。引擎 69 檔 2310 條、介面 11 檔 211 條全過。0e 收尾。
