// 驗收測試：dev/work/M5-idol.md（cpp-feature）。偶像：人氣（量表）、親衛隊的級與每週動用的次數、做過頭、握手會（回答 channel.episode）、人氣的漲跌（直播、每週）、
// 輿論戰的開場與不花點的水軍（回答 opinion.open、opinion.passives）、唱出來。
// 規格：MEDIA 9.2、9.3、9.4、4.3a、第 10 節；OPINION 第 2、6 節；SKILL_TREES 偶像「預備與日常」；dev/adr/0020 第八節、第十三節、V42、V43。
// 測試只裝 idol 與測試自帶的最小假資料：替身的量表（敵對值、訂閱、公信力）、替身的條件 ability（旗標 ability:<日常>:<誰>）、替身的效果（clue、load）、
// 替身的 media.materials／media.spend（旗標 clip_uses）、玩具的 activity.end（直接問掛鉤）、替身問三個掛點（channel.episode、opinion.open、opinion.passives）。
// 另有一組整合測試裝真的 channel（公演加開握手會）。
// 骰子：做過頭的骰面是 deriveRng(state.rng, 'idol.guard/<誰>').int(1, 20)；測試往前推亂數的游標直到骰面剛好是要的那一顆（setDice）。
// 時間：測試從第 3 天 10:00 開始；第 7、14、21 天的 06:00 是週一。

import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { Change, ContentPack, Feature, GameState, Kernel, ReportDraft } from '../../src'
import { ActionBlocked, computeDegree, deriveRng, effectCtx, meterOf, toMinutes } from '../../src'
import { FEATURES } from '../../src/features'
import { channelFeature, airEpisode, episodePreview, fund, openChannel } from '../../src/features/channel'
import type { EpisodeInput } from '../../src/features/channel'
import {
  DEFAULT_IDOL_RULES, HANDSHAKE_OPTION, freeArmyUsed, guardBlock, guardBlocks, guardTier, handshakeNumbers, idolFeature, idolRules, idolView, idolTier, isIdol, openAnswer, passivesAnswer, pickIdol, readIdol,
  settleWeek, singBlock, singBlocks, singNumbers, singOut, tierOfPopularity, usesLeft, usesMax, useGuard, weeklyDrafts,
} from '../../src/features/idol'
import { ruleProblems } from '../../src/features/idol/model'
import { makeActor, makeGame, METER_CONTENT } from '../../src/testkit'

type Rec = Record<string, any>
type G = ReturnType<typeof makeGame>['game']

// ===================================================================================================================
// 假資料與小工具
// ===================================================================================================================

interface Opts {
  /** 主角不是偶像（路數空的） */
  pcNotIdol?: boolean
  /** 區的資料沒有 factions */
  noFactions?: boolean
  /** 裝替身的 clue 效果（打聽給的線索） */
  clue?: boolean
  /** 不裝訂閱量表（唱出來只有人氣） */
  noSubs?: boolean
  /** 不裝替身的訂閱、公信力（真的 channel 會自己定義） */
  noChannelMeters?: boolean
  /** 裝替身的 media.materials／media.spend（clip_uses 旗標是片還剩幾次） */
  media?: boolean
  /** 不裝替身的條件 ability（沒有人註冊） */
  noAbility?: boolean
  features?: Feature[]
  packs?: ContentPack[]
  seed?: number
  /** 把 idol 以外的功能一個都不裝 */
  rules?: Rec
}

const idolPath = [{ path: 'idol', slot: 'main', tier: 1 }]

const PACK: ContentPack = {
  id: 'idol_toy_pack',
  content: {
    district: [{ id: 'd_a', name: '甲區', factions: ['f_alpha', 'f_beta'] }, { id: 'd_bare', name: '空區' }],
  },
}

/** 替身的 media 掛點用到的紀錄：問過的 media.spend。 */
const spendCalls: Rec[] = []

/** 替身：量表、條件 ability、效果 load 與 clue、media.materials 與 media.spend。 */
function toy(o: Opts): Feature {
  return {
    id: 'idol_toy',
    install(k: Kernel) {
      k.content.defineKind({ kind: 'district', owner: 'idol_toy', validate: () => [] })
      const def = (kind: string, name: string, extra: Rec = {}) => k.meters.define({ kind, owner: 'idol_toy', name, min: 0, max: 100, start: 0, keyed: 'none', ...extra } as never)
      def('hostility', '敵對值', { keyed: 'faction' })
      def('favor', '好感', { keyed: 'faction', start: 10 })
      if (!o.noChannelMeters) def('credibility', '公信力', { start: 50 })
      if (!o.noSubs && !o.noChannelMeters) def('subs', '訂閱', { max: Infinity })
      if (!o.noAbility) {
        k.conditions.register({
          kind: 'ability', owner: 'idol_toy', validate: () => [],
          test: (c: Rec, ctx: Rec) => ctx.state.flags[`ability:${c.daily}:${c.who ?? ctx.actor ?? ctx.state.pc}`] === true,
        })
      }
      k.effects.register({
        kind: 'load', owner: 'idol_toy',
        validate: (raw: Rec) => (Number.isInteger(raw.amount) ? [] : ['amount 要是整數']),
        toChanges: (e: Rec, ctx: Rec) => [{ op: 'actor.track', id: ctx.actor, track: 'load', delta: e.amount }],
        describe: () => '感載。',
      } as never)
      if (o.clue) {
        k.effects.register({
          kind: 'clue', owner: 'idol_toy',
          validate: () => [],
          toChanges: () => [{ op: 'flag', key: 'clue_given', value: true }],
          describe: () => '你得到一則線索。',
        } as never)
      }
      if (o.media) {
        const uses = (s: GameState): number => (typeof s.flags.clip_uses === 'number' ? s.flags.clip_uses : 0)
        const draw = (s: GameState): number => (typeof s.flags.clip_draw === 'number' ? s.flags.clip_draw : 4)
        const clip = (s: GameState, u: number) => ({ ref: 'cl1', kind: 'clip', title: '一支片', draw: draw(s), uses: u })
        k.hooks.on('media.materials' as never, 'idol_toy', ((p: { state: GameState }) => (uses(p.state) > 0 ? [clip(p.state, uses(p.state))] : [])) as never)
        k.hooks.on('media.spend' as never, 'idol_toy', ((p: { state: GameState; ref: string; how: string }) => {
          spendCalls.push({ ref: p.ref, how: p.how })
          if (p.ref !== 'cl1' || uses(p.state) <= 0) return { block: '這支片用完了。' }
          return { changes: [{ op: 'flag', key: 'clip_uses', value: uses(p.state) - 1 }], material: clip(p.state, uses(p.state) - 1) }
        }) as never)
      }
    },
  }
}

const BUD = makeActor({ id: 'bud', name: '夥伴', role: 'companion', attrs: { charm: 10 }, skills: { perform: 1 }, ext: { paths: idolPath } })
const FAN = makeActor({ id: 'fan', name: '粉絲', role: 'npc', ext: {} })

function make(o: Opts = {}): G {
  const packs: ContentPack[] = [
    METER_CONTENT,
    o.noFactions ? { id: 'idol_toy_pack', content: { district: [{ id: 'd_a', name: '甲區' }] } } : PACK,
    ...(o.rules ? [{ id: 'idol_rules', content: { idol_rule: [{ id: 'default', ...o.rules }] } } as ContentPack] : []),
    ...(o.packs ?? []),
  ]
  const { game } = makeGame({
    features: [toy(o), idolFeature, ...(o.features ?? [])], content: packs, seed: o.seed ?? 7,
    pc: { attrs: { charm: 14 }, skills: { perform: 2 }, ext: { paths: o.pcNotIdol ? [] : idolPath } },
    actors: [BUD, FAN],
    patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 100000, cash: 5000 }, location: { district: 'd_a' } } as Partial<GameState>,
  })
  spendCalls.length = 0
  return game
}

const sys = (changes: Change[], action = 'test.give', extra: Partial<ReportDraft> = {}): ReportDraft => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試。' }, ...extra })
const give = (g: G, changes: Change[]) => g.commit(sys(changes))
const pc = (g: G): string => g.state.pc!
const setPop = (g: G, value: number, who = pc(g)): void => { give(g, [{ op: 'meter', kind: 'popularity', key: who, set: value } as Change]) }
const pop = (g: G, who = pc(g)): number => meterOf(g.k, g.state, 'popularity', who)
const meter = (g: G, kind: string, key = '_'): number => meterOf(g.k, g.state, kind, key)
const flag = (g: G, key: string, value: unknown): void => { give(g, [{ op: 'flag', key, value } as Change]) }
const advance = (g: G, minutes: number) => g.commit(sys([{ op: 'time', minutes }], 'test.wait'))
const goTo = (g: G, day: number, hour = 10, minute = 0) => advance(g, toMinutes({ day, hour, minute }) - toMinutes(g.state.time))
const reasonOf = (fn: () => unknown): string => {
  try { fn() } catch (e) { if (e instanceof ActionBlocked) return e.message; throw e }
  return ''
}
const idolOf = (g: G) => readIdol(g.state)
const weeklies = (g: G) => g.state.reports.filter((r) => r.action === 'idol.weekly')

/** 往前推亂數的游標，直到每一個用途的骰面都符合條件。 */
function setDice(g: G, wants: Array<[purpose: string, ok: (n: number) => boolean]>): void {
  for (let i = 0; i < 20000; i++) {
    if (wants.every(([purpose, ok]) => ok(deriveRng(g.state.rng, purpose).int(1, 20)))) return
    give(g, [{ op: 'rng', advance: 1 }])
  }
  throw new Error('找不到合適的骰面')
}
const guardDie = (g: G, who = pc(g), want: (n: number) => boolean): void => setDice(g, [[`idol.guard/${who}`, want]])

const effects = (g: G, list: unknown[], source: 'builtin' | 'ai' = 'builtin') => g.k.effects.resolve(list, effectCtx(g.k, g.state, { source }))
/** 問一個掛點（掛點的名字用字串，不依賴別的功能宣告的型別）。 */
const ask = (g: G, name: string, payload: unknown): Array<{ owner: string; result: any }> => (g.k.hooks.run as unknown as (n: string, p: unknown) => Array<{ owner: string; result: any }>)(name, payload)
const askEnd = (g: G, kind: string, result: Rec = {}) => ask(g, 'activity.end', { state: g.state, kind, id: 'x1', origin: { by: 'toy' }, outcome: 'done', result })

// ===================================================================================================================
describe('量表與親衛隊的級（MEDIA 9.2、9.3；V42）', () => {
  it('人氣是照人記的量表：0～100、起始 0；效果與條件自動有；不是偶像的人人氣照樣收', () => {
    const g = make()
    expect(g.k.meters.get('popularity')).toMatchObject({ kind: 'popularity', owner: 'idol', name: '人氣', min: 0, max: 100, start: 0, keyed: 'npc', cap: { down: 3, up: 3 } })
    expect(pop(g)).toBe(0)
    expect(g.k.effects.kinds()).toEqual(expect.arrayContaining(['popularity', 'guard_use', 'guard_bonus']))
    expect(g.k.conditions.kinds()).toEqual(expect.arrayContaining(['popularity', 'guard_tier']))
    const r = effects(g, [{ kind: 'popularity', key: 'fan', amount: 15 }])
    expect(r.errors).toEqual([])
    give(g, r.changes)
    expect(pop(g, 'fan')).toBe(15)
    expect(isIdol(g.k, g.state, 'fan')).toBe(false)
    expect(isIdol(g.k, g.state, 'pc')).toBe(true)
    expect(idolTier(g.k, g.state, 'bud')).toBe(1)
  })

  it('人氣 19、20、40、60、80 的級數是 0、1、2、3、4（門檻在規則表裡）', () => {
    const g = make()
    const cases: Array<[number, number]> = [[0, 0], [19, 0], [20, 1], [39, 1], [40, 2], [59, 2], [60, 3], [79, 3], [80, 4], [100, 4]]
    for (const [p, tier] of cases) {
      setPop(g, p)
      expect(guardTier(g.k, g.state, pc(g)), `人氣 ${p}`).toBe(tier)
      expect(usesMax(g.k, g.state, pc(g)), `人氣 ${p} 的次數`).toBe(tier)
    }
    expect(tierOfPopularity(DEFAULT_IDOL_RULES, 19)).toBe(0)
    expect(DEFAULT_IDOL_RULES.tiers).toEqual([20, 40, 60, 80])
  })

  it('條件 guard_tier：min、max、who；說明句寫出要幾級；沒寫 who 看 ctx.actor 再看主角', () => {
    const g = make()
    const ctx = (actor?: string) => ({ state: g.state, stats: g.k.stats, timeRules: g.k.timeRules, ...(actor ? { actor } : {}) })
    setPop(g, 40)
    expect(g.k.conditions.test({ kind: 'guard_tier', min: 2 }, ctx())).toBe(true)
    expect(g.k.conditions.test({ kind: 'guard_tier', min: 3 }, ctx())).toBe(false)
    expect(g.k.conditions.test({ kind: 'guard_tier', max: 1 }, ctx())).toBe(false)
    expect(g.k.conditions.test({ kind: 'guard_tier', min: 1, max: 2 }, ctx())).toBe(true)
    expect(g.k.conditions.test({ kind: 'guard_tier', min: 1, who: 'bud' }, ctx())).toBe(false)
    setPop(g, 60, 'bud')
    expect(g.k.conditions.test({ kind: 'guard_tier', min: 3, who: 'bud' }, ctx())).toBe(true)
    expect(g.k.conditions.test({ kind: 'guard_tier', min: 3 }, ctx('bud'))).toBe(true)
    expect(g.k.conditions.explain({ kind: 'guard_tier', min: 3 }, ctx())).toBe('親衛隊要在 3 級以上')
    expect(g.k.conditions.validate({ kind: 'guard_tier', min: 5 })).not.toEqual([])
    expect(g.k.conditions.validate({ kind: 'guard_tier', min: 1, bogus: 1 })).not.toEqual([])
  })

  it('每週次數等於級數：用完被擋（原因的句子對）；沒有親衛隊（不到 20）被擋；週一歸零', () => {
    const g = make()
    expect(reasonOf(() => useGuard(g.k, g.state, { what: 'ask' }))).toBe('你的人氣還不到 20，還沒有親衛隊替你跑腿。')
    setPop(g, 40)
    expect(usesLeft(g.k, g.state, pc(g))).toBe(2)
    g.commit(useGuard(g.k, g.state, { what: 'errand' }))
    expect(usesLeft(g.k, g.state, pc(g))).toBe(1)
    g.commit(useGuard(g.k, g.state, { what: 'errand' }))
    expect(usesLeft(g.k, g.state, pc(g))).toBe(0)
    expect(idolOf(g).guard.pc!.used).toBe(2)
    expect(reasonOf(() => useGuard(g.k, g.state, { what: 'ask' }))).toBe('你這一週能動用親衛隊的次數（2 次）用完了，週一才恢復。')
    expect(guardBlocks(g.k, g.state, undefined, 'ask')).toEqual(['你這一週能動用親衛隊的次數（2 次）用完了，週一才恢復。'])
    // 這一週露過面（人氣才不會掉）；週一 06:00 歸零
    give(g, [{ op: 'idol.shown', who: pc(g) }])
    goTo(g, 7, 7)
    expect(usesLeft(g.k, g.state, pc(g))).toBe(2)
    expect(idolOf(g).guard.pc!.used).toBe(0)
    expect(guardBlock(g.k, g.state, undefined, 'ask')).toBeNull()
  })

  it('動用：不認得的種類被擋；不在世界裡的人被擋；每個人各算各的次數', () => {
    const g = make()
    setPop(g, 40)
    expect(reasonOf(() => useGuard(g.k, g.state, { what: 'dance' as never }))).toBe('親衛隊只做兩件事：打聽、帶話。')
    expect(reasonOf(() => useGuard(g.k, g.state, { who: 'ghost', what: 'ask' }))).toBe('找不到這個人。')
    setPop(g, 20, 'bud')
    g.commit(useGuard(g.k, g.state, { who: 'bud', what: 'errand' }))
    expect(usesLeft(g.k, g.state, 'bud')).toBe(0)
    expect(usesLeft(g.k, g.state, pc(g))).toBe(2)
  })
})

// ===================================================================================================================
describe('動用與做過頭（V42）', () => {
  it('打聽沒有人註冊線索的效果：只有一句話；註冊了才給一則（effects 與 changes 照註冊的）', () => {
    const g = make()
    setPop(g, 20)
    const plain = useGuard(g.k, g.state, { what: 'ask' })
    expect(plain.changes.some((c) => c.op === 'flag')).toBe(false)
    expect(plain.narration!.results!.join()).toContain('閒話')
    const c = make({ clue: true })
    setPop(c, 20)
    const r = c.commit(useGuard(c.k, c.state, { what: 'ask' }))[0]!
    expect(r.changes.some((x) => x.op === 'flag' && x.key === 'clue_given')).toBe(true)
    expect(c.state.flags.clue_given).toBe(true)
    // 帶話不打聽：不給線索
    const e = make({ clue: true })
    setPop(e, 20)
    expect(useGuard(e.k, e.state, { what: 'errand' }).changes.some((x) => x.op === 'flag')).toBe(false)
  })

  it('打聽把線索寫進結果與摘要；帶話讓當地第一個勢力好感 +1（規則表 errand.favor），結果與摘要寫得出來；沒有勢力的地方照實說（fix-v016 決定⑤）', () => {
    const c = make({ clue: true })
    setPop(c, 80)
    guardDie(c, 'pc', (n) => n > 3)
    const ask = c.commit(useGuard(c.k, c.state, { what: 'ask' }))[0]!
    expect(ask.narration!.results!.join()).toContain('你得到一則線索。')
    expect(ask.outcome.summary).toContain('你得到一則線索。')
    guardDie(c, 'pc', (n) => n > 3)
    const r = c.commit(useGuard(c.k, c.state, { what: 'errand' }))[0]!
    expect(meter(c, 'favor', 'f_alpha')).toBe(11)
    expect(meter(c, 'favor', 'f_beta')).toBe(10)
    expect(r.narration!.results!.join()).toContain('好感（阿爾法）：+1')
    expect(r.outcome.summary).toContain('好感（阿爾法）：+1')
    expect(r.timeline[0]!.data!.effect_lines).toEqual(['好感（阿爾法）：+1'])
    guardDie(c, 'pc', (n) => n > 3)
    c.commit(useGuard(c.k, c.state, { what: 'ask' }))
    expect(meter(c, 'favor', 'f_alpha')).toBe(11)
    const bare = make({ noFactions: true })
    setPop(bare, 20)
    guardDie(bare, 'pc', (n) => n > 3)
    expect(useGuard(bare.k, bare.state, { what: 'errand' }).narration!.results!.join()).toContain('沒有哪一家')
    const off = make({ rules: { errand: { favor: 0 } } })
    setPop(off, 20)
    off.commit(useGuard(off.k, off.state, { what: 'errand' }))
    expect(meter(off, 'favor', 'f_alpha')).toBe(10)
    expect([DEFAULT_IDOL_RULES.errand, ruleProblems({ errand: { favor: 1.5 } }).length]).toEqual([{ favor: 1 }, 1])
  })

  it('人氣往上跨過 20、40、60、80 時報告多寫一行；沒跨過、往下掉、不是偶像的不寫（fix-v016）', () => {
    const g = make()
    const lineOf = (changes: Change[]): string => (give(g, changes)[0]!.narration?.results ?? []).join('')
    const by = (delta: number, key = 'pc'): Change[] => [{ op: 'meter', kind: 'popularity', key, delta } as Change]
    expect(lineOf(by(19))).toBe('')
    expect(lineOf([...by(-1), ...by(2)])).toContain('人氣過了 20，親衛隊升到 1 級：十幾個熟面孔。')
    expect(lineOf(by(3))).toBe('')
    expect(lineOf(by(-5))).toBe('')
    expect(lineOf(by(50))).toContain('人氣過了 60，親衛隊升到 3 級')
    expect(lineOf(by(99))).toContain('人氣過了 80，親衛隊升到 4 級')
    expect(lineOf(by(30, 'fan'))).toBe('')
    expect(lineOf(by(20, 'bud'))).toContain('夥伴的人氣過了 20')
  })

  it('做過頭：固定骰子 2 中、3 不中；中了 went_too_far +1、報告帶 guard_trouble、那一區第一個勢力敵對值 +1', () => {
    const g = make()
    setPop(g, 40)
    guardDie(g, 'pc', (n) => n === 2)
    const hit = g.commit(useGuard(g.k, g.state, { what: 'errand' }))[0]!
    expect(hit.action).toBe('idol.guard')
    expect(hit.kind).toBe('action')
    expect(hit.outcome.result).toBe('far')
    expect(hit.triggers).toEqual([{ point: 'guard_trouble', where: { who: 'pc', district: 'd_a', faction: 'f_alpha' } }])
    expect(idolOf(g).guard.pc!.went_too_far).toBe(1)
    expect(meter(g, 'hostility', 'f_alpha')).toBe(1)
    expect(meter(g, 'hostility', 'f_beta')).toBe(0)
    expect(hit.changes).toEqual(expect.arrayContaining([{ op: 'rng', advance: 1 }]))
    guardDie(g, 'pc', (n) => n === 3)
    const miss = g.commit(useGuard(g.k, g.state, { what: 'errand' }))[0]!
    expect(miss.outcome.result).toBe('ok')
    expect(miss.triggers).toBeUndefined()
    expect(idolOf(g).guard.pc!.went_too_far).toBe(1)
    expect(meter(g, 'hostility', 'f_alpha')).toBe(1)
  })

  it('人氣 60 以上而且這一週沒露面：3 也中；露過面就回到 1～2', () => {
    const g = make()
    setPop(g, 60)
    guardDie(g, 'pc', (n) => n === 3)
    expect(useGuard(g.k, g.state, { what: 'errand' }).outcome.result).toBe('far')
    guardDie(g, 'pc', (n) => n === 4)
    expect(useGuard(g.k, g.state, { what: 'errand' }).outcome.result).toBe('ok')
    give(g, [{ op: 'idol.shown', who: 'pc' }])
    guardDie(g, 'pc', (n) => n === 3)
    expect(useGuard(g.k, g.state, { what: 'errand' }).outcome.result).toBe('ok')
    guardDie(g, 'pc', (n) => n === 2)
    expect(useGuard(g.k, g.state, { what: 'errand' }).outcome.result).toBe('far')
    // 人氣不到 60：沒露面也只有 1～2
    const h = make()
    setPop(h, 59)
    guardDie(h, 'pc', (n) => n === 3)
    expect(useGuard(h.k, h.state, { what: 'errand' }).outcome.result).toBe('ok')
    expect(idolView(g.k, g.state).restless).toBe(false)
    expect(idolView(g.k, g.state).far).toEqual({ unseen_pop: 60 }) // M5 收尾修正批乙 14：取規則表 far.unseen_pop
  })

  it('那一區沒有勢力資料：照樣記做過頭、帶觸發點，只是沒有敵對值', () => {
    const g = make({ noFactions: true })
    setPop(g, 40)
    guardDie(g, 'pc', (n) => n === 1)
    const r = g.commit(useGuard(g.k, g.state, { what: 'errand' }))[0]!
    expect(r.triggers).toEqual([{ point: 'guard_trouble', where: { who: 'pc', district: 'd_a' } }])
    expect(meter(g, 'hostility', 'f_alpha')).toBe(0)
    expect(idolOf(g).guard.pc!.went_too_far).toBe(1)
  })

  it('報告的句子不帶機制數字；數字在那一拍的 data（骰面、門檻、剩幾次）', () => {
    const g = make()
    setPop(g, 40)
    guardDie(g, 'pc', (n) => n === 2)
    const r = useGuard(g.k, g.state, { what: 'ask' })
    expect((r.narration!.results ?? []).join('')).not.toMatch(/\d/)
    expect(r.timeline[0]!.text).not.toMatch(/\d/)
    expect(r.timeline[0]!.data).toMatchObject({ who: 'pc', what: 'ask', far: true, die: 2, threshold: 2, left: 1, district: 'd_a', faction: 'f_alpha' })
  })

  it('沒有任何入口給街頭信譽（V54）', () => {
    const g = make({ clue: true })
    setPop(g, 40)
    g.commit(useGuard(g.k, g.state, { what: 'ask' }))
    for (const r of g.state.reports) expect(JSON.stringify(r.changes), r.action).not.toMatch(/"kind":"rep"/)
  })
})

// ===================================================================================================================
describe('效果 guard_use、guard_bonus（事件與內容用；ai: false）', () => {
  it('guard_use：動用一次、會擲做過頭；AI 與玩家要的不能用（封閉清單）', () => {
    const g = make()
    setPop(g, 40)
    guardDie(g, 'pc', (n) => n === 2)
    const r = effects(g, [{ kind: 'guard_use', what: 'errand' }])
    expect(r.errors).toEqual([])
    expect(r.changes).toEqual(expect.arrayContaining([{ op: 'idol.guard', who: 'pc', used: 1, far: 1 }, { op: 'rng', advance: 1 }, { op: 'meter', kind: 'hostility', key: 'f_alpha', delta: 1 }]))
    give(g, r.changes)
    expect(idolOf(g).guard.pc).toMatchObject({ used: 1, went_too_far: 1 })
    expect(r.lines.join()).toContain('動用了一次親衛隊')
    for (const source of ['ai', 'player'] as const) {
      const bad = effects(g, [{ kind: 'guard_use', what: 'ask' }], source as 'ai')
      expect(bad.errors.join(), source).toContain('不是 AI 與玩家要的結果可以用的效果')
    }
    expect(g.k.effects.aiKinds()).not.toContain('guard_use')
    expect(g.k.effects.aiKinds()).not.toContain('guard_bonus')
    expect(effects(g, [{ kind: 'guard_use', what: 'dance' }]).errors).not.toEqual([])
    expect(effects(g, [{ kind: 'guard_use', what: 'ask', bogus: 1 }]).errors).not.toEqual([])
  })

  it('guard_use：沒有親衛隊或次數用完，這一筆整筆拿掉並提醒（不丟錯）', () => {
    const g = make()
    const none = effects(g, [{ kind: 'guard_use', what: 'ask' }])
    expect(none.errors).toEqual([])
    expect(none.changes).toEqual([])
    expect(none.clamps[0]!.notice).toContain('人氣還不到 20')
    setPop(g, 20)
    give(g, effects(g, [{ kind: 'guard_use', what: 'ask' }]).changes)
    const used = effects(g, [{ kind: 'guard_use', what: 'ask' }])
    expect(used.changes).toEqual([])
    expect(used.clamps[0]!.notice).toContain('這一週能動用親衛隊的次數')
    // 一批裡拆成兩筆：第二筆看得到第一筆用掉的次數
    const h = make()
    setPop(h, 20)
    const two = effects(h, [{ kind: 'guard_use', what: 'ask' }, { kind: 'guard_use', what: 'ask' }])
    expect(two.changes.filter((c) => c.op === 'idol.guard')).toHaveLength(1)
  })

  it('guard_bonus：這一週多（少）幾次；扣不到負的；歸零時一起歸零', () => {
    const g = make()
    setPop(g, 20)
    give(g, effects(g, [{ kind: 'guard_bonus', amount: 2 }]).changes)
    expect(usesMax(g.k, g.state, pc(g))).toBe(3)
    expect(idolOf(g).guard.pc!.bonus).toBe(2)
    const cut = effects(g, [{ kind: 'guard_bonus', amount: -5 }])
    expect(cut.changes).toEqual([{ op: 'idol.guard', who: 'pc', bonus: -2 }])
    give(g, cut.changes)
    expect(effects(g, [{ kind: 'guard_bonus', amount: -1 }]).changes).toEqual([])
    expect(effects(g, [{ kind: 'guard_bonus', amount: 0 }]).errors).not.toEqual([])
    expect(effects(g, [{ kind: 'guard_bonus', amount: 11 }]).errors).not.toEqual([])
    give(g, effects(g, [{ kind: 'guard_bonus', who: 'bud', amount: 1 }]).changes)
    expect(idolOf(g).guard.bud!.bonus).toBe(1)
    give(g, [{ op: 'idol.shown', who: 'pc' }])
    goTo(g, 7, 7)
    expect(idolOf(g).guard.bud!.bonus).toBe(0)
  })

  it('變更的底線：次數不會被扣成負的（整份報告不收）', () => {
    const g = make()
    expect(() => give(g, [{ op: 'idol.guard', who: 'pc', used: -1 }])).toThrow()
    expect(() => give(g, [{ op: 'idol.guard', who: 'pc', used: 1.5 } as never])).toThrow()
    expect(() => give(g, [{ op: 'idol.guard', who: '' } as never])).toThrow()
    expect(() => give(g, [{ op: 'idol.week', reset: false } as never])).toThrow()
  })
})

// ===================================================================================================================
describe('握手會：回答 channel.episode（MEDIA 4.3a、9.2）', () => {
  const asking = (g: G, o: { show?: string; host?: string; options?: string[] } = {}) => ({
    state: g.state, show: { id: o.show ?? 'concert' }, tier: 'all', host: o.host ?? pc(g), staff: [], where: { home: false, stage: null }, materials: [], options: o.options ?? [],
  })
  const answerOf = (g: G, a: ReturnType<typeof asking>) => ask(g, 'channel.episode', a).filter((r) => r.owner === 'idol')[0]?.result

  it('公演而且上鏡的是偶像：回一個選項 handshake；沒被選就不回 extra_slots、tips_mult 與握手會的人氣、感載', () => {
    const g = make()
    const a = answerOf(g, asking(g))
    expect(a.owner).toBe('idol')
    expect(a.options).toEqual([{ id: HANDSHAKE_OPTION, name: '握手會', block: null }])
    expect(a.extra_slots).toBeUndefined()
    expect(a.tips_mult).toBeUndefined()
    expect(a.lines).toBeUndefined()
    // 只有公演爆的那一集多一次親衛隊動用（MEDIA 4.3a）
    expect(a.on_grade).toEqual({ hit: [{ kind: 'guard_bonus', who: '$host', amount: 1 }] })
  })

  it('不是公演、或上鏡的人不是偶像：不回', () => {
    const g = make()
    expect(answerOf(g, asking(g, { show: 'gossip' }))).toBeUndefined()
    expect(answerOf(g, asking(g, { host: 'fan' }))).toBeUndefined()
    const n = make({ pcNotIdol: true })
    expect(answerOf(n, asking(n))).toBeUndefined()
    expect(answerOf(n, asking(n, { host: 'bud' }))).toBeDefined()
    // 規則表可以改哪些節目加開得了
    const r = make({ rules: { handshake: { shows: ['gossip'] } } })
    expect(answerOf(r, asking(r, { show: 'gossip' }))).toBeDefined()
    expect(answerOf(r, asking(r))).toBeUndefined()
  })

  it('選了：多一個時段、打賞 ×1.5、各評價人氣 +2 與上鏡的人感載 +5；爆的那一集另加動用次數', () => {
    const g = make()
    const a = answerOf(g, asking(g, { options: [HANDSHAKE_OPTION] }))
    expect(a.extra_slots).toBe(1)
    expect(a.tips_mult).toBe(1.5)
    const fx = [{ kind: 'popularity', key: '$host', amount: 2 }, { kind: 'load', amount: 5 }]
    expect(a.on_grade.flop).toEqual(fx)
    expect(a.on_grade.ok).toEqual(fx)
    expect(a.on_grade.good).toEqual(fx)
    expect(a.on_grade.hit).toEqual([...fx, { kind: 'guard_bonus', who: '$host', amount: 1 }])
    expect(a.lines).toHaveLength(1)
    expect(a.lines[0]).not.toMatch(/\d/)
  })

  it('握握手裝著時（條件 ability { daily: handshake, who }）：收入再 +50%、人氣多 +1、承受的感載 −30%；夥伴照自己的技能', () => {
    const g = make()
    flag(g, 'ability:handshake:pc', true)
    const a = answerOf(g, asking(g, { options: [HANDSHAKE_OPTION] }))
    expect(a.tips_mult).toBeCloseTo(2.25, 9)
    expect(a.on_grade.good).toEqual([{ kind: 'popularity', key: '$host', amount: 3 }, { kind: 'load', amount: 3 }])
    expect(handshakeNumbers(g.k, g.state, 'pc')).toMatchObject({ skill: true, pop: 3, load: 3, tips_mult: 2.25, extra_slots: 1 })
    // 夥伴沒裝：照基本的數字
    const b = answerOf(g, asking(g, { host: 'bud', options: [HANDSHAKE_OPTION] }))
    expect(b.tips_mult).toBe(1.5)
    expect(b.on_grade.good).toEqual([{ kind: 'popularity', key: '$host', amount: 2 }, { kind: 'load', amount: 5 }])
  })

  it('沒有人註冊條件 ability：握手會照基本的數字', () => {
    const g = make({ noAbility: true })
    const a = answerOf(g, asking(g, { options: [HANDSHAKE_OPTION] }))
    expect(a.tips_mult).toBe(1.5)
    expect(a.on_grade.ok).toEqual([{ kind: 'popularity', key: '$host', amount: 2 }, { kind: 'load', amount: 5 }])
  })

  it('規則表可以蓋掉握手會的數字', () => {
    const g = make({ rules: { handshake: { pop: 4, tips_mult: 2, load: 8, extra_slots: 2 }, concert_bonus: 0 } })
    const a = answerOf(g, asking(g, { options: [HANDSHAKE_OPTION] }))
    expect(a).toMatchObject({ extra_slots: 2, tips_mult: 2 })
    expect(a.on_grade.ok).toEqual([{ kind: 'popularity', key: '$host', amount: 4 }, { kind: 'load', amount: 8 }])
    expect(a.on_grade.hit).toEqual(a.on_grade.ok)
    const none = answerOf(g, asking(g))
    expect(none.on_grade).toBeUndefined()
  })
})

// ===================================================================================================================
describe('握手會（整合：真的 channel 開公演）', () => {
  const INT_PACK: ContentPack = {
    id: 'idol_int_pack',
    content: { facility_type: [{ id: 'fac_basement', name: '地下室', stage: { size: 'basement' } }] },
  }

  function makeInt(): G {
    const stage: Feature = {
      id: 'stage_toy',
      install(k: Kernel) {
        k.content.defineKind({ kind: 'facility_type', owner: 'stage_toy', validate: () => [] })
        k.conditions.register({ kind: 'at_home', owner: 'stage_toy', validate: () => [], test: () => false })
        k.conditions.register({ kind: 'has_home', owner: 'stage_toy', validate: () => [], test: () => true })
        k.conditions.register({ kind: 'at_facility', owner: 'stage_toy', validate: () => [], test: (c: Rec) => Array.isArray(c.types) && c.types.includes('fac_basement') })
      },
    }
    const g = make({ features: [stage, channelFeature], packs: [INT_PACK], noChannelMeters: true })
    g.commit(openChannel(g.k, g.state, '測試頻道'))
    g.commit(fund(g.k, g.state, { purse: 'cred', amount: 20000 }))
    give(g, [{ op: 'meter', kind: 'subs', key: '_', set: 1000 } as Change])
    return g
  }

  const DEGREE: Record<string, string> = { flop: 'fumble', ok: 'fail', good: 'success', hit: 'critical' }
  function air(g: G, input: EpisodeInput, grade: 'flop' | 'ok' | 'good' | 'hit') {
    const pv = episodePreview(g.k, g.state, input)
    expect(pv.roll, pv.block ?? '').not.toBeNull()
    setDice(g, [[`channel.episode/${input.show}`, (n) => computeDegree(n, n + pv.roll!.bonus, pv.roll!.dc) === DEGREE[grade]]])
    const r = g.commit(airEpisode(g.k, g.state, input))[0]!
    expect(r.outcome.result).toBe(grade)
    return r
  }

  it('預覽列得出握手會的選項；選了之後多一個時段、打賞 ×1.5、人氣 +2（再加公演自己的）、感載 +5、爆的那一集動用次數 +1；報告記下這一週露過面', () => {
    const g = makeInt()
    setPop(g, 10)
    const base: EpisodeInput = { show: 'concert', materials: [] }
    const pv = episodePreview(g.k, g.state, base)
    expect(pv.blocks).toEqual([])
    expect(pv.options).toEqual([{ id: HANDSHAKE_OPTION, name: '握手會', block: null, owner: 'idol', chosen: false }])
    expect(pv.minutes).toBe(240)
    const chosen = episodePreview(g.k, g.state, { ...base, options: [HANDSHAKE_OPTION] })
    expect(chosen.minutes).toBe(480)
    expect(chosen.results!.hit.tips).toBe(Math.floor(3000 * 0.02 * 1.5))
    expect(pv.results!.hit.tips).toBe(Math.floor(3000 * 0.02))
    const t0 = toMinutes(g.state.time)
    const cred0 = g.state.money.cred
    const r = air(g, { ...base, options: [HANDSHAKE_OPTION] }, 'hit')
    expect(toMinutes(g.state.time) - t0).toBe(480)
    expect(pop(g)).toBe(10 + 6 + 2) // 公演爆 +6、握手會 +2
    expect(g.state.actors.pc!.load).toBe(5)
    expect(g.state.money.cred - cred0).toBe(Math.floor(3000 * 0.02 * 1.5) + 100 * 1.5 * 0.6) // 製作費從頻道的預算付，打賞與門票進主角的口袋（握手會的倍率不乘門票）
    // M5 收尾修正批乙 13①：選了握手會，報告多帶 handshake 觸發點（channel 把答案裡的 triggers 接上）
    expect(r.triggers).toEqual([
      { point: 'episode', where: expect.objectContaining({ show: 'concert', host: 'pc' }) },
      { point: 'handshake', where: { show: 'concert', host: 'pc' } },
    ])
    expect(idolOf(g).week.pc).toEqual({ shown: true })
    expect(idolOf(g).guard.pc!.bonus).toBe(1)
  })

  it('M5 收尾修正批乙 13②：夥伴上鏡的握手會，感載與人氣落在上鏡的夥伴身上（不是主角）；沒選握手會不帶 handshake 觸發點', () => {
    const g = makeInt()
    setPop(g, 10)
    const r = air(g, { show: 'concert', materials: [], host: 'bud', options: [HANDSHAKE_OPTION] }, 'good')
    expect(g.state.actors.bud!.load).toBe(5)
    expect(g.state.actors.pc!.load).toBe(0)
    expect(r.triggers!.map((t) => t.point)).toEqual(['episode', 'handshake'])
    const h = makeInt()
    const r2 = air(h, { show: 'concert', materials: [], host: 'bud' }, 'good')
    expect(r2.triggers!.map((t) => t.point)).toEqual(['episode'])
  })

  it('沒選握手會：只有公演自己的人氣；爆的那一集照樣多一次動用；這一週露過面', () => {
    const g = makeInt()
    setPop(g, 10)
    air(g, { show: 'concert', materials: [] }, 'hit')
    expect(pop(g)).toBe(16)
    expect(g.state.actors.pc!.load).toBe(0)
    expect(idolOf(g).guard.pc!.bonus).toBe(1)
    expect(usesMax(g.k, g.state, pc(g))).toBe(0 + 1) // 人氣 16 是 0 級，多的那 1 次是這一週的
    air(g, { show: 'concert', materials: [] }, 'good')
    expect(idolOf(g).guard.pc!.bonus).toBe(1)
  })

  it('握握手裝著：人氣多 +1、感載 3、打賞 ×2.25', () => {
    const g = makeInt()
    flag(g, 'ability:handshake:pc', true)
    const pv = episodePreview(g.k, g.state, { show: 'concert', materials: [], options: [HANDSHAKE_OPTION] })
    expect(pv.results!.good.tips).toBe(Math.floor(1000 * 0.02 * 2.25))
    air(g, { show: 'concert', materials: [], options: [HANDSHAKE_OPTION] }, 'good')
    expect(pop(g)).toBe(3 + 3)
    expect(g.state.actors.pc!.load).toBe(3)
  })

  it('不是偶像上鏡的別的節目：露面不記（沒有這一個人的 shown）；人氣照規則不動', () => {
    const g = makeInt()
    give(g, [{ op: 'meter', kind: 'subs', key: '_', set: 1000 } as Change])
    expect(idolOf(g).week).toEqual({})
  })
})

// ===================================================================================================================
describe('人氣的漲跌：直播收播（V43）', () => {
  it('熱度 6 以上人氣 +1、10 以上 +2（不累加），都算露過面；熱度 5 不加人氣但算露面；回傳的變更套得上去', () => {
    for (const [heat, want] of [[6, 1], [9, 1], [10, 2], [30, 2]] as const) {
      const g = make()
      const r = askEnd(g, 'live', { heat, to_channel: true })
      expect(r).toHaveLength(1)
      expect(r[0]!.owner).toBe('idol')
      expect(r[0]!.result.changes).toEqual(expect.arrayContaining([{ op: 'idol.shown', who: 'pc' }, { op: 'meter', kind: 'popularity', key: 'pc', delta: want }]))
      expect(r[0]!.result.lines.join('')).not.toMatch(/\d/)
      give(g, r[0]!.result.changes)
      expect(pop(g)).toBe(want)
      expect(idolOf(g).week.pc).toEqual({ shown: true })
    }
    const h = make()
    const low = askEnd(h, 'live', { heat: 5 })
    expect(low[0]!.result.changes).toEqual([{ op: 'idol.shown', who: 'pc' }])
    give(h, low[0]!.result.changes)
    expect(pop(h)).toBe(0)
    expect(idolOf(h).week.pc).toEqual({ shown: true })
  })

  it('開播的不是偶像：不加人氣、也不記露面', () => {
    const g = make({ pcNotIdol: true })
    expect(askEnd(g, 'live', { heat: 30 })).toEqual([])
  })

  it('內場直播（to_channel: false）不算露面也不加人氣', () => {
    const g = make()
    expect(askEnd(g, 'live', { heat: 30, to_channel: false })).toEqual([])
  })

  it('人氣在 100：不再加（量表夾住，不留空變更）；別的活動種類不碰', () => {
    const g = make()
    setPop(g, 100)
    const r = askEnd(g, 'live', { heat: 40 })
    expect(r[0]!.result.changes).toEqual([{ op: 'idol.shown', who: 'pc' }])
    expect(askEnd(g, 'battle', { heat: 40 })).toEqual([])
  })

  it('規則表可以改熱度門檻與漲幅', () => {
    const g = make({ rules: { live: { heat: 5, pop: 2 } } })
    give(g, askEnd(g, 'live', { heat: 5 })[0]!.result.changes)
    expect(pop(g)).toBe(2)
  })
})

// ===================================================================================================================
describe('人氣的漲跌：每週沒露面（V43）', () => {
  it('這一週沒露面：週一人氣 −1，一份 idol.weekly（downtime）；人氣 0 不再掉', () => {
    const g = make()
    setPop(g, 30)
    goTo(g, 7, 7)
    expect(pop(g)).toBe(29)
    const w = weeklies(g)
    expect(w).toHaveLength(1)
    expect(w[0]!.kind).toBe('downtime')
    expect(w[0]!.narration!.results!.join('')).not.toMatch(/\d/)
    const z = make()
    goTo(z, 7, 7)
    expect(pop(z)).toBe(0)
    expect(weeklies(z)).toHaveLength(0)
  })

  it('露過面不扣：直播收播（內場不算）、開一集節目的報告；歸零後下一週又要重新露面', () => {
    const g = make()
    setPop(g, 30)
    give(g, askEnd(g, 'live', { heat: 3 })[0]!.result.changes)
    goTo(g, 7, 7)
    expect(pop(g)).toBe(30)
    goTo(g, 14, 7)
    expect(pop(g)).toBe(29)
    // 一集節目：觸發點 episode 帶上鏡的人
    const e = make()
    setPop(e, 30)
    e.commit(sys([], 'channel.episode', { actor: 'pc', triggers: [{ point: 'episode', where: { show: 'concert', host: 'pc' } }] }))
    expect(idolOf(e).week.pc).toEqual({ shown: true })
    goTo(e, 7, 7)
    expect(pop(e)).toBe(30)
    // 夥伴上鏡
    const b = make()
    setPop(b, 30, 'bud')
    b.commit(sys([], 'channel.episode', { actor: 'pc', triggers: [{ point: 'episode', where: { show: 'concert', host: 'bud' } }] }))
    expect(idolOf(b).week.bud).toEqual({ shown: true })
    expect(idolOf(b).week.pc).toBeUndefined()
    // 內場直播不算
    const h = make()
    setPop(h, 30)
    expect(askEnd(h, 'live', { heat: 50, to_channel: false })).toEqual([])
    goTo(h, 7, 7)
    expect(pop(h)).toBe(29)
  })

  it('不是偶像的人人氣不會自己掉；夥伴偶像各算各的；同一次報告裡每個偶像一拍', () => {
    const g = make({ pcNotIdol: true })
    setPop(g, 30)
    setPop(g, 30, 'bud')
    setPop(g, 30, 'fan')
    goTo(g, 7, 7)
    expect(pop(g)).toBe(30)
    expect(pop(g, 'fan')).toBe(30)
    expect(pop(g, 'bud')).toBe(29)
    expect(weeklies(g)[0]!.timeline.map((b) => b.actor)).toEqual(['bud'])
  })

  it('一次跨好幾週：每個週一各結一次，第一週用記著的露面、其餘都算沒露面；時間回到快照的那一份報告不結', () => {
    const g = make()
    setPop(g, 30)
    give(g, [{ op: 'idol.shown', who: 'pc' }])
    goTo(g, 22, 7)
    // 第 7、14、21 天各一個週一：第一個有露面不扣（那一份只歸零），後兩個各 −1
    expect(pop(g)).toBe(28)
    expect(weeklies(g)).toHaveLength(3)
    expect(weeklies(g)[0]!.changes).toEqual([{ op: 'idol.week', reset: true }])
    const h = make()
    setPop(h, 30)
    const sim = weeklyDrafts(h.k, h.state, { day: 3, hour: 10, minute: 0 }, { day: 22, hour: 7, minute: 0 })
    expect(sim).toHaveLength(3)
    expect(settleWeek(h.k, h.state, toMinutes({ day: 7, hour: 6, minute: 0 }))!.changes).toEqual([{ op: 'meter', kind: 'popularity', key: 'pc', delta: -1 }, { op: 'idol.week', reset: true }])
    const rw = make()
    setPop(rw, 30)
    const back = JSON.parse(JSON.stringify(rw.state)) as GameState
    back.reports[back.reports.length - 1]!.rewind = { kind: 'x', summary: '回去' } as never
    expect(weeklyDrafts(rw.k, back, { day: 3, hour: 10, minute: 0 }, { day: 22, hour: 7, minute: 0 })).toEqual([])
    expect(weeklyDrafts(rw.k, rw.state, { day: 3, hour: 10, minute: 0 }, { day: 22, hour: 7, minute: 0 })).toHaveLength(3)
  })

  it('沒有人氣、沒有要歸零的東西：不出報告；有動用過但人氣沒掉：出一份只歸零的報告', () => {
    const g = make()
    setPop(g, 20)
    g.commit(useGuard(g.k, g.state, { what: 'errand' }))
    give(g, [{ op: 'idol.shown', who: 'pc' }])
    goTo(g, 7, 7)
    expect(weeklies(g)).toHaveLength(1)
    expect(weeklies(g)[0]!.changes).toEqual([{ op: 'idol.week', reset: true }])
    expect(pop(g)).toBe(20)
    expect(idolOf(g).guard.pc!.used).toBe(0)
  })

  it('做過頭的累計不歸零', () => {
    const g = make()
    setPop(g, 40)
    guardDie(g, 'pc', (n) => n === 2)
    g.commit(useGuard(g.k, g.state, { what: 'errand' }))
    give(g, [{ op: 'idol.shown', who: 'pc' }])
    goTo(g, 7, 7)
    expect(idolOf(g).guard.pc).toEqual({ used: 0, went_too_far: 1, bonus: 0 })
  })
})

// ===================================================================================================================
describe('輿論戰：回答 opinion.open、opinion.passives（OPINION 第 2、6 節；V42）', () => {
  const open = (g: G, desk: string[]) => ask(g, 'opinion.open', { state: g.state, topic: { id: 't' }, foe: { id: 'f' }, desk }).filter((r) => r.owner === 'idol')
  const passives = (g: G, desk: string[]) => ask(g, 'opinion.passives', { state: g.state, war: null, desk }).filter((r) => r.owner === 'idol')

  it('opinion.open：親衛隊 2 級以上回「佔應援圈、風向 +1」；1 級不回', () => {
    const g = make()
    setPop(g, 20)
    expect(open(g, ['pc'])).toEqual([])
    setPop(g, 40)
    const r = open(g, ['pc'])
    expect(r).toHaveLength(1)
    expect(r[0]!.result).toEqual([{ owner: 'idol', wind: 1, cells: ['fanclub'], line: expect.stringContaining('應援圈') }])
    expect(r[0]!.result[0].line).not.toMatch(/\d/)
  })

  it('opinion.open：坐編輯台的人裡要有偶像；多個偶像只回人氣最高的那一個；沒有人坐不回', () => {
    const g = make({ pcNotIdol: true })
    setPop(g, 80, 'fan')
    setPop(g, 40, 'bud')
    expect(open(g, ['pc', 'fan'])).toEqual([])
    expect(open(g, [])).toEqual([])
    expect(open(g, ['bud'])).toHaveLength(1)
    const h = make()
    setPop(h, 45)
    setPop(h, 70, 'bud')
    expect(open(h, ['pc', 'bud'])).toHaveLength(1)
    expect(open(h, ['pc', 'bud'])[0]!.result[0].line).toContain('夥伴')
    expect(pickIdol(h.k, h.state, ['pc', 'bud'], 2, false)).toBe('bud')
    expect(pickIdol(h.k, h.state, ['bud', 'pc'], 2, false)).toBe('bud')
    expect(pickIdol(h.k, h.state, ['pc', 'ghost'], 2, false)).toBe('pc')
    expect(openAnswer(h.k, { state: h.state, desk: ['pc'] })).toHaveLength(1)
  })

  it('opinion.passives：親衛隊 1 級以上回 free_army（拆穿的門檻 3）；不到 1 級不回', () => {
    const g = make()
    setPop(g, 19)
    expect(passives(g, ['pc'])).toEqual([])
    setPop(g, 20)
    const r = passives(g, ['pc'])
    expect(r).toHaveLength(1)
    expect(r[0]!.result).toEqual([{ id: 'idol_free_army', owner: 'idol', actor: 'pc', name: '親衛隊的水軍', mods: [{ kind: 'free_army', amount: 3 }] }])
    expect(passivesAnswer(g.k, { state: g.state, desk: ['pc'] })).toHaveLength(1)
  })

  it('opinion.passives：這一週沒有次數時不回；回答的是還有次數的那一位', () => {
    const g = make()
    setPop(g, 20)
    g.commit(useGuard(g.k, g.state, { what: 'errand' }))
    expect(passives(g, ['pc'])).toEqual([])
    setPop(g, 30, 'bud')
    const r = passives(g, ['pc', 'bud'])
    expect(r).toHaveLength(1)
    expect(r[0]!.result[0].actor).toBe('bud')
  })

  it('不放在規則表以外的魔術數字：改規則表可以改開場的級、格子、風向與水軍的門檻', () => {
    const g = make({ rules: { open: { tier: 1, cell: 'doujin', wind: 2 }, army: { tier: 3, risk: 5 } } })
    setPop(g, 20)
    expect(open(g, ['pc'])[0]!.result[0]).toMatchObject({ wind: 2, cells: ['doujin'] })
    expect(passives(g, ['pc'])).toEqual([])
    setPop(g, 60)
    expect(passives(g, ['pc'])[0]!.result[0].mods).toEqual([{ kind: 'free_army', amount: 5 }])
  })

  describe('不花點的水軍用掉：扣這一週的動用次數一次', () => {
    const FREE = [{ layer: 'meat', text: '開打。', tag: 'opinion.start' }]
    const play = (data: Rec) => ({ layer: 'meat', text: '出牌。', tag: 'opinion.play', data })
    const war = (g: G, beats: Rec[]) => g.commit(sys([], 'opinion.play', { timeline: beats as never }))

    it('這一場有水軍那一拍（花 0 點、帶門檻）：結束時扣一次；沒有就不扣', () => {
      const g = make()
      setPop(g, 40)
      war(g, FREE)
      war(g, [play({ card: 'c1', cost: 1, voice: 2 }), play({ card: 'army', cost: 0, voice: 3, roll: 9, risk: 3 })])
      expect(freeArmyUsed(g.state)).toBe(true)
      const r = askEnd(g, 'opinion', { desk: ['pc'] })
      expect(r).toHaveLength(1)
      expect(r[0]!.result.changes).toEqual([{ op: 'idol.guard', who: 'pc', used: 1 }])
      expect(r[0]!.result.lines).toHaveLength(1)
      give(g, r[0]!.result.changes)
      expect(usesLeft(g.k, g.state, pc(g))).toBe(1)
      // 也聽委託副本的輿論面
      expect(askEnd(g, 'face.opinion', { desk: ['pc'] })).toHaveLength(1)
      const h = make()
      setPop(h, 40)
      war(h, FREE)
      war(h, [play({ card: 'army', cost: 2, voice: 3, roll: 9, risk: 5 })])
      expect(freeArmyUsed(h.state)).toBe(false)
      expect(askEnd(h, 'opinion', { desk: ['pc'] })).toEqual([])
    })

    it('opinion 日後在那一拍寫 data.free: true 也算；只看這一場（上一場的水軍不算）', () => {
      const g = make()
      setPop(g, 40)
      war(g, FREE)
      war(g, [play({ card: 'army', cost: 0, free: true })])
      expect(freeArmyUsed(g.state)).toBe(true)
      war(g, FREE)
      expect(freeArmyUsed(g.state)).toBe(false)
      war(g, [play({ card: 'c1', cost: 1, voice: 2 })])
      expect(askEnd(g, 'opinion', { desk: ['pc'] })).toEqual([])
    })

    it('沒有次數就不扣（也不再替它出水軍）；坐在編輯台的不是偶像、或沒有親衛隊也不扣', () => {
      const g = make()
      setPop(g, 20)
      war(g, FREE)
      war(g, [play({ card: 'army', cost: 0, roll: 9, risk: 3 })])
      g.commit(useGuard(g.k, g.state, { what: 'errand' }))
      expect(askEnd(g, 'opinion', { desk: ['pc'] })).toEqual([])
      const h = make({ pcNotIdol: true })
      setPop(h, 40)
      war(h, FREE)
      war(h, [play({ card: 'army', cost: 0, roll: 9, risk: 3 })])
      expect(askEnd(h, 'opinion', { desk: ['pc'] })).toEqual([])
      expect(askEnd(h, 'opinion', { desk: [] })).toEqual([])
      expect(askEnd(h, 'opinion', {})).toEqual([])
    })

    it('輿論戰的後果（人氣、訂閱……）由 opinion 自己給：idol 聽 opinion 結束時只扣次數，沒有人氣的變更', () => {
      const g = make()
      setPop(g, 40)
      war(g, FREE)
      war(g, [play({ card: 'army', cost: 0, roll: 9, risk: 3 })])
      const r = askEnd(g, 'opinion', { desk: ['pc'], outcome: 'major' })
      expect(JSON.stringify(r[0]!.result.changes)).not.toContain('popularity')
    })
  })
})

// ===================================================================================================================
describe('唱出來（MEDIA 9.4；SKILL_TREES 偶像「預備與日常」）', () => {
  const ready = (o: Opts = {}): G => {
    const g = make({ media: true, ...o })
    flag(g, 'ability:sing:pc', true)
    flag(g, 'clip_uses', 3)
    give(g, [{ op: 'meter', kind: 'subs', key: '_', set: 1000 } as Change].slice(0, o.noSubs ? 0 : 1))
    return g
  }

  it('沒裝技能、pth_idol_signed 是真的、沒有片：各被擋並有原因（一條一個）', () => {
    const g = make({ media: true })
    flag(g, 'clip_uses', 3)
    expect(singBlocks(g.k, g.state, { ref: 'cl1' })).toEqual(['要會「唱出來」。'])
    flag(g, 'ability:sing:pc', true)
    expect(singBlock(g.k, g.state, { ref: 'cl1' })).toBeNull()
    flag(g, 'pth_idol_signed', true)
    expect(singBlocks(g.k, g.state, { ref: 'cl1' })).toEqual(['簽了公司的偶像只能唱公司准的內容，把片唱出來是地下偶像的事。'])
    expect(reasonOf(() => singOut(g.k, g.state, { ref: 'cl1' }))).toBe('簽了公司的偶像只能唱公司准的內容，把片唱出來是地下偶像的事。')
    flag(g, 'pth_idol_signed', false)
    expect(singBlock(g.k, g.state, { ref: 'cl1' })).toBeNull()
    flag(g, 'clip_uses', 0)
    expect(singBlocks(g.k, g.state, { ref: 'cl1' })).toEqual(['手上沒有剪好的片，沒有東西可以唱出來。'])
    flag(g, 'clip_uses', 2)
    expect(singBlocks(g.k, g.state, {})).toEqual(['要選一支片來唱。'])
    expect(singBlocks(g.k, g.state, { ref: 'cl9' })).toEqual(['這件料不是一支還能用的片（只有剪好的片唱得出來，用完了的也不行）。'])
    expect(singBlocks(g.k, g.state, { ref: 'cl1', who: 'ghost' })).toEqual(['找不到這個人。'])
  })

  it('三條一起不成立時全部列出來；沒有人註冊條件 ability 當作沒有裝技能；沒裝 media 當作沒有片', () => {
    const g = make({ media: true })
    flag(g, 'pth_idol_signed', true)
    expect(singBlocks(g.k, g.state, { ref: 'cl1' })).toEqual(['要會「唱出來」。', '簽了公司的偶像只能唱公司准的內容，把片唱出來是地下偶像的事。', '手上沒有剪好的片，沒有東西可以唱出來。'])
    const n = make({ media: true, noAbility: true })
    flag(n, 'clip_uses', 3)
    expect(singBlocks(n.k, n.state, { ref: 'cl1' })).toEqual(['要會「唱出來」。'])
    const m = make()
    flag(m, 'ability:sing:pc', true)
    expect(singBlocks(m.k, m.state, { ref: 'cl1' })).toEqual(['手上沒有剪好的片，沒有東西可以唱出來。'])
  })

  it('成功：花一個時段與一次片；訂閱 +看點 × 0.5%、人氣 +看點 ÷ 2 進位；公信力不動；經 media.spend（how: sing）', () => {
    const g = ready()
    const t0 = toMinutes(g.state.time)
    const r = g.commit(singOut(g.k, g.state, { ref: 'cl1' }))[0]!
    expect(r.action).toBe('idol.sing')
    expect(r.kind).toBe('broadcast')
    expect(spendCalls).toEqual([{ ref: 'cl1', how: 'sing' }])
    expect(g.state.flags.clip_uses).toBe(2)
    expect(toMinutes(g.state.time) - t0).toBe(240)
    // 看點 4：訂閱 1000 × 4 × 0.5% = 20（最少 4 × 2 = 8）；人氣 ceil(4 ÷ 2) = 2
    expect(meter(g, 'subs')).toBe(1020)
    expect(pop(g)).toBe(2)
    expect(meter(g, 'credibility')).toBe(50)
    expect(r.changes.some((c) => c.op === 'meter' && c.kind === 'credibility')).toBe(false)
    expect(r.timeline[0]!.data).toMatchObject({ who: 'pc', ref: 'cl1', draw: 4, subs: 20, pop: 2, minutes: 240, how: 'sing' })
    expect((r.narration!.results ?? []).join('')).not.toMatch(/\d/)
    expect(r.timeline[0]!.text).not.toMatch(/\d/)
  })

  it('人氣最多 +3；訂閱最少看點 × 2 人；片用完了就唱不了', () => {
    expect(singNumbers(DEFAULT_IDOL_RULES, 1000, 9)).toEqual({ subs: 45, pop: 3 })
    expect(singNumbers(DEFAULT_IDOL_RULES, 100, 4)).toEqual({ subs: 8, pop: 2 })
    expect(singNumbers(DEFAULT_IDOL_RULES, 0, 5)).toEqual({ subs: 10, pop: 3 })
    expect(singNumbers(DEFAULT_IDOL_RULES, 100, 1)).toEqual({ subs: 2, pop: 1 })
    expect(singNumbers(DEFAULT_IDOL_RULES, 1000, 1)).toEqual({ subs: 5, pop: 1 })
    const g = ready()
    flag(g, 'clip_draw', 9)
    g.commit(singOut(g.k, g.state, { ref: 'cl1' }))
    expect(pop(g)).toBe(3)
    expect(meter(g, 'subs')).toBe(1045)
    flag(g, 'clip_uses', 1)
    g.commit(singOut(g.k, g.state, { ref: 'cl1' }))
    expect(g.state.flags.clip_uses).toBe(0)
    expect(reasonOf(() => singOut(g.k, g.state, { ref: 'cl1' }))).toBe('手上沒有剪好的片，沒有東西可以唱出來。')
  })

  it('沒有訂閱量表（沒裝頻道）：只加人氣；報告的 data 記下略過的效果', () => {
    const g = ready({ noSubs: true })
    const r = g.commit(singOut(g.k, g.state, { ref: 'cl1' }))[0]!
    expect(pop(g)).toBe(2)
    expect(r.timeline[0]!.data!.skipped).toEqual(['subs'])
    expect(r.changes.some((c) => c.op === 'meter' && c.kind === 'subs')).toBe(false)
  })

  it('夥伴唱：人氣記在夥伴身上；沒有裝技能的夥伴被擋', () => {
    const g = ready()
    expect(singBlock(g.k, g.state, { ref: 'cl1', who: 'bud' })).toBe('要會「唱出來」。')
    flag(g, 'ability:sing:bud', true)
    g.commit(singOut(g.k, g.state, { ref: 'cl1', who: 'bud' }))
    expect(pop(g, 'bud')).toBe(2)
    expect(pop(g)).toBe(0)
  })

  it('規則表可以改唱出來的數字與旗標名', () => {
    const g = ready({ rules: { sing: { subs_pct: 1, pop_cap: 1, flag: 'signed_up' } } })
    flag(g, 'pth_idol_signed', true)
    expect(singBlock(g.k, g.state, { ref: 'cl1' })).toBeNull()
    flag(g, 'signed_up', true)
    expect(singBlock(g.k, g.state, { ref: 'cl1' })).not.toBeNull()
    flag(g, 'signed_up', false)
    g.commit(singOut(g.k, g.state, { ref: 'cl1' }))
    expect(pop(g)).toBe(1)
    expect(meter(g, 'subs')).toBe(1040)
  })
})

// ===================================================================================================================
describe('AI 的來源、規則表、畫面資料', () => {
  it('AI 的來源給 popularity +9 夾到 +3，並有白話提醒；負的也夾', () => {
    const g = make()
    const r = effects(g, [{ kind: 'popularity', key: 'pc', amount: 9 }], 'ai')
    expect(r.errors).toEqual([])
    expect(r.changes).toEqual([{ op: 'meter', kind: 'popularity', key: 'pc', delta: 3 }])
    expect(r.clamps[0]!.notice).toContain('人氣')
    give(g, r.changes)
    setPop(g, 50)
    const down = effects(g, [{ kind: 'popularity', key: 'pc', amount: -9 }], 'ai')
    expect(down.changes).toEqual([{ op: 'meter', kind: 'popularity', key: 'pc', delta: -3 }])
    // 內建的來源照寫的算
    expect(effects(g, [{ kind: 'popularity', key: 'pc', amount: 9 }]).changes).toEqual([{ op: 'meter', kind: 'popularity', key: 'pc', delta: 9 }])
  })

  it('規則表：預設就是設計書的數字；資料蓋掉寫了的欄位；ruleProblems 列出問題', () => {
    const g = make()
    expect(idolRules(g.k)).toEqual(DEFAULT_IDOL_RULES)
    const h = make({ rules: { tiers: [10, 20, 30, 40], far: { hit: 5 }, looks: ['a', 'b', 'c', 'd', 'e'], weekly: { unseen: -2 } } })
    const r = idolRules(h.k)
    expect(r.tiers).toEqual([10, 20, 30, 40])
    expect(r.far).toMatchObject({ hit: 5, hit_unseen: 3 }) // 沒寫的欄位沿用預設
    expect(r.looks).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(r.weekly.unseen).toBe(-2)
    setPop(h, 10)
    expect(guardTier(h.k, h.state, pc(h))).toBe(1)
    expect(ruleProblems({ tiers: [40, 20, 60, 80] })).not.toEqual([])
    expect(ruleProblems({ looks: ['a'] })).not.toEqual([])
    expect(ruleProblems({ far: { hit: 99 } })).not.toEqual([])
    expect(ruleProblems({ weekly: { unseen: 1 } })).not.toEqual([])
    expect(ruleProblems({ handshake: { shows: 'concert' } })).not.toEqual([])
    expect(ruleProblems({ path: '' })).not.toEqual([])
    expect(ruleProblems({})).toEqual([])
    expect(ruleProblems({ ...DEFAULT_IDOL_RULES } as never)).toEqual([])
  })

  it('每週的 unseen 規則可以關掉（0 不扣）', () => {
    const g = make({ rules: { weekly: { unseen: 0 } } })
    setPop(g, 30)
    goTo(g, 7, 7)
    expect(pop(g)).toBe(30)
  })

  it('idolView：人氣、級、樣子、次數、能叫他們做什麼與灰掉的原因、唱出來的原因', () => {
    const g = make({ media: true })
    let v = idolView(g.k, g.state)
    expect(v).toMatchObject({ who: 'pc', name: '測試主角', idol: true, popularity: 0, tier: 0, next_at: 20, look: '還沒有人替你跑腿。', uses: { max: 0, used: 0, left: 0 }, went_too_far: 0, shown: false, restless: false })
    expect(v.jobs.find((j) => j.id === 'ask')).toMatchObject({ can: false, where: 'guard', why: '你的人氣還不到 20，還沒有親衛隊替你跑腿。' })
    expect(v.jobs.map((j) => j.id)).toEqual(['ask', 'errand', 'free_army', 'open', 'expedition'])
    expect(v.sing).toEqual({ can: false, why: '要會「唱出來」。' })
    setPop(g, 65)
    g.commit(useGuard(g.k, g.state, { what: 'errand' }))
    v = idolView(g.k, g.state)
    expect(v).toMatchObject({ tier: 3, next_at: 80, look: '一區之內叫得動上百人。', uses: { max: 3, used: 1, left: 2 }, restless: true })
    expect(v.jobs.find((j) => j.id === 'ask')!.can).toBe(true)
    expect(v.jobs.find((j) => j.id === 'free_army')).toMatchObject({ can: true, where: 'opinion', tier: 1, why: null })
    expect(v.jobs.find((j) => j.id === 'open')!.can).toBe(true)
    expect(v.jobs.find((j) => j.id === 'expedition')).toMatchObject({ can: false, where: 'away', why: '親衛隊要到 4 級（人氣 80 以上）。' })
    setPop(g, 100)
    expect(idolView(g.k, g.state).next_at).toBeNull()
    const f = idolView(g.k, g.state, 'fan')
    expect(f).toMatchObject({ who: 'fan', idol: false, popularity: 0 })
    expect(f.jobs.find((j) => j.id === 'open')!.why).toContain('親衛隊要到 2 級')
    setPop(g, 40, 'fan')
    expect(idolView(g.k, g.state, 'fan').jobs.find((j) => j.id === 'open')).toMatchObject({ can: false, why: '只有偶像的親衛隊會替你佔應援圈。' })
  })
})

// ===================================================================================================================
describe('不依賴別的功能、分層與狀態', { tags: ['code'] }, () => {
  it('把 channel、opinion、media 都拿掉（這一局只裝 idol）：人氣、親衛隊的動用、每週、直播的漲跌照樣跑', () => {
    const g = make()
    expect(Object.keys(g.k.effects.kinds()).length).toBeGreaterThan(0)
    for (const name of ['opinion.open', 'opinion.passives', 'channel.episode', 'media.spend', 'media.materials']) expect(g.k.hooks.owners(name as never).filter((o) => o !== 'idol'), name).toEqual([])
    expect(g.k.effects.kinds()).not.toContain('footage')
    expect(g.k.effects.kinds()).not.toContain('aired')
    give(g, askEnd(g, 'live', { heat: 12 })[0]!.result.changes)
    expect(pop(g)).toBe(2)
    setPop(g, 40)
    g.commit(useGuard(g.k, g.state, { what: 'ask' }))
    expect(usesLeft(g.k, g.state, pc(g))).toBe(1)
    goTo(g, 7, 7)
    expect(pop(g)).toBe(40) // 這一週露過面（直播）：不扣
    expect(idolOf(g).guard.pc!.used).toBe(0)
  })

  it('總表 FEATURES 有 idol；整組功能裝起來沒有撞名；狀態在 state.ext.idol，開新遊戲有空的狀態', () => {
    expect(Object.keys(FEATURES)).toContain('idol')
    const { game } = makeGame({ features: Object.values(FEATURES), seed: 11 })
    expect(game.k.effects.kinds()).toEqual(expect.arrayContaining(['popularity', 'guard_use', 'guard_bonus']))
    const n = new (game.constructor as new (o: Rec) => typeof game)({ features: Object.values(FEATURES), strict: true, ai: { ai: 0 }, fakeProvider: null })
    n.newGame({ seed: 3 })
    expect(n.state.ext.idol).toEqual({ guard: {}, week: {} })
    expect(readIdol({ ext: {} })).toEqual({ guard: {}, week: {} })
    expect(readIdol({ ext: { idol: 'bad' } })).toEqual({ guard: {}, week: {} })
    expect(readIdol({ ext: { idol: { guard: { a: { used: 2, went_too_far: 1, bonus: -3 }, b: 5 }, week: { a: { shown: true }, c: 1 } } } })).toEqual({
      guard: { a: { used: 2, went_too_far: 1, bonus: 0 } }, week: { a: { shown: true } },
    })
  })

  it('原始碼：只 import 核心與自己的檔案；不讀別的功能的 state.ext；非戰鬥程式沒有 run.say(；沒有未加引號的 window 鍵', () => {
    const dir = join(fileURLToPath(new URL('../../src/features/idol', import.meta.url)))
    const files = readdirSync(dir).filter((f) => f.endsWith('.ts'))
    expect(files).toEqual(expect.arrayContaining(['model.ts', 'ops.ts', 'guard.ts', 'effects.ts', 'hooks.ts', 'weekly.ts', 'sing.ts', 'view.ts', 'index.ts']))
    for (const f of files) {
      const src = readFileSync(join(dir, f), 'utf8')
      for (const m of src.matchAll(/from '(\.[^']*)'/g)) expect(m[1], f).toMatch(/^(\.\.\/\.\.\/core|\.\/[a-z]+)$/)
      const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
      expect(code, f).not.toMatch(/run\.say\(/)
      expect([...code.matchAll(/[{,]\s*window\s*:/g)].map((m) => m[0]), f).toEqual([])
      const ext = [...code.matchAll(/state\.ext|\.ext\.(?!paths)/g)].map((m) => m[0])
      if (f !== 'model.ts' && f !== 'ops.ts') expect(ext, f).toEqual([])
    }
  })

  it('表面不碰別人的狀態：idol 的報告只寫 idol.*、meter、time、rng、flag（沒有 channel.*、media.*、opinion.*）', () => {
    const g = make({ media: true, clue: true })
    flag(g, 'ability:sing:pc', true)
    flag(g, 'clip_uses', 2)
    setPop(g, 40)
    const drafts = [useGuard(g.k, g.state, { what: 'ask' }), singOut(g.k, g.state, { ref: 'cl1' }), settleWeek(g.k, g.state, toMinutes({ day: 7, hour: 6, minute: 0 }))]
    for (const d of drafts) for (const c of d!.changes) expect(c.op, d!.action).toMatch(/^(idol\.|meter$|time$|rng$|flag$)/)
  })

  it('存檔來回：狀態是普通 JSON（沒有函式與循環）', () => {
    const g = make()
    setPop(g, 40)
    g.commit(useGuard(g.k, g.state, { what: 'errand' }))
    expect(JSON.parse(JSON.stringify(g.state.ext.idol))).toEqual(g.state.ext.idol)
    expect(idolOf(g).guard.pc!.used).toBe(1)
  })
})

// ===================================================================================================================
describe('唱出來：效果結算有 errors 就整份不成立（M5 收尾修正批乙 7；審查建議 4）', () => {
  it('resolve 回 errors：丟 ActionBlocked、片的次數與訂閱都不動', () => {
    const g = make({ media: true })
    flag(g, 'ability:sing:pc', true)
    flag(g, 'clip_uses', 3)
    give(g, [{ op: 'meter', kind: 'subs', key: '_', set: 1000 } as Change])
    const spy = vi.spyOn(g.k.effects, 'resolve').mockReturnValue({ effects: [], changes: [], lines: [], clamps: [], errors: ['測試用：結算壞了'] })
    expect(reasonOf(() => singOut(g.k, g.state, { ref: 'cl1' }))).toContain('效果結算不成立')
    spy.mockRestore()
    expect(g.state.flags.clip_uses).toBe(3)
    expect(meter(g, 'subs')).toBe(1000)
    expect(() => g.commit(singOut(g.k, g.state, { ref: 'cl1' }))).not.toThrow()
    expect(g.state.flags.clip_uses).toBe(2)
  })
})
