// 白箱：M5 的每一個「畫面資料」「預覽」「擋下原因」「每週草稿」都是純函式：呼叫前後狀態逐位元組相同（含亂數游標、回退堆疊）、連叫兩次結果一樣。
// 規格：dev/work/M5-plan.md「審查與測試的重點」（動態牆是純函式：呼叫前後狀態逐位元組相同）；dev/adr/0020（草稿是純函式，只有 commit 改狀態）；dev/invariants.md 第 1 條。
// 做法：開幾局有進度的情境（素材庫、直播中、輿論戰打到一半、家與店面、派工），對每個讀取函式拍照、呼叫兩次、再拍照。

import { describe, expect, it, vi } from 'vitest'
import type { GameState } from '../../src'
import { awayView, awayOptions, assignBlocks, awayChance } from '../../src/features/away'
import { airBlock, channelView, episodePreview, gearView, library, showOptions, weeklyDrafts as channelWeekly, withdrawPreview } from '../../src/features/channel'
import { boardView } from '../../src/features/curtain'
import { comfortView, homeView, listings, peopleView, roomsView, shopView, stashView, visitChance, weekIncome } from '../../src/features/home'
import { guardBlocks, idolView, singBlocks, weeklyDrafts as idolWeekly } from '../../src/features/idol'
import { liveView, livePreview, slotPreview } from '../../src/features/live'
import { cutPreview, dealTargets, forgeQuote, materialsOf, mediaView, readMedia, uploadPreview } from '../../src/features/media'
import { foePreview, movesView, opinionView } from '../../src/features/opinion'
import { feedView, postPreview, postSources, socialView, weeklyDrafts as socialWeekly } from '../../src/features/social'
import { slotStart } from '../../src/features/live'
import { AWAY_SETUPS, HAND, HOME_SETUPS, MEDIA_SETUPS, OPINION_SETUPS, opinionSetupOf, passUntil, standAt } from '../../src/testkit'
import type { Game } from '../../src/shell/game'

vi.setConfig({ testTimeout: 120_000 })

function readers(g: Game): Array<[string, (s: GameState) => unknown]> {
  const k = g.k
  const m = readMedia(g.state)
  const ft = Object.keys(m.footage)[0] ?? 'ft1'
  const cl = Object.keys(m.clips)[0] ?? 'cl1'
  const week = (n: number) => ({ day: 1 + n, hour: 8, minute: 0 })
  return [
    ['mediaView', (s) => mediaView(k, s)], ['materialsOf', (s) => materialsOf(k, s)], ['dealTargets', (s) => dealTargets(k, s, ft)], ['forgeQuote', (s) => forgeQuote(k, s)],
    ['cutPreview', (s) => cutPreview(k, s, { parts: [ft], angle: 'hero' })], ['uploadPreview', (s) => uploadPreview(k, s, { ref: ft })], ['uploadPreviewClip', (s) => uploadPreview(k, s, { ref: cl })],
    ['channelView', (s) => channelView(k, s)], ['gearView', (s) => gearView(k, s)], ['library', (s) => library(k, s)], ['showOptions', (s) => showOptions(k, s)],
    ['airBlock', (s) => airBlock(k, s, { show: 'talk', materials: [ft] })], ['episodePreview', (s) => episodePreview(k, s, { show: 'talk', materials: [ft, cl] })],
    ['withdrawPreview', (s) => withdrawPreview(k, s, { pool: 'own', amount: 10 })], ['channelWeekly', (s) => channelWeekly(k, s, week(0), week(21))],
    ['liveView', (s) => liveView(k, s)], ['livePreview', (s) => livePreview(k, s)], ['slotPreview', (s) => slotPreview(k, s, { kind: 'chat', hours: 2 })],
    ['socialView', (s) => socialView(k, s)], ['feedView', (s) => feedView(k, s)], ['postSources', (s) => postSources(k, s)], ['postPreview', (s) => postPreview(k, s, ft)], ['socialWeekly', (s) => socialWeekly(k, s, week(0), week(21))],
    ['opinionView', (s) => opinionView(k, s)], ['movesView', (s) => movesView(k, s)], ['foePreview', (s) => foePreview(k, s)],
    ['idolView', (s) => idolView(k, s)], ['guardBlocks', (s) => guardBlocks(k, s, 'pc', 'ask')], ['singBlocks', (s) => singBlocks(k, s)], ['idolWeekly', (s) => idolWeekly(k, s, week(0), week(21))],
    ['awayView', (s) => awayView(k, s)], ['awayOptions', (s) => awayOptions(k, s, HAND.amy)], ['assignBlocks', (s) => assignBlocks(k, s, HAND.amy, 'stakeout')], ['awayChance', (s) => awayChance(k, s, HAND.amy, 'stakeout')],
    ['homeView', (s) => homeView(k, s)], ['listings', (s) => listings(k, s)], ['roomsView', (s) => roomsView(k, s)], ['stashView', (s) => stashView(k, s)], ['comfortView', (s) => comfortView(k, s)],
    ['peopleView', (s) => peopleView(k, s)], ['weekIncome', (s) => weekIncome(k, s)], ['shopView', (s) => shopView(k, s)], ['visitChance', (s) => visitChance(k, s)],
    ['boardView', (s) => boardView(k, s)],
    ['passives', (s) => k.passives.of(s, 'pc')], ['activities', (s) => k.activity.active(s)],
  ]
}

function purity(label: string, g: Game): void {
  const rs = readers(g)
  const calls = rs.filter(([name, fn]) => {
    try { fn(g.state); return true } catch (e) { if ((e as Error).name === 'ActionBlocked') return true; return name === '__never__' }
  })
  expect(calls.length, label).toBeGreaterThan(30)
  for (const [name, fn] of rs) {
    const before = JSON.stringify(g.state)
    const cursor = g.state.rng.cursor
    let a: string, b: string
    try { a = JSON.stringify(fn(g.state)) ?? 'undefined'; b = JSON.stringify(fn(g.state)) ?? 'undefined' } catch (e) {
      if ((e as Error).name === 'ActionBlocked') continue
      throw new Error(`${label}：${name} 丟了 ${(e as Error).name}：${(e as Error).message}`)
    }
    expect(JSON.stringify(g.state) === before, `${label}：${name} 呼叫之後狀態變了`).toBe(true)
    expect(g.state.rng.cursor, `${label}：${name} 推進了亂數游標`).toBe(cursor)
    expect(b, `${label}：${name} 連叫兩次結果不同`).toBe(a)
  }
}

describe('白箱 M5：畫面資料、預覽、擋下原因都是純函式（動態牆、頻道、直播、輿論戰、偶像、派工、家與店面）', () => {
  it('素材庫＋頻道＋社交（發過文、開過集）', () => {
    const g = MEDIA_SETUPS.library().game
    purity('library', g)
    passUntil(g, { day: 14, hour: 9 })
    purity('library 兩週後', g)
  })

  it('直播中（時段直播）', () => {
    const g = MEDIA_SETUPS.library().game
    standAt(g, 'tw_tower', 'F1')
    g.commit(slotStart(g.k, g.state, { kind: 'chat', hours: 2 }))
    purity('live', g)
  })

  it('輿論戰打到一半', () => {
    const t = OPINION_SETUPS.basic()
    t.game.launch('opinion', opinionSetupOf(t.game, false), { by: 'shell' })
    purity('opinion', t.game)
  })

  it('家（六件家具、一位住戶）與店面（酒吧、店長）', () => {
    purity('home', HOME_SETUPS.furnished().game)
    const s = HOME_SETUPS.shop().game
    purity('shop', s)
    passUntil(s, { day: 28, hour: 9 })
    purity('shop 之後', s)
  })

  it('派工（兩個人在外面）', () => {
    purity('away', AWAY_SETUPS.out().game)
  })
})
