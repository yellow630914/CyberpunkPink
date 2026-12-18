// 不變式 3901～3905。
// 驗收測試（給下游，做完之前照預期失敗）：dev/work/0km-W3.md（內海的攻擊接上範圍的一擊與掃射）。
// 規格：dev/work/0km-plan.md 第 2 節 G3、G4，3.1、3.2 節；COMBAT_SYSTEM 第 5 節「打相鄰幾格的武器」；dev/adr/0126 第一、二節。
// 核心已經有：BattleWeapon.area、areaPick、areaSlots、run.attack 的 opts.area、run.sweepSave（engine/src/core/battle/area.ts、run.ts）。
// （已搬到 engine/tests/features/；d20 = 19 是要害，擲出來的拍子標籤是 crit，算打中。）

import { describe, expect, it } from 'vitest'
import type { BattleRun, BattleSetup, BattleUnit, BattleWeapon, ContentPack } from '../../src'
import { BattleRun as Run, clone, createKernel, performAction, readyFeatures, setupBattle, wielded } from '../../src'
import { combatFeature } from '../../src/features/combat'
import { deckFeature } from '../../src/features/deck'
import { netcombatFeature } from '../../src/features/netcombat'
import { fixDice, laceUnit, makeNetBattleGame, makeState, netAvatar, netWeapon } from '../../src/testkit'

const dice = (...v: number[]) => [...v, ...Array(160).fill(3)]

function setup(patch: Partial<BattleWeapon>, d: number[]) {
  const { game: g } = makeNetBattleGame()
  const run: BattleRun = fixDice(new Run(g.k, g.state, clone(g.state.battle!)), d)
  const pc = Object.values(run.battle.units).find((u) => u.actor === 'pc')!
  pc.wield = 0
  pc.weapons[0] = { ...wielded(pc)!, ...patch }
  if (pc.pools.ram) pc.pools.ram.now = pc.pools.ram.max
  pc.ap.now = pc.ap.max
  const foes = Object.values(run.battle.units).filter((u) => u.side === 'foe' && !u.out).sort((a, b) => a.slot - b.slot)
  return { g, run, pc, foes }
}
const strikes = (run: BattleRun, target: BattleUnit) => run.beats.filter((b) => (b.tag === 'hit' || b.tag === 'crit' || b.tag === 'miss') && b.data?.target === target.id)

describe('0km-W3：內海的攻擊（net_attack）接上範圍的一擊', () => {
  it('手上的武器構裝打兩格時，net_attack 的 picks 列出 also', () => {
    const { g, run, pc } = setup({ area: { cells: 2 } }, dice(19))
    const picks = g.k.battle.getAction('net_attack')!.picks!(run, pc)
    expect(picks.find((p) => p.key === 'also')).toMatchObject({ kind: 'foe_slot', required: false })
  })

  it('打第 2 格、also 選第 3 格：兩個人都挨到這一擊（同一顆 d20），被波及的那一擊算範圍', () => {
    const { g, run, pc, foes } = setup({ area: { cells: 2 } }, dice(19))
    const [, f2, f3] = foes
    performAction(run, pc, g.k.battle.getAction('net_attack')!, { unit: f2!.id }, { action: 'net_attack', target: { unit: f2!.id }, pick: { also: f3!.slot } })
    expect(strikes(run, f2!)).toHaveLength(1)
    expect(strikes(run, f3!)).toHaveLength(1)
    expect(strikes(run, f3!)[0]!.data?.area).toBe(true)
    expect(strikes(run, f3!)[0]!.roll?.natural).toBe(19)
  })

  it('打三格的構裝（終極碼）：目標與左右兩格都挨到，不用選', () => {
    const { g, run, pc, foes } = setup({ area: { cells: 3 } }, dice(19))
    const [f1, f2, f3] = foes
    performAction(run, pc, g.k.battle.getAction('net_attack')!, { unit: f2!.id }, { action: 'net_attack', target: { unit: f2!.id } })
    for (const f of [f1!, f2!, f3!]) expect(strikes(run, f), f.id).toHaveLength(1)
  })
})

describe('0km-W3：內海的掃射（洗版機；G4 的 run.sweepSave）', () => {
  it('武器構裝帶 sweep 特性：net_attack 列出 sweep；掃射之後目標過定力，沒過被壓制（給的人是攻擊的人）', () => {
    const { g, run, pc, foes } = setup({ traits: ['sweep'] }, dice(19))
    const def = g.k.battle.getAction('net_attack')!
    expect(def.picks!(run, pc).some((p) => p.key === 'sweep')).toBe(true)
    const t = foes[0]!
    performAction(run, pc, def, { unit: t.id }, { action: 'net_attack', target: { unit: t.id }, pick: { sweep: true } })
    expect(strikes(run, t).some((b) => b.tag === 'hit' || b.tag === 'crit')).toBe(true)
    expect(t.statuses.find((s) => s.id === 'suppressed')?.by).toBe(pc.id)
  })
})

// ---- 補的測試：AI 選格、掃射加範圍、干擾一次停用好幾類 ----

describe('0km-W3：AI 選波及的一格、掃射加範圍', () => {
  it('aiPick：目標在邊上不給；在中間選相鄰兩格裡站著人的那一格，一樣多選號碼小的', () => {
    const { g, run, pc, foes } = setup({ area: { cells: 2 } }, dice(19))
    const def = g.k.battle.getAction('net_attack')!
    expect(def.aiPick!(run, pc, foes[0]!)).toBeNull()
    expect(def.aiPick!(run, pc, foes[1]!)).toEqual({ also: 1 })
    foes[0]!.out = 'down' as never
    expect(def.aiPick!(run, pc, foes[1]!)).toEqual({ also: 3 })
    expect(def.aiPick!(run, pc, { ...foes[1]!, slot: 1 })).toBeNull()
  })

  it('沒有 area 的構裝不列 also；also 不是緊鄰的一格被擋', () => {
    const none = setup({}, dice(19))
    expect(none.g.k.battle.getAction('net_attack')!.picks!(none.run, none.pc).some((p) => p.key === 'also')).toBe(false)
    const { g, run, pc, foes } = setup({ area: { cells: 2 } }, dice(19))
    expect(() => performAction(run, pc, g.k.battle.getAction('net_attack')!, { unit: foes[1]!.id }, { action: 'net_attack', target: { unit: foes[1]!.id }, pick: { also: 4 } })).toThrow()
  })

  it('掃射多花 1 點 RAM（普通的攻擊花 1）；RAM 不夠多花的那一點就灰掉', () => {
    const a = setup({ traits: ['sweep'] }, dice(19))
    const def = a.g.k.battle.getAction('net_attack')!
    const ram0 = a.pc.pools.ram!.now
    performAction(a.run, a.pc, def, { unit: a.foes[0]!.id }, { action: 'net_attack', target: { unit: a.foes[0]!.id }, pick: { sweep: true } })
    expect(ram0 - a.pc.pools.ram!.now).toBe(2)
    const b = setup({ traits: ['sweep'] }, dice(19))
    performAction(b.run, b.pc, def, { unit: b.foes[0]!.id }, { action: 'net_attack', target: { unit: b.foes[0]!.id } })
    expect(ram0 - b.pc.pools.ram!.now).toBe(1)
    const c = setup({ traits: ['sweep'] }, dice(19))
    c.pc.pools.ram!.now = 1
    expect(def.picks!(c.run, c.pc).find((p) => p.key === 'sweep')!.options[0]!.blocks).toHaveLength(1)
    expect(() => performAction(c.run, c.pc, def, { unit: c.foes[0]!.id }, { action: 'net_attack', target: { unit: c.foes[0]!.id }, pick: { sweep: true } })).toThrow()
  })

  it('掃射加範圍：被波及的人也各自過定力；沒帶 sweep 特性的構裝不能掃射', () => {
    const { g, run, pc, foes } = setup({ traits: ['sweep'], area: { cells: 2 } }, dice(19))
    const [f1, f2] = foes
    performAction(run, pc, g.k.battle.getAction('net_attack')!, { unit: f2!.id }, { action: 'net_attack', target: { unit: f2!.id }, pick: { sweep: true, also: f1!.slot } })
    for (const f of [f1!, f2!]) expect(f.statuses.find((x) => x.id === 'suppressed')?.by, f.id).toBe(pc.id)
    const plain = setup({}, dice(19))
    expect(() => performAction(plain.run, plain.pc, plain.g.k.battle.getAction('net_attack')!, { unit: plain.foes[0]!.id }, { action: 'net_attack', target: { unit: plain.foes[0]!.id }, pick: { sweep: true } })).toThrow()
  })
})

describe('0km-W3：干擾的 jam_count 與 pick.jam2', () => {
  const STATUSES = (['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: `一類構裝（${s}）被干擾。`, until: 'own_turn_end', turns: 1, kind: 'debuff' }))
  const SKILLS = [{ id: 'firearms', name: '槍械', attr: 'reflex', desc: '槍械。' }]
  const CLASSES = [{ id: 'rifle', name: '步槍', dice: 4, type: 'physical', range: [3, 7], mag: 3, cover_mult: 0.5, pierce: 2, traits: [], attr: 'reflex', skill: 'firearms' }]
  const mk = (jamCount: number | undefined) => {
    const k = createKernel([deckFeature, netcombatFeature, combatFeature])
    const construct = [{ id: 'w3_jam', class: 'weapon', name: 'w3_jam', grade: 1, legal: 'free', archetype: 'rifle', type: 'jam', ram: 1, ...(jamCount ? { jam_count: jamCount } : {}) }]
    k.content.loadPack({ id: 'w3', content: { battle_status: STATUSES, skill: SKILLS, weapon_class: CLASSES, construct } } as unknown as ContentPack)
    readyFeatures(k)
    const state = makeState({})
    const gun = netWeapon(30, 4, { id: 'w3_jam', name: 'w3_jam', class: 'rifle', traits: ['jam'], range: [1, 7] })
    const net = { sync: 'standard', sync_max: 'full', broken: [] as string[] }
    const deck = { grade: 2, firewall: 12, slots: [] as string[], constructs: [{ grade: 1, id: 'w3_jam', class: 'weapon' }] }
    const raw = (u: unknown) => ({ from: 'unit', unit: u as Record<string, unknown> })
    const s = { mode: 'net', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [raw(netAvatar(1, 1, { weapons: [gun], ext: { net, deck } } as never))], foes: [raw(laceUnit('minion', 1, { ext: { net, deck: { grade: 2, firewall: 12, slots: [], constructs: [] } } } as never))] } as unknown as BattleSetup
    const battle = clone(setupBattle(k, state, s).battle)
    state.battle = battle
    const run = fixDice(new Run(k, state, battle), dice(15))
    const a = battle.units.a1!
    a.ap.now = a.ap.max
    return { k, run, a, f: battle.units.f1! }
  }
  const go = (x: ReturnType<typeof mk>, pick: Record<string, unknown>) => performAction(x.run, x.a, x.k.battle.getAction('net_attack')!, { unit: x.f.id }, { action: 'net_attack', target: { unit: x.f.id }, pick })

  it('jam_count 1 只列 jam；2 多列 jam2（不必選）；選了的類別都停用，第三類不收', () => {
    const one = mk(undefined)
    expect(one.k.battle.getAction('net_attack')!.picks!(one.run, one.a).map((p) => p.key)).toEqual(['jam'])
    const two = mk(2)
    const picks = two.k.battle.getAction('net_attack')!.picks!(two.run, two.a)
    expect(picks.map((p) => p.key)).toEqual(['jam', 'jam2'])
    expect(picks[1]).toMatchObject({ required: false })
    go(two, { jam: 'tool', jam2: 'defense', jam3: 'weapon' })
    expect(two.f.statuses.map((s) => s.id).sort()).toEqual(['jam_defense', 'jam_tool'])
    const only = mk(2)
    go(only, { jam: 'tool' })
    expect(only.f.statuses.map((s) => s.id)).toEqual(['jam_tool'])
    expect(() => go(mk(2), { jam: 'tool', jam2: 'nope' })).toThrow()
  })
})
