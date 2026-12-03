// 邊界測試：M6 的劇情計數器（DATA 14.8、14.12；dev/adr/0021 第四節、W38）與延遲的世界結果（DATA 第 4 節 later；ADR 0021 第五節、W43、W44）。
// cpp-tester-boundary 寫的；邊界表在這一次的回報裡，這裡留和這一份有關的幾列：
//
// | # | 數值或條件 | 範圍 | 出處 | 測的點 |
// |---|---|---|---|---|
// | S1 | 計數器的範圍 | wall −6～12、hizakura −3～3、contract −3～3、truth 0～6 | DATA 14.8 | 上限−1→上限（applied 1）、在上限再 +1（applied 0、照記）、下限−1、零；內建一次給 +20 也夾住 |
// | S2 | 一般的 counter 變更碰 story: | 整筆拒絕 | DATA 14.8「存放」 | story:wall ±1、story:新的鍵 |
// | S3 | story_counter 變更的格式 | applied 與 delta 同號或 0、不比 delta 大；min < max；套用時再夾一次 | DATA 14.8；核心 coreChanges | applied 反號、|applied| > |delta|、min = max、applied 超過範圍 |
// | S4 | counter_log | 最多 50 筆，留最新的 | DATA 14.8「記錄」 | 49、50、51、80 筆 |
// | S5 | 性質 | 任意的一串推動：值永遠在範圍；log 裡 applied 的合計 ＝ 現值 − 起始值（log 沒滿時） | DATA 14.8 | fast-check |
// | S6 | 任務點的單次量 | 每個計數器每次 |delta| ≤ 2、不能是 0；計數器要宣告；requires 的 min／max／eq 在範圍內 | DATA 14.8、14.12 | ±2、±3、0、沒宣告、eq 13 |
// | L1 | later 的時間 | after_hours 0 擋、0.0167（1 分鐘）～8760；at 指到已開始的時段整筆不排 | DATA 第 4 節；later/model | 0、−1、8760、8761 |
// | L2 | later 只生效一次 | 快轉、分段走、睡覺都一次 | ADR 0021 第五節 | 性質：同一筆排程，任意切法走到同一刻，結果（狀態雜湊）一樣 |
// | L3 | requires 到時才查 | 不成立整筆作廢、重複的那一串結束 | W43 | 旗標在生效前一刻拿掉 |
// | L4 | repeat_days | 1～365；只有帶 repeat_days 的收 effects、而且只收 affinity | W43 | 0、1、365、366；effects 帶 cash |
// | L5 | 排程的上限 | 200 筆；第 201 筆整筆不排並提醒 | later/model MAX_QUEUE | 199、200、201 |

import { describe, expect, it, vi } from 'vitest'
import fc from 'fast-check'
import type { Change, EffectCtx, Report } from '../../src'
import { clone, effectCtx, storyCounter, storyCounterProblems } from '../../src'
import { M6_HEBO, M6_QUEST, M6_SETUPS, m6Content } from '../../src/testkit'
import { stateHash } from '../../src/testkit/repro'
import { questProblems } from '../../src/features/quest'
import { readStore } from '../../src/features/quest/model'
import { LATER_MAX_QUEUE, pendingLater } from '../../src/features/later'

vi.setConfig({ testTimeout: 240_000 })

type G = ReturnType<typeof M6_SETUPS.quest_demo>['game']
const put = (g: G, changes: Change[], action = 'test.setup'): Report[] =>
  g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試用的提交。' } })
const builtin = (g: G): EffectCtx => effectCtx(g.k, g.state, { source: 'builtin' })
function fx(g: G, list: Array<Record<string, unknown>>) {
  const r = g.k.effects.resolve(list, builtin(g))
  if (r.errors.length === 0 && r.changes.length > 0) put(g, r.changes, 'test.fx')
  return r
}
const push = (g: G, id: string, d: number) => fx(g, [{ kind: 'counters', values: { [id]: d } }])
const log = (g: G) => readStore(g.state).counter_log
const RANGES: Record<string, [number, number]> = { wall: [-6, 12], hizakura: [-3, 3], contract: [-3, 3], truth: [0, 6] }
const commitThrows = (g: G, changes: Change[]): string => {
  try { put(g, changes) } catch (e) { return (e as Error).message }
  return ''
}

describe('邊界 S1、S2：劇情計數器的範圍與保護（DATA 14.8）', () => {
  for (const [id, [min, max]] of Object.entries(RANGES)) {
    it(`${id}（${min}～${max}）：上限−1 +1 → 上限、applied 1；在上限 +1 → applied 0 照記；下限 −1 → applied 0；內建一次 +20／−20 也夾住`, () => {
      const g = M6_SETUPS.quest_demo().game
      push(g, id, max - 1 - storyCounter(g.state, id))
      push(g, id, 1)
      expect(storyCounter(g.state, id)).toBe(max)
      expect(log(g).at(-1)).toMatchObject({ id, applied: 1 })
      push(g, id, 1)
      expect(storyCounter(g.state, id)).toBe(max)
      expect(log(g).at(-1)).toMatchObject({ id, applied: 0 })
      push(g, id, -20)
      expect(storyCounter(g.state, id)).toBe(min)
      push(g, id, -1)
      expect(storyCounter(g.state, id)).toBe(min)
      expect(log(g).at(-1)).toMatchObject({ id, applied: 0 })
      push(g, id, 20)
      expect(storyCounter(g.state, id)).toBe(max)
    })
  }

  it('一般的 counter 變更碰 story: 開頭的鍵（已有的、新的）整筆拒絕；別的鍵照常', () => {
    const g = M6_SETUPS.quest_demo().game
    expect(commitThrows(g, [{ op: 'counter', key: 'story:wall', delta: 1 } as unknown as Change])).toMatch(/劇情計數器只能用效果 counters 改/)
    expect(commitThrows(g, [{ op: 'counter', key: 'story:brand_new', delta: -1 } as unknown as Change])).toMatch(/劇情計數器只能用效果 counters 改/)
    expect(storyCounter(g.state, 'wall')).toBe(0)
    expect(commitThrows(g, [{ op: 'counter', key: 'sleeps:1', delta: 1 } as unknown as Change])).toBe('')
  })
})

describe('邊界 S3：story_counter 變更的格式（核心；DATA 14.8）', () => {
  const ok = { id: 'wall', delta: 2, applied: 2, min: -6, max: 12 }
  it('合格的；applied 0 合格（已在邊界照記）', () => {
    expect(storyCounterProblems(ok)).toEqual([])
    expect(storyCounterProblems({ ...ok, applied: 0 })).toEqual([])
    expect(storyCounterProblems({ ...ok, delta: -2, applied: -1 })).toEqual([])
  })
  it('applied 反號、比 delta 大、delta 0、min = max、min > max、id 帶 story: 都擋', () => {
    expect(storyCounterProblems({ ...ok, applied: -1 }).join()).toMatch(/同號/)
    expect(storyCounterProblems({ ...ok, applied: 3 }).join()).toMatch(/同號|不能比/)
    expect(storyCounterProblems({ ...ok, delta: 0, applied: 0 }).join()).toMatch(/delta/)
    expect(storyCounterProblems({ ...ok, min: 5, max: 5 }).join()).toMatch(/min/)
    expect(storyCounterProblems({ ...ok, min: 6, max: 5 }).join()).toMatch(/min/)
    expect(storyCounterProblems({ ...ok, id: 'story:wall' }).join()).toMatch(/id/)
  })
  it('套用時再夾一次：在 11 寫 applied 2（範圍 −6～12）→ 12', () => {
    const g = M6_SETUPS.quest_demo().game
    push(g, 'wall', 11)
    put(g, [{ op: 'story_counter', ...ok } as unknown as Change])
    expect(storyCounter(g.state, 'wall')).toBe(12)
  })
})

describe('邊界 S4、S5：counter_log 與性質', () => {
  it('counter_log 最多 50 筆、留最新的：49、50、51、80 筆', () => {
    const g = M6_SETUPS.quest_demo().game
    let n = 0
    for (const want of [49, 50, 51, 80]) {
      while (n < want) { fx(g, [{ kind: 'counters', values: { truth: n % 2 === 0 ? 1 : -1 }, source: `s${n}` }]); n++ }
      const l = log(g)
      expect(l.length, `${want} 筆`).toBe(Math.min(50, want))
      expect(l.at(-1)!.source).toBe(`s${want - 1}`)
      expect(l[0]!.source).toBe(`s${Math.max(0, want - 50)}`)
    }
  })

  it('性質：任意的一串推動（一個效果裡多個計數器、同一個計數器在同一批多筆）→ 值永遠在範圍；log 的 applied 合計 ＝ 現值（起始 0）', () => {
    const idArb = fc.constantFrom(...Object.keys(RANGES))
    const stepArb = fc.array(fc.tuple(idArb, fc.integer({ min: -9, max: 9 }).filter((d) => d !== 0)), { minLength: 1, maxLength: 3 })
    fc.assert(fc.property(fc.array(stepArb, { minLength: 1, maxLength: 12 }), (steps) => {
      const g = M6_SETUPS.quest_demo().game
      for (const batch of steps) {
        // 同一批多個 counters 效果（同一個計數器可能出現兩次）
        fx(g, batch.map(([id, d]) => ({ kind: 'counters', values: { [id]: d } })))
        for (const [id, [min, max]] of Object.entries(RANGES)) {
          const v = storyCounter(g.state, id)
          expect(v).toBeGreaterThanOrEqual(min)
          expect(v).toBeLessThanOrEqual(max)
        }
      }
      if (log(g).length < 50) {
        for (const id of Object.keys(RANGES)) expect(log(g).filter((e) => e.id === id).reduce((s, e) => s + e.applied, 0), id).toBe(storyCounter(g.state, id))
      }
    }), { numRuns: 30 })
  })
})

describe('邊界 S6：任務點的計數器（DATA 14.8「單次的量」、14.12）', () => {
  const quest = (patch: (q: Record<string, unknown>) => void) => {
    const q = structuredClone((m6Content().quest as Array<Record<string, unknown>>).find((x) => x.id === M6_QUEST)!)
    patch(q)
    return q
  }
  const node = (q: Record<string, unknown>, id: string) => (q.nodes as Array<Record<string, unknown>>).find((n) => n.id === id)!
  const problems = (q: Record<string, unknown>) => {
    const g = M6_SETUPS.quest_demo().game
    return questProblems(g.k, q).join('\n')
  }
  it('success.counters：±2 收、±3 擋、0 擋（要不動就不寫）', () => {
    for (const [d, bad] of [[2, false], [-2, false], [3, true], [-3, true], [0, true]] as const) {
      const p = problems(quest((q) => { (node(q, 'key').success as Record<string, unknown>).counters = { truth: d } }))
      if (bad) expect(p, `delta ${d}`).toMatch(/counters/)
      else expect(p, `delta ${d}`).toBe('')
    }
  })
  it('同一個結果的 counters 與 effects 的 counters 合計 3：擋', () => {
    const p = problems(quest((q) => { (node(q, 'key').success as Record<string, unknown>).effects = [{ kind: 'counters', values: { truth: 2 } }] }))
    expect(p).toMatch(/counters\.truth/)
  })
  it('沒宣告的計數器擋；requires 的 eq 超出範圍（truth eq 7）擋、eq 6 收', () => {
    expect(problems(quest((q) => { (node(q, 'key').success as Record<string, unknown>).counters = { nope: 1 } }))).toMatch(/nope/)
    expect(problems(quest((q) => { node(q, 'lock').requires = { flags: ['oth_tw6_key'], counters: { truth: { eq: 7 } } } }))).toMatch(/truth/)
    expect(problems(quest((q) => { node(q, 'lock').requires = { flags: ['oth_tw6_key'], counters: { truth: { eq: 6 } } } }))).toBe('')
  })
})

// ---------------------------------------------------------------------------------------------
// later

const schedule = (g: G, o: Record<string, unknown>) => fx(g, [{ kind: 'later', npc: M6_HEBO, ...o }])
/**
 * 比結果用的雜湊：拿掉報告本身與報告的流水號（分幾段走就多幾份報告，那不是世界結果），也拿掉任務的進度：
 * 場景裡的要地線是 auto 開頭（每天 08:00），一次跨好幾天只在跨完的那一刻檢查一次（dev/work/M6-quest-start.md 第 14 行，照設計），
 * 開頭的時間（since、log 的 day）本來就跟切法有關，和 later 無關。
 */
const worldHash = (g: G): string => {
  const { quest: _q, ...ext } = g.state.ext
  return stateHash({ ...g.state, ext, reports: [], seq: { ...g.state.seq, report: 0 } } as never)
}
const wait = (g: G, minutes: number) => put(g, [{ op: 'time', minutes }], 'test.wait')
const flag = (g: G, key: string) => g.state.flags[key]

describe('邊界 L1、L4、L5：later 的格式與上限', () => {
  it('after_hours：0、−1 擋；8760 收；8761 擋', () => {
    const g = M6_SETUPS.quest_demo().game
    for (const [h, ok] of [[0, false], [-1, false], [1 / 60, true], [8760, true], [8761, false]] as const) {
      const r = g.k.effects.resolve([{ kind: 'later', npc: M6_HEBO, after_hours: h, flags: ['lt_a'] }], builtin(g))
      expect(r.errors.length === 0, `after_hours ${h}`).toBe(ok)
    }
  })
  it('repeat_days：0、366 擋；1、365 收；effects 只有帶 repeat_days 的能寫、而且只收 affinity', () => {
    const g = M6_SETUPS.quest_demo().game
    const v = (o: Record<string, unknown>) => g.k.effects.resolve([{ kind: 'later', npc: M6_HEBO, after_hours: 1, ...o }], builtin(g)).errors.join()
    expect(v({ repeat_days: 0, flags: ['x'] })).toMatch(/repeat_days/)
    expect(v({ repeat_days: 366, flags: ['x'] })).toMatch(/repeat_days/)
    expect(v({ repeat_days: 1, flags: ['x'] })).toBe('')
    expect(v({ repeat_days: 365, flags: ['x'] })).toBe('')
    expect(v({ effects: [{ kind: 'affinity', key: M6_HEBO, amount: 1 }] })).toMatch(/repeat_days/)
    expect(v({ repeat_days: 7, effects: [{ kind: 'cash', amount: 100 }] })).toMatch(/affinity/)
  })
  it(`排程的上限 ${LATER_MAX_QUEUE} 筆：第 ${LATER_MAX_QUEUE} 筆收、第 ${LATER_MAX_QUEUE + 1} 筆整筆不排並提醒（不是錯誤）`, () => {
    const g = M6_SETUPS.quest_demo().game
    for (let i = 0; i < LATER_MAX_QUEUE - 1; i++) schedule(g, { after_hours: 100, flags: [`lt_${i}`] })
    expect(pendingLater(g.state)).toHaveLength(LATER_MAX_QUEUE - 1)
    const r200 = schedule(g, { after_hours: 100, flags: ['lt_last'] })
    expect(r200.clamps).toEqual([])
    expect(pendingLater(g.state)).toHaveLength(LATER_MAX_QUEUE)
    const r201 = schedule(g, { after_hours: 100, flags: ['lt_over'] })
    expect(r201.errors).toEqual([])
    expect(r201.clamps.map((c) => c.notice).join()).toMatch(/已經排了 200 件/)
    expect(pendingLater(g.state)).toHaveLength(LATER_MAX_QUEUE)
  })
})

describe('邊界 L2、L3：later 只生效一次、requires 到時才查', () => {
  it('到點前一分鐘不生效、剛好到點生效；再走多久都不會再生效', () => {
    const g = M6_SETUPS.quest_demo().game
    schedule(g, { after_hours: 2, flags: { lt_count: 1 } })
    wait(g, 119)
    expect(flag(g, 'lt_count')).toBeUndefined()
    wait(g, 1)
    expect(flag(g, 'lt_count')).toBe(1)
    put(g, [{ op: 'flag', key: 'lt_count', value: 0 }])
    wait(g, 60 * 24 * 3)
    expect(flag(g, 'lt_count')).toBe(0)
    expect(pendingLater(g.state)).toEqual([])
  })

  it('性質：同一組排程（一次的、帶 requires 的、每天重複的），任意切法走到同一刻（一次快轉或分好幾段）→ 最後的狀態雜湊一樣（報告、報告的流水號、任務進度除外）', () => {
    const setup = (): G => {
      const g = M6_SETUPS.quest_demo().game
      fx(g, [{ kind: 'meet', npc: M6_HEBO }])
      schedule(g, { after_hours: 5, flags: ['lt_once'] })
      schedule(g, { after_hours: 30, flags: ['lt_gate'], requires: { flags: ['lt_once'] } })
      schedule(g, { after_hours: 10, repeat_days: 1, effects: [{ kind: 'affinity', key: M6_HEBO, amount: 1 }] })
      return g
    }
    const TOTAL = 60 * 24 * 4 + 17
    const whole = setup()
    wait(whole, TOTAL)
    const want = worldHash(whole)
    const wantAff = whole.state.ext.npcs
    fc.assert(fc.property(fc.array(fc.integer({ min: 1, max: TOTAL - 1 }), { maxLength: 6 }), (cuts) => {
      const g = setup()
      let at = 0
      for (const c of [...new Set(cuts)].sort((a, b) => a - b)) { wait(g, c - at); at = c }
      wait(g, TOTAL - at)
      expect(g.state.flags.lt_once).toBe(true)
      expect(g.state.flags.lt_gate).toBe(true)
      expect(clone(g.state.ext.npcs)).toEqual(clone(wantAff))
      expect(worldHash(g)).toBe(want)
    }), { numRuns: 15 })
  })

  it('requires 到時才查：生效前一刻把旗標拿掉 → 整筆作廢、重複的那一串也結束', () => {
    const g = M6_SETUPS.quest_demo().game
    put(g, [{ op: 'flag', key: 'lt_ok', value: true }])
    schedule(g, { after_hours: 1, repeat_days: 1, requires: { flags: ['lt_ok'] }, flags: { lt_hit: true } })
    wait(g, 60)
    expect(flag(g, 'lt_hit')).toBe(true)
    expect(pendingLater(g.state)).toHaveLength(1)
    put(g, [{ op: 'flag', key: 'lt_hit', value: null }, { op: 'flag', key: 'lt_ok', value: null }])
    wait(g, 60 * 24)
    expect(flag(g, 'lt_hit')).toBeUndefined()
    expect(pendingLater(g.state)).toEqual([])
  })

  it('later 的旗標不能是 story:（推進任務只能靠任務點；排的時候就擋）', () => {
    const g = M6_SETUPS.quest_demo().game
    const r = g.k.effects.resolve([{ kind: 'later', npc: M6_HEBO, after_hours: 1, flags: ['story:oth_tw6_key'] }], builtin(g))
    expect(r.errors.join()).toMatch(/story/)
  })
})

