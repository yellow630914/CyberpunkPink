// 白箱 S5b：區域地圖、城市路網、要地與任務區域的畫面整理（ui/src/lib/mapView.ts、siteView.ts）。只加測試、不改程式。
// 規格：UI 3.1、3.2、4 節；SITES 11 節。報告：dev/reports/whitebox/S5b.md。
import { describe, expect, it } from 'vitest'
import * as M from '../../src/lib/mapView'
import * as S from '../../src/lib/siteView'
import type { GridView } from '@engine/src'

const c = (o: unknown): never => o as never

describe('區域地圖與路網（UI 4 節；0dt、0ih）', () => {
  it('名字折行：剛好五字一行、六字兩行、很長的補刪節號、表情符號不切壞', () => {
    expect(['', '一二三四五', '一二三四五六', '一二三四五六七八九十', '一二三四五六七八九十甲乙'].map((x) => M.wrapName(x))).toEqual([[''], ['一二三四五'], ['一二三', '四五六'], ['一二三四五', '六七八九十'], ['一二三四五', '六七八九…']])
    expect(M.wrapName('😀😀😀😀😀😀')).toEqual(['😀😀😀', '😀😀😀'])
  })
  it('圓點的圖示：車站優先、線種認不得用車站、設施取最多的、地標不算、都沒有是 null', () => {
    const s = (...kinds: string[]) => M.nodeIcon(c({ stations: [{ kinds }], facilities: [] }))
    expect(new Set([s('渡輪'), s('巴士'), s('地鐵'), s('輕軌')]).size).toBe(3); expect(s('zz')).toBeTruthy()
    const f = (...types: string[]) => M.nodeIcon(c({ stations: [], facilities: types.map((type) => ({ type })) }))
    expect([f(), f('landmark')]).toEqual([null, null]); expect(f('bar', 'clinic', 'clinic')).toBe(f('clinic'))
  })
  const node = (id: string, x: number, y: number, o: object = {}) => ({ id, name: id, x, y, kind: 'block', stations: [], facilities: [], sites: 0, ...o })
  it('座標：空的區域、單一街區、連到不在圖上的略過、同一區只畫一個出口、出口字不壓在圓上', () => {
    const empty = M.regionLayout(c({ cols: 0, rows: 0, nodes: [], edges: [], outs: [] }))
    expect([empty.width, empty.height]).toEqual([M.PAD * 2 + M.CELL, M.PAD * 2 + M.CELL])
    const out = (from: string, toDistrict: string) => ({ from, to: 'z', toName: 'z', toDistrict, toDistrictName: '很長很長的區名字', dir: 'N' })
    const r = M.regionLayout(c({ cols: 2, rows: 1, nodes: [node('a', 0, 0), node('b', 1, 0, { kind: 'bridge', name: '橋（北）' })], edges: [{ a: 'a', b: 'b', dir: 'E', vertical: false, closed: null }, { a: 'a', b: 'x', dir: null }], outs: [out('a', 'd1'), out('a', 'd1'), out('a', 'd2'), out('b', 'd1'), out('x', 'd1')] }))
    expect([r.edges.length, r.outs.length, r.nodes[1]!.label]).toEqual([1, 3, ['橋']])
    for (const o of r.outs) {
      const w = M.outTextWidth(o.label); const x1 = o.anchor === 'start' ? o.tx : o.tx - w
      expect(x1).toBeGreaterThanOrEqual(0); expect(x1 + w).toBeLessThanOrEqual(r.width); expect(o.ty).toBeGreaterThan(0); expect(o.ty).toBeLessThan(r.height)
    }
  })
  it('出口列：反方向、上下層、沒方向、通往別區；線的顏色循環；線別標籤', () => {
    const v = c({ nodes: [node('a', 0, 0), node('b', 0, 0)], edges: [['a', 'b', 'N', false], ['b', 'a', 'N', false], ['b', 'a', 'S', false], ['b', 'a', 'E', false], ['b', 'a', 'W', false], ['a', 'q', null, true], ['a', 'b', null, false], ['b', 'q', 'N', false]].map(([a, b, dir, vertical]) => ({ a, b, dir, vertical, closed: null })), outs: [{ from: 'a', to: 'z', toName: 'Z', toDistrict: 'd', toDistrictName: 'D', dir: null }, { from: 'a', to: 'z', toName: 'Z', toDistrict: 'd', toDistrictName: 'D', dir: 'W' }] })
    expect(M.exitsOfNode(v, 'a').map((x) => x.how)).toEqual(['北邊', '南邊', '北邊', '西邊', '東邊', '上下層', '出口', '通往D', '西邊・通往D']); expect(M.exitsOfNode(v, 'a')[5]!.toName).toBe('q')
    expect(M.lineColors(c([{ id: '1', kind: 'metro' }, { id: '2', kind: 'metro' }, { id: '3', kind: 'metro' }, { id: '4', kind: 'zz' }]))).toEqual({ 1: 'var(--ln-red)', 2: 'var(--ln-sakura)', 3: 'var(--ln-red)', 4: 'var(--ink-2)' })
    const l = (o: object) => M.lineFacts(c({ minutes_per_stop: 3, wait: [2, 5], fare: { base: 1, per_stop: 1 }, scan: 0, pay: ['cash', 'cred'], ...o })).join('|')
    expect(l({})).toContain('等車 2～5 分'); expect(l({ wait: [20, 20], scan: 2, nightStop: true, loop: true })).toMatch(/等車 20 分.*進站掃橋 2 級.*深夜停駛.*環線/)
  })
  it('站名、每一段的話、線索位置', () => {
    const s = (name: string, districtName: string | null) => ({ name, districtName, blockName: '西棟' })
    expect([M.stationLabel(s('蜂巢', '蜂巢')), M.stationLabel(s('北', '蜂巢')), M.stationLabel(s('北', null)), M.stopLabel(s('蜂巢', '蜂巢')), M.stopLabel(s('北', null))]).toEqual(['蜂巢・西棟（蜂巢站）', '蜂巢・北', '北', '蜂巢（西棟）', '北'])
    const leg = (o: object) => M.legText(c({ kind: 'walk', fromName: 'A', toName: 'B', blocks: 0, minutes: 2, ...o }))
    expect([leg({ kind: 'ride', lineName: '紅線', stops: 1, minutes: 6.5, fare: 3 }), leg({ toName: 'A' }), leg({}), leg({ blocks: 3 })]).toEqual(['搭紅線：A → B（1 站・約 7 分，含等車・C$3）', '在A換車（走到另一個月台・約 2 分）', '走路：A → B（同一個街區裡・約 2 分）', '走路：A → B（3 個街區・約 2 分）'])
    expect(M.leadMarkPos({ cx: 100, cy: 100, r: 20 })).toEqual({ x: 110, y: 100 - 17.4 - 3 })
  })
})

describe('要地與任務區域（SITES 11 節；M6-ui-sites）', () => {
  const g = c({ cells: [[null, 'wall', 'floor', 'door', 'lurk', 'cache', 'stair_up', 'door_locked']] }) as GridView
  it('格子：沒看過、牆、地板、門、有記號的、處理過的；圖例只列看得到的；圖外不丟錯', () => {
    const at = (x: number, y = 0) => S.siteCellOf(x, y, g, c([{ id: 'm', name: '暗袋', at: [5, 0], used: true, kind: 'cache', mark: '' }]))
    expect([0, 1, 2, 3, 4, 5, 6].map((x) => at(x).kind)).toEqual(['void', 'wall', 'floor', 'door', 'site', 'site', 'site'])
    expect([at(4).title, at(5).title, at(5).mark, at(6).mark, at(7).mark, at(99, 9).kind]).toEqual(['遭遇', '藏貨・暗袋（處理過了）', '✓', '↑', '鎖', 'void'])
    expect([S.kindsOn(null), S.kindsOn(g)]).toEqual([[], ['stair_up', 'lurk', 'cache']])
    expect([S.siteFogOf(0, 0, g, new Set(['0,0'])), S.siteFogOf(1, 0, g, new Set()), S.siteFogOf(1, 0, g, new Set(['1,0'])), S.siteFogOf(9, 9, g, new Set())]).toEqual(['hidden', 'seen', 'visible', 'hidden'])
  })
  it('標頭與層的分頁：都不在是空的、只有這一層能選', () => {
    const floor = { index: 2, count: 3, name: '積水層' }
    expect([S.siteHeadOf(null, null), S.floorTabs(null)]).toEqual([null, []])
    const h = S.siteHeadOf(null, c({ area: { id: 'a', name: 'A', grade: 1 }, floor, standing: null }))!
    expect([h.kind, S.siteHeadOf(c({ site: { id: 's', name: 'S', grade: 1 }, floor, standing: 'm' }), null)!.kind]).toEqual(['area', 'site'])
    expect(S.floorTabs(h).map((t) => [t.label, t.disabled])).toEqual([['第 1 層', true], ['積水層（2／3）', false], ['第 3 層', true]])
  })
  it('光線、刷新的每一種、淹水、看過沒處理', () => {
    const a = (o: object) => S.areaFacts(c({ dark: false, hasLight: false, light: 'lit', sight: 3, refresh: { mode: 'never' }, flood: null, pending: { encounters: 0, caches: 0 }, ...o }), (id) => `<${id}>`)
    const r = (refresh: object) => a({ refresh })[2]!.text
    expect([r({ mode: 'never' }), r({ mode: 'leave' }), r({ mode: 'week' }), r({ mode: 'regen', nextDay: null }), r({ mode: 'regen', nextDay: 9, days: 3 }), r({ mode: 'state', state: 'x' }), r({ mode: 'state' }), r({ mode: 'days', nextDay: 4 }), r({ mode: 'days', nextDay: null, days: 2 })])
      .toEqual(['不會重擺', '離開之後重擺', '每週輪替另一張圖', '整張重新生成', '整張重新生成（每 3 天，第 9 天）', '「<x>」這個狀態一出現就重擺', '區域狀態出現時重擺', '每 1 天重擺（第 4 天）', '每 2 天重擺'])
    expect([a({ dark: true })[0], a({ dark: true, hasLight: true })[0]!.text, a({ light: 'zz' })[0]!.text]).toEqual([expect.objectContaining({ text: '暗，你沒有光', tone: 'warn' }), '暗，你有光', 'zz'])
    const f = (flood: object) => a({ flood: { mode: 'tide', blocked: [], active: false, ...flood }, pending: { encounters: 1, caches: 0 } })
    expect(f({ active: true, blocked: ['x'] }).map((x) => x.id)).toEqual(['light', 'sight', 'refresh', 'flood', 'pending'])
    for (const x of [f({}), f({ active: true }), f({ mode: 'sink' })]) expect(x[3]!.text).not.toMatch(/undefined|null|NaN/)
  })
  it('任務圖示蓋過格子、霧裡不露；紀錄從最後一次進來開始、最新的在前（走路與記帳的不列）；警報', () => {
    const q = c({ icon: 'start', count: 2, urgent: false, items: [{ role: 'start', title: '甲' }, { role: 'report', title: '乙' }] })
    expect([S.withQuest(c({ kind: 'floor' }), q, 'hidden'), S.withQuest(c({ kind: 'floor' }), undefined, 'visible'), S.withQuest(c({ kind: 'floor', title: '門' }), q, 'visible').title, S.withQuest(c({ kind: 'floor' }), q, 'seen').title]).toEqual([{ kind: 'floor' }, { kind: 'floor' }, '開頭：甲\n接著：乙\n門', '開頭：甲\n接著：乙'])
    const rep = (id: string, action?: string, timeline?: object[]) => c({ id, action, outcome: { summary: id }, timeline })
    expect(S.siteLog([rep('0', 'x'), rep('1', 'sites.go'), rep('2', 'sites.enter'), rep('3', 'event.choose'), rep('走了 3 格。', 'grid.move'), rep('記帳', 'text.fill'), rep('4', 'sites.trap', [{ tag: 'grid.roll', roll: {}, text: '骰' }])])).toEqual([
      { id: '4', summary: '4', roll: '骰' }, { id: '3', summary: '3', roll: null }, { id: '2', summary: '2', roll: null }, { id: '1', summary: '1', roll: null }])
    expect([S.siteLog([rep('1', 'sites.go'), rep('2', 'sites.go')], 1).length, S.isSiteUse('sites.x'), S.isSiteUse('x'), S.alarmText(null), S.alarmText(0), S.alarmText(3)]).toEqual([1, true, false, null, '警報響了，增援到了。', '警報響了：增援還有 3 分鐘到。'])
  })
})
