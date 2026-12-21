// 0ll-F（cpp-architect；r46 錯 15；dev/adr/0137）：日誌的順序與地點。
//   15a 事件開著時改做自由行動：「你沒有照選項做，直接去做了別的事。」放在自由行動那一則摘要的最前面（核心 ReportBeforeAnswer.lead），
//       收尾那一份（event.close）不再寫同一句，沒有別的話時摘要是空的（介面不畫）。
//   15b 走到別的地方的一步（走出口換街區、走進或走出店；GridEffect.relocates）：走路與到達都提交了才結算走路那一份的回合，
//       路上碰到的事件在人到了之後才開，報告的地點是到了的地方（以前記成舊街區：四號塔轉角的氣球，日誌寫天井市場）。
// 不變式：dev/invariants.md 4388～4390（0ll-F）。全部用測試自帶的最小假資料，不打真的 API。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, GridEffect, Origin, Report, ReportDraft, SpecialMapEntry } from '../../src'
import { gridView } from '../../src'
import { FREE_LEAD } from '../../src/features/director/run'
import { chooseOption, directorFeature, eventRunFeature, eventView, openEventOf } from '../../src/features/director'
import { arrive, worldFeature, worldView } from '../../src/features/world'
import { worldBlockAt } from '../../src/features/world/model'
import { TEST_COMBAT, makeGame } from '../../src/testkit'

type G = ReturnType<typeof makeGame>['game']
const note = (action: string, summary: string, changes: ReportDraft['changes'] = []): ReportDraft => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary } })
const actions = (rs: readonly Report[]): string[] => rs.map((r) => r.action ?? '')

// =================================================================================================================================
// 核心：report.before 的 lead

describe('0ll-F：report.before 可以回傳 lead，核心接在摘要最前面', () => {
  /** 只對 test.note 回答的掛鉤 */
  const before = (owner: string, answer: Record<string, unknown>): Feature => ({
    id: owner,
    install: (k) => k.hooks.on('report.before', owner, ({ draft }) => (draft.action === 'test.note' ? ({ changes: [], ...answer } as never) : undefined)),
  })

  it('照掛鉤的順序接成一段（沒有句號的補一個）放在摘要前面；narration.results 不動；空的、不是文字的略過', () => {
    const { game } = makeGame({ features: [before('lead_a', { lead: ['先說這句'] }), before('lead_b', { lead: ['再說這句。', '  ', 3] })] })
    const [r] = game.commit(note('test.note', '結果是這樣。'))
    expect(r!.outcome.summary).toBe('先說這句。再說這句。結果是這樣。')
    expect(r!.narration?.results).toBeUndefined()
  })

  it('lead 和 lines 一起：lead 在最前面、lines 接在後面，lines 照舊進 narration.results', () => {
    const { game } = makeGame({ features: [before('both', { lead: ['你先看到這句。'], lines: ['後面補一句。'] })] })
    const [r] = game.commit(note('test.note', '中間是結果。'))
    expect(r!.outcome.summary).toBe('你先看到這句。中間是結果。後面補一句。')
    expect(r!.narration?.results).toEqual(['後面補一句。'])
  })

  it('沒有人回 lead：報告和以前一樣', () => {
    const { game } = makeGame({ features: [before('none', { lead: [] })] })
    const [r] = game.commit(note('test.note', '結果是這樣。'))
    expect(r!.outcome.summary).toBe('結果是這樣。')
  })
})

// =================================================================================================================================
// 15a：事件開著時改做自由行動

const opt = (id: string, text: string) => ({ id, text, outcomes: { any: [] } })
const eventPack: ContentPack = {
  id: 'f15a',
  content: {
    event_scope: [{ id: 'street', triggers: { enter_block: 1 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }],
    event: [{ id: 'ev_balloon', scope: 'street', triggers: ['enter_block'], text: '一顆紅色的氣球卡在兩根電線桿之間。', options: [opt('look', '抬頭看。'), opt('leave', '走開。')] }],
  } as unknown as ContentPack['content'],
}
/** 發起的功能：活動結束時（origin.by 是 caller）說一句話 */
const callerSays: Feature = {
  id: 'caller',
  install: (k) => k.hooks.on('activity.end', 'caller', (p) => (p.kind === 'event' && p.origin.by === 'caller' ? { lines: ['發起的人收到了結果'], changes: [] } : undefined)),
}
const eventGame = (features: Feature[] = []): G => makeGame({ features: [directorFeature, eventRunFeature, ...features], content: [eventPack], seed: 7, patch: { time: { day: 3, hour: 10, minute: 0 } } }).game
const openBalloon = (g: G, by = 'tester'): void => { g.launch('event', { event: 'ev_balloon' }, { by } as Origin) }

describe('0ll-F 15a：事件開著時改做自由行動，「你沒有照選項做」排在結果前面', () => {
  it('自由行動那一則的摘要以那一句開頭、擲骰也在那一則；收尾那一份排在後面、摘要是空的、經過照舊有 event.free 那一拍', async () => {
    const g = eventGame()
    openBalloon(g)
    const r = await g.act({ kind: 'free', text: '我不管氣球，直接走過去。' }, { autoRules: true })
    expect(r.status).toBe('applied')
    expect(openEventOf(g.state)).toBeNull()
    const freeAt = r.reports.findIndex((x) => x.chain !== undefined && x.action !== 'event.close')
    const closeAt = r.reports.findIndex((x) => x.action === 'event.close')
    expect(freeAt).toBeGreaterThanOrEqual(0)
    expect(closeAt).toBeGreaterThan(freeAt)
    const free = r.reports[freeAt]!
    expect(free.outcome.summary.startsWith(FREE_LEAD)).toBe(true)
    expect(free.outcome.summary.split(FREE_LEAD)).toHaveLength(2)
    expect(free.timeline.some((b) => b.roll)).toBe(true)
    // 結果那幾行（寫正文要寫進去的）不帶這句交代
    expect(free.narration?.results ?? []).not.toContain(FREE_LEAD)
    const close = r.reports[closeAt]!
    expect(close.outcome.summary).toBe('')
    expect(close.timeline.find((b) => b.tag === 'event.free')?.text).toBe(FREE_LEAD)
    expect(close.outcome.result).toBe(free.timeline.find((b) => b.roll)!.roll!.degree)
  })

  it('收尾時別的功能有話說（activity.end 的 lines）：收尾那一份的摘要是那句話，不再重複「你沒有照選項做」', async () => {
    const g = eventGame([callerSays])
    openBalloon(g, 'caller')
    const r = await g.act({ kind: 'free', text: '我轉身去買一罐熱咖啡。' }, { autoRules: true })
    const close = r.reports.find((x) => x.action === 'event.close')!
    expect(close.outcome.summary).toBe('發起的人收到了結果。')
    expect(r.reports.filter((x) => x.outcome.summary.includes(FREE_LEAD))).toHaveLength(1)
  })

  it('沒有事件開著的自由行動不帶那一句；選選項收尾的照舊（摘要是選項的字）', async () => {
    const g = eventGame()
    const r = await g.act({ kind: 'free', text: '我四處看看。' }, { autoRules: true })
    expect(r.status).toBe('applied')
    expect(r.reports.some((x) => x.outcome.summary.includes(FREE_LEAD))).toBe(false)
    openBalloon(g)
    const [close] = g.commit(chooseOption(g.k, g.state, 'leave'))
    expect(close!.action).toBe('event.close')
    expect(close!.outcome.summary).toBe('走開。')
  })
})

// =================================================================================================================================
// 15b：走路途中觸發、到了新的地方才開的事件，地點記成到了的地方

const street = (id: string, name: string): SpecialMapEntry => ({
  id: `m_${id}`, kind: 'street', size: [14, 5],
  sheets: [{
    id: 'street', name, size: [14, 5],
    layout: ['##############', '#F...........#', 'E............E', '#.1........2.#', '##############'],
    cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '家' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' }],
    spots: [{ id: '!1', at: [2, 3], cover: 'sparse' }, { id: '!2', at: [11, 3], cover: 'dense' }],
  }],
} as SpecialMapEntry)
const worldPack = (triggers: string[]): ContentPack => ({
  id: 'f15b',
  content: {
    special_map: [street('a', 'A'), street('b', 'B')],
    facility_type: [{ id: 'fac_home', name: '住處' }],
    district: [{ id: 'd', name: '蜂巢', grade: 1, blocks: ['b_a', 'b_b'] }],
    block: [
      { id: 'b_a', district: 'd', name: '天井市場', kind: 'block', map: 'm_a', exits: { E2: { to: 'b_b', arrive: 'E1' } }, facilities: { F1: { type: 'fac_home', name: '主角的單位' } } },
      { id: 'b_b', district: 'd', name: '四號塔', kind: 'block', map: 'm_b', exits: { E1: { to: 'b_a', arrive: 'E2' } }, facilities: {} },
    ],
    event_scope: [{ id: 'street', triggers: { walk: 1, enter_block: 1 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }],
    event: [{ id: 'ev_balloon', name: '電線上的氣球', scope: 'street', triggers, text: '一顆紅色的氣球卡在兩根電線桿之間。', options: [opt('ok', '好。')] }],
  } as unknown as ContentPack['content'],
})
/** 站在天井市場的「主角的單位」（F1）上；起點不發觸發點 */
function worldGame(triggers: string[]): G {
  const { game } = makeGame({ features: [worldFeature, directorFeature, eventRunFeature], content: [worldPack(triggers)], seed: 3, patch: { time: { day: 1, hour: 21, minute: 0 } } })
  const d = arrive(game.k, game.state, 'b_a', 'F1')
  delete d.triggers
  game.commit(d)
  return game
}
const consistent = (g: G, block: string): void => {
  expect(g.state.location.block).toBe(block)
  expect(worldBlockAt(g.k, g.state, g.state.maps.at!.map)?.id).toBe(block)
  expect(worldView(g.k, g.state).block?.id).toBe(block)
  expect(gridView(g.k, g.state)?.at).toEqual([g.state.maps.at!.x, g.state.maps.at!.y])
}

describe('0ll-F 15b：走出口換街區的那一步，路上碰到的事件在到了之後才開、記的是到了的街區', () => {
  it('walk 在舊街區的路上發（第 10 格）、人走到出口換到四號塔：順序 走路 → 到達 → 開事件，開事件那一份的地點是四號塔', () => {
    const g = worldGame(['walk'])
    const r = g.gridMove([13, 2])
    expect(r.status).toBe('applied')
    expect(actions(r.reports)).toEqual(['grid.move', 'world.arrive', 'event.open'])
    // 觸發點記的還是它發的地方（導演照它挑事件）；開事件那一份記的是人到了的地方
    expect(r.reports[0]!.triggers).toEqual([{ point: 'walk', where: { district: 'd', block: 'b_a' } }])
    expect(r.reports[1]!.location).toEqual({ district: 'd', block: 'b_a' })
    expect(r.reports[2]!.location).toEqual({ district: 'd', block: 'b_b' })
    expect(eventView(g.k, g.state)?.event).toBe('ev_balloon')
    consistent(g, 'b_b')
    // 選完照舊收尾，地點還是四號塔
    const [close] = g.commit(chooseOption(g.k, g.state, 'ok'))
    expect(close!.location.block).toBe('b_b')
    consistent(g, 'b_b')
  })

  it('一到就開（enter_block）照舊：走路 → 到達 → 開事件', () => {
    const g = worldGame(['enter_block'])
    const r = g.gridMove([13, 2])
    expect(actions(r.reports)).toEqual(['grid.move', 'world.arrive', 'event.open'])
    expect(r.reports[2]!.location.block).toBe('b_b')
  })

  it('同一塊街區裡走（沒有換地方）：照舊 走路 → 開事件，地點是這一塊', () => {
    const g = worldGame(['walk'])
    const r = g.gridMove([12, 1])
    expect(actions(r.reports)).toEqual(['grid.move', 'event.open'])
    expect(r.reports[1]!.location.block).toBe('b_a')
  })
})

// =================================================================================================================================
// 核心與外殼：GridEffect.relocates 的回合順序

describe('0ll-F：GridEffect.relocates——走路與接續先都提交，再照順序結算各自的回合', () => {
  const MAP: SpecialMapEntry = {
    id: 'map_r', kind: 'test', size: [7, 4],
    sheets: [{ id: 's1', name: '測試的一層', size: [7, 4], layout: ['#######', 'E.....#', '#.1.2.#', '#######'], cells: [{ id: 'E1', at: [0, 1], mark: 'E', name: '入口' }], spots: [{ id: '!1', at: [2, 2], cover: 'medium' }, { id: '!2', at: [4, 2], cover: 'dense' }] }],
  } as SpecialMapEntry
  /** 走到 x = 3 那一格：接著一份「搬過去了」（立旗標 moved）；turn.end 記下每一回合的根報告與那時旗標立了沒，走路那一回合接一份 test.turn */
  function relocGame(relocates: boolean | undefined) {
    const seen: Array<{ root: string; moved: boolean }> = []
    const f: Feature = {
      id: 'reloc',
      install: (k) => {
        k.grid.onEnter('reloc', (ctx): GridEffect | void => (ctx.at.x === 3 ? { followUps: [(s) => note('test.moved', `搬到 ${s.maps.at!.x}`, [{ op: 'flag', key: 'moved', value: true }])], stop: true, ...(relocates === undefined ? {} : { relocates }) } : undefined))
        k.hooks.on('turn.end', 'reloc', ({ state, report }) => {
          seen.push({ root: report.action ?? '', moved: state.flags.moved === true })
          return report.action === 'grid.move' ? [note('test.turn', '走路那一回合結束。')] : undefined
        })
      },
    }
    const { game } = makeGame({ content: [{ id: 'maps', content: { special_map: [MAP] } }], features: [TEST_COMBAT, f] })
    game.enterMap('map_r')
    seen.length = 0
    return { game, seen }
  }

  it('relocates：提交順序 走路 → 接續 → 走路那一回合接著的；走路那一回合看到的是接續套上之後的狀態；接續的函式拿到的是走完的狀態', () => {
    const { game, seen } = relocGame(true)
    const r = game.gridMove([5, 1])
    expect(r.status).toBe('applied')
    expect(actions(r.reports)).toEqual(['grid.move', 'test.moved', 'test.turn'])
    expect(r.reports[1]!.outcome.summary).toBe('搬到 3')
    expect(seen).toEqual([{ root: 'grid.move', moved: true }, { root: 'test.moved', moved: true }])
    expect(game.state.reports.slice(-3).map((x) => x.action)).toEqual(['grid.move', 'test.moved', 'test.turn'])
  })

  it('沒寫（或寫 false）照舊：走路那一回合先結算完才提交接續', () => {
    for (const flag of [undefined, false]) {
      const { game, seen } = relocGame(flag)
      const r = game.gridMove([5, 1])
      expect(actions(r.reports)).toEqual(['grid.move', 'test.turn', 'test.moved'])
      expect(seen).toEqual([{ root: 'grid.move', moved: false }, { root: 'test.moved', moved: true }])
    }
  })
})
