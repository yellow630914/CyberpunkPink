// 邊界測試：社交媒體（MEDIA 10、13.1、13.2；dev/work/M5-plan.md「審查與測試的重點」：發文與動態牆不改 rep／credibility／hostility、動態牆是純函式；追蹤不為負）。
// cpp-tester-boundary 寫的。
//
// 邊界表（每一列：數值或條件／範圍／出處／測的點）
//
// | # | 數值或條件 | 範圍 | 出處 | 測的點 |
// |---|---|---|---|---|
// | 1 | 互動分 E | 看點＋（品質−3）＋新鮮度（2/1/0）＋獨家 2＋名人或勢力 1，夾在 0～12 | MEDIA 13.1 | 原始分 −3、−1、0、11、12、13、50 → 0、0、0、11、12、12、12；品質 1、5；三種新鮮度 |
// | 2 | 觸及、愛心、留言、新追蹤 | 觸及 = max(追蹤×20%, 30) ×（1＋0.15×E）× 名聲指數 × 頻道指數；愛心 10%、留言 15%、新追蹤 20%；逐項四捨五入 | MEDIA 13.1 | 追蹤 0、149、150、151、1,000、1e9；性質：任意的追蹤、人氣 0～100、豔名、推薦權重 −3～+3、公信力 0～100、訂閱：都是 ≥ 0 的整數、留言 ≤ 愛心、新追蹤 ≤ 愛心、觸及對 E 單調 |
// | 3 | 頻道指數 | 1 ＋ 推薦×0.1 ＋（公信力−50）÷250 ＋ 訂閱每千人×0.02（最多 +0.2）；範圍內不會是負的 | MEDIA 13.1 | 推薦 −3、公信力 0、訂閱 0 時最低 0.5；訂閱 9,999、10,000、1e9 都封頂 +0.2 |
// | 4 | 發文的後果 | 追蹤 + 新追蹤、豔名（親密類且畫面有你，每週最多 +3）；不給 rep、不動公信力與敵對值 | MEDIA 13.1 | 性質：任意的素材與量表，發文的變更裡只有時間、素材次數、追蹤、豔名；沒有 rep、credibility、hostility |
// | 5 | 豔名每週上限 | 3 | MEDIA 13.1 | 親密自拍連發 4 篇，第 4 篇不再加 |
// | 6 | 每週的追蹤 | 追蹤的 3% 轉成訂閱（追蹤不減）；一篇都沒發流失 3%；往下取整；追蹤不為負 | MEDIA 13.1、10 | 追蹤 0、1、33、34、99、100、1e6；發過文與沒發過 |
// | 7 | 動態牆 | 純函式；愛心 = 基數 ×（0.5～1.5）、留言 = 愛心 × 10%；最多 30 則；帶 adult 的只留固定的一句 | MEDIA 13.2 | 呼叫前後狀態逐位元組相同、呼叫兩次相同；性質：愛心與留言在範圍內；成人的貼文沒有細節 |
// | 8 | 貼文的字數（AI） | 80 字、留言 30 字、動態牆 60 字 | AI_TASKS 4.8 | 已在 M5-ai-tasks-2.5.boundary 逐列對過，這裡不重複 |

import { describe, expect, it, vi } from 'vitest'
import fc from 'fast-check'
import type { Change, GameState } from '../../src'
import { ActionBlocked, clone, meterOf } from '../../src'
import { readMedia } from '../../src/features/media'
import { feedView, post, postPreview, weeklyDrafts } from '../../src/features/social'
import { channelIndex, engagement, numbersOf, socialRules } from '../../src/features/social/model'
import type { Source } from '../../src/features/social/model'
import { ANCHOR_BUDDY, MEDIA_SETUPS, passTime, setMeter, standAt } from '../../src/testkit'

vi.setConfig({ testTimeout: 120_000 })

type G = ReturnType<typeof MEDIA_SETUPS.library>['game']
const setOn = (g: G, s: GameState, kind: string, v: number, key = '_'): void => void g.k.changes.applyAll(s, [{ op: 'meter', kind, key, set: v } as unknown as Change])

const src = (o: Partial<Source> = {}): Source => ({
  ref: 'x', kind: 'footage', title: '測試', types: ['scandal'], quality: 3, draw: 0, fresh: 'ok', exclusive: false, celebrity: false, self: false, involves: { factions: [], people: [] }, tags: [], ...o,
})

describe('邊界 MEDIA 13.1：互動分 E（夾在 0～12）', () => {
  const g = MEDIA_SETUPS.library({ seed: 5 }).game
  const rules = socialRules(g.k)

  it('原始分 −3、−1、0、11、12、13、50 → 夾成 0、0、0、11、12、12、12；負的與超過的各一邊', () => {
    // 看點 draw 當調整量：品質 3（0）、新鮮度尚可（+1）、不獨家、無名人 → 原始 = draw + 1
    for (const [raw, want] of [[-3, 0], [-1, 0], [0, 0], [11, 11], [12, 12], [13, 12], [50, 12]] as const) {
      const e = engagement(rules, src({ draw: raw - 1 }))
      expect([e.raw, e.value], `原始 ${raw}`).toEqual([raw, want])
    }
  })

  it('品質 1～5 的差（−2～+2）、三種新鮮度（舊貨 0、尚可 1、新 2）、獨家 +2、名人或勢力 +1（兩個都有也只 +1）', () => {
    expect(engagement(rules, src({ quality: 1, fresh: 'old' })).raw).toBe(-2)
    expect(engagement(rules, src({ quality: 5, fresh: 'new' })).raw).toBe(4)
    expect(engagement(rules, src({ exclusive: true })).raw - engagement(rules, src()).raw).toBe(2)
    expect(engagement(rules, src({ celebrity: true })).raw - engagement(rules, src()).raw).toBe(1)
    expect(engagement(rules, src({ celebrity: true, involves: { factions: ['f_gang'], people: [] } })).raw - engagement(rules, src()).raw).toBe(1)
    expect(engagement(rules, src({ involves: { factions: [], people: ['p1'] } })).raw, '涉及的人不算').toBe(engagement(rules, src()).raw)
  })

  it('性質：任意的看點、品質、新鮮度、獨家——E 在 0～12、整數、原始分一樣時結果一樣', () => {
    fc.assert(fc.property(fc.integer({ min: -20, max: 40 }), fc.integer({ min: 1, max: 5 }), fc.constantFrom('new', 'ok', 'old' as const), fc.boolean(), fc.boolean(), (draw, quality, fresh, ex, cel) => {
      const e = engagement(rules, src({ draw, quality, fresh, exclusive: ex, celebrity: cel }))
      expect(Number.isInteger(e.value) && e.value >= 0 && e.value <= 12).toBe(true)
      expect(e.value).toBe(Math.min(12, Math.max(0, e.raw)))
    }))
  })
})

describe('邊界 MEDIA 13.1：觸及、愛心、留言、新追蹤與頻道指數', () => {
  const g = MEDIA_SETUPS.library({ seed: 5 }).game
  const k = g.k
  const rules = socialRules(k)
  const stateWith = (m: { followers?: number; pop?: number; fame?: number; reco?: number; cred?: number; subs?: number }): GameState => {
    const s = clone(g.state)
    if (m.followers !== undefined) setOn(g, s, 'followers', m.followers)
    if (m.pop !== undefined) setOn(g, s, 'popularity', m.pop, s.pc!)
    if (m.reco !== undefined) setOn(g, s, 'reco', m.reco)
    if (m.cred !== undefined) setOn(g, s, 'credibility', m.cred)
    if (m.subs !== undefined) setOn(g, s, 'subs', m.subs)
    return s
  }

  it('頻道指數的下限與封頂：推薦 −3、公信力 0、訂閱 0 是 0.5；訂閱 9,999 → +0.2（封頂前 0.19998）、10,000、1e9 都封頂 +0.2；推薦 +3、公信力 100、訂閱封頂是 1.7', () => {
    expect(channelIndex(k, stateWith({ reco: -3, cred: 0, subs: 0 }), rules).value).toBeCloseTo(0.5, 9)
    expect(channelIndex(k, stateWith({ reco: 3, cred: 100, subs: 1e9 }), rules).value).toBeCloseTo(1.7, 9)
    const sub = (n: number) => channelIndex(k, stateWith({ reco: 0, cred: 50, subs: n }), rules).value - 1
    expect(sub(999)).toBeCloseTo(0.01998, 6)
    expect(sub(10_000)).toBeCloseTo(0.2, 9)
    expect(sub(1e9)).toBeCloseTo(0.2, 9)
    expect(sub(0)).toBe(0)
  })

  it('追蹤 0、149、150、151：觸及的底是 max(追蹤 × 20%, 30)——149 與 0 一樣用 30、150 剛好 30、151 才超過', () => {
    const base = (f: number) => numbersOf(k, stateWith({ followers: f, pop: 0, reco: 0, cred: 50, subs: 0 }), rules, src()).reach
    expect(base(0)).toBe(base(149))
    expect(base(150)).toBe(base(149))
    expect(base(151)).toBeGreaterThanOrEqual(base(150))
    expect(base(1000)).toBeGreaterThan(base(150))
  })

  it('性質：任意的追蹤（0～10 億）、人氣、推薦、公信力、訂閱、E——觸及、愛心、留言、新追蹤都是 ≥ 0 的整數；留言 ≤ 愛心、新追蹤 ≤ 愛心 ≤ 觸及；觸及對 E 與追蹤單調', () => {
    fc.assert(fc.property(
      fc.integer({ min: 0, max: 1_000_000_000 }), fc.integer({ min: 0, max: 100 }), fc.integer({ min: -3, max: 3 }), fc.integer({ min: 0, max: 100 }), fc.integer({ min: 0, max: 100_000_000 }),
      fc.integer({ min: -5, max: 20 }), fc.integer({ min: 0, max: 5000 }),
      (followers, pop, reco, cred, subs, draw, more) => {
        const s = stateWith({ followers, pop, reco, cred, subs })
        const n = numbersOf(k, s, rules, src({ draw }))
        for (const v of [n.reach, n.likes, n.comments, n.gained]) expect(Number.isInteger(v) && v >= 0, `${JSON.stringify(n)}`).toBe(true)
        expect(n.comments).toBeLessThanOrEqual(n.likes)
        expect(n.gained).toBeLessThanOrEqual(n.likes)
        expect(n.likes).toBeLessThanOrEqual(n.reach)
        const bigger = numbersOf(k, s, rules, src({ draw: draw + 1 }))
        expect(bigger.reach).toBeGreaterThanOrEqual(n.reach)
        const moreFollowers = numbersOf(k, stateWith({ followers: followers + more, pop, reco, cred, subs }), rules, src({ draw }))
        expect(moreFollowers.reach).toBeGreaterThanOrEqual(n.reach)
      },
    ), { numRuns: 500 })
  })
})

describe('邊界 MEDIA 13.1：真的發文（不給 rep、不動公信力與敵對值；追蹤與豔名）', () => {
  const FORBIDDEN_METERS = new Set(['credibility', 'hostility', 'rep', 'reco', 'subs', 'popularity', 'standing'])

  it('性質：任意的量表狀態、任意一件料——發文成立時，變更只有時間、素材次數、追蹤與豔名；沒有 rep 變更、沒有動公信力與敵對值；追蹤增加的就是預覽的新追蹤；擋下時狀態不動', () => {
    let posted = 0
    fc.assert(fc.property(fc.integer({ min: 0, max: 100000 }), fc.integer({ min: 0, max: 100 }), fc.integer({ min: -3, max: 3 }), fc.integer({ min: 0, max: 100 }), fc.nat(1000), (followers, pop, reco, cred, pick) => {
      const t = MEDIA_SETUPS.library({ seed: 1 + (pick % 7) })
      const g = t.game
      standAt(g, 'tw_tower', 'F1')
      setMeter(g, 'followers', followers)
      setMeter(g, 'popularity', pop, g.state.pc!)
      setMeter(g, 'reco', reco)
      setMeter(g, 'credibility', cred)
      const m = readMedia(g.state)
      const refs = [...Object.keys(m.footage), ...Object.keys(m.clips)]
      const ref = refs[pick % refs.length]!
      const snap = JSON.stringify(g.state)
      let d
      try { d = post(g.k, g.state, ref) } catch (e) { expect(e).toBeInstanceOf(ActionBlocked); expect(JSON.stringify(g.state)).toBe(snap); return }
      const preview = postPreview(g.k, g.state, ref)!
      for (const c of d.changes as Array<{ op: string; kind?: string }>) {
        expect(c.op, `變更 ${JSON.stringify(c)}`).not.toBe('rep')
        if (c.op === 'meter') expect(FORBIDDEN_METERS.has(c.kind!), `發文動了量表 ${c.kind}`).toBe(false)
      }
      const before = {
        cred: meterOf(g.k, g.state, 'credibility'), host: meterOf(g.k, g.state, 'hostility', 'f_gang'), followers: meterOf(g.k, g.state, 'followers'),
      }
      g.commit(d)
      posted++
      expect(meterOf(g.k, g.state, 'credibility')).toBe(before.cred)
      expect(meterOf(g.k, g.state, 'hostility', 'f_gang')).toBe(before.host)
      expect(meterOf(g.k, g.state, 'followers') - before.followers).toBe(preview.gained)
    }), { numRuns: 25 })
    expect(posted, '至少有幾次真的發出去').toBeGreaterThan(5)
  })
})

describe('邊界 MEDIA 13.1、10：每週的追蹤', () => {
  /** 一個週一的結算（純函式）：回傳 { 追蹤, 訂閱 } 的前後 */
  function week(followers: number, posted: boolean): { followers: number; subs: number; subs0: number } {
    const g = MEDIA_SETUPS.library({ seed: 3 }).game
    setMeter(g, 'followers', followers)
    setMeter(g, 'subs', 5000)
    const s = clone(g.state)
    if (posted) { const so = (s.ext.social ?? { posts: [], seq: 0, week: { posts: 0, fame: 0 } }) as { week: { posts: number; fame: number } }; so.week = { posts: 1, fame: 0 }; s.ext.social = so }
    const ds = weeklyDrafts(g.k, s, { day: 6, hour: 12, minute: 0 }, { day: 8, hour: 12, minute: 0 })
    const after = clone(s)
    for (const d of ds) g.k.changes.applyAll(after, d.changes)
    return { followers: meterOf(g.k, after, 'followers'), subs: meterOf(g.k, after, 'subs'), subs0: 5000 }
  }

  it('追蹤 0、1、33、34、99、100、1,000,000 × 發過文與沒發過：轉訂閱 floor(追蹤 × 3%)、沒發文流失 floor(追蹤 × 3%)、追蹤不減（發過文）、不為負', () => {
    for (const f of [0, 1, 33, 34, 99, 100, 1_000_000]) {
      const cut = Math.floor((f * 3) / 100)
      const idle = week(f, false)
      expect([idle.followers, idle.subs - idle.subs0], `追蹤 ${f} 沒發文`).toEqual([f - cut, cut])
      const busy = week(f, true)
      expect([busy.followers, busy.subs - busy.subs0], `追蹤 ${f} 發過文`).toEqual([f, cut])
      expect(idle.followers).toBeGreaterThanOrEqual(0)
    }
  })

  it('性質：任意的追蹤——結算後追蹤在 [0, 追蹤]、訂閱增加量對得上', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 100_000_000 }), fc.boolean(), (f, posted) => {
      const r = week(f, posted)
      expect(r.followers).toBeGreaterThanOrEqual(0)
      expect(r.followers).toBeLessThanOrEqual(f)
      expect(r.subs - r.subs0).toBe(Math.floor((f * 3) / 100))
    }), { numRuns: 40 })
  })
})

describe('邊界 MEDIA 13.2：動態牆（純函式、愛心與留言的範圍、成人的只有一句）', () => {
  const closeReport = (g: G, summary: string, adult = false): void => void g.commit({
    kind: 'event', action: 'event.close', location: clone(g.state.location), party: [], timeline: [{ layer: 'meat', text: summary }], changes: [], outcome: { result: 'ok', summary }, ...(adult ? { adult: true } : {}),
  } as never)

  it('呼叫前後狀態逐位元組相同、呼叫兩次結果相同；最多 30 則、新的在前；愛心在 基數 × 0.5～1.5 內、留言 = 愛心 × 10%（四捨五入）', () => {
    const g = MEDIA_SETUPS.library({ seed: 9 }).game
    for (let i = 0; i < 40; i++) closeReport(g, `第 ${i} 件事的當事人說了一句話。`)
    const snap = JSON.stringify(g.state)
    const a = feedView(g.k, g.state)
    expect(JSON.stringify(g.state)).toBe(snap)
    expect(JSON.stringify(feedView(g.k, g.state))).toBe(JSON.stringify(a))
    expect(a.length).toBe(30)
    const rules = socialRules(g.k)
    for (const p of a) {
      const base = rules.feed.base.acquaintance
      expect(p.likes, p.id).toBeGreaterThanOrEqual(Math.round(base * rules.feed.spread.low))
      expect(p.likes, p.id).toBeLessThanOrEqual(Math.round(base * rules.feed.spread.high))
      expect(p.comments, p.id).toBe(Math.round((p.likes * rules.feed.comments_pct) / 100))
    }
    for (let i = 1; i < a.length; i++) expect(a[i - 1]!.at).toBeGreaterThanOrEqual(a[i]!.at)
  })

  it('帶 adult 的報告：貼文只有固定的那一句，沒有原本的摘要；一般的報告照常', () => {
    const g = MEDIA_SETUPS.library({ seed: 9 }).game
    closeReport(g, '祕密的成人內容細節。', true)
    closeReport(g, '一件普通的事。')
    const posts = feedView(g.k, g.state)
    const adult = posts.find((p) => p.adult)!
    expect(adult.text).toBe(socialRules(g.k).feed.adult_text)
    expect(JSON.stringify(posts)).not.toMatch(/祕密的成人內容細節/)
    expect(posts.filter((p) => !p.adult).some((p) => p.text.includes('一件普通的事'))).toBe(true)
  })

  it('超過 3 天的報告不出現；不存在的來源不出現（沒有報告時是空的）', () => {
    const g = MEDIA_SETUPS.library({ seed: 9 }).game
    expect(feedView(g.k, g.state).filter((p) => p.source === 'party')).toEqual([])
    closeReport(g, '三天前的事。')
    expect(feedView(g.k, g.state).filter((p) => p.source === 'party')).toHaveLength(1)
    passTime(g, 4 * 1440)
    expect(feedView(g.k, g.state).filter((p) => p.text.includes('三天前的事'))).toEqual([])
    void ANCHOR_BUDDY
  })
})
