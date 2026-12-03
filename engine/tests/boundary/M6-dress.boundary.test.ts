// M6 收尾邊界（cpp-tester-boundary）：穿著的鎖、疊鎖與期限（EVENTS 2.4.2；dev/adr/0021 W53、W88、W89；不變式 1099～1105）。
// 假資料與 rig 抄自 tests/features/M6-dress.test.ts（測試檔之間不互相 import）。
//
// | # | 數值或條件 | 範圍 | 出處 | 測的點 |
// |---|---|---|---|---|
// | D1 | until.hours | 到時間那一刻到期（≥ 期限） | EVENTS 2.4.2；不變式 1102 | 2 小時：119、120、121 分；1 分鐘（1/60 小時）；0、負的、NaN 擋下 |
// | D2 | 疊鎖 | 同一格最新的管；任意順序解掉之後回到原本的 | 不變式 1101 | 性質：1～4 道鎖（上身、連身、空的）任意順序 undress |
// | D3 | 收納 | 原本穿的只收一次、收納的東西還在背包、借來的不進背包 | 不變式 1099、1100 | 性質的每一步 |
// | D4 | 鎖住的格 | 不能脫、換、染 | 不變式 1100 | 性質的每一步：equip／unequip 擋下 |

import { describe, expect, it, vi } from 'vitest'
import fc from 'fast-check'
import type { Actor, Change, ContentPack, Feature, ItemStack, Report, ReportDraft } from '../../src'
import { ActionBlocked, effectCtx } from '../../src'
import { characterFeature } from '../../src/features/character'
import {
  equip, gearFeature, gearOf, locksOf, stashOf, unequip, wearingCondition,
} from '../../src/features/gear'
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

export const mei = (): Actor => makeActor({ id: 'mei', name: '美', role: 'companion', ext: { gear: { worn: { upper: 'u_mei' }, acc: {}, carry: {}, quick: [], coat: 'open' } } })
export const meiShirt = (): ItemStack => made('u_mei', 'bp_shirt')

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
export const setFlag = (g: G, key: string, on: boolean) => put(g, [{ op: 'ext', key, value: on } as unknown as Change], 'test.flag')
/** 假的任務拍子（quest-run 發的 tag 與 data）。 */
export const beat = (g: G, tag: 'quest.node' | 'quest.end', data: Rec) => g.commit(draft([], 'test.beat', { timeline: [{ layer: 'meat', text: '拍子', tag, data }] }))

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
export const holds = (g: G, clause: unknown, actor?: string): boolean => g.k.conditions.test(wearingCondition(clause), ctxOf(g, actor))
const worn = (g: G, actor = 'pc') => gearOf(g.state, actor).worn as Rec
export const acc = (g: G, actor = 'pc') => gearOf(g.state, actor).acc as Rec
const wear = (g: G, uid: string) => g.commit(equip(g.k, g.state, 'pc', uid))
const start = (g: G, uids: string[] = ['u_shirt', 'u_skirt']) => uids.forEach((u) => wear(g, u))
export const reasonOf = (fn: () => unknown): string => {
  try {
    fn()
  } catch (e) {
    return e instanceof ActionBlocked ? e.reason : (e as Error).message
  }
  throw new Error('應該被擋下，卻成立了')
}
const lentOf = (g: G, actor = 'pc') => (locksOf(g.state, actor).flatMap((l) => l.lent))


vi.setConfig({ testTimeout: 120_000 })

describe('邊界 D1：until.hours 的那一刻', () => {
  for (const [mins, left] of [[119, 1], [120, 0], [121, 0]] as const) {
    it(`2 小時：過 ${mins} 分 → ${left ? '還鎖著' : '到期'}`, () => {
      const g = rig()
      start(g)
      dress(g, { id: 'd1', items: [{ item: 'bp_uni' }], until: { hours: 2 } })
      wait(g, mins)
      expect(locksOf(g.state, 'pc')).toHaveLength(left)
    })
  }
  it('1 分鐘（hours: 1/60）：0 分還鎖、1 分到期', () => {
    const g = rig()
    start(g)
    const r = dress(g, { id: 'd1', items: [{ item: 'bp_uni' }], until: { hours: 1 / 60 } })
    expect(r.errors).toEqual([])
    expect(locksOf(g.state, 'pc')).toHaveLength(1)
    wait(g, 1)
    expect(locksOf(g.state, 'pc')).toEqual([])
  })
  it('hours 0、−1、NaN、字串：資料檢查擋下（整筆不換）', () => {
    for (const hours of [0, -1, Number.NaN, '2']) {
      const g = rig()
      start(g)
      const r = dress(g, { id: 'd1', items: [{ item: 'bp_uni' }], until: { hours } })
      expect(r.errors.length, String(hours)).toBeGreaterThan(0)
      expect(worn(g)).toEqual({ upper: 'u_shirt', lower: 'u_skirt' })
    }
  })
})

// 鎖的種類：上身換一件、連身（上下身）、上身鎖成空的
const KINDS: Rec[] = [{ items: [{ item: 'bp_top2' }] }, { items: [{ item: 'bp_uni' }] }, { items: [{ item: 'bp_top3' }] }, { strip: ['upper'] }]

describe('邊界 D2～D4：疊鎖的性質', () => {
  it('任意 1～4 道鎖（上身、連身、鎖成空的）、任意順序解掉：每一步收納的東西都還在背包、只收一次、借來的不在背包、鎖住的格脫不掉；全部解完回到原本的、沒有 locks／stash', () => {
    const inv0 = (g: G) => g.state.inventory.map((s) => `${s.id}:${s.qty}:${s.data?.uid ?? ''}`).sort()
    fc.assert(fc.property(
      fc.array(fc.integer({ min: 0, max: KINDS.length - 1 }), { minLength: 1, maxLength: 4 }).chain((ks) => fc.tuple(fc.constant(ks), fc.shuffledSubarray(ks.map((_, i) => i), { minLength: ks.length, maxLength: ks.length }))),
      ([kinds, order]) => {
        const g = rig()
        start(g)
        const base = inv0(g)
        kinds.forEach((k, i) => {
          const r = dress(g, { id: `L${i}`, ...KINDS[k] })
          expect(r.errors).toEqual([])
        })
        const check = () => {
          const stash = stashOf(g.state, 'pc')
          const uids = stash.map((e) => e.item)
          expect(new Set(uids).size).toBe(uids.length)
          for (const u of uids) expect(g.state.inventory.some((s) => s.data?.uid === u)).toBe(true)
          for (const l of lentOf(g)) expect(g.state.inventory.some((s) => s.data?.uid === l)).toBe(false)
          if (locksOf(g.state, 'pc').length > 0 && worn(g).upper !== undefined) {
            expect(() => g.commit(unequip(g.k, g.state, 'pc', 'upper' as never))).toThrow()
          }
        }
        check()
        for (const i of order) {
          const r = undress(g, { id: `L${i}` })
          expect(r.errors).toEqual([])
          check()
        }
        expect(worn(g)).toEqual({ upper: 'u_shirt', lower: 'u_skirt' })
        expect(gearOf(g.state, 'pc').locks).toBeUndefined()
        expect(gearOf(g.state, 'pc').stash).toBeUndefined()
        expect(inv0(g)).toEqual(base)
      },
    ), { numRuns: 60 })
  })
})

describe('邊界 D2（期限版）：疊鎖靠 hours 到期', () => {
  it('任意 1～4 道鎖、各自 1～4 小時、時間分任意幾段走：每一刻還鎖著的 ＝ 期限還沒到的那幾道；全部到期回到原本的', () => {
    fc.assert(fc.property(
      fc.array(fc.tuple(fc.integer({ min: 0, max: KINDS.length - 1 }), fc.integer({ min: 1, max: 4 })), { minLength: 1, maxLength: 4 }),
      fc.array(fc.integer({ min: 1, max: 150 }), { minLength: 1, maxLength: 6 }),
      (locks, steps) => {
        const g = rig()
        start(g)
        locks.forEach(([k, h], i) => expect(dress(g, { id: `H${i}`, ...KINDS[k], until: { hours: h } }).errors).toEqual([]))
        let t = 0
        for (const m of [...steps, 300]) {
          wait(g, m)
          t += m
          const want = locks.map(([, h], i) => [`H${i}`, h] as const).filter(([, h]) => h * 60 > t).map(([id]) => id)
          expect(locksOf(g.state, 'pc').map((l) => l.id), `t=${t}`).toEqual(want)
        }
        expect(worn(g)).toEqual({ upper: 'u_shirt', lower: 'u_skirt' })
        expect(gearOf(g.state, 'pc').locks).toBeUndefined()
      },
    ), { numRuns: 40 })
  })
})
