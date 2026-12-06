// L1 純工具：年齡的底線。所有角色 18 歲以上（AI_TASKS 3.19 節；PROMPTS H5）。
// 狀態（提交、讀檔）與內容（載入、覆蓋、匯入）用同一條掃描：任何深度叫 age 的欄位，裡面低於 18 的年齡就是違規（B038）。
// age 不只寫成一個數字：NPC 規則寫範圍（age: { min, max, main: [20, 35] }）、打工寫 [30, 50]、也可能寫成字串 "16"。
// 所以 age 底下的每一個數字（含陣列、物件裡的、純數字的字串，例如 "16"、"16歲"）都算年齡（總指揮 2026-12-06，白箱規劃 D5）；
// 機率、權重這類欄位（鍵名有 chance、weight、rate、prob、odds）不是年齡，不看。一般的句子（"{他}的眼角有幾條細紋"）不看。

import { isRecord } from './sanitize'

/** 所有角色 18 歲以上。 */
export const MIN_AGE = 18

/** age 底下不是年齡的欄位：機率、權重 */
const NOT_AGE = /chance|weight|rate|prob|odds/i
/** 整個字串就是一個年齡（可以帶「歲」） */
const AGE_TEXT = /^\s*(\d+(?:\.\d+)?)\s*歲?\s*$/

/** age 欄位底下（任何形狀）低於 18 的位置。 */
function youngIn(x: unknown, path: string): string[] {
  if (typeof x === 'number') return Number.isFinite(x) && x < MIN_AGE ? [path] : []
  if (typeof x === 'string') {
    const m = AGE_TEXT.exec(x)
    return m && Number(m[1]) < MIN_AGE ? [path] : []
  }
  if (Array.isArray(x)) return x.flatMap((v, i) => youngIn(v, `${path}[${i}]`))
  if (isRecord(x)) return Object.entries(x).flatMap(([k, v]) => (NOT_AGE.test(k) ? [] : youngIn(v, `${path}.${k}`)))
  return []
}

/** 任何深度的 age 欄位，低於 18 的位置（讀檔與匯入時整筆拒絕，不自動改成 18）。 */
export function underageAt(v: unknown, path = ''): string[] {
  if (Array.isArray(v)) return v.flatMap((x, i) => underageAt(x, `${path}[${i}]`))
  if (isRecord(v)) {
    const out: string[] = []
    for (const [k, x] of Object.entries(v)) {
      const at = path ? `${path}.${k}` : k
      if (k === 'age') out.push(...youngIn(x, at))
      else out.push(...underageAt(x, at))
    }
    return out
  }
  return []
}
