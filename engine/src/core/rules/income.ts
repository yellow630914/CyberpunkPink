// L4 規則核心：某個場合的收入加成（CHARACTER 5.2 節「某個場合的收入（打工、交易、打賞）+15%」；M7-perk-stats；dev/adr/0041 第五節）。
//
// 數值家族 income_pct.<場合>：任何場合的 id 都有定義（基礎 0，百分點，夾在 −90～300），給的人（特質、義體、狀態）寫完整的 id，
// 讀的人照自己的場合問：
//   trade 賣東西   income_pct.trade、income_pct.<設施種類>、黑市的店另加 income_pct.black_market
//   live  打賞     income_pct.live
//   work  工錢     income_pct.work、income_pct.<設施種類>、工作的 kinds（歡場寫 pleasure → income_pct.pleasure）
// 一次收入問到的幾個場合相加，乘在那一筆收入上：× (1 + 合計 ÷ 100)，夾在 0.1～4 倍。不同場合的同一筆收入不重複算（每個 key 只算一次）。

import type { ActorId, GameState } from '../types'
import type { StatRegistry } from './stats'

export const INCOME_PREFIX = 'income_pct.'
export const INCOME_MIN = -90
export const INCOME_MAX = 300

/** 定義數值家族（createRulesKernel 呼叫一次）。 */
export function registerIncomeFamily(stats: Pick<StatRegistry, 'defineFamily'>): void {
  stats.defineFamily({ prefix: INCOME_PREFIX, owner: 'core', name: '收入加成（百分點）', base: 0, min: INCOME_MIN, max: INCOME_MAX })
}

/** 這個人在這幾個場合的收入加成合計（百分點；每個場合只算一次、空的略過）。沒有這個人是 0。 */
export function incomePct(stats: Pick<StatRegistry, 'stat' | 'hasStat'>, state: GameState, actor: ActorId | null | undefined, keys: readonly (string | undefined | null)[]): number {
  if (!actor || !state.actors[actor]) return 0
  let total = 0
  for (const key of new Set(keys.filter((x): x is string => typeof x === 'string' && x !== ''))) {
    const id = `${INCOME_PREFIX}${key}`
    if (stats.hasStat(id)) total += stats.stat(state, actor, id)
  }
  return total
}

/** 收入的倍率：1 + 合計 ÷ 100，夾在 0.1～4。 */
export function incomeMult(stats: Pick<StatRegistry, 'stat' | 'hasStat'>, state: GameState, actor: ActorId | null | undefined, keys: readonly (string | undefined | null)[]): number {
  const pct = incomePct(stats, state, actor, keys)
  return Math.max(0.1, Math.min(4, 1 + pct / 100))
}
