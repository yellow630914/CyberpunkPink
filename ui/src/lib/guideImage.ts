/**
 * 指南頁的圖（0ll-C）：頁上的 image 現在是「圖：主畫面全景，用框標出……」這種給畫師的描述，沒有圖檔；畫面寫成一個空框，玩家以為壞了。
 * 只有 image 真的是圖檔位址（資料網址、http(s) 網址、站內路徑，或以圖檔副檔名結尾）時才回它，其餘（描述）是 null：不畫圖，也不畫空框。
 */
export function guideImageSrc(image: string | null | undefined): string | null {
  const s = (image ?? '').trim()
  if (s === '' || /\s/.test(s)) return null
  if (/^(data:image\/|https?:\/\/|\/)/i.test(s)) return s
  return /\.(png|jpe?g|gif|webp|svg)$/i.test(s) ? s : null
}
