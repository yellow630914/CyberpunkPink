// 工單 fix-v016 S2 的 B9（dev/work/l9-l12-verify-B.md 第 9 條；長局 L9 的 0038）：多段事件換段時，下一段的文字進紀錄與之後的請求。
// 規格：自己一份報告，排在選完的那一份（有場景時排在場景收尾）後面；選完那一份自己不帶下一段（4730：正文不提前帶到還沒發生的下一步）。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, GameState, Launch, Origin, ReportDraft } from '../../src'
import { chooseOption, directorFeature, eventRunFeature, eventView } from '../../src/features/director'
import { npcsFeature, readNpcs } from '../../src/features/npcs'
import { recipeData } from '../../src/shell/ai/recipe'
import { makeGame } from '../../src/testkit'

type Fx = Record<string, unknown>
const opt = (id: string, text: string, o: Fx = {}): Fx => ({ id, text, outcomes: { any: [] }, ...o })
const EVENTS: Fx[] = [
  {
    id: 'ev_long', scope: 'street', triggers: ['enter_block'], text: '一輛黑車停在你面前。',
    cast: [{ role: 'a', gen: { name: '阿岩', gender: 'male' } }],
    stages: [
      { text: '車窗降下來。', options: [opt('get_in', '上車。'), opt('leave', '走開。', { ends: true })] },
      { text: '$a遞給你一個信封，{他}說只有一個晚上。', options: [opt('take', '收下。')] },
      { options: [opt('bye', '下車。')] },
    ],
  },
  {
    id: 'ev_scene', scope: 'street', triggers: ['enter_block'], text: '有人在等你。',
    stages: [
      { text: '門開了。', options: [opt('stay', '留下。', { adult_scene: { when: 'always', nature: 'consensual', role: 'lead', circles: [['$pc']], solo: undefined, goal: 'x' } })] },
      { text: '天亮了，桌上留著一張字條。', options: [opt('read', '看字條。')] },
    ],
  },
]
const pack = (events: Fx[]): ContentPack => ({ id: 's2_b9', content: { event_scope: [{ id: 'street', triggers: { enter_block: 1 }, cooldown_hours: 0, repeat_days: 0 }], event: events } }) as unknown as ContentPack

const KEY = 'scene_stub'
/** 成人場景的替身：開了就佔著，scene.end 收掉（發 activity.end，和真的場景同一個接縫）。 */
const sceneStub: Feature = {
  id: KEY,
  install(k) {
    k.activity.define({
      kind: 'scene', owner: KEY, order: 20, active: (s) => (s.ext[KEY] ? { id: 'sc1', label: '成人場景' } : null), allow: ['commit:scene.'], reason: () => '場景進行中。',
      start: (_k, s, _setup, origin) => [{ kind: 'social', action: 'scene.start', location: { ...s.location }, party: [], timeline: [], changes: [{ op: 'ext', key: KEY, value: { origin } }], outcome: { result: 'open', summary: '場景開了。' } }],
    })
  },
}
const make = (events: Fx[], features: Feature[] = []) =>
  makeGame({ features: [directorFeature, eventRunFeature, npcsFeature, ...features], content: [pack(events)], seed: 7, patch: { time: { day: 3, hour: 10, minute: 0 } } }).game
type G = ReturnType<typeof make>
const open = (g: G, event: string) => g.launch('event', { event }, { by: 'toy', ref: 'x1' })
const continuity = (g: G, at?: number): string => {
  const state = (at === undefined ? g.state : { ...g.state, reports: g.state.reports.slice(0, at) }) as GameState
  return recipeData(g.k, state, [{ kind: 'continuity', count: [12, 0, 50], chars: 2000 }], {}, { task: 'narrate', target: 'narrate', who: [], adult: false, scan: '' })[0]?.[1] ?? ''
}

describe('待編號 B9 多段事件換段：下一段的文字接著寫進紀錄', () => {
  it('選完的那一份只有選項與結果；下一段的字自己一份、排在後面，代號與人稱都換好', () => {
    const g = make(EVENTS.slice(0, 1))
    open(g, 'ev_long')
    const out = g.commit(chooseOption(g.k, g.state, 'get_in'))
    expect(out.map((r) => r.action)).toEqual(['event.choose', 'event.open'])
    const name = eventView(g.k, g.state)!.cast[0]!.name
    expect(out[1]!.outcome).toEqual({ result: 'stage', summary: `${name}遞給你一個信封，他說只有一個晚上。` })
    expect(out[1]!.outcome.summary).toBe(eventView(g.k, g.state)!.text)
    expect(out[1]!.timeline.map((b) => [b.tag, b.data?.event, b.data?.stage])).toEqual([['event.stage', 'ev_long', 1]])
    // 選完那一份（寫正文用的就是它）不提前帶到下一段
    expect(JSON.stringify(out[0])).not.toContain('信封')
    // 只是把下一段打開：不宣告 AI 改寫、不進 NPC 的記憶
    expect(out[1]!.texts).toBeUndefined()
    expect((readNpcs(g.state).memories ?? []).map((m) => m.text)).toEqual([])
  })

  it('之後的請求看得到這一段（照發生的順序，一次）；寫選完那一份的正文時看不到', () => {
    const g = make(EVENTS.slice(0, 1))
    open(g, 'ev_long')
    const before = g.state.reports.length
    g.commit(chooseOption(g.k, g.state, 'get_in'))
    const rows = continuity(g).split('\n')
    expect(rows.filter((x) => x.includes('信封'))).toHaveLength(1)
    expect(rows.findIndex((x) => x.includes('上車'))).toBeLessThan(rows.findIndex((x) => x.includes('信封')))
    expect(continuity(g, before)).not.toContain('信封')
  })

  it('下一段沒有自己的字（視窗沿用開頭）、或這一選就收尾：不多寫一份', () => {
    const g = make(EVENTS.slice(0, 1))
    open(g, 'ev_long')
    g.commit(chooseOption(g.k, g.state, 'get_in'))
    expect(g.commit(chooseOption(g.k, g.state, 'take')).map((r) => r.action)).toEqual(['event.choose'])
    expect(g.commit(chooseOption(g.k, g.state, 'bye')).map((r) => r.action)).toEqual(['event.close'])
    const h = make(EVENTS.slice(0, 1))
    open(h, 'ev_long')
    expect(h.commit(chooseOption(h.k, h.state, 'leave')).map((r) => r.action)).toEqual(['event.close'])
  })

  it('選項開了成人場景：場景做完才寫下一段', () => {
    const g = make(EVENTS.slice(1), [sceneStub])
    open(g, 'ev_scene')
    const before = g.state.reports.length
    g.commit(chooseOption(g.k, g.state, 'stay'))
    expect(g.state.reports.slice(before).map((r) => r.action)).toEqual(['event.choose', 'scene.start'])
    const origin = (g.state.ext[KEY] as { origin: Origin }).origin as Launch['origin'] & Origin
    const end = g.k.hooks.run('activity.end', { state: g.state, kind: 'scene', id: 'sc1', origin, outcome: 'done', result: {} } as never).flatMap((h) => (h.result as { changes?: ReportDraft['changes'] } | undefined)?.changes ?? [])
    const out = g.commit({ kind: 'social', action: 'scene.end', location: {}, party: [], timeline: [], changes: [{ op: 'ext', key: KEY, value: null }, ...end], outcome: { result: 'done', summary: '場景結束。' } } as ReportDraft)
    expect(out.map((r) => r.outcome.summary)).toEqual(['場景結束。', '天亮了，桌上留著一張字條。'])
  })
})
