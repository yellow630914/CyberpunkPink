// L2 內容：拿到的時候要選風格的道具（ItemEntry.style_pick；M7-tuning-core MA13，dev/adr/0061 第七節）。
//
// 一夜限定的換裝包「買的時候選一個風格」、快速換裝「存三套風格」（ITEMS 第 9 節）：選的風格寫進那一疊的實例資料——
// 一個寫 data.style（字串），兩個以上寫 data.styles（字串的陣列）；features/gear 的條件 has_outfit 讀這兩格（gear/outfit.ts）。
// 誰問玩家選、誰寫：賣它的 features/trade（購物車的列帶 styles）與核心的效果 item（styles，任務報酬、AI 給的）；兩邊都用這裡的檢查與寫法。
// 風格的 id 是 LEWD_SYSTEM 第 2 節的風格標籤（現在沒有自己的內容種類）；from 寫了就只能從裡面選。

import { isRecord } from '../util/sanitize'

/** 一件道具最多存幾個風格（快速換裝的三套）。 */
export const STYLE_PICK_MAX = 3

export interface StylePick {
  /** 要選幾個（1～3） */
  count: number
  /** 只能從這幾個風格標籤裡選；沒寫是任何一個 */
  from?: string[]
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** 內容裡 style_pick 的格式。 */
export function stylePickProblems(v: unknown): string[] {
  if (!isRecord(v)) return ['style_pick 要是 { count, from? }']
  const p: string[] = []
  for (const key of Object.keys(v)) if (!['count', 'from'].includes(key)) p.push(`style_pick 不認得的欄位 ${key}（可以寫：count、from）`)
  const count = v.count
  if (!(Number.isInteger(count) && (count as number) >= 1 && (count as number) <= STYLE_PICK_MAX)) p.push(`style_pick.count 要是 1～${STYLE_PICK_MAX} 的整數`)
  if (v.from !== undefined) {
    if (!(Array.isArray(v.from) && v.from.length > 0 && v.from.every(isText))) p.push('style_pick.from 要是風格標籤的陣列（至少一個）')
    else if (new Set(v.from).size !== v.from.length) p.push('style_pick.from 有重複的風格')
    else if (Number.isInteger(count) && v.from.length < (count as number)) p.push(`style_pick.from 只有 ${v.from.length} 個，不夠選 ${String(count)} 個`)
  }
  return p
}

/**
 * 選的風格對不對（一句一條，給玩家看）：pick 是那一件道具的 style_pick；沒有 style_pick 的道具不能選。
 * 要剛好選 count 個、不重複、不空；from 寫了就要在裡面。name 是道具的名字。
 */
export function chosenStyleProblems(pick: StylePick | undefined, styles: unknown, name: string): string[] {
  if (!pick) return [`${name}不用選風格。`]
  if (!(Array.isArray(styles) && styles.every(isText))) return [`${name}要選 ${pick.count} 個風格。`]
  if (styles.length !== pick.count) return [`${name}要選 ${pick.count} 個風格（選了 ${styles.length} 個）。`]
  if (new Set(styles).size !== styles.length) return [`${name}選的風格重複了。`]
  const off = pick.from ? styles.filter((s) => !pick.from!.includes(s)) : []
  return off.length ? [`${name}沒有「${off.join('、')}」這個風格可以選。`] : []
}

/** 選好的風格寫成實例資料：一個是 { style }，兩個以上是 { styles }。 */
export function styleData(styles: readonly string[]): Record<string, unknown> {
  return styles.length === 1 ? { style: styles[0]! } : { styles: [...styles] }
}
