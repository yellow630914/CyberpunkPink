import type { Change, ContentEntry, GameState, SheetDef } from '@engine/src'
import { markersInLayout } from '@engine/src'
import { BIG_TAG } from '@engine/src/features/wreck'
import { CORE_PACK } from '@engine/data'

/**
 * 示意包的牆外（M6-ui-outside；CYBERSPACE 8.4～8.6 節、dev/adr/0021 第十節）：
 *  - 網內的蚌殼市（賣水道圖的攤位）與暗礁的水道口（兩個網內街區，示意包放在「地下層」底下；潛入之後去處選它們）；
 *  - 沉船帶、暗礁與深海要的物品；八個海域（sea_1..8）、暗礁的六件事、牆邊的渡口（ns_wall_ferry）用 engine/data 的正式資料；規則表點名但 engine/data 還沒有的十一個敵人（en_ghost_*、en_lace_wild_*、en_whisper_*）補在這裡；
 *    wreck_rule 與 deep_rule 以 engine/data 的 default 為底，只填它留空的物品清單（不整筆蓋掉）；
 *  - 一個關係軸的群落（門町）與四位流竄 AI。
 * 整份是資料：沉溺、DC、門開不開、成功率都是引擎的；數字用引擎的預設。不放進 engine/data；正式內容匯入時整包換掉。測試自帶更小的一份，不用這裡。
 * 開新局的選項「示意：沉溺 65」（只有示意模式開著才出現）是 demoSinkChanges：把主角的沉溺補到 65，過牆（50）與永晝園的園門（65）都過得去。
 */
type Rec = Record<string, unknown>

const DISTRICT = 'under'
export const CLAM_BLOCK = 'b_under_clam'
export const REEF_BLOCK = 'b_under_reef'
/** 去處（net_site，kind block）：潛入之後選它，人就站到那一格 */
export const CLAM_SITE = 'site_clam'
export const REEF_SITE = 'site_reef'
/** 蚌殼市的水道圖攤位在街區的哪個標記 */
export const CLAM_STALL_MARKER = 'F1'
export const REEF_MOUTH_MARKER = 'F1'
/** 渡口（engine/data 的 ns_wall_ferry）與群落（net_site 的 colony） */
export const FERRY_SITE = 'ns_wall_ferry'
export const COLONY_SITE = 'site_col_rel'
/** 示意的沉溺：過牆要全隊沉溺到 50（wreck_rule 的 wall.sink_min） */
export const DEMO_WALL_SINK = 50
/** 示意的沉溺：永晝園的園門要沉溺 65（colony_rule.door_sink 的預設；沒有傾向標籤時） */
export const DEMO_DOOR_SINK = 65
/** 這兩個街區要接在「地下層」的街區清單後面（index.ts 組包時接） */
export const OUTSIDE_BLOCKS: readonly string[] = [CLAM_BLOCK, REEF_BLOCK]
export const OUTSIDE_DISTRICT = DISTRICT

// ---- 兩個街區 ----
const LAYOUT = ['###########', '#.........#', 'E..F......#', '#.........#', '###########']
const streetMap = (id: string, name: string): Rec => ({
  id, kind: 'block', size: [11, 5],
  sheets: [{ id: 'street', name, size: [11, 5], layout: LAYOUT, cells: [{ id: 'E1', at: [0, 2], mark: 'E', name: '往鯨落' }, { id: 'F1', at: [3, 2], mark: 'F', name }] }],
})
const special_map: Rec[] = [streetMap('m_clam', '蚌殼市'), streetMap('m_reef_mouth', '暗礁的水道口')]
const block: Rec[] = [
  { id: CLAM_BLOCK, district: DISTRICT, name: '蚌殼市', kind: 'block', map: 'm_clam', exits: {}, facilities: { F1: { type: 'fac_reef_chart', name: '水道圖攤' } } },
  { id: REEF_BLOCK, district: DISTRICT, name: '暗礁的水道口', kind: 'block', map: 'm_reef_mouth', reef: true, exits: {}, facilities: { F1: { type: 'fac_reef_mouth', name: '水道口' } } },
]
const facility_type: Rec[] = [
  { id: 'fac_reef_chart', name: '水道圖攤', reef_chart: { price: 600, reach: 'wall' } },
  { id: 'fac_reef_mouth', name: '水道口' },
]
const net_site_blocks: Rec[] = [
  { id: CLAM_SITE, name: '蚌殼市', kind: 'block', need: 'any', desc: '網內的市集，賣貼牆那一條路的水道圖，幾天內有效。', block: CLAM_BLOCK, marker: CLAM_STALL_MARKER },
  { id: REEF_SITE, name: '暗礁的水道口', kind: 'block', need: 'any', desc: '貼牆的水道從這裡進去：要一張有效的水道圖，過三段水道，盡頭是一條沉船。', block: REEF_BLOCK, marker: REEF_MOUTH_MARKER },
]

// ---- 兵種：engine/data 的規則表（wreck_rule 的船、reef_rule 的遭遇）點名、但 engine/data 還沒有的敵人，用同一個 id 補在這裡 ----
const lace = (id: string, name: string, rank: 'minion' | 'elite' | 'boss', color: 'pink' | 'white' | 'black' = 'pink'): Rec => ({
  id, name, desc: `牆外的網內敵人：${name}。`, faction: 'none', rank, grades: [1, 5], kind: 'lace', color,
  position: { prefer: [2, 3], cover_use: 0.5 }, ai: { prefer: 'overloaded', focus: 1, flee_below: 0 },
  constructs: [{ id: `cs_${id}`, class: 'pistol', name: '牆外的探針' }],
})
const enemy: Rec[] = [
  lace('en_ghost_oldhound', '老獵犬的殘影', 'minion'), lace('en_lace_wild_lamp', '野生的燈', 'minion'), lace('en_lace_wild_maid', '野生的女僕', 'minion'),
  lace('en_whisper_salvager', '牆語者的拾荒客', 'minion'), lace('en_ghost_wreck', '漂流的遺魂', 'minion'),
  lace('en_ghost_sysop', '沉船的管理員', 'elite'), lace('en_lace_wild_veil', '野生的面紗', 'elite'), lace('en_whisper_navigator', '牆語者的領航員', 'elite'), lace('en_ghost_imprint', '印記的遺魂', 'elite'),
  lace('en_ghost_shipheart', '船心的遺魂', 'boss'), lace('en_lace_wild_nest', '野生的巢', 'boss'),
]
const ITEM = (id: string, name: string, extra: Rec = {}): Rec => ({ id, name, desc: `${name}。牆外撈上來的東西。`, category: 'misc', size: 1, legal: 'free', grade: 3, ...extra })
const item: Rec[] = [
  ITEM('it_demo_aug', '大潮崩之前的構裝', { category: 'part', size: 3, tags: [BIG_TAG] }), ITEM('it_demo_imprint', '一段印記', { category: 'part', size: 3, tags: [BIG_TAG] }),
  ITEM('it_demo_data', '舊網的設計圖'), ITEM('it_demo_special', '船上特有的東西'), ITEM('it_demo_dream', '夢的樣本'), ITEM('it_demo_skin', '牆外的 SKIN'),
]

// ---- 規則表：以 engine/data 的 default 為底，只填它留空的物品清單（不整筆蓋掉）----
type Row = Record<string, unknown>
const coreDefault = (kind: string): Row => {
  const e = (CORE_PACK.content?.[kind as keyof NonNullable<typeof CORE_PACK.content>] as unknown as Row[] | undefined)?.find((x) => x.id === 'default')
  return JSON.parse(JSON.stringify(e ?? { id: 'default' })) as Row
}
const DEBRIS_ITEMS: Record<string, string> = { '大潮崩之前的構裝': 'it_demo_aug', '舊網的設計圖': 'it_demo_data', '印記': 'it_demo_imprint', '船上特有的': 'it_demo_special' }
const wreck_rule: Rec[] = (() => {
  const r = coreDefault('wreck_rule') as { ship: { debris: Array<{ name: string, give: unknown[] }>, drop: unknown[] } }
  for (const d of r.ship.debris) { const id = DEBRIS_ITEMS[d.name]; if (id) d.give = [{ kind: 'item', id, qty: 1 }] }
  r.ship.drop = [{ item: 'it_demo_aug', big: true }]
  return [r as unknown as Rec]
})()
const deep_rule: Rec[] = (() => {
  const r = coreDefault('deep_rule') as { sediment: Array<{ name: string, items?: string[] }> }
  const by: Record<string, string> = { '牆外的構裝': 'it_demo_aug', '夢的樣本': 'it_demo_dream', '牆外的 SKIN': 'it_demo_skin', '一段印記，或一個名字': 'it_demo_imprint' }
  for (const s of r.sediment) if (s.items && by[s.name]) s.items = [by[s.name]!]
  return [r as unknown as Rec]
})()

// ---- 群落與渡口（手畫的地圖） ----
function sheet(id: string, name: string, layout: string[], extra: Record<string, Rec> = {}): SheetDef {
  const def = { id, name, size: [layout[0]!.length, layout.length], layout } as SheetDef
  return { ...def, cells: markersInLayout(def).filter((m) => m.mark !== '!').map((m) => ({ id: m.id, at: m.at, mark: m.mark, name: `標記 ${m.id}`, ...(extra[m.id] ?? {}) })) }
}
// 渡口用 engine/data 的 ns_wall_ferry（map_wall_ferry）；這裡只有門町
const COL_LAYOUT = ['#########', '#E.$.$.$#', '#########']
const map_col_rel = { id: 'm_col_rel', kind: 'subnet', size: [9, 3], sheets: [sheet('town', '門町', COL_LAYOUT, { E1: { name: '入口' }, $1: { name: '歡迎的園門', colony_door: 'welcome' }, $2: { name: '居民的門', rogue_door: 'rg_demo_1' } })] }
/** 去處的名單只列牆外的入口；群落與渡口自己不能從潛入的清單直接去（when 一直不成立） */
const NEVER = { kind: 'flag', key: 'demo_colony_by_road_only' }
const net_site_colony: Rec[] = [
  { id: COLONY_SITE, name: '門町', kind: 'netrun', need: 'any', when: NEVER, setup: { region: 'subnet', grade: 1 }, colony: { axis: 'relation', name: '門町', map: 'm_col_rel', doors: [{ cell: '$1', zone: 'welcome' }], residents: [{ cell: '$2', rogue: 'rg_demo_1' }] } },
]
const rogue = (id: string, name: string, axis: string): Rec => ({ id, name, axis, filter: `ai:${name}`, lore: { origin: `${name}說自己原本是一段排班程式。`, want: `${name}想有人記得牠的名字。`, ties: `${name}和渡口的人都處得來。`, home: `${name}的家在牆的另一邊。` } })
const rogue_ai: Rec[] = [rogue('rg_demo_1', '小渡', 'relation'), rogue('rg_demo_2', '浮標', 'sense'), rogue('rg_demo_3', '貝殼', 'body'), rogue('rg_demo_4', '舊燈', 'costume')]

export function outsideContent(): Record<string, ContentEntry[]> {
  return {
    special_map: [...special_map, map_col_rel], block, facility_type, net_site: [...net_site_blocks, ...net_site_colony], enemy, item, wreck_rule, deep_rule, rogue_ai,
  } as unknown as Record<string, ContentEntry[]>
}

/**
 * 開新局的選項（示意模式）「示意：沉溺 65」：把主角的沉溺補到 65（已經不低於就不動），過牆與永晝園的園門都過得去。
 * 補多少是看開局的狀態算的差（沉溺怎麼加、有沒有下限是引擎的 actor.track）；沒有主角是空的。
 */
export function demoSinkChanges(state: GameState, to: number = DEMO_DOOR_SINK): Change[] {
  const pc = state.pc
  if (!pc) return []
  const now = state.actors[pc]?.sink ?? 0
  return to > now ? [{ op: 'actor.track', id: pc, track: 'sink', delta: to - now } as unknown as Change] : []
}
