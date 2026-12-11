// 0dt（不變式 3137、3138）：區域地圖（regionView）與路網（networkView、routeBetween）。用正式世界包（engine/packs/base/pack.json），AI 關閉。
// 驗：八個現實區都排得出來、沒有兩塊疊在同一格、位置不確定的塊數、連接與通往別區的出口、去過才列設施、路網與路線。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { networkView, routeBetween } from '../../src/features/transit'
import { markerSide, regionView, worldFeature } from '../../src/features/world'
import { makeGame } from '../../src/testkit'

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Array<Record<string, unknown>>> }
const game = (): Game => new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)

describe('markerSide', () => {
  it('貼著哪一邊就是那一邊；在中間是 null；沒有資料是 null', () => {
    expect(markerSide([13, 9], [0, 4])).toBe('W')
    expect(markerSide([13, 9], [12, 4])).toBe('E')
    expect(markerSide([13, 9], [6, 0])).toBe('N')
    expect(markerSide([13, 9], [6, 8])).toBe('S')
    expect(markerSide([13, 9], [6, 4])).toBeNull()
    expect(markerSide(null, [0, 0])).toBeNull()
  })
})

describe('regionView（正式包）', () => {
  const g = game()
  const reals = FORMAL.content.district!.filter((d) => d.net !== true).map((d) => d.id as string)

  it('每一個現實的區都排得出來：每一塊街區都有位置、沒有兩塊疊在一起、位置不確定的塊數要少', () => {
    for (const id of reals) {
      const v = regionView(g.k as never, g.state, id)!
      expect(v, id).not.toBeNull()
      const d = FORMAL.content.district!.find((x) => x.id === id)!
      expect(v.nodes.map((n) => n.id).sort(), id).toEqual([...(d.blocks as string[])].sort())
      const cells = new Set(v.nodes.map((n) => `${n.x},${n.y}`))
      expect(cells.size, `${id} 疊在一起`).toBe(v.nodes.length)
      expect(v.nodes.every((n) => n.x >= 0 && n.y >= 0 && n.x < v.cols && n.y < v.rows)).toBe(true)
      // 出口貼邊、對面相反的八個區，應該一塊都不用退而求其次
      expect(v.nodes.filter((n) => n.uncertain).map((n) => n.name), `${id} 位置不確定`).toEqual([])
    }
  })

  it('相鄰的街區真的排在隔壁：有方向的連接，b 在 a 的那一邊', () => {
    const D = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] } as const
    for (const id of reals) {
      const v = regionView(g.k as never, g.state, id)!
      const at = new Map(v.nodes.map((n) => [n.id, n]))
      for (const e of v.edges) {
        if (!e.dir) continue
        const a = at.get(e.a)!, b = at.get(e.b)!
        expect([b.x - a.x, b.y - a.y], `${id} ${e.a}→${e.b}`).toEqual(D[e.dir])
      }
    }
  })

  it('通往別區的出口列在 outs（對面的區名跟著）；沒有這一區回 null；不寫區是現在站的那一區', () => {
    const hive = regionView(g.k as never, g.state, 'hive')!
    expect(hive.outs.length).toBeGreaterThan(0)
    expect(hive.outs.every((o) => o.toDistrict !== 'hive' && o.toDistrictName !== '')).toBe(true)
    expect(regionView(g.k as never, g.state, 'nowhere')).toBeNull()
    expect(regionView(g.k as never, g.state)).not.toBeNull()
    expect(hive.districts.map((d) => d.id)).not.toContain('inner_sea')
  })

  it('沒去過的街區不列設施與要地入口；車站所有人都看得到', () => {
    const v = regionView(g.k as never, g.state, 'hive')!
    const far = v.nodes.find((n) => !n.visited)!
    expect(far.facilities).toEqual([])
    expect(far.sites + far.areas).toBe(0)
    const atrium = v.nodes.find((n) => n.id === 'b_hive_atrium')!
    expect(atrium.stations.map((s) => s.name)).toContain('蜂巢天井')
  })

  it('壞資料不丟例外、也不拒收：兩個出口搶同一邊，仍排得出來、不疊、並標位置不確定', () => {
    // 九乘五的街：row2、row3 的最左或最右格是 E（出口）；!1、!2 是遭遇點
    const sheet = (cells: Array<[string, number, number]>) => {
      const rows = ['#########', '#.1...2.#', '.........', '.........', '#########'].map((r) => r.split(''))
      for (const [, x, y] of cells) rows[y]![x] = 'E'
      return { id: 's', name: 's', size: [9, 5], layout: rows.map((r) => r.join('')), cells: cells.map(([id, x, y]) => ({ id, at: [x, y], mark: 'E', name: id })), spots: [{ id: '!1', at: [2, 1], cover: 'sparse' }, { id: '!2', at: [6, 1], cover: 'dense' }] }
    }
    const maps = [
      { id: 'm_a', kind: 'street', size: [9, 5], sheets: [sheet([['E1', 0, 2], ['E2', 0, 3]])] },
      { id: 'm_b', kind: 'street', size: [9, 5], sheets: [sheet([['E1', 8, 2]])] },
      { id: 'm_c', kind: 'street', size: [9, 5], sheets: [sheet([['E1', 8, 3]])] },
    ]
    const blocks = [
      { id: 'b_a', district: 'd', name: 'A', kind: 'block', map: 'm_a', exits: { E1: { to: 'b_b', arrive: 'E1' }, E2: { to: 'b_c', arrive: 'E1' } }, facilities: {} },
      { id: 'b_b', district: 'd', name: 'B', kind: 'block', map: 'm_b', exits: { E1: { to: 'b_a', arrive: 'E1' } }, facilities: {} },
      { id: 'b_c', district: 'd', name: 'C', kind: 'block', map: 'm_c', exits: { E1: { to: 'b_a', arrive: 'E2' } }, facilities: {} },
      { id: 'b_far', district: 'd', name: '孤島', kind: 'block', map: 'm_b', exits: {}, facilities: {} },
    ]
    const content = { special_map: maps, block: blocks, district: [{ id: 'd', name: '區', grade: 1, blocks: blocks.map((x) => x.id) }] }
    const { game: g2 } = makeGame({ scenario: 'emptyRoom', features: [worldFeature], content: [{ id: 't', content: content as never }] })
    const v = regionView(g2.k as never, g2.state, 'd')!
    expect(v.nodes).toHaveLength(4)
    expect(new Set(v.nodes.map((n) => `${n.x},${n.y}`)).size).toBe(4)
    const by = Object.fromEntries(v.nodes.map((n) => [n.id, n]))
    expect(by.b_b!.uncertain).toBe(false)
    expect(by.b_c!.uncertain).toBe(true)
    expect(by.b_far!.uncertain).toBe(true)
    expect(v.edges.filter((e) => e.dir === 'W')).toHaveLength(2)
  })
})

describe('networkView 與 routeBetween（正式包）', () => {
  const g = game()
  const net = networkView(g.k as never, g.state)

  it('每條線有每一站的累計分鐘、環線與深夜停駛的標記、轉乘站標出別條線', () => {
    expect(net.lines.length).toBeGreaterThanOrEqual(5)
    for (const l of net.lines) {
      expect(l.stops[0]!.minutes).toBe(0)
      expect(l.stops.at(-1)!.minutes).toBe((l.stops.length - 1) * l.minutes_per_stop)
    }
    const red = net.lines.find((l) => l.id === 'tl_metro_red')!
    expect(red.kindName).toBe('地鐵')
    expect(red.stops.find((s) => s.id === 'crown_central')!.transfers.length).toBeGreaterThan(0)
    expect(net.walks.length).toBeGreaterThan(0)
  })

  it('查路線：同一條線直達、換線、步行；同站與不存在的站回原因', () => {
    const key = (line: string, stop: string): string => {
      const l = net.lines.find((x) => x.id === line)!
      return l.stops.find((s) => s.id === stop)!.key
    }
    const direct = routeBetween(g.k as never, g.state, key('tl_metro_red', 'crown_central'), key('tl_metro_red', 'hive_atrium'))
    expect(direct.plan!.legs.length).toBe(1)
    expect(direct.plan!.legs[0]).toMatchObject({ kind: 'ride', line: 'tl_metro_red', stops: 4 })
    expect(direct.plan!.fare).toBe(2 + 4)
    expect(routeBetween(g.k as never, g.state, key('tl_metro_red', 'crown_central'), key('tl_metro_red', 'crown_central')).plan).toBeNull()
    expect(routeBetween(g.k as never, g.state, 'x', 'y').reason).toBe('沒有這一站。')
    // 任兩個站之間，能走得通的都要給得出路線（不丟例外）
    let found = 0
    for (const a of net.stations) for (const b of net.stations) if (a.key !== b.key && routeBetween(g.k as never, g.state, a.key, b.key).plan) found++
    expect(found).toBeGreaterThan(net.stations.length)
  })
})
