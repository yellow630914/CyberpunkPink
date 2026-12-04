// 驗收測試：dev/work/M7-event-effects.md（cpp-feature）。EVENTS 第 3 節的表裡還沒有人註冊的事件效果與條件：
// 鄰里（量表 neighborhood，帶出同名的效果與條件；「鄰里不差」）、病歷外流（record_leak）、一則傳聞（rumor，暫定佔位）、搜家沒收違禁品（home_seize）、事件開出委託（start_commission）。
// 規格：EVENTS 2.2、2.4、4.6 節與第 3 節的表；DISTRICTS 第 3 節；dev/adr/0025；不變式 1512～1516。
// 用假世界（makeWorldGame／makeCityGame）加測試自帶的一件違禁品；不載資料的區域狀態。
// 做完搬到 engine/tests/features/M7-event-effects.test.ts（import 的相對路徑不變）。

import { describe, expect, it } from 'vitest'
import type { Condition, ContentPack, Effect, ReportDraft } from '../../src'
import { effectCtx, meterOf, toMinutes } from '../../src'
import { board, readFixer } from '../../src/features/fixer'
import { HIDDEN, readHome } from '../../src/features/home'
import { neighborhoodBand } from '../../src/features/home'
import { arrive } from '../../src/features/world'
import { FIXER, makeCityGame, makeWorldGame, passTime } from '../../src/testkit'

type G = ReturnType<typeof makeWorldGame>['game']
const CONTRA: ContentPack = {
  id: 'ee_items',
  content: { item: [{ id: 'i_ee_contra', name: '違禁的晶片', desc: '一片違禁的晶片。', category: 'misc', grade: 1, size: 1, legal: 'banned', price: 100 }] as never },
}
const resolve = (g: G, effects: Effect[], source: 'builtin' | 'ai' = 'builtin') => {
  const ctx = effectCtx(g.k, g.state, { source })
  const errors = g.k.effects.validate(effects, ctx)
  if (errors.length > 0) return { errors, changes: [], lines: [] as string[], clamps: [] as Array<{ notice?: string }>, effects: [] }
  return g.k.effects.resolve(effects, ctx)
}
const apply = (g: G, effects: Effect[], source: 'builtin' | 'ai' = 'builtin') => {
  const res = resolve(g, effects, source)
  expect(res.errors).toEqual([])
  g.commit({ kind: 'system', action: 'test.effect', location: {}, party: [], timeline: [], changes: res.changes, outcome: { result: 'ok', summary: '效果。' } } as ReportDraft)
  return res
}
const test = (g: G, c: Condition): boolean => g.k.conditions.test(c, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })

describe('M7-event-effects：鄰里（1512）', () => {
  it('量表 neighborhood：不分對象、−20～20、起始 0；效果加減、內建照寫的、夾在範圍裡', () => {
    const { game: g } = makeWorldGame()
    expect(g.k.meters.has('neighborhood')).toBe(true)
    expect(meterOf(g.k, g.state, 'neighborhood')).toBe(0)
    apply(g, [{ kind: 'neighborhood', amount: 3 }])
    expect(meterOf(g.k, g.state, 'neighborhood')).toBe(3)
    apply(g, [{ kind: 'neighborhood', amount: -30 }])
    expect(meterOf(g.k, g.state, 'neighborhood')).toBe(-20)
  })

  it('AI 一件事最多 ±3', () => {
    const { game: g } = makeWorldGame()
    apply(g, [{ kind: 'neighborhood', amount: 5 }], 'ai')
    expect(meterOf(g.k, g.state, 'neighborhood')).toBe(3)
  })

  it('「鄰里不差」＝ { kind: neighborhood, min: -4 }：−4 以上成立、−5 不成立', () => {
    const { game: g } = makeWorldGame()
    const notBad: Condition = { kind: 'neighborhood', min: -4 }
    expect(test(g, notBad)).toBe(true)
    apply(g, [{ kind: 'neighborhood', amount: -4 }])
    expect(test(g, notBad)).toBe(true)
    apply(g, [{ kind: 'neighborhood', amount: -1 }])
    expect(test(g, notBad)).toBe(false)
  })

  it('分段：−5 以下差、5 以上好、其餘普通', () => {
    expect(neighborhoodBand(-5)).toBe('bad')
    expect(neighborhoodBand(-4)).toBe('ok')
    expect(neighborhoodBand(4)).toBe('ok')
    expect(neighborhoodBand(5)).toBe('good')
  })
})

describe('M7-event-effects：病歷外流（1513）', () => {
  it('效果 record_leak { faction }：設旗標 record_leak:<勢力>；條件 record_leak 看它；AI 也能用', () => {
    const { game: g } = makeWorldGame()
    expect(test(g, { kind: 'record_leak', faction: 'f_corp' })).toBe(false)
    const res = apply(g, [{ kind: 'record_leak', faction: 'f_corp' }], 'ai')
    expect(g.state.flags['record_leak:f_corp']).toBe(true)
    expect(test(g, { kind: 'record_leak', faction: 'f_corp' })).toBe(true)
    expect(test(g, { kind: 'record_leak', faction: 'f_gang' })).toBe(false)
    expect(res.lines.join('')).toContain('緋櫻')
  })

  it('勢力查不到、沒寫勢力：格式擋下', () => {
    const { game: g } = makeWorldGame()
    expect(resolve(g, [{ kind: 'record_leak', faction: 'nobody' }]).errors.length).toBeGreaterThan(0)
    expect(resolve(g, [{ kind: 'record_leak' }]).errors.length).toBeGreaterThan(0)
  })
})

describe('M7-event-effects：一則傳聞（1514，暫定佔位）', () => {
  it('效果 rumor：計數器 rumor:heard +1、報告一行「聽到一則傳聞：<text>」；沒寫 text 是「聽到一則傳聞。」', () => {
    const { game: g } = makeWorldGame()
    const a = apply(g, [{ kind: 'rumor', text: '樓上的人說閘門那邊最近有人在收過路費。' }], 'ai')
    expect(g.state.counters['rumor:heard']).toBe(1)
    expect(a.lines).toContain('聽到一則傳聞：樓上的人說閘門那邊最近有人在收過路費。')
    const b = apply(g, [{ kind: 'rumor' }])
    expect(g.state.counters['rumor:heard']).toBe(2)
    expect(b.lines).toContain('聽到一則傳聞。')
  })

  it('text 最多 80 字、district 要查得到', () => {
    const { game: g } = makeWorldGame()
    expect(resolve(g, [{ kind: 'rumor', text: '長'.repeat(81) }]).errors.length).toBeGreaterThan(0)
    expect(resolve(g, [{ kind: 'rumor', district: 'nowhere' }]).errors.length).toBeGreaterThan(0)
    expect(resolve(g, [{ kind: 'rumor', district: 'tw_hive' }]).errors).toEqual([])
  })
})

describe('M7-event-effects：搜家沒收違禁品（1515）', () => {
  const stocked = () => {
    const { game: g } = makeCityGame({ content: [CONTRA] })
    const h = readHome(g.state)
    const b = h.bases[h.main!]!
    b.stash.b_test = [{ id: 'i_ee_contra', qty: 2 }, { id: 'i_tw_pistol', qty: 1 }]
    b.stash[HIDDEN] = [{ id: 'i_ee_contra', qty: 1 }]
    g.state.ext.home = JSON.parse(JSON.stringify(h))
    return g
  }
  const mainOf = (g: G) => { const h = readHome(g.state); return h.bases[h.main!]! }

  it('拿走主角住處箱子裡違禁的整種；合法的、暗格裡的不動；報告一行寫沒收了什麼', () => {
    const g = stocked()
    const res = apply(g, [{ kind: 'home_seize' }])
    expect(mainOf(g).stash.b_test).toEqual([{ id: 'i_tw_pistol', qty: 1 }])
    expect(mainOf(g).stash[HIDDEN]).toEqual([{ id: 'i_ee_contra', qty: 1 }])
    expect(res.lines.join('')).toContain('沒收')
    expect(res.lines.join('')).toContain('違禁的晶片')
  })

  it('legal 可以指定（register、permit……）；沒有東西可拿時照樣成立、句子寫沒找到', () => {
    const g = stocked()
    const res = apply(g, [{ kind: 'home_seize', legal: ['register'] }])
    expect(mainOf(g).stash.b_test).toHaveLength(2)
    expect(res.lines.join('')).toContain('沒有找到')
  })

  it('只有內建的能用（AI 不能）；沒有家整筆拿掉並提醒', () => {
    const g = stocked()
    expect(resolve(g, [{ kind: 'home_seize' }], 'ai').errors.length).toBeGreaterThan(0)
    const { game: h } = makeCityGame({ content: [CONTRA], noHome: true })
    const res = resolve(h, [{ kind: 'home_seize' }])
    expect(res.errors).toEqual([])
    expect(res.changes).toEqual([])
    expect(res.clamps.map((c) => c.notice).join('')).toContain('沒有家')
  })
})

describe('M7-event-effects：事件開出委託（1516）', () => {
  const atMarket = () => {
    const { game: g } = makeWorldGame({ seed: 6, patch: { time: { day: 3, hour: 10, minute: 0 } } })
    g.commit(arrive(g.k, g.state, 'tw_market', 'E1'))
    return g
  }

  it('沒寫中間人：主角所在那一區的中間人；生成一件委託放進他的「指名的委託」，板子上排第一', () => {
    const g = atMarket()
    const before = board(g.k, g.state, FIXER).offers.map((o) => o.id)
    const res = apply(g, [{ kind: 'start_commission', why: '老周說有個急件。' }])
    const pushed = readFixer(g.state).pushed ?? []
    expect(pushed).toHaveLength(1)
    expect(pushed[0]).toMatchObject({ fixer: FIXER, until: toMinutes(g.state.time) + 7 * 24 * 60 })
    const rows = board(g.k, g.state, FIXER).offers
    expect(rows[0]!.id).toBe(pushed[0]!.offer.id)
    expect(before).not.toContain(rows[0]!.id)
    expect(res.lines.join('')).toContain('市場的中間人')
  })

  it('同一份存檔同一刻：結果一樣', () => {
    const a = atMarket()
    const b = atMarket()
    apply(a, [{ kind: 'start_commission' }])
    apply(b, [{ kind: 'start_commission' }])
    expect(readFixer(a.state).pushed).toEqual(readFixer(b.state).pushed)
  })

  it('七天後從板子上消失', () => {
    const g = atMarket()
    apply(g, [{ kind: 'start_commission' }])
    const id = readFixer(g.state).pushed![0]!.offer.id
    passTime(g as never, 7 * 24 * 60 + 1)
    expect(board(g.k, g.state, FIXER).offers.map((o) => o.id)).not.toContain(id)
  })

  it('type 要是那位中間人做的類型；中間人查不到擋下；只有內建的能用', () => {
    const g = atMarket()
    expect(resolve(g, [{ kind: 'start_commission', fixer: FIXER, type: 't_tw_hit' }]).errors).toEqual([])
    expect(resolve(g, [{ kind: 'start_commission', fixer: FIXER, type: 'nope' }]).errors.length).toBeGreaterThan(0)
    expect(resolve(g, [{ kind: 'start_commission', fixer: 'nobody' }]).errors.length).toBeGreaterThan(0)
    expect(resolve(g, [{ kind: 'start_commission' }], 'ai').errors.length).toBeGreaterThan(0)
  })

  it('這一區沒有中間人（主角在鏽帶）：整筆拿掉並提醒', () => {
    const { game: g } = makeWorldGame()
    g.commit(arrive(g.k, g.state, 'tw_yard', 'E1'))
    const res = resolve(g, [{ kind: 'start_commission' }])
    expect(res.errors).toEqual([])
    expect(res.changes).toEqual([])
    expect(res.clamps.map((c) => c.notice).join('')).toContain('中間人')
  })
})
