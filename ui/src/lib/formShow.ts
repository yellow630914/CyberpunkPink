import type { FieldLayout, FieldNode, FormField, FieldSplit, MoreGroup, PathKey } from '@engine/src'
import { isFilled, pathText, readCheck, splitFields } from '@engine/src'
import { textHas } from '../i18n/script'
import { pathKeys } from './fieldPath'

/**
 * 世界編輯器表單的收合（v0.1.9 E2b）：哪些欄位先看到是引擎的 splitFields 算的，這裡只加上「玩家按出來的、填過的不要又縮回去」，
 * 與收起來的那一列要寫什麼。純函式，不判斷內容對不對。
 */
type Rec = Record<string, unknown>
export const recOf = (v: unknown): Rec => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Rec) : {})

/** path 在 at 底下時，往下走的第一步；不在底下、或就是 at 自己是 undefined */
export function stepUnder(at: readonly PathKey[], path: string): PathKey | undefined {
  const keys = pathKeys(path)
  return keys.length > at.length && at.every((k, i) => k === keys[i]) ? keys[at.length] : undefined
}
/** path 就是 at，或在它底下 */
export const isUnder = (at: readonly PathKey[], path: string): boolean => path === pathText(at) || stepUnder(at, path) !== undefined

/** 要好幾行才放得下的欄位：沒填時收成一列、按了才打開 */
const BIG = ['group', 'list', 'effects', 'requires', 'json']
export const isBig = (f: FormField): boolean => BIG.includes(f.widget) && !f.check && !f.variants && !isPlain(f)

const PRIMS = ['string', 'number', 'integer', 'boolean', 'null']
const typesIn = (n: FieldNode | undefined): string[] => (n?.type === undefined ? [] : [n.type].flat())
const allPrims = (n: FieldNode | undefined): boolean => typesIn(n).length > 0 && typesIn(n).every((t) => PRIMS.includes(t))
/** 欄位表的元件是 json、其實一格就寫得完的：一個值（數字或公式……），或一個值與一串同樣的值 */
export function isPlain(f: FormField): boolean {
  if (f.widget !== 'json' || f.map || f.check || f.variants) return false
  if (f.item) return !f.item.fields && allPrims(f.item.node)
  const n = f.node
  if (n.oneOf) return n.oneOf.length > 0 && n.oneOf.every((b) => allPrims(b) || (typesIn(b).join() === 'array' && allPrims(b.items)))
  return allPrims(n)
}
/** 這一格寫得下哪幾種值（數字、是或否要從字換過來） */
export function primsOf(f: FormField): string[] {
  const n = f.node
  return [...new Set([...typesIn(n), ...typesIn(f.item?.node), ...(n.oneOf ?? []).flatMap((b) => [...typesIn(b), ...typesIn(b.items)])])].filter((t) => PRIMS.includes(t))
}
/** 打的字換成值：收數字就寫成數字，收是或否就寫成 true、false，其餘是字 */
export function primFrom(raw: string, prims: readonly string[]): unknown {
  const t = raw.trim()
  if (prims.includes('boolean') && ['true', 'false', '是', '否'].includes(t)) return t === 'true' || t === '是'
  if ((prims.includes('number') || prims.includes('integer')) && t !== '' && Number.isFinite(Number(t))) return Number(t)
  return t
}
/** 一格裡的一個值寫成字：是非寫「是、否」（v0.1.9 E2d） */
export const primText = (v: unknown): string => (v === true ? '是' : v === false ? '否' : String(v))
/** 開放字彙的名字（欄位表的 extra）：寫在這一格或清單的每一筆 */
export const spareOf = (f: FormField): Array<{ id: string; name: string }> | undefined => (f.extra ?? f.item?.extra)?.map((o) => ({ id: String(o.value), name: o.label }))
/** 固定那幾個字的名字：畫面寫名字，打名字或原字都收（狀態選擇子） */
export const wordIn = (opts: readonly { id: string; name: string }[], v: string): string => opts.find((o) => o.id === v)?.name ?? v
export const wordOut = (opts: readonly { id: string; name: string }[], t: string): string => opts.find((o) => o.id === t || o.name === t)?.id ?? t
/** 填好的組直接攤開；底下一開始只有一兩格的不必多按一下 */
export const isSmallGroup = (f: FormField, layout: FieldLayout | undefined): boolean =>
  f.widget === 'group' && !!f.fields && !!layout && splitFields(f.fields, layout, {}).shown.length <= 2
/** 裡面都是短的格子：可以和別的格子排同一列 */
export const isNarrowGroup = (f: FormField, layout: FieldLayout | undefined): boolean => isSmallGroup(f, layout) && splitFields(f.fields!, layout!, {}).shown.every((x) => !isBig(x) && x.widget !== 'longtext')
/** 清單的一筆要不要收成一張卡：欄位多，或裡面還有好幾行的東西 */
export const isCard = (item: FormField | undefined): boolean => !!item?.fields && (item.fields.length > 3 || item.fields.some(isBig))

export interface FormShow {
  shown: FormField[]
  more: MoreGroup[]
}
/** 攤開的加上玩家按出來的（kept），照分層的順序；其餘照組收著。all 是「全部顯示」：分組照舊，只是都攤開 */
export function formShow(split: FieldSplit, layout: FieldLayout, kept: ReadonlySet<string>): FormShow {
  const order = [...layout.common, ...layout.more.flatMap((g) => g.keys)]
  const shown = [...split.shown, ...split.more.flatMap((g) => g.fields.filter((f) => kept.has(f.key)))].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))
  const more = split.more.map((g) => ({ ...g, fields: g.fields.filter((f) => !kept.has(f.key)) })).filter((g) => g.fields.length > 0)
  return { shown, more }
}
/** 收著的欄位照名字找（名字、代號、組名，繁簡不分）；沒打字時別的種類才用的組不列 */
export function findMore(more: readonly MoreGroup[], q: string): MoreGroup[] {
  const t = q.trim().toLowerCase()
  if (t === '') return more.filter((g) => !g.off)
  return more.map((g) => ({ ...g, fields: textHas(g.label.toLowerCase(), t) ? g.fields : g.fields.filter((f) => textHas(f.label.toLowerCase(), t) || f.key.includes(t)) })).filter((g) => g.fields.length > 0)
}

export type NameOf = (kinds: readonly string[], id: string) => string | null
/** 名字對到一個值的物件：那個名字叫什麼 */
export const keyLabel = (f: FormField, key: string, nameOf: NameOf, value?: unknown): string => {
  const own = recOf(value).name
  return f.map?.options?.find((o) => o.value === key)?.label ?? (typeof own === 'string' && own ? own : null) ?? (f.map?.ref ? nameOf(f.map.ref, key) : null) ?? key
}
/** 值是什麼看名字的（欄位表的 keys.values）：那一個名字的值那一格 */
export const valueField = (f: FormField, key: string): FormField => { const v = f.map!.values?.[key]; return v ? { ...f.map!.value, ...v } : f.map!.value }
/** 只有 至少／最多／剛好 的一組：「20 以上」「10 以下」「5～10」；不是這種是空的 */
export function rangeText(fields: readonly FormField[], v: Record<string, unknown>, nameOf: NameOf): string {
  const say = (k: string): string => { const f = fields.find((x) => x.key === k); return f && v[k] !== undefined ? valueText(f, v[k], nameOf) : '' }
  const min = say('min'), max = say('max'), eq = say('eq')
  if (eq) return `剛好 ${eq}`
  return min && max ? (min === max ? min : `${min}～${max}`) : min ? `${min} 以上` : max ? `${max} 以下` : ''
}
const RANGE = ['min', 'max', 'eq']
/** 一格的值寫成幾個字 */
function valueText(f: FormField | undefined, v: unknown, nameOf: NameOf): string {
  if (v === undefined || v === null) return ''
  if (f?.node.maxItems === 2 && Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === 'number')) return v.join('～')
  if (Array.isArray(v)) return v.map((x) => valueText(f?.item ?? f, x, nameOf)).filter(Boolean).join('、')
  if (typeof v === 'object' && f?.fields?.length && f.fields.every((x) => RANGE.includes(x.key))) return rangeText(f.fields, recOf(v), nameOf)
  if (typeof v === 'object') return f ? [cardHead(f, v, nameOf)].flatMap((h) => [h.title, ...h.notes]).filter(Boolean).join(' ') : ''
  if (typeof v === 'boolean') return v ? '是' : '否'
  const opt = (f?.options ?? f?.item?.options ?? f?.extra ?? f?.item?.extra)?.find((o) => o.value === v)?.label
  return opt ?? (f?.ref ? nameOf(f.ref, String(v)) : null) ?? String(v)
}
/** 收著的一列寫的重點（例：體格 10・反應 9…） */
export function summaryOf(f: FormField, value: unknown, nameOf: NameOf): string {
  const MAX = 6
  if (f.map) {
    const all = Object.entries(recOf(value))
    const parts = all.slice(0, MAX).map(([k, v]) => `${keyLabel(f, k, nameOf, v)} ${valueText(valueField(f, k), v, nameOf)}`.trim())
    return parts.join('・') + (all.length > MAX ? `…共 ${all.length} 項` : '')
  }
  if (Array.isArray(value) && f.node.maxItems !== 2) {
    const parts = value.map((v) => valueText(f.item, v, nameOf)).filter(Boolean)
    return parts.length ? parts.slice(0, 4).join('・') + (value.length > 4 ? `…共 ${value.length} 筆` : '') : `${value.length} 筆`
  }
  return valueText(f, value, nameOf) || '已經寫了內容'
}

const TITLE_KEYS = ['title', 'name', 'label', 'text', 'rel', 'role', 'what']
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
/** 收起來的一筆寫什麼：標題（沒有就空的）與重點（種類、檢定、在哪裡……最多三個） */
export function cardHead(item: FormField, value: unknown, nameOf: NameOf): { title: string; notes: string[] } {
  const v = recOf(value)
  const fields = item.fields ?? []
  const byKey = new Map(fields.map((f) => [f.key, f]))
  const refName = (f: FormField, x: unknown): string => (f.ref && text(x) ? nameOf(f.ref, text(x)) ?? text(x) : '')
  let used = TITLE_KEYS.find((k) => byKey.has(k) && text(v[k]))
  let title = used ? text(v[used]) : ''
  if (!title) {
    const r = fields.find((f) => refName(f, v[f.key]))
    if (r) { used = r.key; title = refName(r, v[r.key]) }
  }
  if (!title) {
    used = fields.find((f) => f.widget === 'text' && text(v[f.key]))?.key ?? used
    if (used) title ||= valueText(byKey.get(used), v[used], nameOf)
  }
  const notes: string[] = []
  for (const f of fields) {
    const x = v[f.key]
    if (f.key === used || !isFilled(f, x)) continue
    if (f.options && f.widget === 'enum') notes.push(f.options.find((o) => o.value === x)?.label ?? String(x))
    else if (f.check) {
      const c = readCheck(f.check.form, x)
      if (c?.skill) notes.push(`${nameOf(['skill'], c.skill) ?? c.skill} ${f.check.dcs.find((d) => d.value === c.dc || d.dc === c.dc)?.label ?? c.dc ?? ''}`.trim())
    } else if (f.widget === 'ref') notes.push(refName(f, x))
    else if (f.map || isPlain(f) || f.widget === 'number') notes.push(f.map ? summaryOf(f, x, nameOf) : f.widget === 'number' ? `${f.label} ${String(x)}` : valueText(f, x, nameOf))
    else if (f.widget === 'group') {
      const inner = recOf(x)
      const r = (f.fields ?? []).find((g) => refName(g, inner[g.key]))
      if (r) notes.push(refName(r, inner[r.key]))
    }
  }
  return { title, notes: notes.filter(Boolean).slice(0, 3) }
}
