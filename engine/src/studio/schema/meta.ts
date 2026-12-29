// studio：欄位表本身合不合格式（fieldTableProblems）。
// 先拿 engine/schemas/field-table.schema.json（meta-schema）照 checkNode 驗一遍：不收的關鍵字、x-cpp 不收的鍵、category 不在清單裡、examples 少於兩筆……
// 再做 meta-schema 寫不出來的語意檢查（engine/schemas/README.md「欄位表本身的檢查」）：
//   kind 和檔名一樣；有必填的 id；$ref 指得到、$defs 都有人用、不繞圈；required 都在 properties 裡；下限不大於上限；pattern 編得過；
//   enum 不重複、和 type 對得上；labels 的鍵都在 enum 裡；widget 和格式對得上；效果與條件寫了 dialect；default 與每一格的 examples 自己合格；
//   requiredWhen、onlyWhen 只寫在物件的欄位上、看的是同一個物件裡別的欄位、值那一格收得下、條件必填的不再列在 required（M7-schema-fix）；
//   layout 每一個欄位剛好出現一次、必填的在常用（編號除外）；check 和格式對得上；late 要配 lenient（v0.1.9 E2a）；
//   editorRequired 只寫在物件的欄位上、那一欄要列在同一格的 required（M7-names）；
//   最外層的 examples：每一筆照欄位表合格、id 有 prefix、第一筆只寫必填的（含條件成立的條件必填）、
//   第二筆起合起來每一個欄位都寫到、條件必填的有一筆在條件成立時寫了、只在條件成立時寫的有一筆條件不成立（coverageProblems）；title 是有的欄位。
// x-cpp.ref 指的種類存不存在要看 kernel，在一致性測試（testkit/schemas.ts）查。純函式。

import { isRecord } from '../../core'
import META_JSON from '../../../schemas/field-table.schema.json'
import type { SchemaRoot } from './check'
import { checkEntry, checkNode, childPath, defOf, resolveNode, show, typeOk, typesOf, whenHolds, whenList } from './check'
import type { EntryProblem, FieldLayout, FieldMeta, FieldNode, FieldTable, FieldWhen, ParamTable, Primitive } from './types'
import { AUTO_KEYS, COND_FORMS, DIALECTS, PARAM_DISCRIMINATOR, PARAM_OF, SCHEMA_KEYWORDS } from './types'
import { pathText, walkEntry } from './walk'

/** meta-schema（engine/schemas/field-table.schema.json）。 */
export const FIELD_TABLE_META = META_JSON as unknown as FieldNode & SchemaRoot

const KEYWORD_LIST = SCHEMA_KEYWORDS.filter((k) => k !== '$defs').join('、')

/** meta-schema 驗出「多了沒列的鍵」時的說法：分成 x-cpp 的鍵、最外層的鍵、欄位的關鍵字。 */
function unknownKey(at: string, key: string, allowed: string[]): string {
  if (/(^|\.)x-cpp\.[^.[\]]+$/.test(at)) return `x-cpp 不收 ${key}（只收 ${allowed.join('、')}）。`
  if (key === '$defs') return '$defs 只能放在最外層。'
  if (!at.includes('.') && !at.includes('[')) return `最外層不收 ${key}（只收 ${allowed.join('、')}）。`
  return `不收關鍵字 ${key}（欄位表只用 JSON Schema 的一個子集：${KEYWORD_LIST}，加上 x-cpp）。`
}

/** 走過欄位表的每一格（properties、items、additionalProperties、oneOf 的分支、$defs）；path 是那一格在欄位表裡的位置。 */
export function eachNode(table: FieldTable, visit: (node: FieldNode, path: string) => void): void {
  const go = (n: FieldNode, path: string, depth: number): void => {
    if (typeof n !== 'object' || n === null || depth > 64) return
    visit(n, path)
    for (const [k, p] of Object.entries(n.properties ?? {})) go(p, childPath(childPath(path, 'properties'), k), depth + 1)
    if (n.items) go(n.items, childPath(path, 'items'), depth + 1)
    if (typeof n.additionalProperties === 'object') go(n.additionalProperties, childPath(path, 'additionalProperties'), depth + 1)
    for (const [i, b] of (n.oneOf ?? []).entries()) go(b, childPath(childPath(path, 'oneOf'), i), depth + 1)
  }
  for (const [k, p] of Object.entries(table.properties ?? {})) go(p, childPath('properties', k), 0)
  if (isRecord(table.additionalProperties)) go(table.additionalProperties, 'additionalProperties', 0)
  for (const [k, d] of Object.entries(table.$defs ?? {})) go(d, childPath('$defs', k), 0)
}

const regexOk = (p: string): boolean => {
  try {
    new RegExp(p, 'u')
    return true
  } catch {
    return false
  }
}

/** 一格的 widget 和它的格式對不對得上；對得上回 undefined，否則回原因。 */
function widgetProblem(root: SchemaRoot, raw: FieldNode, meta: FieldMeta): string | undefined {
  const w = meta.widget
  if (w === undefined) return undefined
  const { node: n } = resolveNode(root, raw)
  const types = typesOf(n)
  const has = (t: string): boolean => types.includes(t as never)
  switch (w) {
    case 'text': case 'longtext': case 'color':
      return has('string') || n.$ref === 'cpp:text' ? undefined : `widget ${w} 要配文字（type: string 或 $ref: cpp:text）。`
    case 'number':
      return has('number') || has('integer') ? undefined : 'widget number 要配 type: number 或 integer。'
    case 'enum':
      return n.enum !== undefined || n.const !== undefined ? undefined : 'widget enum 要配 enum。'
    case 'ref':
      return meta.ref !== undefined ? undefined : 'widget ref 要寫 x-cpp.ref（引用哪一個種類）。'
    case 'list': case 'tags':
      return has('array') ? undefined : `widget ${w} 要配 type: array。`
    case 'effects':
      return n.$ref === 'cpp:effects' ? undefined : 'widget effects 要配 $ref: cpp:effects。'
    case 'requires':
      return n.$ref === 'cpp:requires' ? undefined : 'widget requires 要配 $ref: cpp:requires。'
    case 'toggle':
      return has('boolean') ? undefined : 'widget toggle 要配 type: boolean。'
    case 'group':
      return n.properties !== undefined ? undefined : 'widget group 要配 properties。'
    case 'json':
      return undefined
  }
}

/** 一個 $ref 的鏈繞不繞圈（A → B → A，中間沒有任何結構）。 */
function refLoops(root: SchemaRoot, start: FieldNode): boolean {
  const seen = new Set<FieldNode>()
  let cur: FieldNode | undefined = start
  while (cur && cur.$ref !== undefined && !cur.$ref.startsWith('cpp:')) {
    if (seen.has(cur)) return true
    seen.add(cur)
    cur = defOf(root, cur.$ref)
  }
  return false
}

/** 物件的一個欄位在欄位表裡的位置：`properties.<鍵>` 結尾。 */
const PROPERTY_PATH = /(^|\.)properties\.[^.[\]]+$/

/** 一個物件那一格的每一個欄位的 requiredWhen、onlyWhen：條件不是空的、看的是同一個物件裡別的欄位、寫的值那一格收得下；條件必填的不再列在 required。 */
function whenProblems(table: FieldTable, n: FieldNode, path: string): EntryProblem[] {
  const out: EntryProblem[] = []
  const props = n.properties ?? {}
  for (const [key, p] of Object.entries(props)) {
    const meta = resolveNode(table, p).meta
    const at = childPath(childPath(childPath(path, 'properties'), key), 'x-cpp')
    if (meta.editorRequired === true && !n.required?.includes(key)) out.push({ path: at, msg: `editorRequired 要配 required：${key} 要列在同一格的 required（表單標必填、validate 不擋沒寫的）。` })
    for (const which of ['requiredWhen', 'onlyWhen'] as const) {
      const when = meta[which]
      if (when === undefined) continue
      if (which === 'requiredWhen' && n.required?.includes(key)) out.push({ path: at, msg: `${key} 已經列在 required（一律必填），不用再寫 requiredWhen。` })
      for (const cond of whenList(when)) {
        if (Object.keys(cond).length === 0) out.push({ path: at, msg: `${which} 的條件是空的（至少寫一個欄位）。` })
        for (const [k, test] of Object.entries(cond)) {
          if (k === key) out.push({ path: at, msg: `${which} 不能拿這一欄自己當條件。` })
          else if (!(k in props)) out.push({ path: at, msg: `${which} 看的 ${k} 不是同一個物件裡的欄位（只能看同一格 properties 裡的別的欄位）。` })
          else if (Array.isArray(test)) {
            for (const v of test) for (const pr of checkNode(table, props[k]!, v)) out.push({ path: at, msg: `${which} 寫 ${k} 是 ${show(v)}，可是那一欄不收這個值：${pr.msg}` })
          }
        }
      }
    }
  }
  return out
}

/** 分組的條件看的是同一個物件裡的欄位、寫的值那一格收得下。 */
function groupWhenProblems(table: FieldTable, props: Record<string, FieldNode>, when: FieldWhen, path: string): EntryProblem[] {
  const out: EntryProblem[] = []
  for (const cond of whenList(when)) {
    if (Object.keys(cond).length === 0) out.push({ path, msg: 'when 的條件是空的（至少寫一個欄位）。' })
    for (const [k, test] of Object.entries(cond)) {
      if (!(k in props)) out.push({ path, msg: `when 看的 ${k} 不是同一個物件裡的欄位。` })
      else if (Array.isArray(test)) for (const v of test) for (const pr of checkNode(table, props[k]!, v)) out.push({ path, msg: `when 寫 ${k} 是 ${show(v)}，可是那一欄不收這個值：${pr.msg}` })
    }
  }
  return out
}

/** layout：每一個欄位剛好出現一次、沒有不存在的欄位、必填的在常用（編號一類自動產生的除外）。 */
function layoutProblems(table: FieldTable, n: Pick<FieldNode, 'properties' | 'required'>, layout: FieldLayout, path: string): EntryProblem[] {
  if (!n.properties) return [{ path, msg: 'layout 只寫在有 properties 的那一格。' }]
  const props = n.properties
  const out: EntryProblem[] = []
  const seen = new Set<string>()
  for (const key of [...layout.common, ...layout.more.flatMap((g) => g.keys)]) {
    if (!(key in props)) out.push({ path, msg: `layout 寫的 ${key} 不是這一格的欄位。` })
    else if (seen.has(key)) out.push({ path, msg: `layout 的 ${key} 寫了兩次。` })
    seen.add(key)
  }
  const missing = Object.keys(props).filter((key) => !seen.has(key))
  if (missing.length > 0) out.push({ path, msg: `layout 漏了：${missing.join('、')}（不是常用就要在某一組裡）。` })
  const buried = (n.required ?? []).filter((key) => seen.has(key) && !layout.common.includes(key) && !AUTO_KEYS.includes(key) && !layout.more.some((g) => g.when !== undefined && g.keys.includes(key)))
  if (buried.length > 0) out.push({ path, msg: `必填的要在常用：${buried.join('、')}。` })
  for (const g of layout.more) if (g.when !== undefined) out.push(...groupWhenProblems(table, props, g.when, childPath(path, g.label)))
  return out
}

/** 一格自己的語意問題（不含它底下的格；eachNode 會再走到）。 */
function nodeProblems(table: FieldTable, n: FieldNode, path: string, used: Set<string>): EntryProblem[] {
  const out: EntryProblem[] = []
  const at = (k?: string): string => (k === undefined ? path : childPath(path, k))
  const meta = n['x-cpp'] ?? {}
  if (n.$ref !== undefined) {
    if (!n.$ref.startsWith('cpp:')) {
      const name = /^#\/\$defs\/(.+)$/.exec(n.$ref)?.[1]
      if (name !== undefined) used.add(name)
      if (!defOf(table, n.$ref)) out.push({ path: at('$ref'), msg: `${n.$ref} 找不到（$defs 裡沒有這一格）。` })
      else if (refLoops(table, n)) out.push({ path: at('$ref'), msg: `${n.$ref} 繞了一圈又指回自己。` })
    }
    const dialects = (DIALECTS as Record<string, readonly string[]>)[n.$ref]
    if (dialects && !(meta.dialect !== undefined && dialects.includes(meta.dialect))) {
      out.push({ path: at('x-cpp'), msg: `用 ${n.$ref} 要寫 x-cpp.dialect（${dialects.join('、')} 其中一個）。` })
    }
  }
  if (meta.dialect !== undefined && !(n.$ref === 'cpp:effects' || n.$ref === 'cpp:requires')) {
    out.push({ path: at('x-cpp'), msg: 'x-cpp.dialect 只給 $ref: cpp:effects 或 cpp:requires 的欄位寫。' })
  }
  if (n.required !== undefined) {
    const seen = new Set<string>()
    for (const r of n.required) {
      if (seen.has(r)) out.push({ path: at('required'), msg: `required 的 ${r} 寫了兩次。` })
      seen.add(r)
      if (!(n.properties && r in n.properties)) out.push({ path: at('required'), msg: `required 的 ${r} 不在 properties 裡。` })
    }
  }
  if ((meta.requiredWhen !== undefined || meta.onlyWhen !== undefined) && !PROPERTY_PATH.test(path)) {
    out.push({ path: at('x-cpp'), msg: 'requiredWhen、onlyWhen 只寫在物件的欄位上（properties 底下那一格；不寫在 $defs、items、oneOf 的分支）。' })
  }
  if (meta.editorRequired !== undefined && !PROPERTY_PATH.test(path)) {
    out.push({ path: at('x-cpp'), msg: 'editorRequired 只寫在物件的欄位上（properties 底下那一格；不寫在 $defs、items、oneOf 的分支）。' })
  }
  out.push(...whenProblems(table, n, path))
  if (meta.layout !== undefined) out.push(...layoutProblems(table, n, meta.layout, childPath(at('x-cpp'), 'layout')))
  if (meta.keys !== undefined && !(typesOf(n).includes('object') && isRecord(n.additionalProperties))) out.push({ path: at('x-cpp'), msg: 'keys 只寫在「名字對到一個值」的物件（additionalProperties 是一格）。' })
  if (meta.check === 'tuple' && !typesOf(n).includes('array')) out.push({ path: at('x-cpp'), msg: 'check: tuple 要配 type: array。' })
  if (meta.check === 'object' && !['skill', 'attr', 'dc'].every((key) => n.properties?.[key] !== undefined)) out.push({ path: at('x-cpp'), msg: 'check: object 要有 skill、attr、dc 三個欄位。' })
  if (meta.extra !== undefined && meta.ref === undefined && n.enum !== undefined) out.push({ path: at('x-cpp'), msg: 'enum 的名字寫 labels，不寫 extra。' })
  if (meta.extra !== undefined && !typesOf(n).includes('string') && !typesOf(n).includes('array') && n.oneOf === undefined) out.push({ path: at('x-cpp'), msg: 'extra 要配寫字的格子（不在清單裡也可以寫的值與名字）。' })
  if (meta.cond !== undefined && !COND_FORMS.includes(meta.cond)) out.push({ path: at('x-cpp'), msg: `cond 要是 ${COND_FORMS.join('、')} 其中一個。` })
  if (meta.cond !== undefined && n.$ref === 'cpp:requires') out.push({ path: at('x-cpp'), msg: '用 cpp:requires 的照 dialect，不寫 cond。' })
  if (meta.late !== undefined && meta.lenient === undefined) out.push({ path: at('x-cpp'), msg: 'late 要配 lenient（validate 沒擋、載入之後才查的欄位）。' })
  const pairs: Array<[keyof FieldNode, keyof FieldNode]> = [['minimum', 'maximum'], ['minLength', 'maxLength'], ['minItems', 'maxItems']]
  for (const [lo, hi] of pairs) {
    const a = n[lo], b = n[hi]
    if (typeof a === 'number' && typeof b === 'number' && a > b) out.push({ path: at(lo), msg: `${lo}（${a}）比 ${hi}（${b}）大。` })
  }
  // 嚴格的上下限：和另一邊（含不嚴格的）湊不出任何一個值就是寫錯
  const lower = [n.minimum, n.exclusiveMinimum].filter((x): x is number => typeof x === 'number')
  const upper = [n.maximum, n.exclusiveMaximum].filter((x): x is number => typeof x === 'number')
  if ((n.exclusiveMinimum !== undefined || n.exclusiveMaximum !== undefined) && lower.length > 0 && upper.length > 0 && Math.max(...lower) >= Math.min(...upper)) {
    out.push({ path: at(n.exclusiveMinimum !== undefined ? 'exclusiveMinimum' : 'exclusiveMaximum'), msg: '上下限湊不出任何一個值（嚴格的那一邊不含等號）。' })
  }
  if (n.exclusiveMinimum !== undefined && n.minimum !== undefined) out.push({ path: at('exclusiveMinimum'), msg: 'minimum 與 exclusiveMinimum 只寫一個。' })
  if (n.exclusiveMaximum !== undefined && n.maximum !== undefined) out.push({ path: at('exclusiveMaximum'), msg: 'maximum 與 exclusiveMaximum 只寫一個。' })
  if (n.pattern !== undefined && !regexOk(n.pattern)) out.push({ path: at('pattern'), msg: `pattern 寫壞了，編不過：${n.pattern}` })
  const types = typesOf(n)
  const fitsType = (v: unknown): boolean => types.length === 0 || types.some((t) => typeOk(t, v))
  if (n.enum !== undefined) {
    const seen = new Set<string>()
    for (const v of n.enum) {
      const key = `${typeof v}:${String(v)}`
      if (seen.has(key)) out.push({ path: at('enum'), msg: `enum 的 ${show(v)} 寫了兩次。` })
      seen.add(key)
      if (!fitsType(v)) out.push({ path: at('enum'), msg: `enum 的 ${show(v)} 和 type 對不上。` })
    }
  }
  if (n.const !== undefined && !fitsType(n.const)) out.push({ path: at('const'), msg: `const 的 ${show(n.const)} 和 type 對不上。` })
  if (meta.labels !== undefined) {
    const values = resolveNode(table, n).node
    const list: Primitive[] = values.enum ?? (values.const !== undefined ? [values.const] : [])
    if (list.length === 0) out.push({ path: at('x-cpp'), msg: 'x-cpp.labels 要配 enum（替每一個值取中文名）。' })
    else for (const key of Object.keys(meta.labels)) if (!list.some((v) => String(v) === key)) out.push({ path: at('x-cpp'), msg: `x-cpp.labels 的 ${key} 不在 enum 裡。` })
  }
  const wp = widgetProblem(table, n, meta)
  if (wp) out.push({ path: at('x-cpp'), msg: wp })
  if (n.default !== undefined) for (const p of checkNode(table, n, n.default)) out.push({ path: at('default'), msg: `default 不合格：${p.path ? `${p.path}：` : ''}${p.msg}` })
  ;(n.examples ?? []).forEach((ex, i) => {
    for (const p of checkNode(table, n, ex)) out.push({ path: at(`examples[${i}]`), msg: `例子不合格：${p.path ? `${p.path}：` : ''}${p.msg}` })
  })
  return out
}

/** 例子裡的位置：`examples[2].layer.foe`。 */
const exampleAt = (i: number, at: string): string => (at ? `examples[${i}].${at}` : `examples[${i}]`)

/**
 * 例子有沒有寫到每一個欄位（M7-schema-fix：第二筆起的「完整的例子」合起來算；examples 預設是欄位表自己的）：
 * - 走過的每一個物件，它那一格的每一個 properties 都要在第二筆起至少出現一次（同一格出現在好幾個地方、好幾筆裡的合起來算）；
 * - 陣列那一格至少有一次寫了一筆、additionalProperties 是一格的物件至少有一次寫了自己取名的鍵（不然那一格走不到）；
 * - 條件必填（requiredWhen）的欄位：至少有一筆（含第一筆）在條件成立時寫了它；只在條件成立時寫（onlyWhen）的欄位：至少有一筆條件不成立
 *   （一致性測試的 (d)、(h) 才驗得到 validate 有沒有擋）。
 * oneOf 只算挑中的那一個分支；共用的 cpp:* 不往下看。問題的路徑是第一次出現的地方（`examples[1].traits[0]`）。
 */
export function coverageProblems(table: FieldTable, examples: readonly unknown[] = table.examples): EntryProblem[] {
  const objects = new Map<FieldNode, { at?: string; keys: Set<string>; hit: Set<string>; miss: Set<string> }>()
  const fills: Array<{ node: FieldNode; what: 'items' | 'keys'; at: string; filled: boolean }> = []
  const fill = (node: FieldNode, what: 'items' | 'keys', at: string, filled: boolean): void => {
    const rec = fills.find((f) => f.node === node && f.what === what)
    if (rec) rec.filled ||= filled
    else fills.push({ node, what, at, filled })
  }
  examples.forEach((ex, i) => {
    const full = i >= 1
    walkEntry(table, table, ex, (s) => {
      const n = s.node
      const at = exampleAt(i, pathText(s.at))
      if (n.properties && isRecord(s.value)) {
        const value = s.value
        let rec = objects.get(n)
        if (!rec) objects.set(n, (rec = { keys: new Set(), hit: new Set(), miss: new Set() }))
        if (full) rec.at ??= at
        for (const [k, p] of Object.entries(n.properties)) {
          const meta = resolveNode(table, p).meta
          if (full && value[k] !== undefined) rec.keys.add(k)
          if (meta.requiredWhen !== undefined && value[k] !== undefined && whenHolds(meta.requiredWhen, value)) rec.hit.add(k)
          if (meta.onlyWhen !== undefined && !whenHolds(meta.onlyWhen, value)) rec.miss.add(k)
        }
      }
      if (!full) return
      if (Array.isArray(s.value) && n.items) fill(n, 'items', at, s.value.length > 0)
      if (isRecord(s.value) && isRecord(n.additionalProperties)) fill(n, 'keys', at, Object.keys(s.value).some((k) => !(n.properties && k in n.properties)))
    })
  })
  const out: EntryProblem[] = []
  for (const f of fills) {
    if (f.filled) continue
    out.push({ path: f.at, msg: f.what === 'items' ? '完整的例子要至少寫一筆（不然看不到每一筆長什麼樣）。' : '完整的例子要至少寫一個自己取名的鍵（additionalProperties 的那一格）。' })
  }
  for (const [n, rec] of objects) {
    // 只在第一筆（最小的）走到的格（例：完整的例子挑了 oneOf 的另一支）不強迫寫到
    if (rec.at === undefined) continue
    const missing = Object.keys(n.properties!).filter((k) => !rec.keys.has(k))
    if (missing.length > 0) out.push({ path: rec.at, msg: `完整的例子（第二筆起合起來）沒有寫到：${missing.join('、')}。` })
    for (const [k, p] of Object.entries(n.properties!)) {
      const meta = resolveNode(table, p).meta
      if (meta.requiredWhen !== undefined && !missing.includes(k) && !rec.hit.has(k)) {
        out.push({ path: rec.at, msg: `${k} 是條件必填（requiredWhen）：例子裡要有一筆在條件成立時寫了它（一致性測試才驗得到拿掉它 validate 有沒有擋）。` })
      }
      if (meta.onlyWhen !== undefined && !rec.miss.has(k)) {
        out.push({ path: rec.at, msg: `${k} 只在條件成立時寫（onlyWhen）：例子裡要有一筆條件不成立（一致性測試才驗得到多寫它 validate 有沒有擋）。` })
      }
    }
  }
  return out
}

/**
 * 欄位表本身的問題；空的就是合格。name 是檔名（不含 .json）：有給就要和 kind 一樣。
 * 路徑是欄位表裡的位置（例：`properties.traits.items.properties.kind.enum`、`examples[1].cargo`）。
 */
export function fieldTableProblems(table: unknown, name?: string): EntryProblem[] {
  if (!isRecord(table)) return [{ path: '', msg: '欄位表要是一個物件。' }]
  const out: EntryProblem[] = []
  if (name !== undefined && table.kind !== name) out.push({ path: 'kind', msg: `kind 要和檔名一樣（檔名 ${name}，kind 寫 ${show(table.kind)}）。` })
  out.push(...checkNode(FIELD_TABLE_META, FIELD_TABLE_META, table, '', { unknownKey }))
  if (out.length > 0) return out
  const t = table as unknown as FieldTable

  // 最外層
  const id = t.properties.id
  if (!id) out.push({ path: 'properties', msg: '要有 id 欄位（每一筆內容都有 id）。' })
  else if (!typesOf(resolveNode(t, id).node).includes('string')) out.push({ path: 'properties.id', msg: 'id 要是 type: string。' })
  if (!t.required.includes('id')) out.push({ path: 'required', msg: 'required 要有 id。' })
  const title = t['x-cpp'].title
  if (title !== undefined && !(title in t.properties)) out.push({ path: 'x-cpp.title', msg: `title 寫的 ${title} 不是這一種的欄位。` })

  if (t['x-cpp'].layout !== undefined) out.push(...layoutProblems(t, t, t['x-cpp'].layout, 'x-cpp.layout'))

  // 每一格
  const used = new Set<string>()
  const { examples: _examples, 'x-cpp': _kindMeta, ...rootNode } = t
  out.push(...nodeProblems(t, rootNode as FieldNode, '', used))
  eachNode(t, (n, path) => out.push(...nodeProblems(t, n, path, used)))
  for (const k of Object.keys(t.$defs ?? {})) if (!used.has(k)) out.push({ path: childPath('$defs', k), msg: `$defs 的 ${k} 沒有人用。` })

  // 最外層的 examples
  const prefix = t['x-cpp'].prefix
  t.examples.forEach((ex, i) => {
    const at = `examples[${i}]`
    for (const p of checkEntry(t, ex)) out.push({ path: p.path ? `${at}.${p.path}` : at, msg: p.msg })
    if (prefix !== undefined && typeof ex.id === 'string' && !ex.id.startsWith(prefix)) out.push({ path: `${at}.id`, msg: `id 要以 ${prefix} 開頭（拿到 ${ex.id}）。` })
  })
  const minimal = t.examples[0]!
  const condRequired = (k: string): boolean => {
    const p = t.properties[k]
    const when = p ? resolveNode(t, p).meta.requiredWhen : undefined
    return when !== undefined && whenHolds(when, minimal)
  }
  const extra = Object.keys(minimal).filter((k) => minimal[k] !== undefined && !t.required.includes(k) && !condRequired(k))
  if (extra.length > 0) out.push({ path: 'examples[0]', msg: `第一筆是最小的例子，只寫必填的欄位（含條件成立的條件必填；多寫了 ${extra.join('、')}）。` })
  out.push(...coverageProblems(t))
  return out
}

// ---------------------------------------------------------------------------------------------------------------------
// 參數表（M7-engine-followups 第 5 項）：一種效果或條件的參數，格式是欄位表的「一格物件」加上 of、kind、label、help。

/** 參數表的 meta-schema：最外層的鍵另外定，每一格（properties、$defs 底下）沿用欄位表的 meta-schema 的 node。 */
export const PARAM_TABLE_META: FieldNode & SchemaRoot = {
  type: 'object',
  $defs: FIELD_TABLE_META.$defs,
  properties: {
    of: { enum: [...PARAM_OF], 'x-cpp': { label: '哪一種登錄表（effect 事件的效果、battle 戰鬥的效果、condition 條件、outcome 事件結果的指示）' } },
    kind: { type: 'string', pattern: '^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)*$', 'x-cpp': { label: '種類（效果與條件的 kind、戰鬥效果的 op）' } },
    label: { type: 'string', minLength: 1 },
    help: { type: 'string' },
    common: { type: 'integer', minimum: 1 },
    layout: { $ref: '#/$defs/layout' },
    description: { type: 'string' },
    type: { const: 'object' },
    properties: { type: 'object', additionalProperties: { $ref: '#/$defs/node' } },
    required: { $ref: '#/$defs/names' },
    additionalProperties: { $ref: '#/$defs/additional' },
    $defs: { type: 'object', additionalProperties: { $ref: '#/$defs/node' } },
    examples: { type: 'array', items: { type: 'object' } },
  },
  required: ['of', 'kind', 'type', 'properties', 'required'],
  additionalProperties: false,
}

/**
 * 參數表本身的問題；空的就是合格。name 是檔名（不含 .json）：有給就要和 kind 一樣。
 * 檢查：最外層的鍵（PARAM_TABLE_META）、每一格和欄位表同一套語意檢查（$ref、required、enum、widget、dialect、條件……）、$defs 都有人用、
 * properties 不寫分辨的鍵（效果與條件的 kind、戰鬥效果的 op：那是種類本身，子編輯器自己加）、examples 每一筆（寫成完整的一筆，含 kind 或 op）照參數表合格而且 kind 或 op 是這一種。
 * 例子通不通過 validate、種類有沒有人註冊，要看 kernel：在資料的一致性測試查。
 */
export function paramTableProblems(table: unknown, name?: string): EntryProblem[] {
  if (!isRecord(table)) return [{ path: '', msg: '參數表要是一個物件。' }]
  const out: EntryProblem[] = []
  if (name !== undefined && table.kind !== name) out.push({ path: 'kind', msg: `kind 要和檔名一樣（檔名 ${name}，kind 寫 ${show(table.kind)}）。` })
  out.push(...checkNode(PARAM_TABLE_META, PARAM_TABLE_META, table, '', { unknownKey }))
  if (out.length > 0) return out
  const t = table as unknown as ParamTable
  const disc = PARAM_DISCRIMINATOR[t.of]
  if (disc in t.properties) out.push({ path: `properties.${disc}`, msg: `不寫 ${disc}：那是種類本身（${t.kind}），子編輯器自己加。` })
  const asTable = t as unknown as FieldTable
  const used = new Set<string>()
  const { examples: _ex, of: _of, kind: _kind, label: _label, help: _help, layout, ...rootNode } = t
  if (layout !== undefined) out.push(...layoutProblems(asTable, t, layout, 'layout'))
  out.push(...nodeProblems(asTable, rootNode as FieldNode, '', used))
  eachNode(asTable, (n, path) => out.push(...nodeProblems(asTable, n, path, used)))
  for (const k of Object.keys(t.$defs ?? {})) if (!used.has(k)) out.push({ path: childPath('$defs', k), msg: `$defs 的 ${k} 沒有人用。` })
  ;(t.examples ?? []).forEach((ex, i) => {
    const at = `examples[${i}]`
    if (ex[disc] !== t.kind) out.push({ path: `${at}.${disc}`, msg: `例子要寫成完整的一筆：${disc} 是 ${t.kind}（拿到 ${show(ex[disc])}）。` })
    const { [disc]: _d, ...params } = ex
    for (const p of checkEntry(asTable, params)) out.push({ path: p.path ? `${at}.${p.path}` : at, msg: p.msg })
  })
  return out
}
