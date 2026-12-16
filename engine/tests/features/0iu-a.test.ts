// 0iu-A（引擎一側）：遊戲進行中用核心的 rules 變更改 contentOff：立刻生效、存讀之後還在；送出的值沒排序、有重複也收（0iu-B 起先正規化再比）。
// 新不變式（待編號）見 dev/work/0iu-a.md。
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import { CORE_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { eventOpenable } from '../../src/features/director'
import { ChangeError } from '../../src/core'

vi.setConfig({ testTimeout: 60_000 })

const mk = (): Game => new Game({ features: allFeatures(), content: [CORE_PACK] } as never)
const rulesDraft = (contentOff: string[]) => ({
  kind: 'system' as const, action: 'rules.content_off', location: { district: 'test', block: 'empty_room' }, party: [], timeline: [],
  changes: [{ op: 'rules', patch: { contentOff } }], outcome: { result: 'ok', summary: '改篩選' },
})

describe('0iu-A 引擎：遊戲中改 contentOff', () => {
  it('0iu-A 不變式 1：rules 變更寫進 state.rules.contentOff，引擎的過濾（帶這個標籤的事件）馬上不出現；改回來就回來', () => {
    const g = mk()
    expect(eventOpenable(g.state.rules, { tags: ['puppet_amnesia'] })).toBe(true)
    g.commit(rulesDraft(['puppet_amnesia']))
    expect(g.state.rules.contentOff).toEqual(['puppet_amnesia'])
    expect(eventOpenable(g.state.rules, { tags: ['puppet_amnesia'] })).toBe(false)
    expect(eventOpenable(g.state.rules, { tags: ['public'] })).toBe(true)
    g.commit(rulesDraft([]))
    expect(eventOpenable(g.state.rules, { tags: ['puppet_amnesia'] })).toBe(true)
  })
  it('0iu-A 不變式 2：存讀之後篩選還在（存檔的 rules）', () => {
    const g = mk()
    g.commit(rulesDraft(['contract', 'puppet_amnesia']))
    const raw = g.save()
    const h = mk()
    expect(h.state.rules.contentOff).toEqual([])
    expect(h.load(raw)).toBeNull()
    expect(h.state.rules.contentOff).toEqual(['contract', 'puppet_amnesia'])
    expect(eventOpenable(h.state.rules, { tags: ['contract'] })).toBe(false)
  })
  it('0iu-A 不變式 7（0iu-B 改）：送出的 contentOff 沒排序、有重複也收，先正規化再比；存進去的是排序去重後的值（介面的 contentOffWith 照舊送清過的）', () => {
    const g = mk()
    g.commit(rulesDraft(['public', 'contract', 'public']))
    expect(g.state.rules.contentOff).toEqual(['contract', 'public'])
    g.commit(rulesDraft(['contract', 'public']))
    expect(g.state.rules.contentOff).toEqual(['contract', 'public'])
    // 不合格式的標籤照舊被拒、狀態不變（0iu-B 只放寬順序與重複）
    expect(() => g.commit(rulesDraft(['public', '']))).toThrow(ChangeError)
    expect(g.state.rules.contentOff).toEqual(['contract', 'public'])
  })
})
