// 0h8 探索的純讀補充：cameras 的 cells（監視器拍得到的每一格）、doorsView（整張圖頁每一扇門）、carryView（帶著的憑證與人）。
// 工單：dev/work/0ew-6-ui-dialogs.md（併做 0h8）。不變式 3078：畫面要的「這一區的格子」「每一扇門」「帶著的東西」都是引擎給的純讀，不改規則。

import { describe, expect, it } from 'vitest'
import type { ContentPack, SheetDef, SpecialMapEntry } from '../../src'
import { Sheet } from '../../src'
import * as explore from '../../src/features/explore'
import { TEST_COMBAT, makeGame } from '../../src/testkit'

type Pt = [number, number]

/** DATA 9.3 節那張小辦公室（M2-explore 用的同一份：(3,5) 多放一個保險箱 $）。 */
const OFFICE: SheetDef = {
  id: 'office', name: '二樓的辦公室', size: [9, 9],
  layout: ['####=E###', '#TOT#.OS#', '#.2.%G1.#', '#DC.#o.o#', '######+##', '#T&$#.GS#', 'E...%.O.#', '#X..#C.K#', '######E##'],
  zones: ['####bb###', '#ccc#bbb#', '#ccccbbb#', '#ccc#bbb#', '######a##', '#ddd#aaa#', 'dddddaaa#', '#ddd#aaa#', '######a##'],
  zone_names: { a: '接待區', b: '開放座位', c: '主管室', d: '茶水間與後門' },
  cells: [
    { id: 'E1', at: [5, 0], mark: 'E', kind: 'window', name: '二樓的窗' },
    { id: 'E2', at: [0, 6], mark: 'E', kind: 'back', name: '後門（茶水間旁的防火門）' },
    { id: 'E3', at: [6, 8], mark: 'E', kind: 'front', name: '正門' },
    { id: 'T1', at: [1, 1], mark: 'T', name: '牆上的保險櫃' }, { id: 'T2', at: [3, 1], mark: 'T', name: '主管室的辦公桌' }, { id: 'T3', at: [1, 5], mark: 'T', name: '茶水間後面的檔案間' },
    { id: 'D1', at: [1, 3], mark: 'D', name: '主管室的終端下方的網路孔' },
    { id: 'C1', at: [2, 3], mark: 'C', name: '主管室的控制面板' },
    { id: '$1', at: [3, 5], mark: '$', name: '檔案間的小保險箱' },
    { id: '&1', at: [2, 5], mark: '&', name: '檔案間（人質放在這裡）' },
    { id: 'C2', at: [5, 7], mark: 'C', name: '接待區的控制面板' },
    { id: 'K1', at: [7, 7], mark: 'K', name: '接待區的員工外套掛架' },
    { id: 'G1', at: [5, 2], mark: 'G', name: '主管室門口' }, { id: 'G2', at: [6, 5], mark: 'G', name: '接待櫃檯' },
    { id: 'X1', at: [1, 7], mark: 'X', name: '後門' },
    { id: 'S1', at: [7, 1], mark: 'S', name: '開放座位的監視器' }, { id: 'S2', at: [7, 5], mark: 'S', name: '接待區的監視器' },
  ],
  spots: [{ id: '!1', at: [6, 2], cover: 'dense' }, { id: '!2', at: [2, 2], cover: 'one_sided' }],
  controls: [
    { id: 'C1', at: [2, 3], zones: ['c', 'd'], node: 'cn_back_half', devices: ['light', 'safe_lock'] },
    { id: 'C2', at: [5, 7], zones: ['a', 'b'], node: 'cn_front_half', devices: ['door', 'camera'] },
  ],
  patrols: [{ guard: 'G2', route: ['a', 'b', 'a', 'd'] }],
}
const MAP = { id: 'map_0h8', kind: 'test_0h8', size: [9, 9], sheets: [OFFICE] } as unknown as SpecialMapEntry
const PACK: ContentPack = { id: 'explore_0h8', content: { special_map: [MAP] } }

function setup(ext: Record<string, unknown> = {}) {
  const t = makeGame({ features: [explore.exploreFeature, TEST_COMBAT], content: [PACK] })
  t.game.enterMap('map_0h8', { sheet: 'office', ext })
  return t.game
}

describe('0h8 探索的純讀：監視器拍得到的格子、整張圖頁的門、帶著的東西', () => {
  it('cameras 的 cells：那一區的每一格（牆不算）；兩支監視器各是自己的一區', () => {
    const g = setup()
    const cams = explore.cameras(g.k, g.state)
    const sheet = new Sheet(OFFICE)
    expect(cams.map((c) => c.id)).toEqual(['S1', 'S2'])
    for (const c of cams) {
      expect(c.cells.length).toBeGreaterThan(0)
      expect(c.cells).toContainEqual(c.at)
      for (const [x, y] of c.cells) { expect(sheet.zoneAt(x, y)).toBe(c.zone); expect(sheet.kindAt(x, y)).not.toBe('wall') }
    }
    const [s1, s2] = cams
    expect(s1!.zone).toBe('b')
    expect(s2!.zone).toBe('a')
    const key = (p: Pt) => `${p[0]},${p[1]}`
    const a = new Set(s1!.cells.map(key))
    expect(s2!.cells.some((p) => a.has(key(p)))).toBe(false)
  })

  it('doorsView：這一張圖頁上每一扇上鎖的門（列再行），每一扇和 doorView 同一份；不是門的格子不列', () => {
    const g = setup()
    const all = explore.doorsView(g.k, g.state)
    expect(all.map((d) => d.at)).toEqual([[4, 2], [4, 6]])
    for (const d of all) expect(d).toEqual(explore.doorView(g.k, g.state, d.at))
    expect(all.every((d) => d.locked)).toBe(true)
  })

  it('doorsView：開了的門照樣列（locked 是 false、opened 寫為什麼）', () => {
    const g = setup({ controlled: ['office:d'] })
    const all = explore.doorsView(g.k, g.state)
    expect(all).toHaveLength(2)
    expect(all.find((d) => d.at[1] === 6)).toMatchObject({ locked: false })
    expect(all.find((d) => d.at[1] === 6)!.opened).toBeTruthy()
    expect(all.find((d) => d.at[1] === 2)).toMatchObject({ locked: true, opened: null })
  })

  it('carryView：沒帶東西是兩個空陣列；拿了憑證與帶走的人之後列名字（標記的名字）', () => {
    const g = setup()
    expect(explore.carryView(g.k, g.state)).toEqual({ keys: [], people: [] })
    const h = setup({ keys: ['K1'], carry: ['&1'] })
    expect(explore.carryView(h.k, h.state)).toEqual({
      keys: [{ id: 'K1', name: '接待區的員工外套掛架' }],
      people: [{ id: '&1', name: '檔案間（人質放在這裡）' }],
    })
  })

  it('carryView、doorsView：不在格子地圖上是空的', () => {
    const t = makeGame({ features: [explore.exploreFeature, TEST_COMBAT], content: [PACK] })
    expect(explore.carryView(t.game.k, t.game.state)).toEqual({ keys: [], people: [] })
    expect(explore.doorsView(t.game.k, t.game.state)).toEqual([])
  })
})
