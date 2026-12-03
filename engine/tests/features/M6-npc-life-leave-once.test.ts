// 回歸：dev/reviews/2026-12-03-M6-ui.md 必修 M1。一次補推好幾個日子 tick 時，同一個人被挖走（leave）只推一次 roster.leave，
// 不然第二筆驗證失敗、整份報告被拒。替身的 roster.leave 跟真的一樣：不在名冊上就驗證失敗，套用之後真的離開名冊。
// 機率一律 p: 1，不靠運氣。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, Kernel, ReportDraft } from '../../src'
import { meetNpc, npcsFeature, setLifeSettings } from '../../src/features/npcs'
import { makeGame } from '../../src/testkit'

const roster = (s: { ext: Record<string, unknown> }): string[] => (s.ext.test_roster as string[] | undefined) ?? []
const STRICT_ROSTER: Feature = {
  id: 'test_strict_roster',
  install(k: Kernel) {
    for (const kind of ['district', 'block', 'path']) k.content.defineKind({ kind, owner: 'test', validate: () => [] })
    k.conditions.register<{ kind: string; who: string }>({ kind: 'in_roster', owner: 'test', validate: () => [], test: (c, ctx) => roster(ctx.state).includes(c.who) })
    k.changes.register<Change & { who: string }>({
      op: 'roster.leave', owner: 'test',
      validate: (s, c) => (roster(s).includes(c.who) ? [] : [`${c.who} 不在名冊上`]),
      apply: (s, c) => { s.ext.test_roster = roster(s).filter((id) => id !== c.who) },
    })
    k.changes.register<Change & { ids: string[] }>({ op: 'test.roster.set', owner: 'test', validate: () => [], apply: (s, c) => { s.ext.test_roster = [...c.ids] } })
  },
}

const person = (id: string, name: string) => ({ id, name, kind: 'citizen', age: 28, wealth: 3, home: { district: 'd_a' }, haunts: [{ district: 'd_a' }] })
const pack = (): ContentPack => ({
  id: 'leave_once',
  content: {
    faction: [{ id: 'f_x', name: '甲幫', short: '甲', class: 'street' }],
    district: [{ id: 'd_a', name: '甲區', grade: 1 }],
    block: [], path: [],
    name_pool: [{ id: 'np', family: ['陸'], given: ['守仁', '曉雯'] }],
    npc_gen: [{ id: 'ng_a', district: 'd_a', citizens: 0, runners: 0, occupations: [], factions: [], names: ['np'] }],
    npc: [person('npc_ray', '雷'), person('npc_xiaomai', '小麥')],
    npc_life_rule: [{ id: 'default', life: { job: { chance: 0, promote_chance: 0 }, injured: { chance: 0 }, arrest: { base: 0, per: 0 }, debt: { chance: 0 }, sink: { chance: 0 }, implant: { chance: 0 } }, roster: { chance: 0 } }],
    npc_life: [{ id: 'nl_poach', p: 1, who: ['npc_ray', 'npc_xiaomai'], result: { leave: true } }],
  } as unknown as ContentPack['content'],
})

const draft = (changes: ReportDraft['changes'], action: string): ReportDraft => ({
  kind: 'action', action, location: { district: 'd_a' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
})

describe('NPC 日子：多 tick 補推的 roster.leave', () => {
  it('一次推五天、每天都中被挖走：報告不丟錯，每個人只離開一次、名冊清空', () => {
    const g = makeGame({
      features: [STRICT_ROSTER, npcsFeature], content: [pack()], seed: 7, actors: [],
      patch: { time: { day: 3, hour: 10, minute: 0 }, location: { district: 'd_a' } },
    }).game
    g.commit(draft([{ op: 'test.roster.set', ids: ['npc_ray', 'npc_xiaomai'] } as Change], 'test.roster'))
    for (const id of ['npc_ray', 'npc_xiaomai']) g.commit(meetNpc(g.k, g.state, id))
    g.commit(setLifeSettings(g.k, g.state, { npcLifeEvery: 1 }))
    expect(() => g.commit(draft([{ op: 'time', minutes: 5 * 1440 }], 'test.wait'))).not.toThrow()
    const life = g.state.reports.filter((r) => r.action === 'npc.life')
    const leaves = life.flatMap((r) => r.changes.filter((c) => c.op === 'roster.leave').map((c) => (c as Change & { who: string }).who))
    expect(leaves.sort()).toEqual(['npc_ray', 'npc_xiaomai'])
    expect(roster(g.state)).toEqual([])
  })
})
