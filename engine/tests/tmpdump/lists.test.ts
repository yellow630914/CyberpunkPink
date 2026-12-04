import { it } from 'vitest'
import { FakeProvider, runTrial, trialSources } from '../../src'
import { allFeatures } from '../../src/features'
import { makeGame } from '../../src/testkit'
import { CORE_PACK, PROMPT_SAMPLES } from '../../data'
import { PROMPT_DEFAULTS } from '../../data/prompts'
it('trial all', async () => {
  const g = makeGame({ fake: new FakeProvider(), features: allFeatures(), content: [CORE_PACK], promptDefaults: PROMPT_DEFAULTS } as never).game
  for (const t of Object.keys(PROMPT_SAMPLES)) for (const s of trialSources(g, t, { samples: PROMPT_SAMPLES[t] as never }).filter((x) => x.kind === 'sample')) {
    try { const r = await runTrial(g, s); console.log(t, s.key, r.status) } catch (e) { console.log(t, s.key, 'THROW', (e as Error).message) }
  }
})
