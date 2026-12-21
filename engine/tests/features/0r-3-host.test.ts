// 驗收測試：dev/work/0r-3-host.md（cpp-feature）。0r 設施的小地圖：顧店的人、客人、counterOf、附近的人、中間人本人在才有委託板（D17）、雇主不在不加親密度（D8）；
// 使用者 2026-12-09 定案；dev/adr/0081 第三節；不變式 2771～2775。
// 規格：SITES 17.4 節；NPC_SYSTEM 5.2 節「店裡的人」；DOWNTIME 4.2a 節；UI 3.16 節（counterOf 給畫面的）。
// 內容一律用測試自帶的最小假資料（world、npcs 是真的）：
//   市場 F1 阿蓮雜貨（店主阿蓮：上午、中午在店裡，下午在塔下街上）、F2 縫縫診所（兩位寫了 post: host 的醫師，只有上午）、F3 獻花台（地標，staff: false）、F4 小攤（一格）；
//   塔下 F1 塔下診所（這一間寫 staff: 值班醫師）。小地圖都用 9×6 的店面範本（N1 在 (1,4) 顧店、E1 在 (4,5) 門口）。
//   時間：第 3 天（週四）09:00 上午、16:00 下午。
//   格子用途由假功能 USES 回答：站在「人在的那一間」的 F 上列一項「買東西」（和商店、打工一樣看 location.facility）。
// 做完搬到 engine/tests/features/0r-3-host.test.ts。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, GameState, Kernel, Report } from '../../src'
import { gridHere, meterOf, standCells } from '../../src'
import { board, fixerFeature, fixersHere } from '../../src/features/fixer'
import { counterOf, nearbyPeople, npcsFeature, npcsHere } from '../../src/features/npcs'
import { jobStateOf, shift, workFeature } from '../../src/features/work'
import { arrive, worldFeature } from '../../src/features/world'
import { makeGame, passTime, peopleOf, personOf, standOn } from '../../src/testkit'

type Rec = Record<string, any>

// ---- 假資料 ----

const STUBS: Feature = {
  id: 'test_stubs',
  install(k: Kernel) {
    if (!k.content.hasKind('path')) k.content.defineKind({ kind: 'path', owner: 'test', validate: () => [] })
    k.conditions.register<{ kind: string; who: string }>({ kind: 'in_roster', owner: 'test', validate: () => [], test: () => false })
    k.conditions.register<{ kind: string; npc?: string }>({ kind: 'contract', owner: 'test', validate: () => [], test: () => false })
  },
}

const USES: Feature = {
  id: 'test_uses',
  install(k) {
    k.grid.usesOf('test_uses', (ctx, marker) => (marker.mark === 'F' && ctx.state.location.facility === marker.id ? [{ id: 'test.buy', name: '買東西', block: null }] : []))
  },
}

const SHOP_MAP = {
  id: 'map_t_shop', name: '店面', kind: 'facility', indoor: true, size: [9, 6],
  sheets: [{
    id: 'main', name: '店裡', size: [9, 6], layout: ['#########', '#..o.o..#', '#.......#', '#..o.o..#', '#N#.....#', '####E####'],
    cells: [{ id: 'E1', at: [4, 5], mark: 'E', name: '門口' }, { id: 'N1', at: [1, 4], mark: 'N', post: 'host', name: '櫃台' }],
  }],
}
const street = (id: string, layout: string[], cells: Array<[string, number, number]>) => ({
  id, kind: 'block', size: [layout[0]!.length, layout.length],
  sheets: [{ id: 'street', name: id, size: [layout[0]!.length, layout.length], layout, cells: cells.map(([c, x, y]) => ({ id: c, at: [x, y], mark: c[0], name: c })) }],
})

const HOME = { district: 'd_hive' }
const npc = (id: string, name: string, haunts: Rec[]): Rec => ({ id, name, kind: 'citizen', age: 30, gender: 'female', guard: 12, wealth: 1, home: HOME, haunts })
const at = (block: string, facility?: string, more: Rec = {}): Rec => ({ district: 'd_hive', block, ...(facility ? { facility } : {}), ...more })
const MORNING = ['morning']

const FIXERS = [{ id: 'fx_lian', name: '阿蓮', npc: 'npc_lian', district: 'd_hive', block: 'b_market', kinds: ['a'], cut: 0.1 }]
const JOBS = [{ id: 'j_help', name: '顧店幫手', facility: 'b_market/F1', employer: 'npc_lian', wage: 10, pay: 'cash', stages: [{ name: '幫手', mult: 1 }, { name: '主幫手', mult: 1.5, need: { hours: 24, affinity: 0 } }] }]

const content = (patch: (c: Record<string, Rec[]>) => void = () => {}): ContentPack => {
  const c: Record<string, Rec[]> = {
    special_map: [
      structuredClone(SHOP_MAP),
      street('m_t_market', ['##############', '#F....F.....F#', 'E............E', '#F...........#', '##############'], [['F1', 1, 1], ['F2', 6, 1], ['F3', 12, 1], ['E1', 0, 2], ['E2', 13, 2], ['F4', 1, 3]]),
      street('m_t_tower', ['##############', '#.....F......#', 'E............E', '#............#', '##############'], [['F1', 6, 1], ['E1', 0, 2], ['E2', 13, 2]]),
    ],
    facility_type: [
      { id: 'fac_shop', name: '雜貨店', map: 'map_t_shop', staff: '店員' },
      { id: 'fac_clinic', name: '診所', map: 'map_t_shop', staff: '醫師' },
      { id: 'fac_mark', name: '地標', map: 'map_t_shop', staff: false },
      { id: 'fac_stall', name: '攤販' },
    ],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_market', 'b_tower'] }],
    block: [
      {
        id: 'b_market', district: 'd_hive', name: '市場', kind: 'block', map: 'm_t_market', exits: { E2: { to: 'b_tower', arrive: 'E1' } },
        facilities: {
          F1: { type: 'fac_shop', name: '阿蓮雜貨', npc: 'npc_lian' },
          F2: { type: 'fac_clinic', name: '縫縫診所' },
          F3: { type: 'fac_mark', name: '獻花台' },
          F4: { type: 'fac_stall', name: '小攤' },
        },
      },
      { id: 'b_tower', district: 'd_hive', name: '塔下', kind: 'block', map: 'm_t_tower', exits: { E1: { to: 'b_market', arrive: 'E2' } }, facilities: { F1: { type: 'fac_clinic', name: '塔下診所', staff: '值班醫師' } } },
    ],
    path: [],
    npc: [
      npc('npc_lian', '阿蓮', [at('b_market', 'F1', { time: ['dawn', 'morning', 'noon'] }), at('b_tower', undefined, { time: ['afternoon', 'prime', 'late'] })]),
      npc('npc_doc', '縫姐', [at('b_market', 'F2', { time: MORNING, post: 'host' }), at('b_tower', undefined, { time: ['dawn', 'noon', 'afternoon', 'prime', 'late'] })]),
      npc('npc_doc_b', '副手', [at('b_market', 'F2', { time: MORNING, post: 'host' }), at('b_tower', undefined, { time: ['dawn', 'noon', 'afternoon', 'prime', 'late'] })]),
      npc('npc_guest', '常客', [at('b_market', 'F1')]),
      npc('npc_typed', '病人', [at('b_market', 'fac_clinic')]),
      npc('npc_out', '攤主老王', [at('b_market', 'F4')]),
      npc('npc_walker', '路過的人', [at('b_market')]),
    ],
    fixer: structuredClone(FIXERS),
    job: structuredClone(JOBS),
  }
  patch(c)
  return { id: 'or3', content: c as unknown as ContentPack['content'] }
}

type G = ReturnType<typeof makeGame>['game']
const DAY = { day: 3, hour: 9, minute: 0 }
const AFTERNOON = { day: 3, hour: 16, minute: 0 }
/** fixer、job 這兩種內容只在裝了那個功能時才帶（沒裝的功能不認得那一種內容）。 */
function packFor(pack: ContentPack, extra: Feature[]): ContentPack {
  const c = { ...(pack.content as unknown as Record<string, Rec[]>) }
  if (!extra.includes(fixerFeature)) delete c.fixer
  if (!extra.includes(workFeature)) delete c.job
  return { ...pack, content: c as unknown as ContentPack['content'] }
}
const make = (o: { time?: GameState['time']; pack?: ContentPack; extra?: Feature[] } = {}): G =>
  makeGame({
    features: [STUBS, USES, worldFeature, npcsFeature, ...(o.extra ?? [])], content: [packFor(o.pack ?? content(), o.extra ?? [])], seed: 7,
    patch: { time: o.time ?? DAY, money: { cred: 100, cash: 100 } },
  }).game

const marker: Record<string, [number, number]> = { F1: [1, 1], F2: [6, 1], F3: [12, 1] }
/** 從西口走上那一間的 F（有小地圖的就進去了）。 */
function enter(g: G, facility: 'F1' | 'F2' | 'F3', block = 'b_market'): Report[] {
  g.commit(arrive(g.k, g.state, block, 'E1'))
  return g.gridMove(block === 'b_tower' ? [6, 1] : marker[facility]!).reports
}
const here = (g: G) => gridHere(g.k, g.state)!
const ids = (g: G) => peopleOf(g).map((p) => p.id)

// ===================================================================================================================

describe('不變式 2771：顧店的人', () => {
  it('店主照出沒表在這間：他站在顧店的 N 上（role npc、ref host），身上是街上那一格的用途，不相鄰灰掉', () => {
    const g = make()
    enter(g, 'F1')
    expect(here(g).instance.owner).toBe('world:room')
    const host = personOf(g, 'npc_lian')!
    expect(host).toMatchObject({ name: '阿蓮', at: [1, 4], role: 'npc', ref: 'host', near: false })
    expect(host.uses).toEqual([{ id: 'test.buy', name: '買東西', block: '要站到阿蓮旁邊才行。' }])
    standOn(g, 2, 3)
    expect(personOf(g, 'npc_lian')!.uses).toEqual([{ id: 'test.buy', name: '買東西', block: null }])
  })

  it('寫了 post: host 的具名 NPC 先；好幾位取 id 最小的，其餘當客人', () => {
    const g = make()
    enter(g, 'F2')
    expect(personOf(g, 'npc_doc')).toMatchObject({ at: [1, 4], ref: 'host' })
    const b = personOf(g, 'npc_doc_b')!
    expect(b.ref).toBeUndefined()
    expect(standCells(here(g).sheet)).toContainEqual(b.at)
  })

  it('店主不在：無名店員代班（id、稱呼照種類、role staff）', () => {
    const g = make({ time: AFTERNOON })
    enter(g, 'F1')
    expect(ids(g)).not.toContain('npc_lian')
    expect(personOf(g, 'npcs:clerk:b_market:F1:host')).toMatchObject({ name: '店員', at: [1, 4], role: 'staff', ref: 'host' })
  })

  it('沒有具名的人：照種類的稱呼；那一間寫了 staff 就用那一間的', () => {
    const g = make({ time: AFTERNOON })
    enter(g, 'F2')
    expect(personOf(g, 'npcs:clerk:b_market:F2:host')).toMatchObject({ name: '醫師', role: 'staff' })
    const t = make({ time: AFTERNOON })
    enter(t, 'F1', 'b_tower')
    expect(personOf(t, 'npcs:clerk:b_tower:F1:host')).toMatchObject({ name: '值班醫師', at: [1, 4], role: 'staff', ref: 'host' })
  })

  it('staff: false：服務點上是設施本身', () => {
    const g = make()
    enter(g, 'F3')
    expect(personOf(g, 'npcs:fixture:b_market:F3')).toMatchObject({ name: '獻花台', at: [1, 4], role: 'fixture', ref: 'host' })
  })

  it('無名店員、設施本身不在 npcsHere', () => {
    const g = make({ time: AFTERNOON })
    enter(g, 'F1')
    expect(npcsHere(g.k, g.state).map((n) => n.id).filter((id) => id.startsWith('npcs:'))).toEqual([])
  })
})

describe('不變式 2772：客人與街上的 F', () => {
  it('出沒表排在這間、沒寫 post 的人站在店裡的空位', () => {
    const g = make()
    enter(g, 'F1')
    const guest = personOf(g, 'npc_guest')!
    expect(guest.ref).toBeUndefined()
    expect(standCells(here(g).sheet)).toContainEqual(guest.at)
  })

  it('出沒表寫種類：照街上的挑法挑出那一間（這一塊只有 F2 是診所）', () => {
    const g = make()
    enter(g, 'F2')
    expect(ids(g)).toContain('npc_typed')
  })

  it('街上：有小地圖的 F 上沒有人；一格的 F4 照舊有人；店裡沒有街上的人', () => {
    const g = make()
    g.commit(arrive(g.k, g.state, 'b_market', 'E1'))
    const people = peopleOf(g)
    for (const [x, y] of Object.values(marker)) expect(people.filter((p) => p.at[0] === x && p.at[1] === y)).toEqual([])
    expect(personOf(g, 'npc_out')!.at).toEqual([1, 3])
    expect(ids(g)).toContain('npc_walker')
    expect(ids(g)).not.toContain('npc_lian')
    g.gridMove(marker.F1!)
    expect(ids(g)).not.toContain('npc_walker')
    expect(ids(g)).not.toContain('npc_out')
  })
})

describe('不變式 2773：counterOf 與附近的人', () => {
  it('不在店裡是 null；在店裡給誰顧、近不近、原因', () => {
    const g = make()
    g.commit(arrive(g.k, g.state, 'b_market', 'E1'))
    expect(counterOf(g.k, g.state)).toBeNull()
    g.gridMove(marker.F1!)
    expect(counterOf(g.k, g.state)).toEqual({ host: { id: 'npc_lian', name: '阿蓮', kind: 'npc' }, near: false, reason: expect.stringContaining('要站到阿蓮旁邊才行。') })
    standOn(g, 2, 3)
    expect(counterOf(g.k, g.state)).toEqual({ host: { id: 'npc_lian', name: '阿蓮', kind: 'npc' }, near: true, reason: null })
  })

  it('無名店員是 staff、設施本身是 fixture', () => {
    const g = make({ time: AFTERNOON })
    enter(g, 'F1')
    expect(counterOf(g.k, g.state)!.host).toEqual({ id: 'npcs:clerk:b_market:F1:host', name: '店員', kind: 'staff' })
    const f = make()
    enter(f, 'F3')
    expect(counterOf(f.k, f.state)!.host).toEqual({ id: 'npcs:fixture:b_market:F3', name: '獻花台', kind: 'fixture' })
  })

  it('附近的人：店員遠的時候折疊，相鄰而且用途做得到就在 near', () => {
    const g = make({ time: AFTERNOON })
    enter(g, 'F1')
    const id = 'npcs:clerk:b_market:F1:host'
    standOn(g, 3, 2)
    expect(nearbyPeople(g.k, g.state).folded.find((p) => p.id === id)?.why).toBe('在 2 格外')
    standOn(g, 2, 3)
    const near = nearbyPeople(g.k, g.state).near.find((p) => p.id === id)!
    expect(near.uses).toEqual([{ id: 'test.buy', name: '買東西', block: null }])
  })
})

describe('不變式 2774：中間人本人在才有委託板', () => {
  it('本人在店裡：照舊開', () => {
    const g = make({ extra: [fixerFeature] })
    enter(g, 'F1')
    expect(fixersHere(g.k, g.state).map((f) => [f.id, f.open, f.reason])).toEqual([['fx_lian', true, null]])
  })

  it('本人不在：fixersHere 與 board 都關，原因「<名字>現在不在店裡」；店一直開時接她平常在店的時段（不變式 待編號，0jn：不和地圖的「全天」矛盾）', () => {
    const g = make({ time: AFTERNOON, extra: [fixerFeature] })
    enter(g, 'F1')
    const why = '阿蓮現在不在店裡（她平常在店裡的時間：03:00～15:00）。'
    expect(fixersHere(g.k, g.state)).toEqual([{ id: 'fx_lian', name: '阿蓮', npc: 'npc_lian', open: false, reason: why }])
    expect(board(g.k, g.state, 'fx_lian')).toMatchObject({ open: false, reason: why })
  })

  it('不變式 3647：本人不在、店寫了營業時間而且現在開著：原因寫她平常在店的時段，不寫營業時間（0ji；0ll-D：營業時間只在店現在沒開時才寫）', () => {
    const g = make({ time: AFTERNOON, extra: [fixerFeature], pack: content((c) => { c.block!.find((b) => b.id === 'b_market')!.facilities.F1.open = { time: ['afternoon', 'prime'] } }) })
    enter(g, 'F1')
    const why = board(g.k, g.state, 'fx_lian').reason
    expect(why).toBe('阿蓮現在不在店裡（她平常在店裡的時間：03:00～15:00）。')
    expect(fixersHere(g.k, g.state)[0]!.reason).toBe(why)
  })

  it('一格的店（沒有小地圖）不看本人在不在', () => {
    const g = make({ time: AFTERNOON, extra: [fixerFeature], pack: content((c) => { c.block!.find((b) => b.id === 'b_market')!.facilities.F1.map = false }) })
    g.commit(arrive(g.k, g.state, 'b_market', 'F1'))
    expect(fixersHere(g.k, g.state).map((f) => [f.id, f.open])).toEqual([['fx_lian', true]])
  })
})

describe('不變式 2775：雇主不在不加親密度', () => {
  const aff = (g: G) => meterOf(g.k, g.state, 'affinity', 'npc_lian')
  const carry = (g: G) => jobStateOf(g.state, 'j_help').aff

  it('雇主在店裡：照舊加（親密度或零頭有動）', () => {
    const g = make({ extra: [workFeature] })
    enter(g, 'F1')
    const [a0, c0] = [aff(g), carry(g)]
    g.commit(shift(g.k, g.state, 'j_help', 8))
    expect(aff(g) !== a0 || carry(g) !== c0).toBe(true)
  })

  it('雇主不在：親密度與零頭都不動', () => {
    const g = make({ time: AFTERNOON, extra: [workFeature] })
    enter(g, 'F1')
    const [a0, c0] = [aff(g), carry(g)]
    g.commit(shift(g.k, g.state, 'j_help', 8))
    expect(aff(g)).toBe(a0)
    expect(carry(g)).toBe(c0)
  })

  it('一格的店照舊加', () => {
    const g = make({ time: AFTERNOON, extra: [workFeature], pack: content((c) => { c.block!.find((b) => b.id === 'b_market')!.facilities.F1.map = false }) })
    g.commit(arrive(g.k, g.state, 'b_market', 'F1'))
    const [a0, c0] = [aff(g), carry(g)]
    g.commit(shift(g.k, g.state, 'j_help', 8))
    expect(aff(g) !== a0 || carry(g) !== c0).toBe(true)
  })
})

describe('追加（待修 0ag）：work 註冊 works_here——打烊只請客人', () => {
  /** 阿蓮雜貨只在上午開（09:00 進店，過了中午就打烊）。 */
  const pack = (): ContentPack => content((c) => { c.block!.find((b) => b.id === 'b_market')!.facilities.F1.open = { time: ['morning'] } })
  const cond = (g: G, block: string, facility: string, type: string): boolean =>
    g.k.conditions.test({ kind: 'works_here', block, facility, type }, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })
  const made = (): G => make({ pack: pack(), extra: [workFeature] })
  const lastAction = (g: G): string | undefined => g.state.reports[g.state.reports.length - 1]?.action

  it('work 註冊了條件，欄位要是字串', () => {
    const g = made()
    expect(g.k.conditions.kinds()).toContain('works_here')
  })

  it('上班中打烊：這一班做完打烊了也不被請', () => {
    const g = made()
    enter(g, 'F1')
    g.commit(shift(g.k, g.state, 'j_help', 8))
    expect(g.state.time.hour).toBeGreaterThanOrEqual(17)
    expect(g.state.location).toEqual({ district: 'd_hive', block: 'b_market', facility: 'F1' })
    expect(g.state.reports.some((r) => r.action === 'world.closed_out')).toBe(false)
    expect(cond(g, 'b_market', 'F1', 'fac_shop')).toBe(true)
  })

  it('同一間、受雇但沒在班上（沒做過班，或這一班已經過了）：算客人，打烊被請', () => {
    const g = made()
    enter(g, 'F1')
    passTime(g, 360)
    expect(lastAction(g)).toBe('world.closed_out')
    expect(g.state.location).toEqual({ district: 'd_hive', block: 'b_market' })

    const h = made()
    enter(h, 'F1')
    h.commit(shift(h.k, h.state, 'j_help', 8))
    expect(h.state.location.facility).toBe('F1')
    passTime(h, 10)
    expect(lastAction(h)).toBe('world.closed_out')
    expect(h.state.location.facility).toBeUndefined()
  })

  it('別間照請：這份工作的設施不是這一間（標記不同、種類不同、街區不同）', () => {
    const g = made()
    enter(g, 'F1')
    g.commit(shift(g.k, g.state, 'j_help', 8))
    expect(cond(g, 'b_market', 'F1', 'fac_shop')).toBe(true)
    expect(cond(g, 'b_market', 'F2', 'fac_clinic')).toBe(false)
    expect(cond(g, 'b_tower', 'F1', 'fac_shop')).toBe(false)
  })

  it('工作地點寫設施種類：這一種的店都算；沒有任何班的時候是假', () => {
    const g = make({
      pack: content((c) => { c.job![0]!.facility = 'fac_shop'; c.block!.find((b) => b.id === 'b_market')!.facilities.F1.open = { time: ['morning'] } }),
      extra: [workFeature],
    })
    expect(cond(g, 'b_market', 'F1', 'fac_shop')).toBe(false)
    enter(g, 'F1')
    g.commit(shift(g.k, g.state, 'j_help', 8))
    expect(cond(g, 'b_market', 'F1', 'fac_shop')).toBe(true)
    expect(cond(g, 'b_market', 'F2', 'fac_clinic')).toBe(false)
  })
})
