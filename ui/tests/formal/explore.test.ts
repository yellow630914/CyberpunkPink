import { it } from 'vitest'
import { Game, FakeProvider } from '@engine/src'
import { allFeatures } from '@engine/src/features'
import { FORMAL_BASE, FORMAL_CONTENT } from '../../src/data/formal'
import { demoPack } from '../../src/data/demo'
it('formal+overlay', () => {
  const d = demoPack(); const fm = FORMAL_BASE.content as Record<string, any[]>
  const c: Record<string, any[]> = {}
  for (const [k, l] of Object.entries(d.content as Record<string, any[]>)) { const ids = new Set((fm[k] ?? []).map((e) => e.id)); c[k] = l.filter((e) => !ids.has(e.id)) }
  try {
    const g = new Game({ features: allFeatures(), content: [...FORMAL_CONTENT, { ...d, content: c }], fakeProvider: new FakeProvider() })
    console.log('ok', JSON.stringify(g.loadReport.packs.map((p) => [p.id, p.status, p.applied])))
  } catch (e) { console.log('ERR', (e as Error).message.slice(0, 1500)) }
})
