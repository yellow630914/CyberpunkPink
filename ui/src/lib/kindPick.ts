// 「種類不同、欄位不同」的欄位（例：任務的開頭 start，oneOf 八種，每種用 kind 的 const 分開）：列出可選的種類，讓編輯器的 json 格上面有個選單。
// 只認形狀與換 kind；每一種要寫什麼欄位、對不對是引擎的欄位表與檢查（這裡不判斷）。0kx-C。

export interface KindVariant { kind: string; label: string; fields: string[] }

interface NodeLike { oneOf?: unknown; properties?: Record<string, unknown>; ['x-cpp']?: { label?: unknown } }

/** oneOf 每一項都是物件、有 kind 的 const 才算；否則回空（不是這種欄位） */
export function kindVariants(node: unknown): KindVariant[] {
  const list = (node as NodeLike | undefined)?.oneOf
  if (!Array.isArray(list) || list.length < 2) return []
  const out: KindVariant[] = []
  for (const v of list as NodeLike[]) {
    const props = v?.properties
    const kind = (props?.kind as { const?: unknown } | undefined)?.const
    if (typeof kind !== 'string') return []
    const label = v['x-cpp']?.label
    out.push({ kind, label: typeof label === 'string' && label ? label : kind, fields: Object.keys(props ?? {}).filter((k) => k !== 'kind') })
  }
  return out
}

/** 換成另一種：留下新種類也有的欄位，其餘拿掉；kind 換成新的 */
export function withKind(value: unknown, variants: readonly KindVariant[], kind: string): Record<string, unknown> {
  const next = variants.find((v) => v.kind === kind)
  const old = value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
  const out: Record<string, unknown> = { kind }
  for (const [k, v] of Object.entries(old)) if (k !== 'kind' && next?.fields.includes(k)) out[k] = v
  return out
}

export const kindOf = (value: unknown): string => (value !== null && typeof value === 'object' && typeof (value as { kind?: unknown }).kind === 'string' ? (value as { kind: string }).kind : '')
