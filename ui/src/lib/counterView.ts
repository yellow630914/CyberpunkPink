// 「計數器」頁的整理（M7-ui-editor-graph；UI 15.2.2 的劇情計數器、15.2.3 的用在哪）。只把引擎 buildUsage 的索引（誰寫、誰讀）
// 和計數器的宣告（id、名字、上下限、起始值）併成一列一個計數器；誰能寫、單次多大都是引擎的規則，不在這裡判斷。純函式，有測試。
import type { UsageIndex, WorldRef } from '@engine/src'
import { winnerOf } from '@engine/src'

/** 同一筆內容用到它的所有欄位合成一項 */
export interface RefGroup { kind: string; id: string; paths: string[] }
export interface CounterRow {
  id: string
  /** 宣告的名字（沒宣告是 id） */
  name: string
  min?: number
  max?: number
  start?: number
  desc?: string
  /** 世界裡有沒有這個計數器的宣告（沒宣告卻有人讀寫，標出來） */
  declared: boolean
  writers: RefGroup[]
  readers: RefGroup[]
  /** 沒有任何地方寫它（提醒） */
  unwritten: boolean
  /** 沒有任何地方讀它 */
  unread: boolean
  /** 沒宣告卻有人讀寫時引擎給的一句提醒（UsageIndex.undeclaredCounters 的 msg） */
  note?: string
}

function groups(list: readonly WorldRef[] | undefined): RefGroup[] {
  const out = new Map<string, RefGroup>()
  for (const r of list ?? []) {
    const k = `${r.kind}/${r.id}`
    const g = out.get(k) ?? out.set(k, { kind: r.kind, id: r.id, paths: [] }).get(k)!
    if (!g.paths.includes(r.path)) g.paths.push(r.path)
  }
  return [...out.values()]
}
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)

/** 世界裡所有的計數器：先是宣告了的（照世界的順序），再是沒宣告卻有人讀寫的（引擎的 undeclaredCounters，照 id 排）。 */
export function counterRows(idx: UsageIndex): CounterRow[] {
  const rows: CounterRow[] = []
  const make = (id: string, e: Record<string, unknown> | null, w: readonly WorldRef[] | undefined, r: readonly WorldRef[] | undefined, note?: string): CounterRow => {
    const writers = groups(w)
    const readers = groups(r)
    return {
      id, name: typeof e?.name === 'string' && e.name !== '' ? e.name : id,
      ...(num(e?.min) !== undefined ? { min: num(e?.min)! } : {}), ...(num(e?.max) !== undefined ? { max: num(e?.max)! } : {}), ...(num(e?.start) !== undefined ? { start: num(e?.start)! } : {}),
      ...(typeof e?.desc === 'string' && e.desc !== '' ? { desc: e.desc } : {}),
      declared: e !== null, writers, readers, unwritten: writers.length === 0, unread: readers.length === 0, ...(note !== undefined ? { note } : {}),
    }
  }
  for (const e of idx.view.kinds.counter ?? []) rows.push(make(e.id, winnerOf(e).entry as Record<string, unknown>, idx.counterWriters.get(e.id), idx.counterReaders.get(e.id)))
  for (const u of idx.undeclaredCounters) rows.push(make(u.name, null, u.writers, u.readers, u.msg))
  return rows
}
