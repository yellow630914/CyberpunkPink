// 驗收測試：dev/work/M7-DD4.md（不變式 2482～2494；dev/adr/0051）。
// 代幣操作：核心的代幣登錄表（k.battle.tokens：戰鬥狀態是內建的來源、技能的 buff 是 abilities 登記的來源）、
// 驅散（unstatus、cleanse）涵蓋技能 buff、偷取（steal）、反轉（flip）、引爆（detonate）。
// 併進來的：GDD5-3 與 GDD1-1 (a)（快駭的持續型改成核心的戰鬥狀態 load_dot，最多疊 3 層；「帶著某一類」問登錄表）、
// GDD2-2 (b)（反應裡的 attack 照近戰距離與彈匣檢查，打不到記一拍略過）。
// 內容一律是測試自帶的最小假資料（2494 另外讀參數表）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { BattleEffectCtx, BattleRun, BattleStatus, BattleUnit, ContentPack, Kernel } from '../../src'
import {
  BATTLE_STATUS_KINDS, DEFAULT_STATUSES, DETONATE_OPEN_TURNS, LOAD_DOT, STATUS_TOKENS, beginTurn, clone, createKernel, detonateStatus, readyFeatures, statusIs,
  statusOppositeOf, statusRuleOf, statusTokens, statusTurnsLeft, tokenMatches,
} from '../../src'
import { battleProblems } from '../../src/core/state/coreChanges'
import { abilitiesFeature } from '../../src/features/abilities'
import { statusKindBlock } from '../../src/features/abilities/conditions'
import { unitBuffs } from '../../src/features/abilities/unitdata'
import { combatFeature } from '../../src/features/combat'
import { hackFeature } from '../../src/features/hack'
import { testWeapon } from '../../src/testkit'
import type { Arena } from '../helpers/battle'
import { TEST_STATUSES, arena, duel, foe, one } from '../helpers/battle'

type Rec = Record<string, any>

// ---- 假資料 ----

const S = (id: string, name: string, more: Rec = {}): Rec => ({ id, name, desc: `${name}。`, until: 'battle_end', kind: 'debuff', ...more })
const STATUSES: Rec[] = [
  ...TEST_STATUSES,
  // 反轉：專注寫了 opposite（模糊沒寫，反過來找得到）
  S('tst_focus', '專注', { kind: 'buff', mods: { hit: 2 }, stacks_max: 3, opposite: 'tst_blur' }),
  S('tst_blur', '模糊', { mods: { hit: -2 }, stacks_max: 3 }),
  S('tst_mind', '恍惚', { tags: ['mind'] }),
  S('tst_end', '尾聲', { kind: 'buff', on_end: [{ op: 'tst_probe' }] }),
  // 引爆
  S('tst_bleed3', '血流', { kind: 'wound', turn_start: { hp: -2 }, stacks_max: 3, until: 'own_turn_start', turns: 2 }),
  S('tst_static', '靜電', { turn_start: { load: 2 }, until: 'own_turn_start', turns: 2 }),
  S('tst_jolt', '電擊', { turn_start: { hp: -3 }, once: true }),
  S('tst_dot_end', '餘燼', { turn_start: { hp: -1 }, on_end: [{ op: 'tst_probe' }] }),
  // 反擊（GDD2-2 (b)）
  S('tst_counter', '反擊架式', { kind: 'buff', on_attacked: [{ op: 'attack', who: 'attacker' }] }),
]
const PACK = { id: 'dd4_test', content: { battle_status: STATUSES } } as unknown as ContentPack

/** 探針效果：tst_probe 記下每一次的來源與落點（on_end 有沒有做）。 */
interface Probe { calls: Rec[]; overloads: Rec[] }
function probeOps(k: Kernel): Probe {
  const p: Probe = { calls: [], overloads: [] }
  k.battle.effect('tst_probe', 'dd4_test', (ctx: BattleEffectCtx) => {
    p.calls.push({ source: { ...ctx.source }, user: ctx.user.id, unit: ctx.unit?.id })
  })
  k.battle.on('overload', 'dd4_test', ({ unit, by, tags }) => {
    p.overloads.push({ unit: unit.id, by: by?.id, tags: [...(tags ?? [])] })
  })
  return p
}

const me = (o: Rec = {}, i = 1) => one({ armor: 0, ...o } as never, i)
const them = (o: Rec = {}) =>
  foe('minion', { armor: 0, evade: 10, hp: { now: 100, max: 100 }, load: { now: 0, max: 100 }, sensitivity: 50, dmgMult: { hp: 1, load: 1 }, ...o } as never)

/** combat、abilities（buff）、hack（hack.dot）三個功能都裝上，再 ready。 */
function world(o: { allies?: unknown[]; foes?: unknown[]; prepare?: (k: Kernel) => void } = {}): Arena & { probe: Probe } {
  let p!: Probe
  const a = arena(duel(o.allies ?? [me(), me({}, 2)], o.foes ?? [them(), them()]), [combatFeature, abilitiesFeature, hackFeature], (k) => {
    k.content.loadPack(PACK)
    p = probeOps(k)
    o.prepare?.(k)
    readyFeatures(k)
  })
  return Object.assign(a, { probe: p })
}
const dice = (...v: number[]): number[] => [...v, ...Array(200).fill(3)]
const st = (u: BattleUnit, id: string): BattleStatus | undefined => u.statuses.find((s) => s.id === id)
const SRC = { kind: 'ability', id: 'sk_x', name: '測試技能' } as const
const fx = (run: BattleRun, user: string, target: string, e: Rec, n: Rec = { tier: 1 }) =>
  run.effects([e], { user: run.unit(user), target: { unit: target }, source: SRC, n })
// kind 明寫 buff（M7-DD7 GDD4-1 之後：沒寫 kind 時做的人和目標不同一方算 debuff；這裡的 a1 給 f1 要的是增益）
const UP = { op: 'buff', id: 'b_up', name: '增幅', kind: 'buff', turns: 3, until: 'own_turn_end', mods: [{ kind: 'hit', value: 2 }], on_end: [{ op: 'heal', amount: 5 }] }
const tokensOf = (a: Arena, u: BattleUnit) => a.k.battle.tokensOf(a.k.content, u)
const ids = (a: Arena, u: BattleUnit) => tokensOf(a, u).map((t) => `${t.source}:${t.id}`)
const skillHit = (run: BattleRun, u: BattleUnit) => run.mods('hit', u).filter((p) => p.source === 'skill').reduce((s, p) => s + p.value, 0)

// ---- 2482 ----

describe('2482 代幣登錄表', () => {
  it('「2482」核心的戰鬥狀態是第一個來源（status）；abilities 登記 buff；重複登記丟錯；tokensOf 照登記的順序、每個來源照身上的順序；tokenMatches 看 kind、dot、tag:', () => {
    const k = createKernel([])
    expect(k.battle.tokenSourceIds()).toEqual([STATUS_TOKENS])
    expect(k.battle.getTokenSource(STATUS_TOKENS)).toBe(statusTokens)
    expect(() => k.battle.tokens(STATUS_TOKENS, 'x', statusTokens)).toThrow('代幣的來源重複登記：status（已經由 core 登記）')
    const a = world()
    expect(a.k.battle.tokenSourceIds()).toEqual(['status', 'buff'])
    const run = a.run(dice())
    const f = a.foe(1)
    fx(run, 'a1', 'f1', UP)
    run.applyStatus(f, 'bleeding', { by: a.ally(1) })
    run.applyStatus(f, 'tst_mind')
    expect(ids(a, f)).toEqual(['status:bleeding', 'status:tst_mind', 'buff:b_up'])
    const [bleed, mind, up] = tokensOf(a, f)
    expect(bleed).toEqual({ source: 'status', id: 'bleeding', name: '流血', kind: 'wound', tags: [], stacks: 1, dot: true, by: 'a1' })
    expect(mind).toEqual({ source: 'status', id: 'tst_mind', name: '恍惚', kind: 'debuff', tags: ['mind'], stacks: 1, dot: false })
    expect(up).toEqual({ source: 'buff', id: 'b_up', name: '增幅', kind: 'buff', tags: [], stacks: 1, dot: false, by: 'a1', flipTo: '反增幅' })
    expect(tokenMatches(bleed!, 'wound')).toBe(true)
    expect(tokenMatches(bleed!, 'dot')).toBe(true)
    expect(tokenMatches(mind!, 'tag:mind')).toBe(true)
    expect(tokenMatches(mind!, 'dot')).toBe(false)
    expect(tokenMatches(up!, 'buff')).toBe(true)
    expect(tokenMatches(up!, 'tag:mind')).toBe(false)
  })
})

// ---- 2483 ----

describe('2483 戰鬥狀態這個來源', () => {
  it('「2483」層數、給的人、dot 照 statusIs（含 dose）；flipTo 是相反的那一種（兩邊寫一邊就夠：statusOppositeOf 反過來找）；remove 是 removeStatus（不做 on_end）', () => {
    const a = world()
    const run = a.run(dice())
    const f = a.foe(1)
    run.applyStatus(f, 'tst_focus', { by: a.foe(2), stacks: 2 })
    run.applyStatus(f, 'tst_blur', { stacks: 1 })
    // 模糊上身時抵掉了一層專注
    expect(st(f, 'tst_focus')!.stacks).toBeUndefined()
    run.applyStatus(f, LOAD_DOT, { by: a.ally(1), dose: { load: 2 } })
    run.applyStatus(f, 'tst_end')
    expect(statusOppositeOf(a.k.content, 'tst_focus')).toBe('tst_blur')
    expect(statusOppositeOf(a.k.content, 'tst_blur')).toBe('tst_focus')
    expect(statusOppositeOf(a.k.content, 'bleeding')).toBeUndefined()
    const toks = tokensOf(a, f)
    expect(toks.find((t) => t.id === 'tst_focus')).toMatchObject({ stacks: 1, by: 'f2', flipTo: '模糊' })
    expect(toks.find((t) => t.id === LOAD_DOT)).toMatchObject({ name: '感載持續傷害', kind: 'debuff', dot: true, by: 'a1' })
    expect(toks.find((t) => t.id === LOAD_DOT)).not.toHaveProperty('flipTo')
    expect(statusTokens.remove(run, f, 'tst_end', {})).toBe(true)
    expect(a.probe.calls).toEqual([])
    expect(run.beats.at(-1)).toMatchObject({ tag: 'status.end', text: expect.stringContaining('尾聲結束了') })
    expect(statusTokens.remove(run, f, 'tst_end', {})).toBe(false)
  })
})

// ---- 2484 ----

describe('2484 技能 buff 這個來源', () => {
  it('「2484」buff 的 kind（沒寫時同一方給的是 buff、不同方給的是 debuff；格式檢查只收五種）；有修正的才有 flipTo；remove 記「結束了」、不做 on_end；給的時候記 span', () => {
    const a = world()
    const run = a.run(dice())
    const f = a.foe(1)
    fx(run, 'a1', 'f1', { ...UP, id: 'b_down', name: '削弱', kind: 'debuff', mods: [{ kind: 'hit', value: -2 }] })
    // 沒寫 kind：同一方給的是 buff（不存 kind）；不同方給的算 debuff（M7-DD7 GDD4-1）
    fx(run, 'f2', 'f1', { op: 'buff', id: 'b_note', name: '記著', on_end: [{ op: 'heal', amount: 1 }] })
    fx(run, 'a1', 'f1', { op: 'buff', id: 'b_curse', name: '纏著', on_end: [{ op: 'heal', amount: 1 }] })
    const toks = tokensOf(a, f)
    expect(toks.find((t) => t.id === 'b_down')).toMatchObject({ source: 'buff', kind: 'debuff', flipTo: '反削弱' })
    expect(toks.find((t) => t.id === 'b_note')).toMatchObject({ kind: 'buff' })
    expect(toks.find((t) => t.id === 'b_note')).not.toHaveProperty('flipTo')
    expect(toks.find((t) => t.id === 'b_curse')).toMatchObject({ kind: 'debuff' })
    expect(unitBuffs(f).find((b) => b.id === 'b_down')).toMatchObject({ kind: 'debuff', span: 3, turns: 3 })
    expect(unitBuffs(f).find((b) => b.id === 'b_note')).not.toHaveProperty('kind')
    expect(unitBuffs(f).find((b) => b.id === 'b_curse')).toMatchObject({ kind: 'debuff' })
    const MODS = [{ kind: 'hit', value: -1 }]
    expect(a.k.battle.effectProblems([{ op: 'buff', id: 'x', mods: MODS, kind: 'curse' }]).join()).toContain('kind：「curse」不是狀態的種類（可以寫：control、debuff、buff、wound、mark）')
    expect(a.k.battle.effectProblems([{ op: 'buff', id: 'x', mods: MODS, kind: 'debuff' }])).toEqual([])
    const hp = f.hp!.now
    expect(a.k.battle.getTokenSource('buff')!.remove(run, f, 'b_down', {})).toBe(true)
    expect(run.beats.at(-1)).toMatchObject({ tag: 'status.end', text: expect.stringContaining('削弱結束了'), data: { target: 'f1', buff: 'b_down' } })
    expect(f.hp!.now).toBe(hp)
    expect(a.k.battle.getTokenSource('buff')!.remove(run, f, 'b_down', {})).toBe(false)
  })
})

// ---- 2485 ----

describe('2485 驅散走登錄表（unstatus、cleanse）', () => {
  it('「2485」kinds 先戰鬥狀態、再 buff，解 count 個；stacks 對疊不了的 buff 是整筆；status 是 id，戰鬥狀態優先；cleanse 的 status 也解得到 buff、by 只看戰鬥狀態', () => {
    const a = world()
    const run = a.run(dice())
    const f = a.foe(1)
    run.applyStatus(f, 'tst_focus', { stacks: 3 })
    fx(run, 'a1', 'f1', UP)
    run.applyStatus(f, 'bleeding')
    fx(run, 'a1', 'f1', { op: 'unstatus', kinds: ['buff'], count: 2, stacks: 1 })
    expect(st(f, 'tst_focus')!.stacks).toBe(2)
    expect(unitBuffs(f)).toEqual([])
    // 同一個 id 兩邊都有：先解戰鬥狀態
    fx(run, 'a1', 'f1', { ...UP, id: 'tst_focus', name: '同名' })
    fx(run, 'a1', 'f1', { op: 'unstatus', status: 'tst_focus' })
    expect(st(f, 'tst_focus')).toBeUndefined()
    expect(unitBuffs(f).map((b) => b.id)).toEqual(['tst_focus'])
    fx(run, 'a1', 'f1', { op: 'unstatus', status: 'tst_focus' })
    expect(unitBuffs(f)).toEqual([])
    fx(run, 'a1', 'f1', UP)
    fx(run, 'a1', 'f1', { op: 'cleanse', status: 'b_up' })
    expect(unitBuffs(f)).toEqual([])
    fx(run, 'a1', 'f1', UP)
    fx(run, 'a1', 'f1', { op: 'cleanse', by: 'first_aid' })
    expect(st(f, 'bleeding')).toBeUndefined()
    expect(unitBuffs(f).map((b) => b.id)).toEqual(['b_up'])
    // 對到 debuff 的只有戰鬥狀態：buff 的 kind 沒寫是 buff
    run.applyStatus(f, 'tst_mind')
    fx(run, 'a1', 'f1', { op: 'unstatus', kinds: ['debuff'], count: 5 })
    expect(ids(a, f)).toEqual(['buff:b_up'])
  })
})

// ---- 2486 ----

describe('2486 「帶著某一類」問登錄表（GDD5-3）', () => {
  it('「2486」技能的 buff 照它的 kind 算；快駭的持續型（load_dot）算 dot；記號只看戰鬥狀態', () => {
    const a = world()
    const run = a.run(dice())
    const f = a.foe(1)
    expect(statusKindBlock(run, f, 'buff', '敵・保全')).toBe('敵・保全要帶著任何一種增益類的狀態才能用。')
    fx(run, 'a1', 'f1', UP)
    expect(statusKindBlock(run, f, 'buff', '敵・保全')).toBeNull()
    expect(statusKindBlock(run, f, 'debuff', '敵・保全')).not.toBeNull()
    fx(run, 'a1', 'f1', { ...UP, id: 'b_down', kind: 'debuff' })
    expect(statusKindBlock(run, f, 'debuff', '敵・保全')).toBeNull()
    expect(statusKindBlock(run, f, 'dot', '敵・保全')).toBe('敵・保全要帶著任何一種持續傷害類的狀態才能用。')
    fx(run, 'a1', 'f1', { op: 'hack.dot', amount: 2, turns: 2 })
    expect(statusKindBlock(run, f, 'dot', '敵・保全')).toBeNull()
    expect(statusKindBlock(run, f, 'tag:mind', '敵・保全')).not.toBeNull()
  })
})

// ---- 2487 ----

describe('2487 偷取（steal）', () => {
  it('「2487」buff：整筆搬到做的人身上，給的人與數回合的人換成他、時間照 span 重算；記「偷走了」；沒寫 kinds 只偷 buff；綁機體的搬不過去', () => {
    const a = world()
    const run = a.run(dice())
    const f = a.foe(1)
    const u = a.ally(1)
    fx(run, 'f2', 'f1', UP)
    unitBuffs(f)[0]!.turns = 1
    run.applyStatus(f, 'tst_mind')
    const last = fx(run, 'a1', 'f1', { op: 'steal' })
    expect(last.ok).toBe(true)
    expect(unitBuffs(f)).toEqual([])
    expect(unitBuffs(u)).toEqual([expect.objectContaining({ id: 'b_up', by: 'a1', of: 'a1', turns: 3, span: 3 })])
    expect(st(f, 'tst_mind')).toBeDefined()
    expect(run.beats.at(-1)).toMatchObject({ tag: 'status', data: { target: 'a1', from: 'f1', token: 'b_up', source: 'buff', stolen: true } })
    expect(run.beats.at(-1)!.text).toContain('偷走了')
    expect(skillHit(run, u)).toBe(2)
    // 舊的 buff（沒有 span）照現在剩的
    fx(run, 'f2', 'f1', { ...UP, id: 'b_old' })
    delete unitBuffs(f)[0]!.span
    unitBuffs(f)[0]!.turns = 2
    fx(run, 'a1', 'f1', { op: 'steal' })
    expect(unitBuffs(u).find((b) => b.id === 'b_old')!.turns).toBe(2)
    // 綁機體的：做的人沒有機體就搬不過去，原本的留著
    f.hull = { ...(f.hull ?? {}) } as never
    fx(run, 'f2', 'f1', { ...UP, id: 'b_hull', hull: true })
    delete (f as Rec).hull
    expect(fx(run, 'a1', 'f1', { op: 'steal' }).ok).toBe(false)
    expect(unitBuffs(f).map((b) => b.id)).toEqual(['b_hull'])
    // 偷自己沒有作用
    expect(fx(run, 'a1', 'a1', { op: 'steal' }).ok).toBe(false)
  })

  it('「2487」戰鬥狀態：先看做的人吃不吃（免疫的不搬、原本的留著），再搬：層數、data 照搬，給的人是做的人，不擲豁免；count 照登錄表的順序', () => {
    const a = world()
    const run = a.run(dice())
    const f = a.foe(1)
    const u = a.ally(1)
    run.applyStatus(f, 'tst_focus', { by: a.foe(2), stacks: 2, data: { hit: 3 } })
    fx(run, 'f2', 'f1', UP)
    u.tags = [...u.tags, 'immune:tst_focus']
    expect(fx(run, 'a1', 'f1', { op: 'steal', count: 2 }).ok).toBe(true)
    expect(st(f, 'tst_focus')).toMatchObject({ stacks: 2 })
    expect(unitBuffs(u).map((b) => b.id)).toEqual(['b_up'])
    u.tags = u.tags.filter((t) => t !== 'immune:tst_focus')
    fx(run, 'a1', 'f1', { op: 'steal', kinds: ['buff'] })
    expect(st(f, 'tst_focus')).toBeUndefined()
    expect(st(u, 'tst_focus')).toMatchObject({ by: 'a1', stacks: 2, data: { hit: 3 } })
    expect(run.beats.at(-1)).toMatchObject({ data: { target: 'a1', from: 'f1', token: 'tst_focus', source: 'status', status: 'tst_focus', stacks: 2, stolen: true } })
    expect(run.beats.at(-1)!.text).toContain('專注（2 層）')
  })
})

// ---- 2488 ----

describe('2488 反轉（flip）', () => {
  it('「2488」戰鬥狀態換成相反的（層數照搬、給的人是做反轉的人，不擲豁免）；兩個方向都行；相反的那一種被免疫擋下，原本的照樣沒了；沒有相反的跳過', () => {
    const a = world()
    const run = a.run(dice())
    const f = a.foe(1)
    run.applyStatus(f, 'bleeding')
    run.applyStatus(f, 'tst_focus', { by: a.foe(2), stacks: 2 })
    const last = fx(run, 'a1', 'f1', { op: 'flip' })
    expect(last.ok).toBe(true)
    expect(st(f, 'tst_focus')).toBeUndefined()
    expect(st(f, 'tst_blur')).toMatchObject({ by: 'a1', stacks: 2 })
    expect(st(f, 'bleeding')).toBeDefined()
    const beat = run.beats.find((b) => b.data?.flipped)!
    expect(beat).toMatchObject({ tag: 'status', data: { target: 'f1', token: 'tst_focus', source: 'status', flipped: '模糊', by: 'a1' } })
    expect(beat.text).toContain('專注被反轉成模糊')
    fx(run, 'a1', 'f1', { op: 'flip', kinds: ['debuff'] })
    expect(st(f, 'tst_focus')).toMatchObject({ stacks: 2 })
    f.tags = [...f.tags, 'immune:tst_blur']
    fx(run, 'a1', 'f1', { op: 'flip' })
    expect(st(f, 'tst_focus')).toBeUndefined()
    expect(st(f, 'tst_blur')).toBeUndefined()
    expect(run.beats.at(-1)!.text).toContain('不吃模糊')
    expect(fx(run, 'a1', 'f1', { op: 'flip' }).ok).toBe(false)
  })

  it('「2488」buff：每一筆修正取負號、名字前加「反」、增益與減益互換；再反轉一次還原；kinds 只挑對到的；count', () => {
    const a = world()
    const run = a.run(dice())
    const f = a.foe(1)
    fx(run, 'f2', 'f1', UP)
    fx(run, 'f2', 'f1', { ...UP, id: 'b_up2', name: '增幅二' })
    expect(skillHit(run, f)).toBe(4)
    expect(fx(run, 'a1', 'f1', { op: 'flip', kinds: ['debuff'] }).ok).toBe(false)
    fx(run, 'a1', 'f1', { op: 'flip', count: 2 })
    expect(skillHit(run, f)).toBe(-4)
    expect(unitBuffs(f)[0]).toMatchObject({ name: '反增幅', kind: 'debuff', flipped: true, by: 'f2' })
    expect(tokensOf(a, f)[0]).toMatchObject({ name: '反增幅', kind: 'debuff', flipTo: '增幅' })
    expect(run.beats.filter((b) => b.data?.flipped).map((b) => b.text)).toEqual([expect.stringContaining('增幅被反轉成反增幅'), expect.stringContaining('增幅二被反轉成反增幅二')])
    fx(run, 'a1', 'f1', { op: 'flip', kinds: ['debuff'] })
    expect(unitBuffs(f)[0]!.name).toBe('增幅')
    expect(unitBuffs(f)[0]).not.toHaveProperty('kind')
    expect(unitBuffs(f)[0]).not.toHaveProperty('flipped')
    expect(skillHit(run, f)).toBe(0)
  })
})

// ---- 2489 ----

describe('2489 引爆（detonate）', () => {
  it('「2489」剩下幾個回合：once 1、到某人的回合開始或結束是 until.turns、到第幾輪結束是那一輪減現在加一、其餘 DETONATE_OPEN_TURNS（3）', () => {
    const a = world()
    const run = a.run(dice())
    const f = a.foe(1)
    expect(DETONATE_OPEN_TURNS).toBe(3)
    run.applyStatus(f, 'tst_bleed3')
    run.applyStatus(f, 'bleeding')
    run.applyStatus(f, 'tst_jolt')
    expect(statusTurnsLeft(run, st(f, 'tst_bleed3')!)).toBe(2)
    expect(statusTurnsLeft(run, st(f, 'bleeding')!)).toBe(3)
    expect(statusTurnsLeft(run, st(f, 'tst_jolt')!)).toBe(1)
    a.battle.round = 2
    expect(statusTurnsLeft(run, { id: 'bleeding', until: { at: 'round_end', round: 4 } })).toBe(3)
  })

  it('「2489」生命：每回合的量 × 層數 × 剩下的回合 × pct%，一次扣（不看護甲）、拿掉（不做 on_end）、記兩拍；骰子一次擲完；扣到 0 倒下算做的人的', () => {
    const a = world({ foes: [them({ armor: 5 }), them()] })
    const run = a.run(dice(4, 5))
    const f = a.foe(1)
    const u = a.ally(1)
    run.applyStatus(f, 'tst_bleed3', { stacks: 2 })
    expect(detonateStatus(run, f, 'tst_bleed3', { pct: 150, by: u })).toEqual({ hp: 12, load: 0, turns: 2 })
    expect(f.hp!.now).toBe(88)
    expect(st(f, 'tst_bleed3')).toBeUndefined()
    const [boom, dmg] = run.beats.slice(-2)
    expect(boom).toMatchObject({ tag: 'status.end', data: { target: 'f1', status: 'tst_bleed3', detonate: true, pct: 150, turns: 2, by: 'a1' } })
    expect(boom!.text).toContain('血流（2 層）被引爆了')
    expect(dmg).toMatchObject({ tag: 'damage', data: { target: 'f1', amount: 12, status: 'tst_bleed3', detonate: true, left: 88, by: 'a1' } })
    // 燃燒：hp_dice 1 × 剩 2 回合 = 2 顆 d6（4、5）
    run.applyStatus(f, 'burning')
    expect(detonateStatus(run, f, 'burning', { by: u })!.hp).toBe(9)
    // 不做 on_end
    run.applyStatus(f, 'tst_dot_end')
    detonateStatus(run, f, 'tst_dot_end', { by: u })
    expect(a.probe.calls).toEqual([])
    // 不是持續傷害的不引爆
    run.applyStatus(f, 'tst_focus')
    expect(detonateStatus(run, f, 'tst_focus', { by: u })).toBeNull()
    expect(st(f, 'tst_focus')).toBeDefined()
    // 扣到 0：倒下，擊倒算做的人的
    f.hp!.now = 5
    run.applyStatus(f, 'bleeding')
    detonateStatus(run, f, 'bleeding', { by: u })
    expect(f.out).toBe('down')
    expect(run.beats.some((b) => b.tag === 'down')).toBe(true)
  })

  it('「2489」感載：turn_start.load 照原樣（exact）、dose 每層每回合擲一次（照敏感度）；歸給做的人', () => {
    const a = world()
    const run = a.run(dice())
    const f = a.foe(1)
    const u = a.ally(1)
    run.applyStatus(f, 'tst_static')
    expect(detonateStatus(run, f, 'tst_static', { by: u })).toEqual({ hp: 0, load: 4, turns: 2 })
    run.applyStatus(f, LOAD_DOT, { by: a.ally(2), stacks: 2, dose: { load: 3, label: '迴圈' } })
    f.sensitivity = 100
    expect(detonateStatus(run, f, LOAD_DOT, { by: u })).toEqual({ hp: 0, load: 23, turns: 3 })
    expect(run.beats.at(-1)).toMatchObject({ tag: 'load', data: { amount: 23, by: 'a1' } })
    expect(run.beats.at(-1)!.text).toContain('（迴圈引爆）')
  })

  it('「2489」效果 detonate：沒寫 status 引爆每一個對到 kinds（沒寫 dot）的持續傷害；status 只引爆那一個；status 與 kinds 只能寫一個；last.ok、last.dealt', () => {
    const a = world()
    const run = a.run(dice())
    const f = a.foe(1)
    run.applyStatus(f, 'bleeding')
    run.applyStatus(f, 'tst_static')
    run.applyStatus(f, 'tst_focus')
    const last = fx(run, 'a1', 'f1', { op: 'detonate', status: 'tst_static' })
    expect(last).toMatchObject({ ok: true, dealt: 0 })
    expect(st(f, 'bleeding')).toBeDefined()
    const all = fx(run, 'a1', 'f1', { op: 'detonate', pct: 50 })
    expect(all).toMatchObject({ ok: true, dealt: 3 })
    expect(ids(a, f)).toEqual(['status:tst_focus'])
    expect(fx(run, 'a1', 'f1', { op: 'detonate' }).ok).toBe(false)
    expect(a.k.battle.effectProblems([{ op: 'detonate', status: 'bleeding', kinds: ['dot'] }]).join()).toContain('status、kinds：只能寫一個')
    expect(a.k.battle.effectProblems([{ op: 'detonate', kinds: ['nope'] }]).join()).toContain('不是狀態的種類')
  })
})

// ---- 2490 ----

describe('2490 感載的持續傷害是核心的狀態（GDD1-1 (a)）', () => {
  it('「2490」DEFAULT_STATUSES.load_dot：減益、到自己的回合開始 3 回合、最多疊 3 層；dose 疊層時換成新的、沒給留著；有 dose 才記 n；有 dose 才算 dot；immune:dot 照 dose 擋', () => {
    expect(LOAD_DOT).toBe('load_dot')
    expect(DEFAULT_STATUSES[LOAD_DOT]).toMatchObject({ id: 'load_dot', name: '感載持續傷害', kind: 'debuff', until: 'own_turn_start', turns: 3, stacksMax: 3 })
    const a = world()
    expect(statusRuleOf(a.k.content, LOAD_DOT)).toBe(DEFAULT_STATUSES[LOAD_DOT])
    const run = a.run(dice())
    const f = a.foe(1)
    const rule = statusRuleOf(a.k.content, LOAD_DOT)!
    run.applyStatus(f, LOAD_DOT, { by: a.ally(1), n: { tier: 2 }, dose: { load: '1d4', tags: ['hack'], label: '甲' } })
    expect(st(f, LOAD_DOT)).toMatchObject({ n: { tier: 2 }, dose: { load: '1d4', tags: ['hack'], label: '甲' } })
    expect(statusIs(rule, st(f, LOAD_DOT)!, 'dot')).toBe(true)
    expect(statusIs(rule, {}, 'dot')).toBe(false)
    run.applyStatus(f, LOAD_DOT, { by: a.ally(2) })
    expect(st(f, LOAD_DOT)).toMatchObject({ stacks: 2, by: 'a2', dose: { label: '甲' } })
    run.applyStatus(f, LOAD_DOT, { by: a.ally(1), dose: { load: 5, label: '乙' } })
    run.applyStatus(f, LOAD_DOT, { by: a.ally(1), dose: { load: 6, label: '丙' } })
    expect(st(f, LOAD_DOT)).toMatchObject({ stacks: 3, dose: { load: 6, label: '丙' } })
    // 沒有自己的效果、也沒有 dose 的狀態照舊不記 n
    run.applyStatus(f, 'tst_mind', { n: { tier: 2 } })
    expect(st(f, 'tst_mind')).not.toHaveProperty('n')
    const g = a.foe(2)
    g.tags = [...g.tags, 'immune:dot']
    expect(run.applyStatus(g, LOAD_DOT, { dose: { load: 2 } })).toBe(false)
    expect(run.beats.at(-1)!.text).toContain('不吃感載持續傷害')
    expect(run.applyStatus(g, LOAD_DOT)).toBe(true)
  })

  it('「2490」battleProblems 擋壞掉的 dose', () => {
    const a = world()
    const b = clone(a.battle)
    b.units.f1!.statuses = [
      { id: LOAD_DOT, until: { at: 'battle_end' }, dose: { load: '1d6', tags: ['hack'], label: '迴圈' } },
      { id: LOAD_DOT, until: { at: 'battle_end' }, dose: { load: '' } },
      { id: LOAD_DOT, until: { at: 'battle_end' }, dose: { load: 2, tags: [1] } as never },
      { id: LOAD_DOT, until: { at: 'battle_end' }, dose: { load: 2, hp: 1 } as never },
    ]
    expect(battleProblems(b).filter((m) => m.includes('statuses['))).toEqual([
      'units.f1：statuses[1] 的 dose 要是 { load：數字或公式, tags?：字串陣列, label?：字串 }',
      'units.f1：statuses[2] 的 dose 要是 { load：數字或公式, tags?：字串陣列, label?：字串 }',
      'units.f1：statuses[3] 的 dose 要是 { load：數字或公式, tags?：字串陣列, label?：字串 }',
    ])
  })
})

// ---- 2491 ----

describe('2491 回合開始時的 dose（beginTurn）', () => {
  it('「2491」每層擲一次加起來（照 n 算公式），做的人是給的人、帶著給的那一刻的標籤（過載的 tags），照敏感度換算；括號是 label；時間到拿掉', () => {
    const a = world({ foes: [them({ load: { now: 90, max: 100 } }), them()] })
    const f = a.foe(1)
    f.attrs.resolve = 6
    const run0 = a.run(dice())
    run0.applyStatus(f, LOAD_DOT, { by: a.ally(1), turns: 1, stacks: 2, n: { tier: 2 }, dose: { load: '1d4+tier', tags: ['hack', 'hack:neural'], label: '迴圈' } })
    const run = a.run(dice(1, 4))
    beginTurn(run, f)
    // (1 + 2) + (4 + 2) = 9
    expect(f.load!.now).toBe(99)
    const beat = run.beats.find((b) => b.tag === 'load')!
    expect(beat).toMatchObject({ data: { target: 'f1', amount: 9, by: 'a1' } })
    expect(beat.text).toContain('（迴圈）')
    expect(st(f, LOAD_DOT)).toBeUndefined()
    // 讓他過載：過載的 by 與 tags 是給的人與給的那一刻的
    run.applyStatus(f, LOAD_DOT, { by: a.ally(1), dose: { load: 5, tags: ['hack', 'hack:neural'] } })
    a.ally(1).out = 'down'
    beginTurn(a.run(dice()), f)
    expect(a.probe.overloads).toEqual([{ unit: 'f1', by: 'a1', tags: ['hack', 'hack:neural'] }])
  })

  it('「2491」給的人不在這一場：公式照帶著的人算、沒有歸屬；失去回合的那一回合也照擲；沒有感載軌的不做', () => {
    const a = world()
    const f = a.foe(1)
    f.attrs.resolve = 6
    const run = a.run(dice())
    run.applyStatus(f, LOAD_DOT, { dose: { load: 4 } })
    st(f, LOAD_DOT)!.by = 'ghost'
    run.applyStatus(f, 'frozen', { force: true })
    expect(beginTurn(run, f)).toBe(false)
    expect(f.load!.now).toBe(4)
    expect(run.beats.find((b) => b.tag === 'load')!.data).not.toHaveProperty('by')
    const g = a.foe(2)
    delete (g as Rec).load
    run.applyStatus(g, LOAD_DOT, { dose: { load: 4 } })
    expect(run.statusDose(g, st(g, LOAD_DOT)!)).toBe(0)
  })
})

// ---- 2492 ----

describe('2492 hack.dot 給 load_dot', () => {
  it('「2492」dose 帶公式、施放時的行動標籤、招式名；時間至少 1；記一拍（疊上去寫層數）；ext.hack.dot 不再寫；沒有橋的無效；免疫 dot 擋得下；unstatus dot 解得掉', () => {
    const a = world()
    const run = a.run(dice())
    const f = a.foe(1)
    const u = a.ally(1)
    const SRC_HACK = { kind: 'hack', id: 'qh_loop', name: '迴圈' } as const
    const cast = (target: string, e: Rec) => run.withActing(u, ['hack', 'hack:neural'], () => run.effects([e], { user: u, target: { unit: target }, source: SRC_HACK, n: { tier: 2 } }))
    expect(cast('f1', { op: 'hack.dot', amount: '1d6+1', turns: 0 }).ok).toBe(true)
    expect(st(f, LOAD_DOT)).toMatchObject({ by: 'a1', until: { at: 'turn_start', of: 'f1', turns: 1 }, n: { tier: 2 }, dose: { load: '1d6+1', tags: ['hack', 'hack:neural'], label: '迴圈' } })
    // 0ky-B：場上兩個同名的保全開打時編號，f1 是「保全 甲」
    expect(run.beats.at(-1)).toMatchObject({ tag: 'status', text: '敵・保全 甲：迴圈，之後 1 個回合開始時各受一次感載。', data: { target: 'f1', status: 'load_dot', hack: 'qh_loop', turns: 1, by: 'a1' } })
    cast('f1', { op: 'hack.dot', amount: 3, turns: 3 })
    expect(run.beats.at(-1)!.text).toContain('迴圈（感載持續傷害 2 層），之後 3 個回合')
    expect(st(f, LOAD_DOT)).toMatchObject({ stacks: 2, until: { turns: 3 }, dose: { load: 3 } })
    expect(f.ext.hack === undefined || !('dot' in (f.ext.hack as Rec))).toBe(true)
    fx(run, 'a2', 'f1', { op: 'unstatus', kinds: ['dot'] })
    expect(st(f, LOAD_DOT)).toBeUndefined()
    const g = a.foe(2)
    g.tags = [...g.tags, 'immune:dot']
    expect(cast('f2', { op: 'hack.dot', amount: 3, turns: 3 }).ok).toBe(false)
    expect(st(g, LOAD_DOT)).toBeUndefined()
    delete (g as Rec).load
    expect(cast('f2', { op: 'hack.dot', amount: 3, turns: 3 }).ok).toBe(false)
    expect(run.beats.at(-1)!.text).toContain('沒有橋')
  })
})

// ---- 2493 ----

describe('2493 反應裡的攻擊照近戰距離與彈匣檢查（GDD2-2 (b)）', () => {
  const knife = (i = 1) => me({ weapons: [testWeapon('knife', 5)] }, i)
  const beatsSince = (run: BattleRun, from: number) => run.beats.slice(from)
  /** 這幾拍裡有沒有擲過命中（打中、要害、擦傷、沒打中） */
  const swung = (beats: BattleRun['beats']) => beats.some((b) => ['hit', 'crit', 'graze', 'miss'].includes(b.tag ?? ''))

  it('「2493」近戰要近身、彈匣要有、卡彈不行：打不到記一拍（沒有 tag）、last.aborted、不扣彈匣不擲骰；不在反應裡照舊打；射程遠不擋；spend 0 不看彈匣', () => {
    const a = world({ allies: [me(), knife(2)], foes: [them(), them()] })
    const run = a.run(dice(15))
    const react = (user: string, target: string, e: Rec = { op: 'attack' }) => run.reaction(() => fx(run, user, target, e))
    // a2 拿刀在第 2 格，f1 在第 1 格：距離 2
    let at = run.beats.length
    const last = react('a2', 'f1')
    expect(last.aborted).toBe(true)
    expect(last.hit).toBeUndefined()
    // 0ky-B：場上兩個同名的保全開打時編號，f1 是「保全 甲」
    expect(beatsSince(run, at)).toEqual([expect.objectContaining({ text: '零 打不到 敵・保全 甲（近戰只能打近身）。', data: { attacker: 'a2', target: 'f1', weapon: 'melee', unreachable: '近戰只能打近身', reaction: true } })])
    expect(beatsSince(run, at)[0]!.tag).toBeUndefined()
    // 不在反應裡照舊（攻擊照打，由行動自己的條件擋）
    at = run.beats.length
    fx(run, 'a2', 'f1', { op: 'attack' })
    expect(swung(beatsSince(run, at))).toBe(true)
    // 彈匣空了
    const gun = a.ally(1).weapons[0]!
    gun.mag!.now = 0
    at = run.beats.length
    expect(react('a1', 'f1').aborted).toBe(true)
    expect(beatsSince(run, at)[0]!.text).toContain('（彈匣空了）')
    expect(gun.mag!.now).toBe(0)
    // spend 0 不看彈匣
    at = run.beats.length
    react('a1', 'f1', { op: 'attack', spend: 0 })
    expect(swung(beatsSince(run, at))).toBe(true)
    // 卡彈
    gun.ext = { ...gun.ext, jammed: true }
    at = run.beats.length
    react('a1', 'f1')
    expect(beatsSince(run, at)[0]!.text).toContain('（卡彈了）')
    // 射程是軟的：第 4 格對第 2 格（距離 5，手槍 1～4）照打
    gun.mag!.now = 2
    delete gun.ext!.jammed
    a.ally(1).slot = 4
    at = run.beats.length
    react('a1', 'f2')
    expect(swung(beatsSince(run, at))).toBe(true)
  })

  it('「2493」狀態的 on_attacked 反擊也照查：拿刀的人被第 2 格的人打，反擊打不到', () => {
    const a = world({ allies: [me(), me({}, 2)], foes: [them({ weapons: [testWeapon('knife', 5)] }), them()] })
    const run = a.run(dice(15))
    const f = a.foe(1)
    run.applyStatus(f, 'tst_counter')
    const hp2 = a.ally(2).hp!.now
    run.attack(a.ally(2), f)
    // 0ky-B：場上兩個同名的保全開打時編號，f1 是「保全 甲」
    expect(run.beats.some((b) => b.text === '敵・保全 甲 打不到 零（近戰只能打近身）。')).toBe(true)
    expect(a.ally(2).hp!.now).toBe(hp2)
    // 近身的人打他：反擊照打
    const at = run.beats.length
    run.attack(a.ally(1), f)
    expect(swung(run.beats.slice(at).filter((b) => b.data?.attacker === 'f1'))).toBe(true)
  })
})

// ---- 2494 ----

describe('2494 參數表與登錄', () => {
  const table = (name: string): Rec => JSON.parse(readFileSync(fileURLToPath(new URL(`../../data/schemas/params/battle/${name}.json`, import.meta.url)), 'utf8')) as Rec

  it('「2494」steal、flip、detonate 由 combat 註冊、各有參數表（例子過格式檢查）；buff 的參數表有 kind（五種）；unstatus、cleanse 的說明寫到 buff', () => {
    const a = world()
    for (const op of ['steal', 'flip', 'detonate']) {
      expect(a.k.battle.getEffect(op), op).toMatchObject({ op, owner: 'combat' })
      const t = table(op)
      expect(t).toMatchObject({ of: 'battle', kind: op, additionalProperties: false })
      for (const ex of t.examples as Rec[]) expect(a.k.battle.effectProblems([ex]), `${op} ${JSON.stringify(ex)}`).toEqual([])
    }
    expect(Object.keys(table('steal').properties)).toEqual(['who', 'if', 'kinds', 'count'])
    expect(Object.keys(table('flip').properties)).toEqual(['who', 'if', 'kinds', 'count'])
    expect(Object.keys(table('detonate').properties)).toEqual(['who', 'if', 'status', 'kinds', 'pct'])
    expect(table('buff').properties.kind.enum).toEqual([...BATTLE_STATUS_KINDS])
    expect(table('unstatus').help).toContain('buff')
    expect(table('cleanse').properties.status['x-cpp'].help).toContain('buff')
    expect(table('hack.dot').help).toContain('最多疊 3 層')
  })
})
