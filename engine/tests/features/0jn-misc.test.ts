// 0jn 的小件（dev/work/0jn.md）：睡醒的句子、任務點的 wait_for 載入檢查、條件 shift_not_fumble。
// 內容用測試自帶的最小假資料；任務鏈整條路（歡場代班）在 0gi-daiban.test.ts。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, ReportDraft } from '../../src'
import { clone, toMinutes } from '../../src'
import { questFeature, questProblems } from '../../src/features/quest'
import { readRest, restFeature, sleepGapBlock } from '../../src/features/rest'
import { workFeature } from '../../src/features/work'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>
const sys = (changes: Change[], action = 'test.setup'): ReportDraft => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })

describe('睡醒的句子（0jn）：兩小時內寫剛睡醒，之後寫過了多久', () => {
  it('剛醒寫剛睡醒；過了五個多小時寫過了多久、不再說剛睡醒', () => {
    const g = makeGame({ features: [restFeature], patch: { time: { day: 3, hour: 17, minute: 16 } } }).game
    const t0 = toMinutes(g.state.time)
    g.state.ext = { ...(g.state.ext ?? {}), rest: { ...readRest(g.state), lastSleep: t0 } }
    const gap = (): string | null => sleepGapBlock(g.k, g.state)
    expect(gap()).toMatch(/^剛睡醒，要再過/)
    g.commit(sys([{ op: 'time', minutes: 331 }]))
    expect(gap()).toMatch(/^距離上次睡醒已經過了 5 小時 31 分/)
    expect(gap()).not.toContain('剛睡醒')
  })
})

const NPCS = [{ id: 'npc_lian', name: '連' }]
const SUPPORT: ContentPack = { id: 'jn_support', content: { npc: NPCS, faction: [{ id: 'f_hiz', name: '緋櫻會', short: '緋櫻', class: 'corp' }] } } as unknown as ContentPack
const STUBS: Feature = {
  id: 'jn_stubs',
  install(k) {
    for (const kind of ['enemy', 'commission', 'block', 'district', 'event']) k.content.defineKind({ kind, owner: 'jn_stubs', validate: () => [] as string[] })
  },
}
const BASE: Rec = {
  id: 'oth_jn', title: '等的一步', line: 'other', start: { kind: 'auto' },
  nodes: [{ id: 'w', title: '等', kind: 'story', wait_for: { flags: ['oth_jn_done'], text: '等那一班' }, success: { complete: true } }],
}
const probs = (q: Rec): string[] => {
  const g = makeGame({ features: [STUBS, questFeature], content: [SUPPORT, { id: 'jn_data', content: { quest: [BASE] } } as unknown as ContentPack] }).game
  return questProblems(g.k, q, 'ready')
}

describe('任務點的 wait_for（0jn）載入檢查', () => {
  it('寫對了沒有錯', () => { expect(probs(BASE)).toEqual([]) })
  it.each([
    ['旗標空的', { flags: [], text: 'x' }, 'wait_for.flags'],
    ['旗標不是旗標名', { flags: ['Bad Flag'], text: 'x' }, 'wait_for.flags'],
    ['沒寫字', { flags: ['oth_jn_done'] }, 'wait_for.text'],
    ['多一個鍵', { flags: ['oth_jn_done'], text: 'x', extra: 1 }, 'wait_for：'],
    ['不是物件', 'x', 'wait_for：'],
  ])('%s 會被擋', (_n, w, needle) => {
    const q = clone(BASE) as Rec
    q.nodes[0].wait_for = w
    const p = probs(q)
    expect(p.some((m) => m.includes(needle)), p.join('\n')).toBe(true)
  })
})

describe('條件 shift_not_fumble（0jn）', () => {
  it('沒上過班算不是大失敗；最近一班大失敗才是假；要寫 job', () => {
    const g = makeGame({ features: [workFeature] }).game
    const c = { kind: 'shift_not_fumble', job: 'jb_x' }
    const ctx = { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules }
    expect(g.k.conditions.test(c, ctx)).toBe(true)
    expect(g.k.conditions.validate({ kind: 'shift_not_fumble' } as never).length).toBeGreaterThan(0)
  })
})
