// 連不上服務時的提示（沒有 HTTP 狀態碼的錯誤）：照網址（不是照錯誤訊息的文字）說可能的原因。思路參考 ElondiaRPG 的 connectionHint，句子是我們自己的。

export const HINT_BAD_URL = '網址的格式不對。'
export const HINT_MIXED = '網頁是 https，瀏覽器不讓它連 http 的服務。'
export const HINT_LOCAL = '先確認服務有沒有開、網址與埠有沒有打對。服務有開的話，本機的服務要允許跨來源請求（CORS），並允許從公開網頁連到私人網路。'
export const HINT_OTHER = '連不到這個服務。它可能不接受瀏覽器直接連線。'

/** 本機或區域網路的位址（localhost、127.x、10.x、172.16～31.x、192.168.x、.local、::1）。 */
function isLocalHost(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, '').toLowerCase()
  return h === 'localhost' || h.endsWith('.local') || h === '::1' || h === '0.0.0.0'
    || /^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h)
}

/** 網頁本身的協定（沒有 location 時當成 https）。 */
export const pageProtocolNow = (): string => (typeof location !== 'undefined' && location.protocol ? location.protocol : 'https:')

/** 沒有狀態碼的連線錯誤要附的提示。baseUrl 沒寫（官方服務）時只有最後那一句。 */
export function connectionHint(baseUrl: string | undefined, pageProtocol: string): string {
  const raw = baseUrl?.trim()
  if (!raw) return HINT_OTHER
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return HINT_BAD_URL
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return HINT_BAD_URL
  if (isLocalHost(url.hostname)) return HINT_LOCAL
  if (url.protocol === 'http:' && pageProtocol === 'https:') return HINT_MIXED
  return HINT_OTHER
}
