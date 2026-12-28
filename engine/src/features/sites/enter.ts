// L6 功能 sites：進去、換層、離開、被丟出來（M6-sites；dev/work/M6-sites.md 第 2～7 項；dev/adr/0021 W93～W103）。
//
// 全部是純函式：讀狀態、回傳報告草稿（變更與觸發點）。要開別的活動（先打一場、開那一處）寫在草稿的 launch 上，外殼照順序開。
// 每次進去都重開一份地圖實例（W98）：地圖實例的 ext 照探索的慣例寫（guards、grade、dc_base、origin），探索自己讀。
// 「人在哪一處」只看地圖實例的 place（placeOf）；state.location 一個字都不動（W95）。

import type { Change, GameState, GridCtx, GridPos, GridUse, Kernel, Launch, MarkerDef, MapInstance, ReportDraft, ReportTrigger, SheetDef, TimelineBeat } from '../../core'
import { ActionBlocked, Sheet, attachActivityEnd, clone, closeMap, effectCtx, endActivity, gridHere, instanceDef, isRecord, isStreetMapKind, openMap, placeOf, sightHere, toMinutes } from '../../core'
import type { SiteEntity, SiteEntryDef, SiteRun } from './model'
import { alarmBeat, alarmStart } from './alarm'
import { hazardOnEnter } from './hazard'
import {
  ACT_ENTER, ACT_FLOOR, ACT_GATE, ACT_GO, ACT_LEAVE, ACT_THROWN, ACTIVITY, ENTER_FLOOR, OWNER, USE_CROSS, USE_ENTER, USE_LEAVE,
  defaultEntry, floorId, floorName, isStreetFrom, landOf, mapOfSite, readSites, readRun, sheetOfMap, siteOf, sitesChange, sitesOf, sitesWithoutRun, spawnOn,
} from './model'

export const NO_STREET = '回不到街上（城市的功能沒有裝）。'

/** 這個入口的 requires 現在擋住的原因（一句完整的話）；成立是 null。 */
export function entryBlock(k: Kernel, state: GameState, e: SiteEntryDef): string | null {
  if (e.requires === undefined) return null
  const cond = { kind: 'all', of: Array.isArray(e.requires) ? e.requires : [e.requires] }
  const ctx = { state, stats: k.stats, timeRules: k.timeRules }
  return k.conditions.test(cond, ctx) ? null : (k.conditions.explain(cond, ctx) ?? '條件還沒有成立。')
}

export const placeName = (k: Kernel, run: SiteRun): string =>
  (run.kind === 'site' ? siteOf(k, run.id)?.name : k.content.hasKind('area') ? (k.content.get('area', run.id)?.name as string | undefined) : undefined) ?? run.id

export const draftOf = (state: GameState, action: string, summary: string, result: string, changes: Change[], more: Partial<ReportDraft> = {}): ReportDraft => ({
  kind: 'action', action, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [], timeline: [], changes,
  outcome: { result, summary }, ...more,
})

export const beat = (state: GameState, tag: string, text: string, data: Record<string, unknown>) =>
  ({ layer: 'meat' as const, ...(state.pc ? { actor: state.pc } : {}), tag, text, data })

/** 這一層的守衛（地圖實例 ext.guards 的值）。 */
const guardsOf = (site: SiteEntity, floor: string): Record<string, unknown> => clone(site.guards?.[floor] ?? {})

/** 觸發點 enter_floor（W102）：where 的 floor 是圖的 id（字串）。 */
export const enterFloor = (site: SiteEntity, floor: string): ReportTrigger => ({ point: ENTER_FLOOR, where: { place: 'site', site: site.id, district: site.district, floor } })

/** 站到這一格之後看得到的格子，併進原本看過的（照明也問）。 */
export function revealed(k: Kernel, state: GameState, instance: MapInstance, def: SheetDef, at: GridPos): string[] {
  const map = instanceDef(k, instance)
  const sheet = new Sheet(def, instance.sheets[def.id]?.cells ?? {})
  const old = instance.sheets[def.id]?.seen ?? []
  const rows = (old.length === sheet.h ? old : def.layout.map((row) => '0'.repeat([...row].length))).map((r) => [...r])
  const radius = sightHere(k, { k, state, map, sheet, at, step: 0, last: true, instance })
  for (const key of sheet.visibleFrom({ x: at.x, y: at.y }, radius)) {
    const [x, y] = key.split(',').map(Number) as [number, number]
    if (rows[y]?.[x] !== undefined) rows[y]![x] = '1'
  }
  return rows.map((r) => r.join(''))
}

// ---- 開一處要地的一層（進去、地下通道的另一頭、回到上一處） ----

interface Landing {
  floor: string
  at?: string
}

/** 進去的變更：開新的一份實例（站在 landing）、寫 run。 */
function openChanges(k: Kernel, state: GameState, site: SiteEntity, entry: SiteEntryDef, land: Landing, withAlarm = false): { changes: Change[]; map: string; floor: string } {
  const map = mapOfSite(k, site)
  const def = map ? sheetOfMap(map, land.floor) : undefined
  if (!map || !def) throw new ActionBlocked(`${site.name}的地圖現在打不開。`)
  const at = spawnOn(def, land.at)
  if (at === null) throw new ActionBlocked(`${site.name}的${floorName(k, site, land.floor)}沒有地方可以站。`)
  const grade = site.grade
  const opened = openMap(k, state, site.map, {
    owner: `${OWNER}:${site.id}`, sheet: land.floor, at, place: { where: 'site', id: site.id },
    ext: { grade, dc_base: 10 + grade * 2, origin: { sites: { site: site.id } }, guards: guardsOf(site, land.floor) },
  })
  const prev = readSites(state)
  const run: SiteRun = { kind: 'site', id: site.id, map: opened.id, entry: entry.id, floor: land.floor, since: toMinutes(state.time), ...(withAlarm ? alarmStart(state, entry) : {}) }
  return { changes: [...opened.changes, sitesChange({ ...prev, run, seq: prev.seq + 1 })], map: opened.id, floor: land.floor }
}

/** 一場活動結束的交回（kind site）：併進這一份草稿。 */
export function endDraft(k: Kernel, state: GameState, run: SiteRun, outcome: string, result: Record<string, unknown>, draft: ReportDraft): ReportDraft {
  const end = endActivity(k, { state, kind: ACTIVITY, id: run.id, origin: { by: OWNER, ref: run.id }, outcome, result })
  draft.changes.push(...end.changes)
  if (end.lines.length) draft.narration = { results: [...(draft.narration?.results ?? []), ...end.lines] }
  return attachActivityEnd(draft, end)
}

// ---- 活動 site 的 start ----

export interface SiteSetup {
  site: string
  entry?: string
  floor?: string | number
  at?: string
  /** 入口要先打一場：贏了之後 activity.end 帶這個旗標再開一次（不再打、不再查 requires） */
  passed?: boolean
}

function parseSetup(raw: unknown): SiteSetup {
  if (!isRecord(raw) || typeof raw.site !== 'string' || !raw.site) throw new ActionBlocked('要進哪一處要地？（setup 要寫 site）')
  return {
    site: raw.site,
    ...(typeof raw.entry === 'string' ? { entry: raw.entry } : {}),
    ...(typeof raw.floor === 'string' || typeof raw.floor === 'number' ? { floor: raw.floor } : {}),
    ...(typeof raw.at === 'string' ? { at: raw.at } : {}),
    ...(raw.passed === true ? { passed: true } : {}),
  }
}

/** 這個入口 from 要走過來的那一頭：是不是現在站著的地方（地下通道的「前往」）。 */
function standsAt(k: Kernel, state: GameState, e: SiteEntryDef): boolean {
  if (isStreetFrom(e.from)) return false
  const here = placeOf(state)
  const other = siteOf(k, e.from.site)
  const f = other ? floorId(other, e.from.floor) : null
  const g = gridHere(k, state)
  const marker = g?.sheet.markerAt(g.at.x, g.at.y)
  return !!here && !!other && here.where === 'site' && here.id === other.id && here.sheet === f && marker?.id === e.from.at
}

/** 活動 site 的開始（見檔頭與工單第 3、6 項）：回傳要提交的草稿（照順序）。 */
export function startSite(k: Kernel, state: GameState, rawSetup: unknown): ReportDraft[] {
  const s = parseSetup(rawSetup)
  const site = siteOf(k, s.site)
  if (!site) throw new ActionBlocked(`沒有「${s.site}」這處要地。`)
  const run = readRun(state)
  const inside = run !== null && state.maps.instances[run.map] !== undefined
  const entry = s.entry !== undefined ? site.entries.find((x) => x.id === s.entry) : undefined
  if (s.entry !== undefined && !entry) throw new ActionBlocked(`${site.name}沒有「${s.entry}」這個入口。`)

  // 已經在同一處裡：不重開，換層（事件的電梯、move { site, floor }）
  if (inside && run.kind === 'site' && run.id === site.id) {
    if (entry) throw new ActionBlocked(`你已經在${site.name}裡了。`)
    return [floorDraft(k, state, site, run, s)]
  }
  // 地下通道：站在 from 的那個標記上、從這一處走到另一處
  const cross = !!(inside && run.kind === 'site' && entry && !isStreetFrom(entry.from) && entry.from.site === run.id && standsAt(k, state, entry))
  if (inside && !cross) throw new ActionBlocked(`先離開${placeName(k, run)}。`)

  if (entry) {
    if (!s.passed) {
      const why = entryBlock(k, state, entry)
      if (why) throw new ActionBlocked(why)
      if (entry.fight) return [gateDraft(state, site, entry)]
    }
    return [enterDraft(k, state, site, entry, landOf(site, entry), run && inside && cross ? run : null)]
  }
  // 沒指定入口（事件的 move）：預設的入口只用來記「被丟出來時回到哪裡」，不查 requires、不打
  const def = defaultEntry(site)
  const map = mapOfSite(k, site)
  const land = moveLanding(site, def, map, s)
  return [enterDraft(k, state, site, def, land, null, true)]
}

/** move 的落腳處：floor 寫了照它（整數或圖的 id）；at 沒寫時：沒寫 floor 是預設入口的 land，寫了 floor 是那一層第一個 E。 */
function moveLanding(site: SiteEntity, def: SiteEntryDef, map: ReturnType<typeof mapOfSite>, s: SiteSetup): Landing {
  if (s.floor === undefined) {
    if (s.at === undefined) return landOf(site, def)
    const f = landOf(site, def).floor
    return { floor: f, at: s.at }
  }
  const f = floorId(site, s.floor)
  if (!f) throw new ActionBlocked(`${site.name}沒有第「${String(s.floor)}」層。`)
  if (s.at !== undefined && map && !(sheetOfMap(map, f)?.cells ?? []).some((m) => m.id === s.at)) throw new ActionBlocked(`${site.name}的${floorName2(site, f)}上沒有標記 ${s.at}。`)
  return { floor: f, ...(s.at !== undefined ? { at: s.at } : {}) }
}

const floorName2 = (site: SiteEntity, id: string): string => site.floors.find((f) => f.id === id)?.name ?? id

/** 入口要先打一場：只 launch 那一場（run 還不寫；贏了才進去）。 */
function gateDraft(state: GameState, site: SiteEntity, entry: SiteEntryDef): ReportDraft {
  const fight = entry.fight!
  const launch: Launch = {
    kind: 'battle',
    setup: {
      mode: 'meat',
      allies: state.party.map((id) => ({ from: 'actor', id })),
      foes: clone(fight.foes),
      cover: clone(fight.cover ?? 'medium'),
      origin: { escapable: true, place: entry.name, ...(fight.faction !== undefined ? { faction: fight.faction } : {}), ext: { sites: { site: site.id, entry: entry.id, gate: true } } },
    },
    origin: { by: OWNER, ref: site.id },
  }
  return draftOf(state, ACT_GATE, `${entry.name}有人守著，要先過這一關。`, 'gate', [], {
    timeline: [beat(state, 'site.gate', `${entry.name}有人守著。`, { site: site.id, entry: entry.id })],
    launch: [launch],
  })
}

/** 進去（第 3 項）；from 是地下通道時，換掉的是 prev 那一處（先結束它）。 */
function enterDraft(k: Kernel, state: GameState, site: SiteEntity, entry: SiteEntryDef, land: Landing, prev: SiteRun | null, viaMove = false): ReportDraft {
  const changes: Change[] = []
  if (prev) changes.push(...closeMap(state, prev.map))
  const opened = openChanges(k, state, site, entry, land, !viaMove)
  changes.push(...opened.changes)
  const summary = `你從${entry.name}進了${site.name}（${floorName(k, site, opened.floor)}）。`
  const alarm = viaMove ? null : alarmBeat(state, entry)
  const hz = hazardOnEnter(k, state, site, opened.floor)
  changes.push(...(hz?.changes ?? []))
  const d = draftOf(state, ACT_ENTER, `${summary}${hz?.line ?? ''}`, 'entered', changes, {
    timeline: [beat(state, 'site.enter', summary, { site: site.id, entry: entry.id, floor: opened.floor }), ...(alarm ? [alarm] : []), ...(hz?.beats ?? [])],
    triggers: [enterFloor(site, opened.floor)],
  })
  return prev ? endDraft(k, state, prev, 'left', { site: prev.id, entry: prev.entry, to: site.id }, d) : d
}

// ---- 同一處裡換層（第 6 項） ----

/** 換到另一層的變更：map.sheet（看過的）、map.at、map.ext（守備換成那一層的）、run.floor。 */
export function floorChanges(k: Kernel, state: GameState, site: SiteEntity, run: SiteRun, floor: string, at?: string): Change[] {
  const instance = state.maps.instances[run.map]!
  const map = mapOfSite(k, site)
  const def = map ? sheetOfMap(map, floor) : undefined
  if (!def) throw new ActionBlocked(`${site.name}沒有 ${floor} 這一層。`)
  const spot = spawnOn(def, at)
  if (spot === null) throw new ActionBlocked(`${site.name}的${floorName(k, site, floor)}沒有地方可以站。`)
  const sheet = new Sheet(def, instance.sheets[floor]?.cells ?? {})
  const marker = typeof spot === 'string' ? sheet.marker(spot) : undefined
  const [x, y] = marker ? marker.at : (spot as [number, number])
  const pos: GridPos = { map: run.map, sheet: floor, x, y }
  const sites = readSites(state)
  return [
    { op: 'map.sheet', map: run.map, sheet: floor, seen: revealed(k, state, instance, def, pos) },
    { op: 'map.at', to: pos },
    { op: 'map.ext', map: run.map, value: { ...clone(instance.ext ?? {}), guards: guardsOf(site, floor) } },
    sitesChange({ ...sites, run: { ...run, floor } }),
  ]
}

function floorDraft(k: Kernel, state: GameState, site: SiteEntity, run: SiteRun, s: SiteSetup): ReportDraft {
  const map = mapOfSite(k, site)
  const def = defaultEntry(site)
  const land = moveLanding(site, def, map, s)
  const floor = land.floor
  const changed = floor !== run.floor
  const name = floorName(k, site, floor)
  const summary = changed ? `你到了${site.name}的${name}。` : `你在${site.name}的${name}換了個位置。`
  const hz = changed ? hazardOnEnter(k, state, site, floor) : null
  return draftOf(state, ACT_FLOOR, `${summary}${hz?.line ?? ''}`, changed ? 'floor' : 'moved', [...floorChanges(k, state, site, run, floor, land.at), ...(hz?.changes ?? [])], {
    timeline: [beat(state, 'site.floor', summary, { site: site.id, floor, from: run.floor }), ...(hz?.beats ?? [])],
    ...(changed ? { triggers: [enterFloor(site, floor)] } : {}),
  })
}

// ---- 從街上點了入口、前往另一處：先報一份，再開活動 ----

/** 點了入口（進入<要地>：<入口>、前往<要地>：<入口>）：一份 sites.go，帶 launch 開活動 site。能不能進現在就問（不成立丟 ActionBlocked）。 */
export function goDraft(k: Kernel, state: GameState, siteId: string, entryId: string): ReportDraft {
  const site = siteOf(k, siteId)
  const entry = site?.entries.find((e) => e.id === entryId)
  if (!site || !entry) throw new ActionBlocked(`沒有這個入口（${siteId}：${entryId}）。`)
  const why = entryBlock(k, state, entry)
  if (why) throw new ActionBlocked(why)
  return draftOf(state, ACT_GO, `你走向${site.name}的${entry.name}。`, 'go', [], {
    launch: [{ kind: ACTIVITY, setup: { site: site.id, entry: entry.id }, origin: { by: OWNER, ref: site.id } }],
  })
}

// ---- 離開（第 5 項） ----

/** 離開的變更與去處：from 在街上是 move 回那一格；from 是另一處要地是開那一處。 */
function backChanges(k: Kernel, state: GameState, entry: SiteEntryDef, run: SiteRun): { changes: Change[]; triggers: ReportTrigger[]; to: string; beats: TimelineBeat[]; line: string } {
  const gone = closeMap(state, run.map)
  if (isStreetFrom(entry.from)) {
    if (!k.effects.has('move')) throw new ActionBlocked(NO_STREET)
    const res = k.effects.resolve([{ kind: 'move', block: entry.from.block, at: entry.from.facility }], effectCtx(k, state, { source: 'builtin' }))
    if (res.errors.length) throw new ActionBlocked(`回不到街上（${res.errors.join('；')}）。`)
    return { changes: [...gone, sitesChange(sitesWithoutRun(state)), ...res.changes], triggers: [], to: entry.from.block, beats: [], line: '' }
  }
  const other = siteOf(k, entry.from.site)
  const floor = other ? floorId(other, entry.from.floor) : null
  if (!other || !floor) throw new ActionBlocked('通道的另一頭走不回去。')
  const back = defaultEntry(other)
  const opened = openChanges(k, state, other, back, { floor, at: entry.from.at })
  const hz = hazardOnEnter(k, state, other, floor)
  return { changes: [...gone, ...opened.changes, ...(hz?.changes ?? [])], triggers: [enterFloor(other, floor)], to: other.id, beats: hz?.beats ?? [], line: hz?.line ?? '' }
}

/** 站在入口（land.at）上離開。 */
export function leaveDraft(k: Kernel, state: GameState, entryId: string): ReportDraft {
  const run = readRun(state)
  const site = run && run.kind === 'site' ? siteOf(k, run.id) : null
  const entry = site?.entries.find((e) => e.id === entryId)
  if (!run || !site || !entry) throw new ActionBlocked('現在不在要地裡，或這處要地沒有這個入口。')
  const here = placeOf(state)
  const g = gridHere(k, state)
  const marker = g?.sheet.markerAt(g.at.x, g.at.y)
  const land = landOf(site, entry)
  if (!here || here.id !== site.id || here.sheet !== land.floor || marker?.id !== land.at) throw new ActionBlocked(`要走到${entry.name}（${floorName(k, site, land.floor)}）才能離開。`)
  const back = backChanges(k, state, entry, run)
  const summary = isStreetFrom(entry.from) ? `你從${entry.name}離開了${site.name}。` : `你從${entry.name}回到另一頭。`
  const d = draftOf(state, ACT_LEAVE, `${summary}${back.line}`, 'left', back.changes, {
    timeline: [beat(state, 'site.leave', summary, { site: site.id, entry: entry.id, to: back.to }), ...back.beats],
    ...(back.triggers.length ? { triggers: back.triggers } : {}),
  })
  return endDraft(k, state, run, 'left', { site: site.id, entry: entry.id }, d)
}

// ---- 戰敗被接受之後（第 7 項） ----

/** 往上找一處第一個在街上的入口（地下通道的入口一路往回找；找不到是 null）。 */
export function streetEntry(k: Kernel, entry: SiteEntryDef, depth = 0): SiteEntryDef | null {
  if (isStreetFrom(entry.from)) return entry
  if (depth > 6) return null
  const other = siteOf(k, entry.from.site)
  if (!other) return null
  const own = other.entries.find((e) => isStreetFrom(e.from))
  return own ?? streetEntry(k, defaultEntry(other), depth + 1)
}

/**
 * 戰敗接受之後 run 還在：人還在這份實例上 → 關掉、清 run、回到入口外面；已經不在（戰敗的事件把人帶去別處）→ 只關掉、清 run。
 * 兩種都帶 activity.end（kind site、outcome thrown）。
 */
export function thrownDraft(k: Kernel, state: GameState, run: SiteRun): ReportDraft {
  const site = run.kind === 'site' ? siteOf(k, run.id) : null
  const changes: Change[] = state.maps.instances[run.map] ? closeMap(state, run.map) : []
  const standing = state.maps.at?.map === run.map
  let back: string | null = null
  if (standing && site) {
    const entry = site.entries.find((e) => e.id === run.entry) ?? defaultEntry(site)
    const out = streetEntry(k, entry)
    if (out && isStreetFrom(out.from) && k.effects.has('move')) {
      const res = k.effects.resolve([{ kind: 'move', block: out.from.block, at: out.from.facility }], effectCtx(k, state, { source: 'builtin' }))
      if (!res.errors.length) {
        changes.push(...res.changes)
        back = out.from.block
      }
    }
  }
  changes.push(sitesChange(sitesWithoutRun(state)))
  const name = site?.name ?? run.id
  const summary = standing ? '你被丟了出來。' : `你已經不在${name}裡了。`
  const d = draftOf(state, ACT_THROWN, summary, standing ? 'thrown' : 'cleared', changes, {
    timeline: [beat(state, 'site.thrown', summary, { site: run.id, entry: run.entry, ...(back ? { to: back } : {}) })],
  })
  return endDraft(k, state, run, 'thrown', { site: run.id, entry: run.entry, outside: back !== null }, d)
}

// ---- 格子上的項目 ----

/** 站在街上入口設施的標記上：每個入口一項「進入<要地>：<入口>」；requires 不成立灰掉。 */
export function streetUses(k: Kernel, ctx: GridCtx, marker: MarkerDef): GridUse[] {
  if (!isStreetMapKind(ctx.map.kind)) return []
  const block = ctx.state.location.block
  const out: GridUse[] = []
  for (const site of sitesOf(k)) {
    for (const e of site.entries) {
      if (!isStreetFrom(e.from) || e.from.block !== block || e.from.facility !== marker.id) continue
      out.push({ id: `${USE_ENTER}:${site.id}:${e.id}`, name: `進入${site.name}：${e.name}`, block: entryBlock(k, ctx.state, e) })
    }
  }
  return out
}

/** 在要地裡：站在入口（land.at、同一層）列「離開」；站在地下通道這一頭的標記上列「前往<另一處>」。 */
export function insideUses(k: Kernel, ctx: GridCtx, marker: MarkerDef): GridUse[] {
  const run = readRun(ctx.state)
  if (!run || run.kind !== 'site' || run.map !== ctx.at.map) return []
  const site = siteOf(k, run.id)
  if (!site) return []
  const out: GridUse[] = []
  for (const e of site.entries) {
    const land = landOf(site, e)
    if (land.at !== marker.id || land.floor !== ctx.at.sheet) continue
    out.push({ id: `${USE_LEAVE}:${e.id}`, name: `離開：${e.name}`, block: isStreetFrom(e.from) && !k.effects.has('move') ? NO_STREET : null })
  }
  for (const other of sitesOf(k)) {
    for (const e of other.entries) {
      if (isStreetFrom(e.from) || e.from.site !== site.id || e.from.at !== marker.id || floorId(site, e.from.floor) !== ctx.at.sheet) continue
      out.push({ id: `${USE_CROSS}:${other.id}:${e.id}`, name: `前往${other.name}：${e.name}`, block: entryBlock(k, ctx.state, e) })
    }
  }
  return out
}

/** 做一個格子上的項目（id 是 usesOf 列出來的）。不認得的 id 丟錯。 */
export function useHere(k: Kernel, state: GameState, id: string): ReportDraft {
  const [kind, a, b] = id.split(':')
  if ((kind === USE_ENTER || kind === USE_CROSS) && a && b) return goDraft(k, state, a, b)
  if (kind === USE_LEAVE && a) return leaveDraft(k, state, a)
  throw new Error(`這裡沒有「${id}」可以做。`)
}
