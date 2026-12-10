// 0s 重驗 0eb（dev/work/0eb-texts-idle.md 第七節第 2～4 點；第 1、5 點在 verify-0cw-fallback）：真 AI（Haiku）。
// - 開局 newGame 之後 await textsIdle：錨（creation.commit）不是 writing；
// - 在家睡覺（commitNarrated）之後 textsIdle：那一則不是 writing、有正文；
// - rewriteText、moreText（continue、rewrite；故意不 await）之後 textsIdle：不是 writing、正文換過；
// - 開了潤色的鏈（ai.polish[鏈代號]）：textsIdle 回來時寫回的是潤色的（帳本最後一份 polish 的回應出現在正文）。
// 輸出 dev/reports/0s-verify/0eb-idle.md；帳本 dev/reports/0s-runs/verify-0eb.md。
import { mkdirSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildCreationReport } from '../../src/features/creation'
import { sleepDraft } from '../../src/features/rest'
import { HAS_KEY, Ledger, leaks, realGame, writeLedger } from './kit'
import { draftFor, proseOf } from './flow'
import { Player } from './player'

const OUT = '../dev/reports/0s-verify/'

describe.skipIf(!HAS_KEY)('0s 重驗 0eb textsIdle', () => {
  it('開局、出門、重寫、續寫、潤色', async () => {
    const ledger = new Ledger()
    const out: string[] = []
    let bad = 0
    const ok = (cond: boolean, msg: string) => { out.push(`- ${msg}：${cond ? '✔' : '✘'}`); if (!cond) bad++ }
    for (const [n, origin] of (['hive', 'oldport'] as const).entries()) {
      out.push(`## ${origin}`, '')
      const g = realGame(ledger, { ai: { ai: true, combat_text: true, sceneAi: 'closing' } })
      g.newGame({ seed: 20261800 + n, setup: (state, k) => buildCreationReport(k, state, { ...draftFor(g, origin) } as never) })
      let t0 = Date.now()
      await g.textsIdle()
      const anchor = g.state.reports.find((r) => r.narration?.covers)
      const st0 = anchor ? g.textInfo(anchor.id)?.status : undefined
      ok(!!anchor && st0 !== 'writing', `開局 textsIdle（等了 ${Date.now() - t0} ms）回來時錨 status ${st0}，正文 ${anchor ? proseOf(anchor).length : 0} 字`)
      const r = await g.commitNarrated(sleepDraft(g.k, g.state), { mode: 'new', label: '在家睡覺' })
      const rep = r.reports.find((x) => ['writing', 'written', 'missing'].includes(g.textInfo(x.id)?.status ?? '')) ?? r.reports[r.reports.length - 1]!
      const stA = g.textInfo(rep.id)?.status
      t0 = Date.now()
      await g.textsIdle()
      const p1 = proseOf(g.state.reports.find((x) => x.id === rep.id)!)
      ok(g.textInfo(rep.id)?.status !== 'writing' && p1.length > 0, `在家睡覺：commitNarrated 回來時 ${stA}；textsIdle（${Date.now() - t0} ms）之後 ${g.textInfo(rep.id)?.status}、正文 ${p1.length} 字`)
      // rewriteText（同步回傳，不 await）
      const blk = g.rewriteText(rep.id)
      t0 = Date.now()
      await g.textsIdle()
      const p2 = proseOf(g.state.reports.find((x) => x.id === rep.id)!)
      ok(g.textInfo(rep.id)?.status !== 'writing' && p2.length > 0, `rewriteText（${blk ?? '開始了'}）→ textsIdle（${Date.now() - t0} ms）：${g.textInfo(rep.id)?.status}、正文 ${p2.length} 字、和重寫前${p2 === p1 ? '相同' : '不同'}`)
      // moreText continue（不 await）
      void g.moreText(rep.id, { mode: 'continue' })
      t0 = Date.now()
      await g.textsIdle()
      const p3 = proseOf(g.state.reports.find((x) => x.id === rep.id)!)
      ok(g.textInfo(rep.id)?.status !== 'writing' && p3.length > p2.length && p3.startsWith(p2.slice(0, 20)), `moreText continue → textsIdle（${Date.now() - t0} ms）：${g.textInfo(rep.id)?.status}、正文 ${p2.length} → ${p3.length} 字`)
      // moreText rewrite（不 await）
      void g.moreText(rep.id, { mode: 'rewrite', direction: '寫短一點，只寫躺下的那一刻。' })
      t0 = Date.now()
      await g.textsIdle()
      const p4 = proseOf(g.state.reports.find((x) => x.id === rep.id)!)
      ok(g.textInfo(rep.id)?.status !== 'writing' && p4.length > 0 && p4 !== p3, `moreText rewrite → textsIdle（${Date.now() - t0} ms）：${g.textInfo(rep.id)?.status}、正文 ${p3.length} → ${p4.length} 字`)
      out.push(`  - 最後的正文前 120 字：${p4.slice(0, 120).replace(/\n+/g, ' ')}`, '')
    }
    // 潤色
    out.push('## 潤色（polish）', '')
    {
      // 潤色只對自由行動那條鏈（UI 的設定開關是 polish: { free }）；Player.act 之後會 await textIdle（現在等同 textsIdle）
      const g = realGame(ledger, { ai: { ai: true, combat_text: true, sceneAi: 'closing', polish: { free: true } } })
      const P = new Player(g, ledger)
      g.newGame({ seed: 20261810, setup: (state, k) => buildCreationReport(k, state, { ...draftFor(g, 'hive') } as never) })
      await g.textsIdle()
      const r0 = ledger.rows.length
      const n0 = g.state.reports.length
      const t0 = Date.now()
      await P.act({ kind: 'free', text: '我泡了一杯即溶咖啡，坐在窗邊喝' })
      const ms = Date.now() - t0
      const rows = ledger.rows.slice(r0)
      const pol = rows.filter((x) => x.task === 'polish')
      const rep = g.state.reports.slice(n0).filter((x) => proseOf(x)).at(-1)
      const prose = proseOf(rep)
      const lastPol = pol[pol.length - 1]?.text ?? ''
      const lastNar = rows.filter((x) => x.task === 'narrate').at(-1)?.text ?? ''
      const snippet = prose.slice(0, 30)
      out.push(`- 這一步的任務：${rows.map((x) => x.task).join('、')}；act＋textIdle 共 ${ms} ms；那一則 ${rep?.action ?? '-'} status ${rep ? g.textInfo(rep.id)?.status : '-'}`)
      const tail = prose.slice(-30)
      ok(pol.length > 0 && !!rep && g.textInfo(rep.id)?.status !== 'writing' && !!snippet && lastPol.includes(snippet) && lastPol.includes(tail) && lastNar !== lastPol, `textIdle／textsIdle 回來時寫回的是潤色的（正文頭尾各 30 字都在 polish 的回應裡；narrate 與 polish 的回應不同：${lastNar !== lastPol}；正文尾 30 字在 narrate 的回應裡：${lastNar.includes(tail)}；字數 narrate ${lastNar.length}／polish ${lastPol.length}／正文 ${prose.length}）`)
      out.push(`  - 正文前 120 字：${prose.slice(0, 120).replace(/\n+/g, ' ')}`, '')
    }
    const t = ledger.totals()
    const md = ['# 0s 重驗 0eb：textsIdle 等全部寫正文（自動產生）', '', `tests/real-ai/verify-0eb.test.ts；${new Date().toISOString()}`, '', `- AI：${t.calls} 次呼叫、約 US$${t.usd.toFixed(3)}、錯誤 ${t.errors}`, '', ...out, ''].join('\n')
    mkdirSync(OUT, { recursive: true })
    if (!leaks(md)) writeFileSync(`${OUT}0eb-idle.md`, md)
    writeLedger('verify-0eb', ledger, { title: '0s 重驗 0eb 帳本' })
    expect(bad, '0eb 有不符').toBe(0)
  }, 30 * 60 * 1000)
})
