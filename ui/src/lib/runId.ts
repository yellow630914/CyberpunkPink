/**
 * 局 id（Game.newGame 的 run；生圖的鍵用它，讓同一個種子的兩局圖片分開）。
 * 介面自己產生：英數、底線、連字號，1～64 字（寫法對不對是引擎認；不合格時引擎從種子推）。用 crypto.getRandomValues；拿不到時退回時間與計數（局 id 只要分得開兩局，不必難猜）。不用 Math.random（M7-gaps-ui 的掃描）。
 */
let made = 0
/** 沒有 crypto 時：毫秒、高解析度時間、這一頁開過幾局，混進八個位元組。 */
function fallback(bytes: Uint8Array): void {
  const hi = typeof performance !== 'undefined' ? Math.floor(performance.now() * 1000) : 0
  let x = (Date.now() ^ hi ^ (++made * 0x9e3779b1)) >>> 0
  for (let i = 0; i < bytes.length; i++) {
    x = (x ^ (x << 13)) >>> 0; x = (x ^ (x >>> 17)) >>> 0; x = (x ^ (x << 5)) >>> 0
    bytes[i] = x & 0xff
  }
}

export function makeRunId(prefix = 'r'): string {
  const bytes = new Uint8Array(8)
  try { crypto.getRandomValues(bytes) } catch { fallback(bytes) }
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
  return `${prefix}-${Date.now().toString(36)}-${hex}`
}
