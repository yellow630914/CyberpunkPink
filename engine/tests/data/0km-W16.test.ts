// 工單 0km-W16：敵人 tags（不變式 3828）。黑蕾絲與遺魂帶 pleasure_foe（快感型）；其他敵人沒有；轉成單位後帶這個標籤（構裝修正的 vs 讀它）。
// 依據 dev/work/0km-plan.md G9、3.15。讀正式包；重建（build_all）前是紅的。不變式（待編號）。
import { describe, expect, it } from 'vitest'
import { enemyUnit } from '../../src/features/enemies/stats'
import { listOf, packGame } from '../helpers/0cs-pack'

const PLEASURE = ['en_ng_lace_black', 'en_netvigil_blacklace', 'en_lace_black_veil', 'en_lace_black_vestment', 'en_whisper_remnant', 'en_ghost_wreck', 'en_nc_lace_flux_black', 'en_lace_gatekeeper_black', 'en_lace_wild_veil', 'en_ghost_imprint']

describe('0km-W16：敵人 tags', () => {
  it('黑蕾絲與遺魂帶 pleasure_foe，其他敵人沒有', () => {
    const enemies = listOf('enemy')
    for (const id of PLEASURE) expect(enemies.find((e) => e.id === id)?.tags, id).toEqual(['pleasure_foe'])
    const others = enemies.filter((e) => !PLEASURE.includes(e.id as string) && e.tags !== undefined)
    expect(others.map((e) => e.id)).toEqual([])
  })

  it('轉成單位後帶 pleasure_foe；其他敵人的單位沒有', () => {
    const g = packGame(7)
    const tagsOf = (id: string): string[] => {
      const e = listOf('enemy').find((x) => x.id === id)!
      const grade = Math.min(Math.max(1, (e.grades as number[])[0]!), 5)
      return enemyUnit(g.k, g.state, { id }, { grade, allyCount: 1, mode: e.kind === 'lace' || e.kind === 'program' ? 'net' : undefined }).tags as string[]
    }
    for (const id of PLEASURE) expect(tagsOf(id), id).toContain('pleasure_foe')
  })

  it('具名敵人的 base 指向遺魂時沿用 tags', () => {
    const named = listOf('enemy').find((e) => e.id === 'en_nm_org_under_1')!
    expect(named.base).toBe('en_ghost_wreck')
    const g = packGame(7)
    const u = enemyUnit(g.k, g.state, { id: 'en_nm_org_under_1' }, { grade: 1, allyCount: 1, mode: 'net' })
    expect(u.tags).toContain('pleasure_foe')
  })
})
