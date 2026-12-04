// L6 功能 vehicles：畫面要的資料。介面不能自己算錢、算分鐘、算耐久：全部在這裡算好。
// 規格：dev/work/M7-vehicles.md「要做的」第 13 項與文末「匯出與視圖的形狀」。

import type { GameState, Kernel } from '../../core'
import { buyBlock, modPrice, repairBlock, sellBlock, shopHere, storeOf } from './shop'
import type { ModEffect, VehicleClass } from './model'
import { activeOf, mechCarryOf, modEntry, modSlotsOf, repairFee, ruleOf, sellPrice, specOfEntry, vehicleEntry } from './model'

export interface ShopVehicleView {
  id: string; name: string; class: VehicleClass; brand: string; grade: number; price: number; trip_min: number; cargo: number; cover_hp: number
  mech_carry: boolean; seats?: number; traits?: Array<Record<string, unknown>>
  /** 買的灰掉原因（buyBlock） */
  why: string | null
}
export interface ShopModView { id: string; name: string; desc?: string; effect: ModEffect; classes?: VehicleClass[]; price: number; discounted: boolean }
export interface OwnedView {
  uid: string; id: string
  /** 資料不見的用 id */
  name: string
  class?: VehicleClass; grade?: number; missing: boolean; wrecked: boolean
  /** 資料不見：trip、cover 是 null，cargo.max 是 0，mech_carry 是 false */
  trip: number | null; cargo: { used: number; max: number }; cover: number | null; mech_carry: boolean
  mods: Array<{ id: string; name: string; missing: boolean }>
  sell: { price: number; why: string | null }
  repair: { price: number; why: string | null }
  canMod: boolean
}
export interface VehiclesView {
  shop: null | { id: string; vehicles: ShopVehicleView[]; mods: ShopModView[] }
  owned: OwnedView[]
  active: string | null
}

export function vehiclesView(k: Kernel, state: GameState): VehiclesView {
  const s = storeOf(k, state)
  const rule = ruleOf(k)
  const shopEntry = shopHere(k, state)
  const shop = shopEntry
    ? {
        id: shopEntry.id,
        vehicles: (shopEntry.sells ?? []).flatMap((id): ShopVehicleView[] => {
          const v = vehicleEntry(k, id)
          return v
            ? [{
                id: v.id, name: v.name, class: v.class, brand: v.brand, grade: v.grade, price: v.price, trip_min: v.trip_min, cargo: v.cargo, cover_hp: v.cover_hp, mech_carry: mechCarryOf(v),
                ...(v.seats !== undefined ? { seats: v.seats } : {}), ...(v.traits !== undefined ? { traits: v.traits } : {}), why: buyBlock(k, state, { id: v.id }),
              }]
            : []
        }),
        mods: (shopEntry.mods ?? []).flatMap((id): ShopModView[] => {
          const m = modEntry(k, id)
          if (!m) return []
          const p = modPrice(k, state, m)
          return [{ id: m.id, name: m.name, ...(m.desc !== undefined ? { desc: m.desc } : {}), effect: m.effect, ...(m.classes ? { classes: m.classes } : {}), price: p.price, discounted: p.discounted }]
        }),
      }
    : null
  const owned = s.owned.map((o): OwnedView => {
    const v = vehicleEntry(k, o.id)
    const spec = v ? specOfEntry(k, o, v) : null
    return {
      uid: o.uid, id: o.id, name: v?.name ?? o.id, ...(v ? { class: v.class, grade: v.grade } : {}), missing: !v, wrecked: o.wrecked === true,
      trip: spec?.trip ?? null, cargo: { used: o.cargo.length, max: spec?.cargo ?? 0 }, cover: spec?.cover ?? null, mech_carry: v ? mechCarryOf(v) : false,
      mods: o.mods.map((id) => ({ id, name: modEntry(k, id)?.name ?? id, missing: !modEntry(k, id) })),
      sell: { price: v ? sellPrice(rule, v, o.wrecked === true) : 0, why: sellBlock(k, state, { uid: o.uid }) },
      repair: { price: v ? repairFee(rule, v) : 0, why: repairBlock(k, state, { uid: o.uid }) },
      canMod: o.mods.length < modSlotsOf(k),
    }
  })
  return { shop, owned, active: activeOf(k, s)?.uid ?? null }
}
