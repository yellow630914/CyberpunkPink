// 不變式 3214、3215（dev/work/0ih-batch7.md 第三節）。
// 0ih（不變式待編號，見 dev/work/0ih-batch7.md 第 3 節）：batch7 驗出來的畫面端小項。純函式與元件原始碼的結構檢查。
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Game } from '@engine/src'
import { RULES_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { regionView } from '@engine/src/features/world'
import { FORMAL_BASE } from '../../src/data/formal'
import type { QuestLogGroup } from '@engine/src/features/quest'
import type { RegionView } from '@engine/src/features/world'
import type { NetLine } from '@engine/src/features/transit'
import { slotName, wearGroupOf } from '../../src/lib/gearView'
import { itemInfoOf, type InfoNames } from '../../src/lib/itemInfo'
import { lineFacts, outTextWidth, regionLayout, stationLabel, stopLabel } from '../../src/lib/mapView'
import { netBattleLeaveTo } from '../../src/lib/netrunView'
import { nextStepMarkers } from '../../src/lib/questNext'
import { markerToast } from '../../src/lib/questView'
import { effectText } from '../../src/lib/bodyView'
import stageSrc from '../../src/components/commission/StageDialog.vue?raw'
import mainSrc from '../../src/screens/MainScreen.vue?raw'
import storeSrc from '../../src/stores/engine.ts?raw'

describe('穿戴與背包', () => {
  it('攝影臂（工具、camera: arm）戴在飾品的通用格；一般工具不是', () => {
    expect(wearGroupOf({ id: 'a', category: 'tool', camera: 'arm' } as never)).toBe('acc')
    expect(wearGroupOf({ id: 'b', category: 'tool' } as never)).toBeNull()
  })
  it('建角身上已有的義體部位（左右手臂、左右腿）有中文名，不寫「義體・未命名」', () => {
    expect(slotName('arm_l')).toBe('左臂')
    expect(slotName('arm_r')).toBe('右臂')
    expect(slotName('leg_l')).toBe('左腿')
    expect(slotName('leg_r')).toBe('右腿')
  })
  it('醫療包的說明有「剩下的次數」一列；標籤 medkit 寫成醫療包', () => {
    const NAMES: InfoNames = { attr: (i) => i, skill: (i) => i, status: () => undefined, brand: (b) => b, content: () => undefined, partType: (t) => t }
    const item = { id: 'tool_medkit_1', name: '醫療包 I', desc: '急救。', category: 'tool', grade: 1, legal: 'free', size: 1, tags: ['medkit'] }
    const withUses = itemInfoOf({ item: item as never, usesLeft: { left: 3, total: 5 } }, NAMES)!
    expect(withUses.rows.find((r) => r.key === 'uses_left')?.value).toBe('3／5 次')
    expect(itemInfoOf({ item: item as never }, NAMES)!.rows.some((r) => r.key === 'uses_left')).toBe(false)
  })
})

describe('任務下一步與內海回頭', () => {
  const group = (next: Array<{ node: string; title: string; why: string; where?: unknown }>): QuestLogGroup[] => [{ id: 'g', name: 'g', quests: [{ id: 'q1', title: '任務一', status: 'active', open: [], next } as never] } as never]
  it('nextStepMarkers：沒有開著的點、下一步有 where（回家）時列成一列；沒有 where 的也列，點了說還沒有固定的地方（v0.1.6 S4：「骨架」只差信譽）', () => {
    const list = nextStepMarkers(group([{ node: '3', title: '隔間', why: '要在自己的住處', where: { kind: 'home', id: 'main', name: '回家' } }, { node: '4', title: '別的', why: '時間還沒到' }]))
    expect(list).toHaveLength(2)
    expect(markerToast(list[1]!)).toBe('這一步還沒有固定的地方。')
    expect(list[1]!.title).toContain('別的（還缺：時間還沒到）')
    expect(list[0]!.where).toMatchObject({ kind: 'home' })
    expect(list[0]!.title).toContain('隔間')
  })
  it('netBattleLeaveTo：從標題繼續（from 沒有用）時行程還在回子網、沒有行程也沒有結算才回主畫面', () => {
    const st = { run: true, commission: false, jobs: false }
    expect(netBattleLeaveTo('/title', st)).toBe('/subnet')
    expect(netBattleLeaveTo('/', st)).toBe('/subnet')
    expect(netBattleLeaveTo('/', { ...st, run: false, settle: true })).toBe('/subnet')
    expect(netBattleLeaveTo('/', { ...st, run: false })).toBe('/')
    expect(netBattleLeaveTo('/subnet', st)).toBe('/subnet')
  })
})

const node = (o: Partial<RegionView['nodes'][number]> & { id: string; x: number; y: number }): RegionView['nodes'][number] =>
  ({ name: o.id, kind: 'block', uncertain: false, visited: true, here: false, size: [13, 9], stations: [], facilities: [], sites: 0, areas: 0, ...o })
const out = (from: string, to: string, name: string): RegionView['outs'][number] => ({ from, fromName: from, marker: 'E1', dir: 'E', to: 'x', toName: 'x', toDistrict: to, toDistrictName: name, closed: null })

describe('區域圖與路網的字', () => {
  it('同一圓通往好幾區、隔壁有圓：出口的字互不重疊、不壓到別的圓，圖的邊界包得住字', () => {
    const v: RegionView = {
      district: { id: 'd', name: '區' }, districts: [{ id: 'd', name: '區', here: true }],
      nodes: [node({ id: 'a', x: 0, y: 0 }), node({ id: 'b', x: 1, y: 0 }), node({ id: 'c', x: 0, y: 1 }), node({ id: 'd', x: 1, y: 1 })],
      edges: [], cols: 2, rows: 2, here: 'a',
      outs: [out('a', 'e1', '蜂巢'), out('a', 'e2', '櫻町'), out('a', 'e3', '玻璃岸'), out('b', 'e1', '蜂巢'), out('c', 'e4', '冠冕區'), out('d', 'e5', '舊港')],
    }
    const l = regionLayout(v)
    expect(l.outs).toHaveLength(6)
    const box = (o: (typeof l.outs)[number]) => { const w = outTextWidth(o.label); return o.anchor === 'start' ? { x1: o.tx, x2: o.tx + w, y1: o.ty - 12, y2: o.ty + 4 } : { x1: o.tx - w, x2: o.tx, y1: o.ty - 12, y2: o.ty + 4 } }
    const hit = (p: ReturnType<typeof box>, q: ReturnType<typeof box>) => p.x1 < q.x2 && q.x1 < p.x2 && p.y1 < q.y2 && q.y1 < p.y2
    for (let i = 0; i < l.outs.length; i++) {
      const b = box(l.outs[i]!)
      expect(b.x1, `左界 ${l.outs[i]!.label}`).toBeGreaterThanOrEqual(0)
      expect(b.y1, `上界 ${l.outs[i]!.label}`).toBeGreaterThanOrEqual(0)
      expect(b.x2, `右界 ${l.outs[i]!.label}`).toBeLessThanOrEqual(l.width)
      expect(b.y2, `下界 ${l.outs[i]!.label}`).toBeLessThanOrEqual(l.height)
      for (let j = i + 1; j < l.outs.length; j++) expect(hit(b, box(l.outs[j]!)), `${l.outs[i]!.label} 與 ${l.outs[j]!.label}`).toBe(false)
      for (const n of l.nodes) expect(hit(b, { x1: n.cx - n.r, x2: n.cx + n.r, y1: n.cy - n.r, y2: n.cy + n.r }), `${l.outs[i]!.label} 壓到圓 ${n.id}`).toBe(false)
    }
  })

  it('正式包的每個現實區：出口的字不壓到別的圓與別的字（五個區以前疊在一起）', () => {
    const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, FORMAL_BASE] as never, strict: true, ai: { ai: 0 } } as never)
    const districts = (FORMAL_BASE.content as Record<string, Array<{ id: string; net?: boolean }>>).district!.filter((d) => d.net !== true).map((d) => d.id)
    expect(districts.length).toBeGreaterThanOrEqual(8)
    for (const d of districts) {
      const v = regionView(g.k as never, g.state, d)!
      const l = regionLayout(v)
      const box = (o: (typeof l.outs)[number]) => { const w = outTextWidth(o.label); return o.anchor === 'start' ? { x1: o.tx, x2: o.tx + w, y1: o.ty - 12, y2: o.ty + 4 } : { x1: o.tx - w, x2: o.tx, y1: o.ty - 12, y2: o.ty + 4 } }
      const hit = (p: ReturnType<typeof box>, q: ReturnType<typeof box>) => p.x1 < q.x2 && q.x1 < p.x2 && p.y1 < q.y2 && q.y1 < p.y2
      l.outs.forEach((o, i) => {
        const b = box(o)
        expect(b.x1 >= 0 && b.y1 >= 0 && b.x2 <= l.width && b.y2 <= l.height, `${d} ${o.label} 在圖內`).toBe(true)
        for (const n of l.nodes) expect(hit(b, { x1: n.cx - n.r, x2: n.cx + n.r, y1: n.cy - n.r, y2: n.cy + n.r }), `${d} ${o.label} 壓到 ${n.id}`).toBe(false)
        for (const o2 of l.outs.slice(i + 1)) expect(hit(b, box(o2)), `${d} ${o.label}／${o2.label}`).toBe(false)
      })
    }
  })

  const line = (o: Partial<NetLine>): NetLine => ({ id: 'l', kind: 'bus', name: 'l', kindName: '巴士', open: true, reason: null, minutes_per_stop: 20, wait: [20, 20], fare: { base: 3, per_stop: 1 }, pay: ['cash'], scan: 0, nightStop: false, loop: false, stops: [], ...o }) as NetLine
  it('等車最少與最多一樣只寫一個數字，不寫「20～20 分」', () => {
    expect(lineFacts(line({}))).toContain('等車 20 分')
    expect(lineFacts(line({ wait: [3, 5] }))).toContain('等車 3～5 分')
  })
  it('站名和區名一樣的補上街區名；其他寫「區・站名」', () => {
    expect(stationLabel({ name: '蜂巢', districtName: '蜂巢', blockName: '西棟' })).toBe('蜂巢・西棟（蜂巢站）')
    expect(stationLabel({ name: '中央', districtName: '冠冕區', blockName: '大道' })).toBe('冠冕區・中央')
    expect(stopLabel({ name: '蜂巢', districtName: '蜂巢', blockName: '西棟' })).toBe('蜂巢（西棟）')
    expect(stopLabel({ name: '中央', districtName: '冠冕區', blockName: '大道' })).toBe('中央')
  })
})

describe('其他畫面的結構', () => {
  it('--stage-bar-h 在代幣裡有定義', () => { expect(readFileSync(new URL('../../src/styles/tokens.css', import.meta.url), 'utf8')).toMatch(/--stage-bar-h:\s*\d+px/) })
  it('灰掉（被擋）的路不寫成功率', () => { expect(stageSrc).toContain("b.block ? { how: '', fail: '' }") })
  it('說話視窗的紀錄新的在前（停在最新的一則）', () => { expect(storeSrc).toMatch(/\.slice\(-limit\)\.reverse\(\)/) })
  it('人在店裡點出口先出店再走；右欄的任務不重複列沒有位置的', () => {
    expect(mainSrc).toContain('leaveShop')
    expect(mainSrc).toContain('placedRows')
  })
  it('只在某種情況有效的檢定加成寫出條件，不寫成「檢定檢定」（v0.1.4 C1：機械工具組）', () => {
    const names = { attr: (i: string) => i, skill: (i: string) => i }
    const t = (check: object) => effectText({ check, amount: 1 } as never, names)
    expect(t({ tags: ['off_bench'] })).toBe('不在工作台時的機械檢定 +1')
    expect(t({ tags: ['mech_lock'] })).toBe('開機械鎖檢定 +1')
    expect(t({ tags: ['zz_unknown'] })).toBe('檢定 +1')
    expect(t({ skills: ['negotiate'], at: ['hive'], vs: ['nora'] })).toBe('negotiate檢定 +1（只在特定的區）（只對特定的人）')
  })
  it("檢定標籤 first_aid、crack、inspect 有中文", () => {
    const names = { attr: (i: string) => i, skill: (i: string) => i }
    for (const [tag, zh] of [['first_aid', '急救'], ['crack', '解鎖類'], ['inspect', '鑑定']] as const) {
      const t = effectText({ check: { tags: [tag] }, amount: 2, label: '工具' } as never, names)
      expect(t, tag).toContain(zh)
      expect(t, tag).not.toContain(tag)
    }
   })
})
