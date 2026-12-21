// 0ll-D（r44 存疑「內海面的代勞沒寫連動生效」）：委託給內海面的 setup.fx.from（這一段生效的連動的名字）→ 進場那一句寫「連動生效：<名字>。」，
// 不寫 from 的照舊一個字不變。內容是測試自帶的最小假資料（和 M3-netrun 同一份小子網）。
// 不變式 4364：0ll-D-2（見 dev/invariants.md）。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, Origin } from '../../src'
import { enemiesFeature } from '../../src/features/enemies'
import { exploreFeature } from '../../src/features/explore'
import { ACT_FACE, netrunFeature } from '../../src/features/netrun'
import { TEST_ACTIVITY, TEST_NET_COMBAT, makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, unknown>

const SKILLS = ['firearms', 'brawl', 'composure', 'interface', 'sync', 'stealth'].map((id) => ({ id, name: id, attr: id === 'composure' ? 'resolve' : id === 'stealth' || id === 'firearms' ? 'reflex' : id === 'interface' ? 'intellect' : 'body', desc: `${id}。` }))
const lace = (id: string, rank: string, color: string): Rec => ({
  id, name: `測試${id}`, desc: '測試用的網內敵人。', faction: 'f_a', rank, grades: [1, 5], kind: 'lace', color,
  position: { prefer: [2, 3], cover_use: 0.5 }, ai: { prefer: 'overloaded', focus: 1, flee_below: 0 },
})
const TINY = {
  id: 'tiny', name: '小子網', map_kind: 'subnet', size: [9, 7], carve: [16, 22], sight: 2, pressure: 'trace', cover: 'medium', dc: [10, 13, 16, 19, 22],
  layer: { foe: [1, 1], patrol: [0, 0], archive: [0, 1], trap: [0, 0], rest: [1, 1], safe: [0, 0], control: [0, 0], person: [0, 0] },
  commission: { foe: [1, 1], patrol: [0, 0], archive: [0, 0], trap: [0, 0], rest: [1, 1], safe: [0, 0], control: [0, 0], person: [0, 0] },
}
const PACK: ContentPack = {
  id: 'll_d_net',
  content: {
    skill: SKILLS,
    battle_status: (['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: '被干擾。', until: 'own_turn_end', turns: 1, kind: 'debuff' })),
    faction: [{ id: 'f_a', name: '甲公司', short: '甲', class: 'corp' }],
    net_region: [TINY],
    enemy: [lace('en_pink_m', 'minion', 'pink'), lace('en_pink_e', 'elite', 'pink'), lace('en_white', 'minion', 'white')],
  },
} as unknown as ContentPack

const STATS: Feature = {
  id: 'netrun_test_stats',
  install(k) {
    k.stats.defineStat({ id: 'deck_grade', owner: 'netrun_test_stats', name: '甲板', base: (state, actor) => (state.actors[actor]?.ext.testdeck ? 1 : 0) })
    k.stats.defineStat({ id: 'net_trace_start', owner: 'netrun_test_stats', name: '追蹤度的起始加減', base: (state, actor) => Number(state.actors[actor]?.ext.tstart ?? 0), min: -100, max: 100 })
  },
}
const FAKE_COMMISSION: Feature = {
  id: 'netrun_test_commission',
  install(k) {
    k.activity.define({
      kind: 'commission', owner: 'netrun_test_commission', order: 90,
      active: (s) => (s.ext.fake_commission ? { id: 'c1', label: '假的副本' } : null),
      allow: ['commit:fake.', 'battle.', 'commit:battle.', 'chain:battle_end', 'grid.', 'commit:grid.', 'commit:defeat.'],
      reason: () => '副本進行中。',
    })
  },
}
const ORIGIN: Origin = { by: 'commission', ref: 'c1', ext: { commission: 'c1', stage: 1, face: 'net' } }
const SETUP = { region: 'tiny', grade: 1, faction: 'f_a', layer: 'staff', encounter: [], seed: 11, commission: 'c1', stage: 1, face: 'net' }

function enterSummary(fx: Rec): string {
  const actors = [makeActor({ id: 'c1', name: '同伴1', role: 'companion', ext: { testdeck: 1 } })]
  const g = makeGame({ seed: 5, features: [enemiesFeature, exploreFeature, netrunFeature, TEST_NET_COMBAT, STATS, TEST_ACTIVITY, FAKE_COMMISSION], content: [PACK], pc: { ext: { testdeck: 1 }, attrs: { resolve: 14 } } as never, actors }).game
  g.commit({ kind: 'system', action: 'netrun.test', location: {}, party: [], timeline: [], changes: [{ op: 'ext', key: 'fake_commission', value: 1 }], outcome: { result: 'ok', summary: '測試' } })
  g.launch(ACT_FACE, { ...SETUP, fx }, ORIGIN)
  return g.state.reports.find((r) => r.action === 'netrun.enter')!.outcome.summary
}

describe('0ll-D-2 內海面的代勞：進場那一句寫「連動生效」', () => {
  it('fx.from 有名字：寫「連動生效：<名字、名字>。」排在「不必從頭探索」前面', () => {
    const s = enterSummary({ skip: true, from: ['代勞的門路', '員工證'] })
    expect(s).toContain('連動生效：代勞的門路、員工證。')
    expect(s).toContain('不必從頭探索，直接到了閘門前面。')
    expect(s.indexOf('連動生效')).toBeLessThan(s.indexOf('不必從頭探索'))
  })

  it('沒寫 from：一個字不變（沒有「連動生效」）', () => {
    const s = enterSummary({ skip: true })
    expect(s).not.toContain('連動生效')
    expect(s).toContain('直接到了閘門前面')
  })
})
