// studio：給世界編輯器的表單模型（formModel）。只有 x-cpp.edit 是 form 的種類才產生；json、readonly、hidden 回 null（UI 15.2.3）。
// 每一個欄位：鍵、路徑、中文名、說明、元件（widget；沒寫照格式推）、必填、唯讀（Q3 的 (a)）、順序；有 properties 的物件帶底下的欄位，陣列帶「一筆」的模型。
// 欄位照 x-cpp.order 排（小的在前；沒寫的照宣告的順序排在寫了的後面）。
// M7-schema-fix：型別有 null 的標 nullable（元件照拿掉 null 之後的型別推）；requiredWhen、onlyWhen 原樣帶著（介面用 whenHolds 照兄弟欄位的值算），另附一句 whenText。
// M7-names：x-cpp.editorRequired 的欄位標 required 與 editorRequired（只在編輯器要求；沒寫只是提醒）。
// v0.1.9 E2a：每一格物件附 layout（哪些常用、其餘怎麼分組；layout.ts 的 splitFields 算現在攤開哪些），檢定附 check（三格；checks.ts），
// 「種類不同欄位就不同」的 oneOf 附 variants（每一種的欄位）；欄位照舊全部都在 fields 裡。純函式。

import type { SchemaRoot } from './check'
import { childPath, resolveNode, typesOf, valueTypesOf, valueWords, whenList, whenText } from './check'
import type { CheckModel } from './checks'
import { TUPLE_CHECK_NODE, dcOptions } from './checks'
import { layoutOf } from './layout'
import type { Category, Dialect, EditMode, FieldCond, FieldLayout, FieldMeta, FieldNode, FieldTable, Primitive, Tier, Widget } from './types'

export interface FormOption {
  value: Primitive
  /** x-cpp.labels 的中文名（沒寫就是值本身） */
  label: string
}

/** 種類不同欄位就不同的一格（任務的開頭、期限）：其中一種。 */
export interface FormVariant {
  /** 寫在 kind 的值 */
  kind: string
  label: string
  /** 這一種的欄位（不含 kind） */
  fields: FormField[]
}

export interface FormField {
  /** 鍵（陣列的一筆是 '[]'） */
  key: string
  /** 從整筆算起的路徑（`use.effects`；陣列的一筆寫成 `traits[]`） */
  path: string
  label: string
  help?: string
  widget: Widget
  /** 必填（列在 required；editorRequired 的也是） */
  required: boolean
  /** 只在編輯器要求必填（x-cpp.editorRequired；M7-names）：表單照樣標必填，沒寫只是提醒、遊戲照樣收 */
  editorRequired?: true
  readonly: boolean
  /** 排序用：x-cpp.order；沒寫是 Infinity（照宣告的順序排在後面） */
  order: number
  /** 描述欄位（x-cpp.desc；給 AI 看的事實，M7-context-core）：表單放在「描述（給 AI 看的）」一組 */
  desc?: true
  /** 描述欄位的建議字數（x-cpp.suggest；只提醒；list 的欄位是每一句） */
  suggest?: number
  /** 陣列的描述欄位的建議筆數（x-cpp.listSuggest；只提醒，介面的「N／建議 K 句」；M7-engine-followups-6） */
  listSuggest?: number
  /** 字數上限（欄位的 maxLength；list 的是每一句的 maxLength，取自 items）；描述欄位是「載入的硬上限」，建議與提醒另看 suggest */
  maxLength?: number
  /** list 的句數上限（欄位的 maxItems） */
  maxItems?: number
  /** widget 是 ref（或一串 ref）時引用的種類 */
  ref?: string[]
  /** enum 的選項 */
  options?: FormOption[]
  dialect?: Dialect
  /** validate 沒有擋的原因（編輯器只提醒）；載入之後還會查、寫錯進不了遊戲的（x-cpp.late）不寫 */
  lenient?: string
  /** 型別有 null（例 `["integer", "null"]`）：可以清成 null（和不寫不同；例：住處的 buy 寫 null 是不賣） */
  nullable?: true
  /** 條件必填：同一個物件裡的欄位符合其中一個條件時要寫（whenHolds 算；條件包成陣列） */
  requiredWhen?: FieldCond[]
  /** 只在條件成立時寫：都不成立時藏起來（寫了算錯） */
  onlyWhen?: FieldCond[]
  /** 條件寫成一句給人看的（例：「只在「壓力條」是 沉溺（sink）時寫，那時必填。」） */
  whenText?: string
  default?: unknown
  /** 走過 #/$defs 之後的那一格（子編輯器、即時檢查用） */
  node: FieldNode
  /** widget 是 group：底下的欄位 */
  fields?: FormField[]
  /** 有 fields 就有：底下的欄位哪些常用、其餘怎麼分組（splitFields 用） */
  layout?: FieldLayout
  /** 這一格是檢定（x-cpp.check）：基本功、屬性、難度三格 */
  check?: CheckModel
  /** oneOf 的每一支都用 kind 分開時：每一種的欄位（選了種類才畫那一種的格子） */
  variants?: FormVariant[]
  /** 陣列：一筆的模型 */
  item?: FormField
}

export interface FormModel {
  kind: string
  label: string
  category: Category
  group: string
  edit: EditMode
  prefix?: string
  /** 清單上顯示哪一欄 */
  title: string
  /** 常用還是進階（x-cpp.tier；沒寫算進階） */
  tier: Tier
  fields: FormField[]
  /** 最外層的欄位哪些常用、其餘怎麼分組（splitFields 用） */
  layout: FieldLayout
  /**
   * 「描述（給 AI 看的）」一組（M7-context-features）：欄位表標了 x-cpp.desc 的欄位，照欄位表的順序（fields 的順序）列它們的鍵；
   * fields 照舊是全部的欄位（描述欄位也在裡面，其餘照舊），介面把 keys 那幾個放在這一組。沒有描述欄位的種類沒有這一欄。
   */
  descGroup?: { label: string; keys: string[] }
}

/** 描述分組的名字。 */
export const DESC_GROUP_LABEL = '描述（給 AI 看的）'

/** 沒寫 widget 時照格式推。 */
export function widgetOf(root: SchemaRoot, raw: FieldNode): Widget {
  const { node: n, meta } = resolveNode(root, raw)
  if (meta.widget) return meta.widget
  if (n.$ref === 'cpp:effects') return 'effects'
  if (n.$ref === 'cpp:requires') return 'requires'
  if (n.$ref === 'cpp:text') return 'longtext'
  const types = valueTypesOf(n)
  if (types.includes('array')) {
    if (meta.ref !== undefined) return 'list'
    const item = n.items ? resolveNode(root, n.items) : undefined
    if (item && typesOf(item.node).length === 1 && typesOf(item.node)[0] === 'string' && item.node.enum === undefined && item.meta.ref === undefined) return 'tags'
    return 'list'
  }
  if (meta.ref !== undefined) return 'ref'
  if (n.enum !== undefined || n.const !== undefined) return 'enum'
  if (n.oneOf !== undefined || types.length > 1) return 'json'
  switch (types[0]) {
    case 'boolean': return 'toggle'
    case 'number': case 'integer': return 'number'
    case 'string': return 'text'
    case 'object': return n.properties ? 'group' : 'json'
    default: return n.properties ? 'group' : 'json'
  }
}

const refList = (meta: FieldMeta): string[] | undefined => (meta.ref === undefined ? undefined : Array.isArray(meta.ref) ? [...meta.ref] : [meta.ref])

/** requiredWhen、onlyWhen 寫成一句。 */
function whenSentence(root: SchemaRoot, parent: FieldNode, meta: FieldMeta): string | undefined {
  const { requiredWhen: req, onlyWhen: only } = meta
  if (only !== undefined && req !== undefined) {
    const a = whenText(root, parent, only), b = whenText(root, parent, req)
    return a === b ? `只在${a}時寫，那時必填。` : `只在${a}時寫；${b}時必填。`
  }
  if (only !== undefined) return `只在${whenText(root, parent, only)}時寫。`
  if (req !== undefined) return `${whenText(root, parent, req)}時必填。`
  return undefined
}

function fieldOf(root: SchemaRoot, key: string, path: string, raw: FieldNode, required: boolean, depth: number, parent?: FieldNode): FormField {
  const { node: n, meta } = resolveNode(root, raw)
  const widget = widgetOf(root, raw)
  const f: FormField = {
    key, path, label: meta.label ?? key, widget, required: required || meta.editorRequired === true, readonly: meta.readonly === true,
    order: typeof meta.order === 'number' ? meta.order : Number.POSITIVE_INFINITY, node: n,
  }
  if (meta.help !== undefined) f.help = meta.help
  else if (n.description !== undefined) f.help = n.description
  const ref = refList(meta)
  if (ref) f.ref = ref
  const values = n.enum ?? (n.const !== undefined ? [n.const] : undefined)
  if (values) f.options = values.map((v) => ({ value: v, label: meta.labels?.[String(v)] ?? valueWords(v) }))
  if (meta.dialect !== undefined) f.dialect = meta.dialect
  if (meta.lenient !== undefined && meta.late !== true) f.lenient = meta.lenient
  if (meta.editorRequired === true) f.editorRequired = true
  if (typesOf(n).includes('null')) f.nullable = true
  if (parent) {
    if (meta.requiredWhen !== undefined) f.requiredWhen = whenList(meta.requiredWhen).map((c) => ({ ...c }))
    if (meta.onlyWhen !== undefined) f.onlyWhen = whenList(meta.onlyWhen).map((c) => ({ ...c }))
    const text = whenSentence(root, parent, meta)
    if (text !== undefined) f.whenText = text
  }
  const def = raw.default ?? n.default
  if (def !== undefined) f.default = def
  if (meta.desc === true) f.desc = true
  if (typeof meta.suggest === 'number') f.suggest = meta.suggest
  if (typeof meta.listSuggest === 'number') f.listSuggest = meta.listSuggest
  // 字數上限：字串看欄位自己的 maxLength；list 看每一句的 maxLength 與句數 maxItems
  const itemNode = n.items ? resolveNode(root, n.items).node : undefined
  const maxLength = typeof n.maxLength === 'number' ? n.maxLength : typeof itemNode?.maxLength === 'number' ? itemNode.maxLength : undefined
  if (maxLength !== undefined) f.maxLength = maxLength
  if (typeof n.maxItems === 'number') f.maxItems = n.maxItems
  if (depth < 8) {
    if (widget === 'group' && n.properties) {
      f.fields = fieldsOf(root, n, path, depth + 1)
      f.layout = layoutOf(n, meta.layout)
    }
    const variants = variantsOf(root, n, path, depth + 1)
    if (variants) f.variants = variants
    if (meta.check !== undefined) f.check = checkOf(root, meta.check === 'tuple' ? TUPLE_CHECK_NODE : n, meta.check, path, depth + 1)
    if (n.items && (widget === 'list' || widget === 'tags')) f.item = fieldOf(root, '[]', `${path}[]`, n.items, true, depth + 1)
  }
  if (f.readonly) markReadonly(f)
  return f
}

/** oneOf 的每一支都是物件、都有 kind 的 const 才算；否則沒有。 */
function variantsOf(root: SchemaRoot, n: FieldNode, path: string, depth: number): FormVariant[] | undefined {
  if (n.oneOf === undefined || n.oneOf.length < 2) return undefined
  const out: FormVariant[] = []
  for (const raw of n.oneOf) {
    const { node: b, meta } = resolveNode(root, raw)
    const kind = b.properties?.kind?.const
    if (typeof kind !== 'string') return undefined
    out.push({ kind, label: meta.label ?? kind, fields: fieldsOf(root, b, path, depth).filter((f) => f.key !== 'kind') })
  }
  return out
}

/** 檢定的三格：基本功、屬性、難度。 */
function checkOf(root: SchemaRoot, n: FieldNode, form: CheckModel['form'], path: string, depth: number): CheckModel {
  const all = fieldsOf(root, n, path, depth)
  const at = (key: string): FormField => all.find((f) => f.key === key)!
  return { form, fields: [at('skill'), at('attr'), at('dc')], dcs: dcOptions(typesOf(at('dc').node).includes('string')) }
}

/** 唯讀的一格：底下的欄位與陣列的一筆也都唯讀。 */
function markReadonly(f: FormField): void {
  f.readonly = true
  for (const c of [...(f.fields ?? []), ...(f.check?.fields ?? []), ...(f.variants ?? []).flatMap((v) => v.fields)]) markReadonly(c)
  if (f.item) markReadonly(f.item)
}

function fieldsOf(root: SchemaRoot, n: FieldNode, path: string, depth: number): FormField[] {
  const req = new Set(n.required ?? [])
  const list = Object.entries(n.properties ?? {}).map(([key, p], i) => ({ f: fieldOf(root, key, path ? childPath(path, key) : key, p, req.has(key), depth, n), i }))
  list.sort((a, b) => (a.f.order === b.f.order ? a.i - b.i : a.f.order - b.f.order))
  return list.map((x) => x.f)
}

/** 一格物件底下的欄位（照 x-cpp.order 排；參數表的表單用：kindCatalog 的 fields）。 */
export function fieldsOfNode(root: SchemaRoot, node: FieldNode): FormField[] {
  return fieldsOf(root, node, '', 0)
}

/** 表單的模型；種類的 edit 不是 form 就回 null。 */
export function formModel(table: FieldTable): FormModel | null {
  const m = table['x-cpp']
  if (!m || m.edit !== 'form') return null
  const model: FormModel = {
    kind: table.kind, label: m.label, category: m.category, group: m.group, edit: m.edit,
    title: m.title ?? (table.properties?.name ? 'name' : 'id'),
    tier: m.tier ?? 'advanced',
    fields: fieldsOf(table, table as unknown as FieldNode, '', 0),
    layout: layoutOf(table, m.layout, true),
  }
  if (m.prefix !== undefined) model.prefix = m.prefix
  const keys = model.fields.filter((f) => f.desc === true).map((f) => f.key)
  if (keys.length > 0) model.descGroup = { label: DESC_GROUP_LABEL, keys }
  return model
}
