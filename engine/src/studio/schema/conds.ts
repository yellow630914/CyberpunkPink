// studio：條件那一格的選單（v0.1.9 E2c）：一條一列，先選種類，再填那一種的格子。
// 引擎讀的兩種寫法都收：核心條件（`{ kind, … }`、一串、all／any／not）與任務線的鍵值物件（DATA 14.5），另有只收三種旗標鍵的簡寫（NPC 生活、親密度門檻）。
// 讀用 readConds，改用 addCond、putCond、dropCond、joinConds；讀不懂的整格回 null，介面留 JSON 格。沒有動到的那幾條原樣帶著，不重寫。
// 條件的種類與格子是參數表（kinds.ts 的 conditionKinds）；任務線自己的那幾個鍵沒有註冊的種類，格子寫在 STORY_NODES。純函式。

import { isRecord } from '../../core'
import type { FormField } from './form'
import { fieldsOfNode } from './form'
import type { KindInfo } from './kinds'
import type { SchemaRoot } from './check'
import type { CondForm, FieldLayout, FieldNode } from './types'
import type { PathKey } from './walk'

/** 巢狀的一組（all、any 的 of）：和 one 一樣，只是空的、只有一條都留著那一層。 */
export type CondShape = CondForm | 'group'

/** 一條條件。 */
export interface CondRow {
  /** 條件種類；一組條件是 all 或 any；任務線的鍵值物件是那個鍵；認不出來是空字串 */
  kind: string
  /** 要「不成立」才算 */
  not: boolean
  /** 格子從哪裡讀寫（從這一格算起；不含 not 那一層） */
  path: PathKey[]
  value: unknown
  /** 寫成鍵值物件（鍵是種類，值裡不寫 kind） */
  keyed: boolean
}

export interface CondList {
  /** 全部都要，還是其中一條就算 */
  join: 'all' | 'any'
  rows: CondRow[]
}

/** 選單上的一種。 */
export interface CondKind {
  kind: string
  label: string
  help?: string
  common?: number
  /** 這一種是一組欄位（核心條件）；沒有參數表是 null */
  fields: FormField[] | null
  layout: FieldLayout | null
  /** 任務線自己的鍵：整個值就是一格 */
  field?: FormField
  /** 只有任務線的 all：值是一串核心條件 */
  list?: true
  /** 起手值（核心條件含 kind；任務線的鍵是它的值） */
  blank: unknown
}

type Rec = Record<string, unknown>
/** 親密度門檻要的「一件關係事件」：整格就是這個字（features/npcs/templates.ts 的 RELATION_EVENT；studio 不能 import 功能） */
const RELATION_EVENT = 'relation_event'
export const FLAG_KEYS = ['flags', 'flags_any', 'flags_none'] as const
const isFlagKey = (k: string): boolean => (FLAG_KEYS as readonly string[]).includes(k)
const shorthand = (form: CondShape): boolean => form === 'flags' || form === 'gate'
const takesList = (form: CondShape): boolean => form === 'list' || form === 'either' || form === 'flags'
const onlyKeys = (v: Rec, keys: readonly string[]): boolean => Object.keys(v).every((k) => keys.includes(k))
type Group = { kind: 'all' | 'any'; of: Rec[] }
/** 一組條件；巢狀的那一層可以帶 text（不成立時的一句），最外層帶了就留著那一層、不攤平 */
const isGroup = (v: unknown, text = false): v is Group => isRecord(v) && (v.kind === 'all' || v.kind === 'any') && Array.isArray(v.of) && v.of.every(isRecord) && onlyKeys(v, text ? ['kind', 'of', 'text'] : ['kind', 'of'])

function rowOf(value: Rec, path: PathKey[]): CondRow {
  const inner = value.kind === 'not' && onlyKeys(value, ['kind', 'of']) && isRecord(value.of) && typeof value.of.kind === 'string' && value.of.kind !== 'not' ? value.of : null
  const v = inner ?? value
  return { kind: typeof v.kind === 'string' ? v.kind : '', not: inner !== null, path: inner ? [...path, 'of'] : path, value: v, keyed: false }
}

/** 原本的樣子：寫成哪一種、每一條的原值。 */
interface Raw extends CondList {
  shape: 'none' | 'one' | 'list' | 'group' | 'keyed'
  /** 每一條的原值；鍵值物件是 [鍵, 值] */
  items: unknown[]
  /** 那一組原本的樣子（帶著 text） */
  group?: Group
}

function parse(form: CondShape, value: unknown): Raw | null {
  if (value === undefined) return { shape: 'none', join: 'all', rows: [], items: [] }
  if (form === 'story' || (shorthand(form) && isRecord(value) && value.kind === undefined && Object.keys(value).length > 0 && onlyKeys(value, FLAG_KEYS))) {
    if (!isRecord(value) || value.kind !== undefined) return null
    const items = Object.entries(value)
    return { shape: 'keyed', join: 'all', items, rows: items.map(([k, v]) => ({ kind: k, not: v === false, path: [k], value: v, keyed: true })) }
  }
  if (form === 'gate' && value === RELATION_EVENT) return { shape: 'one', join: 'all', items: [value], rows: [{ kind: RELATION_EVENT, not: false, path: [], value, keyed: false }] }
  if (Array.isArray(value)) {
    if (!takesList(form) || !value.every(isRecord)) return null
    const only = value.length === 1 && isGroup(value[0]) && value[0].kind === 'any' ? value[0] : null
    if (only) return { shape: 'list', join: 'any', items: only.of, rows: only.of.map((v, i) => rowOf(v, [0, 'of', i])) }
    return { shape: 'list', join: 'all', items: value, rows: value.map((v, i) => rowOf(v, [i])) }
  }
  if (!isRecord(value) || typeof value.kind !== 'string') return null
  if (isGroup(value, form === 'group')) return { shape: 'group', group: value, join: value.kind, items: value.of, rows: value.of.map((v, i) => rowOf(v, ['of', i])) }
  return form === 'group' ? null : { shape: 'one', join: 'all', items: [value], rows: [rowOf(value, [])] }
}

/** 讀成一條一列；沒寫是空的清單；整格讀不懂是 null（介面留 JSON 格）。 */
export function readConds(form: CondShape, value: unknown): CondList | null {
  const raw = parse(form, value)
  return raw && { join: raw.join, rows: raw.rows }
}

/** 照這一格收的寫法組回去：原本是一串的照舊是一串；一條都不剩就不寫。 */
function build(form: CondShape, raw: Raw, items: unknown[], join: 'all' | 'any'): unknown {
  if (form === 'group') return { ...raw.group, kind: join, of: items }
  if (items.length === 0) return undefined
  if (raw.shape === 'keyed' || form === 'story') return Object.fromEntries(items as Array<[string, unknown]>)
  const array = form === 'list' || raw.shape === 'list'
  if (join === 'any' && items.length > 1) return array ? [{ kind: 'any', of: items }] : { kind: 'any', of: items }
  if (array) return items
  if (items.length === 1) return items[0]
  return takesList(form) && raw.shape !== 'group' ? items : { kind: 'all', of: items }
}

/** 選單的一種放進清單時的原值。 */
function itemOf(kind: CondKind, not: boolean, keyed: boolean): unknown {
  const v = structuredClone(kind.blank)
  if (keyed) return [kind.kind, v]
  return not ? { kind: 'not', of: v } : v
}
const EMPTY: Raw = { shape: 'none', join: 'all', rows: [], items: [] }
/** 這一種在這一格裡是不是寫成鍵 */
const asKey = (form: CondShape, kind: CondKind): boolean => form === 'story' || (shorthand(form) && isFlagKey(kind.kind))

/** 加一條。 */
export function addCond(form: CondShape, value: unknown, kind: CondKind): unknown {
  const raw = parse(form, value) ?? EMPTY
  const keyed = asKey(form, kind)
  return build(form, raw.items.length === 0 && keyed ? { ...raw, shape: 'keyed' } : raw, [...raw.items, itemOf(kind, false, keyed)], raw.join)
}
/** 第 i 條換一種（「不成立」照舊）。 */
export function putCond(form: CondShape, value: unknown, i: number, kind: CondKind): unknown {
  const raw = parse(form, value) ?? EMPTY
  const keyed = asKey(form, kind)
  const items = raw.items.map((x, j) => (j === i ? itemOf(kind, raw.rows[i]!.not, keyed) : x))
  return build(form, items.length === 1 && raw.shape !== 'list' && raw.shape !== 'group' ? { ...raw, shape: keyed ? 'keyed' : 'one' } : raw, items, raw.join)
}
/** 拿掉第 i 條。 */
export function dropCond(form: CondShape, value: unknown, i: number): unknown {
  const raw = parse(form, value) ?? EMPTY
  return build(form, raw, raw.items.filter((_, j) => j !== i), raw.join)
}
/** 全部都要，或任一條就算。 */
export function joinConds(form: CondShape, value: unknown, join: 'all' | 'any'): unknown {
  const raw = parse(form, value) ?? EMPTY
  return build(form, raw, raw.items, join)
}
/** 第 i 條改成「不成立才算」或改回來；鍵值物件只有不帶格子的（true／false）能改。 */
export function flipCond(form: CondShape, value: unknown, i: number): unknown {
  const raw = parse(form, value) ?? EMPTY
  const row = raw.rows[i]
  if (!row) return value
  const flip = (x: unknown): unknown => (row.keyed ? [row.kind, row.value === false] : row.not ? (x as Rec).of : { kind: 'not', of: x })
  return build(form, raw, raw.items.map((x, j) => (j === i ? flip(x) : x)), raw.join)
}
/** 這一條能不能改成「不成立才算」。 */
export const canFlip = (row: CondRow): boolean => (row.value === RELATION_EVENT ? false : row.keyed ? typeof row.value === 'boolean' : row.kind !== '')

// ---- 任務線的鍵值物件自己的那幾個鍵（features/quest/convert.ts 的 convertRequires；DATA 14.5） ----

const num = (label: string, more: Partial<FieldNode> = {}): FieldNode => ({ type: 'number', ...more, 'x-cpp': { label } })
const RANGE: FieldNode = { type: 'object', properties: { min: num('至少'), max: num('最多'), eq: num('剛好') } }
const repStep = (label: string): FieldNode => ({ type: 'integer', enum: [0, 1, 2, 3, 4, 5], 'x-cpp': { label, labels: { 0: '無名', 1: '熟面孔', 2: '有號', 3: '搶手', 4: '頂尖', 5: '傳說' } } })
const per = (label: string, ref: string, value: FieldNode = RANGE): FieldNode => ({ type: 'object', additionalProperties: value, 'x-cpp': { label, keys: { ref } } })
const flagList = (label: string, help: string): FieldNode => ({ type: 'array', items: { type: 'string' }, 'x-cpp': { label, help } })
const oneOrMore = (label: string, ref: string): FieldNode => ({ type: ['string', 'array'], items: { type: 'string' }, 'x-cpp': { label, ref } })

/** 鍵 → 它的值那一格；照常用的順序。 */
export const STORY_NODES: Readonly<Record<string, FieldNode>> = {
  flags: flagList('發生過這些事', '旗標的名字；好幾個就要全部都有。'),
  affinity: per('親密度', 'npc'),
  hours: { type: 'array', minItems: 2, maxItems: 2, items: { type: 'integer', minimum: 0, maximum: 24 }, 'x-cpp': { label: '幾點到幾點', help: '可以跨過午夜（20 到 2）。' } },
  flags_any: flagList('發生過其中一件', '旗標的名字；有其中一個就算。'),
  flags_none: flagList('還沒發生過', '旗標的名字；一個都不能有。'),
  rep: { type: 'object', properties: { min: repStep('至少'), max: repStep('最多') }, 'x-cpp': { label: '街頭信譽' } },
  favor: per('勢力的好感', 'faction'),
  immersion: { ...RANGE, 'x-cpp': { label: '沉溺' } },
  allies: { type: 'array', items: { type: 'string', 'x-cpp': { ref: 'npc' } }, 'x-cpp': { label: '帶著誰' } },
  weekday: { type: ['integer', 'array'], items: { type: 'integer', enum: [0, 1, 2, 3, 4, 5, 6], 'x-cpp': { labels: { 0: '週一', 1: '週二', 2: '週三', 3: '週四', 4: '週五', 5: '週六', 6: '週日' } } }, 'x-cpp': { label: '星期幾' } },
  counters: per('計數器', 'counter'),
  hostility: per('勢力的敵對值', 'faction'),
  tendency: per('傾向', 'tendency_tag', { type: 'string', enum: ['有', '深', '無'], 'x-cpp': { label: '等級' } }),
  roster: per('在不在名冊上', 'npc', { type: 'boolean', 'x-cpp': { label: '在名冊上' } }),
  city_event: oneOrMore('城市大事正在發生', 'city_event'),
  city_event_none: oneOrMore('城市大事沒在發生', 'city_event'),
  counters_any: { type: 'array', items: per('一組', 'counter'), 'x-cpp': { label: '計數器（其中一組）' } },
}
/** 常用的幾個（照 STORY_NODES 的順序排前面） */
const STORY_COMMON = 8
const STORY_BLANK: Readonly<Record<string, unknown>> = { hours: [18, 24], allies: [], weekday: [5], city_event: [], city_event_none: [], counters_any: [] }
/** 鍵已經有同樣意思的，不再列核心的那一種（用過的照樣認得） */
const DOUBLED = ['flag', 'counter', 'hour_range', 'in_party', 'in_roster', 'tendency_tag']

let storyRows: CondKind[] | null = null
function storyKinds(conds: readonly KindInfo[]): CondKind[] {
  storyRows ??= fieldsOfNode({} as SchemaRoot, { type: 'object', properties: STORY_NODES as Record<string, FieldNode> }).map((field, i) => ({
    kind: field.key, label: field.label, ...(field.help !== undefined ? { help: field.help } : {}), ...(i < STORY_COMMON ? { common: i + 1 } : {}),
    fields: null, layout: null, field: { ...field, label: field.label }, blank: STORY_BLANK[field.key] ?? (isFlagKey(field.key) ? [] : {}),
  }))
  // 不用填就成立的寫 true；其餘是那一種的參數（不寫 kind）
  const rest = coreKinds(conds).filter((k) => !(k.kind in STORY_NODES)).map((k): CondKind => {
    const { kind: _kind, ...params } = k.blank as Rec
    void _kind
    const { common: _common, ...rest } = k
    void _common
    return { ...rest, blank: Object.keys(params).length === 0 && !needsParams(k) ? true : params }
  })
  return [...storyRows, ...rest, { kind: 'all', label: '其他寫法（一組條件）', help: '可以寫「不成立」與「任一條」。', fields: null, layout: null, list: true, blank: [] }]
}
/** 至少要填一格才有意思的（條件必填，或範圍） */
const needsParams = (k: CondKind): boolean => (k.fields ?? []).some((f) => f.requiredWhen !== undefined || f.key === 'min' || f.key === 'max')
const coreKinds = (conds: readonly KindInfo[]): CondKind[] => conds.map((k) => ({
  kind: k.kind, label: k.label, ...(k.help !== undefined ? { help: k.help } : {}), ...(k.common !== undefined ? { common: k.common } : {}), fields: k.fields, layout: k.layout, blank: k.blank,
}))
const GROUP: CondKind = { kind: 'any', label: '一組條件', help: '裡面的幾條可以是「全部都要」或「任一條」。', fields: null, layout: null, blank: { kind: 'any', of: [] } }
const RELATION: CondKind = { kind: RELATION_EVENT, label: '發生一件關係事件', common: 0, fields: [], layout: { common: [], more: [] }, blank: RELATION_EVENT }
const byCommon = (a: CondKind, b: CondKind): number => (a.common ?? 999) - (b.common ?? 999)

/** 這一格認得的全部種類（常用的在前）。 */
export function condKinds(form: CondShape, conds: readonly KindInfo[]): CondKind[] {
  if (form === 'story') return storyKinds(conds).sort(byCommon)
  const core = coreKinds(conds).sort(byCommon)
  const flags = shorthand(form) ? storyKinds(conds).filter((k) => isFlagKey(k.kind)).map((k, i) => ({ ...k, common: (i + 1) / 10 })) : []
  return [...(form === 'gate' ? [RELATION] : []), ...flags, ...core, ...(form === 'group' ? [] : [GROUP])]
}
/**
 * 第 i 條（沒給是新的一條）的選單列哪幾種：鍵值物件同一個鍵只能寫一次，用掉的不列；旗標的簡寫不能和核心條件混著寫。
 * 任務線的鍵有同樣意思的核心條件不列。這一條現在的種類一定在裡面。
 */
export function condChoices(form: CondShape, value: unknown, kinds: readonly CondKind[], i?: number): CondKind[] {
  const raw = parse(form, value) ?? EMPTY
  const now = i === undefined ? undefined : raw.rows[i]?.kind
  const others = raw.rows.filter((_, j) => j !== i)
  const used = new Set(others.filter((r) => r.keyed).map((r) => r.kind))
  return kinds.filter((k) => {
    if (k.kind === now) return true
    if (others.length > 0 && (k.kind === RELATION_EVENT || others.some((r) => r.value === RELATION_EVENT))) return false
    if (used.has(k.kind) || (form === 'story' && DOUBLED.includes(k.kind))) return false
    return !shorthand(form) || others.length === 0 || asKey(form, k) === (raw.shape === 'keyed')
  })
}

/** 這一格的寫法：欄位表寫了 x-cpp.cond 的照它；cpp:requires 照 dialect。 */
export function condFormOf(n: FieldNode, meta: { cond?: CondForm; dialect?: string }): CondForm | undefined {
  if (meta.cond !== undefined) return meta.cond
  return n.$ref === 'cpp:requires' ? (meta.dialect === 'story' ? 'story' : 'one') : undefined
}
