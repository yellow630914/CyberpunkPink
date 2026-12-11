// 0fp（dev/work/0fp-free-action-consistency.md；dev/adr/0112；測試 session C10）：自由行動「去糖罐找一位熟客」「去半夢的後門找夢露」正文寫進了店，人還在街上。
// 這裡驗 world 的那一半：
//   1. moveSpots（算回報的 <facilities>）：這一區裡話裡提到名字的店（最多 3 間，現在這一塊的先）、現在這一塊的其他店；不含現在站著的那一間；別區的不列。
//   2. normalizeMove 多三種寫法：block 照抄整行的兩個代號「b F1」、block 寫唯一一間店的名字（沒寫 at）、at 寫那塊街區裡唯一一間店的名字；重名照原樣。
//   3. move 的 at 是一間店：同一塊街區裡也算移動（at 是現在站著的那一間才整筆拿掉）；沒開的店 AI 與玩家要的擋下（原因寫營業時間），內建的照做；那一行寫到店名。
//   4. moveTarget：版面上沒有的標記回 undefined（外殼不當成「沒去成」）。spotNamesSaid：話裡提到的這一區的店名。
// 假世界（makeWorldGame：塔下、市場、閘門在 tw_hive）加測試自帶的兩區：甜區（糖街：糖罐、販賣機）、雙店區（兩塊街區各有一間「藥局」）。

import { describe, expect, it } from 'vitest'
import type { ContentPack } from '../../src'
import { effectCtx, segmentOf, SEGMENT_IDS } from '../../src'
import { MOVE_SPOTS_SAID, arrive, moveSpots, moveTarget, normalizeMove, spotNamesSaid } from '../../src/features/world'
import { CITY_PC, makeWorldGame } from '../../src/testkit'

type Rec = Record<string, any>

const extra = (open?: Rec): ContentPack => ({
  id: 'fp_extra',
  content: {
    district: [
      { id: 'fp_d', name: '甜區', grade: 1, blocks: ['fp_sweet'] },
      { id: 'fp_twin', name: '雙店區', grade: 1, blocks: ['fp_a', 'fp_b'] },
    ],
    block: [
      {
        id: 'fp_sweet', district: 'fp_d', name: '糖街', kind: 'block', map: 'm_tw_tower',
        facilities: { F1: { type: 'fac_shop', name: '糖罐', map: true, ...(open ? { open } : {}) }, F2: { type: 'fac_shop', name: '販賣機' } },
      },
      { id: 'fp_a', district: 'fp_twin', name: '甲街', kind: 'block', map: 'm_tw_yard', facilities: { F1: { type: 'fac_shop', name: '藥局' } } },
      { id: 'fp_b', district: 'fp_twin', name: '乙街', kind: 'block', map: 'm_tw_yard', facilities: { F1: { type: 'fac_shop', name: '藥局' } } },
    ],
  } as never,
})

function world(open?: Rec, at: [string, string] = ['fp_sweet', 'E1']) {
  const { game } = makeWorldGame({ content: [extra(open)], pc: CITY_PC as never })
  game.commit(arrive(game.k, game.state, at[0], at[1]))
  return game
}
type G = ReturnType<typeof world>
const resolve = (g: G, e: Rec, source: 'ai' | 'player' | 'builtin' = 'player') => g.k.effects.resolve([e], effectCtx(g.k, g.state, { source }))
const id = (s: { block: string; at: string }) => `${s.block} ${s.at}`

describe('0fp 1：moveSpots（<facilities>）', () => {
  it('現在這一塊的店（不含站著的那一間）；話裡提到的同一區別塊的店排最前面；別區的店不列', () => {
    const g = world()
    expect(moveSpots(g.k, g.state).map(id)).toEqual(['fp_sweet F1', 'fp_sweet F2'])
    expect(moveSpots(g.k, { location: { ...g.state.location, facility: 'F2' } }).map(id)).toEqual(['fp_sweet F1'])
    // 塔下說「市場的商行的門面」：市場在同一區，列在最前面；院子站在別區，說了也不列
    const t = world(undefined, ['tw_tower', 'E1'])
    const spots = moveSpots(t.k, t.state, '去市場的商行的門面，再去院子站')
    expect(spots.map(id)).toEqual(['tw_market F1', 'tw_tower F1', 'tw_tower F2', 'tw_tower F3'])
    expect(spots[0]).toEqual({ block: 'tw_market', at: 'F1', name: '商行的門面', blockName: '市場', typeName: '商店' })
  })

  it('話裡提到的最多 MOVE_SPOTS_SAID 間；兩塊街區都有「藥局」時兩間都列（現在這一塊的先）', () => {
    const g = world(undefined, ['fp_b', 'E1'])
    expect(moveSpots(g.k, g.state, '去藥局').map(id)).toEqual(['fp_b F1', 'fp_a F1'])
    expect(MOVE_SPOTS_SAID).toBe(3)
    expect(spotNamesSaid(g.k, g.state, '去藥局買藥')).toEqual(['藥局'])
    expect(spotNamesSaid(g.k, g.state, undefined)).toEqual([])
  })
})

describe('0fp 2：normalizeMove 的店名與代號', () => {
  it('「fp_sweet F1」拆成 block 與 at；block 寫唯一一間店的名字換成那塊街區與標記；at 寫店名換成標記', () => {
    const g = world()
    expect(normalizeMove(g.k, { kind: 'move', block: 'fp_sweet F1' })).toEqual({ kind: 'move', block: 'fp_sweet', at: 'F1' })
    expect(normalizeMove(g.k, { kind: 'move', block: '糖罐' })).toEqual({ kind: 'move', block: 'fp_sweet', at: 'F1' })
    expect(normalizeMove(g.k, { kind: 'move', block: 'fp_sweet', at: '販賣機' })).toEqual({ kind: 'move', block: 'fp_sweet', at: 'F2' })
  })

  it('重名的店（兩間「藥局」）、代號後面多了空白、版面上真有的標記：照原樣', () => {
    const g = world()
    expect(normalizeMove(g.k, { kind: 'move', block: '藥局' })).toEqual({ kind: 'move', block: '藥局' })
    expect(normalizeMove(g.k, { kind: 'move', block: 'fp_sweet  F1' })).toEqual({ kind: 'move', block: 'fp_sweet  F1' })
    expect(normalizeMove(g.k, { kind: 'move', block: 'fp_sweet', at: 'E1' })).toEqual({ kind: 'move', block: 'fp_sweet', at: 'E1' })
    // 寫了 at 時 block 不當成店名
    expect(normalizeMove(g.k, { kind: 'move', block: '糖罐', at: 'F1' })).toEqual({ kind: 'move', block: '糖罐', at: 'F1' })
  })
})

describe('0fp 3：move 的 at 是一間店', () => {
  it('同一塊街區的店：玩家要的也算移動，那一行寫到店名；at 是站著的那一間整筆拿掉', () => {
    const g = world()
    const r = resolve(g, { kind: 'move', block: 'fp_sweet', at: 'F1' })
    expect(r.errors).toEqual([])
    expect(r.lines).toEqual(['前往：糖街的糖罐'])
    expect(r.changes.some((c) => c.op === 'location')).toBe(true)
    const here = world(undefined, ['fp_sweet', 'F2'])
    const same = resolve(here, { kind: 'move', block: 'fp_sweet', at: 'F2' })
    expect(same.errors).toEqual([])
    expect(same.lines).toEqual([])
    expect(same.changes).toEqual([])
  })

  it('沒開的店：AI 與玩家要的擋下，原因是店名加營業時間（不帶最後的句號）；內建的照做', () => {
    const g0 = world()
    const now = segmentOf(g0.state.time, g0.k.timeRules)
    const g = world({ time: SEGMENT_IDS.filter((s) => s !== now) })
    for (const source of ['ai', 'player'] as const) {
      const r = resolve(g, { kind: 'move', block: 'fp_sweet', at: 'F1' }, source)
      expect(r.errors, source).toHaveLength(1)
      expect(r.errors[0], source).toMatch(/糖罐現在沒有開。營業時間：[^。]+$/)
    }
    expect(resolve(g, { kind: 'move', block: 'fp_sweet', at: 'F1' }, 'builtin').errors).toEqual([])
  })

  it('內建的 move 寫到店的標記，那一行也寫到店名；寫出口的照舊只有街區名', () => {
    const g = world(undefined, ['tw_tower', 'E1'])
    expect(resolve(g, { kind: 'move', block: 'tw_market', at: 'F1' }, 'builtin').lines).toEqual(['前往：市場的商行的門面'])
    expect(resolve(g, { kind: 'move', block: 'tw_market', at: 'E2' }, 'builtin').lines).toEqual(['前往：市場'])
  })

  it('moveTarget：店的標記回店名、出口與沒寫 at 回街區名；版面上沒有的標記、不認得的街區回 undefined', () => {
    const g = world()
    expect(moveTarget(g.k, { block: 'fp_sweet', at: 'F1' })?.name).toBe('糖罐')
    expect(moveTarget(g.k, { block: 'fp_sweet', at: 'E1' })?.name).toBe('糖街')
    expect(moveTarget(g.k, { block: 'fp_sweet' })?.name).toBe('糖街')
    expect(moveTarget(g.k, { block: 'fp_sweet', at: 'F9' })).toBeUndefined()
    expect(moveTarget(g.k, { block: 'fp_nowhere' })).toBeUndefined()
  })
})
