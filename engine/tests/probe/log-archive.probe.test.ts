// 探針 HC：日誌封存在真實測試局沒有觸發（M7-plan 9.37 HC；ADR 0034；archive.ts）。
// 追：總報告數、keep、每一類保護擋下幾則（log.keep 來自誰、保護哪一段）、可封存候選數、對 ARCHIVE_BATCH、最後封存數；
// 並分開看「活的狀態 state.logArchive」與「save() 寫出去的那一份」。
// 輸出：PROBE_OUT=<檔案> npx vitest run tests/probe/log-archive.probe.test.ts
import { writeFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import type { GameState, ReportDraft } from '../../src'
import { ARCHIVE_BATCH, LOG_CONTEXT_KEEP, archiveCandidates, archiveKeepIds, logArchiveOf, logKeepAnswers, toMinutes, unpackSave } from '../../src'
import type { Game } from '../../src/shell/game'
import { makeCityGame, makeGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 180_000 })
const OUT = process.env.PROBE_OUT
const out: string[] = []
const say = (s = ''): void => void out.push(s)

const draft = (g: Game, i: number, actions: number, minutes: number): ReportDraft => ({
  kind: 'action', action: `probe.act${i % actions}`, location: { ...g.state.location }, party: [], timeline: [],
  changes: minutes > 0 ? [{ op: 'time', minutes }] : [],
  outcome: { result: 'ok', summary: `第 ${i} 件事。` },
  ...(i % 4 === 0 ? { narration: { text: `正文 ${i}`, results: [] } } : {}),
})

/** 分類計數：照 archiveKeepIds 的規則在這裡獨立算一遍，每類單獨擋下幾則（會重疊）。 */
function breakdown(g: Game, keep: number) {
  const s: GameState = g.state
  const R = s.reports
  const n = R.length
  const last = new Set(R.slice(Math.max(0, n - keep)).map((r) => r.id))
  const act = new Set<string>(), seen = new Set<string>()
  for (let i = n - 1; i >= 0; i--) { const a = R[i]!.action ?? ''; if (!seen.has(a)) { seen.add(a); act.add(R[i]!.id) } }
  const after = new Set<string>(), prose = new Set<string>()
  for (let i = n - 1; i >= 0; i--) {
    const r = R[i]!
    if (r.retracted) continue
    if (r.kind !== 'system' && after.size < LOG_CONTEXT_KEEP && r.outcome?.summary) after.add(r.id)
    if (prose.size < LOG_CONTEXT_KEEP && r.narration?.text?.trim()) prose.add(r.id)
  }
  const battle = new Set(s.battle?.steps ?? [])
  const byHook = g.k.hooks.run('log.keep', { state: s }).map((h) => ({ owner: h.owner, ids: new Set((h.result as string[] | undefined) ?? []) }))
  const hookAll = logKeepAnswers(g.k, s)
  const core = archiveKeepIds(s, keep)
  const all = new Set([...core, ...hookAll])
  const only = (a: Set<string>, others: Set<string>[]): number => [...a].filter((id) => !others.some((o) => o.has(id))).length
  return { n, keep, last, act, after, prose, battle, byHook, hookAll, core, all, only, cand: archiveCandidates(s, { keep, protect: hookAll }).length }
}

function report(title: string, g: Game, keep: number): void {
  g.setLogKeep(keep)
  const b = breakdown(g, keep)
  const s = g.state
  const first = s.reports[1] ?? s.reports[0]!, lastR = s.reports[b.n - 1]!
  say(`## ${title}`, ); say()
  say(`- 總報告數 ${b.n}；keep ${b.keep}（門檻 n-keep=${b.n - b.keep}，ARCHIVE_BATCH=${ARCHIVE_BATCH}，${b.n - b.keep >= ARCHIVE_BATCH ? '過門檻' : '**沒過門檻，直接不整理**'}）`)
  say(`- 遊戲時間跨度（從 r2 起算，r1 是開局）：第 ${first.time.start.day} 天 ${first.time.start.hour}:${String(first.time.start.minute).padStart(2, '0')} 到 ${lastR.time.end.day} 天（${((toMinutes(lastR.time.end) - toMinutes(first.time.start)) / 1440).toFixed(2)} 天）`)
  say(`- 保護（各類單獨擋下幾則，會重疊）：最後 keep 則 ${b.last.size}；每個 action 最新一則 ${b.act.size}（${new Set(s.reports.map((r) => r.action ?? '')).size} 種 action）；前文 continuity 之後 ${b.after.size}；有正文的最新 50 則 ${b.prose.size}；進行中戰鬥 ${b.battle.size}`)
  for (const h of b.byHook) say(`- 掛鉤 log.keep（${h.owner}）回答 ${h.ids.size} 則${h.ids.size ? `（${[...h.ids][0]} … ${[...h.ids].at(-1)}）` : ''}`)
  say(`- 核心保護合計 ${b.core.size} 則；加上 log.keep 後 ${b.all.size} 則；其中只被 log.keep 擋下的 ${b.only(b.hookAll, [b.core])} 則`)
  say(`- 外殼 archiveBlock：${(g as unknown as { archiveBlock(): string | null }).archiveBlock() ?? '無（可整理）'}`)
  say(`- 可封存候選 ${b.cand}（ARCHIVE_BATCH ${ARCHIVE_BATCH}）→ ${b.cand >= ARCHIVE_BATCH ? '會封存' : '**不封存**'}`)
  const live = logArchiveOf(g.state).entries.length
  const file = g.save('manual', '2026-12-05T00:00:00Z')
  const parsed = unpackSave(file)
  const inFile = parsed.ok ? logArchiveOf(parsed.file.state as GameState).entries.length : -1
  const fileReports = parsed.ok ? (parsed.file.state as GameState).reports.length : -1
  say(`- save() 之後：活的狀態 logArchive ${logArchiveOf(g.state).entries.length}（save 前 ${live}）、reports ${g.state.reports.length}；存檔檔案裡 logArchive ${inFile}、reports ${fileReports}`)
  say()
}

describe('探針 HC：日誌封存', () => {
  it('純引擎最小重現：沒有功能（無 social）', () => {
    const { game } = makeGame()
    for (let i = 0; i < 134; i++) game.commit(draft(game, i, 4, 30), { attach: true })
    report('A 純引擎：無功能、4 種 action、每則 30 分鐘（134 則約 2.8 天）', game, 50)
    const live = logArchiveOf(game.state).entries.length
    expect(live).toBe(0)
    const file = unpackSave(game.save('manual', 't'))
    expect(file.ok && logArchiveOf(file.file.state as GameState).entries.length).toBeGreaterThan(0)
  })
  it('完整功能（含 social）：不同的時間跨度', () => {
    for (const [label, minutes, actions] of [['B 城市局：每則 30 分鐘（約 2.8 天）、12 種 action', 30, 12], ['C 城市局：每則 15 分鐘（約 1.4 天）、12 種 action', 15, 12], ['D 城市局：每則 120 分鐘（約 11 天）、12 種 action', 120, 12], ['E 城市局：每則 60 分鐘（約 5.6 天）、12 種 action', 60, 12]] as const) {
      const { game } = makeCityGame()
      const before = game.state.reports.length
      for (let i = 0; i < 134 - before; i++) game.commit(draft(game, i, actions, minutes), { attach: true })
      report(label, game, 50)
    }
    // 掃：每則的分鐘數 x 總報告數（keep 50、12 種 action）→ 寫進存檔的封存數
    say('## 掃描：存檔實際封存的則數（keep 50，12 種 action；社群 log.keep 往回 3 天）'); say()
    say('| 每則分鐘 \\ 總則數 | 134 | 200 | 300 | 500 |'); say('|---|---|---|---|---|')
    for (const m of [15, 30, 60, 90, 120, 240]) {
      const row: number[] = []
      for (const total of [134, 200, 300, 500]) {
        const { game } = makeCityGame()
        game.setLogKeep(50)
        for (let i = 0; game.state.reports.length < total; i++) game.commit(draft(game, i, 12, m), { attach: true })
        const f = unpackSave(game.save('manual', 't'))
        row.push(f.ok ? logArchiveOf(f.file.state as GameState).entries.length : -1)
      }
      say(`| ${m} | ${row.join(' | ')} |`)
    }
    say()
    // 只看 social 的 days（模型預設 3）
    say('- social.feed.days = 3（engine/src/features/social/model.ts:153）：往回看 3 天內的報告全部由 log.keep 保護。')
    if (OUT) writeFileSync(OUT, ['# 探針 HC：日誌封存（自動產生）', '', ...out, ''].join('\n'))
  })
})
