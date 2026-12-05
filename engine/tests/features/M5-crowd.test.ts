// 驗收測試：dev/work/M5-crowd.md（cpp-feature）。群眾：偶像的「召集」與主播的「圍觀」在內海戰鬥裡的場地效果（netcombat 的 net.crowd），
// 連同 M3 因為沒有頻道、沒有人氣而用假數字測的導流階與人氣條件，換成真的來源（真的 channel、替身的 popularity 量表）再對一次。
// 規格：CYBERSPACE 第 5 節（主播、偶像兩列）、6.9 節（群眾）；MEDIA 4.1、9.1、9.3 節；dev/adr/0020 第七節；dev/adr/0018 第一節。
// 內容一律用測試自帶的最小假資料（技能資料在 tests/fixtures/skills）。人氣用 testMeter 的替身（keyed: npc，起始 0），頻道用真的 channelFeature（訂閱、公信力寫進量表）。
// 骰面：用 fixDice 釘死（第一顆是檢定的 d20）。

import { describe, expect, it } from 'vitest'
import type { BattleInput, BattleOptions, BattleSetup, BattleUnit, ContentPack, Feature, GameState, Kernel, TimelineBeat } from '../../src'
import { BattleBlocked, BattleRun, advance, battleAct, battleAuto, battleOptions, clone, createKernel, endBattle, performAction, readyFeatures, setupBattle } from '../../src'
import { abilitiesFeature } from '../../src/features/abilities'
import { channelFeature } from '../../src/features/channel'
import { combatFeature } from '../../src/features/combat'
import { deckFeature } from '../../src/features/deck'
import { hackFeature } from '../../src/features/hack'
import { crowdOf, isCorporateLace, netBattleView, netcombatFeature, pinUnit, rallyBlocks } from '../../src/features/netcombat'
import { ruleProblems } from '../../src/features/netcombat/model'
import { summonsFeature } from '../../src/features/summons'
import { BATTLE_SETUPS, fixDice, laceUnit, makeState, meterFeature, netAvatar, testMeter } from '../../src/testkit'
import { NET_TREES_B, netPack } from '../fixtures/skills'
import { TEST_STATUSES } from '../helpers/battle'

type Rec = Record<string, unknown>

// ===================================================================================================================
// 假資料與場地
// ===================================================================================================================

const SKILLS = [
  { id: 'firearms', name: '槍械', attr: 'reflex', desc: '槍械。' }, { id: 'brawl', name: '格鬥', attr: 'body', desc: '格鬥。' },
  { id: 'interface', name: '介面', attr: 'intellect', desc: '介面。' }, { id: 'sync', name: '同步', attr: 'resolve', desc: '同步。' },
  { id: 'composure', name: '定力', attr: 'resolve', desc: '定力。' }, { id: 'seduce', name: '誘惑', attr: 'charm', desc: '誘惑。' },
  { id: 'negotiate', name: '交涉', attr: 'charm', desc: '交涉。' }, { id: 'perform', name: '表演', attr: 'charm', desc: '表演。' },
]
const EXTRA_STATUSES = [
  { id: 'focused', name: '被集火', desc: '被集火：全隊打他命中 +1。', mods: { hit_against: 1 }, until: 'source_turn_start', turns: 1, kind: 'mark' },
  { id: 'pacified', name: '被安撫', desc: '被安撫：這個回合不攻擊。', until: 'own_turn_end', turns: 1, kind: 'control' },
  { id: 'drowsy', name: '昏沉', desc: '昏沉：下個回合行動點 −1。', turn_start: { ap: -1 }, once: true, until: 'battle_end', kind: 'debuff' },
  ...(['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: `一類構裝（${s}）被干擾，停用一回合。`, until: 'own_turn_end', turns: 1, kind: 'debuff' })),
]
const RULES: ContentPack = { id: 'crowd_rules', content: { skill: SKILLS, battle_status: [...TEST_STATUSES, ...EXTRA_STATUSES] } } as unknown as ContentPack
const trees = (): ContentPack => netPack([NET_TREES_B.idol!, NET_TREES_B.streamer!], 'crowd_skills') as unknown as ContentPack

/** 人氣（偶像那一邊定義的量表）的替身：每個人一條、0～100、起始 0。 */
const POP = meterFeature(testMeter({ kind: 'popularity', owner: 'idol_toy', name: '人氣', keyed: 'npc' }))
const BASE: Feature[] = [combatFeature, deckFeature, netcombatFeature, hackFeature, summonsFeature, abilitiesFeature, channelFeature, POP]

const NET = (o: Rec = {}) => ({ sync: 'standard', sync_max: 'full', broken: [] as string[], ...o })
const DECK = () => ({ grade: 2, firewall: 12, slots: [] as string[], constructs: [] as unknown[] })
const equip = (tiers: Record<string, number>, ...ids: string[]) => ({ abilities: { equipped: ids, tiers } })
/** 內海的我：有甲板（才有 RAM）、行動點很多、技能照 ids 裝著；角色是主角（人氣與頻道看他）。 */
const avatar = (i: number, tiers: Record<string, number>, ids: string[], o: Rec = {}) =>
  netAvatar(i, 1, { ap: { now: 20, max: 20, regen: 3 }, skills: { interface: 4, composure: 2, perform: 2 }, ext: { ...equip(tiers, ...ids), net: NET(), deck: DECK() }, ...o } as never)
/** 不會傷到人的隊友（整場的測試用：回合照輪、沒有人倒下、自己也不會讓感載變化）。 */
const calm = (i: number, o: Rec = {}) => avatar(i, {}, [], { weapons: [], ...o })
const lace = (rank: 'minion' | 'elite' | 'boss' = 'minion', o: Rec = {}) =>
  laceUnit(rank, 1, { evade: 0, ap: { now: 0, max: 0, regen: 0 }, ext: { net: NET(), deck: DECK() }, ...o } as never)
const raw = (u: unknown) => ({ from: 'unit', unit: u as Rec })
const setup = (allies: unknown[], foes: unknown[], more: Partial<BattleSetup> = {}): BattleSetup =>
  ({ mode: 'net', grade: 1, cover: { ally: [0, 0, 1, 1], foe: [0, 0, 0, 0] }, allies: allies.map(raw), foes: foes.map(raw), field: { trace: 20 }, origin: { escapable: true }, ...more }) as BattleSetup

interface Arena {
  k: Kernel
  state: GameState
  battle: ReturnType<typeof setupBattle>['battle']
  run(dice?: number[]): BattleRun
  a(i: number): BattleUnit
  f(i: number): BattleUnit
}
interface ArenaOpts {
  extra?: Feature[]
  /** 主角的人氣；沒給就是沒有寫過（讀出來是 0） */
  pop?: number
  /** 頻道：開了、訂閱多少、公信力多少 */
  channel?: { subs: number; cred: number }
  /** 不裝人氣的量表（偶像沒裝的局） */
  noPop?: boolean
  packs?: ContentPack[]
}

/** 不經過提交的內海戰鬥：state.battle 就是 arena.battle，行動直接改它。 */
function arena(s: BattleSetup, o: ArenaOpts = {}): Arena {
  const k = createKernel([...BASE.filter((f) => !(o.noPop && f === POP)), ...(o.extra ?? [])])
  k.content.loadPack(RULES)
  k.content.loadPack(trees())
  for (const p of o.packs ?? []) k.content.loadPack(p)
  readyFeatures(k)
  const state = makeState()
  const meters: Record<string, Record<string, number>> = {}
  if (o.pop !== undefined) meters.popularity = { pc: o.pop }
  if (o.channel) {
    meters.subs = { _: o.channel.subs }
    meters.credibility = { _: o.channel.cred }
    state.ext.channel = { open: true, name: '測試頻道', since: 0, mark: 0 }
  }
  Object.assign(state, { meters })
  const battle = clone(setupBattle(k, state, s).battle)
  state.battle = battle
  return {
    k, state, battle,
    run: (dice) => (dice ? fixDice(new BattleRun(k, state, battle), dice) : new BattleRun(k, state, battle)),
    a: (i) => battle.units[`a${i}`]!,
    f: (i) => battle.units[`f${i}`]!,
  }
}

const turnTo = (a: Arena, id: string): BattleUnit => {
  const b = a.battle
  b.turn = b.order.indexOf(id)
  const u = b.units[id]!
  u.ap.now = u.ap.max
  u.control = 'player'
  return u
}
const options = (a: Arena): BattleOptions => battleOptions(a.k, a.state)!
const opt = (a: Arena, id: string) => options(a).actions.find((x) => x.id === id)
const FILL = Array(300).fill(3)
/** 做一個行動（走核心的 performAction）：骰面釘死，沒寫的用 3。 */
function doAct(a: Arena, who: string, input: BattleInput, dice: number[] = []): TimelineBeat[] {
  const run = a.run([...dice, ...FILL])
  performAction(run, run.unit(who), a.k.battle.getAction(input.action)!, input.target ?? null, input)
  run.settle()
  return run.beats
}
const reasons = (a: Arena, input: BattleInput): string[] => {
  try {
    battleAct(a.k, a.state, input)
    return []
  } catch (e) {
    if (e instanceof BattleBlocked) return e.reasons
    throw e
  }
}
const SRC = { kind: 'ability', id: 'test', name: 'test' } as const
const cast = (a: Arena, who: string, effects: Rec[], dice: number[] = []): TimelineBeat[] => {
  const run = a.run([...dice, ...FILL])
  run.effects(effects, { user: run.unit(who), source: SRC })
  run.settle()
  return run.beats
}
const RALLY = { op: 'net.crowd', kind: 'rally', rounds: 2, load: 4, trace: 5 }
const WATCH = { op: 'net.crowd', kind: 'watch', trace: 10 }
const I = (name: string): string => `sk_idol_${name}`
const ST = (name: string): string => `sk_streamer_${name}`
const levels = (a: Arena, side: 'ally' | 'foe' = 'ally'): number[] => a.battle.cover[side].map((c) => c.level)
const trace = (a: Arena): number => a.battle.field.trace as number
const crowdKeys = (a: Arena): string[] => Object.keys(a.battle.field).filter((x) => x.startsWith('crowd:'))
const untagged = (beats: readonly TimelineBeat[], crowd: string, phase: string): TimelineBeat[] => beats.filter((b) => b.data?.crowd === crowd && b.data?.phase === phase)

/** 輪到下一輪開頭（每個人都結束回合）：回傳這一段的每一拍。 */
function nextRound(a: Arena): TimelineBeat[] {
  const run = a.run()
  const r0 = a.battle.round
  for (let i = 0; i < 200 && !a.battle.result && a.battle.round === r0; i++) advance(run)
  return run.beats
}
/** 一直輪到召集收掉為止（最多 80 次回合結束）：回傳每一拍。 */
function untilRallyEnds(a: Arena): TimelineBeat[] {
  const run = a.run()
  for (let i = 0; i < 80 && !a.battle.result && a.battle.field['crowd:rally'] !== undefined; i++) advance(run)
  return run.beats
}

/** 偶像在我方第 1 格：人氣 pop（量表）、技能裝著召集；隊友三個。 */
const idolTeam = (foes: unknown[], o: { cover?: number[] } = {}): BattleSetup =>
  setup([avatar(1, { idol: 3 }, [I('cheer_on'), I('summon')], { actor: 'pc' }), calm(2), calm(3), calm(4)], foes, o.cover ? { cover: { ally: o.cover, foe: [0, 0, 0, 0] } } : {})

// ===================================================================================================================
// 一、召集
// ===================================================================================================================

describe('召集：遮蔽升級、每輪灌感載、到施放者的第二個回合結束、追蹤度 +5（CYBERSPACE 6.9 節；MEDIA 9.1 節）', () => {
  it('技能「召集」：放了之後我方四格的遮蔽各升一級（掩體封頂）、追蹤度 +5、場地記著期限；花 2 行動點、每場 1 次', () => {
    const a = arena(idolTeam([lace()]), { pop: 40 })
    turnTo(a, 'a1')
    expect(opt(a, I('summon'))!.cost).toEqual({ ap: 2 })
    expect(opt(a, I('summon'))!.ok).toBe(true)
    expect(levels(a)).toEqual([0, 0, 1, 1])
    const beats = doAct(a, 'a1', { action: I('summon') })
    expect(levels(a)).toEqual([1, 1, 2, 2])
    expect(a.battle.cover.ally.map((c) => c.hp > 0)).toEqual([true, true, true, true])
    expect(trace(a)).toBe(25)
    expect(crowdOf(a.battle).rally).toEqual({ side: 'ally', until: 2, load: 4, by: 'a1' })
    expect(untagged(beats, 'rally', 'in')).toHaveLength(1)
    expect(opt(a, I('summon'))!.blocks.join('')).toMatch(/用過了/)
  })

  it('下一輪開始，敵方第 1 格的人感載 +4（有防護 2 的是 +2）；第 2 格以後的人沒有事；召集的人自己的隊友也沒有事', () => {
    const plain = arena(idolTeam([lace('minion', { armor: 0 }), lace('minion', { armor: 0 })]), { pop: 40 })
    turnTo(plain, 'a1')
    doAct(plain, 'a1', { action: I('summon') })
    expect(plain.f(1).load!.now).toBe(0)
    nextRound(plain)
    expect(plain.battle.round).toBe(2)
    expect(plain.f(1).load!.now).toBe(4)
    expect(plain.f(2).load!.now).toBe(0)
    expect([1, 2, 3, 4].map((i) => plain.a(i).load!.now)).toEqual([0, 0, 0, 0])

    const armored = arena(idolTeam([lace('minion', { armor: 2 })]), { pop: 40 })
    turnTo(armored, 'a1')
    doAct(armored, 'a1', { action: I('summon') })
    nextRound(armored)
    expect(armored.f(1).load!.now).toBe(2)
  })

  it('到施放者的第二個回合結束：遮蔽回到原本、場地的記號清掉、只灌過一次；之後的輪不再灌', () => {
    const a = arena(idolTeam([lace('minion', { armor: 0 })]), { pop: 40 })
    turnTo(a, 'a1')
    doAct(a, 'a1', { action: I('summon') })
    nextRound(a)
    expect(crowdOf(a.battle).rally).toBeDefined()
    expect(levels(a)).toEqual([1, 1, 2, 2])
    const beats = untilRallyEnds(a)
    expect(levels(a)).toEqual([0, 0, 1, 1])
    expect(crowdKeys(a)).toEqual([])
    expect(untagged(beats, 'rally', 'out')).toHaveLength(1)
    expect(a.f(1).load!.now).toBe(4)
    nextRound(a)
    nextRound(a)
    expect(a.f(1).load!.now).toBe(4)
  })

  it('離場時還原成 0 級的那一格也清掉遮蔽的 tag（直接設回 0 沒有經過 hurtCover）；還原成 1 級以上的留著', () => {
    const a = arena(idolTeam([lace('minion', { armor: 0 })]), { pop: 40 })
    turnTo(a, 'a1')
    doAct(a, 'a1', { action: I('summon') })
    expect(levels(a)).toEqual([1, 1, 2, 2])
    // 召集期間有人在這兩格各立了一個有標記的遮蔽（原本 0 級的第 1 格、原本 1 級的第 3 格）
    a.battle.cover.ally[0]!.tag = 'veh:a'
    a.battle.cover.ally[2]!.tag = 'veh:b'
    untilRallyEnds(a)
    expect(levels(a)).toEqual([0, 0, 1, 1])
    expect(a.battle.cover.ally[0]!.tag).toBeUndefined()
    expect(a.battle.cover.ally[2]!.tag).toBe('veh:b')
  })

  it('召集期間我方一格的遮蔽被打壞：離場時那一格不會「還原」成比打壞之後更好的；沒壞的照原本還原（含耐久）', () => {
    const a = arena(idolTeam([lace()], { cover: [0, 1, 1, 2] }), { pop: 40 })
    const hp0 = a.battle.cover.ally.map((c) => c.hp)
    turnTo(a, 'a1')
    doAct(a, 'a1', { action: I('summon') })
    expect(levels(a)).toEqual([1, 2, 2, 2])
    // 第 3 格（原本半掩體，現在掩體）一路被打到暴露；第 2 格（原本半掩體，現在掩體）打掉一級（回到半掩體）；第 4 格原本就是掩體，被打掉一級
    const run = a.run()
    run.hurtCover('ally', 3, 9999)
    run.hurtCover('ally', 2, a.battle.cover.ally[1]!.hp)
    run.hurtCover('ally', 4, a.battle.cover.ally[3]!.hp)
    expect(levels(a)).toEqual([1, 1, 0, 1])
    untilRallyEnds(a)
    // 打壞的照打壞之後的算：第 3 格仍是暴露（不是還原成半掩體）；第 2 格半掩體（等於原本）；第 4 格半掩體（比原本的掩體差，照打壞之後的算）；第 1 格沒壞，還原成暴露
    expect(levels(a)).toEqual([0, 1, 0, 1])
    expect(a.battle.cover.ally[0]!.hp).toBe(0)
    expect(a.battle.cover.ally[1]!.hp).toBeGreaterThan(0)
    // 沒被碰的格子原本的耐久也還原
    const b = arena(idolTeam([lace()], { cover: [0, 1, 1, 2] }), { pop: 40 })
    turnTo(b, 'a1')
    doAct(b, 'a1', { action: I('summon') })
    untilRallyEnds(b)
    expect(b.battle.cover.ally.map((c) => c.hp)).toEqual(hp0)
  })

  it('召集離場讓站著人的格子變回暴露：那個人算「站上暴露的格子」（exposed 掛點會發）', () => {
    const a = arena(idolTeam([lace()], { cover: [0, 0, 0, 0] }), { pop: 40 })
    const seen: string[] = []
    a.k.battle.on('exposed', 'crowd_test', ({ unit }) => void seen.push(unit.id))
    turnTo(a, 'a1')
    doAct(a, 'a1', { action: I('summon') })
    expect(levels(a)).toEqual([1, 1, 1, 1])
    seen.length = 0
    untilRallyEnds(a)
    expect(levels(a)).toEqual([0, 0, 0, 0])
    expect(seen.sort()).toEqual(['a1', 'a2', 'a3', 'a4'])
  })

  it('再放一次：重算期限（不是疊兩份）、遮蔽不再多升、追蹤度再 +5；還原用的還是第一次記下的原本', () => {
    const a = arena(idolTeam([lace()]), { pop: 40 })
    cast(a, 'a1', [RALLY])
    expect(levels(a)).toEqual([1, 1, 2, 2])
    nextRound(a)
    expect(a.battle.round).toBe(2)
    const t0 = trace(a)
    cast(a, 'a1', [{ ...RALLY, rounds: 3 }])
    expect(crowdOf(a.battle).rally).toMatchObject({ until: 4, load: 4 })
    expect(levels(a)).toEqual([1, 1, 2, 2])
    expect(trace(a)).toBe(t0 + 5)
    untilRallyEnds(a)
    expect(levels(a)).toEqual([0, 0, 1, 1])
  })

  it('場地沒有追蹤度的地方（樂園島的場館）：照放，只是沒有追蹤度可加', () => {
    const s = setup([avatar(1, {}, [], { actor: 'pc' })], [lace()])
    delete (s as { field?: unknown }).field
    const a = arena(s, { pop: 40 })
    cast(a, 'a1', [RALLY])
    expect(a.battle.field.trace).toBeUndefined()
    expect(crowdOf(a.battle).rally).toBeDefined()
  })

  it('人氣 39 用不了、人氣 40 才行：原因是「親衛隊還叫不動這麼多人（人氣要 40）。」；用不了的時候什麼都沒變', () => {
    const low = arena(idolTeam([lace()]), { pop: 39 })
    turnTo(low, 'a1')
    const before = JSON.stringify(low.battle)
    const why = reasons(low, { action: I('summon') })
    expect(why).toEqual(['親衛隊還叫不動這麼多人（人氣要 40）。'])
    expect(JSON.stringify(low.battle)).toBe(before)
    expect(rallyBlocks(low.k, low.state, low.a(1))).toEqual(['親衛隊還叫不動這麼多人（人氣要 40）。'])
    const ok = arena(idolTeam([lace()]), { pop: 40 })
    turnTo(ok, 'a1')
    expect(reasons(ok, { action: I('summon') })).toEqual([])
    expect(rallyBlocks(ok.k, ok.state, ok.a(1))).toEqual([])
  })

  it('沒有人定義人氣（偶像沒裝）、或這個人沒有寫過人氣：當 0，用不了；敵方的單位（招牌行動）不看人氣', () => {
    const bare = arena(idolTeam([lace()]), { noPop: true })
    turnTo(bare, 'a1')
    expect(reasons(bare, { action: I('summon') })).toEqual(['親衛隊還叫不動這麼多人（人氣要 40）。'])
    const zero = arena(idolTeam([lace()]))
    turnTo(zero, 'a1')
    expect(reasons(zero, { action: I('summon') })).toEqual(['親衛隊還叫不動這麼多人（人氣要 40）。'])
    // 敵方：沒有人氣這回事，照放
    const foe = arena(setup([calm(1, { actor: 'pc' })], [lace('elite', { tags: ['lace'] })]), { noPop: true })
    expect(() => cast(foe, 'f1', [RALLY])).not.toThrow()
    expect(crowdOf(foe.battle).rally?.side).toBe('foe')
  })

  it('人氣的門檻在規則表（netcombat_rule.crowd.rally_pop）：資料可以改；壞的整批擋下', () => {
    const rule = (crowd: Rec): ContentPack => ({ id: 'rule_pack', content: { netcombat_rule: [{ id: 'default', crowd }] } }) as unknown as ContentPack
    const a = arena(idolTeam([lace()]), { pop: 20, packs: [rule({ rally_pop: 20 })] })
    turnTo(a, 'a1')
    expect(reasons(a, { action: I('summon') })).toEqual([])
    const b = arena(idolTeam([lace()]), { pop: 39, packs: [rule({ rally_pop: 60 })] })
    turnTo(b, 'a1')
    expect(reasons(b, { action: I('summon') })).toEqual(['親衛隊還叫不動這麼多人（人氣要 60）。'])
    expect(ruleProblems({ id: 'default', crowd: { rally_pop: 101 } }).join('')).toMatch(/rally_pop/)
    expect(ruleProblems({ id: 'default', crowd: { watch_pin: 3 } }).join('')).toMatch(/watch_pin/)
    expect(ruleProblems({ id: 'default', crowd: { nope: 1 } }).join('')).toMatch(/crowd\.nope/)
    expect(ruleProblems({ id: 'default', crowd: { rally_pop: 40, watch_pin: -4, lace_prefix: 'lace:', lace_except: 'wild', watch_quiet: 'lace:pink' } })).toEqual([])
  })

  it('被遠端操控的人放召集：「現在要打的那一方」是他自己這一邊，受益的是對面（用核心的 hostileSide）', () => {
    const a = arena(setup([avatar(1, { idol: 3 }, [I('cheer_on'), I('summon')], { actor: 'pc', armor: 0 }), calm(2), calm(3), calm(4)], [lace('minion', { armor: 0 })]), { pop: 40 })
    a.a(1).puppet = { control: 'player' }
    cast(a, 'a1', [RALLY])
    expect(crowdOf(a.battle).rally?.side).toBe('foe')
    expect(levels(a, 'foe')).toEqual([1, 1, 1, 1])
    expect(levels(a)).toEqual([0, 0, 1, 1])
    delete a.a(1).puppet
    nextRound(a)
    // 灌的是我方第 1 格
    expect(a.a(1).load!.now).toBe(4)
    expect(a.f(1).load!.now).toBe(0)
  })

  it('群眾不是單位：不佔站位、不在單位的清單裡、攻擊的目標選不到、掛著的東西不多', () => {
    const a = arena(idolTeam([lace(), lace()]), { pop: 40 })
    const ids = Object.keys(a.battle.units)
    const overlays = a.battle.overlays.length
    const reserve = JSON.stringify(a.battle.reserve)
    turnTo(a, 'a1')
    doAct(a, 'a1', { action: I('summon') })
    nextRound(a)
    expect(Object.keys(a.battle.units)).toEqual(ids)
    expect(a.battle.overlays).toHaveLength(overlays)
    expect(JSON.stringify(a.battle.reserve)).toBe(reserve)
    turnTo(a, 'a2')
    const attack = opt(a, 'net_attack')
    // 攻擊能選的只有敵方的單位，沒有「群眾」可選
    expect(attack?.targets.map((t) => ('unit' in t.target ? t.target.unit : '?')).sort()).toEqual(['f1', 'f2'])
  })

  it('打到一半存檔讀回來：期限與還原用的遮蔽都在，讀回來的戰鬥照樣到期還原', () => {
    const a = arena(idolTeam([lace('minion', { armor: 0 })], { cover: [0, 1, 1, 2] }), { pop: 40 })
    turnTo(a, 'a1')
    doAct(a, 'a1', { action: I('summon') })
    nextRound(a)
    const saved = JSON.parse(JSON.stringify(a.state)) as GameState
    expect(saved.battle!.field['crowd:rally:until']).toBe(2)
    expect(saved.battle!.field['crowd:rally:cover:2']).toBe(1)
    const b: Arena = { ...a, state: saved, battle: saved.battle!, run: (dice) => (dice ? fixDice(new BattleRun(a.k, saved, saved.battle!), dice) : new BattleRun(a.k, saved, saved.battle!)), a: (i) => saved.battle!.units[`a${i}`]!, f: (i) => saved.battle!.units[`f${i}`]! }
    expect(crowdOf(b.battle).rally).toEqual({ side: 'ally', until: 2, load: 4, by: 'a1' })
    untilRallyEnds(b)
    expect(levels(b)).toEqual([0, 1, 1, 2])
    expect(crowdKeys(b)).toEqual([])
  })

  it('畫面資料 netBattleView.crowd：哪一邊、還剩幾輪（含這一輪）、每輪灌多少、圍觀開著沒有；沒有群眾是 null 與 false', () => {
    const a = arena(idolTeam([lace()]), { pop: 40 })
    expect(netBattleView(a.k, a.state)!.crowd).toEqual({ rally: null, watch: false })
    turnTo(a, 'a1')
    doAct(a, 'a1', { action: I('summon') })
    expect(netBattleView(a.k, a.state)!.crowd).toEqual({ rally: { side: 'ally', left: 2, load: 4, by: 'a1' }, watch: false })
    nextRound(a)
    expect(netBattleView(a.k, a.state)!.crowd.rally!.left).toBe(1)
    cast(a, 'a1', [WATCH])
    expect(netBattleView(a.k, a.state)!.crowd.watch).toBe(true)
    untilRallyEnds(a)
    expect(netBattleView(a.k, a.state)!.crowd).toEqual({ rally: null, watch: true })
  })

  it('效果的格式：kind 要寫、rounds 與 load 只有召集能寫、範圍；多餘的欄位擋下', () => {
    const a = arena(idolTeam([lace()]), { pop: 40 })
    const bad = (e: Rec): string => a.k.battle.effectProblems([{ op: 'net.crowd', ...e }]).join('；')
    expect(a.k.battle.effectProblems([RALLY, WATCH])).toEqual([])
    expect(bad({})).toMatch(/kind/)
    expect(bad({ kind: 'mob' })).toMatch(/kind/)
    expect(bad({ kind: 'watch', rounds: 2 })).toMatch(/rounds/)
    expect(bad({ kind: 'watch', load: 2 })).toMatch(/load/)
    expect(bad({ kind: 'rally', rounds: 0 })).toMatch(/rounds/)
    expect(bad({ kind: 'rally', load: 31 })).toMatch(/load/)
    expect(bad({ kind: 'rally', trace: -1 })).toMatch(/trace/)
    expect(bad({ kind: 'rally', nope: 1 })).toMatch(/nope/)
  })
})

// ===================================================================================================================
// 二、圍觀
// ===================================================================================================================

/** 玩家一邊用 end_turn 往前走、敵人用 battleAuto：把每一步的狀態接回 arena。回傳走過的每一拍。 */
function play(a: Arena, rounds: number): TimelineBeat[] {
  const beats: TimelineBeat[] = []
  const take = (draft: { changes: unknown[]; timeline: TimelineBeat[] }): void => {
    const change = (draft.changes as Array<{ op: string; state?: Arena['battle'] }>).find((c) => c.op === 'battle')!
    a.state.battle = change.state!
    Object.assign(a, { battle: change.state })
    beats.push(...draft.timeline)
  }
  const end = a.battle.round + rounds
  for (let i = 0; i < 400 && !a.battle.result && a.battle.round < end; i++) {
    const cur = a.battle.units[a.battle.order[a.battle.turn] ?? '']
    if (!cur || cur.out) {
      advance(a.run())
      continue
    }
    if (cur.control === 'ai') take(battleAuto(a.k, a.state))
    else take(battleAct(a.k, a.state, { action: 'end_turn' }))
  }
  return beats
}

/** 站在第 1 格、餘韻疊滿的我方隊員（釘得住的樣子）加一個要抓人的敵人。 */
const catcher = (tags: string[], o: Rec = {}) =>
  lace('elite', {
    tags, weapons: [], skills: { interface: 8 }, attrs: { ...laceUnit('elite', 1).attrs, intellect: 30 }, ap: { now: 6, max: 6, regen: 3 },
    ai: { focus: 1, floor: 1, mode: 'capture', fleeBelow: 0, prefer_slots: [1], coverUse: 0 }, ...o,
  })
const pinnable = (o: Rec = {}) => calm(1, { actor: 'pc', layers: 3, layersMax: 3, ...o })

describe('圍觀：企業的蕾絲不能釘住、粉蕾絲不攻擊、其他敵人的釘住檢定 −4、追蹤度 +10、到戰鬥結束（CYBERSPACE 第 5 節；SKILL_TREES 主播「圍觀」）', () => {
  it('技能「圍觀」（導流階 1 以上才用得了）：追蹤度立刻 +10、場地記著圍觀；每場 1 次', () => {
    const a = arena(setup([avatar(1, { streamer: 5 }, [ST('spotlight'), ST('bystanders')], { actor: 'pc' })], [lace()]), { channel: { subs: 12000, cred: 65 } })
    turnTo(a, 'a1')
    expect(opt(a, ST('bystanders'))!.ok).toBe(true)
    expect(opt(a, ST('bystanders'))!.cost).toEqual({ ap: 2 })
    const t0 = trace(a)
    const beats = doAct(a, 'a1', { action: ST('bystanders') })
    expect(trace(a)).toBe(t0 + 10)
    expect(crowdOf(a.battle).watch).toEqual({ by: 'a1', side: 'foe' })
    expect(untagged(beats, 'watch', 'in')).toHaveLength(1)
    expect(opt(a, ST('bystanders'))!.blocks.join('')).toMatch(/用過了/)
  })

  it('其他敵人的釘住檢定少 4（固定骰子比對）：同一個骰面、同一個 DC，擲出來的總和差 4；被圍觀之前與我方自己的不受影響', () => {
    const make = (watch: boolean) => {
      const a = arena(setup([pinnable()], [lace('elite', { tags: ['lace'], weapons: [], ram: undefined })]))
      if (watch) cast(a, 'a1', [WATCH])
      return a
    }
    const total = (a: Arena): { total: number; dc: number } => {
      const run = a.run([10, ...FILL])
      pinUnit(run, a.f(1), a.a(1))
      const roll = run.beats.find((b) => b.roll)!.roll!
      return { total: roll.total, dc: roll.dc }
    }
    const plain = total(make(false))
    const watched = total(make(true))
    expect(watched.dc).toBe(plain.dc)
    expect(watched.total).toBe(plain.total - 4)
    // 圍觀不動我方自己的釘住
    const modsOf = (x: Arena, id: string, tag: string): number => x.run().mods('save', x.battle.units[id]!, undefined, undefined, [tag]).reduce((s, p) => s + p.value, 0)
    const a = make(true)
    const b = make(false)
    expect(modsOf(a, 'a1', 'pin')).toBe(modsOf(b, 'a1', 'pin'))
    expect(modsOf(a, 'f1', 'pin')).toBe(modsOf(b, 'f1', 'pin') - 4)
    // 別的檢定標籤不受影響
    expect(modsOf(a, 'f1', 'hack')).toBe(modsOf(b, 'f1', 'hack'))
  })

  it('釘住的減值在規則表（crowd.watch_pin）：資料可以改', () => {
    const rule: ContentPack = { id: 'rule_pack', content: { netcombat_rule: [{ id: 'default', crowd: { watch_pin: -6 } }] } } as unknown as ContentPack
    const modsOf = (x: Arena): number => x.run().mods('save', x.f(1), undefined, undefined, ['pin']).reduce((s, p) => s + p.value, 0)
    const a = arena(setup([pinnable()], [lace('elite', { tags: [], weapons: [] })]), { packs: [rule] })
    const before = modsOf(a)
    cast(a, 'a1', [WATCH])
    expect(modsOf(a)).toBe(before - 6)
  })

  it('企業蕾絲不能釘住：行動灰掉（原因寫明）、效果 net.pin 也不成立；沒有圍觀時照樣釘得住；帶 wild 的野生程式不算企業的', () => {
    const a = arena(setup([pinnable()], [catcher(['lace', 'lace:white']), catcher(['lace', 'lace:black']), catcher(['lace', 'lace:pink']), catcher(['lace', 'lace:pink', 'wild']), catcher(['program'])]))
    expect([1, 2, 3, 4, 5].map((i) => isCorporateLace(a.k, a.f(i)))).toEqual([true, true, true, false, false])
    const pin = a.k.battle.getAction('net_pin')!
    // 圍觀之前：全部都能釘（沒有原因）
    expect([1, 2, 3, 4, 5].map((i) => pin.blocks!(a.run(), a.f(i)))).toEqual([[], [], [], [], []])
    cast(a, 'a1', [WATCH])
    const why = '圍觀中：全城都在看，企業的蕾絲不敢動手釘人。'
    expect([1, 2, 3, 4, 5].map((i) => pin.blocks!(a.run(), a.f(i)))).toEqual([[why], [why], [why], [], []])
    // 效果 net.pin（招牌行動用）：企業蕾絲什麼都不做；野生的與程式照釘
    const tryPin = (tags: string[]): boolean => {
      const b = arena(setup([pinnable()], [catcher(tags)]))
      cast(b, 'a1', [WATCH])
      const run = b.run([20, ...FILL])
      run.effects([{ op: 'net.pin', who: 'target' }], { user: run.unit('f1'), target: { unit: 'a1' }, source: SRC })
      return b.a(1).out === 'pinned'
    }
    expect(tryPin(['lace', 'lace:pink'])).toBe(false)
    expect(tryPin(['lace', 'lace:pink', 'wild'])).toBe(true)
    expect(tryPin(['program'])).toBe(true)
  })

  it('粉蕾絲這一場不再釘住任何人：跑十輪都沒有（沒圍觀時同一場照樣釘得到），也不攻擊（只留在場上）', () => {
    // 對照：沒有圍觀，粉蕾絲抓人（要活的）：幾輪之內釘住第 1 格餘韻疊滿的人
    const control = arena(setup([pinnable(), calm(2)], [catcher(['lace', 'lace:pink'])]))
    play(control, 10)
    expect(control.battle.units.a1!.out).toBe('pinned')
    // 圍觀：十輪都沒有人被釘住、沒有人的感載變動、沒有「釘住」的檢定
    const a = arena(setup([pinnable(), calm(2)], [catcher(['lace', 'lace:pink'])]))
    cast(a, 'a1', [WATCH])
    const beats = play(a, 10)
    expect(a.battle.round).toBeGreaterThanOrEqual(10)
    expect(Object.values(a.battle.units).filter((u) => u.side === 'ally').map((u) => u.out)).toEqual([undefined, undefined])
    expect(beats.filter((b) => b.tag === 'pin')).toEqual([])
    expect(beats.some((b) => b.text.includes('釘住') && b.roll)).toBe(false)
  })

  it('粉蕾絲帶武器也不攻擊（圍觀中攻擊類的行動付不起）；黑蕾絲只是不能釘，攻擊照舊；沒有圍觀時粉蕾絲照攻擊', () => {
    const gun = netAvatar(0, 1, {}).weapons
    const hurt = (tag: string, watch: boolean): number => {
      const a = arena(setup([calm(1, { actor: 'pc', evade: 0 })], [lace('elite', { tags: ['lace', tag], weapons: gun, ap: { now: 6, max: 6, regen: 3 }, ai: { focus: 1, floor: 1, mode: 'neural', fleeBelow: 0, prefer_slots: [1], coverUse: 0 } })]))
      if (watch) cast(a, 'a1', [WATCH])
      play(a, 3)
      const me = a.battle.units.a1!
      return me.load!.now + me.layers * 100
    }
    expect(hurt('lace:pink', false)).toBeGreaterThan(0)
    expect(hurt('lace:pink', true)).toBe(0)
    expect(hurt('lace:black', true)).toBeGreaterThan(0)
  })

  it('圍觀到戰鬥結束：中途不會自己消失；戰鬥結束的報告把戰鬥狀態整個清掉（效果跟著沒了）', () => {
    const a = arena(setup([calm(1, { actor: 'pc' })], [lace('minion', { weapons: [] })]))
    cast(a, 'a1', [WATCH])
    for (let i = 0; i < 5; i++) nextRound(a)
    expect(crowdOf(a.battle).watch).toBeDefined()
    a.run().finish('win', '測試：打贏了。')
    const draft = endBattle(a.k, a.state)
    expect(draft.changes.some((c) => c.op === 'battle' && (c as { state?: unknown }).state === null)).toBe(true)
    const after = clone(a.state)
    a.k.changes.applyAll(after, draft.changes)
    expect(after.battle).toBeNull()
  })

  it('打到一半存檔讀回來：圍觀還在（誰放的、哪一邊）', () => {
    const a = arena(setup([pinnable()], [catcher(['lace', 'lace:pink'])]))
    cast(a, 'a1', [WATCH])
    const saved = JSON.parse(JSON.stringify(a.state)) as GameState
    expect(crowdOf(saved.battle!)).toEqual({ watch: { by: 'a1', side: 'foe' } })
    const run = new BattleRun(a.k, saved, saved.battle!)
    expect(a.k.battle.getAction('net_pin')!.blocks!(run, saved.battle!.units.f1!)).toHaveLength(1)
  })

  it('效果的 who 不影響：放的人是誰就是誰（效果只看 ctx.user）；敵方放圍觀圍到的是我方', () => {
    const a = arena(setup([pinnable()], [lace('elite', { tags: ['lace', 'lace:white'] })]))
    cast(a, 'f1', [WATCH])
    expect(crowdOf(a.battle).watch).toEqual({ by: 'f1', side: 'ally' })
    // 我方的蕾絲才被圍觀；敵方的企業蕾絲不受影響
    const pin = a.k.battle.getAction('net_pin')!
    expect(pin.blocks!(a.run(), a.f(1))).toEqual([])
  })
})

// ===================================================================================================================
// 三、導流階與人氣換成真的來源
// ===================================================================================================================

describe('導流階與人氣：換成真的來源（channel 的 flow_tier、人氣的量表）再對一次', () => {
  const streamer = (ids: string[]) => avatar(1, { streamer: 5 }, ids, { actor: 'pc' })
  const SP = ST('spotlight')

  it('真的頻道：訂閱 12,000、公信力 65 → 導流階 3；訂閱 12,000、公信力 59 → 2；沒有開頻道 → 0', () => {
    const tier = (o: ArenaOpts): number => {
      const a = arena(setup([streamer([SP])], [lace()]), o)
      return a.k.stats.stat(a.state, 'pc', 'flow_tier')
    }
    expect(tier({ channel: { subs: 12000, cred: 65 } })).toBe(3)
    expect(tier({ channel: { subs: 12000, cred: 59 } })).toBe(2)
    expect(tier({})).toBe(0)
  })

  it('灌流：傷害加導流階（最多 +3）：真的頻道 3 階比沒有頻道多 3 點；1 階多 1 點、2 階多 2 點', () => {
    const dealt = (o: ArenaOpts): number => {
      const a = arena(setup([streamer([SP, ST('expose'), ST('flood')])], [lace('minion', { load: { now: 0, max: 200 }, armor: 0 })]), o)
      turnTo(a, 'a1')
      doAct(a, 'a1', { action: ST('flood'), target: { unit: 'f1' }, pick: { way: 'avatar' } }, [15])
      return a.f(1).load!.now
    }
    const none = dealt({})
    expect(none).toBeGreaterThan(0)
    expect(dealt({ channel: { subs: 12000, cred: 65 } }) - none).toBe(3)
    expect(dealt({ channel: { subs: 1500, cred: 50 } }) - none).toBe(1)
    expect(dealt({ channel: { subs: 1500, cred: 65 } }) - none).toBe(2)
  })

  it('沒有頻道：洗版、圍觀、插播灰掉，原因是「還沒有頻道。」；有頻道（導流階 1 以上）就能用', () => {
    const ids = [SP, ST('spam'), ST('bystanders'), ST('cut_in')]
    const none = arena(setup([streamer(ids)], [lace()]))
    turnTo(none, 'a1')
    for (const id of [ST('spam'), ST('bystanders'), ST('cut_in')]) {
      expect(opt(none, id)!.ok, id).toBe(false)
      expect(opt(none, id)!.blocks, id).toContain('還沒有頻道。')
    }
    const real = arena(setup([streamer(ids)], [lace()]), { channel: { subs: 1000, cred: 50 } })
    turnTo(real, 'a1')
    for (const id of [ST('spam'), ST('bystanders'), ST('cut_in')]) expect(opt(real, id)!.ok, id).toBe(true)
  })
})

// ===================================================================================================================
// 四、現實的戰鬥
// ===================================================================================================================

describe('現實的戰鬥放這兩個效果：不生效，狀態不變', () => {
  it('meat 的戰場：召集、圍觀的效果什麼都不做（場地、遮蔽、追蹤度、單位都不變），技能也沒有這兩個行動', () => {
    const k = createKernel([...BASE])
    k.content.loadPack(RULES)
    k.content.loadPack(trees())
    readyFeatures(k)
    const state = makeState()
    Object.assign(state, { meters: { popularity: { pc: 90 } } })
    const battle = clone(setupBattle(k, state, BATTLE_SETUPS.encounter()).battle)
    state.battle = battle
    const before = JSON.stringify(battle)
    const run = new BattleRun(k, state, battle)
    run.effects([RALLY, WATCH, { ...RALLY, who: 'self' }], { user: run.unit('a1'), source: SRC })
    expect(JSON.stringify(battle)).toBe(before)
    expect(Object.keys(battle.field).filter((x) => x.startsWith('crowd:'))).toEqual([])
    // 圓環上沒有（技能只有內海欄，行動只在內海）
    for (const id of [I('summon'), ST('bystanders')]) expect(k.battle.actionsFor('meat').map((d) => d.id)).not.toContain(id)
  })
})
