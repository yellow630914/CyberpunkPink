// studio/world：把一組世界包疊成一份世界（buildView）、顯示名、空白的一筆與複製、改包的小工具。
// 疊法照 DATA 15.2 與 shell/packs.ts：內建的包在前（規則包 → 基本世界），玩家的包照排的順序；同一個包裡先 remove 再 set；同一個 id 後面的整筆取代前面的。

import type { ContentEntry, ContentPack, WorldPack } from '../../core'
import { WORLDPACK_FORMAT, clone, isId, isRecord, packInfo } from '../../core'
import type { FieldTable } from '../schema'
import { blankEntry, checkEntry, checkNode, resolveNode, widgetOf } from '../schema'
import type { EntryStatus, WorldContext, WorldEntry, WorldLayer, WorldView } from './types'

const kindKey = (kind: string, id: string): string => `${kind}/${id}`

/** 一個包裡某個種類的筆（壞掉的包、不是陣列、不是物件、沒有字串 id 的略過）。 */
export function entriesOf(pack: ContentPack | WorldPack, kind: string): ContentEntry[] {
  const list = isRecord(pack.content) ? pack.content[kind] : undefined
  return Array.isArray(list) ? list.filter((e): e is ContentEntry => isRecord(e) && typeof e.id === 'string') : []
}

/** 一個包有哪些種類（content 的鍵，照寫的順序）。 */
export function kindsOfPack(pack: ContentPack | WorldPack): string[] {
  return isRecord(pack.content) ? Object.keys(pack.content) : []
}

/** 疊完的世界。內建的包照給的順序，再來是玩家的包；壞掉的包（沒有 content）略過，不丟例外。 */
export function buildView(ctx: Pick<WorldContext, 'builtin' | 'packs'>): WorldView {
  const maps = new Map<string, Map<string, WorldEntry>>()
  const seen = new Set<string>()
  const removed: WorldView['removed'] = []
  const packs: WorldView['packs'] = []
  const apply = (pack: ContentPack | WorldPack, builtin: boolean): void => {
    const info = packInfo(pack)
    packs.push({ id: pack.id, name: info.name, builtin, role: builtin ? info.role : 'player', version: info.version })
    if (!builtin) {
      const rm = (pack as Partial<WorldPack>).remove
      if (isRecord(rm)) {
        for (const [kind, ids] of Object.entries(rm)) {
          if (!Array.isArray(ids)) continue
          for (const id of ids) if (typeof id === 'string' && maps.get(kind)?.delete(id)) removed.push({ kind, id, pack: pack.id })
        }
      }
    }
    for (const kind of kindsOfPack(pack)) {
      let m = maps.get(kind)
      if (!m) maps.set(kind, (m = new Map()))
      for (const entry of entriesOf(pack, kind)) {
        const key = kindKey(kind, entry.id)
        const existing = m.get(entry.id)
        const status: EntryStatus = builtin ? 'builtin' : existing || seen.has(key) ? 'override' : 'new'
        const layer: WorldLayer = { pack: pack.id, builtin, entry, status }
        seen.add(key)
        if (!existing) m.set(entry.id, { kind, id: entry.id, layers: [layer] })
        else if (existing.layers[existing.layers.length - 1]!.pack === pack.id) existing.layers[existing.layers.length - 1] = { ...layer, status: existing.layers[existing.layers.length - 1]!.status }
        else existing.layers.push(layer)
      }
    }
  }
  for (const p of ctx.builtin) apply(p, true)
  for (const p of ctx.packs) if (isRecord(p) && typeof p.id === 'string') apply(p, false)
  const kinds: Record<string, WorldEntry[]> = {}
  for (const [kind, m] of maps) kinds[kind] = [...m.values()]
  return { kinds, removed, packs }
}

/** 生效的那一層（最後一個）。 */
export const winnerOf = (e: WorldEntry): WorldLayer => e.layers[e.layers.length - 1]!

/** 生效的那一筆；世界裡沒有回 undefined。 */
export function findEntry(view: WorldView, kind: string, id: string): WorldEntry | undefined {
  return view.kinds[kind]?.find((e) => e.id === id)
}

const hasText = (v: unknown): boolean => typeof v === 'string' && v.trim().length > 0

/**
 * 清單上顯示哪一個欄位（照 formModel 的規則：x-cpp.title，沒寫是 name，沒有 name 欄位是 id）；
 * 欄位表沒有 name 欄位、也沒寫 x-cpp.title 時，這一筆有寫 name 就用 name（每一種內容都可以寫 name；M7-names）。
 * 沒有欄位表的種類：name、title，都沒有就是 id。
 */
export function titleKeyOf(table: FieldTable | undefined, entry?: Record<string, unknown>): string {
  if (table) return table['x-cpp']?.title ?? (table.properties?.name || hasText(entry?.name) ? 'name' : 'id')
  if (hasText(entry?.name)) return 'name'
  if (hasText(entry?.title)) return 'title'
  return 'id'
}

/**
 * 這一種的「名稱」是哪一個欄位（M7-names）：欄位表有 name 欄位就是 name；沒有就看 x-cpp.title（quest 的 title；指 id 的不算）；
 * 都沒有、或沒有欄位表是 undefined（不知道名稱放在哪，檢查不提醒）。世界編輯器的檢查對名稱是空的筆報一條提醒（checkEntryQuick）。
 */
export function nameKeyOf(table: FieldTable | undefined): string | undefined {
  if (!table) return undefined
  if (table.properties?.name) return 'name'
  const title = table['x-cpp']?.title
  return title !== undefined && title !== 'id' ? title : undefined
}

/** 清單上的顯示名：那個欄位是不空的文字（或數字）就用它，否則用 id。 */
export function titleOf(table: FieldTable | undefined, entry: ContentEntry): string {
  const v = entry[titleKeyOf(table, entry)]
  if (typeof v === 'string' && v.trim()) return v
  if (typeof v === 'number' && Number.isFinite(v)) return String(v)
  return entry.id
}

// ---------------------------------------------------------------------------------------------------------------------
// 新增與複製

/** 一個 id 在這一格合格嗎（核心的 isId，加上欄位表 id 那一格的檢查；沒有欄位表只看 isId）。 */
function idFits(table: FieldTable | undefined, id: string): boolean {
  if (!isId(id)) return false
  const node = table?.properties?.id
  return !table || !node || checkNode(table, node, id, 'id').length === 0
}

/** `<base>`；已經有了就接 2、3、4……（`base_2`）。okFn 不過的跳過。 */
export function uniqueId(base: string, taken: ReadonlySet<string>, ok: (id: string) => boolean = () => true): string {
  if (!taken.has(base) && ok(base)) return base
  for (let n = 2; n < 10000; n++) {
    const id = `${base}_${n}`
    if (!taken.has(id) && ok(id)) return id
  }
  return base
}

/** 這個種類現有的 id（生效的、被拿掉的都算：拿掉又換同名的 id 會讓人搞混）。 */
export function takenIds(view: WorldView, kind: string): Set<string> {
  const out = new Set((view.kinds[kind] ?? []).map((e) => e.id))
  for (const r of view.removed) if (r.kind === kind) out.add(r.id)
  return out
}

/** 編輯器按「新增」（v0.1.9 E1）。 */
export interface NewEntryOptions {
  /** 給了就照它取代號：`<前綴><tag>`，不用 `<prefix>new` 或範例的代號。前綴是欄位表的 prefix，沒有就試 `<種類>_`、範例代號的前綴（任務線只用範例的）；已經有了就接 `_2` */
  tag?: string
}

/** 這一格是玩家要自己寫的文字（名稱、內文）：範例的字不留在新的一筆裡。有固定選項、引用、格式的格子不算。 */
function ownWords(table: FieldTable, key: string, nameKey: string | undefined): boolean {
  const raw = table.properties?.[key]
  if (!raw || key === 'id') return false
  if (key === nameKey) return true
  const { node, meta } = resolveNode(table, raw)
  return meta.ref === undefined && node.enum === undefined && node.const === undefined && node.pattern === undefined && widgetOf(table, raw) === 'longtext'
}

/**
 * 按「新增」：空白的一筆（schema 的 blankEntry）。id 是 `<prefix>new`；已經有了就接 `_2`、`_3`。
 * 欄位表本身合格時產生的那一筆通過 checkEntry（blankEntry 的保證；換掉 id 之後還不過就退回 blankEntry 原本的 id）。
 * 給了 tag（編輯器）：代號另外取，名稱與內文留空（範例的字拿掉），所以那幾格要玩家寫了才通過檢查。
 */
export function newEntry(table: FieldTable, taken: ReadonlySet<string> = new Set(), o: NewEntryOptions = {}): Record<string, unknown> {
  const blank = blankEntry(table)
  const base = typeof blank.id === 'string' ? blank.id : 'new'
  if (o.tag !== undefined) {
    const example = /^[a-z0-9]+_/.exec(table.kind === 'quest' ? String(table.examples?.[0]?.id) : base)?.[0] ?? ''
    // 任務線的前綴要登記過才進得了遊戲（story_rule.prefixes），用範例那一個
    const heads = table['x-cpp']?.prefix !== undefined ? [table['x-cpp'].prefix] : table.kind === 'quest' ? [example] : [`${table.kind}_`, example]
    const head = heads.find((h) => idFits(table, `${h}${o.tag}`))
    const nameKey = nameKeyOf(table)
    const out: Record<string, unknown> = { ...blank, id: uniqueId(head === undefined ? base : `${head}${o.tag}`, taken, (x) => idFits(table, x)) }
    for (const [key, v] of Object.entries(out)) if (typeof v === 'string' && ownWords(table, key, nameKey)) out[key] = ''
    if (nameKey !== undefined && out[nameKey] === undefined) out[nameKey] = ''
    // 線的種類要和前綴對得上
    if (table.kind === 'quest') out.line = table.examples?.[0]?.line
    return out
  }
  const id = uniqueId(base, taken, (x) => idFits(table, x))
  if (id === base) return blank
  const out = { ...blank, id }
  return checkEntry(table, out).length === 0 ? out : blank
}

/** 複製出來的 id：`<原 id>_copy`，重複就 `_copy2`、`_copy3`……（原本已經是 `_copy` 的先拿掉）；不重複、過 isId 與欄位表的 id 那一格。 */
export function copyId(table: FieldTable | undefined, id: string, taken: ReadonlySet<string>): string {
  const base = id.replace(/_copy\d*$/, '')
  const ok = (x: string): boolean => !taken.has(x) && idFits(table, x)
  if (ok(`${base}_copy`)) return `${base}_copy`
  for (let n = 2; n < 10000; n++) if (ok(`${base}_copy${n}`)) return `${base}_copy${n}`
  return `${base}_copy`
}

/** 傳奇與終章的前綴：這兩種旗標是世界旗標，誰的結局都可以寫、別的線會讀，複製任務線時不換名字（DATA 14.7）。 */
const WORLD_FLAG_PREFIXES = ['lg_', 'end_'] as const

/** 任務線 id 開頭的前綴（`oth_tower4` 的 `oth_`）；沒有就是空字串。 */
const idPrefixOf = (id: string): string => /^[a-z0-9]+_/.exec(id)?.[0] ?? ''

/** 一個旗標名換到新的任務線底下：原本是線自己的 id 開頭就換前面那段；否則掛在新 id 後面（去掉同一條線的前綴）。 */
function questFlagName(flag: string, oldId: string, newId: string): string {
  if (flag === oldId || flag.startsWith(`${oldId}_`)) return `${newId}${flag.slice(oldId.length)}`
  const prefix = idPrefixOf(oldId)
  return `${newId}_${prefix !== '' && flag.startsWith(prefix) ? flag.slice(prefix.length) : flag}`
}

/** 一棵資料裡所有 `set_flags` 寫出來的旗標名（任務點、選項、extra、結局、期限到了都是同一個鍵）。 */
function writtenFlags(node: unknown, out: Set<string>): void {
  if (Array.isArray(node)) return void node.forEach((x) => writtenFlags(x, out))
  if (!isRecord(node)) return
  for (const [key, v] of Object.entries(node)) {
    if (key === 'set_flags' && Array.isArray(v)) {
      for (const f of v) if (typeof f === 'string') out.add(f)
    } else writtenFlags(v, out)
  }
}

/** 整棵資料裡，字串剛好等於某個舊旗標名的換成新的（其他的字原樣：旗標名是一整個識別字，不會是別的字的一部分）。 */
function renameStrings(node: unknown, map: ReadonlyMap<string, string>): unknown {
  if (typeof node === 'string') return map.get(node) ?? node
  if (Array.isArray(node)) return node.map((x) => renameStrings(x, map))
  if (!isRecord(node)) return node
  return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, renameStrings(v, map)]))
}

/**
 * 複製一條任務線時，它自己寫出來的旗標（set_flags）換成新線自己的名字，讀這些旗標的地方（requires、wait_for、exclusive……）跟著換。
 * 不換就會和原版共用同一組旗標：接了原版、走完第 1 點，副本也一起跳到第 2 點（0kx-A；r41）。
 * 別的線、事件、世界寫的旗標（只讀不寫的）與傳奇世界旗標（lg_、end_）原樣不動。
 */
export function renameQuestFlags(entry: ContentEntry, oldId: string, newId: string): ContentEntry {
  const own = new Set<string>()
  writtenFlags(entry, own)
  const map = new Map<string, string>()
  const used = new Set<string>(own)
  for (const f of [...own].sort()) {
    if (WORLD_FLAG_PREFIXES.some((p) => f.startsWith(p))) continue
    let name = questFlagName(f, oldId, newId)
    for (let n = 2; used.has(name) && name !== f; n++) name = `${questFlagName(f, oldId, newId)}_${n}`
    if (name === f) continue
    used.add(name)
    map.set(f, name)
  }
  return map.size === 0 ? entry : (renameStrings(entry, map) as ContentEntry)
}

/**
 * 按「複製一份」：整筆複製（深拷貝），id 換成新的、不和 taken 重複。
 * 任務線（table.kind 是 quest）另外把自己寫的旗標換成新 id 底下的名字（renameQuestFlags），副本才有自己的旗標。
 */
export function copyEntry(table: FieldTable | undefined, entry: ContentEntry, taken: ReadonlySet<string>): ContentEntry {
  const id = copyId(table, entry.id, taken)
  const copy = { ...(clone(entry) as ContentEntry), id }
  return table?.kind === 'quest' ? { ...renameQuestFlags(copy, entry.id, id), id } : copy
}

// ---------------------------------------------------------------------------------------------------------------------
// 改一個包（回傳新的包，不改原本的）

/** 玩家的包不存在時用的空包（編輯器第一次存之前）。 */
export function emptyPack(id: string, name = id): WorldPack {
  return { format: WORLDPACK_FORMAT, id, name, version: 1, role: 'player', content: {} }
}

/**
 * 把一筆寫進包：同一個 id 已經在就取代（原位置）、沒有就接在後面；也把這個包 remove 裡同一筆拿掉（寫回來就不再拿掉）。
 */
export function putEntry(pack: WorldPack, kind: string, entry: ContentEntry): WorldPack {
  const list = Array.isArray(pack.content?.[kind]) ? [...pack.content[kind]!] : []
  const at = list.findIndex((e) => isRecord(e) && e.id === entry.id)
  const next = clone(entry) as ContentEntry
  if (at >= 0) list[at] = next
  else list.push(next)
  const out: WorldPack = { ...pack, content: { ...(isRecord(pack.content) ? pack.content : {}), [kind]: list } }
  const rm = pack.remove?.[kind]
  if (Array.isArray(rm) && rm.includes(entry.id)) {
    const remove = { ...pack.remove, [kind]: rm.filter((x) => x !== entry.id) }
    if (remove[kind]!.length === 0) delete remove[kind]
    if (Object.keys(remove).length === 0) delete out.remove
    else out.remove = remove
  }
  return out
}

/** 把一筆從包裡拿掉（包自己的那一筆；回到前面的版本，也就是「還原」）。 */
export function dropEntry(pack: WorldPack, kind: string, id: string): WorldPack {
  const list = Array.isArray(pack.content?.[kind]) ? pack.content[kind]!.filter((e) => !(isRecord(e) && e.id === id)) : []
  const content = { ...(isRecord(pack.content) ? pack.content : {}) }
  if (list.length > 0) content[kind] = list
  else delete content[kind]
  return { ...pack, content }
}

/** 包 remove 裡加一筆（拿掉前面的包的那一筆）；包自己寫的同一筆也一併拿掉。 */
export function removeFromPack(pack: WorldPack, kind: string, id: string): WorldPack {
  const out = dropEntry(pack, kind, id)
  const cur = Array.isArray(out.remove?.[kind]) ? out.remove![kind]! : []
  return { ...out, remove: { ...(out.remove ?? {}), [kind]: cur.includes(id) ? cur : [...cur, id] } }
}

/** 把 packs 裡 id 是 packId 的換成 next；沒有這個包就接在最後。 */
export function replacePack(packs: readonly WorldPack[], packId: string, next: WorldPack): WorldPack[] {
  const at = packs.findIndex((p) => p.id === packId)
  return at < 0 ? [...packs, next] : packs.map((p, i) => (i === at ? next : p))
}

/** 把一筆寫進 ctx 裡的某個玩家的包（沒有就建一個空的），回傳新的 ctx。檢查「這一件存下去會怎樣」用。 */
export function withEntry(ctx: WorldContext, packId: string, kind: string, entry: ContentEntry): WorldContext {
  const pack = ctx.packs.find((p) => p.id === packId) ?? emptyPack(packId)
  return { ...ctx, packs: replacePack(ctx.packs, packId, putEntry(pack, kind, entry)) }
}
