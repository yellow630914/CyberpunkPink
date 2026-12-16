// L6 功能 series 的視圖（純函式，只讀）：備忘錄的系列頁。
// 規格：dev/work/0cs-3-series.md「介面（0cs 第 0 波定）」第 2 點。

import type { GameState, Kernel } from '../../core'
import type { MemberStatus, SeriesEntry, SeriesKind } from './model'
import { isText, seriesDefs } from './model'
import { memberName, memberStatus, seriesDone, seriesVisible } from './status'

export interface SeriesMemberRow {
  type: string
  id: string
  name: string
  status: MemberStatus
}

export interface SeriesSectionRow {
  title: string
  line?: string
  members: SeriesMemberRow[]
}

export interface SeriesRow {
  id: string
  name: string
  kind: SeriesKind
  summary: string
  sections: SeriesSectionRow[]
  done: boolean
}

const OTHER = '其他'

function rowOf(k: Kernel, state: GameState, def: SeriesEntry): SeriesRow {
  const listed = new Map<string, SeriesMemberRow>()
  for (const m of def.members) {
    const status = memberStatus(k, state, def, m)
    if (status !== null) listed.set(m.id, { type: m.type, id: m.id, name: memberName(k, m), status })
  }
  const sections: SeriesSectionRow[] = []
  if (def.sections && def.sections.length > 0) {
    const used = new Set<string>()
    def.sections.forEach((s, i) => {
      const members = s.members.flatMap((id) => (listed.has(id) && !used.has(id) ? [listed.get(id)!] : []))
      for (const m of members) used.add(m.id)
      const line = def.journal?.sections?.[i]
      if (members.length > 0) sections.push({ title: s.title, ...(isText(line) ? { line } : {}), members })
    })
    const rest = [...listed.values()].filter((m) => !used.has(m.id))
    if (rest.length > 0) sections.push({ title: OTHER, members: rest })
  } else if (listed.size > 0) {
    sections.push({ title: def.journal?.title ?? def.name ?? def.id, members: [...listed.values()] })
  }
  return { id: def.id, name: def.name ?? def.id, kind: def.kind, summary: def.journal?.summary ?? '', sections, done: seriesDone(k, state, def) }
}

/** 備忘錄的系列頁：照種類分組（沒有的種類沒有鍵）；還沒可見的不列、還沒開始的成員不列、沒有成員可列的那一段不列。 */
export function seriesLog(k: Kernel, state: GameState): Record<SeriesKind, SeriesRow[]> {
  const out: Partial<Record<SeriesKind, SeriesRow[]>> = {}
  for (const def of seriesDefs(k)) {
    if (!seriesVisible(k, state, def)) continue
    ;(out[def.kind] ??= []).push(rowOf(k, state, def))
  }
  return out as Record<SeriesKind, SeriesRow[]>
}
