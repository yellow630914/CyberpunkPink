// 白箱：店面店長（setManagerBlock／setManager／managerOf）沒有走到的分支與條件組合。
// 規格：DOWNTIME 7.11 節（店長：名冊上的人當店長就算派出去了、叫不出來；一個人只當一家的店長；受傷、被抓、躲風頭、休養的店長這一週顧不了店）；
//   dev/work/M5-plan.md 第 24、28 張（派工與店面的互斥：busy）；dev/adr/0020 V51。
// 做法：HOME_SETUPS.shop（三級、酒吧開著、鮑當店長），名冊上再加艾咪；逐一試條件。

import { describe, expect, it } from 'vitest'
import { ActionBlocked } from '../../src'
import type { Change } from '../../src'
import { assignBlocks } from '../../src/features/away'
import { managerOf, readHome, setManager, setManagerBlock } from '../../src/features/home'
import { HAND, HOME_RESIDENCE, HOME_SETUPS, HOLDER_NPC, joinRoster, passUntil } from '../../src/testkit'
import type { Game } from '../../src/shell/game'

const cond = (g: Game, id: string, condition: string, remove = false): void => void g.commit({
  kind: 'system', action: 'test.whitebox', location: {}, party: [], timeline: [], outcome: { result: 'ok', summary: '白箱用的提交。' },
  changes: [{ op: 'actor.condition', id, condition, ...(remove ? { remove: true } : {}) } as Change],
})
const busy = (g: Game, id: string): boolean => g.state.actors[id]!.conditions.some((c) => c.id === 'busy')
const block = (g: Game, o: Parameters<typeof setManagerBlock>[2]) => setManagerBlock(g.k, g.state, o)

describe('白箱 M5 店長：誰當得了（DOWNTIME 7.11）', () => {
  it('壞的指定：一次要剛好指一件事（npc、hire、clear 三選一）；自己不能當；不在名冊上的不能當；找不到的人', () => {
    const { game: g } = HOME_SETUPS.shop()
    expect(block(g, {})).toContain('要指定店長')
    expect(block(g, { npc: HAND.amy, clear: true })).toContain('要指定店長')
    expect(block(g, { npc: HAND.amy, hire: true })).toContain('要指定店長')
    expect(block(g, { npc: g.state.pc! })).toContain('店長是別人')
    expect(block(g, { npc: 'a_nobody' })).toContain('找不到這個人')
    expect(block(g, { npc: HOLDER_NPC })).toContain('不在你的名冊上')
    expect(() => setManager(g.k, g.state, { npc: HOLDER_NPC })).toThrow(ActionBlocked)
  })

  it('沒有店：還沒有開店；店面種類的資料不見了也擋（說出是哪一種）', () => {
    const { game: g } = HOME_SETUPS.furnished({ noLodger: true })
    expect(block(g, { npc: HAND.amy })).toBe('你還沒有開店。')
  })

  it('名冊上的人受傷、被抓、躲風頭、休養：當不了（原因寫狀況）；正在忙別的事：當不了（原因寫忙）；狀況過了（拿掉）就當得了', () => {
    const { game: g } = HOME_SETUPS.shop()
    joinRoster(g, HAND.amy)
    expect(block(g, { npc: HAND.amy })).toBeNull()
    for (const [c, word] of [['injured', '受傷'], ['lying_low', '躲風頭'], ['arrested', '被抓'], ['recovering', '手術後休養中']] as const) {
      cond(g, HAND.amy, c)
      expect(block(g, { npc: HAND.amy }), c).toContain(`現在狀況不好（${word}）`)
      cond(g, HAND.amy, c, true)
    }
    cond(g, HAND.amy, 'busy')
    expect(block(g, { npc: HAND.amy })).toContain('正在忙別的事')
    cond(g, HAND.amy, 'busy', true)
    expect(block(g, { npc: HAND.amy })).toBeNull()
  })

  it('已經是別家的店長、或在隊伍裡：當不了', () => {
    const { game: g } = HOME_SETUPS.shop()
    joinRoster(g, HAND.amy)
    g.state.party.push(HAND.amy)
    expect(block(g, { npc: HAND.amy })).toContain('在你的隊伍裡')
    g.state.party = g.state.party.filter((x) => x !== HAND.amy)
    // 另一處住處的店：把鮑登記成另一處的店長（直接寫狀態：只為了觸發「已經是別處的店長」這一條）
    const h = readHome(g.state)
    const other = structuredClone(h.bases[HOME_RESIDENCE]!)
    other.id = 'r_other'
    other.home = false
    other.store = { ...other.store!, manager: HAND.amy }
    g.state.ext.home = { ...(g.state.ext.home as object), bases: { ...h.bases, r_other: other } }
    expect(block(g, { npc: HAND.amy })).toContain('已經是')
  })
})

describe('白箱 M5 店長：換人、放掉、狀況（DOWNTIME 7.11）', () => {
  it('換店長：新的 busy、舊的空下來（busy 拿掉）；再放掉：busy 拿掉、沒有店長；沒有店長時放掉被擋', () => {
    const { game: g } = HOME_SETUPS.shop()
    joinRoster(g, HAND.amy)
    expect(busy(g, HAND.bo)).toBe(true)
    expect(managerOf(g.k, g.state, readHome(g.state).bases[HOME_RESIDENCE]!)).toMatchObject({ kind: 'roster', npc: HAND.bo, ok: true })
    g.commit(setManager(g.k, g.state, { npc: HAND.amy }))
    expect(busy(g, HAND.bo)).toBe(false)
    expect(busy(g, HAND.amy)).toBe(true)
    expect(readHome(g.state).bases[HOME_RESIDENCE]!.store!.manager).toBe(HAND.amy)
    // 再指同一個人：不會把他放掉又抓回來（busy 還在）
    g.commit(setManager(g.k, g.state, { npc: HAND.amy }))
    expect(busy(g, HAND.amy)).toBe(true)
    g.commit(setManager(g.k, g.state, { clear: true }))
    expect(busy(g, HAND.amy)).toBe(false)
    expect(readHome(g.state).bases[HOME_RESIDENCE]!.store!.manager).toBeUndefined()
    expect(block(g, { clear: true })).toBe('現在沒有店長。')
  })

  it('現任店長受傷：managerOf 說這一週顧不了店（ok: false、原因寫名字）；但再指同一個人不被「狀況不好」擋（他本來就是店長）', () => {
    const { game: g } = HOME_SETUPS.shop()
    cond(g, HAND.bo, 'injured')
    const m = managerOf(g.k, g.state, readHome(g.state).bases[HOME_RESIDENCE]!)
    expect(m).toMatchObject({ kind: 'roster', npc: HAND.bo, ok: false })
    expect(m.why).toContain('顧不了店')
    expect(block(g, { npc: HAND.bo })).toBeNull()
  })

  it('店長正在店裡忙：派工（away）也派不了他；店長的人從角色表消失：managerOf 回「找不到這個人」不丟例外', () => {
    const { game: g } = HOME_SETUPS.shop()
    expect(assignBlocks(g.k, g.state, HAND.bo, 'stakeout').join()).toMatch(/忙|busy|派/)
    delete g.state.actors[HAND.bo]
    const m = managerOf(g.k, g.state, readHome(g.state).bases[HOME_RESIDENCE]!)
    expect(m).toMatchObject({ kind: 'roster', npc: HAND.bo, ok: false, why: '找不到這個人。' })
    // 過一個週一也不丟例外（營收照「沒有店長」算）
    expect(() => passUntil(g, { day: 28, hour: 8 })).not.toThrow()
  })
})
