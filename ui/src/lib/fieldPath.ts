import type { FormField, FormModel, PathKey } from '@engine/src'

/** `options[0].check` → ['options', 0, 'check'] */
export const pathKeys = (path: string): PathKey[] => [...path.matchAll(/\[(\d+)\]|[^.[\]]+/g)].map(m => (m[1] !== undefined ? Number(m[1]) : m[0]))

/** 位置寫成表單上看得到的名字：`options[0].outcomes.success` → 「選項 1・檢定的結果・成功」。表單上沒有的那一段照原樣寫。 */
export function pathLabel(model: FormModel | null, path: string): string {
  const parts: string[] = []
  let fields: readonly FormField[] | undefined = model?.fields
  let at: FormField | undefined
  for (const key of pathKeys(path)) {
    if (typeof key === 'number') {
      if (parts.length) parts[parts.length - 1] += ` ${key + 1}`
      at = at?.item
    } else {
      at = fields?.find(f => f.key === key)
      parts.push(at?.label ?? key)
    }
    fields = at?.fields
  }
  return parts.join('・')
}

/** 由裡往外：`a[0].b` → ['a[0].b', 'a[0]', 'a']。那一格沒畫出來時退到包著它的那一格 */
export function outward(path: string): string[] {
  const out = [path]
  for (let p = path; ;) {
    const cut = Math.max(p.lastIndexOf('.'), p.lastIndexOf('['))
    if (cut <= 0) return out
    out.push(p = p.slice(0, cut))
  }
}
