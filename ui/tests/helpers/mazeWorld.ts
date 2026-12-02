// 迷宮館介面測試共用的最小假資料與開局（從 M3-ui-dive.test.ts 抽出來的同一份；M5-ui-live-houses 用）。
import { expect } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { ContentPack, Feature } from '@engine/src'
import { netWeapon } from '@engine/src/testkit'
import { useEngine } from '../../src/stores/engine'
import { LIVE_PACK, giveLive } from './giveLive'

export type Rec = Record<string, unknown>
export type Eng = ReturnType<typeof useEngine>

// ---- 假資料 ----
export const lace = (id: string, rank: string, color: string): Rec => ({
  id, name: `測試${id}`, desc: '測試用的網內敵人。', faction: 'f_a', rank, grades: [1, 5], kind: 'lace', color,
  position: { prefer: [2, 3], cover_use: 0.5 }, ai: { prefer: 'overloaded', focus: 1, flee_below: 0 },
})
export const program = (id: string, rank: string): Rec => ({
  id, name: `遊戲敵人${id}`, desc: '迷宮館的遊戲敵人。', faction: 'maze', rank, grades: [1, 5], kind: 'program',
  position: { prefer: [2, 3], cover_use: 0.5 }, ai: { prefer: 'overloaded', focus: 1, flee_below: 0 },
})
export const COUNTS0 = { foe: [0, 0], patrol: [0, 0], archive: [0, 0], trap: [0, 0], rest: [0, 0], safe: [0, 0], control: [0, 0], person: [0, 0] }
export const DIGNET = {
  id: 'sub_dig', name: '測試挖的網', map_kind: 'subnet', size: [11, 9], carve: [30, 40], sight: 2, pressure: 'trace', cover: 'medium', dc: [10, 13, 16, 19, 22], oneway: 0.5, fragile: 0.5, loops: 2,
  layer: { ...COUNTS0, foe: [1, 1], rest: [1, 1], archive: [1, 1] }, commission: { ...COUNTS0, foe: [1, 1] }, archive_table: [{ weight: 1, name: '舊檔', give: [{ kind: 'item', id: 'it_chip', qty: 1 }] }], affixes: [],
}
export const E = [{ id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' }]
export const MAP = {
  id: 'm_t', kind: 'street', size: [14, 5],
  sheets: [{
    id: 'street', name: '街', size: [14, 5], layout: ['##############', '#F.F.F.......#', 'E.1........2.E', '#............#', '##############'],
    cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '潛艙店' }, { id: 'F2', at: [3, 1], mark: 'F', name: '雜貨店' }, { id: 'F3', at: [5, 1], mark: 'F', name: '空地' }, ...E],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [11, 2], cover: 'dense' }],
  }],
}
export const PACK: ContentPack = {
  id: 'dive_ui_test',
  content: {
    special_map: [MAP],
    facility_type: [
      { id: 'fac_pod', name: '潛艙店', functions: ['dive'], dive: { fee: 30, rental: 'dk_rent', deposit: 50, safe: 1 } },
      { id: 'fac_plain', name: '商店' },
    ],
    district: [{ id: 'd_t', name: '測試區', grade: 1, price_mult: 1, blocks: ['b_t'] }],
    block: [{ id: 'b_t', district: 'd_t', name: '測試街', kind: 'block', map: 'm_t', exits: {}, facilities: { F1: { type: 'fac_pod', name: '潛艙店「測試」' }, F2: { type: 'fac_plain', name: '雜貨店' }, F3: { type: 'fac_plain', name: '空地' } } }],
    construct: [{ id: 'cs_kit', class: 'weapon', name: '比賽版構裝', desc: '館方的比賽版。', grade: 1, brand: '館', ram: 1, type: 'neural', archetype: 'rifle', legal: 'free' }],
    deck: [{ id: 'dk_rent', name: '租用甲板', desc: '租的。', grade: 1, slots: 2, firewall: 10, legal: 'free' }],
    item: [{ id: 'it_chip', name: '舊晶片', desc: '一枚舊晶片。', category: 'misc', grade: 1, size: 0, legal: 'free' }, { id: 'it_prize', name: '紀念品', desc: '館主給的。', category: 'misc', grade: 1, size: 0, legal: 'free' }],
    weapon_class: [{ id: 'rifle', name: '步槍', dice: 4, type: 'physical', range: [3, 7], mag: 3, cover_mult: 0.5, pierce: 2, traits: ['long'], attr: 'reflex', skill: 'firearms' }],
    battle_status: (['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: '被干擾。', until: 'own_turn_end', turns: 1, kind: 'debuff' })),
    faction: [{ id: 'f_a', name: '甲公司', short: '甲', class: 'corp' }, { id: 'maze', name: '迷宮館', short: '館', class: 'corp' }],
    enemy: [lace('en_pink_m', 'minion', 'pink'), lace('en_pink_e', 'elite', 'pink'), lace('en_white', 'minion', 'white'), lace('en_boss', 'boss', 'black'), program('mz_slime', 'minion'), program('mz_knight', 'elite'), program('mz_king', 'boss')],
    net_region: [DIGNET],
    net_facility: [{ id: 'nf_two', name: '倉儲', layers: ['staff', 'core'], controls: 0 }],
    net_affix: [{ id: 'af_shift', name: '換班中', region: 'sub_dig', fx: { foe_minus: 1 } }],
    net_site: [
      { id: 'site_dig', name: '甲公司的外圍網', kind: 'netrun', need: 'rental', desc: '自己去挖。', setup: { region: 'sub_dig', entry: 'dig', site: 'dig_a', grade: 1, faction: 'f_a', facility: 'nf_two', affixes: ['af_shift'], encounter: [] } },
      { id: 'site_own', name: '深處的網', kind: 'netrun', need: 'deck', desc: '只有自己的甲板進得去。', setup: { region: 'sub_dig', entry: 'dig', site: 'dig_b', grade: 1, faction: 'f_a' } },
    ],
    maze_table: [{ id: 'mz_chest', kind: 'chest', rows: [{ weight: 1, name: '籌碼', chips: [3, 5] }] }, { id: 'mz_prize', kind: 'prize', rows: [{ weight: 1, name: '紀念品', give: [{ kind: 'item', id: 'it_prize', qty: 1 }], chips: 5 }] }],
    maze_rule: [{ id: 'default', brackets: { rookie: { deck: 'dk_rent', kit: ['cs_kit'] } }, mimic: 0, chest_table: 'mz_chest', prize_table: 'mz_prize' }],
  },
} as unknown as ContentPack

/** 戰鬥用：內海的武器很強（整場自動打一定贏） */
export const HELPER: Feature = {
  id: 'dive_ui_helper',
  install(k) {
    k.battle.loadout('dive_ui_helper', (_s, _a, mode) => (mode === 'net' ? { weapons: [netWeapon(60, 14)] } : undefined))
  },
}

export const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}

/** 站在潛艙店（F1）上的一局；at 可以改站在別的設施 */
export async function startMaze(o: { facility?: string; cash?: number; live?: boolean } = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK, ...(o.live ? [LIVE_PACK] : [])], testFeatures: [HELPER] })
  expect(e.createCharacter(DRAFT)).toEqual([])
  // 迷宮館在潛入中報名要有能用的武器構裝（潛入中不能換）：先把館方的比賽版裝好
  expect(e.commit({ summary: '裝比賽版構裝', changes: [{ op: 'actor.ext', id: e.state.pc!, key: 'deck', value: { slots: ['cs_kit'], scripts: [] } }] as never })).toBeNull()
  if (o.cash !== undefined) expect(e.commit({ summary: '設定現金', changes: [{ op: 'cash', delta: o.cash - e.money.cash }] })).toBeNull()
  if (o.live) expect(giveLive(e)).toBeNull()
  expect((await e.world.arrive('b_t', o.facility ?? 'F1')).status).toBe('applied')
  return { e, pinia }
}

