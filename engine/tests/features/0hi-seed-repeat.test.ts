// 0i2 ③（dev/work/0hi-commission-followups.md；0hb 留的問題）：event_seed 重排與事件的 repeat_days 會不會互相擋。
// 歡場「代班」的編輯事件（ev_q_org_pleasure_editor）repeat_days 是 7，接待失敗用 event_seed 把自己重新排進去（「下一班他還會來」）。
// event_seed 的文件說「略過範圍的機率與冷卻」，但 eligibleEvents 對長出來的事件仍然查 repeat_days（d.seen），所以失敗之後要等 7 天才會再來。
// 修法：長出來的事件（o.seeded）不看 repeat_days（那是範圍機率抽到的冷卻）。不變式 3133。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, GameState, Report, ReportDraft, ReportTrigger } from '../../src'
import { effectCtx } from '../../src'
import { directorFeature, directorOf, seededOf } from '../../src/features/director'
import { makeGame } from '../../src/testkit'

type Fx = Record<string, unknown>
const STUB_EXT = 'event_stub'
const eventStub: Feature = {
  id: 'event_stub',
  install(k) {
    k.activity.define({
      kind: 'event', owner: 'event_stub', order: 30,
      active: (s) => (s.ext[STUB_EXT] ? { id: 'ev1', label: '事件視窗' } : null),
      allow: ['commit:event.', 'commit:test.'],
      reason: () => '先回應事件。',
      start(_k, state, setup, origin) {
        return [{ kind: 'event', action: 'event.start', location: { ...state.location }, party: [], timeline: [], changes: [{ op: 'ext', key: STUB_EXT, value: { setup, origin } }], outcome: { result: 'open', summary: '事件視窗開了。' } }]
      },
    })
  },
}
const START = { day: 3, hour: 21, minute: 0 }
const draftOf = (action: string, changes: ReportDraft['changes'], extra: Partial<ReportDraft> = {}): ReportDraft => ({
  kind: 'action', action, location: { district: 'test', block: 'empty_room' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: action }, ...extra,
})

const SCOPES: Fx[] = [{ id: 'rare', triggers: { work: 0 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }]
/** 和歡場的編輯事件同一種寫法：chain_only、repeat_days 7、只由 event_seed 帶出來 */
const EDITOR: Fx = { id: 'ev_editor', scope: 'rare', triggers: ['work'], chain_only: true, repeat_days: 7 }

function make() {
  return makeGame({
    features: [directorFeature, eventStub],
    content: [{ id: 'seed_repeat', content: { event_scope: SCOPES, event: [EDITOR] } as unknown as ContentPack['content'] }],
    seed: 7, patch: { time: START },
  }).game
}
type G = ReturnType<typeof make>
const seedIt = (g: G) => {
  const r = g.k.effects.resolve([{ kind: 'event_seed', id: 'ev_editor' }], effectCtx(g.k, g.state, { source: 'builtin' }))
  expect(r.errors).toEqual([])
  g.commit(draftOf('test.seed', r.changes), { turn: false })
}
const work = (g: G, minutes = 5): Report[] => g.commit(draftOf('test.work', [{ op: 'time', minutes }], { triggers: [{ point: 'work' } as ReportTrigger] }))
const opened = (g: G): string | null => ((g.state.ext[STUB_EXT] as { setup: { event: string } } | undefined)?.setup.event ?? null)
const closeWindow = (g: G) => g.commit(draftOf('event.close', [{ op: 'ext', key: STUB_EXT, value: null }]), { turn: false })
const day = (g: G): number => (g.state as GameState).time.day

describe('0i2 ③：event_seed 重排與 repeat_days 7', () => {
  it('第一次長出來：下一個觸發點就放行，導演記下今天（seen）', () => {
    const g = make()
    seedIt(g)
    work(g)
    expect(opened(g)).toBe('ev_editor')
    expect(directorOf(g.state).seen.ev_editor).toBe(day(g))
  })

  it('失敗之後事件把自己重新排進去：同一天的下一班就再來（不用等 7 天）', () => {
    const g = make()
    seedIt(g)
    work(g)
    expect(opened(g)).toBe('ev_editor')
    closeWindow(g)
    // 事件的失敗結果：event_seed 自己（下一班他還會來）
    seedIt(g)
    expect(seededOf(g.state).map((x) => x.id)).toEqual(['ev_editor'])
    work(g)
    expect(opened(g), '重排的那一件同一天再來').toBe('ev_editor')
    expect(seededOf(g.state)).toEqual([])
  })

  it('不重排就不會再來：chain_only 的事件只由 event_seed 帶出來，範圍的機率擲不到', () => {
    const g = make()
    seedIt(g)
    work(g)
    closeWindow(g)
    work(g)
    expect(opened(g)).toBeNull()
  })
})
