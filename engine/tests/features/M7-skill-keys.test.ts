// 驗收測試：dev/work/M7-skill-keys.md（cpp-architect）。補技能資料寫不出來的小鍵（K1～K13），鍵補好之後把資料寫進正式資料。
// 用「正式資料」（engine/data/rules/abilities.json、paths.json、battle_statuses.json、skills.json）載入：槍手、掮客、改造師、潛網者、機師、名媛六棵樹。
// 規格：docs/content/SKILL_TREES.md 各技能的原文與消耗欄；docs/systems/FIXER.md 第 7 節；COMMISSIONS 6.4 節；NETRUNNING 第 2 節；dev/work/skill-gaps.md（B 類、使用者 2026-12-05 的裁決）；
// dev/adr/0031（這一批的取捨）。不變式 1880～1897（dev/invariants.md）。
// 快駭程式是測試自帶的最小假資料；骰面用 fixDice 釘死（第一顆是檢定的 d20）；內容裡沒寫的骰面一律 3。

import { describe, expect, it } from 'vitest'
import abilitiesJson from '../../data/rules/abilities.json'
import pathsJson from '../../data/rules/paths.json'
import statusesJson from '../../data/rules/battle_statuses.json'
import skillsJson from '../../data/rules/skills.json'
import { CORE_PACK } from '../../data'
import type { BattleInput, BattleOptions, BattleSetup, BattleUnit, ContentPack, Feature, GameState, Kernel, TimelineBeat } from '../../src'
import {
  BattleBlocked, BattleRun, DISMISSED, actionTarget, aiStep, battleAct, battleOptions, beginTurn, clone, createKernel, moveBlock, otherSide, performAction, readyFeatures,
  revealed, setupBattle, unitsOf,
} from '../../src'
import { allFeatures } from '../../src/features'
import { abilitiesFeature, movesFor } from '../../src/features/abilities'
import { applySet } from '../../src/features/abilities/format'
import { AWAY_ROLL, awayRules, sumOf } from '../../src/features/away'
import { AUX_ROLL, auxSum } from '../../src/features/commission'
import { combatFeature } from '../../src/features/combat'
import { cyberwareFeature } from '../../src/features/cyberware'
import { deckFeature } from '../../src/features/deck'
import { hackFeature } from '../../src/features/hack'
import { medicalFeature } from '../../src/features/medical'
import { netcombatFeature } from '../../src/features/netcombat'
import { capOf, recruitBlock, rosterCap, rosterFeature, rosterView } from '../../src/features/roster'
import { summonsFeature } from '../../src/features/summons'
import { enemyUnit, fixDice, laceUnit, makeActor, makeGame, makeState, netAvatar, partyUnit, testWeapon } from '../../src/testkit'
import { arena as coreArena, duel, netDuel } from '../helpers/battle'

type Rec = Record<string, unknown>
type Entry = Rec & { id: string; path?: string }

// =====================================================================================================================
// 正式資料與場地
// =====================================================================================================================

const TREES = ['gunner', 'fixer', 'medic', 'netrunner', 'pilot', 'socialite']
const ABILITIES = (abilitiesJson as unknown as Entry[]).filter((a) => TREES.includes(a.path!))
const PATHS = (pathsJson as unknown as Entry[]).filter((p) => TREES.includes(p.id))
const byId = new Map((abilitiesJson as unknown as Entry[]).map((a) => [a.id, a]))
const nameOf = (id: string): string => byId.get(id)!.name as string

const G = (s: string) => `sk_gunner_${s}`
const F = (s: string) => `sk_fixer_${s}`
const M = (s: string) => `sk_medic_${s}`
const N = (s: string) => `sk_netrunner_${s}`
const P = (s: string) => `sk_pilot_${s}`
const S = (s: string) => `sk_socialite_${s}`

const prog = (id: string, cls: string, more: Rec = {}): Entry => ({ id, name: id, desc: `${id}。`, class: cls, grades: [1, 2, 3, 4], ram: 2, ap: 1, target: 'foe', do: [{ op: 'load', amount: 4, type: 'neural' }], ...more })
/** 快駭：神經類（3 RAM、追蹤 2）與裝置類但會灌感載（2 RAM）：謝謝招待只聽神經類的過載。 */
const QUICKHACKS = [prog('qh_noise', 'neural', { ram: 3, trace: 2 }), prog('qh_zap', 'device')]
const FORMAL: ContentPack = {
  id: 'skill_keys_formal',
  content: { skill: structuredClone(skillsJson), battle_status: structuredClone(statusesJson), path: structuredClone(PATHS), ability: structuredClone(ABILITIES), quickhack: QUICKHACKS },
} as unknown as ContentPack

const BASE: Feature[] = [combatFeature, deckFeature, netcombatFeature, hackFeature, summonsFeature, abilitiesFeature, rosterFeature, medicalFeature, cyberwareFeature]

interface Arena {
  k: Kernel
  state: GameState
  battle: ReturnType<typeof setupBattle>['battle']
  run(dice?: number[]): BattleRun
  a(i: number): BattleUnit
  f(i: number): BattleUnit
}
const raw = (u: unknown) => ({ from: 'unit', unit: u as Rec })
interface FieldOpts { mode?: 'meat' | 'net'; grade?: number; state?: GameState; more?: Partial<BattleSetup> }
/** 不經過提交的一場戰鬥（正式資料、BASE 的功能）：state.battle 就是 arena.battle，行動直接改它。 */
function field(allies: unknown[], foes: unknown[], o: FieldOpts = {}): Arena {
  const k = createKernel(BASE)
  k.content.loadPack(FORMAL)
  readyFeatures(k)
  const state = o.state ?? makeState()
  const s = { mode: o.mode ?? 'meat', grade: o.grade ?? 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: allies.map(raw), foes: foes.map(raw), ...(o.mode === 'net' ? { field: { trace: 20 } } : {}), ...o.more } as BattleSetup
  const battle = clone(setupBattle(k, state, s).battle)
  state.battle = battle
  return {
    k, state, battle,
    run: (dice) => (dice ? fixDice(new BattleRun(k, state, battle), dice) : new BattleRun(k, state, battle)),
    a: (i) => battle.units[`a${i}`]!,
    f: (i) => battle.units[`f${i}`]!,
  }
}

const NET = () => ({ sync: 'standard', sync_max: 'full', broken: [] as string[] })
const DECK = () => ({ grade: 2, firewall: 12, slots: [] as string[], constructs: [] as unknown[] })
const AP = { now: 20, max: 20, regen: 3 }
const SKILLS = { interface: 4, composure: 2, negotiate: 2, seduce: 2, perform: 2, medicine: 3, firearms: 2, piloting: 2 }
/** 現實的我：技能照 ids 裝著、樹階照 tiers。 */
const meatUnit = (i: number, tiers: Record<string, number>, ids: string[], o: Rec = {}) =>
  partyUnit(i, 1, { ap: { ...AP }, skills: { ...SKILLS }, ext: { abilities: { equipped: ids, tiers } }, ...o } as never)
/** 內海的我：有甲板（才有 RAM）、技能照 ids 裝著。 */
const netUnit = (i: number, tiers: Record<string, number>, ids: string[], o: Rec = {}) =>
  netAvatar(i, 1, { ap: { ...AP }, skills: { ...SKILLS }, ext: { abilities: { equipped: ids, tiers }, net: NET(), deck: DECK() }, ...o } as never)
const quiet = { ap: { now: 0, max: 0, regen: 0 } }
const lace = (o: Rec = {}) => laceUnit('minion', 1, { evade: 0, ...quiet, ext: { net: NET(), deck: DECK() }, ...o } as never)
const thug = (o: Rec = {}) => enemyUnit('minion', 1, { ...quiet, ...o } as never)

const turnTo = (a: Arena, id: string): BattleUnit => {
  a.battle.turn = a.battle.order.indexOf(id)
  const u = a.battle.units[id]!
  u.control = 'player'
  return u
}
const options = (a: Arena): BattleOptions => battleOptions(a.k, a.state)!
const opt = (a: Arena, id: string) => options(a).actions.find((x) => x.id === id)
const FILL = Array(300).fill(3)
/** 做一個行動（走核心的 performAction）：骰面釘死，沒寫的用 3。回傳這一步的每一拍。 */
function doAct(a: Arena, who: string, input: BattleInput, dice: number[] = []): TimelineBeat[] {
  const run = a.run([...dice, ...FILL])
  performAction(run, run.unit(who), a.k.battle.getAction(input.action)!, input.target ?? null, input)
  run.settle()
  return run.beats
}
/** 走 battleAct（核心的完整檢查）：被擋下回傳原因，做得到回傳空的。 */
const reasons = (a: Arena, input: BattleInput): string[] => {
  try {
    battleAct(a.k, a.state, input)
    return []
  } catch (e) {
    if (e instanceof BattleBlocked) return e.reasons
    throw e
  }
}
const texts = (beats: TimelineBeat[]): string => beats.map((b) => b.text).join('\n')
const buffOf = (u: BattleUnit, id: string) => ((u.ext.abilities as { buffs?: Array<Rec & { id: string; turns: number }> }).buffs ?? []).find((b) => b.id === id)
const statusIds = (u: BattleUnit) => u.statuses.map((s) => s.id)
const labelOf = (r: { parts: Array<{ label: string; value: number }> }, label: string) => r.parts.find((p) => p.label === label)?.value

// =====================================================================================================================
// K1（DJ）兩欄的目標種類可以不同
// =====================================================================================================================

describe('K1（1880）：同一個技能的現實欄與內海欄可以選不同的目標種類', () => {
  const SIX = [G('watch_me'), G('covering_retreat'), P('ram_in'), P('swarm'), S('city_fall'), S('curtain_call')]

  it('被擋下的 6 筆搬進正式資料：內海欄不是 pending、消耗照戰場分（use.meat、use.net 都有）；現實與內海的目標種類不同（行動的 targetIn 照這一場的戰場回答）', () => {
    const meat = field([meatUnit(1, {}, [])], [thug()])
    const net = field([netUnit(1, {}, [])], [lace()], { mode: 'net' })
    for (const id of SIX) {
      const ab = byId.get(id)!
      expect((ab.net as Rec).pending, id).toBeUndefined()
      expect((ab.use as Rec).meat, id).toBeDefined()
      expect((ab.use as Rec).net, id).toBeDefined()
      const def = meat.k.battle.getAction(id)!
      expect(actionTarget(def, meat.run()), id).not.toBe(actionTarget(def, net.run()))
    }
  })

  it('battleOptions 的 target 照戰場：看我的！現實打一個敵人（foe）、內海不用選（none）；撞過去！現實是自己的一台（overlay）、內海是敵人（foe，列得出敵人）', () => {
    const m = field([meatUnit(1, { gunner: 1, pilot: 2 }, [G('watch_me'), P('ram_in')])], [thug()])
    turnTo(m, 'a1')
    expect(opt(m, G('watch_me'))!.target).toBe('foe')
    expect(opt(m, P('ram_in'))!.target).toBe('overlay')
    const n = field([netUnit(1, { gunner: 1, pilot: 2 }, [G('watch_me'), P('ram_in')])], [lace()], { mode: 'net' })
    turnTo(n, 'a1')
    const watch = opt(n, G('watch_me'))!
    expect(watch.target).toBe('none')
    expect(watch.targets).toEqual([])
    const ram = opt(n, P('ram_in'))!
    expect(ram.target).toBe('foe')
    expect(ram.targets.map((t) => t.target)).toContainEqual({ unit: 'f1' })
    // 內海的看我的！：不用選目標，掛上「看我的！」（第一次攻擊命中 +1）
    doAct(n, 'a1', { action: G('watch_me') })
    expect(buffOf(n.a(1), 'watch_me')).toBeDefined()
  })

  it('AI 讀的也是這一場的目標種類（核心 actionTarget）：現實是 none 的行動，內海照樣挑得到目標', () => {
    const SHOT = 'k1_stub.shot'
    const stub: Feature = {
      id: 'k1_stub',
      install(k) {
        k.battle.action({
          id: SHOT, owner: 'k1_stub', name: '照戰場', desc: '現實不用選目標；內海打一個敵人。', group: 'skill', target: 'none',
          targetIn: (v) => (v.mode.layer === 'net' ? 'foe' : 'none'),
          cost: () => ({ ap: 1 }),
          targets: (v, u) => unitsOf(v.battle, otherSide(u.side)).map((t) => ({ target: { unit: t.id }, blocks: [] })),
          run: (run, u, target) => {
            run.say(`${u.name}照戰場做了一次。`, 'skill', { unit: u.id, at: target && 'unit' in target ? target.unit : null })
          },
          aiScore: () => 1,
        })
      },
    }
    const step = (setup: BattleSetup): unknown => {
      const a = coreArena(setup, [stub])
      const run = a.run(FILL)
      const f1 = a.foe(1)
      f1.uses['turn:ai_moved'] = 1
      f1.ap.now = 2
      expect(aiStep(run, f1)).toBe(true)
      return run.beats.find((b) => b.data?.at !== undefined)?.data?.at
    }
    expect(step(duel([partyUnit(1)], [enemyUnit('minion')]))).toBeNull()
    expect(step(netDuel([netAvatar(1)], [laceUnit()]))).toBe('a1')
    // 玩家那一邊：battleOptions 的 target 與目標清單照戰場
    const m = coreArena(duel([partyUnit(1)], [enemyUnit('minion')]), [stub])
    m.state.battle = m.battle
    m.battle.turn = m.battle.order.indexOf('a1')
    const mo = battleOptions(m.k, m.state)!.actions.find((x) => x.id === SHOT)!
    expect([mo.target, mo.targets.length]).toEqual(['none', 0])
    const n = coreArena(netDuel([netAvatar(1)], [laceUnit()]), [stub])
    n.state.battle = n.battle
    n.battle.turn = n.battle.order.indexOf('a1')
    const no = battleOptions(n.k, n.state)!.actions.find((x) => x.id === SHOT)!
    expect([no.target, no.targets.map((t) => t.target)]).toEqual(['foe', [{ unit: 'f1' }]])
  })
})

// =====================================================================================================================
// K2、K3、K7：代理（每一項各自的價錢、買情報攤開敵方、黑市門路）
// =====================================================================================================================

describe('K2、K3、K7（1881、1882、1886）：代理三選一各有價錢；買情報攤開敵方；黑市門路打八折、守衛程式 4 回合', () => {
  const broker = (ids: string[]) => netUnit(1, { fixer: 2 }, [F('face'), F('proxy'), ...ids])
  /** 錢是池（現金）：測試的單位沒有角色，直接給池 */
  const world = (ids: string[], cash: number): Arena => {
    const a = field([broker(ids), netUnit(2, {}, [])], [lace(), lace()], { mode: 'net', grade: 3 })
    a.a(1).pools.cash = { now: cash, max: cash, regen: 0 }
    turnTo(a, 'a1')
    return a
  }
  const howOf = (a: Arena) => opt(a, F('proxy'))!.picks.find((p) => p.key === 'how')!.options

  it('K2：用法的名字接算好的價錢（等級 3：情報 900、守衛 1,200、回填 600）；付不起的那一項灰掉、寫缺多少；各扣各的錢', () => {
    const a = world([], 1000)
    const how = howOf(a)
    expect(how.map((o) => o.label)).toEqual(['買情報（900 C$）', '租守衛程式（1,200 C$）', '回填 RAM（600 C$）'])
    expect(how.map((o) => o.blocks.length > 0)).toEqual([false, true, false])
    expect(how[1]!.blocks.join('')).toBe('現金不夠（要 1200，現在 1000）。')
    // 行動本身的花費照這一步選的那一項
    expect(opt(a, F('proxy'))!.cost).toEqual({ ap: 1 })
    doAct(a, 'a1', { action: F('proxy'), target: { unit: 'a2' }, pick: { how: 'refill' } })
    expect(a.a(1).pools.cash!.now).toBe(400)
    // 錢不夠還是做下去：被擋，說出哪一池、缺多少
    expect(reasons(a, { action: F('proxy'), target: { unit: 'a2' }, pick: { how: 'intel' } })).toEqual(['現金不夠（要 900，現在 400）。'])
    expect(() => doAct(a, 'a1', { action: F('proxy'), target: { unit: 'a2' }, pick: { how: 'intel' } })).toThrow(BattleBlocked)
    expect(a.a(1).pools.cash!.now).toBe(400)
  })

  it('K3：買情報之後 revealed(battle, "foe") 是 true、記一拍「敵方全部單位的狀態攤開了」；敵方下一次攻擊命中 −2；再買一次不再記', () => {
    const a = world([], 5000)
    expect(revealed(a.battle, 'foe')).toBe(false)
    const beats = doAct(a, 'a1', { action: F('proxy'), target: { unit: 'a2' }, pick: { how: 'intel' } })
    expect(revealed(a.battle, 'foe')).toBe(true)
    expect(revealed(a.battle, 'ally')).toBe(false)
    expect(beats.filter((b) => b.text.includes('敵方全部單位的狀態攤開了'))).toHaveLength(1)
    expect(a.a(1).pools.cash!.now).toBe(4100)
    expect(buffOf(a.f(1), 'proxy_intel')).toBeDefined()
    const again = doAct(a, 'a1', { action: F('proxy'), target: { unit: 'a2' }, pick: { how: 'intel' } })
    expect(again.some((b) => b.text.includes('攤開了'))).toBe(false)
  })

  it('K7：裝著黑市門路時代理每一項 −20%（720、960、480）；租來的守衛程式是 4 回合（alter 改得到陣列裡的值）；沒裝是 3 回合', () => {
    const a = world([F('black_market')], 5000)
    expect(howOf(a).map((o) => o.label)).toEqual(['買情報（720 C$）', '租守衛程式（960 C$）', '回填 RAM（480 C$）'])
    doAct(a, 'a1', { action: F('proxy'), target: { unit: 'a2' }, pick: { how: 'guard' } })
    expect(a.a(1).pools.cash!.now).toBe(5000 - 960)
    expect(buffOf(a.a(2), 'proxy_guard')!.turns).toBe(4)
    const b = world([], 5000)
    doAct(b, 'a1', { action: F('proxy'), target: { unit: 'a2' }, pick: { how: 'guard' } })
    expect(buffOf(b.a(2), 'proxy_guard')!.turns).toBe(3)
  })

  it('K7：applySet 的路徑走得進陣列（數字是索引，其餘找 key 相同的那一項）；指到不存在的項目不做、不補出陣列', () => {
    const base = { choose: [{ key: 'guard', do: [{ op: 'buff', turns: 3 }] }, { key: 'intel', label: '買情報' }] }
    expect(applySet(base, { 'choose.guard.do.0.turns': 4 })).toEqual({ choose: [{ key: 'guard', do: [{ op: 'buff', turns: 4 }] }, { key: 'intel', label: '買情報' }] })
    expect(applySet(base, { 'choose.1.label': '買消息' }).choose).toEqual([base.choose[0], { key: 'intel', label: '買消息' }])
    expect(applySet(base, { 'choose.nope.do.0.turns': 4 })).toEqual(base)
    expect(applySet(base, { 'choose.guard.do.5.turns': 4 })).toEqual(base)
    expect(applySet(base, { 'choose.intel': null }).choose).toEqual([base.choose[0]])
    expect(base.choose[0]!.do![0]!.turns).toBe(3)
  })
})

// =====================================================================================================================
// K4、K5、K10：名冊容量、輔助面與派工的擲骰、條件 roster_has（整個遊戲：allFeatures ＋ CORE_PACK）
// =====================================================================================================================

describe('K4、K5、K10（1883、1884、1889）：掮客共鳴 1 與 5、輿論的條件「名冊上有某種人」', () => {
  const T = { day: 1, hour: 8, minute: 0 }
  const member = { since: T, last_called: T, pay: 'fee', reliability: 50 }
  const SPENT = [0, 0, 40, 120, 240, 400]
  const CAP = { meat: 20, net: 20, social: 20, media: 20 }
  type People = Array<{ id: string; path: string }>
  const game = (sig: string, path: string, tier: number, people: People = [], more: string[] = []) => makeGame({
    features: allFeatures(), content: [CORE_PACK],
    pc: { ext: { bridge: { capacity: CAP }, abilities: { xp: 0, learned: [sig, ...more], equipped: [sig, ...more], spent: { [path]: SPENT[tier]! } } } },
    actors: people.map((p) => makeActor({ id: p.id, name: p.id, role: 'companion', ext: { paths: [{ path: p.path, slot: 'main', tier: 2 }] } })),
    patch: { ext: { roster: { members: Object.fromEntries(people.map((p) => [p.id, member])), tagalong: [], candidates: [], thinking: [] } } },
  }).game

  it('K4：裝著人面（樹階 1）的主角，名冊容量（衍生數值 roster_cap）比算式多 1；名冊畫面與招募的「滿了」跟著；不裝人面就照算式', () => {
    const g = game(F('face'), 'fixer', 1)
    expect(capOf(g.k, g.state)).toBe(rosterCap(g.k, g.state) + 1)
    expect(rosterView(g.k, g.state).cap).toBe(capOf(g.k, g.state))
    const plain = game(G('instinct'), 'gunner', 1)
    expect(capOf(plain.k, plain.state)).toBe(rosterCap(plain.k, plain.state))
    // 名冊坐到 cap − 1：還招得到；坐滿 cap：滿了（cap 是含共鳴的那一個）
    const cap = capOf(g.k, g.state)
    const people = (n: number): People => Array.from({ length: n }, (_, i) => ({ id: `r${i}`, path: 'gunner' }))
    const room = game(F('face'), 'fixer', 1, [...people(cap - 1), { id: 'cand', path: 'gunner' }])
    delete (room.state.ext.roster as { members: Rec }).members.cand
    expect(recruitBlock(room.k, room.state, 'cand')).toBeNull()
    const full = game(F('face'), 'fixer', 1, [...people(cap), { id: 'cand', path: 'gunner' }])
    delete (full.state.ext.roster as { members: Rec }).members.cand
    expect(recruitBlock(full.k, full.state, 'cand')).toBe(`名冊滿了（${cap}／${cap}）：要先騰出位子才能再招募。`)
  })

  it('K5：樹階 5 的掮客主角，輔助面（auxSum）與派工（sumOf）的加值各多一個 pc（輔助面 3＝共鳴 2＋人面 1，派工 2；算進合計）；樹階 4 只有人面那 1、不是掮客的沒有這一欄', () => {
    // 0kq-XB（使用者 2026-12-18）：人面刪掉「輔助面價錢便宜、靠交情難度 −1」那句，補替代：輔助面的擲骰 +1（stats aux_roll），所以輔助面的 pc 比共鳴 5 的 2 再多 1
    const g = game(F('face'), 'fixer', 5)
    expect(g.k.stats.stat(g.state, 'pc', AUX_ROLL)).toBe(3)
    expect(g.k.stats.stat(g.state, 'pc', AWAY_ROLL)).toBe(2)
    const aux = auxSum(g.k, g.state, { grade: 1 } as never, 'meat', ['pc'])!
    expect(aux.bonus.pc).toBe(3)
    expect(aux.bonus.total).toBe(aux.bonus.skill + aux.bonus.path + aux.bonus.crowd + 3)
    const away = sumOf(g.k, g.state, 'pc', { skills: ['athletics'], face: 'meat', grade: 1 } as never, awayRules(g.k))
    expect(away.pc).toBe(2)
    expect(away.bonus).toBe(away.skill_level + away.path + away.face_tier + 2)
    const t4 = game(F('face'), 'fixer', 4)
    expect(auxSum(t4.k, t4.state, { grade: 1 } as never, 'meat', ['pc'])!.bonus.pc).toBe(1)   // 人面本身的 +1，共鳴 5 還沒到
    expect(sumOf(t4.k, t4.state, 'pc', { skills: ['athletics'], face: 'meat', grade: 1 } as never, awayRules(t4.k)).pc).toBeUndefined()
    const other = game(G('instinct'), 'gunner', 5)
    expect(auxSum(other.k, other.state, { grade: 1 } as never, 'meat', ['pc'])!.bonus.pc).toBeUndefined()
    expect(sumOf(other.k, other.state, 'pc', { skills: ['athletics'], face: 'meat', grade: 1 } as never, awayRules(other.k)).pc).toBeUndefined()
  })

  it('K10：增援（要記者或主播：路數 streamer、idol）與總攻令（名冊上有人）的輿論欄寫成 need roster_has：名冊上沒有人灰掉、有人之後可以用', () => {
    const ids = [F('reinforce'), F('all_out')]
    const needOf = (g: ReturnType<typeof game>, id: string) => movesFor(g.k, g.state, ['pc']).find((m) => m.id.startsWith(id))!.need as never
    const ctx = (g: ReturnType<typeof game>) => ({ state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })
    const ok = (g: ReturnType<typeof game>, id: string) => g.k.conditions.test(needOf(g, id), ctx(g))
    const nobody = game(F('face'), 'fixer', 5, [], ids)
    expect([ok(nobody, F('reinforce')), ok(nobody, F('all_out'))]).toEqual([false, false])
    expect(nobody.k.conditions.explain(needOf(nobody, F('reinforce')), ctx(nobody))).toBe('名冊上要有主播或偶像的人')
    expect(nobody.k.conditions.explain(needOf(nobody, F('all_out')), ctx(nobody))).toBe('名冊上要有人')
    const runner = game(F('face'), 'fixer', 5, [{ id: 'n1', path: 'netrunner' }], ids)
    expect([ok(runner, F('reinforce')), ok(runner, F('all_out'))]).toEqual([false, true])
    const star = game(F('face'), 'fixer', 5, [{ id: 's1', path: 'streamer' }], ids)
    expect([ok(star, F('reinforce')), ok(star, F('all_out'))]).toEqual([true, true])
    // 格式：paths 不能是空的、min 要是 1 以上的整數；不認得的條件在載入時就擋
    expect(star.k.conditions.validate({ kind: 'roster_has', paths: [] }).join('')).toMatch(/paths/)
    expect(star.k.conditions.validate({ kind: 'roster_has', min: 0 }).join('')).toMatch(/min/)
    expect(star.k.conditions.test({ kind: 'roster_has', min: 2 }, ctx(star))).toBe(false)
  })
})

// =====================================================================================================================
// K6：獵眼的 hit 修正 per_fight
// =====================================================================================================================

describe('K6（1885）：命中的修正也能寫 per_fight（獵眼：每場第一次瞄準過的攻擊 +1）', () => {
  it('第一次瞄準過的攻擊 +1、第二次沒有；沒瞄準的攻擊不用掉次數', () => {
    const a = field([netUnit(1, { gunner: 3 }, [G('instinct'), G('hunter_eye')])], [lace({ evade: 0 })], { mode: 'net' })
    const label = nameOf(G('hunter_eye'))
    const hit = (aimed: boolean) => {
      const run = a.run([15, ...FILL])
      run.attack(a.a(1), a.f(1), aimed ? { aimed: true } : {})
      return labelOf(run.beats.find((b) => b.roll)!.roll!, label)
    }
    expect(hit(false)).toBeUndefined()
    expect(hit(true)).toBe(1)
    expect(hit(true)).toBeUndefined()
    expect(hit(false)).toBeUndefined()
  })
})

// =====================================================================================================================
// K8：收買（foe_any、drone.stun）
// =====================================================================================================================

describe('K8（1887）：收買打得到敵方的一台（foe_any）：守衛程式停機一次、說出原因；打雜兵蕾絲照舊失去回合', () => {
  const world = (): Arena => {
    const a = field([netUnit(1, { fixer: 3 }, [F('face'), F('bribe')])], [lace(), lace()], { mode: 'net', grade: 1 })
    a.a(1).pools.cash = { now: 5000, max: 5000, regen: 0 }
    a.run().addOverlay({ side: 'foe', slot: 3, kind: 'turret', name: '守衛程式', hp: { now: 20, max: 20 }, armor: 0, evade: 5, weapon: testWeapon('pistol', 30), auto: true, autonomous: true })
    turnTo(a, 'a1')
    return a
  }

  it('目標列出敵方的人與敵方沒被擊落的一台（種類 mixed）；打那一台：下一輪它不動，那一拍說「收了錢」；之後照常', () => {
    const a = world()
    const guard = a.battle.overlays[0]!
    const o = opt(a, F('bribe'))!
    expect(o.target).toBe('mixed')
    expect(o.targets.map((t) => t.target)).toEqual([{ unit: 'f1' }, { unit: 'f2' }, { overlay: guard.id }])
    const beats = doAct(a, 'a1', { action: F('bribe'), target: { overlay: guard.id } })
    expect(texts(beats)).toContain('守衛程式收了錢，停機一回合。')
    expect(guard.ext?.stun).toBe(1)
    const run = a.run(FILL)
    a.k.battle.emit('round.start', { run, round: 2 })
    expect(texts(run.beats)).toContain('守衛程式收了錢，這一輪停機，沒有動作。')
    expect(guard.ext?.stun).toBeUndefined()
    expect(guard.ext?.stun_why).toBeUndefined()
    // 落在一台上的只有停機：人的狀態不動
    expect(statusIds(a.f(1))).not.toContain('lose_turn')
  })

  it('打雜兵蕾絲：失去下一個回合（status lose_turn）；精英不能選（needs 只看人）', () => {
    const a = world()
    doAct(a, 'a1', { action: F('bribe'), target: { unit: 'f1' } })
    expect(statusIds(a.f(1))).toContain('lose_turn')
    expect(a.battle.overlays[0]!.ext?.stun).toBeUndefined()
    const b = field([netUnit(1, { fixer: 3 }, [F('face'), F('bribe')])], [laceUnit('elite', 1, { ...quiet, ext: { net: NET(), deck: DECK() } } as never)], { mode: 'net' })
    b.a(1).pools.cash = { now: 5000, max: 5000, regen: 0 }
    turnTo(b, 'a1')
    expect(opt(b, F('bribe'))!.targets.find((t) => JSON.stringify(t.target) === '{"unit":"f1"}')!.blocks.length).toBeGreaterThan(0)
  })
})

// =====================================================================================================================
// K9：增援（call_in turns）
// =====================================================================================================================

describe('K9（1888）：call_in 的 turns：叫來的人打完 n 個自己的回合就離場（dismissed）；沒寫打到戰鬥結束', () => {
  const T = { day: 1, hour: 8, minute: 0 }
  const rosterState = (): GameState => {
    const s = makeState({ actors: [makeActor({ id: 'n1', name: '潛網者小夜', role: 'companion', ext: { paths: [{ path: 'netrunner', slot: 'main', tier: 3 }] } })] })
    s.ext.roster = { members: { n1: { since: T, last_called: T, pay: 'fee', reliability: 50 } }, tagalong: [], candidates: [], thinking: [] }
    // 名冊上、這一趟沒有上場（makeState 把角色都排進隊伍）：才是候補
    s.party = ['pc']
    return s
  }
  const turnEnds = (a: Arena, u: BattleUnit, n: number): void => {
    for (let i = 0; i < n; i++) {
      const run = a.run(FILL)
      a.k.battle.emit('turn.end', { run, unit: u })
    }
  }

  it('內海的增援（turns: 3）：叫來的人自己的回合結束 3 次之後離場，那一拍是「支援的時間到了，離開了戰場」', () => {
    const a = field([netUnit(1, { fixer: 4 }, [F('face'), F('reinforce')])], [lace()], { mode: 'net', state: rosterState() })
    turnTo(a, 'a1')
    expect(opt(a, F('reinforce'))!.picks.find((p) => p.key === 'bench')!.options.map((o) => o.value)).toEqual(['n1'])
    doAct(a, 'a1', { action: F('reinforce'), pick: { bench: 'n1' } })
    const came = Object.values(a.battle.units).find((u) => u.actor === 'n1')!
    expect(came).toBeDefined()
    turnEnds(a, came, 2)
    expect(came.out).toBeUndefined()
    const run = a.run(FILL)
    a.k.battle.emit('turn.end', { run, unit: came })
    expect(came.out).toBe(DISMISSED)
    expect(texts(run.beats)).toContain('支援的時間到了，離開了戰場')
    expect(run.beats.find((b) => b.data?.how === DISMISSED)!.tag).toBe('leave')
  })

  it('現實的增援（沒寫 turns）：打到戰鬥結束', () => {
    const a = field([meatUnit(1, { fixer: 4 }, [F('face'), F('reinforce')])], [thug()], { state: rosterState() })
    turnTo(a, 'a1')
    doAct(a, 'a1', { action: F('reinforce'), pick: { bench: 'n1' } })
    const came = Object.values(a.battle.units).find((u) => u.actor === 'n1')!
    turnEnds(a, came, 6)
    expect(came.out).toBeUndefined()
  })
})

// =====================================================================================================================
// K11、K12：改造師（拉回來、極限超頻）的內海欄
// =====================================================================================================================

describe('K11、K12（1890、1891）：拉回來（net.unpin）、極限超頻（RAM 回復修正）', () => {
  it('K11：相鄰被釘住的隊友（pinned_near）拉回場上；戰後不算被釘住；不相鄰的灰掉；沒有被釘住的人沒有目標', () => {
    const allies = [netUnit(1, { medic: 2 }, [M('scalpel'), M('pull_back')]), netUnit(2, {}, []), netUnit(3, {}, [])]
    const a = field(allies, [lace()], { mode: 'net' })
    turnTo(a, 'a1')
    expect(opt(a, M('pull_back'))!.target).toBe('unit')
    expect(opt(a, M('pull_back'))!.targets).toEqual([])
    // 先釘住第 3 格的（他身後沒有人，不補位；釘住的人留在原來那一格），再釘住第 2 格的
    a.run().setOut(a.a(3), 'pinned')
    a.run().setOut(a.a(2), 'pinned')
    expect([a.a(2).slot, a.a(3).slot]).toEqual([2, 3])
    const before = a.k.battle.endExtras({ k: a.k, state: a.state, battle: a.battle, outcome: 'lose' })
    expect(before.flatMap((e) => e.lines ?? []).join('')).toContain('被釘住：')
    const targets = opt(a, M('pull_back'))!.targets
    expect(targets.find((t) => JSON.stringify(t.target) === '{"unit":"a2"}')!.blocks).toEqual([])
    expect(targets.find((t) => JSON.stringify(t.target) === '{"unit":"a3"}')!.blocks.join('')).toMatch(/不在相鄰的格子/)
    const beats = doAct(a, 'a1', { action: M('pull_back'), target: { unit: 'a2' } })
    expect(a.a(2).out).toBeUndefined()
    expect(a.a(2).slot).toBeGreaterThanOrEqual(1)
    expect(texts(beats)).toContain('身上的釘子拆掉了，回到戰鬥')
    expect(beats.find((b) => b.tag === 'revive')!.data).toMatchObject({ unit: 'a2', from: 'pinned' })
    a.run().rejoin(a.a(3), 'pinned')
    const after = a.k.battle.endExtras({ k: a.k, state: a.state, battle: a.battle, outcome: 'lose' })
    expect(after.flatMap((e) => e.lines ?? []).join('')).not.toContain('被釘住')
    // rejoin 只收那一種退出：倒下的不能用拆釘子拉回來
    a.run().setOut(a.a(3), 'down')
    expect(a.run().rejoin(a.a(3), 'pinned')).toBe(false)
  })

  it('K12：極限超頻（內海）讓一名隊友接下來兩個回合各多回 1 RAM，第三個回合沒有', () => {
    const a = field([netUnit(1, { medic: 5 }, [M('scalpel'), M('extreme_overclock')]), netUnit(2, {}, [])], [lace()], { mode: 'net' })
    turnTo(a, 'a1')
    doAct(a, 'a1', { action: M('extreme_overclock'), target: { unit: 'a2' } })
    const mate = a.a(2)
    const base = mate.pools.ram!.regen
    mate.pools.ram!.max = 99
    mate.uses.turns = 1
    const ownTurn = (): number => {
      mate.pools.ram!.now = 0
      const run = a.run(FILL)
      beginTurn(run, mate)
      const got = mate.pools.ram!.now
      a.k.battle.emit('turn.end', { run, unit: mate })
      return got
    }
    expect([ownTurn(), ownTurn(), ownTurn()]).toEqual([base + 1, base + 1, base])
  })
})

// =====================================================================================================================
// K13：潛網者現實欄的近似補完
// =====================================================================================================================

describe('K13（1892～1896）：潛網者現實欄的小鍵', () => {
  const runner = (ids: string[], tier = 4, o: Rec = {}) => partyUnit(1, 1, {
    tags: ['quickhack'], attrs: { body: 10, reflex: 15, tech: 10, intellect: 14, resolve: 12, charm: 10 }, skills: { interface: 3, firearms: 2, composure: 1 },
    ap: { now: 9, max: 9, regen: 3 }, pools: { ram: { now: 8, max: 8, regen: 2 } },
    ext: { deck: { grade: 3, firewall: 12, slots: ['qh_noise', 'qh_zap'] }, abilities: { equipped: [N('master'), ...ids], tiers: { netrunner: tier } } }, ...o,
  } as never)
  const RAM4 = 8 + 3 + 1
  const world = (ids: string[], foes: unknown[] = [thug(), thug(), thug()], more: Partial<BattleSetup> = {}): Arena => {
    const a = field([runner(ids), partyUnit(2, 1), partyUnit(3, 1)], foes, { more })
    turnTo(a, 'a1')
    return a
  }
  const U = (id: string) => ({ unit: id })

  it('靜默（1892）：開著時快駭的追蹤度少 1（修正 trace_hack，問做快駭的人；最少 0）；沒開照程式的數字', () => {
    const a = world([N('silence')])
    doAct(a, 'a1', { action: 'hack.qh_noise', target: U('f1') }, [15])
    expect((a.f(1).ext.hack as Rec).noticed).toBe(2)
    doAct(a, 'a1', { action: N('silence') })
    expect(a.run().mods('trace_hack', a.a(1), undefined, undefined, ['hack', 'hack:neural']).map((p) => p.value)).toEqual([-1])
    doAct(a, 'a1', { action: 'hack.qh_noise', target: U('f2') }, [15])
    expect((a.f(2).ext.hack as Rec).noticed).toBe(1)
  })

  it('改寫地形、封鎖（1893）：any_slot 列兩方的格子；用法寫了 side 的只對那一方的格子（for）；防爆門落在我方選的那一格；封鎖的 door_at 只有選了防爆門才要選（pick 的 when）', () => {
    const door = { nodes: [{ kind: 'door', name: '防爆門' }] }
    const a = world([N('rewrite_terrain'), N('lockdown')], undefined, door as never)
    a.battle.nodes[0]!.taken = true
    const o = opt(a, N('rewrite_terrain'))!
    expect(o.target).toBe('mixed')
    const way = o.picks.find((p) => p.key === 'way')!.options
    expect(way.find((x) => x.value === 'door')!.for!.every((t) => 'side' in t && t.side === 'ally')).toBe(true)
    expect(way.find((x) => x.value === 'boom')!.for!.every((t) => 'side' in t && t.side === 'foe')).toBe(true)
    // 防爆門放在敵方的格子：沒有這個選項
    expect(reasons(a, { action: N('rewrite_terrain'), target: { side: 'foe', slot: 2 }, pick: { way: 'door' } }).join('')).toBe('「放下防爆門（我方選的那一格補一級遮蔽）」只能選我方的格子。')
    doAct(a, 'a1', { action: N('rewrite_terrain'), target: { side: 'ally', slot: 3 }, pick: { way: 'door' } })
    expect(a.battle.cover.ally.map((c) => c.level)).toEqual([0, 0, 1, 0])
    const lock = opt(a, N('lockdown'))!.picks
    expect(lock.find((p) => p.key === 'door_at')!.when).toEqual({ key: 'way', value: 'door' })
    expect(reasons(a, { action: N('lockdown'), pick: { way: 'dark' } })).toEqual([])
    doAct(a, 'a1', { action: N('lockdown'), pick: { way: 'door', door_at: 2 } })
    expect(a.battle.field.dark).toBe(true)
    expect(a.battle.cover.ally.map((c) => c.level)).toEqual([0, 1, 1, 0])
  })

  it('灌頂的快感版（1894）：沉溺 2，定力 DC 13 成功只少 1 點（sink 的 save.reduce），失敗是 2 點', () => {
    const sinkBeat = (save: number): string => {
      const a = world([N('inject')], [thug({ attrs: { body: 10, reflex: 10, tech: 10, intellect: 10, resolve: 10, charm: 10 }, skills: {} }), thug()])
      const beats = doAct(a, 'a1', { action: N('inject'), target: U('f1'), pick: { way: 'pleasure' } }, [15, 3, 4, save])
      return beats.filter((b) => /沉溺 \+/.test(b.text)).map((b) => b.text).join('')
    }
    expect(sinkBeat(20)).toMatch(/沉溺 \+1。/)
    expect(sinkBeat(1)).toMatch(/沉溺 \+2。/)
  })

  it('謝謝招待（1895）：只有神經類的快駭讓目標過載才回 1 RAM（反應的 trigger.tag，overload 帶「正在做的行動的標籤」）；持續型的迴圈每回合跳的時候也帶著', () => {
    const near = () => thug({ load: { now: 20, max: 22 } })
    const a = world([N('thanks')], [near(), near(), thug()])
    doAct(a, 'a1', { action: 'hack.qh_zap', target: U('f1') }, [15])
    expect(a.f(1).layers).toBe(1)
    expect(a.a(1).pools.ram!.now).toBe(RAM4 - 2)
    doAct(a, 'a1', { action: 'hack.qh_noise', target: U('f2') }, [15])
    expect(a.f(2).layers).toBe(1)
    expect(a.a(1).pools.ram!.now).toBe(RAM4 - 2 - 3 + 1)
    // 迴圈（神經、持續型）：施放時沒過載；他的回合開始跳的那一下讓他過載 → 回 1 RAM
    const b = world([N('thanks'), N('loop')], [thug({ load: { now: 0, max: 22 }, tags: ['bridged'], cyber: 1 }), thug()])
    const f1 = b.f(1)
    const opts = opt(b, N('loop'))!.targets.find((t) => JSON.stringify(t.target) === '{"unit":"f1"}')!
    expect(opts.blocks).toEqual([])
    doAct(b, 'a1', { action: N('loop'), target: U('f1') }, [15])
    expect(f1.layers).toBe(0)
    const ram = b.a(1).pools.ram!.now
    f1.load!.now = 21
    // M7-DD4：持續型是核心的戰鬥狀態 load_dot，在 beginTurn 的狀態迴圈裡跳（dev/adr/0051 第四節）；跳的時候照樣帶施放時的標籤
    beginTurn(b.run([6, ...FILL]), f1)
    expect(f1.layers).toBe(1)
    expect(b.a(1).pools.ram!.now).toBe(ram + 1)
  })

  it('傀儡的定住（1896）：held_still 帶 hold_slot：前面空了他不補位（整排不動）、隊友不能和他換位、推拉不動他', () => {
    const marked = { id: 'marked', until: { at: 'battle_end' } }
    const a = world([N('puppet')], [thug(), thug({ statuses: [marked] }), thug()])
    doAct(a, 'a1', { action: N('puppet'), target: U('f2'), pick: { way: 'pin' } }, [15])
    const [f1, f2, f3] = [a.f(1), a.f(2), a.f(3)]
    expect(statusIds(f2)).toContain('held_still')
    const run = a.run(FILL)
    expect(run.holdsSlot(f2)).toBe(true)
    // 隊友不能和他換位（換位的條件、run.move 都擋）
    expect(moveBlock(a.battle, f3, 2, run.cannotMove(f3), (x) => run.holdsSlot(x))).toMatch(/定住/)
    expect(run.move(f3, 2)).toBe(false)
    // 推拉不動他、也換不到他那一格
    expect(run.shift(f2, 1)).toBe(false)
    expect(run.shift(f1, 1)).toBe(false)
    expect(texts(run.beats)).toContain('被定住了')
    // 前面的人倒下：他不補位，後面的人也不動
    run.setOut(f1, 'down')
    expect([f2.slot, f3.slot]).toEqual([2, 3])
  })
})

// =====================================================================================================================
// 正式資料：六棵樹一起載入
// =====================================================================================================================

describe('正式資料（1897）：六棵樹一起載入、格式與引用都過', () => {
  it('readyFeatures 的 checkAbilities 與內容引用都過；這一張寫上的內海欄用的是新的鍵', () => {
    const a = field([meatUnit(1, {}, [])], [thug()])
    expect(a.k.content.checkRefs()).toEqual([])
    const net = (id: string) => byId.get(id)!.net as Rec
    expect(net(G('hunter_eye')).mods).toEqual([{ kind: 'hit', value: 1, tags: ['aimed'], per_fight: 1 }])
    expect(net(F('bribe')).target).toBe('foe_any')
    expect(net(M('pull_back')).target).toBe('pinned_near')
    expect((net(F('reinforce')).do as Rec[])[0]).toEqual({ op: 'call_in', turns: 3 })
    expect(((net(F('proxy')).choose as Rec[]).map((c) => (c.use as Rec).cash))).toEqual(['grade*300', 'grade*400', 'grade*200'])
  })
})
