// M6 收尾邊界（cpp-tester-boundary）：機體的容器（核心；COMBAT_SYSTEM 9.3、9.4；dev/adr/0021 第一節、W1、W5）。
// 機甲自己的數字（回灌 10～75、護甲 8、狀態、欠費、整備費）在 M6-mech-numbers；這裡只測核心的容器：吃傷害、溢出、回灌、拿下、停機與倒數。
//
// | # | 數值或條件 | 範圍 | 出處 | 測的點 |
// |---|---|---|---|---|
// | H1 | 機體吃下的量 | min(耐久, 傷害)；溢出丟掉、不打機師（W1） | COMBAT 9.4；W1 | 傷害 0、1、耐久−1、耐久、耐久+1、999 |
// | H2 | 回灌 | round(吃下的 × backlash) 加在機師的感載（exact） | CORE_RULES 第 5 節；W5 | backlash 0.1、0.75；吃下 0 不加 |
// | H3 | 歸零拿下 | 耐久到 0 拿下機體；之後的傷害打在機師身上 | COMBAT 9.4 | 剛好打到 0、打穿 |
// | H4 | 停機與倒數 | 停機時不倒數；turns 剩 1 的回合開始拿下（time）；那一回合不給機體的行動點 | COMBAT 9.4；turn.ts | turns 1、2；停機 |
// | H2b | 回灌剛好 .5 | 四捨五入進位（14.5 → 15） | CORE_RULES 第 5 節「四捨五入」 | 58%×25、29%×50、35%×90、70%×45、70%×85、57%×50（B094） |
// | H5 | 性質 | 任意一串物理傷害：機體耐久在 0～上限；機體在的時候機師生命不動；感載只加回灌的量 | W1、W5 | 隨機 |

import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { readFileSync } from 'node:fs'
import { beginTurn } from '../../src/core/battle/turn'
import { arena, duel, foe, one } from '../helpers/battle'

const pilot = (hp: number, backlash: number, more: Record<string, unknown> = {}) => {
  const a = arena(duel([one()], [foe('elite', { armor: 0, dmgMult: { hp: 1, load: 1 } })]))
  const t = a.foe(1)
  t.hull = { id: 'h', name: '機甲', hp: { now: hp, max: hp }, armor: 0, backlash, ...more } as never
  if (t.load) { t.load.max = 10_000; t.load.now = 0 }
  return { a, t }
}

describe('邊界 H1～H3：吃傷害、溢出、回灌、拿下', () => {
  for (const [dmg, soak, left] of [[0, 0, 20], [1, 1, 19], [19, 19, 1], [20, 20, 0], [21, 20, 0], [999, 20, 0]] as const) {
    it(`耐久 20、物理 ${dmg} → 機體吃 ${soak}、剩 ${left}；機師生命不動；回灌 round(${soak} × 0.3)`, () => {
      const { a, t } = pilot(20, 0.3)
      const hp0 = t.hp!.now
      const r = a.run().damage(t, dmg, 'physical')
      expect(t.hp!.now).toBe(hp0)
      expect(r.dealt).toBe(soak)
      if (left > 0) expect(t.hull!.hp.now).toBe(left)
      else expect(t.hull).toBeUndefined()
      expect(t.load!.now).toBe(Math.round(soak * 0.3))
    })
  }
  it('backlash 0.1 與 0.75：吃 7 → 1、5（四捨五入）', () => {
    for (const [b, want] of [[0.1, 1], [0.75, 5]] as const) {
      const { a, t } = pilot(50, b)
      a.run().damage(t, 7, 'physical')
      expect(t.load!.now).toBe(want)
    }
  })
  it('拿下之後：下一擊打在機師身上', () => {
    const { a, t } = pilot(5, 0.2)
    a.run().damage(t, 5, 'physical')
    expect(t.hull).toBeUndefined()
    const hp0 = t.hp!.now
    a.run().damage(t, 3, 'physical')
    expect(t.hp!.now).toBeLessThan(hp0)
  })
})

// B094：回灌存成小數（backlash 0.58），吃下 × backlash 在 JS 是 14.499999999999998，四捨五入成 14（應該 15）。
// 重現：tests/boundary/fixtures/B094-backlash-half-rounding.json；dev/bugs/2026-12-03-B094.md。
// M6 收尾甲一第 7 項修好：核心改用整數算（pct = round(ratio × 100)、回灌 = floor((吃下 × pct + 50) / 100)，run.ts 的 hullBacklashOf）。
const B094 = JSON.parse(readFileSync(new URL('./fixtures/B094-backlash-half-rounding.json', import.meta.url), 'utf8')) as { cases: Array<{ pct: number; soaked: number; want: number }> }
describe('邊界 H2b：回灌剛好 .5 要進位（B094）', () => {
  for (const c of B094.cases) {
    it(`回灌 ${c.pct}%、吃下 ${c.soaked} → 感載 +${c.want}`, () => {
      const { a, t } = pilot(200, c.pct / 100)
      a.run().damage(t, c.soaked, 'physical')
      expect(t.load!.now).toBe(c.want)
    })
  }
  it('對照：15% × 10（1.5）、25% × 10（2.5）、75% × 2（1.5）浮點剛好，現在就進位', () => {
    for (const [pct, soaked, want] of [[15, 10, 2], [25, 10, 3], [75, 2, 2]] as const) {
      const { a, t } = pilot(200, pct / 100)
      a.run().damage(t, soaked, 'physical')
      expect(t.load!.now).toBe(want)
    }
  })
})

describe('邊界 H4：停機與倒數', () => {
  it('turns 2：一個回合開始剩 1、機體的行動點照給；turns 1：回合開始拿下（time）、不給機體的行動點', () => {
    const { a, t } = pilot(30, 0.2, { turns: 2, ap: 2 })
    const run = a.run()
    t.uses.turns = 1
    t.ap.now = 0
    beginTurn(run, t)
    expect(t.hull!.turns).toBe(1)
    const withHull = t.ap.now
    t.ap.now = 0
    beginTurn(run, t)
    expect(t.hull).toBeUndefined()
    expect(withHull - t.ap.now).toBe(Math.min(2, t.ap.max - (withHull - 2)))
  })
  it('停機中：回合開始不倒數、不給機體的行動點', () => {
    const { a, t } = pilot(30, 0.2, { turns: 2, ap: 2, stalled: true })
    const run = a.run()
    t.uses.turns = 1
    t.ap.now = 0
    beginTurn(run, t)
    expect(t.hull!.turns).toBe(2)
    const stalledAp = t.ap.now
    t.hull!.stalled = false
    t.ap.now = 0
    beginTurn(run, t)
    expect(t.hull!.turns).toBe(1)
    expect(t.ap.now - stalledAp).toBe(Math.min(2, t.ap.max - stalledAp))
  })
})

describe('邊界 H5：性質', () => {
  it('任意耐久（1～60）、backlash（0.1～0.75）、一串物理傷害（0～40）：機體在的時候機師生命不動、耐久在 0～上限、感載只加回灌；拿下之後才打到機師', () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 60 }), fc.integer({ min: 10, max: 75 }), fc.array(fc.integer({ min: 0, max: 40 }), { minLength: 1, maxLength: 8 }), (hp, pct, hits) => {
      const { a, t } = pilot(hp, pct / 100)
      const run = a.run()
      for (const d of hits) {
        const had = !!t.hull
        const hp0 = t.hp!.now
        const load0 = t.load!.now
        const before = t.hull?.hp.now ?? 0
        const r = run.damage(t, d, 'physical')
        if (had) {
          expect(t.hp!.now).toBe(hp0)
          const soaked = Math.min(before, d)
          expect(r.dealt).toBe(soaked)
          // 剛好 .5 的那幾組（吃下 × % 是 50 結尾）也要進位（B094 修好之後不再跳過）：整數算 floor((吃下 × % + 50) / 100)
          expect(t.load!.now - load0).toBe(Math.floor((soaked * pct + 50) / 100))
          if (t.hull) {
            expect(t.hull.hp.now).toBe(before - soaked)
            expect(t.hull.hp.now).toBeGreaterThan(0)
          } else expect(soaked).toBe(before)
        }
        if (t.out) break
      }
    }), { numRuns: 300 })
  })
})
