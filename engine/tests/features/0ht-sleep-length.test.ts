// 0ht（使用者 2026-12-11 裁決）：睡一覺可選 4、6、8 小時（預設 8）；再睡的間隔改成「上次睡醒後 6 小時」；
// 回復率按時數比例；醒來的時段寫進定案的結果（中午睡不寫「天亮了」）。不變式 3107、3108。
import { describe, expect, it } from 'vitest'
import type { ContentPack } from '../../src'
import { ActionBlocked, toMinutes } from '../../src'
import { characterFeature } from '../../src/features/character'
import { restFeature, restRules, sleepDraft, sleepLengths, sleepOptions } from '../../src/features/rest'
import { narrateInputOf } from '../../src/shell/narrated'
import { METER_CONTENT, makeGame } from '../../src/testkit'

const make = (o: { hour?: number; hp?: number; rule?: Record<string, unknown> } = {}) => {
  const pack: ContentPack = { id: 'sleep_len', content: { rest_rule: o.rule ? [{ id: 'default', ...o.rule }] : [] } as unknown as ContentPack['content'] }
  const { game } = makeGame({
    features: [characterFeature, restFeature], content: [METER_CONTENT, pack], seed: 7, pc: { hp: o.hp ?? 30 },
    patch: { time: { day: 3, hour: o.hour ?? 10, minute: 0 } },
  })
  return game
}
const pc = (g: ReturnType<typeof make>) => g.state.actors.pc!
const advance = (g: ReturnType<typeof make>, minutes: number) =>
  g.commit({ kind: 'action', action: 'test.wait', location: { district: 'test' }, party: [], timeline: [], changes: [{ op: 'time', minutes }], outcome: { result: 'ok', summary: '測試' } })

describe('0ht 睡多久', () => {
  it('預設可選 4、6、8 小時，預設是 8', () => {
    const g = make()
    expect(sleepLengths(g.k).map((l) => [l.hours, l.default])).toEqual([[4, false], [6, false], [8, true]])
    expect(restRules(g.k)).toMatchObject({ sleep_gap_hours: 6, sleep_choices: [4, 6, 8] })
  })

  it('不寫 hours 是 8 小時；選 4、6 小時時間照走，不在清單的時數被擋下', () => {
    for (const [hours, minutes] of [[undefined, 480], [4, 240], [6, 360], [8, 480]] as const) {
      const g = make()
      const t0 = toMinutes(g.state.time)
      g.commit(sleepDraft(g.k, g.state, hours === undefined ? {} : { hours }))
      expect(toMinutes(g.state.time) - t0).toBe(minutes)
    }
    const g = make()
    expect(() => sleepDraft(g.k, g.state, { hours: 5 })).toThrow(ActionBlocked)
    expect(() => sleepDraft(g.k, g.state, { hours: 12 })).toThrow(ActionBlocked)
  })

  it('回復量按時數比例（露宿 10%：上限 40 → 8 小時 +4、6 小時 +3、4 小時 +2）', () => {
    const got: number[] = []
    for (const hours of [8, 6, 4]) {
      const g = make({ hp: 20 })
      g.commit(sleepDraft(g.k, g.state, { hours, spot: 'wild' }))
      got.push(pc(g).hp - 20)
    }
    expect(got).toEqual([4, 3, 2])
  })

  it('規則的 sleep_choices 可以改；預設時數不在清單裡也選得到', () => {
    const g = make({ rule: { sleep_choices: [2, 12] } })
    expect(sleepLengths(g.k).map((l) => l.hours)).toEqual([2, 8, 12])
    expect(sleepLengths(g.k).find((l) => l.hours === 12)!.ratio).toBe(1)
  })
})

describe('0ht 再睡的間隔：上次睡醒後 6 小時', () => {
  it('剛睡完被擋並寫還要多久；滿 6 小時可以；睡 4 小時的間隔也從醒來算', () => {
    const g = make()
    g.commit(sleepDraft(g.k, g.state, { hours: 4 }))
    advance(g, 5 * 60)
    let why = ''
    try { sleepDraft(g.k, g.state) } catch (e) { why = (e as ActionBlocked).reason }
    expect(why).toContain('要再過 1 小時')
    expect(sleepOptions(g.k, g.state).every((o) => o.block?.includes('1 小時'))).toBe(true)
    advance(g, 60)
    expect(() => sleepDraft(g.k, g.state)).not.toThrow()
  })
})

describe('0ht 醒來的時段寫進結果', () => {
  it('中午睡 4 小時醒在下午；夜裡睡 8 小時醒在上午或清晨；結果句與拍子都帶醒來的時段，不寫「天亮」', () => {
    const noon = make({ hour: 11 })
    const d = sleepDraft(noon.k, noon.state, { hours: 4 })
    expect(d.outcome.summary).toContain('醒來時是下午。')
    expect(d.narration?.results?.join('')).toContain('醒來時是下午。')
    expect(d.outcome.summary).not.toContain('天亮')
    const night = make({ hour: 23 })
    expect(sleepDraft(night.k, night.state).outcome.summary).toContain('醒來時是上午。')
    const late = make({ hour: 22 })
    expect(sleepDraft(late.k, late.state).outcome.summary).toContain('醒來時是清晨。')
    const nap = make({ hour: 9 })
    expect(sleepDraft(nap.k, nap.state, { hours: 4 }).outcome.summary).toContain('醒來時是中午。')
  })
})

describe('0ht 正文請求帶醒來的時刻', () => {
  it('睡一覺的報告多 report.wake（醒來的時刻與時段）；別的報告沒有', () => {
    const g = make({ hour: 11 })
    const d = sleepDraft(g.k, g.state, { hours: 4 })
    const report = narrateInputOf(g.k, g.state, d, 'new').report
    expect(report.wake).toBe('第 3 天 15:00，下午')
    const other = narrateInputOf(g.k, g.state, { ...d, action: 'rest.breath' }, 'new').report
    expect(other.wake).toBeUndefined()
  })
})
