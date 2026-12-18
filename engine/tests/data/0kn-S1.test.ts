// 工單 0kn-S1：成人場景道具的資料（只改資料）。
// 出處：docs/gear/ITEMS.md 7.3 節；盤點 dev/work/0kn-scene-items.md 的 A、C 類與 J 類打樁機。
// 不變式 3832～3834：七件綁具的 scene.state 有 blocks；有使用條件的道具寫了 needs；打樁機有 positions 白名單。
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

type Rec = Record<string, any>
const pack = JSON.parse(readFileSync(new URL('../../packs/base/pack.json', import.meta.url), 'utf8')) as { content: { item: Rec[] } }
const items = new Map<string, Rec>(pack.content.item.map((i) => [i.id as string, i]))
const sceneOf = (id: string): Rec => {
  const it = items.get(id)
  expect(it, id).toBeTruthy()
  return (it as Rec).scene as Rec
}
const stateList = (sc: Rec): Rec[] => [sc.state].flat().filter(Boolean)

describe('0kn-S1 A 類：綁具的 state.blocks', () => {
  const want: Record<string, string[]> = {
    it_toy_hemp_rope: ['hand_l', 'hand_r'],
    it_toy_satin_ribbon_cuffs: ['hand_l', 'hand_r'],
    it_toy_bondage_tape: ['hand_l', 'hand_r'],
    it_toy_leg_shackles: ['legs'],
    it_toy_magnetic_cuffs: ['hand_l', 'hand_r'],
    it_toy_memory_rope: ['hand_l', 'hand_r'],
    it_toy_magnetic_rings: ['hand_l', 'hand_r', 'legs'],
  }
  for (const [id, blocks] of Object.entries(want)) {
    it(`${id} 擋 ${blocks.join('、')}`, () => {
      const st = stateList(sceneOf(id))
      expect(st.length).toBe(1)
      expect(typeof st[0].id).toBe('string')
      expect(st[0].blocks).toEqual(blocks)
      expect(st[0].load_mult).toBe(0.1)
    })
  }
})

describe('0kn-S1 C 類：needs', () => {
  const collar = [{ kind: 'target', of: { kind: 'wearing', tag: 'collar' } }]
  for (const id of ['it_toy_leash', 'it_toy_hologram_leash', 'it_toy_collar_and_leash', 'it_toy_master_bell']) {
    it(`${id} 對方要戴項圈`, () => expect(sceneOf(id).needs).toEqual(collar))
  }
  it('cyber_connector 對方要有義體', () => expect(sceneOf('it_toy_cyber_connector').needs).toEqual([{ kind: 'target', of: { kind: 'cyber' } }]))
  it('private_stream 對方要有固定的伴', () => expect(sceneOf('it_toy_private_stream').needs).toEqual([{ kind: 'target', of: { kind: 'partnered' } }]))
  it('stupor_incense 要被迫或俘虜', () => expect(sceneOf('it_toy_stupor_incense').needs).toEqual([{ kind: 'scene_nature', is: ['forced', 'captive'] }]))
})

describe('0kn-S1 J 類：打樁機的體位白名單', () => {
  it('positions 是綁縛、跪姿、從後面，且都是正式包的體位', () => {
    const sc = sceneOf('it_toy_thrusting_machine')
    expect(sc.positions).toEqual(['pos_bound', 'pos_kneel', 'pos_from_behind'])
    for (const p of sc.positions as string[]) expect(((pack.content as Rec).position as Rec[]).some((x) => x.id === p)).toBe(true)
  })
})
