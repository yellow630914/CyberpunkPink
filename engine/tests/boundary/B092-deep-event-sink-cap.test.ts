// B092（cpp-tester-boundary，M6 收尾邊界）：深海裡事件給的沉溺沒有夾在 hit_cap（6）；漲潮的 +1 是另外一筆，6 ＋ 1 ＝ 7。
// 規格：CYBERSPACE 8.1「每一項夾住」（任何單一來源、對同一個人、同一次結算，最多 +6）；DATA 深海的 sink_plus（「每筆多 +N（先加再夾 hit_cap）」）
//       與「深海的沉溺用事件增長」（使用者 2026-12-03 裁決：事件與選項的 sink 增量單一一筆 ≤ 6，hit_cap）；BALANCE 第 512 行（單一來源一次最多 +6）。
// 現在的夾值只在戰鬥（sink.before 的 capAt）與 netrun 自己寫的項（gain）；事件的 sink 效果、漲潮的 sinkUpChanges 都沒有夾。
// 重現：tests/boundary/fixtures/B092-deep-event-sink-cap.json（種子 6、deep_two；四個案例）。修好之後搬進 tests/boundary/M6-outside-sink.boundary.test.ts 的 O7。
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import type { Change } from '../../src'
import { effectCtx } from '../../src'
import { M6_SETUPS } from '../../src/testkit'
import { deepChange, readDeep } from '../../src/features/deep'

const fx = JSON.parse(readFileSync(new URL('./fixtures/B092-deep-event-sink-cap.json', import.meta.url), 'utf8')) as {
  seed: number; cases: Array<{ sea_state: string | null; amount: number; expect_gain: number }>; commit: { kind: 'event'; action: string }
}

describe('B092：深海裡事件給的沉溺，單一一筆（含漲潮）最多 +6', () => {
  for (const c of fx.cases) {
    // 對照組（漲潮 +5 → 5＋1＝6，沒超過）現在就對，用 it；其餘三個是 bug，用 it.fails
    const t = c.amount + (c.sea_state === 'high_tide' ? 1 : 0) > 6 ? it.fails : it
    t(`${c.sea_state ?? '平常'}、事件 +${c.amount} → +${c.expect_gain}`, () => {
      const g = M6_SETUPS.deep_two({ seed: fx.seed }).game
      if (c.sea_state) {
        const d = readDeep(g.state)
        g.commit({ kind: 'system', action: 'deep.test', location: {}, party: [], timeline: [], changes: [deepChange({ ...d, run: { ...d.run!, state: c.sea_state } })], outcome: { result: 'ok', summary: '重現' } })
      }
      const before = g.state.actors.pc!.sink
      const r = g.k.effects.resolve([{ kind: 'sink', amount: c.amount }], effectCtx(g.k, g.state, { source: 'builtin', actor: 'pc' }))
      expect(r.errors).toEqual([])
      g.commit({ kind: fx.commit.kind, action: fx.commit.action, location: {}, party: [], timeline: [], changes: r.changes as Change[], outcome: { result: 'ok', summary: '重現' } })
      expect(g.state.actors.pc!.sink - before).toBe(c.expect_gain)
    })
  }
})
