/**
 * 建角第 1 步「身體」下拉的編排（M7-ui-body）。選項、預設、哪些組合收得下都是引擎的（creationLook(...).body，
 * 它照性別與另一格已選的值列）；這裡只做「把不在引擎清單裡的選擇拿掉」與「從引擎的清單裡抽」，不判斷任何規則。
 */
import type { BodyOption } from '@engine/src/features/creation'

/** 問引擎：照目前的選擇，十四格各自可以選什麼（呼叫端把草稿組好再問 creationLook） */
export type BodyOptionsFor = (picks: Readonly<Record<string, string>>) => BodyOption[]

/** 胸與臉互相牽動（引擎照另一格已選的值列），先處理胸、再處理臉；其餘欄位的清單不受另一格影響 */
const LINKED = ['bust_size', 'face_gender'] as const

export interface Dropped { field: string; label: string; value: string }

/**
 * 把不在引擎清單裡的選擇拿掉（換性別、或改了胸而臉的選項變窄之後）。一次一格、拿掉後重新問引擎，
 * 所以一組不相容的胸與臉只會拿掉前面那一格。<欄位>_text 的補充不動。回傳新的選擇與被拿掉的。
 */
export function pruneBodyPicks(picks: Readonly<Record<string, string>>, optionsFor: BodyOptionsFor): { picks: Record<string, string>; dropped: Dropped[] } {
  const out: Record<string, string> = { ...picks }
  const dropped: Dropped[] = []
  const fields = [...LINKED, ...optionsFor(out).map((o) => o.field).filter((f) => !(LINKED as readonly string[]).includes(f))]
  for (const field of fields) {
    const v = out[field]
    if (v === undefined || v === '') continue
    const row = optionsFor(out).find((o) => o.field === field)
    if (row && row.options.includes(v)) continue
    dropped.push({ field, label: row?.label ?? field, value: v })
    delete out[field]
  }
  return { picks: out, dropped }
}

/** 隨機：十四格各抽一個；胸先、臉後，每抽一格就重新問引擎（臉的清單看抽到的胸）。pick 是抽籤（測試可以固定）。 */
export function randomBodyPicks(optionsFor: BodyOptionsFor, pick: <T>(xs: readonly T[]) => T): Record<string, string> {
  const out: Record<string, string> = {}
  const fields = [...LINKED, ...optionsFor(out).map((o) => o.field).filter((f) => !(LINKED as readonly string[]).includes(f))]
  for (const field of fields) {
    const row = optionsFor(out).find((o) => o.field === field)
    if (row && row.options.length > 0) out[field] = pick(row.options)
  }
  return out
}
