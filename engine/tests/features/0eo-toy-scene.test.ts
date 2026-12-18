// 0eo：正式包的 109 件成人道具都有 scene（匯入器 tools/import/toys.py 的對照表）。
// 規格：ITEMS 7.3 節；DATA 3.3 節；dev/work/盤點-道具效果落差.md 第 9 項；dev/work/0eo-0ep-items.md。
// 內容用正式包 engine/packs/base/pack.json 的 category toy 物品（其餘用本檔最小的假體位與角色），固定骰面。
// 不變式 3113：正式包裡每一件成人道具都有 scene，成人場景的「道具」行動列得出來、用得出來。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, ItemEntry } from '../../src'
import { characterFeature } from '../../src/features/character'
import { lewdFeature } from '../../src/features/lewd'
import type { Dice } from '../../src/features/scene'
import { itemSceneProblems, sceneAct, sceneDefOf, sceneFeature, sceneOptions, sceneRawOf } from '../../src/features/scene'
import { METER_CONTENT, makeActor, makeGame, meterFeature, testMeter } from '../../src/testkit'

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Array<Record<string, unknown>>> }
const TOYS = (FORMAL.content.item as unknown as Array<ItemEntry & { scene?: Record<string, unknown> }>).filter((i) => i.category === 'toy')

// 0kn-S1：道具的 needs 用到 wearing、cyber 兩種條件（別的功能登記；本檔的最小世界沒有載入它們），用空殼登記，只讓載入通過
const needsStub: Feature = {
  id: 'needs_stub',
  install(k) {
    for (const kind of ['wearing', 'cyber']) k.conditions.register({ kind, owner: 'needs_stub', validate: () => [], test: () => false })
  },
}
const roles = [{ id: 'a', upper: true }, { id: 'b', upper: false }]
const PACK: ContentPack = {
  id: 'toy_test',
  content: {
    position: [{
      id: 'pos_face', name: '面對面', people: 2, roles, mult: { a: 1, b: 1.5 }, initiative_drift: 3, tags: [], unlocked_by: null,
      links: [
        { from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'hand_r'], to: ['b', 'chest'] },
        { from: ['a', 'front'], to: ['b', 'front'] }, { from: ['a', 'hand_l'], to: ['b', 'back'] },
      ],
    }, ...['pos_bound', 'pos_kneel', 'pos_from_behind'].map((id) => ({ id, name: id, people: 2, roles, mult: { a: 1, b: 1.5 }, initiative_drift: 3, tags: [], unlocked_by: null, links: [{ from: ['a', 'front'], to: ['b', 'front'] }] }))],
    // 0kn-D1：掛載的鑰匙（it_key_，category misc）也要載入，scene.mount.key 才查得到
    item: [...TOYS, ...(FORMAL.content.item as unknown as ItemEntry[]).filter((i) => i.id.startsWith('it_key_'))] as unknown as ContentPack['content'][string],
  },
}
const AFFINITY = testMeter({ kind: 'affinity', owner: 'test', name: '親密度', min: -100, max: 100, keyed: 'npc' })

function game() {
  const ann = makeActor({ id: 'npc_ann', name: '安', role: 'npc', ext: { bridge: { sensitivity: 100, tolerance: 30, craving: 30, docility: 30 } } })
  return makeGame({
    features: [characterFeature, lewdFeature, meterFeature(AFFINITY), needsStub, sceneFeature],
    content: [PACK, METER_CONTENT],
    pc: { ext: { bridge: { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }, scene: { skills: [], positions: [] } } },
    actors: [ann],
  }).game
}
const dice = (...values: number[]): Dice => {
  const q = [...values]
  return { int(min, max) { const v = q.shift(); if (v === undefined || v < min || v > max) throw new Error('骰面不對'); return v } }
}

describe('0eo：正式包的成人道具都有 scene', () => {
  it('109 件成人道具每一件都有 scene，而且引擎讀得進去（readSceneDef 沒有問題）', () => {
    expect(TOYS.length).toBe(109)
    for (const t of TOYS) {
      expect(t.scene, t.id).toBeTruthy()
      // 0kn-D1：道具的 scene 也可以是不建立連接的用法（use: item），照 itemSceneProblems 查
      expect(itemSceneProblems(t.scene), t.id).toEqual([])
    }
  })

  it('載入後 sceneDefOf 查得到每一件；ap 照用法欄（被動與預裝 0、其餘 1～2）', () => {
    const g = game()
    for (const t of TOYS) {
      const d = sceneDefOf(g.k, 'item', t.id)
      expect(d, t.id).not.toBeNull()
      expect([0, 1, 2], t.id).toContain(d!.def.ap)
    }
  })

  it('用法欄寫「玩具 →」的道具自己算一個部位（as_part toy）；寫了連接的有部位與 link', () => {
    const byId = new Map(TOYS.map((t) => [t.id, t.scene!]))
    expect(byId.get('it_toy_vibrating_egg')).toMatchObject({ as_part: 'toy', their_part: ['chest', 'front', 'back', 'addon'], link: { their_load: '1d3' } })
    expect(byId.get('it_toy_pulse_ring')).toMatchObject({ ap: 1, as_part: 'toy', their_part: ['front', 'addon', 'chest'], on_use: { their_load: '1d6', fit: 2 }, link: { their_load: '1d6' } }) // DATA 3.3 節的範例
    expect(byId.get('it_toy_vacuum_cocoon')).toMatchObject({ ap: 2, on_use: { their_load: '1d6', fit: 4, initiative: 10 }, state: { id: 'cocoon', blocks: ['hand_l', 'hand_r', 'legs'] } }) // ITEMS 7.3 節的資料範例
    expect(byId.get('it_toy_eye_mask')!.link).toBeUndefined() // 不建立連接
  })

  it('成人場景裡「道具」行動：身上帶著的成人道具都列得出來', () => {
    const g = game()
    for (const t of TOYS) g.state.inventory.push({ id: t.id, qty: 1 })
    g.launch('scene', { with: ['npc_ann'], nature: 'mutual' }, { by: 'test' })
    const choices = sceneOptions(g.k, g.state)!.actions.find((a) => a.id === 'item')!.choices!
    expect(choices.map((c) => c.id).sort()).toEqual(TOYS.map((t) => t.id).sort())
  })

  it('用得出來：眼罩（不建立連接）用出基準＋契合 +2；跳蛋（玩具 → 前）建立連接', () => {
    const g = game()
    g.state.inventory.push({ id: 'it_toy_eye_mask', qty: 1 }, { id: 'it_toy_vibrating_egg', qty: 1 })
    g.launch('scene', { with: ['npc_ann'], nature: 'mutual' }, { by: 'test' })
    const before = sceneRawOf(g.state)!.pairs.npc_ann!.fit
    g.commit(sceneAct(g.k, g.state, { kind: 'item', id: 'it_toy_eye_mask' }, { dice: dice(4) }))
    expect(sceneRawOf(g.state)!.links).toHaveLength(0)
    expect(sceneRawOf(g.state)!.pairs.npc_ann!.fit - before).toBe(4) // 基準的契合 +2，再加表上寫的 +2
    g.commit(sceneAct(g.k, g.state, { kind: 'item', id: 'it_toy_vibrating_egg', pick: { my_part: 'toy', their_part: 'chest' } }, { dice: dice(3) }))
    expect(sceneRawOf(g.state)!.links[0]).toMatchObject({ kind: 'item', source: 'it_toy_vibrating_egg', mine: 'toy', theirs: 'chest' })
  })
})
