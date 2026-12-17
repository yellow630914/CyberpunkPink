// QD-7（任務設計師真 AI 實跑 QD-6 之後的修正；dev/reports/qd/qd-6.md；dev/adr/0125）：
// 失敗與有問題時面板要有錯誤、「請 AI 再修一次」各種狀態都重跑對應的階段；錯誤只給第一句白話；
// 綁定的人跟著大綱；大綱說明用中文名；door 開頭不把第一點綁在找上門的人身上；沒有地點的點補預設地點；點名名單照區篩。
// 不變式：3793～3797
// 世界用正式世界（engine/packs/base/pack.json）＋規則包；AI 用假的服務商。

import { describe, expect, it, vi } from 'vitest'
import {
  assembleQuest, designerErrorBrief, designerNeedsFix, designerPeopleChoices, designerProblems, editOutline, resolvePlaces,
  runFix, runOutline, runRest, stageOfPath, startDesign,
} from '../../src/studio'
import type { QuestDesign } from '../../src/studio'
import type { DesignerNode, DesignerOutline, DesignerSettings } from '../../src/shell/ai/questDesigner'
import { QUEST_DESIGNER_RULES, designerCatalogText } from '../../src/shell/ai/questDesigner'
import { FakeProvider, buildView, goodReply, inputOf, sectionOf } from '../../src'
import type { AiRequest, Game, WorldContext } from '../../src'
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

const SETTINGS: DesignerSettings = { request: '幫阿蓮找回被偷的一箱貨。', prefix: 'oth', districts: ['hive'], people: ['npc_lian'], tags: [] }
const NET_MESSAGE = '連線失敗。連不到這個服務。它可能不接受瀏覽器直接連線。'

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

const newGame = (fake: FakeProvider | null = new FakeProvider()) => makeGame({ ...(fake ? { fake } : {}), promptDefaults: PROMPT_DEFAULTS })
const stageOf = (req: AiRequest): string => String(inputOf<Rec>(req).stage)
const reqsOf = (fake: FakeProvider, stage: string) => fake.requestsFor(TASK).filter((r) => stageOf(r) === stage)
/** 某一階段在 fail() 為真時回斷網（一次請求會重試 2 次，所以每次都斷），其他照合格稿。 */
const flaky = (stage: string, fail: () => boolean) => Array.from({ length: 30 }, () => (req: AiRequest) =>
  (stageOf(req) === stage && fail() ? { error: { kind: 'network' as const, message: NET_MESSAGE } } : goodReply(req)))
const errorsOf = (d: QuestDesign) => d.problems.filter((p) => p.problem.level === 'error')
const fromOutline = (outline: DesignerOutline = OUTLINE, settings = SETTINGS): QuestDesign => editOutline(startDesign(VIEW, settings), json(outline))

describe('不變式 3793：出錯時面板有錯誤；「請 AI 再修一次」在各種失敗狀態下重跑對應的階段', () => {
  it('大綱的任務點全部刪掉：不送 AI、大綱記成沒過、有錯誤；再修一次回送大綱（帶 draft 與那條錯）', async () => {
    const fake = new FakeProvider()
    const { game } = newGame(fake)
    const d0 = fromOutline({ ...OUTLINE, beats: [] })
    const d1 = await runRest(game, CTX, PACK, d0)
    expect(fake.requestsFor(TASK)).toHaveLength(0)
    expect(d1.status.outline).toBe('failed')
    expect(d1.errors.outline.join('')).toContain('全部刪掉')
    expect(d1.outcome).toBe('failed')
    expect(designerNeedsFix(d1)).toBe(true)
    const d2 = await runFix(game, CTX, PACK, d1)
    const reqs = reqsOf(fake, 'outline')
    expect(reqs).toHaveLength(1)
    expect(sectionOf(reqs[0]!, 'previous_error')).toContain('全部刪掉')
    expect(d2.status.outline).toBe('done')
    expect(d2.outline!.beats.length).toBeGreaterThan(0)
    expect(d2.outcome).toBe('done')
    expect(designerNeedsFix(d2)).toBe(false)
  })

  it('大綱引用查不到（例：人不在目錄）：同樣不送 AI、記成沒過；任務點只剩 1 個不算錯', async () => {
    const fake = new FakeProvider()
    const { game } = newGame(fake)
    const bad = json(OUTLINE)
    bad.beats[0]!.who = ['npc_nobody_here']
    const d1 = await runRest(game, CTX, PACK, fromOutline(bad))
    expect(fake.requestsFor(TASK)).toHaveLength(0)
    expect(d1.status.outline).toBe('failed')
    expect(d1.errors.outline.join('')).toContain('npc_nobody_here')
    const one = json(OUTLINE)
    one.beats = [{ ...one.beats[2]!, after: [] }]
    const d2 = await runRest(game, CTX, PACK, fromOutline(one))
    expect(d2.status.outline).toBe('done')
    expect(d2.status.nodes).toBe('done')
  })

  it('任務點的標題清空：整條檢查的錯誤歸到大綱（不是任務點）；再修一次重跑大綱，不是白跑任務點', async () => {
    const fake = new FakeProvider()
    const { game } = newGame(fake)
    const blank = json(OUTLINE)
    for (const b of blank.beats) b.title = ''
    const d1 = await runRest(game, CTX, PACK, fromOutline(blank))
    const titleErrs = errorsOf(d1).filter((p) => p.problem.path.endsWith('.title') || p.line.includes('title'))
    expect(titleErrs.length).toBeGreaterThanOrEqual(1)
    expect(titleErrs.every((p) => p.stage === 'outline')).toBe(true)
    expect(designerNeedsFix(d1)).toBe(true)
    const nodeReqs = reqsOf(fake, 'nodes').length
    const d2 = await runFix(game, CTX, PACK, d1)
    expect(reqsOf(fake, 'nodes')).toHaveLength(nodeReqs) // 沒有再跑任務點
    const outlineReqs = reqsOf(fake, 'outline')
    expect(outlineReqs).toHaveLength(1)
    expect(sectionOf(outlineReqs[0]!, 'previous_error')).toContain('title')
    expect(d2.status.outline).toBe('done')
    expect(d2.status.nodes).toBe('stale')
  })

  it('stageOfPath：任務點的 title 歸大綱、at 歸大綱，其他任務點欄位照舊歸任務點', () => {
    expect(stageOfPath('nodes[0].title')).toBe('outline')
    expect(stageOfPath('nodes[2].at')).toBe('outline')
    expect(stageOfPath('nodes[0].text')).toBe('nodes')
    expect(stageOfPath('nodes[0].success.effects[0].amount')).toBe('rewards')
  })

  it('寫大綱時斷網：大綱 failed、錯誤只有第一句白話、記下是哪一種錯；再修一次重跑大綱', async () => {
    const fake = new FakeProvider({ byTask: { [TASK]: Array.from({ length: 3 }, () => ({ error: { kind: 'network' as const, message: NET_MESSAGE } })) } })
    const { game } = newGame(fake)
    const d1 = await runOutline(game, startDesign(VIEW, SETTINGS))
    expect(d1.status.outline).toBe('failed')
    expect(d1.outline).toBeNull()
    expect(d1.errors.outline).toEqual(['連線失敗。'])
    expect(d1.kinds?.outline).toBe('network')
    expect(designerNeedsFix(d1)).toBe(true)
    const before = fake.requestsFor(TASK).length
    const d2 = await runFix(game, CTX, PACK, d1)
    expect(fake.requestsFor(TASK).length).toBeGreaterThan(before)
    // 斷網的錯誤不當成 previous_error 送
    expect(sectionOf(fake.requestsFor(TASK)[before]!, 'previous_error')).toBeNull()
    expect(d2.status.outline).toBe('done')
    expect(d2.outline).not.toBeNull()
    expect(d2.outcome).toBe('done')
    expect(d2.error).toBeUndefined()
    expect(d2.kinds?.outline).toBeUndefined()
  })

  it('跑報酬時斷網：只重跑報酬（任務點不重跑），之後組好、整條檢查', async () => {
    let down = true
    const fake = new FakeProvider({ byTask: { [TASK]: flaky('rewards', () => down) } })
    const { game } = newGame(fake)
    const d1 = await runRest(game, CTX, PACK, fromOutline())
    expect(d1.status).toEqual({ outline: 'done', nodes: 'done', rewards: 'failed' })
    expect(d1.quest).toBeNull()
    expect(d1.errors.rewards).toEqual(['連線失敗。'])
    expect(designerNeedsFix(d1)).toBe(true)
    const nodeReqs = reqsOf(fake, 'nodes').length
    down = false
    const d2 = await runFix(game, CTX, PACK, d1)
    expect(reqsOf(fake, 'nodes')).toHaveLength(nodeReqs)
    expect(reqsOf(fake, 'outline')).toHaveLength(0)
    expect(d2.status).toEqual({ outline: 'done', nodes: 'done', rewards: 'done' })
    expect(d2.quest).not.toBeNull()
    expect(d2.outcome).toBe('done')
    expect(designerNeedsFix(d2)).toBe(false)
  })

  it('跑任務點時斷網：從任務點重跑，報酬跟著重跑', async () => {
    let down = true
    const fake = new FakeProvider({ byTask: { [TASK]: flaky('nodes', () => down) } })
    const { game } = newGame(fake)
    const d1 = await runRest(game, CTX, PACK, fromOutline())
    expect(d1.status.nodes).toBe('failed')
    expect(reqsOf(fake, 'rewards')).toHaveLength(0)
    down = false
    const d2 = await runFix(game, CTX, PACK, d1)
    expect(reqsOf(fake, 'rewards')).toHaveLength(1)
    expect(d2.status).toEqual({ outline: 'done', nodes: 'done', rewards: 'done' })
    expect(d2.quest).not.toBeNull()
  })

  it('取消不算失敗：沒有「再修一次」可按；已經沒有錯誤時再修一次原樣回', async () => {
    const { game } = newGame()
    const ac = new AbortController()
    ac.abort()
    const d1 = await runRest(game, CTX, PACK, fromOutline(), { signal: ac.signal })
    expect(d1.outcome).toBe('cancelled')
    expect(designerNeedsFix(d1)).toBe(false)
    const ok = await runRest(game, CTX, PACK, fromOutline())
    expect(designerNeedsFix(ok)).toBe(false)
    const fake = new FakeProvider()
    expect(JSON.stringify(await runFix(newGame(fake).game, CTX, PACK, json(ok)))).toBe(JSON.stringify(ok))
    expect(fake.requestsFor(TASK)).toHaveLength(0)
  })
})

describe('不變式 3794：錯誤只顯示第一句白話，技術細節收起來', () => {
  const DETAIL = 'Failed to fetch dynamically imported module: http://localhost:6191/@fs/tmp/cyberpunkpink-vite/deps/@anthropic-ai_sdk.js?v=1'

  it('designerErrorBrief：第一句是 head，其餘的句子與技術細節在 more', () => {
    const b = designerErrorBrief({ kind: 'network', message: NET_MESSAGE, details: [DETAIL] })
    expect(b.head).toBe('連線失敗。')
    expect(b.more).toEqual(['連不到這個服務。它可能不接受瀏覽器直接連線。', DETAIL])
    expect(b.head).not.toContain('localhost')
    expect(designerErrorBrief({ kind: 'network', message: '連線失敗。', details: ['Connection to api.anthropic.com failed: TypeError'] }).more).toEqual(['Connection to api.anthropic.com failed: TypeError'])
    expect(designerErrorBrief({ kind: 'cancel', message: '取消' })).toEqual({ head: '取消', more: [] })
    expect(designerErrorBrief(undefined).head).toBe('這一次沒成功。')
    // 驗證不過：沒有白話可說，檢查結果由階段底下列
    expect(designerErrorBrief({ kind: 'validation', message: '驗證不過', details: ['nodes：至少要有 1 筆'] })).toEqual({ head: '這一階段沒有拿到合格的稿。', more: [] })
  })

  it('跑的時候丟出英文例外（例：動態載入失敗）：階段的錯誤是一句白話，例外原文只在 error.details', async () => {
    const game = { prompts: { run: async () => { throw new Error(DETAIL) } } } as unknown as Game
    const d = await runOutline(game, startDesign(VIEW, SETTINGS))
    expect(d.status.outline).toBe('failed')
    expect(d.errors.outline).toEqual(['這一階段沒有跑成。'])
    expect(JSON.stringify(d.errors)).not.toContain('localhost')
    expect(d.error?.message).toBe('這一階段沒有跑成。')
    expect(d.error?.details).toEqual([DETAIL])
    expect(designerErrorBrief(d.error).more).toEqual([DETAIL])
  })

  it('驗證不過（三次都壞）：錯誤照舊是一條一句的檢查結果，回送時才帶得回去', async () => {
    const bad = { ...json(OUTLINE), beats: json(OUTLINE.beats).slice(0, 1) }
    const { game } = newGame(new FakeProvider({ byTask: { [TASK]: [{ json: bad }, { json: bad }, { json: bad }] } }))
    const d = await runOutline(game, startDesign(VIEW, SETTINGS))
    expect(d.kinds?.outline).toBe('validation')
    expect(d.errors.outline.join('')).toContain('beats')
  })
})

describe('不變式 3795：綁定的人跟著大綱；提示詞要求優先用點名的人、說明用中文名', () => {
  const lian = (): DesignerOutline => {
    const o = json(OUTLINE)
    // AI 用了沒點名的人：第三點綁在何伯身上
    o.beats[2] = { ...o.beats[2]!, at: { where: 'npc', id: 'npc_hebo', facility: '', floor: 0 }, who: ['npc_hebo'], title: '向掮客打聽', gist: '找人打聽' }
    return o
  }

  it('改了標題或說明、寫到別的人的名字：who 與 at 的人都換成他；沒改的點、沒寫人名的點不動', () => {
    const d0 = editOutline(startDesign(VIEW, SETTINGS), lian())
    expect(d0.outline!.beats[2]!.at.id).toBe('npc_hebo') // 第一次放進來：照原樣
    const next = json(d0.outline!)
    next.beats[2]!.title = '向阿蓮打聽'
    next.beats[0]!.gist = '在雜貨店問出是誰拿的' // 沒改
    const d1 = editOutline(d0, next)
    const b = d1.outline!.beats[2]!
    expect(b.at).toEqual({ where: 'npc', id: 'npc_lian', facility: '', floor: 0 })
    expect(b.who).toEqual(['npc_lian'])
    expect(d1.outline!.beats[0]).toEqual(d0.outline!.beats[0])
    // 組出來的任務點也綁在阿蓮身上，不是何伯
    const quest = assembleQuest({ settings: SETTINGS, outline: d1.outline!, nodes: NODES, rewards: [] }, new Set())
    expect((quest.nodes as Rec[])[2]!.at).toEqual({ where: 'npc', npc: 'npc_lian' })
  })

  it('原本綁的人也有被寫到就不動；寫到好幾個人：who 照出現的順序；at 不是人（街區）時只換 who', () => {
    const d0 = editOutline(startDesign(VIEW, SETTINGS), lian())
    const a = json(d0.outline!)
    a.beats[2]!.gist = '找阿蓮問何伯的下落'
    expect(editOutline(d0, a).outline!.beats[2]!.at.id).toBe('npc_hebo')
    expect(editOutline(d0, a).outline!.beats[2]!.who).toEqual(['npc_lian', 'npc_hebo'])
    const b = json(d0.outline!)
    b.beats[0]!.title = '向阿蓮問清楚'
    const e = editOutline(d0, b).outline!.beats[0]!
    expect(e.at.where).toBe('block')
    expect(e.who).toEqual(['npc_lian'])
  })

  it('提示詞：優先用點名的人；說明用中文名、id 只放 id 欄；door 的人就站在門口；大綱階段的目錄有屬性與基本功的中文名', () => {
    const all = JSON.stringify(QUEST_DESIGNER_RULES)
    expect(all).toContain('優先用他們')
    expect(all).toContain('中文名字')
    expect(all).toContain('id 只放在 id 欄位')
    expect(all).toContain('站在門口')
    const text = designerCatalogText(startDesign(VIEW, SETTINGS).catalog, 'outline', false)
    expect(text).toMatch(/基本功[^\n]*：\n[\s\S]*investigate 調查/)
    expect(text).toMatch(/屬性[^\n]*：\n[\s\S]*intellect 智識/)
    expect(text).not.toContain('竄網、RAM')
  })
})

describe('不變式 3796：顯示的地點和實際一致；沒有地點的點補預設地點', () => {
  const doorOutline = (): DesignerOutline => {
    const o = json(OUTLINE)
    o.start = { kind: 'door', npc: 'npc_lian', block: '', facility: '', district: '', text: '阿蓮在門口攔住你。' }
    o.beats[0] = { ...o.beats[0]!, at: { where: 'npc', id: 'npc_lian', facility: '', floor: 0 }, who: ['npc_lian'], after: [] }
    return o
  }
  const assemble = (o: DesignerOutline) => (assembleQuest({ settings: SETTINGS, outline: o, nodes: NODES, rewards: [] }, new Set()).nodes as Rec[])

  it('door 開頭、一開始就開著的點又綁在找上門的人身上：不綁地點（人已經在門口）；後面的點照舊', () => {
    const nodes = assemble(doorOutline())
    expect(nodes[0]!.at).toBeUndefined()
    expect(nodes[2]!.at).toEqual({ where: 'npc', npc: 'npc_lian' })
    // 不是 door 開頭：照舊綁在人身上
    const o = doorOutline()
    o.start = { ...o.start, kind: 'npc' }
    expect(assemble(o)[0]!.at).toEqual({ where: 'npc', npc: 'npc_lian' })
    // door 開頭但綁的是別人：照舊
    const p = doorOutline()
    p.beats[0]!.at.id = 'npc_hebo'
    expect(assemble(p)[0]!.at).toEqual({ where: 'npc', npc: 'npc_hebo' })
  })

  it('沒有地點的點：沿用先做完的那一點，再沿用上一點，再用綁的人（who、場景對象）所在地，都沒有才空著', () => {
    const o = json(OUTLINE)
    const none = { where: '' as const, id: '', facility: '', floor: 0 }
    o.beats = [
      { ...o.beats[0]!, key: 'a', at: { ...o.beats[0]!.at }, after: [], who: [] },
      { ...o.beats[0]!, key: 'b', at: { where: 'site', id: 'st_tower9', facility: '', floor: 2 }, after: ['a'], who: [] },
      { ...o.beats[0]!, key: 'c', at: none, after: ['a'], who: [] }, // 沿用先做完的 a
      { ...o.beats[0]!, key: 'd', at: none, after: [], who: [] }, // 沒有 after：沿用上一點 c（也就是 a 的）
      { ...o.beats[0]!, key: 'e', at: none, after: [], who: [] },
    ]
    const places = resolvePlaces(o, [])
    expect(places[2]).toEqual(o.beats[0]!.at)
    expect(places[3]).toEqual(o.beats[0]!.at)
    expect(places[4]).toEqual(o.beats[0]!.at)
    // 第一點就沒有地點：綁的人
    const f = json(o)
    f.beats = [{ ...f.beats[0]!, key: 'x', at: none, after: [], who: ['npc_hebo'] }, { ...f.beats[0]!, key: 'y', at: none, after: [], who: [] }]
    expect(resolvePlaces(f, [])).toEqual([
      { where: 'npc', id: 'npc_hebo', facility: '', floor: 0 },
      { where: 'npc', id: 'npc_hebo', facility: '', floor: 0 },
    ])
    // 場景的對象
    const scene = { when: 'always' as const, nature: 'mutual', role: 'guest', partner: 'npc_lian', partner_gender: '' }
    const g = json(f)
    g.beats = [{ ...g.beats[0]!, key: 'x', who: [] }]
    expect(resolvePlaces(g, [{ ...NODES[2]!, key: 'x', scene }])[0]).toEqual({ where: 'npc', id: 'npc_lian', facility: '', floor: 0 })
    // 什麼都沒有：空著
    expect(resolvePlaces(g, [])[0]!.where).toBe('')
    expect(assemble({ ...g, beats: g.beats.map((b) => ({ ...b })) })[0]!.at).toBeUndefined()
  })

  it('組出來的任務點每一點都有 at（大綱至少有一個有地點時）；組好之後整條檢查沒有地點的錯', async () => {
    const fake = new FakeProvider()
    const { game } = newGame(fake)
    const o = json(OUTLINE)
    o.beats[1]!.at = { where: '', id: '', facility: '', floor: 0 }
    const d = await runRest(game, CTX, PACK, fromOutline(o))
    expect((d.quest!.nodes as Rec[]).every((n) => n.at !== undefined)).toBe(true)
    expect(designerProblems(CTX, PACK, d.quest!, d).filter((p) => p.problem.level === 'error')).toEqual([])
  })
})

describe('不變式 3797：點名名單只列已選區裡的人（沒選區列全部）', () => {
  it('designerPeopleChoices：沒選區是全部；選了區只有住在或出沒在那區的人；每一列有 id、名字', () => {
    const all = designerPeopleChoices(VIEW, [])
    const hive = designerPeopleChoices(VIEW, ['hive'])
    expect(all.length).toBeGreaterThan(100)
    expect(hive.length).toBeGreaterThan(0)
    expect(hive.length).toBeLessThan(all.length / 2)
    expect(hive.some((r) => r.id === 'npc_lian')).toBe(true)
    for (const r of hive) expect(all.map((x) => x.id)).toContain(r.id)
    expect(hive.every((r) => r.id !== '' && r.name !== '')).toBe(true)
    const two = designerPeopleChoices(VIEW, ['hive', 'oldport'])
    expect(two.length).toBeGreaterThan(hive.length)
    expect(designerPeopleChoices(VIEW, ['no_such_district'])).toEqual([])
  })

  it('名單和起草用的目錄是同一個規則：目錄的 npcs（挑區的人）都在名單裡', () => {
    const d = startDesign(VIEW, { ...SETTINGS, people: [] })
    const ids = designerPeopleChoices(VIEW, ['hive']).map((r) => r.id)
    for (const n of d.catalog.npcs) expect(ids).toContain(n.id)
  })
})
