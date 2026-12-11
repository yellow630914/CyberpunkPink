// 0dt 區域地圖與城市地圖、0du 設施圖示（dev/work/0dt-0du-maps.md）：畫面整理的純函式、正式包 47 種設施都有圖示、元件的結構。
// 位置、連接、路線是引擎的（engine/tests/features/0dt-region-network.test.ts）；這裡只驗畫面整理與對照表。
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { RegionView } from '@engine/src/features/world'
import type { NetLine, RouteLeg } from '@engine/src/features/transit'
import { FORMAL_BASE } from '../../src/data/formal'
import RegionMap from '../../src/components/RegionMap.vue'
import cityDialogSrc from '../../src/dialogs/CityDialog.vue?raw'
import { FACILITY_ICON, facilityIcon } from '../../src/lib/facilityIcon'
import { facilityIcons } from '../../src/lib/worldView'
import { exitsOfNode, lineColors, lineFacts, legText, nodeIcon, regionLayout, wrapName } from '../../src/lib/mapView'

const sprite = readFileSync(new URL('../../public/icons-sprite.svg', import.meta.url), 'utf8')
const hasSymbol = (id: string): boolean => sprite.includes(`id="${id}"`)

describe('0du 設施圖示', () => {
  const types = (FORMAL_BASE.content as Record<string, Array<{ id: string }>>).facility_type!.map((t) => t.id)
  it('正式包的每一種設施種類都有圖示，而且圖示在 sprite 裡', () => {
    expect(types.length).toBeGreaterThanOrEqual(46)
    for (const t of types) { const id = facilityIcon(t); expect(id, t).toBeTruthy(); expect(hasSymbol(id!), `${t} → ${id}`).toBe(true) }
  })
  it('對照表指的圖示全都存在；個別設施的 icon 蓋過種類；沒有種類也沒有 icon 不畫', () => {
    for (const [t, id] of Object.entries(FACILITY_ICON)) expect(hasSymbol(id), t).toBe(true)
    expect(facilityIcon('clinic')).toBe('ic-fac_clinic')
    expect(facilityIcon('clinic', 'ic-fac_bar')).toBe('ic-fac_bar')
    expect(facilityIcon('nope')).toBeUndefined()
    expect(facilityIcon(undefined)).toBeUndefined()
  })
  it('facilityIcons（格子地圖用）：種類的圖示加上自己寫的 icon；正式包的交通站點自己寫了線種的圖示', () => {
    expect(facilityIcons({ facilities: { F1: { type: 'gas_garage' }, F2: { type: 'clinic', icon: 'ic-fac_bar' }, F3: { type: 'unknown_type' } } })).toEqual({ F1: 'ic-fac_gas', F2: 'ic-fac_bar' })
    const blocks = (FORMAL_BASE.content as Record<string, Array<{ facilities?: Record<string, { type: string; icon?: string }> }>>).block!
    const stops = blocks.flatMap((b) => Object.values(b.facilities ?? {})).filter((f) => f.type === 'transit_stop')
    expect(stops.length).toBeGreaterThan(0)
    // 線上的站（21 個）寫線種的圖示；不在任何線上的招呼站（計程車、通勤巴士）沒寫，畫種類的通用車站圖示
    const lineStops = stops.filter((f) => f.icon)
    expect(lineStops.length).toBeGreaterThanOrEqual(21)
    expect(lineStops.every((f) => f.icon === 'ic-fac_metro' || f.icon === 'ic-fac_bus' || f.icon === 'ic-fac_ferry')).toBe(true)
    expect(stops.every((f) => facilityIcon('transit_stop', f.icon))).toBe(true)
  })
})

const node = (o: Partial<RegionView['nodes'][number]> & { id: string; x: number; y: number }): RegionView['nodes'][number] =>
  ({ name: o.id, kind: 'block', uncertain: false, visited: true, here: false, size: [13, 9], stations: [], facilities: [], sites: 0, areas: 0, ...o })
const view = (): RegionView => ({
  district: { id: 'd', name: '區' }, districts: [{ id: 'd', name: '區', here: true }, { id: 'e', name: '別區', here: false }],
  nodes: [node({ id: 'a', x: 0, y: 0, here: true }), node({ id: 'b', x: 1, y: 0, stations: [{ marker: 'F1', name: '站', kinds: ['地鐵'] }], sites: 1 }), node({ id: 'c', x: 1, y: 1, kind: 'bridge', name: '豎井（甲 ↔ 乙）', visited: false, uncertain: true })],
  edges: [
    { a: 'a', b: 'b', aMarker: 'E1', bMarker: 'E2', dir: 'E', vertical: false, closed: null },
    { a: 'b', b: 'c', aMarker: 'E3', bMarker: 'E1', dir: 'S', vertical: false, closed: null },
  ],
  outs: [{ from: 'a', fromName: 'a', marker: 'E4', dir: 'W', to: 'x', toName: 'x', toDistrict: 'e', toDistrictName: '別區', closed: null }],
  cols: 2, rows: 2, here: 'a',
})

describe('0dt 區域地圖的畫面整理', () => {
  it('wrapName：短名一行，長名最多兩行', () => {
    expect(wrapName('天井市場')).toEqual(['天井市場'])
    expect(wrapName('四十二番街中城南')).toHaveLength(2)
    expect(wrapName('一二三四五六七八九十十一十二').every((l) => [...l].length <= 6)).toBe(true)
  })
  it('regionLayout：座標照格子、連線從圓邊到圓邊、橋接區的名字只取括號前、通往別區的出口在圓的斜上角', () => {
    const l = regionLayout(view())
    const a = l.nodes.find((n) => n.id === 'a')!
    const b = l.nodes.find((n) => n.id === 'b')!
    expect(b.cx - a.cx).toBeGreaterThan(0)
    expect(b.cy).toBe(a.cy)
    expect(l.edges[0]!.x1).toBeGreaterThan(a.cx)
    expect(l.edges[0]!.x2).toBeLessThan(b.cx)
    expect(l.nodes.find((n) => n.id === 'c')!.label).toEqual(['豎井'])
    expect(b.badge).toBe('◆1')
    // 0ih：出口從圓的斜角伸出去，右上被隔壁圓的◆數字佔了就改左上（不壓到別的字）；不論哪一邊都在圓的外面、圓的上方
    expect(Math.abs(l.outs[0]!.x - a.cx)).toBeGreaterThan(a.r * 0.5)
    expect(l.outs[0]!.y).toBeLessThan(a.cy)
    expect(l.width).toBeGreaterThan(0)
  })
  it('nodeIcon：有車站畫線種的圖示，沒有車站畫最多的設施（地標不算）；沒去過（沒有設施）是 null', () => {
    expect(nodeIcon({ stations: [{ marker: 'F1', name: '站', kinds: ['渡輪'] }], facilities: [] })).toBe('ic-fac_ferry')
    expect(nodeIcon({ stations: [], facilities: [{ marker: 'F1', name: 'a', type: 'landmark', typeName: '' }, { marker: 'F2', name: 'b', type: 'clinic', typeName: '' }, { marker: 'F3', name: 'c', type: 'clinic', typeName: '' }, { marker: 'F4', name: 'd', type: 'hotel', typeName: '' }] })).toBe('ic-fac_clinic')
    expect(nodeIcon({ stations: [], facilities: [] })).toBeNull()
  })
  it('exitsOfNode：跟隔壁怎麼接（方向反過來看）與通往別區', () => {
    const v = view()
    expect(exitsOfNode(v, 'b').map((x) => [x.toName, x.how])).toEqual([['a', '西邊'], ['豎井（甲 ↔ 乙）', '南邊']])
    expect(exitsOfNode(v, 'a').map((x) => x.how)).toContain('西邊・通往別區')
  })
  it('RegionMap 畫出每一塊、每條連線、切換條、通往別區的箭頭；你在的塊與沒去過的塊有各自的標記', async () => {
    const out = await renderToString(createSSRApp(RegionMap, { view: view(), pickedBlock: 'b' }))
    expect((out.match(/data-node/g) ?? []).length).toBe(3)
    expect((out.match(/data-edge/g) ?? []).length).toBe(2)
    expect((out.match(/data-district[ =]/g) ?? []).length).toBe(2)
    expect(out).toContain('data-out')
    expect(out).toContain('你')
    expect(out).toContain('ic-fac_metro')
  })
})

const line = (o: Partial<NetLine> & { id: string; kind: NetLine['kind'] }): NetLine =>
  ({ name: o.id, kindName: '地鐵', open: true, reason: null, minutes_per_stop: 5, wait: [2, 6], fare: { base: 2, per_stop: 1 }, pay: ['cred', 'cash'], scan: 0, nightStop: false, loop: false, stops: [], ...o })

describe('0dt 城市頁的畫面整理', () => {
  it('lineColors：同種的第二條線換下一個顏色；各種線的顏色用代幣不寫色碼', () => {
    const c = lineColors([line({ id: 'r', kind: 'metro' }), line({ id: 's', kind: 'metro' }), line({ id: 'l', kind: 'light_rail' }), line({ id: 'b', kind: 'bus' }), line({ id: 'f', kind: 'ferry' })])
    expect(c.r).toBe('var(--ln-red)')
    expect(c.s).toBe('var(--ln-sakura)')
    expect(Object.values(c).every((x) => x.startsWith('var(--'))).toBe(true)
  })
  it('lineFacts：數字照引擎給的；停駛、環線、掃橋才有標籤', () => {
    expect(lineFacts(line({ id: 'r', kind: 'metro' }))).toEqual(['每站 5 分', '等車 2～6 分', '車資 2＋每站 1', '收帳戶、現金'])
    expect(lineFacts(line({ id: 'r', kind: 'metro', scan: 2, nightStop: true, loop: true, pay: ['cash'] }))).toEqual(['每站 5 分', '等車 2～6 分', '車資 2＋每站 1', '收現金', '進站掃橋 2 級', '深夜停駛', '環線'])
  })
  it('legText：搭車、換車（同一塊街區同名的站）、走路', () => {
    const ride: RouteLeg = { kind: 'ride', line: 'r', lineName: '紅線', lineKind: 'metro', from: 'a', fromName: 'A', to: 'b', toName: 'B', stops: 2, minutes: 14.5, fare: 4, wait: 4 }
    expect(legText(ride)).toBe('搭紅線：A → B（2 站・約 15 分，含等車・C$4）')
    expect(legText({ kind: 'walk', from: 'a', fromName: 'X', to: 'b', toName: 'X', blocks: 0, minutes: 4 })).toBe('在X換車（走到另一個月台・約 4 分）')
    expect(legText({ kind: 'walk', from: 'a', fromName: 'X', to: 'b', toName: 'Y', blocks: 1, minutes: 8 })).toBe('走路：X → Y（1 個街區・約 8 分）')
  })
  it('城市地圖對話框：兩頁（區域、城市）；區域頁用 RegionMap，store 還沒接引擎的 regionView 時退回舊的清單', () => {
    expect(cityDialogSrc).toContain("{ id: 'region', label: '區域' }")
    expect(cityDialogSrc).toContain("{ id: 'city', label: '城市' }")
    expect(cityDialogSrc).toMatch(/<div v-if="region"[^]*?<RegionMap /)
    expect(cityDialogSrc).toContain('<CityMap v-else')
  })
})
