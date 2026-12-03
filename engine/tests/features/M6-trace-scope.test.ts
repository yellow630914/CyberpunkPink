// 驗收測試：dev/work/M6-trace-scope.md（cpp-feature）。追蹤度只留在委託的內海段與沉船帶（使用者 2026-12-03 裁決）；
// 訊號死角（追加 A）、用物品降追蹤度（追加 B，探索端；戰鬥端在 M3-netcombat.test.ts）、事件條件讀委託子網的追蹤度（追加 C）。
// 規格：NETRUNNING 第 5 節；CYBERSPACE 6.8、8.1、8.3、8.5；DATA 第 10 節；EVENTS_CITY「子網與內海」。
// 內容是測試自帶的最小假資料（區、兩個蕾絲、一個雜訊包）；不讀 engine/data。
// 其餘的對應測試分在：M3-netrun-dig.test.ts（自己去挖的整趟、離開、再進去）、M6-net-maps.test.ts（固定子網）、M6-reef-wreck.test.ts（沉船帶、漩渦碎片）、
// M3-netcombat-out.test.ts、M3-hack-net.test.ts、M4-core-gaps-net.test.ts（戰鬥、快駭、義體）。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, GridUse, Origin } from '../../src'
import { clone, effectCtx, gridHere, meterOf } from '../../src'
import { enemiesFeature } from '../../src/features/enemies'
import { exploreFeature } from '../../src/features/explore'
import {
  ACT_FACE, ACT_NET, BLIND_NAME, TRACED_ORIGINS, descend, freeUses, gateDc, logout, netExt, netrunFeature, netrunRules, netrunView, nodeUses, readRun, ruleProblems, tracedOf, useNode,
} from '../../src/features/netrun'
import { TEST_ACTIVITY, TEST_NET_COMBAT, makeActor, makeGame, netWeapon, playOut } from '../../src/testkit'

type Rec = Record<string, unknown>

// ===================================================================================================================
// 假資料
// ===================================================================================================================

const SKILLS = ['firearms', 'brawl', 'composure', 'interface', 'sync', 'stealth'].map((id) => ({
  id, name: id, desc: `${id}。`, attr: id === 'composure' ? 'resolve' : id === 'stealth' || id === 'firearms' ? 'reflex' : id === 'interface' ? 'intellect' : 'body',
}))
const lace = (id: string, rank: string, color: string): Rec => ({
  id, name: `測試${id}`, desc: '測試用的網內敵人。', faction: 'f_a', rank, grades: [1, 5], kind: 'lace', color,
  position: { prefer: [2, 3], cover_use: 0.5 }, ai: { prefer: 'overloaded', focus: 1, flee_below: 0 },
})

const COUNTS0 = { foe: [0, 0], patrol: [0, 0], archive: [0, 0], trap: [0, 0], rest: [0, 0], safe: [0, 0], control: [0, 0], person: [0, 0] }
/** 11 × 9 的測試網（有追蹤度的壓力條）；每一種東西的數量由測試自己寫。 */
const NX = (layer: Partial<Record<keyof typeof COUNTS0, [number, number]>> = {}, more: Rec = {}): Rec => ({
  id: 'nx', name: '測試網', map_kind: 'subnet', size: [11, 9], carve: [30, 40], sight: 3, pressure: 'trace', cover: 'medium', dc: [10, 13, 16, 19, 22],
  layer: { ...COUNTS0, ...layer }, archive_table: [{ weight: 1, name: '舊檔', give: [{ kind: 'item', id: 'it_chip', qty: 1 }] }], ...more,
})

const PACK: ContentPack = {
  id: 'trace_scope_test',
  content: {
    skill: SKILLS,
    item: [
      { id: 'it_chip', name: '晶片', desc: '晶片。', category: 'misc', grade: 1, size: 0, legal: 'free' },
      // 雜訊包：誰都能用的消耗品，net.trace −10（物品資料與價格是 M6-data-rules 的；這裡是測試物品）
      { id: 'it_noise', name: '雜訊包', desc: '雜訊包。', category: 'consumable', grade: 1, size: 0, legal: 'free', use: { ap: 1, target: 'self', effects: [{ op: 'net.trace', amount: -10 }] } },
      // 只回填 RAM 的腳本：不是降追蹤度的物品，不該出現在探索的清單裡
      { id: 'it_ram', name: '回填包', desc: '回填包。', category: 'consumable', grade: 1, size: 0, legal: 'free', use: { ap: 1, target: 'self', effects: [{ op: 'net.ram', amount: 3, who: 'self' }] } },
    ],
    battle_status: (['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: '被干擾。', until: 'own_turn_end', turns: 1, kind: 'debuff' })),
    faction: [{ id: 'f_a', name: '甲公司', short: '甲', class: 'corp' }],
    net_region: [NX({ rest: [1, 1], archive: [1, 1] }), { ...NX({ rest: [1, 1], foe: [1, 1] }), id: 'fighty', name: '有人守的網' }, { ...NX({ trap: [2, 2], patrol: [1, 1], rest: [1, 1] }), id: 'trappy', name: '有陷阱的網' }],
    enemy: [lace('en_pink_m', 'minion', 'pink'), lace('en_pink_e', 'elite', 'pink'), lace('en_white', 'minion', 'white'), lace('en_boss', 'boss', 'black')],
  },
} as unknown as ContentPack

/** 測試自己的衍生數值：甲板等級（角色的 ext.testdeck）。 */
const STATS: Feature = {
  id: 'trace_scope_stats',
  install(k) {
    k.stats.defineStat({ id: 'deck_grade', owner: 'trace_scope_stats', name: '甲板', base: (state, actor) => (state.actors[actor]?.ext.testdeck ? 1 : 0) })
  },
}
const COMBAT: Feature = {
  id: 'trace_scope_combat',
  install(k) {
    k.battle.loadout('trace_scope_combat', (_s, _a, mode) => (mode === 'net' ? { weapons: [netWeapon(40, 14)] } : undefined))
  },
}
/** 假的委託副本（face.net.start 與 commit:netrun. 在委託副本裡放行）。 */
const FAKE_COMMISSION: Feature = {
  id: 'trace_scope_commission',
  install(k) {
    k.activity.define({
      kind: 'commission', owner: 'trace_scope_commission', order: 90,
      active: (s) => (s.ext.fake_commission ? { id: 'c1', label: '假的副本' } : null),
      allow: ['commit:fake.', 'battle.', 'commit:battle.', 'chain:battle_end', 'grid.', 'commit:grid.', 'commit:defeat.'],
      reason: () => '副本進行中。',
    })
  },
}
const FEATURES = [enemiesFeature, exploreFeature, netrunFeature, TEST_NET_COMBAT, STATS, COMBAT, TEST_ACTIVITY, FAKE_COMMISSION]

const COMMISSION: Origin = { by: 'commission', ref: 'c1', ext: { commission: 'c1', stage: 1, face: 'net' } }
const BASE = { grade: 1, faction: 'f_a', encounter: [] as string[], seed: 11 }

interface Opts {
  seed?: number
  /** 主角有主控（階數 2）；預設有 */
  master?: boolean
  commission?: boolean
  content?: ContentPack[]
  /** 背包裡的東西 */
  items?: Array<{ id: string; qty: number }>
}
type G = ReturnType<typeof makeGame>['game']

function setup(o: Opts = {}) {
  const pc = {
    attrs: { intellect: 14, charm: 14, resolve: 14, reflex: 14 }, skills: { interface: 4, stealth: 3 },
    ext: { testdeck: 1, ...(o.master === false ? {} : { paths: [{ path: 'netrunner', tier: 2 }] }) },
  }
  const c1 = makeActor({ id: 'c1', name: '同伴1', role: 'companion', attrs: { intellect: 10, charm: 10, resolve: 10, reflex: 10 } as never, skills: { interface: 1, stealth: 1 }, ext: { testdeck: 1 } })
  const t = makeGame({ seed: o.seed ?? 5, features: FEATURES, content: [PACK, ...(o.content ?? [])], pc: pc as never, actors: [c1] })
  if (o.commission) commit(t.game, [{ op: 'ext', key: 'fake_commission', value: 1 }])
  for (const it of o.items ?? []) commit(t.game, [{ op: 'item', id: it.id, qty: it.qty }])
  return t.game
}

const commit = (g: G, changes: Change[], action = 'netrun.test'): ReturnType<G['commit']> => g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const run = (g: G) => readRun(g.state)!
const ext = (g: G) => netExt(g.state, run(g).map)!
const here = (g: G) => gridHere(g.k, g.state)!
const at = (g: G): [number, number] => [g.state.maps.at!.x, g.state.maps.at!.y]
const key = (p: [number, number]) => `${p[0]},${p[1]}`
const trace = (g: G) => meterOf(g.k, g.state, 'trace', run(g).map)
const hasMeter = (g: G) => g.state.meters.trace?.[run(g).map] !== undefined
const setTrace = (g: G, v: number) => commit(g, [{ op: 'meter', kind: 'trace', key: run(g).map, set: v }])
const marks = (g: G, mark: string) => (here(g).sheet.def.cells ?? []).filter((m) => m.mark === mark)
const reports = (g: G, action: string) => g.state.reports.filter((r) => r.action === action)
const nodes = (g: G) => ext(g).graph[g.state.maps.at!.sheet]!.nodes
const reachable = (g: G): Set<string> => here(g).sheet.reachable({ x: at(g)[0], y: at(g)[1] })
const uses = (g: G): GridUse[] => nodeUses(g.k, g.state)

function go(g: G, p: [number, number]): void {
  const r = g.gridMove(p)
  if (r.status !== 'applied') throw new Error(`走不到 ${key(p)}：${r.reason}`)
}
const teleport = (g: G, p: [number, number]) => commit(g, [{ op: 'map.at', to: { map: run(g).map, sheet: g.state.maps.at!.sheet, x: p[0], y: p[1] } }])
const apply = (g: G, id: string, atId?: string) => g.commit(useNode(g.k, g.state, id, atId))

/** 開一趟：預設是自己去的那一趟（origin core、沒寫 traced：沒有追蹤度）。 */
function open(g: G, more: Rec = {}, kind: string = ACT_NET, origin: Origin = { by: 'core' }): void {
  g.launch(kind, { region: 'nx', ...BASE, ...more }, origin)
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

/** 站到遭遇節點旁邊、開戰。 */
function startFight(g: G): void {
  const foe = marks(g, 'f')[0]!
  const spot = ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).map(([dx, dy]) => [foe.at[0] + dx, foe.at[1] + dy] as [number, number]).find((p) => reachable(g).has(key(p)))!
  go(g, spot)
  g.commit(useNode(g.k, g.state, 'fight', foe.id))
}

/** 這一趟的訊號死角（第一個）。 */
const blindOf = (g: G) => {
  const sheet = g.state.maps.at!.sheet
  const id = ext(g).blind?.[sheet]?.[0]
  return id ? here(g).sheet.def.cells!.find((m) => m.id === id) : undefined
}
/** 把規則表的訊號死角機率寫成 chance（其餘照預設）。 */
const withBlind = (chance: number, more: Rec = {}): ContentPack => ({ id: `blind_${chance}`, content: { netrun_rule: [{ id: 'default', blind_spot_chance: chance, ...more }] } as unknown as ContentPack['content'] })

// ===================================================================================================================
// 一、誰有追蹤度
// ===================================================================================================================

describe('哪一趟有追蹤度：委託的內海段、沉船帶、或 setup.traced；其餘的 trace 區一律當成沒有', () => {
  it('tracedOf：face.net 一定有；origin.by 是 commission 或 wreck 有；setup.traced 為 true 有；其他（core、dive、director…）沒有', () => {
    expect(TRACED_ORIGINS).toEqual(['commission', 'wreck'])
    expect(tracedOf(ACT_FACE, { by: 'whatever' }, {})).toBe(true)
    expect(tracedOf(ACT_NET, { by: 'commission' }, {})).toBe(true)
    expect(tracedOf(ACT_NET, { by: 'wreck' }, {})).toBe(true)
    expect(tracedOf(ACT_NET, { by: 'core' }, { traced: true })).toBe(true)
    for (const by of ['core', 'dive', 'director', 'colony', 'test']) expect(tracedOf(ACT_NET, { by }, {}), by).toBe(false)
    expect(tracedOf(ACT_NET, { by: 'core' }, { traced: false })).toBe(false)
    expect(tracedOf(ACT_NET, { by: 'core' }, { traced: 'yes' })).toBe(false)
  })

  it('自己去的一趟（origin core、dive）：量表不開、view 的追蹤度是 null、peak 0；setup 寫 traced: true 才開（起點 0）', () => {
    for (const by of ['core', 'dive']) {
      const g = setup()
      open(g, {}, ACT_NET, { by })
      expect(hasMeter(g), by).toBe(false)
      expect(netrunView(g.k, g.state)!.trace, by).toMatchObject({ value: null, stage: null, peak: 0 })
      expect(run(g).peak).toBe(0)
    }
    const g = setup()
    open(g, { traced: true })
    expect(hasMeter(g) || trace(g) === 0).toBe(true)
    expect(netrunView(g.k, g.state)!.trace.value).toBe(0)
  })

  it('委託（origin commission、活動 face.net）與沉船帶（origin wreck）有追蹤度，起點照 setup.trace', () => {
    const face = setup({ commission: true })
    open(face, { trace: 12 }, ACT_FACE, COMMISSION)
    expect(trace(face)).toBe(12)
    expect(netrunView(face.k, face.state)!.trace.value).toBe(12)
    const com = setup()
    open(com, { trace: 7 }, ACT_NET, COMMISSION)
    expect(trace(com)).toBe(7)
    const wreck = setup()
    open(wreck, { trace: 40 }, ACT_NET, { by: 'wreck' })
    expect(trace(wreck)).toBe(40)
  })

  it('pressure: none 的區照舊沒有（和 traced 無關）；traced: true 寫在 none 區也不會有量表', () => {
    const g = setup({ content: [{ id: 'calm', content: { net_region: [{ ...NX(), id: 'calm', name: '平靜的網', pressure: 'none' }] } } as unknown as ContentPack] })
    open(g, { region: 'calm', traced: true })
    expect(netrunView(g.k, g.state)!.trace.value).toBeNull()
  })

  it('traced 要是布林：寫別的開不成', () => {
    const g = setup()
    expect(() => open(g, { traced: 1 })).toThrow(/traced/)
  })
})

// ===================================================================================================================
// 二、沒有追蹤度的一趟
// ===================================================================================================================

describe('沒有追蹤度的一趟：不加、不發門檻、不定位、下載與管理行動不加（但照做）', () => {
  it('十個探索回合：追蹤度一點不動、沒有門檻報告、沒有定位、閘門 DC 不 +2', () => {
    const g = setup()
    open(g)
    shuttle(g, 10)
    expect(run(g).round).toBe(10)
    expect(hasMeter(g)).toBe(false)
    expect(reports(g, 'netrun.trace')).toEqual([])
    expect(run(g).located).toBeUndefined()
    expect(ext(g).t30).toBeFalsy()
    expect(gateDc(g.k, ext(g))).toBe(ext(g).dc)
  })

  it('追蹤度的效果被拒（原因「這裡沒有追蹤度。」）；有追蹤度的一趟照收', () => {
    const g = setup()
    open(g)
    const res = g.k.effects.resolve([{ kind: 'trace', amount: 5 }], effectCtx(g.k, g.state, { source: 'ai' }))
    expect(res.changes).toEqual([])
    expect(JSON.stringify(res)).toContain('這裡沒有追蹤度。')
    const t = setup()
    open(t, { traced: true })
    expect(t.k.effects.resolve([{ kind: 'trace', amount: 5 }], effectCtx(t.k, t.state, { source: 'ai' })).changes).toEqual([{ op: 'meter', kind: 'trace', key: run(t).map, delta: 5 }])
  })

  it('下載：照樣要做三次、每次過一個探索回合，追蹤度不加、句子裡沒有「追蹤度」；做滿完成，結果的追蹤度是 0', () => {
    const g = setup()
    const ends: Rec[] = []
    g.k.hooks.on('activity.end', 'trace_scope_spy', ({ result }) => { ends.push(clone(result) as Rec) })
    open(g, { objective: { kind: 'download', turns: 3 } })
    const m = marks(g, 'a')[0]!
    go(g, m.at)
    expect(uses(g)).toEqual([{ id: 'download', name: '繼續下載（0／3）', block: null }])
    const r0 = run(g).round
    apply(g, 'download')
    expect(run(g)).toMatchObject({ round: r0 + 1, goal: { progress: 1 } })
    expect(g.state.reports.at(-1)!.outcome.summary).not.toContain('追蹤度')
    expect(JSON.stringify(g.state.reports.at(-1)!.narration ?? {})).not.toContain('追蹤度')
    apply(g, 'download')
    apply(g, 'download')
    expect(readRun(g.state)).toBeNull()
    expect(ends[0]).toMatchObject({ goal: true, trace: 0 })
  })

  it('擦痕跡：有主控的隊伍看得到、灰掉，原因說沒有追蹤度；做它會被擋（管理行動本身只在有追蹤度時才有意義）', () => {
    const g = setup()
    open(g)
    const wipe = freeUses(g.k, g.state).find((u) => u.id === 'wipe')!
    expect(wipe.block).toMatch(/沒有追蹤度/)
    expect(() => useNode(g.k, g.state, 'wipe')).toThrow(/沒有追蹤度/)
    const t = setup()
    open(t, { traced: true })
    expect(freeUses(t.k, t.state).find((u) => u.id === 'wipe')!.block).toBeNull()
  })

  it('警報節點（踩上去）：不加追蹤度，改叫出一隊巡邏的雜兵（多一個巡邏）；有追蹤度的一趟照舊 +10、不多巡邏', () => {
    const find = (g: G) => {
      const trap = ext(g).traps.l1!.find((t) => t.kind === 'net_alarm')!
      const around = ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).map(([dx, dy]) => [trap.at[0] + dx, trap.at[1] + dy] as [number, number]).find((p) => here(g).sheet.walkable(p[0], p[1]))!
      // 把察覺的檢定標成擲過了、沒看到，免得走近時多擲一次
      const traps = clone(ext(g).traps)
      for (const t of traps.l1!) t.checked = true
      commit(g, [{ op: 'map.ext', map: run(g).map, value: { ...clone(g.state.maps.instances[run(g).map]!.ext), net: { ...clone(ext(g)), traps } } }])
      teleport(g, around)
      return trap
    }
    const u = setup()
    open(u, { region: 'trappy' })
    const before = ext(u).patrols.length
    const trap = find(u)
    go(u, trap.at)
    expect(ext(u).patrols.length).toBe(before + 1)
    expect(ext(u).traps.l1!.find((t) => t.kind === 'net_alarm')!.used).toBe(true)
    expect(u.state.reports.at(-1)!.outcome.summary).toContain('踩到了警報節點')
    expect(u.state.reports.at(-1)!.outcome.summary).not.toContain('追蹤度')
    expect(hasMeter(u)).toBe(false)
    const t = setup()
    open(t, { region: 'trappy', traced: true })
    const tBefore = ext(t).patrols.length
    const trap2 = find(t)
    go(t, trap2.at)
    expect(trace(t)).toBe(10)
    expect(ext(t).patrols.length).toBe(tBefore)
  })

  it('一場戰鬥：開戰時沒有追蹤度（field.trace 沒有）、打完也沒有；有追蹤度的一趟帶著目前的追蹤度', async () => {
    const g = setup()
    open(g, { region: 'fighty', encounter: ['minion'] })
    startFight(g)
    expect(g.battle).toBeTruthy()
    expect(g.battle!.field.trace).toBeUndefined()
    playOut(g)
    await g.finishBattle()
    expect(hasMeter(g)).toBe(false)
    expect(reports(g, 'netrun.trace')).toEqual([])
    const t = setup()
    open(t, { region: 'fighty', encounter: ['minion'], traced: true, trace: 25 })
    startFight(t)
    expect(t.battle!.field.trace).toBe(25)
  })

  it('離開（登出）：沒有追蹤度，不加敵對值、結果沒有 hostility', () => {
    const g = setup()
    const ends: Rec[] = []
    g.k.hooks.on('activity.end', 'trace_scope_spy', ({ result }) => { ends.push(clone(result) as Rec) })
    open(g)
    shuttle(g, 4)
    g.commit(logout(g.k, g.state))
    expect(ends[0]!.hostility).toBeUndefined()
  })

  it('下一層：照走，沒有「追蹤度 +」的句子；也不會因為追蹤度而被定位', () => {
    const g = setup()
    open(g, { layers: ['a', 'b'] })
    const gate = marks(g, 'g')[0]!
    go(g, gate.at)
    g.commit(descend(g.k, g.state))
    expect(run(g).layer).toBe(1)
    shuttle(g, 6)
    for (const r of g.state.reports) expect(r.outcome.summary).not.toContain('追蹤度 +')
    expect(run(g).located).toBeUndefined()
  })
})

// ===================================================================================================================
// 三、訊號死角（追加 A）
// ===================================================================================================================

describe('訊號死角：有追蹤度的一趟每層 1/3 機率放一個，躲一下追蹤度 −10，一個點一趟只能用一次', () => {
  it('規則表 netrun_rule 的預設：blind_spot_chance 0.34、blind_spot_trace 10、blind_spot_delay 1；資料蓋得掉；格式檢查', () => {
    const g = setup()
    expect(netrunRules(g.k)).toMatchObject({ blind_spot_chance: 0.34, blind_spot_trace: 10, blind_spot_delay: 1 })
    const h = setup({ content: [withBlind(0.5, { blind_spot_trace: 20, blind_spot_delay: 2 })] })
    expect(netrunRules(h.k)).toMatchObject({ blind_spot_chance: 0.5, blind_spot_trace: 20, blind_spot_delay: 2 })
    expect(ruleProblems({ blind_spot_chance: 0.5, blind_spot_trace: 10, blind_spot_delay: 0 } as never)).toEqual([])
    expect(ruleProblems({ blind_spot_chance: 2 } as never).join()).toMatch(/blind_spot_chance/)
    expect(ruleProblems({ blind_spot_chance: -0.1 } as never).join()).toMatch(/blind_spot_chance/)
    expect(ruleProblems({ blind_spot_trace: 99 } as never).join()).toMatch(/blind_spot_trace/)
    expect(ruleProblems({ blind_spot_delay: 9 } as never).join()).toMatch(/blind_spot_delay/)
  })

  it('機率 1：有追蹤度的一趟每一層一個（休息點 r 那一種格子、名字「訊號死角」、記在 ext.net.blind）；沒有追蹤度的一趟不放', () => {
    const g = setup({ content: [withBlind(1)] })
    open(g, { traced: true, layers: ['a', 'b', 'c'] })
    expect(Object.keys(ext(g).blind ?? {})).toHaveLength(3)
    for (const sheet of run(g).layers) {
      const def = g.state.maps.instances[run(g).map]!.gen!.map.sheets.find((s) => s.id === sheet)!
      const blind = ext(g).blind![sheet]!
      expect(blind).toHaveLength(1)
      const cell = def.cells!.find((m) => m.id === blind[0])!
      expect(cell).toMatchObject({ mark: 'r', name: BLIND_NAME })
      // 休息點還在：這一層的 r 有兩個，一個是休息點、一個是訊號死角
      expect(def.cells!.filter((m) => m.mark === 'r')).toHaveLength(2)
    }
    const u = setup({ content: [withBlind(1)] })
    open(u, { layers: ['a', 'b'] })
    expect(ext(u).blind).toBeUndefined()
    expect(marks(u, 'r')).toHaveLength(1)
    // 委託與沉船帶（有追蹤度的）也放
    const face = setup({ commission: true, content: [withBlind(1)] })
    open(face, { layers: ['a'] }, ACT_FACE, COMMISSION)
    expect(Object.keys(ext(face).blind ?? {})).toHaveLength(1)
  })

  it('機率 0 不放；沒放的版面和改動前一樣（只有一個休息點）；放了的版面除了多一個格子，其餘一樣（同一個種子）', () => {
    let unchanged = 0
    for (let seed = 1; seed <= 20; seed++) {
      const none = setup({ content: [withBlind(0)] })
      open(none, { traced: true, seed, layers: ['a'] })
      expect(ext(none).blind).toBeUndefined()
      const dflt = setup()
      open(dflt, { traced: true, seed, layers: ['a'] })
      const norm = (map: { sheets: Array<{ id: string; layout: string[]; cells?: Array<{ id: string; at: number[]; mark: string; name?: string }> }> }, drop: Record<string, string[]>) => map.sheets.map((s) => {
        const layout = [...s.layout]
        const cells = (s.cells ?? []).filter((c) => {
          if (!(drop[s.id] ?? []).includes(c.id)) return true
          layout[c.at[1]!] = `${layout[c.at[1]!]!.slice(0, c.at[0])}.${layout[c.at[1]!]!.slice(c.at[0]! + 1)}`
          return false
        })
        // 標記的 id 是排好之後才編號的（拿掉一個之後後面的會往前補），所以比位置、記號與名字
        return { id: s.id, layout, cells: cells.map((c) => ({ at: c.at, mark: c.mark, name: c.name })).sort((a, b) => a.at[1]! - b.at[1]! || a.at[0]! - b.at[0]!) }
      })
      // 這一趟沒有放訊號死角：版面和機率 0 的那一份一模一樣（改動前的版面不變）；放了的，版面多一個格子（要多放一格有時會讓生成重新挖一次，所以不比其餘的格子）
      const placed = Object.keys(ext(dflt).blind ?? {}).length
      if (placed === 0) {
        expect(norm(clone(dflt.state.maps.instances[run(dflt).map]!.gen!.map), {}), `種子 ${seed}`).toEqual(norm(none.state.maps.instances[run(none).map]!.gen!.map, {}))
        unchanged += 1
      } else {
        for (const sheet of Object.keys(ext(dflt).blind!)) expect(ext(dflt).blind![sheet]).toHaveLength(1)
        const dropped = norm(clone(dflt.state.maps.instances[run(dflt).map]!.gen!.map), ext(dflt).blind!)
        expect(dropped.flatMap((x) => x.cells).filter((c) => c.name === BLIND_NAME)).toEqual([])
      }
    }
    expect(unchanged).toBeGreaterThan(5)
  })

  it('機率 0.34 大約三分之一的層有（五十個種子數一數落在 25%～45%）；同一個種子永遠一樣', () => {
    let have = 0
    let total = 0
    for (let seed = 1; seed <= 50; seed++) {
      const g = setup()
      open(g, { traced: true, seed, layers: ['a', 'b', 'c', 'd'] })
      have += Object.keys(ext(g).blind ?? {}).length
      total += 4
      const again = setup()
      open(again, { traced: true, seed, layers: ['a', 'b', 'c', 'd'] })
      expect(ext(again).blind).toEqual(ext(g).blind)
    }
    expect(have / total).toBeGreaterThan(0.25)
    expect(have / total).toBeLessThan(0.45)
  })

  it('站上去：只列「躲一下（追蹤度 −10）」（休息點的「短休」不在這裡）；躲一下過一個探索回合、追蹤度 −10、這個點淡掉；再用被擋', () => {
    const g = setup({ content: [withBlind(1)] })
    open(g, { traced: true, trace: 50 })
    const spot = blindOf(g)!
    go(g, spot.at)
    expect(uses(g)).toEqual([{ id: 'hide', name: '躲一下（追蹤度 −10）', block: null }])
    const r0 = run(g).round
    apply(g, 'hide')
    expect(run(g).round).toBe(r0 + 1)
    expect(trace(g)).toBe(40)
    expect(ext(g).used.l1).toContain(spot.id)
    expect(g.state.reports.at(-1)!.outcome.summary).toContain('訊號死角')
    expect(uses(g)[0]!.block).toMatch(/用過了/)
    expect(() => apply(g, 'hide')).toThrow(/用過了/)
    expect(trace(g)).toBe(40)
  })

  it('一個點一趟只能用一次：離開再回來還是淡的；下一層的是另一個點', () => {
    const g = setup({ content: [withBlind(1)] })
    open(g, { traced: true, trace: 50, layers: ['a', 'b'] })
    const spot = blindOf(g)!
    go(g, spot.at)
    apply(g, 'hide')
    const other = nodes(g).find((n) => key(n.at) !== key(spot.at) && reachable(g).has(key(n.at)))!
    go(g, other.at)
    go(g, spot.at)
    expect(uses(g)[0]!.block).toMatch(/用過了/)
    go(g, marks(g, 'g')[0]!.at)
    g.commit(descend(g.k, g.state))
    const spot2 = blindOf(g)!
    expect(g.state.maps.at!.sheet).toBe(run(g).layers[1])
    expect(ext(g).used[run(g).layers[1]!] ?? []).not.toContain(spot2.id)
    go(g, spot2.at)
    expect(uses(g)[0]!.block).toBeNull()
  })

  it('休息點照舊：站在真的休息點上是「短休」、一層一次；訊號死角用過不影響它', () => {
    const g = setup({ content: [withBlind(1)] })
    open(g, { traced: true, trace: 50 })
    const spot = blindOf(g)!
    const rest = marks(g, 'r').find((m) => m.id !== spot.id)!
    go(g, spot.at)
    apply(g, 'hide')
    go(g, rest.at)
    expect(uses(g).map((u) => u.id)).toEqual(['rest'])
    expect(uses(g)[0]!.block).toBeNull()
  })

  it('追蹤度壓到 0 以下夾在 −30；−10 的數字照規則表（blind_spot_trace 20 就 −20）', () => {
    const g = setup({ content: [withBlind(1, { blind_spot_trace: 20 })] })
    open(g, { traced: true, trace: 50 })
    go(g, blindOf(g)!.at)
    expect(uses(g)[0]!.name).toBe('躲一下（追蹤度 −20）')
    apply(g, 'hide')
    expect(trace(g)).toBe(30)
    const h = setup({ content: [withBlind(1)] })
    open(h, { traced: true, trace: -25 })
    go(h, blindOf(h)!.at)
    apply(h, 'hide')
    expect(trace(h)).toBe(-30)
  })

  it('被定位（倒數中）也能用：追蹤度還在 90 以上時倒數另外延後 1 個探索回合（這個回合本身讓倒數少一，所以倒數不變）；壓回 90 以下定位取消', () => {
    const g = setup({ content: [withBlind(1)] })
    open(g, { traced: true, trace: 50 })
    const spot = blindOf(g)!
    go(g, spot.at)
    setTrace(g, 100)
    expect(run(g).located).toBe(3)
    apply(g, 'hide')
    expect(trace(g)).toBe(90)
    expect(run(g).located).toBe(3)
    expect(g.state.reports.at(-1)!.outcome.summary + JSON.stringify(g.state.reports.at(-1)!.narration ?? {})).toContain('延後')
    // 對照：走去別的節點（沒有延後）倒數少一
    const h = setup({ content: [withBlind(1)] })
    open(h, { traced: true, trace: 50 })
    setTrace(h, 100)
    shuttle(h, 1)
    expect(run(h).located).toBe(2)
    // 壓回 90 以下：定位取消
    const c = setup({ content: [withBlind(1)] })
    open(c, { traced: true, trace: 50 })
    go(c, blindOf(c)!.at)
    setTrace(c, 95)
    expect(run(c).located).toBe(3)
    apply(c, 'hide')
    expect(trace(c)).toBe(85)
    expect(run(c).located).toBeUndefined()
  })

  it('blind_spot_delay 0：被定位時躲一下不延後（倒數照少一）', () => {
    const g = setup({ content: [withBlind(1, { blind_spot_delay: 0 })] })
    open(g, { traced: true, trace: 50 })
    go(g, blindOf(g)!.at)
    setTrace(g, 100)
    apply(g, 'hide')
    expect(run(g).located).toBe(2)
  })

  it('戰鬥中灰掉（和別的節點一樣）：站在訊號死角上、狀態裡有一場戰鬥時，躲一下的 block 有原因', () => {
    const g = setup({ content: [withBlind(1)] })
    open(g, { traced: true, trace: 50 })
    go(g, blindOf(g)!.at)
    expect(uses(g)[0]!.block).toBeNull()
    const fighting = clone(g.state)
    fighting.battle = { mode: 'net' } as never
    expect(nodeUses(g.k, fighting)[0]).toMatchObject({ id: 'hide', block: expect.stringContaining('戰鬥') })
  })

  it('存檔再讀：用過的點、ext.net.blind 都帶著，接著用得出一樣的結果', () => {
    const g = setup({ content: [withBlind(1)] })
    open(g, { traced: true, trace: 50 })
    const spot = blindOf(g)!
    go(g, spot.at)
    apply(g, 'hide')
    const saved = JSON.stringify(g.state)
    const back = JSON.parse(saved) as typeof g.state
    expect(netExt(back, readRun(back)!.map)!.blind).toEqual(ext(g).blind)
    expect(netExt(back, readRun(back)!.map)!.used.l1).toContain(spot.id)
  })
})

// ===================================================================================================================
// 四、用物品降追蹤度（追加 B，探索端）
// ===================================================================================================================

describe('用物品降追蹤度（雜訊包）：誰都能用、探索時是一個動作；沒有追蹤度的地方灰掉', () => {
  it('清單：背包裡有雜訊包就列「用雜訊包（追蹤度 -10）」（沒有主控也有）；回填包這種不是降追蹤度的不列；沒有物品就沒有', () => {
    const g = setup({ master: false, items: [{ id: 'it_noise', qty: 2 }, { id: 'it_ram', qty: 1 }] })
    open(g, { traced: true, trace: 50 })
    expect(freeUses(g.k, g.state)).toEqual([{ id: 'item:it_noise', name: '用雜訊包（追蹤度 -10）', block: null }])
    const none = setup({ master: false })
    open(none, { traced: true, trace: 50 })
    expect(freeUses(none.k, none.state)).toEqual([])
  })

  it('用一個：追蹤度 −10、用掉一份、不花探索回合（和擦痕跡一樣是一個動作）；站在哪一格都能用', () => {
    const g = setup({ master: false, items: [{ id: 'it_noise', qty: 2 }] })
    open(g, { traced: true, trace: 50 })
    const r0 = run(g).round
    apply(g, 'item:it_noise')
    expect(trace(g)).toBe(40)
    expect(run(g).round).toBe(r0)
    expect(g.state.inventory.find((s) => s.id === 'it_noise')?.qty).toBe(1)
    expect(g.state.reports.at(-1)!.outcome.summary).toContain('雜訊包')
    shuttle(g, 1)
    apply(g, 'item:it_noise')
    expect(trace(g)).toBe(30)
    expect(g.state.inventory.find((s) => s.id === 'it_noise')).toBeUndefined()
    expect(() => apply(g, 'item:it_noise')).toThrow(/沒有這樣的東西/)
  })

  it('沒有追蹤度的一趟：灰掉、原因「這裡沒有追蹤度。」；硬做被擋、東西不扣', () => {
    const g = setup({ master: false, items: [{ id: 'it_noise', qty: 1 }] })
    open(g)
    expect(freeUses(g.k, g.state)).toEqual([{ id: 'item:it_noise', name: '用雜訊包（追蹤度 -10）', block: '這裡沒有追蹤度。' }])
    expect(() => apply(g, 'item:it_noise')).toThrow('這裡沒有追蹤度。')
    expect(g.state.inventory.find((s) => s.id === 'it_noise')?.qty).toBe(1)
  })

  it('追蹤度壓回 90 以下：定位取消（和擦痕跡一樣走門檻的收尾）', () => {
    const g = setup({ master: false, items: [{ id: 'it_noise', qty: 1 }] })
    open(g, { traced: true, trace: 50 })
    setTrace(g, 95)
    expect(run(g).located).toBe(3)
    apply(g, 'item:it_noise')
    expect(trace(g)).toBe(85)
    expect(run(g).located).toBeUndefined()
  })
})

// ===================================================================================================================
// 五、事件條件讀得到委託子網的追蹤度（追加 C）
// ===================================================================================================================

describe('事件條件：量表條件 { kind: trace, min, max } 讀現在這一趟的追蹤度（委託的子網有、自己去挖的沒有）', () => {
  const cond = (g: G, min: number, max: number): boolean => g.k.conditions.test({ kind: 'trace', min, max }, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })

  it('委託的子網：追蹤度 30～59 才成立（cm_net_trace30 的條件）、60～89、90 以上各自成立', () => {
    const g = setup({ commission: true })
    open(g, { trace: 10 }, ACT_FACE, COMMISSION)
    expect(cond(g, 30, 59)).toBe(false)
    setTrace(g, 30)
    expect(cond(g, 30, 59)).toBe(true)
    expect(cond(g, 60, 89)).toBe(false)
    setTrace(g, 75)
    expect(cond(g, 30, 59)).toBe(false)
    expect(cond(g, 60, 89)).toBe(true)
    setTrace(g, 95)
    expect(cond(g, 90, 100)).toBe(true)
  })

  it('自己去挖的子網沒有追蹤度：條件讀到的是量表的起始值 0，三道門檻的事件都不會成立', () => {
    const g = setup()
    open(g)
    expect(cond(g, 30, 59)).toBe(false)
    expect(cond(g, 60, 89)).toBe(false)
    expect(cond(g, 90, 100)).toBe(false)
  })

  it('trigger：自己去的那一趟進每一層的第一步帶 enter_floor（where 的 face、region、layer）；委託的內海段目前不帶（見回報）', () => {
    const own = setup()
    open(own, { layers: ['staff', 'core'] })
    const n = nodes(own).filter((p) => reachable(own).has(key(p.at)) && key(p.at) !== key(at(own)))[0]!
    const before = own.state.reports.length
    go(own, n.at)
    const triggers = own.state.reports.slice(before).flatMap((r) => r.triggers ?? [])
    expect(triggers.map((t) => t.point)).toEqual(['enter_floor'])
    const face = setup({ commission: true })
    open(face, { layers: ['staff'] }, ACT_FACE, COMMISSION)
    const m = nodes(face).filter((p) => reachable(face).has(key(p.at)) && key(p.at) !== key(at(face)))[0]!
    const b2 = face.state.reports.length
    go(face, m.at)
    expect(face.state.reports.slice(b2).flatMap((r) => r.triggers ?? [])).toEqual([])
  })
})
