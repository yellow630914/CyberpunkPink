// L6 功能 sites 的任務區域那一半（上）：資料與純函式：內容種類 area 與規則表 area_rule 的型別與格式檢查、查詢、光線、給畫面的視圖
// （M6-areas；dev/work/M6-areas.md；SITES 第 11 節；DISTRICTS 1.3；dev/adr/0021 W104、W105、W108、W109）。不碰登錄表（登錄在 index.ts）；進出與格子上的事在 areaRun.ts。
//
// 內容種類 area（不 overridable）：
//   { id, name, district, grade: 1～5, map: special_map 的 id（kind 'area'；1～4 張）, entrance: { block, facility }, requires?: 條件或條件的陣列,
//     light: 'dark' | 'lit' | 'night', refresh: { mode: 'never' | 'leave' | 'days' | 'week' | 'state' | 'regen', days?: 1 以上的整數（days、regen）, state?: 區域狀態的 id（state） },
//     rotate?: special_map 的 id 陣列（只和 week 一起：第一張是 map，每週輪下一張；M7-world-gaps）, flood?: { floors, mode?, tide?, state? }（漲潮與淹水）, gen?: { carve?, counts? }（只和 regen 一起）,
//     encounters: { <鍵>: { foes, faction?, cover? } }, traps: { <鍵>: { name?, check?: { attr, skill, dc? }, fail: 效果[], fight?: <encounters 的鍵> } },
//     caches: { <鍵>: { give: 效果[] } | { table: [{ weight, give: 效果[] }] } } }
//   版面上的 M、P、L 用 cells[].kind 寫它對到 encounters、traps、caches 的哪一個鍵（W104）；R 是安全點；E 是入口（只在第 1 層、恰好一個）。
// 規則表 area_rule（overridable，id default）：DEFAULT_AREA_RULES。

import type { Condition, ContentEntry, GameState, GridCtx, GridSheetCtx, Kernel, MapInstance, SheetDef, SpecialMapEntry } from '../../core'
import { ATTR_IDS, blankState, weekNumberOf, effectCtx, genSpecProblems, gridHere, isRecord, isSafeInt, pointKey, segmentOf, sightHere } from '../../core'
import type { SiteFight } from './model'
import { fightProblems, hasFoeSource, markersScan, readRun, requiresProblems } from './model'
import { floodActive, floodedFloors } from './flood'
import { genSpecOf } from './regen'
import { refreshRoom } from './refresh'
import type { MarkerView } from './views'
import { markersOfSheet } from './views'

export const AREA_KIND = 'area'
export const RULE_KIND = 'area_rule'
export const LIGHTS = ['dark', 'lit', 'night'] as const
export type AreaLight = (typeof LIGHTS)[number]
/** 刷新的方式（M7-world-gaps 加了 week、state、regen）：never 不重擺；leave 每次進去重擺；days 隔 n 天重擺；week 每週換輪替的下一張圖；state 每次那種區域狀態（例：淹水）新發生就重擺；regen 整張重新生成（days 預設 1）。 */
export const REFRESH_MODES = ['never', 'leave', 'days', 'week', 'state', 'regen'] as const
export type RefreshMode = (typeof REFRESH_MODES)[number]
/** 夜晚的時段（黃金時段與深夜；SITES 第 11 節）。 */
export const NIGHT_SEGMENTS: readonly string[] = ['prime', 'late']
/** 地圖實例 ext 的鍵：開這一份的日子（days 的區用） */
export const OPENED = 'opened'
/** 地圖實例 ext 的鍵：開這一份是第幾週（week 的區用）、開這一份時進行中的區域狀態的 key（state 的區用）。M7-world-gaps */
export const WEEK = 'week'
export const STATE_KEY = 'state_key'

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

// ---- 規則表 ----

export interface AreaRules {
  /** 陷阱察覺的 DC（trap.check.dc 沒寫時） */
  trap_dc: number
  /** 暗而沒有光時陷阱的 DC 再加幾 */
  dark_dc: number
  /** 察覺陷阱擲什麼（trap.check 沒寫時） */
  trap_check: { attr: string; skill: string }
  /** 有光的條件（對主角）；預設帶 light 標籤的物品 */
  light_if: Condition
  /** 暗而有光時看得多遠 */
  light_sight: number
  /** night 的區在白天看得多遠 */
  lit_sight: number
  /** 短休花幾分鐘 */
  rest_minutes: number
  /** 重擺時離 E、<、>、H、R 的曼哈頓距離要大於這個數 */
  keep_away: number
  /** 營地睡一覺花幾分鐘（M7-world-gaps） */
  camp_minutes: number
  /** 營地睡一覺回生命上限的幾成（0～1；和露宿同一個量級） */
  camp_rate: number
  /** 兩次營地睡一覺之間至少隔幾小時 */
  camp_gap_hours: number
  /** 要地警報進行中，走一步花幾分鐘（0 是不花；M7-world-gaps） */
  alarm_step_minutes: number
}

export const DEFAULT_AREA_RULES: AreaRules = {
  trap_dc: 13, dark_dc: 3, trap_check: { attr: 'intellect', skill: 'investigate' },
  light_if: { kind: 'has_item', tag: 'light' }, light_sight: 3, lit_sight: 5, rest_minutes: 30, keep_away: 1,
  camp_minutes: 480, camp_rate: 0.1, camp_gap_hours: 16, alarm_step_minutes: 1,
}

const INT_FIELDS: Array<[keyof AreaRules, number, number]> = [
  ['trap_dc', 1, 40], ['dark_dc', 0, 20], ['light_sight', 1, 9], ['lit_sight', 1, 9], ['rest_minutes', 1, 1440], ['keep_away', 0, 10],
  ['camp_minutes', 1, 1440], ['camp_gap_hours', 0, 1000], ['alarm_step_minutes', 0, 60],
]

/** 規則表 area_rule 一筆的格式。 */
export function areaRuleProblems(k: Pick<Kernel, 'conditions'>, e: Record<string, unknown>): string[] {
  const p: string[] = []
  for (const [key, lo, hi] of INT_FIELDS) if (e[key] !== undefined && !(isSafeInt(e[key]) && e[key] >= lo && e[key] <= hi)) p.push(`${key} 要是 ${lo}～${hi} 的整數`)
  if (e.trap_check !== undefined) {
    const c = e.trap_check
    if (!isRecord(c) || !(ATTR_IDS as readonly string[]).includes(c.attr as string) || !isText(c.skill)) p.push(`trap_check 要是 { attr（${ATTR_IDS.join('、')} 其中一個）, skill }`)
  }
  if (e.camp_rate !== undefined && !(typeof e.camp_rate === 'number' && Number.isFinite(e.camp_rate) && e.camp_rate >= 0 && e.camp_rate <= 1)) p.push('camp_rate 要是 0～1 的數字')
  if (e.light_if !== undefined) p.push(...k.conditions.validate(e.light_if, 'light_if'))
  return p
}

/** 現在生效的規則：資料 area_rule/default 蓋掉內建的預設（格式不對的欄位忽略）。 */
export function areaRules(k: Pick<Kernel, 'content' | 'conditions'>): AreaRules {
  const out: AreaRules = { ...DEFAULT_AREA_RULES, trap_check: { ...DEFAULT_AREA_RULES.trap_check }, light_if: { ...DEFAULT_AREA_RULES.light_if } }
  const e = k.content.hasKind(RULE_KIND) ? k.content.get<ContentEntry & Record<string, unknown>>(RULE_KIND, 'default') : undefined
  if (!e) return out
  const bad = new Set(areaRuleProblems(k, e).map((m) => m.split(/[ .：]/)[0]))
  for (const [key] of INT_FIELDS) if (e[key] !== undefined && !bad.has(key)) (out[key] as unknown) = e[key]
  if (e.camp_rate !== undefined && !bad.has('camp_rate')) out.camp_rate = e.camp_rate as number
  if (e.trap_check !== undefined && !bad.has('trap_check')) out.trap_check = { attr: (e.trap_check as { attr: string }).attr, skill: (e.trap_check as { skill: string }).skill }
  if (e.light_if !== undefined && !bad.has('light_if')) out.light_if = e.light_if as Condition
  return out
}

// ---- 內容 ----

export interface AreaTrap {
  name?: string
  check?: { attr: string; skill: string; dc?: number }
  fail: unknown[]
  fight?: string
}
/** 潮汐：每天漲 per_day 次，每次從週期的開頭起 high_hours 小時是高潮（offset_hours 把開頭往後挪）。 */
export interface AreaTide { per_day: number; high_hours: number; offset_hours?: number }
/** 漲潮與淹水（M7-world-gaps；SITES 第 11 節）：floors 是圖的 id；mode 預設 sink（淹水時進不去那幾層），open 是只有淹水時才進得去；淹水＝潮汐在高潮，或區域狀態 state 進行中。 */
export interface AreaFlood { floors: string[]; mode?: 'sink' | 'open'; tide?: AreaTide; state?: string }
/** 整張重新生成的參數：每一層挖幾步（預設 [25, 40]）、每一種記號放幾個（預設 R [1,1]、M [1,3]、P [0,1]、L [1,2]；沒有對應資料的鍵就不放）。 */
export interface AreaGen { carve?: [number, number]; counts?: Partial<Record<'M' | 'P' | 'L' | 'R', [number, number]>> }
export type AreaCache = { give: unknown[] } | { table: Array<{ weight: number; give: unknown[] }> }

export interface AreaEntity extends ContentEntry {
  name: string
  district: string
  grade: number
  map: string
  entrance: { block: string; facility: string }
  requires?: Condition | Condition[]
  light: AreaLight
  refresh: { mode: RefreshMode; days?: number; state?: string }
  /** 每週輪替的其他小圖（M7-world-gaps；只和 refresh.mode: week 一起）：輪替表是 [map, ...rotate] */
  rotate?: string[]
  /** 漲潮與淹水（M7-world-gaps） */
  flood?: AreaFlood
  /** 整張重新生成的參數（M7-world-gaps；只和 refresh.mode: regen 一起） */
  gen?: AreaGen
  encounters: Record<string, SiteFight>
  traps: Record<string, AreaTrap>
  caches: Record<string, AreaCache>
}

/** 一個任務區域。查不到是 null。 */
export function areaOf(k: Pick<Kernel, 'content'>, id: string): AreaEntity | null {
  return k.content.hasKind(AREA_KIND) ? (k.content.get<AreaEntity>(AREA_KIND, id) ?? null) : null
}

/** 每一個任務區域，照 id 排。 */
export function areasOf(k: Pick<Kernel, 'content'>): AreaEntity[] {
  return k.content.hasKind(AREA_KIND) ? k.content.list<AreaEntity>(AREA_KIND).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)) : []
}

/** 這個區的地圖定義（special_map）。 */
export function mapOfArea(k: Pick<Kernel, 'content'>, area: Pick<AreaEntity, 'map'>): SpecialMapEntry | null {
  return k.content.hasKind('special_map') ? (k.content.get<SpecialMapEntry>('special_map', area.map) ?? null) : null
}

/**
 * 這一刻這個區用哪一張地圖（special_map 的 id）：refresh.mode 是 week 而且寫了 rotate 時，輪替表 [map, ...rotate] 照週數輪（第 n 週用第 (n − 1) mod 長度 張；第 1 週是 map）；
 * 其餘都是 map。第一個週一 06:00 起是第 1 週，之前是第 0 週（輪到最後一張）。
 */
export function areaMapIdAt(k: Pick<Kernel, 'timeRules'>, state: Pick<GameState, 'time'>, area: Pick<AreaEntity, 'map' | 'rotate' | 'refresh'>): string {
  if (area.refresh.mode !== 'week' || !area.rotate?.length) return area.map
  const list = [area.map, ...area.rotate]
  const week = weekNumberOf(state.time, k.timeRules)
  return list[(((week - 1) % list.length) + list.length) % list.length]!
}

/** 離開之後存著不關的區（never、days）。 */
export const isKept = (area: Pick<AreaEntity, 'refresh'>): boolean => area.refresh.mode !== 'leave'

/** 樓層的寫法（整數第幾層、字串圖的 id）對成圖的 id；不在這個區的圖裡是 null。 */
export function areaFloorId(map: SpecialMapEntry, f: unknown): string | null {
  if (isSafeInt(f)) return f >= 1 && f <= map.sheets.length ? map.sheets[f - 1]!.id : null
  return isText(f) && map.sheets.some((s) => s.id === f) ? f : null
}

export const areaFloorName = (map: SpecialMapEntry | null, id: string): string => map?.sheets.find((s) => s.id === id)?.name ?? id

/** 標記對到區資料的哪一組鍵（M 遭遇、P 陷阱、L 藏貨）。 */
export const KEYED_MARKS: Record<string, 'encounters' | 'traps' | 'caches'> = { M: 'encounters', P: 'traps', L: 'caches' }

// ---- 格式檢查（單筆；不查別的內容） ----

function recordProblems(raw: unknown, at: string, each: (v: unknown, at: string) => string[]): string[] {
  if (raw === undefined) return []
  if (!isRecord(raw)) return [`${at} 要是 { <鍵>: ... }`]
  return Object.entries(raw).flatMap(([key, v]) => each(v, `${at}.${key}`))
}

function trapProblems(v: unknown, at: string): string[] {
  if (!isRecord(v)) return [`${at} 要是 { name?, check?, fail, fight? }`]
  const p: string[] = []
  if (v.name !== undefined && !isText(v.name)) p.push(`${at}.name 要是非空字串`)
  if (v.check !== undefined) {
    const c = v.check
    if (!isRecord(c) || !(ATTR_IDS as readonly string[]).includes(c.attr as string) || !isText(c.skill) || (c.dc !== undefined && !(isSafeInt(c.dc) && c.dc >= 1 && c.dc <= 40))) {
      p.push(`${at}.check 要是 { attr（${ATTR_IDS.join('、')} 其中一個）, skill, dc?（1～40）}`)
    }
  }
  if (!Array.isArray(v.fail)) p.push(`${at}.fail 要是效果的陣列（可以是空的）`)
  if (v.fight !== undefined && !isText(v.fight)) p.push(`${at}.fight 要是 encounters 的鍵`)
  return p
}

function cacheProblems(v: unknown, at: string): string[] {
  if (!isRecord(v)) return [`${at} 要是 { give } 或 { table }`]
  if (v.give !== undefined && v.table !== undefined) return [`${at}：give 與 table 只能寫一個`]
  if (v.give !== undefined) return Array.isArray(v.give) ? [] : [`${at}.give 要是效果的陣列`]
  if (v.table === undefined) return [`${at}：要寫 give（固定給的）或 table（照權重擲一次）`]
  if (!Array.isArray(v.table) || v.table.length === 0) return [`${at}.table 要是 [{ weight, give }] 的陣列，至少一筆`]
  const p = v.table.flatMap((row, i) => {
    if (!isRecord(row)) return [`${at}.table[${i}] 要是 { weight, give }`]
    const q: string[] = []
    if (!(typeof row.weight === 'number' && Number.isFinite(row.weight) && row.weight > 0)) q.push(`${at}.table[${i}].weight 要是大於 0 的數字`)
    if (!Array.isArray(row.give)) q.push(`${at}.table[${i}].give 要是效果的陣列`)
    return q
  })
  return p
}

const isRange = (v: unknown, lo: number, hi: number): boolean => Array.isArray(v) && v.length === 2 && isSafeInt(v[0]) && isSafeInt(v[1]) && v[0] >= lo && v[1] >= v[0] && v[1] <= hi

function genProblemsOf(raw: unknown): string[] {
  if (!isRecord(raw)) return ['gen 要是 { carve?, counts? }']
  const p = Object.keys(raw).filter((x) => x !== 'carve' && x !== 'counts').map((x) => `gen.${x} 不是 gen 的欄位（只有 carve、counts）`)
  if (raw.carve !== undefined && !isRange(raw.carve, 1, 500)) p.push('gen.carve 要是 [最少, 最多]，1～500 的整數')
  if (raw.counts !== undefined) {
    if (!isRecord(raw.counts)) p.push('gen.counts 要是 { M?, P?, L?, R?: [最少, 最多] }')
    else {
      for (const [mark, v] of Object.entries(raw.counts)) {
        if (!['M', 'P', 'L', 'R'].includes(mark)) p.push(`gen.counts.${mark} 不是記號（只有 M、P、L、R）`)
        else if (!isRange(v, 0, 9)) p.push(`gen.counts.${mark} 要是 [最少, 最多]，0～9 的整數`)
      }
      const r = (raw.counts as Record<string, unknown>).R
      if (r !== undefined && isRange(r, 0, 9) && (r as number[])[0]! < 1) p.push('gen.counts.R 最少要 1（每一層至少一個安全點）')
    }
  }
  return p
}

function floodProblems(raw: unknown): string[] {
  if (!isRecord(raw)) return ['flood 要是 { floors, mode?, tide?, state? }']
  const p = Object.keys(raw).filter((x) => !['floors', 'mode', 'tide', 'state'].includes(x)).map((x) => `flood.${x} 不是 flood 的欄位（只有 floors、mode、tide、state）`)
  if (!Array.isArray(raw.floors) || raw.floors.length === 0 || !raw.floors.every(isText)) p.push('flood.floors 要是圖的 id 的陣列，至少一層')
  if (raw.mode !== undefined && raw.mode !== 'sink' && raw.mode !== 'open') p.push('flood.mode 要是 sink（淹水時進不去）或 open（只有淹水時進得去）')
  if (raw.tide === undefined && raw.state === undefined) p.push('flood：要寫 tide（潮汐）或 state（區域狀態）至少一樣')
  if (raw.state !== undefined && !isText(raw.state)) p.push('flood.state 要是區域狀態的 id')
  if (raw.tide !== undefined) {
    const t = raw.tide
    if (!isRecord(t)) p.push('flood.tide 要是 { per_day, high_hours, offset_hours? }')
    else {
      for (const x of Object.keys(t)) if (!['per_day', 'high_hours', 'offset_hours'].includes(x)) p.push(`flood.tide.${x} 不是 tide 的欄位（只有 per_day、high_hours、offset_hours）`)
      if (!(isSafeInt(t.per_day) && t.per_day >= 1 && t.per_day <= 24)) p.push('flood.tide.per_day 要是 1～24 的整數（每天漲幾次）')
      else if (!(typeof t.high_hours === 'number' && Number.isFinite(t.high_hours) && t.high_hours > 0 && t.high_hours < 24 / t.per_day)) p.push('flood.tide.high_hours 要大於 0、小於一個週期（24 ÷ per_day 小時）')
      if (t.offset_hours !== undefined && !(typeof t.offset_hours === 'number' && Number.isFinite(t.offset_hours) && t.offset_hours >= 0 && t.offset_hours < 24)) p.push('flood.tide.offset_hours 要是 0～24 之間的數字')
    }
  }
  return p
}

/** 內容種類 area 一筆的格式（載入時；不查別的內容）。 */
export function areaProblems(k: Pick<Kernel, 'conditions'>, e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.name)) p.push('要有 name')
  if (!isText(e.district)) p.push('要有 district（區的 id）')
  if (!(isSafeInt(e.grade) && e.grade >= 1 && e.grade <= 5)) p.push('grade 要是 1～5 的整數')
  if (!isText(e.map)) p.push('要有 map（地圖的 id，special_map）')
  if (!isRecord(e.entrance) || !isText(e.entrance.block) || !isText(e.entrance.facility)) p.push('entrance 要是 { block, facility }（街上的入口設施）')
  p.push(...requiresProblems(k, e.requires, 'requires'))
  if (!(LIGHTS as readonly unknown[]).includes(e.light)) p.push(`light 要是 ${LIGHTS.join('、')} 其中一個`)
  const r = e.refresh
  if (!isRecord(r) || !(REFRESH_MODES as readonly unknown[]).includes(r.mode)) p.push(`refresh 要是 { mode（${REFRESH_MODES.join('、')} 其中一個）, days?, state? }`)
  else {
    if (r.mode === 'days') {
      if (!(isSafeInt(r.days) && r.days >= 1)) p.push('refresh.days 要是 1 以上的整數（mode 是 days 時要寫）')
    } else if (r.mode === 'regen') {
      if (r.days !== undefined && !(isSafeInt(r.days) && r.days >= 1)) p.push('refresh.days 要是 1 以上的整數（mode 是 regen 時選填，沒寫是 1）')
    } else if (r.days !== undefined) p.push('refresh.days 只能和 mode: days 一起寫')
    if (r.mode === 'state') {
      if (!isText(r.state)) p.push('refresh.state 要是區域狀態的 id（mode 是 state 時要寫）')
    } else if (r.state !== undefined) p.push('refresh.state 只能和 mode: state 一起寫')
  }
  const mode = isRecord(r) ? r.mode : undefined
  if (e.rotate !== undefined) {
    if (mode !== 'week') p.push('rotate 只能和 refresh.mode: week 一起寫')
    if (!Array.isArray(e.rotate) || e.rotate.length === 0 || !e.rotate.every(isText)) p.push('rotate 要是地圖 id（special_map）的陣列，至少一張')
  }
  if (e.gen !== undefined) {
    if (mode !== 'regen') p.push('gen 只能和 refresh.mode: regen 一起寫')
    p.push(...genProblemsOf(e.gen))
  }
  if (e.flood !== undefined) p.push(...floodProblems(e.flood))
  p.push(...recordProblems(e.encounters, 'encounters', fightProblems))
  p.push(...recordProblems(e.traps, 'traps', trapProblems))
  p.push(...recordProblems(e.caches, 'caches', cacheProblems))
  return p
}

// ---- 載入之後的檢查（查別的內容） ----

/** 一張地圖（主圖或輪替的圖）的檢查：種類、層數、光、記號的鍵、安全點、入口、重擺放得下。 */
function mapReadyProblems(
  area: AreaEntity, mapId: string, map: SpecialMapEntry,
  encounters: Record<string, unknown>, traps: Record<string, unknown>, caches: Record<string, unknown>, rules: AreaRules,
): string[] {
  const p: string[] = []
  const at = `${AREA_KIND}/${area.id}`
  if (map.kind !== 'area') p.push(`${at}：地圖 ${mapId} 的 kind 要是 area（拿到 ${String(map.kind)}）`)
  if (map.sheets.length < 1 || map.sheets.length > 4) p.push(`${at}：地圖 ${mapId} 要有 1～4 張圖（拿到 ${map.sheets.length}）`)
  map.sheets.forEach((sheet, i) => {
    const where = `${at}：${sheet.id}`
    const cells = sheet.cells ?? []
    if (area.light === 'lit' && sheet.dark === true) p.push(`${where}：light 是 lit 的區，圖不能寫 dark: true`)
    if (area.light !== 'lit' && sheet.dark !== true) p.push(`${where}：light 是 ${area.light} 的區，每一張圖都要寫 dark: true`)
    for (const m of cells) {
      const group = KEYED_MARKS[m.mark]
      if (!group) continue
      const table = group === 'encounters' ? encounters : group === 'traps' ? traps : caches
      if (!isText(m.kind)) p.push(`${where}：${m.id}（${m.mark}）要用 kind 寫它對到 ${group} 的哪一個鍵`)
      else if (!Object.prototype.hasOwnProperty.call(table, m.kind)) p.push(`${where}：${m.id} 的 kind ${m.kind} 不是 ${group} 的鍵`)
    }
    if (!cells.some((m) => m.mark === 'R')) p.push(`${where}：每一層至少要有一個安全點（R）`)
    const entries = cells.filter((m) => m.mark === 'E').length
    if (i === 0 && entries !== 1) p.push(`${where}：第 1 層要恰好一個入口（E），拿到 ${entries} 個`)
    if (i > 0 && entries > 0) p.push(`${where}：只有第 1 層有入口（E），這一層有 ${entries} 個`)
    if (area.refresh.mode === 'leave' || area.refresh.mode === 'days' || area.refresh.mode === 'state') {
      const room = refreshRoom(sheet, rules.keep_away)
      if (room.room < room.movers) p.push(`${where}：重擺放不下（放得下的格子 ${room.room} 個，要搬的遭遇與藏貨 ${room.movers} 個）`)
    }
  })
  return p
}

/**
 * 載入之後的檢查：地圖存在、種類 area、1～4 張；light 與每張圖的 dark 對得上；每個 M／P／L 的 kind 查得到；fight 查得到；
 * fail、give 的每一筆效果驗得過；entrance 查得到；每一層至少一個 R；第 1 層恰好一個 E、其他層沒有；會重擺的區每一層放得下要搬的數量；敵人的單位來源都有人提供。
 */
export function areaReadyProblems(k: Kernel): string[] {
  const p: string[] = []
  const rules = areaRules(k)
  const ectx = effectCtx(k, blankState(1), { source: 'builtin' })
  for (const area of areasOf(k)) {
    const at = `${AREA_KIND}/${area.id}`
    const encounters = isRecord(area.encounters) ? area.encounters : {}
    const traps = isRecord(area.traps) ? area.traps : {}
    const caches = isRecord(area.caches) ? area.caches : {}
    for (const [key, f] of Object.entries(encounters)) {
      for (const foe of f.foes) if (!hasFoeSource(k, foe.from)) p.push(`${at}：encounters.${key}.foes：沒有「${foe.from}」這種單位的來源（還沒有功能註冊它）`)
    }
    for (const [key, t] of Object.entries(traps)) {
      if (t.fight !== undefined && !Object.prototype.hasOwnProperty.call(encounters, t.fight)) p.push(`${at}：traps.${key}.fight ${t.fight} 不是 encounters 的鍵`)
      p.push(...k.effects.validate(t.fail, ectx, `${at}：traps.${key}.fail`))
    }
    for (const [key, c] of Object.entries(caches)) {
      if ('give' in c) p.push(...k.effects.validate(c.give, ectx, `${at}：caches.${key}.give`))
      else c.table.forEach((row, i) => p.push(...k.effects.validate(row.give, ectx, `${at}：caches.${key}.table[${i}].give`)))
    }
    if (k.content.hasKind('district') && !k.content.has('district', area.district)) p.push(`${at}：district ${area.district} 查不到`)
    if (k.content.hasKind('block')) {
      const b = k.content.get('block', area.entrance.block)
      if (!b) p.push(`${at}：entrance.block ${area.entrance.block} 查不到`)
      else if (!isRecord(b.facilities) || !Object.prototype.hasOwnProperty.call(b.facilities, area.entrance.facility)) p.push(`${at}：entrance.facility ${area.entrance.facility} 不是街區 ${area.entrance.block} 的設施`)
    }
    const map = mapOfArea(k, area)
    if (!map) {
      p.push(`${at}：map ${area.map} 查不到（special_map）`)
      continue
    }
    p.push(...mapReadyProblems(area, area.map, map, encounters, traps, caches, rules))
    for (const id of area.rotate ?? []) {
      const alt = k.content.hasKind('special_map') ? k.content.get<SpecialMapEntry>('special_map', id) : undefined
      if (!alt) p.push(`${at}：rotate 的地圖 ${id} 查不到（special_map）`)
      else p.push(...mapReadyProblems(area, id, alt, encounters, traps, caches, rules))
    }
    const sheetIds = map.sheets.map((s) => s.id)
    for (const f of area.flood?.floors ?? []) if (!sheetIds.includes(f)) p.push(`${at}：flood.floors 的 ${f} 不是地圖 ${area.map} 的層（${sheetIds.join('、')}）`)
    if (area.flood && area.flood.floors.includes(sheetIds[0]!)) p.push(`${at}：flood.floors 不能包含第 1 層（入口那一層淹了就出不去）`)
    const stateIds = [area.flood?.state, area.refresh.state].filter((x): x is string => typeof x === 'string')
    if (k.content.hasKind('district_state')) for (const id of stateIds) if (!k.content.has('district_state', id)) p.push(`${at}：區域狀態 ${id} 查不到（district_state）`)
    if (area.refresh.mode === 'regen') {
      for (const sheet of map.sheets) {
        const bad = genSpecProblems(genSpecOf(area, sheet, 0, map.sheets.length))
        if (bad.length) p.push(`${at}：${sheet.id} 的生成參數不合格：${bad.join('；')}`)
      }
    }
  }
  return p
}

// ---- 光線 ----

/** 現在是不是夜晚（黃金時段、深夜）。 */
export const isNight = (k: Pick<Kernel, 'timeRules'>, state: Pick<GameState, 'time'>): boolean => NIGHT_SEGMENTS.includes(segmentOf(state.time, k.timeRules))

/** 主角現在有沒有光：area_rule.light_if 對主角成立；那種條件沒有人註冊就當沒有光。 */
export function hasLight(k: Pick<Kernel, 'content' | 'conditions' | 'stats' | 'timeRules'>, state: GameState): boolean {
  const cond = areaRules(k).light_if
  if (k.conditions.validate(cond).length) return false
  return k.conditions.test(cond, { state, stats: k.stats, timeRules: k.timeRules })
}

export interface Lighting {
  /** 現在是暗的（dark，或 night 而且是夜晚） */
  dark: boolean
  light: boolean
  /** 暗而沒有光：命中 −2（戰場的 dark）、察覺陷阱 DC +3 */
  blind: boolean
}

export function lightingOf(k: Pick<Kernel, 'content' | 'conditions' | 'stats' | 'timeRules'>, state: GameState, area: Pick<AreaEntity, 'light'>): Lighting {
  const dark = area.light === 'dark' || (area.light === 'night' && isNight(k, state))
  const light = hasLight(k, state)
  return { dark, light, blind: dark && !light }
}

/** k.grid.lightOf 的回答：只在這一份任務區域的實例上（進行中的那一份，或正在開的還沒提交的那一份）。 */
export function areaLight(k: Kernel, ctx: GridSheetCtx): number | void {
  const place = ctx.instance.place
  if (!place || place.where !== 'area') return
  const run = readRun(ctx.state)
  const committed = ctx.state.maps.instances[ctx.instance.id] !== undefined
  if (committed && !(run && run.kind === 'area' && run.map === ctx.instance.id)) return
  const area = areaOf(k, place.id)
  if (!area) return
  const rules = areaRules(k)
  const l = lightingOf(k, ctx.state, area)
  if (l.dark && l.light) return rules.light_sight
  if (area.light === 'night' && !l.dark) return rules.lit_sight
}

// ---- 給畫面的 ----

export interface AreaView {
  area: { id: string; name: string; district: string; grade: number }
  /** 第幾層（從 1 起）、共幾層、那一層的 id 與名字 */
  floor: { index: number; count: number; id: string; name: string }
  /** 區的光的設定 */
  light: AreaLight
  /** 現在是暗的 */
  dark: boolean
  /** 主角現在有光 */
  hasLight: boolean
  /** 這一刻看得多遠 */
  sight: number
  /** 刷新的方式；nextDay 是下次重擺的日子（days 的區是開的那一天加 days；never 沒有；leave 是每次進去） */
  refresh: { mode: RefreshMode; days?: number; state?: string; nextDay: number | null }
  /** 這一層看過而還沒處理的遭遇與藏貨 */
  pending: { encounters: number; caches: number }
  /** 漲潮與淹水（M7-world-gaps）：這個區沒有 flood 資料是 null；blocked 是現在被擋的層（圖的 id） */
  flood: { active: boolean; blocked: string[]; mode: 'sink' | 'open' } | null
  /** 現在站著的標記 */
  standing: string | null
  /** 這一層所有的標記（沒看過的 mark 是 'unknown'；M6 收尾修正批庚 7） */
  markers: MarkerView[]
}

/** 這一層看過而還沒處理的遭遇（M）與藏貨（L）的數量。 */
export function pendingOn(def: SheetDef, instance: MapInstance): { encounters: number; caches: number } {
  const st = instance.sheets[def.id]
  const out = { encounters: 0, caches: 0 }
  for (const m of markersScan(def)) {
    if (m.mark !== 'M' && m.mark !== 'L') continue
    if (st?.seen[m.at[1]]?.[m.at[0]] !== '1' || st.cells[pointKey(m.at[0], m.at[1])]?.used) continue
    if (m.mark === 'M') out.encounters += 1
    else out.caches += 1
  }
  return out
}

/** 現在在哪一個任務區域、第幾層、暗不暗、看得多遠（不在任務區域裡是 null）。 */
export function areaView(k: Kernel, state: GameState): AreaView | null {
  const run = readRun(state)
  const here = gridHere(k, state)
  const area = run && run.kind === 'area' ? areaOf(k, run.id) : null
  if (!run || !area || !here || here.instance.id !== run.map) return null
  const place = here.instance.place
  const index = place ? place.sheets.indexOf(here.at.sheet) + 1 : 1
  const l = lightingOf(k, state, area)
  const opened = here.instance.ext?.[OPENED]
  const nextDay = (area.refresh.mode === 'days' || area.refresh.mode === 'regen') && isSafeInt(opened) ? opened + (area.refresh.days ?? 1) : null
  const marker = here.sheet.markerAt(here.at.x, here.at.y)
  return {
    area: { id: area.id, name: area.name, district: area.district, grade: area.grade },
    floor: { index, count: place?.sheets.length ?? here.map.sheets.length, id: here.at.sheet, name: here.sheet.def.name },
    light: area.light, dark: l.dark, hasLight: l.light, sight: sightHere(k, { ...(here as GridCtx), instance: here.instance }),
    refresh: { mode: area.refresh.mode, ...(area.refresh.days !== undefined ? { days: area.refresh.days } : {}), ...(area.refresh.state !== undefined ? { state: area.refresh.state } : {}), nextDay },
    pending: pendingOn(here.sheet.def, here.instance),
    flood: area.flood ? { active: floodActive(k, state, area), blocked: floodedFloors(k, state, area), mode: area.flood.mode ?? 'sink' } : null,
    standing: marker?.id ?? null,
    markers: markersOfSheet(here.sheet.def, here.sheetState.seen, here.sheetState.cells, here.sheet),
  }
}

