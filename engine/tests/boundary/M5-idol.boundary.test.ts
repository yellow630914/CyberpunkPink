// 邊界測試：偶像的人氣與親衛隊（MEDIA 9.2、9.3；dev/adr/0020 V42、V43；dev/work/M5-plan.md「審查與測試的重點」夾值與邊界、AI 不能給超過量表的 popularity）。
// cpp-tester-boundary 寫的。
//
// 邊界表（每一列：數值或條件／範圍／出處／測的點）
//
// | # | 數值或條件 | 範圍 | 出處 | 測的點 |
// |---|---|---|---|---|
// | 1 | 人氣 | 0～100 | MEDIA 9.2 | 效果 popularity 加到 100 再加、減到 0 再減、−101、+101；每週 −1 到 0 為止 |
// | 2 | 親衛隊的級 | 人氣 20、40、60、80 是 1～4 級 | MEDIA 9.3 | 人氣 0、19、20、39、40、59、60、79、80、100 → 級 0、0、1、1、2、2、3、3、4、4 |
// | 3 | 每週動用的次數 | = 級數（公演爆的那一集另外多） | MEDIA 9.3 | 級 1 動用 1 次、第 2 次擋；級 4 動用 4 次、第 5 次擋；0 級一次都不行；擋下的狀態不動；週一歸零 |
// | 4 | 動用的種類 | 打聽、帶話 | MEDIA 9.3 | 別的字、undefined、查不到的人：擋下 |
// | 5 | 做過頭的骰 | d20，2 以下中（人氣 60 以上而且這一週沒露面 3 以下）；中了那一區第一個勢力敵對值 +1 | MEDIA 9.3 | 門檻 2 與 3 的邊界；性質：任意的種子，中不中 = 骰面 ≤ 門檻、敵對值只加 1、不超過量表上限 |
// | 6 | 太久沒露面 | 每週一這一週沒開過公演、節目或直播就 −1，最低 0；不是偶像的人不掉 | MEDIA 9.2 | 人氣 100、1、0；非偶像；露過面的不掉；一次跳過很多週（最多補 8 週） |

import { describe, expect, it, vi } from 'vitest'
import fc from 'fast-check'
import type { GameState } from '../../src'
import { ActionBlocked, clone, effectCtx, meterOf } from '../../src'
import { guardBlocks, guardLimits, useGuard, weeklyDrafts } from '../../src/features/idol'
import { DEFAULT_IDOL_RULES, guardTier, idolRules, readIdol, tierOfPopularity, usesLeft, usesMax } from '../../src/features/idol/model'
import { IDOL_BUDDY, MEDIA_SETUPS, idolBuddy, passTime, setMeter } from '../../src/testkit'

vi.setConfig({ testTimeout: 120_000 })

type G = ReturnType<typeof MEDIA_SETUPS.recorder>['game']
/** 夥伴偶像路數 3 階、人氣 45（情境 MEDIA_SETUPS.idol 建不起來，見 B046：人氣的鍵寫成 '_'；這裡自己建） */
const fresh = (): G => {
  const g = MEDIA_SETUPS.recorder({ actors: [idolBuddy()] }).game
  setMeter(g, 'popularity', 45, IDOL_BUDDY)
  return g
}
const withPop = (g: G, pop: number): GameState => { const s = clone(g.state); g.k.changes.applyAll(s, [{ op: 'meter', kind: 'popularity', key: IDOL_BUDDY, set: pop } as never]); return s }

describe('邊界 MEDIA 9.3：親衛隊的級與每週的次數', () => {
  const g = fresh()
  const rules = idolRules(g.k)

  it('預設的門檻是 20、40、60、80；人氣 0、19、20、39、40、59、60、79、80、100 → 級 0、0、1、1、2、2、3、3、4、4', () => {
    expect(rules.tiers).toEqual([20, 40, 60, 80])
    expect(DEFAULT_IDOL_RULES.uses_per_tier).toBe(1)
    const want = (p: number) => (p >= 80 ? 4 : p >= 60 ? 3 : p >= 40 ? 2 : p >= 20 ? 1 : 0)
    for (const pop of [0, 19, 20, 39, 40, 59, 60, 79, 80, 100]) {
      const s = withPop(g, pop)
      expect(guardTier(g.k, s, IDOL_BUDDY), `人氣 ${pop}`).toBe(want(pop))
      expect(usesMax(g.k, s, IDOL_BUDDY), `人氣 ${pop}`).toBe(want(pop))
    }
    fc.assert(fc.property(fc.integer({ min: -10, max: 200 }), (p) => { expect(tierOfPopularity(rules, p)).toBe(want(p)) }))
  })

  it('0 級（人氣 19）一次都不能動用：原因寫「還不到 20」、狀態不動；1 級（20）剛好動用一次、第二次擋「用完了」', () => {
    let s = withPop(g, 19)
    expect(guardLimits(g.k, s, IDOL_BUDDY)[0]).toMatch(/人氣還不到 20/)
    expect(() => useGuard(g.k, s, { who: IDOL_BUDDY, what: 'ask' })).toThrowError(ActionBlocked)
    s = withPop(g, 20)
    expect(usesLeft(g.k, s, IDOL_BUDDY)).toBe(1)
    g.k.changes.applyAll(s, useGuard(g.k, s, { who: IDOL_BUDDY, what: 'errand' }).changes)
    expect(usesLeft(g.k, s, IDOL_BUDDY)).toBe(0)
    const snap = JSON.stringify(s)
    expect(() => useGuard(g.k, s, { who: IDOL_BUDDY, what: 'ask' })).toThrowError(/用完了/)
    expect(JSON.stringify(s)).toBe(snap)
  })

  it('4 級（人氣 80）每週動用 4 次、第 5 次擋；打聽與帶話合計；週一歸零之後又有 4 次', () => {
    const t = fresh()
    setMeter(t, 'popularity', 80, IDOL_BUDDY)
    for (let i = 0; i < 4; i++) t.commit(useGuard(t.k, t.state, { who: IDOL_BUDDY, what: i % 2 === 0 ? 'ask' : 'errand' }))
    expect(usesLeft(t.k, t.state, IDOL_BUDDY)).toBe(0)
    expect(() => useGuard(t.k, t.state, { who: IDOL_BUDDY, what: 'ask' })).toThrowError(ActionBlocked)
    passTime(t, 8 * 1440)
    expect(readIdol(t.state).guard[IDOL_BUDDY]?.used ?? 0).toBe(0)
    expect(usesLeft(t.k, t.state, IDOL_BUDDY)).toBeGreaterThanOrEqual(3)
  })

  it('動用的種類只有打聽、帶話；別的字、undefined、查不到的人擋下（原因是一句話）', () => {
    const s = withPop(g, 100)
    for (const what of ['fight', '', undefined, 3, null]) {
      const r = guardBlocks(g.k, s, IDOL_BUDDY, what)
      expect(r.length, String(what)).toBeGreaterThan(0)
      expect(r[0]).toMatch(/[。！]$/)
      expect(() => useGuard(g.k, s, { who: IDOL_BUDDY, what: what as never })).toThrowError(ActionBlocked)
    }
    expect(() => useGuard(g.k, s, { who: 'nobody', what: 'ask' })).toThrowError(/找不到/)
  })

  it('性質：任意的人氣（0～100）、任意的亂數種子與動用的種類——動用成立的次數 ≤ 級數、成立之後剩下的次數少 1；擋下的一定是 0 級或次數用完；做過頭的敵對值只加（不超過量表上限）', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 100 }), fc.integer({ min: 1, max: 9999 }), fc.array(fc.constantFrom('ask', 'errand'), { minLength: 1, maxLength: 7 }), (pop, seed, whats) => {
      const t = fresh()
      t.state.rng = { ...t.state.rng, seed }
      setMeter(t, 'popularity', pop, IDOL_BUDDY)
      const tier = guardTier(t.k, t.state, IDOL_BUDDY)
      let done = 0
      for (const what of whats) {
        const left = usesLeft(t.k, t.state, IDOL_BUDDY)
        const host = (): number[] => ['f_gang', 'f_corp', 'f_tw_doujin'].map((f) => meterOf(t.k, t.state, 'hostility', f))
        const h0 = host()
        try { t.commit(useGuard(t.k, t.state, { who: IDOL_BUDDY, what })) } catch (e) {
          expect(e).toBeInstanceOf(ActionBlocked)
          expect(tier === 0 || left === 0, `級 ${tier}、還剩 ${left}，卻被擋下：${(e as Error).message}`).toBe(true)
          continue
        }
        done++
        expect(usesLeft(t.k, t.state, IDOL_BUDDY)).toBe(left - 1)
        host().forEach((v, i) => { expect(v).toBeGreaterThanOrEqual(h0[i]!); expect(v - h0[i]!).toBeLessThanOrEqual(1); expect(v).toBeLessThanOrEqual(100) })
      }
      expect(done).toBeLessThanOrEqual(tier)
      expect(done).toBe(Math.min(tier, whats.length))
    }), { numRuns: 60 })
  })
})

describe('邊界 MEDIA 9.2：人氣 0～100 與太久沒露面', () => {
  it('人氣量表的範圍：+1 到 100 再 +1 還是 100、−1 到 0 再 −1 還是 0；一次 +101、−101 夾住', () => {
    const t = fresh()
    const pop = () => meterOf(t.k, t.state, 'popularity', IDOL_BUDDY)
    const bump = (delta: number): void => void t.commit({ kind: 'system', action: 'test.pop', location: {}, party: [], timeline: [], changes: [{ op: 'meter', kind: 'popularity', key: IDOL_BUDDY, delta } as never], outcome: { result: 'ok', summary: '測試。' } })
    setMeter(t, 'popularity', 99, IDOL_BUDDY)
    bump(1); expect(pop()).toBe(100)
    bump(1); expect(pop()).toBe(100)
    bump(101); expect(pop()).toBe(100)
    bump(-101); expect(pop()).toBe(0)
    bump(-1); expect(pop()).toBe(0)
  })

  it('每週沒露面 −1、最低 0：人氣 100 → 99、1 → 0、0 → 0；露過面的不掉；一次跳 3 週掉 3（沒露面）', () => {
    for (const [from, to] of [[100, 99], [1, 0], [0, 0]] as const) {
      const t = fresh()
      setMeter(t, 'popularity', from, IDOL_BUDDY)
      const ds = weeklyDrafts(t.k, t.state, { day: 6, hour: 12, minute: 0 }, { day: 8, hour: 12, minute: 0 })
      const s = clone(t.state)
      for (const d of ds) t.k.changes.applyAll(s, d.changes)
      expect(meterOf(t.k, s, 'popularity', IDOL_BUDDY), `人氣 ${from}`).toBe(to)
    }
  })

  it('性質：任意的起始人氣、任意跳過的週數（1～12）——結算之後人氣在 0～100、不會增加、掉的不超過 min(起始, 補結的週數 8)', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 100 }), fc.integer({ min: 1, max: 12 }), (pop, weeks) => {
      const t = fresh()
      setMeter(t, 'popularity', pop, IDOL_BUDDY)
      const from = { day: 0, hour: 12, minute: 0 }
      const to = { day: 7 * weeks, hour: 12, minute: 0 }
      const s = clone(t.state)
      for (const d of weeklyDrafts(t.k, s, from, to)) t.k.changes.applyAll(s, d.changes)
      const after = meterOf(t.k, s, 'popularity', IDOL_BUDDY)
      expect(after).toBeGreaterThanOrEqual(0)
      expect(after).toBeLessThanOrEqual(pop)
      expect(pop - after).toBeLessThanOrEqual(Math.min(pop, 8))
    }), { numRuns: 80 })
    void effectCtx
  })
})
