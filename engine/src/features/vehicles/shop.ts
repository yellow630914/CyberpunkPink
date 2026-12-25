// L6 功能 vehicles：在哪一家店、買、賣、選一台開、修理、改裝。每個動作一對：xxxBlock 回原因句或 null（只問不做）、xxxDraft 回報告草稿（擋住時丟 ActionBlocked，原因同 xxxBlock）。
// 規格：dev/work/M7-vehicles.md「要做的」第 3～7、12 項。

import type { Change, GameState, Kernel, ReportDraft, ReportTrigger } from '../../core'
import { ActionBlocked, clone, formatMoney } from '../../core'
import type { VehicleModEntry, VehicleShopEntry, VehicleStore } from './model'
import { GONE, modEntry, modSlotsOf, ownedByUid, readVehicles, repairFee, roundTo, ruleOf, sellPrice, shopEntries, specOf, vehicleEntry, wreckedText, writeVehicles } from './model'

// ---- 報告草稿 ----

export function draftOf(
  state: GameState, action: string, changes: Change[], result: string, summary: string,
  o: { kind?: 'action' | 'system'; triggers?: ReportTrigger[]; data?: Record<string, unknown> } = {},
): ReportDraft {
  return {
    kind: o.kind ?? 'action', action, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
    timeline: [{ layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text: summary, tag: action, ...(o.data ? { data: o.data } : {}) }],
    changes, outcome: { result, summary }, narration: { results: [summary] }, ...(o.triggers?.length ? { triggers: o.triggers } : {}),
  }
}

/** 活動（戰鬥、場景、搭車、副本……）擋住時的原因；沒擋是 null。 */
export const activityBlock = (k: Pick<Kernel, 'activity'>, state: GameState, action: string): string | null => k.activity.blockOf(state, `commit:${action}`)

export const storeOf = (k: Pick<Kernel, 'content'>, state: GameState): VehicleStore => readVehicles(state, modSlotsOf(k))
export const NO_SUCH = '沒有這台車。'
export const NEED_SHOP = '要在車店。'
export const NEED_GARAGE = '要在修車廠。'
/** 買車、修車、改裝都只收帳戶：現金在哪裡換（trade 的銀行兌換；v0.1.6 S4）。 */
export const BANK_HINT = '現金可以到內海的銀行分行存進帳戶。'
export const short = (need: number): string => `帳戶不夠：要 ${formatMoney(need)}。${BANK_HINT}`

const condCtx = (k: Pick<Kernel, 'stats' | 'timeRules'>, state: GameState) => ({ state, stats: k.stats, timeRules: k.timeRules })

// ---- 在哪一家店 ----

/** 站的這個設施是哪一筆 vehicle_shop；沒有人註冊 at_facility 或不在店裡是 null。 */
export function shopHere(k: Kernel, state: GameState): VehicleShopEntry | null {
  if (!k.conditions.kinds().includes('at_facility')) return null
  for (const e of shopEntries(k)) if (k.conditions.test({ kind: 'at_facility', types: [e.id], open: true }, condCtx(k, state))) return e
  return null
}

/** 站的這個設施是不是修得了車（規則表的 repair_at）；回設施種類的 id，不是是 null。 */
export function repairHere(k: Kernel, state: GameState): string | null {
  if (!k.conditions.kinds().includes('at_facility')) return null
  for (const t of ruleOf(k).repair_at) if (k.conditions.test({ kind: 'at_facility', types: [t], open: true }, condCtx(k, state))) return t
  return null
}

// ---- 買 ----

export function buyBlock(k: Kernel, state: GameState, input: { id: string }): string | null {
  const act = activityBlock(k, state, 'vehicle.buy')
  if (act) return act
  const shop = shopHere(k, state)
  if (!shop) return NEED_SHOP
  const v = vehicleEntry(k, input.id)
  if (!v) return `沒有 ${input.id} 這款車。`
  if (!shop.sells?.includes(v.id)) return `這家店不賣${v.name}。`
  if (state.money.cred < v.price) return short(v.price)
  return null
}

export function buyDraft(k: Kernel, state: GameState, input: { id: string }): ReportDraft {
  const why = buyBlock(k, state, input)
  if (why) throw new ActionBlocked(why)
  const v = vehicleEntry(k, input.id)!
  const text = `你買了${v.name}，花了 ${formatMoney(v.price)}（帳戶）。`
  return draftOf(state, 'vehicle.buy', [{ op: 'cred', delta: -v.price }, { op: 'vehicle.add', id: v.id, since: state.time.day }], 'bought', text, { data: { id: v.id, price: v.price } })
}

// ---- 賣 ----

export function sellBlock(k: Kernel, state: GameState, input: { uid: string }): string | null {
  const act = activityBlock(k, state, 'vehicle.sell')
  if (act) return act
  const o = ownedByUid(storeOf(k, state), input.uid)
  if (!o) return NO_SUCH
  if (!shopHere(k, state)) return NEED_SHOP
  if (!vehicleEntry(k, o.id)) return '這台車的資料不見了，賣不掉。'
  if (o.cargo.length > 0) return '後車廂還有東西，先拿出來。'
  return null
}

export function sellDraft(k: Kernel, state: GameState, input: { uid: string }): ReportDraft {
  const why = sellBlock(k, state, input)
  if (why) throw new ActionBlocked(why)
  const s = storeOf(k, state)
  const o = ownedByUid(s, input.uid)!
  const v = vehicleEntry(k, o.id)!
  const price = sellPrice(ruleOf(k), v, o.wrecked === true)
  s.owned = s.owned.filter((x) => x.uid !== o.uid)
  if (s.active === o.uid) delete s.active
  const text = `你把${v.name}賣了，拿到 ${formatMoney(price)}。`
  return draftOf(state, 'vehicle.sell', [...(price > 0 ? [{ op: 'cred', delta: price } as Change] : []), writeVehicles(s)], 'sold', text, { data: { uid: o.uid, id: o.id, price } })
}

// ---- 選一台開 ----

export function pickBlock(k: Kernel, state: GameState, input: { uid: string }): string | null {
  const act = activityBlock(k, state, 'vehicle.pick')
  if (act) return act
  const o = ownedByUid(storeOf(k, state), input.uid)
  if (!o) return NO_SUCH
  if (!vehicleEntry(k, o.id)) return '這台車的資料不見了，不能選。'
  return null
}

export function pickDraft(k: Kernel, state: GameState, input: { uid: string }): ReportDraft {
  const why = pickBlock(k, state, input)
  if (why) throw new ActionBlocked(why)
  const s = storeOf(k, state)
  const o = ownedByUid(s, input.uid)!
  s.active = o.uid
  const name = vehicleEntry(k, o.id)!.name
  return draftOf(state, 'vehicle.pick', [writeVehicles(s)], 'picked', `你換開${name}。`, { data: { uid: o.uid } })
}

// ---- 修理（暫定；Q29） ----

export function repairBlock(k: Kernel, state: GameState, input: { uid: string }): string | null {
  const act = activityBlock(k, state, 'vehicle.repair')
  if (act) return act
  const o = ownedByUid(storeOf(k, state), input.uid)
  if (!o) return NO_SUCH
  if (!repairHere(k, state)) return NEED_GARAGE
  const v = vehicleEntry(k, o.id)
  if (!v) return GONE
  if (!o.wrecked) return `${v.name}沒有壞。`
  const fee = repairFee(ruleOf(k), v)
  if (state.money.cred < fee) return short(fee)
  return null
}

export function repairDraft(k: Kernel, state: GameState, input: { uid: string }): ReportDraft {
  const why = repairBlock(k, state, input)
  if (why) throw new ActionBlocked(why)
  const s = storeOf(k, state)
  const o = ownedByUid(s, input.uid)!
  const v = vehicleEntry(k, o.id)!
  const fee = repairFee(ruleOf(k), v)
  delete o.wrecked
  return draftOf(state, 'vehicle.repair', [{ op: 'cred', delta: -fee }, writeVehicles(s)], 'repaired', `${v.name}修好了。`, { data: { uid: o.uid, fee } })
}

// ---- 改裝（暫定） ----

/** 改裝的價：照 mod_discounts 第一條 when 成立的 mult，捨入到 sell_round，最少 sell_round。discounted 是有沒有打折。 */
export function modPrice(k: Kernel, state: GameState, m: VehicleModEntry): { price: number; discounted: boolean } {
  const rule = ruleOf(k)
  const hit = rule.mod_discounts.find((d) => k.conditions.test(d.when, condCtx(k, state)))
  const mult = hit?.mult ?? 1
  return { price: Math.max(rule.sell_round, roundTo(m.price * mult, rule.sell_round)), discounted: mult < 1 }
}

export interface ModInput { uid: string; add?: string; remove?: string }

export function modBlock(k: Kernel, state: GameState, input: ModInput): string | null {
  const act = activityBlock(k, state, 'vehicle.mod')
  if (act) return act
  const s = storeOf(k, state)
  const o = ownedByUid(s, input.uid)
  if (!o) return NO_SUCH
  const hasAdd = typeof input.add === 'string' && input.add !== ''
  const hasRemove = typeof input.remove === 'string' && input.remove !== ''
  if (hasAdd === hasRemove) return '一次只能裝或拆一個改裝。'
  const shop = shopHere(k, state)
  if (!shop) return NEED_SHOP
  const v = vehicleEntry(k, o.id)
  if (hasRemove) {
    const id = input.remove!
    if (!o.mods.includes(id)) return `沒有裝${modEntry(k, id)?.name ?? id}。`
    // 拆掉 cargo_add 之後後車廂放不下
    if (v) {
      const after = specOf(k, { ...o, mods: o.mods.filter((x) => x !== id) })
      if (o.cargo.length > after.cargo) return '後車廂放不下，先拿幾種出來。'
    }
    return null
  }
  const m = modEntry(k, input.add!)
  if (!m) return `沒有 ${input.add} 這種改裝。`
  if (!shop.mods?.includes(m.id)) return `這家店不做${m.name}。`
  if (!v) return GONE
  if (o.wrecked) return wreckedText(v.name)
  if (m.classes && !m.classes.includes(v.class)) return `${m.name}裝不上${v.name}。`
  if (o.mods.includes(m.id)) return `已經裝了${m.name}。`
  const slots = modSlotsOf(k)
  if (o.mods.length >= slots) return `改裝位滿了（${o.mods.length}／${slots}）。`
  const { price } = modPrice(k, state, m)
  if (state.money.cred < price) return short(price)
  return null
}

export function modDraft(k: Kernel, state: GameState, input: ModInput): ReportDraft {
  const why = modBlock(k, state, input)
  if (why) throw new ActionBlocked(why)
  const s = storeOf(k, state)
  const o = ownedByUid(s, input.uid)!
  const name = vehicleEntry(k, o.id)?.name ?? o.id
  if (input.remove) {
    const modName = modEntry(k, input.remove)?.name ?? input.remove
    o.mods = o.mods.filter((x) => x !== input.remove)
    return draftOf(state, 'vehicle.mod', [writeVehicles(s)], 'removed', `你把${name}的${modName}拆掉了。`, { data: { uid: o.uid, remove: input.remove } })
  }
  const m = modEntry(k, input.add!)!
  const { price } = modPrice(k, state, m)
  o.mods.push(m.id)
  return draftOf(state, 'vehicle.mod', [{ op: 'cred', delta: -price }, writeVehicles(s)], 'installed', `你替${name}裝了${m.name}，花了 ${formatMoney(price)}（帳戶）。`, { data: { uid: o.uid, add: m.id, price } })
}
