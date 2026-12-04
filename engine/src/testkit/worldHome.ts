// 測試基礎建設：M5 第二波（家園、派工、店面）冒煙用的假內容（dev/test-harness.md 第 1 節；dev/work/M5-smoke.md）。載在 makeBodyGame 的 `content` 裡。
//
//   區      tw_smoke（地下室區）加一個街區 tw_smoke_homes：F1 是 r_smoke_unit 的門面、F2 是 r_smoke_flat（沒有版面圖的小單位；HOME_FLAT_CONTENT，要的測試自己載）
//   住處    r_smoke_unit：週租 100、最高三級（一～三級各有版面圖：一級 13×8 兩個房間、二級同一張圖、三級兩張圖＝樓上加一樓店面）、可開酒吧
//   家具    床、沙發、植物、霓虹招牌、置物箱、保險箱、工作台（機械）、倉庫貨架：物品的 furniture 欄位（DOWNTIME 7.1）
//
// 規則表（home_rule、shop_kind、away_job……）由資料（dataRules）載；這裡只有內容。
// 一級與二級的版面（13 × 8；大門 E 在 (4,0)；zones 的字母是房間）：主室 a（x1..6、y1..4）、浴廁 b（x8..11、y1..4，用途寫死）、走廊（y5..6，沒有字母）。大門口 (4,1) 家具不能擋。

import type { ContentPack } from '../core'

type Rec = Record<string, unknown>

const UP = ['####E########', '#......#....#', '#......#....#', '#......+....#', '#......#....#', '#...........#', '#...........#', '#############']
const UPZ = ['#############', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#...........#', '#...........#', '#############']
const SHOPL = ['#############', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#############']
const SHOPZ = ['#############', '#ffffffkkkkk#', '#ffffffkkkkk#', '#ffffffkkkkk#', '#ffffffkkkkk#', '#ffffffkkkkk#', '#...........#', '#############']
const ROOMS = { a: { name: '主室', slots: 6 }, b: { name: '浴廁', slots: 2, fixed_use: '浴廁' } }

const homeMap = (id: string): Rec => ({
  id, kind: 'home', size: [13, 8], rooms: ROOMS,
  sheets: [{ id: 'up', name: id, size: [13, 8], layout: UP, zones: UPZ, cells: [{ id: 'E1', at: [4, 0], mark: 'E', name: '大門' }] }],
})
const homeMap3 = (): Rec => ({
  id: 'smk_home_l3', kind: 'home', size: [13, 8], rooms: { ...ROOMS, f: { name: '前場', slots: 8 }, k: { name: '後場', slots: 6, store: true } },
  sheets: [
    { id: 'up', name: '樓上', size: [13, 8], layout: UP, zones: UPZ, cells: [{ id: 'E1', at: [4, 0], mark: 'E', name: '大門' }], links: [{ at: [[6, 6]], to: 'shop', land: [6, 5] }] },
    { id: 'shop', name: '一樓', size: [13, 8], layout: SHOPL, zones: SHOPZ, links: [{ at: [[6, 6]], to: 'up', land: [6, 5] }] },
  ],
})

const street: Rec = {
  id: 'm_tw_smoke_homes', kind: 'street', size: [14, 5],
  sheets: [{
    id: 'street', name: '住宅街', size: [14, 5],
    layout: ['##############', '#F..F........#', 'E.1........2.E', '#............#', '##############'],
    cells: [
      { id: 'F1', at: [1, 1], mark: 'F', name: '單位' }, { id: 'F2', at: [4, 1], mark: 'F', name: '小單位' },
      { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' },
    ],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [11, 2], cover: 'dense' }],
  }],
}

const item = (id: string, name: string, extra: Rec = {}): Rec => ({ id, name, desc: `${name}。`, category: 'misc', grade: 1, size: 1, legal: 'free', ...extra })
const furn = (id: string, name: string, f: Rec): Rec => item(id, name, { furniture: { comfort: 0, ...f } })

export const HOME_ITEMS = {
  bed: 'it_smk_bed', sofa: 'it_smk_sofa', plant: 'it_smk_plant', sign: 'it_smk_sign', box: 'it_smk_box', safe: 'it_smk_safe', bench: 'it_smk_bench', shelf: 'it_smk_shelf',
} as const

export const HOME_RESIDENCE = 'r_smoke_unit'
export const HOME_BLOCK = 'tw_smoke_homes'

/**
 * 沒有版面圖的小單位（F2；一級、最高二級、週租 60）：M6-people 丑組「每個住處每一級都有版面」的驗收用（dev/work/M6-people.md 丑 7）。
 * 不在 HOME_CONTENT 裡（加進去會多一處可租的住處，既有的冒煙與重播不動）：要的測試把 HOME_FLAT_CONTENT 放進 content。
 */
export const HOME_FLAT = 'r_smoke_flat'
export const HOME_FLAT_CONTENT: ContentPack = {
  id: 'smoke_home_flat',
  content: {
    residence: [{ id: HOME_FLAT, name: '住宅街的小單位', district: 'tw_smoke', block: HOME_BLOCK, facility: 'F2', level: 1, max_level: 2, rent: 60 } as never],
  },
}

export const HOME_CONTENT: ContentPack = {
  id: 'smoke_home_content',
  content: {
    special_map: [street as never, homeMap('smk_home_l1') as never, homeMap('smk_home_l2') as never, homeMap3() as never],
    block: [{
      id: HOME_BLOCK, district: 'tw_smoke', name: '住宅街', kind: 'block', map: 'm_tw_smoke_homes', exits: {},
      facilities: { F1: { type: 'fac_home', name: '單位' }, F2: { type: 'fac_home', name: '小單位' } },
    } as never],
    residence: [{
      id: HOME_RESIDENCE, name: '住宅街的單位', district: 'tw_smoke', block: HOME_BLOCK, facility: 'F1', level: 1, max_level: 3, rent: 100, conceal: 1, shop_ok: ['bar'],
      layouts: { 1: 'smk_home_l1', 2: 'smk_home_l2', 3: 'smk_home_l3' },
    } as never],
    item: [
      furn(HOME_ITEMS.bed, '雙人床', { function: 'bed', beds: 2, comfort: 2, size: [1, 2] }),
      furn(HOME_ITEMS.sofa, '沙發', { function: 'seat', seats: 2, comfort: 2, size: [2, 1] }),
      furn(HOME_ITEMS.plant, '植物', { function: 'decor', comfort: 2, size: [1, 1] }),
      furn(HOME_ITEMS.sign, '霓虹招牌', { function: 'decor', comfort: 1, size: [1, 1], style: 'neon' }),
      furn(HOME_ITEMS.box, '置物箱', { function: 'storage', storage: 12, size: [1, 1] }),
      furn(HOME_ITEMS.safe, '保險箱', { function: 'safe', storage: 6, size: [1, 1] }),
      furn(HOME_ITEMS.bench, '機械工作台', { function: 'workbench', size: [2, 1], style: 'work' }),
      furn(HOME_ITEMS.shelf, '倉庫貨架', { function: 'storage', storage: 50, size: [2, 1], rooms: ['store'] }),
    ] as never,
  },
}
