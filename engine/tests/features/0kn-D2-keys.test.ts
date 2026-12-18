// 0kn-D2：買鎖時附送那把鑰匙（物品的 comes_with；使用者 2026-12-18，DECISIONS 最後一條）。
// 讀正式包（engine/packs/base/pack.json），但把兩間店的固定貨（fixed）改成鎖，免得被每天的隨機貨架影響：
//   成人用品店 s_kabuki42_hotel_slope_f4（當場拿）、訂做的店 s_reef_doujin_f4（3 天後到貨）。
// 新的不變式 3926～3929（dev/invariants.md）：
//   買一件寫了 comes_with 的東西，每買一件就多得一份附送的東西：不另收錢、報告多一行「附送」、不計進架上賣掉的數量；
//   訂做的店到貨時一起送；沒寫 comes_with 的東西照舊；comes_with 寫錯（空陣列、查不到、附送自己）載入時整包擋下。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { ContentPack, GameState } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { makeGame } from '../../src/testkit'
import { checkout, comesWithOf, deliverDraft, pendingOrders, soldToday, tradeFeature } from '../../src/features/trade'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })

const PACK_PATH = fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const C = (JSON.parse(readFileSync(PACK_PATH, 'utf8')) as { content: Record<string, Rec[]> }).content
const LOCKS: Record<string, string> = {
  it_toy_magnetic_cuffs: 'it_key_magnetic_cuffs', it_toy_chastity_lock_set: 'it_key_chastity_lock_set', it_toy_chastity_bra: 'it_key_chastity_bra',
  it_toy_smart_chastity_belt: 'it_key_smart_chastity_belt', it_toy_paradise_lock: 'it_key_paradise_lock',
}
const SHOP = 's_kabuki42_hotel_slope_f4'
const ORDER_SHOP = 's_reef_doujin_f4'
const PLAIN = 'it_toy_hemp_rope'

const patched = (): Record<string, Rec[]> => {
  const c: Record<string, Rec[]> = { ...C, shop: C.shop!.map((s) => (s.id === SHOP || s.id === ORDER_SHOP ? { ...s, fixed: [...(s.fixed ?? []), ...Object.keys(LOCKS), PLAIN] } : s)) }
  return c
}

let g: ReturnType<typeof makeGame>['game']
beforeAll(() => {
  g = makeGame({ scenario: 'specialist', features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: patched() }] as never }).game
})

const prep = (block: string, cred = 1_000_000): GameState => {
  const b = C.block!.find((x) => x.id === block)!
  const s = g.state
  s.location = { ...s.location, district: b.district, block }
  s.time = { ...s.time, hour: 14, minute: 0 }
  s.money = { cred, cash: 0 }
  s.inventory = []
  const { trade: _t, ...rest } = (s.ext ?? {}) as Record<string, unknown>
  s.ext = rest as GameState['ext']
  return s
}
const qty = (id: string): number => g.state.inventory.filter((x) => x.id === id).reduce((n, x) => n + x.qty, 0)
const buy = (shop: string, item: string, n = 1) => g.commit(checkout(g.k, g.state, shop, { buy: [{ item, qty: n }], pay: 'cred' }))

describe('0kn-D2 買鎖附鑰匙：商店', () => {
  it('五件鎖在正式包裡都寫了 comes_with；comesWithOf 讀得到', () => {
    for (const [lock, key] of Object.entries(LOCKS)) expect(comesWithOf(g.k, lock), lock).toEqual([key])
    expect(comesWithOf(g.k, PLAIN)).toEqual([])
    expect(comesWithOf(g.k, 'it_not_exist')).toEqual([])
  })

  it('買一把鎖：背包多一把鎖也多一把鑰匙；錢只收鎖的價錢；結帳報告寫「附送」', () => {
    for (const [lock, key] of Object.entries(LOCKS)) {
      prep('b_kabuki42_hotel_slope')
      const price = C.item!.find((i) => i.id === lock)!.price as number
      const cred = g.state.money.cred
      const rs = buy(SHOP, lock)
      expect(qty(lock), lock).toBe(1)
      expect(qty(key), key).toBe(1)
      expect(cred - g.state.money.cred, lock).toBeGreaterThanOrEqual(price) // 只收鎖的價（含行情與好感的加減，下限是目錄價；鑰匙不另收）
      const lines = JSON.stringify(rs)
      expect(lines).toContain('附送')
    }
  })

  it('一次買兩把：鑰匙也是兩把；架上賣掉的數量只記鎖', () => {
    prep('b_kabuki42_hotel_slope')
    const key = LOCKS.it_toy_chastity_lock_set!
    buy(SHOP, 'it_toy_chastity_lock_set', 2)
    expect(qty('it_toy_chastity_lock_set')).toBe(2)
    expect(qty(key)).toBe(2)
    const sold = soldToday(g.state, SHOP)
    expect(sold.it_toy_chastity_lock_set).toBe(2)
    expect(sold[key]).toBeUndefined()
  })

  it('沒寫 comes_with 的東西照舊：只多一件、報告沒有「附送」', () => {
    prep('b_kabuki42_hotel_slope')
    const before = g.state.inventory.length
    const rs = buy(SHOP, PLAIN)
    expect(qty(PLAIN)).toBe(1)
    expect(g.state.inventory.length).toBe(before + 1)
    expect(JSON.stringify(rs)).not.toContain('附送')
  })

  it('附送的鑰匙是背包裡的實體物品（掛載的解開讀背包）；鑰匙本身沒有定價，店不單賣', () => {
    prep('b_kabuki42_hotel_slope')
    buy(SHOP, 'it_toy_magnetic_cuffs')
    expect(g.state.inventory.some((x) => x.id === 'it_key_magnetic_cuffs' && x.qty > 0)).toBe(true)
    expect(C.item!.find((i) => i.id === 'it_key_magnetic_cuffs')!.price).toBeUndefined()
  })
})

describe('0kn-D2 買鎖附鑰匙：訂做的店', () => {
  it('訂做：買的當下不進背包（鎖與鑰匙都不），3 天後到貨時鎖與鑰匙一起進背包', () => {
    prep('b_reef_doujin')
    expect(C.shop!.find((s) => s.id === ORDER_SHOP)!.order_days).toBe(3)
    buy(ORDER_SHOP, 'it_toy_paradise_lock', 2)
    expect(qty('it_toy_paradise_lock')).toBe(0)
    expect(qty('it_key_paradise_lock')).toBe(0)
    expect(pendingOrders(g.state, ORDER_SHOP)).toHaveLength(1)
    const d = deliverDraft(g.k, g.state, { ...g.state.time, day: g.state.time.day + 4 })!
    const got = (id: string): number => d.changes.filter((c) => c.op === 'item' && c.id === id).reduce((n, c) => n + (c as Rec).qty, 0)
    expect(got('it_toy_paradise_lock')).toBe(2)
    expect(got('it_key_paradise_lock')).toBe(2)
  })
})

describe('0kn-D2 買鎖附鑰匙：格式', () => {
  const load = (item: Rec[]): unknown => makeGame({ features: [tradeFeature], content: [{ id: 'p', content: { item } }] as unknown as ContentPack[] })
  const it0 = (id: string, more: Rec = {}): Rec => ({ id, name: id, category: 'misc', grade: 1, size: 0, legal: 'free', ...more })

  it('合法的 comes_with 載得進去', () => {
    expect(() => load([it0('it_a', { comes_with: ['it_b'] }), it0('it_b')])).not.toThrow()
  })
  it('空陣列、不是字串、查不到、附送自己：整包擋下，原因寫出哪一件', () => {
    expect(() => load([it0('it_a', { comes_with: [] })])).toThrow(/item\/it_a：comes_with 要是物品 id 的陣列/)
    expect(() => load([it0('it_a', { comes_with: [3] })])).toThrow(/item\/it_a：comes_with 要是物品 id 的陣列/)
    expect(() => load([it0('it_a', { comes_with: 'it_b' }), it0('it_b')])).toThrow(/item\/it_a：comes_with 要是物品 id 的陣列/)
    expect(() => load([it0('it_a', { comes_with: ['it_missing'] })])).toThrow(/item\/it_a：comes_with 的 it_missing 不是物品/)
    expect(() => load([it0('it_a', { comes_with: ['it_a'] })])).toThrow(/item\/it_a：comes_with 不能附送自己/)
  })
})
