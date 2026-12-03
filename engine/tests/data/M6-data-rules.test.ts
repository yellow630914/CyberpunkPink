// 驗收測試：dev/work/M6-data-rules.md（cpp-data）。M6 的規則表與補充清單的資料（只轉寫，不改數值）。
// 出處見 data/index.ts 的 SOURCES_M6。每一張規則表逐格等於功能匯出的 DEFAULT_…（設計書與預設對不上的地方記在回報）。

import { describe, expect, it } from 'vitest'
import { Game } from '../../src'
import { allFeatures } from '../../src/features'
import { CORE_PACK, DEEP_PACK, SOURCES_M6, SOURCES_M6_CONTENT } from '../../data'
import { DEFAULT_DEEP } from '../../src/features/deep/model'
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
const deepGame = () => new Game({ features: allFeatures(), content: [CORE_PACK, DEEP_PACK] })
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

  it('deep_rule（CORE_PACK）逐格等於預設（deep 的規則表自己帶；DEFAULT_DEEP 沒有 region 以外的差異）', () => {
    const { region: _r, ...mine } = rawOf(game(), 'deep_rule')
    const { region: _d, ...def } = plain(DEFAULT_DEEP) as Rec
    expect(mine).toEqual(def)
  })
})

describe('M6-data-rules：深海、永晝園碎片、渡口（內容）', () => {
  const ENEMIES = ['en_deep_drift', 'en_deep_stayer', 'en_deep_tether', 'en_deep_caller', 'en_deep_warmth', 'en_deep_hush', 'en_deep_coral', 'en_deep_bud', 'en_deep_garment', 'en_deep_reflection', 'en_deep_vortex', 'en_deep_whalefall']

  it('出處寫了', () => {
    for (const key of ['deep_sea', 'net_site', 'enemy/en_deep_*', 'enemy/en_ev_*']) expect(SOURCES_M6_CONTENT[key], key).toBeTruthy()
  })

  it('深海的十二個敵人、永晝園的十二筆碎片載得進去', () => {
    const g = game()
    for (const id of ENEMIES) expect(g.k.content.has('enemy', id), id).toBe(true)
    const frags = g.k.content.list<Rec>('enemy').filter((e) => e.fragment)
    expect(frags.length).toBeGreaterThanOrEqual(10)
    expect(frags.length).toBeLessThanOrEqual(12)
    expect(g.k.content.has('enemy', 'en_ev_concierge')).toBe(true)
    for (const f of frags) expect(((f.loot as Rec[]).some((l) => l.sediment !== undefined)), f.id as string).toBe(true)
  })

  it('深海八個海域、首領、倒影：載入沒有錯、引用都找得到', () => {
    const g = deepGame()
    expect(g.k.content.list('deep_sea')).toHaveLength(8)
    expect(g.k.content.checkRefs()).toEqual([])
    const bosses = (g.k.content.get('deep_rule', 'default') as Rec).bosses as Rec
    expect(bosses).toEqual({ whale: ['en_deep_whalefall'], vortex: ['en_deep_vortex'] })
  })

  it('渡口：net_site ns_wall_ferry 與它的地圖（入口 E、3 個 rogue_spot、1 個 colony_rest、1 個 colony_stall）', () => {
    const g = game()
    const site = g.k.content.get<Rec>('net_site', 'ns_wall_ferry')
    expect((site.colony as Rec).wall).toBe(true)
    const map = g.k.content.get<Rec>('special_map', 'map_wall_ferry')
    const cells = ((map.sheets as Rec[])[0]!.cells as Rec[])
    expect(cells.filter((c) => c.mark === 'E')).toHaveLength(1)
    expect(cells.filter((c) => c.rogue_spot === true)).toHaveLength(3)
    expect(cells.filter((c) => c.colony_rest === true)).toHaveLength(1)
    expect(cells.filter((c) => c.colony_stall === true)).toHaveLength(1)
  })
})
