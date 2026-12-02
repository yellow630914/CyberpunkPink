import type { Change, ContentEntry, GameState, Kernel } from '@engine/src'
import { readHome, rentDraft } from '@engine/src/features/home'

/**
 * 示意包的家園（M5-ui-home）：四號塔的單位一級與二級兩張版面（引擎的 special_map，kind 是 home：版面的字元、zones 的小寫字母是房間、
 * 大門 E、高一級包含低一級——左上角對齊、每一格是同一種格子，所以一級的右邊與下面各留一扇通往二級新長出來的房間的門）和十幾件家具的物品（引擎的 item.furniture）。
 * 示意模式的開新局選項「開好的家」（demoHomeChanges）：租好四號塔的單位、升到二級、擺好床與工作台。整份只是資料與一份開局的變更；
 * 放不放得下、用途、舒適度、儲物全是引擎的。正式內容匯入之後整包換掉。
 */
type Rec = Record<string, unknown>

export const HOME_RESIDENCE = 'res_hive_unit'
export const HOME_MAP_1 = 'm_home_tower4_1'
export const HOME_MAP_2 = 'm_home_tower4_2'
export const HOME_MAP_3 = 'm_home_tower4_3'

/** 一級：11 × 8。右邊 (10,3) 與下面 (5,7) 的門在一級通到外面（版面外），升到二級才接上新長出來的房間。大門 (3,7)。 */
const L1 = ['###########', '#.........#', '#.........#', '#.........+', '#.........#', '#......#+##', '#......#..#', '###E#+#####']
const Z1 = ['###########', '#mmmmmmmmm#', '#mmmmmmmmm#', '#mmmmmmmmm#', '#mmmmmmmmm#', '#mmmmmm#.##', '#mmmmmm#bb#', '###########']
/** 二級：15 × 10。左上角的 11 × 8 和一級完全一樣；右邊多第三間（c）與第四間（d），下面多後間（e）。 */
const L2 = ['###############', '#.........#...#', '#.........#...#', '#.........+...#', '#.........#...#', '#......#+##+###', '#......#..#...#', '###E#+#####...#', '#.........+...#', '###############']
const Z2 = ['###############', '#mmmmmmmmm#ccc#', '#mmmmmmmmm#ccc#', '#mmmmmmmmm#ccc#', '#mmmmmmmmm#ccc#', '#mmmmmm#.##.###', '#mmmmmm#bb#ddd#', '###########ddd#', '#eeeeeeeee#ddd#', '###############']
const ROOMS_1 = { m: { name: '主室', slots: 6 }, b: { name: '浴廁', slots: 2, fixed_use: '浴廁' } }
const ROOMS_2 = { ...ROOMS_1, c: { name: '第三間', slots: 6 }, d: { name: '第四間', slots: 6 }, e: { name: '後間', slots: 4 } }

/** 三級（店面）：樓上和二級完全一樣（15 × 10），多一張一樓的店面圖（前場 f、後場 k）；樓上後間 (6,8) 的樓梯接到一樓 (5,8) 旁邊。店面沒開之前樓梯口是牆（引擎的 gateChanges）。 */
const SHOP_LAYOUT = ['###############', '#.............#', '#.............#', '#.............#', '#.............#', '#.............#', '#.............#', '#.............#', '#.............#', '###############']
const SHOP_ZONES = ['###############', '#ffffffkkkkkkk#', '#ffffffkkkkkkk#', '#ffffffkkkkkkk#', '#ffffffkkkkkkk#', '#ffffffkkkkkkk#', '#ffffffkkkkkkk#', '#fffffffkkkkkk#', '#.............#', '###############']
const ROOMS_3 = { ...ROOMS_2, f: { name: '前場', slots: 8 }, k: { name: '後場', slots: 6, store: true } }
const homeMap3 = (): Rec => ({
  id: HOME_MAP_3, kind: 'home', size: [15, 10], rooms: ROOMS_3,
  sheets: [
    { id: 'main', name: '四號塔的單位', size: [15, 10], layout: L2, zones: Z2, cells: [{ id: 'E1', at: [3, 7], mark: 'E', name: '大門' }], links: [{ at: [[6, 8]], to: 'shop', land: [6, 7] }] },
    { id: 'shop', name: '一樓店面', size: [15, 10], layout: SHOP_LAYOUT, zones: SHOP_ZONES, links: [{ at: [[6, 8]], to: 'main', land: [5, 8] }] },
  ],
})

const homeMap = (id: string, layout: string[], zones: string[], rooms: Rec): Rec => ({
  id, kind: 'home', size: [layout[0]!.length, layout.length], rooms,
  sheets: [{ id: 'main', name: '四號塔的單位', size: [layout[0]!.length, layout.length], layout, zones, cells: [{ id: 'E1', at: [3, 7], mark: 'E', name: '大門' }] }],
})

/** 家具：物品的 furniture 欄位（格式見引擎 features/home/furn.ts）。鍵是物品 id；舊的商店貨（fu_plant 等）由 life.ts 照這張表補上欄位。 */
export const HOME_FURNITURE: Record<string, Rec> = {
  fu_mattress: { function: 'bed', beds: 1, comfort: 0, size: [1, 2], style: '工裝' },
  fu_capsule: { function: 'bed', beds: 1, comfort: 1, size: [1, 2], style: '霓虹龐克' },
  fu_doublebed: { function: 'bed', beds: 2, comfort: 2, size: [2, 2] },
  fu_sofa: { function: 'seat', seats: 2, comfort: 2, size: [2, 1] },
  fu_plant: { function: 'decor', comfort: 2, size: [1, 1] },
  fu_neon: { function: 'decor', comfort: 1, size: [1, 1], style: '霓虹龐克' },
  fu_kitchen: { function: 'kitchen', comfort: 1, size: [2, 1] },
  fu_workbench: { function: 'workbench', comfort: 0, size: [2, 1], style: '工裝' },
  fu_surgery: { function: ['surgery', 'workbench'], comfort: 0, size: [1, 2] },
  fu_mechrack: { function: ['mechrack', 'workbench'], comfort: 0, size: [3, 2], style: '工裝', rooms: ['garage'] },
  fu_netpod: { function: 'netpod', comfort: 1, size: [1, 2] },
  fu_streamdesk: { function: 'stream', comfort: 0, size: [2, 1] },
  fu_box: { function: 'storage', storage: 12, comfort: 0, size: [1, 1] },
  fu_wardrobe: { function: 'storage', storage: 20, comfort: 1, size: [2, 1] },
  fu_locker: { function: 'storage', storage: 30, comfort: 0, size: [1, 1] },
  fu_shelf: { function: 'storage', storage: 50, comfort: 0, size: [2, 1], rooms: ['store'] },
  fu_safe: { function: 'safe', storage: 6, comfort: 0, size: [1, 1] },
  fu_shower: { function: 'decor', comfort: 0, size: [1, 1], fixed: true },
}

/** 商店在賣的家具物品（data/shops.ts 的貨架上有的）：life.ts 的 itemOf 照上表補 furniture 欄位，這裡不重複給。 */
const SHOP_FURNITURE = new Set(['fu_box', 'fu_neon'])
const NAMES: Record<string, [string, number]> = {
  fu_mattress: ['折疊床墊', 40], fu_capsule: ['膠囊床艙', 300], fu_sofa: ['沙發', 500], fu_kitchen: ['廚房組', 800], fu_surgery: ['手術椅', 6000], fu_mechrack: ['整備架', 12000],
  fu_streamdesk: ['直播桌', 1500], fu_plant: ['植物（真的）', 200], fu_workbench: ['機械工作台', 3000], fu_doublebed: ['雙人床', 600], fu_netpod: ['接入艙', 4000], fu_wardrobe: ['衣櫃', 180], fu_locker: ['鐵皮櫃', 400], fu_shelf: ['倉庫貨架', 600], fu_safe: ['保險箱', 1500], fu_shower: ['淋浴設備', 0],
}

function homeItems(): Rec[] {
  return Object.keys(HOME_FURNITURE).filter((id) => !SHOP_FURNITURE.has(id)).map((id) => ({
    id, name: NAMES[id]![0], desc: `${NAMES[id]![0]}。家具：擺在家裡的房間，用途由房間裡的家具推出來。`, category: 'misc', grade: 1, size: 1, legal: 'free', price: NAMES[id]![1], trade_category: 'furniture',
    furniture: HOME_FURNITURE[id],
  }))
}

export function homeContent(): Record<string, ContentEntry[]> {
  return {
    special_map: [homeMap(HOME_MAP_1, L1, Z1, ROOMS_1), homeMap(HOME_MAP_2, L2, Z2, ROOMS_2), homeMap3()],
    item: homeItems(),
  } as unknown as Record<string, ContentEntry[]>
}

/** 住處（life.ts 的 res_hive_unit）多的欄位：上限三級（三級有一樓店面，給店面的分頁看）與三張版面 */
export const HOME_RESIDENCE_FIELDS = { max_level: 3, layouts: { 1: HOME_MAP_1, 2: HOME_MAP_2, 3: HOME_MAP_3 } }

/** 開局擺好的幾件（二級的版面）：主室一張床、衣櫃、保險箱、直播桌、沙發；第三間是工作間（工作台、置物箱）；浴廁的淋浴設備 */
const START_ROWS: Array<{ item: string; x: number; y: number; rot?: 0 | 90 | 180 | 270 }> = [
  { item: 'fu_mattress', x: 1, y: 1 }, { item: 'fu_wardrobe', x: 3, y: 1 }, { item: 'fu_safe', x: 9, y: 1 }, { item: 'fu_streamdesk', x: 6, y: 1 }, { item: 'fu_sofa', x: 1, y: 5 },
  { item: 'fu_workbench', x: 12, y: 1 }, { item: 'fu_box', x: 13, y: 4 }, { item: 'fu_shower', x: 9, y: 6 },
]
/** 開局背包裡多的家具（在「家具」分頁擺出來） */
const START_BAG = ['fu_plant', 'fu_neon']

/**
 * 開新局的選項「開好的家」（示意模式才有；dev/work/M5-ui-home.md 第 10 項）：租好四號塔的單位（押金照引擎的租屋）、升到二級、擺好床與一張工作台，
 * 示意局就能在家睡覺、組裝。租屋與押金是引擎的 rentDraft；等級與家具直接寫進家園的狀態（開局的捷徑）。state 要是已經套上建角那份報告的狀態。
 */
export function demoHomeChanges(k: Kernel, state: GameState): Change[] {
  const sim = structuredClone(state)
  const rent = rentDraft(k, sim, HOME_RESIDENCE)
  k.changes.applyAll(sim, rent.changes)
  const h = readHome(sim)
  const b = h.bases[HOME_RESIDENCE]!
  b.level = 2
  b.furniture = START_ROWS.map((r, i) => ({ uid: `f${i + 1}`, item: r.item, sheet: 'main', x: r.x, y: r.y, rot: r.rot ?? 0 }))
  h.seq = Math.max(h.seq, b.furniture.length)
  return [...rent.changes.filter((c) => c.op !== 'ext'), { op: 'ext', key: 'home', value: h } as unknown as Change, ...START_BAG.map((id) => ({ op: 'item', id, qty: 1 }) as unknown as Change)]
}
