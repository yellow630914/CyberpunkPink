// 白箱第 3 批（W3-R）：features/trade 的退路（洗錢與兌換、帶路、購物車的格式、長期折扣、賣東西）。
// 不變式 4116：見 dev/work/whitebox-3.md。
// 範圍：dev/work/whitebox-plan.md 第 3 批；起點 dev/reports/whitebox/coverage-0.md（trade 分支 90.5%）。
// 規格：TRADE 第 2、3、5、7 節（購物車與結帳、收購、長期折扣、洗錢）；M7-economy-gaps（黑市、帶路、洗錢據點、兌換 0ik）；FIXER 4（付不清時洗錢）。
// 假資料照 tests/features/M7-economy-gaps.test.ts 的組法（只取用得到的）。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, GameState, SpecialMapEntry } from '../../src'
import { ActionBlocked, METER_NONE_KEY } from '../../src'
import { characterFeature } from '../../src/features/character'
import { escortBlock, launderBlock, launderDraft, launderRows, longBlock, planCheckout, sellBlock, tradeFeature } from '../../src/features/trade'
import { arrive, worldFeature } from '../../src/features/world'
import { METER_CONTENT, makeGame, meterFeature, testMeter } from '../../src/testkit'

type Rec = Record<string, any>
const ITEM = (id: string, name: string, o: Rec = {}): Rec => ({ id, name, desc: `${name}。`, category: 'misc', grade: 1, size: 1, legal: 'free', ...o })
const MAP: SpecialMapEntry = {
  id: 'm_street', kind: 'street', size: [14, 5],
  sheets: [{
    id: 'street', name: '街', size: [14, 5], layout: ['##############', '#F.F.F.......#', 'E.1........2.E', '#............#', '##############'],
    cells: [
      { id: 'F1', at: [1, 1], mark: 'F', name: '一號' }, { id: 'F2', at: [3, 1], mark: 'F', name: '二號' }, { id: 'F3', at: [5, 1], mark: 'F', name: '三號' },
      { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' },
    ],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [11, 2], cover: 'dense' }],
  }],
} as never
const PACK = (patch: (c: Record<string, Rec[]>) => void = () => {}): ContentPack => {
  const fac = { F1: { type: 'fac_shop', name: '一號' }, F2: { type: 'fac_shop', name: '二號' }, F3: { type: 'fac_shop', name: '三號' } }
  const c: Record<string, Rec[]> = {
    special_map: [structuredClone(MAP) as unknown as Rec],
    skill: [{ id: 'negotiate', name: '交涉', attr: 'charm', desc: '講價、說服。' }],
    facility_type: [{ id: 'fac_shop', name: '商店' }],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_market'] }],
    block: [{ id: 'b_market', district: 'd_hive', name: '市場', kind: 'block', map: 'm_street', exits: {}, facilities: structuredClone(fac) }],
    item: [ITEM('i_pistol', '手槍', { category: 'weapon', grade: 2, price: 100 }), ITEM('i_med', '醫療包', { category: 'consumable', grade: 1, price: 50 }), ITEM('i_junk', '沒定價的東西', { category: 'consumable' })],
    shop_type: [
      { id: 't_black', name: '黑市', catalog: ['weapon', 'consumable'], buys: ['weapon', 'consumable'], grade_max: 5, cash: 'only', shop_mult: 1, temper: 0, black: true },
      { id: 't_gen', name: '雜貨店', catalog: ['weapon', 'consumable'], buys: ['weapon'], grade_max: 3, cash: true, shop_mult: 1, temper: 0 },
    ],
    shop: [
      { id: 's_black', type: 't_black', name: '夜港黑市', district: 'd_hive', block: 'b_market', facility: 'F1', owner: 'npc_ann', fixed: ['i_pistol'] },
      { id: 's_ex', type: 't_gen', name: '兌換攤', district: 'd_hive', block: 'b_market', facility: 'F2', owner: 'npc_ann', launder: 'night_ex', fixed: ['i_pistol', 'i_med'] },
      { id: 's_noowner', type: 't_gen', name: '無人攤', district: 'd_hive', block: 'b_market', facility: 'F3', fixed: ['i_med'] },
    ],
    trade_rule: [{
      id: 'default', launder: {
        night_ex: { name: '夜間兌換窗口', fee: 0.1, cap: 1000, exchange: true, hours: [22, 4] },
        ghost: { name: '沒有店面的據點', fee: 0.2, cap: 500, exchange: true },
      },
    }],
  }
  patch(c)
  return { id: 'wb3_trade', content: c as unknown as ContentPack['content'] }
}
const METERS = [
  testMeter({ kind: 'favor', owner: 't', name: '好感', min: -100, max: 100, keyed: 'faction' }),
  testMeter({ kind: 'hostility', owner: 't', name: '敵對值', keyed: 'faction' }),
  testMeter({ kind: 'affinity', owner: 't', name: '親密度', keyed: 'npc', min: -100, max: 100 }),
  testMeter({ kind: 'rep', owner: 't', name: '街頭信譽', min: 0, max: 100, start: 0, keyed: 'none' }),
]
const mk = (o: { time?: GameState['time']; features?: Feature[]; money?: { cred: number; cash: number } } = {}) => makeGame({
  features: [meterFeature(...METERS), characterFeature, worldFeature, tradeFeature, ...(o.features ?? [])], content: [METER_CONTENT, PACK()], seed: 7,
  pc: { hp: 40, attrs: { charm: 10 }, skills: { negotiate: 3 } } as never,
  patch: { time: o.time ?? { day: 3, hour: 23, minute: 0 }, money: o.money ?? { cred: 5000, cash: 5000 } } as never,
}).game
type G = ReturnType<typeof mk>
const standAt = (g: G, fac: string): void => { g.commit(arrive(g.k, g.state, 'b_market', fac)) }

// ===================================================================================================================

describe('W3-R1 兌換窗口（M7-economy-gaps 洗錢據點；0ik exchange：句子寫「換」「兌換」）', () => {
  it('營業時間跨午夜（22～4）：23 點開、10 點不開，原因寫時段', () => {
    const g = mk()
    standAt(g, 'F2')
    expect(launderBlock(g.k, g.state, { site: 'night_ex', to: 'cash', amount: 100 })).toBeNull()
    const h = mk({ time: { day: 3, hour: 10, minute: 0 } })
    standAt(h, 'F2')
    expect(launderBlock(h.k, h.state, { site: 'night_ex', to: 'cash', amount: 100 })).toBe('夜間兌換窗口只在 22:00～4:00 做。')
    const e = mk({ time: { day: 3, hour: 3, minute: 0 } })
    standAt(e, 'F2')
    expect(launderBlock(e.k, e.state, { site: 'night_ex', to: 'cash', amount: 100 })).toBeNull()
  })
  it('超過這一週的上限、帳戶不夠：句子用「換」', () => {
    const g = mk({ money: { cred: 50, cash: 5000 } })
    standAt(g, 'F2')
    expect(launderBlock(g.k, g.state, { site: 'night_ex', to: 'cash', amount: 1001 })).toBe('夜間兌換窗口這一週還能換 1,000（上限 1,000）。')
    expect(launderBlock(g.k, g.state, { site: 'night_ex', to: 'cash', amount: 100 })).toBe('帳戶不夠：要換 100，你只有 50。')
  })
  it('兌換的報告寫「兌換」、抽一成；這一週的累計記下來', () => {
    const g = mk()
    standAt(g, 'F2')
    const d = launderDraft(g.k, g.state, { site: 'night_ex', to: 'cash', amount: 300 })
    expect(d.outcome.summary).toBe('在夜間兌換窗口兌換：帳戶 300 換成現金晶片 270（抽成 30）。')
    g.commit(d)
    expect(g.state.money).toEqual({ cred: 4700, cash: 5270 })
    expect(launderRows(g.k, g.state).find((r) => r.id === 'night_ex')!.used).toBe(300)
  })
  it('沒有店面的據點：「現在沒有開張的店面，換不了。」；不認得的據點、金額不是正整數、方向不對都擋', () => {
    const g = mk()
    standAt(g, 'F2')
    expect(launderBlock(g.k, g.state, { site: 'ghost', to: 'cash', amount: 10 })).toBe('沒有店面的據點現在沒有開張的店面，換不了。')
    expect(launderBlock(g.k, g.state, { site: 'nope', to: 'cash', amount: 10 })).toBe('沒有「nope」這個洗錢據點。')
    expect(launderBlock(g.k, g.state, { site: 'night_ex', to: 'cash', amount: 0 })).toBe('金額要是 1 以上的整數。')
    expect(launderBlock(g.k, g.state, { site: 'night_ex', to: 'coin' as never, amount: 10 })).toBe('要選洗成什麼：帳上的錢（cred）或現金晶片（cash）。')
    expect(() => launderDraft(g.k, g.state, { site: 'ghost', to: 'cash', amount: 10 })).toThrow(ActionBlocked)
  })
  it('戰鬥中：「戰鬥中不能洗錢或兌換。」；長期折扣「戰鬥中不能談。」', () => {
    const g = mk()
    standAt(g, 'F2')
    g.state.battle = { id: 'b1' } as never
    expect(launderBlock(g.k, g.state, { site: 'night_ex', to: 'cash', amount: 10 })).toBe('戰鬥中不能洗錢或兌換。')
    expect(longBlock(g.k, g.state, 's_ex')).toBe('戰鬥中不能談。')
  })
})

describe('W3-R2 黑市帶路（M7-economy-gaps：請中間人帶路用掉一個欠你的人情）', () => {
  it('信譽不夠、沒有人註冊人情的條件：「現在沒有人情可以用。」', () => {
    const g = mk({ time: { day: 3, hour: 10, minute: 0 } })
    ;(g.state.meters.rep ??= {})[METER_NONE_KEY] = 0
    expect(escortBlock(g.k, g.state, 's_black')).toBe('現在沒有人情可以用。')
    expect(escortBlock(g.k, g.state, 's_ex')).toBe('兌換攤不是黑市，不用人帶。')
    expect(escortBlock(g.k, g.state, 's_nope')).toBe('沒有 s_nope 這間店。')
  })
})

describe('W3-R3 長期折扣（TRADE 第 5 節）：沒有店主的店談不了', () => {
  it('沒有店主 → 「無人攤沒有店主，沒有人可以談長期折扣。」；查不到店', () => {
    const g = mk({ time: { day: 3, hour: 10, minute: 0 } })
    standAt(g, 'F3')
    expect(longBlock(g.k, g.state, 's_noowner')).toBe('無人攤沒有店主，沒有人可以談長期折扣。')
    expect(longBlock(g.k, g.state, 's_nope')).toBe('沒有 s_nope 這間店。')
  })
})

describe('W3-R4 購物車的格式（TRADE 第 2 節；checkout.ts merge）', () => {
  it('一列沒有寫東西、數量不是正整數、買的那一列寫 uid、賣的那一列寫 deal：每一列各一句', () => {
    const g = mk({ time: { day: 3, hour: 10, minute: 0 } })
    standAt(g, 'F2')
    const plan = planCheckout(g.k, g.state, 's_ex', {
      pay: 'cash',
      buy: [{ qty: 1 } as never, 'x' as never, { item: 'i_med', qty: 0 }, { item: 'i_pistol', qty: 1, uid: 'u1' } as never],
      sell: [{ item: 'i_med', qty: 1, deal: true } as never],
    })
    expect(plan.problems).toEqual(expect.arrayContaining([
      '購物車裡有一列沒有寫是哪樣東西。',
      'i_med 的數量要是 1 以上的整數。',
      'i_pistol 的 uid 只有賣帶記號的那一件時才寫，要是非空的字串。',
      'i_med 的 deal 只有買的時候才寫，要是 true 或 false。',
    ]))
    expect(plan.problems.filter((p) => p === '購物車裡有一列沒有寫是哪樣東西。')).toHaveLength(2)
  })
})

describe('W3-R5 賣東西（TRADE 3.3 節）：沒定價、不收這一類、沒有這樣東西', () => {
  it('各一句', () => {
    const g = mk({ time: { day: 3, hour: 10, minute: 0 } })
    standAt(g, 'F2')
    g.state.inventory.push({ id: 'i_junk', qty: 1 }, { id: 'i_med', qty: 1 })
    expect(sellBlock(g.k, g.state, 's_ex', 'i_junk')).toBe('沒定價的東西沒有定價，店不收。')
    expect(sellBlock(g.k, g.state, 's_ex', 'i_med')).toBe('這種店（雜貨店）不收醫療包這一類的東西。')
    expect(sellBlock(g.k, g.state, 's_ex', 'i_nope')).toBe('沒有 i_nope 這樣東西。')
    expect(sellBlock(g.k, g.state, 's_nope', 'i_med')).toBe('沒有 s_nope 這間店。')
  })
})
