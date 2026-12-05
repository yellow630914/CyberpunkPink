// 驗收測試：dev/work/M7-drone-tree.md（cpp-feature）。不變式 1720～1727。
//   一、機師樹的現實欄合起來（無人機那一半＋機甲那一半寫在同一筆；tests/fixtures/skills/pilot_meat.ts）：格式、載得進全部的功能
//   二、機師樹的內海欄（構裝體）：突擊、堡壘、同步衝刺、女武神、神經硬化、回灌緩衝、撞過去、人機一體
//   三、abilities 的被動新鍵 hull_hp、hull_turns
// 規格：SKILL_TREES「機師：編隊」的現實欄與內海欄；ITEMS 11.6 節；dev/adr/0028 第四、七節。內容一律用測試自帶的最小假資料。
// 骰面：fixDice 釘死（第一顆是命中的 d20），沒寫的用 3。

import { describe, expect, it } from 'vitest'
import type { BattleInput, BattleRun, BattleSetup, BattleUnit, ContentPack, Feature, GameState, Kernel } from '../../src'
import { BattleBlocked, BattleRun as Run, battleAct, beginTurn, clone, createKernel, performAction, readyFeatures, setupBattle } from '../../src'
import { abilitiesFeature } from '../../src/features/abilities'
import { combatFeature } from '../../src/features/combat'
import { deckFeature } from '../../src/features/deck'
import { mechFeature } from '../../src/features/mech'
import { BODY_ACTION, netcombatFeature } from '../../src/features/netcombat'
import { summonsFeature } from '../../src/features/summons'
import { fixDice, laceUnit, makeState, netAvatar } from '../../src/testkit'
import { NET_TREES, netPack } from '../fixtures/skills'
import { PILOT_MEAT, PILOT_PATH } from '../fixtures/skills/pilot_meat'
import { TEST_STATUSES } from '../helpers/battle'

type Rec = Record<string, unknown>
const ID = (name: string) => `sk_pilot_${name}`
const meatOf = (id: string): Rec => (PILOT_MEAT.find((a) => a.id === id) as Rec | undefined) ?? {}

// ===================================================================================================================
// 一、現實欄合起來
// ===================================================================================================================

const ROOTED = { id: 'rooted', name: '固守', desc: '不能自己換位。', no_move: true, until: 'battle_end', kind: 'buff' }

describe('一、機師樹的現實欄：無人機那一半與機甲那一半寫在同一筆（不變式 1720）', () => {
  it('二十七筆都在、id 照 sk_pilot_<名字>；載進戰鬥、召喚、機甲、技能四個功能不出錯', () => {
    expect(PILOT_MEAT.length).toBe(27)
    for (const a of PILOT_MEAT) expect(String(a.id)).toMatch(/^sk_pilot_[a-z_]+$/)
    const k = createKernel([combatFeature, summonsFeature, mechFeature, abilitiesFeature])
    k.content.loadPack({ id: 'pilot_meat', content: { battle_status: [...TEST_STATUSES, ROOTED], path: [PILOT_PATH], ability: PILOT_MEAT } } as unknown as ContentPack)
    expect(() => readyFeatures(k)).not.toThrow()
  })

  it('雙聯火控：沒有機甲時同一格的無人機一起射（drone.act same_slot）；機甲狀態下改成兩件武器一起開火、命中 −1，無人機不射', () => {
    const m = meatOf(ID('dual_fire')).meat as Rec
    expect(m.do).toEqual(expect.arrayContaining([expect.objectContaining({ op: 'drone.act', which: 'same_slot' })]))
    const alter = (m.alter as Rec[]).find((x) => (x.when as Rec)?.hull === true)!
    expect((alter.set as Rec).attack).toMatchObject({ each_weapon: true, hit: -1 })
    expect((alter.set as Rec).do).toEqual([])
  })

  it('回灌緩衝：無人機被擊落只 +2（overlay_backlash −3）、機甲的回灌 −5 個百分點（mech_backlash_pct −5）', () => {
    const a = meatOf(ID('feedback_buffer'))
    expect((a.meat as Rec).mods).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'overlay_backlash', value: -3 })]))
    expect(a.stats).toEqual(expect.arrayContaining([expect.objectContaining({ stat: 'mech_backlash_pct', amount: -5 })]))
  })

  it('撞過去：沒有機甲時一台無人機撞上去（drone.ram）；機甲狀態下第 1 格、近戰、命中推一格', () => {
    const m = meatOf(ID('ram_in')).meat as Rec
    expect(m.do).toEqual(expect.arrayContaining([expect.objectContaining({ op: 'drone.ram' })]))
    const alter = (m.alter as Rec[]).find((x) => (x.when as Rec)?.hull === true)!
    expect(alter.set).toMatchObject({ when: { hull: true, slot: 1 } })
  })

  it('突擊姿態：命中 +1 不帶標籤（無人機的射擊也算）；整備：無人機耐久 +6、護甲 +1，機甲這一場耐久 +10', () => {
    const assault = meatOf(ID('assault')).meat as Rec
    expect(assault.mods).toEqual(expect.arrayContaining([{ kind: 'hit', value: 1 }]))
    const prep = meatOf(ID('overhaul')).prep as Rec
    expect((prep.meat as Rec).mods).toEqual(expect.arrayContaining([{ kind: 'overlay_hp', value: 6 }, { kind: 'overlay_armor', value: 1 }]))
    expect(prep.stats).toEqual(expect.arrayContaining([{ stat: 'mech_hull_battle', amount: 10 }]))
  })
})

// ===================================================================================================================
// 二、內海欄（構裝體）
// ===================================================================================================================

const SKILLS = [
  { id: 'firearms', name: '槍械', attr: 'reflex', desc: '槍械。' }, { id: 'brawl', name: '格鬥', attr: 'body', desc: '格鬥。' },
  { id: 'interface', name: '介面', attr: 'intellect', desc: '介面。' }, { id: 'sync', name: '同步', attr: 'resolve', desc: '同步。' },
]
const STATUSES = [
  ...TEST_STATUSES, ROOTED,
  ...(['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: '停用。', until: 'own_turn_end', turns: 1, kind: 'debuff' })),
  { id: 'body_heavy', name: '構裝體的重量', desc: '不能換位。', no_move: true, until: 'battle_end', turns: 1, kind: 'debuff' },
]
const FIST = { name: '鐵拳', dice: '3d6', type: 'neural', range: [1, 1], ram: 1, traits: ['melee'] }
const cs = (id: string, cls: string, o: Rec = {}) => ({ id, class: cls, name: id, grade: 1, legal: 'free', ...o })
/** 沒有特性的構裝體：I 級、耐久 40、防護 +3、近戰的鐵拳。 */
const FRAME = cs('cs_frame', 'body', { name: '素體', durability: 40, guard_bonus: 3, weapon: FIST, traits: [] })
const COCKPIT = cs('cs_cockpit', 'unique', { name: '駕駛艙', series: 'cockpit' })
const RULES = { id: 'drone_tree_rules', content: { skill: SKILLS, battle_status: STATUSES, construct: [FRAME, COCKPIT] } } as unknown as ContentPack
const FEATURES: Feature[] = [combatFeature, deckFeature, netcombatFeature, summonsFeature, abilitiesFeature]

const NET = () => ({ sync: 'standard', sync_max: 'full', broken: [] as string[] })
const DECK = () => ({ grade: 4, firewall: 12, slots: [] as string[], constructs: [{ id: 'cs_frame', class: 'body', grade: 1 }, { id: 'cs_cockpit', class: 'unique', grade: 1 }] })
/** 機師：同步 3、感載上限 100、甲板上有構裝體與駕駛艙、裝著編隊與 ids（樹開到 5 階）。 */
const pilot = (ids: string[], i = 1) => netAvatar(i, 1, {
  armor: 0, ap: { now: 20, max: 20, regen: 3 }, load: { now: 0, max: 100 }, skills: { firearms: 2, brawl: 2, sync: 3, interface: 4 },
  ext: { abilities: { equipped: [ID('formation'), ...ids], tiers: { pilot: 5 } }, net: NET(), deck: DECK() },
} as never)
const mate = (i: number) => netAvatar(i, 1, { armor: 0, ext: { net: NET(), deck: { grade: 1, firewall: 10, slots: [], constructs: [] } } } as never)
const lace = () => laceUnit('minion', 1, { evade: 0, ap: { now: 0, max: 0, regen: 0 }, ext: { net: NET() } } as never)
const raw = (u: unknown) => ({ from: 'unit', unit: u as Rec })
const setup = (allies: unknown[], foes: unknown[] = [lace(), lace()]): BattleSetup =>
  ({ mode: 'net', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: allies.map(raw), foes: foes.map(raw), origin: { escapable: true } }) as BattleSetup

interface Arena { k: Kernel; state: GameState; battle: NonNullable<GameState['battle']>; run(dice?: number[]): BattleRun; u: BattleUnit }
const FILL = Array(300).fill(3)
function arena(ids: string[], allies?: unknown[]): Arena {
  const k = createKernel(FEATURES)
  k.content.loadPack(RULES)
  k.content.loadPack(netPack([NET_TREES.pilot!], 'drone_tree_net') as unknown as ContentPack)
  readyFeatures(k)
  const state = makeState()
  const battle = clone(setupBattle(k, state, setup(allies ?? [pilot(ids)])).battle)
  state.battle = battle
  const u = battle.units.a1!
  battle.turn = battle.order.indexOf(u.id)
  u.ap.now = u.ap.max
  u.control = 'player'
  return { k, state, battle, u, run: (dice) => fixDice(new Run(k, state, battle), [...(dice ?? []), ...FILL]) }
}
const act = (a: Arena, input: BattleInput, dice: number[] = []): BattleRun => {
  const run = a.run(dice)
  performAction(run, a.u, a.k.battle.getAction(input.action)!, input.target ?? null, input)
  return run
}
const mount = (a: Arena): void => { act(a, { action: BODY_ACTION } as BattleInput) }
const modsOf = (a: Arena, kind: Parameters<BattleRun['mods']>[0], who: BattleUnit): number => a.run().mods(kind, who, undefined, undefined, []).reduce((s, p) => s + p.value, 0)
const reasons = (a: Arena, input: BattleInput): string[] => {
  try {
    battleAct(a.k, a.state, input)
    return []
  } catch (e) {
    if (e instanceof BattleBlocked) return e.reasons
    throw e
  }
}

describe('二、機師樹的內海欄：構裝體（不變式 1721～1726）', () => {
  it('fixture：只剩共鳴駕駛還在等（wait）；其餘八筆的內海欄寫好了', () => {
    const t = NET_TREES.pilot!
    expect(t.notes.filter((n) => n.status === 'wait').map((n) => n.id)).toEqual([ID('resonant_pilot')])
  })

  it('突擊姿態：構裝體狀態下命中 +1；沒有構裝體 0（不變式 1721）', () => {
    const a = arena([ID('assault')])
    a.u.stance = ID('assault')
    expect(modsOf(a, 'hit', a.u)).toBe(0)
    mount(a)
    expect(modsOf(a, 'hit', a.u)).toBe(1)
  })

  it('堡壘姿態：構裝體狀態下，它後面那一格的隊友防護 +1；前面的、沒有構裝體時都沒有（不變式 1721）', () => {
    const a = arena([ID('bastion')], [pilot([ID('bastion')], 1), mate(2)])
    a.u.stance = ID('bastion')
    const behind = a.battle.units.a2!
    expect(behind.slot).toBe(a.u.slot + 1)
    expect(modsOf(a, 'armor', behind)).toBe(0)
    mount(a)
    expect(modsOf(a, 'armor', behind)).toBe(1)
  })

  it('回灌緩衝：構裝體每吃一下，回灌到機師身上的感載 −2（核心的 hull_backlash；不變式 1722）', () => {
    const plain = arena([])
    const buffered = arena([ID('feedback_buffer')])
    for (const a of [plain, buffered]) mount(a)
    const hit = (a: Arena): number => {
      const before = a.u.load!.now
      a.run().damage(a.u, 23, 'neural', a.battle.units.f1)
      return a.u.load!.now - before
    }
    const p = hit(plain)
    expect(p).toBeGreaterThan(2)
    expect(hit(buffered)).toBe(p - 2)
  })

  it('神經硬化：構裝體的耐久（它的感載上限）+4，現在與上限一起（被動 hull_hp；暫定讀法；不變式 1723）', () => {
    const a = arena([ID('neural_hardening')])
    mount(a)
    expect(a.u.hull!.hp).toEqual({ now: 44, max: 44 })
    const b = arena([])
    mount(b)
    expect(b.u.hull!.hp).toEqual({ now: 40, max: 40 })
  })

  it('人機一體：構裝體的持續時間 +1 回合（被動 hull_turns；不變式 1723）', () => {
    const a = arena([ID('man_machine')])
    const b = arena([])
    mount(a)
    mount(b)
    expect(a.u.hull!.turns).toBe(b.u.hull!.turns! + 1)
  })

  it('同步衝刺：構裝體狀態下才能用、0 點、立刻 +1 行動點、每場一次（不變式 1724）', () => {
    const a = arena([ID('sync_dash')])
    expect(reasons(a, { action: ID('sync_dash') } as BattleInput)).toContain('要在機甲狀態才能用。')
    mount(a)
    const before = a.u.ap.now
    act(a, { action: ID('sync_dash') } as BattleInput)
    expect(a.u.ap.now).toBe(before + 1)
    expect(reasons(a, { action: ID('sync_dash') } as BattleInput).length).toBeGreaterThan(0)
  })

  it('女武神：構裝體狀態下才能用；下一個自己的回合多回 1 點行動點，再下一個回合照舊（不變式 1725）', () => {
    const gain = (withIt: boolean): number[] => {
      const a = arena([ID('valkyrie')])
      mount(a)
      if (withIt) act(a, { action: ID('valkyrie') } as BattleInput)
      const out: number[] = []
      for (let i = 0; i < 2; i++) {
        a.u.ap.now = 0
        beginTurn(a.run(), a.u)
        out.push(a.u.ap.now)
      }
      return out
    }
    const [n1, n2] = gain(true)
    const [p1, p2] = gain(false)
    expect(n1).toBe(p1! + 1)
    expect(n2).toBe(p2)
    expect(reasons(arena([ID('valkyrie')]), { action: ID('valkyrie') } as BattleInput)).toContain('要在機甲狀態才能用。')
  })

  it('撞過去：每場一次；構裝體狀態下近戰命中把目標往後推一格（不變式 1726）', () => {
    const a = arena([ID('ram_in')])
    expect(reasons(a, { action: ID('ram_in'), target: { unit: 'f1' } } as BattleInput)).toContain('要在機甲狀態才能用。')
    mount(a)
    a.u.ap.now = 20
    act(a, { action: ID('ram_in'), target: { unit: 'f1' } } as BattleInput, [20])
    expect(a.battle.units.f1!.slot).toBe(2)
    expect(reasons(a, { action: ID('ram_in'), target: { unit: 'f2' } } as BattleInput).length).toBeGreaterThan(0)
  })
})

// ===================================================================================================================
// 三、abilities 的被動新鍵 hull_hp、hull_turns
// ===================================================================================================================

describe('三、被動新鍵 hull_hp、hull_turns 的格式（不變式 1727）', () => {
  const load = (col: 'meat' | 'net', more: Rec, kind = 'passive') => () => {
    const k = createKernel(FEATURES)
    k.content.loadPack(RULES)
    const tree = clone(NET_TREES.pilot!)
    tree.abilities = tree.abilities.filter((x) => x.id === ID('formation'))
    tree.abilities.push({ id: 'sk_pilot_x', name: 'x', path: 'pilot', category: 'meat', tier: 1, layer: 'front', kind, cap: 1, xp: 20, cells: 1, after: ID('formation'), text: 'x。', meat: null, net: null, opinion: null, [col]: more } as never)
    k.content.loadPack(netPack([tree], 'drone_tree_fmt') as unknown as ContentPack)
  }
  it('整數、不能是 0；只有被動能寫；現實與內海欄都收', () => {
    expect(load('net', { hull_hp: 4 })).not.toThrow()
    expect(load('meat', { hull_turns: 1 })).not.toThrow()
    expect(load('net', { hull_hp: 0 })).toThrow(/hull_hp/)
    expect(load('net', { hull_turns: 1.5 })).toThrow(/hull_turns/)
    expect(load('net', { hull_hp: 4, target: 'none', do: [] }, 'active')).toThrow(/hull_hp/)
  })
})
