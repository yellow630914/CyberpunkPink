// L6 功能 sites：回答掛點 director.move 的 site（M6-sites 第 8 項；dev/adr/0021 W101）。
// 事件的效果清單寫 { kind: 'move', site, floor?, at? }：導演問「誰接得了」，sites 認得 site 就回要開的活動與它的 setup。
// 載入檢查（phase check）與執行（phase run）看的都是內容：要地存在、floor 查得到（整數第幾層或圖的 id）、at 是那一層的標記。area、net 不是這裡的事（不回答）。

import type { Kernel } from '../../core'
import { isRecord } from '../../core'
import { ACTIVITY, defaultEntry, floorId, landOf, mapOfSite, sheetOfMap, siteOf } from './model'

const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0

export function answerMove(k: Kernel, move: Record<string, unknown>): { kind: string; setup: Record<string, unknown> } | string | void {
  if (move.site === undefined || move.block !== undefined) return
  if (!isText(move.site)) return 'site 要是要地的 id'
  const site = siteOf(k, move.site)
  if (!site) return `查不到要地 ${move.site}（內容種類 site）`
  const setup: Record<string, unknown> = { site: site.id }
  let floor = landOf(site, defaultEntry(site)).floor
  if (move.floor !== undefined) {
    const f = floorId(site, move.floor)
    if (!f) return `要地 ${site.id} 沒有「${String(move.floor)}」這一層（共 ${site.floors.length} 層：${site.floors.map((x) => x.id).join('、')}）`
    floor = f
    setup.floor = f
  }
  if (move.at !== undefined) {
    if (!isText(move.at)) return 'at 要是標記的 id'
    const map = mapOfSite(k, site)
    if (map && !(sheetOfMap(map, floor)?.cells ?? []).some((m) => m.id === move.at)) return `要地 ${site.id} 的 ${floor} 上沒有標記 ${move.at}`
    setup.at = move.at
  }
  return isRecord(setup) ? { kind: ACTIVITY, setup } : undefined
}
