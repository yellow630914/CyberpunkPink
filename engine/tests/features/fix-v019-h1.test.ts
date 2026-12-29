// v0.1.9 H1（dev/work/v019-plan.md）兩個小問題：
//   一、任務線自己開的委託（不是接在手上的那幾件）內海段認得備好的後門：第一段潛入帶進去、綁在那一件上，做完就清掉，不給第二件用。
//   二、照線索走到的事件還沒答過（選了什麼都不做的「先不要」、或「做別的」）：線索不記做完，隔一天走到那裡再遇到；選別的照舊。
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import type { Change, ContentPack, Effect } from '../../src'
import { endActivity, meterOf } from '../../src'
import { TRACE_START_STAT, abilitiesOf, prep, prepBlock, prepView } from '../../src/features/abilities'
import { chooseBranch, chooseFace } from '../../src/features/commission'
import { answerFlags } from '../../src/features/director/model'
import { chooseOption, openEventOf } from '../../src/features/director'
import { leadLog, leadMarkers, readLeads } from '../../src/features/leads'
import { readRun as readNetRun } from '../../src/features/netrun'
import { CITY_PC, NET_COMMISSION, RUNNER, makeNetBattleGame, makeNetCommissionGame, makeWorldGame, passTime, roundTrip, standAt, walkTo } from '../../src/testkit'
import type { Game } from '../../src/shell/game'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 90_000 })
const put = (g: Game, changes: Change[]): void => { g.commit({ kind: 'system', action: 'test.setup', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試。' } } as never) }

// ---- 一、後門 ----

const ab = (id: string, o: Rec): Rec => ({ id, name: `技${id}`, path: 'tg_h1', category: 'net', tier: 1, layer: 'front', after: 'h1_sig', kind: 'prep', cap: 1, cells: 0, xp: 20, use: {}, text: '說明', meat: null, net: null, opinion: null, ...o })
const DOOR = 'h1_door'
const PREPS = { id: 'h1_preps', content: {
  path: [{ id: 'tg_h1', name: '甲路', tree: '甲樹', category: 'net', domains: { meat: 'weak', net: 'strong', opinion: 'none' }, signature: 'h1_sig', resonance: [1, 2, 3, 4, 5].map((tier) => ({ tier, text: `第 ${tier} 階`, cells: 0 })) }],
  ability: [
    ab('h1_sig', { layer: 'signature', after: undefined, kind: 'passive', net: { mods: [{ kind: 'hit', value: 1 }] } }),
    ab(DOOR, { prep: { slot: 0, scope: 'commission', net: { trace_start: -15 } } }),
  ],
} } as unknown as ContentPack
const learn = (g: Game, who: string): void => put(g, [{ op: 'actor.ext', id: who, key: 'abilities', value: { xp: 0, learned: ['h1_sig', DOOR], equipped: ['h1_sig', DOOR], spent: { tg_h1: 60 } } }] as never)
const netWorld = (): Game => {
  const { game } = makeNetCommissionGame({ content: [PREPS] } as never)
  learn(game, 'pc')
  learn(game, RUNNER)
  return game
}
/** 任務線開的委託：不是中間人那幾件，發起的是 quest。 */
const questOpens = (g: Game): void => { g.launch('commission', { def: NET_COMMISSION }, { by: 'quest', ref: 'q_h1' }) }
const intoNet = (g: Game): void => {
  g.commit(chooseFace(g.k, g.state, 'net'))
  g.commit(chooseBranch(g.k, g.state, 'assault'))
}
const trace = (g: Game): number => meterOf(g.k, g.state, 'trace', readNetRun(g.state)!.map)
const doors = (g: Game, who = 'pc'): unknown => abilitiesOf(g.state, who).prepared ?? []
/** 把開著的委託（與網內那一趟）收掉：只套做完那一刻的交回，不打。 */
const finish = (g: Game): void => {
  const end = endActivity(g.k as never, { state: g.state, kind: 'commission', id: NET_COMMISSION, origin: { by: 'quest', ref: 'q_h1' }, outcome: 'done', result: {} })
  g.k.changes.applyAll(g.state, [...end.changes, { op: 'ext', key: 'commission', value: null }, { op: 'ext', key: 'netrun', value: null }, { op: 'map.at', to: null }] as never)
}

describe('不變式 5116：任務線自己開的內海段用得到備好的後門，用掉就沒有', () => {
  it('沒說算在哪一件的後門：任務線開的委託第一段潛入從 −15 起算，綁在那一件上；做完清掉，下一件從 0 起算', () => {
    const g = netWorld()
    g.commit(prep(g.k, g.state, 'pc', DOOR))
    expect(doors(g)).toEqual([{ id: DOOR, scope: 'commission' }])
    expect(g.k.stats.stat(g.state, 'pc', TRACE_START_STAT)).toBe(0)
    expect(prepView(g.k, g.state, 'pc')[0]!.left).toBe('下一件委託的第一段潛入帶進去。')
    questOpens(g)
    intoNet(g)
    expect(trace(g)).toBe(-15)
    expect(doors(g)).toEqual([{ id: DOOR, scope: 'commission', key: NET_COMMISSION }])
    roundTrip(g, '潛入之後')
    finish(g)
    expect(doors(g)).toEqual([])
    questOpens(g)
    intoNet(g)
    expect(trace(g)).toBe(0)
  })

  it('夥伴備好的一樣算；綁在別件的不算、也留著', () => {
    const g = netWorld()
    g.commit(prep(g.k, g.state, RUNNER, DOOR))
    expect(prepBlock(g.k, g.state, 'pc', DOOR)).toContain('不能疊加')
    questOpens(g)
    intoNet(g)
    expect(trace(g)).toBe(-15)
    expect(doors(g, RUNNER)).toEqual([{ id: DOOR, scope: 'commission', key: NET_COMMISSION }])

    const h = netWorld()
    h.commit(prep(h.k, h.state, 'pc', DOOR, { commission: 'other_job' }))
    questOpens(h)
    intoNet(h)
    expect(trace(h)).toBe(0)
    expect(doors(h)).toEqual([{ id: DOOR, scope: 'commission', key: 'other_job' }])
  })

  it('做的人沒進網內（留在現實當輔助）：這一段不算，後門留著給下一件', () => {
    const g = netWorld()
    g.commit(prep(g.k, g.state, RUNNER, DOOR))
    questOpens(g)
    g.commit(chooseFace(g.k, g.state, 'net'))
    // 隊友的甲板拿掉：副本只讓有甲板的人進網內
    for (const key of ['deck', 'cyber']) delete (g.state.actors[RUNNER]!.ext as Rec)[key]
    g.commit(chooseBranch(g.k, g.state, 'assault'))
    expect((readNetRun(g.state)!.setup as Rec).party).toEqual(['pc'])
    expect(trace(g)).toBe(0)
    expect(doors(g, RUNNER)).toEqual([{ id: DOOR, scope: 'commission' }])
  })

  it('不在委託裡的內海戰鬥不會把後門用掉', async () => {
    const { game: g } = makeNetBattleGame({ content: [PREPS], noBattle: true } as never)
    learn(g, 'pc')
    g.commit(prep(g.k, g.state, 'pc', DOOR))
    g.startBattle({ mode: 'net', grade: 1, cover: 'medium', allies: [{ from: 'actor', id: 'pc' }], foes: [{ from: 'enemy_pick', faction: 'f_gang', grade: 1, rank: 'minion', color: 'pink', seed: 'h1' }], origin: { escapable: true, place: '測試', faction: 'f_gang' } } as never)
    g.state.battle!.result = { outcome: 'win', text: '測試用。' }
    await g.finishBattle()
    expect(doors(g)).toEqual([{ id: DOOR, scope: 'commission' }])
  })
})

// ---- 二、線索 ----

const AT = { district: 'tw_hive', block: 'tw_market' }
const ASK = 'ev_h1_ask', PLAIN = 'ev_h1_plain'
const flag = (key: string): Rec => ({ kind: 'flag', key, value: true })
const options = [
  { id: 'yes', text: '答應。', outcomes: { any: [flag('h1_answered')] } },
  { id: 'part', text: '給他一點錢就走。', outcomes: { any: [{ kind: 'cash', amount: -10 }] } },
  { id: 'later', text: '先不要。', outcomes: { any: [] } },
]
const ev = (id: string, o: Rec = {}): Rec => ({ id, scope: 'street', triggers: ['lead'], category: 'opportunity', text: '有人在等你。', options, ...o })
const asks = { requires: { kind: 'all', of: [{ kind: 'not', of: { kind: 'flag', key: 'h1_answered' } }] } }
const lead = (id: string, event: string, o: Rec = {}): Rec => ({ id, hint: `${id} 的消息。`, kind: 'event', event, where: AT, on_found: [{ kind: 'cash', amount: 7 }], ...o })
const PACK = { id: 'h1_leads', content: {
  lead: [lead('l_h1_ask', ASK), lead('l_h1_short', ASK, { expires: 1 }), lead('l_h1_plain', PLAIN)],
  event: [ev(ASK, asks), ev(PLAIN)],
  event_scope: [{ id: 'street', triggers: { walk: 1, enter_block: 1, enter_bridge: 1, lead: 0 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }],
} } as unknown as ContentPack

const city = (id: string): Game => {
  const { game: g } = makeWorldGame({ seed: 7, content: [PACK], pc: CITY_PC, patch: { time: { day: 3, hour: 9, minute: 0 }, money: { cred: 500, cash: 300 } } } as never)
  const r = g.k.effects.resolve([{ kind: 'clue', lead: id } as Effect], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
  expect(r.errors).toEqual([])
  put(g, r.changes)
  return g
}
/** 從街口走到那條線索的格子；回傳開起來的事件。 */
const go = (g: Game, id: string): string | null => {
  const cell = leadMarkers(g.k, g.state, 'tw_market').find((m) => m.lead === id)!.cell
  standAt(g, 'tw_market', 'E1')
  walkTo(g, cell)
  return openEventOf(g.state)?.event ?? null
}
const marked = (g: Game): string[] => leadMarkers(g.k, g.state, 'tw_market').map((m) => m.lead)

describe('不變式 5117：照線索走到的事件還沒答過，線索不算做完，隔一天再遇到', () => {
  it('先不要：線索留在已知、地圖標記還在；同一天走到沒動靜，第二天再遇到；答過才算做完；找到時的效果只給一次', () => {
    const g = city('l_h1_ask')
    const cash = g.state.money.cash
    for (const day of [1, 2]) {
      expect(go(g, 'l_h1_ask'), `第 ${day} 次`).toBe(ASK)
      g.commit(chooseOption(g.k, g.state, 'later'))
      expect(readLeads(g.state).done).toEqual({})
      expect(leadLog(g.k, g.state).known.map((r) => r.id)).toEqual(['l_h1_ask'])
      expect(marked(g)).toEqual(['l_h1_ask'])
      expect(go(g, 'l_h1_ask')).toBeNull()
      expect(g.state.reports.some((r) => r.outcome.summary.includes('這裡現在沒什麼動靜'))).toBe(true)
      roundTrip(g, '先不要之後')
      passTime(g, 1440)
    }
    expect(go(g, 'l_h1_ask')).toBe(ASK)
    g.commit(chooseOption(g.k, g.state, 'yes'))
    expect(readLeads(g.state).done.l_h1_ask).toBeDefined()
    expect(marked(g)).toEqual([])
    expect(g.state.money.cash).toBe(cash + 7)
  })

  it('做別的：一樣再遇到', async () => {
    const g = city('l_h1_ask')
    expect(go(g, 'l_h1_ask')).toBe(ASK)
    expect((await g.act({ kind: 'free', text: '我不管他，直接繞過去。' }, { autoRules: true })).status).toBe('applied')
    expect(openEventOf(g.state)).toBeNull()
    expect(marked(g)).toEqual(['l_h1_ask'])
    passTime(g, 1440)
    expect(go(g, 'l_h1_ask')).toBe(ASK)
  })

  it('選別的照舊算做完；事件自己沒有「答過了」旗標的，選什麼都算做完', () => {
    const g = city('l_h1_ask')
    go(g, 'l_h1_ask')
    g.commit(chooseOption(g.k, g.state, 'part'))
    expect(readLeads(g.state).done.l_h1_ask).toBeDefined()
    const h = city('l_h1_plain')
    expect(go(h, 'l_h1_plain')).toBe(PLAIN)
    h.commit(chooseOption(h.k, h.state, 'later'))
    expect(readLeads(h.state).done.l_h1_plain).toBeDefined()
  })

  it('期限到了照舊過期', () => {
    const g = city('l_h1_short')
    expect(go(g, 'l_h1_short')).toBe(ASK)
    g.commit(chooseOption(g.k, g.state, 'later'))
    passTime(g, 1440)
    expect(readLeads(g.state).gone.l_h1_short).toBeDefined()
    expect(marked(g)).toEqual([])
  })

  it('內建照線索遇到的 32 件事件：會記得「答過了沒有」的只有歇業的餐車那一件，它沒有什麼都不做的選項（只有做別的才再遇到）', () => {
    const C = (JSON.parse(readFileSync(new URL('../../packs/base/pack.json', import.meta.url), 'utf8')) as { content: Record<string, Rec[]> }).content
    const ids = new Set(C.lead!.filter((l) => l.kind === 'event').map((l) => l.event))
    const own = C.event!.filter((e) => ids.has(e.id) && answerFlags(e as never).length > 0)
    expect([ids.size, own.map((e) => e.id)]).toEqual([32, ['ev_st_hive_diner']])
    expect(own[0]!.options.every((o: Rec) => Object.values(o.outcomes).flat().length > 0)).toBe(true)
  })
})
