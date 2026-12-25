// v0.1.5 Q4（使用者 2026-12-24）：內海敵人的最後一件攻擊構裝不會壞，改成這一場傷害骰少 1 顆（以前壞了就整場不還手）。
// 我方後來也照同一份規則（使用者 2026-12-25；fix-v015b R3，我方的測試在 fix-v015b-R3.test.ts）。
//   ① 還有別的攻擊構裝時照舊壞一件
//   ② 只剩干擾的不算能還手：有傷害的那一件不壞
//   ③ net.break 指名最後一件，一樣改成少 1 顆
//   ④ 傷害骰最多少到一半，之後的破損不再少（不能換一種方式打不出傷害）
//   ⑤ 敵方單位帶著上一場的重創開打也照這條
//   ⑥ 只剩近戰的敵人往第 1 格走，走到就打
// 不變式：4685～4689、4699。CYBERSPACE 6.5 節。
import { describe, expect, it } from 'vitest'
import type { BattleSetup, BattleUnit, ContentPack } from '../../src'
import { BattleRun, battleAuto, clone, createKernel, positionScore, readyFeatures, setupBattle, startBattle } from '../../src'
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

  it('有兩件的敵人：先照舊壞一件，剩一件之後改成少骰；我方一樣', () => {
    const { run, a, f } = rig(ally([gun('g1'), gun('g2')]), foe([gun('c1'), blade('c2')]))
    expect([breakOne(run, f), breakOne(run, f)]).toEqual(['c1', 'dice'])
    expect(net(f)).toMatchObject({ broken: ['c1'], dice_loss: 1 })
    expect([breakOne(run, a), breakOne(run, a)]).toEqual(['g1', 'dice'])
    expect(net(a)).toMatchObject({ broken: ['g1'], dice_loss: 1 })
  })

  it('只剩干擾不算能還手：有傷害的那一件不壞；干擾那一件排在前面就照舊壞', () => {
    const x = rig(ally([gun('g')]), foe([gun('c1'), jam('c2')]))
    expect(breakOne(x.run, x.f)).toBe('dice')
    const y = rig(ally([gun('g')]), foe([jam('c1'), gun('c2')]))
    expect([breakOne(y.run, y.f), breakOne(y.run, y.f)]).toEqual(['c1', 'dice'])
  })

  it('net.break 指名最後一件：一樣少 1 顆，我方也是；沒裝著的不做', () => {
    const { run, a, f } = rig(ally([gun('g')]), foe([gun('c1')]))
    const src = { kind: 'item' as const, id: 'x', name: 'x' }
    run.effects([{ op: 'net.break', slot: 'nope' }], { user: a, target: { unit: 'f1' }, source: src })
    expect(net(f).dice_loss).toBeUndefined()
    run.effects([{ op: 'net.break', slot: 'c1' }], { user: a, target: { unit: 'f1' }, source: src })
    expect(net(f)).toMatchObject({ broken: [], dice_loss: 1 })
    run.effects([{ op: 'net.break', slot: 'g' }], { user: f, target: { unit: 'a1' }, source: src })
    expect(net(a)).toMatchObject({ broken: [], dice_loss: 1 })
  })

  it('傷害骰最多少到一半（5 顆剩 3 顆）：之後的破損不再少、紀錄寫少到底了；我方也是', () => {
    const { run, a, f } = rig(ally([gun('g')]), foe([gun('c1')]))
    expect(Array.from({ length: 4 }, () => breakOne(run, f))).toEqual(['dice', 'dice', null, null])
    expect(diceMod(run, f)).toBe(-2)
    expect(run.beats.at(-1)!.text).toContain('傷害骰已經少到底了')
    for (let i = 0; i < 5; i++) breakOne(run, a)
    expect(net(a)).toMatchObject({ broken: [], dice_loss: 2 })
  })

  it('帶著上一場重創上場的敵方單位（記著那一件）：一樣不壞、改成少骰', () => {
    const w = [gun('c1')]
    const { f } = rig(ally([gun('g')]), foe(w, { actor: 'npc_x' }), {}, [makeActor({ id: 'npc_x', name: '某人', role: 'npc', conditions: [{ id: 'net_broken' }], ext: { net_broken: ['c1'] } } as never)])
    expect(net(f)).toMatchObject({ broken: [], dice_loss: 1 })
  })
})

describe('Q4：只剩近戰的敵人走上來', () => {
  it('偏好第 3、4 格、槍已經壞了的敵人：越靠近第 1 格位置分越高；拿著槍時照舊留在後排', () => {
    const w = [gun('c1'), blade('c2')]
    const { run, f } = rig(ally([gun('g')]), foe(w, { ai: { focus: 1, floor: 1, mode: 'neural', fleeBelow: 0, prefer_slots: [3, 4], coverUse: 0.5 } }), { cover: { ally: [0, 0, 0, 0], foe: [1, 1, 2, 2] } as never })
    const at = (s: number) => positionScore(run, f, s)
    expect(at(3)).toBeGreaterThan(at(1))
    f.wield = 1
    expect(at(1)).toBeGreaterThan(at(2))
    expect(at(2)).toBeGreaterThan(at(3))
  })

  it('開打時槍已經壞了、站在第 3 格：幾個回合內走到第 1 格，用近戰打到人', () => {
    const w = [gun('c1'), blade('c2')]
    const ext = gearOf(w)
    ext.net.broken = ['c1']
    const f = foe(w, { ext, ai: { focus: 1, floor: 1, mode: 'neural', fleeBelow: 0, prefer_slots: [3, 4], coverUse: 0.5 } })
    const { k, state } = rig(ally([gun('g')]), f)
    state.battle = null as never
    const setup = { mode: 'net', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [1, 1, 2, 2] }, allies: [{ from: 'unit', unit: ally([]) }], foes: [{ from: 'unit', unit: f, slot: 3 }] } as unknown as BattleSetup
    const texts: string[] = []
    const put = (d: ReturnType<typeof startBattle>) => {
      state.battle = (d.changes.find((c) => c.op === 'battle') as unknown as { state: typeof state.battle }).state
      texts.push(...d.timeline.map((b) => b.text ?? ''))
    }
    put(startBattle(k, state, setup))
    const now = () => state.battle as unknown as { result?: unknown; round: number }
    for (let i = 0; i < 80 && !now().result && now().round <= 5; i++) put(battleAuto(k, state, { anyone: true }))
    expect(texts.some((t) => t.includes('刀c2'))).toBe(true)
  })
})
