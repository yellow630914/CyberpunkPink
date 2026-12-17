// 驗收：路線圖高優先第 3、4 項的介面（夥伴的療程與手術、車庫生技）。規則都是引擎的（features/bodywork）；這裡確認畫面接了該接的資料。
// 不變式 3699：療程與手術的對象清單是引擎的 bodyPatients（主角＋名冊上的夥伴），同意不夠的灰掉並寫引擎的原因句；報價、開始、停止都帶 who；
//   車庫（source garage）不顯示手術分頁與受體，報價寫「便宜、快、可能變異（N%）」。
// 跑法：在 ui/ 跑 npx vitest run tests/fixui/high-body-ui.test.ts
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import { FakeProvider, Game } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import * as bodywork from '@engine/src/features/bodywork'
import { joinChanges } from '@engine/src/features/roster'
import { makeActor } from '@engine/src/testkit'
import { useEngine } from '../../src/stores/engine'
import ClinicDialog from '../../src/dialogs/ClinicDialog.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, unknown>
type Eng = ReturnType<typeof useEngine>

const MAP = {
  id: 'm_street', kind: 'street', size: [10, 5],
  sheets: [{
    id: 'street', name: '街', size: [10, 5],
    layout: ['##########', '#F.F.....#', 'E.1....2.E', '#........#', '##########'],
    cells: [
      { id: 'F1', at: [1, 1], mark: 'F', name: '一號' }, { id: 'F2', at: [3, 1], mark: 'F', name: '二號' },
      { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' },
    ],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
  }],
}
const PACK = {
  id: 'high_body_ui',
  content: {
    special_map: [MAP],
    facility_type: [{ id: 'fan_garage', name: '同人車庫', bodywork: { garage: true } }],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_street'] }],
    block: [{ id: 'b_street', district: 'd_hive', name: '診所街', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'sanatorium', name: '蜜腺療養院' }, F2: { type: 'fan_garage', name: '同人車庫' } } }],
    npc: [{ id: 'npc_lin', name: '林', kind: 'citizen', age: 27, gender: 'female', guard: 14, wealth: 1, haunts: [{ district: 'd_hive', block: 'b_street' }] }],
  },
} as unknown as ContentPack

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
const LIN = 'npc_lin'

function start(o: { affinity?: number; at?: 'F1' | 'F2' } = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK] })
  expect(e.createCharacter(DRAFT)).toEqual([])
  const pc = e.pc!.id
  const lin = makeActor({ id: LIN, name: '林', role: 'npc', gender: 'female', age: 27 } as never)
  expect(e.commit({
    summary: '給東西', changes: [
      { op: 'cred', delta: 80000 - e.money.cred },
      { op: 'meter', kind: 'favor', key: 'nectar', set: 40 },
      { op: 'actor.add', actor: lin },
    ] as never,
  })).toBeNull()
  expect(e.commit({ summary: '入隊', changes: [...joinChanges(oracle(e).k, e.state, LIN, { fixed: true }), { op: 'meter', kind: 'affinity', key: LIN, set: o.affinity ?? 60 }] as never })).toBeNull()
  return { e, pinia, pc, go: () => stand(e, o.at ?? 'F1') }
}
/** 引擎的對照組：把現在的存檔讀進另一個 Game，拿它的 k 與 state 直接問引擎 */
function oracle(e: Eng): Game {
  const g = new Game({ features: allFeatures(), content: [CORE_PACK, PACK], fakeProvider: new FakeProvider() })
  expect(g.load(e.save())).toBeNull()
  return g
}
async function stand(e: Eng, at: 'F1' | 'F2'): Promise<void> {
  const r = await e.world.arrive('b_street', at)
  expect(r.status).toBe('applied')
}
async function render(pinia: ReturnType<typeof createPinia>, comp: Component, props: Rec = {}): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, props)
  app.use(pinia)
  app.use(r)
  return renderToString(app)
}
const clean = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '')
const text = (s: string) => clean(s).replace(/<[^>]+>/g, '')
const CELLS = [{ field: 'bust_size', to: '爆' }]

beforeEach(() => setActivePinia(createPinia()))

describe('對象清單', () => {
  it('store 的 patients 就是引擎的 bodyPatients；同意不夠的有引擎的原因句', async () => {
    const { e, go } = start({ affinity: 10 })
    await go()
    const list = e.bodywork.patients()
    expect(list.map((p) => p.id)).toContain(LIN)
    expect(list.find((p) => p.id === LIN)!.need.course).toBeGreaterThan(10)
    const g = oracle(e)
    expect(e.bodywork.patientBlock(LIN, 'course')).toBe(bodywork.companionProblem(g.k, g.state, bodywork.bodyworkRule(g.k), 'course', LIN))
    expect(e.bodywork.patientBlock(LIN, 'course')).not.toBeNull()
  })
  it('畫面列主角與夥伴；同意不夠的灰掉並寫原因，夠的不灰', async () => {
    const low = start({ affinity: 10 })
    await low.go()
    const h = clean(await render(low.pinia, ClinicDialog, { entryId: 1, tab: 'course' }))
    expect(h).toContain('data-who-pick')
    expect(h).toMatch(/data-who="self"/)
    expect(h).toMatch(/is-unavailable[^>]*data-who="npc_lin"|data-who="npc_lin"[^>]*is-unavailable|is-unavailable[^"]*"[^>]*data-who="npc_lin"/)
    expect(text(h)).toContain(low.e.bodywork.patientBlock(LIN, 'course')!)
    const ok = start({ affinity: 60 })
    await ok.go()
    const h2 = clean(await render(ok.pinia, ClinicDialog, { entryId: 1, tab: 'course' }))
    expect(h2).not.toMatch(/data-who-reason="npc_lin"/)
    expect(h2).not.toMatch(/is-unavailable[^>]*data-who="npc_lin"/)
  })
})

describe('帶 who', () => {
  it('報價、開始、停止都帶 who：療程記在夥伴身上，主角沒有', async () => {
    const { e, pc, go } = start({ affinity: 60 })
    await go()
    const g = oracle(e)
    const q = e.bodywork.quote(CELLS, LIN)
    expect(q).toEqual(bodywork.courseQuote(g.k, g.state, CELLS, LIN))
    expect(typeof q).not.toBe('string')
    expect(e.bodywork.courseBlock(CELLS, 'cred', LIN)).toBeNull()
    expect(e.bodywork.course(CELLS, 'cred', LIN)).toBeNull()
    expect(e.bodywork.view(LIN)!.course).not.toBeNull()
    expect(e.bodywork.view()!.course).toBeNull()
    expect(e.bodywork.running(LIN)).not.toBeNull()
    expect(e.bodywork.patients().find((p) => p.id === LIN)!.hasCourse).toBe(true)
    expect(e.bodywork.stopBlock(LIN)).toBeNull()
    expect(e.bodywork.stop(LIN)).toBeNull()
    expect(e.bodywork.view(LIN)!.course).toBeNull()
    void pc
  })
  it('手術的報價與草稿帶 who；同意不夠時是引擎的原因', async () => {
    const { e, go } = start({ affinity: 45 })
    await go()
    const plan = { organs: ['penis', 'vulva'] } as never
    const g = oracle(e)
    const why = e.bodywork.surgeryQuote(plan, LIN)
    expect(typeof why).toBe('string')
    expect(why).toBe(bodywork.surgeryQuote(g.k, g.state, plan, LIN))
    expect(e.bodywork.surgeryBlock(plan, 'cred', LIN)).not.toBeNull()
  })
  it('選了夥伴，畫面上進行中的療程看的是他的', async () => {
    const { e, pinia, go } = start({ affinity: 60 })
    await go()
    expect(e.bodywork.course(CELLS, 'cred', LIN)).toBeNull()
    const self = clean(await render(pinia, ClinicDialog, { entryId: 1, tab: 'course' }))
    expect(self).not.toMatch(/data-progress/)
    expect(self).toMatch(/data-who="npc_lin"[^>]*>[^<]*林[^<]*<small[^>]*>・療程中/)
  })
})

describe('車庫', () => {
  it('不顯示手術分頁與受體；報價寫便宜、快、可能變異與機率', async () => {
    const { e, pinia, go } = start({ at: 'F2' })
    await go()
    const v = e.bodywork.view()!
    expect(v.here!.source).toBe('garage')
    expect(v.surgeryOffered).toBe(false)
    expect(v.receptorNeeded).toBe(false)
    const h = clean(await render(pinia, ClinicDialog, { entryId: 1, tab: 'course' }))
    expect(h).not.toMatch(/>手術</)
    expect(h).not.toMatch(/data-receptor/)
    const q = e.bodywork.quote(CELLS) as bodywork.CourseQuote
    expect(q.source).toBe('garage')
    const h2 = text(await render(pinia, ClinicDialog, { entryId: 1, tab: 'course', cells: 'bust_size:爆' }))
    expect(h2).toContain('便宜、快、可能變異')
    expect(h2).toContain(`${q.mutationPct}%`)
  })
})
