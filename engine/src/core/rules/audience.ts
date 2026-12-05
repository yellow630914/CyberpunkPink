// L4 規則核心：有人在看（M7-tuning-engine E1～E3；dev/adr/0059 第一節；LEWD_SYSTEM 第 4 節第 1～3 條）。
//
// 掛點 audience（core/state/hooks.ts）：各功能回答「這個人現在被看著，觀眾的級距是多少」——live（直播中的主角與隊上的人：冷清 0、熱 1、爆 2）、
//   scene（成人場景裡有人在看，或三人以上的場：0）、之後 netcombat（戰鬥裡的圍觀）。好幾個回答取級距最高的，不相加（第 1 條「同時對上兩種取高的」）。
// 讀的人：
//   audienceOf(k, state, actor)  { tier, by[] }（by 是回答到最高級距的那幾個）；沒有人在看是 null
//   條件 watched { min_tier? }   有人在看（min_tier 寫了要級距到那裡）；看 ctx.actor，沒寫看主角
//   檢定的情境標籤               有人在看時發 watched，級距 1 以上發 audience:1，級距 2 發 audience:1 與 audience:2（累加式）
// 聚光的「被注視時檢定 +2、觀眾越多越高、最多 +4」寫成三筆被動效果：{ check: { tags: ['watched'] }, amount: 2 }、
//   { check: { tags: ['audience:1'] }, amount: 1 }、{ check: { tags: ['audience:2'] }, amount: 1 }（一筆只要對上一個標籤就算、只算一次，所以不會疊）；
// 「沒人看定力 −2」寫 { check: { skills: ['composure'] }, amount: -2, if: [{ kind: 'not', of: { kind: 'watched' } }] }（E3，不另做引擎）。
// 舞台的節目沒有「正在演」的狀態（一次提交就演完）：channel 在節目檢定自己的標籤裡帶 watched 與級距（audienceTags），條件 watched 看不到它。

import type { ActorId, GameState } from '../types'
import type { AudienceAnswer, HookBus } from '../state/hooks'
import type { Condition, ConditionRegistry } from './conditions'
import type { StatRegistry } from './stats'
import { AUDIENCE_TAG_PREFIX, WATCHED_TAG } from './tags'

/** 觀眾的級距最高到 2（直播的「爆」、祭典的舞台與網內巨蛋）。 */
export const AUDIENCE_TIER_MAX = 2

export interface Audience {
  tier: number
  /** 回答到這個級距的功能給的字（照回答的順序、不重複） */
  by: string[]
}

const tierOf = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? Math.min(v, AUDIENCE_TIER_MAX) : null)

/** 這個人現在有沒有人在看：問掛點 audience，取級距最高的；沒有人回答（或回答格式不對）是 null。 */
export function audienceOf(k: { hooks: HookBus }, state: GameState, actor: ActorId): Audience | null {
  if (!state.actors[actor]) return null
  let best: Audience | null = null
  for (const { result } of k.hooks.run('audience', { state, actor })) {
    const a = result as Partial<AudienceAnswer>
    const tier = tierOf(a?.tier)
    if (tier === null) continue
    const by = typeof a.by === 'string' && a.by ? a.by : 'unknown'
    if (!best || tier > best.tier) best = { tier, by: [by] }
    else if (tier === best.tier && !best.by.includes(by)) best.by.push(by)
  }
  return best
}

/** 有人在看時發的檢定標籤：watched，加上級距 1 以上的每一個 audience:<n>（累加式）。tier 是 null 時是空的。 */
export function audienceTags(tier: number | null): string[] {
  if (tier === null) return []
  const t = tierOf(tier) ?? 0
  return [WATCHED_TAG, ...Array.from({ length: t }, (_, i) => `${AUDIENCE_TAG_PREFIX}${i + 1}`)]
}

/** 條件 watched 與情境標籤的提供者（createRulesKernel 呼叫一次）。 */
export function registerAudience(k: { hooks: HookBus }, stats: StatRegistry, conditions: ConditionRegistry): void {
  conditions.register<Condition & { min_tier?: number }>({
    kind: 'watched', owner: 'core',
    validate: (raw) => [
      ...(raw.min_tier === undefined || (Number.isInteger(raw.min_tier) && (raw.min_tier as number) >= 1 && (raw.min_tier as number) <= AUDIENCE_TIER_MAX) ? [] : [`min_tier 要是 1～${AUDIENCE_TIER_MAX} 的整數（觀眾的級距：1 是直播熱、劇場；2 是直播爆、祭典與網內巨蛋）`]),
      ...Object.keys(raw).filter((f) => f !== 'kind' && f !== 'min_tier').map((f) => `不認得的欄位 ${f}（只有 min_tier）`),
    ],
    test(c, ctx) {
      const who = ctx.actor ?? ctx.state.pc
      if (!who) return false
      const a = audienceOf(k, ctx.state, who)
      return a !== null && a.tier >= (c.min_tier ?? 0)
    },
    describe: (c) => (c.min_tier === undefined ? '要有人在看（直播中、舞台上或人群中）' : `要有人在看，而且觀眾夠多（級距 ${c.min_tier} 以上）`),
  })
  stats.addCheckTags('core', (state, actor) => audienceTags(audienceOf(k, state, actor)?.tier ?? null))
}
