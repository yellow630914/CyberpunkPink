// UI-TUNING-1 第 1、2 項：調校要指定人（選人清單是引擎的 targetChoices）、焊死的槽與「換成一般版」。引擎用真的；內容是測試自帶的最小資料。
// 畫面用伺服器端渲染轉成 HTML 檢查；「點按鈕」就是呼叫 store 的 tuning 動作（元件的 onclick 只是接上它們）。
// 跑法：在 ui/ 跑 npx vitest run tests/body/UI-TUNING-1.test.ts。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack, Feature } from '@engine/src'
import { FakeProvider, Game, effectCtx } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { targetChoices } from '@engine/src/features/tuning'
import { useEngine } from '../../src/stores/engine'
import EventDialog from '../../src/dialogs/EventDialog.vue'
import TuningPanel from '../../src/components/body/TuningPanel.vue'
import { BRIDGE_PACK, giveBridge } from '../helpers/giveBridge'
import { person } from '../commission/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, unknown>
type Eng = ReturnType<typeof useEngine>

const MAP = {
  id: 'm_ut', kind: 'street', size: [6, 3],
  sheets: [{
    id: 'street', name: '街', size: [6, 3], layout: ['#F...#', 'E.12.E', '######'],
    cells: [{ id: 'F1', at: [1, 0], mark: 'F', name: '一號' }, { id: 'E1', at: [0, 1], mark: 'E', name: '西口' }, { id: 'E2', at: [5, 1], mark: 'E', name: '東口' }],
    spots: [{ id: '!1', at: [2, 1], cover: 'sparse' }, { id: '!2', at: [3, 1], cover: 'dense' }],
  }],
}
const PACK = {
  id: 'ui_tuning_1',
  content: {
    special_map: [MAP],
    facility_type: [{ id: 'fac_tune_u', name: '調校診所', tuning: { install: true } }],
    district: [{ id: 'd_ut', name: '測區', grade: 1, blocks: ['b_ut'] }],
    block: [{ id: 'b_ut', district: 'd_ut', name: '診所街', kind: 'block', map: 'm_ut', exits: {}, facilities: { F1: { type: 'fac_tune_u', name: '調校診所' } } }],
    event: [{ id: 'ev_ut_text', name: '門口', scope: 'home', triggers: ['home'], text: '$pc 站在診所門口，$pc 的影子很長。', options: [{ id: 'o1', text: '叫 $pc 進去。', outcomes: { any: [] } }, { id: 'o2', text: '叫 $pc 走。', need: [{ kind: 'flag', key: 'never_u' }], show_locked: '$pc 不肯走。', outcomes: { any: [] } }] }],
    tuning: [
      { id: 'tn_dog', name: '忠犬', desc: '眼裡只有一個人。', target: 'person', effects: [{ check: { vs: '$target' }, amount: 4 }] },
      { id: 'tn_echo', name: '共鳴', desc: '和隊友連在一起。', target: 'ally', effects: [{ check: { tags: ['carry'] }, amount: 2 }] },
      { id: 'tn_still', name: '靜水', desc: '一般的。', effects: [] },
      { id: 'tn_endless', name: '渴求・Endless', desc: '拔不掉。', effects: [] },
      { id: 'tn_crave', name: '渴求', desc: '一般版。', effects: [] },
    ],
  },
} as unknown as ContentPack

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
/** 替身：做完 ui.test_open 就開 ev_ut_text（引擎放行之後就是它自己開） */
const OPEN_EVENT: Feature = {
  id: 'ut_open_event',
  install(k) {
    k.hooks.on('report.after', 'ut_open_event', ({ report }) => (report.action === 'ui.test_open' ? [{
      kind: 'event', action: 'stub.launch', location: { ...report.location }, party: [], timeline: [], changes: [],
      outcome: { result: 'ok', summary: '門口出了事。' }, launch: [{ kind: 'event', setup: { event: 'ev_ut_text' }, origin: { by: 'test' } }],
    }] : undefined))
  },
}

async function start(seed = 7) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed, testContent: [PACK, BRIDGE_PACK], testFeatures: [OPEN_EVENT] })
  expect(e.createCharacter(DRAFT)).toEqual([])
  e.ledger([{ op: 'cred', delta: 90000 - e.money.cred }, { op: 'cash', delta: 0 - e.money.cash }])
  expect(giveBridge(e as never)).toBeNull()
  expect(e.commit({
    summary: '兩個人', action: 'ui.test_people',
    changes: [person('npc_a', '阿青'), person('npc_b', '小白')].map((a) => ({ op: 'actor.add', actor: a })) as never[],
  }, { attach: true })).toBeNull()
  expect(e.commit({ summary: '小白進隊', changes: [{ op: 'party', id: 'npc_b' }] as never })).toBeNull()
  expect((await e.world.arrive('b_ut', 'F1')).status).toBe('applied')
  return { e, pinia }
}
const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
async function render(pinia: ReturnType<typeof createPinia>, comp: object): Promise<string> {
  const r = router()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp)
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;')
const text = (h: string) => h.replace(/<[^>]+>/g, '')
const oracle = (e: Eng) => {
  const g = new Game({ features: allFeatures(), content: [CORE_PACK, PACK, BRIDGE_PACK], fakeProvider: new FakeProvider() })
  expect(g.load(e.save())).toBeNull()
  return g
}
/** 用內建的來源套效果（焊死是效果 tuning_fuse）；變更是另一個引擎算的，這邊只是 commit */
function fx(e: Eng, effects: Rec[]): void {
  const g = oracle(e)
  const ctx = effectCtx(g.k, g.state, { source: 'builtin', actor: g.state.pc! })
  expect(g.k.effects.validate(effects as never, ctx)).toEqual([])
  const res = g.k.effects.resolve(effects as never, ctx)
  expect(res.errors).toEqual([])
  expect(e.commit({ summary: '測試的效果', changes: res.changes })).toBeNull()
}

beforeEach(() => setActivePinia(createPinia()))

describe('指定的人', () => {
  it('要指定人的調校：清單等於引擎的 targetChoices；沒選人 installBlock 是引擎的原因；選了才裝上，槽顯示指定的人', async () => {
    const { e, pinia } = await start()
    const g = oracle(e)
    const choices = e.tuning.targetChoices('person')
    expect(choices).toEqual(targetChoices(g.k, g.state, g.state.pc!, 'person'))
    expect(choices[0]!.id).toBe('npc_b')
    expect(choices.map((c) => c.id)).toContain('npc_a')
    expect(choices.map((c) => c.id)).not.toContain(e.pc!.id)
    expect(e.tuning.targetChoices('ally').map((c) => c.id)).toContain('npc_b')
    expect(e.tuning.targetChoices('ally').map((c) => c.id)).not.toContain('npc_a')
    expect(e.tuning.list().find((t) => t.id === 'tn_dog')!.target).toBe('person')
    expect(e.tuning.list().find((t) => t.id === 'tn_still')!.target).toBeUndefined()
    expect(e.tuning.installBlock('tn_dog')).toMatch(/指定/)
    const h = await render(pinia, TuningPanel)
    expect(h).toContain('data-install="tn_dog"')
    expect(h).not.toContain('data-target-picker')
    expect(e.tuning.install('tn_dog', 'npc_a')).toBeNull()
    const slot = e.tuning.view()!.slots.find((s) => s.id === 'tn_dog')!
    expect(slot.target).toEqual({ id: 'npc_a', name: '阿青' })
    const after = await render(pinia, TuningPanel)
    expect(text(after)).toContain('指定：阿青')
    // 不合格的人引擎擋下（自己、不在隊上的 ally）
    expect(e.tuning.installBlockFor('tn_echo', 'npc_a')).toMatch(/隊/)
  })
})

describe('焊死與換成一般版', () => {
  const fuse = (e: Eng, dc: number) => fx(e, [{ kind: 'tuning', id: 'tn_endless' }, { kind: 'tuning_fuse', id: 'tn_endless', to: 'tn_crave', dc }])

  it('焊死的槽顯示引擎的那一句，沒有「拆」，有「換成」鈕與價錢、時間、DC、機率（都是引擎的 swapQuote）', async () => {
    const { e, pinia } = await start()
    fuse(e, 1)
    const slot = e.tuning.view()!.slots.find((s) => s.id === 'tn_endless')!
    expect(slot.fused!.text).toContain('焊死')
    expect(e.tuning.removeBlock('tn_endless')).toBeTruthy()
    const q = e.tuning.swapQuote('tn_endless')!
    expect(q.to_name).toBe('渴求')
    const h = await render(pinia, TuningPanel)
    expect(h).toContain('data-fused')
    expect(text(h)).toContain(slot.fused!.text)
    expect(h).not.toContain('data-remove')
    expect(h).toContain('data-swap')
    const t = text(h)
    expect(t).toContain('換成「渴求」')
    expect(t).toContain(`DC ${q.dc}`)
    expect(t).toContain(`${q.minutes} 分鐘`)
    expect(t).toContain(`成功率 ${Math.round(q.chance * 100)}%`)
    // 一般的槽照舊有「拆」、沒有換成
    expect(e.tuning.install('tn_still')).toBeNull()
    const h2 = await render(pinia, TuningPanel)
    expect(h2).toContain('data-remove')
  })

  it('換成功（swapped）：槽換成 to、錢扣、焊死沒了', async () => {
    const { e } = await start()
    fuse(e, 1)
    const q = e.tuning.swapQuote('tn_endless')!
    expect(e.tuning.swapBlock('tn_endless')).toBeNull()
    const before = e.money.cred
    const r = e.tuning.swap('tn_endless')
    expect(r).toEqual({ why: null, result: 'swapped' })
    const slots = e.tuning.view()!.slots
    expect(slots.some((s) => s.id === 'tn_crave')).toBe(true)
    expect(slots.some((s) => s.id === 'tn_endless')).toBe(false)
    expect(slots.every((s) => !s.fused)).toBe(true)
    expect(e.money.cred).toBe(before - q.price)
  })

  it('檢定沒過（failed）：槽不變、錢照扣、還焊著', async () => {
    const { e } = await start()
    fuse(e, 40)
    const q = e.tuning.swapQuote('tn_endless')!
    expect(q.chance).toBeLessThan(0.5)
    const before = e.money.cred
    const r = e.tuning.swap('tn_endless')
    expect(r.why).toBeNull()
    expect(r.result).toBe('failed')
    const slot = e.tuning.view()!.slots.find((s) => s.id === 'tn_endless')!
    expect(slot.fused).toBeTruthy()
    expect(e.money.cred).toBe(before - q.price)
  })

  it('不在調校診所：換成的按鈕灰掉，原因是引擎的 swapBlock', async () => {
    const { e, pinia } = await start()
    fuse(e, 1)
    expect((await e.world.arrive('b_ut')).status).toBe('applied')
    const why = e.tuning.swapBlock('tn_endless')
    expect(why).toBeTruthy()
    const h = await render(pinia, TuningPanel)
    expect(h).toContain('data-swap')
    expect(h).toMatch(/aria-disabled="true"[^>]*data-swap/)
    expect(h).toContain(esc(why!))
  })
})

describe('事件文字的代號（第 4 項）', () => {
  it('AI 關閉：事件正文、選項、鎖著的原因都沒有 $ 代號，介面直接顯示引擎換好的字（沒有另外換）', async () => {
    const { e, pinia } = await start()
    e.setAi({ useAi: false })
    expect(e.commit({ summary: '開事件', action: 'ui.test_open', changes: [] })).toBeNull()
    const v = e.event.view()!
    expect(v.event).toBe('ev_ut_text')
    expect(v.text).not.toContain('$')
    expect(v.options.every((o) => !o.text.includes('$') && !(o.locked ?? '').includes('$'))).toBe(true)
    expect(v.text).toContain(e.pc!.name)
    const h = text(await render(pinia, EventDialog))
    expect(h).not.toContain('$')
    expect(h).toContain(v.text)
    expect(h).toContain(v.options[0]!.text)
    expect(h).toContain(v.options[1]!.locked!)
  })
})
