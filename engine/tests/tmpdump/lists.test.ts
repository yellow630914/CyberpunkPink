import { it } from 'vitest'
import { FakeProvider } from '../../src'
import { allFeatures } from '../../src/features'
import { makeGame } from '../../src/testkit'
import { CORE_PACK } from '../../data'
import { PROMPT_DEFAULTS } from '../../data/prompts'
import { writeFileSync } from 'node:fs'
it('lists', async () => {
  const g = makeGame({ fake: new FakeProvider(), features: allFeatures(), content: [CORE_PACK], promptDefaults: PROMPT_DEFAULTS } as never).game
  console.log(JSON.stringify(g.state.location), g.state.time, JSON.stringify(Object.keys(g.state.actors)))
  const out: any = {}
  for (const inp of [{ kind: 'rumor', text: '向路邊攤的老闆打聽最近誰在收義體零件' }, { kind: 'beg', text: '在地鐵出口蹲著乞討' }]) {
    const r = await g.act(inp as never); console.log(r.status, (r as any).reason)
    for (const t of ['judge','reward','narrate','relate']) { for (const x of g.prompts.recent(t)) (out[t] ??= []).push({ i: inp.kind, input: x.input }) }
  }
  writeFileSync('/tmp/claude-0/-home-user-CyberpunkPink/59ded358-0440-5225-ba4d-18b6cdad343b/scratchpad/dump3.json', JSON.stringify(out, null, 1))
})
