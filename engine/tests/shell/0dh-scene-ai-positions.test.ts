// 0dh（dev/work/0dh-scene-ai-positions.md；0cp 的外殼那一半；使用者 2026-12-10 裁決：體位只在玩家主動換時看會不會）。不變式 2904。
// 給 AI 的體位候選改用功能的 switchablePositions：
// 1. 合法行動（sceneBrief.ts 的 legalMoves）的切換體位：NPC 是這個人數的全部體位（他沒學過的也在），主角（isPc）仍只有他學過的。
// 2. scene_turn 的輸入（sceneChains.ts 的 turnInputOf）的 actor.positions：同上（NPC 是這個人數的全部）。
// 3. 內容篩選關掉的體位兩邊都不出現（那是玩家自己的設定，不是「會不會」）。
// 4. 提示詞（預設資料 0.3.13）scene_turn 的規則寫「可以換的體位」，不再寫「會的體位」。
// 內容用測試自帶的最小假資料：三人體位全部要靠技能開放、NPC 一個都沒學過；兩人體位一個基本、一個要開放。所有角色都是成年人。

import { describe, expect, it } from 'vitest'
import type { AiRequest, ContentEntry, ContentPack } from '../../src'
import { FakeProvider, inputOf, sectionOf } from '../../src'
import { PROMPT_DEFAULTS, PROMPT_SAMPLES } from '../../data/prompts'
import { characterFeature } from '../../src/features/character'
import { lewdFeature } from '../../src/features/lewd'
import type { SceneInput, SceneRaw, SceneSetup } from '../../src/features/scene'
import { knownPositions, sceneAct, sceneFeature, sceneRawOf } from '../../src/features/scene'
import { legalMoves, playOf, turnPlayOf } from '../../src/shell/ai/sceneBrief'
import { METER_CONTENT, makeActor, makeGame, meterFeature, testMeter } from '../../src/testkit'

const pos = (o: Record<string, unknown>): ContentEntry => ({ mult: {}, tags: [], links: [], initiative_drift: 3, ...o } as unknown as ContentEntry)
const abc = [{ id: 'a', upper: true }, { id: 'b', upper: false }, { id: 'c', upper: true }]
const tri = (id: string, name: string, unlocked_by: string, tags: string[] = []) => pos({
  id, name, people: 3, roles: abc, mult: { a: 1, b: 1.5, c: 1 }, unlocked_by, tags,
  links: [{ from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'mouth'], to: ['c', 'mouth'] }, { from: ['c', 'hand_l'], to: ['b', 'back'] }],
})
const POSITIONS = [
  pos({
    id: 'pos_face', name: '面對面', people: 2, roles: [{ id: 'a', upper: true }, { id: 'b', upper: false }], mult: { a: 1, b: 1.5 }, unlocked_by: null,
    links: [{ from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'hand_r'], to: ['b', 'chest'] }],
  }),
  pos({
    id: 'pos_side', name: '側躺', people: 2, roles: [{ id: 'a', upper: true }, { id: 'b', upper: false }], mult: { a: 1.2, b: 1.2 }, unlocked_by: 'nt_side',
    links: [{ from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'mouth'], to: ['b', 'back'] }],
  }),
  // 三人的全部要靠技能開放；第三個帶一個可以被內容篩選關掉的標籤
  tri('pos_tri', '夾在中間', 'nt_tri'),
  tri('pos_tri2', '三人並坐', 'nt_tri2'),
  tri('pos_tri3', '三人交疊', 'nt_tri3', ['tg_off']),
]
const PACK: ContentPack = {
  id: 'scene_ai_positions',
  content: {
    night_skill: [
      { id: 'nt_a', name: '搭手', scene: { ap: 1, my_part: ['hand_l', 'hand_r'], their_part: ['chest', 'back'], on_use: { fit: 1 }, link: {} } },
      ...['nt_side', 'nt_tri', 'nt_tri2', 'nt_tri3'].map((id) => ({ id, name: id, branch: 'common', tier: 2, tag: '共通' })), // 開放體位的技能（NPC 都沒學過）
    ],
    position: POSITIONS,
    item: [],
    tendency_tag: [{ id: 'tg_a', name: '支配', axis: 'relation' }, { id: 'tg_off', name: '被關掉的題材', axis: 'body' }],
  },
}
const AFFINITY = testMeter({ kind: 'affinity', owner: 'test', name: '親密度', min: -100, max: 100, keyed: 'npc' })
const bridge = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
const PEOPLE: Record<string, string> = { npc_ann: '安', npc_bo: '波' }

type G = ReturnType<typeof makeGame>['game']
interface Opts {
  /** 主角學過的體位（NPC 一律什麼體位都沒學） */
  pcPositions?: string[]
  contentOff?: string[]
  fake?: FakeProvider
}

function game(o: Opts = {}): G {
  const npcs = Object.entries(PEOPLE).map(([id, name]) => makeActor({ id, name, role: 'npc', gender: 'female', ext: { bridge, scene: { skills: [], positions: [] } } }))
  return makeGame({
    features: [characterFeature, lewdFeature, meterFeature(AFFINITY), sceneFeature],
    content: [PACK, METER_CONTENT],
    pc: { ext: { bridge, scene: { skills: ['nt_a'], positions: o.pcPositions ?? [] } } },
    actors: npcs,
    ...(o.fake ? { fake: o.fake, ai: { ai: 1, sceneAi: 'full' } } : { ai: { ai: 0 } }),
    patch: o.contentOff ? ({ rules: { contentOff: o.contentOff } } as never) : undefined,
  }).game
}

const raw = (g: G): SceneRaw => sceneRawOf(g.state)!
const group = (): SceneSetup => ({ with: ['npc_ann', 'npc_bo'], nature: 'mutual', mode: 'full' }) as SceneSetup
const pair = (): SceneSetup => ({ with: ['npc_ann'], nature: 'mutual', mode: 'simple', tags: ['tg_a'] }) as SceneSetup
const switches = (moves: Array<SceneInput & { ap: number }>): string[] => moves.filter((m) => m.kind === 'switch').map((m) => (m as { position: string }).position)
const legalOf = (r: AiRequest): Array<SceneInput & { ap: number }> => JSON.parse(sectionOf(r, 'legal')!) as Array<SceneInput & { ap: number }>
const ids = (xs: Array<{ id: string }>): string[] => xs.map((x) => x.id)

/** 三人一圈（完整版），開成主角學過的 pos_tri；安的主動權 30（換不換體位由安決定，A1 的情況：NPC 沒學過任何三人體位）。 */
function annDecides(o: Opts = {}): G {
  const g = game({ pcPositions: ['pos_tri', 'pos_tri2'], ...o })
  g.launch('scene', group(), { by: 'test' })
  expect(raw(g).position).toBe('pos_tri')
  raw(g).pairs.npc_ann!.init = 30
  raw(g).pairs.npc_bo!.init = 60
  return g
}

describe('2904：給 AI 的合法行動，NPC 的切換體位候選是這個人數的全部（0dh；sceneBrief.ts legalMoves）', () => {
  it('三人一圈：NPC 沒學過任何三人體位，合法行動仍列出這個人數其餘的體位（玩家也沒學過的 pos_tri3 也在）', () => {
    const g = annDecides()
    expect(knownPositions(g.k, g.state, 'npc_ann', 3)).toEqual([])
    const at = turnPlayOf(g.k, g.state, raw(g), { moves: {} }, 0)!
    expect(at.who).toBe('npc_ann')
    expect(switches(legalMoves(at.p, 'npc_ann'))).toEqual(['pos_tri2', 'pos_tri3'])
    // 每一個都問過功能的 blocks：花費照規則、有名字
    const sw = legalMoves(at.p, 'npc_ann').filter((m) => m.kind === 'switch')
    expect(sw.map((m) => m.name)).toEqual(['三人並坐', '三人交疊'])
    expect(sw.every((m) => m.ap > 0)).toBe(true)
  })

  it('沒有主動權的 NPC 照舊沒有切換體位（主動權由 blocks 擋，不是候選清單）', () => {
    const g = annDecides()
    const at = turnPlayOf(g.k, g.state, raw(g), { moves: {} }, 1)!
    expect(at.who).toBe('npc_bo')
    expect(switches(legalMoves(at.p, 'npc_bo'))).toEqual([])
  })

  it('主角（isPc）仍只列他學過的：學了 pos_tri、pos_tri2，就只有 pos_tri2（現在是 pos_tri），沒有 pos_tri3', () => {
    const g = game({ pcPositions: ['pos_tri', 'pos_tri2'] })
    g.launch('scene', group(), { by: 'test' })
    raw(g).pairs.npc_ann!.init = 60
    raw(g).pairs.npc_bo!.init = 60
    const p = playOf(g.k, g.state, raw(g))
    expect(p.s.turn).toBe('pc')
    expect(switches(legalMoves(p, 'pc'))).toEqual(['pos_tri2'])
  })

  it('一對一：NPC 有主動權時候選有他沒學過的 pos_side；主角沒學過 pos_side，主角的合法行動沒有它', () => {
    const g = game()
    g.launch('scene', pair(), { by: 'test' })
    expect(raw(g).position).toBe('pos_face')
    // 主角自己有主動權時：只學了基本的，換不到 pos_side
    raw(g).pairs.npc_ann!.init = 70
    expect(switches(legalMoves(playOf(g.k, g.state, raw(g)), 'pc'))).toEqual([])
    // 輪到安、主動權在安手上
    raw(g).pairs.npc_ann!.init = 30
    g.commit(sceneAct(g.k, g.state, { kind: 'end_turn' }, {}))
    const at = turnPlayOf(g.k, g.state, raw(g), { moves: {} }, 0)!
    expect(at.who).toBe('npc_ann')
    expect(knownPositions(g.k, g.state, 'npc_ann', 2).map((x) => x.id)).toEqual(['pos_face'])
    expect(switches(legalMoves(at.p, 'npc_ann'))).toEqual(['pos_side'])
  })

  it('內容篩選關掉的體位不在 NPC 的候選裡（玩家自己的設定，不是「會不會」）', () => {
    const g = annDecides({ contentOff: ['tg_off'] })
    const at = turnPlayOf(g.k, g.state, raw(g), { moves: {} }, 0)!
    expect(switches(legalMoves(at.p, 'npc_ann'))).toEqual(['pos_tri2'])
  })
})

describe('2904：scene_turn 的輸入，actor.positions 是可以換的體位（0dh；sceneChains.ts turnInputOf）', () => {
  const quiet = (n: number) => Array.from({ length: n }, () => ({ json: { moves: [], line: '她看著你。' } }))

  async function firstRound(o: Opts = {}, turns: Array<{ json: unknown }> = quiet(2)): Promise<{ g: G; fake: FakeProvider }> {
    const fake = new FakeProvider({ byTask: { scene_turn: turns } })
    const g = annDecides({ ...o, fake })
    expect((await g.sceneStep({ kind: 'end_turn' })).status).toBe('applied')
    const r = await g.sceneStep()
    expect(r.status, r.reason).toBe('applied')
    return { g, fake }
  }

  it('NPC 的 actor.positions 是這個人數的全部（他沒學過的都在）；有主動權的那一位 <legal> 有切換到他沒學過的體位', async () => {
    const { fake } = await firstRound()
    const reqs = fake.requestsFor('scene_turn')
    expect(reqs.length).toBeGreaterThanOrEqual(2)
    const ann = inputOf<Record<string, any>>(reqs[0]!)
    expect(ann.actor.id).toBe('npc_ann')
    expect(ids(ann.actor.positions)).toEqual(['pos_tri', 'pos_tri2', 'pos_tri3'])
    expect(switches(legalOf(reqs[0]!))).toEqual(['pos_tri2', 'pos_tri3'])
    // 沒有主動權的波：候選照樣是全部（清單是「可以換的」，主動權由 <legal> 管）
    const bo = inputOf<Record<string, any>>(reqs[1]!)
    expect(bo.actor.id).toBe('npc_bo')
    expect(ids(bo.actor.positions)).toEqual(['pos_tri', 'pos_tri2', 'pos_tri3'])
  })

  it('內容篩選關掉的體位不在 actor.positions 與 <legal> 裡', async () => {
    const { fake } = await firstRound({ contentOff: ['tg_off'] })
    const ann = inputOf<Record<string, any>>(fake.requestsFor('scene_turn')[0]!)
    expect(ids(ann.actor.positions)).toEqual(['pos_tri', 'pos_tri2'])
    expect(switches(legalOf(fake.requestsFor('scene_turn')[0]!))).toEqual(['pos_tri2'])
  })

  it('AI 照 <legal> 選了 NPC 與主角都沒學過的體位：功能收下、體位換了，沒有被丟掉', async () => {
    const turns = [{ json: { moves: [{ kind: 'switch', position: 'pos_tri3' }], line: '安把你們兩個拉近。' } }, ...quiet(1)]
    const { g, fake } = await firstRound({}, turns)
    expect(fake.requestsFor('scene_turn')[0] && inputOf<Record<string, any>>(fake.requestsFor('scene_turn')[0]!).actor.id).toBe('npc_ann')
    const last = g.state.reports[g.state.reports.length - 1]!
    expect(last.timeline.filter((b) => b.tag === 'scene.dropped')).toHaveLength(0)
    expect(raw(g).position).toBe('pos_tri3')
  })
})

describe('2904：提示詞 0.3.13 的 scene_turn 規則寫「可以換的體位」', () => {
  it('預設資料：scene_turn 的 execution 有「可以換的體位」、沒有「會的體位」；組出來的 system 也是', () => {
    const [maj, min, pat] = PROMPT_DEFAULTS.version.split('.').map(Number) as [number, number, number]
    expect(maj * 1e6 + min * 1e3 + pat).toBeGreaterThanOrEqual(3013)
    const task = (PROMPT_DEFAULTS.tasks as Array<Record<string, any>>).find((t) => t.task === 'scene_turn')!
    const execution = (task.sections.execution as string[]).join('\n')
    expect(execution).toContain('可以換的體位')
    expect(execution).not.toContain('會的體位')
    const { game: g } = makeGame({ fake: new FakeProvider(), promptDefaults: PROMPT_DEFAULTS })
    const sample = (PROMPT_SAMPLES.scene_turn as Array<Record<string, any>>)[0]!
    const system = g.prompts.preview('scene_turn', structuredClone(sample.input), { adult: true }).request.system
    expect(system).toContain('可以換的體位')
    expect(system).not.toContain('會的體位')
  })
})
