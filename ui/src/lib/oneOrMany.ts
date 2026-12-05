import type { FieldNode } from '@engine/src'

/**
 * 「一個或一串」欄位（oneOf：一個字串，或字串的陣列；例：深海地形的 mirror_foe，M7-engine-A、dev/adr/0040 第八節）。
 * 表單的元件是 json，這裡認出形狀、換形狀；值對不對（長度、查不查得到）是引擎的檢查，不在這裡判斷。
 */
export function isOneOrMany(node: FieldNode | undefined): boolean {
  const v = node?.oneOf
  if (!v || v.length !== 2) return false
  const one = v.find((n) => n.type === 'string')
  const many = v.find((n) => n.type === 'array' && n.items?.type === 'string')
  return one !== undefined && many !== undefined
}

/** 目前的值是哪一種：陣列是 many，其餘（字串、沒寫）是 one。 */
export const modeOf = (v: unknown): 'one' | 'many' => (Array.isArray(v) ? 'many' : 'one')

/** 換形狀：一個變成只有一項的陣列，陣列取第一項（沒有就沒寫）。 */
export function switchMode(v: unknown, to: 'one' | 'many'): unknown {
  if (to === 'many') return Array.isArray(v) ? v : typeof v === 'string' && v !== '' ? [v] : ['']
  if (!Array.isArray(v)) return v
  const first = v.find((x) => typeof x === 'string' && x !== '')
  return typeof first === 'string' ? first : undefined
}

/** 改陣列的某一項；其他項原樣。 */
export const setAt = (list: readonly unknown[], i: number, v: string): string[] => list.map((x, j) => (j === i ? v : String(x)))
/** 移動一項（-1 上移、1 下移）；出界就原樣。 */
export function moveAt<T>(list: readonly T[], i: number, d: -1 | 1): T[] {
  const a = [...list]; const j = i + d
  if (j < 0 || j >= a.length) return a
  ;[a[i], a[j]] = [a[j]!, a[i]!]
  return a
}
