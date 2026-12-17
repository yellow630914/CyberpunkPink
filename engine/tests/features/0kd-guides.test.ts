// 0kd-A：指南的觸發（測試 session 的報告 dev/reports-gt2.md）。讀正式包。
// 不變式 3720：掃橋走事件視窗（照常過、假身分、掉頭）時，第一次開那個視窗就收「被掃到」（g_scan）。
import { describe, expect, it, vi } from 'vitest'
import { guideLog } from '../../src'
import { effectCtx } from '../../src'
import { commitChanges, packGame } from '../helpers/0cs-pack'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

const gate = { point: 'gate_a', name: '企業大門', strength: 2, faction: 'hizakura' }

describe('0kd 指南觸發（不變式 3720）', () => {
  it('掃橋開了事件視窗（強度 2、要選照常過）：收 g_scan', () => {
    const g = packGame(11)
    commitChanges(g, g.k.effects.resolve([{ kind: 'hostility', key: 'hizakura', amount: 100 }] as never, effectCtx(g.k, g.state, { source: 'builtin' })).changes)
    expect(guideLog(g.state).got).not.toContain('g_scan')
    const rs = g.launch('scan', gate, { by: 'shell' } as never)
    console.log(rs.map((r) => r.action), guideLog(g.state).got.join(','))
    expect(guideLog(g.state).got).toContain('g_scan')
  })
  it('輿論戰開場（opinion.start）：收 g_opinion', () => {
    const g = packGame(12)
    const rs = g.launch('opinion', { topic: 'tp_doll_contract', foe: 'pr_hizakura' } as never, { by: 'shell' })
    expect(rs.map((r) => r.action)).toContain('opinion.start')
    expect(guideLog(g.state).got).toContain('g_opinion')
  })
})
