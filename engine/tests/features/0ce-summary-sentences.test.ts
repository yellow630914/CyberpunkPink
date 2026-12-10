// 待修 0ce 第 2 件（dev/work/0ce-small-ai-fixes.md）：打工、夥伴、顧店的摘要與結果句接起來，每一句恰好一個句號、不黏在一起。
// 效果的 describe 有的帶句號、有的不帶、有的是空字串（內部記號）；以前 shift／partner／shopPartner 一律加「。」，帶句號的變成「。。」。
// 不變式 2871。內容用測試自帶的最小假資料。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature } from '../../src'
import { endSentence, joinSentences } from '../../src'
import { arrive, worldFeature } from '../../src/features/world'
import { shift, workFeature, partnerShift } from '../../src/features/work'
import type { PartnerShiftInput } from '../../src/features/work'
import { shopPartnerShift } from '../../src/features/home/shopPartner'
import { METER_CONTENT, makeActor, makeGame, meterFeature, testMeter } from '../../src/testkit'

type Rec = Record<string, any>

const MAP = {
  id: 'm_street', kind: 'street', size: [10, 5],
  sheets: [{
    id: 'street', name: '街', size: [10, 5],
    layout: ['##########', '#F.F.F...#', 'E.1....2.E', '#........#', '##########'],
    cells: [
      { id: 'F1', at: [1, 1], mark: 'F', name: '市場' }, { id: 'F2', at: [3, 1], mark: 'F', name: '夜店' }, { id: 'F3', at: [5, 1], mark: 'F', name: '診所' },
      { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' },
    ],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
  }],
}

/** 四種結尾的測試效果：describe 沒句號、有句號、驚嘆號、空字串（內部記號）、前後有空白。 */
const LINE_OF: Record<string, string> = { t_plain: '拿到一點東西', t_dot: '又拿到一點東西。', t_bang: '好運來了！', t_empty: '', t_space: '  前後有空白  ' }
const lineFeature: Feature = {
  id: 'test-lines',
  install(k) {
    for (const [kind, text] of Object.entries(LINE_OF)) {
      k.effects.register({ kind, owner: 'test-lines', validate: () => [], toChanges: () => [], describe: () => text })
    }
  },
}

const PERKS = ['t_plain', 't_dot', 't_bang', 't_empty', 't_space'].map((kind) => ({ kind }))
const pack = (perks: Rec[]): ContentPack => ({
  id: 'ce',
  content: {
    special_map: [structuredClone(MAP)],
    facility_type: [{ id: 'fac_market', name: '天井市場' }],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_hive'] }],
    block: [{ id: 'b_hive', district: 'd_hive', name: '四號塔', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_market', name: '市場' } } }],
    npc: [{ id: 'npc_boss', name: '老闆' }],
    job: [{ id: 'j_ce', name: '搬貨', facility: 'fac_market', employer: 'npc_boss', wage: 10, pay: 'cash', perks, stages: [{ name: '搬貨', mult: 1 }, { name: '領班', mult: 1.5, need: { hours: 400, affinity: 90 } }] }],
  } as unknown as ContentPack['content'],
})

const make = (perks: Rec[] = PERKS) => {
  const { game } = makeGame({
    features: [meterFeature(testMeter({ kind: 'affinity', owner: 'npcs', name: '親密度', keyed: 'npc', min: -100, max: 100 })), worldFeature, workFeature, lineFeature],
    content: [METER_CONTENT, pack(perks)], seed: 7, pc: { hp: 40 },
    patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 100, cash: 100 } },
  })
  game.commit(arrive(game.k, game.state, 'b_hive', 'F1'))
  return game
}

/** 一句話裡不出現連續的句末標點，也不是只剩標點。 */
const clean = (s: string): void => {
  expect(s).not.toMatch(/。。|。！|！。|。？|？。|！！/)
  expect(s.trim()).toBe(s)
}

describe('0ce：endSentence／joinSentences（核心共用的接句函式）', () => {
  it('已經以 。！？ 收尾的不再加；沒收尾的補一個；空的略過', () => {
    expect(endSentence('甲')).toBe('甲。')
    expect(endSentence('甲。')).toBe('甲。')
    expect(endSentence('甲！')).toBe('甲！')
    expect(endSentence('甲？')).toBe('甲？')
    expect(endSentence('  甲  ')).toBe('甲。')
    expect(joinSentences(['甲', '乙。', '', '  ', '丙！'])).toBe('甲。乙。丙！')
  })
})

describe('0ce：打工一班的摘要與結果句', () => {
  it('附帶效果的句子各種結尾：每句恰好一個句號、不黏在一起、空行略過、沒有多的空白', () => {
    const g = make()
    const [report] = g.commit(shift(g.k, g.state, 'j_ce', 2))
    const summary = report!.outcome.summary
    clean(summary)
    expect(summary).toContain('拿到一點東西。又拿到一點東西。好運來了！前後有空白。')
    expect(summary).not.toContain('。。')
    // 每一句都有結尾、句與句之間沒有空白
    expect(summary).not.toMatch(/[。！？]\s|\s[。！？]/)
    const results = report!.narration?.results ?? []
    expect(results.length).toBe(6) // 結果句、雇主親密度、四句有字的附帶效果（空的略過）
    for (const r of results) {
      clean(r)
      expect(r).toMatch(/[。！？]$/)
      expect(r.length).toBeGreaterThan(1)
    }
    expect(results.join('')).toBe(summary)
  })

  it('沒有附帶效果：結果句加雇主的親密度，各一個句號', () => {
    const g = make([])
    const [report] = g.commit(shift(g.k, g.state, 'j_ce', 2))
    clean(report!.outcome.summary)
    // 結果句與班自己的親密度那一句，各一個句號
    expect(report!.outcome.summary).toBe('你在市場做了 2 小時的搬貨，領了 20（現金）。親密度（老闆）：+1。')
  })
})

describe('0ce：夥伴一班與顧店夥伴的結果句', () => {
  /** 把親密度那一筆的 describe 換成指定的結尾（模擬別的效果帶不帶句號）。 */
  const withAffinityLine = (g: ReturnType<typeof make>, text: string): void => {
    const orig = g.k.effects.resolve.bind(g.k.effects)
    ;(g.k.effects as unknown as { resolve: unknown }).resolve = (...a: Parameters<typeof orig>) => {
      const r = orig(...a)
      return a[0].some((e) => e.kind === 'affinity') ? { ...r, lines: r.lines.map(() => text) } : r
    }
  }

  const partnerOf = (g: ReturnType<typeof make>): string => {
    g.state.actors['npc_joe'] = makeActor({ id: 'npc_joe', name: '喬', role: 'companion' }) as never
    return 'npc_joe'
  }
  const input = (g: ReturnType<typeof make>): PartnerShiftInput => ({
    job: g.k.content.require('job', 'j_ce') as never, hours: 2, plan: null, amountOf: () => 5, shifts: 0,
  })

  it.each([['沒有句號', '親密度（喬）：+1'], ['有句號', '親密度（喬）：+1。'], ['驚嘆號', '好感上升了！'], ['空字串', '']])('partnerShift（%s）：每句一個句號、沒有空行', (_n, text) => {
    const g = make()
    const who = partnerOf(g)
    withAffinityLine(g, text)
    const r = partnerShift(g.k, g.state, who, input(g))
    for (const l of r.lines) { clean(l); expect(l).toMatch(/[。！？]$/); expect(l.length).toBeGreaterThan(1) }
    expect(r.lines.length).toBe(text === '' ? 1 : 2)
    clean(r.lines.join(''))
  })

  it.each([['沒有句號', '親密度（喬）：+1'], ['有句號', '親密度（喬）：+1。'], ['驚嘆號', '好感上升了！'], ['空字串', '']])('shopPartnerShift（%s）：每句一個句號、沒有空行', (_n, text) => {
    const g = make()
    const who = partnerOf(g)
    withAffinityLine(g, text)
    const r = shopPartnerShift(g.k, g.state, who, 2, 'kind_x')
    for (const l of r.lines) { clean(l); expect(l).toMatch(/[。！？]$/); expect(l.length).toBeGreaterThan(1) }
    expect(r.lines.length).toBe(text === '' ? 1 : 2)
    clean(r.lines.join(''))
  })
})
