// 白箱：M5 八個功能的狀態（state.ext.<功能>）被讀檔、舊版存檔或手改弄成形狀不對的東西時，
// 每個功能的「讀」、「畫面的資料」、「入口的擋下原因」、「每週的草稿」不能丟例外，也不能讓衍生數值算出 NaN（M5 白箱，cpp-tester-whitebox）。
// 規格：dev/invariants.md 第 6 條（讀不進來的存檔不改變現在的狀態；讀進來的就要能玩）、GAME_DESIGN 第 3 節第 13 條；
//   dev/adr/0020 第十三節（各功能的 readXxx 檔頭都寫「形狀不對的當沒有」）；dev/work/M5-plan.md 共同規定第 4 條（不讀別的功能的 state.ext：讀自己的鍵也要容錯）。
// 做法：開幾局有進度的情境（素材庫＋頻道＋發過文、直播中、輿論戰中、偶像、家與店面、派工），
//   對 M5 每個功能的 ext 鍵與它底下的每一層鍵換成壞值，再呼叫每個功能匯出的讀取函式、畫面資料、入口的擋下原因與每週草稿，記下丟例外的（ActionBlocked 不算：那是正常的擋下）。
// 和 M4-ext-corrupt.whitebox.test.ts 一樣的做法與寫法。

import { describe, expect, it, vi } from 'vitest'
import type { GameState } from '../../src'
import { toMinutes } from '../../src'
import { awayOptions, awayView, assignBlocks, readAway } from '../../src/features/away'
import { airBlock, channelView, gearView, library, readChannel, showOptions, weeklyDrafts as channelWeekly } from '../../src/features/channel'
import { boardView } from '../../src/features/curtain'
import { comfortView, homeView, listings, peopleView, readHome, roomsView, stashView, weekIncome } from '../../src/features/home'
import { guardBlocks, idolView, readIdol, singBlocks, weeklyDrafts as idolWeekly } from '../../src/features/idol'
import { dealTargets, mediaView, materialsOf, readMedia, sellBlock } from '../../src/features/media'
import { opinionView, readWar } from '../../src/features/opinion'
import { feedView, postBlock, postSources, readSocial, socialView, weeklyDrafts as socialWeekly } from '../../src/features/social'
import { AWAY_SETUPS, HAND, HOME_SETUPS, MEDIA_SETUPS, OPINION_SETUPS, opinionSetupOf, standAt } from '../../src/testkit'
import { liveView, readLive, slotStart } from '../../src/features/live'
import type { Game } from '../../src/shell/game'

vi.setConfig({ testTimeout: 180_000 })

const BAD: unknown[] = [null, 'x', '', -1, 0, 1.5, Number.NaN, [], {}, true, [null], [1, 2], { a: 1 }, { id: 'x' }, [{}]]
/** 已知會丟例外的（dev/bugs/B047：readWar 只看是不是物件，war 缺 topic 或 topic 不是物件時 opinionView 與 k.activity.active 丟 TypeError）；修好之後清掉。 */
const KNOWN = (key: string): boolean => /\| ext\.opinion\.war(\.topic)?←/.test(key)
const KEYS = ['media', 'channel', 'live', 'social', 'opinion', 'idol', 'away', 'home'] as const

/** 這個檔的讀取函式：每一個要回傳東西、不能丟 TypeError／RangeError（ActionBlocked 是正常的擋下） */
function readersOf(g: Game): Array<[string, (s: GameState) => unknown]> {
  const k = g.k
  const ft = Object.keys(readMedia(g.state).footage)[0] ?? 'ft1'
  const t0 = toMinutes(g.state.time)
  const week = (n: number) => ({ day: 1 + n, hour: 8, minute: 0 })
  return [
    ['readMedia', (s) => readMedia(s)], ['mediaView', (s) => mediaView(k, s)], ['materialsOf', (s) => materialsOf(k, s)], ['sellBlock', (s) => sellBlock(k, s, ft)], ['dealTargets', (s) => dealTargets(k, s, ft)],
    ['readChannel', (s) => readChannel(s)], ['channelView', (s) => channelView(k, s)], ['gearView', (s) => gearView(k, s)], ['library', (s) => library(k, s)], ['showOptions', (s) => showOptions(k, s)],
    ['airBlock', (s) => airBlock(k, s, { show: 'talk' })], ['channelWeekly', (s) => channelWeekly(k, s, week(0), week(7))],
    ['readLive', (s) => readLive(s)], ['liveView', (s) => liveView(k, s)],
    ['readSocial', (s) => readSocial(s)], ['socialView', (s) => socialView(k, s)], ['feedView', (s) => feedView(k, s)], ['postSources', (s) => postSources(k, s)], ['postBlock', (s) => postBlock(k, s, ft)], ['socialWeekly', (s) => socialWeekly(k, s, week(0), week(7))],
    ['readWar', (s) => readWar(s)], ['opinionView', (s) => opinionView(k, s)],
    ['readIdol', (s) => readIdol(s)], ['idolView', (s) => idolView(k, s)], ['idolViewPc', (s) => idolView(k, s, 'pc')], ['guardBlocks', (s) => guardBlocks(k, s, 'pc', 'tip')], ['singBlocks', (s) => singBlocks(k, s)], ['idolWeekly', (s) => idolWeekly(k, s, week(0), week(7))],
    ['readAway', (s) => readAway(s)], ['awayView', (s) => awayView(k, s)], ['awayOptions', (s) => awayOptions(k, s, HAND.amy)], ['assignBlocks', (s) => assignBlocks(k, s, HAND.amy, 'stakeout')],
    ['readHome', (s) => readHome(s)], ['homeView', (s) => homeView(k, s)], ['listings', (s) => listings(k, s)], ['roomsView', (s) => roomsView(k, s)], ['stashView', (s) => stashView(k, s)],
    ['comfortView', (s) => comfortView(k, s)], ['peopleView', (s) => peopleView(k, s)], ['weekIncome', (s) => weekIncome(k, s)], ['boardView', (s) => boardView(k, s)],
    ['stat:studio_slots', (s) => (k.stats.hasStat('studio_slots') ? k.stats.stat(s, 'pc', 'studio_slots') : 0)], ['stat:rec_grade', (s) => (k.stats.hasStat('rec_grade') ? k.stats.stat(s, 'pc', 'rec_grade') : 0)],
    ['stat:max_hp', (s) => k.stats.stat(s, 'pc', 'max_hp')], ['stat:load_cap', (s) => k.stats.stat(s, 'pc', 'load_cap')],
    ['passives', (s) => k.passives.of(s, 'pc')], ['activities', (s) => k.activity.active(s)], ['block:live', (s) => k.activity.blockOf(s, 'commit:live.start')], ['block:rest', (s) => k.activity.blockOf(s, 'commit:rest.sleep')],
    ['clock', () => t0],
  ]
}

function sweep(label: string, game: Game): { calls: number; crashes: Map<string, string>; nans: string[] } {
  const base = game.state
  const readers = readersOf(game)
  for (const [name, fn] of readers) {
    try { fn(base) } catch (e) { if ((e as Error).name !== 'ActionBlocked') throw new Error(`${label}：原樣的狀態 ${name} 就丟例外：${(e as Error).message}`) }
  }
  const variants: Array<{ label: string; apply: (s: GameState) => void }> = []
  for (const key of KEYS) {
    for (const b of BAD) variants.push({ label: `ext.${key}←${JSON.stringify(b)}`, apply: (s) => { s.ext[key] = structuredClone(b) } })
    const orig = base.ext[key]
    if (orig && typeof orig === 'object' && !Array.isArray(orig)) {
      for (const sub of Object.keys(orig as Record<string, unknown>)) {
        for (const b of BAD) variants.push({ label: `ext.${key}.${sub}←${JSON.stringify(b)}`, apply: (s) => { (s.ext[key] as Record<string, unknown>)[sub] = structuredClone(b) } })
        variants.push({ label: `ext.${key}.${sub}←(刪掉)`, apply: (s) => { delete (s.ext[key] as Record<string, unknown>)[sub] } })
        // 再往下一層：每個子鍵是物件的，下一層的鍵也各壞一次（只取前三個鍵：量太大）
        const inner = (orig as Record<string, unknown>)[sub]
        if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
          for (const sub2 of Object.keys(inner as Record<string, unknown>).slice(0, 3)) {
            const one = (n: unknown) => structuredClone(n)
            const v = (o: Record<string, unknown>) => (o[sub] as Record<string, unknown>)
            for (const b of [null, 'x', -1, Number.NaN, [], {}]) variants.push({ label: `ext.${key}.${sub}.${sub2}←${JSON.stringify(b)}`, apply: (s) => { v(s.ext[key] as Record<string, unknown>)[sub2] = one(b) } })
            const deepInner = (inner as Record<string, unknown>)[sub2]
            if (deepInner && typeof deepInner === 'object' && !Array.isArray(deepInner)) {
              for (const sub3 of Object.keys(deepInner as Record<string, unknown>).slice(0, 4)) {
                for (const b of [null, 'x', -1, Number.NaN, {}]) variants.push({ label: `ext.${key}.${sub}.${sub2}.${sub3}←${JSON.stringify(b)}`, apply: (s) => { ((v(s.ext[key] as Record<string, unknown>))[sub2] as Record<string, unknown>)[sub3] = one(b) } })
              }
            }
          }
        }
      }
    }
  }
  const crashes = new Map<string, string>()
  const nans: string[] = []
  let calls = 0
  for (const v of variants) {
    const s = structuredClone(base)
    try { v.apply(s) } catch { continue }
    for (const [name, fn] of readers) {
      try {
        const out = fn(s)
        calls++
        if (typeof out === 'number' && !Number.isFinite(out)) nans.push(`${name} | ${v.label} = ${out}`)
      } catch (e) {
        if ((e as Error).name === 'ActionBlocked') continue
        crashes.set(`${name} | ${v.label}`, (e as Error).message.slice(0, 80))
      }
    }
  }
  return { calls, crashes, nans }
}

describe('白箱 M5 狀態的讀取：ext 被弄壞時不丟例外（invariants 第 6 條）', () => {
  it('素材庫＋頻道＋社交＋偶像：media、channel、social、idol 的每個鍵 × 壞值，讀取、畫面、擋下原因、每週草稿都不丟例外、不算出 NaN', () => {
    const { game } = MEDIA_SETUPS.library()
    const r = sweep('library', game)
    expect(r.calls).toBeGreaterThan(5000)
    expect([...r.crashes.entries()].slice(0, 30), `丟例外的（共 ${r.crashes.size}）`).toEqual([])
    expect(r.nans.slice(0, 30)).toEqual([])
  })

  it('直播中（時段直播）：live 的 session 與它每一層的鍵 × 壞值', () => {
    const t = MEDIA_SETUPS.library()
    standAt(t.game, 'tw_tower', 'F1')
    t.game.commit(slotStart(t.game.k, t.game.state, { kind: 'chat', hours: 2 }))
    expect(readLive(t.game.state).session).not.toBeNull()
    const r = sweep('live', t.game)
    expect(r.calls).toBeGreaterThan(5000)
    expect([...r.crashes.entries()].slice(0, 30), `丟例外的（共 ${r.crashes.size}）`).toEqual([])
    expect(r.nans.slice(0, 30)).toEqual([])
  })

  it('輿論戰打到一半：opinion 的 war 與它每一層的鍵 × 壞值', () => {
    const t = OPINION_SETUPS.basic()
    t.game.launch('opinion', opinionSetupOf(t.game, false), { by: 'shell' })
    expect(readWar(t.game.state)).not.toBeNull()
    const r = sweep('opinion', t.game)
    expect(r.calls).toBeGreaterThan(3000)
    expect([...r.crashes.entries()].filter(([key]) => !KNOWN(key)).slice(0, 30), `丟例外的（共 ${r.crashes.size}）`).toEqual([])
    expect(r.nans.slice(0, 30)).toEqual([])
  })

  it('家（二級、六件家具、一位住戶）與店面（三級酒吧）：home 的每個鍵 × 壞值', () => {
    for (const make of [() => HOME_SETUPS.furnished(), () => HOME_SETUPS.shop()]) {
      const { game } = make()
      expect(Object.keys(readHome(game.state).bases).length).toBeGreaterThan(0)
      const r = sweep('home', game)
      expect(r.calls).toBeGreaterThan(3000)
      expect([...r.crashes.entries()].slice(0, 30), `丟例外的（共 ${r.crashes.size}）`).toEqual([])
      expect(r.nans.slice(0, 30)).toEqual([])
    }
  })

  it('派工（兩個人在外面）：away 的 out 與每一列 × 壞值', () => {
    const { game } = AWAY_SETUPS.out()
    expect(Object.keys(readAway(game.state).out).length).toBe(2)
    const r = sweep('away', game)
    expect(r.calls).toBeGreaterThan(3000)
    expect([...r.crashes.entries()].slice(0, 30), `丟例外的（共 ${r.crashes.size}）`).toEqual([])
    expect(r.nans.slice(0, 30)).toEqual([])
  })
})
