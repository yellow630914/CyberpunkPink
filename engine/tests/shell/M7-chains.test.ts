// M7-chains 核心與外殼那一半的驗收（dev/work/M7-chains.md；dev/adr/0029）。不變式 1750～1765。
// 規格：AI_TASKS 第 3 節（3.2、3.3、3.4、3.9、3.11、3.12、3.13、3.16、3.17、3.18、3.21）；PROMPTS 2.4、5.2 節。
// 內容一律用測試自帶的玩具功能：幾條路由、一個 relate.cast 的回答、一種寫了 chain 的行動、一個叫 event 的活動、一個假的 npcs（親密度與兩種效果）。
// AI 用假的服務商。只驗格式與範圍，不驗字的內容。
// 跑法：npx vitest run tests/shell/M7-chains.test.ts

import { describe, expect, it } from 'vitest'
import type { Actor, Change, Feature, Report, ReportDraft } from '../../src'
import {
  BATTLE_ROUND_SLOT, ChainRouteRegistry, DEAL_CHAIN, DRAFT_CHAIN_SPECS, NARRATE_MODES, Probe, draftTemplate, entersNewPlace, modeLine, relateCastAnswers, roundBeats, sectionOf, validateTemplate,
} from '../../src'
import { BATTLE_SETUPS, TEST_COMBAT, makeActor, makeGame, observed, testMeter } from '../../src/testkit'

type Rec = Record<string, unknown>
type Setup = Parameters<typeof makeGame>[0]
const OWNER = 'chain_toy'

// ---- 玩具 ----

const NPC: Actor = makeActor({ id: 'n1', name: '路人甲', role: 'npc', age: 30 })
const NPC2: Actor = makeActor({ id: 'n2', name: '路人乙', role: 'npc', age: 31 })

/** 假的 npcs：親密度（AI 單次上限 ±8）與共同記憶；算關係的 cast_present 要看到 npcs 這個功能。 */
const NPCS: Feature = {
  id: 'npcs',
  install(k) {
    k.meters.define(testMeter({ kind: 'affinity', owner: 'npcs', name: '親密度', min: -100, max: 100, keyed: 'npc', cap: { down: 8, up: 8 } }))
    k.effects.register({
      kind: 'memory', owner: 'npcs',
      validate: (raw) => (typeof raw.text === 'string' && Array.isArray(raw.who) ? [] : ['text、who']),
      toChanges: (e) => [{ op: 'ext', key: 'mem', value: { text: e.text, who: e.who } }],
      describe: (e) => `記住了：${String(e.text)}`,
    })
  },
}

/** 路由、relate.cast 的回答、寫了 chain 的行動種類、一個叫 event 的活動（flags 的 toy_event 開著時進行中，放行自由行動與提交）。 */
const TOY: Feature = {
  id: OWNER,
  install(k) {
    const route = (action: string, chain: string) => k.chainRoutes.route({ action, chain, owner: OWNER })
    route('toy.walk', 'move')
    route('toy.buy', 'trade')
    route('toy.breath', 'daily')
    route('toy.sleep', 'rest_long')
    route('toy.pr.*', 'pr_round')
    route('toy.pr.end', 'pr_end')
    route('toy.event', 'event')
    route('toy.accept', 'commission_accept')
    route('toy.stage', 'gig_stage')
    route('toy.gig_end', 'gig_end')
    route('toy.live_end', 'stream_end')
    route('toy.shift', 'work_shift')
    k.hooks.on('relate.cast', OWNER, (q) => (q.action === 'toy.event' || q.action === 'free' ? ['n2'] : undefined))
    k.actions.register({ id: 'toy_deal', owner: OWNER, name: '談一談', attr: 'charm', dc: 'normal', minutes: 10, maxMinutes: 30, reportKind: 'social', chain: DEAL_CHAIN, fallback: () => [] })
    k.actions.register({ id: 'toy_plain', owner: OWNER, name: '談一談', attr: 'charm', dc: 'normal', minutes: 10, maxMinutes: 30, reportKind: 'social', fallback: () => [] })
    k.actions.register({ id: 'toy_typo', owner: OWNER, name: '寫錯鏈的', attr: 'charm', dc: 'normal', minutes: 10, maxMinutes: 30, reportKind: 'social', chain: 'no_such_chain' })
    k.activity.define({ kind: 'event', owner: OWNER, order: 30, active: (s) => (s.flags.toy_event ? { id: 'e1', label: '玩具事件' } : null), allow: ['chain:', 'commit:'], reason: () => '玩具事件進行中。' })
  },
}

const draft = (action: string, changes: Change[] = [], extra: Partial<ReportDraft> = {}): ReportDraft => ({
  kind: 'action', action, location: {}, party: [], timeline: [{ layer: 'meat', text: `${action} 的經過` }], changes,
  outcome: { result: 'ok', summary: `${action}。` }, narration: { results: [`${action} 的結果`] }, ...extra,
})

function make(o: Setup = {}) {
  const t = makeGame({ features: [TOY, NPCS], ...o })
  t.game.state.actors.n1 = structuredClone(NPC)
  t.game.state.actors.n2 = structuredClone(NPC2)
  t.game.state.location = { district: 'd1', block: 'b1' }
  return t
}

const chainOf = (r: { run: { template: { chain: string } } }) => r.run.template.chain
const stepOf = (r: { run: { steps: Array<{ id: string; status: string }> } }, id: string) => r.run.steps.find((s) => s.id === id)
/** 拿掉任務鏈的紀錄（chain 變更與 chain 欄）之後的報告：比「AI 全關時套用的和功能交的逐位元組相同」。 */
const strip = (r: Report) => {
  const { chain: _c, id: _id, ...rest } = r
  return { ...rest, changes: r.changes.filter((c) => c.op !== 'chain') }
}

// =================================================================================================================================
describe('不變式 1750：路由表 k.chainRoutes', () => {
  it('格式不對、owner 是空的、重複都丟錯（點名先登記的人）；登記記 registry.register', () => {
    const probe = new Probe()
    probe.start()
    const reg = new ChainRouteRegistry(probe)
    for (const action of ['Toy.walk', 'toy.', '.*', 'toy.*.x', '*', 'toy walk', '']) expect(() => reg.route({ action, chain: 'move', owner: 'a' }), action).toThrow(/action 的格式/)
    for (const chain of ['Move', 'm', '1move', 'move!']) expect(() => reg.route({ action: 'toy.walk', chain, owner: 'a' }), chain).toThrow(/chain 的格式/)
    expect(() => reg.route({ action: 'toy.walk', chain: 'move', owner: ' ' })).toThrow(/owner/)
    reg.route({ action: 'toy.walk', chain: 'move', owner: 'a' })
    reg.route({ action: 'toy.*', chain: 'trade', owner: 'a' })
    expect(() => reg.route({ action: 'toy.walk', chain: 'trade', owner: 'b' })).toThrow(/已經由 a 登記到 move/)
    expect(() => reg.route({ action: 'toy.*', chain: 'move', owner: 'b' })).toThrow(/已經由 a 登記/)
    expect(probe.stop().filter((e) => e.type === 'registry.register').map((e) => e.data)).toEqual([
      { registry: 'chainRoutes', id: 'toy.walk', owner: 'a', chain: 'move' }, { registry: 'chainRoutes', id: 'toy.*', owner: 'a', chain: 'trade' },
    ])
  })

  it('of：完整的優先，其次是最長的前綴；前綴不含自己；回的是複本；uses 與 list 照登記的順序（完整的在前）', () => {
    const reg = new ChainRouteRegistry(new Probe())
    reg.route({ action: 'a.*', chain: 'trade', owner: 'x' })
    reg.route({ action: 'a.b.*', chain: 'move', owner: 'x' })
    reg.route({ action: 'a.b.c', chain: 'event', owner: 'x' })
    expect(reg.of('a.b.c')?.chain).toBe('event')
    expect(reg.of('a.b.d')?.chain).toBe('move')
    expect(reg.of('a.b.c.d')?.chain).toBe('move')
    expect(reg.of('a.z')?.chain).toBe('trade')
    expect(reg.of('a')).toBeUndefined()
    expect(reg.of('b.c')).toBeUndefined()
    reg.of('a.b.c')!.chain = 'hacked'
    expect(reg.of('a.b.c')?.chain).toBe('event')
    expect(reg.list().map((r) => r.action)).toEqual(['a.b.c', 'a.*', 'a.b.*'])
    expect(reg.uses('move').map((r) => r.action)).toEqual(['a.b.*'])
  })

  it('when：給了狀態與草稿才問；回 false 接著查下一個（完整的之後是前綴）；when 不是函式丟錯', () => {
    const reg = new ChainRouteRegistry(new Probe())
    reg.route({ action: 'pr.*', chain: 'pr_round', owner: 'x' })
    reg.route({ action: 'pr.bribe', chain: 'pr_end', owner: 'x', when: (_s, d) => d.outcome.result === 'closed' })
    expect(() => reg.route({ action: 'pr.other', chain: 'pr_end', owner: 'x', when: 1 as never })).toThrow(/when/)
    const { game } = make()
    const at = (result: string) => ({ state: game.state, draft: draft('pr.bribe', [], { outcome: { result, summary: '。' } }) })
    expect(reg.of('pr.bribe', at('closed'))?.chain).toBe('pr_end')
    expect(reg.of('pr.bribe', at('declined'))?.chain).toBe('pr_round')
    expect(reg.of('pr.bribe')?.chain).toBe('pr_end')
  })
})

// =================================================================================================================================
describe('不變式 1751：路由要指到外殼有的、收報告草稿的鏈', () => {
  const bad = (chain: string): Feature => ({ id: 'bad_route', install: (k) => k.chainRoutes.route({ action: 'bad.thing', chain, owner: 'bad_route' }) })
  it('指到沒有的鏈、或不收草稿的鏈（自由行動、戰鬥結束、談判）：建遊戲時丟錯，點名是哪一條、誰登記的', () => {
    for (const chain of ['nope_chain', 'free_action', 'battle_end', 'scene_round', DEAL_CHAIN]) {
      expect(() => makeGame({ features: [bad(chain)] }), chain).toThrow(new RegExp(`bad\\.thing（bad_route）：指到 ${chain}`))
    }
  })
  it('外殼登記的鏈：收草稿的是 narrated、narrated_gate 與 12 條草稿鏈；收行動的是 free_action 與 deal；每一條的模板都合格', () => {
    const { game } = make()
    const takes = (t: string) => game.chains.list().filter((d) => d.takes === t).map((d) => d.template.chain)
    expect(takes('draft')).toEqual(['narrated', 'narrated_gate', ...DRAFT_CHAIN_SPECS.map((s) => s.chain)])
    expect(DRAFT_CHAIN_SPECS).toHaveLength(12)
    expect(takes('action')).toEqual(['free_action', DEAL_CHAIN])
    for (const d of game.chains.list()) expect(() => validateTemplate(d.template), d.template.chain).not.toThrow()
    expect(game.chains.ids()).toHaveLength(20)
  })
})

// =================================================================================================================================
describe('不變式 1752：commitNarrated 照路由選鏈', () => {
  it('登記了的走那一條（完整的優先、其次前綴）；沒登記的照舊 narrated', async () => {
    const { game } = make()
    expect(chainOf(await game.commitNarrated(draft('toy.buy'), { mode: 'new' }))).toBe('trade')
    expect(chainOf(await game.commitNarrated(draft('toy.pr.play'), { mode: 'new' }))).toBe('pr_round')
    expect(chainOf(await game.commitNarrated(draft('toy.pr.end'), { mode: 'new' }))).toBe('pr_end')
    expect(chainOf(await game.commitNarrated(draft('toy.other'), { mode: 'new' }))).toBe('narrated')
  })
  it('草稿帶 gate: ai 的場景：路由的鏈有「進不進場景」照走；沒有的改走 narrated_gate；沒路由的照舊 narrated_gate', () => {
    const { game } = make()
    const gated = (action: string) => draft(action, [], { launch: [{ kind: 'scene', setup: { gate: 'ai', with: ['n1'] } }] })
    expect(game.chainFor(gated('toy.event'))).toBe('event')
    expect(game.chainFor(gated('toy.buy'))).toBe('narrated_gate')
    expect(game.chainFor(gated('toy.other'))).toBe('narrated_gate')
    expect(game.chainFor(draft('toy.event'))).toBe('event')
  })
})

// =================================================================================================================================
describe('不變式 1753：草稿鏈在 AI 全關時套用功能交的那一份', () => {
  it('每一條草稿鏈：報告和沒登記路由（走 narrated）的那一份相同，只差任務鏈的紀錄；狀態也相同', async () => {
    const actions = ['toy.buy', 'toy.breath', 'toy.sleep', 'toy.pr.play', 'toy.pr.end', 'toy.event', 'toy.accept', 'toy.stage', 'toy.gig_end', 'toy.live_end', 'toy.shift']
    for (const action of actions) {
      const a = make()
      const b = makeGame({ features: [NPCS] })
      Object.assign(b.game.state.actors, { n1: structuredClone(NPC), n2: structuredClone(NPC2) })
      b.game.state.location = { district: 'd1', block: 'b1' }
      const d = draft(action, [{ op: 'ext', key: 'toy_mark', value: action }], { party: [{ id: 'n1', name: '路人甲' }] })
      const ra = await a.game.commitNarrated(structuredClone(d), { mode: 'new' })
      const rb = await b.game.commitNarrated(structuredClone(d), { mode: 'new' })
      expect(ra.status, action).toBe('applied')
      expect(strip(ra.reports[0]!), action).toEqual(strip(rb.reports[0]!))
      expect(a.game.state.ext.toy_mark, action).toBe(action)
    }
  })
})

// =================================================================================================================================
describe('不變式 1754：移動只在走進新的地方時寫正文、算一樓', () => {
  it('entersNewPlace：換區、換街區、進設施算；同一個街區、從設施走回街區、沒有 location 變更都不算', () => {
    const { game } = make()
    const s = game.state
    const to = (loc: Rec) => draft('toy.walk', [{ op: 'location', to: loc }])
    expect(entersNewPlace(s, to({ district: 'd1', block: 'b2' }))).toBe(true)
    expect(entersNewPlace(s, to({ district: 'd2' }))).toBe(true)
    expect(entersNewPlace(s, to({ district: 'd1', block: 'b1', facility: 'f1' }))).toBe(true)
    expect(entersNewPlace(s, to({ district: 'd1', block: 'b1' }))).toBe(false)
    expect(entersNewPlace(s, draft('toy.walk'))).toBe(false)
    s.location = { district: 'd1', block: 'b1', facility: 'f1' }
    expect(entersNewPlace(s, to({ district: 'd1', block: 'b1' }))).toBe(false)
  })
  it('走進新的街區：寫正文、多一樓；同一個街區裡走：寫正文這一步略過、不問 AI、不多一樓（AI 關著也一樣算樓）', async () => {
    for (const fake of [true as const, undefined]) {
      const { game, fake: f } = make(fake ? { fake } : {})
      const floor = game.state.seq.floor
      const moved = await game.commitNarrated(draft('toy.walk', [{ op: 'location', to: { district: 'd1', block: 'b2' } }]), { mode: 'new' })
      await game.textIdle()
      expect(stepOf(moved, 'text')?.status).toBe(fake ? 'done' : 'fallback')
      expect(game.state.seq.floor).toBe(floor + 1)
      const n = f?.requestsFor('narrate').length ?? 0
      const stay = await game.commitNarrated(draft('toy.walk', [{ op: 'location', to: { district: 'd1', block: 'b2' } }]), { mode: 'new' })
      expect(stepOf(stay, 'text')?.status).toBe('skipped')
      expect(game.state.seq.floor).toBe(floor + 1)
      expect(f?.requestsFor('narrate').length ?? 0).toBe(n)
    }
  })
})

// =================================================================================================================================
describe('不變式 1755：沒有寫正文的鏈', () => {
  it('喘口氣、輿論戰的一步：模板沒有寫正文，不算一樓；接委託沒有寫正文但算一樓（中間人的開場是散文槽）', async () => {
    const { game, fake } = make({ fake: true })
    for (const chain of ['daily', 'pr_round', 'commission_accept']) expect(game.chains.get(chain)!.template.steps.map((s) => s.id), chain).toEqual(['apply'])
    // 先有一樓（沒有正文的鏈併進最新一樓；一局的第一份報告至少是第 1 樓）
    await game.commitNarrated(draft('toy.other'), { mode: 'new' })
    const floor = game.state.seq.floor
    const asked = fake!.requestsFor('narrate').length
    await game.commitNarrated(draft('toy.breath'), { mode: 'new' })
    await game.commitNarrated(draft('toy.pr.play'), { mode: 'new' })
    expect(game.state.seq.floor).toBe(floor)
    await game.commitNarrated(draft('toy.accept'), { mode: 'new' })
    expect(game.state.seq.floor).toBe(floor + 1)
    expect(fake!.requestsFor('narrate')).toHaveLength(asked)
  })
})

// =================================================================================================================================
describe('不變式 1756：交易的正文另外看 trade_text', () => {
  it('trade_text 關掉：寫正文走退路、不發請求；開著照寫；樓數不看設定', async () => {
    const off = make({ fake: true, ai: { ai: 1, trade_text: false } })
    const floor = off.game.state.seq.floor
    const r = await off.game.commitNarrated(draft('toy.buy'), { mode: 'new' })
    expect(stepOf(r, 'text')?.status).toBe('fallback')
    expect(off.fake!.requestsFor('narrate')).toHaveLength(0)
    expect(off.game.state.seq.floor).toBe(floor + 1)
    const on = make({ fake: true })
    await on.game.commitNarrated(draft('toy.buy'), { mode: 'new' })
    expect(on.fake!.requestsFor('narrate')).toHaveLength(1)
  })
})

// =================================================================================================================================
describe('不變式 1757：草稿鏈的算關係', () => {
  it('人選是草稿的 actor 與 party，再接 relate.cast 的回答（去重、只留 NPC）；交的變更與句子接在草稿後面，寫正文的 <results> 收到它們', async () => {
    const reply = { json: { items: [{ id: 'n2', amount: 20, memory: '一起看完了那場騷動。' }] } }
    const { game, fake } = make({ fake: { byTask: { relate: [reply] } } })
    const r = await game.commitNarrated(draft('toy.event', [], { actor: 'pc', party: [{ id: 'n1', name: '路人甲' }, { id: 'pc', name: '主角' }] }), { mode: 'new' })
    expect(r.status).toBe('applied')
    expect(r.run.steps.map((s) => s.id)).toEqual(['gate', 'setup', 'relate', 'text', 'apply'])
    expect(stepOf(r, 'gate')?.status).toBe('skipped')
    const input = JSON.parse(sectionOf(fake!.requestsFor('relate')[0]!, 'input')!) as Rec
    expect((input.cast as Rec[]).map((c) => c.id)).toEqual(['n1', 'n2'])
    expect(input.report).toMatchObject({ action: 'toy.event', summary: 'toy.event。' })
    const rep = r.reports[0]!
    expect(rep.changes).toContainEqual(expect.objectContaining({ op: 'meter', kind: 'affinity', key: 'n2', delta: 8 }))
    expect(rep.narration!.results).toEqual(['toy.event 的結果', '親密度（路人乙）：+8', '記住了：一起看完了那場騷動。'])
    // 行尾已經有句號的不再補（不變式 1252；U26）
    expect(rep.outcome.summary).toBe('toy.event。親密度（路人乙）：+8。記住了：一起看完了那場騷動。')
    expect(sectionOf(fake!.requestsFor('narrate')[0]!, 'results')).toContain('記住了：一起看完了那場騷動。')
  })
  it('沒有人：算關係略過、不問 AI；AI 關著走退路（什麼都不記）', async () => {
    const { game, fake } = make({ fake: true })
    const r = await game.commitNarrated(draft('toy.gig_end'), { mode: 'new' })
    expect(stepOf(r, 'relate')?.status).toBe('skipped')
    expect(fake!.requestsFor('relate')).toHaveLength(0)
    const off = make()
    const r2 = await off.game.commitNarrated(draft('toy.event'), { mode: 'new' })
    expect(stepOf(r2, 'relate')?.status).toBe('fallback')
    expect(r2.reports[0]!.changes.some((c) => c.op === 'meter')).toBe(false)
  })
  it('relateCastAnswers：沒有人回答是空的；回答不是一串字串丟錯點名是誰；嚴格模式下改了狀態丟錯', () => {
    const { game } = make()
    expect(relateCastAnswers(makeGame().game.k, { state: game.state, action: 'x' })).toEqual([])
    expect(relateCastAnswers(game.k, { state: game.state, action: 'toy.event' })).toEqual(['n2'])
    const broken = makeGame({ features: [{ id: 'broken', install: (k) => k.hooks.on('relate.cast', 'broken', () => [1] as never) }] })
    expect(() => relateCastAnswers(broken.game.k, { state: broken.game.state, action: 'x' })).toThrow(/relate\.cast（broken）回的格式不對/)
    const rude = makeGame({ features: [{ id: 'rude', install: (k) => k.hooks.on('relate.cast', 'rude', ({ state }) => { state.flags.x = true; return [] }) }] })
    expect(() => relateCastAnswers(rude.game.k, { state: rude.game.state, action: 'x' })).toThrow()
  })
})

// =================================================================================================================================
describe('不變式 1758：自由行動的人選多 relate.cast 的回答', () => {
  it('回答拿到的是 input（不是 draft）；回答的人進算關係的 <cast>', async () => {
    const reply = { json: { items: [] } }
    const seen: Rec[] = []
    const spy: Feature = { id: 'spy', install: (k) => k.hooks.on('relate.cast', 'spy', (q) => { seen.push({ action: q.action, input: q.input, draft: q.draft }); return undefined }) }
    const { game, fake } = make({ features: [TOY, NPCS, spy], fake: { byTask: { relate: [reply] } } })
    await game.act({ kind: 'free', text: '和他聊聊', target: 'n1' })
    const input = JSON.parse(sectionOf(fake!.requestsFor('relate')[0]!, 'input')!) as Rec
    expect((input.cast as Rec[]).map((c) => c.id)).toEqual(['n1', 'n2'])
    expect(seen[0]).toEqual({ action: 'free', input: expect.objectContaining({ kind: 'free', target: 'n1' }), draft: undefined })
  })
})

// =================================================================================================================================
describe('不變式 1759：Game.act 照行動種類的 chain 選鏈', () => {
  it('chain 是收行動的鏈（deal）走那一條；沒寫走自由行動；外殼沒有那一條走自由行動並記一筆 chain.route_missing', async () => {
    const { game } = make()
    expect(chainOf(await game.act({ kind: 'toy_deal', target: 'n1' }))).toBe(DEAL_CHAIN)
    expect(chainOf(await game.act({ kind: 'toy_plain', target: 'n1' }))).toBe('free_action')
    const { result, events } = await observed(game, () => game.act({ kind: 'toy_typo' }))
    expect(chainOf(result)).toBe('free_action')
    expect(events.filter((e) => e.type === 'chain.route_missing').map((e) => e.data)).toEqual([{ kind: 'toy_typo', chain: 'no_such_chain' }])
  })
  it('chainUses：路由到它的報告 action 與寫了它的行動種類；自由行動與 narrated 收「其餘的」', () => {
    const { game } = make()
    expect(game.chainUses('pr_round')).toEqual({ actions: ['toy.pr.*'], kinds: [], any: false })
    expect(game.chainUses(DEAL_CHAIN)).toEqual({ actions: [], kinds: ['toy_deal'], any: false })
    expect(game.chainUses('free_action')).toMatchObject({ any: true })
    expect(game.chainUses('narrated')).toMatchObject({ any: true })
  })
})

// =================================================================================================================================
describe('不變式 1760：談判的鏈 deal', () => {
  it('判定與算回報是程式的兩步（不發 judge、reward 請求）；算關係與寫正文照常；寫正文的模式是 deal', async () => {
    const { game, fake } = make({ fake: { byTask: { relate: [{ json: { items: [] } }] } } })
    const r = await game.act({ kind: 'toy_deal', target: 'n1' })
    expect(r.status).toBe('applied')
    expect(r.run.steps.map((s) => [s.id, s.kind])).toEqual([['roll', 'code'], ['judge', 'code'], ['hint', 'code'], ['reward', 'code'], ['relate', 'ai'], ['text', 'ai'], ['apply', 'apply']])
    expect(fake!.requestsFor('judge')).toHaveLength(0)
    expect(fake!.requestsFor('reward')).toHaveLength(0)
    expect(fake!.requestsFor('relate')).toHaveLength(1)
    expect(sectionOf(fake!.requestsFor('narrate')[0]!, 'mode')).toBe(modeLine('deal'))
  })
  it('AI 關著：和同一種行動走自由行動的鏈結算出同一份報告（只差任務鏈的紀錄）', async () => {
    for (const seed of [3, 7, 11]) {
      const a = make({ seed })
      const b = make({ seed })
      // 同一種行動（擲骰的用途字串看行動種類），b 那一局把 chain 拿掉、走自由行動
      delete (b.game.k.actions.get('toy_deal') as { chain?: string }).chain
      const ra = await a.game.act({ kind: 'toy_deal', target: 'n1' })
      const rb = await b.game.act({ kind: 'toy_deal', target: 'n1' })
      expect(chainOf(ra)).toBe(DEAL_CHAIN)
      expect(chainOf(rb)).toBe('free_action')
      expect(strip(ra.reports[0]!)).toEqual(strip(rb.reports[0]!))
    }
  })
})

// =================================================================================================================================
describe('不變式 1761：判定看哪一個開關', () => {
  it('事件進行中的自由行動看 judge_other；其餘看 judge_free', async () => {
    const run = async (flag: boolean, ai: Rec) => {
      const { game, fake } = make({ fake: true, ai: { ai: 1, ...ai } })
      if (flag) game.state.flags.toy_event = true
      await game.act({ kind: 'free', text: '我要做別的' })
      return fake!.requestsFor('judge').length
    }
    expect(await run(true, { judge_free: false, judge_other: true })).toBe(1)
    expect(await run(true, { judge_free: true, judge_other: false })).toBe(0)
    expect(await run(false, { judge_free: true, judge_other: false })).toBe(1)
    expect(await run(false, { judge_free: false, judge_other: true })).toBe(0)
  })
})

// =================================================================================================================================
describe('不變式 1762：寫正文的模式多三種', () => {
  it('gig、broadcast、combat_round 在模式表裡；委託結束、收播的寫正文用它們', async () => {
    for (const m of ['gig', 'broadcast', 'combat_round']) expect(Object.hasOwn(NARRATE_MODES, m), m).toBe(true)
    const { game, fake } = make({ fake: true })
    expect(game.chains.get('gig_end')!.template.steps.find((s) => s.id === 'text')?.mode).toBe('gig')
    expect(game.chains.get('stream_end')!.template.steps.find((s) => s.id === 'text')?.mode).toBe('broadcast')
    await game.commitNarrated(draft('toy.gig_end'), { mode: 'new' })
    await game.commitNarrated(draft('toy.live_end'), { mode: 'new' })
    expect(fake!.requestsFor('narrate').map((q) => sectionOf(q, 'mode'))).toEqual([modeLine('gig'), modeLine('broadcast')])
  })
  it('draftTemplate：步驟只依賴前面的；沒有寫正文的鏈只有套用', () => {
    expect(draftTemplate({ chain: 'x_y', name: 'x', code: 'x', gate: true, relate: true, text: { mode: 'gig' }, writes: () => true }).steps).toEqual([
      { id: 'gate', kind: 'ai', task: 'scene_gate', when: 'ai_gate' }, { id: 'setup', kind: 'code', run: 'gate_setup', needs: ['gate'] },
      { id: 'relate', kind: 'ai', task: 'relate', when: 'cast_present', needs: ['setup'] },
      { id: 'text', kind: 'ai', task: 'narrate', needs: ['setup', 'relate'], when: 'writes', mode: 'gig' }, { id: 'apply', kind: 'apply' },
    ])
    expect(draftTemplate({ chain: 'x_y', name: 'x', code: 'x', text: false }).steps).toEqual([{ id: 'apply', kind: 'apply' }])
  })
})

// =================================================================================================================================
describe('不變式 1763：戰鬥中每一回合的一小段（散文槽 battle_round）', () => {
  /** 打到進第 2 回合（還沒分出結果）。 */
  function toRound2(o: Setup) {
    const t = makeGame({ features: [TEST_COMBAT], seed: 5, ...o })
    t.game.startBattle(BATTLE_SETUPS.encounter())
    for (let i = 0; i < 200 && t.game.state.battle!.round < 2; i++) t.game.battleNext({ anyone: true })
    expect(t.game.state.battle!.round).toBe(2)
    expect(t.game.state.battle!.result).toBeFalsy()
    return t
  }
  it('預設（combat_text 關）：戰鬥中不發任何寫正文的請求', async () => {
    const { game, fake } = toRound2({ fake: true })
    await game.textsIdle()
    expect(fake!.requestsFor('narrate')).toHaveLength(0)
  })
  it('combat_text 開著：跨進下一回合時替開始新回合的那一步寫一小段（combat_round；<report> 是剛打完那一回合的拍）；數字不動', async () => {
    const { game, fake } = toRound2({ fake: true, ai: { ai: 1, combat_text: true } })
    await game.textsIdle()
    const reqs = fake!.requestsFor('narrate')
    expect(reqs).toHaveLength(1)
    expect(sectionOf(reqs[0]!, 'mode')).toBe(modeLine('combat_round'))
    const report = JSON.parse(sectionOf(reqs[0]!, 'report')!) as Rec
    expect(report.回合).toBe(1)
    expect((report.經過 as string[]).length).toBeGreaterThan(0)
    const step = game.state.reports.find((r) => r.action === 'battle.step' && r.timeline.some((b) => b.tag === 'round'))!
    expect(typeof step.narration?.text).toBe('string')
    expect(game.state.reports.some((r) => r.action === 'text.fill')).toBe(true)
  })
  it('roundBeats：不是戰鬥的一步、對不上回合、戰鬥結束之後都是 null', () => {
    const { game } = toRound2({})
    const step = game.state.reports.find((r) => r.action === 'battle.step' && r.timeline.some((b) => b.tag === 'round'))!
    expect(roundBeats(game.state, step)?.round).toBe(1)
    expect(roundBeats(game.state, { ...step, action: 'battle.start' })).toBeNull()
    expect(roundBeats({ ...game.state, battle: null }, step)).toBeNull()
    expect(game.k.texts.get(BATTLE_ROUND_SLOT)?.owner).toBe('shell')
  })
})

// =================================================================================================================================
describe('不變式 1764：AI 全關、固定種子可重現', () => {
  it('同一個種子、同一串草稿與行動：兩局的狀態相同', async () => {
    const play = async () => {
      const { game } = make({ seed: 11 })
      await game.commitNarrated(draft('toy.walk', [{ op: 'location', to: { district: 'd1', block: 'b2' } }]), { mode: 'new' })
      await game.commitNarrated(draft('toy.event', [], { party: [{ id: 'n1', name: '路人甲' }] }), { mode: 'new' })
      await game.act({ kind: 'toy_deal', target: 'n1' })
      await game.commitNarrated(draft('toy.breath'), { mode: 'new' })
      return JSON.stringify({ ...game.state, chains: undefined, reports: game.state.reports.map(strip) })
    }
    expect(await play()).toBe(await play())
  })
})

// =================================================================================================================================
describe('不變式 1765：每一條草稿鏈的寫法照 AI_TASKS 第 3 節', () => {
  it('哪幾條有進不進場景、算關係、寫正文（暫定的地方見 dev/work/M7-chains.md）', () => {
    const shape = Object.fromEntries(DRAFT_CHAIN_SPECS.map((s) => [s.chain, [s.gate ? 'gate' : '', s.relate ? 'relate' : '', s.text ? `text${s.text.mode ? `:${s.text.mode}` : ''}` : ''].filter(Boolean).join(' ')]))
    expect(shape).toEqual({
      move: 'text', trade: 'text', daily: '', rest_long: 'text', event: 'gate relate text', pr_round: '', pr_end: 'relate text',
      commission_accept: '', gig_stage: 'text', gig_end: 'relate text:gig', stream_end: 'text:broadcast', work_shift: 'relate text',
    })
  })
})
