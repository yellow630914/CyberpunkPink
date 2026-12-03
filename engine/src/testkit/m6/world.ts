// 測試基礎建設：M6 冒煙的假世界（dev/work/M6-smoke.md 第 1 點；dev/test-harness.md 第 1 節）。只給測試用，不放進 engine/data，也不讀 engine/data 的內容種類
// （規則表照舊由 dataRules 從資料載，這裡寫的同 id 規則表會蓋掉它）。接在 mediaWorld()（M5 冒煙的世界）後面。
//
//   區      tw6_ward（舊街區，等級 1）：七塊街區，沒有出口相連（情境用 standAt 直接站上去）
//   街區    tw6_garage（F1 整備坑、F2 修車廠）、tw6_lane（F1 樓長室、F2 雜貨、F3 晾衣場：示意線）、tw6_cafe（F1 咖啡店：issue 制服的打工）、
//           tw6_reef（F1 水道圖攤；reef: true，暗礁的水道口）、tw6_alley（F1 後巷鐵門：要地的入口；F2 垃圾投口：滑道的入口）
//   機甲    mech.ts（女武神、咲、標準機、六把武器、兩個敵方機師、殘件、零件、機師樹）
//   任務線  oth_tw6_keys（何伯的鑰匙：npc 開頭、三個任務點加互斥的兩點與結局；計數器、feed、later、任務點的 dress、結局的 mech_grant）
//   人      npc_tw6_hebo（何伯：樓長室）；夥伴 joe（喬，機師副職 3 階）與 third（路人，機師主職 3 階）由情境放進角色
//   打工    j_tw6_cafe（issue 制服 bp_tw6_uni；事件 ev_tw6_cafe 在這一班開）
//   牆外    水道圖攤（reef_chart，到牆）、沉船帶與暗礁的規則表、渡口（ns_tw6_ferry，colony.wall）、兩個四軸群落（門町 col_tw6_rel、湯屋街 col_tw6_sense）、
//           八個海域（首領借生物）、流竄 AI（四軸各兩位）、碎片、永晝園的規則表與兩個園區、固定子網 nm_tw6_cell（從門町走路線到）
//   要地    s_tw6_tower（三層、兩個入口：後巷鐵門的正門與通風口）；area a_tw6_chute（垃圾滑道三層、暗）；頭燈 it_tw6_lamp（標籤 light）
//
// 內容一律是最小的假資料；數字照各功能的驗收測試（tests/features/M6-*.test.ts）。

import type { ContentEntry, ContentPack } from '../../core'
import { NET_LEGEND, markersInLayout } from '../../core'
import type { SheetDef } from '../../core'
import { enemyUnit } from '../battle'
import { mediaWorld } from '../worldMedia'
import { MECH_ENEMIES, MECH_FACILITY_TYPES, MECH_FRAMES, MECH_ITEMS, MECH_PARTS, MECH_WEAPONS, M6_MECH, PILOT_ABILITIES, PILOT_PATH } from './mech'

type Rec = Record<string, unknown>

export const M6_DISTRICT = 'tw6_ward'
export const M6_BLOCKS = { garage: 'tw6_garage', lane: 'tw6_lane', cafe: 'tw6_cafe', reef: 'tw6_reef', alley: 'tw6_alley' } as const
export const M6_QUEST = 'oth_tw6_keys'
export const M6_HEBO = 'npc_tw6_hebo'
export const M6_SCARF = 'it_tw6_scarf'
export const M6_JOB = 'j_tw6_cafe'
export const M6_UNIFORM = 'bp_tw6_uni'
export const M6_SITE = 's_tw6_tower'
export const M6_CHUTE = 'a_tw6_chute'
export const M6_LAMP = 'it_tw6_lamp'
export const M6_FERRY = 'ns_tw6_ferry'
export const M6_COLONY = { relation: 'col_tw6_rel', sense: 'col_tw6_sense' } as const
export const M6_NET_MAP = 'nm_tw6_cell'

// ---- 地圖 ----

/**
 * 一塊街區的版面：14 × 5，E1 在西、E2 在東，設施標記 F1.. 排在 y=1（和 testWorld 的街一樣）。
 * 地圖的 kind 寫 block（核心的 STREET_MAP_KINDS；任務點的 block 地點、要地與滑道的入口、直播只在街區地圖上作用）。testWorld 與 bodyWorld 的街寫的是 street（不在 STREET_MAP_KINDS 裡），M6 以前的冒煙照舊。
 */
function street(id: string, name: string, facilities: Array<[string, string]>): Rec {
  const row: string[] = Array.from({ length: 14 }, (_, x) => (x === 0 || x === 13 ? '#' : '.'))
  const xs = [1, 4, 7, 10]
  facilities.forEach((_, i) => { row[xs[i]!] = 'F' })
  return {
    id: `m_${id}`, kind: 'block', size: [14, 5],
    sheets: [{
      id: 'street', name, size: [14, 5],
      layout: ['##############', row.join(''), 'E.1........2.E', '#............#', '##############'],
      cells: [
        ...facilities.map(([mark, label], i) => ({ id: mark, at: [xs[i]!, 1], mark: 'F', name: label })),
        { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' },
      ],
      spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [11, 2], cover: 'dense' }],
    }],
  }
}

/** 手畫的圖：標記照版面數出來寫進 cells（每一個要有 name）；extra 是某個標記多帶的欄位；kinds 給 M／P／L 的種類。 */
function sheet(id: string, name: string, layout: string[], o: { extra?: Record<string, Rec>; legend?: Record<string, string>; links?: SheetDef['links']; dark?: boolean; kinds?: Record<string, string> } = {}): SheetDef {
  const def = { id, name, size: [layout[0]!.length, layout.length], layout, ...(o.legend ? { legend: o.legend } : {}), ...(o.links ? { links: o.links } : {}), ...(o.dark ? { dark: true } : {}) } as SheetDef
  return {
    ...def,
    cells: markersInLayout(def).filter((m) => m.mark !== '!').map((m) => ({
      id: m.id, at: m.at, mark: m.mark, name: `標記 ${m.id}`, ...(o.kinds?.[m.mark] ? { kind: o.kinds[m.mark] } : {}), ...(o.extra?.[m.id] ?? {}),
    })),
  } as SheetDef
}

const facility = (type: string, name: string): Rec => ({ type, name })

// ---- 街區、設施種類 ----

const FACILITY_TYPES: Rec[] = [
  ...MECH_FACILITY_TYPES,
  { id: 'fac_tw6_office', name: '樓長室' }, { id: 'fac_tw6_grocer', name: '雜貨店' }, { id: 'fac_tw6_roof', name: '晾衣場' },
  { id: 'fac_tw6_cafe', name: '咖啡店' },
  { id: 'fac_tw6_chart', name: '水道圖攤', functions: ['buy'], reef_chart: { price: 600, reach: 'wall' } },
  { id: 'fac_tw6_door', name: '鐵門' },
]

const MAPS: Rec[] = [
  street(M6_BLOCKS.garage, '車庫街', [['F1', '整備坑'], ['F2', '修車廠']]),
  street(M6_BLOCKS.lane, '四號塔的巷子', [['F1', '樓長室'], ['F2', '阿蓮雜貨'], ['F3', '晾衣場']]),
  street(M6_BLOCKS.cafe, '咖啡街', [['F1', '咖啡店']]),
  street(M6_BLOCKS.reef, '暗礁的水道口', [['F1', '水道圖攤']]),
  street(M6_BLOCKS.alley, '後巷', [['F1', '後巷鐵門'], ['F2', '垃圾投口']]),
]

const block = (id: string, name: string, facilities: Record<string, Rec>, more: Rec = {}): Rec => ({ id, district: M6_DISTRICT, name, kind: 'block', map: `m_${id}`, exits: {}, facilities, ...more })
const BLOCKS: Rec[] = [
  block(M6_BLOCKS.garage, '車庫街', { F1: facility(M6_MECH.yardType, '整備坑'), F2: facility(M6_MECH.shopType, '修車廠') }),
  block(M6_BLOCKS.lane, '四號塔的巷子', { F1: facility('fac_tw6_office', '樓長室'), F2: facility('fac_tw6_grocer', '阿蓮雜貨'), F3: facility('fac_tw6_roof', '晾衣場') }),
  block(M6_BLOCKS.cafe, '咖啡街', { F1: facility('fac_tw6_cafe', '咖啡店') }),
  block(M6_BLOCKS.reef, '暗礁的水道口', { F1: facility('fac_tw6_chart', '水道圖攤') }, { reef: true }),
  block(M6_BLOCKS.alley, '後巷', { F1: facility('fac_tw6_door', '後巷鐵門'), F2: facility('fac_tw6_door', '垃圾投口') }),
]
const DISTRICT = { id: M6_DISTRICT, name: '舊街區', grade: 1, price_mult: 1, blocks: Object.values(M6_BLOCKS), factions: ['f_gang'] }

// ---- 示意線（0021 第十二節；ui 的 oth_demo_hebo 的引擎版）----

const at = (facility?: string): Rec => ({ where: 'block', block: M6_BLOCKS.lane, ...(facility ? { facility } : {}) })
const QUEST: Rec = {
  id: M6_QUEST, title: '何伯的鑰匙', line: 'other',
  summary: '樓長何伯想把一串備用鑰匙交給你，順便託你去雜貨店把一件事談妥。',
  start: { kind: 'npc', npc: M6_HEBO, where: at('F1'), text: '何伯在樓長室裡招手：「有串備用鑰匙，想請你幫個忙。」' },
  nodes: [
    {
      id: 'key', title: '領備用鑰匙', kind: 'story', at: at('F1'), text: '何伯把一串舊鑰匙放在你手心。',
      success: {
        text: '鑰匙很沉，上面貼著三個褪色的樓層標籤。', set_flags: ['oth_tw6_key'], counters: { truth: 1 }, xp: 10,
        feed: { who: M6_HEBO, as: 'witness', text: '樓長把一串舊鑰匙交給了新來的住戶。', delay_hours: 2 },
      },
    },
    {
      id: 'lock', title: '把價錢談妥', kind: 'check', at: at('F2'), requires: { flags: ['oth_tw6_key'], counters: { truth: { min: 1 } } },
      text: '雜貨店的老闆娘不肯鬆口，得好好談。', check: { attr: 'charm', skill: 'negotiate', dc: 10 },
      deadline: { kind: 'days', from: 'oth_tw6_key', days: 5, on_expire: { close: true } },
      success: { text: '她嘆了口氣，把價錢往下壓了一半。', set_flags: ['oth_tw6_deal'] },
    },
    {
      id: 'gate', title: '穿過後門', kind: 'choice', at: at(), requires: { flags: ['oth_tw6_deal'] }, text: '後門口蹲著一隻守夜的野狗。',
      dress: { by: M6_HEBO, until: 'node', quest: M6_QUEST, node: 'gate', items: [{ item: M6_SCARF }], reason: '何伯要你圍上樓裡的紅圍巾，守門的人才認得。' },
      options: [
        { label: '硬闖過去', text: '不繞路，直接闖。', combat: { foes: [{ en: 'en_tw_mook' }] }, success: { text: '野狗夾著尾巴跑了。', set_flags: ['oth_tw6_gate'] } },
        { label: '從後巷繞', text: '多走一段，不驚動牠。', success: { text: '你貼著牆根繞了過去。', set_flags: ['oth_tw6_gate'] } },
      ],
    },
    {
      id: 'loud', title: '當眾宣布', kind: 'story', at: at('F3'), requires: { flags: ['oth_tw6_gate'] }, text: '在晾衣場上把事情講給所有人聽。',
      success: { text: '整棟樓都聽到了。', set_flags: ['oth_tw6_loud'], counters: { wall: 1, hizakura: -1 }, later: { after_hours: 24, npc: M6_HEBO, life: '何伯把後門的事講給整棟樓聽。' } },
    },
    {
      id: 'quiet', title: '悄悄交代', kind: 'story', at: at('F3'), requires: { flags: ['oth_tw6_gate'] }, text: '只和小麥一個人說。',
      success: { text: '只有你們兩個知道。', set_flags: ['oth_tw6_quiet'], counters: { contract: 1 } },
    },
    {
      id: 'finale', title: '把鑰匙還回去', kind: 'story', at: at('F3'),
      requires: { flags_any: ['oth_tw6_loud', 'oth_tw6_quiet'], counters_any: [{ wall: { min: 1 } }, { hizakura: { max: -1 } }, { contract: { min: 1 } }] },
      text: '事情辦完了，只剩鑰匙。', success: { text: '何伯收下鑰匙，說樓下停著一具舊機甲，歸你了。', complete: 'good' },
    },
  ],
  exclusive: [['oth_tw6_loud', 'oth_tw6_quiet']],
  endings: [{ id: 'good', title: '樓長的謝禮', summary: '何伯把樓下的舊機甲留給了你。', reward: { effects: [{ kind: 'mech_grant', frame: M6_MECH.std, pilot: 'pc', where: 'yard' }] } }],
}

const NPCS: Rec[] = [
  { id: M6_HEBO, name: '何伯', kind: 'citizen', age: 70, gender: 'male', guard: 12, wealth: 1, haunts: [{ district: M6_DISTRICT, block: M6_BLOCKS.lane, facility: 'F1' }] },
]

// ---- 打工的制服（issue）----

const cloth = (id: string, name: string, covers: string[], more: Rec = {}): Rec => ({
  id, kind: 'armor', name, desc: `${name}。`, brand: 'starbelle', grade: 1, legal: 'free', price: 100, size: 1, weight: 1, require: [], optional: [], armor: 0, covers, weight_class: 'light', ...more,
})
export const M6_CLOTHES = { shirt: 'bp_tw6_shirt', skirt: 'bp_tw6_skirt', tee: 'bp_tw6_tee' } as const
const CLOTHES: Rec[] = [
  cloth(M6_CLOTHES.shirt, '白襯衫', ['upper']), cloth(M6_CLOTHES.skirt, '百褶裙', ['lower']), cloth(M6_CLOTHES.tee, '喬的 T 恤', ['upper']),
  cloth(M6_UNIFORM, '店員制服', ['upper', 'lower'], { style: { tag: 'cafe', value: 2 }, tags: ['uniform'] }),
]
const JOB: Rec = {
  id: M6_JOB, name: '咖啡店', facility: 'fac_tw6_cafe', employer: M6_HEBO, wage: 10, pay: 'cash',
  stages: [{ name: '店員', mult: 1 }, { name: '領班', mult: 1.5, need: { hours: 40, affinity: 0 } }],
  uniform: { mode: 'issue', items: [{ item: M6_UNIFORM }] },
}
const CAFE_EVENT: Rec = {
  id: 'ev_tw6_cafe', scope: 'street', triggers: ['work'], where: { job: M6_JOB }, blocking: true, text: '客人上門了。',
  options: [{ id: 'o1', text: '招呼他。', outcomes: { any: [] } }],
}

// ---- 牆外（暗礁、沉船帶、渡口、深海、群落、永晝園；照 M6-wall-colony、M6-deep、M6-evergleam 的驗收測試）----

const lace = (id: string, rank: string, mods: Rec = { load: 0.5, attack: -10, evade: -6 }): Rec => ({
  id, name: `測試${id}`, desc: '測試用的網內敵人。', faction: 'f_gang', rank, grades: [1, 5], kind: 'lace', color: 'pink',
  position: { prefer: rank === 'boss' ? [3] : [1, 2], cover_use: 0.5 }, ai: { prefer: 'overloaded', focus: 1, flee_below: 0 },
  constructs: [{ id: `cs_${id}`, class: 'pistol', type: 'neural', ram: 1 }], mods,
})
/** 深海的生物：「牆在震」的海況等級 +1（V 級），兩個人的隊要打得過，數字壓低。 */
const WEAK_CREATURE: Rec = { hp: 0.5, load: 0.5, attack: -20, evade: -12 }
const BIG = 'big'
const OUT_ITEMS: Rec[] = [['it_tw6_aug', '牆外的構裝'], ['it_tw6_dream', '夢的樣本'], ['it_tw6_skin', '牆外的 SKIN'], ['it_tw6_imprint', '一段印記'], ['it_tw6_data', '資料片'], ['it_tw6_special', '船上的怪東西'],
  ['it_tw6_w1', '歡迎廳的毯子'], ['it_tw6_b1', '湯屋的毛巾'], ['it_tw6_o', '原點的鑰匙'], ['it_tw6_tape', '舊母帶']]
  .map(([id, name]) => ({ id, name, desc: `${name}。`, category: 'misc', size: 1, legal: 'free', grade: 4, ...(id === 'it_tw6_aug' || id === 'it_tw6_imprint' ? { tags: [BIG], size: 3 } : {}) }))

const BASE_REGION = { size: [9, 7], carve: [16, 22], sight: 2, cover: 'medium', dc: [10, 13, 16, 19, 22] }
const LAYER0 = { foe: [0, 0], patrol: [0, 0], archive: [0, 0], trap: [0, 0], rest: [0, 0], safe: [0, 0], control: [0, 0], person: [0, 0] }
const REGIONS: Rec[] = [
  { ...BASE_REGION, id: 'fx_tw6_sub', name: '牆邊的子網', map_kind: 'subnet', pressure: 'trace', layer: { ...LAYER0, foe: [1, 1], rest: [1, 1], safe: [1, 1] } },
  { ...BASE_REGION, id: 'fx_tw6_route', name: '路上', map_kind: 'subnet', pressure: 'trace', layer: LAYER0 },
  {
    ...BASE_REGION, id: 'fx_tw6_sink', name: '渡口的淺灘', map_kind: 'subnet', pressure: 'sink', layer: { ...LAYER0, safe: [1, 1] },
    sink: { enter: 0, layer: 0, battle: 0, pleasure_mult: 1, hit_cap: 6, unplug: { base: 0, div: 20, cap: 25, fail: 1 } },
  },
]

// 渡口：一條走廊。入口 E1(1,1)；$1(3,1)、$2(5,1)、$3(7,1) 是流竄 AI 站的格子；$4(9,1) 長休格；$5(11,1) 攤子
export const FERRY_CELLS = { entry: [1, 1], spots: [[3, 1], [5, 1], [7, 1]], rest: [9, 1], stall: [11, 1] } as const
const MAP_FERRY = {
  id: 'map_tw6_ferry', kind: 'subnet', size: [13, 3],
  sheets: [sheet('shore', '淺灘', ['#############', '#E.$.$.$.$.$#', '#############'], { extra: { $1: { rogue_spot: true }, $2: { rogue_spot: true }, $3: { rogue_spot: true }, $4: { colony_rest: true }, $5: { colony_stall: true } } })],
}
// 四軸的群落：門町（園門 welcome、一位流竄 AI 的門）與湯屋街（園門 bath）。入口 E(1,1)、園門 $1(3,1)、流竄 AI 的門 $2(5,1)、$3(7,1) 空著
export const COLONY_CELLS = { entry: [1, 1], door: [3, 1], rogue: [5, 1] } as const
const COLONY_LAYOUT = ['#########', '#E.$.$.$#', '#########']
const MAP_REL = { id: 'map_tw6_rel', kind: 'subnet', size: [9, 3], sheets: [sheet('town', '門町', COLONY_LAYOUT, { extra: { $1: { colony_door: 'welcome' }, $2: { rogue_door: 'rg_tw6_rel' } } })] }
const MAP_SENSE = { id: 'map_tw6_sense', kind: 'subnet', size: [9, 3], sheets: [sheet('street', '湯屋街', COLONY_LAYOUT, { extra: { $1: { colony_door: 'bath' }, $2: { rogue_door: 'rg_tw6_sense' } } })] }
const MAP_CELL = { id: 'map_tw6_cell', kind: 'subnet', size: [3, 3], sheets: [sheet('cell', '單格', ['###', '#E#', '###'], { legend: { ...NET_LEGEND } })] }

export const M6_REEF_SITE = 'ns_tw6_reef'
const NET_SITES: Rec[] = [
  { id: M6_REEF_SITE, name: '暗礁的水道口', kind: 'block', need: 'any', block: M6_BLOCKS.reef, marker: 'F1' },
  { id: M6_FERRY, name: '渡口', kind: 'netrun', need: 'any', setup: { region: 'fx_tw6_sink', grade: 1 }, colony: { wall: true, name: '渡口', map: MAP_FERRY.id } },
  {
    id: M6_COLONY.relation, name: '門町', kind: 'netrun', need: 'any', setup: { region: 'fx_tw6_sub', grade: 1 },
    colony: { axis: 'relation', name: '門町', map: MAP_REL.id, doors: [{ cell: '$1', zone: 'welcome' }], residents: [{ cell: '$2', rogue: 'rg_tw6_rel' }] },
  },
  {
    id: M6_COLONY.sense, name: '湯屋街', kind: 'netrun', need: 'any', setup: { region: 'fx_tw6_sub', grade: 1 },
    colony: { axis: 'sense', name: '湯屋街', map: MAP_SENSE.id, doors: [{ cell: '$1', zone: 'bath' }], residents: [{ cell: '$2', rogue: 'rg_tw6_sense' }] },
  },
]
/** 固定子網：單格；從門町出發、前面接一層生成的路線（M6-net-maps）。 */
const NET_MAPS: Rec[] = [{ id: M6_NET_MAP, name: '門町後面的單間', region: 'fx_tw6_sub', grade: 1, faction: 'f_gang', map: MAP_CELL.id, route: { from: M6_COLONY.relation, region: 'fx_tw6_route', layers: 1 } }]

const LORE = { origin: '牠說自己原本是一段排班程式。', want: '牠想要有人記得牠。', ties: '牠和牆邊的人都處得來。', home: '牠說牠的家在牆外。' }
const rogue = (id: string, name: string, axis: string, o: Rec = {}): Rec => ({ id, name, axis, filter: `ai:${name}`, lore: LORE, ...o })
const ROGUES: Rec[] = [
  rogue('rg_tw6_rel', '毛線披肩的人影', 'relation'), rogue('rg_tw6_rel2', '帳房', 'relation', { tag: 'tg_tw6_rel2' }),
  rogue('rg_tw6_sense', '斗篷的影', 'sense'), rogue('rg_tw6_sense2', '廚娘的影', 'sense'),
  rogue('rg_tw6_body', '水池', 'body'), rogue('rg_tw6_body2', '珊瑚', 'body'),
  rogue('rg_tw6_cos', '人偶長', 'costume'), rogue('rg_tw6_cos2', '千衣', 'costume'),
]
const TAGS: Rec[] = [{ id: 'tg_tw6_rel2', name: '恩與債', axis: 'relation' }]

const SEA_ROWS: Array<[string, string]> = [['sea_tw6_1', 'relation'], ['sea_tw6_2', 'relation'], ['sea_tw6_3', 'sense'], ['sea_tw6_4', 'sense'], ['sea_tw6_5', 'body'], ['sea_tw6_6', 'body'], ['sea_tw6_7', 'look'], ['sea_tw6_8', 'look']]
const SEAS: Rec[] = SEA_ROWS.map(([id, axis], i) => ({ id, name: `海域${i + 1}`, axis, terrain: {}, sediment: ['it_tw6_dream'], habit: `h_tw6_${i + 1}`, creatures: [`en_tw6_c${i + 1}`] }))
const ONE_FOE = { ...LAYER0, foe: [1, 1], archive: [1, 1] }
/**
 * 深海的規則表。首領（bosses）寫的是生物：第二層守閘門的那一場整組（四隻）都換成首領（features/deep 的 foeRefOf），
 * 兩個人的隊打不過四隻 V 級的首領蕾絲（2000 步也分不出結果），冒煙只要走得到「首領的抽法」那一條路。
 */
const DEEP_RULE: Rec = {
  id: 'default', fragment_share: 0, bosses: { whale: ['en_tw6_c1'], vortex: ['en_tw6_c2'] }, dream_foe: 'en_tw6_dreamer',
  sediment: [{ sea: true }, { sea: true }, { items: ['it_tw6_aug'] }, { items: ['it_tw6_dream'] }, { items: ['it_tw6_skin'] }, { items: ['it_tw6_imprint'] }],
  region: { size: [9, 7], carve: [16, 22], layer: ONE_FOE },
}
const WRECK_RULE: Rec = {
  id: 'default',
  ship: {
    name: '無名的船', layers: ['甲板', '船艙', '底艙', '船心'], minion: ['en_tw6_wmin'], elite: ['en_tw6_welite'], boss: ['en_tw6_wsoul', 'en_tw6_wnest'],
    debris: [
      { name: '失落的資料', give: [{ kind: 'cash', amount: [100, 200, 400, 800, 1600] }] }, { name: '舊帳戶', give: [{ kind: 'cred', amount: [50, 100, 200, 400, 800] }] },
      { name: '舊構裝', give: [{ kind: 'item', id: 'it_tw6_aug', qty: 1 }] }, { name: '設計圖', give: [{ kind: 'item', id: 'it_tw6_data', qty: 1 }] },
      { name: '印記', give: [{ kind: 'item', id: 'it_tw6_imprint', qty: 1 }] }, { name: '怪東西', give: [{ kind: 'item', id: 'it_tw6_special', qty: 1 }] },
    ],
    drop: [{ item: 'it_tw6_aug', big: true }], big: [],
  },
  region: { layer: { ...LAYER0, archive: [2, 2], rest: [1, 1], safe: [1, 1] } },
}
const DRIFT = { id: 'drift', name: '水道搬家', text: '水道搬了家，多繞了一個小時。', effects: [{ kind: 'time', hours: 1 }], void_chart: false }
const REEF_RULE: Rec = { id: 'default', reach: { wall: { dc: 0 } }, events: [DRIFT, DRIFT, DRIFT, DRIFT, DRIFT, DRIFT] }

/** 碎片（DATA 6.2 節的寫法）：深海與永晝園都抽。 */
function frag(id: string, name: string, o: { zone: 'welcome' | 'bath' | 'origin'; source: string | null; axis: string | null; tag: string | null; lord?: boolean; rank?: string }): Rec {
  return {
    id, name, desc: `${name}的樣子。`, faction: 'f_gang', grades: [1, 5], rank: o.rank ?? 'minion', kind: 'program', adult: true,
    fragment: { source: o.source, axis: o.axis, zone: o.zone, tag: o.tag, class: 1, lord: o.lord ?? false },
    form_a: { name: `${name}甲`, desc: `${name}的一個樣子。`, attacks: ['一'] }, form_b: { name: `${name}乙`, desc: `${name}的另一個樣子。`, attacks: ['二'] },
    mods: { load: 0.5, attack: -10, evade: -6 }, sync: 'standard', constructs: [{ id: 'hug', class: 'pistol', type: 'neural', ram: 1, marks: o.lord ? ['taint'] : [] }],
    position: { prefer: [1, 2], size: 1, cover_use: 0.4 }, signature: [], ai: { focus: 1, prefer: 'overloaded', mode: 'neural', flee_below: 0 }, defeat: 'polluted',
  }
}
const FRAGMENTS: Rec[] = [
  frag('en_tw6_blanket', '暖毯', { zone: 'welcome', source: 'rg_tw6_rel', axis: 'relation', tag: '溺愛' }),
  frag('en_tw6_steward', '帳房', { zone: 'welcome', source: 'rg_tw6_rel2', axis: 'relation', tag: '恩與債', lord: true, rank: 'elite' }),
  frag('en_tw6_spot', '聚光燈', { zone: 'bath', source: 'rg_tw6_sense', axis: 'sense', tag: '暴露' }),
  frag('en_tw6_cloak', '斗篷的影', { zone: 'bath', source: 'rg_tw6_sense', axis: 'sense', tag: '暴露', lord: true, rank: 'elite' }),
  frag('en_tw6_concierge', '永遠的接待員', { zone: 'origin', source: null, axis: null, tag: null, lord: true, rank: 'boss' }),
]
const YARD_FOE: Rec = {
  id: 'en_tw6_yard', name: '前庭的看門人', desc: '前庭的看門人。', faction: 'f_gang', grades: [1, 5], rank: 'minion', kind: 'program',
  position: { prefer: [2] }, constructs: [{ id: 'zap', class: 'pistol', type: 'neural', ram: 1 }], ai: { focus: 1, flee_below: 0 }, mods: { load: 0.5, attack: -10, evade: -6 },
}
const EVERGLEAM_RULE: Rec = {
  id: 'default',
  layers: [{ name: '前庭', grade: 1 }, { name: '園區 A', grade: 1 }, { name: '園區 B', grade: 1 }, { name: '原點', grade: 1 }],
  region: { layer: { ...LAYER0, foe: [1, 1], archive: [1, 1], rest: [1, 1] } },
  foes: { yard: ['en_tw6_yard'], boss: [] },
  sediment: [
    { zone: { welcome: ['it_tw6_w1'], bath: ['it_tw6_b1'] } }, { zone: { welcome: ['it_tw6_w1'], bath: ['it_tw6_b1'] } },
    { items: ['it_tw6_o'] }, { items: ['it_tw6_dream'] }, { items: ['it_tw6_skin'] }, { items: ['it_tw6_tape'], fallback: 4 },
  ],
}

const OUT_ENEMIES: Rec[] = [
  ...Array.from({ length: 8 }, (_, i) => lace(`en_tw6_c${i + 1}`, 'minion', WEAK_CREATURE)),
  lace('en_tw6_dreamer', 'minion'),
  lace('en_tw6_wmin', 'minion'), lace('en_tw6_welite', 'elite'), lace('en_tw6_wsoul', 'boss'), lace('en_tw6_wnest', 'boss'),
  ...FRAGMENTS, YARD_FOE,
]

// ---- 要地與滑道（M6-sites、M6-areas）----

const hit = (name: string): Rec => ({ from: 'unit', unit: enemyUnit('minion', 1, { name, hp: { now: 1, max: 45 }, evade: -30 }) as unknown as Rec })
const SITE_MAP = {
  id: 'map_tw6_tower', kind: 'site', size: [7, 4],
  sheets: [
    sheet('lobby', '一樓大廳', ['#######', 'E.....<', '#G#E###', '#######'], { links: [{ at: [[6, 1]], to: 'mid' }] }),
    sheet('mid', '二樓', ['#######', '>.E.T.<', '#G#####', '#######'], { links: [{ at: [[0, 1]], to: 'lobby' }, { at: [[6, 1]], to: 'top' }] }),
    sheet('top', '頂樓', ['#######', '>......', '#G#####', '#######'], { links: [{ at: [[0, 1]], to: 'mid' }] }),
  ],
}
const SITE: Rec = {
  id: M6_SITE, name: '灰塔', district: M6_DISTRICT, grade: 1, owner: 'f_corp', map: SITE_MAP.id,
  floors: [{ id: 'lobby', name: '一樓大廳' }, { id: 'mid', name: '二樓辦公室' }, { id: 'top', name: '頂樓' }],
  entries: [
    { id: 'gate', name: '正門', from: { block: M6_BLOCKS.alley, facility: 'F1' }, land: { floor: 'lobby', at: 'E1' }, fight: { foes: [hit('門口的保全')], faction: 'f_corp' } },
    { id: 'vent', name: '通風口', from: { block: M6_BLOCKS.alley, facility: 'F1' }, land: { floor: 1, at: 'E2' }, requires: { kind: 'flag', key: `site:${M6_SITE}:vent_open` } },
  ],
  guards: { lobby: { G1: { foes: [hit('一層保全')], faction: 'f_corp' } }, mid: { G1: { foes: [hit('二層保全')], faction: 'f_corp' } }, top: { G1: { foes: [hit('頂樓保全')], faction: 'f_corp' } } },
  memory: ['vent_open'],
}
/** 第 2 層的任務點：一條只有一點的線（block 開頭：站到後巷就開始）。 */
const SITE_QUEST: Rec = {
  id: 'oth_tw6_floor', title: '二樓的檔案', line: 'other', summary: '灰塔二樓有一份檔案。',
  start: { kind: 'auto', text: '有人託你去灰塔二樓拿一份檔案。' },
  nodes: [{ id: 'file', title: '拿檔案', kind: 'story', at: { where: 'site', site: M6_SITE, floor: 2 }, text: '檔案櫃沒有上鎖。', success: { text: '拿到了。', complete: 'done' } }],
  endings: [{ id: 'done', title: '拿到了' }],
}

const KIND_OF: Record<string, string> = { M: 'rats', P: 'wire', L: 'junk' }
const CHUTE_ROWS: string[][] = [
  ['#####E#####', '#...#.#...#', '#.L.#.#.M.#', '#...#...#.#', '##.####.#.#', '#..P....#R#', '#.#####.#.#', '#...M.....#', '#####>#####'],
  ['#####<#####', '#.....#...#', '#.###.#.L.#', '#.#M..P...#', '#.#.###.###', '#...#R..#.#', '###.#.###.#', '#L..M.....#', '#########>#'],
  ['#########<#', '#...#.....#', '#.L.#.###.#', '#...P.#L#.#', '###.###.#.#', '#M..#...M.#', '#.#.#.#####', '#.#...L..R#', '###########'],
]
const CHUTE_MAP = (() => {
  const ids = ['c1', 'c2', 'c3']
  const find = (rows: string[], ch: string): Array<[number, number]> => rows.flatMap((r, y) => [...r].flatMap((c, x) => (c === ch ? [[x, y] as [number, number]] : [])))
  const sheets = CHUTE_ROWS.map((rows, i) => sheet(ids[i]!, `第 ${i + 1} 層`, rows, {
    dark: true, kinds: KIND_OF,
    links: [...(i > 0 ? [{ at: find(rows, '<'), to: ids[i - 1]! }] : []), ...(i < 2 ? [{ at: find(rows, '>'), to: ids[i + 1]! }] : [])],
  }))
  return { id: 'map_tw6_chute', kind: 'area', size: [11, 9], sheets }
})()
const CASH = (n: number): Rec[] => [{ kind: 'cash', amount: n }]
const CHUTE: Rec = {
  id: M6_CHUTE, name: '垃圾滑道', district: M6_DISTRICT, grade: 1, map: CHUTE_MAP.id, entrance: { block: M6_BLOCKS.alley, facility: 'F2' }, light: 'dark', refresh: { mode: 'leave' },
  encounters: { rats: { foes: [hit('鼠型無人機')] } }, traps: { wire: { name: '漏電的管線', fail: CASH(-5) } }, caches: { junk: { give: CASH(7) } },
}
const LAMP: Rec = { id: M6_LAMP, name: '頭燈', desc: '綁在頭上的小燈。', category: 'tool', size: 1, legal: 'free', tags: ['light'], grade: 1 }

// ---- 合起來 ----

/** M6 加的內容（一包；接在 mediaWorld() 後面）。 */
export function m6Content(): Record<string, Rec[]> {
  return structuredClone({
    // 機甲
    mech_weapon: MECH_WEAPONS, mech_frame: MECH_FRAMES, enemy: [...MECH_ENEMIES, ...OUT_ENEMIES], item: [...MECH_ITEMS, ...OUT_ITEMS, LAMP,
      { id: M6_SCARF, name: '樓裡的紅圍巾', desc: '住戶才有的紅圍巾，守門的人看得懂。', category: 'accessory', grade: 1, size: 0, legal: 'free', tags: ['acc:neck'], weight: 0.1, price: 0 }],
    part: MECH_PARTS, path: [PILOT_PATH], ability: PILOT_ABILITIES,
    // 地方
    facility_type: FACILITY_TYPES, special_map: [...MAPS, MAP_FERRY, MAP_REL, MAP_SENSE, MAP_CELL, SITE_MAP, CHUTE_MAP], district: [DISTRICT], block: BLOCKS,
    // 任務線、人、打工
    quest: [QUEST, SITE_QUEST], npc: NPCS, blueprint: CLOTHES, job: [JOB], event: [CAFE_EVENT],
    // 牆外
    net_region: REGIONS, net_site: NET_SITES, net_map: NET_MAPS, rogue_ai: ROGUES, tendency_tag: TAGS, deep_sea: SEAS,
    deep_rule: [DEEP_RULE], wreck_rule: [WRECK_RULE], reef_rule: [REEF_RULE], evergleam_rule: [EVERGLEAM_RULE],
    evergleam_zone: [{ id: 'welcome', axis: 'relation', give: {}, take: {} }, { id: 'bath', axis: 'sense', give: {}, take: {} }],
    // 要地
    site: [SITE], area: [CHUTE],
  }) as Record<string, Rec[]>
}

/**
 * M6 冒煙的假世界：mediaWorld()（M5）加 m6Content()。給 makeBodyGame 的 `world`：拿掉一個功能時 worldFor 會把它的內容種類與引用它的筆一起濾掉。每次給新的複本。
 * 事件範圍 street 多一個觸發點 work（打工的那一班開事件；只有 where.job 對得上的事件會被挑）。
 */
export function m6World(): ContentPack {
  const pack = mediaWorld()
  for (const [kind, entries] of Object.entries(m6Content())) pack.content[kind] = [...(pack.content[kind] ?? []), ...(entries as unknown as ContentEntry[])]
  const scope = (pack.content.event_scope ?? []).find((s) => s.id === 'street') as unknown as { triggers: Record<string, number> } | undefined
  if (scope) scope.triggers.work = 1
  return pack
}
