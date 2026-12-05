import { it } from 'vitest'
import { runPackCheck } from '../../src'
import { allFeatures } from '../../src/features'
import { BASE_PACK, RULES_PACK } from '../../data'
import { FIELD_TABLES } from '../../data/schemas'
it('p', () => {
  const env = { tables: FIELD_TABLES, features: allFeatures(), legacyBase: BASE_PACK }
  const c = { ...(BASE_PACK.content as any).npc[0], id: 'npc_dangling', kind: 'citizen', faction: 'no_such_faction' }
  const bad = { format: 'cpp-worldpack', id: 'mine', name: 'x', version: 1, role: 'base', content: { npc: [c] } }
  const r = runPackCheck(env, [{ path: 'b', value: bad }], 'base', { stack: [{ path: '@rules', value: RULES_PACK }, { path: '@base', value: BASE_PACK }] })
  console.log(JSON.stringify(r.errors, null, 1), r.notes)
})
