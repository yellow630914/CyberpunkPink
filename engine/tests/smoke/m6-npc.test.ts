// 冒煙 M6・人（dev/work/M6-smoke.md 第 2 點 m6-npc）：固定種子、AI 關閉。
//   quest_demo 的何伯：認識 → relation_tag（內建來源直接記；AI 來源只進待確認）→ lover 條件 → npc_desc（追加一筆）；存讀之後還在。
//   NPC 日子的三個數字（npcLifeEvery、npcLifeCatchup、npcLifeIntimate）改了之後的擲：dress_shift 的喬在名冊上、親密度 50；世界多一列每次必中的近況（一列標 intimate）。
//   body_step：主角的胸圍往上一級，條件 look_body 跟著變；到頂整筆跳過。

import { describe, expect, it } from 'vitest'
import type { Report } from '../../src'
import { effectCtx } from '../../src'
import { bodyOf } from '../../src/features/creation'
import { descState, isLover, lifeSettings, meetNpc, newsOf, relPending, relTagOf, setLifeSettings } from '../../src/features/npcs'
import { muster } from '../../src/features/roster'
import type { Game } from '../../src/shell/game'
import { M6_ACTION_PREFIXES, M6_HEBO, M6_PILOTS, M6_SETUPS, applyEffects, m6World, observed, passTime, prefixProblems, roundTrip } from '../../src/testkit'

const lifeReports = (g: Game): Report[] => g.state.reports.filter((r) => r.action === 'npc.life')
const DAY = 1440

describe('冒煙 M6：何伯（relation_tag、lover、npc_desc）', () => {
  it('認識之後：標籤記下、戀人條件成立、描述多一筆；AI 來源的標籤只進待確認；存讀之後都還在', async () => {
    const { game: g } = M6_SETUPS.quest_demo()
    const { violations } = await observed(g, () => {
      // 還不認識：標籤落空（整筆跳過、記一行）
      expect(applyEffects(g, [{ kind: 'relation_tag', npc: M6_HEBO, tag: 'friend' }]).errors).toEqual([])
      expect(relTagOf(g.state, M6_HEBO)).toBeNull()
      g.commit(meetNpc(g.k, g.state, M6_HEBO))
      expect(applyEffects(g, [{ kind: 'relation_tag', npc: M6_HEBO, tag: 'friend' }]).errors).toEqual([])
      expect(relTagOf(g.state, M6_HEBO)).toBe('friend')
      expect(isLover(g.k, g.state, M6_HEBO)).toBe(false)
      expect(g.k.conditions.test({ kind: 'lover', npc: M6_HEBO }, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })).toBe(false)
      applyEffects(g, [{ kind: 'relation_tag', npc: M6_HEBO, tag: 'lover' }])
      expect(isLover(g.k, g.state, M6_HEBO)).toBe(true)
      expect(g.k.conditions.test({ kind: 'lover' }, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })).toBe(true)
      // AI 來源（不是 builtin）：只進待確認，標籤不動
      const ai = g.k.effects.resolve([{ kind: 'relation_tag', npc: M6_HEBO, tag: 'rival' }] as never, effectCtx(g.k, g.state, { source: 'ai', actor: 'pc' }))
      expect(ai.errors).toEqual([])
      expect(ai.changes.map((c) => c.op)).toEqual(['npcs.rel_pending'])
      expect(applyEffects(g, [{ kind: 'npc_desc', npc: M6_HEBO, field: 'outfit', op: 'append', text: '脖子上圍著一條紅圍巾。' }]).errors).toEqual([])
      expect(descState(g.state, M6_HEBO).outfit?.add).toEqual(['脖子上圍著一條紅圍巾。'])
      // 不是固定 NPC：描述整筆落空
      applyEffects(g, [{ kind: 'npc_desc', npc: M6_PILOTS.joe, field: 'outfit', op: 'append', text: '不該記下。' }])
      expect(descState(g.state, M6_PILOTS.joe)).toEqual({})
    })
    expect(violations).toEqual([])
    expect(relPending(g.state)).toEqual([])
    roundTrip(g, '關係與描述')
    expect(relTagOf(g.state, M6_HEBO)).toBe('lover')
    expect(descState(g.state, M6_HEBO).outfit?.add).toHaveLength(1)
    expect(prefixProblems(g, M6_ACTION_PREFIXES)).toEqual([])
  })
})

describe('冒煙 M6：NPC 日子的三個數字', () => {
  /** dress_shift 的一局，世界多兩列每次必中的近況（喬）：一般的一列、標 intimate 的一列。 */
  const make = () => {
    const world = m6World()
    world.content.npc_life = [
      { id: 'nl_tw6_tea', who: [M6_PILOTS.joe], p: 1, result: { news: '喬在巷口喝了杯茶。' } },
      { id: 'nl_tw6_date', who: [M6_PILOTS.joe], p: 1, intimate: true, result: { news: '喬和別人去看了場電影。' } },
    ] as never
    return M6_SETUPS.dress_shift({ world }).game
  }
  /** 這幾份報告裡 npc.life 的拍子有幾拍是這一句（近況最多留 6 則，所以數報告的拍子，不數近況）。 */
  const rolled = (reps: Report[], text: string): number => reps.filter((r) => r.action === 'npc.life').flatMap((r) => r.timeline).filter((b) => b.text === text).length
  const TEA = '喬在巷口喝了杯茶。'
  const DATE = '喬和別人去看了場電影。'

  it('預設每 3 天一次；改成每天一次、專情的門檻、關掉（0）、補擲上限，擲的次數跟著變；存讀之後設定還在', () => {
    const g = make()
    // 喬留在家：在隊伍裡的人不擲 intimate 的列（fix-long T5）
    g.commit(muster(g.k, g.state, { party: [] }))
    expect(lifeSettings(g.state, g.k)).toMatchObject({ npcLifeEvery: 3, npcLifeCatchup: 10, npcLifeIntimate: 60 })
    // 每 3 天：三天過去擲一次（兩列都中：親密度 50 還沒到專情的門檻 60）
    let reps = passTime(g, 3 * DAY)
    expect([rolled(reps, TEA), rolled(reps, DATE)]).toEqual([1, 1])
    // 每天一次：兩天過去擲兩次（一次提交補擲）
    g.commit(setLifeSettings(g.k, g.state, { npcLifeEvery: 1 }))
    reps = passTime(g, 2 * DAY)
    expect([rolled(reps, TEA), rolled(reps, DATE)]).toEqual([2, 2])
    // 專情的門檻降到 40：親密度 50 的喬，標 intimate 的那一列不擲
    g.commit(setLifeSettings(g.k, g.state, { npcLifeIntimate: 40 }))
    reps = passTime(g, 1 * DAY)
    expect([rolled(reps, TEA), rolled(reps, DATE)]).toEqual([1, 0])
    // 關掉（0）：整個停住、不補擲
    g.commit(setLifeSettings(g.k, g.state, { npcLifeEvery: 0 }))
    reps = passTime(g, 2 * DAY)
    expect(lifeReports(g).filter((r) => reps.includes(r))).toEqual([])
    roundTrip(g, '日子的設定')
    expect(lifeSettings(g.state, g.k)).toMatchObject({ npcLifeEvery: 0, npcLifeIntimate: 40 })
    // 補擲上限 1：每天一次、一口氣過 4 天只補最近的 1 次
    g.commit(setLifeSettings(g.k, g.state, { npcLifeEvery: 1, npcLifeCatchup: 1 }))
    reps = passTime(g, 4 * DAY)
    expect(rolled(reps, TEA)).toBe(1)
    expect(newsOf(g.state, M6_PILOTS.joe).length).toBeLessThanOrEqual(6)
  })
})

describe('冒煙 M6：body_step', () => {
  it('主角的胸圍往上一級、條件 look_body 跟著變；存讀之後還在', () => {
    const { game: g } = M6_SETUPS.quest_demo()
    const before = bodyOf(g.state, 'pc').bust_size
    expect(applyEffects(g, [{ kind: 'body_step', field: 'bust_size', dir: 1, text: '胸口緊了一點。' }]).errors).toEqual([])
    const after = bodyOf(g.state, 'pc').bust_size
    expect(after).not.toBe(before)
    expect(g.k.conditions.test({ kind: 'look_body', field: 'bust_size', eq: after } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules, actor: 'pc' } as never)).toBe(true)
    roundTrip(g, '身體')
    expect(bodyOf(g.state, 'pc').bust_size).toBe(after)
    // AI 給的 body_step 整批驗證不過（ai: false）
    expect(g.k.effects.validate([{ kind: 'body_step', field: 'bust_size', dir: 1 }] as never, effectCtx(g.k, g.state, { source: 'ai', actor: 'pc' })).length).toBeGreaterThan(0)
  })
})
