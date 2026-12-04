// 冒煙 M6・牆外之三：從深海去群落、走路線到固定子網再回來、回海流上浮（dev/work/M6-smoke.md 第 2 點 m6-outside；M6 收尾甲二第 2 項把原本一整趟拆成三段，ADR 0022 F13）。
//   固定種子、AI 關閉。從具名情境 deep_two（從牆開進深海、第一個海域的入口）種子 8 開始（第一個海域是門町那一軸：門町後面有固定子網 nm_tw6_cell）：
//   第一個海域 → 去門町 → 入口「前往」→ 路線一層 → 單格 → 通過：回到群落的入口（深海這一趟還在）→ 回到海流 → 上浮。一路上沉溺不動。
//   一段一條 it、照順序共用同一局（前一條紅了後面跟著紅）：整段單獨跑約 3 秒。從頭走到尾的那一整趟在 tests/long/m6-outside-full.test.ts。

import { beforeAll, describe, expect, it } from 'vitest'
import { readVisit, colonyFeature } from '../../src/features/colony'
import { optionsOf, readDeep, useDeep } from '../../src/features/deep'
import { readRun, useNode } from '../../src/features/netrun'
import { gridView } from '../../src'
import type { Game } from '../../src/shell/game'
import { COLONY_CELLS, M6_ACTION_PREFIXES, M6_COLONY, M6_NET_MAP, M6_SETUPS, clearNetLayer, doStep6, observed, prefixProblems, roundTrip } from '../../src/testkit'

const sinks = (g: Game): number[] => g.state.party.map((id) => g.state.actors[id]!.sink)
const kinds = (g: Game): string[] => g.k.activity.active(g.state).map((a) => a.kind).sort()
const use = (g: Game, id: string) => g.commit(colonyFeature.useHere(g.k, g.state, id))
const uses = (g: Game): string[] => (gridView(g.k, g.state)?.here.uses ?? []).map((u) => u.id)
const step = async (g: Game, fn: () => Promise<void> | void): Promise<string[]> => (await observed(g, fn)).violations

describe('冒煙 M6：牆外之三・深海去門町、固定子網來回、回海流上浮（deep_two 種子 8）', () => {
  let g: Game
  let sink0: number[]
  beforeAll(() => {
    g = M6_SETUPS.deep_two({ seed: 8 }).game
    sink0 = sinks(g)
  })

  it('第一個海域走完 → 去群落：門町（四軸，不是渡口）', async () => {
    expect(await step(g, async () => {
      await doStep6(g, 'deep_sea')
      expect(optionsOf(g.k, g.state).find((o) => o.id === 'colony')).toMatchObject({ block: null })
      g.commit(useDeep(g.k, g.state, 'deep.colony'))
      const visit = readVisit(g.state)!
      expect(visit.site).toBe(M6_COLONY.relation)
      expect(visit.wall).toBeUndefined()
      expect(readRun(g.state)).toBeNull()
      expect(kinds(g)).toEqual(expect.arrayContaining(['colony', 'deep']))
    })).toEqual([])
  })

  it('門町的入口「前往」→ 路線一層 → 單格 → 通過：回到群落的入口；群落與深海這一趟都還在、存讀檔', async () => {
    expect(await step(g, async () => {
      const col = readVisit(g.state)!
      expect(g.state.maps.at).toMatchObject({ x: COLONY_CELLS.entry[0], y: COLONY_CELLS.entry[1] })
      expect(uses(g)).toContain(`colony.route:${M6_NET_MAP}`)
      const rs = g.commit(colonyFeature.useHere(g.k, g.state, `colony.route:${M6_NET_MAP}`))
      expect(rs.map((r) => r.action)).toEqual(['colony.go', 'netrun.enter'])
      expect(readRun(g.state)).toMatchObject({ fixed: M6_NET_MAP, layers: ['route_1', 'cell'], origin: { by: 'colony', ref: col.site } })
      await clearNetLayer(g)
      expect(g.state.maps.at).toMatchObject({ sheet: 'cell' })
      const end = g.commit(useNode(g.k, g.state, 'pass'))
      expect(end.map((r) => r.action)).toEqual(['netrun.use', 'netrun.end', 'colony.back'])
      expect(readRun(g.state)).toBeNull()
      expect(g.state.maps.at).toMatchObject({ map: col.map, x: COLONY_CELLS.entry[0], y: COLONY_CELLS.entry[1] })
      expect(kinds(g)).toEqual(expect.arrayContaining(['colony', 'deep']))
      expect(readDeep(g.state).run).toBeDefined()
      roundTrip(g, '固定子網回來的群落')
    })).toEqual([])
  })

  it('回到海流 → 上浮：深海這一趟收掉；沉溺不動', async () => {
    expect(await step(g, () => {
      use(g, 'colony.leave')
      expect(readVisit(g.state)).toBeNull()
      expect(optionsOf(g.k, g.state).map((o) => o.id)).toContain('surface')
      g.commit(useDeep(g.k, g.state, 'deep.surface'))
      expect(readDeep(g.state).run).toBeUndefined()
      expect(kinds(g)).not.toContain('deep')
    })).toEqual([])
    expect(sinks(g)).toEqual(sink0)
    expect(prefixProblems(g, M6_ACTION_PREFIXES)).toEqual([])
  })
})
