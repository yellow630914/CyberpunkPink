// 驗收測試：dev/work/M7-DD2.md（不變式 2470～2481；dev/adr/0049）。
// 戰鬥狀態掛效果：回合開始（on_turn_start）、被攻擊（on_attacked）、被打到（on_hit_taken）、每層發動幾次（charges）；
// 反應的共用旗標（run.reacting、run.reaction：反擊不會引來反擊）；狀態記給的那一刻的數字（BattleStatus.n）。
// 併進來的：GDD1-4 (b) 用一次就掉的不照層數乘、GDD1-7 (c) 記號的原因句列出狀態名、GDD5-4 反應的 hp_below 與 pct、abilities 匯出 cooldownOf。
// 內容一律是測試自帶的最小假資料（2481 另外讀欄位表）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { BattleEffectCtx, BattleRun, BattleStatus, BattleUnit, ContentPack, Kernel } from '../../src'
import {
  STATUS_CHARGES_MAX, STATUS_TRIGGERS, STATUS_UNTILS_ONCE, beginTurn, clone, createKernel, perStackOf, readyFeatures, statusMod, statusRuleOf,
  statusSelectorPhrase, statusTriggerList,
} from '../../src'
import { battleProblems } from '../../src/core/state/coreChanges'
import { abilitiesFeature, cooldownOf } from '../../src/features/abilities'
import { statusKindBlock } from '../../src/features/abilities/conditions'
import { inReaction } from '../../src/features/abilities/reactions'
import { combatFeature } from '../../src/features/combat'
import { TEST_COMBAT, makeGame, testWeapon } from '../../src/testkit'
import type { Arena } from '../helpers/battle'
import { TEST_STATUSES, arena, duel, foe, one } from '../helpers/battle'

type Rec = Record<string, any>

// ---- 假資料 ----

const S = (id: string, name: string, more: Rec = {}): Rec => ({ id, name, desc: `${name}。`, until: 'battle_end', kind: 'debuff', ...more })
const STATUSES: Rec[] = [
  ...TEST_STATUSES,
  // 2470：用一次就掉的不照層數乘
  S('tst_count', '格擋層', { mods: { hit: -1 }, until: 'next_hit_taken', kind: 'buff', stacks_max: 3 }),
  S('tst_count_x', '蓄勢層', { mods: { hit: -1 }, until: 'next_attack', kind: 'buff', stacks_max: 3, per_stack: true }),
  S('tst_layer', '虛弱', { mods: { hit: -1 }, stacks_max: 3 }),
  // 觸發
  S('tst_regen', '回春', { kind: 'buff', until: 'own_turn_start', turns: 2, on_turn_start: [{ op: 'tst_probe' }] }),
  S('tst_jolt', '電擊', { turn_start: { hp: -1 }, once: true, on_turn_start: [{ op: 'tst_probe' }] }),
  S('tst_spawn', '孵化', { kind: 'buff', on_turn_start: [{ op: 'status', status: 'tst_regen' }] }),
  S('tst_heal_tier', '回復', { kind: 'buff', on_turn_start: [{ op: 'heal', amount: 'tier' }] }),
  S('tst_riposte', '還手', { kind: 'buff', on_attacked: [{ op: 'tst_probe', who: 'attacker' }], charges: 1, on_end: [{ op: 'tst_probe' }] }),
  S('tst_twice', '兩次', { kind: 'buff', on_attacked: [{ op: 'tst_probe' }], charges: 2 }),
  S('tst_counter', '反擊架式', { kind: 'buff', on_attacked: [{ op: 'tst_hitback' }] }),
  S('tst_thorns', '荊棘', { kind: 'buff', stacks_max: 3, charges: 2, on_hit_taken: [{ op: 'tst_probe', who: 'attacker' }] }),
  S('tst_spikes', '尖刺', { kind: 'buff', on_hit_taken: [{ op: 'tst_hitback' }] }),
  S('tst_brace', '架勢', { kind: 'buff', until: 'next_hit_taken', on_hit_taken: [{ op: 'tst_probe' }] }),
  S('tst_thorn_real', '真荊棘', { kind: 'buff', on_hit_taken: [{ op: 'damage', who: 'attacker', amount: 3 }] }),
  // 2479：記號
  S('tst_mind1', '恍惚', { tags: ['mind'] }),
  S('tst_mind2', '恐懼', { tags: ['mind'] }),
]
const PACK = { id: 'dd2_test', content: { battle_status: STATUSES } } as unknown as ContentPack

/** 探針效果：tst_probe 記下每一次的來源、做的人、落點、攻擊的人、被打的人、數字、是不是在反應裡；tst_hitback 由做的人打攻擊的人一下（自然 19）。 */
interface Probe { calls: Rec[] }
function probeOps(k: Kernel): Probe {
  const p: Probe = { calls: [] }
  k.battle.effect('tst_probe', 'dd2_test', (ctx: BattleEffectCtx) => {
    p.calls.push({
      source: { ...ctx.source }, user: ctx.user.id, unit: ctx.unit?.id, n: { ...ctx.n }, reacting: ctx.run.reacting,
      ...(ctx.attacker ? { attacker: ctx.attacker.id } : {}), ...(ctx.victim ? { victim: ctx.victim.id } : {}),
    })
  })
  k.battle.effect('tst_hitback', 'dd2_test', (ctx: BattleEffectCtx) => {
    ctx.run.attack(ctx.user, ctx.attacker!, { natural: 19 })
  })
  return p
}

const me = (o: Rec = {}, i = 1) => one({ armor: 0, ...o } as never, i)
const them = (o: Rec = {}) =>
  foe('minion', { armor: 0, evade: 10, hp: { now: 100, max: 100 }, load: { now: 0, max: 20 }, dmgMult: { hp: 1, load: 1 }, ...o } as never)

/** 核心的場地（TEST_COMBAT）；full 換成 combat（status、heal、damage 這些效果與 ready）。 */
function world(o: { allies?: unknown[]; foes?: unknown[]; full?: boolean; prepare?: (k: Kernel) => void } = {}): Arena & { probe: Probe } {
  let p!: Probe
  const a = arena(duel(o.allies ?? [me(), me({}, 2), me({}, 3)], o.foes ?? [them(), them()]), o.full ? [combatFeature] : [TEST_COMBAT], (k) => {
    k.content.loadPack(PACK)
    p = probeOps(k)
    o.prepare?.(k)
    if (o.full) readyFeatures(k)
  })
  return Object.assign(a, { probe: p })
}
const dice = (...v: number[]): number[] => [...v, ...Array(200).fill(3)]
const st = (u: BattleUnit, id: string): BattleStatus | undefined => u.statuses.find((s) => s.id === id)
const beatsOf = (run: BattleRun, tag: string) => run.beats.filter((b) => b.tag === tag)
const triggers = (run: BattleRun) => run.beats.filter((b) => b.tag === 'status' && (b.data as Rec | undefined)?.trigger)
const SRC = { kind: 'ability', id: 'sk_x', name: '測試技能' } as const
const give = (run: BattleRun, user: string, target: string, e: Rec, tier = 1): void => {
  run.effects([e], { user: run.unit(user), target: { unit: target }, source: SRC, n: { tier } })
}
const validate = (entry: Rec): string[] => createKernel([TEST_COMBAT]).content.validate('battle_status', [entry]).map((m) => m.replace(`battle_status/${String(entry.id)}：`, ''))

// ---- 2470 ----

describe('2470 用一次就掉的狀態不照層數乘（GDD1-4 (b)）', () => {
  it('「2470」until 是 next_attack、next_hit_taken、next_overload 的，per_stack 沒寫時不乘；寫 per_stack: true 照乘；其餘照 DD1', () => {
    const a = world()
    const rule = (id: string) => statusRuleOf(a.k.content, id)!
    // M7-skill-mech-a K3：多了 next_attacked（到下一次被攻擊）；0km-W1 G6-b：多了 next_hit（被命中一次，擋到 0 也算）
    expect(STATUS_UNTILS_ONCE).toEqual(['next_attack', 'next_hit_taken', 'next_overload', 'next_attacked', 'next_hit'])
    expect(perStackOf(rule('tst_count'))).toBe(false)
    expect(perStackOf(rule('tst_count_x'))).toBe(true)
    expect(perStackOf(rule('tst_layer'))).toBe(true)
    expect(perStackOf({ stacksMax: 3, until: 'next_overload' })).toBe(false)
    expect(perStackOf({ stacksMax: 3, until: 'own_turn_end' })).toBe(true)
    expect(perStackOf({ stacksMax: 3 })).toBe(true)
    expect(perStackOf({ stacksMax: 1, until: 'battle_end' })).toBe(false)
    const run = a.run()
    const f = a.foe(1)
    run.applyStatus(f, 'tst_count', { stacks: 3 })
    run.applyStatus(f, 'tst_count_x', { stacks: 2 })
    run.applyStatus(f, 'tst_layer', { stacks: 3 })
    expect(statusMod(rule('tst_count'), st(f, 'tst_count')!, 'hit')).toBe(-1)
    expect(statusMod(rule('tst_count_x'), st(f, 'tst_count_x')!, 'hit')).toBe(-2)
    expect(statusMod(rule('tst_layer'), st(f, 'tst_layer')!, 'hit')).toBe(-3)
  })
})

// ---- 2471 ----

describe('2471 格式：on_turn_start、on_attacked、on_hit_taken、charges', () => {
  const base = { id: 'x', name: 'X', desc: 'X。', until: 'battle_end', kind: 'buff' }
  it('「2471」三個觸發是非空的效果陣列；charges 1～9 的整數、要和觸發一起寫；statusRuleOf 照抄', () => {
    expect(validate({ ...base, on_turn_start: [{ op: 'heal', amount: 1 }], on_attacked: [{ op: 'heal', amount: 1 }], on_hit_taken: [{ op: 'heal', amount: 1 }], charges: 9 })).toEqual([])
    expect(validate({ ...base, on_turn_start: [] })).toEqual(['on_turn_start 要是效果的陣列（每一筆 { op, ... }，至少一筆）'])
    expect(validate({ ...base, on_attacked: [{}] })).toEqual(['on_attacked 要是效果的陣列（每一筆 { op, ... }，至少一筆）'])
    expect(validate({ ...base, on_hit_taken: 'heal' })).toEqual(['on_hit_taken 要是效果的陣列（每一筆 { op, ... }，至少一筆）'])
    for (const c of [0, 10, 1.5, '2']) expect(validate({ ...base, on_attacked: [{ op: 'heal', amount: 1 }], charges: c }), String(c)).toEqual(['charges 要是 1～9 的整數（每一層觸發幾次就用掉）'])
    expect(validate({ ...base, charges: 2 })).toEqual(['charges 要和 on_turn_start、on_attacked、on_hit_taken、on_missed、guard 其中一個一起寫（觸發或擋下才會用掉；on_missed 是沒打中也算一次）'])
    expect(validate({ ...base, on_end: [{ op: 'heal', amount: 1 }], charges: 2 })).toEqual(['charges 要和 on_turn_start、on_attacked、on_hit_taken、on_missed、guard 其中一個一起寫（觸發或擋下才會用掉；on_missed 是沒打中也算一次）'])
    const a = world()
    const thorns = statusRuleOf(a.k.content, 'tst_thorns')!
    expect(thorns).toMatchObject({ onHitTaken: [{ op: 'tst_probe', who: 'attacker' }], charges: 2 })
    // M7-skill-mech-a K3：多了 missed（沒被打中之後，on_missed）
    expect(STATUS_TRIGGERS).toEqual(['turn_start', 'attacked', 'hit_taken', 'missed'])
    expect(STATUS_CHARGES_MAX).toBe(9)
    expect(statusTriggerList(thorns, 'hit_taken')).toEqual([{ op: 'tst_probe', who: 'attacker' }])
    expect(statusTriggerList(thorns, 'attacked')).toBeUndefined()
    expect(statusTriggerList(statusRuleOf(a.k.content, 'tst_regen')!, 'turn_start')).toEqual([{ op: 'tst_probe' }])
    // 沒寫的舊狀態沒有這幾個鍵
    const old = statusRuleOf(a.k.content, 'suppressed')!
    for (const key of ['onTurnStart', 'onAttacked', 'onHitTaken', 'charges']) expect(old, key).not.toHaveProperty(key)
  })
})

// ---- 2472 ----

describe('2472 ready 的檢查', () => {
  const BAD = { id: 'dd2_bad', content: { battle_status: [
    S('tst_bad_ts', '壞回合', { on_turn_start: [{ op: 'heal', amount: 1, who: 'attacker' }] }),
    S('tst_bad_victim', '壞被打', { on_turn_start: [{ op: 'heal', amount: 1 }, { op: 'heal', amount: 1, who: 'victim' }] }),
    S('tst_bad_op', '壞效果', { on_attacked: [{ op: 'nope' }] }),
    S('tst_bad_hit', '壞受傷', { on_hit_taken: [{ op: 'nope2' }] }),
    S('tst_ok2', '好', { on_attacked: [{ op: 'heal', amount: 1, who: 'attacker' }], on_hit_taken: [{ op: 'heal', amount: 1, who: 'victim' }], on_turn_start: [{ op: 'heal', amount: 1 }], charges: 2 }),
  ] } } as unknown as ContentPack

  it('「2472」三個觸發過 effectProblems；回合開始的 who 不能寫 attacker、victim，被攻擊與被打到的可以', () => {
    const k = createKernel([combatFeature])
    k.content.loadPack(BAD)
    expect(readyFeatures(k, { collect: true }).map((p) => p.msg)).toEqual([
      'battle_status/tst_bad_ts：on_turn_start 第 1 筆：回合開始的時候沒有攻擊的人與被打的人（who 不能寫 attacker）',
      'battle_status/tst_bad_victim：on_turn_start 第 2 筆：回合開始的時候沒有攻擊的人與被打的人（who 不能寫 victim）',
      'battle_status/tst_bad_op：on_attacked：不認得的效果 nope（還沒有功能註冊它；第 1 筆）',
      'battle_status/tst_bad_hit：on_hit_taken：不認得的效果 nope2（還沒有功能註冊它；第 1 筆）',
    ])
    const k2 = createKernel([combatFeature])
    k2.content.loadPack(BAD)
    expect(() => readyFeatures(k2)).toThrow(/tst_bad_ts/)
  })
})

// ---- 2473 ----

describe('2473 on_turn_start', () => {
  it('「2473」數字發作完才做；做的人是給的人（不在了是帶著的人）、落在帶著的人；來源 status；記一拍「發動」；數字是給的那一刻的', () => {
    const a = world()
    const run = a.run()
    const me1 = a.ally(1)
    run.applyStatus(me1, 'tst_regen', { by: a.ally(2), n: { tier: 3 } })
    expect(beginTurn(run, me1)).toBe(true)
    expect(a.probe.calls).toEqual([{ source: { kind: 'status', id: 'tst_regen', name: '回春' }, user: 'a2', unit: 'a1', n: { tier: 3 }, reacting: false }])
    expect(triggers(run)).toHaveLength(1)
    expect(triggers(run)[0]).toMatchObject({ text: `${me1.name} 的回春發動。`, data: { target: 'a1', status: 'tst_regen', trigger: 'turn_start' } })
    // 給的人不在了：帶著的人自己做
    a.ally(2).out = 'down'
    beginTurn(a.run(), me1)
    expect(a.probe.calls.at(-1)).toMatchObject({ user: 'a1', unit: 'a1' })
    // 時間到（own_turn_start 2 回合）：第二次之後到期，不再發動
    const before = a.probe.calls.length
    beginTurn(a.run(), me1)
    expect(a.probe.calls.length).toBe(before)
  })

  it('「2473」失去回合也發動；once 的數字與效果都做完才到期；數字的那一拍在「發動」之前', () => {
    const a = world()
    const run = a.run()
    const me1 = a.ally(1)
    run.applyStatus(me1, 'frozen')
    run.applyStatus(me1, 'tst_regen')
    expect(beginTurn(run, me1)).toBe(false)
    expect(a.probe.calls).toHaveLength(1)
    const b = world()
    const r2 = b.run()
    r2.applyStatus(b.ally(1), 'tst_jolt')
    beginTurn(r2, b.ally(1))
    expect(b.probe.calls).toHaveLength(1)
    expect(st(b.ally(1), 'tst_jolt')).toBeUndefined()
    const dmg = r2.beats.findIndex((x) => x.tag === 'damage' && (x.data as Rec).status === 'tst_jolt')
    const fire = r2.beats.findIndex((x) => (x.data as Rec | undefined)?.trigger === 'turn_start')
    expect(dmg).toBeGreaterThanOrEqual(0)
    expect(fire).toBeGreaterThan(dmg)
  })

  it('「2473」發作裡新給的狀態這一次不發動，下一次才發動；公式照給的那一刻的樹階（效果 status 給 ctx.n）', () => {
    const a = world({ full: true })
    const run = a.run()
    const me1 = a.ally(1)
    run.applyStatus(me1, 'tst_spawn')
    beginTurn(run, me1)
    expect(st(me1, 'tst_regen')).toBeDefined()
    expect(a.probe.calls).toHaveLength(0)
    beginTurn(a.run(), me1)
    expect(a.probe.calls).toHaveLength(1)
    // 回復：heal amount 'tier'，給的人的樹階 4
    const b = world({ full: true })
    const r2 = b.run()
    b.ally(1).hp!.now -= 10
    give(r2, 'a2', 'a1', { op: 'status', status: 'tst_heal_tier' }, 4)
    expect(st(b.ally(1), 'tst_heal_tier')).toMatchObject({ by: 'a2', n: { tier: 4 } })
    beginTurn(r2, b.ally(1))
    expect(beatsOf(r2, 'heal').at(-1)).toMatchObject({ data: { target: 'a1', amount: 4, by: 'a2' } })
  })
})

// ---- 2474 ----

describe('2474 on_attacked', () => {
  it('「2474」敵人攻擊、擲命中之前：做的人是帶著的人，attacker 是打他的人、victim 是帶著的人，在反應裡做', () => {
    const a = world()
    const run = a.run(dice())
    const me1 = a.ally(1)
    run.applyStatus(me1, 'tst_riposte', { by: a.ally(2) })
    run.attack(a.foe(1), me1, { natural: 2 })
    expect(a.probe.calls[0]).toEqual({ source: { kind: 'status', id: 'tst_riposte', name: '還手' }, user: 'a1', unit: 'f1', n: {}, reacting: true, attacker: 'f1', victim: 'a1' })
    const fire = run.beats.findIndex((x) => (x.data as Rec | undefined)?.trigger === 'attacked')
    const roll = run.beats.findIndex((x) => x.tag === 'miss' || x.tag === 'hit' || x.tag === 'crit')
    expect(fire).toBeGreaterThanOrEqual(0)
    expect(roll).toBeGreaterThan(fire)
  })

  it('「2474」隊友打的、反應的攻擊（reaction 標籤、run.reaction 裡）不觸發', () => {
    const a = world()
    const run = a.run(dice())
    const me1 = a.ally(1)
    run.applyStatus(me1, 'tst_twice')
    run.attack(a.ally(2), me1, { natural: 2 })
    run.attack(a.foe(1), me1, { natural: 2, tags: ['reaction'] })
    run.reaction(() => run.attack(a.foe(1), me1, { natural: 2 }))
    expect(a.probe.calls).toHaveLength(0)
    run.attack(a.foe(1), me1, { natural: 2 })
    expect(a.probe.calls).toHaveLength(1)
  })

  it('「2474」反擊把攻擊的人打下來了：這一擊沒有發生（aborted、沒有擲命中）', () => {
    const a = world({ foes: [them({ hp: { now: 1, max: 100 } }), them()] })
    const run = a.run(dice())
    run.applyStatus(a.ally(1), 'tst_counter')
    const r = run.attack(a.foe(1), a.ally(1))
    expect(a.foe(1).out).toBe('down')
    expect(r).toMatchObject({ aborted: true, hit: false })
    // 擲過命中的只有反擊的那一下
    expect(run.beats.filter((x) => x.roll && (x.data as Rec | undefined)?.attacker === 'f1')).toHaveLength(0)
    expect(run.beats.filter((x) => x.roll && (x.data as Rec | undefined)?.attacker === 'a1')).toHaveLength(1)
  })
})

// ---- 2475 ----

describe('2475 on_hit_taken', () => {
  it('「2475」敵人打到、生命或感載真的扣了才觸發；沒扣到、沒有打的人、自己人打的不觸發', () => {
    const a = world()
    const run = a.run(dice())
    const me1 = a.ally(1)
    run.applyStatus(me1, 'tst_thorns', { stacks: 3 })
    run.damage(me1, 5, 'physical', a.foe(1))
    expect(a.probe.calls).toEqual([{ source: { kind: 'status', id: 'tst_thorns', name: '荊棘' }, user: 'a1', unit: 'f1', n: {}, reacting: true, attacker: 'f1', victim: 'a1' }])
    run.damage(me1, 0, 'physical', a.foe(1))
    run.damage(me1, 5, 'physical')
    run.damage(me1, 5, 'physical', a.ally(2))
    run.damage(me1, 5, 'physical', me1)
    expect(a.probe.calls).toHaveLength(1)
    // 感載也算
    const f = a.foe(1)
    run.applyStatus(f, 'tst_brace')
    run.damage(f, 3, 'neural', me1)
    expect(a.probe.calls).toHaveLength(2)
  })

  it('「2475」「下一次被打到」的狀態先觸發、再用掉；這一筆傷害裡才上身的不觸發', () => {
    const a = world({ prepare: (k) => {
      k.battle.on('damage.hp', 'dd2_test', ({ run, target }) => {
        if (target.id === 'a2') run.applyStatus(target, 'tst_brace')
      })
    } })
    const run = a.run(dice())
    run.applyStatus(a.ally(1), 'tst_brace')
    run.damage(a.ally(1), 5, 'physical', a.foe(1))
    expect(a.probe.calls).toHaveLength(1)
    expect(st(a.ally(1), 'tst_brace')).toBeUndefined()
    run.damage(a.ally(2), 5, 'physical', a.foe(1))
    expect(st(a.ally(2), 'tst_brace')).toBeDefined()
    expect(a.probe.calls).toHaveLength(1)
  })

  it('「2475」真的效果：荊棘的 damage who: attacker 打回去', () => {
    const a = world({ full: true })
    const run = a.run(dice())
    run.applyStatus(a.ally(1), 'tst_thorn_real')
    const before = a.foe(1).hp!.now
    run.damage(a.ally(1), 5, 'physical', a.foe(1))
    expect(a.foe(1).hp!.now).toBe(before - 3)
  })
})

// ---- 2476 ----

describe('2476 共用的反應旗標', () => {
  it('「2476」run.reacting、run.reaction（可以疊、丟錯也還原）；abilities 的 inReaction 問的是同一個', () => {
    const a = world()
    const run = a.run()
    expect(run.reacting).toBe(false)
    expect(inReaction(run)).toBe(false)
    expect(run.reaction(() => run.reaction(() => [run.reacting, inReaction(run)]))).toEqual([true, true])
    expect(() => run.reaction(() => { throw new Error('x') })).toThrow('x')
    expect(run.reacting).toBe(false)
  })

  it('「2476」反擊不會引來反擊：兩邊都帶反擊架式、兩邊都帶尖刺，各只發動一次', () => {
    const a = world()
    const run = a.run(dice())
    run.applyStatus(a.ally(1), 'tst_counter')
    run.applyStatus(a.foe(1), 'tst_counter')
    run.attack(a.foe(1), a.ally(1), { natural: 2 })
    expect(triggers(run).map((x) => (x.data as Rec).target)).toEqual(['a1'])
    const b = world()
    const r2 = b.run(dice())
    r2.applyStatus(b.ally(1), 'tst_spikes')
    r2.applyStatus(b.foe(1), 'tst_spikes')
    r2.attack(b.foe(1), b.ally(1), { natural: 19 })
    expect(triggers(r2).map((x) => (x.data as Rec).target)).toEqual(['a1'])
  })

  it('「2476」技能的反應做出來的攻擊，不觸發狀態的 on_attacked', () => {
    const a = skillField([react('sk_back', { on: 'attacked', who: 'self' }, { do: [{ op: 'attack', who: 'attacker' }] })])
    const run = a.run(dice(10))
    run.applyStatus(a.foe(1), 'tst_riposte')
    run.attack(a.foe(1), a.ally(1))
    expect(fired(run, 'sk_back')).toBe(1)
    expect(triggers(run)).toHaveLength(0)
    expect(st(a.foe(1), 'tst_riposte')).toBeDefined()
  })
})

// ---- 2477 ----

describe('2477 charges：每一層發動幾次', () => {
  it('「2477」每發動一次記一次；到 charges 用掉一層（剩下的層從頭算）；最後一層用掉算到期（做 on_end）', () => {
    const a = world()
    const run = a.run()
    const me1 = a.ally(1)
    const hit = () => run.damage(me1, 5, 'physical', a.foe(1))
    run.applyStatus(me1, 'tst_thorns', { stacks: 2 })
    hit()
    expect(st(me1, 'tst_thorns')).toMatchObject({ stacks: 2, used: 1 })
    expect(triggers(run).at(-1)).toMatchObject({ text: `${me1.name} 的荊棘發動（這一層還能再發動 1 次）。`, data: { charges: 1 } })
    hit()
    expect(st(me1, 'tst_thorns')).not.toHaveProperty('used')
    expect(st(me1, 'tst_thorns')).not.toHaveProperty('stacks')
    expect(triggers(run).at(-1)).toMatchObject({ text: `${me1.name} 的荊棘發動。`, data: { charges: 0 } })
    expect(beatsOf(run, 'status.end').at(-1)).toMatchObject({ data: { status: 'tst_thorns', left: 1 } })
    hit()
    expect(st(me1, 'tst_thorns')).toMatchObject({ used: 1 })
    // 疊上去（stacks_max 3）：這一層發動過的次數留著
    run.applyStatus(me1, 'tst_thorns')
    expect(st(me1, 'tst_thorns')).toMatchObject({ stacks: 2, used: 1 })
    // 還手（charges 1）：發動一次就到期，on_end 做（做的人是給的人）
    run.applyStatus(me1, 'tst_riposte', { by: a.ally(2) })
    run.attack(a.foe(1), me1, { natural: 2 })
    expect(st(me1, 'tst_riposte')).toBeUndefined()
    expect(a.probe.calls.filter((c) => c.source.id === 'tst_riposte').map((c) => c.user)).toEqual(['a1', 'a2'])
  })

  it('「2477」stacks_max 1 的再給一次整筆換新：發動過的次數從頭算', () => {
    const a = world()
    const run = a.run(dice())
    const me1 = a.ally(1)
    run.applyStatus(me1, 'tst_twice')
    run.attack(a.foe(1), me1, { natural: 2 })
    expect(st(me1, 'tst_twice')).toMatchObject({ used: 1 })
    run.applyStatus(me1, 'tst_twice')
    expect(st(me1, 'tst_twice')).not.toHaveProperty('used')
  })
})

// ---- 2478 ----

describe('2478 給的那一刻的數字、statusEffects 的 user、存檔檢查', () => {
  it('「2478」只有帶著自己的效果的狀態記 n（有限數的 tier、grade、spent）；疊層跟著給的人換；more.user 指定做的人', () => {
    const a = world()
    const run = a.run()
    const f = a.foe(1)
    run.applyStatus(f, 'tst_regen', { n: { tier: 2, grade: 1, spent: Number.NaN } })
    expect(st(f, 'tst_regen')!.n).toEqual({ tier: 2, grade: 1 })
    run.applyStatus(f, 'suppressed', { n: { tier: 2 } })
    expect(st(f, 'suppressed')).not.toHaveProperty('n')
    run.applyStatus(f, 'tst_thorns', { by: a.ally(2), n: { tier: 1 } })
    run.applyStatus(f, 'tst_thorns', { by: a.ally(3), n: { tier: 4 } })
    expect(st(f, 'tst_thorns')).toMatchObject({ by: 'a3', stacks: 2, n: { tier: 4 } })
    run.applyStatus(f, 'tst_thorns', { by: a.ally(2) })
    expect(st(f, 'tst_thorns')).not.toHaveProperty('n')
    run.statusEffects(f, { id: 'tst_regen', until: { at: 'battle_end' }, by: 'a1', n: { tier: 5 } }, [{ op: 'tst_probe' }], { user: a.foe(2) })
    expect(a.probe.calls.at(-1)).toMatchObject({ user: 'f2', unit: 'f1', n: { tier: 5 } })
  })

  it('「2478」battleProblems 擋 used 不是 1 以上的整數、n 有不認得的鍵或不是數字', () => {
    const a = world()
    const b = clone(a.battle)
    b.units.f1!.statuses = [
      { id: 'tst_thorns', until: { at: 'battle_end' }, used: 1, n: { tier: 2, spent: 3 } },
      { id: 'tst_twice', until: { at: 'battle_end' }, used: 0 },
      { id: 'tst_regen', until: { at: 'battle_end' }, n: { tier: 'x' } as never },
      { id: 'tst_jolt', until: { at: 'battle_end' }, n: { mp: 1 } as never },
    ]
    expect(battleProblems(b).filter((m) => m.includes('statuses['))).toEqual([
      'units.f1：statuses[1] 的 used 要是 1 以上的整數',
      'units.f1：statuses[2] 的 n 只收 tier、grade、spent（數字）',
      'units.f1：statuses[3] 的 n 只收 tier、grade、spent（數字）',
    ])
  })
})

// ---- 2479 ----

describe('2479 記號的原因句列出狀態名（GDD1-7 (c)）', () => {
  it('「2479」statusSelectorPhrase 與 statusKindBlock：種類照舊；tag:<字> 列出帶著它的狀態；沒有人帶的寫「帶 X 記號的狀態」', () => {
    const a = world({ full: true })
    const c = a.k.content
    expect(statusSelectorPhrase(c, ['control'])).toBe('任何一種控制類的狀態')
    expect(statusSelectorPhrase(c, ['control', 'debuff'])).toBe('任何一種控制或減益類的狀態')
    expect(statusSelectorPhrase(c, ['tag:mind'])).toBe('恍惚或恐懼')
    expect(statusSelectorPhrase(c, ['tag:nope'])).toBe('帶 nope 記號的狀態')
    expect(statusSelectorPhrase(c, ['dot', 'tag:mind'])).toBe('任何一種持續傷害類的狀態或恍惚或恐懼')
    const run = a.run()
    const f = a.foe(1)
    expect(statusKindBlock(run, f, 'control', '敵・保全')).toBe('敵・保全要帶著任何一種控制類的狀態才能用。')
    expect(statusKindBlock(run, f, 'tag:mind', '敵・保全')).toBe('敵・保全要帶著恍惚或恐懼才能用。')
    run.applyStatus(f, 'tst_mind2')
    expect(statusKindBlock(run, f, 'tag:mind', '敵・保全')).toBeNull()
  })
})

// ---- 2480 ----

// 技能的場地（abilities＋combat）：a1 裝著給的反應，生命 46。
const TREE = { id: 'tree', name: '測試路數', tree: '測試樹', category: 'meat', signature: 'sk_root', domains: { meat: 'strong', net: 'none', opinion: 'none' }, resonance: [] as Rec[] }
const ab = (id: string, kind: string, more: Rec = {}): Rec => ({
  id, name: id, path: 'tree', category: 'meat', tier: 1, layer: 'front', kind, cap: 1, xp: 20, cells: 1, after: 'sk_root', text: `${id}。`, net: null, opinion: null, meat: null, ...more,
})
const react = (id: string, trigger: Rec, more: Rec = {}) => ab(id, 'reaction', { use: { ap: 1 }, meat: { trigger, ...more } })
/** statuses 預設是這一檔的假狀態（帶探針效果：要先 probeOps）；只驗格式時給 []。 */
const skillPack = (abilities: Rec[], statuses: Rec[] = STATUSES): ContentPack => ({
  id: 'dd2_skill', content: { battle_status: statuses, path: [TREE], ability: [ab('sk_root', 'passive', { layer: 'signature', after: undefined, name: '根' }), ...abilities] },
} as unknown as ContentPack)
const quiet = { ap: { now: 0, max: 0, regen: 0 } }
function skillField(abilities: Rec[]): Arena {
  const ids = abilities.map((x) => x.id as string)
  return arena(
    duel([one({ actor: 'pc', weapon: 'pistol', armor: 0, ap: { now: 20, max: 20, regen: 3 }, ext: { abilities: { equipped: ids, tiers: { tree: 3 } } } } as never), one({ weapon: 'pistol' }, 2)],
      [foe('minion', { weapons: [testWeapon('pistol', 30)], ...quiet } as never), foe('minion', quiet as never)]),
    [combatFeature, abilitiesFeature], (k: Kernel) => {
      k.content.loadPack(skillPack(abilities))
      probeOps(k)
      readyFeatures(k)
    },
  )
}
const fired = (run: BattleRun, id: string): number => run.beats.filter((b) => b.tag === 'skill' && (b.data as Rec | undefined)?.ability === id).length
const LOAD1 = { do: [{ op: 'load', who: 'self', exact: true, amount: 1 }] }

describe('2480 反應的 hp_below 與 pct（GDD5-4）', () => {
  it('「2480」生命第一次低於上限的 pct% 時觸發一次；記號 hp_below_<pct>；50 和 hp_half 共用 hp_half 的記號', () => {
    const a = skillField([react('sk_b30', { on: 'hp_below', who: 'self', pct: 30 }, LOAD1), react('sk_half', { on: 'hp_half', who: 'self' }, LOAD1), react('sk_b50', { on: 'hp_below', who: 'self' }, LOAD1)])
    const a1 = a.ally(1)
    const poke = () => {
      const run = a.run(dice())
      run.attack(a.foe(1), a1, { natural: 1 })
      return run
    }
    a1.hp!.now = 23
    const r0 = poke()
    expect([fired(r0, 'sk_half'), fired(r0, 'sk_b50'), fired(r0, 'sk_b30')]).toEqual([0, 0, 0])
    a1.hp!.now = 22
    const r1 = poke()
    expect([fired(r1, 'sk_half'), fired(r1, 'sk_b50'), fired(r1, 'sk_b30')]).toEqual([1, 1, 0])
    expect(a1.uses).toMatchObject({ hp_half: 1 })
    expect(a1.uses).not.toHaveProperty('hp_below_50')
    // 46 × 30% = 13.8：14 不算，13 算
    a1.hp!.now = 14
    expect(fired(poke(), 'sk_b30')).toBe(0)
    a1.hp!.now = 13
    const r2 = poke()
    expect([fired(r2, 'sk_half'), fired(r2, 'sk_b50'), fired(r2, 'sk_b30')]).toEqual([0, 0, 1])
    expect(a1.uses).toMatchObject({ hp_below_30: 1 })
    expect(fired(poke(), 'sk_b30')).toBe(0)
  })

  it('「2480」一下子跨過好幾個門檻：大的門檻先觸發', () => {
    const a = skillField([react('sk_b30', { on: 'hp_below', who: 'self', pct: 30 }, LOAD1), react('sk_half', { on: 'hp_half', who: 'self' }, LOAD1)])
    a.ally(1).hp!.now = 5
    const run = a.run(dice())
    run.attack(a.foe(1), a.ally(1), { natural: 1 })
    const order = run.beats.filter((b) => b.tag === 'skill').map((b) => (b.data as Rec).ability)
    expect(order).toEqual(['sk_half', 'sk_b30'])
  })

  it('「2480」格式：pct 只有 hp_below 用、1～99 的整數；hp_below 的 who 是 self、near', () => {
    const load = (trigger: Rec) => () => makeGame({ features: [combatFeature, abilitiesFeature], content: [skillPack([react('sk_x', trigger, LOAD1)], TEST_STATUSES)] })
    expect(load({ on: 'hp_below', who: 'near', pct: 25 })).not.toThrow()
    expect(load({ on: 'hp_below', who: 'self' })).not.toThrow()
    expect(load({ on: 'hp_half', who: 'self', pct: 30 })).toThrow(/pct 只有 hp_below 用/)
    for (const pct of [0, 100, 1.5]) expect(load({ on: 'hp_below', who: 'self', pct }), String(pct)).toThrow(/pct 要是 1～99 的整數/)
    expect(load({ on: 'hp_below', who: 'ally' })).toThrow(/ally/)
  })
})

// ---- 2481 ----

describe('2481 欄位表與匯出', { tags: ['code'] }, () => {
  const read = (path: string): Rec => JSON.parse(readFileSync(fileURLToPath(new URL(`../../data/schemas/${path}`, import.meta.url)), 'utf8'))
  it('「2481」battle_status 的四個新欄位；ability 的 trigger 有 hp_below 與 pct；abilities 匯出 cooldownOf', () => {
    const bs = read('battle_status.json')
    for (const key of ['on_turn_start', 'on_attacked', 'on_hit_taken']) {
      expect(bs.properties[key], key).toMatchObject({ $ref: 'cpp:effects', minItems: 1, 'x-cpp': { dialect: 'battle' } })
    }
    expect(bs.properties.charges).toMatchObject({ type: 'integer', minimum: 1, maximum: 9 })
    const trig = JSON.stringify(read('ability.json'))
    expect(trig).toContain('"hp_below"')
    expect(trig).toContain('"pct":{"type":"integer","minimum":1,"maximum":99')
    expect(cooldownOf({ uses: { 'cd:sk_a': 2, 'cd_skip:sk_a': 1 } }, 'sk_a')).toEqual({ left: 2, skip: true })
    expect(cooldownOf({ uses: {} }, 'sk_a')).toBeNull()
  })
})
