// L6 功能 mech：崑崙骨架的器靈訂閱（CRAFTING 15.2「崑崙的器靈訂閱」；CYBERWARE 5 節的訂閱；ITEMS 14.2 御劍；FIXER 第 4 節；dev/adr/0022「實作補記：器靈訂閱」）。
//
//   bill.collect  每一具有器靈訂閱的骨架（牌子在規則表 spirit_brands，預設崑崙）一行（id mech_spirit:<機甲 id>）：<機甲名>器靈訂閱（夥伴的機師寫人名），金額 ＝ 骨架價 × spirit_rate（3%，四捨五入）；
//                 收不收的條件和整備費一樣（billableAt：取得之後的第二個週一起收、扣押與離隊的不收）。
//   bill.settled  付了的歸 0；沒付成的 spirit_owed +1；玩家停掉的記 spirit_stopped；寬限中的不動。
//   後果（暫定）  欠著或停掉＝器靈不說話：啟動時招牌 spirit 不生效（命中 +1 沒了、也不是鎖槍的對象）；補付之後下一次啟動就回來。不鎖機甲、不扣耐久上限、不另收錢。
//   換彈（ITEMS 14.2；M7-gaps-feature 第 7 項） 器靈：每個自己的回合第一次換彈不花行動點（修正 action_ap 回 -base；用過沒記在單位的 mech 資料 reloaded，turn.start 歸零、action.done 記）。
//                 暫定：器靈沒付（欠著或停掉）時這一項跟著失效，和命中 +1 同一個開關（DECISIONS「崑崙器靈訂閱」第 2 條）；敵方的器靈骨架沒有訂閱，當作有付。
//   器靈晶片（M7-net-gaps 第 6 項，暫定）輔助槽的 spirit_chip（晶片＋軟體一組一件）：同樣每回合第一次換彈不花行動點，和骨架器靈共用同一個記號 reloaded（兩者不疊）；
//                 不看訂閱、不給命中 +1、不加 spirit 招牌；hack 的鎖槍認 hull.ext.aux（資料契約）。
// 掛點 bill.collect、bill.settled 是 features/bills 宣告的：這裡只認名字與格式，不 import。

import type { BattleUnit, Change, GameState, Kernel, RollPart } from '../../core'
import { billableAt, frameName, mondayOf, nameOf, spiritAmount, spiritBranded, spiritLapsed, weekOf } from './garage_common'
import { framePrice } from './parts'
import { ensureExt, frameOf, isMech, mechExt, mechRules, OWNER, readyOf } from './model'
import { mechOf, mechsOf } from './own'
import type { MechUnit } from './own'
import { hullTraits } from './traits'

export const SPIRIT_PREFIX = 'mech_spirit:'
export const spiritId = (unit: string): string => `${SPIRIT_PREFIX}${unit}`
/** 器靈招牌的 id（hull.ext.traits 裡的 spirit）。 */
export const SPIRIT_TRAIT = 'spirit'
/** 輔助槽器靈晶片的零件類型（hull.ext.aux 裡的記號）。 */
export const CHIP_AUX = 'spirit_chip'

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

// ---- 換彈：每回合第一次不花行動點 ----

/** 這一具現在的器靈在說話：機體還在（沒停機、沒開艙）、骨架是有器靈的牌子、啟動時記了 spirit 招牌（沒付的己方啟動時就被 mute 拿掉）、己方的訂閱現在也沒斷。 */
function spiritSpeaks(k: Pick<Kernel, 'content'>, state: GameState, u: BattleUnit): boolean {
  const hull = u.hull
  if (!hull || !isMech(u) || hull.stalled || hull.open) return false
  const frame = typeof hull.ext?.frame === 'string' ? hull.ext.frame : undefined
  if (!frame || !spiritBranded(k, { frame }) || !hullTraits(u).includes(SPIRIT_TRAIT)) return false
  const ready = readyOf(u)
  if (ready?.source === 'own' && ready.ref) {
    const m = mechOf(state, ready.ref)
    if (m && spiritLapsed(k, m)) return false
  }
  return true
}

/** 輔助槽的器靈晶片（CRAFTING 15.4「晶片＋軟體」；M7-net-gaps 第 6 項，暫定：一組讀成一件零件 spirit_chip）：機體還在（沒停機、沒開艙）、hull.ext.aux 有 spirit_chip。不看訂閱、不給命中 +1、不加 spirit 招牌。 */
function chipSpeaks(u: BattleUnit): boolean {
  const hull = u.hull
  if (!hull || !isMech(u) || hull.stalled || hull.open) return false
  const aux = hull.ext?.aux
  return Array.isArray(aux) && aux.includes(CHIP_AUX)
}

export function installSpirit(k: Kernel): void {
  // 花費：換彈（標籤 reload）第一次回 -base（這一次不花行動點）；用過沒由 action.done 記
  k.battle.modifier(`${OWNER}.spirit`, (q): RollPart[] => {
    if (q.kind !== 'action_ap' || !q.tags.includes('reload') || !q.base || q.base <= 0) return []
    const u = q.unit
    if (q.view.battle.units[u.id] !== u || !(spiritSpeaks(q.view.k, q.view.state, u) || chipSpeaks(u))) return []
    if (mechExt(u)?.reloaded === true) return []
    return [{ label: '器靈', value: -q.base, source: 'mech' }]
  })
  k.battle.on('turn.start', `${OWNER}.spirit`, ({ unit }) => {
    const ext = mechExt(unit)
    if (ext?.reloaded) delete ext.reloaded
  })
  k.battle.on('action.done', `${OWNER}.spirit`, ({ unit, tags, cost, base }) => {
    if (!isMech(unit) || !tags.includes('reload') || base.ap <= cost.ap) return
    ensureExt(unit).reloaded = true
  })
}
