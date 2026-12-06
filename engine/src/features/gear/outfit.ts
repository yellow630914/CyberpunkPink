// L6 功能 gear：條件 has_outfit { style?, min? }（M7-skill-mech-a；IMP-28 IP2「背包裡任何一件服裝」、DOC-NL-1 NL1-6「帶著某風格的服裝」）。
//
// 「服裝」是背包（state.inventory；穿在身上的也在裡面）裡的這兩種，一疊算 qty 件：
//   1. 設計圖的 kind 是 armor 的成品（護甲與服裝同一種設計圖：EQUIPMENT 第 1 節）。風格照 pieceLook（設計圖的 style，from_skin 讀外皮零件的 style_tag）。
//      寫了 covers 的服裝物品（ITEMS 7.1 節的成品服裝；M7-small-16）經 blueprintOf 當成護甲 0 的設計圖，也算在這裡，風格讀物品的 style。
//   2. 實例資料寫了風格的道具：stack.data.style（字串）或 stack.data.styles（字串的陣列）。這是「可以換成那個風格」的道具的慣例
//      （ITEMS 7.3：一夜限定的換裝包買的時候選一個風格、快速換裝存三套；誰寫進去由賣它、用它的功能決定，這裡只讀）。
// 寫了 style 只數那個風格的；沒寫是任何一件。飾品（物品的 style）不算服裝。

import type { GameState, ItemStack, Kernel } from '../../core'
import { isRecord, isSafeInt } from '../../core'
import { pieceLook } from './look'
import { blueprintOf } from './model'

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** 一疊道具實例資料上寫的風格（data.style、data.styles）；沒有是空的。 */
export function stackStyles(stack: ItemStack): string[] {
  const d = stack.data
  if (!isRecord(d)) return []
  const out: string[] = []
  if (isText(d.style)) out.push(d.style)
  if (Array.isArray(d.styles)) for (const x of d.styles) if (isText(x)) out.push(x)
  return out
}

/** 這一疊算不算服裝；style 有寫時還要是那個風格。 */
export function isOutfit(k: Kernel, stack: ItemStack, style?: string): boolean {
  const bp = blueprintOf(k, stack)
  if (bp && bp.kind === 'armor') {
    if (style === undefined) return true
    if (pieceLook(k, stack, bp).tag === style) return true
  }
  const styles = stackStyles(stack)
  return styles.length > 0 && (style === undefined || styles.includes(style))
}

/** 背包裡有幾件服裝（style 有寫只數那個風格的）。 */
export function outfitCount(k: Kernel, state: GameState, style?: string): number {
  return state.inventory.reduce((n, s) => (s.qty > 0 && isOutfit(k, s, style) ? n + s.qty : n), 0)
}

export function outfitProblems(raw: Record<string, unknown>): string[] {
  const p: string[] = []
  for (const key of Object.keys(raw)) if (!['kind', 'style', 'min', 'text'].includes(key)) p.push(`${key}：沒有這個欄位（可以寫：style、min）`)
  if (raw.style !== undefined && !isText(raw.style)) p.push('style 要是風格標籤（style_tag 的 id）')
  if (raw.min !== undefined && !(isSafeInt(raw.min) && raw.min >= 1)) p.push('min 要是 1 以上的整數（至少幾件）')
  return p
}
