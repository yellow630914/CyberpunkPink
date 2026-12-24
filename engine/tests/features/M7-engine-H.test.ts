// dev/work/M7-engine-H.md（事件轉換要的引擎功能，接 M7-engine-G；2026-12-05）的驗收。不變式 2550～2563（2536～2549 已由同時進行的 M7-DD7 用掉）。
// 規格：dev/adr/0054；dev/work/DOC-EV2.md 第 4 節 BN1、BN2、BN10、BN13～BN17 與總指揮審定；dev/work/DOC-EV3.md 第 4 節 BO1、BO4、BO7、BO8、BO10 與審定；
//       dev/work/M7-engine-G.md GG-8；EVENTS 2.4、4.1、4.5 節；LEWD_SYSTEM 第 7 節。
// 跑法：npx vitest run tests/features/M7-engine-H.test.ts

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ContentPack, Feature, GameState, Kernel, ReportDraft } from '../../src'
import { ActionBlocked, ContentError, Rng, blankState, effectCtx, formatCtx, liveProblems, toMinutes } from '../../src'
import { allFeatures } from '../../src/features'
import { characterFeature } from '../../src/features/character'
import {
  adjustDraft, askOrderDraft, chooseDraft, contractBind, contractFeature, contractOf, contractSideOf, heldIn, holderWhere, negotiateBlock, negotiateDraft, npcFaction,
} from '../../src/features/contract'
import { CAST_TRIGGERS, addEventBodyCheck, chooseOption, directorFeature, eventRunFeature, openEventOf } from '../../src/features/director'
import { castProblems } from '../../src/features/director/cast'
import { bindCandidates, eligibleEvents, scopeOf } from '../../src/features/director/model'
import type { EventEntry } from '../../src/features/director/model'
import { tokenNames } from '../../src/features/director/tokens'
import { ON_WIN_KEY, winExtra } from '../../src/features/director/win'
import { stageWhere } from '../../src/features/commission/run'
import { lewdFeature } from '../../src/features/lewd'
import { runGrade } from '../../src/features/sites'
import { employerCast } from '../../src/features/work'
import { WORLD_POINTS, districtBind } from '../../src/features/world'
import { CORE_PACK } from '../../data'
import { PARAM_TABLES } from '../../data/schemas/params/index'
import EVENT_SCOPES from '../../data/rules/event_scopes.json'
import { PARAM_WORLD } from '../data/paramWorld'
import { makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>
const DAY = 1440
afterEach(() => { vi.restoreAllMocks() })

// =================================================================================================================================
// 共用：契約的最小世界（照 M4-contract.test.ts 的假貨）
// =================================================================================================================================

const BRIDGE = { sensitivity: 30, tolerance: 30, craving: 30, docility: 40 }
const A = 'npc_a'
const B = 'npc_b'
const WHITE_NPC = 'npc_white'
const EDEN: Rec = { kind: 'eden', name: '伊甸園', faction: 'eden' }
const WHITE: Rec = { kind: 'person', name: '白衣', npc: WHITE_NPC, place: { district: 'd_hive', block: 'b_street', facility: 'F1' } }
const npcActor = (id: string, name: string, over: Rec = {}) => makeActor({ id, name, role: 'npc', age: 26, ext: { bridge: { ...BRIDGE } }, ...over })

const CONTRACT_SCOPE = {
  id: 'contract', triggers: { order: 1, holder_order: 1, released: 1, daily: 1, overdue: 1, rule: 1, ask_order: 1, negotiate: 1 }, priority: 2, lost: 'defer',
  daily_roll: { eden: 0.4, gang: 0.3, corp: 0.25, person: [0.15, 0.45] }, satisfaction_mult: [[0, 1.5], [30, 1.0], [70, 0.6]], queue_max: 3,
}
const contractPack = (patch: (c: Record<string, Rec[]>) => void = () => {}): ContentPack => {
  const c: Record<string, Rec[]> = { faction: [{ id: 'eden', name: '伊甸園', short: '伊甸', class: 'corp' }, { id: 'f_white', name: '白衣會', short: '白衣', class: 'street' }] }
  patch(c)
  return { id: 'engine_h_contract', content: c as unknown as ContentPack['content'] }
}

/** 假的 cyber_lock、hostility、at_home（旗標 home）、wearing（旗標 dressed）、親密度量表、contract.npc_faction 的回答（npc_white 是 f_white）。 */
const fakes = (o: { npcFaction?: boolean } = {}): Feature[] => [
  {
    id: 't_fx',
    install(k) {
      k.effects.register<{ kind: string; on: boolean; hours?: number; why?: string }>({
        kind: 'cyber_lock', owner: 't_fx', ai: false, validate: (raw) => (typeof raw.on === 'boolean' ? [] : ['on 要是布林值']),
        toChanges: (e) => [{ op: 'flag', key: `locked:${e.hours}:${e.why}`, value: true }], describe: () => '鎖住了一件義體',
      })
      k.effects.register<{ kind: string; key: string; amount: number }>({
        kind: 'hostility', owner: 't_fx', ai: false, validate: (raw) => (typeof raw.key === 'string' && typeof raw.amount === 'number' ? [] : ['key、amount 要有']),
        toChanges: (e) => [{ op: 'flag', key: `hostility:${e.key}:${e.amount}`, value: true }], describe: () => '敵對值上升',
      })
      k.conditions.register({ kind: 'at_home', owner: 't_fx', validate: () => [], test: (_c, { state }) => state.flags.home === true })
      k.conditions.register({ kind: 'wearing', owner: 't_fx', validate: () => [], test: (_c, { state }) => state.flags.dressed === true })
      k.meters.define({ kind: 'affinity', owner: 't_fx', name: '親密度', min: -100, max: 100, start: 0, keyed: 'npc' })
    },
  },
  ...(o.npcFaction === false ? [] : [{
    id: 't_npcfac',
    install(k) {
      const onHook = k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (payload: never) => unknown) => void
      onHook('contract.npc_faction', 't_npcfac', (({ npc }: { npc: string }) => (npc === WHITE_NPC ? 'f_white' : undefined)) as never)
    },
  } satisfies Feature]),
]

interface Opts { pack?: ContentPack; director?: boolean; run?: boolean; npcFaction?: boolean; actors?: ReturnType<typeof npcActor>[] }
const make = (o: Opts = {}) => makeGame({
  features: [characterFeature, lewdFeature, ...(o.director ? [directorFeature] : []), ...(o.run ? [eventRunFeature] : []), contractFeature, ...fakes({ npcFaction: o.npcFaction })],
  content: [o.pack ?? contractPack((c) => { if (o.director) c.event_scope = [CONTRACT_SCOPE] })], seed: 7,
  pc: { hp: 40, skills: {}, ext: { bridge: { ...BRIDGE } } },
  actors: o.actors ?? [npcActor(A, '阿晴', { gender: 'female' }), npcActor(B, '小滿', { gender: 'male' }), npcActor(WHITE_NPC, '白衣', { gender: 'female' })],
  patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 20000, cash: 1000 }, location: { district: 'test', block: 'empty_room' } },
}).game
type G = ReturnType<typeof make>

const draft = (changes: ReportDraft['changes'], action = 'test.step'): ReportDraft => ({
  kind: 'action', action, location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
})
const advance = (g: G, minutes: number) => g.commit(draft([{ op: 'time', minutes }], 'test.wait'))
const toTime = (g: G, day: number, hour: number, minute = 0) => advance(g, (day - 1) * DAY + hour * 60 + minute - toMinutes(g.state.time))
const now = (g: G) => toMinutes(g.state.time)
const reports = (g: G, action: string) => g.state.reports.filter((r) => r.action === action)
const flag = (g: G, key: string, value = true) => g.commit(draft([{ op: 'flag', key, value }], 'test.flag'))
const fx = (g: G, effects: Rec[]) => {
  const ctx = effectCtx(g.k, g.state, { source: 'builtin', actor: 'pc' })
  const errors = g.k.effects.validate(effects as never, ctx)
  if (errors.length > 0) return { errors, changes: [] as ReportDraft['changes'], clamps: [] as any[], lines: [] as string[] }
  const res = g.k.effects.resolve(effects as never, ctx)
  if (res.errors.length === 0 && res.changes.length > 0) g.commit(draft(res.changes, 'test.effect'))
  return { errors: res.errors, changes: res.changes, clamps: res.clamps, lines: res.lines }
}
const sign = (g: G, e: Rec = {}) => fx(g, [{ kind: 'contract_sign', holder: WHITE, type: 'private', relation: 'formal', ...e }])
const order = (g: G, kind: string, e: Rec = {}) => fx(g, [{ kind: 'order', order_kind: kind, ...e }])
const hold = (g: G, npc: string) => fx(g, [{ kind: 'contract_hold', npc, type: 'private' }])
const mine = (g: G) => contractOf(g.state)!
const O = (n: number): string => `o${n + 1}`
const NAT10 = 0.45
const withDice = <T>(v: number, fn: () => T): T => {
  const spy = vi.spyOn(Rng.prototype, 'next')
  spy.mockReturnValue(v)
  try { return fn() } finally { spy.mockRestore() }
}
const reasonOf = (fn: () => unknown): string => {
  try { fn() } catch (e) { if (e instanceof ActionBlocked) return e.reason; throw e }
  throw new Error('應該被擋下，卻成立了')
}
const ev = (id: string, body: Rec): Rec => ({ id, scope: 'contract', triggers: ['daily'], blocking: false, text: '一句話。', effects: [], ...body })

// =================================================================================================================================
// BN10、BO4、BO10：格式檢查不看狀態；檢查函式丟錯只算那一筆
// =================================================================================================================================

describe('不變式 2550：格式檢查不看狀態（formatCtx、formatOnly、liveProblems）', () => {
  const world = () => makeGame({ features: allFeatures(), content: [CORE_PACK, PARAM_WORLD] } as never).game

  it('formatCtx：空白的狀態、builtin、formatOnly；liveProblems 在 formatOnly 下不跑狀態的檢查', () => {
    const g = world()
    const ctx = formatCtx(g.k)
    expect(ctx).toMatchObject({ actor: 'pc', grade: 1, source: 'builtin', formatOnly: true })
    expect(ctx.state.actors).toEqual(blankState(0).actors)
    let ran = 0
    expect(liveProblems(ctx, () => { ran++; return ['x'] })).toEqual([])
    expect(liveProblems({ formatOnly: false }, () => { ran++; return ['x'] })).toEqual(['x'])
    expect(ran).toBe(1)
  })

  it('每一張參數表的效果例子在 formatCtx（空白狀態）上都過得了，沒有例外（check-pack 的假狀態）', () => {
    const g = world()
    const ctx = formatCtx(g.k)
    const bad: string[] = []
    for (const t of PARAM_TABLES.filter((x) => x.of === 'effect')) for (const ex of t.examples ?? []) bad.push(...g.k.effects.validate([ex], ctx).map((m) => `${t.kind}：${m}`))
    expect(bad).toEqual([])
  })

  it('BN10、BO4、BO10 那幾種：scout_reveal、cyber_lock、start_commission（帶不帶 type）、gear_take、扣物品、away_trouble 在空白狀態上不丟錯、不報狀態的問題', () => {
    const g = world()
    const ctx = formatCtx(g.k)
    const list: Rec[] = [
      { kind: 'scout_reveal', count: 1 }, { kind: 'cyber_lock', slot: 'eye', on: true }, { kind: 'start_commission' }, { kind: 'start_commission', why: '他想再找你。' },
      { kind: 'gear_take', group: 'worn' }, { kind: 'item', id: 'it_medgel_1', qty: -1 }, { kind: 'away_trouble', who: 'npc_lian' },
    ]
    for (const e of list) expect(() => g.k.effects.validate([e], ctx), JSON.stringify(e)).not.toThrow()
    expect(list.flatMap((e) => g.k.effects.validate([e], ctx))).toEqual([])
    // 格式本身錯的照樣報（formatOnly 只跳過「現在的狀態」那一段）
    expect(g.k.effects.validate([{ kind: 'item', id: 'it_medgel_1', qty: 'x' }], ctx).length).toBeGreaterThan(0)
    expect(g.k.effects.validate([{ kind: 'item', id: 'it_nothing', qty: -1 }], ctx).join()).toMatch(/it_nothing/)
  })

  it('執行時（不是 formatOnly）狀態的檢查照舊：背包裡沒有就扣不了', () => {
    const g = world()
    const ctx = effectCtx(g.k, g.state, { source: 'builtin' })
    expect(g.k.effects.validate([{ kind: 'item', id: 'it_medgel_1', qty: -1 }], ctx).length).toBeGreaterThan(0)
  })
})

describe('不變式 2551：檢查函式丟錯只算那一筆；導演的載入檢查一件一件接住', () => {
  const boom: Feature = {
    id: 't_boom',
    install(k) {
      k.effects.register<{ kind: string }>({ kind: 'boom', owner: 't_boom', validate: () => { throw new Error('炸了') }, toChanges: () => [], describe: () => '' })
      addEventBodyCheck(k as Kernel, (_k, e, phase) => {
        if (phase === 'ready' && e.id === 'ev_crash') throw new Error('也炸了')
        return []
      })
    },
  }
  const scope = { id: 'street', triggers: { enter_block: 1 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }
  const notice = (id: string, effects: Rec[] = []) => ({ id, scope: 'street', triggers: ['enter_block'], blocking: false, text: '一句話。', effects })
  const make2 = (events: Rec[]) => makeGame({ features: [directorFeature, eventRunFeature, boom], content: [{ id: 'boom', content: { event_scope: [scope], event: events } as never }], seed: 1, pc: {} }).game

  it('效果的 validate 丟錯：變成一條「檢查函式出錯了」，不丟出去', () => {
    const g = make2([notice('ev_ok')])
    const out = g.k.effects.validate([{ kind: 'boom' }], formatCtx(g.k))
    expect(out).toHaveLength(1)
    expect(out[0]).toMatch(/boom 的檢查函式出錯了（炸了）；這是引擎的問題，不是內容寫錯/)
  })

  it('載入：用到丟錯的效果、或檢查時丟錯的那一件各報一條；別的事件不受影響', () => {
    let err: unknown
    try { make2([notice('ev_ok'), notice('ev_bad', [{ kind: 'boom' }]), notice('ev_crash')]) } catch (e) { err = e }
    expect(err).toBeInstanceOf(ContentError)
    const msg = String((err as Error).message)
    expect(msg).toMatch(/event\/ev_bad：.*boom 的檢查函式出錯了/)
    expect(msg).toMatch(/event\/ev_crash：檢查這一件時出錯了（也炸了）/)
    expect(msg).not.toMatch(/ev_ok/)
  })
})

// =================================================================================================================================
// BN1：委託 stage 的 where 帶 district、map
// =================================================================================================================================

describe('不變式 2552：委託 stage 的 where 帶 district、map；代號的名字照區與特殊地圖', () => {
  const run = (o: Rec = {}) => ({
    stage: 1, def: { kind: 'raid', target_faction: 'eden', district: 'd_hive', stages: [{ faces: { meat: { map: 'sm_dock' }, net: {} } }, { faces: { meat: {} } }], ...o },
  })

  it('stageWhere 多 district（委託的區）、map（這一段這一面的地圖）；沒有就不寫', () => {
    expect(stageWhere(run() as never, 'meat' as never)).toMatchObject({ kind: 'raid', face: 'meat', faction: 'eden', stage: 1, district: 'd_hive', map: 'sm_dock' })
    const w = stageWhere(run({ district: undefined }) as never, 'net' as never)
    expect(w).not.toHaveProperty('district')
    expect(w).not.toHaveProperty('map')
  })

  it('tokenNames：勢力用勢力的名字、角色用角色的名字、district 用區的名字、map 用特殊地圖的名字，其餘原樣', () => {
    const content = {
      hasKind: (kind: string) => ['faction', 'district', 'special_map'].includes(kind),
      get: (kind: string, id: string) => ({ faction: { eden: { id, name: '伊甸園' } }, district: { d_hive: { id, name: '蜂巢' } }, special_map: { sm_dock: { id, name: '舊碼頭' } } } as Rec)[kind]?.[id],
    }
    const state = { actors: { npc_a: { name: '阿晴' } } } as unknown as GameState
    expect(tokenNames({ content } as never, { faction: 'eden', a: 'npc_a', district: 'd_hive', map: 'sm_dock', block: 'b_x' }, state)).toEqual({ faction: '伊甸園', a: '阿晴', district: '蜂巢', map: '舊碼頭', block: 'b_x' })
  })
})

// =================================================================================================================================
// BN13：契約的觸發點帶持約人的勢力與那個人
// =================================================================================================================================

describe('不變式 2553：契約的觸發點帶 holder、relation、faction、npc；個人持約人的勢力問 contract.npc_faction', () => {
  it('勢力持約人：faction 是 holder.faction，沒有 npc', () => {
    const g = make()
    sign(g, { holder: EDEN })
    expect(holderWhere(g.k, g.state, mine(g))).toEqual({ holder: 'eden', relation: 'formal', faction: 'eden' })
  })

  it('個人持約人：npc 是他；faction 問 contract.npc_faction（沒有人答、內容也沒寫就不帶）', () => {
    const g = make()
    sign(g)
    expect(holderWhere(g.k, g.state, mine(g))).toEqual({ holder: 'person', relation: 'formal', faction: 'f_white', npc: WHITE_NPC })
    expect(npcFaction(g.k, g.state, A)).toBeUndefined()
    const h = make({ npcFaction: false })
    sign(h)
    expect(holderWhere(h.k, h.state, mine(h))).toEqual({ holder: 'person', relation: 'formal', npc: WHITE_NPC })
  })

  it('沒有人答時看內容 npc 那一筆的 faction', () => {
    const k = { hooks: { run: () => [] }, content: { hasKind: (x: string) => x === 'npc', get: (_k: string, id: string) => (id === 'npc_q' ? { id, faction: 'f_q' } : undefined) } }
    expect(npcFaction(k as never, {} as GameState, 'npc_q')).toBe('f_q')
    expect(npcFaction(k as never, {} as GameState, 'npc_none')).toBeUndefined()
  })
})

// =================================================================================================================================
// BN14、BO7：director.bind
// =================================================================================================================================

describe('不變式 2554：director.bind 的候選與底子；契約範圍的綁法', () => {
  const entry = (requires?: unknown) => ({ id: 'ev_x', scope: 'contract', triggers: ['daily'], ...(requires ? { requires } : {}) }) as unknown as EventEntry
  const hooksOf = (answers: unknown[]) => ({ hooks: { run: () => answers.map((result) => ({ owner: 't', result })) } })

  it('bindCandidates：陣列是候選（接起來）、一個物件是底子（疊在每一組底下）；疊法 底子 → 候選 → where', () => {
    const k = hooksOf([{ faction: 'f_district', block: 'b_x' }, [{ a: 'npc_1', faction: 'f_holder' }, { a: 'npc_2' }], [{ a: 'npc_3' }]])
    expect(bindCandidates(k as never, {} as GameState, 'street', 'enter_block', { district: 'd1', block: 'b_where' }, entry())).toEqual([
      { faction: 'f_holder', block: 'b_where', a: 'npc_1', district: 'd1' },
      { faction: 'f_district', block: 'b_where', a: 'npc_2', district: 'd1' },
      { faction: 'f_district', block: 'b_where', a: 'npc_3', district: 'd1' },
    ])
    expect(bindCandidates(hooksOf([{ faction: 'f_d' }]) as never, {} as GameState, 's', 'p', { faction: 'f_where' }, entry())).toEqual([{ faction: 'f_where' }])
    expect(bindCandidates(hooksOf([]) as never, {} as GameState, 's', 'p', undefined, entry())).toEqual([{}])
  })

  it('契約人那一方（order、overdue、rule、ask_order、negotiate，或 requires 寫 side: bound）：$a 是持約人、$faction 是他的勢力', () => {
    const g = make()
    sign(g)
    for (const point of ['order', 'overdue', 'rule', 'ask_order', 'negotiate']) {
      expect(contractBind(g.k, g.state, { scope: 'contract', point, event: entry() })).toEqual([{ a: WHITE_NPC, faction: 'f_white' }])
    }
    const e = make()
    sign(e, { holder: EDEN })
    expect(contractBind(e.k, e.state, { scope: 'contract', point: 'daily', event: entry() })).toEqual([{ faction: 'eden' }])
  })

  it('持約人那一方（holder_order、released 照 where.npc；requires 寫 side: holder 時每一個持有的人各一組，沒借出去的先）', () => {
    const g = make()
    hold(g, A)
    hold(g, B)
    expect(contractBind(g.k, g.state, { scope: 'contract', point: 'holder_order', where: { npc: B }, event: entry() })).toEqual([{ a: B }])
    const all = contractBind(g.k, g.state, { scope: 'contract', point: 'daily', event: entry({ kind: 'contract', side: 'holder' }) })!
    expect(all.map((t) => t.a).sort()).toEqual([A, B])
    expect(contractSideOf([{ kind: 'all', of: [{ kind: 'contract', side: 'holder' }] }])).toBe('holder')
    expect(contractSideOf({ kind: 'not', of: { kind: 'contract', side: 'holder' } })).toBeUndefined()
    // 沒有契約就不答
    expect(contractBind(make().k, make().state, { scope: 'contract', point: 'daily', event: entry() })).toBeUndefined()
  })

  it('eligibleEvents：requires 換過代號再驗，過得了的第一組就是這件事的代號（bound）', () => {
    const g = make({ director: true, pack: contractPack((c) => {
      c.event_scope = [CONTRACT_SCOPE]
      c.event = [ev('ev_met', { requires: [{ kind: 'contract', side: 'holder' }, { kind: 'flag', key: 'met_$a' }] })]
    }) })
    hold(g, A)
    hold(g, B)
    const bound = new Map<string, Record<string, string>>()
    const scope = scopeOf(g.k, 'contract')!
    expect(eligibleEvents(g.k, g.state, scope, 'daily', { bound }).map((e) => e.id)).toEqual([])
    flag(g, `met_${B}`)
    expect(eligibleEvents(g.k, g.state, scope, 'daily', { bound }).map((e) => e.id)).toEqual(['ev_met'])
    expect(bound.get('ev_met')).toEqual({ a: B })
  })
})

describe('不變式 2555：代號綁到的人當登場角色', () => {
  const pack = () => contractPack((c) => {
    c.event_scope = [CONTRACT_SCOPE]
    c.event = [
      { id: 'ev_plain', scope: 'contract', triggers: ['daily'], text: '有人來了。', options: [{ id: 'o1', text: '好。', outcomes: { any: [] } }] },
      { id: 'ev_gen_m', scope: 'contract', triggers: ['daily'], text: '有人來了。', cast: [{ role: 'a', gen: { gender: 'male' } }], options: [{ id: 'o1', text: '好。', outcomes: { any: [] } }] },
      { id: 'ev_npc', scope: 'contract', triggers: ['daily'], text: '有人來了。', cast: [{ role: 'a', npc: B }], options: [{ id: 'o1', text: '好。', outcomes: { any: [] } }] },
    ]
  })
  const open = (event: string, tokens: Record<string, string>) => {
    const g = make({ director: true, run: true, pack: pack() })
    g.launch('event', { event, tokens }, { by: 'test', ref: 'x' })
    return openEventOf(g.state)!
  }

  it('cast 沒寫 $a：代號 a 是在場的角色就當成登場角色；查不到的人不算', () => {
    expect(open('ev_plain', { a: A }).cast.a).toBe(A)
    expect(open('ev_plain', { a: 'npc_ghost' }).cast.a).toBeUndefined()
  })

  it('cast 寫 gen：性別對得上才用綁到的人；寫 npc 的不換（照 director.cast，這裡沒有人答就是臨時角色）', () => {
    expect(open('ev_gen_m', { a: B }).cast.a).toBe(B)
    expect(open('ev_gen_m', { a: A }).cast.a).not.toBe(A)
    expect(open('ev_npc', { a: A }).cast.a).not.toBe(A)
  })
})

// =================================================================================================================================
// BN15：改契約本身的三個效果
// =================================================================================================================================

describe('不變式 2556：contract_term', () => {
  it('add 沒寫 rule 是宵禁 22 點；已經有宵禁就不加（落空、寫原因）', () => {
    const g = make()
    sign(g)
    expect(fx(g, [{ kind: 'contract_term', op: 'add' }]).errors).toEqual([])
    expect(mine(g).rules).toEqual([{ kind: 'curfew', value: 22 }])
    const again = fx(g, [{ kind: 'contract_term', op: 'add' }])
    expect(again.changes).toEqual([])
    expect(JSON.stringify(again.clamps)).toMatch(/已經有宵禁/)
  })

  it('add 寫 rule；remove 寫 kind（＋value）拿掉第一條對得上的，沒寫 rule 拿掉最後一條；dress 只收 wearing', () => {
    const g = make()
    sign(g)
    fx(g, [{ kind: 'contract_term', op: 'add', rule: { kind: 'zone', value: 'd_banned' } }])
    fx(g, [{ kind: 'contract_term', op: 'add', rule: { kind: 'curfew', value: 23 } }])
    expect(mine(g).rules).toEqual([{ kind: 'zone', value: 'd_banned' }, { kind: 'curfew', value: 23 }])
    fx(g, [{ kind: 'contract_term', op: 'remove', rule: { kind: 'zone' } }])
    expect(mine(g).rules).toEqual([{ kind: 'curfew', value: 23 }])
    fx(g, [{ kind: 'contract_term', op: 'remove' }])
    expect(mine(g).rules).toEqual([])
    expect(fx(g, [{ kind: 'contract_term', op: 'add', rule: { kind: 'dress', value: '制服', dress: { items: [] } } }]).errors.join()).toMatch(/rule\.dress/)
    expect(fx(g, [{ kind: 'contract_term', op: 'flip' }]).errors.join()).toMatch(/op 只能是/)
  })

  it('npc：改主角持有的那個人的契約', () => {
    const g = make()
    hold(g, A)
    fx(g, [{ kind: 'contract_term', op: 'add', npc: A, rule: { kind: 'curfew', value: 21 } }])
    expect(heldIn(g.state, A)!.rules).toEqual([{ kind: 'curfew', value: 21 }])
    expect(fx(g, [{ kind: 'contract_term', op: 'add', npc: B }]).changes).toEqual([])
  })
})

describe('不變式 2557：order_state', () => {
  it('forced、delay（預設 24 小時）、now（期限最多再 2 小時）、cancel（state done、outcome cancelled）', () => {
    const g = make()
    sign(g)
    order(g, 'errand', { hours: 10 })
    const before = mine(g).queue[0]!.deadline
    fx(g, [{ kind: 'order_state', to: 'delay' }])
    expect(mine(g).queue[0]!.deadline).toBe(before + 24 * 60)
    fx(g, [{ kind: 'order_state', to: 'delay', hours: 2 }])
    expect(mine(g).queue[0]!.deadline).toBe(before + 26 * 60)
    fx(g, [{ kind: 'order_state', to: 'now' }])
    expect(mine(g).queue[0]!.state).toBe('doing')
    expect(mine(g).queue[0]!.deadline).toBe(now(g) + 120)
    fx(g, [{ kind: 'order_state', to: 'forced' }])
    expect(mine(g).queue[0]!.state).toBe('forced')
    fx(g, [{ kind: 'order_state', to: 'cancel' }])
    expect(mine(g).queue[0]).toMatchObject({ state: 'done', closed: now(g), outcome: { result: 'cancelled' } })
    expect(fx(g, [{ kind: 'order_state', to: 'cancel' }]).changes).toEqual([])
  })

  it('格式：hours 只給 delay；npc 只收 cancel、不和 order 一起寫', () => {
    const g = make()
    expect(fx(g, [{ kind: 'order_state', to: 'forced', hours: 3 }]).errors.join()).toMatch(/hours 只有 to: delay/)
    expect(fx(g, [{ kind: 'order_state', to: 'now', npc: A }]).errors.join()).toMatch(/只收 to: cancel/)
    expect(fx(g, [{ kind: 'order_state', to: 'cancel', npc: A, order: 'o2' }]).errors.join()).toMatch(/不寫 order/)
  })

  it('npc 的 cancel 清掉他的工作安排；沒有安排就落空', () => {
    const g = make()
    hold(g, A)
    expect(fx(g, [{ kind: 'order_state', to: 'cancel', npc: A }]).changes).toEqual([])
    g.commit(adjustDraft(g.k, g.state, { npc: A, patch: { job: '洗碗' } }))
    expect((heldIn(g.state, A) as Rec).job).toBe('洗碗')
    fx(g, [{ kind: 'order_state', to: 'cancel', npc: A }])
    expect((heldIn(g.state, A) as Rec).job).toBeUndefined()
  })
})

describe('不變式 2558：contract_relation', () => {
  it('up：formal → partner → lover，戀人之後落空；直接寫關係也可以', () => {
    const g = make()
    sign(g)
    fx(g, [{ kind: 'contract_relation', to: 'up' }])
    expect(mine(g).relation).toBe('partner')
    fx(g, [{ kind: 'contract_relation', to: 'up' }])
    expect(mine(g).relation).toBe('lover')
    expect(fx(g, [{ kind: 'contract_relation', to: 'up' }]).changes).toEqual([])
    fx(g, [{ kind: 'contract_relation', to: 'play' }])
    expect(mine(g).relation).toBe('play')
    expect(fx(g, [{ kind: 'contract_relation', to: 'boss' }]).errors.join()).toMatch(/to 只能是/)
  })

  it('npc：持有的那個人照 relationBlock（親密度不夠就落空）', () => {
    const g = make()
    hold(g, A)
    expect(fx(g, [{ kind: 'contract_relation', to: 'lover', npc: A }]).changes).toEqual([])
    g.commit(draft([{ op: 'meter', kind: 'affinity', key: A, set: 80 }], 'test.aff'))
    fx(g, [{ kind: 'contract_relation', to: 'lover', npc: A }])
    expect(heldIn(g.state, A)!.relation).toBe('lover')
  })
})

// =================================================================================================================================
// BN16：引擎套處置、發觸發點；事件只接敘事與選項
// =================================================================================================================================

describe('不變式 2559：契約的觸發點 overdue、rule、ask_order、negotiate', () => {
  const lockOnly = () => contractPack((c) => { c.contract_rule = [{ id: 'default', overdue: { lock: { weight: 1 }, load: { weight: 0 }, expose: { weight: 0 } } }] })

  it('event_scopes.json 的 contract 範圍收這四個觸發點', () => {
    const s = (EVENT_SCOPES as Rec[]).find((x) => x.id === 'contract')!
    for (const p of ['overdue', 'rule', 'ask_order', 'negotiate']) expect(s.triggers[p], p).toBe(1)
  })

  it('逾期：處置由引擎套完，報告帶 overdue { penalty, order, holder, relation, faction, npc? }；作廢的 penalty 是 lapsed', () => {
    const g = make({ pack: lockOnly() })
    sign(g, { holder: EDEN })
    order(g, 'errand', { hours: 1 })
    g.commit(withDice(NAT10, () => chooseDraft(g.k, g.state, { order: O(1), how: 'resist' })))
    advance(g, 120)
    const rep = reports(g, 'contract.overdue')[0]!
    expect(rep.triggers).toEqual([{ point: 'overdue', where: { penalty: 'lock', order: 'errand', holder: 'eden', relation: 'formal', faction: 'eden' } }])
    expect(g.state.flags['locked:24:contract']).toBe(true)
    const h = make({ pack: lockOnly() })
    sign(h)
    order(h, 'work', { hours: 1 })
    advance(h, 120)
    expect(reports(h, 'contract.overdue')[0]!.triggers![0]!.where).toMatchObject({ penalty: 'lapsed', order: 'work', npc: WHITE_NPC })
  })

  it('宵禁：前一小時不在住處發 contract.warn（rule { rule: curfew, at: warn }，不扣滿意）；過了提醒的那一小時才補到的不發；05:00 違規帶 at: broken', () => {
    const g = make()
    sign(g, { rules: [{ kind: 'curfew', value: 22 }] })
    toTime(g, 3, 21, 30)
    const warn = reports(g, 'contract.warn')
    expect(warn).toHaveLength(1)
    expect(warn[0]!.outcome.result).toBe('curfew')
    expect(warn[0]!.triggers![0]).toMatchObject({ point: 'rule', where: { rule: 'curfew', at: 'warn', holder: 'person', npc: WHITE_NPC } })
    expect(warn[0]!.changes).toEqual([])
    toTime(g, 4, 6)
    expect(reports(g, 'contract.rule')[0]!.triggers![0]).toMatchObject({ point: 'rule', where: { rule: 'curfew', at: 'broken' } })
    // 一口氣跳過 21:00 到 23:00：已經過了提醒的時間，不補
    toTime(g, 4, 20)
    toTime(g, 4, 23)
    expect(reports(g, 'contract.warn')).toHaveLength(1)
    // 在家不提醒
    flag(g, 'home')
    toTime(g, 5, 21, 10)
    expect(reports(g, 'contract.warn')).toHaveLength(1)
  })

  it('穿著：每天 08:00 要求的服裝不合發 contract.warn（rule { rule: dress, at: warn }）；合了不發', () => {
    const g = make()
    sign(g, { rules: [{ kind: 'dress', value: '制服', wearing: { slot: 'body', tag: 'uniform' } }] })
    toTime(g, 4, 9)
    const warn = reports(g, 'contract.warn').filter((r) => r.outcome.result === 'dress')
    expect(warn).toHaveLength(1)
    expect(warn[0]!.triggers![0]).toMatchObject({ point: 'rule', where: { rule: 'dress', at: 'warn' } })
    flag(g, 'dressed')
    toTime(g, 5, 9)
    expect(reports(g, 'contract.warn').filter((r) => r.outcome.result === 'dress')).toHaveLength(1)
  })

  it('主動要指令帶 ask_order { order, …持約人 }；談判帶 negotiate { …持約人 }，同一份契約 7 天一次', () => {
    const g = make()
    sign(g, { holder: EDEN })
    const asked = askOrderDraft(g.k, g.state, { kind: 'errand' })
    expect(asked.triggers).toEqual([{ point: 'ask_order', where: { order: 'errand', holder: 'eden', relation: 'formal', faction: 'eden' } }])
    const talk = negotiateDraft(g.k, g.state)
    expect(talk.action).toBe('contract.negotiate')
    expect(talk.triggers).toEqual([{ point: 'negotiate', where: { holder: 'eden', relation: 'formal', faction: 'eden' } }])
    g.commit(talk)
    expect(reasonOf(() => negotiateDraft(g.k, g.state))).toMatch(/再等 7 天/)
    advance(g, 7 * DAY)
    expect(negotiateBlock(g.k, g.state)).toBeNull()
    expect(negotiateBlock(make().k, make().state)).not.toBeNull()
  })
})

// =================================================================================================================================
// GG-8、BO7、BO8、BO1
// =================================================================================================================================

describe('不變式 2560：要地與任務區域回答 director.grade', () => {
  const content = {
    hasKind: (kind: string) => kind === 'site' || kind === 'area',
    get: (kind: string, id: string) => ({ site: { st_x: { id, grade: 4 }, st_bad: { id, grade: 9 } }, area: { ar_x: { id, grade: 2 } } } as Rec)[kind]?.[id],
  }
  const st = (run: Rec | null, at: string) => ({ ext: run ? { sites: { run: { entry: 'e', floor: 'f', since: 0, ...run } } } : {}, maps: { at: { map: at } } }) as unknown as GameState

  it('這一趟開著、人站在它的地圖上回那一處的 grade；不在那張圖上、等級不在 1～5 不回', () => {
    expect(runGrade({ content } as never, st({ kind: 'site', id: 'st_x', map: 'm1' }, 'm1'))).toEqual({ grade: 4 })
    expect(runGrade({ content } as never, st({ kind: 'area', id: 'ar_x', map: 'm2' }, 'm2'))).toEqual({ grade: 2 })
    expect(runGrade({ content } as never, st({ kind: 'site', id: 'st_x', map: 'm1' }, 'm9'))).toBeUndefined()
    expect(runGrade({ content } as never, st({ kind: 'site', id: 'st_bad', map: 'm1' }, 'm1'))).toBeUndefined()
    expect(runGrade({ content } as never, st(null, 'm1'))).toBeUndefined()
  })
})

describe('不變式 2561：街頭事件的 $faction 預設是那一區的主要勢力（world 答 director.bind 的底子）', () => {
  const content = { get: (_kind: string, id: string) => ({ d1: { id, factions: ['f_main', 'f_other'] }, d2: { id } } as Rec)[id] }

  it('world 自己的觸發點、where 帶 district、那一區寫了 factions：回 { faction: 第一個 }；其餘不回', () => {
    expect(WORLD_POINTS).toEqual(['enter_block', 'enter_bridge', 'walk', 'enter_facility'])
    for (const p of WORLD_POINTS) expect(districtBind({ content } as never, p, { district: 'd1', block: 'b1' })).toEqual({ faction: 'f_main' })
    expect(districtBind({ content } as never, 'transit_stop', { district: 'd1' })).toBeUndefined()
    expect(districtBind({ content } as never, 'enter_block', { district: 'd2' })).toBeUndefined()
    expect(districtBind({ content } as never, 'enter_block', {})).toBeUndefined()
  })
})

describe('不變式 2562：戰鬥指示的 on_win（打贏了才給）', () => {
  const scope = { id: 'street', triggers: { enter_block: 1 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }
  const fightEvent = (onWin: unknown) => ({
    id: 'ev_fight', scope: 'street', triggers: ['enter_block'], text: '有人擋路。', cast: [{ role: 'a', gen: {} }],
    options: [{ id: 'o1', text: '打。', outcomes: { any: [{ kind: 'fight', foes: [{ from: 'enemy_pick', faction: '$faction' }], on_win: onWin }] } }],
  })
  const make3 = (onWin: unknown) => makeGame({
    features: [directorFeature, eventRunFeature], content: [{ id: 'win', content: { event_scope: [scope], event: [fightEvent(onWin)] } as never }],
    seed: 7, pc: {}, actors: [makeActor({ id: 'npc_x', name: '小叉', role: 'npc' })], patch: { time: { day: 3, hour: 10, minute: 0 } },
  }).game

  it('格式：要是效果的陣列（至少一筆）；不收指示；每一筆照效果驗', () => {
    expect(() => make3({})).toThrow(/on_win：要是效果/)
    expect(() => make3([])).toThrow(/on_win：要是效果/)
    expect(() => make3([{ kind: 'chain', event: 'ev_x' }])).toThrow(/on_win\[0\]：on_win 只能寫效果/)
    expect(() => make3([{ kind: 'cred' }])).toThrow(ContentError)
    expect(() => make3([{ kind: 'flag', key: 'won', value: true }])).not.toThrow()
  })

  it('選的那一刻換代號（換不到的那一筆略過），帶在戰鬥的 origin.ext.on_win', () => {
    const g = make3([{ kind: 'flag', key: 'beat_$a', value: true }, { kind: 'flag', key: 'beat_$nobody', value: true }, { kind: 'cred', amount: 5 }])
    g.launch('event', { event: 'ev_fight', tokens: { a: 'npc_x', faction: 'f_x' } }, { by: 'test', ref: 'x' })
    const d = chooseOption(g.k, g.state, 'o1')
    const battle = d.launch!.find((l) => l.kind === 'battle')!
    const ext = (battle.setup as Rec).origin.ext
    expect(ext.event).toBe('ev_fight')
    expect(ext[ON_WIN_KEY]).toEqual([{ kind: 'flag', key: 'beat_npc_x', value: true }, { kind: 'cred', amount: 5 }])
    expect((battle.setup as Rec).foes[0].faction).toBe('f_x')
  })

  it('winExtra：win 才結算（變更與句子）；輸、逃、不是事件開的、沒有 on_win 都不給；做不成的那一筆略過、寫一行', () => {
    const g = make3([{ kind: 'flag', key: 'won', value: true }])
    const ext = { event: 'ev_fight', [ON_WIN_KEY]: [{ kind: 'flag', key: 'beat', value: true }, { kind: 'cred', amount: 5 }] }
    const won = winExtra(g.k, g.state, ext, 'win')!
    expect(won.changes).toEqual(expect.arrayContaining([expect.objectContaining({ op: 'flag', key: 'beat', value: true })]))
    for (const outcome of ['lose', 'fled', 'surrender', 'jack_out']) expect(winExtra(g.k, g.state, ext, outcome)).toBeUndefined()
    expect(winExtra(g.k, g.state, { [ON_WIN_KEY]: ext[ON_WIN_KEY] }, 'win')).toBeUndefined()
    expect(winExtra(g.k, g.state, { event: 'ev_fight' }, 'win')).toBeUndefined()
    const partly = winExtra(g.k, g.state, { event: 'ev_fight', [ON_WIN_KEY]: [{ kind: 'flag', key: 'beat', value: true }, { kind: 'nothing_here' }] }, 'win')!
    expect(partly.changes).toEqual([expect.objectContaining({ op: 'flag', key: 'beat' })])
    expect(partly.lines.join()).toMatch(/nothing_here 沒給成/)
  })
})

describe('不變式 2563：登場角色 { trigger: employer } 是那份工作的雇主（work 答 director.cast）', () => {
  const content = { get: (_kind: string, id: string) => ({ j_bar: { id, employer: 'npc_boss' }, j_free: { id } } as Rec)[id] }
  const state = { actors: { npc_boss: { id: 'npc_boss' } } } as unknown as GameState

  it('CAST_TRIGGERS 有 employer；cast 的格式收它', () => {
    expect(CAST_TRIGGERS).toContain('employer')
    expect(castProblems([{ role: 'a', trigger: 'employer' }])).toEqual([])
  })

  it('employerCast：where.job 的 employer 在狀態裡才答；別的 trigger、沒有 job、工作沒寫雇主、雇主不在都不答', () => {
    // 沒有人登記 meet（npcs 沒裝）：不帶認識的變更（fix-long T5）
    const effects = { has: () => false }
    expect(employerCast({ content, effects } as never, state, { trigger: 'employer' }, { job: 'j_bar' })).toEqual({ actor: 'npc_boss' })
    expect(employerCast({ content } as never, state, { trigger: 'with' }, { job: 'j_bar' })).toBeUndefined()
    expect(employerCast({ content } as never, state, { trigger: 'employer' }, undefined)).toBeUndefined()
    expect(employerCast({ content } as never, state, { trigger: 'employer' }, { job: 'j_free' })).toBeUndefined()
    expect(employerCast({ content } as never, { actors: {} } as unknown as GameState, { trigger: 'employer' }, { job: 'j_bar' })).toBeUndefined()
  })
})
