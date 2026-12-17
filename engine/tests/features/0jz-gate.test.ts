// 工單 0jz-A：冠冕中央站的掃橋閘門卡住（測試 session 回報，真玩家路徑 b1ae5bcd），用正式包（engine/packs/base/pack.json）。
// 規格：LIFE 2.1 節（掃橋）、3.1 節（違禁：義體鎖定）；EQUIPMENT 6.3、6.4 節；DISTRICTS 1.2.1 節「搭車」（進站掃橋 → 月台等車）；dev/work/M4-security-m4.md。
// 回報：身上有違禁義體「不留痕」，在冠冕中央站搭紅線，閘門（強度 2：線不掃，冠冕區的 mods.scan 是 2）選「照常過（義體鎖 24 小時）」
//   → 義體被鎖、沒有上車、車資沒扣；再按搭車又是同一個閘門，永遠出不了冠冕區。
// 根因：security 把「違禁的義體」當成和被沒收的東西一樣「這次沒過」。東西被沒收就沒了，下一次掃得過；義體拿不走，只是被鎖，
//   下一次一樣掃到、一樣沒過，每一次都卡在同一個閘門。
// 修法：違禁的義體被鎖住就是付了代價，照常過（假身分那條路也一樣）；違禁的東西被沒收照舊這一次過不了（使用者 2026-12-10，0ee）。
// 不變式 3709：掃橋讀到違禁的義體、選照常過：那一件鎖 24 小時、這一次照樣過（passed: true，how 是 proceed／fake）；
//   搭車的閘門過了就上車、扣起跳的車資，坐得到目的地；再搭一次一樣過得去；選掉頭不上車、不扣錢、不鎖。

import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { clone, effectCtx } from '../../src'
import type { Change, Game, Report } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { LOCK_OFF, cyberOf } from '../../src/features/cyberware'
import { chooseOption, eventView } from '../../src/features/director'
import { advance, alight, board, transitOf, wait } from '../../src/features/transit'
import type { LineEntry } from '../../src/features/transit'
import { fightOut, makeGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 120_000 })

type Rec = Record<string, unknown>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const RED = 'tl_metro_red'
const CROWN = { district: 'crown', block: 'b_crown_plaza', facility: 'F10' }
const NO_TRACE = 'cyb_no_trace'

/** 正式包、第 3 天早上 10 點、站在冠冕中央站（紅線）、帳戶 1000；腦部裝著違禁的甲板「不留痕」。 */
function fresh(): Game {
  const g = makeGame({
    features: allFeatures(),
    content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never,
    patch: { time: { day: 3, hour: 10, minute: 0 }, location: { ...CROWN, scene: '冠冕中央站' } as never, money: { cred: 1000, cash: 500 } },
  }).game
  const res = g.k.effects.resolve([{ kind: 'cyber_install', blueprint: NO_TRACE }], effectCtx(g.k, g.state, { source: 'builtin' }))
  expect(res.errors).toEqual([])
  sys(g, res.changes)
  expect(noTrace(g)).toBeDefined()
  return g
}

/** 測試設定用的系統報告。 */
const sys = (g: Game, changes: Change[]): Report[] => g.commit({ kind: 'event', action: 'event.test', location: clone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary: '（測試設定）' } })
const noTrace = (g: Game) => cyberOf(g.state, 'pc').find((p) => p.bp === NO_TRACE)
const nowMin = (g: Game): number => (g.state.time.day - 1) * 1440 + g.state.time.hour * 60 + g.state.time.minute
const trip = (g: Game) => transitOf(g.state).trip
const optionIds = (g: Game): string[] => eventView(g.k, g.state)!.options.filter((o) => !o.locked).map((o) => o.id)

/** 在冠冕中央站上紅線往蜂巢天井：回傳閘門事件開著時的報告。 */
const boardRed = (g: Game, dest = 'hive_atrium'): Report[] => g.commit(board(g.k, g.state, { line: RED, dest, pay: 'cred' }))

/** 眼前有戰鬥就打完、有事件就選第一個選得了的選項，直到什麼都沒有。 */
async function settle(g: Game): Promise<void> {
  for (let i = 0; i < 30; i++) {
    if (g.battle) { await fightOut(g); continue }
    const ev = eventView(g.k, g.state)
    if (!ev) return
    const o = ev.options.find((x) => !x.locked)
    if (!o) throw new Error(`事件 ${ev.event} 沒有選得了的選項`)
    g.commit(chooseOption(g.k, g.state, o.id))
  }
  throw new Error('眼前的事一直走不完')
}

/** 等車、一站一站坐到 dest、下車（路上的事件照第一個選項走完）。 */
async function rideTo(g: Game, dest: string): Promise<void> {
  g.commit(wait(g.k, g.state))
  await settle(g)
  for (let i = 0; i < 10 && trip(g); i++) {
    const t = trip(g)!
    const line = g.k.content.get<LineEntry>('transit_line', t.line)!
    if (line.stops[t.at]!.id === dest) break
    g.commit(advance(g.k, g.state))
    await settle(g)
  }
  expect(trip(g), '路上被事件帶離了車廂').toBeTruthy()
  g.commit(alight(g.k, g.state))
  await settle(g)
}

describe('0jz-A：冠冕中央站的掃橋閘門（正式包，身上有違禁義體「不留痕」）', () => {
  it('閘門是強度 2 的掃描，選項是照常過（義體鎖 24 小時）與掉頭', () => {
    const g = fresh()
    const out = boardRed(g)
    expect(out.map((r) => r.action)).toContain('transit.board')
    const ev = eventView(g.k, g.state)!
    expect(ev).toBeTruthy()
    expect(ev.event).toBe(`scan_${RED}:crown_central`)
    expect(optionIds(g)).toEqual(['proceed', 'turn_back'])
    expect(ev.options[0]!.text).toBe('照常過（義體鎖 24 小時）')
    expect(trip(g)).toBeNull()
    expect(g.state.money.cred).toBe(1000)
  })

  it('選照常過：「不留痕」鎖 24 小時、上車（人在月台）、扣起跳車資 2；接著坐得到蜂巢天井', async () => {
    const g = fresh()
    boardRed(g)
    const t0 = nowMin(g)
    const out = g.commit(chooseOption(g.k, g.state, 'proceed'))
    const text = out.map((r) => r.outcome.summary).join('')
    expect(text).toContain('被鎖住 24 小時')
    expect(text).not.toContain('你沒有上車')
    // 鎖住 24 小時
    const piece = noTrace(g)!
    expect(piece.off?.why).toBe(LOCK_OFF)
    expect(piece.off?.until).toBe(t0 + 24 * 60)
    // 上了車：這一趟開始、人在月台、車資這時才扣
    expect(trip(g)).toMatchObject({ line: RED, from: 'crown_central', dest: 'hive_atrium', pay: 'cred', phase: 'platform', paid: 2 })
    expect(g.state.money.cred).toBe(998)
    expect(eventView(g.k, g.state)).toBeNull()
    // 照常坐到目的地
    await rideTo(g, 'hive_atrium')
    expect(trip(g)).toBeNull()
    expect(g.state.location.block).toBe('b_hive_atrium')
  })

  it('再搭一次不會卡住：坐回冠冕中央、再上紅線，閘門照樣掃到、照常過就上車（鎖重新算 24 小時）', async () => {
    const g = fresh()
    boardRed(g)
    g.commit(chooseOption(g.k, g.state, 'proceed'))
    await rideTo(g, 'hive_atrium')
    // 蜂巢天井進站不掃（線不掃、蜂巢沒有區域的掃描）：直接上車，坐回冠冕中央
    g.commit(board(g.k, g.state, { line: RED, dest: 'crown_central', pay: 'cred' }))
    expect(eventView(g.k, g.state)).toBeNull()
    expect(trip(g)).toBeTruthy()
    await rideTo(g, 'crown_central')
    expect(g.state.location.block).toBe('b_crown_plaza')
    // 第二次在冠冕中央站搭車
    const cred = g.state.money.cred
    boardRed(g)
    expect(optionIds(g)).toEqual(['proceed', 'turn_back'])
    const t1 = nowMin(g)
    g.commit(chooseOption(g.k, g.state, 'proceed'))
    expect(trip(g)).toMatchObject({ line: RED, from: 'crown_central', phase: 'platform' })
    expect(g.state.money.cred).toBe(cred - 2)
    expect(noTrace(g)!.off).toEqual({ why: LOCK_OFF, until: t1 + 24 * 60 })
  })

  it('選掉頭：沒有上車、車資沒扣、義體沒被鎖；之後再搭，一樣可以選照常過上車', () => {
    const g = fresh()
    boardRed(g)
    const out = g.commit(chooseOption(g.k, g.state, 'turn_back'))
    expect(out.map((r) => r.outcome.summary).join('')).toContain('你沒有上車')
    expect(trip(g)).toBeNull()
    expect(g.state.money.cred).toBe(1000)
    expect(noTrace(g)!.off).toBeUndefined()
    expect(g.state.location.block).toBe('b_crown_plaza')
    boardRed(g)
    g.commit(chooseOption(g.k, g.state, 'proceed'))
    expect(trip(g)).toMatchObject({ line: RED, from: 'crown_central', phase: 'platform' })
    expect(g.state.money.cred).toBe(998)
  })
})
