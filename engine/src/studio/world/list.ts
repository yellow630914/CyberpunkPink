// studio/world：清單（UI 15.2.1）。給一種內容的清單（每筆的 id、顯示名、來自哪個包、新增或覆寫、有沒有錯）、
// 「全部／只看這個包／只看有錯的」、分頁（一次 50 筆）、依區／勢力／等級分組（欄位存在才分），以及每一類每一種的筆數與錯誤數（頁簽的紅點）。

import type { Category, FieldTable } from '../schema'
import { CATEGORIES, CATEGORY_LABELS } from '../schema'
import type { WorldCheck } from './check'
import { errorCount, problemsOf } from './check'
import type { EntryStatus, WorldEntry, WorldLayer, WorldView } from './types'
import { titleOf, winnerOf } from './view'

/** 清單一次載入幾筆（UI 15.2.1）。 */
export const PAGE_SIZE = 50

/** 清單可以依什麼分組：區、勢力、等級（欄位存在才分；每一項試的欄位名照順序）。 */
export const GROUP_FIELDS = {
  district: ['district', 'area'],
  faction: ['faction'],
  grade: ['grade', 'level', 'tier'],
} as const
export type GroupBy = keyof typeof GROUP_FIELDS

/** 沒有分到組的那一組（欄位存在、這一筆沒寫）。 */
export const NO_GROUP = ''

export type ListScope = 'all' | 'errors' | { pack: string } | { pack: string; errors: true }

export interface ListOptions {
  /** 預設 all。{ pack } 只看這個包寫過的（這個包的版本）；errors 只看有錯的 */
  scope?: ListScope
  /** 分組；沒給不分組 */
  groupBy?: GroupBy
  /** 第幾頁，從 1 起（預設 1） */
  page?: number
  pageSize?: number
  tables?: Readonly<Record<string, FieldTable>>
  /** 有給才標得出錯誤；沒給每一筆的 errors 是 0 */
  check?: WorldCheck
}

export interface ListItem {
  kind: string
  id: string
  /** 顯示名（照 formModel 的 title 規則） */
  title: string
  /** 生效的包（scope 是 { pack } 時是那個包） */
  pack: string
  /** 在這個包裡是新增還是覆寫（內建的是 builtin） */
  status: EntryStatus
  /** 寫過這一筆的包，照順序 */
  packs: string[]
  /** 有幾個錯（error） */
  errors: number
  /** 有幾個警告 */
  warnings: number
  /** 分組的值（沒分組是 undefined；欄位沒寫是 NO_GROUP） */
  group?: string
}

export interface ListPage {
  kind: string
  /** 符合條件的總筆數（不管分頁） */
  total: number
  page: number
  pageSize: number
  pages: number
  items: ListItem[]
  /** 有分組時：這一頁的筆依組別排，組別照字面排（NO_GROUP 在最後）；整份清單有哪些組（不管分頁）與各組的筆數 */
  groups?: Array<{ group: string; count: number }>
  /** 這一種能不能分組、依哪些（欄位表有、或沒有欄位表時至少一筆有寫） */
  groupable: GroupBy[]
}

/** 這一種可以依哪些分組：欄位表有那個欄位；沒有欄位表時看世界裡有沒有哪一筆寫了它。 */
export function groupableOf(table: FieldTable | undefined, entries: readonly WorldEntry[]): GroupBy[] {
  const out: GroupBy[] = []
  for (const by of Object.keys(GROUP_FIELDS) as GroupBy[]) {
    const fields: readonly string[] = GROUP_FIELDS[by]
    const has = table ? fields.some((f) => table.properties?.[f] !== undefined) : entries.some((e) => fields.some((f) => scalar(winnerOf(e).entry[f]) !== undefined))
    if (has) out.push(by)
  }
  return out
}

function scalar(v: unknown): string | undefined {
  if (typeof v === 'string' && v !== '') return v
  if (typeof v === 'number' && Number.isFinite(v)) return String(v)
  return undefined
}

/** 一筆分到哪一組：試那一項的每個欄位名，第一個有寫的；都沒寫是 NO_GROUP。 */
export function groupOf(by: GroupBy, entry: Record<string, unknown>): string {
  for (const f of GROUP_FIELDS[by]) {
    const v = scalar(entry[f])
    if (v !== undefined) return v
  }
  return NO_GROUP
}

const layerFor = (e: WorldEntry, pack: string | undefined): WorldLayer | undefined => (pack === undefined ? winnerOf(e) : e.layers.find((l) => l.pack === pack))

/** 一種的清單。種類沒有任何筆回空的一頁。頁數超出範圍時夾回最後一頁。 */
export function listEntries(view: WorldView, kind: string, opts: ListOptions = {}): ListPage {
  const table = opts.tables?.[kind]
  const all = view.kinds[kind] ?? []
  const scope = opts.scope ?? 'all'
  const pack = typeof scope === 'object' ? scope.pack : undefined
  const onlyErrors = scope === 'errors' || (typeof scope === 'object' && 'errors' in scope)
  const items: ListItem[] = []
  for (const e of all) {
    const layer = layerFor(e, pack)
    if (!layer) continue
    const w = winnerOf(e)
    const probs = opts.check ? problemsOf(opts.check, layer.pack, kind, e.id) : []
    const errors = errorCount(probs)
    if (onlyErrors && errors === 0) continue
    items.push({
      kind, id: e.id, title: titleOf(table, w.entry), pack: layer.pack, status: layer.status, packs: e.layers.map((l) => l.pack),
      errors, warnings: probs.filter((p) => p.level === 'warning').length,
      ...(opts.groupBy ? { group: groupOf(opts.groupBy, w.entry) } : {}),
    })
  }
  const groupable = groupableOf(table, all)
  let groups: ListPage['groups']
  if (opts.groupBy) {
    items.sort((a, b) => (a.group === b.group ? 0 : a.group === NO_GROUP ? 1 : b.group === NO_GROUP ? -1 : a.group! < b.group! ? -1 : 1))
    const count = new Map<string, number>()
    for (const it of items) count.set(it.group!, (count.get(it.group!) ?? 0) + 1)
    groups = [...count].map(([group, n]) => ({ group, count: n }))
  }
  const pageSize = Math.max(1, Math.floor(opts.pageSize ?? PAGE_SIZE))
  const pages = Math.max(1, Math.ceil(items.length / pageSize))
  const page = Math.min(pages, Math.max(1, Math.floor(opts.page ?? 1)))
  return { kind, total: items.length, page, pageSize, pages, items: items.slice((page - 1) * pageSize, page * pageSize), ...(groups ? { groups } : {}), groupable }
}

// ---------------------------------------------------------------------------------------------------------------------
// 頁簽

export interface KindTab {
  kind: string
  /** 種類的中文名 */
  label: string
  /** UI 15.2.2 那一列的名字 */
  group: string
  order: number
  edit: string
  /** 世界裡這一種有幾筆（拿掉的不算） */
  count: number
  /** 其中有錯（error）的筆數 */
  errors: number
}

export interface CategoryTab {
  category: Category
  label: string
  count: number
  errors: number
  kinds: KindTab[]
}

/**
 * 十類（加上規則表）與底下每一種的筆數、錯誤數（頁簽的紅點）。種類來自欄位表（x-cpp.category、order；edit 是 hidden 或分類是 system 的不列）；
 * 沒有欄位表的種類不在頁簽裡（還沒有欄位表）。每一種的筆數是世界裡生效的筆；錯誤數是生效的那一包寫的那一筆有 error 的筆數。
 * 沒有任何種類的大類也列出來（筆數 0）。給了 check 才有錯誤數。
 */
export function tabCounts(view: WorldView, tables: Readonly<Record<string, FieldTable>>, check?: WorldCheck): CategoryTab[] {
  const out = new Map<Category, CategoryTab>()
  for (const c of CATEGORIES) if (c !== 'system') out.set(c, { category: c, label: CATEGORY_LABELS[c], count: 0, errors: 0, kinds: [] })
  for (const [kind, table] of Object.entries(tables)) {
    const m = table['x-cpp']
    if (!m || m.edit === 'hidden' || m.category === 'system') continue
    const tab = out.get(m.category)
    if (!tab) continue
    const entries = view.kinds[kind] ?? []
    const errors = check ? entries.filter((e) => errorCount(problemsOf(check, winnerOf(e).pack, kind, e.id)) > 0).length : 0
    tab.kinds.push({ kind, label: m.label, group: m.group, order: m.order, edit: m.edit, count: entries.length, errors })
    tab.count += entries.length
    tab.errors += errors
  }
  for (const tab of out.values()) tab.kinds.sort((a, b) => a.order - b.order || (a.kind < b.kind ? -1 : 1))
  return [...out.values()]
}
