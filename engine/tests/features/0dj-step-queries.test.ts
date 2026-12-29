// 驗收測試：dev/work/0dj-step-queries.md。走一步之後每步都重問的查詢（帳單預覽的規則表、媒體視圖、小隊列的衍生數值），「結果不能變」：
//   (1) 四個規則表讀取（mech／curtain／away／media，照 0bh）：同一份內容問到同一個凍結的物件；沒有那一筆時共用一份；內建預設與內容那一筆不被凍結、不被改。
//   (2) frozenCopy（核心）：深層凍結的複本，和來源不共用任何一層，來源不被凍結。
//   (3) k.passives.reuseAll：同一份狀態的每一個人在開層時的深度只算一次；不同的狀態物件、帶 tracks、繞回來的（深度不一樣）照算；
//       正式世界走幾步，mediaView 與每個人的全部衍生數值、屬性，包與不包逐項一樣，而且被動效果真的少算。
//   (4) k.passives.isolate：外面的層在裡面都不用；裡面自己開的照常；核心 facilityUsesHere 的守門那一段用它隔開。
//   (5) 嚴格模式：包起來的那一段改了狀態，命中時丟錯；不是嚴格模式照用記下的（呼叫的人負責）。
//   (6) bridgePowerOf（lewd）：等於 bridgeOf(...)[param].power；承受層數（afterglow_cap）照舊。
//   (7) 模組層級可變狀態的清單：新加的要在這裡寫明它為什麼不會讓 reuse／reuseAll 的結果和不包不一樣（必要時用 isolate 隔開）。
// 不變式 2908～2909：reuse／reuseAll 包起來的那一段，結果和不包完全一樣；嚴格模式每一次命中都重算比對。
// 效能的數字不在這裡斷言（機器相關），在 tests/bench/step-queries.bench.test.ts。

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Feature, GameState, Kernel } from '../../src'
import { ATTR_IDS, clone, frozenCopy } from '../../src/core'
import { characterFeature } from '../../src/features/character'
import { CURTAIN_DEFAULT_RULES, curtainRules } from '../../src/features/curtain'
import { DEFAULT_AWAY_RULES, awayRules } from '../../src/features/away'
import { exitDraft } from '../../src/features/home/enter'
import { BRIDGE_PARAMS, bridgeOf, bridgePowerOf, lewdFeature, lewdRules } from '../../src/features/lewd'
import { DEFAULT_GARAGE_RULES, DEFAULT_MECH_RULES, mechRules } from '../../src/features/mech'
import { DEFAULT_MEDIA_RULES, mediaRules } from '../../src/features/media/model'
import { mediaView } from '../../src/features/media/view'
import { skipIntro } from '../../src/features/quest/triggers'
import type { GridDir } from '../../src/core'
import { makeGame } from '../../src/testkit'
import type { Game } from '../../src/shell/game'
import { startFormal } from '../bench/world'

type Rec = Record<string, unknown>

// ===================================================================================================================
// (1) 規則表：四個讀取（照 0bh 的寫法）
// ===================================================================================================================

/** 規則表讀取只問 k.content（有沒有這一種、取 default 那一筆）：用假的內容登錄表就夠。 */
const stubK = (entry: Rec | undefined): never => ({ content: { hasKind: () => true, get: () => entry } }) as never
const frozenDeep = (v: unknown): boolean => v === null || typeof v !== 'object' || (Object.isFrozen(v) && Object.values(v).every(frozenDeep))
const thawedSomewhere = (v: unknown): boolean => v !== null && typeof v === 'object' && (!Object.isFrozen(v) || Object.values(v).some(thawedSomewhere))

const READERS: Array<{ name: string; read: (k: never) => unknown; override: Rec; field: (r: never) => unknown; expected: unknown; defaults: unknown[] }> = [
  { name: 'mechRules', read: (k) => mechRules(k), override: { activate_ap: 4, pilot: { hp: 0.5 } }, field: (r) => (r as { activate_ap: number }).activate_ap, expected: 4, defaults: [DEFAULT_MECH_RULES, DEFAULT_GARAGE_RULES] },
  { name: 'curtainRules', read: (k) => curtainRules(k), override: { invite_days: 5 }, field: (r) => (r as { invite_days: number }).invite_days, expected: 5, defaults: [CURTAIN_DEFAULT_RULES] },
  { name: 'awayRules', read: (k) => awayRules(k), override: { dc_base: 12, work: { hours: 6 } }, field: (r) => (r as { work: { hours: number } }).work.hours, expected: 6, defaults: [DEFAULT_AWAY_RULES] },
  { name: 'mediaRules', read: (k) => mediaRules(k), override: { fame_step: 40 }, field: (r) => (r as { fame_step: number }).fame_step, expected: 40, defaults: [DEFAULT_MEDIA_RULES] },
]

describe('0dj：帳單預覽與媒體視圖用到的規則表照內容那一筆快取', () => {
  for (const r of READERS) {
    describe(r.name, () => {
      it('沒有那一筆：同一個凍結的物件（跨內核共用）', () => {
        const a = r.read(stubK(undefined))
        expect(r.read(stubK(undefined))).toBe(a)
        expect(frozenDeep(a)).toBe(true)
      })
      it('有那一筆：同一筆同一個凍結的物件；空的一筆和預設的內容一樣；寫了的欄位蓋掉預設；另一筆各算各的', () => {
        const e = { id: 'default', ...clone(r.override) }
        const a = r.read(stubK(e)) as Rec
        expect(r.read(stubK(e))).toBe(a)
        expect(frozenDeep(a)).toBe(true)
        expect(r.field(a as never)).toBe(r.expected)
        const blank = { id: 'default' }
        expect(r.read(stubK(blank))).toEqual(r.read(stubK(undefined)))
        expect(r.read(stubK(blank))).not.toBe(r.read(stubK(undefined)))
        const other = { id: 'default', ...clone(r.override) }
        expect(r.read(stubK(other))).not.toBe(a)
        expect(r.read(stubK(other))).toEqual(a)
        // 內容那一筆自己（含巢狀的欄位）沒被凍結、沒被改到
        expect(thawedSomewhere(e)).toBe(true)
        expect(Object.values(e).filter((v) => v !== null && typeof v === 'object').every((v) => !Object.isFrozen(v))).toBe(true)
        expect(e).toEqual({ id: 'default', ...r.override })
      })
      it('內建的預設沒有被凍結（快取的是另一份）', () => {
        r.read(stubK(undefined))
        r.read(stubK({ id: 'default', ...clone(r.override) }))
        for (const d of r.defaults) {
          expect(Object.isFrozen(d)).toBe(false)
          expect(Object.values(d as Rec).filter((v) => v !== null && typeof v === 'object').some((v) => Object.isFrozen(v))).toBe(false)
        }
      })
      it('回傳的物件唯讀：改它會丟錯', () => {
        const a = r.read(stubK(undefined)) as Rec
        expect(() => { a.__x = 1 }).toThrow()
      })
    })
  }

  it('mechRules：整備與備援路線那一半（garage_rules）也在同一份裡，也凍結', () => {
    const a = mechRules(stubK(undefined)) as unknown as Rec
    for (const key of Object.keys(DEFAULT_GARAGE_RULES)) expect(a[key]).toEqual((DEFAULT_GARAGE_RULES as unknown as Rec)[key])
    expect(frozenDeep(a)).toBe(true)
  })
})

// ===================================================================================================================
// (2) frozenCopy
// ===================================================================================================================

describe('0dj：frozenCopy', () => {
  it('和 structuredClone 的結果一樣、深層凍結、不和來源共用任何一層、來源不被凍結', () => {
    const src = { a: 1, b: [1, { c: 'x' }], d: { e: { f: [2, 3] } }, g: null as null | number }
    const out = frozenCopy(src)
    expect(out).toEqual(structuredClone(src))
    expect(frozenDeep(out)).toBe(true)
    expect(out).not.toBe(src)
    expect(out.b).not.toBe(src.b)
    expect(out.b[1]).not.toBe(src.b[1])
    expect(out.d.e).not.toBe(src.d.e)
    expect(thawedSomewhere(src)).toBe(true)
    expect(Object.isFrozen(src.d.e.f)).toBe(false)
    src.d.e.f.push(4)
    expect(out.d.e.f).toEqual([2, 3])
  })
  it('純量照回', () => {
    expect(frozenCopy(3)).toBe(3)
    expect(frozenCopy('s')).toBe('s')
    expect(frozenCopy(null)).toBe(null)
  })
})

// ===================================================================================================================
// (3)～(5) reuseAll／isolate／嚴格模式：最小的遊戲加測試自己的被動效果來源
// ===================================================================================================================

type Passives = Kernel['passives']
// 間諜在每一項結束時還原（mockRestore 會清掉記下的呼叫，所以斷言完才還原）
afterEach(() => { vi.restoreAllMocks() })
const computeSpy = (k: Kernel) => vi.spyOn(k.passives as unknown as { compute: (...a: unknown[]) => unknown }, 'compute')

/**
 * 兩個人（主角與 'b'）；來源：旗標 t0dj.boost 開著時加 2（讀狀態）；loop 時另一個來源自己又問同一個人的被動效果（繞回來，深度 1）。
 * 數 compute 次數的用不嚴格的（嚴格模式命中時重算，來源繞回來的那一次 of() 照樣經 compute）。
 */
function tiny(o: { strict?: boolean; loop?: boolean } = {}): { g: Game; k: Kernel; s: GameState } {
  const { game } = makeGame()
  const k = game.k
  ;(k as { strict: boolean }).strict = o.strict ?? false
  const s = game.state
  s.actors.b = { ...clone(s.actors[s.pc!]!), id: 'b' }
  k.passives.register('test_0dj', 'perk', (state) => [{ stat: 'carry_cap', amount: state.flags['t0dj.boost'] ? 2 : 1 }])
  if (o.loop ?? true) k.passives.register('test_0dj_loop', 'quirk', (state, actor) => (k.passives.of(state, actor).length > 5 ? [{ stat: 'carry_cap', amount: 9 }] : []))
  return { g: game, k, s }
}
const mine = (list: ReturnType<Passives['of']>) => list.find((e) => e.owner === 'test_0dj')

describe('0dj：k.passives.reuseAll', () => {
  it('同一份狀態的每一個人只算一次（開層時的深度）；結果和不包一樣', () => {
    const { k, s } = tiny()
    const pc = s.pc!
    const ask = () => [k.passives.of(s, pc), k.passives.of(s, 'b'), k.passives.of(s, pc), k.passives.of(s, 'b')]
    const plain = ask()
    const spy = computeSpy(k)
    const wrapped = k.passives.reuseAll(s, ask)
    // 每個人第一次：深度 0 算一次＋來源繞回來的深度 1 算一次；第二次命中
    expect(spy).toHaveBeenCalledTimes(4)
    spy.mockClear()
    ask()
    expect(spy).toHaveBeenCalledTimes(8)
    expect(wrapped).toEqual(plain)
    // 回的陣列是新的（呼叫的人改陣列不會影響下一次）
    k.passives.reuseAll(s, () => {
      const a = k.passives.of(s, pc)
      a.push(a[0]!)
      expect(k.passives.of(s, pc)).toEqual(plain[0])
    })
  })

  it('不同的狀態物件不共用（另一份狀態照算，看得到自己的旗標）', () => {
    const { k, s } = tiny()
    const other = clone(s)
    other.flags['t0dj.boost'] = true
    const spy = computeSpy(k)
    const [a, b] = k.passives.reuseAll(s, () => [k.passives.of(s, s.pc!), k.passives.of(other, s.pc!)])
    expect(mine(a!)).toMatchObject({ amount: 1 })
    expect(mine(b!)).toMatchObject({ amount: 2 })
    expect(spy.mock.calls.length).toBe(4)
  })

  it('帶 tracks 的照算、不記；也不會頂替不帶 tracks 的', () => {
    const { k, s } = tiny()
    const spy = computeSpy(k)
    k.passives.reuseAll(s, () => {
      k.passives.of(s, s.pc!)
      const before = spy.mock.calls.length
      k.passives.of(s, s.pc!, { load: 3 } as never)
      k.passives.of(s, s.pc!, { load: 3 } as never)
      expect(spy.mock.calls.length - before).toBe(4)
      const again = spy.mock.calls.length
      k.passives.of(s, s.pc!)
      expect(spy.mock.calls.length).toBe(again)
    })
  })

  it('fn 丟錯時層會收掉（之後的 of() 照算）', () => {
    const { k, s } = tiny()
    expect(() => k.passives.reuseAll(s, () => { k.passives.of(s, s.pc!); throw new Error('x') })).toThrow('x')
    const spy = computeSpy(k)
    k.passives.of(s, s.pc!)
    k.passives.of(s, s.pc!)
    expect(spy.mock.calls.length).toBe(4)
  })

  it('巢狀：裡面的 reuse（單一個人）先用；reuseAll 的層照樣對得上別人', () => {
    const { k, s } = tiny()
    const spy = computeSpy(k)
    k.passives.reuseAll(s, () => {
      k.passives.of(s, 'b')
      k.passives.reuse(s, s.pc!, () => {
        k.passives.of(s, s.pc!)
        k.passives.of(s, s.pc!)
        k.passives.of(s, 'b')
      })
      k.passives.of(s, s.pc!)
    })
    // b：2（第一次）＋ 0（命中外層）；pc：2（裡面那層第一次）＋ 0（命中）＋ 2（外層第一次：裡面那層記的不帶出來）
    expect(spy.mock.calls.length).toBe(6)
  })
})

describe('0dj：k.passives.isolate', () => {
  it('外面開的層在裡面都不用、裡面算的也不記到外面；裡面自己開的照常', () => {
    const { k, s } = tiny()
    const spy = computeSpy(k)
    k.passives.reuseAll(s, () => {
      k.passives.of(s, s.pc!) // 2
      k.passives.isolate(() => {
        k.passives.of(s, s.pc!) // 2：不用外面的
        k.passives.reuseAll(s, () => {
          k.passives.of(s, 'b') // 2
          k.passives.of(s, 'b') // 0：裡面自己開的照常
        })
      })
      k.passives.of(s, s.pc!) // 0：外面的照用
      k.passives.of(s, 'b') // 2：裡面算的沒記到外面
    })
    expect(spy.mock.calls.length).toBe(8)
  })

  it('沒有任何層時直接執行、回 fn 的值；丟錯照丟', () => {
    const { k } = tiny()
    expect(k.passives.isolate(() => 7)).toBe(7)
    expect(() => k.passives.isolate(() => { throw new Error('y') })).toThrow('y')
  })

  it('核心 facilityUsesHere 的重入守門（depth）開著的那一段用 isolate 隔開', () => {
    const src = readFileSync(fileURLToPath(new URL('../../src/core/grid/facility.ts', import.meta.url)), 'utf8')
    const body = src.slice(src.indexOf('export function facilityUsesHere'))
    expect(body.indexOf('depth += 1')).toBeGreaterThan(0)
    expect(body.indexOf('k.passives.isolate(')).toBeGreaterThan(body.indexOf('depth += 1'))
    expect(body.indexOf('k.passives.isolate(')).toBeLessThan(body.indexOf('depth -= 1'))
  })
})

describe('0dj：嚴格模式下 reuse／reuseAll 的命中重算比對', () => {
  it('包起來的那一段改了狀態：命中時丟錯（訊息說明原因）', () => {
    const { k, s } = tiny({ strict: true })
    expect(() => k.passives.reuseAll(s, () => {
      k.passives.of(s, s.pc!)
      s.flags['t0dj.boost'] = true
      return k.passives.of(s, s.pc!)
    })).toThrow(/reuse 記下的 .* 的被動效果和重算的不一樣/)
    delete s.flags['t0dj.boost']
    expect(() => k.passives.reuse(s, s.pc!, () => {
      k.passives.of(s, s.pc!)
      s.flags['t0dj.boost'] = true
      return k.passives.of(s, s.pc!)
    })).toThrow(/isolate/)
  })

  it('不是嚴格模式：照用記下的（呼叫的人負責 fn 不改狀態）；命中不重算', () => {
    const { k, s } = tiny()
    const build = vi.spyOn(k.passives as unknown as { build: (...a: unknown[]) => unknown }, 'build')
    const [a, b] = k.passives.reuseAll(s, () => {
      const first = k.passives.of(s, s.pc!)
      s.flags['t0dj.boost'] = true
      return [first, k.passives.of(s, s.pc!)]
    })
    expect(b).toEqual(a)
    expect(build.mock.calls.length).toBe(2)
  })

  it('嚴格模式命中時重算不算進 compute 的次數（0cc 數的是真的少算了幾次）；不改狀態的照常命中、結果一樣', () => {
    const { k, s } = tiny({ strict: true, loop: false })
    const spy = computeSpy(k)
    const build = vi.spyOn(k.passives as unknown as { build: (...a: unknown[]) => unknown }, 'build')
    const [a, b] = k.passives.reuseAll(s, () => [k.passives.of(s, s.pc!), k.passives.of(s, s.pc!)])
    expect(b).toEqual(a)
    expect(mine(a!)).toMatchObject({ amount: 1 })
    expect(spy.mock.calls.length).toBe(1)
    expect(build.mock.calls.length).toBe(2)
  })
})

// ===================================================================================================================
// (3) 正式世界：mediaView 與每個人的全部衍生數值
// ===================================================================================================================

/** reuseAll 換成「直接跑 fn」時的結果。 */
function withoutReuseAll<T>(k: Kernel, f: () => T): T {
  const p = k.passives as unknown as { reuseAll: Passives['reuseAll'] }
  const orig = p.reuseAll
  p.reuseAll = ((_s: GameState, fn: () => unknown) => fn()) as Passives['reuseAll']
  try {
    return f()
  } finally {
    p.reuseAll = orig
  }
}

type Outcome = { ok: true; v: unknown } | { ok: false; error: string }
const run = (f: () => unknown): Outcome => {
  try {
    return { ok: true, v: f() }
  } catch (e) {
    return { ok: false, error: String((e as Error).message) }
  }
}

/** 隊伍裡每個人所有會經過被動效果的數字。 */
function sheets(k: Kernel, state: GameState): Rec {
  const statIds = [...(k.stats as unknown as { stats: Map<string, unknown> }).stats.keys()].sort()
  return Object.fromEntries(state.party.map((actor) => [actor, {
    attrs: Object.fromEntries(ATTR_IDS.map((a) => [a, run(() => k.stats.effectiveAttr(state, actor, a))])),
    stats: Object.fromEntries(statIds.map((id) => [id, run(() => k.stats.stat(state, actor, id))])),
    parts: Object.fromEntries(['max_hp', 'load_cap', 'afterglow_cap'].filter((id) => k.stats.hasStat(id)).map((id) => [id, run(() => k.stats.statParts(state, actor, id))])),
    of: run(() => k.passives.of(state, actor)),
  }]))
}

describe('0dj：正式世界走幾步，包與不包逐項一樣（嚴格模式：每一次命中都重算比對）', () => {
  it('mediaView、隊伍每個人的全部衍生數值與屬性；被動效果真的少算', () => {
    const g = startFormal('hive')
    ;(g.k as { strict: boolean }).strict = true
    g.commit(exitDraft(g.k, g.state))
    try { g.commit(skipIntro(g.k, g.state)) } catch { /* 沒有開頭那一幕就算了 */ }
    expect(g.gridView()).toBeTruthy()
    const dirs: GridDir[] = ['east', 'south', 'west', 'north']
    let walked = 0
    for (let i = 0; i < 16 && walked < 4; i++) {
      const moves = g.gridView()?.moves
      if (!moves) break
      const d = dirs.find((x) => moves[x] === null)
      if (!d || g.gridMove(d).status !== 'applied') continue
      walked++
      const fast = mediaView(g.k, g.state)
      expect(fast).toEqual(withoutReuseAll(g.k, () => mediaView(g.k, g.state)))
      expect(g.k.passives.reuseAll(g.state, () => sheets(g.k, g.state))).toEqual(sheets(g.k, g.state))
    }
    expect(walked).toBeGreaterThan(0)
    // 數次數用不嚴格的（嚴格模式命中時的重算裡，來源繞回來的 of() 照樣經 compute）
    ;(g.k as { strict: boolean }).strict = false
    const spy = computeSpy(g.k)
    withoutReuseAll(g.k, () => mediaView(g.k, g.state))
    const slow = spy.mock.calls.length
    spy.mockClear()
    mediaView(g.k, g.state)
    const fast = spy.mock.calls.length
    expect(fast).toBeLessThan(slow)
  }, 60_000)
})

// ===================================================================================================================
// (6) bridgePowerOf
// ===================================================================================================================

describe('0dj：bridgePowerOf（承受層數只算耐受這一項）', () => {
  const BOOST: Feature = {
    id: 'test_0dj_boost',
    install(k: Kernel) {
      for (const p of BRIDGE_PARAMS) k.stats.addStatProvider(`bridge_${p}`, 'test', (state) => (state.flags[`boost.${p}`] ? [{ label: '義體', value: Number(state.flags[`boost.${p}`]), source: 'gear' }] : []))
    },
  }
  const game = (bridge: Record<string, number> | null) =>
    makeGame({ features: [lewdFeature, characterFeature, BOOST], pc: { ext: { bridge } } }).game

  it('四項、各種基本值與來源：等於 bridgeOf 的效力；承受層數 = 3 + ⌊耐受效力 ÷ 每層⌋', () => {
    for (const base of [0, 39, 40, 99, 100]) {
      for (const boost of [0, -60, 25, 130]) {
        const g = game({ sensitivity: base, tolerance: base, craving: base, docility: base })
        for (const p of BRIDGE_PARAMS) g.state.flags[`boost.${p}`] = boost
        const view = bridgeOf(g.k, g.state, g.state.pc!)!
        for (const p of BRIDGE_PARAMS) expect(bridgePowerOf(g.k, g.state, g.state.pc!, p), `${p} ${base} ${boost}`).toBe(view[p].power)
        expect(g.k.stats.stat(g.state, g.state.pc!, 'afterglow_cap')).toBe(3 + Math.floor(view.tolerance.power / lewdRules(g.k).tolerance_per_layer))
      }
    }
  })

  it('沒有橋、沒有這個人：null；承受層數維持基礎 3', () => {
    const g = game(null)
    expect(bridgePowerOf(g.k, g.state, g.state.pc!, 'tolerance')).toBeNull()
    expect(bridgePowerOf(g.k, g.state, 'nobody', 'tolerance')).toBeNull()
    expect(g.k.stats.stat(g.state, g.state.pc!, 'afterglow_cap')).toBe(3)
  })
})

// ===================================================================================================================
// (7) 模組層級可變狀態的清單
// ===================================================================================================================

const CACHE = '依物件身分（內容那一筆、內核、地圖、字串）的快取：同一個鍵永遠算出同一個值'
const REGISTRY = '依內核的登錄或設定（功能安裝、內容載入、設定頁）：一段唯讀的查詢當中不會變'
const BATTLE = '戰鬥進行中的守門或記錄，鍵是戰鬥的回合、單位或攻擊：被動效果的來源只拿到狀態與角色，讀不到'
const LOADTIME = '模組載入時填好（或第一次用到才組），之後不改'

/**
 * engine/src 裡模組層級（檔案最外層）的 let 與「空的 new Set／Map／WeakSet／WeakMap」，每一個都要說明它為什麼不會讓
 * k.passives.reuse／reuseAll 包起來的結果和不包不一樣。會在「沒有人正在算被動效果」時開關、又會讓被動效果的來源讀到不一樣的守門，
 * 要用 k.passives.isolate 把開著的那一段隔開（例：core/grid/facility.ts 的 depth）。
 * 名字是 *_DEFAULT（第一次用到才組的凍結預設）與 *_BY_ENTRY（照內容那一筆的快取）的照規則放行。
 */
const GUARDS: Record<string, string> = {
  'shell/arrival.ts:arrived': '到了之後的狀態的暫存（鍵是草稿，草稿丟掉就沒了；4399）：只有寫正文的外殼讀，被動效果的來源讀不到',
  'shell/game.ts:REPORT_INDEX': '日誌問正文狀態的索引（鍵是那一份狀態的 reports 陣列，狀態一換就是新的；fix-v014 P6）：只有外殼的 textInfo／textMissing 讀，被動效果的來源讀不到',
  'shell/game.ts:CHAIN_INDEX': '同上（鍵是 chains 陣列；fix-v014 P6）',
  'shell/ai/net.ts:pinned': '重寫過去的報告時釘住的網內地點（鍵是那一次另做的那一份狀態；v0.1.8 F3）：只有外殼組提示詞時讀，被動效果的來源讀不到',
  'shell/past.ts:infos': '同上：那一份狀態照得準哪些（住處、格子上的人；v0.1.8 F3）',
  'core/grid/facility.ts:depth': 'facilityUsesHere 的重入守門：開著的那一段用 k.passives.isolate 隔開（0dj）',
  'features/gear/weight.ts:computing': '超重的守門：只在 gear 的被動效果來源裡開（那時這個人正在算被動效果，深度表和開層時不一樣，不會命中也不會記）',
  'features/tuning/battle.ts:echoing': '共鳴連鎖的守門：只在戰鬥的結算裡開，被動效果的來源讀不到',
  'features/opinion/when.ts:dynamic': LOADTIME,
  'features/lore/zh.ts:MAP': LOADTIME,
  'features/scene/model.ts:MODES': REGISTRY,
  'features/cyberware/battle.ts:CTX': REGISTRY,
  'features/director/model.ts:bodyChecks': REGISTRY,
  'features/director/pool.ts:pooled': '標記合成的候選（產生時記下那一筆，之後不改）',
  'features/quest/convert.ts:MERGED': CACHE,
  'shell/image/versions.ts:saving': '圖庫存版本的排隊（依存放與鍵記）：只有外殼的生圖讀，被動效果的來源讀不到',
  'shell/ai/net.ts:afterStates': '寫正文問網內地點時，套過草稿的那一份狀態（依草稿物件的身分記，同一份狀態才用；外殼的 AI 輸入，不在被動效果的來源裡）（0cv）',
  'features/quest/convert.ts:WRITERS': CACHE,
  'features/quest/start.ts:STARTS': CACHE,
  'features/quest/start.ts:TAGLESS_STARTS': CACHE,
  'features/quest/nodes.ts:cache': CACHE,
  'features/quest/views.ts:MIDDLE': CACHE + '（鍵是那一張圖的定義，只看版面）',
  'features/gear/model.ts:clothingBps': CACHE,
  'features/fixer/reach.ts:planCache': CACHE,
  'features/perks/index.ts:grantLines': CACHE,
  'features/abilities/outside.ts:cache': CACHE,
  'studio/schema/check.ts:REGEX_CACHE': CACHE,
  'studio/schema/conds.ts:storyRows': CACHE,
  'features/combat/ops.ts:sharedNatural': BATTLE,
  'features/netcombat/marks.ts:pouring': BATTLE,
  'features/netcombat/marks.ts:stacking': BATTLE,
  'features/abilities/link.ts:settling': BATTLE,
  'features/abilities/link.ts:sharing': BATTLE,
  'features/abilities/ward.ts:firing': BATTLE,
  'features/abilities/social.ts:pendingMove': BATTLE,
  'features/abilities/reactions.ts:pendingMiss': BATTLE,
  'features/enemies/bind.ts:armed': BATTLE,
  'features/enemies/forms.ts:cursors': BATTLE,
  'features/mech/traits.ts:TOUGH': BATTLE,
  'shell/ai/sceneChains.ts:sceneStates': '外殼在功能之上（被動效果的來源 import 不到）：記 AI 鏈的報告對應',
  'shell/ai/eventGate.ts:castStates': '外殼在功能之上（被動效果的來源 import 不到）：記 AI 鏈的報告對應',
  'testkit/people.ts:allowed': '測試工具',
  // 0kt（測試加速）：testkit 的 dataRules 快取，和一局的狀態無關
  'testkit/scenarios.ts:DATA_RULES': '測試工具：dataRules 的結果（鍵是功能的物件身分與 districtStates；從不變的 CORE_PACK 濾出來的）',
  'testkit/scenarios.ts:CORE_NODES': '測試工具：CORE_PACK 裡的物件（第一次用到才收，之後不變；dataRules 只凍結自己做出來的）',
  'testkit/scenarios.ts:FEATURE_NO': '測試工具：功能物件的流水號（dataRules 快取的鍵）',
  'testkit/scenarios.ts:featureCount': '測試工具：功能物件流水號的下一號',
  // 0km 之後新增的四個 WeakMap（原本漏登，測試紅）：
  'core/battle/run.ts:STRIKE_SHARE': '範圍攻擊的一擊共用的傷害骰，鍵是那一擊的 opts（0km-W1 G3）：只在戰鬥結算裡設與讀，被動效果的來源讀不到；opts 用完就沒人引用',
  'features/guides/index.ts:issued': '一次提交（同一份複製的狀態）裡已交出去的指南：鍵是複製的狀態，只在 report.after 掛點用，不在被動效果的來源裡',
  'features/leads/pool.ts:cellCache': CACHE + '（鍵是內容載入的那一份，格子表載入後不變）',
  // v0.1.7 E-13（越玩越慢）：日誌的封存與報告只凍結、登記、記文字，不改內容
  'core/util/clone.ts:SHARED': '複製時哪些物件放同一份的登記（只加，登記的當下每一層都凍結）：放同一份或逐筆複製，讀到的內容一樣，被動效果的來源算出來的結果不變',
  'shell/save.ts:entryTexts': '封存的一筆、凍結的一份報告寫成的文字（鍵是那一個凍結的物件，內容不會變）：只有存檔時讀，外殼在功能之上，被動效果的來源讀不到',
  'features/quest/convert.ts:COMMISSION_FLAGS': CACHE + '（鍵是內核，事件清單換了就重算）',
}

const SRC = fileURLToPath(new URL('../../src/', import.meta.url))
const LET = /^(?:export )?let (\w+)/
const EMPTY_NEW = /^(?:export )?const (\w+)(?:: [^=]+)? = new (?:Set|Map|WeakSet|WeakMap)(?:<.*>)?\(\)\s*$/

function tsFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? tsFiles(p) : n.endsWith('.ts') ? [p] : []
  })
}

describe('0dj：模組層級的可變狀態都說明了它不影響 reuse／reuseAll', () => {
  const found = new Map<string, string>()
  for (const file of tsFiles(SRC)) {
    const rel = relative(SRC, file).split('\\').join('/')
    readFileSync(file, 'utf8').split('\n').forEach((line) => {
      const m = LET.exec(line) ?? EMPTY_NEW.exec(line)
      if (m) found.set(`${rel}:${m[1]}`, line.trim())
    })
  }

  it('每一個都在清單裡，或照名字的規則放行（*_DEFAULT 是 let 的凍結預設、*_BY_ENTRY 是 WeakMap）', () => {
    const unexplained = [...found].filter(([key, line]) => {
      if (GUARDS[key]) return false
      const name = key.slice(key.lastIndexOf(':') + 1)
      if (/_DEFAULT$/.test(name) && LET.test(line) && /\| undefined$/.test(line)) return false
      if (/_BY_ENTRY$/.test(name) && /new WeakMap</.test(line)) return false
      return true
    }).map(([key, line]) => `${key}　${line}`)
    expect(unexplained, '新的模組層級狀態：在 GUARDS 寫明它為什麼不影響 k.passives.reuse／reuseAll（必要時用 k.passives.isolate 隔開開著的那一段）').toEqual([])
  })

  it('清單裡沒有已經不存在的', () => {
    expect(Object.keys(GUARDS).filter((key) => !found.has(key))).toEqual([])
  })
})
