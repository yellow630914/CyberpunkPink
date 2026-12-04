// 驗收測試：dev/work/M7-arena-foes.md（cpp-data）。擂台的常客（內容種類 arena_foe；M7-engine-followups-2 第 2 項）的正式資料。
// 規格：LEWD_SYSTEM 第 6 節（感官擂台）；欄位表 engine/data/schemas/arena_foe.json；規則表 arena_rule.daily（每天幾個，預設 5）。
// 做完搬到 engine/tests/data/M7-arena-foes.test.ts（import 的相對路徑不變）。

import { describe, expect, it } from 'vitest'
import type { ContentEntry } from '../../src'
import { allFeatures } from '../../src/features'
import { makeGame } from '../../src/testkit'
import { CORE_PACK } from '../../data'

type Rec = Record<string, unknown>
const game = () => makeGame({ features: allFeatures(), content: [CORE_PACK] }).game
const foes = (g: ReturnType<typeof game>) => g.k.content.list<ContentEntry & Rec>('arena_foe')
const arenaGrades = (g: ReturnType<typeof game>): number[] => {
  const t = g.k.content.get<ContentEntry & { arena?: { grades: number[] } }>('facility_type', 'arena')
  return t?.arena?.grades ?? []
}

describe('M7-arena-foes：擂台的常客', () => {
  it('整包資料載得進來、引用找得到、至少八個常客', () => {
    const g = game()
    expect(g.k.content.checkRefs()).toEqual([])
    expect(foes(g).length).toBeGreaterThanOrEqual(8)
  })

  it('每一筆的 foe 是 engine/data 裡的敵人，在擂台的級別裡至少有一級和那個敵人的 grades 重疊', () => {
    const g = game()
    const grades = arenaGrades(g)
    expect(grades.length).toBeGreaterThan(0)
    for (const f of foes(g)) {
      const en = g.k.content.get<ContentEntry & { grades?: [number, number] }>('enemy', f.foe as string)
      expect(en, `${f.id}：foe ${String(f.foe)} 不是敵人`).toBeDefined()
      const can = ((f.grades as number[] | undefined) ?? grades).filter((x) => grades.includes(x))
      expect(can.length, `${f.id}：grades 和擂台沒有交集`).toBeGreaterThan(0)
      const [lo, hi] = en!.grades ?? [1, 5]
      expect(can.some((x) => x >= lo && x <= hi), `${f.id}：能打的級別（${can.join('、')}）都不在 ${String(f.foe)} 的 grades（${lo}～${hi}）裡`).toBe(true)
    }
  })

  it('每一個對手開打時有感載（擂台比的是誰先過載）', () => {
    const g = game()
    const src = g.k.battle.getUnitSource('enemy')!
    const grades = arenaGrades(g)
    for (const f of foes(g)) {
      const grade = ((f.grades as number[] | undefined) ?? grades).find((x) => grades.includes(x))!
      const u = src({ from: 'enemy', id: f.foe as string, grade } as never, { k: g.k, state: g.state, side: 'foe', mode: 'meat', grade, allyCount: 1 } as never)
      expect(u.load?.max ?? 0, `${f.id}`).toBeGreaterThan(0)
    }
  })

  it('擂台的每一級至少有兩個能打的常客（每天抽得到人）', () => {
    const g = game()
    const grades = arenaGrades(g)
    for (const gr of grades) {
      const n = foes(g).filter((f) => ((f.grades as number[] | undefined) ?? grades).includes(gr)).length
      expect(n, `第 ${gr} 級`).toBeGreaterThanOrEqual(2)
    }
  })

  it('id 前綴 af_；name、text 有寫就不是空的；擂台本身不掛題材標籤，每個常客照對手的性別掛 male_partner 或 female_partner（使用者 2026-12-04；對手的性別看敵人 desc 的「他」「她」）', () => {
    const g = game()
    for (const f of foes(g)) {
      expect(f.id).toMatch(/^af_[a-z0-9_]+$/)
      if (f.name !== undefined) expect(String(f.name).trim()).not.toBe('')
      if (f.text !== undefined) expect(String(f.text).trim()).not.toBe('')
      const desc = String(g.k.content.get<ContentEntry & { desc?: string }>('enemy', f.foe as string)?.desc ?? '')
      const want = desc.includes('她') ? 'female_partner' : desc.includes('他') ? 'male_partner' : undefined
      expect(want, `${f.id}：敵人的 desc 看不出性別`).toBeDefined()
      expect(f.tags, `${f.id}`).toEqual([want])
    }
  })
})
