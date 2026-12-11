// 2B-1：任務視窗的介面測試要一條小任務線——取代原本拿示意包的「何伯的鑰匙」當載具。
// 一個街區、三個設施（樓長室／雜貨店／晾衣場）、一位樓長；任務三個點：領鑰匙（story）→ 談價（check，要先有鑰匙）→ 收尾（story，結局）。
// 結構照引擎測試包 m6/world.ts 的任務線縮小（不含倒數、延後、換裝、戰鬥選項）。規則一律是引擎的，這裡只有地圖、人與任務。
// 用法：e.newGame({ seed, draft, testContent: [questPack()] })；之後 e.world.arrive(QUEST_BLOCK, QUEST_START_MARK)。
import type { ContentPack } from '@engine/src'

export const QUEST_ID = 'oth_cy_keys'
export const QUEST_BLOCK = 'b_cy_lane'
export const QUEST_START_MARK = 'F1'
export const QUEST_LOCK_MARK = 'F2'
const NPC = 'npc_cy_elder'

const at = (facility?: string): Record<string, unknown> => ({ where: 'block', block: QUEST_BLOCK, ...(facility ? { facility } : {}) })
const MAP = {
  id: 'm_cy_lane', kind: 'block', size: [14, 5],
  sheets: [{
    id: 'street', name: '巷子', size: [14, 5],
    layout: ['##############', '#F..F..F.....#', 'E.1........2.E', '#............#', '##############'],
    cells: [
      { id: 'F1', at: [1, 1], mark: 'F', name: '樓長室' }, { id: 'F2', at: [4, 1], mark: 'F', name: '雜貨店' }, { id: 'F3', at: [7, 1], mark: 'F', name: '晾衣場' },
      { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' },
    ],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [11, 2], cover: 'dense' }],
  }],
}
const QUEST = {
  id: QUEST_ID, title: '樓長的鑰匙', line: 'other', summary: '樓長想把一串備用鑰匙交給你，順便託你去雜貨店把價錢談妥。',
  start: { kind: 'npc', npc: NPC, where: at('F1'), text: '樓長在樓長室裡招手：「有串備用鑰匙，想請你幫個忙。」' },
  nodes: [
    { id: 'key', title: '領備用鑰匙', kind: 'story', at: at('F1'), text: '樓長把一串舊鑰匙放在你手心。', success: { text: '鑰匙很沉，上面貼著三個褪色的樓層標籤。', set_flags: ['oth_cy_key'], counters: { truth: 1 }, xp: 10 } },
    {
      id: 'lock', title: '把價錢談妥', kind: 'check', at: at('F2'), requires: { flags: ['oth_cy_key'], counters: { truth: { min: 1 } } },
      text: '雜貨店的老闆娘不肯鬆口，得好好談。', check: { attr: 'charm', skill: 'negotiate', dc: 10 },
      success: { text: '她嘆了口氣，把價錢往下壓了一半。', set_flags: ['oth_cy_deal'] },
    },
    { id: 'finale', title: '把鑰匙還回去', kind: 'story', at: at('F3'), requires: { flags: ['oth_cy_deal'] }, text: '事情辦完了，只剩鑰匙。', success: { text: '樓長收下鑰匙，點了點頭。', complete: 'good' } },
  ],
  endings: [{ id: 'good', title: '樓長的謝禮', summary: '樓長欠你一個人情。' }],
}

/** 每次給新的複本 */
export const questPack = (): ContentPack => structuredClone({
  id: 'cy2b1_quest',
  content: {
    facility_type: [{ id: 'fac_cy_office', name: '樓長室' }, { id: 'fac_cy_grocer', name: '雜貨店' }, { id: 'fac_cy_roof', name: '晾衣場' }],
    special_map: [MAP],
    district: [{ id: 'd_cy', name: '舊街區', grade: 1, price_mult: 1, blocks: [QUEST_BLOCK], factions: [] }],
    block: [{ id: QUEST_BLOCK, district: 'd_cy', name: '樓下的巷子', kind: 'block', map: 'm_cy_lane', exits: {}, facilities: { F1: { type: 'fac_cy_office', name: '樓長室' }, F2: { type: 'fac_cy_grocer', name: '阿蓮雜貨' }, F3: { type: 'fac_cy_roof', name: '晾衣場' } } }],
    npc: [{ id: NPC, name: '樓長', kind: 'citizen', age: 70, gender: 'male', guard: 12, wealth: 1, haunts: [{ district: 'd_cy', block: QUEST_BLOCK, facility: 'F1' }] }],
    quest: [QUEST],
  },
} as unknown as ContentPack)
