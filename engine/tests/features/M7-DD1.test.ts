// 驗收測試：dev/work/M7-DD1.md（不變式 2454～2469；dev/adr/0048）。
// 戰鬥狀態的層數（stacks_max、per_stack）、疊滿換成另一種（on_max）、自然到期的效果（on_end，run.expireStatus、run.statusEffects）、
// 相反的狀態（opposite）、預設的豁免（save）、給條件讀的記號（tags，選擇子 tag:<字>）、免疫（單位標籤 immune:<id 或選擇子>）、
// 效果 status 的 stacks、turn_start、save: false 與 unstatus 的 stacks；ready 的檢查；存檔檢查；資料的流血與燃燒疊 3 層。
// 內容一律是測試自帶的最小假資料（2468 除外：讀 engine/data 的 battle_statuses.json 與欄位表）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { BattleEffectCtx, BattleRun, BattleStatus, BattleUnit, ContentPack, Kernel } from '../../src'
import {
  DEFAULT_STATUSES, IMMUNE_PREFIX, STATUS_EFFECT_DEPTH, STATUS_STACKS_MAX, STATUS_TAG_PREFIX, advance, beginTurn, clone, createKernel, perStackOf, readyFeatures,
  stackMult, statusIs, statusMatches, statusRuleOf, statusSelectorName, statusSelectorProblem, statusTurnStart, unitStatusesOf,
} from '../../src'
import { battleProblems } from '../../src/core/state/coreChanges'
import { statusKindBlock } from '../../src/features/abilities/conditions'
import { combatFeature } from '../../src/features/combat'
import { TEST_COMBAT } from '../../src/testkit'
import realStatuses from '../../data/rules/battle_statuses.json'
import type { Arena } from '../helpers/battle'
import { TEST_STATUSES, arena, duel, foe, one } from '../helpers/battle'

type Rec = Record<string, any>

// ---- 假資料 ----

const S = (id: string, name: string, more: Rec = {}): Rec => ({ id, name, desc: `${name}。`, until: 'battle_end', kind: 'debuff', ...more })
const STATUSES: Rec[] = [
  ...TEST_STATUSES,
  S('tst_cut', '割傷', { turn_start: { hp: -2 }, kind: 'wound', stacks_max: 3, cleansed_by: ['first_aid'] }),
  S('tst_burn', '灼燒', { turn_start: { hp_dice: 1 }, until: 'own_turn_start', turns: 2, stacks_max: 3 }),
  S('tst_static', '靜電', { turn_start: { load: 1, ap: -1 }, stacks_max: 3 }),
  S('tst_weak', '虛弱', { mods: { hit: -1 }, stacks_max: 3 }),
  S('tst_flat', '沉重', { mods: { hit: -1 }, stacks_max: 3, per_stack: false }),
  S('tst_daze', '恍惚', { mods: { hit: -1 }, until: 'own_turn_end', turns: 2, stacks_max: 3, on_max: 'lose_turn', tags: ['mind'], on_end: [{ op: 'status', status: 'tst_steeled' }] }),
  S('tst_guard', '格擋', { mods: { hp_taken_pct: -50 }, until: 'next_hit_taken', kind: 'buff', stacks_max: 3, per_stack: false, opposite: 'tst_vuln' }),
  S('tst_vuln', '易傷', { mods: { hp_taken_pct: 50 }, until: 'next_hit_taken', stacks_max: 3, per_stack: false }),
  S('tst_charge', '蓄勢', { mods: { hit: 2 }, until: 'next_attack', kind: 'buff', stacks_max: 3, per_stack: false }),
  S('tst_ward', '護符', { until: 'next_overload', kind: 'buff', stacks_max: 2 }),
  S('tst_hold', '定身', { lose_turn: true, kind: 'control', stacks_max: 2 }),
  S('tst_stun', '重擊暈眩', { lose_turn: true, until: 'own_turn_start', turns: 1, kind: 'control', on_end: [{ op: 'status', status: 'tst_steeled' }] }),
  S('tst_steeled', '回神', { until: 'own_turn_end', turns: 1, kind: 'buff' }),
  S('tst_regrow', '回春', { until: 'own_turn_start', turns: 1, kind: 'buff', on_end: [{ op: 'heal', amount: 5 }] }),
  S('tst_spread', '擴散', { until: 'own_turn_end', turns: 1, on_end: [{ op: 'status', status: 'tst_tail', who: 'foes' }] }),
  S('tst_tail', '餘波', { until: 'source_turn_end', turns: 1 }),
  S('tst_mark2', '盯梢', { until: 'source_turn_start', turns: 1, kind: 'mark', on_end: [{ op: 'status', status: 'tst_steeled' }] }),
  S('tst_stack_end', '連擊預備', { until: 'next_attack', kind: 'buff', stacks_max: 2, on_end: [{ op: 'tst_probe' }] }),
  S('tst_probe_end', '探針', { until: 'own_turn_start', turns: 1, on_end: [{ op: 'tst_probe' }] }),
  S('tst_fear', '恐懼', { mods: { hit: -2 }, until: 'own_turn_end', turns: 1, save: { attr: 'resolve', dc: 15 }, tags: ['mind'] }),
  S('tst_charm', '魅惑', { until: 'own_turn_end', turns: 1, kind: 'control', save: { attr: 'resolve', skill: 'composure', dc: 12, tags: ['persuade'] } }),
]
const PACK = { id: 'dd1_test', content: { battle_status: STATUSES } } as unknown as ContentPack

/** 探針效果：tst_probe 記下每一次的來源、做的人、落在誰身上；tst_recurse 一層套一層呼叫 run.statusEffects。 */
interface Probe { calls: Rec[]; depth: number }
function probeOps(k: Kernel): Probe {
  const p: Probe = { calls: [], depth: 0 }
  k.battle.effect('tst_probe', 'dd1_test', (ctx: BattleEffectCtx) => {
    p.calls.push({ source: { ...ctx.source }, user: ctx.user.id, unit: ctx.unit?.id, ...(ctx.attacker ? { attacker: ctx.attacker.id } : {}) })
  })
  k.battle.effect('tst_recurse', 'dd1_test', (ctx: BattleEffectCtx) => {
    p.depth += 1
    ctx.run.statusEffects(ctx.unit!, { id: 'tst_steeled', until: { at: 'battle_end' } }, [{ op: 'tst_recurse' }])
  })
  return p
}

const me = (o: Rec = {}, i = 1) => one({ armor: 0, ...o } as never, i)
const them = (o: Rec = {}, rank: 'minion' | 'elite' | 'boss' = 'minion') =>
  foe(rank, { armor: 0, evade: 10, hp: { now: 100, max: 100 }, load: { now: 0, max: 20 }, dmgMult: { hp: 1, load: 1 }, ...o } as never)

/** 核心的場地（TEST_COMBAT；沒有 status、heal 這些效果）；full 換成 combat（效果與 ready）。 */
function world(o: { allies?: unknown[]; foes?: unknown[]; full?: boolean; prepare?: (k: Kernel) => void } = {}): Arena & { probe: Probe } {
  let p!: Probe
  const a = arena(duel(o.allies ?? [me(), me({}, 2)], o.foes ?? [them(), them()]), o.full ? [combatFeature] : [TEST_COMBAT], (k) => {
    k.content.loadPack(PACK)
    p = probeOps(k)
    o.prepare?.(k)
    if (o.full) readyFeatures(k)
  })
  return Object.assign(a, { probe: p })
}
const dice = (...v: number[]): number[] => [...v, ...Array(200).fill(3)]
const ids = (u: BattleUnit): string[] => u.statuses.map((s) => s.id)
const st = (u: BattleUnit, id: string): BattleStatus | undefined => u.statuses.find((s) => s.id === id)
const last = (run: BattleRun) => run.beats.at(-1)!
const beatsOf = (run: BattleRun, tag: string) => run.beats.filter((b) => b.tag === tag)
const rolls = (run: BattleRun) => run.beats.filter((b) => b.roll)
const SRC = { kind: 'ability', id: 'sk_x', name: '測試技能' } as const
const give = (run: BattleRun, user: string, target: string, e: Rec, tier = 1): void => {
  run.effects([e], { user: run.unit(user), target: { unit: target }, source: SRC, n: { tier } })
}
const validate = (entry: Rec): string[] => createKernel([TEST_COMBAT]).content.validate('battle_status', [entry]).map((m) => m.replace(`battle_status/${String(entry.id)}：`, ''))

// ---- 2454 ----

describe('2454 battle_status 的新欄位', () => {
  it('「2454」格式：stacks_max、per_stack、on_max、on_end、opposite、save、tags', () => {
    const base = S('x', '某', {})
    expect(validate({ ...base, stacks_max: 3, per_stack: false, on_max: 'lose_turn', on_end: [{ op: 'heal', amount: 1 }], opposite: 'y', save: { attr: 'resolve', skill: 'composure', dc: 12, tags: ['mind'] }, tags: ['mind', 'move_2'] })).toEqual([])
    expect(STATUS_STACKS_MAX).toBe(9)
    for (const v of [0, 10, 1.5, '2']) expect(validate({ ...base, stacks_max: v }), String(v)).toEqual(['stacks_max 要是 1～9 的整數（最多疊幾層）'])
    expect(validate({ ...base, per_stack: 'yes' })).toEqual(['per_stack 要是布林值'])
    expect(validate({ ...base, on_max: 'lose_turn' })).toEqual(['on_max 要和 stacks_max 2 以上一起寫（疊滿才換）'])
    expect(validate({ ...base, stacks_max: 1, on_max: 'lose_turn' })).toEqual(['on_max 要和 stacks_max 2 以上一起寫（疊滿才換）'])
    expect(validate({ ...base, stacks_max: 2, on_max: 'x' })).toEqual(['on_max 不能是自己'])
    for (const v of [[], [{ amount: 1 }], 'heal']) expect(validate({ ...base, on_end: v })).toEqual(['on_end 要是效果的陣列（每一筆 { op, ... }，至少一筆）'])
    expect(validate({ ...base, opposite: 'x' })).toEqual(['opposite 不能是自己'])
    expect(validate({ ...base, save: { attr: 'luck', dc: 0, more: 1 } })).toEqual(['save.more：不認得的鍵（可以寫：attr、skill、dc、tags）', 'save.attr 要是 body、reflex、tech、intellect、resolve、charm 的其中一個', 'save.dc 要是 1～40 的整數'])
    expect(validate({ ...base, save: { attr: 'body' } })).toEqual(['save.dc 要是 1～40 的整數'])
    expect(validate({ ...base, tags: ['Bad', 'dot', 'ok', 'ok'] })).toEqual(['tags：「Bad」要是小寫英文開頭的字（小寫英文、數字、底線）', 'tags：「dot」是狀態的種類，不能當記號', 'tags 有重複的字'])
  })

  it('「2454」statusRuleOf 照抄；stacks_max 1 等於沒寫；核心預設與舊的狀態不帶新欄位', () => {
    const a = world()
    expect(statusRuleOf(a.k.content, 'tst_daze')).toMatchObject({ stacksMax: 3, onMax: 'lose_turn', tags: ['mind'], onEnd: [{ op: 'status', status: 'tst_steeled' }] })
    expect(statusRuleOf(a.k.content, 'tst_guard')).toMatchObject({ stacksMax: 3, perStack: false, opposite: 'tst_vuln' })
    expect(statusRuleOf(a.k.content, 'tst_fear')!.save).toEqual({ attr: 'resolve', dc: 15 })
    const k = createKernel([TEST_COMBAT])
    k.content.load('battle_status', [S('one_layer', '一層', { stacks_max: 1 })])
    expect(statusRuleOf(k.content, 'one_layer')).not.toHaveProperty('stacksMax')
    // M7-DD4：核心預設多了感載的持續傷害 load_dot（最多疊 3 層，AR2）；其餘預設照舊不帶新欄位
    for (const r of Object.values(DEFAULT_STATUSES)) for (const key of ['stacksMax', 'perStack', 'onMax', 'onEnd', 'opposite', 'save', 'tags']) {
      if (r.id === 'load_dot' && key === 'stacksMax') expect(r.stacksMax).toBe(3)
      else expect(r, `${r.id}.${key}`).not.toHaveProperty(key)
    }
    expect(statusRuleOf(a.k.content, 'suppressed')).not.toHaveProperty('stacksMax')
    expect(perStackOf(statusRuleOf(a.k.content, 'tst_weak')!)).toBe(true)
    expect(perStackOf(statusRuleOf(a.k.content, 'tst_flat')!)).toBe(false)
    expect(perStackOf(statusRuleOf(a.k.content, 'suppressed')!)).toBe(false)
  })
})

// ---- 2455 ----

describe('2455 ready 的檢查', () => {
  const BAD = { id: 'dd1_bad', content: { battle_status: [
    S('tst_bad_end', '壞到期', { on_end: [{ op: 'nope' }] }),
    S('tst_bad_who', '壞落點', { on_end: [{ op: 'heal', amount: 1, who: 'attacker' }] }),
    S('tst_bad_max', '壞疊滿', { stacks_max: 2, on_max: 'zz' }),
    S('tst_bad_opp', '壞相反', { opposite: 'zz' }),
    S('tst_ok', '好', { stacks_max: 2, on_max: 'lose_turn', opposite: 'flash', on_end: [{ op: 'heal', amount: 1 }] }),
  ] } } as unknown as ContentPack

  it('「2455」on_end 的效果、who 不寫 attacker／victim、on_max 與 opposite 指的狀態（核心預設的 lose_turn、flash 也算）', () => {
    const k = createKernel([combatFeature])
    k.content.loadPack(BAD)
    expect(readyFeatures(k, { collect: true }).map((p) => p.msg)).toEqual([
      'battle_status/tst_bad_end：on_end：不認得的效果 nope（還沒有功能註冊它；第 1 筆）',
      'battle_status/tst_bad_who：on_end 第 1 筆：到期的時候沒有攻擊的人與被打的人（who 不能寫 attacker）',
      'battle_status/tst_bad_max：on_max 寫的 zz 不是戰鬥狀態',
      'battle_status/tst_bad_opp：opposite 寫的 zz 不是戰鬥狀態',
    ])
    const k2 = createKernel([combatFeature])
    k2.content.loadPack(BAD)
    expect(() => readyFeatures(k2)).toThrow(/tst_bad_end/)
    // 合格的包沒有問題
    expect(() => world({ full: true })).not.toThrow()
  })
})

// ---- 2456 ----

describe('2456 疊上去', () => {
  it('「2456」stacks_max 1 照舊整筆換新；大於 1 的加層、夾上限、只有 2 以上寫 stacks、那一拍帶層數', () => {
    const a = world()
    const run = a.run()
    const f = a.foe(1)
    run.applyStatus(f, 'suppressed', { by: a.ally(1), data: { hit: -3 }, stacks: 3 })
    run.applyStatus(f, 'suppressed', { by: a.ally(1), data: { hit: -1 } })
    expect(f.statuses).toEqual([{ id: 'suppressed', until: { at: 'turn_end', of: 'f1', turns: 1 }, by: 'a1', data: { hit: -1 } }])
    // 0ky-B：場上兩個同名的保全開打時編號，f1 是「保全 甲」
    expect(last(run)).toMatchObject({ text: '敵・保全 甲：壓制。', tag: 'status', data: { target: 'f1', status: 'suppressed', by: 'a1' } })
    expect(last(run).data).not.toHaveProperty('stacks')
    expect(run.applyStatus(f, 'tst_weak', { by: a.ally(1) })).toBe(true)
    expect(st(f, 'tst_weak')).not.toHaveProperty('stacks')
    expect(last(run)).toMatchObject({ text: '敵・保全 甲：虛弱（1 層）。', data: { target: 'f1', status: 'tst_weak', by: 'a1', stacks: 1 } })
    run.applyStatus(f, 'tst_weak', { by: a.ally(2) })
    expect(st(f, 'tst_weak')).toMatchObject({ stacks: 2, by: 'a2' })
    expect(last(run).text).toBe('敵・保全 甲：虛弱（2 層）。')
    run.applyStatus(f, 'tst_weak', { stacks: 5 })
    expect(st(f, 'tst_weak')!.stacks).toBe(3)
    expect(st(f, 'tst_weak')).not.toHaveProperty('by')
    // 給 0、NaN 層當 1 層
    run.applyStatus(f, 'tst_flat', { stacks: 0 })
    run.applyStatus(f, 'tst_flat', { stacks: Number.NaN })
    expect(st(f, 'tst_flat')!.stacks).toBe(2)
    // 再得一次排到最後
    expect(ids(f)).toEqual(['suppressed', 'tst_weak', 'tst_flat'])
    run.applyStatus(f, 'tst_weak')
    expect(ids(f)).toEqual(['suppressed', 'tst_flat', 'tst_weak'])
  })

  it('「2456」重算時間；data 與 turnStart 逐鍵留絕對值大的（stacks_max 1 的照舊換新）', () => {
    const a = world()
    const run = a.run()
    const f = a.foe(1)
    run.applyStatus(f, 'tst_burn')
    st(f, 'tst_burn')!.until = { at: 'turn_start', of: 'f1', turns: 1 }
    run.applyStatus(f, 'tst_burn')
    expect(st(f, 'tst_burn')).toEqual({ id: 'tst_burn', until: { at: 'turn_start', of: 'f1', turns: 2 }, stacks: 2 })
    run.applyStatus(f, 'tst_weak', { data: { hit: -3 }, turnStart: { hp: -1 } })
    run.applyStatus(f, 'tst_weak', { data: { hit: -1, evade: 2 }, turnStart: { hp: -4, ap: -1 } })
    expect(st(f, 'tst_weak')).toMatchObject({ stacks: 2, data: { hit: -3, evade: 2 }, turnStart: { hp: -4, ap: -1 } })
    run.applyStatus(f, 'tst_weak', { data: { hit: -4 } })
    expect(st(f, 'tst_weak')!.data).toEqual({ hit: -4, evade: 2 })
  })
})

// ---- 2457 ----

describe('2457 照層數乘', () => {
  it('「2457」statusMod：照層數乘的乘層數，per_stack: false 的不乘；data 蓋掉之後再乘', () => {
    const a = world()
    const run = a.run()
    const f = a.foe(1)
    run.applyStatus(f, 'tst_weak', { stacks: 3 })
    run.applyStatus(f, 'tst_flat', { stacks: 3 })
    expect(run.mods('hit', f).map((p) => p.value)).toEqual([-3, -1])
    run.applyStatus(a.foe(2), 'tst_weak', { stacks: 2, data: { hit: -2 } })
    expect(run.mods('hit', a.foe(2)).map((p) => p.value)).toEqual([-4])
    expect(stackMult(statusRuleOf(a.k.content, 'tst_flat'), { stacks: 3 })).toBe(1)
    expect(stackMult(undefined, { stacks: 3 })).toBe(1)
  })

  it('「2457」回合開始：生命、骰子顆數、行動點、感載都乘層數；兩層以上的那一拍帶層數；一層的照舊', () => {
    const a = world({ foes: [them({ ap: { now: 5, max: 6, regen: 0 } }), them()] })
    const run = a.run(dice(1, 2, 3, 4, 5, 6))
    const f = a.foe(1)
    run.applyStatus(f, 'tst_cut', { stacks: 2 })
    run.applyStatus(f, 'tst_burn', { stacks: 3 })
    run.applyStatus(f, 'tst_static', { stacks: 3 })
    beginTurn(run, f)
    // 割傷 −4、灼燒 3 顆（1＋2＋3）
    expect(f.hp!.now).toBe(100 - 4 - 6)
    expect(f.ap.now).toBe(2)
    expect(f.load!.now).toBe(3)
    const dmg = beatsOf(run, 'damage')
    // 0ky-B：場上兩個同名的保全開打時編號，f1 是「保全 甲」
    expect(dmg[0]).toMatchObject({ text: '敵・保全 甲 割傷（2 層）：生命 -4。', data: { target: 'f1', amount: 4, status: 'tst_cut', left: 96, stacks: 2 } })
    expect(dmg[1]).toMatchObject({ data: { amount: 6, status: 'tst_burn', stacks: 3 } })
    const b = world()
    const r2 = b.run()
    r2.applyStatus(b.foe(1), 'tst_cut')
    beginTurn(r2, b.foe(1))
    const one1 = beatsOf(r2, 'damage')[0]!
    expect(one1.text).toBe('敵・保全 甲 割傷：生命 -2。')
    expect(one1.data).not.toHaveProperty('stacks')
  })

  it('「2457」這一筆自己的 turnStart 逐鍵蓋掉資料的；statusTurnStart', () => {
    const a = world()
    const run = a.run(dice(6, 6))
    const f = a.foe(1)
    run.applyStatus(f, 'tst_cut', { turnStart: { hp: -5 } })
    run.applyStatus(f, 'tst_burn', { turnStart: { hpDice: 2 } })
    beginTurn(run, f)
    expect(f.hp!.now).toBe(100 - 5 - 12)
    const rule = statusRuleOf(a.k.content, 'tst_static')!
    expect(statusTurnStart(rule, { turnStart: { ap: -3 } })).toEqual({ load: 1, ap: -3 })
    expect(statusTurnStart(rule, {})).toBe(rule.turnStart)
    expect(statusTurnStart(undefined, {})).toBeUndefined()
  })
})

// ---- 2458 ----

describe('2458 疊滿換成另一種', () => {
  it('「2458」疊到上限：記一拍「疊滿了」、拿掉自己、給 on_max 一層（給的人照舊）、不做 on_end；回傳 true', () => {
    const a = world({ full: true })
    const run = a.run()
    const f = a.foe(1)
    run.applyStatus(f, 'tst_daze', { by: a.ally(1) })
    expect(run.applyStatus(f, 'tst_daze', { by: a.ally(1), stacks: 2 })).toBe(true)
    expect(ids(f)).toEqual(['lose_turn'])
    expect(st(f, 'lose_turn')).toMatchObject({ by: 'a1' })
    const full = run.beats.find((b) => (b.data as Rec | undefined)?.full)!
    // 0ky-B：場上兩個同名的保全開打時編號，f1 是「保全 甲」
    expect(full).toMatchObject({ text: '敵・保全 甲 的恍惚疊滿了（3 層）。', tag: 'status', data: { target: 'f1', status: 'tst_daze', stacks: 3, full: true, to: 'lose_turn', by: 'a1' } })
    expect(ids(a.ally(1))).toEqual([])
  })

  it('「2458」換成的狀態照一般的規則：首領的控制保護、免疫擋下時原本的照樣拿掉', () => {
    const a = world({ foes: [them({ uses: { control_immune: 1 } }, 'boss'), them({ tags: ['immune:lose_turn'] })] })
    const run = a.run()
    run.applyStatus(a.foe(1), 'tst_daze', { stacks: 3 })
    expect(ids(a.foe(1))).toEqual([])
    expect(last(run).text).toBe('敵・課長 剛被控制過，這一次沒有用。')
    expect(run.applyStatus(a.foe(2), 'tst_daze', { stacks: 3 })).toBe(true)
    expect(ids(a.foe(2))).toEqual([])
    expect(last(run)).toMatchObject({ text: '敵・保全 不吃失去回合。', data: { blocked: true, immune: 'immune:lose_turn' } })
  })
})

// ---- 2459 ----

describe('2459 只拿掉幾層', () => {
  it('「2459」removeStatus 的 layers：少了 N 層（剩 M 層）、拿到 1 層不寫 stacks、拿光就結束；0 層不做；沒給整個拿掉', () => {
    const a = world()
    const run = a.run()
    const f = a.foe(1)
    run.applyStatus(f, 'tst_weak', { stacks: 3 })
    expect(run.removeStatus(f, 'tst_weak', false, 1)).toBe(true)
    expect(st(f, 'tst_weak')!.stacks).toBe(2)
    // 0ky-B：場上兩個同名的保全開打時編號，f1 是「保全 甲」
    expect(last(run)).toMatchObject({ text: '敵・保全 甲 的虛弱少了 1 層（剩 2 層）。', tag: 'status.end', data: { target: 'f1', status: 'tst_weak', left: 2 } })
    run.removeStatus(f, 'tst_weak', false, 1)
    expect(st(f, 'tst_weak')).not.toHaveProperty('stacks')
    expect(run.removeStatus(f, 'tst_weak', false, 0)).toBe(false)
    expect(run.removeStatus(f, 'tst_weak', false, 5)).toBe(true)
    expect(last(run)).toMatchObject({ text: '敵・保全 甲 的虛弱結束了。', tag: 'status.end' })
    run.applyStatus(f, 'tst_weak', { stacks: 3 })
    run.removeStatus(f, 'tst_weak')
    expect(ids(f)).toEqual([])
    // cleanse 整個解掉
    run.applyStatus(f, 'tst_cut', { stacks: 3 })
    expect(run.cleanse(f, 'first_aid')).toEqual(['tst_cut'])
    expect(ids(f)).toEqual([])
  })

  it('「2459」效果 unstatus 的 stacks：每一個對到的狀態拿掉幾層', () => {
    const a = world({ full: true })
    const run = a.run()
    const f = a.foe(1)
    run.applyStatus(f, 'tst_weak', { stacks: 3 })
    give(run, 'a1', 'f1', { op: 'unstatus', status: 'tst_weak', stacks: 1 })
    expect(st(f, 'tst_weak')!.stacks).toBe(2)
    run.applyStatus(f, 'tst_flat', { stacks: 3 })
    run.applyStatus(f, 'suppressed')
    give(run, 'a1', 'f1', { op: 'unstatus', kinds: ['debuff'], stacks: 1, count: 9 })
    expect(f.statuses.map((s) => [s.id, s.stacks ?? 1])).toEqual([['tst_weak', 1], ['tst_flat', 2]])
  })
})

// ---- 2460 ----

describe('2460 用掉一層、時間到整個結束', () => {
  it('「2460」下一次攻擊、下一次受傷、下一次過載各用掉一層', () => {
    const a = world()
    const run = a.run()
    const me1 = a.ally(1)
    const f = a.foe(1)
    run.applyStatus(me1, 'tst_charge', { stacks: 2 })
    expect(run.mods('hit', me1).find((p) => p.source === 'status')!.value).toBe(2)
    run.attack(me1, f)
    expect(st(me1, 'tst_charge')).not.toHaveProperty('stacks')
    expect(run.beats.some((b) => b.text === '你 的蓄勢少了 1 層（剩 1 層）。')).toBe(true)
    run.attack(me1, f)
    expect(st(me1, 'tst_charge')).toBeUndefined()
    run.applyStatus(f, 'tst_guard', { stacks: 2 })
    expect(run.damage(f, 10, 'physical', me1).dealt).toBe(5)
    expect(st(f, 'tst_guard')).toBeDefined()
    expect(run.damage(f, 10, 'physical', me1).dealt).toBe(5)
    expect(st(f, 'tst_guard')).toBeUndefined()
    run.applyStatus(me1, 'tst_ward', { stacks: 2 })
    me1.load!.now = me1.load!.max
    run.overload(me1)
    expect(st(me1, 'tst_ward')).toBeDefined()
    expect(st(me1, 'tst_ward')).not.toHaveProperty('stacks')
  })

  it('「2460」失去回合的狀態一個回合用掉一層；時間到（回合數數完）整個結束', () => {
    const a = world()
    const run = a.run(dice(1, 1, 1, 2, 2, 2))
    const f = a.foe(1)
    run.applyStatus(f, 'tst_hold', { stacks: 2 })
    expect(beginTurn(run, f)).toBe(false)
    expect(st(f, 'tst_hold')).toBeDefined()
    expect(beginTurn(run, f)).toBe(false)
    expect(st(f, 'tst_hold')).toBeUndefined()
    expect(beginTurn(run, f)).toBe(true)
    const g = a.foe(2)
    run.applyStatus(g, 'tst_burn', { stacks: 3 })
    beginTurn(run, g)
    expect(g.hp!.now).toBe(97)
    expect(st(g, 'tst_burn')!.stacks).toBe(3)
    beginTurn(run, g)
    expect(g.hp!.now).toBe(91)
    expect(st(g, 'tst_burn')).toBeUndefined()
  })
})

// ---- 2461 ----

describe('2461 自然到期的 on_end', () => {
  it('「2461」時間到：做的人是給的人（不在了是帶著的人），落在帶著的人身上', () => {
    const a = world({ full: true })
    const run = a.run()
    const me1 = a.ally(1)
    run.applyStatus(me1, 'tst_stun', { by: a.foe(1) })
    expect(beginTurn(run, me1)).toBe(false)
    expect(st(me1, 'tst_steeled')).toMatchObject({ by: 'f1' })
    const b = world({ full: true })
    const r2 = b.run()
    r2.applyStatus(b.ally(1), 'tst_stun', { by: b.foe(1) })
    b.foe(1).out = 'down'
    beginTurn(r2, b.ally(1))
    expect(st(b.ally(1), 'tst_steeled')).toMatchObject({ by: 'a1' })
    // 回春：到期時回 5（給的人是 a2）
    const c = world({ full: true })
    const r3 = c.run()
    c.ally(1).hp!.now -= 10
    r3.applyStatus(c.ally(1), 'tst_regrow', { by: c.ally(2) })
    beginTurn(r3, c.ally(1))
    expect(beatsOf(r3, 'heal').at(-1)).toMatchObject({ data: { target: 'a1', amount: 5, by: 'a2' } })
  })

  it('「2461」解除、抵掉、疊滿換掉、給的人離場提早結束的不做；帶著的人退出或戰鬥分出結果之後不做；用掉最後一層才做', () => {
    const a = world({ full: true })
    const run = a.run()
    const me1 = a.ally(1)
    run.applyStatus(me1, 'tst_stun', { by: a.foe(1) })
    run.removeStatus(me1, 'tst_stun')
    run.applyStatus(me1, 'tst_mark2', { by: a.foe(1) })
    run.setOut(a.foe(1), 'down')
    expect(st(me1, 'tst_mark2')).toBeUndefined()
    expect(st(me1, 'tst_steeled')).toBeUndefined()
    run.applyStatus(me1, 'tst_probe_end')
    me1.out = 'down'
    expect(run.expireStatus(me1, 'tst_probe_end')).toBe(true)
    delete me1.out
    run.applyStatus(me1, 'tst_probe_end')
    a.battle.result = { outcome: 'win' } as never
    run.expireStatus(me1, 'tst_probe_end')
    delete a.battle.result
    expect(a.probe.calls).toEqual([])
    run.applyStatus(me1, 'tst_stack_end', { stacks: 2 })
    run.attack(me1, a.foe(2))
    expect(a.probe.calls).toEqual([])
    run.attack(me1, a.foe(2))
    expect(a.probe.calls).toEqual([{ source: { kind: 'status', id: 'tst_stack_end', name: '連擊預備' }, user: 'a1', unit: 'a1' }])
  })

  it('「2461」同一次數完再到期：on_end 新給的狀態不會在同一次被數到', () => {
    const a = world({ full: true })
    const run = a.run()
    a.battle.order = ['a1', 'f1', 'a2', 'f2']
    a.battle.turn = 0
    run.applyStatus(a.ally(1), 'tst_spread')
    advance(run)
    expect(st(a.foe(1), 'tst_tail')).toMatchObject({ by: 'a1', until: { at: 'turn_end', of: 'a1', turns: 1 } })
    expect(st(a.foe(2), 'tst_tail')).toBeDefined()
  })
})

// ---- 2462 ----

describe('2462 免疫', () => {
  it('「2462」immune:<id>、immune:<種類>、immune:dot（含這一筆自己的 turnStart）、immune:tag:<字>；quiet 也記那一拍', () => {
    const a = world({ foes: [them({ tags: ['immune:suppressed', 'immune:tag:mind'] }), them({ tags: ['immune:control', 'immune:dot'] })] })
    const run = a.run()
    const [f, g] = [a.foe(1), a.foe(2)]
    expect(run.applyStatus(f, 'suppressed', { by: a.ally(1) })).toBe(false)
    // 0ky-B：場上兩個同名的保全開打時編號，f1 是「保全 甲」
    expect(last(run)).toMatchObject({ text: '敵・保全 甲 不吃壓制。', tag: 'status', data: { target: 'f1', status: 'suppressed', blocked: true, immune: 'immune:suppressed', by: 'a1' } })
    expect(run.applyStatus(f, 'tst_daze', { quiet: true })).toBe(false)
    expect(last(run).text).toBe('敵・保全 甲 不吃恍惚。')
    expect(run.applyStatus(f, 'tst_weak')).toBe(true)
    expect(run.applyStatus(g, 'frozen')).toBe(false)
    expect(run.applyStatus(g, 'tst_cut')).toBe(false)
    expect(run.applyStatus(g, 'tst_weak', { turnStart: { hp: -1 } })).toBe(false)
    expect(run.applyStatus(g, 'suppressed')).toBe(true)
    expect(IMMUNE_PREFIX).toBe('immune:')
  })

  it('「2462」force 不看免疫（過載的失去回合）', () => {
    const a = world({ allies: [me({ tags: ['immune:lose_turn', 'immune:control'] }), me({}, 2)] })
    const run = a.run()
    const me1 = a.ally(1)
    me1.load!.now = me1.load!.max
    run.overload(me1)
    expect(ids(me1)).toContain('lose_turn')
    expect(run.applyStatus(me1, 'tst_hold', { force: true })).toBe(true)
  })
})

// ---- 2463 ----

describe('2463 相反的狀態', () => {
  it('「2463」一層抵一層（兩邊寫一邊就夠）；抵完沒剩就沒上身；抵完有剩給剩下的；force 不抵', () => {
    const a = world()
    const run = a.run()
    const f = a.foe(1)
    run.applyStatus(f, 'tst_vuln', { stacks: 2 })
    expect(run.applyStatus(f, 'tst_guard')).toBe(false)
    expect(st(f, 'tst_vuln')).not.toHaveProperty('stacks')
    expect(st(f, 'tst_guard')).toBeUndefined()
    // 0ky-B：場上兩個同名的保全開打時編號，f1 是「保全 甲」
    expect(last(run)).toMatchObject({ text: '敵・保全 甲 的易傷被格擋抵掉了 1 層（剩 1 層）。', tag: 'status.end', data: { target: 'f1', status: 'tst_vuln', left: 1, cancel: 'tst_guard', stacks: 1 } })
    expect(run.applyStatus(f, 'tst_guard', { stacks: 3 })).toBe(true)
    expect(f.statuses).toMatchObject([{ id: 'tst_guard', stacks: 2 }])
    expect(run.beats.at(-2)).toMatchObject({ text: '敵・保全 甲 的易傷被格擋抵掉了。', data: { left: 0 } })
    // 反過來：易傷沒寫 opposite，照樣抵格擋
    expect(run.applyStatus(f, 'tst_vuln')).toBe(false)
    expect(st(f, 'tst_guard')).not.toHaveProperty('stacks')
    expect(run.applyStatus(f, 'tst_vuln', { force: true })).toBe(true)
    expect(ids(f)).toEqual(['tst_guard', 'tst_vuln'])
  })
})

// ---- 2464 ----

describe('2464 預設的豁免', () => {
  const world2 = (prepare?: (k: Kernel) => void) => world({ full: true, prepare })

  it('「2464」效果 status 沒寫 save 用資料的；save: false 不擲；寫了物件照它擲；功能直接呼叫的不擲', () => {
    const a = world2()
    let run = a.run(dice(20))
    give(run, 'a1', 'f1', { op: 'status', status: 'tst_fear' })
    expect(ids(a.foe(1))).toEqual([])
    expect(rolls(run).at(-1)!.roll).toMatchObject({ natural: 20, dc: 15, attr: 'resolve' })
    run = a.run(dice(20))
    give(run, 'a1', 'f1', { op: 'status', status: 'tst_fear', save: false })
    expect(ids(a.foe(1))).toEqual(['tst_fear'])
    expect(rolls(run)).toEqual([])
    run = a.run(dice(1))
    give(run, 'a1', 'f2', { op: 'status', status: 'tst_fear', save: { attr: 'body', dc: 5 } })
    expect(ids(a.foe(2))).toEqual(['tst_fear'])
    expect(rolls(run).at(-1)!.roll).toMatchObject({ natural: 1, dc: 5, attr: 'body' })
    const b = world2()
    const r2 = b.run(dice(1))
    expect(r2.applyStatus(b.foe(1), 'tst_fear', { by: b.ally(1) })).toBe(true)
    expect(rolls(r2)).toEqual([])
  })

  it('「2464」傷害類型的 on_hit 用資料的豁免；控制類帶 resist_control，勸降帶 resist_lure；label 是基本功', () => {
    const seen: string[][] = []
    const a = world2((k) => {
      k.content.load('damage_type', [{ id: 'thermal', name: '熱能', track: 'hp', armor: 0.5, on_hit: [{ status: 'tst_fear', turns: 1 }] }])
      k.battle.modifier('dd1_probe', (q) => {
        if (q.kind === 'save') seen.push([...q.tags])
        return []
      })
    })
    let run = a.run(dice(20))
    run.damage(a.foe(1), 10, 'thermal', a.ally(1))
    expect(ids(a.foe(1))).toEqual([])
    run = a.run(dice(1))
    run.damage(a.foe(1), 10, 'thermal', a.ally(1))
    expect(ids(a.foe(1))).toEqual(['tst_fear'])
    run = a.run(dice(1))
    give(run, 'a1', 'f2', { op: 'status', status: 'tst_charm' })
    expect(seen.at(-1)).toEqual(expect.arrayContaining(['persuade', 'resist_control', 'resist_lure']))
    expect(rolls(run).at(-1)!.roll).toMatchObject({ skill: 'composure', dc: 12 })
    expect(rolls(run).at(-1)!.text).toContain(a.k.stats.skillName('composure'))
  })
})

// ---- 2465 ----

describe('2465 效果 status 與 unstatus 的新鍵', () => {
  it('「2465」status 的 stacks、turn_start（給的那一刻算好）；格式檢查', () => {
    const a = world({ full: true })
    const run = a.run()
    give(run, 'a1', 'f1', { op: 'status', status: 'tst_cut', stacks: 'tier' }, 2)
    expect(st(a.foe(1), 'tst_cut')!.stacks).toBe(2)
    give(run, 'a1', 'f2', { op: 'status', status: 'tst_burn', turn_start: { hp_dice: 'tier', hp: -1, ap: 0, load: 2 } }, 2)
    expect(st(a.foe(2), 'tst_burn')!.turnStart).toEqual({ hpDice: 2, hp: -1, ap: 0, load: 2 })
    const p = (e: Rec): string => a.k.battle.effectProblems([e]).join('\n')
    expect(p({ op: 'status', status: 'x', stacks: 2, save: false, turn_start: { hp: -1, hp_dice: 'tier' } })).toBe('')
    expect(p({ op: 'status', status: 'x', turn_start: { mp: 1 } })).toContain('turn_start：不認得的欄位 mp')
    expect(p({ op: 'status', status: 'x', save: true })).toContain('效果 status：save：')
    expect(p({ op: 'unstatus', kinds: ['tag:mind', 'dot'], stacks: 1 })).toBe('')
    expect(p({ op: 'unstatus', kinds: ['tag:Mind'] })).toContain('kinds')
    expect(p({ op: 'unstatus', kinds: ['poison'] })).toContain('「poison」不是狀態的種類')
  })
})

// ---- 2466 ----

describe('2466 選擇子 tag:<字>', () => {
  it('「2466」statusMatches、statusIs、statusSelectorProblem、unitStatusesOf、unstatus、技能的 status_kind', () => {
    const a = world({ full: true })
    const run = a.run()
    const f = a.foe(1)
    const daze = statusRuleOf(a.k.content, 'tst_daze')!
    expect(STATUS_TAG_PREFIX).toBe('tag:')
    expect(statusMatches(daze, 'tag:mind')).toBe(true)
    expect(statusMatches(daze, 'tag:body')).toBe(false)
    expect(statusMatches(daze, 'mind')).toBe(false)
    expect(statusIs(statusRuleOf(a.k.content, 'tst_weak')!, { turnStart: { hp: -1 } }, 'dot')).toBe(true)
    expect(statusIs(statusRuleOf(a.k.content, 'tst_weak')!, {}, 'dot')).toBe(false)
    expect(statusSelectorProblem('tag:mind')).toBeNull()
    for (const bad of ['tag:', 'tag:Mind', 'mind', 'tag:1x']) expect(statusSelectorProblem(bad), bad).toMatch(/不是狀態的種類/)
    expect(statusSelectorName('tag:mind')).toBe('mind')
    expect(statusSelectorName('dot')).toBe('持續傷害')
    // M7-DD2（GDD1-7 (c)）：記號的原因句列出帶著那個記號的狀態名
    expect(statusKindBlock(run, f, 'tag:mind', '敵・保全')).toBe('敵・保全要帶著恍惚或恐懼才能用。')
    run.applyStatus(f, 'tst_daze')
    run.applyStatus(f, 'tst_fear')
    run.applyStatus(f, 'tst_weak', { turnStart: { hp: -1 } })
    expect(unitStatusesOf(a.k.content, f, 'tag:mind').map((s) => s.id)).toEqual(['tst_daze', 'tst_fear'])
    expect(unitStatusesOf(a.k.content, f, 'dot').map((s) => s.id)).toEqual(['tst_weak'])
    expect(statusKindBlock(run, f, 'tag:mind', '敵・保全')).toBeNull()
    give(run, 'a1', 'f1', { op: 'unstatus', kinds: ['tag:mind'], count: 9 })
    expect(ids(f)).toEqual(['tst_weak'])
  })
})

// ---- 2467 ----

describe('2467 存檔檢查', () => {
  it('「2467」battleProblems 擋 stacks 不是 1 以上的整數、turnStart 不認得的鍵或不是整數', () => {
    const a = world()
    const b = clone(a.battle)
    b.units.f1!.statuses = [
      { id: 'tst_weak', until: { at: 'battle_end' }, stacks: 2, turnStart: { hp: -1, hpDice: 1 } },
      { id: 'tst_flat', until: { at: 'battle_end' }, stacks: 0 },
      { id: 'tst_cut', until: { at: 'battle_end' }, turnStart: { hp: 1.5 } },
      { id: 'tst_burn', until: { at: 'battle_end' }, turnStart: { mp: 1 } as never },
    ]
    expect(battleProblems(b).filter((m) => m.includes('statuses['))).toEqual([
      'units.f1：statuses[1] 的 stacks 要是 1 以上的整數',
      'units.f1：statuses[2] 的 turnStart 只收 ap、hp、hpDice、load（整數）',
      'units.f1：statuses[3] 的 turnStart 只收 ap、hp、hpDice、load（整數）',
    ])
  })
})

// ---- 2468 ----

describe('2468 資料與欄位表', () => {
  const rows = realStatuses as Rec[]
  const read = (path: string): Rec => JSON.parse(readFileSync(fileURLToPath(new URL(`../../data/schemas/${path}`, import.meta.url)), 'utf8'))

  it('「2468」流血、燃燒最多疊 3 層（照層數乘）；其餘的狀態不疊（0km-W1 的脫殼 shell_off 最多 4 層，dev/work/0km-plan.md 第 4 節 S29）', () => {
    expect(rows.filter((r) => r.stacks_max !== undefined).map((r) => [r.id, r.stacks_max])).toEqual([['bleeding', 3], ['burning', 3], ['shell_off', 4]])
    for (const r of rows.filter((x) => x.stacks_max !== undefined)) expect(r.desc, r.id).toMatch(new RegExp(`${r.stacks_max} 層`))
    const a = arena(duel([me()], [them(), them()]), [TEST_COMBAT], (k) => k.content.load('battle_status', rows))
    const run = a.run(dice(1, 2, 3, 4, 5, 6))
    const f = a.foe(1)
    run.damage(f, 10, 'thermal', a.ally(1))
    run.damage(f, 10, 'thermal', a.ally(1))
    expect(st(f, 'burning')).toMatchObject({ stacks: 2, until: { at: 'turn_start', turns: 2 } })
    run.applyStatus(f, 'bleeding')
    run.applyStatus(f, 'bleeding')
    const before = f.hp!.now
    beginTurn(run, f)
    // 流血 2 層 −4，燃燒 2 層兩顆
    expect(before - f.hp!.now).toBe(4 + 1 + 2)
  })

  it('「2468」欄位表：battle_status.json 的新欄位、turn_start.load；status.json、unstatus.json 的新鍵；ability.json 的說明', () => {
    const bs = read('battle_status.json')
    for (const key of ['stacks_max', 'per_stack', 'on_max', 'on_end', 'opposite', 'save', 'tags']) expect(bs.properties[key], key).toBeDefined()
    expect(bs.properties.stacks_max).toMatchObject({ type: 'integer', minimum: 1, maximum: 9 })
    expect(bs.properties.save).toMatchObject({ required: ['attr', 'dc'], additionalProperties: false })
    expect(bs.properties.on_max['x-cpp'].ref).toBe('battle_status')
    expect(bs.properties.turn_start.properties.load).toBeDefined()
    const status = read('params/battle/status.json')
    for (const key of ['stacks', 'turn_start', 'save']) expect(status.properties[key], key).toBeDefined()
    expect(status.properties.save.oneOf.map((b: Rec) => b.type)).toEqual(['object', 'boolean'])
    const unstatus = read('params/battle/unstatus.json')
    expect(unstatus.properties.stacks).toBeDefined()
    expect(JSON.stringify(unstatus.properties.kinds)).toContain('^tag:')
    expect(JSON.stringify(read('ability.json').$defs.needs.properties.status_kind)).toContain('tag:<字>')
  })
})

// ---- 2469 ----

describe('2469 給 DD2 的接點', () => {
  it('「2469」run.statusEffects：來源 status、做的人、落點、more 帶 attacker；一層套一層最多 STATUS_EFFECT_DEPTH 層', () => {
    const a = world()
    const run = a.run()
    const holder = a.ally(1)
    const s: BattleStatus = { id: 'tst_steeled', until: { at: 'battle_end' }, by: 'f1' }
    run.statusEffects(holder, s, [{ op: 'tst_probe' }], { attacker: a.foe(2) })
    expect(a.probe.calls).toEqual([{ source: { kind: 'status', id: 'tst_steeled', name: '回神' }, user: 'f1', unit: 'a1', attacker: 'f2' }])
    expect(STATUS_EFFECT_DEPTH).toBe(4)
    run.statusEffects(holder, s, [{ op: 'tst_recurse' }])
    expect(a.probe.depth).toBe(STATUS_EFFECT_DEPTH)
    // 戰鬥分出結果之後不做
    a.battle.result = { outcome: 'win' } as never
    expect(run.statusEffects(holder, s, [{ op: 'tst_probe' }])).toBeUndefined()
    expect(a.probe.calls.length).toBe(1)
  })
})
