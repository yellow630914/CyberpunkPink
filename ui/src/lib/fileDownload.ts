// 下載一個檔案給瀏覽器存（圖、存檔共用）。只管畫面這一層：把 <a> 放進頁面再點（有的瀏覽器不放進頁面就忽略檔名）、
// 網址留 30 秒才收（太早收會讓慢的下載變成沒有檔名的 download）。

import { clipChars } from './displayName'

/** 檔名裡不能出現的字（路徑與系統保留字元）換成「-」，頭尾的空白與點拿掉；空的給預設。 */
export function safeFileName(name: string, fallback = 'download'): string {
  const s = name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\s+/g, ' ').trim().replace(/^\.+|\.+$/g, '')
  return clipChars(s, 80) || fallback
}

/** 圖的檔名：「名字-立繪-v3.png」。名字沒有就不寫；副檔名照 mime（不認得是 png）。 */
export function imageFileName(o: { kind: 'portrait' | 'scene'; name?: string; seq: number; mime?: string }): string {
  const tail = `v${o.seq}`
  const ext = o.mime?.split('/')[1]?.replace(/[^a-z0-9]/gi, '') || 'png'
  const parts = [o.name?.trim() || '', o.kind === 'portrait' ? '立繪' : '插圖', tail].filter((x) => x !== '')
  return `${safeFileName(parts.join('-'), '圖')}.${ext}`
}

export function saveFile(name: string, blob: Blob): void {
  if (typeof document === 'undefined') return
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 30_000)
}
