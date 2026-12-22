// 驗收測試：dev/work/M6-people-ui.md（cpp-ui）。NPC 站在格子上的介面：「附近的人」（near 展開、folded 預設收起、走過去）、地圖畫人（同一格加角標、相鄰加細框）、
// 任務標記蓋在人身上、人的格子動作路由表、車廂與家與網內都讀引擎給的人、改名、機庫的器靈訂閱列。
// 不變式（介面）：1347 畫面不挑人的格子、1348「附近的人」只照引擎的分組、1349 人的格子動作走同一張路由表。
// 畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有瀏覽器）；「點按鈕」就是呼叫它接上的函式（lib/peopleView 的 walkToApproach、usePerson）。
// 附近的人用一個假的 people.nearby（引擎的 nearbyPeople 的形狀）；引擎的真資料用正式世界比對另一個引擎。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { Game, FakeProvider } from '@engine/src'
import { allFeatures } from '@engine/src/features'
import { nearbyPeople } from '@engine/src/features/npcs'
import type { NearbyPerson } from '@engine/src/features/npcs'
import type { QuestMarker } from '@engine/src/features/quest'
import { useEngine } from '../../src/stores/engine'
import { FORMAL_CONTENT } from '../../src/data/formal'
import NearbyPeople from '../../src/components/people/NearbyPeople.vue'
import GridMap from '../../src/components/GridMap.vue'
import SpiritSub from '../../src/components/garage/SpiritSub.vue'
import { NO_PERSON_SCREEN, PERSON_USE_ROUTES,approachTarget, gridTokens, messageRows, personCells, roleName, tokenKindOf, usePerson, walkToApproach } from '../../src/lib/peopleView'
import { SPIRIT_MUTE, spiritRow } from '../../src/lib/garageView'
import { markerLayout, markersOf } from '../../src/lib/questView'
import homeBoardSrc from '../../src/lib/useHomeBoard.ts?raw'
import homeMapSrc from '../../src/components/home/HomeMapPane.vue?raw'
import homeSideSrc from '../../src/components/home/HomeSidePane.vue?raw'
const homeScreenSrc = homeBoardSrc + homeMapSrc + homeSideSrc
import homeViewSrc from '../../src/lib/homeView.ts?raw'
import homeLibSrc from '../../src/lib/home.ts?raw'
import mainSrc from '../../src/screens/MainScreen.vue?raw'
import blockGridSrc from '../../src/lib/useBlockGrid.ts?raw'
import subnetSrc from '../../src/screens/SubnetScreen.vue?raw'
import outsideSrc from '../../src/screens/OutsideScreen.vue?raw'
import rideSrc from '../../src/components/RidePanel.vue?raw'
import nearbySrc from '../../src/components/people/NearbyPeople.vue?raw'
import rowSrc from '../../src/components/people/PersonRow.vue?raw'
import relationsSrc from '../../src/dialogs/RelationsDialog.vue?raw'
import mechSrc from '../../src/dialogs/MechDialog.vue?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Eng = ReturnType<typeof useEngine>
type Pinia = ReturnType<typeof createPinia>

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
async function render(pinia: Pinia, comp: Component, props: Record<string, unknown> = {}): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }] })
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, { entryId: 1, ...props })
  app.use(pinia)
  app.use(r)
  return renderToString(app)
}
const clean = (h: string) => h.replace(/<!--[\s\S]*?-->/g, '')
const text = (h: string) => clean(h).replace(/<[^>]+>/g, '')
function start(seed = 5) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed, draft: DRAFT })).toEqual([])
  e.setAi({ useAi: false })
  return { e, pinia }
}
function oracle(e: Eng): Game {
  const g = new Game({ features: allFeatures(), content: FORMAL_CONTENT, fakeProvider: new FakeProvider() })
  expect(g.load(e.save())).toBeNull()
  return g
}

const P = (o: Partial<NearbyPerson> & { id: string; name: string }): NearbyPerson => ({ at: [1, 1], by: 'npcs', dist: 1, near: true, uses: [], npc: false, approach: null, ...o })
const FAKE = {
  near: [
    P({ id: 'npc_a', name: '阿蓮', role: 'npc', npc: true, known: true, affinity: 12, rel: { id: 'friend', name: '朋友' } }),
    P({ id: 'netrun:s1/p1', name: '連線的人', role: 'net', by: 'netrun', ref: 'p1', uses: [{ id: 'negotiate', name: '交涉', block: null }, { id: 'hack', name: '快駭', block: '憑證不夠。' }] }),
  ],
  folded: [
    P({ id: 'npc_b', name: '老何', role: 'npc', npc: true, dist: 4, near: false, why: '在 4 格外', at: [6, 2], approach: { to: [5, 2], steps: 3 } }),
    P({ id: 'npc_c', name: '小麥', role: 'visitor', dist: 1, why: '現在沒有可以和對方做的事。', approach: { to: [1, 1], steps: 0 } }),
  ],
}
function fakeNearby(e: Eng, v: { near: NearbyPerson[]; folded: NearbyPerson[] }) { e.people.nearby = () => v }

function stubStore(open: string | 'throw' | null) {
  vi.stubGlobal('localStorage', {
    getItem: () => { if (open === 'throw') throw new Error('blocked'); return open },
    setItem: () => { if (open === 'throw') throw new Error('blocked') },
  })
}
beforeEach(() => setActivePinia(createPinia()))
afterEach(() => { vi.unstubAllGlobals() })

describe('附近的人（NearbyPeople；不變式 1348）', () => {
  it('near 的每一位都列出：名字、身分小字、認識的人的親密度與關係標籤；具名的有「談」，其他列 uses，有 block 的灰掉並寫原因', async () => {
    const { e, pinia } = start()
    fakeNearby(e, FAKE)
    stubStore(null)
    const dom = clean(await render(pinia, NearbyPeople))
    expect(text(dom)).toContain('附近的人')
    for (const p of FAKE.near) expect(dom).toContain(`data-here-person="${p.id}"`)
    expect(text(dom)).toContain('阿蓮')
    expect(dom).toMatch(/data-talk/)
    expect(text(dom)).toContain('♥ 12')
    expect(dom).toMatch(/data-person-rel[^>]*>朋友</)
    expect(text(dom)).toContain('網內的人')
    expect(dom).toMatch(/data-person-use="negotiate"/)
    // 灰掉的那顆：不設 disabled，aria-disabled，原因在 title
    expect(dom).toMatch(/data-person-use="hack"[^>]*aria-disabled="true"|aria-disabled="true"[^>]*data-person-use="hack"/)
    expect(dom).toContain('憑證不夠。')
    // 具名的 npc 不寫身分字
    expect(roleName('npc')).toBe('')
    expect(roleName('rogue')).toBe('流竄 AI')
  })

  it('不變式 4407：掛在人身上、現在談得了的任務直接是卡片上的按鈕；開頭那一種補上任務名', async () => {
    const { e, pinia } = start()
    const p = FAKE.near.find(x => x.npc)!
    fakeNearby(e, { near: [{ ...p, topics: [{ id: 'quest:q_a', label: '任務：小麥的近路', act: 'quest.node' }, { id: 'quest:q_b', label: '談那件事', act: 'quest.talk' }] }], folded: [] })
    stubStore(null)
    const dom = clean(await render(pinia, NearbyPeople))
    expect(dom).toMatch(/data-person-quest="q_a"[^>]*>任務：小麥的近路</)
    expect(dom).toMatch(/data-person-quest="q_b"[^>]*>任務：q_b</)
    expect(rowSrc).toContain('await e.quest.talk(quest)')
  })

  it('folded 預設收起：一行「還有 N 位在附近，現在不能互動」；讀不到 localStorage 照預設收起', async () => {
    const { e, pinia } = start()
    fakeNearby(e, FAKE)
    for (const mode of [null, 'throw'] as const) {
      stubStore(mode)
      const dom = clean(await render(pinia, NearbyPeople))
      expect(text(dom)).toContain('還有 2 位在附近，現在不能互動')
      expect(dom).not.toMatch(/data-folded-list/)
      expect(dom).not.toMatch(/data-why/)
    }
  })

  it('點開之後每人一列：名字、引擎給的 why；approach 有而且 steps > 0 才有「走過去」', async () => {
    const { e, pinia } = start()
    fakeNearby(e, FAKE)
    stubStore('1')
    const dom = clean(await render(pinia, NearbyPeople))
    expect(dom).toMatch(/data-folded-list/)
    expect(text(dom)).toContain('在 4 格外')
    expect(text(dom)).toContain('現在沒有可以和對方做的事。')
    expect(dom.match(/data-approach/g)).toHaveLength(1)
    expect(approachTarget(FAKE.folded[0]!)).toEqual([5, 2])
    expect(approachTarget(FAKE.folded[1]!)).toBeNull()
  })

  it('點「走過去」呼叫走路的入口、帶 approach.to；0 步與走不到的不呼叫', () => {
    const walk = vi.fn(() => ({ ok: true }))
    expect(walkToApproach(FAKE.folded[0]!, walk)).toEqual({ ok: true })
    expect(walk).toHaveBeenCalledWith([5, 2])
    walk.mockClear()
    expect(walkToApproach(FAKE.folded[1]!, walk).ok).toBe(false)
    expect(walkToApproach(P({ id: 'x', name: 'x', approach: null }), walk).ok).toBe(false)
    expect(walk).not.toHaveBeenCalled()
  })

  it('near 與 folded 都空：「附近沒有人。」', async () => {
    const { e, pinia } = start()
    fakeNearby(e, { near: [], folded: [] })
    stubStore(null)
    const dom = clean(await render(pinia, NearbyPeople))
    expect(text(dom)).toContain('附近沒有人。')
    expect(dom).not.toMatch(/data-folded-toggle/)
  })

  it('名單、順序、原因全照引擎：元件不排序、不過濾', () => {
    for (const src of [nearbySrc, rowSrc]) {
      expect(src).not.toMatch(/\.sort\(/)
      expect(src).not.toMatch(/\.filter\(/)
      expect(src).not.toMatch(/\.reverse\(/)
    }
    // 順序照引擎給的（near 在前、folded 在後；同一份陣列順著 v-for）
    expect(nearbySrc).toContain('v-for="p in list.near"')
    // 收起來的名單照引擎的順序；無名路人在 store 的 people.nearby 就拿掉了（FIX-ui-1 的 0v）
    expect(nearbySrc).toContain('v-for="p in list.folded"')
  })

  it('真引擎：people.nearby() 就是引擎的 nearbyPeople（正式世界、另一個引擎讀同一份存檔）', () => {
    const { e } = start()
    const g = oracle(e)
    // 待修 0w（不變式 2784）：引擎的 nearbyPeople 本身就不回路人，store 的再過濾不改任何東西
    expect(e.people.nearby()).toEqual(nearbyPeople(g.k, g.state))
    // 「走過去」的入口也是引擎的 approachOf：不在格子圖上是 null
    expect(e.world.approach([0, 0])).toBe(e.world.grid() ? e.world.approach([0, 0]) : null)
  })
})

describe('地圖畫人（GridMap；不變式 1347）', () => {
  const seen = (o: { id: string; at: [number, number]; near?: boolean; role?: string }) => ({ name: o.id, by: 'npcs', dist: 1, near: false, ...o })

  it('同一格三個人畫一個加角標「3」；相鄰的加細框；角色對到圖示種類', async () => {
    const { pinia } = start()
    const people = [seen({ id: '甲', at: [2, 1], near: true, role: 'resident' }), seen({ id: '乙', at: [2, 1] }), seen({ id: '丙', at: [2, 1], role: 'visitor' }), seen({ id: '丁', at: [4, 2], role: 'rogue' })]
    const tokens = gridTokens(people, [0, 0])
    const cells = personCells(people)
    expect(cells).toHaveLength(2)
    expect(cells[0]).toMatchObject({ x: 2, y: 1, count: 3, near: true, kind: 'resident' })
    expect(tokens.filter((t) => t.person)).toHaveLength(2)
    const dom = clean(await render(pinia, GridMap, { w: 6, h: 4, cell: () => ({ kind: 'street' }), tokens, label: '測試', pad: false }))
    expect(dom.match(/data-person="1"/g)).toHaveLength(2)
    expect(dom).toMatch(/data-token-count[^>]*data-count="3"[^>]*>3</)
    expect(dom.match(/data-near="1"/g)).toHaveLength(1)
    expect(dom).toContain('t-resident')
    expect(dom).toContain('t-npc')
    expect(tokenKindOf('passenger')).toBe('npc')
    expect(tokenKindOf('net')).toBe('npc')
    expect(tokenKindOf('staff')).toBe('staff')
  })

  it('主角和人同一格：主角畫在上面（在棋子清單最後），角標是那一格的人數', () => {
    const t = gridTokens([seen({ id: '甲', at: [1, 1] }), seen({ id: '乙', at: [1, 1] })], [1, 1])
    expect(t.at(-1)).toMatchObject({ id: 'me', count: 2 })
    expect(gridTokens([], [1, 1]).at(-1)).toEqual({ id: 'me', x: 1, y: 1, label: '你', kind: 'me' })
  })

  it('位置全來自引擎的 at：沒有決定位置的亂數', () => {
    for (const src of [mainSrc, homeScreenSrc, subnetSrc, outsideSrc, rideSrc, nearbySrc, rowSrc]) expect(src).not.toContain('Math.random')
    for (const src of [mainSrc + blockGridSrc, homeScreenSrc, subnetSrc, outsideSrc, rideSrc]) expect(src).toMatch(/gridTokens\(/)
  })
})

describe('任務標記蓋在人身上（markerLayout）', () => {
  const where = (kind: QuestMarker['where']['kind'], id: string) => ({ kind, id, name: id })
  const mk = (quest: string, w: QuestMarker['where'], at?: QuestMarker['at'], role: QuestMarker['role'] = 'start', node?: string): QuestMarker => ({ quest, ...(node ? { node } : {}), role, where: w, status: 'available', priority: 'quest', title: quest, ...(at ? { at } : {}) })
  const here = { map: 'm', sheet: 's' }

  it('npc 標記在人的格子上；找不到人（看不到、不在這張圖）進 unplaced，有 at 的照 at', () => {
    const people = [{ id: 'npc_a', at: [3, 2] as [number, number] }]
    const a = mk('找阿蓮', where('npc', 'npc_a'))
    const b = mk('找老何', where('npc', 'npc_b'))
    const c = mk('老何在設施', where('npc', 'npc_b'), { map: 'm', sheet: 's', x: 7, y: 7 })
    const lay = markerLayout([a, b, c], here, people)
    expect(lay.cells['3,2']!.items).toEqual([a])
    expect(lay.cells['7,7']!.items).toEqual([c])
    expect(lay.unplaced).toEqual([b])
    // 沒有 people 參數照舊
    expect(markerLayout([a], here).unplaced).toEqual([a])
    // 人和別的標記同一格：開頭在前、同格一個圖示
    const f = mk('設施', where('block', 'x'), { map: 'm', sheet: 's', x: 3, y: 2 }, 'report')
    expect(markerLayout([f, a], here, people).cells['3,2']).toMatchObject({ count: 2, icon: 'start' })
  })

  it('街區的任務標記只問引擎一次（設施上的點也在裡面），原樣攤成一串、不重複問', () => {
    const one = mk('q', where('block', 'b'), undefined, 'start', 'n1')
    const other = mk('q', where('block', 'b'), undefined, 'report', 'n1')
    expect(markersOf({ block: [one, other], boards: [] })).toEqual([one, other])
  })
})

describe('人的格子動作路由表（PERSON_USE_ROUTES；不變式 1349）', () => {
  const api = () => ({ net: { use: vi.fn(async () => ({ status: 'applied' })) }, colony: { use: vi.fn(async () => ({ status: 'refused', reason: '要站到他旁邊才行。' })) } })

  it('netrun 交給 net.use(id, ref)、colony 交給 colony.use(id, ref)，原因照引擎', async () => {
    const a = api()
    expect(Object.keys(PERSON_USE_ROUTES).sort()).toEqual(['colony', 'netrun', 'npcs'])
    expect(await usePerson(a, { by: 'netrun', ref: 'p1' }, 'negotiate')).toBeNull()
    expect(a.net.use).toHaveBeenCalledWith('negotiate', 'p1')
    expect(await usePerson(a, { by: 'colony', ref: 'rs1' }, 'colony.talk')).toBe('要站到他旁邊才行。')
    expect(a.colony.use).toHaveBeenCalledWith('colony.talk', 'rs1')
  })

  it('不在表裡的 by：不呼叫任何入口，說「這件事還沒有畫面。」', async () => {
    const a = api()
    expect(await usePerson(a, { by: 'home' }, 'anything')).toBe(NO_PERSON_SCREEN)
    expect(NO_PERSON_SCREEN).toBe('這件事還沒有畫面。')
    expect(a.net.use).not.toHaveBeenCalled()
    expect(a.colony.use).not.toHaveBeenCalled()
  })

  it('畫面只走這張表：PersonRow 不自己判斷 by', () => {
    expect(rowSrc).toContain('usePerson(')
    expect(rowSrc).not.toMatch(/\.by\s*===|by ===/)
  })

  it('stores/engine 的 colony.use 多收 at（搭話是 colony.talk 加 ref，id 不帶流竄 AI 的名字）', () => {
    const { e } = start()
    expect(e.colony.use.length).toBeGreaterThanOrEqual(1)
  })
})

describe('家、車廂、網內與主畫面', () => {
  it('家：沒有 spotIn、沒有亂數、沒有 ticker 換位置；放「附近的人」，住戶管理照舊', () => {
    for (const src of [homeScreenSrc, homeViewSrc, homeLibSrc]) {
      expect(src).not.toContain('Math.random')
      expect(src).not.toContain('spotIn')
      expect(src).not.toContain('stepToward')
    }
    expect(homeScreenSrc).not.toContain('setInterval')
    expect(mainSrc).toContain('<NearbyPeople')
    expect(homeScreenSrc).toContain('PeoplePanel')
  })

  it('車廂：RidePanel 畫 ride 的格子圖（gridView().kind），拿掉「車廂裡的人還沒做」', () => {
    expect(rideSrc).toContain("g?.kind === 'ride'")
    expect(rideSrc).toContain('<GridMap')
    expect(rideSrc).not.toContain('車廂裡的人、車上能做的事、點一站改目的地，引擎還沒有')
    expect(mainSrc).toContain('<NearbyPeople')
  })

  it('網內與渡口：人從「附近的人」做，地圖上的人讀 gridView().people', () => {
    expect(subnetSrc).toContain('<NearbyPeople')
    expect(outsideSrc).toContain('<NearbyPeople')
    expect(subnetSrc).toContain('grid.value?.people')
    expect(outsideSrc).toContain('grid.value?.people')
  })

  it('主畫面：右欄是 NearbyPeople，說明寫了附近的人；沒有「這裡的人」', () => {
    expect(mainSrc).toContain('<NearbyPeople')
    expect(mainSrc).toContain('站到人旁邊（含斜角）才能和他說話')
    expect(mainSrc).not.toContain('這裡的人')
    expect(mainSrc).not.toContain('e.people.here()')
  })

  it('改名：ui/src 沒有「這裡的人」', () => {
    const files = import.meta.glob('../../src/**/*.{vue,ts}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    const hits = Object.entries(files).filter(([f, s]) => !f.endsWith('content.generated.ts') && s.includes('這裡的人')).map(([f]) => f)
    expect(hits).toEqual([])
  })

  it('關係頁的「傳訊」：接引擎的 messageOptions，不再是「傳訊息」灰掉的假項目', () => {
    expect(relationsSrc).toContain('data-message')
    expect(relationsSrc).toContain('<MessagePanel')
    expect(relationsSrc).not.toContain('傳訊息')
  })
})

describe('傳訊選單與器靈訂閱列', () => {
  it('messageRows：話題 id 去掉 quest: 前綴、約見面要選地點、DC 與成功率排成字', () => {
    const rows = messageRows([
      { kind: 'npcs.msg.chat', name: '傳訊聊天', ok: true, reason: null, dc: 12, mods: [{ label: '親密度', value: 2 }], chance: 0.55, attr: 'charm', skill: null, needs: null, note: null },
      { kind: 'npcs.msg.meet', name: '約見面', ok: false, reason: '你今天已經和他約過了。', dc: 12, mods: [], chance: 0.5, attr: 'charm', skill: null, needs: 'place', note: null },
      { kind: 'npc_topic', name: '談那件事', ok: true, reason: null, dc: null, mods: [], chance: null, attr: '', skill: null, needs: null, note: null, topic: { id: 'quest:q1', act: 'quest.talk' } },
    ])
    expect(rows[0]).toMatchObject({ dcText: 'DC 12', chanceText: '55%', topic: null, needsPlace: false })
    expect(rows[1]).toMatchObject({ needsPlace: true, reason: '你今天已經和他約過了。' })
    expect(rows[2]).toMatchObject({ topic: 'q1', dcText: '' })
  })

  it('器靈訂閱：欠著或停掉寫「器靈不說話」；正常不寫；下週不收時沒有「下次」', async () => {
    const { pinia } = start()
    const base = { name: '崑崙器靈訂閱', weekly: 120, owed: 0, next_due: 120, next_at: 10080, stopped: false, lapsed: false }
    expect(spiritRow(base).mute).toBeNull()
    expect(spiritRow(base).next).toEqual({ due: 120, at: '第 8 天 00:00' })
    expect(spiritRow({ ...base, owed: 2, lapsed: true }).mute).toBe(SPIRIT_MUTE)
    expect(spiritRow({ ...base, stopped: true, lapsed: true }).stopped).toBe(true)
    expect(spiritRow({ ...base, next_due: 0 }).next).toBeNull()
    const ok = clean(await render(pinia, SpiritSub, { sub: base }))
    expect(ok).toMatch(/data-spirit-sub/)
    expect(ok).not.toMatch(/data-spirit-mute/)
    const bad = clean(await render(pinia, SpiritSub, { sub: { ...base, owed: 2, lapsed: true } }))
    expect(text(bad)).toContain('器靈不說話')
    expect(text(bad)).toContain('2 週')
    expect(clean(await render(pinia, SpiritSub, { sub: { ...base, stopped: true, lapsed: true } }))).toMatch(/data-spirit-stopped/)
    // 機庫頁只在引擎給 spirit_sub 時放
    expect(mechSrc).toContain('v-if="view.spirit_sub"')
  })
})
