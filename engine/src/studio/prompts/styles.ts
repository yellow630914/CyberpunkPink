// studio/prompts：文風的編輯（PROMPTS 6.6；M7-engine-followups 第 11 項：介面原本自己寫的 styleRows、withStyle、moveStyle 搬進引擎）。
//
// 規則和組裝（shell/ai/compose.ts 的 effectiveStyles）同一套：提示詞組寫的照它的順序在前（對到預設的只蓋寫了的欄位），沒寫到的預設接在後面。
// 提示詞組裡預設有的文風只寫被改的欄位：改回和預設一樣的值就拿掉那一欄（存檔裡只留真的改過的）。
// 預設沒有的是玩家自己的：內容是空的時候組裝不送（sent 是 false），編輯區照樣列出來讓玩家寫。
// 每個函式收一份提示詞組、回一份新的（原物件不動）。純函式；不做詞表檢查。

import { clone } from '../../core'
import type { PromptDefaults, PromptStyle, Promptset } from '../../shell'
import { sameJson } from '../world/diff'

export const STYLE_EDIT_FIELDS = ['name', 'text', 'on', 'applies', 'adult'] as const
export type StyleEditField = (typeof STYLE_EDIT_FIELDS)[number]

/** 文風的一列：預設與提示詞組合起來的樣子。 */
export interface StyleRow extends PromptStyle {
  /** 預設裡有這一種 */
  builtin: boolean
  /** 預設裡沒有，是玩家新增的（= !builtin） */
  mine: boolean
  /** 提示詞組改了預設的哪幾欄（值和預設不同的才算；玩家自己的是空陣列） */
  changed: StyleEditField[]
  /** 組裝時會不會送（預設的一律會；玩家自己的要有內容）。開關另外看 on */
  sent: boolean
}

const fieldOf = (s: Partial<PromptStyle> | undefined, f: StyleEditField): unknown => (f === 'adult' ? s?.adult === true : s?.[f])

/** 文風的有效清單（順序與內容同組裝；玩家自己的、內容還是空的也列出來，sent 是 false）。 */
export function styleRows(set: Pick<Promptset, 'styles'>, defaults: Pick<PromptDefaults, 'styles'>): StyleRow[] {
  const ids = [...set.styles.map((s) => s.id), ...defaults.styles.map((s) => s.id).filter((id) => !set.styles.some((s) => s.id === id))]
  return ids.map((id): StyleRow => {
    const d = defaults.styles.find((s) => s.id === id)
    const o = set.styles.find((s) => s.id === id)
    if (d) {
      const merged: PromptStyle = { ...d }
      for (const f of STYLE_EDIT_FIELDS) if (o?.[f] !== undefined) (merged as unknown as Record<string, unknown>)[f] = clone(o[f])
      if (merged.adult !== true) delete merged.adult
      const changed = STYLE_EDIT_FIELDS.filter((f) => o?.[f] !== undefined && !sameJson(fieldOf(o, f), fieldOf(d, f)))
      return { ...merged, id, builtin: true, mine: false, changed, sent: true }
    }
    const text = typeof o?.text === 'string' ? o.text : ''
    return {
      id, name: o?.name ?? id, text, on: o?.on !== false, applies: o?.applies ? [...o.applies] : [], ...(o?.adult ? { adult: true } : {}),
      builtin: false, mine: true, changed: [], sent: text !== '',
    }
  })
}

/**
 * 改一種文風的幾欄：預設有的只寫被改的欄位，值和預設一樣就拿掉那一欄；預設沒有的（玩家自己的）照寫。
 * id 在預設與提示詞組裡都沒有時新增一筆玩家自己的（只有 patch 寫的欄位；要送出去還要有內容）。
 */
export function withStyle(set: Promptset, defaults: Pick<PromptDefaults, 'styles'>, id: string, patch: Partial<Omit<PromptStyle, 'id'>>): Promptset {
  const out = clone(set)
  const d = defaults.styles.find((s) => s.id === id)
  let e = out.styles.find((s) => s.id === id)
  if (!e) out.styles.push((e = { id }))
  const rec = e as unknown as Record<string, unknown>
  for (const f of STYLE_EDIT_FIELDS) {
    if (!Object.hasOwn(patch, f)) continue
    const v = (patch as Record<string, unknown>)[f]
    if (v === undefined || (d && sameJson(f === 'adult' ? v === true : v, fieldOf(d, f)))) delete rec[f]
    else rec[f] = clone(v)
  }
  return out
}

/** 文風往前（-1）或往後（1）一格：把有效的順序整份寫進提示詞組（預設的、沒改過的也寫一筆只有 id 的，排序才留得住）。到頭了回原物件。 */
export function moveStyle(set: Promptset, defaults: Pick<PromptDefaults, 'styles'>, id: string, dir: -1 | 1): Promptset {
  const order = styleRows(set, defaults).map((r) => r.id)
  const i = order.indexOf(id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= order.length) return set
  ;[order[i], order[j]] = [order[j]!, order[i]!]
  const out = clone(set)
  out.styles = order.map((x) => out.styles.find((s) => s.id === x) ?? { id: x })
  return out
}
