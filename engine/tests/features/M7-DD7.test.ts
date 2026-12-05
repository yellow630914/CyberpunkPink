// 驗收測試：dev/work/M7-DD7.md（不變式 2536～2549；dev/adr/0055）。
// 戰鬥的護衛（guard）、嘲諷（taunt）、潛行（stealth）：戰鬥狀態的三個旗標，走 DD1 的狀態與 DD4 的代幣登錄表（驅散、偷取、反轉照舊）；
// 目標規則在核心（core/battle/targeting.ts：玩家的選單、battleAct、AI、無人機、敵人的指揮、監視都套），護衛在 run.attack 擲命中之前改打。
// 併進來的：GDD4-1（buff 沒寫 kind 時做的人和目標不同一方算 debuff）、UI-BATTLE-TOKEN-1 的 UT1（回合開始的發作拍 data.turnStart）與 UT2（代幣的 flipped）、
// GNS-1（說悄悄話（日常）：技能的 daily.on: 'scene_end'、暫時狀態的 vs、npc_news 的 tell）。
// 內容一律是測試自帶的最小假資料（GNS-1 的「枕邊話」讀規則資料那一列）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { BattleEffectCtx, BattlePick, BattleRun, BattleStatus, BattleUnit, ContentPack, Feature, Kernel } from '../../src'
import {
  AREA_TAG, BattleBlocked, IGNORE_GUARD, IGNORE_TAUNT, LOAD_DOT, SEE_STEALTH, STATUS_BREAK_ATTACK, STATUS_FLAGS, aiCandidates, aiStep, battleAct, battleOptions, beginTurn,
  checkParts, clone, createKernel, effectCtx, hostiles, pickRuleBlocks, pickRules, readyFeatures, statusFlags, statusRuleOf, targetBlocks, targetRules,
} from '../../src'
import { endActivity } from '../../src/core/action/activity'
import { abilitiesFeature } from '../../src/features/abilities'
import { buffKindOf } from '../../src/features/abilities/mods'
import { dailyTriggerProblems, sceneEndChanges } from '../../src/features/abilities/sceneend'
import { unitBuffs } from '../../src/features/abilities/unitdata'
import { characterFeature } from '../../src/features/character'
import { combatFeature } from '../../src/features/combat'
import { conditionFeature } from '../../src/features/condition'
import { lewdFeature } from '../../src/features/lewd'
import type { SceneInput, SceneRaw } from '../../src/features/scene'
import { sceneAct, sceneFeature, sceneRawOf } from '../../src/features/scene'
import { CORE_PACK } from '../../data'
import { METER_CONTENT, makeActor, makeGame, makeWorldGame, meterFeature, testMeter } from '../../src/testkit'
import type { Arena } from '../helpers/battle'
import { TEST_STATUSES, arena, duel, foe, one } from '../helpers/battle'

type Rec = Record<string, any>

// ---- 假資料（戰鬥） ----

const S = (id: string, name: string, more: Rec = {}): Rec => ({ id, name, desc: `${name}。`, until: 'battle_end', kind: 'buff', ...more })
const STATUSES: Rec[] = [
  ...TEST_STATUSES,
  S('tst_guard', '護衛', { guard: true, until: 'source_turn_start', turns: 1 }),
  S('tst_guard2', '貼身護衛', { guard: true, charges: 2 }),
  // 嘲諷 ↔ 潛行（寫一邊就夠：statusOppositeOf 反過來找）
  S('tst_taunt', '挑釁', { taunt: true, opposite: 'tst_stealth', until: 'own_turn_start', turns: 1 }),
  S('tst_stealth', '潛行', { stealth: true, on_end: [{ op: 'tst_probe' }] }),
  S('tst_hide', '藏身', { stealth: true, breaks_on: ['reload'] }),
  S('tst_shadow', '影子', { stealth: true, breaks_on: [] }),
  S('tst_counter', '反擊架式', { on_attacked: [{ op: 'attack', who: 'attacker' }] }),
]
const PACK = { id: 'dd7_test', content: { battle_status: STATUSES } } as unknown as ContentPack

interface Probe { calls: Rec[] }
function probeOps(k: Kernel): Probe {
  const p: Probe = { calls: [] }
  k.battle.effect('tst_probe', 'dd7_test', (ctx: BattleEffectCtx) => {
    p.calls.push({ user: ctx.user.id, unit: ctx.unit?.id })
  })
  return p
}

const me = (o: Rec = {}, i = 1) => one({ armor: 0, ...o } as never, i)
const them = (name: string, o: Rec = {}) =>
  foe('minion', { name, armor: 0, evade: 10, hp: { now: 100, max: 100 }, load: { now: 0, max: 100 }, sensitivity: 50, dmgMult: { hp: 1, load: 1 }, ...o } as never)

/** combat 與 abilities（buff）裝上再 ready；我方兩個（甲、乙），敵方三個（丙、丁、戊）。 */
function world(o: { allies?: unknown[]; foes?: unknown[] } = {}): Arena & { probe: Probe } {
  let p!: Probe
  const a = arena(duel(o.allies ?? [me({ name: '甲' }), me({ name: '乙' }, 2)], o.foes ?? [them('丙'), them('丁'), them('戊')]), [combatFeature, abilitiesFeature], (k) => {
    k.content.loadPack(PACK)
    p = probeOps(k)
    readyFeatures(k)
  })
  return Object.assign(a, { probe: p })
}
const dice = (...v: number[]): number[] => [...v, ...Array(300).fill(3)]
const st = (u: BattleUnit, id: string): BattleStatus | undefined => u.statuses.find((s) => s.id === id)
const SRC = { kind: 'ability', id: 'sk_x', name: '測試技能' } as const
const fx = (run: BattleRun, user: string, target: string, e: Rec | Rec[]) =>
  run.effects(Array.isArray(e) ? e : [e], { user: run.unit(user), target: { unit: target }, source: SRC, n: { tier: 1 } })
const tokensOf = (a: Arena, u: BattleUnit) => a.k.battle.tokensOf(a.k.content, u)
/** 玩家的選單：輪到 who（arena 的戰鬥放進 state）。 */
const optionsFor = (a: Arena, who: string) => {
  a.state.battle = a.battle
  a.battle.turn = a.battle.order.indexOf(who)
  return battleOptions(a.k, a.state)!
}
const targetOf = (opt: { targets: Array<{ target: Rec; blocks: string[] }> }, id: string) => opt.targets.find((t) => t.target.unit === id)
const blocked = (fn: () => unknown): string[] => {
  try {
    fn()
  } catch (e) {
    if (e instanceof BattleBlocked) return e.reasons
    throw e
  }
  return []
}
const attackedBy = (run: BattleRun, attacker: string, target: string): boolean => run.beats.some((b) => b.data?.attacker === attacker && b.data?.target === target)

// ======================================================================
// 護衛
// ======================================================================

describe('2536 護衛：單點攻擊改打替他挨打的人', () => {
  it('「2536」帶 guard 的狀態：敵方單點打他，擲命中之前改打給狀態的人（by）；結果帶 guard；記一拍「擋在…前面」；沒寫 charges 的一直有效', () => {
    const a = world()
    const run = a.run(dice())
    const [f1, f2] = [a.foe(1), a.foe(2)]
    run.applyStatus(f1, 'tst_guard', { by: f2 })
    const hp1 = f1.hp!.now
    const hp2 = f2.hp!.now
    const r = run.attack(a.ally(1), f1, { natural: 20 })
    expect(r.guard).toEqual({ from: 'f1', to: 'f2' })
    expect(r.hit).toBe(true)
    expect(f1.hp!.now).toBe(hp1)
    expect(f2.hp!.now).toBeLessThan(hp2)
    // M7-small-1 UT2-1 之後命中、落空那一拍也帶 data.guard（原本的目標），這裡找護衛那一拍（tag status）
    const beat = run.beats.find((b) => b.tag === 'status' && b.data?.guard)!
    expect(beat).toMatchObject({ tag: 'status', data: { target: 'f1', status: 'tst_guard', guard: 'f2', attacker: 'a1' } })
    expect(beat.text).toContain('擋在')
    expect(beat.data).not.toHaveProperty('charges')
    expect(st(f1, 'tst_guard')).toBeDefined()
    // 沒有護衛的人照打
    expect(run.attack(a.ally(1), a.foe(3), { natural: 20 }).guard).toBeUndefined()
  })

  it('「2536」charges：擋下一次算一次（打沒打中都算），用完這一層到期；之後照打原本的人', () => {
    const a = world()
    const run = a.run(dice())
    const [f1, f2] = [a.foe(1), a.foe(2)]
    run.applyStatus(f1, 'tst_guard2', { by: f2 })
    expect(run.attack(a.ally(1), f1, { natural: 1 }).guard).toEqual({ from: 'f1', to: 'f2' })
    expect(run.beats.filter((b) => b.tag === 'status' && b.data?.guard).at(-1)).toMatchObject({ data: { charges: 1 } })
    expect(run.beats.filter((b) => b.tag === 'status' && b.data?.guard).at(-1)!.text).toContain('還能再擋 1 次')
    expect(st(f1, 'tst_guard2')).toMatchObject({ used: 1 })
    expect(run.attack(a.ally(1), f1, { natural: 1 }).guard).toEqual({ from: 'f1', to: 'f2' })
    expect(run.beats.filter((b) => b.tag === 'status' && b.data?.guard).at(-1)).toMatchObject({ data: { charges: 0 } })
    expect(st(f1, 'tst_guard2')).toBeUndefined()
    expect(run.attack(a.ally(1), f1, { natural: 1 }).guard).toBeUndefined()
  })
})

describe('2537 護衛：不轉的情形', () => {
  it('「2537」範圍的一擊（AREA_TAG）、攻擊的人帶 immune:guard、給的人不在場或不是同一方、自己人打自己人：都不轉', () => {
    const a = world()
    const run = a.run(dice())
    const [f1, f2] = [a.foe(1), a.foe(2)]
    run.applyStatus(f1, 'tst_guard', { by: f2 })
    expect(run.attack(a.ally(1), f1, { natural: 1, tags: [AREA_TAG] }).guard).toBeUndefined()
    a.ally(2).tags = [...a.ally(2).tags, IGNORE_GUARD]
    expect(run.attack(a.ally(2), f1, { natural: 1 }).guard).toBeUndefined()
    // 自己這一方打他（誤傷）不轉
    expect(run.attack(a.foe(3), f1, { natural: 1 }).guard).toBeUndefined()
    // 給的人退出了
    f2.out = 'down'
    expect(run.attack(a.ally(1), f1, { natural: 1 }).guard).toBeUndefined()
    // 給的人是對面的人（敵人替我方擋？不算）
    const b = world()
    const run2 = b.run(dice())
    run2.applyStatus(b.foe(1), 'tst_guard', { by: b.ally(2) })
    expect(run2.attack(b.ally(1), b.foe(1), { natural: 1 }).guard).toBeUndefined()
  })

  it('「2537」不連鎖：替人擋的人自己也被護衛著，這一擊停在他身上；被偷走的護衛（給的人變成偷的人自己）沒有作用', () => {
    const a = world()
    const run = a.run(dice())
    const [f1, f2, f3] = [a.foe(1), a.foe(2), a.foe(3)]
    run.applyStatus(f1, 'tst_guard', { by: f2 })
    run.applyStatus(f2, 'tst_guard', { by: f3 })
    const hp3 = f3.hp!.now
    expect(run.attack(a.ally(1), f1, { natural: 20 }).guard).toEqual({ from: 'f1', to: 'f2' })
    expect(f3.hp!.now).toBe(hp3)
    // 甲偷走丙身上的護衛：搬到甲身上、給的人是甲 → 沒有人替甲擋；丙也不再被護衛
    fx(run, 'a1', 'f1', { op: 'steal' })
    expect(st(f1, 'tst_guard')).toBeUndefined()
    expect(st(a.ally(1), 'tst_guard')).toMatchObject({ by: 'a1' })
    expect(run.attack(f3, a.ally(1), { natural: 1 }).guard).toBeUndefined()
    expect(run.attack(a.ally(2), f1, { natural: 1 }).guard).toBeUndefined()
  })
})

describe('2538 護衛：同一串效果裡指到原本那個人的跟著改', () => {
  it('「2538」技能的 attack 被擋下：同一串後面 who: target 的效果落在替他挨打的人身上；who: foes（範圍）的一擊不轉', () => {
    const a = world()
    const run = a.run(dice())
    const [f1, f2] = [a.foe(1), a.foe(2)]
    run.applyStatus(f1, 'tst_guard', { by: f2 })
    const last = fx(run, 'a1', 'f1', [{ op: 'attack', hit: 30 }, { op: 'status', status: 'marked' }])
    expect(last.swap).toEqual({ from: 'f1', to: 'f2' })
    expect(st(f2, 'marked')).toBeDefined()
    expect(st(f1, 'marked')).toBeUndefined()
    // 範圍：每個敵人各挨一擊，丙那一擊不轉
    const before = run.beats.length
    fx(run, 'a1', 'f3', { op: 'attack', who: 'foes', hit: 30 })
    expect(run.beats.slice(before).some((b) => b.data?.guard)).toBe(false)
    expect(attackedBy({ beats: run.beats.slice(before) } as BattleRun, 'a1', 'f1')).toBe(true)
  })
})

// ======================================================================
// 嘲諷
// ======================================================================

describe('2539 嘲諷：玩家的目標', () => {
  it('「2539」打得到帶嘲諷的敵人時，其餘敵方目標灰掉（原因寫名字）；battleAct 照擋；選他照常', () => {
    const a = world()
    const run = a.run(dice())
    run.applyStatus(a.foe(2), 'tst_taunt')
    const shoot = optionsFor(a, 'a1').actions.find((x) => x.id === 'shoot')!
    expect(targetOf(shoot, 'f2')!.blocks).toEqual([])
    expect(targetOf(shoot, 'f1')!.blocks).toEqual(['丁在挑釁，這一步只能選他。'])
    expect(targetOf(shoot, 'f3')!.blocks).toEqual(['丁在挑釁，這一步只能選他。'])
    expect(shoot.ok).toBe(true)
    expect(blocked(() => battleAct(a.k, a.state, { action: 'shoot', target: { unit: 'f1' } }))).toEqual(['丁在挑釁，這一步只能選他。'])
    expect(blocked(() => battleAct(a.k, a.state, { action: 'shoot', target: { unit: 'f2' } }))).toEqual([])
  })

  it('「2539」兩個人在嘲諷：兩個都能選、原因列兩個名字；帶 immune:taunt 的人不受影響；打不到帶嘲諷的人（近戰不近身）時不受影響', () => {
    const a = world()
    const run = a.run(dice())
    run.applyStatus(a.foe(2), 'tst_taunt')
    run.applyStatus(a.foe(3), 'tst_taunt')
    const shoot = optionsFor(a, 'a1').actions.find((x) => x.id === 'shoot')!
    expect(targetOf(shoot, 'f1')!.blocks).toEqual(['丁、戊在挑釁，這一步只能選他們。'])
    a.ally(1).tags = [...a.ally(1).tags, IGNORE_TAUNT]
    const free = optionsFor(a, 'a1').actions.find((x) => x.id === 'shoot')!
    expect(free.targets.every((t) => t.blocks.length === 0)).toBe(true)
    // 近戰：丁站第 2 格打不到，丙（第 1 格）照樣能打
    const b = world({ allies: [me({ name: '甲', weapon: 'knife' }, 0), me({ name: '乙' }, 2)] })
    b.run(dice()).applyStatus(b.foe(2), 'tst_taunt')
    const melee = optionsFor(b, 'a1').actions.find((x) => x.id === 'melee')!
    expect(targetOf(melee, 'f1')!.blocks).toEqual([])
    expect(targetRules(b.run(), b.ally(1), [{ target: { unit: 'f2' }, blocks: ['太遠了。'] }, { target: { unit: 'f1' }, blocks: [] }] as never).map((t) => t.blocks)).toEqual([['太遠了。'], []])
  })

  it('「2539」自己這一方的目標、格子、選人的 picks 不受嘲諷影響', () => {
    const a = world()
    const run = a.run(dice())
    run.applyStatus(a.foe(2), 'tst_taunt')
    const out = targetRules(run, a.ally(1), [{ target: { unit: 'a2' }, blocks: [] }, { target: { slot: 2, side: 'foe' }, blocks: [] }, { target: { unit: 'f2' }, blocks: [] }] as never)
    expect(out.map((t) => t.blocks)).toEqual([[], [], []])
    const picks: BattlePick[] = [{ key: 'who', label: '打誰', kind: 'foe', required: true, options: [{ value: 'f1', label: '丙', blocks: [], at: { unit: 'f1' } }] }]
    expect(pickRules(run, a.ally(1), picks)).toEqual(picks)
  })
})

describe('2540 嘲諷：AI 與自動的東西', () => {
  it('「2540」AI 只在打得到的帶嘲諷的人裡挑（鎖定他）；immune:taunt 的照原本挑；aiCandidates 的 reach 不成立時不受影響', () => {
    const a = world()
    const run = a.run(dice())
    run.applyStatus(a.ally(2), 'tst_taunt')
    const f1 = a.foe(1)
    expect(aiCandidates(run, f1, hostiles(run.battle, f1)).map((u) => u.id)).toEqual(['a2'])
    expect(aiCandidates(run, f1, hostiles(run.battle, f1), () => false).map((u) => u.id)).toEqual(['a1', 'a2'])
    expect(aiStep(run, f1)).toBe(true)
    expect(f1.lock).toBe('a2')
    const boss = a.foe(2)
    boss.tags = [...boss.tags, IGNORE_TAUNT]
    expect(aiCandidates(run, boss, hostiles(run.battle, boss)).map((u) => u.id)).toEqual(['a1', 'a2'])
  })

  it('「2540」無人機（summons）與敵人的指揮（enemies）挑目標也走 aiCandidates', () => {
    const src = (p: string) => readFileSync(fileURLToPath(new URL(`../../src/features/${p}`, import.meta.url)), 'utf-8')
    expect(src('summons/auto.ts')).toContain('aiCandidates(run, me,')
    expect(src('enemies/overlays.ts')).toContain('aiCandidates(run,')
    expect(src('enemies/overlays.ts')).toContain('targetBlocks(run, run.standIn(o), chosen)')
  })
})

// ======================================================================
// 潛行
// ======================================================================

describe('2541 潛行：單點指定不到', () => {
  it('「2541」玩家的目標灰掉（原因一句）、battleAct 照擋；選人的 picks 灰掉、選了照擋；immune:stealth 看得穿；自己這一方不受影響', () => {
    const a = world()
    const run = a.run(dice())
    run.applyStatus(a.foe(1), 'tst_stealth')
    const why = '丙潛行中，單點指定不到他（範圍攻擊打得到）。'
    const shoot = optionsFor(a, 'a1').actions.find((x) => x.id === 'shoot')!
    expect(targetOf(shoot, 'f1')!.blocks).toEqual([why])
    expect(targetOf(shoot, 'f2')!.blocks).toEqual([])
    expect(blocked(() => battleAct(a.k, a.state, { action: 'shoot', target: { unit: 'f1' } }))).toEqual([why])
    const picks: BattlePick[] = [
      { key: 'who', label: '打誰', kind: 'foe', required: true, options: [{ value: 'f1', label: '丙', blocks: [], at: { unit: 'f1' } }, { value: 'f2', label: '丁', blocks: [] }] },
      { key: 'way', label: '用法', kind: 'choice', required: false, options: [{ value: 'f1', label: '一', blocks: [] }] },
    ]
    const ruled = pickRules(run, a.ally(1), picks)
    expect(ruled[0]!.options.map((o) => o.blocks)).toEqual([[why], []])
    expect(ruled[1]).toBe(picks[1])
    expect(pickRuleBlocks(run, a.ally(1), picks, { who: 'f1' })).toEqual([why])
    expect(pickRuleBlocks(run, a.ally(1), picks, { who: 'f2', way: 'f1' })).toEqual([])
    expect(targetBlocks(run, a.foe(2), a.foe(1))).toEqual([])
    a.ally(1).tags = [...a.ally(1).tags, SEE_STEALTH]
    expect(targetBlocks(run, a.ally(1), a.foe(1))).toEqual([])
  })

  it('「2541」AI 不挑潛行的人；全部潛行就沒有目標；監視不朝潛行的人開火', () => {
    const a = world()
    const run = a.run(dice())
    run.applyStatus(a.ally(1), 'tst_stealth')
    const f1 = a.foe(1)
    expect(aiCandidates(run, f1, hostiles(run.battle, f1)).map((u) => u.id)).toEqual(['a2'])
    aiStep(run, f1)
    expect(f1.lock).toBe('a2')
    run.applyStatus(a.ally(2), 'tst_stealth')
    expect(aiCandidates(run, a.foe(2), hostiles(run.battle, a.foe(2)))).toEqual([])
    // 監視
    const b = world()
    const r2 = b.run(dice())
    b.ally(1).watch = { action: 'shoot' }
    r2.applyStatus(b.foe(1), 'tst_stealth')
    r2.exposed(b.foe(1))
    r2.flushWatch()
    expect(r2.beats.some((x) => x.tag === 'watch.fire')).toBe(false)
    expect(b.ally(1).watch).toBeDefined()
    r2.exposed(b.foe(2))
    r2.flushWatch()
    expect(r2.beats.some((x) => x.tag === 'watch.fire')).toBe(true)
  })

  it('「2541」範圍（who: foes）照樣打得到潛行的人；反應（who: attacker）不受潛行影響', () => {
    const a = world()
    const run = a.run(dice())
    run.applyStatus(a.foe(1), 'tst_shadow')
    fx(run, 'a1', 'f2', { op: 'attack', who: 'foes', hit: 30 })
    expect(attackedBy(run, 'a1', 'f1')).toBe(true)
    // 甲潛行著去打帶反擊架式的丁：丁照樣打回甲
    const b = world()
    const r2 = b.run(dice())
    r2.applyStatus(b.ally(1), 'tst_shadow')
    r2.applyStatus(b.foe(2), 'tst_counter')
    r2.attack(b.ally(1), b.foe(2), { natural: 1 })
    expect(attackedBy(r2, 'f2', 'a1')).toBe(true)
  })
})

describe('2542 潛行：什麼時候解除', () => {
  it('「2542」沒寫 breaks_on：他自己打出一擊（打沒打中都算）結算完就解除，記一拍、做 on_end；沒有發生的一擊不算', () => {
    const a = world()
    const run = a.run(dice())
    const u = a.ally(1)
    run.applyStatus(u, 'tst_stealth')
    expect(statusRuleOf(a.k.content, 'tst_stealth')!.breaksOn).toEqual([STATUS_BREAK_ATTACK])
    a.foe(1).out = 'down'
    expect(run.attack(u, a.foe(1), { natural: 20 }).aborted).toBe(true)
    expect(st(u, 'tst_stealth')).toBeDefined()
    run.attack(u, a.foe(2), { natural: 1 })
    expect(st(u, 'tst_stealth')).toBeUndefined()
    expect(run.beats.at(-1)).toMatchObject({ tag: 'status.end', data: { target: 'a1', status: 'tst_stealth', broken: 'attack' } })
    expect(run.beats.at(-1)!.text).toContain('潛行解除了')
    expect(a.probe.calls).toEqual([{ user: 'a1', unit: 'a1' }])
  })

  it('「2542」breaks_on 寫行動的標籤：打一擊不解除、做了那個行動才解除（行動開始前就帶著的才算）；寫 [] 做什麼都不解除', () => {
    const a = world()
    const run = a.run(dice())
    const u = a.ally(1)
    run.applyStatus(u, 'tst_hide')
    run.applyStatus(u, 'tst_shadow')
    run.attack(u, a.foe(2), { natural: 1 })
    expect(st(u, 'tst_hide')).toBeDefined()
    expect(st(u, 'tst_shadow')).toBeDefined()
    expect(run.breakStatuses(u, ['reload'], new Set())).toEqual([])
    u.weapons[0]!.mag!.now = 0
    const draft = battleAct(a.k, (optionsFor(a, 'a1'), a.state), { action: 'reload' })
    const after = (draft.changes[0] as Rec).state.units.a1 as BattleUnit
    expect(after.statuses.map((s) => s.id)).toEqual(['tst_shadow'])
    expect(draft.timeline.some((b) => b.tag === 'status.end' && b.data?.broken === 'reload')).toBe(true)
  })
})

// ======================================================================
// 代幣與格式
// ======================================================================

describe('2543 三種都是戰鬥狀態：代幣、驅散、偷取、反轉', () => {
  it('「2543」代幣帶 flags（沒有旗標的不帶）；嘲諷 ↔ 潛行互為相反、護衛沒有相反；反轉、驅散、偷取照 DD4', () => {
    const a = world()
    const run = a.run(dice())
    const f = a.foe(1)
    run.applyStatus(f, 'tst_taunt')
    run.applyStatus(f, 'tst_guard', { by: a.foe(2) })
    run.applyStatus(f, 'marked', { by: a.ally(1) })
    const toks = tokensOf(a, f)
    expect(toks.find((t) => t.id === 'tst_taunt')).toMatchObject({ flags: ['taunt'], flipTo: '潛行' })
    expect(toks.find((t) => t.id === 'tst_guard')).toMatchObject({ flags: ['guard'] })
    expect(toks.find((t) => t.id === 'tst_guard')).not.toHaveProperty('flipTo')
    expect(toks.find((t) => t.id === 'marked')).not.toHaveProperty('flags')
    expect(STATUS_FLAGS).toEqual(['guard', 'taunt', 'stealth'])
    expect(statusFlags(statusRuleOf(a.k.content, 'tst_stealth'))).toEqual(['stealth'])
    // 反轉：挑釁 → 潛行（給的人是做反轉的人）→ 再反轉回來（護衛沒有相反，跳過）
    fx(run, 'a1', 'f1', { op: 'flip' })
    expect(st(f, 'tst_taunt')).toBeUndefined()
    expect(st(f, 'tst_stealth')).toMatchObject({ by: 'a1' })
    expect(st(f, 'tst_guard')).toBeDefined()
    fx(run, 'a1', 'f1', { op: 'flip' })
    expect(st(f, 'tst_taunt')).toBeDefined()
    // 驅散
    fx(run, 'a1', 'f1', { op: 'unstatus', status: 'tst_taunt' })
    fx(run, 'a1', 'f1', { op: 'unstatus', kinds: ['buff'] })
    expect(st(f, 'tst_taunt')).toBeUndefined()
    expect(st(f, 'tst_guard')).toBeUndefined()
    // 偷取：甲偷走潛行（沒寫 kinds 偷增益類的）
    run.applyStatus(f, 'tst_stealth')
    fx(run, 'a1', 'f1', { op: 'steal' })
    expect(st(a.ally(1), 'tst_stealth')).toMatchObject({ by: 'a1' })
    expect(targetBlocks(run, f, a.ally(1))).toHaveLength(1)
  })
})

describe('2544 格式', () => {
  const validate = (entry: Rec): string[] => createKernel([]).content.validate('battle_status', [entry]).map((m) => m.replace(`battle_status/${String(entry.id)}：`, ''))
  const base = { id: 'x', name: 'X', desc: 'X。', until: 'battle_end', kind: 'buff' }
  it('「2544」guard、taunt、stealth 是布林；breaks_on 是不重複的字；charges 可以和 guard 一起寫；statusRuleOf 照抄（潛行沒寫 breaks_on 是 [attack]）', () => {
    expect(validate({ ...base, guard: true, charges: 2 })).toEqual([])
    expect(validate({ ...base, taunt: 1 })).toEqual(['taunt 要是布林值'])
    expect(validate({ ...base, stealth: 'yes' })).toEqual(['stealth 要是布林值'])
    expect(validate({ ...base, stealth: true, breaks_on: 'attack' })[0]).toMatch(/^breaks_on 要是字的陣列/)
    expect(validate({ ...base, stealth: true, breaks_on: ['attack', 'attack'] })).toEqual(['breaks_on 有重複的字'])
    expect(validate({ ...base, charges: 2 })).toEqual(['charges 要和 on_turn_start、on_attacked、on_hit_taken、on_missed、guard 其中一個一起寫（觸發或擋下才會用掉；on_missed 是沒打中也算一次）'])
    const k = createKernel([])
    k.content.loadPack({ id: 'x', content: { battle_status: [{ ...base, id: 's1', stealth: true }, { ...base, id: 's2', stealth: true, breaks_on: [] }, { ...base, id: 's3', guard: true, breaks_on: ['group:item'] }] } } as unknown as ContentPack)
    expect(statusRuleOf(k.content, 's1')).toMatchObject({ stealth: true, breaksOn: ['attack'] })
    expect(statusRuleOf(k.content, 's2')!.breaksOn).toEqual([])
    expect(statusRuleOf(k.content, 's3')).toMatchObject({ guard: true, breaksOn: ['group:item'] })
  })

  it('「2544」欄位表的三個示範（bodyguard、taunting、cloaked）照格式', () => {
    const t = JSON.parse(readFileSync(fileURLToPath(new URL('../../data/schemas/battle_status.json', import.meta.url)), 'utf-8')) as Rec
    for (const key of ['guard', 'taunt', 'stealth', 'breaks_on']) expect(t.properties[key], key).toBeDefined()
    const ex = (t.examples as Rec[]).filter((x) => ['bodyguard', 'taunting', 'cloaked'].includes(x.id))
    expect(ex.map((x) => x.id).sort()).toEqual(['bodyguard', 'cloaked', 'taunting'])
    for (const x of ex) expect(validate(x), x.id).toEqual([])
  })
})

// ======================================================================
// GDD4-1、UT1、UT2
// ======================================================================

describe('2545 GDD4-1：buff 沒寫 kind', () => {
  it('「2545」做的人和目標不同一方算 debuff、同一方是 buff；寫了的照寫的', () => {
    const a = world()
    const run = a.run(dice())
    expect(buffKindOf(undefined, a.ally(1), a.foe(1))).toBe('debuff')
    expect(buffKindOf(undefined, a.ally(1), a.ally(2))).toBe('buff')
    expect(buffKindOf('mark', a.ally(1), a.foe(1))).toBe('mark')
    expect(buffKindOf('buff', a.ally(1), a.foe(1))).toBe('buff')
    const B = { op: 'buff', name: '測試', turns: 2, mods: [{ kind: 'hit', value: -1 }] }
    fx(run, 'a1', 'f1', { ...B, id: 'b_on_foe' })
    fx(run, 'a1', 'a2', { ...B, id: 'b_on_mate' })
    fx(run, 'a1', 'f1', { ...B, id: 'b_written', kind: 'buff' })
    expect(unitBuffs(a.foe(1)).find((b) => b.id === 'b_on_foe')).toMatchObject({ kind: 'debuff' })
    expect(unitBuffs(a.ally(2)).find((b) => b.id === 'b_on_mate')).not.toHaveProperty('kind')
    expect(unitBuffs(a.foe(1)).find((b) => b.id === 'b_written')).not.toHaveProperty('kind')
    expect(tokensOf(a, a.foe(1)).find((t) => t.id === 'b_on_foe')).toMatchObject({ kind: 'debuff' })
  })
})

describe('2546 UT1：回合開始的發作拍帶 data.turnStart', () => {
  it('「2546」流血、燃燒、load_dot 的拍都帶 turnStart: true；失去回合的人，失去之前的發作也帶；回合開始以外的拍不帶', () => {
    const a = world()
    const run = a.run(dice())
    const f = a.foe(1)
    run.applyStatus(f, 'bleeding', { by: a.ally(1) })
    run.applyStatus(f, 'burning', { by: a.ally(1) })
    run.applyStatus(f, LOAD_DOT, { by: a.ally(1), dose: { load: 2 } })
    const from = run.beats.length
    beginTurn(run, f)
    const beats = run.beats.slice(from)
    const fired = beats.filter((b) => b.tag !== 'turn')
    expect(fired.map((b) => b.tag)).toEqual(['damage', 'damage', 'load'])
    // M7-small-1 GDD7-12 (b)：load_dot 的劑量拍也帶 data.status
    expect(fired.map((b) => b.data?.status)).toEqual(['bleeding', 'burning', LOAD_DOT])
    for (const b of fired) expect(b.data, b.text).toMatchObject({ turnStart: true })
    expect(beats.find((b) => b.tag === 'turn')!.data).not.toHaveProperty('turnStart')
    expect(run.beats.slice(0, from).some((b) => b.data?.turnStart)).toBe(false)
    // 失去回合
    const g = a.foe(2)
    run.applyStatus(g, 'frozen')
    run.applyStatus(g, 'bleeding')
    const at = run.beats.length
    expect(beginTurn(run, g)).toBe(false)
    const lost = run.beats.slice(at)
    expect(lost.find((b) => b.data?.status === 'bleeding')!.data).toMatchObject({ turnStart: true })
    expect(lost.some((b) => b.tag === 'turn.skip')).toBe(true)
  })
})

describe('2547 UT2：反轉過的 buff 代幣帶 flipped', () => {
  it('「2547」buff 反轉一次帶 flipped: true，再反轉回來就沒有', () => {
    const a = world()
    const run = a.run(dice())
    const f = a.foe(1)
    fx(run, 'f2', 'f1', { op: 'buff', id: 'b_up', name: '增幅', turns: 3, mods: [{ kind: 'hit', value: 2 }] })
    expect(tokensOf(a, f).find((t) => t.id === 'b_up')).not.toHaveProperty('flipped')
    fx(run, 'a1', 'f1', { op: 'flip' })
    expect(tokensOf(a, f).find((t) => t.id === 'b_up')).toMatchObject({ name: '反增幅', flipped: true })
    fx(run, 'a1', 'f1', { op: 'flip' })
    expect(tokensOf(a, f).find((t) => t.id === 'b_up')).not.toHaveProperty('flipped')
    // 戰鬥狀態的代幣沒有 flipped（反轉是換成另一個狀態）
    run.applyStatus(f, 'tst_taunt')
    fx(run, 'a1', 'f1', { op: 'flip', status: 'tst_taunt' })
    expect(tokensOf(a, f).find((t) => t.id === 'tst_stealth')).not.toHaveProperty('flipped')
  })
})

// ======================================================================
// GNS-1：說悄悄話（日常）
// ======================================================================

const WHISPER_DAILY = {
  kind: 'whisper', on: 'scene_end',
  do: [{ kind: 'condition', id: 'cd_whisper', vs: '$with' }],
  fit_min: 60, fit_do: [{ kind: 'npc_news', npc: '$with', tell: true }],
}
const NIGHT_WHISPER = { id: 'nt_whisper', name: '說悄悄話', branch: 'common', tier: 2, tag: 'tg_a', outside: { cap: 1, kind: 'daily', daily: WHISPER_DAILY } }
const WHISPER_ROW = (CORE_PACK.content as Rec).condition_def.find((r: Rec) => r.id === 'cd_whisper')

describe('2548 GNS-1：暫時狀態的 vs、被動效果的 check.vs', () => {
  const make = () =>
    makeWorldGame({
      seed: 5,
      actors: [makeActor({ id: 'npc_ann', role: 'npc', name: '安' }), makeActor({ id: 'npc_bo', role: 'npc', name: '波' })],
      patch: { time: { day: 3, hour: 10, minute: 0 } },
    }).game
  const parts = (g: ReturnType<typeof make>, skill: string, target?: string) =>
    checkParts(g.k.stats, g.state, 'pc', { attr: 'charm', skill, tags: [], ...(target ? { target } : {}) } as never).filter((p) => p.source === 'condition').map((p) => [p.label, p.value])

  it('「2548」枕邊話（cd_whisper）在規則資料裡：下一次調查或交涉 +2；vs 只對那個人的檢定算，別人、沒有對象的檢定不算', () => {
    expect(WHISPER_ROW).toMatchObject({ name: '枕邊話', once: [{ check: { skills: ['investigate', 'negotiate'] }, amount: 2 }] })
    const g = make()
    const res = g.k.effects.resolve([{ kind: 'condition', id: 'cd_whisper', vs: 'npc_ann' }], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(res.errors).toEqual([])
    expect(res.lines.join()).toContain('只對安')
    g.commit({ kind: 'action', action: 'test.fx', location: clone(g.state.location), party: [], timeline: [], changes: res.changes, outcome: { result: 'ok', summary: '測試' } })
    expect((g.state.actors.pc!.ext.condition as Rec).cd_whisper).toMatchObject({ vs: 'npc_ann' })
    expect(parts(g, 'negotiate', 'npc_ann')).toEqual([['枕邊話（下一次）', 2]])
    expect(parts(g, 'investigate', 'npc_ann')).toEqual([['枕邊話（下一次）', 2]])
    expect(parts(g, 'negotiate', 'npc_bo')).toEqual([])
    expect(parts(g, 'negotiate')).toEqual([])
  })

  it('「2548」格式：vs 要是角色、不能是自己、那一列要有檢定的效果；沒寫 vs 的照舊對誰都算', () => {
    const g = make()
    const v = (e: Rec) => g.k.effects.validate([e], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(v({ kind: 'condition', id: 'cd_whisper', vs: 'nobody' }).join()).toContain('查不到 nobody 這個角色')
    expect(v({ kind: 'condition', id: 'cd_whisper', vs: 'pc' }).join()).toContain('vs 不能是落在的那個人自己')
    expect(v({ kind: 'condition', id: 'cd_whisper', vs: 3 }).join()).toContain('vs 要是角色的 id')
    expect(v({ kind: 'condition', id: 'cd_pinned', vs: 'npc_ann' }).join()).toContain('沒有檢定的效果')
    const res = g.k.effects.resolve([{ kind: 'condition', id: 'cd_whisper' }], effectCtx(g.k, g.state, { source: 'builtin' }))
    g.commit({ kind: 'action', action: 'test.fx', location: clone(g.state.location), party: [], timeline: [], changes: res.changes, outcome: { result: 'ok', summary: '測試' } })
    expect(parts(g, 'negotiate', 'npc_bo')).toEqual([['枕邊話（下一次）', 2]])
    expect(parts(g, 'negotiate')).toEqual([['枕邊話（下一次）', 2]])
  })
})

// ---- 成人場景的小世界（scene、condition、abilities；沒有 npcs：npc_news 沒有人註冊，那一筆略過） ----

const POSITIONS = [{
  id: 'pos_face', name: '面對面', people: 2, roles: [{ id: 'a', upper: true }, { id: 'b', upper: false }], mult: { a: 1, b: 1 }, initiative_drift: 0, tags: [], unlocked_by: null,
  links: [{ from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['a', 'hand_l'], to: ['b', 'chest'] }],
}]
const SCENE_PACK = {
  id: 'dd7_scene',
  content: {
    night_skill: [{ id: 'nt_a', name: '搭手', tag: 'tg_a', scene: { ap: 1, my_part: ['hand_l'], their_part: ['chest'], on_use: { fit: 1 }, link: {} } }, NIGHT_WHISPER],
    position: POSITIONS, item: [], tendency_tag: [{ id: 'tg_a', name: '支配', axis: 'relation' }],
    condition_def: [WHISPER_ROW],
  },
} as unknown as ContentPack
const AFFINITY = testMeter({ kind: 'affinity', owner: 'test', name: '親密度', min: -100, max: 100, keyed: 'npc' })
const BRIDGE = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
const KNOWS = { scene: { skills: ['nt_a', 'nt_whisper'], positions: [] }, abilities: { learned: [], equipped: ['night:nt_whisper'], spent: {} } }
function sceneGame(o: { pcExt?: Rec; features?: Feature[] } = {}) {
  const person = (id: string, name: string) => makeActor({ id, name, role: 'npc', gender: 'female', ext: { bridge: BRIDGE, scene: { skills: [], positions: [] } } })
  return makeGame({
    features: [characterFeature, lewdFeature, meterFeature(AFFINITY), sceneFeature, conditionFeature, abilitiesFeature, ...(o.features ?? [])],
    content: [SCENE_PACK, METER_CONTENT],
    pc: { ext: { bridge: BRIDGE, ...KNOWS, ...(o.pcExt ?? {}) } },
    actors: [person('npc_ann', '安'), person('npc_bo', '波')],
  }).game
}
type SceneGame = ReturnType<typeof sceneGame>
const raw = (g: SceneGame): SceneRaw => sceneRawOf(g.state)!
function playScene(g: SceneGame, fit: number) {
  g.launch('scene', { with: ['npc_ann'], nature: 'mutual', mode: 'full' }, { by: 'test' })
  for (const id of Object.keys(raw(g).pairs)) raw(g).pairs[id]!.fit = fit
  return g.commit(sceneAct(g.k, g.state, { kind: 'stop' } as SceneInput, {}))[0]!
}

describe('2549 GNS-1：技能的 daily.on: scene_end、npc_news 的 tell', () => {
  it('「2549」成人場景結束：主角裝著的技能做 do（$with 換成這一場的對象），結束的報告多那一行；沒裝的不做', () => {
    const g = sceneGame()
    const r = playScene(g, 70)
    const meta = (g.state.actors.pc!.ext.condition as Rec | undefined)?.cd_whisper
    expect(meta).toMatchObject({ vs: 'npc_ann' })
    expect(g.state.actors.pc!.conditions.some((c) => c.id === 'cd_whisper')).toBe(true)
    expect((r.narration?.results ?? []).some((x) => x.startsWith('說悄悄話：'))).toBe(true)
    const off = sceneGame({ pcExt: { abilities: { learned: [], equipped: [], spent: {} } } })
    playScene(off, 70)
    expect(off.state.actors.pc!.conditions.some((c) => c.id === 'cd_whisper')).toBe(false)
  })

  it('「2549」契合到了 fit_min 才做 fit_do（npc_news tell：聽到他最舊的一則沒聽過的近況、寫進他的 npc_news）；沒有近況就跳過；失憶的場景整個不做', () => {
    const g = makeWorldGame({
      seed: 7, content: [{ id: 'dd7_night', content: { night_skill: [NIGHT_WHISPER] } } as unknown as ContentPack],
      actors: [makeActor({ id: 'npc_ann', role: 'npc', name: '安' })],
      patch: { time: { day: 3, hour: 10, minute: 0 } },
    }).game
    const pc = g.state.actors.pc!
    pc.ext = { ...pc.ext, scene: { skills: ['nt_whisper'] }, abilities: { learned: [], equipped: ['night:nt_whisper'], spent: {} } }
    const npcs = (g.state.ext.npcs ?? {}) as Rec
    g.state.ext.npcs = { ...npcs, news: { npc_ann: [{ at: { day: 1, hour: 8, minute: 0 }, what: 'news', text: '她最近在學做菜。' }, { at: { day: 2, hour: 8, minute: 0 }, what: 'news', text: '她換了工作。' }] } }
    const end = (result: Rec) => endActivity(g.k, { state: g.state, kind: 'scene', id: 's1', origin: { by: 'test' }, outcome: 'stop', result })
    // 契合 70（合拍以上）：狀態與近況都有
    const hi = end({ with: 'npc_ann', fit: 70 })
    expect(hi.changes).toContainEqual({ op: 'actor.ext', id: 'npc_ann', key: 'npc_news', value: { text: '她最近在學做菜。', upto: { day: 1, hour: 8, minute: 0 } } })
    expect(hi.changes.some((c) => c.op === 'actor.condition' && (c as Rec).condition === 'cd_whisper')).toBe(true)
    expect(hi.lines).toContain('說悄悄話：近況：她最近在學做菜。')
    // 多人的場景看 pairs[對象].fit
    const pair = end({ with: 'npc_ann', fit: 90, pairs: { npc_ann: { fit: 40 } } })
    expect(pair.changes.some((c) => c.op === 'actor.ext' && (c as Rec).key === 'npc_news')).toBe(false)
    // 契合 40：只有狀態
    const lo = end({ with: 'npc_ann', fit: 40 })
    expect(lo.changes.some((c) => c.op === 'actor.ext' && (c as Rec).key === 'npc_news')).toBe(false)
    expect(lo.changes.some((c) => c.op === 'actor.condition')).toBe(true)
    // 失憶、沒有對象、對象是主角自己：都不做
    for (const result of [{ with: 'npc_ann', fit: 90, amnesia: true }, { fit: 90 }, { with: 'pc', fit: 90 }, { with: 'nobody', fit: 90 }]) {
      expect(sceneEndChanges(g.k, g.state, result), JSON.stringify(result)).toBeUndefined()
    }
    // 聽過的不再聽：upto 之後的下一則；都聽過了就只剩狀態（提醒一句）
    g.state.actors.npc_ann!.ext.npc_news = { text: '她最近在學做菜。', upto: { day: 1, hour: 8, minute: 0 } }
    expect(end({ with: 'npc_ann', fit: 70 }).lines).toContain('說悄悄話：近況：她換了工作。')
    g.state.actors.npc_ann!.ext.npc_news = { text: '她換了工作。', upto: { day: 2, hour: 8, minute: 0 } }
    const none = end({ with: 'npc_ann', fit: 70 })
    expect(none.changes.some((c) => c.op === 'actor.ext' && (c as Rec).key === 'npc_news')).toBe(false)
    expect(none.changes.some((c) => c.op === 'actor.condition')).toBe(true)
  })

  it('「2549」npc_news 的格式：tell 只能是 true、寫了 tell 不寫 text；daily 的 on、do、fit_min、fit_do 的形狀；效果的格式在 ready 時查', () => {
    const g = makeWorldGame({ seed: 3 }).game
    const v = (e: Rec) => g.k.effects.validate([e], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(v({ kind: 'npc_news', npc: 'npc_ann', tell: true })).toEqual([])
    expect(v({ kind: 'npc_news', npc: 'npc_ann', tell: false }).join()).toContain('tell 只能寫 true')
    expect(v({ kind: 'npc_news', npc: 'npc_ann', tell: true, text: '一句。' }).join()).toContain('寫了 tell 就不寫 text')
    expect(v({ kind: 'npc_news', npc: 'npc_ann', when: 1, text: '一句。' }).join()).toContain('when：沒有這個欄位')
    expect(dailyTriggerProblems(WHISPER_DAILY)).toEqual([])
    expect(dailyTriggerProblems({ kind: 'surgery' })).toEqual([])
    expect(dailyTriggerProblems({ on: 'battle_end', do: [{ kind: 'x' }] })).toEqual(['daily.on 只能是 scene_end'])
    expect(dailyTriggerProblems({ on: 'scene_end' })).toEqual(['daily.on 要配 do 或 fit_do（要做的效果）'])
    expect(dailyTriggerProblems({ on: 'scene_end', do: [] })).toEqual(['daily.do 要是效果的陣列（至少一筆，每一筆是物件）'])
    expect(dailyTriggerProblems({ on: 'scene_end', do: [{ kind: 'x' }], fit_min: 101 })).toEqual(['daily.fit_min 要是 0～100 的整數（和對象的契合到了這個值才做 fit_do）', 'daily.fit_min 與 daily.fit_do 要一起寫'])
    expect(dailyTriggerProblems({ do: [{ kind: 'x' }] })).toEqual(['daily.do 要和 daily.on 一起寫（什麼時候做）'])
    // ready：效果寫錯的技能整份內容載入不過
    const bad = { ...NIGHT_WHISPER, outside: { cap: 1, kind: 'daily', daily: { ...WHISPER_DAILY, do: [{ kind: 'condition', id: 'no_such_row', vs: '$with' }] } } }
    expect(() => makeWorldGame({ seed: 3, content: [{ id: 'bad', content: { night_skill: [bad] } } as unknown as ContentPack] })).toThrow(/night:nt_whisper：daily\.do\[0\]/)
  })

  it('「2549」夜課逐筆清單 45／45：dev/work/M7-night-skills.md 第 12 節', () => {
    const doc = readFileSync(fileURLToPath(new URL('../../../dev/work/M7-night-skills.md', import.meta.url)), 'utf-8')
    expect(doc).toContain('## 12. 逐筆清單（45／45 寫得出）')
    expect(doc).not.toContain('**沒有接**（問題 GNS-1）')
  })
})
