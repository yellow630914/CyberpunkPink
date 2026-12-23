// 白箱 S5b：用正式包開一局，把地圖、路網、家園、街區格子整條走過（ui/src/lib 接真的引擎）。只加測試、不改程式。
// 規格：UI 3、4、12 節；0dt、0ih、0ht。報告：dev/reports/whitebox/S5b.md。
import { nextTick } from 'vue'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import pack from '../../../engine/packs/base/pack.json'
import { mountHeadless } from '../helpers/headlessMount'
import { useEngine } from '../../src/stores/engine'
import { useUi } from '../../src/stores/ui'
import { exitsOfNode, legText, lineColors, lineFacts, outTextWidth, regionLayout, stationLabel, stopLabel } from '../../src/lib/mapView'
import { useHomeBoard } from '../../src/lib/useHomeBoard'
import { useBlockGrid } from '../../src/lib/useBlockGrid'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
const content = (pack as unknown as { content: Record<string, Array<Record<string, any>>> }).content
const DRAFT = { name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' }, attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 }, skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'tough'] }
const BAD = /undefined|null|NaN|\[object|（）|「」/
let pinia: Pinia
let e: ReturnType<typeof useEngine>
beforeAll(() => { pinia = createPinia(); setActivePinia(pinia); e = useEngine(); expect(e.newGame({ seed: 5, draft: DRAFT } as never)).toEqual([]) }, 60000)

const mount = <T,>(f: () => T): { b: T; key: (k: string, o?: Record<string, unknown>) => Event; errors: unknown[]; off: () => void } => {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }, { path: '/subnet', component: { render: () => null } }] })
  const h = mountHeadless({ setup() { return { b: f() } }, render: () => null } as never, {}, [pinia, r] as never)
  return { b: h.setup().b as T, key: h.key, errors: h.errors, off: h.unmount }
}

describe('區域地圖（UI 4 節；0ih）：正式包每一區', () => {
  it('出口的字都在圖裡、彼此不疊；出口列的字完整、編號不外露', () => {
    let n = 0
    for (const d of content.district!) {
      const v = e.world.region(d.id); if (!v) continue
      const r = regionLayout(v); n++
      const boxes = r.outs.map((o) => { const w = outTextWidth(o.label); return o.anchor === 'start' ? [o.tx, o.ty - 12, o.tx + w, o.ty + 4] : [o.tx - w, o.ty - 12, o.tx, o.ty + 4] }) as Array<[number, number, number, number]>
      boxes.forEach((b, i) => {
        expect(b[0] >= 0 && b[1] >= 0 && b[2] <= r.width && b[3] <= r.height, `${d.id} ${r.outs[i]!.label}`).toBe(true)
        for (const c of boxes.slice(i + 1)) expect(b[0] < c[2] && c[0] < b[2] && b[1] < c[3] && c[1] < b[3], `${d.id} ${r.outs[i]!.label} 疊`).toBe(false)
      })
      for (const nd of v.nodes) for (const x of exitsOfNode(v, nd.id)) { expect(`${x.how}${x.toName}${x.closed ?? ''}`).not.toMatch(BAD); expect(x.toName).not.toMatch(/^[a-z0-9_]+$/) }
    }
    expect(n).toBeGreaterThan(5)
  })
  it('路網：選單裡的站名不重複、線卡完整、任兩站的路線說得清楚', () => {
    const v = e.transit.network()
    const names = v.stations.map((s) => stationLabel(s)); expect(names.filter((x, i) => names.indexOf(x) !== i)).toEqual([])
    for (const l of v.lines) { expect(lineFacts(l).join('|')).not.toMatch(BAD); for (const s of l.stops) expect(stopLabel(s)).not.toMatch(BAD); expect(lineColors(v.lines)[l.id]).toMatch(/^var\(/) }
    const bad: string[] = []; let legs = 0
    for (const s of v.stations.slice(0, 8)) for (const t of v.stations) {
      if (s === t) continue
      const a = e.transit.route(s.key, t.key)
      expect(a.plan !== null || !!a.reason).toBe(true)
      for (const l of a.plan?.legs ?? []) { legs++; const tx = legText(l); if (BAD.test(tx) || /\d\.\d/.test(tx)) bad.push(tx) }
    }
    expect(legs).toBeGreaterThan(20)
    expect(bad).toEqual([])
  })
})

describe('街區格子與家園（UI 3.1、12 節；0hs、0ht）', () => {
  it('街區：每一格、包含圖外都畫得出來，走不動時說原因', () => {
    const { b, off, errors } = mount(() => useBlockGrid())
    const g = b.grid.value!; expect(g).toBeTruthy()
    for (let y = -1; y <= g.cells.length; y++) for (let x = -1; x <= (g.cells[0]?.length ?? 0); x++) { const c = b.cellView(x, y); expect(c.kind).toBeTruthy(); expect(c.title ?? '').not.toMatch(BAD) }
    expect(b.me.value).toEqual({ x: g.at[0], y: g.at[1] }); expect(b.tokens.value.length).toBeGreaterThan(0)
    const said = vi.spyOn(useUi(pinia), 'toast'); let blocked = false
    for (let i = 0; i < 80 && !blocked; i++) blocked = !b.walk('west')
    expect(blocked).toBe(true); expect(said.mock.calls.at(-1)?.[0]).toMatch(/。$/); said.mockRestore()
    expect(errors).toEqual([]); off()
  })
  it('家園：不在家也能開擺設；拿、轉、移、取消、收起都有原因；鍵盤游標不出界', async () => {
    const ui = useUi(pinia); ui.homeOpen = true
    const { b, key, off, errors } = mount(() => useHomeBoard())
    expect(b.shown).toBe(true); const said = vi.spyOn(ui, 'toast')
    b.switchMode('build')
    const sh = b.sheet!; expect(sh).toBeTruthy()
    for (let y = 0; y < sh.h; y++) for (let x = 0; x < sh.w; x++) expect(b.cellView(x, y).kind).toBeTruthy()
    const f = b.furn[0]!; expect(f).toBeTruthy()
    b.onCell({ x: f.x, y: f.y }); expect(b.selFurn?.uid).toBe(f.uid)
    b.startMove(); expect(b.placing?.rot).toBe(f.rot)
    expect(key('r').defaultPrevented).toBe(true); expect(b.placing?.rot).toBe((f.rot + 90) % 360)
    expect(key('Escape').defaultPrevented).toBe(true); expect(b.placing).toBeNull(); expect(key('Escape').defaultPrevented).toBe(false)
    b.hover = { x: 0, y: 0 }; for (let i = 0; i < 50; i++) b.onStep({ x: 1, y: 0 }); for (let i = 0; i < 50; i++) b.onStep({ x: 0, y: 1 })
    expect(b.hover).toEqual({ x: sh.w - 1, y: sh.h - 1 }); for (let i = 0; i < 50; i++) b.onStep({ x: -1, y: -1 }); expect(b.hover).toEqual({ x: 0, y: 0 })
    // 放在牆上：不行、有原因、手上的家具還在
    b.onCell({ x: f.x, y: f.y }); b.startMove(); b.hover = { x: 0, y: 0 }; expect(b.ghostReason).toBeTruthy(); expect(b.objects.at(-1)!.ghost).toBe('bad')
    b.onEnter(); await new Promise((r) => setTimeout(r, 50)); await nextTick()
    expect(b.placing).not.toBeNull(); expect(b.lastReason).toBeTruthy(); expect(said).toHaveBeenCalled()
    b.placing = null; b.selected = null
    // 沒選東西時轉、收、移都不丟錯
    await b.rotate(); await b.putAway(); b.startMove(); expect(b.placing).toBeNull()
    b.switchMode('walk'); said.mockClear(); b.onCell({ x: 1, y: 1 }); b.onObject(f.uid); if (!b.inside) expect(said.mock.calls.map((c) => c[0])).toEqual(['你不在家裡面，先回家。', '你不在家裡面，先回家。'])
    expect(b.hereOpts.length === 0 || b.inside !== null).toBe(true)
    b.closeBrowse(); await nextTick(); expect(ui.homeOpen).toBe(false); said.mockRestore(); expect(errors).toEqual([]); off()
  })
  it.fails('S5b-14 擺設時按 Ctrl+R 是重新整理，不能攔下來轉家具（UI 15 節快捷鍵：帶 Ctrl 的組合不當成單鍵；lib/keys 也這樣做）', () => {
    useUi(pinia).homeOpen = true
    const { b, key, off } = mount(() => useHomeBoard()); b.switchMode('build')
    const caught = key('r', { ctrlKey: true }).defaultPrevented; b.closeBrowse(); off()
    expect(caught).toBe(false)
  })
  it('家園：進家裡、點床走到旁邊、「這裡」的每一項都有名字；出門', async () => {
    const ui = useUi(pinia)
    const { b, off, errors } = mount(() => useHomeBoard())
    await b.enterHome(); await nextTick()
    expect(b.inside).not.toBeNull()
    expect(b.mode).toBe('walk')
    for (const f of b.furn) b.onObject(f.uid)
    for (const o of b.hereOpts) expect(o.name).not.toMatch(BAD)
    ui.homeKick++; await nextTick(); expect(b.mode).toBe('build'); ui.homeKick++; await nextTick(); expect(b.mode).toBe('walk')
    expect(errors).toEqual([]); off()
  })
})
