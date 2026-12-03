// 驗收測試：M5 收尾修正批・丙組第 3 項（檔期榜在帳單之後才算；dev/work/M5-fix-review.md 丙 3）。
// 週一才因為欠費滿 fee_grace_weeks 週而停權的人（bill.settled 才寫 suspended），那一週不上榜、沒有獎金；付成了的照常上榜。
// ④ 月榜升席之後破關次數歸零：M5-curtain-board.test.ts 已經有（「席次升一級…破關次數歸零」），這裡只確認那一條還在。
// 用 M4 冒煙的簾後館情境（真的帳單）；會員證與這一週的打賞用 curtainChange 寫進狀態。

import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import type { Report } from '../../src'
import { toMinutes } from '../../src'
import { CURTAIN_BOARD_ACTION, boardOf, curtainChange, curtainMondayOf, curtainOf, curtainRules, curtainWeekIndex } from '../../src/features/curtain'
import type { Game } from '../../src/shell/game'
import { makeCurtainGame, passTime } from '../../src/testkit'

vi.setConfig({ testTimeout: 60_000 })

const now = (g: Game): number => toMinutes(g.state.time)
const weekNow = (g: Game): number => curtainWeekIndex(g.k, now(g))
const boards = (rs: Report[]): Report[] => rs.filter((r) => r.action === CURTAIN_BOARD_ACTION)
const cashOf = (r: Report): number => r.changes.filter((c) => c.op === 'cash').reduce((s, c) => s + ((c as unknown as { delta: number }).delta), 0)

/** 會員已經逾期 fee_grace_weeks − 1 週（下一個週一再沒付成就停權）；這一週打賞很高、報了一場；cred 是 cred。 */
function lateGame(cred: number): Game {
  const { game: g } = makeCurtainGame({ seed: 3 })
  const grace = curtainRules(g.k).fee_grace_weeks
  const every = curtainMondayOf(g.k, 2) - curtainMondayOf(g.k, 1)
  const cur = curtainOf(g.state)
  const w = weekNow(g)
  cur.member = { tier: 'floor', since: now(g), paid_until: curtainMondayOf(g.k, w + 1) - (grace - 1) * every, clears: 2 }
  cur.week = { index: w, feature: 'x', tips: 1_000_000, runs: { '1': 1 }, drawn: {} }
  g.commit({ kind: 'system', action: 'test.member', location: {}, party: [], timeline: [], changes: [curtainChange(cur), { op: 'cred', delta: cred - g.state.money.cred }], outcome: { result: 'ok', summary: '測試給的會員證與這一週。' } })
  return g
}

const toMonday = (g: Game): Report[] => passTime(g, curtainMondayOf(g.k, weekNow(g) + 1) - now(g))

describe('檔期榜在帳單之後才算', () => {
  it('欠費滿 fee_grace_weeks 週的那個週一：會費沒付成而停權，不上榜、沒有獎金、榜裡沒有這一週', () => {
    const g = lateGame(0)
    const cash = g.state.money.cash
    const rs = toMonday(g)
    expect(curtainOf(g.state).member!.suspended).toBe(true)
    expect(boardOf(g.state).weeks).toEqual([])
    expect(g.state.money.cash).toBe(cash)
    const b = boards(rs)
    // 報告有（文字在帳單之前就寫好了），但沒有任何變更、補一句說明
    expect(b).toHaveLength(1)
    for (const r of b) {
      expect(cashOf(r)).toBe(0)
      expect(r.changes.some((c) => c.op === 'curtain.patch')).toBe(false)
      expect(r.outcome.summary).toContain('逾期停權')
    }
  })

  it('對照：同樣欠了 grace − 1 週，但這個週一付成了：照常上榜、拿獎金、榜裡有這一週', () => {
    const g = lateGame(50_000)
    const cash = g.state.money.cash
    const rs = toMonday(g)
    const m = curtainOf(g.state).member!
    expect(m.suspended).toBeUndefined()
    const b = boards(rs)
    expect(b).toHaveLength(1)
    expect(cashOf(b[0]!)).toBe(900)
    expect(g.state.money.cash).toBe(cash + 900)
    expect(boardOf(g.state).weeks.map((x) => x.index)).toEqual([weekNow(g) - 1])
    expect(b[0]!.outcome.summary).not.toContain('逾期停權')
  })

  it('停權之後的下個週一也不上榜（本來就沒有會員資格）', () => {
    const g = lateGame(0)
    toMonday(g)
    const cur = curtainOf(g.state)
    cur.week = { index: weekNow(g), feature: 'x', tips: 1_000_000, runs: { '1': 1 }, drawn: {} }
    g.commit({ kind: 'system', action: 'test.week', location: {}, party: [], timeline: [], changes: [curtainChange(cur)], outcome: { result: 'ok', summary: '又打了一週。' } })
    expect(boards(toMonday(g))).toHaveLength(0)
    expect(boardOf(g.state).weeks).toEqual([])
  })
})

describe('④ 月榜升席後破關次數歸零：確認測試還在', () => {
  it('M5-curtain-board.test.ts 仍有「破關次數歸零」那一條，board.ts 檔頭與 ADR 不再寫暫定', () => {
    const t = readFileSync(new URL('./M5-curtain-board.test.ts', import.meta.url), 'utf8')
    expect(t).toContain('破關次數歸零')
    const head = readFileSync(new URL('../../src/features/curtain/board.ts', import.meta.url), 'utf8').split('\n').slice(0, 12).join('\n')
    expect(head).not.toContain('暫定')
  })
})
