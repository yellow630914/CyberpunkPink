// L6 功能 colony：走進群落、回海流、往固定子網的路、網內的一趟走完之後放回入口（dev/work/M6-colony.md 第 1～3 項與「總指揮補充」；dev/adr/0021 W80、W97、W111）。
//
// 全部是純函式：讀狀態、回傳報告草稿。要開別的活動（固定子網）寫在草稿的 launch 上，外殼照順序開。
// 群落是一個地點：開地圖時給 place { where: 'net', id: <net_site 的 id> }（核心的 placeOf／placeMatch 認它）。

import type { Change, ContentEntry, GameState, GridCtx, GridPos, GridUse, Kernel, MarkerDef, Origin, Report, ReportDraft } from '../../core'
import { ActionBlocked, attachActivityEnd, clone, closeMap, endActivity, gridHere, isRecord, openMap, toMinutes } from '../../core'
import type { Axis, ColonySite, Visit } from './model'
import {
  ACTIONS, ACTIVITY, ACT_NETRUN, AXIS_NAME, BUSY, NET_MAP_KIND, OWNER, TRIGGER, USES, axisOf, colonyChange, colonyOfAxis, colonyRules, isText, nameOf, partyIds, readColony, readVisit,
} from './model'
import { mapOfColony } from './doors'

/** 一份報告草稿（kind netrun，和潛入、網內、深海的報告同一個種類）。 */
function draftOf(state: GameState, action: string, result: string, summary: string, changes: Change[], o: Pick<ReportDraft, 'triggers' | 'launch'> = {}): ReportDraft {
  return {
    kind: 'netrun', action, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
    timeline: [{ layer: 'net', ...(state.pc ? { actor: state.pc } : {}), text: summary, tag: action }],
    changes, outcome: { result, summary }, narration: { results: [summary] }, ...(o.triggers?.length ? { triggers: o.triggers } : {}), ...(o.launch?.length ? { launch: o.launch } : {}),
  }
}

// ---- 走進群落 ----

export interface ColonySetup {
  axis: Axis
  back: 'deep'
}

function parseSetup(raw: unknown): ColonySetup {
  if (!isRecord(raw)) throw new ActionBlocked("要去哪一個群落？（setup 要寫 { axis, back: 'deep' }）")
  const axis = axisOf(raw.axis)
  if (!axis) throw new ActionBlocked('要去哪一軸的群落？（setup.axis 要是 relation、sense、body、look 其中一個）')
  if (raw.back !== 'deep') throw new ActionBlocked("群落只能從深海走過去（setup.back 要是 'deep'）。")
  return { axis, back: 'deep' }
}

/** 隊上沉溺不到 enter_sink 的人（W80）。 */
export function lackingOf(k: Kernel, state: GameState): string[] {
  const min = colonyRules(k).enter_sink
  return partyIds(state).filter((id) => (state.actors[id]?.sink ?? 0) < min)
}

/** 這一軸現在去得了群落嗎：擋住的原因（一句完整的話）；去得了是 null。 */
export function enterBlock(k: Kernel, state: GameState, axis: Axis): string | null {
  if (readVisit(state)) return '你已經在群落裡了。'
  if (state.battle) return BUSY
  if (!colonyOfAxis(k, axis)) return `${AXIS_NAME[axis]}這一軸旁邊沒有群落。`
  const lacking = lackingOf(k, state)
  if (lacking.length) return `${lacking.map((id) => nameOf(state, id)).join('、')}還不想過去。`
  return null
}

/** 活動 colony 的開始：開那一張地圖、站在入口、記 visit、發觸發點 colony（W82）。不成立丟 ActionBlocked。 */
export function startDraft(k: Kernel, state: GameState, rawSetup: unknown, origin: Origin): ReportDraft {
  const { axis } = parseSetup(rawSetup)
  const why = enterBlock(k, state, axis)
  if (why) throw new ActionBlocked(why)
  const site = colonyOfAxis(k, axis)!
  const map = mapOfColony(k, site)
  if (!map) throw new ActionBlocked(`${site.colony.name}的地圖現在打不開。`)
  let opened: ReturnType<typeof openMap>
  try {
    opened = openMap(k, state, map.id, { owner: `${OWNER}:${site.id}`, place: { where: 'net', id: site.id } })
  } catch (e) {
    throw new ActionBlocked(`${site.colony.name}的地圖現在打不開（${(e as Error).message}）。`)
  }
  const prev = readColony(state)
  const seq = prev.seq + 1
  const visit: Visit = {
    id: `c${seq}`, site: site.id, axis, map: opened.id, ...(state.maps.at ? { from: clone(state.maps.at) } : {}), origin: clone(origin), since: toMinutes(state.time),
  }
  const summary = `你走進了${site.colony.name}。`
  return draftOf(state, ACTIONS.enter, 'entered', summary, [...opened.changes, colonyChange({ seq, visit })], { triggers: [{ point: TRIGGER, where: { axis, site: site.id } }] })
}

// ---- 站在哪 ----

interface Standing {
  visit: Visit
  site: ColonySite
  ctx: NonNullable<ReturnType<typeof gridHere>>
  marker: MarkerDef | undefined
}

function standing(k: Kernel, state: GameState): Standing | null {
  const visit = readVisit(state)
  const g = gridHere(k, state)
  if (!visit || !g || g.at.map !== visit.map) return null
  const site = colonyOfAxis(k, visit.axis)
  if (!site) return null
  return { visit, site, ctx: g, marker: g.sheet.markerAt(g.at.x, g.at.y) }
}

/** 站的這一格是不是入口：群落地圖第一張圖的 E。 */
export function isEntrance(ctx: Pick<GridCtx, 'map' | 'at'>, marker: MarkerDef | undefined): boolean {
  return !!marker && marker.mark === 'E' && ctx.at.sheet === ctx.map.sheets[0]?.id
}

// ---- 回海流 ----

export function leaveBlock(k: Kernel, state: GameState): string | null {
  const st = standing(k, state)
  if (!readVisit(state)) return '現在不在群落裡。'
  if (state.battle) return BUSY
  if (!st) return '現在不在群落裡（人在網內的一趟裡）。'
  if (!isEntrance(st.ctx, st.marker)) return '要走回群落的入口才能回到海流。'
  return null
}

/** 回到海流（報告 colony.leave）：關掉地圖、清 visit、人放回走進來之前站的地方（那份實例還在才放）、交回給發起的人（activity.end kind colony，origin 原樣帶回）。 */
export function leaveDraft(k: Kernel, state: GameState): ReportDraft {
  const why = leaveBlock(k, state)
  if (why) throw new ActionBlocked(why)
  const { visit, site } = standing(k, state)!
  const changes: Change[] = [...closeMap(state, visit.map), colonyChange({ seq: readColony(state).seq })]
  if (visit.from && state.maps.instances[visit.from.map] && visit.from.map !== visit.map) changes.push({ op: 'map.at', to: clone(visit.from) })
  const end = endActivity(k, { state, kind: ACTIVITY, id: visit.id, origin: visit.origin, outcome: 'left', result: { axis: visit.axis, site: visit.site, back: 'deep' } })
  const summary = `你從${site.colony.name}走回海流。${end.lines.join('')}`
  const d = draftOf(state, ACTIONS.leave, 'left', summary, [...changes, ...end.changes])
  return attachActivityEnd(d, end)
}

// ---- 往固定子網的路 ----

export interface RouteRow {
  /** net_map 的 id */
  id: string
  name: string
  /** 去不了的原因（requires 不成立）；去得了是 null */
  block: string | null
}

type NetMapLite = ContentEntry & {
  name?: unknown
  requires?: unknown
  route?: { from?: unknown }
}

/** 這個群落的入口列的「前往<固定子網>」：net_map 的 route.from 是這個群落的。沒有人定義 net_map 就沒有。 */
export function routesOf(k: Kernel, state: GameState, site: ColonySite): RouteRow[] {
  if (!k.content.hasKind(NET_MAP_KIND)) return []
  return k.content.list<NetMapLite>(NET_MAP_KIND)
    .filter((nm) => isRecord(nm.route) && nm.route.from === site.id)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((nm) => {
      let block: string | null = null
      if (nm.requires !== undefined) {
        const cond = { kind: 'all', of: Array.isArray(nm.requires) ? nm.requires : [nm.requires] }
        const ctx = { state, stats: k.stats, timeRules: k.timeRules }
        if (!k.conditions.test(cond as never, ctx)) block = k.conditions.explain(cond as never, ctx) ?? '條件還沒有成立。'
      }
      return { id: nm.id, name: isText(nm.name) ? nm.name : nm.id, block }
    })
}

/** 站在入口的這一格列的項目：回海流、每一條往固定子網的路。 */
export function entranceUses(k: Kernel, ctx: GridCtx, marker: MarkerDef): GridUse[] {
  const st = standing(k, ctx.state)
  if (!st || st.ctx.at.map !== ctx.at.map || !isEntrance(ctx, marker)) return []
  const out: GridUse[] = [{ id: USES.leave, name: '回到海流', block: null }]
  for (const r of routesOf(k, ctx.state, st.site)) out.push({ id: `${USES.route}:${r.id}`, name: `前往${r.name}`, block: r.block })
  return out
}

/** 點了「前往<固定子網>」（報告 colony.go）：記 visit.go，帶 launch 開 netrun（setup { fixed, route: true }，origin { by: colony, ref: 群落的 id }）。 */
export function routeDraft(k: Kernel, state: GameState, fixed: string): ReportDraft {
  const st = standing(k, state)
  if (!readVisit(state)) throw new ActionBlocked('現在不在群落裡。')
  if (state.battle) throw new ActionBlocked(BUSY)
  if (!st) throw new ActionBlocked('現在不在群落裡（人在網內的一趟裡）。')
  if (!isEntrance(st.ctx, st.marker)) throw new ActionBlocked('要走到群落的入口才能出發。')
  const row = routesOf(k, state, st.site).find((r) => r.id === fixed)
  if (!row) throw new ActionBlocked(`${st.site.colony.name}沒有通往「${fixed}」的路。`)
  if (row.block) throw new ActionBlocked(row.block)
  if (!k.activity.get(ACT_NETRUN)) throw new ActionBlocked('網內的行程還沒有裝，過不去。')
  const prev = readColony(state)
  const visit: Visit = { ...st.visit, go: { fixed } }
  const summary = `你從${st.site.colony.name}的入口出發，前往${row.name}。`
  return draftOf(state, ACTIONS.go, 'go', summary, [colonyChange({ ...prev, visit })], {
    launch: [{ kind: ACT_NETRUN, setup: { fixed, route: true }, origin: { by: OWNER, ref: st.site.id } }],
  })
}

/**
 * 掛點 report.before：網內的一趟開起來的那一份報告（netrun.enter），人還站在群落的地圖上：把「站在哪一格走出去的」記進 visit.out
 * （走完、退出、戰敗之後放回這一格）；visit.go 轉成 out.fixed。不是從群落走出去的（人不在群落的地圖上）不記。
 */
export function beforeReport(state: GameState, draft: ReportDraft): Change[] | undefined {
  if (draft.action !== 'netrun.enter') return undefined
  const c = readColony(state)
  const v = c.visit
  if (!v || v.out) return undefined
  const at = state.maps.at
  if (!at || at.map !== v.map) return undefined
  const { go: _go, ...rest } = v
  return [colonyChange({ ...c, visit: { ...rest, out: { at: clone(at), ...(v.go ? { fixed: v.go.fixed } : {}) } } })]
}

/** 網內的一趟收掉的幾種收法，各一句。 */
function backLine(action: string | undefined, fixedName: string | null): string {
  const where = fixedName ? `${fixedName}` : '網內'
  if (action === 'netrun.end') return `你走完了${where}，回到群落的入口。`
  if (action === 'netrun.logout') return `你從${where}拔線退了出來，回到群落的入口。`
  if (action === 'netrun.located') return `你在${where}被定位，掙脫之後人在群落的入口。`
  return `你被丟出了${where}，醒來的時候人在群落的入口。`
}

/**
 * 掛點 report.after：visit.out 在、網內的那一趟已經收掉了（netrun 不在進行中）→ 放回 out.at 那一格（走完、退出、被定位、戰敗接受都一樣；netrun 收掉地圖時把 maps.at 清成空的，
 * 所以放回來要在收掉的那一份報告之後，不能併進 activity.end 的變更）；人已經站在群落的地圖上就不動。
 */
export function afterReport(k: Kernel, state: GameState, report: Report): ReportDraft[] | undefined {
  if (report.rewind) return undefined
  const c = readColony(state)
  const v = c.visit
  if (!v?.out) return undefined
  if (k.activity.active(state).some((a) => a.kind === ACT_NETRUN)) return undefined
  const { out: _out, ...rest } = v
  const changes: Change[] = [colonyChange({ ...c, visit: rest })]
  const standingHere = state.maps.at?.map === v.map
  if (!standingHere && state.maps.instances[v.map]) changes.push({ op: 'map.at', to: clone(v.out.at) as GridPos })
  const fixedName = v.out.fixed && k.content.hasKind(NET_MAP_KIND) ? ((k.content.get(NET_MAP_KIND, v.out.fixed)?.name as string | undefined) ?? v.out.fixed) : null
  const summary = backLine(report.action, fixedName)
  return [draftOf(state, ACTIONS.back, 'back', summary, changes)]
}
