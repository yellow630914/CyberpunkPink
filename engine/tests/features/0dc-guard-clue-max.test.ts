// 驗收測試：dev/work/0dc-partner-kit.md 第一節（待修清單第 2 項，FIX-scale 問題 2）。不變式 2897。
//   踩點開出來的守備線索不寫確切人數：隊伍不足四人時遭遇照人數縮減（ENEMIES 第 13 節），生成時不知道出戰人數，
//   所以線索寫「最多 N 個人」（現實面）與「最多 N 個守衛」（只有內海的階段）；N 還是模板那一組遭遇的人數，位階的說明照舊。
//   副本裡的遭遇、揭開的 reveal（guards: n）都不動。
// 規格：ENEMIES 第 13 節（執行時縮減）；FIXER 第 3 節（踩點的未知）；COMMISSIONS 6.1 節。
// 內容用示意世界（testkit 的 testWorld）與內海的示意世界（makeNetCommissionGame），不讀 engine/data 與正式包。
// 跑法：npx vitest run tests/features/0dc-guard-clue-max.test.ts

import { describe, expect, it } from 'vitest'
import type { FixerEntry, GenTrace } from '../../src/features/fixer'
import { generateTrace } from '../../src/features/fixer'
import { NET_FIXER, makeNetCommissionGame, makeWorldGame, testWorld } from '../../src/testkit'

type Rec = Record<string, any>

const guardsOf = (t: GenTrace) => (t.offer?.unknowns ?? []).filter((u) => u.cat === 'guard')
const stageOf = (t: GenTrace, n: number): Rec => (t.offer!.commission.stages as Rec[])[n - 1]!

describe('現實面的守備線索：最多 N 個人', () => {
  const { game: g } = makeWorldGame({ world: testWorld() as never })
  const fixer = g.k.content.get<FixerEntry>('fixer', 'fx_tw_broker')!
  const traces = Array.from({ length: 40 }, (_, i) => generateTrace(g.k, g.state, { fixer, seed: `dc/${i}` }))

  it('生成得出委託，而且至少有一些守備線索（不然下面的檢查是空的）', () => {
    expect(traces.every((t) => t.offer)).toBe(true)
    expect(traces.flatMap(guardsOf).length).toBeGreaterThan(5)
  })

  it('每一條守備線索寫「最多 N 個人」，不再寫確切的人數', () => {
    for (const t of traces) for (const u of guardsOf(t)) {
      expect(u.text, u.text).toMatch(/^第 \d+ 階段的守備：最多 \d+ 個人（.+）。$/)
      expect(u.text).not.toMatch(/守備：\d+ 個人/)
    }
  })

  it('N 就是模板那一組遭遇的人數，括號裡的位階說明照舊；揭開的還是那一階段的守備', () => {
    for (const t of traces) for (const u of guardsOf(t)) {
      const n = (u.reveal as { guards: number }).guards
      const enc = (stageOf(t, n).faces as Rec).meat.encounter as string[]
      expect(u.text).toContain(`第 ${n} 階段的守備：最多 ${enc.length} 個人`)
      const ranks = { minion: '雜兵', elite: '精英', boss: '首領' } as Record<string, string>
      for (const r of new Set(enc)) expect(u.text).toContain(`${ranks[r]} ${enc.filter((x) => x === r).length}`)
    }
  })
})

describe('只有內海的階段的守備線索：最多 N 個守衛', () => {
  const t = makeNetCommissionGame({ offer: 'generated' })
  const g = t.game
  const fixer = g.k.content.get<FixerEntry>('fixer', NET_FIXER)!
  const traces = Array.from({ length: 40 }, (_, i) => generateTrace(g.k, g.state, { fixer, seed: `dcn/${i}` }))
  const netGuards = traces.flatMap(guardsOf).filter((u) => u.face === 'net')

  it('內海面的守備線索寫「最多 N 個守衛」', () => {
    expect(netGuards.length).toBeGreaterThan(0)
    for (const u of netGuards) {
      expect(u.text, u.text).toMatch(/^第 \d+ 階段內海的守備：最多 \d+ 個守衛（.+）。$/)
      expect(u.text).not.toMatch(/守備：\d+ 個守衛/)
    }
  })

  it('同一個世界裡有現實面的守備線索時，一樣是「最多」', () => {
    for (const u of traces.flatMap(guardsOf).filter((x) => x.face !== 'net')) expect(u.text, u.text).toMatch(/守備：最多 \d+ 個人/)
  })
})
