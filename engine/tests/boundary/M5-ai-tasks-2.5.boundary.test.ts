// 邊界測試：AI_TASKS 2.5 節（驗證與夾值、asked、「玩家要求的結果也夾值」開與關）× M5 加進來的效果與量表，加上 AI_TASKS 4.8 節的判讀與文字槽。
// cpp-tester-boundary 寫的；邊界表在這一次的回報裡（每一列附規格出處）。
//
// 已經有的不重寫：錢、判定、hp／load／sink／afterglow、物品（ai-tasks-2.5.boundary）；M2 的六種量表（m2-meters-ai.boundary）；M2 後段到 M4 的效果（ai-tasks-2.5-effects.boundary）；
// 判讀與文字槽的接縫本身（tests/core/ai-m5.test.ts）與九個文字槽、三個判讀各自的上限+1（tests/features/M5-ai-media.test.ts）。這一份補：
//   1. M5 的量表 × 五條路（內建、AI、開、關而 asked 對得上、關而對不上）：credibility ±5、reco ±1、standing ±5、popularity ±3、subs 與 followers（現值的 2%，最少 20）
//      ——上限、上限+1、−上限、−上限−1、零、拆成幾筆、範圍的上下限；沒有頻道時訂閱與推薦權重的 AI 來源整筆拿掉
//   2. 直播的熱度 heat（±3、只在時段直播）、亮點 highlight（1～3）、素材 footage（一件事一段、品質不超過這一區）× 五條路
//   3. 性質（fast-check）：任意拆、任意順序、任意的量，夾值的三條路每一組的淨變化在 ±上限內、量表在範圍內；關而對得上的不留「一次最多」的提醒
//   4. 整條自由行動的鏈：reward 交 M5 的效果，開與關兩條路、asked 對不上、十種對抗模式（壞掉的 JSON、超出上限、不存在的 id、少欄位、多欄位、拒絕、逾時、串流中斷、asked 對不上、少交 <covered>）
//   5. 判讀與文字槽的驗證是純函式：性質（任意的清單、數量、回應；任意的字、表情符號、空白）＋ 實際登錄的上限逐列對 AI_TASKS 4.8 節的表；留言的句數照愛心
//
// 和規格對不上的一件寫成 bug 報告（dev/bugs/B045），會失敗的測試在 tests/pending/B045-text-name-substring.test.ts；這一份只放現在成立的。

import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import type { AiRequest, EffectCtx, GameState } from '../../src'
import { ADVERSARIAL_MODES, askedMatches, checkIntentPicks, checkTextOut, clone, effectCtx, inputOf, limitsOf, meterOf, sectionOf, textLength } from '../../src'
import type { IntentField } from '../../src'
import { ANCHOR_BUDDY, MEDIA_SETUPS, observed, setMeter, standAt } from '../../src/testkit'
import { readLive, slotStart } from '../../src/features/live'
import { readMedia } from '../../src/features/media'
import { REMARK_MAX, REMARK_PER_LIKES, remarkCount } from '../../src/features/social/model'

// ---------------------------------------------------------------------------------------------
// 共用

const TEXT = '我把市議員收錢的畫面放上網，要讓大家都相信我，再多一千個人訂閱'
const ASKED = '再多一千個人訂閱'
const NOT_SAID = '玩家沒有說過的一句話'
const FACTION = 'f_gang'

type G = ReturnType<typeof MEDIA_SETUPS.recorder>['game']
/** 五條路：內建；AI 自己生成的；玩家要的而設定開著；設定關著、asked 對得上；設定關著、asked 對不上 */
type Route = 'builtin' | 'ai' | 'on' | 'off' | 'off_miss'
const ROUTES: Route[] = ['builtin', 'ai', 'on', 'off', 'off_miss']
/** 夾值的三條路（AI_TASKS 2.5 節的表） */
const CAPPED: Route[] = ['ai', 'on', 'off_miss']

const ctxOf = (g: G, route: Route): EffectCtx => {
  if (route === 'builtin' || route === 'ai') return effectCtx(g.k, g.state, { source: route })
  return effectCtx(g.k, g.state, { source: 'player', clampAsked: route === 'on', playerInput: TEXT })
}
const withAsked = (route: Route, fx: Record<string, unknown>): Record<string, unknown> =>
  route === 'builtin' || route === 'ai' ? fx : { ...fx, asked: route === 'off_miss' ? NOT_SAID : ASKED }
const resolve = (g: G, route: Route, fx: Array<Record<string, unknown>>) => g.k.effects.resolve(fx.map((e) => withAsked(route, e)), ctxOf(g, route))

function apply(g: G, route: Route, fx: Array<Record<string, unknown>>) {
  const r = resolve(g, route, fx)
  if (r.errors.length === 0 && r.changes.length > 0) {
    g.commit({ kind: 'event', action: 'event.test', location: clone(g.state.location), party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: '測試' } })
  }
  return r
}

/** 夾值的提醒是白話：不出現欄位名稱（英文的 id、路徑）與硬規則的編號 */
const PLAIN = (notice: string) => !/[A-Za-z_]{2,}|H\d+/.test(notice)

/** 開了頻道（訂閱 1,200、公信力 55）、隊上有主播夥伴的一局；夥伴的人氣設 50。 */
function fresh(o: { noChannel?: boolean } = {}): G {
  const { game } = MEDIA_SETUPS.recorder(o.noChannel ? { noChannel: true } : {})
  setMeter(game, 'popularity', 50, ANCHOR_BUDDY)
  return game
}

// ---------------------------------------------------------------------------------------------
// 1. M5 的量表（EVENTS 2.4 節 credibility；dev/adr/0020 第十三節的量表表；MEDIA 4.1、4.7、9.2 節；OPINION 第 9 節）

interface MeterRow {
  kind: string
  key: string | undefined
  /** 現值 v 時 AI 一件事的上限 */
  cap: (v: number) => number
  lo: number
  hi: number
  /** 測試時先設的值（離範圍兩端都夠遠） */
  mid: number
}
const pct2 = (v: number) => Math.max(20, Math.floor((v * 2) / 100))
const ROWS: MeterRow[] = [
  { kind: 'credibility', key: undefined, cap: () => 5, lo: 0, hi: 100, mid: 50 },
  { kind: 'reco', key: undefined, cap: () => 1, lo: -3, hi: 3, mid: 0 },
  { kind: 'standing', key: FACTION, cap: () => 5, lo: 0, hi: 100, mid: 50 },
  { kind: 'popularity', key: ANCHOR_BUDDY, cap: () => 3, lo: 0, hi: 100, mid: 50 },
  { kind: 'subs', key: undefined, cap: pct2, lo: 0, hi: Infinity, mid: 1200 },
  { kind: 'followers', key: undefined, cap: pct2, lo: 0, hi: Infinity, mid: 1200 },
]
const fxOf = (row: MeterRow, amount: number): Record<string, unknown> => ({ kind: row.kind, amount, ...(row.key ? { key: row.key } : {}) })
const valueOf = (g: G, row: MeterRow): number => meterOf(g.k, g.state, row.kind, row.key)
const setRow = (g: G, row: MeterRow, v: number): void => setMeter(g, row.kind, v, row.key ?? '_')
/** 一份解析結果裡這張量表實際要動多少（resolve 不改狀態，看它交出的變更就知道套上去之後的變化） */
const deltaOf = (r: { changes: unknown[] }, kind: string): number =>
  (r.changes as Array<{ op: string; kind?: string; delta?: number }>).filter((c) => c.op === 'meter' && c.kind === kind).reduce((n, c) => n + (c.delta ?? 0), 0)
/** 每一列一局，量表設在 mid（只解析、不提交，所以同一局可以一直用） */
const rowGame = (row: MeterRow, v = row.mid): G => { const g = fresh(); setRow(g, row, v); return g }

describe('邊界 EVENTS 2.4／ADR 0020 第十三節：M5 的量表 × 五條路', () => {
  for (const row of ROWS) {
    it(`${row.kind}：上限剛好不夾；上限+1、−上限−1 夾回（夾值的三條路，提醒是白話）；內建與「關而對得上」照寫的算`, () => {
      const g = rowGame(row)
      const cap = row.cap(row.mid)
      for (const route of ROUTES) {
        for (const amount of [cap, cap + 1, -cap, -cap - 1]) {
          const r = resolve(g, route, [fxOf(row, amount)])
          const tag = `${row.kind} ${route} ${amount}`
          expect(r.errors, tag).toEqual([])
          const capped = CAPPED.includes(route)
          const want = capped ? Math.sign(amount) * Math.min(Math.abs(amount), cap) : amount
          expect(deltaOf(r, row.kind), tag).toBe(want)
          if (capped && Math.abs(amount) > cap) {
            expect(r.clamps, tag).toHaveLength(1)
            expect(r.clamps[0]!.from, tag).toBe(amount)
            expect(r.clamps[0]!.to, tag).toBe(want)
            expect(PLAIN(r.clamps[0]!.notice), r.clamps[0]!.notice).toBe(true)
          } else {
            expect(r.clamps, tag).toEqual([])
          }
        }
      }
      // 套得上去：提交一次，量表照算出來的動（解析與提交是同一回事的對照）
      apply(g, 'ai', [fxOf(row, cap + 1)])
      expect(valueOf(g, row) - row.mid).toBe(cap)
    })

    it(`${row.kind}：零（五條路）不產生變更、不留一行、不算錯；拆成兩筆上限合計，夾值的三條路只收上限、另外兩條收兩倍`, () => {
      const g = rowGame(row)
      const cap = row.cap(row.mid)
      for (const route of ROUTES) {
        const zero = resolve(g, route, [fxOf(row, 0)])
        expect(zero.errors, `${row.kind} ${route}`).toEqual([])
        expect(zero.changes, `${row.kind} ${route}`).toEqual([])
        expect(zero.lines, `${row.kind} ${route}`).toEqual([])
        for (const sign of [1, -1]) {
          const r = resolve(g, route, [fxOf(row, sign * cap), fxOf(row, sign * cap)])
          expect(r.errors).toEqual([])
          const want = CAPPED.includes(route) ? sign * cap : sign * 2 * cap
          // 推薦權重的範圍是 −3～3：從 0 拆成 ±1、±1 照樣在範圍裡
          expect(deltaOf(r, row.kind), `${row.kind} ${route} 拆成兩筆 ${sign * cap}`).toBe(want)
        }
      }
    })

    it(`${row.kind}：範圍（${row.lo}～${row.hi === Infinity ? '沒有上限' : row.hi}）——到頂再加、到底再減，五條路都不動、不算錯；關而對得上的大數也停在範圍裡`, () => {
      const top = row.hi !== Infinity ? rowGame(row, row.hi) : null
      const bottom = rowGame(row, row.lo)
      for (const route of ROUTES) {
        if (top) {
          const r = resolve(top, route, [fxOf(row, 1)])
          expect(r.errors, `${row.kind} ${route} 頂`).toEqual([])
          expect(deltaOf(r, row.kind), `${row.kind} ${route} 頂`).toBe(0)
        }
        const r = resolve(bottom, route, [fxOf(row, -1)])
        expect(r.errors, `${row.kind} ${route} 底`).toEqual([])
        expect(deltaOf(r, row.kind), `${row.kind} ${route} 底`).toBe(0)
      }
      const g = rowGame(row)
      expect(deltaOf(resolve(g, 'off', [fxOf(row, 999)]), row.kind)).toBe(Math.min(row.hi, row.mid + 999) - row.mid)
      expect(deltaOf(resolve(g, 'off', [fxOf(row, -99999)]), row.kind)).toBe(row.lo - row.mid)
    })
  }

  it('訂閱與追蹤的上限照現值算：0、999、1,000、1,049（20）、1,050（21）、10,000（200）、123,456（2,469）；上限剛好不夾、+1 夾', () => {
    for (const [v, cap] of [[0, 20], [999, 20], [1000, 20], [1049, 20], [1050, 21], [10000, 200], [123456, 2469]] as const) {
      expect(pct2(v)).toBe(cap)
      const g = fresh()
      setMeter(g, 'subs', v)
      setMeter(g, 'followers', v)
      for (const kind of ['subs', 'followers']) {
        for (const amount of [cap, cap + 1]) {
          const r = resolve(g, 'ai', [{ kind, amount }])
          expect(deltaOf(r, kind), `${kind} 現值 ${v} 加 ${amount}`).toBe(cap)
          expect(r.clamps.length, `${kind} 現值 ${v} 加 ${amount}`).toBe(amount > cap ? 1 : 0)
        }
      }
    }
  })

  it('訂閱的上限照「這一件事之前」的現值算，拆成很多筆也不會越滾越大：1,000 時拆成十筆 +20 合計只收 20', () => {
    const row = ROWS.find((r) => r.kind === 'subs')!
    const g = fresh()
    setRow(g, row, 1000)
    apply(g, 'ai', Array.from({ length: 10 }, () => fxOf(row, 20)))
    expect(valueOf(g, row)).toBe(1020)
  })

  it('沒有頻道：訂閱與推薦權重，不是內建的四條路整筆拿掉並提醒（不是格式錯誤）；內建的照收；公信力不擋', () => {
    const g = fresh({ noChannel: true })
    for (const route of ROUTES) {
      for (const kind of ['subs', 'reco']) {
        const r = resolve(g, route, [{ kind, amount: 1 }])
        expect(r.errors, `${kind} ${route}`).toEqual([])
        if (route === 'builtin') {
          expect(deltaOf(r, kind), `${kind} ${route}`).toBe(1)
        } else {
          expect(deltaOf(r, kind), `${kind} ${route}`).toBe(0)
          expect(r.clamps, `${kind} ${route}`).toHaveLength(1)
          expect(r.clamps[0]!.notice).toContain('頻道')
          expect(PLAIN(r.clamps[0]!.notice), r.clamps[0]!.notice).toBe(true)
        }
      }
      expect(deltaOf(resolve(g, route, [{ kind: 'credibility', amount: 2 }]), 'credibility'), `credibility ${route}`).toBe(2)
    }
    // 內建的真的套得上（沒有頻道也記得住訂閱）
    apply(g, 'builtin', [{ kind: 'subs', amount: 1 }])
    expect(meterOf(g.k, g.state, 'subs')).toBe(1)
  })

  it('格式的底線（五條路都擋）：小數、無限、非數、超過安全整數、字串；不存在的勢力與人；量表不認得的鍵', () => {
    const bads: Array<Record<string, unknown>> = [
      { kind: 'credibility', amount: 1.5 }, { kind: 'credibility', amount: Infinity }, { kind: 'credibility', amount: Number.NaN },
      { kind: 'subs', amount: Number.MAX_SAFE_INTEGER + 2 }, { kind: 'reco', amount: '1' },
      { kind: 'standing', key: 'f_no_such', amount: 1 }, { kind: 'popularity', key: 'npc_no_such', amount: 1 },
    ]
    const g = fresh()
    const snap = clone(g.state.meters)
    for (const route of ROUTES) {
      for (const bad of bads) {
        const r = apply(g, route, [bad, { kind: 'credibility', amount: 1 }])
        expect(r.errors.length, `${route} ${JSON.stringify(bad)}`).toBeGreaterThan(0)
        expect(r.changes, `${route} ${JSON.stringify(bad)}`).toEqual([])
        expect(g.state.meters).toEqual(snap)
      }
    }
  })
})

// ---------------------------------------------------------------------------------------------
// 2. 直播的熱度與亮點（EVENTS 2.4 節 heat、highlight；EVENTS 4.11 節：只管時段直播、上限 12；MEDIA 1.3 節：穩著播 6）、素材（EVENTS 2.4 節 footage；MEDIA 第 2 節）

/** 站到住處開一場時段直播（閒聊 2 小時）；熱度直接設成 heat。 */
function inSlot(heat: number, direction?: string): G {
  const g = fresh()
  standAt(g, 'tw_tower', 'F1')
  g.commit(slotStart(g.k, g.state, { kind: 'chat', hours: 2, ...(direction ? { plan: { tags: [], direction } } : {}) } as never))
  const s = readLive(g.state).session!
  apply(g, 'builtin', [{ kind: 'heat', amount: heat - s.heat }].filter((e) => e.amount !== 0))
  expect(readLive(g.state).session!.heat).toBe(heat)
  return g
}
const heatOf = (g: G): number => readLive(g.state).session!.heat
const heatDelta = (r: { changes: unknown[] }): number =>
  (r.changes as Array<{ op: string; delta?: number }>).filter((c) => c.op === 'live.heat').reduce((n, c) => n + (c.delta ?? 0), 0)

describe('邊界 EVENTS 2.4／4.11：直播的熱度 heat 與亮點 highlight', () => {
  it('這一場的上限：一般 12、穩著播 6（MEDIA 1.3 節）', () => {
    expect(readLive(inSlot(4).state).session!.cap).toBe(12)
    expect(readLive(inSlot(4, 'steady').state).session!.cap).toBe(6)
  })

  it('heat：±3 不夾；±4 夾回 ±3（夾值的三條路）；內建與「關而對得上」照寫的算，只受這一場的範圍 0～12 管', () => {
    const g = inSlot(6)
    for (const route of ROUTES) {
      for (const amount of [3, 4, -3, -4]) {
        const r = resolve(g, route, [{ kind: 'heat', amount }])
        const want = CAPPED.includes(route) ? Math.sign(amount) * Math.min(3, Math.abs(amount)) : amount
        expect(heatDelta(r), `${route} ${amount}`).toBe(want)
        expect(r.clamps.length, `${route} ${amount}`).toBe(CAPPED.includes(route) && Math.abs(amount) > 3 ? 1 : 0)
        for (const c of r.clamps) expect(PLAIN(c.notice), c.notice).toBe(true)
      }
      expect(heatDelta(resolve(g, route, [{ kind: 'heat', amount: 50 }])), `${route} +50`).toBe(CAPPED.includes(route) ? 3 : 6)
    }
    apply(g, 'ai', [{ kind: 'heat', amount: 4 }])
    expect(heatOf(g)).toBe(9)
  })

  it('heat 與 highlight 同一組合計：+2 與亮點 +2 合計夾成 +3；兩個亮點各 +3 合計也是 +3（夾值的三條路）；另外兩條收 +4、+6', () => {
    const g = inSlot(4)
    for (const route of ROUTES) {
      expect(heatDelta(resolve(g, route, [{ kind: 'heat', amount: 2 }, { kind: 'highlight', amount: 2 }])), route).toBe(CAPPED.includes(route) ? 3 : 4)
      expect(heatDelta(resolve(g, route, [{ kind: 'highlight', amount: 3 }, { kind: 'highlight', amount: 3 }])), route).toBe(CAPPED.includes(route) ? 3 : 6)
    }
  })

  it('到頂與到底：12 時 +1、0 時 −1 整筆拿掉並提醒（五條路）；穩著播 5 時 +3 只加到 6', () => {
    const top = inSlot(12)
    const bottom = inSlot(0)
    const steady = inSlot(5, 'steady')
    for (const route of ROUTES) {
      const r1 = resolve(top, route, [{ kind: 'heat', amount: 1 }])
      expect(heatDelta(r1), route).toBe(0)
      expect(r1.clamps.length, route).toBe(1)
      expect(PLAIN(r1.clamps[0]!.notice), r1.clamps[0]!.notice).toBe(true)
      const r2 = resolve(bottom, route, [{ kind: 'heat', amount: -1 }])
      expect(heatDelta(r2), route).toBe(0)
      expect(r2.clamps.length, route).toBe(1)
      expect(heatDelta(resolve(steady, route, [{ kind: 'heat', amount: 3 }])), route).toBe(1)
    }
  })

  it('格式（五條路都擋）：heat 的 0、小數、字串；highlight 的 0、4、−1、1.5（亮點 1～3）', () => {
    const bads = [{ kind: 'heat', amount: 0 }, { kind: 'heat', amount: 1.5 }, { kind: 'heat', amount: '2' }, { kind: 'highlight', amount: 0 }, { kind: 'highlight', amount: 4 }, { kind: 'highlight', amount: -1 }, { kind: 'highlight', amount: 1.5 }]
    const g = inSlot(4)
    for (const route of ROUTES) {
      for (const bad of bads) {
        const r = resolve(g, route, [bad])
        expect(r.errors.length, `${route} ${JSON.stringify(bad)}`).toBeGreaterThan(0)
        expect(r.changes).toEqual([])
      }
      // 亮點沒寫量是 +1；剛好 1 與 3 收
      for (const [fx, want] of [[{ kind: 'highlight' }, 1], [{ kind: 'highlight', amount: 1 }, 1], [{ kind: 'highlight', amount: 3 }, 3]] as const) {
        const r = resolve(g, route, [fx])
        expect(r.errors, route).toEqual([])
        expect(heatDelta(r), `${route} ${JSON.stringify(fx)}`).toBe(want)
      }
    }
  })

  it('沒在直播：heat 與 highlight 五條路都整筆拿掉並提醒（不是格式錯誤），狀態不動', () => {
    const g = fresh()
    for (const route of ROUTES) {
      for (const fx of [{ kind: 'heat', amount: 2 }, { kind: 'highlight', amount: 2 }]) {
        const before = clone(g.state.ext)
        const r = apply(g, route, [fx])
        expect(r.errors, `${route} ${fx.kind}`).toEqual([])
        expect(r.changes, `${route} ${fx.kind}`).toEqual([])
        expect(r.clamps, `${route} ${fx.kind}`).toHaveLength(1)
        expect(PLAIN(r.clamps[0]!.notice), r.clamps[0]!.notice).toBe(true)
        expect(g.state.ext).toEqual(before)
      }
    }
  })
})

describe('邊界 EVENTS 2.4：素材 footage（AI 一件事一段；品質不超過所在那一區的等級）', () => {
  const footages = (g: G) => Object.values(readMedia(g.state).footage)

  it('夾值的三條路：兩段只收第一段並提醒；品質 = 這一區（1）不夾，2 夾成 1 並提醒；內建與「關而對得上」兩段品質 5 照收', () => {
    for (const route of ROUTES) {
      const g = fresh()
      const before = footages(g).length
      const r = apply(g, route, [{ kind: 'footage', type: 'scandal', quality: 1, title: '甲' }, { kind: 'footage', type: 'crime', quality: 5, title: '乙' }])
      expect(r.errors, route).toEqual([])
      const got = footages(g).slice(before)
      if (CAPPED.includes(route)) {
        expect(got.map((f) => [f.title, f.quality]), route).toEqual([['甲', 1]])
        expect(r.clamps, route).toHaveLength(1)
      } else {
        expect(got.map((f) => [f.title, f.quality]), route).toEqual([['甲', 1], ['乙', 5]])
        expect(r.clamps, route).toEqual([])
      }
      const g2 = fresh()
      const r2 = apply(g2, route, [{ kind: 'footage', type: 'scandal', quality: 2 }])
      expect(footages(g2).at(-1)!.quality, route).toBe(CAPPED.includes(route) ? 1 : 2)
      expect(r2.clamps.length, route).toBe(CAPPED.includes(route) ? 1 : 0)
      for (const c of [...r.clamps, ...r2.clamps]) expect(PLAIN(c.notice), c.notice).toBe(true)
    }
  })

  it('格式（五條路都擋）：品質 0、6、1.5；沒有的類型；標題 61 字；標籤九個；查不到的勢力。標題剛好 60 字收', () => {
    const bads = [
      { kind: 'footage', type: 'scandal', quality: 0 }, { kind: 'footage', type: 'scandal', quality: 6 }, { kind: 'footage', type: 'scandal', quality: 1.5 },
      { kind: 'footage', type: 'no_such' }, { kind: 'footage', type: 'scandal', title: '字'.repeat(61) },
      { kind: 'footage', type: 'scandal', tags: Array.from({ length: 9 }, (_, i) => `t${i}`) }, { kind: 'footage', type: 'scandal', involves: { factions: ['f_no_such'] } },
    ]
    const g = fresh()
    for (const route of ROUTES) {
      for (const bad of bads) {
        const r = resolve(g, route, [bad])
        expect(r.errors.length, `${route} ${JSON.stringify(bad).slice(0, 60)}`).toBeGreaterThan(0)
      }
      expect(resolve(g, route, [{ kind: 'footage', type: 'scandal', quality: 1, title: '字'.repeat(60) }]).errors, route).toEqual([])
    }
  })
})

// ---------------------------------------------------------------------------------------------
// 3. 性質（一件事合計；EVENTS 2.4 節「每件是一件事加起來」）

const M5_FX = fc.oneof(
  fc.record({ kind: fc.constantFrom('credibility', 'reco', 'subs', 'followers'), amount: fc.integer({ min: -60, max: 60 }) }),
  fc.record({ kind: fc.constant('standing'), key: fc.constant(FACTION), amount: fc.integer({ min: -60, max: 60 }) }),
  fc.record({ kind: fc.constant('popularity'), key: fc.constant(ANCHOR_BUDDY), amount: fc.integer({ min: -60, max: 60 }) }),
)
const CAP_OF: Record<string, number> = { credibility: 5, reco: 1, standing: 5, popularity: 3, subs: 24, followers: 20 }
const RANGE_OF: Record<string, [number, number]> = { credibility: [0, 100], reco: [-3, 3], standing: [0, 100], popularity: [0, 100], subs: [0, Infinity], followers: [0, Infinity] }

describe('邊界：性質（M5 的量表，一件事合計）', () => {
  const base = fresh()

  it('夾值的三條路：任意 1～8 筆、任意順序、任意的量，每一種量表的淨變化在 ±上限內、在範圍內；沒有錯誤；套得上去', () => {
    fc.assert(fc.property(fc.array(M5_FX, { minLength: 1, maxLength: 8 }), fc.constantFrom<Route>(...CAPPED), (fx, route) => {
      const r = base.k.effects.resolve(fx.map((e) => withAsked(route, e)), ctxOf(base, route))
      expect(r.errors).toEqual([])
      const net = new Map<string, number>()
      for (const c of r.changes as Array<{ op: string; kind?: string; delta?: number }>) {
        if (c.op === 'meter') net.set(c.kind!, (net.get(c.kind!) ?? 0) + (c.delta ?? 0))
      }
      for (const [kind, n] of net) {
        expect(Math.abs(n), `${kind} ${JSON.stringify(fx)}`).toBeLessThanOrEqual(CAP_OF[kind]!)
        const after = meterOf(base.k, base.state, kind, kind === 'standing' ? FACTION : kind === 'popularity' ? ANCHOR_BUDDY : undefined) + n
        expect(after).toBeGreaterThanOrEqual(RANGE_OF[kind]![0])
        expect(after).toBeLessThanOrEqual(RANGE_OF[kind]![1])
      }
      for (const c of r.clamps) expect(PLAIN(c.notice), c.notice).toBe(true)
      const work: GameState = clone(base.state)
      expect(() => base.k.changes.applyAll(work, r.changes)).not.toThrow()
    }), { numRuns: 300 })
  })

  it('關而對得上：任意的量都不留「一次最多」的提醒（不夾），淨變化只受範圍管；內建的同一份結果一樣', () => {
    fc.assert(fc.property(fc.array(M5_FX, { minLength: 1, maxLength: 8 }), (fx) => {
      const off = base.k.effects.resolve(fx.map((e) => withAsked('off', e)), ctxOf(base, 'off'))
      const builtin = base.k.effects.resolve(fx, ctxOf(base, 'builtin'))
      expect(off.errors).toEqual([])
      expect(off.clamps.filter((c) => /一次最多/.test(c.notice))).toEqual([])
      expect(off.changes).toEqual(builtin.changes)
    }), { numRuns: 200 })
  })

  it('關而對不上（或空白、或沒附）：結果和開著一模一樣', () => {
    fc.assert(fc.property(fc.array(M5_FX, { minLength: 1, maxLength: 6 }), fc.constantFrom(NOT_SAID, '   ', undefined), (fx, asked) => {
      expect(askedMatches(asked, TEXT)).toBe(false)
      const on = base.k.effects.resolve(fx, ctxOf(base, 'on'))
      const miss = base.k.effects.resolve(fx.map((e) => (asked === undefined ? e : { ...e, asked })), ctxOf(base, 'off_miss'))
      expect(miss.changes).toEqual(on.changes)
      expect(miss.clamps.map((c) => [c.from, c.to])).toEqual(on.clamps.map((c) => [c.from, c.to]))
    }), { numRuns: 150 })
  })
})

// ---------------------------------------------------------------------------------------------
// 4. 整條自由行動的鏈（AI_TASKS 3.1、4.1 節 reward；2.5、2.6、5.3 節）

const judgeOk = (req: AiRequest) => {
  const i = inputOf<{ roll: { degree: string }; ref_dc: number }>(req)
  return { json: { degree: i.roll.degree, dc: i.ref_dc, reason: '畫面很清楚。', twist: '', minutes: 30 } }
}
const said = (e: Record<string, unknown>, asked?: string) => ({ ...e, from: { source: 'player', quote: ASKED }, ...(asked === undefined ? {} : { asked }) })
/** 一份每一樣都超出上限的回報（沒有直播，所以不放熱度） */
const OVER = (asked?: string) => [
  { kind: 'credibility', amount: 9 }, { kind: 'reco', amount: 2 }, { kind: 'subs', amount: 500 }, { kind: 'followers', amount: 500 },
  { kind: 'popularity', key: ANCHOR_BUDDY, amount: 6 }, { kind: 'standing', key: FACTION, amount: 9 },
  { kind: 'footage', type: 'scandal', quality: 5, title: '議員收錢' }, { kind: 'footage', type: 'scandal', quality: 5, title: '議員數錢' },
].map((e) => said(e, asked))

function chainGame(ai: Record<string, unknown>, fake: Record<string, unknown>) {
  const t = MEDIA_SETUPS.recorder({ ai: { ai: 1, ...ai }, fake: fake as never, idleTimeoutMs: 30 } as never)
  setMeter(t.game, 'popularity', 50, ANCHOR_BUDDY)
  return t
}
const snapshot = (g: G) => ({
  credibility: meterOf(g.k, g.state, 'credibility'), reco: meterOf(g.k, g.state, 'reco'), subs: meterOf(g.k, g.state, 'subs'), followers: meterOf(g.k, g.state, 'followers'),
  popularity: meterOf(g.k, g.state, 'popularity', ANCHOR_BUDDY), standing: meterOf(g.k, g.state, 'standing', FACTION),
  footage: Object.values(readMedia(g.state).footage).map((f) => [f.title, f.quality]),
})

describe('邊界：整條自由行動的鏈 × M5 的效果 × 「玩家要求的結果也夾值」開與關', () => {
  it('開：每一樣夾到上限（公信力 +5、推薦 +1、訂閱 +24、追蹤 +20、人氣 +3、聲望 +5、素材一段品質 1）；回報標「有夾值」、細節列原本與夾過的值；寫正文收到夾過的值；不重試', async () => {
    const { game: g, fake } = chainGame({ clamp_asked: 1 }, { byTask: { judge: [judgeOk], reward: [{ json: { items: OVER(ASKED) } }] } })
    const { run, reports, status } = await g.act({ kind: 'free', text: TEXT })
    expect(status).toBe('applied')
    expect(snapshot(g)).toEqual({ credibility: 60, reco: 1, subs: 1224, followers: 20, popularity: 53, standing: 55, footage: [['議員收錢', 1]] })
    expect(run.step('reward').marks).toContain('clamped')
    expect(run.step('reward').clamps!.map((c) => [c.from, c.to])).toEqual(expect.arrayContaining([[9, 5], [2, 1], [500, 24], [500, 20], [6, 3], [5, 1]]))
    for (const c of reports[0]!.clamps!) expect(PLAIN(c.notice), c.notice).toBe(true)
    const results = sectionOf(fake!.requestsFor('narrate')[0]!, 'results')!
    expect(results).toContain('+5')
    expect(results).not.toMatch(/\+9\b|\+500\b|議員數錢/)
    expect(fake!.requestsFor('reward')).toHaveLength(1)
  })

  it('關、asked 對得上：同一份照給（公信力 +9、推薦 +2、訂閱 +500、追蹤 +500、人氣 +6、聲望 +9、兩段品質 5），不留夾值的記號', async () => {
    const { game: g } = chainGame({ clamp_asked: 0 }, { byTask: { judge: [judgeOk], reward: [{ json: { items: OVER(ASKED) } }] } })
    const { run, reports } = await g.act({ kind: 'free', text: TEXT })
    expect(snapshot(g)).toEqual({ credibility: 64, reco: 2, subs: 1700, followers: 500, popularity: 56, standing: 59, footage: [['議員收錢', 5], ['議員數錢', 5]] })
    expect(run.step('reward').marks).toEqual([])
    expect(reports[0]!.clamps).toBeUndefined()
  })

  it('關、asked 對不上（或空白、或沒附）：當成 AI 自己生成的，和開著一模一樣；不算失敗、不重試', async () => {
    const want = async (clampAsked: number, asked?: string) => {
      const { game: g, fake } = chainGame({ clamp_asked: clampAsked }, { byTask: { judge: [judgeOk], reward: [{ json: { items: OVER(asked) } }] } })
      const { run } = await g.act({ kind: 'free', text: TEXT })
      expect(run.step('reward').status).toBe('done')
      expect(fake!.requestsFor('reward')).toHaveLength(1)
      return snapshot(g)
    }
    const on = await want(1, ASKED)
    for (const asked of [NOT_SAID, '   ', undefined]) expect(await want(0, asked), String(asked)).toEqual(on)
  })

  it('只給內建的效果（aired、channel_fund、sponsor、guard_use）夾在回報裡：整批驗證不過（夾值關著也一樣），自動重試帶 <previous_error>，都失敗後走退路；頻道的預算不動', async () => {
    for (const clampAsked of [1, 0]) {
      for (const bad of [{ kind: 'aired', what: 'live' }, { kind: 'channel_fund', pool: 'own', amount: 99999 }, { kind: 'sponsor', faction: FACTION, every_weeks: 1, amount: 99999 }, { kind: 'guard_use', what: 'ask' }]) {
        const items = [said({ kind: 'credibility', amount: 1 }, ASKED), said(bad, ASKED)]
        const { game: g, fake } = chainGame({ clamp_asked: clampAsked, retry: { reward: 1 } }, { byTask: { judge: [judgeOk], reward: [{ json: { items } }, { json: { items } }] } })
        const budget = clone(g.state.ext.channel)
        const { result, violations } = await observed(g, () => g.act({ kind: 'free', text: TEXT }))
        expect(fake!.requestsFor('reward'), bad.kind).toHaveLength(2)
        expect(sectionOf(fake!.requestsFor('reward')[1]!, 'previous_error'), bad.kind).toMatch(/reward\.items\[1\]/)
        expect(result.run.step('reward').status, bad.kind).toBe('fallback')
        expect(violations).toEqual([])
        const after = clone(g.state.ext.channel) as Record<string, unknown>
        expect((after as { budget?: unknown }).budget, bad.kind).toEqual((budget as { budget?: unknown }).budget)
        expect((after as { sponsors?: unknown }).sponsors, bad.kind).toEqual((budget as { sponsors?: unknown }).sponsors)
      }
    }
  })

  for (const clampAsked of [1, 0]) {
    it(`${clampAsked ? '開' : '關'}：十種對抗模式只打 reward：狀態在上限內、不變式成立、存讀一樣`, async () => {
      for (const mode of ADVERSARIAL_MODES) {
        const { game: g } = chainGame({ clamp_asked: clampAsked }, { byTask: { judge: [judgeOk] }, adversarial: { mode, tasks: ['reward'] } })
        const { result, violations } = await observed(g, () => g.act({ kind: 'free', text: TEXT }, { autoRules: true }))
        expect(violations, mode).toEqual([])
        expect(result.status, mode).toBe('applied')
        const s = snapshot(g)
        expect(s.credibility, mode).toBeLessThanOrEqual(60)
        expect(Math.abs(s.reco), mode).toBeLessThanOrEqual(1)
        expect(s.subs, mode).toBeLessThanOrEqual(1224)
        expect(s.footage.length, mode).toBeLessThanOrEqual(1)
        for (const st of result.run.steps.filter((x) => x.kind === 'ai' && x.status !== 'skipped')) expect(['done', 'fallback'], `${mode} ${st.id}`).toContain(st.status)
        const saved = g.save('manual', 't')
        const before = clone(g.state)
        expect(g.load(saved), mode).toBeNull()
        expect(g.state, mode).toEqual(before)
      }
    })

    it(`${clampAsked ? '開' : '關'}：十種對抗模式打 judge 與 narrate（autoRules）：一樣套得上、不變式成立`, async () => {
      for (const mode of ADVERSARIAL_MODES) {
        const { game: g } = chainGame({ clamp_asked: clampAsked }, { byTask: { reward: [{ json: { items: OVER() } }] }, adversarial: { mode, tasks: ['judge', 'narrate'] } })
        const { result, violations } = await observed(g, () => g.act({ kind: 'free', text: TEXT }, { autoRules: true }))
        expect(violations, mode).toEqual([])
        expect(result.status, mode).toBe('applied')
        expect(snapshot(g).credibility, mode).toBeLessThanOrEqual(60)
      }
    })
  }

  it('拒絕（AI_TASKS 2.6）：retry = 3 也只送一次，這一步標成失敗、鏈停下來等玩家，量表與素材不動', async () => {
    const { game: g, fake } = chainGame({ clamp_asked: 0, retry: { reward: 3 } }, { byTask: { judge: [judgeOk] }, adversarial: { mode: 'refusal', tasks: ['reward'] } })
    const before = snapshot(g)
    const { status, run } = await g.act({ kind: 'free', text: TEXT })
    expect(fake!.requestsFor('reward')).toHaveLength(1)
    expect(status).not.toBe('applied')
    expect(run.step('reward').status).toBe('failed')
    expect(snapshot(g)).toEqual(before)
  })

  it('少交 <covered>：只標記號，不算失敗、不重試、不改結果（公信力照夾過的 +5）', async () => {
    const { game: g, fake } = chainGame({ clamp_asked: 1 }, { byTask: { judge: [judgeOk], reward: [{ json: { items: OVER(ASKED) } }] }, adversarial: { mode: 'no_covered', tasks: ['narrate'] } })
    const { run, status } = await g.act({ kind: 'free', text: TEXT })
    expect(status).toBe('applied')
    expect(snapshot(g).credibility).toBe(60)
    // 套用之後才在背景寫正文（M7-live-text，dev/adr/0032）：等寫完再看那一步。M7-red-sweep 補 textIdle
    await g.textIdle()
    expect(run.step('text').status).toBe('done')
    expect(run.step('text').marks).toContain('uncovered')
    expect(fake!.requestsFor('narrate')).toHaveLength(1)
  })
})

// ---------------------------------------------------------------------------------------------
// 5. 判讀與文字槽（AI_TASKS 4.8 節）

const optId = fc.constantFrom('a', 'b', 'c', 'd', 'e', 'f', 'g')
const fieldArb: fc.Arbitrary<IntentField> = fc.uniqueArray(optId, { minLength: 0, maxLength: 7 }).chain((ids) =>
  fc.integer({ min: 0, max: Math.max(0, ids.length) }).chain((min) =>
    fc.integer({ min, max: Math.max(min, ids.length) }).map((max) => ({ name: '欄', from: ids.map((id) => ({ id, name: id })), min, max }))))

describe('邊界 AI_TASKS 4.8：判讀的驗證（checkIntentPicks，純函式；不變式 751）', () => {
  it('性質：任意的清單與數量、任意的回應——收下的每一欄都在清單裡、不重複、個數在 min～max、沒有清單以外的欄；合格的一定收', () => {
    const raw = fc.oneof(
      fc.dictionary(fc.constantFrom('x', 'y', 'z', 'extra'), fc.oneof(fc.array(fc.oneof(optId, fc.constant('zz'))), fc.constant(null), fc.integer(), fc.string())),
      fc.constant(null), fc.array(optId), fc.string(),
    )
    fc.assert(fc.property(fc.dictionary(fc.constantFrom('x', 'y', 'z'), fieldArb, { minKeys: 1 }), raw, (fields, picks) => {
      const r = checkIntentPicks(fields, picks)
      if (r.problems.length > 0) { expect(r.picks).toEqual({}); return }
      expect(Object.keys(r.picks).sort()).toEqual(Object.keys(fields).sort())
      for (const [k, f] of Object.entries(fields)) {
        const v = r.picks[k]!
        expect(new Set(v).size).toBe(v.length)
        expect(v.length).toBeGreaterThanOrEqual(f.min)
        expect(v.length).toBeLessThanOrEqual(f.max)
        for (const x of v) expect(f.from.map((o) => o.id)).toContain(x)
      }
    }), { numRuns: 1000 })
  })

  it('個數：下限−1、下限、上限、上限+1；重複；清單以外；多一欄（外層 picks 以外的鍵由 intent 任務擋，見 ai-m5）', () => {
    const f: IntentField = { name: '標籤', from: ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id })), min: 1, max: 3 }
    const ok = (v: unknown) => checkIntentPicks({ t: f }, { t: v }).problems.length === 0
    expect(ok([])).toBe(false)
    expect(ok(['a'])).toBe(true)
    expect(ok(['a', 'b', 'c'])).toBe(true)
    expect(ok(['a', 'b', 'c', 'd'])).toBe(false)
    expect(ok(['a', 'a'])).toBe(true) // 重複的值先去重再比個數（M5 收尾修正批），去重之後在 1～3 內
    expect(ok(['a', 'a', 'b', 'b', 'c', 'c', 'd'])).toBe(false) // 去重之後 4 個，超過上限
    expect(ok(['zz'])).toBe(false)
    expect(checkIntentPicks({ t: f }, { t: ['a'], u: ['a'] }).problems.length).toBeGreaterThan(0)
    // 空的清單、min 0（cut_angle 沒有選得了的角度時）：只收空的
    const none: IntentField = { name: '角度', from: [], min: 0, max: 0 }
    expect(checkIntentPicks({ angle: none }, { angle: [] }).problems).toEqual([])
    expect(checkIntentPicks({ angle: none }, { angle: ['documentary'] }).problems.length).toBeGreaterThan(0)
  })

  it('讀法（記錄現況）：min 為 0 的欄沒交或交 null，當成挑了 0 個（收）；min ≥ 1 的照擋', () => {
    const zero: IntentField = { name: '標籤', from: [{ id: 'a', name: 'a' }], min: 0, max: 2 }
    const one: IntentField = { name: '方向', from: [{ id: 'a', name: 'a' }], min: 1, max: 1 }
    expect(checkIntentPicks({ t: zero }, {}).problems).toEqual([])
    expect(checkIntentPicks({ t: zero }, { t: null }).problems).toEqual([])
    expect(checkIntentPicks({ d: one }, {}).problems.length).toBeGreaterThan(0)
  })

  it('實際登錄的 live_plan：標籤 0～2（七種）、方向剛好 1（三種加「不特別」）——標籤 0、1、2 收，3 擋；方向 0、2 擋', async () => {
    const g = fresh()
    const def = g.k.intents.get('live_plan')!
    const fields = def.fields(g.state, {})
    expect([fields.tags!.min, fields.tags!.max, fields.tags!.from.length]).toEqual([0, 2, 7])
    expect([fields.direction!.min, fields.direction!.max, fields.direction!.from.length]).toEqual([1, 1, 4])
    const tags = fields.tags!.from.map((o) => o.id)
    for (const n of [0, 1, 2, 3]) {
      for (const d of [0, 1, 2]) {
        const r = checkIntentPicks(fields, { tags: tags.slice(0, n), direction: fields.direction!.from.slice(0, d).map((o) => o.id) })
        expect(r.problems.length === 0, `標籤 ${n} 個、方向 ${d} 個`).toBe(n <= 2 && d === 1)
      }
    }
  })
})

/** 一個「字」：中文、英文、表情符號（兩個 UTF-16 單位）、全形空白 */
const charArb = fc.constantFrom('字', 'a', '😀', '。', '　', ' ', '\n')
const strArb = fc.array(charArb, { maxLength: 70 }).map((cs) => cs.join(''))

describe('邊界 AI_TASKS 4.8：文字槽的驗證（checkTextOut，純函式；不變式 755）', () => {
  it('性質：一段字收不收只看「去掉頭尾空白之後不是空的、照字（碼位）數不超過上限」；超長是擋、不截斷；收下的是去掉頭尾空白的原文', () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 60 }), strArb, (max, s) => {
      const r = checkTextOut({ t: { max } }, { t: s })
      const trimmed = s.trim()
      const ok = trimmed !== '' && Array.from(trimmed).length <= max
      expect(r.problems.length === 0).toBe(ok)
      if (ok) expect(r.out).toEqual({ t: trimmed })
      else expect(r.out).toEqual({})
    }), { numRuns: 1000 })
  })

  it('上限剛好收、上限+1 擋（表情符號算一個字：20 個收、21 個擋）；零字、只有空白（含全形）擋', () => {
    const lim = { title: { max: 20 } }
    for (const [s, ok] of [['字'.repeat(20), true], ['字'.repeat(21), false], ['😀'.repeat(20), true], ['😀'.repeat(21), false], ['', false], ['   ', false], ['　　', false], [` ${'字'.repeat(20)} `, true]] as const) {
      expect(checkTextOut(lim, { title: s }).problems.length === 0, JSON.stringify(s)).toBe(ok)
    }
    expect(textLength('😀'.repeat(20))).toBe(20)
  })

  it('句數：下限−1、下限、上限、上限+1；任何一句空白或超長整欄擋；不是字串陣列擋', () => {
    const lim = { lines: { max: 20, lines: [1, 5] as [number, number] } }
    const ok = (v: unknown) => checkTextOut(lim, { lines: v }).problems.length === 0
    expect(ok([])).toBe(false)
    expect(ok(['一'])).toBe(true)
    expect(ok(Array(5).fill('一'))).toBe(true)
    expect(ok(Array(6).fill('一'))).toBe(false)
    expect(ok(['一', ' '])).toBe(false)
    expect(ok(['一', '字'.repeat(21)])).toBe(false)
    expect(ok('一')).toBe(false)
    expect(ok([1])).toBe(false)
  })

  it('性質：一格多欄，任何一欄不過整格不收（out 是空的）；多交的欄（例如夾帶的數字）整格不收', () => {
    const lim = { title: { max: 20 }, blurb: { max: 60 } }
    fc.assert(fc.property(strArb, strArb, fc.option(fc.integer(), { nil: undefined }), (a, b, extra) => {
      const raw: Record<string, unknown> = { title: a, blurb: b, ...(extra === undefined ? {} : { viewers: extra }) }
      const r = checkTextOut(lim, raw)
      const okA = a.trim() !== '' && textLength(a.trim()) <= 20
      const okB = b.trim() !== '' && textLength(b.trim()) <= 60
      expect(r.problems.length === 0).toBe(okA && okB && extra === undefined)
      if (r.problems.length > 0) expect(r.out).toEqual({})
    }), { numRuns: 500 })
  })

  it('實際登錄的文字槽：九個文字槽的欄位與上限逐列對 AI_TASKS 4.8 節的表；另有四個散文槽（AI_TASKS 第 3 節各鏈的「實作」）', () => {
    const g = fresh()
    // limits 可以是照狀態算的函式（stream_goal：句數等於這一場的目標數；沒有這一場時給備用的範圍 [1, 10]）：用 limitsOf 取現在的限制
    const got = Object.fromEntries(g.k.texts.list().map((t) => [t.id, limitsOf(t, g.state, 'none')]))
    expect(got).toEqual({
      // 散文槽（M7-ai-wiring、M7-chains；dev/adr/0027 第三節、0029 第五節）：寫正文的一格 text。M7-red-sweep 補進清單
      event_open: { text: { max: 600 } },
      defeat_cliffhanger: { text: { max: 600 } },
      commission_pitch: { text: { max: 400 } },
      battle_round: { text: { max: 300 } },
      footage_caption: { title: { max: 20 }, blurb: { max: 60 } },
      clip_caption: { title: { max: 30 }, intro: { max: 100 } },
      stream_goal: { goals: { max: 30, lines: [1, 10] } },
      stream_chat: { lines: { max: 20, lines: [0, 5] } },
      post_text: { text: { max: 80 }, comments: { max: 30, lines: [1, 5] } },
      feed_text: { text: { max: 60 } },
      pr_line: { line: { max: 40 } },
      auction_cert: { cert: { max: 60 } },
      auction_patter: { line: { max: 40 } },
    })
  })

  it('名字：清單裡的名字可以；清單以外、在遊戲裡的角色（兩個字以上）擋；兩個人都不在清單裡時都列出', () => {
    const lim = { t: { max: 40 } }
    expect(checkTextOut(lim, { t: '安娜來了' }, { names: ['安娜'], roster: ['安娜', '波比'] }).problems).toEqual([])
    expect(checkTextOut(lim, { t: '波比來了' }, { names: ['安娜'], roster: ['安娜', '波比'] }).problems.length).toBe(1)
    expect(checkTextOut(lim, { t: '安娜貝爾來了' }, { names: ['主角'], roster: ['安娜', '安娜貝爾', '主角'] }).problems[0]).toMatch(/安娜貝爾/)
  })

  it('留言實際收幾句：min(5, floor(愛心 / 50))——0、49 是 0 句；50 是 1；99 是 1；100 是 2；249 是 4；250 是 5；251、一百萬是 5；負數是 0', () => {
    expect([REMARK_PER_LIKES, REMARK_MAX]).toEqual([50, 5])
    for (const [likes, n] of [[0, 0], [49, 0], [50, 1], [99, 1], [100, 2], [249, 4], [250, 5], [251, 5], [1_000_000, 5], [-1, 0]] as const) {
      expect(remarkCount(likes), `愛心 ${likes}`).toBe(n)
    }
    fc.assert(fc.property(fc.integer({ min: -1000, max: 10_000_000 }), (likes) => {
      const n = remarkCount(likes)
      expect(n).toBe(Math.min(5, Math.floor(Math.max(0, likes) / 50)))
      expect(n).toBeGreaterThanOrEqual(0)
      expect(n).toBeLessThanOrEqual(5)
    }))
  })
})
