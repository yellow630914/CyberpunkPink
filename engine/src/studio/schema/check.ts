// studio：照欄位表驗一筆（checkEntry），與通用的「照一格驗一個值」（checkNode）。
// 只認 JSON Schema 子集的驗證關鍵字（types.ts 的 SCHEMA_KEYWORDS）；description、default、examples、x-cpp、kind、$defs 這些是說明，不驗。
// 語意照 JSON Schema 2020-12：$ref 與同一格的其他關鍵字一起算；properties 沒列的鍵，additionalProperties 沒寫就收。
// 共用的 cpp:effects、cpp:requires、cpp:text 只查寫法（結構），種類查不查得到要看 kernel，是 validate 與世界編輯器整包檢查的事。
// 欄位的 x-cpp.requiredWhen、onlyWhen（M7-schema-fix）也在這裡查：照同一個物件裡別的欄位的值，這一欄要寫、或不能寫。
// x-cpp.editorRequired（M7-names）的欄位沒寫不算錯（validate 不擋），有給 CheckOptions.soft 就放進去（世界編輯器報成提醒）。
// 純函式：不改傳進來的東西，不讀 kernel。

import { isRecord } from '../../core'
import type { EntryProblem, FieldCond, FieldMeta, FieldNode, FieldWhen, JsonType, Primitive } from './types'

/** 根：$ref 的 #/$defs/<名> 到這裡找。欄位表本身就是根。 */
export interface SchemaRoot {
  $defs?: Record<string, FieldNode>
}

export interface CheckOptions {
  /** 物件多了沒列的鍵（additionalProperties: false）時的說法；at 是那一個鍵的位置，allowed 是這裡收的鍵 */
  unknownKey?: (at: string, key: string, allowed: string[]) => string
  /**
   * 沒寫的 x-cpp.editorRequired 欄位（只在編輯器要求必填，validate 不擋；M7-names）放這裡，不算進回傳的問題。沒給就不報。
   * oneOf 的分支只收挑中的那一支的。
   */
  soft?: EntryProblem[]
}

const TYPE_WORDS: Record<JsonType, string> = { string: '文字', number: '數字', integer: '整數', boolean: 'true 或 false', object: '一個物件', array: '一串（陣列）', null: ' null' }

export const childPath = (path: string, key: string | number): string => (typeof key === 'number' ? `${path}[${key}]` : path ? `${path}.${key}` : key)

/** 值符不符合一個型別。integer 要是整數；number 要是有限的數字。 */
export function typeOk(t: JsonType, v: unknown): boolean {
  switch (t) {
    case 'string': return typeof v === 'string'
    case 'number': return typeof v === 'number' && Number.isFinite(v)
    case 'integer': return typeof v === 'number' && Number.isSafeInteger(v)
    case 'boolean': return typeof v === 'boolean'
    case 'object': return isRecord(v)
    case 'array': return Array.isArray(v)
    case 'null': return v === null
  }
}

export const typesOf = (node: FieldNode): JsonType[] => (node.type === undefined ? [] : Array.isArray(node.type) ? node.type : [node.type])

/** 型別裡拿掉 null（表單用：`["integer", "null"]` 畫成數字、可以清成 null）。 */
export const valueTypesOf = (node: FieldNode): JsonType[] => typesOf(node).filter((t) => t !== 'null')

/** 一個值寫成給人看的樣子。 */
export function show(v: unknown): string {
  if (typeof v === 'string') return v
  try {
    return JSON.stringify(v) ?? String(v)
  } catch {
    return String(v)
  }
}

/** 照 x-cpp.labels 寫 enum 的值：「機車（motorcycle）」。 */
export function valueWords(v: Primitive, meta?: FieldMeta): string {
  const name = meta?.labels?.[String(v)]
  return name ? `${name}（${show(v)}）` : show(v)
}

/** #/$defs/<名> 指到的那一格；不是這種寫法或找不到回 undefined。 */
export function defOf(root: SchemaRoot, ref: string): FieldNode | undefined {
  const m = /^#\/\$defs\/([A-Za-z][A-Za-z0-9_]*)$/.exec(ref)
  return m ? root.$defs?.[m[1]!] : undefined
}

/** 沿著 #/$defs 的 $ref 走到底（最多 16 層）：回傳最後那一格，以及一路上看到的 x-cpp（近的蓋遠的）。共用的 cpp:* 不走。 */
export function resolveNode(root: SchemaRoot, node: FieldNode): { node: FieldNode; meta: FieldMeta } {
  let cur = node
  let meta: FieldMeta = { ...(node['x-cpp'] ?? {}) }
  for (let i = 0; i < 16 && cur.$ref !== undefined && !cur.$ref.startsWith('cpp:'); i++) {
    const next = defOf(root, cur.$ref)
    if (!next) break
    meta = { ...(next['x-cpp'] ?? {}), ...meta }
    cur = next
  }
  return { node: cur, meta }
}

/** 一格給人看的名字：x-cpp.label、description 的第一句，或型別。 */
export function nodeName(root: SchemaRoot, node: FieldNode): string {
  const { node: n, meta } = resolveNode(root, node)
  if (meta.label) return meta.label
  if (n.description) return n.description.split(/[。；]/)[0]!
  if (n.const !== undefined) return show(n.const)
  const t = typesOf(n)
  return t.length > 0 ? t.map((x) => TYPE_WORDS[x]).join('或') : '任何值'
}

interface Ctx {
  root: SchemaRoot
  out: EntryProblem[]
  opts: CheckOptions
  depth: number
}

/** 照一格驗一個值。root 給 $ref 找 $defs；path 是這個值的位置（訊息的 path 從它接下去）。 */
export function checkNode(root: SchemaRoot, node: FieldNode, value: unknown, path = '', opts: CheckOptions = {}): EntryProblem[] {
  const c: Ctx = { root, out: [], opts, depth: 0 }
  check(c, node, value, path)
  return c.out
}

/**
 * 照欄位表驗一筆內容。回傳每一個問題（空的就是合格）；路徑寫成 `traits[1].license_lock`，訊息是給玩家看的句子。
 * 沒寫的 editorRequired 欄位不算問題（遊戲照樣收）；要它們就給 opts.soft。
 */
export function checkEntry(table: SchemaRoot & FieldNode, entry: unknown, opts: CheckOptions = {}): EntryProblem[] {
  return checkNode(table, table, entry, '', opts)
}

const push = (c: Ctx, path: string, msg: string): void => void c.out.push({ path, msg })

function check(c: Ctx, node: FieldNode, value: unknown, path: string): void {
  if (c.depth > 64) return push(c, path, '巢狀太深（欄位表可能自己引用自己）。')
  c.depth++
  try {
    if (node.$ref !== undefined) checkRef(c, node, value, path)
    const types = typesOf(node)
    if (types.length > 0 && !types.some((t) => typeOk(t, value))) {
      push(c, path, `要是${types.map((t) => TYPE_WORDS[t]).join('或')}（拿到 ${show(value)}）。`)
      return
    }
    const meta = node['x-cpp']
    if (node.const !== undefined && value !== node.const) push(c, path, `只能是 ${valueWords(node.const, meta)}（拿到 ${show(value)}）。`)
    if (node.enum !== undefined && !node.enum.some((v) => v === value)) {
      push(c, path, `要是 ${node.enum.map((v) => valueWords(v, meta)).join('、')} 其中一個（拿到 ${show(value)}）。`)
    }
    if (typeof value === 'number') {
      const lo = node.minimum, hi = node.maximum
      if ((lo !== undefined && value < lo) || (hi !== undefined && value > hi)) {
        push(c, path, lo !== undefined && hi !== undefined ? `要在 ${lo}～${hi} 之間（拿到 ${value}）。` : lo !== undefined ? `至少要是 ${lo}（拿到 ${value}）。` : `最多是 ${hi}（拿到 ${value}）。`)
      }
      if (node.exclusiveMinimum !== undefined && !(value > node.exclusiveMinimum)) push(c, path, `要大於 ${node.exclusiveMinimum}（拿到 ${value}）。`)
      if (node.exclusiveMaximum !== undefined && !(value < node.exclusiveMaximum)) push(c, path, `要小於 ${node.exclusiveMaximum}（拿到 ${value}）。`)
    }
    if (typeof value === 'string') {
      const len = [...value].length
      if (node.minLength !== undefined && len < node.minLength) push(c, path, node.minLength === 1 ? '不能是空的。' : `至少要 ${node.minLength} 個字（現在 ${len} 個）。`)
      if (node.maxLength !== undefined && len > node.maxLength) push(c, path, `最多 ${node.maxLength} 個字（現在 ${len} 個）。`)
      if (node.pattern !== undefined && !safeTest(node.pattern, value)) {
        push(c, path, `寫法不對${node.description ? `：${node.description}` : meta?.help ? `：${meta.help}` : `（要符合 ${node.pattern}）`}（拿到 ${value}）。`)
      }
    }
    if (Array.isArray(value)) {
      if (node.minItems !== undefined && value.length < node.minItems) push(c, path, `至少要有 ${node.minItems} 筆（現在 ${value.length} 筆）。`)
      if (node.maxItems !== undefined && value.length > node.maxItems) push(c, path, `最多 ${node.maxItems} 筆（現在 ${value.length} 筆）。`)
      if (node.items) value.forEach((v, i) => check(c, node.items!, v, childPath(path, i)))
    }
    if (isRecord(value)) checkObject(c, node, value, path)
    if (node.oneOf !== undefined) checkOneOf(c, node.oneOf, value, path)
  } finally {
    c.depth--
  }
}

/** requiredWhen、onlyWhen 寫成條件的陣列（一個條件也包成陣列；其中一個成立就算）。 */
export const whenList = (when: FieldWhen): FieldCond[] => (Array.isArray(when) ? when : [when])

/** 條件成不成立：obj 是同一個物件（欄位的兄弟們）。每一個條件的每一項都成立才算那一個條件成立；陣列裡有一個成立就算。 */
export function whenHolds(when: FieldWhen, obj: Record<string, unknown>): boolean {
  return whenList(when).some((cond) =>
    Object.entries(cond).every(([key, test]) => {
      const v = obj[key]
      if (test === 'absent') return v === undefined
      if (test === 'present') return v !== undefined
      return v !== undefined && test.some((x) => x === v)
    }),
  )
}

/** 條件寫成給人看的句子：「「壓力條」是 沉溺（sink）」、「沒寫「模式」、沒寫「公式型時薪」」；或的用「，或」接。node 是那個物件那一格（找兄弟的中文名）。 */
export function whenText(root: SchemaRoot, node: FieldNode, when: FieldWhen): string {
  const props = node.properties ?? {}
  // 「這幾格寫了任何一格」（人物的身分類）：格子多的時候只舉前三格
  const list = whenList(when)
  const single = list.map((cond) => Object.entries(cond)).filter((e) => e.length === 1 && e[0]![1] === 'present').map((e) => e[0]![0])
  if (list.length > 4 && single.length === list.length) {
    const names = single.slice(0, 3).map((key) => `「${(props[key] ? resolveNode(root, props[key]).meta.label : undefined) ?? key}」`)
    return `寫了${names.join('')}等 ${single.length} 格的任何一格`
  }
  return list
    .map((cond) =>
      Object.entries(cond)
        .map(([key, test]) => {
          const meta = props[key] ? resolveNode(root, props[key]).meta : undefined
          const name = `「${meta?.label ?? key}」`
          if (test === 'absent') return `沒寫${name}`
          if (test === 'present') return `寫了${name}`
          return `${name}是 ${test.map((v) => valueWords(v, meta)).join('或')}`
        })
        .join('、'),
    )
    .join('，或')
}

function checkObject(c: Ctx, node: FieldNode, value: Record<string, unknown>, path: string): void {
  const props = node.properties ?? {}
  for (const key of node.required ?? []) {
    if (value[key] === undefined) {
      const meta = props[key] ? resolveNode(c.root, props[key]).meta : undefined
      const label = meta?.label
      // 只在編輯器要求必填：validate 不擋，不算錯；有給 soft 就報成提醒
      if (meta?.editorRequired === true) c.opts.soft?.push({ path: childPath(path, key), msg: `${label ? `「${label}」` : '這一格'}沒有填（編輯器要求填；遊戲照樣收）。` })
      else push(c, childPath(path, key), label ? `要填「${label}」。` : '這一格是必填的。')
    }
  }
  for (const [key, p] of Object.entries(props)) {
    const meta = resolveNode(c.root, p).meta
    if (meta.requiredWhen !== undefined && value[key] === undefined && whenHolds(meta.requiredWhen, value)) {
      push(c, childPath(path, key), `${whenText(c.root, node, meta.requiredWhen)}時，${meta.label ? `要填「${meta.label}」` : '這一格是必填的'}。`)
    }
    if (meta.onlyWhen !== undefined && value[key] !== undefined && !whenHolds(meta.onlyWhen, value)) {
      push(c, childPath(path, key), `只有${whenText(c.root, node, meta.onlyWhen)}時才寫這一格（現在不是，拿掉它）。`)
    }
  }
  for (const [key, v] of Object.entries(value)) {
    if (v === undefined) continue
    const p = props[key]
    if (p) check(c, p, v, childPath(path, key))
    else if (node.additionalProperties === false) {
      const allowed = Object.keys(props)
      push(c, childPath(path, key), c.opts.unknownKey?.(childPath(path, key), key, allowed) ?? (allowed.length > 0 ? `不收這一格（這裡只收 ${allowed.join('、')}）。` : '這裡不收任何欄位。'))
    } else if (isRecord(node.additionalProperties)) check(c, node.additionalProperties, v, childPath(path, key))
  }
}

/** 值大致像不像這一種寫法（型別、const、enum、物件裡寫死 const 的鍵都對得上）：oneOf 一種都不合時，挑一種來說明。 */
function fits(root: SchemaRoot, node: FieldNode, value: unknown): boolean {
  const { node: n } = resolveNode(root, node)
  const types = typesOf(n)
  if (types.length > 0 && !types.some((t) => typeOk(t, value))) return false
  if (n.const !== undefined && value !== n.const) return false
  if (n.enum !== undefined && !n.enum.some((v) => v === value)) return false
  if (n.$ref === 'cpp:text' && typeof value !== 'string') return false
  if (n.$ref === 'cpp:effects' && !Array.isArray(value)) return false
  if (n.$ref === 'cpp:requires' && !isRecord(value)) return false
  if (n.properties && isRecord(value)) {
    for (const [key, p] of Object.entries(n.properties)) {
      const r = resolveNode(root, p).node
      if (r.const !== undefined && value[key] !== r.const) return false
    }
  }
  return true
}

function checkOneOf(c: Ctx, branches: FieldNode[], value: unknown, path: string): void {
  // 每一支各自收提醒（soft），只把挑中的那一支的交回去
  const softs: EntryProblem[][] = []
  const results = branches.map((b) => {
    const soft: EntryProblem[] = []
    softs.push(soft)
    const sub: Ctx = { root: c.root, out: [], opts: c.opts.soft ? { ...c.opts, soft } : c.opts, depth: c.depth }
    check(sub, b, value, path)
    return sub.out
  })
  const ok = results.map((r, i) => (r.length === 0 ? i : -1)).filter((i) => i >= 0)
  if (ok.length === 1) return void c.opts.soft?.push(...softs[ok[0]!]!)
  const names = branches.map((b) => nodeName(c.root, b))
  if (ok.length > 1) return push(c, path, `同時符合好幾種寫法（${ok.map((i) => names[i]).join('、')}），分不出是哪一種。`)
  const fitting = branches.map((b, i) => (fits(c.root, b, value) ? i : -1)).filter((i) => i >= 0)
  if (fitting.length === 1) {
    c.out.push(...results[fitting[0]!]!)
    c.opts.soft?.push(...softs[fitting[0]!]!)
  } else push(c, path, `要是這幾種寫法的其中一種：${names.join('；')}（拿到 ${show(value)}）。`)
}

function checkRef(c: Ctx, node: FieldNode, value: unknown, path: string): void {
  const ref = node.$ref!
  const dialect = node['x-cpp']?.dialect
  if (ref === 'cpp:text') {
    if (!(typeof value === 'string' && value.trim().length > 0)) push(c, path, '要寫一段文字（不能是空的）。')
    return
  }
  if (ref === 'cpp:effects') {
    if (!Array.isArray(value)) return push(c, path, '要是效果的陣列。')
    value.forEach((e, i) => {
      const at = childPath(path, i)
      if (dialect === 'battle') {
        if (!(isRecord(e) && typeof e.op === 'string' && e.op.trim() !== '')) push(c, at, '要寫成 { "op": "效果", … }。')
      } else if (!((isRecord(e) && typeof e.kind === 'string' && e.kind.trim() !== '') || (Array.isArray(e) && typeof e[0] === 'string' && e[0].trim() !== ''))) {
        push(c, at, '要寫成 ["種類", 參數…] 或 { "kind": "種類", … }。')
      }
    })
    return
  }
  if (ref === 'cpp:requires') {
    if (dialect === 'condition') conditionShape(c, value, path)
    else if (!isRecord(value)) push(c, path, '要是條件的鍵值物件（flags、counters、rep……）。')
    return
  }
  const target = defOf(c.root, ref)
  if (!target) return push(c, path, `欄位表的 ${ref} 找不到。`)
  check(c, target, value, path)
}

/** 核心的條件 { kind, … }：all、any 帶條件的陣列 of，not 帶一個條件 of。只查形狀。 */
function conditionShape(c: Ctx, value: unknown, path: string): void {
  if (!isRecord(value) || typeof value.kind !== 'string' || value.kind.trim() === '') return push(c, path, '要是一個條件 { "kind": "種類", … }。')
  if (value.kind === 'all' || value.kind === 'any') {
    if (!Array.isArray(value.of)) return push(c, childPath(path, 'of'), '要是條件的陣列。')
    value.of.forEach((x, i) => conditionShape(c, x, childPath(childPath(path, 'of'), i)))
  } else if (value.kind === 'not') conditionShape(c, value.of, childPath(path, 'of'))
}

const REGEX_CACHE = new Map<string, RegExp | null>()
/** 照 pattern 測一段字；pattern 本身寫壞了算不符合。 */
export function safeTest(pattern: string, s: string): boolean {
  let re = REGEX_CACHE.get(pattern)
  if (re === undefined) {
    try {
      re = new RegExp(pattern, 'u')
    } catch {
      re = null
    }
    REGEX_CACHE.set(pattern, re)
  }
  return re !== null && re.test(s)
}
