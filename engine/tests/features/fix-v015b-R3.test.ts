// v0.1.5 上版前 R3（dev/work/fix-v015b.md；使用者 2026-12-25）第 1、5 條。第 2、3 條在 M6-mech-garage、第 4 條在 M5-social 與 ui 的測試。
// 不變式 4721～4725（①～⑤依序）：
//   ① 內海裡用手上那一把打的技能（要害射擊、逼退……），武器破損或被干擾停用時灰掉，原因和一般攻擊同一句；換一把能用的就能放；
//      只有一擊的反應（原樣奉還）武器用不了就不觸發、不扣消耗
//   ② 我方、夥伴的最後一件攻擊構裝一樣不壞，改成傷害骰少 1 顆、最多少到一半（和敵人同一份規則，敵人的在 fix-v015-Q4.test.ts）
//   ③ 那一件是館方借的：少的骰子不帶回現實、不叫玩家修
//   ④ 重創的少骰帶到下一場，開打的紀錄寫少幾顆；修好補回來就不再帶著；上一場全壞的舊紀錄，下一場留一件能用
//   ⑤ 付錢修：少幾顆合成一筆，寫顆數
import { describe, expect, it } from 'vitest'
import type { BattleSetup, BattleUnit, ContentPack } from '../../src'
import { BattleRun, clone, createKernel, readyFeatures, setupBattle, startBattle } from '../../src'
import { endBattle } from '../../src'
import { abilitiesFeature } from '../../src/features/abilities'
import { combatFeature } from '../../src/features/combat'
import { deckFeature } from '../../src/features/deck'
import { breakOne, fixOne, netcombatFeature, repairDraft, repairRows } from '../../src/features/netcombat'
import { disarmedAlly } from '../../src/features/netcombat/stalemate'
import { fixDice, laceUnit, makeActor, makeState, netAvatar, netWeapon } from '../../src/testkit'
import { NET_TREES, netPack } from '../fixtures/skills'
import { RULES_PACK } from '../../data'

type Rec = Record<string, unknown>
const gun = (id: string, o: Rec = {}) => netWeapon(30, 5, { id, name: `槍${id}`, range: [1, 7], ...o })
const jam = (id: string) => netWeapon(30, 1, { id, name: `擾${id}`, traits: ['jam'] })
const gearOf = (weapons: Array<{ id: string }>, extra: Array<{ id: string; class: string }> = []) => ({
  net: { sync: 'standard', sync_max: 'deep', broken: [] as string[] },
  deck: { grade: 2, firewall: 12, slots: [], constructs: [...weapons.map((w) => ({ id: w.id, class: 'weapon', grade: 1 })), ...extra.map((c) => ({ ...c, grade: 1 }))] },
})
const SKILLS = ['sk_gunner_aimed_shot', 'sk_gunner_back_off', 'sk_gunner_right_back']
const ally = (weapons: ReturnType<typeof gun>[], o: Rec = {}, extra: Array<{ id: string; class: string }> = []) => netAvatar(0, 1, {
  weapons, ap: { now: 20, max: 20, regen: 3 }, pools: { ram: { now: 10, max: 10, regen: 2 } }, ...o,
  ext: { ...gearOf(weapons, extra), abilities: { equipped: SKILLS, tiers: { gunner: 3 } } },
} as never)
const foe = () => laceUnit('elite', 1, { evade: 0, weapons: [gun('c1')], ext: gearOf([{ id: 'c1' }]) } as never)

function rig(a: unknown, actors: unknown[] = [], pc?: string) {
  const k = createKernel([deckFeature, netcombatFeature, combatFeature, abilitiesFeature])
  const rules = RULES_PACK.content as unknown as Rec
  k.content.loadPack({ id: 'r3', content: Object.fromEntries(['battle_status', 'skill', 'weapon_class'].map((x) => [x, rules[x]])) } as unknown as ContentPack)
  k.content.loadPack(netPack([NET_TREES.gunner!]) as unknown as ContentPack)
  readyFeatures(k)
  const state = makeState({ actors, ...(pc ? { pc } : {}) } as never)
  const setup = { mode: 'net', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [{ from: 'unit', unit: a }], foes: [{ from: 'unit', unit: foe() }] } as unknown as BattleSetup
  state.battle = clone(setupBattle(k, state, setup).battle)
  const run = new BattleRun(k, state, state.battle)
  return { k, state, setup, run, a: state.battle.units.a1!, f: state.battle.units.f1! }
}
const net = (u: BattleUnit) => u.ext.net as { broken: string[]; dice_loss?: number; carry?: string[]; heavy?: boolean }
const src = { kind: 'item' as const, id: 'x', name: 'x' }
const actor = (o: Rec = {}) => makeActor({ id: 'pc', name: '露', ...o } as never)
/** 帶著上一場的重創（list 是壞掉的構裝 id，或 'dice'）。 */
const hurt = (list: string[]) => actor({ conditions: [{ id: 'net_broken' }], ext: { net_broken: list } })

describe('R3 ① 要害射擊看武器破損', () => {
  const why = (x: ReturnType<typeof rig>, id: string) => x.k.battle.getAction(id)!.blocks!(x.run, x.a)

  it('手上那一把破損：要害射擊與逼退灰掉，原因和一般攻擊同一句；換到能用的那一把就能放', () => {
    const x = rig(ally([gun('g1'), gun('g2')]))
    expect(why(x, 'sk_gunner_aimed_shot')).toEqual([])
    expect(breakOne(x.run, x.a)).toBe('g1')
    const plain = why(x, 'net_attack')
    expect(plain.join('')).toContain('破損了')
    expect(why(x, 'sk_gunner_aimed_shot')).toEqual(plain)
    expect(why(x, 'sk_gunner_back_off')).toEqual(plain)
    x.a.wield = 1
    expect(why(x, 'sk_gunner_aimed_shot')).toEqual([])
    expect(why(x, 'sk_gunner_back_off')).toEqual([])
  })

  it('武器構裝被干擾停用：一樣灰掉', () => {
    const x = rig(ally([gun('g1')]))
    x.run.effects([{ op: 'net.jam', slot: 'weapon' }], { user: x.f, target: { unit: 'a1' }, source: src })
    expect(why(x, 'sk_gunner_aimed_shot')).toEqual(why(x, 'net_attack'))
    expect(why(x, 'sk_gunner_aimed_shot').join('')).toContain('干擾')
  })

  it('原樣奉還：手上那一把破損時不觸發，不扣 RAM 與次數', () => {
    const shoot = (broken: boolean) => {
      const x = rig(ally([gun('g1'), gun('g2')]))
      if (broken) breakOne(x.run, x.a)
      const run = fixDice(new BattleRun(x.k, x.state, x.state.battle!), [1, 15, ...Array(100).fill(3)])
      run.attack(x.f, x.a, {})
      return { ram: x.a.pools.ram!.now, used: x.a.uses.sk_gunner_right_back }
    }
    expect(shoot(false)).toEqual({ ram: 9, used: 1 })
    expect(shoot(true)).toEqual({ ram: 10, used: undefined })
  })
})

describe('R3 ② 我方的最後一件攻擊構裝不壞', () => {
  it('只有一把：受重創之後沒壞、傷害骰少 1 顆、紀錄照實寫，還能攻擊；不會走到「全隊都破損」', () => {
    const { k, run, a, f } = rig(ally([gun('g1')]))
    run.attack(f, a, { natural: 20, spend: 0 })
    expect(net(a)).toMatchObject({ broken: [], dice_loss: 1 })
    expect(run.mods('dice', a).reduce((s, p) => s + p.value, 0)).toBe(-1)
    expect(run.beats.filter((b) => b.tag === 'break').map((b) => b.text)).toEqual([expect.stringContaining('這一場傷害骰少 1 顆')])
    expect(k.battle.getAction('net_attack')!.blocks!(run, a)).toEqual([])
    for (let i = 0; i < 6; i++) breakOne(run, a)
    // 5 顆最多少到剩 3 顆
    expect(net(a)).toMatchObject({ broken: [], dice_loss: 2 })
    expect(disarmedAlly(run)).toBe(false)
  })

  it('兩把：先壞一把，剩一把改成少骰；剩下的只有干擾，有傷害的那一把不壞', () => {
    const x = rig(ally([gun('g1'), gun('g2')]))
    expect([breakOne(x.run, x.a), breakOne(x.run, x.a)]).toEqual(['g1', 'dice'])
    const y = rig(ally([gun('g1'), jam('j1')]))
    expect(breakOne(y.run, y.a)).toBe('dice')
  })

  it('坐著構裝體（手上換成機體的武器）時指名自己的最後一把：一樣不壞', () => {
    const { run, a, f } = rig(ally([gun('g1')]))
    a.hull = { saved: { weapons: a.weapons, wield: 0 } } as never
    a.weapons = [gun('body')]
    run.effects([{ op: 'net.break', slot: 'g1' }], { user: f, target: { unit: 'a1' }, source: src })
    expect(net(a)).toMatchObject({ broken: [], dice_loss: 1 })
  })
})

describe('R3 ③ 館方借的最後一件', () => {
  it('少的骰子不記進要帶回現實的重創，紀錄寫不用你修', () => {
    const { run, a } = rig(ally([gun('g1')], { actor: 'pc' }), [actor({ ext: { deck: { kit: ['g1'] } } })], 'pc')
    breakOne(run, a)
    breakOne(run, a)
    expect(net(a).dice_loss).toBe(2)
    expect(net(a).carry ?? []).toEqual([])
    expect(net(a).heavy).toBeUndefined()
    expect(run.beats.at(-1)!.text).toContain('館方借的比賽版：打完收回，不用你修')
  })
})

describe('R3 ④⑤ 帶到下一場與修理', () => {
  const openText = (x: ReturnType<typeof rig>): string => {
    const state = clone(x.state)
    state.battle = null as never
    return startBattle(x.k, state, x.setup).timeline.map((b) => b.text ?? '').join('\n')
  }

  it('再中一次是重的：戰後記少 1 顆；下一場開打就少 1 顆，紀錄寫出來', () => {
    const x = rig(ally([gun('g1')], { actor: 'pc' }), [actor()], 'pc')
    breakOne(x.run, x.a)
    breakOne(x.run, x.a)
    x.state.battle!.result = { outcome: 'win', text: '測試。' }
    const end = endBattle(x.k, x.state)
    expect(end.changes).toContainEqual({ op: 'actor.ext', id: 'pc', key: 'net_broken', value: ['dice'] })
    const y = rig(ally([gun('g1')], { actor: 'pc' }), [hurt(['dice'])], 'pc')
    expect(net(y.a)).toMatchObject({ broken: [], dice_loss: 1 })
    expect(openText(y)).toContain('帶著上一場沒修好的重創：這一場傷害骰少 1 顆。')
  })

  it('上一場全壞的舊紀錄：下一場只壞一把，另一把留著、改成少骰；修好補回來之後就不再帶著', () => {
    const x = rig(ally([gun('g1'), gun('g2')], { actor: 'pc' }), [hurt(['g1', 'g2'])], 'pc')
    expect(net(x.a)).toMatchObject({ broken: ['g1'], dice_loss: 1, carry: ['g1', 'g2'] })
    expect(openText(x)).toContain('槍g1」破損了，這一場用不了；這一場傷害骰少 1 顆。')
    expect([fixOne(x.run, x.a), fixOne(x.run, x.a)]).toEqual(['g1', 'dice'])
    expect(net(x.a).carry).toEqual([])
  })

  it('帶進來的少骰也守一半的底：武器小的時候不會少到不剩', () => {
    const x = rig(ally([netWeapon(30, 2, { id: 'g1', name: '小槍' })], { actor: 'pc' }), [hurt(['dice', 'dice', 'dice'])], 'pc')
    expect(net(x.a).dice_loss).toBe(1)
    expect(net(x.a).carry).toEqual(['dice', 'dice', 'dice'])
  })

  it('只有狀況、沒記是哪一件，武器又少不了骰：不把「少到底」記成一件構裝', () => {
    const x = rig(ally([jam('j1')], { actor: 'pc' }), [actor({ conditions: [{ id: 'net_broken' }] })], 'pc')
    expect(net(x.a)).toMatchObject({ broken: [], carry: [] })
  })

  it('付錢修：少幾顆合成一筆、寫顆數', () => {
    const x = rig(ally([gun('g1')], { actor: 'pc' }), [hurt(['dice', 'dice'])], 'pc')
    const rows = repairRows(x.k, x.state, 'pc')
    expect(rows).toEqual([{ id: 'dice', name: '破損的武器（傷害骰少 2 顆）', price: 2 }])
    // 沒有修理服務的地方照舊擋
    expect(() => repairDraft(x.k, x.state, 'pc', 'dice')).toThrow()
  })
})
