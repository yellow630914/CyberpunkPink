// 驗收測試：dev/work/FIX-scene-log.md 甲（成人場景）、乙（輿論戰）兩段（cpp-feature）。dev/待修清單 0e；dev/adr/0082；
// 不變式 2749、2750（dev/invariants.md「FIX-scene-log」）。核心的那一半（report.fold、foldBeats、foldDigest）已經做好：tests/core/FIX-scene-log-fold.test.ts。
// 規格：PROMPTS 5.5 節 scene_turn（「完整的文字等整場結束才寫」）、7.4 節第 2 點（整場寫一次）、11.1 節；AI_TASKS 3.6、3.8、3.11 節；LEWD_SYSTEM 3.5 節第六點；UI.md 3.2 節。
// 內容一律用測試自帶的最小假資料（場景照 tests/features/FIX-scene-said.test.ts、輿論戰照 tests/features/M5-opinion.test.ts 的縮小版）；AI 用假的服務商。
// describe 的標題以「不變式 <號碼>」開頭。標「守門」的三條防止改的時候弄壞相容的行為。

import { describe, expect, it } from 'vitest'
import type { AiRequest, ContentPack, Report, ReportDraft, TimelineBeat } from '../../src'
import { FOLD_OP, FOLD_TAG, FakeProvider, foldDigest, foldKey, foldedOf, inputOf } from '../../src'
import { characterFeature } from '../../src/features/character'
import { lewdFeature } from '../../src/features/lewd'
import { plainHits } from '../../src/features/live/events'
import type { War } from '../../src/features/opinion'
import { concede, endTurn, opinionFeature, readWar, retryWar } from '../../src/features/opinion'
import type { SceneRaw, SceneSetup } from '../../src/features/scene'
import { NET_ACTIVITIES, sceneFeature, sceneInterrupt, sceneRawOf, sceneSaid } from '../../src/features/scene'
import { METER_CONTENT, makeActor, makeGame, meterFeature, testMeter } from '../../src/testkit'

// ======================================================================
// 成人場景的假內容（FIX-scene-said 的縮小版）
// ======================================================================

const POSITIONS = [
  {
    id: 'pos_face', name: '面對面', people: 2, roles: [{ id: 'a', upper: true }, { id: 'b', upper: false }], mult: { a: 1, b: 1.5 }, initiative_drift: 3, tags: [], unlocked_by: null,
    links: [{ from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'hand_r'], to: ['b', 'chest'] }, { from: ['a', 'hand_l'], to: ['b', 'back'] }],
  },
]
const skill = (id: string, name: string, s: Record<string, unknown>) => ({ id, name, scene: s })
const SCENE_PACK: ContentPack = {
  id: 'fix_scene_log',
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

type SG = ReturnType<typeof makeGame>['game']

/** fake 沒給是 AI 關著（pure）；給了照 sceneAi（off 是只寫整場正文的 text 路由）。 */
function sceneGame(o: { fake?: FakeProvider; sceneAi?: 'off' | 'closing' | 'full' } = {}): SG {
  const ann = makeActor({ id: 'npc_ann', name: '安', role: 'npc', gender: 'female', ext: { bridge, scene: { skills: ['nt_a', 'nt_b'], positions: [] } } })
  return makeGame({
    features: [characterFeature, lewdFeature, meterFeature(AFFINITY), sceneFeature],
    content: [SCENE_PACK, METER_CONTENT],
    pc: { ext: { bridge, scene: { skills: ['nt_a', 'nt_b'], positions: [] }, tendency: TENDENCY } },
    actors: [ann],
    ...(o.fake ? { fake: o.fake, ai: { ai: 1, ...(o.sceneAi ? { sceneAi: o.sceneAi } : {}) } } : { ai: { ai: 0 } }),
  }).game
}

const raw = (g: SG): SceneRaw => sceneRawOf(g.state)!
const mutual = (): SceneSetup => ({ with: ['npc_ann'], nature: 'mutual', mode: 'simple', tags: ['tg_a'] }) as SceneSetup
const talk = (text: string) => ({ kind: 'talk' as const, target: 'npc_ann', text })
const last = (g: SG): Report => g.state.reports[g.state.reports.length - 1]!
const sceneReports = (g: SG): Report[] => g.state.reports.filter((r) => r.action?.startsWith('scene.'))
const by = (fake: FakeProvider, task: string): AiRequest[] => fake.requestsFor(task)

async function begin(g: SG): Promise<void> {
  const r = await g.sceneBegin(mutual())
  expect(r.status, r.reason).toBe('applied')
}
async function step(g: SG, input?: Parameters<SG['sceneStep']>[0]): Promise<void> {
  const r = await g.sceneStep(input)
  expect(r.status, r.reason).toBe('applied')
}
async function partnerTurn(g: SG): Promise<void> {
  for (let i = 0; i < 40 && sceneRawOf(g.state) && raw(g).turn !== raw(g).pc; i++) await step(g)
}

const A = '今晚留下來，好嗎？'
const B = '再靠近一點。'

/** 玩一場：說一句、交出回合、對方走完、再說一句。回傳這一場的鍵、開場那一拍的字、結束前整場紀錄的每一句。 */
async function playScene(g: SG): Promise<{ key: string; opening: string; lines: string[] }> {
  await begin(g)
  const key = foldKey('scene', raw(g).id)
  const start = g.state.reports.find((r) => r.action === 'scene.start')!
  const opening = start.timeline.find((b) => b.tag === 'scene.start')!.text
  await step(g, talk(A))
  await step(g, { kind: 'end_turn' })
  await partnerTurn(g)
  await step(g, talk(B))
  return { key, opening, lines: raw(g).lines.map((l) => l.text) }
}

// ======================================================================
describe('不變式 2749：成人場景進行中每一步照常進日誌、帶 fold；結束時只留 scene.end', () => {
  it('進行中：scene.start、scene.act、scene.next 都帶 fold = foldKey(scene, 這一場的 id)，畫面看得到每一步', async () => {
    const g = sceneGame()
    await begin(g)
    const key = foldKey('scene', raw(g).id)
    expect(key).toMatch(/^scene:sc\d+$/)
    await step(g, talk(A))
    await step(g, { kind: 'end_turn' })
    await partnerTurn(g)
    const steps = sceneReports(g)
    expect(steps.map((r) => r.action)).toEqual(expect.arrayContaining(['scene.start', 'scene.act', 'scene.next']))
    for (const r of steps) expect(r.fold, `${r.id} ${r.action}`).toBe(key)
    expect(last(g).fold).toBe(key)
  })

  for (const mode of ['pure', 'off', 'closing', 'full'] as const) {
    it(`${mode}：停下之後日誌裡這一場只剩 scene.end（不帶 fold、帶 report.fold）；timeline 開頭是開場那一拍（tag fold），接著是整場紀錄，最後是結束那一拍；正文的請求整場一次`, async () => {
      const fake = mode === 'pure' ? undefined : new FakeProvider()
      const g = sceneGame(fake ? { fake, sceneAi: mode as 'off' | 'closing' | 'full' } : {})
      const { key, opening, lines } = await playScene(g)
      const done = await g.sceneFinish()
      expect(done.status, done.reason).toBe('applied')
      await g.textIdle()
      expect(foldedOf(g.state, key)).toEqual([])
      expect(sceneReports(g).map((r) => r.action)).toEqual(['scene.end'])
      const end = sceneReports(g)[0]!
      expect(end.fold).toBeUndefined()
      expect(end.changes.filter((c) => c.op === FOLD_OP)).toEqual([{ op: FOLD_OP, key }])
      // 這一步自己回報的報告裡也找得到結束那一份（畫面的 sceneRun 靠它，不靠「做之前最新一則之後」）
      expect(done.reports.some((r) => r.action === 'scene.end')).toBe(true)
      expect(end.timeline[0]).toMatchObject({ text: opening, tag: FOLD_TAG })
      const texts = end.timeline.map((b) => b.text)
      expect(texts.slice(1, 1 + lines.length)).toEqual(lines)
      expect(end.timeline.at(-1)!.tag).toBe('scene.end')
      // 開場那一拍只收一次
      expect(texts.filter((t) => t === opening)).toHaveLength(1)
      if (fake) {
        const narr = by(fake, 'narrate')
        expect(narr).toHaveLength(1)
        expect(inputOf<{ report: { timeline: string[] } }>(narr[0]!).report.timeline[0]).toBe(opening)
      }
    })
  }

  it('守門：相容 0079（FIX-scene-said）：結束的 input 照舊是整場說過的話；說話那幾拍的 data.said 照舊', async () => {
    const g = sceneGame()
    await playScene(g)
    const said = sceneSaid(raw(g))
    expect(said).toBe(`${A}\n${B}`)
    await g.sceneFinish()
    const end = sceneReports(g).find((r) => r.action === 'scene.end')!
    expect(end.input).toBe(said)
    expect(end.timeline.filter((b: TimelineBeat) => b.data?.said !== undefined).map((b) => b.data!.said)).toEqual([A, B])
  })

  it('略過（還沒有行動）：日誌裡只剩 scene.end，timeline 開頭是開場那一拍', async () => {
    const g = sceneGame()
    await begin(g)
    const key = foldKey('scene', raw(g).id)
    const opening = g.state.reports.find((r) => r.action === 'scene.start')!.timeline[0]!.text
    const r = await g.sceneFinish({ how: 'skip' })
    expect(r.status, r.reason).toBe('applied')
    expect(foldedOf(g.state, key)).toEqual([])
    expect(sceneReports(g).map((x) => x.action)).toEqual(['scene.end'])
    expect(sceneReports(g)[0]!.timeline[0]).toMatchObject({ text: opening, tag: FOLD_TAG })
  })

  it('AI 關著時的戰報（foldDigest）：結束那一份一拍一行，第一行是開場', async () => {
    const g = sceneGame()
    const { opening } = await playScene(g)
    await g.sceneFinish()
    const digest = foldDigest(sceneReports(g)[0]!)
    expect(digest?.[0]).toBe(opening)
    expect(digest!.length).toBeGreaterThan(3)
  })

  it('被外面的事打斷（sceneInterrupt 的草稿）也收：帶 report.fold，開頭是開場那一拍', async () => {
    const g = sceneGame()
    const { key, opening } = await playScene(g)
    const d = sceneInterrupt(g.k, g.state)
    expect(d.changes.filter((c) => c.op === FOLD_OP)).toEqual([{ op: FOLD_OP, key }])
    expect(d.timeline[0]).toMatchObject({ text: opening, tag: FOLD_TAG })
    expect(d.fold).toBeUndefined()
  })

  it('守門：網內的行程被強制結束時（activity.end 的掛鉤把結算併進別人的報告），掛鉤交回的變更不帶 report.fold（每一步照留）', async () => {
    const g = sceneGame()
    await playScene(g)
    // 玩具的寫法：把這一場改成網內的（場景的報告放行 commit:scene.*）
    g.commit({ kind: 'system', action: 'scene.test_net', location: {}, party: [], timeline: [], changes: [{ op: 'ext', key: 'scene', value: { ...raw(g), layer: 'net' } }], outcome: { result: 'ok', summary: '測試：改成網內。' } })
    expect(raw(g).layer).toBe('net')
    const answers = g.k.hooks.run('activity.end', { state: g.state, kind: NET_ACTIVITIES[0], id: 'n1', origin: { by: 'test' }, outcome: 'ended', result: {} })
    const mine = answers.find((a) => a.owner === 'scene')
    expect(mine).toBeDefined()
    const changes = (mine!.result as { changes: Array<{ op: string }> }).changes
    expect(changes.length).toBeGreaterThan(0)
    expect(changes.some((c) => c.op === FOLD_OP)).toBe(false)
  })
})

// ======================================================================
// 輿論戰的假內容（M5-opinion 的縮小版）
// ======================================================================

const SC: Record<string, number> = { kaleido: 3, sakura: 2, nightingale: 1, tape: 1, doujin: 1, fanclub: 1, whisper: 1, wall: 1, relay: 0 }
const INV = { factions: ['f_alpha'], people: [], types: ['scandal'] }
const OP_PACK: ContentPack = {
  id: 'fix_scene_log_op',
  content: {
    topic: [{ id: 'tp_ignite', name: '測試引爆', kind: 'ignite', scores: SC, involves: INV }],
    pr_opponent: [{ id: 'pr_1', name: '小公司的公關', faction: 'f_alpha', strength: 1, start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'always' }] }],
    opinion_card: [{ id: 'card_fact', name: '查證過的報導', kind: 'line', cost: 2, wind: 2 }],
  },
}
const CRED = meterFeature(testMeter({ kind: 'credibility', owner: 'test', name: '公信力', min: 0, max: 100, start: 50 }))

function opGame(o: { fake?: FakeProvider } = {}) {
  return makeGame({
    features: [CRED, opinionFeature],
    content: [METER_CONTENT, OP_PACK],
    seed: 7,
    actors: [makeActor({ id: 'bud', name: '夥伴', role: 'companion' })],
    patch: { time: { day: 3, hour: 10, minute: 0 } },
    ...(o.fake ? { fake: o.fake, ai: { ai: 1 } } : {}),
  }).game
}
type OG = ReturnType<typeof opGame>
const W = (g: OG): War => (g.state.ext.opinion as { war: War }).war
const opReports = (g: OG): Report[] => g.state.reports.filter((r) => r.action?.startsWith('opinion.'))
/** 開戰、過兩個回合。回傳這一場的鍵與到目前為止每一步的字。 */
function openWar(g: OG): { key: string; texts: string[] } {
  g.launch('opinion', { topic: 'tp_ignite', foe: 'pr_1' })
  const key = foldKey('opinion', W(g).id)
  g.commit(endTurn(g.k, g.state))
  g.commit(endTurn(g.k, g.state))
  const texts = opReports(g).flatMap((r) => r.timeline).map((b) => b.text).filter((t) => t !== '')
  return { key, texts }
}
const ownBeats = (r: Report | ReportDraft): TimelineBeat[] => r.timeline.filter((b) => b.tag !== FOLD_TAG)

describe('不變式 2750：輿論戰進行中每一步帶 fold；收掉戰役的那一份只留它，整場的經過接在前面', () => {
  it('進行中：opinion.start、opinion.turn 都帶 fold = foldKey(opinion, 戰役的 id)', () => {
    const g = opGame()
    const { key } = openWar(g)
    expect(key).toMatch(/^opinion:o\d+$/)
    const steps = opReports(g)
    expect(steps.map((r) => r.action)).toEqual(['opinion.start', 'opinion.turn', 'opinion.turn'])
    for (const r of steps) expect(r.fold, r.action).toBe(key)
  })

  it('認輸收掉戰役：日誌裡這一場只剩 opinion.concede（不帶 fold、帶 report.fold）；timeline 前面是之前每一步的字（tag fold、沒有 data），後面是這一步自己的拍子；摘要照舊是這一步自己的拍子', () => {
    const g = opGame()
    const { key, texts } = openWar(g)
    const [end] = g.commit(concede(g.k, g.state))
    expect(readWar(g.state)).toBeNull()
    expect(foldedOf(g.state, key)).toEqual([])
    expect(opReports(g).map((r) => r.action)).toEqual(['opinion.concede'])
    expect(end!.fold).toBeUndefined()
    expect(end!.changes.filter((c) => c.op === FOLD_OP)).toEqual([{ op: FOLD_OP, key }])
    const lead = end!.timeline.filter((b) => b.tag === FOLD_TAG)
    expect(lead.map((b) => b.text)).toEqual(texts)
    for (const b of lead) expect(b.data).toBeUndefined()
    expect(end!.timeline.slice(0, lead.length)).toEqual(lead)
    expect(end!.outcome.summary).toBe(ownBeats(end!).map((b) => b.text).join(''))
    expect(foldDigest(end!)!.slice(0, texts.length)).toEqual(texts)
  })

  it('守門：直播的事件只看這一步自己的拍子（收進來的拍子不會再算一次）', () => {
    const g = opGame()
    openWar(g)
    const [end] = g.commit(concede(g.k, g.state))
    expect(plainHits(g.state, end!)).toEqual(plainHits(g.state, { ...end!, timeline: ownBeats(end!) }))
  })

  it('寫正文（pr_end）整場一次：narrate 的 report.timeline 從開戰那一拍起', async () => {
    const fake = new FakeProvider()
    const g = opGame({ fake })
    const { texts } = openWar(g)
    const r = await g.commitNarrated(concede(g.k, g.state), { mode: 'new' })
    expect(r.status, r.reason).toBe('applied')
    await g.textIdle()
    const narr = fake.requestsFor('narrate')
    expect(narr).toHaveLength(1)
    expect(inputOf<{ report: { timeline: string[] } }>(narr[0]!).report.timeline[0]).toBe(texts[0])
  })

  it('沒贏、選「重來這一場」：回去之後日誌裡這一場只剩被收回的 opinion.retry（帶 report.fold、前面接整場的經過）', () => {
    const g = opGame()
    const { key, texts } = openWar(g)
    // 玩具的寫法：直接把戰役擺成「沒贏、等三選一」（自己發起的戰役開戰時留了快照）
    W(g).pending = 'lost'
    expect(readWar(g.state)?.pending).toBe('lost')
    const [r] = g.commit(retryWar(g.k, g.state))
    expect(r!.action).toBe('opinion.retry')
    expect(readWar(g.state)).toBeNull()
    expect(g.state.reports.filter((x) => x.fold === key)).toEqual([])
    const left = opReports(g)
    expect(left.map((x) => [x.action, x.retracted === true])).toEqual([['opinion.retry', true]])
    expect(left[0]!.changes.filter((c) => c.op === FOLD_OP)).toEqual([{ op: FOLD_OP, key }])
    expect(left[0]!.timeline.filter((b) => b.tag === FOLD_TAG).map((b) => b.text)).toEqual(texts)
  })
})
