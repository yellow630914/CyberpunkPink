// 待修 0al（dev/work/0al.md）：成人場景收尾的 reward、relate 在主角有說話（0ae）、走成人路由時，模型來源借 aftercare 的（和 sex_record、sink、tendency 同一個）。
// 理由（總指揮定）：玩家說的話可能是成人內容，這兩個任務自己的來源（預設是便宜的小模型）可能不收。沒說話時走一般路由，不看成人來源。
// 不變式 2797。內容一律用測試自帶的最小假資料（照 tests/shell/0ae-closing-said.test.ts 縮小）；AI 用假的服務商，一般與成人各一個，看請求落在哪一個。

import { describe, expect, it } from 'vitest'
import type { ContentPack, ProviderSource } from '../../src'
import { ADULT_SOURCE_KEY, FakeProvider, ProviderHub, sanitizeAiSettings } from '../../src'
import { characterFeature } from '../../src/features/character'
import { lewdFeature } from '../../src/features/lewd'
import type { SceneRaw, SceneSetup } from '../../src/features/scene'
import { sceneRawOf, sceneFeature } from '../../src/features/scene'
import { METER_CONTENT, makeActor, makeGame, meterFeature, testMeter } from '../../src/testkit'

const PACK: ContentPack = {
  id: 'fix_0al_src',
  content: {
    night_skill: [{ id: 'nt_a', name: '搭手', scene: { ap: 1, my_part: ['hand_l', 'hand_r'], their_part: ['chest', 'back'], on_use: { fit: 1 }, link: {} } }],
    position: [{
      id: 'pos_face', name: '面對面', people: 2, roles: [{ id: 'a', upper: true }, { id: 'b', upper: false }], mult: { a: 1, b: 1.5 }, initiative_drift: 3, tags: [], unlocked_by: null,
      links: [{ from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'hand_r'], to: ['b', 'chest'] }],
    }],
    item: [],
    tendency_tag: [{ id: 'tg_a', name: '支配', axis: 'relation' }],
  },
}
const AFFINITY = testMeter({ kind: 'affinity', owner: 'test', name: '親密度', min: -100, max: 100, keyed: 'npc' })
const bridge = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
const TENDENCY = { axes: { relation: 0, sense: 0, body: 0, costume: 0 }, points: { relation: 0, sense: 0, body: 0, costume: 0 }, tags: {} }

type G = ReturnType<typeof makeGame>['game']

const SRC = (name: string, provider: ProviderSource['provider']): ProviderSource => ({ name, provider, model: `m-${name}`, apiKey: 'k' })

/** 一般的來源（主力）與成人的來源（成人收尾）各接一個假的服務商；reward、relate 自己的來源指到主力，成人來源只設 aftercare。 */
function rig(): { g: G; general: FakeProvider; adult: FakeProvider } {
  const general = new FakeProvider()
  const adult = new FakeProvider()
  const ann = makeActor({ id: 'npc_ann', name: '安', role: 'npc', gender: 'female', ext: { bridge, scene: { skills: ['nt_a'], positions: [] } } })
  const g = makeGame({
    features: [characterFeature, lewdFeature, meterFeature(AFFINITY), sceneFeature],
    content: [PACK, METER_CONTENT],
    pc: { ext: { bridge, scene: { skills: ['nt_a'], positions: [] }, tendency: TENDENCY } },
    actors: [ann],
    fake: general, ai: { ai: 1, src: { reward: '主力', relate: '主力' }, adult: { aftercare: '成人收尾' } },
  }).game
  g.hub.sources = { 主力: SRC('主力', 'anthropic'), 成人收尾: SRC('成人收尾', 'openai') }
  g.hub.factories.anthropic = () => general
  g.hub.factories.openai = () => adult
  return { g, general, adult }
}

const raw = (g: G): SceneRaw => sceneRawOf(g.state)!
const trade = (): SceneSetup => ({ with: ['npc_ann'], nature: 'trade', role: 'worker', mode: 'simple', tags: ['tg_a'] }) as SceneSetup

async function step(g: G, input?: Parameters<G['sceneStep']>[0]): Promise<void> {
  const r = await g.sceneStep(input)
  expect(r.status, r.reason).toBe('applied')
}
async function say(g: G, text: string): Promise<void> {
  await step(g, { kind: 'talk', target: 'npc_ann', text })
  if (sceneRawOf(g.state) && raw(g).turn === raw(g).pc) await step(g, { kind: 'end_turn' })
  for (let i = 0; i < 40 && sceneRawOf(g.state) && raw(g).turn !== raw(g).pc; i++) await step(g)
}
async function play(g: G, lines: string[]): Promise<void> {
  expect((await g.sceneBegin(trade())).status).toBe('applied')
  for (const l of lines) await say(g, l)
  const done = await g.sceneFinish()
  expect(done.status, done.reason).toBe('applied')
  await g.textIdle()
}

describe('不變式 2797：reward、relate 在成人路由時借 aftercare 的模型來源', () => {
  it('對照表：收尾的五個任務都對到 aftercare', () => {
    for (const t of ['reward', 'relate', 'sex_record', 'sink', 'tendency']) expect(ADULT_SOURCE_KEY[t], t).toBe('aftercare')
  })

  it('ProviderHub：成人路由看 aftercare；一般路由與沒設成人來源時照自己的來源', () => {
    const general = new FakeProvider()
    const adult = new FakeProvider()
    const hub = new ProviderHub({ 主力: SRC('主力', 'anthropic'), 成人收尾: SRC('成人收尾', 'openai') }, null)
    hub.factories.anthropic = () => general
    hub.factories.openai = () => adult
    const set = sanitizeAiSettings({ ai: 1, src: { reward: '主力', relate: '主力' }, adult: { aftercare: '成人收尾' } })
    for (const t of ['reward', 'relate']) {
      expect(hub.sourceNameFor(set, t, { adult: true }), t).toBe('成人收尾')
      expect(hub.resolve(set, t, { adult: true }), t).toBe(adult)
      expect(hub.sourceNameFor(set, t), t).toBe('主力')
      expect(hub.resolve(set, t), t).toBe(general)
    }
    // aftercare 沒設：成人路由退回自己的來源（預設和一般的相同）
    const none = sanitizeAiSettings({ ai: 1, src: { reward: '主力' } })
    expect(hub.sourceNameFor(none, 'reward', { adult: true })).toBe('主力')
  })

  it('整條鏈：主角說了話，reward、relate 的請求落在成人來源（和 sex_record、sink、tendency 一起）；一般來源收不到收尾的這五個', async () => {
    const { g, general, adult } = rig()
    await play(g, ['價錢照說好的，一分都不能少。'])
    for (const t of ['reward', 'relate', 'sex_record', 'sink', 'tendency']) {
      expect(adult.requestsFor(t), t).toHaveLength(1)
      expect(adult.requestsFor(t)[0]!.adult, t).toBe(true)
      expect(general.requestsFor(t), t).toHaveLength(0)
    }
  })

  it('整條鏈：主角一句都沒說，reward、relate 走一般路由，落在自己的來源；其餘三個照舊落在成人來源', async () => {
    const { g, general, adult } = rig()
    await play(g, [])
    for (const t of ['reward', 'relate']) {
      expect(general.requestsFor(t), t).toHaveLength(1)
      expect(general.requestsFor(t)[0]!.adult, t).not.toBe(true)
      expect(adult.requestsFor(t), t).toHaveLength(0)
    }
    for (const t of ['sex_record', 'sink', 'tendency']) {
      expect(adult.requestsFor(t), t).toHaveLength(1)
      expect(general.requestsFor(t), t).toHaveLength(0)
    }
  })
})
