// 0cy 2D：任務畫面測試（tests/quest/M6-ui-quest）用的小任務線包——取代原本拿示意包三條示意線當載具。
// 自足：一塊街區「樓下的巷子」、四個設施（樓長室 F1／雜貨店 F2／晾衣場 F3／牆報板 F4）、一位樓長。
// 三條線：
//   oth_cy_keys　樓長的鑰匙：npc 開頭（樓長室）→ story（領鑰匙）→ check（雜貨店，5 天期限）→ choice（一個選項接戰鬥，帶穿著鎖）→ 互斥的兩條路（晾衣場）→ 結局。
//   oth_cy_order　雜貨店的訂貨：block 開頭（走進雜貨店彈出開頭那一幕），和第一條線的檢定點在同一格。
//   oth_cy_board　牆報的零工：board 開頭（牆報板）。
// 規則一律是引擎的，這裡只有地圖、人與任務。用法：e.newGame({ seed, draft, testContent: [lanePack()] })；之後 e.world.arrive(LANE_BLOCK, 設施標記)。
import type { ContentPack } from '@engine/src'

export const LANE_BLOCK = 'b_cy_lane'
export const LANE_NPC = 'npc_cy_elder'
export const MARK_OFFICE = 'F1'
export const MARK_GROCER = 'F2'
export const MARK_ROOF = 'F3'
export const MARK_BOARD = 'F4'
export const Q_KEYS = 'oth_cy_keys'
export const Q_ORDER = 'oth_cy_order'
export const Q_BOARD = 'oth_cy_board'
export const SCARF = 'it_cy_scarf'

type Rec = Record<string, unknown>
const at = (facility?: string): Rec => ({ where: 'block', block: LANE_BLOCK, ...(facility ? { facility } : {}) })

const MAP = {
  id: 'm_cy_lane', kind: 'block', size: [14, 5],
  sheets: [{
    id: 'street', name: '巷子', size: [14, 5],
    layout: ['##############', '#F..F..F..F..#', 'E.1........2.E', '#............#', '##############'],
    cells: [
      { id: 'F1', at: [1, 1], mark: 'F', name: '樓長室' }, { id: 'F2', at: [4, 1], mark: 'F', name: '雜貨店' }, { id: 'F3', at: [7, 1], mark: 'F', name: '晾衣場' }, { id: 'F4', at: [10, 1], mark: 'F', name: '牆報板' },
      { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' },
    ],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [11, 2], cover: 'dense' }],
  }],
}

const KEYS: Rec = {
  id: Q_KEYS, title: '樓長的鑰匙', line: 'other', summary: '樓長想把一串備用鑰匙交給你，順便託你去雜貨店把價錢談妥。',
  start: { kind: 'npc', npc: LANE_NPC, where: at(MARK_OFFICE), text: '樓長在樓長室裡招手：「有串備用鑰匙，想請你幫個忙。」' },
  nodes: [
    { id: 'key', title: '領備用鑰匙', kind: 'story', at: at(MARK_OFFICE), text: '樓長把一串舊鑰匙放在你手心。', success: { text: '鑰匙很沉，上面貼著三個褪色的樓層標籤。', set_flags: ['oth_cy_key'], counters: { truth: 1 }, xp: 10 } },
    {
      id: 'lock', title: '把價錢談妥', kind: 'check', at: at(MARK_GROCER), requires: { flags: ['oth_cy_key'], counters: { truth: { min: 1 } } },
      text: '雜貨店的老闆娘不肯鬆口，得好好談。', check: { attr: 'charm', skill: 'negotiate', dc: 10 },
      deadline: { kind: 'days', from: 'oth_cy_key', days: 5, on_expire: { close: true } },
      success: { text: '她嘆了口氣，把價錢往下壓了一半。', set_flags: ['oth_cy_deal'] },
    },
    {
      id: 'gate', title: '穿過巷子後門', kind: 'choice', at: at(), requires: { flags: ['oth_cy_deal'] },
      text: '後門口蹲著一隻守夜的野狗。',
      dress: { by: LANE_NPC, until: 'node', quest: Q_KEYS, node: 'gate', items: [{ item: SCARF }], reason: '樓長要你圍上樓裡的紅圍巾，守門的人才認得。' },
      options: [
        { label: '硬闖過去', text: '不繞路，直接闖。', combat: { foes: [{ en: 'en_nora_hound' }] }, success: { text: '野狗夾著尾巴跑了。', set_flags: ['oth_cy_gate'] } },
        { label: '從後巷繞', text: '多走一段，不驚動牠。', success: { text: '你貼著牆根繞了過去。', set_flags: ['oth_cy_gate'] } },
      ],
    },
    { id: 'loud', title: '當眾宣布', kind: 'story', at: at(MARK_ROOF), requires: { flags: ['oth_cy_gate'] }, text: '在晾衣場上把事情講給所有人聽。', success: { text: '整棟樓都聽到了。', set_flags: ['oth_cy_loud'], counters: { wall: 1 } } },
    { id: 'quiet', title: '悄悄交代', kind: 'story', at: at(MARK_ROOF), requires: { flags: ['oth_cy_gate'] }, text: '只和樓長一個人說。', success: { text: '只有你們兩個知道。', set_flags: ['oth_cy_quiet'], counters: { contract: 1 } } },
    {
      id: 'finale', title: '把鑰匙還回去', kind: 'story', at: at(MARK_ROOF),
      requires: { flags_any: ['oth_cy_loud', 'oth_cy_quiet'], counters_any: [{ wall: { min: 1 } }, { contract: { min: 1 } }] },
      text: '事情辦完了，只剩鑰匙。', success: { text: '樓長收下鑰匙，點了點頭。', complete: 'good' },
    },
  ],
  exclusive: [['oth_cy_loud', 'oth_cy_quiet']],
  endings: [{ id: 'good', title: '樓長的謝禮', summary: '樓長欠你一個人情。' }],
}

const ORDER: Rec = {
  id: Q_ORDER, title: '雜貨店的訂貨', line: 'other', summary: '老闆娘有一箱貨要送到樓上。',
  start: { kind: 'block', block: LANE_BLOCK, facility: MARK_GROCER, text: '老闆娘探出頭：「有一箱貨，能幫我送上樓嗎？」' },
  nodes: [{ id: 'carry', title: '把貨交給她', kind: 'story', at: at(MARK_GROCER), text: '一箱罐頭。', success: { text: '貨交出去了。', complete: 'done' } }],
  endings: [{ id: 'done', title: '送到了' }],
}

const BOARD: Rec = {
  id: Q_BOARD, title: '牆報的零工', line: 'other', summary: '牆報板上徵人幫忙搬貨。',
  start: { kind: 'board', block: LANE_BLOCK, text: '徵人：搬貨一晚，管一碗麵。' },
  nodes: [{ id: 'move', title: '搬貨', kind: 'story', at: at(), text: '搬了一晚的貨。', success: { text: '你吃到了那碗麵。', complete: 'done' } }],
  endings: [{ id: 'done', title: '搬完了' }],
}

/** 每次給新的複本 */
export const lanePack = (): ContentPack => structuredClone({
  id: 'cy2d_quest_lane',
  content: {
    facility_type: [{ id: 'fac_cy_office', name: '樓長室' }, { id: 'fac_cy_grocer', name: '雜貨店' }, { id: 'fac_cy_roof', name: '晾衣場' }, { id: 'fac_cy_board', name: '牆報板', board: true }],
    special_map: [MAP],
    district: [{ id: 'd_cy', name: '舊街區', grade: 1, price_mult: 1, blocks: [LANE_BLOCK], factions: [] }],
    block: [{
      id: LANE_BLOCK, district: 'd_cy', name: '樓下的巷子', kind: 'block', map: 'm_cy_lane', exits: {},
      facilities: { F1: { type: 'fac_cy_office', name: '樓長室' }, F2: { type: 'fac_cy_grocer', name: '阿蓮雜貨' }, F3: { type: 'fac_cy_roof', name: '晾衣場' }, F4: { type: 'fac_cy_board', name: '牆報板' } },
    }],
    npc: [{ id: LANE_NPC, name: '樓長', kind: 'citizen', age: 70, gender: 'male', guard: 12, wealth: 1, haunts: [{ district: 'd_cy', block: LANE_BLOCK, facility: MARK_OFFICE }] }],
    item: [{ id: SCARF, name: '樓裡的紅圍巾', desc: '住戶才有的紅圍巾，守門的人看得懂。', category: 'accessory', grade: 1, size: 0, legal: 'free', tags: ['acc:neck'], weight: 0.1, price: 0 }],
    quest: [KEYS, ORDER, BOARD],
  },
} as unknown as ContentPack)
