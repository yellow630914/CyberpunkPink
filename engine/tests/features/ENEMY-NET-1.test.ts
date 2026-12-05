import { describe, expect, it } from 'vitest'
import { netEnemyWarnings } from '../../src/features/enemies'

// ENEMY-NET-1 Q1：打法 none 的網內程式不能寫 constructs（DATA 6.2），檢查不該要它們寫
function fakeContent(entries: Record<string, unknown>[]) {
  return {
    hasKind: (k: string) => k === 'enemy',
    list: () => entries,
    get: (_k: string, id: string) => entries.find((e) => e.id === id),
  } as never
}

describe('ENEMY-NET-1：netEnemyWarnings 略過打法 none 的網內單位', () => {
  it('mode none 的程式不報', () => {
    expect(netEnemyWarnings(fakeContent([{ id: 'en_prog_mirror', name: '鏡', kind: 'program', mode: 'none' }]))).toEqual([])
  })
  it('會打人的程式沒寫 constructs 照報', () => {
    const w = netEnemyWarnings(fakeContent([{ id: 'en_prog_x', name: 'X', kind: 'program' }]))
    expect(w).toHaveLength(1)
    expect(w[0]).toContain('en_prog_x')
  })
})
