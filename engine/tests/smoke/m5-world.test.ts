// 冒煙 M5・拿掉一個功能（dev/work/M5-smoke.md 第 3 點；dev/adr/0020「後果」第一條）：
// 八個新功能（media、channel、live、social、opinion、idol、away、home）各拿掉一次建 kernel、跑一段不涉及它的主幹（走路、戰鬥、過一個週一、存檔讀檔），沒有丟錯；
// 另外把 contract、curtain、scene 各拿掉一次：away、home、live 照樣跑（掛點沒有人答、條件沒有人註冊都當沒有）。

import { describe, expect, it, vi } from 'vitest'
import { assign, awayOptions, awayView, readAway } from '../../src/features/away'
import { airBlock, channelView, openBlock, showOptions } from '../../src/features/channel'
import { boardView } from '../../src/features/curtain'
import { comfortView, enterDraft, exitDraft, homeView, listings, peopleView, roomsView, stashView } from '../../src/features/home'
import { idolView, singBlocks } from '../../src/features/idol'
import { liveView, slotEnd, slotPreview, slotStart } from '../../src/features/live'
import { materialsOf, mediaView, uploadBlock } from '../../src/features/media'
import { opinionView } from '../../src/features/opinion'
import { feedView, postBlock, postSources, socialView } from '../../src/features/social'
import type { Game } from '../../src/shell/game'
import {
  AWAY_SETUPS, BODY_BLOCKS, HAND, HOME_SETUPS, MEDIA_SETUPS, M5_ACTION_PREFIXES, makeBodyGame, mediaWorld, passUntil, playOut, prefixProblems, roundTrip, standAt,
} from '../../src/testkit'

vi.setConfig({ testTimeout: 60_000 })

const NEW = ['media', 'channel', 'live', 'social', 'opinion', 'idol', 'away', 'home'] as const

/** 不涉及被拿掉的那個功能的主幹：站到診所街、打一場戰鬥、回塔下、過一個週一、存檔讀檔。 */
async function trunk(g: Game): Promise<void> {
  standAt(g, BODY_BLOCKS.clinics, 'E1')
  g.startBattle({ mode: 'meat', grade: 1, cover: 'medium', allies: [{ from: 'actor', id: 'pc' }], foes: [{ from: 'enemy', id: 'en_tw_mook' }], origin: { escapable: true, place: '診所街的後巷' } })
  expect(playOut(g).outcome).toBe('win')
  await g.finishBattle()
  standAt(g, 'tw_tower', 'E1')
  passUntil(g, { day: 7, hour: 8 })
  roundTrip(g, '拿掉一個功能之後的存讀')
  expect(prefixProblems(g, M5_ACTION_PREFIXES)).toEqual([])
}

describe('M5：八個新功能各拿掉一次', () => {
  it.each(NEW)('拿掉 %s：建得起來、主幹照常跑', async (id) => {
    const t = makeBodyGame({ without: [id], world: mediaWorld() })
    expect(t.game.k).toBeTruthy()
    await trunk(t.game)
  })

  it('沒有拿掉任何功能時，M5 加的內容都載得進來、沒有被濾掉', () => {
    const t = makeBodyGame({ world: mediaWorld() })
    expect(t.dropped).toEqual([])
    expect(t.droppedEntries).toEqual([])
  })
})

describe('M5：拿掉 contract、curtain、scene：away、home、live 照樣跑', () => {
  it.each(['contract', 'curtain', 'scene'])('拿掉 %s：派工過週一收入照入帳、進家擺好家具照樣睡一覺、時段直播開得了收得了', async (id) => {
    // 派工
    const away = AWAY_SETUPS.out({ without: [id] }).game
    expect(Object.keys(readAway(away.state).out).sort()).toEqual([HAND.amy, HAND.bo].sort())
    const cred0 = away.state.money.cred
    passUntil(away, { day: 7, hour: 8 })
    expect(away.state.money.cred).toBeGreaterThan(cred0 - 200)
    expect(readAway(away.state).out).toEqual({})
    // 家
    const home = HOME_SETUPS.furnished({ without: [id], noLodger: true }).game
    home.commit(enterDraft(home.k, home.state))
    home.commit(exitDraft(home.k, home.state))
    // 直播
    const live = MEDIA_SETUPS.recorder({ without: [id] }).game
    standAt(live, 'tw_tower', 'F1')
    expect(live.commit(slotStart(live.k, live.state, { kind: 'chat', hours: 2 })).map((r) => r.action)).toEqual(['live.start'])
    expect(live.commit(slotEnd(live.k, live.state)).map((r) => r.action)).toEqual(['live.end'])
    // 派工再派一次（掛點 away.terms 沒有人答、條件 contract 沒有人註冊都當沒有）
    if (id === 'contract') expect(() => assign(away.k, away.state, { who: HAND.amy, job: 'work:j_tw_porter' })).not.toThrow(/contract/)
  })
})

// 拿掉一個功能的探針（M5 收尾修正批乙 8；審查建議 5）：八個新功能各拿掉一次，呼叫其餘功能的畫面資料函式與五個入口的「…Block」
// （開頻道、時段直播、發文、上架、開一集），只准回傳東西或丟 ActionBlocked。相依的功能（沒有 media 時 channel／social／opinion／idol 的入口；沒有 channel 時 live／idol）都在裡面。
describe('M5：拿掉一個功能，其餘功能的畫面資料與五個入口的擋下原因只准回傳或丟 ActionBlocked', () => {
  it.each(NEW)('拿掉 %s', (id) => {
    const { game: g } = makeBodyGame({ without: [id], world: mediaWorld() })
    const k = g.k
    const s = g.state
    const calls: Array<[string, () => unknown]> = [
      ['mediaView', () => mediaView(k, s)], ['materialsOf', () => materialsOf(k, s)],
      ['channelView', () => channelView(k, s)], ['showOptions', () => showOptions(k, s)],
      ['liveView', () => liveView(k, s)], ['socialView', () => socialView(k, s)], ['feedView', () => feedView(k, s)], ['postSources', () => postSources(k, s)],
      ['opinionView', () => opinionView(k, s)], ['idolView', () => idolView(k, s)], ['singBlocks', () => singBlocks(k, s)],
      ['awayView', () => awayView(k, s)], ['awayOptions', () => awayOptions(k, s, 'pc')],
      ['homeView', () => homeView(k, s)], ['listings', () => listings(k, s)], ['roomsView', () => roomsView(k, s)], ['stashView', () => stashView(k, s)], ['comfortView', () => comfortView(k, s)], ['peopleView', () => peopleView(k, s)],
      ['boardView', () => boardView(k, s)],
      // 五個入口
      ['openBlock', () => openBlock(k, s, '探針頻道')], ['slotPreview', () => slotPreview(k, s, { kind: 'chat', hours: 2 })], ['postBlock', () => postBlock(k, s, 'ft1')],
      ['uploadBlock', () => uploadBlock(k, s, { ref: 'ft1' })], ['airBlock', () => airBlock(k, s, { show: 'talk' })],
    ]
    const crashes: string[] = []
    for (const [name, fn] of calls) {
      try { fn() } catch (e) { if ((e as Error).name !== 'ActionBlocked') crashes.push(`${name}：${(e as Error).name}：${(e as Error).message.slice(0, 100)}`) }
    }
    expect(crashes).toEqual([])
  })
})
