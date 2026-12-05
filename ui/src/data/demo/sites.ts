import type { ContentEntry, SheetDef } from '@engine/src'
import { NET_LEGEND, markersInLayout } from '@engine/src'
import { blockIdOf, markerOfFacility } from './world'

/**
 * 示意包的要地、任務區域與固定子網（M6-ui-sites；引擎的內容種類 site、area、net_map、net_site，格式見 DATA 14.4 與 SITES 第 11 節）：
 *  - 垃圾滑道：蜂巢四號塔的投口，三層、黑、離開後重擺。舊介面的地下城版面（已拿掉）照引擎的字元改寫（S → E、U → <、D → >、E → M、T → P，L、R 照舊）；
 *    三種遭遇（rat1、rat2、scav）、兩種陷阱（wire 擲察覺失敗扣血、sensor 會叫，失敗就引來一場遭遇）、兩種藏貨（junk、stash）都借示意包已有的敵人與物品。
 *  - 設備層：四號塔「壞掉的電梯」背後的兩層要地，兩個入口（電梯井要旗標、維修口不用）。
 *  - 舊機房：一張兩層的固定子網，從示意包的潛網點進。
 * 整份只是資料：誰看得到哪幾格、陷阱的 DC、藏貨的結果、重擺的位置全是引擎的。正式內容匯入之後整包換掉。
 */
type Rec = Record<string, unknown>

/** 頭燈（阿蓮雜貨賣的那一件）算「有光」：area_rule 預設的 light_if 認帶 light 標籤的物品，示意包在物品上補這個標籤 */
export const DEMO_LIGHT_ITEMS: readonly string[] = ['it_5e3de4']

const HIVE_TOWER = blockIdOf('hive', '四號塔')
export const CHUTE_AREA = 'ar_chute'
export const PLANT_SITE = 'site_plant'
export const VAULT_NET = 'nm_demo_vault'
export const VAULT_NET_SITE = 'site_demo_vault'
/** 要旗標的入口（電梯井）要的旗標；示意包沒有任何東西立它，所以那個入口一直灰著（驗收：一個入口灰掉、原因對） */
export const PLANT_KEY_FLAG = 'demo_plant_key'

const enemy = (id: string, grade: number): Rec => ({ from: 'enemy', id, grade })

// ---- 垃圾滑道 ----

interface ChuteFloor { name: string; rows: string[]; names: Record<string, string> }
const CHUTE: ChuteFloor[] = [
  { name: '第 1 層・投口下', rows: ['#####S#####', '#...#.#...#', '#.L.#.#.E.#', '#...#...#.#', '##.####.#.#', '#..T....#R#', '#.#####.#.#', '#...E.....#', '#####D#####'],
    names: { '5,0': '投口', '2,2': '卡住的行李箱', '8,2': '鼠型無人機 ×2', '3,5': '漏電的管線', '9,5': '乾燥的檢修平台', '4,7': '鼠型無人機', '5,8': '往下的滑道' } },
  { name: '第 2 層・積水層', rows: ['#####U#####', '#.....#...#', '#.###.#.L.#', '#.#E..T...#', '#.#.###.###', '#...#R..#.#', '###.#.###.#', '#L..E.....#', '#########D#'],
    names: { '5,0': '往上的通道', '8,2': '拆體客藏的貨', '3,3': '拆體客的眼線', '6,3': '會叫的感測器', '5,5': '廢棄的配電室', '1,7': '漂來的工具箱', '4,7': '鼠型無人機 ×3', '9,8': '更深的滑道' } },
  { name: '第 3 層・奈落', rows: ['#########U#', '#...#.....#', '#.L.#.###.#', '#...T.#L#.#', '###.###.#.#', '#E..#...E.#', '#.#.#.#####', '#.#...L..R#', '###########'],
    names: { '9,0': '往上的通道', '2,2': '一箱二手晶片', '4,3': '捕獸夾式的抓捕索', '7,3': '拆體客的貨櫃', '1,5': '拆體客 ×2', '8,5': '改裝的清潔機', '6,7': '裡面敲打的聲音', '9,7': '通風口下' } },
]
const CHUTE_CHAR: Record<string, string> = { S: 'E', U: '<', D: '>', E: 'M', T: 'P' }
const CHUTE_IDS = ['chute_1', 'chute_2', 'chute_3']

/** 標記的 kind（對到區資料的 encounters、traps、caches 的鍵）：照舊版面的名字分 */
function chuteKind(mark: string, name: string): string | undefined {
  if (mark === 'M') return /拆體客/.test(name) ? 'scav' : /×[23]|清潔機/.test(name) ? 'rat2' : 'rat1'
  if (mark === 'P') return /感測器/.test(name) ? 'sensor' : 'wire'
  if (mark === 'L') return /拆體客|晶片|敲打/.test(name) ? 'stash' : 'junk'
  return undefined
}

function chuteMap(): Rec {
  const sheets = CHUTE.map((f, i) => {
    const layout = f.rows.map((r) => [...r].map((c) => CHUTE_CHAR[c] ?? c).join(''))
    const find = (ch: string): Array<[number, number]> => layout.flatMap((r, y) => [...r].flatMap((c, x) => (c === ch ? [[x, y] as [number, number]] : [])))
    const links = [...(i > 0 ? [{ at: find('<'), to: CHUTE_IDS[i - 1]! }] : []), ...(i < CHUTE.length - 1 ? [{ at: find('>'), to: CHUTE_IDS[i + 1]! }] : [])]
    const base = { id: CHUTE_IDS[i]!, name: f.name, size: [11, 9] as [number, number], layout, dark: true } as SheetDef
    const cells = markersInLayout(base).filter((m) => m.mark !== '!').map((m) => {
      const name = f.names[`${m.at[0]},${m.at[1]}`] ?? (m.mark === 'E' ? '投口' : `標記 ${m.id}`)
      const kind = chuteKind(m.mark, name)
      return { id: m.id, at: m.at, mark: m.mark, name, ...(kind ? { kind } : {}) }
    })
    return { ...base, links, cells }
  })
  return { id: 'm_site_chute', kind: 'area', size: [11, 9], sheets }
}

const CASH = (n: number): Rec[] => [{ kind: 'cash', amount: n }]

function chuteArea(): Rec {
  const block = HIVE_TOWER
  return {
    id: CHUTE_AREA, name: '垃圾滑道', district: 'hive', grade: 1, map: 'm_site_chute',
    entrance: { block, facility: markerOfFacility(block, 'chute') },
    light: 'dark', refresh: { mode: 'leave' },
    // 漲潮（M7 世界）：每天兩次、每次三小時，奈落那一層的滑道被水淹，水退之前下不去；已經在那一層裡的人不受影響
    flood: { floors: [CHUTE_IDS[2]], tide: { per_day: 2, high_hours: 3 } },
    encounters: {
      rat1: { foes: [enemy('en_orihime_patrol', 1)], cover: 'sparse' },
      rat2: { foes: [enemy('en_orihime_patrol', 1), enemy('en_orihime_patrol', 1)], cover: 'sparse' },
      scav: { foes: [enemy('en_strp_picker', 2)], faction: 'strippers' },
    },
    traps: {
      wire: { fail: [{ kind: 'hp', amount: -6 }] },
      sensor: { fail: [], fight: 'rat1' },
    },
    caches: {
      junk: { give: [...CASH(25), { kind: 'item', id: 'it_964af0', qty: 2 }] },
      stash: { table: [
        { weight: 3, give: CASH(60) },
        { weight: 2, give: [{ kind: 'item', id: 'it_57e531', qty: 2 }] },
        { weight: 1, give: [{ kind: 'item', id: 'it_39841b', qty: 1 }] },
      ] },
    },
  }
}

// ---- 設備層（要地） ----

/** 標記照版面數出來寫進 cells（每一個要有名字） */
function withCells(base: SheetDef, names: Record<string, string> = {}): SheetDef {
  return { ...base, cells: markersInLayout(base).filter((m) => m.mark !== '!').map((m) => ({ id: m.id, at: m.at, mark: m.mark, name: names[m.id] ?? `標記 ${m.id}` })) } as SheetDef
}

function plantMap(): Rec {
  const f1 = withCells({ id: 'f1', name: '設備層・管線間', size: [11, 5], layout: ['###########', '#E.......>#', '#.G.....E.#', '#.........#', '###########'], links: [{ at: [[9, 1]], to: 'f2' }] } as SheetDef, { E1: '電梯井', E2: '維修口', G1: '值班的守衛' })
  const f2 = withCells({ id: 'f2', name: '設備層・中控室', size: [11, 5], layout: ['###########', '#<.....G..#', '#.........#', '#..#####..#', '###########'], links: [{ at: [[1, 1]], to: 'f1' }] } as SheetDef, { G1: '中控室的守衛' })
  return { id: 'm_site_plant', kind: 'site', size: [11, 5], sheets: [f1, f2] }
}

function plantSite(): Rec {
  const block = HIVE_TOWER
  const facility = markerOfFacility(block, 'elevator')
  return {
    id: PLANT_SITE, name: '四號塔的設備層', district: 'hive', grade: 1, owner: 'lonestar', map: 'm_site_plant',
    floors: [{ id: 'f1', name: '設備層・管線間' }, { id: 'f2', name: '設備層・中控室' }],
    entries: [
      { id: 'lift', name: '電梯井', from: { block, facility }, land: { floor: 1, at: 'E1' }, requires: { kind: 'flag', key: PLANT_KEY_FLAG } },
      // 從維修口硬闖進去會觸發警報：十二分鐘後保全增援趕來（警報的倒數是引擎的 alarmLeft）
      { id: 'hatch', name: '維修口', from: { block, facility }, land: { floor: 1, at: 'E2' }, alarm_minutes: 12 },
    ],
    reinforce: { foes: [enemy('en_ls_patrol', 2), enemy('en_ls_patrol', 2)], faction: 'lonestar' },
    guards: {
      f1: { G1: { foes: [enemy('en_ls_patrol', 2)], faction: 'lonestar' } },
      f2: { G1: { foes: [enemy('en_ls_sergeant', 2)], faction: 'lonestar' } },
    },
  }
}

// ---- 舊機房（固定子網） ----

const netSheet = (id: string, name: string, layout: string[]): SheetDef => {
  const def = { id, name, size: [layout[0]!.length, layout.length], layout, legend: { ...NET_LEGEND } } as SheetDef
  return { ...def, cells: markersInLayout(def).filter((m) => m.mark !== '!').map((m) => ({ id: m.id, at: m.at, mark: m.mark, name: `節點 ${m.id}` })) } as SheetDef
}

function vaultMap(): Rec {
  const fa = netSheet('fa', '前庭', ['#######', '#E...g#', '#w#f###', '#######'])
  const fb = netSheet('fb', '舊機房', ['#########', '#E.a...g#', '##f###f##', '#########'])
  return { id: 'm_net_vault', kind: 'subnet', size: [9, 4], sheets: [fa, fb] }
}

export function sitesContent(): Record<string, ContentEntry[]> {
  return {
    special_map: [chuteMap(), plantMap(), vaultMap()],
    area: [chuteArea()],
    site: [plantSite()],
    net_map: [{ id: VAULT_NET, name: '藍鯨的舊機房', region: 'subnet', grade: 1, faction: 'lonestar', map: 'm_net_vault' }],
    net_site: [{ id: VAULT_NET_SITE, name: '舊機房的後門', kind: 'netrun', need: 'rental', desc: '一張手畫的兩層子網：前庭一隻守衛、後面的舊機房有一座檔案庫。', setup: { fixed: VAULT_NET } }],
  } as unknown as Record<string, ContentEntry[]>
}
