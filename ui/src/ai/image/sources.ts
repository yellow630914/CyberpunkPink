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
export function patchImageSource(list: ImageSource[], name: string, change: Partial<Pick<ImageSource, 'name' | 'provider' | 'baseUrl' | 'apiKey' | 'model' | 'options' | 'negative' | 'sizes' | 'params'>>): ImageSourcesResult {
  const i = list.findIndex((s) => s.name === name)
  if (i < 0) return { list, error: `找不到「${name}」這個來源。` }
  const merged: Record<string, unknown> = { ...list[i], ...change }
  for (const k of ['baseUrl', 'apiKey', 'model', 'options', 'negative', 'sizes', 'params'] as const) if (merged[k] === '' || merged[k] === undefined) delete merged[k]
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

/**
 * 額外參數（0ek-U，I7，照 ElondiaRPG 的「額外參數 JSON」）：存在來源的 options.extra，是一個普通的 JSON 物件，送出時併進這家服務的請求本文
 * （NovelAI 併進 parameters、OpenAI 圖片併進 JSON 本文）。只看形狀（要是 JSON 物件）；裡面寫什麼原樣送，不檢查、不挑（最高準則）。ComfyUI 用設定組，不用這個。
 */
export function extraParamsOf(source: Pick<ImageSource, 'options'>): Record<string, unknown> | null {
  const v = source.options?.extra
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
}

/** 玩家在設定頁填的額外參數文字：空的是「沒有」；要是 JSON 物件，不然回原因。 */
export function parseExtraText(text: string): { ok: true; value: Record<string, unknown> | null } | { ok: false; reason: string } {
  const t = text.trim()
  if (t === '') return { ok: true, value: null }
  let v: unknown
  try { v = JSON.parse(t) } catch { return { ok: false, reason: '額外參數不是正確的 JSON。' } }
  return v && typeof v === 'object' && !Array.isArray(v) ? { ok: true, value: v as Record<string, unknown> } : { ok: false, reason: '額外參數要是一個 JSON 物件（大括號包起來）。' }
}
