// 白箱 S5b：家園真的擺一件家具、戰敗之後的三選一、委託與其他小整理（ui/src/lib）。只加測試、不改程式。
// 規格：UI 7.4、12 節；COMBAT_SYSTEM 8.4 節；COMMISSION。報告：dev/reports/whitebox/S5b.md。
import { nextTick } from 'vue'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import pack from '../../../engine/packs/base/pack.json'
import { mountHeadless } from '../helpers/headlessMount'
import { useEngine } from '../../src/stores/engine'
import { useUi } from '../../src/stores/ui'
import { useHomeBoard } from '../../src/lib/useHomeBoard'
import { useBattle } from '../../src/lib/useBattle'
import { useCutDraft } from '../../src/lib/useCutDraft'
import { footOf, homeCellOf, leftText, comfortRows, furnIcon, useOptions } from '../../src/lib/homeView'
import * as CV from '../../src/lib/commissionView'
import * as A from '../../src/lib/awayView'
import { chainLayout, stepsOf } from '../../src/lib/chainView'
import { lastCommissionAction, routeOnRunEnd } from '../../src/lib/runMode'
import { richText } from '../../src/lib/skillView'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
const c = (o: unknown): never => o as never
const content = (pack as unknown as { content: Record<string, Array<Record<string, any>>> }).content
const DRAFT = { name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' }, attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 }, skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'tough'] }

describe('接真的引擎', () => {
  let pinia: Pinia; let e: ReturnType<typeof useEngine>
  beforeEach(() => { pinia = createPinia(); setActivePinia(pinia); e = useEngine(); expect(e.newGame({ seed: 5, draft: DRAFT } as never)).toEqual([]) })
  const mount = async <T,>(f: () => T) => {
    const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { render: () => null } }] }); await r.push('/combat')
    const h = mountHeadless({ setup() { return { b: f() } }, render: () => null } as never, {}, [pinia, r] as never)
    return { b: h.setup().b as T, h, r }
  }
  it('家園：新家具從背包擺進去、預覽和真的放一致、移動、轉向、收回背包；數量不多不少（UI 12 節）', async () => {
    const f = content.item!.find((i) => i.furniture?.function === 'decor')!
    expect(e.commit({ summary: '家具', changes: [{ op: 'item', id: f.id, qty: 1 }] as never })).toBeNull()
    const ui = useUi(pinia); ui.homeOpen = true
    const { b, h } = await mount(() => useHomeBoard()); b.switchMode('build')
    const bag = () => e.home.bag().filter((x) => x.item === f.id).reduce((n, x) => n + x.qty, 0)
    expect(bag()).toBe(1); const row = e.home.bag().find((x) => x.item === f.id)!
    b.startPlace({ kind: 'new', item: row.item, ...(row.stack ? { stack: row.stack } : {}), name: row.name, w: row.w, h: row.h } as never)
    const spots: Array<{ x: number; y: number }> = []
    for (let y = 0; y < b.sheet!.h; y++) for (let x = 0; x < b.sheet!.w; x++) { b.hover = { x, y }; if (b.ghostReason === null) spots.push({ x, y }); else expect(b.ghostReason).toMatch(/。$/) }
    expect(spots.length).toBeGreaterThan(1)
    const n0 = b.furn.length; b.onCell(spots[0]!); await vi.waitFor(() => expect(b.placing).toBeNull())
    expect([b.furn.length, bag(), b.lastReason]).toEqual([n0 + 1, 0, null])
    b.onCell(spots[0]!); const uid = b.selFurn!.uid; expect(b.selFurn!.item).toBe(f.id)
    b.startMove(); const to = spots.at(-1)!; b.hover = to; if (b.ghostReason === null) { b.onEnter(); await vi.waitFor(() => expect(b.placing).toBeNull()); expect(b.furn.find((x) => x.uid === uid)).toMatchObject(to) } else b.placing = null
    b.selected = uid; await b.rotate(); expect(b.lastReason === null || b.lastReason.length > 0).toBe(true)
    b.selected = uid; await b.putAway(); expect([b.furn.length, bag(), b.selected]).toEqual([n0, 1, null]); expect(h.errors).toEqual([]); h.unmount()
  })
  it('戰敗：投降之後留在戰敗面板；重來回到開場、紀錄重建；重來再輸一次也走得通（COMBAT_SYSTEM 8.4 節）', async () => {
    e.startBattle({ grade: 1, cover: 'medium', allies: [{ from: 'actor', id: e.state.pc! }], foes: [0, 1].map(() => ({ from: 'enemy', id: 'en_hz_patrol', grade: 1 })), origin: { place: '巷子', escapable: true } } as never)
    const { b: bt, h, r } = await mount(() => useBattle({ from: () => '/x', fast: () => true, enc: () => undefined, fallback: false }))
    const mine = () => vi.waitFor(() => expect(bt.myTurn.value || bt.over.value).toBe(true), 5000)
    const give = async () => { await mine(); const a = bt.options.value!.actions.find((x) => x.id === 'surrender')!; expect(a.ok).toBe(true); bt.fire(a); await nextTick(); await bt.settle() }
    await give(); expect([e.inBattle, !!e.pendingDefeat, r.currentRoute.value.path]).toEqual([false, true, '/combat'])
    bt.retry(); expect([e.inBattle, e.pendingDefeat ? 1 : 0, bt.hint.value]).toEqual([true, 0, '']); expect(bt.lines.value.length).toBeGreaterThan(0)
    await give(); expect(e.pendingDefeat).toBeTruthy()
    bt.stage(); if (!bt.hint.value) await vi.waitFor(() => expect(r.currentRoute.value.path).not.toBe('/combat'))
    expect(h.errors).toEqual([]); h.unmount()
  }, 60000)
  it('剪片草稿：素材庫是空的時候不丟錯、剪不了有原因（MEDIA）', async () => {
    const said = vi.spyOn(useUi(pinia), 'toast'); const d = useCutDraft()
    expect(d.parts).toEqual([]); expect(d.reason).toBeTruthy(); expect(await d.cut()).toBe(false); expect(said).toHaveBeenCalled(); await d.judge(); d.chooseAngle('zz'); said.mockRestore()
  })
})

describe('委託、派工、任務鏈、家園的小整理', () => {
  it('步驟、連動、輔助那一行、報酬那一行（UI 7.4 節）', () => {
    expect((['face', 'branch', 'play', 'done'] as const).map((s) => CV.stepPips(s as never).map((x) => x.state[0]).join(''))).toEqual(['ntttt', 'ddntt', 'dddnt', 'ddddn'])
    expect([CV.gradeRoman(0), CV.gradeRoman(9), CV.scaleName(null), CV.scaleName('zz'), CV.branchChar('zz'), CV.linkKind('zz'), CV.hoursOf(90), CV.hoursOf(0)]).toEqual(['0', 'V', '？', 'zz', '？', { name: 'zz', tone: 'gold' }, '90 分鐘', '0 小時'])
    const l = (o: object) => CV.linkWhere(c({ from: 1, stage: 2, face: 'meat', used: false, route_stages: [], opinion_stages: [], ...o }))
    expect([l({}).includes('用掉'), l({ used: true }).endsWith('（用掉了）'), l({ used: true, route_stages: [1, 3] }).includes('第 3 階段還能借')]).toEqual([false, true, true])
    const a = (o: object) => CV.auxLine(c({ face: 'net', roller: 'a', skill: 's', roll: { natural: 10, parts: [{ value: 0 }, { value: 3 }, { value: -2 }], total: 11, dc: 12 }, people: ['a'], outcome: 'fail', ...o }), (x) => x.toUpperCase(), (x) => x, (x) => x)
    expect(a({})).toContain('骰 10 + 3 − 2 = 11，對 12 → 失敗'); expect(a({ link: '門', people: ['a', 'b'], injured: 'b' })).toMatch(/（在場：A、B） → 拿到連動「門」；B受傷了$/); expect(a({ outcome: 'zz', roll: { natural: 1, parts: [], total: 1, dc: 2 } })).toContain('骰 1 = 1，對 2 → zz')
    const p = (o: object) => CV.payLine({ reward: 1200, pct: 0, advance: 0, balance: 1200, ...o })
    expect([p({}), p({ advance: 300, pct: 25, balance: 900, rating_bonus: { S: 0.2, C: -0.1, B: 0 } })]).toEqual(['報酬 C$1,200：沒有預付，做完才入帳；不看評價。', '報酬 C$1,200：接下就先付 25%（C$300），尾款 C$900；做完看評價加減（S +20%、C −10%）。'])
  })
  it('這一趟結束去哪、最新的委託報告', () => {
    expect([lastCommissionAction([]), lastCommissionAction([{ action: 'commission.finish' }, { action: 'commission.breathe' }, {}, { action: 'x' }]), routeOnRunEnd(null, null, 'commission.finish', 'j'), routeOnRunEnd('a', 'b', 'commission.finish', 'j'), routeOnRunEnd('a', null, 'x', 'j')]).toEqual([null, 'commission.finish', null, null, null]); expect(routeOnRunEnd('a', null, 'commission.failed', 'j')).toBeTruthy()
  })
  it('派工：契約分帳、還沒派、上一週什麼都沒帶回來', () => {
    expect([A.termsText({ terms: null } as never), A.termsText(c({ terms: { label: '甲', fee_share: null } })), A.termsText(c({ terms: { label: '甲', fee_share: 0.255 } }), '他'), A.awayStatusText(c({ out: null })), A.openJobs(c({ jobs: [] }))]).toEqual([null, '照契約（甲）', '照契約分帳（他拿 26%）', null, 0])
    expect(A.lastText(c({ name: '麥', job_name: '跑腿', roll: 3, total: 5, dc: 10, outcome: 'fail' }))).toMatchObject({ head: '麥去跑腿', roll: '擲 3（合計 5）對 DC 10', brought: null, trouble: null }); expect(A.lastText(c({ outcome: 'fail', trouble: 'zz_x' })).trouble).toBe('zz_x')
    expect(A.jobRowTexts(c({ graded: false, rows: [{ grade: 2, chance: 0 }] }))[0]!.label).toBe('')
  })
  it('流程圖：沒有步驟、指到不存在的步驟、分支沒有去處', () => {
    expect(chainLayout([])).toMatchObject({ cols: 1, rows: 1 })
    const s = stepsOf(c({ steps: [{ id: 'a', kind: 'run', run: 'r', branch: { ok: ['b'], no: [] } }, { id: 'b', kind: 'ai', task: 't', needs: ['a', 'zz'], when: 'w', mode: 'm' }, { id: 'c', kind: 'apply', needs: ['b'] }] }))
    expect(s.map((x) => [x.n, x.deps, x.note])).toEqual([['r', [], '分支：ok → b；no → （沒有）'], ['t', [1], '條件：w。模式：m'], ['套用', [2], undefined]]); expect(chainLayout(s)).toMatchObject({ level: [0, 1, 2], cols: 3, rows: 1 })
  })
  it('家園小整理與粗體字：時間、轉向、格子、舒適度、同一件只列一次、星號沒成對', () => {
    expect([0, 1, 59, 60, 61, 1439, 1440, 1441].map(leftText)).toEqual(['1 分鐘', '1 分鐘', '59 分鐘', '1 小時', '2 小時', '24 小時', '1 天', '2 天'])
    expect([footOf(1, 2, 90), footOf(1, 2, 180), furnIcon([]), furnIcon(['zz', 'bed'])]).toEqual([{ w: 2, h: 1 }, { w: 1, h: 2 }, 'ic-cargo', 'ic-fac_hotel'])
    expect([homeCellOf(null, null, []).kind, homeCellOf('window', 'a', []).kind, homeCellOf('entry', null, []).title, homeCellOf('floor', 'z', ['a']).tint, homeCellOf('floor', 'a', ['a']).tint]).toEqual(['void', 'wall', '大門', undefined, 'var(--b)'])
    const r = comfortRows({ furniture: 1, sets: 0, bedrooms: 0, built: 0, people: 0, crowding: 2, total: -1 }); expect([r.find((x) => x.key === 'crowding')!.value, r.at(-1)!.value]).toEqual(['−2', '-1'])
    const u = { id: 'sleep', furniture: 'f', item: null, name: '床' }; expect(useOptions([u, u, { ...u, id: 'zz' }], { reason: () => null, run: () => {} }).length).toBe(1)
    expect([richText(''), richText('a**b**c').map((x) => x.bold), richText('a**b').map((x) => x.bold)]).toEqual([[], [false, true, false], [false, false]])
  })
})
