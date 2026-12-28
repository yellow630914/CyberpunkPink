// v0.1.8 G10：夥伴學技能（dev/adr/0147）、請教選誰來上課的入口、修理構裝看整隊。
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import type { Change, GameState } from '../../src'
import { clone, pathTierOf } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { TREE_XP, abilitiesOf, abilityView, companionAbilities, holdingOf, learn, learnBlock, learnCost, masterTierOf, resonanceOn, treeTier } from '../../src/features/abilities'
import type { AbilityEntry } from '../../src/features/abilities'
import { outParts } from '../../src/features/abilities/out'
import { pilotSync } from '../../src/features/mech'
import { repairRows } from '../../src/features/netcombat'
import { makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 240_000, hookTimeout: 240_000 })
const C = (JSON.parse(readFileSync(new URL('../../packs/base/pack.json', import.meta.url), 'utf8')) as { content: Record<string, Rec[]> }).content
const CONTENT = [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never
const STATS = { body: 14, reflex: 14, intellect: 14, resolve: 14, charm: 14, tech: 14 }
const PATHS = [{ path: 'netrunner', slot: 'main', tier: 2 }, { path: 'pilot', slot: 'sub', tier: 1 }]
const { game: g } = makeGame({
  seed: 5, features: allFeatures(), content: CONTENT, pc: { attrs: STATS as never } as never,
  actors: [makeActor({ id: 'zero', name: '零', role: 'companion', attrs: STATS as never, ext: { paths: PATHS } } as never), makeActor({ id: 'mei', name: '梅', role: 'companion', attrs: STATS as never } as never)],
})
g.state.party = [g.state.pc!, 'zero']
const fresh = (): GameState => clone(g.state)
const setup = (changes: unknown[], st: GameState): void => g.k.changes.applyAll(st, changes as Change[])
const all = C.ability!.filter((a) => a.enemy !== true) as unknown as AbilityEntry[]
const ofTier = (path: string, tier: number): AbilityEntry[] => all.filter((a) => a.path === path && a.tier === tier)
const mate = (abilities?: Rec, paths: Rec[] = PATHS): GameState => {
  const st = fresh()
  st.actors.zero!.ext.paths = clone(paths)
  if (abilities) st.actors.zero!.ext.abilities = { xp: 0, learned: [], equipped: [], spent: {}, ...abilities }
  return st
}
/** 這一階裡不用先學同階別的技能的那幾個。 */
const front = (path: string, tier: number): AbilityEntry[] => ofTier(path, tier).filter((a) => !a.after || (all.find((b) => b.id === a.after)?.tier ?? 0) < tier)
const buy = (st: GameState, id: string): void => setup(learn(g.k, st, 'zero', id).changes, st)

describe('不變式 5050：夥伴學技能只會變多：路數階數以內的照樣算，加上自己學的', () => {
  it('學了下一階的一個技能：原本的一個都不少，多那一個；戰鬥、數值、條件問的是同一份', () => {
    const st = mate({ xp: 500 })
    const before = companionAbilities(g.k, st, 'zero')!.equipped
    const id = front('netrunner', 3)[0]!.id
    buy(st, id)
    expect(companionAbilities(g.k, st, 'zero')!.equipped.sort()).toEqual([...before, id].sort())
    expect(holdingOf(g.k, st, 'zero').learned.sort()).toEqual([...before, id].sort())
    expect(abilityView(g.k, st, 'zero').learned).toContain(id)
    expect(g.k.conditions.test({ kind: 'ability', id: ofTier('netrunner', 1)[0]!.id, who: 'zero', equipped: true } as never, { state: st, stats: g.k.stats, timeRules: g.k.timeRules })).toBe(true)
  })

  it('舊存檔：學過一個 1 階技能就只剩那一個的夥伴，讀進來照樣有全部；學過職能以外的也留著', () => {
    const [mine, other] = [ofTier('netrunner', 1)[1]!.id, ofTier('gunner', 1)[0]!.id]
    const st = mate({ learned: [mine, other], equipped: [mine], spent: { netrunner: 20, gunner: 20 } })
    const got = companionAbilities(g.k, st, 'zero')!
    expect(got.equipped).toEqual(expect.arrayContaining([...companionAbilities(g.k, mate(), 'zero')!.equipped, other]))
    expect(got.tiers).toMatchObject({ netrunner: 2, pilot: 1, gunner: 1 })
    expect(masterTierOf(g.k, st, 'zero')).toBe(2)
  })

  it('主角照自己的學習紀錄：身上有 ext.paths 也只算自己裝著的', () => {
    const st = fresh()
    st.actors.pc!.ext.paths = clone(PATHS)
    st.actors.pc!.ext.abilities = { xp: 0, learned: ['sk_netrunner_master'], equipped: ['sk_netrunner_master'], spent: { netrunner: 20 } }
    expect(companionAbilities(g.k, st, 'pc')).toBeUndefined()
    expect(holdingOf(g.k, st, 'pc')).toEqual({ learned: ['sk_netrunner_master'], equipped: ['sk_netrunner_master'] })
    expect([treeTier(g.k, st, 'pc', 'netrunner'), masterTierOf(g.k, st, 'pc')]).toEqual([1, 1])
    expect(learnCost(st, 'pc', ofTier('netrunner', 3)[0]!)).toBe(60)
    expect(learnBlock(g.k, st, 'pc', front('netrunner', 3)[0]!.id)).toContain('現在 20 點')
  })

  it('戰鬥外的被動：學到入骨的夥伴，滲透的檢定就有它', () => {
    const paths = [{ path: 'socialite', slot: 'main', tier: 3 }]
    const st = mate({ learned: ['sk_socialite_deep_in_role'], spent: { socialite: 120 } }, paths)
    const ask = (s: GameState): number => outParts(g.k, s, 'zero', { kind: 'check', tags: ['infiltrate'], attr: 'charm' } as never).reduce((n, p) => n + p.value, 0)
    expect(ask(st) - ask(mate(undefined, paths))).toBe(4)
  })
})

describe('不變式 5051：夥伴的樹從本來那一階的門檻起算：學下一階不必補回前面的', () => {
  it('2 階學第一個 3 階技能：最少花到 3 階的門檻（120−40）；之後照技能寫的；累計到了才開 4 階', () => {
    const st = mate({ xp: 1000 })
    const [a, b, c] = front('netrunner', 3) as [AbilityEntry, AbilityEntry, AbilityEntry]
    expect(learnCost(st, 'zero', a)).toBe(TREE_XP[2]! - TREE_XP[1]!)
    const d = learn(g.k, st, 'zero', a.id)
    expect(d.outcome.summary).toBe(`零學會了${a.name}（花 80 點歷練點）。`)
    setup(d.changes, st)
    expect([abilitiesOf(st, 'zero').xp, treeTier(g.k, st, 'zero', 'netrunner'), masterTierOf(g.k, st, 'zero')]).toEqual([920, 3, 3])
    expect(abilityView(g.k, st, 'zero').spent.netrunner).toBe(120)
    expect(resonanceOn(g.k, st, 'zero', 'netrunner', 3)).toBe(true)
    expect(learnCost(st, 'zero', b)).toBe(60)
    expect(learnBlock(g.k, st, 'zero', front('netrunner', 4)[0]!.id)).toContain('還沒開到 4 階（要在這棵樹累計花 240 點，現在 120 點）')
    buy(st, b.id)
    buy(st, (c ?? ofTier('netrunner', 3).find((x) => learnBlock(g.k, st, 'zero', x.id) === null)!).id)
    expect(treeTier(g.k, st, 'zero', 'netrunner')).toBe(4)
  })

  it('點數不夠、已經會了、跳階：都是引擎的句子；副職封頂在 3 階', () => {
    const poor = mate({ xp: 79 })
    const [t1, t3, t4] = [1, 3, 4].map((t) => front('netrunner', t)[0]!.id)
    expect(learnBlock(g.k, poor, 'zero', t3!)).toBe('歷練點不夠（要 80 點，現在 79 點）。')
    expect(learnBlock(g.k, poor, 'zero', t1!)).toBe('已經學會了。')
    expect(learnBlock(g.k, poor, 'zero', t4!)).toContain('現在 40 點')
    const rich = mate({ xp: 9999 })
    for (let n = 0; n < 40; n++) {
      const next = all.find((a) => a.path === 'pilot' && learnBlock(g.k, rich, 'zero', a.id) === null)
      if (!next) break
      buy(rich, next.id)
    }
    expect(all.filter((a) => a.path === 'pilot' && a.tier <= 3).every((a) => holdingOf(g.k, rich, 'zero').learned.includes(a.id))).toBe(true)
    expect(treeTier(g.k, rich, 'zero', 'pilot')).toBe(3)
    // 升上去的階，別的功能（駕駛同步、頻道、編輯台問的路數的階）也看得到
    expect([pathTierOf(g.k, rich, 'zero', 'pilot'), pilotSync(g.k, rich, 'zero')]).toEqual([3, 3])
  })
})

describe('不變式 5052：請教：隊上有人學得了，選單就有這一項；指定了別人就只看他', () => {
  const can = (st: GameState, actor?: string): boolean => g.k.conditions.test({ kind: 'can_teach', npc: 'mei', skill: 'firearms' } as never, { state: st, stats: g.k.stats, timeRules: g.k.timeRules, ...(actor ? { actor } : {}) })
  it('老師 5 級、主角 5 級、隊友 4 級：可以；隊友不在隊上：不行', () => {
    const st = fresh()
    for (const [id, n] of [['mei', 5], ['pc', 5], ['zero', 4]] as const) st.actors[id]!.skills.firearms = n
    expect([can(st), can(st, 'pc'), can(st, 'zero')]).toEqual([true, true, true])
    st.party = ['pc']
    expect([can(st), can(st, 'pc'), can(st, 'zero')]).toEqual([false, false, true])
  })
})

describe('不變式 5053：格子上的「修理構裝」看整隊：價錢是全隊的合計，有一個人修得了就能按', () => {
  const types = C.facility_type!.filter((t) => ((t.functions ?? []) as string[]).includes('repair_construct')).map((t) => t.id as string)
  const spot = C.block!.flatMap((b) => Object.entries((b.facilities ?? {}) as Record<string, Rec>).filter(([, f]) => types.includes(f.type)).map(([facility]) => ({ district: b.district, block: b.id, facility })))[0]!
  const use = (hurt: string[], cash: number): { name: string; block: string | null } => {
    const st = fresh()
    st.location = spot as never
    st.money = { cred: 0, cash }
    const guns = C.construct!.filter((c) => c.class === 'weapon').slice(0, 2).map((c) => c.id as string)
    hurt.forEach((id, i) => setup([{ op: 'actor.condition', id, condition: 'net_broken' }, { op: 'actor.ext', id, key: 'net_broken', value: [guns[i]] }], st))
    const uses = g.k.grid.listUses({ k: g.k, state: st, at: { map: 'none', at: [1, 1] }, map: { kind: 'block' } } as never, { id: spot.facility, at: [1, 1], mark: 'F', name: '構裝店' } as never)
    const u = uses.find((x) => x.id === 'netcombat.repair')!
    const total = hurt.flatMap((id) => repairRows(g.k, st, id)).reduce((n, r) => n + r.price, 0)
    expect(u.name).toBe(total > 0 ? `修理構裝（${total.toLocaleString('en-US')}）` : '修理構裝')
    return { name: u.name, block: u.block ?? null }
  }
  it('只有隊友壞了、兩個人都壞了、都沒壞、付不起', () => {
    expect(use(['zero'], 99999).block).toBeNull()
    expect(use(['pc', 'zero'], 99999).block).toBeNull()
    expect(use([], 99999)).toEqual({ name: '修理構裝', block: '身上沒有需要修的構裝。' })
    expect(use(['zero'], 0).block).toMatch(/^現金不夠/)
  })
})
