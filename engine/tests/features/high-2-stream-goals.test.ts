// 路線圖「高優先」第 2 項（docs/plan/PLAN.md 3.1 節）：直播目標的事件擴充——只接報告裡已有資料、不必新掛點的兩個事件，和用到它們的三條目標一起進包。
// 規格：DATA 9.2 節（target_out、target_down_before_others）；COMMISSION_TEMPLATES 暗殺、獵溺、心智的直播目標；dev/adr/0122。不變式 3692～3694。
// 測試用 makeBattleGame 的首領戰（真的戰鬥引擎；origin.ext.decisive 標成決定性的那一場）：要精確的數字時用「假的戰鬥一步」（action battle.step 的報告，帶退出戰鬥的那幾拍），
// 真的戰鬥打完只驗 counts 和每一步報告裡的拍子對得上。
// 跑法：npx vitest run tests/features/high-2-stream-goals.test.ts

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { BattleSetup, ContentEntry, ReportDraft, TimelineBeat } from '../../src'
import { goLive, liveFeature, readLive } from '../../src/features/live'
import { EVENTS, KEY_EVENTS, NUMBER_EVENTS, STAGE_EVENTS, goalMet, goalProblems, readGoal } from '../../src/features/live/model'
import type { TestGame } from '../../src/testkit'
import { BATTLE_SETUPS, METER_CONTENT, TEST_COMBAT, makeBattleGame, meterFeature, playOut, testMeter } from '../../src/testkit'

type Rec = Record<string, any>
type G = TestGame['game']

// 三條目標照正式包的 check（scope 改成 combat：測試用戰鬥直播抽它們；正式包是 commission）
const GOALS = {
  first: { id: 'goal_target_first', text: '先打倒目標，再打倒其他人。', scope: ['combat'], check: { event: 'target_down_before_others', stage: 'decisive' }, heat: 3, tip_per_grade: 200 },
  suppress: { id: 'goal_beat_suppress', text: '第 2 回合以內把他制伏。', scope: ['combat'], check: { event: 'target_out', key: 'subdued', stage: 'decisive', value_max: 2 }, heat: 3, tip_per_grade: 220 },
  pin: { id: 'goal_one_pin', text: '只釘住他一次就收掉。', scope: ['combat'], check: { event: 'target_out', key: 'pinned', stage: 'decisive', count_min: 1, count_max: 1 }, heat: 3, tip_per_grade: 200 },
}
const ALL = [GOALS.first, GOALS.suppress, GOALS.pin]
/** 戰鬥直播模板：三條全抽 */
const PICK_ALL: Rec = { id: 'st_combat', name: '戰鬥直播', scope: 'combat', highlights: [{ event: 'foe_down', heat: 1 }], goals: { pick: [3, 3] } }

/** 首領戰（f1、f2、f4 是雜兵，f3 是首領）；decisive 是委託副本最後一個階段開戰時寫的標記 */
const bossFight = (decisive = true, base: BattleSetup = BATTLE_SETUPS.boss(1)): BattleSetup => ({ ...base, origin: { ...base.origin, ext: decisive ? { commission: 'c1', decisive: true } : { commission: 'c1' } } })

function liveGame(o: { setup?: BattleSetup; seed?: number } = {}): G {
  const g = makeBattleGame({
    features: [TEST_COMBAT, meterFeature(testMeter({ kind: 'subs', owner: 'ch_toy', name: '訂閱', min: 0, max: Infinity, start: 0, keyed: 'none' })), liveFeature],
    content: [METER_CONTENT, { id: 'h2_pack', content: { stream_goal: ALL as ContentEntry[], stream_template: [PICK_ALL as ContentEntry] } }],
    seed: o.seed ?? 11, patch: { meters: { subs: { _: 1000 } } }, battle: o.setup ?? bossFight(),
  }).game
  g.commit(goLive(g.k, g.state))
  return g
}

const tag = (t: string, data: Rec = {}): TimelineBeat => ({ layer: 'meat', text: t, tag: t, data })
/** 退出戰鬥那一拍（核心的 leave：tag 照 how，data 帶 target、how、rank、side） */
const TAG_OF: Rec = { subdued: 'subdue', surrendered: 'surrender', fled: 'flee', jacked_out: 'jack_out', pinned: 'pin' }
const leave = (target: string, rank: string, how = 'down', side = 'foe'): TimelineBeat => tag(TAG_OF[how] ?? 'down', { target, how, rank, side })
const step = (...beats: TimelineBeat[]): ReportDraft => ({ kind: 'combat', action: 'battle.step', location: {}, party: [], timeline: beats, changes: [], outcome: { result: 'ok', summary: '測試。' } })

const ses = (g: G): Rec => readLive(g.state).session as unknown as Rec
const met = (g: G, goal: Rec): boolean => goalMet(goal.check, ses(g).counts, ses(g).peak)
const ok = { text: '一句話。', scope: ['commission'] }

describe('不變式 3692：直播目標多 target_out、target_down_before_others 兩種事件（格式）', () => {
  it('兩種都在封閉清單、都帶決定性的標記；target_out 帶鍵（怎麼退出的）與數字（回合）', () => {
    for (const ev of ['target_out', 'target_down_before_others']) {
      expect(EVENTS as readonly string[]).toContain(ev)
      expect(STAGE_EVENTS as readonly string[]).toContain(ev)
    }
    expect(KEY_EVENTS as readonly string[]).toContain('target_out')
    expect(NUMBER_EVENTS as readonly string[]).toContain('target_out')
    expect(KEY_EVENTS as readonly string[]).not.toContain('target_down_before_others')
    for (const g of ALL) expect(goalProblems(g as Rec)).toEqual([])
    expect(readGoal(GOALS.suppress as never)!.check).toEqual({ event: 'target_out', key: 'subdued', stage: 'decisive', value_max: 2 })
    expect(goalProblems({ ...ok, check: { event: 'target_down_before_others', key: 'down' } }).join()).toContain('check.key 只有帶鍵的事件')
    expect(goalProblems({ ...ok, check: { event: 'target_down_before_others', value_max: 2 } }).join()).toContain('check.value_max 只有帶一個數字的事件')
    expect(goalProblems({ ...ok, check: { event: 'target_out', value: 2 } }).join()).toContain('value_min、value_max')
  })

  it('欄位表的事件列舉和引擎的封閉清單一樣；key、stage、value_min、value_max 的 onlyWhen 有新的事件', () => {
    const schema = JSON.parse(readFileSync(new URL('../../data/schemas/stream_goal.json', import.meta.url), 'utf8')) as Rec
    const props = schema.properties.check.properties
    expect(props.event.enum).toEqual([...EVENTS])
    for (const ev of EVENTS) expect(props.event['x-cpp'].labels[ev], ev).toBeTruthy()
    expect(props.key['x-cpp'].onlyWhen.event).toEqual([...KEY_EVENTS])
    expect(props.stage['x-cpp'].onlyWhen.event).toEqual([...STAGE_EVENTS])
    expect(props.value_min['x-cpp'].onlyWhen.event).toEqual([...NUMBER_EVENTS])
    expect(props.value_max['x-cpp'].onlyWhen.event).toEqual([...NUMBER_EVENTS])
  })

  it('正式包的三條目標用新的事件、過得了格式（goal_target_first 接回原意；goal_beat_suppress、goal_one_pin 接近原意）', () => {
    const pack = JSON.parse(readFileSync(new URL('../../packs/base/pack.json', import.meta.url), 'utf8')) as Rec
    const byId = new Map<string, Rec>((pack.content.stream_goal as Rec[]).map((g) => [g.id, g]))
    expect(byId.get('goal_target_first')!.check).toEqual({ event: 'target_down_before_others', stage: 'decisive' })
    expect(byId.get('goal_beat_suppress')!.check).toEqual({ event: 'target_out', key: 'subdued', stage: 'decisive', value_max: 2 })
    expect(byId.get('goal_one_pin')!.check).toEqual({ event: 'target_out', key: 'pinned', stage: 'decisive', count_min: 1, count_max: 1 })
    for (const id of ['goal_target_first', 'goal_beat_suppress', 'goal_one_pin']) expect(goalProblems(byId.get(id)!), id).toEqual([])
  })
})

describe('不變式 3693：目標是那一場位階最高的敵人（精英以上）；target_out 每次退出記一次，key 是 how、value 是回合', () => {
  it('決定性的那一場第 1 回合制伏首領：goal_beat_suppress 達成；釘住、打倒雜兵不算', () => {
    const g = liveGame()
    expect(ses(g).goals.map((x: Rec) => x.id).sort()).toEqual(['goal_beat_suppress', 'goal_one_pin', 'goal_target_first'])
    expect(met(g, GOALS.suppress)).toBe(false)
    g.commit(step(leave('f1', 'minion', 'subdued')))
    expect(ses(g).counts.target_out).toBeUndefined()
    g.commit(step(leave('f3', 'boss', 'subdued')))
    expect(ses(g).counts).toMatchObject({ target_out: 1, 'target_out?key=subdued&stage=decisive&max=2': 1 })
    expect(met(g, GOALS.suppress)).toBe(true)
    expect(met(g, GOALS.pin)).toBe(false)
  })

  it('第 3 回合才制伏：回合超過 value_max，goal_beat_suppress 沒有達成', () => {
    const g = liveGame()
    g.state.battle!.round = 3
    g.commit(step(leave('f3', 'boss', 'subdued')))
    expect(ses(g).counts.target_out).toBe(1)
    expect(ses(g).counts['target_out?key=subdued&stage=decisive&max=2']).toBeUndefined()
    expect(met(g, GOALS.suppress)).toBe(false)
  })

  it('釘住首領一次：goal_one_pin 達成；掙脫之後再釘一次就是兩次，不算', () => {
    const g = liveGame()
    g.commit(step(leave('f3', 'boss', 'pinned')))
    expect(ses(g).counts['target_out?key=pinned&stage=decisive']).toBe(1)
    expect(met(g, GOALS.pin)).toBe(true)
    g.commit(step(leave('f3', 'boss', 'pinned')))
    expect(met(g, GOALS.pin)).toBe(false)
  })

  it('不是決定性的那一場：照樣記 target_out，但寫 stage: decisive 的目標不算', () => {
    const g = liveGame({ setup: bossFight(false) })
    g.commit(step(leave('f3', 'boss', 'subdued')))
    expect(ses(g).counts.target_out).toBe(1)
    expect(met(g, GOALS.suppress)).toBe(false)
  })

  it('敵人都是雜兵：沒有目標，兩種事件都不記', () => {
    const g = liveGame({ setup: bossFight(true, BATTLE_SETUPS.encounter(1)) })
    g.commit(step(leave('f1', 'minion', 'subdued')))
    expect(ses(g).counts.target_out).toBeUndefined()
    expect(ses(g).counts.target_down_before_others).toBeUndefined()
  })
})

describe('不變式 3694：target_down_before_others 是那一場第一個被打倒的敵人就是目標（逃走、拔線、被帶走不算被打倒）', () => {
  it('首領第一個倒下：goal_target_first 達成', () => {
    const g = liveGame()
    g.commit(step(leave('f3', 'boss', 'down'), leave('f1', 'minion', 'down')))
    expect(ses(g).counts).toMatchObject({ target_down_before_others: 1, 'target_down_before_others?stage=decisive': 1 })
    expect(met(g, GOALS.first)).toBe(true)
  })

  it('雜兵先倒（同一步裡的順序、或之前的報告已經倒了）：沒有達成', () => {
    const g = liveGame()
    g.commit(step(leave('f1', 'minion', 'down'), leave('f3', 'boss', 'down')))
    expect(ses(g).counts.target_down_before_others).toBeUndefined()
    expect(met(g, GOALS.first)).toBe(false)
    const h = liveGame()
    h.state.battle!.units.f2!.out = 'burnout'
    h.commit(step(leave('f3', 'boss', 'down')))
    expect(ses(h).counts.target_down_before_others).toBeUndefined()
  })

  it('雜兵逃走不算被打倒：之後首領第一個被打倒照樣達成；首領逃走記 target_out（key fled）但不是打倒', () => {
    const g = liveGame()
    g.commit(step(leave('f1', 'minion', 'fled'), leave('f3', 'boss', 'surrendered')))
    expect(ses(g).counts.target_down_before_others).toBe(1)
    const h = liveGame()
    h.commit(step(leave('f3', 'boss', 'fled')))
    expect(ses(h).counts.target_out).toBe(1)
    expect(ses(h).counts.target_down_before_others).toBeUndefined()
  })
})

describe('真的戰鬥打完：target_out 與 target_down_before_others 和每一步報告裡退出戰鬥的拍子對得上', () => {
  it('首領戰（決定性的那一場）打贏：首領退出一次；第一個被打倒的是首領才記 target_down_before_others', () => {
    for (const seed of [3, 5, 8]) {
      const g = liveGame({ seed })
      const out = playOut(g, 800)
      const ids = new Set(g.state.battle!.steps)
      let outs = 0
      let first: string | undefined
      for (const r of g.state.reports.filter((x) => ids.has(x.id))) for (const b of r.timeline) {
        const d = (b.data ?? {}) as Rec
        if (!['down', 'subdue', 'surrender', 'flee', 'jack_out', 'pin'].includes(b.tag ?? '') || d.side !== 'foe' || typeof d.how !== 'string') continue
        if (d.rank === 'boss') outs += 1
        if (first === undefined && ['down', 'burnout', 'subdued', 'surrendered', 'pinned'].includes(d.how)) first = d.rank
      }
      const c = ses(g).counts
      expect(c.target_out ?? 0, `seed ${seed}`).toBe(outs)
      expect(c['target_down_before_others?stage=decisive'] ?? 0, `seed ${seed}`).toBe(first === 'boss' ? 1 : 0)
      if (out.outcome === 'win') expect(outs, `seed ${seed}`).toBeGreaterThanOrEqual(1)
    }
  })

  it('只有首領一個人的決定性那一場打贏：第一個被打倒的就是他，goal_target_first 達成', () => {
    const base = bossFight()
    const g = liveGame({ setup: { ...base, foes: [base.foes[2]!] }, seed: 3 })
    expect(playOut(g, 800).outcome).toBe('win')
    expect(ses(g).counts).toMatchObject({ target_out: 1, target_down_before_others: 1, 'target_down_before_others?stage=decisive': 1 })
    expect(met(g, GOALS.first)).toBe(true)
  })
})
