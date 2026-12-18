// 0kn-S3（dev/work/0kn-scene-items.md 的 F、G、H、I 類、機制 3 與 7）：戴著的飾品接上成人場景的被動，並可以改部位的敏感度。
// 新不變式 3835～3838：
//   一、戴著的飾品寫了 scene_passive，場景裡就和共鳴同一套結算（開場契合、看對方標籤的條件、per_round、link_bonus、first_link_fit）；拿下來、在背包裡的不算。
//   二、飾品的 part_sense 經掛點 scene.body 加在那個部位的敏感度上，只在戴著時；{ pick: n } 落在這個人最敏感的部位（部位由對方選的近似）。
//   三、成人道具 scene.part_sense 寫 { pick: n } 時，落在被用到的人最敏感的部位。
//   四、scene_passive 與 part_sense 的格式在載入時查，寫錯整包載不進來。
// 差在哪（沒做）：on_link（用某部位建立連接時一次性加契合）沒做，近似成 link_bonus（每回合加）或 first_link_fit（第一條連接一次）；
// 預裝的道具還沒有「裝上了」的紀錄，只認戴在飾品格的。內容一律用本檔最小的假資料，骰面固定最小值。

import { describe, expect, it } from 'vitest'
import type { ContentPack } from '../../src'
import { characterFeature } from '../../src/features/character'
import { gearFeature } from '../../src/features/gear'
import { lewdFeature } from '../../src/features/lewd'
import type { SceneInput, SceneRaw } from '../../src/features/scene'
import { Play, resolvePick, resonanceOf, sceneAct, sceneFeature, sceneRawOf } from '../../src/features/scene'
import type { ActorOverrides } from '../../src/testkit'
import { makeActor, makeGame } from '../../src/testkit'

// ---- 假內容 ----

const roles = [{ id: 'a', upper: true }, { id: 'b', upper: false }]
const POSITIONS = [{
  id: 'pos_face', name: '面對面', people: 2, roles, mult: { a: 1, b: 1 }, initiative_drift: 3, tags: [], unlocked_by: null,
  links: [
    { from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['b', 'mouth'], to: ['a', 'mouth'] },
    { from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['b', 'hand_l'], to: ['a', 'chest'] },
    { from: ['a', 'legs'], to: ['b', 'chest'] },
  ],
}]
const acc = (id: string, more: Record<string, unknown>) => ({ id, name: id, desc: `${id}。`, category: 'accessory', grade: 1, size: 0, legal: 'free', tags: ['acc:neck'], ...more })
const toy = (id: string, scene: Record<string, unknown>) => ({ id, name: id, desc: `${id}。`, category: 'toy', grade: 1, size: 0, legal: 'free', scene })
const MOUTH_LINK = { ap: 1, my_part: ['mouth'], their_part: ['mouth'], on_use: { their_load: '1d6', fit: 2 }, link: { their_load: '1d3', fit: 1 } }
const HAND_LINK = { ap: 1, my_part: ['hand_l'], their_part: ['chest'], on_use: { their_load: '1d6', fit: 2 }, link: { their_load: '1d3', fit: 1 } }
const ITEMS = [
  // 無條件的開場契合 +2
  acc('acc_open', { scene_passive: { opening: { fit: 2 } } }),
  // 對方有「聲音」標籤時開場契合 +3（看對方）
  acc('acc_open_vs', { scene_passive: { opening: { fit: 3, when: [{ kind: 'scene_vs_tag', tag: 'tg_voice' }] } } }),
  // 每回合：有人在看契合 +1、對方有「聲音」標籤契合 +2（看對方）
  acc('acc_round', { scene_passive: { per_round: [{ if: 'watched', effect: { fit: 1 } }, { when: [{ kind: 'scene_vs_tag', tag: 'tg_voice' }], effect: { fit: 2 } }] } }),
  // 用口建立的連接，持續的契合 +2
  acc('acc_link', { scene_passive: { link_bonus: [{ part: 'mouth', fit: 2 }] } }),
  // 這一場第一條有持續效果的連接，持續的契合 +3（on_link 的近似）
  acc('acc_first', { scene_passive: { first_link_fit: 3 } }),
  // 成人場景裡感載上限 +4
  acc('acc_cap', { scene_passive: { load_cap: 4 } }),
  // 部位的敏感度：穿孔
  acc('acc_pierce', { part_sense: { chest: 10 } }),
  // 部位由對方選：近似成最敏感的部位
  acc('acc_pick', { part_sense: { pick: 20 } }),
  toy('it_toy_mouth', MOUTH_LINK),
  toy('it_toy_hand', HAND_LINK),
  // 用在對方身上，敏感度 +20 的部位由對方選
  toy('it_toy_chip', { ap: 1, on_use: { their_load: '1d6', fit: 2 }, their_part: ['chest'], my_part: ['hand_l'], part_sense: { pick: 20 } }),
]
const packOf = (items: unknown[]): ContentPack => ({ id: 's3_test', content: { position: POSITIONS, item: items } }) as unknown as ContentPack
const PACK = packOf(ITEMS)

const BRIDGE = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
type Game = ReturnType<typeof makeGame>['game']
const ann = 'npc_ann'
const voice = { tendency: { axes: {}, points: {}, tags: { tg_voice: 'has' } } }

/** 主角（戴著 worn 這幾格飾品、背包裡放 bag）與安（可以另外戴）。 */
function game(o: { worn?: Record<string, string>; bag?: string[]; ann?: ActorOverrides; annWorn?: Record<string, string>; pack?: ContentPack } = {}): Game {
  const a = makeActor({ id: ann, name: '安', role: 'npc', ...o.ann, ext: { bridge: { ...BRIDGE, docility: 30 }, ...(o.annWorn ? { gear: { acc: o.annWorn } } : {}), ...(o.ann?.ext ?? {}) } })
  const g = makeGame({
    features: [characterFeature, gearFeature, lewdFeature, sceneFeature],
    content: [o.pack ?? PACK],
    pc: { ext: { bridge: BRIDGE, ...(o.worn ? { gear: { acc: o.worn } } : {}) } },
    actors: [a],
  }).game
  // 戴著的飾品要在背包裡（gear 的 stale：背包沒有的自動脫下）
  for (const id of new Set([...Object.values(o.worn ?? {}), ...Object.values(o.annWorn ?? {}), ...(o.bag ?? [])])) g.state.inventory.push({ id, qty: 1 })
  return g
}
const dice = { int: (a: number) => a }
const begin = (g: Game) => g.launch('scene', { with: [ann], nature: 'mutual' }, { by: 'test' })
const raw = (g: Game): SceneRaw => sceneRawOf(g.state)!
const act = (g: Game, input: SceneInput) => g.commit(sceneAct(g.k, g.state, input, { dice }))
const play = (g: Game): Play => new Play(g.k, g.state, raw(g), dice)
/** 開一場、回傳開場的契合（沒有任何加成是 20）。 */
const openFit = (g: Game): number => (begin(g), raw(g).pairs[ann]!.fit)

describe('0kn-S3：scene_passive 是場景被動的第三個來源', () => {
  it('開場契合：戴著才算，加在這一對的契合上（沒有加成是 20）', () => {
    expect(openFit(game())).toBe(20)
    expect(openFit(game({ worn: { neck: 'acc_open' } }))).toBe(22)
  })

  it('拿下來、只放在背包裡的不算', () => {
    expect(openFit(game({ bag: ['acc_open'] }))).toBe(20)
    const g = game({ worn: { neck: 'acc_open' } })
    delete (g.state.actors.pc!.ext.gear as { acc: Record<string, string> }).acc.neck
    expect(openFit(g)).toBe(20)
  })

  it('看對方的標籤：opening.when 的 scene_vs_tag 是那一個對象（對方有聲音標籤才加）', () => {
    expect(openFit(game({ worn: { neck: 'acc_open_vs' } }))).toBe(20)
    expect(openFit(game({ worn: { neck: 'acc_open_vs' }, ann: { ext: voice } }))).toBe(23)
  })

  it('兩件一起戴：加成相加；對方戴的是對方自己的（共鳴一樣每個人各算各的）', () => {
    expect(openFit(game({ worn: { neck: 'acc_open', any1: 'acc_open_vs' }, ann: { ext: voice } }))).toBe(25)
    expect(openFit(game({ annWorn: { neck: 'acc_open' } }))).toBe(22) // 契合是這一對的，任何一邊的都加
  })

  it('resonanceOf 把來源記在 items；一般的共鳴、被動技能來源不受影響', () => {
    const g = game({ worn: { neck: 'acc_open', any1: 'acc_cap' } })
    const r = resonanceOf(g.k, g.state, 'pc', false)
    expect(r.items).toEqual(['acc_open', 'acc_cap'])
    expect(r.ids).toEqual([])
    expect(r.load_cap).toBe(4)
    expect(resonanceOf(game().k, game().state, 'pc', false).items).toEqual([])
  })

  it('load_cap：成人場景裡自己的感載上限 +4（沒戴是原本的）', () => {
    const cap = (g: Game): number => (begin(g), play(g).loadMax.pc!)
    expect(cap(game({ worn: { neck: 'acc_cap' } }))).toBe(cap(game()) + 4)
  })

  it('per_round：有人在看時契合每回合 +1；對方有標籤時 +2；沒有條件的不加', () => {
    const gain = (g: Game, watched: boolean): number => {
      begin(g)
      const p = play(g)
      p.s.audience = watched
      const before = p.s.pairs[ann]!.fit
      p.settleRound()
      return p.s.pairs[ann]!.fit - before
    }
    const base = gain(game(), false)
    expect(gain(game({ worn: { neck: 'acc_round' } }), true) - base).toBe(1)
    expect(gain(game({ worn: { neck: 'acc_round' } }), false) - base).toBe(0)
    expect(gain(game({ worn: { neck: 'acc_round' }, ann: { ext: voice } }), false) - base).toBe(2)
    expect(gain(game({ worn: { neck: 'acc_round' }, ann: { ext: voice } }), true) - base).toBe(3)
    expect(gain(game({ bag: ['acc_round'], ann: { ext: voice } }), true) - base).toBe(0) // 沒戴
  })

  it('link_bonus：用口建立的連接，持續的契合 +2；用手的沒有；沒戴沒有', () => {
    const fits = (g: Game): Record<string, number> => {
      g.state.inventory.push({ id: 'it_toy_mouth', qty: 1 }, { id: 'it_toy_hand', qty: 1 })
      begin(g)
      act(g, { kind: 'item', id: 'it_toy_mouth' })
      act(g, { kind: 'item', id: 'it_toy_hand' })
      return Object.fromEntries(raw(g).links.map((l) => [l.source, l.link.fit]))
    }
    expect(fits(game())).toEqual({ it_toy_mouth: 1, it_toy_hand: 1 })
    expect(fits(game({ worn: { neck: 'acc_link' } }))).toEqual({ it_toy_mouth: 3, it_toy_hand: 1 })
    expect(fits(game({ bag: ['acc_link'] }))).toEqual({ it_toy_mouth: 1, it_toy_hand: 1 })
  })

  it('first_link_fit（on_link 的近似）：這一場第一條有持續效果的連接多 +3，第二條不多', () => {
    const g = game({ worn: { neck: 'acc_first' } })
    g.state.inventory.push({ id: 'it_toy_hand', qty: 1 }, { id: 'it_toy_mouth', qty: 1 })
    begin(g)
    act(g, { kind: 'item', id: 'it_toy_hand' })
    act(g, { kind: 'item', id: 'it_toy_mouth' })
    expect(raw(g).links.map((l) => l.link.fit)).toEqual([4, 1])
  })

  it('單人的場景：看對方的 opening 不生效（沒有對象），其餘被動照共鳴的規則', () => {
    const g = game({ worn: { neck: 'acc_open_vs' } })
    const r = resonanceOf(g.k, g.state, 'pc', true)
    expect(r.items).toEqual(['acc_open_vs'])
    expect(r.opening).toEqual([])
  })
})

describe('0kn-S3：飾品回答 scene.body（part_sense）', () => {
  const mod = (g: Game, who: string, part: string): number => (begin(g), play(g).partMod(who, part))

  it('穿孔：胸的敏感度 +10，只加在戴的人身上；沒戴是 0', () => {
    expect(mod(game({ worn: { neck: 'acc_pierce' } }), 'pc', 'chest')).toBe(10)
    expect(mod(game({ worn: { neck: 'acc_pierce' } }), 'pc', 'mouth')).toBe(0)
    expect(mod(game({ worn: { neck: 'acc_pierce' } }), ann, 'chest')).toBe(0)
    expect(mod(game({ annWorn: { neck: 'acc_pierce' } }), ann, 'chest')).toBe(10)
    expect(mod(game({ bag: ['acc_pierce'] }), 'pc', 'chest')).toBe(0)
  })

  it('兩件的加成相加', () => {
    expect(mod(game({ worn: { neck: 'acc_pierce', any1: 'acc_pierce' } }), 'pc', 'chest')).toBe(10) // 同一件寫兩格只算一次
  })

  it('感載：被接的部位敏感度高，受到的感載比別的部位多', () => {
    const hurt = (g: Game, part: string): number => (begin(g), play(g).hurt('pc', 60, ann, part))
    const g = game({ worn: { neck: 'acc_pierce' } })
    expect(hurt(g, 'chest')).toBeGreaterThan(hurt(game({ worn: { neck: 'acc_pierce' } }), 'mouth'))
  })

  it('pick：部位由對方選，近似成這個人最敏感的部位（沒有別的修正時是清單裡的第一個）', () => {
    const g = game({ worn: { neck: 'acc_pick' } })
    begin(g)
    const p = play(g)
    const hit = p.partsOf('pc').filter((x) => p.partMod('pc', x) === 20)
    expect(hit).toHaveLength(1)
    expect(p.partsOf('pc').filter((x) => p.partMod('pc', x) !== 0)).toEqual(hit)
    expect(p.body.pc!.sensitivity.pick).toBeUndefined()
  })

  it('pick 和穿孔一起戴：落在已經最敏感的胸上（+10 再 +20）', () => {
    const g = game({ worn: { neck: 'acc_pierce', any1: 'acc_pick' } })
    expect(mod(g, 'pc', 'chest')).toBe(30)
  })

  it('resolvePick：沒有 pick 原樣回傳；有 pick 落在 mod 最高的部位，一樣高取前面的', () => {
    const s = { chest: 5 }
    expect(resolvePick(s, ['mouth', 'chest'])).toBe(s)
    expect(resolvePick({ pick: 20 }, ['mouth', 'chest'])).toEqual({ mouth: 20 })
    expect(resolvePick({ pick: 20, chest: 5 }, ['mouth', 'chest'])).toEqual({ chest: 25 })
    expect(resolvePick({ pick: 20 }, [])).toEqual({})
  })

  it('成人道具（I 類，感官貼片）：scene.part_sense 寫 { pick }，落在被用到的人最敏感的部位', () => {
    const g = game({ bag: ['it_toy_chip'], annWorn: { neck: 'acc_pierce' } })
    begin(g)
    act(g, { kind: 'item', id: 'it_toy_chip', pick: { my_part: 'hand_l', their_part: 'chest' } })
    expect(raw(g).seats.find((x) => x.id === ann)!.part_sense).toEqual({ chest: 20 })
    expect(play(g).partMod(ann, 'chest')).toBe(30)
  })
})

describe('0kn-S3：載入時查格式', () => {
  const loads = (item: Record<string, unknown>): (() => unknown) => () => game({ pack: packOf([acc('acc_x', item)]) })

  it('正確的寫法過得了；on 的觸發也可以寫', () => {
    expect(loads({ scene_passive: { opening: { fit: 1 }, on: [{ at: 'restrain', effect: { fit: 1 } }] }, part_sense: { chest: -5 } })).not.toThrow()
  })

  it('scene_passive 不是物件、沒有的鍵、use、鍵的值不對都擋下來', () => {
    expect(loads({ scene_passive: 3 })).toThrow()
    expect(loads({ scene_passive: { no_such_key: 1 } })).toThrow()
    expect(loads({ scene_passive: { use: 'passive', opening: { fit: 1 } } })).toThrow()
    expect(loads({ scene_passive: { opening: { fit: 'x' } } })).toThrow()
  })

  it('part_sense 要是 { 部位: 非 0 整數 }', () => {
    expect(loads({ part_sense: {} })).toThrow()
    expect(loads({ part_sense: { chest: 0 } })).toThrow()
    expect(loads({ part_sense: { chest: 1.5 } })).toThrow()
    expect(loads({ part_sense: { pick: 20 } })).not.toThrow()
  })
})
