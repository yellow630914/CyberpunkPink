// L6 功能 sites：走樓梯換層（M6-sites 第 4 項；k.grid.onSheet）。
// 換到的那一張在這份實例的 place.sheets 裡、而且這份實例就是 run.map：守備（ext.guards）換成新那一層的（其餘的鍵照原樣）、run.floor 跟著換、發一次 enter_floor。
// 「到了<層名>。」核心已經說了，這裡不重複。

import type { GridEffect, GridSheetCtx, Kernel } from '../../core'
import { clone } from '../../core'
import { enterFloor, draftOf } from './enter'
import { hazardOnEnter } from './hazard'
import { readRun, readSites, siteOf, sitesChange } from './model'

export function onSheet(k: Kernel, ctx: GridSheetCtx & { from: string }): GridEffect | void {
  const run = readRun(ctx.state)
  const place = ctx.instance.place
  if (!run || run.kind !== 'site' || run.map !== ctx.instance.id || !place || place.where !== 'site' || !place.sheets.includes(ctx.at.sheet)) return
  const site = siteOf(k, run.id)
  if (!site || ctx.at.sheet === run.floor) return
  // 層的危害（M7-world-gaps）：換層算一次；擲檢定與後果放在接著提交的一份報告（走路到這一格為止）
  const hz = hazardOnEnter(k, ctx.state, site, ctx.at.sheet)
  return {
    ...(hz ? { followUps: [draftOf(ctx.state, 'sites.hazard', hz.line ?? '這一層有東西壓著你。', hz.ok === false ? 'hazard_failed' : 'hazard', hz.changes, { timeline: hz.beats })] } : {}),
    changes: [
      { op: 'map.ext', map: run.map, value: { ...clone(ctx.instance.ext ?? {}), guards: clone(site.guards?.[ctx.at.sheet] ?? {}) } },
      sitesChange({ ...readSites(ctx.state), run: { ...run, floor: ctx.at.sheet } }),
    ],
    triggers: [enterFloor(site, ctx.at.sheet)],
  }
}
