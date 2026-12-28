// 不變式 2877、2878。
// 驗收測試：dev/work/0cc-move-lag-3.md。走一步卡頓第三輪的核心部分（複製與交易），「結果不能變」：
//   (1) clone：和以前的 JSON.parse(JSON.stringify(v)) 完全一樣（值、鍵的順序、原型、-0、`__proto__` 鍵、丟的錯）。隨機的資料（fast-check）加手寫的怪值。
//   (2) structuredCopy：和 structuredClone(v) 完全一樣（undefined、NaN、-0、共用的參照與循環、稀疏陣列、原型都算；丟的錯一樣）。
//   (3) 交易（commitTree 把試套的結果換進 work，不再在 work 上重套一遍、不再另外複製 time.passed 的 before）：
//       提交後的狀態＝提交前的狀態依序 applyReport 每一份回傳的報告（和以前的算法一樣）；time.passed 的 before 是那一份開始之前的狀態，
//       之後接著提交的報告與之後的提交都改不到它；不合法的接續整份不收、狀態不變；M6 測試世界的一串動作逐步重播都一樣、存讀檔的雜湊一樣。
// 效能的數字不在這裡斷言（機器相關），在工單的「交回的數字」。內容是測試自帶的最小假資料與 M6 測試世界。

import { describe, expect, it, vi } from 'vitest'
import fc from 'fast-check'
import type { Feature, GameState, Report, ReportDraft } from '../../src'
import { ChangeError, applyReport, clone, commitReportAll, gridHere, structuredCopy } from '../../src/core'
import type { Game } from '../../src/shell/game'
import { M6_SETUPS, makeGame, passTime, standOn, stateHash } from '../../src/testkit'

type Rec = Record<string, unknown>

// ===================================================================================================================
// 比較的工具
// ===================================================================================================================

type Outcome = { ok: true; v: unknown } | { ok: false; name: string; message: string }
const run = (f: () => unknown): Outcome => {
  try {
    return { ok: true, v: f() }
  } catch (e) {
    return { ok: false, name: (e as Error).name, message: (e as Error).message }
  }
}

/**
 * 兩份資料一模一樣：型別、數值（Object.is，分得出 -0 與 NaN）、原型、自己的鍵（含 symbol、不可列舉的、陣列的空洞）的順序與屬性描述，
 * 以及共用的結構（a 裡同一個物件出現兩次，b 裡也要是同一個物件；反過來也一樣）。Map、Set、Date、RegExp、包起來的值另外比內容。
 */
function same(a: unknown, b: unknown, ab = new Map<object, object>(), ba = new Map<object, object>()): boolean {
  if (typeof a !== typeof b) return false
  if (a === null || typeof a !== 'object') return typeof a === 'function' ? a === b : Object.is(a, b)
  if (b === null) return false
  const ao = a as object, bo = b as object
  if (ab.has(ao) || ba.has(bo)) return ab.get(ao) === bo && ba.get(bo) === ao
  ab.set(ao, bo)
  ba.set(bo, ao)
  if (Object.getPrototypeOf(ao) !== Object.getPrototypeOf(bo)) return false
  if (ao instanceof Map) return same([...ao], [...(bo as Map<unknown, unknown>)], ab, ba)
  if (ao instanceof Set) return same([...ao], [...(bo as Set<unknown>)], ab, ba)
  if (ao instanceof Date) return Object.is(ao.getTime(), (bo as Date).getTime())
  if (ao instanceof RegExp && (ao.source !== (bo as RegExp).source || ao.flags !== (bo as RegExp).flags)) return false
  if (ao instanceof Number || ao instanceof String || ao instanceof Boolean) { if (!Object.is(ao.valueOf(), (bo as Number).valueOf())) return false }
  const ka = Reflect.ownKeys(ao), kb = Reflect.ownKeys(bo)
  if (ka.length !== kb.length || ka.some((k, i) => k !== kb[i])) return false
  return ka.every((k) => {
    const da = Object.getOwnPropertyDescriptor(ao, k)!, db = Object.getOwnPropertyDescriptor(bo, k)!
    return da.enumerable === db.enumerable && da.writable === db.writable && da.configurable === db.configurable && same(da.value, db.value, ab, ba)
  })
}

function expectSameOutcome(got: Outcome, want: Outcome, what: string): void {
  if (!want.ok || !got.ok) {
    expect(got.ok, `${what}：一邊丟錯一邊沒有`).toBe(want.ok)
    if (!got.ok && !want.ok) expect({ name: got.name, message: got.message }, what).toEqual({ name: want.name, message: want.message })
    return
  }
  expect(same(got.v, want.v), `${what}：不一樣`).toBe(true)
}

/** 以前的 clone（0cc 之前）。 */
const oldClone = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T))

// ---- 手寫的怪值 ----

class Box { x = 1; y = { z: 2 } }
class SubArray extends Array<number> {}
const nested = (n: number, arr: boolean): unknown => {
  let v: unknown = { leaf: true }
  for (let i = 0; i < n; i++) v = arr ? [v] : { v }
  return v
}
const circular = (): unknown => { const o: Rec = { a: 1 }; o.self = o; return o }
const circularArr = (): unknown => { const a: unknown[] = [1]; a.push(a); return a }
const sharedTwice = (): unknown => { const x = { n: 1 }; return { a: x, b: x, c: [x, x] } }
const protoKey = (): unknown => JSON.parse('{"a":1,"__proto__":{"evil":true},"b":[{"__proto__":2}]}')
const nullProto = (): unknown => { const o = Object.create(null) as Rec; o.k = 1; o.n = { m: Object.create(null) }; return o }
const withGetter = (): unknown => ({ get g() { return { got: 1 } }, plain: 2 })
const hiddenKeys = (): unknown => { const o: Rec = { shown: 1 }; Object.defineProperty(o, 'hidden', { value: 2, enumerable: false }); (o as Record<symbol, unknown>)[Symbol('s')] = 3; return o }
const arrayExtra = (): unknown => { const a: unknown[] & Rec = [1, 2] as never; a.extra = 'x'; return a }
const arrayToJson = (): unknown => { const a: unknown[] & Rec = [1, 2] as never; a.toJSON = () => 'from toJSON'; return a }
// eslint-disable-next-line no-sparse-arrays
const sparse = (): unknown => [1, , 3]

const WEIRD: Array<[string, () => unknown]> = [
  ['NaN 與 ±Infinity', () => ({ a: NaN, b: Infinity, c: -Infinity, d: [NaN, Infinity] })],
  ['-0', () => ({ z: -0, arr: [-0, 0] })],
  ['頂層 -0', () => -0],
  ['頂層 NaN', () => NaN],
  ['undefined 的值與元素', () => ({ u: undefined, arr: [undefined, 1] })],
  ['頂層 undefined', () => undefined],
  ['函式與 symbol 的值與元素', () => ({ f: () => 1, s: Symbol('x'), arr: [() => 1, Symbol('y')] })],
  ['頂層函式', () => () => 1],
  ['頂層 symbol', () => Symbol('top')],
  ['稀疏陣列', sparse],
  ['空洞的陣列', () => new Array(3)],
  ['__proto__ 鍵', protoKey],
  ['toJSON（物件與巢狀）', () => ({ a: { toJSON: () => ({ replaced: true }) }, toJSON: undefined })],
  ['頂層 toJSON', () => ({ toJSON: () => [1, 2] })],
  ['toJSON 不是函式', () => ({ toJSON: 1, b: 2 })],
  ['陣列的 toJSON', arrayToJson],
  ['Date', () => ({ d: new Date(0), arr: [new Date(86_400_000)] })],
  ['Map、Set、RegExp', () => ({ m: new Map([[1, 2]]), s: new Set([1]), r: /x/g })],
  ['類別的實例', () => ({ box: new Box(), arr: [new Box()] })],
  ['陣列的子類別', () => ({ a: SubArray.from([1, 2]) })],
  ['陣列上的其他鍵', arrayExtra],
  ['BigInt（巢狀）', () => ({ b: 1n })],
  ['頂層 BigInt', () => 1n],
  ['包起來的原始值', () => ({ n: new Number(3), s: new String('a'), b: new Boolean(false) })],
  ['Typed array', () => ({ t: new Uint8Array([1, 2]), f: new Float64Array([-0, NaN]) })],
  ['getter', withGetter],
  ['null 原型', nullProto],
  ['不可列舉與 symbol 的鍵', hiddenKeys],
  ['共用的參照', sharedTwice],
  ['循環（物件）', circular],
  ['循環（陣列）', circularArr],
  ['1500 層的物件', () => nested(1500, false)],
  ['1500 層的陣列', () => nested(1500, true)],
  ['十萬層', () => nested(100_000, false)],
  ['特別的字串與數字', () => ({ lone: '\uD800', nul: '\u0000', big: 1e308, tiny: 5e-324, unsafe: 2 ** 53 + 2, neg: -1.5e-7 })],
  ['數字樣的鍵的順序', () => ({ b: 1, 2: 'two', a: 3, 1: 'one', '-1': 'neg' })],
  ['Error', () => ({ e: new RangeError('boom') })],
]

// ===================================================================================================================
// (1) clone ＝ JSON 來回
// ===================================================================================================================

describe('0cc：比較的工具分得出差異（不然下面的「一樣」不算數）', () => {
  it('-0 與 0、NaN、空洞與 undefined、原型、鍵的順序、共用的參照、Map 的內容', () => {
    expect(same(-0, 0)).toBe(false)
    expect(same(NaN, NaN)).toBe(true)
    // eslint-disable-next-line no-sparse-arrays
    expect(same([1, , 3], [1, undefined, 3])).toBe(false)
    expect(same(Object.create(null), {})).toBe(false)
    expect(same({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(false)
    expect(same(sharedTwice(), clone(sharedTwice()))).toBe(false)
    expect(same(sharedTwice(), structuredClone(sharedTwice()))).toBe(true)
    expect(same(new Map([[1, 2]]), new Map([[1, 3]]))).toBe(false)
    expect(same(new Date(0), new Date(1))).toBe(false)
    expect(same(protoKey(), JSON.parse('{"a":1,"__proto__":{"evil":false},"b":[{"__proto__":2}]}'))).toBe(false)
  })
})

describe('0cc：clone 和 JSON 來回完全一樣', () => {
  for (const [name, make] of WEIRD) {
    it(name, () => expectSameOutcome(run(() => clone(make())), run(() => oldClone(make())), name))
  }

  it('隨機的 JSON 資料（fast-check jsonValue）', () => {
    fc.assert(fc.property(fc.jsonValue(), (v) => expectSameOutcome(run(() => clone(v)), run(() => oldClone(v)), 'jsonValue')), { numRuns: 400 })
  })

  it('隨機的任何資料（fast-check anything：含 null 原型、Map、Set、Date、BigInt、包起來的值、typed array、稀疏陣列）', () => {
    const anything = fc.anything({
      withBigInt: true, withBoxedValues: true, withDate: true, withMap: true, withSet: true, withNullPrototype: true,
      withObjectString: true, withTypedArray: true, withSparseArray: true, maxDepth: 5,
    })
    fc.assert(fc.property(anything, (v) => expectSameOutcome(run(() => clone(v)), run(() => oldClone(v)), 'anything')), { numRuns: 400 })
  })

  it('複本和原本沒有共用的物件；改複本不動原本', () => {
    const src = { a: { b: [1, { c: 2 }] }, d: 'x' }
    const out = clone(src)
    expect(out).not.toBe(src)
    expect(out.a).not.toBe(src.a)
    expect(out.a.b).not.toBe(src.a.b)
    ;(out.a.b[1] as { c: number }).c = 9
    expect(src).toEqual({ a: { b: [1, { c: 2 }] }, d: 'x' })
  })
})

// ===================================================================================================================
// (2) structuredCopy ＝ structuredClone
// ===================================================================================================================

describe('0cc：structuredCopy 和 structuredClone 完全一樣（畫面每次刷新的狀態快照）', () => {
  for (const [name, make] of WEIRD) {
    it(name, () => expectSameOutcome(run(() => structuredCopy(make())), run(() => structuredClone(make())), name))
  }

  it('共用的參照與循環照樣保留（和 structuredClone 一樣）', () => {
    const v = sharedTwice() as { a: object; b: object; c: object[] }
    const out = structuredCopy(v)
    expect(out.a).toBe(out.b)
    expect(out.c[0]).toBe(out.a)
    const c = structuredCopy(circular()) as { self: unknown }
    expect(c.self).toBe(c)
  })

  it('undefined 值的鍵、NaN、-0 保留（和 clone 不同）', () => {
    const out = structuredCopy({ u: undefined, n: NaN, z: -0 })
    expect(Object.keys(out)).toEqual(['u', 'n', 'z'])
    expect(Number.isNaN(out.n)).toBe(true)
    expect(Object.is(out.z, -0)).toBe(true)
  })

  it('隨機的 JSON 資料與任何資料（fast-check）', () => {
    fc.assert(fc.property(fc.jsonValue(), (v) => expectSameOutcome(run(() => structuredCopy(v)), run(() => structuredClone(v)), 'jsonValue')), { numRuns: 300 })
    const anything = fc.anything({
      withBigInt: true, withBoxedValues: true, withDate: true, withMap: true, withSet: true, withNullPrototype: true,
      withObjectString: true, withTypedArray: true, withSparseArray: true, maxDepth: 5,
    })
    fc.assert(fc.property(anything, (v) => expectSameOutcome(run(() => structuredCopy(v)), run(() => structuredClone(v)), 'anything')), { numRuns: 300 })
  })

  it('遊戲的狀態（M6 測試世界）：和 structuredClone 一樣', () => {
    const g = M6_SETUPS.quest_demo().game
    passTime(g, 90)
    // 紀錄裡的報告是凍結的、放同一份（v0.1.7 F8）：再 structuredClone 一次拿掉凍結，比的是內容
    expect(same(structuredClone(structuredCopy(g.state)), structuredClone(g.state))).toBe(true)
    expect(structuredCopy(g.state)).not.toBe(g.state)
    expect(structuredCopy(g.state).reports[0]).toBe(g.state.reports[0])
  })

  it('遊戲的狀態是純資料的樹：走快的那條路（不叫 structuredClone）；碰到共用的參照才改叫它', () => {
    const g = M6_SETUPS.quest_demo().game
    passTime(g, 90)
    const spy = vi.spyOn(globalThis, 'structuredClone')
    try {
      structuredCopy(g.state)
      expect(spy).not.toHaveBeenCalled()
      structuredCopy(sharedTwice())
      expect(spy).toHaveBeenCalledTimes(1)
    } finally {
      spy.mockRestore()
    }
  })
})

// ===================================================================================================================
// (3) 交易
// ===================================================================================================================

const PASS_OWNER = 'test_0cc'
interface Seen { before: GameState | undefined; beforeJson: string | undefined; stateIsBefore: boolean }

/**
 * 測試用的功能：time.passed 每次都記下 before（留著參照，事後再看有沒有被改到），並接著提交一份。
 * 接續：旗標 t0cc.n 還沒到 limit 就再走 5 分鐘、旗標加一（所以會一層一層接下去）；bad 的話接續帶一筆不合法的變更。
 */
function passFeature(seen: Seen[], o: { limit?: number; bad?: boolean } = {}): Feature {
  return {
    id: PASS_OWNER,
    install(k) {
      k.hooks.on('time.passed', PASS_OWNER, ({ state, before }) => {
        seen.push({ before, beforeJson: before ? JSON.stringify(before) : undefined, stateIsBefore: before === state })
        const n = typeof state.flags['t0cc.n'] === 'number' ? (state.flags['t0cc.n'] as number) : 0
        if (n >= (o.limit ?? 2)) return []
        const changes: ReportDraft['changes'] = [{ op: 'flag', key: 't0cc.n', value: n + 1 }, { op: 'counter', key: 't0cc.c', delta: 3 }, { op: 'time', minutes: 5 }]
        if (o.bad) changes.push({ op: 'counter', key: 't0cc.c', delta: 0.5 } as never)
        return [{ kind: 'system', action: 'test.0cc.follow', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '接著的一份。' } }]
      })
    },
  }
}
const waitDraft = (minutes: number): ReportDraft => ({ kind: 'action', action: 'test.wait', location: {}, party: [], timeline: [], changes: [{ op: 'time', minutes }, { op: 'flag', key: 't0cc.start', value: true }], outcome: { result: 'ok', summary: '等一下。' } })

/** 提交前的狀態依序 applyReport 每一份報告（以前的 commitTree 就是這樣在 work 上套的）：每一份開始之前的狀態與最後的狀態。 */
function replay(g: Game, from: GameState, reports: readonly Report[]): { befores: string[]; end: GameState } {
  const s = clone(from)
  const befores: string[] = []
  for (const r of reports) {
    befores.push(JSON.stringify(s))
    applyReport(g.k, s, r)
  }
  return { befores, end: s }
}

describe('0cc：交易（試套的結果換進 work）和以前一樣', () => {
  it('提交後的狀態＝提交前的狀態依序套每一份回傳的報告；time.passed 的 before 是那一份開始之前的狀態', () => {
    const seen: Seen[] = []
    const { game: g } = makeGame({ features: [passFeature(seen)] })
    const s0 = clone(g.state)
    const reports = commitReportAll(g.k, g.state, waitDraft(30))
    expect(reports.map((r) => r.action)).toEqual(['test.wait', 'test.0cc.follow', 'test.0cc.follow'])
    const { befores, end } = replay(g, s0, reports)
    expect(JSON.stringify(g.state)).toBe(JSON.stringify(end))
    // 三份都讓時間往前走：三次 time.passed，before 依序是每一份開始之前的狀態；before 不是 state 本身
    expect(seen.map((x) => x.beforeJson)).toEqual(befores)
    expect(seen.every((x) => !x.stateIsBefore)).toBe(true)
  })

  it('before 留著的參照：之後接著提交的、之後的提交、直接改正式的狀態，都改不到它', () => {
    const seen: Seen[] = []
    const { game: g } = makeGame({ features: [passFeature(seen)] })
    commitReportAll(g.k, g.state, waitDraft(30))
    const kept = seen.map((x) => x.before!)
    const keptJson = seen.map((x) => x.beforeJson)
    passTime(g, 60)
    g.state.flags['t0cc.direct'] = 'x'
    ;(g.state.counters as Record<string, number>)['t0cc.c'] = 999
    g.state.time.hour = (g.state.time.hour + 3) % 24
    expect(kept.map((b) => JSON.stringify(b))).toEqual(keptJson)
    // 和正式的狀態沒有共用的物件（第一層的每一個值）；只有整塊凍結共用的任務鏈可以是同一份（dev/adr/0146），而且寫了要丟錯
    for (const b of kept) for (const key of Object.keys(b)) {
      const v = (b as unknown as Rec)[key]
      if (!v || typeof v !== 'object' || (g.state as unknown as Rec)[key] !== v) continue
      expect(key).toBe('chains')
      expect(() => (v as unknown[]).push({}), key).toThrow(TypeError)
    }
  })

  it('不走時間的報告不給 before（time.passed 不跑）；走時間的報告才有', () => {
    const seen: Seen[] = []
    const { game: g } = makeGame({ features: [passFeature(seen)] })
    commitReportAll(g.k, g.state, { ...waitDraft(0), changes: [{ op: 'flag', key: 'x', value: 1 }] })
    expect(seen).toEqual([])
  })

  it('接續的報告不合法：整份不收（ChangeError），狀態和提交前一樣', () => {
    const seen: Seen[] = []
    const { game: g } = makeGame({ features: [passFeature(seen, { bad: true })] })
    const s0 = JSON.stringify(g.state)
    expect(() => commitReportAll(g.k, g.state, waitDraft(30))).toThrow(ChangeError)
    expect(JSON.stringify(g.state)).toBe(s0)
  })

  it('M6 測試世界的一串動作（走路、站位、過時間跨日、開戰前後）：每一步都等於重播回傳的報告；存讀檔的雜湊一樣', () => {
    const g = M6_SETUPS.quest_demo().game
    const steps: Array<[string, () => Report[]]> = [
      ['過 30 分鐘', () => passTime(g, 30)],
      ['過 26 小時（跨日、每日的掛鉤）', () => passTime(g, 26 * 60)],
    ]
    const here = gridHere(g.k, g.state)
    if (here) {
      const walkable: Array<[number, number]> = []
      for (let y = 0; y < here.sheet.h; y++) for (let x = 0; x < here.sheet.w; x++) if (here.sheet.walkable(x, y)) walkable.push([x, y])
      for (const [x, y] of walkable.slice(0, 6)) steps.push([`站到 ${x},${y}`, () => standOn(g, x, y)])
      for (const d of ['east', 'south', 'west', 'north', 'east', 'east'] as const) steps.push([`走 ${d}`, () => g.gridMove(d).reports])
    }
    steps.push(['再過 9 小時', () => passTime(g, 9 * 60)])
    for (const [what, step] of steps) {
      const before = clone(g.state)
      const reports = step()
      expect(JSON.stringify(g.state), what).toBe(JSON.stringify(replay(g, before, reports).end))
    }
    // 存讀檔：讀回來的狀態雜湊一樣
    const raw = g.save()
    const h = stateHash(g.state)
    const loaded = M6_SETUPS.quest_demo().game
    expect(loaded.load(raw)).toBeNull()
    expect(stateHash(loaded.state)).toBe(h)
  })
})
