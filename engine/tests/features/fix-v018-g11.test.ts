// v0.1.8 G11：夥伴會的預備與戰鬥外姿態用得到。誰會誰做，記在他身上、由他帶進戰鬥；落在整隊或這一趟的不疊。
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Change, GameState } from '../../src'
import { clone } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { TRACE_START_STAT, abilitiesOf, prep, prepBlock, prepList, prepView, stance, stanceBlock, stanceList } from '../../src/features/abilities'
import { outParts } from '../../src/features/abilities/out'
import { makeActor, makeGame, testWeapon } from '../../src/testkit'
import { duel, foe, one } from '../helpers/battle'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 240_000, hookTimeout: 240_000 })
afterEach(() => { vi.restoreAllMocks() })
const C = (JSON.parse(readFileSync(new URL('../../packs/base/pack.json', import.meta.url), 'utf8')) as { content: Record<string, Rec[]> }).content
const CONTENT = [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never
const GUN = 'sk_gunner_gun_care', DOOR = 'sk_netrunner_backdoor', HAUL = 'sk_pilot_overhaul', PLAN = 'sk_fixer_prep', NET = 'sk_fixer_intel_net', MASK = 'sk_socialite_disguise'
const WAYS = ['netrunner', 'gunner', 'pilot', 'fixer', 'socialite'].map((path) => ({ path, slot: 'main', tier: 4 }))
const STATS = { body: 14, reflex: 14, intellect: 14, resolve: 14, charm: 14, tech: 14 }
const { game: g } = makeGame({
  seed: 5, features: allFeatures(), content: CONTENT, pc: { attrs: STATS as never } as never,
  actors: ['zero', 'mei'].map((id) => makeActor({ id, name: id === 'zero' ? '零' : '梅', role: 'companion', attrs: STATS as never, ext: { paths: WAYS } } as never)),
})
g.state.party = [g.state.pc!, 'zero']
const fresh = (party: string[] = ['pc', 'zero']): GameState => { const st = clone(g.state); st.party = party; return st }
/** 主角也會這幾個 */
const know = (st: GameState, ids: string[], who = 'pc'): void => { st.actors[who]!.ext.abilities = { xp: 0, learned: ids, equipped: ids, spent: {} } }
const apply = (st: GameState, changes: unknown[]): void => g.k.changes.applyAll(st, changes as Change[])
const ready = (st: GameState, who: string, id: string, input = {}): string => { const d = prep(g.k, st, who, id, input); apply(st, d.changes); return d.outcome.summary }

describe('不變式 5062：預備誰會誰做：隊上的夥伴也做得了，記在他身上，紀錄寫是他', () => {
  it('夥伴擦槍：花的時段照技能，記在夥伴身上，主角的不動；摘要與時間線寫著他', () => {
    const st = fresh()
    expect(prepBlock(g.k, st, 'pc', GUN)).toBe('還沒學會擦槍。')
    expect(prepBlock(g.k, st, 'zero', GUN)).toBeNull()
    const d = prep(g.k, st, 'zero', GUN)
    expect([d.actor, d.timeline[0]!.actor, d.timeline[0]!.text]).toEqual(['zero', 'zero', '零做了預備：擦槍（花 1 個時段）。'])
    expect(d.outcome.summary).toMatch(/^零預備了擦槍，花了 1 個時段。/)
    apply(st, d.changes)
    expect(abilitiesOf(st, 'zero')).toMatchObject({ learned: [], equipped: [], prepared: [{ id: GUN, scope: 'next_battle' }] })
    expect(st.actors.pc!.ext.abilities).toEqual(g.state.actors.pc!.ext.abilities)
    expect(prepView(g.k, st, 'zero').map((p) => p.id)).toEqual([GUN])
  })

  it('主角的字不變；不在隊上的人做不了；清單主角在前、隊上的人各一列', () => {
    const st = fresh()
    know(st, [GUN])
    expect(prep(g.k, st, 'pc', GUN).outcome.summary).toMatch(/^預備了擦槍，/)
    expect(prepBlock(g.k, st, 'mei', GUN)).toBe('梅不在隊上。')
    const rows = prepList(g.k, st).map((r) => `${r.who}:${r.ability.id}`)
    expect(rows[0]).toBe(`pc:${GUN}`)
    expect(rows).toEqual(expect.arrayContaining([GUN, DOOR, HAUL, PLAN, NET].map((id) => `zero:${id}`)))
    expect(rows.some((r) => r.startsWith('mei:'))).toBe(false)
  })

  it('擦槍帶進戰鬥：夥伴自己的槍彈匣 +1，主角的槍不變；打完就用掉', async () => {
    const rifle = (): Rec => ({ ...testWeapon('pistol', 10), mag: { now: 2, max: 2 } })
    const { game } = makeGame({ seed: 5, features: allFeatures(), content: CONTENT, pc: { attrs: STATS as never } as never, actors: [makeActor({ id: 'zero', name: '零', role: 'companion', attrs: STATS as never, ext: { paths: [{ path: 'gunner', slot: 'main', tier: 2 }] } } as never)] })
    game.state.party = ['pc', 'zero']
    game.commit(prep(game.k, game.state, 'zero', GUN))
    game.startBattle(duel([one({ actor: 'pc', slot: 1, weapons: [rifle()] } as never), one({ id: 'mate', actor: 'zero', slot: 2, weapons: [rifle()] } as never)], [foe()]))
    const mag = (actor: string): unknown => Object.values(game.state.battle!.units).find((u) => u.actor === actor)!.weapons[0]!.mag!.max
    expect([mag('pc'), mag('zero')]).toEqual([2, 3])
    game.state.battle!.result = { outcome: 'win', text: '測試用。' }
    await game.finishBattle()
    expect(abilitiesOf(game.state, 'zero').prepared ?? []).toEqual([])
  })

  it('整備：加在他自己的機上，不加在主角的', () => {
    const st = fresh()
    ready(st, 'zero', HAUL)
    const base = g.k.stats.stat(fresh(), 'zero', 'mech_hull_battle')
    expect([g.k.stats.stat(st, 'zero', 'mech_hull_battle') - base, g.k.stats.stat(st, 'pc', 'mech_hull_battle')]).toEqual([10, g.k.stats.stat(fresh(), 'pc', 'mech_hull_battle')])
  })
})

describe('不變式 5063：落在整隊或這一趟的預備不疊；只落在自己身上的各做各的', () => {
  const job = { commission: 'c1' }
  it('後門：一個人備好這一件，另一個人就不用做；別件委託照樣能做；全隊加起來是一次的份', () => {
    const st = fresh(['pc', 'zero', 'mei'])
    ready(st, 'zero', DOOR, job)
    expect(prepBlock(g.k, st, 'mei', DOOR, job)).toBe('零已經備好後門了，不能疊加。')
    expect(prepBlock(g.k, st, 'mei', DOOR, { commission: 'c2' })).toBeNull()
    vi.spyOn(g.k.activity, 'active').mockReturnValue([{ kind: 'commission', id: 'c1', label: '副本' }] as never)
    expect(['pc', 'zero', 'mei'].reduce((n, who) => n + g.k.stats.stat(st, who, TRACE_START_STAT), 0)).toBe(-15)
  })

  it('戰前佈置同樣一份；主角備好的，句子寫你；擦槍兩個人各做各的', () => {
    const st = fresh()
    know(st, [PLAN, GUN])
    ready(st, 'pc', PLAN)
    expect(prepBlock(g.k, st, 'zero', PLAN)).toBe('你已經備好戰前佈置了，不能疊加。')
    expect(prepBlock(g.k, st, 'pc', PLAN)).toBeNull()
    ready(st, 'pc', GUN)
    expect(prepBlock(g.k, st, 'zero', GUN)).toBeNull()
  })

  it('情報網每件委託一次：大家合起來算，做過的人離隊了也算', () => {
    const st = fresh()
    know(st, [NET])
    st.actors.mei!.ext.abilities = { xp: 0, learned: [], equipped: [], spent: {}, commission: { c1: { [NET]: 1 } } }
    for (const who of ['pc', 'zero']) expect(prepBlock(g.k, st, who, NET, job)).toBe('這件委託的次數用完了（每件委託 1 次）。')
  })
})

describe('不變式 5064：戰鬥外的姿態，隊上會的人也開得了', () => {
  it('夥伴開偽裝：記在他身上，他的滲透檢定 +2；主角的不變；只能在戰鬥裡開的不列夥伴的', () => {
    const st = fresh()
    const ask = (who: string): number => outParts(g.k, st, who, { kind: 'check', tags: ['infiltrate'], attr: 'charm' } as never).reduce((n, p) => n + p.value, 0)
    const before = ask('zero')
    expect(stanceBlock(g.k, st, 'zero', MASK)).toBeNull()
    const d = stance(g.k, st, 'zero', MASK)
    expect(d.outcome.summary).toBe('零開了偽裝。')
    apply(st, d.changes)
    expect([ask('zero') - before, ask('pc'), abilitiesOf(st, 'zero').stance]).toEqual([2, 0, MASK])
    expect(stanceBlock(g.k, st, 'mei', MASK)).toBe('梅不在隊上。')
    expect(stanceBlock(g.k, st, 'pc', MASK)).toBe('要先裝上偽裝。')
    const mine = stanceList(g.k, st).filter((r) => r.who === 'zero').map((r) => r.ability.id)
    expect(mine).toContain(MASK)
    expect(mine).not.toContain('sk_gunner_suppress_stance')
  })
})
