// fix-long T8（dev/work/fix-long.md；玩家回饋②：大馬路中間的格子卡手）：格子的種類 scenery（街上的擺設）的核心。
// 走得上去、看得穿、沒有標記；人不停在上面（standCells 不收，所以換了種類之後街上的人一個都不搬家）。
// 只有圖例明寫的圖才有它：沒寫圖例的 o、O 照舊是擋路的掩體（玩家自己的世界包不替他們改；副本、設施、車廂、任務區域也是）。
// 內容用測試自帶的最小假資料；正式包的街區圖在 tests/data/fix-long-T8-street-walk.test.ts。

import { describe, expect, it } from 'vitest'
import type { ContentPack, SheetDef, SpecialMapEntry } from '../../src'
import { CELL_TRAITS, DEFAULT_LEGEND, NET_LEGEND, Sheet, approachOf, gridHere, gridView, gridWalk, markersInLayout, openMap, sees, sheetProblems, specialMapProblems, standCells } from '../../src'
import { makeGame } from '../../src/testkit'
import { FIELD_TABLES } from '../../data/schemas'

const LEGEND = { o: 'scenery', O: 'scenery' }
const LAYOUT = ['#########', '#,,,,,,,#', 'E,,o,O,,E', '#,,,,,,,#', '#########']
function sheetOf(legend?: Record<string, string>): SheetDef {
  const def = { id: 'main', name: '大街', size: [9, 5], layout: LAYOUT, zones: ['#########', '#aaaaaaa#', 'aaaaaaaaa', '#aaaaaaa#', '#########'], ...(legend ? { legend } : {}) } as SheetDef
  return { ...def, cells: markersInLayout(def).map((m) => ({ id: m.id, at: m.at, mark: m.mark, name: `出口 ${m.id}` })) }
}
const mapOf = (id: string, sheet: SheetDef): SpecialMapEntry => ({ id, kind: 'block', size: sheet.size, sheets: [sheet] } as SpecialMapEntry)
const NEW = mapOf('map_new', sheetOf(LEGEND))
/** 沒寫圖例的街區圖：玩家自己的世界包（也是改之前的正式包） */
const OLD = mapOf('map_old', sheetOf())
const PACK = { id: 't8_maps', content: { special_map: [NEW, OLD] } } as unknown as ContentPack

function enter(map: string) {
  const { game } = makeGame({ content: [PACK] })
  const { changes } = openMap(game.k, game.state, map, { at: 'E1' })
  game.commit({ kind: 'system', action: 'test.open', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
  return game
}

describe('fix-long T8：格子的種類 scenery（街上的擺設）', () => {
  it('走得上去、看得穿、沒有標記；載入檢查收得下，欄位表的圖例也認得', () => {
    expect(CELL_TRAITS.scenery).toMatchObject({ walk: true, see: true })
    expect(CELL_TRAITS.scenery!.mark).toBeUndefined()
    expect(CELL_TRAITS.scenery!.locked).toBeUndefined()
    expect(specialMapProblems(NEW as never)).toEqual([])
    expect(sheetProblems(NEW.sheets[0]!, [], { minSpots: 0 })).toEqual([])
    // 每一種能寫進圖例的格子（furniture 只能是補丁）欄位表都要列，而且有中文名
    const text = JSON.stringify(FIELD_TABLES.special_map)
    for (const kind of Object.keys(CELL_TRAITS)) if (kind !== 'furniture') expect(text, kind).toContain(`"${kind}":"`)
  })

  it('從這頭的出口直走到對面的出口：路是一直線，一步一步走也走得過去', () => {
    const g = enter('map_new')
    const r = gridWalk(g.k, g.state, [8, 2])
    expect(r.blocked).toBeUndefined()
    expect(r.draft.outcome.summary).toContain('走了 8 格')
    for (let i = 0; i < 8; i++) g.commit(gridWalk(g.k, g.state, 'east').draft)
    expect(g.state.maps.at).toMatchObject({ x: 8, y: 2 })
  })

  it('沒寫圖例的 o、O 照舊擋路（玩家的世界包、副本的掩體不變）', () => {
    expect(DEFAULT_LEGEND).toMatchObject({ o: 'half_cover', O: 'cover' })
    expect(Object.values({ ...DEFAULT_LEGEND, ...NET_LEGEND })).not.toContain('scenery')
    const g = enter('map_old')
    g.commit(gridWalk(g.k, g.state, [2, 2]).draft)
    expect(() => gridWalk(g.k, g.state, 'east')).toThrow('那邊走不過去。')
  })

  it('人不停在擺設上：能站的格子和還擋路的時候一模一樣（舊存檔裡站在附近的人不會搬家）', () => {
    const now = standCells(new Sheet(NEW.sheets[0]!))
    expect(now).toEqual(standCells(new Sheet(OLD.sheets[0]!)))
    expect(now).not.toContainEqual([3, 2])
    expect(now).not.toContainEqual([5, 2])
  })

  it('看得穿：擺設後面的格子看得到，視線也不被擋', () => {
    const g = enter('map_new')
    const here = gridHere(g.k, g.state)!
    const seen = here.sheet.visibleFrom({ x: 4, y: 2 }, 5)
    expect(seen.has('8,2')).toBe(true)
    expect(sees(here.sheet, [4, 2], [7, 2])).toBe(true)
    expect(sees(new Sheet(OLD.sheets[0]!), [4, 2], [7, 2])).toBe(false)
  })

  it('站在擺設上：畫面拿得到格子的種類，四個方向照常', () => {
    const g = enter('map_new')
    g.commit(gridWalk(g.k, g.state, [3, 2]).draft)
    const v = gridView(g.k, g.state)!
    expect(v.at).toEqual([3, 2])
    expect(v.cells[2]![3]).toBe('scenery')
    expect(v.here.uses).toEqual([])
    expect(approachOf(g.k, g.state, [5, 2])).toEqual({ to: [4, 2], steps: 1 })
  })
})
