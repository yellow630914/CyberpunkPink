// v0.1.5 Q4（使用者 2026-12-24）：內海敵人的最後一件攻擊構裝不會壞，改成這一場傷害骰少 1 顆（以前壞了就整場不還手）。
//   ① 只改敵人：我方、夥伴照舊會壞；敵人還有別的攻擊構裝時照舊壞一件
//   ② 只剩干擾的不算能還手：有傷害的那一件不壞
//   ③ net.break 指名敵人的最後一件，一樣改成少 1 顆
//   ④ 敵人的傷害骰最多少到一半，之後的破損不再少（不能換一種方式打不出傷害）
//   ⑤ 敵方單位帶著上一場的重創開打也照這條
// 不變式：4685～4689。CYBERSPACE 6.5 節。
import { describe, expect, it } from 'vitest'
import type { BattleSetup, BattleUnit, ContentPack } from '../../src'
import { BattleRun, clone, createKernel, readyFeatures, setupBattle } from '../../src'
import { combatFeature } from '../../src/features/combat'
import { deckFeature } from '../../src/features/deck'
import { breakOne, netcombatFeature } from '../../src/features/netcombat'
import { laceUnit, makeActor, makeState, netAvatar, netWeapon } from '../../src/testkit'
import { RULES_PACK } from '../../data'

type Rec = Record<string, unknown>
const gun = (id: string, o: Rec = {}) => netWeapon(30, 5, { id, name: `槍${id}`, range: [1, 7], ...o })
const blade = (id: string, o: Rec = {}) => netWeapon(30, 5, { id, name: `刀${id}`, class: 'melee', traits: ['melee'], range: [1, 1], coverMult: 0, ...o })
const jam = (id: string) => netWeapon(30, 1, { id, name: `擾${id}`, traits: ['jam'] })
const gearOf = (weapons: Array<{ id: string }>, extra: Array<{ id: string; class: string }> = []) => ({
  net: { sync: 'standard', sync_max: 'standard', broken: [] as string[] },
  deck: { grade: 1, firewall: 12, slots: [], constructs: [...weapons.map((w) => ({ id: w.id, class: 'weapon', grade: 1 })), ...extra.map((c) => ({ ...c, grade: 1 }))] },
})
const foe = (weapons: ReturnType<typeof gun>[], o: Rec = {}) => laceUnit('elite', 1, { weapons, ext: gearOf(weapons), ...o } as never)
const ally = (weapons: ReturnType<typeof gun>[]) => netAvatar(0, 1, { weapons, ext: gearOf(weapons) } as never)

function rig(a: unknown, f: unknown, more: Partial<BattleSetup> = {}, actors: unknown[] = []) {
  const k = createKernel([deckFeature, netcombatFeature, combatFeature])
  const rules = RULES_PACK.content as unknown as Rec
  k.content.loadPack({ id: 'q4', content: Object.fromEntries(['battle_status', 'skill', 'weapon_class'].map((x) => [x, rules[x]])) } as unknown as ContentPack)
  readyFeatures(k)
  const state = makeState({ actors } as never)
  const setup = { mode: 'net', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [{ from: 'unit', unit: a }], foes: [{ from: 'unit', unit: f }], ...more } as BattleSetup
  state.battle = clone(setupBattle(k, state, setup).battle)
  const run = new BattleRun(k, state, state.battle)
  return { k, state, setup, run, a: state.battle.units.a1!, f: state.battle.units.f1! }
}
const net = (u: BattleUnit) => u.ext.net as { broken: string[]; dice_loss?: number }
const diceMod = (run: BattleRun, u: BattleUnit) => run.mods('dice', u).reduce((s, p) => s + p.value, 0)

describe('Q4：敵人的最後一件攻擊構裝不壞', () => {
  it('只有一件的敵人受重創：構裝沒壞、傷害骰少 1 顆、紀錄照實寫，手上那一件還能攻擊', () => {
    const { k, run, a, f } = rig(ally([gun('g')]), foe([gun('c1')]))
    run.attack(a, f, { natural: 20, spend: 0 })
    expect(net(f)).toMatchObject({ broken: [], dice_loss: 1 })
    expect(diceMod(run, f)).toBe(-1)
    expect(run.beats.filter((b) => b.tag === 'break').map((b) => b.text)).toEqual([expect.stringContaining('受了破損，這一場傷害骰少 1 顆')])
    expect(k.battle.getAction('net_attack')!.blocks!(run, f)).toEqual([])
  })

  it('有兩件的敵人：先照舊壞一件，剩一件之後改成少骰；我方兩件都會壞', () => {
    const { run, a, f } = rig(ally([gun('g1'), gun('g2')]), foe([gun('c1'), blade('c2')]))
    expect([breakOne(run, f), breakOne(run, f)]).toEqual(['c1', 'dice'])
    expect(net(f)).toMatchObject({ broken: ['c1'], dice_loss: 1 })
    expect([breakOne(run, a), breakOne(run, a)]).toEqual(['g1', 'g2'])
    expect(net(a).dice_loss).toBeUndefined()
  })

  it('只剩干擾不算能還手：有傷害的那一件不壞；干擾那一件排在前面就照舊壞', () => {
    const x = rig(ally([gun('g')]), foe([gun('c1'), jam('c2')]))
    expect(breakOne(x.run, x.f)).toBe('dice')
    const y = rig(ally([gun('g')]), foe([jam('c1'), gun('c2')]))
    expect([breakOne(y.run, y.f), breakOne(y.run, y.f)]).toEqual(['c1', 'dice'])
  })

  it('net.break 指名敵人的最後一件：一樣少 1 顆；指名我方的照舊壞；沒裝著的不做', () => {
    const { run, a, f } = rig(ally([gun('g')]), foe([gun('c1')]))
    const src = { kind: 'item' as const, id: 'x', name: 'x' }
    run.effects([{ op: 'net.break', slot: 'nope' }], { user: a, target: { unit: 'f1' }, source: src })
    expect(net(f).dice_loss).toBeUndefined()
    run.effects([{ op: 'net.break', slot: 'c1' }], { user: a, target: { unit: 'f1' }, source: src })
    expect(net(f)).toMatchObject({ broken: [], dice_loss: 1 })
    run.effects([{ op: 'net.break', slot: 'g' }], { user: f, target: { unit: 'a1' }, source: src })
    expect(net(a).broken).toEqual(['g'])
  })

  it('傷害骰最多少到一半（5 顆剩 3 顆）：之後的破損不再少、紀錄寫少到底了；我方沒有這一條', () => {
    const { run, a, f } = rig(ally([gun('g')]), foe([gun('c1')]))
    expect(Array.from({ length: 4 }, () => breakOne(run, f))).toEqual(['dice', 'dice', null, null])
    expect(diceMod(run, f)).toBe(-2)
    expect(run.beats.at(-1)!.text).toContain('傷害骰已經少到底了')
    breakOne(run, a)
    for (let i = 0; i < 4; i++) breakOne(run, a)
    expect(net(a)).toMatchObject({ broken: ['g'], dice_loss: 4 })
  })

  it('帶著上一場重創上場的敵方單位（記著那一件）：一樣不壞、改成少骰', () => {
    const w = [gun('c1')]
    const { f } = rig(ally([gun('g')]), foe(w, { actor: 'npc_x' }), {}, [makeActor({ id: 'npc_x', name: '某人', role: 'npc', conditions: [{ id: 'net_broken' }], ext: { net_broken: ['c1'] } } as never)])
    expect(net(f)).toMatchObject({ broken: [], dice_loss: 1 })
  })
})
