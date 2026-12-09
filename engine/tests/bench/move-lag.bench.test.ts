// 效能基準 0ba：正式世界、出身蜂巢、剛開局、AI 關（和畫面一樣不開嚴格模式），每走一步花多久。
// 量三塊：(1) 引擎走路本身（game.gridMove 一格）；(2) 畫面每次 refresh 後會問的引擎查詢（附近的人、街區的任務標記、格子視圖、世界視圖）逐個量；(3) 兩者加起來每步的中位數。
// 目標：每步中位數 < 100 毫秒（使用者回報每步 340～1,466 毫秒的長任務；畫面還要另外算 Vue 的部分，所以引擎這邊要遠低於它）。
// 不寫死機器相關的快慢：只有「每步中位數 < BENCH_LIMIT_MS（預設 100）」一條斷言。BENCH_OUT=<檔案> 會把數字寫成 JSON。
// 跑法（在 engine/）：npx vitest run --config vitest.bench.config.ts tests/bench/move-lag
// 分段用 CPU 取樣：加 --pool=forks --execArgv=--cpu-prof --execArgv=--cpu-prof-dir=<目錄>。
import { writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { GridDir } from '../../src/core'
import { nearbyPeople } from '../../src/features/npcs/nearby'
import { worldView } from '../../src/features/world'
import { questMarkers } from '../../src/features/quest/views'
import { startFormal } from './world'

const LIMIT_MS = Number(process.env.BENCH_LIMIT_MS ?? 100)
const STEPS = Number(process.env.BENCH_STEPS ?? 30)

const median = (a: number[]): number => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]! }
const time = <T,>(f: () => T): [number, T] => { const t = performance.now(); const r = f(); return [performance.now() - t, r] }
const r1 = (n: number): number => Math.round(n * 10) / 10

describe('0ba 走一步的耗時（正式世界、蜂巢、剛開局）', () => {
  it('每步中位數低於上限', () => {
    const g = startFormal('hive')
    const order: GridDir[] = ['east', 'south', 'west', 'north']
    const moveMs: number[] = []
    const queryMs: Record<string, number[]> = {}
    const perStep: number[] = []
    let dir = 0
    for (let i = 0; i < STEPS; i++) {
      // 照著走得過去的方向繞（撞牆就換下一個方向）；畫面的方向鍵一次一格
      const moves = g.gridView()?.moves
      if (!moves) throw new Error('不在格子圖上')
      let d = order[dir % 4]!
      for (let t = 0; t < 4 && moves[d] !== null; t++) d = order[(++dir) % 4]!
      if (moves[d] !== null) break
      const [ms, r] = time(() => g.gridMove(d))
      if (r.status !== 'applied') continue
      moveMs.push(ms)
      let sum = ms
      const q = (name: string, f: () => unknown): void => { const [t] = time(f); (queryMs[name] ??= []).push(t); sum += t }
      // 畫面 refresh 之後會重算的查詢
      q('nearbyPeople', () => nearbyPeople(g.k, g.state))
      q('questMarkers(街區)', () => questMarkers(g.k, g.state, { block: g.state.location.block, district: g.state.location.district } as never))
      q('gridView', () => g.gridView())
      q('worldView', () => worldView(g.k, g.state))
      perStep.push(sum)
    }
    const out = {
      limitMs: LIMIT_MS, steps: moveMs.length,
      move: { median: r1(median(moveMs)), max: r1(Math.max(...moveMs)) },
      queries: Object.fromEntries(Object.entries(queryMs).map(([k, v]) => [k, { median: r1(median(v)), max: r1(Math.max(...v)) }])),
      perStep: { median: r1(median(perStep)), max: r1(Math.max(...perStep)), first: r1(perStep[0] ?? 0) },
    }
    console.log(JSON.stringify(out, null, 1))
    if (process.env.BENCH_OUT) writeFileSync(process.env.BENCH_OUT, JSON.stringify(out, null, 2))
    expect(moveMs.length).toBeGreaterThan(10)
    expect(out.perStep.median).toBeLessThan(LIMIT_MS)
  })
})
