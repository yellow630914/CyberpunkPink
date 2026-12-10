// 效能基準 0dj：正式世界、出身蜂巢、出門、略過開頭那一幕，在街上（四號塔）繞圈走 28 步；每一步之後量主畫面每步都會重問的查詢
// （帳單預覽、街區的任務標記、媒體視圖、潛入視圖、小隊列的四個衍生數值），逐個記耗時。不進主套件，只有「每個查詢都算得出來」的斷言。
// 跑法（在 engine/）：npx vitest run --config vitest.bench.config.ts tests/bench/step-queries
// BENCH_OUT=<檔案> 寫 JSON；BENCH_REPEAT=<n> 每一步每個查詢重複 n 次取中位數（預設 5）。
// 分段用 CPU 取樣：加 --pool=forks --execArgv=--cpu-prof --execArgv=--cpu-prof-dir=<目錄>。
import { writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { GridDir } from '../../src/core'
import { gridPeople } from '../../src/core'
import { billPreview } from '../../src/features/bills'
import { diveView } from '../../src/features/dive/view'
import { exitDraft } from '../../src/features/home/enter'
import { mediaView } from '../../src/features/media/view'
import { questMarkers } from '../../src/features/quest/views'
import { skipIntro } from '../../src/features/quest/triggers'
import { worldView } from '../../src/features/world'
import { startFormal } from './world'

const REPEAT = Number(process.env.BENCH_REPEAT ?? 5)
const median = (a: number[]): number => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]! }
const r2 = (n: number): number => Math.round(n * 100) / 100

describe('0dj 走一步之後每步都重問的查詢（正式世界、蜂巢、街上）', () => {
  it('每個查詢的耗時', () => {
    const g = startFormal('hive')
    g.commit(exitDraft(g.k, g.state))
    try { g.commit(skipIntro(g.k, g.state)) } catch { /* 沒有開頭那一幕就算了 */ }
    const s0 = g.gridView()
    if (!s0) throw new Error('不在格子圖上')
    const queries: Record<string, () => unknown> = {
      billPreview: () => billPreview(g.k, g.state),
      questMarkers: () => {
        const w = worldView(g.k, g.state)
        return w.block ? questMarkers(g.k, g.state, { ...(w.district ? { district: w.district.id } : {}), block: w.block.id }) : []
      },
      mediaView: () => mediaView(g.k, g.state),
      diveView: () => diveView(g.k, g.state),
      // 畫面的小隊列（ui 的 partyRows）：每個人四個衍生數值，包在 reuseAll 裡（有這個方法時；改前的核心沒有）
      partyStats: () => {
        const rows = () => g.state.party.map((id) => ['max_hp', 'load_cap', 'afterglow_cap', 'hp_blur'].map((s) => (g.k.stats.hasStat(s) ? g.k.stats.stat(g.state, id, s) : 0)))
        const p = g.k.passives as unknown as { reuseAll?: <T>(s: unknown, f: () => T) => T }
        return p.reuseAll ? p.reuseAll(g.state, rows) : rows()
      },
      gridPeople: () => gridPeople(g.k, g.state),
    }
    const ms: Record<string, number[]> = Object.fromEntries(Object.keys(queries).map((k) => [k, []]))
    const order: GridDir[] = ['east', 'east', 'south', 'south', 'west', 'west', 'north', 'north']
    let walked = 0
    let dir = 0
    for (let i = 0; i < 40 && walked < 28; i++) {
      const moves = g.gridView()?.moves
      if (!moves) break
      let d = order[dir % order.length]!
      for (let t = 0; t < 4 && moves[d] !== null; t++) d = (['east', 'south', 'west', 'north'] as GridDir[])[(i + t) % 4]!
      dir++
      if (moves[d] !== null) continue
      if (g.gridMove(d).status !== 'applied') continue
      walked++
      for (const [name, f] of Object.entries(queries)) {
        const t: number[] = []
        for (let r = 0; r < REPEAT; r++) { const a = performance.now(); f(); t.push(performance.now() - a) }
        ms[name]!.push(median(t))
      }
    }
    const out = { steps: walked, repeat: REPEAT, queries: Object.fromEntries(Object.entries(ms).map(([k, v]) => [k, { median: r2(median(v)), max: r2(Math.max(...v)) }])) }
    console.log(JSON.stringify(out, null, 1))
    if (process.env.BENCH_OUT) writeFileSync(process.env.BENCH_OUT, JSON.stringify(out, null, 2))
    expect(walked).toBeGreaterThan(10)
  })
})
