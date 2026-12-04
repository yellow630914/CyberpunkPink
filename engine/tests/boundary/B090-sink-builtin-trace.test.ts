// B090（cpp-tester-boundary，M6 收尾邊界）：沉溺區（深海、永晝園）裡內建的 trace 效果沒有整筆拿掉，追蹤度照寫進子網。
// 規格：CYBERSPACE 8.1「壓力條的種類」表（sink：這一區沒有追蹤度，AI 或事件給的追蹤度整筆拿掉）；dev/adr/0021 第十節。
// AI、玩家的四條路已經拿掉（tests/boundary/M6-ai-adversarial.boundary.test.ts 的 A4）；事件是內建的（builtin），沒有拿掉。
// 重現：tests/boundary/fixtures/B090-sink-builtin-trace.json（種子 6、deep_two）。已修（M6 收尾修正批・丁：trace 量表的 refuse）；之後把這一條併進 A4。
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import type { Change } from '../../src'
import { effectCtx, meterOf } from '../../src'
import { M6_SETUPS } from '../../src/testkit'

const fx = JSON.parse(readFileSync(new URL('./fixtures/B090-sink-builtin-trace.json', import.meta.url), 'utf8')) as {
  seed: number; effect: { source: 'builtin'; fx: Array<Record<string, unknown>> }; commit: { kind: 'event'; action: string }; expect: { changes: unknown[]; notice: string; trace: number }
}

describe('B090：深海裡事件（內建）給的追蹤度整筆拿掉', () => {
  it('trace +10（builtin）：沒有變更、提醒「這裡沒有追蹤度」、子網的追蹤度還是 0', () => {
    const g = M6_SETUPS.deep_two({ seed: fx.seed }).game
    const r = g.k.effects.resolve(fx.effect.fx, effectCtx(g.k, g.state, { source: fx.effect.source }))
    if (r.changes.length) g.commit({ kind: fx.commit.kind, action: fx.commit.action, location: {}, party: [], timeline: [], changes: r.changes as Change[], outcome: { result: 'ok', summary: '重現' } })
    const map = (g.state.ext as Record<string, { map?: string } | undefined>).netrun!.map!
    expect(meterOf(g.k, g.state, 'trace', map)).toBe(fx.expect.trace)
    expect(r.changes).toEqual(fx.expect.changes)
    expect(r.clamps.map((c) => c.notice).join()).toMatch(new RegExp(fx.expect.notice))
  })
})
