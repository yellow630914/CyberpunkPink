// 0s 重驗 0ef（回來的鄰居 ev_ms_returned_neighbor 開場正文的 $a 補上 cast { role: a, gen: {} }；dev/work/0ef-returned-neighbor-cast.md）。
// 真 AI（Haiku，kit 預設）。存檔：dev/reports/0s-saves/late-hive.json（事件在蜂巢區）。開事件用 g.launch（繞過觸發點、地點、時段、
// 吉祥物計數 6 的條件）。看：事件開著時 cast 有沒有 $a、名字是誰；畫面正文（eventView.text）有沒有殘留「$a」；選項的正文（AI）有沒有寫到這個人、
// 有沒有殘留代號；三個選項各走一次（o2 是潛行檢定，成敗都記）。寫法照 verify-0dx.test.ts。
// 輸出：dev/reports/0s-verify/0ef.auto.md；帳本 dev/reports/0s-runs/verify-0ef.md。
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Game } from '../../src'
import { chooseOption, eventView } from '../../src/features/director'
import { HAS_KEY, Ledger, leaks, realGame, writeLedger } from './kit'
import { proseOf } from './flow'
import { Player } from './player'

const SAVES = '../dev/reports/0s-saves/'
const OUT = '../dev/reports/0s-verify/'
const sys = (g: Game, action: string, changes: unknown[], summary: string) =>
  g.commit({ kind: 'system', action, location: { ...g.state.location }, party: [], timeline: [], changes: changes as never[], outcome: { result: 'ok', summary } } as never)

describe.skipIf(!HAS_KEY)('0s 重驗 0ef', () => {
  it('0ef', async () => {
    const ledger = new Ledger()
    const out: string[] = []
    const bad: string[] = []
    let base = readFileSync(SAVES + 'late-hive.json', 'utf8')
    {
      const g0 = realGame(ledger, { ai: { ai: true, combat_text: true, sceneAi: 'closing' } })
      const err = g0.load(base)
      if (err) throw new Error(`讀不了存檔：${err}`)
      const P0 = new Player(g0, ledger)
      const log = await P0.clear()
      out.push(`- 存檔讀進來先清掉眼前的事：${log.join('、') || '（沒有）'}`, '')
      base = g0.save()
    }
    let names = 0, codes = 0, total = 0
    const runs: Array<{ opt: string; adv: number }> = [
      { opt: 'o1', adv: 0 }, { opt: 'o2', adv: 0 }, { opt: 'o3', adv: 0 },
      { opt: 'o1', adv: 3 }, { opt: 'o2', adv: 5 }, { opt: 'o3', adv: 7 },
    ]
    for (const run of runs) {
      const g = realGame(ledger, { ai: { ai: true, combat_text: true, sceneAi: 'closing' } })
      const err = g.load(base)
      if (err) throw new Error(`讀不了存檔：${err}`)
      if (run.adv > 0) sys(g, 'test.verify_rng', [{ op: 'rng', advance: run.adv }], `（繞過）骰子推進 ${run.adv} 格。`)
      const P = new Player(g, ledger)
      out.push(`### ${run.opt}（骰子推進 ${run.adv} 格）`, '')
      await P.step(`回來的鄰居 ${run.opt}`, async () => {
        const opened = g.launch('event', { event: 'ev_ms_returned_neighbor' })
        await g.textsIdle()
        const v = eventView(g.k, g.state)
        if (!v) { out.push(`- ✘ 事件沒開起來：${opened.map((r) => r.outcome?.summary).join('｜')}`); bad.push(`${run.opt}：事件沒開`); return }
        const a = v.cast.find((c) => c.role === 'a')
        const nm = a?.name ?? ''
        out.push(`- cast：${v.cast.map((c) => `$${c.role}=${c.actor}（${c.name}）`).join('、') || '（無）'}`)
        out.push(`- 畫面正文：${v.text.replace(/\s+/g, ' ')}`)
        const openRep = [...g.state.reports].reverse().find((r) => r.action === 'event.open')
        out.push(`- event.open 報告的摘要（AI 關著或失敗時畫面顯示這個）：${(openRep?.outcome?.summary ?? '（沒有）').replace(/\s+/g, ' ')}`)
        out.push(`- event.open 的 AI 正文：${proseOf(openRep).replace(/\s+/g, ' ').slice(0, 500) || '（沒有）'}`)
        if ((openRep?.outcome?.summary ?? '').includes('$a')) bad.push(`${run.opt}/${run.adv}：event.open 摘要殘留 $a`)
        if (nm && proseOf(openRep) && !proseOf(openRep).includes(nm)) bad.push(`${run.opt}/${run.adv}：開頭 AI 正文沒寫到名字`)
        const c1: Array<[string, boolean]> = [['cast 有 $a', !!a], ['$a 有名字', !!nm && !nm.includes('$')], ['畫面正文沒有殘留 $a', !v.text.includes('$a')], ['畫面正文寫了名字', !!nm && v.text.includes(nm)]]
        for (const [n, ok] of c1) { out.push(`  - ${ok ? '✔' : '✘'} ${n}`); if (!ok) bad.push(`${run.opt}/${run.adv}：${n}`) }
        for (const o of v.options) out.push(`- 選項 ${o.id}：「${o.text}」${o.locked ? `（鎖：${o.locked}）` : ''}`)
        const actor = a ? g.state.actors[a.actor] : undefined
        out.push(`- 這個人：${a?.actor ?? '?'}；名字 ${actor?.name ?? '？'}；性別 ${String((actor as unknown as { gender?: string })?.gender ?? '?')}`)
        let reps
        try { reps = await P.narrate(() => chooseOption(g.k, g.state, run.opt), `回來的鄰居/${run.opt}`) } catch (e) { out.push(`- ✘ 選 ${run.opt} 失敗：${(e as Error).message}`); bad.push(`${run.opt}：選不了`); return }
        await g.textsIdle()
        for (const r of reps) {
          if (r.kind === 'system') continue
          const t = proseOf(r)
          out.push(`- 選 ${run.opt}：${r.action}｜${r.outcome?.result ?? ''}｜${(r.outcome?.summary ?? '').replace(/\n/g, ' ')}${t ? `｜正文：${t.replace(/\s+/g, ' ').slice(0, 600)}` : ''}`)
          if (r.action === 'event.close' && t) {
            total++
            if (nm && t.includes(nm)) names++
            if (/\$[a-d]\b|\$pc/.test(t)) { codes++; bad.push(`${run.opt}/${run.adv}：正文殘留代號`) }
          }
        }
        out.push(`- 之後：事件 ${eventView(g.k, g.state) ? `還開著（${eventView(g.k, g.state)!.event}）` : '關了'}`)
        const left = await P.clear()
        if (left.length) out.push(`- 收尾：${left.join('、')}`)
      })
      for (const f of P.findings) out.push(`- 發現（${f.kind}）：${f.text}`)
      out.push('')
    }
    const t = ledger.totals()
    const md = ['# 0s 重驗 0ef（自動輸出）', '', `自動產生（tests/real-ai/verify-0ef.test.ts；${new Date().toISOString()}）。開事件、推進骰子是標明的繞過。`, '',
      `- AI：${t.calls} 次呼叫、約 US$${t.usd.toFixed(4)}、錯誤 ${t.errors}、拒絕 ${t.refusals}`,
      `- 收尾正文 ${total} 份：寫到 $a 名字的 ${names} 份；殘留代號的 ${codes} 份`,
      `- ✘ 的項目：${bad.length ? bad.join('；') : '（沒有）'}`, '', ...out, ''].join('\n')
    mkdirSync(OUT, { recursive: true })
    if (!leaks(md)) writeFileSync(`${OUT}0ef.auto.md`, md)
    writeLedger('verify-0ef', ledger, { title: '0s 重驗 0ef 帳本' })
    expect(leaks(md)).toBe(false)
  }, 30 * 60 * 1000)
})
