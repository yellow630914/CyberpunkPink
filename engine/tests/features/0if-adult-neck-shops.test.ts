// 驗收測試：dev/work/0if-batch6-rework.md 項 5（0eo）、項 6（0ep）。批六驗出：旅館坡的「成人用品店」沒有服務、沒有店賣成人道具；頸飾在店裡找不到。
// 規格：TRADE 2 節（成人用品店、服飾店）；SITES 16.1 節；ITEMS 7.2、7.3 節。資料：tools/import/dict/shop_types.json、shop_places.json、facility_names.json。
// 內容用正式包 engine/packs/base/pack.json 的物品、店、店種類、街區與設施種類；店的清單走引擎真正的 stockOf、shopsAt。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ItemEntry } from '../../src'
import { characterFeature } from '../../src/features/character'
import { worldFeature } from '../../src/features/world'
import { stockOf, tradeFeature } from '../../src/features/trade'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const ITEMS = FORMAL.content.item as unknown as Array<ItemEntry & Rec>
const NECK = ITEMS.filter((i) => i.category === 'accessory' && (i.tags ?? []).includes('acc:neck')).map((i) => i.id)

// 正式包的店掛在正式的街區上（要整個世界才載得起來）；這裡只取要驗的四間店（成人用品店與三間服飾店），掛在一塊最小的假街區上，店的 id、種類、固定貨照正式包
const MAP = {
  id: 'm_street', kind: 'street', size: [10, 5],
  sheets: [{ id: 'street', name: '街', size: [10, 5], layout: ['##########', '#F.......#', 'E.1....2.E', '#........#', '##########'], cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '店' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' }], spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }] }],
}
const SHOPS = FORMAL.content.shop!.filter((s) => s.type === 'adult_shop' || s.type.startsWith('apparel_shop')).map((s) => ({ ...s, district: 'd_x', block: 'b_x', facility: 'F1' }))

function game(day = 3) {
  const pick = (k: string): Rec[] => FORMAL.content[k] ?? []
  const { game } = makeGame({
    features: [characterFeature, worldFeature, tradeFeature],
    content: [{
      id: 'formal_shops',
      content: {
        item: pick('item'), shop_type: pick('shop_type'), shop: SHOPS,
        special_map: [MAP], district: [{ id: 'd_x', name: '區', grade: 1, blocks: ['b_x'] }], block: [{ id: 'b_x', district: 'd_x', name: '街', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'adult_shop', name: '店' } } }], facility_type: [{ id: 'adult_shop', name: '成人用品店', functions: ['buy'] }],
      },
    } as never],
    patch: { time: { day, hour: 22, minute: 0 } } as never,
  })
  return game
}

describe('0eo：旅館坡的成人用品店有店、有成人道具', () => {
  it('旅館坡 F4 是設施種類 adult_shop，對得到一間店（shop_type adult_shop，賣 toy 類）', () => {
    const slope = FORMAL.content.block!.find((b) => b.id === 'b_kabuki42_hotel_slope')!
    expect(slope.facilities.F4).toEqual({ type: 'adult_shop', name: '成人用品店' })
    const ft = FORMAL.content.facility_type!.find((f) => f.id === 'adult_shop')!
    expect(ft.functions).toContain('buy')
    const shops = FORMAL.content.shop!.filter((s) => s.block === 'b_kabuki42_hotel_slope' && s.facility === 'F4')
    expect(shops.map((s) => [s.id, s.type])).toEqual([['s_kabuki42_hotel_slope_f4', 'adult_shop']])
    const type = FORMAL.content.shop_type!.find((t) => t.id === 'adult_shop')!
    expect(type.catalog).toEqual(['toy'])
    expect(type.cash).toBe(true)
  })

  it('每天的清單都有成人道具（眼罩、跳蛋這幾件基本款固定上架），而且上架的全是 toy 類；要多少有多少（每種至少 1 件）', () => {
    for (const day of [1, 2, 3, 10, 40]) {
      const g = game(day)
      const rows = stockOf(g.k, g.state, 's_kabuki42_hotel_slope_f4')
      const ids = rows.map((r) => r.item)
      expect(ids, `第 ${day} 天`).toEqual(expect.arrayContaining(['it_toy_eye_mask', 'it_toy_vibrating_egg']))
      for (const r of rows) {
        expect(ITEMS.find((i) => i.id === r.item)!.category, r.item).toBe('toy')
        expect(r.total, r.item).toBeGreaterThan(0)
      }
    }
  })

  it('上架的成人道具都帶 scene（成人場景的「道具」行動用得出來）', () => {
    const g = game()
    for (const r of stockOf(g.k, g.state, 's_kabuki42_hotel_slope_f4')) expect(ITEMS.find((i) => i.id === r.item)!.scene, r.item).toBeTruthy()
  })
})

describe('0ep：服飾店固定上架頸飾', () => {
  it('三間服飾店每天都有頸飾（皮項圈、領巾、叮叮、夜宴、認識牌），而且每件都是頸格的飾品', () => {
    const want = ['acc_leather_collar', 'acc_neckerchief', 'acc_bell_choker', 'acc_lace_choker', 'acc_dog_tag']
    for (const id of want) expect(NECK, id).toContain(id)
    const shops = FORMAL.content.shop!.filter((s) => s.type.startsWith('apparel_shop'))
    expect(shops.length).toBe(3)
    for (const day of [1, 2, 3, 17]) {
      const g = game(day)
      for (const s of shops) expect(stockOf(g.k, g.state, s.id).map((r) => r.item), `${s.id} 第 ${day} 天`).toEqual(expect.arrayContaining(want))
    }
  })
})
