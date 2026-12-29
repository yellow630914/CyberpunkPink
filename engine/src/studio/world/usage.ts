// studio/world：「用在哪」（UI 15.2.3）。範圍照 UI 15.2.3 的暫定：
//   旗標：條件（requires；系列的 visible_when、done_when 也是）的 flags、flags_none、flags_any、{ kind: 'flag' } 是讀；結果的 set_flags、效果的 flag、later 的 flags 是寫（含 story: 旗標；名字不帶 story: 前綴，引擎加）；
//   計數器：條件的 counters、counters_any、{ kind: 'counter' } 是讀；結果的 counters、效果的 counters 是寫；
//     有人讀寫、世界裡卻沒有 counter 那一筆宣告的，列在 UsageIndex.undeclaredCounters 與 EntryUsage.undeclaredCounters（M7-engine-followups 第 3 項；DATA 14.8）；
//   引用：欄位表 x-cpp.ref 指到的（讀欄位表走過去），加上 later 的 npc 與 event；反查「誰引用我」；
//   later 與 feed：它排出去的世界結果與貼文，以及它自己會不會被別的內容的 later 排出來（later.event）。
// 不讀欄位表以外的格式知識：條件與效果寫在哪個鍵底下照 DATA 第 4、14 節（requires、set_flags、counters、effects、later、feed）；沒有欄位表的種類（還沒寫）照樣掃得出旗標、計數器、later 與 feed，只是沒有欄位表的引用。
// 純函式；先 buildUsage 掃一次整個世界，再 usageOf 問某一筆。

import type { ContentEntry } from '../../core'
import { isRecord } from '../../core'
import type { FieldTable } from '../schema'
import { pathText, walkEntry } from '../schema'
import type { WorldView } from './types'
import { findEntry, winnerOf } from './view'

/** 旗標名拿掉 story: 前綴（引擎加；資料裡不寫）。 */
export const flagName = (key: string): string => (key.startsWith('story:') ? key.slice('story:'.length) : key)

export interface NameUse {
  name: string
  /** 在這一筆的哪個欄位（`nodes[0].success.set_flags`） */
  path: string
}

export interface RefUse {
  /** 在這一筆的哪個欄位 */
  path: string
  /** 指到的種類（x-cpp.ref 列了好幾種時，找得到的那一種；都找不到是第一種） */
  kind: string
  id: string
  /** 世界裡有沒有這一筆 */
  exists: boolean
  /** field：欄位表的 x-cpp.ref；later：later 的 npc、event */
  via: 'field' | 'later'
}

export interface FeedUse {
  path: string
  /** 發文的人（who） */
  who?: string
  /** 身分（as：party、witness……） */
  as?: string
  text?: string
  delayHours?: number
}

export interface LaterUse {
  path: string
  afterHours?: number
  /** at: { day_offset, slot } 寫成 `+1 noon` */
  at?: string
  npc?: string
  /** 長出的事件（event.id） */
  event?: string
  flags: string[]
  hasLife: boolean
  feeds: number
  hasRequires: boolean
  repeatDays?: number
}

/** 掃一筆的結果。 */
export interface EntryScan {
  flagsRead: NameUse[]
  flagsWritten: NameUse[]
  countersRead: NameUse[]
  countersWritten: NameUse[]
  refs: RefUse[]
  laters: LaterUse[]
  feeds: FeedUse[]
}

const emptyScan = (): EntryScan => ({ flagsRead: [], flagsWritten: [], countersRead: [], countersWritten: [], refs: [], laters: [], feeds: [] })

const isStr = (v: unknown): v is string => typeof v === 'string' && v !== ''
const join = (path: string, key: string | number): string => (typeof key === 'number' ? `${path}[${key}]` : path ? `${path}.${key}` : key)
const namesOf = (v: unknown): string[] => (Array.isArray(v) ? v.filter(isStr) : isRecord(v) ? Object.keys(v) : isStr(v) ? [v] : [])

interface Scanner {
  out: EntryScan
  view: WorldView
}

function refTarget(view: WorldView, kinds: readonly string[], id: string): { kind: string; exists: boolean } {
  const hit = kinds.find((k) => findEntry(view, k, id) !== undefined)
  return hit !== undefined ? { kind: hit, exists: true } : { kind: kinds[0]!, exists: false }
}

function feedRows(s: Scanner, v: unknown, path: string): void {
  const rows = Array.isArray(v) ? v : [v]
  rows.forEach((r, i) => {
    if (!isRecord(r)) return
    s.out.feeds.push({
      path: Array.isArray(v) ? join(path, i) : path,
      ...(isStr(r.who) ? { who: r.who } : {}), ...(isStr(r.as) ? { as: r.as } : {}), ...(isStr(r.text) ? { text: r.text } : {}),
      ...(typeof r.delay_hours === 'number' ? { delayHours: r.delay_hours } : {}),
    })
  })
}

function laterRows(s: Scanner, v: unknown, path: string): void {
  const rows = Array.isArray(v) ? v : [v]
  rows.forEach((r, i) => {
    if (!isRecord(r)) return
    const at = Array.isArray(v) ? join(path, i) : path
    const event = isRecord(r.event) && isStr(r.event.id) ? r.event.id : undefined
    const flags = namesOf(r.flags).map(flagName)
    const slot = isRecord(r.at) ? `+${typeof r.at.day_offset === 'number' ? r.at.day_offset : 0}${isStr(r.at.slot) ? ` ${r.at.slot}` : ''}` : undefined
    s.out.laters.push({
      path: at,
      ...(typeof r.after_hours === 'number' ? { afterHours: r.after_hours } : {}), ...(slot ? { at: slot } : {}), ...(isStr(r.npc) ? { npc: r.npc } : {}),
      ...(event ? { event } : {}), flags, hasLife: isStr(r.life), feeds: Array.isArray(r.feed) ? r.feed.length : isRecord(r.feed) ? 1 : 0,
      hasRequires: isRecord(r.requires), ...(typeof r.repeat_days === 'number' ? { repeatDays: r.repeat_days } : {}),
    })
    for (const name of flags) s.out.flagsWritten.push({ name, path: join(at, 'flags') })
    if (isStr(r.npc) && !r.npc.startsWith('$')) s.out.refs.push({ path: join(at, 'npc'), ...refTarget(s.view, ['npc'], r.npc), id: r.npc, via: 'later' })
    if (event) s.out.refs.push({ path: join(join(at, 'event'), 'id'), ...refTarget(s.view, ['event'], event), id: event, via: 'later' })
    if (r.feed !== undefined) feedRows(s, r.feed, join(at, 'feed'))
    if (r.requires !== undefined) cond(s, r.requires, join(at, 'requires'))
  })
}

/** 條件（requires 底下）：story 鍵值物件（flags、counters……）或核心的 { kind } 條件（all、any、not 帶 of）。 */
function cond(s: Scanner, v: unknown, path: string): void {
  if (Array.isArray(v)) return v.forEach((x, i) => cond(s, x, join(path, i)))
  if (!isRecord(v)) return
  for (const key of ['flags', 'flags_none', 'flags_any'] as const) {
    if (v[key] !== undefined) for (const n of namesOf(v[key])) s.out.flagsRead.push({ name: flagName(n), path: join(path, key) })
  }
  if (v.counters !== undefined) for (const n of namesOf(v.counters)) s.out.countersRead.push({ name: flagName(n), path: join(path, 'counters') })
  if (Array.isArray(v.counters_any)) {
    v.counters_any.forEach((g, i) => {
      for (const n of namesOf(g)) s.out.countersRead.push({ name: flagName(n), path: join(join(path, 'counters_any'), i) })
    })
  }
  if (v.kind === 'flag' && isStr(v.key)) s.out.flagsRead.push({ name: flagName(v.key), path: join(path, 'key') })
  if (v.kind === 'counter' && isStr(v.key)) s.out.countersRead.push({ name: flagName(v.key), path: join(path, 'key') })
  if (v.of !== undefined) cond(s, v.of, join(path, 'of'))
  if (Array.isArray(v.all)) cond(s, v.all, join(path, 'all'))
}

/** 其餘的地方：找結果與效果。 */
function plain(s: Scanner, v: unknown, path: string, depth: number): void {
  if (depth > 40) return
  if (Array.isArray(v)) {
    // 位置參數的效果：["flag", key, value]、["counters", { id: n }]、["later", {…}]、["feed", {…}]
    if (typeof v[0] === 'string') {
      if (v[0] === 'flag' && isStr(v[1])) return void s.out.flagsWritten.push({ name: flagName(v[1]), path })
      if (v[0] === 'counters' && isRecord(v[1])) return void namesOf(v[1]).forEach((n) => s.out.countersWritten.push({ name: flagName(n), path }))
      if (v[0] === 'later' && v[1] !== undefined) return laterRows(s, v[1], join(path, 1))
      if (v[0] === 'feed' && v[1] !== undefined) return feedRows(s, v[1], join(path, 1))
    }
    return v.forEach((x, i) => plain(s, x, join(path, i), depth + 1))
  }
  if (!isRecord(v)) return
  // 物件寫法的效果：{ kind: 'flag', key, value }（有 value 是寫；沒有 value 是條件寫在別處的樣子，當讀）、{ kind: 'counters', values }、{ kind: 'later' }、{ kind: 'feed' }
  if (v.kind === 'flag' && isStr(v.key)) return void (v.value !== undefined ? s.out.flagsWritten : s.out.flagsRead).push({ name: flagName(v.key), path })
  if (v.kind === 'counters' && isRecord(v.values)) return void namesOf(v.values).forEach((n) => s.out.countersWritten.push({ name: flagName(n), path }))
  if (v.kind === 'counter' && isStr(v.key)) return void s.out.countersRead.push({ name: flagName(v.key), path })
  if (v.kind === 'later') return laterRows(s, v, path)
  if (v.kind === 'feed') return feedRows(s, v, path)
  for (const [key, x] of Object.entries(v)) {
    const at = join(path, key)
    if (key === 'requires' || key === 'visible_when' || key === 'done_when') cond(s, x, at)
    else if (key === 'set_flags') for (const n of namesOf(x)) s.out.flagsWritten.push({ name: flagName(n), path: at })
    else if (key === 'counters' && isRecord(x)) for (const n of namesOf(x)) s.out.countersWritten.push({ name: flagName(n), path: at })
    else if (key === 'later') laterRows(s, x, at)
    else if (key === 'feed') feedRows(s, x, at)
    else plain(s, x, at, depth + 1)
  }
}

/** 掃一筆：讀什麼、寫什麼、引用誰、排了什麼 later 與 feed。table 有給就多讀欄位表的 x-cpp.ref。 */
export function scanEntry(view: WorldView, table: FieldTable | undefined, entry: ContentEntry): EntryScan {
  const s: Scanner = { out: emptyScan(), view }
  plain(s, entry, '', 0)
  if (table) {
    const seen = new Set<string>(s.out.refs.map((r) => `${r.path}|${r.id}`))
    const add = (path: string, kinds: string[], id: string): void => {
      if (seen.has(`${path}|${id}`)) return
      seen.add(`${path}|${id}`)
      s.out.refs.push({ path, id, ...refTarget(view, kinds, id), via: 'field' })
    }
    walkEntry(table, table, entry, (step) => {
      const ref = step.meta.ref
      if (ref === undefined) return
      const kinds = Array.isArray(ref) ? ref : [ref]
      const at = pathText(step.at)
      const free = step.meta.extra ?? {}
      const named = (x: unknown): x is string => isStr(x) && !Object.hasOwn(free, x)
      if (named(step.value)) add(at, kinds, step.value)
      else if (Array.isArray(step.value)) step.value.forEach((x, i) => named(x) && add(`${at}[${i}]`, kinds, x))
    })
  }
  return s.out
}

// ---------------------------------------------------------------------------------------------------------------------

export interface WorldRef {
  kind: string
  id: string
  /** 在那一筆的哪個欄位 */
  path: string
}

/** 有人讀或寫、世界裡卻沒有宣告（內容種類 counter 沒有那一筆）的劇情計數器。 */
export interface UndeclaredCounter {
  /** 計數器的 id（不帶 story: 前綴） */
  name: string
  writers: WorldRef[]
  readers: WorldRef[]
  /** 給寫內容的人看的一句提醒 */
  msg: string
}

/** 沒宣告的計數器的提醒句。 */
export const undeclaredCounterMsg = (name: string): string =>
  `劇情計數器「${name}」沒有宣告（世界裡沒有 counter 的這一筆）：推它的效果與任務線載入時會被擋下，讀它的條件永遠照 0 算。到「劇情計數器」新增一筆 id 是 ${name} 的宣告，或改用已經宣告的計數器。`

export interface UsageIndex {
  view: WorldView
  tables: Readonly<Record<string, FieldTable>>
  /** `<kind>/<id>` → 掃的結果（生效的那一筆） */
  scans: Map<string, EntryScan>
  flagWriters: Map<string, WorldRef[]>
  flagReaders: Map<string, WorldRef[]>
  counterWriters: Map<string, WorldRef[]>
  counterReaders: Map<string, WorldRef[]>
  /** 被引用的 `<kind>/<id>` → 誰引用它 */
  usedBy: Map<string, WorldRef[]>
  /** 被 later.event 排出來的事件 id → 誰排的 */
  scheduledBy: Map<string, WorldRef[]>
  /** 有人讀寫、卻沒有宣告的計數器（照 id 排） */
  undeclaredCounters: UndeclaredCounter[]
}

const push = <K>(m: Map<K, WorldRef[]>, key: K, r: WorldRef): void => void (m.get(key) ?? m.set(key, []).get(key)!).push(r)

function addScan(idx: UsageIndex, kind: string, id: string, scan: EntryScan): void {
  for (const u of scan.flagsWritten) push(idx.flagWriters, u.name, { kind, id, path: u.path })
  for (const u of scan.flagsRead) push(idx.flagReaders, u.name, { kind, id, path: u.path })
  for (const u of scan.countersWritten) push(idx.counterWriters, u.name, { kind, id, path: u.path })
  for (const u of scan.countersRead) push(idx.counterReaders, u.name, { kind, id, path: u.path })
  for (const r of scan.refs) if (r.exists) push(idx.usedBy, `${r.kind}/${r.id}`, { kind, id, path: r.path })
  for (const l of scan.laters) if (l.event !== undefined) push(idx.scheduledBy, l.event, { kind, id, path: l.path })
}

/** 掃整個世界（每一種、每一筆生效的）建一份索引。 */
export function buildUsage(view: WorldView, tables: Readonly<Record<string, FieldTable>>): UsageIndex {
  const idx: UsageIndex = {
    view, tables, scans: new Map(), flagWriters: new Map(), flagReaders: new Map(), counterWriters: new Map(), counterReaders: new Map(), usedBy: new Map(), scheduledBy: new Map(),
    undeclaredCounters: [],
  }
  for (const [kind, list] of Object.entries(view.kinds)) {
    for (const e of list) {
      const scan = scanEntry(view, tables[kind], winnerOf(e).entry)
      idx.scans.set(`${kind}/${e.id}`, scan)
      addScan(idx, kind, e.id, scan)
    }
  }
  const names = [...new Set([...idx.counterWriters.keys(), ...idx.counterReaders.keys()])].filter((n) => !isDeclared(view, n)).sort()
  idx.undeclaredCounters = names.map((name) => ({ name, writers: [...(idx.counterWriters.get(name) ?? [])], readers: [...(idx.counterReaders.get(name) ?? [])], msg: undeclaredCounterMsg(name) }))
  return idx
}

/**
 * 世界裡有沒有這個計數器的宣告（內容種類 counter 生效的那一筆；被玩家的包拿掉的不算）。
 * 名字帶冒號的（`{ kind: 'counter', key: 'sleeps:3' }` 這種功能自己的計數器，不是劇情計數器）不需要宣告，算有。
 */
const isDeclared = (view: WorldView, name: string): boolean => name.includes(':') || findEntry(view, 'counter', name) !== undefined

/** 一個旗標（或計數器）和別的內容的關係：誰也寫它、誰讀它（不含這一筆自己）。 */
export interface NameLinks {
  name: string
  /** 在這一筆的哪些欄位 */
  paths: string[]
  writers: WorldRef[]
  readers: WorldRef[]
}

export interface EntryUsage {
  kind: string
  id: string
  /** 讀什麼 */
  reads: { flags: NameLinks[]; counters: NameLinks[] }
  /** 寫什麼 */
  writes: { flags: NameLinks[]; counters: NameLinks[] }
  /** 它引用的（欄位表的 ref 與 later 的 npc、event） */
  refs: RefUse[]
  /** 誰引用我 */
  usedBy: WorldRef[]
  /** 它排出去的 later */
  laters: LaterUse[]
  /** 它發的貼文（feed，含 later 裡的） */
  feeds: FeedUse[]
  /** 它自己會不會被別的內容的 later 排出來（later.event 指到它） */
  scheduledBy: WorldRef[]
  /** 讀的旗標裡沒有任何地方寫得出來的（載入檢查要求被讀的旗標有地方寫；介面提醒用） */
  unwrittenFlags: string[]
  /** 這一筆讀或寫、世界裡卻沒有宣告的計數器（照 id 排；提醒句用 undeclaredCounterMsg） */
  undeclaredCounters: string[]
}

function group(uses: readonly NameUse[], writers: Map<string, WorldRef[]>, readers: Map<string, WorldRef[]>, self: { kind: string; id: string }): NameLinks[] {
  const out = new Map<string, NameLinks>()
  for (const u of uses) {
    let l = out.get(u.name)
    if (!l) {
      const other = (r: WorldRef): boolean => !(r.kind === self.kind && r.id === self.id)
      l = { name: u.name, paths: [], writers: (writers.get(u.name) ?? []).filter(other), readers: (readers.get(u.name) ?? []).filter(other) }
      out.set(u.name, l)
    }
    if (!l.paths.includes(u.path)) l.paths.push(u.path)
  }
  return [...out.values()]
}

/**
 * 某一筆的「用在哪」。entry 有給就用它（編輯中、還沒存的樣子；別的筆照索引），沒給用世界裡生效的那一筆。
 * 世界裡找不到、也沒給 entry 回 null。
 */
export function usageOf(idx: UsageIndex, kind: string, id: string, entry?: ContentEntry): EntryUsage | null {
  const live = findEntry(idx.view, kind, id)
  const scan = entry ? scanEntry(idx.view, idx.tables[kind], entry) : idx.scans.get(`${kind}/${id}`)
  if (!scan || (!entry && !live)) return null
  const self = { kind, id }
  const reads = { flags: group(scan.flagsRead, idx.flagWriters, idx.flagReaders, self), counters: group(scan.countersRead, idx.counterWriters, idx.counterReaders, self) }
  const writes = { flags: group(scan.flagsWritten, idx.flagWriters, idx.flagReaders, self), counters: group(scan.countersWritten, idx.counterWriters, idx.counterReaders, self) }
  // 編輯中的樣子：自己讀的旗標有沒有自己寫（自己寫的也算有地方寫）
  const ownWrites = new Set(scan.flagsWritten.map((u) => u.name))
  return {
    kind, id, reads, writes, refs: scan.refs,
    usedBy: (idx.usedBy.get(`${kind}/${id}`) ?? []).filter((r) => !(r.kind === kind && r.id === id)),
    laters: scan.laters, feeds: scan.feeds,
    scheduledBy: (idx.scheduledBy.get(id) ?? []).filter((r) => kind === 'event' && !(r.kind === kind && r.id === id)),
    unwrittenFlags: reads.flags.filter((l) => l.writers.length === 0 && !ownWrites.has(l.name)).map((l) => l.name),
    // 編輯中的那一筆自己就是計數器的宣告時，它的 id 也算宣告了
    undeclaredCounters: [...new Set([...scan.countersRead, ...scan.countersWritten].map((u) => u.name))]
      .filter((n) => !isDeclared(idx.view, n) && !(kind === 'counter' && n === id)).sort(),
  }
}
