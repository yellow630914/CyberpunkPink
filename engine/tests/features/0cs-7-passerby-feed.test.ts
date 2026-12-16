// 驗收測試：0cs-7A 動態牆的路人模板（內容種類 feed_template、規則表 social_rule.feed.passerby）。
// 工單：dev/work/0cs-7-passerby-feed.md（「7A 引擎」的驗收 1～6；做法與名稱照該檔「二、格式」「做法」與「介面（0cs 第 0 波定）」）。
// 不變式 3668～3670：feedView 是純函式（呼叫前後 stateHash 相同）；同一份報告每次看都是同一個模板、同一個路人；沒有模板對得上的報告和改之前逐字相同。
// 7A 已完成，從 pending 搬進主套件。整張的驗收（讀正式包）在 0cs-7-passerby-feed.pack.test.ts。
// 報告用測試自己提交的最小報告（action、摘要、地點、觸發點）；動態牆只讀報告，不管是誰寫的。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Game, Report, ReportDraft } from '../../src'
import { ContentError } from '../../src'
import { feedView } from '../../src/features/social'
import { CITY_PC, makeWorldGame, roundTrip, stateHash } from '../../src/testkit'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Rec = Record<string, any>

const PASSERBY = ['小林', '阿波']
const TEMPLATES: Rec[] = [
  { id: 'ft_cs_c1', on: 'commission.finish', as: 'witness', text: '{who}在{place}拍到：{summary}', weight: 3 },
  { id: 'ft_cs_c2', on: 'commission.finish', as: 'party', text: '委託收工：{summary}', weight: 1 },
  { id: 'ft_cs_win', on: 'cs_arena.', as: 'witness', text: '擂台那邊有人贏了。', where: { won: 'true' } },
  { id: 'ft_cs_lose', on: 'cs_arena.result', as: 'witness', text: '擂台那邊有人輸了。', where: { won: 'false' } },
  { id: 'ft_cs_req', on: 'cs.flagged', as: 'rumor', text: '旗子立著。', requires: { kind: 'flag', key: 'cs_on' } },
  { id: 'ft_cs_tag', on: 'cs.tagged', as: 'witness', text: '被關掉的那一句。', tags: ['cs_kink'] },
  { id: 'ft_cs_place', on: 'cs.place', as: 'witness', text: '有人在{place}看到。' },
]
const pack = (list: Rec[] = TEMPLATES): ContentPack => ({
  id: 'cs_feed',
  content: { feed_template: structuredClone(list), social_rule: [{ id: 'default', feed: { passerby: [...PASSERBY] } }] } as unknown as ContentPack['content'],
})
const world = (o: { list?: Rec[]; contentOff?: string[]; seed?: number } = {}): Game =>
  // pc: CITY_PC：工廠做的主角沒有橋參數，第一次讀檔會被補上（save.repair），roundTrip 前後的狀態才不會不一樣
  makeWorldGame({ content: [pack(o.list)], seed: o.seed ?? 5, pc: CITY_PC as never, ...(o.contentOff ? { patch: { rules: { contentOff: o.contentOff } as never } } : {}) }).game

/** 提交一份最小的報告；回傳它（state.reports 的最後一份）。 */
function report(g: Game, action: string, summary: string, o: { where?: Record<string, string>; district?: string | null; adult?: boolean } = {}): Report {
  const district = o.district === undefined ? 'tw_hive' : o.district
  g.commit({
    kind: 'action', action, location: district ? { district, block: 'tw_market' } : {}, party: [], timeline: [], changes: [{ op: 'time', minutes: 5 }],
    outcome: { result: 'ok', summary }, ...(o.where ? { triggers: [{ point: 'cs_point', where: o.where }] } : {}), ...(o.adult ? { adult: true } : {}),
  } as ReportDraft)
  return g.state.reports.at(-1)!
}
const postOf = (g: Game, r: Report) => feedView(g.k, g.state).find((p) => p.id === `r${r.id}`)
const setFlag = (g: Game, key: string) => g.commit({ kind: 'system', action: 'test.flag', location: {}, party: [], timeline: [], changes: [{ op: 'flag', key, value: true }], outcome: { result: 'ok', summary: '測試' } } as ReportDraft)

// ===================================================================================================================

describe('1. 同一份報告固定一個模板；不同報告照權重分布', () => {
  it('commission.finish 兩個模板：同一份報告看三次（中間過時間、存讀）都是同一句；字是兩個模板之一，as 對得上 source', () => {
    const g = world()
    const r = report(g, 'commission.finish', '貨送到了。後面那句不要。')
    const first = postOf(g, r)!
    expect(['委託收工：貨送到了。', ...PASSERBY.map((w) => `${w}在蜂巢拍到：貨送到了。`)]).toContain(first.text)
    expect(first.source).toBe(first.text.startsWith('委託收工') ? 'party' : 'witness')
    g.commit({ kind: 'action', action: 'test.wait', location: {}, party: [], timeline: [], changes: [{ op: 'time', minutes: 60 }], outcome: { result: 'ok', summary: '等' } } as ReportDraft)
    expect(postOf(g, r)!.text).toBe(first.text)
    roundTrip(g, '路人模板')
    expect(postOf(g, r)!.text).toBe(first.text)
  })

  it('200 份報告：權重 3 的那個佔六到九成；兩個名字都抽得到', () => {
    const g = world()
    const texts: string[] = []
    for (let i = 0; i < 200; i++) texts.push(postOf(g, report(g, 'commission.finish', `第${i}件。`))!.text)
    const c1 = texts.filter((t) => !t.startsWith('委託收工')).length
    expect(c1 / 200).toBeGreaterThan(0.6)
    expect(c1 / 200).toBeLessThan(0.9)
    for (const w of PASSERBY) expect(texts.some((t) => t.startsWith(w))).toBe(true)
  })
})

describe('2. where、requires、tags', () => {
  it('where 逐鍵比報告的觸發點（字串比）；前綴 on（cs_arena.）也算；都對不上的報告沒有貼文', () => {
    const g = world()
    const win = report(g, 'cs_arena.result', '贏了。', { where: { won: 'true', district: 'tw_hive' } })
    const lose = report(g, 'cs_arena.result', '輸了。', { where: { won: 'false' } })
    const none = report(g, 'cs_arena.result', '沒打完。')
    expect(postOf(g, win)!.text).toBe('擂台那邊有人贏了。')
    expect(postOf(g, lose)!.text).toBe('擂台那邊有人輸了。')
    expect(postOf(g, none)).toBeUndefined()
  })

  it('requires 讀現在的狀態：不成立不用，成立了同一份報告就出現', () => {
    const g = world()
    const r = report(g, 'cs.flagged', '立旗。')
    expect(postOf(g, r)).toBeUndefined()
    setFlag(g, 'cs_on')
    expect(postOf(g, r)).toMatchObject({ text: '旗子立著。', source: 'rumor' })
  })

  it('模板的標籤被玩家關掉：不用', () => {
    const on = world()
    expect(postOf(on, report(on, 'cs.tagged', '有標籤。'))!.text).toBe('被關掉的那一句。')
    const off = world({ contentOff: ['cs_kink'] })
    expect(postOf(off, report(off, 'cs.tagged', '有標籤。'))).toBeUndefined()
  })

  it('成人的報告：只留 feed.adult_text，不套模板', () => {
    const g = world()
    const p = postOf(g, report(g, 'commission.finish', '細節。', { adult: true }))!
    expect(p.adult).toBe(true)
    expect(p.text).not.toContain('細節')
    expect(p.text).not.toContain('委託收工')
  })
})

describe('3. {who}、{place}', () => {
  it('{who} 從 social_rule.feed.passerby 抽；{place} 是報告那一區的名字；沒有區的報告不用寫了 {place} 的模板', () => {
    const g = world({ list: [TEMPLATES[0]!, TEMPLATES[6]!] })
    const p = postOf(g, report(g, 'commission.finish', '收工。'))!
    expect(PASSERBY.some((w) => p.text === `${w}在蜂巢拍到：收工。`)).toBe(true)
    expect(postOf(g, report(g, 'cs.place', '看到。', { district: 'tw_rust' }))!.text).toBe('有人在鏽帶看到。')
    expect(postOf(g, report(g, 'cs.place', '看到。', { district: null }))).toBeUndefined()
  })

  it('social_rule 沒寫 passerby：用預設的那份名字（抄 later_rule.passerby 的 8 個）', () => {
    const { game: g } = makeWorldGame({ content: [{ id: 'cs_feed', content: { feed_template: [structuredClone(TEMPLATES[0]!)] } as unknown as ContentPack['content'] }], pc: CITY_PC as never })
    const p = postOf(g, report(g, 'commission.finish', '收工。'))!
    expect(['阿誠', '小琪', '老何', 'Mia', '阿豪', '小凜', '夜班的店員', '路過的人'].some((w) => p.text.startsWith(w))).toBe(true)
  })
})

describe('4. 沒有模板對得上的報告：和改之前逐字相同', () => {
  it('event.close（feed.sources 有、模板沒有）：有模板的世界和沒有模板的世界同一句；feedView 的整份一樣', () => {
    const run = (list: Rec[]) => {
      const g = world({ list })
      report(g, 'event.close', '事情結束了。後面不要。')
      return feedView(g.k, g.state)
    }
    const withT = run(TEMPLATES)
    const without = run([])
    const close = (v: ReturnType<typeof feedView>) => v.filter((p) => p.text.includes('事情結束了'))
    expect(close(withT)).toEqual(close(without))
    expect(close(withT)).toHaveLength(1)
  })
})

describe('5. feedReportIds（social 對 log.keep 的回答）算進模板的 on', () => {
  it('只對得上模板（feed.sources 沒有那一列）的報告也留著；什麼都對不上的不留', () => {
    const g = world()
    const a = report(g, 'cs.place', '看到。')
    const b = report(g, 'cs.nothing', '沒人看。')
    const keep = (g.k.hooks.run as unknown as (n: string, p: unknown) => Array<{ owner: string; result: unknown }>).call(g.k.hooks, 'log.keep', { state: g.state })
    const ids = (keep.find((x) => x.owner === 'social')?.result ?? []) as string[]
    expect(ids).toContain(a.id)
    expect(ids).not.toContain(b.id)
  })
})

describe('6. 不變式 3668：feedView 不改狀態', () => {
  it('呼叫前後 stateHash 相同（套了模板、抽了路人也一樣）；rng.cursor 不動', () => {
    const g = world()
    report(g, 'commission.finish', '收工。')
    report(g, 'cs_arena.result', '贏了。', { where: { won: 'true' } })
    const before = stateHash(g.state)
    const cursor = g.state.rng.cursor
    feedView(g.k, g.state)
    feedView(g.k, g.state)
    expect(stateHash(g.state)).toBe(before)
    expect(g.state.rng.cursor).toBe(cursor)
  })
})

describe('載入錯誤', () => {
  it('id 不是 ft_ 開頭、as 不認得、text 超過 60 字或空、on 空 → ContentError（訊息指出欄位）', () => {
    const bad = (e: Rec, field: RegExp) => {
      expect(() => world({ list: [e] })).toThrow(ContentError)
      expect(() => world({ list: [e] })).toThrow(field)
    }
    bad({ id: 'cs_x', on: 'a.b', as: 'witness', text: '一句。' }, /ft_/)
    bad({ id: 'ft_cs_as', on: 'a.b', as: 'npc', text: '一句。' }, /\bas\b/)
    bad({ id: 'ft_cs_long', on: 'a.b', as: 'witness', text: '字'.repeat(61) }, /text/)
    bad({ id: 'ft_cs_empty', on: 'a.b', as: 'witness', text: '' }, /text/)
    bad({ id: 'ft_cs_on', on: '', as: 'witness', text: '一句。' }, /\bon\b/)
    expect(() => world({ list: [{ id: 'ft_cs_max', on: 'a.b', as: 'party', text: '字'.repeat(60) }] })).not.toThrow()
  })
})
