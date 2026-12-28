// studio/world：系列的編輯器與檢查工具（0cs-3E；SERIES 第 9 節、DATA 第 20 節；dev/work/0cs-3-series.md 3E）。
//   listSeries：世界裡所有的系列（資料寫的，加上由任務線推出來的故事系列）；編輯器「任務」底下的資料夾。
//   seriesMembers：一個系列的成員清單，依分段排好；每一個成員標出世界裡有沒有這一筆。
//   seriesFlags：依系列列出旗標的讀寫（系列自己的條件與效果、成員的內容）、讀了沒人寫、寫了沒人讀、引用不存在的成員。
//   exportSeries：一個系列匯出成世界包的一部分（系列本身加成員的內容，加上它們用到的新人物）。
// studio 不 import 功能：系列的格式（members、sections）在這裡只當資料讀（和 features/series/model.ts 的 SeriesEntry 同一個形狀），讀不懂的地方略過、不丟例外。
// 故事系列由任務線推出來（DATA 20.4）：一條 quest 加上 series 等於它的委託；資料裡寫了同 id 的系列以資料為準。
// 系列只是分組：這裡只讀、只報，不改任何內容。純函式。

import type { ContentEntry, WorldPack } from '../../core'
import { WORLDPACK_FORMAT, clone, isRecord } from '../../core'
import type { EntryScan } from './usage'
import { buildUsage } from './usage'
import type { WorldContext, WorldView } from './types'
import { buildView, findEntry, titleOf, winnerOf } from './view'

export type SeriesMemberType = 'quest' | 'commission' | 'event' | 'lead'
const MEMBER_TYPES: readonly string[] = ['quest', 'commission', 'event', 'lead']

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

// ---------------------------------------------------------------------------------------------------------------------
// 讀系列（資料寫的，或任務線推出來的）

interface SourceMember {
  type: SeriesMemberType
  id: string
  issuer?: { fixer?: string; npc?: string }
}

interface Source {
  id: string
  name: string
  kind: string
  /** true：資料裡沒有這個系列，是任務線推出來的 */
  derived: boolean
  /** 資料寫的那一筆（推出來的沒有） */
  entry?: ContentEntry
  members: SourceMember[]
  sections: Array<{ title: string; members: string[] }>
}

function dataMembers(entry: ContentEntry): SourceMember[] {
  const out: SourceMember[] = []
  const seen = new Set<string>()
  for (const m of Array.isArray(entry.members) ? (entry.members as unknown[]) : []) {
    if (!isRecord(m) || !isText(m.id) || !MEMBER_TYPES.includes(m.type as string) || seen.has(m.id)) continue
    seen.add(m.id)
    const issuer = isRecord(m.issuer) ? { ...(isText(m.issuer.fixer) ? { fixer: m.issuer.fixer } : {}), ...(isText(m.issuer.npc) ? { npc: m.issuer.npc } : {}) } : undefined
    out.push({ type: m.type as SeriesMemberType, id: m.id, ...(issuer && Object.keys(issuer).length > 0 ? { issuer } : {}) })
  }
  return out
}

function dataSections(entry: ContentEntry): Source['sections'] {
  const out: Source['sections'] = []
  for (const s of Array.isArray(entry.sections) ? (entry.sections as unknown[]) : []) {
    if (!isRecord(s) || !isText(s.title)) continue
    out.push({ title: s.title, members: Array.isArray(s.members) ? s.members.filter(isText) : [] })
  }
  return out
}

/** 任務線推出來的故事系列：成員是那條線與 series 等於它的委託（DATA 20.4）。 */
function derivedOf(view: WorldView, ctx: Pick<WorldContext, 'tables'>, id: string): Source | null {
  const q = findEntry(view, 'quest', id)
  if (!q) return null
  const entry = winnerOf(q).entry
  const members: SourceMember[] = [{ type: 'quest', id }]
  for (const c of view.kinds.commission ?? []) if (winnerOf(c).entry.series === id) members.push({ type: 'commission', id: c.id })
  return { id, name: titleOf(ctx.tables.quest, entry), kind: entry.line === 'legend' ? 'legend' : 'story', derived: true, members, sections: [] }
}

function sourceOf(view: WorldView, ctx: Pick<WorldContext, 'tables'>, id: string): Source | null {
  const s = findEntry(view, 'series', id)
  if (s) {
    const entry = winnerOf(s).entry
    return { id, name: titleOf(ctx.tables.series, entry), kind: isText(entry.kind) ? entry.kind : '', derived: false, entry, members: dataMembers(entry), sections: dataSections(entry) }
  }
  return derivedOf(view, ctx, id)
}

const existsIn = (view: WorldView, m: SourceMember): boolean => findEntry(view, m.type, m.id) !== undefined

// ---------------------------------------------------------------------------------------------------------------------
// 清單與成員

export interface SeriesListRow {
  id: string
  name: string
  kind: string
  /** true：任務線推出來的故事系列（資料裡沒有這一筆） */
  derived: boolean
  /** 成員數 */
  members: number
  /** 引用了不存在的成員數 */
  missing: number
}

/** 世界裡所有的系列：資料寫的（照 id 排）在前，任務線推出來的（照 id 排）在後；同 id 以資料為準。 */
export function listSeries(ctx: Pick<WorldContext, 'builtin' | 'packs' | 'tables'>): SeriesListRow[] {
  const view = buildView(ctx)
  const ids = (view.kinds.series ?? []).map((e) => e.id).sort()
  const taken = new Set(ids)
  const derived = (view.kinds.quest ?? []).map((e) => e.id).filter((id) => !taken.has(id)).sort()
  const out: SeriesListRow[] = []
  for (const id of [...ids, ...derived]) {
    const s = sourceOf(view, ctx, id)!
    out.push({ id, name: s.name, kind: s.kind, derived: s.derived, members: s.members.length, missing: s.members.filter((m) => !existsIn(view, m)).length })
  }
  return out
}

export interface SeriesMemberRow {
  type: SeriesMemberType
  id: string
  /** 顯示名；世界裡沒有這一筆時是 id */
  name: string
  /** 世界裡有沒有這一筆（沒有就是引用了不存在的成員） */
  exists: boolean
  /** 生效的那一筆是哪個包寫的；不存在是 null */
  pack: string | null
  /** 在哪一段（沒分到段是 null） */
  section: string | null
  /** 委託成員由誰發出（series 的 issuer） */
  issuer?: { fixer?: string; npc?: string }
}

export interface SeriesSectionRows {
  /** 段名；null 是沒有分到任何一段的成員 */
  title: string | null
  members: SeriesMemberRow[]
}

export interface SeriesMembers {
  id: string
  name: string
  kind: string
  derived: boolean
  /** 全部的成員，依分段排好（沒分段的接在最後） */
  members: SeriesMemberRow[]
  sections: SeriesSectionRows[]
}

/** 一個系列的成員清單。成員的順序：照 sections 的段與段內的順序，沒分到段的照 members 的順序接在最後。系列不存在回 null。 */
export function seriesMembers(ctx: Pick<WorldContext, 'builtin' | 'packs' | 'tables'>, id: string): SeriesMembers | null {
  const view = buildView(ctx)
  const src = sourceOf(view, ctx, id)
  if (!src) return null
  const byId = new Map(src.members.map((m) => [m.id, m]))
  const placed = new Set<string>()
  const row = (m: SourceMember, section: string | null): SeriesMemberRow => {
    const e = findEntry(view, m.type, m.id)
    const w = e ? winnerOf(e) : undefined
    return { type: m.type, id: m.id, name: w ? titleOf(ctx.tables[m.type], w.entry) : m.id, exists: w !== undefined, pack: w?.pack ?? null, section, ...(m.issuer ? { issuer: m.issuer } : {}) }
  }
  const sections: SeriesSectionRows[] = []
  for (const s of src.sections) {
    const rows: SeriesMemberRow[] = []
    for (const mid of s.members) {
      const m = byId.get(mid)
      if (!m || placed.has(mid)) continue
      placed.add(mid)
      rows.push(row(m, s.title))
    }
    sections.push({ title: s.title, members: rows })
  }
  const rest = src.members.filter((m) => !placed.has(m.id)).map((m) => row(m, null))
  if (rest.length > 0) sections.push({ title: null, members: rest })
  return { id, name: src.name, kind: src.kind, derived: src.derived, members: sections.flatMap((s) => s.members), sections }
}

// ---------------------------------------------------------------------------------------------------------------------
// 旗標的讀寫

/** 旗標在哪一筆的哪個欄位被讀或寫。 */
export interface SeriesFlagRef {
  kind: string
  id: string
  /** 在那一筆的哪個欄位（系列本身的是 `members[0].on_done[0]`、`done_when`） */
  path: string
}

export interface SeriesFlag {
  /** 旗標名（拿掉 story: 前綴） */
  name: string
  /** 這個系列（系列本身的條件與效果、成員的內容）裡讀它的地方 */
  readers: SeriesFlagRef[]
  /** 這個系列裡寫它的地方 */
  writers: SeriesFlagRef[]
  /** 系列以外的內容讀、寫它的地方（判斷孤兒要看整個世界，這裡列出來給人看） */
  outside: { readers: SeriesFlagRef[]; writers: SeriesFlagRef[] }
}

export interface SeriesFlags {
  /** 系列用到的旗標（讀或寫），照名字排 */
  flags: SeriesFlag[]
  orphans: {
    /** 系列讀它、整個世界都沒有地方寫的旗標 */
    readNoWriter: string[]
    /** 系列寫它、整個世界都沒有地方讀的旗標 */
    writtenNoReader: string[]
  }
  /** 引用了不存在的成員（`<type>/<id>`，照成員的順序） */
  missing: string[]
}

const pushRef = (list: SeriesFlagRef[], r: SeriesFlagRef): void => {
  if (!list.some((x) => x.kind === r.kind && x.id === r.id && x.path === r.path)) list.push(r)
}

/**
 * 依系列列出旗標的讀寫。系列不存在回 null。
 * 範圍：系列那一筆（成員的 requires、on_done、on_fail，系列的 visible_when、done_when）與每個存在的成員的內容。
 * 孤兒看整個世界（疊完的、生效的那一筆）：系列讀的旗標沒有任何一筆寫它，或系列寫的旗標沒有任何一筆讀它。
 * 系列只是分組、不是邏輯：任務線與委託以外的旗標（別的系列的、世界裡別處的）照樣列，名字自己看是不是自己的命名空間（s:<系列>:）。
 */
export function seriesFlags(ctx: WorldContext, id: string): SeriesFlags | null {
  const view = buildView(ctx)
  const src = sourceOf(view, ctx, id)
  if (!src) return null
  const idx = buildUsage(view, ctx.tables)
  const mine: Array<{ kind: string; id: string }> = []
  if (src.entry) mine.push({ kind: 'series', id })
  for (const m of src.members) if (existsIn(view, m) && !mine.some((x) => x.kind === m.type && x.id === m.id)) mine.push({ kind: m.type, id: m.id })
  const inside = (r: { kind: string; id: string }): boolean => mine.some((x) => x.kind === r.kind && x.id === r.id)

  const flags = new Map<string, SeriesFlag>()
  const flagOf = (name: string): SeriesFlag => {
    let f = flags.get(name)
    if (!f) flags.set(name, (f = { name, readers: [], writers: [], outside: { readers: [], writers: [] } }))
    return f
  }
  for (const at of mine) {
    const scan: EntryScan | undefined = idx.scans.get(`${at.kind}/${at.id}`)
    if (!scan) continue
    for (const u of scan.flagsRead) pushRef(flagOf(u.name).readers, { ...at, path: u.path })
    for (const u of scan.flagsWritten) pushRef(flagOf(u.name).writers, { ...at, path: u.path })
  }
  const orphans: SeriesFlags['orphans'] = { readNoWriter: [], writtenNoReader: [] }
  for (const f of flags.values()) {
    const writers = idx.flagWriters.get(f.name) ?? []
    const readers = idx.flagReaders.get(f.name) ?? []
    for (const r of writers) if (!inside(r)) pushRef(f.outside.writers, r)
    for (const r of readers) if (!inside(r)) pushRef(f.outside.readers, r)
    if (f.readers.length > 0 && writers.length === 0) orphans.readNoWriter.push(f.name)
    if (f.writers.length > 0 && readers.length === 0) orphans.writtenNoReader.push(f.name)
  }
  const byName = (a: SeriesFlag, b: SeriesFlag): number => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
  orphans.readNoWriter.sort()
  orphans.writtenNoReader.sort()
  return { flags: [...flags.values()].sort(byName), orphans, missing: src.members.filter((m) => !existsIn(view, m)).map((m) => `${m.type}/${m.id}`) }
}

// ---------------------------------------------------------------------------------------------------------------------
// 匯出

/** 匯出的包的 id（世界包 id 的格式：小寫英文、數字、底線）。 */
const packIdOf = (id: string): string => `series_${id.toLowerCase().replace(/[^a-z0-9_]/g, '_')}`.slice(0, 80)

/** 一筆內容裡出現的每一個字串（值與鍵都算：親密度這類寫成 { <人物 id>: … } 的，id 在鍵上）。 */
function* stringsIn(v: unknown): Generator<string> {
  if (typeof v === 'string') yield v
  else if (Array.isArray(v)) for (const x of v) yield* stringsIn(x)
  else if (isRecord(v)) for (const [key, x] of Object.entries(v)) { yield key; yield* stringsIn(x) }
}

/**
 * 這些內容用到的新人物（SD-3）：npc 裡內建的世界沒有、玩家的包新增的那些，id 出現在內容的任何一格；人物自己用到的別的新人物（認識的人……）也帶。
 * 內建的人物（含玩家的包改過的）不帶：疊上去的世界本來就有。照世界裡的順序。
 */
function newPeopleOf(view: WorldView, entries: readonly ContentEntry[]): ContentEntry[] {
  const fresh = new Map((view.kinds.npc ?? []).filter((e) => e.layers[0]!.status === 'new').map((e) => [e.id, winnerOf(e).entry]))
  const used = new Set<string>()
  const queue = [...entries]
  while (fresh.size > 0 && queue.length > 0) {
    for (const s of stringsIn(queue.shift())) {
      if (used.has(s) || !fresh.has(s)) continue
      used.add(s)
      queue.push(fresh.get(s)!)
    }
  }
  return [...fresh].filter(([id]) => used.has(id)).map(([, entry]) => entry)
}

/**
 * 把一個系列匯出成世界包的一部分（SERIES 第 9 節；DATA 第 15 節）：系列本身（資料寫的才有；任務線推出來的故事系列沒有這一筆）
 * 加上每個存在的成員的內容（生效的那一筆，照原樣複製），再加上它們用到的新人物（newPeopleOf）。世界裡沒有的成員略過（seriesFlags 的 missing 列得出來）。
 * 不帶成員引用的別的東西（內建的人物、地圖、中間人、勢力、話題……）：疊在有這些的世界上用。包是玩家的包（role player），id 是 `series_<系列 id>`。系列不存在回 null。
 */
export function exportSeries(ctx: Pick<WorldContext, 'builtin' | 'packs' | 'tables'>, id: string): WorldPack | null {
  const view = buildView(ctx)
  const src = sourceOf(view, ctx, id)
  if (!src) return null
  const content: Record<string, ContentEntry[]> = {}
  const put = (kind: string, entry: ContentEntry): void => void (content[kind] ??= []).push(clone(entry) as ContentEntry)
  if (src.entry) put('series', src.entry)
  const seen = new Set<string>()
  for (const m of src.members) {
    const e = findEntry(view, m.type, m.id)
    if (!e || seen.has(`${m.type}/${m.id}`)) continue
    seen.add(`${m.type}/${m.id}`)
    put(m.type, winnerOf(e).entry)
  }
  for (const entry of newPeopleOf(view, Object.values(content).flat())) put('npc', entry)
  return { format: WORLDPACK_FORMAT, id: packIdOf(id), name: `系列：${src.name}`, version: 1, role: 'player', content }
}
