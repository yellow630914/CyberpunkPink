import { writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { BATTLE_SETUPS } from '@engine/src/testkit'
import { useEngine } from '../../src/stores/engine'
import { DRAFT } from '../commission/fixtures'

describe('scratch', () => {
  it('x', async () => {
    const out: unknown[] = []
    setActivePinia(createPinia())
    const e = useEngine()
    expect(e.newGame({ seed: 11, draft: DRAFT as never, demo: { on: true, channel: true, media: true } as never })).toEqual([])
    e.setAi({ useAi: false })
    e.startBattle(BATTLE_SETUPS.encounter())
    out.push(JSON.stringify(e.live.preview(), null, 1))
    out.push(JSON.stringify(e.live.lenses()))
    const r = await e.live.go({})
    out.push(r)
    out.push(JSON.stringify(e.live.view(), null, 1))
    out.push(e.undoWhy)
    writeFileSync('/tmp/claude-0/-home-user-CyberpunkPink/59ded358-0440-5225-ba4d-18b6cdad343b/scratchpad/out.json', JSON.stringify(out, null, 1))
  })
})
