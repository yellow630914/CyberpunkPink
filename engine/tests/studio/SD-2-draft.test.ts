// SD-2（dev/work/quest-designer-v2.md 第 4、6.1 節與進度第 1 條；使用者 2026-12-26 核准）的引擎那一半：
//   草稿存得下、讀得回；分批寫到一半停下來能接著跑；任務點與報酬改得了；只重跑報酬；揭露條件照進行中那一局判斷。
// 世界用正式世界＋規則包；AI 用假的服務商。

import { describe, expect, it, vi } from 'vitest'
import { assembleDesign, designReady, designerCatalog, editNodes, editOutline, editRewards, emptyDesignerForm, packDraft, recutDesign, runFix, runOutline, runRest, startDesign, unpackDraft } from '../../src/studio'
import type { QuestDesign } from '../../src/studio'
import type { DesignerOutline, DesignerSettings } from '../../src/shell/ai/questDesigner'
import { FakeProvider, buildView, goodReply, inputOf } from '../../src'
import type { AiRequest, ContentPack, GameState, WorldContext } from '../../src'
import { makeGame, makePack } from '../../src/testkit'
import { RULES_PACK } from '../../data'
import { PROMPT_DEFAULTS } from '../../data/prompts'
import { FIELD_TABLES } from '../../data/schemas'
import REAL from '../../packs/base/pack.json'
import { allFeatures } from '../../src/features'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

type Rec = Record<string, any>
const TASK = 'quest_designer'
const PACK = 'mine'
const json = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const CTX = { tables: FIELD_TABLES, features: allFeatures(), builtin: [RULES_PACK, REAL], packs: [makePack('player', {}, { id: PACK })] } as unknown as WorldContext
const VIEW = buildView(CTX)
const SETTINGS: DesignerSettings = { request: '幫阿蓮找回被偷的一箱貨。', prefix: 'oth', districts: ['hive'], people: [], tags: [] }
/** n 個接在一起的劇情點 */
const outlineOf = (n: number): DesignerOutline => ({
  title: '一長串', summary: '一件接一件。', slug: 'long_one', start: { kind: 'auto', npc: '', block: '', facility: '', district: '', text: '' },
  beats: Array.from({ length: n }, (_, i) => ({ key: `b${i}`, title: `第 ${i}`, kind: 'story' as const, at: { where: 'block' as const, id: 'b_hive_atrium', facility: 'F1', floor: 0 }, who: [], after: i === 0 ? [] : [`b${i - 1}`], gist: '做一件事' })),
  endings: [{ key: 'done', title: '完', summary: '', failed: false }],
})
const design0 = (n = 2): QuestDesign => editOutline(startDesign(VIEW, SETTINGS), outlineOf(n))
const newGame = (fake: FakeProvider) => makeGame({ fake, promptDefaults: PROMPT_DEFAULTS }).game
const inputsOf = (fake: FakeProvider, stage: string): Rec[] => fake.requestsFor(TASK).map((r) => inputOf<Rec>(r)).filter((i) => i.stage === stage)
/** 某一批任務點失敗一次（其他照合格的稿） */
const failOn = (key: string): FakeProvider => {
  let left = 3 // 同一階段自動重試 2 次，三次都不過才算失敗
  return new FakeProvider({ byTask: { [TASK]: Array.from({ length: 20 }, () => (req: AiRequest) => {
    const i = inputOf<Rec>(req)
    return i.stage === 'nodes' && i.keys.includes(key) && left-- > 0 ? { json: { nodes: [] } } : goodReply(req)
  }) } })
}

describe('不變式 4896：分批寫到一半停下來，寫好的批留著，接著跑只送剩下的', () => {
  it('第二批沒過：第一批留在 partial；再跑一次只送第二批，跑完 partial 沒了', async () => {
    const fake = failOn('b5')
    const game = newGame(fake)
    const seen: QuestDesign[] = []
    const d1 = await runRest(game, CTX, PACK, design0(7), { onDraft: (d) => seen.push(d) })
    expect(d1.status.nodes).toBe('failed')
    expect(d1.nodes).toBeNull()
    expect(d1.partial!.map((n) => n.key)).toEqual(['b0', 'b1', 'b2', 'b3'])
    // 存草稿的回呼：寫好第一批就交過一份
    expect(seen).toHaveLength(1)
    expect(seen[0]!.partial).toHaveLength(4)
    const before = inputsOf(fake, 'nodes').length
    // 中間經過存檔與讀回來（重新整理）
    const back = unpackDraft(VIEW, json(packDraft(emptyDesignerForm(), d1)))!.design!
    const d2 = await runFix(game, CTX, PACK, back)
    expect(inputsOf(fake, 'nodes').slice(before).map((i) => i.keys)).toEqual([['b4', 'b5', 'b6']])
    expect(d2.nodes!.map((n) => n.key)).toEqual(['b0', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6'])
    expect(d2.partial).toBeUndefined()
    expect(designReady(d2)).toBe(true)
  })

  it('大綱改了：寫到一半的不算數，全部重跑', async () => {
    const fake = failOn('b5')
    const game = newGame(fake)
    const d1 = await runRest(game, CTX, PACK, design0(7))
    const o = json(d1.outline!)
    o.beats[0]!.gist = '改過了'
    const d2 = editOutline(d1, o)
    expect(d2.partial).toBeUndefined()
    const before = inputsOf(fake, 'nodes').length
    await runRest(game, CTX, PACK, d2)
    expect(inputsOf(fake, 'nodes').slice(before)[0]!.keys).toEqual(['b0', 'b1', 'b2', 'b3'])
  })

  it('任務點寫好、報酬還沒寫就取消：之後只要跑報酬', async () => {
    const fake = new FakeProvider()
    const game = newGame(fake)
    const ac = new AbortController()
    const d1 = await runRest(game, CTX, PACK, design0(), { signal: ac.signal, onDraft: () => ac.abort() })
    expect(d1.outcome).toBe('cancelled')
    expect(d1.status).toEqual({ outline: 'done', nodes: 'done', rewards: 'todo' })
    const before = inputsOf(fake, 'nodes').length
    const d2 = await runRest(game, CTX, PACK, d1, { only: 'rewards' })
    expect(inputsOf(fake, 'nodes')).toHaveLength(before)
    expect(designReady(d2)).toBe(true)
    expect(d2.quest).not.toBeNull()
  })
})

describe('不變式 4897：任務點與報酬玩家改得了；只重跑報酬不動任務點', () => {
  const done = async (fake = new FakeProvider()) => { const game = newGame(fake); return { fake, game, d: await runRest(game, CTX, PACK, design0()) } }

  it('改任務點與報酬：組好的先清掉、階段還是跑好了；再組一次就是改過的內容；傳進去的不動', async () => {
    const { d } = await done()
    const old = json(d)
    const nodes = json(d.nodes!)
    nodes[0]!.text = '玩家寫的 17 個字'
    const a = editNodes(d, nodes)
    expect(a.quest).toBeNull()
    expect(designReady(a)).toBe(true)
    const rewards = json(a.rewards!)
    rewards[0]!.effects = [{ kind: 'cash', who: '', amount: 123456789, item: '', qty: 0 }]
    const b = assembleDesign(CTX, PACK, editRewards(a, rewards))
    expect((b.quest as Rec).nodes[0].text).toBe('玩家寫的 17 個字')
    expect((b.quest as Rec).endings[0].reward.effects).toEqual([{ kind: 'cash', amount: 123456789 }]) // 不夾值
    expect(d).toEqual(old)
  })

  it('改出來的錯寫成玩家看得懂的位置：哪個結局、第幾項', async () => {
    const { d } = await done()
    const rewards = json(d.rewards!)
    rewards.find((r) => r.slot === 'end:done')!.effects = [{ kind: 'item', who: '', amount: 0, item: 'no_such', qty: 1 }]
    const [p] = assembleDesign(CTX, PACK, editRewards(d, rewards)).problems.filter((x) => x.problem.level === 'error')
    expect(p!.stage).toBe('rewards')
    expect(p!.shown).toMatch(/^結局「完」 報酬 第 1 項：.*no_such/)
  })

  it('只重跑報酬：請求只有報酬那一次、帶的是玩家改過的任務點；任務點一字不動', async () => {
    const { d, fake, game } = await done()
    const nodes = json(d.nodes!)
    nodes[1]!.success = '改過的結果。'
    const before = fake.requestsFor(TASK).length
    const b = await runRest(game, CTX, PACK, editNodes(d, nodes), { only: 'rewards' })
    expect(fake.requestsFor(TASK).length - before).toBe(1)
    expect(fake.requestsFor(TASK).at(-1)!.messages.map((m) => JSON.stringify(m.content)).join()).toContain('改過的結果。')
    expect(b.nodes).toEqual(nodes)
    expect(b.quest).not.toBeNull()
  })

  it('任務點還沒跑好時只跑報酬、還沒跑好就組：原樣回', async () => {
    const fake = new FakeProvider()
    const d = design0()
    expect(await runRest(newGame(fake), CTX, PACK, d, { only: 'rewards' })).toEqual(d)
    expect(fake.requestsFor(TASK)).toHaveLength(0)
    expect(assembleDesign(CTX, PACK, d)).toBe(d)
  })

  it('重寫任務點之後、報酬還沒寫就取消：舊的報酬標成要重跑，不會拿舊的當成好了', async () => {
    const { d, game } = await done()
    const ac = new AbortController()
    const b = await runRest(game, CTX, PACK, d, { signal: ac.signal, onDraft: () => ac.abort() })
    expect(b.status.rewards).toBe('stale')
    expect(b.rewards).toEqual(d.rewards)
    expect(designReady(b)).toBe(false)
  })
})

describe('不變式 4898：草稿是純資料，讀得回來；讀不懂就是 null，不丟錯；不存目錄、請求紀錄與錯誤的技術細節', () => {
  const form = { ...emptyDesignerForm(), request: '想要的任務', districts: ['hive'], adult: true }

  it('只寫了需求也存；什麼都沒寫是 null；讀回來一樣', () => {
    expect(packDraft(emptyDesignerForm(), null)).toBeNull()
    expect(unpackDraft(VIEW, json(packDraft(form, null)))).toEqual({ form, design: null })
  })

  it('跑好的一份：讀回來內容與狀態一樣、目錄重切，再組出來和原本同一條', async () => {
    const d = await runRest(newGame(new FakeProvider()), CTX, PACK, await runOutline(newGame(new FakeProvider()), startDesign(VIEW, SETTINGS)))
    const saved = json(packDraft(form, d))!
    expect(Object.keys(saved.design!)).not.toEqual(expect.arrayContaining(['catalog']))
    for (const k of ['catalog', 'records', 'quest', 'problems']) expect(saved.design, k).not.toHaveProperty(k)
    const back = unpackDraft(VIEW, saved)!.design!
    for (const k of ['settings', 'outline', 'nodes', 'rewards', 'status', 'slots', 'catalog'] as const) expect(back[k], k).toEqual(d[k])
    expect(assembleDesign(CTX, PACK, back).quest).toEqual(d.quest)
  })

  it('失敗的一份：只留第一句白話，服務商的原話不存', () => {
    const d: QuestDesign = { ...startDesign(VIEW, SETTINGS), outcome: 'failed', error: { kind: 'auth', message: '金鑰錯誤。請看細節。', details: ['Incorrect API key provided: sk-secret'] } }
    const text = JSON.stringify(packDraft(form, d))
    expect(text).not.toContain('sk-secret')
    expect(unpackDraft(VIEW, JSON.parse(text))!.design!.error).toEqual({ kind: 'auth', message: '金鑰錯誤。', details: [] })
  })

  it.each([
    ['空的', null], ['別的版本', { v: 2, form, design: null }], ['沒有需求', { v: 1, form: {}, design: null }], ['少了階段', { v: 1, form, design: { settings: SETTINGS } }], ['不是物件', 'x'],
  ] as Array<[string, unknown]>)('讀不懂（%s）：null', (_n, raw) => { expect(unpackDraft(VIEW, raw)).toBeNull() })

  it('稿裡少一格、型別不對：null', async () => {
    const d = await runRest(newGame(new FakeProvider()), CTX, PACK, design0())
    for (const spoil of [(x: Rec) => { delete x.nodes[0].check }, (x: Rec) => { x.rewards[0].xp = 'a' }, (x: Rec) => { x.outline.beats = {} }, (x: Rec) => { x.nodes = null }]) {
      const s = json(packDraft(form, d)) as Rec
      spoil(s.design)
      expect(unpackDraft(VIEW, s)).toBeNull()
    }
  })
})

describe('不變式 4899：任務設計師的介紹照進行中那一局判斷揭露了沒；沒有局就當成還沒揭露', () => {
  const state = (o: { sink?: number; flags?: Rec }): GameState => ({ pc: 'pc', actors: { pc: { sink: o.sink ?? 0 } }, flags: o.flags ?? {} }) as unknown as GameState
  const lore = (id: string, gate?: Rec, more: Rec = {}): Rec => ({ id, name: '絲', uid: 1, key: ['絲'], content: `${id}的內容。`, extensions: { cpp: { ...(gate ? { gate } : {}), ...more } } })
  const view = buildView({ builtin: [{ id: 'base', content: {
    npc: [{ id: 'npc_si', name: '絲', rogue_ai: true }, { id: 'npc_an', name: '小安', personality: '話少。', secret: { text: '他其實會飛。', gate: { flags: ['told'] } } }],
    lore_entry: [lore('open'), lore('deep', { minSink: 50 }), lore('met', { flags: ['met_si'], minSink: 10 }), lore('lewd', { minSink: 50 }, { adult: true })],
  } } as unknown as ContentPack], packs: [] } as never)
  const text = (id: string, s: GameState | null, tags: string[] = []): string => designerCatalog(view, { ...SETTINGS, people: [id], tags }, s).people[0]!.text

  it('沉溺與旗標都到了才送', () => {
    expect(text('npc_si', null)).toBe('說明：流竄 AI\n介紹：open的內容。')
    expect(text('npc_si', state({ sink: 49 }))).toBe('說明：流竄 AI\n介紹：open的內容。')
    expect(text('npc_si', state({ sink: 50 }))).toBe('說明：流竄 AI\n介紹：open的內容。\ndeep的內容。')
    expect(text('npc_si', state({ sink: 10, flags: { met_si: true } }))).toContain('met的內容。')
    expect(text('npc_an', null)).not.toContain('會飛')
    expect(text('npc_an', state({}))).not.toContain('會飛')
    expect(text('npc_an', state({ flags: { told: true } }))).toContain('秘密：他其實會飛。')
  })

  it('揭露了的成人條目，沒選題材標籤照樣不送', () => {
    expect(text('npc_si', state({ sink: 90 }))).not.toContain('lewd')
    expect(text('npc_si', state({ sink: 90 }), ['female_partner'])).toContain('lewd的內容。')
  })

  it('沒有主角的墊底局等於沒揭露；接著跑之前重切，換了一局就照新的那一局', () => {
    expect(text('npc_si', { pc: null, actors: {}, flags: {} } as unknown as GameState)).not.toContain('deep')
    const d = startDesign(view, { ...SETTINGS, people: ['npc_si'] }, state({ sink: 60 }))
    expect(d.catalog.people[0]!.text).toContain('deep')
    expect(recutDesign(view, d, state({ sink: 0 })).catalog.people[0]!.text).not.toContain('deep')
  })

  it('正式世界的流竄 AI：沉溺到 50 帶得到介紹，沒有局不帶', () => {
    const rogue = (REAL.content.npc as unknown as Rec[]).filter((n) => n.rogue_ai === true).map((n) => String(n.id))
    const of = (id: string, s: GameState | null): string => designerCatalog(VIEW, { ...SETTINGS, people: [id] }, s).people[0]!.text
    const opened = rogue.filter((id) => !of(id, null).includes('介紹：') && of(id, state({ sink: 100 })).includes('介紹：'))
    expect(opened.length).toBeGreaterThan(5)
  })
})
