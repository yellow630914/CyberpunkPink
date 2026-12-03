// L6 功能 sites 的資料與純函式：內容種類 site 的型別與格式檢查、狀態 state.ext.sites 的形狀、查詢（M6-sites；dev/work/M6-sites.md；SITES 1.3、15 節；DATA 14.4 節；dev/adr/0021 W93～W103）。
// 不碰登錄表（登錄在 index.ts）。
//
// 內容種類 site（不 overridable）：
//   { id, name, district, grade: 1～5, owner?: 勢力 id, map: special_map 的 id（kind 'site'）,
//     floors: [{ id: 圖的 id, name, access? }]（和地圖的 sheets 一一對應、同順序；access 只存、不讀：W100）,
//     entries: [{ id, name, from: { block, facility } | { site, floor, at }, land: { floor, at: E 標記的 id }, requires?, fight?: { foes, faction?, cover? } }],
//     guards?: { <圖的 id>: { <G 標記的 id>: { foes, faction? } } }, memory?: [記憶旗標的名字（site:<id>:<事> 的 <事>）] }
// 樓層的寫法（W93）：整數是第幾層（從 1 起）、字串是那一層的 id（＝圖的 id）。
//
// 狀態 state.ext.sites = { run?: { kind: 'site' | 'area', id, map, entry, floor, since }, seq }：進行中（活動 site）＝ run 在。floor 是圖的 id；seq 是進來過幾次（area 留給 M6-areas）。

import type { Change, Condition, ContentEntry, GameState, Kernel, SheetDef, SpecialMapEntry, UnitRef } from '../../core'
import { Sheet, isRecord, isSafeInt } from '../../core'

export const OWNER = 'sites'
export const KIND = 'site'
export const ACTIVITY = 'site'
export const EXT = 'sites'
/** 報告的 action（改狀態的入口都是純函式，回傳報告草稿）。go 是「從街上點了入口」那一份（帶 launch 開活動 site）；gate 是入口要先打一場的那一份（帶 launch 開戰） */
export const ACT_GO = 'sites.go'
export const ACT_GATE = 'sites.gate'
export const ACT_ENTER = 'sites.enter'
export const ACT_FLOOR = 'sites.floor'
export const ACT_LEAVE = 'sites.leave'
export const ACT_THROWN = 'sites.thrown'
/** 觸發點 enter_floor 的名字（EVENTS 3.1；範圍 site 已經在 event_scopes.json） */
export const ENTER_FLOOR = 'enter_floor'
/** 格子的「這一格能做的事」的 id 前綴 */
export const USE_ENTER = 'sites.enter'
export const USE_LEAVE = 'sites.leave'
export const USE_CROSS = 'sites.cross'

/** 活動 site 進行中放行的 doing 前綴（工單 M6-sites 第 33 行；quest 自己加 commit:quest. 與 quest.start） */
export const SITE_ALLOW: readonly string[] = [
  'commit:sites.', 'site.start', 'grid.', 'commit:grid.', 'battle.', 'commit:battle.', 'chain:battle_end', 'battle.retry',
  'event.start', 'commit:event.', 'scene.start', 'commit:scene.', 'commit:defeat.', 'commit:gear.', 'commit:drug.', 'commit:medical.', 'chain:free_action',
]

export interface SiteFloor {
  id: string
  name: string
  access?: unknown
}

export type SiteFrom = { block: string; facility: string } | { site: string; floor: string | number; at: string }

export interface SiteFight {
  foes: UnitRef[]
  faction?: string
  cover?: string | { ally: number[]; foe: number[] }
}

export interface SiteEntryDef {
  id: string
  name: string
  from: SiteFrom
  land: { floor: string | number; at: string }
  requires?: Condition | Condition[]
  fight?: SiteFight
}

export interface SiteGuard {
  foes: UnitRef[]
  faction?: string
}

export interface SiteEntity extends ContentEntry {
  name: string
  district: string
  grade: number
  owner?: string
  map: string
  floors: SiteFloor[]
  entries: SiteEntryDef[]
  guards?: Record<string, Record<string, SiteGuard>>
  memory?: string[]
}

export interface SiteRun {
  kind: 'site' | 'area'
  id: string
  /** 地圖實例的 id */
  map: string
  /** 這一次是從哪個入口進來的（被丟出來時回到它的 from） */
  entry: string
  /** 現在在哪一層（圖的 id） */
  floor: string
  /** 進來的總分鐘 */
  since: number
}

export interface SitesState {
  run?: SiteRun
  seq: number
  /** 任務區域：存著不關的那一份實例（區 id → 實例 id；M6-areas 的 never、days） */
  kept?: Record<string, string>
  /** 任務區域：每一區進去過幾次（區 id → 次數；重擺的亂數用途照它） */
  visits?: Record<string, number>
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

export const isStreetFrom = (f: SiteFrom): f is { block: string; facility: string } => 'block' in f

// ---- 狀態 ----

/** 讀 state.ext.sites：沒有、或壞掉的部分當成空的（回傳的是新的物件）。 */
export function readSites(state: Pick<GameState, 'ext'>): SitesState {
  const raw = state.ext[EXT]
  const r = isRecord(raw) ? raw : {}
  const run = r.run
  const ok = isRecord(run) && (run.kind === 'site' || run.kind === 'area') && isText(run.id) && isText(run.map) && isText(run.entry) && isText(run.floor) && typeof run.since === 'number'
  const kept = isRecord(r.kept) ? Object.fromEntries(Object.entries(r.kept).filter((e): e is [string, string] => isText(e[1]))) : {}
  const visits = isRecord(r.visits) ? Object.fromEntries(Object.entries(r.visits).filter((e): e is [string, number] => isSafeInt(e[1]) && e[1] >= 0)) : {}
  return {
    ...(ok ? { run: { kind: run.kind as 'site' | 'area', id: run.id as string, map: run.map as string, entry: run.entry as string, floor: run.floor as string, since: run.since as number } } : {}),
    seq: isSafeInt(r.seq) && r.seq >= 0 ? r.seq : 0,
    ...(Object.keys(kept).length ? { kept } : {}), ...(Object.keys(visits).length ? { visits } : {}),
  }
}

/** state.ext.sites 去掉 run 的樣子（離開、被丟出來之後寫回去；kept、visits、seq 留著）。 */
export function sitesWithoutRun(state: Pick<GameState, 'ext'>): SitesState {
  const { run: _run, ...rest } = readSites(state)
  return rest
}

export const readRun = (state: Pick<GameState, 'ext'>): SiteRun | null => readSites(state).run ?? null

/** 把整份 state.ext.sites 換成新的值的變更。 */
export const sitesChange = (value: SitesState): Change => ({ op: 'ext', key: EXT, value })

// ---- 查詢 ----

/** 一處要地（內容種類 site）。查不到是 null。 */
export function siteOf(k: Pick<Kernel, 'content'>, id: string): SiteEntity | null {
  return (k.content.hasKind(KIND) ? (k.content.get<SiteEntity>(KIND, id) ?? null) : null)
}

/** 每一處要地，照 id 排。 */
export function sitesOf(k: Pick<Kernel, 'content'>): SiteEntity[] {
  return k.content.hasKind(KIND) ? k.content.list<SiteEntity>(KIND).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)) : []
}

/** 樓層的寫法（整數第幾層、字串圖的 id）對成圖的 id；不在這處要地的樓層裡是 null。 */
export function floorId(site: Pick<SiteEntity, 'floors'>, f: unknown): string | null {
  if (isSafeInt(f)) return f >= 1 && f <= site.floors.length ? site.floors[f - 1]!.id : null
  return isText(f) && site.floors.some((x) => x.id === f) ? f : null
}

/** 這處要地的地圖定義。 */
export function mapOfSite(k: Pick<Kernel, 'content'>, site: Pick<SiteEntity, 'map'>): SpecialMapEntry | null {
  return k.content.hasKind('special_map') ? (k.content.get<SpecialMapEntry>('special_map', site.map) ?? null) : null
}

export const sheetOfMap = (map: SpecialMapEntry, id: string): SheetDef | undefined => map.sheets.find((s) => s.id === id)

/** 一張圖的標記，照掃描順序（由上到下、由左到右）。 */
export const markersScan = (def: SheetDef) => [...(def.cells ?? [])].sort((a, b) => a.at[1] - b.at[1] || a.at[0] - b.at[0])

export function floorName(k: Pick<Kernel, 'content'>, site: SiteEntity, id: string): string {
  const f = site.floors.find((x) => x.id === id)
  if (isText(f?.name)) return f!.name
  const map = mapOfSite(k, site)
  return map ? (sheetOfMap(map, id)?.name ?? id) : id
}

/** 入口的落腳處：圖的 id 與站的位置（標記 id）。 */
export function landOf(site: SiteEntity, e: SiteEntryDef): { floor: string; at: string } {
  return { floor: floorId(site, e.land.floor) ?? String(e.land.floor), at: e.land.at }
}

/** 預設的入口（事件的 move、沒指定入口時）：第一個從街上來的，沒有就第一個。 */
export const defaultEntry = (site: SiteEntity): SiteEntryDef => site.entries.find((e) => isStreetFrom(e.from)) ?? site.entries[0]!

/**
 * 在這一層落腳的地方：at 有寫是那個標記（查不到回 null）；沒寫是掃描順序第一個 E，沒有 E 是第一個走得上去的格子。
 * 回傳 openMap 的 at（標記 id 或座標）。
 */
export function spawnOn(def: SheetDef, at?: string): string | [number, number] | null {
  if (at !== undefined) return (def.cells ?? []).some((m) => m.id === at) ? at : null
  const e = markersScan(def).find((m) => m.mark === 'E')
  if (e) return e.id
  const sheet = new Sheet(def)
  for (let y = 0; y < sheet.h; y++) for (let x = 0; x < sheet.w; x++) if (sheet.walkable(x, y)) return [x, y]
  return null
}

// ---- 格式檢查（單筆；不查別的內容） ----

const FROM_BLOCK = ['block', 'facility']
const FROM_SITE = ['site', 'floor', 'at']
const floorLike = (v: unknown): boolean => isText(v) || (isSafeInt(v) && v >= 1)

function fromProblems(raw: unknown, at: string): string[] {
  if (!isRecord(raw)) return [`${at}：要是 { block, facility }（街上的設施）或 { site, floor, at }（另一處要地的一層一格）`]
  const street = raw.block !== undefined || raw.facility !== undefined
  const tunnel = raw.site !== undefined || raw.floor !== undefined || raw.at !== undefined
  if (street && tunnel) return [`${at}：block、facility 與 site、floor、at 不能一起寫`]
  if (street) {
    const p = FROM_BLOCK.filter((x) => !isText(raw[x])).map((x) => `${at}.${x} 要是非空字串`)
    return p
  }
  if (tunnel) {
    const p = FROM_SITE.filter((x) => (x === 'floor' ? !floorLike(raw[x]) : !isText(raw[x]))).map((x) => `${at}.${x} 要是${x === 'floor' ? '樓層（整數第幾層或圖的 id）' : '非空字串'}`)
    return p
  }
  return [`${at}：要是 { block, facility }（街上的設施）或 { site, floor, at }（另一處要地的一層一格）`]
}

export function foesProblems(raw: unknown, at: string): string[] {
  if (!Array.isArray(raw) || raw.length === 0) return [`${at} 要是敵人的陣列（每一筆 { from, ... }）`]
  return raw.flatMap((f, i) => (isRecord(f) && isText(f.from) ? [] : [`${at}[${i}] 要是 { from, ... }`]))
}

export function fightProblems(raw: unknown, at: string): string[] {
  if (!isRecord(raw)) return [`${at}：要是 { foes, faction?, cover? }`]
  const p = foesProblems(raw.foes, `${at}.foes`)
  if (raw.faction !== undefined && !isText(raw.faction)) p.push(`${at}.faction 要是勢力的 id`)
  if (raw.cover !== undefined && !isText(raw.cover) && !isRecord(raw.cover)) p.push(`${at}.cover 要是遮蔽配置的名字或逐格的寫法`)
  return p
}

export function requiresProblems(k: Pick<Kernel, 'conditions'>, raw: unknown, at: string): string[] {
  if (raw === undefined) return []
  if (Array.isArray(raw)) return raw.flatMap((c, i) => k.conditions.validate(c, `${at}[${i}]`))
  return k.conditions.validate(raw, at)
}

/** 內容種類 site 一筆的格式（載入時；不查別的內容）。 */
export function siteProblems(k: Pick<Kernel, 'conditions'>, e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.name)) p.push('要有 name')
  if (!isText(e.district)) p.push('要有 district（區的 id）')
  if (!(isSafeInt(e.grade) && e.grade >= 1 && e.grade <= 5)) p.push('grade 要是 1～5 的整數')
  if (e.owner !== undefined && !isText(e.owner)) p.push('owner 要是勢力的 id')
  if (!isText(e.map)) p.push('要有 map（地圖的 id，special_map）')
  let floorIds: string[] = []
  if (!Array.isArray(e.floors) || e.floors.length === 0) p.push('floors 要是樓層的陣列，至少一層')
  else {
    e.floors.forEach((f, i) => {
      if (!isRecord(f) || !isText(f.id) || !isText(f.name)) p.push(`floors[${i}] 要是 { id（圖的 id）, name, access? }`)
    })
    floorIds = e.floors.filter(isRecord).map((f) => String(f.id))
    if (new Set(floorIds).size !== floorIds.length) p.push('floors 的 id 不能重複')
  }
  if (!Array.isArray(e.entries) || e.entries.length === 0) p.push('entries 要是入口的陣列，至少一個')
  else {
    const ids: string[] = []
    e.entries.forEach((x, i) => {
      const at = `entries[${i}]`
      if (!isRecord(x)) return void p.push(`${at}：要是 { id, name, from, land, requires?, fight? }`)
      if (!isText(x.id)) p.push(`${at}.id 要是入口的 id`)
      else ids.push(x.id)
      if (!isText(x.name)) p.push(`${at}.name 要是入口的名字`)
      p.push(...fromProblems(x.from, `${at}.from`))
      if (!isRecord(x.land) || !floorLike(x.land.floor) || !isText(x.land.at)) p.push(`${at}.land 要是 { floor, at }（at 是那一層的 E 標記）`)
      p.push(...requiresProblems(k, x.requires, `${at}.requires`))
      if (x.fight !== undefined) p.push(...fightProblems(x.fight, `${at}.fight`))
    })
    if (new Set(ids).size !== ids.length) p.push('entries 的 id 不能重複')
  }
  if (e.guards !== undefined) {
    if (!isRecord(e.guards)) p.push('guards 要是 { <圖的 id>: { <G 標記的 id>: { foes, faction? } } }')
    else {
      for (const [floor, posts] of Object.entries(e.guards)) {
        if (!isRecord(posts)) { p.push(`guards.${floor} 要是 { <G 標記的 id>: { foes, faction? } }`); continue }
        for (const [marker, post] of Object.entries(posts)) {
          const at = `guards.${floor}.${marker}`
          if (!isRecord(post)) { p.push(`${at} 要是 { foes, faction? }`); continue }
          p.push(...foesProblems(post.foes, `${at}.foes`))
          if (post.faction !== undefined && !isText(post.faction)) p.push(`${at}.faction 要是勢力的 id`)
        }
      }
    }
  }
  if (e.memory !== undefined && !(Array.isArray(e.memory) && e.memory.every(isText))) p.push('memory 要是記憶旗標的名字（字串）的陣列')
  return p
}

// ---- 載入之後的檢查（查別的內容） ----

const FOE_SOURCES = ['actor', 'unit']

/** 這種單位的來源有沒有人提供（actor、unit 是核心的）。 */
export const hasFoeSource = (k: Pick<Kernel, 'battle'>, from: string): boolean => FOE_SOURCES.includes(from) || !!k.battle.getUnitSource(from)

/**
 * 載入之後的檢查：地圖存在、種類是 site、floors 對得上（和地圖的 sheets 一一對應、同順序）；每個 land.at 是那一層的 E；from 查得到；
 * guards 的層與標記查得到而且是 G；fight.foes 每一筆的 from 有人提供單位來源。回傳問題，每一條寫出是哪處要地。
 */
export function siteReadyProblems(k: Kernel): string[] {
  const p: string[] = []
  for (const site of sitesOf(k)) {
    const at = `${KIND}/${site.id}`
    const map = mapOfSite(k, site)
    if (!map) {
      p.push(`${at}：map ${site.map} 查不到（special_map）`)
      continue
    }
    if (map.kind !== 'site') p.push(`${at}：地圖 ${site.map} 的 kind 要是 site（拿到 ${String(map.kind)}）`)
    const sheetIds = map.sheets.map((s) => s.id)
    const floorIds = site.floors.map((f) => f.id)
    if (sheetIds.length !== floorIds.length || sheetIds.some((id, i) => id !== floorIds[i])) {
      p.push(`${at}：floors（${floorIds.join('、')}）要和地圖 ${site.map} 的 sheets（${sheetIds.join('、')}）一一對應、同順序`)
    }
    if (k.content.hasKind('district') && !k.content.has('district', site.district)) p.push(`${at}：district ${site.district} 查不到`)
    if (site.owner !== undefined && k.content.hasKind('faction') && !k.content.has('faction', site.owner)) p.push(`${at}：owner ${site.owner} 查不到（faction）`)
    const foeSource = (from: string): boolean => hasFoeSource(k, from)
    site.entries.forEach((e, i) => {
      const where = `${at}：entries[${i}]（${e.id}）`
      const land = floorId(site, e.land.floor)
      if (!land) p.push(`${where}.land.floor ${String(e.land.floor)} 不是這處要地的樓層`)
      else {
        const sheet = sheetOfMap(map, land)
        const marker = sheet ? (sheet.cells ?? []).find((m) => m.id === e.land.at) : undefined
        if (!marker) p.push(`${where}.land.at ${e.land.at} 在 ${land} 上查不到`)
        else if (marker.mark !== 'E') p.push(`${where}.land.at ${e.land.at} 要是 E（入口）標記（拿到 ${marker.mark}）`)
      }
      if (isStreetFrom(e.from)) {
        if (k.content.hasKind('block')) {
          const b = k.content.get('block', e.from.block)
          if (!b) p.push(`${where}.from.block ${e.from.block} 查不到`)
          else if (!isRecord(b.facilities) || !Object.prototype.hasOwnProperty.call(b.facilities, e.from.facility)) p.push(`${where}.from.facility ${e.from.facility} 不是街區 ${e.from.block} 的設施`)
        }
      } else {
        const other = siteOf(k, e.from.site)
        if (!other) p.push(`${where}.from.site ${e.from.site} 查不到`)
        else {
          const fl = floorId(other, e.from.floor)
          const om = mapOfSite(k, other)
          if (!fl) p.push(`${where}.from.floor ${String(e.from.floor)} 不是要地 ${other.id} 的樓層`)
          else if (om && !(sheetOfMap(om, fl)?.cells ?? []).some((m) => m.id === (e.from as { at: string }).at)) p.push(`${where}.from.at ${e.from.at} 在 ${other.id} 的 ${fl} 上查不到`)
        }
      }
      for (const f of e.fight?.foes ?? []) if (!foeSource(f.from)) p.push(`${where}.fight.foes：沒有「${f.from}」這種單位的來源（還沒有功能註冊它）`)
    })
    for (const [floor, posts] of Object.entries(site.guards ?? {})) {
      const fl = floorId(site, floor)
      const sheet = fl ? sheetOfMap(map, fl) : undefined
      if (!fl || !sheet) {
        p.push(`${at}：guards.${floor} 不是這處要地的樓層`)
        continue
      }
      for (const [marker, post] of Object.entries(posts)) {
        const m = (sheet.cells ?? []).find((c) => c.id === marker)
        if (!m) p.push(`${at}：guards.${floor}.${marker} 在 ${fl} 上查不到`)
        else if (m.mark !== 'G') p.push(`${at}：guards.${floor}.${marker} 要是 G（保全崗）標記（拿到 ${m.mark}）`)
        for (const f of post.foes) if (!foeSource(f.from)) p.push(`${at}：guards.${floor}.${marker}.foes：沒有「${f.from}」這種單位的來源（還沒有功能註冊它）`)
      }
    }
  }
  return p
}

/** 警告（不擋）：入口少於兩個，或每個入口都有 fight（SITES 1.3「至少兩種，其中一種不用打」）。 */
export function siteWarnings(k: Pick<Kernel, 'content'>): string[] {
  const w: string[] = []
  for (const site of sitesOf(k)) {
    if (site.entries.length < 2) w.push(`要地 ${site.id}（${site.name}）只有 ${site.entries.length} 個入口：SITES 1.3 要求至少兩種，其中一種不用打。`)
    else if (site.entries.every((e) => e.fight !== undefined)) w.push(`要地 ${site.id}（${site.name}）的每個入口都要先打一場：SITES 1.3 要求至少有一種不用打。`)
  }
  return w
}
