// 0dr（dev/work/0dr-opening-anchor-merged.md；dev/adr/0095 補充；0dl 與測試 session 的截圖查到）：自己有一段正文的那一則不是「併進上一條」。不變式 2923。
// 1. Game.textInfo 的 merged 是「這一份沒有算新的一樓、併進上一樓」；沒有任務鏈的報告一律是 true（系統紀錄的 status 是 none，畫面不標）。
//    兩種沒有任務鏈、卻有自己一段正文的報告因此被畫面標出「併進上一條」：
//    - 開場白的錨（建角那一則 creation.commit；正文寫回它、其餘記在 narration.covers）：AI 開著時 status 是 written／writing／missing。
//    - 介面舊路徑（stores/game.ts 的 addLog → stores/engine.ts 的 commit）提交的 ui.legacy：narration.text 是一句固定句（建角畫面的
//      「露，24 歲，……故事從蜂巢四號塔的單位開始。」、收回時的「這一段經歷被收回了……」），status 是 written。
// 2. 判斷：status 是 written、writing、missing 的那一份（自己有一段正文、正在寫、或本來要寫而沒寫成）merged 一律 false：它是獨立的一段。
//    其餘照舊：日常、同一個地方的走動、輿論戰的一步這類沒有正文的（quiet）照樣 true、照樣標；系統紀錄（none）照樣 true、畫面不標。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Report, ReportDraft } from '../../src'
import { Game } from '../../src'
import { CORE_PACK, PROMPT_DEFAULTS, RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { exitDraft } from '../../src/features/home'
import { acceptIntro } from '../../src/features/quest'
import { breathBlock, breathDraft } from '../../src/features/rest'
import type { FakeProviderOpts } from '../../src/shell/ai/fakeProvider'
import { FakeProvider } from '../../src/shell/ai/fakeProvider'
import { OPENING_MODE } from '../../src/shell/opening'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }

const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
function draftFor(g: Game): CreationDraft {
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
  const o = g.k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin: 'hive', background: '在四號塔長大。', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}

/** 正式包的一局（蜂巢出身建角開局）。ai 預設開著；AI 關給 { ai: 0 }。 */
function formalGame(seed: number, o: { ai?: Record<string, unknown>; fake?: FakeProviderOpts } = {}): { g: Game; fake: FakeProvider } {
  const fake = new FakeProvider(o.fake ?? {})
  let tick = 0
  const g = new Game({
    features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true,
    ai: o.ai ?? { ai: 1 }, fakeProvider: fake, promptDefaults: PROMPT_DEFAULTS, now: () => (tick += 10), idleTimeoutMs: 200,
  } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  return { g, fake }
}

const anchorOf = (g: Game): Report => g.state.reports.find((r) => r.action === 'creation.commit')!
/** 每一份報告（照順序）的 action 與 merged；錨另外驗，這裡略過有 covers 的那一份 */
const mergedOfRest = (g: Game): Array<[string, boolean | undefined]> =>
  g.state.reports.filter((r) => r.narration?.covers === undefined && r.action !== 'creation.commit').map((r) => [r.action ?? '', g.textInfo(r.id)?.merged])

describe('0dr 開場白的錨：textInfo.merged 是 false（錨是開場白本身，不是併進上一條）', () => {
  it('寫好了：錨 written、merged false、沒有 coveredBy；併進來的那幾則 merged 和 AI 關時一樣', async () => {
    const { g } = formalGame(3)
    await g.textIdle()
    const anchor = anchorOf(g)
    expect(anchor.narration?.covers?.mode).toBe(OPENING_MODE)
    expect(g.textInfo(anchor.id)).toMatchObject({ status: 'written', merged: false })
    expect(g.textInfo(anchor.id)?.coveredBy).toBeUndefined()
    const off = formalGame(3, { ai: { ai: 0 } })
    expect(mergedOfRest(g)).toEqual(mergedOfRest(off.g))
    // 併進來的那幾則沒有任務鏈：照舊 true（畫面本來就因 coveredBy 不另列它們）
    for (const id of anchor.narration!.covers!.reports) expect(g.textInfo(id)?.merged, id).toBe(true)
  })

  it('AI 關：建角那一份沒有 covers，不是錨；照舊是系統紀錄（none、merged true），畫面不標', async () => {
    const { g } = formalGame(3, { ai: { ai: 0 } })
    await g.textIdle()
    const anchor = anchorOf(g)
    expect(anchor.narration?.covers).toBeUndefined()
    expect(g.textInfo(anchor.id)).toMatchObject({ status: 'none', merged: true })
  })

  it('正在寫：錨 writing、merged false；其餘已經併進去（coveredBy 是錨）', () => {
    let release!: () => void
    const hold = new Promise<void>((r) => { release = r })
    const { g } = formalGame(3, { fake: { byTask: { narrate: [{ text: '寫到一半的開場。', hold }] } } })
    const anchor = anchorOf(g)
    expect(g.textInfo(anchor.id)).toMatchObject({ status: 'writing', merged: false })
    for (const id of anchor.narration!.covers!.reports) expect(g.textInfo(id)?.coveredBy, id).toBe(anchor.id)
    release()
    return g.textIdle()
  })

  it('寫失敗：錨 missing 也是 merged false（記了 covers 就是開場白的錨，可以重寫）；其餘一則一則照舊，merged 和 AI 關時一樣', async () => {
    const { g } = formalGame(3, { fake: { byTask: { narrate: [{ error: { kind: 'auth' } }] } } })
    await g.textIdle()
    const anchor = anchorOf(g)
    expect(g.textInfo(anchor.id)).toMatchObject({ status: 'missing', merged: false })
    for (const r of g.state.reports) expect(g.textInfo(r.id)?.coveredBy, r.action).toBeUndefined()
    const off = formalGame(3, { ai: { ai: 0 } })
    expect(mergedOfRest(g)).toEqual(mergedOfRest(off.g))
  })

  it('寫到一半存檔、讀回來：錨 missing、merged false', async () => {
    let release!: () => void
    const hold = new Promise<void>((r) => { release = r })
    const { g } = formalGame(3, { fake: { byTask: { narrate: [{ text: '寫到一半的開場。', hold }] } } })
    const saved = g.save('manual', 't')
    release()
    await g.textIdle()
    expect(g.load(saved)).toBeNull()
    expect(g.textInfo(anchorOf(g).id)).toMatchObject({ status: 'missing', merged: false })
  })

  it('開場白之後的任務鏈報告照舊：出門、門口那一幕選「接下來」，每一份的 merged 和 AI 關時一樣', async () => {
    const on = formalGame(3)
    const off = formalGame(3, { ai: { ai: 0 } })
    for (const { g } of [on, off]) {
      await g.textIdle()
      expect((await g.commitNarrated(exitDraft(g.k, g.state), { mode: 'new' })).status).toBe('applied')
      expect((await g.commitNarrated(acceptIntro(g.k, g.state), { mode: 'new' })).status).toBe('applied')
      await g.textIdle()
    }
    const rest = mergedOfRest(on.g)
    expect(rest.map(([a]) => a)).toContain('quest.start')
    expect(rest).toEqual(mergedOfRest(off.g))
  })
})

describe('0dr 判斷的依據：自己有一段正文（written、writing、missing）的那一份不算併進上一條（最小資料）', () => {
  const bare = (action: string, extra: Partial<ReportDraft> = {}): ReportDraft => ({
    kind: 'downtime', action, location: {}, party: [], timeline: [{ layer: 'meat', text: `${action} 的經過` }], changes: [],
    outcome: { result: 'ok', summary: `${action}。` }, narration: { results: [`${action} 的結果`] }, ...extra,
  })
  const cover = (g: Game, report: string, reports: string[]): void => g.k.changes.applyAll(g.state, [{ op: 'narration', report, covers: { mode: OPENING_MODE, reports } } as never])

  it('沒有任務鏈的系統紀錄本來是 merged true；記上 covers 之後（本來要寫：missing）是 false，covers 列的那幾則照舊 true', () => {
    const { game: g } = makeGame()
    for (const a of ['a', 'b', 'c']) g.commit(bare(`test.${a}`, { kind: 'system' }))
    const ids = g.state.reports.slice(-3).map((r) => r.id)
    expect(ids.map((id) => g.textInfo(id)?.merged)).toEqual([true, true, true])
    cover(g, ids[0]!, [ids[1]!, ids[2]!])
    expect(ids.map((id) => g.textInfo(id)?.merged)).toEqual([false, true, true])
    // 沒有正文、也沒在寫：本來要寫、沒寫成（missing），一樣是錨
    expect(g.textInfo(ids[0]!)?.status).toBe('missing')
  })

  it('任務鏈的報告：沒有 covers 時照樓層（寫正文的一樓 false、日常併進上一樓 true）；記了 covers 的那一份本來要寫（missing），false', async () => {
    const { game: g } = makeGame({ features: allFeatures(), content: [CORE_PACK], fake: true } as never)
    await g.commitNarrated(bare('toy.first'), { mode: 'new' })
    await g.textIdle()
    const first = g.state.reports.at(-1)!
    await g.commitNarrated(bare('rest.breath'), { mode: 'new' })
    const daily = g.state.reports.at(-1)!
    g.commit(bare('toy.system', { kind: 'system' }))
    const sys = g.state.reports.at(-1)!
    expect([first, daily, sys].map((r) => g.textInfo(r.id)?.merged)).toEqual([false, true, true])
    cover(g, daily.id, [sys.id])
    expect(g.textInfo(daily.id)).toMatchObject({ merged: false, chain: 'daily' })
    expect(g.textInfo(first.id)?.merged).toBe(false)
    expect(g.textInfo(sys.id)?.merged).toBe(true)
  })
})

describe('0dr 追加：帶固定正文的系統紀錄（介面舊路徑的 ui.legacy）不算併進上一條；沒有正文的照舊', () => {
  const bare = (action: string, extra: Partial<ReportDraft> = {}): ReportDraft => ({
    kind: 'downtime', action, location: {}, party: [], timeline: [{ layer: 'meat', text: `${action} 的經過` }], changes: [],
    outcome: { result: 'ok', summary: `${action}。` }, narration: { results: [`${action} 的結果`] }, ...extra,
  })
  /** 介面的 stores/engine.ts commit 交的那一種（addLog：kind system、action ui.legacy、正文是畫面給的固定句、沒有任務鏈） */
  const legacy = (text: string): ReportDraft => ({
    kind: 'system', action: 'ui.legacy', location: { facility: '蜂巢四號塔的單位' }, party: [], timeline: [], changes: [],
    outcome: { result: 'ok', summary: text }, narration: { text },
  })

  it('ui.legacy 帶固定正文：written、merged false；不帶正文的系統紀錄照舊 none、merged true', () => {
    const { game: g } = makeGame()
    g.commit(legacy('露，24 歲，巨型公寓裡長大的孩子，現在是大人了。故事從蜂巢四號塔的單位開始。'))
    const own = g.state.reports.at(-1)!
    g.commit(bare('test.plain', { kind: 'system', narration: { results: ['一行結果。'] } }))
    const plain = g.state.reports.at(-1)!
    expect(own.chain).toBeUndefined()
    expect(g.textInfo(own.id)).toMatchObject({ status: 'written', merged: false })
    expect(g.textInfo(plain.id)).toMatchObject({ status: 'none', merged: true })
  })

  it('本來就該標的照舊：日常（quiet）merged true；寫正文的一樓 false；AI 關時套用的（off）照樓層；系統紀錄（none）true', async () => {
    const on = makeGame({ features: allFeatures(), content: [CORE_PACK], fake: true } as never).game
    await on.commitNarrated(bare('toy.first'), { mode: 'new' })
    await on.textIdle()
    const first = on.state.reports.at(-1)!
    await on.commitNarrated(bare('rest.breath'), { mode: 'new' })
    const daily = on.state.reports.at(-1)!
    on.commit(bare('toy.system', { kind: 'system' }))
    const sys = on.state.reports.at(-1)!
    expect(on.textInfo(first.id)).toMatchObject({ status: 'written', merged: false })
    expect(on.textInfo(daily.id)).toMatchObject({ status: 'quiet', merged: true })
    expect(on.textInfo(sys.id)).toMatchObject({ status: 'none', merged: true })
    const off = makeGame({ features: allFeatures(), content: [CORE_PACK] } as never).game
    await off.commitNarrated(bare('toy.first'), { mode: 'new' })
    expect(off.textInfo(off.state.reports.at(-1)!.id)).toMatchObject({ status: 'off', merged: false })
    await off.commitNarrated(bare('rest.breath'), { mode: 'new' })
    expect(off.textInfo(off.state.reports.at(-1)!.id)).toMatchObject({ status: 'quiet', merged: true })
  })

  it('日常那一份後來照意圖重寫出一段正文：它有了自己的一段，merged 跟著變 false（判斷看正文，不看鏈）', async () => {
    const { game: g } = makeGame({ features: allFeatures(), content: [CORE_PACK], fake: true } as never)
    await g.commitNarrated(bare('toy.first'), { mode: 'new' })
    await g.textIdle()
    await g.commitNarrated(bare('rest.breath'), { mode: 'new' })
    const daily = g.state.reports.at(-1)!
    expect(g.textInfo(daily.id)).toMatchObject({ status: 'quiet', merged: true })
    expect((await g.moreText(daily.id, { mode: 'rewrite', direction: '寫成一小段。' })).status).toBe('applied')
    expect(g.textInfo(daily.id)).toMatchObject({ status: 'written', merged: false, chain: 'daily' })
  })

  it('正式包：門口那一幕選「接下來」（quest.start）written、merged false；接著喘口氣（日常）照舊 quiet、merged true（併進 quest.start 那一樓）', async () => {
    const { g } = formalGame(3)
    await g.textIdle()
    expect((await g.commitNarrated(exitDraft(g.k, g.state), { mode: 'new' })).status).toBe('applied')
    expect((await g.commitNarrated(acceptIntro(g.k, g.state), { mode: 'new' })).status).toBe('applied')
    await g.textIdle()
    const start = g.state.reports.find((r) => r.action === 'quest.start')!
    expect(g.textInfo(start.id)).toMatchObject({ status: 'written', merged: false })
    expect(breathBlock(g.k, g.state)).toBeNull()
    expect((await g.commitNarrated(breathDraft(g.k, g.state), { mode: 'new' })).status).toBe('applied')
    const breath = g.state.reports.at(-1)!
    expect(g.textInfo(breath.id)).toMatchObject({ status: 'quiet', merged: true, chain: 'daily' })
  })
})
