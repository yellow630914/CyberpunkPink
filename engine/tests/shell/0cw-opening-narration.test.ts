// 0cw（dev/work/0cw-opening-narration.md；dev/adr/0095；使用者 2026-12-10）：開局連續跳出的幾則日誌合成一份開場白，交給 AI 寫一段開場正文。不變式 2903。
// 1. 開局（Game.newGame 的 setup）提交的報告（建角、出身帶來的夥伴進名冊、進門……）合成一份寫正文的請求（模式 opening）：
//    <report> 的摘要與 timeline 是那幾份照順序接起來的，<results> 是它們的定案結果；<story> 是功能經掛點 narrate.opening 補的
//    「玩家在建角畫面讀過與自己寫的字」（出身的一句話、背景原樣）；<report> 的 next 是「下一步才會遇到、還沒發生的事」（出門會彈出的出身線開頭那一幕）；
//    people 是主角、那幾份的當事人與對象（relate.cast：進名冊的夥伴）與掛點補的人（門口找你的人 start.npc）。
// 2. 正文寫回第一份（錨：建角那一份），其餘記在錨的 narration.covers（{ mode: 'opening', reports }）；畫面在錨有正文時把它們併進這一則。
// 3. AI 關、寫正文關、沒有服務商：什麼都不做（報告和以前逐位元組相同）；寫失敗：沒有正文，日誌照現在顯示，可以重寫（重寫照樣是開場白）。
// 4. 門口相遇選「接下來」照 0cn 另有一份寫正文；開場白只帶它的字當 next，不寫它發生。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Feature, GameState, Kernel, Report } from '../../src'
import { Game, archiveEntryOf } from '../../src'
import { PROMPT_DEFAULTS, RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { exitDraft } from '../../src/features/home'
import { acceptIntro, introView, questOpening, skipIntro } from '../../src/features/quest'
import type { AiRequest } from '../../src/shell/ai/provider'
import type { FakeProviderOpts } from '../../src/shell/ai/fakeProvider'
import { FakeProvider, inputOf, requestReport, sectionOf } from '../../src/shell/ai/fakeProvider'
import { NARRATE_MODES, NEXT_RULE, STORY_RULE } from '../../src/shell/ai/freeAction'
import { OPENING_ACTION, OPENING_MODE, openingAnswers, openingInputOf, openingReports } from '../../src/shell/opening'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>
type Person = { id: string; name: string }
type ReqReport = { action?: string; summary?: string; timeline?: string[]; people?: Person[]; next?: string[] }

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const HIVE_DOOR = (FORMAL.content.quest!.find((q) => q.id === 'org_hive')!.start as Rec).text as string
const HIVE_LINE = (FORMAL.content.origin!.find((o) => o.id === 'hive')! as Rec).line as string
/** 玩家寫的背景：原樣進請求（最高準則：不為審核處理玩家寫的字；標點、符號、看起來像標記的字都不動）。 */
const BACKGROUND = '在四號塔長大，欠阿蓮三頓飯。*不改* <原樣> #1 🙂'

const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
function draftFor(g: Game, origin: string, background: string | undefined): CreationDraft {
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
  const o = g.k.content.get('origin', origin) as { favor?: { choose_one?: string[] } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin, ...(background !== undefined ? { background } : {}), ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}

/** 正式包加上 org_hive 的找你的人（start.npc：阿蓮；正式包重建之前測試自己補，同 0cn）。 */
function withLian(): Record<string, Rec[]> {
  const c = JSON.parse(JSON.stringify(FORMAL.content)) as Record<string, Rec[]>
  c.quest!.find((q) => q.id === 'org_hive')!.start.npc = 'npc_lian'
  return c
}

/** 找你的人拿掉的一份（正式包重建後 org_hive 已寫了阿蓮；驗「沒寫」那條路）。 */
function withoutLian(): Record<string, Rec[]> {
  const c = JSON.parse(JSON.stringify(FORMAL.content)) as Record<string, Rec[]>
  delete c.quest!.find((q) => q.id === 'org_hive')!.start.npc
  return c
}

interface FormalOpts { ai?: Record<string, unknown>; fake?: FakeProviderOpts; content?: Record<string, Rec[]>; background?: string | undefined; setup?: boolean; origin?: string }

/** 正式包的一局（建角開局）。ai 預設開著（{ ai: 1 }）；AI 關給 { ai: 0 }。 */
function formalGame(seed: number, o: FormalOpts = {}): { g: Game; fake: FakeProvider } {
  const fake = new FakeProvider(o.fake ?? {})
  let tick = 0
  const g = new Game({
    features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: o.content ?? withLian() }] as never, strict: true,
    ai: o.ai ?? { ai: 1 }, fakeProvider: fake, promptDefaults: PROMPT_DEFAULTS, now: () => (tick += 10), idleTimeoutMs: 200,
  } as never)
  const bg = 'background' in o ? o.background : BACKGROUND
  if (o.setup === false) g.newGame({ seed })
  else g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g, o.origin ?? 'hive', bg)) })
  return { g, fake }
}

const narrates = (fake: FakeProvider): AiRequest[] => fake.requestsFor('narrate')
const reqReport = (req: AiRequest): ReqReport => requestReport<ReqReport>(req)
const byAction = (g: Game, action: string): Report[] => g.state.reports.filter((r) => r.action === action)
/** 報告去掉錨（建角那一份）上開場白寫的東西（正文、併進來的報告、用量、思考），比「其他都沒變」用。 */
function withoutOpening(reports: readonly Report[]): unknown {
  return JSON.parse(JSON.stringify(reports), (key, v) => {
    if (key !== 'narration' || typeof v !== 'object' || v === null) return v
    const { text: _t, covers: _m, usage: _u, thinking: _th, uncovered: _uc, ...rest } = v as Rec
    return Object.keys(rest).length > 0 ? rest : undefined
  })
}

describe('0cw 正式包：開局的幾則日誌合成一份開場白', () => {
  it('AI 關：沒有請求，報告沒有正文、沒有 covers；日誌照以前（建角、兩位夥伴進名冊與配裝、進門）', async () => {
    const { g, fake } = formalGame(3, { ai: { ai: 0 } })
    await g.textIdle()
    expect(fake.requests).toEqual([])
    expect(g.state.reports.map((r) => r.action)).toEqual(['game.new', 'creation.commit', 'roster.join', 'gear.kit', 'roster.join', 'gear.kit', 'roster.fixer_known', 'home.enter'])
    for (const r of g.state.reports) {
      expect(r.narration?.text, r.action).toBeUndefined()
      expect(r.narration?.covers, r.action).toBeUndefined()
    }
    expect(g.textInfo(byAction(g, 'creation.commit')[0]!.id)?.status).toBe('none')
    for (const r of g.state.reports) expect(g.textInfo(r.id)?.coveredBy, r.action).toBeUndefined()
    expect(g.liveTexts()).toEqual([])
  })

  it('寫正文關掉（narrate: false）、或沒有建角的開局：一樣什麼都不做', async () => {
    const off = formalGame(3, { ai: { ai: 1, narrate: false } })
    await off.g.textIdle()
    expect(narrates(off.fake)).toEqual([])
    expect(off.g.state.reports.some((r) => r.narration?.covers !== undefined)).toBe(false)
    const bare = formalGame(3, { setup: false })
    await bare.g.textIdle()
    expect(narrates(bare.fake)).toEqual([])
  })

  it('AI 開：開局只有一份寫正文的請求（模式 opening），帶每一則日誌的字、出身的一句話與玩家寫的背景（原樣）、出門會遇到的事', async () => {
    const { g, fake } = formalGame(3)
    await g.textIdle()
    const reqs = narrates(fake)
    expect(reqs).toHaveLength(1)
    const req = reqs[0]!
    expect(sectionOf(req, 'mode')).toBe(`${OPENING_MODE}：${NARRATE_MODES[OPENING_MODE]}`)
    const rep = reqReport(req)
    expect(rep.action).toBe(OPENING_ACTION)
    // 每一則日誌的字都在摘要裡（照順序）
    const covered = g.state.reports.filter((r) => r.action !== 'game.new')
    let at = -1
    for (const r of covered) {
      const i = rep.summary!.indexOf(r.outcome.summary.replace(/。$/, ''))
      expect(i, r.outcome.summary).toBeGreaterThan(at)
      at = i
    }
    expect(rep.timeline).toContain('你進了四號塔的單位。')
    // 定案的結果：進門那一份的
    expect(inputOf<{ results: string[] }>(req).results).toEqual(byAction(g, 'home.enter')[0]!.narration!.results)
    // <story>：出身的一句話、玩家寫的背景（一字不改）
    const story = sectionOf(req, 'story')!
    expect(story).toContain(HIVE_LINE)
    expect(story.split('\n')).toContain(`你的背景：${BACKGROUND}`)
    // next：出門會彈出的出身線開頭那一幕（還沒發生）；不在 <story>
    expect(rep.next).toEqual([`任務「蜂巢的開場」：${HIVE_DOOR}`])
    expect(story).not.toContain(HIVE_DOOR)
    // people：主角、出身帶來的夥伴（小麥、雷）、門口找你的人（阿蓮，還不是角色也照 npcs 查名字）
    const ids = (rep.people ?? []).map((p) => p.id)
    expect(ids[0]).toBe(g.state.pc)
    for (const id of ['npc_xiaomai', 'npc_ray', 'npc_lian']) expect(ids).toContain(id)
    expect(sectionOf(req, 'bystanders') ?? '').not.toContain('阿蓮')
    // system 一直講 <story> 與 next
    expect(req.system).toContain(STORY_RULE)
    expect(req.system).toContain(NEXT_RULE)
  })

  it('正文寫回建角那一份，其餘幾則記在它的 narration.covers；那幾則自己沒有正文；其他欄位和 AI 關時一模一樣', async () => {
    const { g } = formalGame(3)
    await g.textIdle()
    const anchor = byAction(g, 'creation.commit')[0]!
    expect(anchor.narration?.text).toBeTruthy()
    const rest = g.state.reports.filter((r) => r.action !== 'game.new' && r.id !== anchor.id)
    expect(anchor.narration?.covers).toEqual({ mode: OPENING_MODE, reports: rest.map((r) => r.id) })
    for (const r of rest) expect(r.narration?.text, r.action).toBeUndefined()
    expect(g.textInfo(anchor.id)?.status).toBe('written')
    // 畫面讀 textInfo 的 coveredBy：併進開場白的那幾則不另列；錨自己沒有
    for (const r of rest) expect(g.textInfo(r.id)?.coveredBy, r.action).toBe(anchor.id)
    expect(g.textInfo(anchor.id)?.coveredBy).toBeUndefined()
    const off = formalGame(3, { ai: { ai: 0 } })
    expect(withoutOpening(g.state.reports)).toEqual(withoutOpening(off.g.state.reports))
  })

  it('門口相遇：出門與開頭那一幕不寫正文；「接下來」照 0cn 另有一份（story 帶門口那一幕）；開場白之後總共兩份', async () => {
    const { g, fake } = formalGame(3)
    await g.textIdle()
    expect((await g.commitNarrated(exitDraft(g.k, g.state), { mode: 'new' })).status).toBe('applied')
    await g.textIdle()
    expect(introView(g.k, g.state)?.quest).toBe('org_hive')
    expect(narrates(fake)).toHaveLength(1)
    expect((await g.commitNarrated(acceptIntro(g.k, g.state), { mode: 'new' })).status).toBe('applied')
    await g.textIdle()
    const reqs = narrates(fake)
    expect(reqs).toHaveLength(2)
    expect(reqReport(reqs[1]!).action).toBe('quest.start')
    expect(sectionOf(reqs[1]!, 'story')).toContain(HIVE_DOOR)
  })

  it('門口相遇選「現在不管」：只有開場白那一份', async () => {
    const { g, fake } = formalGame(3)
    await g.textIdle()
    await g.commitNarrated(exitDraft(g.k, g.state), { mode: 'new' })
    expect((await g.commitNarrated(skipIntro(g.k, g.state), { mode: 'new' })).status).toBe('applied')
    await g.textIdle()
    expect(narrates(fake)).toHaveLength(1)
  })

  it('寫失敗：沒有正文（日誌照現在顯示），錨標「本來要寫、沒寫成」可以重寫；重寫照樣是開場白的請求', async () => {
    const { g, fake } = formalGame(3, { fake: { byTask: { narrate: [{ error: { kind: 'auth' } }] } } })
    await g.textIdle()
    const anchor = byAction(g, 'creation.commit')[0]!
    expect(g.state.reports.some((r) => r.narration?.text !== undefined)).toBe(false)
    expect(g.liveText(anchor.id)?.status).toBe('failed')
    expect(g.textInfo(anchor.id)?.status).toBe('missing')
    // 錨沒有正文：其餘幾則照舊各自列（沒有 coveredBy）
    for (const r of g.state.reports) expect(g.textInfo(r.id)?.coveredBy, r.action).toBeUndefined()
    // 失敗時日誌和 AI 關時一樣（錨只多一個 covers 記號，畫面在沒有正文時不看它）
    const off = formalGame(3, { ai: { ai: 0 } })
    expect(withoutOpening(g.state.reports)).toEqual(withoutOpening(off.g.state.reports))
    expect(g.rewriteBlock(anchor.id)).toBeNull()
    expect(g.rewriteText(anchor.id)).toBeNull()
    await g.textIdle()
    const reqs = narrates(fake)
    expect(reqs).toHaveLength(2)
    expect(reqReport(reqs[1]!).action).toBe(OPENING_ACTION)
    expect(sectionOf(reqs[1]!, 'mode')).toBe(sectionOf(reqs[0]!, 'mode'))
    expect(sectionOf(reqs[1]!, 'story')).toBe(sectionOf(reqs[0]!, 'story'))
    expect(byAction(g, 'creation.commit')[0]!.narration?.text).toBeTruthy()
  })

  it('寫到一半存檔、讀回來：錨沒有正文但標「沒寫成」，重寫照樣是開場白', async () => {
    let release!: () => void
    const hold = new Promise<void>((r) => { release = r })
    const { g, fake } = formalGame(3, { fake: { byTask: { narrate: [{ text: '寫到一半的開場。\n<covered>1</covered>', hold }] } } })
    const anchor = byAction(g, 'creation.commit')[0]!
    expect(g.textInfo(anchor.id)?.status).toBe('writing')
    // 正在寫：畫面在錨上顯示寫到一半的字，其餘幾則已經併進去
    expect(g.textInfo(byAction(g, 'home.enter')[0]!.id)?.coveredBy).toBe(anchor.id)
    const saved = g.save('manual', 't')
    release()
    await g.textIdle()
    expect(g.load(saved)).toBeNull()
    expect(byAction(g, 'creation.commit')[0]!.narration?.text).toBeUndefined()
    expect(g.textInfo(anchor.id)?.status).toBe('missing')
    expect(g.rewriteText(anchor.id)).toBeNull()
    await g.textIdle()
    expect(reqReport(narrates(fake).at(-1)!).action).toBe(OPENING_ACTION)
    expect(byAction(g, 'creation.commit')[0]!.narration?.text).toBeTruthy()
  })

  it('續寫錨的正文：照樣帶開場白的內容（摘要、story、next）', async () => {
    const { g, fake } = formalGame(3)
    await g.textIdle()
    const anchor = byAction(g, 'creation.commit')[0]!
    const r = await g.moreText(anchor.id, { mode: 'continue' })
    expect(r.status).toBe('applied')
    const req = narrates(fake).at(-1)!
    expect(reqReport(req).action).toBe(OPENING_ACTION)
    expect(sectionOf(req, 'story')).toContain(HIVE_LINE)
    expect(reqReport(req).next).toEqual([`任務「蜂巢的開場」：${HIVE_DOOR}`])
  })

  it('沒寫背景：<story> 只有出身的一句話；沒寫找你的人：people 沒有那個人（不猜人），next 照樣有門口那一幕', async () => {
    const { g, fake } = formalGame(3, { content: withoutLian(), background: undefined })
    await g.textIdle()
    const req = narrates(fake)[0]!
    expect(sectionOf(req, 'story')!.split('\n')).toEqual([`出身「蜂巢」：${HIVE_LINE}${/[。！？]$/.test(HIVE_LINE) ? '' : '。'}`])
    expect((reqReport(req).people ?? []).map((p) => p.id)).not.toContain('npc_lian')
    expect(reqReport(req).next).toEqual([`任務「蜂巢的開場」：${HIVE_DOOR}`])
  })
})

describe('0cw 正式包：功能的回答', () => {
  it('七個出身都是一份開場白：story 有那個出身的一句話，next 是那條出身線的門口那一幕，people 有出身的兩位夥伴', async () => {
    for (const origin of ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under']) {
      const { g, fake } = formalGame(5, { origin, content: FORMAL.content })
      await g.textIdle()
      expect(narrates(fake), origin).toHaveLength(1)
      const req = narrates(fake)[0]!
      const o = FORMAL.content.origin!.find((x) => x.id === origin)!
      const q = FORMAL.content.quest!.find((x) => x.id === `org_${origin}`)!
      expect(sectionOf(req, 'story'), origin).toContain(o.line)
      expect(reqReport(req).next, origin).toHaveLength(1)
      expect(reqReport(req).next![0], origin).toContain(`任務「${q.title}」：${q.start.text}`)
      const ids = (reqReport(req).people ?? []).map((p) => p.id)
      for (const id of o.roster as string[]) expect(ids, `${origin} ${id}`).toContain(id)
      const anchor = byAction(g, 'creation.commit')[0]!
      expect(anchor.narration?.text, origin).toBeTruthy()
    }
  })

  it('quest 的 questOpening：開局停在家裡才回 next（下一次出門會彈出的 door 開頭）與找你的人；開局不在家裡不回', () => {
    const { g } = formalGame(3, { ai: { ai: 0 } })
    const covered = openingReports(g.state.reports)
    const ans = questOpening(g.k, g.state, covered)
    expect(ans?.next).toEqual([`任務「蜂巢的開場」：${HIVE_DOOR}`])
    expect(ans?.people).toEqual(['npc_lian'])
    expect(questOpening(g.k, g.state, covered.filter((r) => r.action !== 'home.enter'))).toBeUndefined()
  })

  it('openingReports：開新遊戲那一份、被收回的、自己有散文槽的不算', () => {
    const { g } = formalGame(3, { ai: { ai: 0 } })
    const rs = g.state.reports
    expect(openingReports(rs).map((r) => r.action)).toEqual(['creation.commit', 'roster.join', 'gear.kit', 'roster.join', 'gear.kit', 'roster.fixer_known', 'home.enter'])
    const slot = { ...rs[2]!, texts: [{ slot: 'event_open', ref: rs[2]!.id }] }
    const gone = { ...rs[3]!, retracted: true }
    expect(openingReports([rs[0]!, rs[1]!, slot, gone, rs[6]!]).map((r) => r.id)).toEqual([rs[1]!.id, rs[6]!.id])
  })
})

// ---- 最小資料：掛點 narrate.opening ----

describe('0cw 最小資料：掛點 narrate.opening', () => {
  const plainReports = (g: Game): Report[] => {
    g.commit({ kind: 'system', action: 'test.a', location: {}, party: [], timeline: [{ layer: 'meat', text: '第一拍。' }], changes: [], outcome: { result: 'ok', summary: '第一件事' }, narration: { results: ['一行結果。'] } })
    g.commit({ kind: 'downtime', action: 'test.b', location: {}, party: [], timeline: [{ layer: 'meat', text: '第二拍。' }], changes: [], outcome: { result: 'ok', summary: '第二件事。' } })
    return g.state.reports.slice(-2)
  }
  const answering = (fn: (q: { state: GameState; reports: readonly Report[] }) => unknown): Feature => ({
    id: 'cw_open',
    install(k: Kernel) { (k.hooks.on as unknown as (n: string, o: string, f: (q: never) => unknown) => void)('narrate.opening', 'cw_open', fn as never) },
  })

  it('沒有人回答：沒有 story、沒有 next；摘要與 timeline 照順序接起來，結果照抄', () => {
    const { game: g } = makeGame()
    const rs = plainReports(g)
    const input = openingInputOf(g.k, g.state, rs)
    expect(input.mode).toBe(OPENING_MODE)
    expect(input.story).toBeUndefined()
    expect('next' in input.report).toBe(false)
    expect(input.report.summary).toBe('第一件事。第二件事。')
    expect(input.report.timeline).toEqual(['第一拍。', '第二拍。'])
    expect(input.results).toEqual(['一行結果。'])
    expect(input.report.action).toBe(OPENING_ACTION)
  })

  it('功能回答的 story、next 原樣照抄（空的一段略過）；people 接在後面', () => {
    const { game: g } = makeGame({ features: [answering(() => ({ story: ['讀過的字。', '', '玩家寫的 *原樣*'], next: ['之後的事。'], people: [] }))] })
    const rs = plainReports(g)
    const input = openingInputOf(g.k, g.state, rs)
    expect(input.story).toEqual(['讀過的字。', '玩家寫的 *原樣*'])
    expect(input.report.next).toEqual(['之後的事。'])
    expect(openingAnswers(g.k, g.state, rs)).toEqual({ story: ['讀過的字。', '玩家寫的 *原樣*'], next: ['之後的事。'], people: [] })
  })

  it('回答的格式不對：丟錯並點名是誰；處理函式改了狀態（嚴格模式）：丟錯', () => {
    const bad = makeGame({ features: [answering(() => ({ story: '不是陣列' }))] }).game
    expect(() => openingAnswers(bad.k, bad.state, plainReports(bad))).toThrow(/narrate\.opening（cw_open）/)
    const writer = makeGame({ features: [answering((q) => { (q.state.flags as Record<string, unknown>).x = true; return undefined })] }).game
    expect(() => openingAnswers(writer.k, writer.state, plainReports(writer))).toThrow(/改了狀態/)
  })
})

// ---- 核心：narration 變更的 covers 與封存 ----

describe('0cw 核心：narration.covers', () => {
  const three = (): { g: Game; ids: string[] } => {
    const { game: g } = makeGame()
    for (const a of ['a', 'b', 'c']) g.commit({ kind: 'system', action: `test.${a}`, location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: a } })
    return { g, ids: g.state.reports.slice(-3).map((r) => r.id) }
  }
  const cover = (g: Game, report: string, covers: unknown): void => g.k.changes.applyAll(g.state, [{ op: 'narration', report, covers } as never])

  it('記上：整份換掉（複製，不是同一個陣列）', () => {
    const { g, ids } = three()
    const covers = { mode: OPENING_MODE, reports: [ids[1]!, ids[2]!] }
    cover(g, ids[0]!, covers)
    covers.reports.push('x')
    expect(g.state.reports.find((r) => r.id === ids[0])!.narration?.covers).toEqual({ mode: OPENING_MODE, reports: [ids[1], ids[2]] })
    cover(g, ids[0]!, { mode: OPENING_MODE, reports: [ids[2]!] })
    expect(g.state.reports.find((r) => r.id === ids[0])!.narration?.covers?.reports).toEqual([ids[2]])
  })

  it('不合格的擋下來：形狀不對、空字串、重複、有自己、沒提交的報告', () => {
    const { g, ids } = three()
    for (const bad of [null, { mode: '', reports: [] }, { mode: OPENING_MODE }, { mode: OPENING_MODE, reports: [''] }, { mode: OPENING_MODE, reports: [ids[1], ids[1]] }, { mode: OPENING_MODE, reports: [ids[0]] }, { mode: OPENING_MODE, reports: ['r_nope'] }]) {
      expect(() => cover(g, ids[0]!, bad), JSON.stringify(bad)).toThrow(/covers/)
    }
    expect(g.state.reports.find((r) => r.id === ids[0])!.narration?.covers).toBeUndefined()
  })

  it('封存的一筆：有正文才帶 covers（報告 id）；沒有正文不帶', () => {
    const { g, ids } = three()
    cover(g, ids[0]!, { mode: OPENING_MODE, reports: [ids[1]!] })
    const r = (): Report => g.state.reports.find((x) => x.id === ids[0])!
    expect('covers' in archiveEntryOf(r())).toBe(false)
    g.k.changes.applyAll(g.state, [{ op: 'narration', report: ids[0]!, text: '開場。' } as never])
    expect(archiveEntryOf(r()).covers).toEqual([ids[1]])
    expect(r().narration?.covers).toEqual({ mode: OPENING_MODE, reports: [ids[1]] })
  })
})
