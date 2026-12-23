/**
 * 載具（M7-gaps-ui）的畫面整理：只排字。錢、分鐘數、掩體耐久、賣回價、修理費、改裝價、灰掉的原因全是引擎 vehiclesView 等給的；
 * 這裡只有「類別的名字」「改裝效果的一句話」「特性的字」這類顯示用的對照，沒有任何規則。
 */
import type { OwnedView, ShopModView, ShopVehicleView } from '@engine/src/features/vehicles'

export const CLASS_NAME: Record<string, string> = { motorcycle: '機車', car: '汽車', hover: '浮空車' }
export const className = (c: string | undefined): string => (c ? CLASS_NAME[c] ?? c : '')

/** 改裝效果的一句話（引擎認得的三個鍵；其他鍵引擎不算效果，不寫） */
export function effectText(effect: ShopModView['effect']): string {
  const out: string[] = []
  if (typeof effect.trip_mult === 'number') out.push(`一趟的時間 ×${effect.trip_mult}`)
  if (typeof effect.cargo_add === 'number') out.push(`後車廂 +${effect.cargo_add} 種`)
  if (typeof effect.cover_add === 'number') out.push(`掩體耐久 +${effect.cover_add}`)
  return out.join('、')
}

/** 特性（traits 的每一個是物件，引擎只存）的字：desc、text、name、note 取第一個有的（車輛的說明寫在 note）；都沒有不寫 */
export function traitText(t: Record<string, unknown>): string {
  for (const key of ['desc', 'text', 'name', 'note']) if (typeof t[key] === 'string' && t[key]) return t[key] as string
  return ''
}
export const traitLines = (traits: ShopVehicleView['traits']): string[] => (traits ?? []).map(traitText).filter(Boolean)

/** 一台自己的車的狀態字：資料不見、打爛 */
export function ownedState(o: Pick<OwnedView, 'missing' | 'wrecked'>): string | null {
  if (o.missing) return '這台車的資料不見了'
  if (o.wrecked) return '打爛了，要先修好'
  return null
}

/** 載不載得下機甲 */
export const mechCarryText = (b: boolean): string => (b ? '載得下機甲' : '載不下機甲')

/** 後車廂的「n／上限 種」 */
export const cargoText = (c: { used: number; max: number }): string => `${c.used}／${c.max} 種`
