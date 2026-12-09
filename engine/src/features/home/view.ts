// L6 功能 home：畫面要的資料（抬頭與安全屋那幾列；UI 第 12 節）。唯讀的純函式。

import type { ContentEntry, GameState, Kernel } from '../../core'
import { toMinutes } from '../../core'
import type { Level, PayKind, Pool } from './model'
import {
  BLOCK_KIND, DISTRICT_KIND, buyPriceOf, concealOf, depositOf, homeLayout, homeRules, modEntry, orderedBases, payKindOf, readHome, residenceEntry, residencePools, weeklyCharge,
} from './model'
import { insideOf } from './enter'
import { defOfRow } from './furn'
import { rentBlock, upgradeCostOf } from './ops'

const textOf = (k: Pick<Kernel, 'content'>, kind: string, id: string): string => k.content.get<ContentEntry & { name?: unknown }>(kind, id)?.name as string | undefined ?? id

export interface BaseView {
  id: string
  residence: string
  name: string
  district: string
  districtName: string
  block: string
  blockName: string
  facility?: string
  level: Level
  max_level: Level
  /** 家（true）或安全屋（false） */
  home: boolean
  owned: boolean
  /** 每週要付的錢（租的是房租、買斷的是管理費） */
  charge: number
  rent_weekly: number
  /** 付哪一種錢 */
  pay: PayKind
  pool: Pool
  deposit: number
  conceal: number
  mods: Array<{ id: string; name: string }>
  construction: { to: number | string; label: string; done_at: number; left_minutes: number } | null
  arrears: number
  locked: boolean
  lock_weeks: number
  /** 人現在在它的地圖裡 */
  inside: boolean
  /** 有沒有畫好這一級的版面（沒有就進不了門） */
  has_layout: boolean
  buy_price: number | null
  shop?: string
  /** 下一次升級的錢與工期（沒有或已經到上限是 null） */
  upgrade: { to: number; cost: number; days: number } | null
  /** 待擺放的家具（搬家帶過來、還沒擺）：用 place 的 pending 指名那一件的 uid 擺下去 */
  pending: Array<{ uid: string; item: string; name: string; w: number; h: number }>
  /** 請人搬家把這一處設成家的價錢：每件家具（含固定設備與待擺放的）move_each、現在的家有幾件、合計；已經是家的是 0 件 0 元 */
  move_each: number
  move_count: number
  move_total: number
}

/** 每一處（家排第一）的畫面資料：名字、所在、等級與上限、家或安全屋、週租與付哪種錢、隱蔽、改裝、施工中、欠繳與鎖。 */
export function homeView(k: Kernel, state: GameState): BaseView[] {
  const h = readHome(state)
  const nowMin = toMinutes(state.time)
  const inside = insideOf(state)
  const rules = homeRules(k)
  const mainBase = h.main ? h.bases[h.main] : undefined
  const moveCount = mainBase ? mainBase.furniture.length + mainBase.pending.length : 0
  return orderedBases(h).map((b) => {
    const r = residenceEntry(k, b.residence)
    const up = b.level >= 1 && b.level < b.max_level ? upgradeCostOf(k, b) : null
    return {
      id: b.id, residence: b.residence, name: r?.name ?? b.residence, district: b.district, districtName: textOf(k, DISTRICT_KIND, b.district),
      block: b.block, blockName: textOf(k, BLOCK_KIND, b.block), ...(b.facility !== undefined ? { facility: b.facility } : {}),
      level: b.level, max_level: b.max_level, home: b.id === h.main, owned: b.owned, charge: weeklyCharge(k, b), rent_weekly: b.rent_weekly,
      pay: r ? payKindOf(r) : 'cred', pool: b.pool, deposit: b.deposit, conceal: concealOf(k, b),
      mods: b.mods.map((id) => ({ id, name: modEntry(k, id)?.name ?? id })),
      construction: b.construction
        ? {
            to: b.construction.to,
            label: typeof b.construction.to === 'number' ? `升到 ${b.construction.to} 級` : `加裝${modEntry(k, b.construction.to)?.name ?? b.construction.to}`,
            done_at: b.construction.done_at, left_minutes: Math.max(0, b.construction.done_at - nowMin),
          }
        : null,
      arrears: b.arrears, locked: b.locked, lock_weeks: rules.lock_weeks, inside: inside?.base === b.id, has_layout: homeLayout(k, b, b.level) !== null,
      buy_price: r ? buyPriceOf(k, r) : null, ...(b.shop ? { shop: b.shop } : {}),
      upgrade: up && b.level + 1 <= 3 ? { to: b.level + 1, cost: up.cost, days: up.days } : null,
      pending: b.pending.map((p) => { const d = defOfRow(k, p); return { uid: p.uid, item: p.item, name: d.name, w: d.w, h: d.h } }),
      move_each: rules.move_hired_each, move_count: b.id === h.main ? 0 : moveCount, move_total: b.id === h.main ? 0 : rules.move_hired_each * moveCount,
    }
  })
}

export interface Listing {
  id: string
  name: string
  district: string
  districtName: string
  block: string
  blockName: string
  /** 住處在街區上的設施標記（沒寫就是只要在那塊街區） */
  facility?: string
  level: Level
  max_level: Level
  rent: number
  deposit: number
  /** 買斷價；不賣是 null */
  buy: number | null
  pay: PayKind
  pools: Pool[]
  conceal: number
  /** 就在人現在站的這塊街區上 */
  here: boolean
  /** 已經租著或買下了 */
  taken: boolean
  /** 這一處就是現在的家（readHome 的 main）；介面標「你住這裡」，租的鈕不給 */
  current: boolean
  /** 現在租不到的原因（給玩家看的完整句子）；租得到是 null */
  reason: string | null
}

/** 內容裡的每一處住處與現在租不租得到（原因照 rentBlock）。here 標出在腳下這塊街區的。 */
export function listings(k: Kernel, state: GameState): Listing[] {
  const h = readHome(state)
  return k.content.list<NonNullable<ReturnType<typeof residenceEntry>>>('residence').map((r) => ({
    id: r.id, name: r.name, district: r.district, districtName: textOf(k, DISTRICT_KIND, r.district), block: r.block, blockName: textOf(k, BLOCK_KIND, r.block), ...(r.facility !== undefined ? { facility: r.facility } : {}),
    level: r.level, max_level: (r.max_level ?? r.level) as Level, rent: r.rent, deposit: depositOf(k, r), buy: buyPriceOf(k, r), pay: payKindOf(r), pools: residencePools(r),
    conceal: r.conceal ?? 0, here: state.location.block === r.block, taken: !!h.bases[r.id], current: h.main === r.id, reason: rentBlock(k, state, r.id),
  }))
}
