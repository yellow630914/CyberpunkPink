// 給 cpp-feature 的驗收測試：dev/work/M7-engine-followups-feature.md（各功能回答核心的待處理清單 pending.list、回答 transit 的車上能做的事 transit.ride_uses）。
// 不變式 1823、1840。做完之前照預期失敗。做完後把這個檔搬到 tests/features/M7-engine-followups-feature.test.ts，並改 dev/invariants.md 的路徑。
// 規格：UI 3.3（待處理）、DISTRICTS 1.2.1（車上能做的事）；dev/adr/0030 第二、六節。
// 跑法：npx vitest run --config vitest.pending.config.ts tests/pending/M7-engine-followups-feature.test.ts
// 只驗結構（owner、kind、ref、blocking、due），不看句子的內容。

import { describe, expect, it } from 'vitest'
import type { ContentPack, GameState, SpecialMapEntry } from '../../src'
import { clone, toMinutes } from '../../src'
import { allFeatures } from '../../src/features'
import { nextMondayMinutes } from '../../src/features/bills'
import { arrive } from '../../src/features/world'
import { board, rideUses, wait } from '../../src/features/transit'
import { makeActor, makeGame } from '../../src/testkit'
import { CORE_PACK } from '../../data'

type Rec = Record<string, any>
const fullGame = (o: { content?: ContentPack[]; scenario?: 'withMoney' } = {}) =>
  makeGame({ features: allFeatures(), content: [CORE_PACK, ...(o.content ?? [])], ...(o.scenario ? { scenario: o.scenario } : {}), patch: { time: { day: 3, hour: 10, minute: 0 } } } as never).game
const T = (day: number, hour = 0) => ({ day, hour, minute: 0 })
const put = (state: GameState, key: string, value: unknown): void => { state.ext[key] = clone(value) as never }

// =================================================================================================================================
describe('不變式 1823：各功能回答待處理清單（掛點 pending.list）', () => {
  it('bills、contract、defeat、director、fixer、roster 都回答；新局什麼都沒有、每一列都合格（沒有 pending.bad）', () => {
    const game = fullGame()
    expect(game.k.hooks.owners('pending.list')).toEqual(expect.arrayContaining(['bills', 'contract', 'defeat', 'director', 'fixer', 'roster']))
    game.probe.start()
    expect(game.pendingList()).toEqual([])
    expect(game.probe.stop().filter((e) => e.type === 'pending.bad')).toEqual([])
  })

  it('defeat：等著選的戰敗一列，擋路（kind defeat、ref 是那一場的 id）；選完就沒有', () => {
    const game = fullGame()
    put(game.state, 'defeat', { event: 'dv_missing', version: 'default', outcome: 'lose', fails_commission: false, lines: [], choices: ['accept', 'retry', 'stage'], view: 'always', skipped: true, battle: 'bt_7', stage: 'played' })
    const rows = game.pendingList().filter((x) => x.owner === 'defeat')
    expect(rows).toEqual([expect.objectContaining({ kind: 'defeat', blocking: true, ref: 'bt_7', due: null })])
    expect(rows[0]!.title.trim()).not.toBe('')
    expect(game.pendingList()[0]!.owner).toBe('defeat')
    delete game.state.ext.defeat
    expect(game.pendingList().filter((x) => x.owner === 'defeat')).toEqual([])
  })

  it('bills：欠繳一列（期限是下一個週一）；人在副本裡記著還沒結的週一另一列；都不擋路', () => {
    const game = fullGame()
    put(game.state, 'bills', { overdue: 2, arrears: 300, cash: [], stopped: [], tweaks: {}, grace: {}, extras: [], debts: [], due: [toMinutes(T(1))], seq: 0 })
    const rows = game.pendingList().filter((x) => x.owner === 'bills')
    expect(rows.every((x) => x.kind === 'bill' && x.blocking === false)).toBe(true)
    expect(rows).toHaveLength(2)
    expect(rows.map((x) => x.due).sort()).toEqual([toMinutes(T(1)), nextMondayMinutes(game.k, game.state)].sort())
    put(game.state, 'bills', { overdue: 0, arrears: 0, cash: [], stopped: [], tweaks: {}, grace: {}, extras: [], debts: [], due: [], seq: 0 })
    expect(game.pendingList().filter((x) => x.owner === 'bills')).toEqual([])
  })

  it('roster：名冊上的人受傷或被抓（核心共用的 actor.conditions）一人一列，ref 是那個人；沒事的、不在名冊上的不列', () => {
    const game = fullGame()
    game.state.actors.npc_r1 = makeActor({ id: 'npc_r1', name: '小刀', conditions: [{ id: 'injured', until: toMinutes(T(5)) }] } as never)
    game.state.actors.npc_r2 = makeActor({ id: 'npc_r2', name: '阿石', conditions: [{ id: 'arrested' }] } as never)
    game.state.actors.npc_r3 = makeActor({ id: 'npc_r3', name: '老五' } as never)
    game.state.actors.npc_x = makeActor({ id: 'npc_x', name: '路人', conditions: [{ id: 'injured' }] } as never)
    const member = { since: T(1), last_called: T(1), pay: 'fee', reliability: 50 }
    put(game.state, 'roster', { members: { npc_r1: member, npc_r2: member, npc_r3: member }, tagalong: [], candidates: [], thinking: [] })
    const rows = game.pendingList().filter((x) => x.owner === 'roster')
    expect(rows.map((x) => [x.kind, x.ref, x.blocking]).sort()).toEqual([['roster', 'npc_r1', false], ['roster', 'npc_r2', false]])
  })

  it('fixer：做完等入帳的委託一列（kind commission、ref 是那一件）', () => {
    const game = fullGame()
    const job: Rec = { id: 'cm_j1', seq: 1, fixer: 'fx_any', npc: 'npc_any', title: '搬一箱貨', brief: '。', commission: {}, unknowns: [], terms: {}, haggled: null, status: 'done', day: 1, revealed: [], scouts: 0, alert_start: 0, trace_start: 0, log: [], aux: {}, bond_failed: [], borrow_n: 0, payout: null }
    put(game.state, 'fixer', { seq: 1, jobs: [job], table: {}, pending: [{ job: 'cm_j1', outcome: 'done' }] })
    const rows = game.pendingList().filter((x) => x.owner === 'fixer')
    expect(rows).toEqual([expect.objectContaining({ kind: 'commission', ref: 'cm_j1', blocking: false })])
  })

  it('回答只讀（嚴格模式下問兩次一樣、狀態不變）', () => {
    const game = fullGame()
    put(game.state, 'bills', { overdue: 1, arrears: 0, cash: [], stopped: [], tweaks: {}, grace: {}, extras: [], debts: [], due: [], seq: 0 })
    const before = JSON.stringify(game.state)
    const a = game.pendingList()
    expect(game.pendingList()).toEqual(a)
    expect(JSON.stringify(game.state)).toBe(before)
    expect(a.length).toBeGreaterThan(0)
  })
})

// =================================================================================================================================
// ---- 一條地鐵、一條輕軌（同 tests/features/M7-engine-followups-r2.test.ts 的街，縮小） ----

const STREET: SpecialMapEntry = {
  id: 'm_fu_street', kind: 'street', size: [14, 5],
  sheets: [{
    id: 'street', name: '街', size: [14, 5],
    layout: ['##############', '#F...........#', 'E.1........2.E', '#............#', '##############'],
    cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '車站' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' }],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [11, 2], cover: 'dense' }],
  }],
} as unknown as SpecialMapEntry
const blockOf = (id: string, name: string) => ({ id, district: 'd_fu', name, kind: 'block', map: 'm_fu_street', exits: {}, facilities: { F1: { type: 'fac_fu_station', name: `${name}站` } } })
const stopOf = (id: string, name: string, b: string) => ({ id, name, block: b, at: 'F1' })
const lineOf = (id: string, kind: string) => ({
  id, name: kind === 'metro' ? '地鐵' : '輕軌', kind, stops: [stopOf(`${id}_a`, 'A', 'b_fu_a'), stopOf(`${id}_b`, 'B', 'b_fu_b'), stopOf(`${id}_c`, 'C', 'b_fu_c')],
  minutes_per_stop: 5, wait: [2, 6], fare: { base: 2, per_stop: 1 }, pay: ['cred', 'cash'],
})
const RIDE: ContentPack = {
  id: 'followups_ride',
  content: {
    special_map: [clone(STREET)],
    facility_type: [{ id: 'fac_fu_station', name: '車站', functions: ['travel'] }],
    district: [{ id: 'd_fu', name: '測試區', grade: 1, price_mult: 1, blocks: ['b_fu_a', 'b_fu_b', 'b_fu_c'] }],
    block: [blockOf('b_fu_a', 'A'), blockOf('b_fu_b', 'B'), blockOf('b_fu_c', 'C')],
    transit_line: [lineOf('l_fu_metro', 'metro'), lineOf('l_fu_rail', 'light_rail')],
  } as unknown as ContentPack['content'],
}

describe('不變式 1840：各功能回答車上能做的事（掛點 transit.ride_uses）', () => {
  const ride = (line: string) => {
    const game = fullGame({ content: [RIDE], scenario: 'withMoney' })
    game.commit(arrive(game.k, game.state, 'b_fu_a', 'F1'))
    game.commit(board(game.k, game.state, { line, pay: 'cred' }))
    game.commit(wait(game.k, game.state))
    return game
  }

  it('gear（整理背包）、media（看帶子）、live（開直播）、director（看窗外）都回答', () => {
    const game = fullGame()
    expect(game.k.hooks.owners('transit.ride_uses')).toEqual(expect.arrayContaining(['gear', 'media', 'live', 'director']))
  })

  it('車上：三件事各一列（owner 是那個功能；做不到的帶原因）；輕軌多一列看窗外，地鐵有那一列但被擋（看不到外面）', () => {
    for (const [line, open] of [['l_fu_rail', true], ['l_fu_metro', false]] as const) {
      const game = ride(line)
      const uses = rideUses(game.k, game.state)
      const of = (owner: string) => uses.filter((u) => u.owner === owner)
      expect(of('gear').length, line).toBeGreaterThanOrEqual(1)
      expect(of('media').length, line).toBeGreaterThanOrEqual(1)
      expect(of('live').length, line).toBeGreaterThanOrEqual(1)
      const window = of('director').filter((u) => u.id.endsWith('.window'))
      expect(window, line).toHaveLength(1)
      if (open) expect(window[0]!.block, line).toBeNull()
      else expect(typeof window[0]!.block, line).toBe('string')
      for (const u of uses) expect(u.id.startsWith(`${u.owner}.`) || u.owner === 'transit', u.id).toBe(true)
    }
  })

  it('回答只讀（嚴格模式）；沒在搭車不問', () => {
    const game = ride('l_fu_rail')
    const before = JSON.stringify(game.state)
    rideUses(game.k, game.state)
    expect(JSON.stringify(game.state)).toBe(before)
    expect(rideUses(fullGame().k, fullGame().state)).toEqual([])
  })
})
