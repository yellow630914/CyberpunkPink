// 0ew-5：主畫面的副本模式（畫面層；規則全是引擎的）。
// 內容用 commission/fixtures 的最小假資料（ui_room_a：北門 E1、守衛 G1 站在 (5,1)、目標 T1 在 (4,2)）。
// 不變式 3065：進行中的活動是委託而且這一段在現實面時，畫面在主畫面的副本模式（抬頭、委託地圖、狀態列、這裡）；城裡的街區圖與「附近的人」收起來。
// 另含 0go-3：world.blockPlaces 列街區裡的店與營業時間（CityDialog 的右欄）。

import { describe, expect, it, vi } from 'vitest'
import { keyAction } from '../../src/lib/keys'
import { buildRunLayers, guardPostAt } from '../../src/lib/runLayers'
import MainScreen from '../../src/screens/MainScreen.vue'
import RunHeader from '../../src/components/commission/RunHeader.vue'
import RunStatusBar from '../../src/components/commission/RunStatusBar.vue'
import RunHere from '../../src/components/commission/RunHere.vue'
import StageDialog from '../../src/components/commission/StageDialog.vue'
import AlertBreakdown from '../../src/components/commission/AlertBreakdown.vue'
import { html, setup, text } from './fixtures'
import type { Eng } from './fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

/** 出發、選現實面（停在選路） */
async function toBranch(e: Eng): Promise<void> {
  expect((await e.fixer.accept({ id: 'of_ui_a', fixer: 'fx_ui' }, 'cash')).status).toBe('applied')
  expect((await e.fixer.go('of_ui_a')).status).toBe('applied')
  expect((await e.commission.chooseFace('meat')).status).toBe('applied')
}

describe('0ew-5 lib/runLayers.ts：圖層只整理引擎給的視圖', () => {
  const guards = [{
    name: '保全', members: [
      { post: 'G1', sheet: 'a', at: [5, 1] as [number, number], patrol: true, count: 1, sight: [[4, 1], [3, 1]] as Array<[number, number]>, route: [[6, 1]] as Array<[number, number]>, next: [6, 1] as [number, number], nextZone: null, seesYou: false, gone: false },
      { post: 'G2', sheet: 'a', at: [5, 1] as [number, number], patrol: false, count: 2, sight: [], route: [], next: null, nextZone: null, seesYou: true, gone: false },
      { post: 'G3', sheet: 'a', at: [1, 1] as [number, number], patrol: false, count: 1, sight: [[1, 2]] as Array<[number, number]>, route: [], next: null, nextZone: null, seesYou: false, gone: true },
    ],
  }]
  it('視線：強攻深、其餘淡；打倒的不畫；同一格好幾個人合成一個「×N」；巡邏畫虛線與下一步', () => {
    const hard = buildRunLayers({ sheet: 'a', guards, cover: 'assault', star: null })
    const soft = buildRunLayers({ sheet: 'a', guards, cover: 'stealth', star: null })
    expect(hard(4, 1)?.sight).toBe('hard')
    expect(soft(4, 1)?.sight).toBe('soft')
    expect(hard(1, 2)).toBeUndefined()
    expect(hard(1, 1)).toBeUndefined()
    expect(hard(5, 1)?.guard).toMatchObject({ count: 3, patrol: true })
    expect(hard(5, 1)?.arrow).toBe('→')
    expect(hard(6, 1)?.route).toBe(true)
  })
  it('★ 只在同一張圖頁；門的鎖與開、監視器的亮與灰照引擎的欄位', () => {
    const l = buildRunLayers({
      sheet: 'a', guards: [], cover: null, star: { sheet: 'a', at: [4, 2] }, flashStar: true,
      doors: [{ at: [2, 2], name: '鐵門', locked: true, opened: null }, { at: [3, 2], name: '側門', locked: false, opened: '「門禁密碼」已經接管，門是開的' }],
      cameras: [{ id: 'S1', name: '監視器', at: [1, 1], looped: false, controlled: false }, { id: 'S2', name: '監視器二', at: [2, 1], looped: true, controlled: false }],
    })
    expect(l(4, 2)).toMatchObject({ star: true, flash: true })
    expect(buildRunLayers({ sheet: 'b', guards: [], cover: null, star: { sheet: 'a', at: [4, 2] } })(4, 2)).toBeUndefined()
    expect(l(2, 2)?.lock).toBe('locked')
    expect(l(3, 2)).toMatchObject({ lock: 'open' })
    expect(l(3, 2)?.lockTitle).toContain('門禁密碼')
    expect(l(1, 1)?.camera).toBe('on')
    expect(l(2, 1)?.camera).toBe('off')
  })
  it('guardPostAt：點守衛那一格回他的 G；打倒的、別張圖頁的不是', () => {
    expect(guardPostAt(guards, 'a', 5, 1)).toBe('G1')
    expect(guardPostAt(guards, 'a', 1, 1)).toBeNull()
    expect(guardPostAt(guards, 'b', 5, 1)).toBeNull()
  })
})

describe('0ew-5 lib/keys.ts：副本模式的空白鍵是「等一格」', () => {
  const ctx = { typing: false, dialogOpen: false, canMove: true, inGame: true, onMain: true }
  it('只有主畫面的副本模式給 wait；其餘不給', () => {
    expect(keyAction({ key: ' ' }, { ...ctx, runMode: true })).toEqual({ type: 'wait' })
    expect(keyAction({ key: ' ' }, ctx)).toBeNull()
    expect(keyAction({ key: ' ' }, { ...ctx, runMode: true, onMain: false })).toBeNull()
    expect(keyAction({ key: ' ', repeat: true }, { ...ctx, runMode: true })).toBeNull()
  })
})

describe('0ew-5 主畫面的副本模式', () => {
  it('沒有副本時是城裡的主畫面：沒有抬頭、沒有委託地圖', async () => {
    const { pinia } = setup()
    const h = await html(pinia, MainScreen)
    expect(h).not.toContain('data-run-header')
    expect(h).not.toContain('data-run-board')
  })

  it('選面、選路時：抬頭、委託地圖、狀態列、這裡都在，階段對話框蓋在上面；城裡的街區圖與附近的人收起來', async () => {
    const { pinia, e } = setup()
    await toBranch(e)
    const h = await html(pinia, MainScreen)
    expect(h).toContain('data-run-header')
    expect(h).toContain('data-run-board')
    expect(h).toContain('data-run-status')
    expect(h).toContain('data-run-here')
    expect(h).toContain('data-stage-dialog')
    expect(h).not.toContain('data-block-map')
    // 只有一個名字
    expect(text(h)).toContain(e.commission.view()!.name)
  })

  it('玩的時候（強攻）：對話框收起來、地圖上有 ★、狀態列寫目標與走法、等一格', async () => {
    const { pinia, e } = setup()
    await toBranch(e)
    expect((await e.commission.chooseBranch('assault')).status).toBe('applied')
    const h = await html(pinia, MainScreen)
    expect(h).not.toContain('data-stage-dialog')
    expect(h).toContain('data-layer="star"')
    const t = text(await html(pinia, RunStatusBar))
    expect(t).toContain(e.commission.goal()!.text)
    expect(t).toContain('強攻：被看到就開打')
    expect(await html(pinia, RunStatusBar)).toContain('data-run-wait')
    expect((await e.commission.wait()).status).toBe('applied')
  })

  it('抬頭：警戒條、喘口氣、撤退；點警戒展開的明細元件列出引擎的兩段', async () => {
    const { pinia, e } = setup()
    await toBranch(e)
    const h = await html(pinia, RunHeader)
    for (const k of ['data-run-name', 'data-alert', 'data-breathe', 'data-retreat', 'data-run-stage']) expect(h).toContain(k)
    const parts = { start: [{ why: 'scout', n: 5, text: '踩點時被看到' }], stage: [{ why: 'camera', n: 2, text: '監視器底下走了 1 格' }] } as never
    const a = await html(pinia, AlertBreakdown, { parts })
    expect(a).toContain('data-alert-start')
    expect(a).toContain('踩點時被看到')
    expect(a).toContain('data-alert-stage')
  })

  it('階段對話框（最小版）：選面時列三個面，選路時列分支與「出發」', async () => {
    const { pinia, e } = setup()
    expect((await e.fixer.accept({ id: 'of_ui_a', fixer: 'fx_ui' }, 'cash')).status).toBe('applied')
    expect((await e.fixer.go('of_ui_a')).status).toBe('applied')
    let h = await html(pinia, StageDialog)
    expect(h).toContain('data-faces')
    expect(h.match(/data-face="/g)?.length).toBe(3)
    await e.commission.chooseFace('meat')
    h = await html(pinia, StageDialog)
    expect(h).toContain('data-branches')
    expect(h).toContain('data-enter')
    expect(h).toContain('data-branch="assault"')
  })

  it('這裡：腳下、連動、小隊；站在守衛視線裡時列守衛卡（讀引擎的 guards）', async () => {
    const { pinia, e } = setup()
    await toBranch(e)
    await e.commission.chooseBranch('assault')
    const h = await html(pinia, RunHere)
    expect(h).toContain('data-links')
    expect(h).toContain('小隊') // 0h8：副本模式小隊只放「這裡」一處（左欄不放）
    expect(e.commission.guards().length > 0).toBe(h.includes('data-guard-card'))
  })
})

describe('0go-3 world.blockPlaces：街區裡的店與營業時間', () => {
  it('沒有這塊街區是 []；有設施的列名字、種類名、時間字、現在開不開', () => {
    const { e } = setup()
    expect(e.world.blockPlaces('no_such_block')).toEqual([])
    expect(e.world.blockPlaces('b_ui')).toEqual([])
  })
  it('設施的名字、種類名、營業時間的字與現在開不開都是引擎的設施資料（開不開隨時段變）', async () => {
    const { createPinia, setActivePinia } = await import('pinia')
    const { useEngine } = await import('../../src/stores/engine')
    const { PACK, DRAFT } = await import('./fixtures')
    const extra = {
      id: 'places_ui',
      content: {
        facility_type: [{ id: 'fac_t_clinic', name: '診所' }, { id: 'fac_t_bar', name: '酒吧', hours: { time: ['prime', 'late'] } }],
        district: [{ id: 'pl_d', name: '店區', grade: 1, blocks: ['b_places'] }],
        special_map: [{ id: 'm_pl', kind: 'block', size: [5, 3], sheets: [{ id: 'street', name: '店街', size: [5, 3], layout: ['#F#F#', 'E...#', '#####'], cells: [{ id: 'F1', at: [1, 0], mark: 'F', name: '診所' }, { id: 'F2', at: [3, 0], mark: 'F', name: '酒吧' }, { id: 'E1', at: [0, 1], mark: 'E', name: '西口' }] }] }],
        block: [{ id: 'b_places', district: 'pl_d', name: '店街', kind: 'block', map: 'm_pl', exits: {}, facilities: { F1: { type: 'fac_t_clinic', name: '診所', open: { time: ['afternoon'] } }, F2: { type: 'fac_t_bar', name: '酒吧' } } }],
      },
    }
    setActivePinia(createPinia())
    const e = useEngine()
    e.newGame({ seed: 7, testContent: [PACK, extra as never] })
    expect(e.createCharacter(DRAFT)).toEqual([])
    const rows = e.world.blockPlaces('b_places')
    expect(rows.map(r => [r.name, r.typeName])).toEqual([['診所', '診所'], ['酒吧', '酒吧']])
    expect(rows[0]!.hours).toContain('下午')
    expect(rows[1]!.hours).toContain('黃金時段')
    expect(rows[1]!.hours).toMatch(/\d\d:\d\d/)
    // 開局是上午 08:00：診所（下午）休息中、酒吧（黃金時段～深夜）休息中
    expect(rows.map(r => r.open)).toEqual([false, false])
  })
})
