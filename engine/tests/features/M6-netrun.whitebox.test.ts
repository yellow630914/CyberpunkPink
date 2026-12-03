// 白箱測試（M6 收尾・丙）：features/netrun 的 M6 新增部分——沉溺區（sink.ts）、義體對追蹤度的修正（tracemod.ts）、事件要這一趟做的事（asked.ts）。
// 規格：CYBERSPACE 8.1 節「壓力條的種類」「沉溺條怎麼漲」、8.6 節（拔線）、8.9 節；DATA 第 10 節（區的規則表的壓力欄位）；dev/adr/0021 第十節、W56～W58；
// dev/work/M6-data-seams.md 第 4 項（net_logout／net_descend）；dev/work/M4-core-gaps.md 第 4 項（netrun.trace_mod）。
// 補的是覆蓋率報告上沒走到的分支：沒有人回答／回答形狀不對的掛點、規則表沒寫的選填欄位、等級超出 dc 表、戰鬥結束的人篩選、asked 的錯誤路徑。
// 內容是測試自帶的最小假資料（照 M6-netrun-sink.test.ts 的寫法）；不讀 engine/data。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, GameState, Origin } from '../../src'
import { ActionBlocked, meterOf } from '../../src'
import { characterFeature } from '../../src/features/character'
import { enemiesFeature } from '../../src/features/enemies'
import { exploreFeature } from '../../src/features/explore'
import {
  ACT_NET, NET_DESCEND_EFFECT, NET_LOGOUT_EFFECT, askBlock, askedDraft, layerAmount, lockChecks, netrunFeature, readRun, regionOf, sinkGain, sinkRuleOf, unplugDc, unplugPlan,
} from '../../src/features/netrun'
import type { NetRegion, NetRun, SinkRule } from '../../src/features/netrun'
import { traceDelta } from '../../src/features/netrun/common'
import { battleEnd, sinkRunOf } from '../../src/features/netrun/sink'
import { traceMod } from '../../src/features/netrun/tracemod'
import { TEST_ACTIVITY, TEST_NET_COMBAT, makeActor, makeGame, netWeapon } from '../../src/testkit'

type Rec = Record<string, unknown>

// ---- 假資料 ----

const SKILLS = ['firearms', 'composure', 'interface', 'stealth'].map((id) => ({ id, name: id, attr: id === 'composure' ? 'resolve' : id === 'stealth' || id === 'firearms' ? 'reflex' : 'intellect', desc: `${id}。` }))
const lace = (id: string): Rec => ({
  id, name: `測試${id}`, desc: '測試用的網內敵人。', faction: 'f_a', rank: 'minion', grades: [1, 5], kind: 'lace', color: 'pink',
  position: { prefer: [2, 3], cover_use: 0.5 }, ai: { prefer: 'overloaded', focus: 1, flee_below: 0 },
})
const BASE = {
  size: [9, 7], carve: [16, 22], sight: 2, cover: 'medium', dc: [10, 13, 16, 19, 22],
  layer: { foe: [0, 0], patrol: [0, 0], archive: [0, 0], trap: [0, 0], rest: [1, 1], safe: [1, 1], control: [0, 0], person: [0, 0] },
}
const DEEP = { ...BASE, id: 'deep', name: '深海', map_kind: 'deep', pressure: 'sink', sink: { enter: 0, layer: 0, battle: 0, pleasure_mult: 1, hit_cap: 6, unplug: { base: 10, div: 10, cap: 25, fail: 1 } } }
const WRECK = { ...BASE, id: 'wreck', name: '沉船帶', map_kind: 'wreck', pressure: 'trace', pursuit: false, unplug_trace: [{ max: 40 }, { max: 99, dc: 16, load: 10 }, { max: 100, blocked: true }] }

const PACK = {
  id: 'netrun_wb',
  content: {
    skill: SKILLS,
    battle_status: (['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: '被干擾。', until: 'own_turn_end', turns: 1, kind: 'debuff' })),
    faction: [{ id: 'f_a', name: '甲公司', short: '甲', class: 'corp' }],
    net_region: [DEEP, WRECK],
    enemy: [lace('en_a')],
  },
} as unknown as ContentPack

const STATS: Feature = {
  id: 'netrun_wb_stats',
  install(k) {
    k.stats.defineStat({ id: 'deck_grade', owner: 'netrun_wb_stats', name: '甲板', base: (state, actor) => (state.actors[actor]?.ext.testdeck ? 1 : 0) })
  },
}
const COMBAT: Feature = {
  id: 'netrun_wb_combat',
  install(k) {
    k.battle.loadout('netrun_wb_combat', (_s, _a, mode) => (mode === 'net' ? { weapons: [netWeapon(40, 14)] } : undefined))
  },
}
/** 報告之前擋下（或丟出別的錯）的替身：state.ext.wb_before 是 'block' 丟 ActionBlocked、'boom' 丟一般的錯。 */
const BEFORE: Feature = {
  id: 'netrun_wb_before',
  install(k) {
    k.hooks.on('report.before', 'netrun_wb_before', ({ state, draft }) => {
      if (draft.action !== 'netrun.descend') return
      if (state.ext.wb_before === 'block') throw new ActionBlocked('這一層的帳還沒結清。')
      if (state.ext.wb_before === 'boom') throw new Error('壞掉了')
    })
  },
}

const FEATURES = [characterFeature, enemiesFeature, exploreFeature, netrunFeature, TEST_NET_COMBAT, STATS, COMBAT, TEST_ACTIVITY, BEFORE]
const ORIGIN: Origin = { by: 'core' }
type G = ReturnType<typeof makeGame>['game']

function setup(): G {
  const pc = { attrs: { intellect: 14, resolve: 14, reflex: 14 }, skills: { interface: 3 }, ext: { testdeck: 1, paths: [{ path: 'netrunner', tier: 1 }] } }
  return makeGame({ seed: 5, features: FEATURES, content: [PACK], pc: pc as never, actors: [makeActor({ id: 'c1', name: '同伴1', role: 'companion', ext: { testdeck: 1 } })] }).game
}
const open = (g: G, region: string, more: Rec = {}): void => void g.launch(ACT_NET, { region, grade: 1, faction: 'f_a', seed: 3, encounter: [], traced: true, ...more }, ORIGIN)
const commit = (g: G, changes: Change[]): void => void g.commit({ kind: 'system', action: 'netrun.test', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
/** 換掉這一趟（唯讀的一份狀態；askBlock、askedDraft 都從 state 讀這一趟）。 */
const withRun = (state: GameState, patch: Partial<NetRun>, ext: Rec = {}): GameState => ({ ...state, ext: { ...state.ext, ...ext, netrun: { ...readRun(state)!, ...patch } } })

const RULE: SinkRule = { enter: 2, layer: 3, battle: 1, pleasure_mult: 1, hit_cap: 6, unplug: { base: 12, div: 8, cap: 25, fail: 2 } }

// ===================================================================================================================
// tracemod.ts：義體對追蹤度的修正（掛點 netrun.trace_mod）
// ===================================================================================================================

describe('traceMod（M4-core-gaps 第 4 項；CYBERSPACE 8.1 節的追蹤度）：掛點的回答怎麼加乘', () => {
  const fake = (answers: unknown[]) => ({ hooks: { run: () => answers.map((result) => ({ owner: 'x', result })) } }) as never
  const state = {} as GameState

  it('沒有人回答：start 是 0、rise 是 amount 本身', () => {
    expect(traceMod(fake([]), state, ['pc'], undefined, 'start', 10)).toBe(0)
    expect(traceMod(fake([]), state, ['pc'], 'f_a', 'rise', 7)).toBe(7)
  })

  it('回答不是物件（undefined、數字、字串）：略過，不當成 0 也不丟錯', () => {
    expect(traceMod(fake([undefined, 5, 'x', null]), state, ['pc'], undefined, 'rise', 7)).toBe(7)
    expect(traceMod(fake([undefined, { add: 3 }]), state, ['pc'], undefined, 'start', 0)).toBe(3)
  })

  it('add 不是有限的數字（NaN、Infinity、字串）略過；mult 只在 rise 生效，start 的 mult 不算', () => {
    expect(traceMod(fake([{ add: Number.NaN }, { add: Infinity }, { add: '2' }, { add: 1 }]), state, ['pc'], undefined, 'rise', 4)).toBe(5)
    expect(traceMod(fake([{ add: 2, mult: 3 }]), state, ['pc'], undefined, 'start', 0)).toBe(2)
    expect(traceMod(fake([{ mult: 2 }, { mult: Number.NaN }, { mult: 1.5 }]), state, ['pc'], undefined, 'rise', 5)).toBe(15)
  })

  it('start 回傳加總（捨去，可以是負的）；rise 是 (amount + add) × mult 捨去、最少 0', () => {
    expect(traceMod(fake([{ add: -2.5 }]), state, ['pc'], undefined, 'start', 0)).toBe(-3)
    expect(traceMod(fake([{ add: -20 }]), state, ['pc'], undefined, 'rise', 5)).toBe(0)
    expect(traceMod(fake([{ mult: 0 }]), state, ['pc'], undefined, 'rise', 5)).toBe(0)
    expect(traceMod(fake([{ add: 1, mult: 0.5 }]), state, ['pc'], undefined, 'rise', 4)).toBe(2)
  })

  it('掛點收到的 payload：faction 沒有時不帶這個鍵、party 是複本', () => {
    const seen: Rec[] = []
    const party = ['pc', 'c1']
    const k = { hooks: { run: (_n: string, p: Rec) => (seen.push(p), []) } } as never
    traceMod(k, state, party, undefined, 'start', 0)
    traceMod(k, state, party, 'f_a', 'rise', 3)
    expect('faction' in seen[0]!).toBe(false)
    expect(seen[1]).toMatchObject({ faction: 'f_a', when: 'rise', amount: 3 })
    expect(seen[0]!.party).toEqual(party)
    expect(seen[0]!.party).not.toBe(party)
  })

  it('traceDelta：連動 trace_half 只讓上升減半（進位），減少與 0 不動', () => {
    const run = (half: boolean) => ({ setup: { fx: half ? { trace_half: true } : {} } }) as unknown as NetRun
    expect(traceDelta(run(true), 5)).toBe(3)
    expect(traceDelta(run(true), -6)).toBe(-6)
    expect(traceDelta(run(true), 0)).toBe(0)
    expect(traceDelta(run(false), 5)).toBe(5)
  })
})

// ===================================================================================================================
// sink.ts：沉溺區的數字
// ===================================================================================================================

describe('sink.ts 的小函式（CYBERSPACE 8.1「沉溺條怎麼漲」；DATA 第 10 節 sink 欄位）', () => {
  it('sinkRunOf：這一趟還沒有帳（舊存檔、剛開始）是空的一份；回傳的是複本', () => {
    expect(sinkRunOf({})).toEqual({ steps: 0, locked: {}, failed: [] })
    const mine = { steps: 3, locked: { s1: ['pc'] }, failed: ['s0'] }
    const out = sinkRunOf({ sink: mine })
    out.locked.s2 = ['c1']
    out.failed.push('s9')
    expect(mine).toEqual({ steps: 3, locked: { s1: ['pc'] }, failed: ['s0'] })
  })

  it('layerAmount：寫了 deep_from 卻沒寫 layer_deep，深的層照 layer；沒寫 deep_from 一律 layer', () => {
    expect(layerAmount({ ...RULE, deep_from: 2 }, 3)).toBe(3)
    expect(layerAmount({ ...RULE, deep_from: 2, layer_deep: 5 }, 1)).toBe(3)
    expect(layerAmount({ ...RULE, deep_from: 2, layer_deep: 5 }, 2)).toBe(5)
    expect(layerAmount(RULE, 9)).toBe(3)
  })

  it('unplugDc：負的沉溺當 0、捨去、最高 cap', () => {
    expect(unplugDc(RULE, -40)).toBe(12)
    expect(unplugDc(RULE, 15)).toBe(13)
    expect(unplugDc(RULE, 1000)).toBe(25)
  })

  it('sinkRuleOf：pressure 是 sink 但沒有 sink 欄位（舊資料）當不是沉溺區', () => {
    expect(sinkRuleOf({ pressure: 'sink' } as never)).toBeNull()
    expect(sinkRuleOf({ pressure: 'trace', sink: RULE } as never)).toBeNull()
  })

  it('gain：每一項各自夾在 hit_cap；小數捨去；0、負數、NaN、沒有人都沒有變更也沒有句子', () => {
    const g = setup()
    expect(sinkGain(g.k, g.state, RULE, ['pc'], 10, '進到第二層')).toMatchObject({ amount: 6, line: '沉溺 +6（進到第二層）。' })
    expect(sinkGain(g.k, g.state, RULE, ['pc'], 2.9, 'x').amount).toBe(2)
    for (const n of [0, -3, Number.NaN, 0.4]) expect(sinkGain(g.k, g.state, RULE, ['pc'], n, 'x')).toEqual({ changes: [], line: '', amount: 0 })
    expect(sinkGain(g.k, g.state, RULE, [], 3, 'x')).toEqual({ changes: [], line: '', amount: 0 })
  })

  it('battleEnd：只算我方、角色還在、留在場上或倒下（down、burnout、subdued）的人；逃走、拔線離開、敵方、沒有角色的不算；同一個人兩個單位只算一次', () => {
    const g = setup()
    const units = {
      u1: { side: 'ally', actor: 'pc' },
      u2: { side: 'ally', actor: 'c1', out: 'fled' },
      u3: { side: 'enemy', actor: 'c1' },
      u4: { side: 'ally', actor: 'ghost' },
      u5: { side: 'ally' },
      u6: { side: 'ally', actor: 'pc', out: 'down' },
    }
    const r = battleEnd(g.k, g.state, RULE, units)
    expect(r.amount).toBe(1)
    const ids = r.changes.filter((c) => c.op === 'actor.track').map((c) => (c as Rec).id)
    expect(ids).toEqual(['pc'])
    expect(battleEnd(g.k, g.state, { ...RULE, battle: 0 }, units).changes).toEqual([])
  })

  it('lockChecks：沒有 lock 回空的；沉溺加上這一份剛給的還不到 at 的人不擲；等級超出 dc 表退回第一格（dc: grade）', () => {
    const g = setup()
    commit(g, [{ op: 'actor.track', id: 'pc', track: 'sink', delta: 78 }])
    const region = { dc: [11] } as unknown as NetRegion
    const run = { id: 'r1', grade: 4 } as NetRun
    expect(lockChecks(g.k, g.state, run, region, RULE, 's1', ['pc'], 0)).toEqual({ changes: [], beats: [], lines: [], locked: [] })
    const rule: SinkRule = { ...RULE, lock: { at: 80, basic: 'composure', dc: 'grade' } }
    // 78 + 0 不到 80：沒有人擲
    expect(lockChecks(g.k, g.state, run, region, rule, 's1', ['pc', 'c1'], 0).beats).toEqual([])
    // 78 + 2 到了：只有主角擲；dc 表只有一格，等級 4 退回 11
    const r = lockChecks(g.k, g.state, run, region, rule, 's1', ['pc', 'c1', 'nobody'], 2)
    expect(r.beats).toHaveLength(1)
    expect(r.changes).toEqual([{ op: 'rng', advance: 1 }])
    expect(JSON.stringify(r.beats[0])).toContain('11')
    // dc 表是空的：退回 10
    const r10 = lockChecks(g.k, g.state, run, { dc: [] } as unknown as NetRegion, rule, 's1', ['pc'], 2)
    expect(JSON.stringify(r10.beats[0])).toContain('10')
  })
})

// ===================================================================================================================
// asked.ts：事件要這一趟拔線登出、往下一層
// ===================================================================================================================

describe('asked.ts（M6-data-seams 第 4 項：net_logout、net_descend）的錯誤與退路', () => {
  it('askBlock：戰鬥中兩個都擋（「正在戰鬥」）；已經記著要拔線時，往下一層擋（「已經要拔線了」），拔線本身照拔線的規則看', () => {
    const g = setup()
    open(g, 'deep', { layers: ['guest', 'staff'] })
    const fighting = { ...g.state, battle: {} } as GameState
    expect(askBlock(g.k, fighting, 'logout')).toBe('正在戰鬥')
    expect(askBlock(g.k, fighting, 'descend')).toBe('正在戰鬥')
    const asked = withRun(g.state, { asked: 'logout' } as never)
    expect(askBlock(g.k, asked, 'descend')).toBe('已經要拔線了')
    expect(askBlock(g.k, asked, 'logout')).toBeNull()
  })

  it('askBlock（logout）：拔線被擋時給拔線的原因、拿掉句尾的句號（沉溺區這一層拔線失敗過）', () => {
    const g = setup()
    open(g, 'deep')
    const run = readRun(g.state)!
    const failed = withRun(g.state, { sink: { steps: 0, locked: {}, failed: [run.layers[run.layer]!] } })
    const plan = unplugPlan(g.k, failed, readRun(failed)!)
    expect(plan.kind).toBe('blocked')
    const why = askBlock(g.k, failed, 'logout')!
    expect(why).toBe('這一層拔線失敗過了，不能再拔：只能走到安全點')
    expect(why.endsWith('。')).toBe(false)
  })

  it('askBlock（logout）：追蹤度區的拔線表寫 blocked（沉船帶 100）也擋', () => {
    const g = setup()
    open(g, 'wreck', { trace: 40 })
    commit(g, [{ op: 'meter', kind: 'trace', key: readRun(g.state)!.map, set: 100 }])
    expect(meterOf(g.k, g.state, 'trace', readRun(g.state)!.map)).toBe(100)
    expect(askBlock(g.k, g.state, 'logout')).toBe('追蹤度 100：訊號斷了，不能拔線，只能走到安全點')
  })

  it('同一批兩個都寫、往下一層寫在前面：拔線那一筆蓋掉，這一趟記的是 logout（登出優先，順序不影響）', () => {
    const g = setup()
    open(g, 'deep', { layers: ['guest', 'staff'] })
    const res = g.k.effects.resolve([{ kind: NET_DESCEND_EFFECT }, { kind: NET_LOGOUT_EFFECT }], { state: g.state, actor: 'pc', grade: 1, source: 'builtin', content: g.k.content } as never)
    expect(res.errors).toEqual([])
    const last = res.changes.filter((c) => c.op === 'ext' && (c as Rec).key === 'netrun').at(-1) as Rec
    expect((last.value as Rec).asked).toBe('logout')
  })

  it('askedDraft（logout）：效果記下之後拔線才被擋（例：同一份報告後面的效果讓這一層拔線失敗）→ 一份 netrun.asked、結果寫「沒有拔線：…」，寫回的這一趟拿掉 asked', () => {
    const g = setup()
    open(g, 'deep')
    const run = readRun(g.state)!
    const view = withRun(g.state, { asked: 'logout', sink: { steps: 0, locked: {}, failed: [run.layers[run.layer]!] } } as never)
    const d = askedDraft(g.k, view, readRun(view)!)
    expect(d.action).toBe('netrun.asked')
    expect(d.outcome).toMatchObject({ result: 'blocked' })
    expect(d.outcome.summary).toMatch(/^沒有拔線：/)
    const back = d.changes.find((c) => c.op === 'ext' && (c as Rec).key === 'netrun') as Rec
    expect((back.value as Rec).asked).toBeUndefined()
  })

  it('askedDraft（descend）：最後一層（效果之後層數變了）→「沒有往下一層：這已經是最後一層了…」', () => {
    const g = setup()
    open(g, 'deep')
    const view = withRun(g.state, { asked: 'descend' } as never)
    const d = askedDraft(g.k, view, readRun(view)!)
    expect(d.action).toBe('netrun.asked')
    expect(d.outcome.summary).toBe('沒有往下一層：這已經是最後一層了，沒有下一層。')
  })

  it('askedDraft（descend）：別的功能在 report.before 擋下（ActionBlocked）→ 不下去、結果寫它的原因；丟的不是 ActionBlocked 照原樣往外丟', () => {
    const g = setup()
    open(g, 'deep', { layers: ['guest', 'staff'] })
    const blocked = withRun(g.state, { asked: 'descend' } as never, { wb_before: 'block' })
    const d = askedDraft(g.k, blocked, readRun(blocked)!)
    expect(d.action).toBe('netrun.asked')
    expect(d.outcome.summary).toBe('沒有往下一層：這一層的帳還沒結清。')
    const ok = withRun(g.state, { asked: 'descend' } as never)
    expect(askedDraft(g.k, ok, readRun(ok)!).action).toBe('netrun.descend')
    const boom = withRun(g.state, { asked: 'descend' } as never, { wb_before: 'boom' })
    expect(() => askedDraft(g.k, boom, readRun(boom)!)).toThrow('壞掉了')
  })

  it('regionOf 讀得到兩筆假資料（前提）', () => {
    const g = setup()
    expect('region' in regionOf(g.k, 'deep')).toBe(true)
    expect('region' in regionOf(g.k, 'wreck')).toBe(true)
  })
})
