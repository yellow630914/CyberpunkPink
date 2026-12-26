// v0.1.4 L2（dev/work/fix-v014.md）：正文寫好立刻存最近一局；選的委託不在清單上了不自動改選；目的地的店因區域狀態沒開時寫原因。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { Game } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { haggle } from '@engine/src/features/fixer'
import TakePanel from '../../src/components/commission/TakePanel.vue'
import MainScreen from '../../src/screens/MainScreen.vue'
import BlockPanel from '../../src/components/BlockPanel.vue'
import { closesOnLog, closesOnWait } from '../../src/lib/closeOnLog'
import { wayShut } from '../../src/lib/wayView'
import { memorySaveStorage, setSaveStorage } from '../../src/lib/saveStore'
import { useEngine } from '../../src/stores/engine'
import { useSaves } from '../../src/stores/saves'
import { DRAFT, PACK, PROVIDER, html, setup, text, type Eng } from '../commission/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

describe('正文寫好立刻存「最近一局」', () => {
  let db = memorySaveStorage()
  beforeEach(() => { db = memorySaveStorage(); setSaveStorage(db); vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers(); setSaveStorage() })
  /** 讓排好的寫入做完，但不讓節流的時間過去 */
  const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); await nextTick(); for (let i = 0; i < 20; i++) await Promise.resolve() }
  async function start() {
    const { e } = setup()
    const s = useSaves()
    await s.whenReady
    await settle()
    await vi.advanceTimersByTimeAsync(1000)
    let n = 0
    const apply = db.apply.bind(db)
    db.apply = async (ops) => { if (ops.some((o) => 'put' in o && o.put.id === 'current')) n++; return apply(ops) }
    return { e, s, writes: () => n, saved: () => db.rows.get('current')?.data ?? '' }
  }
  const step = (e: Eng, o: object = {}) => e.commit({ summary: '走了一步', action: 'ui.test', changes: [], ...o } as never)

  it('一般動作照舊節流：800 毫秒內幾步只寫一次', async () => {
    const x = await start()
    for (let i = 0; i < 3; i++) { step(x.e); await settle() }
    expect(x.writes()).toBe(0)
    await vi.advanceTimersByTimeAsync(800)
    expect(x.writes()).toBe(1)
  })
  it('正文寫回報告：不等節流；只存一次；重寫成別的字也立刻存', async () => {
    const x = await start()
    step(x.e); await settle()
    const id = x.e.state.reports.at(-1)!.id
    const write = (t: string) => x.e.commit({ summary: '寫回', action: 'ui.test', changes: [{ op: 'narration', report: id, text: t }] } as never)
    expect(write('雨停了，招牌還亮著。')).toBeNull(); await settle()
    expect(x.writes()).toBe(1)
    expect(x.saved()).toContain('雨停了，招牌還亮著。')
    await vi.advanceTimersByTimeAsync(2000)
    expect(x.writes()).toBe(1)
    expect(write('換一版的字。')).toBeNull(); await settle()
    expect(x.writes()).toBe(2)
    expect(x.saved()).toContain('換一版的字。')
    // 字沒有變的下一步回到節流
    step(x.e); await settle()
    expect(x.writes()).toBe(2)
  })
  it('讀檔：立刻寫一次「最近一局」（v0.1.7 F19；不然馬上重新整理會回到讀檔之前），讀進來的正文不另外多寫一次', async () => {
    const x = await start()
    const raw = x.s.pack('手動').raw
    step(x.e); await settle()
    x.e.commit({ summary: '寫回', action: 'ui.test', changes: [{ op: 'narration', report: x.e.state.reports.at(-1)!.id, text: '甲' }] } as never); await settle()
    const withText = x.s.pack('手動').raw
    expect(x.s.loadRaw(raw)).toBeNull(); await settle()
    const n = x.writes()
    expect(x.s.loadRaw(withText)).toBeNull(); await settle()
    expect(x.writes()).toBe(n + 1)
  })
})

describe('接案：選的那一件不在清單上了', () => {
  type Panel = { sel: { value: string | null }; row: { value: { id: string } | null }; noteShown: { value: string[] }; gone: { value: boolean }; pick: (id: string | null) => void; choosePay: (id: string) => void; haggle: () => Promise<void> }
  const comp = TakePanel as unknown as { setup: (p: object, c: object) => Panel }
  const real = comp.setup
  afterEach(() => { comp.setup = real })
  /** 畫一次面板並拿到它的 setup（沒有瀏覽器，點按鈕就是呼叫裡面的函式）；first 在畫之前先做 */
  async function panel(pinia: Parameters<typeof html>[0], first: (p: Panel) => void = () => {}) {
    let p: Panel | null = null
    comp.setup = (a, c) => { p = real(a, c); first(p); return p }
    const h = await html(pinia, TakePanel, { fixerId: 'fx_ui' })
    return { p: p! as Panel, h }
  }
  /** 把亂數推到下一次談這一件會大失敗的位置 */
  function toFumble(e: Eng, id: string) {
    const k = new Game({ features: [...allFeatures(), PROVIDER], content: [CORE_PACK, PACK] as never }).k
    for (let n = 0; n < 200; n++) {
      const st = structuredClone(e.state)
      st.rng = { ...st.rng, cursor: st.rng.cursor + n }
      if (haggle(k, st, { id, fixer: 'fx_ui' }).outcome.result !== 'fumble') continue
      if (n > 0) expect(e.commit({ summary: '推亂數', action: 'ui.test', changes: [{ op: 'rng', advance: n }] } as never)).toBeNull()
      return
    }
    throw new Error('找不到大失敗')
  }

  it.each([['沒點過，談的是預設的第一列', null, 'of_ui_a'], ['點了第二件', 'of_ui_b', 'of_ui_b']])('%s：大失敗之後不換成別件，留著那一句；重新點一件才收掉', async (_n, click, id) => {
    const { pinia, e } = setup()
    toFumble(e, id)
    const { p } = await panel(pinia)
    expect(p.row.value?.id).toBe('of_ui_a')
    if (click) p.pick(click)
    await p.haggle()
    await nextTick()
    expect(e.fixer.board('fx_ui').offers.map((o) => o.id)).not.toContain(id)
    expect(p.row.value).toBeNull()
    expect(p.gone.value).toBe(true)
    expect(p.noteShown.value.join('')).toContain('今天不會再給你這一件')
    p.pick('of_ui_c')
    expect(p.row.value?.id).toBe('of_ui_c')
    expect(p.noteShown.value).toEqual([])
  })
  it('中間人的店：談完不關（結果寫在那一欄），接案才關', () => {
    expect(closesOnLog('fixer', [{ action: 'fixer.haggle' }])).toBe(false)
    expect(closesOnWait('fixer', 'fixer.haggle')).toBe(false)
    expect(closesOnLog('fixer', [{ action: 'fixer.accept' }])).toBe(true)
    expect(closesOnWait('fixer', 'fixer.accept')).toBe(true)
  })
  it('只點過付法也算選了畫面上那一件；沒點過的照舊預設第一列', async () => {
    const { pinia, e } = setup()
    const { p } = await panel(pinia)
    const ban = (id: string) => expect(e.commit({ summary: '收回去', action: 'ui.test', changes: [{ op: 'fixer.table', fixer: 'fx_ui', day: e.state.time.day, offer: id, patch: { banned: true } }] } as never)).toBeNull()
    ban('of_ui_a')
    expect(p.row.value?.id).toBe('of_ui_b')
    p.choosePay('standard')
    ban('of_ui_b')
    expect(p.row.value).toBeNull()
  })
  it('畫面：寫請重新點一件，「接案」灰掉帶同一句原因，沒有簡報與付法', async () => {
    const { pinia } = setup()
    const { h } = await panel(pinia, (p) => { p.sel.value = 'of_gone' })
    const why = '這一件不在清單上了，請重新點一件。'
    expect(h.match(/<p[^>]*data-gone[^>]*>([^<]*)/)?.[1]).toBe(why)
    const btn = h.match(/<button[^>]*data-accept[^>]*>/)![0]
    expect(btn).toContain('aria-disabled="true"')
    expect(btn).toContain(why)
    expect(h).not.toContain('data-pay=')
    expect(h).not.toContain('data-brief')
    expect(text(h)).toContain('不接')
  })
})

describe('指路：目的地的店因為區域狀態沒開', () => {
  it('寫引擎的那一句（先於打烊）；掃蕩只關黑市；狀態結束就不寫；城市地圖那一列也是休息', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    expect(e.newGame({ seed: 7 })).toEqual([])
    expect(e.createCharacter(DRAFT)).toEqual([])
    const spots = [{ block: 'b_oldport_night_market', district: 'oldport' }, { block: 'b_hive_atrium', district: 'hive' }]
    const was = spots.flatMap((b) => e.world.blockPlaces(b.block).map((p) => ({ ...p, ...b })))
    const bm = was.find((p) => p.type === 'black_market')!
    const other = was.find((p) => p.type !== 'black_market' && p.open)!
    const at = e.state.time.day * 1440
    const inst = (district: string) => ({ op: 'district.add', inst: { state: 'raid', district, from: at - 2880, until: at + 4320, source: 'test' } })
    expect(e.commit({ summary: '掃蕩', action: 'ui.test', changes: [inst(bm.district), ...(other.district === bm.district ? [] : [inst(other.district)])] } as never)).toBeNull()
    const now = e.world.blockPlaces(bm.block)
    const why = wayShut({ block: bm.block, marker: bm.marker, name: bm.name }, now)
    expect(why).toMatch(/^掃蕩：.+今天沒開門。$/)
    expect(why).not.toContain('營業時間')
    expect(now.find((p) => p.marker === bm.marker)!.open).toBe(bm.open)
    expect(wayShut({ block: other.block, marker: other.marker, name: other.name }, e.world.blockPlaces(other.block))).toBeNull()
    e.world.setDestination({ block: bm.block, marker: bm.marker, name: bm.name })
    expect(await html(pinia, MainScreen)).toContain(why)
    const h = await html(pinia, BlockPanel, { districts: [{ id: bm.district, name: '區', price: null, style: null, security: null, blocks: [{ id: bm.block, name: '塊' }] }], target: { district: bm.district, block: bm.block } })
    expect(h).toContain(`title="${why}"`)
  })
})
