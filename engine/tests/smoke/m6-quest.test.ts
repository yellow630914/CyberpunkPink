// 冒煙 M6・任務線（dev/work/M6-smoke.md 第 2 點 m6-quest；dev/adr/0021 第十二節的示意線「何伯的鑰匙」的引擎版）：固定種子、AI 關閉。
//   話題開頭 → 領鑰匙（story：計數器、旗標、feed 兩小時後）→ 談價錢（check）→ 後門（choice：任務點的 dress，鎖到任務點結束換回）→ 當眾宣布（互斥關掉悄悄交代；later 24 小時）→
//   結局（mech_grant：標準機放在整備坑）。每一步看日誌、牆報、地圖標記三個視圖；隔兩小時貼文出現、隔天何伯的近況一則；
//   讀檔、回退一步、再走一次結果一樣（狀態雜湊）。

import { describe, expect, it } from 'vitest'
import { mechsOf } from '../../src/features/mech'
import { boardPosts, questLog, questMarkers, storyFlag, topicRows, windowView } from '../../src/features/quest'
import type { QuestLogEntry, QuestPlace } from '../../src/features/quest'
import { pendingLater, visiblePosts } from '../../src/features/later'
import { locksOf } from '../../src/features/gear'
import { newsOf } from '../../src/features/npcs'
import type { Game } from '../../src/shell/game'
import { M6_ACTION_PREFIXES, M6_BLOCKS, M6_DISTRICT, M6_HEBO, M6_QUEST, M6_SCARF, M6_SETUPS, doStep6, observed, passTime, prefixProblems, roundTrip, stateHash } from '../../src/testkit'

type Step = [string, Record<string, unknown>]
/** 示意線一路走到結局（M6_STEPS 的步驟；重播固定檔用的同一串）。 */
const WALK: Step[] = [
  ['quest_talk', {}],
  ['quest_open', { node: 'lock', at: 'F2' }], ['quest_act', {}],
  ['quest_open', { node: 'gate', at: 'E1' }], ['quest_act', { option: '從後巷繞' }],
  ['quest_open', { node: 'loud', at: 'F3' }],
  ['quest_open', { node: 'finale', at: 'F3' }],
]

const place = (facility?: string): QuestPlace => ({ district: M6_DISTRICT, block: M6_BLOCKS.lane, ...(facility ? { facility } : {}) }) as QuestPlace
/** 這條線在 place 的標記：任務點的 id（開頭是 start）。 */
const marks = (g: Game, facility?: string): string[] => questMarkers(g.k, g.state, place(facility)).filter((m) => m.quest === M6_QUEST).map((m) => m.node ?? 'start').sort()
const entry = (g: Game): QuestLogEntry | undefined => questLog(g.k, g.state).flatMap((x) => x.quests).find((q) => q.id === M6_QUEST)
const board = (g: Game): string[] => boardPosts(g.k, g.state, place()).map((p) => p.quest)

describe('冒煙 M6：quest_demo（何伯的鑰匙）', () => {
  it('從話題開頭走到結局：每一步的日誌、牆報、地圖標記；計數器與旗標；feed 隔兩小時、later 隔天；dress 鎖到任務點結束；結局給機甲', async () => {
    const { game: g } = M6_SETUPS.quest_demo()
    const { violations } = await observed(g, async () => {
      // 開頭之前：何伯有一個話題；樓長室標開頭；日誌沒有這條線；牆報沒有（這條線不是牆報開頭）
      expect(topicRows(g.k, g.state, M6_HEBO).map((t) => t.id)).toEqual([`quest:${M6_QUEST}`])
      expect(marks(g, 'F1')).toEqual(['start'])
      expect(entry(g)).toBeUndefined()
      expect(board(g)).toEqual([])

      // 話題開頭＋領鑰匙（story 直接結算）：旗標、計數器 truth +1；feed 排在兩小時後
      await doStep6(g, 'quest_talk')
      expect(entry(g)).toMatchObject({ status: 'active' })
      expect(entry(g)!.done.map((n) => n.node)).toEqual(['key'])
      expect(g.state.flags[storyFlag('oth_tw6_key')]).toBeTruthy()
      expect(g.state.counters['story:truth']).toBe(1)
      expect(topicRows(g.k, g.state, M6_HEBO)).toEqual([])
      expect(marks(g, 'F2')).toEqual(['lock'])
      expect(marks(g, 'F1')).toEqual([])
      const now = g.state.time
      expect(visiblePosts(g.k, g.state, 0).filter((p) => p.who === M6_HEBO)).toEqual([])

      // 談價錢（check；強主角只有自然 1 會失敗）
      await doStep6(g, 'quest_open', { node: 'lock', at: 'F2' })
      expect(windowView(g.k, g.state)).toMatchObject({ node: 'lock' })
      await doStep6(g, 'quest_act')
      expect(windowView(g.k, g.state)).toBeNull()
      expect(entry(g)!.done.map((n) => n.node)).toEqual(['key', 'lock'])
      expect(marks(g)).toEqual(['gate'])

      // 後門：開的時候何伯要你圍上紅圍巾（鎖到任務點結束）
      await doStep6(g, 'quest_open', { node: 'gate', at: 'E1' })
      const view = windowView(g.k, g.state)!
      expect(view.options.map((o) => o.label)).toEqual(['硬闖過去', '從後巷繞'])
      expect(locksOf(g.state, 'pc')).toEqual([expect.objectContaining({ put: { neck: M6_SCARF }, by: M6_HEBO, until: [{ k: 'node', quest: M6_QUEST, node: 'gate' }] })])
      await doStep6(g, 'quest_act', { option: '從後巷繞' })
      expect(locksOf(g.state, 'pc')).toEqual([])
      expect(g.state.reports.some((r) => r.action === 'gear.undress')).toBe(true)
      expect(marks(g, 'F3')).toEqual(['loud', 'quiet'])

      // 兩小時到了：何伯的貼文看得到
      expect(g.state.time.day * 1440 + g.state.time.hour * 60).toBeGreaterThanOrEqual(now.day * 1440 + now.hour * 60)
      passTime(g, 120)
      expect(visiblePosts(g.k, g.state, 0).map((p) => p.text)).toContain('樓長把一串舊鑰匙交給了新來的住戶。')

      // 當眾宣布：互斥關掉悄悄交代；計數器 wall +1、hizakura −1；later 排在 24 小時後
      await doStep6(g, 'quest_open', { node: 'loud', at: 'F3' })
      expect(entry(g)!.missed.map((n) => n.node)).toEqual(['quiet'])
      expect(g.state.counters['story:wall']).toBe(1)
      expect(pendingLater(g.state)).toHaveLength(1)
      expect(marks(g, 'F3')).toEqual(['finale'])

      // 結局：完成、結局 good；mech_grant 的標準機放在整備坑
      await doStep6(g, 'quest_open', { node: 'finale', at: 'F3' })
      expect(entry(g)).toMatchObject({ status: 'done', ending: { id: 'good' } })
      expect(marks(g, 'F3')).toEqual([])
      expect(mechsOf(g.state)).toEqual([expect.objectContaining({ frame: 'mf_tw6_std_1', pilot: 'pc', where: 'yard' })])

      // 隔天：later 生效，何伯多一則近況
      passTime(g, 26 * 60)
      expect(pendingLater(g.state)).toEqual([])
      expect(newsOf(g.state, M6_HEBO).map((n) => n.text)).toContain('何伯把後門的事講給整棟樓聽。')
    })
    expect(violations).toEqual([])
    expect(board(g)).toEqual([])
    roundTrip(g, '示意線走完')
    expect(prefixProblems(g, M6_ACTION_PREFIXES)).toEqual([])
  })

  it('讀檔、回退一步、再走一次：結果一樣（狀態雜湊）', async () => {
    const { game: g } = M6_SETUPS.quest_demo()
    const save = g.save()
    for (const [name, args] of WALK) await doStep6(g, name, args)
    const once = stateHash(g.state)

    // 讀回開頭的存檔再走一次
    expect(g.load(save)).toBeNull()
    for (const [name, args] of WALK) await doStep6(g, name, args)
    expect(stateHash(g.state)).toBe(once)

    // 回退一步（結局那一點；站上晾衣場那一步不回退）再做一次
    expect(g.undoSteps(1)).toBe(true)
    expect(entry(g)!.status).toBe('active')
    expect(mechsOf(g.state)).toEqual([])
    await doStep6(g, 'quest_open', { node: 'finale' })
    expect(stateHash(g.state)).toBe(once)

    // 後門開著時回退：圍巾的鎖跟著回去
    expect(g.load(save)).toBeNull()
    for (const [name, args] of WALK.slice(0, 4)) await doStep6(g, name, args)
    expect(locksOf(g.state, 'pc')).toHaveLength(1)
    expect(g.undoSteps(1)).toBe(true)
    expect(locksOf(g.state, 'pc')).toEqual([])
    expect(windowView(g.k, g.state)).toBeNull()
    await doStep6(g, 'quest_open', { node: 'gate' })
    for (const [name, args] of WALK.slice(4)) await doStep6(g, name, args)
    expect(stateHash(g.state)).toBe(once)
  })
})
