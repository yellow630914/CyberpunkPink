import type { ContentEntry, FormField } from '@engine/src'
import { stepFlagNames } from '@engine/src'
import { recOf } from './formShow'

/** 一格寫的是「別處自己取的編號」時，那裡有哪些、叫什麼（v0.1.9 E2d；原本只有街區的設施）。不是這種格子回 null。只整理名字，不判斷寫得對不對。 */
export interface LocalRef { id: string; name: string }
type EntryOf = (kinds: readonly string[], id: string) => ContentEntry | null

const named = (id: string, v: unknown): LocalRef => ({ id, name: String(recOf(v).name || id) })
const sheetsOf = (map: unknown): LocalRef[] => (Array.isArray(recOf(map).sheets) ? (recOf(map).sheets as unknown[]) : []).map((s) => named(String(recOf(s).id ?? ''), s)).filter((s) => s.id)
const entryName = (e: ContentEntry | null): string => { const r = recOf(e); return String(r.name || r.title || '') }

/** 收著的一張卡要寫名字：把這一筆裡「別處自己取的編號」換成那裡的名字（只拿來顯示） */
export function withLocalNames(fields: readonly FormField[], v: unknown, kind: string, draft: unknown, entryOf: EntryOf): unknown {
  const r = recOf(v)
  const out: Record<string, unknown> = {}
  for (const f of fields) {
    const x = r[f.key]
    const hit = typeof x === 'string' ? localRefs(f, r, kind, draft, entryOf)?.find((l) => l.id === x) : undefined
    if (hit) out[f.key] = hit.name
  }
  return Object.keys(out).length ? { ...r, ...out } : v
}

export function localRefs(f: FormField, parent: Record<string, unknown>, kind: string, draft: unknown, entryOf: EntryOf): LocalRef[] | null {
  // 系列：分段裡列的是這個系列的成員
  if (kind === 'series' && f.key === 'members' && f.widget === 'tags') return (Array.isArray(recOf(draft).members) ? (recOf(draft).members as unknown[]) : []).map(recOf).filter((m) => m.id).map((m) => { const id = String(m.id); return { id, name: entryName(entryOf([String(m.type)], id)) || id } })
  // 任務：接續用的旗標寫「做完『哪一步』」（v0.1.9 H9）
  if (kind === 'quest' && ['flags', 'flags_any', 'flags_none', 'set_flags'].includes(f.key)) { const steps = stepFlagNames(recOf(draft).nodes); return steps.length ? steps : null }
  const text = f.widget === 'text' || f.widget === 'ref'
  if (!text) return null
  // 設施寫的是那個街區裡的編號（F1）
  if (f.key === 'facility' && typeof parent.block === 'string') return Object.entries(recOf(entryOf(['block'], parent.block)?.facilities)).map(([k, v]) => named(k, v))
  // 委託：連動是這件委託自己寫的 links，圖是那張地圖的哪一張
  if (kind === 'commission' && (['gives', 'link', 'locked_by'] as string[]).includes(f.key)) return Object.entries(recOf(recOf(draft).links)).filter(([, v]) => recOf(v).name).map(([k, v]) => named(k, v))
  if (kind === 'commission' && f.key === 'sheet' && typeof parent.map === 'string') return sheetsOf(entryOf(['special_map'], parent.map))
  // 技能：選一項接在哪個用法後面，寫的是這個技能自己的用法
  if (kind === 'ability' && f.key === 'for_choice') return [recOf(recOf(draft).meat).choose, recOf(recOf(draft).net).choose].flatMap((l) => (Array.isArray(l) ? l : [])).map(recOf).filter((c) => typeof c.key === 'string').map((c) => ({ id: String(c.key), name: String(c.label || c.key) }))
  // 地圖：接到同一份地圖的哪一張
  if (kind === 'special_map' && f.key === 'to') return sheetsOf(draft)
  return null
}
