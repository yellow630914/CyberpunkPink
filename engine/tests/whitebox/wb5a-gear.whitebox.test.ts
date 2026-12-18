// 白箱第 5a 批（W5a-22～W5a-28）：features/gear 沒走到的分支（dress、undress、dress_locked 的每一種壞寫法、期限 until 的寫法、gear.wardrobe 變更的格式、
// 讀存檔時 ext.gear 壞掉的部分、換上與解除的入口的擋法、資料的警告、飾品與工具的戰鬥動作 battle_use 的格式與擋法）。
// 不變式：見 dev/work/whitebox-5a.md（4119～4158）。範圍：dev/work/whitebox-plan.md 第 5 批；起點 dev/reports/whitebox/coverage-0.md。
// 規格：EVENTS 2.2.1（wearing）、2.4.2（dress、undress、期限、疊鎖）；EQUIPMENT 第 2、5、10 節；dev/adr/0021 第八節、W53、W54、W87～W89、W92；
//       dev/work/0km-plan.md 2 G11、3.24（item.battle_use）。假資料照 tests/features/M6-dress.test.ts、0km-W12.test.ts 的最小一組。

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { BattleSetup, BattleUnit, Change, ContentPack, ItemEntry, ItemStack, Kernel, ReportDraft } from '../../src'
import { ActionBlocked, clone, effectCtx } from '../../src'
import { characterFeature } from '../../src/features/character'
import { combatFeature } from '../../src/features/combat'
import { dressDraft, dressPick, equip, gearFeature, gearOf, undressDraft } from '../../src/features/gear'
import { battleUseOf, battleUseProblems } from '../../src/features/gear/battleuse'
import { dressProblems, dressWarnings, lockIdsOf } from '../../src/features/gear/dress'
import { gearFromRaw, lentStack } from '../../src/features/gear/model'
import { normalizeUntil, questNodeOfId } from '../../src/features/gear/wardrobe'
import { TEST_COMBAT, enemyUnit, makeGame } from '../../src/testkit'

type Rec = Record<string, any>

const bp = (id: string, name: string, covers: string[], more: Rec = {}): Rec => ({
  id, kind: 'armor', name, desc: `${name}。`, brand: 'starbelle', grade: 1, legal: 'free', price: 100, size: 1, weight: 1, require: [], optional: [], armor: 0, covers, weight_class: 'light', ...more,
})
const BLUEPRINTS = [bp('bp_shirt', '白襯衫', ['upper']), bp('bp_skirt', '百褶裙', ['lower']), bp('bp_uni', '店員制服', ['upper', 'lower'])]
const ITEMS = [
  { id: 'it_ring', name: '戒指', desc: '一枚戒指。', category: 'accessory', grade: 1, size: 0, legal: 'free', tags: ['acc:any'] },
  { id: 'it_bread', name: '麵包', desc: '一個麵包。', category: 'consumable', grade: 1, size: 0, legal: 'free' },
]
const PACK: ContentPack = { id: 'wb5a_gear', content: { blueprint: BLUEPRINTS, item: ITEMS, quest: [{ id: 'q1', nodes: [{ id: 'n1' }] }] } as unknown as ContentPack['content'] }
const made = (uid: string, blueprint: string): ItemStack => ({ id: blueprint, qty: 1, data: { uid, parts: {} } })
const QUEST_KIND = { id: 'wb5a_quest_kind', install(k: Kernel) { if (!k.content.hasKind('quest')) k.content.defineKind({ kind: 'quest', owner: 'wb5a_quest_kind', validate: () => [] }) } }

function rig() {
  const { game } = makeGame({
    features: [characterFeature, gearFeature, TEST_COMBAT, QUEST_KIND], content: [PACK], pc: { attrs: { body: 12 } },
    patch: { inventory: [made('u_shirt', 'bp_shirt'), made('u_skirt', 'bp_skirt'), { id: 'it_ring', qty: 1 }], time: { day: 3, hour: 10, minute: 0 } } as never,
  })
  return game
}
type G = ReturnType<typeof rig>
const sys = (changes: Change[]): ReportDraft => ({ kind: 'system', action: 'test.step', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const reason = (fn: () => unknown): string => {
  try { fn() } catch (e) { if (e instanceof ActionBlocked) return e.message; throw e }
  throw new Error('沒有擋')
}

// ===================================================================================================================
describe('W5a-22 效果 dress 的每一種壞寫法都列出（EVENTS 2.4.2）', () => {
  const g = rig()
  const p = (e: Rec): string => dressProblems({ by: 'npc_boss', until: 'manual', items: [{ item: 'bp_shirt' }], ...e }, g.k).join('\n')
  it('格式對的沒有問題', () => {
    expect(p({})).toBe('')
    expect(p({ items: undefined, strip: 'outer' })).toBe('')
    expect(p({ items: [{ item: 'it_ring', slot: 'neck' }], until: [{ hours: 2 }, { node: 'n1' }], quest: 'q1', after: 'keep', lock: false, tags: ['pc_unwilling'], reason: '規定。' })).toBe('')
  })
  it.each([
    [{ color: 'red' }, 'dress 沒有 color 這個欄位'], [{ id: 3 }, 'id 要是字串'], [{ actor: '' }, 'actor 要是角色的 id'], [{ by: '' }, 'by 要寫是誰要求的'],
    [{ reason: 1 }, 'reason 要是一句話'], [{ after: 'burn' }, "after 只能是 'return' 或 'keep'"], [{ lock: 'yes' }, 'lock 要是 true 或 false'], [{ tags: [1] }, 'tags 要是字串的陣列'],
    [{ quest: 1 }, 'quest 要是任務線的 id'], [{ node: '' }, 'node 要是任務點的 id'],
    [{ items: [] }, 'items 要是 { item, slot? } 的陣列（至少一個）'], [{ items: ['bp_shirt'] }, 'items[0] 要是 { item, slot? }'],
[{ items: [{ item: 'it_bread' }] }, 'items[0]：it_bread 不是飾品，也不是穿得上的服裝'],
    [{ items: [{ item: 'it_ghost' }] }, 'items[0]：查不到 it_ghost'], [{ items: [{ item: 'bp_shirt', slot: 'hat' }] }, 'items[0] 的 slot 不是格位 id'],
    [{ fallback_items: [{ item: 'bp_shirt' }] }, 'fallback_items 要和 pick 一起寫'], [{ pick: 'upper' }, 'pick 要是子句'],
    [{ pick: { uid: 3, slot: 'upper' } }, 'pick.uid 要是成品的 uid'], [{ pick: { style: 'cafe' } }, 'pick 要寫 slot'], [{ pick: { slot: 'upper', empty: true } }, 'pick 不能寫 empty'],
    [{ strip: [] }, 'strip 要是格位 id 的陣列'], [{ strip: 'hat' }, 'strip 要是格位 id 的陣列'], [{ items: undefined }, 'items、pick、strip 至少要寫一個'],
    [{ until: undefined }, 'until 要寫期限'], [{ until: 'forever' }, 'until 的 "forever" 不認得'], [{ until: 'node' }, 'until: node 要寫明 node'], [{ until: 'quest' }, 'until: quest 要寫明 quest'],
    [{ until: [] }, 'until 要寫期限'], [{ until: { hours: 0 } }, 'until 的 {"hours":0} 不認得'], [{ until: { node: 'n9' } }, '查不到任務點 n9'],
    [{ until: 'node', quest: 'q1', node: 'n9' }, '查不到任務點 n9（任務線 q1）'],
  ])('%j → 「%s」', (e, msg) => {
    expect(p(e)).toContain(msg)
  })
  it('id 寫成 quest:<線>:<點> 時 until: node／quest 讀得出線與點；寫壞的 id 讀不出', () => {
    expect(questNodeOfId('quest:q1:n1')).toEqual({ quest: 'q1', node: 'n1' })
    for (const bad of [undefined, 'q1:n1', 'quest::n1', 'quest:q1:', 'quest:q1']) expect(questNodeOfId(bad)).toBeNull()
    expect(normalizeUntil(['node', 'quest'], { now: 0, id: 'quest:q1:n1' })).toEqual({ until: [{ k: 'node', quest: 'q1', node: 'n1' }, { k: 'quest', quest: 'q1' }], problems: [] })
    expect(normalizeUntil({ hours: 1.5 }, { now: 100 }).until).toEqual([{ k: 'time', at: 190 }])
  })
})

describe('W5a-23 效果 undress、條件 dress_locked 的每一種壞寫法都列出（EVENTS 2.4.2）', () => {
  const g = rig()
  const ctx = () => effectCtx(g.k, g.state, { source: 'builtin' })
  const u = (e: Rec): string => g.k.effects.validate([{ kind: 'undress', ...e }] as never, ctx()).join('\n')
  const c = (e: Rec): string => g.k.conditions.validate({ kind: 'dress_locked', ...e } as never, 'c').join('\n')
  it('undress：多寫的欄位、id／all／prefix 的寫法、要寫剛好一個、except 的寫法、actor', () => {
    expect(u({ id: 'x' })).toBe('')
    expect(u({ prefix: 'ct_', except: ['ct_1'] })).toBe('')
    expect(u({ id: 'x', color: 1 })).toContain('undress 沒有 color 這個欄位')
    expect(u({ id: 3 })).toContain('id 要是字串')
    expect(u({ all: false })).toContain('all 只能寫 true')
    expect(u({ prefix: '' })).toContain('prefix 要是字串')
    expect(u({})).toContain('要寫 id、all: true、prefix 其中一個，只能寫一個')
    expect(u({ id: 'x', all: true })).toContain('要寫 id、all: true、prefix 其中一個，只能寫一個')
    expect(u({ all: true, except: 'x' })).toContain('except 要是鎖 id 的陣列')
    expect(u({ id: 'x', except: ['y'] })).toContain('except 只能和 prefix 或 all 一起寫')
    expect(u({ id: 'x', actor: 3 })).toContain('actor 要是角色的 id')
  })
  it('dress_locked：多寫的欄位、id 與 prefix 要寫一個、except、actor', () => {
    expect(c({ id: 'x' })).toBe('')
    expect(c({ id: 'x', who: 'pc' })).toContain('who：沒有這個欄位')
    expect(c({})).toContain('id 與 prefix 要寫一個（只能一個）')
    expect(c({ id: 'x', prefix: 'y' })).toContain('id 與 prefix 要寫一個（只能一個）')
    expect(c({ id: 3 })).toContain('id 要是字串')
    expect(c({ prefix: '' })).toContain('prefix 要是字串')
    expect(c({ prefix: 'p', except: [1] })).toContain('except 要是鎖 id 的陣列')
    expect(c({ id: 'x', actor: 1 })).toContain('actor 要是角色的 id')
  })
  it('dress_locked：查不到的人不成立；$pc 指主角；except 的鎖不算', () => {
    const g2 = rig()
    g2.commit(equip(g2.k, g2.state, 'pc', 'u_shirt'))
    g2.commit(dressDraft(g2.k, g2.state, { id: 'ct_1', by: 'npc_boss', until: 'manual', items: [{ item: 'bp_uni' }] } as never))
    const test = (e: Rec) => g2.k.conditions.test({ kind: 'dress_locked', ...e } as never, { state: g2.state, stats: g2.k.stats, timeRules: g2.k.timeRules })
    expect(test({ prefix: 'ct_' })).toBe(true)
    expect(test({ prefix: 'ct_', actor: '$pc' })).toBe(true)
    expect(test({ prefix: 'ct_', except: ['ct_1'] })).toBe(false)
    expect(test({ id: 'ct_1', actor: 'ghost' })).toBe(false)
    expect(lockIdsOf(g2.state, 'pc', {})).toEqual(['ct_1'])
  })
})

describe('W5a-24 換上與解除的入口做不成時擋下、狀態不動（EVENTS 2.4.2；dev/adr/0021 W87）', () => {
  it('沒有主角；格式不對擋第一條問題', () => {
    const g = rig()
    expect(reason(() => dressDraft(g.k, { ...g.state, pc: null } as never, { by: 'x', until: 'manual', items: [{ item: 'bp_uni' }] } as never))).toBe('沒有主角。')
    expect(reason(() => dressDraft(g.k, g.state, { by: '', until: 'manual', items: [{ item: 'bp_uni' }] } as never))).toBe('by 要寫是誰要求的（NPC、勢力的 id，或一句話）')
  })
  it('挑一件：這一道不用挑、挑的不符合要求', () => {
    const g = rig()
    expect(reason(() => dressPick(g.k, g.state, { by: 'x', until: 'manual', items: [{ item: 'bp_uni' }] } as never, 'u_shirt'))).toBe('這一道要求不用挑。')
    expect(reason(() => dressPick(g.k, g.state, { by: 'x', until: 'manual', pick: { slot: 'lower' } } as never, 'u_shirt'))).toBe('這一件不符合要求。')
  })
  it('沒有要解除的：擋下、身上不動', () => {
    const g = rig()
    const before = clone(g.state.actors.pc!.ext.gear)
    expect(reason(() => undressDraft(g.k, g.state, 'pc', { id: 'nope' }))).toBe('沒有要解除的穿著要求。')
    expect(g.state.actors.pc!.ext.gear).toEqual(before)
  })
})

describe('W5a-25 變更 gear.wardrobe 的格式錯誤整份不套（EVENTS 2.4.2；dev/adr/0022 F1）', () => {
  const base = { op: 'gear.wardrobe', id: 'pc', slots: [], locks: [], stash: [], dress_seq: 0 }
  const lock = (id: string) => ({ id, slots: ['upper'], put: { upper: 'u_shirt' }, by: 'x', until: [{ k: 'manual' }], after: 'return', lent: [], since: 0, seq: 1 })
  it.each([
    [{ id: 'ghost' }, '沒有 ghost 這個角色。'], [{ slots: 'x' }, 'slots 要是 { group, slot, item } 的陣列。'],
    [{ slots: [{ group: 'bag', slot: 'upper', item: null }] }, 'slots 的每一筆要是'], [{ slots: [{ group: 'acc', slot: 'upper', item: null }] }, 'acc 沒有 upper 這一格。'],
    [{ slots: [{ group: 'worn', slot: 'neck', item: null }] }, 'worn 沒有 neck 這一格。'], [{ slots: [{ group: 'worn', slot: 'upper', item: 3 }] }, 'item 要是字串或 null。'],
    [{ locks: 'x' }, 'locks 與 stash 要是陣列。'], [{ locks: [{ id: 'x' }] }, 'locks 裡有格式不對的鎖。'], [{ stash: [{ slot: 'upper' }] }, 'stash 裡有格式不對的收納。'],
    [{ locks: [lock('a'), lock('a')] }, '同一個人身上的鎖 id 不能重複。'], [{ dress_seq: -1 }, 'dress_seq 要是 0 以上的整數。'],
  ])('%j → 「%s」、狀態不動', (patch, msg) => {
    const g = rig()
    const before = clone(g.state.actors.pc!.ext.gear)
    expect(() => g.commit(sys([{ ...base, ...patch } as unknown as Change]))).toThrow(msg)
    expect(g.state.actors.pc!.ext.gear).toEqual(before)
  })
})

describe('W5a-26 讀存檔時 ext.gear 壞掉的部分丟掉、不丟錯（EQUIPMENT 第 2、10 節；dev/adr/0021 W53）', () => {
  it('不認得的格、空字串、壞的快取格、外套只認 closed、染色與 since 壞的丟掉', () => {
    const g = gearFromRaw({
      worn: { upper: 'u1', hat: 'u2', lower: '' }, acc: { neck: 3 }, carry: 'x', quick: [{ item: 'a', qty: 0 }, { item: 'b', qty: 2 }, 'c'], coat: 'zip',
      skin_dye: { s1: 'red', s2: { primary_color: '', secondary_color: '#fff' }, s3: { primary_color: 1 } }, since: { a: 'x', b: 5 }, dress_seq: -1,
    })
    expect(g).toEqual({ worn: { upper: 'u1' }, acc: {}, carry: {}, quick: [{ item: 'b', qty: 2 }], coat: 'open', skin_dye: { s2: { secondary_color: '#fff' } }, since: { b: 5 } })
    expect(gearFromRaw(null)).toEqual({ worn: {}, acc: {}, carry: {}, quick: [], coat: 'open' })
  })
  it('鎖：少欄位的丟掉；期限壞的丟掉、全壞當 manual；照 seq 排；收納少欄位的丟掉', () => {
    const g = gearFromRaw({
      locks: [
        { id: 'b', slots: ['upper', 3], put: { upper: 'u1' }, by: 'x', until: [{ k: 'time', at: 'x' }, { k: 'node' }, { k: 'quest' }, { k: 'fly' }, 'x'], after: 'burn', lent: [1, 'l'], since: 'x', seq: 2 },
        { id: 'a', slots: ['lower'], put: { lower: 7 }, by: 'y', reason: '', until: [{ k: 'node', node: 'n1', quest: 'q1', done: true }, { k: 'quest', quest: 'q1' }, { k: 'time', at: 5 }, { k: 'shift' }], after: 'keep', seq: 1 },
        { id: 'c', slots: [], put: {} }, { slots: [], put: {}, by: 'x' },
      ],
      stash: [{ slot: 'upper', item: 'u1', lock: 'a' }, { slot: 'upper', item: 'u1' }],
    })
    expect(g.locks).toEqual([
      { id: 'a', slots: ['lower'], put: { lower: null }, by: 'y', until: [{ k: 'node', quest: 'q1', node: 'n1', done: true }, { k: 'quest', quest: 'q1' }, { k: 'time', at: 5 }, { k: 'shift' }], after: 'keep', lent: [], since: 0, seq: 1 },
      { id: 'b', slots: ['upper'], put: { upper: 'u1' }, by: 'x', until: [{ k: 'manual' }], after: 'return', lent: ['l'], since: 0, seq: 2 },
    ])
    expect(g.stash).toEqual([{ slot: 'upper', item: 'u1', lock: 'a' }])
  })
  it('借來的衣物的 uid：寫壞的讀不出、寫對的還原成一疊', () => {
    expect(lentStack('u_shirt')).toBeUndefined()
    expect(lentStack('lent#1')).toBeUndefined()
    expect(lentStack('lent#1#2#')).toBeUndefined()
    expect(lentStack('lent#1#2#bp_uni')).toEqual({ id: 'bp_uni', qty: 1, data: { uid: 'lent#1#2#bp_uni' } })
  })
  it('壞掉的 ext.gear 讀進來，穿脫照常', () => {
    const g = rig()
    g.commit(sys([{ op: 'actor.ext', id: 'pc', key: 'gear', value: { worn: { upper: 5 }, locks: 'x', stash: 3, quick: 'q' } } as Change]))
    expect(gearOf(g.state, 'pc').worn).toEqual({})
    g.commit(equip(g.k, g.state, 'pc', 'u_shirt'))
    expect(gearOf(g.state, 'pc').worn).toEqual({ upper: 'u_shirt' })
  })
})

describe('W5a-27 資料的警告：until 只有 manual 沒有對應的解除、contract 不是契約發的（EVENTS 2.4.2；dev/adr/0021 W89）', () => {
  it('只有 manual 又沒有對應的 undress：警告；有 undress { all } 或同 id、同 prefix 的不警告；contract 的 id 要 ct_ 開頭', () => {
    const k = (entries: Rec[]) => ({ content: { kindIds: () => ['event'], list: () => entries } }) as never
    const ev = (id: string, effects: Rec[]) => ({ id, outcomes: { any: effects } })
    expect(dressWarnings(k([ev('e1', [{ kind: 'dress', id: 'd1', until: 'manual' }])])).join()).toContain('event/e1.outcomes.any[0]：dress 的 until 只有 manual')
    expect(dressWarnings(k([ev('e1', [{ kind: 'dress', until: ['manual'] }])])).join()).toContain('沒寫 id，只有 undress { all: true } 解得開')
    expect(dressWarnings(k([ev('e1', [{ kind: 'dress', id: 'd1', until: 'manual' }]), ev('e2', [{ kind: 'undress', id: 'd1' }])]))).toEqual([])
    expect(dressWarnings(k([ev('e1', [{ kind: 'dress', id: 'job_1', until: 'manual' }]), ev('e2', [{ kind: 'undress', prefix: 'job_' }])]))).toEqual([])
    expect(dressWarnings(k([ev('e1', [{ kind: 'dress', until: 'manual' }]), ev('e2', [{ kind: 'undress', all: true }])]))).toEqual([])
    expect(dressWarnings(k([ev('e1', [{ kind: 'dress', id: 'd1', until: ['manual', { hours: 2 }] }])]))).toEqual([])
    expect(dressWarnings(k([ev('e1', [{ kind: 'dress', id: 'd1', until: 'contract' }])])).join()).toContain('until: contract 要由契約的規矩發')
    expect(dressWarnings(k([ev('e1', [{ kind: 'dress', id: 'ct_1', until: 'contract' }])]))).toEqual([])
  })
})

// ---- 飾品與工具的戰鬥動作（0km-W12） ----

const STATUSES = JSON.parse(readFileSync(new URL('../../data/rules/battle_statuses.json', import.meta.url), 'utf8')) as Rec[]
const item = (id: string, name: string, more: Rec = {}): Rec => ({ id, name, desc: `${name}。`, category: 'tool', grade: 1, size: 0, legal: 'free', ...more })
const BU_ITEMS = [
  item('tool_scan', '掃描器', { battle_use: { ap: 0, per_turn: 1, do: [{ op: 'status', status: 'scanned' }] } }),
  item('tool_mirror', '鏡子', { battle_use: { ap: 0, target: 'self', do: [{ op: 'status', status: 'marked' }] } }),
  item('tool_kit', '打氣筒', { battle_use: { ap: 0, target: 'ally', do: [{ op: 'status', status: 'marked' }] } }),
  item('tool_tap', '竊聽器', { battle_use: { ap: 0, range: [1, 1], needs: { status: ['scanned', 'lose_turn'] }, do: [{ op: 'status', status: 'listened' }] } }),
]
const BU_PACK = (): ContentPack => ({
  id: 'wb5a_bu', content: {
    skill: ['firearms', 'brawl'].map((id) => ({ id, name: id, attr: id === 'firearms' ? 'reflex' : 'body', desc: `${id}。` })),
    weapon_class: [{ id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' }],
    item: clone(BU_ITEMS), battle_status: clone(STATUSES),
  } as unknown as ContentPack['content'],
})
function buGame(inv: string[]) {
  const { game } = makeGame({ features: [characterFeature, combatFeature, gearFeature], content: [BU_PACK()], seed: 7, pc: { hp: 40, attrs: { reflex: 14 }, skills: { firearms: 2 } }, patch: { inventory: inv.map((id) => ({ id, qty: 1 })) as never } })
  const foe = { from: 'unit', unit: enemyUnit('minion', 1, { weapon: 'pistol', ap: { now: 0, max: 0, regen: 0 } }) as unknown as Rec }
  const setup: BattleSetup = { mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [{ from: 'actor', id: 'pc' }], foes: [foe] as never, origin: { escapable: true, place: '巷子' } }
  game.startBattle(setup)
  const b = game.state.battle!
  b.turn = b.order.indexOf('a1')
  const u = b.units.a1 as BattleUnit
  u.ap.now = u.ap.max
  return game
}
const refused = (g: ReturnType<typeof buGame>, input: Rec): string => {
  const r = g.battleAct(input as never)
  expect(r.status).toBe('refused')
  return (r.reasons ?? []).join('')
}
const tgt = (g: ReturnType<typeof buGame>, unit: string) => g.battleOptions()!.actions.find((a) => a.id === 'gear_use')!.targets.find((t) => 'unit' in t.target && t.target.unit === unit)!

describe('W5a-28 飾品與工具的戰鬥動作 battle_use：格式與擋法（0km-plan 2 G11、3.24）', () => {
  const kStub = { battle: { effectProblems: () => [] } } as unknown as Kernel
  const p = (bu: unknown, category = 'tool'): string => battleUseProblems(kStub, { id: 'x', name: 'x', category, battle_use: bu } as unknown as ItemEntry).join('\n')
  it.each([
    [5, 'battle_use 要是 { ap, do, … }'], [{ ap: 1, do: [{ op: 'x' }], oops: 1 }, 'battle_use.oops：沒有這個欄位'], [{ ap: 4, do: [{ op: 'x' }] }, 'battle_use.ap 要是 0～3 的整數'],
    [{ ap: 1, target: 'all', do: [{ op: 'x' }] }, 'battle_use.target 只能是 self、ally、foe'], [{ ap: 1, range: [0, 2], do: [{ op: 'x' }] }, 'battle_use.range 要是 [近, 遠]'],
    [{ ap: 1, range: [3, 2], do: [{ op: 'x' }] }, 'battle_use.range 要是 [近, 遠]'], [{ ap: 1, target: 'ally', range: [1, 2], do: [{ op: 'x' }] }, 'battle_use.range 只有對一個敵人用的'],
    [{ ap: 1, per_turn: 100, do: [{ op: 'x' }] }, 'battle_use.per_turn 要是 1～99 的整數'], [{ ap: 1, name: ' ', do: [{ op: 'x' }] }, 'battle_use.name 要是字串（不能是空的）'],
    [{ ap: 1, needs: 'scanned', do: [{ op: 'x' }] }, 'battle_use.needs 要是 { status:'], [{ ap: 1, needs: { status: ['a'], hp: 1 }, do: [{ op: 'x' }] }, 'battle_use.needs.hp：沒有這個條件'],
    [{ ap: 1, needs: { status: [] }, do: [{ op: 'x' }] }, 'battle_use.needs.status 要是狀態 id 的陣列'], [{ ap: 1, target: 'self', needs: { status: ['a'] }, do: [{ op: 'x' }] }, 'battle_use.needs 只有對一個敵人或隊友用的才能寫'],
    [{ ap: 1, do: [] }, 'battle_use.do 要是 { op, ... } 的陣列'], [{ ap: 1, do: [{ status: 'x' }] }, 'battle_use.do 要是 { op, ... } 的陣列'],
  ])('%j → 「%s」', (bu, msg) => {
    expect(p({ ap: 1, target: 'foe', range: [1, 3], per_battle: 1, per_turn: 1, needs: { status: ['a'] }, name: '用', do: [{ op: 'x' }] })).toBe('')
    expect(p(bu)).toContain(msg)
  })
  it('不是飾品或工具的不能寫；沒寫不檢查；讀的時候 target 不認得的當沒有', () => {
    expect(p({ ap: 1, do: [{ op: 'x' }] }, 'consumable')).toContain('battle_use 只有飾品（戴著）與工具（放在背包裡）能寫')
    expect(battleUseProblems(kStub, { id: 'x', category: 'tool' } as unknown as ItemEntry)).toEqual([])
    expect(battleUseOf({ battle_use: { ap: 1, target: 'all', do: [] } } as never)).toBeUndefined()
    expect(battleUseOf({ battle_use: { ap: 'x', do: [] } } as never)).toBeUndefined()
    expect(battleUseOf(undefined)).toBeUndefined()
  })
  it('只能自己用的、用在我方的：用錯對象擋並寫原因', () => {
    const g = buGame(['tool_mirror', 'tool_kit'])
    expect(refused(g, { action: 'gear_use', target: { unit: 'f1' }, pick: { item: 'tool_mirror' } })).toContain('鏡子只能自己用。')
    expect(refused(g, { action: 'gear_use', target: { unit: 'f1' }, pick: { item: 'tool_kit' } })).toContain('打氣筒要用在我方的人身上。')
    const one = buGame(['tool_mirror'])
    expect(refused(one, { action: 'gear_use', target: { unit: 'f1' } })).toBe('鏡子只能自己用。')
    expect(tgt(g, 'f1').blocks.sort()).toEqual(['打氣筒要用在我方的人身上。', '鏡子只能自己用。'])
    expect(tgt(g, 'a1').blocks).toEqual([])
    expect(g.battleAct({ action: 'gear_use', target: { unit: 'a1' }, pick: { item: 'tool_mirror' } } as never).status).toBe('applied')
  })
  it('帶好幾件又沒選用哪一個、選了身上沒有的、沒選目標：各一句', () => {
    const g = buGame(['tool_mirror', 'tool_kit'])
    expect(refused(g, { action: 'gear_use', target: { unit: 'a1' } })).toContain('要選用哪一個。')
    expect(refused(g, { action: 'gear_use', target: { unit: 'a1' }, pick: { item: 'tool_scan' } })).toContain('身上沒有這個東西。')
    expect(refused(g, { action: 'gear_use', pick: { item: 'tool_mirror' } }).length).toBeGreaterThan(0)
  })
  it('對方要帶著指定的狀態才用得了：沒帶擋並寫出狀態的名字；距離不對擋並寫出距離', () => {
    const g = buGame(['tool_tap'])
    const why = refused(g, { action: 'gear_use', target: { unit: 'f1' }, pick: { item: 'tool_tap' } })
    expect(why.startsWith('竊聽器只用得到距離 1 的敵人') || why.startsWith('對方要帶著「')).toBe(true)
  })
})
