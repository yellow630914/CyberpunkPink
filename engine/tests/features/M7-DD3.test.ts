// 驗收測試：dev/work/M7-DD3.md（不變式 2394～2404；dev/adr/0043）。
// 生命傷害的百分比（hp_dealt_pct、hp_taken_pct，夾在 numbers.hpPct）、「被命中一次就用掉」（until: next_hit_taken）、掛點 damage.taken、
// 技能 buff 的 next_attack 與 next_hit_taken 會結束（AR10）、武器 fx 的 suppress_dc（GD2）與 hp_dealt_pct、burst 標籤（GD3）、戰敗抽版本避開開不了的（GA1）。
// 內容一律是測試自帶的最小假資料（狀態、技能、零件、戰敗事件），不讀 engine/data（battle_mode 的 meat 那一筆除外：拿來改 numbers.hpPct）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { AttackOpts, BattleInput, BattleRun, BattleUnit, BattleWeapon, ContentPack, ItemStack, Kernel, RollPart } from '../../src'
import { BURST_TAG, DEFAULT_NUMBERS, MOD_KINDS, MOD_NAMES, STATUS_UNTILS, WEAPON_FX_KEYS, beginTurn, createKernel, mergeWeaponFx, openVersions, readyFeatures, weaponFxOf, weaponFxProblems } from '../../src'
import { abilitiesFeature } from '../../src/features/abilities'
import { suppressAfter } from '../../src/features/abilities/suppress'
import type { SuppressDef } from '../../src/features/abilities/types'
import { unitBuffs } from '../../src/features/abilities/unitdata'
import { allFeatures } from '../../src/features'
import { combatFeature } from '../../src/features/combat'
import { applyFx, fxOf } from '../../src/features/combat/fx'
import { defeatFeature, pickDefeat } from '../../src/features/defeat'
import { openVersions as directorOpenVersions } from '../../src/features/director/cast'
import { weaponOf } from '../../src/features/gear'
import { TEST_COMBAT, makeGame, testWeapon } from '../../src/testkit'
import meatModes from '../../data/rules/battle_modes.json'
import type { Arena } from '../helpers/battle'
import { TEST_STATUSES, arena, duel, foe, one } from '../helpers/battle'

type Rec = Record<string, any>

// ---- 假資料 ----

const ST = (id: string, mods: Rec, until = 'battle_end'): Rec => ({ id, name: id, desc: `${id}。`, mods, until, turns: 1, kind: 'buff' })
const STATUSES: Rec[] = [
  ...TEST_STATUSES,
  // 強化：下一擊 +50%（到他下一次攻擊）
  ST('tst_strong', { hp_dealt_pct: 50 }, 'next_attack'),
  ST('tst_weak', { hp_dealt_pct: -30 }),
  ST('tst_weaker', { hp_dealt_pct: -40 }),
  ST('tst_big', { hp_dealt_pct: 200 }),
  // 易傷：受到的 +100%
  ST('tst_vuln', { hp_taken_pct: 100 }),
  // 格擋：受到的 −50%，被命中一次就用掉
  ST('tst_block', { hp_taken_pct: -50 }, 'next_hit_taken'),
]

const TREE = { id: 'tst', name: '測試', tree: '測試樹', category: 'meat', signature: 'sk_dd3_wall', domains: { meat: 'strong', net: 'none', opinion: 'none' }, resonance: [] }
const sk = (id: string, more: Rec = {}): Rec => ({
  id, name: id, path: 'tst', category: 'meat', tier: 1, layer: id === 'sk_dd3_wall' ? 'signature' : 'front', kind: 'active', cap: 1, xp: 20, cells: 1,
  ...(id === 'sk_dd3_wall' ? {} : { after: 'sk_dd3_wall' }), text: `${id}。`, net: null, opinion: null, ...more,
})
const ABILITIES: Rec[] = [
  // 火力牆的形狀：花 3 格（不扣彈匣），壓制 DC 12
  sk('sk_dd3_wall', { use: { ap: 1 }, meat: { target: 'enemy', attack: { spend: 3, free_mag: true, suppress: { dc: 12, skill: 'composure' } } } }),
  sk('sk_dd3_tap', { use: { ap: 1 }, meat: { target: 'enemy', attack: { spend: 1, free_mag: true } } }),
]
const PACK = { id: 'dd3_test', content: { battle_status: STATUSES, path: [TREE], ability: ABILITIES } } as unknown as ContentPack
/** 沒有裝 abilities 的場地只載狀態 */
const STATUS_PACK = { id: 'dd3_status', content: { battle_status: STATUSES } } as unknown as ContentPack

/** 探針：每一擊 attack.before 之後的標籤、每一次 damage.taken（連同那時候目標身上的狀態）；花 2 格以上的一擊命中 −3（後座力）。 */
interface Probe { tags: string[][]; taken: Array<Rec & { holding: string[] }> }
const probe = (k: Kernel): Probe => {
  const p: Probe = { tags: [], taken: [] }
  k.battle.on('attack.before', 'dd3_probe', ({ opts }) => void p.tags.push([...(opts.tags ?? [])]))
  k.battle.on('damage.taken', 'dd3_probe', ({ target, by, amount, track, tags }) => {
    p.taken.push({ target: target.id, ...(by ? { by: by.id } : {}), amount, track, ...(tags ? { tags } : {}), holding: target.statuses.map((s) => s.id) })
  })
  k.battle.modifier('dd3_probe', (q): RollPart[] => (q.kind === 'hit' && q.tags.includes(BURST_TAG) ? [{ label: '後座力', value: -3, source: 'situation' }] : []))
  // 同一筆傷害裡才給上去的 next_hit_taken（ext.giveBlock）：這一次不拿掉
  k.battle.on('damage.hp', 'dd3_probe', ({ run, target }) => {
    if (target.ext.giveBlock) run.applyStatus(target, 'tst_block')
  })
  return p
}

const quiet = { ap: { now: 0, max: 0, regen: 0 } }
const me = (o: Rec = {}, i = 1) => one({ weapon: 'pistol', armor: 0, ...quiet, ext: { abilities: { equipped: ['sk_dd3_wall', 'sk_dd3_tap'], tiers: { tst: 1 } } }, ...o } as never, i)
const them = (o: Rec = {}) => foe('minion', { armor: 0, evade: 10, hp: { now: 100, max: 100 }, dmgMult: { hp: 1, load: 1 }, ...quiet, ...o } as never)

/** 核心的場地（TEST_COMBAT）；withAbilities 換成 combat＋abilities（技能 buff、free_mag）。 */
function world(o: { allies?: unknown[]; foes?: unknown[]; full?: boolean; prepare?: (k: Kernel) => void } = {}): Arena & { probe: Probe } {
  let p!: Probe
  const a = arena(duel(o.allies ?? [me(), me({}, 2)], o.foes ?? [them(), them()]), o.full ? [combatFeature, abilitiesFeature] : [TEST_COMBAT], (k) => {
    k.content.loadPack(o.full ? PACK : STATUS_PACK)
    o.prepare?.(k)
    p = probe(k)
    if (o.full) readyFeatures(k)
  })
  return Object.assign(a, { probe: p })
}
const dice = (...v: number[]): number[] => [...v, ...Array(120).fill(3)]
const hp = (u: BattleUnit): number => u.hp!.now
const ids = (u: BattleUnit): string[] => u.statuses.map((s) => s.id)
const dmgBeats = (run: BattleRun, target: string) => run.beats.filter((b) => b.tag === 'damage' && (b.data as Rec | undefined)?.target === target)
const attackRoll = (run: BattleRun, attacker: string) => run.beats.find((b) => ['hit', 'miss', 'crit'].includes(b.tag ?? '') && (b.data as Rec | undefined)?.attacker === attacker)?.roll
const ABILITY_SRC = { kind: 'ability', id: 'sk_x', name: '測試技能' } as const
const give = (run: BattleRun, user: string, target: string, e: Rec): void => {
  run.effects([e], { user: run.unit(user), target: { unit: target }, source: ABILITY_SRC, n: { tier: 1 } })
}
const perform = (a: Arena, run: BattleRun, unitId: string, action: string, input: Rec = {}): void => {
  a.k.battle.getAction(action)!.run(run, a.battle.units[unitId]!, (input.target as never) ?? null, { action, ...input } as BattleInput)
}

// ---- 2394 ----

describe('2394 生命百分比的修正種類', () => {
  it('「2394」MOD_KINDS 有 hp_dealt_pct、hp_taken_pct，有名字；狀態的 mods 寫得進去、run.mods 問得到', () => {
    expect(MOD_KINDS).toContain('hp_dealt_pct')
    expect(MOD_KINDS).toContain('hp_taken_pct')
    expect(MOD_NAMES.hp_dealt_pct).toBe('造成的生命傷害％')
    expect(MOD_NAMES.hp_taken_pct).toBe('受到的生命傷害％')
    const k = createKernel([TEST_COMBAT])
    expect(k.content.validate('battle_status', [ST('x', { hp_dealt_pct: 20, hp_taken_pct: -10 })])).toEqual([])
    const a = world()
    const run = a.run()
    run.applyStatus(a.ally(1), 'tst_strong')
    run.applyStatus(a.foe(1), 'tst_vuln')
    expect(run.mods('hp_dealt_pct', a.ally(1)).map((p) => p.value)).toEqual([50])
    expect(run.mods('hp_taken_pct', a.foe(1)).map((p) => p.value)).toEqual([100])
  })
})

// ---- 2395 ----

describe('2395 生命百分比的算法（COMBAT_SYSTEM 第 4 節）', () => {
  it('「2395」做的人那一邊 × 被打的人那一邊，各自夾、各自四捨五入；那一拍帶 dealt_pct、taken_pct', () => {
    const a = world()
    const run = a.run()
    run.applyStatus(a.ally(1), 'tst_strong')
    run.applyStatus(a.foe(1), 'tst_vuln')
    // 10 × 1.5 × 2
    expect(run.damage(a.foe(1), 10, 'physical', a.ally(1))).toEqual({ dealt: 30, track: 'hp' })
    expect(hp(a.foe(1))).toBe(70)
    expect(dmgBeats(run, 'f1').at(-1)!.data).toMatchObject({ amount: 30, dealt_pct: 50, taken_pct: 100 })
    // 相乘不相加：+50% 碰上格擋 −50%：10 × 1.5 = 15，× 0.5 = 7.5 → 8（相加會是 10）
    const b = world()
    const r2 = b.run()
    r2.applyStatus(b.ally(1), 'tst_strong')
    r2.applyStatus(b.foe(1), 'tst_block')
    expect(r2.damage(b.foe(1), 10, 'physical', b.ally(1)).dealt).toBe(8)
  })

  it('「2395」同一個方向的合計夾在 −50～+100；最少 1；這一擊自己帶的 hpDealtPct 和修正合計一起夾；沒有做的人照樣乘被打的那一邊', () => {
    const a = world()
    const run = a.run()
    run.applyStatus(a.ally(1), 'tst_big')
    expect(run.damage(a.foe(1), 10, 'physical', a.ally(1)).dealt).toBe(20)
    expect(dmgBeats(run, 'f1').at(-1)!.data).toMatchObject({ dealt_pct: 100 })
    run.removeStatus(a.ally(1), 'tst_big')
    run.applyStatus(a.ally(1), 'tst_weak')
    run.applyStatus(a.ally(1), 'tst_weaker')
    // −70 → −50
    expect(run.damage(a.foe(1), 10, 'physical', a.ally(1)).dealt).toBe(5)
    expect(run.damage(a.foe(1), 1, 'physical', a.ally(1)).dealt).toBe(1)
    expect(run.hpPct(a.ally(1), 'hp_dealt_pct')).toBe(-50)
    // 修正 −70 加上這一擊自己帶的 +40：−30
    expect(run.damage(a.foe(1), 10, 'physical', a.ally(1), { hpDealtPct: 40 }).dealt).toBe(7)
    // 沒有做的人：只算這一擊自己帶的；被打的人那一邊照乘
    const b = world()
    const r2 = b.run()
    expect(r2.damage(b.foe(1), 10, 'physical', undefined, { hpDealtPct: 20 }).dealt).toBe(12)
    r2.applyStatus(b.foe(1), 'tst_vuln')
    expect(r2.damage(b.foe(1), 10, 'physical').dealt).toBe(20)
    // 沒有百分比的那一拍不寫 dealt_pct、taken_pct
    const c = world()
    const r3 = c.run()
    r3.damage(c.foe(1), 10, 'physical', c.ally(1))
    expect(dmgBeats(r3, 'f1').at(-1)!.data).not.toHaveProperty('dealt_pct')
    expect(dmgBeats(r3, 'f1').at(-1)!.data).not.toHaveProperty('taken_pct')
  })

  it('「2395」感載軌、每回合發作的持續傷害、打和人重疊的東西不吃百分比', () => {
    const a = world()
    const run = a.run()
    run.applyStatus(a.ally(1), 'tst_strong')
    run.applyStatus(a.foe(1), 'tst_vuln')
    const load0 = a.foe(1).load!.now
    expect(run.damage(a.foe(1), 10, 'neural', a.ally(1))).toEqual({ dealt: 10, track: 'load' })
    expect(a.foe(1).load!.now - load0).toBe(10)
    run.applyStatus(a.foe(1), 'bleeding')
    const before = hp(a.foe(1))
    beginTurn(run, a.foe(1))
    expect(before - hp(a.foe(1))).toBe(2)
    const o = run.addOverlay({ side: 'foe', slot: 2, kind: 'turret', name: '砲台', hp: { now: 50, max: 50 }, armor: 0, evade: 0 })
    expect(run.damageOverlay(o, 10, 'physical', a.ally(1)).dealt).toBe(10)
  })
})

// ---- 2396 ----

describe('2396 numbers.hpPct（CORE_RULES 7.4）', () => {
  const meat = () => structuredClone((meatModes as Rec[]).find((m) => m.id === 'meat')!)
  it('「2396」預設 −50～+100；battle_mode 蓋得掉；格式不對擋下', () => {
    expect(DEFAULT_NUMBERS.hpPct).toEqual({ min: -50, max: 100 })
    const k = createKernel([TEST_COMBAT])
    const withHp = (v: unknown): string[] => k.content.validate('battle_mode', [{ ...meat(), numbers: { ...meat().numbers, hpPct: v } }]).filter((m) => m.includes('hpPct'))
    expect(withHp({ min: -20, max: 30 })).toEqual([])
    expect(withHp({ min: 10, max: 100 })).not.toEqual([])
    expect(withHp({ min: -50 })).not.toEqual([])
    expect(withHp({ min: -150, max: 100 })).not.toEqual([])
    expect(withHp({ min: -50, max: -1 })).not.toEqual([])
    expect(withHp(50)).not.toEqual([])
    // 蓋掉之後：+50 夾成 +30
    const a = world({ prepare: (kk) => void kk.content.load('battle_mode', [{ ...meat(), numbers: { ...meat().numbers, hpPct: { min: -20, max: 30 } } }]) })
    const run = a.run()
    expect(run.n.hpPct).toEqual({ min: -20, max: 30 })
    run.applyStatus(a.ally(1), 'tst_strong')
    expect(run.damage(a.foe(1), 10, 'physical', a.ally(1)).dealt).toBe(13)
  })
})

// ---- 2397 ----

describe('2397 until: next_hit_taken（被命中一次就用掉）', () => {
  it('「2397」給上去是 { at: hit_taken }；擋光、機體吃下、持續傷害、addLoad、沒打中都不算；實際扣到生命才拿掉，記一拍', () => {
    expect(STATUS_UNTILS).toContain('next_hit_taken')
    const a = world()
    const run = a.run(dice(1))
    const f = a.foe(1)
    run.applyStatus(f, 'tst_block')
    expect(f.statuses.find((s) => s.id === 'tst_block')!.until).toEqual({ at: 'hit_taken' })
    run.applyStatus(f, 'tst_vuln', { until: 'next_hit_taken' })
    expect(f.statuses.find((s) => s.id === 'tst_vuln')!.until).toEqual({ at: 'hit_taken' })
    run.removeStatus(f, 'tst_vuln')
    // 沒打中（自然 1）
    run.attack(a.ally(1), f)
    // 護甲擋光
    f.armor = 5
    expect(run.damage(f, 3, 'physical', a.ally(1)).dealt).toBe(0)
    f.armor = 0
    // 機體吃下
    f.hull = { id: 'h', name: '機甲', hp: { now: 50, max: 50 }, armor: 0, backlash: 0 }
    expect(run.damage(f, 10, 'physical', a.ally(1)).track).toBe('hull')
    delete f.hull
    // 持續傷害、直接加感載
    run.applyStatus(f, 'bleeding')
    beginTurn(run, f)
    run.addLoad(f, 3)
    expect(ids(f)).toContain('tst_block')
    // 實際扣到生命：這一下吃到 −50%，之後拿掉
    expect(run.damage(f, 20, 'physical', a.ally(1)).dealt).toBe(10)
    expect(ids(f)).not.toContain('tst_block')
    expect(run.beats.some((b) => b.tag === 'status.end' && (b.data as Rec | undefined)?.status === 'tst_block')).toBe(true)
    expect(run.damage(f, 20, 'physical', a.ally(1)).dealt).toBe(20)
  })

  it('「2397」感載也算受傷；同一筆傷害裡才給上去的（這一筆的處理函式給的）不在這一次拿掉', () => {
    const a = world()
    const run = a.run()
    run.applyStatus(a.foe(1), 'tst_block')
    run.damage(a.foe(1), 5, 'neural', a.ally(1))
    expect(ids(a.foe(1))).not.toContain('tst_block')
    a.foe(2).ext.giveBlock = true
    run.damage(a.foe(2), 10, 'physical', a.ally(1))
    expect(ids(a.foe(2))).toContain('tst_block')
    delete a.foe(2).ext.giveBlock
    run.damage(a.foe(2), 10, 'physical', a.ally(1))
    expect(ids(a.foe(2))).not.toContain('tst_block')
  })
})

// ---- 2398 ----

describe('2398 掛點 damage.taken', () => {
  it('「2398」實際扣到東西才發一次（hp、load、hull），帶 by、amount、track、攻擊的 tags；發的時候 next_hit_taken 還在；倒下的那一下也發', () => {
    const a = world()
    const run = a.run(dice(20))
    const f = a.foe(1)
    run.applyStatus(f, 'tst_block')
    run.damage(f, 10, 'physical', a.ally(1))
    expect(a.probe.taken).toEqual([{ target: 'f1', by: 'a1', amount: 5, track: 'hp', holding: ['tst_block'] }])
    // 擋光、持續傷害：不發
    f.armor = 50
    run.damage(f, 3, 'physical', a.ally(1))
    f.armor = 0
    run.applyStatus(f, 'bleeding')
    beginTurn(run, f)
    expect(a.probe.taken).toHaveLength(1)
    // 感載、機體
    run.damage(f, 4, 'neural', a.ally(1))
    f.hull = { id: 'h', name: '機甲', hp: { now: 50, max: 50 }, armor: 0, backlash: 0 }
    run.damage(f, 6, 'physical')
    delete f.hull
    expect(a.probe.taken.slice(1).map((t) => [t.track, t.amount])).toEqual([['load', 4], ['hull', 6]])
    // 攻擊帶的標籤
    run.attack(a.ally(1), f, { tags: ['tst'] })
    expect(a.probe.taken.at(-1)!.tags).toContain('tst')
    // 倒下的那一下
    const g = a.foe(2)
    g.hp!.now = 3
    run.damage(g, 10, 'physical', a.ally(1))
    expect(g.out).toBe('down')
    // amount 和 run.damage 回傳的 dealt 一樣：算好的量，不截在剩下的生命
    expect(a.probe.taken.at(-1)).toMatchObject({ target: 'f2', amount: 10, track: 'hp' })
  })
})

// ---- 2399 ----

describe('2399 技能 buff 的 next_attack、next_hit_taken（AR10）', () => {
  const NEXT = { op: 'buff', id: 'b_next', name: '下一擊', turns: 1, until: 'next_attack', mods: [{ kind: 'hp_dealt_pct', value: 50 }], on_end: [{ op: 'heal', amount: 1 }] }
  const GUARD = { op: 'buff', id: 'b_guard', name: '格擋', turns: 1, until: 'next_hit_taken', mods: [{ kind: 'hp_taken_pct', value: -50 }] }

  it('「2399」next_attack：自己的一次攻擊結算完就結束（沒打中也算）、記一拍、做 on_end；回合結束、別人的攻擊、受傷都不結束', () => {
    const a = world({ full: true })
    const run = a.run(dice(1, 1))
    const u = a.ally(1)
    give(run, 'a1', 'a1', NEXT)
    expect(unitBuffs(u).map((b) => b.id)).toEqual(['b_next'])
    // buff 的 mods 也寫得進生命百分比：10 × 1.5
    expect(run.damage(a.foe(1), 10, 'physical', u).dealt).toBe(15)
    a.k.battle.emit('turn.end', { run, unit: u })
    a.k.battle.emit('turn.start', { run, unit: u })
    run.attack(a.ally(2), a.foe(1))
    run.damage(u, 5, 'physical', a.foe(1))
    expect(unitBuffs(u).map((b) => b.id)).toEqual(['b_next'])
    const hpBefore = hp(u)
    run.attack(u, a.foe(1))
    expect(unitBuffs(u)).toEqual([])
    expect(run.beats.some((b) => b.tag === 'status.end' && (b.data as Rec | undefined)?.buff === 'b_next')).toBe(true)
    expect(hp(u)).toBe(hpBefore + 1)
  })

  it('「2399」next_hit_taken：一筆傷害實際扣到他的生命或感載就結束；擋光、機體吃下、別人受傷不結束', () => {
    const a = world({ full: true })
    const run = a.run()
    const u = a.ally(1)
    give(run, 'a1', 'a1', GUARD)
    run.damage(a.ally(2), 10, 'physical', a.foe(1))
    u.armor = 50
    run.damage(u, 3, 'physical', a.foe(1))
    u.armor = 0
    u.hull = { id: 'h', name: '機甲', hp: { now: 50, max: 50 }, armor: 0, backlash: 0 }
    run.damage(u, 10, 'physical', a.foe(1))
    delete u.hull
    expect(unitBuffs(u).map((b) => b.id)).toEqual(['b_guard'])
    expect(run.damage(u, 10, 'physical', a.foe(1)).dealt).toBe(5)
    expect(unitBuffs(u)).toEqual([])
    expect(run.damage(u, 10, 'physical', a.foe(1)).dealt).toBe(10)
  })
})

// ---- 2400 ----

describe('2400 fx 鍵 suppress_dc（GD2）', () => {
  const W = (fx?: Rec, ammo?: string): BattleWeapon => ({ ...testWeapon('rifle', 4), mag: { now: 4, max: 4 }, traits: ['sweep'], ...(fx ? { ext: { fx } } : {}), ...(ammo ? { ammo } : {}) })

  it('「2400」鍵表：整數、相加；weaponFxOf ＝自己的＋特殊彈的；combat 的 fxOf 就是它', () => {
    expect(WEAPON_FX_KEYS.suppress_dc.merge).toBe('sum')
    expect(mergeWeaponFx({ suppress_dc: 1 }, { suppress_dc: 2 })).toEqual({ suppress_dc: 3 })
    expect(weaponFxProblems({ suppress_dc: 1.5 })).not.toEqual([])
    expect(weaponFxProblems({ suppress_dc: -2 })).toEqual([])
    const content = { get: (kind: string, id: string) => (kind === 'item' && id === 'am_x' ? { id, ammo: { fits: ['rifle'], fx: { suppress_dc: 1, hp_dealt_pct: 10 } } } : undefined) }
    expect(weaponFxOf(content, W({ suppress_dc: 2 }, 'am_x'))).toEqual({ suppress_dc: 3, hp_dealt_pct: 10 })
    expect(weaponFxOf(content, W(undefined, 'am_x'))).toEqual({ suppress_dc: 1, hp_dealt_pct: 10 })
    expect(weaponFxOf(content, W())).toBeUndefined()
    expect(fxOf({ content } as never, W({ suppress_dc: 2 }, 'am_x'))).toEqual(weaponFxOf(content, W({ suppress_dc: 2 }, 'am_x')))
  })

  it('「2400」掃射的定力 DC 13 ＋ 武器的 suppress_dc', () => {
    for (const [fx, dc] of [[undefined, 13], [{ suppress_dc: 2 }, 15]] as const) {
      const a = arena(duel([one({ weapons: [W(fx)], wield: 0, ...quiet } as never)], [them()]), [combatFeature], (k) => k.content.loadPack(STATUS_PACK))
      const run = a.run(dice(1, 1))
      a.k.battle.getAction('shoot')!.run(run, a.ally(1), { unit: 'f1' }, { action: 'shoot', pick: { sweep: true } })
      expect(run.beats.map((b) => b.roll).filter((r) => r?.skill === 'composure').map((r) => r!.dc)).toEqual([dc])
    }
  })

  it('「2400」技能的壓制：原本的 DC ＋ 打出那一擊的武器的 suppress_dc（suppressAfter、free_mag 的技能）', () => {
    const a = world()
    const run = a.run(dice(1))
    suppressAfter(run, a.ally(1), a.foe(1), { dc: 12, skill: 'composure' } as SuppressDef, 1, W({ suppress_dc: 3 }))
    expect(run.beats.map((b) => b.roll).filter((r) => r?.skill === 'composure').map((r) => r!.dc)).toEqual([15])
    const b = world({ full: true, allies: [me({ weapons: [{ ...testWeapon('smg', 30), mag: { now: 3, max: 3 }, ext: { fx: { suppress_dc: 2 } } }], wield: 0 })] })
    const r2 = b.run(dice(1, 1))
    perform(b, r2, 'a1', 'sk_dd3_wall', { target: { unit: 'f1' } })
    expect(r2.beats.map((x) => x.roll).filter((r) => r?.skill === 'composure').map((r) => r!.dc)).toEqual([14])
  })

  it('「2400」gear：零件的 stats.suppress_dc 合進武器的 ext.fx（和零件的 fx 一起）', () => {
    const SKILLS = ['firearms', 'brawl'].map((id) => ({ id, name: id, attr: id === 'brawl' ? 'body' : 'reflex', desc: `${id}。` }))
    const WEAPONS = [{ id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' }]
    const part = (id: string, type: string, more: Rec = {}): Rec => ({ id, name: id, type, material: 'mech', brand: 'starbelle', grade: 1, price: 100, legal: 'free', cells: 1, stats: {}, weight: 0, size: 1, state: 'new', ...more })
    const bp = { id: 'bp_pistol', kind: 'weapon', class: 'pistol', carry: 'side', name: '手槍', desc: '手槍。', brand: 'starbelle', grade: 1, legal: 'register', price: 100, size: 1, weight: 1, require: [{ type: 'barrel' }, { type: 'action' }], optional: [] }
    const pack = { id: 'dd3_gear', content: { skill: SKILLS, weapon_class: WEAPONS, battle_status: TEST_STATUSES, blueprint: [bp], part: [part('pt_action', 'action', { stats: { suppress_dc: 1 } }), part('pt_barrel_sup', 'barrel', { stats: { suppress_dc: 2 }, fx: { hp_dealt_pct: 10 } }), part('pt_barrel', 'barrel')] } } as unknown as ContentPack
    const made = (uid: string, parts: Rec): ItemStack => ({ id: 'bp_pistol', qty: 1, data: { uid, parts } })
    const { game } = makeGame({ features: allFeatures(), content: [pack], seed: 7, pc: { attrs: { reflex: 14 }, skills: { firearms: 2 } }, patch: { inventory: [made('g_sup', { barrel: 'pt_barrel_sup', action: 'pt_action' }), made('g_plain', { barrel: 'pt_barrel', action: 'pt_action' })] } })
    expect(weaponOf(game.k, game.state, 'pc', 'g_sup').ext?.fx).toEqual({ hp_dealt_pct: 10, suppress_dc: 3 })
    expect(weaponOf(game.k, game.state, 'pc', 'g_plain').ext?.fx).toEqual({ suppress_dc: 1 })
  })
})

// ---- 2401 ----

describe('2401 burst 標籤（GD3）', () => {
  const recoil = (run: BattleRun, id = 'a1'): number => (attackRoll(run, id)?.parts ?? []).filter((p) => p.label === '後座力').length

  it('「2401」有彈匣、花 2 格以上的一擊帶 burst（不重複）；修正看得到、只在這一擊算；花 1 格、沒有彈匣的不帶', () => {
    expect(BURST_TAG).toBe('burst')
    const a = world({ allies: [me({ weapons: [{ ...testWeapon('smg', 10), mag: { now: 9, max: 9 } }], wield: 0 })] })
    const cases: Array<[AttackOpts, boolean]> = [[{ spend: 2 }, true], [{ spend: 3, tags: ['burst', 'skill'] }, true], [{ spend: 1 }, false], [{}, false]]
    for (const [opts, burst] of cases) {
      const run = a.run(dice(10))
      run.attack(a.ally(1), a.foe(1), opts)
      const seen = a.probe.tags.at(-1)!
      expect(seen.filter((t) => t === BURST_TAG).length, JSON.stringify(opts)).toBe(burst ? 1 : 0)
      expect(recoil(run), JSON.stringify(opts)).toBe(burst ? 1 : 0)
    }
    // 沒有彈匣的武器（近戰、內海的構裝）
    delete a.ally(1).weapons[0]!.mag
    a.run(dice(10)).attack(a.ally(1), a.foe(1), { spend: 2 })
    expect(a.probe.tags.at(-1)).not.toContain(BURST_TAG)
  })

  it('「2401」打和人重疊的東西也一樣；free_mag 的技能照算的格數 2 以上也帶', () => {
    const a = world({ allies: [me({ weapons: [{ ...testWeapon('smg', 10), mag: { now: 9, max: 9 } }], wield: 0 })] })
    const run = a.run(dice(10))
    const o = run.addOverlay({ side: 'foe', slot: 2, kind: 'turret', name: '砲台', hp: { now: 50, max: 50 }, armor: 0, evade: 0 })
    run.attackOverlay(a.ally(1), o, { spend: 2 })
    expect(a.probe.tags.at(-1)).toContain(BURST_TAG)
    const b = world({ full: true, allies: [me({ weapons: [{ ...testWeapon('smg', 30), mag: { now: 3, max: 3 } }], wield: 0 })] })
    perform(b, b.run(dice(10)), 'a1', 'sk_dd3_wall', { target: { unit: 'f1' } })
    expect(b.ally(1).weapons[0]!.mag!.now).toBe(3)
    expect(b.probe.tags.at(-1)).toContain(BURST_TAG)
    perform(b, b.run(dice(10)), 'a1', 'sk_dd3_tap', { target: { unit: 'f1' } })
    expect(b.probe.tags.at(-1)).not.toContain(BURST_TAG)
  })
})

// ---- 2402 ----

describe('2402 fx 鍵 hp_dealt_pct', () => {
  it('「2402」鍵表：整數、相加；applyFx 加進 hpDealtPct；和做的人的修正合計一起夾', () => {
    expect(WEAPON_FX_KEYS.hp_dealt_pct.merge).toBe('sum')
    expect(weaponFxProblems({ hp_dealt_pct: 'x' })).not.toEqual([])
    const opts: AttackOpts = {}
    applyFx(opts, { hp_dealt_pct: 20 })
    applyFx(opts, { hp_dealt_pct: 15 })
    expect(opts.hpDealtPct).toBe(35)
    // 武器 +100、強化 +50：合計 150 夾成 100
    const a = arena(duel([one({ weapons: [{ ...testWeapon('pistol', 30), ext: { fx: { hp_dealt_pct: 100 } } }], wield: 0, ...quiet } as never)], [them()]), [combatFeature], (k) => k.content.loadPack(STATUS_PACK))
    const run = a.run(dice(20))
    run.applyStatus(a.ally(1), 'tst_strong')
    run.attack(a.ally(1), a.foe(1))
    expect(dmgBeats(run, 'f1').at(-1)!.data).toMatchObject({ dealt_pct: 100 })
  })
})

// ---- 2403 ----

describe('2403 戰敗抽版本避開開不了的（GA1）', () => {
  const EV = {
    id: 'df_v', name: '醒在巷子裡', kind: 'generic', factions: [], fails_commission: false, default: true,
    cast: [{ role: 'a', gen: { gender: { default: 'male', yuri: 'female' } } }],
    versions: { default: { text: 'd', effects: [] }, yuri: { text: 'y', effects: [] } },
  }
  const game = (contentOff: string[]) => makeGame({ features: [defeatFeature, TEST_COMBAT], content: [{ id: 'df', content: { defeat_event: [EV] } } as unknown as ContentPack], pc: { gender: 'female' } as never, patch: { rules: { contentOff } as never } }).game
  const pick = (contentOff: string[]) => {
    const g = game(contentOff)
    return pickDefeat(g.k, g.state, { roll: 0.1 }).version
  }

  it('「2403」登場角色的性別全被關掉的那一版不抽；一版都開不了照寫了的全部；director 匯出的就是核心的', () => {
    expect(pick([])).toBe('default')
    expect(pick(['male_partner'])).toBe('yuri')
    expect(pick(['male_partner', 'female_partner'])).toBe('default')
    expect(directorOpenVersions).toBe(openVersions)
    expect(openVersions({ contentOff: ['male_partner'] }, EV)).toEqual(['yuri'])
  })
})

// ---- 2404 ----

describe('2404 欄位表與參數表', { tags: ['code'] }, () => {
  const read = (p: string): Rec => JSON.parse(readFileSync(fileURLToPath(new URL(`../../data/schemas/${p}`, import.meta.url)), 'utf8'))
  it('「2404」until 的 enum 有 next_hit_taken；buff 的 mods 有兩個生命百分比；battle_mode 的 numbers 有 hpPct', () => {
    for (const f of ['battle_status.json', 'ability.json', 'params/battle/buff.json', 'params/battle/status.json', 'params/battle/implant.json']) {
      expect(JSON.stringify(read(f)), f).toContain('"next_hit_taken"')
    }
    const buff = JSON.stringify(read('params/battle/buff.json'))
    expect(buff).toContain('"hp_dealt_pct"')
    expect(buff).toContain('"hp_taken_pct"')
    expect(read('battle_mode.json').properties.numbers.properties.hpPct.properties).toHaveProperty('min')
  })
})
