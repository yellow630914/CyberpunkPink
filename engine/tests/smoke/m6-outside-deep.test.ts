// 冒煙 M6・牆外之二：從渡口潛進深海（dev/work/M6-smoke.md 第 2 點 m6-outside；M6 收尾甲二第 2 項把原本一整趟拆成三段，ADR 0022 F13）。固定種子、AI 關閉。
//   從具名情境 ferry（剛過了牆、站在渡口的入口，潛入還開著；種子 6）開始：潛進深海（沉溺區、沒有追蹤度）→ 第一個海域 → 跟海流到第二個海域 →
//   去群落（四軸的群落：活動 colony，不是網內的一趟）、存讀檔。一路上沉溺不動。
//   一段一條 it、照順序共用同一局（前一條紅了後面跟著紅）：每一條各自的時限，整段單獨跑約 6 秒。從頭走到尾的那一整趟在 tests/long/m6-outside-full.test.ts。

import { beforeAll, describe, expect, it } from 'vitest'
import { readVisit, colonyFeature } from '../../src/features/colony'
import { optionsOf, readDeep, useDeep } from '../../src/features/deep'
import { netrunView } from '../../src/features/netrun'
import type { Game } from '../../src/shell/game'
import { FERRY_CELLS, M6_ACTION_PREFIXES, M6_COLONY, M6_SETUPS, doStep6, observed, prefixProblems, roundTrip } from '../../src/testkit'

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
const pressure = (g: Game): string | null => netrunView(g.k, g.state)?.pressure ?? null
/** 一步：包在 observed 裡（同一次提交的不變式），回傳違規。 */
const step = async (g: Game, fn: () => Promise<void> | void): Promise<string[]> => (await observed(g, fn)).violations

describe('冒煙 M6：牆外之二・渡口潛進深海、兩個海域、去群落（ferry）', () => {
  let g: Game
  let sink0: number[]
  beforeAll(() => {
    g = M6_SETUPS.ferry().game
    sink0 = sinks(g)
  })

  it('起點：渡口（牆邊的群落，origin wreck／wall），潛入還開著', () => {
    expect(readVisit(g.state)).toMatchObject({ wall: true, origin: { by: 'wreck', ref: 'wall' } })
    expect(kinds(g)).toEqual(['colony', 'dive'])
  })

  it('從渡口潛進深海：深度 1、沉溺區（壓力條 sink）、沒有追蹤度', async () => {
    expect(await step(g, () => {
      walk(g, FERRY_CELLS.entry)
      use(g, 'colony.dive')
      expect(readDeep(g.state).run).toMatchObject({ depth: 1 })
      expect(pressure(g)).toBe('sink')
      expect(netrunView(g.k, g.state)!.trace.value).toBeNull()
    })).toEqual([])
  })

  it('第一個海域走完：三選一有上浮、海流、回渡口', async () => {
    expect(await step(g, async () => {
      await doStep6(g, 'deep_sea')
      expect(optionsOf(g.k, g.state).map((o) => o.id)).toEqual(expect.arrayContaining(['surface', 'current', 'ferry']))
    })).toEqual([])
  })

  it('跟著海流到第二個海域、走完', async () => {
    expect(await step(g, async () => {
      await doStep6(g, 'deep_choose', { use: 'deep.current' })
      expect(readDeep(g.state).run!.seas).toHaveLength(2)
      await doStep6(g, 'deep_sea')
      // 第二個海域的軸要有群落（種子 6 的第二個是門町那一軸）；沒有就跟海流再走一個（同原本的一整趟）
      for (let i = 0; i < 4 && !optionsOf(g.k, g.state).some((o) => o.id === 'colony' && o.block === null); i++) {
        await doStep6(g, 'deep_choose', { use: 'deep.current' })
        await doStep6(g, 'deep_sea')
      }
    })).toEqual([])
  })

  it('去群落：四軸的群落（不是渡口）、不在網內的一趟、存讀檔；沉溺不動', async () => {
    expect(await step(g, () => {
      g.commit(useDeep(g.k, g.state, 'deep.colony'))
      const visit = readVisit(g.state)!
      expect([M6_COLONY.relation, M6_COLONY.sense]).toContain(visit.site)
      expect(visit.wall).toBeUndefined()
      expect(pressure(g)).toBeNull()
      roundTrip(g, '在群落裡')
    })).toEqual([])
    expect(sinks(g)).toEqual(sink0)
    expect(prefixProblems(g, M6_ACTION_PREFIXES)).toEqual([])
  })
})
