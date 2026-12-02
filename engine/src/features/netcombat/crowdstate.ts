// L6 功能 netcombat：群眾的狀態與讀法（crowd.ts 寫、out.ts 的釘住讀）。純讀：從 battle.field 讀出召集與圍觀，認企業的蕾絲。
// 記法與規則見 crowd.ts 開頭。

import type { BattleSide, BattleState, BattleUnit, BattleView, Kernel } from '../../core'
import { netcombatRules } from './model'

// ---- 場地上的鍵 ----

export const RALLY = 'crowd:rally'
export const RALLY_UNTIL = 'crowd:rally:until'
export const RALLY_LOAD = 'crowd:rally:load'
export const RALLY_BY = 'crowd:rally:by'
export const coverKey = (slot: number): string => `crowd:rally:cover:${slot}`
export const hpKey = (slot: number): string => `crowd:rally:hp:${slot}`
export const WATCH = 'crowd:watch'
export const WATCH_SIDE = 'crowd:watch:side'

export const DEFAULT_RALLY_ROUNDS = 2
export const DEFAULT_RALLY_LOAD = 4
export const POPULARITY = 'popularity'

export interface RallyState {
  /** 受益的那一邊（遮蔽升級的那一邊；灌感載的是另一邊） */
  side: BattleSide
  /** 到第幾輪結束（施放者的那個回合結束）為止 */
  until: number
  load: number
  by: string
}
export interface WatchState {
  by: string
  /** 被圍觀的那一邊 */
  side: BattleSide
}
export interface CrowdState {
  rally?: RallyState
  watch?: WatchState
}

const isSide = (v: unknown): v is BattleSide => v === 'ally' || v === 'foe'
export const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d)

/** 這一場現在的群眾（沒有就是空物件）。 */
export function crowdOf(b: Pick<BattleState, 'field'>): CrowdState {
  const f = b.field
  const out: CrowdState = {}
  if (isSide(f[RALLY]) && typeof f[RALLY_UNTIL] === 'number') out.rally = { side: f[RALLY], until: f[RALLY_UNTIL], load: num(f[RALLY_LOAD], DEFAULT_RALLY_LOAD), by: typeof f[RALLY_BY] === 'string' ? f[RALLY_BY] : '' }
  if (typeof f[WATCH] === 'string' && isSide(f[WATCH_SIDE])) out.watch = { by: f[WATCH], side: f[WATCH_SIDE] }
  return out
}

/** 現在的群眾給畫面：哪一邊、還剩幾輪（含這一輪）、灌多少感載、圍觀開著沒有。 */
export interface CrowdView {
  rally: { side: BattleSide; left: number; load: number; by: string } | null
  watch: boolean
}
export function crowdView(b: BattleState): CrowdView {
  const c = crowdOf(b)
  return { rally: c.rally ? { side: c.rally.side, left: Math.max(0, c.rally.until - b.round + 1), load: c.rally.load, by: c.rally.by } : null, watch: !!c.watch }
}

// ---- 條件 ----

/** 這個單位是企業的蕾絲嗎（暫定：帶 lace: 開頭的標籤、而且不帶 wild；規則表 crowd）。 */
export function isCorporateLace(k: Pick<Kernel, 'content'>, u: Pick<BattleUnit, 'tags'>): boolean {
  const c = netcombatRules(k).crowd
  return u.tags.some((t) => t.startsWith(c.lace_prefix)) && !u.tags.includes(c.lace_except)
}

/** 圍觀開著，而且這個單位在被圍觀的那一邊。 */
export function watchedUnit(b: Pick<BattleState, 'field'>, u: Pick<BattleUnit, 'side'>): boolean {
  return crowdOf(b).watch?.side === u.side
}

/** 圍觀中這個單位不能釘住的原因（空的就是沒事）：企業的蕾絲。 */
export function watchPinBlocks(view: Pick<BattleView, 'k' | 'battle' | 'mode'>, u: BattleUnit): string[] {
  if (view.mode.layer !== 'net' || !watchedUnit(view.battle, u) || !isCorporateLace(view.k, u)) return []
  return ['圍觀中：全城都在看，企業的蕾絲不敢動手釘人。']
}

