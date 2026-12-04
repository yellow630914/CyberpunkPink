// studio：照欄位表產生一筆空白的（blankEntry）。世界編輯器按「新增」時用。
// 做法：必填的欄位與寫了 default 的欄位照格式填空白的值（default、const、enum 的第一個、下限、空字串、空陣列、必填的子欄位……；
// 型別寫成陣列的照第一個型別，第一個是 null 就填 null）；條件必填（requiredWhen）成立的也填，只在條件成立時寫（onlyWhen）而條件不成立的拿掉；
// 空白的值過不了 checkEntry 的那幾格（例：name 不能是空的、id 要有前綴），換成「最小的例子」（examples[0]）同一格的值；id 另外取 <prefix>new。
// 所以產生的那一筆一定通過 checkEntry（欄位表本身合格時）。純函式。

import { clone, isRecord } from '../../core'
import type { SchemaRoot } from './check'
import { checkEntry, resolveNode, typesOf, whenHolds } from './check'
import type { FieldNode, FieldTable } from './types'

/** 一格的空白值；undefined 表示這一格不寫。 */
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
    case 'number': case 'integer': return n.minimum ?? (n.maximum !== undefined && n.maximum < 0 ? n.maximum : 0)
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
