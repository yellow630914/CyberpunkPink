// 驗收測試：dev/work/0cp-pose-player-only.md（cpp-feature）。使用者裁決（2026-12-10）：
// 「所有體位都只檢驗玩家會不會就好，NPC完全不限制體位，玩家被擺出某些體位時也不阻擋，所有體位是否能使用，都在玩家主動使用的時候做限制，玩家被動、NPC被動、NPC主動都不做限制」。
// 另：A2（完整版的「說話」不用選部位）。規格：LEWD_SYSTEM 3.5 節三（體位）、第四點（部位與連接）、第七節（說話）。
// 內容用測試自帶的最小假資料：所有三人、四人體位都要靠技能開放（unlocked_by 不是 null），沒有人學過；兩人體位只有一個基本的。
// 不變式：2887、2888

import { describe, expect, it } from 'vitest'
import type { ContentEntry, ContentPack, Origin } from '../../src'
import { ActionBlocked } from '../../src'
import { characterFeature } from '../../src/features/character'
import { lewdFeature } from '../../src/features/lewd'
import type { SceneEnv, SceneInput, SceneRaw } from '../../src/features/scene'
import { allPositions, defaultPosition, knownPositions, sceneAct, sceneFeature, sceneNext, sceneOptions, sceneRawOf, startProblems, switchablePositions } from '../../src/features/scene'
import { METER_CONTENT, makeActor, makeGame, meterFeature, testMeter } from '../../src/testkit'

const abc = [{ id: 'a', upper: true }, { id: 'b', upper: false }, { id: 'c', upper: true }]
const pos = (o: Record<string, unknown>): ContentEntry => ({ mult: {}, tags: [], links: [], ...o } as unknown as ContentEntry)
const POSITIONS = [
  pos({
    id: 'pos_face', name: '面對面', people: 2, roles: [{ id: 'a', upper: true }, { id: 'b', upper: false }], mult: { a: 1, b: 1.5 }, initiative_drift: 3, unlocked_by: null,
    links: [{ from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'hand_r'], to: ['b', 'chest'] }],
  }),
  // 三人與四人的體位全部要靠技能開放：沒有人學過
  pos({
    id: 'pos_tri', name: '夾在中間', people: 3, roles: abc, mult: { a: 1, b: 1.5, c: 1 }, initiative_drift: 3, unlocked_by: 'nt_tri',
    links: [{ from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'mouth'], to: ['c', 'mouth'] }, { from: ['c', 'hand_l'], to: ['b', 'back'] }],
  }),
  pos({
    id: 'pos_tri2', name: '三人並坐', people: 3, roles: [{ id: 'x', upper: true }, { id: 'y', upper: false }, { id: 'z', upper: false }], mult: { x: 1, y: 1, z: 1 }, drift: { x: 5, y: -2 }, unlocked_by: 'nt_tri2',
    links: [{ from: ['x', 'hand_l'], to: ['y', 'chest'] }, { from: ['x', 'mouth'], to: ['z', 'mouth'] }, { from: ['y', 'hand_r'], to: ['z', 'front'] }],
  }),
  pos({
    id: 'pos_quad', name: '四人圍坐', people: 4, roles: [{ id: 'a', upper: true }, { id: 'b', upper: false }, { id: 'c', upper: false }, { id: 'd', upper: false }], mult: { a: 1, b: 1.5, c: 1, d: 1 }, initiative_drift: 3,
    unlocked_by: 'nt_quad',
    links: [{ from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'mouth'], to: ['c', 'mouth'] }, { from: ['a', 'hand_r'], to: ['d', 'chest'] }],
  }),
]
const skill = (id: string, name: string, scene: Record<string, unknown>) => ({ id, name, scene })
const PACK: ContentPack = {
  id: 'pose_player_only',
  content: {
    night_skill: [
      skill('nt_a', '搭手', { ap: 1, my_part: ['hand_l', 'hand_r'], their_part: ['chest', 'back'], on_use: { fit: 1 }, link: {} }),
      ...['nt_tri', 'nt_tri2', 'nt_quad'].map((id) => ({ id, name: id, branch: 'common', tier: 2, tag: '共通' })), // 開放體位的技能（沒有人學過）
      skill('nt_whisper', '說悄悄話', { use: 'talk', ap: 1, talk_fit: { critical: 12, success: 8, fail: 3, fumble: 0 } }),
    ],
    position: POSITIONS,
    item: [],
    tendency_tag: [{ id: 'tg_dom', name: '支配', axis: 'relation' }],
  },
}

const AFFINITY = testMeter({ kind: 'affinity', owner: 'test', name: '親密度', min: -100, max: 100, keyed: 'npc' })
const bridge = (sensitivity: number, docility: number) => ({ sensitivity, tolerance: 30, craving: 30, docility })
const PEOPLE: Record<string, [string, number, number]> = { npc_ann: ['安', 100, 30], npc_bo: ['波', 60, 70], npc_cy: ['西', 40, 20], npc_di: ['迪', 50, 10] }

type Game = ReturnType<typeof makeGame>['game']
/** pcPositions：主角學過的體位（NPC 一律什麼體位都沒學） */
function game(pcPositions: string[] = []): Game {
  const npcs = Object.entries(PEOPLE).map(([id, [name, sens, doc]]) => makeActor({ id, name, role: 'npc', ext: { bridge: bridge(sens, doc), scene: { skills: [], positions: [] } } }))
  return makeGame({
    features: [characterFeature, lewdFeature, meterFeature(AFFINITY), sceneFeature],
    content: [PACK, METER_CONTENT],
    pc: { ext: { bridge: bridge(50, 10), scene: { skills: ['nt_a', 'nt_whisper'], positions: pcPositions } } },
    actors: npcs,
  }).game
}

const setup = (people: string[], extra: Record<string, unknown> = {}) => ({ with: people, nature: 'mutual' as const, mode: 'full' as const, ...extra })
const begin = (g: Game, s: Record<string, unknown>, origin: Origin = { by: 'test' }) => g.launch('scene', s, origin)
const raw = (g: Game): SceneRaw => sceneRawOf(g.state)!
const act = (g: Game, input: SceneInput, env: SceneEnv = {}) => g.commit(sceneAct(g.k, g.state, input, env))
const next = (g: Game, env: SceneEnv = {}) => g.commit(sceneNext(g.k, g.state, env))
const blocked = (fn: () => unknown): string => {
  try {
    fn()
  } catch (e) {
    if (e instanceof ActionBlocked) return e.reason
    throw e
  }
  return ''
}
const seatOf = (g: Game, id: string) => raw(g).seats.find((x) => x.id === id)!

describe('0cp-1：開場不看誰會不會體位', () => {
  it('三人一圈：NPC（和主角）都不會任何三人體位也開得起來；沒有玩家選的體位，挑這個人數的第一個（內容順序）', () => {
    const g = game()
    expect(startProblems(g.k, g.state, setup(['npc_ann', 'npc_bo'])).problems).toEqual([])
    begin(g, setup(['npc_ann', 'npc_bo']))
    expect(raw(g).position).toBe('pos_tri')
    expect(raw(g).roles).toEqual({ pc: 'a', npc_ann: 'b', npc_bo: 'c' })
  })

  it('四人一圈、精簡版、兩人都一樣：沒有人會也開得起來', () => {
    const g = game()
    begin(g, setup(['npc_ann', 'npc_bo', 'npc_cy']))
    expect(raw(g).position).toBe('pos_quad')
    const h = game()
    begin(h, setup(['npc_ann'], { mode: 'simple' }))
    expect(raw(h).position).toBe('pos_face') // 基本的兩人體位全圈都會：照原本的挑法
  })

  it('沒有全圈都會的，優先挑主角會的（再其次才是內容順序的第一個）', () => {
    const g = game(['pos_tri2'])
    begin(g, setup(['npc_ann', 'npc_bo']))
    expect(raw(g).position).toBe('pos_tri2')
    expect(defaultPosition(g.k, g.state, ['pc', 'npc_ann', 'npc_bo'], 'pc')?.id).toBe('pos_tri2')
  })

  it('資料裡這個人數一個體位都沒有（或全被內容篩選關掉）才開不起來，原因講資料而不是「誰不會」', () => {
    const g = game()
    g.state.rules.contentOff = []
    const five = startProblems(g.k, g.state, setup(['npc_ann', 'npc_bo', 'npc_cy', 'npc_di'])).problems
    expect(five.length).toBeGreaterThan(0)
    expect(five.join('')).not.toMatch(/都會/)
  })

  it('allPositions／switchablePositions：NPC 是這個人數的全部，主角只有他學過的', () => {
    const g = game(['pos_tri'])
    expect(allPositions(g.k, g.state, 3).map((x) => x.id)).toEqual(['pos_tri', 'pos_tri2'])
    expect(switchablePositions(g.k, g.state, 'npc_ann', 3, false).map((x) => x.id)).toEqual(['pos_tri', 'pos_tri2'])
    expect(switchablePositions(g.k, g.state, 'pc', 3, true).map((x) => x.id)).toEqual(['pos_tri'])
    expect(knownPositions(g.k, g.state, 'npc_ann', 3)).toEqual([])
  })
})

describe('0cp-2：NPC 主動換體位、被擺成體位都不擋；只有玩家主動選才看玩家會不會', () => {
  /** 主角對波的主動權 40：換不換體位由波決定 */
  const npcDecides = (): Game => {
    const g = game()
    begin(g, setup(['npc_ann', 'npc_bo']))
    raw(g).pairs.npc_ann!.init = 60
    raw(g).pairs.npc_bo!.init = 40
    act(g, { kind: 'end_turn' })
    for (const id of ['npc_ann']) seatOf(g, id).ap = 0
    seatOf(g, 'npc_bo').ap = 1
    return g
  }

  it('NPC 換成玩家（和他自己）都不會的體位：不被丟掉，體位換了；玩家被擺成那個位置也沒有擋', () => {
    const g = npcDecides()
    expect(knownPositions(g.k, g.state, 'pc', 3)).toEqual([])
    const [r] = next(g, { moves: { npc_bo: [{ kind: 'switch', position: 'pos_tri2' }] } })
    expect(r!.timeline.filter((b) => b.tag === 'scene.dropped')).toHaveLength(0)
    expect(raw(g).position).toBe('pos_tri2')
    expect(raw(g).roles.npc_bo).toBe('x')
    expect(raw(g).roles.pc).toBe('y') // 主角被擺成「中間」，沒有人問他會不會
  })

  it('NPC 自己挑體位（choiceFor）也是從這個人數的全部裡挑：場景推進不會因為沒人會而卡住', () => {
    const g = npcDecides()
    expect(() => next(g)).not.toThrow()
  })

  it('玩家自己主動換：不會的仍然擋（原因照舊），畫面的清單只列他學過的；學過的換得過去', () => {
    const g = game(['pos_tri'])
    begin(g, setup(['npc_ann', 'npc_bo']))
    expect(raw(g).position).toBe('pos_tri')
    raw(g).pairs.npc_ann!.init = 60
    raw(g).pairs.npc_bo!.init = 55
    expect(blocked(() => act(g, { kind: 'switch', position: 'pos_tri2' }))).toBe('你還不會「三人並坐」：要先學會開放它的夜課技能。')
    const sw = sceneOptions(g.k, g.state)!.actions.find((a) => a.id === 'switch')!
    expect(sw.choices!.map((c) => c.id)).toEqual(['pos_tri'])
    const h = game(['pos_tri', 'pos_tri2'])
    begin(h, setup(['npc_ann', 'npc_bo']))
    raw(h).pairs.npc_ann!.init = 60
    raw(h).pairs.npc_bo!.init = 55
    expect(blocked(() => act(h, { kind: 'switch', position: 'pos_tri2' }))).toBe('')
    expect(raw(h).position).toBe('pos_tri2')
  })

  it('換圈、叫人之後的自動換體位也不看誰會不會：沒有人學過四人體位也換得過去', () => {
    const g = game()
    begin(g, { circles: [['pc', 'npc_ann'], ['npc_bo', 'npc_cy', 'npc_di']], nature: 'mutual', mode: 'full' })
    seatOf(g, 'pc').ap = 4
    act(g, { kind: 'move_circle', circle: 'c1' })
    expect(raw(g).position).toBe('pos_quad')
  })
})

describe('0cp-3（A2）：完整版的說話不用選部位', () => {
  it('行動列的說話：部位的選項不是必填、blocks 是空的；沒給部位送出去不被擋，建立一條說話的連接', () => {
    const g = game()
    begin(g, setup(['npc_ann']))
    const talk = sceneOptions(g.k, g.state)!.actions.find((a) => a.id === 'talk')!
    expect(talk.blocks).toEqual([])
    expect(talk.picks.every((p) => !p.required)).toBe(true)
    act(g, { kind: 'talk', text: '你今天看起來很累。' } as SceneInput)
    const links = raw(g).links.filter((l) => l.by === 'pc')
    expect(links).toHaveLength(1)
    expect(links[0]!.kind).toBe('talk')
  })

  it('三人一圈、指定對象也一樣；玩家有給部位時照給的（驗過才收）', () => {
    const g = game()
    begin(g, setup(['npc_ann', 'npc_bo']))
    expect(() => act(g, { kind: 'talk', target: 'npc_bo' })).not.toThrow()
    const h = game()
    begin(h, setup(['npc_ann']))
    act(h, { kind: 'talk', pick: { my_part: 'mouth', their_part: 'mouth' } })
    expect(raw(h).links[0]).toMatchObject({ kind: 'talk', mine: 'mouth', theirs: 'mouth' })
    const bad = game()
    begin(bad, setup(['npc_ann']))
    expect(blocked(() => act(bad, { kind: 'talk', pick: { my_part: 'front', their_part: 'mouth' } }))).toMatch(/用不了你的/)
  })

  it('說話的技能（use: talk）也不用選部位', () => {
    const g = game()
    begin(g, setup(['npc_ann']))
    const skills = sceneOptions(g.k, g.state)!.actions.find((a) => a.id === 'skill')!.choices!
    const w = skills.find((c) => c.id === 'nt_whisper')!
    expect(w.picks.every((p) => !p.required)).toBe(true)
    expect(w.blocks).toEqual([])
    expect(() => act(g, { kind: 'skill', id: 'nt_whisper', target: 'npc_ann' })).not.toThrow()
  })

  it('其他要選部位的行動（技能、道具）完整版照舊要選', () => {
    const g = game()
    begin(g, setup(['npc_ann']))
    expect(blocked(() => act(g, { kind: 'skill', id: 'nt_a', target: 'npc_ann' }))).toBe('要選用你的哪個部位。要選接對方的哪個部位。')
  })
})
