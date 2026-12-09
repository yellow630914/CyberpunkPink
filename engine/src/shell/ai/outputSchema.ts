// L7 外殼：結構化輸出的 schema 規定（0an；PROMPTS 2.13「結構化輸出的 schema」；dev/adr/0086）。
//
// 送給服務商的 output schema（Anthropic 的 output_config.format、OpenAI 的 response_format、Gemini 的 responseJsonSchema）一律照 Anthropic 的限制寫
// （platform.claude.com 的 Structured outputs「JSON Schema limitations」「Schema complexity limits」，2026-12 查）：
// - 每一層 object 都寫 additionalProperties: false，並在 properties 列出每一個鍵（沒列的鍵模型交不出來；鍵不固定的改成照輸入算的 schema，或不送 schema）
// - required 只寫 properties 裡有的鍵；不在 required 的是選填，整份最多 OUTPUT_SCHEMA_MAX_OPTIONAL 個
// - 不支援的關鍵字（數字與字串的範圍 minimum、maximum、multipleOf、minLength、maxLength；陣列的 maxItems、大於 1 的 minItems；oneOf、not……）一律不寫：
//   範圍寫在提示詞（<fields>、<limits>、規則）與 check 裡，超過的由 check 擋或夾
// - anyOf 不和 type、properties 寫在同一層；anyOf 與 type 陣列算「聯集」，整份最多 OUTPUT_SCHEMA_MAX_UNIONS 個；enum、const 只放字串、數字、布林、null
// - 不放隨狀態或內容篩選變的值（enum 的 id、性質、行動的種類）：格式一變服務商要重新編譯、提示詞的快取也讀不到，
//   而且被內容篩選關掉的值不能出現在請求的任何地方（sceneTasks.ts 檔頭）。清單由提示詞給、check 驗
// 這裡用白名單：只認 OUTPUT_SCHEMA_KEYWORDS 列的關鍵字，其餘一律算問題（比 Anthropic 嚴一點：$ref、$defs、allOf、pattern 我們不用，也算問題）。

import { isRecord } from '../../core/util/sanitize'

/** 整份 schema 最多幾個選填的欄位（Anthropic：一次請求所有嚴格 schema 合計 24 個；我們一次請求只送一份）。 */
export const OUTPUT_SCHEMA_MAX_OPTIONAL = 24
/** 整份 schema 最多幾個聯集（anyOf 或 type 陣列；Anthropic：16 個）。 */
export const OUTPUT_SCHEMA_MAX_UNIONS = 16

/** 認得的關鍵字（白名單）。 */
export const OUTPUT_SCHEMA_KEYWORDS: readonly string[] = ['type', 'properties', 'required', 'additionalProperties', 'items', 'enum', 'const', 'anyOf', 'description', 'title', 'default', 'format', 'minItems']
const TYPES: readonly string[] = ['object', 'array', 'string', 'integer', 'number', 'boolean', 'null']
/** Anthropic 支援的字串格式。 */
const FORMATS: readonly string[] = ['date-time', 'time', 'date', 'duration', 'email', 'hostname', 'uri', 'ipv4', 'ipv6', 'uuid']
/** anyOf 不能和這些寫在同一層（標題、說明這類註解可以）。 */
const NOT_WITH_ANY_OF: readonly string[] = ['type', 'properties', 'required', 'additionalProperties', 'items', 'enum', 'const', 'format', 'minItems']

const primitive = (v: unknown): boolean => v === null || typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))

/**
 * 一份 output schema 不合結構化輸出規定的地方（每條一句，開頭是位置：`(root)`、`(root).items[].moves`……）；合格是空陣列。
 * 根要是 object。只看結構，不看 description 的字。
 */
export function outputSchemaProblems(schema: unknown): string[] {
  const problems: string[] = []
  const count = { optional: 0, unions: 0 }
  if (!isRecord(schema)) return ['(root)：要是一個 schema 物件']
  if (schema.type !== 'object') problems.push('(root)：根要是 type: object（只回一個 JSON 物件）')
  walk(schema, '(root)', problems, count)
  if (count.optional > OUTPUT_SCHEMA_MAX_OPTIONAL) problems.push(`(root)：選填的欄位（不在 required 的）共 ${count.optional} 個，超過 ${OUTPUT_SCHEMA_MAX_OPTIONAL} 個`)
  if (count.unions > OUTPUT_SCHEMA_MAX_UNIONS) problems.push(`(root)：聯集（anyOf 或 type 陣列）共 ${count.unions} 個，超過 ${OUTPUT_SCHEMA_MAX_UNIONS} 個`)
  return problems
}

function walk(node: unknown, at: string, problems: string[], count: { optional: number; unions: number }): void {
  if (!isRecord(node)) return void problems.push(`${at}：要是一個 schema 物件`)
  for (const key of Object.keys(node)) {
    if (!OUTPUT_SCHEMA_KEYWORDS.includes(key)) problems.push(`${at}.${key}：結構化輸出不支援這個關鍵字（範圍與數量寫在提示詞與 check）`)
  }
  const types = node.type === undefined ? [] : Array.isArray(node.type) ? node.type : [node.type]
  if (node.type !== undefined) {
    if (types.length === 0 || types.some((t) => typeof t !== 'string' || !TYPES.includes(t))) problems.push(`${at}.type：要是 ${TYPES.join('、')} 其中一個（或它們的陣列）`)
    if (Array.isArray(node.type)) count.unions++
  }
  if (node.anyOf !== undefined) {
    if (!Array.isArray(node.anyOf) || node.anyOf.length === 0) problems.push(`${at}.anyOf：要是 schema 的陣列`)
    else {
      count.unions++
      const clash = NOT_WITH_ANY_OF.filter((k) => k in node)
      if (clash.length > 0) problems.push(`${at}：anyOf 不能和 ${clash.join('、')} 寫在同一層`)
      node.anyOf.forEach((s, i) => walk(s, `${at}.anyOf[${i}]`, problems, count))
    }
  }
  if (node.enum !== undefined && (!Array.isArray(node.enum) || node.enum.length === 0 || !node.enum.every(primitive))) problems.push(`${at}.enum：要是字串、數字、布林或 null 的陣列`)
  if (node.const !== undefined && !primitive(node.const)) problems.push(`${at}.const：要是字串、數字、布林或 null`)
  if (node.format !== undefined && (typeof node.format !== 'string' || !FORMATS.includes(node.format))) problems.push(`${at}.format：只支援 ${FORMATS.join('、')}`)
  if (node.type === undefined && node.enum === undefined && node.const === undefined && node.anyOf === undefined) problems.push(`${at}：要寫 type（或 enum、const、anyOf）`)

  const isObject = types.includes('object') || 'properties' in node || 'additionalProperties' in node || 'required' in node
  if (isObject) {
    if (node.additionalProperties !== false) problems.push(`${at}：object 要寫 additionalProperties: false`)
    if (!isRecord(node.properties)) problems.push(`${at}：object 要在 properties 列出每一個鍵`)
    const props = isRecord(node.properties) ? node.properties : {}
    let required: string[] = []
    if (node.required !== undefined) {
      if (!Array.isArray(node.required) || node.required.some((r) => typeof r !== 'string')) problems.push(`${at}.required：要是鍵名的陣列`)
      else {
        required = node.required as string[]
        for (const r of required) if (!Object.hasOwn(props, r)) problems.push(`${at}.required：${r} 不在 properties 裡`)
      }
    }
    for (const [key, sub] of Object.entries(props)) {
      if (!required.includes(key)) count.optional++
      walk(sub, `${at}.${key}`, problems, count)
    }
  }

  const isArray = types.includes('array') || 'items' in node || 'minItems' in node
  if (isArray) {
    if (!isRecord(node.items)) problems.push(`${at}：array 要在 items 寫每一個元素的 schema`)
    else walk(node.items, `${at}[]`, problems, count)
    if (node.minItems !== undefined && node.minItems !== 0 && node.minItems !== 1) problems.push(`${at}.minItems：只支援 0 或 1`)
  }
}

/**
 * 一層合規的 object（helper）：additionalProperties: false；required 沒給就是全部的鍵都必填。
 * 寫任務的 schema 用它，就不會漏 additionalProperties。
 */
export function objectSchema(properties: Record<string, Record<string, unknown>>, required: readonly string[] = Object.keys(properties)): Record<string, unknown> {
  return { type: 'object', properties, required: [...required], additionalProperties: false }
}

/** 一串字串（helper）。 */
export const STRING_LIST = { type: 'array', items: { type: 'string' } } as const
