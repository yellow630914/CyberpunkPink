// 驗收測試：dev/work/M7-district-street.md（cpp-feature）。區域狀態接到街上：敵對值的倍率、閘門的掃描與鎮溺隊清查、事件的權重、豔名、直播的觀眾、發文的觸及。
// 規格：DOWNTIME 6.2 節（臨檢、戒嚴、火拼、抗議、斷電、祭典、降流、鎮溺隊清查、掃蕩）；EQUIPMENT 6.3 節；dev/adr/0025；不變式 1506～1508。
// 內容用測試自帶的最小假資料（weight 不寫＝不會被每週隨機抽到）；狀態用核心的變更 district.add 直接加上去（每一筆從現在起 72 小時）。
// 做完搬到 engine/tests/features/M7-district-street.test.ts（import 的相對路徑不變）。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Effect, GameState, Kernel, ReportDraft } from '../../src'
import { effectCtx, meterOf, toMinutes } from '../../src'
import { arrive } from '../../src/features/world'
import { board } from '../../src/features/transit'
import { planPerson, readScanSetup } from '../../src/features/security'
import { eventWeight } from '../../src/features/director'
import { livePreview } from '../../src/features/live'
import type { SocialSource as Source } from '../../src/features/social'
import { numbersOf, socialRules } from '../../src/features/social'
import { makeWorldGame, testWorld } from '../../src/testkit'

type Rec = Record<string, unknown>
const ST = (id: string, name: string, more: Rec): Rec => ({ id, name, text: `${name}的一句話。`, days: [1, 5], ...more })
const STATES: ContentPack = {
  id: 'ds_street',
  content: {
    district_state: [
      ST('t_check', '臨檢', { scan: 1, hostility_mult: 1.5 }),
      ST('t_law', '戒嚴', { scan: 2 }),
      ST('t_calm', '鬆懈', { scan: -1 }),
      ST('t_sweep', '清查', { sink_check: 60 }),
      ST('t_war', '火拼', { events: [{ mult: 2, scopes: ['street'] }] }),
      ST('t_pick', '扒手', { events: [{ mult: 3, tags: ['pickpocket'] }] }),
      ST('t_fest', '祭典', { fame_mult: 1.5 }),
      ST('t_protest', '抗議', { live_audience: 1.3 }),
      ST('t_throttle', '降流', { reach_mult: 0.5, live_audience: 0.7 }),
      ST('t_boost', '熱潮', { reach_mult: 2 }),
    ] as never,
  },
}

type G = ReturnType<typeof makeWorldGame>['game']
const mk = (o: { world?: ContentPack; pc?: Rec } = {}): G => {
  const { game } = makeWorldGame({ content: [STATES], ...(o.world ? { world: o.world } : {}), ...(o.pc ? { pc: o.pc as never } : {}), patch: { money: { cred: 500, cash: 300 } } })
  game.commit(arrive(game.k, game.state, 'tw_market', 'E1'))
  return game
}
const put = (g: { k: Kernel; state: GameState }, state: string, district: string, o: { hours?: number; blocks?: string[] } = {}): void => {
  const from = toMinutes(g.state.time)
  g.k.changes.applyAll(g.state, [{ op: 'district.add', inst: { state, district, from, until: from + (o.hours ?? 72) * 60, source: 'test', ...(o.blocks ? { blocks: o.blocks } : {}) } }])
}
const apply = (g: G, effects: Effect[]): void => {
  const ctx = effectCtx(g.k, g.state, { source: 'builtin' })
  expect(g.k.effects.validate(effects, ctx)).toEqual([])
  const res = g.k.effects.resolve(effects, ctx)
  expect(res.errors).toEqual([])
  g.commit({ kind: 'system', action: 'test.effect', location: {}, party: [], timeline: [], changes: res.changes, outcome: { result: 'ok', summary: '效果。' } } as ReportDraft)
}
const launchOf = (d: ReportDraft) => (d as ReportDraft & { launch?: Array<{ kind: string; setup: Rec }> }).launch?.[0]

describe('M7-district-street：敵對值（1506）', () => {
  it('往上加的敵對值乘主角所在的地方的 hostility_mult；往下不乘', () => {
    const g = mk()
    apply(g, [{ kind: 'hostility', key: 'f_gang', amount: 4 }])
    expect(meterOf(g.k, g.state, 'hostility', 'f_gang')).toBe(4)
    put(g, 't_check', 'tw_hive')
    apply(g, [{ kind: 'hostility', key: 'f_gang', amount: 4 }])
    expect(meterOf(g.k, g.state, 'hostility', 'f_gang')).toBe(10)
    apply(g, [{ kind: 'hostility', key: 'f_gang', amount: -2 }])
    expect(meterOf(g.k, g.state, 'hostility', 'f_gang')).toBe(8)
  })

  it('別區的臨檢不乘', () => {
    const g = mk()
    put(g, 't_check', 'tw_rust')
    apply(g, [{ kind: 'hostility', key: 'f_gang', amount: 4 }])
    expect(meterOf(g.k, g.state, 'hostility', 'f_gang')).toBe(4)
  })
})

describe('M7-district-street：閘門的掃描與清查（1507）', () => {
  const atStation = (g: G) => g.commit(arrive(g.k, g.state, 'tw_market', 'F3'))
  const go = (g: G) => board(g.k, g.state, { line: 'tw_metro', pay: 'cred' })

  it('線沒有掃描、也沒有區域狀態：直接上車（沒有 launch）', () => {
    const g = mk()
    atStation(g)
    expect(launchOf(go(g))).toBeUndefined()
  })

  it('臨檢 scan +1：那一站的閘門掃描強度 1（線的 scan 0 加上去）', () => {
    const g = mk()
    atStation(g)
    put(g, 't_check', 'tw_hive')
    const l = launchOf(go(g))
    expect(l?.kind).toBe('scan')
    expect(l?.setup.strength).toBe(1)
  })

  it('強度夾在 0～3：線 scan 2 加戒嚴 +2 是 3；線 scan 1 加鬆懈 −1 是 0（不掃）', () => {
    const w = testWorld()
    const line = (w.content.transit_line as unknown as Rec[]).find((l) => l.id === 'tw_metro')!
    line.scan = 2
    const g = mk({ world: w })
    atStation(g)
    put(g, 't_law', 'tw_hive')
    expect(launchOf(go(g))?.setup.strength).toBe(3)
    const w2 = testWorld()
    ;(w2.content.transit_line as unknown as Rec[]).find((l) => l.id === 'tw_metro')!.scan = 1
    const h = mk({ world: w2 })
    atStation(h)
    put(h, 't_calm', 'tw_hive')
    expect(launchOf(go(h))).toBeUndefined()
  })

  it('只在那一站的街區生效的狀態：限定在塔下的臨檢不影響市場站', () => {
    const g = mk()
    atStation(g)
    put(g, 't_check', 'tw_hive', { blocks: ['tw_tower'] })
    expect(launchOf(go(g))).toBeUndefined()
  })

  it('鎮溺隊清查（sink_check 60）：強度至少 1、setup 帶 sink_stop 60', () => {
    const g = mk()
    atStation(g)
    put(g, 't_sweep', 'tw_hive')
    const l = launchOf(go(g))
    expect(l?.setup.strength).toBe(1)
    expect(l?.setup.sink_stop).toBe(60)
  })

  it('掃描的 setup 收 sink_stop（0～100 的整數）；寫錯回一句話', () => {
    const g = mk()
    expect(readScanSetup(g.k, { point: 'p', name: '閘門', strength: 1, sink_stop: 60 })).toMatchObject({ sink_stop: 60 })
    expect(typeof readScanSetup(g.k, { point: 'p', name: '閘門', strength: 1, sink_stop: 101 })).toBe('string')
  })

  it('setup 有 sink_stop：一定讀沉溺，讀到的值到了它就攔下（規則表的 sink_stop 100 不用等到）', () => {
    const g = mk({ pc: { sink: 70 } })
    const base = { point: 'p', name: '閘門', strength: 1 }
    const plain = planPerson(g.k, g.state, 'pc', base, 10)
    expect(plain?.sink?.stop ?? false).toBe(false)
    const plan = planPerson(g.k, g.state, 'pc', { ...base, sink_stop: 60 } as never, 10)
    expect(plan?.sink?.stop).toBe(true)
    expect(plan?.stop).toBeTruthy()
    const low = planPerson(mk({ pc: { sink: 50 } }).k, mk({ pc: { sink: 50 } }).state, 'pc', { ...base, sink_stop: 60 } as never, 10)
    expect(low?.sink?.stop).toBe(false)
  })
})

describe('M7-district-street：事件、豔名、直播、發文（1508）', () => {
  it('導演挑事件的權重乘 districtEventMult：火拼的街頭事件 ×2；標籤對不上的不乘', () => {
    const g = mk()
    const e = g.k.content.get('event', 'ev_tw_street') as never
    const w0 = eventWeight(g.k, g.state, e)
    expect(w0).toBeGreaterThan(0)
    put(g, 't_pick', 'tw_hive')
    expect(eventWeight(g.k, g.state, e)).toBe(w0)
    put(g, 't_war', 'tw_hive')
    expect(eventWeight(g.k, g.state, e)).toBe(w0 * 2)
    const tagged = { ...(e as Rec), tags: ['pickpocket'] } as never
    expect(eventWeight(g.k, g.state, tagged)).toBe(w0 * 2 * 3)
  })

  it('豔名往上加時乘那一區（量表的鍵）的 fame_mult；往下不乘；別區的祭典不乘', () => {
    const g = mk()
    put(g, 't_fest', 'tw_hive')
    apply(g, [{ kind: 'fame', key: 'tw_hive', amount: 2 }])
    expect(meterOf(g.k, g.state, 'fame', 'tw_hive')).toBe(3)
    apply(g, [{ kind: 'fame', key: 'tw_hive', amount: -1 }])
    expect(meterOf(g.k, g.state, 'fame', 'tw_hive')).toBe(2)
    apply(g, [{ kind: 'fame', key: 'tw_rust', amount: 2 }])
    expect(meterOf(g.k, g.state, 'fame', 'tw_rust')).toBe(2)
  })

  it('直播：開播前的預覽帶 district_mult（主角所在的地方的 live_audience；沒有是 1），幾個狀態相乘', () => {
    const g = mk()
    expect(livePreview(g.k, g.state).district_mult).toBe(1)
    put(g, 't_protest', 'tw_hive')
    expect(livePreview(g.k, g.state).district_mult).toBe(1.3)
    put(g, 't_throttle', 'tw_hive')
    expect(livePreview(g.k, g.state).district_mult).toBeCloseTo(0.91, 6)
  })

  it('發文的觸及乘主角所在的地方的 reach_mult（四捨五入）', () => {
    const g = mk()
    const src: Source = {
      ref: 'clip_1', kind: 'clip', title: '一段影片', types: [], quality: 3, draw: 0, fresh: 'ok', exclusive: false, celebrity: false, self: false,
      involves: { factions: [], people: [] }, tags: [],
    }
    const rules = socialRules(g.k)
    const o = numbersOf(g.k, g.state, rules, src).reach
    expect(o).toBeGreaterThan(0)
    put(g, 't_boost', 'tw_hive')
    expect(Math.abs(numbersOf(g.k, g.state, rules, src).reach - o * 2)).toBeLessThanOrEqual(1)
    put(g, 't_throttle', 'tw_hive')
    expect(Math.abs(numbersOf(g.k, g.state, rules, src).reach - o)).toBeLessThanOrEqual(1)
  })
})
