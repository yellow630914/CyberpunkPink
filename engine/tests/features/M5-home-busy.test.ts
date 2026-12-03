// 驗收測試：M5 收尾修正批・丙組第 1 項（⑥ 頻道編制、店長、派工互斥；MEDIA 4.5、DOWNTIME 4.3 與 7.11、FIXER 第 7 節：一個人一週只做一件事）。
// 一局：HOME_SETUPS.shop（三級的家、一樓酒吧、名冊上的鮑當店長）加開頻道；名冊上再多兩個人（艾咪、第三個人）。
// 三個功能都用核心的 busyBy 判斷「這個人現在能不能」：身上的 busy 帶 by（哪個功能放的）與 note（在忙什麼），原因是「（人名）已經在（note）忙了。」。

import { describe, expect, it } from 'vitest'
import type { Change, Game } from '../../src'
import { ActionBlocked, busyBy, toMinutes } from '../../src'
import { assign, assignBlocks, personBlocks, recall } from '../../src/features/away'
import { dismissStaff, hireBlock, openChannel, readChannel, seatStaff, staffSlots } from '../../src/features/channel'
import { readHome, setManager, setManagerBlock } from '../../src/features/home'
import { HAND, HOME_SETUPS, joinRoster, makeActor, passTime } from '../../src/testkit'

const THIRD = 'a_busy_third'
const third = makeActor({ id: THIRD, name: '第三人', role: 'npc', skills: { stealth: 2 } })

const make = (): Game => {
  const t = HOME_SETUPS.shop({ actors: [third] })
  const g = t.game
  joinRoster(g, HAND.amy)
  joinRoster(g, THIRD)
  g.commit(openChannel(g.k, g.state, '互斥測試頻道'))
  return g
}

const busyOf = (g: Game, id: string) => busyBy(g.state, id, toMinutes(g.state.time))
const seat = (g: Game, role: 'producer' | 'source' | 'pr', who: string): void => void g.commit(seatStaff(g.k, g.state, { role, who }))
const blocksOf = (g: Game, who: string): string[] => personBlocks(g.k, g.state, who)
const sys = (g: Game, changes: Change[]): void => void g.commit({ kind: 'system', action: 'test.give', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試。' } })

describe('誰放 busy：派工、店長、編制各自帶 by 與 note', () => {
  it('派工：by away、note 是「派去（事）」；叫回來拿掉', () => {
    const g = make()
    g.commit(assign(g.k, g.state, { who: HAND.amy, job: 'stakeout' }))
    expect(busyOf(g, HAND.amy)).toEqual({ by: 'away', note: '派去盯梢' })
    g.commit(recall(g.k, g.state, HAND.amy))
    expect(busyOf(g, HAND.amy)).toBeNull()
  })

  it('店長：by home、note「店面的店長」', () => {
    const g = make()
    expect(busyOf(g, HAND.bo)).toEqual({ by: 'home', note: '店面的店長' })
  })

  it('編制：坐上去放 busy（by channel、note 照位子：製作、線人、公關）', () => {
    const g = make()
    seat(g, 'producer', HAND.amy)
    expect(busyOf(g, HAND.amy)).toEqual({ by: 'channel', note: '頻道的製作' })
    seat(g, 'source', THIRD)
    expect(busyOf(g, THIRD)).toEqual({ by: 'channel', note: '頻道的線人' })
  })
})

describe('三個方向兩兩互斥：原因一律是「（人名）已經在（那件事）忙了。」', () => {
  it('先編制再派工：擋，並寫頻道的製作', () => {
    const g = make()
    seat(g, 'producer', HAND.amy)
    expect(blocksOf(g, HAND.amy)).toContain('艾咪已經在頻道的製作忙了。')
    expect(assignBlocks(g.k, g.state, HAND.amy, 'stakeout')).toContain('艾咪已經在頻道的製作忙了。')
    expect(() => assign(g.k, g.state, { who: HAND.amy, job: 'stakeout' })).toThrow(ActionBlocked)
  })

  it('先編制再當店長：擋', () => {
    const g = make()
    seat(g, 'pr', HAND.amy)
    expect(setManagerBlock(g.k, g.state, { npc: HAND.amy })).toBe('艾咪已經在頻道的公關忙了。')
  })

  it('先店長再編制：擋，並寫店面的店長', () => {
    const g = make()
    expect(hireBlock(g.k, g.state, { role: 'producer', who: HAND.bo })).toBe('鮑已經在店面的店長忙了。')
  })

  it('先店長再派工：擋', () => {
    const g = make()
    expect(blocksOf(g, HAND.bo)).toContain('鮑已經在店面的店長忙了。')
  })

  it('先派工再編制、再當店長：都擋，並寫派去（事）', () => {
    const g = make()
    g.commit(assign(g.k, g.state, { who: HAND.amy, job: 'stakeout' }))
    expect(hireBlock(g.k, g.state, { role: 'source', who: HAND.amy })).toBe('艾咪已經在派去盯梢忙了。')
    expect(setManagerBlock(g.k, g.state, { npc: HAND.amy })).toBe('艾咪已經在派去盯梢忙了。')
  })

  it('舊存檔的沒有 note 的 busy 仍擋（原句），三個功能都一樣', () => {
    const g = make()
    sys(g, [{ op: 'actor.condition', id: THIRD, condition: 'busy' }])
    expect(busyOf(g, THIRD)).toEqual({})
    expect(blocksOf(g, THIRD)).toContain('第三人正在忙別的事，現在沒空。')
    expect(hireBlock(g.k, g.state, { role: 'source', who: THIRD })).toBe('第三人正在忙別的事，現在沒空。')
    expect(setManagerBlock(g.k, g.state, { npc: THIRD })).toBe('第三人正在忙別的事，現在沒空。')
  })
})

describe('自己放的 busy 不擋自己', () => {
  it('店長自己：換店長（指定同一個人）不被自己的 busy 擋', () => {
    const g = make()
    expect(setManagerBlock(g.k, g.state, { npc: HAND.bo })).toBeNull()
  })

  it('坐著製作的人帶著開一集不被自己的 busy 擋：編制列的 busy 原因是 null', () => {
    const g = make()
    seat(g, 'producer', HAND.amy)
    const row = staffSlots(g.k, g.state).rows.find((r) => r.role === 'producer')!
    expect(row.busy).toBeNull()
  })
})

describe('換下來之後要到下週一才能做別的事', () => {
  it('請離編制：busy 換成帶期限的「頻道的交接」；當週派不了、過了週一可以；別的功能的原因寫交接', () => {
    const g = make()
    seat(g, 'producer', HAND.amy)
    g.commit(dismissStaff(g.k, g.state, 'producer'))
    expect(readChannel(g.state).staff.producer).toBeUndefined()
    expect(busyOf(g, HAND.amy)).toEqual({ by: 'channel', note: '頻道的交接' })
    expect(blocksOf(g, HAND.amy)).toContain('艾咪已經在頻道的交接忙了。')
    expect(setManagerBlock(g.k, g.state, { npc: HAND.amy })).toBe('艾咪已經在頻道的交接忙了。')
    const until = g.state.actors[HAND.amy]!.conditions.find((c) => c.id === 'busy')!.until!
    // 期限是下一個週一 06:00：之前一分鐘還在忙，到了就空了
    expect(until).toBeGreaterThan(toMinutes(g.state.time))
    expect(until - toMinutes(g.state.time)).toBeLessThanOrEqual(7 * 1440)
    passTime(g, until - toMinutes(g.state.time) - 1)
    expect(blocksOf(g, HAND.amy)).toContain('艾咪已經在頻道的交接忙了。')
    passTime(g, 1)
    expect(busyOf(g, HAND.amy)).toBeNull()
    expect(blocksOf(g, HAND.amy)).toEqual([])
    g.commit(assign(g.k, g.state, { who: HAND.amy, job: 'stakeout' }))
  })

  it('店長放走、派工叫回來維持現狀：叫回來的 busy 拿掉', () => {
    const g = make()
    g.commit(setManager(g.k, g.state, { clear: true }))
    expect(busyOf(g, HAND.bo)).toBeNull()
    expect(readHome(g.state).main).toBeTruthy()
  })

  it('沒有空的人要等：passTime 不動他的期限（until 到了才過期）', () => {
    const g = make()
    seat(g, 'producer', HAND.amy)
    passTime(g, 10)
    expect(busyOf(g, HAND.amy)).toEqual({ by: 'channel', note: '頻道的製作' })
  })
})
