// 0s 0cg 重驗：開局人在家裡、出身線堵在家門口（真 AI；只用 Haiku）。
// 七個出身各開一局：記開局的位置（是不是在家的格子地圖、站在哪一格）、任務簿有沒有出身線；
// 在家睡一覺，看會不會彈任務；出門，記彈出的「開頭的相遇」；單數出身選「接下來」、雙數選「現在不管」，
// 記任務簿與節點 1 的地圖標記；再進門、再出門，看會不會再問；home.exit、quest.intro、quest.start 的正文收進 prose。
// 輸出：dev/reports/0s-origin-door/run.md、run-prose.md；帳本 dev/reports/0s-runs/origin-door.md。
import { mkdirSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildCreationReport } from '../../src/features/creation'
import { enterBlock, enterDraft, exitBlock, exitDraft, insideOf } from '../../src/features/home'
import { acceptIntro, introView, questLog, skipIntro } from '../../src/features/quest'
import { sleepBlock, sleepDraft } from '../../src/features/rest'
import { HAS_KEY, Ledger, leaks, realGame, writeLedger } from './kit'
import { draftFor, proseOf } from './flow'
import { Player } from './player'

const ORIGINS = ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under'] as const
const OUT = '../dev/reports/0s-origin-door/'

describe.skipIf(!HAS_KEY)('0s 0cg：出身線堵在家門口', () => {
  it('七個出身', async () => {
    const ledger = new Ledger()
    const rows: string[] = []
    const prose: string[] = []
    const problems: string[] = []
    for (let n = 0; n < ORIGINS.length; n++) {
      const origin = ORIGINS[n]!
      const accept = n % 2 === 0
      const g = realGame(ledger, { ai: { ai: true, combat_text: true, sceneAi: 'closing' } })
      const P = new Player(g, ledger)
      // 0cw：建角時寫一段背景（含標點、符號、英文），要一字不改進開場白的 <story>
      const BG = `在${origin}長大，欠過三次房租——「這次不會了」；口頭禪是 OK, fine。#7`
      const r0 = ledger.rows.length
      g.newGame({ seed: 20261600 + n, setup: (state, k) => buildCreationReport(k, state, { ...draftFor(g, origin), background: BG } as never) })
      await g.textsIdle()
      const line: string[] = []
      const openRows = ledger.rows.slice(r0).filter((r) => r.task === 'narrate')
      line.push(`開局的寫正文請求 ${openRows.length} 份`)
      if (openRows.length !== 1) problems.push(`${origin}：開局寫正文請求 ${openRows.length} 份（應為 1）`)
      const orgActive = () => questLog(g.k, g.state).flatMap((x) => x.quests).filter((q) => q.id.startsWith('org_') && q.status === 'active').map((q) => q.id)
      const inside = insideOf(g.state)
      const at = g.state.maps.at
      line.push(`開局：${g.state.location.block}／${g.state.location.facility ?? '-'}；在家裡 ${inside ? '是' : '否'}；站在 ${at ? `${at.x},${at.y}` : '-'}；任務簿的出身線 ${orgActive().join('、') || '無'}`)
      if (!inside) problems.push(`${origin}：開局不在家裡`)
      if (orgActive().length) problems.push(`${origin}：開局任務簿就有出身線 ${orgActive().join('、')}`)
      // 在家睡一覺：不該彈任務
      const sb = sleepBlock(g.k, g.state)
      if (sb) line.push(`睡不了：${sb}`)
      else {
        await P.narrate(() => sleepDraft(g.k, g.state), '在家睡覺')
        await P.clear()
        const iv = introView(g.k, g.state)
        line.push(`睡完：彈出開頭 ${iv ? iv.title : '無'}；任務簿 ${orgActive().join('、') || '無'}`)
        if (iv) problems.push(`${origin}：在家睡覺彈出了 ${iv.title}`)
      }
      // 出門
      const eb = exitBlock(g.k, g.state)
      if (eb) { line.push(`出不了門：${eb}`); problems.push(`${origin}：出不了門（${eb}）`); rows.push(`- ${origin}：${line.join(' → ')}`); continue }
      await P.narrate(() => exitDraft(g.k, g.state), '出門')
      const asked: string[] = []
      for (let i = 0; i < 8; i++) {
        const iv = introView(g.k, g.state)
        if (!iv) break
        asked.push(`${iv.quest}「${iv.title}」：${iv.text.replace(/\n/g, ' ').slice(0, 80)}`)
        const lockAcc = iv.options.find((o) => o.id === 'accept')?.locked
        if (accept && !lockAcc) await P.narrate(() => acceptIntro(g.k, g.state), '接下來')
        else await P.narrate(() => skipIntro(g.k, g.state), '現在不管')
        if (accept && lockAcc) line.push(`「接下來」被鎖：${lockAcc}`)
      }
      line.push(`出門彈出 ${asked.length} 條：${asked.join('｜') || '無'}`)
      if (!asked.length) problems.push(`${origin}：出門沒有彈出出身線`)
      const marks = questLog(g.k, g.state).flatMap((x) => x.quests).filter((q) => q.id.startsWith('org_') && q.status === 'active').map((q) => `${q.id} 開著的點 ${q.open.map((o) => `${o.node}@${o.where?.kind ?? '-'}:${o.where?.name ?? o.where?.id ?? '-'}`).join('、') || '無'}`)
      line.push(`${accept ? '接下來' : '現在不管'}之後：任務簿 ${orgActive().join('、') || '無'}；出身線的開著的點 ${marks.join('、') || '無'}`)
      if (accept && !orgActive().length) problems.push(`${origin}：接下來之後任務簿沒有出身線`)
      if (!accept && orgActive().length) problems.push(`${origin}：現在不管之後任務簿卻有 ${orgActive().join('、')}`)
      // 再進門、再出門
      const nb = enterBlock(g.k, g.state)
      if (nb) line.push(`進不了門：${nb}`)
      else {
        await P.narrate(() => enterDraft(g.k, g.state), '回家')
        await P.narrate(() => exitDraft(g.k, g.state), '再出門')
        const again = introView(g.k, g.state)
        line.push(`再出門：${again ? `又問了「${again.title}」` : '沒有再問'}`)
        if (again && accept && orgActive().length) problems.push(`${origin}：接了之後再出門又問「${again.title}」`)
        while (introView(g.k, g.state)) await P.narrate(() => skipIntro(g.k, g.state), '現在不管')
      }
      await g.textsIdle()
      rows.push(`- ${origin}（${accept ? '接' : '略'}）：${line.join(' → ')}`)
      for (const r of g.state.reports) {
        if (!/^(home\.(exit|enter)|quest\.(intro|start|skip)|creation\.commit|roster\.)/.test(r.action ?? '')) continue
        const t = proseOf(r)
        prose.push(`### ${origin}・${r.action}`, '', `> ${r.outcome?.summary ?? ''}`, '', t || '（沒有正文）', '')
      }
    }
    const t = ledger.totals()
    const md = [
      '# 0s 0cg 重驗：出身線堵在家門口', '', `自動產生（tests/real-ai/origin-door.test.ts；${new Date().toISOString()}）。單數出身（hive、nomad、oldport、under）選「接下來」，其餘選「現在不管」。`, '',
      `- AI：${t.calls} 次呼叫、約 US$${t.usd.toFixed(3)}、錯誤 ${t.errors}、拒絕 ${t.refusals}`, '',
      '## 問題', '', ...(problems.length ? problems.map((x) => `- ${x}`) : ['- （沒有）']), '',
      '## 系統面', '', ...ledger.rows.length ? [] : [], ...rows.length ? [] : [],
      '## 每個出身', '', ...rows, '',
    ].join('\n')
    mkdirSync(OUT, { recursive: true })
    if (!leaks(md)) writeFileSync(`${OUT}run.md`, md)
    const pr = `# 0s 0cg 重驗的正文（home.exit、quest.intro、quest.start）\n\n${prose.join('\n')}`
    if (!leaks(pr)) writeFileSync(`${OUT}run-prose.md`, pr)
    writeLedger('origin-door', ledger, { title: '0s 0cg 重驗帳本' })
    expect(rows.length).toBe(ORIGINS.length)
  }, 2 * 60 * 60 * 1000)
})
