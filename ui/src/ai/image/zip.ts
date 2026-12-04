// 讀 NovelAI 回來的壓縮檔（裡面一張 PNG）：不壓縮（stored）與 deflate 都讀得懂。deflate 用瀏覽器與 Node 內建的 DecompressionStream。

import { AiError } from '@engine/src'

const bad = (): AiError => new AiError('bad_request', '生圖服務回來的檔案讀不懂。')

/** 取出壓縮檔裡的第一個檔案。 */
export async function firstFileOfZip(zip: Uint8Array): Promise<Uint8Array> {
  const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength)
  let end = -1
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 22 - 0xffff); i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break }
  if (end < 0) throw bad()
  const cd = v.getUint32(end + 16, true)
  if (v.getUint32(cd, true) !== 0x02014b50) throw bad()
  const method = v.getUint16(cd + 10, true)
  const csize = v.getUint32(cd + 20, true)
  const local = v.getUint32(cd + 42, true)
  if (v.getUint32(local, true) !== 0x04034b50) throw bad()
  const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true)
  const raw = zip.subarray(start, start + csize)
  if (method === 0) return raw
  if (method !== 8) throw bad()
  const stream = new Blob([raw as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}
