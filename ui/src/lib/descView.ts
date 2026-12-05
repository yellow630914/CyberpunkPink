import type { DescField, FormField, FormModel } from '@engine/src'
import { descChars, descFieldNotes } from '@engine/src'

/**
 * 世界編輯器的描述欄位（M7-context-ui；DATA 1.4、PROMPTS 3.5）：分組與字數提示。
 * 建議字數、上限、句數都是引擎給的（FormField.suggest／listSuggest／maxLength、描述登錄表的 DescField、descFieldNotes）；這裡只算要顯示的字，不擋、不改寫。
 */
export const DESC_GROUP_NOTE = '短、清楚、乾淨的事實。程式依情況挑幾欄送給 AI；寫得糟的描述會帶偏 AI 的文字。'
export const OVER_NOTE = '比建議的長，AI 可能只拿到前面幾欄'
export const NOTE_NOT_SENT = '不會送給 AI'

/** 表單的欄位拆成「一般的」與「描述」兩組（描述的照 descGroup.keys 的順序）。沒有描述欄位就全部是一般的。 */
export function splitFields(model: Pick<FormModel, 'fields' | 'descGroup'>): { plain: FormField[]; desc: FormField[]; label: string } {
  const g = model.descGroup
  if (!g) return { plain: model.fields, desc: [], label: '' }
  const keys = new Set(g.keys)
  const byKey = new Map(model.fields.map((f) => [f.key, f]))
  return { plain: model.fields.filter((f) => !keys.has(f.key)), desc: g.keys.flatMap((k) => (byKey.has(k) ? [byKey.get(k)!] : [])), label: g.label }
}

export interface DescCountView {
  /** 「N／建議 S」；list 是「N／建議 K 句」（一筆是物件的寫「筆」） */
  text: string
  /** list 或認識的人：每一句各自的字數與有沒有超過建議 */
  items: Array<{ n: number; over: boolean }>
  /** 超過建議（或引擎的提醒）：字數變提醒的樣式並加一句 */
  over: boolean
  /** 引擎 descFieldNotes 的訊息（超過建議或上限；可能空） */
  notes: string[]
}

/** 陣列欄位一筆的單位（M7-engine-followups-6 GF2）：一筆是物件（認識的人＝人＋一句關係）寫「筆」，字串寫「句」。 */
export function descUnitOf(field: FormField): '筆' | '句' {
  const it = field.item
  return it && (it.widget === 'group' || (it.fields?.length ?? 0) > 0) ? '筆' : '句'
}

/**
 * 一個描述欄位現在的字數提示；不是描述欄位（沒有 desc 旗標）回 null。句數的建議讀 FormField.listSuggest（M7-engine-followups-6，CU2）；
 * df 是描述登錄表裡同一欄，只給引擎的提醒（descFieldNotes）用（沒有就只看 FormField 的 suggest）。
 */
export function descCountOf(field: FormField, value: unknown, df: DescField | undefined): DescCountView | null {
  if (!field.desc) return null
  const suggest = df?.suggest ?? field.suggest ?? 0
  const notes = df && value !== undefined ? descFieldNotes({ [df.id]: value }, [df]).map((n) => n.msg) : []
  const lineN = (x: unknown): number => (typeof x === 'string' ? descChars(x) : x && typeof x === 'object' && typeof (x as { rel?: unknown }).rel === 'string' ? descChars((x as { rel: string }).rel) : 0)
  if (Array.isArray(value)) {
    const items = value.map((x) => { const n = lineN(x); return { n, over: suggest > 0 && n > suggest } })
    const k = field.listSuggest
    const overCount = k !== undefined && value.length > k
    const unit = descUnitOf(field)
    return { text: k !== undefined ? `${value.length}／建議 ${k} ${unit}` : `${value.length} ${unit}`, items, over: overCount || items.some((i) => i.over) || notes.length > 0, notes }
  }
  const text = typeof value === 'string' ? value : value && typeof value === 'object' && typeof (value as { text?: unknown }).text === 'string' ? (value as { text: string }).text : ''
  const n = descChars(text)
  return { text: `${n}／建議 ${suggest}`, items: [], over: (suggest > 0 && n > suggest) || notes.length > 0, notes }
}
