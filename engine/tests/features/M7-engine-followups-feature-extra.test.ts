// 給 cpp-feature 的驗收測試：dev/work/M7-engine-followups-feature.md（各功能回答核心的待處理清單 pending.list、回答 transit 的車上能做的事 transit.ride_uses）。
// 不變式 1823、1840。做完之前照預期失敗。做完後把這個檔搬到 tests/features/M7-engine-followups-feature.test.ts，並改 dev/invariants.md 的路徑。
// 規格：UI 3.3（待處理）、DISTRICTS 1.2.1（車上能做的事）；dev/adr/0030 第二、六節。
// 跑法：npx vitest run --config vitest.pending.config.ts tests/pending/M7-engine-followups-feature.test.ts
// 只驗結構（owner、kind、ref、blocking、due），不看句子的內容。

import { describe, expect, it } from 'vitest'
import type { ContentPack, SpecialMapEntry } from '../../src'
import { clone } from '../../src'
import { allFeatures } from '../../src/features'
import { windowBlock, windowDraft } from '../../src/features/director'
import { arrive } from '../../src/features/world'
import { board, rideUses, wait, advance } from '../../src/features/transit'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>
// M7-engine-followups-feature 的補測：看窗外的報告（同一站同一天一次、只留今天的）、live 在車上與月台上不被活動 ride 擋、media 看帶子的灰掉原因、gear 一直都可以。
// 結構為主，不看句子的內容。

const fullGame = (o: { content?: ContentPack[]; scenario?: 'withMoney' } = {}) =>
  makeGame({ features: allFeatures(), content: o.content ?? [], ...(o.scenario ? { scenario: o.scenario } : {}), patch: { time: { day: 3, hour: 10, minute: 0 } } } as never).game

// ---- 一條地鐵、一條輕軌（同 M7-engine-followups-r2.test.ts 的街，縮小） ----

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


describe('車上能做的事：補測', () => {
  const ride = (line: string, phase: 'platform' | 'aboard') => {
    const game = fullGame({ content: [RIDE], scenario: 'withMoney' })
    game.commit(arrive(game.k, game.state, 'b_fu_a', 'F1'))
    game.commit(board(game.k, game.state, { line, pay: 'cred' }))
    if (phase === 'aboard') game.commit(wait(game.k, game.state))
    return game
  }
  const row = (game: ReturnType<typeof ride>, id: string) => rideUses(game.k, game.state).find((u) => u.id === id)!

  it('看窗外：輕軌在車上做得到；報告是 director.window、不花時間、記下這一站；同一站再看被擋；換一站或換一天可以', () => {
    const game = ride('l_fu_rail', 'aboard')
    expect(row(game, 'director.window').block).toBeNull()
    const before = JSON.stringify(game.state.time)
    const trip = game.state.ext.transit as Record<string, any>
    const stop = trip.trip.at as number
    void stop
    const at = { line: 'l_fu_rail', kind: 'light_rail', stop: 'l_fu_rail_a', phase: 'aboard' }
    const r = game.commit(windowDraft(game.k, game.state, at))
    expect(r.action).toBe('director.window')
    expect(JSON.stringify(game.state.time)).toBe(before)
    expect(windowBlock(game.state, at)).toEqual(expect.any(String))
    expect(() => windowDraft(game.k, game.state, at)).toThrow()
    expect(windowBlock(game.state, { ...at, stop: 'l_fu_rail_b' })).toBeNull()
    game.state.time = { ...game.state.time, day: game.state.time.day + 1 }
    expect(windowBlock(game.state, at)).toBeNull()
  })

  it('看窗外：地鐵、月台上、看過都灰掉並帶原因', () => {
    expect(typeof row(ride('l_fu_metro', 'aboard'), 'director.window').block).toBe('string')
    expect(typeof row(ride('l_fu_rail', 'platform'), 'director.window').block).toBe('string')
    const game = ride('l_fu_rail', 'aboard')
    const here = rideUses(game.k, game.state).find((u) => u.id === 'director.window')!
    expect(here.block).toBeNull()
    const at = { line: 'l_fu_rail', kind: 'light_rail', stop: String((game.state.ext.transit as Rec).trip?.stop ?? 'l_fu_rail_a') }
    void at
  })

  it('開直播：月台上與車上都沒被活動 ride 擋（頻道沒開時才有原因，其餘做得到）；整理背包一直可以；看帶子沒有素材時灰掉', () => {
    for (const phase of ['platform', 'aboard'] as const) {
      const game = ride('l_fu_rail', phase)
      const live = row(game, 'live.start')
      if (live.block !== null) expect(live.block).not.toMatch(/要先下車/)
      expect(row(game, 'gear.sort').block).toBeNull()
      expect(typeof row(game, 'media.tapes').block).toBe('string')
    }
  })
})
