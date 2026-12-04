import { readFileSync } from 'node:fs'
import { it } from 'vitest'
import { FEATURES } from '../../src/features'
import { runRepro, pathValue } from '../../src/testkit'
it('rec', async () => {
  for (const f of (process.env.REPRO ?? '').split(',')) {
    const r = JSON.parse(readFileSync(`/home/user/CyberpunkPink/engine/tests/fixtures/repro/${f}.json`, 'utf8'))
    const a = await runRepro(r, FEATURES)
    const paths: Record<string, unknown> = {}
    for (const k of Object.keys(r.expect.paths ?? {})) paths[k] = pathValue(a.test.game.state, k)
    console.log('REC', f, JSON.stringify({ error: a.error, violations: a.violations, hash: a.hash, paths }))
  }
})
