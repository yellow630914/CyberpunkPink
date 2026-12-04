// 驗收與不變式測試：M6 收尾修正批・丁（dev/work/M6-fix-review.md 丁組；dev/adr/0022 補記「M6 收尾修正批・丁」）。
// 用 testkit 的 M6 情境（真的 netrun、deep、wreck、colony、evergleam；內容是測試世界的假資料）。
import { describe, expect, it, vi } from 'vitest'
import type { Change } from '../../src'
import { meterOf } from '../../src'
import { readRun } from '../../src/features/netrun'
import { onDefeatAccepted } from '../../src/features/netrun/close'
import { M6_SETUPS } from '../../src/testkit'

vi.setConfig({ testTimeout: 60_000 })

describe('scratch', () => {
  it('traced netrun', () => {
    const { game: g } = M6_SETUPS.site_floors({ seed: 3 })
    g.launch('netrun', { region: 'subnet', grade: 1, traced: true, seed: 5 }, { by: 'test', ref: 'x' })
    const run = readRun(g.state)!
    console.log(run.region, run.id, meterOf(g.k, g.state, 'trace', run.map))
    expect(run).toBeTruthy()
    void onDefeatAccepted
    void ({} as Change)
  })
})
