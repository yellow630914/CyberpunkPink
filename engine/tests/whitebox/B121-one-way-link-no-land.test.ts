// B121（cpp-tester-whitebox，白箱第 1 批 core/grid）：單向的連接格（接到的那一張沒有接回來、也沒寫 land）或 land 寫壞，格式檢查照收，玩家走上去整步當機。
// 規格：DATA 9.3 節（links 的 land：「沒寫就站在那一張接回這一張的連接格」）；GAME_DESIGN 第 3 節第 13 條（格式錯誤一律擋下）；dev/adr/0012。
// 現況（修之前）：`sheetProblems`／`specialMapProblems`（core/grid/model.ts）只查 links 的 to 存在、at 站得上去，不看 land；
// `gridWalk`（core/grid/walk.ts）走上連接格時落點是 [-1, -1] 或壞掉的 land，丟 `Error('…的連接格站不上去')`，`Game.gridMove` 只接 GridBlocked，原樣丟出去。
// 正式包沒有這種圖（197 張、228 個連接格都對得上）；玩家匯入的包、世界編輯器做的圖會碰到。
// 重現：tests/whitebox/fixtures/B121-one-way-link-no-land.json。
// 已修（白箱第 1 批）：land 寫壞（不是兩個整數、站不上去）讀取時擋下；單向、沒寫 land 的照讀，走上去 gridWalk 丟 GridBlocked，gridMove 拒絕、狀態不動。

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { SpecialMapEntry } from '../../src'
import { specialMapProblems } from '../../src'
import { makeGame, stateHash } from '../../src/testkit'

const FIX = JSON.parse(readFileSync(new URL('./fixtures/B121-one-way-link-no-land.json', import.meta.url), 'utf8')) as {
  map: SpecialMapEntry; walk: [number, number]; refused: string; lands: Array<{ land: unknown; why: string }>
}
const load = (map: SpecialMapEntry) => makeGame({ content: [{ id: 'maps', content: { special_map: [map] } }] as never })

describe('B121：連接格接到的那一張要站得上去（DATA 9.3 節；不變式 3989）', () => {
  it('單向的連接格（沒有接回來、沒寫 land）讀得進來；走上去照走不過去拒絕，狀態不動（以前丟一般的錯，整步當機）', () => {
    expect(specialMapProblems(FIX.map as never)).toEqual([])
    const { game } = load(FIX.map)
    game.enterMap('map_b121')
    const before = stateHash(game.state)
    expect(game.gridMove(FIX.walk)).toMatchObject({ status: 'refused', reason: FIX.refused })
    expect(stateHash(game.state)).toBe(before)
    // 拒絕之後照樣能走別的路
    expect(game.gridMove('east').status).toBe('applied')
  })

  it.each(FIX.lands.map((c) => [c.why, c] as const))('%s：格式檢查擋下，讀不進來', (_why, c) => {
    const map = structuredClone(FIX.map)
    map.sheets[0]!.links![0]!.land = c.land as never
    expect(specialMapProblems(map as never).length).toBeGreaterThan(0)
    expect(() => load(map)).toThrow(/land/)
  })

  it('寫了合格的 land：讀得進來，走上去站在 land', () => {
    const map = structuredClone(FIX.map)
    map.sheets[0]!.links![0]!.land = [2, 1]
    expect(specialMapProblems(map as never)).toEqual([])
    const { game } = load(map)
    game.enterMap('map_b121')
    expect(game.gridMove(FIX.walk).status).toBe('applied')
    expect(game.state.maps.at).toMatchObject({ sheet: 's2', x: 2, y: 1 })
  })
})
