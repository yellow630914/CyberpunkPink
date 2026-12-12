// L6 功能 wreck：報告的地名（掛點 report.where；0im ②；dev/adr/0116）。純函式，不改狀態。
//
// 過礁與沉船帶期間，state.location 還是走進網內之前的接入點（內海・鯨落・蚌殼市的老攤），日誌每一則照它寫就說成人還在老攤。
// 這裡回答牆外的地名，寫法和畫面的狀態列一樣（ui/src/lib/netPlace.ts）：
//   沉船帶（開了這一趟就算，含還沒進來與正在收尾）  ['沉船帶', '船名・這一層']（例 ['沉船帶', '無名的船・甲板']）
//   暗礁的通路                                        ['暗礁', '通路']；回程 ['暗礁', '回程']
// 船名與層名是規則表 wreck_rule.ship 的 name、layers（原樣照抄）；這一層看站的圖是這一趟地圖的第幾張（不在這一趟的地圖上算第一層）。

import type { GameState, Kernel, ReportWhereAnswer } from '../../core'
import { instanceDef } from '../../core'
import type { Ship } from './model'
import { readWreck, wreckRules } from './model'

/** 掛點 report.where 的順序：暗礁（委託的現實副本 10 之內、沉船帶 25 之外）。 */
export const REEF_WHERE_RANK = 20
/** 掛點 report.where 的順序：沉船帶（暗礁 20 之內、深海 30 之外）。 */
export const WRECK_WHERE_RANK = 25

/** 站在這一趟的地圖的第幾張（從 0 起）；不在這一趟的地圖上（還沒進來、地圖已經收掉）是 0。wreckView 的「這一層」也用它。 */
export function shipLayerIndex(k: Kernel, state: GameState, ship: Pick<Ship, 'map'>): number {
  const at = state.maps.at
  const inst = ship.map ? state.maps.instances[ship.map] : undefined
  const sheets = inst ? instanceDef(k, inst)?.sheets ?? [] : []
  return at && at.map === ship.map ? Math.max(0, sheets.findIndex((s) => s.id === at.sheet)) : 0
}

export function reportWhere(k: Kernel, state: GameState): ReportWhereAnswer | undefined {
  const w = readWreck(state)
  if (w.ship) {
    const ship = wreckRules(k).ship
    const layer = ship.layers[shipLayerIndex(k, state, w.ship)]
    return { rank: WRECK_WHERE_RANK, label: ['沉船帶', layer ? `${ship.name}・${layer}` : ship.name] }
  }
  if (w.passage) return { rank: REEF_WHERE_RANK, label: ['暗礁', w.passage.back ? '回程' : '通路'] }
  return undefined
}
