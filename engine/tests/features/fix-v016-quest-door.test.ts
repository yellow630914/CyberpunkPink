// v0.1.6：區域狀態（火拼……）讓店關門時，現在做得了的任務點或開頭在裡面的那一間照樣進得去；沒有任務的照關。
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { questMarkers } from '../../src/features/quest'
import { shutReason } from '../../src/features/world/room'
import { makeGame } from '../../src/testkit'

const FORMAL = JSON.parse(readFileSync(new URL('../../packs/base/pack.json', import.meta.url), 'utf8')) as { content: { block: Array<{ id: string; facilities?: Record<string, unknown> }> } }

it('有任務的那一間照開，別間照關（正式包）', () => {
  const g = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, patch: { time: { day: 3, hour: 13, minute: 0 } } }).game
  g.k.hooks.on('world.enter_facility', 'test_shut', () => '火拼：今天沒開門。')
  const all = FORMAL.content.block.flatMap((b) => Object.keys(b.facilities ?? {}).map((facility) => ({ block: b.id, facility })))
  const quest = all.filter((p) => questMarkers(g.k, g.state, p).length > 0)
  expect(quest.length).toBeGreaterThan(0)
  expect(quest.length).toBeLessThan(all.length)
  for (const p of all) expect(shutReason(g.k as never, g.state, p.block, p.facility) === null).toBe(quest.includes(p))
})
