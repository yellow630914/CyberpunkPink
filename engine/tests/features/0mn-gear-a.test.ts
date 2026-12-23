// 0mn 甲：當初只標「(未生效)」、後來刪掉句子的 13 件裝備補回效果（dev/work/0mn-unimplemented-gear.md）。（不變式 4513）
// 做法：從正式包（engine/packs/base/pack.json）讀那件，實際裝上、帶著或拿起來，在戰鬥或檢定裡看結果。

import { describe, expect, it } from 'vitest'
import type { BattleSetup, ContentPack } from '../../src'
import { BattleRun, clone, rollCheck } from '../../src'
import { RULES_PACK } from '../../data'
import { characterFeature } from '../../src/features/character'
import { combatFeature } from '../../src/features/combat'
import { cyberwareFeature } from '../../src/features/cyberware'
import { equip, gearFeature } from '../../src/features/gear'
import { medicalFeature } from '../../src/features/medical'
import { enemyUnit, makeGame } from '../../src/testkit'
import { byId, listOf } from '../helpers/0cs-pack'

type Rec = Record<string, any>

const bps = byId('blueprint')
const items = byId('item')
const RULES = Object.fromEntries(['battle_status', 'damage_type', 'battle_mode', 'weapon_class', 'skill'].map((k) => [k, (RULES_PACK.content as Rec)[k]]))
const USED_ITEMS = ['tool_backstage_chest', 'tool_voice_bowtie', 'acc_contract_collar', 'it_medgel_1']
/** strip：把那一張設計圖的 effects 拿掉（對照組：零件本來就給的加值兩邊都有） */
const pack = (strip?: string): ContentPack => ({
  id: 'mn_test',
  content: {
    ...clone(RULES), blueprint: clone(listOf('blueprint')).map(({ available: _a, ...b }: Rec) => (b.id === strip ? { ...b, effects: undefined } : b)), part: clone(listOf('part')),
    item: USED_ITEMS.map((id) => clone(items.get(id)!)),
  },
}) as unknown as ContentPack
const PARAMS = { sensitivity: 50, tolerance: 30, craving: 30, docility: 30 }
const piece = (uid: string, bp: string, slot: string): Rec => ({ uid, bp, slot, parts: {}, sink: 3, at: 0 })
const BRIDGE = piece('b1', 'cyb_hive_generic_100', 'bridge')

function make(pieces: Rec[] = [BRIDGE], inventory: Rec[] = [], strip?: string) {
  const { game } = makeGame({
    features: [characterFeature, combatFeature, cyberwareFeature, gearFeature, medicalFeature], content: [pack(strip)], seed: 7,
    pc: { hp: 30, attrs: { reflex: 14 }, skills: { firearms: 2, brawl: 3, athletics: 2 }, ext: { bridge: PARAMS, cyber: { pieces } } },
    patch: { inventory: clone(inventory) as never },
  })
  return game
}
type G = ReturnType<typeof make>
/** 背包裡一件成品（武器、護甲），裝上 */
function withGear(bp: string, strip?: string): G {
  const g = make([BRIDGE], [{ id: bp, qty: 1, data: { uid: 'x1', parts: {} } }], strip)
  g.commit(equip(g.k, g.state, 'pc', 'x1'))
  return g
}

const SETUP: BattleSetup = {
  mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [{ from: 'actor', id: 'pc' }],
  foes: [{ from: 'unit', unit: enemyUnit('boss', 3, { weapon: 'pistol', ap: { now: 0, max: 0, regen: 0 } }) as unknown as Rec }] as never,
  origin: { escapable: true, place: '測試的巷子' },
}
function fight(g: G) {
  g.startBattle(SETUP)
  const b = g.state.battle!
  b.turn = b.order.indexOf('a1')
  const u = b.units.a1!
  u.ap.now = u.ap.max
  return u
}
const hasStatus = (u: Rec, id: string): boolean => u.statuses.some((s: Rec) => s.id === id)
const sumOf = (parts: Array<{ value: number }>): number => parts.reduce((n, p) => n + p.value, 0)

/**
 * 拿那把設計圖的武器打敵人一下（骰子釘死：d20 出 15、d6 出 4）。keep 是 false 時把設計圖給的 fx、pull 拿掉，當對照組。
 */
function swing(bp: string, o: { keep?: boolean; armor?: number; slot?: number; tags?: string[]; implants?: Rec[] } = {}) {
  const g = withGear(bp)
  fight(g)
  const r = new BattleRun(g.k, g.state, clone(g.battle!))
  const a = r.unit('a1')
  const f = r.unit('f1')
  a.wield = a.weapons.findIndex((w) => w.name === bps.get(bp)!.name)
  expect(a.wield).toBeGreaterThanOrEqual(0)
  const w = a.weapons[a.wield]!
  if (o.keep === false) { delete w.ext; w.traits = w.traits.filter((t) => t !== 'pull') }
  f.armor = o.armor ?? 6
  f.slot = o.slot ?? 1
  f.hp = { now: 500, max: 500 }
  f.load = { now: 0, max: 500 }
  if (o.tags) f.tags = [...f.tags, ...o.tags]
  if (o.implants) f.implants = clone(o.implants) as never
  const dice: number[] = []
  r.roll = (count, sides) => { if (sides === 6) dice.push(count); return Array.from({ length: count }, () => (sides === 20 ? 15 : 4)) }
  r.rand = () => 0.5
  const res = r.attack(a, f)
  expect(res.hit).toBe(true)
  return { dealt: res.dealt, f, dice }
}

describe('0mn 爆竹、散華：打中時目標的護甲只算一半', () => {
  it.each(['wpn_firecracker_mod3', 'wpn_firecracker_max', 'wpn_scatter_blossom_s5', 'wpn_scatter_blossom_full'])('%s', (id) => {
    expect(bps.get(id)!.fx).toEqual({ armor_mult: 0.5 })
    expect(bps.get(id)!.desc).toMatch(/護甲只算一半/)
    expect(swing(id, { armor: 12 }).dealt).toBeGreaterThan(swing(id, { armor: 12, keep: false }).dealt)
    // 沒有護甲時兩邊一樣（多出來的只是護甲）
    expect(swing(id, { armor: 0 }).dealt).toBe(swing(id, { armor: 0, keep: false }).dealt)
  })
})

describe('0mn 電擊鞭：打傷目標時往前拉一格', () => {
  it.each(['wpn_shock_whip_200', 'wpn_shock_whip_300'])('%s', (id) => {
    expect(bps.get(id)!.traits).toEqual(['pull'])
    expect(bps.get(id)!.desc).toMatch(/往前拉一格/)
    const on = swing(id, { slot: 2 })
    expect(on.dealt).toBeGreaterThan(0)
    expect(on.f.slot).toBe(1)
    expect(swing(id, { slot: 2, keep: false }).f.slot).toBe(2)
  })
})

describe('0mn 電磁撬棍：電磁傷害，打傷時目標一件義體失效', () => {
  it.each(['wpn_em_crowbar_v2', 'wpn_em_crowbar_v3'])('%s', (id) => {
    expect(bps.get(id)!.fx).toEqual({ type: 'em', on_hit: [{ op: 'implant', mode: 'off', turns: 1 }] })
    const eye = [{ name: '義眼', kind: 'eye' }]
    const on = swing(id, { implants: eye })
    const off = swing(id, { implants: eye, keep: false })
    // 傷害骰少一顆
    expect(on.dice[0]).toBe(off.dice[0]! - 1)
    // 不看護甲
    expect(on.dealt).toBe(swing(id, { armor: 0 }).dealt)
    // 對機器加倍
    expect(swing(id, { tags: ['machine'] }).dealt).toBe(on.dealt * 2)
    // 義體失效一回合
    const isOff = (f: Rec) => f.statuses.some((s: Rec) => s.id.startsWith('off_'))
    expect(isOff(on.f)).toBe(true)
    expect(isOff(off.f)).toBe(false)
  })
})

describe('0mn 生體爪：每場第一次攻擊命中 +1', () => {
  it.each(['cyb_bio_claw_sprout', 'cyb_bio_claw_bloom'])('%s', (id) => {
    expect(bps.get(id)!.desc).toMatch(/第一次攻擊命中 \+1/)
    const hitOf = (pieces: Rec[]) => {
      const g = make(pieces)
      const u = fight(g)
      const r = new BattleRun(g.k, g.state, clone(g.battle!))
      return { u, hit: sumOf(r.mods('hit', r.unit('a1'), r.unit('f1'))) }
    }
    const on = hitOf([BRIDGE, piece('c1', id, 'arm_l')])
    expect(hasStatus(on.u, 'claw_first_aim')).toBe(true)
    expect(on.hit - hitOf([BRIDGE]).hit).toBe(1)
  })
})

/** 一次檢定裡加值的合計 */
function bonus(g: G, skill: string, tags: string[] = []): number {
  const r = rollCheck(g.k.stats, g.state, { actor: 'pc', attr: 'reflex', skill, dc: 10, purpose: 'mn', tags })
  return sumOf(r.parts as Array<{ value: number }>)
}
/** 有裝與沒裝的差 */
const gain = (on: G, skill: string, tags: string[] = []): number => bonus(on, skill, tags) - bonus(make(), skill, tags)

/** 設計圖自己多給的：同一件，有 effects 減掉沒有 effects */
const own = (on: G, off: G, skill: string, tags: string[] = []): number => bonus(on, skill, tags) - bonus(off, skill, tags)
const cyber = (id: string, slot: string, strip?: string): G => make([BRIDGE, piece('p1', id, slot)], [], strip)

describe('0mn 義體：花道、通用尾、指向收音義耳', () => {
  it.each(['cyb_ikebana_s3', 'cyb_ikebana_s5', 'cyb_ikebana_full'])('%s：隱匿 +1、運動 +1', (id) => {
    const on = cyber(id, 'leg_l')
    const off = cyber(id, 'leg_l', id)
    expect([own(on, off, 'stealth'), own(on, off, 'athletics'), own(on, off, 'perform')]).toEqual([1, 1, 0])
    expect(bps.get(id)!.desc).toMatch(/隱匿 \+1、運動 \+1/)
  })

  it.each(['cyb_generic_tail_v1', 'cyb_generic_tail_v2'])('%s：運動 +1', (id) => {
    const on = cyber(id, 'torso')
    const off = cyber(id, 'torso', id)
    expect([own(on, off, 'athletics'), own(on, off, 'stealth')]).toEqual([1, 0])
    expect(bps.get(id)!.desc).toMatch(/運動 \+1/)
  })

  it.each(['cyb_directional_ear_100', 'cyb_directional_ear_200'])('%s：感知類檢定 +1', (id) => {
    const on = cyber(id, 'ear_throat')
    const off = cyber(id, 'ear_throat', id)
    expect([own(on, off, 'investigate'), own(on, off, 'streetwise'), own(on, off, 'brawl', ['perception']), own(on, off, 'brawl')]).toEqual([1, 1, 1, 0])
    expect(bps.get(id)!.desc).toMatch(/感知 \+1/)
  })
})

describe('0mn 打歌服：穿著時表演 +1', () => {
  it.each(['arm_idol_costume_2', 'arm_idol_costume_3'])('%s', (id) => {
    const on = withGear(id)
    const off = withGear(id, id)
    expect([own(on, off, 'perform'), own(on, off, 'negotiate')]).toEqual([1, 0])
    expect(bps.get(id)!.desc).toMatch(/表演 \+1/)
  })
})

describe('0mn 護士服：每場第一次用道具不花行動點', () => {
  it.each(['arm_nurse_uniform_1', 'arm_nurse_uniform_2'])('%s', (id) => {
    expect(bps.get(id)!.desc).toMatch(/第一次用道具不花行動點/)
    const g = make([BRIDGE], [{ id, qty: 1, data: { uid: 'x1', parts: {} } }, { id: 'it_medgel_1', qty: 2 }])
    g.commit(equip(g.k, g.state, 'pc', 'x1'))
    g.commit({ kind: 'system', action: 'gear.quick', location: {}, party: [], timeline: [], changes: [{ op: 'gear.quick', id: 'pc', items: [{ item: 'it_medgel_1', qty: 2 }] }], outcome: { result: 'ok', summary: '整理快取格。' } })
    const u = fight(g)
    u.hp!.now = 10
    const ap = u.ap.now
    const use = () => g.battleAct({ action: 'item', target: { unit: 'a1' }, pick: { item: 'it_medgel_1' } })
    expect(use().status).toBe('applied')
    expect(g.state.battle!.units.a1!.ap.now).toBe(ap)
    expect(use().status).toBe('applied')
    expect(g.state.battle!.units.a1!.ap.now).toBe(ap - 1)
  })
})

describe('0mn 後台百寶箱、變聲領結：潛入時的檢定 +2（比照名媛的偽裝）', () => {
  it.each(['tool_backstage_chest', 'tool_voice_bowtie'])('%s', (id) => {
    const g = make([BRIDGE], [{ id, qty: 1 }])
    // 委託的潛入分支帶的標籤
    expect(gain(g, 'perform', ['commission', 'infiltrate', 'stealth'])).toBe(2)
    expect(gain(g, 'perform')).toBe(0)
    expect(items.get(id)!.desc).toMatch(/潛入時的檢定 \+2/)
  })
})

describe('0mn 誓約：戴著時交涉 +1', () => {
  it('acc_contract_collar', () => {
    const g = make([BRIDGE], [{ id: 'acc_contract_collar', qty: 1 }])
    expect(gain(g, 'negotiate')).toBe(0)
    g.commit(equip(g.k, g.state, 'pc', 'acc_contract_collar'))
    expect([gain(g, 'negotiate'), gain(g, 'perform')]).toEqual([1, 0])
    expect(items.get('acc_contract_collar')!.desc).toMatch(/戴著時交涉 \+1/)
  })
})
