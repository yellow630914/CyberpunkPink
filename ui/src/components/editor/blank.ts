import type { FormField } from '@engine/src'

/**
 * 清單「加一筆」時那一筆的起手值（只是讓元件有東西可以畫；對不對照樣由引擎檢查）。
 * 整筆的空白是引擎的 newEntry；這裡只處理清單裡的一格，引擎沒有單格的版本（見回報）。
 */
export function blankFor(f: FormField): unknown {
  if (f.default !== undefined) return JSON.parse(JSON.stringify(f.default))
  switch (f.widget) {
    case 'toggle': return false
    case 'number': return typeof f.node.minimum === 'number' ? f.node.minimum : 0
    case 'enum': return f.options?.[0]?.value ?? ''
    case 'tags': case 'list': case 'effects': return []
    case 'requires': return f.dialect === 'condition' ? { kind: 'all', of: [] } : {}
    case 'json': return {}
    case 'group': {
      const out: Record<string, unknown> = {}
      for (const c of f.fields ?? []) if (c.required) out[c.key] = blankFor(c)
      return out
    }
    default: return ''
  }
}
