// 0ik⑩：世界包的錯誤數不重複算（欄位表報過的欄位，試載入不再報第二次）。
import { describe, expect, it } from 'vitest'
import { checkWorld, errorCount, exportPack, problemsOf } from '../../src'
import { makePack } from '../../src/testkit'
import { RULES_PACK } from '../../data'
import REAL from '../../packs/base/pack.json'
import { FIELD_TABLES } from '../../data/schemas'
import { allFeatures } from '../../src/features'

const content = (REAL as unknown as { content: Record<string, Array<Record<string, unknown>>> }).content

describe('0ik⑩ 世界包錯誤數', () => {
  const part = content.part![0]!
  const pk = makePack('player', { part: [{ ...part, id: 'part_zz', material: 'nope', grade: 'x', price: -5 }] }, { id: 'mine' })
  const ctx = { tables: FIELD_TABLES, features: allFeatures(), builtin: [RULES_PACK, REAL], packs: [pk] } as never

  it('一筆有 3 個欄位錯就是 3 個錯，不是 6 個（格式與載入各算一次）', () => {
    const check = checkWorld(ctx)
    const list = problemsOf(check, 'mine', 'part', 'part_zz')
    expect(errorCount(list)).toBe(3)
    expect(list.filter((p) => p.source === 'load')).toEqual([])
    const ex = exportPack(ctx, 'mine', check)!
    expect(ex.bad).toHaveLength(1)
    expect(ex.bad[0]!.errors).toBe(3)
  })
})
