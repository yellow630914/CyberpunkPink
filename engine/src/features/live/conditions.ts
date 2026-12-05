// L6 功能 live 的條件與衍生數值。
//   條件 live_on { mode?: 'activity' | 'slot', viewers_min?: number, tier_min?: 'hot' | 'boom' }  現在正在直播（V58：義體「聚光」的「被注視時」、場景「有人在看」、副本不能走潛行都問它）
//     它會被寫進被動效果的 if：test 只讀自己的狀態與量表（subs、這一場的熱度），不呼叫任何衍生數值（不然問被動效果時會繞圈；M4-core-passive 的守法）
//   掛點 audience：直播中，主角與隊上的人有人在看（冷清 0、熱 1、爆 2；核心的條件 watched 與檢定標籤 watched、audience:<n> 讀；M7-tuning-engine）
//   衍生數值 live_goal_extra（開播時多抽幾個目標，玩家挑掉同樣多個）、live_record_quality（直播留下的紀錄品質加成）：只定義、預設 0，abilities 的技能加 provider

import type { Condition, Kernel } from '../../core'
import { isSafeInt, meterOf } from '../../core'
import { GOAL_EXTRA_STAT, MODES, OWNER, RECORD_QUALITY_STAT, liveRules, liveSession, viewersFrom, viewsMultOf } from './model'

/** 觀看數的級距（MEDIA 1.2 的三段：冷清、熱、爆）：條件用 hot 與 boom 兩個字，boom 對到狀態裡的 blast。 */
const TIER_MIN = ['hot', 'boom'] as const
const TIER_NAME = { hot: '熱', boom: '爆' } as const

interface LiveOnCond extends Condition { mode?: 'activity' | 'slot'; viewers_min?: number; tier_min?: 'hot' | 'boom' }

export function installConditions(k: Kernel): void {
  k.conditions.register<LiveOnCond>({
    kind: 'live_on', owner: OWNER,
    validate(raw) {
      const p = Object.keys(raw).filter((f) => f !== 'kind' && f !== 'mode' && f !== 'viewers_min' && f !== 'tier_min').map((f) => `不認得的欄位 ${f}`)
      if (raw.mode !== undefined && !(MODES as readonly unknown[]).includes(raw.mode)) p.push('mode 要是 activity 或 slot')
      if (raw.viewers_min !== undefined && !(isSafeInt(raw.viewers_min) && raw.viewers_min >= 0)) p.push('viewers_min 要是 0 以上的整數')
      if (raw.tier_min !== undefined && !(TIER_MIN as readonly unknown[]).includes(raw.tier_min)) p.push('tier_min 要是 hot 或 boom（觀看數的級距至少是熱或爆）')
      return p
    },
    test(c, ctx) {
      const s = liveSession(ctx.state)
      if (!s) return false
      if (c.mode !== undefined && s.mode !== c.mode) return false
      if (c.viewers_min === undefined && c.tier_min === undefined) return true
      const v = viewersFrom(liveRules(k), meterOf(k, ctx.state, 'subs'), s.heat, viewsMultOf(s))
      if (c.viewers_min !== undefined && v.viewers < c.viewers_min) return false
      if (c.tier_min === 'hot' && v.tier === 'cold') return false
      if (c.tier_min === 'boom' && v.tier !== 'blast') return false
      return true
    },
    describe: (c) => `要正在直播${c.mode === 'activity' ? '（掛在活動上的）' : c.mode === 'slot' ? '（時段直播）' : ''}${c.viewers_min !== undefined ? `，而且觀看數至少 ${c.viewers_min}` : ''}${c.tier_min !== undefined ? `，而且觀看數的級距至少是「${TIER_NAME[c.tier_min]}」` : ''}`,
  })
}

/** 直播的觀眾級距（掛點 audience 的回答）：冷清 0、熱 1、爆 2。 */
export const AUDIENCE_TIER = { cold: 0, hot: 1, blast: 2 } as const

/**
 * 回答掛點 audience（M7-tuning-engine E1、E2；dev/adr/0059 第一節）：直播中，主角與隊上的人被看著，級距照觀看數（冷清 0、熱 1、爆 2）。
 * 只讀自己的狀態與 subs 量表（條件 watched 會被寫進被動效果的 if，和 live_on 同一條守法）。
 */
export function installAudience(k: Kernel): void {
  k.hooks.on('audience', OWNER, ({ state, actor }) => {
    const s = liveSession(state)
    if (!s || (actor !== state.pc && !state.party.includes(actor))) return
    const v = viewersFrom(liveRules(k), meterOf(k, state, 'subs'), s.heat, viewsMultOf(s))
    return { tier: AUDIENCE_TIER[v.tier], by: OWNER }
  })
}

export function defineStats(k: Kernel): void {
  k.stats.defineStat({ id: GOAL_EXTRA_STAT, owner: OWNER, name: '多抽的直播目標', base: () => 0, min: 0, max: 3 })
  k.stats.defineStat({ id: RECORD_QUALITY_STAT, owner: OWNER, name: '直播紀錄的品質加成', base: () => 0, min: 0, max: 2 })
}
