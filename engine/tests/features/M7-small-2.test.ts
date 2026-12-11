// 驗收測試：dev/work/M7-small-2.md（不變式 2584～2586；dev/adr/0057 補記）。
// 成人場景的引擎小單（M7-small-1 的 SM1、SM2，總指揮 2026-12-05 審定）：
//   SM1 部位 id 統一成 DATA 第 1 節：加裝一律 addon（內海化身、PART_NAME、INTIMATE_PARTS），觸手一律 tentacle；舊存檔化身的 extra 讀檔時改寫成 addon；
//   SM2 double: { same_part: true }：一個自己的部位用一次建立兩條連接（纏身），只有對方那一端和第一條不同。
// 內容一律是測試自帶的最小假資料；所有角色都是成年人。

import { describe, expect, it } from 'vitest'
import type { ContentPack } from '../../src'
import { checkEntry } from '../../src'
import { FIELD_TABLES } from '../../data/schemas'
import { characterFeature } from '../../src/features/character'
import { AVATAR_PARTS, AVATAR_PART_NAME, LEGACY_AVATAR_PARTS, avatarOf, deckFeature, migrateAvatarParts, readAvatar } from '../../src/features/deck'
import { avatarLine } from '../../src/features/deck/subject'
import { lewdFeature } from '../../src/features/lewd'
import { nightclassFeature } from '../../src/features/nightclass'
import type { SceneInput, SceneRaw } from '../../src/features/scene'
import { INTIMATE_PARTS, PART_NAME, Play, isIntimatePart, partName, readSceneDef, sceneDefOf, sceneFeature, sceneRawOf } from '../../src/features/scene'
import type { ActorOverrides } from '../../src/testkit'
import { makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>

// ======================================================================
// 假內容
// ======================================================================

/** 每一條連接兩個方向都寫（主角坐哪個位置都接得上）。 */
const sym = (list: Array<[string, string]>) => list.flatMap(([m, t]) => [{ from: ['a', m], to: ['b', t] }, { from: ['b', m], to: ['a', t] }])
const ab = [{ id: 'a', upper: true }, { id: 'b', upper: false }]
const pos = (id: string, name: string, links: Array<[string, string]>) => ({ id, name, people: 2, roles: ab, mult: { a: 1, b: 1 }, initiative_drift: 0, tags: [], unlocked_by: null, links: sym(links) })
const POSITIONS = [
  // 觸手碰得到胸、前、後；加裝接前；手接胸
  pos('pos_wrap', '纏繞', [['tentacle', 'chest'], ['tentacle', 'front'], ['tentacle', 'back'], ['addon', 'front'], ['hand_l', 'chest']]),
  // 換過去之後：觸手只碰得到前與後
  pos('pos_turn', '轉過去', [['tentacle', 'front'], ['tentacle', 'back'], ['hand_l', 'chest']]),
  // 觸手只碰得到胸：第二條接不上
  pos('pos_one', '只有一處', [['tentacle', 'chest'], ['hand_l', 'chest']]),
  // 兩邊都要那一型（第二條用另一個部位）：前接前、口接後；換到 pos_squeeze 之後第二條只剩「前接後」（會擠掉第一條）
  pos('pos_pair', '兩組', [['front', 'front'], ['mouth', 'back']]),
  pos('pos_squeeze', '擠在一起', [['front', 'front'], ['front', 'back']]),
]
/** 單人：觸手碰得到自己的前與胸。 */
const SOLO_POSES = [{ id: 'solo_coil', name: '盤起來', reach: ['tentacle', 'front', 'chest'], hand_only: [], mult: 1, link_pace: {} }]

/**
 * 纏身（NIGHT_LESSONS 感官 3 階，nt_sense_entangle_3）照 M7-small-2 的寫法：觸手一次纏對方兩個地方。
 * 部位欄「觸手 → 對方任兩個部位」：their_part 是體位一覽的八個部位；效果欄「用出時對方感載 +2d6＋1d3、自己 +1d3，契合 +4，主動權 +10。兩條連接每回合各給對方 +1d3」。
 */
const ENTANGLE = {
  id: 'nt_sense_entangle_3', name: '纏身', branch: 'sense', tier: 3,
  scene: {
    ap: 2, my_part: ['tentacle'], their_part: ['chest', 'front', 'back', 'addon', 'mouth', 'hand_l', 'hand_r', 'legs'],
    double: { same_part: true },
    on_use: { my_load: '1d3', their_load: ['2d6', '1d3'], fit: 4, initiative: 10 },
    link: { their_load: '1d3' },
    solo: 'ok',
  },
}
const n = (id: string, scene: Rec) => ({ id, name: id, branch: 'common', tier: 1, scene })
const SKILLS = [
  ENTANGLE,
  // 觸手單接一條（別的技能）
  n('nt_poke', { ap: 1, my_part: ['tentacle'], their_part: ['back'], on_use: { fit: 1 } }),
  // 用加裝接前（體位一覽的 addon）
  n('nt_addon', { ap: 1, my_part: ['addon'], their_part: ['front'], on_use: { their_load: '1d6', fit: 2 }, link: { their_load: '1d3', fit: 1 } }),
  // 兩邊都要那一型（M7-small-1 IN3）：第二條用另一個自己的部位
  n('nt_both', { ap: 2, my_part: ['front', 'mouth'], their_part: ['front'], double: { their_part: ['back', 'chest'] }, on_use: { fit: 1 }, link: { their_load: '1d3' } }),
]
const PACK = { id: 'small2', content: { night_skill: SKILLS, position: POSITIONS, solo_pose: SOLO_POSES, tendency_tag: [] } } as unknown as ContentPack

const BRIDGE = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
type Game = ReturnType<typeof makeGame>['game']
interface Opts { pc?: Rec; parts?: string[]; annParts?: string[]; ann?: ActorOverrides; deck?: boolean }
const ann = 'npc_ann'

function game(o: Opts = {}): Game {
  const a = makeActor({ id: ann, name: '安', role: 'npc', ...o.ann, ext: { bridge: { ...BRIDGE }, scene: { skills: [], parts: o.annParts ?? ['addon'] }, ...(o.ann?.ext ?? {}) } })
  return makeGame({
    features: [characterFeature, lewdFeature, sceneFeature, nightclassFeature, ...(o.deck ? [deckFeature] : [])],
    content: [PACK],
    pc: { ext: { bridge: BRIDGE, scene: { skills: SKILLS.map((x) => x.id), parts: o.parts ?? ['tentacle'] }, ...(o.pc ?? {}) } },
    actors: [a],
  }).game
}
const minDice = { int: (a: number) => a }
const raw = (g: Game): SceneRaw => sceneRawOf(g.state)!
const begin = (g: Game, s: Record<string, unknown> = {}) => g.launch('scene', { with: [ann], nature: 'mutual', ...s }, { by: 'test' })
function start(o: Opts = {}, position = 'pos_wrap', dice: { int(a: number, b: number): number } = minDice, s: Record<string, unknown> = {}): { g: Game; p: Play } {
  const g = game(o)
  begin(g, s)
  const p = new Play(g.k, g.state, raw(g), dice)
  p.s.position = position
  return { g, p }
}
const doIt = (p: Play, w: string, input: SceneInput): void => {
  expect(p.blocks(w, input), JSON.stringify(input)).toEqual([])
  p.perform(w, input)
}
const lastBeat = (p: Play, tag: string) => [...p.beats].reverse().find((b) => b.tag === tag)
const linksOf = (p: Play) => p.s.links.map((l) => [l.source, l.mine, l.theirs, l.second === true])
const spy = () => {
  const calls: number[] = []
  return { calls, int: (_a: number, b: number) => (calls.push(b), b) }
}

// ======================================================================
describe('2584 SM1：部位 id 統一成 DATA 第 1 節（加裝 addon、觸手 tentacle）', () => {
  it('「2584」化身的部位是 addon、tail、tentacle；舊的 extra 讀不進來（壞掉的部位略過）；名字是加裝、尾、觸手', () => {
    expect([...AVATAR_PARTS]).toEqual(['addon', 'tail', 'tentacle'])
    expect(AVATAR_PART_NAME).toEqual({ addon: '加裝', tail: '尾', tentacle: '觸手' })
    expect(LEGACY_AVATAR_PARTS).toEqual({ extra: 'addon' })
    expect(readAvatar({ parts: ['extra', 'addon', 'tail'] }).parts).toEqual(['addon', 'tail'])
  })

  it('「2584」場景的部位名有 addon、沒有 extra；INTIMATE_PARTS 收 addon、tentacle', () => {
    expect(partName('addon')).toBe('加裝')
    expect(partName('tentacle')).toBe('觸手')
    expect(PART_NAME.extra).toBeUndefined()
    expect(INTIMATE_PARTS).toContain('addon')
    expect(INTIMATE_PARTS).toContain('tentacle')
    expect(isIntimatePart('addon')).toBe(true)
    expect(isIntimatePart('extra')).toBe(false)
  })

  it('「2584」內海：化身開了加裝與觸手，寫 addon、tentacle 的技能接得上（體位一覽的 id）；現實沒有化身的部位', () => {
    const o: Opts = { deck: true, parts: [], pc: { deck: { avatar: { parts: ['addon', 'tentacle'] } } } }
    const { g, p } = start(o, 'pos_wrap', minDice, { layer: 'net', dream: true })
    expect(raw(g).layer).toBe('net')
    expect(p.partsOf('pc')).toEqual(expect.arrayContaining(['addon', 'tentacle']))
    doIt(p, 'pc', { kind: 'skill', id: 'nt_addon' })
    expect(linksOf(p)).toEqual([['nt_addon', 'addon', 'front', false]])
    expect(lastBeat(p, 'skill')!.text).toContain('加裝')
    // 觸手（纏身）也用得出來
    p.seat('pc').ap = 5
    doIt(p, 'pc', { kind: 'skill', id: ENTANGLE.id })
    // 現實：化身的部位不算
    const { p: q } = start(o)
    expect(q.partsOf('pc')).not.toContain('addon')
    expect(q.blocks('pc', { kind: 'skill', id: 'nt_addon' })).toEqual(['你或對方沒有這一項要用的部位。'])
  })

  it('「2584」生圖的人物資料寫「加裝」；條件 avatar { part: addon } 看得到', () => {
    const g = game({ deck: true, pc: { deck: { avatar: { parts: ['addon', 'tentacle'] } } } })
    expect(avatarLine(g.state, 'pc')).toBe('加裝、觸手')
    const ctx = { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules }
    expect(g.k.conditions.test({ kind: 'avatar', part: 'addon' }, ctx)).toBe(true)
    expect(g.k.conditions.test({ kind: 'avatar', part: 'extra' }, ctx)).toBe(false)
  })
})

// ======================================================================
describe('2585 SM1：舊存檔的化身寫 extra，讀檔時改寫成 addon', () => {
  const OLD = { gender: 'futa', body: { 髮: '銀' }, text: '說明', parts: ['extra', 'tail', 'addon'], saved: [{ name: '狐狸', parts: ['extra'] }, { name: '貓', gender: 'female', parts: ['tail'] }] }

  it('「2585」目前的與存著的每一套都改成 addon（重複的合併）；其餘欄位原樣；提交一份 save.repair', () => {
    const g = game({ deck: true, pc: { deck: { slots: ['x'], scripts: [], avatar: OLD } } })
    const saved = g.save('manual', '1')
    const g2 = game({ deck: true })
    expect(g2.load(saved)).toBeNull()
    const deck = g2.state.actors.pc!.ext.deck as Rec
    expect(deck.avatar).toEqual({ ...OLD, parts: ['addon', 'tail'], saved: [{ name: '狐狸', parts: ['addon'] }, { name: '貓', gender: 'female', parts: ['tail'] }] })
    expect(deck.slots).toEqual(['x'])
    expect(avatarOf(g2.state, 'pc').parts).toEqual(['addon', 'tail'])
    expect(g2.state.reports.at(-1)!.action).toBe('save.repair')
  })

  it('「2585」沒有 extra 的存檔不修；沒有化身的人不動', () => {
    const g = game({ deck: true, pc: { deck: { avatar: { parts: ['addon'] } } } })
    const g2 = game({ deck: true })
    expect(g2.load(g.save('manual', '1'))).toBeNull()
    expect(g2.state.reports.at(-1)?.action).not.toBe('save.repair')
    expect(migrateAvatarParts(g.state)).toBeUndefined()
    expect(migrateAvatarParts(game().state)).toBeUndefined()
  })

  it('「2585」migrateAvatarParts：只改化身的部位；不是陣列的原樣不動；每個要改的人一筆 actor.ext', () => {
    const g = game({ deck: true, pc: { deck: { avatar: { parts: 'extra', saved: [{ name: 'a', parts: ['extra', 'extra'] }, 'bad'] } } } })
    g.state.actors[ann]!.ext.deck = { avatar: { parts: ['extra'] } }
    const ch = migrateAvatarParts(g.state)!
    expect(ch.map((c) => (c as Rec).id)).toEqual(['pc', ann])
    expect((ch[0] as Rec).value.avatar).toEqual({ parts: 'extra', saved: [{ name: 'a', parts: ['addon'] }, 'bad'] })
    expect((ch[1] as Rec).value).toEqual({ avatar: { parts: ['addon'] } })
  })
})

// ======================================================================
describe('2586 SM2：double { same_part: true }，一個部位用一次建立兩條連接（纏身）', () => {
  it('「2586」載入得了；sceneDefOf 讀成 second { my_part: [], their_part, same_part: true }（double 是 false）；欄位表也收', () => {
    const g = game()
    const info = sceneDefOf(g.k, 'skill', ENTANGLE.id, g.state.actors.pc)!
    expect(info.def.double).toBe(false)
    expect(info.def.second).toEqual({ my_part: [], their_part: ENTANGLE.scene.their_part, same_part: true })
    expect(checkEntry(FIELD_TABLES.night_skill as never, ENTANGLE)).toEqual([])
    expect(checkEntry(FIELD_TABLES.night_skill as never, { ...ENTANGLE, scene: { ...ENTANGLE.scene, double: { same_part: false } } }).length).toBeGreaterThan(0)
  })

  it('「2586」用一次：觸手接對方的胸，再用同一條觸手接前；用出去的那一下只算一次；第二條是容量的例外', () => {
    const s = spy()
    const { p } = start({}, 'pos_wrap', s)
    doIt(p, 'pc', { kind: 'skill', id: ENTANGLE.id })
    expect(linksOf(p)).toEqual([[ENTANGLE.id, 'tentacle', 'chest', false], [ENTANGLE.id, 'tentacle', 'front', true]])
    expect(p.s.links.map((l) => l.double)).toEqual([undefined, true])
    // 對方 2d6＋1d3、自己 1d3：只擲一次
    expect(s.calls).toEqual([6, 6, 3, 3])
    const b = lastBeat(p, 'skill')!
    expect(b.data).toMatchObject({ id: ENTANGLE.id, my_part: 'tentacle', their_part: 'chest', second_pair: { my_part: 'tentacle', their_part: 'front' } })
    expect(b.text).toContain('同時用觸手對私處也做了一次')
  })

  it('「2586」觸手原本的那一條（別的技能）中斷；用完觸手上剛好是這兩條', () => {
    const { p } = start()
    doIt(p, 'pc', { kind: 'skill', id: 'nt_poke' })
    expect(linksOf(p)).toEqual([['nt_poke', 'tentacle', 'back', false]])
    p.seat('pc').ap = 5
    doIt(p, 'pc', { kind: 'skill', id: ENTANGLE.id })
    expect(linksOf(p)).toEqual([[ENTANGLE.id, 'tentacle', 'chest', false], [ENTANGLE.id, 'tentacle', 'front', true]])
    // 之後別的技能用觸手（一般的一條）：兩條都讓出來
    p.seat('pc').ap = 5
    doIt(p, 'pc', { kind: 'skill', id: 'nt_poke' })
    expect(linksOf(p)).toEqual([['nt_poke', 'tentacle', 'back', false]])
  })

  it('「2586」兩條各照 link 每回合生效（各 1d3）', () => {
    const { g, p } = start()
    doIt(p, 'pc', { kind: 'skill', id: ENTANGLE.id })
    const s = spy()
    const q = new Play(g.k, g.state, p.s, s)
    q.settleRound()
    expect(s.calls.filter((x) => x === 3).length).toBeGreaterThanOrEqual(2)
  })

  it('「2586」觸手只碰得到對方一處：用不出來（原因寫清楚）；沒有觸手：照一般的原因', () => {
    const { p } = start({}, 'pos_one')
    expect(p.blocks('pc', { kind: 'skill', id: ENTANGLE.id })).toEqual(['要有第二組接得上的部位（一次接兩條：你的觸手再接對方另一個部位）。'])
    const { p: q } = start({ parts: [] })
    expect(q.blocks('pc', { kind: 'skill', id: ENTANGLE.id })).toEqual(['你或對方沒有這一項要用的部位。'])
  })

  it('「2586」完整版：玩家選第一條（觸手接後），第二條由程式挑（同一條觸手、對方另一個部位）', () => {
    const { p } = start({}, 'pos_wrap', minDice, { mode: 'full' })
    expect(p.blocks('pc', { kind: 'skill', id: ENTANGLE.id })).toContain('要選接對方的哪個部位。')
    doIt(p, 'pc', { kind: 'skill', id: ENTANGLE.id, pick: { my_part: 'tentacle', their_part: 'back' } })
    expect(linksOf(p)).toEqual([[ENTANGLE.id, 'tentacle', 'back', false], [ENTANGLE.id, 'tentacle', 'chest', true]])
  })

  it('「2586」精簡版換體位：兩條都照新的體位接回去，第二條還是同一條觸手、對方另一個部位', () => {
    const { p } = start()
    doIt(p, 'pc', { kind: 'skill', id: ENTANGLE.id })
    p.s.pairs[ann]!.init = 80
    p.seat('pc').ap = 5
    doIt(p, 'pc', { kind: 'switch', position: 'pos_turn' })
    expect(p.s.position).toBe('pos_turn')
    expect(linksOf(p)).toEqual([[ENTANGLE.id, 'tentacle', 'front', false], [ENTANGLE.id, 'tentacle', 'back', true]])
    expect(p.s.links.map((l) => l.double)).toEqual([undefined, true])
  })

  it('「2586」換體位時第二條照接回去的第一條挑（兩端都不同）：挑不到就不接，不會擠掉第一條（兩邊都要那一型也一樣）', () => {
    const { p } = start({}, 'pos_pair')
    doIt(p, 'pc', { kind: 'skill', id: 'nt_both' })
    expect(linksOf(p)).toEqual([['nt_both', 'front', 'front', false], ['nt_both', 'mouth', 'back', true]])
    p.s.pairs[ann]!.init = 80
    p.seat('pc').ap = 5
    doIt(p, 'pc', { kind: 'switch', position: 'pos_squeeze' })
    expect(linksOf(p)).toEqual([['nt_both', 'front', 'front', false]])
  })

  it('「2586」單人：觸手接自己的兩個部位（觸手自己不算）', () => {
    const g = game()
    g.launch('scene', { solo: true }, { by: 'test' })
    const p = new Play(g.k, g.state, raw(g), minDice)
    p.s.position = 'solo_coil'
    doIt(p, 'pc', { kind: 'skill', id: ENTANGLE.id })
    expect(linksOf(p)).toEqual([[ENTANGLE.id, 'tentacle', 'chest', false], [ENTANGLE.id, 'tentacle', 'front', true]])
    expect(lastBeat(p, 'skill')!.data).toMatchObject({ second_pair: { my_part: 'tentacle', their_part: 'front' } })
  })

  it('「2586」格式：same_part 只收 true；寫了就不寫 my_part；自己只有一個部位也收；對方那邊還是要兩個以上（by_target 免）；其他照 M7-small-1', () => {
    const base = { ap: 1, my_part: ['tentacle'], their_part: ['front', 'back'], on_use: { fit: 1 }, link: { their_load: '1d3' } }
    const bad = (scene: Rec, item = false) => {
      const r = readSceneDef(scene, item)
      return 'problems' in r ? r.problems.join('｜') : ''
    }
    expect(bad({ ...base, double: { same_part: true } })).toBe('')
    expect(bad({ ...base, double: { same_part: true, their_part: ['chest'] } })).toBe('')
    expect(bad({ ...base, their_part: 'by_target', double: { same_part: true } })).toBe('')
    expect(bad({ ...base, double: { same_part: false } })).toMatch(/scene\.double\.same_part 只能寫 true/)
    expect(bad({ ...base, double: { same_part: 1 } })).toMatch(/scene\.double\.same_part 只能寫 true/)
    expect(bad({ ...base, double: { same_part: true, my_part: ['mouth'] } })).toMatch(/寫了 same_part.*就不寫 my_part/)
    expect(bad({ ...base, their_part: ['front'], double: { same_part: true } })).toMatch(/第二條要接對方另一個部位/)
    expect(bad({ ...base, double: { same_part: true } }, true)).toMatch(/道具不收物件的 double/)
    expect(bad({ ...base, targets: 2, double: { same_part: true } })).toMatch(/不能和 targets/)
    // 沒寫 same_part：自己那邊還是要兩個部位
    expect(bad({ ...base, double: {} })).toMatch(/第二條要用另一個自己的部位/)
    // by_target 寫 same_part：對方的任何部位（their_part 是空的）
    const def = readSceneDef({ ...base, their_part: 'by_target', double: { same_part: true } }, false)
    expect('def' in def && def.def.second).toEqual({ my_part: [], their_part: [], same_part: true })
  })

  it('「2586」欄位表的示範 ns_demo_entangle 收得進來（欄位表與引擎兩邊）', () => {
    const table = FIELD_TABLES.night_skill as unknown as { examples: Rec[] }
    const demo = table.examples.find((e) => e.id === 'ns_demo_entangle')!
    expect(demo.scene.double).toEqual({ same_part: true })
    expect(checkEntry(FIELD_TABLES.night_skill as never, demo)).toEqual([])
    expect('def' in readSceneDef(demo.scene, false)).toBe(true)
  })
})
