// 0s 重驗 0cw 第 6 點（dev/work/0cw-*.md「退路」）：寫正文的服務商失敗時，開局的日誌照舊一則一則（建角、兩位夥伴、進門），
// 建角那一則（錨）的 textInfo 是 missing、可以重寫；重寫的請求和第一次相同；重寫好之後其他幾則併進開場白（coveredBy）。
// 故障用 kit 的 Ledger.faults 注入（network、refusal 各一局），重寫時拿掉故障、走真 AI（Haiku）。
// 0eb 重驗（dev/work/0eb-texts-idle.md 第七節）：textsIdle 之後錨不該還在 writing（輪詢留著當量測，應為 0 ms）；多一局 hang（閒置逾時）量 textsIdle 實際等多久。
// 請求內容靠 LEDGER_DUMP（測試裡指到 scratchpad 外的暫存目錄、跑完刪掉）比對。輸出 dev/reports/0s-verify/0cw-fallback.md。
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildCreationReport } from '../../src/features/creation'
import { HAS_KEY, Ledger, leaks, realGame, writeLedger } from './kit'
import { draftFor, proseOf } from './flow'

const OUT = '../dev/reports/0s-verify/'

describe.skipIf(!HAS_KEY)('0s 重驗 0cw 退路', () => {
  it('寫正文失敗時的開局日誌與重寫', async () => {
    const ledger = new Ledger()
    const out: string[] = []
    let bad = 0
    const dir = mkdtempSync(join(tmpdir(), 'cw-'))
    process.env.LEDGER_DUMP = dir
    process.env.LEDGER_DUMP_TASKS = 'narrate'
    const reqOf = (f: string) => { const d = JSON.parse(readFileSync(join(dir, f), 'utf8')) as { system: unknown; messages: unknown }; return JSON.stringify({ system: d.system, messages: d.messages }) }
    try {
      for (const [n, kind] of (['network', 'refusal', 'hang'] as const).entries()) {
        out.push(`## 故障：${kind}`, '')
        const IDLE = 4000
        const g = realGame(ledger, { ai: { ai: true, combat_text: true, sceneAi: 'closing' }, ...(kind === 'hang' ? { idleTimeoutMs: IDLE } : {}) })
        ledger.faults.push({ task: 'narrate', kind, times: 20 })
        const before = new Set(readdirSync(dir))
        g.newGame({ seed: 20261700 + n, setup: (state, k) => buildCreationReport(k, state, { ...draftFor(g, 'hive') } as never) })
        const tIdle = Date.now()
        await g.textsIdle()
        out.push(`- 開局 textsIdle 等了 ${Date.now() - tIdle} ms${kind === 'hang' ? `（閒置上限 ${IDLE} ms）` : ''}`)
        const waitDone = async (id: string | undefined) => { const t0 = Date.now(); while (id && g.textInfo(id)?.status === 'writing' && Date.now() - t0 < 120_000) await new Promise((r) => setTimeout(r, 500)); return Date.now() - t0 }
        const w0 = await waitDone(g.state.reports.find((r) => r.narration?.covers)?.id)
        out.push(`- textsIdle 之後錨還在 writing 的時間：${w0} ms ${w0 < 50 ? '✔' : '✘'}`)
        if (w0 >= 50) bad++
        ledger.faults.length = 0
        const firstReqs = readdirSync(dir).filter((f) => !before.has(f) && f.endsWith('.req.json')).sort()
        out.push(`- 開局的寫正文請求 ${firstReqs.length} 份（含重試）；注入 ${ledger.injected.filter((x) => x.kind === kind).length} 次`)
        const reps = g.state.reports.filter((r) => !r.retracted)
        const anchor = reps.find((r) => r.narration?.covers)
        for (const r of reps.slice(0, 8)) {
          const ti = g.textInfo(r.id)
          out.push(`- ${r.action}｜${(r.outcome?.summary ?? '').slice(0, 40)}｜status ${ti?.status}、merged ${ti?.merged}${ti?.coveredBy ? `、coveredBy ${ti.coveredBy === anchor?.id ? '錨' : ti.coveredBy}` : ''}｜正文 ${proseOf(r) ? '有' : '無'}`)
        }
        if (!anchor) { out.push('- ✘ 找不到記了 covers 的錨'); bad++; continue }
        const ti0 = g.textInfo(anchor.id)
        const sepOk = reps.every((r) => !g.textInfo(r.id)?.coveredBy)
        out.push(`- 錨：${anchor.action}；status ${ti0?.status}（${ti0?.why ?? ''}）；textMissing ${g.textMissing(anchor.id)}；其他幾則沒有 coveredBy（一則一則列）：${sepOk ? '✔' : '✘'}`)
        if (ti0?.status !== 'missing' || !sepOk) bad++
        // 重寫（故障拿掉）
        const before2 = new Set(readdirSync(dir))
        const block = g.rewriteText(anchor.id)
        const tRe = Date.now()
        await g.textsIdle()
        out.push(`- 重寫的 textsIdle 等了 ${Date.now() - tRe} ms；回來時錨 status ${g.textInfo(anchor.id)?.status}`)
        const w1 = await waitDone(anchor.id)
        out.push(`- 重寫後 textsIdle 之後還在 writing 的時間：${w1} ms ${w1 < 50 ? '✔' : '✘'}`)
        if (w1 >= 50) bad++
        const reReqs = readdirSync(dir).filter((f) => !before2.has(f) && f.endsWith('.req.json')).sort()
        out.push(`- 重寫：${block ?? '開始了'}；請求 ${reReqs.length} 份`)
        if (firstReqs[0] && reReqs[0]) {
          const same = reqOf(firstReqs[0]) === reqOf(reReqs[0])
          out.push(`- 重寫的請求和第一次相同（system＋messages 逐字）：${same ? '✔' : '✘'}`)
          if (!same) {
            bad++
            const a = reqOf(firstReqs[0]), b = reqOf(reReqs[0])
            let i = 0; while (i < a.length && a[i] === b[i]) i++
            out.push(`  - 第 ${i} 字開始不同：第一次「…${a.slice(Math.max(0, i - 40), i + 80)}」／重寫「…${b.slice(Math.max(0, i - 40), i + 80)}」`)
          }
        }
        const anchor2 = g.state.reports.find((r) => r.id === anchor.id)!
        const ti1 = g.textInfo(anchor.id)
        const covered = reps.filter((r) => r.id !== anchor.id && g.textInfo(r.id)?.coveredBy === anchor.id).map((r) => r.action)
        out.push(`- 重寫之後：錨 status ${ti1?.status}；併進開場白的 ${covered.join('、') || '（沒有）'}`, `  - 開場白前 200 字：${proseOf(anchor2).slice(0, 200).replace(/\n+/g, ' ')}`, '')
        if (ti1?.status !== 'written') bad++
      }
    } finally {
      delete process.env.LEDGER_DUMP
      delete process.env.LEDGER_DUMP_TASKS
      rmSync(dir, { recursive: true, force: true })
    }
    const t = ledger.totals()
    const md = ['# 0s 重驗 0cw 第 6 點（寫正文失敗的退路）', '', `自動產生（tests/real-ai/verify-0cw-fallback.test.ts；${new Date().toISOString()}）。故障是 kit 的注入。`, '', `- AI：${t.calls} 次呼叫、約 US$${t.usd.toFixed(3)}、錯誤 ${t.errors}`, '', ...out, ''].join('\n')
    mkdirSync(OUT, { recursive: true })
    if (!leaks(md)) writeFileSync(`${OUT}0cw-fallback.md`, md)
    writeLedger('verify-0cw-fallback', ledger, { title: '0s 重驗 0cw 退路帳本' })
    expect(bad, '0cw 退路有不符').toBe(0)
  }, 30 * 60 * 1000)
})
