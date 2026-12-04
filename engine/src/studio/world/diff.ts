// studio/world：差異（UI 15.2「和內建比較」）。玩家的包裡覆寫的那一筆和前面的版本（基本世界或前面的包）逐欄的差別；「還原」回到前面的版本的值。
// 比的是 JSON 值：物件逐鍵、陣列逐一（每一格比）、其餘整個值；鍵的順序不算差別。純函式。

import type { ContentEntry } from '../../core'
import { clone, isRecord } from '../../core'
import type { PathKey } from '../schema'
import { pathText, valueAt, withValue } from '../schema'
import type { EntryStatus, WorldView } from './types'
import { findEntry } from './view'

export interface FieldChange {
  /** 欄位的位置（`options[1].text`；整筆是空字串） */
  path: string
  at: PathKey[]
  /** added：前面的版本沒有、這一筆有；removed：前面有、這一筆沒寫；changed：兩邊都有、值不同 */
  op: 'added' | 'removed' | 'changed'
  before?: unknown
  after?: unknown
}

/** 兩個 JSON 值深度相等（物件不看鍵的順序；undefined 的鍵當沒寫）。 */
export function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => sameJson(x, b[i]))
  if (isRecord(a)) {
    if (!isRecord(b)) return false
    const keys = new Set([...Object.keys(a), ...Object.keys(b)])
    for (const k of keys) if (!sameJson(a[k], b[k])) return false
    return true
  }
  return false
}

/** 逐欄比：before 是前面的版本，after 是這一筆。回傳每一處不同；完全相同是空陣列。 */
export function diffEntries(before: unknown, after: unknown): FieldChange[] {
  const out: FieldChange[] = []
  const go = (b: unknown, a: unknown, at: PathKey[]): void => {
    if (sameJson(b, a)) return
    if (isRecord(b) && isRecord(a)) {
      const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])]
      for (const k of keys) {
        if (b[k] === undefined && a[k] !== undefined) out.push({ path: pathText([...at, k]), at: [...at, k], op: 'added', after: clone(a[k]) })
        else if (b[k] !== undefined && a[k] === undefined) out.push({ path: pathText([...at, k]), at: [...at, k], op: 'removed', before: clone(b[k]) })
        else go(b[k], a[k], [...at, k])
      }
      return
    }
    if (Array.isArray(b) && Array.isArray(a)) {
      const n = Math.max(a.length, b.length)
      for (let i = 0; i < n; i++) {
        if (i >= b.length) out.push({ path: pathText([...at, i]), at: [...at, i], op: 'added', after: clone(a[i]) })
        else if (i >= a.length) out.push({ path: pathText([...at, i]), at: [...at, i], op: 'removed', before: clone(b[i]) })
        else go(b[i], a[i], [...at, i])
      }
      return
    }
    out.push({ path: pathText(at), at, op: 'changed', before: clone(b), after: clone(a) })
  }
  go(before, after, [])
  return out
}

export interface OverrideDiff {
  kind: string
  id: string
  /** 這個包寫的是新增（前面沒有這一筆）、覆寫、還是這個包根本沒寫它 */
  status: EntryStatus | 'absent'
  /** 前面的版本（基本世界或前面的包）；新增時沒有 */
  base?: ContentEntry
  /** 前面的版本來自哪個包 */
  basePack?: string
  /** 這個包的版本 */
  mine?: ContentEntry
  /** 逐欄的差別（沒有 base 時是空的） */
  changes: FieldChange[]
  /** 和前面的版本完全一樣（這個覆寫沒有改任何東西，可以還原掉） */
  same: boolean
}

/** 玩家的包（packId）裡覆寫的那一筆和它前面的版本逐欄比。世界裡沒有這一筆、或這個包沒有寫它，status 是 absent。 */
export function diffAgainstBase(view: WorldView, packId: string, kind: string, id: string): OverrideDiff {
  const e = findEntry(view, kind, id)
  const at = e ? e.layers.findIndex((l) => l.pack === packId) : -1
  if (!e || at < 0) return { kind, id, status: 'absent', changes: [], same: false }
  const mine = e.layers[at]!
  const before = at > 0 ? e.layers[at - 1]! : undefined
  if (!before) return { kind, id, status: mine.status, mine: mine.entry, changes: [], same: false }
  const changes = diffEntries(before.entry, mine.entry)
  return { kind, id, status: mine.status, base: before.entry, basePack: before.pack, mine: mine.entry, changes, same: changes.length === 0 }
}

/**
 * 「還原」一個欄位：把這一筆（mine）那一格換回前面的版本（base）的值；前面沒有那一格就拿掉。回傳新的一筆，不改傳進來的。
 * 整筆還原用 dropEntry（view.ts；把覆寫從包裡拿掉，回到前面的版本）。
 */
export function revertField(mine: ContentEntry, base: ContentEntry, at: readonly PathKey[]): ContentEntry {
  let cur: unknown = base
  for (const k of at) {
    if (typeof k === 'number') cur = Array.isArray(cur) ? cur[k] : undefined
    else cur = isRecord(cur) ? cur[k] : undefined
    if (cur === undefined) break
  }
  const last = at[at.length - 1]
  if (cur === undefined && typeof last === 'number') {
    // 前面的版本沒有這一格陣列的項目：把它從陣列拿掉（不留空洞）
    const parent = valueAt(mine, at.slice(0, -1))
    if (Array.isArray(parent)) return withValue(mine, at.slice(0, -1), parent.filter((_, i) => i !== last))
  }
  return withValue(mine, at, cur)
}
