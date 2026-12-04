import { it } from 'vitest'
import * as quest from '../../src/features/quest'
import { M6_BLOCKS, M6_DISTRICT, M6_HEBO, M6_SETUPS, m6World, peopleOf } from '../../src/testkit'
it('dbg', () => {
  const w = m6World()
  const c = w.content as any
  c.npc = [...(c.npc ?? [])]
  c.quest = [...(c.quest ?? []), { id: 'oth_tw6_ask', title: '問路', line: 'other', summary: 's', start: { kind: 'npc', npc: M6_HEBO, text: 'x' }, nodes: [{ id: 'a', title: 't', kind: 'story', at: { where: 'block', block: M6_BLOCKS.lane, facility: 'F1' }, text: 't', success: { text: 'y' } }] }]
  const g = M6_SETUPS.quest_demo({ world: w }).game
  console.log(peopleOf(g).map((p) => [p.id, p.at]), g.state.location)
  console.log(JSON.stringify(quest.questMarkers(g.k, g.state, { district: M6_DISTRICT, block: M6_BLOCKS.lane } as any)))
  console.log('SB', (quest as any).startBlock?.(g.k, g.state, 'oth_tw6_ask'), (g.k.content.get('quest', 'oth_tw6_ask') as any)?.id)
  console.log(g.k.conditions.test({ kind: 'npc_here', npc: M6_HEBO } as any, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules, actor: g.state.pc ?? '' }))
})
