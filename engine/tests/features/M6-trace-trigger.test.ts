// 驗收測試：dev/work/M6-trace-trigger.md（cpp-feature）。觸發點 trace：追蹤度往上跨過 30、60、90 的那一刻各一次（EVENTS 3.1 節；EVENTS_CITY cm_net_trace30／60／90）。
// 讀法與回報見 dev/work/M6-trace-trigger.md 的回報；內容是測試自帶的最小假資料，不讀 engine/data。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, Origin, Report } from '../../src'
import { gridHere, meterOf } from '../../src'
import { directorFeature, directorOf } from '../../src/features/director'
import { enemiesFeature } from '../../src/features/enemies'
import { exploreFeature } from '../../src/features/explore'
import { ACT_FACE, ACT_NET, netExt, netrunFeature, readRun, useNode } from '../../src/features/netrun'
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
    net_region: [NX({ rest: [1, 1], archive: [1, 1] }), { ...NX({ rest: [1, 1], archive: [1, 1] }), id: 'wreckish', name: '沉船', pursuit: false }, { ...NX({ rest: [1, 1], foe: [1, 1] }), id: 'fighty', name: '有人守的網' }],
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
      allow: ['commit:fake.', 'commit:event.', 'event.', 'battle.', 'commit:battle.', 'chain:battle_end', 'grid.', 'commit:grid.', 'commit:defeat.'],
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

const commit = (g: G, changes: Change[], action = 'netrun.test'): Report[] => g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const run = (g: G) => readRun(g.state)!
const ext = (g: G) => netExt(g.state, run(g).map)!
const trace = (g: G) => meterOf(g.k, g.state, 'trace', run(g).map)
const setTrace = (g: G, v: number): Report[] => commit(g, [{ op: 'meter', kind: 'trace', key: run(g).map, set: v }])

/** 開一趟：預設是委託的內海段（有追蹤度）。 */
function open(g: G, more: Rec = {}, kind: string = ACT_FACE, origin: Origin = COMMISSION): void {
  g.launch(kind, { region: 'nx', ...BASE, ...more }, origin)
}
/** 這幾份報告帶的 trace 觸發點（門檻的值，依序）。 */
const traces = (rs: Report[]): number[] => rs.flatMap((r) => r.triggers ?? []).filter((t) => t.point === 'trace').map((t) => (t.where as Rec).trace as number)
const allTriggers = (rs: Report[]) => rs.flatMap((r) => r.triggers ?? [])

// ===================================================================================================================
// 一、委託的子網：各道門檻的那一刻
// ===================================================================================================================

describe('trace 觸發點：委託的內海段，追蹤度往上跨過 30、60、90 各發一次', () => {
  it('25→35 發一個 trace（where.trace 30，其餘的 where 照這一趟）；再 35→65 發 60；同一趟再掉回 20、又上 35 不再發 30', () => {
    const g = setup({ commission: true })
    open(g, { trace: 25 })
    expect(setTrace(g, 28).flatMap((r) => r.triggers ?? [])).toEqual([])
    const r1 = setTrace(g, 35)
    expect(traces(r1)).toEqual([30])
    const t = allTriggers(r1).find((x) => x.point === 'trace')!
    expect(t.where).toMatchObject({ face: 'net', region: 'nx', trace: 30 })
    expect(typeof (t.where as Rec).layer).toBe('string')
    const r2 = setTrace(g, 65)
    expect(traces(r2)).toEqual([60])
    // 60 同時是 pressure 那一份（原本的 pressure 觸發點照舊，在 trace 之前）
    expect(allTriggers(r2).map((x) => x.point)).toEqual(['pressure', 'trace'])
    setTrace(g, 20)
    expect(traces(setTrace(g, 35))).toEqual([])
    expect(traces(setTrace(g, 70))).toEqual([])
    expect(ext(g)).toMatchObject({ t30: true, t60: true })
  })

  it('一步 25→95：30、60、90 三個，由低到高；定位的倒數照舊；之後降下來再上去不再發 90', () => {
    const g = setup({ commission: true })
    open(g, { trace: 25 })
    const rs = setTrace(g, 95)
    expect(traces(rs)).toEqual([30, 60, 90])
    expect(allTriggers(rs).map((x) => x.point)).toEqual(['pressure', 'trace', 'trace', 'trace'])
    expect(run(g).located).toBeGreaterThan(0)
    expect(ext(g).t90).toBe(true)
    setTrace(g, 50)
    expect(run(g).located).toBeUndefined()
    expect(traces(setTrace(g, 99))).toEqual([])
    // 倒數又重新開始（行為照舊），但 trace 觸發點只發過那一次
    expect(run(g).located).toBeGreaterThan(0)
  })

  it('一步 55→65：只發 60；65→95：只發 90', () => {
    const g = setup({ commission: true })
    open(g, { trace: 25 })
    setTrace(g, 55)
    expect(traces(setTrace(g, 65))).toEqual([60])
    expect(traces(setTrace(g, 95))).toEqual([90])
  })

  it('沒跨門檻的委託趟：報告的 triggers 與改動前一樣（沒有 trace、也沒有多出來的報告）', () => {
    const g = setup({ commission: true })
    open(g, { trace: 5 })
    const before = g.state.reports.length
    const rs = setTrace(g, 20)
    expect(g.state.reports.length).toBe(before + rs.length)
    expect(rs.map((r) => r.action)).toEqual(['netrun.test'])
    expect(allTriggers(rs)).toEqual([])
  })

  it('setup 的門檻值照規則表（t1／t2／t3）：改規則表之後 trace 的 where 是新的門檻值', () => {
    const g = setup({
      commission: true,
      content: [{ id: 'rules_t', content: { netrun_rule: [{ id: 'default', t1: 20, t2: 50, t3: 80 }] } as unknown as ContentPack['content'] }],
    })
    open(g, { trace: 5 })
    expect(traces(setTrace(g, 85))).toEqual([20, 50, 80])
  })
})

// ===================================================================================================================
// 二、沉船帶與沒有追蹤度的趟
// ===================================================================================================================

describe('trace 觸發點：沉船帶也發（沒有 pursuit、沒有 located）；沒有追蹤度的趟不發', () => {
  it('沉船帶（pursuit: false）：起點 40 的第一份門檻報告帶 30；之後 40→65 發 60、65→95 發 90；沒有 pressure、沒有 located', () => {
    const g = setup()
    open(g, { region: 'wreckish', trace: 40 }, ACT_NET, { by: 'wreck' })
    expect(trace(g)).toBe(40)
    // 起點 40 已經在 30 以上：開趟之後第一個報告就記 t30、發 30（沿用 t30 旗標的算法，見回報）
    expect(ext(g).t30).toBe(true)
    const r1 = setTrace(g, 65)
    expect(traces(r1)).toEqual([60])
    expect(allTriggers(r1).map((x) => x.point)).toEqual(['trace'])
    const r2 = setTrace(g, 95)
    expect(traces(r2)).toEqual([90])
    expect(allTriggers(r2).map((x) => x.point)).toEqual(['trace'])
    expect(run(g).located).toBeUndefined()
    expect(ext(g)).toMatchObject({ t30: true, t60: true, t90: true })
    setTrace(g, 10)
    expect(traces(setTrace(g, 95))).toEqual([])
  })

  it('沉船帶：t90 另有旗標，不靠 located：一步 35→95 發 60、90（30 在開趟時已發）', () => {
    const g = setup()
    open(g, { region: 'wreckish', trace: 35 }, ACT_NET, { by: 'wreck' })
    expect(traces(setTrace(g, 95))).toEqual([60, 90])
  })

  it('自己挖的子網（origin core、沒有追蹤度）：怎麼調量表都不發', () => {
    const g = setup()
    open(g, {}, ACT_NET, { by: 'core' })
    for (const v of [35, 65, 95]) expect(allTriggers(setTrace(g, v))).toEqual([])
    expect(ext(g).t30).toBeUndefined()
  })

  it('沒有追蹤度的趟（非委託的固定子網、迷宮那一類）同樣不發', () => {
    const g = setup()
    open(g, {}, ACT_NET, { by: 'maze', ref: 'm1' })
    for (const v of [35, 65, 95]) expect(allTriggers(setTrace(g, v))).toEqual([])
  })
})

// ===================================================================================================================
// 二之二、戰鬥裡跨過門檻
// ===================================================================================================================

describe('trace 觸發點：戰鬥裡追蹤度跨過門檻（戰鬥中只改場地上的數字，打完寫回量表之後才結算）', () => {
  it('委託的網路戰鬥：戰鬥中不發；打完寫回量表之後那一份門檻報告各發一次', async () => {
    const g = setup({ commission: true })
    open(g, { region: 'fighty', encounter: ['minion'], trace: 24 })
    const here = gridHere(g.k, g.state)!
    const foe = (here.sheet.def.cells ?? []).filter((m) => m.mark === 'f')[0]!
    const reach = here.sheet.reachable({ x: g.state.maps.at!.x, y: g.state.maps.at!.y })
    const spot = ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).map(([dx, dy]) => [foe.at[0] + dx, foe.at[1] + dy] as [number, number]).find((p) => reach.has(`${p[0]},${p[1]}`))!
    expect(g.gridMove(spot).status).toBe('applied')
    g.commit(useNode(g.k, g.state, 'fight', foe.id))
    expect(g.battle!.field.trace).toBe(24)
    // 戰鬥裡一口氣加到 65（同時跨過 30 與 60；場地上的數字，量表要等打完才寫回）
    g.battle!.field.trace = 65
    const from = g.state.reports.length
    playOut(g)
    // 戰鬥中（結算之前）沒有 trace 觸發點
    expect(traces(g.state.reports.slice(from))).toEqual([])
    await g.finishBattle()
    expect(trace(g)).toBeGreaterThanOrEqual(65)
    // 戰後那一份門檻報告：30、60 各一次、由低到高（戰鬥裡的增援是場地上自己的 t30／t60，不是這個觸發點）
    expect(traces(g.state.reports.slice(from))).toEqual([30, 60])
    // 打完之後再補一份報告：已經發過的不再發
    expect(traces(setTrace(g, trace(g)))).toEqual([])
  })
})

// ===================================================================================================================
// 三、導演會擲到（一件測試事件：requires 追蹤度、觸發點 trace）
// ===================================================================================================================

const EVENT_EXT = 'trace_event_stub'
/** 事件視窗的替身（導演放行時開它；放行之後 close 掉才擲得到下一件）。 */
const EVENT_STUB: Feature = {
  id: 'trace_event_stub',
  install(k) {
    k.activity.define({
      kind: 'event', owner: 'trace_event_stub', order: 30,
      active: (s) => (s.ext[EVENT_EXT] ? { id: 'ev1', label: '事件視窗' } : null),
      allow: ['commit:event.', 'commit:test.'],
      reason: () => '先回應事件。',
      start(_k, state, setup, origin) {
        return [{ kind: 'event', action: 'event.start', location: { ...state.location }, party: [], timeline: [], changes: [{ op: 'ext', key: EVENT_EXT, value: { setup, origin } }], outcome: { result: 'open', summary: '事件視窗開了。' } }]
      },
    })
  },
}
const SCOPE = { id: 'commission', triggers: { stage: 0.3, pressure: 0, trace: 1 }, events_as: { pressure: 'stage' }, cooldown_hours: 0, repeat_days: 0, in_commission: true, unique_in_commission: true, lost: 'drop' }
const traceEv = (id: string, min: number, max: number, at: number): Rec => ({ id, scope: 'commission', triggers: ['trace'], requires: { kind: 'trace', min, max }, text: `追蹤度 ${at}。`, weight: 4, repeat_days: 0 })
const DIRECTOR_PACK: ContentPack = {
  id: 'trace_director', content: { event_scope: [SCOPE], event: [traceEv('ev_t30', 30, 59, 30), traceEv('ev_t60', 60, 89, 60), traceEv('ev_t90', 90, 100, 90)] } as unknown as ContentPack['content'],
}
const FEATURES_D = [directorFeature, EVENT_STUB, ...FEATURES]

function withDirector() {
  const c1 = makeActor({ id: 'c1', name: '同伴1', role: 'companion', attrs: { intellect: 10, charm: 10, resolve: 10, reflex: 10 } as never, skills: { interface: 1, stealth: 1 }, ext: { testdeck: 1 } })
  const pc = { attrs: { intellect: 14, charm: 14, resolve: 14, reflex: 14 }, skills: { interface: 4, stealth: 3 }, ext: { testdeck: 1, paths: [{ path: 'netrunner', tier: 2 }] } }
  const t = makeGame({ seed: 5, features: FEATURES_D, content: [PACK, DIRECTOR_PACK], pc: pc as never, actors: [c1] })
  commit(t.game, [{ op: 'ext', key: 'fake_commission', value: 1 }])
  return t.game
}
const opened = (g: G): string | null => ((g.state.ext[EVENT_EXT] as { setup: { event: string } } | undefined)?.setup.event ?? null)
const closeEvent = (g: G): void => void commit(g, [{ op: 'ext', key: EVENT_EXT, value: null }], 'event.close')

describe('導演：trace 觸發點會擲到 requires 追蹤度的事件（委託範圍、機率 1）', () => {
  it('25→35：放行追蹤度 30～59 的那一件；35→65：換成 60～89 的那一件；掉回去又上來不再發', () => {
    const g = withDirector()
    open(g, { trace: 25 })
    setTrace(g, 35)
    expect(opened(g)).toBe('ev_t30')
    expect(directorOf(g.state).in_commission?.events).toEqual(['ev_t30'])
    closeEvent(g)
    setTrace(g, 65)
    expect(opened(g)).toBe('ev_t60')
    closeEvent(g)
    setTrace(g, 20)
    setTrace(g, 40)
    expect(opened(g)).toBeNull()
  })

  it('一步 25→95：三個觸發點，requires 只讓 90 以上那一件成立（同一範圍一回合最多一件）', () => {
    const g = withDirector()
    open(g, { trace: 25 })
    setTrace(g, 95)
    expect(opened(g)).toBe('ev_t90')
  })
})
