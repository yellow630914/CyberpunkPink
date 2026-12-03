// L6 功能 colony 的共用小件：報告草稿、站在哪、入口。visit.ts（四軸群落）與 ferry.ts（渡口）都用，放在這裡避免兩邊互相 import。

import type { Change, GameState, GridCtx, Kernel, MarkerDef, ReportDraft } from '../../core'
import { clone, gridHere } from '../../core'
import type { ColonySite, Visit } from './model'
import { colonyById, readVisit } from './model'

/** 一份報告草稿（kind netrun，和潛入、網內、深海的報告同一個種類）。 */
export function draftOf(state: GameState, action: string, result: string, summary: string, changes: Change[], o: Partial<Pick<ReportDraft, 'triggers' | 'launch' | 'timeline'>> = {}): ReportDraft {
  return {
    kind: 'netrun', action, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
    timeline: o.timeline?.length ? o.timeline : [{ layer: 'net', ...(state.pc ? { actor: state.pc } : {}), text: summary, tag: action }],
    changes, outcome: { result, summary }, narration: { results: [summary] }, ...(o.triggers?.length ? { triggers: o.triggers } : {}), ...(o.launch?.length ? { launch: o.launch } : {}),
  }
}

export interface Standing {
  visit: Visit
  site: ColonySite
  ctx: NonNullable<ReturnType<typeof gridHere>>
  marker: MarkerDef | undefined
}

/** 現在站在這一次造訪的群落地圖上：visit、群落、格子與那一格的標記；不在（沒有 visit、人在網內的一趟裡）是 null。 */
export function standing(k: Kernel, state: GameState): Standing | null {
  const visit = readVisit(state)
  const g = gridHere(k, state)
  if (!visit || !g || g.at.map !== visit.map) return null
  const site = colonyById(k, visit.site)
  if (!site) return null
  return { visit, site, ctx: g, marker: g.sheet.markerAt(g.at.x, g.at.y) }
}

/** 站的這一格是不是入口：群落地圖第一張圖的 E。 */
export function isEntrance(ctx: Pick<GridCtx, 'map' | 'at'>, marker: MarkerDef | undefined): boolean {
  return !!marker && marker.mark === 'E' && ctx.at.sheet === ctx.map.sheets[0]?.id
}

/** 標記上的資料慣例欄位（rogue_spot、colony_rest、colony_stall 寫 true）。 */
export const markFlag = (marker: MarkerDef | undefined, key: string): boolean => !!marker && (marker as unknown as Record<string, unknown>)[key] === true
