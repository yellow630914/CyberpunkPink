import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { it } from 'vitest'
import type { EffectCtx, ParamTable } from '../../src'
import { PARAM_DISCRIMINATOR, PARAM_OF } from '../../src'
import { allFeatures } from '../../src/features'
import { makeGame } from '../../src/testkit'
import { CORE_PACK, AREA_PACK } from '../../data'
const DIR = fileURLToPath(new URL('../../data/schemas/params', import.meta.url))
it('probe', () => {
  for (const packs of [[CORE_PACK], [CORE_PACK, AREA_PACK]]) {
  const g = makeGame({ features: allFeatures(), content: packs } as never).game
  const ctx: EffectCtx = { state: g.state, actor: 'pc', grade: 1, source: 'builtin', clampAsked: true, content: g.k.content } as EffectCtx
  const bad: string[] = []
  for (const of of PARAM_OF) {
    const dir = join(DIR, of)
    if (!existsSync(dir)) continue
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
      const t = JSON.parse(readFileSync(join(dir, f), 'utf8')) as ParamTable
      for (const ex of t.examples ?? []) {
        let problems: string[]
        try {
          problems = of === 'effect' ? g.k.effects.validate([ex], ctx) : of === 'condition' ? g.k.conditions.validate(ex) : g.k.battle.effectProblems([ex])
        } catch (e) { problems = ['THROW ' + (e as Error).message] }
        if (problems.length) bad.push(`${of}/${f}: ${JSON.stringify(ex)} => ${problems.join(' | ')}`)
      }
    }
  }
  console.log(`packs=${packs.length} bad=${bad.length}\n` + bad.join('\n'))
  }
})
