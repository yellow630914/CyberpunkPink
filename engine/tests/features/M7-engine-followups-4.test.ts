// dev/work/M7-engine-followups-4.md（匯入欄位表與引擎缺口；2026-12-05）的驗收。不變式 2110～2123（2124～2149 保留）。
// 規格：dev/adr/0035；import-plan 第 9 節 L5、S1～S3、T1～T11 (c)；DOC-L-fields 第 3 節；M7-ui-wire-3「引擎要補的」。
// 跑法：npx vitest run tests/features/M7-engine-followups-4.test.ts

import { describe, expect, it } from 'vitest'
import type { ContentEntry, ContentPack, Feature, GameState, Report, ReportDraft, TextInfo, TimelineBeat } from '../../src'
import { ActionBlocked, PROVISIONAL_GRADE_BASE, attachActivityEnd, commitReport, createKernel, endActivity, inlinePartProblems } from '../../src'
import { allFeatures } from '../../src/features'
import { commissionFeature, chooseBranch, chooseFace, readRun } from '../../src/features/commission'
import type { CreationDraft } from '../../src/features/creation'
import { creationBlocks, creationSummary, perkSummary } from '../../src/features/creation'
import { constructWeapon } from '../../src/features/deck/battle'
import { DEFAULT_DECK_RULES } from '../../src/features/deck'
import type { FixerEntry, Offer } from '../../src/features/fixer'
import { buildOpinionSetup, generate, linkFaces, linkProblems, modifierProblems } from '../../src/features/fixer'
import { eventHits, eventsOf, peakHits } from '../../src/features/live'
import { goalMet, goalProblems, readGoal } from '../../src/features/live/model'
import type { War } from '../../src/features/opinion'
import { opinionFeature, playCard } from '../../src/features/opinion'
import { CORE_PACK } from '../../data'
import { METER_CONTENT, makeActor, makeGame, makeWorldGame, meterFeature, testMeter, testWorld } from '../../src/testkit'

type Rec = Record<string, any>
const full = () => makeGame({ features: allFeatures(), content: [CORE_PACK] } as never)
const beat = (tag: string, data: Rec = {}): TimelineBeat => ({ layer: 'meat', text: tag, tag, data })
const draftOf = (action: string, timeline: TimelineBeat[] = [], changes: ReportDraft['changes'] = []): ReportDraft => ({
  kind: 'event', action, location: {}, party: [], timeline, changes, outcome: { result: 'ok', summary: action },
})
const reason = (fn: () => unknown): string => {
  try { fn() } catch (e) { if (e instanceof ActionBlocked || e instanceof Error) return e.message; throw e }
  return ''
}

// =================================================================================================================================
// 第 1 項（L5）：直播目標的事件，報告裡已經有資料的六種
// =================================================================================================================================
describe('不變式 2110：新的六種事件從報告裡對出來（lethal_down、fake_card_played、opinion_cell_lost、opinion_result、alert_reach、trace_reach）', () => {
  const state = { battle: null } as unknown as GameState

  it('lethal_down：tag down、how 是 down、退出的是敵方才算；昏過去（burnout）、制伏、隊友倒下不算', () => {
    const d = draftOf('battle.step', [
      beat('down', { target: 'f1', how: 'down', side: 'foe' }),
      beat('down', { target: 'f2', how: 'burnout', side: 'foe' }),
      beat('subdue', { target: 'f3', how: 'subdued', side: 'foe' }),
      beat('down', { target: 'a1', how: 'down', side: 'ally' }),
    ])
    const ev = eventsOf(state, d)
    expect(ev.filter((e) => e === 'lethal_down')).toHaveLength(1)
    expect(ev.filter((e) => e === 'foe_down')).toHaveLength(3)
    // battle.end 重述的那一份照舊不算
    expect(eventsOf(state, { ...d, action: 'battle.end' })).toEqual([])
  })

  it('輿論戰的幾拍：打出假料、被搶走你的格（被擋下、從中立搶的不算）、結果帶 value；只看 action 是 opinion.* 的草稿', () => {
    const d = draftOf('opinion.turn', [
      beat('opinion.play', { card: 'c1', fake: true }), beat('opinion.play', { card: 'c2' }),
      beat('opinion.foe.capture', { cell: 'wall', from: 'you' }), beat('opinion.foe.capture', { cell: 'tape', from: 'none' }),
      beat('opinion.foe.capture', { cell: 'relay', def: 3, blocked: true }),
      beat('opinion.result', { outcome: 'major' }),
    ])
    expect(eventsOf(state, d)).toEqual(['fake_card_played', 'opinion_cell_lost', 'opinion_result'])
    const k = full().game.k
    expect(eventHits(k, state, d)).toEqual([{ event: 'fake_card_played' }, { event: 'opinion_cell_lost' }, { event: 'opinion_result', value: 'major' }])
    // 別的報告重述同樣的拍子不算
    expect(eventsOf(state, { ...d, action: 'commission.milestone' })).toEqual(['stage_done'])
  })

  it('alert_reach、trace_reach：草稿裡量表的變更照順序套（範圍照量表），比到過的最高值高才記一次，value 是新的最高值', () => {
    const { game } = full()
    const s = game.state
    const ch = (kind: string, key: string, o: Rec) => ({ op: 'meter', kind, key, ...o }) as ReportDraft['changes'][number]
    expect(peakHits(game.k, s, [ch('alert', 'm1', { delta: 30 }), ch('alert', 'm1', { delta: 40 }), ch('alert', 'm2', { delta: 10 })], undefined)).toEqual([{ event: 'alert_reach', value: 70 }])
    // 夾在範圍裡（警戒 0～100、追蹤度 −30～100）
    expect(peakHits(game.k, s, [ch('alert', 'm1', { set: 150 }), ch('trace', 'n1', { set: -50 })], undefined)).toEqual([{ event: 'alert_reach', value: 100 }, { event: 'trace_reach', value: -30 }])
    // 沒有超過這一場到過的最高值：不記
    expect(peakHits(game.k, s, [ch('alert', 'm1', { delta: 50 })], { alert_reach: 60 })).toEqual([])
    expect(peakHits(game.k, s, [ch('alert', 'm1', { delta: 61 })], { alert_reach: 60 })).toEqual([{ event: 'alert_reach', value: 61 }])
    // 別的量表、沒有量表變更：沒有
    expect(peakHits(game.k, s, [ch('rep', '_', { delta: 5 })], undefined)).toEqual([])
  })
})

describe('不變式 2111：目標的 check.value 與預設次數（帶數值的是門檻、帶結果的只數那個結果；次數都沒寫是至少一次）', () => {
  const ok = { text: '一句話。', scope: ['commission'] }
  it('格式：門檻事件要寫整數 value；opinion_result 的 value 只能是四種結果；其餘事件不能寫 value', () => {
    expect(goalProblems({ ...ok, check: { event: 'alert_reach', value: 60, count_max: 0 } })).toEqual([])
    expect(goalProblems({ ...ok, check: { event: 'alert_reach', count_max: 0 } }).join()).toContain('check.value')
    expect(goalProblems({ ...ok, check: { event: 'opinion_result', value: 'major' } })).toEqual([])
    expect(goalProblems({ ...ok, check: { event: 'opinion_result' } })).toEqual([])
    expect(goalProblems({ ...ok, check: { event: 'opinion_result', value: 'huge' } }).join()).toContain('major')
    expect(goalProblems({ ...ok, check: { event: 'crit', value: 1 } }).join()).toContain('只有帶數值或帶結果的事件')
    expect(goalProblems({ ...ok, check: { event: 'fake_card_played', count_max: 0 } })).toEqual([])
  })

  it('goalMet：門檻看最高值、結果看「事件:結果」的次數、沒寫次數是至少一次；readGoal 留著 value', () => {
    const under60 = { event: 'alert_reach', value: 60, count_max: 0 }
    expect(goalMet(under60, {}, {})).toBe(true)
    expect(goalMet(under60, { alert_reach: 3 }, { alert_reach: 59 })).toBe(true)
    expect(goalMet(under60, { alert_reach: 1 }, { alert_reach: 60 })).toBe(false)
    const zero = { event: 'alert_reach', value: 1, count_max: 0 }
    expect(goalMet(zero, { alert_reach: 1 }, { alert_reach: 0 })).toBe(true)
    const major = { event: 'opinion_result', value: 'major' }
    expect(goalMet(major, { opinion_result: 1, 'opinion_result:minor': 1 })).toBe(false)
    expect(goalMet(major, { opinion_result: 1, 'opinion_result:major': 1 })).toBe(true)
    expect(goalMet({ event: 'crit' }, {})).toBe(false)
    expect(goalMet({ event: 'crit' }, { crit: 1 })).toBe(true)
    expect(readGoal({ id: 'g', ...ok, check: under60 } as never)!.check).toEqual(under60)
  })
})

describe('不變式 2112：live.add 帶 value：數值記成這一場的最高值（peak），結果另外數「事件:結果」；report.before 接得上', () => {
  const session = (): Rec => ({
    id: 'ls1', mode: 'activity', template: 'st_commission', by: 'pc', where: {}, heat: 0, highlights: [], counts: {}, from: {}, tips: 0,
    goals: [{ id: 'goal_alert_under_60', text: '整趟警戒沒有到 60。', heat: 3, tip: 0, done: false, check: { event: 'alert_reach', value: 60, count_max: 0 } }],
  })
  it('直接寫 live.add：peak 取最高、結果的次數分開記；report.before 對出輿論戰的結果與假料', () => {
    const { game } = full()
    game.state.ext.live = { session: session(), seq: 1, log: [] }
    commitReport(game.k, game.state, draftOf('test.probe', [], [{ op: 'live.add', events: [{ event: 'alert_reach', heat: 0, report: 'r1', value: 40 }], heat: 0, tips: 0 } as never]))
    commitReport(game.k, game.state, draftOf('test.probe', [], [{ op: 'live.add', events: [{ event: 'alert_reach', heat: 0, report: 'r2', value: 65 }, { event: 'alert_reach', heat: 0, report: 'r2', value: 20 }], heat: 0, tips: 0 } as never]))
    const ses = (game.state.ext.live as Rec).session
    expect(ses.peak).toEqual({ alert_reach: 65 })
    expect(goalMet(ses.goals[0].check, ses.counts, ses.peak)).toBe(false)
    commitReport(game.k, game.state, draftOf('opinion.probe', [beat('opinion.play', { fake: true }), beat('opinion.result', { outcome: 'minor' })]))
    const after = (game.state.ext.live as Rec).session
    expect(after.counts).toMatchObject({ fake_card_played: 1, opinion_result: 1, 'opinion_result:minor': 1 })
  })

  it('value 不是整數也不是字的 live.add 被擋', () => {
    const { game } = full()
    game.state.ext.live = { session: session(), seq: 1, log: [] }
    expect(reason(() => commitReport(game.k, game.state, draftOf('test.probe', [], [{ op: 'live.add', events: [{ event: 'alert_reach', heat: 0, report: 'r1', value: 1.5 }], heat: 0, tips: 0 } as never])))).toContain('value')
  })
})

// =================================================================================================================================
// 輿論戰：打出假料的那一拍；對手的強度選填（S1）
// =================================================================================================================================
const OP_PACK: ContentPack = {
  id: 'fu4_op',
  content: {
    topic: [{ id: 'tp_x', name: '測試議題', kind: 'ignite', scores: { kaleido: 3, sakura: 2, nightingale: 1, tape: 1, doujin: 1, fanclub: 1, whisper: 1, wall: 1, relay: 0 }, involves: { factions: ['f_alpha'], people: [], types: ['scandal'] } }],
    pr_opponent: [
      { id: 'pr_nostr', name: '沒寫強度的對手', faction: 'f_alpha', start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'always' }] },
      { id: 'pr_two', name: '強度 2 的對手', start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'always' }], strength: 2 },
    ],
    opinion_card: [{ id: 'card_fake', name: '假料', kind: 'fuel', cost: 1, voice: 5, fake: true }, { id: 'card_true', name: '真料', kind: 'fuel', cost: 1, voice: 2 }],
  },
}
const opGame = () => makeGame({
  features: [opinionFeature], content: [METER_CONTENT, OP_PACK], seed: 7,
  actors: [makeActor({ id: 'bud', name: '夥伴', role: 'companion' })], patch: { time: { day: 3, hour: 10, minute: 0 } },
}).game
const warOf = (g: ReturnType<typeof opGame>): War => (g.state.ext.opinion as { war: War }).war

describe('不變式 2113：打出假料的那一拍（opinion.play）帶 fake: true；真料不帶', () => {
  it('同一場先打真料、再打假料', () => {
    const g = opGame()
    g.launch('opinion', { topic: 'tp_x', foe: 'pr_two' })
    warOf(g).hand = ['card_true', 'card_fake']
    const t = playCard(g.k, g.state, { index: 0 })
    expect(t.timeline.find((b) => b.tag === 'opinion.play')!.data).not.toHaveProperty('fake')
    g.commit(t)
    const f = playCard(g.k, g.state, { index: 0 })
    expect(f.timeline.find((b) => b.tag === 'opinion.play')!.data).toMatchObject({ card: 'card_fake', fake: true })
  })
})

describe('不變式 2114：pr_opponent 的 strength 選填；強度照「這一場指定的 → 對手寫的 → 規則表 generic.strength 照等級」', () => {
  it('沒寫強度的對手：等級 1 是 1、等級 5 是 3（generic.strength）；這一場指定的蓋掉；寫了強度的照寫的', () => {
    const at = (setup: Rec): number => {
      const g = opGame()
      g.launch('opinion', { topic: 'tp_x', ...setup })
      return warOf(g).foe.strength
    }
    expect(at({ foe: 'pr_nostr' })).toBe(1)
    expect(at({ foe: 'pr_nostr', grade: 5 })).toBe(3)
    expect(at({ foe: 'pr_nostr', grade: 5, strength: 2 })).toBe(2)
    expect(at({ foe: 'pr_two' })).toBe(2)
  })
  it('格式：沒寫可以，寫了要是 1～3', () => {
    const k = createKernel([opinionFeature])
    expect(() => k.content.load('pr_opponent', [{ id: 'pr_ok', name: 'x', start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'always' }] }])).not.toThrow()
    expect(() => k.content.load('pr_opponent', [{ id: 'pr_bad', name: 'x', strength: 4, start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'always' }] }])).toThrow(/strength/)
  })
})

// =================================================================================================================================
// 連動（S2、S3）：from／to 陣列、trouble、major_only、結果連動的共用預設
// =================================================================================================================================
const fixerOf = (g: { k: { content: { get: (k: string, id: string) => unknown } } }): FixerEntry => g.k.content.get('fixer', 'fx_tw_broker') as FixerEntry
const worldWith = (patch: (c: Record<string, Rec[]>) => void) => {
  const pack = testWorld()
  patch(pack.content as unknown as Record<string, Rec[]>)
  return makeWorldGame({ world: pack }).game
}
const genMany = (g: ReturnType<typeof worldWith>, n = 30): Offer[] => Array.from({ length: n }, (_, i) => generate(g.k, g.state, { fixer: fixerOf(g), seed: `fu4_${i}` })).filter((o): o is Offer => o !== null && typeof o !== 'string')

describe('不變式 2115：commission_link 的 from、to 收一個面或面的陣列；生成時每一面各自是候選（類型的 gives 照給的那一面限制）', () => {
  it('linkProblems：陣列要不空、不重複、每一項是面；linkFaces 都當陣列看', () => {
    const base = { name: 'x', type: 'ease' }
    expect(linkProblems({ ...base, from: ['meat', 'net'], to: 'meat' })).toEqual([])
    expect(linkProblems({ ...base, from: [], to: 'meat' }).join()).toContain('from')
    expect(linkProblems({ ...base, from: ['meat', 'meat'], to: 'meat' }).join()).toContain('from')
    expect(linkProblems({ ...base, from: 'meat', to: ['net', 'sky'] }).join()).toContain('to')
    expect(linkFaces('net')).toEqual(['net'])
    expect(linkFaces(['meat', 'opinion'])).toEqual(['meat', 'opinion'])
  })

  it('門禁卡寫成 from [meat, net]、to [meat, net]：只有現實面的類型照樣挑得到、開出借助它的分支', () => {
    const g = worldWith((c) => {
      c.commission_link = c.commission_link!.map((l) => (l.id === 'lk_tw_key' ? { ...l, from: ['meat', 'net'], to: ['meat', 'net'] } : l))
    })
    const offers = genMany(g)
    expect(offers.length).toBeGreaterThan(0)
    const withKey = offers.filter((o) => (o.commission.links as Rec).lk_tw_key)
    expect(withKey.length).toBeGreaterThan(0)
    for (const o of withKey) {
      const branches = (o.commission.stages as Rec[]).flatMap((s) => (s.faces.meat?.branches ?? []) as Rec[])
      expect(branches.some((b) => b.id === 'via_lk_tw_key')).toBe(true)
    }
  })
})

describe('不變式 2116：連動的種類多了 trouble（麻煩）；op_major、op_minor、op_lost 這三個 id 的 commission_link 是結果連動的共用預設，一般的挑選不挑', () => {
  it('trouble 收；結果連動照模板的 results，沒寫的那一種用共用預設', () => {
    expect(linkProblems({ name: '輿論敗', from: 'opinion', to: 'meat', type: 'trouble' })).toEqual([])
    expect(linkProblems({ name: 'x', from: 'opinion', to: 'meat', type: 'bad' }).join()).toContain('trouble')
    const built = buildOpinionSetup({
      tpl: { topic_kind: 'smear', results: { major: { type: 'open', name: '模板寫的大勝' } } } as never, commission: 'cm_1', kindName: '抹黑', factionName: '某勢力', target: 'f_a', employer: undefined,
      opponent: 'pr_generic', strength: 1, rounds: 4, scores: {}, types: [], links: {},
      defaults: { op_major: { type: 'ease', name: '共用的大勝' }, op_lost: { type: 'trouble', name: '共用的輿論敗', effect: { alert_start: 15 } } },
    })
    expect(built.links).toEqual({ op_major: { type: 'open', name: '模板寫的大勝' }, op_lost: { type: 'trouble', name: '共用的輿論敗', effect: { alert_start: 15 } } })
  })

  it('生成時不挑結果連動與麻煩：內容裡多了 op_minor（現實給現實）與一筆 trouble，挑出來的連動照舊只有門禁卡與班表', () => {
    const g = worldWith((c) => {
      c.commission_link = [...c.commission_link!, { id: 'op_minor', name: '小勝', from: 'meat', to: 'meat', type: 'ease' }, { id: 'lk_tw_trouble', name: '麻煩', from: 'meat', to: 'meat', type: 'trouble' }]
      c.commission_type = c.commission_type!.map((t) => ({ ...t, gives: {} }))
    })
    const ids = new Set(genMany(g).flatMap((o) => Object.keys(o.commission.links as Rec)))
    expect(ids.has('op_minor')).toBe(false)
    expect(ids.has('lk_tw_trouble')).toBe(false)
    expect(ids.size).toBeGreaterThan(0)
  })
})

// ---- major_only：commission 的輿論面（替身活動交回結果；寫法同 M5-commission-opinion） ----
const OP_LINKS = { tip: { type: 'ease', name: '內線', major_only: true }, op_major: { type: 'ease', name: '大勝的餘威' } }
const opFace = (gives?: string): Rec => ({ gives, rounds: 3, opponent: { strength: 2 }, branches: [{ id: 'assault', kind: 'assault' }] })
const CM_OP: Rec = {
  id: 'cm_fu4', name: '三階段的輿論委託', kind: 'smear', main: 'opinion', scale: 'small', grade: 3, target_faction: 'hizakura', employer: 'nora', district: 'glass_shore',
  opinion_setup: { topic: { id: 'tp', kind: 'ignite', rounds: 4 }, opponent: { id: 'pr_x', strength: 1 } }, links: OP_LINKS,
  stages: [{ name: '造勢', faces: { opinion: opFace('tip') } }, { name: '對質', faces: { opinion: opFace() } }, { name: '決戰', faces: { opinion: opFace() } }],
}
const CM_PACK: ContentPack = {
  id: 'fu4_cm',
  content: {
    skill: [{ id: 'stealth', attr: 'reflex', name: 'stealth', desc: 'stealth。' }], faction: ['hizakura', 'nora'].map((id) => ({ id, name: id, short: id, class: 'corp' })) as never,
    commission: [CM_OP as never],
    defeat_event: [{ id: 'df_x', name: '戰敗', kind: 'custom', factions: [], fails_commission: true, versions: { default: { text: '你被帶走了。', effects: [] } } }] as never,
  },
}
const FAKE_OP: Feature = {
  id: 'fake_op',
  install(k) {
    k.activity.define({
      kind: 'face.opinion', owner: 'fake_op', order: 50,
      active: (s) => (s.ext.fake_op ? { id: 'face.opinion', label: '輿論' } : null),
      allow: ['commit:fake_op.'], reason: () => '替身活動開著。',
      start: (_k, _s, setup, origin) => [{
        kind: 'event', action: 'fake_op.open', location: {}, party: [], timeline: [],
        changes: [{ op: 'ext', key: 'fake_op', value: { setup, origin } }], outcome: { result: 'open', summary: 'face.opinion 開了。' },
      }],
    })
    k.activity.allow('commission', 'face.opinion.start', 'fake_op')
    k.activity.allow('commission', 'commit:fake_op.', 'fake_op')
  },
}
const KINDS: Feature = { id: 'fu4_kinds', install(k) { k.content.defineKind({ kind: 'pr_opponent', owner: 'fu4_kinds', validate: () => [] }); k.content.defineKind({ kind: 'defeat_event', owner: 'fu4_kinds', validate: () => [] }) } }
const HOST = meterFeature(testMeter({ kind: 'hostility', owner: 'fu4_host', name: '敵對值', keyed: 'faction', min: 0, max: 100, start: 0, cap: { down: 20, up: 20 } }))
const cmGame = () => makeGame({
  features: [commissionFeature, KINDS, FAKE_OP, HOST], content: [CM_PACK],
  pc: { attrs: { tech: 20, intellect: 20, body: 20, reflex: 20, charm: 20 }, skills: { stealth: 3 } } as never,
}).game
function stageOne(g: ReturnType<typeof cmGame>, outcome: string): Report[] {
  g.launch('commission', { def: 'cm_fu4' }, { by: 'fixer', ref: 'fx_1' })
  g.commit(chooseFace(g.k, g.state, 'opinion'))
  g.commit(chooseBranch(g.k, g.state, 'assault', {}))
  const open = g.state.ext.fake_op as { origin: never }
  const end = endActivity(g.k, { state: g.state, kind: 'face.opinion', id: 'face.opinion', origin: open.origin, outcome, result: { you: 10, foe: 4 } })
  const d: ReportDraft = { ...draftOf('fake_op.close', [], [{ op: 'ext', key: 'fake_op', value: null } as never, ...end.changes]), narration: { results: end.lines } }
  return g.commit(attachActivityEnd(d, end))
}

describe('不變式 2117：連動寫 major_only（大勝才給）：輿論面給它時，小勝不給、大勝給；格式只收 true', () => {
  it('小勝：這一面的 gives 沒拿到，句子說要大勝；大勝：拿到', () => {
    const minor = cmGame()
    const r = stageOne(minor, 'minor')
    expect(readRun(minor.state)!.links.map((l) => l.id)).not.toContain('tip')
    expect(r.flatMap((x) => [...(x.narration?.results ?? []), x.outcome.summary]).join()).toContain('要大勝才拿得到')
    const major = cmGame()
    stageOne(major, 'major')
    expect(readRun(major.state)!.links.map((l) => l.id)).toEqual(expect.arrayContaining(['tip', 'op_major']))
  })
  it('格式：commission 的 links 與 commission_link 的 major_only 只收 true；trouble 收', () => {
    expect(linkProblems({ name: 'x', from: 'opinion', to: 'meat', type: 'ease', major_only: 1 }).join()).toContain('major_only')
    const k = createKernel([commissionFeature, KINDS])
    const bad = { ...CM_OP, id: 'cm_bad', links: { tip: { type: 'trouble', name: '內線', major_only: 'yes' } } }
    expect(() => k.content.load('commission', [bad])).toThrow(/major_only/)
    expect(() => k.content.load('commission', [{ ...CM_OP, id: 'cm_ok', links: { tip: { type: 'trouble', name: '內線' }, op_major: { type: 'ease', name: 'x' } } }])).not.toThrow()
  })
})

describe('不變式 2118：詞條的屬性（kind、on、face、applies、weight、excludes）：格式；適用不符合的不進籤筒、權重 0 不抽、互斥的不一起抽', () => {
  it('modifierProblems', () => {
    const base = { name: 'x', text: 'x。', effect: {} }
    expect(modifierProblems({ ...base, kind: 'both', on: 'face', face: 'meat', applies: { types: ['t_a'], grade_min: 1, grade_max: 3 }, weight: 3, excludes: ['m_b'] })).toEqual([])
    expect(modifierProblems({ ...base, kind: 'good' }).join()).toContain('kind')
    expect(modifierProblems({ ...base, applies: { grade_min: 4, grade_max: 2 } }).join()).toContain('grade_min')
    expect(modifierProblems({ ...base, applies: { maps: ['x'] } }).join()).toContain('applies.maps')
    expect(modifierProblems({ ...base, weight: -1 }).join()).toContain('weight')
  })

  it('生成：只適用別的類型的、權重 0 的抽不到；互斥的兩個不同時出現', () => {
    const mod = (id: string, o: Rec = {}): Rec => ({ id, name: id, text: `${id}。`, effect: {}, ...o })
    const g = worldWith((c) => {
      c.commission_modifier = [mod('m_other', { applies: { types: ['t_other'] } }), mod('m_zero', { weight: 0 }), mod('m_b', { kind: 'trouble', excludes: ['m_c'] }), mod('m_c', { kind: 'chance' }), mod('m_d', { kind: 'both' })]
    })
    const picked = genMany(g, 40).map((o) => (o.commission.modifiers ?? []) as string[])
    expect(picked.length).toBeGreaterThan(0)
    const all = new Set(picked.flat())
    expect(all.has('m_other')).toBe(false)
    expect(all.has('m_zero')).toBe(false)
    expect(picked.some((m) => m.includes('m_b') && m.includes('m_c'))).toBe(false)
    expect(all.size).toBeGreaterThan(1)
  })
})

// =================================================================================================================================
// T1～T11 (c)：暫定預設、cells 小數、快駭逐級、構裝遠距骰、兩種武器類、toy
// =================================================================================================================================
describe('不變式 2119：物品、設計圖、零件沒寫的欄位，存進登錄表時補暫定值（寫了的不動、傳進來的那一份不改）', () => {
  const k = () => createKernel(allFeatures())

  it('item：desc 空字串、grade 1、size 照大類（藥 0、其餘 1）、legal free；category 收 toy', () => {
    const kk = k()
    const raw = [{ id: 'it_fu4_drug', name: '藥', category: 'drug' }, { id: 'it_fu4_toy', name: '玩具', category: 'toy' }, { id: 'it_fu4_set', name: '寫了的', category: 'tool', desc: '一把鉗子。', grade: 3, size: 2, legal: 'permit' }]
    const copy = structuredClone(raw)
    kk.content.load('item', raw)
    expect(raw).toEqual(copy)
    expect(kk.content.get('item', 'it_fu4_drug')).toMatchObject({ desc: '', grade: 1, size: 0, legal: 'free' })
    expect(kk.content.get('item', 'it_fu4_toy')).toMatchObject({ category: 'toy', size: 1, grade: 1 })
    expect(kk.content.get('item', 'it_fu4_set')).toMatchObject({ desc: '一把鉗子。', grade: 3, size: 2, legal: 'permit' })
    expect(() => kk.content.load('item', [{ id: 'it_fu4_bad', name: 'x', category: 'tool', size: 9 }])).toThrow(/size/)
  })

  it('blueprint：武器照武器類補大小與帶的位置、授權價是等級基準 × 2；護甲、義體各補各的', () => {
    const kk = k()
    kk.content.load('blueprint', [
      { id: 'bp_fu4_smg', kind: 'weapon', name: '衝鋒槍', brand: 'none', class: 'smg', grade: 2, require: [] },
      { id: 'bp_fu4_vest', kind: 'armor', name: '背心', brand: 'none', armor: 1, covers: ['upper'], weight_class: 'light', require: [] },
      { id: 'bp_fu4_eye', kind: 'cyberware', name: '義眼', brand: 'none', slot: 'eye', require: [] },
    ])
    expect(kk.content.get('blueprint', 'bp_fu4_smg')).toMatchObject({ desc: '', legal: 'free', price: PROVISIONAL_GRADE_BASE[1]! * 2, size: 2, weight: 1, carry: 'main', optional: [] })
    expect(kk.content.get('blueprint', 'bp_fu4_vest')).toMatchObject({ grade: 1, price: 300, size: 2, weight: 2 })
    expect(kk.content.get('blueprint', 'bp_fu4_eye')).toMatchObject({ invasiveness: 'light', sink_cost: 2, price: 300 })
    expect(kk.content.get('blueprint', 'bp_fu4_eye')).not.toHaveProperty('size')
  })

  it('part：補等級、合法性、目錄價（等級基準）、重量、大小、狀態、數字；cells 收 0.5 為單位的小數；內嵌的零件照舊每一欄都要寫', () => {
    const kk = k()
    kk.content.load('part', [{ id: 'pt_fu4', name: '彈簧', type: 'spring', material: 'mech', brand: 'none', grade: 3, cells: 1.5 }])
    // 合法性照等級（M7-small-10，dev/adr/0065）：III 級的機械零件是 permit（原本一律 free）
    expect(kk.content.get('part', 'pt_fu4')).toMatchObject({ cells: 1.5, legal: 'permit', price: 1600, weight: 0.2, size: 0, state: 'new', stats: {} })
    expect(() => kk.content.load('part', [{ id: 'pt_fu4_bad', name: 'x', type: 'spring', material: 'mech', brand: 'none', cells: 0.3 }])).toThrow(/cells/)
    expect(inlinePartProblems(undefined, { name: 'x', type: 'spring', material: 'mech', brand: 'none', cells: 1, unreg: true, uid: 'u1', desc: '' }).join()).toContain('weight')
  })
})

describe('不變式 2120：快駭的 legal、price 收一個值或逐級的陣列（和 grades 一樣長）', () => {
  it('quickhack 的格式', () => {
    const kk = createKernel(allFeatures())
    const qh = (o: Rec): Rec => ({ id: 'qh_fu4', name: '測試', desc: '一句。', class: 'device', grades: [1, 2, 3], ram: 1, target: 'node', do: [{ op: 'stun', turns: 1 }], ...o })
    const ok = (o: Rec): string => reason(() => createKernel(allFeatures()).content.load('quickhack', [qh(o)]))
    expect(ok({ legal: ['register', 'register', 'permit'], price: [180, 600, 1920] })).not.toMatch(/legal|price/)
    expect(ok({ legal: 'banned', price: 400 })).not.toMatch(/legal|price/)
    expect(ok({ legal: ['register', 'permit'] })).toContain('legal')
    expect(ok({ price: [1, -2, 3] })).toContain('price')
    expect(kk.content.hasKind('quickhack')).toBe(true)
  })
})

describe('不變式 2121：構裝的遠距骰 far（等級多的骰照樣加）；weapon_class 多了 whip（鞭）與 jam（干擾）', () => {
  it('weapon_class 的兩筆', () => {
    const kk = createKernel(allFeatures())
    kk.content.loadPack(CORE_PACK)
    expect(kk.content.get('weapon_class', 'whip')).toMatchObject({ name: '鞭', dice: 2, range: [1, 2], traits: ['pull'] })
    expect(kk.content.get('weapon_class', 'jam')).toMatchObject({ name: '干擾', range: [2, 5], cover_mult: 0, traits: ['jam'] })
  })

  it('construct 的 far：格式與組出來的武器', () => {
    const { game } = full()
    const k = game.k
    const cs = (o: Rec): Rec => ({ id: 'cs_fu4', class: 'weapon', name: '懺悔', grade: 3, legal: 'banned', archetype: 'shotgun', type: 'neural', ram: 1, dice: 5, range: [1, 3], ...o })
    expect(reason(() => createKernel(allFeatures()).content.load('construct', [cs({ far: { beyond: 0, dice: 3 } })]))).toContain('far')
    k.content.load('construct', [cs({ far: { beyond: 2, dice: 3 } })])
    const pc = game.state.pc!
    const w = constructWeapon(k as never, game.state, pc, 'net', { id: 'cs_fu4', runsAt: 3 } as never, DEFAULT_DECK_RULES)!
    const extra = DEFAULT_DECK_RULES.grade_bonus[3]?.dice ?? 0
    expect(w.dice).toBe(5 + extra)
    expect(w.far).toEqual({ beyond: 2, dice: 3 + extra })
  })
})

// =================================================================================================================================
// 第 5 項：建角的「超出 N」、TextInfo 從公開介面匯出
// =================================================================================================================================
describe('不變式 2122：建角第 6、7、9 步的「超出幾點」由引擎給（總覽的 over、perkSummary 的 over、creationBlocks 的 over）', () => {
  const draft = (o: Partial<CreationDraft> = {}): CreationDraft => ({
    name: '測試', gender: 'female', age: 25, origin: '', attrPick: [], attrBonus: {}, skills: {}, perks: [], ...o,
  } as CreationDraft)
  it('義體點數、裝備點數超出：summary 的 over 與那一步的 over 一樣；沒超出是 0、不寫', () => {
    const { game } = full()
    const s = creationSummary(game.k, game.state, draft({ cyberSpent: 13, gearSpent: 2 }))
    expect(s.cyber.over).toBe(13 - game.state.rules.startCyberPoints)
    expect(s.gear.over).toBe(0)
    const blocks = creationBlocks(game.k, game.state, draft({ cyberSpent: 13 }))
    expect(blocks.find((b) => b.step === 'cyber')).toMatchObject({ over: s.cyber.over })
    expect(creationBlocks(game.k, game.state, draft({ cyberSpent: 1 })).find((b) => b.step === 'cyber')).toBeUndefined()
  })
  it('特質點超出：perkSummary.over 與第 7 步的 over', () => {
    const { game } = full()
    const perks = game.k.content.list<ContentEntry & { cost: number; flaw?: boolean; category?: string; tags?: string[] }>('perk').filter((p) => !p.flaw && p.category !== 'origin' && !(p.tags ?? []).length).sort((a, b) => b.cost - a.cost)
    let picked: string[] = []
    for (const p of perks) {
      if (perkSummary(game.k, game.state, picked).left < 0) break
      picked = [...picked, p.id]
    }
    const sum = perkSummary(game.k, game.state, picked)
    expect(sum.left).toBeLessThan(0)
    expect(sum.over).toBe(-sum.left)
    const block = creationBlocks(game.k, game.state, draft({ perks: picked })).find((b) => b.step === 'perks')
    expect(block).toMatchObject({ over: sum.over })
  })
})

describe('不變式 2123：TextInfo 從引擎的公開介面（engine/src）匯出', () => {
  it('型別引得到，形狀和 Game.textInfo 回的一樣', () => {
    const { game } = full()
    const info: TextInfo | null = game.textInfo('r_none')
    expect(info).toBeNull()
  })
})
