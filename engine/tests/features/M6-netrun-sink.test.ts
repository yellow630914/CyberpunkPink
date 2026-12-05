// 驗收測試：dev/work/M6-netrun-sink.md（cpp-feature）。features/netrun 認第三種壓力條 sink（沉溺：每個人自己一條）、沉船帶的 pursuit: false、拔線表。
// 規格：DATA 第 10 節「區的規則表的壓力欄位」；CYBERSPACE 8.1 節「壓力條」「壓力條的種類」「沉溺條怎麼漲」、8.5 節（追蹤度與拔線的表）、8.6 節（拔線、倒下）、8.9 節「沉溺怎麼漲」；
// CORE_RULES 4.3 節；dev/adr/0021 第十節、W56～W58。
// 內容是測試自帶的最小假資料：兩筆沉溺區（深海的數字、永晝園的數字）、一筆沒有人在追的追蹤度區（沉船帶的拔線表）、一筆一般的追蹤度區；不讀 engine/data。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, Origin } from '../../src'
import { ActionBlocked, SINK_RESIST, effectCtx, gridHere, meterOf, spendExplore } from '../../src'
import { characterFeature } from '../../src/features/character'
import { enemiesFeature } from '../../src/features/enemies'
import { exploreFeature } from '../../src/features/explore'
import {
  ACT_NET, descend, freeUses, gateDc, logout, netExt, netrunFeature, netrunView, readRun, regionOf, regionProblems, sinkGain, sinkRuleOf, unplugDc, unplugPlan, useNode, layerAmount,
} from '../../src/features/netrun'
import { TEST_ACTIVITY, TEST_NET_COMBAT, makeActor, makeGame, netWeapon, playOut } from '../../src/testkit'

type Rec = Record<string, unknown>

// ===================================================================================================================
// 假資料
// ===================================================================================================================

const SKILLS = ['firearms', 'composure', 'interface', 'stealth'].map((id) => ({ id, name: id, attr: id === 'composure' ? 'resolve' : id === 'stealth' || id === 'firearms' ? 'reflex' : 'intellect', desc: `${id}。` }))
const lace = (id: string, rank: string, color: string): Rec => ({
  id, name: `測試${id}`, desc: '測試用的網內敵人。', faction: 'f_a', rank, grades: [1, 5], kind: 'lace', color,
  position: { prefer: [2, 3], cover_use: 0.5 }, ai: { prefer: 'overloaded', focus: 1, flee_below: 0 },
})

const BASE = {
  size: [9, 7], carve: [16, 22], sight: 2, cover: 'medium', dc: [10, 13, 16, 19, 22],
  layer: { foe: [1, 1], patrol: [0, 0], archive: [0, 0], trap: [0, 0], rest: [1, 1], safe: [1, 1], control: [0, 0], person: [0, 0] },
}
/** 深海的數字（DATA 第 10 節）：進區、進層、探索回合都不加；沒有 step。 */
const DEEP = {
  ...BASE, id: 'deep', name: '深海', map_kind: 'deep', pressure: 'sink',
  sink: { enter: 0, layer: 0, battle: 0, pleasure_mult: 1, hit_cap: 6, unplug: { base: 10, div: 10, cap: 25, fail: 1 } },
}
/** 永晝園的數字（DATA 第 10 節）。 */
const EVER = {
  ...BASE, id: 'ever', name: '永晝園', map_kind: 'evergleam', pressure: 'sink',
  sink: {
    enter: 2, layer: 3, layer_deep: 4, deep_from: 3, step: { every: 4, add: 1 }, battle: 1, pleasure_mult: 1.5, hit_cap: 6,
    unplug: { base: 12, div: 8, cap: 25, fail: 2 }, lock: { at: 80, basic: 'composure', dc: 'grade' },
  },
}
/** 只量進區與進層的永晝園（沒有 step、沒有 lock）：換層要走過去，走路不該混進探索回合的 +1。 */
const LAYERS = { ...EVER, id: 'evl', name: '永晝園（只算層）', sink: { enter: 2, layer: 3, layer_deep: 4, deep_from: 3, battle: 1, pleasure_mult: 1, hit_cap: 6, unplug: { base: 12, div: 8, cap: 25, fail: 2 } } }
/** 沉船帶：追蹤度照漲、沒有人在追；拔線表（CYBERSPACE 8.5 節）。 */
const WRECK = {
  ...BASE, id: 'wreck', name: '沉船帶', map_kind: 'wreck', pressure: 'trace', pursuit: false,
  unplug_trace: [{ max: 40 }, { max: 70, dc: 13, load: 10 }, { max: 99, dc: 16, load: 10, sink: 1 }, { max: 100, blocked: true }],
}
/** 一般的追蹤度區（有人在追）。 */
const PLAIN = { ...BASE, id: 'plain', name: '一般子網', map_kind: 'subnet', pressure: 'trace' }

const PACK: ContentPack = {
  id: 'netrun_sink_test',
  content: {
    skill: SKILLS,
    battle_status: (['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: '被干擾。', until: 'own_turn_end', turns: 1, kind: 'debuff' })),
    faction: [{ id: 'f_a', name: '甲公司', short: '甲', class: 'corp' }],
    net_region: [DEEP, EVER, LAYERS, WRECK, PLAIN],
    enemy: [lace('en_pink_m', 'minion', 'pink'), lace('en_white', 'minion', 'white')],
  },
} as unknown as ContentPack

const STATS: Feature = {
  id: 'netrun_sink_stats',
  install(k) {
    k.stats.defineStat({ id: 'deck_grade', owner: 'netrun_sink_stats', name: '甲板', base: (state, actor) => (state.actors[actor]?.ext.testdeck ? 1 : 0) })
  },
}

/** 這一場戰鬥裡主角的沉溺與倒下：行動會依序拿 PLAN.sink 裡的數字呼叫 run.gainSink，結果記在 GOT；down 是讓主角昏過去（餘韻疊滿後過載）。 */
const PLAN: { sink: number[]; got: number[] } = { sink: [], got: [] }
const COMBAT: Feature = {
  id: 'netrun_sink_combat',
  install(k) {
    k.battle.loadout('netrun_sink_combat', (_s, _a, mode) => (mode === 'net' ? { weapons: [netWeapon(40, 14)] } : undefined))
    const own = (id: string, name: string, run: (r: never, u: never) => void) => k.battle.action({
      id, owner: 'netrun_sink_combat', name, desc: name, group: 'system', icon: 'flee', modes: ['net'], target: 'none', order: 9, cost: () => ({ ap: 0 }), run,
    } as never)
    own('test.net.sink', '加沉溺', ((run: { gainSink(u: unknown, n: number): number }, u: { actor?: string }) => {
      if (u.actor !== 'pc') return
      const n = PLAN.sink.shift()
      if (n !== undefined) PLAN.got.push(run.gainSink(u, n))
    }) as never)
    own('test.net.down', '昏過去', ((run: { setOut(u: unknown, why: string): void }, u: { actor?: string }) => {
      if (u.actor === 'pc') run.setOut(u, 'burnout')
    }) as never)
  },
}

const ENDS: Array<{ kind: string; outcome: string; result: Rec }> = []
const SPY: Feature = {
  id: 'netrun_sink_spy',
  install(k) {
    k.hooks.on('activity.end', 'netrun_sink_spy', ({ kind, outcome, result }) => void ENDS.push({ kind, outcome, result: JSON.parse(JSON.stringify(result)) as Rec }))
  },
}

const FEATURES = [characterFeature, enemiesFeature, exploreFeature, netrunFeature, TEST_NET_COMBAT, STATS, COMBAT, SPY, TEST_ACTIVITY]
const ORIGIN: Origin = { by: 'core' }

interface Opts {
  seed?: number
  party?: number
  pc?: Rec
}
type G = ReturnType<typeof makeGame>['game']

function setup(o: Opts = {}) {
  const pc = { attrs: { intellect: 14, resolve: 14, reflex: 14 }, skills: { interface: 3 }, ext: { testdeck: 1, paths: [{ path: 'netrunner', tier: 1 }] }, ...(o.pc ?? {}) }
  const actors = Array.from({ length: (o.party ?? 2) - 1 }, (_, i) => makeActor({ id: `c${i + 1}`, name: `同伴${i + 1}`, role: 'companion', ext: { testdeck: 1 } }))
  return makeGame({ seed: o.seed ?? 5, features: FEATURES, content: [PACK], pc: pc as never, actors })
}

const commit = (g: G, changes: Change[], action = 'netrun.test'): ReturnType<G['commit']> => g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const sinkOf = (g: G, id = 'pc'): number => g.state.actors[id]!.sink
const addSink = (g: G, n: number, id = 'pc') => commit(g, [{ op: 'actor.track', id, track: 'sink', delta: n }])
const run = (g: G) => readRun(g.state)!
const ext = (g: G) => netExt(g.state, run(g).map)!
const here = (g: G) => gridHere(g.k, g.state)!
const at = (g: G): [number, number] => [g.state.maps.at!.x, g.state.maps.at!.y]
const key = (p: [number, number]) => `${p[0]},${p[1]}`
const marks = (g: G, mark: string) => (here(g).sheet.def.cells ?? []).filter((m) => m.mark === mark)
const gateCell = (g: G): [number, number] => marks(g, 'g')[0]!.at
const reports = (g: G, action: string) => g.state.reports.filter((r) => r.action === action)

function go(g: G, p: [number, number]): void {
  const r = g.gridMove(p)
  if (r.status !== 'applied') throw new Error(`走不到 ${key(p)}：${r.reason}`)
}

/** 在入口與旁邊一個節點之間來回走 n 次（每一次站上節點算一個探索回合）。 */
function shuttle(g: G, n: number): void {
  const entry = at(g)
  const net = ext(g).graph[g.state.maps.at!.sheet]!
  const me = net.nodes.find((x) => key(x.at) === key(entry))!
  const edge = net.edges.find((e) => (e.a === me.id || e.b === me.id) && !e.oneway && !e.fragile)!
  const nb = net.nodes.find((x) => x.id === (edge.a === me.id ? edge.b : edge.a))!
  let toNode = true
  for (let i = 0; i < n; i++) {
    go(g, toNode ? nb.at : entry)
    toNode = !toNode
  }
}

/** 第一個讓 want 成立的世界種子（種子不同，骰面不同）。 */
function seedWhere(want: (g: G) => boolean, o: Opts = {}, from = 1): number {
  for (let seed = from; seed < from + 200; seed++) {
    try {
      if (want(setup({ ...o, seed }).game)) return seed
    } catch {
      // 這個種子開不成，換下一個
    }
  }
  throw new Error('找不到合適的種子')
}

const open = (g: G, region: string, more: Rec = {}) => g.launch(ACT_NET, { region, grade: 1, faction: 'f_a', seed: 3, encounter: [], traced: true, ...more }, ORIGIN)

/** 打到輪到主角的回合（我方的程式代打跳過、敵方照打）。 */
function untilPc(g: G): void {
  for (let i = 0; i < 80 && g.battle && !g.battle.result; i++) {
    const cur = g.battle.units[g.battle.order[g.battle.turn]!]!
    if (cur.side === 'ally' && cur.actor === 'pc') return
    g.battleNext({ anyone: true })
  }
  throw new Error('沒有輪到主角')
}

/** 站到遭遇節點旁邊、開戰。 */
function startFight(g: G): void {
  const foe = marks(g, 'f')[0]!
  const reach = here(g).sheet.reachable({ x: at(g)[0], y: at(g)[1] })
  const spot = ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).map(([dx, dy]) => [foe.at[0] + dx, foe.at[1] + dy] as [number, number]).find((p) => reach.has(key(p)))!
  go(g, spot)
  g.commit(useNode(g.k, g.state, 'fight', foe.id))
}

// ===================================================================================================================
// 一、區的規則表的格式
// ===================================================================================================================

describe('net_region 的壓力欄位（pressure、pursuit、sink、unplug_trace）', () => {
  it('三筆測試區與一般的追蹤度區都過檢查；regionOf 帶得出新欄位', () => {
    for (const r of [DEEP, EVER, WRECK, PLAIN]) expect(regionProblems(r as never), r.id).toEqual([])
    const { game: g } = setup()
    const ever = regionOf(g.k, 'ever')
    expect('region' in ever && ever.region.sink).toEqual(EVER.sink)
    const wreck = regionOf(g.k, 'wreck')
    expect('region' in wreck && wreck.region).toMatchObject({ pressure: 'trace', pursuit: false, unplug_trace: WRECK.unplug_trace })
    expect(sinkRuleOf((regionOf(g.k, 'deep') as { region: never }).region)).toMatchObject({ hit_cap: 6 })
    expect(sinkRuleOf((regionOf(g.k, 'plain') as { region: never }).region)).toBeNull()
  })

  it("pressure 收三個值；'sink' 沒寫 sink 過不了檢查", () => {
    expect(regionProblems({ ...DEEP, pressure: 'x' } as never)[0]).toMatch(/pressure/)
    expect(regionProblems({ ...BASE, id: 'x', name: 'x', map_kind: 'deep', pressure: 'none' } as never)).toEqual([])
    const { sink: _sink, ...noSink } = DEEP
    expect(regionProblems(noSink as never).join()).toMatch(/要寫 sink/)
    expect(() => makeGame({ seed: 1, features: FEATURES, content: [{ id: 'bad', content: { net_region: [noSink] } } as unknown as ContentPack] })).toThrow()
  })

  it('pursuit 寫在 sink 區、none 區過不了檢查；只有 trace 區可以寫，而且要是布林', () => {
    expect(regionProblems({ ...DEEP, pursuit: false } as never).join()).toMatch(/pursuit/)
    expect(regionProblems({ ...BASE, id: 'x', name: 'x', map_kind: 'subnet', pressure: 'none', pursuit: false } as never).join()).toMatch(/pursuit/)
    expect(regionProblems({ ...PLAIN, pursuit: false } as never)).toEqual([])
    expect(regionProblems({ ...PLAIN, pursuit: 'no' } as never).join()).toMatch(/pursuit/)
  })

  it('sink 只有 sink 區可以寫；每個欄位的範圍；layer_deep 與 deep_from 要一起；lock 的格式', () => {
    expect(regionProblems({ ...PLAIN, sink: DEEP.sink } as never).join()).toMatch(/sink 只有/)
    const bad = (patch: Rec) => regionProblems({ ...DEEP, sink: { ...DEEP.sink, ...patch } } as never).join()
    expect(bad({ enter: -1 })).toMatch(/sink\.enter/)
    expect(bad({ hit_cap: 0 })).toMatch(/hit_cap/)
    expect(bad({ pleasure_mult: 0 })).toMatch(/pleasure_mult/)
    expect(bad({ unplug: { base: 10, div: 0, cap: 25, fail: 1 } })).toMatch(/div/)
    expect(bad({ unplug: undefined })).toMatch(/unplug/)
    expect(bad({ step: { every: 0, add: 1 } })).toMatch(/step/)
    expect(bad({ layer_deep: 4 })).toMatch(/一起寫/)
    expect(bad({ deep_from: 3 })).toMatch(/一起寫/)
    expect(bad({ lock: { at: 80, basic: 'composure', dc: 'x' } })).toMatch(/lock\.dc/)
    expect(bad({ lock: { at: 80, basic: '', dc: 16 } })).toMatch(/lock\.basic/)
    expect(bad({ dragon: 1 })).toMatch(/dragon/)
    expect(bad({ lock: { at: 80, basic: 'composure', dc: 16 }, step: { every: 4, add: 1 }, layer_deep: 4, deep_from: 3 })).toBe('')
  })

  it('unplug_trace 只有 trace 區可以寫；列要由小到大、每個欄位照格式', () => {
    expect(regionProblems({ ...DEEP, unplug_trace: WRECK.unplug_trace } as never).join()).toMatch(/unplug_trace/)
    const bad = (rows: unknown) => regionProblems({ ...WRECK, unplug_trace: rows } as never).join()
    expect(bad([])).toMatch(/unplug_trace/)
    expect(bad([{ max: 40 }, { max: 40, dc: 13 }])).toMatch(/比上一列大/)
    expect(bad([{ max: 40, dc: -1 }])).toMatch(/dc/)
    expect(bad([{ max: 40, blocked: false }])).toMatch(/blocked/)
    expect(bad([{ max: 40, dragon: 1 }])).toMatch(/dragon/)
    expect(bad([{ max: 200 }])).toMatch(/max/)
  })
})

// ===================================================================================================================
// 二、深海的數字
// ===================================================================================================================

describe('深海的數字：進區、換層、探索回合都不動（使用者裁決）', () => {
  it('沒有追蹤度：量表不開、view 的 pressure 是 sink、trace 是 null；每個人的沉溺列在 view.sink', () => {
    const { game: g } = setup()
    addSink(g, 30)
    open(g, 'deep', { layers: ['a', 'b'] })
    expect(g.state.meters.trace?.[run(g).map]).toBeUndefined()
    const v = netrunView(g.k, g.state)!
    expect(v.pressure).toBe('sink')
    expect(v.trace).toMatchObject({ value: null, stage: null })
    expect(v.sink).toEqual([{ id: 'pc', name: g.state.actors.pc!.name, value: 30, over100: 0, dc: 13 }, { id: 'c1', name: '同伴1', value: 0, over100: 0, dc: 10 }])
    expect(v.unplug).toEqual({ dc: 13, block: null })
    expect(reports(g, 'netrun.enter')[0]!.outcome.summary).not.toContain('沉溺')
  })

  it('進區、換層、走十個探索回合：沉溺一點都不動（也沒有「沉溺 +」的句子）', () => {
    const { game: g } = setup()
    addSink(g, 30)
    open(g, 'deep', { layers: ['a', 'b'] })
    expect([sinkOf(g), sinkOf(g, 'c1')]).toEqual([30, 0])
    shuttle(g, 10)
    expect(run(g).round).toBe(10)
    go(g, gateCell(g))
    const before = run(g).round
    const r = g.commit(descend(g.k, g.state))
    expect(r[0]!.action).toBe('netrun.descend')
    expect(run(g).layer).toBe(1)
    shuttle(g, 10)
    expect(run(g).round).toBeGreaterThan(before + 9)
    expect([sinkOf(g), sinkOf(g, 'c1')]).toEqual([30, 0])
    for (const rep of g.state.reports) expect(rep.outcome.summary).not.toContain('沉溺 +')
  })

  it('拔線的 DC ＝ 10 ＋ 沉溺 ÷ 10（捨去）、最高 25；沉溺可以超過 100，view 給 over100', () => {
    const { game: g } = setup()
    const rule = sinkRuleOf((regionOf(g.k, 'deep') as { region: never }).region)!
    expect([0, 9, 10, 55, 100, 149, 150, 151, 400].map((s) => unplugDc(rule, s))).toEqual([10, 10, 11, 15, 20, 24, 25, 25, 25])
    addSink(g, 130)
    open(g, 'deep')
    expect(sinkOf(g)).toBe(130)
    const v = netrunView(g.k, g.state)!
    expect(v.sink[0]).toMatchObject({ id: 'pc', value: 130, over100: 30, dc: 23 })
    expect(v.unplug.dc).toBe(23)
    addSink(g, 270)
    expect(netrunView(g.k, g.state)!.sink[0]).toMatchObject({ value: 400, over100: 300, dc: 25 })
    expect(netrunView(g.k, g.state)!.unplug.dc).toBe(25)
  })

  it('快感命中 +1、單一來源夾在 6：gainSink 1 → +1、10 → +6', async () => {
    PLAN.sink = [1, 10]
    PLAN.got = []
    const { game: g } = setup()
    addSink(g, 10)
    open(g, 'deep', { encounter: ['minion'] })
    startFight(g)
    untilPc(g)
    expect(g.battleAct({ action: 'test.net.sink' }).status).toBe('applied')
    expect(g.battleAct({ action: 'test.net.sink' }).status).toBe('applied')
    expect(PLAN.got).toEqual([1, 6])
    playOut(g)
    await g.finishBattle()
    expect(sinkOf(g)).toBe(10 + 7)
    expect(sinkOf(g, 'c1')).toBe(0)
  })

  it('倒下 +2：只加一次（核心的戰鬥結算寫了，這一區不重複）；沒倒下的同伴不動（deep.battle 是 0）', async () => {
    PLAN.sink = []
    const { game: g } = setup()
    open(g, 'deep', { encounter: ['minion'] })
    startFight(g)
    untilPc(g)
    expect(g.battleAct({ action: 'test.net.down' }).status).toBe('applied')
    playOut(g)
    await g.finishBattle()
    expect(sinkOf(g)).toBe(2)
    expect(sinkOf(g, 'c1')).toBe(0)
  })

  it('拔線失敗 +1、這一層不能再拔（原因寫出來）；走到安全點用不著檢定；下一層又可以拔', () => {
    const o = { pc: { attrs: { intellect: 14, resolve: 6, reflex: 14 }, skills: { interface: 3 }, ext: { testdeck: 1 } } }
    const seed = seedWhere((g) => {
      addSink(g, 100)
      open(g, 'deep', { layers: ['a', 'b'] })
      const d = logout(g.k, g.state)
      return d.action === 'netrun.unplug' && d.changes.some((c) => c.op === 'actor.track' && c.id === 'pc' && c.track === 'sink')
    }, o)
    const { game: g } = setup({ ...o, seed })
    addSink(g, 100)
    open(g, 'deep', { layers: ['a', 'b'] })
    expect(unplugPlan(g.k, g.state, run(g))).toMatchObject({ kind: 'check', checks: [{ id: 'pc', dc: 20 }, { id: 'c1', dc: 10 }] })
    const r = g.commit(logout(g.k, g.state))
    expect(r[0]!.action).toBe('netrun.unplug')
    expect(r[0]!.outcome.result).toBe('unplug_fail')
    expect(readRun(g.state)).not.toBeNull()
    expect(sinkOf(g)).toBe(101)
    expect(run(g).sink!.failed).toEqual(['l1'])
    expect(r[0]!.timeline.some((b) => b.tag === 'netrun.unplug')).toBe(true)
    // 這一層不能再拔
    expect(() => logout(g.k, g.state)).toThrow(/不能再拔/)
    const v = netrunView(g.k, g.state)!
    expect(v.unplug).toMatchObject({ dc: null, block: expect.stringContaining('不能再拔') })
    expect(v.logout.block).toMatch(/不能再拔/)
    // 安全點的登出不用檢定
    const safe = marks(g, 'b')[0]!
    go(g, safe.at)
    g.commit(useNode(g.k, g.state, 'safe_logout'))
    expect(readRun(g.state)).toBeNull()
    expect(ENDS.at(-1)).toMatchObject({ kind: 'netrun', outcome: 'left' })
    expect(sinkOf(g)).toBe(101)
  })

  it('拔線成功：照舊收尾（left），東西帶走；報告帶這一次檢定的紀錄', () => {
    const seed = seedWhere((g) => {
      open(g, 'deep')
      return logout(g.k, g.state).action === 'netrun.logout'
    })
    const { game: g } = setup({ seed })
    open(g, 'deep')
    const d = logout(g.k, g.state)
    expect(d.timeline.filter((b) => b.tag === 'netrun.unplug')).toHaveLength(2)
    g.commit(d)
    expect(readRun(g.state)).toBeNull()
    expect(ENDS.at(-1)).toMatchObject({ kind: 'netrun', outcome: 'left' })
    expect(sinkOf(g)).toBe(0)
  })

  it('下一層又可以拔（失敗的是上一層）', () => {
    const o = { pc: { attrs: { intellect: 14, resolve: 6, reflex: 14 }, skills: { interface: 3 }, ext: { testdeck: 1 } } }
    const seed = seedWhere((g) => {
      addSink(g, 100)
      open(g, 'deep', { layers: ['a', 'b'] })
      const d = logout(g.k, g.state)
      return d.action === 'netrun.unplug' && d.changes.some((c) => c.op === 'actor.track' && c.id === 'pc' && c.track === 'sink')
    }, o)
    const { game: g } = setup({ ...o, seed })
    addSink(g, 100)
    open(g, 'deep', { layers: ['a', 'b'] })
    g.commit(logout(g.k, g.state))
    go(g, gateCell(g))
    g.commit(descend(g.k, g.state))
    expect(unplugPlan(g.k, g.state, run(g)).kind).toBe('check')
    expect(netrunView(g.k, g.state)!.logout.block).toBeNull()
  })
})

// ===================================================================================================================
// 三、永晝園的數字
// ===================================================================================================================

describe('永晝園的數字', () => {
  it('四層的增量：進區 +2 加第一層 +3、再 +3、+4、+4（deep_from: 3）；每個人各加；結果句一句一件事', () => {
    const { game: g } = setup()
    open(g, 'evl', { layers: ['前庭', '園區A', '湯屋', '原點'] })
    expect([sinkOf(g), sinkOf(g, 'c1')]).toEqual([5, 5])
    const enter = reports(g, 'netrun.enter')[0]!
    expect(enter.outcome.summary).toContain('沉溺 +2（進到這一區）。')
    expect(enter.outcome.summary).toContain('沉溺 +3（進到前庭）。')
    const seen: number[] = [sinkOf(g)]
    for (const name of ['園區A', '湯屋', '原點']) {
      go(g, gateCell(g))
      const [rep] = g.commit(descend(g.k, g.state))
      expect(rep!.outcome.summary).toContain(`（進到${name}）。`)
      seen.push(sinkOf(g))
    }
    expect(seen).toEqual([5, 8, 12, 16])
    expect(sinkOf(g, 'c1')).toBe(16)
    expect([1, 2, 3, 4, 5].map((n) => layerAmount(EVER.sink as never, n))).toEqual([3, 3, 4, 4, 4])
  })

  it('每 4 個探索回合 +1（整趟累計）；休息點的時間不算', () => {
    const { game: g } = setup()
    open(g, 'ever', { layers: ['前庭'] })
    expect(sinkOf(g)).toBe(5)
    shuttle(g, 3)
    expect(run(g).round).toBe(3)
    expect(sinkOf(g)).toBe(5)
    shuttle(g, 1)
    expect(sinkOf(g)).toBe(6)
    expect(sinkOf(g, 'c1')).toBe(6)
    expect(run(g).sink!.steps).toBe(4)
    expect(reports(g, 'grid.move').at(-1)!.outcome.summary).toContain('沉溺 +1（探索了 4 個回合）。')
    // 休息點：算一個探索回合（round 加一）但沉溺的累計不算它
    go(g, marks(g, 'r')[0]!.at)
    const round = run(g).round
    g.commit(useNode(g.k, g.state, 'rest'))
    expect(run(g).round).toBe(round + 1)
    expect(run(g).sink!.steps).toBe(round)
    expect(sinkOf(g)).toBe(6)
  })

  it('走十二個探索回合（不碰休息點）：+3；第五、第六個回合之間不多加', () => {
    const { game: g } = setup()
    open(g, 'ever', { layers: ['前庭'] })
    shuttle(g, 12)
    expect(run(g).round).toBe(12)
    expect(sinkOf(g)).toBe(5 + 3)
  })

  it('每場戰鬥結束，在場與倒下的每一位 +1；倒下的人另外有核心的 +2（共 +3）', async () => {
    PLAN.sink = []
    const { game: g } = setup()
    open(g, 'ever', { layers: ['前庭'], encounter: ['minion'] })
    expect([sinkOf(g), sinkOf(g, 'c1')]).toEqual([5, 5])
    startFight(g)
    untilPc(g)
    expect(g.battleAct({ action: 'test.net.down' }).status).toBe('applied')
    playOut(g)
    await g.finishBattle()
    expect(sinkOf(g)).toBe(5 + 1 + 2)
    expect(sinkOf(g, 'c1')).toBe(5 + 1)
    expect(g.state.reports.some((r) => r.outcome.summary.includes('沉溺 +1（這場戰鬥結束）。'))).toBe(true)
  })

  it('快感 ×1.5 進位、單一來源夾 6：1 → 2、2 → 3、3 → 5、4 → 6、5 → 6（8 夾成 6）', async () => {
    PLAN.sink = [1, 2, 3, 4, 5]
    PLAN.got = []
    const { game: g } = setup()
    open(g, 'ever', { layers: ['前庭'], encounter: ['minion'] })
    startFight(g)
    untilPc(g)
    for (let i = 0; i < 5; i++) expect(g.battleAct({ action: 'test.net.sink' }).status).toBe('applied')
    expect(PLAN.got).toEqual([2, 3, 5, 6, 6])
    playOut(g)
    await g.finishBattle()
    expect(sinkOf(g)).toBe(5 + 22 + 1)
  })

  it('這一區自己寫的每一項也夾在 hit_cap；amount 不是正整數沒有變更', () => {
    const { game: g } = setup()
    const rule = sinkRuleOf((regionOf(g.k, 'ever') as { region: never }).region)!
    const big = sinkGain(g.k, g.state, rule, ['pc', 'c1'], 10, '測試')
    expect(big.amount).toBe(6)
    expect(big.line).toBe('沉溺 +6（測試）。')
    expect(big.changes).toEqual([{ op: 'actor.track', id: 'pc', track: 'sink', delta: 6 }, { op: 'actor.track', id: 'c1', track: 'sink', delta: 6 }])
    expect(sinkGain(g.k, g.state, rule, ['pc'], 0, 'x')).toEqual({ changes: [], line: '', amount: 0 })
    expect(sinkGain(g.k, g.state, rule, [], 3, 'x').changes).toEqual([])
  })

  it('每個人各算各的：帶 sink_resist 的人每一次少 1（最少 1）', () => {
    const { game: g } = setup()
    const rule = sinkRuleOf((regionOf(g.k, 'ever') as { region: never }).region)!
    g.k.passives.register('netrun_sink_test', 'tuning', (_s, id) => (id === 'c1' ? [{ unit_tag: SINK_RESIST, label: '測試' }] : []) as never, '測試')
    const got = sinkGain(g.k, g.state, rule, ['pc', 'c1'], 3, '測試')
    expect(got.changes).toEqual([{ op: 'actor.track', id: 'pc', track: 'sink', delta: 3 }, { op: 'actor.track', id: 'c1', track: 'sink', delta: 2 }])
  })

  describe('lock：沉溺 80 以上的人每層開始過定力（DC 照等級），失敗這一層不能主動拔線', () => {
    const lockSeed = (fail: boolean, grade = 3) => seedWhere((g) => {
      addSink(g, 78)
      open(g, 'ever', { grade, layers: ['前庭', '園區A'] })
      return fail === (run(g).sink!.locked.l1?.length === 1)
    }, { pc: { attrs: { intellect: 14, resolve: 8, reflex: 14 }, skills: { interface: 3 }, ext: { testdeck: 1 } } })
    const pcOpts = { pc: { attrs: { intellect: 14, resolve: 8, reflex: 14 }, skills: { interface: 3 }, ext: { testdeck: 1 } } }

    it('沒撐住：這一層不能主動拔線（「不想走」，不寫成被困住）；安全點照樣能登出；DC 照等級（III 級 16）', () => {
      const { game: g } = setup({ ...pcOpts, seed: lockSeed(true) })
      addSink(g, 78)
      open(g, 'ever', { grade: 3, layers: ['前庭', '園區A'] })
      expect(sinkOf(g)).toBe(83)
      expect(run(g).sink!.locked).toEqual({ l1: ['pc'] })
      const beat = reports(g, 'netrun.enter')[0]!.timeline.find((b) => b.tag === 'netrun.lock')!
      expect(beat.roll!.dc).toBe(16)
      expect(reports(g, 'netrun.enter')[0]!.outcome.summary).toContain('定力沒撐住')
      expect(() => logout(g.k, g.state)).toThrow(/不想走/)
      const msg = (() => { try { logout(g.k, g.state) } catch (e) { return (e as ActionBlocked).message } return '' })()
      expect(msg).not.toMatch(/困住/)
      expect(netrunView(g.k, g.state)!.logout.block).toMatch(/不想走/)
      expect(netrunView(g.k, g.state)!.unplug.block).toMatch(/不想走/)
      // 同伴沒到 80，沒有被檢定
      expect(beatActors(reports(g, 'netrun.enter')[0]!)).toEqual(['pc'])
      // 安全點照樣能走
      go(g, marks(g, 'b')[0]!.at)
      g.commit(useNode(g.k, g.state, 'safe_logout'))
      expect(readRun(g.state)).toBeNull()
    })

    it('撐住了：這一層可以拔（要過拔線的檢定）', () => {
      const { game: g } = setup({ ...pcOpts, seed: lockSeed(false) })
      addSink(g, 78)
      open(g, 'ever', { grade: 3, layers: ['前庭', '園區A'] })
      expect(run(g).sink!.locked).toEqual({})
      expect(unplugPlan(g.k, g.state, run(g)).kind).toBe('check')
    })

    it('下一層重新檢定：上一層的「不想走」不帶過去', () => {
      const { game: g } = setup({ ...pcOpts, seed: lockSeed(true) })
      addSink(g, 78)
      open(g, 'ever', { grade: 3, layers: ['前庭', '園區A'] })
      go(g, gateCell(g))
      g.commit(descend(g.k, g.state))
      const lockedNext = (run(g).sink!.locked.l2 ?? []).length > 0
      expect(unplugPlan(g.k, g.state, run(g)).kind).toBe(lockedNext ? 'blocked' : 'check')
      expect(reports(g, 'netrun.descend')[0]!.timeline.some((b) => b.tag === 'netrun.lock')).toBe(true)
    })

    it('沉溺不到 lock.at 的人不檢定（77 進區 +5 到 82 才檢定；60 的不檢定）', () => {
      const { game: g } = setup()
      addSink(g, 60)
      open(g, 'ever', { layers: ['前庭'] })
      expect(reports(g, 'netrun.enter')[0]!.timeline.some((b) => b.tag === 'netrun.lock')).toBe(false)
      expect(run(g).sink!.locked).toEqual({})
    })
  })

  it('拔線：DC ＝ 12 ＋ 沉溺 ÷ 8（最高 25）；失敗沉溺 +2、這一層不能再拔', () => {
    const o = { pc: { attrs: { intellect: 14, resolve: 6, reflex: 14 }, skills: { interface: 3 }, ext: { testdeck: 1 } } }
    const rule = sinkRuleOf((regionOf(setup().game.k, 'ever') as { region: never }).region)!
    expect([0, 7, 8, 40, 104, 105, 200].map((s) => unplugDc(rule, s))).toEqual([12, 12, 13, 17, 25, 25, 25])
    const seed = seedWhere((g) => {
      open(g, 'ever', { layers: ['前庭'] })
      const d = logout(g.k, g.state)
      return d.action === 'netrun.unplug' && d.changes.some((c) => c.op === 'actor.track' && c.id === 'pc' && c.track === 'sink')
    }, o)
    const { game: g } = setup({ ...o, seed })
    open(g, 'ever', { layers: ['前庭'] })
    expect(sinkOf(g)).toBe(5)
    addSink(g, 3)
    expect(netrunView(g.k, g.state)!.unplug.dc).toBe(13)
    const before = sinkOf(g)
    g.commit(logout(g.k, g.state))
    expect(sinkOf(g)).toBe(before + 2)
    expect(() => logout(g.k, g.state)).toThrow(/不能再拔/)
  })
})

const beatActors = (r: { timeline: Array<{ tag?: string; actor?: string }> }): string[] => r.timeline.filter((b) => b.tag === 'netrun.lock').map((b) => b.actor!)

// ===================================================================================================================
// 四、沒有追蹤度
// ===================================================================================================================

describe('sink 區沒有追蹤度', () => {
  it('量表不開；追蹤度的效果被拒（AI 與玩家）、原因是「這裡沒有追蹤度。」', () => {
    const { game: g } = setup()
    open(g, 'deep')
    expect(g.state.meters.trace?.[run(g).map]).toBeUndefined()
    for (const source of ['ai'] as const) {
      const res = g.k.effects.resolve([{ kind: 'trace', amount: 5 }], effectCtx(g.k, g.state, { source }))
      expect(res.changes, source).toEqual([])
      expect(JSON.stringify(res), source).toContain('這裡沒有追蹤度。')
    }
    // 追蹤度的區照舊收
    const p = setup().game
    open(p, 'plain')
    expect(p.k.effects.resolve([{ kind: 'trace', amount: 5 }], effectCtx(p.k, p.state, { source: 'ai' })).changes).toEqual([{ op: 'meter', kind: 'trace', key: run(p).map, delta: 5 }])
  })

  it('擦痕跡：有主控的隊伍看得到、灰掉，原因說這一區沒有追蹤度；做它會被擋', () => {
    const { game: g } = setup()
    open(g, 'deep')
    const wipe = freeUses(g.k, g.state).find((u) => u.id === 'wipe')!
    expect(wipe.block).toMatch(/沒有追蹤度/)
    expect(() => useNode(g.k, g.state, 'wipe')).toThrow(/沒有追蹤度/)
  })

  it('戰鬥的場地沒有 trace；追蹤度的門檻報告不會有；peak 不從追蹤度的起點來', async () => {
    const { game: g } = setup()
    open(g, 'ever', { layers: ['前庭'], encounter: ['minion'], trace: 50 })
    expect(run(g).peak).toBe(0)
    startFight(g)
    expect(g.battle!.field.trace).toBeUndefined()
    playOut(g)
    await g.finishBattle()
    expect(g.state.reports.some((r) => r.action === 'netrun.pressure' || r.action === 'netrun.trace')).toBe(false)
  })
})

// ===================================================================================================================
// 五、pursuit: false 與拔線表
// ===================================================================================================================

describe('pursuit: false（沉船帶）：追蹤度照漲，門檻不發增援、不發 pressure、不定位', () => {
  const setTrace = (g: G, v: number) => commit(g, [{ op: 'meter', kind: 'trace', key: run(g).map, set: v }])

  it('追蹤度到 90 以上：不定位、不發 pressure 報告與觸發點；門檻照記（t30、t60），閘門的 DC +2；巡邏不加', () => {
    const { game: g } = setup()
    open(g, 'wreck', { layers: ['a', 'b'] })
    const patrols = ext(g).patrols.length
    const dc = gateDc(g.k, ext(g))
    setTrace(g, 35)
    expect(ext(g).t30).toBe(true)
    expect(gateDc(g.k, ext(g))).toBe(dc + 2)
    setTrace(g, 63)
    expect(ext(g).t60).toBe(true)
    setTrace(g, 95)
    expect(run(g).located).toBeUndefined()
    expect(run(g).peak).toBe(95)
    expect(reports(g, 'netrun.pressure')).toEqual([])
    expect(g.state.reports.some((r) => (r.triggers ?? []).some((t) => t.point === 'pressure'))).toBe(false)
    expect(ext(g).patrols.length).toBe(patrols)
    expect(ext(g).t30_patrols).toBeUndefined()
    shuttle(g, 6)
    expect(readRun(g.state)).not.toBeNull()
    expect(netrunView(g.k, g.state)!.trace).toMatchObject({ value: 95, stage: 'alert', located: null })
  })

  it('有人在追的區（沒寫 pursuit）照舊：60 發 pressure、90 定位、30 多一隊巡邏', () => {
    const { game: g } = setup()
    open(g, 'plain', { layers: ['a', 'b'] })
    const patrols = ext(g).patrols.length
    setTrace(g, 35)
    setTrace(g, 63)
    expect(reports(g, 'netrun.pressure')).toHaveLength(1)
    setTrace(g, 95)
    expect(run(g).located).toBe(3)
    expect(ext(g).patrols.length).toBeGreaterThanOrEqual(patrols)
  })

  it('戰鬥：origin.ext.net 帶 pursuit: false、不叫增援（reinforce 是空的）；追蹤度寫回量表', async () => {
    const { game: g } = setup()
    open(g, 'wreck', { encounter: ['minion'] })
    startFight(g)
    const net = g.battle!.origin.ext!.net as Rec
    expect(net.pursuit).toBe(false)
    expect(net.reinforce).toEqual({})
    const plain = setup().game
    open(plain, 'plain', { encounter: ['minion'] })
    startFight(plain)
    const pnet = plain.battle!.origin.ext!.net as Rec
    expect(pnet.pursuit).toBeUndefined()
    expect(Object.keys(pnet.reinforce as Rec).length).toBeGreaterThan(0)
  })
})

describe('拔線表 unplug_trace（W58）：照追蹤度找第一列', () => {
  const setTrace = (g: G, v: number) => commit(g, [{ op: 'meter', kind: 'trace', key: run(g).map, set: v }])
  const weak = { pc: { attrs: { intellect: 6, resolve: 6, reflex: 14 }, skills: {}, ext: { testdeck: 1 } } }

  it('40 以下照常：登出不用檢定；沒有表的追蹤度區也照常', () => {
    const { game: g } = setup()
    open(g, 'wreck')
    setTrace(g, 40)
    expect(unplugPlan(g.k, g.state, run(g)).kind).toBe('free')
    expect(netrunView(g.k, g.state)!.unplug).toEqual({ dc: null, block: null })
    const d = logout(g.k, g.state)
    expect(d.action).toBe('netrun.logout')
    const p = setup().game
    open(p, 'plain')
    setTrace(p, 100)
    expect(unplugPlan(p.k, p.state, run(p)).kind).toBe('free')
  })

  it('41～70：DC 13；失敗感載 +10、沒有沉溺、算一個探索回合（下一回合可以再試），不鎖這一層', () => {
    const seed = seedWhere((g) => {
      open(g, 'wreck')
      setTrace(g, 50)
      const d = logout(g.k, g.state)
      return d.action === 'netrun.unplug' && d.changes.some((c) => c.op === 'actor.track' && c.id === 'pc' && c.track === 'load')
    }, weak)
    const { game: g } = setup({ ...weak, seed })
    open(g, 'wreck')
    setTrace(g, 50)
    expect(unplugPlan(g.k, g.state, run(g))).toMatchObject({ kind: 'check', checks: [{ id: 'pc', dc: 13 }, { id: 'c1', dc: 13 }] })
    expect(netrunView(g.k, g.state)!.unplug.dc).toBe(13)
    const rounds = run(g).round
    const sinkBefore = sinkOf(g)
    const [rep] = g.commit(logout(g.k, g.state))
    expect(rep!.action).toBe('netrun.unplug')
    expect(run(g).round).toBe(rounds + 1)
    expect(sinkOf(g)).toBe(sinkBefore)
    expect(run(g).sink).toBeUndefined()
    expect(g.state.actors.pc!.load).toBe(10)
    // 沒有鎖：下一回合可以再試
    expect(unplugPlan(g.k, g.state, run(g)).kind).toBe('check')
    expect(() => logout(g.k, g.state)).not.toThrow()
  })

  it('71～99：DC 16；失敗感載 +10、沉溺 +1', () => {
    const seed = seedWhere((g) => {
      open(g, 'wreck')
      setTrace(g, 80)
      const d = logout(g.k, g.state)
      return d.action === 'netrun.unplug' && d.changes.some((c) => c.op === 'actor.track' && c.id === 'pc' && c.track === 'load')
    }, weak)
    const { game: g } = setup({ ...weak, seed })
    open(g, 'wreck')
    setTrace(g, 80)
    expect(unplugPlan(g.k, g.state, run(g))).toMatchObject({ kind: 'check', checks: [{ id: 'pc', dc: 16 }, { id: 'c1', dc: 16 }] })
    g.commit(logout(g.k, g.state))
    expect(sinkOf(g)).toBe(1)
    expect(g.state.actors.pc!.load).toBe(10)
  })

  it('100：不能拔線（只能走到安全點）；安全點照樣能登出；原因寫在 view', () => {
    const { game: g } = setup()
    open(g, 'wreck')
    setTrace(g, 100)
    expect(unplugPlan(g.k, g.state, run(g)).kind).toBe('blocked')
    expect(() => logout(g.k, g.state)).toThrow(/不能拔線/)
    expect(netrunView(g.k, g.state)!.logout.block).toMatch(/不能拔線/)
    expect(netrunView(g.k, g.state)!.unplug).toMatchObject({ dc: null, block: expect.stringMatching(/不能拔線/) })
    go(g, marks(g, 'b')[0]!.at)
    g.commit(useNode(g.k, g.state, 'safe_logout'))
    expect(readRun(g.state)).toBeNull()
  })

  it('拔線成功（過了檢定）：收尾、報告帶檢定的紀錄', () => {
    const seed = seedWhere((g) => {
      open(g, 'wreck')
      setTrace(g, 50)
      return logout(g.k, g.state).action === 'netrun.logout'
    })
    const { game: g } = setup({ seed })
    open(g, 'wreck')
    setTrace(g, 50)
    const d = logout(g.k, g.state)
    expect(d.timeline.some((b) => b.tag === 'netrun.unplug')).toBe(true)
    g.commit(d)
    expect(readRun(g.state)).toBeNull()
    expect(meterOf(g.k, g.state, 'trace', 'none')).toBeDefined()
  })
})

// ===================================================================================================================
// 六、別的區不受影響
// ===================================================================================================================

describe('不是沉溺區的戰鬥不受 sink.before 的影響', () => {
  it('一般的追蹤度區：gainSink 10 照加 10（沒有倍率、沒有上限）', async () => {
    PLAN.sink = [10]
    PLAN.got = []
    const { game: g } = setup()
    open(g, 'plain', { encounter: ['minion'] })
    startFight(g)
    untilPc(g)
    g.battleAct({ action: 'test.net.sink' })
    expect(PLAN.got).toEqual([10])
    playOut(g)
    await g.finishBattle()
    expect(sinkOf(g)).toBe(10)
  })

  it('一般的追蹤度區：開始、換層、探索回合、戰鬥結束都不寫沉溺；run 沒有 sink 這一份', () => {
    const { game: g } = setup()
    open(g, 'plain', { layers: ['a', 'b'] })
    shuttle(g, 8)
    go(g, gateCell(g))
    g.commit(descend(g.k, g.state))
    expect(sinkOf(g)).toBe(0)
    expect(run(g).sink).toBeUndefined()
    const v = netrunView(g.k, g.state)!
    expect(v).toMatchObject({ pressure: 'trace', sink: [], unplug: { dc: null, block: null } })
  })
})

// ===================================================================================================================
// 七、M7-net-gaps（dev/work/M7-net-gaps.md 第 1、2 項；dev/adr/0028 第二、三節）：戰鬥帶拔線規則、別的功能花探索回合
// ===================================================================================================================

describe('M7-net-gaps：沉溺區的戰鬥帶 origin.ext.net.unplug（netcombat 的戰鬥中拔線讀它）', () => {
  const unplugOfBattle = (g: G) => (g.state.battle!.origin.ext!.net as Rec).unplug as Rec | undefined

  it('永晝園的數字：base 12、div 8、cap 25、fail 是 unplug.fail 夾在 hit_cap（2）；一般的追蹤度區沒有', () => {
    const { game: g } = setup()
    open(g, 'ever', { encounter: ['minion'], layers: ['前庭'] })
    startFight(g)
    expect(unplugOfBattle(g)).toEqual({ base: 12, div: 8, cap: 25, fail: 2 })
    const { game: p } = setup()
    open(p, 'plain', { encounter: ['minion'] })
    startFight(p)
    expect(unplugOfBattle(p)).toBeUndefined()
  })

  it('這一層探索中拔線失敗過了：每個人都在 blocked（原因句照探索中的）', () => {
    const o = { pc: { attrs: { intellect: 14, resolve: 6, reflex: 14 }, skills: { interface: 3 }, ext: { testdeck: 1 } } }
    const seed = seedWhere((x) => {
      open(x, 'ever', { encounter: ['minion'], layers: ['前庭'] })
      return logout(x.k, x.state).action === 'netrun.unplug'
    }, o)
    const { game: g } = setup({ ...o, seed })
    open(g, 'ever', { encounter: ['minion'], layers: ['前庭'] })
    g.commit(logout(g.k, g.state))
    const why = unplugPlan(g.k, g.state, run(g))
    expect(why.kind).toBe('blocked')
    startFight(g)
    const blocked = unplugOfBattle(g)!.blocked as Rec
    expect(Object.keys(blocked).sort()).toEqual(['c1', 'pc'])
    expect(blocked.pc).toBe((why as { reason: string }).reason)
  })

  it('這一層沒撐住 lock 的人在 blocked（「不想走」）；撐住的人不在', () => {
    const pcOpts = { pc: { attrs: { intellect: 14, resolve: 8, reflex: 14 }, skills: { interface: 3 }, ext: { testdeck: 1 } } }
    const seed = seedWhere((x) => {
      addSink(x, 78)
      open(x, 'ever', { grade: 3, encounter: ['minion'], layers: ['前庭'] })
      return run(x).sink!.locked.l1?.length === 1
    }, pcOpts)
    const { game: g } = setup({ ...pcOpts, seed })
    addSink(g, 78)
    open(g, 'ever', { grade: 3, encounter: ['minion'], layers: ['前庭'] })
    startFight(g)
    const blocked = unplugOfBattle(g)!.blocked as Rec
    expect(Object.keys(blocked)).toEqual(['pc'])
    expect(blocked.pc).toMatch(/不想走/)
  })
})

describe('M7-net-gaps：netrun 回答 explore.spend（別的功能花探索回合）', () => {
  it('花 4 個回合：回合數 +4、沉溺區的累計照算（每 4 個 +1）、和自己走的探索回合同一條', () => {
    const { game: g } = setup()
    open(g, 'ever', { layers: ['前庭'] })
    const r0 = run(g).round
    const s0 = sinkOf(g)
    const got = spendExplore(g.k, g.state, { rounds: 4, why: '測試', by: 'test' })
    expect(typeof got).toBe('object')
    commit(g, (got as { changes: Change[] }).changes)
    expect(run(g).round).toBe(r0 + 4)
    expect(sinkOf(g)).toBe(s0 + 1)
    expect((got as { lines: string[] }).lines.join('')).toContain('沉溺 +1')
  })

  it('沒有這一趟：沒有人回答（null）；戰鬥中：原因', () => {
    const { game: g } = setup()
    expect(spendExplore(g.k, g.state, { rounds: 1, why: '測試', by: 'test' })).toBeNull()
    open(g, 'ever', { encounter: ['minion'], layers: ['前庭'] })
    startFight(g)
    expect(spendExplore(g.k, g.state, { rounds: 1, why: '測試', by: 'test' })).toBe('正在戰鬥，先把這一場打完。')
  })
})
