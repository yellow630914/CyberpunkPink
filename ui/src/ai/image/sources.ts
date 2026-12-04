// 生圖來源的清單操作（設定的「生圖來源」頁）：新增、改、刪。最多幾個是引擎的（MAX_IMAGE_SOURCES）；這裡只擋名字空的與重複的。

import type { ImageProviderId, ImageSource } from '@engine/src'
import { MAX_IMAGE_SOURCES } from '@engine/src'

export interface ImageSourcesResult { list: ImageSource[]; error: string | null }

export function addImageSource(list: ImageSource[], src: ImageSource): ImageSourcesResult {
  const name = src.name.trim()
  if (!name) return { list, error: '來源要有名字。' }
  if (list.length >= MAX_IMAGE_SOURCES) return { list, error: `最多 ${MAX_IMAGE_SOURCES} 個生圖來源。` }
  if (list.some((s) => s.name === name)) return { list, error: `已經有叫「${name}」的來源。` }
  return { list: [...list, { ...src, name }], error: null }
}

/** 改一個來源（可以改名）。欄位值是空字串或 undefined 就拿掉那一欄。 */
export function patchImageSource(list: ImageSource[], name: string, change: Partial<Pick<ImageSource, 'name' | 'provider' | 'baseUrl' | 'apiKey' | 'model' | 'options'>>): ImageSourcesResult {
  const i = list.findIndex((s) => s.name === name)
  if (i < 0) return { list, error: `找不到「${name}」這個來源。` }
  const merged: Record<string, unknown> = { ...list[i], ...change }
  for (const k of ['baseUrl', 'apiKey', 'model', 'options'] as const) if (merged[k] === '' || merged[k] === undefined) delete merged[k]
  const next = ((merged.name as string) ?? '').trim()
  if (!next) return { list, error: '來源要有名字。' }
  if (list.some((s, j) => j !== i && s.name === next)) return { list, error: `已經有叫「${next}」的來源。` }
  const out = [...list]
  out[i] = { ...(merged as unknown as ImageSource), name: next }
  return { list: out, error: null }
}

export const removeImageSource = (list: ImageSource[], name: string): ImageSource[] => list.filter((s) => s.name !== name)

export function uniqueImageName(list: ImageSource[], base = '生圖來源'): string {
  if (!list.some((s) => s.name === base)) return base
  for (let i = 2; ; i++) if (!list.some((s) => s.name === `${base} ${i}`)) return `${base} ${i}`
}

export const DEFAULT_IMAGE_PROVIDER: ImageProviderId = 'novelai'
