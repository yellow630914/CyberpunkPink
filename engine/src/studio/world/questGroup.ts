// studio/world：世界編輯器裡改任務的分組與代號（v0.1.9 H9）。
// 引擎要代號的前綴和分組（line）對得上（DATA 14.7：線的旗標跟著前綴走，劇情規則登記哪個前綴是哪一組）；改分組就把代號換成那一組的前綴，
// 這條任務掛在自己代號底下的旗標、包裡用到它的地方一起換。純函式。

import type { ContentEntry, WorldPack } from '../../core'
import { isRecord } from '../../core'
import type { FieldTable } from '../schema'
import type { WorldView } from './types'
import { dropEntry, findEntry, putEntry, uniqueId, winnerOf } from './view'

export interface QuestPrefix { prefix: string; line: string; flags_only?: boolean }

/** 登記的前綴：欄位表例子裡的整份（內建的）加上世界的劇情規則，同一個前綴取世界的（和引擎的 questRules 同一個算法）。 */
export function questPrefixes(view: WorldView, tables: Readonly<Record<string, FieldTable>>): QuestPrefix[] {
  const rows = (e: unknown): QuestPrefix[] => (isRecord(e) && Array.isArray(e.prefixes) ? e.prefixes.filter((x): x is QuestPrefix => isRecord(x) && typeof x.prefix === 'string' && typeof x.line === 'string') : [])
  const rule = findEntry(view, 'story_rule', 'default')
  const own = rows(rule && winnerOf(rule).entry)
  return [...(tables.story_rule?.examples ?? []).flatMap(rows).filter((x) => !own.some((y) => y.prefix === x.prefix)), ...own]
}

const prefixOf = (prefixes: readonly QuestPrefix[], id: string): QuestPrefix | undefined =>
  prefixes.filter((x) => id.startsWith(x.prefix)).sort((a, b) => b.prefix.length - a.prefix.length)[0]
/** 這一組的代號用什麼開頭 */
export const prefixFor = (prefixes: readonly QuestPrefix[], line: unknown): string | undefined => prefixes.find((x) => x.line === line && x.flags_only !== true)?.prefix

/** 舊名字 → 新名字：代號，和它自己立的、掛在代號底下的旗標（條件裡也寫成 story:旗標）。 */
function namesFor(entry: ContentEntry, id: string): Map<string, string> {
  const map = new Map([[entry.id, id]])
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(walk)
    if (!isRecord(v)) return
    for (const [k, x] of Object.entries(v)) {
      if (k !== 'set_flags' || !Array.isArray(x)) { walk(x); continue }
      for (const f of x) if (typeof f === 'string' && f.startsWith(`${entry.id}_`)) for (const head of ['', 'story:']) map.set(head + f, `${head}${id}${f.slice(entry.id.length)}`)
    }
  }
  walk(entry)
  return map
}
/** 整個字剛好是舊名字的（值與鍵）換成新的；沒有要換的回原本那一個物件 */
function renamed(v: unknown, map: ReadonlyMap<string, string>): unknown {
  if (typeof v === 'string') return map.get(v) ?? v
  if (Array.isArray(v)) { const out = v.map((x) => renamed(x, map)); return out.some((x, i) => x !== v[i]) ? out : v }
  if (!isRecord(v)) return v
  const was = Object.entries(v), now = was.map(([k, x]) => [map.get(k) ?? k, renamed(x, map)] as const)
  return now.some(([k, x], i) => k !== was[i]![0] || x !== was[i]![1]) ? Object.fromEntries(now) : v
}

/** 換一條任務的代號：自己的旗標、引用自己的地方一起換。 */
export const renameQuest = (entry: ContentEntry, id: string): ContentEntry => (entry.id === '' || id === entry.id ? entry : { ...(renamed(entry, namesFor(entry, id)) as ContentEntry), id })

/** 改分組：代號的前綴已經是那一組的只改分組；不是就換成那一組的前綴（撞到 taken 接 _2）。 */
export function regroupQuest(entry: ContentEntry, line: unknown, prefixes: readonly QuestPrefix[], taken: ReadonlySet<string>): ContentEntry {
  const was = prefixOf(prefixes, entry.id), to = prefixFor(prefixes, line)
  const id = to === undefined || was?.line === line ? entry.id : uniqueId(to + entry.id.slice(was?.prefix.length ?? 0), taken)
  return { ...renameQuest(entry, id), line }
}

/** 包裡的一條任務換成另一個代號的 next：舊的拿掉，別筆用到舊代號、舊旗標的一起換。others：換了幾筆別的。 */
export function replaceQuest(pack: WorldPack, old: ContentEntry, next: ContentEntry): { pack: WorldPack; others: number } {
  const map = namesFor(old, next.id)
  let others = 0
  const content = Object.fromEntries(Object.entries(pack.content ?? {}).map(([kind, list]) => [kind, !Array.isArray(list) ? list : list.map((e) => {
    if (!isRecord(e) || (kind === 'quest' && e.id === old.id)) return e
    const out: ContentEntry = { ...(renamed(e, map) as ContentEntry), id: e.id }
    if (Object.keys(out).every((k) => out[k] === e[k]) && Object.keys(out).length === Object.keys(e).length) return e
    others++
    return out
  })]))
  return { pack: putEntry(dropEntry({ ...pack, content } as WorldPack, 'quest', old.id), 'quest', next), others }
}

/** 已經存過的任務改分組：整個包一起換。 */
export function regroupInPack(pack: WorldPack, entry: ContentEntry, line: unknown, prefixes: readonly QuestPrefix[], taken: ReadonlySet<string>): { entry: ContentEntry; pack: WorldPack; others: number } {
  const next = regroupQuest(entry, line, prefixes, taken)
  return { entry: next, ...replaceQuest(pack, entry, next) }
}
