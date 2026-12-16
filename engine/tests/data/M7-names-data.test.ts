// M7-names 的 B 段（cpp-data）驗收：每一種內容都有 id 與名稱（dev/work/M7-names.md「B. cpp-data」與文末「A 段做完了：給 B 段」）。
// A 段（核心、studio）已經做完：每一種內容都可以寫 name（核心收，規則表與 npc_life 這類最外層不收多鍵的也一樣）；欄位表的 x-cpp.editorRequired；
// 世界編輯器對沒有名稱的筆報提醒。這一張要 cpp-data 補欄位表與資料才會過。做完把這個檔搬到 engine/tests/data/。

import { describe, expect, it } from 'vitest'
import type { FieldNode, FieldTable } from '../../src'
import { checkWorld, nameKeyOf, resolveNode } from '../../src'
import { BASE_PACK, RULES_PACK } from '../../data'
import { FIELD_TABLES } from '../../data/schemas'
import { allFeatures } from '../../src/features'

type Rec = Record<string, unknown>
const TABLES = FIELD_TABLES as Record<string, FieldTable>
/** 以 title 當名稱的種類（其餘一律是 name） */
const TITLE_KINDS: Record<string, string> = { quest: 'title' }
const text = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

describe('M7-names：每一張欄位表都有名稱欄位', { tags: ['code'] }, () => {
  it('名稱欄位：quest 是 title，其餘是 name；列在 required、有 x-cpp.label、是文字（type: string 或 cpp:text）', () => {
    const bad: string[] = []
    for (const [kind, t] of Object.entries(TABLES)) {
      const key = TITLE_KINDS[kind] ?? 'name'
      const node = t.properties[key] as FieldNode | undefined
      if (!node) { bad.push(`${kind}：沒有 ${key} 欄位`); continue }
      const { node: n, meta } = resolveNode(t, node)
      if (!t.required.includes(key)) bad.push(`${kind}：${key} 沒有列在 required`)
      if (!text(meta.label)) bad.push(`${kind}：${key} 沒有 x-cpp.label`)
      const types = n.type === undefined ? [] : Array.isArray(n.type) ? n.type : [n.type]
      if (!(n.$ref === 'cpp:text' || (types.length === 1 && types[0] === 'string'))) bad.push(`${kind}：${key} 要是文字（type: string 或 $ref: cpp:text）`)
      if (nameKeyOf(t) !== key) bad.push(`${kind}：世界編輯器認的名稱欄位是 ${String(nameKeyOf(t))}，不是 ${key}`)
    }
    expect(bad).toEqual([])
  })

  it('清單顯示名稱：x-cpp.title 不寫（預設 name）、寫 name，或 quest 寫 title；不再指 id、text 這類不是名稱的欄位', () => {
    const bad = Object.entries(TABLES)
      .filter(([kind, t]) => { const title = t['x-cpp'].title; return title !== undefined && title !== (TITLE_KINDS[kind] ?? 'name') })
      .map(([kind, t]) => `${kind}：x-cpp.title 是 ${String(t['x-cpp'].title)}`)
    expect(bad).toEqual([])
  })

  it('每一張的例子都寫了名稱（最小的那一筆也寫，表單與新增的空白一筆才有樣子可以照）', () => {
    const bad: string[] = []
    for (const [kind, t] of Object.entries(TABLES)) {
      const key = TITLE_KINDS[kind] ?? 'name'
      t.examples.forEach((ex, i) => { if (!text(ex[key])) bad.push(`${kind}：examples[${i}] 沒有 ${key}`) })
    }
    expect(bad).toEqual([])
  })
})

describe('M7-names：規則包與基本世界的每一筆都有 id 與名稱', () => {
  it('每一筆都有 id 與不空的 name（quest 是 title）', () => {
    const bad: string[] = []
    for (const pack of [RULES_PACK, BASE_PACK]) {
      for (const [kind, list] of Object.entries(pack.content)) {
        const key = TITLE_KINDS[kind] ?? 'name'
        for (const e of list as Rec[]) {
          if (!text(e.id)) bad.push(`${pack.id}：${kind} 有一筆沒有 id`)
          else if (!text(e[key])) bad.push(`${pack.id}：${kind}/${e.id} 沒有 ${key}`)
        }
      }
    }
    expect(bad).toEqual([])
  })

  it('世界編輯器的整包檢查（只看欄位表與年齡）：規則包與基本世界沒有任何錯誤或提醒（含「沒有名稱」）', () => {
    const c = checkWorld({ tables: TABLES, features: allFeatures(), builtin: [RULES_PACK, BASE_PACK], packs: [] }, { trial: false })
    expect(c.problems.map((p) => `${p.pack}:${p.kind}/${p.id} ${p.path}：${p.msg}`)).toEqual([])
  })
})
