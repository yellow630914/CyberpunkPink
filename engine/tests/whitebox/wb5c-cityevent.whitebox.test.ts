// 白箱第 5c 批（W5c-1～W5c-5）：features/cityevent 沒走到的分支（格式檢查、條件與效果的錯誤路徑與描述、讀存檔時大事不見了、不預告當天就開始、
// 區域狀態寫在大事的 districts、規則不准的題材、回退的報告、資料檢查的警告）。
// 不變式：見 dev/work/whitebox-5c.md「新不變式（4185～4232）」。範圍：dev/work/whitebox-plan.md 第 5 批「其餘」；起點 dev/reports/whitebox/coverage-0.md。
// 規格：dev/work/0cs-1-city-events.md（「二、格式」「推進」「介面（0cs 第 0 波定）」）；LIFE 8.2；DATA 14.5。內容一律是測試自帶的假資料。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Effect, Report } from '../../src'
import type { Feature, Kernel } from '../../src'
import { createKernel, districtStates, readyFeatures } from '../../src'
import type { Game } from '../../src/shell/game'
import { cityEventsView, cityeventFeature, readCityEvents } from '../../src/features/cityevent'
import { eventProblems, eventRefsOf, rollDays } from '../../src/features/cityevent/model'
import { CITY_PC, makeWorldGame, passTime } from '../../src/testkit'

type Rec = Record<string, unknown>

const FEST = { id: 'cs_fest', name: '測試的祭典', text: '街上在辦祭典。', days: [1, 14], weight: 0 }
const PARADE = {
  id: 'cs_parade', name: '測試遊行', text: '整條街在遊行。', announce_days: 3, days: 2, districts: ['tw_hive'],
  states: [{ state: 'cs_fest', district: 'tw_hive' }], start: { when: { kind: 'flag', key: 'cs_go' } }, cooldown_days: 10,
}
/** 不預告（announce_days 0）、區域狀態沒寫 district（套到大事的每一區） */
const RUSH = { id: 'cs_rush', name: '突發', text: '說來就來。', announce_days: 0, days: 2, districts: ['tw_hive', 'tw_rust'], states: [{ state: 'cs_fest' }], start: { when: { kind: 'flag', key: 'cs_rush_go' } } }
/** 題材標籤：規則關掉就不開 */
const TAGGED = { id: 'cs_tagged', name: '有題材的', text: '有題材。', announce_days: 1, days: 1, tags: ['wb5c_theme'], start: { when: { kind: 'flag', key: 'cs_tag_go' } } }

const pack = (events: Rec[], more: Rec = {}): ContentPack => ({ id: 'cs_events', content: { district_state: [FEST], city_event: events, ...more } } as unknown as ContentPack)
const world = (events: Rec[] = [PARADE], more: Rec = {}): Game => makeWorldGame({ pc: CITY_PC as never, content: [pack(events, more)] }).game
const commit = (g: Game, changes: Change[], action = 'test.setup'): Report[] =>
  g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試用的提交。' } })
const flag = (g: Game, key: string): void => { commit(g, [{ op: 'flag', key, value: true } as Change]) }
const resolve = (g: Game, list: Effect[]) => g.k.effects.resolve(list, { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
function toDay(g: Game, day: number): void {
  while (g.state.time.day < day) passTime(g, 1440)
}
const actions = (g: Game): string[] => g.state.reports.map((r) => r.action ?? '')

const OK = { name: '大事', text: '一句。', days: 2 }

// ===================================================================================================================

describe('W5c-1 city_event 的格式錯誤一條一個原因（0cs-1「二、格式」；DATA 14.5）', () => {
  it('合格的最小一筆沒有問題；名字、文字、notice 不是文字都擋', () => {
    expect(eventProblems(OK)).toEqual([])
    expect(eventProblems({ ...OK, name: ' ', text: 3 })).toEqual(['name 要是一段文字（玩家看得到的名字）', 'text 要是一段文字（大事進行中顯示的一兩句）'])
    expect(eventProblems({ ...OK, notice: '' })).toEqual(['notice 要是一段文字（預告的句子；可以用 {name}、{days}）'])
  })

  it('days：範圍要兩個 1～14 的整數、最少不能大於最多；單一個要 1～14', () => {
    expect(eventProblems({ ...OK, days: [1, 2, 3] })[0]).toMatch(/days 寫範圍時要是 \[最少, 最多\]/)
    expect(eventProblems({ ...OK, days: [0, 3] })[0]).toMatch(/days 寫範圍時/)
    expect(eventProblems({ ...OK, days: [4, 2] })).toEqual(['days 的最少不能大於最多'])
    expect(eventProblems({ ...OK, days: 15 })[0]).toMatch(/days 要是 1～14 的整數，或 \[最少, 最多\]/)
    expect(eventProblems({ ...OK, days: 1.5 })[0]).toMatch(/days 要是 1～14/)
  })

  it('districts 要是非空的文字陣列；states 的每一列（不是物件、多的欄位、state、district、vars、沒寫 district 又沒有 districts）', () => {
    expect(eventProblems({ ...OK, districts: [] })[0]).toMatch(/districts 要是區的 id 的陣列/)
    expect(eventProblems({ ...OK, states: 'x' })).toEqual(['states 要是 [{ state, district?, vars? }]'])
    const p = eventProblems({ ...OK, districts: ['d'], states: ['x', { state: '', district: 3, vars: { a: 1 }, odd: 1 }] })
    expect(p).toEqual([
      'states[0] 要是 { state, district?, vars? }',
      'states[1].odd：沒有這個欄位',
      'states[1].state 要是區域狀態的 id',
      'states[1].district 要是區的 id',
      'states[1].vars 要是 { 變數: 選項 id }',
    ])
    expect(eventProblems({ ...OK, states: [{ state: 's' }] })[0]).toMatch(/states\[0\] 沒寫 district，大事要有 districts/)
  })

  it('start：不是物件、多的欄位、when 不是條件、chance 0 或大於 1、every_days、first_day、cooldown_days 超出範圍', () => {
    expect(eventProblems({ ...OK, start: 3 })[0]).toMatch(/^start 要是 \{ when\?/)
    expect(eventProblems({ ...OK, start: { odd: 1, when: 'flag', chance: 0, every_days: 0, first_day: 0, cooldown_days: -1 } })).toEqual([
      'start.odd：沒有這個欄位',
      'start.when 要是條件（{ kind, … }）',
      'start.chance 要是大於 0、最多 1 的數字',
      'start.every_days 要是 1～3650 的整數',
      'start.first_day 要是 1 以上的整數',
      'start.cooldown_days 要是 0～3650 的整數',
    ])
    expect(eventProblems({ ...OK, start: { chance: 1.2 } })).toEqual(['start.chance 要是大於 0、最多 1 的數字'])
    expect(eventProblems({ ...OK, start: { chance: 1, every_days: 3650, first_day: 1, cooldown_days: 0 } })).toEqual([])
  })

  it('cooldown_days、soon_flags、opinion_card、tags 的型別', () => {
    expect(eventProblems({ ...OK, cooldown_days: 3651, soon_flags: [''], opinion_card: 5, tags: 'x' })).toEqual([
      'cooldown_days 要是 0～3650 的整數',
      'soon_flags 要是旗標的陣列（預告期間多立的旗標）',
      'opinion_card 要是城市事件卡（city_card）的 id',
      'tags 要是題材標籤 id 的陣列',
    ])
  })

  it('eventRefsOf：all、any、not 任何深度裡的 event（一個或陣列）；不是物件、of 不是陣列的略過', () => {
    expect(eventRefsOf('x')).toEqual([])
    expect(eventRefsOf({ kind: 'all', of: 'x' })).toEqual([])
    expect(eventRefsOf({ kind: 'any', of: [{ kind: 'not', of: { kind: 'city_event', event: ['a', '', 'b'] } }, { kind: 'city_event', event: 'c' }] })).toEqual(['a', 'b', 'c'])
  })

  it('rollDays：固定天數直接回；範圍落在兩端之間且同樣輸入同樣結果', () => {
    expect(rollDays(1, { ...OK, id: 'x' } as never, 3)).toBe(2)
    const e = { ...OK, id: 'x', days: [2, 4] } as never
    for (let d = 1; d < 30; d++) {
      const n = rollDays(7, e, d)
      expect(n).toBeGreaterThanOrEqual(2)
      expect(n).toBeLessThanOrEqual(4)
      expect(rollDays(7, e, d)).toBe(n)
    }
  })
})

describe('W5c-2 條件與效果 city_event 的錯誤路徑與描述（0cs-1「介面」第 1、2 點）', () => {
  const g = world([PARADE, { ...OK, id: 'cs_other', name: '另一件' }])
  const condProblems = (c: Rec) => g.k.conditions.validate({ kind: 'city_event', ...c } as never, 'when')
  const effectProblems = (e: Rec) => resolve(g, [{ kind: 'city_event', ...e } as never]).errors.join('\n')

  it('條件的格式：多的欄位、event 是空陣列或含空字串、phase 寫錯', () => {
    expect(condProblems({ event: 'cs_parade', odd: 1 }).join()).toMatch(/odd：沒有這個欄位/)
    expect(condProblems({ event: [] }).join()).toMatch(/event 要是城市大事的 id 或 id 的陣列/)
    expect(condProblems({ event: ['cs_parade', ''] }).join()).toMatch(/event 要是城市大事的 id/)
    expect(condProblems({ event: 'cs_parade', phase: 'later' }).join()).toMatch(/phase 只能是 soon/)
  })

  it('條件的描述：一件或好幾件（「或」接起來）、三種 phase；查不到的大事寫 id', () => {
    const d = (c: Rec) => g.k.conditions.explain({ kind: 'city_event', ...c } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules } as never)
    expect(d({ event: 'cs_parade' })).toBe('「測試遊行」要正在進行')
    expect(d({ event: ['cs_parade', 'cs_other'], phase: 'soon' })).toBe('「測試遊行」或「另一件」要在預告中')
    expect(d({ event: 'cs_gone', phase: 'any' })).toBe('「cs_gone」要在預告中或進行中')
  })

  it('效果的格式：多的欄位、沒有 id、end 不是 true、end 與 delay_days 一起寫', () => {
    expect(effectProblems({ id: 'cs_parade', odd: 1 })).toMatch(/odd：沒有這個欄位/)
    expect(effectProblems({})).toMatch(/id 要是城市大事的 id/)
    expect(effectProblems({ id: 'cs_parade', end: false })).toMatch(/end 只能寫 true/)
    expect(effectProblems({ id: 'cs_parade', end: true, delay_days: 1 })).toMatch(/提早結束（end）時不寫 delay_days/)
  })

  it('效果的描述：開始預告寫天數（沒寫照 announce_days）、提早結束寫「結束了」', () => {
    const w = world()
    const d = (e: Rec) => resolve(w, [{ kind: 'city_event', ...e } as never]).lines.join('')
    expect(d({ id: 'cs_parade' })).toBe('城市的大事：「測試遊行」再過 3 天')
    expect(d({ id: 'cs_parade', delay_days: 0 })).toBe('城市的大事：「測試遊行」再過 0 天')
    flag(w, 'cs_go')
    toDay(w, 2)
    expect(d({ id: 'cs_parade', end: true })).toBe('城市的大事：「測試遊行」結束了')
  })

  it('提早結束一件沒在預告或進行的：什麼都不做、寫一句（不丟錯）；進行中再開預告：寫「正在進行」', () => {
    const w = world()
    const r = resolve(w, [{ kind: 'city_event', id: 'cs_parade', end: true } as never])
    expect(r.errors).toEqual([])
    expect(r.changes).toEqual([])
    expect(JSON.stringify(r)).toContain('「測試遊行」現在沒有在預告或進行。')
    flag(w, 'cs_go')
    toDay(w, 5)
    expect(readCityEvents(w.state).on.cs_parade).toBeDefined()
    const again = resolve(w, [{ kind: 'city_event', id: 'cs_parade' } as never])
    expect(again.changes).toEqual([])
    expect(JSON.stringify(again)).toContain('「測試遊行」正在進行。')
  })
})

describe('W5c-3 推進的退路（0cs-1「推進」）', () => {
  it('不預告（announce_days 0）：同一拍預告又開始；沒寫 district 的區域狀態套到大事的每一區', () => {
    const g = world([RUSH])
    flag(g, 'cs_rush_go')
    toDay(g, 2)
    const acts = actions(g)
    expect(acts.indexOf('cityevent.soon')).toBeGreaterThan(-1)
    expect(acts.indexOf('cityevent.start')).toBeGreaterThan(acts.indexOf('cityevent.soon'))
    expect(readCityEvents(g.state).on.cs_rush).toEqual({ from: 2, until: 4 })
    expect(readCityEvents(g.state).soon.cs_rush).toBeUndefined()
    for (const d of ['tw_hive', 'tw_rust']) expect(districtStates(g.k, g.state, d).some((s) => s.id === 'cs_fest'), d).toBe(true)
  })

  it('規則不准大事的題材：條件成立也不開', () => {
    const g = world([TAGGED])
    g.state.rules.contentOff = ['wb5c_theme']
    flag(g, 'cs_tag_go')
    toDay(g, 3)
    expect(readCityEvents(g.state).soon.cs_tagged).toBeUndefined()
    expect(actions(g)).not.toContain('cityevent.soon')
  })

  it('一次跨好幾天：最多補最近 3 天（中間的天數不各出一份預告）', () => {
    const g = world([{ ...PARADE, announce_days: 1, days: 1, cooldown_days: 0 }])
    flag(g, 'cs_go')
    passTime(g, 10 * 1440)
    // 補的三拍：第 9 天預告、第 10 天開始、第 11 天結束並再預告
    expect(actions(g).filter((a) => a === 'cityevent.soon').length).toBe(2)
    expect(readCityEvents(g.state).last.cs_parade).toBe(11)
  })
})

describe('W5c-4 讀存檔時大事的內容拿掉了：預告中、進行中的都收掉，不卡著（0cs-1「推進」1、2）', () => {
  it('存檔裡預告中與進行中各一件，換一份沒有那兩件的內容讀進來：預告中的到期那一拍、進行中的到期那一拍各出一份 cityevent.end（名字用 id）、旗標清掉、記 last', () => {
    const a = world([PARADE, { ...PARADE, id: 'cs_two', name: '第二件', announce_days: 1, start: { when: { kind: 'flag', key: 'cs_two_go' } } }])
    flag(a, 'cs_go')
    toDay(a, 2)
    flag(a, 'cs_two_go')
    toDay(a, 4)
    const s0 = readCityEvents(a.state)
    expect(s0.soon.cs_parade).toBeDefined()
    expect(s0.on.cs_two).toBeDefined()
    const saved = a.save('manual', '2026-12-18T00:00:00Z', 'wb5c')

    const b = world([{ ...OK, id: 'cs_keep' }])
    expect(b.load(saved)).toBeNull()
    toDay(b, 6)
    const s = readCityEvents(b.state)
    expect(s.soon).toEqual({})
    expect(s.on).toEqual({})
    expect(Object.keys(s.last).sort()).toEqual(['cs_parade', 'cs_two'])
    for (const k of Object.keys(b.state.flags)) if (k.startsWith('city_event:')) expect(b.state.flags[k], k).not.toBe(true)
    const ends = b.state.reports.filter((r) => r.action === 'cityevent.end').map((r) => r.outcome.summary)
    expect(ends).toEqual(expect.arrayContaining(['「cs_parade」不見了。', '「cs_two」結束了。']))
    expect(cityEventsView(b.k, b.state)).toEqual([])
  })
})

describe('W5c-5 資料檢查的警告：寫到查不到的城市大事（0cs-1「介面」第 1、2 點）', () => {
  it('別的種類的內容任何深度寫到查不到的大事（條件的 event 一個或陣列、效果的 id）各一條；查得到的與 city_event 自己不警告', () => {
    const thing: Feature = { id: 'wb5c_thing', install(k) { (k as Kernel).content.defineKind({ kind: 'wb5c_thing', owner: 'wb5c_thing', validate: () => [] }) } }
    const k = createKernel([cityeventFeature, thing])
    k.content.loadPack({ id: 'p', content: {
      city_event: [{ ...OK, id: 'cs_have' }],
      wb5c_thing: [{ id: 't1', when: { kind: 'all', of: [{ kind: 'city_event', event: ['cs_have', 'cs_gone'] }] }, do: [{ kind: 'city_event', id: 'cs_gone2' }, { kind: 'city_event' }] }],
    } } as unknown as ContentPack)
    expect(cityeventFeature.warnings!(k)).toEqual([
      'wb5c_thing/t1：when.of[0] 寫到城市的大事 cs_gone，查不到這件大事。',
      'wb5c_thing/t1：do[0] 寫到城市的大事 cs_gone2，查不到這件大事。',
    ])
  })

  it('ready：start.when 寫到查不到的大事是載入錯誤', () => {
    const k = createKernel([cityeventFeature])
    k.content.loadPack({ id: 'p', content: { city_event: [{ ...OK, id: 'cs_a', start: { when: { kind: 'city_event', event: 'cs_gone' } } }] } } as unknown as ContentPack)
    expect(() => readyFeatures(k)).toThrow(/start\.when 寫到的城市大事 cs_gone 查不到/)
  })
})
