// 簾後館介面測試共用的最小假資料與開局（從 M4-ui-curtain.test.ts 抽出來的同一份；M5 的檔期榜與內場直播的介面測試用）。
import { expect, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { ContentPack, Feature } from '@engine/src'
import { makeActor, netWeapon } from '@engine/src/testkit'
import type { Change } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { BRIDGE_PACK, giveBridge } from './giveBridge'
import { wearDeck } from './wearDeck'
import { LIVE_PACK, giveLive } from './giveLive'
import { giveInvite } from './cy2b1-invite'

export type Rec = Record<string, unknown>
export type Eng = ReturnType<typeof useEngine>
void vi

// ---- 假資料 ----
export const TAGS: Rec[] = [{ id: 't_cos', name: '角色扮演', axis: 'costume' }, { id: 't_flow', name: '性別流動', axis: 'body' }, { id: 't_dom', name: '支配', axis: 'relation' }]
export const NIGHTS: Rec[] = [
  { id: 'n_a', name: 'A之夜', faction: 'f_a', tags: ['t_cos'], culture: 'ca' },
  { id: 'n_b', name: 'B之夜', faction: 'f_b', tags: ['t_flow'], culture: 'cb' },
]
export const program = (id: string, rank: string, culture: string): Rec => ({
  id, name: `${culture}的${rank}`, desc: '簾後館的演出者。', faction: 'none', rank, grades: [1, 5], kind: 'program', culture,
  position: { prefer: [2, 3], cover_use: 0.5 }, ai: { prefer: 'overloaded', focus: 1, flee_below: 0 }, constructs: [{ id: `cs_${id}`, class: 'rifle', name: '聚光燈' }],
  forms: {
    a: { name: `${culture}・${rank}・甲`, look: '甲形象的外觀。', points_at: ['male'] },
    b: { name: `${culture}・${rank}・乙`, look: '乙形象的外觀。', points_at: ['female', 'femboy', 'trans_f', 'futa'] },
  },
  neutral: { name: '一團光', look: '沒有輪廓的一團光。' },
})
export const ENEMIES: Rec[] = ['ca', 'cb'].flatMap((c) => ['minion', 'elite', 'boss'].map((r) => program(`${c}_${r}`, r, c)))
export const EVENT_IDS = ['df_stage_foyer', 'df_stage_headliner', 'df_stage_backstage', 'df_stage_vip', 'df_stage_encore']
export const stageEvent = (id: string): Rec => ({
  id, name: id, kind: 'stage', factions: [], fails_commission: false, cast: [{ role: 'a' }], fallback: `${id}_plain`,
  versions: { default: { text: '落幕。', stages: [{ options: [{ id: 'play', text: '上台。', outcomes: { any: [] }, adult_scene: { when: 'always', gate: 'fixed', nature: 'work', role: 'none', goal: 'please', layer: 'net', circles: [['$pc', '$a']] } }] }] } },
})
export const plainEvent = (id: string): Rec => ({
  id: `${id}_plain`, name: id, kind: 'stage', factions: [], fails_commission: false,
  versions: { default: { text: '後台的一段訓話。', stages: [{ options: [{ id: 'talk', text: '聽訓話。', outcomes: { any: [] } }] }] } },
})
export const MAP = {
  id: 'm_t', kind: 'street', size: [14, 5],
  sheets: [{
    id: 'street', name: '街', size: [14, 5], layout: ['##############', '#F.F.F.......#', 'E.1........2.E', '#............#', '##############'],
    cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '簾口' }, { id: 'F2', at: [3, 1], mark: 'F', name: '酒館' }, { id: 'F3', at: [5, 1], mark: 'F', name: '空地' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' }],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [11, 2], cover: 'dense' }],
  }],
}
/** 一塊街區：F1 是簾口（door 為真時才寫 curtain_door）、F2 酒館；落幕的補演要在街上找得到對象，所以每一局都站在街區裡 */
export const worldContent = (door: boolean): Rec => ({
  special_map: [MAP],
  facility_type: [{ id: 'fac_door', name: '簾口', ...(door ? { curtain_door: true } : {}) }, { id: 'fac_bar', name: '酒館' }],
  district: [{ id: 'd_t', name: '測試區', grade: 1, price_mult: 1, blocks: ['b_t'] }],
  block: [{ id: 'b_t', district: 'd_t', name: '測試街', kind: 'block', map: 'm_t', exits: {}, facilities: { F1: { type: 'fac_door', name: '簾口' }, F2: { type: 'fac_bar', name: '酒館' }, F3: { type: 'fac_bar', name: '空地' } } }],
})
export const pack = (door: boolean): ContentPack => ({
  id: 'curtain_ui_test',
  content: {
    tendency_tag: TAGS, enemy: ENEMIES,
    position: [{ id: 'pos_side', name: '並坐', people: 2, roles: [{ id: 'a', upper: true }, { id: 'b', upper: false }], mult: { a: 1, b: 1 }, initiative_drift: 0, tags: [], unlocked_by: null, links: [{ from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'mouth'], to: ['b', 'mouth'] }] }], curtain_night: NIGHTS,
    faction: [{ id: 'f_a', name: '甲公司', short: '甲', class: 'corp' }, { id: 'f_b', name: '乙公司', short: '乙', class: 'corp' }],
    deck: [{ id: 'dk_own', name: '自己的甲板', desc: '測試。', grade: 2, slots: 3, firewall: 12, legal: 'free' }],
    weapon_class: [{ id: 'rifle', name: '步槍', dice: 4, type: 'physical', range: [3, 7], mag: 3, cover_mult: 0.5, pierce: 2, traits: ['long'], attr: 'reflex', skill: 'firearms' }],
    battle_status: (['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: '被干擾。', until: 'own_turn_end', turns: 1, kind: 'debuff' })),
    item: [{ id: 'it_prize', name: '正式版構裝', desc: '獎品。', category: 'misc', grade: 1, size: 0, legal: 'free' }],
    curtain_table: [
      { id: 'tb_order', kind: 'order', rows: [{ weight: 1, name: '台詞', order: 'line' }] },
      { id: 'tb_chest', kind: 'chest', rows: [{ weight: 1, name: '票根箱', stubs: [3, 8] }] },
      { id: 'tb_prize', kind: 'prize', rows: [{ weight: 1, name: '正式版構裝', give: [{ kind: 'item', id: 'it_prize', qty: 1 }] }] },
    ],
    curtain_rule: [{ id: 'default', heat: { highlight: 0 }, feature_bonus: 1 }],
    defeat_event: [...EVENT_IDS.map(stageEvent), ...EVENT_IDS.map(plainEvent)],
    ...worldContent(door),
  },
} as unknown as ContentPack)

/** 戰鬥用：內海的武器很強（整場自動打一定贏）；要輸的測試自己投降 */
export const HELPER: Feature = {
  id: 'curtain_ui_helper',
  install(k) { k.battle.loadout('curtain_ui_helper', (_s, _a, mode) => (mode === 'net' ? { weapons: [netWeapon(60, 14)] } : undefined)) },
}

/** 回答 director.cast 的替身（補演的對象）：生成一位演出者；這份最小內容沒有街上人物的生成規則 */
export const CAST: Feature = {
  id: 'curtain_ui_cast',
  install(k) {
    k.hooks.on('director.cast', 'curtain_ui_cast', ({ state, role }) => {
      const id = `tmp_${state.seq.uid + 1}_${role}`
      return { actor: id, changes: [{ op: 'actor.add', actor: makeActor({ id, name: '演出者', role: 'npc', gender: 'female', ext: { bridge: { sensitivity: 30, tolerance: 30, craving: 30, docility: 30 } } }) } as Change] }
    })
  },
}

export const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
export const give = (id: string, qty = 1, data?: Rec) => ({ op: 'item', id, qty, ...(data ? { data } : {}) }) as never
export const BRIDGE_PIECE = { uid: 'tbr1', bp: 'tbp_bridge', kind_of: 'blueprint', slot: 'bridge', parts: { chip: 'tp_chip32', neuron: 'tp_neuron', software: 'tp_sw_even' }, state: 'new', sink: 0, at: 0 }
export const TASTE3 = ['t_cos', 't_flow', 't_dom']

export interface Opts { seed?: number; cash?: number; door?: boolean; invite?: boolean; mate?: boolean; live?: boolean; channel?: boolean }

/** 一局：主角有橋與自己的甲板、街頭信譽夠；給了邀請函的話已經過了面談（散座）、口味單勾了三項 */
export async function start(o: Opts = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: o.seed ?? 7, testContent: [pack(!!o.door), BRIDGE_PACK, ...(o.live ? [LIVE_PACK] : [])], testFeatures: [HELPER, CAST] })
  expect(e.createCharacter(DRAFT)).toEqual([])
  expect(e.commit({ summary: '給甲板', changes: [give('dk_own', 1, { uid: 'D1' })] })).toBeNull()
  expect(wearDeck(e, 'D1')).toBeNull()
  expect(giveBridge(e)).toBeNull()
  expect(e.commit({ summary: '街頭信譽', changes: [{ op: 'meter', kind: 'rep', key: '_', delta: 40 }, { op: 'cash', delta: (o.cash ?? 3000) - e.money.cash }] as never })).toBeNull()
  if (o.mate) {
    const ext = { bridge: { sensitivity: 30, tolerance: 30, craving: 30, docility: 30 }, cyber: { pieces: [BRIDGE_PIECE, { uid: 'D2', bp: 'dk_own', kind_of: 'deck', slot: 'brain', parts: {}, sink: 0, at: 0 }] }, deck: { slots: [], scripts: [] } }
    const actor = { id: 'm1', name: '阿男', role: 'companion', age: 25, gender: 'male', perks: [], hp: 40, load: 0, afterglow: 0, sink: 0, conditions: [], attrs: { body: 10, reflex: 10, tech: 10, intellect: 10, resolve: 10, charm: 10 }, skills: {}, ext }
    expect(e.commit({ summary: '隊友', changes: [{ op: 'actor.add', actor }, { op: 'party', id: 'm1' }] as never })).toBeNull()
  }
  if (o.live) expect(giveLive(e, { channel: o.channel !== false })).toBeNull()
  expect((await e.world.arrive('b_t', 'F2')).status).toBe('applied')
  return { e, pinia }
}


/** 掃種子：邀請函、面談（骰面由種子決定）：面談過了的那一局 */
export async function joined(o: Opts = {}) {
  for (let seed = 1; seed <= 60; seed++) {
    const g = await start({ ...o, seed })
    expect(giveInvite(g.e, [pack(!!o.door), BRIDGE_PACK, ...(o.live ? [LIVE_PACK] : [])], [HELPER, CAST])).toBeNull()
    await g.e.curtain.interview({ tier: 'floor', skill: 'negotiate' })
    if (g.e.curtain.member()?.member) {
      expect((await g.e.curtain.taste(TASTE3)).status).toBe('applied')
      return g
    }
  }
  throw new Error('找不到面談過得了的種子')
}

// ---- 一趟裡的小工具（和引擎的測試一樣：直接把人放到格子上） ----
export function reveal(e: Eng): void {
  const g = e.net.grid()!
  const rows = Array.from({ length: g.size[1] }, () => '1'.repeat(g.size[0]))
  expect(e.commit({ summary: '看過', action: 'netrun.test', changes: [{ op: 'map.sheet', map: g.map, sheet: g.sheet, seen: rows }] as never })).toBeNull()
}
export const markersOf = (e: Eng, mark: string) => e.net.sheet()!.markers.filter((m) => m.mark === mark)
export function teleport(e: Eng, p: [number, number]): void {
  const g = e.net.grid()!
  expect(e.commit({ summary: '站過去', action: 'netrun.test', changes: [{ op: 'map.at', to: { map: g.map, sheet: g.sheet, x: p[0], y: p[1] } }] as never })).toBeNull()
}
/** 站到一個遭遇節點旁邊（找得走的鄰格） */
export function standNear(e: Eng, p: [number, number]): void {
  const g = e.net.grid()!
  for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
    const [x, y] = [p[0] + dx, p[1] + dy]
    const kind = g.cells[y]?.[x]
    if (!kind || kind === 'wall' || kind === 'net_foe') continue
    teleport(e, [x, y])
    return
  }
  throw new Error('旁邊沒有可以站的格子')
}
export const plainFoe = (e: Eng) => markersOf(e, 'f').find((f) => e.net.grid()!.cells[f.at[1]]![f.at[0]] === 'net_foe')!

