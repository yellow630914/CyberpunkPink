// M7-tuning-engine 給 netcombat 的驗收（原本在 tests/pending；M7-tuning-core 做完、搬到 tests/features/，dev/work/M7-tuning-core.md；出處 dev/work/M7-tuning-engine.md 第 4.2 節、dev/adr/0059 第一節）。
// 「人群中」＝成人場景有人在看或三人以上的場，以及戰鬥裡場上有圍觀的人（LEWD_SYSTEM 第 4 節第 1 條）。前兩種 scene 已經回答掛點 audience；
// 內海戰鬥的群眾（net.crowd 的「圍觀」與「召集」，CYBERSPACE 6.9 節）還沒有。這張單讓 netcombat 回答：
//   掛點 audience（core/state/hooks.ts）：state.battle 是內海的戰鬥（mode.layer net）、battle.field 有 crowd:watch 或 crowd:rally，
//   而且問的這個人有一個單位在場上（onField）→ { tier: 0, by: 'netcombat' }。兩邊都算（圍觀的是全場）。戰鬥外、現實的戰鬥、沒有群眾都不回答。
// 讀的是 state.battle（已提交的戰鬥）：施放「圍觀」的那一個行動之內還看不到，下一個行動開始算（掛點只拿得到 state）。
// 回答之後，核心照它發檢定標籤 watched（聚光的 +2；core/rules/audience.ts）與條件 watched，不用另外接。
// 做完之後這個檔全綠，搬到 tests/features/。

import { describe, expect, it } from 'vitest'
import type { BattleSetup, ContentPack, GameState, Kernel } from '../../src'
import { WATCHED_TAG, audienceOf, clone, createKernel, readyFeatures, setupBattle } from '../../src'
import { combatFeature } from '../../src/features/combat'
import { deckFeature } from '../../src/features/deck'
import { netcombatFeature } from '../../src/features/netcombat'
import { enemyUnit, laceUnit, makeState, netAvatar, partyUnit } from '../../src/testkit'
import { TEST_STATUSES } from '../helpers/battle'

type Rec = Record<string, unknown>
const SKILLS = [
  { id: 'interface', name: '介面', attr: 'intellect', desc: '介面。' }, { id: 'sync', name: '同步', attr: 'resolve', desc: '同步。' },
  { id: 'composure', name: '定力', attr: 'resolve', desc: '定力。' }, { id: 'firearms', name: '槍械', attr: 'reflex', desc: '槍械。' },
]
const RULES = { id: 'crowd_audience_rules', content: { skill: SKILLS, battle_status: TEST_STATUSES } } as unknown as ContentPack
const raw = (u: unknown) => ({ from: 'unit', unit: u as Rec })

/** 一場不經過提交的戰鬥，state.battle 就是它；主角是我方第 1 格。 */
function field(mode: 'net' | 'meat', crowd: Rec = {}): { k: Kernel; state: GameState } {
  const k = createKernel([combatFeature, deckFeature, netcombatFeature])
  k.content.loadPack(RULES)
  readyFeatures(k)
  const state = makeState()
  const me = mode === 'net' ? netAvatar(0, 1, { actor: 'pc' } as never) : partyUnit(1, 1, { actor: 'pc' } as never)
  const foe = mode === 'net' ? laceUnit() : enemyUnit('minion', 1)
  const setup = { mode, grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [raw(me)], foes: [raw(foe)], field: { trace: 20 } } as unknown as BattleSetup
  const battle = clone(setupBattle(k, state, setup).battle)
  Object.assign(battle.field, crowd)
  state.battle = battle
  return { k, state }
}

describe('M7-tuning-engine（netcombat）：內海戰鬥的群眾回答掛點 audience', () => {
  it('圍觀（crowd:watch）：場上的主角被看著，級距 0，by netcombat；核心照它發檢定標籤 watched', () => {
    const { k, state } = field('net', { 'crowd:watch': 'f1', 'crowd:watch:side': 'ally' })
    expect(audienceOf(k, state, 'pc')).toEqual({ tier: 0, by: ['netcombat'] })
    expect(k.stats.checkTags(state, 'pc', { attr: 'resolve', tags: [], battle: true })).toContain(WATCHED_TAG)
    expect(k.conditions.test({ kind: 'watched' }, { state, stats: k.stats, timeRules: k.timeRules, actor: 'pc' })).toBe(true)
  })

  it('召集（crowd:rally）也算；被圍觀的是哪一邊都算（圍觀的是全場）', () => {
    const r = field('net', { 'crowd:rally': 'ally', 'crowd:rally:until': 3 })
    expect(audienceOf(r.k, r.state, 'pc')).toEqual({ tier: 0, by: ['netcombat'] })
    const w = field('net', { 'crowd:watch': 'a1', 'crowd:watch:side': 'foe' })
    expect(audienceOf(w.k, w.state, 'pc')?.by).toEqual(['netcombat'])
  })

  it('沒有群眾、現實的戰鬥、沒有戰鬥、不在場上的人：不回答（null）', () => {
    const none = field('net')
    expect(audienceOf(none.k, none.state, 'pc')).toBeNull()
    const meat = field('meat', { 'crowd:watch': 'f1', 'crowd:watch:side': 'ally' })
    expect(audienceOf(meat.k, meat.state, 'pc')).toBeNull()
    const after = field('net', { 'crowd:watch': 'f1', 'crowd:watch:side': 'ally' })
    after.state.battle = null as never
    expect(audienceOf(after.k, after.state, 'pc')).toBeNull()
    const gone = field('net', { 'crowd:watch': 'f1', 'crowd:watch:side': 'ally' })
    for (const u of Object.values(gone.state.battle!.units)) if (u.actor === 'pc') u.out = 'fled' as never
    expect(audienceOf(gone.k, gone.state, 'pc')).toBeNull()
  })
})
