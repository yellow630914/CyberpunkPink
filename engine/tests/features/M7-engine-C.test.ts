// dev/work/M7-engine-C.md 的驗收。不變式 2410～2425。
// 規格：dev/adr/0044；AUDIT-events AUD-E9、AUD-E13；M7-engine-followups-5 GQ6 (a)、AM3；EVENTS 2.4、3.1；COMMISSIONS 第 4、5 節；DATA 9.1、9.1b。
// 跑法：npx vitest run tests/features/M7-engine-C.test.ts

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { EffectCtx, Report } from '../../src'
import { OPINION_ACTION_IDS, OPINION_CELL_IDS, effectCtx, opinionOpenProblems } from '../../src'
import type { Run as CommissionRun } from '../../src/features/commission'
import { EVENT_LINK_EFFECT, chooseBranch, chooseFace, commissionProblems, effectsFor, linkTargets, planLink, readRun } from '../../src/features/commission'
import { matchesWhere } from '../../src/features/director'
import type { FixerEntry, Offer } from '../../src/features/fixer'
import { generate, modifierProblems, opinionTemplateProblems } from '../../src/features/fixer'
import type { FaceSetup, War } from '../../src/features/opinion'
import { ACTION_IDS, OPINION_CELLS, actionCost, endTurn, faceStartPreview, foePreview, openProblems, readWar } from '../../src/features/opinion'
import { warProblems } from '../../src/features/opinion/model'
import { OP_COMMISSION, OP_FOE_BASIC, makeBodyGame, makeWorldGame, mediaWorld, testWorld } from '../../src/testkit'

type Rec = Record<string, any>
type G = ReturnType<typeof makeWorldGame>['game']

const beats = (rs: Report[], tag: string): Rec[] => rs.flatMap((r) => r.timeline.filter((b) => b.tag === tag)) as Rec[]
const triggersOf = (rs: Report[]): Rec[] => rs.flatMap((r) => (r.triggers ?? []) as Rec[])
const runOf = (g: G): CommissionRun => readRun(g.state)!
const ctxOf = (g: G, source: EffectCtx['source'] = 'builtin'): EffectCtx => effectCtx(g.k, g.state, { source })
/** 解一批效果，套上去（副本進行中只放行委託自己的報告：直接套變更），回傳解的結果 */
const grant = (g: G, effects: Rec[], source: EffectCtx['source'] = 'builtin') => {
  const r = g.k.effects.resolve(effects, ctxOf(g, source))
  expect(r.errors).toEqual([])
  g.k.changes.applyAll(g.state, r.changes)
  return r
}

// ---- 輿論的副本（testkit 的 OP_COMMISSION：第一階段輿論〔或現實〕、第二階段現實、第三階段輿論） ----
const FOE = { id: 'pr_c', name: '測試的對手', faction: 'f_gang', strength: 1, start: 'opposite', cell_priority: {}, actions: [{ do: 'lawyer', when: 'always' }, { do: 'release', when: 'always' }] }
function opGame(o: { modFx?: Rec[]; foe?: Rec } = {}): G {
  const g = makeBodyGame({ world: mediaWorld() }).game
  const c = structuredClone(OP_COMMISSION) as Rec
  c.id = 'cm_c_op'
  if (o.modFx) c.mod_fx = o.modFx
  c.stages[0].faces.opinion.opponent = o.foe ?? FOE
  c.stages[0].faces.opinion.rounds = 3
  g.launch('commission', { def: c }, { by: 'fixer', ref: 'fx_1' })
  return g
}
const openOp = (g: G): Report[] => [...g.commit(chooseFace(g.k, g.state, 'opinion')), ...g.commit(chooseBranch(g.k, g.state, 'assault', {}))]
const W = (g: G): War => readWar(g.state)!

// ---- 現實的副本（testWorld 的辦公室：三個階段都是現實） ----
const OFFICE_LINKS = {
  lk_a: { type: 'ease', name: '後門的班表', effect: { foes_minus: 1, stage: 3 } },
  lk_b: { type: 'ease', name: '內線', effect: { encounter_half: true } },
  lk_s: { type: 'skip', name: '平面圖', effect: { skip_explore: true, stage: 2 } },
}
function officeGame(links: Rec = OFFICE_LINKS): G {
  const pack = testWorld()
  const c = pack.content as unknown as Record<string, Rec[]>
  c.commission = c.commission!.map((m) => (m.id === 'cm_tw_office' ? { ...m, links } : m))
  const g = makeWorldGame({ world: pack }).game
  g.launch('commission', { def: 'cm_tw_office' }, { by: 'fixer', ref: 'fx_1' })
  return g
}

// =================================================================================================================================
describe('不變式 2410：stage 觸發點的 where 帶 stage（第幾階段）與 last（是不是最後一個）', () => {
  it('第一階段 stage 1、last false；跳到最後一個階段 stage 3、last true；導演照它篩', () => {
    const g = officeGame()
    // 0ip-M：stage 觸發點在選好路（chooseBranch）那一份，不在選面那一份
    g.commit(chooseFace(g.k, g.state, 'meat'))
    const w1 = triggersOf(g.commit(chooseBranch(g.k, g.state, 'assault', {}))).find((t) => t.point === 'stage')!.where
    expect(w1).toMatchObject({ stage: 1, last: false, face: 'meat' })
    expect(matchesWhere({ stage: [2, 3] }, w1, {})).toBe(false)
    expect(matchesWhere({ stage: 1 }, w1, {})).toBe(true)
    expect(matchesWhere({ last: true }, w1, {})).toBe(false)
    const h = officeGame()
    ;(h.state.ext.commission as Rec).stage = 3
    h.commit(chooseFace(h.k, h.state, 'meat'))
    const w3 = triggersOf(h.commit(chooseBranch(h.k, h.state, 'assault', {}))).find((t) => t.point === 'stage')!.where
    expect(w3).toMatchObject({ stage: 3, last: true })
    expect(matchesWhere({ stage: [2, 3] }, w3, {})).toBe(true)
    expect(matchesWhere({ last: true }, w3, {})).toBe(true)
  })
})

describe('不變式 2411：核心的 opinionOpenProblems', () => {
  const p = (raw: unknown): string => opinionOpenProblems(raw, 'x').join('；')
  it('十個鍵都收；範圍、格子、行動、不認得的鍵、至少一個鍵', () => {
    expect(p({ voice: 2, wind: -1, cells: ['relay', 'murmur'], add_card: 'card_x', opponent_pr_first_round: 2, strength: -2, opponent_pr_per_round: 1, opponent_voice: 3, opponent_cells: ['kaleido'], opponent_cost: { lawyer: 1 } })).toBe('')
    expect(p({ voice: 11 })).toContain('x.voice')
    expect(p({ strength: 3 })).toContain('x.strength')
    expect(p({ opponent_pr_per_round: -4 })).toContain('x.opponent_pr_per_round')
    expect(p({ wind: 1.5 })).toContain('x.wind')
    expect(p({ cells: ['moon'] })).toContain('x.cells')
    expect(p({ opponent_cells: [] })).toContain('x.opponent_cells')
    expect(p({ opponent_cost: { nuke: 1 } })).toContain('x.opponent_cost')
    expect(p({ opponent_cost: { lawyer: 11 } })).toContain('x.opponent_cost')
    expect(p({ opponent_cost: {} })).toContain('x.opponent_cost')
    expect(p({ opponent_strength: 1 })).toContain('x.opponent_strength 不是可以用的鍵')
    expect(p({})).toContain('至少要寫一個')
    expect(p({ link: 'lk', stage: 2 })).toContain('不是可以用的鍵')
    expect(opinionOpenProblems({ link: 'lk', stage: 2, voice: 1 }, 'x', ['link', 'stage'])).toEqual([])
    expect(p('voice')).toContain('輿論開場的一列')
  })
  it('格子與行動 id 和 opinion 自己的表一樣', () => {
    expect([...OPINION_CELL_IDS]).toEqual([...OPINION_CELLS])
    expect([...OPINION_ACTION_IDS]).toEqual([...ACTION_IDS])
  })
})

describe('不變式 2412：四處收同一列', () => {
  const ROW = { voice: 1, strength: 1, opponent_pr_per_round: 1, opponent_voice: 2, opponent_cells: ['kaleido'], opponent_cost: { lawyer: 1 } }
  const cm = (over: Rec): Rec => ({ ...structuredClone(OP_COMMISSION), id: 'cm_c_x', links: { lk_x: { type: 'open', name: '一個連動' } }, ...over })
  it('副本的 from_links（另收 link、stage；stage 要在階段數內）', () => {
    const setup = (rows: Rec[]): Rec => ({ ...structuredClone((OP_COMMISSION as Rec).opinion_setup) as Rec, from_links: rows })
    expect(commissionProblems(cm({ opinion_setup: setup([{ link: 'lk_x', stage: 3, ...ROW }]) }))).toEqual([])
    expect(commissionProblems(cm({ opinion_setup: setup([{ link: 'lk_x', stage: 4, voice: 1 }]) })).join('；')).toContain('stage')
    expect(commissionProblems(cm({ opinion_setup: setup([{ link: 'lk_x', voice: 1, foo: 1 }]) })).join('；')).toContain('foo')
    expect(commissionProblems(cm({ opinion_setup: setup([{ link: 'lk_x', voice: 20 }]) })).join('；')).toContain('voice')
  })
  it('副本的 mod_fx[].opinion', () => {
    expect(commissionProblems(cm({ mod_fx: [{ id: 'm1', stage: 1, opinion: ROW }] }))).toEqual([])
    expect(commissionProblems(cm({ mod_fx: [{ id: 'm1', opinion: { strength: 5 } }] })).join('；')).toContain('strength')
  })
  it('模板的 from_links（另收 link）', () => {
    expect(opinionTemplateProblems({ topic_kind: 'smear', from_links: [{ link: 'lk_x', ...ROW }] })).toEqual([])
    expect(opinionTemplateProblems({ topic_kind: 'smear', from_links: [{ link: 'lk_x', stage: 2, voice: 1 }] }).join('；')).toContain('stage')
  })
  it('詞條的 effect.opinion（also 也收）；寫 opinion 的那一筆只能有它', () => {
    const md = (effect: Rec): Rec => ({ id: 'md_x', name: '詞條', text: '一個詞條。', effect })
    expect(modifierProblems(md({ opinion: ROW }))).toEqual([])
    expect(modifierProblems(md({ stage: 'decisive', opinion: { opponent_cells: ['kaleido'] }, also: [{ stage: 'pick', opinion: { strength: -1 } }, { stage: 'pick', foes_plus: 1 }] }))).toEqual([])
    expect(modifierProblems(md({ opinion: { voice: 1 }, foes_plus: 1 })).join('；')).toContain('opinion')
    expect(modifierProblems(md({ opinion: { opponent_strength: 1 } })).join('；')).toContain('opponent_strength')
  })
  it('COMMISSION_TEMPLATES 輿論面七個詞條的正式寫法都收得下', () => {
    const SEVEN: Record<string, Rec> = {
      opponent_preempt: { opinion: { wind: -1, opponent_pr_first_round: 2 } },
      bot_army: { opinion: { opponent_pr_per_round: 1 } },
      lawyers_ready: { opinion: { opponent_cost: { lawyer: 1 } } },
      hot_topic: { opinion: { voice: 2, opponent_voice: 2 } },
      slow_news_day: { opinion: { strength: -1 } },
      kaleido_interested: { stage: 'decisive', opinion: { opponent_cells: ['kaleido'] } },
      idol_involved: { opinion: { opponent_cells: ['fanclub'] }, also: [{ stage: 'pick', extra_encounter: { ranks: ['minion', 'minion'], faction: 'guard' } }] },
      // M7-engine-followups-5「M7-engine-C 的近似建議」：同一件事兩邊都發
      double_booked: { opinion: { strength: 1 }, also: [{ stage: 'decisive', foes_add: ['elite', 'minion', 'minion'] }] },
    }
    for (const [id, effect] of Object.entries(SEVEN)) expect(modifierProblems({ id, name: id, text: `${id}。`, effect }), id).toEqual([])
  })
})

// ---- 生成（testWorld 的中間人；暗殺改成主面輿論：第二階段可選輿論、第三階段只有輿論） ----
function genWorld(mods: Rec[]): { g: G; fixer: FixerEntry } {
  const pack = testWorld()
  const c = pack.content as unknown as Record<string, Rec[]>
  c.commission_type = c.commission_type!.map((t) => {
    if (t.id !== 't_tw_hit') return t
    const { decisive: _d, ...rest } = t
    return {
      ...rest, main: 'opinion', stages: [t.stages[0], { name: '靠近他', faces: ['meat', 'opinion'] }, { name: '輿論戰', faces: ['opinion'] }],
      gives: { meat: ['lk_tw_key', 'lk_tw_tip', 'lk_c_foot', 'lk_c_mail'] },
      opinion: { topic_kind: 'smear', from_links: [{ link: 'lk_c_foot', voice: 1 }, { link: 'lk_c_mail', opponent_cost: { lawyer: 1 } }] },
    }
  })
  c.commission_link = [...c.commission_link!, { id: 'lk_c_foot', name: '拍到現場', from: 'meat', to: 'opinion', type: 'open' }, { id: 'lk_c_mail', name: '內部郵件', from: 'meat', to: 'opinion', type: 'open' }]
  c.pr_opponent = [...(c.pr_opponent ?? []), OP_FOE_BASIC]
  c.commission_modifier = mods
  const g = makeWorldGame({ world: pack }).game
  return { g, fixer: g.k.content.get('fixer', 'fx_tw_broker') as unknown as FixerEntry }
}
const offers = (w: { g: G; fixer: FixerEntry }, n = 6): Offer[] => Array.from({ length: n }, (_, i) => generate(w.g.k, w.g.state, { fixer: w.fixer, seed: `c${i}` })!)

describe('不變式 2413：生成時 effect.opinion 寫進 mod_fx', () => {
  it('decisive 是最後一個階段；pick 落在有輿論面的階段；過副本的檢查', () => {
    const w = genWorld([{ id: 'md_c_op', name: '測試', text: '測試。', effect: { stage: 'decisive', opinion: { opponent_cells: ['kaleido'] }, also: [{ stage: 'pick', opinion: { strength: 1 } }] } }])
    for (const o of offers(w)) {
      expect(o.commission.modifiers).toEqual(['md_c_op'])
      const fx = o.commission.mod_fx as Rec[]
      expect(fx[0]).toEqual({ id: 'md_c_op', stage: 3, opinion: { opponent_cells: ['kaleido'] } })
      expect([2, 3]).toContain(fx[1]!.stage)
      expect(fx[1]!.opinion).toEqual({ strength: 1 })
      expect(commissionProblems(o.commission as Rec)).toEqual([])
      expect(w.g.k.content.validate('commission', [o.commission])).toEqual([])
    }
  })
  it('沒寫 stage 的不寫 stage（每一場輿論戰都算）', () => {
    const w = genWorld([{ id: 'md_c_all', name: '測試', text: '測試。', effect: { opinion: { strength: -1 } } }])
    for (const o of offers(w, 3)) expect(o.commission.mod_fx).toEqual([{ id: 'md_c_all', opinion: { strength: -1 } }])
  })
})

describe('不變式 2414：開輿論面時 setup.opinion.mods 是這一段生效的詞條列；effectsFor().from 不記它', () => {
  it('effectsFor 照階段收列；開戰的開場表有 mod 的項', () => {
    const g = opGame({ modFx: [{ id: 'm_a', stage: 1, opinion: { opponent_voice: 1 } }, { id: 'm_b', stage: 3, opinion: { wind: -1 } }, { id: 'm_c', opinion: { strength: 1 } }] })
    const run = runOf(g)
    expect(effectsFor(run, 1).opinion).toEqual([{ mod: 'm_a', opponent_voice: 1 }, { mod: 'm_c', strength: 1 }])
    expect(effectsFor(run, 3).opinion).toEqual([{ mod: 'm_b', wind: -1 }, { mod: 'm_c', strength: 1 }])
    expect(effectsFor(run, 1).from).toEqual([])
    const rs = openOp(g)
    const owners = beats(rs, 'opinion.open').map((b) => b.data.owner)
    expect(owners).toContain('mod:m_a')
    expect(owners).toContain('mod:m_c')
    expect(owners).not.toContain('mod:m_b')
    expect(rs.flatMap((r) => r.timeline.map((b) => b.text)).join('\n')).toContain('委託的狀況')
  })
})

// ---- 開場表 ----
const TOPIC = (OP_COMMISSION.opinion_setup as Rec).topic
const faceSetup = (opinion: Rec, o: Rec = {}): FaceSetup => ({
  commission: 'cm_c_op', stage: 1, face: 'opinion', branch: 'assault', branch_kind: 'assault', links: [], decisive: false, where: {},
  opinion: { topic: TOPIC, opponent: FOE, ...opinion }, ...o,
}) as FaceSetup

describe('不變式 2415：開場表的 mod 項與預覽的合計', () => {
  it('順序：底子、from_links、mod、分支；合計多對手的欄位', () => {
    const g = makeBodyGame({ world: mediaWorld() }).game
    const pv = faceStartPreview(g.k, g.state, faceSetup({
      base: { voice: 1 }, from_links: [{ link: 'lk_x', wind: 1, cells: ['relay'] }],
      mods: [{ mod: 'm_a', strength: 1, opponent_pr_per_round: 1, opponent_pr_first_round: 2, opponent_voice: 2, opponent_cells: ['kaleido', 'relay'], opponent_cost: { lawyer: 1 } }],
    }, { links: ['lk_x'], open: { voice: 1 } }))
    expect(pv.block).toBeNull()
    expect(pv.items.map((i) => [i.source, i.link ?? i.mod ?? null])).toEqual([['base', null], ['link', 'lk_x'], ['mod', 'm_a'], ['branch', null]])
    expect(pv.items[2]!.line).toContain('委託的狀況')
    expect(pv.total).toEqual({ voice: 2, wind: 1, cells: ['relay'], cards: [], foe_pr_first: -2, strength: 1, foe_pr_round: -1, foe_voice: 2, foe_cells: ['kaleido'], foe_cost: { lawyer: 1 } })
    expect(pv.foe).toMatchObject({ id: 'pr_c', strength: 2 })
  })
})

describe('不變式 2416：strength 加減後夾在 1～3；開場與預覽一樣', () => {
  it('+2 +2 夾到 3；−2 夾到 1', () => {
    const g = makeBodyGame({ world: mediaWorld() }).game
    expect(faceStartPreview(g.k, g.state, faceSetup({ mods: [{ mod: 'a', strength: 2 }, { mod: 'b', strength: 2 }] })).foe!.strength).toBe(3)
    expect(faceStartPreview(g.k, g.state, faceSetup({ mods: [{ mod: 'a', strength: -2 }] })).foe!.strength).toBe(1)
    const h = opGame({ modFx: [{ id: 'm1', opinion: { strength: 2 } }, { id: 'm2', opinion: { strength: 2 } }] })
    const rs = openOp(h)
    expect(W(h).foe.strength).toBe(3)
    expect(beats(rs, 'opinion.start')[0]!.data.strength).toBe(3)
  })
})

describe('不變式 2417：opponent_pr_per_round 每一回合都算、最少 1；第一回合的只算一次', () => {
  it('強度 1：每回合 2 + 1；第一回合再 +2', () => {
    const g = opGame({ modFx: [{ id: 'm1', opinion: { opponent_pr_per_round: 1, opponent_pr_first_round: 2 } }] })
    openOp(g)
    expect(W(g).foe_state.pr_round).toBe(1)
    expect(beats(g.commit(endTurn(g.k, g.state, {})), 'opinion.foe.start')[0]!.data.pts).toBe(5)
    expect(beats(g.commit(endTurn(g.k, g.state, {})), 'opinion.foe.start')[0]!.data.pts).toBe(3)
  })
  it('−3：每回合最少 1', () => {
    const g = opGame({ modFx: [{ id: 'm1', opinion: { opponent_pr_per_round: -3 } }] })
    openOp(g)
    expect(foePreview(g.k, g.state)!.pts).toBe(1)
    expect(beats(g.commit(endTurn(g.k, g.state, {})), 'opinion.foe.start')[0]!.data.pts).toBe(1)
  })
})

describe('不變式 2418：opponent_cost 蓋掉招牌與行動表', () => {
  it('actionCost：開場表的 → 招牌的 → 行動表', () => {
    const w = (cost?: Rec, sig?: Rec): War => ({ foe_state: { ...(cost ? { cost } : {}) }, foe: { ...(sig ? { signature: { effect: { cost: sig } } } : {}) } }) as unknown as War
    expect(actionCost(w({ lawyer: 1 }, { lawyer: 3 }), 'lawyer', 2)).toBe(1)
    expect(actionCost(w(undefined, { lawyer: 3 }), 'lawyer', 2)).toBe(3)
    expect(actionCost(w(), 'lawyer', 2)).toBe(2)
  })
  it('律師函只花 1 點：foePreview 與對手的回合', () => {
    const plain = opGame()
    openOp(plain)
    expect(foePreview(plain.k, plain.state)!.actions.find((a) => a.id === 'lawyer')!.cost).toBe(2)
    const g = opGame({ modFx: [{ id: 'm1', opinion: { opponent_cost: { lawyer: 1 } } }] })
    openOp(g)
    expect(W(g).foe_state.cost).toEqual({ lawyer: 1 })
    expect(foePreview(g.k, g.state)!.actions.find((a) => a.id === 'lawyer')!.cost).toBe(1)
    const law = beats(g.commit(endTurn(g.k, g.state, {})), 'opinion.foe.lawyer')
    expect(law.length).toBeGreaterThan(0)
    expect(law[0]!.data.cost).toBe(1)
  })
})

describe('不變式 2419：opponent_cells、opponent_voice', () => {
  it('沒人的格子才給對手（你開場的那一格不動）；對手的開場聲量記在開場的那一拍', () => {
    const g = opGame({ modFx: [{ id: 'm1', opinion: { opponent_cells: ['kaleido', 'whisper'], opponent_voice: 2 } }] })
    const rs = openOp(g)
    expect(W(g).cells.kaleido.owner).toBe('foe')
    expect(W(g).cells.whisper.owner).toBe('you')
    const b = beats(rs, 'opinion.open').find((x) => x.data.owner === 'mod:m1')!
    expect(b.data).toMatchObject({ foe_voice: 2, foe_cells: ['kaleido'] })
  })
})

describe('不變式 2420：openProblems 與 warProblems 驗新欄位', () => {
  it('openProblems', () => {
    const o = (x: Rec): string => openProblems({ owner: 't', line: '測試', ...x }).join('；')
    expect(o({ foe_pr_round: 3, foe_voice: -10, foe_cells: ['tape'], foe_cost: { lawyer: 0 } })).toBe('')
    expect(o({ foe_pr_round: 4 })).toContain('foe_pr_round')
    expect(o({ foe_voice: 11 })).toContain('foe_voice')
    expect(o({ foe_cells: ['moon'] })).toContain('foe_cells')
    expect(o({ foe_cost: { nuke: 1 } })).toContain('foe_cost')
  })
  it('warProblems', () => {
    const g = opGame({ modFx: [{ id: 'm1', opinion: { opponent_pr_per_round: 1, opponent_cost: { lawyer: 1 } } }] })
    openOp(g)
    expect(warProblems(W(g))).toEqual([])
    const bad = structuredClone(W(g)) as Rec
    bad.foe_state.pr_round = 1.5
    bad.foe_state.cost = { nuke: 1 }
    const p = warProblems(bad).join('；')
    expect(p).toContain('foe_state.pr_round')
    expect(p).toContain('foe_state.cost')
  })
})

// ---- 事件效果 commission_link ----
describe('不變式 2421：commission_link 的格式', () => {
  it('link／opinion 只寫一個；stage 只和種類或 opinion；name 是 1～20 字、只和種類或 opinion；opinion 照一列', () => {
    const g = officeGame()
    const v = (e: Rec): string => g.k.effects.validate([{ kind: 'commission_link', ...e }], ctxOf(g)).join('；')
    expect(v({ link: 'ease', stage: 'last', name: '線人' })).toBe('')
    expect(v({ link: 'lk_b' })).toBe('')
    expect(v({ opinion: { wind: -1 }, stage: 'next', name: '風聲' })).toBe('')
    expect(v({ link: 'ease', asked: '幫我找條路' })).toBe('')
    expect(v({})).toContain('link 與 opinion')
    expect(v({ link: 'ease', opinion: { voice: 1 } })).toContain('link 與 opinion')
    expect(v({ link: 'lk_b', stage: 'next' })).toContain('stage 只能和')
    expect(v({ link: 'ease', stage: 'first' })).toContain('stage 只能是')
    expect(v({ link: 'ease', name: '' })).toContain('name')
    expect(v({ link: 'ease', name: '一'.repeat(21) })).toContain('name')
    expect(v({ link: 'lk_b', name: '別的名字' })).toContain('name 只能和')
    expect(v({ opinion: { voice: 11 } })).toContain('opinion.voice')
    expect(v({ link: 'ease', foo: 1 })).toContain('foo')
  })
})

describe('不變式 2422：寫種類先挑現成的，挑不到做 ev_<種類>_s<階段>', () => {
  it('next 挑作用得最早的；last 挑最後一個階段的；同一批第二筆照第一筆之後的狀態挑', () => {
    const g = officeGame()
    expect(linkTargets(runOf(g), 'lk_a')).toEqual([3])
    expect(linkTargets(runOf(g), 'lk_b')).toEqual([2])
    const r = grant(g, [{ kind: 'commission_link', link: 'ease' }, { kind: 'commission_link', link: 'ease' }, { kind: 'commission_link', link: 'skip' }])
    expect(r.lines).toEqual(['拿到連動「內線」（對第 2 階段）。', '拿到連動「後門的班表」（對第 3 階段）。', '拿到連動「平面圖」（對第 2 階段）。'])
    const run = runOf(g)
    expect(run.links).toEqual([{ id: 'lk_b', from: 1, face: 'meat' }, { id: 'lk_a', from: 1, face: 'meat' }, { id: 'lk_s', from: 1, face: 'meat' }])
    expect(effectsFor(run, 2)).toMatchObject({ half: true, skip: true })
    expect(effectsFor(run, 3).minus).toBe(1)
    const h = officeGame()
    grant(h, [{ kind: 'commission_link', link: 'ease', stage: 'last' }])
    expect(runOf(h).links.map((l) => l.id)).toEqual(['lk_a'])
  })
  it('挑不到：做一個近似的（效果照表、帶階段；name 有寫用它的）；effectsFor 在那一段讀得到', () => {
    const g = officeGame()
    const r = grant(g, [{ kind: 'commission_link', link: 'open' }, { kind: 'commission_link', link: 'skip', stage: 'last', name: '線人的平面圖' }])
    expect(r.lines).toEqual(['拿到連動「事件給的開路」（對第 2 階段）。', '拿到連動「線人的平面圖」（對第 3 階段）。'])
    const run = runOf(g)
    expect(run.def.links.ev_open_s2).toEqual({ type: 'open', name: '事件給的開路', effect: { ...EVENT_LINK_EFFECT.open, stage: 2 } })
    expect(run.def.links.ev_skip_s3).toEqual({ type: 'skip', name: '線人的平面圖', effect: { ...EVENT_LINK_EFFECT.skip, stage: 3 } })
    expect(effectsFor(run, 2)).toMatchObject({ gateOpen: true, alertDelta: -10 })
    expect(effectsFor(run, 2).from).toContain('ev_open_s2')
    expect(effectsFor(run, 3).skip).toBe(true)
    expect(commissionProblems(run.def as unknown as Rec)).toEqual([])
  })
})

describe('不變式 2423：拿不到的整筆拿掉，不把原因寫給玩家看；AI 只能寫種類、一件事最多一筆', () => {
  const gone = (g: G, e: Rec, source: EffectCtx['source'] = 'builtin'): void => {
    const r = g.k.effects.resolve([{ kind: 'commission_link', ...e }], ctxOf(g, source))
    expect(r.errors).toEqual([])
    expect(r.changes).toEqual([])
    expect(r.lines).toEqual([])
    expect(r.clamps.filter((c) => c.notice)).toEqual([])
  }
  const why = (g: G, e: Rec): string => {
    const p = planLink(readRun(g.state), { kind: 'commission_link', ...e })
    return p.ok ? '' : p.why
  }
  it('不在副本裡、最後一個階段、已經拿過、id 查不到、沒有輿論戰', () => {
    const none = makeWorldGame().game
    gone(none, { link: 'ease' })
    expect(why(none, { link: 'ease' })).toContain('不在委託的副本裡')
    const g = officeGame()
    gone(g, { link: 'lk_nope' })
    expect(why(g, { link: 'lk_nope' })).toContain('沒有那個連動')
    gone(g, { opinion: { voice: 1 } })
    expect(why(g, { opinion: { voice: 1 } })).toContain('沒有輿論戰')
    grant(g, [{ kind: 'commission_link', link: 'lk_b' }])
    gone(g, { link: 'lk_b' })
    expect(why(g, { link: 'lk_b' })).toContain('已經拿到')
    grant(g, [{ kind: 'commission_link', link: 'open' }])
    gone(g, { link: 'open' })
    expect(why(g, { link: 'open' })).toContain('已經有一樣的開路')
    ;(g.state.ext.commission as Rec).stage = 3
    gone(g, { link: 'ease' })
    expect(why(g, { link: 'ease' })).toContain('最後一個階段')
  })
  it('AI：指定 id 與 opinion 拿掉；兩筆種類只算第一筆', () => {
    const g = officeGame()
    gone(g, { link: 'lk_b' }, 'ai')
    gone(g, { opinion: { voice: 1 } }, 'ai')
    const r = g.k.effects.resolve([{ kind: 'commission_link', link: 'ease' }, { kind: 'commission_link', link: 'skip' }], ctxOf(g, 'ai'))
    expect(r.effects).toHaveLength(1)
    expect(r.clamps.map((c) => c.notice).join('；')).toContain('最多給一個連動')
  })
})

describe('不變式 2424：寫 opinion：ev_op_<n> 綁在一場輿論戰', () => {
  it('還沒開打的這一段（選面之前）算；進 run.links 與 def.links，from_links 加一列帶 stage', () => {
    const g = opGame()
    const r = grant(g, [{ kind: 'commission_link', opinion: { cells: ['relay'], voice: 1 } }])
    expect(r.lines).toEqual(['拿到連動「事件給的輿論加成」（第 1 階段的輿論戰開場）。'])
    const run = runOf(g)
    expect(run.links).toEqual([{ id: 'ev_op_1', from: 1, face: 'opinion' }])
    expect(run.def.links.ev_op_1).toEqual({ type: 'ease', name: '事件給的輿論加成', effect: { stage: 1 } })
    expect(run.def.opinion_setup!.from_links).toEqual([{ link: 'ev_op_1', stage: 1, cells: ['relay'], voice: 1 }])
    expect(commissionProblems(run.def as unknown as Rec)).toEqual([])
    openOp(g)
    expect(W(g).cells.relay.owner).toBe('you')
  })
  it('stage last：第三階段那一場；這一段的輿論戰不算；麻煩的那一列是 trouble', () => {
    const g = opGame()
    grant(g, [{ kind: 'commission_link', opinion: { cells: ['relay'] }, stage: 'last' }, { kind: 'commission_link', opinion: { wind: -1 }, name: '對手先放了風聲' }])
    const run = runOf(g)
    expect(run.def.opinion_setup!.from_links).toEqual([{ link: 'ev_op_1', stage: 3, cells: ['relay'] }, { link: 'ev_op_2', stage: 1, wind: -1 }])
    expect(run.def.links.ev_op_2).toEqual({ type: 'trouble', name: '對手先放了風聲', effect: { stage: 1 } })
    openOp(g)
    expect(W(g).cells.relay.owner).toBeNull()
  })
  it('選了現實面之後：next 是後面那一場（第三階段）；純函式 planLink 不改狀態', () => {
    const g = opGame()
    g.commit(chooseFace(g.k, g.state, 'meat'))
    const before = structuredClone(runOf(g))
    const plan = planLink(runOf(g), { kind: 'commission_link', opinion: { voice: 1 } })
    expect(plan).toMatchObject({ ok: true, id: 'ev_op_1', target: 3 })
    expect(runOf(g)).toEqual(before)
  })
})

describe('不變式 2425：參數表與欄位表', { tags: ['code'] }, () => {
  const read = (rel: string): Rec => JSON.parse(readFileSync(fileURLToPath(new URL(`../../data/schemas/${rel}`, import.meta.url)), 'utf8')) as Rec
  it('effect/commission_link.json 的例子過得了格式檢查', () => {
    const table = read('params/effect/commission_link.json')
    const g = officeGame()
    expect(table.examples.length).toBeGreaterThan(0)
    for (const ex of table.examples as Rec[]) expect(g.k.effects.validate([ex], ctxOf(g)), JSON.stringify(ex)).toEqual([])
  })
  it('commission_modifier、commission、commission_type 收新鍵', () => {
    const md = read('commission_modifier.json')
    expect(Object.keys(md.properties.effect.properties.opinion.properties)).toEqual(expect.arrayContaining(['strength', 'opponent_pr_per_round', 'opponent_voice', 'opponent_cells', 'opponent_cost']))
    expect(md.properties.effect.properties.also.items.properties.opinion).toBeDefined()
    const cm = read('commission.json')
    expect(Object.keys(cm.properties.opinion_setup.properties.from_links.items.properties)).toEqual(expect.arrayContaining(['link', 'stage', 'strength', 'opponent_cost']))
    expect(cm.properties.mod_fx.items.properties.opinion).toBeDefined()
    const ct = read('commission_type.json')
    expect(Object.keys(ct.properties.opinion.properties.from_links.items.properties)).toEqual(expect.arrayContaining(['link', 'strength', 'opponent_cells']))
  })
})
