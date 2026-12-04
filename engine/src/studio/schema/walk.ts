// studio：照欄位表走過一筆內容的每一格（walkEntry），與照路徑讀寫的小工具。
// 欄位表的格式檢查（完整的那一筆有沒有寫到每一個欄位）與一致性測試（拿掉必填、換掉清單外的值）都用它。純函式。

import { clone, isRecord } from '../../core'
import type { SchemaRoot } from './check'
import { checkNode, resolveNode, typeOk, typesOf } from './check'
import type { FieldMeta, FieldNode } from './types'

export type PathKey = string | number

export interface WalkStep {
  /** 值的位置：鍵與索引 */
  at: PathKey[]
  /** 這一格：走過 #/$defs 之後的那一格；oneOf 另外再走一次挑中的分支 */
  node: FieldNode
  /** 一路上看到的 x-cpp（引用那一格的蓋過被引用的） */
  meta: FieldMeta
  value: unknown
  /** 自己或上面的哪一格寫了 x-cpp.lenient */
  lenient: boolean
}

/** 路徑寫成 `nodes[0].success.effects`。 */
export function pathText(at: readonly PathKey[]): string {
  let s = ''
  for (const k of at) s = typeof k === 'number' ? `${s}[${k}]` : s ? `${s}.${k}` : k
  return s
}

/** oneOf 挑哪一個分支：剛好一個沒有問題的；都有問題時，型別與寫死的 const 對得上的那一個（只有一個時）。 */
export function pickBranch(root: SchemaRoot, branches: readonly FieldNode[], value: unknown): FieldNode | undefined {
  const ok = branches.filter((b) => checkNode(root, b, value).length === 0)
  if (ok.length === 1) return ok[0]
  if (ok.length > 1) return undefined
  const fitting = branches.filter((b) => {
    const n = resolveNode(root, b).node
    const types = typesOf(n)
    if (types.length > 0 && !types.some((t) => typeOk(t, value))) return false
    if (n.const !== undefined) return n.const === value
    if (n.properties && isRecord(value)) return Object.entries(n.properties).every(([k, p]) => resolveNode(root, p).node.const === undefined || resolveNode(root, p).node.const === value[k])
    return true
  })
  return fitting.length === 1 ? fitting[0] : undefined
}

/**
 * 照欄位表走過一個值：每一格叫一次 visit（物件的每一個有寫的鍵、陣列的每一筆、oneOf 挑中的分支）。
 * 共用的 cpp:* 不往下走（它的內容由 kernel 驗）。properties 沒列、additionalProperties 是一格的鍵照那一格走。
 */
export function walkEntry(root: SchemaRoot, node: FieldNode, value: unknown, visit: (s: WalkStep) => void): void {
  const go = (raw: FieldNode, v: unknown, at: PathKey[], lenient: boolean, depth: number): void => {
    if (depth > 64) return
    const { node: n, meta } = resolveNode(root, raw)
    const len = lenient || meta.lenient !== undefined
    visit({ at, node: n, meta, value: v, lenient: len })
    if (n.$ref !== undefined && n.$ref.startsWith('cpp:')) return
    if (n.oneOf) {
      const b = pickBranch(root, n.oneOf, v)
      if (b) go(b, v, at, len, depth + 1)
    }
    if (Array.isArray(v) && n.items) v.forEach((x, i) => go(n.items!, x, [...at, i], len, depth + 1))
    if (isRecord(v)) {
      for (const [key, x] of Object.entries(v)) {
        if (x === undefined) continue
        const p = n.properties?.[key]
        if (p) go(p, x, [...at, key], len, depth + 1)
        else if (isRecord(n.additionalProperties)) go(n.additionalProperties, x, [...at, key], len, depth + 1)
      }
    }
  }
  go(node, value, [], false, 0)
}

/** 照路徑讀一個值；路上斷了回 undefined。 */
export function valueAt(v: unknown, at: readonly PathKey[]): unknown {
  let cur = v
  for (const k of at) {
    if (typeof k === 'number') cur = Array.isArray(cur) ? cur[k] : undefined
    else cur = isRecord(cur) ? cur[k] : undefined
    if (cur === undefined) return undefined
  }
  return cur
}

/** 複製一份，把路徑上的值換掉（value 是 undefined 時拿掉那一格）。路徑上缺的物件會補上空的。 */
export function withValue<T>(v: T, at: readonly PathKey[], value: unknown): T {
  if (at.length === 0) return clone(value) as T
  const out = clone(v) as unknown
  let cur = out
  for (let i = 0; i < at.length - 1; i++) {
    const k = at[i]!
    const next = (cur as Record<string | number, unknown>)[k]
    if (!isRecord(next) && !Array.isArray(next)) (cur as Record<string | number, unknown>)[k] = typeof at[i + 1] === 'number' ? [] : {}
    cur = (cur as Record<string | number, unknown>)[k]
  }
  const last = at[at.length - 1]!
  if (value === undefined && !Array.isArray(cur)) delete (cur as Record<string, unknown>)[last]
  else (cur as Record<string | number, unknown>)[last] = clone(value)
  return out as T
}
