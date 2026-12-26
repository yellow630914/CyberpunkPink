// 系列設計師的目錄：第一版的 designerCatalog（點名主要人物）加路數與起始裝備候選（人物階段用；SD-8）。純函式。

import type { GameState } from '../../../core'
import { isRecord } from '../../../core'
import type { DesignerRow } from '../../../shell/ai/questDesigner'
import type { SeriesCatalog, SeriesSettings } from '../../../shell/ai/seriesDesigner'
import type { WorldView } from '../../world/types'
import { winnerOf } from '../../world/view'
import { designerCatalog } from '../catalog'
import { questSettingsOf } from './common'

const nameOf = (e: Record<string, unknown>): string => (typeof e.name === 'string' ? e.name.trim() : '')

/** 起始裝備候選：世界裡有路數的人身上的裝備（kit），去重、照 id 排；查不到或沒有名字的不收。 */
function kitRows(view: WorldView): DesignerRow[] {
  const names = new Map((view.kinds.item ?? []).map((e) => [e.id, nameOf(winnerOf(e).entry)]))
  const ids = new Set<string>()
  for (const e of view.kinds.npc ?? []) {
    const n = winnerOf(e).entry as Record<string, unknown>
    if (!Array.isArray(n.paths) || n.paths.length === 0 || !Array.isArray(n.kit)) continue
    for (const k of n.kit) if (isRecord(k) && typeof k.id === 'string') ids.add(k.id)
  }
  return [...ids].sort().flatMap((id) => (names.get(id) ? [{ id, name: names.get(id)!, note: '' }] : []))
}

export function seriesCatalog(view: WorldView, settings: SeriesSettings, state: GameState | null = null): SeriesCatalog {
  return {
    ...designerCatalog(view, questSettingsOf(settings), state),
    paths: (view.kinds.path ?? []).map((e) => ({ id: e.id, name: nameOf(winnerOf(e).entry) || e.id, note: '' })),
    kit: kitRows(view),
  }
}
