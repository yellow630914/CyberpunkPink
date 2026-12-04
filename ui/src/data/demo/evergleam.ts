import type { ContentEntry } from '@engine/src'
import { CORE_PACK } from '@engine/data'

/**
 * 示意包的永晝園（M6-ui-evergleam；CYBERSPACE 8.9 節、dev/adr/0021 第十一節）：
 *  - 門町的園門（outside.ts 的群落地圖已有一扇 colony_door: welcome）走進去的那一趟要的東西：前庭的看門人、兩筆示意碎片（歡迎回來廳與湯屋各一筆標「主」的，各帶一個雙形象）、
 *    原點的接待員、沉積用的物品、戰敗事件的純文字版；
 *  - 一份只改要改的規則表 evergleam_rule（前庭的敵人、沉積的六列）；園區的給與取用引擎的預設（歡迎回來廳與湯屋）。
 * 園門開不開、帳、沉溺都是引擎的；這裡只有資料。不放進 engine/data；正式內容匯入時整包換掉。
 * 開新局的選項「示意：沉溺 65」（outside.ts 的 demoSinkChanges）把沉溺補到 65：園門才開（沒有傾向標籤時要沉溺 65 以上）。
 */
type Rec = Record<string, unknown>

const YARD_FOE = 'en_demo_ev_yard'
const FRAG = { welcome: 'en_demo_ev_welcome', bath: 'en_demo_ev_bath', origin: 'en_demo_ev_receptionist' } as const
export const EVERGLEAM_DEMO_FOES = { yard: YARD_FOE, ...FRAG } as const

const program = (id: string, name: string, rank: string, extra: Rec = {}): Rec => ({
  id, name, desc: `永晝園裡的${name}。`, faction: 'none', rank, grades: [1, 5], kind: 'program',
  position: { prefer: [2, 3], cover_use: 0.4 }, ai: { prefer: 'overloaded', focus: 1, flee_below: 0 },
  constructs: [{ id: `cs_${id}`, class: 'smg', type: 'neural', ram: 1, marks: [] }], ...extra,
})
/** 一筆碎片：只剩牠想要的那件事（沒有牠的判斷）；兩個形象只換名字、外觀與攻擊的名字，數值相同 */
const fragment = (id: string, name: string, zone: 'welcome' | 'bath' | 'origin', o: { source: string | null; axis: string | null; tag: string | null; rank: string; a: [string, string, string]; b: [string, string, string] }): Rec => program(id, name, o.rank, {
  adult: true, defeat: 'polluted', mods: { load: 0.5 },
  constructs: [{ id: `cs_${id}`, class: 'smg', type: 'neural', ram: 1, marks: ['taint'] }],
  fragment: { source: o.source, axis: o.axis, zone, tag: o.tag, class: 1, lord: true },
  form_a: { name: o.a[0], desc: o.a[1], attacks: [o.a[2]] }, form_b: { name: o.b[0], desc: o.b[1], attacks: [o.b[2]] },
})
const enemy: Rec[] = [
  program(YARD_FOE, '前庭的看門人', 'minion'),
  fragment(FRAG.welcome, '示意・披肩的人影', 'welcome', { source: 'rg_demo_1', axis: 'relation', tag: 'pamper', rank: 'elite', a: ['披肩的人影', '披著毛線披肩的身影，說「歡迎回來」。', '遞來熱茶'], b: ['織披肩的人', '坐在毛線堆裡，朝你招手。', '遞來毛毯'] }),
  fragment(FRAG.bath, '示意・斗篷的影', 'bath', { source: 'rg_demo_2', axis: 'sense', tag: 'voice', rank: 'elite', a: ['斗篷的影', '蒸氣裡披著斗篷的身影。', '潑來熱水'], b: ['蒸氣裡的人', '湯池邊看不清臉的人。', '遞來毛巾'] }),
  fragment(FRAG.origin, '示意・接待員', 'origin', { source: null, axis: null, tag: null, rank: 'boss', a: ['永遠的接待員', '微笑著說歡迎回來，每個人都一樣。', '推薦一個節目'], b: ['接待員', '站在櫃台後面，叫得出你的名字。', '遞來房卡'] }),
]

const item = (id: string, name: string): Rec => ({ id, name, desc: `${name}。永晝園裡拿到的東西。`, category: 'misc', size: 1, legal: 'free', grade: 3 })
const items: Rec[] = [
  item('it_demo_ev_yarn', '暖毯的線頭'), item('it_demo_ev_fringe', '披肩的流蘇'), item('it_demo_ev_scale', '浴桶的水垢'), item('it_demo_ev_steam', '斗篷的蒸氣'),
  item('it_demo_ev_old', '舊平台的晶片'),
]
// 以 engine/data 的 default 為底，只改前庭的敵人與沉積（不整筆蓋掉）
const evergleam_rule: Rec[] = [{
  ...JSON.parse(JSON.stringify((CORE_PACK.content?.evergleam_rule as unknown as Rec[] | undefined)?.find((x) => x.id === 'default') ?? { id: 'default' })) as Rec,
  id: 'default',
  foes: { yard: [YARD_FOE], boss: [] },
  sediment: [
    { name: '這個園區特有的零件', zone: { welcome: ['it_demo_ev_yarn'], bath: ['it_demo_ev_scale'] } }, { name: '這個園區特有的零件', zone: { welcome: ['it_demo_ev_fringe'], bath: ['it_demo_ev_steam'] } },
    { name: '牆外的構裝', items: ['it_demo_aug'] }, { name: '夢的樣本', items: ['it_demo_dream'] }, { name: '舊平台的 SKIN', items: ['it_demo_skin'] }, { name: '舊母帶', items: ['it_demo_ev_old'], fallback: 4 },
  ],
}]
/** 戰敗事件（純文字版）：醒來、沉溺漲、習慣；沒有場景 */
const defeat_event: Rec[] = [{
  id: 'df_polluted_evergleam_plain', name: '醒在園外', kind: 'generic', factions: [], fails_commission: false,
  versions: { default: { text: '你在群落的巷口醒來，身上帶著不是自己的習慣。', stages: [{ options: [{ id: 'wake', text: '爬起來。', outcomes: { any: [] } }] }] } },
}]

export function evergleamContent(): Record<string, ContentEntry[]> {
  return { enemy, item: items, evergleam_rule, defeat_event } as unknown as Record<string, ContentEntry[]>
}
