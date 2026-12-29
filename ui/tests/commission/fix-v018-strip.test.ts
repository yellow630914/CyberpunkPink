// v0.1.8：主畫面委託條點哪一格，就開委託頁的哪一頁（長局 L14、r55 G：點「召集」卻到踩點頁）。
import { describe, expect, it } from 'vitest'
import { COMMISSION_TABS, stripTab } from '../../src/lib/commissionFlow'
import mainSrc from '../../src/screens/MainScreen.vue?raw'

describe('不變式 5114：委託條點哪一格就開委託頁的哪一頁', () => {
  it('手上有委託：接案、踩點、召集各到自己那一頁；副本沒有頁、手上沒有委託由委託頁自己決定', () => {
    expect([0, 1, 2, 3].map((i) => stripTab(i, true))).toEqual(['take', 'scout', 'call', null])
    expect([0, 1, 2, 3].map((i) => stripTab(i, false))).toEqual([null, null, null, null])
    for (const i of [0, 1, 2]) expect(COMMISSION_TABS.some((t) => t.id === stripTab(i, true))).toBe(true)
  })
  it('委託條把第幾格交出去；進行中那一條不帶（點擊事件不會被當成第幾格）', () => {
    expect(mainSrc).toContain('@click="openCommission(i)"')
    expect(mainSrc).not.toContain('@click="openCommission"')
  })
})
