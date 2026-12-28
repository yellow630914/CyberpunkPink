// v0.1.8：人少時遭遇從尾巴砍（core/rules/encounter.ts），首領要排在前面才留得住。
import { describe, expect, it } from 'vitest'
import { drawnRanks } from '../../src/features/netrun/start'
import { byId } from '../helpers/0cs-pack'
import type { Rec } from '../helpers/0cs-pack'

describe('不變式 5108：內建委託寫了首領的那一場，一個人去首領也在', () => {
  const rows = [...byId('commission').values()].flatMap((c: Rec) => ((c.stages ?? []) as Rec[]).flatMap((s, i) =>
    Object.entries((s.faces ?? {}) as Rec).filter(([, f]) => ((f as Rec)?.encounter ?? []).includes('boss')).map(([face, f]) => ({ at: `${c.id}/${i + 1}/${face}`, ranks: (f as Rec).encounter as string[] }))))
  it('首領排第一位；照一個人縮減之後還在', () => {
    expect(rows.length).toBeGreaterThan(10)
    for (const { at, ranks } of rows) {
      expect([at, ranks[0]]).toEqual([at, 'boss'])
      expect([at, drawnRanks(ranks as never, {} as never, 1)]).toEqual([at, expect.arrayContaining(['boss'])])
    }
  })
  it('寫在雜兵後面的首領會被砍掉（所以轉換器把他排到前面）', () => {
    expect(drawnRanks(['minion', 'boss'], {} as never, 1)).toEqual(['minion'])
  })
})
