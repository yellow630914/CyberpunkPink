// v0.1.9 E2b：表單模型把形狀固定的 JSON 格畫成格子。
// 不變式 5151：formModel 給的每一種畫法都收得下正式包現有的值：名字對到一個值的、一個或一串的、清單、一組欄位，讀寫不改內容。
import { describe, expect, it } from 'vitest'
import { FIELD_TABLES } from '../../data/schemas'
import { formModel, layoutFor } from '../../src'
import type { FormField } from '../../src'

const at = (kind: string, path: string): FormField =>
  path.split('.').reduce<FormField>((f, k) => (k === '[]' ? f.item! : k === '{}' ? f.map!.value : f.fields!.find((x) => x.key === k)!), { fields: formModel((FIELD_TABLES as never)[kind])!.fields } as unknown as FormField)

describe('E2b 表單模型：形狀固定的不留 JSON 格', () => {
  it('陣列、物件、名字對到一個值、一個或一串', () => {
    expect(at('npc', 'haunts').widget).toBe('list')
    expect(at('npc', 'haunts.[]').fields!.length).toBeGreaterThan(5)
    expect(at('npc', 'haunts.[].time').item!.options!.map((o) => o.label)).toEqual(['清晨', '上午', '中午', '下午', '黃金時段', '深夜'])
    expect(at('npc', 'attrs').map).toMatchObject({ ref: ['attribute'], value: { widget: 'number' } })
    expect(at('npc', 'tendencies.axes').map!.options!.map((o) => o.label)).toEqual(['關係', '感官', '身體', '扮相'])
    expect(at('block', 'facilities').map!.value.widget).toBe('group')
    expect(at('blueprint', 'stock.{}')).toMatchObject({ widget: 'json', ref: ['part'], item: { widget: 'text' } })
  })
  it('內容不定的照舊是 JSON：好幾種寫法、沒寫底下有什麼的', () => {
    for (const [k, p] of [['blueprint', 'fx'], ['perk', 'effects']] as const) {
      const f = at(k, p)
      expect([f.widget, f.map, f.item], `${k}.${p}`).toEqual(['json', undefined, undefined])
    }
  })
  it('同一格裡名字不撞：NPC 的「傾向」只有一個', () => {
    const labels = formModel(FIELD_TABLES.npc!)!.fields.map((f) => f.label)
    expect(labels.filter((l, i) => labels.indexOf(l) !== i)).toEqual([])
  })
  it('說明不再寫格子的格式（{ a, b? }）', () => {
    const bad: string[] = []
    for (const t of Object.values(FIELD_TABLES)) for (const f of formModel(t!)?.fields ?? []) if ((f.map || f.widget === 'group') && /^\{ ?\w+[?,]/.test(f.help ?? '')) bad.push(`${t!.kind}.${f.key}`)
    expect(bad).toEqual([])
  })
  it('選項的結果照有沒有檢定換先看哪幾種', () => {
    const f = at('event', 'options.[].outcomes')
    expect(layoutFor(f, {})!.common).toEqual(['any'])
    expect(layoutFor(f, { check: ['brawl', 'easy'] })!.common).toEqual(['success', 'fail'])
    expect(layoutFor(at('npc', 'home'), {})).toEqual(at('npc', 'home').layout)
  })
})
