import { it, expect } from 'vitest'
import { chooseBranch, chooseFace, readRun } from '../../src/features/commission'
import { readWar } from '../../src/features/opinion'
import { OP_COMMISSION, makeBodyGame, mediaWorld } from '../../src/testkit'
type Rec = Record<string, any>
it('proto', () => {
  const g = makeBodyGame({ world: mediaWorld() }).game
  const c = structuredClone(OP_COMMISSION) as Rec
  c.id = 'cm_c_op'
  c.mod_fx = [{ id: 'm_x', opinion: { strength: 1, opponent_pr_per_round: 1, opponent_cells: ['kaleido'], opponent_cost: { lawyer: 1 }, opponent_voice: 2 } }]
  c.stages[0].faces.opinion.opponent = { id: 'pr_c', name: '測試', faction: 'f_gang', strength: 1, start: 'opposite', cell_priority: {}, actions: [{ do: 'lawyer', when: 'always' }] }
  g.launch('commission', { def: c }, { by: 'fixer', ref: 'fx_1' })
  const r1 = g.commit(chooseFace(g.k, g.state, 'opinion'))
  console.log(JSON.stringify(r1[0]!.triggers))
  const r2 = g.commit(chooseBranch(g.k, g.state, 'assault', {}))
  console.log(r2.map((r) => r.action))
  const w = readWar(g.state) as Rec
  console.log(JSON.stringify({ strength: w.foe.strength, fs: w.foe_state, voice: w.voice, cells: Object.fromEntries(Object.entries(w.cells).map(([k, v]: any) => [k, v.owner])) }))
  console.log(r2.flatMap((r) => r.timeline.map((b) => b.text)).join('\n'))
  expect(readRun(g.state)).not.toBeNull()
})
