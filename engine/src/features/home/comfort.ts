// L6 功能 home：舒適度（M5-home-furnish；DOWNTIME 7.6 節）。
//   舒適度 = 家具的舒適合計 ＋ 套組 ＋ 臥室（每間算一張床 +1）＋ 住處自帶 ＋ 住戶與家務 − 擁擠
//   套組：同一個住處裡同一個風格的家具 4 件以上 +2（每個風格各算）；擁擠：住的人比床位多，每多一人 −2；住處自帶：住處資料的 comfort（玻璃岸 +5、貨櫃屋 −1）
//   三段（6、12、20；睡一覺之後取最高的那一段）：回復率、感載上限、定力、沉溺的自然下降、生體件的「好的生活」，數字在規則表 home_rule.tiers。
// 住戶與家務、住的人數兩個入口先給固定的值（M5-home-people 改 peopleComfortOf、sleepersOf）。純函式。

import type { GameState, Kernel } from '../../core'
import { defOfRow } from './furn'
import type { Base, ComfortTier } from './model'
import { homeRules, residenceEntry } from './model'
import { pickBase, roomsInfo } from './rooms'

type Cx = Pick<Kernel, 'content'>

/** 住戶與家務給的舒適度（DOWNTIME 7.6 的「住戶與家務」）：M5-home-people 才有資料，這一張先是 0。 */
export const peopleComfortOf = (_k: Cx, _state: Pick<GameState, 'ext'>, _base: Base): number => 0

/** 睡在這一處的人數（主角加住戶與留宿的人）：擁擠用。M5-home-people 才有住戶，這一張先只算主角。 */
export const sleepersOf = (_k: Cx, _state: Pick<GameState, 'ext'>, _base: Base): number => 1

/** 這一處的床位（家具的 beds 加總）。 */
export const bedsOf = (k: Cx, base: Pick<Base, 'furniture'>): number => base.furniture.reduce((n, r) => n + defOfRow(k, r).beds, 0)

export interface ComfortTierView extends ComfortTier {
  /** 第幾段（1 起；狀況是 rested_<index>） */
  index: number
  /** 狀況的 id */
  condition: string
}

export interface ComfortBreakdown {
  /** 家具的舒適合計 */
  furniture: number
  /** 套組 */
  sets: number
  /** 臥室（每間 +1） */
  bedrooms: number
  /** 住處自帶 */
  built: number
  /** 住戶與家務 */
  people: number
  /** 擁擠（正數，是扣掉的量） */
  crowding: number
  total: number
  beds: number
  sleepers: number
  /** 到了哪一段；沒到第一段是 null */
  tier: ComfortTierView | null
  /** 下一段與還差多少；已經最高是 null */
  next: { tier: ComfortTierView; missing: number } | null
}

const viewOf = (t: ComfortTier, i: number): ComfortTierView => ({ ...t, index: i + 1, condition: `rested_${i + 1}` })

/** 舒適度總分落在哪一段（最高的那一段；沒到是 null）。 */
export function tierFor(tiers: readonly ComfortTier[], total: number): ComfortTierView | null {
  let found: ComfortTierView | null = null
  tiers.forEach((t, i) => {
    if (total >= t.at) found = viewOf(t, i)
  })
  return found
}

/** 這一處的舒適度拆解（家具、套組、臥室、住處自帶、住戶與家務、擁擠、合計、哪一段、離下一段多少）。 */
export function comfortOf(k: Kernel, state: Pick<GameState, 'ext' | 'rules'>, base: Base): ComfortBreakdown {
  const rules = homeRules(k)
  const defs = base.furniture.map((r) => defOfRow(k, r))
  const furniture = defs.reduce((n, d) => n + d.comfort, 0)
  const styles = new Map<string, number>()
  for (const d of defs) if (d.style) styles.set(d.style, (styles.get(d.style) ?? 0) + 1)
  const sets = [...styles.values()].filter((n) => n >= rules.set_size).length * rules.set_bonus
  const bedrooms = roomsInfo(k, state, base).filter((r) => r.use?.id === 'bedroom').length * rules.bedroom_bonus
  const built = residenceEntry(k, base.residence)?.comfort ?? 0
  const people = peopleComfortOf(k, state, base)
  const beds = bedsOf(k, base)
  const sleepers = sleepersOf(k, state, base)
  const crowding = Math.max(0, sleepers - beds) * rules.crowd_each
  const total = furniture + sets + bedrooms + built + people - crowding
  const tier = tierFor(rules.tiers, total)
  const nextIdx = rules.tiers.findIndex((t) => total < t.at)
  const next = nextIdx >= 0 ? { tier: viewOf(rules.tiers[nextIdx]!, nextIdx), missing: rules.tiers[nextIdx]!.at - total } : null
  return { furniture, sets, bedrooms, built, people, crowding, total, beds, sleepers, tier, next }
}

/** 給畫面的：舒適度拆解。base 不寫是人在的那一處（在裡面的、站著的），再沒有是家；沒有住處是 null。 */
export function comfortView(k: Kernel, state: GameState, baseId?: string): ComfortBreakdown | null {
  const b = pickBase(state, baseId)
  return b ? comfortOf(k, state, b) : null
}
