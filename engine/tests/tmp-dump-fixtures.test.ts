import { writeFileSync } from 'node:fs'
import { it } from 'vitest'
import { NET_TREES, NET_TREES_B } from './fixtures/skills'

it('dump', () => {
  const out: Record<string, unknown> = {}
  for (const t of [...Object.values(NET_TREES), ...Object.values(NET_TREES_B)]) for (const a of t.abilities) out[a.id as string] = { net: a.net, usenet: (a.use as Record<string, unknown> | undefined)?.net }
  writeFileSync('/tmp/claude-0/-home-user-CyberpunkPink/59ded358-0440-5225-ba4d-18b6cdad343b/scratchpad/fx.json', JSON.stringify(out))
})
