// v0.1.8 F1 第 1 條（dev/work/triage-r55.md A1）：保底事件選了「先不要」「做別的」，隔一天條件成立時再保證遇到，直到答過為止。
// 看的是事件自己寫的「還沒答過」：requires 有「這支旗標還沒立」，旗標由它自己的結果立起來。沒有這樣寫的（內建的都是）照舊只保一次。

import { describe, expect, it, vi } from 'vitest'
import type { Report } from '../../src'
import { FREE_OPTION, directorOf, eventView } from '../../src/features/director'
import { answerFlags } from '../../src/features/director/model'
import { closeEvents, commitChanges, listOf, setFlag, type Rec } from '../helpers/0cs-pack'
import { EVENTS, PLAN, json, pick, planItem, playSeries, sd6, visit, worldView, written } from '../helpers/series-design'

vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 })

const later = (): Rec => ({ text: '先不要', check: { skill: '', dc: 0 }, success: [], fail: [], later: true })
/** 一件街上的事件：第一個選項答得成，第二個是「先不要」。 */
const oneEvent = (o: Rec = {}) => {
  const d = written()
  const meet = { ...json(EVENTS.regret!), key: 'meet', options: [{ text: '好', check: { skill: '', dc: 0 }, success: [], fail: [] }, later()] }
  const { ids, entries } = sd6.assembleSeries(worldView(), { ...d, plan: { ...json(PLAN), items: [planItem('meet', 'event')] }, quests: {}, events: { meet: meet as never } })
  const entry = entries.find((e) => e.kind === 'event')!.entry as Rec
  Object.assign(entry, o)
  return { id: ids.items.meet!, entries, entry }
}
const free = (g: ReturnType<typeof playSeries>): Report[] =>
  g.commit({ kind: 'action', action: 'event.end', location: { ...g.state.location }, party: [], timeline: [], changes: [{ op: 'ext', key: 'director', value: { ...directorOf(g.state), open: undefined } }], outcome: { result: FREE_OPTION, summary: '做了別的。' } } as never, { turn: false })
/** 過 minutes 分鐘，途中遇到別的事件就用第一個選項走完（不經過觸發點 enter_block）。 */
const wait = (g: ReturnType<typeof playSeries>, minutes: number): void => { closeEvents(g); commitChanges(g, [{ op: 'time', minutes }] as never); closeEvents(g) }
/** 同一天再走 n 次，回傳有沒有遇到 id。 */
const again = (g: ReturnType<typeof playSeries>, id: string, n: number): boolean => {
  for (let i = 0; i < n; i++) { if (visit(g, 'street') === id) return true; closeEvents(g) }
  return false
}

describe('不變式 5089：保底事件還沒答過，隔一天條件成立時再保證遇到', () => {
  it('先不要：同一天不再來；第二天走過去一定來，答過之後就不來了', () => {
    const { id, entries } = oneEvent({ weight: 0 }) // 權重 0：隨機抽不到，遇到的只可能是保底
    const g = playSeries(entries)
    expect(visit(g, 'street')).toBe(id)
    pick(g, 'o2')
    expect(again(g, id, 3)).toBe(false)
    for (let day = 0; day < 2; day++) {
      wait(g, 1440)
      expect(visit(g, 'street'), `第 ${day + 2} 次`).toBe(id)
      pick(g, day === 0 ? 'o2' : 'o1')
    }
    wait(g, 1440)
    expect(again(g, id, 3)).toBe(false)
  })
  it('做別的（事件關掉、什麼旗標都沒立）：一樣再來', () => {
    const { id, entries } = oneEvent({ weight: 0 })
    const g = playSeries(entries)
    expect(visit(g, 'street')).toBe(id)
    free(g)
    expect(eventView(g.k, g.state)).toBeNull()
    expect(again(g, id, 2)).toBe(false)
    wait(g, 1440)
    expect(visit(g, 'street')).toBe(id)
  })
  it('條件沒成立就不來；事件自己寫的 repeat_days 照看', () => {
    const { id, entries, entry } = oneEvent({ weight: 0 })
    ;(entry.requires as Rec).of.push({ kind: 'not', of: { kind: 'flag', key: 'x_closed' } })
    const g = playSeries(entries)
    expect(visit(g, 'street')).toBe(id)
    pick(g, 'o2')
    setFlag(g, 'x_closed')
    wait(g, 1440)
    expect(again(g, id, 2)).toBe(false)
    setFlag(g, 'x_closed', false)
    expect(visit(g, 'street')).toBe(id)
    const own = oneEvent({ weight: 0, repeat_days: 2 }), h = playSeries(own.entries)
    expect(visit(h, 'street')).toBe(own.id)
    pick(h, 'o2')
    wait(h, 1440)
    expect(again(h, own.id, 1)).toBe(false)
    wait(h, 1440)
    expect(visit(h, 'street')).toBe(own.id)
  })
  it('沒有「還沒答過」那一條的：照舊只保一次', () => {
    const { id, entries } = oneEvent({ weight: 0, requires: undefined })
    const g = playSeries(entries)
    expect(visit(g, 'street')).toBe(id)
    pick(g, 'o2')
    wait(g, 5 * 1440)
    expect(again(g, id, 3)).toBe(false)
  })
})

describe('不變式 5090：內建的保底事件都不走這一條', () => {
  it('正式包寫 guarantee_once 的事件，沒有一件有自己的「答過了」旗標', () => {
    const list = listOf('event').filter((e) => e.guarantee_once === true)
    expect(list.map((e) => e.id).sort()).toEqual(['ev_st_sakura_new_year_prayer', 'wa_mm_queen_thin'])
    for (const e of list) expect(answerFlags(e as never), String(e.id)).toEqual([])
  })
  it('別人立的旗標、寫在 any 裡的都不算', () => {
    const not = (key: string) => ({ kind: 'not', of: { kind: 'flag', key } })
    const raise = (key: string) => ({ id: 'o1', outcomes: { any: [{ kind: 'flag', key, value: true }] } })
    const of = (requires: unknown, options: unknown[]) => answerFlags({ id: 'e', scope: 's', triggers: [], requires, options } as never)
    expect(of(not('a'), [raise('a')])).toEqual(['a'])
    expect(of([not('a'), { kind: 'flag', key: 'b' }], [raise('a')])).toEqual(['a'])
    expect(of({ kind: 'all', of: [not('a')] }, [raise('b')])).toEqual([])
    expect(of({ kind: 'any', of: [not('a')] }, [raise('a')])).toEqual([])
    expect(of(undefined, [raise('a')])).toEqual([])
  })
})
