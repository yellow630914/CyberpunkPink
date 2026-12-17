// 0kb：讀牆報得知 info 線索，摘要不把提示寫兩次（記憶的白話行就是提示本身）。不變式 3712。

import { describe, expect, it, vi } from 'vitest'
import { weekNumberOf } from '../../src'
import { leadBoard, readLeadDraft } from '../../src/features/leads'
import { byId, pass, packGame } from '../helpers/0cs-pack'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

describe('0kb 讀牆報的摘要', () => {
  it('info 線索帶記憶效果：摘要裡提示只出現一次，記憶照樣記下', () => {
    const g = packGame(3)
    const leads = byId('lead')
    const isInfoMemo = (id: string): boolean => {
      const l = leads.get(id) as { kind?: string; hint?: string; effects?: { kind?: string; text?: string }[] } | undefined
      return l?.kind === 'info' && !!l.effects?.some((e) => e.kind === 'memory' && e.text === l.hint)
    }
    let pick: { id: string } | undefined
    for (let i = 0; i < 16 && !pick; i++) {
      for (const d of ['hive', 'oldport', 'kabuki42', 'sakuramachi', 'rustbelt', 'under', 'glass_shore', 'crown']) {
        pick = leadBoard(g.k, g.state, { district: d }).find((b) => isInfoMemo(b.id))
        if (pick) break
      }
      if (!pick) { const w = weekNumberOf(g.state.time); while (weekNumberOf(g.state.time) === w) pass(g, 1440) }
    }
    expect(pick, '16 週內牆報上要有一條帶記憶的 info 線索').toBeTruthy()
    const hint = (leads.get(pick!.id) as { hint: string }).hint
    const d = readLeadDraft(g.k, g.state, pick!.id)
    expect(d.outcome!.summary.split(hint.slice(0, 20)).length - 1).toBe(1)
    expect(d.changes.some((c) => c.op === 'npcs.memory.add')).toBe(true)
  })
})
