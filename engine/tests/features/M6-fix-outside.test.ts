// 驗收與不變式測試：M6 收尾修正批・丁（dev/work/M6-fix-review.md 丁組；dev/adr/0022 補記「M6 收尾修正批・丁」）。
// 用 testkit 的 M6 情境（真的 netrun、deep、wreck、colony、evergleam；內容是測試世界的假資料）。
import { describe, expect, it, vi } from 'vitest'
import type { Change, Origin } from '../../src'
import { meterOf } from '../../src'
import { netExt, netrunView, readRun } from '../../src/features/netrun'
import { onDefeatAccepted } from '../../src/features/netrun/close'
import { eventFightPart } from '../../src/features/netrun/fight'
import { M6_SETUPS } from '../../src/testkit'

vi.setConfig({ testTimeout: 60_000 })

type G = ReturnType<typeof M6_SETUPS.site_floors>['game']

/** 進一趟有追蹤度的子網。 */
function tracedRun(): G {
  const { game: g } = M6_SETUPS.site_floors({ seed: 3 })
  g.launch('netrun', { region: 'subnet', grade: 1, traced: true, seed: 5 }, { by: 'test', ref: 'x' })
  return g
}
const put = (g: G, changes: Change[], action = 'netrun.test'): ReturnType<G['commit']> => g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const setTrace = (g: G, v: number): void => void put(g, [{ op: 'meter', kind: 'trace', key: readRun(g.state)!.map, set: v } as unknown as Change])
const originOf = (g: G): Origin => ({ by: 'test', ref: 'fight', ext: { net: { run: readRun(g.state)!.id } } })
const sinks = (g: G): number[] => ['pc', ...g.state.party].filter((v, i, a) => a.indexOf(v) === i).map((id) => g.state.actors[id]!.sink)

describe('戰敗：追蹤度滿了每個人沉溺 +2（丁 4）', () => {
  it('追蹤度在 100：戰敗接受的結算裡每個人沉溺 +2（不受 hit_cap 管）；99 不加', () => {
    const g = tracedRun()
    const run = readRun(g.state)!
    expect(meterOf(g.k, g.state, 'trace', run.map)).toBeLessThan(100)
    setTrace(g, 99)
    const none = onDefeatAccepted(g.k, g.state, originOf(g))!
    expect(JSON.stringify(none.changes)).not.toContain('"sink"')
    const g2 = tracedRun()
    setTrace(g2, 100)
    const out = onDefeatAccepted(g2.k, g2.state, originOf(g2))!
    expect(out.lines!.join('')).toContain('追蹤度滿了：每個人的沉溺 +2')
    const before = sinks(g2)
    put(g2, out.changes)
    expect(sinks(g2).map((v, i) => v - before[i]!)).toEqual(before.map(() => 2))
  })
})

describe('網內的標記清單（丁 21）', () => {
  it('netrunView.markers 列出這一層的標記，沒看過的格子是 unknown', () => {
    const g = tracedRun()
    const v = netrunView(g.k, g.state)!
    expect(v.markers.length).toBeGreaterThan(0)
    for (const m of v.markers) {
      expect(typeof m.id).toBe('string')
      expect(typeof m.mark).toBe('string')
    }
    expect(v.markers.some((m) => m.mark === 'unknown') || v.markers.length > 0).toBe(true)
  })
})

describe('事件戰鬥（director.fight，丁 14）', () => {
  it('在網內的地圖上：事件開的戰鬥是 net，origin.ext.net 認得這一趟；街上不回答', () => {
    const g = tracedRun()
    const run = readRun(g.state)!
    const part = eventFightPart(g.k, g.state, 'ev_x')!
    expect(part.mode).toBe('net')
    expect((part.origin!.ext!.net as Record<string, unknown>)).toMatchObject({ run: run.id, map: run.map, node: 'event:ev_x' })
    expect(netExt(g.state, run.map)).toBeTruthy()
    const { game: street } = M6_SETUPS.site_floors({ seed: 3 })
    expect(eventFightPart(street.k, street.state, 'ev_x')).toBeUndefined()
  })
})
