// 冒煙 M6・牆外之一：暗礁到渡口（dev/work/M6-smoke.md 第 2 點 m6-outside；M6 收尾甲二第 2 項把原本一整趟拆成三段，ADR 0022 F13）。固定種子、AI 關閉。
//   從具名情境 reef_wall（在潛入裡、站在暗礁的水道口、買好水道圖）開始：過礁三段 → 沉船帶（四層，有追蹤度）→ 船心的接縫過牆 → 渡口（colony.wall）→
//   長休格睡一覺、存讀檔。另一條：渡口 → 拔線（人留在潛入裡）。一路上沉溺不動。
//   接著的兩段：m6-outside-deep（渡口潛入深海、兩個海域、去群落）、m6-outside-float（群落走路線到固定子網再回來、回海流上浮）；
//   從頭走到尾的那一整趟在 tests/long/m6-outside-full.test.ts。

import { describe, expect, it } from 'vitest'
import { readVisit, colonyFeature } from '../../src/features/colony'
import { netrunView, readRun } from '../../src/features/netrun'
import { legDraft, readWreck, seamDraft } from '../../src/features/wreck'
import { gridHere } from '../../src'
import type { Game } from '../../src/shell/game'
import { FERRY_CELLS, M6_ACTION_PREFIXES, M6_SETUPS, clearNetLayer, observed, prefixProblems, roundTrip } from '../../src/testkit'

type Cell = readonly [number, number]
const sinks = (g: Game): number[] => g.state.party.map((id) => g.state.actors[id]!.sink)
const kinds = (g: Game): string[] => g.k.activity.active(g.state).map((a) => a.kind).sort()
const use = (g: Game, id: string) => g.commit(colonyFeature.useHere(g.k, g.state, id))
const walk = (g: Game, p: Cell): void => {
  for (let i = 0; i < 10 && (g.state.maps.at!.x !== p[0] || g.state.maps.at!.y !== p[1]); i++) {
    const r = g.gridMove([p[0], p[1]])
    if (r.status !== 'applied') throw new Error(`走不到 ${p.join(',')}：${r.reason ?? ''}`)
  }
}
/** 這一趟網內的壓力條：trace（有追蹤度）、sink、none；不在網內是 null。 */
const pressure = (g: Game): string | null => netrunView(g.k, g.state)?.pressure ?? null

/** reef_wall 走到渡口：過礁三段、沉船帶的三層、接縫。回傳一路上看到的壓力條。 */
async function toFerry(g: Game): Promise<string[]> {
  const seen: string[] = []
  g.launch('reef', {}, { by: 'core' })
  expect(kinds(g)).toContain('reef')
  for (let i = 0; i < 3 && readWreck(g.state).passage; i++) g.commit(legDraft(g.k, g.state, { actor: 'pc', attr: 'will' }))
  // 沉船帶：四層，有追蹤度（origin.by 是 wreck）
  expect(readRun(g.state)?.layers).toHaveLength(4)
  expect(readRun(g.state)?.origin.by).toBe('wreck')
  seen.push(pressure(g)!)
  expect(netrunView(g.k, g.state)!.trace.value).toBeGreaterThanOrEqual(0)
  for (let l = 0; l < 3; l++) await clearNetLayer(g)
  const seam = (gridHere(g.k, g.state)!.sheet.def.cells ?? []).find((m) => m.mark === 'p')!
  walk(g, seam.at as Cell)
  g.commit(seamDraft(g.k, g.state))
  expect(g.state.reports.at(-1)!.action).toBe('colony.enter')
  return seen
}

describe('冒煙 M6：牆外之一・暗礁到渡口（reef_wall）', () => {
  it('過礁 → 沉船帶（追蹤度）→ 接縫過牆 → 渡口（不是網內的一趟）→ 睡一覺、存讀檔；沉溺不動', async () => {
    const { game: g } = M6_SETUPS.reef_wall()
    const sink0 = sinks(g)
    const { violations } = await observed(g, async () => {
      expect(await toFerry(g)).toEqual(['trace'])
      // 渡口：牆邊的群落（不是網內的一趟，沒有追蹤度）
      expect(readVisit(g.state)).toMatchObject({ wall: true, origin: { by: 'wreck', ref: 'wall' } })
      expect(readRun(g.state)).toBeNull()
      expect(kinds(g)).toContain('colony')
      walk(g, FERRY_CELLS.rest)
      use(g, 'colony.rest')
      expect(g.state.reports.at(-1)!.action).toBe('colony.rest')
      roundTrip(g, '渡口睡過')
    })
    expect(violations).toEqual([])
    expect(sinks(g)).toEqual(sink0)
    expect(prefixProblems(g, M6_ACTION_PREFIXES)).toEqual([])
  })

  it('渡口 → 拔線：渡口關掉、人留在潛入裡；沉溺不動', async () => {
    const { game: g } = M6_SETUPS.reef_wall()
    const sink0 = sinks(g)
    await toFerry(g)
    walk(g, FERRY_CELLS.rest)
    use(g, 'colony.rest')
    walk(g, FERRY_CELLS.entry)
    const [r] = use(g, 'colony.unplug')
    expect(r!.action).toBe('colony.unplug')
    expect(r!.outcome.result).toBe('unplugged')
    expect(readVisit(g.state)).toBeNull()
    expect(kinds(g)).toContain('dive')
    expect(sinks(g)).toEqual(sink0)
    expect(prefixProblems(g, M6_ACTION_PREFIXES)).toEqual([])
  })
})
