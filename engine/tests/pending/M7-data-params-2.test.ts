// 驗收測試：dev/work/M7-data-params-2.md（cpp-data）。欄位表與參數表照 engine/schemas/README.md「表達不出的規則怎麼寫」改：
// 「大於 0」寫 exclusiveMinimum、「至少寫一個」寫 x-cpp.requiredWhen、「只能寫一個／二選一」寫 x-cpp.onlyWhen（或 oneOf）。M7-engine-followups-2 第 7 項的決定。
// 判斷「哪一格要改」用 help 的字（舊表的寫法就是這樣標的）；真的寫不出來的那一格寫 x-cpp.lenient（一句原因），這支測試放過它。
// 做完搬到 engine/tests/data/M7-data-params-2.test.ts（import 的相對路徑不變）。

import { describe, expect, it } from 'vitest'
import type { FieldNode } from '../../src'
import { fieldTableProblems, paramTableProblems } from '../../src'
import { FIELD_TABLES } from '../../data/schemas'
import { PARAM_TABLES } from '../../data/schemas/params'

type Rec = Record<string, unknown>
const GT0 = /大於 ?0|大於零/
const ANY = /至少寫一個|至少要寫一個|至少寫一種/
const ONE = /二選一|只能寫一種|只能寫一個|不能同時|擇一/

const helpOf = (n: Rec): string => {
  const meta = (n['x-cpp'] ?? {}) as Rec
  return `${typeof n.help === 'string' ? n.help : ''} ${typeof meta.help === 'string' ? meta.help : ''}`
}
const metaOf = (n: Rec): Rec => (n['x-cpp'] ?? {}) as Rec
const types = (n: Rec): string[] => (Array.isArray(n.type) ? (n.type as string[]) : typeof n.type === 'string' ? [n.type] : [])

/** 走過一張表的每一格（含 $defs、items、oneOf 的分支、additionalProperties），回 [位置, 那一格]。 */
function nodes(table: Rec): Array<[string, Rec]> {
  const out: Array<[string, Rec]> = []
  const walk = (n: unknown, at: string): void => {
    if (!n || typeof n !== 'object' || Array.isArray(n)) return
    const r = n as Rec
    out.push([at, r])
    for (const [k, v] of Object.entries((r.properties ?? {}) as Rec)) walk(v, `${at}.properties.${k}`)
    for (const [k, v] of Object.entries((r.$defs ?? {}) as Rec)) walk(v, `${at}.$defs.${k}`)
    if (r.items) walk(r.items, `${at}.items`)
    if (r.additionalProperties && typeof r.additionalProperties === 'object') walk(r.additionalProperties, `${at}.additionalProperties`)
    ;((r.oneOf ?? []) as unknown[]).forEach((b, i) => walk(b, `${at}.oneOf[${i}]`))
  }
  walk(table, '')
  return out
}

/** 一格「至少寫一個／只能寫一個」的規則寫了沒：物件那一格看它的欄位裡至少兩個寫了 key；一個欄位那一格看它自己寫了 key。 */
function wrote(n: Rec, key: 'requiredWhen' | 'onlyWhen'): boolean {
  const props = n.properties as Record<string, Rec> | undefined
  if (props && Object.keys(props).length > 0) return Object.values(props).filter((p) => metaOf(p)[key] !== undefined).length >= 2 || (key === 'onlyWhen' && Array.isArray(n.oneOf))
  return metaOf(n)[key] !== undefined || (key === 'onlyWhen' && Array.isArray(n.oneOf))
}

const ALL: Array<[string, Rec]> = [
  ...Object.entries(FIELD_TABLES).map(([k, t]) => [`schemas/${k}`, t as unknown as Rec] as [string, Rec]),
  ...Object.entries(PARAM_TABLES).map(([k, t]) => [`params/${k}`, t as unknown as Rec] as [string, Rec]),
]

describe('M7-data-params-2：表達不出的規則改用 exclusiveMinimum、requiredWhen、onlyWhen', () => {
  it('help 寫「大於 0」的數字欄：exclusiveMinimum 是 0（整數也可以寫 minimum 1 以上）', () => {
    const bad: string[] = []
    for (const [name, t] of ALL) {
      for (const [at, n] of nodes(t)) {
        if (!GT0.test(helpOf(n)) || metaOf(n).lenient !== undefined) continue
        const ts = types(n)
        if (!ts.some((x) => x === 'number' || x === 'integer')) continue
        const ok = (n as FieldNode).exclusiveMinimum === 0 || (ts.every((x) => x === 'integer' || x === 'null') && typeof n.minimum === 'number' && n.minimum >= 1)
        if (!ok) bad.push(`${name}${at}`)
      }
    }
    expect(bad).toEqual([])
  })

  it('help 寫「至少寫一個」的那一格：那幾個欄位寫了 x-cpp.requiredWhen', () => {
    const bad: string[] = []
    for (const [name, t] of ALL) for (const [at, n] of nodes(t)) if (ANY.test(helpOf(n)) && metaOf(n).lenient === undefined && !wrote(n, 'requiredWhen')) bad.push(`${name}${at}`)
    expect(bad).toEqual([])
  })

  it('help 寫「只能寫一個」「二選一」的那一格：那幾個欄位寫了 x-cpp.onlyWhen（或寫成 oneOf）', () => {
    const bad: string[] = []
    for (const [name, t] of ALL) for (const [at, n] of nodes(t)) if (ONE.test(helpOf(n)) && metaOf(n).lenient === undefined && !wrote(n, 'onlyWhen')) bad.push(`${name}${at}`)
    expect(bad).toEqual([])
  })

  it('改完的表照樣合格（欄位表、參數表的格式檢查都是空的）', () => {
    const bad: string[] = []
    for (const [k, t] of Object.entries(FIELD_TABLES)) for (const p of fieldTableProblems(t, k)) bad.push(`${k} ${p.path}：${p.msg}`)
    for (const [k, t] of Object.entries(PARAM_TABLES)) for (const p of paramTableProblems(t)) bad.push(`${k} ${p.path}：${p.msg}`)
    expect(bad).toEqual([])
  })
})
