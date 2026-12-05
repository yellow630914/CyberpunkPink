// 驗收測試：dev/work/UI-STYLE-1.md。店架上帶 style_pick 的東西，加進購物車前選風格；選的進購物車那一列的 styles；背包顯示風格。
import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { ContentPack } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import shopSrc from '../../src/dialogs/ShopDialog.vue?raw'
import { bagEntry, stackStyles } from '../../src/lib/gearView'
import { addRow, rowKey, toCart } from '../../src/lib/lifeView'

// ---- 假資料 ----

type Fx = Record<string, unknown>
const E = [{ id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' }]
const mapOf = (id: string, cells: Fx[]) => ({
  id, kind: 'street', size: [14, 5],
  sheets: [{
    id: 'street', name: '街', size: [14, 5], layout: ['##############', '#F.F.F.......#', 'E.1........2.E', '#............#', '##############'],
    cells: [...cells, ...E], spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [11, 2], cover: 'dense' }],
  }],
})
const MAPS = [
  mapOf('m_t', [{ id: 'F1', at: [1, 1], mark: 'F', name: '雜貨店' }, { id: 'F2', at: [3, 1], mark: 'F', name: '麵攤' }, { id: 'F3', at: [5, 1], mark: 'F', name: '出租屋' }]),
  mapOf('m_u', [{ id: 'F1', at: [1, 1], mark: 'F', name: '空地' }, { id: 'F2', at: [3, 1], mark: 'F', name: '空地二' }, { id: 'F3', at: [5, 1], mark: 'F', name: '空地三' }]),
]
const item = (id: string, name: string, category: string, price: number, extra: Fx = {}): Fx => ({
  id, name, desc: `${name}。`, category, grade: 1, size: 0, legal: 'free', price, tags: ['stock_t'], ...extra,
})
const ITEMS = [
  item('t_bun', '糰糧', 'consumable', 10, { tags: ['stock_t', 'food'] }),
  item('t_gel', '凝膠', 'consumable', 40, { tags: ['stock_t', 'medical'] }),
  item('t_gun', '手槍', 'weapon', 160, { legal: 'register' }),
  item('t_tool', '工具', 'tool', 90),
  item('t_part', '零件', 'part', 120),
  item('t_box', '置物箱', 'misc', 30),
  item('t_swap', '一夜限定', 'toy', 100, { style_pick: { count: 1, from: ['maid', 'idol'] } }),
  item('t_ward', '全息衣櫥', 'toy', 100, { style_pick: { count: 2 } }),
]
const WORLD = {
  special_map: MAPS, facility_type: [{ id: 'fac_shop', name: '商店' }, { id: 'fac_work', name: '打工' }, { id: 'fac_home', name: '住處' }],
  district: [{ id: 'd_t', name: '測試區', grade: 1, price_mult: 1, blocks: ['b_t', 'b_u'] }],
  block: [{
    id: 'b_t', district: 'd_t', name: '測試街', kind: 'block', map: 'm_t', exits: { E2: { to: 'b_u', arrive: 'E1' } },
    facilities: { F1: { type: 'fac_shop', name: '雜貨店' }, F2: { type: 'fac_work', name: '麵攤' }, F3: { type: 'fac_home', name: '出租屋' } },
  }, { id: 'b_u', district: 'd_t', name: '空街', kind: 'block', map: 'm_u', exits: { E1: { to: 'b_t', arrive: 'E2' } }, facilities: { F1: { type: 'fac_shop', name: '空地' }, F2: { type: 'fac_shop', name: '空地二' }, F3: { type: 'fac_shop', name: '空地三' } } }],
}
const PACK: ContentPack = {
  id: 'life_ui_test',
  content: {
    ...WORLD, item: ITEMS,
    shop_type: [
      { id: 'st_cash', name: '現金店', catalog: ['stock_t'], buys: ['stock_t'], grade_max: 3, cash: 'only', scan_registered: false, shop_mult: 1, temper: 0 },
      { id: 'st_both', name: '都收的店', catalog: ['stock_t'], buys: ['stock_t'], grade_max: 3, cash: true, scan_registered: true, shop_mult: 1, temper: 0 },
    ],
    shop: [
      { id: 'shop_cash', type: 'st_cash', name: '現金雜貨', district: 'd_t', block: 'b_t', facility: 'F1' },
      { id: 'shop_both', type: 'st_both', name: '兩種錢的店', district: 'd_t' },
    ],
    style_tag: [{ id: 'maid', name: '女僕' }, { id: 'idol', name: '偶像' }, { id: 'nurse', name: '護士' }],
    tendency_tag: [{ id: 'maid', name: '女僕', axis: 'costume' }, { id: 'idol', name: '偶像', axis: 'costume' }, { id: 'nurse', name: '護士', axis: 'costume' }, { id: 'tg_rel', name: '關係', axis: 'relation' }],
    job: [{
      id: 'job_t', name: '麵攤幫工', facility: 'b_t/F2', district: 'd_t', wage: 10, pay: 'cash',
      stages: [{ name: '洗碗', mult: 1 }, { name: '掌勺', mult: 1.5, need: { hours: 4, affinity: 0 } }],
    }],
    residence: [{ id: 'res_t', name: '出租屋', district: 'd_t', block: 'b_t', facility: 'F3', level: 1, rent: 100, cash_ok: true }],
  } as unknown as ContentPack['content'],
}
const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
type Eng = ReturnType<typeof useEngine>
async function setup() {
  setActivePinia(createPinia())
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK] })
  e.setAi({ useAi: false })
  expect(e.createCharacter(DRAFT)).toEqual([])
  e.ledger([{ op: 'cred', delta: 5000 - e.money.cred }, { op: 'cash', delta: 3000 - e.money.cash }])
  expect((await e.world.arrive('b_t', 'F1')).status).toBe('applied')
  return e
}
const shelfOf = (e: Eng, id: string) => e.trade.view('shop_both')!.shelf.find((r) => r.item === id)

beforeEach(() => setActivePinia(createPinia()))

describe('UI-STYLE-1 買要選風格的東西', () => {
  it('架上那一列帶引擎的 style_pick；可選清單 from 有寫照 from，沒寫是內容裡全部的風格；名字查引擎', async () => {
    const e = await setup()
    const swap = shelfOf(e, 't_swap')!, ward = shelfOf(e, 't_ward')!
    expect(swap.style_pick).toEqual({ count: 1, from: ['maid', 'idol'] })
    expect(ward.style_pick).toEqual({ count: 2 })
    expect(shelfOf(e, 't_bun')?.style_pick).toBeUndefined()
    expect(e.trade.styleChoices(swap.style_pick!)).toEqual([{ id: 'maid', name: '女僕' }, { id: 'idol', name: '偶像' }])
    // 沒寫 from：引擎的風格表全部（規則包帶 23 筆，加上這個測試包的）
    expect(e.trade.styleChoices(ward.style_pick!).map((c) => c.id)).toEqual(expect.arrayContaining(['idol', 'maid', 'nurse']))
  })

  it('同一樣東西選不同風格是兩列，同風格才合併；toCart 帶 styles', () => {
    let rows = addRow([], 'buy', 't_swap', 1, undefined, false, ['maid'])
    rows = addRow(rows, 'buy', 't_swap', 1, undefined, false, ['idol'])
    expect(rows).toHaveLength(2)
    expect(rowKey(rows[0]!)).not.toBe(rowKey(rows[1]!))
    rows = addRow(rows, 'buy', 't_swap', 1, undefined, false, ['maid'])
    expect(rows).toHaveLength(2)
    expect(rows[0]!.qty).toBe(2)
    expect(toCart(rows, 'cash').buy).toEqual([
      { item: 't_swap', qty: 2, styles: ['maid'] }, { item: 't_swap', qty: 1, styles: ['idol'] },
    ])
    expect(toCart(addRow([], 'buy', 't_bun'), 'cash').buy).toEqual([{ item: 't_bun', qty: 1 }])
  })

  it('沒選風格結帳：引擎的 planCheckout 說原因；選了就成，背包的那一疊寫 data.style，名字後面顯示風格', async () => {
    const e = await setup()
    const bad = e.trade.plan('shop_both', toCart(addRow([], 'buy', 't_swap'), 'cash'))
    expect(bad.problems.length).toBeGreaterThan(0)
    expect(bad.problems.join('')).toContain('一夜限定')
    const cart = toCart(addRow([], 'buy', 't_swap', 1, undefined, false, ['maid']), 'cash')
    expect(e.trade.plan('shop_both', cart).problems).toEqual([])
    expect((await e.trade.checkout('shop_both', cart)).status).toBe('applied')
    const stack = e.gear.inventory().find((s) => s.id === 't_swap')!
    expect(stack.data?.style).toBe('maid')
    expect(stackStyles(stack)).toEqual(['maid'])
    expect(bagEntry(e.gear.look, stack).name).toBe('一夜限定（女僕）')
  })

  it('選兩個：data.styles，名字用、隔開', async () => {
    const e = await setup()
    const cart = toCart(addRow([], 'buy', 't_ward', 1, undefined, false, ['maid', 'nurse']), 'cash')
    expect((await e.trade.checkout('shop_both', cart)).status).toBe('applied')
    const stack = e.gear.inventory().find((s) => s.id === 't_ward')!
    expect(stackStyles(stack)).toEqual(['maid', 'nurse'])
    expect(bagEntry(e.gear.look, stack).name).toBe('全息衣櫥（女僕、護士）')
  })

  it('元件：架上與優惠都走選風格的面板；不寫死風格名單', () => {
    expect(shopSrc).toContain('style_pick')
    expect(shopSrc).toContain('data-style-pick')
    expect(shopSrc).toContain('data-style-confirm')
    expect(shopSrc).not.toMatch(/maid|女僕/)
  })
})
