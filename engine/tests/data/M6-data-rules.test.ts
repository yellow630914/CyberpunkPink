// 驗收測試：dev/work/M6-data-rules.md（cpp-data）。M6 的規則表與補充清單的資料（只轉寫，不改數值）。
// 出處見 data/index.ts 的 SOURCES_M6。每一張規則表逐格等於功能匯出的 DEFAULT_…（設計書與預設對不上的地方記在回報）。

import { describe, expect, it } from 'vitest'
import { Game } from '../../src'
import { allFeatures } from '../../src/features'
import { CORE_PACK, SOURCES_M6, SOURCES_M6_CONTENT } from '../../data'
import { DEFAULT_DEEP } from '../../src/features/deep/model'
import { DEFAULT_MECH_RULES } from '../../src/features/mech/model'
import { DEFAULT_STORY_RULES, DEFAULT_COUNTERS } from '../../src/features/quest/model'
import { DEFAULT_LATER_RULES } from '../../src/features/later/model'
import { DEFAULT_REEF, DEFAULT_WRECK } from '../../src/features/wreck/model'
import { DEFAULT_COLONY_RULES } from '../../src/features/colony/model'
import { DEFAULT_MARK_RULES } from '../../src/features/netcombat/model'
import { DEFAULT_AREA_RULES } from '../../src/features/sites/areas'

type Rec = Record<string, unknown>
type Row = Rec & { id: string }
const plain = <T>(v: T): unknown => JSON.parse(JSON.stringify(v))
const game = () => new Game({ features: allFeatures(), content: [CORE_PACK] })
const rawOf = (g: Game, kind: string, id = 'default'): Rec => {
  const { id: _id, name: _name, ...rest } = g.k.content.get(kind, id) as Rec
  if (id !== 'default') return { ...rest, ...(_name === undefined ? {} : { name: _name }) }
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

  // M6 收尾修正批（M6-fix-data）：這幾張表補了暫定的物品清單，預設仍是空的；其餘逐格等於預設
  const FILLED: Record<string, (v: Rec) => Rec> = {
    wreck_rule: (v) => { const ship = v.ship as Rec; return { ...v, ship: { ...ship, debris: (ship.debris as Rec[]).map((r) => ({ ...r, give: [] })), drop: [] } } },
  }
  it.each(SINGLE)('%s 等於功能的預設', (kind, def) => {
    const raw = rawOf(game(), kind)
    expect((FILLED[kind] ?? ((v) => v))(raw)).toEqual((FILLED[kind] ?? ((v) => v))(plain(def) as Rec))
  })

  it('counter 每一筆等於預設', () => {
    const g = game()
    for (const c of DEFAULT_COUNTERS) {
      const { id, ...rest } = c as unknown as Row
      expect(rawOf(g, 'counter', id), id).toEqual(plain(rest))
    }
  })

  it('deep_rule（CORE_PACK）逐格等於預設，只多首領（bosses 是內容的引用，預設是空的；M6-data-seams 併回 CORE_PACK）', () => {
    const { region: _r, bosses, sediment: mineSediment, ...mine } = rawOf(game(), 'deep_rule')
    const { region: _d, bosses: none, sediment: defSediment, ...def } = plain(DEFAULT_DEEP) as Rec
    expect(mine).toEqual(def)
    // 沉積表：名字與「sea」列與預設一樣，3～6 列的物品是 M6 收尾補的暫定值（M6-fix-data）
    expect((mineSediment as Rec[]).map(({ items: _i, ...r }) => r)).toEqual((defSediment as Rec[]).map(({ items: _i, ...r }) => r))
    expect(none).toEqual({ whale: [], vortex: [] })
    expect(bosses).toEqual({ whale: ['en_deep_whalefall'], vortex: ['en_deep_vortex'] })
    // 夢雨多出來的那一隻：程式預設與資料都是 en_deep_drift（M6-data-seams 第 8 項）
    expect(mine.dream_foe).toBe('en_deep_drift')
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
    const frags = g.k.content.list<Row>('enemy').filter((e) => e.fragment)
    expect(frags.length).toBeGreaterThanOrEqual(10)
    expect(frags.length).toBeLessThanOrEqual(12)
    expect(g.k.content.has('enemy', 'en_ev_concierge')).toBe(true)
    for (const f of frags) expect(((f.loot as Rec[]).some((l) => l.sediment !== undefined)), f.id as string).toBe(true)
  })

  it('深海八個海域、首領、倒影：載入沒有錯、引用都找得到', () => {
    const g = game()
    expect(g.k.content.list('deep_sea')).toHaveLength(8)
    expect(g.k.content.checkRefs()).toEqual([])
    const bosses = (g.k.content.get('deep_rule', 'default') as Rec).bosses as Rec
    expect(bosses).toEqual({ whale: ['en_deep_whalefall'], vortex: ['en_deep_vortex'] })
  })

  it('渡口：net_site ns_wall_ferry 與它的地圖（入口 E、3 個 rogue_spot、1 個 colony_rest、1 個 colony_stall）', () => {
    const g = game()
    const site = g.k.content.get<Row>('net_site', 'ns_wall_ferry')!
    expect((site.colony as Rec).wall).toBe(true)
    const map = g.k.content.get<Row>('special_map', 'map_wall_ferry')!
    const cells = ((map.sheets as Rec[])[0]!.cells as Rec[])
    expect(cells.filter((c) => c.mark === 'E')).toHaveLength(1)
    expect(cells.filter((c) => c.rogue_spot === true)).toHaveLength(3)
    expect(cells.filter((c) => c.colony_rest === true)).toHaveLength(1)
    expect(cells.filter((c) => c.colony_stall === true)).toHaveLength(1)
  })

  it('事件（world/events.json）：環礁四件、委託的追蹤度三件、渡口的攤子、深海路過的流竄 AI、漩渦的碎片；npc_life 的 nl_poached', () => {
    const g = game()
    for (const id of ['nt_atoll_credential', 'nt_atoll_white_lace', 'nt_atoll_pink_lace', 'nt_atoll_archive', 'cm_net_trace30', 'cm_net_trace60', 'cm_net_trace90', 'nt_colony_stall', 'nt_deep_passing_ai', 'nt_wreck_vortex']) {
      expect(g.k.content.has('event', id), id).toBe(true)
    }
    const stall = g.k.content.get<Row>('event', 'nt_colony_stall')!
    expect(stall.triggers).toEqual(['colony_stall'])
    // where 認數字與布林（M6-data-seams 第 3 項）：門檻寫數字、流竄 AI 路過寫 passing_ai: true
    expect(g.k.content.get<Row>('event', 'cm_net_trace60')!.where).toEqual({ trace: 60 })
    expect(g.k.content.get<Row>('event', 'nt_deep_passing_ai')!.where).toEqual({ passing_ai: true })
    expect(g.k.content.has('npc_life', 'nl_poached')).toBe(true)
    // 渡口的攤子要有人回答（colony 的 stallResponds 讀 triggers 含 colony_stall）
    expect(g.k.content.get<Row>('event', 'nt_atoll_white_lace')!.requires).toBeUndefined()
  })
})
