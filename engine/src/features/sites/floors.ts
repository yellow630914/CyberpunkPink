// L6 功能 sites：走樓梯換層（M6-sites 第 4 項；k.grid.onSheet）。
// 換到的那一張在這份實例的 place.sheets 裡、而且這份實例就是 run.map：守備（ext.guards）換成新那一層的（其餘的鍵照原樣）、run.floor 跟著換、發一次 enter_floor。
// 「到了<層名>。」核心已經說了，這裡不重複。

import type { GridEffect, GridSheetCtx, Kernel } from '../../core'
import { clone } from '../../core'
import { enterFloor } from './enter'
import { readRun, readSites, siteOf, sitesChange } from './model'

export function onSheet(k: Kernel, ctx: GridSheetCtx & { from: string }): GridEffect | void {
  const run = readRun(ctx.state)
  const place = ctx.instance.place
  if (!run || run.kind !== 'site' || run.map !== ctx.instance.id || !place || place.where !== 'site' || !place.sheets.includes(ctx.at.sheet)) return
  const site = siteOf(k, run.id)
  if (!site || ctx.at.sheet === run.floor) return
  return {
    changes: [
      { op: 'map.ext', map: run.map, value: { ...clone(ctx.instance.ext ?? {}), guards: clone(site.guards?.[ctx.at.sheet] ?? {}) } },
      sitesChange({ ...readSites(ctx.state), run: { ...run, floor: ctx.at.sheet } }),
    ],
    triggers: [enterFloor(site, ctx.at.sheet)],
  }
}
