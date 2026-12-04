import { appendFileSync } from 'node:fs'
const dbg = (...a: unknown[]) => appendFileSync('/tmp/claude-0/dbg.txt', a.join(' ') + '\n')
import { it } from 'vitest'
import * as npcs from '../../src/features/npcs'
import { teachOptions } from '../../src/features/abilities'
import { M6_SETUPS, m6World, standAt, standOn, personOf } from '../../src/testkit'
it('dbg', () => {
  const w = m6World() as any
  w.content.npc = [...w.content.npc, { id: 'npc_coach', name: '教頭', kind: 'citizen', age: 40, gender: 'female', guard: 12, wealth: 1, haunts: [{ district: 'tw6_ward', block: 'tw6_lane', facility: 'F2' }], skills: { negotiate: 6 } }]
  const g = M6_SETUPS.quest_demo({ world: w }).game
  dbg('DBGD', JSON.stringify(w.content.npc.map((n: any) => n.haunts)))
  standAt(g, 'tw6_lane', 'E1')
  dbg('DBG1', JSON.stringify(personOf(g, 'npc_coach')), JSON.stringify(teachOptions(g.k as never, g.state, { npc: 'npc_coach' })))
  standOn(g, 1, 1)
  dbg('DBG2', JSON.stringify(npcs.interactions(g.k, g.state, 'npc_tw6_hebo').map((x) => [x.kind, x.ok, x.reason])))
})
