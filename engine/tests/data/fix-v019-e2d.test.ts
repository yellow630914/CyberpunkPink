import { describe, expect, it } from 'vitest'
import { FIELD_TABLES } from '../../data/schemas'
import { PARAM_TABLES } from '../../data/schemas/params'
import scopes from '../../data/rules/event_scopes.json'
import { checkEntry, fieldTableProblems, formModel, triggerName } from '../../src'
import type { FormField } from '../../src'
import type { FieldTable } from '../../src/studio/schema/types'
import { fieldsOfNode } from '../../src/studio/schema/form'

// v0.1.9 E2d：表單上不露英文代號（不變式 5163～5165）。固定選項每一個值都有中文名；觸發點的名字在事件範圍自己的表；開放字彙的已知字有名字、沒列的照收。
const bare = (s: string): boolean => /^[a-z][a-z0-9_]*$/.test(s)
function walk(f: FormField, at: string, out: string[]): void {
  for (const o of f.options ?? []) if (bare(o.label)) out.push(`${at}：${String(o.value)}`)
  for (const o of [...(f.extra ?? []), ...(f.map?.options ?? [])]) if (bare(o.label)) out.push(`${at}（名字表）：${String(o.value)}`)
  for (const c of f.fields ?? []) walk(c, `${at}.${c.key}`, out)
  for (const v of f.variants ?? []) for (const c of v.fields) walk(c, `${at}<${v.kind}>.${c.key}`, out)
  if (f.item) walk(f.item, `${at}[]`, out)
  if (f.map) walk(f.map.value, `${at}.{}`, out)
}

describe('v0.1.9 E2d：選單的值都有中文名（不變式 5163）', () => {
  it('每一種內容的固定選項', () => {
    const out: string[] = []
    for (const [k, t] of Object.entries(FIELD_TABLES)) for (const f of formModel(t)!.fields) walk(f, `${k}.${f.key}`, out)
    expect(out).toEqual([])
  })
  it('條件與效果的參數', () => {
    const out: string[] = []
    for (const t of PARAM_TABLES) for (const f of fieldsOfNode(t, t)) walk(f, `${t.of}/${t.kind}.${f.key}`, out)
    expect(out).toEqual([])
  })
  it('是非與空白的選項寫成 是、否、沒有', () => {
    const t = { kind: 'x', type: 'object', required: ['id'], properties: { id: { type: 'string' }, a: { enum: [true, false] }, b: { enum: [null] } }, examples: [], 'x-cpp': { category: 'cast', group: 'x', label: 'x', edit: 'form' } } as unknown as FieldTable
    const fs = formModel(t)!.fields
    expect(fs.find((f) => f.key === 'a')!.options!.map((o) => o.label)).toEqual(['是', '否'])
    expect(fs.find((f) => f.key === 'b')!.options!.map((o) => o.label)).toEqual(['沒有'])
  })
})

describe('v0.1.9 E2d：觸發點的名字（不變式 5164）', () => {
  it('內建的每一個範圍，每一個觸發點都有名字；沒寫名字的回原字', () => {
    for (const s of scopes) for (const p of Object.keys(s.triggers)) expect(bare(triggerName(s, p)), `${s.id}.${p}`).toBe(false)
    expect(triggerName(scopes[0], 'walk')).toBe('在街區裡走動')
    expect(triggerName({ id: 'mine', triggers: { my_point: 1 } }, 'my_point')).toBe('my_point')
    expect(triggerName(undefined, 'walk')).toBe('walk')
  })
})

describe('v0.1.9 E2d：開放字彙的名字只給表單用（不變式 5165）', () => {
  it('extra 可以不配 ref；沒列的字照收', () => {
    const t = FIELD_TABLES.special_map!
    expect(fieldTableProblems(t)).toEqual([])
    const f = formModel(t)!.fields.find((x) => x.key === 'kind')!
    expect(f.extra?.find((o) => o.value === 'warehouse')?.label).toBe('倉庫')
    expect(checkEntry(t, { ...t.examples[1]!, kind: 'my_own_kind' })).toEqual([])
  })
  it('名字對到一個值的物件，每個名字可以各自說值是哪一種', () => {
    const w = formModel(FIELD_TABLES.event!)!.fields.find((x) => x.key === 'where')!
    expect(w.map?.options?.find((o) => o.value === 'block')?.label).toBe('街區')
    expect(w.map?.values?.block?.ref).toEqual(['block'])
  })
})
