import { it } from 'vitest'
import { clone, effectCtx, meterOf } from '../../src'
import { M6_SETUPS, M6_HEBO, m6World } from '../../src/testkit'
import { relPending, relTagOf } from '../../src/features/npcs/rel'
it('explore', () => {
  const w = m6World()
  const hebo = (w.content.npc as any[]).find((n) => n.id === M6_HEBO)
  console.log('hebo', JSON.stringify(hebo).slice(0, 400))
  hebo.affinity_template = 'street'
  const g = M6_SETUPS.quest_demo({ world: w }).game
  const put = (changes: any[]) => g.commit({ kind: 'system', action: 'test.x', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: 's' } } as any)
  put([{ op: 'meter', kind: 'affinity', key: M6_HEBO, set: 55 }])
  console.log('aff', meterOf(g.k, g.state, 'affinity', M6_HEBO))
  const TEXT = '我想讓何伯更喜歡我一點'
  for (const [source, clampAsked, asked] of [['builtin', true, undefined], ['ai', true, undefined], ['player', true, '更喜歡我'], ['player', false, '更喜歡我'], ['player', false, '沒說過']] as const) {
    const fx: any = { kind: 'affinity', key: M6_HEBO, amount: 8, ...(asked ? { asked } : {}) }
    const r = g.k.effects.resolve([fx], effectCtx(g.k, g.state, { source: source as any, clampAsked, playerInput: TEXT }))
    console.log(source, clampAsked, asked, JSON.stringify(r.changes), JSON.stringify(r.clamps.map(c=>[c.from,c.to])), r.errors)
    const r2 = g.k.effects.resolve([{ kind: 'relation_tag', npc: M6_HEBO, tag: 'friend', ...(asked ? { asked } : {}) }], effectCtx(g.k, g.state, { source: source as any, clampAsked, playerInput: TEXT }))
    console.log('  rel', JSON.stringify(r2.changes), r2.errors, JSON.stringify(r2.clamps))
  }
})
