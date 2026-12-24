// 驗收測試：dev/work/FIX-ui-3.md（cpp-ui）。待修清單 0c、0j、0h、0aa。不變式 2723～2727（dev/invariants.md）。
// 0j 沒有放大地圖的模式（測試在 tests/world/M7-ui-gridmap-viewport.test.ts）
// 0h 每一種 walk:false 的格子，每個地圖的畫法都有「擋住」的樣子；用正式包的街區圖抽查
// 0c 建角服裝清單的排序與篩選
// 0aa 建角同格衝突：後選的換掉先選的，先在卡上與提示說
import { describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { CELL_TRAITS, Sheet } from '@engine/src/core/grid/model'
import { FORMAL_BASE } from '../../src/data/formal'
import { BLOCKED_CELL, cellInfo, rideCellOf } from '../../src/lib/worldView'
import { homeCellOf } from '../../src/lib/homeView'
import { mapCell } from '../../src/lib/commissionView'
import { siteCellOf } from '../../src/lib/siteView'
import { cellOf } from '../../src/lib/netrunView'
import { colonyCell } from '../../src/lib/outsideView'
import { arrange, exposureChoices, replacedBy, slotChoices, NO_FILTER, type PickCard } from '../../src/lib/gearPickView'
import { useEngine } from '../../src/stores/engine'
import GridMap from '../../src/components/GridMap.vue'
import GearStep from '../../src/components/creation/GearStep.vue'
import gridMapSrc from '../../src/components/GridMap.vue?raw'
import gearStepSrc from '../../src/components/creation/GearStep.vue?raw'
import pickBarSrc from '../../src/components/creation/PickBar.vue?raw'
import type { CreationDraft } from '@engine/src/features/creation'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, any>
const clean = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '')

// ---- 0h ----
const BLOCKED_KINDS = Object.entries(CELL_TRAITS).filter(([, t]) => !t.walk).map(([k]) => k)
/** 看起來走得過去的畫面樣式（地板、街、門、設施……）：擋住的格子不可以退成這些 */
const WALKABLE_LOOK = new Set(['street', 'floor', 'hall', 'room', 'link', 'door', 'entrance', 'exit', 'fac', 'trap', 'void'])
const NET_ONLY = new Set(['net_foe', 'net_puzzle', 'net_valve'])
const grid = (kind: string, sheet = 's') => ({ cells: [[kind]], at: [9, 9], size: [1, 1], sheet, people: [], here: { uses: [] } }) as never
const WORLD = { facilities: [], exits: [], facility: null } as never

describe('不變式 2723：每一種 walk:false 的格子，每個地圖的畫法都有擋住的樣子（0h）', () => {
  it('引擎有走不過去的格子種類（防呆：表沒被清空）', () => {
    expect(BLOCKED_KINDS).toEqual(expect.arrayContaining(['wall', 'water', 'window', 'cover', 'half_cover', 'door_locked', 'furniture', 'net_foe', 'net_puzzle', 'net_valve']))
  })
  for (const kind of BLOCKED_KINDS.filter((k) => !NET_ONLY.has(k))) {
    it(`${kind}：街區、車廂、委託、要地都畫成擋住的樣子（不是地板或街）`, () => {
      expect(WALKABLE_LOOK.has(cellInfo(0, 0, grid(kind), WORLD).kind), '街區').toBe(false)
      expect(WALKABLE_LOOK.has(rideCellOf(kind).kind), '車廂').toBe(false)
      expect(WALKABLE_LOOK.has(mapCell(kind).kind) && !mapCell(kind).mark, '委託').toBe(false)
      expect(WALKABLE_LOOK.has(siteCellOf(0, 0, grid(kind), []).kind) && kind !== 'door_locked', '要地').toBe(false)
      // 家具那一格底下是地板（家具由 objects 畫在上面），其餘照畫
      if (kind !== 'furniture') expect(WALKABLE_LOOK.has(homeCellOf(kind, null, []).kind), '家園').toBe(false)
    })
  }
  for (const kind of BLOCKED_KINDS.filter((k) => NET_ONLY.has(k))) {
    it(`${kind}（網內）：子網與群落的畫法都不是鏈路`, () => {
      expect(cellOf(0, 0, grid(kind), [], null).kind).not.toBe('link')
      expect(cellOf(0, 0, grid(kind), [], null).kind).not.toBe('void')
      expect(colonyCell(0, 0, grid(kind), { entrance: null, doors: [], residents: [], ferry: null } as never).kind).not.toBe('link')
    })
  }
  it('BLOCKED_CELL 的每個樣式在 GridMap 的樣式表裡都有（.k-水、掩體、窗、鎖著的門）', () => {
    for (const v of Object.values(BLOCKED_CELL)) expect(gridMapSrc, v.kind).toContain(`.k-${v.kind} {`)
  })
  it('正式包的街區圖抽查：每個 block 的圖裡走不過去的格子（水、掩體、半掩體、鎖著的門、牆）畫出來都不像地板', () => {
    const c = FORMAL_BASE.content as Rec
    const maps = new Map<string, Rec>((c.special_map as Rec[]).map((m) => [m.id, m]))
    const seen: Record<string, number> = {}
    for (const b of c.block as Rec[]) {
      const m = maps.get(b.map)
      expect(m, `${b.id} 的圖 ${b.map}`).toBeTruthy()
      for (const sd of m!.sheets) {
        const sh = new Sheet(sd)
        for (let y = 0; y < sh.h; y++) for (let x = 0; x < sh.w; x++) {
          const kind = sh.kindAt(x, y)
          if (CELL_TRAITS[kind].walk) continue
          seen[kind] = (seen[kind] ?? 0) + 1
          expect(WALKABLE_LOOK.has(cellInfo(0, 0, grid(kind), WORLD).kind), `${b.id} (${x},${y}) ${kind}`).toBe(false)
        }
      }
    }
    // 這一包真的用到會被畫成街的那幾種（修之前它們都退成 street）。
    // door_locked 不在清單：0ff 起街區與橋接區的 % 用圖例當 door（不變式 2987），街區圖上本來就沒有鎖著的門；
    // 鎖著的門的畫法由上面「每一種 walk:false」的逐種測試與 BLOCKED_CELL 樣式表那條守著。
    // cover、half_cover 也不在清單：fix-long T8 起街區與橋接區的 o、O 用圖例當 scenery（走得過去的擺設），畫法由 tests/world/fix-long-T8-scenery.test.ts 守著
    for (const k of ['wall', 'water']) expect(seen[k], `正式包有 ${k}`).toBeGreaterThan(0)
    expect(seen.door_locked ?? 0, '街區圖沒有鎖著的門（2987）').toBe(0)
  })
  it('GridMap 畫出來：水與掩體的格子有自己的 class（k-water、k-cover），不是 k-street', async () => {
    const app = createSSRApp(GridMap, { w: 3, h: 1, cell: (x: number) => cellInfo(x, 0, { cells: [['floor', 'water', 'half_cover']] } as never, WORLD), label: '測', pad: false })
    app.use(createPinia())
    const h = clean(await renderToString(app))
    expect(h).toContain('k-street')
    expect(h).toContain('k-water')
    expect(h).toContain('k-cover')
  })
})

// ---- 0c ----
const card = (id: string, o: Partial<PickCard> = {}): PickCard => ({ id, name: id, grade: 1, points: 1, price: 100, slots: [], block: null, ...o })
const ORDER = ['head', 'upper', 'lower', 'outer', 'shoes']
describe('不變式 2724：建角服裝清單可排序與篩選（0c）', () => {
  const list = [card('a', { slots: ['shoes'], price: 300, exposure: 0 }), card('b', { slots: ['upper'], price: 100, exposure: 2 }), card('c', { slots: ['head'], price: 200, exposure: 1, block: '要選別的出身' }), card('d', { price: 50 })]
  it('預設保持引擎給的順序', () => { expect(arrange(list, 'default', NO_FILTER, ORDER).map((c) => c.id)).toEqual(['a', 'b', 'c', 'd']) })
  it('依部位：照穿著格的順序，沒有部位的排最後', () => { expect(arrange(list, 'slot', NO_FILTER, ORDER).map((c) => c.id)).toEqual(['c', 'b', 'a', 'd']) })
  it('依價格：低到高；同價保持原順序', () => {
    expect(arrange(list, 'price', NO_FILTER, ORDER).map((c) => c.id)).toEqual(['d', 'b', 'c', 'a'])
    expect(arrange([card('x'), card('y')], 'price', NO_FILTER, ORDER).map((c) => c.id)).toEqual(['x', 'y'])
  })
  it('依曝露度：高到低，沒寫曝露度的排最後', () => { expect(arrange(list, 'exposure', NO_FILTER, ORDER).map((c) => c.id)).toEqual(['b', 'c', 'a', 'd']) })
  it('篩選：部位、曝露度、只看買得到的，可以疊起來', () => {
    expect(arrange(list, 'default', { ...NO_FILTER, slot: 'upper' }, ORDER).map((c) => c.id)).toEqual(['b'])
    expect(arrange(list, 'default', { ...NO_FILTER, exposure: 1 }, ORDER).map((c) => c.id)).toEqual(['c'])
    expect(arrange(list, 'default', { ...NO_FILTER, onlyAvailable: true }, ORDER).map((c) => c.id)).toEqual(['a', 'b', 'd'])
    expect(arrange(list, 'price', { slot: '', exposure: null, onlyAvailable: true }, ORDER).map((c) => c.id)).toEqual(['d', 'b', 'a'])
  })
  it('選單只列這一批裡出現過的部位與曝露度', () => {
    expect(slotChoices(list, ORDER).map((o) => o.id)).toEqual(['head', 'upper', 'shoes'])
    expect(exposureChoices(list)).toEqual([0, 1, 2])
  })
  it('引擎的目錄列帶曝露度（服裝與護甲寫了數字的）：正式包的服裝清單有曝露度可排', () => {
    const e = useEngine()
    const pinia = createPinia()
    setActivePinia(pinia)
    const eng = useEngine()
    void e
    const d = { name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' }, attrPick: {}, attrBonus: {}, skills: {}, perks: [] } as unknown as CreationDraft
    const rows = eng.creation.catalog(d).gear.flatMap((g) => g.rows)
    expect(rows.some((r) => typeof r.exposure === 'number')).toBe(true)
    for (const r of rows) if (r.exposure !== undefined) expect([0, 1, 2, 3]).toContain(r.exposure)
  })
  it('畫面：清單上方有排序與篩選，只編排（排序與篩選在 lib/gearPickView，不在元件裡寫規則）', () => {
    // 0bb：排序與篩選列抽成 PickBar（第 6 步與第 9 步共用），GearStep 掛它
    for (const k of ['data-pick-sort', 'data-pick-slot', 'data-pick-exposure', 'data-pick-available']) expect(pickBarSrc).toContain(k)
    expect(gearStepSrc).toContain('<PickBar')
    expect(gearStepSrc).toContain("from '../../lib/gearPickView'")
  })
})

// ---- 0aa ----
describe('不變式 2725：建角時同一格兩件衣服衝突，後選的換掉先選的，並且說出來（0aa）', () => {
  const WEAR = new Set(['clothing', 'armor', 'deck'])
  const owned = [
    { id: 'wear_a', name: '白給的上衣', category: 'clothing', slots: ['upper'], from: 'kit' as const },
    { id: 'wear_b', name: '選的上衣', category: 'clothing', slots: ['upper', 'lower'], from: 'pick' as const },
    { id: 'wear_s', name: '鞋', category: 'clothing', slots: ['shoes'], from: 'pick' as const },
  ]
  it('replacedBy：同類而且部位重疊的才算；自己不算', () => {
    expect(replacedBy({ id: 'wear_c', category: 'clothing', slots: ['lower'] }, owned, WEAR).map((o) => o.id)).toEqual(['wear_b'])
    expect(replacedBy({ id: 'wear_c', category: 'clothing', slots: ['upper'] }, owned, WEAR).map((o) => o.id)).toEqual(['wear_a', 'wear_b'])
    expect(replacedBy({ id: 'wear_c', category: 'clothing', slots: ['head'] }, owned, WEAR)).toEqual([])
    expect(replacedBy({ id: 'wear_b', category: 'clothing', slots: ['upper', 'lower'] }, owned, WEAR).map((o) => o.id)).toEqual(['wear_a'])
  })
  it('元件：未選的卡先寫「選了會換下」（data-have），已選但被後選的佔格寫「會被後選的…換下」（data-shadowed），選的時候跳提示', () => {
    expect(gearStepSrc).toContain('data-have')
    expect(gearStepSrc).toContain('data-shadowed')
    expect(gearStepSrc).toContain("ui.toast(`${cardById(id)!.name}會換下")
  })
  it('畫面（正式出身）：白給的「桃子屋制服上衣」佔上衣格，目錄裡同格的上衣卡先寫「選了會換下」它；選了之後卡上不重複', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const eng = useEngine()
    const d = { name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' }, attrPick: {}, attrBonus: {}, skills: {}, perks: [], gear: [] } as unknown as CreationDraft
    const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
    await r.push('/')
    const show = async (gear: Array<{ id: string; qty?: number }>) => {
      const dd = { ...d, gear } as CreationDraft
      const app = createSSRApp(GearStep, { draft: dd, gear })
      app.use(pinia)
      app.use(r)
      return clean(await renderToString(app))
    }
    expect(eng.creation.summary(d).owned.some((o) => o.name === '桃子屋制服上衣' && o.slots?.includes('upper'))).toBe(true)
    const h = await show([])
    const at = h.indexOf('data-gear="wear_alley_hoodie"')
    const card1 = h.slice(at, h.indexOf('data-gear="', at + 10))
    expect(card1).toContain('data-have')
    expect(card1).toContain('桃子屋制服上衣')
    // 先選連帽T，再看另一件上衣：它會同時換下白給的與先選的（後選的換掉先選的）；連帽T本身標「會被後選的…換下」要選了第二件才出現
    const h2 = await show([{ id: 'wear_alley_hoodie' }, { id: 'wear_mesh_glow_vest' }])
    const j = h2.slice(h2.indexOf('data-gear="wear_alley_hoodie"'), h2.indexOf('data-gear="wear_mesh_glow_vest"'))
    expect(j).toContain('data-shadowed')
    expect(j).toContain('網眼發光背心')
  })
})
