// 驗收測試：dev/work/M7-small-1.md（不變式 2564～2570；dev/adr/0057）。
// 成人場景與戰鬥的引擎小項：
//   IN2（IMP-27）連接技能的 on_use、link、deep 收骰的陣列（1d6＋1d3 寫成 ['1d6', '1d3']）；
//   IN3（IMP-27）double 寫成物件：一次對同一個人兩條連接、兩組部位配對（「兩邊都要」）；
//   IN4 (b)（IMP-27）tag 是共通或軸的技能在場景裡不要求人有那個標籤；
//   IN9（IMP-27）night_skill 欄位表加 outside（DD7 的 daily 寫法）；
//   GDD7-1 (c)（M7-DD7）battle_status 的 id 不能是 guard、taunt、stealth；
//   GDD7-12 (b)（M7-DD7）狀態造成的感載那一拍帶 data.status；
//   UT2-1 (b)（UI-BATTLE-TOKEN-2）被護衛改打時命中、落空那一拍帶 data.guard（原本的目標）。
// 內容一律是測試自帶的最小假資料。

import { describe, expect, it } from 'vitest'
import type { BattleUnit, ContentPack } from '../../src'
import { AREA_TAG, LOAD_DOT, beginTurn, checkEntry, createKernel, readyFeatures } from '../../src'
import { FIELD_TABLES } from '../../data/schemas'
import { abilitiesFeature } from '../../src/features/abilities'
import { abilityEntry } from '../../src/features/abilities/outside'
import { characterFeature } from '../../src/features/character'
import { combatFeature } from '../../src/features/combat'
import { lewdFeature } from '../../src/features/lewd'
import { nightclassFeature } from '../../src/features/nightclass'
import type { SceneInput, SceneRaw } from '../../src/features/scene'
import { Play, parseDice, readSceneDef, sceneAct, sceneDefOf, sceneFeature, sceneRawOf, sceneView, skillProblems } from '../../src/features/scene'
import type { ActorOverrides } from '../../src/testkit'
import { makeActor, makeGame } from '../../src/testkit'
import { TEST_STATUSES, arena, duel, foe, one } from '../helpers/battle'

type Rec = Record<string, any>

// ======================================================================
// 成人場景的假內容
// ======================================================================

/** 每一條連接兩個方向都寫（主角坐哪個位置都接得上）。 */
const sym = (list: Array<[string, string]>) => list.flatMap(([m, t]) => [{ from: ['a', m], to: ['b', t] }, { from: ['b', m], to: ['a', t] }])
const ab = [{ id: 'a', upper: true }, { id: 'b', upper: false }]
const pos = (id: string, name: string, links: Array<[string, string]>, unlocked_by: string | null = null) => ({ id, name, people: 2, roles: ab, mult: { a: 1, b: 1 }, initiative_drift: 0, tags: [], unlocked_by, links: sym(links) })
const POSITIONS = [
  // 前接前、加裝接加裝、左手接後、口接加裝、左手接前、右手接胸
  pos('pos_both', '面對面', [['front', 'front'], ['addon', 'addon'], ['hand_l', 'back'], ['mouth', 'addon'], ['hand_l', 'front'], ['hand_r', 'chest'], ['hand_l', 'chest']]),
  // 換過去之後兩條都接得回去：前接前、口接後
  pos('pos_turn', '轉過去', [['front', 'front'], ['mouth', 'back'], ['hand_l', 'chest']]),
  // 只碰得到一組：第二條接不上
  pos('pos_one', '只有一組', [['front', 'front'], ['hand_l', 'chest']]),
]

/**
 * 「兩邊都要」（NIGHT_LESSONS 身體 4 階，id nt_body_both_ways_4）照 M7-small-1 的寫法：轉換器（IMP-27 的 no-key 那一筆）照這個形狀寫。
 * 部位欄「自己的兩個部位（前、加裝、手、口） → 對方的前與加裝，或前與後」：第一條接對方的前，第二條（double.their_part）接加裝或後，自己的部位兩條不同。
 * 效果欄「用出時對方感載 +2d6＋1d6、自己 +1d6，契合 +8，主動權 +10。兩條連接每回合各給對方 +1d3、契合 +1」；深「用出時契合再 +3」。
 */
const BOTH_WAYS = {
  id: 'nt_body_both_ways_4', name: '兩邊都要', branch: 'body', tier: 4, tag: 'tg_genderfluid',
  scene: {
    ap: 2, my_part: ['front', 'addon', 'hand_l', 'hand_r', 'mouth'], their_part: ['front'],
    double: { their_part: ['addon', 'back'] },
    on_use: { my_load: '1d6', their_load: ['2d6', '1d6'], fit: 8, initiative: 10 },
    link: { their_load: '1d3', fit: 1 },
    solo: 'no',
  },
  deep: { on_use: { fit: 11 } },
}

const n = (id: string, scene: Record<string, unknown>, more: Record<string, unknown> = {}) => ({ id, name: id, branch: 'common', tier: 1, ...more, scene })
const hand = { ap: 1, my_part: ['hand_r'], their_part: ['chest'] }
const SKILLS = [
  BOTH_WAYS,
  // IN2：兩種骰相加（指腹游走這一類）；同樣大小、寫成骰加整數的對照組
  n('nt_sum', { ...hand, on_use: { their_load: ['2d6', '1d3'], fit: 4 }, link: { their_load: ['1d6', '1d3'], fit: 1 } }),
  n('nt_flat', { ...hand, on_use: { their_load: ['2d6', 3], fit: 4 }, link: { their_load: ['1d6', 3], fit: 1 } }),
  n('nt_one', { ...hand, on_use: { their_load: '2d6', fit: 4 }, link: { their_load: '1d6', fit: 1 } }),
  // 「深」也收骰的陣列
  n('nt_deep', { ...hand, on_use: { their_load: '1d6', fit: 4 } }, { tag: 'tg_x', deep: { on_use: { their_load: ['1d6', '1d3'] }, link: { their_load: ['1d6', '1d3'] } } }),
  // IN4：掛在共通、軸、真的標籤
  n('nt_common', { ...hand, on_use: { their_load: '1d6', fit: 4 } }, { tag: 'common' }),
  n('nt_axis', { ...hand, on_use: { their_load: '1d6', fit: 4 } }, { branch: 'body', tag: 'body' }),
  n('nt_tagged', { ...hand, on_use: { their_load: '1d6', fit: 4 } }, { tag: 'tg_x' }),
  // double: true 照舊（同一個部位再接一條）
  n('nt_tent', { ap: 1, my_part: ['hand_l'], their_part: ['chest', 'back'], double: true, on_use: { fit: 1 }, link: { their_load: '1d3', fit: 0 } }),
]
const TAGS = ['tg_genderfluid', 'tg_x'].map((id) => ({ id, name: id.slice(3), axis: 'body' }))
const PACK = { id: 'small1', content: { night_skill: SKILLS, position: POSITIONS, tendency_tag: TAGS } } as unknown as ContentPack

const BRIDGE = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
const tags = (t: Record<string, string>) => ({ tendency: { axes: {}, points: {}, tags: t } })
type Game = ReturnType<typeof makeGame>['game']
interface Opts { pc?: Rec; ann?: ActorOverrides; skills?: string[]; parts?: string[]; annParts?: string[] }
const ann = 'npc_ann'

function game(o: Opts = {}): Game {
  const a = makeActor({ id: ann, name: '安', role: 'npc', ...o.ann, ext: { bridge: { ...BRIDGE }, scene: { skills: [], parts: o.annParts ?? ['addon'] }, ...(o.ann?.ext ?? {}) } })
  return makeGame({
    features: [characterFeature, lewdFeature, sceneFeature, nightclassFeature],
    content: [PACK],
    pc: { ext: { bridge: BRIDGE, scene: { skills: o.skills ?? SKILLS.map((x) => x.id), parts: o.parts ?? ['addon'] }, ...tags({ tg_genderfluid: 'has', tg_x: 'has' }), ...(o.pc ?? {}) } },
    actors: [a],
  }).game
}
const minDice = { int: (a: number) => a }
const raw = (g: Game): SceneRaw => sceneRawOf(g.state)!
const begin = (g: Game, s: Record<string, unknown> = {}) => g.launch('scene', { with: [ann], nature: 'mutual', ...s }, { by: 'test' })
/** 開一場一對一，換到指定的體位（測試直接改工作副本）。 */
function start(o: Opts = {}, position = 'pos_both', dice: { int(a: number, b: number): number } = minDice): { g: Game; p: Play } {
  const g = game(o)
  begin(g)
  const p = new Play(g.k, g.state, raw(g), dice)
  p.s.position = position
  return { g, p }
}
/** 一定做得到（先問 blocks）。 */
const doIt = (p: Play, w: string, input: SceneInput): void => {
  expect(p.blocks(w, input), JSON.stringify(input)).toEqual([])
  p.perform(w, input)
}
const lastBeat = (p: Play, tag: string) => [...p.beats].reverse().find((b) => b.tag === tag)
const linksOf = (p: Play) => p.s.links.map((l) => [l.source, l.mine, l.theirs, l.second === true])
/** 記下每一顆骰的面數（回傳最大值）。 */
const spy = () => {
  const calls: number[] = []
  return { calls, int: (_a: number, b: number) => (calls.push(b), b) }
}

// ======================================================================
describe('2564 IN2：連接技能的 on_use、link、deep 收骰的陣列', () => {
  it('「2564」格式：一個骰或骰的陣列（加起來）；空陣列、陣列裡有不是骰的擋；整數也收', () => {
    expect(parseDice(['1d6', '1d3'])).toMatchObject({ n: 1, sides: 6, plus: [{ n: 1, sides: 3 }] })
    expect(parseDice(['2d6'])).toEqual({ sign: 1, n: 2, sides: 6, flat: 0 })
    expect(parseDice(['2d6', 3])).toMatchObject({ plus: [{ n: 0, flat: 3 }] })
    expect(parseDice([])).toBeNull()
    expect(parseDice(['1d6', 'lots'])).toBeNull()
    expect(parseDice([['1d6']])).toBeNull()
    const ok = (scene: Rec) => ('problems' in readSceneDef(scene, false) ? (readSceneDef(scene, false) as { problems: string[] }).problems : [])
    expect(ok({ ...hand, on_use: { their_load: ['1d6', '1d3'], my_load: ['1d3', '-1d3'] }, link: { their_load: ['1d6', '1d3'], my_load: ['1d3'] } })).toEqual([])
    expect(ok({ ...hand, on_use: { their_load: [] } }).join()).toMatch(/scene\.on_use\.their_load 要是骰.*骰的陣列/)
    expect(ok({ ...hand, link: { their_load: ['1d6', 'x'] } }).join()).toMatch(/scene\.link\.their_load 要是骰/)
    // 道具也收（同一份讀法）
    expect('def' in readSceneDef({ ...hand, on_use: { their_load: ['1d6', '1d3'] } }, true)).toBe(true)
    // 「深」也收
    const skill = (deep: Rec) => skillProblems({ id: 'nt_a', name: 'A', scene: hand, deep })
    expect(skill({ on_use: { their_load: ['1d6', '1d3'] }, link: { my_load: ['1d3', 1] } })).toEqual([])
    expect(skill({ on_use: { their_load: ['1d6', 'x'] } }).join()).toMatch(/deep\.on_use\.their_load 要是骰.*骰的陣列/)
  })

  it('「2564」用出去的那一下照組擲（照序、一顆一顆），加起來和寫成骰加整數的一樣多', () => {
    const s = spy()
    const { p } = start({}, 'pos_both', s)
    doIt(p, 'pc', { kind: 'skill', id: 'nt_sum' })
    expect(s.calls).toEqual([6, 6, 3])
    const { p: q } = start()
    const { p: r } = start()
    doIt(q, 'pc', { kind: 'skill', id: 'nt_sum' })
    doIt(r, 'pc', { kind: 'skill', id: 'nt_flat' })
    // 最小值：2 + 1 = 3，和 2 + 3 不同；用最大值比
    const max = { int: (_a: number, b: number) => b }
    const { p: q2 } = start({}, 'pos_both', max)
    const { p: r2 } = start({}, 'pos_both', max)
    doIt(q2, 'pc', { kind: 'skill', id: 'nt_sum' })
    doIt(r2, 'pc', { kind: 'skill', id: 'nt_flat' })
    expect(lastBeat(q2, 'skill')!.data!.target_load).toBe(lastBeat(r2, 'skill')!.data!.target_load)
    expect(q2.load[ann]).toBe(r2.load[ann])
    expect(q2.load[ann]).toBeGreaterThan(q.load[ann]!)
  })

  it('「2564」挑逗多的那一顆加在第一組有骰子的上面（一次）', () => {
    const s = spy()
    const { p } = start({}, 'pos_both', s)
    p.seat('pc').teased = true
    doIt(p, 'pc', { kind: 'skill', id: 'nt_sum' })
    expect(s.calls).toEqual([6, 6, 6, 3])
    expect(p.seat('pc').teased).toBe(false)
  })

  it('「2564」連接存成骰的陣列；每回合照組擲；預覽與畫面的文字是 1d6+1d3、範圍相加', () => {
    const { g, p } = start()
    const pre = p.preview('pc', { kind: 'skill', id: 'nt_sum' })
    expect(pre.target_load!.dice).toBe('2d6+1d3')
    expect(pre.per_round!.target_load!.dice).toBe('1d6+1d3')
    const one = p.preview('pc', { kind: 'skill', id: 'nt_one' })
    // 範圍：2d6+1d3 是 3～15，2d6 是 2～12（倍率一樣）
    expect(pre.target_load!.max / one.target_load!.max).toBeCloseTo(15 / 12, 1)
    doIt(p, 'pc', { kind: 'skill', id: 'nt_sum' })
    expect(p.s.links[0]!.link.their_load).toEqual(['1d6', '1d3'])
    // 每回合：連接照組擲
    const s = spy()
    const q = new Play(g.k, g.state, p.s, s)
    q.settleRound()
    expect(s.calls.slice(0, 2)).toEqual([6, 3])
    // 畫面的連接：寫回存檔之後照樣讀得出來
    const g2 = game()
    begin(g2)
    g2.commit(sceneAct(g2.k, g2.state, { kind: 'skill', id: 'nt_sum' }, { dice: minDice }))
    const link = sceneView(g2.k, g2.state)!.links.find((l) => l.source === 'nt_sum')!
    expect(link.per_round.target_load).toBe('1d6+1d3')
    expect(link.per_round.target_avg).toBeGreaterThan(0)
  })

  it('「2564」「深」的骰的陣列蓋掉 scene 的', () => {
    const g = game({ pc: tags({ tg_x: 'deep', tg_genderfluid: 'has' }) })
    const def = sceneDefOf(g.k, 'skill', 'nt_deep', g.state.actors.pc)!.def
    expect(def.on_use.their_load).toMatchObject({ n: 1, sides: 6, plus: [{ n: 1, sides: 3 }] })
    expect(def.link?.their_load).toMatchObject({ n: 1, sides: 6, plus: [{ n: 1, sides: 3 }] })
    const shallow = sceneDefOf(g.k, 'skill', 'nt_deep', makeActor({ id: 'x', ext: tags({ tg_x: 'has' }) }))!.def
    expect(shallow.on_use.their_load).toEqual({ sign: 1, n: 1, sides: 6, flat: 0 })
    expect(shallow.link).toBeNull()
  })
})

// ======================================================================
describe('2565 IN3：double 寫成物件，一次對同一個人兩條連接（兩邊都要）', () => {
  it('「2565」「兩邊都要」的形狀載入得了；sceneDefOf 讀成 second（double 是 false）；「深」契合 11', () => {
    const g = game()
    const info = sceneDefOf(g.k, 'skill', BOTH_WAYS.id, g.state.actors.pc)!
    expect(info.def.double).toBe(false)
    expect(info.def.second).toEqual({ my_part: BOTH_WAYS.scene.my_part, their_part: ['addon', 'back'] })
    expect(info.def.on_use.their_load).toMatchObject({ n: 2, sides: 6, plus: [{ n: 1, sides: 6 }] })
    const deep = sceneDefOf(g.k, 'skill', BOTH_WAYS.id, makeActor({ id: 'x', ext: tags({ tg_genderfluid: 'deep' }) }))!
    expect(deep.def.on_use.fit).toBe(11)
    // 欄位表也收
    expect(checkEntry(FIELD_TABLES.night_skill as never, BOTH_WAYS)).toEqual([])
  })

  it('「2565」用一次：第一條接對方的前，第二條用自己另一個部位接加裝；用出去的那一下只算一次', () => {
    const s = spy()
    const { p } = start({}, 'pos_both', s)
    doIt(p, 'pc', { kind: 'skill', id: BOTH_WAYS.id })
    expect(linksOf(p)).toEqual([[BOTH_WAYS.id, 'front', 'front', false], [BOTH_WAYS.id, 'addon', 'addon', true]])
    expect(p.s.links.every((l) => l.to === ann && l.by === 'pc' && l.double === undefined)).toBe(true)
    // 對方 2d6＋1d6、自己 1d6：只擲一次
    expect(s.calls).toEqual([6, 6, 6, 6])
    const b = lastBeat(p, 'skill')!
    expect(b.data).toMatchObject({ id: BOTH_WAYS.id, my_part: 'front', their_part: 'front', second_pair: { my_part: 'addon', their_part: 'addon' } })
    expect(b.text).toContain('同時用加裝對加裝也做了一次')
    expect(p.seat('pc').ap).toBeGreaterThanOrEqual(0)
  })

  it('「2565」兩條各照 link 每回合生效（各 1d3、契合各 +1）', () => {
    const { g, p } = start()
    doIt(p, 'pc', { kind: 'skill', id: BOTH_WAYS.id })
    const s = spy()
    const q = new Play(g.k, g.state, p.s, s)
    const fit = q.s.pairs[ann]!.fit
    q.settleRound()
    expect(s.calls.filter((x) => x === 3).length).toBeGreaterThanOrEqual(2)
    expect(q.s.pairs[ann]!.fit).toBeGreaterThanOrEqual(fit + 2)
  })

  it('「2565」對方沒有加裝：第二條接後（前與後）', () => {
    const { p } = start({ annParts: [] })
    doIt(p, 'pc', { kind: 'skill', id: BOTH_WAYS.id })
    expect(linksOf(p)).toEqual([[BOTH_WAYS.id, 'front', 'front', false], [BOTH_WAYS.id, 'hand_l', 'back', true]])
  })

  it('「2565」第二組接不上就用不出來（原因寫清楚）；沒用的時候不擲骰', () => {
    const { p } = start({}, 'pos_one')
    expect(p.blocks('pc', { kind: 'skill', id: BOTH_WAYS.id })).toEqual(['要有第二組接得上的部位（一次接兩條：你另一個部位接對方另一個部位）。'])
  })

  it('「2565」完整版：玩家選第一條的部位，第二條由程式挑（兩端都和第一條不同）', () => {
    const g = game()
    begin(g, { mode: 'full' })
    const p = new Play(g.k, g.state, raw(g), minDice)
    p.s.position = 'pos_both'
    expect(p.blocks('pc', { kind: 'skill', id: BOTH_WAYS.id })).toContain('要選用你的哪個部位。')
    doIt(p, 'pc', { kind: 'skill', id: BOTH_WAYS.id, pick: { my_part: 'hand_l', their_part: 'front' } })
    expect(linksOf(p)).toEqual([[BOTH_WAYS.id, 'hand_l', 'front', false], [BOTH_WAYS.id, 'addon', 'addon', true]])
  })

  it('「2565」精簡版換體位：兩條都照新的體位接回去（第二條照第二條的部位）', () => {
    const { p } = start()
    doIt(p, 'pc', { kind: 'skill', id: BOTH_WAYS.id })
    p.s.pairs[ann]!.init = 80
    p.seat('pc').ap = 5
    doIt(p, 'pc', { kind: 'switch', position: 'pos_turn' })
    expect(p.s.position).toBe('pos_turn')
    expect(linksOf(p)).toEqual([[BOTH_WAYS.id, 'front', 'front', false], [BOTH_WAYS.id, 'mouth', 'back', true]])
  })

  it('「2565」double: true 照舊：同一個部位再接一條，用一次只接一條', () => {
    const { p } = start()
    doIt(p, 'pc', { kind: 'skill', id: 'nt_tent' })
    expect(p.s.links).toHaveLength(1)
    expect(p.s.links[0]!.double).toBe(true)
    expect(p.s.links[0]!.second).toBeUndefined()
  })

  it('「2565」格式：物件只收 my_part、their_part；兩份清單合起來不到兩個部位擋；不和 targets、as_part 一起寫；道具不收；不是布林也不是物件擋', () => {
    const base = { ap: 1, my_part: ['front', 'mouth'], their_part: ['front', 'back'], on_use: { fit: 1 }, link: { their_load: '1d3' } }
    const bad = (scene: Rec, item = false) => {
      const r = readSceneDef(scene, item)
      return 'problems' in r ? r.problems.join('｜') : ''
    }
    expect(bad({ ...base, double: {} })).toBe('')
    expect(bad({ ...base, double: { their_part: ['back'] } })).toBe('')
    expect(bad({ ...base, double: { x: 1 } })).toMatch(/scene\.double\.x：只能寫 my_part、their_part/) // M7-small-2 多了 same_part
    expect(bad({ ...base, my_part: ['front'], double: {} })).toMatch(/第二條要用另一個自己的部位/)
    expect(bad({ ...base, my_part: ['front'], double: { my_part: ['mouth'] } })).toBe('')
    expect(bad({ ...base, their_part: ['front'], double: {} })).toMatch(/第二條要接對方另一個部位/)
    expect(bad({ ...base, their_part: 'by_target', double: {} })).toBe('')
    expect(bad({ ...base, double: { my_part: [] } })).toMatch(/scene\.double\.my_part 要是部位 id 的陣列/)
    expect(bad({ ...base, targets: 2, double: {} })).toMatch(/不能和 targets/)
    expect(bad({ ...base, as_part: 'toy', double: {} })).toMatch(/不收 as_part/)
    expect(bad({ ...base, double: {} }, true)).toMatch(/道具不收物件的 double/)
    expect(bad({ ...base, double: 'yes' })).toMatch(/scene\.double 要是 true.*或 \{ my_part\?, their_part\?, same_part\? \}/)
    expect(bad({ ...base, double: true })).toBe('')
    expect(bad({ ...base, double: true }, true)).toBe('')
  })
})

// ======================================================================
describe('2566 IN4 (b)：tag 寫共通或軸的技能不要求人有那個標籤', () => {
  it('「2566」sceneDefOf 的 tag 是 null；沒有任何標籤也用得出來；不記成這一場碰到的標籤', () => {
    const g = game({ pc: tags({}) })
    expect(sceneDefOf(g.k, 'skill', 'nt_common')!.tag).toBeNull()
    expect(sceneDefOf(g.k, 'skill', 'nt_axis')!.tag).toBeNull()
    expect(sceneDefOf(g.k, 'skill', 'nt_tagged')!.tag).toBe('tg_x')
    begin(g)
    const p = new Play(g.k, g.state, raw(g), minDice)
    p.s.position = 'pos_both'
    doIt(p, 'pc', { kind: 'skill', id: 'nt_common' })
    p.seat('pc').ap = 5
    p.s.links = []
    doIt(p, 'pc', { kind: 'skill', id: 'nt_axis' })
    expect(p.s.touched).not.toContain('common')
    expect(p.s.touched).not.toContain('body')
    // 真的標籤照舊要求
    expect(p.blocks('pc', { kind: 'skill', id: 'nt_tagged' }).join()).toMatch(/要有「x」的標籤/)
  })
})

// ======================================================================
describe('2567 IN9：night_skill 欄位表有 outside；DD7 的日常寫法引擎讀得到', () => {
  const WHISPER = {
    id: 'nt_common_whisper_2', name: '說悄悄話', branch: 'common', tier: 2,
    outside: { cap: 1, kind: 'daily', daily: { kind: 'whisper', on: 'scene_end', do: [{ kind: 'condition', id: 'cd_whisper', vs: '$with' }], fit_min: 60, fit_do: [{ kind: 'npc_news', npc: '$with', tell: true }] } },
  }
  it('「2567」欄位表收 outside（cap 必填），寫法同技能', () => {
    const t = FIELD_TABLES.night_skill as Rec
    expect(t.properties.outside['x-cpp'].lenient).toMatch(/outsideProblems/)
    expect(checkEntry(t as never, WHISPER)).toEqual([])
    expect(checkEntry(t as never, { ...WHISPER, outside: { kind: 'daily' } }).map((x) => x.path)).toContain('outside.cap')
  })

  it('「2567」載入之後 abilities 讀成 night:<id>（社交類、佔 cap、daily 照寫）', () => {
    const k = createKernel([abilitiesFeature, characterFeature, lewdFeature, sceneFeature, nightclassFeature])
    k.content.loadPack({ id: 'w', content: { night_skill: [WHISPER] } } as unknown as ContentPack)
    readyFeatures(k)
    const e = abilityEntry(k, `night:${WHISPER.id}`)!
    expect(e).toMatchObject({ category: 'social', cap: 1, kind: 'daily' })
    expect((e as Rec).daily).toMatchObject({ on: 'scene_end', fit_min: 60 })
  })
})

// ======================================================================
// 戰鬥
// ======================================================================

const S = (id: string, name: string, more: Rec = {}): Rec => ({ id, name, desc: `${name}。`, until: 'battle_end', kind: 'buff', ...more })
const STATUSES: Rec[] = [
  ...TEST_STATUSES,
  S('tst_guard', '護衛', { guard: true, until: 'source_turn_start', turns: 1 }),
  S('tst_hum', '嗡鳴', { kind: 'debuff', turn_start: { load: 5 }, until: 'own_turn_start', turns: 2 }),
]
const me = (o: Rec = {}, i = 1) => one({ armor: 0, ...o } as never, i)
const them = (name: string, o: Rec = {}) =>
  foe('minion', { name, armor: 0, evade: 10, hp: { now: 100, max: 100 }, load: { now: 0, max: 100 }, sensitivity: 50, dmgMult: { hp: 1, load: 1 }, ...o } as never)
function world() {
  return arena(duel([me({ name: '甲' }), me({ name: '乙' }, 2)], [them('丙'), them('丁'), them('戊')]), [combatFeature, abilitiesFeature], (k) => {
    k.content.loadPack({ id: 'small1_battle', content: { battle_status: STATUSES } } as unknown as ContentPack)
    readyFeatures(k)
  })
}
const dice = (...v: number[]): number[] => [...v, ...Array(300).fill(3)]

describe('2568 GDD7-1 (c)：battle_status 的 id 不能是 guard、taunt、stealth', () => {
  it('「2568」三個字當 id 擋（訊息寫原因與換法）；旗標照舊可以寫；欄位表的 id 也不收', () => {
    const k = createKernel([])
    for (const id of ['guard', 'taunt', 'stealth']) {
      const p = k.content.validate('battle_status', [S(id, id, { [id]: true })])
      expect(p.join(), id).toMatch(new RegExp(`id 不能是 guard、taunt、stealth.*immune:${id}`))
    }
    expect(k.content.validate('battle_status', [S('taunting', '挑釁', { taunt: true })])).toEqual([])
    const t = FIELD_TABLES.battle_status as Rec
    const ex = t.examples[0]
    expect(checkEntry(t as never, { ...ex, id: 'taunt' }).map((x) => x.path)).toContain('id')
    expect(checkEntry(t as never, { ...ex, id: 'taunting' })).toEqual([])
  })
})

describe('2569 GDD7-12 (b)：狀態造成的感載那一拍帶 data.status', () => {
  it('「2569」load_dot 的 dose：那一拍 data.status 是 load_dot（turnStart 照舊）', () => {
    const a = world()
    const f = a.foe(1)
    const run = a.run(dice())
    run.applyStatus(f, LOAD_DOT, { by: a.ally(1), turns: 1, dose: { load: 4 } })
    beginTurn(run, f)
    const beat = run.beats.find((b) => b.tag === 'load')!
    expect(beat.data).toMatchObject({ target: 'f1', status: LOAD_DOT, by: 'a1', turnStart: true })
  })

  it('「2569」狀態的 turn_start.load 也帶；其他的感載（攻擊、回灌）不帶', () => {
    const a = world()
    const f = a.foe(1)
    const run = a.run(dice())
    run.applyStatus(f, 'tst_hum', { force: true })
    beginTurn(run, f)
    expect(run.beats.find((b) => b.tag === 'load')!.data).toMatchObject({ target: 'f1', amount: 5, status: 'tst_hum' })
    run.addLoad(f, 3, a.ally(1), { exact: true })
    expect(run.beats.at(-1)!.data).not.toHaveProperty('status')
  })
})

describe('2570 UT2-1 (b)：被護衛改打時，命中與落空那一拍帶 data.guard（原本的目標）', () => {
  const hitBeat = (run: { beats: Array<{ tag?: string; data?: Rec }> }) => [...run.beats].reverse().find((b) => b.tag === 'hit' || b.tag === 'crit' || b.tag === 'miss')!
  it('「2570」命中與落空都帶；target 是替他挨打的人', () => {
    const a = world()
    const run = a.run(dice())
    const [f1, f2] = [a.foe(1), a.foe(2)] as BattleUnit[]
    run.applyStatus(f1!, 'tst_guard', { by: f2 })
    expect(run.attack(a.ally(1), f1!, { natural: 20 }).guard).toEqual({ from: 'f1', to: 'f2' })
    expect(hitBeat(run).data).toMatchObject({ attacker: 'a1', target: 'f2', guard: 'f1' })
    run.attack(a.ally(2), f1!, { natural: 1 })
    expect(hitBeat(run)).toMatchObject({ tag: 'miss', data: { target: 'f2', guard: 'f1' } })
  })

  it('「2570」沒有被改打的不帶（沒有護衛、範圍的一擊）', () => {
    const a = world()
    const run = a.run(dice())
    run.attack(a.ally(1), a.foe(3), { natural: 20 })
    expect(hitBeat(run).data).not.toHaveProperty('guard')
    run.applyStatus(a.foe(1), 'tst_guard', { by: a.foe(2) })
    run.attack(a.ally(1), a.foe(1), { natural: 1, tags: [AREA_TAG] })
    expect(hitBeat(run).data).toMatchObject({ target: 'f1' })
    expect(hitBeat(run).data).not.toHaveProperty('guard')
  })
})

