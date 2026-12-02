// 驗收測試：dev/work/M5-curtain-board.md（cpp-feature；引擎那一半，畫面另開）。features/curtain：簾後館的檔期榜與月榜（board.ts）。
// 規格：CYBERSPACE 8.8 節「檔期榜」（每週結算當週總打賞，其他隊由模擬補上；前三名拿一份獎金；月榜前三升席次）；dev/adr/0019 P57；dev/adr/0020 V60。
// 用 M4 冒煙的簾後館情境（makeCurtainGame：真的功能、真的提交、真的帳單）；會員證與這一週的打賞直接用 curtainChange 寫進狀態（不走面談與一趟），
// 時間走到下一個週一 06:00 讓 time.passed 結算。別隊的數字由 rivalsOf（固定亂數）給，測試用它算出「剛好第幾名」要的數字。

import { describe, expect, it, vi } from 'vitest'
import type { Report } from '../../src'
import { toMinutes } from '../../src'
import {
  CURTAIN_BOARD_ACTION, CURTAIN_DEFAULT_RULES, boardOf, boardView, curtainChange, curtainMondayOf, curtainOf, curtainRankRows, curtainRivals, curtainRuleProblems, curtainRules, curtainWeekIndex, memberView,
} from '../../src/features/curtain'
import type { TierId } from '../../src/features/curtain'
import type { Game } from '../../src/shell/game'
import { makeCurtainGame, passTime, roundTrip } from '../../src/testkit'

vi.setConfig({ testTimeout: 60_000 })

type Rec = Record<string, any>

const now = (g: Game): number => toMinutes(g.state.time)
const weekNow = (g: Game): number => curtainWeekIndex(g.k, now(g))
const boards = (rs: Report[]): Report[] => rs.filter((r) => r.action === CURTAIN_BOARD_ACTION)
const cashOf = (r: Report): number => r.changes.filter((c) => c.op === 'cash').reduce((s, c) => s + ((c as Rec).delta as number), 0)

/** 一局簾後館的世界，主角是這一席的會員（會費繳到下個週一）；錢夠付每週的帳。 */
function game(tier: TierId = 'floor', seed = 3): Game {
  const { game: g } = makeCurtainGame({ seed })
  const cur = curtainOf(g.state)
  const w = weekNow(g)
  cur.member = { tier, since: now(g), paid_until: curtainMondayOf(g.k, w + 1), clears: 2 }
  g.commit({ kind: 'system', action: 'test.member', location: {}, party: [], timeline: [], changes: [curtainChange(cur), { op: 'cred', delta: 50000 }], outcome: { result: 'ok', summary: '測試給的會員證。' } })
  return g
}

/** 這一週（現在是第幾週）的紀錄：打賞 tips、報了 runs 場（0 就是這一週一場都沒上）。 */
function setWeek(g: Game, tips: number, runs = 1): void {
  const cur = curtainOf(g.state)
  cur.week = { index: weekNow(g), feature: 'x', tips, runs: runs > 0 ? { '1': runs } : {}, drawn: {} }
  g.commit({ kind: 'system', action: 'test.week', location: {}, party: [], timeline: [], changes: [curtainChange(cur)], outcome: { result: 'ok', summary: '測試寫的這一週。' } })
}

/** 走到下一個週一 06:00（剛好踩在點上）：回傳這一段的報告。 */
const toMonday = (g: Game): Report[] => passTime(g, curtainMondayOf(g.k, weekNow(g) + 1) - now(g))

/** 把這一週的打賞設成 tips、走到週一：回傳結算的報告（沒有是 undefined）。 */
function playWeek(g: Game, tips: number, runs = 1): Report | undefined {
  setWeek(g, tips, runs)
  return boards(toMonday(g))[0]
}

/** 這一週、這一席別隊的數字（由高到低）。 */
const rivalTips = (g: Game, week: number, tier: TierId = 'floor'): number[] => curtainRivals(g.state, curtainRules(g.k), week, tier).map((r) => r.tips).sort((a, b) => b - a)

const PRIZE: Record<TierId, number> = { floor: 900, box: 3000, vip: 9800 }

describe('M5-curtain-board：別隊的模擬', () => {
  it('同一個種子、同一週，問幾次都一樣；換一週不同；不碰存檔的亂數游標', () => {
    const g = game()
    const w = weekNow(g)
    const cursor = g.state.rng.cursor
    const a = curtainRivals(g.state, curtainRules(g.k), w, 'floor')
    const b = curtainRivals(g.state, curtainRules(g.k), w, 'floor')
    expect(a).toEqual(b)
    expect(a).toHaveLength(7)
    expect(a.map((r) => r.name)).toEqual(['甲隊', '乙隊', '丙隊', '丁隊', '戊隊', '己隊', '庚隊'])
    expect(curtainRivals(g.state, curtainRules(g.k), w + 1, 'floor')).not.toEqual(a)
    expect(g.state.rng.cursor).toBe(cursor)
    // 換種子也不同
    expect(curtainRivals({ rng: { ...g.state.rng, seed: g.state.rng.seed + 1 } }, curtainRules(g.k), w, 'floor')).not.toEqual(a)
  })

  it('每一隊一週的打賞：場數在 runs 的範圍、每一場是這個席次的破關獎金 × 場熱那一段的比例（0.1～0.5）', () => {
    const g = game()
    const rules = curtainRules(g.k)
    for (const tier of ['floor', 'box', 'vip'] as const) {
      for (let w = 1; w <= 30; w++) {
        for (const r of curtainRivals(g.state, rules, w, tier)) {
          // 場熱 25～95 都在第二段（0.1）以上：每場至少 prize × 0.1、至多 prize × 0.5；場數 1～3
          expect(r.tips).toBeGreaterThanOrEqual(Math.round(PRIZE[tier] * 0.1))
          expect(r.tips).toBeLessThanOrEqual(3 * Math.round(PRIZE[tier] * 0.5))
        }
      }
    }
  })

  it('boardView 結算之後問兩次別隊的數字相同；換一週不同；別隊只有代號與數字', () => {
    const g = game()
    playWeek(g, 1000)
    playWeek(g, 1000)
    const v1 = boardView(g.k, g.state)
    const v2 = boardView(g.k, g.state)
    expect(v1).toEqual(v2)
    const weeks = boardOf(g.state).weeks
    expect(weeks).toHaveLength(2)
    expect(weeks[0]!.others).not.toEqual(weeks[1]!.others)
    for (const row of v1.last!.rows.filter((r) => !r.mine)) expect(Object.keys(row).sort()).toEqual(['mine', 'name', 'rank', 'tips', 'top'])
  })
})

describe('M5-curtain-board：每週結算', () => {
  it('自己的打賞比每一隊都高：第一名、拿到一份等於破關獎金的錢（進現金）', () => {
    const g = game()
    const cash0 = g.state.money.cash
    const r = playWeek(g, 1_000_000)!
    expect(r).toBeTruthy()
    expect(r.kind).toBe('downtime')
    expect(r.outcome.result).toBe('top')
    expect(cashOf(r)).toBe(PRIZE.floor)
    expect(g.state.money.cash - cash0).toBe(PRIZE.floor)
    const rec = boardOf(g.state).weeks.at(-1)!
    expect(rec).toMatchObject({ rank: 1, mine: 1_000_000, prize: PRIZE.floor, tier: 'floor' })
    expect(rec.others).toHaveLength(7)
    expect([...rec.others].sort((a, b) => b - a)).toEqual(rec.others)
    expect(r.outcome.summary).toContain('第 1 名')
    // 報告的那一拍帶前三名的數字
    expect((r.timeline[0]!.data as Rec).top).toHaveLength(3)
  })

  it('同分的時候玩家排前面', () => {
    const g = game()
    const o = rivalTips(g, weekNow(g))
    const r = playWeek(g, o[0]!)!
    expect(boardOf(g.state).weeks.at(-1)!.rank).toBe(1)
    expect(cashOf(r)).toBe(PRIZE.floor)
  })

  it('剛好第四名：沒有錢、報告有名次', () => {
    const g = game()
    const o = rivalTips(g, weekNow(g))
    expect(o[2]).toBeGreaterThan(o[3]!) // 這個種子、這一週別隊的第三與第四不同分，才排得出「剛好第四名」
    const cash0 = g.state.money.cash
    const r = playWeek(g, o[3]!)!
    expect(r.outcome.result).toBe('out')
    expect(r.outcome.summary).toContain('第 4 名')
    expect(cashOf(r)).toBe(0)
    expect(g.state.money.cash).toBe(cash0)
    expect(boardOf(g.state).weeks.at(-1)).toMatchObject({ rank: 4, prize: 0 })
    expect(r.narration?.results?.join('')).toContain('沒有獎金')
  })

  it('剛好第三名還有獎金（第四名沒有）', () => {
    const g = game()
    const o = rivalTips(g, weekNow(g))
    expect(o[1]).toBeGreaterThan(o[2]!)
    const r = playWeek(g, o[2]!)!
    expect(boardOf(g.state).weeks.at(-1)!.rank).toBe(3)
    expect(cashOf(r)).toBe(PRIZE.floor)
  })

  it('獎金是這個席次的破關獎金（包廂 3000、貴賓席 9800）', () => {
    for (const tier of ['box', 'vip'] as const) {
      const g = game(tier)
      const r = playWeek(g, 5_000_000)!
      // 貴賓席的月榜要四週，這一週還沒結
      expect(cashOf(r)).toBe(PRIZE[tier])
      expect(boardOf(g.state).weeks.at(-1)!.tier).toBe(tier)
    }
  })

  it('這一週一場都沒上：沒有 curtain.board', () => {
    const g = game()
    expect(boards(passTime(g, curtainMondayOf(g.k, weekNow(g) + 1) - now(g)))).toHaveLength(0) // 根本沒有這一週的紀錄
    expect(playWeek(g, 99999, 0)).toBeUndefined() // 有紀錄但一場都沒報
    expect(boardOf(g.state).weeks).toHaveLength(0)
  })

  it('停權中、還不是會員：沒有', () => {
    const g = game()
    const cur = curtainOf(g.state)
    cur.member = { ...cur.member!, suspended: true }
    g.commit({ kind: 'system', action: 'test.suspend', location: {}, party: [], timeline: [], changes: [curtainChange(cur)], outcome: { result: 'ok', summary: '停權。' } })
    expect(playWeek(g, 1_000_000)).toBeUndefined()
    expect(boardView(g.k, g.state).active).toBe(false)
    const none = makeCurtainGame({ seed: 3 }).game
    expect(playWeek(none, 1_000_000)).toBeUndefined()
    expect(boardView(none.k, none.state)).toMatchObject({ active: false, last: null })
  })

  it('一次跨兩個週一：結兩次，第二次因為沒上場不出報告（只有這一週的那一份）', () => {
    const g = game()
    setWeek(g, 1_000_000)
    const w = weekNow(g)
    const rs = passTime(g, curtainMondayOf(g.k, w + 2) - now(g) + 60)
    const bs = boards(rs)
    expect(bs).toHaveLength(1)
    expect(boardOf(g.state).weeks.map((x) => x.index)).toEqual([w])
    // 跨三個週一也只結那一週
    const g2 = game()
    setWeek(g2, 1_000_000)
    const w2 = weekNow(g2)
    expect(boards(passTime(g2, curtainMondayOf(g2.k, w2 + 3) - now(g2)))).toHaveLength(1)
  })

  it('同一週不會結兩次（再走一週沒有新的紀錄就沒有報告）', () => {
    const g = game()
    expect(playWeek(g, 1_000_000)).toBeTruthy()
    expect(boards(toMonday(g))).toHaveLength(0)
  })

  it('weeks 只留最近八筆；存檔讀回來榜還在', () => {
    const g = game()
    for (let i = 0; i < 10; i++) playWeek(g, 1_000_000 + i)
    const weeks = boardOf(g.state).weeks
    expect(weeks).toHaveLength(8)
    expect(weeks.map((w) => w.index)).toEqual([...weeks.map((w) => w.index)].sort((a, b) => a - b))
    expect(weeks.at(-1)!.index).toBe(weekNow(g) - 1)
    const before = JSON.stringify(boardView(g.k, g.state))
    roundTrip(g, '榜')
    expect(JSON.stringify(boardView(g.k, g.state))).toBe(before)
    expect(boardOf(g.state).weeks).toEqual(weeks)
  })

  it('會員的錢與會費不受影響：會費照付、paid_until 往後一週', () => {
    const g = game()
    playWeek(g, 1_000_000)
    const m = curtainOf(g.state).member!
    expect(m.suspended).toBeUndefined()
    expect(m.paid_until).toBe(curtainMondayOf(g.k, weekNow(g) + 1))
  })
})

describe('M5-curtain-board：月榜', () => {
  it('四週累計在前三名：席次升一級（不經面談）、破關次數歸零、報告一句館方把你請到了；下一段從頭算', () => {
    const g = game('floor')
    for (let i = 0; i < 3; i++) {
      const r = playWeek(g, 1_000_000)!
      expect(r.narration?.results?.join('')).not.toContain('請到了')
      expect(curtainOf(g.state).member!.tier).toBe('floor')
      expect(boardOf(g.state).month).toMatchObject({ mine: 1_000_000 * (i + 1) })
    }
    expect(boardView(g.k, g.state).month).toMatchObject({ left: 1, weeks: 4 })
    const last = playWeek(g, 1_000_000)!
    expect(last.narration?.results?.join('')).toContain('館方把你請到了包廂。')
    expect(last.timeline.map((b) => b.tag)).toEqual([CURTAIN_BOARD_ACTION, `${CURTAIN_BOARD_ACTION}.month`])
    const m = curtainOf(g.state).member!
    expect(m).toMatchObject({ tier: 'box', clears: 0 })
    expect(m.since).toBeLessThan(now(g))
    // 沒有月榜獎金：只有這一週的一份（散座的 900）
    expect(cashOf(last)).toBe(PRIZE.floor)
    // 下一段從頭算
    expect(boardOf(g.state).month).toBeUndefined()
    expect(boardView(g.k, g.state).month).toMatchObject({ from: null, mine: 0, left: 4, rank: null })
    playWeek(g, 1_000_000)
    expect(boardOf(g.state).month).toMatchObject({ mine: 1_000_000 })
    // 升席之後的獎金、保證金照新席次：這一週（包廂）的獎金是 3000
    expect(boardOf(g.state).weeks.at(-1)).toMatchObject({ tier: 'box', prize: PRIZE.box })
    expect(memberView(g.k, g.state).member).toMatchObject({ tier: 'box', fee_weekly: 300 })
    expect(memberView(g.k, g.state).tiers.find((t) => t.id === 'box')!.deposit).toBe(1000)
  })

  it('已經是貴賓席：不升，改拿一份獎金', () => {
    const g = game('vip')
    let r: Report | undefined
    for (let i = 0; i < 4; i++) r = playWeek(g, 5_000_000)
    expect(curtainOf(g.state).member!.tier).toBe('vip')
    expect(curtainOf(g.state).member!.clears).toBe(2)
    expect(cashOf(r!)).toBe(PRIZE.vip * 2)
    expect(r!.narration?.results?.join('')).toContain('最高的席次')
    expect(r!.narration?.results?.join('')).not.toContain('請到了')
  })

  it('累計不在前三名：什麼都沒有（席次不變、沒有額外的錢）；一段仍然結束、下一段從頭', () => {
    const g = game('floor')
    let r: Report | undefined
    for (let i = 0; i < 4; i++) r = playWeek(g, 0)
    const text = r!.narration?.results?.join('') ?? ''
    expect(text).toContain('席次不變')
    expect(curtainOf(g.state).member).toMatchObject({ tier: 'floor', clears: 2 })
    expect(cashOf(r!)).toBe(0)
    expect(boardOf(g.state).month).toBeUndefined()
  })

  it('月榜是整段累計的名次：一週很高、其餘很低也可能進前三名；每一隊各自累計', () => {
    const g = game('floor')
    const w0 = weekNow(g)
    const weeks = [0, 1, 2, 3].map((i) => curtainRivals(g.state, curtainRules(g.k), w0 + i, 'floor'))
    const sums = weeks[0]!.map((_, t) => weeks.reduce((s, wk) => s + wk[t]!.tips, 0)).sort((a, b) => b - a)
    // 整段累計剛好和別隊的第三名同分（同分玩家在前）：第三名；比第三名少一點就是第四名
    const target = sums[2]!
    expect(sums[1]!).toBeGreaterThan(target)
    playWeek(g, target)
    playWeek(g, 0)
    playWeek(g, 0)
    const last = playWeek(g, 0)!
    expect(last.timeline[1]!.data).toMatchObject({ rank: 3 })
    expect(curtainOf(g.state).member!.tier).toBe('box')
    // 少 1 就是第四名：不升
    const h = game('floor')
    playWeek(h, target - 1)
    playWeek(h, 0)
    playWeek(h, 0)
    expect(playWeek(h, 0)!.timeline[1]!.data).toMatchObject({ rank: 4 })
    expect(curtainOf(h.state).member!.tier).toBe('floor')
  })

  it('沒上榜的週不算進月榜、月榜的一段照日曆走：最後一週沒上場，到下一次上榜那一週開頭才補結', () => {
    const g = game('floor')
    for (let i = 0; i < 3; i++) playWeek(g, 1_000_000)
    expect(playWeek(g, 1_000_000, 0)).toBeUndefined() // 第四週沒上場
    expect(curtainOf(g.state).member!.tier).toBe('floor')
    expect(boardOf(g.state).month).toMatchObject({ mine: 3_000_000 })
    const r = playWeek(g, 1_000_000)!
    expect(r.narration?.results?.join('')).toContain('館方把你請到了包廂。')
    expect(curtainOf(g.state).member!.tier).toBe('box')
    // 補結的那一段不含這一週，這一週是新一段的第一週
    expect(boardOf(g.state).month).toMatchObject({ from: boardOf(g.state).weeks.at(-1)!.index, mine: 1_000_000 })
  })

  it('boardView：這一週到現在的打賞、上一週的名次與每一隊、月榜的累計與還剩幾週', () => {
    const g = game('floor')
    expect(boardView(g.k, g.state)).toMatchObject({ active: true, top: 3, prize: 900, tier: 'floor', last: null, thisWeek: { tips: 0, runs: 0 }, month: { from: null, left: 4, mine: 0, rank: null } })
    playWeek(g, 5000)
    setWeek(g, 777, 2)
    const v = boardView(g.k, g.state)
    expect(v.thisWeek).toEqual({ index: weekNow(g), tips: 777, runs: 2 })
    expect(v.last!.mine).toBe(5000)
    expect(v.last!.rows).toHaveLength(8)
    expect(v.last!.rows.filter((r) => r.mine)).toHaveLength(1)
    expect(v.last!.rows.map((r) => r.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(v.last!.rows.filter((r) => r.top)).toHaveLength(3)
    expect(v.month).toMatchObject({ from: weekNow(g) - 1, left: 3, mine: 5000 })
    expect(v.month.rows).toHaveLength(8)
    expect(v.history).toEqual([{ index: weekNow(g) - 1, rank: v.last!.rank, mine: 5000, prize: v.last!.prize }])
    expect(curtainRankRows(10, [{ name: 'a', tips: 10 }, { name: 'b', tips: 11 }]).map((r) => r.name)).toEqual(['b', '你', 'a'])
  })
})

describe('M5-curtain-board：規則表', () => {
  it('預設：別隊 7、一週 1～3 場、場熱 25～95、前 3 名、月榜 4 週、代號甲～庚', () => {
    expect(CURTAIN_DEFAULT_RULES.board).toEqual({ teams: 7, runs: [1, 3], heat: [25, 95], top: 3, month_weeks: 4, names: ['甲隊', '乙隊', '丙隊', '丁隊', '戊隊', '己隊', '庚隊'] })
  })

  it('格式檢查：不合的欄位給原因、讀規則時忽略', () => {
    expect(curtainRuleProblems({ board: { teams: 3, runs: [0, 2], heat: [10, 90], top: 2, month_weeks: 2, names: ['A', 'B', 'C'] } })).toEqual([])
    const bad = curtainRuleProblems({ board: { teams: -1, runs: [3, 1], heat: [0, 101], top: 0, month_weeks: 'x', names: [1] } })
    expect(bad.length).toBeGreaterThanOrEqual(5)
    expect(bad.every((m) => m.startsWith('board.'))).toBe(true)
    expect(curtainRuleProblems({ board: 5 })).toHaveLength(1)
  })

  it('資料蓋掉：別隊 2 隊、前 1 名、月榜 2 週、代號自訂（多出來的用天干）', () => {
    const g = game()
    const k = { content: { hasKind: () => true, get: () => ({ id: 'default', board: { teams: 2, top: 1, month_weeks: 2, names: ['紅'] } }) } } as never
    const rules = curtainRules(k)
    expect(rules.board).toMatchObject({ teams: 2, top: 1, month_weeks: 2, runs: [1, 3], heat: [25, 95] })
    const r = curtainRivals(g.state, rules, 5, 'floor')
    expect(r.map((x) => x.name)).toEqual(['紅', '乙隊'])
  })
})
