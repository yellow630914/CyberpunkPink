// 不變式 3193～3195（dev/work/0ct-followup.md 第三節）。
// 0ct 後續 1：網內的店的貨（dev/work/0ct-followup.md 第 1 節；SITES 13.9 節）。
// 讀正式包（engine/packs/base/pack.json；可用 CPP_0CR_PACK 指到暫存包）：貨的內容、公開的店不賣違禁、營業時段、買得到、背包裡多一件、收不回去、refs。
// 引擎那一半（shop 的 fixed_constructs、fixed_skins、open；構裝與 SKIN 只買不收）用同一包測。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import type { GameState } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { checkout, sellBlock, shopBlock, shopProblems, shopOpenNow, shopView, shopsAt, stockOf, wornCount } from '../../src/features/trade'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })

const PACK_PATH = process.env.CPP_0CR_PACK ?? fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const C = (JSON.parse(readFileSync(PACK_PATH, 'utf8')) as { content: Record<string, Rec[]> }).content
const list = (kind: string): Rec[] => (Array.isArray(C[kind]) ? C[kind]! : [])
const byId = (kind: string): Map<string, Rec> => new Map(list(kind).map((e) => [e.id as string, e]))
const NET = new Set(list('district').filter((d) => d.net === true).flatMap((d) => d.blocks as string[]))
const netShops = (): Rec[] => list('shop').filter((s) => NET.has(s.block))
const shop = (id: string): Rec => list('shop').find((s) => s.id === id)!

let g: Game
beforeAll(() => {
  g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never, strict: true, ai: { ai: 0 } } as never)
})
const at = (block: string, hour = 12, weekday?: number): GameState => {
  const b = list('block').find((x) => x.id === block)!
  const day = weekday === undefined ? g.state.time.day : g.state.time.day - (((g.state.time.day % 7) + 7) % 7) + weekday
  return { ...g.state, location: { ...g.state.location, district: b.district, block }, time: { ...g.state.time, day, hour, minute: 0 }, money: { cred: 1_000_000, cash: 0 } } as GameState
}

describe('網內的店的貨（資料）', () => {
  it('每一筆 fixed_constructs／fixed_skins 都在包裡、有定價；每間店過 shop 的欄位檢查', () => {
    const cs = byId('construct')
    const sk = byId('skin')
    for (const s of netShops()) {
      expect(shopProblems(s), s.id).toEqual([])
      for (const id of (s.fixed_constructs ?? []) as string[]) expect(typeof cs.get(id)?.price, `${s.id} ${id}`).toBe('number')
      for (const id of (s.fixed_skins ?? []) as string[]) expect(typeof sk.get(id)?.price, `${s.id} ${id}`).toBe('number')
    }
  })

  it('公開的地方（大街、樂園島、前台）不賣違禁的構裝；比賽版不賣', () => {
    const cs = byId('construct')
    const zone = new Map(list('block').map((b) => [b.id as string, b.net_zone as string]))
    for (const s of netShops()) {
      for (const id of (s.fixed_constructs ?? []) as string[]) {
        expect(id.startsWith('cs_maze_'), `${s.id} ${id}`).toBe(false)
        if (zone.get(s.block) !== 'reef') expect(cs.get(id)?.legal, `${s.id} ${id}`).not.toBe('banned')
      }
    }
  })

  it('SITES 13.7：聖堂的貨只在牆語者的攤位、同人的 I～II 級以外只在手寫構裝攤、駭入程式不在備品庫', () => {
    const cs = byId('construct')
    for (const s of netShops()) {
      for (const id of (s.fixed_constructs ?? []) as string[]) {
        const c = cs.get(id)!
        if (c.brand === 'sanctum') expect(s.id, id).toBe('s_reef_doujin_f3')
        if (c.brand === 'doujin' && s.id !== 's_reef_doujin_f5' && s.id !== 's_reef_whalefall_f2') expect(c.grade, `${s.id} ${id}`).toBeLessThanOrEqual(2)
        if (s.id === 's_avenue_shops_f2') expect(c.class, id).not.toBe('hack')
      }
    }
    expect(shop('s_reef_whalefall_f2').fixed_constructs).toContain('cs_optical_camo_2')
    expect(shop('s_reef_whalefall_f2').fixed_constructs.every((id: string) => cs.get(id)?.legal === 'banned')).toBe(true)
  })

  it('成人向的 SKIN 白天的四十二番街不賣、夜間櫥窗賣；深夜櫃只在 late', () => {
    const sk = byId('skin')
    const day = shop('s_avenue_channel_f3')
    const night = shop('s_avenue_channel_f3_night')
    expect(day.fixed_skins.length).toBeGreaterThan(0)
    expect(day.fixed_skins.every((id: string) => sk.get(id)?.adult === false)).toBe(true)
    expect(night.fixed_skins.every((id: string) => sk.get(id)?.adult === true)).toBe(true)
    expect(night.open).toEqual({ time: ['prime', 'late'] })
    expect(shop('s_avenue_shops_f4_night').open).toEqual({ time: ['late'] })
    expect(shop('s_avenue_shops_f4_night').fixed_skins).toEqual(['skin_peachshop_naked_apron'])
  })

  it('同一格設施可以有兩間店（崑崙商城與織女專櫃、桃子屋與深夜櫃）；織女專櫃九折的種類', () => {
    expect(shopsAt(g.k, 'b_avenue_shops', 'F3').map((s) => s.id).sort()).toEqual(['s_avenue_shops_f3', 's_avenue_shops_f3_orihime'])
    expect(shopsAt(g.k, 'b_avenue_shops', 'F4').map((s) => s.id).sort()).toEqual(['s_avenue_shops_f4', 's_avenue_shops_f4_night'])
    expect(byId('shop_type').get('net_shop_orihime')?.shop_mult).toBe(0.9)
    expect(byId('shop_type').get('net_reef_black')?.shop_mult).toBe(1.3)
    // 崑崙前台的織女窗口：照表價
    expect(byId('shop_type').get(shop('s_atoll_kunlun_f3').type)?.shop_mult).toBe(1)
  })
})

describe('網內的店的貨（引擎）', () => {
  it('營業時段：深夜櫃白天關、late 開；夜間櫥窗 prime 開、中午關；關著的店 shopBlock 說原因、不能買', () => {
    const night = shopsAt(g.k, 'b_avenue_shops', 'F4').find((s) => s.id === 's_avenue_shops_f4_night')!
    expect(shopOpenNow(g.k, at('b_avenue_shops', 12), night)).toBe(false)
    expect(shopOpenNow(g.k, at('b_avenue_shops', 23), night)).toBe(true)
    expect(shopOpenNow(g.k, at('b_avenue_shops', 1), night)).toBe(true)
    const why = shopBlock(g.k, at('b_avenue_shops', 12), night)
    expect(why).toContain('現在沒有開')
    expect(why).toContain('營業時間：深夜')
    expect(shopBlock(g.k, at('b_avenue_shops', 1), night)).toBeNull()
    const win = list('shop').find((s) => s.id === 's_avenue_channel_f3_night')!
    expect(shopBlock(g.k, at('b_avenue_channel', 12), win.id)).toContain('現在沒有開')
    expect(shopBlock(g.k, at('b_avenue_channel', 20), win.id)).toBeNull()
    const st = at('b_avenue_shops', 12)
    expect(() => checkout(g.k, st, night.id, { buy: [{ item: 'skin_peachshop_naked_apron', qty: 1 }], pay: 'cred' })).toThrow('現在沒有開')
  })

  it('皮店的貨架上有 SKIN、買得到：背包多一件、帳戶少錢', () => {
    const st = at('b_avenue_shops')
    const rows = stockOf(g.k, st, 's_avenue_shops_f1')
    // 皮店有換櫥窗（0ij）：一般款常駐、限定款每期輪一件，所以多一件
    expect(rows.length).toBe(shop('s_avenue_shops_f1').fixed_skins.length + 1)
    const id = 'skin_housekeeping_maid_dress'
    expect(rows.find((r) => r.item === id)?.left).toBeGreaterThan(0)
    const before = st.money.cred
    const r = checkout(g.k, st, 's_avenue_shops_f1', { buy: [{ item: id, qty: 1 }], pay: 'cred' })
    g.state.location = st.location
    g.state.money = { ...st.money }
    g.state.time = st.time
    g.commit(r)
    expect(g.state.inventory.some((s) => s.id === id)).toBe(true)
    expect(g.state.money.cred).toBeLessThan(before)
    expect(g.state.money.cred).toBeGreaterThanOrEqual(before - 900 * 3)
  })

  it('備品庫買得到構裝（登記的要用帳戶）；0ip-B：備用的構裝收得回去、裝在甲板槽上的不收、SKIN 照舊只買不收', () => {
    const st = at('b_avenue_shops')
    const shelf = stockOf(g.k, st, 's_avenue_shops_f2').map((r) => r.item)
    expect(shelf).toContain('cs_cooling_fan_1')
    expect(shelf).toContain('cs_body_gatekeeper_2')
    expect(shelf.every((id) => id.startsWith('cs_'))).toBe(true)
    g.state.location = st.location
    g.state.money = { ...st.money }
    g.state.time = st.time
    g.commit(checkout(g.k, g.state, 's_avenue_shops_f2', { buy: [{ item: 'cs_cooling_fan_1', qty: 1 }], pay: 'cred' }))
    expect(g.state.inventory.some((s) => s.id === 'cs_cooling_fan_1')).toBe(true)
    // 背包裡備用的構裝：賣得出去，收購價比買價低
    expect(sellBlock(g.k, g.state, 's_avenue_shops_f2', 'cs_cooling_fan_1', 1)).toBeNull()
    const row = shopView(g.k, g.state, 's_avenue_shops_f2').sell.find((r) => r.item === 'cs_cooling_fan_1')
    expect(row?.qty).toBe(1)
    expect(row!.price).toBeGreaterThan(0)
    expect(row!.price).toBeLessThan(shopView(g.k, g.state, 's_avenue_shops_f2').shelf.find((r) => r.item === 'cs_cooling_fan_1')!.price)
    // 裝在甲板的槽上就不是備用的：先卸下才能賣（只認 actor.ext.deck.slots 的格式）
    const armed = { ...g.state, actors: { ...g.state.actors, t_runner: { ext: { deck: { slots: ['cs_cooling_fan_1'] } } } } } as unknown as GameState
    expect(wornCount(armed, 'cs_cooling_fan_1')).toBe(1)
    expect(sellBlock(g.k, armed, 's_avenue_shops_f2', 'cs_cooling_fan_1', 1)).toContain('卸下')
    const cred0 = g.state.money.cred
    g.commit(checkout(g.k, g.state, 's_avenue_shops_f2', { sell: [{ item: 'cs_cooling_fan_1', qty: 1 }], pay: 'cred' }))
    expect(g.state.inventory.some((s) => s.id === 'cs_cooling_fan_1')).toBe(false)
    expect(g.state.money.cred).toBeGreaterThan(cred0)
  })

  it('shopView 畫得出構裝與 SKIN 的貨架（名字、價錢、類別）；營業時段外的店 view 說明原因', () => {
    const st = at('b_avenue_shops')
    const v = shopView(g.k, st, 's_avenue_shops_f2')
    expect(v.closed).toBeNull()
    expect(v.shelf.length).toBe(shop('s_avenue_shops_f2').fixed_constructs.length)
    expect(v.shelf.every((r) => r.name.length > 0 && r.price > 0 && r.category === 'construct' && r.tradeCategory === 'electronics')).toBe(true)
    const s2 = shopView(g.k, st, 's_avenue_shops_f1')
    expect(s2.shelf.length).toBe(shop('s_avenue_shops_f1').fixed_skins.length + 1)
    expect(s2.shelf.every((r) => r.category === 'skin' && r.tradeCategory === 'apparel')).toBe(true)
    // 背包裡的 SKIN 不出現在收購那一側（構裝收備用的：0ip-B）
    expect(s2.sell.map((r) => r.item).filter((id) => id.startsWith('skin_'))).toEqual([])
    const closed = shopView(g.k, at('b_avenue_shops', 12), 's_avenue_shops_f4_night')
    expect(closed.closed).toContain('現在沒有開')
  })

  it('暗礁的老攤：違禁的貨照 ×1.3、不掃橋；收現金晶片', () => {
    const st = at('b_reef_whalefall')
    st.money = { cred: 0, cash: 1_000_000 }
    const rows = stockOf(g.k, st, 's_reef_whalefall_f2')
    expect(rows.map((r) => r.item)).toContain('cs_backdoor_key_1')
    g.state.location = st.location
    g.state.money = { ...st.money }
    g.state.time = st.time
    const r = checkout(g.k, g.state, 's_reef_whalefall_f2', { buy: [{ item: 'cs_backdoor_key_1', qty: 1 }], pay: 'cash' })
    g.commit(r)
    const paid = 1_000_000 - g.state.money.cash
    expect(paid).toBeGreaterThanOrEqual(Math.floor(80 * 1.3))
  })
})

describe('shop 的新欄位（欄位檢查與 refs）', () => {
  const base = { type: 'net_shop', name: 'x', district: 'inner_sea' }
  it('shopProblems：fixed_constructs／fixed_skins 要是 id 陣列；open 的時段、星期、鍵', () => {
    expect(shopProblems({ ...base, fixed_constructs: ['cs_a'], fixed_skins: ['skin_a'], open: { time: ['late'], weekday: [5] } })).toEqual([])
    expect(shopProblems({ ...base, fixed_constructs: 'cs_a' }).join()).toContain('fixed_constructs')
    expect(shopProblems({ ...base, fixed_skins: [1] }).join()).toContain('fixed_skins')
    expect(shopProblems({ ...base, open: { time: ['midnight'] } }).join()).toContain('open')
    expect(shopProblems({ ...base, open: { weekday: [7] } }).join()).toContain('open')
    expect(shopProblems({ ...base, open: {} }).join()).toContain('open')
    expect(shopProblems({ ...base, open: { hours: [1] } }).join()).toContain('open')
  })

  it('refs：fixed_constructs 指到沒有的構裝、fixed_skins 指到沒有的 SKIN，載入時就報錯', () => {
    const mk = (patch: Rec): (() => unknown) => () =>
      new Game({
        features: allFeatures(),
        content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: { ...C, shop: [...list('shop'), { id: 's_x', type: 'net_shop', name: 'x', district: 'inner_sea', ...patch }] } }] as never,
        strict: true, ai: { ai: 0 },
      } as never)
    expect(mk({ fixed_constructs: ['cs_nope'] })).toThrow(/cs_nope/)
    expect(mk({ fixed_skins: ['skin_nope'] })).toThrow(/skin_nope/)
    expect(mk({ fixed_constructs: ['cs_cooling_fan_1'], fixed_skins: ['skin_street_hoodie'] })).not.toThrow()
  })
})
