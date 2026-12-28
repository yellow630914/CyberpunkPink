// 系列設計師的目錄：第一版的 designerCatalog（點名主要人物）加路數與起始裝備候選（人物階段用）。純函式。

import type { GameState } from '../../../core'
import { isRecord } from '../../../core'
import type { DesignerBlockRow, DesignerRow } from '../../../shell/ai/questDesigner'
import type { SeriesCatalog, SeriesSettings } from '../../../shell/ai/seriesDesigner'
import type { WorldView } from '../../world/types'
import { winnerOf } from '../../world/view'
import { designerCatalog } from '../catalog'
import { questSettingsOf } from './common'

const nameOf = (e: Record<string, unknown>): string => (typeof e.name === 'string' ? e.name.trim() : '')

/** npc.kit 收的那幾種（features/gear/kit.ts、features/deck/npcKit.ts），和給 AI 與玩家看的說法。設計圖給的是成品，進名冊時放進攜帶格。 */
const KIT_KINDS: ReadonlyArray<[string, (e: Record<string, unknown>) => string]> = [
  ['blueprint', (e) => (e.kind === 'weapon' ? '武器' : '裝備')],
  ['item', (e) => (e.category === 'clothing' ? '衣物' : '物品')],
  ['construct', () => '構裝，潛網者在內海用'],
]

/** 起始裝備候選：世界裡有路數的人身上的裝備（npc.kit），去重；武器在前、再來衣物與物品、構裝，各照 id 排。查不到或沒有名字的不收。 */
function kitRows(view: WorldView): DesignerRow[] {
  const ids = new Set<string>()
  for (const e of view.kinds.npc ?? []) {
    const n = winnerOf(e).entry as Record<string, unknown>
    if (!Array.isArray(n.paths) || n.paths.length === 0 || !Array.isArray(n.kit)) continue
    for (const k of n.kit) if (isRecord(k) && typeof k.id === 'string') ids.add(k.id)
  }
  return KIT_KINDS.flatMap(([kind, noteOf]) => (view.kinds[kind] ?? []).filter((e) => ids.has(e.id)).map((e) => winnerOf(e).entry as Record<string, unknown>)
    .filter((e) => nameOf(e) !== '').map((e) => ({ id: String(e.id), name: nameOf(e), note: noteOf(e) })).sort((a, b) => (a.id < b.id ? -1 : 1)))
}

/** 內海的街區（block.net_zone）多帶一格 net：那裡不發街頭的觸發點，街上的時機用不了（plan.ts 的 streetInNet）。 */
export type SeriesBlockRow = DesignerBlockRow & { net?: true }

export function seriesCatalog(view: WorldView, settings: SeriesSettings, state: GameState | null = null): SeriesCatalog {
  const base = designerCatalog(view, questSettingsOf(settings), state)
  const net = new Set((view.kinds.block ?? []).filter((e) => typeof (winnerOf(e).entry as Record<string, unknown>).net_zone === 'string').map((e) => e.id))
  return {
    ...base,
    blocks: base.blocks.map((b): SeriesBlockRow => (net.has(b.id) ? { ...b, net: true } : b)),
    paths: (view.kinds.path ?? []).map((e) => ({ id: e.id, name: nameOf(winnerOf(e).entry) || e.id, note: '' })),
    kit: kitRows(view),
  }
}
