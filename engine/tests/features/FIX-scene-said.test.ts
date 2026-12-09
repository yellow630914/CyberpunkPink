// 驗收測試：dev/work/FIX-scene-said.md（cpp-feature）。dev/待修清單.md 0ab；dev/adr/0079；不變式 2732、2733、2735（dev/invariants.md「FIX-scene-said」）。
// 成人場景玩家說的話送進整場正文：說話的那一句（SceneLine）與那一拍帶原文 said；結束的報告（scene.end）的 input 是整場說過的話（照順序一行一句，太多時留頭尾）；
// 寫正文的 <report> 帶 input 是核心的事（tests/shell/FIX-scene-said-narrate.test.ts，已經做好）。
// 內容一律用測試自帶的最小假資料（照 tests/shell/M4-scene-ai.test.ts 的縮小版）；AI 用假的服務商。describe 的標題以「不變式 <號碼>」開頭。

import { describe, expect, it } from 'vitest'
import type { AiRequest, ContentPack, Report, TimelineBeat } from '../../src'
import { FakeProvider, inputOf } from '../../src'
import { characterFeature } from '../../src/features/character'
import { lewdFeature } from '../../src/features/lewd'
import type { SceneLine, SceneRaw, SceneSetup } from '../../src/features/scene'
import * as scene from '../../src/features/scene'
import { sceneAct, sceneFeature, sceneInterrupt, sceneNext, sceneRawOf, sceneView } from '../../src/features/scene'
import { METER_CONTENT, makeActor, makeGame, meterFeature, testMeter } from '../../src/testkit'

// 新的匯出（做完之前是 undefined，用到的那幾條會紅）
const { SAID_LEN, SAID_KEEP, saidText, sceneSaid } = scene as unknown as {
  SAID_LEN: number
  SAID_KEEP: { head: number; tail: number }
  saidText: (text: string | undefined) => string | undefined
  sceneSaid: (s: Pick<SceneRaw, 'lines'>) => string | undefined
}

// ---- 假內容 ----

const POSITIONS = [
  {
    id: 'pos_face', name: '面對面', people: 2, roles: [{ id: 'a', upper: true }, { id: 'b', upper: false }], mult: { a: 1, b: 1.5 }, initiative_drift: 3, tags: [], unlocked_by: null,
    links: [{ from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'hand_r'], to: ['b', 'chest'] }, { from: ['a', 'hand_l'], to: ['b', 'back'] }],
  },
]
const skill = (id: string, name: string, s: Record<string, unknown>) => ({ id, name, scene: s })
const PACK: ContentPack = {
  id: 'fix_scene_said',
  content: {
    night_skill: [
      skill('nt_a', '搭手', { ap: 1, my_part: ['hand_l', 'hand_r'], their_part: ['chest', 'back'], on_use: { fit: 1 }, link: {} }),
      skill('nt_b', '貼近', { ap: 1, my_part: ['mouth'], their_part: ['mouth'], on_use: { fit: 1 }, link: {} }),
    ],
    position: POSITIONS,
    item: [],
    tendency_tag: [{ id: 'tg_a', name: '支配', axis: 'relation' }],
  },
}
const AFFINITY = testMeter({ kind: 'affinity', owner: 'test', name: '親密度', min: -100, max: 100, keyed: 'npc' })
const bridge = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
const TENDENCY = { axes: { relation: 0, sense: 0, body: 0, costume: 0 }, points: { relation: 0, sense: 0, body: 0, costume: 0 }, tags: {} }

type G = ReturnType<typeof makeGame>['game']

/** fake 沒給是 AI 關著（pure）；sceneAi 給了就照它（closing 是預設）。 */
function game(o: { fake?: FakeProvider; sceneAi?: 'off' | 'closing' | 'full' } = {}): G {
  const ann = makeActor({ id: 'npc_ann', name: '安', role: 'npc', gender: 'female', ext: { bridge, scene: { skills: ['nt_a', 'nt_b'], positions: [] } } })
  return makeGame({
    features: [characterFeature, lewdFeature, meterFeature(AFFINITY), sceneFeature],
    content: [PACK, METER_CONTENT],
    pc: { ext: { bridge, scene: { skills: ['nt_a', 'nt_b'], positions: [] }, tendency: TENDENCY } },
    actors: [ann],
    ...(o.fake ? { fake: o.fake, ai: { ai: 1, ...(o.sceneAi ? { sceneAi: o.sceneAi } : {}) } } : { ai: { ai: 0 } }),
  }).game
}

const raw = (g: G): SceneRaw => sceneRawOf(g.state)!
const mutual = (): SceneSetup => ({ with: ['npc_ann'], nature: 'mutual', mode: 'simple', tags: ['tg_a'] }) as SceneSetup
const talk = (text?: string) => ({ kind: 'talk' as const, target: 'npc_ann', ...(text !== undefined ? { text } : {}) })
const last = (g: G): Report => g.state.reports[g.state.reports.length - 1]!
const endOf = (g: G): Report => g.state.reports.find((r) => r.action === 'scene.end')!
const talkLines = (g: G): SceneLine[] => raw(g).lines.filter((l) => l.text.includes('說了'))
const by = (fake: FakeProvider, task: string): AiRequest[] => fake.requestsFor(task)

/** 開一場（走外殼）。 */
async function begin(g: G): Promise<void> {
  const r = await g.sceneBegin(mutual())
  expect(r.status, r.reason).toBe('applied')
}
/** 外殼的一步，要成。 */
async function step(g: G, input?: Parameters<G['sceneStep']>[0]): Promise<void> {
  const r = await g.sceneStep(input)
  expect(r.status, r.reason).toBe('applied')
}
/** 輪到對方就走一步，直到輪回主角。 */
async function partnerTurn(g: G): Promise<void> {
  for (let i = 0; i < 40 && sceneRawOf(g.state) && raw(g).turn !== raw(g).pc; i++) await step(g)
}

const A = '今晚留下來，好嗎？'
const B = '再靠近一點，我想聽你的心跳。'

// ======================================================================
describe('不變式 2732：說話的那一句帶原文', () => {
  it('主角說話：整場紀錄那一句帶 said（原文逐字），文字照舊是「你對安說了幾句話。」；那一拍（talk）data.said 同一個；那一步報告的 input 照舊是原文', async () => {
    const g = game()
    await begin(g)
    await step(g, talk(A))
    const lines = talkLines(g)
    expect(lines).toHaveLength(1)
    expect(lines[0]).toEqual({ round: 1, who: raw(g).pc, text: '你對安說了幾句話。', said: A })
    const r = last(g)
    expect(r.action).toBe('scene.act')
    expect(r.input).toBe(A)
    const beat = r.timeline.find((b) => b.tag === 'talk')!
    expect(beat.text).toBe('你對安說了幾句話。')
    expect(beat.data?.said).toBe(A)
    // 其他的行沒有 said
    expect(raw(g).lines.filter((l) => 'said' in l)).toHaveLength(1)
  })

  it('超過 SAID_LEN（200）字只留前 200 字（照字算，不切開一個字）；全是空白的、沒寫字的說話沒有 said，那一步報告沒有 input', async () => {
    expect(SAID_LEN).toBe(200)
    const g = game()
    await begin(g)
    const long = '𠀀'.repeat(150) + '長'.repeat(100)
    await step(g, talk(long))
    const cut = '𠀀'.repeat(150) + '長'.repeat(50)
    expect(talkLines(g)[0]!.said).toBe(cut)
    expect(Array.from(talkLines(g)[0]!.said!)).toHaveLength(200)
    expect(last(g).input).toBe(cut)
    await step(g, talk('   \n  '))
    expect('said' in talkLines(g)[1]!).toBe(false)
    expect(last(g).input).toBeUndefined()
    await step(g, talk())
    expect('said' in talkLines(g)[2]!).toBe(false)
    expect(last(g).input).toBeUndefined()
    // 收下原文的那一個函式
    expect(saidText(undefined)).toBeUndefined()
    expect(saidText(' \t\n')).toBeUndefined()
    expect(saidText(' 前後的空白照留 ')).toBe(' 前後的空白照留 ')
    expect(saidText(long)).toBe(cut)
  })

  it('對方說話（scene_turn 給的 talk 帶一句話）不寫 said：said 只收玩家寫的原文', async () => {
    const g = game()
    await begin(g)
    await step(g, { kind: 'end_turn' })
    const d = sceneNext(g.k, g.state, { moves: { npc_ann: [{ kind: 'talk', target: raw(g).pc, text: '對方說的話。' }] } })
    g.commit(d, '場景')
    const npcTalk = raw(g).lines.filter((l) => l.who === 'npc_ann' && l.text.includes('說了'))
    expect(npcTalk.length).toBeGreaterThan(0)
    for (const l of npcTalk) expect('said' in l).toBe(false)
    expect(last(g).input).toBeUndefined()
  })

  it('sceneView 的 lines 也帶 said（只有說了字的那一句）', async () => {
    const g = game()
    await begin(g)
    await step(g, talk(A))
    await step(g, { kind: 'skill', id: 'nt_a', target: 'npc_ann' })
    const v = sceneView(g.k, g.state)!
    const withSaid = v.lines.filter((l) => (l as { said?: string }).said !== undefined)
    expect(withSaid).toHaveLength(1)
    expect((withSaid[0] as { said?: string }).said).toBe(A)
  })
})

// ======================================================================
describe('不變式 2733：整場說過的話進結束的報告', () => {
  for (const mode of ['closing', 'full', 'off'] as const) {
    it(`sceneAi ${mode}：兩個回合各說一句，停下；結束報告的 input 是兩句原文照順序一行一句；整場正文的請求 report.input 一樣；結束報告的 scene.line 拍子帶 data.said`, async () => {
      const fake = new FakeProvider()
      const g = game({ fake, sceneAi: mode })
      expect(g.sceneRoute()).toBe(mode === 'off' ? 'text' : mode)
      await begin(g)
      await step(g, talk(A))
      await step(g, { kind: 'end_turn' })
      await partnerTurn(g)
      await step(g, talk(B))
      const done = await g.sceneFinish()
      expect(done.status, done.reason).toBe('applied')
      await g.textIdle()
      const end = endOf(g)
      expect(end.input).toBe(`${A}\n${B}`)
      const narr = by(fake, 'narrate')
      expect(narr).toHaveLength(1)
      expect(inputOf<{ report: Record<string, unknown> }>(narr[0]!).report.input).toBe(`${A}\n${B}`)
      const saidBeats = end.timeline.filter((b: TimelineBeat) => b.tag === 'scene.line' && b.data?.said !== undefined)
      expect(saidBeats.map((b) => b.data!.said)).toEqual([A, B])
      // 拍子的字照舊（沒有把原文塞進字裡）
      for (const b of saidBeats) expect(b.text).toBe('你對安說了幾句話。')
    })
  }

  it('一句都沒說：結束報告沒有 input，整場正文的請求 report 也沒有 input', async () => {
    const fake = new FakeProvider()
    const g = game({ fake })
    await begin(g)
    await step(g, { kind: 'skill', id: 'nt_a', target: 'npc_ann' })
    await g.sceneFinish()
    await g.textIdle()
    expect(endOf(g).input).toBeUndefined()
    expect('input' in inputOf<{ report: Record<string, unknown> }>(by(fake, 'narrate')[0]!).report).toBe(false)
  })

  it('被外面的事打斷（sceneInterrupt）也收：結束報告的 input 有之前說過的話', async () => {
    const g = game()
    await begin(g)
    await step(g, talk(A))
    await step(g, talk(B))
    const d = sceneInterrupt(g.k, g.state)
    expect(d.action).toBe('scene.end')
    expect(d.input).toBe(`${A}\n${B}`)
  })

  it('單人（有人在看）：對看著的人說的話也收進結束報告', () => {
    const g = game()
    g.launch('scene', { solo: true, mode: 'full', audience: true } as never, { by: 'shell' })
    expect(raw(g).kind).toBe('solo')
    g.commit(sceneAct(g.k, g.state, { kind: 'talk', text: A }), '場景')
    expect(raw(g).lines.find((l) => l.said !== undefined)?.said).toBe(A)
    const d = sceneAct(g.k, g.state, { kind: 'stop' })
    expect(d.action).toBe('scene.end')
    expect(d.input).toBe(A)
  })

  it('太多時留頭尾：超過 SAID_KEEP（頭 5 句、尾 10 句）時中間一行「（中間略過 n 句）」；剛好 15 句全收；沒有 said 的行不算；一句都沒有是 undefined', () => {
    expect(SAID_KEEP).toEqual({ head: 5, tail: 10 })
    const line = (i: number, said?: string): SceneLine => ({ round: i, who: 'pc', text: `第 ${i} 句。`, ...(said !== undefined ? { said } : {}) })
    const seventeen = Array.from({ length: 17 }, (_, i) => line(i + 1, `話${i + 1}`))
    const mixed = [line(0), ...seventeen.flatMap((l, i) => [l, line(100 + i)])]
    expect(sceneSaid({ lines: mixed })!.split('\n')).toEqual(['話1', '話2', '話3', '話4', '話5', '（中間略過 2 句）', ...Array.from({ length: 10 }, (_, i) => `話${i + 8}`)])
    const fifteen = seventeen.slice(0, 15)
    expect(sceneSaid({ lines: fifteen })!.split('\n')).toEqual(fifteen.map((l) => l.said))
    expect(sceneSaid({ lines: [line(1), line(2)] })).toBeUndefined()
    expect(sceneSaid({ lines: [] })).toBeUndefined()
  })
})

// ======================================================================
describe('不變式 2735：存檔相容', () => {
  it('said 是選填：紀錄裡沒有 said 的行（舊存檔）照常進行與結束，結束報告只收有 said 的；一句都沒有就沒有 input', async () => {
    const g = game()
    await begin(g)
    await step(g, talk(A))
    // 模擬舊存檔：那一句沒有 said
    for (const l of raw(g).lines) delete (l as { said?: string }).said
    await step(g, talk(B))
    const d = sceneAct(g.k, g.state, { kind: 'stop' })
    expect(d.input).toBe(B)

    const h = game()
    await begin(h)
    await step(h, talk(A))
    for (const l of raw(h).lines) delete (l as { said?: string }).said
    const e = sceneAct(h.k, h.state, { kind: 'stop' })
    expect(e.action).toBe('scene.end')
    expect(e.input).toBeUndefined()
  })

  it('存讀前後 said 不變；讀回來之後結束照樣收', async () => {
    const g = game()
    await begin(g)
    await step(g, talk(A))
    const before = structuredClone(raw(g).lines)
    const file = g.save()
    const h = game()
    expect(h.load(file)).toBeNull()
    expect(raw(h).lines).toEqual(before)
    expect(talkLines(h)[0]!.said).toBe(A)
    const d = sceneAct(h.k, h.state, { kind: 'stop' })
    expect(d.input).toBe(A)
  })
})
