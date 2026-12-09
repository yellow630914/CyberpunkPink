// 0s 接線檢查：正式世界建角之後做一次自由行動，真的 AI 判定與寫正文；看帳本有記到、報告有正文、用量寫回報告、狀態與存檔裡沒有金鑰。
// 跑法：cd engine && npm run test:real-ai -- wiring
import { afterAll, describe, expect, it } from 'vitest'
import { buildCreationReport } from '../../src/features/creation'
import { HAS_KEY, Ledger, leaks, realGame, writeLedger } from './kit'
import { draftFor, len, proseOf } from './flow'

describe.skipIf(!HAS_KEY)('0s 接線：自由行動走真的 AI', () => {
  const ledger = new Ledger()
  const notes: string[] = []
  afterAll(() => { if (ledger.rows.length) writeLedger('wiring', ledger, { title: '0s 接線檢查', notes }) })

  it('一次自由行動：judge 與 narrate 都打到 Anthropic、結果寫回狀態', async () => {
    const g = realGame(ledger)
    ledger.step('建角')
    g.newGame({ seed: 20261209, setup: (state, k) => buildCreationReport(k, state, draftFor(g, 'hive')) })
    expect(g.state.pc).toBeTruthy()
    ledger.step('自由行動')
    let r = await g.act({ kind: 'free', text: '我在住處附近的巷口找找有沒有人掉了東西' })
    notes.push(`第一次 status=${r.status}；步驟：${r.run.steps.map((s) => `${s.id}:${s.status}`).join(' ')}`)
    // 待修（0s）：結構化輸出的 schema 不合 Anthropic 的規定，第一次 400；服務商之後改走「只回 JSON」。玩家按重試
    const failed = r.run.steps.find((s) => s.status === 'failed')
    if (r.status === 'paused' && failed) { ledger.step('自由行動（重試）'); r = await g.retryStep(failed.id) }
    notes.push(`status=${r.status}；步驟：${r.run.steps.map((s) => `${s.id}:${s.status}`).join(' ')}`)
    expect(r.status).toBe('applied')
    expect(ledger.rows.length).toBeGreaterThan(0)
    expect(ledger.rows.filter((x) => x.error).length).toBeLessThanOrEqual(1)
    await g.textIdle()
    const rep = g.state.reports.find((x) => x.id === r.reports[0]!.id)
    notes.push(`正文字數 ${len(proseOf(rep))}；usage=${JSON.stringify((rep as { usage?: unknown } | undefined)?.usage ?? null)}`)
    notes.push(`正文開頭：${proseOf(rep).slice(0, 80)}`)
    expect(len(proseOf(rep))).toBeGreaterThan(20)
    expect(leaks(JSON.stringify(g.state))).toBe(false)
    expect(leaks(g.save())).toBe(false)
  })
})
