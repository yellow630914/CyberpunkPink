// M7-district-state 的核心那一半（dev/work/M7-district-state.md；DOWNTIME 第 6 節；dev/adr/0025；不變式 1491～1501）。
// 內容用測試自帶的最小假資料（六種狀態、兩個勢力）；不裝任何功能，所以沒有 district 內容種類：任何區的 id 都有每週隨機。

import { describe, expect, it } from 'vitest'
import type { DistrictStateInst, GameState, Kernel } from '../../src'
import {
  DISTRICT_KEEP_DAYS, DISTRICT_SOURCE_WEEK, MINUTES_PER_DAY, cityStateView, districtEventMult, districtLeftText, districtLogOf, districtMods,
  districtPriceMults, districtShopClosed, districtStateProblems, districtStateRule, districtStateView, districtStates, districtTradeMult,
  effectCtx, randomDistrictStates, toMinutes, weekNumberOf, weekStartOf,
} from '../../src'
import { makeKernel, makeState } from '../../src/testkit'

const STATES = [
  { id: 'gang_war', name: '火拼', text: '兩個幫派在街上開火。', days: [2, 5], weight: 3, trade: { weapon: 1.3, ammo: 1.3 }, shops: [{ close: 0.2 }], events: [{ mult: 2, tags: ['street_combat'] }], work_mult: 0.8 },
  { id: 'checkpoint', name: '臨檢', text: '路口設了臨檢。', days: [2, 4], weight: 2, scan: 1, hostility_mult: 1.5, sink_check: 80 },
  { id: 'shortage', name: '斷貨', text: '某一類貨進不來。', days: [3, 6], weight: 2, vars: { category: [{ id: 'electronics', name: '電子' }, { id: 'food', name: '食物' }] }, exclusive: 'trade_pick', trade: { $category: 1.5 } },
  { id: 'clearance', name: '清倉', text: '某一類貨大清倉。', days: [2, 4], weight: 1, vars: { category: [{ id: 'electronics', name: '電子' }, { id: 'food', name: '食物' }] }, exclusive: 'trade_pick', trade: { $category: 0.7 } },
  {
    id: 'protest', name: '抗議', text: '人群堵住大街。', days: [1, 3], vars: { faction: [{ id: 'f_a' }, { id: 'f_b', name: '乙幫的人' }] },
    checks: [{ amount: 2, skills: ['stealth'] }, { amount: -1, tags: ['drive'] }], no_drive: true, shops: [{ close: 1, faction: '$faction' }], live_audience: 1.3, scan: 1, sink_check: 60,
  },
  { id: 'martial_law', name: '戒嚴', text: '軍警接管。', days: [3, 7], ai: false, scan: 2, goods: [{ mult: 1.5, legal: ['banned'], types: ['black_market'] }], events: [{ mult: 1.5, when: 'night' }], power_out: true, weights: { gang_war: 0 } },
]

function kernel(states: unknown[] = STATES): Kernel {
  const k = makeKernel()
  k.content.load('faction', [{ id: 'f_a', name: '甲幫全名', short: '甲幫', class: 'street' }, { id: 'f_b', name: '乙幫全名', short: '乙幫', class: 'street' }])
  k.content.load('district_state', states)
  return k
}

const DAY = MINUTES_PER_DAY
/** 不會被每週隨機抽到的版本（只測加上去的）。 */
const NO_RANDOM = STATES.map((x) => ({ ...x, weight: 0 }))
const at = (day: number, hour = 12): GameState['time'] => ({ day, hour, minute: 0 })
const stateAt = (day: number, hour = 12, seed = 7): GameState => makeState({ seed, patch: { time: at(day, hour) } })
const add = (k: Kernel, s: GameState, inst: Omit<DistrictStateInst, 'key'>): void => k.changes.applyAll(s, [{ op: 'district.add', inst }])
const builtin = (k: Kernel, s: GameState) => effectCtx(k, s, { source: 'builtin' })
const ai = (k: Kernel, s: GameState) => effectCtx(k, s, { source: 'ai' })

/** 找一筆隨機抽到的、符合 pred 的狀態（第 1～200 週）。 */
function findDraw(k: Kernel, s: GameState, district: string, pred: (d: DistrictStateInst) => boolean) {
  for (let w = 1; w <= 200; w++) for (const d of randomDistrictStates(k, s, district, w)) if (pred(d)) return d
  throw new Error('200 週裡沒抽到')
}

describe('M7-district-state 核心：每週隨機（1491）', () => {
  it('只看種子、區、週：同一組輸入同一個結果；換種子、換區、換週會變；不寫進存檔', () => {
    const k = kernel()
    const s = stateAt(30)
    const a = randomDistrictStates(k, s, 'test', 5)
    expect(randomDistrictStates(k, stateAt(1), 'test', 5)).toEqual(a)
    const sig = (seed: number, d: string) => JSON.stringify(Array.from({ length: 30 }, (_, w) => randomDistrictStates(k, stateAt(1, 12, seed), d, w + 1)))
    expect(sig(7, 'test')).not.toBe(sig(8, 'test'))
    expect(sig(7, 'test')).not.toBe(sig(7, 'other'))
    districtStates(k, s, 'test')
    expect(s.districts).toBeUndefined()
  })

  it('每一筆：週一 06:00 起 0～6 天的 06:00 開始、天數在範圍裡；同一週不重複；只有 weight 大於 0、districts 對得上的；個數照 counts', () => {
    const k = kernel([...STATES, { id: 'only_rust', name: '只在鏽帶', text: '只在鏽帶。', days: [1, 2], weight: 50, districts: ['rust'] }])
    const s = stateAt(1)
    const counts = [0, 0, 0]
    for (let w = 1; w <= 300; w++) {
      const list = randomDistrictStates(k, s, 'test', w)
      counts[list.length]! += 1
      expect(new Set(list.map((d) => d.state)).size).toBe(list.length)
      for (const d of list) {
        const def = STATES.find((x) => x.id === d.state)!
        expect(def.weight ?? 0).toBeGreaterThan(0)
        expect(d.source).toBe(DISTRICT_SOURCE_WEEK)
        const off = d.from - weekStartOf(w)
        expect(off % DAY).toBe(0)
        expect(off / DAY).toBeGreaterThanOrEqual(0)
        expect(off / DAY).toBeLessThanOrEqual(6)
        expect((d.until - d.from) / DAY).toBeGreaterThanOrEqual(def.days[0]!)
        expect((d.until - d.from) / DAY).toBeLessThanOrEqual(def.days[1]!)
        expect(d.key).toMatch(new RegExp(`^r${w}:test:\\d$`))
        if (def.vars?.category) expect(def.vars.category.map((c) => c.id)).toContain(d.vars!.category)
      }
    }
    // 預設 counts [2, 5, 3]：0、1、2 個都會出現，1 個最多
    expect(counts.every((n) => n > 0)).toBe(true)
    expect(counts[1]).toBeGreaterThan(counts[0]!)
    expect(Array.from({ length: 20 }, (_, w) => randomDistrictStates(k, s, 'rust', w + 1)).flat().some((d) => d.state === 'only_rust')).toBe(true)
    // 規則表蓋得掉：只會抽 0 個
    k.content.load('district_state_rule', [{ id: 'default', counts: [1] }])
    expect(districtStateRule(k.content).counts).toEqual([1])
    expect(Array.from({ length: 20 }, (_, w) => randomDistrictStates(k, s, 'test', w + 1).length).every((n) => n === 0)).toBe(true)
  })

  it('週的算法：第一個週一 06:00 起是第 1 週，weekStartOf 與 weekNumberOf 互逆', () => {
    expect(weekNumberOf(toMinutes(at(7, 5)))).toBe(0)
    expect(weekNumberOf(toMinutes({ day: 7, hour: 6, minute: 0 }))).toBe(1)
    for (const w of [0, 1, 2, 9, 50]) expect(weekNumberOf(weekStartOf(w))).toBe(w)
  })

  it('進行中的加上去的狀態的 weights 改每週隨機的權重（戒嚴時不會抽到火拼）', () => {
    const k = kernel()
    const s = stateAt(1)
    add(k, s, { state: 'martial_law', district: 'test', from: 0, until: 300 * 7 * DAY, source: 'city' })
    for (let w = 1; w <= 100; w++) expect(randomDistrictStates(k, s, 'test', w).map((d) => d.state)).not.toContain('gang_war')
  })
})

describe('查詢（1492、1493）', () => {
  it('唯讀；同一刻查兩次一樣；沒有任何狀態的資料時一律空', () => {
    const k = kernel()
    const s = stateAt(40)
    add(k, s, { state: 'protest', district: 'test', from: toMinutes(s.time) - 60, until: toMinutes(s.time) + DAY, source: 'event', vars: { faction: 'f_a' } })
    const before = JSON.stringify(s)
    const a = districtStates(k, s)
    expect(districtStates(k, s)).toEqual(a)
    districtMods(k, s); districtStateView(k, s); cityStateView(k, s)
    expect(JSON.stringify(s)).toBe(before)
    expect(districtStates(makeKernel(), s)).toEqual([])
    expect(districtStates(k, { ...s, location: {} })).toEqual([])
  })

  it('生效是 from ≤ at < until；提早結束的照結束的那一刻；隨機的也一樣', () => {
    const k = kernel()
    const s = stateAt(1)
    const d = findDraw(k, s, 'test', (x) => x.state === 'checkpoint')
    const has = (t: number) => districtStates(k, s, 'test', { at: t }).some((x) => x.keys.includes(d.key))
    expect(has(d.from)).toBe(true)
    expect(has(d.until - 1)).toBe(true)
    expect(has(d.until)).toBe(false)
    expect(has(d.from - 1)).toBe(false)
    const row = districtStates(k, s, 'test', { at: d.from + 60 }).find((x) => x.keys.includes(d.key))!
    expect(row).toMatchObject({ id: 'checkpoint', name: '臨檢', source: 'week', left: row.until - d.from - 60 })
    expect(row.until).toBeGreaterThanOrEqual(d.until)
    // 提早結束
    s.time = { ...s.time, day: Math.floor((d.from + 60) / DAY) + 1, hour: Math.floor(((d.from + 60) % DAY) / 60), minute: (d.from + 60) % 60 }
    k.changes.applyAll(s, [{ op: 'district.end', keys: [d.key] }])
    expect(has(d.from + 60)).toBe(false)
    expect(has(d.from + 30)).toBe(true)
    expect(districtLogOf(s).ended[d.key]).toBe(d.from + 60)
  })

  it('同一種、變數一樣、街區一樣的合成一筆（開始取最早、結束取最晚）；變數或街區不同的分開', () => {
    const k = kernel(NO_RANDOM)
    const s = stateAt(20)
    const now = toMinutes(s.time)
    add(k, s, { state: 'shortage', district: 'test', from: now - DAY, until: now + DAY, source: 'event', vars: { category: 'food' } })
    add(k, s, { state: 'shortage', district: 'test', from: now - 2 * DAY, until: now + 3 * DAY, source: 'commission', vars: { category: 'food' }, why: '你打斷了補給線' })
    add(k, s, { state: 'gang_war', district: 'test', from: now - 60, until: now + DAY, source: 'event', blocks: ['alley'] })
    add(k, s, { state: 'gang_war', district: 'test', from: now - 60, until: now + DAY, source: 'event' })
    const mine = districtStates(k, s).filter((x) => x.source !== 'week')
    const food = mine.filter((x) => x.id === 'shortage' && x.vars.category === 'food')
    expect(food).toHaveLength(1)
    expect(food[0]).toMatchObject({ name: '斷貨（食物）', from: now - 2 * DAY, until: now + 3 * DAY, why: '你打斷了補給線' })
    expect(food[0]!.keys).toHaveLength(2)
    expect(mine.filter((x) => x.id === 'gang_war')).toHaveLength(2)
  })
})

describe('互斥（1494）', () => {
  it('效果加的狀態先結束同一個互斥組、變數一樣的別種（清倉取代斷貨）；變數不同的不動', () => {
    const k = kernel(NO_RANDOM)
    const s = stateAt(30)
    const now = toMinutes(s.time)
    add(k, s, { state: 'shortage', district: 'test', from: now - DAY, until: now + 3 * DAY, source: 'event', vars: { category: 'electronics' } })
    add(k, s, { state: 'shortage', district: 'test', from: now - DAY, until: now + 3 * DAY, source: 'event', vars: { category: 'food' } })
    const r = k.effects.resolve([{ kind: 'district_state', state: 'clearance', days: 2, vars: { category: 'electronics' } }], builtin(k, s))
    expect(r.errors).toEqual([])
    expect(r.changes.map((c) => c.op)).toEqual(['district.end', 'district.add'])
    k.changes.applyAll(s, r.changes)
    const names = districtStates(k, s).filter((x) => x.source !== 'week').map((x) => x.name).sort()
    expect(names).toEqual(['斷貨（食物）', '清倉（電子）'].sort())
  })

  it('隨機的後來者作廢：同一組、變數一樣的別種狀態在它開始那一刻已經在進行', () => {
    const k = kernel()
    const s = stateAt(1)
    const d = findDraw(k, s, 'test', (x) => x.state === 'clearance')
    add(k, s, { state: 'shortage', district: 'test', from: d.from - 60, until: d.from + 10 * DAY, source: 'event', vars: { category: d.vars!.category! } })
    const ids = districtStates(k, s, 'test', { at: d.from + 30 }).map((x) => x.key)
    expect(ids).not.toContain(d.key)
    // 變數不同就不作廢
    const k2 = kernel()
    const s2 = stateAt(1)
    const other = d.vars!.category === 'food' ? 'electronics' : 'food'
    add(k2, s2, { state: 'shortage', district: 'test', from: d.from - 60, until: d.from + 10 * DAY, source: 'event', vars: { category: other } })
    expect(districtStates(k2, s2, 'test', { at: d.from + 30 }).map((x) => x.key)).toContain(d.key)
  })
})

describe('合起來的效果（1495、1501）', () => {
  it('倍率相乘、scan 相加、sink_check 取最小、旗標有一個就算；限定街區的只在那幾塊街區算', () => {
    const k = kernel(NO_RANDOM)
    const s = stateAt(10)
    const now = toMinutes(s.time)
    add(k, s, { state: 'checkpoint', district: 'test', from: now, until: now + DAY, source: 'event' })
    add(k, s, { state: 'protest', district: 'test', from: now, until: now + DAY, source: 'event', vars: { faction: 'f_b' } })
    add(k, s, { state: 'martial_law', district: 'test', from: now, until: now + DAY, source: 'city', blocks: ['gate'] })
    const m = districtMods(k, s, { district: 'test' })
    expect(m).toMatchObject({ scan: 2, sink_check: 60, no_drive: true, power_out: false, hostility_mult: 1.5, live_audience: 1.3, work_mult: 1 })
    const g = districtMods(k, s, { district: 'test', block: 'gate' })
    expect(g).toMatchObject({ scan: 4, power_out: true })
    // 主角所在的街區（沒給 place）
    s.location = { district: 'test', block: 'gate' }
    expect(districtMods(k, s).scan).toBe(4)
    expect(districtMods(k, s, { district: 'elsewhere' }).scan).toBe(0)
  })

  it('物價：trade 的 $變數照那一筆的變數；goods 的條件都要對上；每個狀態一筆', () => {
    const k = kernel(NO_RANDOM)
    const s = stateAt(10)
    const now = toMinutes(s.time)
    add(k, s, { state: 'shortage', district: 'test', from: now, until: now + DAY, source: 'event', vars: { category: 'electronics' } })
    add(k, s, { state: 'martial_law', district: 'test', from: now, until: now + DAY, source: 'city' })
    expect(districtTradeMult(k, s, 'test', 'electronics')).toBeCloseTo(1.5)
    expect(districtTradeMult(k, s, 'test', 'food')).toBe(1)
    const p = districtPriceMults(k, s, { district: 'test' }, { category: 'electronics', legal: 'banned', shop_type: 'black_market' })
    expect(p.map((x) => [x.state.name, x.mult])).toEqual([['斷貨（電子）', 1.5], ['戒嚴', 1.5]])
    expect(districtPriceMults(k, s, { district: 'test' }, { category: 'food', legal: 'banned', shop_type: 'gun_shop' })).toEqual([])
  })

  it('店關門：照狀態與店的 id 固定；close 1 全關；faction 的 $變數只關那個勢力撐腰的店', () => {
    const k = kernel(NO_RANDOM)
    const s = stateAt(10)
    const now = toMinutes(s.time)
    add(k, s, { state: 'protest', district: 'test', from: now, until: now + DAY, source: 'event', vars: { faction: 'f_b' } })
    expect(districtShopClosed(k, s, { id: 'shop_1', district: 'test', backer: 'f_b' })?.id).toBe('protest')
    expect(districtShopClosed(k, s, { id: 'shop_2', district: 'test', backer: 'f_a' })).toBeNull()
    add(k, s, { state: 'gang_war', district: 'test', from: now, until: now + DAY, source: 'event' })
    const closed = Array.from({ length: 200 }, (_, i) => districtShopClosed(k, s, { id: `shop_${i}`, district: 'test' }))
    const n = closed.filter((x) => x?.id === 'gang_war').length
    expect(n).toBeGreaterThan(15)
    expect(n).toBeLessThan(70)
    expect(Array.from({ length: 200 }, (_, i) => districtShopClosed(k, s, { id: `shop_${i}`, district: 'test' }))).toEqual(closed)
  })

  it('事件的權重：tags 對上的乘；when night 只在黃金時段與深夜', () => {
    const k = kernel(NO_RANDOM)
    const s = stateAt(10, 12)
    const now = toMinutes(s.time)
    add(k, s, { state: 'gang_war', district: 'test', from: now - DAY, until: now + 3 * DAY, source: 'event' })
    add(k, s, { state: 'martial_law', district: 'test', from: now - DAY, until: now + 3 * DAY, source: 'city' })
    expect(districtEventMult(k, s, { id: 'e1', tags: ['street_combat'] })).toBe(2)
    expect(districtEventMult(k, s, { id: 'e2', tags: ['quiet'] })).toBe(1)
    expect(districtEventMult(k, s, { id: 'e1', tags: ['street_combat'] }, { at: now + 9 * 60 })).toBe(3)
  })
})

describe('變更（1496）', () => {
  it('district.add：接得上的同一筆延長，否則開新的一筆 a<seq>；格式不對、沒有這種狀態的不合法', () => {
    const k = kernel()
    const s = stateAt(10)
    const now = toMinutes(s.time)
    add(k, s, { state: 'gang_war', district: 'test', from: now, until: now + DAY, source: 'event' })
    add(k, s, { state: 'gang_war', district: 'test', from: now + DAY, until: now + 3 * DAY, source: 'event' })
    add(k, s, { state: 'gang_war', district: 'test', from: now + 5 * DAY, until: now + 6 * DAY, source: 'event' })
    expect(districtLogOf(s).added.map((a) => [a.key, a.until - now])).toEqual([['a0', 3 * DAY], ['a1', 6 * DAY]])
    expect(() => add(k, s, { state: 'nope', district: 'test', from: now, until: now + 1, source: 'event' })).toThrow(/沒有 nope/)
    expect(() => add(k, s, { state: 'gang_war', district: 'test', from: now, until: now, source: 'event' })).toThrow()
    expect(() => k.changes.applyAll(s, [{ op: 'district.end', keys: ['a9'] }])).toThrow(/a9/)
  })

  it('district.end：加上去的縮短 until，隨機的記 ended；結束超過 21 天的紀錄套用時清掉，清掉之後隨機狀態不會復活', () => {
    const k = kernel()
    const s = stateAt(1)
    const d = findDraw(k, s, 'test', () => true)
    const mid = d.from + 60
    const setTime = (m: number) => { s.time = { day: Math.floor(m / DAY) + 1, hour: Math.floor((m % DAY) / 60), minute: m % 60 } }
    setTime(mid)
    k.changes.applyAll(s, [{ op: 'district.end', keys: [d.key] }])
    add(k, s, { state: 'gang_war', district: 'test', from: mid, until: mid + DAY, source: 'event' })
    k.changes.applyAll(s, [{ op: 'district.end', keys: ['a0'], at: mid + 120 }])
    expect(districtLogOf(s).added[0]!.until).toBe(mid + 120)
    // 22 天後再寫一次：兩筆舊紀錄都清掉
    const later = mid + (DISTRICT_KEEP_DAYS + 1) * DAY
    setTime(later)
    add(k, s, { state: 'checkpoint', district: 'test', from: later, until: later + DAY, source: 'event' })
    expect(districtLogOf(s).ended).toEqual({})
    expect(districtLogOf(s).added.map((a) => a.state)).toEqual(['checkpoint'])
    expect(districtStates(k, s, 'test', { at: later }).map((x) => x.key)).not.toContain(d.key)
  })

  it('壞掉的 state.districts 當成空的讀（壞掉的單筆略過）', () => {
    const k = kernel()
    const s = stateAt(10)
    ;(s as unknown as Record<string, unknown>).districts = { added: [{ key: 'a0' }, 5], ended: { x: 'y' }, seq: -3 }
    expect(districtLogOf(s)).toEqual({ added: [], ended: {}, seq: 0 })
    expect(() => districtStates(k, s)).not.toThrow()
  })
})

describe('效果 district_state（1497）', () => {
  it('內建：照寫的；沒寫區是主角所在的那一區；沒寫期限照 days 擲（同一刻固定）；一行白話', () => {
    const k = kernel()
    const s = stateAt(10)
    const r = k.effects.resolve([{ kind: 'district_state', state: 'gang_war', hours: 6, why: '你在酒吧開了第一槍' }], builtin(k, s))
    expect(r.errors).toEqual([])
    expect(r.lines).toEqual(['test：火拼，持續 6 小時（你在酒吧開了第一槍）'])
    k.changes.applyAll(s, r.changes)
    expect(districtLogOf(s).added[0]).toMatchObject({ key: 'a0', state: 'gang_war', district: 'test', until: toMinutes(s.time) + 360, source: 'event', why: '你在酒吧開了第一槍' })
    const a = k.effects.resolve([{ kind: 'district_state', state: 'checkpoint', district: 'other', source: 'commission' }], builtin(k, s))
    const b = k.effects.resolve([{ kind: 'district_state', state: 'checkpoint', district: 'other', source: 'commission' }], builtin(k, s))
    expect(a.changes).toEqual(b.changes)
    const inst = (a.changes[0] as unknown as { inst: DistrictStateInst }).inst
    expect([2, 3, 4]).toContain((inst.until - inst.from) / DAY)
    expect(inst.source).toBe('commission')
  })

  it('格式：沒有這種狀態、變數不在可選的值裡、hours 與 days 都寫、多的欄位都擋', () => {
    const k = kernel()
    const s = stateAt(10)
    const bad = (e: Record<string, unknown>) => k.effects.resolve([{ kind: 'district_state', ...e }], builtin(k, s)).errors
    expect(bad({ state: 'nope' })).not.toEqual([])
    expect(bad({ state: 'shortage', vars: { category: 'gold' } })).not.toEqual([])
    expect(bad({ state: 'shortage', vars: { color: 'red' } })).not.toEqual([])
    expect(bad({ state: 'gang_war', hours: 2, days: 1 })).not.toEqual([])
    expect(bad({ state: 'gang_war', extra: 1 })).not.toEqual([])
    expect(bad({ state: 'gang_war', end: true, hours: 2 })).not.toEqual([])
  })

  it('AI：只能加主角所在的這一區、ai 不是 false、期限最多 min(ai_max_hours, 最多天數)；end 只有內建能用', () => {
    const k = kernel()
    const s = stateAt(10)
    const run = (e: Record<string, unknown>) => k.effects.resolve([{ kind: 'district_state', ...e }], ai(k, s))
    expect(run({ state: 'gang_war', district: 'other', hours: 2 }).changes).toEqual([])
    expect(run({ state: 'martial_law', hours: 2 }).changes).toEqual([])
    const long = run({ state: 'shortage', days: 10 })
    expect(long.clamps[0]?.to).toBe(72)
    expect((long.changes.at(-1) as unknown as { inst: DistrictStateInst }).inst.until - toMinutes(s.time)).toBe(72 * 60)
    // protest 是 weight 0、沒寫 ai：AI 可以加；3 天 = 72 小時剛好在上限，不夾
    const shortMax = run({ state: 'protest', days: 3 })
    expect(shortMax.clamps).toHaveLength(0)
    expect(shortMax.errors).toEqual([])
    expect(shortMax.changes).toHaveLength(1)
    k.changes.applyAll(s, k.effects.resolve([{ kind: 'district_state', state: 'gang_war', hours: 5 }], builtin(k, s)).changes)
    expect(run({ state: 'gang_war', end: true }).changes).toEqual([])
    const end = k.effects.resolve([{ kind: 'district_state', state: 'gang_war', end: true }], builtin(k, s))
    expect(end.lines).toEqual(['test的「火拼」結束了'])
    k.changes.applyAll(s, end.changes)
    expect(districtStates(k, s).filter((x) => x.source !== 'week').map((x) => x.id)).not.toContain('gang_war')
  })
})

describe('條件、檢定修正、AI 的變數（1498、1500）', () => {
  it('條件 district_state：state、tag、district；沒寫是「有任何一個」；說明句', () => {
    const k = kernel(NO_RANDOM)
    const s = stateAt(10)
    const ctx = { state: s, stats: k.stats, timeRules: k.timeRules }
    expect(k.conditions.validate({ kind: 'district_state', state: 'gang_war' })).toEqual([])
    expect(k.conditions.validate({ kind: 'district_state', foo: 1 })).not.toEqual([])
    expect(k.conditions.test({ kind: 'district_state' }, ctx)).toBe(false)
    expect(k.conditions.explain({ kind: 'district_state', state: ['gang_war', 'protest'] }, ctx)).toBe('test要正在「火拼」或「抗議」')
    add(k, s, { state: 'gang_war', district: 'test', from: toMinutes(s.time), until: toMinutes(s.time) + DAY, source: 'event' })
    expect(k.conditions.test({ kind: 'district_state' }, ctx)).toBe(true)
    expect(k.conditions.test({ kind: 'district_state', state: 'gang_war' }, ctx)).toBe(true)
    expect(k.conditions.test({ kind: 'district_state', state: 'gang_war', district: 'other' }, ctx)).toBe(false)
  })

  it('檢定修正：只給主角與隊伍、在那一區時；一個狀態一筆，source district', () => {
    const k = kernel(NO_RANDOM)
    const s = stateAt(10)
    add(k, s, { state: 'protest', district: 'test', from: toMinutes(s.time), until: toMinutes(s.time) + DAY, source: 'event', vars: { faction: 'f_a' } })
    expect(k.stats.checkModifiers(s, 'pc', { attr: 'reflex', skill: 'stealth', tags: [] })).toEqual([{ label: '區域狀態：抗議（甲幫）', value: 2, source: 'district' }])
    expect(k.stats.checkModifiers(s, 'pc', { attr: 'reflex', skill: 'stealth', tags: ['drive'] })).toEqual([{ label: '區域狀態：抗議（甲幫）', value: 1, source: 'district' }])
    expect(k.stats.checkModifiers(s, 'pc', { attr: 'reflex', skill: 'athletics', tags: [] })).toEqual([])
    s.location = { district: 'other' }
    expect(k.stats.checkModifiers(s, 'pc', { attr: 'reflex', skill: 'stealth', tags: [] })).toEqual([])
  })

  it('畫面與 AI 的變數：剩幾天的白話、照開始排、{{district_state}} 一行一個', () => {
    expect(districtLeftText(DAY + 1)).toBe('剩 2 天')
    expect(districtLeftText(DAY)).toBe('剩 1 天')
    expect(districtLeftText(61)).toBe('剩 2 小時')
    expect(districtLeftText(59)).toBe('剩不到 1 小時')
    const k = kernel(NO_RANDOM)
    const s = stateAt(10)
    const now = toMinutes(s.time)
    expect(k.prompts.vars.values(s).district_state).toBe('')
    add(k, s, { state: 'gang_war', district: 'test', from: now - 60, until: now + 2 * DAY, source: 'event' })
    add(k, s, { state: 'protest', district: 'test', from: now - 120, until: now + 90, source: 'event', vars: { faction: 'f_b' } })
    const v = districtStateView(k, s)
    expect(v).toMatchObject({ district: 'test', name: 'test' })
    expect(v.rows.map((r) => [r.name, r.leftText])).toEqual([['抗議（乙幫的人）', '剩 2 小時'], ['火拼', '剩 2 天']])
    expect(k.prompts.vars.values(s).district_state).toBe('抗議（乙幫的人）（剩 2 小時）：人群堵住大街。\n火拼（剩 2 天）：兩個幫派在街上開火。')
    expect(cityStateView(k, s).map((d) => d.district)).toEqual(['test'])
  })
})

describe('內容的格式（1499）', () => {
  it('欄位是封閉清單；會被隨機抽到的最多 14 天；$變數要在 vars 裡；規則表只有 default', () => {
    const k = kernel()
    const ok = { id: 'x', name: '某狀態', text: '一句話。', days: [1, 2] }
    expect(k.content.validate('district_state', [ok])).toEqual([])
    expect(districtStateProblems({ ...ok, name: undefined })).not.toEqual([])
    expect(k.content.validate('district_state', [{ ...ok, routes_closed: true }]).join()).toMatch(/routes_closed/)
    expect(k.content.validate('district_state', [{ ...ok, weight: 1, days: [1, 15] }]).join()).toMatch(/14/)
    expect(k.content.validate('district_state', [{ ...ok, weight: 0, days: [1, 15] }])).toEqual([])
    expect(k.content.validate('district_state', [{ ...ok, trade: { $category: 1.5 } }]).join()).toMatch(/category/)
    expect(k.content.validate('district_state', [{ ...ok, shops: [{ close: 0.5, faction: '$who' }] }]).join()).toMatch(/who/)
    expect(k.content.validate('district_state', [{ ...ok, bridges: { close: 1, open: ['b1'] } }]).join()).toMatch(/open/)
    expect(k.content.validate('district_state', [{ ...ok, goods: [{ mult: 1.2, legal: ['illegal'] }] }]).join()).toMatch(/legal/)
    expect(k.content.validate('district_state_rule', [{ id: 'other' }]).join()).toMatch(/default/)
    expect(k.content.validate('district_state_rule', [{ id: 'default', counts: [0, 0] }]).join()).toMatch(/counts/)
    expect(k.content.validate('district_state_rule', [{ id: 'default', counts: [1, 1], ai_max_hours: 24 }])).toEqual([])
  })
})
