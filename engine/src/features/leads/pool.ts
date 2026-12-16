// L6 功能 leads 的線索池（純函式）：poolOf(k, state, 區, 週) 只看「存檔種子＋區＋週序」（加上做完與過期的記錄），同一個狀態同一份池；池不存檔。
// 規格：dev/work/0cs-2-leads.md「二、格式」「介面」第 2 點；SERIES 5.2 節。
//
// 一批的算法：
//   候選  這一區的隨機線索（random: true、where.district 對得上），照 id 排序；這一週開始之前就已經做完或過期的不進候選（refill：它們空出來的位置由別條補）。
//   每一格先擲空格（empty_pct），不空的從候選裡照權重不放回抽一條。
//   這一週內才做完或過期的、requires 不成立的、被內容篩選關掉的：位置留著、那一格變空的（同一週裡池的內容不因別的事重新洗牌，地圖上的標記才不會跳）。
//   位置  where.cell 寫了就用；沒寫在 where.block（沒寫是這一區的街區裡擲一塊）裡照固定亂數挑一格走得到的空格（沒有標記、不是遭遇點）；同一批不重複。
// 亂數：hash32(存檔種子, 'lead_slot'｜'lead_cell'｜'lead_src', …)。

import type { ContentEntry, GameState, Kernel } from '../../core'
import { Sheet, hash32, isRecord, tagsAllowed, toMinutes, weekNumberOf, weekStartOf } from '../../core'
import type { LeadEntry, LeadSource, LeadsState } from './model'
import { allLeads, districtOf, isText, leadOf, leadRules, readLeads, retiredAt } from './model'

export interface PoolPlace {
  block: string
  cell: [number, number]
}

export interface PoolCell {
  lead: string | null
  place: PoolPlace | null
}

const unit = (h: number): number => (h >>> 0) / 4294967296

/** 現在這一週（核心的 weekNumberOf）。 */
export const nowWeek = (k: Pick<Kernel, 'timeRules'>, state: Pick<GameState, 'time'>): number => weekNumberOf(state.time, k.timeRules)

// ---- 街區的格子 ----

type Cell = [number, number]
interface BlockLike {
  id: string
  district?: string
  kind?: string
  map?: string
}
interface MapLike {
  sheets?: Array<{ layout?: string[]; cells?: Array<{ at: [number, number]; mark?: string }> }>
}

const cellCache = new WeakMap<object, Map<string, Cell[]>>()

/** 一塊街區上可以放線索的格子（走得到、地板或地面、沒有標記、不是遭遇點）；照由上到下、由左到右。內容載入之後不會變，所以算一次記著。 */
export function blockCells(k: Pick<Kernel, 'content'>, blockId: string): Cell[] {
  let byBlock = cellCache.get(k.content)
  if (!byBlock) {
    byBlock = new Map()
    cellCache.set(k.content, byBlock)
  }
  const hit = byBlock.get(blockId)
  if (hit) return hit
  const out = computeCells(k, blockId)
  byBlock.set(blockId, out)
  return out
}

function computeCells(k: Pick<Kernel, 'content'>, blockId: string): Cell[] {
  if (!k.content.hasKind('block') || !k.content.hasKind('special_map')) return []
  const block = k.content.get<ContentEntry & BlockLike>('block', blockId)
  const map = block && isText(block.map) ? k.content.get<ContentEntry & MapLike & { id: string }>('special_map', block.map) : undefined
  const def = map?.sheets?.[0]
  if (!def || !Array.isArray(def.layout)) return []
  try {
    const sheet = new Sheet(def as never)
    const start = (def.cells ?? []).find((m) => m.mark === 'E')?.at ?? firstWalkable(sheet)
    if (!start) return []
    const reach = sheet.reachable({ x: start[0], y: start[1] })
    const spots = new Set((sheet.def.spots ?? []).map((s) => `${s.at[0]},${s.at[1]}`))
    const out: Cell[] = []
    for (let y = 0; y < sheet.h; y++) {
      for (let x = 0; x < sheet.w; x++) {
        const kind = sheet.kindAt(x, y)
        if ((kind !== 'floor' && kind !== 'ground') || sheet.markerAt(x, y) || spots.has(`${x},${y}`) || !reach.has(`${x},${y}`)) continue
        out.push([x, y])
      }
    }
    return out
  } catch {
    return []
  }
}

function firstWalkable(sheet: Sheet): Cell | null {
  for (let y = 0; y < sheet.h; y++) for (let x = 0; x < sheet.w; x++) if (sheet.walkable(x, y)) return [x, y]
  return null
}

/** 一區的街區 id（照區的 blocks 順序；只收 kind 是 block 的，橋接區不放線索）。 */
function districtBlocks(k: Pick<Kernel, 'content'>, district: string): string[] {
  if (!k.content.hasKind('district') || !k.content.hasKind('block')) return []
  const d = k.content.get<ContentEntry & { blocks?: unknown }>('district', district)
  const list = Array.isArray(d?.blocks) ? d.blocks.filter(isText) : []
  return list.filter((id) => k.content.get<ContentEntry & BlockLike>('block', id)?.kind === 'block')
}

/** 一條線索放在哪（不看別條）：where.block（沒寫在這一區的街區裡擲一塊）與 where.cell（沒寫在那一塊裡擲一格）。放不下回傳 null。 */
export function placeOf(k: Pick<Kernel, 'content'>, seed: number, lead: LeadEntry, week: number, taken: ReadonlySet<string> = new Set()): PoolPlace | null {
  const where = isRecord(lead.where) ? lead.where : {}
  const district = districtOf(lead)
  let block = isText(where.block) ? where.block : undefined
  if (!block) {
    const blocks = district ? districtBlocks(k, district) : []
    if (blocks.length === 0) return null
    block = blocks[(hash32(seed, 'lead_block', lead.id, week) >>> 0) % blocks.length]!
  }
  if (Array.isArray(where.cell)) return { block, cell: [where.cell[0] as number, where.cell[1] as number] }
  const cells = blockCells(k, block)
  if (cells.length === 0) return null
  const start = (hash32(seed, 'lead_cell', lead.id, week) >>> 0) % cells.length
  for (let i = 0; i < cells.length; i++) {
    const c = cells[(start + i) % cells.length]!
    if (!taken.has(`${block}:${c[0]},${c[1]}`)) return { block, cell: [c[0], c[1]] }
  }
  return { block, cell: [cells[start]![0], cells[start]![1]] }
}

// ---- 來源 ----

const OTHER_SOURCES: Array<[LeadSource, number]> = [['fixer', 2], ['ask', 1], ['informant', 1], ['bridge', 1]]

/**
 * 這一條這一批從哪個管道得知：寫了 source 就用它；沒寫的照 board_pct 分公開（牆報）與其他，其他的在中間人、打聽、線人、讀橋之間分（中間人的權重 2，其餘各 1）。
 * 固定亂數：存檔種子、線索、週序。
 */
export function sourceOf(k: Pick<Kernel, 'content'>, seed: number, lead: LeadEntry, week: number): LeadSource {
  if (lead.source !== undefined) return lead.source
  const rules = leadRules(k)
  if ((hash32(seed, 'lead_src', lead.id, week, 'board') >>> 0) % 100 < rules.board_pct) return 'board'
  const total = OTHER_SOURCES.reduce((n, [, w]) => n + w, 0)
  let r = (hash32(seed, 'lead_src', lead.id, week, 'other') >>> 0) % total
  for (const [source, w] of OTHER_SOURCES) {
    if (r < w) return source
    r -= w
  }
  return 'fixer'
}

// ---- 池 ----

/** 這條線索現在還能不能列出來（requires 成立、沒有被內容篩選關掉）。 */
export function leadAvailable(k: Kernel, state: GameState, lead: LeadEntry): boolean {
  if (!tagsAllowed(state.rules, lead.tags)) return false
  if (lead.requires === undefined) return true
  try {
    return k.conditions.test(lead.requires, { state, stats: k.stats, timeRules: k.timeRules })
  } catch {
    return false
  }
}

/** 這一區的隨機線索（候選）。 */
export function randomLeads(k: Pick<Kernel, 'content'>, district: string): LeadEntry[] {
  return allLeads(k).filter((e) => e.random === true && districtOf(e) === district)
}

function weightedPick(seed: number, list: LeadEntry[], parts: Array<string | number>): number {
  const total = list.reduce((n, e) => n + (e.weight ?? 1), 0)
  let r = unit(hash32(seed, ...parts)) * total
  for (let i = 0; i < list.length; i++) {
    r -= list[i]!.weight ?? 1
    if (r < 0) return i
  }
  return list.length - 1
}

function slotsOf(k: Kernel, seed: number, s: LeadsState, district: string, week: number): Array<LeadEntry | null> {
  const rules = leadRules(k)
  const start = weekStartOf(week, k.timeRules)
  const pool = randomLeads(k, district).filter((e) => {
    const at = retiredAt(s, e.id)
    return at === null || at > start
  })
  const out: Array<LeadEntry | null> = []
  for (let i = 0; i < rules.cells; i++) {
    if ((hash32(seed, 'lead_slot', district, week, i, 'empty') >>> 0) % 100 < rules.empty_pct || pool.length === 0) {
      out.push(null)
      continue
    }
    const at = weightedPick(seed, pool, ['lead_slot', district, week, i, 'pick'])
    out.push(pool.splice(at, 1)[0]!)
  }
  return out
}

/**
 * 這一區這一週（沒寫是現在這一週）的線索池：長度是 lead_rule.cells；空格是 { lead: null, place: null }。
 * 做完（done）、過期（gone）的不進池；requires 不成立、被內容篩選關掉的那一格是空的。純函式：只看狀態，不改。
 */
export function poolOf(k: Kernel, state: GameState, district: string, week?: number): PoolCell[] {
  const w = week ?? nowWeek(k, state)
  const seed = state.rng.seed
  const s = readLeads(state)
  const end = weekStartOf(w + 1, k.timeRules)
  const taken = new Set<string>()
  return slotsOf(k, seed, s, district, w).map((e): PoolCell => {
    if (!e) return { lead: null, place: null }
    const retired = retiredAt(s, e.id)
    if ((retired !== null && retired < end) || !leadAvailable(k, state, e)) return { lead: null, place: null }
    const place = placeOf(k, seed, e, w, taken)
    if (place) taken.add(`${place.block}:${place.cell[0]},${place.cell[1]}`)
    return { lead: e.id, place }
  })
}

/** 這一區這一批池裡的線索（空格不算），照格子的順序。 */
export function poolLeads(k: Kernel, state: GameState, district: string, week?: number): Array<{ lead: LeadEntry; place: PoolPlace | null }> {
  const out: Array<{ lead: LeadEntry; place: PoolPlace | null }> = []
  for (const c of poolOf(k, state, district, week)) {
    const lead = c.lead ? leadOf(k, c.lead) : undefined
    if (lead) out.push({ lead, place: c.place })
  }
  return out
}

/** 現在的總分鐘。 */
export const nowMinutes = (state: Pick<GameState, 'time'>): number => toMinutes(state.time)
