import { it, expect } from 'vitest'
import type { FixerEntry } from '../../src/features/fixer'
import { eligibleTypes, generate, generateTrace, registeredFaces, typeProblems } from '../../src/features/fixer'
import { makeWorldGame, testWorld, OP_FOE_BASIC } from '../../src/testkit'
type Rec = Record<string, any>
it('proto2', () => {
  const pack = testWorld()
  const c = pack.content as unknown as Record<string, Rec[]>
  c.commission_type = c.commission_type!.map((t) => t.id === 't_tw_hit' ? {
    ...t, stages: [{ name: '找到他', faces: ['meat', 'opinion'] }, t.stages[1], { name: '動手', faces: ['meat', 'opinion'] }],
    gives: { ...t.gives, opinion: ['lk_tw_tip'] },
    opinion: { topic_kind: 'smear', from_links: [{ link: 'lk_tw_tip', voice: 1, strength: -1 }] },
  } : t)
  c.pr_opponent = [...(c.pr_opponent ?? []), OP_FOE_BASIC]
  c.commission_modifier = [{ id: 'md_c_op', name: '測試', text: '測試。', effect: { stage: 'decisive', opinion: { opponent_cells: ['kaleido'] }, also: [{ stage: 'pick', foes_plus: 1 }] } }]
  const W = makeWorldGame({ world: pack }); const g = W.game; console.log(W.dropped, JSON.stringify(W.droppedEntries).slice(0, 600))
  const fixer = g.k.content.get('fixer', 'fx_tw_broker') as unknown as FixerEntry
  console.log(g.k.content.list('commission_type').map((t:any)=>t.id), c.commission_type!.map((t)=>t.id), registeredFaces(g.k), eligibleTypes(g.k, fixer).map((t) => t.id))
  for (const seed of ['a', 'b', 'c']) {
    const o = generate(g.k, g.state, { fixer, seed })
    if (!o) console.log(generateTrace(g.k, g.state, { fixer, seed }).tries.slice(0, 3))
    console.log(o ? JSON.stringify({ stages: (o.commission.stages as Rec[]).map((s) => Object.keys(s.faces)), mod_fx: o.commission.mod_fx, mods: o.commission.modifiers, os: o.commission.opinion_setup?.from_links }) : null)
  }
  expect(1).toBe(1)
})
import { createKernel } from '../../src'
import { worldFeatures } from '../../src/testkit/scenarios'
it('why', () => {
  const pack = testWorld()
  const c = pack.content as unknown as Record<string, Rec[]>
  const t = c.commission_type!.find((x) => x.id === 't_tw_hit')!
  const patched = { ...t, stages: [{ name: '找到他', faces: ['meat', 'opinion'] }, t.stages[1], { name: '動手', faces: ['meat', 'opinion'] }], gives: { ...t.gives, opinion: ['lk_tw_tip'] }, opinion: { topic_kind: 'smear', from_links: [{ link: 'lk_tw_tip', voice: 1, strength: -1 }] } }
  const k = createKernel(worldFeatures(undefined, true))
  console.log(k.content.validate('commission_type', [patched]))
})
