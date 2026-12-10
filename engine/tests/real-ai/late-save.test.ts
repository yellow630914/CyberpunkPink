// 0s 後期存檔：從正式世界的新局出發，用繞過（標明）把狀態推到後期，存成存檔，給內海、後期任務、成人互動的巡覽讀。
// 不打 AI（AI 關著），只做狀態；每一筆繞過都是 test.late_* 的系統報告，摘要寫「（繞過）」。
// 推到後期的內容：錢、街頭信譽（rep）、各派系好感（favor）、夥伴與羈絆對象的親密度、沉溺（sink）、體悟（insight）、
// 夥伴線結局與出身線完成的旗標、越過牆（wall_crossed）、夜課技能。
// 輸出：dev/reports/0s-saves/late-<出身>.json（存檔）與 late-<出身>.md（推了什麼、哪些後期任務因此能開）。
import { leaveHome } from '../helpers/leaveHome'
import { mkdirSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildCreationReport } from '../../src/features/creation'
import { startBlock } from '../../src/features/quest'
import { meterOf } from '../../src/core/state/meters'
import { applyEffects } from '../../src/testkit/scenariosBody'
import { FORMAL, HAS_KEY, Ledger, realGame } from './kit'
import { draftFor } from './flow'

type Q = { id: string; line?: string; title?: string; start?: { kind?: string; npc?: string; requires?: Record<string, unknown> } }
const ORIGINS = (process.env.LATE_ORIGINS ?? 'pleasure,hive').split(',')
export const SAVE_DIR = '../dev/reports/0s-saves/'

const sys = (action: string, changes: unknown[], summary: string) => ({ kind: 'system' as const, action, location: {}, party: [], timeline: [], changes: changes as never[], outcome: { result: 'ok' as const, summary } })

describe.skipIf(!HAS_KEY)('0s 後期存檔', () => {
  for (const origin of ORIGINS) {
    it(`後期存檔：${origin}`, () => {
      const g = realGame(new Ledger(), { ai: { ai: false } })
      g.newGame({ seed: 20261400, setup: (state, k) => buildCreationReport(k, state, draftFor(g, origin)) })
      leaveHome(g) // 0cg：開局在家裡，先出門
      const C = FORMAL.content as unknown as Record<string, Array<Record<string, unknown>>>
      const quests = C.quest as unknown as Q[]
      const log: string[] = []
      const before = quests.filter((q) => startBlock(g.k, g.state, q.id) === null).map((q) => q.id)

      // 錢、信譽、沉溺、體悟
      g.commit(sys('test.late_money', [{ op: 'cred', delta: 30000 }, { op: 'cash', delta: 5000 }], '（繞過）帳戶 +30000、現金 +5000。') as never)
      g.commit(sys('test.late_rep', [{ op: 'meter', kind: 'rep', key: '_', set: 80 }], '（繞過）街頭信譽設成 80。') as never)
      g.commit(sys('test.late_sink', [{ op: 'actor.track', id: 'pc', track: 'sink', delta: 70 }], '（繞過）沉溺 +70。') as never)
      try { g.commit(sys('test.late_insight', [{ op: 'meter', kind: 'insight', key: '_', set: 200 }], '（繞過）體悟設成 200。') as never) } catch (e) { log.push(`體悟沒推上：${(e as Error).message}`) }
      log.push(`錢 +30000／+5000；rep 現在 ${meterOf(g.k, g.state, 'rep')}；sink +70；體悟 ${meterOf(g.k, g.state, 'insight')}`)

      // 派系好感
      const favor = (C.faction ?? []).map((f) => ({ op: 'meter', kind: 'favor', key: f.id, set: 60 }))
      g.commit(sys('test.late_favor', favor, `（繞過）${favor.length} 個派系好感各 +60。`) as never)
      log.push(`派系好感 ${favor.length} 個各 +60`)

      // 夥伴與羈絆對象的親密度：任務開頭寫到的 npc 與 affinity 條件
      const npcs = new Set<string>()
      for (const q of quests) {
        if (q.start?.npc) npcs.add(q.start.npc)
        for (const n of Object.keys((q.start?.requires?.affinity ?? {}) as Record<string, unknown>)) npcs.add(n)
      }
      const aff = [...npcs].map((n) => ({ op: 'meter', kind: 'affinity', key: n, set: 80 }))
      let affOk = 0
      for (const c of aff) { try { g.commit(sys('test.late_affinity', [c], `（繞過）${c.key} 親密度 +80。`) as never); affOk++ } catch { /* 那個人的量表不收就算了 */ } }
      log.push(`親密度：${affOk}／${aff.length} 人設成 80（抽查 ${aff[0]?.key}：${aff[0] ? meterOf(g.k, g.state, 'affinity', aff[0].key) : '-'}）`)

      // 旗標：出身線完成、越過牆、夥伴線的每一種結局（bq 的 flags_any 用到的）
      const flags = new Set<string>(['org_done', 'wall_crossed'])
      for (const q of quests) {
        const r = q.start?.requires ?? {}
        for (const f of (r.flags as string[] | undefined) ?? []) if (/_end_|_done$|_trust$/.test(f)) flags.add(f)
        const any = (r.flags_any as string[] | undefined) ?? []
        // LATE_FLAGS_ALL：flags_any 的每一種都設（驗「兩個都成立時依序都出現」用）；預設只設第一種
        if (process.env.LATE_FLAGS_ALL) for (const f of any) flags.add(f)
        else if (any[0]) flags.add(any[0])
      }
      g.commit(sys('test.late_flags', [...flags].map((f) => ({ op: 'flag', key: `story:${f}`, value: true })), `（繞過）${flags.size} 個旗標（出身線完成、越過牆、夥伴線結局）。`) as never)
      log.push(`旗標 ${flags.size} 個：${[...flags].slice(0, 12).join('、')}${flags.size > 12 ? '……' : ''}`)

      // 夜課技能（體位跟著解鎖）
      const skills = (C.night_skill ?? []).map((s) => s.id as string).filter((id) => /^nt_common_|^nt_rel_/.test(id))
      let learned = 0
      for (const id of skills) { const r = applyEffects(g as never, [{ kind: 'night_skill', id }]); if (r.errors.length === 0) learned++ }
      log.push(`夜課技能 ${learned}／${skills.length}`)

      // 時間推到第 20 天晚上 8 點（後期；很多羈絆線要晚上）
      const now = g.state.time
      const target = (20 - now.day) * 24 * 60 + (20 - now.hour) * 60 - (now.minute ?? 0)
      if (target > 0) g.commit(sys('test.late_time', [{ op: 'time', minutes: target }], '（繞過）時間推到第 20 天 20 點。') as never)

      const after = quests.filter((q) => startBlock(g.k, g.state, q.id) === null)
      const byLine: Record<string, number> = {}
      for (const q of after) byLine[q.line ?? '-'] = (byLine[q.line ?? '-'] ?? 0) + 1
      const blocked: Record<string, number> = {}
      for (const q of quests) { const why = startBlock(g.k, g.state, q.id); if (why) blocked[why.slice(0, 40)] = (blocked[why.slice(0, 40)] ?? 0) + 1 }

      mkdirSync(SAVE_DIR, { recursive: true })
      writeFileSync(`${SAVE_DIR}late-${origin}${process.env.LATE_TAG ?? ''}.json`, g.save('manual', new Date().toISOString(), `0s 後期存檔 ${origin}`))
      writeFileSync(`${SAVE_DIR}late-${origin}${process.env.LATE_TAG ?? ''}.md`, [
        `# 0s 後期存檔：${origin}`, '', `自動產生（tests/real-ai/late-save.test.ts；${new Date().toISOString()}）。全部是繞過，見各筆 test.late_* 報告。`, '',
        ...log.map((x) => `- ${x}`), '',
        `## 能開的任務：推之前 ${before.length} 條 → 推之後 ${after.length} 條`, '',
        ...Object.entries(byLine).map(([k, v]) => `- ${k}：${v}`), '',
        '## 還擋著的原因（前 40 字；條數）', '', ...Object.entries(blocked).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => `- ${v}：${k}`), '',
      ].join('\n'))
      expect(after.length).toBeGreaterThan(before.length)
    })
  }
})
