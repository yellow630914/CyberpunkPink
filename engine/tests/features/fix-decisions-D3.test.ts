// 驗收測試：dev/work/fix-decisions.md D3（使用者 2026-12-24 的長局決定 8、4）：豔名多兩個來源（有人看的成人場景、成人階段的打工）與每週上限、
// 直播的人氣兩檔、時數的打賞倍率、公演的製作費。內容用 testkit 的假世界，功能全是真的。

import { describe, expect, it } from 'vitest'
import type { Change, Feature, Report, ReportDraft } from '../../src'
import { Game, effectCtx, meterOf, toMinutes, weekNumberOf, weekStartOf } from '../../src'
import { DEFAULT_SHOWS, openChannel } from '../../src/features/channel'
import { chooseOption, openEventOf } from '../../src/features/director'
import { DEFAULT_IDOL_RULES } from '../../src/features/idol'
import { DEFAULT_LEWD_RULES, fameThisWeek, lewdRules } from '../../src/features/lewd'
import { DEFAULT_LIVE_RULES, liveRules, liveView, slotEnd, slotPreview, slotScene, slotStart } from '../../src/features/live'
import { ruleProblems as liveProblems } from '../../src/features/live/model'
import { sceneRawOf } from '../../src/features/scene'
import { readWork, shift, workRules } from '../../src/features/work'
import { BODY_BLOCKS, BODY_DISTRICT, makeBodyGame, openScene, sceneCast, sceneEndTurn, standAt, stopScene } from '../../src/testkit'
import lewdData from '../../data/rules/lewd_rules.json'
import liveData from '../../data/rules/live_rules.json'
import idolData from '../../data/rules/idol_rules.json'
import workData from '../../data/rules/work_rules.json'
import sceneData from '../../data/rules/scene_rules.json'
import showData from '../../data/rules/shows.json'

type Rec = Record<string, any>
const D = BODY_DISTRICT
const ANN = 'npc_tw_ann'

/** 錄影義體的替身：actor.ext.rec 是等級。 */
const REC: Feature = {
  id: 'rec_toy',
  install(k) {
    k.stats.addStatProvider('rec_grade', 'rec_toy', (state, actor) => {
      const v = state.actors[actor]?.ext.rec
      return typeof v === 'number' ? [{ label: '測試義體', value: v, source: 'cyber' }] : []
    })
  },
}
const JOB = {
  id: 'j_d3', name: '包廂', facility: 'fac_tw_clinic', wage: 10, pay: 'cash',
  stages: [{ name: '吧台', mult: 1 }, { name: '包廂', mult: 1, need: { hours: 2, affinity: 0 }, adult: true }],
}
function make(o: { content?: Rec; rec?: boolean } = {}): Game {
  const { game: g } = makeBodyGame({
    seed: 5, actors: sceneCast('ann'), ...(o.rec ? { features: [REC] } : {}),
    content: [{ id: 'd3', content: { job: [JOB], ...o.content } as never }],
  })
  if (o.rec) {
    g.state.actors.pc!.ext.rec = 1
    g.commit(openChannel(g.k, g.state, '測試頻道'))
  }
  return g
}
const put = (g: Game, changes: Change[], more: Partial<ReportDraft> = {}): Report[] =>
  g.commit({ kind: 'system', action: 'test.put', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試。' }, ...more })
const fame = (g: Game, d = D): number => meterOf(g.k, g.state, 'fame', d)
const setFame = (g: Game, n: number): void => { put(g, [{ op: 'meter', kind: 'fame', key: D, set: n } as Change]) }
const linesOf = (rs: Report[], action: string): string => (rs.find((r) => r.action === action)?.narration?.results ?? []).join('')
const solo = (g: Game, more: Rec = {}): Report[] => { openScene(g, { solo: true, ...more }); return stopScene(g).reports }
const weekly = (g: Game, amount: number, more: Rec = {}, source: 'builtin' | 'ai' = 'builtin') => {
  const r = g.k.effects.resolve([{ kind: 'fame_weekly', amount, ...more }], effectCtx(g.k, g.state, { source }))
  if (r.errors.length === 0) put(g, r.changes)
  return r
}

describe('效果 fame_weekly：每區每週的上限', () => {
  it('加在主角所在的區、合計最多 10 點、各區分開算；下一週一 06:00 重新算；同一行「豔名（區）：+N」', () => {
    const g = make()
    const r = weekly(g, 4)
    expect(r.lines).toEqual(['豔名（診所區）：+4'])
    weekly(g, 4)
    expect(weekly(g, 4).lines).toEqual(['豔名（診所區）：+2'])
    expect(weekly(g, 4)).toMatchObject({ errors: [], lines: [], changes: [] })
    expect(fame(g)).toBe(10)
    weekly(g, 3, { key: 'tw_under' })
    expect(fame(g, 'tw_under')).toBe(3)
    expect(fameThisWeek(g.k, g.state)).toEqual({ [D]: 10, tw_under: 3 })
    const next = weekStartOf(weekNumberOf(g.state.time, g.k.timeRules) + 1, g.k.timeRules)
    put(g, [{ op: 'time', minutes: next - toMinutes(g.state.time) - 1 }])
    expect(weekly(g, 1).changes).toEqual([])
    put(g, [{ op: 'time', minutes: 1 }])
    expect(fameThisWeek(g.k, g.state)).toEqual({})
    expect(weekly(g, 1).changes).not.toEqual([])
  })

  it('上限比的是乘過加成的點數；量表到 100 只算真的加上去的；不在任何一區不加；別的來源（量表的 fame）不算進來', () => {
    const g = make()
    g.k.stats.addStatProvider('fame_gain_pct', 'test', () => [{ label: '加倍', value: 100, source: 'gear' as never }])
    expect(weekly(g, 3).lines).toEqual(['豔名（診所區）：+6'])
    expect(weekly(g, 3).lines).toEqual(['豔名（診所區）：+4'])
    const h = make()
    setFame(h, 99)
    weekly(h, 5)
    expect(fame(h)).toBe(100)
    expect(fameThisWeek(h.k, h.state)).toEqual({ [D]: 1 })
    const i = make()
    delete (i.state.location as Rec).district
    expect(weekly(i, 2)).toMatchObject({ errors: [], changes: [] })
  })

  it('只有內建的能用；格式不對的擋下；壞掉的紀錄當成沒有', () => {
    const g = make()
    expect(weekly(g, 1, {}, 'ai').errors).not.toEqual([])
    for (const bad of [{ amount: 0 }, { amount: 1.5 }, { amount: 1, key: 'nowhere' }]) expect(weekly(g, bad.amount, bad).errors, JSON.stringify(bad)).not.toEqual([])
    g.state.ext.lewd = { week: weekNumberOf(g.state.time, g.k.timeRules), fame: { [D]: 'x', y: -3 } }
    expect(fameThisWeek(g.k, g.state)).toEqual({})
  })
})

describe('成人場景的豔名', () => {
  it('私下不加；有人看 +2 並寫一行；同一週第六場起不再加', () => {
    const g = make()
    expect(linesOf(solo(g), 'scene.end')).not.toContain('豔名')
    expect(fame(g)).toBe(0)
    expect(linesOf(solo(g, { audience: true }), 'scene.end')).toContain('豔名（診所區）：+2')
    expect(fame(g)).toBe(2)
    for (let i = 0; i < 4; i++) solo(g, { audience: true })
    expect(fame(g)).toBe(10)
    expect(linesOf(solo(g, { audience: true }), 'scene.end')).not.toContain('豔名')
    expect(fame(g)).toBe(10)
  })

  it('有對象的場景：私下（三個人也一樣是私下）不加；有鏡頭 +2，中途關掉也算', () => {
    const g = make()
    openScene(g, { with: [ANN], nature: 'mutual' })
    stopScene(g)
    expect(fame(g)).toBe(0)
    openScene(g, { with: [ANN], nature: 'mutual' })
    const s = sceneRawOf(g.state)! as Rec
    s.seats[1].states = [{ id: 'lens', name: '鏡頭', by: 'pc', camera: true }]
    sceneEndTurn(g)
    for (const x of (sceneRawOf(g.state)! as Rec).seats) delete x.states
    stopScene(g)
    expect(fame(g)).toBe(2)
  })

  it('內海的夢、牆外沒有訊號的地方不加；記憶被抹掉的場景照加、不寫那一行', () => {
    const g = make()
    solo(g, { audience: true, dream: true, layer: 'net' })
    expect(fame(g)).toBe(0)
    const dark = (on: boolean): void => { const m = g.state.maps.instances[g.state.maps.at!.map]! as Rec; m.ext = { ...m.ext, no_live: on } }
    dark(true)
    solo(g, { audience: true })
    expect(fame(g)).toBe(0)
    dark(false)
    expect(linesOf(solo(g, { audience: true, amnesia: true }), 'scene.end')).not.toContain('豔名')
    expect(fame(g)).toBe(2)
  })

  it('事件的選項已經加過豔名、接著開的場景不再加；選項沒加的照加', () => {
    const event = (effects: Rec[]): Rec => ({
      id: 'x', name: '表演', scope: 'street', text: '有人要你上台。',
      options: [{ id: 'a', text: '上台', outcomes: { any: effects }, adult_scene: { when: 'always', solo: true } }, { id: 'b', text: '走開' }],
    })
    const run = (effects: Rec[]): number => {
      const g = make()
      g.launch('event', { inline: event(effects) }, { by: 'test' })
      expect(openEventOf(g.state)).toBeTruthy()
      g.commit(chooseOption(g.k, g.state, 'a'))
      const s = sceneRawOf(g.state)!
      expect(s, '場景開了').toBeTruthy()
      g.state.ext.scene = { ...s, audience: true }
      stopScene(g)
      return fame(g)
    }
    expect(run([{ kind: 'fame', amount: 3 }])).toBe(3)
    expect(run([{ kind: 'cash', amount: 1 }])).toBe(2)
  })

  it('成人時段直播：場景不另外加，收播照舊 +1', () => {
    const g = make({ rec: true })
    g.commit(slotStart(g.k, g.state, { kind: 'adult', hours: 1 }))
    const before = fame(g)
    g.commit(slotScene(g.k, g.state))
    expect(sceneRawOf(g.state)!.audience).toBe(true)
    stopScene(g)
    expect(fame(g)).toBe(before)
    g.commit(slotEnd(g.k, g.state))
    expect(fame(g)).toBe(before + 1)
  })
})

describe('打工做到成人階段', () => {
  const at = (stage: number): Game => {
    const g = make()
    standAt(g, BODY_BLOCKS.clinics, 'F1')
    const w = readWork(g.state)
    w.jobs.j_d3 = { shifts: 1, minutes: 120, stage, asked: true, last: null }
    g.state.ext.work = w as never
    return g
  }
  const work = (g: Game): Report[] => g.commit(shift(g.k, g.state, 'j_d3', 2))
  it('一般階段不加；成人階段的一班 +1，和場景合計每週 10 點', () => {
    const a = at(0)
    expect(linesOf(work(a), 'work.shift')).not.toContain('豔名')
    expect(fame(a)).toBe(0)
    const g = at(1)
    expect(linesOf(work(g), 'work.shift')).toContain('豔名（診所區）：+1')
    expect(fame(g)).toBe(1)
    for (let i = 0; i < 5; i++) solo(g, { audience: true })
    expect(fame(g)).toBe(10)
    expect(linesOf(work(g), 'work.shift')).not.toContain('豔名')
    expect(fame(g)).toBe(10)
  })
})

describe('直播的時數與人氣', () => {
  it('1、2、3 小時的打賞各乘 1、1.5、2；預覽、進行中與收播同一個數字；熱度照舊只 +1、+2', () => {
    const g = make({ rec: true })
    const heat = (h: number) => slotPreview(g.k, g.state, { kind: 'chat', hours: h }).heat!.success
    expect([heat(2) - heat(1), heat(3) - heat(1)]).toEqual([1, 2])
    for (const [hours, mult] of [[1, 1], [2, 1.5], [3, 2]] as const) {
      const h = make({ rec: true })
      const pv = slotPreview(h.k, h.state, { kind: 'chat', hours })
      expect(pv.tips_mult).toBe(mult)
      for (const r of ['fumble', 'fail', 'success', 'critical'] as const) expect(pv.tips![r]).toBe(Math.floor(pv.heat![r] * 8 * mult))
      const [start] = h.commit(slotStart(h.k, h.state, { kind: 'chat', hours }))
      const want = pv.tips![start!.outcome.result as 'fail']
      expect(liveView(h.k, h.state).session).toMatchObject({ tips: want, projection: { tips: want } })
      const [end] = h.commit(slotEnd(h.k, h.state))
      expect(end!.timeline.find((b) => b.tag === 'live.end')!.data!.tips).toBe(want)
    }
  })

  it('slot.hour_tips 可以蓋掉；格式不對的回報問題、照預設', () => {
    expect(liveRules(make({ content: { live_rule: [{ id: 'default', slot: { hour_tips: [1, 1, 1] } }] } }).k).slot.hour_tips).toEqual([1, 1, 1])
    for (const bad of [[1, 2], [1, 2, -1], 'x', [1, 2, 11]]) expect(liveProblems({ id: 'default', slot: { hour_tips: bad } }).join('')).toContain('hour_tips')
    expect(liveProblems({ id: 'default', slot: { hour_tips: [1, 1.5, 2] } })).toEqual([])
  })
})

describe('規則表：資料和程式的預設一樣', () => {
  it('新的數字', () => {
    expect(DEFAULT_LEWD_RULES.fame_week_cap).toBe(10)
    expect((lewdData[0] as Rec).fame_week_cap).toBe(10)
    expect(lewdRules(make().k).fame_week_cap).toBe(10)
    expect((sceneData[0] as Rec).fame_watched).toBe(2)
    expect((workData[0] as Rec).fame_adult).toBe(1)
    expect(workRules(make({ content: { work_rule: [{ id: 'default', fame_adult: 4 }] } }).k).fame_adult).toBe(4)
    expect((liveData[0] as Rec).slot.hour_tips).toEqual([1, 1.5, 2])
    expect(DEFAULT_LIVE_RULES.slot.hour_tips).toEqual([1, 1.5, 2])
    expect(DEFAULT_IDOL_RULES.live).toEqual({ heat: 6, pop: 1, hot_heat: 10, hot_pop: 2 })
    expect((idolData[0] as Rec).live).toEqual(DEFAULT_IDOL_RULES.live)
    const cost = { basement: 100, livehouse: 300, theater: 800, festival: 1800, dome: 1800 }
    expect(DEFAULT_SHOWS.find((x) => x.id === 'concert')!.cost).toEqual(cost)
    expect((showData as Rec[]).find((x) => x.id === 'concert')!.cost).toEqual(cost)
  })
})
