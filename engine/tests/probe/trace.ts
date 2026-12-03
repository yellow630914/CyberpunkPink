// 探針腳本共用的小工具：一步一步執行、記下每份報告的 changes、時間軸的拍、掛鉤實際回傳的內容與事件的順序，最後寫成 markdown。
// 只讀不寫：不改狀態、不呼叫功能的算式。

import { writeFileSync } from 'node:fs'
import { expect } from 'vitest'
import type { Report, ReportDraft } from '../../src'
import { ActionBlocked, toMinutes } from '../../src'
import type { Game } from '../../src/shell/game'
import { observed, summarize } from '../../src/testkit'

export const short = (v: unknown, n = 260): string => {
  const s = JSON.stringify(v)
  return s === undefined ? 'undefined' : s.length > n ? `${s.slice(0, n)}…` : s
}

export interface Tracer {
  step(name: string, fn: () => ReportDraft | Report[] | Promise<ReportDraft | Report[]>): Promise<Report[]>
  blocked(name: string, fn: () => unknown, mustHave?: string): string
  note(s: string): void
  mismatch(id: string, text: string): void
  same(id: string, what: string, spec: unknown, got: unknown, src: string): void
  head(s: string): void
  line(s: string): void
  lines: string[]
  mismatches: string[]
  notes: string[]
  write(path: string | undefined, title: string, intro: string[]): void
}

export function tracer(g: Game, summaryOf?: () => string): Tracer {
  const lines: string[] = []
  const mismatches: string[] = []
  const notes: string[] = []
  const t: Tracer = {
    lines, mismatches, notes,
    head: (s) => void lines.push('', `## ${s}`, ''),
    line: (s) => void lines.push(s),
    note: (s) => void notes.push(s),
    mismatch: (id, text) => void mismatches.push(`**${id}** ${text}`),
    same(id, what, spec, got, src) {
      const ok = JSON.stringify(spec) === JSON.stringify(got)
      lines.push(`- 核對 ${id}：${what}：規格（${src}）= ${short(spec)}；實際 = ${short(got)} → ${ok ? '一致' : '**不一致**'}`)
      if (!ok) t.mismatch(id, `${what}：規格（${src}）= ${short(spec)}，實際 = ${short(got)}`)
    },
    blocked(name, fn, mustHave) {
      try { fn() } catch (e) {
        if (e instanceof ActionBlocked) {
          lines.push(`### ${name}`, '', `- 被擋（ActionBlocked）：${e.message}`, '')
          if (mustHave && !e.message.includes(mustHave)) t.mismatch('原因', `${name}：被擋的原因沒有「${mustHave}」：${e.message}`)
          return e.message
        }
        throw e
      }
      lines.push(`### ${name}`, '', '- **該擋沒擋**', '')
      t.mismatch('該擋沒擋', `${name}：應該被擋下，卻成功了`)
      return ''
    },
    async step(name, fn) {
      const t0 = toMinutes(g.state.time)
      const { result, events, violations } = await observed(g, async () => {
        const r = await fn()
        return Array.isArray(r) ? r : g.commit(r)
      })
      expect(violations, `${name} 的不變式（報告的 changes 套用後 = 狀態）`).toEqual([])
      lines.push(`### ${name}`, '')
      for (const r of result) {
        lines.push(`- 報告 \`${r.action ?? ''}\`（kind ${r.kind}，result ${r.outcome.result}）：${r.outcome.summary.replace(/\s+/g, ' ').slice(0, 140)}${r.retracted ? '（已收回）' : ''}`)
        lines.push(`  - changes：${r.changes.length === 0 ? '（無）' : r.changes.map((c) => short(c, 300)).join('；')}`)
        if (r.timeline.length) lines.push(`  - 時間軸的拍：${r.timeline.map((b) => `${b.tag ?? '?'}${b.data ? short(b.data, 220) : ''}`).join('；')}`)
      }
      lines.push(`- 花的分鐘：${toMinutes(g.state.time) - t0}${summaryOf ? `；狀態：${summaryOf()}` : ''}`)
      const hooks = events.filter((e) => e.type === 'hook.call')
      const counts = new Map<string, number>()
      const got: string[] = []
      for (const e of hooks) {
        const d = e.data as { hook: string; owner: string; result: unknown }
        counts.set(d.hook, (counts.get(d.hook) ?? 0) + 1)
        const empty = d.result === undefined || d.result === null || d.result === false || (Array.isArray(d.result) && d.result.length === 0)
        if (!empty) got.push(`${d.hook}（${d.owner}）→ ${short(d.result, 300)}`)
      }
      lines.push(`- 掛鉤呼叫：${[...counts].map(([h, n]) => `${h}×${n}`).join('、') || '無'}`)
      if (got.length) lines.push('- 掛鉤回傳了東西的：', ...got.map((x) => `  - ${x}`))
      const other = events.filter((e) => e.type !== 'hook.call')
      lines.push('- 事件順序：', '  ```', ...summarize(other).map((x) => `  ${x}`), '  ```', '')
      return result
    },
    write(path, title, intro) {
      if (!path) return
      const L = [`# ${title}`, '', ...intro, ...lines, '', '## 記下的事（規格沒寫清楚、不算違反）', '', ...(notes.length ? notes.map((n) => `- ${n}`) : ['- （無）']), '', '## 和規格不一致的地方', '', ...(mismatches.length ? mismatches.map((n) => `- ${n}`) : ['- （這一輪沒有）'])]
      writeFileSync(path, `${L.join('\n')}\n`)
    },
  }
  return t
}
