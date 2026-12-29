// studio：表單的分層（v0.1.9 E2a；工單 dev/work/v019-plan.md「減量方案」1、2）。
// 欄位表的 x-cpp.layout 寫哪些欄位常用、其餘分成哪幾組；這裡算出「現在該攤開哪些、收起來哪些」。只管顯示：不擋、不刪、不改內容。
// 介面用法：表單與每一格 group 都有 layout（FormModel.layout、FormField.layout），拿同一個物件的值叫 splitFields 就好。純函式。

import { isRecord } from '../../core'
import { deepEqual } from '../../core/util/clone'
import { whenHolds } from './check'
import type { FormField } from './form'
import type { FieldLayout, FieldNode } from './types'
import { AUTO_KEYS } from './types'

/** 編號一類自動產生的欄位在「更多」裡的組名（欄位表沒寫 layout 的種類用）。 */
export const AUTO_GROUP_LABEL = '編號'

/** 一格物件的分層：有寫照寫的；沒寫是全部常用（最外層的編號另外一組）。 */
export function layoutOf(n: Pick<FieldNode, 'properties'>, layout: FieldLayout | undefined, top = false): FieldLayout {
  if (layout) return { common: [...layout.common], more: layout.more.map((g) => ({ ...g, keys: [...g.keys] })) }
  const keys = Object.keys(n.properties ?? {})
  const auto = top ? keys.filter((k) => AUTO_KEYS.includes(k)) : []
  return { common: keys.filter((k) => !auto.includes(k)), more: auto.length > 0 ? [{ label: AUTO_GROUP_LABEL, keys: auto }] : [] }
}

/** 這一格有沒有填東西：沒寫、空字串、空陣列、空物件、和預設值一樣的都算沒有；false、0、null 是填了。 */
export function isFilled(field: FormField, value: unknown): boolean {
  if (value === undefined || value === '') return false
  if (Array.isArray(value) && value.length === 0) return false
  if (isRecord(value) && Object.keys(value).length === 0) return false
  return !(field.default !== undefined && deepEqual(field.default, value))
}

export interface MoreGroup {
  label: string
  fields: FormField[]
  /** 這一組是別的種類才用的（例：任務點選了劇情時的「現實戰鬥」）：排在後面，平常不必列，「全部顯示」才列 */
  off?: true
}

export interface FieldSplit {
  /** 一開始就看得到的：常用的、這個種類要用的那一組、填過的、還沒填的必填 */
  shown: FormField[]
  /** 收進「更多欄位」的，照組；空的組不列 */
  more: MoreGroup[]
}

/**
 * 同一格物件的欄位，現在哪些攤開、哪些收著（value 是那個物件目前的值）。
 * - 攤開：常用的；分組的條件（when）成立的；填過的（編號除外）；必填或條件必填而還沒填的。
 * - 其餘照組收著；條件不成立的那幾組標 off、排在最後。
 * - 只在條件成立時寫（onlyWhen）而條件不成立、也沒填的，兩邊都不列（和表單一直以來一樣藏起來）；寫了的照樣攤開。
 */
export function splitFields(fields: readonly FormField[], layout: FieldLayout, value: Record<string, unknown>): FieldSplit {
  const byKey = new Map(fields.map((f) => [f.key, f]))
  const usable = (f: FormField): boolean => f.onlyWhen === undefined || value[f.key] !== undefined || whenHolds(f.onlyWhen, value)
  const pressing = (f: FormField): boolean => {
    if (isFilled(f, value[f.key])) return !AUTO_KEYS.includes(f.key)
    return f.required || (f.requiredWhen !== undefined && whenHolds(f.requiredWhen, value))
  }
  const pick = (keys: readonly string[]): FormField[] => keys.map((k) => byKey.get(k)).filter((f): f is FormField => f !== undefined && usable(f))
  const shown = pick(layout.common)
  const more: MoreGroup[] = []
  const off: MoreGroup[] = []
  for (const g of layout.more) {
    const on = g.when !== undefined && whenHolds(g.when, value)
    const list = pick(g.keys)
    shown.push(...list.filter((f) => on || pressing(f)))
    const rest = list.filter((f) => !on && !pressing(f))
    if (rest.length === 0) continue
    if (g.when !== undefined) off.push({ label: g.label, fields: rest, off: true })
    else more.push({ label: g.label, fields: rest })
  }
  return { shown, more: [...more, ...off] }
}

const ANY_FIRST: FieldLayout = { common: ['any'], more: [{ label: '有檢定時', keys: ['success', 'fail', 'critical', 'fumble'] }] }
const BY_CHECK: FieldLayout = { common: ['success', 'fail'], more: [{ label: '其他結果', keys: ['critical', 'fumble', 'any'] }] }

/**
 * 這一格底下的分層；欄位表看不到上一層的，照同伴的值換：選項的結果（success、fail、critical、fumble、any）沒寫檢定時先看「不分成敗」，寫了先看成功與失敗。
 * sibling 是同一個物件的值。只管顯示，其餘照 FormField.layout；沒有底下的欄位是 undefined。
 */
export function layoutFor(field: FormField, sibling: Record<string, unknown>): FieldLayout | undefined {
  const keys = (field.fields ?? []).map((f) => f.key)
  const byCheck = field.key === 'outcomes' && BY_CHECK.common.concat(ANY_FIRST.common).every((k) => keys.includes(k)) && keys.length === 5
  return byCheck ? (sibling.check === undefined ? ANY_FIRST : BY_CHECK) : field.layout
}
