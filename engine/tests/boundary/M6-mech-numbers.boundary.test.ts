// 邊界測試：M6 機甲的數字（COMBAT_SYSTEM 9.4、CORE_RULES 第 5 節、ITEMS 14.1、14.6、CRAFTING 15.1～15.5、LIFE 1.3；dev/adr/0021 第一～三節、W1、W3、W5、W83、W84）。
// cpp-tester-boundary 寫的；邊界表在這一次的回報裡，這裡留和這一份有關的幾列：
//
// | # | 數值或條件 | 範圍 | 出處 | 測的點 |
// |---|---|---|---|---|
// | M1 | 回灌的 % | 10～75（全檔疊行動點 75；電磁升一檔最多 50、不低於本來的） | CORE_RULES 5、W5；mech_rule backlash_min／max | 性質：任意型號四檔（含 null）× 任意 mech_backlash_pct（−100～+100）× 電磁；下限−1（加值把 10 壓到 5）、上限+1（80） |
// | M2 | 機師護甲＋機甲加值 | 合計不超過 8（機師本身就超過 8 的不扣） | COMBAT_SYSTEM 9.4；armor_cap | 機師護甲 0、7、8、9、12 × 型號加值 0～10；性質 |
// | M3 | 啟動的耐久 | now 在 1～上限，上限至少 1；重損（不到一半）持續 −1；持續至少 1 | W83；CRAFTING 15.1 | durability_now 0、1、上限一半−1／一半、上限、上限+1；max_cut −15；性質 |
// | M4 | 持續 | '2+sync' ＝ 2＋同步；'2+sync+1' | ITEMS 14.1 | 同步 0、5 |
// | M5 | 機體的狀態 | 0 損毀、不到一半重損、一半以上受損、滿完好 | W83 | 0、1、上限一半±1（奇偶）、上限−1、上限、上限+1；性質（和啟動時的「重損」同一條） |
// | M6 | 欠整備費 | 每週 −5、最多 −15；補付歸 0 | ITEMS 14.6；COMBAT 9.4 | 欠 −1、0、1、2、3、4、100 週；性質：任意付／不付的順序，欠的週數 ＝ 連續沒付的週數夾在 3 |
// | M7 | 每週整備費 | 63、175、600、1950、6250（× 修理係數） | LIFE 1.3、CRAFTING 15.2 | 級 0、1、5、6（夾在表的兩端） |
// | M8 | 板材上限 | 連同骨架不超過同級精英生命 × 0.4（I 44、II 52、III 66、IV 82、V 100） | CRAFTING 15.5 | 0 件、剛好到上限、超過上限；骨架本身就超過上限 |

import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import type { BattleHullInit, BattleUnit, Change, ContentPack } from '../../src'
import { hullInitProblems } from '../../src/core/state/coreChanges'
import { DEFAULT_GARAGE_RULES, DEFAULT_MECH_RULES, FRAME_KIND, backlashOf, durationOf, mechFeature, mechOf, mountMech, plateBonus, plateCap, stateFor, upkeepCut, upkeepCutBy } from '../../src/features/mech'
import type { MechFrame, MechUnit } from '../../src/features/mech'
import { upkeepSettled } from '../../src/features/mech/upkeep'
import { TEST_COMBAT, makeGame } from '../../src/testkit'

type Rec = Record<string, unknown>
const GEARS = ['shallow', 'standard', 'deep', 'full'] as const

const FR = { id: 'mf_u', name: '測試機', grade: 2, durability: 40, armor_bonus: 4, ap_bonus: 2, duration: '2+sync', hardpoints: [0, 3, 2], backlash: [10, 20, 30, 50], stock: [] }

// ---- 不經過整個戰鬥的替身：內容只有骨架、規則表用預設；衍生數值給定 ----

function frame(o: Partial<MechFrame> = {}): MechFrame {
  return { id: 'mf_t', name: '測試機', grade: 2, durability: 40, armor_bonus: 4, ap_bonus: 2, duration: '2+sync', hardpoints: [0, 3, 2], backlash: [10, 20, 30, 50], stock: [], ...o } as MechFrame
}
function view(f: MechFrame, stats: Record<string, number> = {}) {
  return {
    k: {
      content: { hasKind: (kind: string) => kind === FRAME_KIND, get: (kind: string, id: string) => (kind === FRAME_KIND && id === f.id ? f : undefined) },
      stats: { hasStat: (id: string) => id in stats, stat: (_s: unknown, _a: unknown, id: string) => stats[id] ?? 0 },
    },
    state: { actors: { pc: {} } },
  }
}
const unit = (armor = 0, ready: Rec = {}): BattleUnit => ({
  id: 'u1', name: '機師', side: 'ally', actor: 'pc', armor, attrs: { reflex: 12 }, skills: { piloting: 2 }, statuses: [], ext: { mech_ready: { frame: 'mf_t', grade: 2, sync: 2, source: 'own', ...ready } },
} as unknown as BattleUnit)
/** mountMech 用的假 run：記下掛上去的機體 */
function mount(f: MechFrame, u: BattleUnit, stats: Record<string, number> = {}): BattleHullInit {
  let got: BattleHullInit | undefined
  const run = { ...view(f, stats), mountHull: (_u: BattleUnit, init: BattleHullInit) => { got = init; return init } }
  mountMech(run as never, u)
  return got!
}

const backlashArb = fc.tuple(
  fc.option(fc.integer({ min: 0, max: 100 }), { nil: null }), fc.option(fc.integer({ min: 0, max: 100 }), { nil: null }),
  fc.option(fc.integer({ min: 0, max: 100 }), { nil: null }), fc.option(fc.integer({ min: 0, max: 100 }), { nil: null }),
)

describe('邊界 M1：回灌的 %（CORE_RULES 第 5 節、W5：10～75）', () => {
  it('性質：任意型號的四檔（含開不了的 null）× 任意 mech_backlash_pct（−100～+100）× 檔位 × 電磁 × 有沒有行動點加值：一定在 0.10～0.75', () => {
    fc.assert(fc.property(backlashArb, fc.integer({ min: -100, max: 100 }), fc.constantFrom(...GEARS), fc.boolean(), fc.integer({ min: 0, max: 3 }), (bl, pct, gear, em, ap) => {
      const f = frame({ backlash: bl as MechFrame['backlash'], ap_bonus: ap })
      const v = backlashOf(view(f, { mech_backlash_pct: pct }) as never, unit(), f, gear, em)
      expect(v).toBeGreaterThanOrEqual(DEFAULT_MECH_RULES.backlash_min / 100)
      expect(v).toBeLessThanOrEqual(DEFAULT_MECH_RULES.backlash_max / 100)
    }), { numRuns: 400 })
  })

  it('性質：電磁不會讓回灌變低；沒有加值、不疊全檔時電磁之後最多是 max(本來的, 50%)', () => {
    fc.assert(fc.property(backlashArb, fc.constantFrom(...GEARS), (bl, gear) => {
      const f = frame({ backlash: bl as MechFrame['backlash'], ap_bonus: 0 })
      const plain = backlashOf(view(f) as never, unit(), f, gear, false)
      const hit = backlashOf(view(f) as never, unit(), f, gear, true)
      expect(hit).toBeGreaterThanOrEqual(plain)
      expect(hit).toBeLessThanOrEqual(Math.max(plain, 0.5))
    }), { numRuns: 300 })
  })

  it('下限−1、上限+1：加值把 10% 壓到 5% → 10%；把 50% 推到 80% → 75%；剛好 10、75 不動', () => {
    const f = frame({ backlash: [10, 20, 30, 50], ap_bonus: 0 })
    expect(backlashOf(view(f, { mech_backlash_pct: -5 }) as never, unit(), f, 'shallow', false)).toBe(0.1)
    expect(backlashOf(view(f, { mech_backlash_pct: 0 }) as never, unit(), f, 'shallow', false)).toBe(0.1)
    expect(backlashOf(view(f, { mech_backlash_pct: 30 }) as never, unit(), f, 'full', false)).toBe(0.75)
    expect(backlashOf(view(f, { mech_backlash_pct: 25 }) as never, unit(), f, 'full', false)).toBe(0.75)
    expect(backlashOf(view(f, { mech_backlash_pct: 24 }) as never, unit(), f, 'full', false)).toBe(0.74)
  })

  it('全檔疊著行動點加值：固定 75%（技能的減免不算進去）；沒有行動點加值的型號用型號寫的那一檔', () => {
    const f = frame({ backlash: [10, 20, 30, 50], ap_bonus: 2 })
    expect(backlashOf(view(f, { mech_backlash_pct: -10 }) as never, unit(), f, 'full', false)).toBe(0.75)
    const g = frame({ backlash: [10, 20, 30, 50], ap_bonus: 0 })
    expect(backlashOf(view(g) as never, unit(), g, 'full', false)).toBe(0.5)
  })
})

describe('邊界 M2～M4：啟動時掛上去的機體（COMBAT_SYSTEM 9.4、W83、ITEMS 14.1）', () => {
  it('護甲：機師 0、7、8、9、12 × 型號 4 → 4、1、0、0、0（合計不超過 8；機師本身超過 8 不往下扣）', () => {
    const f = frame({ armor_bonus: 4 })
    expect([0, 7, 8, 9, 12].map((a) => mount(f, unit(a)).armor)).toEqual([4, 1, 0, 0, 0])
  })

  it('耐久：durability_now 0、1、19、20、40、41（上限 40）→ now 1、1、19、20、40、40；19 是重損（持續 −1）、20 不是', () => {
    const f = frame({ durability: 40, duration: '2+sync' })
    const rows = [0, 1, 19, 20, 40, 41].map((now) => { const h = mount(f, unit(0, { durability_now: now })); return [h.hp.now, h.turns] })
    expect(rows).toEqual([[1, 3], [1, 3], [19, 3], [20, 4], [40, 4], [40, 4]])
  })

  it('欠費的上限修正：max_cut −15 → 上限 25；滿的 40 夾到 25（不是重損）；骨架 10、max_cut −15 → 上限 1', () => {
    expect(mount(frame({ durability: 40 }), unit(0, { durability_now: 40, max_cut: -15 })).hp).toEqual({ now: 25, max: 25 })
    expect(mount(frame({ durability: 10 }), unit(0, { max_cut: -15 })).hp).toEqual({ now: 1, max: 1 })
  })

  it('持續：2＋同步（同步 0 → 2、5 → 7）；2+sync+1 → 3＋同步；技能加值 −9 也至少 1', () => {
    expect(durationOf('2+sync', 0)).toBe(2)
    expect(durationOf('2+sync', 5)).toBe(7)
    expect(durationOf('2+sync+1', 3)).toBe(6)
    expect(durationOf(4, 9)).toBe(4)
    expect(mount(frame(), unit(0, { sync: 0 }), { mech_turns_bonus: -9 }).turns).toBe(1)
  })

  it('性質：任意護甲、型號加值、耐久、欠費、同步、技能加值 → 掛上去的機體一定過核心的格式檢查；合計護甲 ≤ max(8, 機師的)；now 在 1～上限；重損 ⇔ now×2 < 上限', () => {
    fc.assert(fc.property(
      fc.integer({ min: 0, max: 15 }), fc.integer({ min: 0, max: 10 }), fc.integer({ min: 1, max: 120 }), fc.option(fc.integer({ min: 0, max: 200 }), { nil: undefined }),
      fc.integer({ min: -15, max: 0 }), fc.integer({ min: 0, max: 5 }), fc.integer({ min: -20, max: 20 }), fc.integer({ min: -5, max: 5 }), backlashArb,
      (armor, bonus, dur, now, cut, sync, hullBonus, turnsBonus, bl) => {
        const f = frame({ armor_bonus: bonus, durability: dur, backlash: bl as MechFrame['backlash'] })
        const h = mount(f, unit(armor, { durability_now: now, max_cut: cut, sync }), { mech_hull_bonus: hullBonus, mech_turns_bonus: turnsBonus })
        expect(hullInitProblems(h)).toEqual([])
        expect(h.armor).toBeGreaterThanOrEqual(0)
        expect(armor + (h.armor ?? 0)).toBeLessThanOrEqual(Math.max(8, armor))
        expect(h.hp.max).toBeGreaterThanOrEqual(1)
        expect(h.hp.now).toBeGreaterThanOrEqual(1)
        expect(h.hp.now).toBeLessThanOrEqual(h.hp.max)
        expect(h.turns).toBeGreaterThanOrEqual(1)
        const heavy = h.hp.now * 2 < h.hp.max
        expect(h.turns).toBe(Math.max(1, 2 + sync + turnsBonus + (heavy ? -1 : 0)))
        expect(stateFor(h.hp.now, h.hp.max) === 'heavy').toBe(heavy)
      },
    ), { numRuns: 400 })
  })
})

describe('邊界 M5：機體的狀態（W83）', () => {
  it('上限 40：0 損毀、1 重損、19 重損、20 受損、39 受損、40 完好、41 完好；上限 41（奇數）：20 重損、21 受損', () => {
    expect([0, 1, 19, 20, 39, 40, 41].map((n) => stateFor(n, 40))).toEqual(['wrecked', 'heavy', 'heavy', 'damaged', 'damaged', 'intact', 'intact'])
    expect([20, 21].map((n) => stateFor(n, 41))).toEqual(['heavy', 'damaged'])
    expect(stateFor(-3, 40)).toBe('wrecked')
  })
  it('性質：狀態只看 now 與上限、單調（now 越多狀態只會越好）', () => {
    const rank = { wrecked: 0, heavy: 1, damaged: 2, intact: 3 } as const
    fc.assert(fc.property(fc.integer({ min: 1, max: 300 }), fc.integer({ min: -5, max: 305 }), fc.integer({ min: 0, max: 5 }), (max, now, d) => {
      expect(rank[stateFor(now + d, max)]).toBeGreaterThanOrEqual(rank[stateFor(now, max)])
    }))
  })
})

describe('邊界 M6：欠整備費（ITEMS 14.6：每週 −5、最多 −15）', () => {
  it('欠 −1、0、1、2、3、4、100 週 → 0、0、−5、−10、−15、−15、−15', () => {
    expect([-1, 0, 1, 2, 3, 4, 100].map(upkeepCut)).toEqual([0, 0, -5, -10, -15, -15, -15])
  })
  it('性質：規則表任意 owed_cut、owed_max → 削減在 −owed_max～0、隨欠的週數單調不增', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 20 }), fc.integer({ min: 0, max: 60 }), fc.integer({ min: 0, max: 30 }), (cut, max, owed) => {
      const a = upkeepCutBy(owed, { owed_cut: cut, owed_max: max })
      const b = upkeepCutBy(owed + 1, { owed_cut: cut, owed_max: max })
      expect(a).toBeLessThanOrEqual(0)
      expect(a).toBeGreaterThanOrEqual(-max)
      expect(b).toBeLessThanOrEqual(a)
    }))
  })

  const PACK: ContentPack = { id: 'mech_owed', content: { mech_frame: [FR] } as unknown as ContentPack['content'] }
  const owedUnit = (owed: number): MechUnit => ({ id: 'm1', frame: 'mf_u', grade: 2, core: 'c1', pilot: 'pc', where: 'garage', overhauled: true, durability_now: 40, state: 'intact', mounts: { weapons: [], plates: [null, null, null], aux: [null, null] }, broken: [], upkeep_owed: owed, since: 0 })
  it('性質：任意付／沒付的一串週一 → 欠的週數 ＝ 結尾連續沒付的週數，夾在 3（owed_max ÷ owed_cut）', () => {
    fc.assert(fc.property(fc.array(fc.boolean(), { minLength: 1, maxLength: 12 }), (paid) => {
      const { game } = makeGame({ features: [TEST_COMBAT, mechFeature], content: [PACK], seed: 3, patch: { ext: { mech: { units: { m1: owedUnit(0) }, seq: 1 } } } })
      for (const p of paid) {
        const ch = upkeepSettled(game.k, game.state, [{ id: 'mech_upkeep:m1', owner: 'mech', kind: 'due', paid: p ? 100 : 0, unpaid: p ? 0 : 100 }])
        if (ch.length) game.commit({ kind: 'system', action: 'test.settle', location: {}, party: [], timeline: [], changes: ch as Change[], outcome: { result: 'ok', summary: '測試' } })
      }
      let streak = 0
      for (const p of paid) streak = p ? 0 : streak + 1
      expect(mechOf(game.state, 'm1')!.upkeep_owed).toBe(Math.min(3, streak))
    }), { numRuns: 120 })
  })
})

describe('邊界 M7、M8：每週整備費與板材上限（LIFE 1.3、CRAFTING 15.2、15.5）', () => {
  it('預設表：每週固定開銷 × 0.25 四捨五入 ＝ 63、175、600、1950、6250', () => {
    expect(DEFAULT_GARAGE_RULES.upkeep_base.map((b) => Math.round(b * DEFAULT_GARAGE_RULES.upkeep_rate + 1e-9))).toEqual([63, 175, 600, 1950, 6250])
  })
  it('板材上限（精英生命 × 0.4 往下取整）：I 44、II 52、III 66、IV 82、V 100；級 0 夾成 I、級 6 夾成 V', () => {
    const k = { content: { hasKind: () => false, get: () => undefined } }
    expect([1, 2, 3, 4, 5].map((g) => plateCap(k as never, g))).toEqual([44, 52, 66, 82, 100])
    expect(plateCap(k as never, 0)).toBe(44)
    expect(plateCap(k as never, 6)).toBe(100)
  })
  it('板材加的耐久：連同骨架夾在上限（II 級上限 52、骨架 40 → 最多 +12）；骨架本身超過上限 → 0、不會是負的', () => {
    const plate = (id: string, grade: number) => ({ id, type: 'plate', grade })
    const parts: Record<string, Rec> = { p1: plate('p1', 1), p4: plate('p4', 4) }
    const mk = (dur: number) => ({
      content: {
        hasKind: (kind: string) => kind === FRAME_KIND || kind === 'part',
        get: (kind: string, id: string) => (kind === FRAME_KIND ? { ...FR, durability: dur } : parts[id]),
        has: (kind: string, id: string) => (kind === 'part' ? id in parts : kind === FRAME_KIND),
      },
    })
    const m = (plates: Array<string | null>) => ({ frame: 'mf_u', grade: 2, mounts: { weapons: [], plates, aux: [] } })
    expect(plateBonus(mk(40) as never, m([null, null, null]))).toBe(0)
    expect(plateBonus(mk(40) as never, m(['p1', null, null]))).toBe(3)
    expect(plateBonus(mk(40) as never, m(['p4', 'p4', 'p4']))).toBe(12)
    expect(plateBonus(mk(60) as never, m(['p4', 'p4', 'p4']))).toBe(0)
  })
})

