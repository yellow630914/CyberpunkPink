// 白箱：「拿掉一個功能照樣跑」——八個新功能與 contract、curtain、scene 各拿掉一次，呼叫其餘每一個功能的「畫面資料」與「擋下原因」，
// 只准回傳東西或丟 ActionBlocked，不准丟別種例外（dev/work/M5-plan.md「審查與測試的重點」；dev/reviews/2026-12-02-M5.md 建議 5：審查寫的探針沒有留在 repo）。
// 規格：dev/adr/0020「後果」第一條（沒有人答的掛點當沒有、沒有人註冊的條件與效果先問有沒有）；dev/work/M5-plan.md 共同規定第 4 條。
// 做法：makeBodyGame({ without: [id], world: mediaWorld() }) 建一局沒有進度的空局（情境用到被拿掉的功能時建不起來，所以用空局），
//   對每個「其他」功能呼叫讀取、畫面資料、擋下原因與每週草稿。

import { describe, expect, it, vi } from 'vitest'
import type { GameState } from '../../src'
import { toMinutes } from '../../src'
import { awayOptions, awayView, assignBlocks } from '../../src/features/away'
import { airBlock, channelView, gearView, library, showOptions, weeklyDrafts as channelWeekly } from '../../src/features/channel'
import { boardView } from '../../src/features/curtain'
import { comfortView, homeView, listings, peopleView, roomsView, stashView, weekIncome } from '../../src/features/home'
import { guardBlocks, idolView, singBlocks, weeklyDrafts as idolWeekly } from '../../src/features/idol'
import { liveView, livePreview, slotPreview } from '../../src/features/live'
import { mediaView, materialsOf, sellBlock } from '../../src/features/media'
import { opinionView } from '../../src/features/opinion'
import { feedView, postBlock, postSources, socialView, weeklyDrafts as socialWeekly } from '../../src/features/social'
import { M5_ACTION_PREFIXES, makeBodyGame, mediaWorld, passTime } from '../../src/testkit'
import type { Game } from '../../src/shell/game'

vi.setConfig({ testTimeout: 60_000 })

const REMOVED = ['media', 'channel', 'live', 'social', 'opinion', 'idol', 'away', 'home', 'contract', 'curtain', 'scene'] as const

function calls(g: Game): Array<[string, () => unknown]> {
  const k = g.k
  const s = g.state as GameState
  const week = (n: number) => ({ day: 1 + n, hour: 8, minute: 0 })
  return [
    ['mediaView', () => mediaView(k, s)], ['materialsOf', () => materialsOf(k, s)], ['sellBlock', () => sellBlock(k, s, 'ft1')],
    ['channelView', () => channelView(k, s)], ['gearView', () => gearView(k, s)], ['library', () => library(k, s)], ['showOptions', () => showOptions(k, s)], ['airBlock', () => airBlock(k, s, { show: 'talk' })],
    ['channelWeekly', () => channelWeekly(k, s, week(0), week(14))],
    ['liveView', () => liveView(k, s)], ['livePreview', () => livePreview(k, s)], ['slotPreview', () => slotPreview(k, s, { kind: 'chat', hours: 2 })],
    ['socialView', () => socialView(k, s)], ['feedView', () => feedView(k, s)], ['postSources', () => postSources(k, s)], ['postBlock', () => postBlock(k, s, 'ft1')], ['socialWeekly', () => socialWeekly(k, s, week(0), week(14))],
    ['opinionView', () => opinionView(k, s)],
    ['idolView', () => idolView(k, s)], ['guardBlocks', () => guardBlocks(k, s, 'pc', 'ask')], ['singBlocks', () => singBlocks(k, s)], ['idolWeekly', () => idolWeekly(k, s, week(0), week(14))],
    ['awayView', () => awayView(k, s)], ['awayOptions', () => awayOptions(k, s, 'pc')], ['assignBlocks', () => assignBlocks(k, s, 'pc', 'stakeout')],
    ['homeView', () => homeView(k, s)], ['listings', () => listings(k, s)], ['roomsView', () => roomsView(k, s)], ['stashView', () => stashView(k, s)], ['comfortView', () => comfortView(k, s)], ['peopleView', () => peopleView(k, s)], ['weekIncome', () => weekIncome(k, s)],
    ['boardView', () => boardView(k, s)],
    ['stat:max_hp', () => k.stats.stat(s, 'pc', 'max_hp')], ['passives', () => k.passives.of(s, 'pc')], ['activities', () => k.activity.active(s)],
    ...M5_ACTION_PREFIXES.map((p): [string, () => unknown] => [`block:${p}`, () => g.blockOf(`commit:${p}.probe`)]),
  ]
}

describe('白箱 M5 拿掉一個功能：其餘功能的畫面資料與擋下原因不丟例外（ADR 0020「後果」第一條）', () => {
  it.each(REMOVED)('拿掉 %s：每個畫面資料與擋下原因要不是回傳東西、就是丟 ActionBlocked；過兩個月也一樣', (id) => {
    const { game: g } = makeBodyGame({ without: [id], world: mediaWorld() })
    const crashes: string[] = []
    const run = (): number => {
      let n = 0
      for (const [name, fn] of calls(g)) {
        // 被拿掉的功能自己的函式（頻道的設備表要頻道註冊的衍生數值）不算：要驗的是「別人」沒有它照樣跑
        if (id === 'channel' && name === 'gearView') continue
        try { fn(); n++ } catch (e) { if ((e as Error).name !== 'ActionBlocked') crashes.push(`${name}：${(e as Error).name}：${(e as Error).message.slice(0, 100)}`); else n++ }
      }
      return n
    }
    expect(run()).toBeGreaterThan(40)
    passTime(g, 60 * 1440)
    run()
    expect(toMinutes(g.state.time)).toBeGreaterThan(60 * 1440)
    expect(crashes).toEqual([])
  })
})
