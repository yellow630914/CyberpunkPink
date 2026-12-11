// L6 功能 colony：報告的地名（掛點 report.where；0im ②；dev/adr/0116）。純函式，不改狀態。
//
// 人在群落的地圖上時，state.location 還是走進網內之前的接入點（內海・鯨落・蚌殼市的老攤），日誌每一則照它寫就說成人還在老攤。
// 這裡回答群落的地名，寫法和畫面的狀態列一樣（ui/src/lib/netPlace.ts）：無燈海 ['深海', 名字]，渡口與四軸的群落 ['牆外', 名字]。
// 名字是內容的 colony.name（查不到用 net_site 的 name、再查不到用 id），原樣照抄。從群落走出去的網內一趟裡（visit.out）不回答：那一趟照它自己的地點寫。

import type { GameState, Kernel, ReportWhereAnswer } from '../../core'
import { colonyById, readVisit } from './model'

/** 掛點 report.where 的順序：群落（深海 30 之內：從深海三選一走進群落時，深海那一趟還在也寫群落）。 */
export const WHERE_RANK = 40

export function reportWhere(k: Kernel, state: GameState): ReportWhereAnswer | undefined {
  const v = readVisit(state)
  if (!v || v.out) return undefined
  const site = colonyById(k, v.site)
  const name = site?.colony.name ?? site?.name ?? v.site
  return { rank: WHERE_RANK, label: [v.deep === true || site?.colony.deep === true ? '深海' : '牆外', name] }
}
