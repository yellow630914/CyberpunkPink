// 驗收：角色卡的療程狀態看的是哪個人（主角或名冊上的夥伴）。不變式 3706。
// 引擎的 bodyworkView 帶 who；沒有療程的人整塊不顯示。
// 跑法：在 ui/ 跑 npx vitest run tests/fixui/0jx-body-sheet.test.ts
import { describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import { joinChanges } from '@engine/src/features/roster'
import { Game, FakeProvider } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { makeActor } from '@engine/src/testkit'
import { useEngine } from '../../src/stores/engine'
import BodyworkStatus from '../../src/components/body/BodyworkStatus.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const MAP = {
  id: 'm_street', kind: 'street', size: [10, 5],
  sheets: [{
    id: 'street', name: '街', size: [10, 5],
    layout: ['##########', '#F.......#', 'E.1....2.E', '#........#', '##########'],
    cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '一號' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' }],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
  }],
}
const PACK = {
  id: 'body_sheet',
  content: {
    special_map: [MAP],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_street'] }],
    block: [{ id: 'b_street', district: 'd_hive', name: '診所街', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'sanatorium', name: '蜜腺療養院' } } }],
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
const CELLS = [{ field: 'bust_size', to: '爆' }]

async function start() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK] })
  expect(e.createCharacter(DRAFT)).toEqual([])
  const lin = makeActor({ id: LIN, name: '林', role: 'npc', gender: 'female', age: 27 } as never)
  expect(e.commit({ summary: '給東西', changes: [{ op: 'cred', delta: 80000 - e.money.cred }, { op: 'meter', kind: 'favor', key: 'nectar', set: 40 }, { op: 'actor.add', actor: lin }] as never })).toBeNull()
  const g = new Game({ features: allFeatures(), content: [CORE_PACK, PACK], fakeProvider: new FakeProvider() })
  expect(g.load(e.save())).toBeNull()
  expect(e.commit({ summary: '入隊', changes: [...joinChanges(g.k, e.state, LIN, { fixed: true }), { op: 'meter', kind: 'affinity', key: LIN, set: 60 }] as never })).toBeNull()
  expect((await e.world.arrive('b_street', 'F1')).status).toBe('applied')
  return { e, pinia }
}
async function render(pinia: ReturnType<typeof createPinia>, comp: Component, props: Record<string, unknown> = {}): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, props)
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}

describe('角色卡的療程狀態看的是誰', () => {
  it('夥伴有療程：看夥伴的卡顯示長合中，看主角的卡不顯示', async () => {
    const { e, pinia } = await start()
    expect(e.bodywork.course(CELLS, 'cred', LIN)).toBeNull()
    const lin = await render(pinia, BodyworkStatus, { who: LIN })
    expect(lin).toContain('data-card-growing')
    expect(lin).toContain('長合中')
    const self = await render(pinia, BodyworkStatus)
    expect(self).not.toContain('data-card-bodywork')
  })
  it('主角有療程：照舊顯示；看沒有療程的夥伴整塊不顯示', async () => {
    const { e, pinia } = await start()
    expect(e.bodywork.course(CELLS, 'cred')).toBeNull()
    const self = await render(pinia, BodyworkStatus)
    expect(self).toContain('data-card-growing')
    const lin = await render(pinia, BodyworkStatus, { who: LIN })
    expect(lin).not.toContain('data-card-bodywork')
  })
})
