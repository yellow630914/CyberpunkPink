// 0kn-S2：場景道具開放夜課的寫法，與場景狀態的新鍵、拿掉狀態的行動。
// 規格：ITEMS 7.3 節規則 1；LEWD_SYSTEM「成人道具的場景寫法」；dev/work/0kn-scene-items.md 的 B、D、E、K 類與「四、總結」機制 1、2、4、5。
// 內容一律是測試自帶的最小假道具；骰子一律是最小值（int: (a) => a），要擲檢定的用固定骰面。
//
// 新的不變式 3839～3844：
//  1. 道具的 scene 收 fit_if、targets、by_target、limit、once_per_target、part_bonus，行為和夜課技能一樣；其餘夜課連接鍵（mark、favorite、their_next_restrain）道具照舊不收。
//  2. 道具的 scene 可以寫 use: item、active（to: circle、links、self、target），結算照夜課；寫別的用法（passive…）資料載入就擋。
//  3. 狀態 per_round：每回合結算 fit（落在他和放狀態的人那一對）、goal、load；if: watched 只在有人在看時算。
//  4. 狀態 no_receive：那幾個部位別人也接不上來（true 是 blocks 全部）；no_talk：戴著的人說話與說話的技能都被擋。
//  5. 狀態 hold_below N：感載最多到上限前 N 點、不會高潮；放行（拿掉狀態）的那一下立刻高潮。
//  6. 拿掉狀態（kind: unstate）：自己拿 1 行動點（self_remove 可改，false 是自己拿不掉）、別人幫忙拿 1 點；lock_dc 對放狀態的人以外的人要過機械檢定，沒過行動點照花、狀態還在。

import { describe, expect, it } from 'vitest'
import type { ContentPack } from '../../src'
import { characterFeature } from '../../src/features/character'
import { lewdFeature } from '../../src/features/lewd'
import { nightclassFeature } from '../../src/features/nightclass'
import type { Dice, SceneInput, SceneRaw } from '../../src/features/scene'
import { Play, readSceneDef, sceneAct, sceneFeature, sceneOptions, sceneRawOf } from '../../src/features/scene'
import type { ActorOverrides } from '../../src/testkit'
import { makeActor, makeGame } from '../../src/testkit'

// ---- 假內容 ----

const ab = [{ id: 'a', upper: true }, { id: 'b', upper: false }]
const LINKS2 = [
  { from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'hand_l'], to: ['b', 'back'] }, { from: ['a', 'hand_r'], to: ['b', 'chest'] },
  { from: ['b', 'hand_l'], to: ['a', 'chest'] }, { from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['b', 'mouth'], to: ['a', 'mouth'] },
  { from: ['a', 'mouth'], to: ['b', 'front'] }, { from: ['a', 'hand_l'], to: ['b', 'front'] },
]
const abc = [{ id: 'a', upper: true }, { id: 'b', upper: false }, { id: 'c', upper: false }]
const LINKS3 = [
  { from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'hand_r'], to: ['c', 'chest'] }, { from: ['a', 'mouth'], to: ['b', 'mouth'] },
  { from: ['b', 'hand_l'], to: ['a', 'chest'] }, { from: ['c', 'hand_l'], to: ['a', 'back'] }, { from: ['a', 'mouth'], to: ['c', 'mouth'] },
]
const POSITIONS = [
  { id: 'pos_face', name: '面對面', people: 2, roles: ab, mult: { a: 1, b: 1 }, initiative_drift: 0, tags: [], unlocked_by: null, links: LINKS2 },
  { id: 'pos_tri', name: '夾在中間', people: 3, roles: abc, mult: { a: 1, b: 1, c: 1 }, initiative_drift: 0, tags: [], unlocked_by: null, links: LINKS3 },
]
const TAGS = ['tg_pain'].map((id) => ({ id, name: id.slice(3), axis: 'costume' }))

const toy = (id: string, scene: Record<string, unknown>, more: Record<string, unknown> = {}) => ({ id, name: id.slice(3), category: 'toy', ...more, scene })
const base = { ap: 1, my_part: ['hand_l'], their_part: ['chest'], on_use: { their_load: '1d6', fit: 2 } }
const ITEMS = [
  // ---- 機制 1：夜課現成的連接鍵 ----
  toy('it_s2_paddle', { ...base, their_part: ['back', 'chest'], on_use: { their_load: '2d6', fit: 4, fit_if: [{ when: [{ kind: 'not', of: { kind: 'scene_vs_tag', tag: 'tg_pain' } }], fit: -6 }] } }),
  toy('it_s2_limit', { ...base, limit: { scene: 1 } }),
  toy('it_s2_round', { ...base, limit: { round: 1 } }),
  toy('it_s2_once', { ...base, my_part: ['hand_l', 'hand_r'], once_per_target: true }),
  toy('it_s2_two', { ap: 2, my_part: ['hand_l', 'hand_r'], their_part: ['chest'], on_use: { their_load: '1d6', fit: 6 }, link: { their_load: '1d3', fit: 1 }, targets: 2 }),
  toy('it_s2_where', { ap: 2, my_part: ['mouth', 'hand_l'], their_part: 'by_target', on_use: { their_load: '1d6', fit: 2 } }),
  toy('it_s2_bonus', { ...base, link: { their_load: '1d6', fit: 1 }, part_bonus: [{ at: 'chest', their_load: '1d3', fit: 1 }] }),
  toy('it_s2_plain', { ...base, link: { their_load: '1d3', fit: 1 } }),
  // ---- 機制 2：不建立連接的用法 ----
  toy('it_s2_perfume', { use: 'item', ap: 1, on_use: { fit: 4 }, effect: { fx: [{ kind: 'load_mult', on: 'target', value: 1.25, rounds: 3 }] }, limit: { scene: 1 } }, { consumable: true }),
  toy('it_s2_dice', { use: 'active', ap: 1, to: 'circle', effect: { circle_fit: 2 } }),
  toy('it_s2_net', { use: 'active', ap: 1, to: 'links', effect: { linked_fit: 3 } }),
  toy('it_s2_calm', { use: 'active', ap: 0, to: 'self', effect: { my_load: ['-2d6'] } }),
  // ---- 機制 4、5：狀態 ----
  toy('it_s2_frame', { ap: 1, on_use: { their_load: '1d6', fit: 2 }, state: { id: 'hung', per_round: { fit: 1, goal: 5, load: 2 } } }),
  toy('it_s2_lens', { ap: 1, on_use: { fit: 3 }, state: { id: 'lens', per_round: { fit: 1, if: 'watched' } } }),
  toy('it_s2_bra', { ap: 1, my_part: ['hand_l'], their_part: ['chest'], on_use: { their_load: '1d6', fit: 2 }, state: { id: 'bra', blocks: ['chest'], no_receive: true } }),
  toy('it_s2_gag', { ap: 1, my_part: ['mouth'], their_part: ['mouth'], on_use: { fit: 2 }, state: { id: 'gag', blocks: ['mouth'], load_mult: 0.1, no_talk: true } }),
  toy('it_s2_ring', { ap: 1, on_use: { fit: 3 }, state: { id: 'ring', hold_below: 3 } }),
  toy('it_s2_ribbon', { ap: 1, on_use: { fit: 2 }, state: { id: 'ribbon', blocks: ['hand_l'], load_mult: 0.1 } }),
  toy('it_s2_cuffs', { ap: 1, on_use: { fit: 2 }, state: { id: 'cuffs', blocks: ['hand_l', 'hand_r'], self_remove: false } }),
  toy('it_s2_snap', { ap: 1, on_use: { fit: 2 }, state: { id: 'snap', self_remove: 0 } }),
  toy('it_s2_lock', { ap: 1, on_use: { fit: 2 }, state: { id: 'lock', self_remove: false, lock_dc: 13 } }),
]
const PACK: ContentPack = { id: 's2_test', content: { item: ITEMS, position: POSITIONS, tendency_tag: TAGS } } as unknown as ContentPack

const BRIDGE = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
type Game = ReturnType<typeof makeGame>['game']
interface Opts { pc?: ActorOverrides; ann?: ActorOverrides; bea?: ActorOverrides }
const tags = (t: Record<string, string>) => ({ tendency: { axes: {}, points: {}, tags: t } })

function game(o: Opts = {}): Game {
  const ann = makeActor({ id: 'npc_ann', name: '安', role: 'npc', ...o.ann, ext: { bridge: { ...BRIDGE }, scene: { skills: [] }, ...(o.ann?.ext ?? {}) } })
  const bea = makeActor({ id: 'npc_bea', name: '貝', role: 'npc', ...o.bea, ext: { bridge: { ...BRIDGE }, scene: { skills: [] }, ...(o.bea?.ext ?? {}) } })
  return makeGame({
    features: [characterFeature, lewdFeature, sceneFeature, nightclassFeature],
    content: [PACK],
    pc: { ...o.pc, ext: { bridge: BRIDGE, scene: { skills: [] }, ...(o.pc?.ext ?? {}) } },
    actors: [ann, bea],
  }).game
}
const ann = 'npc_ann'
const bea = 'npc_bea'
const dice: Dice = { int: (a: number) => a }
const raw = (g: Game): SceneRaw => sceneRawOf(g.state)!
const play = (g: Game, d: Dice = dice): Play => new Play(g.k, g.state, raw(g), d)
const act = (g: Game, input: SceneInput) => g.commit(sceneAct(g.k, g.state, input, { dice }))
/** 身上帶著這些道具、開一場（一對一；group 是三個人一圈的完整版）：回傳一份工作副本。 */
function start(items: string[], o: Opts = {}, s: Record<string, unknown> = {}): { g: Game; p: Play } {
  const g = game(o)
  for (const id of items) g.state.inventory.push({ id, qty: 1 })
  g.launch('scene', { with: [ann], nature: 'mutual', ...s }, { by: 'test' })
  return { g, p: play(g) }
}
const group = (items: string[], o: Opts = {}): { g: Game; p: Play } => start(items, o, { with: [ann, bea], mode: 'full' })
const doIt = (p: Play, w: string, input: SceneInput): void => {
  expect(p.blocks(w, input), JSON.stringify(input)).toEqual([])
  p.perform(w, input)
}
const lastBeat = (p: Play, tag: string) => [...p.beats].reverse().find((b) => b.tag === tag)
const L = { my_part: 'hand_l', their_part: 'chest' }
const use = (id: string, target?: string): SceneInput => ({ kind: 'item', id, ...(target ? { target } : {}) }) as SceneInput

// ======================================================================
describe('0kn-S2 資料：載入與格式', () => {
  it('假道具全部載得進去', () => {
    expect(() => game()).not.toThrow()
  })

  it('道具的 scene 收 fit_if、targets、by_target、limit、once_per_target、part_bonus；mark、favorite、their_next_restrain 照舊不收', () => {
    expect('problems' in readSceneDef({ ...base, limit: { scene: 1 }, once_per_target: true, part_bonus: [{ at: 'chest', fit: 1 }] }, true)).toBe(false)
    expect('problems' in readSceneDef({ ...base, their_part: 'by_target' }, true)).toBe(false)
    for (const key of ['mark', 'favorite', 'their_next_restrain']) {
      const r = readSceneDef({ ...base, link: { their_load: '1d3' }, [key]: key === 'mark' ? 3 : key === 'favorite' ? true : 0.5 }, true)
      expect('problems' in r && r.problems.join('')).toMatch(/道具不收這個鍵/)
    }
  })

  it('道具的 use 只能是 item、active；被動、說話這些是夜課技能的用法，載入就擋', () => {
    const bad = (scene: Record<string, unknown>) => () => makeGame({ features: [characterFeature, lewdFeature, sceneFeature], content: [{ id: 'bad', content: { item: [toy('it_bad', scene)] } } as unknown as ContentPack] })
    expect(bad({ use: 'passive' })).toThrow(/道具只能寫 link、item、active/)
    expect(bad({ use: 'talk', ap: 1 })).toThrow(/道具只能寫 link、item、active/)
    expect(bad({ use: 'active', ap: 1, my_part: ['hand_l'], effect: { fit: 1 } })).toThrow(/scene\.my_part/)
    expect(bad({ use: 'active', ap: 1 })).toThrow(/scene\.effect 要寫/)
  })

  it('狀態的新鍵：格式問題一條一句', () => {
    const state = (st: Record<string, unknown>) => readSceneDef({ ap: 1, state: { id: 'x', ...st } }, true)
    const why = (st: Record<string, unknown>) => ('problems' in state(st) ? (state(st) as { problems: string[] }).problems.join('｜') : '')
    expect(why({ hold_below: 3, no_talk: true, per_round: { fit: 1, if: 'watched' }, self_remove: false, lock_dc: 13, no_receive: ['chest'] })).toBe('')
    expect(why({ hold_below: 0 })).toMatch(/hold_below/)
    expect(why({ no_talk: false })).toMatch(/no_talk/)
    expect(why({ no_receive: true })).toMatch(/要有 blocks/)
    expect(why({ per_round: {} })).toMatch(/per_round/)
    expect(why({ per_round: { fit: 1, if: 'always' } })).toMatch(/watched/)
    expect(why({ self_remove: true })).toMatch(/self_remove/)
    expect(why({ lock_dc: 0 })).toMatch(/lock_dc/)
    expect(why({ speed: 3 })).toMatch(/只能寫/)
  })
})

// ======================================================================
describe('0kn-S2 機制 1：道具開放夜課的連接鍵', () => {
  it('fit_if：對方沒有「痛」時契合改成 −6；有的話照原本的', () => {
    const fit = (a: Record<string, unknown>) => {
      const { p } = start(['it_s2_paddle'], { ann: { ext: a } })
      const f = p.s.pairs[ann]!.fit
      doIt(p, 'pc', use('it_s2_paddle'))
      return p.s.pairs[ann]!.fit - f
    }
    expect(fit({})).toBe(-6)
    expect(fit(tags({ tg_pain: 'has' }))).toBe(4)
  })

  it('limit：每場一次、每回合一次用過就擋，說原因', () => {
    const { p } = start(['it_s2_limit', 'it_s2_round'])
    doIt(p, 'pc', use('it_s2_limit'))
    expect(p.blocks('pc', use('it_s2_limit'))).toContain('這一場已經用過 1 次了（每場 1 次）。')
    doIt(p, 'pc', use('it_s2_round'))
    expect(p.blocks('pc', use('it_s2_round'))).toContain('這一回合已經用過了（每回合 1 次）。')
  })

  it('once_per_target：這一場對每個對象只能用一次', () => {
    const { p } = group(['it_s2_once'])
    doIt(p, 'pc', { kind: 'item', id: 'it_s2_once', target: ann, pick: L })
    expect(p.blocks('pc', { kind: 'item', id: 'it_s2_once', target: ann, pick: L })).toContain('這一場已經對安用過「s2_once」了（每個對象一次）。')
    expect(p.blocks('pc', { kind: 'item', id: 'it_s2_once', target: bea, pick: { my_part: 'hand_r', their_part: 'chest' } })).toEqual([])
  })

  it('targets: 2：一次建立兩條連接，各接一個人；兩個對象各受到用出去的那一下', () => {
    const { p } = group(['it_s2_two'])
    doIt(p, 'pc', { kind: 'item', id: 'it_s2_two', target: ann, pick: L })
    expect(p.s.links.map((l) => [l.to, l.mine])).toEqual([[ann, 'hand_l'], [bea, 'hand_r']])
    expect(p.load[ann]).toBe(1)
    expect(p.load[bea]).toBe(1)
    const { p: q } = start(['it_s2_two'])
    expect(q.blocks('pc', use('it_s2_two'))).toContain('要有另一個對象接得上第二個部位（一次接兩個不同的人）。')
  })

  it('by_target：接對方哪個部位由對方選（他最敏感、碰得到的那一個）；自己選對方的部位被擋', () => {
    const { p } = start(['it_s2_where'], { ann: { ext: { part_sens: { chest: 10 } } } })
    // part_sens 只有 scene.body 的回答者才讀；沒有人回答時最敏感的取部位清單的第一個，這裡驗「由程式挑、不用自己選」
    expect(p.blocks('pc', { kind: 'item', id: 'it_s2_where', pick: { their_part: 'front' } })).toEqual(['接對方哪個部位由對方選：不用選對方的部位。'])
    doIt(p, 'pc', use('it_s2_where'))
    expect(p.s.links).toHaveLength(1)
    expect(['hand_l', 'mouth']).toContain(p.s.links[0]!.mine)
  })

  it('part_bonus：用過之後連到那個部位的連接，每回合多一份骰與契合', () => {
    const { p } = start(['it_s2_bonus', 'it_s2_plain'])
    doIt(p, 'pc', use('it_s2_bonus'))
    const rec = p.s.links[0]!
    expect(rec.theirs).toBe('chest')
    expect(rec.link.fit).toBe(2)
    expect(rec.bonus).toEqual(['1d3'])
  })
})

// ======================================================================
describe('0kn-S2 機制 2：道具的非連接用法（use: item、active）', () => {
  it('use: item：用出去的那一下與有回合數的效果落在對象身上；不建立連接；消耗品用掉；limit 管得住', () => {
    const { p } = start(['it_s2_perfume'])
    const f = p.s.pairs[ann]!.fit
    doIt(p, 'pc', use('it_s2_perfume'))
    expect(p.s.links).toHaveLength(0)
    expect(p.s.pairs[ann]!.fit - f).toBe(4)
    expect(p.fxOf(ann, 'load_mult')).toHaveLength(1)
    expect(p.consumed).toBe('it_s2_perfume')
    expect(p.blocks('pc', use('it_s2_perfume'))).toContain('這一場已經用過 1 次了（每場 1 次）。')
  })

  it('用的人身上沒有那件道具要擋', () => {
    const { p } = start([])
    expect(p.blocks('pc', use('it_s2_perfume'))).toContain('你身上沒有「s2_perfume」。')
  })

  it('use: active、to: circle：這一圈每個人的契合各加', () => {
    const { p } = group(['it_s2_dice'])
    const [a, b] = [p.s.pairs[ann]!.fit, p.s.pairs[bea]!.fit]
    doIt(p, 'pc', use('it_s2_dice'))
    expect(p.s.pairs[ann]!.fit - a).toBe(2)
    expect(p.s.pairs[bea]!.fit - b).toBe(2)
  })

  it('use: active、to: links：要先碰到對方；連著的人契合加', () => {
    const { p } = start(['it_s2_net', 'it_s2_plain'])
    expect(p.blocks('pc', use('it_s2_net'))[0]).toMatch(/要透過碰到對方的連接作用/)
    doIt(p, 'pc', use('it_s2_plain'))
    const f = p.s.pairs[ann]!.fit
    doIt(p, 'pc', use('it_s2_net'))
    expect(p.s.pairs[ann]!.fit - f).toBe(3)
  })

  it('use: active、to: self：落在自己身上（減輕自己的感載）', () => {
    const { p } = start(['it_s2_calm'])
    p.load.pc = 10
    doIt(p, 'pc', use('it_s2_calm'))
    expect(p.load.pc).toBe(8)
  })

  it('道具列表列得出非連接的道具，選項帶預覽', () => {
    const { g } = start(['it_s2_perfume', 'it_s2_dice'])
    const items = sceneOptions(g.k, g.state)!.actions.find((a) => a.id === 'item')!.choices!
    expect(items.map((c) => c.id).sort()).toEqual(['it_s2_dice', 'it_s2_perfume'])
    expect(items.every((c) => c.blocks.length === 0)).toBe(true)
  })
})

// ======================================================================
describe('0kn-S2 機制 4：狀態 per_round', () => {
  it('fit、goal、load 每回合各結算一次：fit 落在他和放狀態的人那一對，load 落在戴著的人身上', () => {
    const { g, p } = start(['it_s2_frame'], {}, { goal: 'info' })
    doIt(p, 'pc', use('it_s2_frame'))
    expect(p.statesOf(ann)[0]).toMatchObject({ id: 'hung', by: 'pc', source: 'it_s2_frame', per_round: { fit: 1, goal: 5, load: 2 } })
    const [f, goal] = [p.s.pairs[ann]!.fit, p.s.goal_progress!]
    p.settleRound()
    expect(p.s.pairs[ann]!.fit - f).toBe(1)
    expect(p.s.goal_progress! - goal).toBe(5)
    expect(lastBeat(p, 'state.per_round')?.data).toMatchObject({ state: 'hung', fit: 1, goal: 5 })
    expect((lastBeat(p, 'state.per_round')?.data as { load: number }).load).toBeGreaterThan(0)
    void g
  })

  it('if: watched：只在有人在看時算（三個人一圈算有人在看）', () => {
    const two = start(['it_s2_lens'])
    doIt(two.p, 'pc', use('it_s2_lens'))
    const f2 = two.p.s.pairs[ann]!.fit
    two.p.settleRound()
    expect(two.p.s.pairs[ann]!.fit).toBe(f2)
    const three = group(['it_s2_lens'])
    doIt(three.p, 'pc', { kind: 'item', id: 'it_s2_lens', target: ann })
    const f3 = three.p.s.pairs[ann]!.fit
    three.p.settleRound()
    expect(three.p.s.pairs[ann]!.fit - f3).toBe(1)
  })
})

describe('0kn-S2 機制 4：no_receive、no_talk', () => {
  it('no_receive: true：blocks 的部位別人也接不上來（說原因）；沒鎖的部位照接', () => {
    const { p } = start(['it_s2_bra', 'it_s2_plain'])
    doIt(p, 'pc', use('it_s2_bra'))
    expect(p.unreceivable(ann).has('chest')).toBe(true)
    // 一般的手 → 胸：胸被鎖著，接不上去
    expect(p.blocks('pc', { kind: 'item', id: 'it_s2_plain', pick: L })).toEqual(['安的「胸」被鎖住了，接不上去。'])
    expect(p.blocks('pc', { kind: 'item', id: 'it_s2_plain' }).join('')).toMatch(/被鎖住了/)
  })

  it('no_receive 寫部位的陣列：只鎖那幾個部位，blocks 可以不寫', () => {
    const g = game()
    const r = readSceneDef({ ap: 1, state: { id: 'x', no_receive: ['back'] } }, true)
    expect('def' in r && r.def.state?.[0]?.no_receive).toEqual(['back'])
    void g
  })

  it('no_talk：戴著的人說話被擋', () => {
    const { p } = start(['it_s2_gag'])
    doIt(p, 'pc', use('it_s2_gag'))
    p.s.turn = ann
    p.seat(ann).ap = 3
    expect(p.blocks(ann, { kind: 'talk' }).join('')).toMatch(/被「s2_gag」封住了，說不出話/)
    // 別人不受影響
    p.s.turn = 'pc'
    expect(p.blocks('pc', { kind: 'talk' }).join('')).not.toMatch(/說不出話/)
  })
})

describe('0kn-S2 機制 4：hold_below', () => {
  it('感載最多到上限前 N 點，不會高潮；再大的加成也擠不上去', () => {
    const { p } = start(['it_s2_ring'])
    doIt(p, 'pc', use('it_s2_ring'))
    p.hurt(ann, 9999, 'pc')
    expect(p.load[ann]).toBe(p.loadMax[ann]! - 3)
    expect(p.seat(ann).climax).toBe(0)
    p.hurt(ann, 50, 'pc')
    expect(p.load[ann]).toBe(p.loadMax[ann]! - 3)
    expect(p.seat(ann).climax).toBe(0)
    // 減輕照常
    p.applyLoad(ann, -4, 'pc')
    expect(p.load[ann]).toBe(p.loadMax[ann]! - 7)
  })

  it('放行（拿掉狀態）的那一下立刻高潮，狀態不見', () => {
    const { p } = start(['it_s2_ring'])
    doIt(p, 'pc', use('it_s2_ring'))
    p.hurt(ann, 9999, 'pc')
    doIt(p, 'pc', { kind: 'unstate', state: 'ring', target: ann })
    expect(p.seat(ann).climax).toBe(1)
    expect(p.load[ann]).toBe(0)
    expect(p.statesOf(ann)).toHaveLength(0)
    // 之後不再被擋
    p.hurt(ann, 9999, 'pc')
    expect(p.seat(ann).climax).toBeGreaterThan(1)
  })

  it('沒有 hold_below 的狀態拿掉不高潮', () => {
    const { p } = start(['it_s2_ribbon'])
    doIt(p, 'pc', use('it_s2_ribbon'))
    doIt(p, 'pc', { kind: 'unstate', state: 'ribbon', target: ann })
    expect(p.seat(ann).climax).toBe(0)
  })
})

// ======================================================================
describe('0kn-S2 機制 5：拿掉狀態', () => {
  it('自己拿掉要 1 行動點；拿掉之後 blocks 的部位又能接、感載倍率回來', () => {
    const { p } = start(['it_s2_ribbon'])
    // 狀態放在自己身上（用的人是安：把狀態直接放上主角，模擬別人綁了你）
    p.seat('pc').states = [{ id: 'ribbon', by: ann, source: 'it_s2_ribbon', blocks: ['hand_l'], load_mult: 0.1 }]
    expect(p.blockedParts('pc').has('hand_l')).toBe(true)
    expect(p.loadMultOf('pc')).toBeCloseTo(1.1)
    const ap = p.seat('pc').ap
    doIt(p, 'pc', { kind: 'unstate', state: 'ribbon' })
    expect(p.seat('pc').ap).toBe(ap - 1)
    expect(p.blockedParts('pc').size).toBe(0)
    expect(p.loadMultOf('pc')).toBe(1)
    expect(lastBeat(p, 'state.remove')?.data).toMatchObject({ state: 'ribbon', target: 'pc' })
  })

  it('self_remove: 0 免費；self_remove: false 自己拿不掉，要別人幫忙（1 行動點）', () => {
    const { p } = start(['it_s2_snap', 'it_s2_cuffs'])
    p.seat('pc').states = [
      { id: 'snap', by: ann, source: 'it_s2_snap', blocks: [], load_mult: 0, self_remove: 0 },
      { id: 'cuffs', by: ann, source: 'it_s2_cuffs', blocks: ['hand_l'], load_mult: 0, self_remove: false },
    ]
    const ap = p.seat('pc').ap
    doIt(p, 'pc', { kind: 'unstate', state: 'snap' })
    expect(p.seat('pc').ap).toBe(ap)
    expect(p.blocks('pc', { kind: 'unstate', state: 'cuffs' })).toEqual(['「s2_cuffs」自己解不開：要別人幫忙拿掉。'])
    // 安幫忙拿：1 行動點
    p.s.turn = ann
    p.seat(ann).ap = 2
    doIt(p, ann, { kind: 'unstate', state: 'cuffs', target: 'pc' })
    expect(p.seat(ann).ap).toBe(1)
    expect(p.statesOf('pc')).toHaveLength(0)
  })

  it('幫別人拿：放狀態的人（有鑰匙）自己放在自己身上的狀態不受 self_remove: false 限制', () => {
    const { p } = start([])
    p.seat('pc').states = [{ id: 'cuffs', by: 'pc', source: 'it_s2_cuffs', blocks: [], load_mult: 0, self_remove: false }]
    expect(p.blocks('pc', { kind: 'unstate', state: 'cuffs' })).toEqual([])
  })

  it('原因：沒有這個狀態、行動點不夠、對象不在這一圈', () => {
    const { p } = start(['it_s2_ribbon'])
    expect(p.blocks('pc', { kind: 'unstate', state: 'nope' })).toEqual(['你身上沒有這個狀態。'])
    expect(p.blocks('pc', { kind: 'unstate', state: 'ribbon', target: ann })).toEqual(['安身上沒有這個狀態。'])
    expect(p.blocks('pc', { kind: 'unstate', state: 'ribbon', target: bea })).toEqual(['這一圈裡沒有這個人。'])
    doIt(p, 'pc', use('it_s2_ribbon'))
    p.seat('pc').ap = 0
    expect(p.blocks('pc', { kind: 'unstate', state: 'ribbon', target: ann })[0]).toMatch(/行動點不夠/)
  })

  it('lock_dc：放狀態的人以外的人要過機械檢定；沒過行動點照花、狀態還在；過了就拿掉', () => {
    const lock = { id: 'lock', by: bea, source: 'it_s2_lock', blocks: [] as string[], load_mult: 0, self_remove: false as const, lock_dc: 13 }
    const { g } = start([])
    // 主角幫安拿別人（貝）放在安身上的鎖：主角不是放的人，要過檢定
    const miss = play(g, { int: () => 1 })
    miss.seat(ann).states = [{ ...lock }]
    const ap = miss.seat('pc').ap
    miss.perform('pc', { kind: 'unstate', state: 'lock', target: ann })
    expect(miss.statesOf(ann)).toHaveLength(1)
    expect(miss.seat('pc').ap).toBe(ap - 1)
    const fail = lastBeat(miss, 'state.fail')!
    expect(fail.data).toMatchObject({ state: 'lock', dc: 13 })
    expect(fail.roll?.dc).toBe(13)
    const hit = play(g, { int: () => 20 })
    hit.seat(ann).states = [{ ...lock }]
    hit.perform('pc', { kind: 'unstate', state: 'lock', target: ann })
    expect(hit.statesOf(ann)).toHaveLength(0)
    expect(lastBeat(hit, 'state.remove')?.roll?.dc).toBe(13)
  })

  it('選單：場上有狀態才列「拿掉狀態」，每個人的每個狀態一個選項；沒有就不列', () => {
    const { g } = start(['it_s2_ribbon', 'it_s2_ring'])
    expect(sceneOptions(g.k, g.state)!.actions.some((a) => a.id === 'unstate')).toBe(false)
    act(g, { kind: 'item', id: 'it_s2_ribbon' })
    const opt = sceneOptions(g.k, g.state)!.actions.find((a) => a.id === 'unstate')!
    expect(opt.name).toBe('拿掉狀態')
    expect(opt.choices!.map((c) => c.input)).toEqual([{ kind: 'unstate', state: 'ribbon', target: ann }])
    expect(opt.choices![0]!.ap).toBe(1)
  })

  it('端到端：用 sceneAct 放上去再拿掉（報告走得通）', () => {
    const { g } = start(['it_s2_ring'])
    act(g, { kind: 'item', id: 'it_s2_ring' })
    expect(raw(g).seats.find((x) => x.id === ann)!.states).toHaveLength(1)
    // 主角行動點還有就繼續；沒有就輪到對方，這裡直接把回合還給主角
    const s = raw(g)
    s.turn = 'pc'
    s.seats.find((x) => x.id === 'pc')!.ap = 3
    act(g, { kind: 'unstate', state: 'ring', target: ann })
    expect(raw(g).seats.find((x) => x.id === ann)!.states).toBeUndefined()
    expect(raw(g).seats.find((x) => x.id === ann)!.climax).toBe(1)
  })

  it('輸入格式：沒寫 state 擋', () => {
    const { g } = start([])
    expect(() => sceneAct(g.k, g.state, { kind: 'unstate' } as unknown as SceneInput, { dice })).toThrow(/要指明是哪一個狀態/)
  })
})
