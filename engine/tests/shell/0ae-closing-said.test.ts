// 待修 0ae（cpp-architect；dev/work/0ae-0af.md；dev/adr/0084；不變式 2788～2790）：成人場景收尾的五個結果任務（reward、relate、sex_record、sink、tendency）
// 拿得到主角整場說過的話（玩家寫的原文）。輸入多一個 said（和 scene.end 報告的 input 同一份：功能的 sceneSaid，超過 15 句留頭 5 尾 10；dev/adr/0079），
// 請求多一段 <said>（有說話才有）；reward、relate 有 said 時走成人路由（PROMPTS 7.2 節：一般路由不收成人場景的原文）；reward 的依據可以是 player（照抄 <said> 的一段字）。
// 內容一律用測試自帶的最小假資料（照 tests/features/FIX-scene-said.test.ts 縮小）；AI 用假的服務商。describe 的標題以「不變式 <號碼>」開頭。

import { describe, expect, it } from 'vitest'
import type { AiRequest, ContentPack, Report } from '../../src'
import { FakeProvider, inputOf, sectionOf } from '../../src'
import { characterFeature } from '../../src/features/character'
import { lewdFeature } from '../../src/features/lewd'
import type { SceneRaw, SceneSetup } from '../../src/features/scene'
import { SAID_KEEP, sceneRawOf, sceneFeature, sceneSaid } from '../../src/features/scene'
import { CLOSING_TASK_IDS, SAID_RULE } from '../../src/shell/ai/sceneTasks'
import { METER_CONTENT, makeActor, makeGame, meterFeature, testMeter } from '../../src/testkit'

const PACK: ContentPack = {
  id: 'fix_0ae',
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

function game(fake: FakeProvider): G {
  const ann = makeActor({ id: 'npc_ann', name: '安', role: 'npc', gender: 'female', ext: { bridge, scene: { skills: ['nt_a'], positions: [] } } })
  return makeGame({
    features: [characterFeature, lewdFeature, meterFeature(AFFINITY), sceneFeature],
    content: [PACK, METER_CONTENT],
    pc: { ext: { bridge, scene: { skills: ['nt_a'], positions: [] }, tendency: TENDENCY } },
    actors: [ann],
    fake, ai: { ai: 1 },
  }).game
}

const raw = (g: G): SceneRaw => sceneRawOf(g.state)!
/** 交易的場景：收尾的五個任務都跑（交易才有算回報；有對象才有算關係）。 */
const trade = (): SceneSetup => ({ with: ['npc_ann'], nature: 'trade', role: 'worker', mode: 'simple', tags: ['tg_a'] }) as SceneSetup
const by = (fake: FakeProvider, task: string): AiRequest[] => fake.requestsFor(task)
const endOf = (g: G): Report => g.state.reports.find((r) => r.action === 'scene.end')!

async function step(g: G, input?: Parameters<G['sceneStep']>[0]): Promise<void> {
  const r = await g.sceneStep(input)
  expect(r.status, r.reason).toBe('applied')
}
/** 主角說一句，交出這一回合，對方走完，輪回主角。 */
async function say(g: G, text: string): Promise<void> {
  await step(g, { kind: 'talk', target: 'npc_ann', text })
  if (sceneRawOf(g.state) && raw(g).turn === raw(g).pc) await step(g, { kind: 'end_turn' })
  for (let i = 0; i < 40 && sceneRawOf(g.state) && raw(g).turn !== raw(g).pc; i++) await step(g)
}
/** 開一場、說 lines 裡的每一句（可以沒有），停下；回傳結束那一步的結果。 */
async function play(fake: FakeProvider, lines: string[]): Promise<G> {
  const g = game(fake)
  expect((await g.sceneBegin(trade())).status).toBe('applied')
  for (const l of lines) await say(g, l)
  const done = await g.sceneFinish()
  expect(done.status, done.reason).toBe('applied')
  await g.textIdle()
  return g
}

const A = '價錢照說好的，一分都不能少。'
const B = '下次直接來找我，不用透過別人。'

// ======================================================================
describe('不變式 2788：收尾的五個任務都帶主角整場說過的話（said、<said>）', () => {
  it('說了兩句：五個任務的 <said> 都是「A\\nB」，和 scene.end 那一份的 input 同一份；原文一字不改', async () => {
    const fake = new FakeProvider()
    const g = await play(fake, [A, B])
    const said = `${A}\n${B}`
    expect(endOf(g).input).toBe(said)
    for (const t of CLOSING_TASK_IDS) {
      const req = by(fake, t)
      expect(req, t).toHaveLength(1)
      expect(sectionOf(req[0]!, 'said'), t).toBe(said)
      // <input> 不再放第二次（v0.1.8 甲 2）
      expect(inputOf<Record<string, unknown>>(req[0]!) ?? {}, t).not.toHaveProperty('said')
    }
  })

  it('一句都沒說：五個任務的輸入沒有 said 這個鍵、請求沒有 <said>（和以前一樣）', async () => {
    const fake = new FakeProvider()
    const g = await play(fake, [])
    expect(endOf(g).input).toBeUndefined()
    for (const t of CLOSING_TASK_IDS) {
      const req = by(fake, t)[0]!
      expect(sectionOf(req, 'said'), t).toBeNull()
      expect('said' in inputOf<Record<string, unknown>>(req), t).toBe(false)
    }
  })

  it('說了很多句：照 sceneSaid 的截斷（留頭 5 句、尾 10 句，中間一行「（中間略過 n 句）」），和 scene.end 的 input 逐字相同', async () => {
    const fake = new FakeProvider()
    const g = game(fake)
    expect((await g.sceneBegin(trade())).status).toBe('applied')
    await say(g, '第 1 句。')
    // 直接在整場紀錄補上主角說的話（場景狀態的一般欄位；同一個功能的 sceneSaid 讀它）
    const pc = raw(g).pc
    for (let i = 2; i <= 18; i++) raw(g).lines.push({ round: raw(g).round, who: pc, text: '你對安說了幾句話。', said: `第 ${i} 句。` })
    const expected = sceneSaid(raw(g))!
    const total = 18
    expect(expected.split('\n')).toHaveLength(SAID_KEEP.head + 1 + SAID_KEEP.tail)
    expect(expected).toContain(`（中間略過 ${total - SAID_KEEP.head - SAID_KEEP.tail} 句）`)
    expect((await g.sceneFinish()).status).toBe('applied')
    await g.textIdle()
    expect(endOf(g).input).toBe(expected)
    for (const t of CLOSING_TASK_IDS) expect(sectionOf(by(fake, t)[0]!, 'said'), t).toBe(expected)
  })

  it('規則裡說明 <said> 的那一句一直都在（寫「有才有」）：同一個任務有沒有說話，system 逐字相同', async () => {
    const f1 = new FakeProvider()
    await play(f1, [A])
    const f2 = new FakeProvider()
    await play(f2, [])
    for (const t of ['sex_record', 'sink', 'tendency']) {
      const s1 = by(f1, t)[0]!.system
      expect(s1, t).toContain('<said>（有才有）')
      expect(by(f2, t)[0]!.system, t).toBe(s1)
    }
    for (const t of ['reward', 'relate']) expect(by(f1, t)[0]!.system, t).toContain('<said>（有才有')
    expect(SAID_RULE).toContain('<said>（有才有）')
  })
})

// ======================================================================
describe('不變式 2789：reward、relate 有 said 時走成人路由；沒有時照舊一般路由', () => {
  it('說了話：reward、relate 的請求帶 adult；sex_record、sink、tendency 照舊是成人', async () => {
    const fake = new FakeProvider()
    await play(fake, [A])
    for (const t of CLOSING_TASK_IDS) expect(by(fake, t)[0]!.adult, t).toBe(true)
  })

  it('沒說話：reward、relate 照舊一般路由（讀摘要版「這一段是私下的時間」）', async () => {
    const fake = new FakeProvider()
    await play(fake, [])
    for (const t of ['reward', 'relate']) {
      const req = by(fake, t)[0]!
      expect(req.adult, t).not.toBe(true)
      expect(sectionOf(req, 'settle'), t).toMatch(/這一段是私下的時間/)
    }
  })
})

// ======================================================================
describe('不變式 2790：收尾的算回報可以照抄主角的原話當依據（from.source: player）', () => {
  const reward = (items: unknown[]) => ({ json: { items } })

  it('quote 在 <said> 裡：收下、落進報告；quote 不在裡面：擋下、重試之後走退路（什麼都不給）', async () => {
    const ok = new FakeProvider({ byTask: { reward: [reward([{ kind: 'cash', amount: 30, from: { source: 'player', quote: '一分都不能少' } }])] } })
    const g = game(ok)
    expect((await g.sceneBegin(trade())).status).toBe('applied')
    await say(g, A)
    const cash = g.state.money.cash
    expect((await g.sceneFinish()).status).toBe('applied')
    expect(g.state.money.cash).toBe(cash + 30)
    expect(by(ok, 'reward')).toHaveLength(1)

    const bad = reward([{ kind: 'cash', amount: 30, from: { source: 'player', quote: '這句沒有人說過' } }])
    const no = new FakeProvider({ byTask: { reward: [bad, bad] } })
    const h = game(no)
    expect((await h.sceneBegin(trade())).status).toBe('applied')
    await say(h, A)
    const before = h.state.money.cash
    expect((await h.sceneFinish()).status).toBe('applied')
    expect(by(no, 'reward')).toHaveLength(2)
    expect(h.state.money.cash).toBe(before)
  })

  it('這一場沒說話：source 寫 player 不收（沒有 <said> 可以照抄），重試之後走退路', async () => {
    const bad = reward([{ kind: 'cash', amount: 30, from: { source: 'player', quote: '一分都不能少' } }])
    const fake = new FakeProvider({ byTask: { reward: [bad, bad] } })
    const g = game(fake)
    expect((await g.sceneBegin(trade())).status).toBe('applied')
    const cash = g.state.money.cash
    expect((await g.sceneFinish()).status).toBe('applied')
    expect(by(fake, 'reward')).toHaveLength(2)
    expect(g.state.money.cash).toBe(cash)
  })

  it('原本的 settle、log 照舊收', async () => {
    const fake = new FakeProvider({ byTask: { reward: [reward([{ kind: 'cash', amount: 20, from: { source: 'settle' } }])] } })
    const g = game(fake)
    expect((await g.sceneBegin(trade())).status).toBe('applied')
    await say(g, A)
    const cash = g.state.money.cash
    expect((await g.sceneFinish()).status).toBe('applied')
    expect(g.state.money.cash).toBe(cash + 20)
  })
})
