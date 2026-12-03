// L6 功能 quest：互斥與可錯過（M6-quest-run；DATA 14.2 的 exclusive、missable；14.5「互斥與可錯過」；dev/adr/0021 W29）。
// 照資料靜態算：一個選項（或任務點）「會立起的旗標」是它的 success、fail、alt、extra 的 set_flags 聯集（含效果 flag 寫的 story: 旗標）；
// 其中任一個在 exclusive 組裡被別的旗標佔掉、或被 missable.closed_by 關掉，這個選項不出現；任務點全部的選項都不出現（或任務點自己的旗標被關、或 missable 直接關它），任務點就是 closed。
// 純函式，只讀狀態與資料。

import type { GameState } from '../../core'
import { isRecord } from '../../core'
import type { CompiledNode, CompiledOption } from './nodes'
import type { QuestEntry } from './model'
import { storyFlag } from './model'

const flagOn = (state: Pick<GameState, 'flags'>, name: string): boolean => {
  const v = state.flags[storyFlag(name)]
  return v !== undefined && v !== null && v !== false
}

const textList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

/** 這條線的互斥組（壞的略過）。 */
export const exclusiveGroups = (entry: Pick<QuestEntry, 'exclusive'>): string[][] => (Array.isArray(entry.exclusive) ? entry.exclusive.map(textList).filter((g) => g.length > 1) : [])

/** 可錯過的寫法：`{ flag, closed_by }`（關掉會立起 flag 的）或 `{ node, closed_by }`（直接關掉一個任務點）。 */
function missables(entry: Pick<QuestEntry, 'missable'>): Array<{ flag?: string; node?: string; closed_by: string[] }> {
  if (!Array.isArray(entry.missable)) return []
  return entry.missable.filter(isRecord).map((m) => ({
    ...(typeof m.flag === 'string' ? { flag: m.flag } : {}), ...(typeof m.node === 'string' ? { node: m.node } : {}), closed_by: textList(m.closed_by),
  }))
}

/**
 * 現在已經永遠立不起來的旗標：互斥組裡有人立起了，同組其他的都立不起來（立起來的那一個自己不算）；
 * missable 寫了 flag 的，closed_by 任一個立起來之後，那個 flag 立不起來。
 */
export function blockedFlags(entry: Pick<QuestEntry, 'exclusive' | 'missable'>, state: Pick<GameState, 'flags'>): Set<string> {
  const out = new Set<string>()
  for (const group of exclusiveGroups(entry)) {
    if (!group.some((f) => flagOn(state, f))) continue
    for (const f of group) if (!flagOn(state, f)) out.add(f)
  }
  for (const m of missables(entry)) if (m.flag !== undefined && m.closed_by.some((f) => flagOn(state, f))) out.add(m.flag)
  return out
}

/** 一個選項被關掉了嗎（它會立起的旗標有任一個立不起來）。 */
export const optionBlocked = (o: Pick<CompiledOption, 'flags'>, blocked: ReadonlySet<string>): boolean => o.flags.some((f) => blocked.has(f))

/**
 * 一個任務點被關掉了嗎：missable 寫 node 直接關它；choice 看全部的選項都被關；其餘看它自己會立起的旗標有沒有任一個被關。
 * 沒有旗標的任務點不會被互斥關掉。
 */
export function nodeBlocked(entry: Pick<QuestEntry, 'missable'>, c: Pick<CompiledNode, 'id' | 'kind' | 'options' | 'flags'>, state: Pick<GameState, 'flags'>, blocked: ReadonlySet<string>): boolean {
  if (missables(entry).some((m) => m.node === c.id && m.closed_by.some((f) => flagOn(state, f)))) return true
  if (c.kind === 'choice') return c.options.length > 0 && c.options.every((o) => optionBlocked(o, blocked))
  return c.flags.some((f) => blocked.has(f))
}
