import { it } from 'vitest'
import { Game, promptsCtx } from '../../src'
import { allFeatures } from '../../src/features'
import { CORE_PACK } from '../../data'
import { PROMPT_DEFAULTS } from '../../data/prompts'
it('count', () => {
  const g = new Game({ features: allFeatures(), content: [CORE_PACK], promptDefaults: PROMPT_DEFAULTS } as never)
  const ctx = promptsCtx(g)
  console.log('tasks', [...ctx.tasks.values()].map((t) => `${t.id}:${g.tasks.get(t.id)!.size}:${g.tasks.get(t.id)!.adult ? 'A' : ''}`).join(' '))
  console.log('texts', ctx.textSlots.length, ctx.textSlots.join(' '))
  console.log('intents', ctx.intents.length, ctx.intents.join(' '))
})
