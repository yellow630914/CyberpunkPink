// L6 功能 mech：崑崙骨架的器靈訂閱（CRAFTING 15.2「崑崙的器靈訂閱」；CYBERWARE 5 節的訂閱；ITEMS 14.2 御劍；FIXER 第 4 節；dev/adr/0022「實作補記：器靈訂閱」）。
//
//   bill.collect  每一具有器靈訂閱的骨架（牌子在規則表 spirit_brands，預設崑崙）一行（id mech_spirit:<機甲 id>）：<機甲名>器靈訂閱（夥伴的機師寫人名），金額 ＝ 骨架價 × spirit_rate（3%，四捨五入）；
//                 收不收的條件和整備費一樣（billableAt：取得之後的第二個週一起收、扣押與離隊的不收）。
//   bill.settled  付了的歸 0；沒付成的 spirit_owed +1；玩家停掉的記 spirit_stopped；寬限中的不動。
//   後果（暫定）  欠著或停掉＝器靈不說話：啟動時招牌 spirit 不生效（命中 +1 沒了、也不是鎖槍的對象）；補付之後下一次啟動就回來。不鎖機甲、不扣耐久上限、不另收錢。
// 掛點 bill.collect、bill.settled 是 features/bills 宣告的：這裡只認名字與格式，不 import。

import type { Change, GameState, Kernel } from '../../core'
import { billableAt, frameName, mondayOf, nameOf, spiritAmount, spiritLapsed, weekOf } from './garage_common'
import { framePrice } from './parts'
import { frameOf, mechRules, OWNER } from './model'
import { mechsOf } from './own'
import type { MechUnit } from './own'

export const SPIRIT_PREFIX = 'mech_spirit:'
export const spiritId = (unit: string): string => `${SPIRIT_PREFIX}${unit}`
/** 器靈招牌的 id（hull.ext.traits 裡的 spirit）。 */
export const SPIRIT_TRAIT = 'spirit'

interface SpiritLine {
  id: string
  owner: string
  name: string
  kind: 'due'
  amount: number
  order: number
  pay: 'cred'
  detail: string
}

interface SettledLine {
  id: string
  owner: string
  kind: string
  paid: number
  unpaid: number
  skipped?: true
  why?: string
}

/** 這一週（bills 的 week）要收的器靈訂閱：每一具一行。 */
export function spiritLines(k: Kernel, state: GameState, week: number): SpiritLine[] {
  const rules = mechRules(k)
  const monday = mondayOf(k, week)
  const out: SpiritLine[] = []
  for (const m of mechsOf(state)) {
    if (!billableAt(k, state, m, monday)) continue
    const amount = spiritAmount(k, m)
    if (amount <= 0) continue
    const name = frameName(k, m)
    out.push({
      id: spiritId(m.id), owner: OWNER, name: m.pilot === state.pc ? `${name}器靈訂閱` : `${nameOf(state, m.pilot)}的${name}器靈訂閱`, kind: 'due', amount, order: rules.spirit_order, pay: 'cred',
      detail: `骨架價 ${framePrice(frameOf(k, m.frame))} × ${Math.round(rules.spirit_rate * 10000) / 100}%`,
    })
  }
  return out
}

/** 帳單結完：付了的歸 0、沒付成的欠一週、玩家停掉的記下來。 */
export function spiritSettled(state: GameState, lines: SettledLine[]): Change[] {
  const out: Change[] = []
  const units = mechsOf(state)
  for (const l of lines) {
    if (l.owner !== OWNER || l.kind !== 'due' || !l.id.startsWith(SPIRIT_PREFIX)) continue
    const m = units.find((u: MechUnit) => spiritId(u.id) === l.id)
    if (!m) continue
    const owed = m.spirit_owed ?? 0
    const stopped = m.spirit_stopped === true
    const patch: Record<string, unknown> = {}
    if (l.skipped) {
      // 寬限中不動；玩家停掉的：器靈不說話，但不算欠
      if (l.why === 'stopped' && !stopped) patch.spirit_stopped = true
    } else if (l.unpaid > 0) {
      patch.spirit_owed = owed + 1
    } else {
      if (owed !== 0) patch.spirit_owed = null
      if (stopped) patch.spirit_stopped = null
    }
    if (Object.keys(patch).length > 0) out.push({ op: 'mech.patch', id: m.id, patch })
  }
  return out
}

// ---- 給畫面的視圖 ----

export interface SpiritSubView {
  /** 帳單上的名字（<機甲名>器靈訂閱） */
  name: string
  /** 每週付多少（骨架價 × 3%） */
  weekly: number
  /** 欠了幾週 */
  owed: number
  /** 下個週一要付多少（取得那一週免的是 0；被扣押、機師離隊也是 0） */
  next_due: number
  /** 下個週一的總分鐘 */
  next_at: number
  /** 玩家停掉了訂閱 */
  stopped: boolean
  /** 器靈現在不說話（欠著或停掉）：啟動時招牌 spirit 不生效 */
  lapsed: boolean
}

/** 這一具的器靈訂閱視圖；沒有器靈訂閱的牌子是 undefined。 */
export function spiritSub(k: Kernel, state: GameState, m: MechUnit): SpiritSubView | undefined {
  const weekly = spiritAmount(k, m)
  if (weekly <= 0) return undefined
  const week = weekOf(k, state) + 1
  const name = frameName(k, m)
  return {
    name: m.pilot === state.pc ? `${name}器靈訂閱` : `${nameOf(state, m.pilot)}的${name}器靈訂閱`, weekly, owed: m.spirit_owed ?? 0,
    next_due: spiritLines(k, state, week).find((l) => l.id === spiritId(m.id))?.amount ?? 0, next_at: mondayOf(k, week),
    stopped: m.spirit_stopped === true, lapsed: spiritLapsed(k, m),
  }
}
