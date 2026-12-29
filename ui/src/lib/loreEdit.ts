import type { Promptset } from '@engine/src'
import { applyOverrides, readEntry } from '@engine/src/features/lore'
import type { LoreEntry, LoreMode } from '@engine/src/features/lore'
import { textHas } from '../i18n/script'

/**
 * 世界書的編輯（PROMPTS 第 9 節；engine/src/features/lore/README.md）：只整理與改提示詞組的 `lore`，條目的格式、讀法、覆寫怎麼疊全是引擎的（applyOverrides、readEntry）。
 * 世界包的條目不動：玩家改的寫成 `overrides`（用 uid 指到那一筆，一欄一欄蓋掉），玩家新增的寫成 `added`（完整的條目）。
 */
type Rec = Record<string, unknown>
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

export const MODE_NAMES: Array<{ id: LoreMode; name: string; when: string }> = [
  { id: 'constant', name: '常駐', when: '每次都送，放在固定的前段' },
  { id: 'keyword', name: '關鍵字', when: '比對的文字命中 key 時送，放在後段' },
  { id: 'district', name: '依區', when: '主角所在的區在條目的 districts 裡時送' },
  { id: 'layer', name: '依層', when: '在網內送 net 的條目、不在網內送 meat 的條目' },
  { id: 'off', name: '停用', when: '不送' },
]
export const modeName = (m: LoreMode): string => MODE_NAMES.find((x) => x.id === m)?.name ?? m

export interface LoreParts { overrides: Rec[]; added: Rec[] }

/** 提示詞組的 lore 那一塊（格式不對的項目略過）。 */
export function lorePartsOf(set: Pick<Promptset, 'lore'>): LoreParts {
  const l = isRec(set.lore) ? set.lore : {}
  return {
    overrides: Array.isArray(l.overrides) ? l.overrides.filter(isRec).map(copy) : [],
    added: Array.isArray(l.added) ? l.added.filter(isRec).map(copy) : [],
  }
}

function withParts(set: Promptset, parts: LoreParts): Promptset {
  const lore: Rec = {}
  if (parts.overrides.length > 0) lore.overrides = parts.overrides
  if (parts.added.length > 0) lore.added = parts.added
  const next = { ...copy(set) } as Promptset & { lore?: unknown }
  if (Object.keys(lore).length > 0) next.lore = lore
  else delete next.lore
  return next
}

/** 畫面上的一列。 */
export interface LoreRow {
  /** 條目的 id（內容登錄表的鍵；新增的是 user_<uid>） */
  id: string
  uid: number
  entry: LoreEntry
  /** world：世界裡的（內建或世界包）；added：這組提示詞新增的 */
  origin: 'world' | 'added'
  /** 世界裡的條目被這一組改過 */
  changed: boolean
  /** 改過哪幾欄（給畫面標出來） */
  fields: string[]
}

/** 世界裡的條目加上這一組的覆寫與新增（引擎的 applyOverrides），照 order 排。 */
export function loreRows(base: ReadonlyArray<Rec>, set: Pick<Promptset, 'lore'>): LoreRow[] {
  const baseIds = new Set(base.map((e) => String(e.id)))
  const parts = lorePartsOf(set)
  const entries = applyOverrides(base as Rec[], set.lore)
  return entries.map((entry): LoreRow => {
    const world = baseIds.has(entry.id)
    const ov = parts.overrides.find((o) => o.uid === entry.uid || o.id === entry.id)
    const fields = world && ov ? Object.keys(ov).filter((k) => k !== 'uid' && k !== 'id').flatMap((k) => (k === 'extensions' && isRec(ov.extensions) && isRec(ov.extensions.cpp) ? Object.keys(ov.extensions.cpp) : k === 'disable' ? [] : [k])) : []
    return { id: entry.id, uid: entry.uid, entry, origin: world ? 'world' : 'added', changed: world && !!ov, fields }
  }).sort((a, b) => a.entry.order - b.entry.order || a.uid - b.uid)
}

/** 找條目：名稱、關鍵字、內容。比對和世界編輯器找人的是同一把（原文對不上再比繁簡同一個寫法）；空的是全部。 */
export function findLore(rows: readonly LoreRow[], query: string): LoreRow[] {
  const q = query.trim().toLowerCase()
  return q === '' ? [...rows] : rows.filter((r) => [r.entry.name, r.id, r.entry.content, ...r.entry.key].some((x) => textHas(x.toLowerCase(), q)))
}

/** 世界裡這一筆原本的樣子（讀成 LoreEntry）。 */
export const baseEntry = (base: ReadonlyArray<Rec>, id: string): LoreEntry | null => {
  const raw = base.find((e) => String(e.id) === id)
  return raw ? readEntry(raw) : null
}

export type LoreEdit = { mode: LoreMode } | { key: string[] } | { content: string } | { order: number }

/**
 * 改一條。世界裡的條目寫進 overrides（改回和原本一樣就把那一欄拿掉，整筆沒有欄位了就不留）；新增的直接改 added 裡那一筆。
 * 改方式時連 `disable` 一起寫（停用 → true、其他 → false），酒館格式的 disable 是蓋過 mode 的。
 */
export function withLoreEdit(set: Promptset, base: ReadonlyArray<Rec>, id: string, edit: LoreEdit): Promptset {
  const parts = lorePartsOf(set)
  const raw = base.find((e) => String(e.id) === id)
  if (!raw) {
    parts.added = parts.added.map((a) => (String(a.id ?? `user_${a.uid}`) === id ? applyToRaw(a, edit) : a))
    return withParts(set, parts)
  }
  // 指到這一筆的覆寫可能寫 uid、寫 id、或好幾筆（匯入或手寫的組）：照引擎的順序併成一筆再改，別的欄位一個也不丟
  const mine = parts.overrides.filter((o) => pointsAt(o, raw))
  const old = mine.length > 0 ? mine.reduce(mergeOverride) : { uid: raw.uid }
  const cleaned = dropSame(applyToRaw(old, edit), raw)
  const at = parts.overrides.findIndex((o) => pointsAt(o, raw))
  parts.overrides = parts.overrides.filter((o) => !pointsAt(o, raw))
  if (Object.keys(cleaned).some((k) => k !== 'uid' && k !== 'id')) parts.overrides.splice(at < 0 ? parts.overrides.length : at, 0, cleaned)
  return withParts(set, parts)
}

/** 這一筆覆寫指不指到世界的這一條（引擎的 applyOverrides 認 uid 或 id） */
const pointsAt = (o: Rec, e: { uid?: unknown; id?: unknown }): boolean =>
  (typeof o.uid === 'number' && o.uid === e.uid) || (typeof o.id === 'string' && o.id !== '' && o.id === e.id)

/** 兩筆指同一條的覆寫併成一筆：後面的一欄一欄蓋掉前面的（extensions.cpp 也是），和引擎照順序套的結果一樣 */
function mergeOverride(a: Rec, b: Rec): Rec {
  const out: Rec = { ...a, ...b }
  const ea = isRec(a.extensions) ? a.extensions : null
  const eb = isRec(b.extensions) ? b.extensions : null
  if (ea && eb) out.extensions = { ...ea, ...eb, cpp: { ...(isRec(ea.cpp) ? ea.cpp : {}), ...(isRec(eb.cpp) ? eb.cpp : {}) } }
  return out
}

function applyToRaw(r: Rec, edit: LoreEdit): Rec {
  const out = copy(r)
  if ('content' in edit) out.content = edit.content
  else if ('key' in edit) out.key = edit.key
  else if ('order' in edit) out.order = edit.order
  else {
    const ext = isRec(out.extensions) ? out.extensions : {}
    const cpp = isRec(ext.cpp) ? ext.cpp : {}
    out.extensions = { ...ext, cpp: { ...cpp, mode: edit.mode } }
    out.disable = edit.mode === 'off'
  }
  return out
}

/** 覆寫裡畫面改得到的那幾欄和世界原本一樣就拿掉（方式與 disable 一起看：方式和原本一樣就兩個都不留）；別的欄位原樣留著。 */
function dropSame(patch: Rec, raw: Rec): Rec {
  const out = copy(patch)
  for (const k of ['content', 'key', 'order'] as const) if (out[k] !== undefined && same(out[k], raw[k])) delete out[k]
  const ext = isRec(out.extensions) ? { ...out.extensions } : null
  const cpp = ext && isRec(ext.cpp) ? { ...ext.cpp } : null
  if (ext && cpp && typeof cpp.mode === 'string') {
    if (cpp.mode === readEntry(raw).mode) { delete cpp.mode; delete out.disable } else out.disable = cpp.mode === 'off'
    if (Object.keys(cpp).length > 0) ext.cpp = cpp
    else delete ext.cpp
    if (Object.keys(ext).length > 0) out.extensions = ext
    else delete out.extensions
  }
  return out
}

/** 把世界裡這一筆的覆寫整個拿掉（恢復成世界包的樣子）。覆寫可能用 uid 或 id 指。 */
export function withoutLoreOverride(set: Promptset, uid: number, id?: string): Promptset {
  const parts = lorePartsOf(set)
  parts.overrides = parts.overrides.filter((o) => !pointsAt(o, { uid, id }))
  return withParts(set, parts)
}

/** 新增一條（key 是關鍵字；uid 取已有的最大值加一，從 900001 起，免得和世界包的撞）。 */
export function withNewLore(set: Promptset, base: ReadonlyArray<Rec>, name = '新的條目'): { set: Promptset; id: string } {
  const parts = lorePartsOf(set)
  const uids = [...base.map((e) => e.uid), ...parts.added.map((a) => a.uid)].filter((n): n is number => typeof n === 'number')
  const uid = Math.max(900_000, ...uids) + 1
  const id = `user_${uid}`
  parts.added.push({ id, uid, comment: name, key: [], content: '', order: 100, extensions: { cpp: { mode: 'keyword' } } })
  return { set: withParts(set, parts), id }
}

/** 刪掉這組新增的一條。 */
export function withoutAddedLore(set: Promptset, id: string): Promptset {
  const parts = lorePartsOf(set)
  parts.added = parts.added.filter((a) => String(a.id ?? `user_${a.uid}`) !== id)
  return withParts(set, parts)
}

/** 新增的條目改名。 */
export function withLoreName(set: Promptset, id: string, name: string): Promptset {
  const parts = lorePartsOf(set)
  parts.added = parts.added.map((a) => (String(a.id ?? `user_${a.uid}`) === id ? { ...a, comment: name, name } : a))
  return withParts(set, parts)
}

/** 「、」「，」「,」分開的一行字轉成關鍵字清單。 */
export const keysOfText = (text: string): string[] => text.split(/[,，、\n]/).map((x) => x.trim()).filter(Boolean)
