// 0ij-A（0ct 後續剩下的 ①③④；dev/work/0ij-a.md 第三節的不變式，編號待總指揮統一）。
// ① 條件店 shop.requires：冠冕區的網內接待處、黑泉禮拜亭後堂、特攻姬聚會場、員工福利社（9 間）；不成立進不去、原因寫缺什麼。
// ③ 許可的構裝買的時候查執照（shop_type.scan_permit；執照是帶 license 標籤的東西）；二手收購（0ip-B 已有，這裡補規則的驗證）。
// ④ 訂做（order_days）、預約（reserve_dc）、原廠保固（warranty）、老攤（bug_die）、換櫥窗（showcase）。
// 讀正式包（engine/packs/base/pack.json）；引擎的用法與 0ct 同一包。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { GameState } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { makeGame } from '../../src/testkit'
import {
  bugRolls, buyBlock, checkout, deliverDraft, pendingOrders, requiresBlock, reserveBlockNow, reserveDraft, reserveState, sellPrices, shopBlock, shopProblems, shopView, stockOf, tradeOf,
  warrantyOf, weekOf, windowDaysLeft, windowLimited,
} from '../../src/features/trade'
import { tradeChange } from '../../src/features/trade/model'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })

const PACK_PATH = process.env.CPP_0CR_PACK ?? fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const C = (JSON.parse(readFileSync(PACK_PATH, 'utf8')) as { content: Record<string, Rec[]> }).content
const list = (kind: string): Rec[] => (Array.isArray(C[kind]) ? C[kind]! : [])
const shop = (id: string): Rec => list('shop').find((s) => s.id === id)!
const MINUTES_PER_DAY = 1440

let g: ReturnType<typeof makeGame>['game']
beforeAll(() => {
  g = makeGame({ scenario: 'specialist', features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never }).game
})

interface Setup { block: string; hour?: number; weekday?: number; favor?: Record<string, number>; flags?: string[]; inv?: string[]; cred?: number }
/** 把 g.state 擺成「人站在這一塊、帶這些東西、好感這樣」；訂單等 trade 的紀錄清掉。 */
const prep = (o: Setup): GameState => {
  const b = list('block').find((x) => x.id === o.block)!
  const s = g.state
  s.location = { ...s.location, district: b.district, block: o.block }
  const wd = ((s.time.day % 7) + 7) % 7
  const day = o.weekday === undefined ? s.time.day : s.time.day + ((o.weekday - wd + 7) % 7)
  s.time = { ...s.time, day, hour: o.hour ?? 12, minute: 0 }
  s.money = { cred: o.cred ?? 1_000_000, cash: 0 }
  s.meters = { ...s.meters, favor: { ...(o.favor ?? {}) } }
  s.flags = Object.fromEntries((o.flags ?? []).map((f) => [f, true]))
  s.inventory = (o.inv ?? []).map((id) => ({ id, qty: 1 })) as GameState['inventory']
  const { trade: _t, ...rest } = (s.ext ?? {}) as Record<string, unknown>
  s.ext = rest as GameState['ext']
  return s
}
const buy = (shopId: string, item: string, qty = 1) => g.commit(checkout(g.k, g.state, shopId, { buy: [{ item, qty }], pay: 'cred' }))
const advance = (minutes: number) => g.commit({ kind: 'action', action: 'test.wait', location: { district: 'test', block: 'empty_room' }, party: [], timeline: [], changes: [{ op: 'time', minutes }], outcome: { result: 'ok', summary: 'wait' } })

describe('0ij-A ① 條件店 shop.requires', () => {
  it('每間條件店的 requires 過核心條件的檢查、整間店過 shop 的欄位檢查', () => {
    const ids = ['s_atoll_hizakura_f3', 's_avenue_channel_f6', 's_reef_doujin_f7', ...list('shop').filter((s) => /^s_atoll_[a-z]+_f4(_c)?$/.test(s.id)).map((s) => s.id as string)]
    expect(ids.length).toBe(3 + 9 + 4)
    for (const id of ids) {
      const s = shop(id)
      expect(s.requires, id).toBeDefined()
      expect(shopProblems(s), id).toEqual([])
      for (const c of Array.isArray(s.requires) ? s.requires : [s.requires]) expect(g.k.conditions.validate(c, 'requires'), id).toEqual([])
    }
  })

  it('冠冕區的網內接待處：緋櫻好感 20 以上＋受邀，缺哪一個說哪一個；都有就買得到冠冕・董事', () => {
    const id = 's_atoll_hizakura_f3'
    prep({ block: 'b_atoll_hizakura', favor: { hizakura: 19 }, flags: ['site:tower:invited'] })
    expect(requiresBlock(g.k, g.state, shop(id) as never)).toContain('不接待你')
    expect(shopBlock(g.k, g.state, id)).toContain('不接待你')
    expect(() => buy(id, 'skin_crown_director')).toThrow('不接待你')
    prep({ block: 'b_atoll_hizakura', favor: { hizakura: 20 } })
    expect(shopBlock(g.k, g.state, id)).toContain('受邀')
    prep({ block: 'b_atoll_hizakura', favor: { hizakura: 20 }, flags: ['site:tower:invited'] })
    expect(shopBlock(g.k, g.state, id)).toBeNull()
    expect(shopView(g.k, g.state, id).closed).toBeNull()
    buy(id, 'skin_crown_director')
    expect(g.state.inventory.some((s) => s.id === 'skin_crown_director')).toBe(true)
  })

  it('黑泉禮拜亭的後堂：黑泉好感 10 以上（低於不開）；開了賣黑泉的 SKIN 與構裝', () => {
    const id = 's_avenue_channel_f6'
    prep({ block: 'b_avenue_channel', favor: { blackspring: 9 } })
    expect(shopBlock(g.k, g.state, id)).toContain('不接待你')
    prep({ block: 'b_avenue_channel', favor: { blackspring: 10 }, inv: ['it_net_permit'] })
    expect(shopBlock(g.k, g.state, id)).toBeNull()
    const shelf = stockOf(g.k, g.state, id).map((r) => r.item)
    expect(shelf).toContain('skin_holy_silver_ceremonial')
    expect(shelf).toContain('cs_hymn_2')
    expect(shelf).not.toContain('cs_hymn_3') // 違禁不賣
    buy(id, 'skin_holy_silver_ceremonial')
    expect(g.state.inventory.some((s) => s.id === 'skin_holy_silver_ceremonial')).toBe(true)
  })

  it('特攻姬的聚會場：只在週六、特攻姬好感 10 以上', () => {
    const id = 's_reef_doujin_f7'
    prep({ block: 'b_reef_doujin', weekday: 4, favor: { tokko: 10 } })
    expect(shopBlock(g.k, g.state, id)).toContain('現在沒有開')
    prep({ block: 'b_reef_doujin', weekday: 5, favor: { tokko: 9 } })
    expect(shopBlock(g.k, g.state, id)).toContain('不接待你')
    prep({ block: 'b_reef_doujin', weekday: 5, favor: { tokko: 10 } })
    expect(shopBlock(g.k, g.state, id)).toBeNull()
    buy(id, 'skin_dragon_embroidered_cardigan')
    expect(g.state.inventory.some((s) => s.id === 'skin_dragon_embroidered_cardigan')).toBe(true)
  })

  it('員工福利社 9 間（0iv）：那家企業的好感不到 20 進不去（原因寫好感、不寫員工證）；好感 20 買得到灰西裝；沒有員工證旗標', () => {
    const corps = ['hizakura', 'starbelle', 'kunlun', 'nectar', 'nightingale', 'kaleido', 'eden', 'blackspring', 'netvigil']
    for (const c of corps) {
      const id = `s_atoll_${c}_f4`
      expect(shop(id).requires, id).toEqual([{ kind: 'favor', key: c, min: 20 }])
      prep({ block: `b_atoll_${c}`, favor: { [c]: 19 } })
      const why = shopBlock(g.k, g.state, id)
      expect(why, id).toContain('不接待你')
      expect(why, id).toContain('好感')
      expect(why, id).not.toContain('員工證')
      // 舊的員工證旗標立了也沒用
      prep({ block: `b_atoll_${c}`, favor: { [c]: 0 }, flags: [c === 'hizakura' ? 'story:fc_hizakura_member' : `atoll:${c}:staff`] })
      expect(shopBlock(g.k, g.state, id), id).toContain('不接待你')
      prep({ block: `b_atoll_${c}`, favor: { [c]: 20 } })
      expect(shopBlock(g.k, g.state, id), id).toBeNull()
      const shelf = stockOf(g.k, g.state, id).map((r) => r.item)
      expect(shelf.sort(), id).toEqual(['skin_gray_skirt_suit', 'skin_gray_three_piece_suit'])
    }
    const own: Record<string, string> = { kunlun: 'orihime', nightingale: 'nightingale', kaleido: 'kaleido', blackspring: 'blackspring' }
    const cs = new Map(list('construct').map((c) => [c.id as string, c]))
    for (const [c, brand] of Object.entries(own)) {
      const s = shop(`s_atoll_${c}_f4_c`)
      expect(s.type).toBe('net_shop_staff')
      expect(list('shop_type').find((t) => t.id === 'net_shop_staff')?.shop_mult).toBe(0.8)
      expect(s.fixed_constructs.length).toBeGreaterThan(0)
      for (const id of s.fixed_constructs as string[]) {
        expect(cs.get(id)?.brand, id).toBe(brand)
        expect(cs.get(id)?.grade, id).toBeLessThanOrEqual(2)
        expect(cs.get(id)?.legal, id).not.toBe('banned')
      }
    }
    // 福利社的構裝比表價便宜兩成（好感 20 才進得去）
    prep({ block: 'b_atoll_kaleido', favor: { kaleido: 20 } })
    const sid = 's_atoll_kaleido_f4_c'
    const first = stockOf(g.k, g.state, sid)[0]!
    const row = shopView(g.k, g.state, sid).shelf.find((r) => r.item === first.item)!
    expect(row.price).toBe(Math.round((cs.get(first.item)!.price as number) * 0.8))
  })
})

describe('0ij-A ③ 許可的構裝與二手收購', () => {
  const PERMIT = 'cs_light_blade_2' // 備品庫（s_avenue_shops_f2）賣的許可類
  it('許可類的構裝：沒有執照買不了（原因指到貞網局）、有許可證才買得到；登記與自由的不查', () => {
    prep({ block: 'b_avenue_shops' })
    expect(list('construct').find((c) => c.id === PERMIT)?.legal).toBe('permit')
    const why = buyBlock(g.k, g.state, 's_avenue_shops_f2', PERMIT, 1)
    expect(why).toContain('許可')
    expect(why).toContain('貞網局')
    expect(() => buy('s_avenue_shops_f2', PERMIT)).toThrow('執照')
    expect(shopView(g.k, g.state, 's_avenue_shops_f2').shelf.find((r) => r.item === PERMIT)?.block).toContain('執照')
    expect(buyBlock(g.k, g.state, 's_avenue_shops_f2', 'cs_cooling_fan_1', 1)).toBeNull()
    prep({ block: 'b_avenue_shops', inv: ['it_net_permit'] })
    expect(buyBlock(g.k, g.state, 's_avenue_shops_f2', PERMIT, 1)).toBeNull()
    buy('s_avenue_shops_f2', PERMIT)
    expect(g.state.inventory.some((s) => s.id === PERMIT)).toBe(true)
  })

  it('暗礁的攤位不查執照（沒有貞網局）；現實的店不查', () => {
    const t = (id: string) => list('shop_type').find((x) => x.id === id)!
    expect(t('net_shop').scan_permit).toBe(true)
    expect(t('net_shop_orihime').scan_permit).toBe(true)
    expect(t('net_shop_staff').scan_permit).toBe(true)
    for (const id of ['net_reef_stall', 'net_reef_stall_d', 'net_reef_black']) expect(t(id).scan_permit, id).toBeUndefined()
    prep({ block: 'b_reef_doujin' })
    expect(buyBlock(g.k, g.state, 's_reef_doujin_f5', 'cs_net_cable_2', 1)).toBeNull()
  })

  it('貞網局的許可申請窗口賣網內許可證（C$500＝申請 200＋考試 300）；買到手就是執照', () => {
    const id = 's_atoll_netvigil_f2'
    prep({ block: 'b_atoll_netvigil', cred: 10_000 })
    const row = shopView(g.k, g.state, id).shelf.find((r) => r.item === 'it_net_permit')
    expect(row?.price).toBe(500)
    expect(list('item').find((i) => i.id === 'it_net_permit')?.tags).toEqual(['license'])
    buy(id, 'it_net_permit')
    expect(g.state.money.cred).toBe(9_500)
    expect(buyBlock(g.k, g.state, 's_avenue_shops_f2', PERMIT, 1)).toBeNull()
  })

  it('二手收購（0ip-B）：備用的構裝收得回去，收購價低於買價、照一般的賣價規則（遞減）', () => {
    prep({ block: 'b_avenue_shops', inv: ['it_net_permit'] })
    buy('s_avenue_shops_f2', PERMIT, 2)
    const buyPrice = shopView(g.k, g.state, 's_avenue_shops_f2').shelf.find((r) => r.item === PERMIT)!.price
    const { prices } = sellPrices(g.k, g.state, shop('s_avenue_shops_f2') as never, PERMIT, 2, 0)
    expect(prices.length).toBe(2)
    expect(prices[0]).toBeGreaterThan(0)
    expect(prices[0]).toBeLessThan(buyPrice)
    expect(prices[1]).toBeLessThanOrEqual(prices[0]!) // 收購遞減
    const cred = g.state.money.cred
    g.commit(checkout(g.k, g.state, 's_avenue_shops_f2', { sell: [{ item: PERMIT, qty: 1 }], pay: 'cred' }))
    expect(g.state.money.cred - cred).toBe(prices[0])
    // 暗礁的攤位、福利社也收；辦證窗口不收
    for (const t of ['net_shop', 'net_shop_orihime', 'net_shop_staff', 'net_reef_stall', 'net_reef_stall_d', 'net_reef_black']) expect(list('shop_type').find((x) => x.id === t)?.buys, t).toContain('construct')
    expect(list('shop_type').find((x) => x.id === 'net_office')?.buys).toEqual([])
  })
})

describe('0ij-A ④ 訂做 3 天交貨（同人社團的委託台）', () => {
  const SHOP = 's_reef_doujin_f4'
  const ITEM = 'skin_longhaul_flight_suit'
  it('買了不進背包、記一筆訂單；3 天後 time.passed 自動送進背包（報告 trade.deliver）；沒到不送', () => {
    prep({ block: 'b_reef_doujin', cred: 100_000 })
    expect(shop(SHOP).order_days).toBe(3)
    const cred = g.state.money.cred
    const rs = buy(SHOP, ITEM)
    expect(g.state.money.cred).toBeLessThan(cred)
    expect(g.state.inventory.some((s) => s.id === ITEM)).toBe(false)
    const orders = pendingOrders(g.state, SHOP)
    expect(orders.length).toBe(1)
    expect(orders[0]).toMatchObject({ shop: SHOP, item: ITEM, qty: 1 })
    expect(rs.map((r) => r.outcome.summary).join('')).toContain('3 天後交貨')
    expect(shopView(g.k, g.state, SHOP).perks.order?.pending[0]).toMatchObject({ item: ITEM, days_left: 3 })
    advance(2 * MINUTES_PER_DAY)
    expect(g.state.inventory.some((s) => s.id === ITEM)).toBe(false)
    expect(pendingOrders(g.state, SHOP).length).toBe(1)
    const reports = advance(MINUTES_PER_DAY + 5)
    expect(g.state.inventory.find((s) => s.id === ITEM)?.qty).toBe(1)
    expect(pendingOrders(g.state, SHOP).length).toBe(0)
    expect(reports.some((r) => r.action === 'trade.deliver')).toBe(true)
    // 每一筆只送一次
    advance(MINUTES_PER_DAY)
    expect(g.state.inventory.find((s) => s.id === ITEM)?.qty).toBe(1)
  })

  it('deliverDraft：沒有到期的訂單是 null；到期的訂單一次送完', () => {
    prep({ block: 'b_reef_doujin', cred: 100_000 })
    expect(deliverDraft(g.k, g.state, g.state.time)).toBeNull()
    buy(SHOP, ITEM, 2)
    const later = { ...g.state.time, day: g.state.time.day + 4 }
    const d = deliverDraft(g.k, g.state, later)
    expect(d?.changes.some((c) => c.op === 'item' && c.id === ITEM && c.qty === 2)).toBe(true)
  })

  it('不是訂做的店照舊當場拿到', () => {
    prep({ block: 'b_avenue_shops' })
    buy('s_avenue_shops_f2', 'cs_cooling_fan_1')
    expect(g.state.inventory.some((s) => s.id === 'cs_cooling_fan_1')).toBe(true)
    expect(pendingOrders(g.state).length).toBe(0)
  })
})

describe('0ij-A ④ 藝廊預約（玻璃岸的網內藝廊）', () => {
  const SHOP = 's_avenue_channel_f4'
  it('沒預約只能看（買被擋、原因寫預約與 DC）；約上了這一週買得了；下週要重約', () => {
    expect(shop(SHOP).reserve_dc).toBe(13)
    prep({ block: 'b_avenue_channel' })
    const item = stockOf(g.k, g.state, SHOP)[0]!.item
    expect(reserveState(g.k, g.state, shop(SHOP) as never)).toBe('none')
    expect(buyBlock(g.k, g.state, SHOP, item, 1)).toContain('預約')
    expect(() => buy(SHOP, item)).toThrow('預約')
    const v = shopView(g.k, g.state, SHOP)
    expect(v.perks.reserve).toMatchObject({ dc: 13, state: 'none', ask_block: null })
    expect(v.shelf[0]!.block).toContain('預約')
    // 約上了（直接寫紀錄；擲骰那一半在下一條）
    const t = tradeOf(g.state)
    t.reserve[SHOP] = { week: weekOf(g.k, g.state), ok: true }
    g.commit({ kind: 'action', action: 'test.reserve', location: { district: 'test', block: 'empty_room' }, party: [], timeline: [], changes: [tradeChange(g.state, t, 0.5)], outcome: { result: 'ok', summary: 'r' } })
    expect(reserveState(g.k, g.state, shop(SHOP) as never)).toBe('ok')
    expect(buyBlock(g.k, g.state, SHOP, item, 1)).toBeNull()
    expect(reserveBlockNow(g.k, g.state, SHOP)).toContain('已經預約上了')
    buy(SHOP, item)
    expect(g.state.inventory.some((s) => s.id === item)).toBe(true)
    advance(8 * MINUTES_PER_DAY) // 跨過週一 06:00
    expect(reserveState(g.k, g.state, shop(SHOP) as never)).toBe('none')
    expect(buyBlock(g.k, g.state, SHOP, item, 1)).toContain('預約')
  })

  it('預約是一次交涉檢定（魅力＋交涉 DC 13）：報告 trade.reserve；成功與失敗各自記在這一週；這一週不能再約', () => {
    prep({ block: 'b_avenue_channel' })
    const draft = reserveDraft(g.k, g.state, SHOP)
    expect(draft.action).toBe('trade.reserve')
    expect(draft.changes.some((c) => c.op === 'rng')).toBe(true)
    const ok = draft.outcome.result === 'reserved'
    g.commit(draft)
    expect(reserveState(g.k, g.state, shop(SHOP) as never)).toBe(ok ? 'ok' : 'failed')
    expect(reserveBlockNow(g.k, g.state, SHOP)).toContain(ok ? '已經預約上了' : '沒約上')
    expect(() => reserveDraft(g.k, g.state, SHOP)).toThrow()
    if (!ok) expect(buyBlock(g.k, g.state, SHOP, stockOf(g.k, g.state, SHOP)[0]!.item, 1)).toContain('沒約上')
  })

  it('不用預約的店不能約', () => {
    prep({ block: 'b_avenue_shops' })
    expect(reserveBlockNow(g.k, g.state, 's_avenue_shops_f1')).toContain('不用預約')
    expect(() => reserveDraft(g.k, g.state, 's_avenue_shops_f1')).toThrow('不用預約')
  })
})

describe('0ij-A ④ 夜鶯的原廠保固', () => {
  it('0iv：保固與老攤的效果寫在店的說明（售價已含一次原廠維修／貨來路不明可能藏後門或追蹤器），沒有加免費修的邏輯', () => {
    prep({ block: 'b_atoll_nightingale' })
    expect(shopView(g.k, g.state, 's_atoll_nightingale_f3').perks.notes.join('')).toContain('售價已含一次原廠維修')
    prep({ block: 'b_reef_whalefall' })
    expect(shopView(g.k, g.state, 's_reef_whalefall_f2').perks.notes.join('')).toContain('藏著後門或追蹤器')
  })

  it('在夜鶯原廠櫃台買的構裝記一次免費修；別的店買的不記；同一件買兩件記兩次', () => {
    prep({ block: 'b_atoll_nightingale', inv: ['it_net_permit'] })
    expect(shop('s_atoll_nightingale_f3').warranty).toBe(true)
    expect(shopView(g.k, g.state, 's_atoll_nightingale_f3').perks.warranty).toBe(true)
    buy('s_atoll_nightingale_f3', 'cs_light_blade_2', 2)
    expect(warrantyOf(g.state, 'cs_light_blade_2')).toBe(2)
    prep({ block: 'b_avenue_shops', inv: ['it_net_permit'] })
    buy('s_avenue_shops_f2', 'cs_support_hotline_2')
    expect(warrantyOf(g.state, 'cs_support_hotline_2')).toBe(0)
  })
})

describe('0ij-A ④ 老攤的後門與追蹤器', () => {
  const SHOP = 's_reef_whalefall_f2'
  it('bug_die 6：每件擲 1d6、擲到 1 記成後門或追蹤器；同一個存檔同一件結果固定（亂數只看種子）；全部買一千件約六分之一', () => {
    expect(shop(SHOP).bug_die).toBe(6)
    prep({ block: 'b_reef_whalefall' })
    const lines = [{ item: 'cs_backdoor_key_3', qty: 600 }, { item: 'cs_mop_3', qty: 600 }]
    const a = bugRolls(g.state, shop(SHOP) as never, lines)
    const b = bugRolls(g.state, shop(SHOP) as never, lines)
    expect(a).toEqual(b)
    expect(a.rolled).toBe(1200)
    expect(a.bugs.length).toBeGreaterThan(1200 / 6 - 80)
    expect(a.bugs.length).toBeLessThan(1200 / 6 + 80)
    expect(a.bugs.every((x) => x.kind === 'backdoor' || x.kind === 'tracker')).toBe(true)
    expect(a.bugs.every((x) => x.shop === SHOP)).toBe(true)
  })

  it('買的時候記到 ext.trade.bugs、骰子推進游標；沒有 bug_die 的店不擲', () => {
    prep({ block: 'b_reef_whalefall' })
    const cursor = g.state.rng.cursor
    const items = stockOf(g.k, g.state, SHOP).map((r) => r.item)
    buy(SHOP, items[0]!, 5)
    const t = tradeOf(g.state)
    expect(t.bugs.length).toBeLessThanOrEqual(5)
    expect(g.state.rng.cursor).toBeGreaterThan(cursor)
    prep({ block: 'b_avenue_shops' })
    buy('s_avenue_shops_f2', 'cs_cooling_fan_1')
    expect(tradeOf(g.state).bugs.length).toBe(0)
    expect(bugRolls(g.state, shop('s_avenue_shops_f2') as never, [{ item: 'cs_cooling_fan_1', qty: 3 }])).toEqual({ bugs: [], rolled: 0 })
  })
})

describe('0ij-A ④ 皮店換櫥窗與限定款', () => {
  const SHOP = 's_avenue_shops_f1'
  const LIM = ['skin_sakura_blizzard_collab', 'skin_sakura_casual_corner_collab']
  it('資料：限定款在 showcase.limited、不在一般的固定款裡', () => {
    expect(shop(SHOP).showcase).toEqual({ days: 3, limited: LIM })
    for (const id of LIM) expect(shop(SHOP).fixed_skins).not.toContain(id)
  })

  it('每一期（3 天）輪一件限定款上架（標 limited）；同一期看幾次都一樣；一般款常駐', () => {
    prep({ block: 'b_avenue_shops' })
    const entry = shop(SHOP) as never
    const now = windowLimited(g.state, entry)!
    expect(LIM).toContain(now)
    expect(windowLimited(g.state, entry)).toBe(now)
    const v = shopView(g.k, g.state, SHOP)
    const lim = v.shelf.filter((r) => r.limited)
    expect(lim.map((r) => r.item)).toEqual([now])
    expect(v.shelf.length).toBe(shop(SHOP).fixed_skins.length + 1)
    expect(v.perks.showcase).toMatchObject({ days: 3, limited: { item: now } })
    expect(v.perks.showcase!.days_left).toBeGreaterThanOrEqual(1)
    expect(v.perks.showcase!.days_left).toBeLessThanOrEqual(3)
    expect(buyBlock(g.k, g.state, SHOP, now, 1)).toBeNull()
    buy(SHOP, now)
    expect(g.state.inventory.some((s) => s.id === now)).toBe(true)
    // 過期之後輪到別期：看每一期都在清單裡、兩種都會輪到
    const seen = new Set<string>()
    const base = g.state.time
    for (let p = 0; p < 40; p++) seen.add(windowLimited({ rng: g.state.rng, time: { ...base, day: base.day + p * 3 } }, entry)!)
    expect([...seen].sort()).toEqual([...LIM].sort())
  })

  it('換期倒數：今天是這一期的第一天還有 3 天、最後一天還有 1 天；沒有 showcase 的店是 null', () => {
    const entry = shop(SHOP) as never
    const first = Math.ceil(g.state.time.day / 3) * 3
    expect(windowDaysLeft({ time: { ...g.state.time, day: first } }, entry)).toBe(3)
    expect(windowDaysLeft({ time: { ...g.state.time, day: first + 2 } }, entry)).toBe(1)
    expect(windowDaysLeft(g.state, shop('s_avenue_shops_f2') as never)).toBeNull()
    expect(windowLimited(g.state, shop('s_avenue_shops_f2') as never)).toBeUndefined()
  })
})
