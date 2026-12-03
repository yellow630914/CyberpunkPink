import { test } from 'vitest'
import { CORE_PACK } from '@engine/data'
import { withDemoOrigins } from '../src/data/demo'
import { demoPack } from '../src/data/demo'
test('dup', () => {
  const core = (withDemoOrigins(CORE_PACK) as any).content as Record<string, any[]>
  const demo = (demoPack() as any).content as Record<string, any[]>
  const out: string[] = []
  for (const [k, l] of Object.entries(demo)) {
    const ids = new Set((core[k] ?? []).map((e: any) => e.id))
    const seen = new Set<string>()
    for (const e of l) { if (ids.has(e.id)) out.push(`CORE ${k} ${e.id}`); if (seen.has(e.id)) out.push(`SELF ${k} ${e.id}`); seen.add(e.id) }
  }
  console.log('DUPS\n' + out.join('\n'))
})
