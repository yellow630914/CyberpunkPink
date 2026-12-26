// 驗收：dev/work/M6-later.md（cpp-feature）。規格：DATA 第 4 節（feed、later 的欄位、規則與兩個例子）；NPC_SYSTEM 9.1、9.2（和日子的差別）；MEDIA 13.2（動態牆只有氛圍）；
// dev/adr/0021 第五節、W39～W44。
// 內容一律用測試自帶的最小假資料：兩個區、行者安、街坊鮑勃。npc_news、npc_state 用真的 npcs，event_seed 用真的 director，social.feed 用真的 social。
// 機率用 p: 1 或 0，不靠運氣；要看固定亂數的地方只比「同一個種子兩次一樣」。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, Kernel, ReportDraft } from '../../src'
import { effectCtx, meterOf, toMinutes } from '../../src'
import { directorFeature, seededOf } from '../../src/features/director'
import { newsOf, npcsFeature, stateOn } from '../../src/features/npcs'
import { feedView, socialFeature } from '../../src/features/social'
import {
  DEFAULT_LATER_RULES, LATER_FIRE_ACTION, LATER_MAX_QUEUE, allPosts, fireDraft, laterFeature, laterOf, laterRules, pendingLater, slotStartMinutes,
} from '../../src/features/later'
import { makeGame, meterFeature, testMeter } from '../../src/testkit'

type Rec = Record<string, unknown>
type Content = Record<string, Rec[]>

// ---- 替身與假資料 ----

const members = new Set<string>()
const STUBS: Feature = {
  id: 'test_stubs',
  install(k: Kernel) {
    for (const kind of ['district', 'block', 'path']) k.content.defineKind({ kind, owner: 'test', validate: () => [] })
    k.conditions.register<{ kind: string; who: string }>({ kind: 'in_roster', owner: 'test', validate: () => [], test: (c) => members.has(c.who) })
    k.changes.register<Change & { who: string }>({ op: 'roster.leave', owner: 'test', validate: () => [], apply: () => undefined })
  },
}
const HOSTILITY = meterFeature(testMeter({ kind: 'hostility', name: '敵對值', keyed: 'faction' }))

const person = (id: string, name: string, more: Rec = {}): Rec => ({ id, name, kind: 'citizen', age: 28, wealth: 3, home: { district: 'd_a' }, haunts: [{ district: 'd_a' }], ...more })
const ANN = person('npc_ann', '安', { gender: 'female' })
const BOB = person('npc_bob', '鮑勃', { gender: 'male' })

const scope = (id: string, o: Rec = {}): Rec => ({ id, triggers: { enter_block: 0 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop', ...o })
const notice = (id: string, o: Rec = {}): Rec => ({ id, scope: 'rare', triggers: ['enter_block'], blocking: false, text: `通知 ${id}`, ...o })

const baseContent = (): Content => structuredClone({
  faction: [{ id: 'f_x', name: '甲幫', short: '甲', class: 'street', rivals: ['f_y'] }, { id: 'f_y', name: '乙幫', short: '乙', class: 'street' }],
  district: [{ id: 'd_a', name: '甲區', grade: 1 }, { id: 'd_b', name: '乙區', grade: 1 }],
  block: [{ id: 'b_bar', name: '彈殼酒吧' }],
  path: [],
  name_pool: [{ id: 'np', family: ['陸', '周'], given: ['守仁', '曉雯', '志明', '小芬'] }],
  npc_gen: [{ id: 'ng_a', district: 'd_a', citizens: 0, runners: 0, occupations: [], factions: [], names: ['np'] }],
  npc: [ANN, BOB],
  // 日子的機率全關掉：只留 later 自己
  npc_life_rule: [{ id: 'default', life: { job: { chance: 0, promote_chance: 0 }, injured: { chance: 0 }, arrest: { base: 0, per: 0 }, debt: { chance: 0 }, sink: { chance: 0 }, implant: { chance: 0 } }, roster: { chance: 0 } }],
  event_scope: [scope('rare')],
  event: [notice('ev_guilt'), notice('ev_morning')],
}) as Content

interface Opts {
  seed?: number
  features?: Feature[]
  content?: (c: Content) => void
  rules?: Rec
  patch?: Rec
}
const START = { day: 3, hour: 10, minute: 0 }
const FULL = (): Feature[] => [STUBS, HOSTILITY, npcsFeature, socialFeature, directorFeature, laterFeature]
const make = (o: Opts = {}) => {
  const c = baseContent()
  o.content?.(c)
  const pack: ContentPack = { id: 'later_m6', content: c as unknown as ContentPack['content'] }
  return makeGame({
    features: o.features ?? FULL(), content: [pack], seed: o.seed ?? 7, actors: [],
    patch: { time: START, location: { district: 'd_a', block: 'b_bar' }, ...(o.rules ? { rules: o.rules as never } : {}), ...(o.patch ?? {}) } as never,
  }).game
}
type G = ReturnType<typeof make>

const HOUR = 60
const DAY = 1440
const draft = (changes: ReportDraft['changes'], action = 'test.step', extra: Partial<ReportDraft> = {}): ReportDraft => ({
  kind: 'action', action, location: { district: 'd_a', block: 'b_bar' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' }, ...extra,
})
const advance = (g: G, minutes: number) => g.commit(draft([{ op: 'time', minutes }], 'test.wait'))
const resolve = (g: G, effects: Rec[], source: 'builtin' | 'ai' | 'player' = 'builtin') => g.k.effects.resolve(effects, effectCtx(g.k, g.state, { source }))
/** 排：用效果結算、把變更提交。 */
const schedule = (g: G, effects: Rec[]) => {
  const r = resolve(g, effects)
  if (r.errors.length) throw new Error(r.errors.join('；'))
  if (r.changes.length) g.commit(draft(r.changes, 'test.schedule'))
  return r
}
const later = (o: Rec): Rec => ({ kind: 'later', npc: 'npc_ann', ...o })
const feed = (o: Rec = {}): Rec => ({ kind: 'feed', who: 'npc_ann', as: 'party', text: '今晚的酒，比我想的好喝。', ...o })
const setFlag = (g: G, key: string, value = true) => g.commit(draft([{ op: 'flag', key, value }], 'test.flag'))
const now = (g: G): number => toMinutes(g.state.time)
const fires = (g: G) => g.state.reports.filter((r) => r.action === LATER_FIRE_ACTION)
const texts = (g: G, id: string): string[] => newsOf(g.state, id).map((n) => n.text)
const feedTexts = (g: G): string[] => feedView(g.k, g.state).map((p) => p.text)
const errorsOf = (g: G, e: Rec, source: 'builtin' | 'ai' | 'player' = 'builtin'): string => resolve(g, [e], source).errors.join('；')

// ===================================================================================================================
describe('DATA 第 4 節的兩個例子', () => {
  it('例一：12 小時後近況一則，貼文 4 小時後再出現，事件長出來（p: 1）', () => {
    const g = make()
    const t0 = now(g)
    const r = schedule(g, [later({
      after_hours: 12, life: '她在彈殼和雷喝完酒，跟他回了公寓，兩個人到隔天中午才各自出門。',
      feed: [{ who: 'npc_ann', as: 'party', text: '今晚的酒，比我想的好喝。', delay_hours: 4 }],
      event: { id: 'ev_guilt', p: 1 },
    })])
    expect(r.lines.filter((x) => x.length > 0)).toEqual([]) // 看不見的機制：沒有白話
    // 排好了、還沒生效
    const [row] = pendingLater(g.state)
    expect(row).toMatchObject({ seq: 1, at: t0 + 12 * HOUR, npc: 'npc_ann' })
    expect(texts(g, 'npc_ann')).toEqual([])
    expect(feedTexts(g)).toEqual([])
    expect(seededOf(g.state)).toEqual([])
    // 11 小時：什麼都沒有
    advance(g, 11 * HOUR)
    expect(fires(g)).toHaveLength(0)
    expect(pendingLater(g.state)).toHaveLength(1)
    // 12 小時：近況一則（時間是那一筆的時間）、貼文排好、事件長出來
    advance(g, 1 * HOUR)
    expect(fires(g)).toHaveLength(1)
    expect(fires(g)[0]).toMatchObject({ kind: 'downtime', action: 'later.fire' })
    expect(newsOf(g.state, 'npc_ann').map((n) => [toMinutes(n.at), n.text])).toEqual([[t0 + 12 * HOUR, '她在彈殼和雷喝完酒，跟他回了公寓，兩個人到隔天中午才各自出門。']])
    expect(pendingLater(g.state)).toEqual([])
    expect(allPosts(g.state)).toHaveLength(1)
    expect(allPosts(g.state)[0]!.at).toBe(t0 + 16 * HOUR) // delay_hours 從這一筆生效的時間算
    expect(seededOf(g.state).map((x) => x.id)).toEqual(['ev_guilt'])
    expect(feedTexts(g)).toEqual([]) // 貼文還沒到時間
    // 再過 4 小時：貼文出現（當事人、她自己的 id）
    advance(g, 4 * HOUR)
    expect(feedView(g.k, g.state).map((p) => [p.who, p.source, p.text])).toEqual([['npc_ann', 'party', '今晚的酒，比我想的好喝。']])
    expect(fires(g)).toHaveLength(1) // 只生效一次
  })

  it('例二：隔天深夜那一筆，requires 不成立整筆作廢；成立才長出事件', () => {
    const requires = { flags: ['ntr_kuga_visit_mugi'], flags_none: ['ntr_kuga_closed'] }
    const spec = later({ at: { day_offset: 1, slot: 'late' }, requires, event: { id: 'ev_guilt', p: 1 } })
    // 成立
    const a = make()
    schedule(a, [spec])
    expect(pendingLater(a.state)[0]!.at).toBe((4 - 1) * DAY + 23 * HOUR) // 第 4 天 23:00
    expect(pendingLater(a.state)[0]!.requires).toEqual(requires) // 原樣存
    setFlag(a, 'ntr_kuga_visit_mugi')
    advance(a, DAY + 14 * HOUR) // 第 4 天 24:00 以後
    expect(seededOf(a.state).map((x) => x.id)).toEqual(['ev_guilt'])
    expect(pendingLater(a.state)).toEqual([])
    // 不成立：事件被帶走（closed 立起來）→ 整筆作廢
    const b = make()
    schedule(b, [spec])
    setFlag(b, 'ntr_kuga_visit_mugi')
    setFlag(b, 'ntr_kuga_closed')
    advance(b, DAY + 14 * HOUR)
    expect(seededOf(b.state)).toEqual([])
    expect(pendingLater(b.state)).toEqual([])
    expect(fires(b)).toHaveLength(1)
    expect(fires(b)[0]!.outcome.result).toBe('void')
    expect(fires(b)[0]!.timeline).toEqual([])
    // 沒有 requires 的簡寫以外的條件也行：核心的條件種類
    const c = make()
    schedule(c, [later({ after_hours: 2, life: '近況。', requires: [{ kind: 'flag', key: 'x_on' }] })])
    advance(c, 3 * HOUR)
    expect(texts(c, 'npc_ann')).toEqual([])
  })
})

// ===================================================================================================================
describe('排的時間：at { day_offset, slot }（CORE_RULES 7.4 的時段）', () => {
  const rules = { dawnHour: 3, mondayRemainder: 0 }

  it('slotStartMinutes：時段從清晨 3 點起每 4 小時一個；深夜 23:00 起，跨午夜的深夜算前一天的最後一段', () => {
    const t = (day: number, hour: number) => ({ day, hour, minute: 0 })
    expect(slotStartMinutes(t(3, 10), rules, 0, 'noon')).toBe(2 * DAY + 11 * HOUR)
    expect(slotStartMinutes(t(3, 10), rules, 0, 'dawn')).toBe(2 * DAY + 3 * HOUR)
    expect(slotStartMinutes(t(3, 10), rules, 2, 'prime')).toBe(4 * DAY + 19 * HOUR)
    // 第 5 天 01:00 屬於第 4 天的深夜
    expect(slotStartMinutes(t(5, 1), rules, 0, 'late')).toBe(3 * DAY + 23 * HOUR)
    expect(slotStartMinutes(t(5, 1), rules, 1, 'dawn')).toBe(4 * DAY + 3 * HOUR)
    expect(slotStartMinutes(t(5, 1), rules, 1, 'late')).toBe(4 * DAY + 23 * HOUR)
  })

  it('day_offset 0 指到還沒開始的時段才排；已經開始（含現在這一段）或過去的：整筆不排並留一行', () => {
    const g = make() // 第 3 天 10:00（上午，07:00 開始）
    const ok = resolve(g, [later({ at: { day_offset: 0, slot: 'noon' }, life: '近況。' })])
    expect(ok.errors).toEqual([])
    expect(ok.changes).toHaveLength(1)
    for (const slot of ['dawn', 'morning']) {
      const r = resolve(g, [later({ at: { day_offset: 0, slot }, life: '近況。' })])
      expect(r.errors).toEqual([])
      expect(r.changes).toEqual([])
      expect(r.clamps[0]!.notice).toContain('已經開始')
    }
    // 今天的深夜還沒到
    expect(resolve(g, [later({ at: { day_offset: 0, slot: 'late' }, life: '近況。' })]).changes).toHaveLength(1)
    schedule(g, [later({ at: { day_offset: 0, slot: 'late' }, life: '近況。' })])
    expect(pendingLater(g.state)[0]!.at).toBe(2 * DAY + 23 * HOUR)
  })

  it('跨午夜：第 5 天 01:00 還在第 4 天的深夜，day_offset 0 的深夜已經開始、1 的是第 5 天 23:00', () => {
    const g = make({ patch: { time: { day: 5, hour: 1, minute: 0 } } })
    expect(resolve(g, [later({ at: { day_offset: 0, slot: 'late' }, life: '近況。' })]).changes).toEqual([])
    schedule(g, [later({ at: { day_offset: 1, slot: 'late' }, life: '近況。' })])
    expect(pendingLater(g.state)[0]!.at).toBe(4 * DAY + 23 * HOUR)
    // 清晨 03:00 開始的新一天才算第 5 天：day_offset 0 的清晨已經開始、上午還沒
    const h = make({ patch: { time: { day: 5, hour: 4, minute: 0 } } })
    expect(resolve(h, [later({ at: { day_offset: 0, slot: 'dawn' }, life: '近況。' })]).changes).toEqual([])
    expect(resolve(h, [later({ at: { day_offset: 0, slot: 'morning' }, life: '近況。' })]).changes).toHaveLength(1)
  })
})

// ===================================================================================================================
describe('W44：人不存在整筆不排；到時不存在整筆作廢', () => {
  it('排的時候查不到那個人（或 $a 沒換成 id）：整筆不排、留一行，其餘的效果照常', () => {
    const g = make()
    for (const npc of ['npc_nobody', '$a']) {
      const r = resolve(g, [later({ npc, after_hours: 3, life: '近況。' }), { kind: 'flag', key: 'other', value: true }])
      expect(r.errors).toEqual([])
      expect(r.changes.filter((c) => c.op === 'ext')).toEqual([])
      expect(r.changes.some((c) => c.op === 'flag')).toBe(true)
      expect(r.clamps.map((c) => c.notice)).toEqual(['查不到這個人，這筆之後的事沒有排。'])   // 不露內部代號（v0.1.7）
    }
    expect(pendingLater(g.state)).toEqual([])
  })

  it('到時間那個人不存在了：整筆作廢（不寫近況、不排貼文、不排下一個重複的）', () => {
    const g = make()
    const row = { seq: 1, at: now(g) + 60, npc: 'npc_gone', life: '近況。', feed: [{ who: 'npc_gone', as: 'party', text: '貼文。' }], repeat_days: 7 }
    g.commit(draft([{ op: 'ext', key: 'later', value: { queue: [row], posts: [], seq: 1 } }], 'test.inject'))
    advance(g, 2 * HOUR)
    expect(pendingLater(g.state)).toEqual([])
    expect(allPosts(g.state)).toEqual([])
    expect(fires(g)[0]!.outcome.result).toBe('void')
  })
})

// ===================================================================================================================
describe('格式：載入與排程時擋', () => {
  const g0 = make()
  const bad = (e: Rec, part: string, source: 'builtin' | 'ai' | 'player' = 'builtin') => expect(errorsOf(g0, e, source), JSON.stringify(e)).toContain(part)

  it('時間二選一；after_hours、at 的範圍', () => {
    bad(later({ life: '近況。' }), 'after_hours 與 at 要寫其中一個')
    bad(later({ after_hours: 2, at: { day_offset: 1, slot: 'noon' }, life: '近況。' }), 'after_hours 與 at 要寫其中一個')
    bad(later({ after_hours: 0, life: '近況。' }), 'after_hours 要是大於 0')
    bad(later({ after_hours: -3, life: '近況。' }), 'after_hours 要是大於 0')
    bad(later({ after_hours: Number.NaN, life: '近況。' }), 'after_hours 要是大於 0')
    bad(later({ at: { day_offset: -1, slot: 'noon' }, life: '近況。' }), 'day_offset')
    bad(later({ at: { day_offset: 1.5, slot: 'noon' }, life: '近況。' }), 'day_offset')
    bad(later({ at: { day_offset: 1, slot: 'midnight' }, life: '近況。' }), 'slot')
    bad(later({ at: { day_offset: 1, slot: 'noon', extra: 1 }, life: '近況。' }), 'at.extra')
  })

  it('欄位：npc、life、state、feed、event、tags、沒有後續、多餘的鍵', () => {
    bad(later({ npc: '', after_hours: 2, life: '近況。' }), 'npc')
    bad(later({ after_hours: 2, life: 'x'.repeat(201) }), 'life')
    bad(later({ after_hours: 2, state: { name: '外出', hours: 0 } }), 'state.hours')
    bad(later({ after_hours: 2, state: { name: 'x'.repeat(21), hours: 2 } }), 'state.name')
    bad(later({ after_hours: 2, feed: [{ who: 'npc_ann', as: 'nobody', text: '貼文。' }] }), 'feed[0].as')
    bad(later({ after_hours: 2, feed: [{ who: 'npc_ann', as: 'party', text: '貼文。', audience: { knows: 3 } }] }), 'audience.knows')
    bad(later({ after_hours: 2, feed: [{ who: 'npc_ann', as: 'party', text: '貼文。', audience: {} }] }), 'audience')
    bad(later({ after_hours: 2, feed: [{ who: 'npc_ann', as: 'party', text: '貼文。', bogus: 1 }] }), 'feed[0].bogus')
    bad(later({ after_hours: 2, event: { id: 'ev_nope', p: 1 } }), 'ev_nope')
    bad(later({ after_hours: 2, event: { id: 'ev_guilt', p: 2 } }), 'p')
    bad(later({ after_hours: 2, life: '近況。', tags: 'ntr' }), 'tags')
    bad(later({ after_hours: 2 }), '至少要寫一個')
    bad(later({ after_hours: 2, life: '近況。', bogus: 1 }), 'bogus')
    bad(later({ after_hours: 2, life: '近況。', requires: { kind: 'no_such_condition' } }), 'no_such_condition')
    bad(later({ after_hours: 2, life: '近況。', requires: 'oops' }), 'requires')
  })

  it('flags：story: 開頭的整筆擋下（later 不用來推進任務）；其他的鍵原樣收', () => {
    bad(later({ after_hours: 2, flags: ['story:lian_open'] }), 'story:')
    bad(later({ after_hours: 2, flags: { 'story:x': true } }), 'story:')
    bad(later({ after_hours: 2, flags: [] }), 'flags')
    bad(later({ after_hours: 2, flags: { a: { nested: 1 } } }), 'flags.a')
    expect(resolve(g0, [later({ after_hours: 2, flags: ['ntr_kuga_closed', 'nl:seen'] })]).errors).toEqual([])
  })

  it('repeat_days、effects：effects 只有帶 repeat_days 的可以寫，而且只收 affinity', () => {
    bad(later({ after_hours: 2, repeat_days: 0, life: '近況。' }), 'repeat_days')
    bad(later({ after_hours: 2, repeat_days: 2.5, life: '近況。' }), 'repeat_days')
    bad(later({ after_hours: 2, effects: [{ kind: 'affinity', key: 'npc_ann', amount: 2 }] }), 'repeat_days')
    bad(later({ after_hours: 2, repeat_days: 7, effects: [{ kind: 'cash', amount: 100 }] }), '只收 affinity')
    bad(later({ after_hours: 2, repeat_days: 7, effects: [{ kind: 'affinity', key: 'npc_ann', amount: 2 }, { kind: 'flag', key: 'x', value: true }] }), '只收 affinity')
    bad(later({ after_hours: 2, repeat_days: 7, effects: [{ kind: 'affinity', key: 'npc_nobody', amount: 2 }] }), 'npc_nobody')
    expect(resolve(g0, [later({ after_hours: 2, repeat_days: 7, effects: [{ kind: 'affinity', key: 'npc_ann', amount: 2 }] })]).errors).toEqual([])
  })

  it('feed：who、as、text、delay_hours、audience、adult、tags', () => {
    bad(feed({ who: '' }), 'who')
    bad(feed({ as: 'everyone' }), 'as')
    bad(feed({ text: '' }), 'text')
    bad(feed({ text: 'x'.repeat(301) }), 'text')
    bad(feed({ delay_hours: -1 }), 'delay_hours')
    bad(feed({ delay_hours: Number.POSITIVE_INFINITY }), 'delay_hours')
    bad(feed({ audience: { district: 5 } }), 'audience.district')
    bad(feed({ adult: 'yes' }), 'adult')
    bad(feed({ tags: [3] }), 'tags')
    bad(feed({ bogus: 1 }), 'bogus')
    expect(resolve(g0, [feed({ who: 'passerby', as: 'witness', delay_hours: 8, audience: { knows: 'npc_ann' } })]).errors).toEqual([])
  })

  it('AI 與玩家要的結果不能用 later、feed（整批驗證不過，夾值關著也一樣）', () => {
    const g = make()
    expect(g.k.effects.aiKinds()).not.toContain('later')
    expect(g.k.effects.aiKinds()).not.toContain('feed')
    for (const source of ['ai', 'player'] as const) {
      for (const e of [later({ after_hours: 2, life: '近況。' }), feed()]) {
        const r = g.k.effects.resolve([e, { kind: 'flag', key: 'ai:ok', value: true }], effectCtx(g.k, g.state, { source, clampAsked: false }))
        expect(r.errors.join('；'), `${source}/${String(e.kind)}`).toContain('不是 AI 與玩家要的結果可以用的效果')
        expect(r.changes).toEqual([])
      }
    }
  })

  it('規則表 later_rule：格式不對載入擋下、讀出來忽略壞欄位', () => {
    const c = baseContent()
    expect(c.event_scope).toBeDefined()
    const { game } = makeGame({ features: FULL(), strict: true, seed: 3 } as never)
    const errs = game.k.content.validate('later_rule', [{ id: 'default', passerby: [], feed_max: 0, knows_affinity: 500 }, { id: 'other' }])
    expect(errs.join('；')).toContain('passerby')
    expect(errs.join('；')).toContain('feed_max')
    expect(errs.join('；')).toContain('knows_affinity')
    expect(errs.join('；')).toContain('id 要是 default')
    expect(laterRules(game.k)).toEqual(DEFAULT_LATER_RULES)
    expect(DEFAULT_LATER_RULES).toMatchObject({ feed_max: 60, knows_affinity: 20 })
  })
})

// ===================================================================================================================
describe('生效：快轉、順序、回退、存讀', () => {
  const rowsAt = (g: G): void => {
    schedule(g, [later({ after_hours: 50, life: '第三則。' })])
    schedule(g, [later({ after_hours: 10, life: '第一則。' })])
    schedule(g, [later({ after_hours: 30, life: '第二則。', state: { name: '外出', hours: 100 } })])
  }

  it('快轉 3 天：每一筆生效一次、照時間的順序（同一個報告裡）；之後再走不重複', () => {
    const g = make()
    const t0 = now(g)
    rowsAt(g)
    expect(pendingLater(g.state).map((r) => r.seq)).toEqual([2, 3, 1])
    advance(g, 3 * DAY)
    expect(fires(g)).toHaveLength(1)
    expect(fires(g)[0]!.timeline.map((b) => b.text)).toEqual(['第一則。', '第二則。', '第三則。'])
    expect(newsOf(g.state, 'npc_ann').map((n) => [toMinutes(n.at), n.text])).toEqual([[t0 + 10 * HOUR, '第一則。'], [t0 + 30 * HOUR, '第二則。'], [t0 + 50 * HOUR, '第三則。']])
    expect(pendingLater(g.state)).toEqual([])
    // 外出的標記從那一筆的時間算（30 小時時開始、100 小時），現在是 72 小時：還在外出
    expect(stateOn(g.state, 'npc_ann', '外出')).toBe(true)
    advance(g, 3 * DAY)
    expect(fires(g)).toHaveLength(1)
    expect(texts(g, 'npc_ann')).toHaveLength(3)
  })

  it('回退一步回到生效之前；再走一次得到同樣的結果', () => {
    const g = make()
    rowsAt(g)
    advance(g, 3 * DAY)
    const after = JSON.stringify(g.state.ext)
    expect(g.undoSteps(1)).toBe(true)
    expect(fires(g)).toHaveLength(0)
    expect(pendingLater(g.state)).toHaveLength(3)
    expect(texts(g, 'npc_ann')).toEqual([])
    advance(g, 3 * DAY)
    expect(JSON.stringify(g.state.ext)).toBe(after)
  })

  it('存讀：排好的還沒生效的存進去讀出來一樣、到時間只生效一次；生效完的存讀之後不補第二次', () => {
    const g = make()
    rowsAt(g)
    advance(g, 20 * HOUR)
    expect(texts(g, 'npc_ann')).toEqual(['第一則。'])
    expect(g.load(g.save())).toBeNull()
    expect(pendingLater(g.state).map((r) => r.seq)).toEqual([3, 1])
    advance(g, 3 * DAY)
    expect(texts(g, 'npc_ann')).toEqual(['第一則。', '第二則。', '第三則。'])
    expect(g.load(g.save())).toBeNull()
    advance(g, 3 * DAY)
    expect(texts(g, 'npc_ann')).toHaveLength(3)
    expect(fires(g)).toHaveLength(2)
  })

  it('讀檔時已經到期但沒生效的（例如舊存檔）：下一次時間往前走時一次生效、只一次', () => {
    const g = make()
    const row = { seq: 4, at: now(g) - 5 * HOUR, npc: 'npc_ann', life: '早該發生的事。' }
    g.commit(draft([{ op: 'ext', key: 'later', value: { queue: [row], posts: [], seq: 4 } }], 'test.inject'))
    expect(texts(g, 'npc_ann')).toEqual([]) // 沒有時間往前走，不生效
    advance(g, 10)
    expect(texts(g, 'npc_ann')).toEqual(['早該發生的事。'])
    advance(g, DAY)
    expect(texts(g, 'npc_ann')).toHaveLength(1)
  })

  it('壞形狀的存檔當沒有：queue、posts 的壞筆略過，不丟錯', () => {
    const g = make()
    g.state.ext.later = { queue: [null, 3, { seq: 'x' }, { seq: 1, at: now(g) + 1, npc: 'npc_ann', life: '好的。', feed: 'oops', flags: 7, state: 'x' }], posts: ['x', { seq: 1 }], seq: 'nope' }
    expect(laterOf(g.state).queue).toHaveLength(1)
    expect(laterOf(g.state).posts).toEqual([])
    advance(g, 10)
    expect(texts(g, 'npc_ann')).toEqual(['好的。'])
    delete g.state.ext.later
    expect(laterOf(g.state)).toEqual({ queue: [], posts: [], seq: 0 })
    expect(() => feedView(g.k, g.state)).not.toThrow()
  })

  it('flags：陣列與 { 鍵: 值 } 都設成核心的旗標（鍵原樣）；不動計數器', () => {
    const g = make()
    schedule(g, [later({ after_hours: 1, flags: ['ntr_kuga_closed', 'nl:seen'] })])
    schedule(g, [later({ after_hours: 2, flags: { 'ntr_mood': 3, 'ntr_note': 'hi' } })])
    const counters = JSON.stringify(g.state.counters)
    advance(g, 3 * HOUR)
    expect(g.state.flags).toMatchObject({ ntr_kuga_closed: true, 'nl:seen': true, ntr_mood: 3, ntr_note: 'hi' })
    expect(JSON.stringify(g.state.counters)).toBe(counters)
  })

  it('每一筆的事件各用自己的序號擲 p：同一個種子兩次一樣；p: 0 永遠不長；p: 1 一定長（固定亂數：存檔種子＋那一筆的 seq）', () => {
    const ids = Array.from({ length: 16 }, (_, i) => `ev_${i}`)
    const run = (seed: number): string[] => {
      const g = make({ seed, content: (c) => { c.event = ids.map((id) => notice(id)) } })
      for (const id of ids) schedule(g, [later({ after_hours: 5, event: { id, p: 0.5 } })])
      advance(g, 6 * HOUR)
      return seededOf(g.state).map((x) => x.id)
    }
    const a = run(7)
    expect(run(7)).toEqual(a)
    expect(a.length).toBeGreaterThan(0)
    expect(a.length).toBeLessThan(ids.length) // 各自的序號各擲一次，不會全中或全不中
    const g = make()
    schedule(g, [later({ after_hours: 1, event: { id: 'ev_guilt', p: 0 } })])
    advance(g, 2 * HOUR)
    expect(seededOf(g.state)).toEqual([])
  })

  it('長出來的事件在它的觸發點下一次出現時放行（導演的 event_seed）', () => {
    const g = make()
    schedule(g, [later({ after_hours: 1, event: { id: 'ev_morning', p: 1 } })])
    advance(g, 2 * HOUR)
    expect(seededOf(g.state).map((x) => x.id)).toEqual(['ev_morning'])
    const rs = g.commit(draft([{ op: 'time', minutes: 5 }], 'test.walk', { triggers: [{ point: 'enter_block' }] }))
    expect(rs.some((r) => r.action === 'event.notice')).toBe(true)
    expect(seededOf(g.state)).toEqual([])
  })
})

// ===================================================================================================================
describe('repeat_days（W43）：每週一次、requires 不成立整串結束、effects 只收 affinity', () => {
  const weekly = (extra: Rec = {}): Rec => later({
    after_hours: 1, repeat_days: 7, requires: { flags: ['r_on'] }, life: '會員的週五。', effects: [{ kind: 'affinity', key: 'npc_ann', amount: 2 }], ...extra,
  })

  it('每週生效一次，每次 +2 親密度；一次快轉 3 週補三次（各用各的時間與序號）', () => {
    const g = make({ patch: { flags: { r_on: true } } })
    const a0 = meterOf(g.k, g.state, 'affinity', 'npc_ann')
    const t0 = now(g)
    schedule(g, [weekly()])
    advance(g, 22 * DAY) // 第 0、7、14、21 天的第 1 小時共四次
    expect(texts(g, 'npc_ann')).toHaveLength(4)
    expect(newsOf(g.state, 'npc_ann').map((n) => toMinutes(n.at))).toEqual([0, 7, 14, 21].map((d) => t0 + d * DAY + HOUR))
    expect(meterOf(g.k, g.state, 'affinity', 'npc_ann') - a0).toBe(8)
    expect(fires(g)).toHaveLength(1)
    // 下一筆排在第 28 天的第 1 小時，帶同樣的內容、新的序號
    const [next] = pendingLater(g.state)
    expect(next).toMatchObject({ at: t0 + 28 * DAY + HOUR, repeat_days: 7, life: '會員的週五。' })
    expect(next!.seq).toBeGreaterThan(1)
  })

  it('requires 不成立：整串結束，不排下一個；之後旗標再立起來也不會復活', () => {
    const g = make({ patch: { flags: { r_on: true } } })
    schedule(g, [weekly()])
    advance(g, 2 * HOUR)
    expect(texts(g, 'npc_ann')).toHaveLength(1)
    expect(pendingLater(g.state)).toHaveLength(1)
    setFlag(g, 'r_on', false)
    advance(g, 8 * DAY)
    expect(texts(g, 'npc_ann')).toHaveLength(1)
    expect(pendingLater(g.state)).toEqual([])
    setFlag(g, 'r_on', true)
    advance(g, 30 * DAY)
    expect(texts(g, 'npc_ann')).toHaveLength(1)
  })

  it('帶 cash 的 effects 被擋（整批驗證不過、什麼都沒排）；只有 affinity 收', () => {
    const g = make()
    const r = resolve(g, [weekly({ effects: [{ kind: 'cash', amount: 500 }] })])
    expect(r.errors.join('；')).toContain('只收 affinity')
    expect(r.changes).toEqual([])
    // 舊存檔或手改的存檔夾了別的效果：生效時只收 affinity，其餘略過
    g.commit(draft([{ op: 'ext', key: 'later', value: { queue: [{ seq: 1, at: now(g) + 60, npc: 'npc_ann', repeat_days: 7, life: '近況。', effects: [{ kind: 'cash', amount: 500 }, { kind: 'affinity', key: 'npc_ann', amount: 3 }] }], posts: [], seq: 1 } }], 'test.inject'))
    const cash = g.state.money.cash
    const a0 = meterOf(g.k, g.state, 'affinity', 'npc_ann')
    advance(g, 2 * HOUR)
    expect(g.state.money.cash).toBe(cash)
    expect(meterOf(g.k, g.state, 'affinity', 'npc_ann') - a0).toBe(3)
  })

  it('沒有 repeat_days 的記錄夾了 effects（手改的存檔）：生效時不收，later 不改親密度', () => {
    const g = make()
    g.commit(draft([{ op: 'ext', key: 'later', value: { queue: [{ seq: 1, at: now(g) + 60, npc: 'npc_ann', life: '近況。', effects: [{ kind: 'affinity', key: 'npc_ann', amount: 9 }] }], posts: [], seq: 1 } }], 'test.inject'))
    const a0 = meterOf(g.k, g.state, 'affinity', 'npc_ann')
    advance(g, 2 * HOUR)
    expect(texts(g, 'npc_ann')).toEqual(['近況。'])
    expect(meterOf(g.k, g.state, 'affinity', 'npc_ann')).toBe(a0)
  })

  it('一次生效的筆數有上限（MAX_FIRES）：重複的 later 不會讓一次快轉卡死', () => {
    const g = make()
    schedule(g, [later({ after_hours: 1, repeat_days: 1, life: '每天。' })])
    advance(g, 1200 * DAY) // 1200 次，超過 1000 的上限
    expect(texts(g, 'npc_ann').length).toBeLessThanOrEqual(6) // 近況每人最多 6 則
    expect(pendingLater(g.state)).toHaveLength(1) // 剩下的留到下一次
    advance(g, 1)
    expect(pendingLater(g.state)).toHaveLength(1)
  })
})

// ===================================================================================================================
describe('和導演同一個 time.passed（已知的接縫問題，要 cpp-architect 或導演那一張處理）', () => {
  // later（順序 18）和導演（順序 20）在同一個 time.passed 裡各自從「同一份舊狀態」算出報告草稿：導演的草稿整份寫 state.ext.director，
  // 會把 later 剛用 event_seed 記進去的 seeded 蓋掉。只有在同一次時間往前走、導演剛好也有東西要寫（每天 08:00 放行了一件事）時才會發生。
  // 修法在導演（seeded 的新增與移除做成專用的變更，apply 時讀現況合併；或整份寫入保留現況的 seeded），later 這邊沒有辦法繞過。
  // 已修好（M6-director-seams 接縫：seeded 只經由導演專用的變更 director.seed／unseed／save 改，見 dev/work/M6-later.md 末節）。
  it('later 長出來的事件，在同一個 time.passed 導演也寫了自己的 ext 時不會被蓋掉', () => {
    const g = make({ patch: { time: { day: 3, hour: 6, minute: 0 } }, content: (c) => {
      c.event_scope = [scope('rare'), scope('dly', { triggers: { daily: 1 } })]
      c.event = [notice('ev_guilt'), notice('ev_daily', { scope: 'dly', triggers: ['daily'] })]
    } })
    schedule(g, [later({ after_hours: 1, event: { id: 'ev_guilt', p: 1 } })])
    advance(g, 5 * HOUR) // 跨過 08:00：導演的 daily 放行 ev_daily，同一個 time.passed 裡 later 也生效
    expect(g.state.reports.some((r) => r.action === 'event.notice')).toBe(true)
    expect(seededOf(g.state).map((x) => x.id)).toEqual(['ev_guilt'])
  })
})

// ===================================================================================================================
describe('動態牆：回答 social.feed（W39、W40）', () => {
  it('時間沒到不出現；到了出現；只讀（feedView 前後狀態逐位元組相同）', () => {
    const g = make()
    schedule(g, [feed({ delay_hours: 3 })])
    expect(feedTexts(g)).toEqual([])
    advance(g, 2 * HOUR)
    expect(feedTexts(g)).toEqual([])
    advance(g, 1 * HOUR)
    expect(feedTexts(g)).toEqual(['今晚的酒，比我想的好喝。'])
    const before = JSON.stringify(g.state)
    feedView(g.k, g.state)
    feedView(g.k, g.state)
    expect(JSON.stringify(g.state)).toBe(before)
    // 沒有 delay_hours：現在就出現
    schedule(g, [feed({ who: 'npc_bob', text: '馬上到。' })])
    expect(feedTexts(g)).toContain('馬上到。')
  })

  it('knows：主角對他的親密度到門檻（20）或他在名冊上才看得到', () => {
    members.clear()
    const g = make()
    schedule(g, [feed({ who: 'passerby', as: 'witness', text: '看到一個熟面孔。', audience: { knows: 'npc_ann' } })])
    expect(feedTexts(g)).toEqual([])
    g.commit(draft(resolve(g, [{ kind: 'affinity', key: 'npc_ann', amount: 19 }]).changes))
    expect(feedTexts(g)).toEqual([])
    g.commit(draft(resolve(g, [{ kind: 'affinity', key: 'npc_ann', amount: 1 }]).changes))
    expect(feedTexts(g).length).toBe(1)
    // 名冊上的人：親密度不夠也看得到
    const h = make()
    schedule(h, [feed({ who: 'passerby', as: 'witness', text: '看到一個熟面孔。', audience: { knows: 'npc_bob' } })])
    expect(feedTexts(h)).toEqual([])
    members.add('npc_bob')
    expect(feedTexts(h).length).toBe(1)
    members.clear()
    // 門檻看規則表
    const r = make({ content: (c) => { c.later_rule = [{ id: 'default', knows_affinity: 5 }] } })
    schedule(r, [feed({ who: 'passerby', as: 'witness', text: '看到一個熟面孔。', audience: { knows: 'npc_ann' } })])
    r.commit(draft(resolve(r, [{ kind: 'affinity', key: 'npc_ann', amount: 5 }]).changes))
    expect(feedTexts(r).length).toBe(1)
  })

  it('district：主角現在在那一區才看得到', () => {
    const g = make()
    schedule(g, [feed({ text: '甲區的事。', audience: { district: 'd_a' } }), feed({ text: '乙區的事。', audience: { district: 'd_b' } })])
    expect(feedTexts(g)).toEqual(['甲區的事。'])
    g.commit(draft([{ op: 'location', to: { district: 'd_b' } } as Change]))
    expect(feedTexts(g)).toEqual(['乙區的事。'])
  })

  it('路人（passerby）：名字從 later_rule.passerby 抽，排的那一刻就固定（存讀、重算都一樣）；沒有角色 id', () => {
    const g = make({ content: (c) => { c.later_rule = [{ id: 'default', passerby: ['阿甲', '阿乙', '阿丙'] }] } })
    schedule(g, [feed({ who: 'passerby', as: 'witness', text: '拍到一角。' })])
    const [post] = feedView(g.k, g.state)
    expect(post!.who).toBeUndefined()
    expect(post!.source).toBe('witness')
    expect(post!.text).toMatch(/^(阿甲|阿乙|阿丙)：拍到一角。$/)
    const name = allPosts(g.state)[0]!.name
    expect(['阿甲', '阿乙', '阿丙']).toContain(name)
    advance(g, 5 * HOUR)
    expect(g.load(g.save())).toBeNull()
    expect(feedView(g.k, g.state)[0]!.text).toBe(`${name}：拍到一角。`)
    // 同一個種子、同一個序號：同一個名字
    const h = make({ content: (c) => { c.later_rule = [{ id: 'default', passerby: ['阿甲', '阿乙', '阿丙'] }] } })
    schedule(h, [feed({ who: 'passerby', as: 'witness', text: '拍到一角。' })])
    expect(allPosts(h.state)[0]!.name).toBe(name)
    // 預設的名字表
    const d = make()
    schedule(d, [feed({ who: 'passerby', as: 'witness', text: '拍到一角。' })])
    expect(DEFAULT_LATER_RULES.passerby).toContain(allPosts(d.state)[0]!.name)
  })

  it('內容篩選：標籤被關掉的貼文不出現（顯示的那一刻也看）；成人的貼文只留氛圍那一句', () => {
    const g = make()
    schedule(g, [feed({ text: '一般的。' }), feed({ text: '帶標籤的。', tags: ['ntr'] }), feed({ text: '成人的細節。', adult: true })])
    expect(feedTexts(g)).toContain('一般的。')
    expect(feedTexts(g)).toContain('帶標籤的。')
    const adult = feedView(g.k, g.state).find((p) => p.adult)!
    expect(adult.text).not.toContain('細節')
    // 之後把標籤關掉
    g.state.rules = { ...g.state.rules, contentOff: ['ntr'] }
    expect(feedTexts(g)).not.toContain('帶標籤的。')
    expect(feedTexts(g)).toContain('一般的。')
    // 寫的那一刻就被擋下：不排
    const r = resolve(g, [feed({ text: '帶標籤的。', tags: ['ntr'] })])
    expect(r.errors).toEqual([])
    expect(r.changes).toEqual([])
  })

  it('later 帶的被關掉的標籤：生效時 life 與 feed 不寫、不發；state、flags 照常', () => {
    const g = make({ rules: { contentOff: ['ntr'] } })
    schedule(g, [later({ after_hours: 1, tags: ['ntr'], life: '不該寫。', feed: [{ who: 'npc_ann', as: 'party', text: '不該發。' }], state: { name: '外出', hours: 5 }, flags: ['ntr_flag'] })])
    advance(g, 2 * HOUR)
    expect(texts(g, 'npc_ann')).toEqual([])
    expect(allPosts(g.state)).toEqual([])
    expect(stateOn(g.state, 'npc_ann', '外出')).toBe(true)
    expect(g.state.flags.ntr_flag).toBe(true)
    expect(fires(g)[0]!.outcome.result).toBe('fired')
  })

  it('存檔裡最多留 feed_max 則：超過丟最舊的（出現時間最早的）', () => {
    const g = make({ content: (c) => { c.later_rule = [{ id: 'default', feed_max: 3 }] } })
    for (const [i, delay] of [5, 1, 4, 2, 3].entries()) schedule(g, [feed({ text: `第${i + 1}則`, delay_hours: delay })])
    expect(allPosts(g.state).map((p) => p.text).sort()).toEqual(['第1則', '第3則', '第5則'])
    expect(laterOf(g.state).posts).toHaveLength(3)
    expect(allPosts(g.state).map((p) => p.at - now(g))).toEqual([5, 4, 3].map((h) => h * HOUR))
  })

  it('貼文的字：$district、$block 在排的那一刻換成主角所在地的名字（暫定）', () => {
    const g = make()
    schedule(g, [feed({ text: '在$district的$block看到一個熟面孔。' }), feed({ text: '在$nowhere看到。' })])
    expect(feedTexts(g)).toContain('在甲區的彈殼酒吧看到一個熟面孔。')
    expect(feedTexts(g)).toContain('在$nowhere看到。')
  })

  it('AI 的文字槽 feed_text 照 social 的做法改寫 later 的貼文（貼文 id 是 later:p<序號>）；成人的不改', () => {
    const g = make()
    schedule(g, [feed({ text: '今晚的酒。' }), feed({ text: '成人的細節。', adult: true })])
    const posts = feedView(g.k, g.state)
    const plain = posts.find((p) => !p.adult)!
    expect(plain.id).toMatch(/^later:p\d+$/)
    const slot = g.k.texts.get('feed_text')!
    expect(slot.owner).toBe('social') // 文字槽是 social 宣告的，later 不重複宣告
    const input = slot.input(g.state, plain.id)
    expect(input).not.toBeNull()
    expect(JSON.stringify(input)).toContain('今晚的酒。')
    expect(JSON.stringify(input)).toContain('安')
    expect(slot.input(g.state, posts.find((p) => p.adult)!.id)).toBeNull()
  })
})

// ===================================================================================================================
describe('拿掉一個功能照樣跑', () => {
  // 沒有 npcs 就沒有 npc 這些內容種類
  const noNpcs = (c: Content): void => { for (const kind of ['npc', 'name_pool', 'npc_gen', 'npc_life_rule']) delete c[kind] }
  it('拿掉 npcs：life、state 略過（沒有近況可寫），其餘照常；人的檢查查不了就當在', () => {
    const g = make({ features: [STUBS, HOSTILITY, socialFeature, directorFeature, laterFeature], content: noNpcs })
    schedule(g, [later({ after_hours: 1, npc: 'npc_ann', life: '略過。', state: { name: '外出', hours: 5 }, flags: ['seen'], feed: [{ who: 'npc_ann', as: 'party', text: '貼文。' }], event: { id: 'ev_guilt', p: 1 } })])
    advance(g, 2 * HOUR)
    expect(g.state.flags.seen).toBe(true)
    expect(feedTexts(g)).toEqual(['貼文。'])
    expect(seededOf(g.state).map((x) => x.id)).toEqual(['ev_guilt'])
    expect(fires(g)).toHaveLength(1)
  })

  it('拿掉 director：event 欄位載入就擋不到事件（沒有人註冊 event_seed）也不丟錯；其餘照常', () => {
    const g = make({ features: [STUBS, HOSTILITY, npcsFeature, socialFeature, laterFeature], content: (c) => { delete c.event_scope; delete c.event } })
    schedule(g, [later({ after_hours: 1, life: '近況。', event: { id: 'ev_whatever', p: 1 } })])
    advance(g, 2 * HOUR)
    expect(texts(g, 'npc_ann')).toEqual(['近況。'])
  })

  it('拿掉 social：貼文照樣排、沒人讀（存檔裡有）', () => {
    const g = make({ features: [STUBS, HOSTILITY, npcsFeature, directorFeature, laterFeature] })
    schedule(g, [feed({ delay_hours: 1 })])
    advance(g, 2 * HOUR)
    expect(allPosts(g.state)).toHaveLength(1)
  })

  it('只有 later（連 npcs 都沒有的最小局）：效果登記、排程與生效不丟錯', () => {
    const g = make({ features: [STUBS, laterFeature], content: (c) => { noNpcs(c); delete c.event_scope; delete c.event } })
    schedule(g, [later({ after_hours: 1, flags: ['x'] }), feed({ delay_hours: 1 })])
    advance(g, 2 * HOUR)
    expect(g.state.flags.x).toBe(true)
    expect(allPosts(g.state)).toHaveLength(1)
  })

  it('沒有 later：沒有 later、feed 兩個效果（導演、日子照舊略過）', () => {
    const g = make({ features: [STUBS, HOSTILITY, npcsFeature, directorFeature] })
    expect(g.k.effects.has('later')).toBe(false)
    expect(g.k.effects.has('feed')).toBe(false)
    advance(g, DAY)
    expect(fires(g)).toEqual([])
  })
})

// ===================================================================================================================
describe('隊列上限與純函式', () => {
  it('隊列滿了（LATER_MAX_QUEUE）：新的整筆不排、留一行，其餘照常', () => {
    const g = make()
    const queue = Array.from({ length: LATER_MAX_QUEUE }, (_, i) => ({ seq: i + 1, at: now(g) + 100000 + i, npc: 'npc_ann', life: '近況。' }))
    g.commit(draft([{ op: 'ext', key: 'later', value: { queue, posts: [], seq: LATER_MAX_QUEUE } }], 'test.inject'))
    const r = resolve(g, [later({ after_hours: 1, life: '多的。' })])
    expect(r.errors).toEqual([])
    expect(r.changes).toEqual([])
    expect(r.clamps[0]!.notice).toContain(String(LATER_MAX_QUEUE))
  })

  it('fireDraft 是純函式：沒到時間是 null；有的只回草稿、不改狀態', () => {
    const g = make()
    schedule(g, [later({ after_hours: 2, life: '近況。' })])
    const before = JSON.stringify(g.state)
    expect(fireDraft(g.k, g.state, { day: 3, hour: 11, minute: 0 })).toBeNull()
    const d = fireDraft(g.k, g.state, { day: 3, hour: 13, minute: 0 })
    expect(d?.action).toBe('later.fire')
    expect(JSON.stringify(g.state)).toBe(before)
  })

  it('排的記錄的 seq 只增不減：重複與新排的都往後排', () => {
    const g = make()
    schedule(g, [later({ after_hours: 1, life: 'a。' })])
    schedule(g, [later({ after_hours: 1, life: 'b。' })])
    advance(g, 2 * HOUR)
    schedule(g, [later({ after_hours: 1, life: 'c。' })])
    expect(pendingLater(g.state).map((r) => r.seq)).toEqual([3])
    expect(laterOf(g.state).seq).toBe(3)
  })
})
