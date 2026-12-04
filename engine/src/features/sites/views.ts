// L6 功能 sites：給畫面的視圖（M6-sites 第 10 項）。只讀狀態，不改任何東西。

import type { GameState, Kernel, SheetDef } from '../../core'
import { Sheet, gridHere, placeOf } from '../../core'
import { entryBlock } from './enter'
import { floorName, isStreetFrom, landOf, mapOfSite, markersScan, readRun, sheetOfMap, siteOf, sitesOf } from './model'

/**
 * 地圖上的一個標記（M6 收尾修正批庚 7；M7-gaps-feature 第 1 項）：id、標記種類、座標，加上畫面要的名稱、用過沒、圖例的種類。
 * 這一層的每一個標記都列；還沒走過、看過的只給 mark: 'unknown'、kind: 'unknown'、used: false，沒有 name（不洩漏是什麼）。
 */
export interface MarkerView {
  id: string
  mark: string
  at: { x: number; y: number }
  /** 格子定義裡寫的名字（沒看過的不給） */
  name?: string
  /** 這一層的格子狀態 cells["x,y"].used（沒看過的是 false） */
  used: boolean
  /** 圖例的種類（entry、cache、trap……；這一格在圖例裡是什麼）；沒看過的是 'unknown' */
  kind: string
}

/**
 * 一層的標記清單：照由上到下、由左到右的順序；seen 是這一層看過的格子（核心的 sheetState.seen，每列一個 '0'／'1' 字串）；
 * cells 是這一層的格子狀態（核心的 sheetState.cells，記 used）；sheet 是這一層的 Sheet（沒給就自己用 def 建一個，查圖例的種類用）。
 */
export function markersOfSheet(def: SheetDef, seen: readonly string[] | undefined, cells?: Readonly<Record<string, { used?: boolean }>>, sheet?: Sheet): MarkerView[] {
  let sh = sheet
  const kindAt = (x: number, y: number): string => {
    try { return (sh ??= new Sheet(def)).kindAt(x, y) } catch { return 'floor' }
  }
  return markersScan(def).map((m): MarkerView => {
    const at = { x: m.at[0], y: m.at[1] }
    if (seen?.[m.at[1]]?.[m.at[0]] !== '1') return { id: m.id, mark: 'unknown', at, used: false, kind: 'unknown' }
    return { id: m.id, mark: m.mark, at, name: m.name, used: cells?.[`${m.at[0]},${m.at[1]}`]?.used === true, kind: kindAt(m.at[0], m.at[1]) }
  })
}

export interface SiteView {
  site: { id: string; name: string; district: string; grade: number; owner?: string }
  /** 第幾層（從 1 起）、共幾層、那一層的 id 與名字 */
  floor: { index: number; count: number; id: string; name: string }
  /** 這一層的入口（站著離開的位置）：入口 id、名字、標記 id 與座標 */
  entries: Array<{ id: string; name: string; marker: string; at: [number, number] | null }>
  /** 現在站著的標記 */
  standing: string | null
  /** 這一層所有的標記（沒看過的 mark 是 'unknown'） */
  markers: MarkerView[]
  /** 進來的總分鐘 */
  since: number
}

/** 現在在哪一處要地、第幾層（不在要地裡是 null）。 */
export function siteView(k: Kernel, state: GameState): SiteView | null {
  const run = readRun(state)
  const here = placeOf(state)
  const site = run && run.kind === 'site' ? siteOf(k, run.id) : null
  if (!run || !site || !here || here.where !== 'site' || here.id !== site.id) return null
  const map = mapOfSite(k, site)
  const def = map ? sheetOfMap(map, here.sheet) : undefined
  const entries = site.entries.flatMap((e) => {
    const land = landOf(site, e)
    if (land.floor !== here.sheet) return []
    const m = def?.cells?.find((c) => c.id === land.at)
    return [{ id: e.id, name: e.name, marker: land.at, at: m ? ([m.at[0], m.at[1]] as [number, number]) : null }]
  })
  const g = gridHere(k, state)
  const sheetDef = g?.sheet.def ?? def
  const standing = g?.sheet.markerAt(g.at.x, g.at.y)?.id ?? null
  return {
    site: { id: site.id, name: site.name, district: site.district, grade: site.grade, ...(site.owner !== undefined ? { owner: site.owner } : {}) },
    floor: { index: here.floor, count: site.floors.length, id: here.sheet, name: floorName(k, site, here.sheet) },
    entries, standing, markers: sheetDef ? markersOfSheet(sheetDef, g?.sheetState.seen, g?.sheetState.cells, g?.sheet) : [], since: run.since,
  }
}

export interface SiteEntryRow {
  site: string
  siteName: string
  entry: string
  name: string
  /** 進不去的原因（一句完整的話）；進得去是 null */
  block: string | null
}

/** 站在街上某個設施時，這裡的要地入口與灰掉的原因（畫面也可以直接讀 usesOf）。 */
export function siteEntries(k: Kernel, state: GameState): SiteEntryRow[] {
  const { block, facility } = state.location
  if (!block || !facility) return []
  return sitesOf(k).flatMap((s) =>
    s.entries
      .filter((e) => isStreetFrom(e.from) && e.from.block === block && e.from.facility === facility)
      .map((e) => ({ site: s.id, siteName: s.name, entry: e.id, name: e.name, block: entryBlock(k, state, e) })),
  )
}
