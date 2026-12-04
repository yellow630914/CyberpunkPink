/**
 * 局 id（Game.newGame 的 run；生圖的鍵用它，讓同一個種子的兩局圖片分開）。
 * 介面自己產生：英數、底線、連字號，1～64 字（寫法對不對是引擎認；不合格時引擎從種子推）。用 crypto.getRandomValues，沒有就退回 Math.random。
 */
export function makeRunId(prefix = 'r'): string {
  const bytes = new Uint8Array(8)
  try { crypto.getRandomValues(bytes) } catch { for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256) }
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
  return `${prefix}-${Date.now().toString(36)}-${hex}`
}
