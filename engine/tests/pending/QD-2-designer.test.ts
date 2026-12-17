// QD-2 第 4 部分（dev/work/QD-2.md；dev/adr/0125）：任務設計師的三個階段編排（run.ts：startDesign、runOutline、editOutline、runRest、runFix）。
// 要 QD-1 做完（任務登記、previousError、假的服務商的稿）才會過；QD-1 合併後再做 run.ts，做完把這個檔搬到 engine/tests/studio/QD-2-run.test.ts。
// 第 1～3 部分（目錄、組合、整條檢查與錯誤字）已經在 engine/tests/studio/QD-2-designer.test.ts。
//
// 規格（ADR 決定第 2～6、8 節）：
//   三個階段照順序跑；自動回送最多 1 輪（大綱不自動回送），之後交給玩家（runFix）。函式都回新的一份，不改傳進來的；永遠不丟錯。
// 世界用正式世界（engine/packs/base/pack.json）＋規則包，玩家的包是空的；AI 用假的服務商。

import { describe, expect, it, vi } from 'vitest'
import * as studio from '../../src/studio'
import type { DesignerProblem, QuestDesign } from '../../src/studio'
import type { DesignerNode, DesignerOutline, DesignerSettings } from '../../src/shell/ai/questDesigner'
import { FakeProvider, buildView, goodReply, inputOf, sectionOf } from '../../src'
import type { AiRequest, WorldContext, WorldView } from '../../src'
import { makeGame, makePack } from '../../src/testkit'
import { RULES_PACK } from '../../data'
import { PROMPT_DEFAULTS } from '../../data/prompts'
import { FIELD_TABLES } from '../../data/schemas'
import REAL from '../../packs/base/pack.json'
import { allFeatures } from '../../src/features'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

type Rec = Record<string, any>

/** QD-2 要匯出的函式（做完之前是 undefined：測試照預期失敗）。 */
const need = <F,>(name: string): F => {
  const f = (studio as Rec)[name]
  if (typeof f !== 'function') throw new Error(`還沒做的函式：${name}（QD-2）`)
  return f as F
}
const startDesign = (view: WorldView, s: DesignerSettings) => need<(v: WorldView, s: DesignerSettings) => QuestDesign>('startDesign')(view, s)
const editOutline = (d: QuestDesign, o: DesignerOutline) => need<(d: QuestDesign, o: DesignerOutline) => QuestDesign>('editOutline')(d, o)
type Run = (...a: unknown[]) => Promise<QuestDesign>
const runOutline = (g: unknown, d: QuestDesign, o?: Rec) => need<Run>('runOutline')(g, d, o)
const runRest = (g: unknown, c: WorldContext, pack: string, d: QuestDesign, o?: Rec) => need<Run>('runRest')(g, c, pack, d, o)
const runFix = (g: unknown, c: WorldContext, pack: string, d: QuestDesign, o?: Rec) => need<Run>('runFix')(g, c, pack, d, o)

const TASK = 'quest_designer'
const PACK = 'mine'
const json = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const deepFreeze = <T,>(v: T): T => {
  if (v && typeof v === 'object') for (const x of Object.values(v as Rec)) deepFreeze(x)
  return v && typeof v === 'object' ? Object.freeze(v) : v
}
/** 傳進去之前凍起來（函式不能改傳進來的那一份）。 */
const frozen = (d: QuestDesign): QuestDesign => deepFreeze(json(d))

const CTX = { tables: FIELD_TABLES, features: allFeatures(), builtin: [RULES_PACK, REAL], packs: [makePack('player', {}, { id: PACK })] } as unknown as WorldContext
const VIEW = buildView(CTX)

const SETTINGS: DesignerSettings = { request: '幫阿蓮找回被偷的一箱貨。', prefix: 'oth', districts: ['hive'], people: ['npc_lian'], tags: [] }
const ADULT: DesignerSettings = { ...SETTINGS, tags: ['female_partner'] }

// 和 QD-1 的測試同一份稿（id 都是正式世界蜂巢裡真的有的）
const OUTLINE: DesignerOutline = {
  title: '被偷的貨', summary: '阿蓮的一箱貨不見了。', slug: 'stolen_crate',
  start: { kind: 'npc', npc: 'npc_lian', block: '', facility: '', district: '', text: '' },
  beats: [
    { key: 'ask', title: '問問看', kind: 'check', at: { where: 'block', id: 'b_hive_atrium', facility: 'F1', floor: 0 }, who: ['npc_lian'], after: [], gist: '在雜貨店問出是誰拿的' },
    { key: 'deal', title: '談條件', kind: 'choice', at: { where: 'site', id: 'st_tower9', facility: '', floor: 2 }, who: [], after: ['ask'], gist: '找到扒手，談或打' },
    { key: 'back', title: '交貨', kind: 'story', at: { where: 'npc', id: 'npc_lian', facility: '', floor: 0 }, who: ['npc_lian'], after: ['deal'], gist: '把貨交回去' },
  ],
  endings: [{ key: 'done', title: '貨回來了', summary: '', failed: false }, { key: 'lost', title: '貨沒了', summary: '', failed: true }],
}
const NO_CHECK = { attr: '', skill: '', dc: 0 }
const NO_FIGHT = { foes: [], defeat: '' }
const NODES: DesignerNode[] = [
  { key: 'ask', text: '你在雜貨店門口問了一圈。', check: { attr: 'intellect', skill: 'investigate', dc: 13 }, fight: NO_FIGHT, options: [], success: '有人看到扒手往九號塔去了。', fail: '', ends: '', fail_ends: '' },
  {
    key: 'deal', text: '扒手縮在樓梯間。', check: NO_CHECK, fight: NO_FIGHT, success: '', fail: '', ends: '', fail_ends: '',
    options: [
      { label: '好好談', text: '', check: { attr: 'charm', skill: 'negotiate', dc: 13 }, fight: NO_FIGHT, success: '他把箱子推給你。', fail: '他跑了。', ends: '', fail_ends: 'lost' },
      { label: '動手', text: '', check: NO_CHECK, fight: { foes: [{ en: 'en_nora_pickpocket', n: 2 }], defeat: '' }, success: '箱子到手。', fail: '', ends: '', fail_ends: '' },
    ],
  },
  { key: 'back', text: '阿蓮打開箱子點了點。', check: NO_CHECK, fight: NO_FIGHT, options: [], success: '她點頭。', fail: '', ends: 'done', fail_ends: '' },
]
const errorsOf = (ps: DesignerProblem[]) => ps.filter((p) => p.problem.level === 'error')

// ---- 三個階段的編排（要 QD-1 做完）----

const newGame = (fake: FakeProvider | null = new FakeProvider()) => makeGame({ ...(fake ? { fake } : {}), promptDefaults: PROMPT_DEFAULTS })
const stageOf = (req: AiRequest): string => String(inputOf<Rec>(req).stage)
const reqsOf = (fake: FakeProvider, stage: string) => fake.requestsFor(TASK).filter((r) => stageOf(r) === stage)
/** 任務點那一階段交這一份（其他階段照假的服務商的合格稿）。 */
const nodesScript = (nodes: () => DesignerNode[]) => Array.from({ length: 12 }, () => (req: AiRequest) => (stageOf(req) === 'nodes' ? { json: { nodes: nodes() } } : goodReply(req)))
/** 目錄裡多一個世界沒有的敵人：任務點的驗證收（在目錄裡），整條的試載入不收（查不到）——用來觸發整條的回送。 */
const withFakeEnemy = (d: QuestDesign): QuestDesign => ({ ...d, catalog: { ...d.catalog, enemies: [...d.catalog.enemies, { id: 'en_fake_one', name: '假的', note: '' }] } })
const fakeEnemyNodes = (): DesignerNode[] => {
  const n = json(NODES)
  n[1]!.options[1]!.fight.foes = [{ en: 'en_fake_one', n: 1 }]
  return n
}

describe('不變式（待編號）：三個階段照順序跑；函式回新的一份、不改傳進來的；請求紀錄累積', () => {
  it('startDesign → runOutline → runRest：三個階段都 done、組好一條、整條沒有錯、紀錄一次請求一筆', async () => {
    const fake = new FakeProvider()
    const { game } = newGame(fake)
    const d0 = startDesign(VIEW, SETTINGS)
    expect(d0.status).toEqual({ outline: 'todo', nodes: 'todo', rewards: 'todo' })
    expect(d0.outcome).toBe('none')
    expect(d0.catalog.blocks.length).toBeGreaterThan(0)
    const d1 = await runOutline(game, frozen(d0))
    expect(d1.status.outline).toBe('done')
    expect(d1.outline).not.toBeNull()
    expect(d1.outcome).toBe('done')
    const d2 = await runRest(game, CTX, PACK, frozen(d1))
    expect(d2.status).toEqual({ outline: 'done', nodes: 'done', rewards: 'done' })
    expect(d2.quest?.id).toMatch(/^oth_/)
    expect(errorsOf(d2.problems)).toEqual([])
    expect(d2.feedback).toBe(0)
    expect(d2.records).toHaveLength(fake.requestsFor(TASK).length)
    for (const r of fake.requestsFor(TASK)) expect(r.meta.chain).toBe('designer')
  })

  it('沒選題材標籤：三個階段都不走成人路由；選了：三個階段都走', async () => {
    for (const [settings, adult] of [[SETTINGS, false], [ADULT, true]] as const) {
      const fake = new FakeProvider()
      const { game } = newGame(fake)
      const d = await runRest(game, CTX, PACK, await runOutline(game, startDesign(VIEW, settings)))
      expect(d.status.rewards).toBe('done')
      for (const r of fake.requestsFor(TASK)) expect(r.adult === true, `${adult} ${stageOf(r)}`).toBe(adult)
    }
  })

  it('改大綱：任務點與報酬標成要重跑、組好的清掉；大綱算 done', async () => {
    const { game } = newGame()
    const d = await runRest(game, CTX, PACK, await runOutline(game, startDesign(VIEW, SETTINGS)))
    const e = editOutline(frozen(d), json(OUTLINE))
    expect(e.outline).toEqual(OUTLINE)
    expect(e.status).toEqual({ outline: 'done', nodes: 'stale', rewards: 'stale' })
    expect(e.quest).toBeNull()
    const f = editOutline(startDesign(VIEW, SETTINGS), json(OUTLINE))
    expect(f.status).toEqual({ outline: 'done', nodes: 'todo', rewards: 'todo' })
  })

  it('任務點超過 6 個時分批（每批 4 個，照順序），每一批的請求只寫那一批', async () => {
    const fake = new FakeProvider()
    const { game } = newGame(fake)
    const outline = json(OUTLINE)
    outline.beats = Array.from({ length: 7 }, (_, i) => ({ ...json(OUTLINE.beats[2]!), key: `b${i}`, after: i === 0 ? [] : [`b${i - 1}`] }))
    const progress: Rec[] = []
    const d = await runRest(game, CTX, PACK, editOutline(startDesign(VIEW, SETTINGS), outline), { onProgress: (p: Rec) => progress.push(p) })
    expect(reqsOf(fake, 'nodes').map((r) => inputOf<Rec>(r).keys)).toEqual([['b0', 'b1', 'b2', 'b3'], ['b4', 'b5', 'b6']])
    expect(d.nodes!.map((n) => n.key)).toEqual(outline.beats.map((b) => b.key))
    expect(progress.filter((p) => p.stage === 'nodes').map((p) => [p.batch, p.batches])).toEqual([[1, 2], [2, 2]])
  })
})

describe('不變式（待編號）：每階段自動重試 2 次之後交給玩家；AI 關著照實說；取消留著之前的稿', () => {
  it('大綱三次都驗不過：大綱 failed、錯誤一條一句、outcome failed；紀錄有三筆', async () => {
    const bad = { ...json(OUTLINE), beats: json(OUTLINE.beats).slice(0, 1) }
    const fake = new FakeProvider({ byTask: { [TASK]: [{ json: bad }, { json: bad }, { json: bad }] } })
    const { game } = newGame(fake)
    const d = await runOutline(game, startDesign(VIEW, SETTINGS))
    expect(d.status.outline).toBe('failed')
    expect(d.outline).toBeNull()
    expect(d.errors.outline.length).toBeGreaterThan(0)
    expect(d.outcome).toBe('failed')
    expect(d.records).toHaveLength(3)
  })

  it('AI 關著：unavailable，沒有稿、階段不變、不丟錯', async () => {
    const { game } = newGame(null)
    const d = await runOutline(game, startDesign(VIEW, SETTINGS))
    expect(d.outcome).toBe('unavailable')
    expect(d.outline).toBeNull()
    expect(d.status.outline).toBe('todo')
  })

  it('取消：cancelled，大綱留著、任務點照舊', async () => {
    const { game } = newGame()
    const d1 = editOutline(startDesign(VIEW, SETTINGS), json(OUTLINE))
    const ac = new AbortController()
    ac.abort()
    const d2 = await runRest(game, CTX, PACK, frozen(d1), { signal: ac.signal })
    expect(d2.outcome).toBe('cancelled')
    expect(d2.outline).toEqual(OUTLINE)
    expect(d2.nodes).toBeNull()
    expect(d2.quest).toBeNull()
  })
})

describe('不變式（待編號）：整條檢查之後自動回送最多 1 輪（帶 <draft> 與那幾條錯），大綱不自動回送；之後玩家按才再修', () => {
  it('任務點一直交世界裡沒有的敵人：自動回送 1 輪就停，錯誤留給玩家；報酬沒錯、結果格沒變就不重跑', async () => {
    const fake = new FakeProvider({ byTask: { [TASK]: nodesScript(fakeEnemyNodes) } })
    const { game } = newGame(fake)
    const d = await runRest(game, CTX, PACK, withFakeEnemy(editOutline(startDesign(VIEW, SETTINGS), json(OUTLINE))))
    const nodeReqs = reqsOf(fake, 'nodes')
    expect(nodeReqs).toHaveLength(2)
    expect(sectionOf(nodeReqs[1]!, 'previous_error')).toContain('en_fake_one')
    expect(sectionOf(nodeReqs[1]!, 'draft')).toContain('en_fake_one')
    expect(reqsOf(fake, 'rewards')).toHaveLength(1)
    expect(d.feedback).toBe(1)
    expect(d.outcome).toBe('done')
    expect(d.quest).not.toBeNull()
    const err = errorsOf(d.problems)
    expect(err.length).toBeGreaterThan(0)
    expect(err.every((p) => p.stage === 'nodes')).toBe(true)
    expect(err[0]!.line).toContain('en_fake_one')
  })

  it('回送之後改好了：整條沒有錯', async () => {
    let n = 0
    const fake = new FakeProvider({ byTask: { [TASK]: nodesScript(() => (n++ === 0 ? fakeEnemyNodes() : json(NODES))) } })
    const { game } = newGame(fake)
    const d = await runRest(game, CTX, PACK, withFakeEnemy(editOutline(startDesign(VIEW, SETTINGS), json(OUTLINE))))
    expect(d.feedback).toBe(1)
    expect(errorsOf(d.problems)).toEqual([])
    expect(d.quest).toEqual(expect.objectContaining({ id: 'oth_stolen_crate' }))
  })

  it('玩家按「請 AI 再修一次」：再回送一輪（不受自動的上限管）', async () => {
    const fake = new FakeProvider({ byTask: { [TASK]: nodesScript(fakeEnemyNodes) } })
    const { game } = newGame(fake)
    const d1 = await runRest(game, CTX, PACK, withFakeEnemy(editOutline(startDesign(VIEW, SETTINGS), json(OUTLINE))))
    const d2 = await runFix(game, CTX, PACK, frozen(d1))
    expect(reqsOf(fake, 'nodes')).toHaveLength(3)
    expect(d2.feedback).toBe(2)
    expect(d2.records.length).toBeGreaterThan(d1.records.length)
  })

  it('錯誤歸到大綱時不自動回送；玩家按了才重跑大綱（帶目前的大綱當 <draft>），任務點與報酬標成要重跑', async () => {
    const fake = new FakeProvider()
    const { game } = newGame(fake)
    const outline = json(OUTLINE)
    outline.start = { kind: 'npc', npc: 'npc_fake_one', block: '', facility: '', district: '', text: '' }
    const base = editOutline(startDesign(VIEW, SETTINGS), outline)
    const d1 = await runRest(game, CTX, PACK, { ...base, catalog: { ...base.catalog, npcs: [...base.catalog.npcs, { id: 'npc_fake_one', name: '假的', note: '' }] } })
    expect(reqsOf(fake, 'outline')).toHaveLength(0)
    expect(d1.feedback).toBe(0)
    expect(errorsOf(d1.problems).some((p) => p.stage === 'outline')).toBe(true)
    const d2 = await runFix(game, CTX, PACK, frozen(d1))
    const outlineReqs = reqsOf(fake, 'outline')
    expect(outlineReqs).toHaveLength(1)
    expect(sectionOf(outlineReqs[0]!, 'draft')).toContain('npc_fake_one')
    expect(sectionOf(outlineReqs[0]!, 'previous_error')).toContain('npc_fake_one')
    expect(d2.status.nodes).toBe('stale')
    expect(d2.status.rewards).toBe('stale')
    expect(d2.quest).toBeNull()
  })
})
