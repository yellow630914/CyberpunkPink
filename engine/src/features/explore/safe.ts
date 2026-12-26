// L6 功能 explore：委託地圖上的保險箱（標記 $）裡有什麼（v0.1.7 F2；SITES 12.5 節）。
//
// 只有委託的地圖（實例的 ext.commission 是委託的 id、ext.grade 是等級）給東西：從規則表 explore_rule/default 的 safe_loot 那一級的清單抽一件，不是現金。
// 同一件委託每一段都重開地圖、從撤離點離開也能再進來，實例上的「做過了」帶不過去，所以開過的箱子另外記在 ext.explore.safes（只記現在這一件委託的），不會一再拿。
// 不是委託的地圖、那一級沒有清單、或清單裡的東西查不到：裡面沒有值得帶走的東西（和以前一樣）。

import type { Change, GameState, GridKernel } from '../../core'
import { EXPLORE_RULE_KIND, deriveRng } from '../../core'
import { isRec, strList } from './ext'
import type { Ext } from './ext'

/** 規則表 explore_rule 的欄位名：等級（'1'～'5'）→ 物品（item 或 part）的 id 清單。 */
export const SAFE_LOOT = 'safe_loot'
const EXT = 'explore'

/** 開過的保險箱：of 是哪一件委託（換一件就重記），at 是「地圖 id/圖頁/標記」。 */
interface Safes { of: string; at: string[] }

const commissionOf = (ext: Ext): string | undefined => (typeof ext.commission === 'string' && ext.commission ? ext.commission : undefined)

function safesOf(state: GameState, of: string): Safes {
  const e = state.ext[EXT]
  const s = isRec(e) && isRec(e.safes) ? e.safes : undefined
  return s?.of === of ? { of, at: strList(s.at) } : { of, at: [] }
}

const safeKey = (state: GameState, at: { map: string; sheet: string }, markerId: string): string => `${state.maps.instances[at.map]?.def ?? at.map}/${at.sheet}/${markerId}`

/** 這個箱子在這件委託裡開過了（前面的段，或離開再進來之前）。 */
export function safeOpened(state: GameState, ext: Ext, at: { map: string; sheet: string }, markerId: string): boolean {
  const of = commissionOf(ext)
  return of !== undefined && safesOf(state, of).at.includes(safeKey(state, at, markerId))
}

/** 打開之後拿到的東西（沒有是 null）與要記的變更。抽哪一件從存檔的亂數導出。 */
export function safeLoot(k: Pick<GridKernel, 'content'>, state: GameState, ext: Ext, at: { map: string; sheet: string }, markerId: string): { name: string | null; changes: Change[] } {
  const of = commissionOf(ext)
  if (of === undefined) return { name: null, changes: [] }
  const seen = safesOf(state, of)
  const base = isRec(state.ext[EXT]) ? state.ext[EXT] : {}
  const changes: Change[] = [{ op: 'ext', key: EXT, value: { ...base, safes: { of, at: [...seen.at, safeKey(state, at, markerId)] } } }]
  const table = k.content.get<{ id: string; safe_loot?: unknown }>(EXPLORE_RULE_KIND, 'default')?.[SAFE_LOOT]
  const pool = strList(isRec(table) ? table[String(ext.grade)] : undefined).filter((id) => k.content.bagEntry(id) !== undefined)
  if (pool.length === 0) return { name: null, changes }
  const id = deriveRng(state.rng, `explore/safe/${at.map}/${markerId}`).pick(pool)
  changes.push({ op: 'item', id, qty: 1 })
  return { name: k.content.stackName(id), changes }
}

/** safe_loot 的格式：選填；鍵是 1～5，值是 id 的清單。 */
export function safeLootProblems(v: unknown): string[] {
  if (v === undefined) return []
  if (!isRec(v)) return [`${SAFE_LOOT} 要是 { "1"～"5": [物品 id…] }`]
  return Object.entries(v).flatMap(([g, list]) => [
    ...(/^[1-5]$/.test(g) ? [] : [`${SAFE_LOOT} 的等級只能是 1～5（寫了 ${g}）`]),
    ...(Array.isArray(list) && list.every((x) => typeof x === 'string' && x !== '') ? [] : [`${SAFE_LOOT}.${g} 要是物品 id 的清單`]),
  ])
}
