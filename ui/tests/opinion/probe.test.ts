import { describe, it, expect } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useEngine } from '../../src/stores/engine'
import { DRAFT } from '../commission/fixtures'
import { DEMO_OP_OFFER } from '../../src/data/demo'
import { worldProblems } from '@engine/src/features/world'

describe('probe', () => {
  it('loads', async () => {
    setActivePinia(createPinia())
    const e = useEngine()
    expect(e.newGame({ seed: 11, draft: DRAFT as never })).toEqual([])
    expect((await e.world.arrive('b_hive_1')).status).toBe('applied')
    const offers = e.fixer.board('fx_alian').offers.map(o => o.id)
    console.log(offers)
    expect(offers).toContain(DEMO_OP_OFFER)
  })
})
