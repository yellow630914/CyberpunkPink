// 驗收測試：工單 0km-FU2「核心與道具的收尾」；dev/adr/0128；docs/systems/DATA.md 7.9 節「道具在戰鬥中的用法」。不變式（待編號）見 dev/invariants.md 末尾。
// 一、核心的 item.use 收只寫分層的寫法（{ meat?, net? }，每一層是一份完整的用法）；讀的人經核心的 itemUseFor 取這個戰場的那一份（combat 的使用道具、cyberware 的藥泵、netrun 探索中降追蹤度）。
//     腳本暫時要寫 use 本身（deck 的 ready 擋；內海的戰鬥改讀 itemUseFor 是工單 0km-FU2-net，驗收測試在 engine/tests/pending/0km-FU2-net.test.ts）。
// 二、防掃描的義體那一半：掃橋（cyberware 的 scanAnswer）讀衍生數值 scan_block，本來掃得到的義體裡最小的 N 件不列（一樣大照 uid）。
// 三、錄影紀錄：成人場景結束的結果帶 recording: true（0kn-S5）時，media 多記一則「場景裡的鏡頭」（固定機位、主角拍、等級 1）。
// 四、構裝後門鑰匙燒掉最後一件時，甲板槽上記著它的格子也清掉（deck 的效果 deck_unslot；netrun 的 spendKey 用名字請它）。
// 內容一律用測試自帶的最小假資料；戰鬥狀態用 engine/data/rules/battle_statuses.json（真的）。

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { BattleSetup, BattleUnit, Change, ContentPack, Feature, ItemEntry, Kernel, ReportDraft } from '../../src'
import { ITEM_USE_TARGETS, attachActivityEnd, clone, createKernel, effectCtx, endActivity, itemUseFor, itemUseLayered, itemUseProblems } from '../../src'
import { characterFeature } from '../../src/features/character'
import { combatFeature } from '../../src/features/combat'
import { useOf } from '../../src/features/combat/items'
import { CYBER_SCAN_BLOCK_STAT, pumpItemBlock, scanAnswer, scanBlockOf } from '../../src/features/cyberware'
import { DECK_UNSLOT_EFFECT, deckFeature, deckOf, equipDraft, installDraft } from '../../src/features/deck'
import { gearFeature } from '../../src/features/gear'
import { MEDIA_SCENE_CAM_GRADE, mediaFeature, readMedia } from '../../src/features/media'
import { medicalFeature } from '../../src/features/medical'
import { spendKey, traceItemsOf } from '../../src/features/netrun'
import { enemyUnit, makeGame } from '../../src/testkit'

type Rec = Record<string, any>

const STATUSES = JSON.parse(readFileSync(new URL('../../data/rules/battle_statuses.json', import.meta.url), 'utf8')) as Rec[]
const sys = (changes: Change[], action = 'test.give', extra: Partial<ReportDraft> = {}): ReportDraft => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試。' }, ...extra })

// ===================================================================================================================
// 一、核心的 item.use 收只寫分層的寫法
// ===================================================================================================================

const item = (id: string, name: string, more: Rec = {}): Rec => ({ id, name, desc: `${name}。`, category: 'consumable', grade: 1, size: 1, legal: 'free', ...more })
const HEAL = (n: number) => [{ op: 'heal', amount: n }]
const VENT = (n: number) => [{ op: 'vent', amount: n }]
/** 只寫分層：現實花 2 點補 3 血，內海花 1 點散 2 熱。 */
const DUAL = item('it_dual', '雙層貼片', { use: { meat: { ap: 2, target: 'self', effects: HEAL(3) }, net: { ap: 1, target: 'self', effects: VENT(2) } } })
/** 只寫內海那一層。 */
const NET_ONLY = item('it_net_only', '只在內海的貼片', { use: { net: { ap: 1, target: 'self', effects: VENT(1) } } })
/** 只寫現實那一層、對自己用的藥（藥泵放得進去）。 */
const DRUG_MEAT = item('drug_meat', '現實的藥', { category: 'drug', use: { meat: { ap: 1, target: 'self', effects: HEAL(2) } } })
/** 只寫內海那一層的藥（藥泵在現實注射，放不了）。 */
const DRUG_NET = item('drug_net', '內海的藥', { category: 'drug', use: { net: { ap: 1, target: 'self', effects: VENT(1) } } })
/** 舊寫法（use 本身）照舊。 */
const PLAIN = item('it_plain', '止痛貼', { use: { ap: 1, target: 'self', modes: ['meat'], effects: HEAL(1) } })

const bp = (id: string, kind: string, more: Rec): Rec => ({ id, kind, name: id, desc: `${id}。`, brand: 'starbelle', grade: 1, legal: 'register', price: 100, size: 1, weight: 1, require: [], optional: [], ...more })
const USE_PACK = (extra: Rec[] = []): ContentPack => ({
  id: 'fu2_use',
  content: {
    skill: ['firearms', 'brawl'].map((id) => ({ id, name: id, attr: id === 'firearms' ? 'reflex' : 'body', desc: `${id}。` })),
    weapon_class: [{ id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' }],
    blueprint: [bp('bp_pistol', 'weapon', { class: 'pistol', carry: 'side' })],
    item: clone([DUAL, NET_ONLY, DRUG_MEAT, DRUG_NET, PLAIN, ...extra]),
    battle_status: clone(STATUSES),
  } as unknown as ContentPack['content'],
})
const USE_FEATURES = [characterFeature, combatFeature, gearFeature, medicalFeature]

function useGame(quick: Array<[string, number]> = []) {
  const { game } = makeGame({
    features: USE_FEATURES, content: [USE_PACK()], seed: 7,
    pc: { hp: 40, attrs: { reflex: 14 }, skills: { firearms: 2, brawl: 3 } },
    patch: { inventory: quick.map(([id, qty]) => ({ id, qty })) as never },
  })
  if (quick.length) game.commit(sys([{ op: 'gear.quick', id: 'pc', items: quick.map(([item, qty]) => ({ item, qty })) } as never], 'gear.quick'))
  return game
}
type UG = ReturnType<typeof useGame>
const SETUP: BattleSetup = {
  mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [{ from: 'actor', id: 'pc' }],
  foes: [{ from: 'unit', unit: enemyUnit('minion', 1, { weapon: 'pistol', ap: { now: 0, max: 0, regen: 0 } }) }] as never, origin: { escapable: true, place: '測試的巷子' },
}
function fight(g: UG): BattleUnit {
  g.startBattle(SETUP)
  const b = g.state.battle!
  b.turn = b.order.indexOf('a1')
  const u = b.units.a1!
  u.ap.now = u.ap.max
  return u
}

describe('一、核心的 item.use 收只寫分層的寫法（dev/adr/0128 第一節）', () => {
  it('只寫 { meat }、{ net }、{ meat, net } 都載得進來；use 本身與「use 本身＋分層」的舊寫法照舊', () => {
    const k = createKernel([])
    k.content.loadPack({ id: 'fu2_core', content: { item: clone([DUAL, NET_ONLY, DRUG_MEAT, DRUG_NET, PLAIN]) } } as never)
    expect(k.content.get<ItemEntry>('item', 'it_dual')?.use).toMatchObject({ meat: { ap: 2 }, net: { ap: 1 } })
    for (const e of [DUAL, NET_ONLY, DRUG_MEAT, PLAIN]) expect(itemUseProblems(e.use), e.id).toEqual([])
    expect(itemUseProblems({ ap: 1, target: 'foe', modes: ['net'], effects: VENT(1), meat: { ap: 2, target: 'foe', range: [1, 4], effects: HEAL(1) } })).toEqual([])
  })

  it('功能的載入檢查（combat 的 checkItems）也收：每一層的效果照那一層查', () => {
    const g = useGame()
    expect(g.k.content.get<ItemEntry>('item', 'it_net_only')).toBeTruthy()
    // 某一層的效果是沒有人註冊的：照那一層的位置擋下
    expect(() => makeGame({ features: USE_FEATURES, content: [USE_PACK([item('it_bad_fx', '壞效果', { use: { net: { ap: 1, target: 'self', effects: [{ op: 'no_such_op' }] } } })])] })).toThrow(/it_bad_fx.*use\.net/)
  })

  it('擋下：use 是空的、某一層不是物件、某一層缺 effects、只寫分層卻寫 modes、use 本身只寫一半、ap 超過 3', () => {
    expect(itemUseProblems({})).toEqual(['use.ap 要是 0～3 的整數'])
    expect(itemUseProblems('x')).toEqual(['use 要是 { ap, target, effects, … }，或分層寫 { meat?, net? }'])
    expect(itemUseProblems({ meat: 'x' })).toEqual(['use.meat 要是一份完整的用法 { ap, target, effects, … }'])
    expect(itemUseProblems({ net: { ap: 1, target: 'self' } })).toEqual(['use.net.effects 要是 { op, ... } 的陣列（至少一筆）'])
    expect(itemUseProblems({ modes: ['net'], net: { ap: 1, target: 'self', effects: VENT(1) } })).toEqual(['use.modes：只寫分層（meat、net）時由層決定哪個戰場用，不寫 modes'])
    // use 本身寫了 ap 就是「use 本身」的寫法：target、effects 都要寫
    expect(itemUseProblems({ ap: 1, meat: { ap: 1, target: 'self', effects: HEAL(1) } })).toEqual([`use.target 只能是 ${ITEM_USE_TARGETS.join('、')}`, 'use.effects 要是 { op, ... } 的陣列（至少一筆）'])
    expect(itemUseProblems({ meat: { ap: 9, target: 'self', effects: HEAL(1) } })).toEqual(['use.meat.ap 要是 0～3 的整數'])
    expect(itemUseProblems({ meat: { ap: 1, target: 'self', range: [1, 2], effects: HEAL(1) } })).toEqual(['use.meat.range 只有對一個敵人用的道具（target: foe）才能寫'])
    // 載入時擋下（核心的 item 種類），訊息帶這一筆的 id
    const k = createKernel([])
    expect(() => k.content.loadPack({ id: 'fu2_bad', content: { item: [item('it_bad', '壞的', { use: { net: { ap: 1, target: 'self' } } })] } } as never)).toThrow(/it_bad/)
    expect(() => createKernel([]).content.loadPack({ id: 'fu2_bad2', content: { item: [item('it_bad2', '壞的', { use: {} })] } } as never)).toThrow(/it_bad2/)
  })

  it('itemUseFor：這一層寫了就用這一層；只寫分層而這一層沒寫是用不了；use 本身照 modes；combat 的 useOf 是同一個', () => {
    const g = useGame()
    const get = (id: string) => g.k.content.get<ItemEntry>('item', id)!
    expect(itemUseFor(g.k.content, get('it_dual'), 'meat')).toMatchObject({ ap: 2, effects: HEAL(3) })
    expect(itemUseFor(g.k.content, get('it_dual'), 'net')).toMatchObject({ ap: 1, effects: VENT(2) })
    expect(itemUseFor(g.k.content, get('it_net_only'), 'meat')).toBeUndefined()
    expect(itemUseFor(g.k.content, get('it_net_only'), 'net')).toMatchObject({ ap: 1 })
    expect(itemUseFor(g.k.content, get('it_plain'), 'meat')).toMatchObject({ ap: 1 })
    expect(itemUseFor(g.k.content, get('it_plain'), 'net')).toBeUndefined()
    expect(itemUseFor(g.k.content, undefined, 'meat')).toBeUndefined()
    expect(itemUseFor(g.k.content, { use: 'x' } as never, 'meat')).toBeUndefined()
    for (const id of ['it_dual', 'it_net_only', 'it_plain']) for (const mode of ['meat', 'net']) expect(useOf(g.k, get(id), mode)).toEqual(itemUseFor(g.k.content, get(id), mode))
    expect(itemUseLayered(get('it_dual'))).toBe(true)
    expect(itemUseLayered(get('it_plain'))).toBe(false)
    expect(itemUseLayered(undefined)).toBe(false)
  })

  it('現實的戰鬥用只寫分層的道具：花 meat 那一層的 ap、效果照那一層；只有內海那一層的不列在「用」裡', () => {
    const g = useGame([['it_dual', 1], ['it_net_only', 1]])
    const u = fight(g)
    g.state.battle!.units.a1!.hp!.now = 20
    const items = (g.battleOptions()!.actions.find((a) => a.id === 'item')!.picks ?? []).find((p) => p.key === 'item')?.options?.map((o) => o.value)
    expect(items).toEqual(['it_dual'])
    const r = g.battleAct({ action: 'item', target: { unit: 'a1' }, pick: { item: 'it_dual' } })
    expect(r.reasons ?? []).toEqual([])
    expect(r.status).toBe('applied')
    expect(g.battle!.units.a1!.hp!.now).toBe(23)
    expect(g.battle!.units.a1!.ap.now).toBe(u.ap.max - 2)
  })

  it('探索中用物品降追蹤度（netrun 的 traceItemsOf）讀內海那一份：只寫 net 那一層的認得；只寫 meat 那一層的不算；use 本身照 modes', () => {
    const TRACE = (n: number) => [{ op: 'net.trace', amount: n }]
    const items = [
      item('it_noise_net', '分層雜訊包', { use: { net: { ap: 1, target: 'self', effects: TRACE(-10) } } }),
      item('it_noise_meat', '現實的雜訊包', { use: { meat: { ap: 1, target: 'self', effects: TRACE(-10) } } }),
      item('it_noise_plain', '雜訊包', { use: { ap: 1, target: 'self', modes: ['net'], effects: TRACE(-5) } }),
      item('it_noise_mixed', '兩用貼片', { use: { ap: 1, target: 'self', modes: ['meat'], effects: HEAL(1), net: { ap: 1, target: 'self', effects: TRACE(-3) } } }),
    ]
    const g = makeGame({ content: [{ id: 'fu2_trace', content: { item: items } } as never], patch: { inventory: items.map((i) => ({ id: i.id, qty: 1 })) as never } }).game
    expect(traceItemsOf(g.k, g.state).map((x) => [x.id, x.amount])).toEqual([['it_noise_net', -10], ['it_noise_plain', -5], ['it_noise_mixed', -3]])
  })

  it('腳本（script 標籤）暫時要寫 use 本身：只寫分層的載入時擋下（deck 的 ready；內海的戰鬥還直接讀 use 本身，工單 0km-FU2-net 拿掉）', () => {
    const pack = (e: Rec): ContentPack => ({ id: 'fu2_script', content: { item: [e] } } as never)
    const layered = item('it_script_layered', '分層腳本', { tags: ['script'], use: { meat: { ap: 1, target: 'self', effects: HEAL(1) }, net: { ap: 1, target: 'self', effects: VENT(1) } } })
    expect(() => makeGame({ features: [characterFeature, deckFeature], content: [pack(layered)] })).toThrow(/item\/it_script_layered.*0km-FU2-net/)
    // 寫 use 本身（內海那一半）＋ use.meat 的腳本照舊載得進來；不是腳本的只寫分層道具也照舊
    const mixed = item('it_script_mixed', '腳本', { tags: ['script'], use: { ap: 1, target: 'self', modes: ['net'], effects: VENT(1), meat: { ap: 2, target: 'self', effects: HEAL(1) } } })
    expect(() => makeGame({ features: [characterFeature, deckFeature], content: [pack(mixed)] })).not.toThrow()
    expect(() => makeGame({ features: [characterFeature, deckFeature], content: [pack(DUAL)] })).not.toThrow()
  })

  it('藥泵（cyberware，只在現實注射）：只寫 meat 那一層、對自己的藥放得進去；只寫 net 那一層的放不了', () => {
    const g = useGame()
    expect(pumpItemBlock(g.k, 'drug_meat')).toBeNull()
    expect(pumpItemBlock(g.k, 'drug_net')).toBe('內海的藥沒有戰鬥中用的方法，藥泵放不了。')
  })
})

// ===================================================================================================================
// 二、防掃描的義體那一半
// ===================================================================================================================

const part = (id: string, type: string, more: Rec = {}): Rec => ({ id, name: id, type, material: 'mech', brand: 'b', grade: 1, price: 0, legal: 'free', cells: 1, stats: {}, weight: 1, size: 1, state: 'new', ...more })
const PARTS = [part('pt_steel_frame', 'frame'), part('pt_steel_blade', 'blade'), part('pt_immune_blade', 'blade', { traits: ['scan_immune'] }), part('pt_block_frame', 'frame', { stats: { scan_block: 1 } })]
const cyberBp = (id: string, size?: number): Rec => ({
  id, kind: 'cyberware', name: id, desc: '一件義體。', brand: 'b', grade: 1, legal: 'register', price: 900, slot: 'arm', invasiveness: 'invasive', sink_cost: 3,
  require: [{ type: 'frame' }, { type: 'blade' }], optional: [], ...(size === undefined ? {} : { size }),
})
const CYBER_PACK: ContentPack = {
  id: 'fu2_cyber',
  content: {
    part: PARTS,
    blueprint: [cyberBp('bp_big', 3), cyberBp('bp_mid', 2), cyberBp('bp_small', 1), cyberBp('bp_nosize')],
    item: [item('tool_jammer', '屏蔽器', { category: 'tool', size: 0, effects: [{ stat: 'scan_block', amount: 2 }] })],
  } as never,
}
const STEEL = { frame: 'pt_steel_frame', blade: 'pt_steel_blade' }
const piece = (uid: string, bpId: string, slot: string, parts: Rec = STEEL): Rec => ({ uid, bp: bpId, kind_of: 'blueprint', slot, parts, sink: 3, at: 0 })

/** 測試自己的 scan_block：主角 ext.sb 的數字（gear 定義的那一個在下面另外測）。 */
const SB_TOY: Feature = {
  id: 'fu2_scan_block_toy',
  install(k: Kernel) {
    k.stats.defineStat({ id: 'scan_block', owner: 'fu2_scan_block_toy', name: '防掃描', base: (state, actor) => (typeof state.actors[actor]?.ext.sb === 'number' ? (state.actors[actor]!.ext.sb as number) : 0) })
  },
}
function cyberGame(pieces: Rec[], o: { features?: Feature[]; sb?: number; inventory?: Rec[] } = {}) {
  const g = makeGame({ features: o.features ?? [SB_TOY], content: [CYBER_PACK], patch: { inventory: clone(o.inventory ?? []) as never } }).game
  g.state.actors.pc!.ext.cyber = { pieces: clone(pieces) }
  if (o.sb !== undefined) g.state.actors.pc!.ext.sb = o.sb
  return g
}
const listed = (g: ReturnType<typeof cyberGame>) => scanAnswer(g.k, g.state, 'pc')?.cyber?.items.map((i) => i.uid)
const FOUR = [piece('x4', 'bp_big', 'arm_l'), piece('x3', 'bp_mid', 'arm_r'), piece('x2', 'bp_small', 'leg_l'), piece('x1', 'bp_nosize', 'leg_r')]

describe('二、防掃描的義體那一半（scan_block；dev/adr/0128 第二節）', () => {
  it('沒有防掃描（沒有人定義 scan_block，或是 0）：每一件掃得到的都列', () => {
    const none = cyberGame(FOUR, { features: [] })
    expect(scanBlockOf(none.k, none.state, 'pc')).toBe(0)
    expect(listed(none)).toEqual(['x4', 'x3', 'x2', 'x1'])
    expect(listed(cyberGame(FOUR, { sb: 0 }))).toEqual(['x4', 'x3', 'x2', 'x1'])
    expect(CYBER_SCAN_BLOCK_STAT).toBe('scan_block')
  })

  it('N 點：本來掃得到的最小的 N 件不列（大小照設計圖，沒寫當 0）；列出來的照身上的順序', () => {
    expect(listed(cyberGame(FOUR, { sb: 1 }))).toEqual(['x4', 'x3', 'x2'])
    expect(listed(cyberGame(FOUR, { sb: 2 }))).toEqual(['x4', 'x3'])
    expect(listed(cyberGame(FOUR, { sb: 3 }))).toEqual(['x4'])
    // 全部蓋掉：沒有義體要回答（跟身上沒有義體一樣）
    expect(scanAnswer(cyberGame(FOUR, { sb: 9 }).k, cyberGame(FOUR, { sb: 9 }).state, 'pc')).toBeUndefined()
  })

  it('一樣大照 uid；小數無條件捨去、負的當 0', () => {
    const same = [piece('b2', 'bp_mid', 'arm_l'), piece('a9', 'bp_mid', 'arm_r'), piece('c1', 'bp_mid', 'leg_l')]
    expect(listed(cyberGame(same, { sb: 1 }))).toEqual(['b2', 'c1'])
    expect(listed(cyberGame(same, { sb: 2 }))).toEqual(['c1'])
    expect(listed(cyberGame(same, { sb: 1.9 }))).toEqual(['b2', 'c1'])
    expect(listed(cyberGame(same, { sb: -3 }))).toEqual(['b2', 'a9', 'c1'])
  })

  it('本來就掃不到的（每個零件都帶防掃描）不佔 N：N 從掃得到的裡面算', () => {
    const pieces = [piece('x0', 'bp_nosize', 'arm_l', { frame: 'pt_block_frame', blade: 'pt_immune_blade' }), piece('x2', 'bp_small', 'arm_r'), piece('x3', 'bp_mid', 'leg_l')]
    expect(listed(cyberGame(pieces, { sb: 0 }))).toEqual(['x2', 'x3'])
    expect(listed(cyberGame(pieces, { sb: 1 }))).toEqual(['x3'])
  })

  it('真的 scan_block（features/gear：背包裡的工具 effects 加 2）：最小的兩件不列', () => {
    const g = cyberGame(FOUR, { features: [gearFeature], inventory: [{ id: 'tool_jammer', qty: 1 }] })
    expect(scanBlockOf(g.k, g.state, 'pc')).toBe(2)
    expect(listed(g)).toEqual(['x4', 'x3'])
    const bare = cyberGame(FOUR, { features: [gearFeature] })
    expect(listed(bare)).toEqual(['x4', 'x3', 'x2', 'x1'])
  })
})

// ===================================================================================================================
// 三、錄影紀錄：成人場景的鏡頭
// ===================================================================================================================

/** 測試自己的鏡頭：主角 ext.rec 的數字是錄影義體的等級（和 M7-post-media 的替身一樣）。 */
const LENS_TOY: Feature = {
  id: 'fu2_lens_toy',
  install(k: Kernel) {
    k.stats.addStatProvider('rec_grade', 'fu2_lens_toy', (state, actor) => {
      const v = state.actors[actor]?.ext.rec
      return typeof v === 'number' ? [{ label: '測試鏡頭', value: v, source: 'cyber' }] : []
    })
  },
}
const MEDIA_PACK: ContentPack = { id: 'fu2_media', content: { npc: [{ id: 'npc_ann', name: '安' }, { id: 'npc_shy', name: '怕鏡頭的', no_rec: true }] } as never }
function mediaGame(o: { rec?: number } = {}) {
  return makeGame({ features: [mediaFeature, LENS_TOY], content: [MEDIA_PACK], seed: 5, pc: o.rec === undefined ? {} : { ext: { rec: o.rec } } }).game
}
type MG = ReturnType<typeof mediaGame>
const recs = (g: MG) => Object.values(readMedia(g.state).records)
function endScene(g: MG, result: Rec, record?: Rec, id = 'sc1'): Rec[] {
  const before = recs(g).length
  const e = endActivity(g.k, { state: g.state, kind: 'scene', id, origin: { by: 'test', ...(record ? { ext: { record } } : {}) }, outcome: 'done', result })
  g.commit(attachActivityEnd(sys([...e.changes], 'scene.end'), e))
  return recs(g).slice(before) as Rec[]
}

describe('三、成人場景的鏡頭開著（result.recording；dev/adr/0128 第三節）', () => {
  it('主角身上沒有鏡頭：沒寫 recording 的記一則沒錄到的（by null）；recording: true 記一則場景鏡頭錄的', () => {
    const g = mediaGame()
    const off = endScene(g, { with: 'npc_ann' }, undefined, 'sc_a')
    expect(off).toHaveLength(1)
    expect(off[0]).toMatchObject({ by: null, miss: 'none', source: { kind: 'scene', ref: 'sc_a' } })
    const on = endScene(g, { with: 'npc_ann', recording: true }, undefined, 'sc_b')
    expect(on).toHaveLength(1)
    expect(on[0]).toMatchObject({ by: 'pc', grade: MEDIA_SCENE_CAM_GRADE, pov: { kind: 'fixed' }, source: { kind: 'scene', ref: 'sc_b' }, event: 'scene:sc_b' })
    expect(MEDIA_SCENE_CAM_GRADE).toBe(1)
    expect(on[0]!.marks).toEqual(expect.arrayContaining(['adult']))
  })

  it('大家都看得到鏡頭開著：記成都同意；資料寫明 covert 的照舊蓋過', () => {
    const g = mediaGame()
    expect(endScene(g, { with: 'npc_ann', recording: true }, undefined, 'sc_a')[0]!.unconsented).toEqual([])
    expect(endScene(g, { with: 'npc_ann', recording: true }, { consent: 'covert' }, 'sc_b')[0]!.unconsented).toEqual(['npc_ann'])
  })

  it('不看錄影的開關（關著也錄）；不准錄的地方、不准錄的對象照樣擋（banned）', () => {
    const g = mediaGame()
    g.commit(sys([{ op: 'media.rec', on: false } as never]))
    expect(endScene(g, { with: 'npc_ann', recording: true }, undefined, 'sc_a')[0]).toMatchObject({ by: 'pc', grade: 1 })
    expect(endScene(g, { with: 'npc_ann' }, undefined, 'sc_b')[0]).toMatchObject({ by: null, miss: 'off' })
    expect(endScene(g, { with: 'npc_ann', recording: true }, { no_rec: true }, 'sc_c')[0]).toMatchObject({ by: null, miss: 'banned' })
    expect(endScene(g, { with: 'npc_shy', recording: true }, undefined, 'sc_d')[0]).toMatchObject({ by: null, miss: 'banned' })
  })

  it('主角的錄影義體也開著：同一件事記兩則（義體的在前、場景鏡頭在後），共用一個 event 鍵', () => {
    const g = mediaGame({ rec: 3 })
    const two = endScene(g, { with: 'npc_ann', recording: true }, undefined, 'sc_a')
    expect(two.map((r) => [r.by, r.grade, r.pov.kind])).toEqual([['pc', 3, 'self_pov'], ['pc', 1, 'fixed']])
    expect(new Set(two.map((r) => r.event))).toEqual(new Set(['scene:sc_a']))
    // 錄影義體是藏著的鏡頭：對象沒有同意；場景鏡頭大家都看得到
    expect(two.map((r) => r.unconsented)).toEqual([['npc_ann'], []])
    // 沒寫 recording：只有義體那一則
    expect(endScene(g, { with: 'npc_ann' }, undefined, 'sc_b').map((r) => r.pov.kind)).toEqual(['self_pov'])
  })

  it('recording 不是 true（字串、1）不算；失憶的場景照舊不留紀錄', () => {
    const g = mediaGame()
    expect(endScene(g, { with: 'npc_ann', recording: 'yes' }, undefined, 'sc_a')[0]).toMatchObject({ by: null })
    expect(endScene(g, { with: 'npc_ann', recording: 1 }, undefined, 'sc_b')[0]).toMatchObject({ by: null })
    expect(endScene(g, { with: 'npc_ann', recording: true, amnesia: true }, undefined, 'sc_c')).toEqual([])
  })
})

// ===================================================================================================================
// 四、構裝後門鑰匙燒掉後的甲板格子
// ===================================================================================================================

const DECK_PACK: ContentPack = {
  id: 'fu2_deck',
  content: {
    deck: [{ id: 'dk_test', name: '測試甲板', desc: '測試甲板。', grade: 2, slots: 4, firewall: 12, legal: 'free' }],
    construct: [
      { id: 'cs_pass_1', class: 'tool', name: '構裝後門鑰匙 I', grade: 1, legal: 'banned', ram: 2, ap: 1, gate_pass: 1 },
      { id: 'cs_guard', class: 'defense', name: '盾', grade: 1, legal: 'free', guard: 2 },
    ],
  } as never,
}
function deckGame(passQty: number) {
  const g = makeGame({
    features: [characterFeature, deckFeature], content: [DECK_PACK], seed: 3,
    patch: { inventory: [{ id: 'dk_test', qty: 1, data: { uid: 'D1' } }, { id: 'cs_pass_1', qty: passQty }, { id: 'cs_guard', qty: 1 }] as never },
  }).game
  g.commit(equipDraft(g.k, g.state, 'pc', 'D1'))
  g.commit(installDraft(g.k, g.state, 'pc', 'cs_pass_1'))
  g.commit(installDraft(g.k, g.state, 'pc', 'cs_guard'))
  return g
}
const slotsOf = (g: ReturnType<typeof deckGame>) => (g.state.actors.pc!.ext.deck as { slots: string[] }).slots

describe('四、構裝後門鑰匙燒掉最後一件：甲板槽上那一格也清掉（deck_unslot；dev/adr/0128 第四節）', () => {
  it('背包只有一件：燒掉之後背包沒有、槽上也沒有；別的構裝不動', () => {
    const g = deckGame(1)
    expect(slotsOf(g)).toEqual(['cs_pass_1', 'cs_guard'])
    g.commit(sys(spendKey(g.k, g.state, 'cs_pass_1'), 'netrun.test'))
    expect(g.state.inventory.find((s) => s.id === 'cs_pass_1')).toBeUndefined()
    expect(slotsOf(g)).toEqual(['cs_guard'])
    expect(deckOf(g.k, g.state, 'pc').equipped.map((p) => p.id)).toEqual(['cs_guard'])
  })

  it('背包還有第二件：只少一件，槽上照舊', () => {
    const g = deckGame(2)
    g.commit(sys(spendKey(g.k, g.state, 'cs_pass_1'), 'netrun.test'))
    expect(g.state.inventory.find((s) => s.id === 'cs_pass_1')?.qty).toBe(1)
    expect(slotsOf(g)).toEqual(['cs_pass_1', 'cs_guard'])
  })

  it('沒有裝 deck 的功能：照舊只扣背包（槽上的那一格本來就當成沒裝）', () => {
    const g = deckGame(1)
    const bare = createKernel([])
    const changes = spendKey(bare, g.state, 'cs_pass_1')
    expect(changes).toEqual([{ op: 'item', id: 'cs_pass_1', qty: -1 }])
  })

  it('效果 deck_unslot：沒裝在槽上不做事；格式錯誤擋下；AI 給不了', () => {
    const g = deckGame(1)
    const run = (fx: Rec, source: 'builtin' | 'ai' = 'builtin') => g.k.effects.resolve([fx as never], effectCtx(g.k, g.state, { source }))
    expect(DECK_UNSLOT_EFFECT).toBe('deck_unslot')
    expect(run({ kind: 'deck_unslot', item: 'cs_nope' })).toMatchObject({ errors: [], changes: [] })
    expect(run({ kind: 'deck_unslot', item: 'cs_guard', who: 'pc' }).changes).toEqual([{ op: 'actor.ext', id: 'pc', key: 'deck', value: expect.objectContaining({ slots: ['cs_pass_1'] }) }])
    expect(run({ kind: 'deck_unslot' }).errors.join()).toContain('item 要是構裝或快駭程式的 id')
    expect(run({ kind: 'deck_unslot', item: 'cs_guard', who: 'nobody' }).errors.join()).toContain('who 要是現有角色的 id')
    expect(run({ kind: 'deck_unslot', item: 'cs_guard', oops: 1 }).errors.join()).toContain('oops 不是這個效果的欄位')
    expect(run({ kind: 'deck_unslot', item: 'cs_guard' }, 'ai').errors.length).toBeGreaterThan(0)
  })
})
