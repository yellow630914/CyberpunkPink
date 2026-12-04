// 驗收測試：dev/work/M4-core-scene-ai.md（cpp-architect 角色）。規格：AI_TASKS 3.5～3.8 節、4.2 節；PROMPTS 5.5、5.6、7.2 節；LEWD_SYSTEM 3.1 節（略過時的指令）；
// dev/adr/0019 第十三節與 M4-scene-close 的補記（Closing 的格式）；dev/invariants.md 第 33、35 條與新加的一條。
// 內容一律用測試自帶的最小假資料：兩個兩人體位、一個三人體位、幾個標籤（兩條軸）、四個假對象（安、波、西、迪）；AI 用假的服務商。
//
// 數字的約定：主角敏感度 50、馴化 10；結算只看 stop 或略過那一步；契合直接設在 raw(g).pairs[…].fit（70 是合拍）；
// 「closing」是設定 sceneAi 的預設（只跑進場與收尾）、「full」是每回合也跑 scene_turn 與 scene_talk。

import { describe, expect, it } from 'vitest'
import type { AiRequest, ContentPack, Feature, Kernel, Report } from '../../src'
import type { SceneAdversary as SceneAdversaryName } from '../../src'
import { ADULT_SOURCE_KEY, FakeProvider, SCENE_ADVERSARIES, SCENE_ADVERSARY_TASK, DEFAULT_AI_SETTINGS, inputOf, sanitizeAiSettings, sceneAdversary, sceneAiOf, sceneScript, sectionOf } from '../../src'
import { characterFeature } from '../../src/features/character'
import { lewdFeature } from '../../src/features/lewd'
import type { SceneRaw, SceneSetup } from '../../src/features/scene'
import { briefOf, legalMoves, npcOrder, playOf } from '../../src/shell/ai/sceneBrief'
import { ONCE_IDS, TURN_KINDS, moveShape } from '../../src/shell/ai/sceneTasks'
import { nightclassFeature } from '../../src/features/nightclass'
import { sceneAct, sceneFeature, sceneNext, sceneRawOf } from '../../src/features/scene'
import type { ActorOverrides } from '../../src/testkit'
import { METER_CONTENT, makeActor, makeGame, meterFeature, testMeter } from '../../src/testkit'

// ---- 假內容 ----

const abc = [{ id: 'a', upper: true }, { id: 'b', upper: false }, { id: 'c', upper: true }]
const POSITIONS = [
  {
    id: 'pos_face', name: '面對面', people: 2, roles: [{ id: 'a', upper: true }, { id: 'b', upper: false }], mult: { a: 1, b: 1.5 }, initiative_drift: 3, tags: [], unlocked_by: null,
    links: [{ from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'hand_r'], to: ['b', 'chest'] }, { from: ['a', 'hand_l'], to: ['b', 'back'] }],
  },
  {
    id: 'pos_tri', name: '夾在中間', people: 3, roles: abc, mult: { a: 1, b: 1.5, c: 1 }, initiative_drift: 3, tags: [], unlocked_by: null,
    links: [
      { from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'hand_r'], to: ['b', 'chest'] }, { from: ['a', 'hand_r'], to: ['c', 'chest'] }, { from: ['a', 'mouth'], to: ['c', 'mouth'] },
      { from: ['c', 'hand_l'], to: ['b', 'back'] }, { from: ['c', 'front'], to: ['b', 'front'] }, { from: ['b', 'hand_r'], to: ['c', 'front'] }, { from: ['b', 'hand_l'], to: ['a', 'front'] },
    ],
  },
]
const skill = (id: string, name: string, tag: string | null, scene: Record<string, unknown>) => ({ id, name, ...(tag ? { tag } : {}), scene })
const PACK: ContentPack = {
  id: 'scene_ai_test',
  content: {
    night_skill: [
      skill('nt_a', '搭手', null, { ap: 1, my_part: ['hand_l', 'hand_r'], their_part: ['chest', 'back'], on_use: { fit: 1 }, link: {} }),
      skill('nt_b', '貼近', null, { ap: 1, my_part: ['mouth'], their_part: ['mouth'], on_use: { fit: 1 }, link: {} }),
      skill('nt_hit', '用力一按', null, { ap: 1, my_part: ['hand_r'], their_part: ['chest'], on_use: { their_load: '1d6' }, link: {} }),
      skill('nt_off', '禁忌的招式', 'tg_off', { ap: 1, my_part: ['hand_l'], their_part: ['chest'], on_use: { fit: 1 }, link: {} }),
      skill('nt_reach', '伸手過去', null, { ap: 1, my_part: ['hand_r'], their_part: ['front'], on_use: { their_load: '2d6', fit: 3 }, link: { their_load: '1d6' } }),
    ],
    position: POSITIONS,
    item: [],
    tendency_tag: [
      { id: 'tg_a', name: '支配', axis: 'relation' }, { id: 'tg_c', name: '主導', axis: 'relation' },
      { id: 'tg_s', name: '親吻', axis: 'sense' }, { id: 'tg_off', name: '被關掉的題材', axis: 'body' },
    ],
  },
}
const AFFINITY = testMeter({ kind: 'affinity', owner: 'test', name: '親密度', min: -100, max: 100, keyed: 'npc' })
const bridge = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
const TENDENCY = { axes: { relation: 0, sense: 0, body: 0, costume: 0 }, points: { relation: 0, sense: 0, body: 0, costume: 0 }, tags: {} }
const PEOPLE: Record<string, { name: string; skills: string[] }> = {
  npc_ann: { name: '安', skills: ['nt_reach', 'nt_b', 'nt_off'] }, npc_bo: { name: '波', skills: [] }, npc_cy: { name: '西', skills: [] }, npc_di: { name: '迪', skills: [] },
}

/** 可能進成人場景的行動（誘惑；資料裡的 flirt 還沒有註冊成可以做的行動，這裡自己註冊一個同名的）：DC 很低，加上情境修正，擲出自然 1 以外都是成功。 */
const flirtFeature: Feature = {
  id: 'test_flirt',
  install: (k: Kernel) => {
    k.actions.register({ id: 'flirt', owner: 'test_flirt', name: '誘惑', attr: 'charm', dc: 'easy', minutes: 30, maxMinutes: 60, reportKind: 'social' })
  },
}
const FLIRT = { kind: 'flirt', target: 'npc_ann', situation: [{ label: '測試的加成', value: 30, source: 'situation' }] }

type G = ReturnType<typeof makeGame>['game']
interface Opts {
  /** 假的服務商（沒給就是 AI 關著） */
  fake?: FakeProvider
  ai?: Record<string, unknown>
  contentOff?: string[]
  pc?: ActorOverrides
  seed?: number
  extra?: Feature[]
  /** 多放的內容包（夜課共鳴等） */
  more?: ContentPack[]
  /** 安的 ext 多寫的東西（傾向軸等級決定夜課的階數） */
  ann?: ActorOverrides
  /** 場景規則表（scene_rule/default）要蓋的欄位 */
  sceneRule?: Record<string, unknown>
}

function game(o: Opts = {}): G {
  const npcs = Object.entries(PEOPLE).map(([id, d]) => makeActor({ id, name: d.name, role: 'npc', gender: 'female', ...(id === 'npc_ann' ? (o.ann ?? {}) : {}), ext: { bridge, scene: { skills: d.skills, positions: [] }, ...(id === 'npc_ann' ? (o.ann?.ext ?? {}) : {}) } }))
  return makeGame({
    seed: o.seed,
    features: [characterFeature, lewdFeature, meterFeature(AFFINITY), sceneFeature, flirtFeature, ...(o.extra ?? [])],
    content: [PACK, METER_CONTENT, ...(o.more ?? []), ...(o.sceneRule ? [{ id: 'scene_rule_over', content: { scene_rule: [{ id: 'default', ...o.sceneRule }] } } as ContentPack] : [])],
    pc: { ...o.pc, ext: { bridge, scene: { skills: ['nt_a', 'nt_b', 'nt_hit', 'nt_reach'], positions: [] }, tendency: TENDENCY, ...(o.pc?.ext ?? {}) } },
    actors: npcs,
    ...(o.fake ? { fake: o.fake, ai: { ai: 1, ...(o.ai ?? {}) } } : { ai: o.ai ?? { ai: 0 } }),
    patch: o.contentOff ? ({ rules: { contentOff: o.contentOff } } as never) : undefined,
  }).game
}

const raw = (g: G): SceneRaw => sceneRawOf(g.state)!
const pcOf = (g: G) => g.state.actors.pc!
/** 一對一用精簡版（部位由引擎挑）；三人的一圈要完整版（玩家自己選部位）。 */
const mutual = (o: Record<string, unknown> = {}): SceneSetup => ({ with: ['npc_ann'], nature: 'mutual', mode: 'simple', tags: ['tg_a'], ...o }) as SceneSetup
const group = (o: Record<string, unknown> = {}): SceneSetup => ({ with: ['npc_ann', 'npc_bo'], nature: 'mutual', mode: 'full', ...o }) as SceneSetup
const SKILL_A = { kind: 'skill', id: 'nt_a' } as const
/** 完整版的行動要自己選部位。 */
const TALK_BO = { kind: 'talk', target: 'npc_bo', text: '我喜歡你這樣。', pick: { my_part: 'mouth', their_part: 'mouth' } } as const

/** 每個任務的請求（照順序）。 */
const by = (fake: FakeProvider, task: string): AiRequest[] => fake.requestsFor(task)
/** 一個請求的全部文字（system 與每一則訊息）：掃內容篩選與指令用。 */
const textOf = (r: AiRequest): string => `${r.system}\n${r.messages.map((m) => m.content).join('\n')}`
async function partnerTurn(g: G, max = 40): Promise<number> {
  let n = 0
  while (sceneRawOf(g.state) && raw(g).turn !== raw(g).pc && n < max) { const r = await g.sceneStep(); n++ }
  return n
}
import { writeFileSync } from 'node:fs'
import { PROMPT_DEFAULTS } from '../../data/prompts'
it('dump scene', async () => {
  const fake = new FakeProvider()
  const g = game({ fake, ai: { sceneAi: 'full' } })
  const r = await g.sceneBegin({ action: FLIRT, scene: { nature: 'mutual', goal: 'please' } })
  console.log(r.status, r.reason)
  raw(g).pairs.npc_ann!.fit = 70
  await g.sceneStep({ kind: 'skill', id: 'nt_a', target: 'npc_ann' })
  await g.sceneStep({ kind: 'talk', target: 'npc_ann', text: '我喜歡你這樣。' } as never)
  await g.sceneStep({ kind: 'end_turn' })
  await partnerTurn(g)
  const f = await g.sceneFinish()
  console.log(f.status, f.reason)
  const out: any = {}
  for (const x of g.prompts.recent()) { (out[x.task] ??= []).push({ step: x.step, adult: x.adult, input: x.input }) }
  writeFileSync('/tmp/claude-0/-home-user-CyberpunkPink/59ded358-0440-5225-ba4d-18b6cdad343b/scratchpad/dump2.json', JSON.stringify(out, null, 1))
  console.log(Object.keys(out), Object.fromEntries(Object.entries(out).map(([k,v]:any)=>[k,v.length])))
})
