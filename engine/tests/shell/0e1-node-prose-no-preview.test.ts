// 0e1（dev/work/0e1-node-prose-no-preview.md；dev/adr/0101；待修 0e1，測試 session N4）：任務點的正文只寫這一步發生的事。不變式 2933～2935。
// 真 AI 重驗 0dn：第一週 ④「第一場內海的仗」選「下去打」那一則 quest.node 的正文已經寫成潛下去、在子網裡走（④a 開戰那一則的事）。
// 查到的原因（請求裡沒有 ④a 的標題或本文，沒選的選項也不送）：
//   a. 程式組的那一句是「第一場內海的仗：做完了。」——摘要與 timeline 說仗打完了；
//   b. <story> 的任務點本文在講接下來的仗，請求裡沒有一處說「仗是下一步的事」。
// 修法（通用，不對這條線寫特例）：
//   1. 選了選項而結果沒寫字：那一句改成「<任務點>：選了「<選項>」。」（戰鬥、委託交回的結算照舊「做完了」）；摘要不再重複選項。
//   2. 這一步開出來的下一個任務點（結算前做不了、結算後做得了；最多 3 個）放草稿的 narration.next → 寫正文的 <report> 的 next；
//      system 的 next 段（NEXT_RULE）說：只寫到這一步本身為止，next 的事不寫它發生、不寫主角朝它動身。續寫、重寫照報告帶同一份。
// 組 1：正式包的第一週 ④。組 2：測試自帶的最小資料。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ContentEntry, ContentPack, Feature, ReportDraft } from '../../src'
import { Game, toMinutes } from '../../src'
import { PROMPT_DEFAULTS, RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { QUEST_ACTIVITY, actNode, openNode, questFeature } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { NEXT_NODES_MAX, nextStory } from '../../src/features/quest/run'
import { arrive } from '../../src/features/world'
import { FakeProvider, inputOf, sectionOf } from '../../src/shell/ai/fakeProvider'
import { NEXT_RULE } from '../../src/shell/ai/freeAction'
import { narrateInputOf } from '../../src/shell/narrated'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>
type ReqReport = { summary?: string; timeline?: string[]; next?: string[] }

const NARRATE_JSON = JSON.parse(readFileSync(fileURLToPath(new URL('../../data/prompts/tasks/narrate.json', import.meta.url)), 'utf8')) as { sections: Record<string, unknown> }

// ---- 組 1：正式包 ----

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const week1 = FORMAL.content.quest?.find((q) => q.id === 'org_week1')
const node4 = (week1?.nodes as Rec[] | undefined)?.find((n) => n.id === '4')
const node4a = (week1?.nodes as Rec[] | undefined)?.find((n) => n.id === '4a')
const hasWeek4 = !!node4 && !!node4a && (node4.options as Rec[]).some((o) => o.label === '下去打')

const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
/** 歡場出身（有橋，選得到「下去打」；同測試 session 的重驗）。 */
function draftFor(g: Game, origin: string): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const o = g.k.content.get<ContentEntry & { favor?: { choose_one?: string[] } }>('origin', origin)
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}

function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}

/** 正式包的一局（假的服務商自動回答、預設的提示詞組、AI 開著）：歡場出身，第一週寫成 ①～③ 做完，開 ④ 的視窗。 */
async function atWeek4(seed: number): Promise<{ g: Game; fake: FakeProvider }> {
  const fake = new FakeProvider()
  let tick = 0
  const g = new Game({
    features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true,
    ai: { ai: 1 }, fakeProvider: fake, promptDefaults: PROMPT_DEFAULTS, now: () => (tick += 10), idleTimeoutMs: 200,
  } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g, 'pleasure')) })
  await g.textIdle()
  clearEvents(g)
  g.commit(arrive(g.k, g.state, g.state.location.block!))
  clearEvents(g)
  const store = readStore(g.state)
  delete store.window
  delete store.intro
  store.active.org_week1 = { since: toMinutes(g.state.time), via: 'test', nodes: { 1: 'done', 2: 'done', 3: 'done' }, picks: {}, clocks: {}, picked: {} } as never
  g.commit({ kind: 'system', action: 'test.quest', location: { ...g.state.location }, party: [], timeline: [], changes: [storeChange(store) as never], outcome: { result: 'ok', summary: '（繞過）第一週做到 ③。' } })
  g.launch(QUEST_ACTIVITY, { quest: 'org_week1', node: '4' })
  await g.textIdle()
  return { g, fake }
}

describe.skipIf(!hasWeek4)('0e1 正式包：第一週 ④ 選「下去打」', () => {
  it('摘要與 timeline 寫「選了「下去打」」，不寫「做完了」；next 是 ④a（開戰那一點），<story> 沒有 ④a', async () => {
    const { g, fake } = await atWeek4(7)
    const d = actNode(g.k, g.state, '下去打')
    const title = String(node4!.title)
    expect(d.outcome.summary).toBe(`${title}：選了「下去打」。`)
    expect(d.outcome.summary).not.toContain('做完了')
    expect(d.timeline.map((b) => b.text)).toContain(`${title}：選了「下去打」。`)
    expect(d.narration?.next).toHaveLength(1)
    expect(d.narration!.next![0]).toMatch(new RegExp(`^任務「${String(week1!.title).replace(/[()（）]/g, '.')}」的下一個任務點「${String(node4a!.title)}」`))
    // 走玩家的路寫正文
    fake.requests.length = 0
    const r = await g.commitNarrated(d, { mode: 'new' })
    expect(r.status, r.reason).toBe('applied')
    await g.textIdle()
    const req = fake.requestsFor('narrate').find((q) => inputOf<{ report?: Rec }>(q).report?.action === 'quest.node')!
    expect(req).toBeDefined()
    const report = inputOf<{ report: ReqReport }>(req).report
    expect(report.summary).not.toContain('做完了')
    expect(report.next).toEqual(d.narration!.next)
    // 下一點只在 next（<report>），不在玩家讀過的 <story>
    expect(sectionOf(req, 'story')).not.toContain(String(node4a!.title))
    expect(sectionOf(req, 'report')).toContain(String(node4a!.title))
    expect(req.system).toContain(NEXT_RULE)
    // 報告上留著（續寫、重寫照報告重組）
    const rep = g.state.reports.find((x) => x.action === 'quest.node')!
    expect(rep.narration?.next).toEqual(d.narration!.next)
  })
})

// ---- 組 2：最小資料 ----

const INERT = { validate: () => [] as string[] }
const STUBS: Feature = {
  id: 'e1_stubs',
  install(k) {
    for (const kind of ['block', 'district']) k.content.defineKind({ kind, owner: 'e1_stubs', ...INERT })
  },
}
const SUPPORT = {
  id: 'e1_support',
  content: { block: [{ id: 'blk_home', name: '老街' }], district: [{ id: 'd_old', name: '舊城' }] },
} as unknown as ContentPack

const HOME = { where: 'block', block: 'blk_home' }
const QUEST: Rec = {
  id: 'fx_e1', title: '測試線', summary: '一條測試用的線。', line: 'fixer', start: { kind: 'block', block: 'blk_home' },
  nodes: [
    {
      id: 'a', title: '第一場仗', kind: 'choice', at: HOME, text: '中間人說子網裡還有一份帳，有橋的話你下去打。',
      options: [
        { label: '下去打', success: { set_flags: ['fx_e1_net'] } },
        { label: '在旁邊看', text: '你拉了張椅子坐下。', success: { set_flags: ['fx_e1_watch'], text: '你看著中間人接上線' } },
        { label: '算了', success: { complete: 'good' } },
      ],
    },
    { id: 'b', title: '第一場仗：下去打', kind: 'story', at: HOME, requires: { flags: ['fx_e1_net'] }, text: '你接上線，下到子網的第二層。', success: { text: '帳拿到了。' } },
    { id: 'c', title: '第一場仗：在旁邊看', kind: 'story', at: HOME, requires: { flags: ['fx_e1_watch'] }, text: '中間人自己下去。', success: { text: '他回來了。' } },
    { id: 'd', title: '一直開著的', kind: 'story', at: HOME, success: { text: '隨時都能做。' } },
  ],
  endings: [{ id: 'good', title: '好結局' }],
}

function rig(q: Rec = QUEST) {
  const content = [SUPPORT, { id: 'e1_quests', content: { quest: [q] } } as unknown as ContentPack]
  const t = makeGame({ features: [STUBS, questFeature], content, fake: true })
  const g = t.game
  g.state.location = { district: 'd_old', block: 'blk_home' } as never
  const r = g.k.effects.resolve([{ kind: 'start_quest', quest: q.id }], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
  expect(r.errors).toEqual([])
  g.commit({ kind: 'event', action: 'event.test', location: {}, party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: '測試' } })
  return { g, fake: t.fake! }
}

const act = (g: Game, node: string, option?: string): ReportDraft => {
  g.launch(QUEST_ACTIVITY, { quest: 'fx_e1', node })
  return actNode(g.k, g.state, option)
}

describe('0e1 最小資料：程式組的那一句與 narration.next', () => {
  it('選了選項、結果沒寫字：那一句是「<任務點>：選了「<選項>」。」、摘要不重複選項；next 只有這一步開出來的 b（c 沒開、d 本來就開著）', () => {
    const { g } = rig()
    const d = act(g, 'a', '下去打')
    expect(d.outcome.summary).toBe('第一場仗：選了「下去打」。')
    expect(d.timeline.map((b) => b.text)).toContain('第一場仗：選了「下去打」。')
    expect(d.narration?.next).toEqual(['任務「測試線」的下一個任務點「第一場仗：下去打」：你接上線，下到子網的第二層。'])
    // 玩家讀過的字（0cn）照舊：任務點與選了的選項，不放程式組的那一句、不放下一點
    expect(d.narration?.story).toEqual(['任務「測試線」的任務點「第一場仗」：中間人說子網裡還有一份帳，有橋的話你下去打。', '你選了「下去打」'])
  })

  it('結果有寫字：照舊（選項、結果那一句）；next 換成 c', () => {
    const { g } = rig()
    const d = act(g, 'a', '在旁邊看')
    expect(d.outcome.summary).toBe('在旁邊看。你看著中間人接上線。')
    expect(d.narration?.next).toEqual(['任務「測試線」的下一個任務點「第一場仗：在旁邊看」：中間人自己下去。'])
  })

  it('走到結局：沒有 next（線不在進行中）', () => {
    const { g } = rig()
    const d = act(g, 'a', '算了')
    expect(d.narration?.next).toBeUndefined()
  })

  it('敘事點（story，開了就結算）：照舊是資料的字；沒有新開的點就沒有 next，開出新的點時有', () => {
    const q: Rec = { ...QUEST, nodes: [...QUEST.nodes, { id: 'e', title: '轉場', kind: 'story', at: HOME, text: '中間人打電話來。', success: { set_flags: ['fx_e1_net'], text: '他說今晚就下去' } }] }
    const { g } = rig(q)
    const d = openNode(g.k, g.state, 'fx_e1', 'd')
    expect(d.outcome.summary).toContain('隨時都能做。')
    expect(d.narration?.next).toBeUndefined()
    const e = openNode(g.k, g.state, 'fx_e1', 'e')
    expect(e.narration?.next).toEqual(['任務「測試線」的下一個任務點「第一場仗：下去打」：你接上線，下到子網的第二層。'])
  })

  it('一次開出很多點：最多 NEXT_NODES_MAX 個，照資料的順序；沒寫字的只有名字', () => {
    const many = Array.from({ length: NEXT_NODES_MAX + 2 }, (_, i) => ({ id: `m${i}`, title: `後面${i}`, kind: 'story', at: HOME, requires: { flags: ['fx_e1_net'] }, ...(i === 0 ? {} : { text: `第${i}件。` }), success: { text: '好。' } }))
    const q: Rec = { ...QUEST, nodes: [QUEST.nodes[0], ...many] }
    const { g } = rig(q)
    const d = act(g, 'a', '下去打')
    expect(d.narration?.next).toHaveLength(NEXT_NODES_MAX)
    expect(d.narration!.next![0]).toBe('任務「測試線」的下一個任務點「後面0」')
    expect(d.narration!.next![1]).toBe('任務「測試線」的下一個任務點「後面1」：第1件。')
  })

  it('nextStory：線不在進行中是空的；只讀（不改兩份狀態）', () => {
    const { g } = rig()
    const entry = g.k.content.get('quest', 'fx_e1') as never
    const before = JSON.stringify(g.state)
    expect(nextStory(g.k, g.state, g.state, entry, 'a')).toEqual([])
    expect(JSON.stringify(g.state)).toBe(before)
    const store = readStore(g.state)
    delete store.active.fx_e1
    const gone = { ...g.state, ext: { ...g.state.ext } }
    g.k.changes.applyAll(gone as never, [storeChange(store) as never])
    expect(nextStory(g.k, g.state, gone as never, entry, 'a')).toEqual([])
  })
})

describe('0e1 最小資料：寫正文的請求', () => {
  it('<report> 有 next（<input> 也有同一份）；system 有 NEXT_RULE；沒有 next 的草稿沒有這個鍵', async () => {
    const { g, fake } = rig()
    const d = act(g, 'a', '下去打')
    fake.requests.length = 0
    expect((await g.commitNarrated(d, { mode: 'new' })).status).toBe('applied')
    await g.textIdle()
    const req = fake.requestsFor('narrate')[0]!
    expect(inputOf<{ report: ReqReport }>(req).report.next).toEqual(d.narration!.next)
    expect(sectionOf(req, 'report')).toContain('「第一場仗：下去打」')
    expect(req.system).toContain(NEXT_RULE)
    const plain: ReportDraft = { kind: 'social', action: 'toy.x', location: {}, party: [], timeline: [{ layer: 'meat', text: '一件事。' }], changes: [], outcome: { result: 'ok', summary: '一件事。' }, narration: { results: [] } }
    expect('next' in narrateInputOf(g.k, g.state, plain, 'new').report).toBe(false)
    expect('next' in narrateInputOf(g.k, g.state, { ...plain, narration: { results: [], next: ['', ' '] } }, 'new').report).toBe(false)
  })

  it('續寫（moreText continue）照報告重組，帶同一份 next', async () => {
    const { g, fake } = rig()
    const d = act(g, 'a', '下去打')
    await g.commitNarrated(d, { mode: 'new' })
    await g.textIdle()
    const rep = g.state.reports.find((x) => x.action === 'quest.node')!
    expect(rep.narration?.text).toBeTruthy()
    fake.requests.length = 0
    const r = await g.moreText(rep.id, { mode: 'continue' })
    expect(r.status).not.toBe('refused')
    await g.textIdle()
    const req = fake.requestsFor('narrate')[0]!
    expect(inputOf<{ report: ReqReport }>(req).report.next).toEqual(d.narration!.next)
  })
})

describe('0e1 提示詞', () => {
  it('NEXT_RULE 說只寫到這一步本身為止、不寫主角朝 next 動身；舉例有任務的下一個任務點；預設資料的 next 段是同一句', () => {
    expect(NEXT_RULE).toContain('只寫到這一步本身為止')
    expect(NEXT_RULE).toContain('不寫主角朝它動身')
    expect(NEXT_RULE).toContain('任務的下一個任務點')
    expect(NEXT_RULE).toContain('最多留下一點跡象')
    expect(NARRATE_JSON.sections.next).toBe(NEXT_RULE)
  })

  it('預設資料的版本是 0.3.16 以上', () => {
    const [a, b, c] = PROMPT_DEFAULTS.version.split('.').map(Number)
    expect(a! * 1_000_000 + b! * 1000 + c!).toBeGreaterThanOrEqual(3016)
  })
})
