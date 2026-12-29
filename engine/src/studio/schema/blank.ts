// studio：照欄位表產生一筆空白的（blankEntry）。世界編輯器按「新增」時用。
// 做法：必填的欄位與寫了 default 的欄位照格式填空白的值（default、const、enum 的第一個、下限、空字串、空陣列、必填的子欄位……；
// 型別寫成陣列的照第一個型別，第一個是 null 就填 null）；條件必填（requiredWhen）成立的也填，只在條件成立時寫（onlyWhen）而條件不成立的拿掉；
// 空白的值過不了 checkEntry 的那幾格（例：name 不能是空的、id 要有前綴），換成「最小的例子」（examples[0]）同一格的值；id 另外取 <prefix>new。
// 所以產生的那一筆一定通過 checkEntry（欄位表本身合格時）。純函式。
// blankField（M7-engine-followups 第 4 項）：同一套規則的單格版（清單「加一筆」、物件補一格、可以是 null 的欄位「填值」）。

import { clone, isRecord } from '../../core'
import type { SchemaRoot } from './check'
import { checkEntry, checkNode, resolveNode, typesOf, whenHolds } from './check'
import type { FieldNode, FieldTable } from './types'
import type { FormField } from './form'

/** 一格的空白值；undefined 表示這一格不寫。 */
/**
 * 數字的空白值：有下限用下限（嚴格的下限：整數加 1、小數加 1 再看上限），沒有下限時上限是負的用上限（嚴格的上限減 1），其餘是 0。
 * 夾在上下限之內（湊得出值的話）；嚴格的寫法是 M7-engine-followups-2 第 7 項加的。
 */
function numberBlank(n: FieldNode, t: 'number' | 'integer'): number {
  if (n.minimum !== undefined) return n.minimum
  if (n.exclusiveMinimum !== undefined) {
    const up = n.maximum ?? n.exclusiveMaximum
    const v = t === 'integer' ? Math.floor(n.exclusiveMinimum) + 1 : n.exclusiveMinimum + 1
    return up !== undefined && v >= up && t === 'number' ? (n.exclusiveMinimum + up) / 2 : v
  }
  if (n.maximum !== undefined && n.maximum < 0) return n.maximum
  if (n.exclusiveMaximum !== undefined && n.exclusiveMaximum <= 0) return t === 'integer' ? Math.ceil(n.exclusiveMaximum) - 1 : n.exclusiveMaximum - 1
  return 0
}

function blankOf(root: SchemaRoot, raw: FieldNode, depth: number): unknown {
  if (depth > 16) return undefined
  const { node: n, meta } = resolveNode(root, raw)
  if (raw.default !== undefined) return clone(raw.default)
  if (n.default !== undefined) return clone(n.default)
  if (n.const !== undefined) return n.const
  if (n.enum !== undefined && n.enum.length > 0) return n.enum[0]
  if (n.$ref === 'cpp:effects') return []
  if (n.$ref === 'cpp:requires') return meta.dialect === 'condition' ? { kind: 'all', of: [] } : {}
  if (n.$ref === 'cpp:text') return ''
  if (n.oneOf && n.oneOf.length > 0) return blankOf(root, n.oneOf[0]!, depth + 1)
  const t = typesOf(n)[0]
  switch (t) {
    case 'string': return ''
    case 'number': case 'integer': return numberBlank(n, t)
    case 'boolean': return false
    case 'array': return []
    case 'object': return blankObject(root, n, depth + 1)
    case 'null': return null
    default: return n.properties ? blankObject(root, n, depth + 1) : null
  }
}

function blankObject(root: SchemaRoot, n: FieldNode, depth: number): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  const req = new Set(n.required ?? [])
  const props = Object.entries(n.properties ?? {})
  for (const [key, p] of props) {
    if (!req.has(key) && p.default === undefined && resolveNode(root, p).node.default === undefined) continue
    const v = blankOf(root, p, depth)
    if (v !== undefined) out[key] = v
  }
  // 條件必填：照上面填好的值看條件（例：enum 取了第一個 part，就補 part 那一欄）
  for (const [key, p] of props) {
    const when = resolveNode(root, p).meta.requiredWhen
    if (out[key] !== undefined || when === undefined || !whenHolds(when, out)) continue
    const v = blankOf(root, p, depth)
    if (v !== undefined) out[key] = v
  }
  for (const [key, p] of props) {
    const when = resolveNode(root, p).meta.onlyWhen
    if (out[key] !== undefined && when !== undefined && !whenHolds(when, out)) delete out[key]
  }
  return out
}

export interface BlankFieldOptions {
  /** 型別有 null 時不填 null（可以清成 null 的欄位按「填值」時用）：照拿掉 null 之後的第一個型別填 */
  notNull?: boolean
}

const isFormField = (v: FieldNode | FormField): v is FormField => typeof (v as FormField).widget === 'string' && isRecord((v as FormField).node)

/**
 * 一格的空白值（M7-engine-followups 第 4 項；整筆的版本是 blankEntry）：和 blankEntry 同一套規則（default、const、enum 的第一個、下限、空字串、空陣列、
 * 物件填必填的與有 default 的子欄位、條件必填成立的補上、只在條件成立時寫而條件不成立的拿掉；cpp:effects 是 []、cpp:requires 照 dialect）。
 * field 可以是欄位表裡的一格（還沒走過 $defs 也行）或 formModel 的 FormField（用它的 default 與 dialect；陣列的一筆是 FormField.item）。
 * root 是那張欄位表（$defs 從這裡找）。空白值過不了這一格的檢查（checkNode；例：字串有 minLength、pattern）時，改用這一格自己的 examples 裡第一個合格的；
 * 都不合格照樣回空白值（介面照常顯示錯誤）。回傳複本，不會和欄位表共用物件。
 */
export function blankField(root: SchemaRoot, field: FieldNode | FormField, o: BlankFieldOptions = {}): unknown {
  const raw = isFormField(field) ? field.node : field
  const { node: n, meta } = resolveNode(root, raw)
  let value: unknown
  if (isFormField(field) && field.default !== undefined) value = clone(field.default)
  else if (n.$ref === 'cpp:requires' && isFormField(field) && field.dialect !== undefined) value = field.dialect === 'condition' ? { kind: 'all', of: [] } : {}
  else if (n.$ref === 'cpp:requires' && meta.dialect !== undefined) value = meta.dialect === 'condition' ? { kind: 'all', of: [] } : {}
  else value = blankOf(root, raw, 0)
  if (value === null && o.notNull) {
    const pick = n.enum?.find((x) => x !== null)
    const t = typesOf(n).find((x) => x !== 'null')
    value = pick !== undefined ? pick : t === undefined ? null : blankOf(root, { ...n, type: t, default: undefined, enum: undefined, const: undefined } as FieldNode, 0)
  }
  if (value === undefined) return undefined
  if (checkNode(root, n, value).length === 0) return value
  for (const ex of [...(raw.examples ?? []), ...(n === raw ? [] : n.examples ?? [])]) {
    if ((ex !== null || !o.notNull) && checkNode(root, n, ex).length === 0) return clone(ex)
  }
  return value
}

/** 下一個編號：同伴裡最大的數字加 1（`3` → `4`、`o2` → `o3`）；都沒有數字就用筆數加 1。避開已經有的。 */
function nextId(taken: readonly string[]): string {
  const nums = taken.map((id) => /^(.*?)(\d+)$/.exec(id)).filter((m): m is RegExpExecArray => m !== null)
  const last = nums[nums.length - 1]
  const head = last?.[1] ?? ''
  let n = Math.max(last ? 0 : taken.length, ...nums.filter((m) => m[1] === head).map((m) => Number(m[2]))) + 1
  while (taken.includes(`${head}${n}`)) n++
  return `${head}${n}`
}

/**
 * 清單「加一筆」（v0.1.9 E2a）：blankField 的空白值，加上接著編的 id（任務點、選項、結局、地圖的圖與標記）。
 * item 是 FormField.item，siblings 是清單裡已經有的。id 不是必填、別筆也都沒寫的不編；id 是引用、固定選項，或編出來的不合格式的照舊。
 */
export function blankItem(root: SchemaRoot, item: FormField, siblings: readonly unknown[] = []): unknown {
  const value = blankField(root, item)
  const id = item.fields?.find((f) => f.key === 'id')
  if (!isRecord(value) || !id || id.ref !== undefined || id.options !== undefined || !typesOf(id.node).includes('string')) return value
  const taken = siblings.map((s) => (isRecord(s) ? s.id : undefined)).filter((x): x is string => typeof x === 'string' && x !== '')
  if (!id.required && taken.length === 0) return value
  const next = nextId(taken)
  return checkNode(root, id.node, next).length === 0 ? { ...value, id: next } : value
}

/** 問題的路徑（`traits[1].x`、`name`）最前面那一個鍵。 */
const headKey = (path: string): string => /^[^.[]*/.exec(path)![0]

/**
 * 一筆空白的：必填的欄位與有 default 的欄位。id 是 `<prefix>new`（沒有 prefix 是 new）；
 * 空白值過不了 checkEntry 的那幾格換成最小的例子（examples[0]）的值，還是不過就整筆用最小的例子。
 */
export function blankEntry(table: FieldTable): Record<string, unknown> {
  const example = isRecord(table.examples?.[0]) ? table.examples[0] : {}
  const out = blankObject(table, table as unknown as FieldNode, 0)
  out.id = `${table['x-cpp']?.prefix ?? ''}new`
  for (let round = 0; round < 3; round++) {
    const problems = checkEntry(table, out)
    if (problems.length === 0) return out
    const keys = new Set(problems.map((p) => headKey(p.path)))
    if (keys.has('')) break
    for (const key of keys) {
      if (example[key] !== undefined) out[key] = clone(example[key])
      else delete out[key]
    }
  }
  return checkEntry(table, out).length === 0 ? out : clone(example)
}
