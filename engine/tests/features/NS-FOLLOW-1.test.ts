// 驗收測試：dev/work/NS-FOLLOW-1.md（cpp-ui）；dev/work/M7-night-skills.md 的「總指揮審定」；dev/adr/0050 第四節。
// GNS-3 反應的開關（SceneInput react_switch、座位 react_off、SceneOptions.reactions）、GNS-4 cyberware 的 scene.body 回答 tags（含 cyber）、
// GNS-9 第二步 開場沒給 place_kind 時從地點推（inferPlaceKind）。內容一律是測試自帶的最小假資料；骰子最小值（int: (a) => a）。

import { describe, expect, it } from 'vitest'
import type { Condition, ContentPack, Feature, GameState } from '../../src'
import { characterFeature } from '../../src/features/character'
import { cyberwareFeature } from '../../src/features/cyberware'
import { lewdFeature } from '../../src/features/lewd'
import { nightclassFeature } from '../../src/features/nightclass'
import type { SceneInput, SceneRaw } from '../../src/features/scene'
import { Play, sceneAct, sceneFeature, sceneOptions, sceneRawOf, sceneView } from '../../src/features/scene'
import { inputProblem } from '../../src/features/scene/play'
import { inferPlaceKind } from '../../src/features/scene/skills'
import type { ActorOverrides } from '../../src/testkit'
import { makeActor, makeGame } from '../../src/testkit'

// ---- 假內容 ----

const ab = [{ id: 'a', upper: true }, { id: 'b', upper: false }]
const LINKS2 = [
  { from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'hand_r'], to: ['b', 'chest'] }, { from: ['a', 'mouth'], to: ['b', 'mouth'] },
  { from: ['b', 'hand_l'], to: ['a', 'chest'] }, { from: ['a', 'arm_cy'], to: ['b', 'chest'] },
]
const POSITIONS = [
  { id: 'pos_face', name: '面對面', people: 2, roles: ab, mult: { a: 1, b: 1 }, initiative_drift: 0, tags: [], unlocked_by: null, links: LINKS2 },
  { id: 'pos_lap', name: '膝上', people: 2, roles: ab, mult: { a: 1, b: 1 }, initiative_drift: 0, tags: [], unlocked_by: null, links: LINKS2 },
  { id: 'pos_wall', name: '靠牆', people: 2, roles: ab, mult: { a: 1, b: 1.25 }, initiative_drift: 0, tags: [], unlocked_by: null, links: LINKS2, requires: [{ kind: 'scene_place', is: ['public', 'outside'], text: '只在場所外或公共場所換得過去。' }] },
]
const n = (id: string, name: string, scene: Record<string, unknown>) => ({ id, name, branch: 'common', tier: 1, scene })
const linkBase = { ap: 1, my_part: ['hand_l', 'hand_r'], their_part: ['chest'], on_use: { their_load: '1d6', fit: 2 }, link: { their_load: '1d6', fit: 1 } }
const SKILLS = [
  n('nt_hand', '指腹游走', linkBase),
  n('nt_cy', '義手', { ...linkBase, my_part: ['arm_cy'] }),
  n('nt_breath', '讓我喘一下', { use: 'reaction', ap: 1, at: 'load_cap', limit: { scene: 2 }, effect: { halve: true } }),
  n('nt_flip', '換我在上面', { use: 'reaction', ap: 2, at: 'their_switch', limit: { scene: 1 }, needs: [{ kind: 'scene_init', max: 49 }], effect: { init: 20, take_switch: true } }),
  n('nt_hold', '再忍一下', { use: 'passive', load_cap: 8 }),
  n('nt_vibe', '開震動', { use: 'passive', part_bonus: [{ at: 'cyber', side: 'mine', their_load: '1d3' }, { at: 'cyber', use_fit: 3 }] }),
]
const bp = (id: string, over: Record<string, unknown>) => ({ id, kind: 'cyberware', name: id, desc: '一件義體。', brand: 'hz', grade: 1, legal: 'register', price: 900, require: [], optional: [], ...over })
const BLUEPRINTS = [
  bp('bp_arm', { name: '震動義臂', slot: 'arm', invasiveness: 'invasive', sink_cost: 3, grade: 2, scene_parts: { adds: ['arm_cy'], sensitivity: { arm_cy: 10, all: 1 } } }),
  bp('bp_ears', { name: '獸耳', slot: 'ear_throat', invasiveness: 'light', sink_cost: 2, grade: 1, needs_bridge: false, scene_parts: { adds: ['ear'] } }),
  bp('bp_eye', { name: '義眼', slot: 'eye', invasiveness: 'light', sink_cost: 1, grade: 1, needs_bridge: false }),
  bp('bp_skin', { name: '敏感皮膚', slot: 'torso', invasiveness: 'light', sink_cost: 1, grade: 1, needs_bridge: false, scene_parts: { sensitivity: { chest: 8 } } }),
]
const PACK: ContentPack = { id: 'ns_follow_test', content: { night_skill: SKILLS, position: POSITIONS, blueprint: BLUEPRINTS } } as unknown as ContentPack

const BRIDGE = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
/** 在家（條件 at_home 的替身；真的是 features/home 註冊的）：旗標 home。 */
const HOME: Feature = {
  id: 'ns_home_stub',
  install(k) {
    k.conditions.register<Condition>({ kind: 'at_home', owner: 'ns_home_stub', validate: () => [], test: (_c, { state }) => state.flags.home === true })
  },
}
interface Opts { pc?: ActorOverrides; flags?: Record<string, unknown>; location?: GameState['location']; home?: boolean; cyber?: boolean }
const knows = (...skills: string[]) => ({ scene: { skills } })
function game(o: Opts = {}) {
  const ann = makeActor({ id: 'npc_ann', name: '安', role: 'npc', ext: { bridge: { ...BRIDGE }, scene: { skills: [] } } })
  const patch: Partial<GameState> = { ...(o.flags ? { flags: o.flags } : {}), ...(o.location ? { location: o.location } : {}) } as Partial<GameState>
  return makeGame({
    features: [characterFeature, lewdFeature, sceneFeature, nightclassFeature, ...(o.home ? [HOME] : []), ...(o.cyber ? [cyberwareFeature] : [])],
    content: [PACK, { id: 'ns_tags', content: { tendency_tag: [{ id: 'tg_pain', name: 'pain', axis: 'costume' }] } } as unknown as ContentPack],
    pc: { ...o.pc, ext: { bridge: BRIDGE, ...(o.pc?.ext ?? {}) } },
    actors: [ann],
    ...(Object.keys(patch).length > 0 ? { patch } : {}),
  }).game
}
type Game = ReturnType<typeof game>
const ann = 'npc_ann'
const dice = { int: (a: number) => a }
const raw = (g: Game): SceneRaw => sceneRawOf(g.state)!
const play = (g: Game): Play => new Play(g.k, g.state, raw(g), dice)
const act = (g: Game, input: SceneInput) => g.commit(sceneAct(g.k, g.state, input, { dice }))
const begin = (g: Game, s: Record<string, unknown> = {}) => g.launch('scene', { with: [ann], nature: 'mutual', ...s }, { by: 'test' })
const start = (skills: string[], o: Opts = {}, s: Record<string, unknown> = {}): { g: Game; p: Play } => {
  const g = game({ ...o, pc: { ...o.pc, ext: { ...knows(...skills), ...(o.pc?.ext ?? {}) } } })
  begin(g, s)
  return { g, p: play(g) }
}
const lastBeat = (p: Play, tag: string) => [...p.beats].reverse().find((b) => b.tag === tag)

// ======================================================================
describe('2518 GNS-3 反應的開關：預設開，關掉的時機到了也不自動用', () => {
  it('預設開：座位沒有 react_off；時機到了自動用上（照舊）', () => {
    const { g, p } = start(['nt_hand', 'nt_breath'])
    expect(raw(g).seats.every((x) => x.react_off === undefined)).toBe(true)
    p.perform('pc', { kind: 'skill', id: 'nt_hand' })
    p.load.pc = p.loadMax.pc! - 1
    p.hurt('pc', 5, ann)
    expect(lastBeat(p, 'night.reaction')?.data).toMatchObject({ skill: 'nt_breath', at: 'load_cap' })
  })

  it('關掉：記在座位 react_off、不花行動點、不算行動；感載推到上限也不自動用；再開就拿掉欄位', () => {
    const { g } = start(['nt_hand', 'nt_breath'])
    const ap = raw(g).seats[0]!.ap
    const off: SceneInput = { kind: 'react_switch', id: 'nt_breath' }
    expect(play(g).blocks('pc', off)).toEqual([])
    act(g, off)
    expect(raw(g).seats[0]!.react_off).toEqual(['nt_breath'])
    expect(raw(g).seats[0]!.ap).toBe(ap)
    expect(raw(g).turn).toBe('pc')
    const p = play(g)
    p.perform('pc', { kind: 'skill', id: 'nt_hand' })
    const before = p.seat('pc').ap
    p.load.pc = p.loadMax.pc! - 1
    p.hurt('pc', 5, ann)
    expect(p.beats.some((b) => b.tag === 'night.reaction')).toBe(false)
    expect(p.seat('pc').ap).toBe(before)
    // 再開：欄位拿掉，時機到了又自動用
    const q = play(g)
    q.perform('pc', off)
    expect(q.seat('pc').react_off).toBeUndefined()
    expect(lastBeat(q, 'night.react_switch')?.data).toMatchObject({ id: 'nt_breath', on: true })
  })

  it('一個技能一個開關：關一個不影響另一個；行動點是 0 也開得了、不會把回合讓給對方', () => {
    const { g } = start(['nt_breath', 'nt_flip'])
    raw(g).seats[0]!.ap = 0
    act(g, { kind: 'react_switch', id: 'nt_flip' })
    expect(raw(g).seats[0]!.react_off).toEqual(['nt_flip'])
    expect(raw(g).turn).toBe('pc')
    expect(play(g).reactOff('pc', 'nt_breath')).toBe(false)
    expect(play(g).reactOff('pc', 'nt_flip')).toBe(true)
  })

  it('關掉「換我在上面」：對方切換體位照換，沒有反應', () => {
    const { g } = start(['nt_flip'])
    const p = play(g)
    p.s.pairs[ann]!.init = 65
    p.perform('pc', { kind: 'react_switch', id: 'nt_flip' })
    expect(p.reactOff('pc', 'nt_flip')).toBe(true)
    // 對方（安）換體位，主角的反應關著
    p.s.turn = ann
    p.seat(ann).ap = 5
    p.s.pairs[ann]!.init = 30
    p.perform(ann, { kind: 'switch', position: 'pos_lap' })
    expect(p.s.position).toBe('pos_lap')
    expect(p.beats.some((b) => b.tag === 'night.reaction')).toBe(false)
  })

  it('被擋下：沒學會、不是反應的技能、別人（NPC）、格式', () => {
    const { g } = start(['nt_hand', 'nt_breath'])
    const p = play(g)
    expect(p.blocks('pc', { kind: 'react_switch', id: 'nt_flip' })).toEqual(['你還沒有學會「換我在上面」。'])
    expect(p.blocks('pc', { kind: 'react_switch', id: 'nt_hand' })).toEqual(['這不是反應的技能。'])
    expect(p.blocks('pc', { kind: 'react_switch', id: 'nt_nothing' })).toEqual(['這不是反應的技能。'])
    p.s.turn = ann
    expect(p.blocks(ann, { kind: 'react_switch', id: 'nt_breath' })).toEqual(['現在沒有反應的開關可以用。'])
    expect(inputProblem({ kind: 'react_switch' })).toMatch(/反應的開關/)
    expect(inputProblem({ kind: 'react_switch', id: 'nt_breath' })).toBeNull()
    // 對反應技能「施展」照舊被擋（開關不是施展）
    expect(play(g).blocks('pc', { kind: 'skill', id: 'nt_breath' })[0]).toMatch(/是反應的技能：時機到了自己會用上/)
  })

  it('NPC 的反應照樣自動用上（沒有開關）', () => {
    const g = game({ pc: { ext: knows('nt_hand') } })
    g.k.content.get('night_skill', 'nt_breath')
    const a = makeActor({ id: 'npc_ann', name: '安', role: 'npc', ext: { bridge: { ...BRIDGE }, scene: { skills: ['nt_breath'] } } })
    const g2 = makeGame({ features: [characterFeature, lewdFeature, sceneFeature, nightclassFeature], content: [PACK], pc: { ext: { bridge: BRIDGE, ...knows('nt_hand') } }, actors: [a] }).game
    begin(g2)
    const p = play(g2)
    p.perform('pc', { kind: 'skill', id: 'nt_hand' })
    p.load[ann] = p.loadMax[ann]! - 1
    p.hurt(ann, 5, 'pc')
    expect(lastBeat(p, 'night.reaction')?.data).toMatchObject({ skill: 'nt_breath' })
  })
})

describe('2519 SceneOptions.reactions：每個學會的反應技能一項，on 是開著', () => {
  it('列出名字、時機、開關狀態與送出去的輸入；沒有反應技能沒有這個鍵；單人沒有', () => {
    const { g } = start(['nt_hand', 'nt_breath', 'nt_flip'])
    const o = sceneOptions(g.k, g.state)!
    expect(o.reactions).toEqual([
      { id: 'nt_breath', name: '讓我喘一下', on: true, at: 'load_cap', at_name: '感載要到上限時', blocks: [], input: { kind: 'react_switch', id: 'nt_breath' } },
      { id: 'nt_flip', name: '換我在上面', on: true, at: 'their_switch', at_name: '對方要換體位時', blocks: [], input: { kind: 'react_switch', id: 'nt_flip' } },
    ])
    act(g, { kind: 'react_switch', id: 'nt_breath' })
    expect(sceneOptions(g.k, g.state)!.reactions!.map((x) => [x.id, x.on])).toEqual([['nt_breath', false], ['nt_flip', true]])
    // 技能清單照舊不列反應
    expect(sceneOptions(g.k, g.state)!.actions.find((a) => a.id === 'skill')!.choices!.map((c) => c.id)).toEqual(['nt_hand'])
    const none = start(['nt_hand'])
    expect(sceneOptions(none.g.k, none.g.state)!.reactions).toBeUndefined()
    const solo = start(['nt_breath'], {}, { solo: true, with: undefined, nature: 'solo' })
    expect(sceneOptions(solo.g.k, solo.g.state)!.reactions).toBeUndefined()
  })
})

// ======================================================================
describe('2520 GNS-4 cyberware 的 scene.body 回答 tags：義體部位帶 cyber', () => {
  const withCyber = (...bps: Array<{ bp: string; slot: string }>) => {
    const g = game({ cyber: true, pc: { ext: { ...knows('nt_vibe', 'nt_cy') } } })
    g.state.actors.pc!.ext.cyber = { pieces: bps.map((b, i) => ({ uid: `u${i}`, bp: b.bp, slot: b.slot, sink: 1, at: 0, parts: {}, registered: true })) }
    return g
  }
  const answer = (g: Game, layer: 'meat' | 'net' = 'meat') => g.k.hooks.run('scene.body', { state: g.state, actor: 'pc', layer }).map((h) => h.result as { parts?: string[]; sensitivity?: Record<string, number>; tags?: Record<string, string[]> })

  it('加的部位與敏感度寫了的部位帶 cyber；all 不算；沒有部位的義體（義眼）沒有回答', () => {
    const g = withCyber({ bp: 'bp_arm', slot: 'arm_l' }, { bp: 'bp_skin', slot: 'torso' }, { bp: 'bp_eye', slot: 'eye_l' })
    const [a] = answer(g)
    expect(a!.parts).toEqual(['arm_cy'])
    expect(a!.tags).toEqual({ arm_cy: ['cyber'], chest: ['cyber'] })
    const eye = withCyber({ bp: 'bp_eye', slot: 'eye_l' })
    expect(answer(eye)).toEqual([])
  })

  it('內海不回答（用的是化身）；原本的 parts、sensitivity 不變', () => {
    const g = withCyber({ bp: 'bp_arm', slot: 'arm_l' })
    expect(answer(g, 'net')).toEqual([])
    const [a] = answer(g)
    expect(a!.sensitivity?.arm_cy).toBe(11)
  })

  it('場景裡看得到：義體部位的標籤是 cyber，開震動（被動）接在義體部位上的連接每回合多 1d3', () => {
    const g = withCyber({ bp: 'bp_arm', slot: 'arm_l' })
    begin(g)
    const p = play(g)
    expect(p.body.pc!.tags.arm_cy).toContain('cyber')
    expect(p.blocks('pc', { kind: 'skill', id: 'nt_cy' })).toEqual([])
    p.perform('pc', { kind: 'skill', id: 'nt_cy' })
    expect(p.s.links[0]!.mine).toBe('arm_cy')
    expect(p.s.links[0]!.bonus).toEqual(['1d3'])
  })
})

// ======================================================================
describe('2521 GNS-9 第二步：開場沒給 place_kind 時從地點推', () => {
  // 測試的預設地點是個街區：這一節每一條都自己給地點
  const where = (loc: GameState['location'], o: Opts = {}, s: Record<string, unknown> = {}) => {
    const g = game({ location: loc, ...o })
    begin(g, s)
    return raw(g).place_kind
  }
  it('站在街區或設施是公共場所；在自己的住處、沒有地點是私人（不寫欄位）', () => {
    expect(where({ district: 'd1', block: 'b1', facility: 'f1' })).toBe('public')
    expect(where({ district: 'd1', block: 'b1' })).toBe('public')
    expect(where({ district: 'd1' })).toBeUndefined()
    expect(where({})).toBeUndefined()
    // 在家：設施是自己的住處（at_home 成立）
    expect(where({ district: 'd1', block: 'b1', facility: 'home' }, { home: true, flags: { home: true } })).toBeUndefined()
    // 有裝 home 但人不在家
    expect(where({ district: 'd1', block: 'b1', facility: 'f1' }, { home: true, flags: { home: false } })).toBe('public')
  })

  it('開場有給的不推（給 private 在街上也是私人；給 outside 照給）', () => {
    expect(where({ block: 'b1', facility: 'f1' }, {}, { place_kind: 'private' })).toBe('private')
    expect(where({ block: 'b1' }, {}, { place_kind: 'outside' })).toBe('outside')
  })

  it('內海的場景不看現實的地點', () => {
    const g = game({ location: { block: 'b1' } })
    expect(inferPlaceKind(g.k, g.state, 'net')).toBeUndefined()
    expect(inferPlaceKind(g.k, g.state, 'meat')).toBe('public')
  })

  it('推出來的公共場所讓 scene_place 與體位的 requires 成立：靠牆換得過去；在家換不過去', () => {
    const { g } = start(['nt_hand'], { location: { block: 'b1', facility: 'f1' } })
    expect(play(g).blocks('pc', { kind: 'switch', position: 'pos_wall' })).toEqual([])
    const home = start(['nt_hand'], { location: { block: 'b1', facility: 'home' }, home: true, flags: { home: true } })
    expect(play(home.g).blocks('pc', { kind: 'switch', position: 'pos_wall' }).join('')).toMatch(/只在場所外或公共場所/)
  })

  it('私人不寫欄位：沒有地點的場景存檔形狀和之前一樣', () => {
    const { g } = start(['nt_hand'], { location: {} })
    expect('place_kind' in raw(g)).toBe(false)
    expect(sceneView(g.k, g.state)).not.toBeNull()
  })
})
