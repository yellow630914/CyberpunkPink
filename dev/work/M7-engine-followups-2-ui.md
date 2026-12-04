# M7-engine-followups-2-ui

- 交給：cpp-ui
- 目標：把 M7-engine-followups-2 補的引擎介面接到畫面：預備技能的剩餘時效、擂台今天的對手與格子上的報名、任務鏈的名字、小任務一鍵指到便宜的來源、任務頁的世界書範圍、樣本情境讀資料、車站的掃描讀引擎的總強度。
- 規格出處：SKILLS 1.11（預備）；LEWD_SYSTEM 第 6 節（感官擂台）；PROMPTS 2.3（任務頁）、2.8（試跑的樣本）、2.13（小任務指到便宜的來源）、第 9 節（世界書的範圍）；DOWNTIME 6.2 節（閘門的掃描）；dev/adr/0024「實作補記：M7-engine-followups-2」。
- 相依：
  - 第 1～5、7、8 項：無（引擎已經做完）。
  - 第 6 項：等 **M7-prompt-samples**（cpp-data）做完、`PROMPT_SAMPLES` 進了 `@engine/data` 再做；那之前驗收測試的第 6 段會紅，照常回報。
- 可以改的路徑：
  - `ui/src/stores/engine.ts`（`abilities.prep.prepared`、`transit.stationScan`）
  - `ui/src/components/abilities/OutOfFight.vue`
  - `ui/src/dialogs/ArenaDialog.vue`、`ui/src/screens/MainScreen.vue`、`ui/src/data/demo/world.ts`、刪掉 `ui/src/data/demo/arena.ts`
  - `ui/src/lib/chainView.ts`、`ui/src/components/workshop/ChainsPage.vue`、`ui/src/components/workshop/TaskPage.vue`
  - `ui/src/lib/routeView.ts`、`ui/src/components/workshop/RoutePage.vue`
  - `ui/src/lib/promptEdit.ts`
  - `ui/src/data/prompts/samples.ts`
  - `ui/src/dialogs/TransitDialog.vue`
  - 舊測試裡用到被刪掉的東西的（`ui/tests/deferred/M7-deferred-entry.test.ts` 的 `ARENA_FOES`、`mainSrc` 的兩條字串）：改成讀今天的對手，意思不變。
  - 驗收測試：先把本檔最後的測試原文存成 `ui/tests/pending/M7-engine-followups-2-ui.test.ts`（確認它現在失敗），做完搬到 `ui/tests/fixui/M7-engine-followups-2-ui.test.ts`（import 的相對路徑不變）。
- 可以用的介面（引擎）：
  - `prepView(k, state, actor): PrepView[]`（`@engine/src/features/abilities`）：一筆 `{ id, name, hint, scope, into, key, keyNow, keyLabel, target, targetName, left }`。`left` 是引擎寫好的「剩多久」一句話（「下一場現實戰鬥用掉。」「這件委託結束之前的每一場內海戰鬥都有效。」「綁在另一件委託上，現在用不上。」），畫面照抄。
  - `arenaView(k, state, { stake?, grade? })`（`@engine/src/features/arena`）：**不給 `foes`** 時列今天的對手；回傳多 `today: ArenaToday[]`，每一列多 `today: ArenaToday | null`（`{ id, foe, name, text, grade }`）。`arenaToday(k, state)` 單獨取名單。格子上站在擂台時 `here.uses` 有 `{ id: 'arena.enter', name: '報名（<擂台名>）', block }`。
  - 內容種類 `arena_foe`：`{ id, foe, name?, text?, grades?, venues?, weight?, tags? }`（欄位表 `engine/data/schemas/arena_foe.json`）；`arena_rule.daily`（每天幾個，預設 5）。
  - `chainLabel(template)`（`@engine/src`）：任務鏈的中文名；每一條外殼登記的鏈的 `ChainTemplate.name` 都有寫。
  - `PromptTaskInfo.size`、`PromptTargetInfo.size`（`'L' | 'M' | 'S'`，槽沒有任務時是 `null`）；`TASK_SIZES`（`@engine/src`）。
  - `taskLoreOf(set, key): TaskLoreView`、`TASK_LORE_MODES`、`LORE_MODE_NAMES`（`@engine/src`）：`{ key, from, modes, modesSet, match, maxChars, budget, defaultBudget }`。`from` 是值實際寫在哪一個鍵（槽沒寫時退回任務那一格；都沒寫是 `null`）。
  - `samplesFor(PROMPT_SAMPLES, task)`、`PROMPT_SAMPLES`（`@engine/src`、`@engine/data`，後者等 M7-prompt-samples）。
  - `transitView(...).station.lines[]` 的 `scanTotal`（這一站閘門現在的掃描強度：線的 scan 加區域狀態，夾 0～3，清查時至少 1；和上車同一個函式）與 `sinkCheck`（清查的沉溺門檻，沒有是 `null`）。
- 不可以做的事：不改 `engine/**`；畫面不自己算剩多久、今天的對手、掃描強度（照引擎給的）；不在介面另寫任務鏈的中文名表。

## 要做的

1. **預備技能**（`stores/engine.ts` 的 `abilities.prep.prepared`）：改成 `void state.value; return game.state.pc ? prepView(game.k, game.state, game.state.pc) : []`（型別 `PrepView[]`，從 `@engine/src/features/abilities` import）。`OutOfFight.vue` 的「現在準備好的」每一列：名字、`left`（`<small data-prepared-left>`）、有對象時「對象 {{ targetName }}」、`keyNow` 是 true 時「綁在 {{ keyLabel }}」；`hint` 放進那一列的 `Hint`。刪掉 `SCOPE` 常數。
2. **擂台的今天的對手**：
   - `ArenaDialog.vue`：`view` 改成 `e.arena.view({ stake, ...(gradeNow ? { grade } : {}) })`（不給 `foes`）；`rows` 的名字用 `r.today?.name ?? r.quote?.foe.name ?? r.foe`，名字下面有 `r.today?.text` 時放一行 `<small data-foe-text>`；級別的標籤照舊用 `r.quote.grade`。對手那一段的 Hint 改成「今天的對手每天換一批（照存檔的種子，讀檔重來也一樣）」。刪掉 `ARENA_FOES` 的 import 與檔頭說示意名單的那一句。
   - 刪掉 `ui/src/data/demo/arena.ts`。示意世界包（`data/demo/world.ts`）的內容加 `arena_foe`：原本那五個敵人各一筆（id `af_demo_<n>`，`foe` 是原本的 id，`venues: ['fac_arena']`）。
   - `MainScreen.vue`：拿掉手動 push 的 `{ id: 'arena', … }` 那一項（引擎的格子項目 `arena.enter` 會由 `hereItems` 列出來，名字與原因是引擎的；不拿掉的話右欄會有兩項擂台，引擎那一項還會落到「這一項的畫面還沒有接上引擎」）；`runUse` 加一支 `else if (id === 'arena.enter') ui.openRoot('arena')`。原本那一項的戰績（`sub`）保留：`hereOpts` 把 `hereItems` 轉成選項時，`id === 'arena.enter'` 的那一項加上 `sub`（照舊用 `e.arena.options()` 的 `wins`、`losses`）。
3. **任務鏈的名字**（`lib/chainView.ts`）：刪掉 `CHAIN_NAMES` 與 `chainName`；`usedIn` 的每一筆多 `name: chainLabel(t)`。`TaskPage.vue` 的「用在哪」用 `u.name`；`ChainsPage.vue` 的按鈕與標題用 `chainLabel(t)`／`chainLabel(current)`。
4. **小任務一鍵指到便宜的來源**（PROMPTS 2.13）：
   - `lib/routeView.ts` 加 `export function smallTasks(ctx: Pick<PromptsCtx, 'tasks'>): string[]`（`size` 是 `'S'` 的任務 id，照 `ctx.tasks` 的順序）與 `export function routeSmallTo(taskSource: Record<string, string>, ctx: Pick<PromptsCtx, 'tasks'>, source: string): Record<string, string>`（回新的物件：每一個小任務的來源設成 `source`；`source` 是空字串時拿掉那幾個任務的設定；別的任務不動）。`RouteRow` 多 `size: TaskSize | null`。
   - `RoutePage.vue`：表格上面加一列「把小任務都指到」＋來源的下拉（`names`）＋按鈕（`data-route-small`），按了 `st.s.taskSource = routeSmallTo(st.s.taskSource, ws.ctx, 選的來源)`；每一列的名字旁邊放 `<small class="tag" data-route-size>大／中／小</small>`（`L` 大、`M` 中、`S` 小）。
5. **任務頁的世界書範圍**（PROMPTS 第 9 節）：
   - `lib/promptEdit.ts` 加 `export function withTaskLore(set: Promptset, key: string, lore: { modes?: string[]; maxChars?: number } | null): Promptset`：回新的提示詞組；`lore` 是 null 或兩個欄位都沒有時拿掉 `tasks[key].lore`（`tasks[key]` 空了也拿掉）；不改傳進來的那一份。
   - `TaskPage.vue` 在「前段與後段自訂」之前加一段 `<p class="setgrp">世界書的範圍</p>` 與 `<div data-task-lore>`：用 `taskLoreOf(ws.draft, tkey)` 的值畫四個勾選（`TASK_LORE_MODES`，名字 `LORE_MODE_NAMES`；`modesSet` 是 false 時全部勾著並標「沒有限制」）與一格字數上限（`maxChars`，空的是不限，旁邊寫 `預算 {{ budget }} 字`）；`from` 和 `tkey` 不同時加一行「照「{{ from }}」的設定」。改了就 `ws.edit((s) => withTaskLore(s, tkey, …))`；四個都勾回去時寫 `modes` 為 undefined。
6. **樣本情境讀資料**（等 M7-prompt-samples）：`data/prompts/samples.ts` 改成 `export const samplesOf = (task: string): TrialSample[] => samplesFor(PROMPT_SAMPLES, task)`，刪掉 `TRIAL_SAMPLES`。檔頭註解改成「資料在 engine/data/prompts/samples/」。
7. **車站的掃描**（DOWNTIME 6.2 節）：拿掉 `stores/engine.ts` 的 `transit.stationScan`；`TransitDialog.vue` 每一條線的提示改用 `line.scanTotal`（「進站要過掃描（強度 {{ line.scanTotal }}）」，0 不寫），`data-station-scan` 那一行改成每一條線自己的：`line.scanTotal !== line.scan` 時寫「這站{{ 加掃或減掃 }}（區域狀態）」，`line.sinkCheck !== null` 時寫「鎮溺隊清查」。
8. 檔頭與函式的註解照新的資料來源改（不要留「引擎沒有今天的對手」「示意名單」這類過時的句子）。

## 驗收

`ui/tests/pending/M7-engine-followups-2-ui.test.ts`（下面的原文）全過（第 6 段等 M7-prompt-samples）；`ui/tests/deferred/M7-deferred-entry.test.ts` 改過之後照樣過；`npx vue-tsc --noEmit`、`npm run build` 過。

## 完成時回報

改了哪些檔、測試結果、畫面上和這張工單寫的不一樣的地方與原因。

## 驗收測試原文（存成 `ui/tests/pending/M7-engine-followups-2-ui.test.ts`）

```ts
// 驗收：dev/work/M7-engine-followups-2-ui.md（cpp-ui）。引擎補的介面接到畫面。引擎用真的（AI 關著），內容是示意世界包。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { Promptset } from '@engine/src'
import { chainLabel, samplesFor, taskLoreOf } from '@engine/src'
import * as DATA from '@engine/data'
import { useEngine } from '../../src/stores/engine'
import { DRAFT } from '../commission/fixtures'
import { demoPack } from '../../src/data/demo'
import { usedIn } from '../../src/lib/chainView'
import { routeSmallTo, smallTasks } from '../../src/lib/routeView'
import { withTaskLore } from '../../src/lib/promptEdit'
import { samplesOf } from '../../src/data/prompts/samples'
import OutOfFight from '../../src/components/abilities/OutOfFight.vue'
import ArenaDialog from '../../src/dialogs/ArenaDialog.vue'
import mainSrc from '../../src/screens/MainScreen.vue?raw'
import arenaSrc from '../../src/dialogs/ArenaDialog.vue?raw'
import chainSrc from '../../src/lib/chainView.ts?raw'
import taskPageSrc from '../../src/components/workshop/TaskPage.vue?raw'
import routePageSrc from '../../src/components/workshop/RoutePage.vue?raw'
import transitSrc from '../../src/dialogs/TransitDialog.vue?raw'
import engineSrc from '../../src/stores/engine.ts?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Eng = ReturnType<typeof useEngine>
type Rec = Record<string, unknown>
const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
async function render(pinia: ReturnType<typeof createPinia>, comp: Component, props: Rec = {}): Promise<string> {
  const r = router()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, { entryId: 1, ...props })
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
function start(): { e: Eng; pinia: ReturnType<typeof createPinia> } {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed: 7, draft: DRAFT as never })).toEqual([])
  e.setAi({ useAi: false })
  return { e, pinia }
}
function arenaSpot(): { block: string; marker: string } {
  const blk = ((demoPack().content as Rec).block as Array<{ id: string; facilities?: Record<string, { type: string }> }>).find(b => Object.values(b.facilities ?? {}).some(f => f.type === 'fac_arena'))!
  return { block: blk.id, marker: Object.entries(blk.facilities!).find(([, f]) => f.type === 'fac_arena')![0] }
}
beforeEach(() => setActivePinia(createPinia()))

describe('1 預備技能的剩餘時效', () => {
  it('store 回引擎的 prepView（有 left、hint）；OutOfFight 列出 left', async () => {
    const { e, pinia } = start()
    const pc = e.state.pc!
    const mine = e.skills.mine()
    e.ledger([{ op: 'actor.ext', id: pc, key: 'abilities', value: { ...mine, learned: [...new Set([...mine.learned, 'sk_gunner_gun_care'])], equipped: [...new Set([...mine.equipped, 'sk_gunner_gun_care'])], prepared: [{ id: 'sk_gunner_gun_care', scope: 'next_battle' }] } } as never])
    const p = e.abilities.prep.prepared()
    expect(p).toHaveLength(1)
    expect(p[0]).toMatchObject({ id: 'sk_gunner_gun_care', name: '擦槍', left: '下一場現實戰鬥用掉。' })
    expect(typeof p[0]!.hint).toBe('string')
    expect(engineSrc).toContain('prepView(')
    const h = await render(pinia, OutOfFight)
    expect(h).toContain('data-prepared-left')
    expect(h).toContain('下一場現實戰鬥用掉。')
  })
})

describe('2 擂台今天的對手與格子上的報名', () => {
  it('示意包有 arena_foe；對話框列今天的對手（不再讀示意的固定名單）', async () => {
    const { e, pinia } = start()
    expect(((demoPack().content as Rec).arena_foe as unknown[]).length).toBeGreaterThanOrEqual(5)
    const s = arenaSpot()
    expect((await e.world.arrive(s.block, s.marker)).status).toBe('applied')
    const v = e.arena.view({ stake: 0 })!
    expect(v.today.length).toBeGreaterThan(0)
    expect(v.rows.map(r => r.foe)).toEqual(v.today.map(t => t.foe))
    const h = await render(pinia, ArenaDialog)
    expect(h.match(/data-foe-id=/g)).toHaveLength(v.today.length)
    expect(arenaSrc).not.toContain('data/demo/arena')
    const files = import.meta.glob('../../src/data/demo/*.ts')
    expect(Object.keys(files).some(f => f.endsWith('/arena.ts'))).toBe(false)
  })
  it('主畫面：擂台的入口是引擎的格子項目 arena.enter（不再自己 push 一項）', async () => {
    const { e } = start()
    const s = arenaSpot()
    expect((await e.world.arrive(s.block, s.marker)).status).toBe('applied')
    const uses = (e.world.grid() as unknown as { here: { uses: Array<{ id: string }> } }).here.uses
    expect(uses.filter(u => u.id === 'arena.enter')).toHaveLength(1)
    expect(mainSrc).toContain("id === 'arena.enter'")
    expect(mainSrc).not.toMatch(/mine\.push\(\{ id: 'arena'/)
  })
})

describe('3 任務鏈的名字讀引擎', () => {
  it('沒有介面自己的名字表；usedIn 帶 name，就是 chainLabel', () => {
    const { e } = start()
    expect(chainSrc).not.toContain('CHAIN_NAMES')
    const templates = e.prompts.chains()
    const u = usedIn(templates, 'narrate')
    expect(u.length).toBeGreaterThan(0)
    for (const x of u) expect(x.name).toBe(chainLabel(templates.find(t => t.chain === x.chain)!))
    expect(taskPageSrc).toContain('u.name')
  })
})

describe('4 小任務一鍵指到便宜的來源', () => {
  const ctx = { tasks: new Map([['narrate', { size: 'L' }], ['reward', { size: 'S' }], ['relate', { size: 'S' }], ['judge', { size: 'M' }]]) } as never
  it('smallTasks 只列 S；routeSmallTo 只改小任務、空字串是拿掉、不改傳進來的', () => {
    expect(smallTasks(ctx)).toEqual(['reward', 'relate'])
    const before = { narrate: 'main', reward: 'x' }
    const after = routeSmallTo(before, ctx, 'cheap')
    expect(after).toEqual({ narrate: 'main', reward: 'cheap', relate: 'cheap' })
    expect(before).toEqual({ narrate: 'main', reward: 'x' })
    expect(routeSmallTo(after, ctx, '')).toEqual({ narrate: 'main' })
    expect(routePageSrc).toContain('data-route-small')
    expect(routePageSrc).toContain('data-route-size')
  })
})

describe('5 任務頁的世界書範圍', () => {
  it('withTaskLore 寫進 tasks[鍵].lore、null 拿掉、不改傳進來的；TaskPage 讀 taskLoreOf', () => {
    const base = { format: 'cpp-promptset', name: 'x', tasks: { narrate: { pre: 'p' } } } as unknown as Promptset
    const a = withTaskLore(base, 'narrate', { modes: ['keyword'], maxChars: 500 })
    expect(taskLoreOf(a, 'narrate')).toMatchObject({ modes: ['keyword'], modesSet: true, maxChars: 500, from: 'narrate' })
    expect((base as unknown as { tasks: Rec }).tasks.narrate).toEqual({ pre: 'p' })
    const b = withTaskLore(a, 'narrate', null)
    expect(((b as unknown as { tasks: Record<string, Rec> }).tasks.narrate)).toEqual({ pre: 'p' })
    expect(taskPageSrc).toContain('taskLoreOf')
    expect(taskPageSrc).toContain('data-task-lore')
  })
})

describe('6 樣本情境讀資料（等 M7-prompt-samples）', () => {
  it('samplesOf 就是 samplesFor(PROMPT_SAMPLES)；narrate 有兩到三個', () => {
    const SAMPLES = (DATA as unknown as { PROMPT_SAMPLES?: Record<string, unknown[]> }).PROMPT_SAMPLES
    expect(SAMPLES).toBeDefined()
    expect(samplesOf('narrate')).toEqual(samplesFor(SAMPLES, 'narrate'))
    expect(samplesOf('narrate').length).toBeGreaterThanOrEqual(2)
  })
})

describe('7 車站的掃描讀引擎的總強度', () => {
  it('沒有 stationScan；TransitDialog 讀 scanTotal、sinkCheck', () => {
    expect(engineSrc).not.toContain('stationScan')
    expect(transitSrc).toContain('scanTotal')
    expect(transitSrc).toContain('sinkCheck')
  })
})
```
