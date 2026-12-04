import { it } from 'vitest'
import { CORE_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { Game } from '../../src'
import { makePack } from '../../src/testkit'

const time = (label: string, f: () => Game, n = 5) => {
  f()
  const ts: number[] = []
  let g!: Game
  for (let i = 0; i < n; i++) { const t = performance.now(); g = f(); ts.push(performance.now() - t) }
  const r = g.loadReport
  const last = r.packs.at(-1)!
  console.log(`${label}: avg ${(ts.reduce((a, b) => a + b, 0) / n).toFixed(0)}ms rounds ${r.rounds} status ${last.status} applied ${last.applied} excluded ${last.excluded.length} ${JSON.stringify(last.excluded.map((e) => [e.kind, e.id, e.op]).slice(0, 8))} ${last.problems.join('|').slice(0, 200)}`)
}

it('timing', () => {
  const npcs = CORE_PACK.content.npc as Array<Record<string, unknown>>
  const origins = CORE_PACK.content.origin as Array<Record<string, unknown>>
  console.log('origin sample', JSON.stringify(origins[0]).slice(0, 400))
  const F = allFeatures()
  const clean: unknown[] = []
  for (let i = 0; i < 50; i++) clean.push({ ...npcs[i % npcs.length], id: `npc_extra_${i}`, name: `額外${i}` })
  const bad = [...clean.slice(0, 45)]
  for (let i = 0; i < 5; i++) bad.push({ id: `npc_bad_${i}`, name: '小', age: 12 })
  time('no packs', () => new Game({ features: F, content: [CORE_PACK] }))
  time('clean 50', () => new Game({ features: F, content: [CORE_PACK], packs: [makePack('player', { npc: clean })] }))
  time('45+5 bad', () => new Game({ features: F, content: [CORE_PACK], packs: [makePack('player', { npc: bad })] }))
  // 拿掉內建引用的人物（出身的名冊引用 npc），加 45 筆
  const used = JSON.stringify(origins).match(/npc_[a-z0-9_]+/g) ?? []
  console.log('used npcs', [...new Set(used)].slice(0, 5))
  time('45 + remove used npc + 5 bad', () => new Game({ features: F, content: [CORE_PACK], packs: [makePack('player', { npc: bad }, { remove: { npc: [...new Set(used)].slice(0, 2) } })] }))
  // 連鎖：一筆出身改寫成引用被剔除的人物
  const o = { ...origins[0], id: 'og_extra' }
  time('cascade', () => new Game({ features: F, content: [CORE_PACK], packs: [makePack('player', { npc: [...bad, { id: 'npc_chain', name: '' }] }, { id: 'a' }), makePack('player', { origin: [{ ...JSON.parse(JSON.stringify(o).replace(/npc_[a-z0-9_]+/g, 'npc_chain')) }] }, { id: 'b' })] }))
})
