import type { Change, ContentEntry, GameState, SheetDef } from '@engine/src'
import { markersInLayout } from '@engine/src'
import { BIG_TAG } from '@engine/src/features/wreck'

/**
 * 示意包的牆外（M6-ui-outside；CYBERSPACE 8.4～8.6 節、dev/adr/0021 第十節）：
 *  - 網內的蚌殼市（賣水道圖的攤位）與暗礁的水道口（兩個網內街區，示意包放在「地下層」底下；潛入之後去處選它們）；
 *  - 沉船帶、暗礁與深海要的兵種、物品、海域八個，加一份只改要改的規則表（wreck_rule 的船、reef_rule 的六件事、deep_rule 的首領與沉積）；
 *  - 一個關係軸的群落（門町）與牆邊的渡口（三位流竄 AI 的居民、長休格、攤子）。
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
/** 渡口與群落（net_site 的 colony） */
export const FERRY_SITE = 'site_ferry'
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

// ---- 兵種與物品 ----
const lace = (id: string, name: string, rank: 'minion' | 'elite' | 'boss', color: 'pink' | 'white' | 'black' = 'pink'): Rec => ({
  id, name, desc: `牆外的網內敵人：${name}。`, faction: 'none', rank, grades: [1, 5], kind: 'lace', color,
  position: { prefer: [2, 3], cover_use: 0.5 }, ai: { prefer: 'overloaded', focus: 1, flee_below: 0 },
  constructs: [{ id: `cs_${id}`, class: 'pistol', name: '牆外的探針' }],
})
const enemy: Rec[] = [
  lace('en_demo_w_min', '沉船的看守', 'minion'), lace('en_demo_w_elite', '船艙的管事', 'elite'),
  lace('en_demo_w_soul', '船心的遺魂', 'boss'), lace('en_demo_w_nest', '船心的巢', 'boss'),
  lace('en_demo_deep_a', '浮游的殘夢', 'minion'), lace('en_demo_deep_b', '漂流的碎片', 'minion'), lace('en_demo_dream', '浮游的夢', 'minion'),
  lace('en_demo_whale', '鯨落', 'boss'), lace('en_demo_vortex', '漩渦之心', 'boss'), lace('en_deep_reflection', '鏡中的倒影', 'minion'),
]
const ITEM = (id: string, name: string, extra: Rec = {}): Rec => ({ id, name, desc: `${name}。牆外撈上來的東西。`, category: 'misc', size: 1, legal: 'free', grade: 3, ...extra })
const item: Rec[] = [
  ITEM('it_demo_aug', '大潮崩之前的構裝', { category: 'part', size: 3, tags: [BIG_TAG] }), ITEM('it_demo_imprint', '一段印記', { category: 'part', size: 3, tags: [BIG_TAG] }),
  ITEM('it_demo_data', '舊網的設計圖'), ITEM('it_demo_special', '船上特有的東西'), ITEM('it_demo_dream', '夢的樣本'), ITEM('it_demo_skin', '牆外的 SKIN'),
]

// ---- 規則表 ----
const DEBRIS = [
  { name: '失落的資料', give: [{ kind: 'cash', amount: [100, 200, 400, 800, 1600] }] },
  { name: '舊帳戶', give: [{ kind: 'cred', amount: [50, 100, 200, 400, 800] }] },
  { name: '大潮崩之前的構裝', give: [{ kind: 'item', id: 'it_demo_aug', qty: 1 }] },
  { name: '舊網的設計圖', give: [{ kind: 'item', id: 'it_demo_data', qty: 1 }] },
  { name: '印記', give: [{ kind: 'item', id: 'it_demo_imprint', qty: 1 }] },
  { name: '船上特有的', give: [{ kind: 'item', id: 'it_demo_special', qty: 1 }] },
]
const wreck_rule: Rec[] = [{
  id: 'default',
  ship: {
    name: '無名的船', layers: ['甲板', '船艙', '底艙', '船心'], minion: ['en_demo_w_min'], elite: ['en_demo_w_min', 'en_demo_w_elite'], boss: ['en_demo_w_soul', 'en_demo_w_nest'],
    debris: DEBRIS, drop: [{ item: 'it_demo_aug', big: true }], big: [],
  },
}]
const fightTwo = { foes: [{ from: 'enemy', id: 'en_demo_w_min' }, { from: 'enemy', id: 'en_demo_w_min' }] }
const reef_rule: Rec[] = [{
  id: 'default',
  events: [
    { id: 'sweep', name: '貞網局的掃蕩', text: '貞網局的人在水道口掃蕩。', check: { skill: 'stealth', dc: 'grade', who: 'party' }, fail: { effects: [{ kind: 'hostility', key: 'netvigil', amount: 3 }], choose: ['give_item', 'fight'] }, fight: fightTwo },
    { id: 'toll', name: '牆語者的收費站', text: '牆語者在水道上設了收費站。', pay: { per_grade: 100, free_sink: 60 }, choose: ['pay', 'give_item', 'fight'], fight: fightTwo },
    { id: 'scavenger', name: '別的拾荒客', text: '水道裡碰上了別的拾荒客。', check: { skill: 'negotiate', dc: 13, who: 'party' }, fail: { choose: ['fight'] }, fight: fightTwo },
    { id: 'drift', name: '水道搬家', text: '節點搬了家，你們迷了路。', effects: [{ kind: 'time', hours: 1 }], void_chart: true },
    { id: 'drifter', name: '漂流的遺魂', text: '水道裡漂來了遺魂。', choose: ['fight'], fight: fightTwo },
    { id: 'shard', name: '漩渦的碎片擦過', text: '快感漩渦的碎片從水道旁擦了過去。', check: { skill: 'composure', attr: 'resolve', dc: 13, who: 'each' }, fail: { effects: [{ kind: 'load', amount: 10 }, { kind: 'sink', amount: 1 }] } },
  ],
}]
const deep_rule: Rec[] = [{
  id: 'default', dream_foe: 'en_demo_dream', bosses: { whale: ['en_demo_whale'], vortex: ['en_demo_vortex'] },
  sediment: [{ sea: true, name: '這個海域特有的' }, { sea: true, name: '這個海域特有的' }, { items: ['it_demo_aug'], name: '牆外的構裝' }, { items: ['it_demo_dream'], name: '夢的樣本' }, { items: ['it_demo_skin'], name: '牆外的 SKIN' }, { items: ['it_demo_imprint'], name: '一段印記' }],
}]
/** 八個海域：名字照 CYBERSPACE 8.6 節的表，各有一種地形 */
const SEAS: Array<[string, string, string, string]> = [
  ['sea_tether', '繫泊林', 'relation', 'tether'], ['sea_call', '回聲廳', 'relation', 'call'], ['sea_warm', '溫水灣', 'sense', 'warm'], ['sea_silent', '無聲帶', 'sense', 'silent'],
  ['sea_shape', '軟珊瑚原', 'body', 'shape'], ['sea_pollen', '溫室', 'body', 'pollen'], ['sea_wardrobe', '千衣迴廊', 'look', 'wardrobe'], ['sea_mirror', '鏡潮', 'look', 'mirror'],
]
const deep_sea: Rec[] = SEAS.map(([id, name, axis, terrain], i) => ({
  id, name, axis, terrain: { [terrain]: true }, sediment: ['it_demo_dream'], habit: `demo_habit_${i + 1}`, creatures: ['en_demo_deep_a', 'en_demo_deep_b'],
}))

// ---- 群落與渡口（手畫的地圖） ----
function sheet(id: string, name: string, layout: string[], extra: Record<string, Rec> = {}): SheetDef {
  const def = { id, name, size: [layout[0]!.length, layout.length], layout } as SheetDef
  return { ...def, cells: markersInLayout(def).filter((m) => m.mark !== '!').map((m) => ({ id: m.id, at: m.at, mark: m.mark, name: `標記 ${m.id}`, ...(extra[m.id] ?? {}) })) }
}
// 渡口：一條走廊。入口 E1；$1～$3 流竄 AI 站的格子；$4 長休格；$5 攤子
const FERRY_LAYOUT = ['#############', '#E.$.$.$.$.$#', '#############']
const FERRY_EXTRA: Record<string, Rec> = { $1: { name: '流竄 AI 的座位', rogue_spot: true }, $2: { name: '流竄 AI 的座位', rogue_spot: true }, $3: { name: '流竄 AI 的座位', rogue_spot: true }, $4: { name: '長休的地方', colony_rest: true }, $5: { name: '攤子', colony_stall: true }, E1: { name: '入口' } }
const COL_LAYOUT = ['#########', '#E.$.$.$#', '#########']
const map_ferry = { id: 'm_ferry', kind: 'subnet', size: [13, 3], sheets: [sheet('shore', '渡口的淺灘', FERRY_LAYOUT, FERRY_EXTRA)] }
const map_col_rel = { id: 'm_col_rel', kind: 'subnet', size: [9, 3], sheets: [sheet('town', '門町', COL_LAYOUT, { E1: { name: '入口' }, $1: { name: '歡迎的園門', colony_door: 'welcome' }, $2: { name: '居民的門', rogue_door: 'rg_demo_1' } })] }
/** 去處的名單只列牆外的入口；群落與渡口自己不能從潛入的清單直接去（when 一直不成立） */
const NEVER = { kind: 'flag', key: 'demo_colony_by_road_only' }
const net_site_colony: Rec[] = [
  { id: FERRY_SITE, name: '渡口', kind: 'netrun', need: 'any', when: NEVER, setup: { region: 'subnet', grade: 1 }, colony: { wall: true, name: '渡口', map: 'm_ferry' } },
  { id: COLONY_SITE, name: '門町', kind: 'netrun', need: 'any', when: NEVER, setup: { region: 'subnet', grade: 1 }, colony: { axis: 'relation', name: '門町', map: 'm_col_rel', doors: [{ cell: '$1', zone: 'welcome' }], residents: [{ cell: '$2', rogue: 'rg_demo_1' }] } },
]
const rogue = (id: string, name: string, axis: string): Rec => ({ id, name, axis, filter: `ai:${name}`, lore: { origin: `${name}說自己原本是一段排班程式。`, want: `${name}想有人記得牠的名字。`, ties: `${name}和渡口的人都處得來。`, home: `${name}的家在牆的另一邊。` } })
const rogue_ai: Rec[] = [rogue('rg_demo_1', '小渡', 'relation'), rogue('rg_demo_2', '浮標', 'sense'), rogue('rg_demo_3', '貝殼', 'body'), rogue('rg_demo_4', '舊燈', 'costume')]

export function outsideContent(): Record<string, ContentEntry[]> {
  return {
    special_map: [...special_map, map_ferry, map_col_rel], block, facility_type, net_site: [...net_site_blocks, ...net_site_colony], enemy, item, wreck_rule, reef_rule, deep_rule, deep_sea, rogue_ai,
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
