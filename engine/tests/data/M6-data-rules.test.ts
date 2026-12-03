// 驗收測試：dev/work/M6-data-rules.md（cpp-data）。M6 的規則表與補充清單的資料（只轉寫，不改數值）。
// 出處見 data/index.ts 的 SOURCES_M6。每一張規則表逐格等於功能匯出的 DEFAULT_…（設計書與預設對不上的地方記在回報）。

import { describe, expect, it } from 'vitest'
import { Game } from '../../src'
import { allFeatures } from '../../src/features'
import { CORE_PACK, SOURCES_M6 } from '../../data'
import { DEFAULT_MECH_RULES } from '../../src/features/mech/model'
import { DEFAULT_STORY_RULES, DEFAULT_COUNTERS } from '../../src/features/quest/model'
import { DEFAULT_LATER_RULES } from '../../src/features/later/model'
import { DEFAULT_REEF, DEFAULT_WRECK } from '../../src/features/wreck/model'
import { DEFAULT_COLONY_RULES } from '../../src/features/colony/model'
import { DEFAULT_MARK_RULES } from '../../src/features/netcombat/model'
import { DEFAULT_AREA_RULES } from '../../src/features/sites/areas'

type Rec = Record<string, unknown>
const plain = <T>(v: T): unknown => JSON.parse(JSON.stringify(v))
const game = () => new Game({ features: allFeatures(), content: [CORE_PACK] })
const rawOf = (g: Game, kind: string, id = 'default'): Rec => {
  const { id: _id, ...rest } = g.k.content.get(kind, id) as Rec
  return rest
}

const SINGLE: Array<[string, unknown]> = [
  ['mech_rule', DEFAULT_MECH_RULES],
  ['story_rule', DEFAULT_STORY_RULES],
  ['later_rule', DEFAULT_LATER_RULES],
  ['reef_rule', DEFAULT_REEF],
  ['wreck_rule', DEFAULT_WRECK],
  ['colony_rule', DEFAULT_COLONY_RULES],
  ['mark_rule', DEFAULT_MARK_RULES],
  ['area_rule', DEFAULT_AREA_RULES],
]

describe('M6-data-rules：載入與引用', () => {
  it('整包資料載入沒有錯，引用都找得到', () => {
    expect(() => game()).not.toThrow()
    expect(game().k.content.checkRefs()).toEqual([])
  })

  it('每一種新的規則表都有出處', () => {
    for (const kind of Object.keys(SOURCES_M6)) expect(SOURCES_M6[kind].length, kind).toBeGreaterThan(0)
    for (const [kind] of SINGLE) expect(SOURCES_M6[kind], kind).toBeTruthy()
  })

  it.each(SINGLE)('%s 等於功能的預設', (kind, def) => {
    expect(rawOf(game(), kind)).toEqual(plain(def))
  })

  it('counter 每一筆等於預設', () => {
    const g = game()
    for (const c of DEFAULT_COUNTERS) {
      const { id, ...rest } = c as Rec & { id: string }
      expect(rawOf(g, 'counter', id), id).toEqual(plain(rest))
    }
  })
})
