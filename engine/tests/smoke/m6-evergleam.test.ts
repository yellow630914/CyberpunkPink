// 冒煙 M6・永晝園（dev/work/M6-smoke.md 第 2 點 m6-evergleam；CYBERSPACE 8.9 節「估一趟」）：固定種子、AI 關閉。
//   evergleam_door：沉溺 65 的一隊站在門町的園門前 → 走進去（活動 netrun 四層、沉溺區、沒有追蹤度）→ 前庭、園區 A、園區 B、原點 → 打贏接待員散場，回到園門。
//   沉溺的帳照 8.9 節的表分項對：進園與四層 +16、每場戰鬥結束 +1、整趟每 4 個探索回合 +1，全隊一樣；8.1 節的密度（每層 2～3 場）時合計約 +30（26～34）。
//   另一條：第 1 層的出口鈴離開（免檢定、東西全帶）。測試世界的兩個園區沒有給與取（M6 的 evergleam_zone 是空的），所以「取」的那一段（+35～40）在 tests/features/M6-evergleam.test.ts。

import { describe, expect, it, vi } from 'vitest'
import { evergleamFeature, readEvergleam } from '../../src/features/evergleam'
import { netrunView, readRun } from '../../src/features/netrun'
import { gridHere } from '../../src'
import type { Game } from '../../src/shell/game'
import { M6_ACTION_PREFIXES, M6_SETUPS, clearNetLayer, m6World, observed, prefixProblems, roundTrip, walkNet } from '../../src/testkit'

vi.setConfig({ testTimeout: 120_000 })

const sinks = (g: Game): number[] => g.state.party.map((id) => g.state.actors[id]!.sink)
const kinds = (g: Game): string[] => g.k.activity.active(g.state).map((a) => a.kind).sort()
const use = (g: Game, id: string) => g.commit(evergleamFeature.useHere(g.k, g.state, id))
/** 從第 n0 份報告起，某人的沉溺照報告的 action 分項加總。 */
function sinkBy(g: Game, n0: number, who: string): Record<string, number> {
  const by: Record<string, number> = {}
  for (const r of g.state.reports.slice(n0)) {
    for (const c of r.changes as Array<{ op: string; id?: string; track?: string; delta?: number }>) {
      if (c.op === 'actor.track' && c.id === who && c.track === 'sink') by[r.action!] = (by[r.action!] ?? 0) + (c.delta ?? 0)
    }
  }
  return by
}
const sum = (by: Record<string, number>): number => Object.values(by).reduce((a, b) => a + b, 0)
const battlesSince = (g: Game, n0: number): number => g.state.reports.slice(n0).filter((r) => r.action === 'battle.end').length

/** 走完一趟（走進去、四層、打贏接待員）。 */
async function fullTrip(g: Game, watch?: (layer: number) => void): Promise<void> {
  use(g, 'evergleam.enter:welcome')
  for (let l = 1; l <= 4 && readEvergleam(g.state).run; l++) {
    expect(readEvergleam(g.state).run!.layer).toBe(l)
    watch?.(l)
    await clearNetLayer(g, l === 4)
  }
}

describe('冒煙 M6：evergleam_door（永晝園）', () => {
  it('走進去、四層、打贏接待員散場回到園門；沉溺照 8.9 的表分項（進園與四層 +16、每場 +1、每 4 個探索回合 +1），全隊一樣', async () => {
    const { game: g } = M6_SETUPS.evergleam_door()
    const n0 = g.state.reports.length
    const sink0 = sinks(g)
    const { violations } = await observed(g, () => fullTrip(g, (layer) => {
      // 永晝園是沉溺區：沒有追蹤度
      expect(netrunView(g.k, g.state)!.pressure).toBe('sink')
      expect(netrunView(g.k, g.state)!.trace.value).toBeNull()
      expect(readRun(g.state)?.layers).toHaveLength(4)
      if (layer === 2) roundTrip(g, '永晝園第 2 層')
    }))
    expect(violations).toEqual([])
    // 散場：這一趟收掉、回到群落的園門
    expect(readEvergleam(g.state).run).toBeUndefined()
    expect(readEvergleam(g.state).last).toMatchObject({ how: 'clear', layer: 4 })
    expect(g.state.reports.at(-1)!.action).toBe('evergleam.end')
    expect(kinds(g)).toEqual(['colony', 'dive'])
    expect(gridHere(g.k, g.state)!.sheet.def.id).toBe('town')
    // 分項
    const by = sinkBy(g, n0, 'pc')
    const fights = battlesSince(g, n0)
    expect(fights).toBeGreaterThanOrEqual(4)
    expect((by['netrun.enter'] ?? 0) + (by['netrun.descend'] ?? 0)).toBe(16)
    expect(by['battle.end']).toBe(fights)
    expect(by['grid.move']).toBeGreaterThanOrEqual(1)
    expect(Object.keys(by).sort()).toEqual(['battle.end', 'grid.move', 'netrun.descend', 'netrun.enter'])
    expect(sinks(g).map((s, i) => s - sink0[i]!)).toEqual(sinks(g).map(() => sum(by)))
    roundTrip(g, '散場之後')
    expect(prefixProblems(g, M6_ACTION_PREFIXES)).toEqual([])
  })

  it('8.1 節的密度（每層 2～3 場遭遇）、沒有園區的給與取：一趟合計約 +30（26～34）', async () => {
    const world = m6World()
    const rule = (world.content as unknown as { evergleam_rule: Array<{ region: { layer: Record<string, unknown> } }> }).evergleam_rule[0]!
    rule.region = { ...rule.region, layer: { ...rule.region.layer, foe: [2, 3] } }
    const { game: g, droppedEntries } = M6_SETUPS.evergleam_door({ world })
    expect(droppedEntries).toEqual([])
    const n0 = g.state.reports.length
    const sink0 = g.state.actors.pc!.sink
    await fullTrip(g)
    expect(readEvergleam(g.state).last).toMatchObject({ how: 'clear', layer: 4 })
    const total = g.state.actors.pc!.sink - sink0
    expect(total).toBe(sum(sinkBy(g, n0, 'pc')))
    expect(total).toBeGreaterThanOrEqual(26)
    expect(total).toBeLessThanOrEqual(34)
  })

  it('第 1 層的出口鈴離開：免檢定、東西全帶、回到園門；沉溺只有進園的 +5 與路上的', async () => {
    const { game: g } = M6_SETUPS.evergleam_door()
    const n0 = g.state.reports.length
    use(g, 'evergleam.enter:welcome')
    const bell = (gridHere(g.k, g.state)!.sheet.def.cells ?? []).find((m) => m.mark === 'b')!
    await walkNet(g, bell.at as [number, number])
    const items = structuredClone(g.state.inventory)
    const [r] = use(g, 'evergleam.bell')
    expect(r!.action).toBe('evergleam.bell')
    expect(readEvergleam(g.state).run).toBeUndefined()
    expect(readEvergleam(g.state).last).toMatchObject({ how: 'bell', layer: 1 })
    expect(readRun(g.state)).toBeNull()
    expect(kinds(g)).toEqual(['colony', 'dive'])
    expect(g.state.inventory).toEqual(items)
    const by = sinkBy(g, n0, 'pc')
    expect(by['netrun.enter']).toBe(5)
    expect(by['netrun.descend']).toBeUndefined()
    expect(sum(by)).toBe(5 + (by['battle.end'] ?? 0) + (by['grid.move'] ?? 0))
    expect(prefixProblems(g, M6_ACTION_PREFIXES)).toEqual([])
  })
})
