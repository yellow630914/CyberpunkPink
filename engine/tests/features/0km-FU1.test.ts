// 驗收測試：0km 收尾小單 FU1（三件）。dev/invariants.md 不變式 3863～3865。
//   ・範圍的一擊裡目標那一擊帶 area_main：abilities 的下一擊加成（boost_、next_attack 的 buff）撐到被波及的人也算完才收。
//   ・調校字典補開場狀態：忠犬原型 loyal_carrier、渴求原型 craving_refund。
//   ・冰后原型的制伏 +2 只對溺感者（check.vs: ['sink_edge']）。
// 內容一律用測試自帶的最小假資料；調校那一組讀 engine/packs/base/pack.json 與 engine/data/rules/battle_statuses.json。

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { BattleSetup, BattleUnit, BattleWeapon, ContentPack, Game, ReportDraft } from '../../src'
import { AREA_MAIN_TAG, AREA_SPLASH_TAG, BattleRun, Game as GameClass, clone, effectCtx, performAction, setupBattle } from '../../src'
import { allFeatures } from '../../src/features'
import { abilitiesFeature } from '../../src/features/abilities'
import { unitBuffs } from '../../src/features/abilities/unitdata'
import { characterFeature } from '../../src/features/character'
import { combatFeature } from '../../src/features/combat'
import { deckFeature } from '../../src/features/deck'
import { lewdFeature } from '../../src/features/lewd'
import { restFeature } from '../../src/features/rest'
import { rosterFeature } from '../../src/features/roster'
import { tuningFeature } from '../../src/features/tuning'
import { worldFeature } from '../../src/features/world'
import { CORE_PACK } from '../../data'
import { enemyUnit, makeActor, makeGame, testWeapon } from '../../src/testkit'
import type { Arena } from '../helpers/battle'
import { TEST_STATUSES, arena, duel, foe, one } from '../helpers/battle'

type Rec = Record<string, any>

const PACK_PATH = new URL('../../packs/base/pack.json', import.meta.url)
const STATUS_PATH = new URL('../../data/rules/battle_statuses.json', import.meta.url)

// =================================================================================================================================
// 一、範圍的一擊撐住下一擊加成

const dice = (...v: number[]) => [...v, ...Array(120).fill(3)]
const BOOST = { id: 'boost_limb', name: '義肢超頻', desc: '下一擊命中 +2。', mods: { hit: 2 }, until: 'own_turn_end', turns: 1, kind: 'buff' }
const ABILITY_SRC = { kind: 'ability', id: 'sk_x', name: '測試技能' } as const
const NEXT = { op: 'buff', id: 'b_next', name: '下一擊', turns: 1, until: 'next_attack', mods: [{ kind: 'hit', value: 2 }] }

const launcher = (o: Partial<BattleWeapon> = {}): BattleWeapon => ({
  ...testWeapon('pistol', 30), id: 'gl', name: '榴彈槍', class: 'heavy', range: [1, 8], mag: { now: 3, max: 3 }, area: { cells: 2 }, ...o,
})
const dummy = () => foe('minion', { evade: 0, armor: 0, dmgMult: { hp: 1, load: 1 } })
const field = (weapon: BattleWeapon, foes = 3): Arena => {
  const a = arena(duel([one({ weapons: [weapon] })], Array.from({ length: foes }, dummy)), [combatFeature, abilitiesFeature], (k) => k.content.loadPack({ id: 'fu1', content: { battle_status: [...TEST_STATUSES, BOOST] } }))
  return a
}
const shoot = (a: Arena) => a.k.battle.getAction('shoot')!
const boosted = (u: BattleUnit): boolean => u.statuses.some((s) => s.id === 'boost_limb')
const buffed = (u: BattleUnit): boolean => unitBuffs(u).some((b) => b.id === 'b_next')

/** 每一擊 attack.before 的時候：打誰、帶哪些標籤、攻擊的人身上有沒有超頻與下一擊的 buff。 */
interface Strike { target: string; tags: string[]; boost: boolean; buff: boolean }
const watch = (a: Arena): Strike[] => {
  const seen: Strike[] = []
  a.k.battle.on('attack.before', 'fu1_probe', ({ attacker, target, opts }) => void seen.push({ target: target.id, tags: [...(opts.tags ?? [])], boost: boosted(attacker), buff: buffed(attacker) }), 100)
  return seen
}
const prime = (a: Arena, run: BattleRun): void => {
  run.applyStatus(a.ally(1), 'boost_limb')
  run.effects([NEXT], { user: a.ally(1), target: { unit: 'a1' }, source: ABILITY_SRC, n: { tier: 1 } })
}

describe('0km-FU1 一：範圍的一擊撐住「下一擊」加成（不變式 3863）', () => {
  it('射擊打兩格：目標那一擊帶 area_main、被波及的帶 splash，三擊都吃得到超頻與下一擊的 buff；打完才收', () => {
    const a = field(launcher())
    const seen = watch(a)
    const run = a.run(dice(15))
    prime(a, run)
    expect(boosted(a.ally(1)) && buffed(a.ally(1))).toBe(true)
    performAction(run, a.ally(1), shoot(a), { unit: 'f2' }, { action: 'shoot', target: { unit: 'f2' }, pick: { also: 3 } })
    expect(seen.map((s) => s.target)).toEqual(['f2', 'f3'])
    expect(seen[0]!.tags).toContain(AREA_MAIN_TAG)
    expect(seen[0]!.tags).not.toContain(AREA_SPLASH_TAG)
    expect(seen[0]!.tags).not.toContain('area')
    expect(seen[1]!.tags).toContain(AREA_SPLASH_TAG)
    expect(seen[1]!.tags).not.toContain(AREA_MAIN_TAG)
    expect(seen.every((s) => s.boost && s.buff)).toBe(true)
    expect(boosted(a.ally(1))).toBe(false)
    expect(buffed(a.ally(1))).toBe(false)
  })

  it('範圍的一擊之後的下一次射擊吃不到（已經用掉了）', () => {
    const a = field(launcher())
    const seen = watch(a)
    const run = a.run(dice(15))
    prime(a, run)
    performAction(run, a.ally(1), shoot(a), { unit: 'f2' }, { action: 'shoot', target: { unit: 'f2' }, pick: { also: 3 } })
    a.ally(1).weapons[0]!.mag!.now = 3
    performAction(run, a.ally(1), shoot(a), { unit: 'f1' }, { action: 'shoot', target: { unit: 'f1' }, pick: { also: 2 } })
    const second = seen.filter((s) => s.tags.includes(AREA_MAIN_TAG) || s.tags.includes(AREA_SPLASH_TAG)).slice(2)
    expect(second.length).toBeGreaterThan(0)
    expect(second.every((s) => !s.boost && !s.buff)).toBe(true)
  })

  it('沒有被波及的人（相鄰那格沒站人）：目標那一擊不帶 area_main，照舊在那一擊之後就收', () => {
    const a = field(launcher(), 1)
    const seen = watch(a)
    const run = a.run(dice(15))
    prime(a, run)
    performAction(run, a.ally(1), shoot(a), { unit: 'f1' }, { action: 'shoot', target: { unit: 'f1' }, pick: { also: 2 } })
    expect(seen).toHaveLength(1)
    expect(seen[0]!.tags).not.toContain(AREA_MAIN_TAG)
    expect(boosted(a.ally(1))).toBe(false)
    expect(buffed(a.ally(1))).toBe(false)
  })

  it('單點的一擊（武器不打兩格）照舊：一擊之後就收', () => {
    const a = field(launcher({ area: undefined }))
    const seen = watch(a)
    const run = a.run(dice(15))
    prime(a, run)
    performAction(run, a.ally(1), shoot(a), { unit: 'f2' }, { action: 'shoot', target: { unit: 'f2' } })
    expect(seen).toHaveLength(1)
    expect(seen[0]!.boost && seen[0]!.buff).toBe(true)
    expect(boosted(a.ally(1))).toBe(false)
    expect(buffed(a.ally(1))).toBe(false)
  })

  it('直接呼叫 run.attack 的範圍一擊（沒有行動）：打完還撐著；同一個人的下一次攻擊開打前收掉，那一擊吃不到', () => {
    const a = field(launcher())
    const seen = watch(a)
    const run = a.run(dice(15))
    prime(a, run)
    run.attack(a.ally(1), a.foe(2), { area: { slots: [3] } })
    expect(boosted(a.ally(1)) && buffed(a.ally(1))).toBe(true)
    run.attack(a.ally(1), a.foe(1))
    expect(seen.map((s) => [s.target, s.boost && s.buff])).toEqual([['f2', true], ['f3', true], ['f1', false]])
    expect(boosted(a.ally(1)) || buffed(a.ally(1))).toBe(false)
  })

  it('直接呼叫的範圍一擊之後，他的回合結束也會收', () => {
    const a = field(launcher())
    const run = a.run(dice(15))
    prime(a, run)
    run.attack(a.ally(1), a.foe(2), { area: { slots: [3] } })
    expect(buffed(a.ally(1))).toBe(true)
    a.k.battle.emit('turn.end', { run, unit: a.ally(1) })
    expect(buffed(a.ally(1))).toBe(false)
    expect(a.ally(1).uses.area_pending).toBeUndefined()
  })

  it('目標那一擊沒有發生（被取消）：不波及，也不留下待收的旗標', () => {
    const a = field(launcher())
    const run = a.run(dice(15))
    prime(a, run)
    run.attack(a.ally(1), a.foe(2), { area: { slots: [3] }, cancel: 'test' } as never)
    expect(a.ally(1).uses.area_pending).toBeUndefined()
    expect(boosted(a.ally(1))).toBe(true)
  })
})

// =================================================================================================================================
// 二、三、調校

const BRIDGE = { sensitivity: 30, tolerance: 30, craving: 30, docility: 40 }
const buddy = () => makeActor({ id: 'npc_buddy', name: '小白', role: 'companion', age: 26, gender: 'female', skills: { negotiate: 2 }, ext: { bridge: { ...BRIDGE } } })

const entries = (): Rec[] => (JSON.parse(readFileSync(PACK_PATH, 'utf8')) as { content: { tuning: Rec[] } }).content.tuning
const by = (id: string): Rec => entries().find((t) => t.id === id)!
const statuses = (): Rec[] => JSON.parse(readFileSync(STATUS_PATH, 'utf8')) as Rec[]

const realPack = (ids: string[]): ContentPack => ({
  id: 'fu1_real',
  content: { battle_status: statuses(), tendency_tag: [], tuning: ids.map((id) => structuredClone(by(id))) },
} as unknown as ContentPack)

const tg = (ids: string[]) => makeGame({
  features: [characterFeature, worldFeature, lewdFeature, deckFeature, tuningFeature, combatFeature, rosterFeature, restFeature], content: [realPack(ids)], seed: 7,
  pc: { hp: 40, ext: { bridge: { ...BRIDGE } } },
  actors: [buddy()],
  patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 20000, cash: 1000 } },
}).game
type G = ReturnType<typeof tg>

const draft = (changes: ReportDraft['changes'], action = 'test.step'): ReportDraft => ({
  kind: 'action', action, location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
})
const fx = (g: Game, effects: Rec[], actor = 'pc') => {
  const ctx = effectCtx(g.k, g.state, { source: 'builtin', actor })
  const errors = g.k.effects.validate(effects as never, ctx)
  if (errors.length > 0) throw new Error(errors.join('；'))
  const res = g.k.effects.resolve(effects as never, ctx)
  if (res.changes.length > 0) g.commit(draft(res.changes, 'test.effect'))
}
const fit = (g: G, id: string, target?: string) => fx(g, [{ kind: 'tuning', id, ...(target ? { target } : {}) }])

const fight = (g: G) => {
  const setup: BattleSetup = { mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [{ from: 'actor', id: 'pc' }, { from: 'actor', id: 'npc_buddy' }], foes: [{ from: 'unit', unit: enemyUnit('minion', 1) as Record<string, unknown> }] }
  const battle = clone(setupBattle(g.k, g.state, setup).battle)
  const run = new BattleRun(g.k, g.state, battle)
  const byActor = (id: string) => Object.values(run.battle.units).find((u) => u.actor === id)!
  return { run, pc: byActor('pc'), bud: byActor('npc_buddy'), foe: run.battle.units.f1 as BattleUnit }
}
const sumMods = (run: BattleRun, kind: string, u: BattleUnit, other?: BattleUnit, tags: string[] = []): number => run.mods(kind as never, u, other, undefined, tags).reduce((s, p) => s + p.value, 0)

describe('0km-FU1 二：忠犬原型、渴求原型的開場狀態（不變式 3864）', () => {
  it('pack 的忠犬原型帶 { battle_status: loyal_carrier }、渴求原型帶 { battle_status: craving_refund }，狀態表裡都有', () => {
    expect(by('tn_loyal_dog_proto').effects).toContainEqual({ battle_status: 'loyal_carrier' })
    expect(by('tn_craving_proto').effects).toContainEqual({ battle_status: 'craving_refund' })
    const ids = statuses().map((s) => s.id)
    expect(ids).toContain('loyal_carrier')
    expect(ids).toContain('craving_refund')
  })

  it('這兩筆載得進整組功能；轉換器的 unresolved 沒有 engine-gap', () => {
    const extra = { id: 'fu1_pack', content: { battle_status: statuses(), tuning: ['tn_loyal_dog_proto', 'tn_craving_proto'].map((id) => structuredClone(by(id))) } } as unknown as ContentPack
    expect(() => new GameClass({ features: allFeatures(), content: [CORE_PACK, extra] })).not.toThrow()
    const un = (JSON.parse(readFileSync(new URL('../../../tools/import/out/tuning.unresolved.json', import.meta.url), 'utf8')) as { unresolved: Rec[] }).unresolved
    expect(un.filter((u) => u.class === 'engine-gap')).toEqual([])
  })

  it('裝著渴求的人開打時身上掛著 craving_refund；沒裝的沒有', () => {
    const g = tg(['tn_craving_proto'])
    fit(g, 'tn_craving_proto')
    const w = fight(g)
    expect(w.pc.statuses.map((s) => s.id)).toContain('craving_refund')
    expect(w.bud.statuses.map((s) => s.id)).not.toContain('craving_refund')
    const w2 = fight(tg(['tn_craving_proto']))
    expect(w2.pc.statuses.map((s) => s.id)).not.toContain('craving_refund')
  })

  it('裝著忠犬原型的人開打時身上掛著 loyal_carrier', () => {
    const g = tg(['tn_loyal_dog_proto'])
    fit(g, 'tn_loyal_dog_proto', 'npc_buddy')
    const w = fight(g)
    expect(w.pc.statuses.map((s) => s.id)).toContain('loyal_carrier')
    expect(w.bud.statuses.map((s) => s.id)).not.toContain('loyal_carrier')
  })
})

describe('0km-FU1 三：冰后原型的制伏只對溺感者（不變式 3865）', () => {
  it('pack 的冰后原型 effects 是 subdue ＋ vs sink_edge；unresolved 裡沒有它的 approx', () => {
    expect(by('tn_ice_queen_proto').effects).toContainEqual({ check: { tags: ['subdue'], vs: ['sink_edge'] }, amount: 2 })
    const un = (JSON.parse(readFileSync(new URL('../../../tools/import/out/tuning.unresolved.json', import.meta.url), 'utf8')) as { unresolved: Rec[] }).unresolved
    expect(un.filter((u) => u.id === 'tn_ice_queen_proto')).toEqual([])
  })

  it('真的資料：對象帶 sink_edge 才 +2；一般敵人、別的檢定、搭檔都不加', () => {
    const g = tg(['tn_ice_queen_proto'])
    fit(g, 'tn_ice_queen_proto')
    const w = fight(g)
    expect(sumMods(w.run, 'save', w.pc, w.foe, ['subdue'])).toBe(0)
    w.foe.tags.push('sink_edge')
    expect(sumMods(w.run, 'save', w.pc, w.foe, ['subdue'])).toBe(2)
    expect(sumMods(w.run, 'save', w.pc, w.foe, ['flee'])).toBe(0)
    expect(sumMods(w.run, 'save', w.bud, w.foe, ['subdue'])).toBe(0)
  })
})
