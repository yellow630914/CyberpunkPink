// L6 功能：群落（CYBERSPACE 8.6 節「生成的海域與群落」、8.9 節「怎麼進去」與「M6 的範圍」；NPCS 8.3 節；dev/adr/0021 第十節、W80～W82、W97、W111；dev/work/M6-colony.md）。
//
// 群落是深海旁邊的一張手畫的網內地圖（dive 的內容種類 net_site 多讀的欄位 colony；dive 沒改，這裡在 ready 自己查格式）。流竄 AI 住在裡面，不戰鬥。
// 從深海海域第二層最後的三選一「去群落」走過去（deep 發 launch { kind: 'colony', setup: { axis, back: 'deep' } }），在群落裡走，回到入口「回到海流」之後交回給 deep（還在三選一）。
// 入口也列「前往<固定子網>」（net_map 的 route.from 是這個群落的）：launch netrun（setup { fixed, route: true }）；走完、退出、被定位、戰敗接受之後人回到出發的那一格。
// 園門 colony_door：判斷開不開（W81）；開了之後走進永晝園是 evergleam 的事。居民的門 rogue_door：只放標記，quest 回答「敲門」。
//
// 接上核心與別的功能的地方：
//   內容  colony_rule（規則表，overridable，id: default：enter_sink、door_sink、open_zones；DEFAULT_COLONY_RULES）；net_site 多讀 colony（ready 查格式、地圖、入口、標記）
//   狀態  state.ext.colony = { seq, visit?: { id, site, axis, map, from?, origin, since, go?, out? } }（只經由報告裡的 ext 變更寫）
//   活動  colony（order 53；active ＝ 有 visit；start 的 setup：{ axis, back: 'deep' }；放行見 model.ts 的 COLONY_ALLOW）；潛入（dive）與深海（deep）進行中放行 commit:colony.、colony.start
//   格子  usesOf（入口：回到海流、前往<固定子網>；園門：灰掉的「推門」）；peopleOn（渡口的流竄 AI：站 rogue_spot，role rogue，uses 搭話；M6-people 寅）
//   掛鉤  report.before（netrun.enter 時人還站在群落：記下站在哪一格）、report.after（網內的一趟收掉了：放回那一格）
//         ai.net（所在的群落，給 AI 請求）、relate.cast（搭話的對象是那一位流竄 AI；0cv，net.ts）
//         report.where（報告的地名：人在群落的地圖上時寫群落的名字；0im ②，dev/adr/0116，where.ts）
//   條件  只用別人登記的：tendency_tag（有才問）、net_map 的 requires（任何已登記的種類）
// 渡口（牆邊的群落，M6-wall-colony）：colony.wall: true 的 net_site（最多一筆、不寫 axis／doors／residents）；過牆（wreck）與深海三選一的「回渡口」（deep）走進來，都不查 enter_sink
//   （setup { from: 'wall' | 'deep' }）。進來抽 colony_rule.wall_ais 位流竄 AI（居民，排除中間人）站在 rogue_spot；colony_rest 睡一覺、colony_stall 看看攤子；入口 E 潛入深海（launch deep { from: 'colony' }）與拔線。
//   規則表多 wall_ais、rest_minutes；ferry.ts。流竄 AI 是站在格子上的人（k.grid.peopleOn；dev/adr/0023 P13）：搭話收 at（標記 id），相鄰就能搭話；站在 rogue_spot 上不再從格子動作列。
// 報告（kind netrun）：colony.enter、colony.leave、colony.go、colony.back、colony.rest、colony.talk、colony.stall、colony.dive、colony.unplug；
//   觸發點 colony（範圍 rogue_ai）：where { axis, site }（渡口是 { site, wall: true, ais }；無燈海是 { site, deep: true }）、colony_ai { site, rogue }、colony_stall { site }。
// 無燈海（0ct；SPEC-0cl-sea 決定 9）：colony.deep: true 的 net_site（最多一筆、不寫 axis／doors；residents 寫中間人的門）。從深海三選一的「往更深處」走進來
//   （setup { deep: true, back: 'deep' }；主角沉溺到 colony_rule.deep_sink，預設 100）；回到入口「回到海流」交回給 deep（還在三選一）。
// 不碰別的功能：deep 只經由活動名字 colony 與 launch；netrun 經由活動名字、setup 的格式與掛點；永晝園只問有沒有人定義它的內容種類。
// 對外：colonyView、startDraft／enterBlock、leaveDraft／leaveBlock、routeDraft／routesOf、doorStatus、readColony、colonyRules。

import type { ContentEntry, Feature, GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, ContentError, NET_MAP_KINDS, isNetMapKind } from '../../core'
import { markFlag } from './common'
import { doorStatus, doorZoneOf, hasEvergleam, mapOfColony, markersOf, rogueDoorOf, doorUses } from './doors'
import { diveDraft, ferryPeople, restDraft, stallDraft, talkDraft, unplugDraft } from './ferry'
import { installLostColony } from './lost'
import { netPlace, talkCast } from './net'
import { reportWhere } from './where'
import type { ColonyDef } from './model'
import {
  ACTIVITY, ACT_DEEP, ACT_DIVE, COLONY_ALLOW, MARK_REST, MARK_SPOT, MARK_STALL, OWNER, RULE_KIND, ROGUE_KIND, SITE_KIND, USES, ZONE_AXIS, colonyDefProblems, colonyRules, isText, isZone, ruleProblems, readVisit,
} from './model'
import { afterReport, beforeReport, entranceUses, leaveDraft, routeDraft, startDraft } from './visit'

export { colonyView } from './view'
export { reportWhere as colonyWhere } from './where'
export type { ColonyView, DoorView, ResidentView } from './view'
export { deepEnterBlock, enterBlock, entranceUses, isEntrance, leaveBlock, leaveDraft, lackingOf, routeDraft, routesOf, startDraft } from './visit'
export type { ColonySetup, RouteRow } from './visit'
export {
  NO_LEAVE, NO_SEA, NO_STALL, NO_WALL, SLEPT, UNPLUG_SPENT, diveBlock, diveDraft, drawAis, ferryBlock, ferryPeople, ferryStart, ferryUses, isMiddleman, residentPool, restBlock, restDraft, spotsOf,
  stallBlock, stallDraft, stallResponds, talkDraft, unplugBlock, unplugDraft,
} from './ferry'
export { doorStatus, doorUses, doorZoneOf, hasEvergleam, mapOfColony, ownsTagOfAxis, pcSink, rogueDoorOf, rogueOfAxis, zonesAvailable } from './doors'
export type { DoorStatus } from './doors'
export {
  ACTIONS as COLONY_ACTIONS, ACTIVITY as COLONY_ACTIVITY, AXES as COLONY_AXES, AXIS_NAME as COLONY_AXIS_NAME, CLOSED_TODAY, COLONY_ALLOW, DEFAULT_COLONY_RULES, EXT as COLONY_EXT, MIDDLEMEN_IDS, MIDDLEMEN_NAMES, NOT_YET, NO_ROAD,
  RULE_KIND as COLONY_RULE_KIND, TRIGGER as COLONY_TRIGGER, USES as COLONY_USES, ZONES as COLONY_ZONES, ZONE_AXIS, ZONE_NAME,
  colonyById, colonyChange, colonyDefProblems, colonyOfAxis, colonyRules, colonySites, deepColony, readColony, readVisit, ruleProblems as colonyRuleProblems, wallColony,
} from './model'
export type { Axis as ColonyAxis, ColonyDef, ColonyRules, ColonySite, ColonyState, Visit as ColonyVisit, Zone as ColonyZone } from './model'

/**
 * 做一個格子上的項目（id 是 usesOf 列出來的，或站在格子上的人的 uses 列的）。不認得的 id 丟錯；灰掉的項目照原因丟 ActionBlocked。
 * at 只有搭話（colony.talk）收：流竄 AI 的標記 id（presence 的 ref），相鄰就能搭話（dev/adr/0023 P13）；沒寫是現在站的這一格。
 */
function useHere(k: Kernel, state: GameState, id: string, at?: string): ReportDraft {
  const cut = id.indexOf(':')
  const kind = cut < 0 ? id : id.slice(0, cut)
  const arg = cut < 0 ? '' : id.slice(cut + 1)
  if (id === USES.leave) return leaveDraft(k, state)
  if (id === USES.dive) return diveDraft(k, state)
  if (id === USES.unplug) return unplugDraft(k, state)
  if (id === USES.rest) return restDraft(k, state)
  if (id === USES.stall) return stallDraft(k, state)
  if (id === USES.talk) return talkDraft(k, state, undefined, at)
  if (kind === USES.talk && arg) return talkDraft(k, state, arg, at) // 舊寫法 colony.talk:<流竄 AI 的 id>：站在那一格上
  if (kind === USES.route && arg) return routeDraft(k, state, arg)
  if (kind === USES.door && arg) {
    if (!isZone(arg)) throw new Error(`這裡沒有「${id}」可以做。`)
    const s = doorStatus(k, state, arg)
    throw new ActionBlocked(s.block ?? (hasEvergleam(k) ? '要用「走進去」。' : '這扇門後面還沒有路。'))
  }
  throw new Error(`這裡沒有「${id}」可以做。`)
}

/** 載入之後的檢查：每一個有 colony 的 net_site 的格式、地圖、入口、標記與軸。 */
function readyProblems(k: Kernel): string[] {
  const p: string[] = []
  if (!k.content.hasKind(SITE_KIND)) return p
  const byAxis = new Map<string, string[]>()
  const walls: string[] = []
  const deeps: string[] = []
  for (const s of k.content.list<ContentEntry & { colony?: unknown }>(SITE_KIND)) {
    if (s.colony === undefined) continue
    const at = `${SITE_KIND}/${s.id}`
    const bad = colonyDefProblems(s.colony)
    if (bad.length) {
      p.push(...bad.map((m) => `${at}：${m}`))
      continue
    }
    const def = s.colony as unknown as ColonyDef
    if (def.wall === true) walls.push(s.id)
    else if (def.deep === true) deeps.push(s.id)
    else byAxis.set(def.axis!, [...(byAxis.get(def.axis!) ?? []), s.id])
    p.push(...mapProblems(k, s.id, at, def))
  }
  for (const [axis, ids] of byAxis) if (ids.length > 1) p.push(`${SITE_KIND}：${axis} 這一軸有 ${ids.length} 個群落（${ids.join('、')}），深海分不出要走哪一個`)
  if (walls.length > 1) p.push(`${SITE_KIND}：渡口（colony.wall）有 ${walls.length} 個（${walls.join('、')}），整份內容最多一個`)
  if (deeps.length > 1) p.push(`${SITE_KIND}：無燈海（colony.deep）有 ${deeps.length} 個（${deeps.join('、')}），整份內容最多一個`)
  return p
}

function mapProblems(k: Kernel, id: string, at: string, def: ColonyDef): string[] {
  const p: string[] = []
  const site = { id, colony: def } as never
  if (!k.content.hasKind('special_map')) return [`${at}：colony.map ${def.map} 查不到：還沒有地圖的內容種類（special_map）`]
  const map = mapOfColony(k, site)
  if (!map) return [`${at}：colony.map ${def.map} 查不到（special_map）`]
  if (!NET_MAP_KINDS.includes(String(map.kind))) p.push(`${at}：地圖 ${def.map} 的 kind 要是網內的地圖（${NET_MAP_KINDS.join('、')}），拿到 ${String(map.kind)}（潛入中只有網內的地圖走得動）`)
  const first = map.sheets[0]
  if (!first || !(first.cells ?? []).some((m) => m.mark === 'E')) p.push(`${at}：地圖 ${def.map} 的第一張圖要有入口（E）：回到海流與往固定子網都在入口那一格`)
  const markers = markersOf(map)
  const count = (cell: string): number => markers.filter((m) => m.marker.id === cell).length
  for (const m of markers) {
    const raw = m.marker as unknown as { colony_door?: unknown; rogue_door?: unknown }
    if (raw.colony_door !== undefined && !isZone(raw.colony_door)) p.push(`${at}：${m.sheet} 的標記 ${m.marker.id} 的 colony_door 要是園區（welcome、bath、specimen、parade）`)
    if (raw.rogue_door !== undefined && !isText(raw.rogue_door)) p.push(`${at}：${m.sheet} 的標記 ${m.marker.id} 的 rogue_door 要是流竄 AI 的 id`)
  }
  if (def.wall === true) {
    for (const m of markers) {
      const raw = m.marker as unknown as Record<string, unknown>
      for (const key of [MARK_SPOT, MARK_REST, MARK_STALL]) if (raw[key] !== undefined && raw[key] !== true) p.push(`${at}：${m.sheet} 的標記 ${m.marker.id} 的 ${key} 只能寫 true`)
      if (raw.colony_door !== undefined) p.push(`${at}：渡口的地圖不能畫園門（${m.sheet} 的標記 ${m.marker.id} 有 colony_door）`)
      if (raw.rogue_door !== undefined) p.push(`${at}：渡口的地圖不能畫居民的門（${m.sheet} 的標記 ${m.marker.id} 有 rogue_door）`)
    }
    const spots = markers.filter((m) => markFlag(m.marker, MARK_SPOT)).length
    const need = colonyRules(k).wall_ais
    if (spots < need) p.push(`${at}：渡口的地圖要畫至少 ${need}（colony_rule.wall_ais）個 ${MARK_SPOT}，現在只有 ${spots} 個`)
    if (!markers.some((m) => markFlag(m.marker, MARK_REST))) p.push(`${at}：渡口的地圖要畫至少一個長休格（${MARK_REST}）`)
    return p
  }
  // 無燈海（0ct）：園門是四軸的事，不畫
  if (def.deep === true) for (const m of markers) if ((m.marker as unknown as { colony_door?: unknown }).colony_door !== undefined) p.push(`${at}：無燈海的地圖不能畫園門（${m.sheet} 的標記 ${m.marker.id} 有 colony_door）`)
  const doorMarkers = markers.filter((m) => doorZoneOf(m.marker))
  const residentMarkers = markers.filter((m) => rogueDoorOf(m.marker))
  for (const d of def.doors ?? []) {
    const m = markers.find((x) => x.marker.id === d.cell)
    if (!m) p.push(`${at}：doors 的標記 ${d.cell} 在地圖 ${def.map} 上找不到`)
    else if (count(d.cell) > 1) p.push(`${at}：doors 的標記 ${d.cell} 在地圖 ${def.map} 的好幾張圖上都有，分不出是哪一個`)
    else if (doorZoneOf(m.marker) !== d.zone) p.push(`${at}：doors 的標記 ${d.cell} 的 colony_door 不是 ${d.zone}`)
    if (ZONE_AXIS[d.zone] !== def.axis) p.push(`${at}：doors 的園區 ${d.zone} 屬於 ${ZONE_AXIS[d.zone]} 軸，不是這個群落的 ${def.axis} 軸`)
  }
  if (def.doors) for (const m of doorMarkers) if (!def.doors.some((d) => d.cell === m.marker.id)) p.push(`${at}：標記 ${m.marker.id} 有 colony_door，卻不在 colony.doors 裡`)
  for (const r of def.residents ?? []) {
    const m = markers.find((x) => x.marker.id === r.cell)
    if (!m) p.push(`${at}：residents 的標記 ${r.cell} 在地圖 ${def.map} 上找不到`)
    else if (count(r.cell) > 1) p.push(`${at}：residents 的標記 ${r.cell} 在地圖 ${def.map} 的好幾張圖上都有，分不出是哪一個`)
    else if (rogueDoorOf(m.marker) !== r.rogue) p.push(`${at}：residents 的標記 ${r.cell} 的 rogue_door 不是 ${r.rogue}`)
    if (k.content.hasKind(ROGUE_KIND) && !k.content.has(ROGUE_KIND, r.rogue)) p.push(`${at}：residents 的流竄 AI ${r.rogue} 查不到（rogue_ai）`)
  }
  if (def.residents) for (const m of residentMarkers) if (!def.residents.some((r) => r.cell === m.marker.id)) p.push(`${at}：標記 ${m.marker.id} 有 rogue_door，卻不在 colony.residents 裡`)
  return p
}

export const colonyFeature: Feature & { useHere(k: Kernel, state: GameState, id: string, at?: string): ReportDraft } = {
  id: OWNER,
  install(kernel) {
    const k = kernel as Kernel

    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: (e) => ruleProblems(e as unknown as Record<string, unknown>) })

    k.activity.define({
      kind: ACTIVITY, owner: OWNER, order: 53,
      active: (state) => {
        const v = readVisit(state)
        return v ? { id: v.id, label: `在群落裡（${v.site}）` } : null
      },
      allow: [...COLONY_ALLOW],
      reason: (state) => (readVisit(state)?.wall ? '你在渡口：要從入口潛入深海，或拔線。' : '你在群落裡，先走回海流那裡。'),
      start: (kk, state, setup, origin) => [startDraft(kk as Kernel, state, setup, origin)],
    })
    // 潛入與深海進行中：群落的報告與開始要放行（深海自己的清單也放行它；這裡兩邊都加，誰先登記都一樣）
    for (const act of [ACT_DIVE, ACT_DEEP]) {
      k.activity.allow(act, 'commit:colony.', OWNER)
      k.activity.allow(act, `${ACTIVITY}.start`, OWNER)
    }
    // 群落裡的任務線（敲門、任務點）：群落一定疊在潛入上，潛入不放行就被擋（B073）；人在群落裡（讀得到這一次拜訪）才放行，不在群落的潛入照舊擋
    for (const act of [ACT_DIVE, ACT_DEEP]) for (const prefix of ['quest.start', 'commit:quest.']) k.activity.allow(act, prefix, OWNER, (state) => readVisit(state) !== null)
    // 渡口的「潛入深海」：渡口關掉之後潛入還在，這一個 launch（deep.start）要放行（wreck 也放行；誰先登記都一樣）
    k.activity.allow(ACT_DIVE, `${ACT_DEEP}.start`, OWNER)

    k.grid.usesOf(OWNER, (ctx, marker) => (!isNetMapKind(ctx.map.kind) ? [] : [...entranceUses(k, ctx, marker), ...(readVisit(ctx.state)?.map === ctx.at.map ? doorUses(k, ctx.state, marker) : [])]))

    // 渡口的流竄 AI 是站在格子上的人（dev/adr/0023 P13、不變式 1342）：相鄰就能搭話；站在 rogue_spot 上不再從格子動作列。
    // 深海、永晝園、沉船帶現在沒有具名的人：之後網內有具名的人，回答 k.grid.peopleOn（dev/adr/0023 P13）。
    k.grid.peopleOn(OWNER, (ctx) => (!isNetMapKind(ctx.map.kind) ? [] : ferryPeople(k, ctx)))

    k.hooks.on('report.before', OWNER, ({ state, draft }) => beforeReport(state, draft))
    k.hooks.on('report.after', OWNER, ({ state, report }) => afterReport(k, state, report))
    // 站的群落不在這份內容裡了：收掉這一次造訪（lost.ts；v0.1.7 SD-3）
    installLostColony(k)
    // 給 AI 請求（0cv；net.ts）：所在的群落（掛點 ai.net）、搭話的對象（掛點 relate.cast：寫正文把牠列進 people）
    k.hooks.on('ai.net', OWNER, ({ state }) => netPlace(k, state))
    // 報告的地名（掛點 report.where；0im ②；where.ts）：人在群落的地圖上時日誌寫群落的名字，不寫走進網內之前的接入點
    k.hooks.on('report.where', OWNER, ({ state }) => reportWhere(k, state))
    k.hooks.on('relate.cast', OWNER, (q) => talkCast(q))
  },

  ready(kernel) {
    const problems = readyProblems(kernel as Kernel)
    if (problems.length) throw new ContentError(problems)
  },

  useHere(k, state, id, at) {
    return useHere(k, state, id, at)
  },
}
