// studio/world：讀寫任務點裡「做完的結果」與「等什麼」的小工具（questSteps.ts、questEnd.ts、questFail.ts 共用）。純函式。

import { isRecord } from '../../core'

export type Rec = Record<string, unknown>
export type Path = Array<string | number>
export const GATE = ['flags', 'flags_any'] as const

export const flagsIn = (v: unknown): string[] => (isRecord(v) && Array.isArray(v.set_flags) ? v.set_flags.filter((f): f is string => typeof f === 'string') : [])
export function written(v: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(v)) v.forEach((x) => written(x, out))
  else if (isRecord(v)) { for (const f of flagsIn(v)) out.add(f); for (const x of Object.values(v)) written(x, out) }
  return out
}
/** 裡面寫了哪些字；skip 那個鍵底下的不算 */
export function words(v: unknown, skip = '', out = new Set<string>()): Set<string> {
  if (typeof v === 'string') out.add(v)
  else if (Array.isArray(v)) v.forEach((x) => words(x, skip, out))
  else if (isRecord(v)) for (const [k, x] of Object.entries(v)) if (k !== skip) words(x, skip, out)
  return out
}
export const at = (v: unknown, path: Path): unknown => path.reduce<unknown>((x, k) => (Array.isArray(x) || isRecord(x) ? (x as Rec)[k as string] : undefined), v)
export function put(v: unknown, path: Path, x: unknown): unknown {
  if (path.length === 0) return x
  const [k, ...rest] = path as [string | number, ...Path]
  if (Array.isArray(v)) return v.map((y, i) => (i === k ? put(y, rest, x) : y))
  const next = { ...(isRecord(v) ? v : {}) }
  const inner = put(next[k], rest, x)
  if (inner === undefined) delete next[k]; else next[k] = inner
  return next
}

/** 照選項走的一步。選擇還沒有選項時，寫過的結果先留在任務點自己那一格，等第一個選項（questKind.ts） */
export const picks = (n: unknown): n is Rec & { options: unknown[] } => isRecord(n) && n.kind === 'choice' && Array.isArray(n.options) && n.options.length > 0

/**
 * 這一步做完、線還沒結束的每一種結果寫在哪裡。沒寫失敗、或失敗寫了可以再試的，失敗時這一步還開著，不算；寫了別的失敗就是做完了（quest/run.ts 的 settleNode），要算，不然失敗之後沒有下一步。
 */
export function outlets(n: unknown): Path[] {
  if (!isRecord(n)) return []
  const out: Path[] = []
  const sides = (o: unknown, path: Path): void => {
    if (!isRecord(o)) return
    if (o.goes !== 'alt') out.push([...path, 'success'])
    for (const side of ['fail', 'alt']) if (isRecord(o[side]) && !(side === 'fail' && (o.fail as Rec).retry === true)) out.push([...path, side])
  }
  if (picks(n)) n.options.forEach((o, i) => sides(o, ['options', i]))
  else sides(n, [])
  const expire = at(n, ['deadline', 'on_expire'])
  if (isRecord(expire) && expire.close === true) out.push(['deadline', 'on_expire'])
  return out.filter((p) => !(at(n, p) as Rec | undefined)?.complete)
}
export const raise = (n: unknown, path: Path, f: string): unknown => (flagsIn(at(n, path)).includes(f) ? n : put(n, [...path, 'set_flags'], [...flagsIn(at(n, path)), f]))
export function lower(n: unknown, path: Path, f: string): unknown {
  const left = flagsIn(at(n, path)).filter((x) => x !== f)
  return flagsIn(at(n, path)).includes(f) ? put(n, [...path, 'set_flags'], left.length > 0 ? left : undefined) : n
}
/** 整步裡面都不立這個旗標 */
export function without(v: unknown, f: string): unknown {
  if (Array.isArray(v)) return v.map((x) => without(x, f))
  if (!isRecord(v)) return v
  return Object.fromEntries(Object.entries(v).flatMap(([k, x]) => {
    if (k !== 'set_flags' || !Array.isArray(x)) return [[k, without(x, f)]]
    const left = x.filter((y) => y !== f)
    return left.length > 0 ? [[k, left]] : []
  }))
}
export type Gate = Partial<Record<(typeof GATE)[number], unknown>>
export const needs = (n: unknown): Rec => (isRecord(n) && isRecord(n.requires) ? n.requires : {})
export const gateOf = (n: unknown): Gate => Object.fromEntries(GATE.filter((k) => needs(n)[k] !== undefined).map((k) => [k, needs(n)[k]]))
const STORY = 'story:'
/** 一格條件裡的旗標名（story: 開頭的去掉開頭） */
export const bare = (w: string): string => (w.startsWith(STORY) ? w.slice(STORY.length) : w)
/** 第 i 步以外的步驟，條件裡讀的字（旗標去掉 story:） */
export const waitedFlags = (nodes: readonly unknown[], i: number): Set<string> => new Set(nodes.flatMap((n, j) => (j === i ? [] : [...words(needs(n))])).map(bare))
