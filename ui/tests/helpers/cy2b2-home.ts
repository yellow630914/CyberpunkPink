// 0cy 2B-2：家園畫面測試用的小夾具（取代示意模式「開好的家」）。一條街（F1 是可租的單位、最高二級）、兩張版面、十來件家具。
// 放得下不放得下、舒適度、儲物全是引擎的；這裡只有資料與一個開局函式。
import { createPinia, setActivePinia } from 'pinia'
import { expect } from 'vitest'
import type { ContentPack } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { DRAFT } from '../commission/fixtures'

type Rec = Record<string, any>

const L1 = ['####E########', '#......#....#', '#......#....#', '#......+....#', '#......#....#', '#......#....#', '#...........#', '####+########']
const L2 = [...L1, '#...........#', '#...........#', '#############']
const Z1 = ['#############', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#aaaadd#bbbb#', '#aaaadd#bbbb#', '#...........#', '#############']
const Z2 = [...Z1, '#ccccccccccc#', '#ccccccccccc#', '#############']
const R1 = { a: { name: '主室', slots: 6 }, b: { name: '浴廁', slots: 2, fixed_use: '浴廁' }, d: { name: '凹室', slots: 2 } }
const R2 = { ...R1, c: { name: '車庫間', slots: 6, garage: true } }
const homeMap = (id: string, layout: string[], zones: string[], rooms: Rec): Rec => ({
  id, kind: 'home', size: [layout[0]!.length, layout.length], rooms,
  sheets: [{ id: 'main', name: id, size: [layout[0]!.length, layout.length], layout, zones, cells: [{ id: 'E1', at: [4, 0], mark: 'E', name: '大門' }] }],
})
const item = (id: string, name: string, extra: Rec = {}): Rec => ({ id, name, desc: `${name}。`, category: 'misc', grade: 1, size: 1, legal: 'free', price: 100, ...extra })
const furn = (id: string, name: string, f: Rec): Rec => item(id, name, { furniture: { comfort: 0, ...f } })

export const HOME_BLOCK = 'b_cy_home'
export const HOME_RES = 'r_cy_two'
export const HOME_FAC = 'F1'

export const CY_HOME_PACK: ContentPack = {
  id: 'cy2b2_home',
  content: {
    special_map: [
      {
        id: 'm_cy_street', kind: 'block', size: [10, 5],
        sheets: [{ id: 'street', name: '街', size: [10, 5], layout: ['##########', '#F.F.....#', 'E.1....2.E', '#........#', '##########'], cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '公寓' }, { id: 'F2', at: [3, 1], mark: 'F', name: '另一間公寓' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' }], spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }] }],
      },
      homeMap('cy_home_l1', L1, Z1, R1), homeMap('cy_home_l2', L2, Z2, R2),
    ],
    facility_type: [{ id: 'fac_home', name: '公寓' }],
    district: [{ id: 'd_cy', name: '測試區', grade: 1, price_mult: 1, blocks: [HOME_BLOCK] }],
    block: [{ id: HOME_BLOCK, district: 'd_cy', name: '測試街', kind: 'block', map: 'm_cy_street', exits: {}, facilities: { F1: { type: 'fac_home', name: '公寓' }, F2: { type: 'fac_home', name: '另一間公寓' } } }],
    residence: [
      { id: HOME_RES, name: '公寓', district: 'd_cy', block: HOME_BLOCK, facility: 'F1', level: 1, max_level: 2, rent: 100, conceal: 1, layouts: { 1: 'cy_home_l1', 2: 'cy_home_l2' } },
    ],
    item: [
      furn('cy_bed', '折疊床墊', { function: 'bed', beds: 1, size: [1, 2], style: 'work' }),
      furn('cy_bench', '工作台', { function: 'workbench', size: [2, 1] }),
      furn('cy_plant', '植物', { function: 'decor', comfort: 2, size: [1, 1] }),
      furn('cy_box', '置物箱', { function: 'storage', storage: 2, size: [1, 1] }),
    ],
  } as unknown as ContentPack['content'],
}

type Eng = ReturnType<typeof useEngine>

/** 開一局（核心包加這份夾具）：建角、給錢、租下單位、擺一張床與一座工作台（擺完人在門外的街上）、背包裡留一株植物。AI 關著。 */
export async function startHomeGame(seed = 11): Promise<{ e: Eng; pinia: ReturnType<typeof createPinia> }> {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed, testContent: [CY_HOME_PACK] })
  e.setAi({ useAi: false })
  expect(e.createCharacter(DRAFT as never)).toEqual([])
  expect(e.ledger([{ op: 'cred', delta: 50000 - e.money.cred }, { op: 'cash', delta: 3000 - e.money.cash }] as never)).toBeNull()
  expect(e.commit({ summary: '給家具', changes: [{ op: 'item', id: 'cy_bed', qty: 1 }, { op: 'item', id: 'cy_bench', qty: 1 }, { op: 'item', id: 'cy_plant', qty: 1 }] as never })).toBeNull()
  expect((await e.home.rent(HOME_RES)).status).toBe('applied')
  expect((await e.world.arrive(HOME_BLOCK, HOME_FAC)).status).toBe('applied')
  expect((await e.home.enter()).status).toBe('applied')
  expect((await e.home.place({ item: 'cy_bed', x: 1, y: 1, rot: 0 })).status).toBe('applied')
  const pb = await e.home.place({ item: 'cy_bench', x: 2, y: 3, rot: 0 })
  expect(pb.status, JSON.stringify(pb)).toBe('applied')
  const out = await e.home.exit()
  expect(out.status, JSON.stringify(out)).toBe('applied')
  return { e, pinia }
}
