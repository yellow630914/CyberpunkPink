// L6 功能 colony：走進群落、回海流、往固定子網的路、網內的一趟走完之後放回入口（dev/work/M6-colony.md 第 1～3 項與「總指揮補充」；dev/adr/0021 W80、W97、W111）。
//
// 全部是純函式：讀狀態、回傳報告草稿。要開別的活動（固定子網）寫在草稿的 launch 上，外殼照順序開。
// 群落是一個地點：開地圖時給 place { where: 'net', id: <net_site 的 id> }（核心的 placeOf／placeMatch 認它）。

import type { Change, ContentEntry, GameState, GridCtx, GridPos, GridUse, Kernel, MarkerDef, Origin, Report, ReportDraft } from '../../core'
import { ActionBlocked, attachActivityEnd, clone, closeMap, endActivity, isRecord, openMap, toMinutes, entryWho } from '../../core'
import type { Axis, ColonySite, Visit } from './model'
import {
  ACTIONS, ACTIVITY, ACT_NETRUN, AXIS_NAME, BUSY, NET_MAP_KIND, OWNER, TRIGGER, USES, axisOf, colonyChange, colonyOfAxis, colonyRules, deepColony, isText, partyIds, readColony, readVisit,
} from './model'
import { draftOf, isEntrance, standing } from './common'
import { mapOfColony } from './doors'
import { NO_LEAVE, ferryFrom, ferryStart, ferryUses } from './ferry'
import { lostColonyDraft } from './lost'

export { isEntrance }

// ---- 走進群落 ----

/** 四軸的群落 { axis, back: 'deep' }；無燈海 { deep: true, back: 'deep' }（深海三選一的「往更深處」；0ct）。 */
export type ColonySetup = { axis: Axis; back: 'deep' } | { deep: true; back: 'deep' }

function parseSetup(raw: unknown): ColonySetup {
  if (!isRecord(raw)) throw new ActionBlocked("要去哪一個群落？（setup 要寫 { axis, back: 'deep' } 或 { deep: true, back: 'deep' }）")
  if (raw.deep === true) {
    if (raw.back !== 'deep') throw new ActionBlocked("無燈海只能從深海走過去（setup.back 要是 'deep'）。")
    return { deep: true, back: 'deep' }
  }
  const axis = axisOf(raw.axis)
  if (!axis) throw new ActionBlocked('要去哪一軸的群落？（setup.axis 要是 relation、sense、body、look 其中一個）')
  if (raw.back !== 'deep') throw new ActionBlocked("群落只能從深海走過去（setup.back 要是 'deep'）。")
  return { axis, back: 'deep' }
}

/**
 * 沉溺還不夠、走不進去的人。四軸的群落看隊上每一個人的 enter_sink（W80）。
 * 無燈海（deep）只看主角的 deep_sink：夥伴沉溺到 100 會離隊，要全隊都到就等於不能帶人（v0.1.7 決定 8）；沒有主角的局才看隊上的每一個人。
 */
export function lackingOf(k: Kernel, state: GameState, deep = false): string[] {
  const rules = colonyRules(k)
  const min = deep ? rules.deep_sink : rules.enter_sink
  const who = deep && state.pc ? [state.pc] : partyIds(state)
  return who.filter((id) => (state.actors[id]?.sink ?? 0) < min)
}

/** 現在去得了無燈海嗎：擋住的原因（一句完整的話）；去得了是 null（0ct；SPEC-0cl-sea 決定 9）。 */
export function deepEnterBlock(k: Kernel, state: GameState): string | null {
  if (readVisit(state)) return '你已經在群落裡了。'
  if (state.battle) return BUSY
  if (!deepColony(k)) return '海流再往下沒有路了。'
  const lacking = lackingOf(k, state, true)
  if (lacking.length) return `沉溺要到 ${colonyRules(k).deep_sink}：${lacking.map((id) => entryWho(state, id)).join('、')}還不夠。`
  return null
}

/** 這一軸現在去得了群落嗎：擋住的原因（一句完整的話）；去得了是 null。 */
export function enterBlock(k: Kernel, state: GameState, axis: Axis): string | null {
  if (readVisit(state)) return '你已經在群落裡了。'
  if (state.battle) return BUSY
  if (!colonyOfAxis(k, axis)) return `${AXIS_NAME[axis]}這一軸旁邊沒有群落。`
  const lacking = lackingOf(k, state)
  if (lacking.length) return `${lacking.map((id) => entryWho(state, id)).join('、')}還不想過去。`
  return null
}

/**
 * 活動 colony 的開始：開那一張地圖、站在入口、記 visit、發觸發點 colony（W82）。不成立丟 ActionBlocked。
 * setup 有 from（'wall' 過牆、'deep' 從深海回渡口）是渡口（ferry.ts，不查沉溺）；否則是四軸的群落 { axis, back: 'deep' }。
 */
export function startDraft(k: Kernel, state: GameState, rawSetup: unknown, origin: Origin): ReportDraft {
  if (ferryFrom(rawSetup) !== null) return ferryStart(k, state, rawSetup, origin)
  const setup = parseSetup(rawSetup)
  const axis = 'axis' in setup ? setup.axis : null
  const why = axis ? enterBlock(k, state, axis) : deepEnterBlock(k, state)
  if (why) throw new ActionBlocked(why)
  const site = axis ? colonyOfAxis(k, axis)! : deepColony(k)!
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
    id: `c${seq}`, site: site.id, ...(axis ? { axis } : { deep: true as const }), map: opened.id, ...(state.maps.at ? { from: clone(state.maps.at) } : {}), origin: clone(origin), since: toMinutes(state.time),
  }
  const summary = axis ? `你走進了${site.colony.name}。` : `你們順著海流一直往下，燈一盞一盞熄掉：這裡是${site.colony.name}。`
  // 觸發點 colony 的 where：四軸 { axis, site }；無燈海 { site, deep: true }（事件的 where.site 分地點；SPEC-0cl-sea 決定 7）
  const where = axis ? { axis, site: site.id } : { site: site.id, deep: true }
  return draftOf(state, ACTIONS.enter, 'entered', summary, [...opened.changes, colonyChange({ seq, visit })], { triggers: [{ point: TRIGGER, where }] })
}

// ---- 回海流 ----

export function leaveBlock(k: Kernel, state: GameState): string | null {
  const st = standing(k, state)
  if (!readVisit(state)) return '現在不在群落裡。'
  if (readVisit(state)!.wall) return NO_LEAVE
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
  const end = endActivity(k, { state, kind: ACTIVITY, id: visit.id, origin: visit.origin, outcome: 'left', result: { axis: visit.axis ?? null, site: visit.site, back: 'deep', ...(visit.deep ? { deep: true } : {}) } })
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

/**
 * 站在群落的這一格列的項目。四軸的群落：入口列回海流與每一條往固定子網的路。渡口：入口列潛入深海、拔線與每一條往固定子網的路（沒有回海流），
 * 其他格列搭話、睡一覺、看看攤子（ferry.ts）。
 */
export function entranceUses(k: Kernel, ctx: GridCtx, marker: MarkerDef): GridUse[] {
  const st = standing(k, ctx.state)
  if (!st || st.ctx.at.map !== ctx.at.map) return []
  const entrance = isEntrance(ctx, marker)
  const out: GridUse[] = st.visit.wall ? ferryUses(k, ctx, marker) : entrance ? [{ id: USES.leave, name: '回到海流', block: null }] : []
  if (entrance) for (const r of routesOf(k, ctx.state, st.site)) out.push({ id: `${USES.route}:${r.id}`, name: `前往${r.name}`, block: r.block })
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
  // 群落不在這份內容裡了（讀檔時人在網內的一趟或戰鬥裡，做完才收；lost.ts）
  const lost = v ? lostColonyDraft(k, state) : null
  if (lost) return [lost]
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
