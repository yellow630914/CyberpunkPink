// L6 功能：探索的守衛（一組一組、每個成員一個位置；SITES 12.5 節「守衛」；dev/adr/0111 第四節）。
//
// 一組守衛（ext.guards 的一筆）有好幾個成員，每個成員站在一個 G 上；那個 G 有巡邏路線的照路線走，位置存在地圖實例這張圖頁的 movers[<G 的 id>]。
// 這個檔只管「誰在哪、還在不在」，不管視線與遭遇（那是 walk.ts）。

import type { GameState, GridCtx, MarkerDef, SheetDef, SpecialMapEntry } from '../../core'
import { Sheet, pointKey } from '../../core'
import type { Ext, Group } from './ext'
import { groupsOf, isRec } from './ext'
import type { Mover, Patrol, Pt } from './sight'
import { patrolOf } from './sight'

const toPt = (m: unknown): Pt | undefined => (Array.isArray(m) && m.length === 2 && m.every((n) => Number.isInteger(n)) ? [m[0] as number, m[1] as number] : undefined)

/** 讀存檔裡一個守衛的巡邏狀態；壞掉的當沒有。 */
export function moverOf(raw: unknown): Mover | undefined {
  if (!isRec(raw)) return undefined
  const at = toPt(raw.at)
  if (!at || !Number.isInteger(raw.leg)) return undefined
  return { at, leg: raw.leg as number, ...(raw.gone === true ? { gone: true } : {}) }
}

/** 一張圖頁上一個成員：標記、位置、有沒有被打倒。patrol 要用時才算（patrolOf 要走一次路）。 */
export interface RawUnit {
  group: Group
  post: string
  count: number
  marker: MarkerDef
  sheetId: string
  /** 現在站的格子：巡邏的人走到哪、站崗的人在崗位 */
  at: Pt
  gone: boolean
}

/** 這張圖頁上每一個成員在哪、還在不在（便宜：不算巡邏路線，走格規則每一格都會問）。 */
export function rawUnitsOn(state: GameState, mapId: string, sheetId: string, def: SheetDef, ext: Ext): RawUnit[] {
  const sheetState = state.maps.instances[mapId]?.sheets[sheetId]
  const out: RawUnit[] = []
  const markers = (def.cells ?? []).filter((m) => m.mark === 'G')
  if (!markers.length) return out
  for (const group of groupsOf(ext)) {
    for (const member of group.members) {
      const marker = markers.find((m) => m.id === member.post)
      if (!marker) continue
      const mover = moverOf(sheetState?.movers?.[marker.id])
      const used = sheetState?.cells?.[pointKey(marker.at[0], marker.at[1])]?.used === true
      out.push({ group, post: member.post, count: member.count, marker, sheetId, at: mover?.at ?? [marker.at[0], marker.at[1]], gone: mover?.gone === true || used })
    }
  }
  return out
}

/** 成員加上巡邏路線與走到哪（walk 與視圖用）。 */
export interface Unit extends RawUnit {
  patrol: Patrol | null
  mover: Mover | undefined
}

/** 這一張圖頁的每一個成員（含打倒的）：站崗或巡邏、現在的位置。 */
export function unitsOn(state: GameState, mapId: string, sheet: Sheet, sheetId: string, ext: Ext): Unit[] {
  const sheetState = state.maps.instances[mapId]?.sheets[sheetId]
  return rawUnitsOn(state, mapId, sheetId, sheet.def, ext).map((u) => {
    const patrol = patrolOf(sheet, u.marker.id, u.marker.at, ext.patrol_half === true)
    const mover = moverOf(sheetState?.movers?.[u.marker.id])
    return { ...u, patrol, mover }
  })
}

/** 這張地圖實例的圖頁清單（照順序）：實例的 place.sheets，沒有就是定義的全部。 */
export function sheetsOf(map: SpecialMapEntry, state: GameState, mapId: string): SheetDef[] {
  const ids = state.maps.instances[mapId]?.place?.sheets
  const all = map.sheets
  if (!ids?.length) return all
  const picked = ids.map((id) => all.find((s) => s.id === id)).filter((s): s is SheetDef => !!s)
  return picked.length ? picked : all
}

/**
 * 一個成員站在哪一張圖頁：prefer（人現在站的那一張、或開戰時的那一張）有這個 G 就用它，否則是實例的圖頁清單裡第一張有的；都沒有是 undefined。
 * （暫定：一份地圖裡兩張圖頁用同一個 G 的 id 時，一組裡的成員只算在一張上。）
 */
export function sheetOfPost(map: SpecialMapEntry, state: GameState, mapId: string, post: string, prefer?: string): { def: SheetDef; marker: MarkerDef } | undefined {
  const has = (d: SheetDef): MarkerDef | undefined => (d.cells ?? []).find((m) => m.mark === 'G' && m.id === post)
  const list = sheetsOf(map, state, mapId)
  const first = prefer !== undefined ? list.find((d) => d.id === prefer) : undefined
  if (first) {
    const m = has(first)
    if (m) return { def: first, marker: m }
  }
  for (const d of list) {
    const m = has(d)
    if (m) return { def: d, marker: m }
  }
  return undefined
}

/** 給畫面看的勢力：沒有勢力（none）是 null。戰鬥的 origin.faction 照原本寫（none 是明說沒有勢力，和沒寫不一樣）。 */
export const factionShown = (g: Group): string | null => (g.faction === undefined || g.faction === 'none' ? null : g.faction)
/** 一組的名字：寫了用它，沒寫用成員站的崗位的名字。 */
export const groupName = (g: Group, marker?: MarkerDef): string => g.name ?? marker?.name ?? g.id

/** 走格規則要用的：這一格站著哪一組的人（沒有是 undefined）。 */
export function blockerAt(ctx: GridCtx, ext: Ext, x: number, y: number): RawUnit | undefined {
  if (!isRec(ext.guards)) return undefined
  return rawUnitsOn(ctx.state, ctx.at.map, ctx.at.sheet, ctx.sheet.def, ext).find((u) => !u.gone && u.at[0] === x && u.at[1] === y)
}
