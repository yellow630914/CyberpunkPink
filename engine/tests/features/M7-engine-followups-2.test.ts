// 驗收測試：dev/work/M7-engine-followups-2.md（cpp-architect）的 L6 部分，加上總指揮追加的車站掃描。
// 規格：DOWNTIME 6.2 節（區域狀態的閘門掃描）；ABILITIES（備戰）；DOWNTIME 競技場；不變式 1519 起。

import { describe, expect, it } from 'vitest'
import type { ContentPack, GameState, Kernel } from '../../src'
import { toMinutes } from '../../src'
import { arrive } from '../../src/features/world'
import { board, transitView } from '../../src/features/transit'
import { makeWorldGame, testWorld } from '../../src/testkit'

type Rec = Record<string, unknown>
type G = ReturnType<typeof makeWorldGame>['game']
const ST = (id: string, name: string, more: Rec): Rec => ({ id, name, text: `${name}的一句話。`, days: [1, 5], ...more })
const STATES: ContentPack = {
  id: 'ds_followups2',
  content: {
    district_state: [
      ST('t_check', '臨檢', { scan: 1 }),
      ST('t_law', '戒嚴', { scan: 2 }),
      ST('t_calm', '鬆懈', { scan: -1 }),
      ST('t_sweep', '清查', { sink_check: 60 }),
    ] as never,
  },
}
const put = (g: { k: Kernel; state: GameState }, state: string, district: string, o: { blocks?: string[] } = {}): void => {
  const from = toMinutes(g.state.time)
  g.k.changes.applyAll(g.state, [{ op: 'district.add', inst: { state, district, from, until: from + 72 * 60, source: 'test', ...(o.blocks ? { blocks: o.blocks } : {}) } }])
}

describe('車站的掃描（transitView 的 scanTotal、sinkCheck；和上車同一個函式）', () => {
  const mk = (o: { scan?: number } = {}): G => {
    const w = testWorld()
    if (o.scan !== undefined) (w.content.transit_line as unknown as Rec[]).find((l) => l.id === 'tw_metro')!.scan = o.scan
    const { game } = makeWorldGame({ world: w, content: [STATES], patch: { money: { cred: 500, cash: 300 } } })
    game.commit(arrive(game.k, game.state, 'tw_market', 'F3'))
    return game
  }
  const lineOf = (g: G) => transitView(g.k, g.state).station?.lines.find((l) => l.id === 'tw_metro')
  const launched = (g: G): Rec | undefined => (board(g.k, g.state, { line: 'tw_metro', pay: 'cred' }) as { launch?: Array<{ setup: Rec }> }).launch?.[0]?.setup

  it('沒有區域狀態：scanTotal 等於線的 scan，sinkCheck 是 null', () => {
    const g = mk()
    expect(lineOf(g)).toMatchObject({ scan: 0, scanTotal: 0, sinkCheck: null })
  })
  it('臨檢 +1：線 scan 0 的那一站 scanTotal 1；上車的掃描強度也是 1', () => {
    const g = mk()
    put(g, 't_check', 'tw_hive')
    expect(lineOf(g)).toMatchObject({ scan: 0, scanTotal: 1 })
    expect(launched(g)?.strength).toBe(1)
  })
  it('夾 0～3：線 2 加戒嚴 +2 是 3；線 1 加鬆懈 −1 是 0', () => {
    const g = mk({ scan: 2 })
    put(g, 't_law', 'tw_hive')
    expect(lineOf(g)).toMatchObject({ scan: 2, scanTotal: 3 })
    const h = mk({ scan: 1 })
    put(h, 't_calm', 'tw_hive')
    expect(lineOf(h)).toMatchObject({ scan: 1, scanTotal: 0 })
    expect(launched(h)).toBeUndefined()
  })
  it('鎮溺隊清查：scanTotal 至少 1，sinkCheck 是門檻；和上車帶的 sink_stop 一樣', () => {
    const g = mk()
    put(g, 't_sweep', 'tw_hive')
    expect(lineOf(g)).toMatchObject({ scanTotal: 1, sinkCheck: 60 })
    expect(launched(g)).toMatchObject({ strength: 1, sink_stop: 60 })
  })
  it('只限別的街區的狀態不算進這一站', () => {
    const g = mk()
    put(g, 't_check', 'tw_hive', { blocks: ['tw_tower'] })
    expect(lineOf(g)).toMatchObject({ scanTotal: 0 })
  })
})
