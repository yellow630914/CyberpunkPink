// 冒煙 M6・拿掉一個功能（dev/work/M6-smoke.md 第 2 點「拿掉一個功能照樣跑」；dev/adr/0021「後果」）：
//   七個新功能（mech、quest、later、wreck、deep、colony、evergleam）加上要地（sites，M6 改大的）各拿掉一次建 kernel，
//   跑 M6 以前的主幹（走路、戰鬥、過一個週一、存檔讀檔）沒有丟錯；其餘 M6 功能的畫面資料只准回傳或丟 ActionBlocked。
//   另外：M6 的九個情境都建得起來，沒有被濾掉的內容。

import { describe, expect, it, vi } from 'vitest'
import { colonyView } from '../../src/features/colony'
import { deepView } from '../../src/features/deep'
import { evergleamView } from '../../src/features/evergleam'
import { pendingLater } from '../../src/features/later'
import { garageView, ownView } from '../../src/features/mech'
import { boardPosts, questLog, questMarkers } from '../../src/features/quest'
import { siteEntries, siteView } from '../../src/features/sites'
import { reefView, wreckView } from '../../src/features/wreck'
import type { Game } from '../../src/shell/game'
import { BODY_BLOCKS, M6_ACTION_PREFIXES, M6_BLOCKS, M6_DISTRICT, M6_PC, M6_SETUP_NAMES, M6_SETUPS, makeBodyGame, m6World, passUntil, playOut, prefixProblems, roundTrip, standAt } from '../../src/testkit'

vi.setConfig({ testTimeout: 60_000 })

const NEW = ['mech', 'quest', 'later', 'wreck', 'deep', 'colony', 'evergleam', 'sites'] as const

/** M6 以前的主幹（和 m5-world 一樣）：站到診所街、打一場戰鬥、回塔下、過一個週一、存檔讀檔。 */
async function trunk(g: Game): Promise<void> {
  standAt(g, BODY_BLOCKS.clinics, 'E1')
  g.startBattle({ mode: 'meat', grade: 1, cover: 'medium', allies: [{ from: 'actor', id: 'pc' }], foes: [{ from: 'enemy', id: 'en_tw_mook' }], origin: { escapable: true, place: '診所街的後巷' } })
  expect(playOut(g).outcome).toBe('win')
  await g.finishBattle()
  standAt(g, 'tw_tower', 'E1')
  passUntil(g, { day: 7, hour: 8 })
  roundTrip(g, '拿掉一個功能之後的存讀')
  expect(prefixProblems(g, M6_ACTION_PREFIXES)).toEqual([])
}

describe('M6：九個情境', () => {
  it.each(M6_SETUP_NAMES)('%s 建得起來、內容沒有被濾掉', (name) => {
    const t = M6_SETUPS[name]()
    expect(t.dropped).toEqual([])
    expect(t.droppedEntries).toEqual([])
  })
})

describe('M6：新功能各拿掉一次', () => {
  it.each(NEW)('拿掉 %s：建得起來、M6 以前的主幹照常跑', async (id) => {
    const t = makeBodyGame({ without: [id], world: m6World(), pc: M6_PC })
    expect(t.game.k.features).not.toContain(id)
    await trunk(t.game)
  })

  it('沒有拿掉任何功能時，M6 的內容都載得進來、主幹照常跑', async () => {
    const t = makeBodyGame({ world: m6World(), pc: M6_PC })
    expect(t.dropped).toEqual([])
    expect(t.droppedEntries).toEqual([])
    await trunk(t.game)
  })

  it.each(NEW)('拿掉 %s：其餘 M6 功能的畫面資料只准回傳或丟 ActionBlocked', (id) => {
    const { game: g } = makeBodyGame({ without: [id], world: m6World(), pc: M6_PC, at: { block: M6_BLOCKS.lane, marker: 'F1' } })
    const k = g.k
    const s = g.state
    const place = { district: M6_DISTRICT, block: M6_BLOCKS.lane, facility: 'F1' }
    const calls: Array<[string, () => unknown]> = [
      ['ownView', () => ownView(k, s)], ['garageView', () => garageView(k, s, 'm1')],
      ['questLog', () => questLog(k, s)], ['questMarkers', () => questMarkers(k, s, place as never)], ['boardPosts', () => boardPosts(k, s, place as never)],
      ['pendingLater', () => pendingLater(s)],
      ['reefView', () => reefView(k, s)], ['wreckView', () => wreckView(k, s)], ['deepView', () => deepView(k, s)], ['colonyView', () => colonyView(k, s)], ['evergleamView', () => evergleamView(k, s)],
      ['siteView', () => siteView(k, s)], ['siteEntries', () => siteEntries(k, s)],
    ]
    const crashes: string[] = []
    for (const [name, fn] of calls) {
      try { fn() } catch (e) { if ((e as Error).name !== 'ActionBlocked') crashes.push(`${name}：${(e as Error).name}：${(e as Error).message.slice(0, 100)}`) }
    }
    expect(crashes).toEqual([])
  })
})
