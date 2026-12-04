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
