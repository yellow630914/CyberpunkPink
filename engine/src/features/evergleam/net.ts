// L6 功能 evergleam 讀 netrun 的地圖實例（ext.net：netrun 寫、這裡只認格式）：每層的圖（順序）、每層守閘門的那一場、站在第幾層。

import type { GameState, Kernel } from '../../core'
import { isRecord } from '../../core'
import { ENEMY_KIND } from './model'

export interface NetFoeNode {
  gate?: boolean
  done?: boolean
  foes?: Array<{ id?: unknown }>
}
export interface NetInfo {
  sheets: string[]
  foes: Record<string, Record<string, NetFoeNode>>
}

/** 地圖實例的 ext.net 裡這個功能讀的那兩塊；沒有是 null。 */
export function netOf(state: Pick<GameState, 'maps'>, map: string): NetInfo | null {
  const net = state.maps.instances[map]?.ext?.net
  return netFrom(net)
}

/** 從一份 ext.net（例如草稿裡 map.open 的實例帶的）讀同樣的兩塊。 */
export function netFrom(net: unknown): NetInfo | null {
  if (!isRecord(net) || !isRecord(net.graph) || !isRecord(net.foes)) return null
  return { sheets: Object.keys(net.graph), foes: net.foes as NetInfo['foes'] }
}

/** 這一張圖是第幾層（從 0 數；不是這一趟的圖是 -1）。 */
export const layerIndexOf = (net: NetInfo | null, sheet: string): number => (net ? net.sheets.indexOf(sheet) : -1)

/** 這一層守閘門的那些遭遇節點。 */
export const guardsOf = (net: NetInfo, sheet: string): NetFoeNode[] => Object.values(net.foes[sheet] ?? {}).filter((f) => f.gate === true)

/** 這一層守閘門的都處理完了（至少有一個守著的）。 */
export const guardsDone = (net: NetInfo, sheet: string): boolean => {
  const g = guardsOf(net, sheet)
  return g.length > 0 && g.every((f) => f.done === true)
}

/** 這一層守閘門那一場放的層主：第一隻是標「主」的碎片時回傳它的 id 與標籤；不是（沒有層主）是 null。 */
export function placedLord(k: Pick<Kernel, 'content'>, net: NetInfo, sheet: string): { id: string; tag: string | null; source: string | null } | null {
  if (!k.content.hasKind(ENEMY_KIND)) return null
  for (const node of guardsOf(net, sheet)) {
    const id = node.foes?.[0]?.id
    if (typeof id !== 'string') continue
    const f = k.content.get<{ id: string; fragment?: unknown }>(ENEMY_KIND, id)?.fragment
    if (isRecord(f) && f.lord === true) return { id, tag: typeof f.tag === 'string' ? f.tag : null, source: typeof f.source === 'string' ? f.source : null }
  }
  return null
}
