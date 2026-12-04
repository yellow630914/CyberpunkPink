// L6 功能 home：內建的預設版面（dev/adr/0023 P12；dev/work/M6-people.md 丑 6；DOWNTIME 7.1）。
// 每個住處每一級都有版面：住處的資料寫了 layouts[等級] 就用它，沒寫的用這裡的。0 級是一張 7 × 5 的單間；
// 1～3 級照介面示意包（ui/src/data/demo/home.ts）的三張，通過 V47：高一級的版面包含低一級的（左上角對齊、每一格是同一種格子），
// 一級的右邊與下面各留一扇通往二級新長出來的房間的門；三級（店面）樓上和二級一樣，多一張一樓店面圖，樓梯口在店面沒開之前是牆（shopGate 的 gatePatches）。
// 內建的版面不放在內容裡：開家的時候整筆存進地圖實例的 gen（openMap），內容的 special_map 不必有它。

import type { SpecialMapEntry } from '../../core'

type Rec = Record<string, unknown>

/** 0 級：7 × 5 的單間，一間房（m），大門 (3,4) 在下面的牆上。 */
const L0 = ['#######', '#.....#', '#.....#', '#.....#', '###E###']
const Z0 = ['#######', '#mmmmm#', '#mmmmm#', '#mmmmm#', '#######']
const ROOMS_0 = { m: { name: '單間', slots: 4 } }

/** 一級：11 × 8。右邊 (10,3) 與下面 (5,7) 的門在一級通到外面（版面外），升到二級才接上新長出來的房間。大門 (3,7)。 */
const L1 = ['###########', '#.........#', '#.........#', '#.........+', '#.........#', '#......#+##', '#......#..#', '###E#+#####']
const Z1 = ['###########', '#mmmmmmmmm#', '#mmmmmmmmm#', '#mmmmmmmmm#', '#mmmmmmmmm#', '#mmmmmm#.##', '#mmmmmm#bb#', '###########']
/** 二級：15 × 10。左上角的 11 × 8 和一級完全一樣；右邊多第三間（c）與第四間（d），下面多後間（e）。 */
const L2 = ['###############', '#.........#...#', '#.........#...#', '#.........+...#', '#.........#...#', '#......#+##+###', '#......#..#...#', '###E#+#####...#', '#.........+...#', '###############']
const Z2 = ['###############', '#mmmmmmmmm#ccc#', '#mmmmmmmmm#ccc#', '#mmmmmmmmm#ccc#', '#mmmmmmmmm#ccc#', '#mmmmmm#.##.###', '#mmmmmm#bb#ddd#', '###########ddd#', '#eeeeeeeee#ddd#', '###############']
const ROOMS_1 = { m: { name: '主室', slots: 6 }, b: { name: '浴廁', slots: 2, fixed_use: '浴廁' } }
const ROOMS_2 = { ...ROOMS_1, c: { name: '第三間', slots: 6 }, d: { name: '第四間', slots: 6 }, e: { name: '後間', slots: 4 } }

/** 三級（店面）：樓上和二級完全一樣（15 × 10），多一張一樓的店面圖（前場 f、後場 k）；樓上後間 (6,8) 的樓梯接到一樓 (5,8) 旁邊。 */
const SHOP_LAYOUT = ['###############', '#.............#', '#.............#', '#.............#', '#.............#', '#.............#', '#.............#', '#.............#', '#.............#', '###############']
const SHOP_ZONES = ['###############', '#ffffffkkkkkkk#', '#ffffffkkkkkkk#', '#ffffffkkkkkkk#', '#ffffffkkkkkkk#', '#ffffffkkkkkkk#', '#ffffffkkkkkkk#', '#fffffffkkkkkk#', '#.............#', '###############']
const ROOMS_3 = { ...ROOMS_2, f: { name: '前場', slots: 8 }, k: { name: '後場', slots: 6, store: true } }

const NAME = '住處'

const single = (id: string, layout: string[], zones: string[], rooms: Rec, door: [number, number]): SpecialMapEntry => ({
  id, kind: 'home', size: [layout[0]!.length, layout.length], rooms,
  sheets: [{ id: 'main', name: NAME, size: [layout[0]!.length, layout.length], layout, zones, cells: [{ id: 'E1', at: door, mark: 'E', name: '大門' }] }],
})

/** 每一級的內建版面（0～3 級）。id 是 home_default_l0～l3。 */
export const DEFAULT_HOME_LAYOUTS: Record<0 | 1 | 2 | 3, SpecialMapEntry> = {
  0: single('home_default_l0', L0, Z0, ROOMS_0, [3, 4]),
  1: single('home_default_l1', L1, Z1, ROOMS_1, [3, 7]),
  2: single('home_default_l2', L2, Z2, ROOMS_2, [3, 7]),
  3: {
    id: 'home_default_l3', kind: 'home', size: [15, 10], rooms: ROOMS_3,
    sheets: [
      { id: 'main', name: NAME, size: [15, 10], layout: L2, zones: Z2, cells: [{ id: 'E1', at: [3, 7], mark: 'E', name: '大門' }], links: [{ at: [[6, 8]], to: 'shop', land: [6, 7] }] },
      { id: 'shop', name: '一樓店面', size: [15, 10], layout: SHOP_LAYOUT, zones: SHOP_ZONES, links: [{ at: [[6, 8]], to: 'main', land: [5, 8] }] },
    ],
  },
}
