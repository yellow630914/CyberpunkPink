// M6 收尾邊界（cpp-tester-boundary）：追蹤度的門檻與跨越觸發（EVENTS 3.1 節 trace 一列；不變式 1198～1201；CYBERSPACE 8.1、8.5）。
// 假資料與開趟的寫法抄自 tests/features/M6-trace-trigger.test.ts（測試檔之間不互相 import）。
//
// | # | 數值或條件 | 範圍 | 出處 | 測的點 |
// |---|---|---|---|---|
// | T1 | 門檻 t1／t2／t3 | 30／60／90；往上「跨過」的那一刻（舊 < 門檻 ≤ 新） | EVENTS 3.1；不變式 1198 | 29→30、30→31、29→29、0→29、59→60、89→90、90→100 |
// | T2 | 量表範圍 | 追蹤度 −30～100（netrun 的量表定義：min −30，擦痕跡可以壓到負的） | netrun/index.ts 的 meters.define；CYBERSPACE 8.5 | set 100、101、150、−1、−30、−31 |
// | T3 | 同一趟一道門檻一次 | 掉回去再上來不再發 | 不變式 1199 | 性質：任意一串 set（0～130） |
// | T4 | 只有有追蹤度的趟 | 委託的內海段、沉船帶有；自己挖的、沉溺區沒有 | 不變式 1200；CYBERSPACE 8.1 | 性質：自己挖的那一趟任意一串都不發 |
// | T5 | 門檻值改了（規則表） | where.trace 照新值 | 不變式 1198 | （已由 M6-trace-trigger 測過，這裡不重複） |

import { describe, expect, it, vi } from 'vitest'
import fc from 'fast-check'
import type { Change, ContentPack, Feature, Origin, Report } from '../../src'
import { meterOf } from '../../src'
import { enemiesFeature } from '../../src/features/enemies'
import { exploreFeature } from '../../src/features/explore'
import { ACT_FACE, ACT_NET, netExt, netrunFeature, readRun } from '../../src/features/netrun'
import { TEST_ACTIVITY, TEST_NET_COMBAT, makeActor, makeGame, netWeapon } from '../../src/testkit'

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


vi.setConfig({ testTimeout: 60_000 })
const T = [30, 60, 90]

describe('邊界 T1、T2：門檻的那一點與量表的上下限（委託的內海段）', () => {
  it('起點 0：29 不發、29→30 發 30（等於門檻就算跨過）、30→31 不再發', () => {
    const g = setup()
    open(g, { trace: 0 })
    expect(traces(setTrace(g, 29))).toEqual([])
    expect(traces(setTrace(g, 30))).toEqual([30])
    expect(traces(setTrace(g, 31))).toEqual([])
  })
  it('59→60 發 60、89→90 發 90、90→100 不再發', () => {
    const g = setup()
    open(g, { trace: 0 })
    setTrace(g, 59)
    expect(traces(setTrace(g, 60))).toEqual([60])
    setTrace(g, 89)
    expect(traces(setTrace(g, 90))).toEqual([90])
    expect(traces(setTrace(g, 100))).toEqual([])
  })
  it('量表 −30～100：set 101、150 都是 100；−1、−30 照存、−31 是 −30；一步 0→150 三道門檻各一次；從 −30 一步到 30 也發 30', () => {
    const g = setup()
    open(g, { trace: 0 })
    expect(traces(setTrace(g, 150))).toEqual(T)
    expect(trace(g)).toBe(100)
    setTrace(g, 101)
    expect(trace(g)).toBe(100)
    expect([-1, -30, -31].map((v) => (setTrace(g, v), trace(g)))).toEqual([-1, -30, -30])
    const g2 = setup()
    open(g2, { trace: 0 })
    setTrace(g2, -31)
    expect(traces(setTrace(g2, 30))).toEqual([30])
  })
  it('同一個值再寫一次（29→29、0→0）不發、不多報告', () => {
    const g = setup()
    open(g, { trace: 0 })
    setTrace(g, 29)
    expect(allTriggers(setTrace(g, 29))).toEqual([])
  })
})

describe('邊界 T3、T4：性質', () => {
  it('性質（委託的內海段，起點 0～29）：任意一串 set（−40～130）之後，每道門檻發的次數 ＝ 量表的歷史最高有沒有到它（0 或 1）；同一份報告裡由低到高', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 29 }), fc.array(fc.integer({ min: -40, max: 130 }), { minLength: 1, maxLength: 12 }), (start, seq) => {
      const g = setup()
      open(g, { trace: start })
      const fired: number[] = []
      let peak = start
      for (const v of seq) {
        const got = traces(setTrace(g, v))
        expect([...got].sort((a, b) => a - b)).toEqual(got)
        fired.push(...got)
        peak = Math.max(peak, Math.min(100, Math.max(-30, v)))
        expect(trace(g)).toBe(Math.min(100, Math.max(-30, v)))
      }
      expect(fired).toEqual(T.filter((t) => peak >= t))
    }), { numRuns: 40 })
  })
  it('性質（沉船帶，pursuit: false，起點 0～29）：一樣每道門檻最多一次；從來沒有 pressure、沒有 located', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 29 }), fc.array(fc.integer({ min: 0, max: 120 }), { minLength: 1, maxLength: 10 }), (start, seq) => {
      const g = setup()
      open(g, { region: 'wreckish', trace: start }, ACT_NET, { by: 'wreck' })
      const fired: number[] = []
      let peak = start
      for (const v of seq) {
        const rs = setTrace(g, v)
        fired.push(...traces(rs))
        expect(allTriggers(rs).map((t) => t.point).filter((p) => p !== 'trace')).toEqual([])
        expect(run(g).located).toBeUndefined()
        peak = Math.max(peak, Math.min(100, v))
      }
      expect(fired).toEqual(T.filter((t) => peak >= t))
    }), { numRuns: 30 })
  })
  it('性質（自己挖的子網，origin core）：任意一串都沒有 trace 觸發點、也不記 t30／t60／t90', () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 120 }), { minLength: 1, maxLength: 10 }), (seq) => {
      const g = setup()
      open(g, {}, ACT_NET, { by: 'core' })
      for (const v of seq) expect(traces(setTrace(g, v))).toEqual([])
      expect(ext(g)).not.toHaveProperty('t30')
      expect(ext(g)).not.toHaveProperty('t60')
      expect(ext(g)).not.toHaveProperty('t90')
    }), { numRuns: 20 })
  })
})
