import type { Change, ContentEntry, GameState, Kernel } from '@engine/src'
import { effectCtx } from '@engine/src'
import { patchCore } from './core'

/**
 * 示意世界包的載具部分（M7-gaps-ui；dev/work/M7-gaps-ui.md 第 7 項）：一台普通的街車（開新局的示意模式給的）、一台轎車、兩個改裝、
 * 薔薇驛修車廠（設施種類 fac_mech_shop，機甲整備與修載具都在這種設施）的一筆 vehicle_shop，和一份只改「哪種設施修得了車」的規則表。
 * 整份是資料（內容種類 vehicle、vehicle_mod、vehicle_shop、vehicle_rule 是引擎 features/vehicles 的）；數字是示意的，正式內容等 M7-data-rules 補進 engine/data、
 * 潤色後經世界編輯器匯入，不放進 engine/data。測試自帶更小的一份。
 * 開局的街車用引擎的 vehicle_grant 效果給（示意模式才有；不是示意模式開新局沒有車）。
 */
type Rec = Record<string, unknown>

/** 開局給的那台街車與店裡賣的另一台 */
export const DEMO_STREET = 'vh_demo_street'
export const DEMO_SEDAN = 'vh_demo_sedan'
/** 薔薇驛修車廠的設施種類（機甲整備也用它）：vehicle_shop 的 id */
export const DEMO_VEHICLE_SHOP = 'fac_mech_shop'

const vehicle: Rec[] = [
  { id: DEMO_STREET, name: '街車', class: 'motorcycle', brand: '無牌', grade: 1, price: 3040, trip_min: 16, cargo: 2, cover_hp: 30, seats: 2, traits: [{ id: 'narrow', text: '蜂巢與舊港滿街都是。好停，鑽得進巷子。' }] },
  { id: DEMO_SEDAN, name: '二手轎車', class: 'car', brand: '無牌', grade: 1, price: 7800, trip_min: 20, cargo: 8, cover_hp: 45, seats: 4, traits: [{ id: 'trunk', text: '什麼都普通，就是編隊的那一台。後車廂關起來，臨檢要開箱才看得到。' }] },
]
const vehicle_mod: Rec[] = [
  { id: 'vm_demo_tune', name: '調校引擎', desc: '一趟開得更快。', price: 1200, effect: { trip_mult: 0.8 } },
  { id: 'vm_demo_rack', name: '加裝貨架', desc: '後車廂多放兩種東西。', price: 900, effect: { cargo_add: 2 } },
]
const vehicle_shop: Rec[] = [{ id: DEMO_VEHICLE_SHOP, sells: [DEMO_STREET, DEMO_SEDAN], mods: ['vm_demo_tune', 'vm_demo_rack'] }]
// 規則表（overridable）：示意包的修車廠是 fac_mech_shop，不是引擎預設的 gas_garage
// engine/data 已有 vehicle_rule（M7-data-rules）：複製那一筆，只把修車廠換成示意的店
const vehicle_rule: Rec[] = [patchCore('vehicle_rule', 'default', { repair_at: [DEMO_VEHICLE_SHOP] }) as Rec]

export function vehiclesContent(): Record<string, ContentEntry[]> {
  return { vehicle, vehicle_mod, vehicle_shop, vehicle_rule } as unknown as Record<string, ContentEntry[]>
}

/** 開新局的示意模式：給一台普通的街車。用引擎的 vehicle_grant 效果算出變更；擋下（沒有這個功能、沒有這款車）是空的。 */
export function demoVehicleChanges(k: Kernel, state: GameState): Change[] {
  const fx = [{ kind: 'vehicle_grant', id: DEMO_STREET }]
  const ctx = effectCtx(k, state, { source: 'builtin', actor: state.pc ?? undefined })
  if (k.effects.validate(fx as never, ctx).length > 0) return []
  const res = k.effects.resolve(fx as never, ctx)
  return res.errors.length > 0 ? [] : res.changes
}
