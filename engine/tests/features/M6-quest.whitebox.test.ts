// 白箱測試（M6 收尾・丙）：features/quest 的期限（deadline.ts；M6-quest-run）。載入檢查的白箱在 M6-quest-check.whitebox.test.ts。
// 規格：DATA 14.5「期限」、14.11；dev/adr/0021 W30；dev/work/M6-quest-run.md。
// 補的是覆蓋率報告上沒走到的分支：壞的 deadline 讀成 null、城市大事的期限（沒有人註冊 city_event、多個大事是任一個、大事的名字）、到期之後的畫面。純函式（假的 kernel）。

import { describe, expect, it } from 'vitest'
import type { GameState } from '../../src'
import { cityEventOn, deadlineEnd, deadlineGate, deadlineOf, deadlineView, remainingDays } from '../../src/features/quest/deadline'

type Rec = Record<string, unknown>
const DAY = 1440
const at = (minutes: number) => ({ time: { day: Math.floor(minutes / DAY) + 1, hour: Math.floor((minutes % DAY) / 60), minute: minutes % 60 }, pc: 'pc' }) as unknown as GameState

/** 假的 kernel：on 是現在正在發生的城市大事（null 是沒有人註冊 city_event）；names 是大事的名字。 */
function kernel(on: string[] | null, names: Record<string, Rec> | null = null) {
  const test = (c: Rec): boolean => (c.kind === 'any' ? (c.of as Rec[]).some(test) : c.kind === 'city_event' ? (on ?? []).includes(c.event as string) : false)
  return {
    conditions: { kinds: () => (on === null ? [] : ['city_event']), test },
    content: { hasKind: (kind: string) => kind === 'city_event' && names !== null, get: (_k: string, id: string) => names?.[id] },
  } as never
}

describe('deadlineOf（DATA 14.5「期限」的讀法；壞的是 null）', () => {
  const k = kernel(null)
  it('不是物件、沒有 kind 或 kind 不認得、days 的 from 是空的、days 是 0 或不是數字、city_event 沒有任何大事的 id', () => {
    for (const raw of [null, 'days', {}, { kind: 'week' }, { kind: 'days', from: ' ', days: 3 }, { kind: 'days', from: 'f', days: 0 }, { kind: 'days', from: 'f', days: '3' }, { kind: 'city_event', event: ['', 3] }]) {
      expect(deadlineOf(k, raw), JSON.stringify(raw)).toBeNull()
    }
  })

  it('city_event 寫一個字串或陣列都收（空的濾掉）；on_expire: wait 沒有結果', () => {
    expect(deadlineOf(k, { kind: 'city_event', event: 'ce_flood', on_expire: 'wait' })).toEqual({ kind: 'city_event', events: ['ce_flood'], wait: true, outcome: null })
    expect(deadlineOf(k, { kind: 'city_event', event: ['ce_a', '', 'ce_b'] })).toEqual({ kind: 'city_event', events: ['ce_a', 'ce_b'], wait: false, outcome: null })
  })
})

describe('期限的開關與畫面（DATA 14.5；W30）', () => {
  const city = { kind: 'city_event' as const, events: ['ce_a', 'ce_b'], wait: false, outcome: null }
  const days = { kind: 'days' as const, from: 'f_start', days: 3, wait: false, outcome: null }

  it('cityEventOn：沒有人註冊 city_event 是沒有；多個大事是任一個', () => {
    expect(cityEventOn(kernel(null), at(0), ['ce_a'])).toBe(false)
    expect(cityEventOn(kernel(['ce_b']), at(0), ['ce_a', 'ce_b'])).toBe(true)
    expect(cityEventOn(kernel(['ce_b']), at(0), ['ce_a'])).toBe(false)
  })

  it('deadlineGate：記過 expired 的一律 expired；城市大事沒在發生是 notyet', () => {
    expect(deadlineGate(kernel(['ce_a']), at(0), { clocks: {}, expired: { n1: 5 } } as never, 'n1', city)).toBe('expired')
    expect(deadlineGate(kernel([]), at(0), { clocks: {} } as never, 'n1', city)).toBe('notyet')
    expect(deadlineGate(kernel(['ce_a']), at(0), { clocks: {} } as never, 'n1', city)).toBe('ok')
  })

  it('deadlineEnd／remainingDays：城市大事沒有倒數（null）；過了是 0、到期當天算 1', () => {
    expect(deadlineEnd({ clocks: {} } as never, city)).toBeNull()
    expect(remainingDays(at(0), { clocks: {} } as never, city)).toBeNull()
    const a = { clocks: { f_start: 0 } } as never
    expect(remainingDays(at(3 * DAY - 1), a, days)).toBe(1)
    expect(remainingDays(at(5 * DAY), a, days)).toBe(0)
  })

  it('deadlineView：過了、還沒開始計時都不給；城市大事給第一個大事的名字（沒有名字、沒有這個內容種類用 id），不標紅', () => {
    const k = kernel(['ce_a'], { ce_a: { id: 'ce_a', name: '大淹水' } })
    expect(deadlineView(k, at(5 * DAY), { clocks: { f_start: 0 } } as never, 'n1', days)).toBeNull()
    expect(deadlineView(k, at(0), { clocks: {} } as never, 'n1', days)).toBeNull()
    expect(deadlineView(k, at(0), { clocks: {} } as never, 'n1', city)).toEqual({ kind: 'city_event', event_name: '大淹水', urgent: false })
    expect(deadlineView(kernel(['ce_a'], { ce_a: { id: 'ce_a', name: '' } }), at(0), { clocks: {} } as never, 'n1', city)!.event_name).toBe('ce_a')
    expect(deadlineView(kernel(['ce_a']), at(0), { clocks: {} } as never, 'n1', city)!.event_name).toBe('ce_a')
    expect(deadlineView(k, at(DAY), { clocks: { f_start: 0 } } as never, 'n1', days)).toEqual({ kind: 'days', remaining_days: 2, urgent: true })
  })
})
