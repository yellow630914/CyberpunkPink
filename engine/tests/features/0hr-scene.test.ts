// 驗收測試：dev/work/0hr-scene.md（cpp-feature）。成人場景的結算與流程：沉溺兩句的寫法（0f3）、場景花時間（使用者 2026-12-11；LEWD_SYSTEM 3.4 節）、
// 目的的來源（0fr C13）、每回合的敘述句（0fr C15）。內容一律用測試自帶的最小假資料；新不變式 3111、3112：場景結束的報告帶 time 變更，分鐘數來自規則表 scene_rule.time。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, Report } from '../../src'
import { toMinutes } from '../../src'
import { characterFeature } from '../../src/features/character'
import { GLOW_KEY } from '../../src/features/character/afterglow'
import { lewdFeature } from '../../src/features/lewd'
import type { SceneInput } from '../../src/features/scene'
import { sceneAct, sceneFeature, sceneGateSummary, sceneRawOf } from '../../src/features/scene'
import { GLOW_TIMER_KEY } from '../../src/features/scene/end'
import type { ActorOverrides } from '../../src/testkit'
import { METER_CONTENT, makeActor, makeGame, meterFeature, testMeter } from '../../src/testkit'

const AFFINITY = testMeter({ kind: 'affinity', owner: 'test', name: '親密度', min: -100, max: 100, keyed: 'npc' })
const bridge = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
const PACK: ContentPack = {
  id: 'hr_test',
  content: {
    night_skill: [],
    position: [{ id: 'pos_face', name: '面對面', people: 2, roles: [{ id: 'a', upper: true }, { id: 'b', upper: false }], mult: { a: 1, b: 1.5 }, initiative_drift: 3, tags: [], unlocked_by: null, links: [{ from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['a', 'hand_l'], to: ['b', 'chest'] }] }],
    item: [],
    tendency_tag: [],
  },
}
/** 替身的委託：旗標 t.commission 開著就算進行中（放行場景的報告）。 */
const COMMISSION: Feature = {
  id: 'hr_commission',
  install: (k) => k.activity.define({ kind: 'commission', owner: 'hr_commission', order: 90, active: (s) => (s.flags['t.commission'] ? { id: 'c', label: 'c' } : null), allow: ['commit:scene.'], reason: () => '委託進行中。' }),
}

type Game = ReturnType<typeof makeGame>['game']

function game(o: { rules?: Record<string, unknown>; pc?: ActorOverrides } = {}): Game {
  const person = (id: string, name: string) => makeActor({ id, name, role: 'npc', gender: 'female', ext: { bridge, scene: { skills: [], positions: [] } } })
  return makeGame({
    features: [characterFeature, lewdFeature, meterFeature(AFFINITY), sceneFeature, COMMISSION],
    content: [PACK, METER_CONTENT, ...(o.rules ? [{ id: 'rules', content: { scene_rule: [{ id: 'default', ...o.rules }] } } as ContentPack] : [])],
    pc: { ...o.pc, ext: { bridge, scene: { skills: [], positions: [] }, tendency: { axes: { relation: 0, sense: 0, body: 0, costume: 0 }, points: { relation: 0, sense: 0, body: 0, costume: 0 }, tags: {} } } },
    actors: [person('npc_ann', '安')],
  }).game
}
const raw = (g: Game) => sceneRawOf(g.state)!
const begin = (g: Game, by = 'test', o: Record<string, unknown> = {}): void => {
  g.launch('scene', { with: ['npc_ann'], nature: 'mutual', mode: 'full', ...o }, { by })
  for (const id of Object.keys(raw(g).pairs)) raw(g).pairs[id]!.fit = 70
}
const stop = (g: Game): Report => g.commit(sceneAct(g.k, g.state, { kind: 'stop' } as SceneInput, {}))[0]!
const clock = (g: Game): number => toMinutes(g.state.time)
const aff = (g: Game, n: number): void => { g.state.meters.affinity = { ...(g.state.meters.affinity ?? {}), npc_ann: n } }

describe('場景花時間：結束時一次加上，每回合 5 分鐘、最少 15 分鐘（規則表 scene_rule.time）', () => {
  it('第 1 回合就停下：最少 15 分鐘；報告有 time 變更與一句「過了 15 分鐘」', () => {
    const g = game()
    begin(g)
    const t0 = clock(g)
    const r = stop(g)
    expect(r.changes.filter((c) => c.op === 'time')).toEqual([{ op: 'time', minutes: 15 }])
    expect(clock(g) - t0).toBe(15)
    expect(r.narration!.results).toContain('這一場過了 15 分鐘。')
  })
  it('回合數 × 5：走到第 8 回合是 40 分鐘；沒有寫死：規則表改成每回合 10、最少 20 就跟著變', () => {
    const g = game()
    begin(g)
    raw(g).round = 8
    const t0 = clock(g)
    stop(g)
    expect(clock(g) - t0).toBe(40)
    const h = game({ rules: { time: { round_minutes: 10, min_minutes: 20 } } })
    begin(h)
    raw(h).round = 1
    const u0 = clock(h)
    stop(h)
    expect(clock(h) - u0).toBe(20)
    const j = game({ rules: { time: { round_minutes: 10, min_minutes: 20 } } })
    begin(j)
    raw(j).round = 6
    const v0 = clock(j)
    stop(j)
    expect(clock(j) - v0).toBe(60)
  })
  it('委託進行中的場景（副本裡帶走那一段、階段目標）不另外花時間：沒有 time 變更', () => {
    const g = game()
    begin(g)
    g.state.flags['t.commission'] = true
    const t0 = clock(g)
    const r = stop(g)
    expect(r.changes.some((c) => c.op === 'time')).toBe(false)
    expect(clock(g)).toBe(t0)
    expect(r.narration!.results!.join('')).not.toMatch(/分鐘/)
  })
  it('餘韻帶著走：場景花的時間不讓餘韻在場景裡就消掉，計時從結束那一刻起算（鍵與 character 的 GLOW_KEY 一致）', () => {
    expect(GLOW_TIMER_KEY).toBe(GLOW_KEY)
    const g = game()
    begin(g)
    g.state.actors.pc!.afterglow = 2
    raw(g).round = 5
    const t0 = clock(g)
    stop(g)
    expect(g.state.actors.pc!.afterglow).toBe(2)
    expect(g.state.actors.pc!.ext[GLOW_KEY]).toBe(t0 + 25)
  })
})

describe('沉溺兩句（0f3）', () => {
  const floorGame = (): Game => {
    const g = game({ pc: { sink: 5 } })
    g.k.stats.addStatProvider('sink_floor', 'test', () => [{ label: '朱雀橋', value: 3, source: 'cyber' }, { label: '抑制劑', value: 2, source: 'drug' }])
    return g
  }
  it('實際變動是 0（被下限擋掉）：不寫「這一場的沉溺」；提醒說清是往回拉的那一筆、下限多少、哪幾件造成', () => {
    const g = floorGame()
    begin(g)
    aff(g, 70)
    const r = stop(g)
    expect(g.state.actors.pc!.sink).toBe(5)
    expect(r.narration!.results!.join('')).not.toMatch(/這一場的沉溺/)
    expect(r.clamps!.map((c) => c.notice)).toContain('沉溺往回拉的這一筆沒有算：你的沉溺下限是 5（來自：朱雀橋（3）、抑制劑（2）），已經沒有再往下拉的空間。')
  })
  it('實際有變動：寫數字與短名（真心、交易、被迫、其他），不用長說明', () => {
    const g = game({ pc: { sink: 10 } })
    begin(g)
    aff(g, 70)
    expect(stop(g).narration!.results).toContain('這一場的沉溺：-2（真心）。')
    const t = game({ pc: { sink: 10 } })
    begin(t, 'test', { nature: 'forced' })
    expect(stop(t).narration!.results).toContain('這一場的沉溺：+2（被迫）。')
  })
})

describe('目的的來源（0fr C13）', () => {
  it('確認框的摘要寫出目的是誰定的：行動帶出來的、事件、其他；沒有目的不寫', () => {
    const by = (who: string): string | undefined => {
      const g = game()
      begin(g, who, { goal: 'info' })
      return sceneGateSummary(g.k, g.state)!.goal_source
    }
    expect(by('adult_action')).toBe('這次互動的判定（AI 開著時由 AI 依情境定；關著時照行動寫好的設定）')
    expect(by('director')).toBe('事件寫好的')
    expect(by('commission')).toBe('委託這一階段的目標')
    expect(by('test')).toBe('這一場的開場設定')
    const g = game()
    begin(g)
    expect(sceneGateSummary(g.k, g.state)!.goal).toBeNull()
    expect(sceneGateSummary(g.k, g.state)).not.toHaveProperty('goal_source')
  })
})

describe('每回合的句子是敘述句（0fr C15）', () => {
  it('技能：用哪個部位對對方的哪個部位做了什麼，不再是「施展…接上…」', () => {
    const g = game()
    begin(g)
    const r = g.commit(sceneAct(g.k, g.state, { kind: 'skill', id: 'basic_touch', pick: { my_part: 'hand_l', their_part: 'chest' } } as SceneInput, {}))[0]!
    expect(r.outcome.summary).toBe('你用左手對安的胸做了「撫摸」。')
    expect(r.outcome.summary).not.toMatch(/施展|接上/)
  })
})

describe('每回合一句不列「等著」、系統用語改成敘述（0id）', () => {
  it('end_turn 的「等著」不進整場的每回合一句（這一步的紀錄還是有）', () => {
    const g = game()
    begin(g)
    const r = g.commit(sceneAct(g.k, g.state, { kind: 'end_turn' } as SceneInput, {}))[0]!
    expect(r.timeline.some((b) => b.text.includes('等著'))).toBe(true)
    expect(raw(g).lines.some((l) => l.text.includes('等著'))).toBe(false)
  })
})
