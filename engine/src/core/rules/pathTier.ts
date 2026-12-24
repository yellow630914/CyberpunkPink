// 一個人某一條路數的階（0 是沒有）：頻道、偶像、名冊、派人外出、輿論戰共用同一個讀法（使用者 2026-12-23）。
// 兩個來源取高的：共用的資料慣例 actor.ext.paths（夥伴與名冊上的人；DATA 第 8 節 { path, slot, tier }）；
// 數值家族 path_tier.<路數 id>（技能的功能定義：主角照自己的技能紀錄，裝著那棵樹的招牌才算；沒有裝技能的功能就沒有這一個）。
// 只讀 ext.paths 的話主角永遠是 0：主角的階數記在技能的功能那裡。

import type { GameState } from '../types'
import type { StatRegistry } from './stats'

export const PATH_TIER_FAMILY = 'path_tier.'

/** 路數的階至少要看得到哪些東西（kernel 的一部分）。 */
export interface PathTierSource { stats: Pick<StatRegistry, 'hasStat' | 'stat'> }

/** ext.paths 裡這一條路數的階（取最高的一列；壞掉的列略過）。 */
export function extPathTier(state: Pick<GameState, 'actors'>, actor: string, path: string): number {
  const raw = Object.hasOwn(state.actors, actor) ? state.actors[actor]!.ext.paths : undefined
  if (!Array.isArray(raw)) return 0
  return (raw as unknown[]).reduce<number>((best, r) => {
    const row = typeof r === 'object' && r !== null ? (r as { path?: unknown; tier?: unknown }) : {}
    return row.path === path && Number.isSafeInteger(row.tier) ? Math.max(best, row.tier as number) : best
  }, 0)
}

export function pathTierOf(k: PathTierSource, state: GameState, actor: string, path: string): number {
  const own = extPathTier(state, actor, path)
  const id = `${PATH_TIER_FAMILY}${path}`
  return Object.hasOwn(state.actors, actor) && k.stats.hasStat(id) ? Math.max(own, k.stats.stat(state, actor, id)) : own
}
