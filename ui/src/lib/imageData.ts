import type { ImageExport, SaveImage } from '@engine/src'

/**
 * 存檔帶圖（0ek-U：M1、M2；PROMPTS 10.9）的資料轉換：圖的位元組（Blob、Uint8Array、ArrayBuffer）和存檔裡的文字（data URL）互換。
 * 只看形狀（是不是位元組、是不是 data URL）；**不看圖的內容**（最高準則：不審核玩家匯入的東西）。哪些圖要帶、要還原幾張是引擎的（exportImages、importImages）。
 */

const CHUNK = 0x8000

function base64Of(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i += CHUNK) bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  return btoa(bin)
}

async function bytesOf(data: unknown): Promise<Uint8Array | null> {
  if (data instanceof Uint8Array) return data
  if (data instanceof ArrayBuffer) return new Uint8Array(data)
  if (typeof Blob !== 'undefined' && data instanceof Blob) return new Uint8Array(await data.arrayBuffer())
  return null
}

/** 圖的位元組換成 data URL；不是位元組（假服務的物件）是 null。 */
export async function dataUrlOf(data: unknown, mime: string | undefined): Promise<string | null> {
  const bytes = await bytesOf(data)
  return bytes ? `data:${mime && /^[\w.+-]+\/[\w.+-]+$/.test(mime) ? mime : 'image/png'};base64,${base64Of(bytes)}` : null
}

const DATA_URL = /^data:([^;,]*)((?:;[^;,]*)*),/

/** data URL 換回 Blob；形狀不對（不是 data URL、base64 讀不出來）是 null。 */
export function blobOfDataUrl(url: string): Blob | null {
  const m = DATA_URL.exec(url)
  if (!m) return null
  const body = url.slice(m[0].length)
  try {
    if (/;base64/i.test(m[2] ?? '')) {
      const bin = atob(body)
      const bytes = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
      return new Blob([bytes as BlobPart], { type: m[1] || 'image/png' })
    }
    return new Blob([decodeURIComponent(body)], { type: m[1] || 'image/png' })
  } catch { return null }
}

/** 引擎匯出的圖換成存檔裡的圖（data 是 data URL）；做不出來的略過（回的順序不變）。 */
export async function saveImagesOf(items: readonly ImageExport[]): Promise<SaveImage[]> {
  const out: SaveImage[] = []
  for (const it of items) {
    const data = await dataUrlOf(it.data, it.meta.mime)
    if (data !== null) out.push({ meta: it.meta, data })
  }
  return out
}

/** 存檔裡的圖換成引擎的 importImages 吃的樣子（data 是 Blob）；data URL 形狀不對的略過。 */
export function restoreItemsOf(images: readonly SaveImage[]): Array<{ meta: SaveImage['meta']; data: Blob }> {
  const out: Array<{ meta: SaveImage['meta']; data: Blob }> = []
  for (const it of images) {
    const data = typeof it.data === 'string' ? blobOfDataUrl(it.data) : null
    if (data) out.push({ meta: it.meta, data })
  }
  return out
}
