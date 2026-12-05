// 驗收測試：dev/work/M7-tuning-engine.md（cpp-architect；併 M7-small-3 與 UI-ENGINE-I-1 的 Q1、Q2）。規格：LEWD_SYSTEM 第 4 節的十一條、dev/work/DOC-DATA-1.md E1～E11
// （DD-4 甲、DD-5 甲、DD-6 甲）、DOC2-2（焊死）、dev/work/M7-engine-I.md GI-3、dev/work/UI-ENGINE-I-1.md Q1、Q2；dev/adr/0059。不變式 2609～2626。
// 內容一律用測試自帶的最小假資料（調校 tn_*、一條街的診所、兩個戰鬥狀態）；有人在看用假的功能回答掛點 audience；導演、任務、社群走整組功能加 CORE_PACK。

import { describe, expect, it } from 'vitest'
import type { BattleSetup, BattleUnit, ContentPack, Feature, Game, GameState, Kernel, Report, ReportDraft } from '../../src'
import {
  ActionBlocked, AFTERGLOW_NONE, ASSIST_BONUS, BattleRun, CARRY_TAG, ContentError, MECH_TAG, NET_TAG, NO_INTIMACY_ANCHOR, RESIST_LACE, WATCHED_TAG, assistFrom, attachActivityEnd, audienceOf,
  audienceTags, checkParts, clone, effectCtx, endActivity, isRecord, meterOf, passiveProblems, rollCheck, setupBattle, startRound, vsStat,
} from '../../src'
import { allFeatures } from '../../src/features'
import { characterFeature } from '../../src/features/character'
import { combatFeature } from '../../src/features/combat'
import { contractFeature, contractOf, resistPlan } from '../../src/features/contract'
import { deckFeature } from '../../src/features/deck'
import { carryTags, lendDraft } from '../../src/features/deck/lend'
import { chooseOption, eventView, fillNames, openEventOf, roleAttrs, tokenNames } from '../../src/features/director'
import { accept, fixerFeature, go, jobOf, readFixer } from '../../src/features/fixer'
import type { Offer } from '../../src/features/fixer'
import { FAME_GAIN_STAT, lewdFeature } from '../../src/features/lewd'
import { questOfNpc } from '../../src/features/npcs'
import { openingInit } from '../../src/features/scene'
import { planSink } from '../../src/features/scene/close'
import { STAGE_AUDIENCE, stageAudience } from '../../src/features/channel/episode'
import { fameGain, readSocial } from '../../src/features/social'
import {
  TUNING_BODYGUARD, TUNING_SWAP_ACTION, bridgeView, installBlock, installDraft, removeBlock, swapBlock, swapDraft, swapQuote, targetChoices, tuningFeature, tuningList,
} from '../../src/features/tuning'
import { arrive, worldFeature } from '../../src/features/world'
import { CORE_PACK } from '../../data'
import { TEST_NET_COMBAT, enemyUnit, laceUnit, makeActor, makeGame, netAvatar } from '../../src/testkit'
import { arena, netDuel } from '../helpers/battle'

type Rec = Record<string, any>

// ---- 假資料 ----

const MAP = {
  id: 'm_tstreet', kind: 'street', size: [6, 3],
  sheets: [{
    id: 'street', name: '街', size: [6, 3], layout: ['#F.F.#', 'E.12.E', '######'],
    cells: [{ id: 'F1', at: [1, 0], mark: 'F', name: '一號' }, { id: 'F2', at: [3, 0], mark: 'F', name: '二號' }, { id: 'E1', at: [0, 1], mark: 'E', name: '西口' }, { id: 'E2', at: [5, 1], mark: 'E', name: '東口' }],
    spots: [{ id: '!1', at: [2, 1], cover: 'sparse' }, { id: '!2', at: [3, 1], cover: 'dense' }],
  }],
}

/** 戰鬥狀態：護衛（照 data/rules/battle_statuses.json）。 */
const BODYGUARD_STATUS = { id: 'bodyguard', name: '護衛', desc: '有人擋在他前面。', until: 'source_turn_start', turns: 1, kind: 'buff', guard: true, charges: 2 }

const SPOT_EFFECTS = [{ check: { tags: ['watched'] }, amount: 2 }, { check: { tags: ['audience:1'] }, amount: 1 }, { check: { tags: ['audience:2'] }, amount: 1 }]
const TUNINGS: Rec[] = [
  // 聚光：被注視 +2、觀眾越多越高（最多 +4）；沒人看定力 −2（E1～E3）
  { id: 'tn_spot', name: '聚光', desc: '被看著就發光。', effects: SPOT_EFFECTS, cons: [{ check: { skills: ['composure'] }, amount: -2, if: [{ kind: 'not', of: { kind: 'watched' } }] }], flags: ['fame_double'] },
  // 忠犬：指定一個人（E5、E6）
  { id: 'tn_dog', name: '忠犬', desc: '眼裡只有一個人。', target: 'person', effects: [{ stat: 'assist_vs.$target', amount: 2 }, { stat: 'docility_vs.$target', amount: 30 }, { check: { vs: '$target' }, amount: 4 }], flags: ['guard_target'] },
  // 冰后：抵抗誘惑、粉蕾絲（E7）；親密拉不回、餘韻沒有正面（E8、E9）
  { id: 'tn_ice', name: '冰后', desc: '什麼都進不來。', effects: [{ check: { tags: ['resist_lure'] }, amount: 3 }, { check: { tags: ['resist_lace'] }, amount: 2 }], flags: ['no_intimacy_anchor', 'afterglow_none'] },
  // 共鳴：搭檔在旁邊、帶潛、機甲（E10）；搭檔過載自己也受一半（E11）
  { id: 'tn_echo', name: '共鳴', desc: '和一個人連在一起。', target: 'ally', effects: [{ check: { tags: ['carry', 'mech'] }, amount: 2 }, { check: { skills: ['piloting'] }, amount: 1, if: [{ kind: 'ally_near', who: '$target' }] }], flags: ['partner_overload'] },
  // 渴求・Endless 與一般版（DOC2-2）
  { id: 'tn_endless', name: '渴求・Endless', desc: '拔不掉。', effects: [], flags: ['no_load_decay'] },
  { id: 'tn_crave', name: '渴求', desc: '一般版。', effects: [], flags: ['no_load_decay'] },
]

const TPACK = (patch: (c: Record<string, Rec[]>) => void = () => {}): ContentPack => {
  const c: Record<string, Rec[]> = {
    special_map: [structuredClone(MAP)],
    facility_type: [{ id: 'fac_tune_t', name: '調校診所', tuning: { install: true } }],
    district: [{ id: 'd_thive', name: '測蜂巢', grade: 1, blocks: ['b_tstreet'] }],
    block: [{ id: 'b_tstreet', district: 'd_thive', name: '診所街', kind: 'block', map: 'm_tstreet', exits: {}, facilities: { F1: { type: 'fac_tune_t', name: '調校診所' } } }],
    battle_status: [structuredClone(BODYGUARD_STATUS)],
    tuning: structuredClone(TUNINGS),
  }
  patch(c)
  return { id: 'tuning_engine_t', content: c as unknown as ContentPack['content'] }
}

const BRIDGE = { sensitivity: 30, tolerance: 30, craving: 30, docility: 40 }
const buddy = (o: Rec = {}) => makeActor({ id: 'npc_buddy', name: '小白', role: 'companion', age: 26, gender: 'female', skills: { negotiate: 2, cyberware: 0 }, ext: { bridge: { ...BRIDGE } }, ...o })

/** 有人在看：假的功能照 AUD.tier 回答主角（undefined 是不答）。 */
const AUD: { tier: number | undefined; second: number | undefined } = { tier: undefined, second: undefined }
const audA: Feature = { id: 't_aud_a', install(k) { k.hooks.on('audience', 't_aud_a', ({ actor }) => (actor === 'pc' && AUD.tier !== undefined ? { tier: AUD.tier, by: 'aud_a' } : undefined)) } }
const audB: Feature = { id: 't_aud_b', install(k) { k.hooks.on('audience', 't_aud_b', ({ actor }) => (actor === 'pc' && AUD.second !== undefined ? { tier: AUD.second, by: 'aud_b' } : undefined)) } }

/** 調校的一局：角色、世界、橋、甲板、調校、戰鬥（＋假的觀眾）。主角有橋、站在第 3 天 10:00；隊上有小白（也有橋）。 */
const tg = (o: { pc?: Rec; pack?: ContentPack; extra?: Feature[]; actors?: ReturnType<typeof makeActor>[] } = {}) => makeGame({
  features: [characterFeature, worldFeature, lewdFeature, deckFeature, tuningFeature, combatFeature, audA, audB, ...(o.extra ?? [])], content: [o.pack ?? TPACK()], seed: 7,
  pc: { hp: 40, skills: { composure: 1, perform: 2, cyberware: 3, negotiate: 3, piloting: 1 }, attrs: { tech: 14 }, ext: { bridge: { ...BRIDGE } }, ...(o.pc ?? {}) },
  actors: o.actors ?? [buddy()],
  patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 20000, cash: 1000 } },
}).game
type G = ReturnType<typeof tg>

/** 整組功能加 CORE_PACK 加這裡的內容（導演、任務、社群、直播、場景）。 */
const full = (more: (c: Record<string, Rec[]>) => void = () => {}, o: { pc?: Rec; actors?: ReturnType<typeof makeActor>[] } = {}) => makeGame({
  features: allFeatures(), content: [CORE_PACK, TPACK(more)], seed: 11,
  pc: { hp: 40, skills: { negotiate: 3 }, ext: { bridge: { ...BRIDGE } }, ...(o.pc ?? {}) },
  actors: o.actors ?? [buddy()],
  patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 20000, cash: 1000 } },
} as never).game

const draft = (changes: ReportDraft['changes'], action = 'test.step'): ReportDraft => ({
  kind: 'action', action, location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
})
/** 內建的效果（照寫的算），套用。回傳變更、提醒與錯誤。 */
const fx = (g: Game, effects: Rec[], actor = 'pc') => {
  const ctx = effectCtx(g.k, g.state, { source: 'builtin', actor })
  const errors = g.k.effects.validate(effects as never, ctx)
  if (errors.length > 0) return { errors, changes: [] as ReportDraft['changes'], clamps: [] as Rec[] }
  const res = g.k.effects.resolve(effects as never, ctx)
  if (res.errors.length === 0 && res.changes.length > 0) g.commit(draft(res.changes, 'test.effect'))
  return { errors: res.errors, changes: res.changes, clamps: res.clamps as Rec[] }
}
const ext = (g: Game, actor = 'pc'): Rec => (g.state.actors[actor]!.ext.tuning ?? {}) as Rec
const partsLabelled = (g: Game, label: string, ctx: { attr: any; skill?: string; tags?: string[]; target?: string }, actor = 'pc'): number[] =>
  checkParts(g.k.stats, g.state, actor, { attr: ctx.attr, skill: ctx.skill, tags: ctx.tags ?? [], ...(ctx.target ? { target: ctx.target } : {}) }).filter((p) => p.label === label).map((p) => p.value)
const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0)
const reasonOf = (fn: () => unknown): string => {
  try { fn() } catch (e) { return e instanceof Error ? e.message : String(e) }
  return ''
}

// =================================================================================================================================
// E1、E2：有人在看
// =================================================================================================================================

describe('不變式 2609：掛點 audience、條件 watched、檢定標籤 watched 與 audience:<n>（E1、E2）', () => {
  it('audienceOf：好幾個回答取級距最高的（不相加，最多 2）、by 是回答到最高級距的；沒有回答是 null；audienceTags 累加', () => {
    const g = tg()
    AUD.tier = undefined; AUD.second = undefined
    expect(audienceOf(g.k, g.state, 'pc')).toBeNull()
    AUD.tier = 1; AUD.second = 0
    expect(audienceOf(g.k, g.state, 'pc')).toEqual({ tier: 1, by: ['aud_a'] })
    AUD.second = 1
    expect(audienceOf(g.k, g.state, 'pc')).toEqual({ tier: 1, by: ['aud_a', 'aud_b'] })
    AUD.tier = 9
    expect(audienceOf(g.k, g.state, 'pc')!.tier).toBe(2)
    expect(audienceOf(g.k, g.state, 'npc_buddy')).toBeNull()
    expect(audienceTags(null)).toEqual([])
    expect(audienceTags(0)).toEqual(['watched'])
    expect(audienceTags(2)).toEqual(['watched', 'audience:1', 'audience:2'])
    AUD.tier = undefined; AUD.second = undefined
  })

  it('條件 watched { min_tier? } 看 ctx.actor（沒寫看主角）；核心照 audience 發檢定標籤；格式：min_tier 只收 1～2', () => {
    const g = tg()
    const ctx = { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules }
    AUD.tier = undefined
    expect(g.k.conditions.test({ kind: 'watched' }, ctx)).toBe(false)
    expect(g.k.stats.checkTags(g.state, 'pc', { attr: 'charm', tags: [] })).not.toContain(WATCHED_TAG)
    AUD.tier = 1
    expect(g.k.conditions.test({ kind: 'watched' }, ctx)).toBe(true)
    expect(g.k.conditions.test({ kind: 'watched', min_tier: 1 } as never, ctx)).toBe(true)
    expect(g.k.conditions.test({ kind: 'watched', min_tier: 2 } as never, ctx)).toBe(false)
    expect(g.k.conditions.test({ kind: 'watched' }, { ...ctx, actor: 'npc_buddy' })).toBe(false)
    expect(g.k.stats.checkTags(g.state, 'pc', { attr: 'charm', tags: [] })).toEqual(expect.arrayContaining(['watched', 'audience:1']))
    expect(g.k.stats.checkTags(g.state, 'pc', { attr: 'charm', tags: [] })).not.toContain('audience:2')
    expect(g.k.conditions.validate({ kind: 'watched', min_tier: 3 } as never).join()).toContain('min_tier')
    expect(g.k.conditions.validate({ kind: 'watched', who: 'x' } as never).join()).toContain('who')
    AUD.tier = undefined
  })

  it('live 回答：直播中，主角與隊上的人有人在看，冷清 0、熱 1、爆 2；隊外的人、沒在直播不答', () => {
    const g = full()
    expect(audienceOf(g.k, g.state, 'pc')).toBeNull()
    const live = (heat: number) => { g.state.ext.live = { session: { id: 'ls_t', mode: 'activity', template: 't', by: 'pc', heat }, seq: 1, log: [] } }
    live(0)
    expect(audienceOf(g.k, g.state, 'pc')).toEqual({ tier: 0, by: ['live'] })
    expect(audienceOf(g.k, g.state, 'npc_buddy')).toEqual({ tier: 0, by: ['live'] })
    live(10)
    expect(audienceOf(g.k, g.state, 'pc')!.tier).toBe(1)
    live(20)
    expect(audienceOf(g.k, g.state, 'pc')!.tier).toBe(2)
    g.state.actors.npc_far = makeActor({ id: 'npc_far', name: '路人', role: 'npc' })
    expect(audienceOf(g.k, g.state, 'npc_far')).toBeNull()
  })

  it('scene 回答：成人場景裡還在場的人，這一場有人在看、或不是單人而且三人以上 → 級距 0；兩人沒人看、離場的人不答', () => {
    const g = full()
    const seat = (id: string, out = false) => ({ id, ...(out ? { out: true } : {}) })
    const scene = (o: Rec) => { g.state.ext.scene = { v: 2, id: 'sc_t', kind: 'pair', seats: [seat('pc'), seat('npc_buddy')], circles: [], ...o } }
    scene({})
    expect(audienceOf(g.k, g.state, 'pc')).toBeNull()
    scene({ audience: true })
    expect(audienceOf(g.k, g.state, 'pc')).toEqual({ tier: 0, by: ['scene'] })
    scene({ kind: 'group', seats: [seat('pc'), seat('npc_buddy'), seat('npc_c')] })
    expect(audienceOf(g.k, g.state, 'pc')).toEqual({ tier: 0, by: ['scene'] })
    scene({ kind: 'group', seats: [seat('pc'), seat('npc_buddy'), seat('npc_c', true)] })
    expect(audienceOf(g.k, g.state, 'pc')).toBeNull()
    scene({ audience: true, seats: [seat('pc'), seat('npc_buddy', true)] })
    expect(audienceOf(g.k, g.state, 'npc_buddy')).toBeNull()
  })

  it('舞台的觀眾級距：地下室、小型場地 0，劇場 1，祭典與巨蛋 2；沒列的大小當 0', () => {
    expect(STAGE_AUDIENCE).toEqual({ basement: 0, livehouse: 0, theater: 1, festival: 2, dome: 2 })
    expect(audienceTags(stageAudience('theater'))).toEqual(['watched', 'audience:1'])
    expect(audienceTags(stageAudience('dome'))).toEqual(['watched', 'audience:1', 'audience:2'])
    expect(stageAudience('garage')).toBe(0)
  })
})

describe('不變式 2610：聚光的寫法——被注視 +2、觀眾越多越高、最多 +4，不疊；沒人看定力 −2（E2、E3；DD-6 甲）', () => {
  it('三筆 check.tags 的被動效果：沒人看 0、級距 0 是 +2、1 是 +3、2 是 +4（任何檢定）；cons 的定力 −2 只在沒人看時算', () => {
    const g = tg()
    fx(g, [{ kind: 'tuning', id: 'tn_spot' }])
    const perform = () => sum(partsLabelled(g, '聚光', { attr: 'charm', skill: 'perform' }))
    const composure = () => sum(partsLabelled(g, '聚光', { attr: 'resolve', skill: 'composure' }))
    AUD.tier = undefined
    expect(perform()).toBe(0)
    expect(composure()).toBe(-2)
    for (const [tier, want] of [[0, 2], [1, 3], [2, 4]] as const) {
      AUD.tier = tier
      expect(perform(), `級距 ${tier}`).toBe(want)
      // 被注視時「檢定 +2」不分基本功：定力也吃得到，cons 的 −2 不算
      expect(composure()).toBe(want)
    }
    AUD.tier = undefined
  })
})

// =================================================================================================================================
// E4：豔名加倍
// =================================================================================================================================

describe('不變式 2611：fame_double——豔名的上升 ×2，在每週上限之前算；社群的每週上限比點數（E4）', () => {
  it('lewd 定義 fame_gain_pct（0～300，基礎 0）；fame_double 給 +100：往上加的 ×2、往下的不變', () => {
    const g = tg()
    expect(FAME_GAIN_STAT).toBe('fame_gain_pct')
    expect(g.k.stats.stat(g.state, 'pc', FAME_GAIN_STAT)).toBe(0)
    fx(g, [{ kind: 'fame', key: 'd_thive', amount: 3 }])
    expect(meterOf(g.k, g.state, 'fame', 'd_thive')).toBe(3)
    fx(g, [{ kind: 'tuning', id: 'tn_spot' }])
    expect(g.k.stats.stat(g.state, 'pc', FAME_GAIN_STAT)).toBe(100)
    fx(g, [{ kind: 'fame', key: 'd_thive', amount: 2 }])
    expect(meterOf(g.k, g.state, 'fame', 'd_thive')).toBe(7)
    fx(g, [{ kind: 'fame', key: 'd_thive', amount: -1 }])
    expect(meterOf(g.k, g.state, 'fame', 'd_thive')).toBe(6)
  })

  it('社群發文的豔名：乘過之後夾到這一週剩下的點數（上限 3 點）；滿了不加', () => {
    const g = full()
    g.state.location = { district: 'd_thive', block: 'b_tstreet' }
    const src = { ref: 'ft_t', kind: 'footage', title: '', types: ['intimate'], self: true, tags: [] } as never
    expect(fameGain(g.k, g.state, src)).toMatchObject({ district: 'd_thive', points: 1 })
    fx(g, [{ kind: 'tuning', id: 'tn_spot' }])
    expect(fameGain(g.k, g.state, src)).toMatchObject({ district: 'd_thive', points: 2 })
    g.state.ext.social = { posts: [], seq: 0, week: { posts: 2, fame: 2 } }
    const capped = fameGain(g.k, g.state, src)!
    expect(capped.points).toBe(1)
    expect(capped.changes).toEqual([expect.objectContaining({ op: 'meter', kind: 'fame', key: 'd_thive', delta: 1 })])
    g.state.ext.social = { posts: [], seq: 0, week: { posts: 3, fame: 3 } }
    expect(fameGain(g.k, g.state, src)).toBeNull()
  })

  it('social.post 帶 fame_pts：這一週的豔名加那麼多點（沒寫照 1）；fame_pts 要和 fame 一起寫', () => {
    const g = full()
    const post = (p: Rec) => ({ op: 'social.post', post: { at: 0, ref: 'ft_t', kind: 'footage', title: 't', text: 'x', reach: 0, likes: 0, comments: 0, gained: 0, ...p } })
    g.commit(draft([post({ fame: 'd_thive', fame_pts: 2 })] as never))
    expect(readSocial(g.state).week.fame).toBe(2)
    g.commit(draft([post({ fame: 'd_thive' })] as never))
    expect(readSocial(g.state).week.fame).toBe(3)
    expect(reasonOf(() => g.commit(draft([post({ fame_pts: 2 })] as never)))).toContain('fame_pts')
  })
})

// =================================================================================================================================
// E5、E6：指定的人與只對某一個人的數值
// =================================================================================================================================

describe('不變式 2612：調校的 target 與 $target（E5）', () => {
  it('效果 tuning { target }：記在 ext.tuning.targets，effects 的 $target 換成他；沒有指定的人時用到 $target 的那幾筆不算', () => {
    const g = tg()
    fx(g, [{ kind: 'tuning', id: 'tn_dog', target: 'npc_buddy' }])
    expect(ext(g).targets).toEqual({ tn_dog: 'npc_buddy' })
    expect(vsStat(g.k.stats, g.state, 'pc', 'assist_vs.', 'npc_buddy')).toBe(2)
    expect(vsStat(g.k.stats, g.state, 'pc', 'docility_vs.', 'npc_buddy')).toBe(30)
    expect(sum(partsLabelled(g, '忠犬', { attr: 'charm', skill: 'negotiate', target: 'npc_buddy' }))).toBe(4)
    expect(sum(partsLabelled(g, '忠犬', { attr: 'charm', skill: 'negotiate', target: 'npc_other' }))).toBe(0)
    expect(sum(partsLabelled(g, '忠犬', { attr: 'charm', skill: 'negotiate' }))).toBe(0)
    // 沒有指定的人（裝的時候沒給）：用到 $target 的不算
    const h = tg()
    const r = fx(h, [{ kind: 'tuning', id: 'tn_dog' }])
    expect(ext(h).slots).toContain('tn_dog')
    expect(ext(h).targets ?? {}).toEqual({})
    expect(r.clamps.map((c) => c.notice).join()).toMatch(/指定/)
    expect(vsStat(h.k.stats, h.state, 'pc', 'assist_vs.', 'npc_buddy')).toBe(0)
  })

  it('沒寫 target 時，鑰匙在另一個角色手上就是他（契約的強制安裝寫 locked_by: $a）；自己、查不到的人不記並提醒；tuning_remove 一起清掉', () => {
    const g = tg()
    fx(g, [{ kind: 'tuning', id: 'tn_dog', locked_by: 'npc_buddy', days: 3 }])
    expect(ext(g).targets).toEqual({ tn_dog: 'npc_buddy' })
    fx(g, [{ kind: 'tuning_remove', id: 'tn_dog' }])
    expect(ext(g).targets ?? {}).toEqual({})
    const self = fx(g, [{ kind: 'tuning', id: 'tn_dog', target: 'pc' }])
    expect(ext(g).targets ?? {}).toEqual({})
    expect(self.clamps.length).toBeGreaterThan(0)
    // 格式：不用指定人的調校寫了 target 擋下
    expect(g.k.effects.validate([{ kind: 'tuning', id: 'tn_spot', target: 'npc_buddy' }] as never, effectCtx(g.k, g.state, { source: 'builtin' })).join()).toContain('不用指定人')
  })

  it('ally：要在隊上（或名冊上）；在診所裝要指定的人要給 target、不用的不能給', () => {
    const g = tg()
    g.commit(arrive(g.k, g.state, 'b_tstreet', 'F1'))
    expect(installBlock(g.k, g.state, { id: 'tn_echo' })).toMatch(/指定/)
    expect(installBlock(g.k, g.state, { id: 'tn_spot', target: 'npc_buddy' })).toMatch(/不用指定/)
    g.state.actors.npc_far = makeActor({ id: 'npc_far', name: '路人', role: 'npc' })
    expect(installBlock(g.k, g.state, { id: 'tn_echo', target: 'npc_far' })).toMatch(/隊/)
    expect(installBlock(g.k, g.state, { id: 'tn_echo', target: 'npc_buddy' })).toBeNull()
    // 畫面的選人清單：照 targetProblem 篩，隊上的在前；自己不列
    expect(targetChoices(g.k, g.state, 'pc', 'ally')).toEqual([{ id: 'npc_buddy', name: '小白', party: true }])
    expect(targetChoices(g.k, g.state, 'pc', 'person').map((c) => c.id)).toEqual(['npc_buddy', 'npc_far'])
    const rs = g.commit(installDraft(g.k, g.state, { id: 'tn_echo', target: 'npc_buddy' }))
    expect(rs[0]!.timeline.map((b) => b.text).join()).toContain('小白')
    expect(ext(g).targets).toEqual({ tn_echo: 'npc_buddy' })
    const slot = bridgeView(g.k, g.state, 'pc').slots.find((s) => s.id === 'tn_echo')!
    expect(slot.target).toEqual({ id: 'npc_buddy', name: '小白' })
    expect(tuningList(g.k, g.state, 'pc').find((t) => t.id === 'tn_echo')!.target).toBe('ally')
  })

  it('資料：target 只能是 person、ally；用到 $target 或對人的開關（guard_target、partner_overload）卻沒寫 target 擋下；cons 照被動效果檢查', () => {
    const bad = (e: Rec) => reasonOf(() => tg({ pack: TPACK((c) => { c.tuning!.push({ id: 'tn_bad', name: '壞', desc: '壞。', effects: [], ...e }) }) }))
    expect(bad({ target: 'enemy' })).toContain('target')
    expect(bad({ effects: [{ stat: 'assist_vs.$target', amount: 1 }] })).toContain('$target')
    expect(bad({ flags: ['guard_target'] })).toContain('target')
    expect(bad({ cons: [{ nope: 1 }] })).toContain('cons')
    expect(bad({ target: 'person', effects: [{ check: { vs: '$target' }, amount: 1 }] })).toBe('')
  })
})

describe('不變式 2613：只對某一個人的數值 assist_vs.<人>、docility_vs.<人>；協力挑加值最高的一位（E5、E6）', () => {
  it('兩個數值家族由核心定義：assist_vs 0～10、docility_vs −100～100；vsStat 自己、沒有對象是 0', () => {
    const g = tg()
    expect(g.k.stats.hasStat('assist_vs.anyone')).toBe(true)
    expect(g.k.stats.hasStat('docility_vs.anyone')).toBe(true)
    expect(vsStat(g.k.stats, g.state, 'pc', 'assist_vs.', 'pc')).toBe(0)
    expect(vsStat(g.k.stats, g.state, 'pc', 'assist_vs.', undefined)).toBe(0)
  })

  it('assistFrom：同一項基本功 2 級以上、不是擲的人自己；加值 ＝ 2 ＋ 他的 assist_vs.<擲的人>，挑最高的', () => {
    const g = tg({ actors: [buddy(), makeActor({ id: 'npc_c', name: '小黑', role: 'companion', skills: { negotiate: 2 }, ext: { bridge: { ...BRIDGE } } })] })
    expect(assistFrom(g.k.stats, g.state, 'pc', ['pc', 'npc_buddy', 'npc_c'], 'negotiate')).toEqual({ by: 'npc_buddy', value: ASSIST_BONUS })
    expect(assistFrom(g.k.stats, g.state, 'pc', ['pc'], 'negotiate')).toBeNull()
    expect(assistFrom(g.k.stats, g.state, 'pc', ['npc_buddy'], undefined)).toBeNull()
    fx(g, [{ kind: 'tuning', id: 'tn_dog', target: 'pc' }], 'npc_c')
    expect(assistFrom(g.k.stats, g.state, 'pc', ['npc_buddy', 'npc_c'], 'negotiate')).toEqual({ by: 'npc_c', value: ASSIST_BONUS + 2 })
  })

  it('事件的檢定（roller best）：協力的加值照 assistFrom（小白帶著指定主角的忠犬：+4）', () => {
    const make = () => full((c) => {
      c.event_scope = [{ id: 'sc_tune_t', name: '測', triggers: { home: 0 }, roller: 'best' }]
      c.event = [{ id: 'ev_tune_assist', name: '談', scope: 'sc_tune_t', triggers: ['home'], text: '談一談。', options: [{ id: 'talk', text: '談。', check: ['negotiate', 12], outcomes: { success: [], fail: [] } }] }]
    })
    const plain = make()
    plain.launch('event', { event: 'ev_tune_assist' }, { by: 'test', ref: 'x' })
    const before = eventView(plain.k, plain.state)!.options[0]!.check!
    expect(before).toMatchObject({ roller: 'pc', assist: true })
    const g = make()
    fx(g, [{ kind: 'tuning', id: 'tn_dog', target: 'pc' }], 'npc_buddy')
    g.launch('event', { event: 'ev_tune_assist' }, { by: 'test', ref: 'x' })
    const after = eventView(g.k, g.state)!.options[0]!.check!
    expect(after).toMatchObject({ roller: 'pc', assist: true })
    expect(after.bonus - before.bonus).toBe(2)
  })

  it('契約的抗拒：馴化加上對持約人的 docility_vs；開場的主動權看兩邊對彼此的馴化', () => {
    const g = makeGame({
      features: [characterFeature, lewdFeature, contractFeature, tuningFeature],
      content: [{ id: 'tune_contract_t', content: { faction: [{ id: 'eden_t', name: '伊甸', short: '伊甸', class: 'corp' }], tuning: structuredClone(TUNINGS) } as unknown as ContentPack['content'] }], seed: 7,
      pc: { hp: 40, ext: { bridge: { ...BRIDGE } } }, actors: [makeActor({ id: 'npc_white', name: '白衣', role: 'npc', ext: { bridge: { ...BRIDGE } } })],
      patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 20000, cash: 1000 } },
    }).game
    fx(g, [{ kind: 'contract_sign', holder: { kind: 'person', name: '白衣', npc: 'npc_white' }, type: 'private', relation: 'play' }])
    const docility = () => resistPlan(g.k, g.state, 'pc', contractOf(g.state)!).breakdown.find((b) => b.label === '馴化')!.value
    expect(docility()).toBe(4)
    fx(g, [{ kind: 'tuning', id: 'tn_dog', target: 'npc_white' }])
    expect(docility()).toBe(7)
    const f = full()
    const init = () => openingInit(f.k, f.state, { pc: 'pc', partner: 'npc_buddy', nature: 'mutual', role: 'none' } as never)
    const base = init()
    fx(f, [{ kind: 'tuning', id: 'tn_dog', target: 'npc_buddy' }])
    expect(init()).toBeLessThan(base)
  })
})

// =================================================================================================================================
// E5 護衛、E7 抵抗、E8 親密、E9 餘韻、E10 標籤與條件、E11 過載
// =================================================================================================================================

const fight = (g: G, foes: Rec[] = [enemyUnit('minion', 1)]) => {
  const setup: BattleSetup = { mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [{ from: 'actor', id: 'pc' }, { from: 'actor', id: 'npc_buddy' }], foes: foes.map((u) => ({ from: 'unit', unit: u as Record<string, unknown> })) }
  const battle = clone(setupBattle(g.k, g.state, setup).battle)
  const run = new BattleRun(g.k, g.state, battle)
  const byActor = (id: string) => Object.values(run.battle.units).find((u) => u.actor === id)!
  return { run, pc: byActor('pc'), bud: byActor('npc_buddy'), foe: run.battle.units.f1 as BattleUnit }
}

describe('不變式 2614：guard_target——每一輪開始替指定的人掛一層護衛（來源是自己）', () => {
  it('開打的第一輪就掛上（by 是自己）；指定的人身上有別人給的護衛不蓋；資料沒有 bodyguard 不做', () => {
    expect(TUNING_BODYGUARD).toBe('bodyguard')
    const g = tg()
    fx(g, [{ kind: 'tuning', id: 'tn_dog', target: 'npc_buddy' }])
    const w = fight(g)
    const guard = w.bud.statuses.filter((s) => s.id === 'bodyguard')
    expect(guard).toHaveLength(1)
    expect(guard[0]!.by).toBe(w.pc.id)
    // 別人給的護衛留著
    w.bud.statuses = w.bud.statuses.filter((s) => s.id !== 'bodyguard')
    w.run.applyStatus(w.bud, 'bodyguard', { by: w.foe })
    startRound(w.run)
    expect(w.bud.statuses.filter((s) => s.id === 'bodyguard').map((s) => s.by)).toEqual([w.foe.id])
    const h = tg({ pack: TPACK((c) => { c.battle_status = [] }) })
    fx(h, [{ kind: 'tuning', id: 'tn_dog', target: 'npc_buddy' }])
    expect(fight(h).bud.statuses.some((s) => s.id === 'bodyguard')).toBe(false)
  })
})

describe('不變式 2615：抵抗的標籤——誘惑攻擊 tease 對 resist_lure、粉蕾絲對 resist_lace；一次問齊（E7；DD-5 甲）', () => {
  const source = { kind: 'item', id: 'x', name: 'x' } as const
  const dcOf = (w: ReturnType<typeof fight>, user: BattleUnit, tags: string[]): number => {
    const before = w.run.beats.length
    w.run.effects([{ op: 'check', attr: 'charm', vs: { will: true }, tags, label: '測試' }], { user, target: { unit: w.pc.id }, source })
    return w.run.beats.slice(before).find((b) => b.roll)!.roll!.dc
  }
  it('對意志擲的 tease：冰后的 resist_lure +3 加進防守值；出手的人帶 lace:pink 另加 resist_lace +2；兩個一起寫的同一筆只算一次', () => {
    const plain = tg()
    const base = dcOf(fight(plain), fight(plain).foe, ['tease'])
    const g = tg({ pack: TPACK((c) => { c.tuning!.push({ id: 'tn_both', name: '雙抗', desc: '兩個都寫。', effects: [{ check: { tags: ['resist_lure', 'resist_lace'] }, amount: 1 }] }) }) })
    fx(g, [{ kind: 'tuning', id: 'tn_ice' }])
    const w = fight(g)
    expect(dcOf(w, w.foe, ['tease'])).toBe(base + 3)
    expect(dcOf(w, w.foe, [])).toBe(base)
    const lace = fight(g, [laceUnit('minion', 1, { tags: ['lace', 'lace:pink'] })])
    expect(dcOf(lace, lace.foe, ['tease'])).toBe(base + 5)
    fx(g, [{ kind: 'tuning_remove', id: 'tn_ice' }, { kind: 'tuning', id: 'tn_both' }])
    const both = fight(g, [laceUnit('minion', 1, { tags: ['lace', 'lace:pink'] })])
    expect(dcOf(both, both.foe, ['tease'])).toBe(base + 1)
  })

  it('自己擲的豁免：對手帶 lace:pink 時帶 resist_lace（核心）', () => {
    const g = tg()
    fx(g, [{ kind: 'tuning', id: 'tn_ice' }])
    const lace = fight(g, [laceUnit('minion', 1, { tags: ['lace', 'lace:pink'] })])
    const plain = fight(g)
    const saveSum = (w: ReturnType<typeof fight>) => sum(w.run.mods('save', w.pc, w.foe, undefined, []).map((p) => p.value))
    expect(saveSum(lace) - saveSum(plain)).toBe(2)
    expect(RESIST_LACE).toBe('resist_lace')
  })
})

describe('不變式 2616：no_intimacy_anchor——成人場景結算的沉溺變化是負的就記成 0（E8）', () => {
  it('planSink：主角帶這個單位標籤、總和是負的 → 0，多一筆提醒；正的照算；沒有標籤照算', () => {
    const g = tg()
    const play = () => ({ s: { nature: 'mutual', seats: [{ id: 'pc', sink_gain: 0 }], pc: 'pc' }, rules: { sink_cap: 4, sink: { anchor: -2, forced: 2, anchor_affinity: 60 } }, solo: false, state: g.state }) as never
    const notes: Rec[] = []
    expect(planSink(g.k, play(), ['npc_buddy'], { sink: { kind: 'anchor', amount: -2 } } as never, notes as never).total).toBe(-2)
    fx(g, [{ kind: 'tuning', id: 'tn_ice' }])
    expect(g.k.passives.unitTags(g.state, 'pc')).toContain(NO_INTIMACY_ANCHOR)
    const n2: Rec[] = []
    expect(planSink(g.k, play(), ['npc_buddy'], { sink: { kind: 'anchor', amount: -2 } } as never, n2 as never).total).toBe(0)
    expect(n2.map((n) => n.path)).toEqual(['closing.sink'])
    expect(planSink(g.k, play(), ['npc_buddy'], { sink: { kind: 'other', amount: 2 } } as never, []).total).toBe(2)
  })
})

describe('不變式 2617：afterglow_none——餘韻的正面效果不算（內海檢定的每層 +1、造成的感載 +10%；加倍的也抵掉）（E9）', () => {
  it('內海：帶 afterglow_none 的單位，命中的餘韻加值被抵掉；現實的 −1 照算', () => {
    const net = (tags: string[]) => {
      const a = arena(netDuel([netAvatar(0, 1, { tags, layers: 2 } as never)], [laceUnit()]), [TEST_NET_COMBAT, tuningFeature])
      return sum(a.run().mods('hit', a.ally(1)).map((p) => p.value))
    }
    expect(net([AFTERGLOW_NONE]) - net([])).toBe(-2)
    expect(net([AFTERGLOW_NONE, 'afterglow_double']) - net(['afterglow_double'])).toBe(-4)
    const g = tg()
    fx(g, [{ kind: 'tuning', id: 'tn_ice' }])
    const w = fight(g)
    expect(w.pc.tags).toContain(AFTERGLOW_NONE)
    w.pc.layers = 2
    expect(w.run.mods('hit', w.pc).filter((p) => p.source === 'tuning')).toEqual([])
  })
})

describe('不變式 2618：情境標籤 carry、mech 與條件 ally_near（E10）', () => {
  it('carry：借出成立、人在內海（第一輪有 net）時，帶的人與被帶的人都帶；不在內海、沒借出不帶', () => {
    const g = tg()
    expect(carryTags(g.k, g.state, 'pc', { attr: 'tech', tags: [NET_TAG] })).toEqual([])
    expect(CARRY_TAG).toBe('carry')
    // 借出的判斷看 deck 的 lentOf：沒有甲板就不成立
    g.state.actors.pc!.ext.deck = { lend: { to: 'npc_buddy', ids: ['x'] } }
    expect(carryTags(g.k, g.state, 'pc', { attr: 'tech', tags: [NET_TAG] })).toEqual([])
  })

  it('carry 正面：主角把構裝借給小葵之後，兩人在內海的檢定都帶 carry（late 提供者，k.stats.checkTags 看得到）；不在內海、旁人不帶', () => {
    const DECK_PACK = {
      id: 'tune_deck',
      content: {
        skill: [{ id: 'interface', name: '介面', attr: 'intellect', desc: '介面。' }],
        deck: [{ id: 'dk_ii', name: '二號甲板', desc: '甲板。', grade: 2, slots: 4, firewall: 12, legal: 'free', ram: { max: 3, regen: 1 } }],
        construct: [{ id: 'cs_g1', class: 'defense', name: '守一', grade: 1, legal: 'free', guard: 1 }],
      },
    } as unknown as ContentPack
    const m1 = makeActor({ id: 'm1', name: '小葵', role: 'companion' } as never)
    const other = makeActor({ id: 'm2', name: '旁人', role: 'companion' } as never)
    const g = makeGame({
      features: [characterFeature, deckFeature, TEST_NET_COMBAT], content: [DECK_PACK], actors: [m1, other],
      pc: { ext: { deck: { uid: 'D1', slots: ['cs_g1'] } } } as never, patch: { inventory: [{ id: 'dk_ii', qty: 1, data: { uid: 'D1' } }, { id: 'cs_g1', qty: 1 }] as never },
    }).game
    expect(g.k.stats.checkTags(g.state, 'm1', { attr: 'tech', tags: [NET_TAG] })).not.toContain(CARRY_TAG)
    g.commit(lendDraft(g.k, g.state, 'pc', 'm1', ['cs_g1']))
    expect(carryTags(g.k, g.state, 'pc', { attr: 'tech', tags: [NET_TAG] })).toEqual([CARRY_TAG])
    expect(carryTags(g.k, g.state, 'm1', { attr: 'tech', tags: [NET_TAG] })).toEqual([CARRY_TAG])
    expect(g.k.stats.checkTags(g.state, 'm1', { attr: 'tech', tags: [NET_TAG] })).toContain(CARRY_TAG)
    expect(g.k.stats.checkTags(g.state, 'm1', { attr: 'tech', tags: [] })).not.toContain(CARRY_TAG)
    expect(carryTags(g.k, g.state, 'm2', { attr: 'tech', tags: [NET_TAG] })).toEqual([])
  })

  it('mech：戰鬥裡的檢定、他的單位開著機體才帶；戰鬥外不帶', () => {
    const g = full()
    expect(MECH_TAG).toBe('mech')
    expect(g.k.stats.checkTags(g.state, 'pc', { attr: 'reflex', tags: [], battle: true })).not.toContain(MECH_TAG)
  })

  it('ally_near { who, within? }：同一場、都在場上、同一邊、格子差在 within（沒寫 1）以內；戰鬥外不成立；共鳴的操縱 +1 照它', () => {
    const g = tg()
    const ctx = () => ({ state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })
    expect(g.k.conditions.test({ kind: 'ally_near', who: 'npc_buddy' } as never, ctx())).toBe(false)
    fx(g, [{ kind: 'tuning', id: 'tn_echo', target: 'npc_buddy' }])
    g.startBattle({ mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [{ from: 'actor', id: 'pc' }, { from: 'actor', id: 'npc_buddy' }], foes: [{ from: 'unit', unit: enemyUnit('minion', 1) as never }] })
    expect(g.k.conditions.test({ kind: 'ally_near', who: 'npc_buddy' } as never, ctx())).toBe(true)
    expect(g.k.conditions.test({ kind: 'ally_near', who: 'npc_buddy', within: 0 } as never, ctx())).toBe(false)
    expect(sum(partsLabelled(g, '共鳴', { attr: 'reflex', skill: 'piloting' }))).toBe(1)
    expect(g.k.conditions.validate({ kind: 'ally_near' } as never).join()).toContain('who')
    expect(g.k.conditions.validate({ kind: 'ally_near', who: 'x', within: 9 } as never).join()).toContain('within')
  })
})

describe('不變式 2619：partner_overload——搭檔過載時自己的感載加上自己上限的一半，不連鎖（E11；DD-4 甲）', () => {
  it('小白過載：主角 +⌊上限 ÷ 2⌋；主角因此過載不再回傳給小白；沒裝的人不受', () => {
    const g = tg()
    fx(g, [{ kind: 'tuning', id: 'tn_echo', target: 'npc_buddy' }])
    const w = fight(g)
    w.pc.load!.now = 0
    const half = Math.floor(w.pc.load!.max / 2)
    w.run.addLoad(w.bud, w.bud.load!.max, undefined, { exact: true })
    expect(w.pc.load!.now).toBe(half)
    // 主角接近上限，再來一次：主角也過載，但小白不被回傳（不連鎖）
    w.pc.load!.now = w.pc.load!.max - 1
    w.bud.load!.now = 0
    const budLayers = w.bud.layers
    w.run.addLoad(w.bud, w.bud.load!.max, undefined, { exact: true })
    expect(w.bud.layers).toBe(budLayers + 1)
    expect(w.bud.load!.now).toBe(0)
    const h = tg()
    const v = fight(h)
    v.pc.load!.now = 0
    v.run.addLoad(v.bud, v.bud.load!.max, undefined, { exact: true })
    expect(v.pc.load!.now).toBe(0)
  })
})

// =================================================================================================================================
// cons、焊死、換成一般版
// =================================================================================================================================

describe('不變式 2620：cons——反面的被動效果，數字照寫、裝不穩也算', () => {
  it('requires 不成立的聚光：正的 effects 不算，cons 照算', () => {
    const g = tg({ pack: TPACK((c) => { c.tendency_tag = [{ id: 'tg_t', name: '某', axis: 'sense' }]; c.tuning!.find((t) => t.id === 'tn_spot')!.requires = { tag: 'tg_t' } }) })
    fx(g, [{ kind: 'tuning', id: 'tn_spot' }])
    AUD.tier = 2
    expect(sum(partsLabelled(g, '聚光', { attr: 'charm', skill: 'perform' }))).toBe(0)
    AUD.tier = undefined
    expect(sum(partsLabelled(g, '聚光', { attr: 'resolve', skill: 'composure' }))).toBe(-2)
  })
})

describe('不變式 2621：焊死 tuning_fuse 與換成一般版 tuning.swap（DOC2-2：渴求・Endless）', () => {
  const fused = () => {
    const g = tg()
    fx(g, [{ kind: 'tuning', id: 'tn_endless' }, { kind: 'tuning_fuse', id: 'tn_endless', to: 'tn_crave', dc: 22 }])
    g.commit(arrive(g.k, g.state, 'b_tstreet', 'F1'))
    return g
  }

  it('效果：沒裝著落空並提醒；格式（to 要是另一個調校、dc 要和 to 一起寫、1～40）；AI 不能用', () => {
    const g = tg()
    const r = fx(g, [{ kind: 'tuning_fuse', id: 'tn_endless' }])
    expect(r.clamps.map((c) => c.notice).join()).toContain('沒有裝在身上')
    const ctx = effectCtx(g.k, g.state, { source: 'builtin' })
    expect(g.k.effects.validate([{ kind: 'tuning_fuse', id: 'tn_endless', to: 'tn_endless' }] as never, ctx).join()).toContain('to')
    expect(g.k.effects.validate([{ kind: 'tuning_fuse', id: 'tn_endless', dc: 20 }] as never, ctx).join()).toContain('dc')
    expect(g.k.effects.validate([{ kind: 'tuning_fuse', id: 'tn_endless', to: 'tn_crave', dc: 41 }] as never, ctx).join()).toContain('dc')
    expect(g.k.effects.aiKinds()).not.toContain('tuning_fuse')
  })

  it('焊死的：拆不掉、擠位不擠它；tuning_remove 照樣拿得掉（無視鎖與焊死）', () => {
    const g = fused()
    expect(ext(g).fused).toEqual({ tn_endless: { to: 'tn_crave', dc: 22 } })
    expect(removeBlock(g.k, g.state, { id: 'tn_endless' })).toMatch(/焊/)
    fx(g, [{ kind: 'tuning', id: 'tn_spot' }, { kind: 'tuning', id: 'tn_ice' }])
    expect(ext(g).slots).toContain('tn_endless')
    fx(g, [{ kind: 'tuning_remove', id: 'tn_endless' }])
    expect(ext(g).slots).not.toContain('tn_endless')
    expect(ext(g).fused ?? {}).toEqual({})
  })

  it('換成一般版：主角擲義體學（DC 照焊死時寫的，預設 22）；成功換成 to、拿掉焊死；失敗錢與時間照花、什麼都沒換', () => {
    const g = fused()
    expect(TUNING_SWAP_ACTION).toBe('tuning.swap')
    const q = swapQuote(g.k, g.state, { id: 'tn_endless' })!
    expect(q).toMatchObject({ to: 'tn_crave', roller: 'pc', dc: 22, price: 450, minutes: 120 })
    expect(swapBlock(g.k, g.state, { id: 'tn_endless' })).toBeNull()
    expect(swapBlock(g.k, g.state, { id: 'tn_spot' })).not.toBeNull()
    // 讓下一擲失敗（往前推亂數直到預覽是失敗）
    const preview = () => rollCheck(g.k.stats, g.state, { actor: 'pc', attr: 'tech', skill: 'cyberware', dc: 22, purpose: 'tuning.swap/pc/tn_endless', tags: ['tuning'] })
    const ok = (d: string) => d === 'success' || d === 'critical'
    for (let i = 0; i < 50 && ok(preview().degree); i++) g.commit(draft([{ op: 'rng', advance: 1 } as never]))
    const cash = g.state.money.cred
    const failed = g.commit(swapDraft(g.k, g.state, { id: 'tn_endless' }))
    expect(failed[0]!.outcome.result).toBe('failed')
    expect(ext(g).slots).toContain('tn_endless')
    expect(g.state.money.cred).toBe(cash - 450)
    for (let i = 0; i < 50 && !ok(preview().degree); i++) g.commit(draft([{ op: 'rng', advance: 1 } as never]))
    const done = g.commit(swapDraft(g.k, g.state, { id: 'tn_endless' }))
    expect(done[0]!.outcome.result).toBe('swapped')
    expect(done[0]!.timeline.some((b) => b.tag === 'tuning.roll')).toBe(true)
    expect(ext(g).slots).toContain('tn_crave')
    expect(ext(g).slots).not.toContain('tn_endless')
    expect(ext(g).fused ?? {}).toEqual({})
  })

  it('沒寫 to 的焊死：換不了（原因是一句話）', () => {
    const g = tg()
    fx(g, [{ kind: 'tuning', id: 'tn_endless' }, { kind: 'tuning_fuse', id: 'tn_endless' }])
    g.commit(arrive(g.k, g.state, 'b_tstreet', 'F1'))
    expect(swapBlock(g.k, g.state, { id: 'tn_endless' })).toMatch(/焊/)
    expect(() => swapDraft(g.k, g.state, { id: 'tn_endless' })).toThrow(ActionBlocked)
  })
})

describe('不變式 2622：被動效果 check 只寫 vs——對那個人的每一個檢定都算', () => {
  it('{ check: { vs: npc_buddy } }：對小白的任何一個檢定都算，沒有對象或對別人的不算；寫空的 skills 照舊不合格', () => {
    const g = tg()
    fx(g, [{ kind: 'tuning', id: 'tn_dog', target: 'npc_buddy' }])
    for (const skill of ['negotiate', 'perform', undefined]) expect(sum(partsLabelled(g, '忠犬', { attr: 'charm', skill, target: 'npc_buddy' }))).toBe(4)
    const deps = { conditions: g.k.conditions, passives: g.k.passives }
    expect(passiveProblems(deps, [{ check: { vs: 'npc_buddy' }, amount: 1 }])).toEqual([])
    expect(passiveProblems(deps, [{ check: { vs: 'npc_buddy', skills: [] }, amount: 1 }]).join()).toContain('skills')
  })
})

describe('不變式 2623：情境標籤的第二輪（addCheckTags 的 late）', () => {
  it('late 的提供者看得到第一輪併好的標籤；一般的看不到別人發的', () => {
    const seen: string[][] = []
    const f: Feature = {
      id: 't_late',
      install(k) {
        k.stats.addCheckTags('t_late', () => ['first_t'])
        k.stats.addCheckTags('t_late', (_s, _a, ctx) => { seen.push([...ctx.tags]); return ctx.tags.includes('first_t') ? ['second_t'] : [] }, { late: true })
      },
    }
    const g = tg({ extra: [f] })
    expect(g.k.stats.checkTags(g.state, 'pc', { attr: 'charm', tags: ['own'] })).toEqual(expect.arrayContaining(['own', 'first_t', 'second_t']))
    expect(seen.at(-1)).toEqual(expect.arrayContaining(['own', 'first_t']))
  })
})

// =================================================================================================================================
// M7-small-3（GI-3）：$a.quest
// =================================================================================================================================

const QUEST = (id: string, start: Rec, title = id) => ({
  id, title, line: id.startsWith('rg_') ? 'rogue' : 'other', start,
  nodes: [{ id: 'n1', title: '一', kind: 'story', at: { where: 'block', block: 'b_tstreet' }, success: { complete: true } }],
})
const PEOPLE = (c: Record<string, Rec[]>) => {
  c.npc = [{ id: 'npc_t9', name: '九號', kind: 'citizen', faction: 'hizakura', gender: 'female', age: 28 }, { id: 'npc_t8', name: '八號', kind: 'citizen', gender: 'female', age: 30 }]
  c.tendency_tag = [{ id: 'tg_t9', name: '九', axis: 'relation' }]
  c.rogue_ai = [{ id: 'ai_t9', name: '九號 AI', tag: 'tg_t9', axis: 'relation', filter: 'ai:t9', lore: { origin: '原名', want: '想要的', ties: '處得來的', home: '群落' } }]
}

describe('不變式 2624：director.role 多答 quest（npcs）；事件寫 start_quest { quest: $a.quest }（M7-small-3）', () => {
  it('questOfNpc：流竄 AI 的線（start.rogue 是 ai_<x>）優先，再來是 NPC 的線（start.npc），同類照 id；沒有是 undefined', () => {
    const g = full((c) => {
      PEOPLE(c)
      c.quest = [QUEST('oth_t9_b', { kind: 'npc', npc: 'npc_t9' }), QUEST('rg_t9', { kind: 'rogue', rogue: 'ai_t9' }, '九號的線'), QUEST('oth_t8', { kind: 'npc', npc: 'npc_t8' }), QUEST('oth_t8_a', { kind: 'npc', npc: 'npc_t8' })]
    })
    expect(questOfNpc(g.k, 'npc_t9')).toBe('rg_t9')
    expect(questOfNpc(g.k, 'npc_t8')).toBe('oth_t8')
    expect(questOfNpc(g.k, 'npc_nobody')).toBeUndefined()
    fx(g, [{ kind: 'meet', npc: 'npc_t9' }])
    expect(roleAttrs(g.k, g.state, { a: 'npc_t9' })).toEqual({ 'a.faction': 'hizakura', 'a.quest': 'rg_t9' })
    expect(tokenNames(g.k, { 'a.quest': 'rg_t9', 'a.faction': 'hizakura' })).toEqual({ 'a.quest': '九號的線', 'a.faction': '緋櫻重工' })
  })

  it('選項的效果 start_quest { quest: $a.quest }：開的是那位登場角色的線；換不到（他沒有線）整筆略過', () => {
    const ev = (id: string, npc: string) => ({ id, name: id, scope: 'home', triggers: ['home'], cast: [{ role: 'a', npc }], text: '$a 敲門。', options: [{ id: 'o1', text: '開門。', outcomes: { any: [{ kind: 'start_quest', quest: '$a.quest' }] } }] })
    const g = full((c) => {
      PEOPLE(c)
      c.quest = [QUEST('rg_t9', { kind: 'rogue', rogue: 'ai_t9' }, '九號的線')]
      c.event = [ev('ev_t9_knock', 'npc_t9'), ev('ev_t8_knock', 'npc_t8')]
    })
    fx(g, [{ kind: 'meet', npc: 'npc_t9' }, { kind: 'meet', npc: 'npc_t8' }])
    g.launch('event', { event: 'ev_t9_knock' }, { by: 'test', ref: 'x' })
    g.commit(chooseOption(g.k, g.state, 'o1'))
    expect((g.state.ext.quest as Rec).active?.rg_t9).toBeTruthy()
    g.launch('event', { event: 'ev_t8_knock' }, { by: 'test', ref: 'y' })
    expect(() => g.commit(chooseOption(g.k, g.state, 'o1'))).not.toThrow()
  })
})

// =================================================================================================================================
// UI-ENGINE-I-1 Q1：事件的正文、選項的字換代號
// =================================================================================================================================

describe('不變式 2625：eventView 的正文、選項的字、鎖著的原因與通知的字，代號換成名字（Q1）', () => {
  it('fillNames：先認屬性代號（$a.faction、$a.quest），再認 $a；沒有的原樣', () => {
    const names = { a: '九號', 'a.faction': '緋櫻重工', chaser: '紅蓮會' }
    expect(fillNames('$a 是 $a.faction 的人，$chaser 在等。', names)).toBe('九號 是 緋櫻重工 的人，紅蓮會 在等。')
    expect(fillNames('$a.quest、$b', names)).toBe('九號.quest、$b')
    expect(fillNames('$a。', names)).toBe('九號。')
  })

  it('eventView().text 與每個選項的 text 換掉 $a、$a.faction、$a.quest、$pc；chooseOption 的那一拍也一樣', () => {
    const g = full((c) => {
      PEOPLE(c)
      c.quest = [QUEST('rg_t9', { kind: 'rogue', rogue: 'ai_t9' }, '九號的線')]
      c.event = [{
        id: 'ev_t9_text', name: 'ev', scope: 'home', triggers: ['home'], cast: [{ role: 'a', npc: 'npc_t9' }], text: '$a 帶著 $a.faction 的徽章來找$pc。',
        options: [{ id: 'o1', text: '問 $a 關於「$a.quest」。', outcomes: { any: [] } }, { id: 'o2', text: '叫 $a 走。', need: [{ kind: 'flag', key: 'never_t' }], show_locked: '$a 不肯走。', outcomes: { any: [] } }],
      }]
    })
    fx(g, [{ kind: 'meet', npc: 'npc_t9' }])
    g.launch('event', { event: 'ev_t9_text' }, { by: 'test', ref: 'x' })
    const v = eventView(g.k, g.state)!
    expect(v.text).toBe('九號 帶著 緋櫻重工 的徽章來找測試主角。')
    expect(v.options.map((o) => o.text)).toEqual(['問 九號 關於「九號的線」。', '叫 九號 走。'])
    expect(v.options[1]!.locked).toBe('九號 不肯走。')
    const rs: Report[] = g.commit(chooseOption(g.k, g.state, 'o1'))
    expect(rs.flatMap((r) => r.timeline).find((b) => b.tag === 'event.choose')!.text).toBe('問 九號 關於「九號的線」。')
    expect(openEventOf(g.state)).toBeNull()
  })
})

// =================================================================================================================================
// UI-ENGINE-I-1 Q2：PayoutRecord 帶 rating_parts、client_upset
// =================================================================================================================================

const FIXER_PACK: ContentPack = {
  id: 'tune_fixer',
  content: {
    skill: [{ id: 'stealth', name: 'stealth', attr: 'reflex', desc: 'stealth。' }],
    faction: [{ id: 'hizakura', name: '緋櫻重工', short: '緋櫻', class: 'corp' }],
    npc: [{ id: 'npc_mama', name: '媽媽桑' }],
    fixer: [{ id: 'fx_a', name: '半夢的媽媽桑', npc: 'npc_mama', district: 'glass_shore', kinds: ['steal_item'], cut: 0.1 }],
  } as unknown as ContentPack['content'],
}
const OFFER = {
  id: 'o_rp', title: 'o_rp 的委託', brief: '簡報。', reward: 1000, unknowns: [],
  commission: { id: 'cm_rp', name: '委託', kind: 'steal_item', main: 'meat', scale: 'small', grade: 1, target_faction: 'hizakura', district: 'glass_shore', stages: [{ name: '一', faces: { meat: {} } }] },
} as unknown as Offer
const STUB: Feature = {
  id: 'cm_stub_t',
  install(k: Kernel) {
    k.hooks.on('fixer.offers', 'cm_stub_t', ({ fixer }) => (fixer.id === 'fx_a' ? [structuredClone(OFFER)] : undefined))
    k.activity.define({
      kind: 'commission', owner: 'cm_stub_t', order: 90,
      active: (s) => (isRecord(s.ext.cm_stub_t) ? { id: 'cm', label: '副本' } : null),
      allow: ['stub.', 'commit:stub.', 'rewind:entry'], reason: () => '副本進行中。',
      start: (_k, state, setup, origin) => [{
        kind: 'gig', action: 'stub.enter', location: { ...state.location }, party: [], timeline: [],
        changes: [{ op: 'snapshot.take', kind: 'entry', label: '進入副本前' }, { op: 'ext', key: 'cm_stub_t', value: { setup, origin } }],
        outcome: { result: 'entered', summary: '進了副本。' },
      }],
    })
  },
}
const fixerGame = (): Game => makeGame({ features: [fixerFeature, STUB], content: [FIXER_PACK], pc: { attrs: { reflex: 14 }, skills: { stealth: 3 } } as never, patch: { money: { cred: 0, cash: 1000 } } }).game
function endWith(g: Game, outcome: string, result: Rec): Report[] {
  g.commit(accept(g.k, g.state, { id: 'o_rp', fixer: 'fx_a' }, { pay: 'cash' }))
  g.commit(go(g.k, g.state, 'o_rp'))
  const st = g.state.ext.cm_stub_t as { origin: { by: string; ref?: string } }
  const end = endActivity(g.k, { state: g.state, kind: 'commission', id: 'cm', origin: st.origin, outcome, result })
  return g.commit(attachActivityEnd({ kind: 'gig', action: 'stub.end', location: {}, party: [], timeline: [], changes: [{ op: 'ext', key: 'cm_stub_t', value: null }, ...end.changes], outcome: { result: outcome, summary: '副本結束。' } }, end))
}

describe('不變式 2626：commission.finish 的評價明細與雇主不滿留在 PayoutRecord（Q2）', () => {
  it('做完：rating_parts 原樣（只留整數的項目）、client_upset: true；沒帶的就沒有這兩個欄位', () => {
    const g = fixerGame()
    endWith(g, 'done', { rating: 'B', rating_parts: { stealth: 1, links: 0, alert: -1, peak: 0, client: -1, score: -1, junk: 'x' }, client_upset: true })
    const rec = jobOf(g.state, 'o_rp')!.payout!
    expect(rec).toMatchObject({ outcome: 'done', rating: 'B', rating_parts: { stealth: 1, links: 0, alert: -1, peak: 0, client: -1, score: -1 }, client_upset: true })
    expect(rec.rating_parts).not.toHaveProperty('junk')
    expect(readFixer(g.state).pending).toEqual([])
    const h = fixerGame()
    endWith(h, 'done', { rating: 'B' })
    expect(jobOf(h.state, 'o_rp')!.payout).not.toHaveProperty('rating_parts')
    expect(jobOf(h.state, 'o_rp')!.payout).not.toHaveProperty('client_upset')
  })

  it('失敗：照樣記 client_upset；明細沒帶時補 client −1（M7-small-5 起：雇主不滿一定有 client 項，UI-TUNING-1 Q2）', () => {
    const g = fixerGame()
    endWith(g, 'failed', { client_upset: true })
    expect(jobOf(g.state, 'o_rp')!.payout).toMatchObject({ outcome: 'failed', client_upset: true, rating_parts: { client: -1 } })
  })
})

// 型別用得到的名字（避免沒用到的 import 被當成錯）
void (null as unknown as GameState)
void ContentError
