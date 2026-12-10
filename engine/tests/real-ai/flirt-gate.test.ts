// 0s 調情 → scene_gate 的分布（真 AI；只用 Haiku）。
// 每一輪開一局新的、走到附近的人旁邊、認識、用行動 flirt（adult_action 鏈：judge → scene_gate）說一句話，
// 記下判定、gate 的 enter／nature／goal／circles 與理由；進了場景就讓主角說一句、停下收尾。
// 用途：提示詞或 gate 的輸入改了之後，比前後的分布（例如 0ca 把 <input> 縮成 pc、cast）。
// 輪數：FG_N（預設 20）；輸出：dev/reports/0s-runs/flirt-gate-<FG_TAG>.md（FG_TAG 預設 run）。
import { mkdirSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { meetNpc } from '../../src/features/npcs'
import { nearbyPeople } from '../../src/features/npcs/nearby'
import { sceneRawOf } from '../../src/features/scene'
import { buildCreationReport } from '../../src/features/creation'
import { HAS_KEY, Ledger, leaks, realGame, writeLedger } from './kit'
import { draftFor } from './flow'
import { Player } from './player'

const N = Number(process.env.FG_N ?? 20)
const TAG = process.env.FG_TAG ?? 'run'
const ORIGINS = ['pleasure', 'hive', 'oldport', 'sakura', 'under', 'corp', 'nomad'] as const
const LINES = ['靠過去，低聲說今晚不想一個人回去', '誇她今天很好看，邀她去樓上坐坐', '問她要不要一起喝一杯，就我們兩個', '輕輕碰她的手，說我注意妳很久了']

describe.skipIf(!HAS_KEY)('0s 調情 → scene_gate 分布', () => {
  it(`${N} 輪`, async () => {
    const ledger = new Ledger()
    const rows: string[] = []
    const tally = { judged: 0, gated: 0, enter: 0, nature: {} as Record<string, number>, goal: {} as Record<string, number>, scenes: 0 }
    for (let i = 0; i < N; i++) {
      const g = realGame(ledger, { ai: { ai: true, combat_text: true, sceneAi: 'closing' } })
      const P = new Player(g, ledger)
      const origin = ORIGINS[i % ORIGINS.length]!
      g.newGame({ seed: 20261300 + i, setup: (state, k) => buildCreationReport(k, state, draftFor(g, origin)) })
      await P.leaveHome(false) // 0cg：開局在家裡，先出門
      await P.clear()
      const near = nearbyPeople(g.k, g.state).near.filter((x) => x.role === 'npc' || x.by === 'npcs' || x.by === 'roster')
      const who = near[i % Math.max(1, near.length)]?.id
      if (!who) { rows.push(`| ${i + 1} | ${origin} | （附近沒有人） | | | | | |`); continue }
      await P.approach(who)
      if (!g.state.actors[who]) { try { await P.narrate(() => meetNpc(g.k, g.state, who), '認識') } catch { /* 認識不了照樣試 */ } }
      await P.approach(who)
      const line = LINES[i % LINES.length]!
      const fl = await P.sceneSettle(await g.sceneBegin({ action: { kind: 'flirt', text: line, target: who } } as never), '調情')
      const jd = (fl.run?.steps.find((s) => s.id === 'judge')?.result as { judgment?: { degree?: string } } | undefined)?.judgment?.degree ?? '?'
      if (jd !== '?') tally.judged++
      const gate = fl.run?.steps.find((s) => s.task === 'scene_gate')
      const r = (gate?.result ?? {}) as { enter?: boolean; nature?: string; goal?: string; reason?: string; circles?: string[][] }
      if (gate?.status === 'done') {
        tally.gated++
        if (r.enter) tally.enter++
        const n = r.nature ?? '（無）'; tally.nature[n] = (tally.nature[n] ?? 0) + 1
        const gl = r.goal || '（無）'; tally.goal[gl] = (tally.goal[gl] ?? 0) + 1
      }
      const opened = !!sceneRawOf(g.state)
      if (opened) { tally.scenes++; await P.playScene(['……'], 1) }
      const name = g.state.actors[who]?.name ?? who
      rows.push(`| ${i + 1} | ${origin} | ${name} | ${line} | ${jd} | ${gate?.status ?? '無'} | ${r.enter === undefined ? '' : r.enter ? '進' : '不進'}／${r.nature ?? ''}／${r.goal ?? ''} | ${opened ? '是' : '否'} | ${(r.reason ?? fl.reason ?? '').replace(/\|/g, '／').slice(0, 160)} |`)
    }
    const t = ledger.totals()
    const md = [
      `# 0s 調情 → scene_gate（${TAG}，${N} 輪）`, '', `自動產生（tests/real-ai/flirt-gate.test.ts；${new Date().toISOString()}）。`, '',
      `- 有判定 ${tally.judged}；問了 gate ${tally.gated}；判進 ${tally.enter}；開出場景 ${tally.scenes}`,
      `- nature：${Object.entries(tally.nature).map(([k, v]) => `${k}×${v}`).join('、') || '無'}`,
      `- goal：${Object.entries(tally.goal).map(([k, v]) => `${k}×${v}`).join('、') || '無'}`,
      `- AI：${t.calls} 次呼叫、約 US$${t.usd.toFixed(3)}、錯誤 ${t.errors}`, '',
      '| # | 出身 | 對象 | 說的話 | 判定 | gate | 進／性質／目的 | 場景 | 理由 |', '|---|---|---|---|---|---|---|---|---|', ...rows, '',
    ].join('\n')
    mkdirSync('../dev/reports/0s-runs', { recursive: true })
    if (!leaks(md)) writeFileSync(`../dev/reports/0s-runs/flirt-gate-${TAG}.md`, md)
    writeLedger(`flirt-gate-${TAG}-ledger`, ledger, { title: `0s 調情 gate 帳本（${TAG}）` })
    expect(tally.gated).toBeGreaterThan(0)
  }, 4 * 60 * 60 * 1000)
})
