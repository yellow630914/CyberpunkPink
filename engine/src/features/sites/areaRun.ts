// L6 功能 sites 的任務區域那一半（下）：進出、開哪一份地圖、格子上的事（遭遇、陷阱、藏貨、安全點）、戰敗、事件的 move
// （M6-areas；dev/work/M6-areas.md 第 2～9 項；SITES 第 11 節；dev/adr/0021 W103～W105、W108、W109）。
//
// 全部是純函式：讀狀態、回傳報告草稿（變更與觸發點）。要開別的活動（進去）寫在草稿的 launch 上。
// 「人在哪一個區」看地圖實例的 place（placeOf）；state.location 不動（W95）；活動就是 site（run.kind 是 area）。
// 開哪一份（W108）：never 第一次開、離開不關、用過的格子留著；leave 每次進去重擺 M 與 L 開一份新的、離開時關掉；days 同 never，隔了 days 天再進去就重擺開新的。
// 重擺的亂數：deriveRng(state.rng, 'sites/area/<id>/<第幾次進去>')，報告帶 { op: 'rng', advance: 1 }：同一個存檔、同一次進去擺出來一樣。

import type { BattleSetup, Change, GameState, GridCtx, GridEffect, GridSheetCtx, GridUse, Kernel, MapInstance, MarkerDef, ReportDraft, ReportTrigger, SheetDef, SpecialMapEntry, TimelineBeat } from '../../core'
import { ActionBlocked, DEGREE_NAME, clone, closeMap, deriveRng, districtStates, effectCtx, formatDuration, gridHere, instanceDef, isRecord, isSafeInt, isStreetMapKind, openMap, pointKey, restDone, rollCheck, sleepChanges, sleepGate, toMinutes, weekNumberOf } from '../../core'
import type { AreaEntity, AreaTrap } from './areas'
import { OPENED, STATE_KEY, WEEK, areaFloorId, areaFloorName, areaMapIdAt, areaOf, areaRules, areasOf, isKept, lightingOf, mapOfArea } from './areas'
import { NO_STREET, beat, draftOf, endDraft, entryBlock, placeName, revealed } from './enter'
import type { SiteEntryDef, SiteRun } from './model'
import { ACTIVITY, ENTER_FLOOR, ACT_ENTER, ACT_FLOOR, ACT_GO, ACT_LEAVE, ACT_THROWN, OWNER, readRun, readSites, sheetOfMap, sitesChange, sitesWithoutRun, spawnOn } from './model'
import { refreshMap } from './refresh'
import { regenMap } from './regen'

/** 格子上的項目的 id 前綴（站在街上入口設施；站在 E 離開；站在 L 翻找；站在 R 短休）。 */
export const USE_AREA = 'sites.area'
export const USE_EXIT = 'sites.exit'
export const USE_LOOT = 'sites.loot'
export const USE_REST = 'sites.rest'
export const USE_CAMP = 'sites.camp'
/** 報告的 action */
export const ACT_TRAP = 'sites.trap'
export const ACT_LOOT = 'sites.loot'
export const ACT_REST = 'sites.rest'
export const ACT_CAMP = 'sites.camp'
/** 觸發點 */
export const TRIGGER_OPEN = 'open'
export const TRIGGER_REST = 'rest'
/** run.entry：任務區域沒有入口的種類，只有一個進出口 */
export const AREA_ENTRY = 'entrance'

const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0

/** 觸發點的 where（enter_floor、open、rest 同一個形狀；EVENTS 3.1）。 */
export const areaWhere = (area: Pick<AreaEntity, 'id' | 'district'>, floor: string): Record<string, unknown> => ({ place: 'area', area: area.id, district: area.district, floor })
const trigger = (point: string, area: AreaEntity, floor: string): ReportTrigger => ({ point, where: areaWhere(area, floor) })

/** 這一個區的 requires 現在擋住的原因（一句完整的話）；成立是 null。 */
export function areaBlock(k: Kernel, state: GameState, area: AreaEntity): string | null {
  return entryBlock(k, state, { requires: area.requires } as SiteEntryDef)
}

const areaRun = (state: GameState): (SiteRun & { kind: 'area' }) | null => {
  const run = readRun(state)
  return run && run.kind === 'area' ? (run as SiteRun & { kind: 'area' }) : null
}
const used = (state: GameState, at: { map: string; sheet: string }, x: number, y: number): boolean => !!state.maps.instances[at.map]?.sheets[at.sheet]?.cells[pointKey(x, y)]?.used
const rngChange: Change = { op: 'rng', advance: 1 }

// ---- 活動 site 的 start（setup 有 area） ----

export interface AreaSetup {
  area: string
  floor?: string | number
  at?: string
  /** 從街上的入口設施點進來：要查 requires（事件的 move 不查） */
  via?: 'street'
}

export const isAreaSetup = (raw: unknown): boolean => isRecord(raw) && raw.area !== undefined

function parseAreaSetup(raw: unknown): AreaSetup {
  if (!isRecord(raw) || !isText(raw.area)) throw new ActionBlocked('要進哪一個任務區域？（setup 要寫 area）')
  return {
    area: raw.area,
    ...(typeof raw.floor === 'string' || typeof raw.floor === 'number' ? { floor: raw.floor } : {}),
    ...(typeof raw.at === 'string' ? { at: raw.at } : {}),
    ...(raw.via === 'street' ? { via: 'street' as const } : {}),
  }
}

/** 落腳處：沒寫 floor 是第 1 層（站在入口 E）；寫了 floor 是那一層，at 沒寫是那一層的第一個 E（沒有 E 是第一個走得上去的格子）。 */
function landingOf(area: AreaEntity, map: SpecialMapEntry, s: AreaSetup): { floor: string; at?: string } {
  const floor = s.floor === undefined ? map.sheets[0]!.id : areaFloorId(map, s.floor)
  if (!floor) throw new ActionBlocked(`${area.name}沒有第「${String(s.floor)}」層。`)
  if (s.at !== undefined && !(sheetOfMap(map, floor)?.cells ?? []).some((m) => m.id === s.at)) throw new ActionBlocked(`${area.name}的${areaFloorName(map, floor)}上沒有標記 ${s.at}。`)
  return { floor, ...(s.at !== undefined ? { at: s.at } : {}) }
}

/** 活動 site 的開始（任務區域）：回傳要提交的草稿。 */
export function startArea(k: Kernel, state: GameState, raw: unknown): ReportDraft[] {
  const s = parseAreaSetup(raw)
  const area = areaOf(k, s.area)
  if (!area) throw new ActionBlocked(`沒有「${s.area}」這個任務區域。`)
  const run = readRun(state)
  const inside = run !== null && state.maps.instances[run.map] !== undefined
  // 已經在同一個區裡：不重開，換層（事件的 move { area, floor }）；用現在這一份實例的地圖（每週輪替的圖可能和主圖不同）
  if (inside && run.kind === 'area' && run.id === area.id) return [floorDraft(k, state, area, instanceDef(k, state.maps.instances[run.map]!), run, s)]
  const map = k.content.hasKind('special_map') ? k.content.get<SpecialMapEntry>('special_map', areaMapIdAt(k, state, area)) : null
  if (!map) throw new ActionBlocked(`${area.name}的地圖現在打不開。`)
  if (inside) throw new ActionBlocked(`先離開${placeName(k, run)}。`)
  if (s.via === 'street') {
    const why = areaBlock(k, state, area)
    if (why) throw new ActionBlocked(why)
  }
  return [enterDraft(k, state, area, map, landingOf(area, map, s))]
}

interface Opened {
  changes: Change[]
  /** 實例的 id */
  map: string
  /** 這一次擺過（用了亂數） */
  shuffled: boolean
}

/** 站到一份存著的實例的某一格（進去時用同一份）：看過的格子、站的位置。 */
function standOn(k: Kernel, state: GameState, instance: MapInstance, land: { floor: string; at?: string }): Change[] {
  const def = sheetOfMap(instanceDef(k, instance), land.floor)
  if (!def) throw new ActionBlocked(`這個區沒有 ${land.floor} 這一層。`)
  const spot = spawnOn(def, land.at)
  if (spot === null) throw new ActionBlocked(`${def.name}沒有地方可以站。`)
  const marker = typeof spot === 'string' ? (def.cells ?? []).find((m) => m.id === spot) : undefined
  const [x, y] = marker ? marker.at : (spot as [number, number])
  const pos = { map: instance.id, sheet: land.floor, x, y }
  return [{ op: 'map.sheet', map: instance.id, sheet: land.floor, seen: revealed(k, state, instance, def, pos) }, { op: 'map.at', to: pos }]
}

/** 現在這一區進行中的指定區域狀態的 key（refresh.mode: state 用）；沒有是 ''。 */
const stateKeyOf = (k: Kernel, state: GameState, area: AreaEntity): string => {
  const id = area.refresh.state
  return id === undefined ? '' : (districtStates(k, state, area.district).find((x) => x.id === id)?.key ?? '')
}

/**
 * 開哪一份（W108；M7-world-gaps 加 week、state、regen）：存著的那份還能用就用它，否則（第一次、過期、leave）開一份新的。
 *   never 不換；leave 每次進去重擺 M、L；days 隔 days 天重擺；week 換了一週就開這一週輪到的圖（不重擺）；
 *   state 那種區域狀態每新發生一次就重擺（第一次進去用作者的版面）；regen 第一次與每隔 days（預設 1）天整張重新生成。
 */
function openArea(k: Kernel, state: GameState, area: AreaEntity, map: SpecialMapEntry, land: { floor: string; at?: string }, visit: number): Opened {
  const sites = readSites(state)
  const mode = area.refresh.mode
  const keptId = sites.kept?.[area.id]
  const kept = keptId !== undefined ? state.maps.instances[keptId] : undefined
  const changes: Change[] = []
  const week = weekNumberOf(state.time, k.timeRules)
  const stateKey = mode === 'state' ? stateKeyOf(k, state, area) : ''
  let shuffle = mode === 'leave'
  let regen = mode === 'regen' && !kept
  if (kept) {
    const opened = kept.ext?.[OPENED]
    const daysLeft = isSafeInt(opened) && state.time.day - opened >= (area.refresh.days ?? 1)
    const expired =
      (mode === 'days' && daysLeft) || (mode === 'regen' && (!isSafeInt(opened) || daysLeft)) ||
      (mode === 'week' && kept.ext?.[WEEK] !== week) ||
      (mode === 'state' && stateKey !== '' && kept.ext?.[STATE_KEY] !== stateKey)
    if (mode === 'leave' || expired) {
      changes.push(...closeMap(state, kept.id))
      shuffle = mode === 'leave' || mode === 'days' || mode === 'state'
      regen = mode === 'regen'
    } else return { changes: standOn(k, state, kept, land), map: kept.id, shuffled: false }
  }
  const ext: Record<string, unknown> = {
    grade: area.grade, dc_base: 10 + area.grade * 2, area: area.id,
    ...(mode === 'days' || mode === 'regen' ? { [OPENED]: state.time.day } : {}),
    ...(mode === 'week' ? { [WEEK]: week } : {}),
    ...(mode === 'state' ? { [STATE_KEY]: stateKey } : {}),
  }
  const place = { where: 'area' as const, id: area.id }
  const owner = `${OWNER}:area:${area.id}`
  if (!shuffle && !regen) {
    const sheet = sheetOfMap(map, land.floor)!
    const spot = spawnOn(sheet, land.at)
    if (spot === null) throw new ActionBlocked(`${sheet.name}沒有地方可以站。`)
    const o = openMap(k, state, map.id, { owner, sheet: land.floor, at: spot, place, ext })
    return { changes: [...changes, ...o.changes], map: o.id, shuffled: false }
  }
  const rng = deriveRng(state.rng, `sites/area/${area.id}/${visit}`)
  const seed = rng.state
  const keep = areaRules(k).keep_away
  const def = regen ? regenMap(area, map, () => rng.next(), keep) : refreshMap(map, () => rng.next(), keep)
  const sheet = sheetOfMap(def, land.floor)!
  const spot = spawnOn(sheet, land.at)
  if (spot === null) throw new ActionBlocked(`${sheet.name}沒有地方可以站。`)
  const o = openMap(k, state, def, { owner, sheet: land.floor, at: spot, place, ext, seed, by: OWNER })
  return { changes: [...changes, ...o.changes, rngChange], map: o.id, shuffled: true }
}

/** 進去：開（或沿用）實例、寫 run 與進去的次數、報告 sites.enter 帶 enter_floor。 */
function enterDraft(k: Kernel, state: GameState, area: AreaEntity, map: SpecialMapEntry, land: { floor: string; at?: string }): ReportDraft {
  const sites = readSites(state)
  const visit = (sites.visits?.[area.id] ?? 0) + 1
  const opened = openArea(k, state, area, map, land, visit)
  const run: SiteRun = { kind: 'area', id: area.id, map: opened.map, entry: AREA_ENTRY, floor: land.floor, since: toMinutes(state.time) }
  const kept = { ...(sites.kept ?? {}) }
  if (isKept(area)) kept[area.id] = opened.map
  else delete kept[area.id]
  const next = { ...sites, run, seq: sites.seq + 1, visits: { ...(sites.visits ?? {}), [area.id]: visit } } as ReturnType<typeof readSites>
  delete next.kept
  if (Object.keys(kept).length) next.kept = kept
  const summary = `你進了${area.name}（${areaFloorName(map, land.floor)}）。`
  return draftOf(state, ACT_ENTER, summary, 'entered', [...opened.changes, sitesChange(next)], {
    timeline: [beat(state, 'site.enter', summary, { area: area.id, floor: land.floor, visit, shuffled: opened.shuffled })],
    triggers: [trigger(ENTER_FLOOR, area, land.floor)],
  })
}

/** 已經在同一個區裡：換層（map.sheet、map.at、run.floor），不重開。 */
function floorDraft(k: Kernel, state: GameState, area: AreaEntity, map: SpecialMapEntry, run: SiteRun, s: AreaSetup): ReportDraft {
  const land = s.floor === undefined && s.at === undefined ? { floor: run.floor } : landingOf(area, map, { ...s, ...(s.floor === undefined ? { floor: run.floor } : {}) })
  const instance = state.maps.instances[run.map]!
  const changed = land.floor !== run.floor
  const name = areaFloorName(map, land.floor)
  const summary = changed ? `你到了${area.name}的${name}。` : `你在${area.name}的${name}換了個位置。`
  return draftOf(state, ACT_FLOOR, summary, changed ? 'floor' : 'moved', [...standOn(k, state, instance, land), sitesChange({ ...readSites(state), run: { ...run, floor: land.floor } })], {
    timeline: [beat(state, 'site.floor', summary, { area: area.id, floor: land.floor, from: run.floor })],
    ...(changed ? { triggers: [trigger(ENTER_FLOOR, area, land.floor)] } : {}),
  })
}

/** 走樓梯換到另一層（k.grid.onSheet）：run.floor 跟著換、發一次 enter_floor。 */
export function areaOnSheet(k: Kernel, ctx: GridSheetCtx & { from: string }): GridEffect | void {
  const run = areaRun(ctx.state)
  const place = ctx.instance.place
  if (!run || run.map !== ctx.instance.id || !place || place.where !== 'area' || !place.sheets.includes(ctx.at.sheet) || ctx.at.sheet === run.floor) return
  const area = areaOf(k, run.id)
  if (!area) return
  return {
    changes: [sitesChange({ ...readSites(ctx.state), run: { ...run, floor: ctx.at.sheet } })],
    triggers: [trigger(ENTER_FLOOR, area, ctx.at.sheet)],
  }
}

// ---- 從街上點了入口：先報一份，再開活動 ----

export function goAreaDraft(k: Kernel, state: GameState, areaId: string): ReportDraft {
  const area = areaOf(k, areaId)
  if (!area) throw new ActionBlocked(`沒有這個任務區域（${areaId}）。`)
  const why = areaBlock(k, state, area)
  if (why) throw new ActionBlocked(why)
  return draftOf(state, ACT_GO, `你走向${area.name}的入口。`, 'go', [], {
    launch: [{ kind: ACTIVITY, setup: { area: area.id, via: 'street' }, origin: { by: OWNER, ref: area.id } }],
  })
}

// ---- 離開、被丟出來 ----

/** 回到街上入口設施的變更；沒有人註冊 move 時丟 ActionBlocked。 */
function streetChanges(k: Kernel, state: GameState, area: AreaEntity): Change[] {
  if (!k.effects.has('move')) throw new ActionBlocked(NO_STREET)
  const res = k.effects.resolve([{ kind: 'move', block: area.entrance.block, at: area.entrance.facility }], effectCtx(k, state, { source: 'builtin' }))
  if (res.errors.length) throw new ActionBlocked(`回不到街上（${res.errors.join('；')}）。`)
  return res.changes
}

/** 站在第 1 層的 E 上離開：回到入口設施；leave 的區關掉實例，never、days 的存著。 */
export function exitAreaDraft(k: Kernel, state: GameState, areaId: string): ReportDraft {
  const run = areaRun(state)
  const area = run && run.id === areaId ? areaOf(k, areaId) : null
  if (!run || !area) throw new ActionBlocked('現在不在這個任務區域裡。')
  const here = gridHere(k, state)
  const marker = here?.sheet.markerAt(here.at.x, here.at.y)
  const map = state.maps.instances[run.map] ? instanceDef(k, state.maps.instances[run.map]!) : mapOfArea(k, area)
  if (!here || here.at.map !== run.map || marker?.mark !== 'E' || here.at.sheet !== (map?.sheets[0]?.id ?? '')) throw new ActionBlocked(`要走到${area.name}的入口（第 1 層）才能離開。`)
  const back = streetChanges(k, state, area)
  const changes: Change[] = [...(isKept(area) ? [] : closeMap(state, run.map)), sitesChange(sitesWithoutRun(state)), ...back]
  const summary = `你離開了${area.name}。`
  const d = draftOf(state, ACT_LEAVE, summary, 'left', changes, { timeline: [beat(state, 'site.leave', summary, { area: area.id, to: area.entrance.block })] })
  return endDraft(k, state, run, 'left', { area: area.id }, d)
}

/**
 * 戰敗接受之後 run 還在（W103）：人還在這份實例上 → 回到入口外面；已經不在（戰敗的事件把人帶去別處）→ 不搬。
 * 兩種都清掉 run；leave 的區關掉實例，never、days 的存著。帶 activity.end（kind site、outcome thrown）。
 */
export function thrownAreaDraft(k: Kernel, state: GameState, run: SiteRun): ReportDraft {
  const area = areaOf(k, run.id)
  const standing = state.maps.at?.map === run.map
  const exists = state.maps.instances[run.map] !== undefined
  const keep = !!area && isKept(area)
  const changes: Change[] = exists && !keep ? closeMap(state, run.map) : []
  let back: string | null = null
  if (standing && area) {
    try {
      changes.push(...streetChanges(k, state, area))
      back = area.entrance.block
    } catch (e) {
      if (!(e instanceof ActionBlocked)) throw e
      if (keep && exists) changes.push({ op: 'map.at', to: null })
    }
  }
  changes.push(sitesChange(sitesWithoutRun(state)))
  const summary = standing ? '你被丟了出來。' : `你已經不在${area?.name ?? run.id}裡了。`
  const d = draftOf(state, ACT_THROWN, summary, standing ? 'thrown' : 'cleared', changes, {
    timeline: [beat(state, 'site.thrown', summary, { area: run.id, ...(back ? { to: back } : {}) })],
  })
  return endDraft(k, state, run, 'thrown', { area: run.id, outside: back !== null }, d)
}

// ---- 戰鬥：遭遇 M、陷阱失敗的 fight ----

/** 開打的設定（遭遇與陷阱的 fight 共用）：暗而沒有光時戰場帶 dark（命中 −2 是戰鬥對 dark 的處理）。 */
function fightSetup(k: Kernel, state: GameState, area: AreaEntity, at: { map: string; sheet: string; x: number; y: number }, marker: MarkerDef, fight: { foes: unknown[]; faction?: string; cover?: string | { ally: number[]; foe: number[] } }, trap: boolean): BattleSetup {
  return {
    mode: 'meat',
    grade: area.grade as BattleSetup['grade'],
    allies: state.party.map((id) => ({ from: 'actor', id })),
    foes: clone(fight.foes) as BattleSetup['foes'],
    cover: clone(fight.cover ?? 'medium'),
    ...(lightingOf(k, state, area).blind ? { field: { dark: true } } : {}),
    origin: {
      escapable: true, place: marker.name, ...(fight.faction !== undefined ? { faction: fight.faction } : {}),
      ext: { by: OWNER, ref: area.id, sites: { area: area.id, map: at.map, sheet: at.sheet, marker: marker.id, at: [at.x, at.y], ...(trap ? { trap: true } : {}) } },
    },
  }
}

/** 站上 M：那一格沒有 used 就開打（走路的外殼只對沒 used 的格子問；這裡再看一次是不是在任務區域裡）。 */
export function onEncounter(k: Kernel, ctx: GridCtx, marker: MarkerDef): GridEffect | void {
  const run = areaRun(ctx.state)
  if (!run || run.map !== ctx.at.map || used(ctx.state, ctx.at, marker.at[0], marker.at[1])) return
  const area = areaOf(k, run.id)
  const fight = area && isText(marker.kind) ? area.encounters?.[marker.kind] : undefined
  if (!area || !fight) return
  return { battle: fightSetup(k, ctx.state, area, ctx.at, marker, fight, false), stop: true }
}

/** 打贏了：那一格 used（origin.ext.sites.marker 在）。輸了照戰敗走（W103）。 */
export function onBattleEnd(state: GameState, battle: { origin: { ext?: Record<string, unknown> } }, outcome: string): { changes: Change[] } | void {
  const s = battle.origin.ext?.sites
  if (outcome !== 'win' || !isRecord(s) || !isText(s.area) || !isText(s.marker) || !isText(s.map) || !isText(s.sheet) || !Array.isArray(s.at)) return
  if (!state.maps.instances[s.map]) return
  return { changes: [{ op: 'map.sheet', map: s.map, sheet: s.sheet, cells: { [pointKey(Number(s.at[0]), Number(s.at[1]))]: { used: true } } }] }
}

// ---- 陷阱 P ----

const rollBeat = (actor: string, roll: NonNullable<TimelineBeat['roll']>, text: string, data: Record<string, unknown>): TimelineBeat => ({
  layer: 'meat', actor, tag: 'grid.roll', roll, data, text: `${text}：${DEGREE_NAME[roll.degree]}（骰 ${roll.natural}，合計 ${roll.total}，對 DC ${roll.dc}）`,
})

/** 站上 P：沒有 used 就擲察覺（智識＋調查，DC 13；暗而沒有光 +3）；成功繞過，失敗照 fail，再看有沒有 fight。兩種都記 used。 */
export function onTrap(k: Kernel, ctx: GridCtx, marker: MarkerDef): GridEffect | void {
  const run = areaRun(ctx.state)
  const state = ctx.state
  if (!run || run.map !== ctx.at.map || used(state, ctx.at, marker.at[0], marker.at[1]) || !state.pc || !state.actors[state.pc]) return
  const area = areaOf(k, run.id)
  const trap: AreaTrap | undefined = area && isText(marker.kind) ? area.traps?.[marker.kind] : undefined
  if (!area || !trap) return
  const rules = areaRules(k)
  const l = lightingOf(k, state, area)
  const check = trap.check ?? rules.trap_check
  const dc = (trap.check?.dc ?? rules.trap_dc) + (l.blind ? rules.dark_dc : 0)
  const name = trap.name ?? marker.name
  const roll = rollCheck(k.stats, state, { actor: state.pc, attr: check.attr as never, skill: check.skill, dc, purpose: `sites/area/trap/${ctx.at.map}/${marker.id}`, tags: ['area', 'trap'] })
  const ok = roll.degree === 'critical' || roll.degree === 'success'
  const changes: Change[] = [rngChange, { op: 'map.sheet', map: ctx.at.map, sheet: ctx.at.sheet, cells: { [pointKey(marker.at[0], marker.at[1])]: { used: true } } }]
  let text: string
  if (ok) text = `你看到了${name}，繞過去。`
  else {
    const res = k.effects.resolve(trap.fail, effectCtx(k, state, { source: 'builtin' }))
    if (res.errors.length) text = `${name}發動了，可是後果沒能生效（${res.errors.join('；')}）。`
    else {
      changes.push(...res.changes)
      text = `${name}發動了${res.lines.length ? `：${res.lines.join('；')}` : ''}。`
    }
  }
  const fight = !ok && trap.fight !== undefined ? area.encounters?.[trap.fight] : undefined
  const report = draftOf(state, ACT_TRAP, text, ok ? 'avoided' : 'sprung', changes, {
    timeline: [rollBeat(state.pc, roll, `察覺${name}`, { marker: marker.id, dc, dark: l.blind, ok })],
  })
  return {
    followUps: [report],
    ...(fight ? { battle: fightSetup(k, state, area, ctx.at, marker, fight, true) } : {}),
    stop: true,
  }
}

// ---- 藏貨 L：翻找 ----

/** 站在 L 上（在任務區域裡）：回傳區、標記與那個藏貨；不是就 null。 */
function standingOn(k: Kernel, state: GameState, mark: string): { area: AreaEntity; here: NonNullable<ReturnType<typeof gridHere>>; marker: MarkerDef } | null {
  const run = areaRun(state)
  const here = gridHere(k, state)
  if (!run || !here || here.at.map !== run.map) return null
  const marker = here.sheet.markerAt(here.at.x, here.at.y)
  const area = areaOf(k, run.id)
  return area && marker && marker.mark === mark ? { area, here, marker } : null
}

export function lootDraft(k: Kernel, state: GameState): ReportDraft {
  const s = standingOn(k, state, 'L')
  if (!s) throw new ActionBlocked('這一格沒有可以翻找的東西。')
  const { area, here, marker } = s
  if (used(state, here.at, marker.at[0], marker.at[1])) throw new ActionBlocked('已經翻過了。')
  const cache = isText(marker.kind) ? area.caches?.[marker.kind] : undefined
  if (!cache) throw new ActionBlocked(`${marker.name}裡沒有東西。`)
  const changes: Change[] = []
  let give: unknown[]
  if ('give' in cache) give = cache.give
  else {
    const rng = deriveRng(state.rng, `sites/area/loot/${here.at.map}/${marker.id}`)
    give = rng.weighted(cache.table, (row) => row.weight).give
    changes.push(rngChange)
  }
  const res = k.effects.resolve(give, effectCtx(k, state, { source: 'builtin' }))
  if (res.errors.length) throw new ActionBlocked(`翻不了：${res.errors.join('；')}`)
  changes.push({ op: 'map.sheet', map: here.at.map, sheet: here.at.sheet, cells: { [pointKey(marker.at[0], marker.at[1])]: { used: true } } }, ...res.changes)
  const summary = res.lines.length ? `你翻找${marker.name}：${res.lines.join('；')}。` : `你翻找${marker.name}，什麼也沒有。`
  return draftOf(state, ACT_LOOT, summary, 'looted', changes, {
    timeline: [beat(state, 'area.loot', summary, { area: area.id, marker: marker.id })],
    triggers: [trigger(TRIGGER_OPEN, area, here.at.sheet)],
  })
}

// ---- 安全點 R：短休（長休與營地不做，W109） ----

export function restDraft(k: Kernel, state: GameState): ReportDraft {
  const s = standingOn(k, state, 'R')
  if (!s) throw new ActionBlocked('這一格不是安全點，不能短休。')
  const { area, here, marker } = s
  const minutes = areaRules(k).rest_minutes
  const changes: Change[] = [{ op: 'time', minutes }, ...restDone(k, state, 'breath')]
  const summary = `你在${marker.name}短休了 ${minutes} 分鐘。`
  return draftOf(state, ACT_REST, summary, 'rested', changes, {
    timeline: [beat(state, 'area.rest', summary, { area: area.id, marker: marker.id, minutes })],
    triggers: [trigger(TRIGGER_REST, area, here.at.sheet)],
  })
}

// ---- 長休與營地（M7-world-gaps；SITES 第 11 節「長休要在入口或標了營地的地方」） ----
//
// 營地＝第 1 層的入口 E，或標記 kind 是 'camp' 的安全點 R。睡一覺：花 camp_minutes 分鐘、隊上每個人感載與餘韻歸零、生命回上限的 camp_rate、發 rest.done（sleep，spot 'camp'）、
// 這一週睡了幾次的計數器 +1、觸發點 rest。兩次營地睡一覺之間至少隔 camp_gap_hours 小時（記在 state.ext.sites.camped）。
// 營地睡和別處睡共用間隔（M7-plan §9.12 AS 選 b；M7-engine-followups 第二輪第 10 項）：先問核心的 sleepGate（rest 回答「距上次睡一覺太近」），
// 計數器與 rest.done 走核心的 sleepChanges（帶 minutes），rest 在 rest.done（sleep）記上次睡醒的時間、喘口氣次數歸零。這裡仍不 import rest。

/** 營地的安全點標記（R 的 kind；R 的 kind 本來沒有用途） */
export const CAMP_KIND = 'camp'

/** 站在營地嗎：第 1 層的 E 或 kind 是 camp 的 R；回標記，不是回 null。 */
function campSpot(k: Kernel, state: GameState): { area: AreaEntity; here: NonNullable<ReturnType<typeof gridHere>>; marker: MarkerDef } | null {
  const run = areaRun(state)
  const here = gridHere(k, state)
  if (!run || !here || here.at.map !== run.map) return null
  const marker = here.sheet.markerAt(here.at.x, here.at.y)
  const area = areaOf(k, run.id)
  if (!area || !marker) return null
  const inst = state.maps.instances[run.map]
  const first = (inst ? instanceDef(k, inst) : mapOfArea(k, area))?.sheets[0]?.id
  if (marker.mark === 'E' && here.at.sheet === first) return { area, here, marker }
  if (marker.mark === 'R' && marker.kind === CAMP_KIND) return { area, here, marker }
  return null
}

/** 現在不能在營地睡一覺的原因（一句完整的話）；能是 null。距上次在營地睡太近、或共用的睡覺關卡擋住（核心的 sleepGate：別處睡過也算）。 */
export function campBlock(k: Kernel, state: GameState): string | null {
  const last = readSites(state).camped
  const gap = areaRules(k).camp_gap_hours * 60
  if (last !== undefined && gap > 0) {
    const since = toMinutes(state.time) - last
    if (since < gap) return `剛在營地睡醒，要再過 ${formatDuration(Math.ceil(gap - since))}才能再睡；累了可以先短休。`
  }
  return sleepGate(k, state, CAMP_KIND)
}

export function campDraft(k: Kernel, state: GameState): ReportDraft {
  const s = campSpot(k, state)
  if (!s) throw new ActionBlocked('這裡不是營地：長休要在入口，或標了營地的安全點。')
  const why = campBlock(k, state)
  if (why) throw new ActionBlocked(why)
  const { area, here, marker } = s
  const rules = areaRules(k)
  const ids = [...new Set(state.party)].filter((id) => !!state.actors[id])
  const changes: Change[] = [{ op: 'time', minutes: rules.camp_minutes }]
  for (const id of ids) {
    const a = state.actors[id]!
    if (a.load > 0) changes.push({ op: 'actor.track', id, track: 'load', delta: -a.load })
    if (a.afterglow > 0) changes.push({ op: 'actor.track', id, track: 'afterglow', delta: -a.afterglow })
    const max = k.stats.hasStat('max_hp') ? k.stats.stat(state, id, 'max_hp') : 20 + k.stats.effectiveAttr(state, id, 'body') * 2
    const heal = Math.max(0, Math.min(Math.floor(Math.round(max * rules.camp_rate * 1e6) / 1e6), max - a.hp))
    if (heal > 0) changes.push({ op: 'actor.track', id, track: 'hp', delta: heal })
  }
  const end = toMinutes(state.time) + rules.camp_minutes
  changes.push(...sleepChanges(k, state, { spot: CAMP_KIND, minutes: rules.camp_minutes }))
  changes.push(sitesChange({ ...readSites(state), camped: end }))
  // 感載與餘韻本來就是 0 的人睡醒，不寫「退了」（待修 0bi #28：AI 會把它寫成前幾天殘留的感覺）
  const gone = [...(changes.some((c) => c.op === 'actor.track' && c.track === 'load') ? ['感載'] : []), ...(changes.some((c) => c.op === 'actor.track' && c.track === 'afterglow') ? ['餘韻'] : [])]
  const summary = `你在${marker.name}睡了一覺（${Math.round(rules.camp_minutes / 60)} 小時）${gone.length > 0 ? `，${gone.join('與')}${gone.length > 1 ? '都' : ''}退了` : ''}。`
  return draftOf(state, ACT_CAMP, summary, 'camped', changes, {
    timeline: [beat(state, 'area.camp', summary, { area: area.id, marker: marker.id, minutes: rules.camp_minutes })],
    triggers: [trigger(TRIGGER_REST, area, here.at.sheet)],
  })
}

// ---- 格子上的項目 ----

/** 站在街上入口設施的標記上：每個區一項「進入<區名>」；requires 不成立灰掉。 */
export function areaStreetUses(k: Kernel, ctx: GridCtx, marker: MarkerDef): GridUse[] {
  if (!isStreetMapKind(ctx.map.kind)) return []
  const block = ctx.state.location.block
  return areasOf(k)
    .filter((a) => a.entrance.block === block && a.entrance.facility === marker.id)
    .map((a) => ({ id: `${USE_AREA}:${a.id}`, name: `進入${a.name}`, block: areaBlock(k, ctx.state, a) }))
}

/** 在任務區域裡：第 1 層的 E 列「離開」、L 列「翻找」、R 列「短休」。 */
export function areaInsideUses(k: Kernel, ctx: GridCtx, marker: MarkerDef): GridUse[] {
  const run = areaRun(ctx.state)
  if (!run || run.map !== ctx.at.map) return []
  const area = areaOf(k, run.id)
  if (!area) return []
  switch (marker.mark) {
    case 'E': {
      const inst = ctx.state.maps.instances[run.map]
      const map = inst ? instanceDef(k, inst) : mapOfArea(k, area)
      if (ctx.at.sheet !== map?.sheets[0]?.id) return []
      return [
        { id: `${USE_EXIT}:${area.id}`, name: `離開${area.name}`, block: k.effects.has('move') ? null : NO_STREET },
        { id: USE_CAMP, name: '睡一覺', block: campBlock(k, ctx.state) },
      ]
    }
    case 'L':
      return [{ id: USE_LOOT, name: '翻找', block: used(ctx.state, ctx.at, marker.at[0], marker.at[1]) ? '已經翻過了。' : null, auto: true }]
    case 'R':
      return [{ id: USE_REST, name: '短休', block: null, auto: true }, ...(marker.kind === CAMP_KIND ? [{ id: USE_CAMP, name: '睡一覺', block: campBlock(k, ctx.state) }] : [])]
    default:
      return []
  }
}

/** 做一個格子上的項目；不是任務區域的 id 回傳 null（讓要地那一半處理）。 */
export function areaUseHere(k: Kernel, state: GameState, id: string): ReportDraft | null {
  const [kind, a] = id.split(':')
  if (kind === USE_AREA && a) return goAreaDraft(k, state, a)
  if (kind === USE_EXIT && a) return exitAreaDraft(k, state, a)
  if (id === USE_LOOT) return lootDraft(k, state)
  if (id === USE_REST) return restDraft(k, state)
  if (id === USE_CAMP) return campDraft(k, state)
  return null
}

// ---- 事件的 move { area, floor?, at? }（director.move） ----

/**
 * 回答掛點 director.move 的 area：認得（寫了 area、沒寫 block、而且有任務區域的內容）就回 { kind, setup }；認得但寫錯回一句原因；
 * 不是它的（沒有任務區域的內容、不是 area）不回。
 */
export function answerAreaMove(k: Kernel, move: Record<string, unknown>): { kind: string; setup: Record<string, unknown> } | string | void {
  if (move.area === undefined || move.block !== undefined || !areasOf(k).length) return
  if (!isText(move.area)) return 'area 要是任務區域的 id'
  const area = areaOf(k, move.area)
  if (!area) return `任務區域 ${move.area} 查不到（內容種類 area）`
  const setup: Record<string, unknown> = { area: area.id }
  const map = mapOfArea(k, area)
  let floor: string | null = map?.sheets[0]?.id ?? null
  if (move.floor !== undefined) {
    floor = map ? areaFloorId(map, move.floor) : null
    if (!floor) return `任務區域 ${area.id} 沒有「${String(move.floor)}」這一層（共 ${map?.sheets.length ?? 0} 層：${(map?.sheets ?? []).map((s) => s.id).join('、')}）`
    setup.floor = floor
  }
  if (move.at !== undefined) {
    if (!isText(move.at)) return 'at 要是標記的 id'
    const def: SheetDef | undefined = map && floor ? sheetOfMap(map, floor) : undefined
    if (!def || !(def.cells ?? []).some((m) => m.id === move.at)) return `任務區域 ${area.id} 的 ${floor ?? '?'} 上沒有標記 ${String(move.at)}`
    setup.at = move.at
  }
  return { kind: ACTIVITY, setup }
}

