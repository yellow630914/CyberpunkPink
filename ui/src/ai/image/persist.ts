// 生圖的三份設定存在這台機器的 localStorage：來源（有金鑰）、設定、佇列快照。都不進存檔、不進匯出。
// 規則的數字與清理是引擎的（sanitizeImageSources、sanitizeImageSettings）；這裡只管存取。讀不到、壞掉都回空的／預設。

import type { ImageQueueSnapshot, ImageSettings, ImageSource } from '@engine/src'
import { sanitizeImageSettings, sanitizeImageSources } from '@engine/src'

export const IMAGE_SOURCES_KEY = 'cpp.image.sources'
export const IMAGE_SETTINGS_KEY = 'cpp.image.settings'
export const IMAGE_QUEUE_KEY = 'cpp.image.queue'

type ReadStorage = Pick<Storage, 'getItem'>
type WriteStorage = Pick<Storage, 'setItem'>

export function defaultStorage(): Storage | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage } catch { return null }
}

function read(storage: ReadStorage | null, key: string): unknown {
  try {
    const raw = storage?.getItem(key)
    return raw ? (JSON.parse(raw) as unknown) : null
  } catch {
    return null
  }
}

/** 存不了（私密視窗、容量滿）回 false，不丟例外。 */
function write(storage: WriteStorage | null, key: string, value: unknown): boolean {
  try {
    if (!storage) return false
    storage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export const loadImageSources = (storage: ReadStorage | null = defaultStorage()): Record<string, ImageSource> => sanitizeImageSources(read(storage, IMAGE_SOURCES_KEY))
export const saveImageSources = (storage: WriteStorage | null, sources: Record<string, ImageSource> | ImageSource[]): boolean => write(storage, IMAGE_SOURCES_KEY, sources)

export const loadImageSettings = (storage: ReadStorage | null = defaultStorage()): ImageSettings => sanitizeImageSettings(read(storage, IMAGE_SETTINGS_KEY))
export const saveImageSettings = (storage: WriteStorage | null, s: ImageSettings): boolean => write(storage, IMAGE_SETTINGS_KEY, s)

/** 佇列快照：交給 Game.images.restore，它自己清（別的局丟掉、沒做完的全部暫停）。 */
export const loadImageQueue = (storage: ReadStorage | null = defaultStorage()): ImageQueueSnapshot | null => {
  const v = read(storage, IMAGE_QUEUE_KEY)
  return v && typeof v === 'object' && Array.isArray((v as { jobs?: unknown }).jobs) ? (v as ImageQueueSnapshot) : null
}
export const saveImageQueue = (storage: WriteStorage | null, snap: ImageQueueSnapshot): boolean => write(storage, IMAGE_QUEUE_KEY, snap)
