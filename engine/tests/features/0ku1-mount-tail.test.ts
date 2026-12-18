// 0ku-1 第 10 項：活尾這類掛載道具的 adds_parts（多出來的「尾」部位）是被掛的人的；同一個道具已經掛在他身上就不能再用。
import { describe, expect, it } from 'vitest'
import type { ContentPack } from '../../src'
import { characterFeature } from '../../src/features/character'
import { lewdFeature } from '../../src/features/lewd'
import { nightclassFeature } from '../../src/features/nightclass'
import type { Dice, SceneInput, SceneRaw } from '../../src/features/scene'
import { Play, sceneFeature, sceneRawOf } from '../../src/features/scene'
import { makeActor, makeGame } from '../../src/testkit'

const ab = [{ id: 'a', upper: true }, { id: 'b', upper: false }]
const LINKS = [{ from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['b', 'mouth'], to: ['a', 'mouth'] }]
const POSITIONS = [{ id: 'pos_face', name: '面對面', people: 2, roles: ab, mult: { a: 1, b: 1 }, initiative_drift: 0, tags: [], unlocked_by: null, links: LINKS }]
const scene = (more: Record<string, unknown>) => ({ ap: 1, my_part: ['hand_l'], their_part: ['chest'], on_use: { their_load: '1d6', fit: 2 }, link: { their_load: '1d3', fit: 1 }, ...more })
const ITEMS = [
  { id: 'it_ku1_tail', name: '活尾', category: 'toy', scene: scene({ mount: true, adds_parts: ['tail'] }) },
  { id: 'it_ku1_tentacle', name: '觸手', category: 'toy', scene: scene({ adds_parts: ['tentacle'], my_part: ['hand_l', 'tentacle'] }) },
]
const PACK: ContentPack = { id: 'ku1_mount', content: { item: ITEMS, position: POSITIONS } } as unknown as ContentPack
const BRIDGE = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
const dice: Dice = { int: (a: number) => a }

function start(items: string[]) {
  const ann = makeActor({ id: 'npc_ann', name: '安', role: 'npc', ext: { bridge: { ...BRIDGE }, scene: { skills: [] } } })
  const g = makeGame({ features: [characterFeature, lewdFeature, sceneFeature, nightclassFeature], content: [PACK], pc: { ext: { bridge: BRIDGE, scene: { skills: [] } } }, actors: [ann] }).game
  for (const id of items) g.state.inventory.push({ id, qty: 1 })
  g.launch('scene', { with: ['npc_ann'], nature: 'mutual', start_position: 'pos_face' }, { by: 'test' })
  const p = new Play(g.k, g.state, sceneRawOf(g.state) as SceneRaw, dice)
  return { g, p, pc: g.state.pc!, ann: 'npc_ann' }
}
const use = (id: string, target: string): SceneInput => ({ kind: 'item', id, target }) as SceneInput
const partsOf = (p: Play, who: string): string[] => (p as unknown as { partsOf(w: string): string[] }).partsOf(who)

describe('0ku-1 活尾：多出來的尾部位歸被掛的人', () => {
  it('掛在對方身上：對方多一個尾部位，放的人沒有', () => {
    const { p, pc, ann } = start(['it_ku1_tail'])
    expect(p.blocks(pc, use('it_ku1_tail', ann))).toEqual([])
    p.perform(pc, use('it_ku1_tail', ann))
    expect(partsOf(p, ann)).toContain('tail')
    expect(partsOf(p, pc)).not.toContain('tail')
  })
  it('自己的附加部位（觸手）還是放的人的', () => {
    const { p, pc, ann } = start(['it_ku1_tentacle'])
    p.perform(pc, use('it_ku1_tentacle', ann))
    expect(partsOf(p, pc)).toContain('tentacle')
    expect(partsOf(p, ann)).not.toContain('tentacle')
  })
  it('已經掛著的同一個道具：再用一次被擋，說已經掛在他身上了', () => {
    const { p, pc, ann } = start(['it_ku1_tail'])
    p.perform(pc, use('it_ku1_tail', ann))
    p.s.turn = pc
    p.seat(pc).ap = 3
    expect(p.blocks(pc, use('it_ku1_tail', ann)).join('')).toMatch(/已經掛在/)
  })
})
