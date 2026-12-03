// 驗收測試：dev/work/M6-dress.md（cpp-feature）。規格：EVENTS 2.2.1（wearing）、2.4.2（dress、undress、期限、疊鎖）；EQUIPMENT 第 2、5、10 節；
// DOWNTIME 4.1c（制服）；LEWD_SYSTEM 7.4 節（契約的服裝）、7.8 節（pc_unwilling）；dev/adr/0021 第八節、W53、W54、W87～W89、W92。
// 內容都是測試自帶的最小假資料：衣物（設計圖用 require: []，成品沒有零件）、飾品、一份 issue 一份 own 的打工、一條帶 dress 的契約規矩。
// 替身：event 與 commission 是玩具活動（旗標 t_event、t_comm 開著就在進行）；npc、faction、quest 是只收 id 的內容種類。
// 把效果套上去用 fx（照真的效果流程驗證、結算、提交）；期限靠時間（t_wait）、玩具活動（t_event、t_comm）與假的 quest.node／quest.end 拍子。

import { describe, expect, it } from 'vitest'
import type { Actor, Change, ContentPack, Feature, ItemStack, Report, ReportDraft } from '../../src'
import { ActionBlocked, effectCtx, toMinutes } from '../../src'
import { characterFeature } from '../../src/features/character'
import {
  DRESS_ACTION, EXCLUSIVE_KINDS, SCENE_KINDS, dressDraft, dressLockChange, dressPick, dressPickOptions, dressView, dyeBlock, equip, equipBlock, gearFeature, gearOf, locksOf, stashOf, undressDraft, unequip, wearingCondition,
} from '../../src/features/gear'
import { itemLockBlock } from '../../src/features/gear/wardrobe'
import { dressWarnings } from '../../src/features/gear/dress'
import { makeActor, makeGame, TEST_COMBAT } from '../../src/testkit'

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
const lines = (reports: Report[]) => reports.map((r) => r.outcome.summary).join('')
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
    expect(gearOf(g.state, 'pc')).toEqual({ worn: { upper: 'u_shirt', lower: 'u_skirt' }, acc: {}, carry: {}, quick: [], coat: 'open' })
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
    expect(itemLockBlock(g.k, g.state, 'it_collar')).toBeNull() // 飾品不是成品，沒有 uid 可鎖；擋在格上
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
    expect(fx(g, [{ kind: 'undress' }]).errors.join()).toContain('要寫 id 或 all: true')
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
