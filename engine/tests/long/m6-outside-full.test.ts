// 冒煙 M6・牆外（dev/work/M6-smoke.md 第 2 點 m6-outside；總指揮補充：渡口群落 colony.wall、追蹤度只在 face.net／委託／沉船帶）：固定種子、AI 關閉。
//   reef_wall：過礁三段 → 沉船帶（四層，有追蹤度）→ 船心的接縫過牆 → 渡口（colony.wall）→ 長休格睡一覺 → 從渡口潛進深海（沒有追蹤度、沉溺區）→
//   兩個海域 → 去群落（四軸的群落：活動 colony，沒有追蹤度）→ 回到海流 → 上浮。一整趟不碰誘惑與快感的人沉溺不動。
//   另一條：渡口 → 拔線（人留在潛入裡）。
// 長冒煙（M6 收尾甲二第 2 項；ADR 0022 F13）：從 tests/smoke/m6-outside.test.ts 原封不動搬來（斷言一條不改），由 vitest.long.config.ts 跑（不平行、300 秒）。
//   主套件裡同樣的斷言拆成三段、各從具名情境開始：tests/smoke/m6-outside-reef（reef_wall）、m6-outside-deep（ferry）、m6-outside-float（deep_two 種子 8）；
//   原本每個 expect 在哪一段見 dev/adr/0022 文末「實作補記：M6 收尾修正批・甲二」。

import { describe, expect, it } from 'vitest'
import { readVisit, colonyFeature } from '../../src/features/colony'
import { optionsOf, readDeep, useDeep } from '../../src/features/deep'
import { netrunView, readRun } from '../../src/features/netrun'
import { legDraft, readWreck, seamDraft } from '../../src/features/wreck'
import { gridHere } from '../../src'
import type { Game } from '../../src/shell/game'
import { FERRY_CELLS, M6_ACTION_PREFIXES, M6_COLONY, M6_SETUPS, clearNetLayer, doStep6, observed, prefixProblems, roundTrip } from '../../src/testkit'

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

describe('冒煙 M6：牆外一整趟（reef_wall）', () => {
  it('過礁 → 沉船帶 → 接縫 → 渡口睡一覺 → 深海兩個海域 → 群落 → 回海流 → 上浮；沉溺不動、追蹤度只在沉船帶', async () => {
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
      walk(g, FERRY_CELLS.entry)
      use(g, 'colony.dive')
      // 深海：沉溺區，沒有追蹤度
      expect(readDeep(g.state).run).toMatchObject({ depth: 1 })
      expect(pressure(g)).toBe('sink')
      expect(netrunView(g.k, g.state)!.trace.value).toBeNull()
      await doStep6(g, 'deep_sea')
      expect(optionsOf(g.k, g.state).map((o) => o.id)).toEqual(expect.arrayContaining(['surface', 'current', 'ferry']))
      await doStep6(g, 'deep_choose', { use: 'deep.current' })
      expect(readDeep(g.state).run!.seas).toHaveLength(2)
      await doStep6(g, 'deep_sea')
      // 去群落（第二個海域的軸要有群落；沒有就跟海流再走一個）
      for (let i = 0; i < 4 && !optionsOf(g.k, g.state).some((o) => o.id === 'colony' && o.block === null); i++) {
        await doStep6(g, 'deep_choose', { use: 'deep.current' })
        await doStep6(g, 'deep_sea')
      }
      g.commit(useDeep(g.k, g.state, 'deep.colony'))
      const visit = readVisit(g.state)!
      expect([M6_COLONY.relation, M6_COLONY.sense]).toContain(visit.site)
      expect(visit.wall).toBeUndefined()
      expect(pressure(g)).toBeNull()
      roundTrip(g, '在群落裡')
      use(g, 'colony.leave')
      expect(readVisit(g.state)).toBeNull()
      expect(optionsOf(g.k, g.state).map((o) => o.id)).toContain('surface')
      g.commit(useDeep(g.k, g.state, 'deep.surface'))
      expect(readDeep(g.state).run).toBeUndefined()
      expect(kinds(g)).not.toContain('deep')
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
