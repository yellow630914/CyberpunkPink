// v0.1.8 F2（dev/work/triage-r55.md）的畫面測試：請教的學費與付法、車裡的數量上限、每週帳單等戰鬥與戰敗、世界包整列、選了對象之後用不上的用法。
// 規則都在引擎（引擎那一半在 engine/tests/features/fix-v018-f2.test.ts）；這裡看畫面有沒有照引擎給的畫。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp, nextTick } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { BattlePick, ContentPack } from '@engine/src'
import { FakeProvider } from '@engine/src'
import { makeActor } from '@engine/src/testkit'
import { useEngine } from '../../src/stores/engine'
import MoreTextBar from '../../src/components/MoreTextBar.vue'
import IllustrateBar from '../../src/components/image/IllustrateBar.vue'
import TeachPanel from '../../src/components/TeachPanel.vue'
import ShopDialog from '../../src/dialogs/ShopDialog.vue'
import appSrc from '../../src/App.vue?raw'
import newGameSrc from '../../src/screens/NewGameScreen.vue?raw'
import { pickFlow } from '../../src/lib/battlePicks'
import { popupsWait } from '../../src/lib/popupGate'
import { DRAFT } from '../commission/fixtures'
import { mountHeadless } from '../helpers/headlessMount'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
beforeEach(() => setActivePinia(createPinia()))

const PACK = { id: 'f2_ui', content: {
  special_map: [{ id: 'm_f2', kind: 'street', size: [10, 5], sheets: [{
    id: 'street', name: '街', size: [10, 5], layout: ['##########', '#F.......#', 'E.1....2.E', '#........#', '##########'],
    cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '一號' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' }],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
  }] }],
  facility_type: [{ id: 'fac_shop', name: '商店' }],
  district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_street'] }],
  block: [{ id: 'b_street', district: 'd_hive', name: '店街', kind: 'block', map: 'm_f2', exits: {}, facilities: { F1: { type: 'fac_shop', name: '雜貨店' } } }],
  item: [{ id: 't_box', name: '置物箱', desc: '置物箱。', category: 'misc', grade: 1, size: 0, legal: 'free', price: 30, tags: ['stock_t'] }],
  shop_type: [{ id: 'st_t', name: '雜貨', catalog: ['stock_t'], buys: ['stock_t'], grade_max: 3, cash: true, scan_registered: false, shop_mult: 1, temper: 0 }],
  shop: [{ id: 'shop_t', type: 'st_t', name: '雜貨', district: 'd_hive', block: 'b_street', facility: 'F1' }],
} } as unknown as ContentPack

function setup(cred = 9000, cash = 9000) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed: 5, draft: DRAFT as never, testContent: [PACK] })).toEqual([])
  e.setAi({ useAi: false })
  e.ledger([{ op: 'cred', delta: cred - e.money.cred }, { op: 'cash', delta: cash - e.money.cash }])
  return { pinia, e }
}
async function html(pinia: ReturnType<typeof createPinia>, comp: object, props: Record<string, unknown>): Promise<string> {
  const app = createSSRApp(comp, props)
  app.use(pinia)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}

describe('不變式 5102：請教畫的是真的會扣的那一種錢；付過之後不列付法', () => {
  const ready = (cred: number, cash: number) => {
    const s = setup(cred, cash)
    const pc = s.e.pc!.id
    expect(s.e.commit({ summary: '喬', changes: [
      { op: 'actor.add', actor: makeActor({ id: 'r_joe', name: '喬', role: 'npc', skills: { firearms: 6 } }) }, { op: 'party', id: 'r_joe' },
      { op: 'actor.skill', id: pc, skill: 'firearms', delta: 4 - (s.e.pc!.skills.firearms ?? 0) },
    ] as never })).toBeNull()
    return s
  }
  const tuition = (h: string): string => h.slice(h.indexOf('data-pay="tuition"'), h.indexOf('data-pay="tuition"') + 700)

  it('帳戶夠畫帳戶、帳戶不夠畫現金；上過第一堂之後付法那一區不見、上課的按鈕亮著', async () => {
    const a = ready(9000, 9000)
    const kindOf = (h: string): string[] => ['帳戶', '現金'].filter((x) => tuition(h).split('</button>')[0]!.includes(x))
    expect(kindOf(await html(a.pinia, TeachPanel, { npc: 'r_joe' }))).toEqual(['帳戶'])
    const { pinia, e } = ready(0, 9000)
    expect(kindOf(await html(pinia, TeachPanel, { npc: 'r_joe' }))).toEqual(['現金'])
    expect(e.training.lesson({ skill: 'firearms', from: { npc: 'r_joe' }, pay: 'tuition' })).toBeNull()
    e.ledger([{ op: 'cash', delta: -e.money.cash }])
    const h = await html(pinia, TeachPanel, { npc: 'r_joe' })
    expect(h).toContain('data-lesson-go')
    expect(h).not.toContain('data-pay=')
    expect(h.match(/<button[^>]*data-lesson-go[^>]*>/)![0]).not.toContain('aria-disabled="true"')
  })
})

describe('不變式 5103：車裡不能超過架上剩的與背包裡有的', () => {
  it('賣：背包裡的都放進車了就灰掉，原因是引擎的；買同樣', async () => {
    const { pinia, e } = setup()
    expect(e.commit({ summary: '給東西', changes: [{ op: 'item', id: 't_box', qty: 2 }] as never })).toBeNull()
    expect((await e.world.arrive('b_street', 'F1')).status).toBe('applied')
    expect(e.trade.countBlock('shop_t', 'sell', 't_box', 2)).toBeNull()
    expect(e.trade.countBlock('shop_t', 'sell', 't_box', 3)).toBe('背包裡能賣的置物箱只有 2 個。')
    const left = e.trade.view('shop_t')!.shelf.find((r) => r.item === 't_box')!.left
    const h = mountHeadless(ShopDialog, { entryId: 1, shopId: 'shop_t' }, [pinia])
    const s = h.setup()
    expect(s.moreWhy('sell', 't_box')).toBeNull()
    s.addSell('t_box'); s.addSell('t_box')
    expect(s.moreWhy('sell', 't_box')).toBe('背包裡能賣的置物箱只有 2 個。')
    expect(s.moreWhy('buy', 't_box')).toBeNull()
    for (let i = 0; i < left; i++) s.addBuy('t_box')
    expect(s.moreWhy('buy', 't_box')).toBe(`置物箱今天只剩 ${left} 個。`)
    h.unmount()
  })
})

describe('不變式 5104：自動跳出的視窗等戰鬥、戰敗、場景結束', () => {
  const eng = (o: { inBattle?: boolean; pendingDefeat?: unknown; active?: boolean; debrief?: unknown } = {}) =>
    ({ inBattle: o.inBattle ?? false, pendingDefeat: o.pendingDefeat ?? null, scene: { active: () => o.active ?? false, debrief: () => o.debrief ?? null } })
  it('平常不等；戰鬥中、等著選戰敗、場景與回顧、還在戰鬥那一頁都等', () => {
    expect(popupsWait(eng(), '/')).toBe(false)
    for (const o of [{ inBattle: true }, { pendingDefeat: {} }, { active: true }, { debrief: {} }]) expect(popupsWait(eng(o), '/'), JSON.stringify(o)).toBe(true)
    for (const p of ['/combat', '/netcombat', '/opinion', '/scene']) expect(popupsWait(eng(), p), p).toBe(true)
  })
  it('App 的帳單與擋路的待處理都經過這一條', () => {
    expect(appSrc.match(/ui\.open\('bills'/g)).toHaveLength(1)
    expect(appSrc).toMatch(/if \(due === null \|\| wait\) return/)
    expect(appSrc).toMatch(/if \(t\?\.dialog && wait\) continue/)
  })
})

describe('不變式 5105：世界包點整列等於按開關', () => {
  it('列上接 toggle；右邊那一塊不往上傳', () => {
    expect(newGameSrc).toMatch(/class="prow tap"[^>]*:data-pack-row="p\.id" @click="toggle\(p\.id\)"/)
    expect(newGameSrc).toMatch(/<span class="rowacts" @click\.stop>/)
  })
})

describe('不變式 5106：選了對象之後用不上的用法灰掉、寫原因', () => {
  const picks = [{ key: 'choice', label: '用法', kind: 'list', options: [
    { value: 'vent', label: '排感載', blocks: [] },
    { value: 'fix', label: '修構裝', blocks: [], for: [{ unit: 'a2' }], off: [{ target: { unit: 'a3' }, blocks: ['喬沒有破損的構裝。'] }] },
    { value: 'other', label: '別的', blocks: [], for: [{ unit: 'a2' }] },
  ] }] as unknown as BattlePick[]
  const rows = (unit: string): Array<[string, string | null]> => {
    const v = pickFlow({ id: 'x', name: 'x', picks, targets: [], target: 'ally', ok: true, blocks: [] } as never, { target: { unit }, pick: {} } as never)
    return v.picks[0]!.options.map((o) => [o.value as string, o.reason])
  }
  it('有原因的照列、灰掉；沒寫原因的照舊不列；用得上的人全部亮著', () => {
    expect(rows('a3')).toEqual([['vent', null], ['fix', '喬沒有破損的構裝。']])
    expect(rows('a2')).toEqual([['vent', null], ['fix', null], ['other', null]])
  })
  it('還沒選目標、誰都用不上的：先灰掉，寫每個人的原因；有人用得上就亮著', () => {
    const none = structuredClone(picks) as unknown as Array<{ options: Array<Record<string, unknown>> }>
    Object.assign(none[0]!.options[1]!, { for: [], off: [{ target: { unit: 'a2' }, blocks: ['雷沒有破損的構裝。'] }, { target: { unit: 'a3' }, blocks: ['喬沒有破損的構裝。'] }] })
    const view = (p: unknown): Array<string | null> => pickFlow({ id: 'x', name: 'x', picks: p, targets: [], target: 'ally', ok: true, blocks: [] } as never, { target: null, pick: {} }).picks[0]!.options.map((o) => o.reason)
    expect(view(none)).toEqual([null, '雷沒有破損的構裝。\n喬沒有破損的構裝。', null])
    expect(view(picks)).toEqual([null, null, null])
  })
})

describe('不變式 5107：紀錄上展開的小選單，回退之後收起來', () => {
  it('前一則的選單開著、回退掉最後一則：變成最後一則的那一則，選單是收著的', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    expect(e.newGame({ seed: 5, draft: DRAFT as never, testContent: [PACK], testProvider: new FakeProvider() })).toEqual([])
    e.setAi({ useAi: true })
    const id = (await e.act({ kind: 'free', text: '我四處看看' })).reports[0]!.id
    const last = (await e.act({ kind: 'free', text: '我再看看' })).reports[0]!.id
    const bars = [mountHeadless(MoreTextBar, { reportId: id }, [pinia]), mountHeadless(IllustrateBar, { reportId: id, paragraphs: 1 }, [pinia])]
    for (const b of bars) b.setup().open = true
    await nextTick()
    expect(bars.map((b) => b.setup().open)).toEqual([true, true])
    expect(e.undo()).toBe(true)
    await nextTick()
    expect([e.log.some((r) => r.id === last), e.log.at(-1)!.id === id || e.log[0]!.id === id]).toEqual([false, true])
    expect(bars.map((b) => b.setup().open)).toEqual([false, false])
    for (const b of bars) b.unmount()
  })
})
