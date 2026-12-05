import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { formatCtx } from '../../src'
import { allFeatures } from '../../src/features'
import { makeGame } from '../../src/testkit'
import { CORE_PACK } from '../../data'
const DIR = fileURLToPath(new URL('../../data/schemas/params/effect', import.meta.url))
it('dump', () => {
  const g = makeGame({ features: allFeatures(), content: [CORE_PACK] } as never).game
  const ctx = formatCtx(g.k)
  const out: string[] = []
  for (const f of readdirSync(DIR).filter((x) => x.endsWith('.json')).sort()) {
    const t = JSON.parse(readFileSync(join(DIR, f), 'utf8'))
    for (const ex of t.examples ?? []) {
      const p = g.k.effects.validate([ex], ctx)
      if (p.length) out.push(basename(f, '.json') + ' ' + JSON.stringify(p))
    }
  }
  expect(out).toEqual([])
})
