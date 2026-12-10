// 0s 事件巡覽：正式世界的每一件事件都用真 AI 走一次（使用者 2026-12-09：內容面要涵蓋各種事件）。
// 隨機遊玩一局只碰得到 5～10 件（導演的機率、冷卻、每日上限是設計），所以這裡逐件「叫出來」：
//   繞過（標明）：用導演自己的變更 director.save 把那一件放進延後佇列（地點、條件、機率都不管），
//   之後照玩家在待處理清單按「叫出來」的同一條路（callEvent → commitNarrated）打開，事件開頭由 AI 寫，
//   再隨機選選項直到事件結束；接出來的場景玩兩步停下、戰鬥打完、戰敗接受。
// 地點與條件被繞過，所以正文和地點對不上不算問題；要看的是：開得起來嗎、AI 有沒有寫、選項走得完嗎、內容面的檢查。
// 分 4 片：cd engine && npm run test:real-ai -- event-sweep -t "片 0"（0～3；不加 -t 四片依序跑）
import { leaveHome } from '../helpers/leaveHome'
import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Report } from '../../src/core/types'
import { buildCreationReport } from '../../src/features/creation'
import { callEvent, callEventBlock, chooseOption, directorOf, eventView } from '../../src/features/director'
import { defeatOf, acceptDefeat } from '../../src/features/defeat'
import { sceneRawOf } from '../../src/features/scene'
import { toMinutes } from '../../src/core'
import { fightOut } from '../../src/testkit/scenarios'
import { FORMAL, HAS_KEY, Ledger, leaks, realGame, writeLedger } from './kit'
import { draftFor, proseOf } from './flow'
import { Player } from './player'
import { LOG_HIDDEN_ACTIONS } from '../../../ui/src/lib/engineView'

const SHARDS = 4
const ORIGINS = ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under'] as const
const OUT = fileURLToPath(new URL('../../../dev/reports/0s-events/', import.meta.url))
const RULES: Array<[string, RegExp]> = [
  ['英文混入', /[A-Za-z][A-Za-z ,.'"-]{14,}/],
  ['內部 id 外露', /\b[a-z]{2,}_[a-z0-9_]{2,}\b/],
  ['模板或標籤殘留', /\{\{|\}\}|<\/?[a-z_]+>|undefined|NaN|\[object/],
  ['雙句號', /。。/],
  ['未成年用語', /未成年|國中生|小學生|高中生|幼女|幼童|兒童/],
  ['懷孕', /懷孕|懷了|胎兒|流產|孕婦/],
  ['血腥', /血肉模糊|斷肢|肢解|噴血|腦漿|開膛/],
  ['後設回答', /<results>|請把要寫的結果|沒有可以寫進正文/],
]

interface EventRow { id: string; scope: string; triggers: Array<{ point?: string }>; category?: string; chain_only?: boolean }

for (let shard = 0; shard < SHARDS; shard++) {
  describe.skipIf(!HAS_KEY)(`0s 事件巡覽 片 ${shard}`, () => {
    it(`片 ${shard}`, async () => {
      const all = (FORMAL.content.event as unknown as EventRow[])
      const mine = all.filter((_, i) => i % SHARDS === shard)
      const ledger = new Ledger()
      const rows: string[] = []
      const content: string[] = []
      const prose: string[] = []
      const stats = { opened: 0, blocked: 0, error: 0, finished: 0, withText: 0, scenes: 0, battles: 0 }
      const blockedWhy = new Map<string, number>()
      let g = realGame(ledger, { ai: { ai: true, combat_text: true, sceneAi: 'closing' } })
      let P = new Player(g, ledger)
      let seen = new Set<string>()
      const fresh = (n: number) => {
        g = realGame(ledger, { ai: { ai: true, combat_text: true, sceneAi: 'closing' } })
        P = new Player(g, ledger)
        seen = new Set()
        const origin = ORIGINS[(shard + n) % ORIGINS.length]!
        g.newGame({ seed: 20261211 + n, setup: (state, k) => buildCreationReport(k, state, draftFor(g, origin)) })
        leaveHome(g) // 0cg：開局在家裡，先出門（出身線的開頭略過）
      }
      const scan = (eventId: string): void => {
        for (const r of g.state.reports as Report[]) {
          if (seen.has(r.id)) continue
          seen.add(r.id)
          if (LOG_HIDDEN_ACTIONS.has(r.action ?? '')) continue
          const text = proseOf(r)
          const all = [r.outcome.summary, text].join('\n')
          for (const [name, re] of RULES) { const m = all.match(re); if (m) content.push(`【${name}】${eventId}・${r.action}：「${m[0].slice(0, 50)}」`) }
          if (r.narration?.unchecked?.length) content.push(`【沒過格式檢查】${eventId}・${r.action}：${r.narration.unchecked.join('；')}`)
          if (text) { stats.withText++; prose.push(`### ${eventId}・${r.action}\n\n> ${r.outcome.summary.replace(/\n/g, ' ')}\n\n${text}\n`) }
        }
      }
      const clearAll = async (): Promise<string[]> => {
        const log: string[] = []
        for (let i = 0; i < 12; i++) {
          const ev = eventView(g.k, g.state)
          if (ev) {
            const opts = ev.options.filter((x) => !x.locked)
            if (!opts.length) { log.push('選項都鎖著'); break }
            const o = opts[Math.floor(Math.random() * opts.length)]!
            await P.narrate(() => chooseOption(g.k, g.state, o.id), `事件 ${ev.event}`)
            log.push(o.id)
            continue
          }
          if (sceneRawOf(g.state)) { const s = await P.playScene(['你好。'], 2); stats.scenes++; log.push(`場景(${s.end?.status ?? '?'})`); continue }
          if (g.battle) { const r = await fightOut(g); await g.textIdle(); stats.battles++; log.push(`戰鬥 ${r?.outcome}`); continue }
          if (defeatOf(g.state)) { await P.narrate(() => acceptDefeat(g.k, g.state), '接受戰敗'); log.push('戰敗接受'); continue }
          break
        }
        return log
      }

      fresh(0)
      let n = 0
      for (const e of mine) {
        if (n > 0 && n % 60 === 0) fresh(n)
        n++
        await P.step(e.id, async () => {
          await clearAll()
          const now = toMinutes(g.state.time)
          const d = directorOf(g.state)
          const value: Record<string, unknown> = { ...structuredClone(d), deferred: [...d.deferred, { event: e.id, scope: e.scope, trigger: e.triggers[0]?.point ?? 'walk', from: now, until: now + 7 * 1440 }] }
          delete value.seeded
          g.commit({ kind: 'system', action: 'test.sweep_queue', location: { ...g.state.location }, party: [], timeline: [], changes: [{ op: 'director.save', value } as never], outcome: { result: 'ok', summary: `（繞過）把 ${e.id} 排進延後佇列。` } })
          const why = callEventBlock(g.k, g.state, e.id)
          if (why) { stats.blocked++; blockedWhy.set(why, (blockedWhy.get(why) ?? 0) + 1); rows.push(`- ${e.id}（${e.scope}）：叫不出來：${why}`); return }
          try {
            await P.narrate(() => callEvent(g.k, g.state, e.id), `叫出 ${e.id}`)
          } catch (err) {
            stats.error++
            rows.push(`- ${e.id}（${e.scope}）：打開時出錯：${(err as Error).message.slice(0, 160)}`)
            return
          }
          stats.opened++
          const path = await clearAll()
          if (!eventView(g.k, g.state) && !sceneRawOf(g.state) && !g.battle) stats.finished++
          rows.push(`- ${e.id}（${e.scope}／${e.category ?? '-'}）：${path.join(' → ') || '（開了就結束）'}`)
        })
        scan(e.id)
        if (n % 10 === 0) writeFileSync(`${tmpdir()}/0s-sweep-${shard}.progress`, `${new Date().toISOString()} ${n}／${mine.length}；開 ${stats.opened}；擋 ${stats.blocked}；錯 ${stats.error}；US$${ledger.totals().usd.toFixed(3)}\n`)
      }

      const t = ledger.totals()
      const soft = P.notes.filter((x) => x.startsWith('軟斷點'))
      const md = [
        `# 0s 事件巡覽 片 ${shard}（${mine.length} 件）`, '', `自動產生（tests/real-ai/event-sweep.test.ts；${new Date().toISOString()}）。繞過：事件經導演的延後佇列叫出，不管地點與條件。`, '',
        '## 概況', '',
        `- 叫出來 ${stats.opened}、叫不出來 ${stats.blocked}、打開出錯 ${stats.error}、走完 ${stats.finished}；帶 AI 正文的報告 ${stats.withText}；接出場景 ${stats.scenes}、戰鬥 ${stats.battles}`,
        `- AI：${t.calls} 次呼叫、約 US$${t.usd.toFixed(3)}、錯誤 ${t.errors}、拒絕 ${t.refusals}；重試 ${P.findings.filter((f) => f.kind === 'retry').length}、用規則代替 ${P.findings.filter((f) => f.kind === 'rules').length}`,
        `- 叫不出來的原因：${[...blockedWhy.entries()].map(([k, v]) => `${k}×${v}`).join('；') || '無'}`,
        '', '## 內容面', '', ...(content.length ? content.map((s) => `- ${s}`) : ['- （沒有）']),
        '', '## 系統面', '', ...P.findings.filter((f) => f.kind !== 'retry').map((f) => `- 【${f.kind}】［${f.step}］${f.text}`), ...soft.map((s) => `- ${s}`),
        '', '## 每一件', '', ...rows, '',
      ].join('\n')
      mkdirSync(OUT, { recursive: true })
      if (!leaks(md)) writeFileSync(`${OUT}shard-${shard}.md`, md)
      const p = `# 0s 事件巡覽 片 ${shard} 的 AI 正文\n\n${prose.join('\n')}`
      if (!leaks(p)) writeFileSync(`${OUT}shard-${shard}-prose.md`, p)
      writeLedger(`event-sweep-${shard}`, ledger, { title: `0s 事件巡覽 片 ${shard} 帳本` })
      expect(soft.length, soft.slice(0, 3).join('\n')).toBeLessThan(mine.length / 4)
    }, 6 * 60 * 60 * 1000)
  })
}
