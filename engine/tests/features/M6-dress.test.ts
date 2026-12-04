// 驗收測試：dev/work/M6-dress.md（cpp-feature）。規格：EVENTS 2.2.1（wearing）、2.4.2（dress、undress、期限、疊鎖）；EQUIPMENT 第 2、5、10 節；
// DOWNTIME 4.1c（制服）；LEWD_SYSTEM 7.4 節（契約的服裝）、7.8 節（pc_unwilling）；dev/adr/0021 第八節、W53、W54、W87～W89、W92。
// 內容都是測試自帶的最小假資料：衣物（設計圖用 require: []，成品沒有零件）、飾品、一份 issue 一份 own 的打工、一條帶 dress 的契約規矩。
// 替身：event 與 commission 是玩具活動（旗標 t_event、t_comm 開著就在進行）；npc、faction、quest 是只收 id 的內容種類。
// 把效果套上去用 fx（照真的效果流程驗證、結算、提交）；期限靠時間（t_wait）、玩具活動（t_event、t_comm）與假的 quest.node／quest.end 拍子。

import { describe, expect, it } from 'vitest'
import type { Actor, Change, ContentPack, Feature, ItemStack, Report, ReportDraft } from '../../src'
import { ActionBlocked, ContentError, ITEM_USES, effectCtx, itemBlock } from '../../src'
import { characterFeature } from '../../src/features/character'
import { chooseOption, directorFeature, eventRunFeature, openEventOf } from '../../src/features/director'
import { arrive, worldFeature } from '../../src/features/world'
import { jobsHere, shift, shiftBlock, workFeature } from '../../src/features/work'
import { adjustDraft, contractFeature, releaseDraft, ruleWearingMet } from '../../src/features/contract'
import { extOf } from '../../src/features/contract/model'
import { lewdFeature } from '../../src/features/lewd'
import {
  DRESS_ACTION, EXCLUSIVE_KINDS, SCENE_KINDS, dressDraft, dressLockChange, dressPick, dressPickOptions, dressView, dyeBlock, dyeDraft, dyeQuote, equip, equipBlock, gearFeature, gearOf, gearRules, itemLockBlock, locksOf, stashOf, undressDraft, unequip, unequipBlock, wearingCondition,
} from '../../src/features/gear'
import { dressWarnings } from '../../src/features/gear/dress'
import { METER_CONTENT, makeActor, makeGame, meterFeature, testMeter, TEST_COMBAT } from '../../src/testkit'

type Rec = Record<string, any>

// ---- 假資料 ----

const bp = (id: string, name: string, covers: string[], more: Rec = {}): Rec => ({
  id, kind: 'armor', name, desc: `${name}。`, brand: 'starbelle', grade: 1, legal: 'free', price: 100, size: 1, weight: 1, require: [], optional: [], armor: 0, covers, weight_class: 'light', ...more,
})
const SAK = (value: number): Rec => ({ style: { tag: 'sakuramachi', value } })
const BLUEPRINTS = [
  bp('bp_shirt', '白襯衫', ['upper']),
  bp('bp_skirt', '百褶裙', ['lower']),
  bp('bp_maid', '女僕服', ['upper', 'lower'], { ...SAK(2), tags: ['maid'] }),
  bp('bp_sak', '櫻町外衣', ['upper'], SAK(1)),
  bp('bp_coat', '長風衣', ['outer'], { long: true }),
  bp('bp_jacket', '短夾克', ['outer']),
  bp('bp_vest', '戰術背心', ['armor'], { weight_class: 'medium', quick: 2, armor: 1 }),
  bp('bp_heavy', '重甲', ['armor'], { weight_class: 'heavy', armor: 1 }),
  bp('bp_bra', '內衣', ['underwear_top']),
  bp('bp_pant', '內褲', ['underwear_bottom']),
  bp('bp_boots', '短靴', ['shoes']),
  // 事件與打工借出去的
  bp('bp_uni', '店員制服', ['upper', 'lower'], { style: { tag: 'cafe', value: 2 }, tags: ['uniform'] }),
  bp('bp_top2', '另一件上衣', ['upper']),
  bp('bp_top3', '第三件上衣', ['upper']),
  bp('bp_skates', '溜冰鞋', ['shoes'], { tags: ['uniform'] }),
]
const ITEMS = [
  { id: 'it_ring', name: '戒指', desc: '一枚戒指。', category: 'accessory', grade: 1, size: 0, legal: 'free', tags: ['acc:any'], weight: 1 },
  { id: 'it_collar', name: '項圈', desc: '一條項圈。', category: 'accessory', grade: 1, size: 0, legal: 'free', tags: ['acc:neck'], style: { tag: 'bdsm', value: 1 }, weight: 1 },
  { id: 'it_charm', name: '護身符', desc: '藏在衣服底下的。', category: 'accessory', grade: 1, size: 0, legal: 'free', tags: ['acc:any'], under_coat: true },
  { id: 'it_bell', name: '鈴鐺', desc: '店裡給的。', category: 'accessory', grade: 1, size: 0, legal: 'free', tags: ['acc:neck'] },
  { id: 'it_medgel', name: '急救凝膠', desc: '一管。', category: 'consumable', grade: 1, size: 0, legal: 'free', use: { ap: 1, target: 'self', effects: [{ op: 'heal', amount: 8 }] } },
]
const PACK: ContentPack = { id: 'dress_test', content: { blueprint: BLUEPRINTS, item: ITEMS } as unknown as ContentPack['content'] }
const made = (uid: string, blueprint: string): ItemStack => ({ id: blueprint, qty: 1, data: { uid, parts: {} } })
const INVENTORY = (): ItemStack[] => [
  made('u_shirt', 'bp_shirt'), made('u_skirt', 'bp_skirt'), made('u_maid', 'bp_maid'), made('u_sak', 'bp_sak'), made('u_coat', 'bp_coat'), made('u_jack', 'bp_jacket'),
  made('u_vest', 'bp_vest'), made('u_heavy', 'bp_heavy'), made('u_bra', 'bp_bra'), made('u_pant', 'bp_pant'), made('u_boots', 'bp_boots'),
  { id: 'it_ring', qty: 3 }, { id: 'it_collar', qty: 1 }, { id: 'it_charm', qty: 1 }, { id: 'it_medgel', qty: 6 },
]

const INERT = { validate: () => [] as string[] }
/** 玩具活動：旗標開著就在進行；start 把旗標打開（讓 launch 開得起來）。 */
const toy = (kind: string, flag: string, order: number): Feature => ({
  id: `toy_${kind}`,
  install(k) {
    k.activity.define({
      kind, owner: `toy_${kind}`, order,
      active: (s) => (s.ext[flag] ? { id: `${kind}1`, label: kind } : null),
      allow: ['commit:'],
      reason: () => `${kind} 進行中。`,
      start: (_k, state) => [{ kind: 'event', action: `${kind}.start`, location: JSON.parse(JSON.stringify(state.location)), party: [], timeline: [], changes: [{ op: 'ext', key: flag, value: true } as unknown as Change], outcome: { result: 'started', summary: `${kind} 開始。` } }],
    })
  },
})
const STUBS: Feature = {
  id: 'dress_stubs',
  install(k) {
    for (const kind of ['npc', 'faction', 'quest']) if (!k.content.hasKind(kind)) k.content.defineKind({ kind, owner: 'dress_stubs', ...INERT })
  },
}
const NPCS: ContentPack = { id: 'dress_npcs', content: { npc: [{ id: 'npc_boss', name: '老闆' }, { id: 'npc_x', name: '路人' }], faction: [{ id: 'f_gang', name: '野良', short: '野良', class: 'street' }], quest: [{ id: 'q1', nodes: [{ id: 'n1' }, { id: 'n2' }] }] } as unknown as ContentPack['content'] }

const mei = (): Actor => makeActor({ id: 'mei', name: '美', role: 'companion', ext: { gear: { worn: { upper: 'u_mei' }, acc: {}, carry: {}, quick: [], coat: 'open' } } })
const meiShirt = (): ItemStack => made('u_mei', 'bp_shirt')

interface Rig { patch?: Rec; actors?: Actor[]; features?: Feature[]; extra?: ContentPack[] }
function rig(o: Rig = {}) {
  const { game } = makeGame({
    features: [characterFeature, gearFeature, TEST_COMBAT, STUBS, toy('event', 't_event', 30), toy('commission', 't_comm', 90), ...(o.features ?? [])],
    content: [PACK, NPCS, ...(o.extra ?? [])],
    pc: { attrs: { body: 12 } },
    ...(o.actors ? { actors: o.actors } : {}),
    patch: { inventory: INVENTORY(), time: { day: 3, hour: 10, minute: 0 }, ...(o.patch ?? {}) } as never,
  })
  return game
}
type G = ReturnType<typeof rig>

const draft = (changes: Change[], action = 'test.step', extra: Rec = {}): ReportDraft => ({
  kind: 'action', action, location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' }, ...extra,
})
const put = (g: G, changes: Change[], action?: string, extra?: Rec) => g.commit(draft(changes, action, extra))
const wait = (g: G, minutes: number) => put(g, [{ op: 'time', minutes }], 'test.wait')
const setFlag = (g: G, key: string, on: boolean) => put(g, [{ op: 'ext', key, value: on } as unknown as Change], 'test.flag')
/** 假的任務拍子（quest-run 發的 tag 與 data）。 */
const beat = (g: G, tag: 'quest.node' | 'quest.end', data: Rec) => g.commit(draft([], 'test.beat', { timeline: [{ layer: 'meat', text: '拍子', tag, data }] }))

/** 把效果照真的流程驗證、結算、提交。errors 非空時沒有提交。 */
function fx(g: G, effects: Rec[], o: { source?: 'builtin' | 'ai'; actor?: string; action?: string } = {}) {
  const ctx = effectCtx(g.k, g.state, { source: o.source ?? 'builtin', ...(o.actor ? { actor: o.actor } : {}) })
  const errors = g.k.effects.validate(effects as never, ctx)
  if (errors.length > 0) return { errors, lines: [] as string[], reports: [] as Report[] }
  const res = g.k.effects.resolve(effects as never, ctx)
  if (res.errors.length > 0) return { errors: res.errors, lines: res.lines, reports: [] as Report[] }
  const reports = g.commit({ ...draft(res.changes, o.action ?? 'test.fx'), outcome: { result: 'ok', summary: res.lines.join('') } })
  return { errors: [] as string[], lines: res.lines, reports }
}
const dress = (g: G, e: Rec = {}, o: { actor?: string } = {}) => fx(g, [{ kind: 'dress', by: 'npc_boss', until: 'manual', ...e }], o)
const undress = (g: G, e: Rec) => fx(g, [{ kind: 'undress', ...e }])

const ctxOf = (g: G, actor?: string) => ({ state: g.state, stats: g.k.stats, timeRules: g.k.timeRules, ...(actor ? { actor } : {}) })
/** 條件 wearing（物件、陣列、{ any }、巢狀）。 */
const holds = (g: G, clause: unknown, actor?: string): boolean => g.k.conditions.test(wearingCondition(clause), ctxOf(g, actor))
const worn = (g: G, actor = 'pc') => gearOf(g.state, actor).worn as Rec
const acc = (g: G, actor = 'pc') => gearOf(g.state, actor).acc as Rec
const wear = (g: G, uid: string) => g.commit(equip(g.k, g.state, 'pc', uid))
const start = (g: G, uids: string[] = ['u_shirt', 'u_skirt']) => uids.forEach((u) => wear(g, u))
const reasonOf = (fn: () => unknown): string => {
  try {
    fn()
  } catch (e) {
    return e instanceof ActionBlocked ? e.reason : (e as Error).message
  }
  throw new Error('應該被擋下，卻成立了')
}
const lentOf = (g: G, actor = 'pc') => (locksOf(g.state, actor).flatMap((l) => l.lent))

// ---- 條件 wearing ----

describe('wearing：EVENTS 2.2.1 的四個例子與看得到的規則', () => {
  it('例一 { style, slot: [upper, lower] }：穿櫻町系的女僕服成立，只穿襯衫與裙子不成立', () => {
    const g = rig()
    start(g)
    expect(holds(g, { style: 'sakuramachi', slot: ['upper', 'lower'] })).toBe(false)
    wear(g, 'u_maid')
    expect(worn(g)).toEqual({ upper: 'u_maid', lower: 'u_maid' })
    expect(holds(g, { style: 'sakuramachi', slot: ['upper', 'lower'] })).toBe(true)
    // style 也收 { tag, value_min }
    expect(holds(g, { style: { tag: 'sakuramachi', value_min: 2 }, slot: 'upper' })).toBe(true)
    expect(holds(g, { style: { tag: 'sakuramachi', value_min: 3 }, slot: 'upper' })).toBe(false)
  })

  it('例二 [ { item }, { slot: outer, empty } ]：陣列是全部成立；穿了外套 empty 就不成立', () => {
    const g = rig()
    start(g)
    const cond = [{ item: 'bp_shirt' }, { slot: 'outer', empty: true }]
    expect(holds(g, cond)).toBe(true)
    wear(g, 'u_jack')
    expect(holds(g, cond)).toBe(false)
  })

  it('例三 { any: [...] }：任一個成立；巢狀也行', () => {
    const g = rig()
    start(g)
    const cond = { any: [{ style: 'sakuramachi' }, { tag: 'maid' }] }
    expect(holds(g, cond)).toBe(false)
    wear(g, 'u_sak')
    expect(holds(g, cond)).toBe(true)
    expect(holds(g, [{ any: [{ item: 'bp_nope' }, { item: 'bp_sak' }] }, { slot: 'shoes', empty: true }])).toBe(true)
    expect(holds(g, { all: [{ item: 'bp_sak' }, { any: [{ slot: 'shoes', empty: true }, { item: 'bp_boots' }] }] })).toBe(true)
  })

  it('例四 actor：夥伴（state.actors 裡的角色）讀他自己的 gear；不認得的人不成立，原因寫「這個條件現在還判斷不了」', () => {
    const g = rig({ actors: [mei()], patch: { inventory: [...INVENTORY(), meiShirt()] } })
    expect(holds(g, { item: 'bp_shirt', actor: 'mei' })).toBe(true)
    expect(holds(g, { item: 'bp_shirt' })).toBe(false) // 主角自己沒穿
    expect(holds(g, { item: 'bp_shirt', actor: 'npc_x' })).toBe(false)
    const cond = wearingCondition({ item: 'bp_shirt', actor: 'npc_x' })
    expect(g.k.conditions.explain(cond, ctxOf(g))).toBe('這個條件現在還判斷不了')
    expect(g.k.conditions.explain(wearingCondition({ item: 'bp_shirt', actor: 'mei' }), ctxOf(g))).toBeNull()
  })

  it('外套扣上：上身、護甲看不到（item 找不到、empty 不成立），layer: worn 照樣成立；敞開就看得到；長外套連下身也蓋住、短的不蓋', () => {
    const g = rig()
    start(g)
    wear(g, 'u_coat')
    g.commit({ ...draft([{ op: 'gear.coat', id: 'pc', coat: 'closed' }]) })
    expect(holds(g, { item: 'bp_shirt' })).toBe(false)
    expect(holds(g, { slot: 'upper', empty: true })).toBe(false)
    expect(holds(g, { item: 'bp_shirt', layer: 'worn' })).toBe(true)
    expect(holds(g, { item: 'bp_skirt' })).toBe(false) // 長外套蓋住下身
    expect(holds(g, { item: 'bp_coat' })).toBe(true)
    g.commit(draft([{ op: 'gear.coat', id: 'pc', coat: 'open' }]))
    expect(holds(g, { item: 'bp_shirt' })).toBe(true)
    // 短夾克扣上：下身還看得到
    g.commit(equip(g.k, g.state, 'pc', 'u_jack'))
    g.commit(draft([{ op: 'gear.coat', id: 'pc', coat: 'closed' }]))
    expect(holds(g, { item: 'bp_skirt' })).toBe(true)
    expect(holds(g, { item: 'bp_shirt' })).toBe(false)
  })

  it('內衣褲平常看不到：外面那一格空著才看得到；被蓋住的格不算有也不算空；通用飾品標了 under_coat 的外套扣上時看不到', () => {
    const g = rig()
    wear(g, 'u_bra')
    expect(holds(g, { item: 'bp_bra' })).toBe(true) // 上身是空的，內衣露在外面
    wear(g, 'u_shirt')
    expect(holds(g, { item: 'bp_bra' })).toBe(false)
    expect(holds(g, { slot: 'underwear_top', empty: true })).toBe(false) // 看不到，不能說它空著
    expect(holds(g, { item: 'bp_bra', layer: 'worn' })).toBe(true)
    expect(holds(g, { slot: 'underwear_bottom', empty: true, layer: 'worn' })).toBe(true)
    g.commit(equip(g.k, g.state, 'pc', 'it_charm'))
    wear(g, 'u_jack')
    g.commit(draft([{ op: 'gear.coat', id: 'pc', coat: 'closed' }]))
    expect(holds(g, { item: 'it_charm' })).toBe(false)
    expect(holds(g, { item: 'it_charm', layer: 'worn' })).toBe(true)
  })

  it('同一件佔兩格只算一件；min、max（max: 0 是沒穿這一類）', () => {
    const g = rig()
    wear(g, 'u_maid')
    expect(holds(g, { item: 'bp_maid', min: 2 })).toBe(false)
    expect(holds(g, { item: 'bp_maid', max: 1 })).toBe(true)
    expect(holds(g, { style: 'sakuramachi', slot: ['upper', 'lower'], min: 1, max: 1 })).toBe(true)
    expect(holds(g, { style: 'sakuramachi', max: 0 })).toBe(false)
    wear(g, 'u_shirt')
    expect(holds(g, { style: 'sakuramachi', max: 0 })).toBe(true)
    expect(holds(g, { slot: ['upper', 'lower'], min: 2 })).toBe(false) // 上身一件、下身空
    wear(g, 'u_skirt')
    expect(holds(g, { slot: ['upper', 'lower'], min: 2 })).toBe(true)
  })

  it('格式：不認得的格位、empty 不寫 slot、min 大於 max 都擋下；AI 的事件 requires 可以寫 wearing', () => {
    const g = rig()
    const bad = (c: Rec) => g.k.conditions.validate({ kind: 'wearing', ...c })
    expect(bad({ slot: 'nose' }).join()).toContain('不是格位 id')
    expect(bad({ empty: true }).join()).toContain('empty 要寫 slot')
    expect(bad({ item: 'x', min: 3, max: 1 }).join()).toContain('min 不能大於 max')
    expect(bad({ layer: 'x' }).join()).toContain('visible 或 worn')
    expect(bad({ any: [] }).join()).toContain('至少一個')
    expect(g.k.conditions.validate({ kind: 'wearing', style: 'maid', slot: ['upper', 'lower'] })).toEqual([])
    expect(g.k.conditions.validate({ kind: 'all', of: [{ kind: 'wearing', all: [{ item: 'bp_shirt' }, { slot: 'outer', empty: true }] }] })).toEqual([])
  })
})

// ---- 效果 dress ----

describe('dress：換上、收納、鎖住的格', () => {
  it('換上借來的一身：原本穿的進收納（只收一次），借來的不進背包，鎖住的格顯示原因與期限；wearing 讀得到', () => {
    const g = rig()
    start(g)
    const before = JSON.stringify(g.state.inventory)
    const r = dress(g, { id: 'd1', items: [{ item: 'bp_uni' }], until: { hours: 2 } })
    expect(r.errors).toEqual([])
    expect(r.lines.join('')).toBe('老闆要你穿著這一身，到 第 3 天 12:00。')
    expect(JSON.stringify(g.state.inventory)).toBe(before) // 借來的衣物不進背包
    expect(worn(g).upper).toMatch(/^lent#/)
    expect(worn(g).upper).toBe(worn(g).lower)
    expect(stashOf(g.state, 'pc').map((e) => [e.slot, e.item]).sort()).toEqual([['lower', 'u_skirt'], ['upper', 'u_shirt']])
    expect(holds(g, { item: 'bp_uni' })).toBe(true)
    expect(holds(g, { item: 'bp_shirt' })).toBe(false) // 收納裡的不算
    expect(holds(g, { tag: 'uniform', slot: ['upper', 'lower'] })).toBe(true)
    const v = dressView(g.k, g.state, 'pc')
    const up = v.slots.find((s) => s.slot === 'upper')!
    expect(up).toMatchObject({ locked: true, lock: 'd1', by_name: '老闆', name: '店員制服', stashed: { item: 'u_shirt', name: '白襯衫' } })
    expect(up.reason).toBe('老闆要你穿著這一身，到 第 3 天 12:00。')
    expect(v.slots.find((s) => s.slot === 'shoes')!.locked).toBe(false)
  })

  it('reason 寫了用 reason；鎖住的格穿、脫、染、收納的穿與染都擋下，原因句就是鎖的句子；外套敞開扣上不鎖', () => {
    const g = rig()
    start(g)
    wear(g, 'u_coat')
    dress(g, { id: 'd1', items: [{ item: 'bp_top2' }], reason: '老闆要你穿這件。' })
    expect(equipBlock(g.k, g.state, 'pc', 'u_sak')).toBe('老闆要你穿這件。')
    expect(equipBlock(g.k, g.state, 'pc', 'u_maid')).toBe('老闆要你穿這件。') // 連身類佔著被鎖的上身
    expect(reasonOf(() => unequip(g.k, g.state, 'pc', worn(g).upper))).toBe('老闆要你穿這件。')
    expect(equipBlock(g.k, g.state, 'pc', 'u_shirt')).toBe('老闆要你穿這件。') // 收納裡的（它的格被鎖著）
    expect(dyeBlock(g.k, g.state, { uid: 'u_shirt', primary_color: '#112233', by: 'self' })).toContain('被收起來了')
    expect(itemLockBlock(g.k, g.state, 'u_shirt')).toContain('被收起來了')
    expect(itemLockBlock(g.k, g.state, 'u_skirt')).toBeNull() // 下身沒被鎖
    // 沒被鎖的格照常；外套敞開與扣上不鎖
    expect(equipBlock(g.k, g.state, 'pc', 'u_boots')).toBeNull()
    expect(equipBlock(g.k, g.state, 'pc', 'u_skirt')).toBeNull()
    g.commit(draft([{ op: 'gear.coat', id: 'pc', coat: 'closed' }]))
    expect(gearOf(g.state, 'pc').coat).toBe('closed')
  })

  it('預設的原因句：（要求者）要你穿著這一身，（期限）。', () => {
    const g = rig()
    start(g)
    const r = dress(g, { id: 'd1', items: [{ item: 'bp_uni' }], by: 'f_gang', until: ['scene', { hours: 3 }] })
    expect(r.lines.join('')).toBe('野良要你穿著這一身，到這件事結束，或到 第 3 天 13:00。')
  })

  it('strip：把那一格鎖成空的；原本穿的收起來，空著的格穿不上去；解除後原本的回來', () => {
    const g = rig()
    start(g)
    const r = dress(g, { id: 'd1', strip: ['upper'] })
    expect(r.lines.join('')).toBe('老闆要你把上身空著，直到解除。')
    expect(worn(g)).toEqual({ lower: 'u_skirt' })
    expect(holds(g, { slot: 'upper', empty: true })).toBe(true)
    expect(equipBlock(g.k, g.state, 'pc', 'u_sak')).toContain('要你')
    expect(stashOf(g.state, 'pc')).toEqual([{ slot: 'upper', item: 'u_shirt', lock: 'd1' }])
    const u = undress(g, { id: 'd1' })
    expect(u.lines.join('')).toBe('老闆要你穿的那一身解除了，換回白襯衫。')
    expect(worn(g)).toEqual({ upper: 'u_shirt', lower: 'u_skirt' })
    expect(gearOf(g.state, 'pc')).toMatchObject({ worn: { upper: 'u_shirt', lower: 'u_skirt' }, acc: {}, carry: {}, quick: [], coat: 'open' })
    expect(gearOf(g.state, 'pc').locks).toBeUndefined()
    expect(gearOf(g.state, 'pc').stash).toBeUndefined()
  })

  it('pick：背包裡有符合的就挑最高的（成品不是借的，留在背包）；玩家可以指定哪一件；沒有符合的落空並記一行；fallback_items 補位', () => {
    const g = rig()
    start(g)
    const pick = { style: 'sakuramachi', slot: 'upper' }
    expect(dressPickOptions(g.k, g.state, pick).map((o) => o.id)).toEqual(['u_maid', 'u_sak'])
    const r = dress(g, { id: 'd1', pick })
    expect(r.errors).toEqual([])
    expect(worn(g)).toEqual({ upper: 'u_maid', lower: 'u_maid' })
    expect(lentOf(g)).toEqual([])
    expect(g.state.inventory.some((s) => s.data?.uid === 'u_maid')).toBe(true)
    expect(stashOf(g.state, 'pc').map((e) => e.item).sort()).toEqual(['u_shirt', 'u_skirt'])
    undress(g, { id: 'd1' })
    // 玩家挑 u_sak（入口 dressPick）
    g.commit(dressPick(g.k, g.state, { by: 'npc_boss', until: 'manual', id: 'd2', pick }, 'u_sak'))
    expect(worn(g)).toEqual({ upper: 'u_sak', lower: 'u_skirt' })
    expect(reasonOf(() => dressPick(g.k, g.state, { by: 'npc_boss', until: 'manual', id: 'd3', pick }, 'u_shirt'))).toBe('這一件不符合要求。')
    undress(g, { id: 'd2' })
    // 沒有符合的
    const none = dress(g, { id: 'd4', pick: { style: 'cafe', slot: 'upper' } })
    expect(none.lines.join('')).toBe('老闆要你穿cafe的那一類，你沒有。')
    expect(locksOf(g.state, 'pc')).toEqual([])
    const fb = dress(g, { id: 'd5', pick: { style: 'cafe', slot: 'upper' }, fallback_items: [{ item: 'bp_uni' }] })
    expect(fb.errors).toEqual([])
    expect(holds(g, { item: 'bp_uni' })).toBe(true)
  })

  it('護甲格被換掉：快取格的上限跟著降，超出的收回背包', () => {
    const g = rig()
    wear(g, 'u_vest') // 戰術背心 quick +2 → 4 格
    g.commit(draft([{ op: 'gear.quick', id: 'pc', items: [{ item: 'it_medgel', qty: 4 }] }]))
    const r = dress(g, { id: 'd1', strip: ['armor'] })
    expect(r.lines.join('')).toContain('快取格只剩 2 格')
    expect(gearOf(g.state, 'pc').quick).toEqual([{ item: 'it_medgel', qty: 2 }])
    undress(g, { id: 'd1' })
    expect(worn(g).armor).toBe('u_vest')
  })

  it('規則逼出來的：重甲與外套互斥；連身類另一格一起收起來', () => {
    const g = rig()
    start(g)
    wear(g, 'u_coat')
    const r = dress(g, { id: 'd1', items: [{ item: 'bp_heavy' }] })
    expect(r.errors).toEqual([])
    expect(worn(g).outer).toBeUndefined() // 重甲不能穿外套
    expect(stashOf(g.state, 'pc').some((e) => e.item === 'u_coat')).toBe(true)
    undress(g, { id: 'd1' })
    expect(worn(g)).toMatchObject({ outer: 'u_coat', upper: 'u_shirt', lower: 'u_skirt' })
    // 連身類：換上的是上身那一件，連身的另一格（下身）也被收起來
    const h = rig()
    wear(h, 'u_maid')
    dress(h, { id: 'd1', items: [{ item: 'bp_top2' }] })
    expect(worn(h).lower).toBeUndefined()
    expect(stashOf(h.state, 'pc').map((e) => e.slot).sort()).toEqual(['lower', 'upper'])
    undress(h, { id: 'd1' })
    expect(worn(h)).toEqual({ upper: 'u_maid', lower: 'u_maid' })
  })

  it('飾品：借來的鈴鐺換掉原本的頸圈；那一格被鎖著，戴不上別的', () => {
    const g = rig()
    g.commit(equip(g.k, g.state, 'pc', 'it_collar'))
    dress(g, { id: 'd1', items: [{ item: 'it_bell' }] })
    expect(acc(g).neck).toBe('it_bell')
    expect(stashOf(g.state, 'pc')).toEqual([{ slot: 'neck', item: 'it_collar', lock: 'd1' }])
    expect(equipBlock(g.k, g.state, 'pc', 'it_collar')).toBe('老闆要你穿著這一身，直到解除。') // 頸那一格被鎖著
    expect(equipBlock(g.k, g.state, 'pc', 'it_ring')).toBeNull()
    expect(itemLockBlock(g.k, g.state, 'it_collar')).toBe('項圈被收起來了。老闆要你穿著這一身，直到解除。') // 收進收納的飾品也不能賣、不能用
    undress(g, { id: 'd1' })
    expect(acc(g).neck).toBe('it_collar')
  })

  it('同一個 id 再 dress：換成新的、不疊；原本穿的還是最底的那一份', () => {
    const g = rig()
    start(g)
    dress(g, { id: 'd1', items: [{ item: 'bp_top2' }] })
    dress(g, { id: 'd1', items: [{ item: 'bp_top3' }] })
    expect(locksOf(g.state, 'pc')).toHaveLength(1)
    expect(stashOf(g.state, 'pc')).toEqual([{ slot: 'upper', item: 'u_shirt', lock: 'd1' }])
    expect(holds(g, { item: 'bp_top3' })).toBe(true)
    undress(g, { id: 'd1' })
    expect(worn(g)).toEqual({ upper: 'u_shirt', lower: 'u_skirt' })
  })

  it('對象不在 state.actors 裡：整筆落空、記一行，不算錯誤；沒有可以解除的 undress 也不算錯誤', () => {
    const g = rig()
    const r = dress(g, { id: 'd1', actor: 'npc_x', items: [{ item: 'bp_uni' }] })
    expect(r.errors).toEqual([])
    expect(r.lines.join('')).toBe('npc_x 沒有穿著格位，這一身換不上去。')
    const u = undress(g, { id: 'nope' })
    expect(u.errors).toEqual([])
    expect(u.lines.join('')).toBe('沒有要解除的穿著要求。')
  })

  it('資料檢查：查不到的物品、不是格位的 slot、沒寫期限、{ node } 查不到、AI 的來源，整筆拒絕', () => {
    const g = rig()
    const bad = (e: Rec, source?: 'ai') => fx(g, [{ kind: 'dress', by: 'npc_boss', until: 'manual', ...e }], source ? { source } : {}).errors.join('；')
    expect(bad({ items: [{ item: 'bp_nope' }] })).toContain('查不到 bp_nope')
    expect(bad({ items: [{ item: 'bp_uni', slot: 'nose' }] })).toContain('slot 不是格位 id')
    expect(bad({ items: [{ item: 'it_medgel' }] })).toContain('不是飾品')
    expect(bad({ items: [{ item: 'bp_uni' }], until: undefined })).toContain('until 要寫期限')
    expect(bad({ items: [{ item: 'bp_uni' }], until: { node: 'zz' } })).toContain('查不到任務點 zz')
    expect(bad({ items: [{ item: 'bp_uni' }], until: { node: 'n1' } })).toBe('')
    expect(bad({ items: [{ item: 'bp_uni' }], until: 'node' })).toContain('until: node 要寫明 node')
    expect(bad({ items: [{ item: 'bp_uni' }], until: 'quest' })).toContain('until: quest 要寫明 quest')
    expect(bad({})).toContain('items、pick、strip 至少要寫一個')
    expect(bad({ items: [{ item: 'bp_uni' }], by: undefined })).toContain('by 要寫')
    expect(bad({ pick: { style: 'x' } })).toContain('pick 要寫 slot')
    expect(bad({ items: [{ item: 'bp_uni' }], extra: 1 })).toContain('沒有 extra 這個欄位')
    expect(bad({ items: [{ item: 'bp_uni' }] }, 'ai')).toContain('不是 AI 與玩家要的結果可以用的效果')
    expect(fx(g, [{ kind: 'undress', all: true }], { source: 'ai' }).errors.join()).toContain('不是 AI 與玩家要的結果可以用的效果')
    expect(fx(g, [{ kind: 'undress' }]).errors.join()).toContain('要寫 id、all: true、prefix 其中一個')
  })

  it('gear_take：借來的那一筆略過並記一行，自己的照常；收納裡的拿不到', () => {
    const g = rig()
    start(g)
    dress(g, { id: 'd1', items: [{ item: 'bp_top2' }] })
    const r = fx(g, [{ kind: 'gear_take', slot: 'upper' }])
    expect(r.lines.join('')).toContain('是借給你穿的，沒有被拿走')
    expect(worn(g).upper).toMatch(/^lent#/)
    const own = fx(g, [{ kind: 'gear_take', slot: 'lower' }])
    expect(own.lines.join('')).toBe('被拿走：百褶裙')
    expect(g.state.inventory.some((s) => s.data?.uid === 'u_skirt')).toBe(false)
    // 收納裡的 u_shirt 不在任何格上：gear_take 找不到它
    expect(fx(g, [{ kind: 'gear_take', uid: 'u_shirt' }]).lines.join('')).toBe('身上沒有可以被拿走的東西。')
  })

  it('重量：收納裡的照算', () => {
    const g = rig()
    start(g)
    const base = g.k.stats.stat(g.state, 'pc', 'carry_load')
    dress(g, { id: 'd1', items: [{ item: 'bp_uni' }] })
    // 借來的連身制服 1（連身類只算一次）＋ 收納裡原本的兩件 2
    expect(g.k.stats.stat(g.state, 'pc', 'carry_load')).toBe(base + 1)
  })
})

describe('常數', () => {
  it('場景類與獨佔類的活動種類', () => {
    expect(SCENE_KINDS).toEqual(expect.arrayContaining(['battle', 'defeat', 'scene', 'event']))
    expect(EXCLUSIVE_KINDS).toEqual(expect.arrayContaining(['commission', 'dive', 'scene', 'netrun']))
    expect(DRESS_ACTION).toBe('gear.dress')
    expect([dressDraft, undressDraft, dressLockChange, dressWarnings].every((f) => typeof f === 'function')).toBe(true)
  })
})

// ---- 疊鎖 ----

describe('疊鎖：同一格最新的管，到期換成下面還在的，全部沒了才換回原本的', () => {
  /** 襯衫與裙子；A 是連身制服（上身加下身）、B 與 C 各蓋上身。連身制服被 B 換掉，它的下身那一格也被 B 鎖成空的。 */
  const three = (): G => {
    const g = rig()
    start(g)
    dress(g, { id: 'a', items: [{ item: 'bp_uni' }] })
    dress(g, { id: 'b', items: [{ item: 'bp_top2' }] })
    dress(g, { id: 'c', items: [{ item: 'bp_top3' }] })
    return g
  }
  const bpOf = (g: G, uid: string | undefined): string | undefined => (uid ? g.state.inventory.find((s) => s.data?.uid === uid)?.id ?? lentBp(uid) : undefined)
  const lentBp = (uid: string): string => uid.split('#')[3]!

  it('三層：上面的 C 先到期，換成 B 放的；下身還是 B 鎖成空的', () => {
    const g = three()
    expect(locksOf(g.state, 'pc').map((l) => l.id)).toEqual(['a', 'b', 'c'])
    expect(bpOf(g, worn(g).upper)).toBe('bp_top3')
    expect(worn(g).lower).toBeUndefined()
    expect(stashOf(g.state, 'pc').map((e) => [e.slot, e.item, e.lock]).sort()).toEqual([['lower', 'u_skirt', 'a'], ['upper', 'u_shirt', 'a']]) // 原本穿的只收一次，記在最早的那一道
    const u = undress(g, { id: 'c' })
    expect(u.lines.join('')).toBe('老闆要你穿的第三件上衣解除了，換回另一件上衣。')
    expect(bpOf(g, worn(g).upper)).toBe('bp_top2')
    expect(worn(g).lower).toBeUndefined()
  })

  it('中間的 B 先到期：上面的 C 還管著上身，下身換成 A 放的；之後 C 也沒了，上身換成 A 的連身制服', () => {
    const g = three()
    undress(g, { id: 'b' })
    expect(bpOf(g, worn(g).upper)).toBe('bp_top3')
    expect(bpOf(g, worn(g).lower)).toBe('bp_uni')
    undress(g, { id: 'c' })
    expect(bpOf(g, worn(g).upper)).toBe('bp_uni')
    expect(worn(g).upper).toBe(worn(g).lower)
    expect(holds(g, { item: 'bp_uni' })).toBe(true)
    expect(locksOf(g.state, 'pc').map((l) => l.id)).toEqual(['a'])
  })

  it('最底的 A 先到期：看得到的穿著不變（上面還有人管），收納改記在下面那道鎖；全部沒了才換回原本的', () => {
    const g = three()
    const upper = worn(g).upper
    undress(g, { id: 'a' })
    expect(worn(g).upper).toBe(upper)
    expect(worn(g).lower).toBeUndefined()
    expect(stashOf(g.state, 'pc').map((e) => [e.slot, e.lock]).sort()).toEqual([['lower', 'b'], ['upper', 'b']])
    undress(g, { id: 'c' })
    const last = undress(g, { id: 'b' })
    expect(last.lines.join('')).toContain('換回白襯衫、百褶裙')
    expect(worn(g)).toEqual({ upper: 'u_shirt', lower: 'u_skirt' })
    expect(gearOf(g.state, 'pc')).toMatchObject({ worn: { upper: 'u_shirt', lower: 'u_skirt' }, acc: {}, carry: {}, quick: [], coat: 'open' })
    expect(gearOf(g.state, 'pc').locks).toBeUndefined()
    expect(gearOf(g.state, 'pc').stash).toBeUndefined()
  })

  it('undress { all: true }：全部一起解除；原本那件被拿走了就留空、記一行', () => {
    const g = three()
    put(g, [{ op: 'item', id: 'bp_shirt', qty: -1, data: { uid: 'u_shirt' } }])
    const u = undress(g, { all: true })
    expect(u.lines.join('')).toContain('原本的那一件已經不在了，那一格留空。')
    expect(worn(g)).toEqual({ lower: 'u_skirt' })
    expect(locksOf(g.state, 'pc')).toEqual([])
    expect(stashOf(g.state, 'pc')).toEqual([])
  })

  it('after: keep 的借來衣物到期進背包；return（預設）收回', () => {
    const g = rig()
    start(g)
    dress(g, { id: 'k1', items: [{ item: 'bp_top2' }], after: 'keep' })
    const lent = lentOf(g)[0]!
    undress(g, { id: 'k1' })
    expect(g.state.inventory.some((s) => s.data?.uid === lent)).toBe(true)
    dress(g, { id: 'k2', items: [{ item: 'bp_top3' }] })
    const lent2 = lentOf(g)[0]!
    undress(g, { id: 'k2' })
    expect(g.state.inventory.some((s) => s.data?.uid === lent2)).toBe(false)
  })
})

// ---- 期限 ----

describe('期限（W88）', () => {
  it('hours：看時間，睡覺與快轉照算；到期那一份報告換回並記一行', () => {
    const g = rig()
    start(g)
    dress(g, { id: 'd1', items: [{ item: 'bp_uni' }], until: { hours: 2 } })
    wait(g, 119)
    expect(locksOf(g.state, 'pc')).toHaveLength(1)
    const r = wait(g, 481) // 一覺睡過去
    expect(locksOf(g.state, 'pc')).toEqual([])
    expect(worn(g)).toEqual({ upper: 'u_shirt', lower: 'u_skirt' })
    const out = r.find((x) => x.action === 'gear.undress')!
    expect(out.outcome.summary).toBe('老闆要你穿的店員制服時間到了，換回白襯衫、百褶裙。')
  })

  it('until 寫陣列：先到的先算', () => {
    const g = rig()
    start(g)
    dress(g, { id: 'd1', items: [{ item: 'bp_uni' }], until: [{ hours: 1 }, 'manual'] })
    wait(g, 61)
    expect(locksOf(g.state, 'pc')).toEqual([])
  })

  it('scene：事件進行中不到期；事件結束、而且沒有接著要開的活動才到期（結束的報告帶 launch 就再等）', () => {
    const g = rig()
    start(g)
    setFlag(g, 't_event', true)
    dress(g, { id: 'd1', items: [{ item: 'bp_uni' }], until: 'scene' })
    expect(locksOf(g.state, 'pc')).toHaveLength(1)
    wait(g, 30)
    expect(locksOf(g.state, 'pc')).toHaveLength(1)
    // 第一件事件結束，同一份報告接著開第二件（戰鬥、戰敗事件這一串都一樣）：還是鎖著
    put(g, [{ op: 'ext', key: 't_event', value: false } as unknown as Change], 'test.end', { launch: [{ kind: 'event', setup: {} }] })
    expect(g.state.ext.t_event).toBe(true)
    expect(locksOf(g.state, 'pc')).toHaveLength(1)
    // 最後一件結束：換回
    const r = put(g, [{ op: 'ext', key: 't_event', value: false } as unknown as Change], 'test.end')
    expect(locksOf(g.state, 'pc')).toEqual([])
    expect(r.some((x) => x.action === 'gear.undress')).toBe(true)
    expect(worn(g)).toEqual({ upper: 'u_shirt', lower: 'u_skirt' })
  })

  it('scene：套用的那一刻沒有任何活動在進行，當場到期（鎖不留）', () => {
    const g = rig()
    start(g)
    const r = dress(g, { id: 'd1', items: [{ item: 'bp_uni' }], until: 'scene' })
    expect(locksOf(g.state, 'pc')).toEqual([])
    expect(worn(g)).toEqual({ upper: 'u_shirt', lower: 'u_skirt' })
    expect(r.reports.map((x) => x.action)).toEqual(['test.fx', 'gear.undress'])
  })

  it('node／quest：聽拍子 quest.node、quest.end；別的點、別的線不算；id 寫 quest:<線>:<點> 也行', () => {
    const g = rig()
    start(g)
    dress(g, { id: 'd1', items: [{ item: 'bp_uni' }], until: 'node', quest: 'q1', node: 'n1' })
    beat(g, 'quest.node', { quest: 'q1', node: 'n2', outcome: 'success' })
    beat(g, 'quest.node', { quest: 'q2', node: 'n1', outcome: 'success' })
    beat(g, 'quest.end', { quest: 'q1', ending: 'good' })
    expect(locksOf(g.state, 'pc')).toHaveLength(1)
    const r = beat(g, 'quest.node', { quest: 'q1', node: 'n1', outcome: 'fail' })
    expect(locksOf(g.state, 'pc')).toEqual([])
    expect(r.some((x) => x.action === 'gear.undress')).toBe(true)
    // quest：整條線結束
    dress(g, { id: 'd2', items: [{ item: 'bp_uni' }], until: 'quest', quest: 'q1' })
    beat(g, 'quest.node', { quest: 'q1', node: 'n1' })
    expect(locksOf(g.state, 'pc')).toHaveLength(1)
    beat(g, 'quest.end', { quest: 'q1', ending: 'bad' })
    expect(locksOf(g.state, 'pc')).toEqual([])
    // 任務點 dress 的 id 形式
    dress(g, { id: 'quest:q1:n2', items: [{ item: 'bp_uni' }], until: 'node' })
    expect(locksOf(g.state, 'pc')[0]!.until).toEqual([{ k: 'node', quest: 'q1', node: 'n2' }])
    beat(g, 'quest.node', { quest: 'q1', node: 'n2' })
    expect(locksOf(g.state, 'pc')).toEqual([])
  })

  it('shift、contract、manual 只能 undress 解除：時間、拍子、活動結束都不動它', () => {
    const g = rig()
    start(g)
    dress(g, { id: 'm', items: [{ item: 'bp_uni' }], until: 'manual' })
    dress(g, { id: 's', items: [{ item: 'bp_top2' }], until: 'shift' })
    dress(g, { id: 'c', items: [{ item: 'bp_top3' }], until: 'contract' })
    wait(g, 60 * 24 * 10)
    beat(g, 'quest.end', { quest: 'q1' })
    setFlag(g, 't_event', true)
    setFlag(g, 't_event', false)
    expect(locksOf(g.state, 'pc').map((l) => l.id)).toEqual(['m', 's', 'c'])
    undress(g, { id: 's' })
    undress(g, { id: 'c' })
    undress(g, { id: 'm' })
    expect(locksOf(g.state, 'pc')).toEqual([])
  })

  it('在獨佔的活動裡到期：等活動結束才換回（記一行）；拍子先到也一樣（記下來，活動結束才換）', () => {
    const g = rig()
    start(g)
    setFlag(g, 't_comm', true)
    dress(g, { id: 'd1', items: [{ item: 'bp_uni' }], until: { hours: 1 } })
    dress(g, { id: 'd2', items: [{ item: 'bp_top2' }], until: 'node', quest: 'q1', node: 'n1' })
    wait(g, 90)
    beat(g, 'quest.node', { quest: 'q1', node: 'n1' })
    expect(locksOf(g.state, 'pc').map((l) => l.id)).toEqual(['d1', 'd2'])
    expect(locksOf(g.state, 'pc')[1]!.until).toEqual([{ k: 'node', quest: 'q1', node: 'n1', done: true }])
    const r = setFlag(g, 't_comm', false)
    expect(locksOf(g.state, 'pc')).toEqual([])
    expect(r.find((x) => x.action === 'gear.undress')!.outcome.summary).toContain('時間到了')
    expect(worn(g)).toEqual({ upper: 'u_shirt', lower: 'u_skirt' })
  })
})

// ---- 夥伴與名單 ----

describe('對象是夥伴（state.actors 裡的角色）', () => {
  const duo = () => rig({ actors: [mei()], patch: { inventory: [...INVENTORY(), meiShirt()] } })

  it('同一套鎖與收納：穿的是她自己的格，主角不受影響；wearing { actor } 讀得到；期限與換回都照樣', () => {
    const g = duo()
    start(g)
    const r = dress(g, { id: 'd1', actor: 'mei', items: [{ item: 'bp_uni' }], until: { hours: 1 } })
    expect(r.lines.join('')).toBe('老闆要美穿著這一身，到 第 3 天 11:00。')
    expect(worn(g, 'mei').upper).toMatch(/^lent#/)
    expect(worn(g)).toEqual({ upper: 'u_shirt', lower: 'u_skirt' })
    expect(stashOf(g.state, 'mei')).toEqual([{ slot: 'upper', item: 'u_mei', lock: 'd1' }])
    expect(stashOf(g.state, 'pc')).toEqual([])
    expect(holds(g, { item: 'bp_uni', actor: 'mei' })).toBe(true)
    expect(holds(g, { item: 'bp_uni' })).toBe(false)
    expect(holds(g, { item: 'bp_shirt', actor: 'mei' })).toBe(false) // 收納裡的不算
    expect(dressView(g.k, g.state, 'mei').slots.find((s) => s.slot === 'upper')).toMatchObject({ locked: true, by_name: '老闆', stashed: { name: '白襯衫' } })
    const out = wait(g, 61).find((x) => x.action === 'gear.undress')!
    expect(out.outcome.summary).toBe('老闆要美穿的店員制服時間到了，換回白襯衫。')
    expect(worn(g, 'mei')).toEqual({ upper: 'u_mei' })
  })

  it('undress 帶 actor 只動他；同一個 id 在不同人身上各自一份', () => {
    const g = duo()
    start(g)
    dress(g, { id: 'x', items: [{ item: 'bp_uni' }] })
    dress(g, { id: 'x', actor: 'mei', items: [{ item: 'bp_uni' }] })
    undress(g, { id: 'x', actor: 'mei' })
    expect(locksOf(g.state, 'pc')).toHaveLength(1)
    expect(locksOf(g.state, 'mei')).toEqual([])
  })

  it('對象只在名單裡（沒有穿著格位）：dress 落空記一行，wearing 不成立並說判斷不了（設計書 EVENTS 2.4.2 與 2.2.1）', () => {
    const g = duo()
    const r = dress(g, { id: 'x', actor: 'npc_x', items: [{ item: 'bp_uni' }] })
    expect(r.lines.join('')).toContain('沒有穿著格位')
    expect(holds(g, { style: 'cafe', actor: 'npc_x' })).toBe(false)
  })
})

// ---- 存檔規則 ----

describe('pc_unwilling 與 dress_lock', () => {
  it('事件帶 pc_unwilling 而那個標籤被關掉：只換上、不鎖（借來的衣物給了她）；沒關就照常鎖', () => {
    const g = rig()
    start(g)
    g.state.rules.contentOff = ['pc_unwilling']
    dress(g, { id: 'd1', items: [{ item: 'bp_uni' }], tags: ['pc_unwilling'] })
    expect(locksOf(g.state, 'pc')).toEqual([])
    expect(stashOf(g.state, 'pc')).toEqual([])
    expect(holds(g, { item: 'bp_uni' })).toBe(true)
    expect(g.state.inventory.some((s) => s.id === 'bp_uni')).toBe(true)
    expect(equipBlock(g.k, g.state, 'pc', 'u_shirt')).toBeNull() // 沒鎖，想換就換
    const h = rig()
    start(h)
    dress(h, { id: 'd1', items: [{ item: 'bp_uni' }], tags: ['pc_unwilling'] })
    expect(locksOf(h.state, 'pc')).toHaveLength(1)
  })

  it('dress_lock 關掉：只換上不鎖；已經鎖著的期限到了照樣換回', () => {
    const g = rig()
    start(g)
    dress(g, { id: 'd1', items: [{ item: 'bp_uni' }], until: { hours: 1 } })
    put(g, [dressLockChange(g.state, false)])
    // 存檔規則在核心（state.rules.dressLock）；ext.gear 不再記它
    expect(g.state.rules.dressLock).toBe(false)
    expect((g.state.ext.gear as Record<string, unknown> | undefined)?.dress_lock).toBeUndefined()
    dress(g, { id: 'd2', items: [{ item: 'bp_skates' }], until: 'manual' })
    expect(locksOf(g.state, 'pc').map((l) => l.id)).toEqual(['d1'])
    expect(holds(g, { item: 'bp_skates' })).toBe(true)
    wait(g, 61)
    expect(locksOf(g.state, 'pc')).toEqual([])
    expect(worn(g)).toMatchObject({ upper: 'u_shirt', lower: 'u_skirt' })
  })

  it('不鎖時鎖住的格還是不能被換（已經有鎖的格）', () => {
    const g = rig()
    start(g)
    dress(g, { id: 'd1', items: [{ item: 'bp_top2' }] })
    put(g, [dressLockChange(g.state, false)])
    const r = dress(g, { id: 'd2', items: [{ item: 'bp_top3' }] })
    expect(r.lines.join('')).toContain('現在都被鎖著，沒有換成')
    expect(holds(g, { item: 'bp_top2' })).toBe(true)
  })
})

// ---- M6 收尾修正批・乙：穿著的條件、效果、物品的擋、給介面的入口 ----

describe('M6 收尾修正批・乙：dress_locked 與 undress 的 prefix／except（work、contract 不再讀 ext.gear）', () => {
  const lockedOf = (g: G, c: Rec, actor?: string): boolean => g.k.conditions.test({ kind: 'dress_locked', ...c } as never, ctxOf(g, actor))
  const twoLocks = (): G => {
    const g = rig()
    start(g)
    expect(dress(g, { id: 'work:a', items: [{ item: 'bp_top2' }] }).errors).toEqual([])
    expect(dress(g, { id: 'ct_x', items: [{ item: 'bp_skates' }] }).errors).toEqual([])
    return g
  }

  it('條件 dress_locked：id 或 prefix 擇一，except 是不算的鎖；沒鎖、對象不在名單都不成立；說明句不露鎖 id', () => {
    const g = rig()
    start(g)
    expect(lockedOf(g, { prefix: 'work:' })).toBe(false)
    dress(g, { id: 'work:a', items: [{ item: 'bp_top2' }] })
    dress(g, { id: 'ct_x', items: [{ item: 'bp_skates' }] })
    expect(lockedOf(g, { prefix: 'work:' })).toBe(true)
    expect(lockedOf(g, { id: 'ct_x' })).toBe(true)
    expect(lockedOf(g, { id: 'ct_y' })).toBe(false)
    expect(lockedOf(g, { prefix: 'work:', except: ['work:a'] })).toBe(false)
    expect(lockedOf(g, { prefix: 'ct_', except: ['work:a'] })).toBe(true)
    expect(lockedOf(g, { prefix: 'nothing:' })).toBe(false)
    expect(lockedOf(g, { prefix: 'work:', actor: 'nobody' })).toBe(false)
    expect(g.k.conditions.explain({ kind: 'dress_locked', prefix: 'nothing:' } as never, ctxOf(g))).toBe('身上還有被要求穿著的衣物')
    // 格式：id 與 prefix 恰好一個、多餘的欄位擋下
    expect(g.k.conditions.validate({ kind: 'dress_locked', prefix: 'a', except: ['b'] })).toEqual([])
    expect(g.k.conditions.validate({ kind: 'dress_locked' }).join()).toContain('id 與 prefix 要寫一個')
    expect(g.k.conditions.validate({ kind: 'dress_locked', id: 'a', prefix: 'b' }).join()).toContain('id 與 prefix 要寫一個')
    expect(g.k.conditions.validate({ kind: 'dress_locked', prefix: 'a', color: 1 }).join()).toContain('color：沒有這個欄位')
  })

  it('效果 undress { prefix }：拿掉 id 以它開頭的每一把鎖，別人的鎖留著；except 是不算的；prefix 與 id、all 只能寫一個', () => {
    const g = twoLocks()
    expect(undress(g, { prefix: 'work:', except: ['work:a'] }).lines.join('')).not.toContain('換回')
    expect(locksOf(g.state, 'pc').map((l) => l.id)).toEqual(['work:a', 'ct_x']) // except 擋住了唯一符合的那把
    const r = undress(g, { prefix: 'work:' })
    expect(r.errors).toEqual([])
    expect(locksOf(g.state, 'pc').map((l) => l.id)).toEqual(['ct_x'])
    expect(worn(g)).toMatchObject({ upper: 'u_shirt' }) // work:a 鎖的上身換回
    expect(undress(g, { all: true, except: ['ct_x'] }).errors).toEqual([])
    expect(locksOf(g.state, 'pc').map((l) => l.id)).toEqual(['ct_x'])
    expect(undress(g, { id: 'ct_x', prefix: 'ct_' }).errors.join()).toContain('只能寫一個')
    expect(undress(g, { all: true, prefix: 'ct_' }).errors.join()).toContain('只能寫一個')
    expect(undress(g, { prefix: '' }).errors.length).toBeGreaterThan(0)
    expect(undress(g, { prefix: 'ct_' }).errors).toEqual([])
    expect(locksOf(g.state, 'pc')).toEqual([])
  })

  it('gear.wardrobe 宣告 claims（ADR 0022 F1；B113）：同一個人的整份換掉歸同一個鍵，不同人不同鍵', () => {
    const g = rig()
    expect(g.k.changes.claimsOf({ op: 'gear.wardrobe', id: 'pc' } as never, g.state)).toEqual(['actor:pc:gear'])
    expect(g.k.changes.claimsOf({ op: 'gear.wardrobe', id: 'mei' } as never, g.state)).toEqual(['actor:mei:gear'])
  })
})

describe('M6 收尾修正批・乙：物品的擋（核心掛點 item.block）、脫下與染色給介面的入口', () => {
  const stashed = (): G => {
    const g = rig()
    start(g)
    dress(g, { id: 'd1', items: [{ item: 'bp_uni' }] })
    return g
  }
  const block = (g: G, item: string, uid: string | undefined, use: (typeof ITEM_USES)[number]): string | null => itemBlock(g.k, g.state, { actor: 'pc', item, ...(uid !== undefined ? { uid } : {}), use })

  it('收起來的原本衣物對賣、改造、染、給、丟、寄放都擋下（同一句）；沒收起來的、鎖解開之後都可以', () => {
    const g = stashed()
    for (const use of ITEM_USES) expect(block(g, 'bp_shirt', 'u_shirt', use), use).toBe(itemLockBlock(g.k, g.state, 'u_shirt'))
    expect(block(g, 'bp_shirt', 'u_shirt', 'sell')).toContain('被收起來了')
    expect(block(g, 'bp_boots', 'u_boots', 'sell')).toBeNull()
    undress(g, { id: 'd1' })
    for (const use of ITEM_USES) expect(block(g, 'bp_shirt', 'u_shirt', use), use).toBeNull()
  })

  it('飾品（沒有 uid、一種東西）：被綁住的幾件擋、有備用的放行', () => {
    const g = rig()
    g.commit(equip(g.k, g.state, 'pc', 'it_collar'))
    dress(g, { id: 'd2', items: [{ item: 'it_bell', slot: 'neck' }] })
    // 項圈只有一個而且被收起來：擋；戒指有三個、沒綁：放行
    expect(block(g, 'it_collar', undefined, 'sell')).toContain('被收起來了')
    expect(block(g, 'it_ring', undefined, 'sell')).toBeNull()
  })

  it('沒有 gear 這個功能時沒有人回答，物品照常可以動', () => {
    const bare = makeGame({ features: [characterFeature, TEST_COMBAT] }).game
    for (const use of ITEM_USES) expect(itemBlock(bare.k, bare.state, { actor: null, item: 'bp_shirt', uid: 'u_shirt', use }), use).toBeNull()
  })

  it('unequipBlock：鎖住的格回鎖的原因（和 unequip 丟的是同一句）、沒鎖的格是 null、戰鬥中不能換', () => {
    const g = rig()
    start(g)
    expect(unequipBlock(g.k, g.state, 'pc', 'upper')).toBeNull()
    dress(g, { id: 'd1', items: [{ item: 'bp_top2' }], reason: '老闆要你穿這件。' })
    expect(unequipBlock(g.k, g.state, 'pc', 'upper')).toBe('老闆要你穿這件。')
    expect(reasonOf(() => unequip(g.k, g.state, 'pc', worn(g).upper))).toBe('老闆要你穿這件。')
    expect(unequipBlock(g.k, g.state, 'pc', 'lower')).toBeNull()
    expect(unequipBlock(g.k, g.state, 'pc', 'shoes')).toBeNull() // 空著的格也不擋
    expect(unequipBlock(g.k, g.state, 'nobody', 'lower')).toContain('沒有 nobody')
    g.state.battle = {} as never
    try {
      expect(unequipBlock(g.k, g.state, 'pc', 'lower')).toBe('戰鬥中不能換裝備，只能用快取格裡的東西。')
      expect(reasonOf(() => unequip(g.k, g.state, 'pc', worn(g).lower))).toBe('戰鬥中不能換裝備，只能用快取格裡的東西。')
    } finally {
      g.state.battle = null
    }
  })

  it('dyeQuote：和 dyeBlock、dyeDraft 同一套算法——店家代染的價是 dyeDraft 扣的現金；擋下的原因一樣、價是 0', () => {
    const DYE_STUB: Feature = {
      id: 'dye_stub',
      install(k) {
        k.content.defineKind({ kind: 'facility_type', owner: 'dye_stub', validate: () => [] })
        k.conditions.register({ kind: 'at_facility', owner: 'dye_stub', validate: () => [], test: (c, { state }) => state.ext.test_here !== undefined && (c.types as string[]).includes(String(state.ext.test_here)) })
      },
    }
    const g = rig({ features: [DYE_STUB], extra: [{ id: 'dye_fac', content: { facility_type: [{ id: 'fac_dye', name: '染坊', dye: true }] } as unknown as ContentPack['content'] }], patch: { money: { cred: 0, cash: 500 }, ext: { test_here: 'fac_dye' } } })
    start(g)
    const o = { uid: 'u_shirt', primary_color: '#112233', secondary_color: '#445566', by: 'shop' as const }
    const q = dyeQuote(g.k, g.state, o)
    expect(q.block).toBeNull()
    expect(q.price).toBe(2 * gearRules(g.k).dye_shop_price)
    const cash = dyeDraft(g.k, g.state, o).changes.find((c) => c.op === 'cash') as unknown as { delta: number }
    expect(-cash.delta).toBe(q.price)
    // 只染一個顏色：一半的價
    expect(dyeQuote(g.k, g.state, { ...o, secondary_color: undefined }).price).toBe(gearRules(g.k).dye_shop_price)
    // 自己染：要在住處、不收現金
    const self = dyeQuote(g.k, g.state, { ...o, by: 'self' })
    expect(self).toEqual({ price: 0, block: dyeBlock(g.k, g.state, { ...o, by: 'self' }) })
    expect(self.block).toBe('自己染要在住處的工作間。')
    // 錢不夠、被鎖住：原因和 dyeBlock 一樣
    const poor = rig({ features: [DYE_STUB], extra: [{ id: 'dye_fac', content: { facility_type: [{ id: 'fac_dye', name: '染坊', dye: true }] } as unknown as ContentPack['content'] }], patch: { money: { cred: 0, cash: 5 }, ext: { test_here: 'fac_dye' } } })
    expect(dyeQuote(poor.k, poor.state, o).block).toBe(dyeBlock(poor.k, poor.state, o))
    expect(dyeQuote(poor.k, poor.state, o).block).toContain('現金不夠')
    dress(g, { id: 'd1', items: [{ item: 'bp_uni' }] })
    expect(dyeQuote(g.k, g.state, o)).toEqual({ price: 0, block: itemLockBlock(g.k, g.state, 'u_shirt') })
  })
})

describe('M6 收尾修正批・乙：條件 style 的說明句', () => {
  it('查得到風格名用名字；沒有風格表（現在）用通用句；都不露標籤 id', () => {
    const STYLE_KIND: Feature = { id: 'style_kind', install(k) { k.content.defineKind({ kind: 'style_tag', owner: 'style_kind', validate: () => [] }) } }
    const plain = rig()
    const text = plain.k.conditions.explain({ kind: 'style', tag: 'sakuramachi' } as never, ctxOf(plain))
    expect(text).toBe('要有合適風格的打扮')
    expect(text).not.toContain('sakuramachi')
    const named = rig({ features: [STYLE_KIND], extra: [{ id: 'style_names', content: { style_tag: [{ id: 'sakuramachi', name: '櫻町' }] } as unknown as ContentPack['content'] }] })
    expect(named.k.conditions.explain({ kind: 'style', tag: 'sakuramachi' } as never, ctxOf(named))).toBe('要有「櫻町」的打扮')
    expect(named.k.conditions.explain({ kind: 'style', tag: 'unknown_tag' } as never, ctxOf(named))).toBe('要有合適風格的打扮')
    // 成立時不說話
    start(named)
    wear(named, 'u_sak')
    expect(named.k.conditions.explain({ kind: 'style', tag: 'sakuramachi' } as never, ctxOf(named))).toBeNull()
  })
})

// ---- 存讀、回退、載入檢查 ----

describe('存讀與回退', () => {
  it('存讀之後鎖與收納都在、期限照樣到；回退一步回去', () => {
    const g = rig()
    start(g)
    setFlag(g, 't_comm', true)
    dress(g, { id: 'd1', items: [{ item: 'bp_uni' }], until: 'node', quest: 'q1', node: 'n1' })
    beat(g, 'quest.node', { quest: 'q1', node: 'n1' }) // 獨佔的活動裡：記下 done
    const snap = g.save('manual')
    const before = JSON.stringify([locksOf(g.state, 'pc'), stashOf(g.state, 'pc'), worn(g)])
    expect(g.load(snap)).toBeNull()
    expect(JSON.stringify([locksOf(g.state, 'pc'), stashOf(g.state, 'pc'), worn(g)])).toBe(before)
    expect(locksOf(g.state, 'pc')[0]!.until).toEqual([{ k: 'node', quest: 'q1', node: 'n1', done: true }])
    setFlag(g, 't_comm', false)
    expect(locksOf(g.state, 'pc')).toEqual([])
    expect(g.undoSteps()).toBe(true)
    expect(locksOf(g.state, 'pc')).toHaveLength(1)
    expect(worn(g).upper).toMatch(/^lent#/)
    expect(stashOf(g.state, 'pc')).toHaveLength(2)
  })

  it('回退一步：換上之前', () => {
    const g = rig()
    start(g)
    dress(g, { id: 'd1', items: [{ item: 'bp_uni' }] })
    expect(g.undoSteps()).toBe(true)
    expect(worn(g)).toEqual({ upper: 'u_shirt', lower: 'u_skirt' })
    expect(locksOf(g.state, 'pc')).toEqual([])
    expect(stashOf(g.state, 'pc')).toEqual([])
  })

  it('gear.wardrobe 的變更自己擋壞掉的鎖', () => {
    const g = rig()
    const bad = (c: Rec): string => {
      try {
        put(g, [{ op: 'gear.wardrobe', id: 'pc', slots: [], locks: [], stash: [], dress_seq: 0, ...c } as unknown as Change])
      } catch (e) {
        return (e as Error).message
      }
      return ''
    }
    expect(bad({ id: 'nobody' })).toContain('沒有 nobody 這個角色')
    expect(bad({ slots: [{ group: 'worn', slot: 'nose', item: null }] })).toContain('沒有 nose 這一格')
    expect(bad({ locks: [{ id: 'x' }] })).toContain('locks 裡有格式不對的鎖')
    expect(bad({ dress_seq: -1 })).toContain('dress_seq')
  })
})

describe('載入檢查與警告', () => {
  it('until: manual 的 dress 內容裡沒有對應的 undress、until: contract 不是契約的規矩發的：警告；有就不警告', () => {
    const ev = (id: string, effects: Rec[]): Rec => ({ id, effects })
    const pack = (events: Rec[]): ContentPack => ({ id: 'warn', content: { note: events } as unknown as ContentPack['content'] })
    const kindNote: Feature = { id: 'note_kind', install: (k) => k.content.defineKind({ kind: 'note', owner: 'note_kind', validate: () => [] }) }
    const warn = (events: Rec[]): string[] => dressWarnings(rig({ features: [kindNote], extra: [pack(events)] }).k)
    const dressFx = (e: Rec): Rec => ({ kind: 'dress', by: 'npc_boss', items: [{ item: 'bp_uni' }], ...e })
    expect(warn([ev('n1', [dressFx({ id: 'w1', until: 'manual' })])]).join()).toContain('note/n1')
    expect(warn([ev('n1', [dressFx({ id: 'w1', until: 'manual' })]), ev('n2', [{ kind: 'undress', id: 'w1' }])])).toEqual([])
    expect(warn([ev('n1', [dressFx({ until: 'manual' })]), ev('n2', [{ kind: 'undress', all: true }])])).toEqual([])
    expect(warn([ev('n1', [dressFx({ id: 'w2', until: 'contract' })])]).join()).toContain('契約')
    expect(warn([ev('n1', [dressFx({ id: 'ct_x', until: 'contract' })])])).toEqual([])
    expect(warn([ev('n1', [dressFx({ id: 'w3', until: { hours: 3 } })])])).toEqual([])
  })
})

// ---- 打工的制服（DOWNTIME 4.1c） ----

describe('打工的制服', () => {
  const MAP = {
    id: 'm_street', kind: 'street', size: [10, 5],
    sheets: [{
      id: 'street', name: '街', size: [10, 5],
      layout: ['##########', '#F.F.F...#', 'E.1....2.E', '#........#', '##########'],
      cells: [
        { id: 'F1', at: [1, 1], mark: 'F', name: '市場' }, { id: 'F2', at: [3, 1], mark: 'F', name: '夜店' }, { id: 'F3', at: [5, 1], mark: 'F', name: '診所' },
        { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' },
      ],
      spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
    }],
  }
  const STAGES = [{ name: '店員', mult: 1 }, { name: '領班', mult: 1.5, need: { hours: 40, affinity: 0 } }]
  const JOBS = (): Rec[] => [
    { id: 'j_cafe', name: '咖啡店', facility: 'fac_market', employer: 'npc_boss', wage: 10, pay: 'cash', stages: STAGES, uniform: { mode: 'issue', items: [{ item: 'bp_uni' }] } },
    { id: 'j_own', name: '女僕店', facility: 'fac_market', wage: 10, pay: 'cash', stages: STAGES, uniform: { mode: 'own', require: { style: 'sakuramachi' }, text: '要穿櫻町系的衣服。' } },
    { id: 'j_own2', name: '另一間店', facility: 'fac_market', wage: 10, pay: 'cash', stages: STAGES, uniform: { mode: 'own', require: [{ item: 'bp_maid' }, { slot: 'shoes', empty: true }] } },
    { id: 'j_plain', name: '搬貨', facility: 'fac_market', wage: 10, pay: 'cash', stages: STAGES },
  ]
  const EVENTS = (): Rec[] => [
    { id: 'ev_cafe', scope: 'street', triggers: ['work'], where: { job: 'j_cafe' }, blocking: true, text: '客人上門了。', options: [{ id: 'o1', text: '招呼他。', outcomes: { any: [] } }] },
  ]
  const workPack = (patch: (c: Record<string, Rec[]>) => void = () => {}): ContentPack => {
    const c: Record<string, Rec[]> = {
      special_map: [structuredClone(MAP) as unknown as Rec],
      facility_type: [{ id: 'fac_market', name: '天井市場' }],
      district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_hive'] }],
      block: [{ id: 'b_hive', district: 'd_hive', name: '四號塔', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_market', name: '市場' } } }],
      event_scope: [{ id: 'street', triggers: { work: 1 } }],
      event: EVENTS(),
      job: JOBS(),
    }
    patch(c)
    return { id: 'work_dress', content: c as unknown as ContentPack['content'] }
  }
  const wrig = (o: { pack?: ContentPack; noEvents?: boolean } = {}) => {
    const pack = o.pack ?? workPack()
    if (o.noEvents) {
      delete (pack.content as Rec).event_scope
      delete (pack.content as Rec).event
    }
    const { game } = makeGame({
      features: [
        meterFeature(testMeter({ kind: 'affinity', owner: 'npcs', name: '親密度', keyed: 'npc', min: -100, max: 100 }), testMeter({ kind: 'fame', owner: 'lewd', name: '豔名', keyed: 'district' })),
        worldFeature, ...(o.noEvents ? [] : [directorFeature, eventRunFeature]), characterFeature, gearFeature, TEST_COMBAT, STUBS, workFeature,
      ],
      content: [METER_CONTENT, PACK, NPCS, pack], seed: 7, pc: { hp: 40, attrs: { body: 12 } },
      patch: { inventory: INVENTORY(), time: { day: 3, hour: 10, minute: 0 }, money: { cred: 100, cash: 100 } } as never,
    })
    game.commit(arrive(game.k, game.state, 'b_hive', 'F1'))
    return game as unknown as G
  }
  const go = (g: G, job: string, hours = 4): Report[] => g.commit(shift(g.k, g.state, job, hours))
  const actionsOf = (rs: Report[]): string[] => rs.map((r) => r.action as string)

  it('own：條件不成立那一份灰掉，原因寫 text；穿上櫻町系的衣服就放行；沒寫 text 用條件自己的那一句', () => {
    const g = wrig()
    start(g)
    expect(shiftBlock(g.k, g.state, 'j_own', 4)).toBe('要穿櫻町系的衣服。')
    wear(g, 'u_maid')
    expect(shiftBlock(g.k, g.state, 'j_own', 4)).toBeNull()
    expect(shiftBlock(g.k, g.state, 'j_own2', 4)).toBeNull()
    wear(g, 'u_boots')
    const why = shiftBlock(g.k, g.state, 'j_own2', 4)!
    expect(why).toMatch(/。$/)
    expect(why).not.toBe('')
    expect(shiftBlock(g.k, g.state, 'j_plain', 4)).toBeNull()
    // 灰掉的那一份真的做不了
    expect(reasonOf(() => shift(g.k, g.state, 'j_own2', 4))).toBe(why)
  })

  it('uniform 的格式：mode、items、require 與多餘的欄位都在載入時擋下', () => {
    const bad = (u: unknown) => () => wrig({ pack: workPack((c) => { c.job![3]!.uniform = u }) })
    expect(bad({ mode: 'weird' })).toThrow(ContentError)
    expect(bad({ mode: 'issue' })).toThrow(ContentError)
    expect(bad({ mode: 'issue', items: [{ item: 'bp_nope' }] })).toThrow(ContentError) // 查不到的衣物
    expect(bad({ mode: 'own' })).toThrow(ContentError)
    expect(bad({ mode: 'own', require: { style: 'x' }, items: [{ item: 'bp_uni' }] })).toThrow(ContentError)
    expect(bad({ mode: 'own', require: { bogus: 1 } })).toThrow(ContentError)
    expect(bad({ mode: 'own', require: { style: 'x' }, nope: 1 })).toThrow(ContentError)
    expect(bad('制服')).toThrow(ContentError)
    expect(bad({ mode: 'issue', items: [{ item: 'bp_uni' }] })).not.toThrow()
  })

  it('issue：這一班導演開的事件進行中穿著店裡發的制服（鎖著），事件走完才換回', () => {
    const g = wrig()
    start(g)
    const reports = go(g, 'j_cafe')
    expect(openEventOf(g.state)).not.toBeNull()
    expect(locksOf(g.state, 'pc').map((l) => l.id)).toEqual(['work:j_cafe'])
    expect(holds(g, { item: 'bp_uni' })).toBe(true)
    expect(locksOf(g.state, 'pc')[0]!.until).toEqual([{ k: 'shift' }])
    expect(actionsOf(reports)).toContain('work.shift_end')
    expect(reasonOf(() => equip(g.k, g.state, 'pc', 'u_shirt'))).toBe('老闆要你穿著這一身，到下班。')
    const closed = g.commit(chooseOption(g.k, g.state, 'o1'))
    expect(locksOf(g.state, 'pc')).toEqual([])
    expect(actionsOf(closed)).toContain('work.uniform_off')
    expect(closed.find((r) => r.action === 'work.uniform_off')!.outcome.summary).toContain('換回白襯衫、百褶裙')
    expect(worn(g)).toEqual({ upper: 'u_shirt', lower: 'u_skirt' })
    expect(stashOf(g.state, 'pc')).toEqual([])
  })

  it('issue：這一班沒有事件，同一個回合裡換上又換回（不留鎖、原本的衣服原樣）', () => {
    const g = wrig({ pack: workPack((c) => { c.event = [] }) })
    start(g)
    const reports = go(g, 'j_cafe')
    expect(locksOf(g.state, 'pc')).toEqual([])
    expect(worn(g)).toEqual({ upper: 'u_shirt', lower: 'u_skirt' })
    expect(actionsOf(reports)).toEqual(expect.arrayContaining(['work.shift', 'work.shift_end', 'work.uniform_off']))
  })

  it('issue：沒有這份工作的制服（j_plain）、沒有導演與執行器（沒人登記事件）都不穿', () => {
    const g = wrig()
    start(g)
    go(g, 'j_plain')
    expect(locksOf(g.state, 'pc')).toEqual([])
    const h = wrig({ noEvents: true })
    start(h)
    const reports = go(h, 'j_cafe')
    expect(locksOf(h.state, 'pc')).toEqual([])
    expect(actionsOf(reports)).toEqual(['work.shift'])
    expect(worn(h)).toEqual({ upper: 'u_shirt', lower: 'u_skirt' })
  })

  it('事件裡提早 undress work:<工作>：之後不會再被鎖回去，事件走完也沒有多餘的換回', () => {
    const early = workPack((c) => { c.event![0]!.options = [{ id: 'o1', text: '早退。', outcomes: { any: [{ kind: 'undress', id: 'work:j_cafe' }] } }] })
    const g = wrig({ pack: early })
    start(g)
    go(g, 'j_cafe')
    expect(locksOf(g.state, 'pc')).toHaveLength(1)
    const closed = g.commit(chooseOption(g.k, g.state, 'o1'))
    expect(locksOf(g.state, 'pc')).toEqual([])
    expect(worn(g)).toEqual({ upper: 'u_shirt', lower: 'u_skirt' })
    expect(actionsOf(closed)).not.toContain('work.uniform_off')
  })

  it('JobView.uniform（M6 收尾修正批・乙 13）：issue 是店裡發的、列出要換上的物品名；own 寫 text 或條件自己的那一句；沒有制服是 null；不判斷穿得對不對', () => {
    const g = wrig()
    const jobs = Object.fromEntries(jobsHere(g.k, g.state).map((j) => [j.id, j.uniform]))
    expect(jobs.j_cafe).toEqual({ mode: 'issue', text: '', items: ['店員制服'] })
    expect(jobs.j_own).toEqual({ mode: 'own', text: '要穿櫻町系的衣服。', items: [] })
    expect(jobs.j_own2!.mode).toBe('own')
    expect(jobs.j_own2!.text).not.toBe('')
    expect(jobs.j_plain).toBeNull()
    // 穿了對的衣服，制服的說明不變（那是 block 的事）
    start(g)
    wear(g, 'u_maid')
    expect(jobsHere(g.k, g.state).find((j) => j.id === 'j_own')!.uniform).toEqual({ mode: 'own', text: '要穿櫻町系的衣服。', items: [] })
  })
})

// ---- 契約的服裝規矩（LEWD_SYSTEM 7.4） ----

describe('契約的規矩：要求（wearing）只是條件，指定（dress）鎖到契約結束', () => {
  const WHITE: Rec = { kind: 'person', name: '白衣', npc: 'npc_white', place: { district: 'd_hive', block: 'b_street', facility: 'F1' } }
  const MAID_RULE = { kind: 'dress' as const, value: 'maid', dress: { items: [{ item: 'bp_uni' }] } }
  const BRIDGE = { sensitivity: 30, tolerance: 30, craving: 30, docility: 40 }
  const npcA = (): Actor => makeActor({ id: 'npc_a', name: '阿晴', role: 'npc', age: 26, ext: { bridge: { ...BRIDGE }, gear: { worn: { upper: 'u_a' }, acc: {}, carry: {}, quick: [], coat: 'open' } } })
  const fakes: Feature[] = [
    { id: 't_lock', install: (k) => k.effects.register<{ kind: string; on: boolean }>({ kind: 'cyber_lock', owner: 't_lock', ai: false, validate: () => [], toChanges: () => [], describe: () => '鎖住了一件義體' }) },
    { id: 't_hostility', install: (k) => k.effects.register<{ kind: string }>({ kind: 'hostility', owner: 't_hostility', ai: false, validate: () => [], toChanges: () => [], describe: () => '敵對值上升' }) },
    { id: 't_home', install: (k) => k.conditions.register({ kind: 'at_home', owner: 't_home', validate: () => [], test: () => false }) },
    { id: 't_roster', install: (k) => k.effects.register<{ kind: string }>({ kind: 'roster_add', owner: 't_roster', validate: () => [], toChanges: () => [], describe: () => '名冊候選' }) },
    { id: 't_meters', install: (k) => { k.meters.define({ kind: 'affinity', owner: 't_meters', name: '親密度', min: -100, max: 100, start: 0, keyed: 'npc' }); k.meters.define({ kind: 'loyalty', owner: 't_meters', name: '忠誠', min: 0, max: 100, start: 30, keyed: 'npc' }) } },
  ]
  const crig = (seed = 7) => {
    const { game } = makeGame({
      features: [characterFeature, gearFeature, lewdFeature, contractFeature, TEST_COMBAT, STUBS, ...fakes],
      content: [PACK, { id: 'ct_pack', content: { faction: [{ id: 'eden', name: '伊甸園', short: '伊甸', class: 'corp' }] } as unknown as ContentPack['content'] }],
      seed, pc: { hp: 40, skills: {}, ext: { bridge: { ...BRIDGE } } },
      actors: [npcA()],
      patch: { inventory: [...INVENTORY(), made('u_a', 'bp_shirt')], time: { day: 3, hour: 10, minute: 0 }, money: { cred: 20000, cash: 1000 }, location: { district: 'test', block: 'empty_room' } } as never,
    })
    start(game as unknown as G)
    return game as unknown as G
  }
  const sign = (g: G, rules: Rec[], more: Rec = {}) => fx(g, [{ kind: 'contract_sign', holder: WHITE, type: 'private', report_weekday: 2, rules, ...more }])
  const ct = (g: G) => extOf(g.state)

  it('指定：簽下去就換上並鎖著，過了很久還在；契約結束（contract_end）換回、記一份 contract.undress', () => {
    const g = crig()
    const r = sign(g, [MAID_RULE])
    expect(r.errors).toEqual([])
    expect(locksOf(g.state, 'pc').map((l) => l.id)).toEqual(['ct_maid'])
    expect(r.reports.map((x) => x.action)).toContain('contract.sign')
    expect(holds(g, { item: 'bp_uni' })).toBe(true)
    expect(reasonOf(() => equip(g.k, g.state, 'pc', 'u_shirt'))).toBe('持約人要你穿著這一身，到契約解除。')
    wait(g, 60 * 24 * 20)
    expect(locksOf(g.state, 'pc')).toHaveLength(1)
    const end = fx(g, [{ kind: 'contract_end', how: 'released' }])
    expect(end.errors).toEqual([])
    expect(locksOf(g.state, 'pc')).toEqual([])
    expect(worn(g)).toEqual({ upper: 'u_shirt', lower: 'u_skirt' })
    expect(end.reports.map((x) => x.action)).toContain('contract.undress')
  })

  it('抗拒（使用者 2026-12-04 第二批裁決 3；暫定）：簽約時每條指定的服裝先擲一次抗拒，成功就不換不鎖（規矩還在契約上），失敗照舊換上並鎖；擲了才推進亂數', () => {
    const seen = { pass: 0, fail: 0 }
    for (let seed = 1; seed <= 80 && (seen.pass < 2 || seen.fail < 2); seed++) {
      const g = crig(seed)
      const before = { ...worn(g) }
      const cursor = g.state.rng.cursor
      const r = sign(g, [MAID_RULE])
      expect(r.errors).toEqual([])
      const text = r.reports.map((x) => x.outcome.summary).join('')
      expect(text).toContain('定力檢定')
      expect(g.state.rng.cursor).toBeGreaterThan(cursor)
      expect(ct(g).mine!.rules).toHaveLength(1)
      if (text.includes('頂住了橋的拉扯')) {
        seen.pass++
        expect(locksOf(g.state, 'pc')).toEqual([])
        expect(worn(g)).toEqual(before)
        expect(holds(g, { item: 'bp_uni' })).toBe(false)
      } else {
        seen.fail++
        expect(text).toContain('沒能頂住')
        expect(locksOf(g.state, 'pc').map((l) => l.id)).toEqual(['ct_maid'])
        expect(holds(g, { item: 'bp_uni' })).toBe(true)
      }
    }
    expect(seen.pass).toBeGreaterThanOrEqual(2)
    expect(seen.fail).toBeGreaterThanOrEqual(2)
  })

  it('抗拒的 DC 和指令的一樣（resistPlan）；pc_unwilling 被關掉不擲（只換不鎖）；契約人是夥伴（主角是持約人）不擲', () => {
    const g = crig()
    g.state.rules.contentOff = ['pc_unwilling']
    const r = sign(g, [MAID_RULE])
    expect(r.reports.map((x) => x.outcome.summary).join('')).not.toContain('定力檢定')
    expect(locksOf(g.state, 'pc')).toEqual([])
    expect(holds(g, { item: 'bp_uni' })).toBe(true)
    const h = crig()
    expect(fx(h, [{ kind: 'contract_hold', npc: 'npc_a', type: 'private' }]).errors).toEqual([])
    h.commit(adjustDraft(h.k, h.state, { npc: 'npc_a', patch: { rules_add: [MAID_RULE] } }))
    expect(locksOf(h.state, 'npc_a').map((l) => l.id)).toEqual(['ct_maid'])
  })

  it('期滿（days）也換回', () => {
    const g = crig()
    sign(g, [MAID_RULE], { days: 3 })
    expect(locksOf(g.state, 'pc')).toHaveLength(1)
    wait(g, 60 * 24 * 4)
    expect(locksOf(g.state, 'pc')).toEqual([])
    expect(worn(g)).toEqual({ upper: 'u_shirt', lower: 'u_skirt' })
  })

  it('要求：只是條件，不鎖；ruleWearingMet 看現在穿的', () => {
    const g = crig()
    const rule: Rec = { kind: 'dress', value: 'neat', wearing: [{ item: 'bp_shirt' }, { slot: 'shoes', empty: true }] }
    sign(g, [rule])
    expect(locksOf(g.state, 'pc')).toEqual([])
    expect(ruleWearingMet(g.k, g.state, ct(g).mine!.rules[0]!, 'pc')).toBe(true)
    wear(g, 'u_boots')
    expect(ruleWearingMet(g.k, g.state, ct(g).mine!.rules[0]!, 'pc')).toBe(false)
    expect(ruleWearingMet(g.k, g.state, { kind: 'curfew', value: 22 } as never, 'pc')).toBe(true) // 沒寫要求就當成立
  })

  it('格式：dress 只能寫在 dress 種類的規矩上、wearing 要是子句', () => {
    const g = crig()
    expect(sign(g, [{ kind: 'curfew', value: 22, dress: { items: [{ item: 'bp_uni' }] } }]).errors.join()).toContain('dress')
    expect(sign(g, [{ kind: 'zone', value: 'd_hive', wearing: { item: 'bp_uni' } }]).errors.join()).toContain('wearing')
    expect(sign(g, [{ kind: 'dress', value: 'x', wearing: 5 }]).errors.join()).toContain('wearing')
    expect(locksOf(g.state, 'pc')).toEqual([])
  })

  it('pc_unwilling 被關掉：換上、不鎖；contract_dom 被關掉：不指定', () => {
    const g = crig()
    g.state.rules.contentOff = ['pc_unwilling']
    sign(g, [MAID_RULE])
    expect(locksOf(g.state, 'pc')).toEqual([])
    expect(holds(g, { item: 'bp_uni' })).toBe(true)
    const h = crig()
    h.state.rules.contentOff = ['contract_dom']
    sign(h, [MAID_RULE])
    expect(locksOf(h.state, 'pc')).toEqual([])
    expect(holds(h, { item: 'bp_uni' })).toBe(false)
  })

  it('主角是持約人：加規矩時他換上並鎖著、撤掉規矩換回；解約也換回（不是主角的衣服，不影響主角）', () => {
    const g = crig()
    expect(fx(g, [{ kind: 'contract_hold', npc: 'npc_a', type: 'private' }]).errors).toEqual([])
    const add = g.commit(adjustDraft(g.k, g.state, { npc: 'npc_a', patch: { rules_add: [MAID_RULE] } }))
    expect(add.length).toBeGreaterThan(0)
    expect(locksOf(g.state, 'npc_a').map((l) => l.id)).toEqual(['ct_maid'])
    expect(worn(g, 'npc_a').upper).toMatch(/^lent#/)
    expect(worn(g)).toEqual({ upper: 'u_shirt', lower: 'u_skirt' })
    expect(locksOf(g.state, 'pc')).toEqual([])
    const rm = g.commit(adjustDraft(g.k, g.state, { npc: 'npc_a', patch: { rules_remove: [MAID_RULE] } }))
    expect(rm.map((r) => r.action)).toContain('contract.undress')
    expect(locksOf(g.state, 'npc_a')).toEqual([])
    expect(worn(g, 'npc_a')).toEqual({ upper: 'u_a' })
    g.commit(adjustDraft(g.k, g.state, { npc: 'npc_a', patch: { rules_add: [MAID_RULE] } }))
    expect(locksOf(g.state, 'npc_a')).toHaveLength(1)
    g.commit(releaseDraft(g.k, g.state, { npc: 'npc_a', stay: true }))
    expect(locksOf(g.state, 'npc_a')).toEqual([])
    expect(worn(g, 'npc_a')).toEqual({ upper: 'u_a' })
  })

  it('存讀之後契約的鎖還在，解約照樣換回', () => {
    const g = crig()
    sign(g, [MAID_RULE])
    const snap = g.save('manual')
    expect(g.load(snap)).toBeNull()
    expect(locksOf(g.state, 'pc')).toHaveLength(1)
    fx(g, [{ kind: 'contract_end', how: 'released' }])
    expect(locksOf(g.state, 'pc')).toEqual([])
  })
})
